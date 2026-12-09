// Reads an hourly storm and finds the moments that matter: flash freezes,
// whiteout hours, frostbite windows and the last safe hour to drive.
import type {Hour} from './weather.ts';
import {windChillF, frostbiteRisk, round1} from './physics.ts';

export type HazardKind = 'flash-freeze' | 'whiteout' | 'frostbite' | 'damaging-wind' | 'heavy-snow';

export type Hazard = {
  kind: HazardKind;
  start: string;
  end: string;
  peak: string;
  title: string;
  detail: string;
  severity: 1 | 2 | 3; // 3 = life-threatening
};

export type HourRisk = {
  time: string;
  windChill: number;
  travel: 'ok' | 'caution' | 'avoid';
  score: number; // 0-100 overall danger for this hour
};

// Thresholds, named so the write-up and the code agree.
export const FLASH_FREEZE_DROP_F = 15; // drop within 6 hours that crosses below freezing
export const WHITEOUT_GUST_MPH = 35; // NWS blizzard criteria use sustained 35 mph with blowing snow
export const DAMAGING_GUST_MPH = 50;
export const HEAVY_SNOW_IN_PER_H = 1;

export function hourRisk(h: Hour): HourRisk {
  const wc = round1(windChillF(h.tempF, h.windMph));
  const blowing = h.gustMph >= WHITEOUT_GUST_MPH && (h.snowIn > 0 || h.tempF < 25);
  let score = 0;
  score += clamp((20 - wc) * 1.2, 0, 45); // cold
  score += clamp((h.gustMph - 20) * 0.9, 0, 30); // wind
  score += clamp(h.snowIn * 18, 0, 20); // snowfall rate
  if (blowing) score += 10;
  score = Math.round(clamp(score, 0, 100));
  const travel = blowing || h.snowIn >= HEAVY_SNOW_IN_PER_H || wc <= -25 ? 'avoid' : score >= 35 ? 'caution' : 'ok';
  return {time: h.time, windChill: wc, travel, score};
}

export function findHazards(hours: Hour[]): Hazard[] {
  const out: Hazard[] = [];
  out.push(...flashFreezes(hours));
  out.push(...runs(hours, (h) => h.gustMph >= WHITEOUT_GUST_MPH && (h.snowIn > 0 || h.tempF < 25), (r) => ({
    kind: 'whiteout',
    title: 'Whiteout conditions',
    detail: `Gusts to ${max(r, 'gustMph')} mph with blowing snow. Visibility can drop to near zero; do not drive.`,
    severity: max(r, 'gustMph') >= DAMAGING_GUST_MPH ? 3 : 2,
    peakBy: 'gustMph',
  })));
  out.push(...runs(hours, (h) => frostbiteRisk(windChillF(h.tempF, h.windMph)).minutes !== null, (r) => {
    const worst = Math.min(...r.map((h) => windChillF(h.tempF, h.windMph)));
    const fb = frostbiteRisk(worst);
    return {
      kind: 'frostbite',
      title: `Wind chill to ${Math.round(worst)}°F`,
      detail: `${fb.label} on exposed skin. Cover every inch before going outside.`,
      severity: fb.minutes !== null && fb.minutes <= 10 ? 3 : 2,
      peakBy: 'cold',
    };
  }));
  out.push(...runs(hours, (h) => h.snowIn >= HEAVY_SNOW_IN_PER_H, (r) => ({
    kind: 'heavy-snow',
    title: 'Heavy snow',
    detail: `${round1(r.reduce((a, h) => a + h.snowIn, 0))} in. of snow over ${r.length} h.`,
    severity: 2,
    peakBy: 'snowIn',
  })));
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * The last hour before travel turns dangerous, looking forward from `fromIndex`.
 * Returns null when travel is already dangerous or never becomes dangerous.
 */
export function lastSafeTravel(hours: Hour[], fromIndex = 0): {lastSafe: string; dangerFrom: string} | null {
  if (hours.length === 0 || hourRisk(hours[fromIndex]).travel === 'avoid') return null;
  for (let i = fromIndex + 1; i < hours.length; i++) {
    if (hourRisk(hours[i]).travel === 'avoid') return {lastSafe: hours[i - 1].time, dangerFrom: hours[i].time};
  }
  return null;
}

const FLASH_WINDOW_H = 6;

/**
 * A flash freeze is an above-freezing hour followed, within 6 hours, by a drop of
 * at least 15 F to below freezing. The reported window starts at the warmest hour
 * just before the plunge and runs to the coldest hour of the 6-hour window.
 */
function flashFreezes(hours: Hour[]): Hazard[] {
  const out: Hazard[] = [];
  let i = 0;
  while (i < hours.length) {
    const j = freezeEnd(hours, i);
    if (j === null) {
      i++;
      continue;
    }
    // slide the start to the last warm hour before the plunge
    let s = i;
    while (s + 1 < j && hours[s + 1].tempF >= hours[s].tempF - 1 && hours[s + 1].tempF > 32) s++;
    let e = j;
    for (let k = j + 1; k < Math.min(hours.length, s + FLASH_WINDOW_H + 1); k++) if (hours[k].tempF < hours[e].tempF) e = k;
    out.push({
      kind: 'flash-freeze',
      start: hours[s].time,
      end: hours[e].time,
      peak: hours[e].time,
      title: `Flash freeze: ${Math.round(hours[s].tempF)}°F to ${Math.round(hours[e].tempF)}°F in ${e - s} h`,
      detail: 'Wet roads and slush turn to ice almost at once. Finish driving before it hits.',
      severity: 3,
    });
    i = e + 1;
  }
  return out;
}

function freezeEnd(hours: Hour[], i: number): number | null {
  if (hours[i].tempF <= 32) return null;
  for (let j = i + 1; j < Math.min(hours.length, i + FLASH_WINDOW_H + 1); j++) {
    if (hours[j].tempF < 32 && hours[i].tempF - hours[j].tempF >= FLASH_FREEZE_DROP_F) return j;
  }
  return null;
}

type RunSpec = {kind: HazardKind; title: string; detail: string; severity: 1 | 2 | 3; peakBy: keyof Hour | 'cold'};

function runs(hours: Hour[], test: (h: Hour) => boolean, make: (run: Hour[]) => RunSpec): Hazard[] {
  const out: Hazard[] = [];
  let run: Hour[] = [];
  const flush = () => {
    if (run.length > 0) {
      const spec = make(run);
      const peak = run.reduce((best, h) => (peakValue(h, spec.peakBy) > peakValue(best, spec.peakBy) ? h : best), run[0]);
      out.push({kind: spec.kind, start: run[0].time, end: run[run.length - 1].time, peak: peak.time, title: spec.title, detail: spec.detail, severity: spec.severity});
    }
    run = [];
  };
  for (const h of hours) {
    if (test(h)) run.push(h);
    else flush();
  }
  flush();
  return out;
}

function peakValue(h: Hour, by: keyof Hour | 'cold'): number {
  if (by === 'cold') return -windChillF(h.tempF, h.windMph);
  const v = h[by];
  return typeof v === 'number' ? v : 0;
}

function max(run: Hour[], key: 'gustMph' | 'windMph'): number {
  return Math.round(Math.max(...run.map((h) => h[key])));
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
