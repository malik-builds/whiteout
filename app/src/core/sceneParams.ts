// Turns one hour of real weather (plus the household's situation) into the knobs
// of the live storm scene. Pure and tested, so the picture never lies about the data.
import type {Hour} from './weather.ts';
import {windChillF, heatLoss, type Insulation} from './physics.ts';

export type SceneInput = {
  hour: Hour;
  powerOn: boolean;
  hoursWithoutHeat: number; // 0 when the power is on
  outdoorSinceOutage: number[]; // outdoor temps from the outage hour forward
  insulation: Insulation;
};

export type SceneState = {
  snow: number;
  wind: number;
  whiteout: number;
  power: number;
  cold: number;
  chill: number;
  day: number;
  indoorF: number;
};

const START_INDOOR_F = 68;

export function clamp01(n: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
}

/** Overcast December daylight in Northeast Ohio: about 7:50 AM to 5:00 PM. */
export function daylight(iso: string): number {
  const [hh, mm] = (iso.split('T')[1] ?? '00:00').split(':').map(Number);
  const h = hh + (mm || 0) / 60;
  const up = clamp01((h - 7.3) / 1.3);
  const down = 1 - clamp01((h - 16.3) / 1.2);
  return up * down;
}

/** Indoor temperature after some hours without heat, from the same model as the furnace-out clock. */
export function indoorAfter(hours: number, outdoor: number[], insulation: Insulation): number {
  if (hours <= 0 || outdoor.length === 0) return START_INDOOR_F;
  const curve = heatLoss(START_INDOOR_F, outdoor.slice(0, Math.ceil(hours) + 1), insulation, false).curve;
  const i = Math.min(curve.length - 1, Math.floor(hours));
  const j = Math.min(curve.length - 1, i + 1);
  const f = hours - i;
  return curve[i].indoorF + (curve[j].indoorF - curve[i].indoorF) * f;
}

export function sceneFor(input: SceneInput): SceneState {
  const {hour} = input;
  const wc = windChillF(hour.tempF, hour.windMph);
  const indoorF = input.powerOn ? START_INDOOR_F : indoorAfter(input.hoursWithoutHeat, input.outdoorSinceOutage, input.insulation);
  return {
    snow: clamp01(0.08 + hour.snowIn * 2.4 + Math.max(0, hour.gustMph - 25) / 70),
    // the 2022 storm blew from the west and southwest, so the snow drives left to right
    wind: Math.min(1, hour.windMph / 32),
    whiteout: clamp01((hour.gustMph - 28) / 26) * (hour.tempF < 30 || hour.snowIn > 0 ? 1 : 0.3),
    power: input.powerOn ? 1 : 0,
    cold: clamp01((64 - indoorF) / 24),
    chill: clamp01((25 - wc) / 50),
    day: daylight(hour.time),
    indoorF,
  };
}
