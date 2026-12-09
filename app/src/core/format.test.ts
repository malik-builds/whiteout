import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clockTime, dayLabel, hoursBetween, addHours, inHours, shortHour} from './format.ts';

test('clock and day labels', () => {
  assert.equal(clockTime('2022-12-23T00:00'), '12:00 AM');
  assert.equal(clockTime('2022-12-23T14:05'), '2:05 PM');
  assert.equal(dayLabel('2022-12-22T18:00'), 'Thu Dec 22');
  assert.equal(shortHour('2022-12-22T12:00'), '12p');
});

test('hour math crosses midnight and months', () => {
  assert.equal(hoursBetween('2022-12-22T18:00', '2022-12-23T02:00'), 8);
  assert.equal(addHours('2022-12-31T23:00', 2), '2023-01-01T01:00');
  assert.equal(addHours('2022-12-23T08:00', 6.6), '2022-12-23T14:36');
});

test('inHours wording', () => {
  assert.equal(inHours(0.5), '30 min');
  assert.equal(inHours(6.6), '6 h 36 min');
  assert.equal(inHours(-1), 'now');
});
