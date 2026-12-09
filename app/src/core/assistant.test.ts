import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ask, classify} from './assistant.ts';
import {DEFAULT_HOUSEHOLD} from './household.ts';
import type {Storm} from './weather.ts';

const storm: Storm = JSON.parse(readFileSync(new URL('../data/blizzard2022.json', import.meta.url), 'utf8'));
const at = (t: string) => storm.hours.findIndex((h) => h.time === t);

test('routes common questions', () => {
  assert.equal(classify('Can I drive to the store?'), 'travel');
  assert.equal(classify('how long until my pipes freeze'), 'pipes');
  assert.equal(classify('the power just went out'), 'heat');
});

test('evening before: travel answer names the last safe hour', () => {
  const a = ask('Should I drive to the store?', storm, DEFAULT_HOUSEHOLD, at('2022-12-22T18:00'));
  assert.match(a.text, /2:00 AM/);
  assert.equal(a.verdict.verdict, 'approve');
  assert.deepEqual(a.trace.map((t) => t.agent), ['Dispatcher', 'Forecaster', 'Planner', 'Safety']);
});

test('during the whiteout, the Guardian blocks driving', () => {
  const a = ask('I need to drive to Toledo right now', storm, DEFAULT_HOUSEHOLD, at('2022-12-23T10:00'));
  assert.equal(a.verdict.verdict, 'block');
  assert.equal(a.trace[a.trace.length - 1].agent, 'Safety');
});

test('oven for heat is blocked before planning even runs', () => {
  const a = ask('Can I leave the oven open to heat the kitchen?', storm, DEFAULT_HOUSEHOLD, at('2022-12-23T10:00'));
  assert.equal(a.verdict.verdict, 'block');
  assert.equal(a.trace.length, 2);
});

test('heat question uses the furnace-out forecast', () => {
  const a = ask('What if the power goes out?', storm, DEFAULT_HOUSEHOLD, at('2022-12-23T08:00'));
  assert.match(a.text, /55°F in about/);
});

test('heat answer matches the furnace-out clock exactly (same model, same hour, same thresholds)', async () => {
  const {heatLoss} = await import('./physics.ts');
  const {inHours} = await import('./format.ts');
  const i = at('2022-12-22T18:00');
  const f = heatLoss(68, storm.hours.slice(i, i + 36).map((h) => h.tempF), DEFAULT_HOUSEHOLD.insulation, true);
  const a = ask('What if the power goes out?', storm, DEFAULT_HOUSEHOLD, i);
  assert.ok(a.text.includes(`55°F in about ${inHours(f.hoursTo55!)}`), a.text);
  assert.ok(a.text.includes(`50°F`), a.text);
});
