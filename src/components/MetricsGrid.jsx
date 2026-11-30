import { aqiLevel, formatTime, formatWind, uvLevel, windDirection } from '../utils/formatters.js';

function Metric({ title, value, note, children }) {
  return (
    <div className="card metric">
      <h2>{title}</h2>
      <p className="big">{value}</p>
      {note && <p className="muted">{note}</p>}
      {children}
    </div>
  );
}

export default function MetricsGrid({ metrics: m, current, unit }) {
  const start = new Date(m.sunrise).getTime();
  const end = new Date(m.sunset).getTime();
  const sunSpan = end - start || 1;
  const sunPct = Math.min(
    1,
    Math.max(0, (new Date(current.time).getTime() - start) / sunSpan),
  );
  const aqiPct = m.aqiUS == null ? null : Math.min(m.aqiUS / 300, 1) * 100;
  const uvPct = m.uv == null ? null : Math.min(m.uv / 11, 1) * 100;
  const humPct = Math.min(100, Math.max(0, m.humidity ?? 0));

  // Quadratic Bezier point along sunrise->sunset solar arc
  const arcX = 12 + 156 * sunPct;
  const arcY = (1 - sunPct) * (1 - sunPct) * 52 + 2 * (1 - sunPct) * sunPct * 4 + sunPct * sunPct * 52;

  return (
    <section className="metrics" aria-label="Weather details">
      <Metric
        title="Wind"
        value={formatWind(m.windSpeed, unit)}
        note={`From the ${windDirection(m.windDir)}`}
      >
        <div className="compass-wrap" aria-hidden="true">
          <svg className="compass" width="68" height="68" viewBox="0 0 68 68">
            <circle cx="34" cy="34" r="28" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" strokeDasharray="2 3" />
            <text x="34" y="13" textAnchor="middle" fill="rgba(255,255,255,0.72)" fontSize="8" fontWeight="600">N</text>
            <text x="58" y="37" textAnchor="middle" fill="rgba(255,255,255,0.55)" fontSize="8">E</text>
            <text x="34" y="61" textAnchor="middle" fill="rgba(255,255,255,0.55)" fontSize="8">S</text>
            <text x="10" y="37" textAnchor="middle" fill="rgba(255,255,255,0.55)" fontSize="8">W</text>
            <g transform={`rotate(${m.windDir} 34 34)`}>
              <line x1="34" y1="47" x2="34" y2="21" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
              <polygon points="34,17 30.5,24 37.5,24" fill="#fff" />
              <circle cx="34" cy="34" r="2.5" fill="#fff" />
            </g>
          </svg>
        </div>
      </Metric>

      <Metric
        title="UV index"
        value={m.uv == null ? '–' : Math.round(m.uv)}
        note={uvLevel(m.uv)}
      >
        <div className="scale uv-scale" aria-hidden="true">
          {uvPct != null && <i style={{ left: `${uvPct}%` }} />}
        </div>
      </Metric>

      <Metric
        title="Air quality"
        value={m.aqiUS ?? '–'}
        note={`${aqiLevel(m.aqiUS)} · PM2.5 ${m.pm25 == null ? '–' : `${Math.round(m.pm25)} µg/m³`}`}
      >
        <div className="scale" aria-hidden="true">
          {aqiPct != null && <i style={{ left: `${aqiPct}%` }} />}
        </div>
      </Metric>

      <Metric
        title="Humidity"
        value={`${Math.round(m.humidity)}%`}
        note={`Pressure ${Math.round(m.pressure)} hPa`}
      >
        <div className="sun-track" aria-hidden="true">
          <i style={{ width: `${humPct}%` }} />
        </div>
      </Metric>

      <Metric title="Sun" value={formatTime(m.sunrise)} note={`Sunset ${formatTime(m.sunset)}`}>
        <svg className="solar-arc" viewBox="0 0 180 62" aria-hidden="true">
          <line x1="8" y1="52" x2="172" y2="52" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
          <path
            d="M 12 52 Q 90 4 168 52"
            fill="none"
            stroke="rgba(255,255,255,0.38)"
            strokeWidth="2"
            strokeDasharray="3 3"
          />
          <circle cx={arcX} cy={arcY} r="5.5" fill="#ffe066" stroke="#fff" strokeWidth="1.5" />
        </svg>
      </Metric>
    </section>
  );
}
