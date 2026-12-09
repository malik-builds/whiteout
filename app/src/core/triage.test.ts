import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {PacketData} from './packet.ts';
import {rankHouseholds, silenceByBlock, hoursBetween, NO_KNOWN_HARM_H, FRIDGE_MEDS_H, UNKNOWN_DEVICE_RUNWAY_H, type Ranked} from './triage.ts';

const NOW = '2022-12-23T16:00';
const COLD = Array<number>(48).fill(5); // 5 F outside for two days
const NO_FLAGS = {infant: false, older: false, powerMedical: false, fridgeMeds: false, mobility: false, pets: false};

function household(overrides: Partial<PacketData> = {}): PacketData {
  return {v: 1, id: 'aaaa', block: 'HH-1', name: 'Sam', people: 2, flags: NO_FLAGS, heat: 'on', power: 'on', needs: [], status: 'ok', sentAt: NOW, ...overrides};
}

function rankOne(p: PacketData, forecast = COLD, alarm?: number): Ranked {
  const [r] = rankHouseholds([p], NOW, forecast, alarm === undefined ? {} : {silenceAlarmH: alarm});
  return r;
}

const factors = (r: Ranked) => r.reasons.map((x) => x.factor);

test('no packets gives an empty ranking and no blocks', () => {
  assert.deepEqual(rankHouseholds([], NOW, COLD), []);
  assert.deepEqual(silenceByBlock([], NOW), []);
});

test('a warm, quiet-but-recent household is ok', () => {
  const r = rankOne(household());
  assert.equal(r.hoursToHarm, NO_KNOWN_HARM_H);
  assert.equal(r.tier, 'ok');
  assert.equal(r.silenceH, 0);
});

test('emergency status is 0 hours and tier now', () => {
  const r = rankOne(household({status: 'emergency'}));
  assert.equal(r.hoursToHarm, 0);
  assert.equal(r.tier, 'now');
  assert.equal(r.reasons[0].factor, 'emergency');
});

test('powered medical device on battery: hours = reported runway', () => {
  const r = rankOne(household({flags: {...NO_FLAGS, powerMedical: true}, power: 'off', deviceRunwayH: 1.5}));
  assert.equal(r.hoursToHarm, 1.5);
  assert.equal(r.tier, 'now');
  assert.match(r.reasons[0].detail, /battery runs out in about 1.5 h/);
});

test('device runway counts down from when the packet was sent', () => {
  const r = rankOne(household({flags: {...NO_FLAGS, powerMedical: true}, power: 'off', deviceRunwayH: 5, sentAt: '2022-12-23T14:00'}));
  assert.equal(r.hoursToHarm, 3);
  assert.match(r.reasons[0].detail, /5 h left when last heard 2 h ago/);
});

test('unknown device runway is assumed short; power on means no device clock', () => {
  const unknown = rankOne(household({flags: {...NO_FLAGS, powerMedical: true}, power: 'off'}));
  assert.equal(unknown.hoursToHarm, UNKNOWN_DEVICE_RUNWAY_H);
  const powered = rankOne(household({flags: {...NO_FLAGS, powerMedical: true}, power: 'on', deviceRunwayH: 1}));
  assert.ok(!factors(powered).includes('device-battery'));
});

test('cold house: older adult uses 50 F, others 40 F, so the older home ranks first', () => {
  const older = rankOne(household({id: 'old1', heat: 'off', indoorF: 62, flags: {...NO_FLAGS, older: true}}));
  const adult = rankOne(household({id: 'adlt', heat: 'off', indoorF: 62}));
  assert.equal(older.reasons[0].factor, 'cold-house');
  assert.match(older.reasons[0].detail, /reaches 50°F in about [\d.]+ h/);
  assert.match(adult.reasons[0].detail, /reaches 40°F/);
  assert.ok(older.hoursToHarm < adult.hoursToHarm);
  // 62 F -> 50 F at 5 F outside, tau 32 h: about 7 h
  assert.ok(older.hoursToHarm > 6 && older.hoursToHarm < 8, `${older.hoursToHarm}`);
});

test('cold house defaults to 62 F when indoor temp is unknown, and low heat cools slower', () => {
  const unknown = rankOne(household({heat: 'off', flags: {...NO_FLAGS, infant: true}}));
  const known = rankOne(household({heat: 'off', indoorF: 62, flags: {...NO_FLAGS, infant: true}}));
  assert.equal(unknown.hoursToHarm, known.hoursToHarm);
  const low = rankOne(household({heat: 'low', indoorF: 62, flags: {...NO_FLAGS, infant: true}}));
  assert.ok(low.hoursToHarm > known.hoursToHarm);
});

test('a house already below the limit is 0 hours', () => {
  const r = rankOne(household({heat: 'off', indoorF: 45, flags: {...NO_FLAGS, older: true}}));
  assert.equal(r.hoursToHarm, 0);
  assert.match(r.reasons[0].detail, /below 50°F inside/);
});

test('mild weather: heat off never crosses the limit', () => {
  const r = rankOne(household({heat: 'off', indoorF: 62}), Array(48).fill(55));
  assert.ok(!factors(r).includes('cold-house'));
  assert.equal(r.hoursToHarm, NO_KNOWN_HARM_H);
});

