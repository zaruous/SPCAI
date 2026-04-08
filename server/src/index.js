require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const { WebSocketServer } = require('ws');
const { generateDataPoint, setAnomaly, reloadConfig } = require('./dataSimulator');
const { checkNelsonRules } = require('./nelsonRules');
const { analyzeAnomaly } = require('./aiAgent');
const eventStore = require('./eventStore');
const equipmentStore = require('./equipmentStore');

const PORT = process.env.PORT || 5073;
const WS_PORT = process.env.WS_PORT || 5074;
const INTERVAL_MS = 5000; // 5초 주기

const app = express();
app.use(cors());
app.use(express.json());

// ── REST API ──────────────────────────────────────────────────────────────

// 이상 시나리오 수동 트리거 (PoC 시연용)
app.post('/api/trigger-anomaly', (req, res) => {
  const { scenario } = req.body;
  const validScenarios = ['ucl_breach', 'downtrend', 'normal'];
  if (!validScenarios.includes(scenario)) {
    return res.status(400).json({ error: '유효하지 않은 시나리오' });
  }
  setAnomaly(scenario === 'normal' ? null : scenario);
  console.log(`[Simulator] 이상 시나리오 활성화: ${scenario}`);
  res.json({ ok: true, scenario });
});

// 모든 이벤트 조회
app.get('/api/events', (req, res) => {
  res.json(eventStore.getAll());
});

// 작업자 피드백 수신 (Feedback Loop)
app.post('/api/feedback', (req, res) => {
  const { event_id, applied, comment } = req.body;
  const feedback = {
    applied,
    comment,
    recorded_at: new Date().toISOString(),
  };

  const updatedEvent = eventStore.updateFeedback(event_id, feedback);
  if (!updatedEvent) {
    return res.status(404).json({ error: '해당 이벤트를 찾을 수 없습니다.' });
  }

  // 피드백 변경 사항을 모든 클라이언트에 동기화
  broadcast({ type: 'feedback_updated', payload: updatedEvent });

  console.log('[Feedback] 수신 및 저장:', JSON.stringify({ event_id, applied, comment }));
  res.json({ ok: true, message: '피드백이 기록되었습니다.', event: updatedEvent });
});

// 설비 전체 목록
app.get('/api/equipment', (_, res) => {
  res.json(equipmentStore.getAllEquipment());
});

// 설비 단건 (파라미터 포함)
app.get('/api/equipment/:id', (req, res) => {
  const eq = equipmentStore.getEquipment(req.params.id);
  if (!eq) return res.status(404).json({ error: '설비를 찾을 수 없습니다.' });
  res.json(eq);
});

// 파라미터 기준값 수정 → 시뮬레이터 설정 갱신
app.patch('/api/equipment/:id/parameters/:paramKey', (req, res) => {
  const updated = equipmentStore.updateParameter(req.params.id, req.params.paramKey, req.body);
  if (!updated) return res.status(404).json({ error: '파라미터를 찾을 수 없습니다.' });
  reloadConfig();
  res.json(updated);
});

app.get('/api/health', (_, res) => res.json({ status: 'ok', mode: process.env.AI_MODE || 'mock' }));

app.listen(PORT, () => {
  console.log(`[REST] http://localhost:${PORT}`);
});

// ── WebSocket 서버 ─────────────────────────────────────────────────────────
const wss = new WebSocketServer({ port: WS_PORT });

// 파라미터별 데이터 히스토리 (넬슨 룰 판정용, 최대 30포인트)
const paramHistory = {};
const HISTORY_LIMIT = 30;

// AI 분석 중복 호출 방지: 마지막 이벤트로부터 최소 30초 쿨다운
let lastAnomalyAt = 0;
const ANOMALY_COOLDOWN_MS = 30000;

// 모든 클라이언트에 브로드캐스트
function broadcast(data) {
  const json = JSON.stringify(data);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(json);
  });
}

