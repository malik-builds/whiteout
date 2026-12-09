import {useMemo} from 'react';
import type {Hour} from '../core/weather.ts';
import {furnaceOutForecast, hoursToTemp, type Insulation} from '../core/physics.ts';
import {addHours, clockTime, dayLabel, inHours} from '../core/format.ts';

type Props = {
  hours: Hour[]; // from "now" forward
  insulation: Insulation;
  startIndoorF?: number;
  medicalRunwayH?: number | null;
  vulnerable?: boolean; // older adults or babies at home
};

const W = 560;
const H = 220;
const PAD = {l: 36, r: 12, t: 16, b: 28};
const SPAN_H = 36;

/** If the heat dies right now, when do the pipes and the people get into trouble? */
export function FurnaceClock({hours, insulation, startIndoorF = 68, medicalRunwayH = null, vulnerable = false}: Props) {
  const outdoor = hours.slice(0, SPAN_H).map((h) => h.tempF);
  const r = useMemo(() => furnaceOutForecast(startIndoorF, outdoor, insulation), [startIndoorF, outdoor.join(','), insulation]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = hours[0]?.time ?? '';
  const x = (h: number) => PAD.l + (h / SPAN_H) * (W - PAD.l - PAD.r);
  const y = (f: number) => PAD.t + ((72 - f) / (72 - 0)) * (H - PAD.t - PAD.b);
  const line = r.curve.map((p, i) => `${i ? 'L' : 'M'}${x(p.hour).toFixed(1)},${y(Math.max(0, p.indoorF)).toFixed(1)}`).join('');
  const area = `${line}L${x(r.curve[r.curve.length - 1].hour)},${y(0)}L${x(0)},${y(0)}Z`;

  // Babies and older adults are at risk of hypothermia at much warmer indoor temperatures.
  const peopleF = vulnerable ? 50 : 40;
  const marks = [
    {f: 55, label: 'Pipes at risk', hours: r.hoursTo55, cls: 'fc-warn'},
    {f: peopleF, label: vulnerable ? 'Risky for babies and older adults' : 'Dangerous for people', hours: vulnerable ? hoursToTemp(r.curve, 50) : r.hoursTo40, cls: 'fc-danger'},
  ];
  const span = outdoor.length;

  return (
    <section className="card fc" aria-labelledby="fc-title">
      <header className="card-head">
        <p className="eyebrow">Furnace-out clock</p>
        <h3 id="fc-title">If the heat fails at {clockTime(start)}</h3>
      </header>
      <div className="fc-stats">
        {marks.map((m) => (
          <div key={m.f} className={`fc-stat ${m.cls}`}>
            <span className="fc-big mono">{m.hours === null ? `Not in ${span} h` : inHours(m.hours)}</span>
            <span className="fc-sub">
              {m.label} ({m.f}°F){m.hours !== null && <> · {clockTime(addHours(start, m.hours))}</>}
            </span>
          </div>
        ))}
        {medicalRunwayH !== null && (
          <div className="fc-stat fc-danger">
            <span className="fc-big mono">{inHours(medicalRunwayH)}</span>
            <span className="fc-sub">Medical device battery</span>
          </div>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="fc-svg" role="img" aria-label={`Indoor temperature falls from ${startIndoorF} degrees. ${r.hoursTo55 === null ? 'Stays above 55.' : `Reaches 55 in ${inHours(r.hoursTo55)}.`}`}>
        {[60, 40, 20].map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="tm-grid" />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" className="tm-axis">{t}°</text>
          </g>
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={y(55)} y2={y(55)} className="fc-line-warn" />
        <line x1={PAD.l} x2={W - PAD.r} y1={y(peopleF)} y2={y(peopleF)} className="fc-line-danger" />
        <path d={area} className="fc-area" />
        <path d={line} className="fc-curve" />
        {marks.map((m) => m.hours !== null && m.hours <= span && (
          <circle key={m.f} cx={x(m.hours)} cy={y(m.f)} r={5} className={`fc-dot ${m.cls}`} />
        ))}
        {[0, 12, 24, 36].map((h) => (
          <text key={h} x={x(h)} y={H - 8} className="tm-axis" textAnchor={h === 0 ? 'start' : h === SPAN_H ? 'end' : 'middle'}>
            {h === 0 ? 'now' : `+${h}h`}
          </text>
        ))}
      </svg>
      <p className="fine">
        Newton's law of cooling run against the real hourly outdoor forecast for {dayLabel(start)}, for a house with {insulation} insulation starting at {startIndoorF}°F. An estimate, not a guarantee: plan for sooner.
      </p>
    </section>
  );
}
