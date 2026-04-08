import { useState } from 'react';

const SEV_CLASS = { critical: 'critical', warning: 'warning', info: 'info' };

function ConfidenceBar({ value }) {
  const pct   = Math.round(value * 100);
  const color = pct >= 80 ? 'var(--green-4)' : pct >= 60 ? 'var(--yellow-9)' : 'var(--red-5)';
  return (
    <div className="confidence-row">
      <span className="confidence-label-text">신뢰도</span>
      <div className="conf-bar-track">
        <div className="conf-bar-fill" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <span className="conf-pct mono" style={{ color }}>{pct}%</span>
    </div>
  );
}

function SkeletonLoading() {
  return (
    <div className="skeleton-block">
      {[['90%', '70%'], ['85%', '60%', '75%'], ['80%', '65%']].map((lines, i) => (
        <div key={i} className="skeleton-insight">
          <div className="skeleton-insight-head" />
          <div className="skeleton-insight-body">
            {lines.map((w, j) => (
              <div key={j} className="sk" style={{ width: w }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function AiInsightPanel({ event, onFeedback, onDismiss }) {
  const [showDetail, setShowDetail] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [comment, setComment] = useState('');

  if (!event) return null;

  const { analysis, ai_status, event_id, parameter_label, value, unit, violations, feedback } = event;
  const isAnalyzing = ai_status === 'analyzing';
  const hasFeedback = !!feedback;
  const isFinalFeedback = hasFeedback && feedback.applied === true;
  const isEditable    = hasFeedback && feedback.applied === false; // 미조치 → 재편집 가능

  const handleFeedback = async (applied) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('http://localhost:5073/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_id, applied, comment: comment.trim() || undefined }),
      });
      if (res.ok) {
        onFeedback?.({ event_id, applied, comment: comment.trim() || undefined });
      }
    } catch (err) {
      console.error('[Feedback] 전송 실패:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasCritical = violations?.some((v) => v.severity === 'critical');

  return (
    <aside className="ai-panel">
      {/* 헤더 */}
      <div className="ai-panel-header">
        <div className="ai-panel-title-group">
          <span className="ai-panel-eyebrow">AI Insight</span>
          <div className="ai-panel-title">
            이상 분석
            {isAnalyzing && <span className="analyzing-pill">분석 중</span>}
          </div>
        </div>
        <button className="dismiss-btn" onClick={onDismiss} title="닫기">✕</button>
      </div>

      {/* 이벤트 요약 카드 */}
      <div className="ai-panel-body">
        <div className={`event-card ${hasCritical ? 'critical' : ''}`}>
          <div className="violation-tags">
            {violations?.map((v, i) => (
              <span key={i} className={`v-tag ${SEV_CLASS[v.severity] || 'warning'}`}>
                {v.severity === 'critical' ? '⬤' : '◆'} {v.description}
              </span>
            ))}
          </div>
          <div className="event-value-row">
            <span className="event-param-label">{parameter_label}</span>
            <span className="event-value-number">{value}</span>
            <span className="event-value-unit">{unit}</span>
          </div>
        </div>

        {isAnalyzing ? (
          <SkeletonLoading />
        ) : analysis ? (
          <>
            {/* ① 현상 요약 */}
            <div className="insight-block">
              <div className="insight-block-header">
                <span className="insight-step-num">1</span>
                <span className="insight-block-label">이상 현상</span>
              </div>
              <div className="insight-block-body">
                <p className="insight-summary-text">{analysis.summary}</p>
              </div>
            </div>

            {/* ② 추정 원인 */}
            <div className="insight-block">
              <div className="insight-block-header">
                <span className="insight-step-num">2</span>
                <span className="insight-block-label">AI 추정 원인</span>
              </div>
              <div className="insight-block-body">
                <div className="cause-rows">
                  <div className="cause-row primary">
                    <span className="cause-rank-badge">1순위</span>
                    <span className="cause-text">{analysis.root_cause?.primary}</span>
                  </div>
                  {analysis.root_cause?.secondary && (
                    <div className="cause-row secondary">
                      <span className="cause-rank-badge">2순위</span>
                      <span className="cause-text">{analysis.root_cause?.secondary}</span>
                    </div>
                  )}
                </div>
                <ConfidenceBar value={analysis.confidence ?? 0} />
              </div>
            </div>

            {/* ③ 즉각 조치 */}
            <div className="insight-block">
              <div className="insight-block-header">
                <span className="insight-step-num">3</span>
                <span className="insight-block-label">즉각 조치</span>
              </div>
              <div className="insight-block-body">
                <ol className="action-list">
                  {analysis.actions?.length > 0 ? (
                    analysis.actions.map((a) => (
                      <li key={a.priority} className="action-item">
                        <span className="action-priority mono">P{a.priority}</span>
                        <div className="action-body">
                          <span className="action-target-label">{a.target}</span>
                          <span className="action-text">{a.action}</span>
                        </div>
                      </li>
                    ))
                  ) : (
                    <li className="action-item-empty">조치 정보를 불러올 수 없습니다.</li>
                  )}
                </ol>
                {analysis.escalate && (
                  <div className="escalate-bar">
                    ⚡ 30분 내 미해결 시 설비 담당자 즉시 호출 필요
                  </div>
                )}
              </div>
            </div>

            {/* 상세 근거 */}
            <button className="detail-toggle" onClick={() => setShowDetail(!showDetail)}>
              {showDetail ? '▲ 접기' : '▼ RAG 참조 근거 보기'}
            </button>

            {showDetail && (
              <div className="detail-block">
                <span className="rag-section-label">참조 문서</span>
                {analysis.rag_sources?.map((s) => (
                  <div key={s.id} className="rag-doc-item">
                    <span className={`rag-type-chip ${s.type}`}>
                      {s.type === 'ocap' ? 'OCAP' : s.type === 'failure_history' ? '불량이력' : '유지보수'}
                    </span>
                    <span className="rag-doc-title">{s.title}</span>
                  </div>
                ))}
                <div className="ai-meta-row">
                  <span className="ai-meta-chip mono">{analysis.processing_time_ms}ms</span>
                  <span className="ai-meta-chip mono">{analysis.ai_mode}</span>
                  <span className="ai-meta-chip mono">{new Date(analysis.analyzed_at).toLocaleTimeString('ko-KR')}</span>
                </div>
              </div>
            )}

            {/* 피드백 루프 */}
            {isFinalFeedback ? (
              /* 조치완료 — 잠금 상태, 시간 정보 표시 */
              <div className="feedback-done">
                <span style={{ fontSize: 16 }}>✓</span>
                <div>
                  <div style={{ fontWeight: 600 }}>조치 완료</div>
                  <div className="feedback-done-meta">
                    <span>기록: {new Date(feedback.recorded_at).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    {feedback.action_completed_at && (
                      <span>완료: {new Date(feedback.action_completed_at).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    )}
                  </div>
                  {feedback.comment && (
                    <div className="feedback-done-comment">"{feedback.comment}"</div>
                  )}
                </div>
              </div>
            ) : (
              /* 대기 또는 미조치(재편집) — 입력 폼 */
              <div className="feedback-block">
                {isEditable && (
                  <p className="feedback-reedit-notice">미조치 상태입니다. 조치 후 다시 기록할 수 있습니다.</p>
                )}
                <p className="feedback-question">
                  AI 조치 가이드를 적용하셨나요?<br />
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    피드백은 AI 모델 개선에 활용됩니다.
                  </span>
                </p>
                <textarea
                  className="feedback-comment-input"
                  placeholder="실제 조치 내용을 입력하세요 (선택)"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={isSubmitting}
                  rows={2}
                />
                <div className="feedback-btn-row">
                  <button className="feedback-btn applied" onClick={() => handleFeedback(true)} disabled={isSubmitting}>
                    {isSubmitting ? '전송 중...' : '✓ 적용 완료'}
                  </button>
                  <button className="feedback-btn not-applied" onClick={() => handleFeedback(false)} disabled={isSubmitting}>
                    {isSubmitting ? '...' : '✗ 미적용'}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </aside>
  );
}
