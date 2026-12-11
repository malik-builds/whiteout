import {useEffect, useMemo, useRef, useState} from 'react';
import {useStore, usePackets} from '../state/store.tsx';
import {StormScene} from '../scene/StormScene.tsx';
import {sceneFor} from '../core/sceneParams.ts';
import {buildPlan} from '../core/household.ts';
import {hourRisk} from '../core/hazards.ts';
import {heatLoss, windChillF} from '../core/physics.ts';
import {makeHeadline} from '../core/headline.ts';
import {clockTime, dayLabel, deg, inHours} from '../core/format.ts';
import {replayAlerts} from '../data/nws2022.ts';
import {NEIGHBORS} from '../data/demoBlock.ts';
import {TalkBar} from '../components/home/TalkBar.tsx';
import {StuckInCar} from '../components/StuckInCar.tsx';

type SpotId = 'inside' | 'chimney' | 'pipes' | 'car' | 'door' | 'upstairs';

// Where each tappable spot sits in the photo (fractions of the 2560x1920 image).
const SPOTS: Array<{id: SpotId; label: string; x: number; y: number}> = [
  {id: 'inside', label: 'Living room', x: 0.765, y: 0.55},
  {id: 'upstairs', label: 'Who is home', x: 0.535, y: 0.3},
  {id: 'chimney', label: 'Power and heat', x: 0.305, y: 0.672},
  {id: 'pipes', label: 'Pipes', x: 0.162, y: 0.735},
  {id: 'car', label: 'Car', x: 0.05, y: 0.665},
  {id: 'door', label: 'Neighbors', x: 0.47, y: 0.69},
];
const PHOTO_ASPECT = 2560 / 1920;
const ANCHOR_X = 0.56; // must match coverUv() in the shader

/** Photo coordinates to screen coordinates, using the same "cover" fit as the shader. */
function toScreen(px: number, py: number, w: number, h: number): {x: number; y: number; visible: boolean} {
  const rc = w / h;
  const s = rc > PHOTO_ASPECT ? {x: 1, y: PHOTO_ASPECT / rc} : {x: rc / PHOTO_ASPECT, y: 1};
  const cx = 0.5 + (ANCHOR_X - 0.5) * (1 - s.x);
  const cy = 0.5;
  const ux = (px - cx) / s.x + 0.5;
  const uy = (py - cy) / s.y + 0.5;
  return {x: ux * w, y: uy * h, visible: ux > 0.04 && ux < 0.96 && uy > 0.06 && uy < 0.94};
}

