// Winter physics used by Whiteout. Pure functions, no network, fully tested.

/**
 * NWS wind chill (2001 formula). Valid for air temp <= 50 F and wind >= 3 mph;
 * outside that range the air temperature is returned unchanged.
 * Source: weather.gov/safety/cold-wind-chill-chart
 */
export function windChillF(tempF: number, windMph: number): number {
  if (tempF > 50 || windMph < 3) return tempF;
  const v = Math.pow(windMph, 0.16);
  return 35.74 + 0.6215 * tempF - 35.75 * v + 0.4275 * tempF * v;
}

export type FrostbiteRisk = { minutes: 30 | 10 | 5 | null; label: string };

/**
 * Frostbite time bands from the NWS wind chill chart: exposed skin can freeze in
 * about 30 minutes near a wind chill of -18 F, 10 minutes near -32 F, and 5 minutes
 * near -48 F. Returns the band for a given wind chill.
 */
export function frostbiteRisk(windChill: number): FrostbiteRisk {
  if (windChill <= -48) return {minutes: 5, label: 'Frostbite in about 5 minutes'};
  if (windChill <= -32) return {minutes: 10, label: 'Frostbite in about 10 minutes'};
  if (windChill <= -18) return {minutes: 30, label: 'Frostbite in about 30 minutes'};
  return {minutes: null, label: 'Low frostbite risk for short exposure'};
}

export type Insulation = 'drafty' | 'average' | 'tight';

/**
 * House thermal time constant in hours (how fast indoor temperature decays toward
 * outdoor once heat is lost). Calibrated so an average home at 68 F with 10 F outside
 * reaches about 50 F after roughly 12 hours without heat. These are estimates, and
 * the UI labels them as such.
 */
export const TIME_CONSTANT_H: Record<Insulation, number> = {
  drafty: 18,
  average: 32,
  tight: 60,
};

export type CoolingPoint = {hour: number; indoorF: number; outdoorF: number};
export type CoolingResult = {
  curve: CoolingPoint[];
  hoursTo55: number | null; // pipes in exterior walls at risk below about 55 F indoors
  hoursTo40: number | null; // dangerous for people, especially older adults and infants
};

/**
 * "Furnace out" forecast. Integrates Newton's law of cooling hour by hour against a
 * real outdoor temperature forecast: dT/dt = -(T - Tout(t)) / tau.
 * outdoorF[i] is the forecast outdoor temperature for hour i from now.
 */
export function furnaceOutForecast(startIndoorF: number, outdoorF: number[], insulation: Insulation): CoolingResult {
  const tau = TIME_CONSTANT_H[insulation];
  const steps = 6; // sub-steps per hour for a smoother, more accurate curve
  let t = startIndoorF;
  const curve: CoolingPoint[] = [{hour: 0, indoorF: round1(t), outdoorF: outdoorF[0] ?? t}];
  let hoursTo55: number | null = t <= 55 ? 0 : null;
  let hoursTo40: number | null = t <= 40 ? 0 : null;
  for (let h = 0; h < outdoorF.length; h++) {
    const out = outdoorF[h];
    for (let s = 0; s < steps; s++) {
      const before = t;
      t = t - ((t - out) / tau) * (1 / steps);
      const at = h + (s + 1) / steps;
      if (hoursTo55 === null && before > 55 && t <= 55) hoursTo55 = round1(at - ((55 - t) / (before - t)) / steps);
      if (hoursTo40 === null && before > 40 && t <= 40) hoursTo40 = round1(at - ((40 - t) / (before - t)) / steps);
    }
    curve.push({hour: h + 1, indoorF: round1(t), outdoorF: out});
  }
  return {curve, hoursTo55, hoursTo40};
}

/** Hours until the cooling curve first reaches `f` (interpolated), or null if it never does. */
export function hoursToTemp(curve: CoolingPoint[], f: number): number | null {
  if (curve.length === 0) return null;
  if (curve[0].indoorF <= f) return 0;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (b.indoorF <= f) return round1(a.hour + (a.indoorF - f) / (a.indoorF - b.indoorF));
  }
  return null;
}

export const PIPES_AT_RISK_F = 55;
export const PEOPLE_AT_RISK_F = 40; // healthy adults
export const VULNERABLE_AT_RISK_F = 50; // babies and older adults lose heat much faster

export type HeatLoss = {hoursTo55: number | null; peopleF: number; hoursToPeople: number | null; curve: CoolingPoint[]};

/** One summary used everywhere (clock, plan, Ask Whiteout, fridge sheet) so the numbers always agree. */
export function heatLoss(startIndoorF: number, outdoorF: number[], insulation: Insulation, vulnerable: boolean): HeatLoss {
  const r = furnaceOutForecast(startIndoorF, outdoorF, insulation);
  const peopleF = vulnerable ? VULNERABLE_AT_RISK_F : PEOPLE_AT_RISK_F;
  return {hoursTo55: r.hoursTo55, peopleF, hoursToPeople: vulnerable ? hoursToTemp(r.curve, peopleF) : r.hoursTo40, curve: r.curve};
}

/** Wind chill for every forecast hour, plus the worst hour. */
export function worstWindChill(hours: {tempF: number; windMph: number; time: string}[]) {
  let worst = {time: '', windChill: Infinity, tempF: 0, windMph: 0};
  for (const h of hours) {
    const wc = windChillF(h.tempF, h.windMph);
    if (wc < worst.windChill) worst = {time: h.time, windChill: round1(wc), tempF: h.tempF, windMph: h.windMph};
  }
  return worst;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Miles between two lat/lon points (haversine). */
export function distanceMiles(a: {lat: number; lon: number}, b: {lat: number; lon: number}): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
