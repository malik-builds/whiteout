import {useRef, useState, type FormEvent} from 'react';
import {useStore} from '../../state/store.tsx';
import {ask, type Answer} from '../../core/assistant.ts';
import {canListen, listenOnce, speak, stopSpeaking} from './voice.ts';

const SUGGESTIONS = ['Can I drive to the store?', 'Can I run the oven for heat?', 'What if the power goes out?'];

/** The big bar at the bottom: type, tap the mic, or press Talk to have a spoken back-and-forth. */
export function TalkBar() {
  const {state} = useStore();
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState<(Answer & {q: string}) | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const talkMode = useRef(false);

  const run = (question: string, aloud: boolean) => {
    if (!question.trim()) return;
    const a = ask(question, state.storm, state.household, state.hourIndex);
    setAnswer({...a, q: question});
    setQ('');
    if (aloud) speak(a.text);
  };

  const listen = async (aloud: boolean) => {
    setError(null);
    stopSpeaking();
    setListening(true);
    talkMode.current = aloud;
    try {
      const said = await listenOnce();
      if (said) run(said, aloud);
      else setError('I did not catch that. Try again, or type it.');
    } catch {
      setError('Voice input needs Chrome or Safari with the microphone allowed. You can always type.');
    } finally {
      setListening(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(q, false);
  };

  return (
    <div className="talk">
      {answer && (
        <div className={`talk-answer v-${answer.verdict.verdict}`} aria-live="polite">
          <button type="button" className="talk-close" aria-label="Close answer" onClick={() => { setAnswer(null); stopSpeaking(); }}>×</button>
          <p className="talk-q">“{answer.q}”</p>
          {answer.verdict.verdict !== 'approve' && <p className="talk-verdict mono">Safety agent {answer.verdict.verdict === 'block' ? 'blocked this' : 'changed this'}</p>}
          <p className="talk-a">{answer.text}</p>
          <p className="talk-trace mono">{answer.trace.map((t) => t.agent).join(' → ')}</p>
        </div>
      )}
      {!answer && (
        <div className="talk-sugg">
          {SUGGESTIONS.map((s) => <button key={s} type="button" className="talk-pill" onClick={() => run(s, false)}>{s}</button>)}
        </div>
      )}
      {error && <p className="talk-error" role="status">{error}</p>}
      <form className="talk-bar" onSubmit={submit}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={listening ? 'Listening…' : 'Ask Whiteout anything about this storm'} aria-label="Ask Whiteout" />
        {canListen() && (
          <button type="button" className={`talk-mic ${listening && !talkMode.current ? 'is-on' : ''}`} aria-label="Speak your question" onClick={() => listen(false)}>
            <MicIcon />
          </button>
        )}
        <button type="submit" className="talk-send" aria-label="Ask" disabled={!q.trim()}>↑</button>
        {canListen() && (
          <button type="button" className={`talk-talk ${listening && talkMode.current ? 'is-on' : ''}`} onClick={() => listen(true)}>
            <span className="talk-dot" aria-hidden="true" />Talk
          </button>
        )}
      </form>
    </div>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" fill="currentColor" />
    </svg>
  );
}
