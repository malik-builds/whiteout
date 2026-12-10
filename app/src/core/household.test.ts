import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPlan, DEFAULT_HOUSEHOLD} from './household.ts';
import type {Storm} from './weather.ts';

const storm: Storm = JSON.parse(readFileSync(new URL('../data/blizzard2022.json', import.meta.url), 'utf8'));

test('default household gets errands, heat backup and CO steps, life safety first', () => {
  const p = buildPlan(storm, DEFAULT_HOUSEHOLD);
  const ids = p.steps.map((s) => s.id);
  for (const id of ['errands', 'heat-backup', 'co', 'vulnerable', 'neighbors']) assert.ok(ids.includes(id), id);
  assert.equal(p.steps[0].priority, 1);
  for (let i = 1; i < p.steps.length; i++) assert.ok(p.steps[i - 1].priority <= p.steps[i].priority);
});

test('errands are due by the last safe travel hour', () => {
  const p = buildPlan(storm, DEFAULT_HOUSEHOLD);
  const e = p.steps.find((s) => s.id === 'errands')!;
  assert.equal(e.by, p.travel!.lastSafe);
});

test('medical equipment and fridge medicine add life-safety steps', () => {
  const p = buildPlan(storm, {...DEFAULT_HOUSEHOLD, powerMedical: true, fridgeMeds: true});
  const ids = p.steps.map((s) => s.id);
  assert.ok(ids.includes('med-power') && ids.includes('fridge-meds'));
});

test('no car means no errands step; generator changes CO wording', () => {
  const p = buildPlan(storm, {...DEFAULT_HOUSEHOLD, car: false, generator: true});
  assert.ok(!p.steps.some((s) => s.id === 'errands'));
  assert.match(p.steps.find((s) => s.id === 'co')!.text, /20 feet/);
});

test('furnace-out forecast is reported for the replay', () => {
  const p = buildPlan(storm, DEFAULT_HOUSEHOLD);
  assert.ok(p.furnace.hoursTo55 !== null && p.furnace.hoursTo55 > 0);
});

test('corrupted saved settings fall back field by field', async () => {
  const {sanitizeHousehold} = await import('./household.ts');
  const h = sanitizeHousehold({insulation: 'foam', people: 'many', pets: 'yes', heat: 'wood', infants: true});
  assert.equal(h.insulation, DEFAULT_HOUSEHOLD.insulation);
  assert.equal(h.people, DEFAULT_HOUSEHOLD.people);
  assert.equal(h.pets, DEFAULT_HOUSEHOLD.pets);
  assert.equal(h.heat, 'wood');
  assert.equal(h.infants, true);
  assert.deepEqual(sanitizeHousehold(null), DEFAULT_HOUSEHOLD);
  assert.deepEqual(sanitizeHousehold('garbage'), DEFAULT_HOUSEHOLD);
});
