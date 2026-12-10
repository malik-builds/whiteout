import {useEffect, useRef, useState} from 'react';
import {engineCycle, strandedMessage} from '../core/stranded.ts';
import {windChillF, frostbiteRisk} from '../core/physics.ts';

type Props = {tempF: number; windMph: number; people: number; onClose: () => void};

const STEPS = [
  {title: 'Stay with your car.', body: 'It is shelter, and rescuers find cars before they find people. In Ohio’s 1978 blizzard, 22 of the 51 people who died were walking after leaving stranded cars or cold homes.'},
  {title: 'Clear the tailpipe before you run the engine.', body: 'Snow around the exhaust pushes carbon monoxide into the car. Crack a downwind window a little while the engine runs.'},
  {title: 'Run the engine 10 minutes each hour.', body: 'Enough for heat, and it saves fuel. Use the timer below.'},
  {title: 'Make the car easy to see.', body: 'Tie something bright to the antenna or door. At night, turn the inside light on only while the engine runs.'},
  {title: 'Keep moving and keep covered.', body: 'Move your arms and legs, huddle together, and use floor mats or newspaper for extra layers.'},
];

/** Stuck-in-the-car mode: life-safety steps, an engine timer, and a one-tap help text. */
export function StuckInCar({tempF, windMph, people, onClose}: Props) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pos, setPos] = useState<{lat: number; lon: number} | null>(null);
  const [locating, setLocating] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (startedAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  const cycle = startedAt === null ? null : engineCycle((now - startedAt) / 60000);
  const wc = windChillF(tempF, windMph);
  const fb = frostbiteRisk(wc);
  const message = strandedMessage(pos, people);
  const sms = `sms:${/iPhone|iPad|Macintosh/i.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(message)}`;

  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({lat: p.coords.latitude, lon: p.coords.longitude}); setLocating(false); },
      () => setLocating(false),
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 60000},
    );
  };

  return (
    <div className="stuck" role="dialog" aria-modal="true" aria-labelledby="stuck-title">
      <div className="stuck-box">
        <header className="stuck-head">
          <div>
            <p className="eyebrow">Stuck in your car</p>
            <h2 id="stuck-title">Stay put. Stay warm. Get found.</h2>
          </div>
          <button ref={closeRef} type="button" className="btn ghost small" onClick={onClose}>Close</button>
        </header>

        <p className="stuck-911">If anyone is hurt or you are in danger, call <a href="tel:911">911</a>. In many areas you can also text 911.</p>

        <ol className="stuck-steps">
          {STEPS.map((s) => (
            <li key={s.title}><strong>{s.title}</strong> {s.body}</li>
          ))}
        </ol>

        <div className="stuck-grid">
          <section className={`stuck-timer ${cycle?.phase ?? ''}`} aria-live="polite">
            <p className="eyebrow">Engine timer</p>
            {cycle ? (
              <>
                <p className="stuck-phase">{cycle.phase === 'run' ? 'Engine ON' : 'Engine OFF'}</p>
                <p className="stuck-left mono">{cycle.minutesLeft} min</p>
                <p className="fine">{cycle.phase === 'run' ? 'Then turn it off. Tailpipe clear? Window cracked?' : 'until the next 10 minutes of heat'} · hour {cycle.cycle}</p>
                <button type="button" className="btn small ghost" onClick={() => setStartedAt(null)}>Stop timer</button>
              </>
            ) : (
              <button type="button" className="btn" onClick={() => { setStartedAt(Date.now()); setNow(Date.now()); }}>Start: tailpipe is clear</button>
            )}
          </section>

          <section className="stuck-help">
            <p className="eyebrow">Tell someone where you are</p>
            <p className="stuck-msg mono">{message}</p>
            <div className="nb-actions">
              <button type="button" className="btn small ghost" onClick={locate} disabled={locating}>{locating ? 'Finding you...' : pos ? 'Update my location' : 'Add my location'}</button>
              <a className="btn small" href={sms}>Text this</a>
            </div>
          </section>
        </div>

        <p className="fine">Outside right now: wind chill {Math.round(wc)}°F. {fb.minutes !== null ? `${fb.label} on bare skin. Only step out to clear the tailpipe, fully covered.` : 'Cover up before clearing the tailpipe.'} Guidance from Ready.gov and the National Weather Service.</p>
      </div>
    </div>
  );
}
