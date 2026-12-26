// Scripted benchmark, 1080p: node tools/bench.mjs [quality ...] [--headed]
// Same spots and camera path every run, so before/after numbers are comparable.
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright-core');
const headed = process.argv.includes('--headed');
const tiers = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const server = await createServer({ server: { port: 4195, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: !headed, args: ['--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const SPOTS = [['plaza', -27, 14, 0], ['street', -27, -30, 0], ['intersection', -27, -79, 90], ['station', -27, 30, 340]];
for (const tier of tiers.length ? tiers : ['']) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const t0 = Date.now();
  await page.goto('http://127.0.0.1:4195/' + (tier ? '?quality=' + tier : '') + (process.env.EXTRA ?? ''));
  await page.waitForFunction(() => window.__sceneReady === true, null, { timeout: 240000, polling: 500 });
  const loadS = (Date.now() - t0) / 1000;
  await page.waitForTimeout(15000); // shader warm-up and dynamic resolution settle
  const info = await page.evaluate(() => ({ gpu: window.__quality.gpu.renderer, tier: window.__quality.tier, msaa: window.__quality.msaa, bloom: window.__quality.bloom, shadow: window.__quality.shadowMap, maxPixels: window.__quality.maxPixels }));
  console.log(JSON.stringify({ headed, loadS, ...info }));
  const run = async (name, x, z, heading, move) => {
    await page.evaluate(([x, z, h]) => window.__bv.controls.teleport(x, z, h, 0), [x, z, heading]);
    await page.waitForTimeout(4000);
    const r = await page.evaluate((move) => new Promise((done) => {
      window.__frameCpu(true);
      const c = window.__bv.controls, t = [], start = performance.now();
      if (move === 'walk') c.keys.add('KeyW');
      let last = start;
      requestAnimationFrame(function f(now) {
        t.push(now - last); last = now;
        if (move === 'rotate') c.yaw += 0.02;
        if (now - start < 8000) return requestAnimationFrame(f);
        c.keys.delete('KeyW');
        t.sort((a, b) => a - b);
        const i = window.__renderInfo();
        done({ fps: +(1000 * t.length / t.reduce((s, v) => s + v, 0)).toFixed(1), p50: +t[t.length >> 1].toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1), cpu50: window.__frameCpu().p50, calls: i.calls, tris: i.triangles, geo: i.geometries, tex: i.textures, scale: i.pixelRatio ?? i.scale, heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6) });
      });
    }), move);
    console.log(name, JSON.stringify(r));
  };
  for (const [name, x, z, h] of SPOTS) await run(name, x, z, h);
  await run('walking', -27, 14, 0, 'walk');
  await run('rotating', -27, 14, 0, 'rotate');
  console.log('errors', JSON.stringify(errors));
  await page.close();
}
await browser.close();
await server.close();
