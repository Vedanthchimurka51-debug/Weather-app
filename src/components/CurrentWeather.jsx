import { useState } from 'react';
import { formatTemp } from '../utils/formatters.js';
import { weatherInfo } from '../utils/themeMapper.js';
import WeatherScene3D from './WeatherScene3D.jsx';

const VIEWS = [
  { id: 'horizon', label: 'Scene' },
  { id: 'sculpt', label: 'Model' },
  { id: 'orbit', label: 'Orbit' },
];

function formatCoords(lat, lon) {
  const latStr = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
  return `${latStr}, ${lonStr}`;
}

export default function CurrentWeather({ data, unit, isFavorite, onToggleFavorite }) {
  const [view, setView] = useState('horizon');
  const { location: l, current: c, daily } = data;
  const info = weatherInfo(c.code, c.isDay);
  const t = (v) => formatTemp(v, unit);
  const subtitle = [l.region, l.country].filter(Boolean).join(', ') || formatCoords(l.lat, l.lon);

  return (
    <section className="card now" aria-label="Current weather">
      <div className="now-bg">
        <WeatherScene3D icon={info.icon} view={view} />
        <div className="now-scrim" aria-hidden="true" />
      </div>

      <div className="now-content">
        <div className="now-head">
          <div>
            <h1>{l.name}</h1>
            <p className="muted">{subtitle}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-pressed={isFavorite}
            onClick={onToggleFavorite}
            aria-label={`${isFavorite ? 'Remove from' : 'Add to'} saved cities`}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
            </svg>
          </button>
        </div>

        <div className="now-main">
          <div className="temp">{t(c.temp)}</div>
        </div>

        <div className="now-foot">
          <div>
            <p className="cond">{info.label}</p>
            <p className="muted">
              Feels like {t(c.feelsLike)} · High {t(daily[0].max)} · Low {t(daily[0].min)}
            </p>
          </div>
          <div className="view-switch" role="group" aria-label="3D model view">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={view === v.id}
                onClick={() => setView(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
