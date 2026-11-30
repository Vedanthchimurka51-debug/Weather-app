import { useCallback, useEffect, useState } from 'react';
import { getWeather } from '../api/weatherService.js';

const DEFAULT_LOCATION = {
  name: 'London',
  region: 'England',
  country: 'United Kingdom',
  lat: 51.5072,
  lon: -0.1276,
};

/** @type {Record<number, string>} */
const GEO_ERRORS = {
  1: 'Location permission was denied. Search for a city instead.',
  2: 'Your location is unavailable right now.',
  3: 'Finding your location timed out.',
};

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable
  }
};

const same = (a, b) => Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;

export default function useWeather() {
  const [unit, setUnit] = useState(() => read('unit', 'c'));
  const [loc, setLoc] = useState(() => read('lastLocation', DEFAULT_LOCATION));
  const [favorites, setFavorites] = useState(() => read('favorites', []));
  const [data, setData] = useState(/** @type {any} */ (null));
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    getWeather(loc)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        write('lastLocation', loc);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load the forecast. Check your connection and try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loc]);

  useEffect(() => write('unit', unit), [unit]);
  useEffect(() => write('favorites', favorites), [favorites]);

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setError('This browser does not support geolocation. Search for a city instead.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setLoc({
          name: 'Current location',
          region: '',
          country: '',
          lat: coords.latitude,
          lon: coords.longitude,
        });
      },
      (err) => {
        setLocating(false);
        setError(GEO_ERRORS[err.code] ?? 'Could not get your location.');
      },
      { timeout: 10000, maximumAge: 300000 },
    );
  }, []);

  const toggleFavorite = () =>
    setFavorites((list) =>
      list.some((f) => same(f, loc))
        ? list.filter((f) => !same(f, loc))
        : [...list, loc],
    );

  return {
    data,
    unit,
    setUnit,
    loading,
    locating,
    error,
    favorites,
    isFavorite: favorites.some((f) => same(f, loc)),
    toggleFavorite,
    locate,
    selectLocation: setLoc,
  };
}
