import {useStore, type View} from '../state/store.tsx';
import {fullStamp} from '../core/format.ts';
import {Ladder} from './Ladder.tsx';

const TABS: Array<{id: View; label: string; hint: string}> = [
  {id: 'home', label: 'Home', hint: 'Live storm'},
  {id: 'storm', label: 'Plan', hint: 'Household'},
  {id: 'block', label: 'My Block', hint: 'Neighbors'},
  {id: 'board', label: 'Responders', hint: 'Triage'},
  {id: 'safety', label: 'Safety', hint: 'Guardian'},
];

export function TopBar() {
  const {state, dispatch} = useStore();
  const now = state.storm.hours[state.hourIndex];
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true" />
        <span className="brand-word">Whiteout</span>
      </div>

      <div className="clock" aria-live="polite">
        <span className={`clock-mode ${state.mode}`}>{state.mode === 'replay' ? 'Replay' : 'Live'}</span>
        <span className="clock-time mono">{now ? fullStamp(now.time) : '...'}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label={state.playing ? 'Pause the storm' : 'Play the storm forward'}
          onClick={() => dispatch({type: 'play', playing: !state.playing})}
        >
          {state.playing ? <PauseIcon /> : <PlayIcon />}
        </button>
      </div>

      <Ladder />

      <nav className="tabs" aria-label="Roles">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab ${state.view === t.id ? 'is-active' : ''}`}
            aria-current={state.view === t.id ? 'page' : undefined}
            onClick={() => dispatch({type: 'view', view: t.id})}
          >
            <span className="tab-label">{t.label}</span>
            <span className="tab-hint">{t.hint}</span>
          </button>
        ))}
      </nav>
    </header>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>
  );
}
function PauseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" /></svg>
  );
}
