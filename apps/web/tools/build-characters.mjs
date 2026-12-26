// Builds optimized characters and a shared clip library from Microsoft Rocketbox (MIT).
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { TGALoader } from 'three/examples/jsm/loaders/TGALoader.js';

const RAW = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/HEAD/Assets';
const CAST = ['Adults/Female_Adult_07', 'Adults/Male_Adult_08', 'Professions/Security_Male_01', 'Professions/Chef_Female_01',
  'Adults/Male_Adult_02', 'Adults/Female_Adult_02', 'Professions/Delivery_Male_01', 'Professions/Business_Male_02'];
const CLIPS = { idle: 'idle_neutral_01', walk: 'walk_neutral_01', talk: 'gestic_talk_neutral_01', sit: 'sit_chair_idle_neutral_01', wave: 'wave_01', look: 'idle_look_around_01' };

async function get(url, file) {
  try { return await readFile(file); } catch {}
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  await writeFile(file, buf);
  return buf;
}

async function download(path) {
  const name = path.split('/')[1];
  const dir = `.source/rocketbox/${name}`;
  await mkdir(dir, { recursive: true });
  const fbx = await get(`${RAW}/Avatars/${path}/Export/${name}.fbx`, `${dir}/model.fbx`);
  // Texture prefix (for example "f007") is read from the FBX itself.
  const prefix = fbx.toString('latin1').match(/([fm]\d{3})_body_color/i)?.[1];
  if (!prefix) throw new Error(`No texture prefix in ${name}`);
  let bytes = fbx.length;
  await Promise.all(['body_color', 'body_normal', 'head_color', 'head_normal', 'opacity_color', 'equipment_color', 'equipment_normal'].map(async (map) => {
    let tga;
    try { tga = await get(`${RAW}/Avatars/${path}/Textures/${prefix}_${map}.tga`, `${dir}/${map}.tga`); }
    catch {
      // Some heads ship as variant "_a"; alpha and equipment maps exist only on some outfits.
      if (map.startsWith('head')) tga = await get(`${RAW}/Avatars/${path}/Textures/${prefix}_${map}_a.tga`, `${dir}/${map}.tga`);
      else if (map.startsWith('body')) throw new Error(`Missing ${map} for ${name}`);
      else return;
    }
    bytes += tga.length;
    const img = new TGALoader().parse(tga.buffer.slice(tga.byteOffset, tga.byteOffset + tga.byteLength));
    const channels = img.data.length / (img.width * img.height);
    await sharp(Buffer.from(img.data), { raw: { width: img.width, height: img.height, channels } })
      .resize(map.startsWith('opacity') ? 512 : 1024).png().toFile(`${dir}/${map}.png`);
  }));
  return { name, dir, prefix, bytes, path };
}

const avatars = await Promise.all(CAST.map(download));
await mkdir('.source/rocketbox/clips', { recursive: true });
const clipFiles = await Promise.all(['f', 'm'].flatMap((g) => Object.entries(CLIPS).map(async ([key, file]) => {
  const local = `.source/rocketbox/clips/${g}_${file}.fbx`;
  // walk cycles live in the root-motion folder; the converter strips the travel
  const folder = key === 'walk' ? 'all_animations_max_motextr_xy' : 'all_animations_max_motextr_static';
  await get(`${RAW}/Animations/${folder}/${g}_${file}.max.fbx`, local);
  return [`${g}_${key}`, `/${local}`];
})));

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const server = await createServer({ server: { port: 4190 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto('http://localhost:4190/tools/convert.html');
await page.waitForFunction(() => window.ready);
await mkdir('public/assets/chars', { recursive: true });

async function save(base64, dest) {
  const doc = await io.readBinary(Buffer.from(base64, 'base64'));
  await doc.transform(dedup(), resample(), prune({ keepLeaves: true }), textureCompress({ encoder: sharp, targetFormat: 'webp' }), meshopt({ encoder: MeshoptEncoder }));
  await io.write(dest, doc);
  return (await stat(dest)).size;
}

const register = [];
const entry = (id, url, sourceBytes, runtimeBytes, modification) =>
  register.push({ id, url, creator: 'Microsoft (Rocketbox)', license: 'MIT', attributionRequired: true, credit: 'Microsoft Rocketbox Avatar Library, MIT License, Copyright (c) Microsoft Corporation', sourceBytes, runtimeBytes, modification });
for (const a of avatars) {
  const data = await page.evaluate(([d]) => window.avatar(d), [`/${a.dir}`]);
  const size = await save(data, `public/assets/chars/${a.name}.glb`);
  entry(a.name, `https://github.com/microsoft/Microsoft-Rocketbox/tree/master/Assets/Avatars/${a.path}`, a.bytes, size, 'FBX to glTF, textures 1024 WebP, specular maps dropped, Meshopt');
  console.log(a.name, (size / 1024).toFixed(0) + 'KB');
}
const size = await save(await page.evaluate((f) => window.clips(f), clipFiles), 'public/assets/chars/clips.glb');
entry('rocketbox_clips', 'https://github.com/microsoft/Microsoft-Rocketbox/tree/master/Assets/Animations', 0, size, 'rotations and hip height only, played in place');
console.log('clips', (size / 1024).toFixed(0) + 'KB');
await writeFile('asset-register.characters.json', JSON.stringify(register, null, 2) + '\n');
await browser.close();
await server.close();
process.exit(0);
