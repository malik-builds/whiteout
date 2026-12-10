// Whiteout Packet: one household's status in ONE plain-text SMS.
//
// Layout (tokens separated by single spaces; [..] = optional):
//
//   WO1 BLOCK NAME [AGE] pN FL:flags H:heat P:power [TEMPF] [Rhours] N:needs S:status T:YYMMDDHHMM #ID [M:note] *CS
//
//   WO1      magic + format version, so a person reading the SMS knows what it is
//   BLOCK    block code, 1-6 chars of A-Z 0-9 -        ("-" = unknown)
//   NAME     first name or label, 1-12 chars of A-Z a-z 0-9 ' . - _  (spaces are sent as "_")
//   AGE      0-119, digits only
//   pN       people in the home, 1-99
//   FL:      flag letters, any order, "-" for none:
//              I infant, O older adult, M powered medical device, F refrigerated medicine,
//              W mobility limits (wheelchair), P pets
//   H:       heat on | off | low
//   P:       power on | off
//   TEMPF    indoor temperature in whole degrees F, e.g. 52F or -3F
//   Rhours   battery hours left for a powered medical device, one decimal, e.g. R1.5
//   N:       comma list of heat,meds,food,water,ride,shovel,check  ("-" for none)
//   S:       ok | help | emergency
//   T:       sent time, local minute: 2022-12-23T14:05 -> 2212231405
//   #ID      4-char base36 household id
//   M:note   free text, always last before the checksum; trimmed to fit
//   *CS      2-char base36 checksum (see `checksum`)
//
// Every character is in the GSM-7 basic set, so the 160-char limit is exact (no
// 2-septet escapes like ~ [ ] { }), and it survives copy/paste and QR codes. Decoding
// is case-insensitive and collapses whitespace; text around the packet is ignored.
//
// Example: WO1 HH-12 Rosa 78 p1 FL:OM H:off P:off 52F R1.5 N:heat,check S:help T:2212231405 #K3F9 M:needs ride to dialysis *1G

export type Status = 'ok' | 'help' | 'emergency';
export type Need = 'heat' | 'meds' | 'food' | 'water' | 'ride' | 'shovel' | 'check';
export type PacketFlags = {
  infant: boolean;
  older: boolean;
  powerMedical: boolean;
  fridgeMeds: boolean;
  mobility: boolean;
  pets: boolean;
};

export type PacketData = {
  v: 1;
  id: string; // 4 chars base36
  block: string; // short block code like "HH-12" (<= 6 chars)
  name: string; // first name or label, <= 12 chars
  age?: number;
  people: number;
  flags: PacketFlags;
  heat: 'on' | 'off' | 'low';
  power: 'on' | 'off';
  indoorF?: number;
  deviceRunwayH?: number; // hours of battery left for a powered medical device
  needs: Need[];
  status: Status;
  sentAt: string; // ISO minute, e.g. 2022-12-23T14:05
  note?: string; // free text, trimmed to fit
};

export type DecodeResult = {ok: true; data: PacketData} | {ok: false; error: string};

export const SMS_LIMIT = 160;
export const NEEDS: readonly Need[] = ['heat', 'meds', 'food', 'water', 'ride', 'shovel', 'check'];
const FLAG_LETTERS: ReadonlyArray<[keyof PacketFlags, string]> = [
  ['infant', 'I'],
  ['older', 'O'],
  ['powerMedical', 'M'],
  ['fridgeMeds', 'F'],
  ['mobility', 'W'],
  ['pets', 'P'],
];
const CHECKSUM_PRIME = 1291; // largest prime below 36^2, so it fits in 2 base36 chars
const MAX_NAME = 12;
const MAX_BLOCK = 6;

// ---------- encode ----------

export function encodePacket(d: PacketData): string {
  const head = headTokens(d).join(' ');
  const name = nameToken(d.name);
  const note = cleanNote(d.note ?? '');
  const fixedLength = withName(head, name).length + ' *CS'.length;
  const noteRoom = SMS_LIMIT - fixedLength - ' M:'.length;
  const fittedNote = noteRoom > 0 ? note.slice(0, noteRoom).trimEnd() : '';
  const nameRoom = SMS_LIMIT - (fixedLength - name.length);
  const fittedName = name.length > nameRoom ? name.slice(0, Math.max(1, nameRoom)) : name;
  const body = withName(head, fittedName) + (fittedNote ? ` M:${fittedNote}` : '');
  return `${body} *${checksum(body)}`;
}

