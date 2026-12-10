// Responder triage: ranks households by "hours to harm" with plain-language reasons.
//
// Every clock starts when the household sent its packet, so a packet that is 3 hours
// old has 3 fewer hours on it. hoursToHarm is the smallest of these (rule table):
//
//   emergency status                                   0 h
//   powered medical device, power off                  battery hours reported (R), or 2 h if unknown
//   heat off or low                                    hours until the house reaches 50°F (infant or
//                                                      older adult at home) or 40°F (everyone else),
//                                                      Newton cooling from physics.ts, 'average'
//                                                      insulation; heat 'low' cools at the 'tight' rate.
//                                                      Starts at the reported indoor temp, or 62°F.
//   needs meds + refrigerated medicine                 6 h
//   other needs                                        NEED_BUDGET_H below
//   asked for help                                     12 h
//   silence (no packet for > silenceAlarmH) with any   2 x alarm - silence, floored at 1 h: a household
//   vulnerability flag                                 quiet 4 h with a 3 h alarm must be checked within 2 h
//
// Anything without a clock gets NO_KNOWN_HARM_H. Only the newest packet per household id counts.
import type {PacketData, Need} from './packet.ts';
import {furnaceOutForecast, round1, type CoolingPoint, type Insulation} from './physics.ts';

export type Reason = {factor: string; detail: string; hours?: number};
export type Tier = 'now' | 'soon' | 'watch' | 'ok';
export type Ranked = {packet: PacketData; hoursToHarm: number; score: number; reasons: Reason[]; silenceH: number; tier: Tier};
export type BlockSilence = {block: string; households: number; lastHeardH: number; silent: number};
export type TriageOptions = {silenceAlarmH?: number};

export const DEFAULT_SILENCE_ALARM_H = 3;
export const SILENCE_FLOOR_H = 1;
export const NO_KNOWN_HARM_H = 999;
export const UNKNOWN_DEVICE_RUNWAY_H = 2;
export const DEFAULT_COLD_INDOOR_F = 62;
export const FRIDGE_MEDS_H = 6;
export const HELP_REQUEST_H = 12;
export const VULNERABLE_INDOOR_F = 50; // infants and older adults
export const GENERAL_INDOOR_F = 40;
const MAX_ELAPSED_H = 72; // cap on the silent-hours lead-in for the cooling model
export const NEED_BUDGET_H: Record<Need, number> = {heat: 8, meds: 12, ride: 12, check: 12, water: 24, food: 48, shovel: 48};
const NEED_LABEL: Record<Need, string> = {heat: 'heat', meds: 'medicine', food: 'food', water: 'water', ride: 'a ride', shovel: 'shoveling', check: 'a check-in'};
const TIER_LIMITS: ReadonlyArray<[Tier, number]> = [['now', 2], ['soon', 8], ['watch', 24]];

export function rankHouseholds(packets: PacketData[], now: string, outdoorForecastF: number[], opts: TriageOptions = {}): Ranked[] {
  const alarmH = opts.silenceAlarmH ?? DEFAULT_SILENCE_ALARM_H;
  return latestPerHousehold(packets.filter((p) => p.sentAt <= now))
    .map((p) => rankOne(p, hoursBetween(p.sentAt, now), outdoorForecastF, alarmH))
    .sort((a, b) => a.hoursToHarm - b.hoursToHarm || b.score - a.score || a.packet.id.localeCompare(b.packet.id));
}

function rankOne(p: PacketData, silenceH: number, forecast: number[], alarmH: number): Ranked {
  const reasons = [
    ...emergencyReasons(p),
    ...deviceReasons(p, silenceH),
    ...coldReasons(p, silenceH, forecast),
    ...needReasons(p, silenceH),
    ...silenceReasons(p, silenceH, alarmH),
    ...contextReasons(p),
  ];
  const clocks = reasons.flatMap((r) => (r.hours === undefined ? [] : [r.hours]));
  const hoursToHarm = round1(Math.min(NO_KNOWN_HARM_H, ...clocks));
  const sorted = [...reasons].sort((a, b) => (a.hours ?? Infinity) - (b.hours ?? Infinity));
  return {packet: p, hoursToHarm, score: urgencyScore(p, hoursToHarm, silenceH > alarmH), reasons: sorted, silenceH: round1(silenceH), tier: tierFor(hoursToHarm)};
}

