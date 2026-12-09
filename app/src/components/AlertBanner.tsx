import type {Alert} from '../core/weather.ts';

/** Active National Weather Service alerts for the live location. */
export function AlertBanner({alerts}: {alerts: Alert[]}) {
  if (alerts.length === 0) return null;
  return (
    <section className="alerts" aria-label="National Weather Service alerts">
      {alerts.slice(0, 3).map((a) => (
        <details key={a.id} className="alert">
          <summary>
            <span className="mono alert-tag">NWS</span>
            <strong>{a.event}</strong>
            <span className="alert-head">{a.headline}</span>
          </summary>
          <p>{a.description}</p>
          {a.instruction && <p className="alert-do">{a.instruction}</p>}
        </details>
      ))}
    </section>
  );
}
