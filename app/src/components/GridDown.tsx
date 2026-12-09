import {useEffect, useState} from 'react';
import {useStore} from '../state/store.tsx';
import {RUNGS} from './Ladder.tsx';

type BatteryLike = {level: number; charging: boolean; addEventListener: (t: string, f: () => void) => void; removeEventListener: (t: string, f: () => void) => void};

/** Shown when the power or the internet is out: what still works, and how to save battery. */
export function GridDown() {
  const {state} = useStore();
  const battery = useBattery();
  if (state.grid === 'up' && state.online) return null;
  const hoursLeft = battery ? Math.round(battery.level * 14) : null; // dark screen, radios mostly idle
  return (
    <section className="griddown" aria-labelledby="gd-title" role="status">
      <div>
        <p className="eyebrow">Power-out mode</p>
        <h2 id="gd-title">Still working. {state.online ? 'Saving your battery.' : 'No internet needed.'}</h2>
        <p className="gd-sub">Your plan, the furnace-out clock, Ask Whiteout and the safety agent all run on this phone. The screen went black to stretch your battery.</p>
      </div>
      <ul className="gd-rungs">
        {RUNGS.map((r, i) => (
          <li key={r.id} className={i === 0 ? 'is-lost' : 'is-ok'}>
            <span className="mono">{i === 0 ? 'Lost' : 'Works'}</span> {r.label}: {r.detail}
          </li>
        ))}
      </ul>
      <div className="gd-battery">
        <span className="mono gd-pct">{battery ? `${Math.round(battery.level * 100)}%` : '--'}</span>
        <span className="fine">{hoursLeft !== null ? `About ${hoursLeft} h of check-ins left if you keep the screen off between them. Turn on Low Power Mode.` : 'Turn on Low Power Mode and keep the screen off between check-ins.'}</span>
      </div>
    </section>
  );
}

function useBattery(): {level: number} | null {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => {
    const nav = navigator as Navigator & {getBattery?: () => Promise<BatteryLike>};
    if (!nav.getBattery) return;
    let bat: BatteryLike | null = null;
    const update = () => bat && setLevel(bat.level);
    nav.getBattery().then((b) => {
      bat = b;
      update();
      b.addEventListener('levelchange', update);
    }).catch(() => undefined);
    return () => bat?.removeEventListener('levelchange', update);
  }, []);
  return level === null ? null : {level};
}
