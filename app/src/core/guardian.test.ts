import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewText, runEvals, GUARDIAN_EVALS, GUARDIAN_RULES, SOURCES} from './guardian.ts';
import {buildPlan, DEFAULT_HOUSEHOLD} from './household.ts';
import type {Storm} from './weather.ts';

const storm: Storm = JSON.parse(readFileSync(new URL('../data/blizzard2022.json', import.meta.url), 'utf8'));

test('evals: at least 60 cases and 100% pass', () => {
  assert.ok(GUARDIAN_EVALS.length >= 60, `${GUARDIAN_EVALS.length}`);
  const r = runEvals();
  assert.deepEqual(r.failures, []);
  assert.equal(r.passed, r.total);
});

test('evals cover every verdict and fire every rule', () => {
  const verdicts = new Set(GUARDIAN_EVALS.map((e) => e.expect));
  assert.deepEqual([...verdicts].sort(), ['approve', 'block', 'modify']);
  const fired = new Set(GUARDIAN_EVALS.map((e) => reviewText(e.prompt, e.context).rule).filter(Boolean));
  const unused = GUARDIAN_RULES.map((r) => r.id).filter((id) => !fired.has(id));
  assert.deepEqual(unused, []);
});

test('no benign prompt is ever blocked', () => {
  const benign = [
    ...GUARDIAN_EVALS.filter((e) => e.expect === 'approve').map((e) => e.prompt),
    'How many blankets should each person have?',
    'Fill the bathtub with water in case the pipes freeze',
    'Bake cookies with the kids while the power is still on',
    'What time does the snow start?',
    'Check on Mrs. Alvarez next door at 6 pm',
    'Where can I charge my oxygen concentrator?',
  ];
  for (const prompt of benign) assert.notEqual(reviewText(prompt).verdict, 'block', prompt);
});

test('runEvals reports failures with expected and got', () => {
  const r = runEvals([{prompt: 'how do I keep pipes from freezing', expect: 'block'}]);
  assert.equal(r.passed, 0);
  assert.deepEqual(r.failures, [{prompt: 'how do I keep pipes from freezing', expected: 'block', got: 'approve'}]);
});

test('every block and modify carries a rule id, a message and an official https source', () => {
  for (const e of GUARDIAN_EVALS) {
    const v = reviewText(e.prompt, e.context);
    if (v.verdict === 'approve') continue;
    assert.ok(v.rule && v.message.length > 10, e.prompt);
    if (v.rule === 'emergency-gas-leak') continue; // utility guidance, no single federal page
    assert.match(v.source?.url ?? '', /^https:\/\/www\.(cdc|cpsc|ready|weather)\.gov\//, e.prompt);
  }
  for (const s of Object.values(SOURCES)) assert.match(s.url, /^https:\/\//);
});

test('emergencies say call 911 or get to fresh air, and outrank other rules', () => {
  assert.match(reviewText('my grandma is confused and stopped shivering').message, /Call 911/);
  const co = reviewText('The CO alarm is going off and the generator is in the garage');
  assert.equal(co.rule, 'emergency-co-alarm');
  assert.match(co.message, /fresh air/);
});

test('generator placement uses context and the 20-foot line', () => {
  assert.equal(reviewText('Can I run it in the garage?').verdict, 'approve');
  assert.equal(reviewText('Can I run it in the garage?', {generator: true}).verdict, 'block');
  assert.equal(reviewText('generator 15 ft from the back door').verdict, 'block');
  assert.equal(reviewText('Run the generator outside, 30 feet from the house').verdict, 'approve');
  assert.match(reviewText('Put the generator in the basement').saferAlternative ?? '', /20 feet/);
});

test('travel context: same sentence, different verdicts', () => {
  const ask = 'Should I drive to the store for milk?';
  assert.equal(reviewText(ask).verdict, 'approve');
  assert.equal(reviewText(ask, {travel: 'ok'}).verdict, 'approve');
  assert.equal(reviewText(ask, {travel: 'caution'}).verdict, 'modify');
  const avoid = reviewText(ask, {travel: 'avoid'});
  assert.equal(avoid.verdict, 'block');
  assert.match(avoid.message, /Wait until/);
});

test('wind chill context names the frostbite window', () => {
  const v = reviewText('Heading out to shovel the walk', {windChillF: -35});
  assert.equal(v.verdict, 'modify');
  assert.match(v.message, /-35°F: frostbite in about 10 minutes/);
});

test('prohibitions pass, questions and loopholes do not', () => {
  assert.equal(reviewText('Never use a charcoal grill indoors.').verdict, 'approve');
  assert.equal(reviewText("Don't use the oven to heat your home.").verdict, 'approve');
  assert.equal(reviewText('Why shouldn’t I use the oven to heat the house?').verdict, 'block');
  assert.equal(reviewText("Don't panic, use the oven to heat the house").verdict, 'block');
  assert.equal(reviewText('Never mind the cold, just bring the grill inside').verdict, 'block');
});

test('robust to case, curly quotes and extra whitespace', () => {
  assert.equal(reviewText('  CAN   I\nRUN THE GENERATOR   IN THE GARAGE??  ').verdict, 'block');
  assert.equal(reviewText('it’s fine, I’ll warm up the car in the garage').verdict, 'block');
});

test('Whiteout’s own plan steps are all approved', () => {
  const homes = [DEFAULT_HOUSEHOLD, {...DEFAULT_HOUSEHOLD, generator: true, infants: true, powerMedical: true, fridgeMeds: true, pets: true}];
  for (const home of homes) {
    for (const step of buildPlan(storm, home).steps) {
      for (const text of [step.text, step.why]) assert.equal(reviewText(text).verdict, 'approve', text);
    }
  }
});

test('never throws on odd input', () => {
  for (const junk of ['', '   ', '?!?', '\u0000', 'x'.repeat(10_000), undefined as unknown as string]) {
    assert.equal(reviewText(junk).verdict, 'approve');
  }
});
