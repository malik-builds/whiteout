import {useState} from 'react';
import {useStore} from '../state/store.tsx';
import {fetchAlerts, fetchForecast, isStorm, type Storm, type Alert} from '../core/weather.ts';

const CLEVELAND = {lat: 41.4993, lon: -81.6944, place: 'Cleveland, OH'};
const CACHE_KEY = 'whiteout.live.v1';

type Cached = {storm: Storm; alerts: Alert[]; fetchedAt: string};

/** Switch between the 2022 blizzard replay and the live forecast (cached for offline use). */
export function ModeSwitch() {
  const {state, dispatch} = useStore();
  const [busy, setBusy] = useState(false);

  const goLive = async (useLocation: boolean) => {
    setBusy(true);
    try {
      const at = useLocation ? await locate() : CLEVELAND;
      const [storm, alerts] = await Promise.all([fetchForecast(at.lat, at.lon, at.place), fetchAlerts(at.lat, at.lon).catch(() => [])]);
      const fetchedAt = new Date().toISOString();
      localStorage.setItem(CACHE_KEY, JSON.stringify({storm, alerts, fetchedAt} satisfies Cached));
      dispatch({type: 'live', storm, alerts, fetchedAt});
    } catch (err) {
      const cached = readCache();
      if (cached) dispatch({type: 'live', ...cached});
      dispatch({type: 'liveError', error: cached ? `Offline. Showing the forecast saved ${ago(cached.fetchedAt)}.` : `Could not reach the forecast: ${(err as Error).message}`});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mode-switch">
      {state.mode === 'live' ? (
        <button type="button" className="btn small ghost" onClick={() => dispatch({type: 'replay'})}>Replay the 2022 blizzard</button>
      ) : (
        <>
          <button type="button" className="btn small" disabled={busy} onClick={() => goLive(true)}>{busy ? 'Loading...' : 'Use my live forecast'}</button>
          <button type="button" className="btn small ghost" disabled={busy} onClick={() => goLive(false)}>Cleveland live</button>
        </>
      )}
      {state.liveError && <p className="fine" role="status">{state.liveError}</p>}
      {state.mode === 'live' && state.liveFetchedAt && !state.liveError && <p className="fine">Forecast from Open-Meteo, alerts from the National Weather Service, saved {ago(state.liveFetchedAt)} for offline use.</p>}
    </div>
  );
}

function locate(): Promise<{lat: number; lon: number; place: string}> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(CLEVELAND);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({lat: pos.coords.latitude, lon: pos.coords.longitude, place: 'Your location'}),
      () => resolve(CLEVELAND),
      {timeout: 8000, maximumAge: 600_000},
    );
  });
}

function readCache(): Cached | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Partial<Cached>;
    if (!isStorm(c.storm) || typeof c.fetchedAt !== 'string') return null;
    return {storm: c.storm, alerts: Array.isArray(c.alerts) ? c.alerts : [], fetchedAt: c.fetchedAt};
  } catch {
    return null;
  }
}

function ago(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  return `${Math.round(min / 60)} h ago`;
}
