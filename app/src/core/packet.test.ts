import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodePacket, decodePacket, packetToSmsLink, checksum, NEEDS, SMS_LIMIT, type PacketData, type Need} from './packet.ts';

const ROSA: PacketData = {
  v: 1,
  id: 'K3F9',
  block: 'HH-12',
  name: 'Rosa',
  age: 78,
  people: 1,
  flags: {infant: false, older: true, powerMedical: true, fridgeMeds: false, mobility: false, pets: false},
  heat: 'off',
  power: 'off',
  indoorF: 52,
  deviceRunwayH: 1.5,
  needs: ['heat', 'check'],
  status: 'help',
  sentAt: '2022-12-23T14:05',
  note: 'needs ride to dialysis',
};

/** mulberry32: small seeded PRNG so the property tests are repeatable. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPacket(rand: () => number): PacketData {
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[int(0, xs.length - 1)];
  const chars = (alphabet: string, len: number) => Array.from({length: len}, () => pick([...alphabet])).join('');
  const maybe = <T,>(v: T): T | undefined => (rand() < 0.5 ? v : undefined);
  const needs = NEEDS.filter(() => rand() < 0.4) as Need[];
  const pad = (n: number) => String(n).padStart(2, '0');
  const age = maybe(int(0, 119));
  const indoorF = maybe(int(-20, 80));
  const deviceRunwayH = maybe(int(0, 999) / 10);
  const note = maybe(chars('abcdefghij ABC.,!?0123456789', int(1, 120)).replace(/\s+/g, ' ').trim());
  return {
    v: 1,
    id: chars('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', 4),
    block: chars('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 1) + chars('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-', int(0, 5)), // '-' alone means unknown
    name: chars('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', int(1, 12)),
    people: int(1, 99),
    flags: {infant: rand() < 0.3, older: rand() < 0.3, powerMedical: rand() < 0.3, fridgeMeds: rand() < 0.3, mobility: rand() < 0.3, pets: rand() < 0.3},
    heat: pick(['on', 'off', 'low'] as const),
    power: pick(['on', 'off'] as const),
    needs,
    status: pick(['ok', 'help', 'emergency'] as const),
    sentAt: `20${pad(int(0, 99))}-${pad(int(1, 12))}-${pad(int(1, 28))}T${pad(int(0, 23))}:${pad(int(0, 59))}`,
    ...(age !== undefined && {age}),
    ...(indoorF !== undefined && {indoorF}),
    ...(deviceRunwayH !== undefined && {deviceRunwayH}),
    ...(note && {note}),
  };
}

function decodeOk(text: string): PacketData {
  const r = decodePacket(text);
  if (!r.ok) throw new Error(`expected ok, got "${r.error}" for ${text}`);
  return r.data;
}

test('Rosa example reads like the spec and round-trips', () => {
  const text = encodePacket(ROSA);
  assert.match(text, /^WO1 HH-12 Rosa 78 p1 FL:OM H:off P:off 52F R1.5 N:heat,check S:help T:2212231405 #K3F9 M:needs ride to dialysis \*[0-9A-Z]{2}$/);
  assert.deepEqual(decodeOk(text), ROSA);
});

test('500 random packets round-trip and never exceed 160 chars', () => {
  const rand = prng(42);
  for (let i = 0; i < 500; i++) {
    const p = randomPacket(rand);
    const text = encodePacket(p);
    assert.ok(text.length <= SMS_LIMIT, `${text.length} chars: ${text}`);
    assert.match(text, /^[\x20-\x7e]+$/, 'plain printable ASCII');
    const back = decodeOk(text);
    const expectedNote = p.note ? text.match(/ M:(.*) \*..$/)?.[1] : undefined;
    assert.deepEqual(back, {...p, ...(expectedNote !== undefined ? {note: expectedNote} : {})});
    if (p.note) assert.ok(p.note.startsWith(back.note ?? ''), 'note is only ever trimmed');
  }
});

test('worst case: every field at max length still fits, trimming the note first', () => {
  const big: PacketData = {
    ...ROSA,
    block: 'ABCDEF',
    name: 'Bartholomew-J',
    age: 119,
    people: 99,
    flags: {infant: true, older: true, powerMedical: true, fridgeMeds: true, mobility: true, pets: true},
    indoorF: -40,
    deviceRunwayH: 99.9,
    needs: [...NEEDS],
    status: 'emergency',
    note: 'x'.repeat(300),
  };
  const text = encodePacket(big);
  assert.ok(text.length <= SMS_LIMIT, `${text.length}`);
  const back = decodeOk(text);
  assert.equal(back.name, 'Bartholomew-'); // 12-char limit
  assert.ok((back.note ?? '').length > 0 && (back.note ?? '').length < 300);
});

test('checksum catches any single changed character', () => {
  const rand = prng(7);
  const replacements = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-:,.#*'];
  for (let n = 0; n < 40; n++) {
    const text = encodePacket(randomPacket(rand));
    for (let i = 0; i < text.length; i++) {
      const original = text[i];
      const swaps = replacements.filter((c) => c.toUpperCase() !== original.toUpperCase());
      const c = swaps[Math.floor(rand() * swaps.length)];
      const mutated = text.slice(0, i) + c + text.slice(i + 1);
      assert.equal(decodePacket(mutated).ok, false, `accepted "${mutated}" (pos ${i})`);
    }
  }
});

test('checksum catches swapped neighbours', () => {
  const text = encodePacket(ROSA);
  const i = text.indexOf('2212');
  const swapped = text.slice(0, i) + '2122' + text.slice(i + 4);
  assert.equal(decodePacket(swapped).ok, false);
  assert.notEqual(checksum('WO1 AB'), checksum('WO1 BA'));
});

test('decodes from inside a longer message, lowercase, extra whitespace and line breaks', () => {
  const text = encodePacket(ROSA);
  const wrapped = `Hi it's Rosa's daughter. Pasting her status:\n\n  ${text.toLowerCase().replace(/ /g, '   ').replace('p:off', 'p:off\n')}  \nthanks!! call me`;
  const back = decodeOk(wrapped);
  assert.equal(back.block, 'HH-12');
  assert.equal(back.id, 'K3F9');
  assert.equal(back.name, 'rosa');
  assert.equal(back.note, 'needs ride to dialysis');
  assert.equal(back.deviceRunwayH, 1.5);
});

test('skips a broken packet and reads a later good one', () => {
  const good = encodePacket(ROSA);
  const broken = good.replace('Rosa', 'Rosy');
  assert.equal(decodeOk(`${broken} resent: ${good}`).name, 'Rosa');
});

test('names with spaces travel as underscores', () => {
  const text = encodePacket({...ROSA, name: 'Mr Lee'});
  assert.match(text, / Mr_Lee /);
  assert.equal(decodeOk(text).name, 'Mr Lee');
});

test('optional fields can be absent', () => {
  const minimal: PacketData = {...ROSA, needs: [], flags: {infant: false, older: false, powerMedical: false, fridgeMeds: false, mobility: false, pets: false}, status: 'ok'};
  delete (minimal as Partial<PacketData>).age;
  delete (minimal as Partial<PacketData>).indoorF;
  delete (minimal as Partial<PacketData>).deviceRunwayH;
  delete (minimal as Partial<PacketData>).note;
  const text = encodePacket(minimal);
  assert.match(text, /FL:- H:off P:off N:- S:ok/);
  assert.deepEqual(decodeOk(text), minimal);
});

test('note is cleaned to GSM-safe characters', () => {
  const text = encodePacket({...ROSA, note: 'needs ~insulin~ [urgent] *now*  é'});
  assert.equal(decodeOk(text).note, 'needs insulin urgent now');
  assert.doesNotMatch(text, /[~[\]{}|\\^`]/);
});

test('garbage never throws and returns ok:false', () => {
  const junk = ['', 'hello', 'WO1', 'WO1 *AB', 'WO1 HH-12 Rosa p1 *ZZ', 'wo1 '.repeat(50), '\u0000￿', '*'.repeat(200)];
  for (const j of junk) {
    const r = decodePacket(j);
    assert.equal(r.ok, false, j);
    if (!r.ok) assert.ok(r.error.length > 0);
  }
  assert.equal(decodePacket(undefined as unknown as string).ok, false);
});

test('a valid checksum over invalid fields is still rejected', () => {
  const body = 'WO1 HH-12 Rosa p1 FL:- H:hot P:on N:- S:ok T:2212231405 #K3F9';
  assert.equal(decodePacket(`${body} *${checksum(body)}`).ok, false);
  const badMonth = 'WO1 HH-12 Rosa p1 FL:- H:on P:on N:- S:ok T:2213231405 #K3F9';
  assert.equal(decodePacket(`${badMonth} *${checksum(badMonth)}`).ok, false);
});

test('sms links: iOS uses &body=, Android ?body=, body fully encoded', () => {
  const text = encodePacket(ROSA);
  const ios = packetToSmsLink(text, '+1 (216) 555-0100', 'ios');
  const android = packetToSmsLink(text, '216-555-0100', 'android');
  assert.ok(ios.startsWith('sms:+12165550100&body=WO1%20HH-12'));
  assert.ok(android.startsWith('sms:2165550100?body=WO1%20HH-12'));
  assert.ok(ios.includes('%23K3F9') && ios.includes('%2A'));
  assert.equal(decodeURIComponent(ios.split('body=')[1]), text);
  assert.equal(packetToSmsLink('hi', undefined, 'ios'), 'sms:&body=hi');
});

test('decodeAll: finds every packet, even one wrapped across lines by an SMS app', async () => {
  const {decodeAll} = await import('./packet.ts');
  const a = encodePacket({...ROSA, id: 'AAAA'});
  const b = encodePacket({...ROSA, id: 'BBBB', name: 'Bo'});
  const wrapped = a.replace(' S:', '\nS:');
  const r = decodeAll(`first one:\n${wrapped}\nand also ${b}`);
  assert.deepEqual(r.packets.map((p) => p.id), ['AAAA', 'BBBB']);
  assert.equal(r.errors.length, 0);
  assert.equal(decodeAll('hello there').errors.length, 1);
});

test('duplicate needs are collapsed and oversized packets are rejected', async () => {
  const {checksum} = await import('./packet.ts');
  const body = encodePacket({...ROSA, needs: ['check']}).replace(/ \*[0-9A-Z]{2}$/, '').replace('N:check', 'N:check,check,ride,ride');
  const r = decodePacket(`${body} *${checksum(body)}`);
  assert.ok(r.ok, r.ok ? '' : r.error);
  if (r.ok) assert.deepEqual(r.data.needs, ['check', 'ride']);
  const longBody = `WO1 HH-12 Rosa 78 p1 FL:OM H:off P:off 52F R1.5 N:heat S:help T:2212231405 #K3F9 M:${'x'.repeat(200)}`;
  assert.equal(decodePacket(`${longBody} *${checksum(longBody)}`).ok, false);
});

test('garbage numbers never produce an unreadable packet', () => {
  const text = encodePacket({...ROSA, people: Number.NaN, age: 150, indoorF: Number.NaN as unknown as number, name: '<script>alert(1)</script>'});
  const r = decodePacket(text);
  assert.ok(r.ok, r.ok ? '' : r.error);
  if (r.ok) {
    assert.equal(r.data.people, 1);
    assert.ok(!/[<>]/.test(r.data.name));
  }
});
