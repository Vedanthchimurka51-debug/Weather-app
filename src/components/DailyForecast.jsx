import { useState } from 'react';
import { formatDay, formatTemp } from '../utils/formatters.js';
import { iconUrl, weatherInfo } from '../utils/themeMapper.js';

function buildSpline(points) {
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

export default function DailyForecast({ daily, unit }) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (!daily || daily.length === 0) return null;

  const safeIdx = Math.min(activeIndex, daily.length - 1);
  const selected = daily[safeIdx];
  const selectedInfo = weatherInfo(selected.code, true);

  const lo = Math.min(...daily.map((d) => d.min));
  const hi = Math.max(...daily.map((d) => d.max));
  const span = hi - lo || 1;

  const W = 360;
  const H = 180;
  const padX = 24;
  const padTop = 26;
  const padBottom = 40;
  const plotH = H - padTop - padBottom;
  const colStep = daily.length > 1 ? (W - padX * 2) / (daily.length - 1) : 0;

  const yForTemp = (temp) => padTop + (1 - (temp - lo) / span) * plotH;

  const highPts = daily.map((d, i) => ({
    x: padX + i * colStep,
    y: yForTemp(d.max),
  }));

  const lowPts = daily.map((d, i) => ({
    x: padX + i * colStep,
    y: yForTemp(d.min),
  }));

  const highPath = buildSpline(highPts);
  const lowPath = buildSpline(lowPts);

  // Closed ribbon area between high and low curves
  const bandPath =
    highPts.length > 1
      ? `${highPath} L ${lowPts[lowPts.length - 1].x.toFixed(1)} ${lowPts[lowPts.length - 1].y.toFixed(1)} ${[
          ...lowPts,
        ]
          .reverse()
          .slice(1)
          .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ')} Z`
      : '';

  return (
    <section className="card daily" aria-label="7-day forecast graph">
      <div className="daily-head">
        <h2>7-day forecast</h2>
        <div className="daily-summary">
          <span>{formatDay(selected.date, safeIdx)}</span>
          <span aria-hidden="true">·</span>
          <span>{selectedInfo.label}</span>
          <span aria-hidden="true">·</span>
          <strong>
            {formatTemp(selected.max, unit)} / {formatTemp(selected.min, unit)}
          </strong>
        </div>
      </div>

      <div className="daily-graph-wrap">
        <svg
          className="daily-graph"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="7-day high temperature, low temperature, and precipitation probability graph"
        >
          <defs>
            <linearGradient id="dailyBandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.16" />
            </linearGradient>
          </defs>

          {/* Horizontal reference guidelines */}
          {[0, 0.5, 1].map((frac) => {
            const y = padTop + frac * plotH;
            return (
              <line
                key={frac}
                x1={padX}
                y1={y}
                x2={W - padX}
                y2={y}
                stroke="rgba(255,255,255,0.12)"
                strokeDasharray="3 4"
                strokeWidth="1"
              />
            );
          })}

          {/* Precipitation probability bars along the bottom */}
          {daily.map((d, i) => {
            const x = highPts[i].x;
            const barH = Math.max(0, ((d.precipProb ?? 0) / 100) * 28);
            if (barH <= 1) return null;
            return (
              <rect
                key={`rain-${d.date}`}
                x={x - 6}
                y={H - padBottom - barH + 14}
                width="12"
                height={barH}
                rx="4"
                fill="rgba(125, 211, 252, 0.34)"
              />
            );
          })}

          {/* Thermal envelope area between high and low */}
          {bandPath && <path d={bandPath} fill="url(#dailyBandGrad)" />}

          {/* Active day vertical guide */}
          <line
            x1={highPts[safeIdx].x}
            y1={padTop - 8}
            x2={highPts[safeIdx].x}
            y2={H - padBottom + 16}
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1.2"
          />

          {/* High & Low temperature splines */}
          <path d={highPath} fill="none" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" />
          <path d={lowPath} fill="none" stroke="#7dd3fc" strokeWidth="2.2" strokeLinecap="round" />

          {/* Data nodes + High/Low labels */}
          {daily.map((d, i) => {
            const hp = highPts[i];
            const lp = lowPts[i];
            const isSel = i === safeIdx;
            return (
              <g key={d.date}>
                <text
                  x={hp.x}
                  y={hp.y - 9}
                  textAnchor="middle"
                  fill={isSel ? '#ffffff' : 'rgba(255,255,255,0.92)'}
                  fontSize="11"
                  fontWeight={isSel ? '700' : '600'}
                >
                  {formatTemp(d.max, unit)}
                </text>
                <circle
                  cx={hp.x}
                  cy={hp.y}
                  r={isSel ? 4.5 : 3}
                  fill="#fde047"
                  stroke="#0f172a"
                  strokeWidth="1.5"
                />

                <circle
                  cx={lp.x}
                  cy={lp.y}
                  r={isSel ? 4.5 : 3}
                  fill="#7dd3fc"
                  stroke="#0f172a"
                  strokeWidth="1.5"
                />
                <text
                  x={lp.x}
                  y={lp.y + 16}
                  textAnchor="middle"
                  fill={isSel ? '#e0f2fe' : 'rgba(255,255,255,0.75)'}
                  fontSize="10.5"
                  fontWeight={isSel ? '600' : '500'}
                >
                  {formatTemp(d.min, unit)}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Interactive day columns with icons & rain % */}
        <div className="daily-cols" role="tablist" aria-label="Select forecast day">
          {daily.map((d, i) => {
            const info = weatherInfo(d.code, true);
            const isSel = i === safeIdx;
            return (
              <button
                key={d.date}
                type="button"
                role="tab"
                aria-selected={isSel}
                className={`daily-col-btn${isSel ? ' is-active' : ''}`}
                onClick={() => setActiveIndex(i)}
                onMouseEnter={() => setActiveIndex(i)}
              >
                <span className="daily-col-day">{formatDay(d.date, i)}</span>
                <img src={iconUrl(info.icon)} width="22" height="22" alt={info.label} />
                <small className="daily-col-rain">
                  {d.precipProb >= 10 ? `${Math.round(d.precipProb)}%` : '–'}
                </small>
              </button>
            );
          })}
        </div>
      </div>

      <div className="daily-legend" aria-hidden="true">
        <span><i className="dot-hi" /> High</span>
        <span><i className="dot-lo" /> Low</span>
        <span><i className="dot-rain" /> Rain %</span>
      </div>
    </section>
  );
}
