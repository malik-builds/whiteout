import {test} from 'node:test';
import assert from 'node:assert/strict';
import {windChillF, frostbiteRisk, furnaceOutForecast, worstWindChill, distanceMiles} from './physics.ts';

test('wind chill matches NWS chart values', () => {
  // NWS chart: 0 F at 15 mph -> -19; 10 F at 20 mph -> -9; -10 F at 30 mph -> -39
  assert.equal(Math.round(windChillF(0, 15)), -19);
  assert.equal(Math.round(windChillF(10, 20)), -9);
  assert.equal(Math.round(windChillF(-10, 30)), -39);
});

test('wind chill is the air temp outside its valid range', () => {
  assert.equal(windChillF(55, 20), 55);
  assert.equal(windChillF(20, 2), 20);
});

test('frostbite bands', () => {
  assert.equal(frostbiteRisk(-10).minutes, null);
  assert.equal(frostbiteRisk(-20).minutes, 30);
  assert.equal(frostbiteRisk(-35).minutes, 10);
  assert.equal(frostbiteRisk(-50).minutes, 5);
});

test('average house at 68 F, 10 F outside: about 50 F after ~12 h', () => {
  const r = furnaceOutForecast(68, Array(24).fill(10), 'average');
  const at12 = r.curve[12].indoorF;
  assert.ok(at12 > 48 && at12 < 52, `got ${at12}`);
});

test('drafty cools faster than tight', () => {
  const out = Array(48).fill(5);
  const d = furnaceOutForecast(68, out, 'drafty');
  const t = furnaceOutForecast(68, out, 'tight');
  assert.ok(d.hoursTo55 !== null && t.hoursTo55 !== null && d.hoursTo55 < t.hoursTo55);
});

test('never drops below outdoor temperature and threshold times are ordered', () => {
  const r = furnaceOutForecast(70, Array(72).fill(0), 'average');
  for (const p of r.curve) assert.ok(p.indoorF >= 0);
  assert.ok(r.hoursTo55 !== null && r.hoursTo40 !== null && r.hoursTo55 < r.hoursTo40);
});

test('no threshold crossing when it stays warm outside', () => {
  const r = furnaceOutForecast(68, Array(24).fill(60), 'drafty');
  assert.equal(r.hoursTo55, null);
  assert.equal(r.hoursTo40, null);
});

test('worst wind chill hour is found', () => {
  const w = worstWindChill([
    {tempF: 20, windMph: 10, time: 'a'},
    {tempF: 5, windMph: 35, time: 'b'},
    {tempF: 10, windMph: 5, time: 'c'},
  ]);
  assert.equal(w.time, 'b');
});

test('distance Cleveland to Highland Heights is about 10 miles', () => {
  const d = distanceMiles({lat: 41.4993, lon: -81.6944}, {lat: 41.563, lon: -81.47});
  assert.ok(d > 11 && d < 13, `got ${d}`);
});

test('hoursToTemp interpolates on the cooling curve', async () => {
  const {hoursToTemp, furnaceOutForecast} = await import('./physics.ts');
  const r = furnaceOutForecast(68, Array(48).fill(10), 'average');
  const h55 = hoursToTemp(r.curve, 55)!;
  assert.ok(Math.abs(h55 - r.hoursTo55!) < 0.3, `${h55} vs ${r.hoursTo55}`);
  assert.equal(hoursToTemp(r.curve, 90), 0);
  assert.equal(hoursToTemp(r.curve, -50), null);
});
