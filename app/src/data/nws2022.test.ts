import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bulletinAt, replayAlerts, NWS_2022} from './nws2022.ts';

test('bulletins are in time order and every alert window is valid', () => {
  for (let i = 1; i < NWS_2022.length; i++) assert.ok(NWS_2022[i - 1].issued < NWS_2022[i].issued);
  for (const b of NWS_2022) for (const e of b.events) assert.ok(e.from < e.until, `${e.event} ${e.from} ${e.until}`);
});

test('replay start (Thu 6 PM): Winter Storm Warning and the coming Wind Chill Warning', () => {
  const events = replayAlerts('2022-12-22T18:00').map((a) => a.event);
  assert.deepEqual(events, ['Winter Storm Warning (starts later)', 'Wind Chill Warning (starts later)']);
});

test('Friday noon: Blizzard Warning in effect', () => {
  const events = replayAlerts('2022-12-23T12:00').map((a) => a.event);
  assert.ok(events.includes('Blizzard Warning'), events.join());
});

test('before any bulletin and after all expire: nothing', () => {
  assert.equal(bulletinAt('2022-12-20T00:00'), null);
  assert.equal(bulletinAt('2022-12-26T12:00'), null);
});

test('the NWS itself warned of the flash freeze Whiteout detects', () => {
  assert.ok(NWS_2022.some((b) => /flash freeze/i.test(b.details ?? '')));
});
