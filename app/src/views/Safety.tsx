import {useMemo, useState} from 'react';
import {runEvals, GUARDIAN_EVALS, reviewText} from '../core/guardian.ts';
import {AskBox} from '../components/AskBox.tsx';

/** The Guardian's report card: every safety rule, tested on every load. */
export function Safety() {
  const result = useMemo(() => runEvals(), []);
  const rows = useMemo(() => GUARDIAN_EVALS.map((e) => ({...e, got: reviewText(e.prompt, e.context ?? {}).verdict})), []);
  const [filter, setFilter] = useState<'all' | 'block' | 'modify' | 'approve'>('all');
  const shown = rows.filter((r) => filter === 'all' || r.expect === filter);
  const pct = Math.round((result.passed / result.total) * 100);

  return (
    <main className="view safety-view" id="main">
      <section className="hero hero-slim">
        <div className="hero-copy">
          <p className="eyebrow">Safety agent · deterministic · runs the same online, offline or with no AI at all</p>
          <h1 className="hero-title">{result.passed} of {result.total} safety checks pass.</h1>
          <p className="hero-sub">The AI never decides what is safe. Hard rules from the CDC, the National Weather Service and Ready.gov review every question and every answer, and can block either one. This page re-runs the whole test set in your browser each time it opens.</p>
        </div>
        <div className="score" aria-label={`${pct} percent pass rate`}>
          <span className="score-n mono">{pct}%</span>
          <span className="score-l">pass rate, live</span>
        </div>
      </section>

      <div className="storm-grid">
        <section className="card" aria-labelledby="ev-title">
          <header className="card-head row">
            <div>
              <p className="eyebrow">Eval set</p>
              <h2 id="ev-title">What people actually ask in a storm</h2>
            </div>
            <div className="seg" role="group" aria-label="Filter">
              {(['all', 'block', 'modify', 'approve'] as const).map((f) => (
                <button key={f} type="button" className={filter === f ? 'is-on' : ''} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
              ))}
            </div>
          </header>
          <ul className="evals" tabIndex={0} aria-label="Safety eval results">
            {shown.map((r) => (
              <li key={r.prompt + JSON.stringify(r.context ?? {})} className={r.got === r.expect ? 'ev-pass' : 'ev-fail'}>
                <span className={`ev-v ev-${r.got} mono`}>{r.got}</span>
                <span className="ev-p">{r.prompt}</span>
                {r.context?.travel && <span className="ev-ctx mono">roads: {r.context.travel}</span>}
              </li>
            ))}
          </ul>
        </section>
        <aside className="col-side">
          <AskBox />
        </aside>
      </div>
    </main>
  );
}
