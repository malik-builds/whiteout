import type {Plan} from '../core/household.ts';
import {clockTime, dayLabel, addHours, inHours} from '../core/format.ts';

type Props = {plan: Plan; place: string; nowTime: string};

/** The paper rung of the ladder: one page for the fridge. Hidden on screen, shown when printing. */
export function PrintSheet({plan, place, nowTime}: Props) {
  const f = plan.furnace;
  return (
    <section className="print-sheet" aria-hidden="true">
      <header>
        <h1>Whiteout storm plan</h1>
        <p>{place} · printed for {dayLabel(nowTime)} {clockTime(nowTime)}</p>
      </header>
      <div className="ps-row">
        <div>
          <h2>Deadlines</h2>
          {plan.travel ? <p><b>Be home by {clockTime(plan.travel.lastSafe)}</b> {dayLabel(plan.travel.lastSafe)}. Roads turn dangerous at {clockTime(plan.travel.dangerFrom)}.</p> : plan.travelNow === 'avoid' ? <p><b>Stay off the roads.</b></p> : <p>No dangerous travel window in the forecast. Check again before long trips.</p>}
          {plan.hazards.filter((z) => z.severity === 3).slice(0, 3).map((z) => <p key={z.kind + z.start}>{z.title}: {clockTime(z.start)} {dayLabel(z.start)}</p>)}
        </div>
        <div>
          <h2>If the heat goes out at {clockTime(f.startTime)}</h2>
          <p>55°F (pipes): {f.hoursTo55 === null ? `not within ${f.spanH} h` : `about ${inHours(f.hoursTo55)}, near ${clockTime(addHours(f.startTime, f.hoursTo55))}`}</p>
          <p>{f.peopleF}°F (people{f.peopleF === 50 ? ', older adults and babies' : ''}): {f.hoursToPeople === null ? `not within ${f.spanH} h` : `about ${inHours(f.hoursToPeople)}, near ${clockTime(addHours(f.startTime, f.hoursToPeople))}`}</p>
        </div>
        <div>
          <h2>Numbers</h2>
          <p>Emergency: <b>911</b></p>
          <p>Shelters and help: <b>211</b></p>
          <p>Poison and carbon monoxide: <b>1-800-222-1222</b></p>
        </div>
      </div>
      <h2>Do these, in order</h2>
      <ol>
        {plan.steps.map((s) => (
          <li key={s.id}><span className="ps-box" /> {s.text}{s.by && <em> By {clockTime(s.by)} {dayLabel(s.by)}.</em>}</li>
        ))}
      </ol>
      <p className="ps-never">Never run a generator, grill or camp stove indoors or in the garage. Generators go 20+ feet from the house. Never heat with the oven.</p>
    </section>
  );
}
