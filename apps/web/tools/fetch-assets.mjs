// Downloads CC0 source assets, writes optimized runtime files and a provenance register.
import { mkdir, writeFile, stat, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, resample, simplify, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';

const TEXTURES = ['granite_tile_03', 'painted_plaster_wall', 'yellow_plaster', 'long_white_tiles', 'concrete_floor_worn_001', 'corrugated_iron_02'];
const MODELS = ['ceiling_fan', 'plastic_monobloc_chair_01', 'painted_wooden_bench', 'mounted_fluorescent_lights', 'metal_trash_can', 'vintage_suitcase', 'CoffeeCart_01', 'wall_clock'];
const STATION = 'https://locations.vinish.dev/railway-station-platforms/railway-station-platforms.glb';

async function get(url, file) {
  try { return await readFile(file); } catch {}
  const r = await fetch(url, { headers: { 'user-agent': 'asset-fetch-script' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, buf);
  return buf;
}
const json = async (url) => (await fetch(url, { headers: { 'user-agent': 'asset-fetch-script' } })).json();

await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const register = [];
const record = (id, url, creator, sourceBytes, runtimeBytes, extra = {}) =>
  register.push({ id, url, creator, license: 'CC0-1.0', attributionRequired: false, sourceBytes, runtimeBytes, ...extra });

async function texture(id) {
  const files = await json(`https://api.polyhaven.com/files/${id}`);
  let src = 0, out = 0;
  for (const [key, name] of [['Diffuse', 'color'], ['nor_gl', 'normal'], ['arm', 'arm']]) {
    const buf = await get(files[key]['1k'].jpg.url, `.source/tex/${id}_${name}.jpg`);
    const dest = `public/assets/tex/${id}_${name}.webp`;
    await sharp(buf).webp({ quality: name === 'normal' ? 90 : 80 }).toFile(dest);
    src += buf.length; out += (await stat(dest)).size;
  }
  record(id, `https://polyhaven.com/a/${id}`, 'Poly Haven', src, out, { textureResolution: '1k', modification: 'WebP re-encode' });
}

async function optimize(input, dest, { ratio, clips } = {}) {
  const doc = await io.read(input);
  if (clips) for (const a of doc.getRoot().listAnimations()) if (!clips.includes(a.getName())) a.dispose();
  const steps = [dedup(), weld()];
  if (ratio) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 }));
  steps.push(resample(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512] }), meshopt({ encoder: MeshoptEncoder }));
  await doc.transform(...steps);
  await io.write(dest, doc);
  return doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
}

async function model(id) {
  const g = (await json(`https://api.polyhaven.com/files/${id}`)).gltf['1k'].gltf;
  const dir = `.source/models/${id}`;
  let src = (await get(g.url, join(dir, `${id}.gltf`))).length;
  for (const [rel, f] of Object.entries(g.include)) src += (await get(f.url, join(dir, rel))).length;
  const dest = `public/assets/models/${id}.glb`;
  const triangles = await optimize(join(dir, `${id}.gltf`), dest, { ratio: 0.5 });
  record(id, `https://polyhaven.com/a/${id}`, 'Poly Haven', src, (await stat(dest)).size, { triangles, textureResolution: '512', modification: 'weld, simplify, WebP 512, Meshopt' });
}

async function station() {
  const src = await get(STATION, '.source/station/vinish.glb');
  const dest = 'public/assets/models/station-base.glb';
  await mkdir('public/assets/models', { recursive: true });
  // Node names are kept: the runtime selects, hides and animates parts by name.
  const doc = await io.read('.source/station/vinish.glb');
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder }));
  await io.write(dest, doc);
  register.push({ id: 'station-base', url: 'https://vinish.dev/free-3d-models/transport-scenes/railway-station-platforms', creator: 'vinish.dev', license: 'CC-BY-4.0', attributionRequired: true, credit: '"Railway Station Platforms" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0', sourceBytes: src.length, runtimeBytes: (await stat(dest)).size, modification: 'Meshopt; at runtime the station building is replaced, materials retextured and recoloured, one train animated' });
}

async function sky() {
  const id = 'kloofendal_48d_partly_cloudy_puresky';
  const files = await json(`https://api.polyhaven.com/files/${id}`);
  const buf = await get(files.hdri['1k'].hdr.url, `.source/sky/${id}.hdr`);
  await writeFile('public/assets/sky.hdr', buf);
  record(id, `https://polyhaven.com/a/${id}`, 'Poly Haven', buf.length, buf.length, { modification: 'none, 1k HDR' });
}

await mkdir('public/assets/tex', { recursive: true });
await mkdir('public/assets/models', { recursive: true });
await Promise.all([...TEXTURES.map(texture), ...MODELS.map(model), station(), sky()]);
register.sort((a, b) => a.id.localeCompare(b.id));
await writeFile('asset-register.json', JSON.stringify(register, null, 2) + '\n');
const sum = (k) => (register.reduce((n, r) => n + r[k], 0) / 1e6).toFixed(2);
console.log(`${register.length} assets, source ${sum('sourceBytes')} MB, runtime ${sum('runtimeBytes')} MB`);
for (const r of register) console.log(r.id, (r.runtimeBytes / 1024).toFixed(0) + 'KB', r.triangles ? Math.round(r.triangles) + ' tris' : '');
