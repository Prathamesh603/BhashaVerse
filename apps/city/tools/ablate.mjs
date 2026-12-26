// One page load, then switch features off one at a time at the plaza: node tools/ablate.mjs
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright-core');
const server = await createServer({ server: { port: 4195, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('http://127.0.0.1:4195/?quality=low&dynres=0' + (process.argv[2] ?? ''));
await page.waitForFunction(() => window.__sceneReady === true, null, { timeout: 240000, polling: 500 });
await page.waitForTimeout(12000);
console.log(await page.evaluate(async () => {
  const { renderer, scene } = window.__bv;
  const measure = () => new Promise((done) => {
    let n = 0, start;
    requestAnimationFrame(function f(now) {
      start ??= now;
      if (++n && now - start < 4000) return requestAnimationFrame(f);
      done(+((now - start) / (n - 1)).toFixed(1));
    });
  });
  const out = [`pixelRatio ${renderer.getPixelRatio()} canvas ${renderer.domElement.width}x${renderer.domElement.height}`, 'base ' + await measure()];
  const render = renderer.render.bind(renderer);
  renderer.render = () => {}; out.push('no draw ' + await measure()); renderer.render = render;
  for (const r of [0.6, 0.45]) { renderer.setPixelRatio(r); renderer.setSize(innerWidth, innerHeight); window.__bv.post.setPixelRatio(r); window.__bv.post.setSize(innerWidth, innerHeight); out.push(`pixelRatio ${r} ${await measure()}`); }
  renderer.setPixelRatio(0.8); renderer.setSize(innerWidth, innerHeight); window.__bv.post.setPixelRatio(0.8); window.__bv.post.setSize(innerWidth, innerHeight);
  renderer.render = (sc, cam) => { if (sc !== scene) render(sc, cam); }; out.push('post passes only ' + await measure()); renderer.render = render;
  const saved = []; scene.traverse((o) => { if (o.isMesh) saved.push([o, o.material]); });
  const flat = new window.__bv.THREE.MeshBasicMaterial({ color: 0x888888 });
  for (const [o] of saved) o.material = flat; out.push('flat materials ' + await measure()); for (const [o, m] of saved) o.material = m;
  return out.join('\n');
}));
await browser.close();
await server.close();
