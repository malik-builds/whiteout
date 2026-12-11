import type {PacketData} from './packet.ts';
import type {Neighbor} from '../data/demoBlock.ts';
import {hoursBetween} from './format.ts';

/** A vulnerable neighbor silent this long counts as needing you. */
export const SILENCE_ALARM_H = 3;

export type NeighborRow = {n: Neighbor; latest: PacketData | null; silenceH: number | null; alarm: boolean};

/** One row per neighbor: their latest packet, hours since we last heard from them, and the silence alarm. */
export function neighborRows(neighbors: readonly Neighbor[], packets: readonly PacketData[], checkins: Readonly<Record<string, string>>, now: string): NeighborRow[] {
  return neighbors.map((n) => {
    const mine = packets.filter((p) => p.id === n.id).sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    const latest = mine[mine.length - 1] ?? null;
    const heard = [latest?.sentAt, checkins[n.id]].filter((x): x is string => Boolean(x) && (x as string) <= now).sort().pop() ?? null;
    const silenceH = heard ? hoursBetween(heard, now) : null;
    const f = latest?.flags;
    const vulnerable = Boolean(f && (f.older || f.infant || f.powerMedical || f.mobility || f.fridgeMeds));
    const alarm = silenceH !== null && silenceH >= SILENCE_ALARM_H && vulnerable;
    return {n, latest, silenceH, alarm};
  });
}

/** Neighbors who asked for help, reported an emergency, or have gone silent while vulnerable. */
export function countNeedingYou(rows: readonly NeighborRow[]): number {
  return rows.filter((r) => r.alarm || r.latest?.status === 'help' || r.latest?.status === 'emergency').length;
}
