import React from 'react';

const EventHistoryTable = ({ events, onSelectEvent, currentEventId }) => {
  if (!events || events.length === 0) {
    return (
      <div className="event-history-empty">
        과거 발생된 이상 이벤트 내역이 없습니다.
      </div>
    );
  }

  return (
    <div className="event-history-container">
      <div className="section-header">
        <h3>이상 발생 이력 (최근 100건)</h3>
      </div>
      <div className="table-wrapper">
        <table className="history-table">
          <thead>
            <tr>
              <th>발생 시각</th>
              <th>설비명</th>
              <th>파라미터</th>
              <th>측정값</th>
              <th>위반 내용</th>
              <th>AI 분석</th>
              <th>조치</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => {
              const isSelected = currentEventId === event.event_id;
              const hasAnalysis = event.ai_status === 'done';
              const isCritical = event.violations?.some(v => v.severity === 'critical');
              const feedbackApplied = event.feedback?.applied;

              return (
                <tr 
                  key={event.event_id} 
                  className={`${isSelected ? 'selected' : ''} ${isCritical ? 'critical-row' : ''}`}
                  onClick={() => onSelectEvent(event)}
                >
                  <td>{new Date(event.timestamp).toLocaleString('ko-KR', {
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit'
                  })}</td>
                  <td>{event.equipment_name}</td>
                  <td>{event.parameter_label}</td>
                  <td className="value-cell">{event.value}{event.unit}</td>
                  <td>
                    <span className={`severity-badge ${isCritical ? 'critical' : 'warning'}`}>
                      {event.violations?.[0]?.description || '이상 감지'}
                    </span>
                  </td>
                  <td>
                    {event.ai_status === 'analyzing' ? (
                      <span className="status-analyzing">분석 중...</span>
                    ) : hasAnalysis ? (
                      <span className="status-done">완료 ({(event.analysis.confidence * 100).toFixed(0)}%)</span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td>
                    {feedbackApplied === true ? (
                      <span className="feedback-badge applied">조치완료</span>
                    ) : feedbackApplied === false ? (
                      <span className="feedback-badge pending">미조치 (수정가능)</span>
                    ) : (
                      <span className="feedback-badge pending">대기</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default EventHistoryTable;
