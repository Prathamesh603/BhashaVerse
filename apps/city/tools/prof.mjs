// CPU profile at the spawn plus per-feature frame times: node tools/prof.mjs ['?query' ...]
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright-core');
const server = await createServer({ server: { port: 4195, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const median = () => new Promise((done) => {
  const t = []; let last = performance.now();
  requestAnimationFrame(function f(now) { t.push(now - last); last = now; if (t.length < 120) requestAnimationFrame(f); else done(+t.sort((a, b) => a - b)[60].toFixed(1)); });
});
for (const [w, h, q] of [[1920, 1080, ''], [640, 360, '']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto('http://127.0.0.1:4195/' + q);
  await page.waitForTimeout(75000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.start');
  const ms = await page.evaluate(median);
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map();
  profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)));
  const total = [...self.values()].reduce((a, b) => a + b, 0);
  console.log(w + 'x' + h, q, 'median', ms);
  console.log(profile.nodes.map((n) => [self.get(n.id) ?? 0, n.callFrame]).sort((a, b) => b[0] - a[0]).slice(0, 12)
    .map(([t, f]) => `${(100 * t / total).toFixed(0)}% ${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber}`).join('\n'));
  await page.close();
}
await browser.close();
await server.close();