function emergencyReasons(p: PacketData): Reason[] {
  return p.status === 'emergency' ? [{factor: 'emergency', detail: 'Sent an EMERGENCY status', hours: 0}] : [];
}

function deviceReasons(p: PacketData, silenceH: number): Reason[] {
  if (!p.flags.powerMedical || p.power !== 'off') return [];
  const reported = p.deviceRunwayH;
  const left = remaining(reported ?? UNKNOWN_DEVICE_RUNWAY_H, silenceH);
  const when = left === 0 ? 'may already be out' : `runs out in about ${left} h`;
  const detail = reported === undefined
    ? `Powered medical device with the power off, battery time unknown (assume ${UNKNOWN_DEVICE_RUNWAY_H} h); ${when}`
    : `Powered medical device battery ${when}${sinceNote(reported, silenceH)}`;
  return [{factor: 'device-battery', detail, hours: left}];
}

function coldReasons(p: PacketData, silenceH: number, forecast: number[]): Reason[] {
  if (p.heat === 'on' && !p.needs.includes('heat')) return [];
  const vulnerable = p.flags.infant || p.flags.older;
  const limitF = vulnerable ? VULNERABLE_INDOOR_F : GENERAL_INDOOR_F;
  const startF = p.indoorF ?? DEFAULT_COLD_INDOOR_F;
  const elapsed = Math.min(MAX_ELAPSED_H, Math.round(silenceH));
  const outdoor = [...Array<number>(elapsed).fill(forecast[0] ?? startF), ...forecast];
  const insulation: Insulation = p.heat === 'low' ? 'tight' : 'average';
  const reach = hoursUntilBelow(furnaceOutForecast(startF, outdoor, insulation).curve, limitF);
  if (reach === null) return p.needs.includes('heat') ? [needReason('heat', p, silenceH)] : [];
  const left = remaining(reach, elapsed);
  const who = vulnerable ? ' (infant or older adult at home)' : '';
  const start = p.indoorF === undefined ? `heat ${p.heat}` : `${p.indoorF}°F with heat ${p.heat}`;
  const detail = left === 0 ? (silenceH < 1 ? `Already below ${limitF}°F inside (${start})${who}` : `Likely below ${limitF}°F inside by now (reported ${start}, ${Math.round(silenceH)} h ago)${who}`) : `House reaches ${limitF}°F in about ${left} h (${start})${who}`;
  return [{factor: 'cold-house', detail, hours: left}];
}

function needReasons(p: PacketData, silenceH: number): Reason[] {
  // A heat request is timed by the cooling model in coldReasons.
  const fromNeeds = p.needs.filter((n) => n !== 'heat').map((need) => needReason(need, p, silenceH));
  const help = p.status === 'help' ? [{factor: 'help', detail: 'Asked for help', hours: remaining(HELP_REQUEST_H, silenceH)}] : [];
  return [...fromNeeds, ...help];
}

function needReason(need: Need, p: PacketData, silenceH: number): Reason {
  const fridge = need === 'meds' && p.flags.fridgeMeds;
  const left = remaining(fridge ? FRIDGE_MEDS_H : NEED_BUDGET_H[need], silenceH);
  const what = fridge ? 'refrigerated medicine (insulin or similar)' : NEED_LABEL[need];
  return {factor: `need-${need}`, detail: `Asked for ${what}; get it there within ${left} h`, hours: left};
}

function silenceReasons(p: PacketData, silenceH: number, alarmH: number): Reason[] {
  if (silenceH < alarmH || !isVulnerable(p)) return [];
  // Silence is uncertain risk: it never outranks a known clock that is already under an hour.
  const checkWithin = round1(Math.max(SILENCE_FLOOR_H, 2 * alarmH - silenceH));
  return [{factor: 'silence', detail: `No word for ${Math.floor(silenceH)} h from a household that needs checking on`, hours: checkWithin}];
}

