// Proves the built app works with no network: load once (service worker installs),
// cut the network, reload, and check the plan, Ask Whiteout and the responder board.
// Usage: npm run build && npm run preview -- --port 5391 & node scripts/offline-check.mjs
import {chromium} from 'playwright';

const URL = process.env.WHITEOUT_URL ?? 'http://localhost:5391/';
const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {});
const ctx = await browser.newContext();
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(URL);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await ctx.setOffline(true);
await page.reload();

const checks = {
  planLoads: (await page.textContent('h1'))?.includes('Be home by'),
  photoLoadsOffline: await page.evaluate(() => fetch('./scene/house.jpg').then((r) => r.ok && r.headers.get('content-type')?.includes('image')).catch(() => false)),
  sceneRenders: (await page.locator('.home-canvas').screenshot()).length > 60_000,
  guardianBlocksOven: await page.click('.talk-pill >> text=Can I run the oven for heat?').then(() => page.textContent('.talk-verdict')).then((t) => /blocked/i.test(t ?? '')),
  powerCutWorks: await page.click('.home-power').then(() => page.textContent('.home-power')).then((t) => /Power out/i.test(t ?? '')),
  boardRanks: await page.click('text=Responders').then(() => page.isVisible('.board-view h1')),
  noErrors: errors.length === 0,
};
console.log(JSON.stringify(checks, null, 2));
await browser.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
