import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fillGaps, isStorm} from './weather.ts';

const raw = (time: string, tempF: number | null) => ({time, tempF, feelsF: null, windMph: 5, gustMph: null, snowIn: null, code: 0});

test('gaps are carried forward, never turned into 0°F', () => {
  const out = fillGaps([raw('a', null), raw('b', 30), raw('c', null), raw('d', 28)]);
  assert.deepEqual(out.map((h) => h.time), ['b', 'c', 'd']);
  assert.equal(out[1].tempF, 30);
  assert.equal(out[0].feelsF, 30);
});

test('isStorm rejects empty or broken caches', () => {
  assert.equal(isStorm(null), false);
  assert.equal(isStorm({place: 'x', hours: []}), false);
  assert.equal(isStorm({place: 'x', hours: [{time: 't', tempF: NaN}]}), false);
  assert.equal(isStorm({place: 'x', hours: [{time: 't', tempF: 20}]}), true);
});

test('"now" is computed in the forecast location\'s time zone, not the device\'s', async () => {
  const {localNowIso} = await import('./weather.ts');
  const at = Date.UTC(2026, 11, 10, 4, 30); // 04:30 UTC
  assert.equal(localNowIso(-5 * 3600, at), '2026-12-09T23:00'); // Cleveland (EST)
  assert.equal(localNowIso(0, at), '2026-12-10T04:00'); // London
});

test('fetchForecast and fetchAlerts parse real API shapes, and fail loudly on empty data', async () => {
  const {fetchForecast, fetchAlerts} = await import('./weather.ts');
  const real = globalThis.fetch;
  const reply = (body: unknown, ok = true) => Promise.resolve({ok, status: ok ? 200 : 503, json: () => Promise.resolve(body)} as Response);
  try {
    globalThis.fetch = (() => reply({utc_offset_seconds: -18000, hourly: {time: ['2026-12-10T00:00', '2026-12-10T01:00'], temperature_2m: [20, null], apparent_temperature: [10, 9], wind_speed_10m: [10, 12], wind_gusts_10m: [20, 25], snowfall: [0.1, null], weather_code: [71, 71]}})) as typeof fetch;
    const storm = await fetchForecast(41.5, -81.7, 'Cleveland, OH');
    assert.equal(storm.hours.length, 2);
    assert.equal(storm.hours[1].tempF, 20); // carried forward, not 0
    assert.equal(storm.utcOffsetSec, -18000);

    globalThis.fetch = (() => reply({hourly: {time: []}})) as typeof fetch;
    await assert.rejects(fetchForecast(41.5, -81.7, 'x'), /empty/);
    globalThis.fetch = (() => reply({}, false)) as typeof fetch;
    await assert.rejects(fetchForecast(41.5, -81.7, 'x'), /unavailable/);

    globalThis.fetch = (() => reply({features: [{properties: {id: 'a', event: 'Blizzard Warning', severity: 'Extreme', headline: 'h', description: 'd', instruction: 'i', onset: '2026-12-10T00:00', ends: null, expires: '2026-12-11T00:00'}}]})) as typeof fetch;
    const alerts = await fetchAlerts(41.5, -81.7);
    assert.equal(alerts[0].event, 'Blizzard Warning');
    assert.equal(alerts[0].ends, '2026-12-11T00:00');
    globalThis.fetch = (() => reply({})) as typeof fetch;
    assert.deepEqual(await fetchAlerts(41.5, -81.7), []);
  } finally {
    globalThis.fetch = real;
  }
});
