import {useRef, useState, type FormEvent} from 'react';
import {useStore} from '../state/store.tsx';
import {ask, type Answer} from '../core/assistant.ts';
import {useBrain, loadBrain, rewrite, MODEL_LABEL, type Rewrite} from '../ai/brain.ts';

const SUGGESTIONS = ['Can I drive to the store?', 'What if the power goes out?', 'Can I run the oven for heat?', 'How long can I be outside?'];

/** Ask Whiteout anything. Answers come from tested tools, reviewed by the Guardian. */
export function AskBox() {
  const {state} = useStore();
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState<(Answer & {q: string}) | null>(null);
  const [worded, setWorded] = useState<Rewrite | null>(null);
  const brain = useBrain();
  const latest = useRef(0);

  const run = (question: string) => {
    if (!question.trim()) return;
    const a = ask(question, state.storm, state.household, state.hourIndex);
    setAnswer({...a, q: question});
    setWorded(null);
    const id = ++latest.current;
    // Only an approved answer may be reworded; blocks and changes stay word for word.
    if (brain.status === 'ready' && a.verdict.verdict === 'approve') {
      rewrite(question, a.text)
        .then((r) => { if (id === latest.current) setWorded(r); })
        .catch(() => { if (id === latest.current) setWorded(null); });
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(q);
  };

  return (
    <section className="card ask" aria-labelledby="ask-title">
      <header className="card-head">
        <p className="eyebrow">Works offline · no data leaves this device</p>
        <h3 id="ask-title">Ask Whiteout</h3>
      </header>
      <form className="ask-form" onSubmit={submit}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Can I drive to my mom's?" aria-label="Your question" />
        <button type="submit" className="btn small">Ask</button>
      </form>
      <div className="ask-sugg">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="pill" onClick={() => { setQ(s); run(s); }}>{s}</button>
        ))}
      </div>
      <BrainRow />
      {answer && (
        <div className={`ask-answer v-${answer.verdict.verdict}`} aria-live="polite">
          {answer.verdict.verdict !== 'approve' && (
            <p className="ask-verdict mono">Safety agent: {answer.verdict.verdict === 'block' ? 'blocked' : 'changed'} this</p>
          )}
          <p className="ask-text">{worded?.used === 'model' ? worded.text : answer.text}</p>
          {worded && <p className={`ask-ai mono ${worded.used === 'model' ? 'is-model' : ''}`}>{worded.used === 'model' ? 'Reworded by the on-device model · every number verified' : worded.reason}</p>}
          {answer.verdict.source && (
            <p className="fine">Source: <a href={answer.verdict.source.url} target="_blank" rel="noopener noreferrer">{answer.verdict.source.org}, {answer.verdict.source.title}</a></p>
          )}
          <ol className="ask-trace">
            {answer.trace.map((t, i) => (
              <li key={i} className={`agent-${t.agent.toLowerCase()}`}>
                <span className="chip">{t.agent}</span>
                <span className="mono ask-tool">{t.tool}</span>
                <span className="ask-note">{t.note}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function BrainRow() {
  const brain = useBrain();
  if (brain.status === 'ready') return <p className="brain mono is-ready">On-device AI ready · runs with no internet</p>;
  if (brain.status === 'loading') {
    return (
      <div className="brain" role="status">
        <div className="brain-bar"><span style={{transform: `scaleX(${brain.progress})`}} /></div>
        <p className="fine mono">Packing the brain: {Math.round(brain.progress * 100)}%</p>
      </div>
    );
  }
  if (brain.status === 'error') return <p className="fine">On-device AI unavailable here ({brain.error}). Answers still work: they come from the tools.</p>;
  if (!brain.supported) return <p className="fine">This browser has no WebGPU, so answers come straight from the tools. They are identical in substance.</p>;
  return (
    <div className="brain">
      <button type="button" className="btn small ghost" onClick={() => loadBrain()}>Pack the on-device AI before the storm</button>
      <span className="fine">{MODEL_LABEL}</span>
    </div>
  );
}