function contextReasons(p: PacketData): Reason[] {
  const labels = [
    p.flags.infant && 'infant',
    p.flags.older && `older adult${p.age !== undefined ? ` (${p.age})` : ''}`,
    p.flags.powerMedical && 'powered medical device',
    p.flags.fridgeMeds && 'refrigerated medicine',
    p.flags.mobility && 'limited mobility',
    p.flags.pets && 'pets',
  ].filter((x): x is string => Boolean(x));
  return labels.length ? [{factor: 'household', detail: `At home: ${labels.join(', ')}; ${p.people} ${p.people === 1 ? 'person' : 'people'}`}] : [];
}

/**
 * 0-100 tie-breaker. Up to 60 points for little time left (60 at 0 h, 0 at 24 h+),
 * plus points for who is at home and what they said.
 */
function urgencyScore(p: PacketData, hoursToHarm: number, silent: boolean): number {
  const time = Math.max(0, 60 - hoursToHarm * 2.5);
  const f = p.flags;
  const people = (f.infant ? 8 : 0) + (f.older ? 6 : 0) + (f.powerMedical ? 8 : 0) + (f.mobility ? 6 : 0) + (f.fridgeMeds ? 4 : 0) + Math.min(6, (p.people - 1) * 2);
  const said = p.status === 'emergency' ? 20 : p.status === 'help' ? 5 : 0;
  return Math.round(Math.min(100, time + people + said + (silent ? 6 : 0)));
}

function tierFor(hoursToHarm: number): Tier {
  return TIER_LIMITS.find(([, limit]) => hoursToHarm <= limit)?.[0] ?? 'ok';
}

export function silenceByBlock(packets: PacketData[], now: string, opts: TriageOptions = {}): BlockSilence[] {
  const alarmH = opts.silenceAlarmH ?? DEFAULT_SILENCE_ALARM_H;
  const latest = latestPerHousehold(packets.filter((p) => p.sentAt <= now));
  const blocks = [...new Set(latest.map((p) => p.block))];
  return blocks
    .map((block): BlockSilence => {
      const silences = latest.filter((p) => p.block === block).map((p) => hoursBetween(p.sentAt, now));
      return {block, households: silences.length, lastHeardH: round1(Math.min(...silences)), silent: silences.filter((h) => h > alarmH).length};
    })
    .sort((a, b) => b.silent - a.silent || b.lastHeardH - a.lastHeardH || a.block.localeCompare(b.block));
}

// ---------- helpers ----------

function isVulnerable(p: PacketData): boolean {
  const f = p.flags;
  return f.infant || f.older || f.powerMedical || f.fridgeMeds || f.mobility;
}

/** Newest packet for each household id, in first-seen order. */
function latestPerHousehold(packets: PacketData[]): PacketData[] {
  const byId = new Map<string, PacketData>();
  for (const p of packets) {
    const seen = byId.get(p.id);
    if (!seen || p.sentAt > seen.sentAt) byId.set(p.id, p);
  }
  return [...byId.values()];
}

/** Hours from `from` to `to`, both read as the same wall clock (minute precision), never negative. */
export function hoursBetween(from: string, to: string): number {
  const hours = (minuteStamp(to) - minuteStamp(from)) / 3_600_000;
  return Number.isFinite(hours) ? Math.max(0, hours) : 0;
}

function minuteStamp(iso: string): number {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(iso);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN;
}

function remaining(budgetH: number, usedH: number): number {
  return round1(Math.max(0, budgetH - usedH));
}

function sinceNote(reportedH: number, silenceH: number): string {
  return silenceH >= 0.5 ? ` (${reportedH} h left when last heard ${round1(silenceH)} h ago)` : '';
}

/** First time the hourly curve falls to `limitF`, linearly interpolated; null if it never does. */
function hoursUntilBelow(curve: CoolingPoint[], limitF: number): number | null {
  if (curve.length > 0 && curve[0].indoorF <= limitF) return 0;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (b.indoorF <= limitF) return round1(a.hour + (a.indoorF - limitF) / (a.indoorF - b.indoorF));
  }
  return null;
}
