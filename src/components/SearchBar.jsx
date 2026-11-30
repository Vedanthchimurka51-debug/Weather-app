import { useEffect, useRef, useState } from 'react';
import { searchCities } from '../api/weatherService.js';

export default function SearchBar({ onSelect, onLocate, locating }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(/** @type {Array<{name: string, region: string, country: string, lat: number, lon: number}> | null} */ (null));
  const wrapRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const inputRef = useRef(/** @type {HTMLInputElement | null} */ (null));

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return undefined;
    }
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const found = await searchCities(q);
        if (!stale) setResults(found);
      } catch {
        if (!stale) setResults([]);
      }
    }, 350);

    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (!results) return undefined;
    const closeIfOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setResults(null);
      }
    };
    document.addEventListener('pointerdown', closeIfOutside);
    document.addEventListener('focusin', closeIfOutside);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      document.removeEventListener('focusin', closeIfOutside);
    };
  }, [results]);

  const pick = (city) => {
    setQuery('');
    setResults(null);
    onSelect(city);
  };

  const clearQuery = () => {
    setQuery('');
    setResults(null);
    inputRef.current?.focus();
  };

  return (
    <div
      ref={wrapRef}
      className="search-wrap"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setResults(null);
      }}
    >
      <div className={`search${results ? ' is-open' : ''}`}>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for a city"
          autoComplete="off"
          aria-label="Search for a city"
          aria-expanded={Boolean(results)}
          aria-controls={results ? 'city-results' : undefined}
        />
        {query.length > 0 && (
          <button
            type="button"
            className="clear-btn"
            onClick={clearQuery}
            aria-label="Clear search"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        )}
        {results && (
          <ul id="city-results" className="results" role="listbox" aria-label="City search results">
            {results.length === 0 && (
              <li className="empty">No cities match “{query.trim()}”</li>
            )}
            {results.map((r) => (
              <li key={`${r.lat},${r.lon}`} role="option" aria-selected="false">
                <button type="button" onClick={() => pick(r)}>
                  <span>{r.name}</span>
                  <span className="muted">
                    {[r.region, r.country].filter(Boolean).join(', ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className="btn" onClick={onLocate} disabled={locating}>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
        </svg>
        <span>{locating ? 'Locating…' : 'Use current location'}</span>
      </button>
    </div>
  );
}
