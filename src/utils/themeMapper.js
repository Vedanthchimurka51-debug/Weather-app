/** @type {Record<number, [string, string]>} */
const KINDS = {
  0: ['Clear sky', 'clear'],
  1: ['Mainly clear', 'clear'],
  2: ['Partly cloudy', 'partly'],
  3: ['Overcast', 'cloud'],
  45: ['Fog', 'fog'],
  48: ['Rime fog', 'fog'],
  51: ['Light drizzle', 'rain'],
  53: ['Drizzle', 'rain'],
  55: ['Heavy drizzle', 'rain'],
  56: ['Freezing drizzle', 'rain'],
  57: ['Heavy freezing drizzle', 'rain'],
  61: ['Light rain', 'rain'],
  63: ['Rain', 'rain'],
  65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'rain'],
  67: ['Heavy freezing rain', 'rain'],
  71: ['Light snow', 'snow'],
  73: ['Snow', 'snow'],
  75: ['Heavy snow', 'snow'],
  77: ['Snow grains', 'snow'],
  80: ['Light showers', 'rain'],
  81: ['Showers', 'rain'],
  82: ['Violent showers', 'rain'],
  85: ['Snow showers', 'snow'],
  86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'],
  96: ['Thunderstorm with hail', 'storm'],
  99: ['Severe thunderstorm with hail', 'storm'],
};

export function weatherInfo(code, isDay = true) {
  const [label, kind] = KINDS[code] ?? ['Unknown', 'cloud'];
  const period = isDay ? 'day' : 'night';
  const theme =
    kind === 'clear' || kind === 'partly'
      ? `clear-${period}`
      : kind === 'cloud'
        ? `cloud-${period}`
        : kind;
  const icon =
    kind === 'clear'
      ? isDay
        ? 'sun'
        : 'moon'
      : kind === 'partly'
        ? `partly-${period}`
        : kind;
  return { label, kind, theme, icon };
}

export const iconUrl = (name) => `${import.meta.env.BASE_URL}icons/${name}.svg`;