test('needs meds with refrigerated medicine is 6 h; plain meds is longer', () => {
  const fridge = rankOne(household({needs: ['meds'], flags: {...NO_FLAGS, fridgeMeds: true}}));
  const plain = rankOne(household({needs: ['meds']}));
  assert.equal(fridge.hoursToHarm, FRIDGE_MEDS_H);
  assert.match(fridge.reasons[0].detail, /refrigerated medicine/);
  assert.ok(plain.hoursToHarm > FRIDGE_MEDS_H);
});

test('help status and other needs each add a clock', () => {
  const r = rankOne(household({status: 'help', needs: ['water', 'shovel']}));
  assert.ok(factors(r).includes('help'));
  assert.ok(factors(r).includes('need-water'));
  assert.equal(r.hoursToHarm, 12);
  assert.equal(r.tier, 'watch');
});

test('silence escalates only for vulnerable households', () => {
  const sentAt = '2022-12-23T12:00'; // 4 h ago, alarm at 3 h
  const older = rankOne(household({sentAt, flags: {...NO_FLAGS, older: true}}));
  const silenceReason = older.reasons.find((x) => x.factor === 'silence');
  if (!silenceReason) throw new Error('expected a silence reason');
  assert.equal(silenceReason.detail.startsWith('No word for 4 h'), true);
  assert.equal(older.hoursToHarm, 2); // 2 x 3 - 4
  assert.equal(older.silenceH, 4);
  const healthy = rankOne(household({sentAt}));
  assert.ok(!factors(healthy).includes('silence'));
  assert.equal(healthy.hoursToHarm, NO_KNOWN_HARM_H);
});

test('longer silence means a sooner check, and the alarm is configurable', () => {
  const flags = {...NO_FLAGS, mobility: true};
  assert.equal(rankOne(household({sentAt: '2022-12-23T08:00', flags})).hoursToHarm, 1); // silence is floored at 1 h
  assert.ok(!factors(rankOne(household({sentAt: '2022-12-23T12:00', flags}), COLD, 6)).includes('silence'));
});

test('ordering: ascending hours to harm, score breaks ties', () => {
  const packets = [
    household({id: 'warm', block: 'A'}),
    household({id: 'oxyg', block: 'B', flags: {...NO_FLAGS, powerMedical: true, older: true}, power: 'off', deviceRunwayH: 1.5, heat: 'off', indoorF: 60}),
    household({id: 'emer', block: 'A', status: 'emergency'}),
    household({id: 'insl', block: 'C', needs: ['meds'], flags: {...NO_FLAGS, fridgeMeds: true}}),
    household({id: 'emr2', block: 'C', status: 'emergency', flags: {...NO_FLAGS, infant: true}}),
  ];
  const ranked = rankHouseholds(packets, NOW, COLD);
  assert.deepEqual(ranked.map((r) => r.packet.id), ['emr2', 'emer', 'oxyg', 'insl', 'warm']);
  assert.ok(ranked[0].score > ranked[1].score);
  for (const r of ranked) assert.ok(r.score >= 0 && r.score <= 100);
  const oxygen = ranked[2];
  assert.deepEqual(factors(oxygen).slice(0, 2), ['device-battery', 'cold-house']);
  assert.equal(oxygen.reasons.at(-1)?.factor, 'household');
});

test('only the newest packet per household counts', () => {
  const old = household({id: 'rosa', status: 'emergency', sentAt: '2022-12-23T10:00'});
  const fresh = household({id: 'rosa', status: 'ok', sentAt: '2022-12-23T15:30'});
  const ranked = rankHouseholds([fresh, old], NOW, COLD);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].packet.status, 'ok');
});

test('silenceByBlock counts households, last heard and silent ones', () => {
  const packets = [
    household({id: 'a1', block: 'A', sentAt: '2022-12-23T15:00'}),
    household({id: 'a2', block: 'A', sentAt: '2022-12-23T10:00'}),
    household({id: 'b1', block: 'B', sentAt: '2022-12-23T11:00'}),
    household({id: 'b2', block: 'B', sentAt: '2022-12-23T12:30'}),
    household({id: 'c1', block: 'C', sentAt: '2022-12-23T15:45'}),
  ];
  assert.deepEqual(silenceByBlock(packets, NOW), [
    {block: 'B', households: 2, lastHeardH: 3.5, silent: 2},
    {block: 'A', households: 2, lastHeardH: 1, silent: 1},
    {block: 'C', households: 1, lastHeardH: 0.3, silent: 0},
  ]);
});

test('hoursBetween reads both times on the same clock and never goes negative', () => {
  assert.equal(hoursBetween('2022-12-23T14:05', '2022-12-23T16:35'), 2.5);
  assert.equal(hoursBetween('2022-12-23T14:05', '2022-12-23T16:35:00Z'), 2.5);
  assert.equal(hoursBetween('2022-12-23T18:00', '2022-12-23T16:00'), 0);
  assert.equal(hoursBetween('2022-12-31T23:00', '2023-01-01T01:00'), 2);
  assert.equal(hoursBetween('garbage', NOW), 0);
});