export function Home() {
  const {state, dispatch} = useStore();
  const packets = usePackets();
  const {storm, hourIndex, household} = state;
  const now = storm.hours[hourIndex];
  const stage = useRef<HTMLDivElement>(null);
  const size = useSize(stage);
  const [open, setOpen] = useState<SpotId | null>(null);
  const [stuck, setStuck] = useState(false);

  const powerOn = state.grid === 'up' || state.outageAt === null || hourIndex < state.outageAt;
  const outageAt = state.outageAt ?? hourIndex;
  const scene = useMemo(() => sceneFor({
    hour: now,
    powerOn,
    hoursWithoutHeat: powerOn ? 0 : hourIndex - outageAt,
    outdoorSinceOutage: storm.hours.slice(outageAt).map((h) => h.tempF),
    insulation: household.insulation,
  }), [now, powerOn, hourIndex, outageAt, storm, household.insulation]);

  const plan = useMemo(() => buildPlan(storm, household, hourIndex), [storm, household, hourIndex]);
  const risk = hourRisk(now);
  const headline = makeHeadline(plan, now.time, risk.travel);
  const alerts = state.mode === 'replay' ? replayAlerts(now.time) : state.alerts;
  const wc = windChillF(now.tempF, now.windMph);

  return (
    <main className="home" id="main">
      <div className="home-stage" ref={stage}>
        <StormScene className="home-canvas" params={scene} />
        <div className="home-shade" aria-hidden="true" />
        <div
          className="home-frost"
          aria-hidden="true"
          style={{
            opacity: Math.min(0.85, scene.cold * 1.05),
            ['--frost-clear' as string]: `${Math.round(80 - scene.cold * 45)}%`,
          }}
        />

        {size.w > 0 && SPOTS.map((s) => {
          const p = toScreen(s.x, s.y, size.w, size.h);
          // on phones the headline covers the top half, so only show spots below it
          if (!p.visible || (size.w < 600 && p.y < size.h * 0.52)) return null;
          return (
            <button
              key={s.id}
              type="button"
              className={`spot ${open === s.id ? 'is-open' : ''} ${spotAlarm(s.id, scene.indoorF, risk.travel, powerOn) ? 'is-alarm' : ''}`}
              style={{transform: `translate(${p.x}px, ${p.y}px)`}}
              onClick={() => setOpen(open === s.id ? null : s.id)}
              aria-expanded={open === s.id}
            >
              <span className="spot-ring" aria-hidden="true" />
              <span className="spot-label">{s.label}</span>
            </button>
          );
        })}

        <section className="home-copy" aria-labelledby="home-title">
          {alerts.length > 0 && (
            <p className="home-alert mono"><span>NWS</span>{alerts.map((a) => a.event).join(' + ')}</p>
          )}
          <p className="home-eyebrow mono">{storm.place} · {dayLabel(now.time)} {clockTime(now.time)}</p>
          <h1 id="home-title" className={`home-title tone-${headline.tone}`}>{headline.title}</h1>
          <p className="home-sub">{headline.sub}</p>
          <div className="home-actions">
            <button type="button" className={`home-power ${powerOn ? '' : 'is-out'}`} onClick={() => dispatch({type: 'grid', grid: powerOn ? 'down' : 'up'})}>
              {powerOn ? 'Cut the power' : `Power out ${inHours(hourIndex - outageAt) === 'now' ? 'just now' : `for ${inHours(hourIndex - outageAt)}`}`}
            </button>
            <button type="button" className="home-ghost" onClick={() => setStuck(true)}>I'm stuck in my car</button>
          </div>
        </section>

        <dl className="home-now" aria-label="Conditions now">
          <div><dt>Outside</dt><dd className="mono">{deg(now.tempF)}</dd></div>
          <div><dt>Feels like</dt><dd className="mono cold">{deg(wc)}</dd></div>
          <div><dt>Gusts</dt><dd className="mono">{Math.round(now.gustMph)}<small> mph</small></dd></div>
          <div className={scene.indoorF < 55 ? 'is-alarm' : ''}><dt>Inside</dt><dd className="mono">{deg(scene.indoorF)}</dd></div>
        </dl>

        {open && (
          <SpotCard id={open} onClose={() => setOpen(null)} onStuck={() => { setOpen(null); setStuck(true); }}
            indoorF={scene.indoorF} powerOn={powerOn} plan={plan} nowTime={now.time} hours={storm.hours.slice(hourIndex)}
            needYou={neighborsNeedingYou(packets, now.time)} />
        )}

        <div className="home-bottom">
          <StormStrip />
          <TalkBar />
        </div>
      </div>
      {stuck && <StuckInCar tempF={now.tempF} windMph={now.windMph} people={household.people} onClose={() => setStuck(false)} />}
      <p className="home-credit">Photo: Allen Boguslavsky and Raisa Milova on Unsplash. Weather: the real Dec 22 to 26, 2022 storm.</p>
    </main>
  );
}

function spotAlarm(id: SpotId, indoorF: number, travel: string, powerOn: boolean): boolean {
  if (id === 'inside' || id === 'pipes') return !powerOn && indoorF < (id === 'pipes' ? 58 : 55);
  if (id === 'car') return travel === 'avoid';
  if (id === 'chimney') return !powerOn;
  return false;
}

function neighborsNeedingYou(packets: ReturnType<typeof usePackets>, now: string): number {
  return NEIGHBORS.filter((n) => {
    const mine = packets.filter((p) => p.id === n.id && p.sentAt <= now).sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    const last = mine[mine.length - 1];
    return last && last.status !== 'ok';
  }).length;
}

type CardProps = {
  id: SpotId; onClose: () => void; onStuck: () => void; indoorF: number; powerOn: boolean;
  plan: ReturnType<typeof buildPlan>; nowTime: string; hours: ReturnType<typeof useStore>['state']['storm']['hours']; needYou: number;
};

