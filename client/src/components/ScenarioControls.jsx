export function ScenarioControls() {
  const trigger = async (scenario) => {
    await fetch('/api/trigger-anomaly', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenario }),
    });
  };

  return (
    <div className="scenario-panel">
      <span className="scenario-label">시나리오</span>
      <div className="scenario-sep" />
      <button className="scenario-btn critical" onClick={() => trigger('ucl_breach')}>
        온도 UCL 이탈
      </button>
      <button className="scenario-btn warning" onClick={() => trigger('downtrend')}>
        유량 하락 트렌드
      </button>
      <button className="scenario-btn normal" onClick={() => trigger('normal')}>
        정상 복귀
      </button>
    </div>
  );
}
