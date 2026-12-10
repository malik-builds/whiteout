import {useMemo, useRef, type PointerEvent} from 'react';
import type {Hour} from '../core/weather.ts';
import type {Hazard} from '../core/hazards.ts';
import {windChillF} from '../core/physics.ts';
import {dayLabel, shortHour} from '../core/format.ts';

type Props = {
  hours: Hour[];
  hazards: Hazard[];
  index: number;
  onSeek: (i: number) => void;
};

const W = 1200;
const H = 300;
const PAD = {l: 44, r: 16, t: 34, b: 58};
const T_MIN = -40;
const T_MAX = 50;
const GUST_MAX = 70;

const HAZARD_COLOR: Record<Hazard['kind'], string> = {
  'flash-freeze': 'var(--hazard)',
  whiteout: 'var(--ink)',
  frostbite: 'var(--cold)',
  'damaging-wind': 'var(--warn)',
  'heavy-snow': 'var(--agent-planner)',
};

const HAZARD_LABEL: Record<Hazard['kind'], string> = {
  'flash-freeze': 'Flash freeze',
  whiteout: 'Whiteout',
  frostbite: 'Frostbite',
  'damaging-wind': 'Damaging wind',
  'heavy-snow': 'Heavy snow',
};

/** The storm's full timeline: scrub it to move Whiteout's clock. */
export function TimeMachine({hours, hazards, index, onSeek}: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const n = hours.length;
  const x = (i: number) => PAD.l + (i / Math.max(1, n - 1)) * (W - PAD.l - PAD.r);
  const plotH = H - PAD.t - PAD.b;
  const y = (f: number) => PAD.t + ((T_MAX - f) / (T_MAX - T_MIN)) * plotH;
  const gustY = (g: number) => H - PAD.b - (g / GUST_MAX) * (plotH * 0.42);

  const paths = useMemo(() => {
    const line = (get: (h: Hour) => number) => hours.map((h, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(get(h)).toFixed(1)}`).join('');
    return {
      temp: line((h) => h.tempF),
      chill: line((h) => windChillF(h.tempF, h.windMph)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hours]);

  const lanes = useMemo(() => {
    const kinds = Array.from(new Set(hazards.map((z) => z.kind)));
    return {kinds, laneOf: (k: Hazard['kind']) => kinds.indexOf(k)};
  }, [hazards]);

  const seekFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const svg = ref.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1));
    onSeek(Math.max(0, Math.min(n - 1, i)));
  };

  const now = hours[index];
  const dayStarts = hours.map((h, i) => ({h, i})).filter(({h}) => h.time.endsWith('T00:00'));
  const freezeY = y(32);

  return (
    <figure className="tm">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="tm-svg"
        role="slider"
        aria-label="Storm timeline. Use arrow keys to move the clock one hour."
        aria-valuemin={0}
        aria-valuemax={n - 1}
        aria-valuenow={index}
        aria-valuetext={now ? `${dayLabel(now.time)} ${shortHour(now.time)}, ${Math.round(now.tempF)} degrees` : ''}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          seekFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) seekFromPointer(e);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onSeek(Math.min(n - 1, index + 1));
          if (e.key === 'ArrowLeft') onSeek(Math.max(0, index - 1));
          if (e.key === 'PageUp') onSeek(Math.max(0, index - 6));
          if (e.key === 'PageDown') onSeek(Math.min(n - 1, index + 6));
          if (e.key === 'Home') onSeek(0);
          if (e.key === 'End') onSeek(n - 1);
          if (['PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) e.preventDefault();
        }}
      >
        {/* past is dimmed: the future is what you plan for */}
        <rect x={PAD.l} y={PAD.t - 22} width={Math.max(0, x(index) - PAD.l)} height={H - PAD.b - PAD.t + 22} className="tm-past" />

        {dayStarts.map(({h, i}) => (
          <g key={h.time}>
            <line x1={x(i)} x2={x(i)} y1={PAD.t - 22} y2={H - PAD.b + 6} className="tm-day" />
            <text x={x(i) + 6} y={H - PAD.b + 38} className="tm-daylabel">{dayLabel(h.time)}</text>
          </g>
        ))}

        {[40, 20, 0, -20].map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="tm-grid" />
            <text x={PAD.l - 8} y={y(t) + 4} className="tm-axis" textAnchor="end">{t}°</text>
          </g>
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={freezeY} y2={freezeY} className="tm-freeze" />
        <text x={W - PAD.r} y={freezeY - 5} className="tm-axis" textAnchor="end">32° freezing</text>

        {hours.map((h, i) => (
          <rect key={h.time} x={x(i) - 2.5} y={gustY(h.gustMph)} width={5} height={H - PAD.b - gustY(h.gustMph)} className={h.gustMph >= 35 ? 'tm-gust tm-gust-hi' : 'tm-gust'} />
        ))}

        <path d={paths.chill} className="tm-chill" />
        <path d={paths.temp} className="tm-temp" />

        {hazards.map((z) => {
          const a = hours.findIndex((h) => h.time === z.start);
          const b = hours.findIndex((h) => h.time === z.end);
          if (a < 0 || b < 0) return null;
          const lane = lanes.laneOf(z.kind);
          return (
            <g key={`${z.kind}-${z.start}`}>
              <rect x={x(a)} y={4 + lane * 9} width={Math.max(4, x(b) - x(a))} height={6} rx={3} fill={HAZARD_COLOR[z.kind]} />
            </g>
          );
        })}

        <g transform={`translate(${x(index)},0)`} className="tm-now">
          <line y1={PAD.t - 22} y2={H - PAD.b + 6} />
          {now && <circle cy={y(now.tempF)} r={6} />}
        </g>

        <text x={PAD.l} y={H - 8} className="tm-axis">{shortHour(hours[0]?.time ?? '')}</text>
      </svg>
      <figcaption className="tm-legend">
        <span><i className="lg lg-temp" />Temperature</span>
        <span><i className="lg lg-chill" />Wind chill</span>
        <span><i className="lg lg-gust" />Gusts</span>
        {lanes.kinds.map((k) => (
          <span key={k}><i className="lg lg-band" style={{background: HAZARD_COLOR[k]}} />{HAZARD_LABEL[k]}</span>
        ))}
      </figcaption>
    </figure>
  );
}