// 데이터 수집 → 룰 체크 → (이상 시) AI 트리거 루프
setInterval(async () => {
  const dataPoint = generateDataPoint();
  const violations = [];
  const violatingParams = [];

  for (const [param, info] of Object.entries(dataPoint.values)) {
    if (!paramHistory[param]) paramHistory[param] = [];
    paramHistory[param].push(info.value);
    if (paramHistory[param].length > HISTORY_LIMIT) {
      paramHistory[param].shift();
    }

    const paramViolations = checkNelsonRules(
      paramHistory[param],
      info.ucl,
      info.lcl,
      info.mean
    );

    if (paramViolations.length > 0) {
      violations.push(...paramViolations);
      violatingParams.push({ param, info, violations: paramViolations });
    }
  }

  // 1단계: 실시간 차트 데이터 즉시 브로드캐스트 (AI 분석 완료 대기 없음)
  broadcast({
    type: 'data_tick',
    payload: { ...dataPoint, has_violation: violations.length > 0 },
  });

  // 2단계: 이상 감지 시 AI 에이전트 트리거 (쿨다운 적용)
  if (violations.length > 0 && Date.now() - lastAnomalyAt > ANOMALY_COOLDOWN_MS) {
    lastAnomalyAt = Date.now();
    const primary = violatingParams[0];
    const event_id = `EVT-${Date.now()}`; // 고유 ID 생성

    try {
      // 이벤트를 저장소에 기록 (초기 상태: analyzing)
      const newEvent = eventStore.addAnomaly({
        event_id,
        timestamp: dataPoint.timestamp,
        equipment_id: dataPoint.equipment_id,
        equipment_name: dataPoint.equipment_name,
        parameter_key: primary.param,
        parameter_label: primary.info.label,
        value: primary.info.value,
        unit: primary.info.unit,
        ucl: primary.info.ucl,
        lcl: primary.info.lcl,
        mean: primary.info.mean,
        violations: primary.violations,
      });

      broadcast({
        type: 'anomaly_detected',
        payload: newEvent,
      });

      console.log(`[Nelson] 이상 감지: ${primary.info.label} = ${primary.info.value} → AI 분석 시작 (ID: ${event_id})`);

      // AI 분석 수행 (비동기)
      analyzeAnomaly(newEvent)
        .then((analysis) => {
          // 분석 결과 저장소 업데이트
          const updatedEvent = eventStore.updateAnalysis(event_id, analysis);
          
          if (updatedEvent) {
            broadcast({
              type: 'ai_analysis',
              payload: updatedEvent,
            });
            console.log(`[AI] 분석 완료 (ID: ${event_id}, ${analysis.processing_time_ms}ms)`);
          } else {
            console.error(`[AI] 업데이트 실패: 이벤트를 찾을 수 없음 (ID: ${event_id})`);
          }
        })
        .catch((err) => {
          console.error(`[AI] 분석 프로세스 에러 (ID: ${event_id}):`, err.message);
          // 실패 시 상태 업데이트 (분석 중 중단 방지)
          eventStore.updateAnalysis(event_id, {
            summary: `AI 분석 중 오류가 발생했습니다: ${err.message}`,
            root_cause: { primary: '시스템 오류 (AI 에이전트 응답 실패)', secondary: null },
            actions: [{ priority: 1, action: '설비 상태를 육안으로 확인하고 이상 지속 시 담당자에게 보고하세요.', target: '현장 담당자' }],
            escalate: true,
            confidence: 0,
          });
        });
    } catch (err) {
      console.error('[Nelson] 이벤트 생성 실패:', err.message);
    }
  }
}, INTERVAL_MS);

wss.on('listening', () => {
  console.log(`[WS]   ws://localhost:${WS_PORT}`);
  console.log(`[Mode] AI=${process.env.AI_MODE || 'mock'}, 주기=${INTERVAL_MS / 1000}초`);
  console.log('─'.repeat(50));
});
