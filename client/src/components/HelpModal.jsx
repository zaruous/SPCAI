import { useEffect } from 'react';

const NELSON_RULES = [
  {
    rule: 1,
    label: 'Rule 1 — 관리 한계 이탈',
    severity: 'critical',
    condition: '최신 1점이 UCL 또는 LCL을 초과',
    meaning: '공정이 즉각적으로 관리 범위를 벗어난 상태. 원인 파악 및 즉각 조치 필요.',
    visual: ['●', '●', '●', '●', '◆UCL 초과'],
  },
  {
    rule: 2,
    label: 'Rule 2 — 중심선 편향',
    severity: 'warning',
    condition: '연속 9점이 모두 중심선의 같은 쪽에 위치',
    meaning: '공정 평균이 이동했을 가능성. 설비 드리프트, 원재료 변경 등이 원인.',
    visual: ['↑', '↑', '↑', '↑', '↑', '↑', '↑', '↑', '↑'],
  },
  {
    rule: 3,
    label: 'Rule 3 — 단조 트렌드',
    severity: 'warning',
    condition: '연속 6점이 지속적으로 증가 또는 감소',
    meaning: '공구 마모, 필터 막힘 등 점진적 열화 현상. 예방 조치 시점.',
    visual: ['↗', '↗', '↗', '↗', '↗', '↗'],
  },
  {
    rule: 5,
    label: 'Rule 5 — 분산 증가',
    severity: 'warning',
    condition: '연속 3점 중 2점이 2σ 이상 이탈 (동일 방향)',
    meaning: '공정 변동성이 증가하는 신호. 설비 진동, 원재료 불균일 등이 원인.',
    visual: ['●', '2σ↑', '●', '2σ↑', '●'],
  },
];

const PENDING_RULES = [4, 6, 7, 8];

export function HelpModal({ onClose }) {
  // ESC 키로 닫기
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-eyebrow">도움말</span>
            <h2 className="modal-title">넬슨 룰 (Nelson Rules)</h2>
          </div>
          <button className="dismiss-btn" onClick={onClose} title="닫기">✕</button>
        </div>

        {/* 본문 */}
        <div className="modal-body">
          <p className="modal-desc">
            넬슨 룰은 통계적 공정 관리(SPC)에서 공정 이상을 감지하기 위한 8가지 규칙입니다.
            이 대시보드는 현재 아래 <strong>4가지 룰</strong>을 실시간으로 적용하고 있습니다.
          </p>

          <div className="modal-rules-grid">
            {NELSON_RULES.map((r) => (
              <div key={r.rule} className={`modal-rule-card ${r.severity}`}>
                <div className="modal-rule-header">
                  <span className={`modal-rule-badge ${r.severity}`}>
                    {r.severity === 'critical' ? '⬤ CRITICAL' : '◆ WARNING'}
                  </span>
                  <span className="modal-rule-number">Rule {r.rule}</span>
                </div>
                <div className="modal-rule-label">{r.label}</div>
                <div className="modal-rule-condition">{r.condition}</div>
                <p className="modal-rule-meaning">{r.meaning}</p>
              </div>
            ))}
          </div>

          {/* 미구현 룰 안내 */}
          <div className="modal-pending-block">
            <span className="modal-pending-label">미적용 룰</span>
            <div className="modal-pending-chips">
              {PENDING_RULES.map((r) => (
                <span key={r} className="modal-pending-chip">Rule {r}</span>
              ))}
            </div>
            <span className="modal-pending-desc">추후 단계적 적용 예정</span>
          </div>

          {/* 판단 기준 */}
          <div className="modal-spec-block">
            <div className="modal-spec-title">적용 기준</div>
            <div className="modal-spec-rows">
              <div className="modal-spec-row">
                <span className="modal-spec-key">모니터링 주기</span>
                <span className="modal-spec-val mono">5초</span>
              </div>
              <div className="modal-spec-row">
                <span className="modal-spec-key">히스토리 윈도우</span>
                <span className="modal-spec-val mono">최근 30 포인트</span>
              </div>
              <div className="modal-spec-row">
                <span className="modal-spec-key">AI 분석 쿨다운</span>
                <span className="modal-spec-val mono">30초</span>
              </div>
              <div className="modal-spec-row">
                <span className="modal-spec-key">대상 설비</span>
                <span className="modal-spec-val mono">HTO-001 열처리 오븐</span>
              </div>
              <div className="modal-spec-row">
                <span className="modal-spec-key">모니터링 파라미터</span>
                <span className="modal-spec-val mono">챔버 온도 / 챔버 압력 / 냉각수 유량</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
