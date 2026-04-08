/**
 * AI 분석 에이전트
 * RAG 기반 이상 원인 분석 및 조치 가이드 생성
 *
 * AI_MODE 환경변수로 전환:
 *   mock   → 실제 API 없이 즉시 테스트 가능
 *   openai → OpenAI GPT-4o
 *   ollama → 로컬 Ollama 모델 (보안 환경)
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { searchKnowledge } = require('./ragKnowledgeBase');

const AI_MODE = process.env.AI_MODE || 'mock';

// ── 모드별 LLM 클라이언트 초기화 ──────────────────────────────────────────
async function getLLMClient() {
  if (AI_MODE === 'openai') {
    const { ChatOpenAI } = await import('@langchain/openai');
    return new ChatOpenAI({
      modelName: 'gpt-4o',
      temperature: 0.2,
      openAIApiKey: process.env.OPENAI_API_KEY,
    });
  }
  if (AI_MODE === 'ollama') {
    const { Ollama } = await import('@langchain/community/llms/ollama');
    return new Ollama({
      baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
      model: process.env.OLLAMA_MODEL || 'llama3.1',
      temperature: 0.2,
    });
  }
  return null; // mock 모드
}

// ── 프롬프트 빌더 ─────────────────────────────────────────────────────────
function buildPrompt(anomalyContext, ragDocs) {
  const ragContext = ragDocs
    .map((d) => `[${d.type.toUpperCase()}] ${d.title}\n${d.content.trim()}`)
    .join('\n\n---\n\n');

  return `당신은 제조 현장 품질 관리 전문 AI입니다. 아래 SPC 이상 감지 정보와 설비 지식 베이스를 바탕으로 원인을 분석하고 즉각 조치 가이드를 제공하세요.

## 이상 감지 정보
- 설비: ${anomalyContext.equipment_name} (${anomalyContext.equipment_id})
- 감지 시각: ${anomalyContext.timestamp}
- 위반 파라미터: ${anomalyContext.parameter_label} (${anomalyContext.value}${anomalyContext.unit})
- 위반 내용: ${anomalyContext.violations.map((v) => v.description).join(', ')}
- UCL: ${anomalyContext.ucl}, LCL: ${anomalyContext.lcl}, 평균: ${anomalyContext.mean}

## 설비 지식 베이스 (RAG 검색 결과)
${ragContext || '관련 이력 없음'}

## 응답 형식 (JSON만 출력, 마크다운 코드 블록 없이)
{
  "summary": "이상 현상 1~2문장 요약",
  "root_cause": {
    "primary": "가장 유력한 원인 (확률%)",
    "secondary": "2순위 원인 (확률%)"
  },
  "actions": [
    {"priority": 1, "action": "즉각 수행할 조치", "target": "대상 부품/장치"},
    {"priority": 2, "action": "2차 점검 항목", "target": "대상 부품/장치"}
  ],
  "escalate": true|false,
  "confidence": 0.0~1.0
}`;
}

// ── Mock 응답 (AI_MODE=mock) ──────────────────────────────────────────────
function generateMockAnalysis(anomalyContext) {
  const isUcl = anomalyContext.violations.some(
    (v) => v.description.includes('UCL') || v.description.includes('상한')
  );
  const isLcl = anomalyContext.violations.some(
    (v) => v.description.includes('LCL') || v.description.includes('하한')
  );
  const isDowntrend = anomalyContext.violations.some((v) =>
    v.description.includes('트렌드')
  );
  const paramKey = anomalyContext.parameter_key;

  if (paramKey === 'temperature' && isUcl) {
    return {
      summary: `챔버 온도(${anomalyContext.value}°C)가 관리 상한선(UCL: ${anomalyContext.ucl}°C)을 초과하는 이상 발열 현상이 발생했습니다. 냉각수 공급 계통의 즉각적인 점검이 필요합니다.`,
      root_cause: {
        primary: '냉각수 공급 밸브(VALVE-A3) 구동부 고착 또는 스케일 누적으로 인한 유량 부족 (확률 65%)',
        secondary: 'TC-3번 열전대 노후화에 따른 온도 센서 드리프트 (확률 30%)',
      },
      actions: [
        {
          priority: 1,
          action: '냉각수 메인 공급 밸브(VALVE-A3) 개도율 수동 확인 및 고착 여부 타격 점검',
          target: 'VALVE-A3',
        },
        {
          priority: 2,
          action: '챔버 인접부 상단/하단 열전대(TC-1, TC-2) 측정값 교차 검증',
          target: '온도 센서 모듈',
        },
        {
          priority: 3,
          action: '설비 인터록 작동 여부 확인 및 생산 일시 정지 검토',
          target: '설비 제어반',
        },
      ],
      escalate: true,
      confidence: 0.88,
    };
  }

  if (paramKey === 'pressure' && (isUcl || isLcl)) {
    return {
      summary: `챔버 압력(${anomalyContext.value}mbar)이 관리 범위를 이탈하였습니다. 도어 패킹 기밀 유지 또는 진공 펌프 성능 저하가 의심됩니다.`,
      root_cause: {
        primary: '챔버 전면 도어 실링 패킹 마모로 인한 압력 리크(Leak) (확률 70%)',
        secondary: '진공 펌프(PUMP-V1) 오일 오염으로 인한 흡입력 저하 (확률 25%)',
      },
      actions: [
        {
          priority: 1,
          action: '도어 개폐부 실링 고무 균열 및 이물질 끼임 여부 청소/점검',
          target: '도어 실링 패킹',
        },
        {
          priority: 2,
          action: '진공 배기 라인 체크 밸브 오작동 여부 확인',
          target: 'CHECK-V2',
        },
      ],
      escalate: false,
      confidence: 0.81,
    };
  }

  if (paramKey === 'flow_rate' && isDowntrend) {
    return {
      summary: `냉각수 유량이 연속 하락 트렌드(Nelson Rule 3)를 보이며 하한선에 근접하고 있습니다. 냉각 효율 저하에 따른 2차 품질 불량이 우려됩니다.`,
      root_cause: {
        primary: '냉각수 라인 입구 필터(FILTER-C1)의 슬러지 누적으로 인한 유속 감소 (확률 75%)',
        secondary: '순환 펌프(PUMP-C2) 모터 베이링 마모 및 과열 (확률 20%)',
      },
      actions: [
        {
          priority: 1,
          action: 'Y-스트레이너 필터(FILTER-C1) 바이패스 라인 전환 후 내부 청소',
          target: 'FILTER-C1',
        },
        {
          priority: 2,
          action: '순환 펌프 본체 진동 및 소음 측정 (비정상 진동 시 교체 준비)',
          target: 'PUMP-C2',
        },
      ],
      escalate: false,
      confidence: 0.85,
    };
  }

  if (paramKey === 'heater_power' && isUcl) {
    return {
      summary: `히터 출력(${anomalyContext.value}kW)이 관리 상한선(UCL: ${anomalyContext.ucl}kW)을 초과했습니다. 히터 제어 루프 이상 또는 과부하 상태가 의심됩니다.`,
      root_cause: {
        primary: 'PID 제어기 설정값 이탈 또는 제어 루프 내 피드백 신호 오류 (확률 60%)',
        secondary: '히터 소자(Heater Element) 일부 단락으로 인한 국부 과열 (확률 35%)',
      },
      actions: [
        { priority: 1, action: 'HMI에서 히터 출력 제어 모드 확인 및 수동 모드 전환 후 출력 제한', target: 'HMI 제어반' },
        { priority: 2, action: 'PID 파라미터(Kp/Ki/Kd) 설정값 원래 값과 비교 확인', target: 'PID 컨트롤러' },
        { priority: 3, action: '히터 소자별 전류 측정으로 단락 소자 식별 및 교체 준비', target: '히터 소자 모듈' },
      ],
      escalate: true,
      confidence: 0.83,
    };
  }

  if (paramKey === 'heater_power' && isLcl) {
    return {
      summary: `히터 출력(${anomalyContext.value}kW)이 관리 하한선(LCL: ${anomalyContext.lcl}kW) 미만으로 저하되었습니다. 온도 유지 불가로 품질 불량 위험이 있습니다.`,
      root_cause: {
        primary: '히터 전원 공급 계통(전압 강하 또는 차단기 트립) 이상 (확률 55%)',
        secondary: '히터 소자 단선으로 인한 유효 출력 감소 (확률 40%)',
      },
      actions: [
        { priority: 1, action: '히터 전원 분전반 차단기 상태 및 입력 전압 확인', target: '전원 분전반' },
        { priority: 2, action: '히터 소자 저항 측정으로 단선 소자 위치 파악', target: '히터 소자 모듈' },
      ],
      escalate: true,
      confidence: 0.79,
    };
  }

  if (paramKey === 'vibration' && isUcl) {
    return {
      summary: `설비 진동(${anomalyContext.value}mm/s)이 관리 상한선(UCL: ${anomalyContext.ucl}mm/s)을 초과했습니다. 회전부 마모 또는 구조적 공진이 의심됩니다.`,
      root_cause: {
        primary: '순환 펌프(PUMP-C2) 또는 냉각 팬 베어링 마모로 인한 편심 진동 (확률 70%)',
        secondary: '설비 고정 볼트 이완으로 인한 구조적 공진 발생 (확률 25%)',
      },
      actions: [
        { priority: 1, action: '청진기 또는 진동 분석기로 진동 발생 위치 특정', target: '순환 펌프·냉각 팬' },
        { priority: 2, action: '설비 하부 고정 볼트 토크 확인 및 재체결', target: '설비 프레임 고정부' },
        { priority: 3, action: '진동 지속 시 설비 일시 정지 및 베어링 교체 준비', target: 'PUMP-C2 베어링' },
      ],
      escalate: false,
      confidence: 0.86,
    };
  }

  if (paramKey === 'vibration' && isDowntrend === false && isLcl) {
    return {
      summary: `설비 진동(${anomalyContext.value}mm/s)이 비정상적으로 낮습니다. 진동 센서 이상 또는 설비 구동 중단 가능성이 있습니다.`,
      root_cause: {
        primary: '진동 센서(SENSOR-V1) 케이블 단선 또는 센서 불량 (확률 65%)',
        secondary: '냉각 팬 또는 펌프 구동 중단 (확률 30%)',
      },
      actions: [
        { priority: 1, action: '진동 센서 케이블 연결 상태 및 센서 출력 신호 확인', target: 'SENSOR-V1' },
        { priority: 2, action: '냉각 팬·펌프 실제 구동 여부 육안 확인', target: '냉각 계통' },
      ],
      escalate: false,
      confidence: 0.72,
    };
  }

  // Generic fallback
  return {
    summary: `${anomalyContext.parameter_label}에서 이상이 감지되었습니다. 측정값(${anomalyContext.value}${anomalyContext.unit})이 관리 한계를 벗어났으므로 즉각적인 현장 점검이 필요합니다.`,
    root_cause: {
      primary: '공정 파라미터 변동 또는 제어 루프 이상 (정밀 분석 중)',
      secondary: '센서 노후화 또는 통신 노이즈에 따른 일시적 오차 가능성',
    },
    actions: [
      {
        priority: 1,
        action: '관련 설비 파라미터(온도/압력/유량) 전체 모니터링 및 실측치 대조',
        target: anomalyContext.equipment_id,
      },
      {
        priority: 2,
        action: '현장 제어반 경보 이력 확인 및 수동 모드 전환 준비',
        target: '제어 시스템',
      },
    ],
    escalate: false,
    confidence: 0.65,
  };
}

// ── 메인 분석 함수 ────────────────────────────────────────────────────────
async function analyzeAnomaly(anomalyContext) {
  const startTime = Date.now();

  // RAG: 관련 지식 검색
  const violationTags = anomalyContext.violations.flatMap((v) => {
    const tags = [anomalyContext.parameter_key];
    if (v.description.includes('UCL') || v.description.includes('상한')) tags.push('ucl');
    if (v.description.includes('LCL') || v.description.includes('하한')) tags.push('lcl');
    if (v.description.includes('트렌드')) tags.push('downtrend');
    return tags;
  });

  const ragDocs = searchKnowledge(
    anomalyContext.parameter_label,
    anomalyContext.equipment_id,
    violationTags
  );

  let analysis;

  if (AI_MODE === 'mock') {
    // 실제 LLM 없이 즉시 반환 (PoC 시연용)
    await new Promise((r) => setTimeout(r, 800)); // 실제 API 지연 모의
    analysis = generateMockAnalysis(anomalyContext);
  } else {
    try {
      const llm = await getLLMClient();
      const prompt = buildPrompt(anomalyContext, ragDocs);
      const response = await llm.invoke(prompt);
      const rawText =
        typeof response === 'string' ? response : response.content;
      analysis = JSON.parse(rawText);
    } catch (err) {
      console.error('[AI Agent] LLM 호출 실패, Mock 응답으로 대체:', err.message);
      analysis = generateMockAnalysis(anomalyContext);
    }
  }

  return {
    ...analysis,
    rag_sources: ragDocs.map((d) => ({ id: d.id, title: d.title, type: d.type })),
    processing_time_ms: Date.now() - startTime,
    ai_mode: AI_MODE,
    analyzed_at: new Date().toISOString(),
  };
}

module.exports = { analyzeAnomaly };