/** Tokens after NAME, with a NAME placeholder at index 1. */
function headTokens(d: PacketData): string[] {
  const tokens = [blockToken(d.block), '\u0000'];
  if (d.age !== undefined && Number.isFinite(d.age)) tokens.push(String(clampInt(d.age, 0, 119)));
  tokens.push(`p${clampInt(d.people, 1, 99)}`, `FL:${flagsToken(d.flags)}`, `H:${d.heat}`, `P:${d.power}`);
  if (d.indoorF !== undefined && Number.isFinite(d.indoorF)) tokens.push(`${clampInt(d.indoorF, -99, 199)}F`);
  if (d.deviceRunwayH !== undefined && Number.isFinite(d.deviceRunwayH)) tokens.push(`R${runwayText(d.deviceRunwayH)}`);
  tokens.push(`N:${needsToken(d.needs)}`, `S:${d.status}`, `T:${timeToken(d.sentAt)}`, `#${idToken(d.id)}`);
  return tokens;
}

function withName(head: string, name: string): string {
  return 'WO1 ' + head.replace('\u0000', name);
}

function blockToken(block: string): string {
  const clean = block.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, MAX_BLOCK);
  return clean || '-';
}

function nameToken(name: string): string {
  const clean = name.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9'._-]/g, '').slice(0, MAX_NAME);
  return clean || '-';
}

function flagsToken(flags: PacketFlags): string {
  const letters = FLAG_LETTERS.filter(([key]) => flags[key]).map(([, letter]) => letter).join('');
  return letters || '-';
}

function needsToken(needs: Need[]): string {
  const unique = needs.filter((n, i) => NEEDS.includes(n) && needs.indexOf(n) === i);
  return unique.length ? unique.join(',') : '-';
}

