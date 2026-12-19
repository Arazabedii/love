import type { WeatherLocation, WeatherSnapshot } from '../types';

const CACHE_KEY = 'love_weather_cache_v1';
const CACHE_TTL_MS = 15 * 60 * 1000;

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);

function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code >= 1 && code <= 3) return 'Soft clouds';
  if (code === 45 || code === 48) return 'Misty';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snowfall';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Calm';
}

export async function fetchWeatherSnapshot(location: WeatherLocation): Promise<WeatherSnapshot | null> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const cached: WeatherSnapshot = JSON.parse(raw);
      if (cached.city === location.city && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        return cached;
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(location.lat)}&longitude=${encodeURIComponent(location.lng)}&current=temperature_2m,weather_code`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const code = Number(data?.current?.weather_code ?? 0);
    const temp = Math.round(Number(data?.current?.temperature_2m ?? 16));
    const snapshot: WeatherSnapshot = {
      temperatureC: temp,
      weatherCode: code,
      isRainy: RAIN_CODES.has(code),
      label: describeWmoCode(code),
      city: location.city,
      fetchedAt: Date.now()
    };
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore
    }
    return snapshot;
  } catch {
    return null;
  }
}
