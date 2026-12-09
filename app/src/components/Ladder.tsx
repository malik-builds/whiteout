import {useStore} from '../state/store.tsx';

// The degradation ladder: what Whiteout can still do as things fail.
export const RUNGS = [
  {id: 'net', label: 'Online', detail: 'Live NWS alerts and forecast'},
  {id: 'device', label: 'On-device', detail: 'Saved forecast, plan and AI on this phone'},
  {id: 'sms', label: 'SMS', detail: 'Check-ins as plain texts on one bar'},
  {id: 'paper', label: 'Paper', detail: 'Printed plan on the fridge'},
] as const;

export function Ladder() {
  const {state, dispatch} = useStore();
  const level = state.online && state.grid === 'up' ? 0 : 1;
  return (
    <div className="ladder" role="group" aria-label="What still works">
      <ol className="ladder-rungs">
        {RUNGS.map((r, i) => (
          <li key={r.id} className={i < level ? 'rung is-lost' : i === level ? 'rung is-on' : 'rung'} title={r.detail}>
            {r.label}
          </li>
        ))}
      </ol>
      <button
        type="button"
        className={`grid-btn ${state.grid === 'down' ? 'is-down' : ''}`}
        onClick={() => dispatch({type: 'grid', grid: state.grid === 'up' ? 'down' : 'up'})}
        aria-pressed={state.grid === 'down'}
      >
        {state.grid === 'down' ? 'Power is out' : 'Cut the power'}
      </button>
    </div>
  );
}
