import type {Alert} from '../core/weather.ts';
import {clockTime, dayLabel} from '../core/format.ts';

type Props = {alerts: Alert[]; replay: boolean};

/** National Weather Service alerts: live for your location, or the real 2022 bulletins in the replay. */
export function AlertBanner({alerts, replay}: Props) {
  if (alerts.length === 0) return null;
  const first = alerts[0];
  const sameBulletin = alerts.every((a) => a.headline === first.headline);
  return (
    <section className="alerts" aria-label="National Weather Service alerts">
      <details className="alert">
        <summary>
          <span className="mono alert-tag">NWS</span>
          {alerts.map((a) => <strong key={a.id} className="alert-event">{a.event}</strong>)}
          <span className="alert-head">
            {replay && first.issued ? `Issued ${dayLabel(first.issued)} ${clockTime(first.issued)} by NWS Cleveland, the real bulletin from 2022` : first.headline}
          </span>
        </summary>
        {(sameBulletin ? [first] : alerts).map((a) => (
          <div key={a.id} className="alert-body">
            {replay && <p className="alert-headline">{a.headline}</p>}
            <p>{a.description}</p>
            {a.instruction && <p className="alert-do">{a.instruction}</p>}
            {a.url && <p className="fine"><a href={a.url} target="_blank" rel="noopener noreferrer">Read the original bulletin</a></p>}
          </div>
        ))}
      </details>
    </section>
  );
}
