const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const RAINVIEWER_URL = 'https://api.rainviewer.com/public/weather-maps.json';
const CACHE_TTL_MS = 15 * 60 * 1000;

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

export async function searchCities(query) {
  const name = query.trim();
  if (name.length < 2) return [];
  const params = new URLSearchParams({
    name,
    count: '5',
    language: 'en',
    format: 'json',
  });
  const data = await getJson(`${GEO_URL}?${params}`);
  return (data.results ?? []).map((r) => ({
    name: r.name,
    region: r.admin1 ?? '',
    country: r.country ?? '',
    lat: r.latitude,
    lon: r.longitude,
  }));
}

const cacheKey = ({ lat, lon }) => `wx:${lat.toFixed(2)}:${lon.toFixed(2)}`;

function readCache(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const { savedAt, data } = JSON.parse(raw);
    return Date.now() - savedAt < CACHE_TTL_MS ? data : null;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Storage unavailable or full
  }
}

export async function getWeather(loc, { force = false } = {}) {
  const key = cacheKey(loc);
  const cached = force ? null : readCache(key);
  const data = cached ?? (await fetchFresh(loc));
  if (!cached) writeCache(key, data);
  return {
    ...data,
    location: {
      ...data.location,
      name: loc.name,
      region: loc.region,
      country: loc.country,
    },
  };
}

export async function getRadarFrame() {
  const data = await getJson(RAINVIEWER_URL);
  const past = data?.radar?.past ?? [];
  const nowcast = data?.radar?.nowcast ?? [];
  const latest = nowcast[0] ?? past[past.length - 1];
  if (!data?.host || !latest?.path) {
    throw new Error('Radar frames unavailable');
  }
  return {
    tileUrl: `${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`,
    time: latest.time * 1000,
  };
}

const clampLat = (lat) => Math.max(-85, Math.min(85, lat));
const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

export async function getTemperatureGrid(lat, lon) {
  const key = `wxgrid:${lat.toFixed(1)}:${lon.toFixed(1)}`;
  const cached = readCache(key);
  if (cached) return cached;

  const latOffsets = [-3.0, -1.5, 0, 1.5, 3.0];
  const lonOffsets = [-3.6, -1.8, 0, 1.8, 3.6];
  /** @type {string[]} */
  const lats = [];
  /** @type {string[]} */
  const lons = [];

  for (const dLat of latOffsets) {
    for (const dLon of lonOffsets) {
      lats.push(clampLat(lat + dLat).toFixed(3));
      lons.push(wrapLon(lon + dLon).toFixed(3));
    }
  }

  const params = new URLSearchParams({
    latitude: lats.join(','),
    longitude: lons.join(','),
    current: 'temperature_2m',
  });

  const raw = await getJson(`${WEATHER_URL}?${params}`);
  const list = Array.isArray(raw) ? raw : [raw];
  const points = list.map((item, idx) => ({
    lat: Number(lats[idx]),
    lon: Number(lons[idx]),
    temp: item?.current?.temperature_2m ?? null,
  }));

  const result = {
    bounds: [
      [clampLat(lat - 3.0), lon - 3.6],
      [clampLat(lat + 3.0), lon + 3.6],
    ],
    rows: 5,
    cols: 5,
    points,
  };

  writeCache(key, result);
  return result;
}

async function fetchFresh({ lat, lon }) {
  const weatherParams = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current:
      'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,precipitation,uv_index',
    hourly: 'temperature_2m,precipitation_probability,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
    timezone: 'auto',
    forecast_days: '7',
    forecast_hours: '24',
  });

  const airParams = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'us_aqi,european_aqi,pm2_5',
    timezone: 'auto',
  });

  const [weather, air] = await Promise.allSettled([
    getJson(`${WEATHER_URL}?${weatherParams}`),
    getJson(`${AIR_URL}?${airParams}`),
  ]);

  if (weather.status === 'rejected') throw weather.reason;
  return normalize(weather.value, air.status === 'fulfilled' ? air.value : null);
}

function normalize(wx, air) {
  const d = wx.daily;
  const daily = d.time.map((date, i) => ({
    date,
    max: d.temperature_2m_max[i],
    min: d.temperature_2m_min[i],
    code: d.weather_code[i],
    precipProb: d.precipitation_probability_max?.[i] ?? 0,
    sunrise: d.sunrise[i],
    sunset: d.sunset[i],
  }));

  const isDaytime = (time) => {
    const day = daily.find((x) => x.date === time.slice(0, 10));
    return day ? time >= day.sunrise && time < day.sunset : true;
  };

  const h = wx.hourly;
  const hourly = h.time.map((time, i) => ({
    time,
    temp: h.temperature_2m[i],
    precipProb: h.precipitation_probability[i] ?? 0,
    code: h.weather_code[i],
    isDay: isDaytime(time),
  }));

  const c = wx.current;
  const a = air?.current;

  return {
    location: {
      name: '',
      region: '',
      country: '',
      lat: wx.latitude,
      lon: wx.longitude,
      timezone: wx.timezone,
    },
    current: {
      time: c.time,
      temp: c.temperature_2m,
      feelsLike: c.apparent_temperature,
      code: c.weather_code,
      isDay: c.is_day === 1,
    },
    hourly,
    daily,
    metrics: {
      humidity: c.relative_humidity_2m,
      pressure: c.pressure_msl,
      precipitation: c.precipitation,
      uv: c.uv_index,
      windSpeed: c.wind_speed_10m,
      windDir: c.wind_direction_10m,
      aqiUS: a?.us_aqi ?? null,
      aqiEU: a?.european_aqi ?? null,
      pm25: a?.pm2_5 ?? null,
      sunrise: daily[0].sunrise,
      sunset: daily[0].sunset,
    },
  };
}
