import {useCallback, useMemo, useState} from 'react';
import {useStore, usePackets} from '../state/store.tsx';
import {NEIGHBORS} from '../data/demoBlock.ts';
import {encodePacket, decodeAll, packetToSmsLink, SMS_LIMIT, type PacketData, type Need} from '../core/packet.ts';
import {addHours, ago, clockTime, hoursBetween, inHours} from '../core/format.ts';
import {rankHouseholds} from '../core/triage.ts';
import {QrCode} from '../components/QrCode.tsx';
import {QrScanner} from '../components/QrScanner.tsx';

const SILENCE_ALARM_H = 3;

function platform(): 'ios' | 'android' {
  return /iPhone|iPad|Macintosh/i.test(navigator.userAgent) ? 'ios' : 'android';
}

export function MyBlock() {
  const {state} = useStore();
  const packets = usePackets();
  const now = state.storm.hours[state.hourIndex].time;
  const rows = useMemo(() => NEIGHBORS.map((n) => {
    const mine = packets.filter((p) => p.id === n.id).sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    const latest = mine[mine.length - 1] ?? null;
    const heard = [latest?.sentAt, state.checkins[n.id]].filter((x): x is string => Boolean(x) && x! <= now).sort().pop() ?? null;
    const silenceH = heard ? hoursBetween(heard, now) : null;
    const vulnerable = Boolean(latest && (latest.flags.older || latest.flags.infant || latest.flags.powerMedical || latest.flags.mobility || latest.flags.fridgeMeds));
    const alarm = silenceH !== null && silenceH >= SILENCE_ALARM_H && vulnerable;
    return {n, latest, silenceH, alarm};
  }), [packets, state.checkins, now]);
  const forecast = useMemo(() => state.storm.hours.slice(state.hourIndex).map((h) => h.tempF), [state.storm, state.hourIndex]);
  const order = useMemo(() => {
    const ranked = rankHouseholds(packets.filter((p) => p.block === 'HH-12'), now, forecast);
    return new Map(ranked.map((r, i) => [r.packet.id, i]));
  }, [packets, now, forecast]);
  const sorted = [...rows].sort((a, b) => (order.get(a.n.id) ?? 99) - (order.get(b.n.id) ?? 99));
  const needYou = rows.filter((r) => r.alarm || r.latest?.status === 'help' || r.latest?.status === 'emergency').length;

  return (
    <main className="view block-view" id="main">
      <section className="hero hero-slim">
        <div className="hero-copy">
          <p className="eyebrow">Block HH-12 · you are the block captain</p>
          <h1 className={`hero-title ${needYou ? 'tone-danger' : ''}`}>{needYou ? `${needYou} neighbor${needYou > 1 ? 's' : ''} need${needYou > 1 ? '' : 's'} you.` : 'Everyone checked in.'}</h1>
          <p className="hero-sub">Silence counts as a warning. If someone who is older, sick or caring for a baby goes quiet for {SILENCE_ALARM_H} hours, Whiteout moves them to the top.</p>
        </div>
      </section>

      <div className="block-grid">
        <section className="card" aria-labelledby="nb-title">
          <header className="card-head">
            <p className="eyebrow">Check-in rounds · {clockTime(now)}</p>
            <h2 id="nb-title">Your list</h2>
          </header>
          <ul className="nb-list">
            {sorted.map(({n, latest, silenceH, alarm}) => (
              <NeighborRow key={n.id} name={n.name} who={n.who} id={n.id} phone={n.phoneHint} latest={latest} silenceH={silenceH} alarm={alarm} now={now} />
            ))}
          </ul>
        </section>
        <div className="col-side">
          <MyPacket now={now} />
          <Receive now={now} />
        </div>
      </div>
    </main>
  );
}

type RowProps = {name: string; who: string; id: string; phone: string; latest: PacketData | null; silenceH: number | null; alarm: boolean; now: string};

function NeighborRow({name, who, id, phone, latest, silenceH, alarm, now}: RowProps) {
  const {dispatch} = useStore();
  const status = alarm ? 'silent' : latest?.status ?? 'unknown';
  const body = `Hi ${name.replace('Mr. ', '')}, it's your neighbor checking in during the storm. Are you warm, and is your power on? Reply OK or HELP. If you can, open Whiteout and send your status.`;
  const sms = `sms:${phone.replace(/\D/g, '')}${platform() === 'ios' ? '&' : '?'}body=${encodeURIComponent(body)}`;
  return (
    <li className={`nb status-${status}`}>
      <div className="nb-dot" aria-hidden="true" />
      <div className="nb-main">
        <p className="nb-name">{name}</p>
        <p className="nb-who">{who}</p>
        {latest && (
          <p className="nb-last">
            {latest.power === 'off' ? 'Power out' : 'Power on'} · heat {latest.heat}
            {latest.indoorF !== undefined && ` · ${latest.indoorF}°F inside`}
            {latest.deviceRunwayH !== undefined && latest.power === 'off' && ` · oxygen battery: ${batteryLeft(latest.deviceRunwayH, hoursBetween(latest.sentAt, now))}`}
            {latest.note && ` · "${latest.note}"`}
          </p>
        )}
      </div>
      <div className="nb-side">
        <span className={`nb-status mono ${alarm ? 'is-alarm' : ''}`}>
          {alarm ? `Silent ${inHours(silenceH ?? 0)}` : latest ? statusLabel(latest.status) : 'No word yet'}
        </span>
        {silenceH !== null && !alarm && <span className="nb-ago mono">heard {ago(silenceH)}</span>}
        <div className="nb-actions">
          <a className="btn small" href={sms}>Text check-in</a>
          <button type="button" className="btn small ghost" onClick={() => dispatch({type: 'checkin', id, at: now})}>Reached them</button>
        </div>
      </div>
    </li>
  );
}

