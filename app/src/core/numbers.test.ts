import {test} from 'node:test';
import assert from 'node:assert/strict';
import {numbersPreserved, inventsNumbers, numbersIn} from './numbers.ts';

const original = 'If the heat fails, your home falls to 55°F in about 6 h 36 min and 40°F by 2:30 AM.';

test('finds times, decimals and negatives', () => {
  assert.deepEqual(numbersIn('-22°F at 2:30 AM, 1.5 h'), ['-22', '2:30', '1.5']);
});

test('a faithful rewrite keeps every number', () => {
  const ok = 'Without heat, expect 55°F inside in about 6 h 36 min, and 40°F by 2:30 AM.';
  assert.ok(numbersPreserved(original, ok));
  assert.ok(!inventsNumbers(original, ok));
});

test('a changed time is caught', () => {
  assert.ok(!numbersPreserved(original, 'Your home hits 55°F in about 6 h 36 min and 40°F by 3:30 AM.'));
});

test('a made-up number is caught', () => {
  assert.ok(inventsNumbers(original, 'Your home hits 55°F in 6 h 36 min and 40°F by 2:30 AM. Keep it above 65°F.'));
});

test('"2:00 AM" and "2 AM" count as the same time, but 2:30 does not', () => {
  assert.ok(numbersPreserved('Home by 2:00 AM.', 'Be home by 2 AM.'));
  assert.ok(!numbersPreserved('Home by 2:30 AM.', 'Be home by 2 AM.'));
});
