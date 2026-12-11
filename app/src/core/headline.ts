// The one-line answer to "what should I do right now?", shared by every screen.
import type {buildPlan} from './household.ts';
import {clockTime, dayLabel, hoursBetween, inHours} from './format.ts';


export type Headline = {title: string; sub: string; countdown: string | null; tone: 'calm' | 'act' | 'danger'};

export function makeHeadline(plan: ReturnType<typeof buildPlan>, nowTime: string, travel: 'ok' | 'caution' | 'avoid'): Headline {
  const freeze = plan.hazards.find((z) => z.kind === 'flash-freeze');
  if (plan.travel) {
    const h = hoursBetween(nowTime, plan.travel.lastSafe);
    const sub = [
      `Roads turn dangerous at ${clockTime(plan.travel.dangerFrom)} on ${dayLabel(plan.travel.dangerFrom)}.`,
      freeze ? `${freeze.title}.` : '',
    ].join(' ');
    return {title: `Be home by ${clockTime(plan.travel.lastSafe)}.`, sub, countdown: h <= 0 ? 'This is the last safe hour. Leave now or stay put.' : `${inHours(h)} left to finish errands`, tone: h <= 2 ? 'danger' : 'act'};
  }
  if (travel === 'avoid') {
    const worst = plan.hazards.find((z) => z.severity === 3);
    return {
      title: 'Stay inside. Stay off the roads.',
      sub: worst ? `${worst.title}. ${worst.detail}` : 'Travel is dangerous right now.',
      countdown: null,
      tone: 'danger',
    };
  }
  if (plan.hazards.length > 0) {
    return {title: 'Get ready.', sub: plan.hazards[0].title + '.', countdown: null, tone: 'act'};
  }
  return {title: 'Calm for now.', sub: 'No dangerous weather in the next few days. Your plan is saved for when it changes.', countdown: null, tone: 'calm'};
}

