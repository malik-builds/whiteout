import {createContext, useContext, useEffect, useMemo, useReducer, type Dispatch, type ReactNode} from 'react';
import replayStorm from '../data/blizzard2022.json';
import {localNowIso, type Storm, type Alert} from '../core/weather.ts';
import {DEFAULT_HOUSEHOLD, sanitizeHousehold, type Household} from '../core/household.ts';
import type {PacketData} from '../core/packet.ts';
import {DEMO_PACKETS} from '../data/demoBlock.ts';

export type View = 'home' | 'storm' | 'block' | 'board' | 'safety';
export type Mode = 'replay' | 'live';
export type Grid = 'up' | 'down';

export type State = {
  mode: Mode;
  storm: Storm;
  alerts: Alert[];
  liveFetchedAt: string | null;
  liveError: string | null;
  hourIndex: number;
  playing: boolean;
  household: Household;
  grid: Grid;
  outageAt: number | null; // hour index when the power went out (null while it is on)
  online: boolean;
  view: View;
  done: string[]; // plan step ids the user checked off
  received: PacketData[]; // packets pasted, scanned or texted in by hand
  checkins: Record<string, string>; // neighbor id -> time the captain last reached them
};

export type Action =
  | {type: 'view'; view: View}
  | {type: 'seek'; hourIndex: number}
  | {type: 'tick'}
  | {type: 'play'; playing: boolean}
  | {type: 'household'; household: Household}
  | {type: 'grid'; grid: Grid}
  | {type: 'online'; online: boolean}
  | {type: 'toggleDone'; id: string}
  | {type: 'replay'}
  | {type: 'live'; storm: Storm; alerts: Alert[]; fetchedAt: string}
  | {type: 'liveError'; error: string}
  | {type: 'receive'; packets: PacketData[]}
  | {type: 'checkin'; id: string; at: string};

const REPLAY: Storm = replayStorm as Storm;
export const REPLAY_START = REPLAY.hours.findIndex((h) => h.time === '2022-12-22T18:00');
const KEY = 'whiteout.v1';

type Saved = Pick<State, 'household' | 'done'>;

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {household: DEFAULT_HOUSEHOLD, done: []};
    const parsed = (JSON.parse(raw) ?? {}) as Partial<Saved>;
    return {
      household: sanitizeHousehold(parsed.household),
      done: Array.isArray(parsed.done) ? parsed.done.filter((d) => typeof d === 'string') : [],
    };
  } catch {
    return {household: DEFAULT_HOUSEHOLD, done: []};
  }
}

// Deep links for demos and recordings: ?t=2022-12-23T10:00&view=board
function urlParams(): URLSearchParams {
  return typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
}
function urlIndex(): number | null {
  const t = urlParams().get('t');
  if (!t) return null;
  const i = REPLAY.hours.findIndex((h) => h.time === t);
  return i >= 0 ? i : null;
}
function urlView(): View | null {
  const v = urlParams().get('view');
  return v === 'home' || v === 'storm' || v === 'block' || v === 'board' || v === 'safety' ? v : null;
}

function initial(): State {
  const saved = load();
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  return {
    mode: 'replay',
    storm: REPLAY,
    alerts: [],
    liveFetchedAt: null,
    liveError: null,
    hourIndex: urlIndex() ?? REPLAY_START,
    playing: false,
    household: saved.household,
    grid: online ? 'up' : 'down',
    online,
    view: urlView() ?? 'home',
    outageAt: null,
    done: saved.done,
    received: [],
    checkins: {},
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'view':
      return {...state, view: action.view};
    case 'seek':
      return {...state, hourIndex: clampIndex(action.hourIndex, state.storm)};
    case 'tick': {
      const next = state.hourIndex + 1;
      if (next >= state.storm.hours.length) return {...state, playing: false};
      return {...state, hourIndex: next};
    }
    case 'play':
      // pressing play at the last hour starts the replay over
      if (action.playing && state.hourIndex >= state.storm.hours.length - 1) return {...state, playing: true, hourIndex: 0};
      return {...state, playing: action.playing};
    case 'household':
      return {...state, household: action.household};
    case 'grid':
      return {...state, grid: action.grid, outageAt: action.grid === 'down' ? (state.outageAt ?? state.hourIndex) : null};
    case 'online':
      return {...state, online: action.online, grid: action.online ? state.grid : 'down', outageAt: action.online ? state.outageAt : (state.outageAt ?? state.hourIndex)};
    case 'toggleDone':
      return {...state, done: state.done.includes(action.id) ? state.done.filter((d) => d !== action.id) : [...state.done, action.id]};
    case 'replay':
      return {...state, mode: 'replay', storm: REPLAY, hourIndex: REPLAY_START, playing: false, alerts: [], checkins: {}, outageAt: state.grid === 'down' ? REPLAY_START : null};
    case 'live':
      return {...state, mode: 'live', storm: action.storm, alerts: action.alerts, liveFetchedAt: action.fetchedAt, liveError: null, hourIndex: currentHourIndex(action.storm), playing: false};
    case 'liveError':
      return {...state, liveError: action.error};
    case 'receive': {
      const key = (x: PacketData) => `${x.id}@${x.sentAt}`;
      const seen = new Set(state.received.map(key));
      return {...state, received: [...state.received, ...action.packets.filter((x) => !seen.has(key(x)))]};
    }
    case 'checkin':
      return {...state, checkins: {...state.checkins, [action.id]: action.at}};
  }
}

/** First forecast hour at or after the device's local clock, so a cached forecast is never shown as "now" when it is hours old. */
function currentHourIndex(storm: Storm): number {
  const nowIso = localNowIso(storm.utcOffsetSec);
  const i = storm.hours.findIndex((h) => h.time >= nowIso);
  return i < 0 ? storm.hours.length - 1 : i;
}

function clampIndex(i: number, storm: Storm): number {
  return Math.max(0, Math.min(storm.hours.length - 1, Math.round(i)));
}

const Ctx = createContext<{state: State; dispatch: Dispatch<Action>} | null>(null);

export function StoreProvider({children}: {children: ReactNode}) {
  const [state, dispatch] = useReducer(reducer, undefined, initial);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({household: state.household, done: state.done}));
    } catch {
      /* storage full or blocked: the app still works for this session */
    }
  }, [state.household, state.done]);

  useEffect(() => {
    const up = () => dispatch({type: 'online', online: true});
    const down = () => dispatch({type: 'online', online: false});
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.grid = state.grid;
  }, [state.grid]);

  useEffect(() => {
    document.documentElement.dataset.view = state.view;
  }, [state.view]);

  useEffect(() => {
    if (!state.playing) return;
    const id = window.setInterval(() => dispatch({type: 'tick'}), 450);
    return () => window.clearInterval(id);
  }, [state.playing]);

  const value = useMemo(() => ({state, dispatch}), [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}

/** Packets visible at the current clock: replay packets that have "arrived", plus any received by hand. */
export function usePackets(): PacketData[] {
  const {state} = useStore();
  const now = state.storm.hours[state.hourIndex]?.time ?? '';
  return useMemo(() => {
    const demo = state.mode === 'replay' ? DEMO_PACKETS.filter((p) => p.sentAt <= now) : [];
    return [...demo, ...state.received];
  }, [state.mode, state.received, now]);
}
