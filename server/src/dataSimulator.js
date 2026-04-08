/**
 * 설비 센서 데이터 시뮬레이터
 * 실제 환경에서는 MES/SCADA OPC-UA 또는 Kafka Consumer로 교체
 *
 * 설비·파라미터 기준정보는 equipmentStore(DB)에서 읽어옴
 */

const equipmentStore = require('./equipmentStore');

const EQUIPMENT_ID = 'HTO-001';

// 시뮬레이터 기동 시 DB에서 설정 캐시 (변경 시 서버 재시작 필요)
function loadConfig() {
  const equipment = equipmentStore.getEquipment(EQUIPMENT_ID);
  if (!equipment) throw new Error(`[Simulator] 설비 정보 없음: ${EQUIPMENT_ID}`);

  const paramMap = {};
  for (const p of equipment.parameters) {
    paramMap[p.param_key] = {
      label: p.label,
      unit:  p.unit,
      mean:  p.mean,
      sigma: p.sigma,
      ucl:   p.ucl,
      lcl:   p.lcl,
    };
  }

  return { equipment, paramMap };
}

let _config = loadConfig();

// 외부에서 설정을 갱신할 때 호출
function reloadConfig() {
  _config = loadConfig();
  console.log('[Simulator] 설비 기준정보 재로딩 완료');
}

// 이상 시나리오 주입 (PoC 시연용)
let anomalyScenario  = null;
let anomalyStartTime = null;
const ANOMALY_DURATION_MS = 60000; // 1분

function setAnomaly(scenario) {
  anomalyScenario  = scenario;
  anomalyStartTime = Date.now();
}

function generateDataPoint() {
  const now = Date.now();
  const { equipment, paramMap } = _config;

  // 이상 시나리오 만료 처리
  if (anomalyScenario && now - anomalyStartTime > ANOMALY_DURATION_MS) {
    anomalyScenario = null;
  }

  const dataPoint = {
    timestamp:      new Date().toISOString(),
    equipment_id:   equipment.equipment_id,
    equipment_name: equipment.name,
    values:         {},
  };

  for (const [param, cfg] of Object.entries(paramMap)) {
    const baseNoise = (Math.random() - 0.5) * 2 * cfg.sigma;
    let value;

    if (anomalyScenario === 'ucl_breach' && param === 'temperature') {
      value = cfg.mean + cfg.sigma * 3.5 + Math.random() * cfg.sigma;
    } else if (anomalyScenario === 'downtrend' && param === 'flow_rate') {
      const elapsed = (now - anomalyStartTime) / 1000;
      value = cfg.mean - elapsed * 0.3 + baseNoise * 0.5;
    } else {
      value = cfg.mean + baseNoise * 0.4;
    }

    dataPoint.values[param] = {
      label: cfg.label,
      unit:  cfg.unit,
      value: parseFloat(value.toFixed(2)),
      ucl:   cfg.ucl,
      lcl:   cfg.lcl,
      mean:  cfg.mean,
      sigma: cfg.sigma,
    };
  }

  return dataPoint;
}

module.exports = { generateDataPoint, setAnomaly, reloadConfig };
