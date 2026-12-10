// Turns a household profile plus a storm into a timed action list:
// each step has a "do it by" time worked backward from the hazard it protects against.
import type {Storm} from './weather.ts';
import {findHazards, lastSafeTravel, hourRisk, type Hazard} from './hazards.ts';
import {heatLoss, type Insulation} from './physics.ts';
import {clockTime, dayLabel} from './format.ts';

export type Household = {
  people: number;
  infants: boolean;
  olderAdults: boolean; // 65+
  powerMedical: boolean; // oxygen concentrator, CPAP, powered wheelchair, etc.
  fridgeMeds: boolean; // insulin and other refrigerated medicine
  heat: 'gas-forced-air' | 'electric' | 'boiler' | 'wood' | 'heat-pump';
  insulation: Insulation;
  generator: boolean;
  car: boolean;
  pets: boolean;
  exteriorWallPipes: boolean;
};

export const DEFAULT_HOUSEHOLD: Household = {
  people: 3,
  infants: false,
  olderAdults: true,
  powerMedical: false,
  fridgeMeds: false,
  heat: 'gas-forced-air',
  insulation: 'average',
  generator: false,
  car: true,
  pets: false,
  exteriorWallPipes: true,
};

const HEAT_TYPES: readonly Household['heat'][] = ['gas-forced-air', 'electric', 'boiler', 'wood', 'heat-pump'];
const INSULATION_TYPES: readonly Household['insulation'][] = ['drafty', 'average', 'tight'];

/** Rebuild a household from untrusted saved data, field by field; anything odd falls back to the default. */
export function sanitizeHousehold(raw: unknown): Household {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bool = (k: keyof Household) => (typeof r[k] === 'boolean' ? (r[k] as boolean) : (DEFAULT_HOUSEHOLD[k] as boolean));
  const people = typeof r.people === 'number' && Number.isInteger(r.people) && r.people >= 1 && r.people <= 20 ? r.people : DEFAULT_HOUSEHOLD.people;
  return {
    people,
    infants: bool('infants'),
    olderAdults: bool('olderAdults'),
    powerMedical: bool('powerMedical'),
    fridgeMeds: bool('fridgeMeds'),
    heat: HEAT_TYPES.includes(r.heat as Household['heat']) ? (r.heat as Household['heat']) : DEFAULT_HOUSEHOLD.heat,
    insulation: INSULATION_TYPES.includes(r.insulation as Household['insulation']) ? (r.insulation as Household['insulation']) : DEFAULT_HOUSEHOLD.insulation,
    generator: bool('generator'),
    car: bool('car'),
    pets: bool('pets'),
    exteriorWallPipes: bool('exteriorWallPipes'),
  };
}

export type Step = {
  id: string;
  by: string | null; // ISO hour to finish by; null = any time
  why: string; // the hazard or fact this protects against
  text: string;
  priority: 1 | 2 | 3; // 1 = life safety
  agent: 'Forecaster' | 'Planner' | 'Safety' | 'Neighbor';
};

export type Plan = {
  hazards: Hazard[];
  travel: {lastSafe: string; dangerFrom: string} | null;
  travelNow: 'ok' | 'caution' | 'avoid';
  furnace: {hoursTo55: number | null; peopleF: number; hoursToPeople: number | null; startTime: string; spanH: number};
  steps: Step[];
};

/** Hour index where the storm's first severe hazard begins (or 0). */
export function stormStart(hazards: Hazard[], storm: Storm): number {
  const first = hazards.find((h) => h.severity >= 2);
  if (!first) return 0;
  const i = storm.hours.findIndex((h) => h.time === first.start);
  return Math.max(0, i);
}

