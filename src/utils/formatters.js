export const toF = (c) => (c * 9) / 5 + 32;

export const formatTemp = (c, unit) => `${Math.round(unit === 'f' ? toF(c) : c)}°`;

export const formatWind = (kmh, unit) =>
  unit === 'f' ? `${Math.round(kmh * 0.621371)} mph` : `${Math.round(kmh)} km/h`;

export const windDirection = (deg) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];

export const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const formatHour = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric' });

export const formatDay = (date, index) =>
  index === 0 ? 'Today' : new Date(`${date}T00:00`).toLocaleDateString([], { weekday: 'short' });

export function aqiLevel(us) {
  if (us == null) return 'Unavailable';
  if (us <= 50) return 'Good';
  if (us <= 100) return 'Moderate';
  if (us <= 150) return 'Unhealthy for sensitive groups';
  if (us <= 200) return 'Unhealthy';
  if (us <= 300) return 'Very unhealthy';
  return 'Hazardous';
}

export function uvLevel(uv) {
  if (uv == null) return 'Unavailable';
  if (uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very high';
  return 'Extreme';
}
