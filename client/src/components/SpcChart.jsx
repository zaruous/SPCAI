import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Dot,
} from 'recharts';

// 서버 DB 기준정보가 로드되기 전 fallback
const FALLBACK_CONFIG = {
  temperature: { label: '챔버 온도',   unit: '°C',    color: '#ff801f' },
  pressure:    { label: '챔버 압력',   unit: 'mbar',  color: '#3b9eff' },
  flow_rate:   { label: '냉각수 유량', unit: 'L/min', color: '#11ff99' },
};

function ViolationDot(props) {
  const { cx, cy, payload, stroke } = props;
  if (!cx || !cy) return null;

  if (payload?.has_violation) {
    return (
      <g>
        <circle cx={cx} cy={cy} r={10} fill="rgba(255,32,71,0.12)" />
        <circle cx={cx} cy={cy} r={5}  fill="#ff2047" stroke="#000" strokeWidth={1.5} />
      </g>
    );
  }
  return <circle cx={cx} cy={cy} r={2.5} fill={stroke} opacity={0.7} />;
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  return (
    <div className="chart-tooltip">
      <div className="tooltip-time">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="tooltip-row">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="tooltip-value mono">{p.value?.toFixed(2)}</span>
        </div>
      ))}
      {d?.has_violation && (
        <div className="tooltip-alert">⬤ 이상 감지</div>
      )}
    </div>
  );
}

export function SpcChart({ paramKey, data, config: configProp }) {
  // DB에서 내려온 config 우선, 없으면 fallback
  const config = configProp
    ? { label: configProp.label, unit: configProp.unit, color: configProp.color }
    : FALLBACK_CONFIG[paramKey];

  if (!config) return null;

  const lastPoint = data[data.length - 1];
  const ucl  = lastPoint?.[`${paramKey}_ucl`];
  const lcl  = lastPoint?.[`${paramKey}_lcl`];
  const mean = lastPoint?.[`${paramKey}_mean`];

  const hasViolation = lastPoint?.has_violation;

  const yValues = data.map((d) => d[paramKey]).filter(Boolean);
  const sigma = ucl && mean ? (ucl - mean) / 3 : 1;
  const yPad  = sigma * 2;
  const yMin  = Math.min(...yValues, lcl ?? Infinity) - yPad;
  const yMax  = Math.max(...yValues, ucl ?? -Infinity) + yPad;

  return (
    <div className={`chart-card ${hasViolation ? 'violation' : ''}`}>
      <div className="chart-header">
        <h3 className="chart-title">
          <span className="chart-dot" style={{ backgroundColor: config.color }} />
          {config.label}
        </h3>
        <div className="chart-limits">
          <span className="limit-ucl">UCL {ucl}</span>
          <span className="limit-cl">CL {mean}</span>
          <span className="limit-lcl">LCL {lcl}</span>
          <span className="limit-unit">{config.unit}</span>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={data} margin={{ top: 6, right: 40, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(214,235,253,0.06)" />
          <XAxis
            dataKey="time"
            tick={{ fontSize: 10, fill: '#464a4d', fontFamily: 'DM Mono, monospace' }}
            interval="preserveStartEnd"
            axisLine={{ stroke: 'rgba(214,235,253,0.1)' }}
            tickLine={false}
          />
          <YAxis
            domain={[yMin, yMax]}
            tick={{ fontSize: 10, fill: '#464a4d', fontFamily: 'DM Mono, monospace' }}
            width={46}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<CustomTooltip />} />

          {ucl !== undefined && (
            <ReferenceLine
              y={ucl} stroke="rgba(255,32,71,0.5)" strokeDasharray="5 3" strokeWidth={1}
              label={{ value: 'UCL', position: 'right', fill: 'rgba(255,32,71,0.7)', fontSize: 10, fontFamily: 'DM Mono, monospace' }}
            />
          )}
          {mean !== undefined && (
            <ReferenceLine
              y={mean} stroke="rgba(214,235,253,0.18)" strokeDasharray="4 4" strokeWidth={1}
              label={{ value: 'CL', position: 'right', fill: 'rgba(214,235,253,0.3)', fontSize: 10, fontFamily: 'DM Mono, monospace' }}
            />
          )}
          {lcl !== undefined && (
            <ReferenceLine
              y={lcl} stroke="rgba(59,158,255,0.5)" strokeDasharray="5 3" strokeWidth={1}
              label={{ value: 'LCL', position: 'right', fill: 'rgba(59,158,255,0.7)', fontSize: 10, fontFamily: 'DM Mono, monospace' }}
            />
          )}

          <Line
            type="monotone"
            dataKey={paramKey}
            stroke={config.color}
            strokeWidth={1.5}
            dot={<ViolationDot />}
            activeDot={{ r: 5, fill: config.color, stroke: '#000', strokeWidth: 1 }}
            isAnimationActive={false}
            name={config.label}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
