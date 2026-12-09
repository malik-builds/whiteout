import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findHazards, hourRisk, lastSafeTravel} from './hazards.ts';
import type {Storm, Hour} from './weather.ts';

const storm: Storm = JSON.parse(readFileSync(new URL('../data/blizzard2022.json', import.meta.url), 'utf8'));

const h = (time: string, tempF: number, windMph = 5, gustMph = 10, snowIn = 0): Hour => ({time, tempF, feelsF: tempF, windMph, gustMph, snowIn, code: 0});

test('2022 blizzard replay: finds the flash freeze on the morning of Dec 23', () => {
  const ff = findHazards(storm.hours).filter((x) => x.kind === 'flash-freeze');
  assert.ok(ff.length >= 1);
  assert.ok(ff[0].start.startsWith('2022-12-2'), ff[0].start);
  assert.equal(ff[0].severity, 3);
});

test('2022 blizzard replay: finds whiteout and frostbite windows', () => {
  const kinds = new Set(findHazards(storm.hours).map((x) => x.kind));
  assert.ok(kinds.has('whiteout'));
  assert.ok(kinds.has('frostbite'));
});

test('2022 blizzard replay: there is a last safe travel hour before the storm', () => {
  const r = lastSafeTravel(storm.hours, 0);
  assert.ok(r !== null);
  assert.ok(r!.lastSafe < '2022-12-23T12:00', r!.lastSafe);
});

test('calm day has no hazards and ok travel', () => {
  const calm = Array.from({length: 24}, (_, i) => h(`2026-01-01T${String(i).padStart(2, '0')}:00`, 35));
  assert.equal(findHazards(calm).length, 0);
  assert.equal(hourRisk(calm[0]).travel, 'ok');
  assert.equal(lastSafeTravel(calm), null);
});

test('a 20 degree drop to below freezing in 4 hours is a flash freeze', () => {
  const hours = [h('t0', 38), h('t1', 34), h('t2', 28), h('t3', 22), h('t4', 18), h('t5', 17)];
  const ff = findHazards(hours).filter((x) => x.kind === 'flash-freeze');
  assert.equal(ff.length, 1);
});

test('risk score stays within 0-100', () => {
  for (const x of storm.hours) {
    const r = hourRisk(x);
    assert.ok(r.score >= 0 && r.score <= 100);
  }
});
