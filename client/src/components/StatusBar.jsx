export function StatusBar({ connected, eventCount, onHelp }) {
  return (
    <header className="status-bar">
      <div className="status-left">
        <span className="brand">SPC</span>
        <span className="brand-sub">AI 이상 감지 대시보드</span>
      </div>

      <div className="status-right">
        {eventCount > 0 && (
          <span className="event-count-badge">{eventCount} events</span>
        )}
        <div className={`conn-badge ${connected ? 'live' : ''}`}>
          <span className="conn-dot" />
          {connected ? 'LIVE' : 'CONNECTING'}
        </div>
        <button className="help-btn" onClick={onHelp} title="넬슨 룰 도움말">?</button>
      </div>
    </header>
  );
}
