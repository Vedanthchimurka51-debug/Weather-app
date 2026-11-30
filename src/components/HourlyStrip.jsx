import { formatHour, formatTemp } from '../utils/formatters.js';
import { iconUrl, weatherInfo } from '../utils/themeMapper.js';

function buildSplinePath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function HourlyStrip({ hourly, unit }) {
  const colW = 70;
  const svgW = Math.max(hourly.length * colW, colW);
  const svgH = 34;
  const temps = hourly.map((h) => h.temp);
  const minT = Math.min(...temps);
  const spanT = Math.max(...temps) - minT || 1;

  const pts = hourly.map((h, i) => ({
    x: i * colW + 32,
    y: svgH - 7 - ((h.temp - minT) / spanT) * (svgH - 14),
  }));
  const spline = buildSplinePath(pts);

  return (
    <section className="card hourly" aria-label="Hourly forecast">
      <h2>Next 24 hours</h2>
      <div className="hourly-scroll">
        <div className="hourly-track" style={{ width: `${svgW - 6}px` }}>
          <div className="hourly-row">
            {hourly.map((h, i) => {
              const info = weatherInfo(h.code, h.isDay);
              return (
                <div className="hour" key={h.time}>
                  <span>{i === 0 ? 'Now' : formatHour(h.time)}</span>
                  <img src={iconUrl(info.icon)} width="26" height="26" alt={info.label} />
                  <strong>{formatTemp(h.temp, unit)}</strong>
                  <small>{h.precipProb >= 10 ? `${h.precipProb}%` : ''}</small>
                </div>
              );
            })}
          </div>
          {hourly.length > 1 && (
            <svg
              className="hourly-curve"
              width={svgW - 6}
              height={svgH}
              viewBox={`0 0 ${svgW - 6} ${svgH}`}
              aria-hidden="true"
            >
              <path d={spline} fill="none" stroke="rgba(255, 224, 118, 0.85)" strokeWidth="2.2" strokeLinecap="round" />
              {pts.map((p, i) => (
                <circle
                  key={hourly[i].time}
                  cx={p.x}
                  cy={p.y}
                  r={i === 0 ? 3.5 : 2.3}
                  fill={i === 0 ? '#fff' : 'rgba(255, 224, 118, 0.95)'}
                />
              ))}
            </svg>
          )}
        </div>
      </div>
    </section>
  );
}