function runwayText(hours: number): string {
  const r = Math.round(Math.min(99.9, Math.max(0, hours)) * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function idToken(id: string): string {
  return id.toUpperCase().replace(/[^0-9A-Z]/g, '').padStart(4, '0').slice(0, 4);
}

function timeToken(sentAt: string): string {
  const m = /^20(\d\d)-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(sentAt);
  if (!m) throw new RangeError(`sentAt must look like 2022-12-23T14:05, got "${sentAt}"`);
  return m.slice(1).join('');
}

/** Keep only GSM-7-safe ASCII, drop the checksum marker, collapse whitespace. */
function cleanNote(note: string): string {
  return note.replace(/[^A-Za-z0-9 .,!?'"\-:;/()&%+=@#$<>_]/g, ' ').replace(/\s+/g, ' ').trim();
}

function clampInt(n: number, lo: number, hi: number): number {
  // Bad input (NaN, null, a string) becomes the low end instead of "NaN" in the text.
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : lo;
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Weighted sum of character codes (weight = position + 1) mod 1291, over the
 * upper-cased body. Because 1291 is prime and longer than any packet, every
 * single-character substitution and every adjacent swap changes the sum.
 */
export function checksum(body: string): string {
  const text = body.toUpperCase();
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum = (sum + (i + 1) * text.charCodeAt(i)) % CHECKSUM_PRIME;
  return sum.toString(36).toUpperCase().padStart(2, '0');
}

// ---------- decode ----------

const PACKET_IN_TEXT = /\bWO1 .*? \*([0-9A-Z]{2})(?![0-9A-Z])/gi;
const HEAD = new RegExp(
  '^(?<block>[A-Z0-9-]{1,6}) (?<name>[A-Za-z0-9\'._-]{1,12}) (?:(?<age>\\d{1,3}) )?P(?<people>\\d{1,2}) ' +
    'FL:(?<flags>[IOMFWP]+|-) H:(?<heat>ON|OFF|LOW) P:(?<power>ON|OFF) (?:(?<indoor>-?\\d{1,3})F )?' +
    '(?:R(?<runway>\\d{1,2}(?:\\.\\d)?) )?N:(?<needs>[A-Z,]+|-) S:(?<status>OK|HELP|EMERGENCY) ' +
    'T:(?<time>\\d{10}) #(?<id>[0-9A-Z]{4})(?: M:(?<note>.*))?$',
  'i',
);

export function decodePacket(text: string): DecodeResult {
  try {
    const flat = String(text).replace(/\s+/g, ' ');
    const candidates = [...flat.matchAll(PACKET_IN_TEXT)];
    if (candidates.length === 0) return {ok: false, error: 'No Whiteout packet found (looking for "WO1 ... *XX").'};
    let firstError = '';
    for (const match of candidates) {
      const result = decodeCandidate(match[0], match[1]);
      if (result.ok) return result;
      firstError ||= result.error;
    }
    return {ok: false, error: firstError};
  } catch {
    return {ok: false, error: 'Packet could not be read.'};
  }
}

function decodeCandidate(packet: string, sentChecksum: string): DecodeResult {
  if (packet.length > SMS_LIMIT) return {ok: false, error: `Packet is longer than ${SMS_LIMIT} characters, so it was not made by Whiteout.`};
  const body = packet.slice(0, packet.length - ' *XX'.length).trim();
  if (checksum(body) !== sentChecksum.toUpperCase()) {
    return {ok: false, error: 'Checksum does not match: the packet was changed or mistyped.'};
  }
  const m = HEAD.exec(body.slice('WO1 '.length));
  if (!m?.groups) return {ok: false, error: 'Packet fields are out of order or malformed.'};
  return fieldsToData(m.groups);
}

function fieldsToData(g: Record<string, string | undefined>): DecodeResult {
  const needs = parseNeeds(g.needs ?? '-');
  if (!needs) return {ok: false, error: `Unknown need in "${g.needs}".`};
  const sentAt = parseTime(g.time ?? '');
  if (!sentAt) return {ok: false, error: `Bad time "${g.time}".`};
  const people = Number(g.people);
  if (people < 1) return {ok: false, error: 'People must be at least 1.'};
  const data: PacketData = {
    v: 1,
    id: (g.id ?? '').toUpperCase(),
    block: g.block === '-' ? '' : (g.block ?? '').toUpperCase(),
    name: g.name === '-' ? '' : (g.name ?? '').replace(/_/g, ' '),
    people,
    flags: parseFlags(g.flags ?? '-'),
    heat: (g.heat ?? '').toLowerCase() as PacketData['heat'],
    power: (g.power ?? '').toLowerCase() as PacketData['power'],
    needs,
    status: (g.status ?? '').toLowerCase() as Status,
    sentAt,
    ...(g.age !== undefined && {age: Math.min(119, Number(g.age))}),
    ...(g.indoor !== undefined && {indoorF: Number(g.indoor)}),
    ...(g.runway !== undefined && {deviceRunwayH: Number(g.runway)}),
    ...(g.note !== undefined && g.note.trim() !== '' && {note: g.note.trim()}),
  };
  return {ok: true, data};
}

function parseFlags(token: string): PacketFlags {
  const letters = token.toUpperCase();
  const entries = FLAG_LETTERS.map(([key, letter]) => [key, letters.includes(letter)] as const);
  return Object.fromEntries(entries) as PacketFlags;
}

function parseNeeds(token: string): Need[] | null {
  if (token === '-') return [];
  const parts = token.toLowerCase().split(',');
  if (!parts.every((p): p is Need => (NEEDS as readonly string[]).includes(p))) return null;
  return [...new Set(parts)] as Need[];
}

function parseTime(token: string): string | null {
  const m = /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/.exec(token);
  if (!m) return null;
  const [, yy, mo, dd, hh, mi] = m;
  const valid = +mo >= 1 && +mo <= 12 && +dd >= 1 && +dd <= 31 && +hh <= 23 && +mi <= 59;
  return valid ? `20${yy}-${mo}-${dd}T${hh}:${mi}` : null;
}

// ---------- SMS link ----------

/**
 * sms: URI that opens the messages app with the packet filled in. iOS separates the
 * body with "&body=", Android with "?body=". The body is percent-encoded per RFC 3986.
 */
export function packetToSmsLink(text: string, phone: string | undefined, platform: 'ios' | 'android'): string {
  const number = (phone ?? '').replace(/(?!^\+)[^\d]/g, '');
  const body = encodeURIComponent(text).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `sms:${number}${platform === 'ios' ? '&' : '?'}body=${body}`;
}

/**
 * Every packet in a pasted or scanned text, even when an SMS app wrapped a packet across
 * lines. Returns the good packets and one error per piece that looked like a packet but failed.
 */
export function decodeAll(text: string): {packets: PacketData[]; errors: string[]} {
  const flat = String(text).slice(0, 20_000).replace(/\s+/g, ' ');
  const pieces = flat.split(/(?=\bWO1 )/i).filter((p) => /^WO1 /i.test(p));
  const packets: PacketData[] = [];
  const errors: string[] = [];
  for (const piece of pieces.slice(0, 50)) {
    const r = decodePacket(piece);
    if (r.ok) packets.push(r.data);
    else errors.push(r.error);
  }
  if (pieces.length === 0 && flat.trim()) errors.push('No Whiteout packet found (looking for "WO1 ... *XX").');
  return {packets, errors};
}
