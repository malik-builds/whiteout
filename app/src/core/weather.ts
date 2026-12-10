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
  utcOffsetSec?: number; // the forecast location's offset from UTC (live mode)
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
  url?: string; // the original bulletin, when known
  issued?: string; // local ISO minute the bulletin was issued (replay)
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
  const hours = fillGaps(h.time.map((time: string, i: number) => ({
    time,
    tempF: maybe(h.temperature_2m?.[i]),
    feelsF: maybe(h.apparent_temperature?.[i]),
    windMph: maybe(h.wind_speed_10m?.[i]),
    gustMph: maybe(h.wind_gusts_10m?.[i]),
    snowIn: maybe(h.snowfall?.[i]),
    code: maybe(h.weather_code?.[i]),
  })));
  if (hours.length === 0) throw new Error('Forecast came back empty');
  const utcOffsetSec = typeof body.utc_offset_seconds === 'number' ? body.utc_offset_seconds : undefined;
  return {id: 'live', name: 'Next 72 hours', place, lat, lon, source: 'Open-Meteo forecast', hours, utcOffsetSec};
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

type RawHour = {[K in keyof Hour]: K extends 'time' ? string : number | null};

function maybe(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Missing values are carried forward from the previous hour (never turned into 0°F,
 * which would invent a deep freeze). Hours before the first real temperature are dropped.
 */
export function fillGaps(raw: RawHour[]): Hour[] {
  const out: Hour[] = [];
  let prev: Hour | null = null;
  for (const r of raw) {
    if (r.tempF === null && prev === null) continue;
    const pick = (k: Exclude<keyof Hour, 'time'>, fallback: number): number => r[k] ?? prev?.[k] ?? fallback;
    const tempF = pick('tempF', 0);
    const hour: Hour = {time: r.time, tempF, feelsF: pick('feelsF', tempF), windMph: pick('windMph', 0), gustMph: pick('gustMph', 0), snowIn: r.snowIn ?? 0, code: pick('code', 0)};
    out.push(hour);
    prev = hour;
  }
  return out;
}

/** The current hour as a local ISO string in the forecast location's own time zone. */
export function localNowIso(utcOffsetSec: number | undefined, nowMs = Date.now()): string {
  const d = utcOffsetSec === undefined ? new Date(nowMs - new Date(nowMs).getTimezoneOffset() * 60_000) : new Date(nowMs + utcOffsetSec * 1000);
  return d.toISOString().slice(0, 13) + ':00';
}

/** True when a value parsed from storage looks like a usable Storm. */
export function isStorm(v: unknown): v is Storm {
  const s = v as Partial<Storm> | null;
  return Boolean(s && typeof s.place === 'string' && Array.isArray(s.hours) && s.hours.length > 0 &&
    s.hours.every((h) => typeof h?.time === 'string' && Number.isFinite(h?.tempF)));
}
function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}
