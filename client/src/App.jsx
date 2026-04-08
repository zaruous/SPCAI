import React, { useState } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { SpcChart } from './components/SpcChart';
import { AiInsightPanel } from './components/AiInsightPanel';
import { StatusBar } from './components/StatusBar';
import { ScenarioControls } from './components/ScenarioControls';
import { HelpModal } from './components/HelpModal';
import EventHistoryTable from './components/EventHistoryTable';

export default function App() {
  const { connected, chartData, currentEvent, eventHistory, equipmentConfig, dismissEvent, selectEvent, updateEventFeedback } =
    useWebSocket();
  const [showHelp, setShowHelp] = useState(false);

  // 파라미터 목록: DB 기준정보 우선, 없으면 수신 데이터 키 순서 사용
  const params = equipmentConfig?.parameters?.map(p => p.param_key)
    ?? Object.keys(chartData);

  return (
    <div className={`app-layout ${currentEvent ? 'has-panel' : ''}`}>
      <StatusBar connected={connected} eventCount={eventHistory.length} onHelp={() => setShowHelp(true)} />
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}

      <ScenarioControls />

      {/* 메인 영역 */}
      <main className="chart-area">
        {/* 상단: 실시간 SPC 차트 그리드 */}
        <div className="chart-section-title">실시간 공정 모니터링</div>
        <div className="chart-grid" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {params.map((param) => {
            const paramCfg = equipmentConfig?.parameters?.find(p => p.param_key === param);
            return (
              <SpcChart
                key={param}
                paramKey={param}
                data={chartData[param] ?? []}
                config={paramCfg}
              />
            );
          })}
        </div>

        {/* 하단: 이상 발생 이력 테이블 */}
        <div style={{ marginTop: 24 }}>
          <EventHistoryTable 
            events={eventHistory} 
            onSelectEvent={selectEvent}
            currentEventId={currentEvent?.event_id}
          />
        </div>
      </main>

      {/* 우측 슬라이드인: AI 분석 패널 */}
      <AiInsightPanel
        event={currentEvent}
        onFeedback={updateEventFeedback}
        onDismiss={dismissEvent}
      />
    </div>
  );
}
