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
  const measure = (ms = 4000) => new Promise((done) => {
    let n = 0, start;
    requestAnimationFrame(function f(now) {
      start ??= now;
      if (++n && now - start < ms) return requestAnimationFrame(f);
      done(+((now - start) / (n - 1)).toFixed(1));
    });
  });
  const out = [`pixelRatio ${renderer.getPixelRatio()} canvas ${renderer.domElement.width}x${renderer.domElement.height}`, 'base ' + await measure()];
  const render = renderer.render.bind(renderer);
  renderer.render = () => {}; out.push('no draw ' + await measure()); renderer.render = render;
  const T = window.__bv.THREE;
  const flat = new T.MeshBasicMaterial({ color: 0x888888 });
  const depth = new T.MeshBasicMaterial({ colorWrite: false });
  const solid = []; scene.traverse((o) => { const m = o.material; if (o.isMesh && !o.isInstancedMesh && m && !Array.isArray(m) && !m.transparent && !m.alphaTest && m.isMeshStandardMaterial) solid.push(o); });
  for (let round = 0; round < 2; round++) {
    out.push('plain ' + await measure(3000));
    const extra = solid.map((o) => { const c = new T.Mesh(o.geometry, depth); c.renderOrder = -5; c.matrixAutoUpdate = false; o.updateWorldMatrix(true, false); c.matrix.copy(o.matrixWorld); c.visible = o.visible; scene.add(c); return c; });
    out.push(`depth prepass (${extra.length}) ` + await measure(3000));
    extra.forEach((c) => scene.remove(c));
  }
  return out.join('\n');
}));
await browser.close();
await server.close();
