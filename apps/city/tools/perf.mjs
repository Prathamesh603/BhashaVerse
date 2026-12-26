// Median frame time at the spawn, headless, 1080p: node tools/perf.mjs
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright-core');
const server = await createServer({ server: { port: 4195, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('http://127.0.0.1:4195/' + (process.argv[2] ?? ''));
await page.waitForTimeout(75000);
console.log(await page.evaluate(() => new Promise((done) => {
  const t = []; let last = performance.now();
  requestAnimationFrame(function f(now) { t.push(now - last); last = now; if (t.length < 200) requestAnimationFrame(f); else done(`median ${t.sort((a, b) => a - b)[100].toFixed(1)} ms, p95 ${t[190].toFixed(1)} ms`); });
})));
await browser.close();
await server.close();