function batteryLeft(runwayH: number, sinceH: number): string {
  const left = runwayH - sinceH;
  return left <= 0 ? 'likely empty now' : `about ${inHours(left)} left`;
}

function statusLabel(s: PacketData['status']): string {
  return {ok: 'OK', help: 'Needs help', emergency: 'Emergency'}[s];
}

function MyPacket({now}: {now: string}) {
  const {state} = useStore();
  const h = state.household;
  const [name, setName] = useState('Home');
  const [status, setStatus] = useState<PacketData['status']>('ok');
  const [power, setPower] = useState<PacketData['power']>('on');
  const [indoorText, setIndoorText] = useState('66');
  const parsedF = Number.parseInt(indoorText, 10);
  const indoorF = Number.isFinite(parsedF) ? Math.min(90, Math.max(20, parsedF)) : undefined;
  const [needs, setNeeds] = useState<Need[]>([]);
  const data: PacketData = {
    v: 1, id: 'ME01', block: 'HH-12', name: packetName(name), people: h.people,
    flags: {infant: h.infants, older: h.olderAdults, powerMedical: h.powerMedical, fridgeMeds: h.fridgeMeds, mobility: false, pets: h.pets},
    heat: power === 'off' && h.heat !== 'wood' ? 'off' : 'on', power, indoorF, needs, status, sentAt: now,
  };
  const text = encodePacket(data);
  const toggleNeed = (n: Need) => setNeeds((xs) => (xs.includes(n) ? xs.filter((x) => x !== n) : [...xs, n]));
  return (
    <section className="card packet" aria-labelledby="pk-title">
      <header className="card-head">
        <p className="eyebrow">Your status, in one text</p>
        <h3 id="pk-title">Whiteout Packet</h3>
      </header>
      <div className="pk-form">
        <label>Name <input value={name} maxLength={12} onChange={(e) => setName(e.target.value)} /></label>
        <label>Status
          <select value={status} onChange={(e) => setStatus(e.target.value as PacketData['status'])}>
            <option value="ok">OK</option><option value="help">Need help</option><option value="emergency">Emergency</option>
          </select>
        </label>
        <label>Power
          <select value={power} onChange={(e) => setPower(e.target.value as PacketData['power'])}>
            <option value="on">On</option><option value="off">Out</option>
          </select>
        </label>
        <label>Inside °F <input type="number" inputMode="numeric" value={indoorText} min={20} max={90} onChange={(e) => setIndoorText(e.target.value.replace(/[^0-9-]/g, '').slice(0, 3))} /></label>
      </div>
      <div className="pk-needs" role="group" aria-label="Needs">
        {(['heat', 'meds', 'food', 'water', 'ride', 'shovel', 'check'] as Need[]).map((n) => (
          <button key={n} type="button" className={`pill ${needs.includes(n) ? 'is-on' : ''}`} aria-pressed={needs.includes(n)} onClick={() => toggleNeed(n)}>{n}</button>
        ))}
      </div>
      <div className="pk-out">
        <QrCode text={text} size={150} label="QR code of your status packet. A neighbor can scan it with no internet." />
        <div className="pk-text">
          <code className="mono">{text}</code>
          <p className="fine mono">{text.length}/{SMS_LIMIT} characters · checksum protected</p>
          <div className="nb-actions">
            <a className="btn small" href={packetToSmsLink(text, undefined, platform())}>Text it</a>
            <button type="button" className="btn small ghost" onClick={() => navigator.clipboard?.writeText(text)}>Copy</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Receive({now}: {now: string}) {
  const {dispatch} = useStore();
  const [text, setText] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const addText = useCallback((raw: string) => {
    const {packets, errors} = decodeAll(raw);
    // A packet stamped after the current clock is a typo or a wrong phone clock; it would hide newer news.
    const fresh = packets.filter((p) => p.sentAt <= addHours(now, 1));
    const future = packets.length - fresh.length;
    dispatch({type: 'receive', packets: fresh});
    const bad = [...errors, ...(future ? [`${future} sent after ${clockTime(now)}, which is later than the current clock`] : [])];
    setResult(`${fresh.length} added${fresh.length === 1 ? ` (${displayName(fresh[0].name)}, ${fresh[0].status})` : ''}${bad.length ? `, ${bad.length} rejected (${bad[0]})` : ''}.`);
    return bad.length === 0;
  }, [dispatch, now]);

  const onScan = useCallback((scanned: string) => {
    setScanning(false);
    addText(scanned);
  }, [addText]);

  return (
    <section className="card" aria-labelledby="rx-title">
      <header className="card-head">
        <p className="eyebrow">Got a packet by text or QR?</p>
        <h3 id="rx-title">Add it to the board</h3>
      </header>
      <textarea className="rx" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="WO1 HH-12 Rosa 78 p1 FL:OM ..." aria-label="Paste one or more packets, one per line" />
      <div className="rx-row">
        <button type="button" className="btn small" onClick={() => { if (addText(text)) setText(''); }} disabled={!text.trim()}>Add pasted text</button>
        <button type="button" className="btn small ghost" onClick={() => setScanning(true)}>Scan their QR</button>
        {result && <p className="fine" role="status">{result}</p>}
      </div>
      {scanning && <QrScanner onText={onScan} onClose={() => setScanning(false)} />}
    </section>
  );
}

/** Names travel as plain letters and digits: "José 😀" becomes "Jose". */
function packetName(raw: string): string {
  const clean = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9'. -]/g, '').trim().replace(/\s+/g, ' ');
  return clean.slice(0, 12) || 'Home';
}

function displayName(name: string): string {
  return name.replace(/_/g, ' ').trim() || 'A household';
}
