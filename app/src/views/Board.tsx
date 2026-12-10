import {useMemo, useState} from 'react';
import {useStore, usePackets} from '../state/store.tsx';
import {rankHouseholds, silenceByBlock, NO_KNOWN_HARM_H, type Ranked} from '../core/triage.ts';
import {clockTime, inHours, ago} from '../core/format.ts';

const TIER_LABEL: Record<Ranked['tier'], string> = {now: 'Go now', soon: 'Next', watch: 'Watch', ok: 'OK'};

export function Board() {
  const {state} = useStore();
  const packets = usePackets();
  const now = state.storm.hours[state.hourIndex].time;
  const forecast = useMemo(() => state.storm.hours.slice(state.hourIndex).map((h) => h.tempF), [state.storm, state.hourIndex]);
  const ranked = useMemo(() => rankHouseholds(packets, now, forecast), [packets, now, forecast]);
  const blocks = useMemo(() => silenceByBlock(packets, now), [packets, now]);
  const urgent = ranked.filter((r) => r.tier === 'now').length;
  const [showAll, setShowAll] = useState(false);
  const fromText = useMemo(() => new Set(state.received.map((p) => `${p.id}@${p.sentAt}`)), [state.received]);
  const shown = showAll ? ranked : ranked.slice(0, 12);

  return (
    <main className="view board-view" id="main">
      <section className="hero hero-slim">
        <div className="hero-copy">
          <p className="eyebrow">Responder board · {ranked.length} households · {clockTime(now)}</p>
          <h1 className={`hero-title ${urgent ? 'tone-danger' : ''}`}>{urgent ? `${urgent} need${urgent === 1 ? 's' : ''} someone now.` : 'Nobody is in immediate danger.'}</h1>
          <p className="hero-sub">Ranked by hours until someone gets hurt, not by who called last. Every rank shows its reasons, and households that have gone quiet move up.</p>
        </div>
      </section>

      <div className="board-grid">
        <section aria-label="Ranked households">
          {ranked.length === 0 && <p className="card">No packets yet. Move the clock forward or paste packets on the My Block tab.</p>}
          <ol className="rank-list">
            {shown.map((r, i) => (
              <li key={`${r.packet.id}-${r.packet.sentAt}`} className={`rank tier-${r.tier}`}>
                <span className="rank-n mono">{i + 1}</span>
                <div className="rank-clock">
                  <span className="rank-hours mono">{clockText(r.hoursToHarm)}</span>
                  <span className="rank-tier">{TIER_LABEL[r.tier]}</span>
                </div>
                <div className="rank-body">
                  <p className="rank-name">
                    {r.packet.name.replace(/_/g, ' ').trim() || `Household ${r.packet.id}`}
                    {r.packet.age !== undefined && <span className="rank-age">, {r.packet.age}</span>}
                    <span className="rank-block mono">{r.packet.block}</span>
                    {fromText.has(`${r.packet.id}@${r.packet.sentAt}`) && <span className="rank-new mono">by text</span>}
                  </p>
                  <ul className="rank-reasons">
                    {r.reasons.slice(0, 3).map((x) => <li key={x.factor + x.detail}>{x.detail}</li>)}
                  </ul>
                </div>
                <span className="rank-silence mono">{r.silenceH >= 3 ? `quiet ${inHours(r.silenceH)}` : ago(r.silenceH)}</span>
              </li>
            ))}
          </ol>
          {ranked.length > 12 && (
            <button type="button" className="btn ghost show-all" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show the top 12' : `Show all ${ranked.length} households`}
            </button>
          )}
        </section>

        <aside className="col-side">
          <section className="card" aria-labelledby="sm-title">
            <header className="card-head">
              <p className="eyebrow">Silence map</p>
              <h3 id="sm-title">Who has gone quiet</h3>
            </header>
            <div className="silence-grid">
              {blocks.map((b) => {
                const level = b.lastHeardH >= 12 ? 3 : b.lastHeardH >= 6 ? 2 : b.lastHeardH >= 3 ? 1 : 0;
                return (
                  <div key={b.block} className={`sb sb-${level}`} title={`${b.block}: last heard ${ago(b.lastHeardH)}`}>
                    <span className="sb-name mono">{b.block}</span>
                    <span className="sb-h mono">{inHours(b.lastHeardH)}</span>
                    <span className="sb-n">{b.households} homes</span>
                  </div>
                );
              })}
            </div>
            <p className="fine">Darker means longer since anyone on that block sent word. A dark block is where to send the first door-knock team.</p>
          </section>
        </aside>
      </div>
    </main>
  );
}

function clockText(h: number): string {
  if (h >= NO_KNOWN_HARM_H) return '--';
  if (h <= 0) return 'Overdue';
  return inHours(h);
}
