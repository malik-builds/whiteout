// "Ask Whiteout": a small multi-agent pipeline with a visible trace.
// Dispatcher routes the question, Forecaster and Planner answer from tested tools,
// and the Guardian reviews both the question and the answer. No model is needed;
// an on-device language model (when loaded) may only reword the approved answer.
import type {Storm} from './weather.ts';
import type {Household} from './household.ts';
import {buildPlan} from './household.ts';
import {hourRisk} from './hazards.ts';
import {windChillF, frostbiteRisk, heatLoss} from './physics.ts';
import {reviewText, type Verdict} from './guardian.ts';
import {clockTime, dayLabel, inHours, addHours} from './format.ts';

export type Intent = 'travel' | 'heat' | 'pipes' | 'outside' | 'neighbors' | 'when' | 'general';
export type AgentName = 'Dispatcher' | 'Forecaster' | 'Planner' | 'Safety' | 'Neighbor';
export type TraceStep = {agent: AgentName; tool: string; note: string};
export type Answer = {intent: Intent; text: string; verdict: Verdict; trace: TraceStep[]};

const ROUTES: Array<[Intent, RegExp]> = [
  ['travel', /\b(drive|driving|car|road|roads|store|errand|go out to|commute|travel|trip|leave)\b/i],
  ['pipes', /\b(pipe|pipes|faucet|water line|plumb)/i],
  ['neighbors', /\b(neighbor|grandma|grandpa|mom|dad|check on|elderly|alone)\b/i],
  ['heat', /\b(heat|warm|cold inside|furnace|power|outage|electric|freez(e|ing) inside|house)\b/i],
  ['outside', /\b(outside|walk|shovel|dog|frostbite|skin|run)\b/i],
  ['when', /\b(when|how long|what time|start|end|worst)\b/i],
];

export function classify(question: string): Intent {
  return ROUTES.find(([, re]) => re.test(question))?.[0] ?? 'general';
}

export const INTENTS: readonly Intent[] = ['travel', 'heat', 'pipes', 'outside', 'neighbors', 'when', 'general'];

/** `routed` lets the on-device model supply the intent when the keyword router has no match. */
export function ask(question: string, storm: Storm, home: Household, index: number, routed?: Intent): Answer {
  const trace: TraceStep[] = [];
  const now = storm.hours[index];
  const risk = hourRisk(now);
  const wc = windChillF(now.tempF, now.windMph);
  const intent = routed ?? classify(question);
  trace.push({agent: 'Dispatcher', tool: routed ? 'on-device model' : 'classify', note: `Intent: ${intent}.`});

  // The Guardian reads the question first: a dangerous plan is stopped before anything else.
  const pre = reviewText(question, {travel: risk.travel, windChillF: wc, generator: home.generator});
  if (pre.verdict !== 'approve') {
    trace.push({agent: 'Safety', tool: `guardian.${pre.rule ?? 'review'}`, note: `${pre.verdict.toUpperCase()}: ${pre.message}`});
    const text = [pre.message, pre.saferAlternative].filter(Boolean).join(' ');
    return {intent, text, verdict: pre, trace};
  }

  const plan = buildPlan(storm, home, index);
  trace.push({agent: 'Forecaster', tool: 'findHazards · hourRisk', note: `Travel ${risk.travel}, wind chill ${Math.round(wc)}°F, ${plan.hazards.length} hazard windows ahead.`});
  const text = compose(intent, {storm, home, index, plan, risk, wc});
  trace.push({agent: intent === 'neighbors' ? 'Neighbor' : 'Planner', tool: toolFor(intent), note: 'Answer built from tool results.'});

  const post = reviewText(text, {travel: risk.travel, windChillF: wc, generator: home.generator});
  trace.push({agent: 'Safety', tool: 'guardian.reviewText', note: post.verdict === 'approve' ? 'Approved.' : `${post.verdict.toUpperCase()}: ${post.message}`});
  const extra = post.saferAlternative ?? post.message;
  const repeats = extra.toLowerCase().slice(0, 24).split(',')[0];
  const final = post.verdict === 'block' ? post.message : post.verdict === 'modify' && !text.toLowerCase().includes(repeats) ? `${text} ${extra}` : text;
  return {intent, text: final, verdict: post, trace};
}

