import {useStore} from '../state/store.tsx';
import type {Household} from '../core/household.ts';

type BoolKey = {[K in keyof Household]: Household[K] extends boolean ? K : never}[keyof Household];

const TOGGLES: Array<{key: BoolKey; label: string}> = [
  {key: 'olderAdults', label: 'Someone 65 or older'},
  {key: 'infants', label: 'A baby or toddler'},
  {key: 'powerMedical', label: 'Oxygen, CPAP or other powered medical gear'},
  {key: 'fridgeMeds', label: 'Insulin or other fridge medicine'},
  {key: 'exteriorWallPipes', label: 'Pipes in outside walls'},
  {key: 'car', label: 'We have a car'},
  {key: 'generator', label: 'We have a generator'},
  {key: 'pets', label: 'Pets'},
];

/** Who lives here. Every answer reshapes the plan instantly, and stays on this device. */
export function HouseholdCard() {
  const {state, dispatch} = useStore();
  const h = state.household;
  const set = (patch: Partial<Household>) => dispatch({type: 'household', household: {...h, ...patch}});
  return (
    <section className="card house" aria-labelledby="house-title">
      <header className="card-head">
        <p className="eyebrow">Your home</p>
        <h3 id="house-title">Who and what is in it</h3>
      </header>
      <div className="toggles">
        {TOGGLES.map((t) => (
          <label key={t.key} className="toggle">
            <input type="checkbox" checked={h[t.key]} onChange={(e) => set({[t.key]: e.target.checked})} />
            <span className="switch" aria-hidden="true" />
            <span>{t.label}</span>
          </label>
        ))}
      </div>
      <div className="selects">
        <label>
          <span>Heat</span>
          <select value={h.heat} onChange={(e) => set({heat: e.target.value as Household['heat']})}>
            <option value="gas-forced-air">Gas furnace</option>
            <option value="boiler">Boiler</option>
            <option value="electric">Electric</option>
            <option value="heat-pump">Heat pump</option>
            <option value="wood">Wood stove</option>
          </select>
        </label>
        <label>
          <span>Insulation</span>
          <select value={h.insulation} onChange={(e) => set({insulation: e.target.value as Household['insulation']})}>
            <option value="drafty">Drafty, older</option>
            <option value="average">Average</option>
            <option value="tight">Newer, tight</option>
          </select>
        </label>
      </div>
      <p className="fine">Saved only on this device. Nothing is sent anywhere.</p>
    </section>
  );
}
