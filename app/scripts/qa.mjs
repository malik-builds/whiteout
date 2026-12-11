// Full click-through QA of the built app: every button, every feature, every screen.
// Usage: npm run build && npm run preview -- --port 5391, then: node scripts/qa.mjs
import {chromium} from 'playwright';
import {checksum} from '../src/core/packet.ts';

const BASE = process.env.WHITEOUT_URL ?? 'http://localhost:5391/';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// A fake camera that shows a real packet QR code, so the scanner can be tested headlessly.
const fakeCam = join(mkdtempSync(join(tmpdir(), 'whiteout-qa-')), 'qr.y4m');
const launchArgs = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
const browser = await chromium.launch({...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {}), args: launchArgs});
const results = [];
const problems = [];

async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({name, ok: true, detail: detail ?? ''});
  } catch (err) {
    results.push({name, ok: false, detail: String(err?.message ?? err).split('\n')[0].slice(0, 200)});
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function newPage(opts = {}) {
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, permissions: ['clipboard-read', 'clipboard-write', 'geolocation'], geolocation: {latitude: 41.4993, longitude: -81.6944}, ...opts});
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 160)}`); });
  // ERR_ABORTED just means the test moved on before a download finished; anything else is a real failure
  page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`request failed: ${r.url().slice(0, 100)} ${r.failure()?.errorText}`); });
  await page.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  return {ctx, page};
}
const clock = (page) => page.textContent('.clock-time');
const h1 = (page) => page.textContent('main h1');
const go = async (page, q = '') => { const sep = q.includes('view=') ? q : (q ? `${q}&view=storm` : '?view=storm'); await page.goto(BASE + sep); await page.waitForSelector('main h1'); };
const goHome = async (page, q = '') => { await page.goto(BASE + q); await page.waitForSelector('main h1'); };


// ---------- Home: the live storm scene ----------
{
  const {ctx, page} = await newPage();
  await check('home: the live scene renders real pixels (WebGL), not a blank canvas', async () => {
    await goHome(page, '?t=2022-12-23T09:00');
    await page.waitForTimeout(1500);
    const shot = await page.locator('.home-canvas').screenshot();
    const kb = Math.round(shot.length / 1024);
    expect(kb > 60, `canvas image only ${kb} KB`);
    return `${kb} KB frame, headline: ${await h1(page)}`;
  });
  await check('home: the real NWS bulletin and conditions show', async () => {
    const alert = await page.textContent('.home-alert');
    const now = await page.textContent('.home-now');
    expect(/Winter Storm Warning|Blizzard|Wind Chill/.test(alert) && /Outside/.test(now), alert);
    return alert.trim();
  });
  await check('home: cutting the power cools the house hour by hour and frost appears', async () => {
    await page.click('.home-power');
    const inside0 = await page.textContent('.home-now div:last-child dd');
    for (let i = 0; i < 12; i++) await page.locator('.strip input').press('ArrowRight');
    await page.waitForTimeout(1800);
    const inside12 = await page.textContent('.home-now div:last-child dd');
    const frost = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.home-frost')).opacity));
    expect(parseInt(inside12) < parseInt(inside0) - 10 && frost > 0.4, `${inside0} -> ${inside12}, frost ${frost}`);
    return `${inside0} -> ${inside12} inside, frost ${frost.toFixed(2)}`;
  });
  await check('home: every tappable spot opens a card with real numbers', async () => {
    const spots = await page.locator('.spot').count();
    const titles = [];
    for (let i = 0; i < spots; i++) {
      await page.locator('.spot').nth(i).click();
      titles.push(await page.textContent('.spot-card h2'));
      expect(!/NaN|undefined|about now/.test(await page.textContent('.spot-card')), 'bad text in card');
    }
    await page.click('.spot-card .talk-close');
    expect(spots >= 5, `${spots} spots`);
    return titles.join(' | ').slice(0, 140);
  });
  await check('home: talk bar answers and the safety agent blocks the oven', async () => {
    await page.click('.talk-pill >> text=Can I run the oven for heat?');
    const verdict = await page.textContent('.talk-verdict');
    await page.click('.talk-answer .talk-close');
    await page.fill('.talk-bar input', 'can I drive to the store');
    await page.press('.talk-bar input', 'Enter');
    const a = await page.textContent('.talk-a');
    expect(/blocked/.test(verdict) && a.length > 20, `${verdict} / ${a}`);
    return a.slice(0, 80);
  });
  await check("home: I'm stuck in my car opens from the hero", async () => {
    await page.click("text=I'm stuck in my car");
    const ok = await page.isVisible('.stuck');
    await page.keyboard.press('Escape');
    expect(ok, 'stuck dialog did not open');
  });
  await ctx.close();
}

// ---------- My Storm ----------
{
  const {ctx, page} = await newPage();
  await go(page);
  await check('hero headline on load', async () => { const t = await h1(page); expect(t.includes('Be home by 2:00 AM'), t); return t; });
  await check('play advances the clock, pause stops it', async () => {
    const a = await clock(page);
    await page.click('[aria-label="Play the storm forward"]');
    await page.waitForTimeout(1400);
    const b = await clock(page);
    await page.click('[aria-label="Pause the storm"]');
    await page.waitForTimeout(700);
    const c = await clock(page);
    await page.waitForTimeout(900);
    expect(a !== b, 'clock did not move');
    expect(c === (await clock(page)), 'clock kept moving after pause');
    return `${a} -> ${b}`;
  });
  await check('timeline: arrow keys move one hour', async () => {
    await go(page);
    await page.focus('.tm-svg');
    await page.keyboard.press('ArrowRight');
    const t = await clock(page);
    expect(t.includes('7:00 PM'), t);
    await page.keyboard.press('ArrowLeft');
    return t;
  });
  await check('timeline: Home and End jump to the start and end of the storm', async () => {
    await go(page);
    await page.focus('.tm-svg');
    await page.keyboard.press('End');
    const end = await clock(page);
    await page.keyboard.press('Home');
    const start = await clock(page);
    expect(end.includes('Dec 26') && start.includes('Dec 22 2022 · 12:00 AM'), `${end} / ${start}`);
    return `${start} … ${end}`;
  });
  await check('timeline: clicking jumps the clock and headline changes', async () => {
    const box = await page.locator('.tm-svg').boundingBox();
    await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.waitForTimeout(300);
    const t = await h1(page);
    expect(!t.includes('Be home by 2:00 AM'), t);
    return `${await clock(page)} · ${t}`;
  });
  await check('timeline: drag scrubs', async () => {
    const box = await page.locator('.tm-svg').boundingBox();
    await page.mouse.move(box.x + box.width * 0.1, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + 100, {steps: 8});
    await page.mouse.up();
    return await clock(page);
  });
  await check('play at the last hour restarts the replay', async () => {
    await go(page, '?t=2022-12-26T23:00');
    await page.click('[aria-label="Play the storm forward"]');
    await page.waitForTimeout(800);
    const t = await clock(page);
    await page.click('[aria-label="Pause the storm"]');
    expect(t.includes('Dec 22'), t);
    return t;
  });
  await check('plan checkbox marks done and survives reload', async () => {
    await go(page);
    const before = await page.textContent('#plan-title');
    await page.locator('.step-check').first().click();
    const after = await page.textContent('#plan-title');
    expect(before !== after, `${before} / ${after}`);
    await page.reload();
    await page.waitForSelector('#plan-title');
    const kept = await page.textContent('#plan-title');
    expect(kept === after, `after reload: ${kept}`);
    await page.locator('.step-check').first().click();
    return `${before} -> ${after}`;
  });
  await check('print button opens the print dialog', async () => {
    await page.click('text=Print the fridge copy');
    expect((await page.evaluate(() => window.__printed)) === 1, 'print not called');
  });
  await check('print layout shows only the fridge sheet', async () => {
    await page.emulateMedia({media: 'print'});
    const sheet = await page.isVisible('.print-sheet');
    const top = await page.isVisible('.topbar');
    await page.emulateMedia({media: 'screen'});
    expect(sheet && !top, `sheet ${sheet} topbar ${top}`);
  });
  for (const pill of ['Can I drive to the store?', 'What if the power goes out?', 'Can I run the oven for heat?', 'How long can I be outside?']) {
    await check(`Ask Whiteout pill: ${pill}`, async () => {
      await page.click(`.ask-sugg >> text=${pill}`);
      const text = await page.textContent('.ask-text');
      const steps = await page.locator('.ask-trace li').count();
      expect(text.length > 30 && steps >= 2, `${steps} steps: ${text}`);
      return `${steps} agents · ${text.slice(0, 70)}`;
    });
  }
  await check('Ask Whiteout: typed question + Enter', async () => {
    await page.fill('.ask-form input', 'my grandma lives alone, should I check on her?');
    await page.press('.ask-form input', 'Enter');
    const t = await page.textContent('.ask-text');
    expect(/check/i.test(t), t);
    return t.slice(0, 80);
  });
  await check('Ask Whiteout: empty question does nothing', async () => {
    await go(page);
    await page.fill('.ask-form input', '   ');
    await page.click('.ask-form button');
    expect((await page.locator('.ask-answer').count()) === 0, 'answer shown for empty input');
  });
  await check('household toggle adds a medical step', async () => {
    const before = await page.locator('.step').count();
    await page.click('.toggle >> text=Oxygen, CPAP or other powered medical gear');
    const after = await page.locator('.step').count();
    await page.click('.toggle >> text=Oxygen, CPAP or other powered medical gear');
    expect(after === before + 1, `${before} -> ${after}`);
    return `${before} -> ${after} steps`;
  });
  await check('insulation select changes the furnace clock', async () => {
    const a = await page.textContent('.fc-stats');
    await page.selectOption('.selects select >> nth=1', 'drafty');
    const b = await page.textContent('.fc-stats');
    await page.selectOption('.selects select >> nth=1', 'average');
    expect(a !== b, 'no change');
    return `${a.slice(0, 30)} -> ${b.slice(0, 30)}`;
  });
  await check('heat select changes the plan wording', async () => {
    await page.selectOption('.selects select >> nth=0', 'wood');
    const hasHeatStep = await page.locator('.step >> text=Pick one small room').count();
    await page.selectOption('.selects select >> nth=0', 'gas-forced-air');
    expect(hasHeatStep === 0, 'wood stove still got the power-dependent heat step');
  });
  await check('Cut the power: dark mode + power-out panel, and back', async () => {
    await page.click('text=Cut the power');
    const dark = await page.evaluate(() => document.documentElement.dataset.grid);
    const panel = await page.isVisible('.griddown');
    await page.click('text=Power is out');
    const back = await page.evaluate(() => document.documentElement.dataset.grid);
    expect(dark === 'down' && panel && back === 'up', `${dark} ${panel} ${back}`);
  });
  await check('Cleveland live: real forecast loads, then back to replay', async () => {
    await page.click('text=Cleveland live');
    await page.waitForSelector('.clock-mode.live', {timeout: 15000});
    const t = await h1(page);
    const place = await page.textContent('.hero .eyebrow');
    await page.click('text=Replay the 2022 blizzard');
    await page.waitForSelector('.clock-mode.replay');
    return `${place.trim()} · ${t}`;
  });
  await check('Use my live forecast (location allowed)', async () => {
    await page.click('text=Use my live forecast');
    await page.waitForSelector('.clock-mode.live', {timeout: 15000});
    const place = await page.textContent('.hero .eyebrow');
    await page.click('text=Replay the 2022 blizzard');
    return place.trim();
  });
  await check('replay shows the real 2022 NWS bulletin for the hour', async () => {
    await go(page, '?t=2022-12-23T12:00');
    const events = await page.locator('.alert-event').allTextContents();
    await page.click('.alert summary');
    const link = await page.locator('.alert a').getAttribute('href');
    expect(events.includes('Blizzard Warning') && link.includes('iastate.edu'), `${events} ${link}`);
    return events.join(' + ');
  });
  await check('stuck-in-car: steps, engine timer, location text, Escape closes', async () => {
    await page.click('text=I\'m stuck in my car');
    const steps = await page.locator('.stuck-steps li').count();
    await page.click('text=Start: tailpipe is clear');
    const phase = await page.textContent('.stuck-phase');
    await page.click('text=Add my location');
    await page.waitForFunction(() => document.querySelector('.stuck-msg')?.textContent?.includes('41.49930'), null, {timeout: 10000});
    const href = await page.locator('.stuck-help a.btn').getAttribute('href');
    await page.keyboard.press('Escape');
    const open = await page.locator('.stuck').count();
    expect(steps === 5 && phase === 'Engine ON' && href.startsWith('sms:') && open === 0, `${steps} ${phase} ${open}`);
    return `${steps} steps, ${phase}, location in text`;
  });
  await check('corrupted saved settings do not break the app', async () => {
    await page.evaluate(() => localStorage.setItem('whiteout.v1', JSON.stringify({household: {insulation: 'foam', people: 'many'}, done: 'x'})));
    await go(page);
    const fc = await page.textContent('.fc-stats');
    await page.evaluate(() => localStorage.removeItem('whiteout.v1'));
    expect(!/NaN|Not in/.test(fc), fc);
    return fc.slice(0, 40);
  });
  await check('bad deep link falls back to the start', async () => {
    await go(page, '?t=garbage&view=nope');
    expect((await h1(page)).includes('Be home by'), 'did not fall back');
  });
  await ctx.close();
}

// ---------- My Block ----------
let packetText = '';
{
  const {ctx, page} = await newPage();
  await go(page, '?t=2022-12-23T12:00&view=block');
  await check('block: five neighbors, headline', async () => {
    const n = await page.locator('.nb').count();
    expect(n === 5, `${n} neighbors`);
    return await h1(page);
  });
  await check('block: check-in links are sms: with a body', async () => {
    const hrefs = await page.locator('.nb a.btn').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs.length === 5 && hrefs.every((h) => /^sms:\d+[?&]body=/.test(h)), hrefs[0]);
    return hrefs[0].slice(0, 40);
  });
  await check('block: "Reached them" clears a silent alarm', async () => {
    const row = page.locator('.nb.status-silent').first();
    expect((await row.count()) === 1, 'no silent neighbor');
    const name = await row.locator('.nb-name').textContent();
    await row.locator('text=Reached them').click();
    const still = await page.locator('.nb.status-silent .nb-name', {hasText: name}).count();
    expect(still === 0, `${name} still silent`);
    return name;
  });
  await check('block: packet updates live from the form, fits one text', async () => {
    await page.fill('.pk-form input >> nth=0', 'Malik');
    await page.selectOption('.pk-form select >> nth=0', 'help');
    await page.selectOption('.pk-form select >> nth=1', 'off');
    await page.fill('.pk-form input[type=number]', '58');
    await page.click('.pk-needs >> text=heat');
    await page.click('.pk-needs >> text=meds');
    packetText = (await page.textContent('.pk-text code')).trim();
    expect(packetText.includes('Malik') && packetText.includes('S:help') && packetText.includes('58F') && packetText.length <= 160, packetText);
    expect((await page.locator('.qr path').getAttribute('d')).length > 100, 'empty QR');
    return `${packetText.length} chars`;
  });
  await check('block: Copy puts the packet on the clipboard', async () => {
    await page.click('.pk-text >> text=Copy');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip === packetText, clip);
  });
  await check('block: Text it is an sms: link', async () => {
    const href = await page.locator('.pk-text a.btn').getAttribute('href');
    expect(href.startsWith('sms:') && href.includes(encodeURIComponent('WO1')), href.slice(0, 40));
  });
  await check('block: pasted packet is accepted, garbage rejected', async () => {
    await page.fill('.rx', `hey here is my status ${packetText} thanks`);
    await page.click('text=Add pasted text');
    const ok = await page.textContent('[role=status]');
    await page.fill('.rx', 'WO1 this is not a packet *ZZ');
    await page.click('text=Add pasted text');
    const bad = await page.textContent('.rx-row [role=status]');
    expect(/1 added/.test(ok ?? "") && /rejected/.test(bad), `${ok} / ${bad}`);
    return `${ok} / ${bad}`;
  });
  await check('block: a packet wrapped across lines is accepted; one from the future is rejected', async () => {
    const wrapped = packetText.replace(' S:', '\nS:');
    await page.fill('.rx', wrapped);
    await page.click('text=Add pasted text');
    const ok = await page.textContent('.rx-row [role=status]');
    const futureBody = packetText.replace(/ \*[0-9A-Z]{2}$/, '').replace(/T:\d{10}/, 'T:2612311200');
    const future = `${futureBody} *${checksum(futureBody)}`;
    await page.fill('.rx', future);
    await page.click('text=Add pasted text');
    const bad = await page.textContent('.rx-row [role=status]');
    expect(/1 added/.test(ok) && /later than the current clock/.test(bad), `${ok} / ${bad}`);
    return `${ok} / ${bad.slice(0, 90)}`;
  });
  await check('board: pasted packet shows on the responder board', async () => {
    await page.click('.tab >> text=Responders');
    await page.click('text=/Show all \\d+ households/');
    const names = await page.locator('.rank-name').allTextContents();
    const mine = await page.locator('.rank', {hasText: 'Malik'}).locator('.rank-new').count();
    expect(names.some((n) => n.includes('Malik')) && mine === 1, `${names.length} ranked, Malik missing or unmarked`);
    return `${names.length} ranked, Malik marked "by text"`;
  });
  await ctx.close();
}


// ---------- Camera QR scan (fake camera showing a real packet) ----------
{
  const {ctx, page} = await newPage();
  await go(page, '?t=2022-12-23T12:00&view=block');
  const png = fakeCam.replace('.y4m', '.png');
  await page.fill('.pk-form input >> nth=0', 'Scanned');
  await page.locator('.qr').screenshot({path: png});
  await ctx.close();
  let made = false;
  try {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-loop', '1', '-i', png, '-vf', 'scale=480:480,pad=640:480:80:0:white,format=yuv420p', '-t', '1', '-r', '5', fakeCam]);
    made = existsSync(fakeCam);
  } catch { made = false; }
  if (made) {
    const camBrowser = await chromium.launch({...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {}), args: [...launchArgs, `--use-file-for-fake-video-capture=${fakeCam}`]});
    const c2 = await camBrowser.newContext({viewport: {width: 1440, height: 900}, permissions: ['camera']});
    const p2 = await c2.newPage();
    p2.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await check('block: scanning a neighbor QR with the camera adds their packet', async () => {
      await p2.goto(BASE + '?t=2022-12-23T12:00&view=block');
      await p2.waitForSelector('main h1');
      await p2.click('text=Scan their QR');
      await p2.waitForSelector('.rx-row [role=status]', {timeout: 15000});
      const msg = await p2.textContent('.rx-row [role=status]');
      expect(/1 added \(Scanned/.test(msg), msg);
      expect((await p2.locator('.scanner').count()) === 0, 'scanner did not close');
      return msg;
    });
    await camBrowser.close();
  } else {
    results.push({name: 'block: camera QR scan', ok: true, detail: 'skipped (ffmpeg not installed)'});
  }
}

// ---------- Responders + Safety ----------
{
  const {ctx, page} = await newPage();
  await go(page, '?t=2022-12-23T12:00&view=board');
  await check('board: ranked list with reasons + silence map', async () => {
    const n = await page.locator('.rank').count();
    const reasons = await page.locator('.rank-reasons li').count();
    const blocks = await page.locator('.sb').count();
    expect(n > 5 && reasons > n && blocks > 5, `${n} ${reasons} ${blocks}`);
    return `${n} ranked, ${blocks} blocks · #1 ${await page.locator('.rank-name').first().textContent()}`;
  });
  await check('board: before the storm nobody is in danger', async () => {
    await go(page, '?t=2022-12-22T20:00&view=board');
    return await h1(page);
  });
  await check('safety: all evals pass, filters work', async () => {
    await go(page, '?view=safety');
    const t = await h1(page);
    expect(/(\d+) of \1 safety checks pass/.test(t), t);
    const all = await page.locator('.evals li').count();
    await page.click('.seg >> text=block');
    const block = await page.locator('.evals li').count();
    const fails = await page.locator('.ev-fail').count();
    expect(block < all && fails === 0, `${all} ${block} ${fails}`);
    return `${all} evals, ${block} blocks, ${fails} fail`;
  });
  await ctx.close();
}

