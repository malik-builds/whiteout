import {useMemo, useState} from 'react';
import {useStore} from '../state/store.tsx';
import {buildPlan} from '../core/household.ts';
import {findHazards, hourRisk} from '../core/hazards.ts';
import {windChillF, frostbiteRisk} from '../core/physics.ts';
import {clockTime, dayLabel, deg, hoursBetween, inHours} from '../core/format.ts';
import {TimeMachine} from '../components/TimeMachine.tsx';
import {FurnaceClock} from '../components/FurnaceClock.tsx';
import {PlanList} from '../components/PlanList.tsx';
import {HouseholdCard} from '../components/HouseholdCard.tsx';
import {AgentTrace} from '../components/AgentTrace.tsx';
import {AskBox} from '../components/AskBox.tsx';
import {ModeSwitch} from '../components/ModeSwitch.tsx';
import {GridDown} from '../components/GridDown.tsx';
import {AlertBanner} from '../components/AlertBanner.tsx';
import {replayAlerts} from '../data/nws2022.ts';
import {Snowfall} from '../components/Snowfall.tsx';
import {PrintSheet} from '../components/PrintSheet.tsx';
import {StuckInCar} from '../components/StuckInCar.tsx';

export function MyStorm() {
  const {state, dispatch} = useStore();
  const {storm, hourIndex, household} = state;
  const now = storm.hours[hourIndex];
  const allHazards = useMemo(() => findHazards(storm.hours), [storm]);
  const plan = useMemo(() => buildPlan(storm, household, hourIndex), [storm, household, hourIndex]);
  const risk = hourRisk(now);
  const [stuck, setStuck] = useState(false);
  const alerts = useMemo(() => (state.mode === 'replay' ? replayAlerts(now.time) : state.alerts), [state.mode, state.alerts, now.time]);
  const headline = makeHeadline(plan, now.time, risk.travel);

  return (
    <main className="view storm-view" id="main">
      <GridDown />
      <AlertBanner alerts={alerts} replay={state.mode === 'replay'} />
      <Snowfall snowIn={now.snowIn} gustMph={now.gustMph} enabled={state.grid === 'up'} />
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">
            {storm.place} · {state.mode === 'replay' ? storm.name : 'Live forecast'}
          </p>
          <h1 id="hero-title" className={`hero-title tone-${headline.tone}`}>{headline.title}</h1>
          <p className="hero-sub">{headline.sub}</p>
          {headline.countdown && (
            <p className="hero-count mono">
              <span className="count-dot" aria-hidden="true" />
              {headline.countdown}
            </p>
          )}
          <ModeSwitch />
          <button type="button" className="btn stuck-btn" onClick={() => setStuck(true)}>I'm stuck in my car</button>
        </div>
        <NowPanel tempF={now.tempF} windMph={now.windMph} gustMph={now.gustMph} snowIn={now.snowIn} travel={risk.travel} score={risk.score} />
      </section>

      <TimeMachine hours={storm.hours} hazards={allHazards} index={hourIndex} onSeek={(i) => dispatch({type: 'seek', hourIndex: i})} />

      <div className="storm-grid">
        <div className="col-main">
          <PlanList steps={plan.steps} done={state.done} onToggle={(id) => dispatch({type: 'toggleDone', id})} />
        </div>
        <aside className="col-side">
          <AskBox />
          <FurnaceClock hours={storm.hours.slice(hourIndex)} insulation={household.insulation} vulnerable={household.olderAdults || household.infants} />
          <AgentTrace plan={plan} nowTime={now.time} alerts={alerts} />
          <HouseholdCard />
        </aside>
      </div>
      <PrintSheet plan={plan} place={storm.place} nowTime={now.time} />
      {stuck && <StuckInCar tempF={now.tempF} windMph={now.windMph} people={household.people} onClose={() => setStuck(false)} />}
    </main>
  );
}

type Headline = {title: string; sub: string; countdown: string | null; tone: 'calm' | 'act' | 'danger'};

function makeHeadline(plan: ReturnType<typeof buildPlan>, nowTime: string, travel: 'ok' | 'caution' | 'avoid'): Headline {
  const freeze = plan.hazards.find((z) => z.kind === 'flash-freeze');
  if (plan.travel) {
    const h = hoursBetween(nowTime, plan.travel.lastSafe);
    const sub = [
      `Roads turn dangerous at ${clockTime(plan.travel.dangerFrom)} on ${dayLabel(plan.travel.dangerFrom)}.`,
      freeze ? `${freeze.title}.` : '',
    ].join(' ');
    return {title: `Be home by ${clockTime(plan.travel.lastSafe)}.`, sub, countdown: h <= 0 ? 'This is the last safe hour. Leave now or stay put.' : `${inHours(h)} left to finish errands`, tone: h <= 2 ? 'danger' : 'act'};
  }
  if (travel === 'avoid') {
    const worst = plan.hazards.find((z) => z.severity === 3);
    return {
      title: 'Stay inside. Stay off the roads.',
      sub: worst ? `${worst.title}. ${worst.detail}` : 'Travel is dangerous right now.',
      countdown: null,
      tone: 'danger',
    };
  }
  if (plan.hazards.length > 0) {
    return {title: 'Get ready.', sub: plan.hazards[0].title + '.', countdown: null, tone: 'act'};
  }
  return {title: 'Calm for now.', sub: 'No dangerous weather in the next few days. Your plan is saved for when it changes.', countdown: null, tone: 'calm'};
}

type NowProps = {tempF: number; windMph: number; gustMph: number; snowIn: number; travel: 'ok' | 'caution' | 'avoid'; score: number};

function NowPanel({tempF, windMph, gustMph, snowIn, travel, score}: NowProps) {
  const wc = windChillF(tempF, windMph);
  const fb = frostbiteRisk(wc);
  const travelText = {ok: 'Roads OK', caution: 'Drive with care', avoid: 'Do not drive'}[travel];
  return (
    <dl className="now" aria-label="Conditions at this hour">
      <div className="now-cell now-temp">
        <dt>Air</dt>
        <dd className="mono">{deg(tempF)}</dd>
      </div>
      <div className="now-cell now-chill">
        <dt>Feels like</dt>
        <dd className="mono">{deg(wc)}</dd>
      </div>
      <div className="now-cell">
        <dt>Gusts</dt>
        <dd className="mono">{Math.round(gustMph)}<small> mph</small></dd>
      </div>
      <div className="now-cell">
        <dt>Snow</dt>
        <dd className="mono">{snowIn.toFixed(1)}<small> in/h</small></dd>
      </div>
      <div className={`now-cell now-wide travel-${travel}`}>
        <dt>Travel</dt>
        <dd>{travelText}</dd>
      </div>
      <div className={`now-cell now-wide ${fb.minutes !== null ? 'travel-avoid' : ''}`}>
        <dt>Skin</dt>
        <dd>{fb.label}</dd>
      </div>
      <div className="now-meter">
        <dt className="sr-only">Danger score</dt>
        <dd className="now-meter-bar">
          <span className="sr-only">{score} of 100</span>
          <span aria-hidden="true" style={{transform: `scaleX(${score / 100})`}} />
        </dd>
      </div>
    </dl>
  );
}
