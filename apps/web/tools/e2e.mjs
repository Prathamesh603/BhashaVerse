// Real-browser test: spawn, walk to every required area, interact, then screenshots and frame times.
// Usage: node tools/e2e.mjs [route|webgpu|webgl ...]   (default: all)
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2).filter((a) => a !== '--headed');
const which = args.length ? args : ['route', 'webgpu', 'webgl'];
await mkdir('results', { recursive: true });

const ROUTE = [
  ['information desk', [[0, 29], [7, 27.6]]],
  ['ticket counter', [[0, 29], [-15, 27]]],
  ['food stall', [[-9, 31.5]]],
  ['waiting hall', [[13, 27.5], [15, 27.5]]],
  ['forecourt', [[2, 30], [0, 34], [0, 40]]],
  ['platform 1', [[0, 33], [0, 21], [18, 19.5], [18, 15]]],
  ['footbridge foot', [[27, 12], [34, 11.6], [54.5, 11.6], [54.5, 13.8]]],
  ['footbridge deck', [[40, 13.8]]],
  ['platform 2', [[40, -2], [54.5, -2], [54.5, 0.6], [44, 0.6]]],
  ['platform 3', [[34, 0.4], [30, -4.5], [10, -4.5]]],
];
// [x, y, z, yaw, pitch]
const VIEWS = {
  desk: [6.2, 5.15, 28.2, 0.25, -0.08],
  spawn: [0, 5.2, 28, 0, 0], concourse: [12, 6.5, 33, 0.95, -0.08], tickets: [-7, 5.4, 27, 1.57, 0],
  platform1: [-24, 5.4, 13.5, -1.75, 0.02], footbridge: [20, 6.5, 14.5, -1.45, 0.08], forecourt: [-14, 5.4, 48, -0.4, 0.08],
};

async function open(backend, headed) {
  const browser = await chromium.launch({ channel: 'chrome', headless: !headed, args: ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  await page.goto(`http://localhost:4173/?backend=${backend}`);
  await page.waitForFunction(() => window.__game, null, { timeout: 45000 }).catch(() => { throw new Error(`game did not start: ${errors.join(' | ')}`); });
  await page.getByRole('button', { name: 'Enter station' }).click();
  return { browser, page, errors };
}

async function walkTo(page, [x, z]) {
  return page.evaluate(([x, z]) => new Promise((done) => {
    const g = window.__game;
    let best = Infinity, since = performance.now();
    const tick = () => {
      const p = g.position(), d = Math.hypot(x - p.x, z - p.z);
      if (d < best - 0.1) { best = d; since = performance.now(); }
      const stuck = performance.now() - since > 2500;
      if (d < 0.7 || stuck) {
        g.key('KeyW', false); g.key('ShiftLeft', false);
        done({ ok: d < 0.7, at: [p.x, p.y, p.z].map((v) => +v.toFixed(2)) });
        return;
      }
      g.face(x, z); g.key('KeyW', true); g.key('ShiftLeft', d > 2);
      requestAnimationFrame(tick);
    };
    tick();
  }), [x, z]);
}

async function route() {
  const { browser, page, errors } = await open('webgpu', false);
  await page.waitForTimeout(1500);
  const report = { spawn: await page.evaluate(() => ({ at: window.__game.position(), grounded: window.__game.grounded() })), areas: [] };
  for (const [name, points] of ROUTE) {
    let last;
    for (const point of points) {
      last = await walkTo(page, point);
      if (!last.ok) { last.failedAt = point; break; }
    }
    report.areas.push({ name, ...last });
    if (name === 'ticket counter') await page.keyboard.press('KeyE');
    if (name === 'information desk') {
      await page.keyboard.press('KeyE');
      report.dialogue = await page.locator('.dialogue').innerText().catch(() => null);
    }
    if (!last.ok) break;
  }
  report.rehearsalSteps = await page.evaluate(() => window.__game.rehearsal());
  // platform edge must hold, including when jumping at it
  await page.evaluate(() => { window.__game.face(window.__game.position().x, -30); window.__game.key('KeyW', true); window.__game.key('Space', true); });
  await page.waitForTimeout(3000);
  report.edge = await page.evaluate(() => window.__game.position());
  await page.evaluate(() => { window.__game.key('KeyW', false); window.__game.key('Space', false); });
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(500);
  report.afterReset = await page.evaluate(() => window.__game.position());
  await page.screenshot({ path: 'results/third-person.png' });
  report.errors = errors;
  await browser.close();
  return report;
}

async function views(name) {
  // name is "webgpu", "webgl" or "webgl:low"
  const [backend, quality] = name.split(':');
  const { browser, page, errors } = await open(quality ? `${backend}&quality=${quality}` : backend, process.argv.includes('--headed'));
  const report = { ...(await page.evaluate(() => ({ backend: window.__game.backend, loadMs: window.__game.loadMs }))), views: {} };
  for (const [view_name, view] of Object.entries(VIEWS)) {
    await page.addStyleTag({ content: '.screen { display: none !important; }' });
    await page.evaluate((v) => window.__game.view(v), view);
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__game.clearPerf());
    await page.waitForTimeout(2500);
    report.views[view_name] = await page.evaluate(() => window.__game.perf());
    await page.screenshot({ path: `results/${backend}-${quality ?? 'default'}-${view_name}.png` });
  }
  report.gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  report.transferKB = await page.evaluate(() => Math.round(performance.getEntriesByType('resource').reduce((n, e) => n + e.encodedBodySize, 0) / 1024));
  report.errors = errors;
  await browser.close();
  return report;
}

const server = await preview({ preview: { port: 4173, strictPort: true }, logLevel: 'error' });
const out = {};
for (const name of which) {
  try { out[name] = name === 'route' ? await route() : await views(name); }
  catch (e) { out[name] = { failed: e.message.slice(0, 600) }; }
  await writeFile(`results/${name.replace(':', '-')}.json`, JSON.stringify(out[name], null, 2) + '\n');
  console.log(name, JSON.stringify(out[name]));
}
process.exit(0);
