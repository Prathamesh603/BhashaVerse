// One launch for the whole game: node apps/game.mjs [dev|build|preview]
// City zone is served at /, station zone at /station/, on one URL.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const city = path.join(here, 'city');
const web = path.join(here, 'web');
// each zone keeps its own Vite and three.js install
const viteOf = (dir) => import(pathToFileURL(createRequire(path.join(dir, 'package.json')).resolve('vite')).href);
const [cityVite, webVite] = await Promise.all([viteOf(city), viteOf(web)]);
const cityOut = path.join(city, 'dist');
const station = { root: web, base: '/station/', build: { outDir: path.join(cityOut, 'station'), emptyOutDir: true } };
const mode = process.argv[2] ?? 'dev';

if (mode === 'build') {
  await cityVite.build({ root: city, base: '/' });
  await webVite.build(station);
} else if (mode === 'preview') {
  const server = await cityVite.preview({ root: city, base: '/', preview: { port: 5173, strictPort: true } });
  server.printUrls();
} else {
  const inner = await webVite.createServer({ ...station, server: { port: 5175, strictPort: true, fs: { allow: [here] }, hmr: { port: 5176 } } });
  await inner.listen();
  const outer = await cityVite.createServer({ root: city, server: { port: 5173, strictPort: true, fs: { allow: [here] }, proxy: { '/station': 'http://localhost:5175' } } });
  await outer.listen();
  outer.printUrls();
}
