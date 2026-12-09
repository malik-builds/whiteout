import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fillGaps, isStorm} from './weather.ts';

const raw = (time: string, tempF: number | null) => ({time, tempF, feelsF: null, windMph: 5, gustMph: null, snowIn: null, code: 0});

test('gaps are carried forward, never turned into 0°F', () => {
  const out = fillGaps([raw('a', null), raw('b', 30), raw('c', null), raw('d', 28)]);
  assert.deepEqual(out.map((h) => h.time), ['b', 'c', 'd']);
  assert.equal(out[1].tempF, 30);
  assert.equal(out[0].feelsF, 30);
});

test('isStorm rejects empty or broken caches', () => {
  assert.equal(isStorm(null), false);
  assert.equal(isStorm({place: 'x', hours: []}), false);
  assert.equal(isStorm({place: 'x', hours: [{time: 't', tempF: NaN}]}), false);
  assert.equal(isStorm({place: 'x', hours: [{time: 't', tempF: 20}]}), true);
});
