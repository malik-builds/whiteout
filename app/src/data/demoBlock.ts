// Fictional neighbors for the 2022 replay. Packets "arrive" at their sentAt time
// as the replay clock moves, so the block and the responder board change live.
import type {PacketData, PacketFlags, Need} from '../core/packet.ts';

const NO_FLAGS: PacketFlags = {infant: false, older: false, powerMedical: false, fridgeMeds: false, mobility: false, pets: false};

type Seed = Omit<PacketData, 'v' | 'flags' | 'needs'> & {flags?: Partial<PacketFlags>; needs?: Need[]};

function p(s: Seed): PacketData {
  return {v: 1, ...s, flags: {...NO_FLAGS, ...(s.flags ?? {})}, needs: s.needs ?? []};
}

export type Neighbor = {id: string; name: string; who: string; block: string; phoneHint: string};

/** The block captain's check-in list (block HH-12). Names are fictional. */
export const NEIGHBORS: Neighbor[] = [
  {id: 'R0SA', name: 'Rosa', who: '78, lives alone, oxygen concentrator', block: 'HH-12', phoneHint: '(440) 555-0142'},
  {id: 'OKAF', name: 'Mr. Okafor', who: '81, insulin in the fridge', block: 'HH-12', phoneHint: '(440) 555-0187'},
  {id: 'PARK', name: 'The Parks', who: 'Family of 4, a 6-month-old', block: 'HH-12', phoneHint: '(440) 555-0119'},
  {id: 'JIML', name: 'Jim and Lou', who: '70s, Lou uses a wheelchair', block: 'HH-12', phoneHint: '(440) 555-0163'},
  {id: 'DANA', name: 'Dana', who: 'Family of 3, two dogs', block: 'HH-12', phoneHint: '(440) 555-0130'},
];

export const DEMO_PACKETS: PacketData[] = [
  p({id: 'R0SA', block: 'HH-12', name: 'Rosa', age: 78, people: 1, flags: {older: true, powerMedical: true}, heat: 'on', power: 'on', indoorF: 68, status: 'ok', sentAt: '2022-12-22T19:00'}),
  p({id: 'OKAF', block: 'HH-12', name: 'Okafor', age: 81, people: 1, flags: {older: true, fridgeMeds: true}, heat: 'on', power: 'on', indoorF: 67, status: 'ok', sentAt: '2022-12-22T20:30'}),
  p({id: 'DANA', block: 'HH-12', name: 'Dana', people: 3, flags: {pets: true}, heat: 'on', power: 'on', indoorF: 69, status: 'ok', sentAt: '2022-12-22T21:00'}),
  p({id: 'PARK', block: 'HH-12', name: 'Parks', people: 4, flags: {infant: true}, heat: 'on', power: 'on', indoorF: 68, status: 'ok', sentAt: '2022-12-22T21:40'}),
  p({id: 'JIML', block: 'HH-12', name: 'Jim_and_Lou', age: 74, people: 2, flags: {older: true, mobility: true}, heat: 'on', power: 'on', indoorF: 68, status: 'ok', sentAt: '2022-12-22T22:10'}),
  // the storm hits: power fails across the street around 7 AM
  p({id: 'DANA', block: 'HH-12', name: 'Dana', people: 3, flags: {pets: true}, heat: 'low', power: 'off', indoorF: 64, status: 'ok', sentAt: '2022-12-23T08:30', note: 'power out, fireplace going'}),
  p({id: 'R0SA', block: 'HH-12', name: 'Rosa', age: 78, people: 1, flags: {older: true, powerMedical: true}, heat: 'off', power: 'off', indoorF: 61, deviceRunwayH: 3, needs: ['heat', 'check'], status: 'help', sentAt: '2022-12-23T09:10', note: 'concentrator on battery'}),
  p({id: 'PARK', block: 'HH-12', name: 'Parks', people: 4, flags: {infant: true}, heat: 'off', power: 'off', indoorF: 62, needs: ['heat'], status: 'help', sentAt: '2022-12-23T10:05'}),
  p({id: 'JIML', block: 'HH-12', name: 'Jim_and_Lou', age: 74, people: 2, flags: {older: true, mobility: true}, heat: 'off', power: 'off', indoorF: 60, needs: ['shovel', 'check'], status: 'help', sentAt: '2022-12-23T11:20', note: 'drifts block the ramp'}),
  ...otherBlocks(),
];

/** Background households on nearby blocks, for the responder board and silence map. */
function otherBlocks(): PacketData[] {
  const blocks = ['HH-10', 'HH-11', 'HH-14', 'HH-15', 'MH-02', 'MH-03', 'MH-07', 'LH-01', 'LH-04', 'GA-05', 'GA-06'];
  const out: PacketData[] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const quiet = new Set(['MH-07', 'LH-04', 'GA-06']); // blocks nobody has heard from since the evening
  blocks.forEach((block, b) => {
    const count = 3 + Math.floor(rnd() * 4);
    for (let i = 0; i < count; i++) {
      const id = `${(b + 10).toString(36)}${i}${Math.floor(rnd() * 36).toString(36)}X`.toUpperCase().slice(0, 4);
      const older = rnd() < 0.35;
      const lateHour = quiet.has(block) ? 18 + Math.floor(rnd() * 4) : 7 + Math.floor(rnd() * 6);
      const day = quiet.has(block) ? 22 : 23;
      const powerOut = !quiet.has(block) && rnd() < 0.55;
      out.push(p({
        id,
        block,
        name: ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus'][i % 7],
        age: older ? 70 + Math.floor(rnd() * 20) : undefined,
        people: 1 + Math.floor(rnd() * 4),
        flags: {older, powerMedical: older && rnd() < 0.2, fridgeMeds: rnd() < 0.12},
        heat: powerOut ? 'off' : 'on',
        power: powerOut ? 'off' : 'on',
        indoorF: powerOut ? 58 + Math.floor(rnd() * 8) : 66 + Math.floor(rnd() * 4),
        needs: powerOut && rnd() < 0.5 ? ['heat'] : [],
        status: powerOut && rnd() < 0.4 ? 'help' : 'ok',
        sentAt: `2022-12-${day}T${String(lateHour).padStart(2, '0')}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`,
      }));
    }
  });
  return out;
}
