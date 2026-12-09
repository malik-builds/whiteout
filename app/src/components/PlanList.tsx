import type {Step} from '../core/household.ts';
import {clockTime, dayLabel} from '../core/format.ts';

type Props = {steps: Step[]; done: string[]; onToggle: (id: string) => void};

const PRIORITY = {1: 'Life safety', 2: 'Protect the house', 3: 'Comfort'} as const;

export function PlanList({steps, done, onToggle}: Props) {
  const left = steps.filter((s) => !done.includes(s.id)).length;
  return (
    <section className="card plan" aria-labelledby="plan-title">
      <header className="card-head row">
        <div>
          <p className="eyebrow">Your plan, in deadline order</p>
          <h2 id="plan-title">{left === 0 ? 'Everything is done.' : `${left} thing${left === 1 ? '' : 's'} to do`}</h2>
        </div>
        <button type="button" className="btn ghost" onClick={() => window.print()}>Print the fridge copy</button>
      </header>
      <ol className="steps">
        {steps.map((s) => {
          const isDone = done.includes(s.id);
          return (
            <li key={s.id} className={`step p${s.priority} ${isDone ? 'is-done' : ''}`}>
              <label className="step-check">
                <input type="checkbox" checked={isDone} onChange={() => onToggle(s.id)} />
                <span className="box" aria-hidden="true" />
                <span className="sr-only">Mark done</span>
              </label>
              <div className="step-body">
                <div className="step-meta">
                  <span className={`chip agent-${s.agent.toLowerCase()}`}>{s.agent}</span>
                  <span className="step-pri">{PRIORITY[s.priority]}</span>
                  {s.by && <span className="step-by mono">by {clockTime(s.by)} · {dayLabel(s.by)}</span>}
                </div>
                <p className="step-text">{s.text}</p>
                <p className="step-why">{s.why}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
