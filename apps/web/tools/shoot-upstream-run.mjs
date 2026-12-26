// Serves a third-party checkout with vite for one screenshot, then stops. Usage: node tools/shoot-upstream-run.mjs <repoDir> <out.png>
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
const [root, out] = process.argv.slice(2);
const server = await createServer({ root, configFile: false, base: './', server: { port: 4195, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const child = spawn(process.execPath, ['tools/shoot-upstream.mjs', 'http://127.0.0.1:4195/', out], { stdio: 'inherit' });
child.on('exit', async (code) => { await server.close(); process.exit(code ?? 1); });