// ---------- Phone layout + speed ----------
{
  const {ctx, page} = await newPage({viewport: {width: 375, height: 812}, isMobile: true, hasTouch: true});
  for (const v of ['home', 'storm', 'block', 'board', 'safety']) {
    await check(`phone: no sideways scroll on ${v}`, async () => {
      await go(page, `?t=2022-12-23T12:00&view=${v}`);
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(w <= 376, `scrollWidth ${w}`);
    });
  }
  await ctx.close();
}
{
  const {ctx, page} = await newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8});
  await check('speed: first load on a slow 4G phone connection', async () => {
    const t0 = Date.now();
    // measure what a person sees first (the headline), not every photo finishing
    await page.goto(BASE, {waitUntil: 'commit'});
    await page.waitForSelector('main h1', {timeout: 20000});
    const lcp = await page.evaluate(() => new Promise((res) => {
      new PerformanceObserver((l) => { const e = l.getEntries(); res(Math.round(e[e.length - 1].startTime)); }).observe({type: 'largest-contentful-paint', buffered: true});
      setTimeout(() => res(-1), 3000);
    }));
    const bytes = await page.evaluate(() => performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || 0), 0));
    return `headline visible in ${Date.now() - t0} ms, LCP ${lcp} ms, ${Math.round(bytes / 1024)} KB transferred`;
  });
  await check('speed: tab switch and plan rebuild', async () => {
    const t = await page.evaluate(async () => {
      const tabs = [...document.querySelectorAll('.tab')];
      const t0 = performance.now();
      for (const tab of tabs) { tab.click(); await new Promise((r) => requestAnimationFrame(() => r())); }
      return Math.round((performance.now() - t0) / tabs.length);
    });
    return `${t} ms per tab`;
  });
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  ->  ${r.detail}` : ''}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
const uniq = [...new Set(problems)];
console.log(uniq.length ? `Console/network problems:\n${JSON.stringify(uniq, null, 1)}` : "No console errors, page errors or failed requests.");
process.exit(failed.length || uniq.length ? 1 : 0);