function SpotCard({id, onClose, onStuck, indoorF, powerOn, plan, nowTime, hours, needYou}: CardProps) {
  const {state, dispatch} = useStore();
  const vulnerable = state.household.olderAdults || state.household.infants;
  const f = heatLoss(powerOn ? 68 : indoorF, hours.slice(0, 36).map((h) => h.tempF), state.household.insulation, vulnerable);
  const go = (view: 'storm' | 'block') => dispatch({type: 'view', view});
  const body: Record<SpotId, {title: string; lines: string[]; action?: {label: string; run: () => void}}> = {
    inside: {
      title: powerOn ? 'Heat is on, 68°F inside' : `${Math.round(indoorF)}°F inside and falling`,
      lines: [
        pipesLine(f.hoursTo55, powerOn),
        peopleLine(f.hoursToPeople, f.peopleF, vulnerable, powerOn),
        'Pick one small room, close it off, cover the windows, and gather everyone there.',
      ],
      action: {label: 'Open the full plan', run: () => go('storm')},
    },
    upstairs: {
      title: 'Who lives here',
      lines: [
        `${state.household.people} people${state.household.olderAdults ? ', someone 65 or older' : ''}${state.household.infants ? ', a baby' : ''}${state.household.powerMedical ? ', powered medical gear' : ''}.`,
        'Every deadline and warning is tuned to the people inside.',
      ],
      action: {label: 'Change who lives here', run: () => go('storm')},
    },
    chimney: {
      title: powerOn ? 'Furnace running' : 'Furnace off: the blower needs power',
      lines: [
        'Never heat with the oven, a grill, or a car in the garage.',
        'A generator goes outside, at least 20 feet from the house, never in the garage.',
        'Test the carbon monoxide alarm now.',
      ],
    },
    pipes: {
      title: !powerOn && indoorF < 58 ? 'Pipes are at risk' : 'Pipes in the outside walls',
      lines: [
        'Open the cabinet doors under sinks on outside walls and let those faucets drip.',
        pipesLine(f.hoursTo55, powerOn),
      ],
    },
    car: {
      title: plan.travel ? `Be home by ${clockTime(plan.travel.lastSafe)}` : plan.travelNow === 'avoid' ? 'Do not drive' : 'Roads are passable',
      lines: [
        plan.travel ? `Roads turn dangerous at ${clockTime(plan.travel.dangerFrom)} on ${dayLabel(plan.travel.dangerFrom)}.` : plan.travelNow === 'avoid' ? 'Whiteout and ice. Stay put unless it is an emergency, and call 911 for that.' : 'Check again before you leave.',
        'Keep a blanket, water, a charger and a shovel in the car.',
      ],
      action: {label: "I'm stuck in my car", run: onStuck},
    },
    door: {
      title: needYou ? `${needYou} neighbor${needYou > 1 ? 's' : ''} need${needYou > 1 ? '' : 's'} you` : 'Your neighbors',
      lines: [
        'If someone older, sick or caring for a baby goes quiet for 3 hours, they move to the top of your list.',
        `It is ${clockTime(nowTime)}. Text the people on your list and agree on a time to check again.`,
      ],
      action: {label: 'Open check-ins', run: () => go('block')},
    },
  };
  const b = body[id];
  return (
    <section className="spot-card" aria-label={b.title}>
      <button type="button" className="talk-close" aria-label="Close" onClick={onClose}>×</button>
      <h2>{b.title}</h2>
      <ul>{b.lines.map((l) => <li key={l}>{l}</li>)}</ul>
      {b.action && <button type="button" className="spot-action" onClick={b.action.run}>{b.action.label}</button>}
    </section>
  );
}

function pipesLine(h: number | null, powerOn: boolean): string {
  if (h === null) return 'Pipes stay above 55°F as far as the forecast goes.';
  if (h <= 0) return 'The house is already below 55°F, so pipes in outside walls can freeze now.';
  return `Pipes at risk (55°F) in about ${inHours(h)}${powerOn ? ' if the heat fails now' : ''}.`;
}

function peopleLine(h: number | null, f: number, vulnerable: boolean, powerOn: boolean): string {
  const who = vulnerable ? 'risky for babies and older adults' : 'dangerous for people';
  if (h === null) return `Stays above ${f}°F in the forecast window.`;
  if (h <= 0) return `It is already below ${f}°F inside, ${who}. Get to a warmer place if you can.`;
  return `${f}°F, ${who}, in about ${inHours(h)}${powerOn ? ' if the heat fails now' : ''}.`;
}

/** A slim scrubber for the storm, with the dangerous hours marked. */
function StormStrip() {
  const {state, dispatch} = useStore();
  const n = state.storm.hours.length;
  const marks = useMemo(() => state.storm.hours.map((h) => hourRisk(h).travel), [state.storm]);
  return (
    <div className="strip">
      <div className="strip-marks" aria-hidden="true">
        {marks.map((m, i) => <span key={i} className={`strip-m m-${m}`} />)}
      </div>
      <input
        type="range" min={0} max={n - 1} step={1} value={state.hourIndex}
        onChange={(e) => dispatch({type: 'seek', hourIndex: Number(e.target.value)})}
        aria-label="Move through the storm, hour by hour"
        aria-valuetext={`${dayLabel(state.storm.hours[state.hourIndex].time)} ${clockTime(state.storm.hours[state.hourIndex].time)}`}
      />
    </div>
  );
}

function useSize(ref: React.RefObject<HTMLElement | null>): {w: number; h: number} {
  const [size, setSize] = useState({w: 0, h: 0});
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({w: e.contentRect.width, h: e.contentRect.height}));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}
