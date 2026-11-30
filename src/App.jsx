import { useEffect } from 'react';
import useWeather from './hooks/useWeather.js';
import { weatherInfo } from './utils/themeMapper.js';
import SearchBar from './components/SearchBar.jsx';
import CurrentWeather from './components/CurrentWeather.jsx';
import HourlyStrip from './components/HourlyStrip.jsx';
import DailyForecast from './components/DailyForecast.jsx';
import MetricsGrid from './components/MetricsGrid.jsx';
import WeatherMap from './components/WeatherMap.jsx';

export default function App() {
  const w = useWeather();
  const { data, unit } = w;

  useEffect(() => {
    if (data) {
      document.body.dataset.theme = weatherInfo(data.current.code, data.current.isDay).theme;
    }
  }, [data]);

  return (
    <div className="app">
      <header className="topbar">
        <SearchBar onSelect={w.selectLocation} onLocate={w.locate} locating={w.locating} />
        <div className="unit" role="group" aria-label="Temperature unit">
          {['c', 'f'].map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={unit === u}
              onClick={() => w.setUnit(u)}
            >
              °{u.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {w.favorites.length > 0 && (
        <nav className="favorites" aria-label="Saved cities">
          {w.favorites.map((f) => (
            <button
              key={`${f.lat},${f.lon}`}
              type="button"
              className="chip"
              onClick={() => w.selectLocation(f)}
            >
              {f.name}
            </button>
          ))}
        </nav>
      )}

      <p className={`status${w.error ? ' error' : ''}`} role="status" aria-live="polite">
        {w.error || (w.loading ? 'Loading forecast…' : '')}
      </p>

      {data && (
        <main className="bento">
          <CurrentWeather
            data={data}
            unit={unit}
            isFavorite={w.isFavorite}
            onToggleFavorite={w.toggleFavorite}
          />
          <HourlyStrip hourly={data.hourly} unit={unit} />
          <DailyForecast daily={data.daily} unit={unit} />
          <WeatherMap location={data.location} current={data.current} unit={unit} />
          <MetricsGrid metrics={data.metrics} current={data.current} unit={unit} />
        </main>
      )}
    </div>
  );
}
