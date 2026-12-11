import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sceneFor, daylight, indoorAfter} from './sceneParams.ts';
import type {Storm} from './weather.ts';

const storm: Storm = JSON.parse(readFileSync(new URL('../data/blizzard2022.json', import.meta.url), 'utf8'));
const at = (t: string) => storm.hours.find((h) => h.time === t)!;
const base = {powerOn: true, hoursWithoutHeat: 0, outdoorSinceOutage: [], insulation: 'average' as const};

test('calm evening before the storm vs. the whiteout the next morning', () => {
  const calm = sceneFor({...base, hour: at('2022-12-22T18:00')});
  const storm9 = sceneFor({...base, hour: at('2022-12-23T09:00')});
  assert.ok(storm9.whiteout > calm.whiteout + 0.4, `${calm.whiteout} -> ${storm9.whiteout}`);
  assert.ok(storm9.chill > calm.chill);
  assert.ok(storm9.snow > calm.snow);
});

test('daylight is 0 at night and 1 at midday', () => {
  assert.equal(daylight('2022-12-23T02:00'), 0);
  assert.equal(daylight('2022-12-23T12:00'), 1);
  assert.ok(daylight('2022-12-23T08:00') > 0 && daylight('2022-12-23T08:00') < 1);
});

test('the house cools after the power goes out, and frost follows', () => {
  const outdoor = storm.hours.slice(storm.hours.findIndex((h) => h.time === '2022-12-23T08:00')).map((h) => h.tempF);
  assert.equal(indoorAfter(0, outdoor, 'average'), 68);
  const later = sceneFor({hour: at('2022-12-23T20:00'), powerOn: false, hoursWithoutHeat: 12, outdoorSinceOutage: outdoor, insulation: 'average'});
  assert.ok(later.indoorF < 52 && later.indoorF > 30, String(later.indoorF));
  assert.ok(later.cold > 0.4);
  assert.equal(later.power, 0);
});

test('every hour of the replay gives values in range', () => {
  for (const hour of storm.hours) {
    const s = sceneFor({...base, hour});
    for (const [k, v] of Object.entries(s)) if (k !== 'indoorF' && k !== 'wind') assert.ok(v >= 0 && v <= 1, `${hour.time} ${k}=${v}`);
  }
});
