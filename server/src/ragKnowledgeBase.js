/**
 * RAG Knowledge Base (PoC 인메모리 버전)
 * 실제 환경에서는 Vector DB (Chroma, Pinecone, pgvector)로 교체
 *
 * 포함 데이터:
 * - 설비 OCAP 매뉴얼 (이상별 조치 절차)
 * - 과거 불량 이력 (최근 1년)
 * - 유지보수 이력
 */

const KNOWLEDGE_BASE = [
  {
    id: 'ocap_001',
    type: 'ocap',
    equipment: 'HTO-001',
    trigger: 'temperature_ucl',
    title: 'OCAP-T001: 챔버 온도 UCL 초과 대응 절차',
    content: `
      [발생 조건] 챔버 온도가 UCL(874°C) 초과 시
      [1차 점검] 냉각수 공급 밸브(VALVE-A3) 개도율 확인 → 정상 범위: 65~80%
      [2차 점검] 히터 PID 컨트롤러 설정값 확인 (설정: 850°C, 허용오차 ±5)
      [3차 점검] 열전대 센서(TC-3번) 단선 또는 드리프트 여부 확인
      [즉각 조치] 1) 냉각수 유량 수동으로 +20% 증가  2) 작업 일시 정지 고려
      [에스컬레이션] 30분 내 정상화 불가 시 설비 담당자 호출
    `,
    tags: ['temperature', 'ucl', 'cooling_valve', 'heater'],
  },
  {
    id: 'ocap_002',
    type: 'ocap',
    equipment: 'HTO-001',
    trigger: 'temperature_lcl',
    title: 'OCAP-T002: 챔버 온도 LCL 이탈 대응 절차',
    content: `
      [발생 조건] 챔버 온도가 LCL(826°C) 미만으로 이탈 시
      [1차 점검] 도어 실링(Door Sealing) 상태 확인 → 열 손실 여부
      [2차 점검] 히터 소자(Heater Element) 단락 여부 점검
      [3차 점검] 공정 가스(N2) 투입 유량 과다 여부 확인
      [즉각 조치] 히터 출력 수동 조정 (+10%)
    `,
    tags: ['temperature', 'lcl', 'heater', 'door_seal'],
  },
  {
    id: 'ocap_003',
    type: 'ocap',
    equipment: 'HTO-001',
    trigger: 'flow_rate_downtrend',
    title: 'OCAP-F001: 냉각수 유량 하락 트렌드 대응 절차',
    content: `
      [발생 조건] 냉각수 유량이 연속 하락 트렌드 (Nelson Rule 3) 감지 시
      [1차 점검] 냉각수 공급 라인 필터(FILTER-C1) 막힘 여부
      [2차 점검] 순환 펌프(PUMP-C2) 압력 및 RPM 확인
      [즉각 조치] 필터 점검 및 교체, 펌프 수동 재기동
      [예방 조치] 냉각수 유량 30일 트렌드 기반 필터 교체 주기 단축 고려
    `,
    tags: ['flow_rate', 'downtrend', 'cooling_filter', 'pump'],
  },
  {
    id: 'history_001',
    type: 'failure_history',
    equipment: 'HTO-001',
    date: '2025-11-15',
    title: '[불량 이력] 온도 UCL 이탈 → 냉각수 밸브 스틱 확인',
    content: `
      발생일: 2025-11-15 14:32
      현상: 챔버 온도 879°C 도달 (UCL+5°C)
      원인: 냉각수 공급 밸브(VALVE-A3) 내부 스케일 누적으로 인한 고착(Sticking)
      조치: 밸브 분해 청소 후 재조립, 정상화 소요 시간 45분
      재발 방지: 냉각수 연수처리(Softening) 주기 월1회→격주로 단축
    `,
    tags: ['temperature', 'ucl', 'valve_sticking', 'scale'],
  },
  {
    id: 'history_002',
    type: 'failure_history',
    equipment: 'HTO-001',
    date: '2025-09-03',
    title: '[불량 이력] 온도 UCL 이탈 → 열전대 드리프트',
    content: `
      발생일: 2025-09-03 09:17
      현상: 챔버 온도 882°C 표시 (UCL+8°C) — 실제 온도는 정상
      원인: TC-3번 열전대 노화로 인한 측정값 (+32°C) 오류 (허위 경보)
      조치: 열전대 교체, 교정(Calibration) 실시
      교훈: 온도 이탈 시 인접 TC 센서 값과 비교 필수
    `,
    tags: ['temperature', 'ucl', 'thermocouple', 'sensor_drift', 'false_alarm'],
  },
  {
    id: 'ocap_004',
    type: 'ocap',
    equipment: 'HTO-001',
    trigger: 'heater_power_ucl',
    title: 'OCAP-H001: 히터 출력 UCL 초과 대응 절차',
    content: `
      [발생 조건] 히터 출력이 UCL(97kW) 초과 시
      [1차 점검] HMI에서 히터 출력 제어 모드 확인 (Auto/Manual)
      [2차 점검] PID 컨트롤러 설정값(Kp/Ki/Kd) 이상 여부 확인
      [3차 점검] 히터 소자별 전류 측정으로 국부 과열 소자 식별
      [즉각 조치] 히터 출력 수동 제한 (최대 90kW), 과열 소자 격리
      [에스컬레이션] 히터 소자 교체 필요 시 설비 담당자 호출
    `,
    tags: ['heater_power', 'ucl', 'heater', 'pid'],
  },
  {
    id: 'ocap_005',
    type: 'ocap',
    equipment: 'HTO-001',
    trigger: 'heater_power_lcl',
    title: 'OCAP-H002: 히터 출력 LCL 이탈 대응 절차',
    content: `
      [발생 조건] 히터 출력이 LCL(73kW) 미만으로 저하 시
      [1차 점검] 전원 분전반 차단기 트립 여부 확인
      [2차 점검] 입력 전압 정상 범위(380V ±5%) 확인
      [3차 점검] 히터 소자 저항 측정으로 단선 위치 파악
      [즉각 조치] 차단기 재투입 후 출력 모니터링
    `,
    tags: ['heater_power', 'lcl', 'heater', 'power_supply'],
  },
  {
    id: 'ocap_006',
    type: 'ocap',
    equipment: 'HTO-001',
    trigger: 'vibration_ucl',
    title: 'OCAP-V001: 설비 진동 UCL 초과 대응 절차',
    content: `
      [발생 조건] 설비 진동이 UCL(3.4mm/s) 초과 시
      [1차 점검] 청진기로 진동 발생 위치(펌프·팬·프레임) 특정
      [2차 점검] 설비 하부 고정 볼트 4개소 토크렌치로 재체결
      [3차 점검] PUMP-C2 베어링 온도 측정 (정상: 60°C 이하)
      [즉각 조치] 진동 지속 시 설비 감속 운전 또는 일시 정지
      [예방 조치] 3개월 주기 베어링 상태 주기 점검 실시
    `,
    tags: ['vibration', 'ucl', 'bearing', 'pump', 'fan'],
  },
  {
    id: 'history_003',
    type: 'failure_history',
    equipment: 'HTO-001',
    date: '2026-01-08',
    title: '[불량 이력] 히터 출력 UCL 초과 → PID 파라미터 초기화',
    content: `
      발생일: 2026-01-08 10:15
      현상: 히터 출력 102kW 도달 (UCL+5kW)
      원인: PLC 펌웨어 업데이트 후 PID 파라미터 초기화로 Kp 값 과대 설정
      조치: PID 파라미터 원복 (Kp=1.2, Ki=0.08, Kd=0.05), 정상화 소요 10분
      재발 방지: 펌웨어 업데이트 전 PID 설정값 백업 절차 수립
    `,
    tags: ['heater_power', 'ucl', 'pid', 'firmware'],
  },
  {
    id: 'history_004',
    type: 'failure_history',
    equipment: 'HTO-001',
    date: '2025-12-20',
    title: '[불량 이력] 설비 진동 UCL 초과 → 펌프 베어링 교체',
    content: `
      발생일: 2025-12-20 15:40
      현상: 진동 4.1mm/s 도달 (UCL+0.7mm/s), 이상 소음 동반
      원인: PUMP-C2 임펠러 측 볼 베어링(6205) 마모로 인한 편심 회전
      조치: 베어링 교체, 재조립 후 정상화 (진동 1.8mm/s)
      교훈: 베어링 교체 주기 1년 → 6개월로 단축
    `,
    tags: ['vibration', 'ucl', 'bearing', 'pump'],
  },
  {
    id: 'maintenance_001',
    type: 'maintenance',
    equipment: 'HTO-001',
    date: '2026-03-20',
    title: '[유지보수] 냉각수 필터 교체 및 밸브 점검',
    content: `
      작업일: 2026-03-20
      작업 내용: FILTER-C1 교체 (교체 주기: 60일)
      밸브 A3 개도 점검 → 정상 확인 (개도율 72%)
      펌프 C2 진동 측정 → 정상 범위 내
      다음 정기 점검 예정일: 2026-05-20
    `,
    tags: ['maintenance', 'filter_replacement', 'valve_check', 'pump'],
  },
];

function searchKnowledge(query, equipment_id, violation_tags = []) {
  const queryLower = query.toLowerCase();
  const results = KNOWLEDGE_BASE.filter((doc) => {
    if (doc.equipment !== equipment_id) return false;

    const tagMatch = violation_tags.some((tag) => doc.tags.includes(tag));
    const textMatch =
      doc.content.toLowerCase().includes(queryLower) ||
      doc.title.toLowerCase().includes(queryLower);

    return tagMatch || textMatch;
  });

  // 관련도 순 정렬: OCAP > 최근 이력 > 유지보수
  const typeOrder = { ocap: 0, failure_history: 1, maintenance: 2 };
  results.sort((a, b) => typeOrder[a.type] - typeOrder[b.type]);

  return results.slice(0, 3); // Top 3 컨텍스트
}

module.exports = { searchKnowledge, KNOWLEDGE_BASE };