type Ctx = {storm: Storm; home: Household; index: number; plan: ReturnType<typeof buildPlan>; risk: ReturnType<typeof hourRisk>; wc: number};

function compose(intent: Intent, c: Ctx): string {
  const {plan, risk, storm, index} = c;
  switch (intent) {
    case 'travel':
      if (plan.travel) return `Go now if you must. Roads stay passable until about ${clockTime(plan.travel.lastSafe)} on ${dayLabel(plan.travel.lastSafe)}; after ${clockTime(plan.travel.dangerFrom)} expect whiteout and ice. Fill the tank and pack a blanket, water and a charger.`;
      if (risk.travel === 'avoid') return `Do not drive now. ${nextSafeWindow(storm, index)}`;
      return 'Roads look manageable for now. Check again before you leave; conditions can change within an hour.';
    case 'heat': {
      // Same model and thresholds as the furnace-out clock, starting from this hour.
      const f = heatLoss(68, storm.hours.slice(index, index + 36).map((h) => h.tempF), c.home.insulation, c.home.olderAdults || c.home.infants);
      const who = f.peopleF === 50 ? ' (risky for babies and older adults)' : '';
      if (f.hoursTo55 === null) return 'Your home should stay above 55°F for as far as the forecast reaches, but plan as if it might not: keep doors closed and stay in one room to hold warmth.';
      return `If the heat fails now, your home falls to 55°F in about ${inHours(f.hoursTo55)}${f.hoursToPeople !== null ? ` and ${f.peopleF}°F${who} in about ${inHours(f.hoursToPeople)}` : ''}. Pick one small room, close it off, cover the windows and gather everyone there. Never use the oven, a grill or a generator indoors.`;
    }
    case 'pipes':
      return 'Open the cabinet doors under sinks on outside walls and let those faucets drip. If the power goes out for long, shut the main water valve and drain the lines before the house drops below 40°F.';
    case 'outside': {
      const fb = frostbiteRisk(c.wc);
      if (fb.minutes !== null && fb.minutes <= 10) return `Wind chill is ${Math.round(c.wc)}°F: ${fb.label.toLowerCase()}. Stay inside. Go out only for an emergency, fully covered, and come straight back.`;
      if (fb.minutes !== null) return `Wind chill is ${Math.round(c.wc)}°F: ${fb.label.toLowerCase()}. Keep trips outside under 15 minutes, cover every inch of skin, and shovel in short breaks.`;
      return `Wind chill is ${Math.round(c.wc)}°F. Dress in layers and keep trips short.`;
    }
    case 'neighbors':
      return 'Text them now and agree on a time to check again. If someone older, sick, or caring for a baby goes quiet for 3 hours, go knock or call for a welfare check. Whiteout puts them at the top of your list automatically.';
    case 'when': {
      const worst = plan.hazards.find((z) => z.severity === 3) ?? plan.hazards[0];
      return worst ? `${worst.title}. It starts ${clockTime(worst.start)} ${dayLabel(worst.start)} and lasts until about ${clockTime(worst.end)} ${dayLabel(worst.end)}.` : 'Nothing dangerous is in the forecast window.';
    }
    default:
      return plan.steps.length ? `The most important thing right now: ${plan.steps[0].text}` : 'You are set. Keep your phone charged and check back.';
  }
}

function nextSafeWindow(storm: Storm, index: number): string {
  for (let i = index + 1; i < storm.hours.length; i++) {
    if (hourRisk(storm.hours[i]).travel !== 'avoid') return `The next window where roads improve is around ${clockTime(storm.hours[i].time)} ${dayLabel(storm.hours[i].time)}.`;
  }
  return `Conditions stay dangerous past ${clockTime(addHours(storm.hours[storm.hours.length - 1].time, 0))}. Stay put.`;
}

function toolFor(intent: Intent): string {
  return {travel: 'lastSafeTravel', heat: 'furnaceOutForecast', pipes: 'buildPlan', outside: 'frostbiteRisk', neighbors: 'checkInRound', when: 'findHazards', general: 'buildPlan'}[intent];
}
