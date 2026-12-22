/**
 * Real weather (spec §4.13) from Open-Meteo (free, no API key, CC BY 4.0 data). Cached per country for
 * 30 minutes. The result is shown on the map and seeds the battle weather. Failures fall back silently.
 */
/** Battle weather kinds (shown on the world map forecast). */
export type Weather = 'clear' | 'rain' | 'sandstorm' | 'snow' | 'fog';

export interface CurrentWeather { tempC: number; code: number; kind: Weather | 'cloudy' | 'storm' }

const cache = new Map<string, { at: number; data: CurrentWeather }>();

export function kindFromWmo(code: number): CurrentWeather['kind'] {
  if (code === 0 || code === 1) return 'clear';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'rain';
}

/** Maps the real sky to a battle weather (storms become rain, clouds stay clear). */
export function toBattleWeather(k: CurrentWeather['kind'], desert: boolean): Weather {
  if (k === 'storm') return desert ? 'sandstorm' : 'rain';
  if (k === 'cloudy') return 'clear';
  return k;
}

export async function fetchWeather(id: string, lat: number, lon: number): Promise<CurrentWeather | null> {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.data;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return null;
    const j = await r.json();
    const data: CurrentWeather = { tempC: Math.round(j.current.temperature_2m), code: j.current.weather_code, kind: kindFromWmo(j.current.weather_code) };
    cache.set(id, { at: Date.now(), data });
    return data;
  } catch {
    return null;
  }
}

export function cachedWeather(id: string): CurrentWeather | null {
  return cache.get(id)?.data ?? null;
}