export function buildPlan(storm: Storm, home: Household, fromIndex = 0): Plan {
  const hours = storm.hours.slice(fromIndex);
  const hazards = findHazards(hours);
  const travel = lastSafeTravel(hours, 0);
  const outageAt = Math.min(stormStart(hazards, {...storm, hours}), Math.max(0, hours.length - 1));
  const outdoor = hours.slice(outageAt).map((h) => h.tempF);
  const cooling = heatLoss(68, outdoor, home.insulation, home.olderAdults || home.infants);
  const startTime = hours[outageAt]?.time ?? hours[0]?.time ?? '';
  const steps: Step[] = [];
  const before = travel?.lastSafe ?? null;
  const gasHeatNeedsPower = home.heat === 'gas-forced-air' || home.heat === 'heat-pump' || home.heat === 'electric' || home.heat === 'boiler';

  if (travel && home.car) {
    steps.push({id: 'errands', by: before, agent: 'Forecaster', priority: 1, why: `Roads turn dangerous at ${clockTime(travel.dangerFrom)} on ${dayLabel(travel.dangerFrom)}`, text: 'Finish every errand and get home: fuel, food, medicine. After this hour, stay off the roads.'});
    steps.push({id: 'car-kit', by: before, agent: 'Planner', priority: 2, why: 'Stranded drivers die from cold and blocked exhaust', text: 'Fill the gas tank. Put a blanket, water, a phone charger and a shovel in the car.'});
  }
  if (home.powerMedical) {
    steps.push({id: 'med-power', by: before, agent: 'Safety', priority: 1, why: 'Powered medical equipment stops when the power does', text: 'Charge every backup battery for medical equipment. Tell your power company you have life-support equipment, and plan where you would go if power is out longer than the batteries last.'});
  }
  if (home.fridgeMeds) {
    steps.push({id: 'fridge-meds', by: before, agent: 'Safety', priority: 1, why: 'Insulin and some medicines spoil without cold storage', text: 'Put a cooler and ice packs next to the fridge for refrigerated medicine. Keep the fridge closed during an outage.'});
  }
  if (gasHeatNeedsPower) {
    steps.push({id: 'heat-backup', by: before, agent: 'Planner', priority: 1, why: furnaceWhy(home, cooling.hoursTo55, cooling.peopleF, cooling.hoursToPeople), text: 'Pick one small room to keep warm: close its doors, hang blankets over windows, gather everyone there if the heat goes out.'});
  }
  if (home.exteriorWallPipes) {
    steps.push({id: 'pipes', by: before, agent: 'Planner', priority: 2, why: 'Pipes in outside walls freeze first', text: 'Open the cabinet doors under sinks on outside walls and let the faucets drip.'});
  }
  steps.push({id: 'co', by: null, agent: 'Safety', priority: 1, why: 'Carbon monoxide is the top killer during winter outages', text: home.generator ? 'Run the generator only outside, at least 20 feet from the house, never in the garage. Test the carbon monoxide alarm now.' : 'Never heat the house with the oven, a grill or a car in the garage. Test the carbon monoxide alarm now.'});
  if (home.infants || home.olderAdults) {
    steps.push({id: 'vulnerable', by: before, agent: 'Safety', priority: 1, why: 'Babies and older adults lose body heat fastest', text: `Keep ${home.infants ? 'the baby' : 'older family members'} in the warm room in layers and a hat. Know the warning signs of hypothermia: shivering stops, confusion, slurred speech.`});
  }
  if (home.pets) steps.push({id: 'pets', by: before, agent: 'Planner', priority: 3, why: 'Wind chill hurts animals too', text: 'Bring pets inside and keep walks short.'});
  steps.push({id: 'neighbors', by: before, agent: 'Neighbor', priority: 2, why: 'Most winter rescues start with a neighbor noticing', text: 'Text the neighbors on your check-in list before the storm hits, and agree on a time to check again.'});
  steps.push({id: 'phones', by: before, agent: 'Planner', priority: 2, why: 'Phones are your only link if power and internet go', text: 'Charge every phone and power bank. Save this plan for offline use.'});

  steps.sort((a, b) => a.priority - b.priority || (a.by ?? '9').localeCompare(b.by ?? '9'));
  return {hazards, travel, travelNow: hours[0] ? hourRisk(hours[0]).travel : 'ok', furnace: {hoursTo55: cooling.hoursTo55, peopleF: cooling.peopleF, hoursToPeople: cooling.hoursToPeople, startTime, spanH: outdoor.length}, steps};
}

function furnaceWhy(home: Household, to55: number | null, peopleF: number, toPeople: number | null): string {
  const base = home.heat === 'gas-forced-air' ? 'A gas furnace still needs electricity to run its blower' : 'Your heat runs on electricity';
  if (to55 === null) return base;
  return `${base}. If power fails when the storm hits, your home drops to 55°F in about ${Math.round(to55)} h${toPeople !== null ? ` and ${peopleF}°F in about ${Math.round(toPeople)} h` : ''}.`;
}
