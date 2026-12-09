// Live and replay weather for Whiteout. One shape for both, so every feature
// works the same on a real storm today and on the 2022 blizzard replay.

export type Hour = {
  time: string; // local ISO, e.g. 2022-12-23T06:00
  tempF: number;
  feelsF: number;
  windMph: number;
  gustMph: number;
  snowIn: number;
  code: number;
};

export type Storm = {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  source: string;
  hours: Hour[];
};

export type Alert = {
  id: string;
  event: string; // e.g. "Blizzard Warning"
  severity: string;
  headline: string;
  description: string;
  instruction: string;
  onset: string | null;
  ends: string | null;
};

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const NWS = 'https://api.weather.gov';

/** 72-hour hourly forecast for a point, in the same shape as the replay data. */
export async function fetchForecast(lat: number, lon: number, place: string, signal?: AbortSignal): Promise<Storm> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: 'temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,snowfall,weather_code',
    temperature_unit: 'fahrenheit',
    wind_speed_unit: 'mph',
    precipitation_unit: 'inch',
    timezone: 'auto',
    forecast_hours: '72',
  });
  const res = await fetch(`${OPEN_METEO}?${params}`, {signal});
  if (!res.ok) throw new Error(`Forecast unavailable (${res.status})`);
  const body = await res.json();
  const h = body?.hourly;
  if (!h || !Array.isArray(h.time)) throw new Error('Forecast came back empty');
  const hours: Hour[] = h.time.map((time: string, i: number) => ({
    time,
    tempF: num(h.temperature_2m[i]),
    feelsF: num(h.apparent_temperature[i]),
    windMph: num(h.wind_speed_10m[i]),
    gustMph: num(h.wind_gusts_10m[i]),
    snowIn: num(h.snowfall[i]),
    code: num(h.weather_code[i]),
  }));
  return {id: 'live', name: 'Next 72 hours', place, lat, lon, source: 'Open-Meteo forecast', hours};
}

/** Active National Weather Service alerts for a point. Empty list when calm. */
export async function fetchAlerts(lat: number, lon: number, signal?: AbortSignal): Promise<Alert[]> {
  const res = await fetch(`${NWS}/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`, {
    signal,
    headers: {Accept: 'application/geo+json'},
  });
  if (!res.ok) throw new Error(`NWS alerts unavailable (${res.status})`);
  const body = await res.json();
  const features: unknown[] = Array.isArray(body?.features) ? body.features : [];
  return features.map((f) => {
    const p = (f as {properties?: Record<string, unknown>}).properties ?? {};
    return {
      id: str(p.id),
      event: str(p.event),
      severity: str(p.severity),
      headline: str(p.headline),
      description: str(p.description),
      instruction: str(p.instruction),
      onset: (p.onset as string) ?? null,
      ends: ((p.ends ?? p.expires) as string) ?? null,
    };
  });
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}
function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}
