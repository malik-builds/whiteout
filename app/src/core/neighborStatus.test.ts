import {test} from 'node:test';
import assert from 'node:assert/strict';
import {neighborRows, countNeedingYou} from './neighborStatus.ts';
import {NEIGHBORS, DEMO_PACKETS} from '../data/demoBlock.ts';

test('a silent vulnerable neighbor counts as needing you, even if their last check-in said ok', () => {
  const now = '2022-12-23T12:00';
  const packets = DEMO_PACKETS.filter((p) => p.sentAt <= now);
  const rows = neighborRows(NEIGHBORS, packets, {}, now);
  const silentOk = rows.filter((r) => r.alarm && r.latest?.status === 'ok');
  assert.ok(silentOk.length >= 1, 'expected at least one silent neighbor whose last status was ok');
  const askedForHelp = rows.filter((r) => r.latest?.status === 'help' || r.latest?.status === 'emergency').length;
  assert.equal(countNeedingYou(rows), askedForHelp + silentOk.length);
});

test('a fresh check-in clears the silence alarm', () => {
  const now = '2022-12-23T12:00';
  const packets = DEMO_PACKETS.filter((p) => p.sentAt <= now);
  const all = Object.fromEntries(NEIGHBORS.map((n) => [n.id, now]));
  const rows = neighborRows(NEIGHBORS, packets, all, now);
  assert.equal(rows.filter((r) => r.alarm).length, 0);
});
