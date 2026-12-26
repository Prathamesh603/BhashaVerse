// Headless screenshots of a running third-party demo. Usage: node tools/shoot-upstream.mjs <url> <out.png>
import { chromium } from 'playwright-core';
const [url, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
const started = Date.now();
await page.goto(url);
await page.waitForTimeout(70000);
for (const key of ['Enter', 'Space']) await page.keyboard.press(key);
await page.mouse.click(800, 450);
await page.waitForTimeout(8000);
await page.screenshot({ path: out });
console.log(JSON.stringify({ seconds: (Date.now() - started) / 1000, title: await page.title(), text: (await page.innerText('body')).slice(0, 300), errors }));
await browser.close();
