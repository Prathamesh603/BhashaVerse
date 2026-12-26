// Headless screenshot of the running city near the spawn: node tools/shoot.mjs <out.png>
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright-core');
const server = await createServer({ server: { port: 4195, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:4195/');
await page.waitForTimeout(70000);
await page.screenshot({ path: process.argv[2] });
console.log(JSON.stringify({ errors, pos: await page.evaluate(() => window.__bv.controls.camera?.position.toArray()) }));
await browser.close();
await server.close();
