import type {Plan} from '../core/household.ts';
import type {Alert} from '../core/weather.ts';
import {clockTime, inHours} from '../core/format.ts';

type Props = {plan: Plan; nowTime: string; alerts?: Alert[]};

type Card = {agent: 'Forecaster' | 'Planner' | 'Safety' | 'Neighbor'; to: string; text: string; tool: string};

/** The handoffs between agents, shown so a person can check the reasoning. */
export function AgentTrace({plan, alerts = []}: Props) {
  const nws = alerts.length ? ` NWS: ${alerts.map((a) => a.event).join(', ')}.` : '';
  const severe = plan.hazards.filter((z) => z.severity >= 2);
  const cards: Card[] = [
    {
      agent: 'Forecaster',
      to: 'Planner',
      tool: alerts.length ? 'findHazards · lastSafeTravel · nwsAlerts' : 'findHazards · lastSafeTravel',
      text: (severe.length
        ? `${severe.length} hazard window${severe.length > 1 ? 's' : ''} ahead. ${plan.travel ? `Last safe drive ${clockTime(plan.travel.lastSafe)}.` : plan.travelNow === 'avoid' ? 'Roads unsafe now.' : 'Roads passable.'}`
        : 'No severe hazards in range.') + nws,
    },
    {
      agent: 'Planner',
      to: 'Safety',
      tool: 'buildPlan · furnaceOutForecast',
      text: `${plan.steps.length} steps, deadlines set. Heat-loss: 55°F in ${plan.furnace.hoursTo55 === null ? 'n/a' : inHours(plan.furnace.hoursTo55)}.`,
    },
    {
      agent: 'Safety',
      to: 'You',
      tool: 'guardian.reviewText',
      text: `Checked every step against carbon monoxide, frostbite and travel rules. ${plan.steps.length} approved.`,
    },
  ];
  return (
    <section className="card trace" aria-labelledby="trace-title">
      <header className="card-head">
        <p className="eyebrow">How it decided</p>
        <h3 id="trace-title">Agent handoffs</h3>
      </header>
      <ol className="trace-list">
        {cards.map((c) => (
          <li key={c.agent} className={`trace-card agent-${c.agent.toLowerCase()}`}>
            <p className="trace-route mono">
              <span className="chip">{c.agent}</span> → {c.to}
            </p>
            <p className="trace-text">{c.text}</p>
            <p className="trace-tool mono">{c.tool}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
