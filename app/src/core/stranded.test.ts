import {test} from 'node:test';
import assert from 'node:assert/strict';
import {engineCycle, strandedMessage} from './stranded.ts';

test('engine runs the first 10 minutes of each hour, then rests 50', () => {
  assert.deepEqual(engineCycle(0), {phase: 'run', minutesLeft: 10, cycle: 1});
  assert.deepEqual(engineCycle(9.5), {phase: 'run', minutesLeft: 1, cycle: 1});
  assert.deepEqual(engineCycle(10), {phase: 'off', minutesLeft: 50, cycle: 1});
  assert.deepEqual(engineCycle(61), {phase: 'run', minutesLeft: 9, cycle: 2});
  assert.equal(engineCycle(-5).phase, 'run');
});

test('the help text carries coordinates, or says it has none', () => {
  const m = strandedMessage({lat: 41.4993, lon: -81.6944}, 2);
  assert.match(m, /41\.49930, -81\.69440/);
  assert.match(m, /2 people/);
  assert.match(strandedMessage(null, 1), /could not get my location.*1 person/);
});
