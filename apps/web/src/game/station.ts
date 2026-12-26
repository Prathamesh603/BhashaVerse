import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { worldUV, type Palette } from './materials';
import layout from '../content/station.json';

const FLOOR = 3.5; // platform and concourse height in the base model
const TRAIN = /^Regional_Car/;

/** Copies an attribute to plain floats (the source file uses quantised attributes). */
function floats(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
  return new THREE.BufferAttribute(out, 3);
}

export async function buildStation(scene: THREE.Scene, world: RAPIER.World, loader: GLTFLoader, mat: Palette) {
  const staticParts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const retexture: Record<string, THREE.MeshStandardMaterial> = {
    Plaza_Stone: mat.granite, Plat_Top: mat.concrete, Plat_Wall: mat.concrete, Pavement: mat.concrete,
    Brick_Plain: mat.cream, RS_Brick: mat.cream, Hall_Stone: mat.cream, Roof_Flat_Grey: mat.roof, TS_Roof_Sheet: mat.roof,
  };
  const trimesh = (g: THREE.BufferGeometry) => {
    const vertices = g.attributes.position.array as Float32Array;
    const indices = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i);
    world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
  };
  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.MeshStandardMaterial | null, collide = true) => {
    if (collide) world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z));
    if (!material) return;
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, z);
    worldUV(g, material.userData.tile ?? 1);
    let list = staticParts.get(material);
    if (!list) staticParts.set(material, (list = []));
    list.push(g);
  };

  // ---------- base station model ----------
  const base = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/models/station-base.glb`);
  base.scene.updateMatrixWorld(true);
  const train = new THREE.Group();
  const meshes: { mesh: THREE.Mesh; owner: string }[] = [];
  const roots = base.scene.children.length === 1 ? base.scene.children[0].children : base.scene.children;
  for (const root of roots) {
    if (/^Station_Building/.test(root.name)) continue; // replaced by the walkable concourse below
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push({ mesh: o as THREE.Mesh, owner: root.name }); });
  }
  for (const { mesh, owner } of meshes) {
    const source = mesh.material as THREE.MeshStandardMaterial;
    const material = retexture[source.name] ?? source;
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', floats(mesh.geometry.attributes.position));
    g.setIndex(mesh.geometry.index);
    g = g.index ? g.toNonIndexed() : g;
    g.applyMatrix4(mesh.matrixWorld);
    if (material.userData.tile) worldUV(g, material.userData.tile);
    else {
      g.computeVertexNormals();
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    if (TRAIN.test(owner)) {
      const part = new THREE.Mesh(g, material);
      part.castShadow = true;
      train.add(part);
      continue; // moving scenery: platform railings keep players away from it
    }
    let list = staticParts.get(material);
    if (!list) staticParts.set(material, (list = []));
    list.push(g);
    if (!/^(Tree|Street_Tree)/.test(owner)) trimesh(g);
  }
  scene.add(train);

  // ---------- walkable concourse (x -25..25, z 18..36) ----------
  const H = 6, top = FLOOR + H;
  solid(0, FLOOR - 0.14, 27, 50, 0.3, 18, mat.granite);
  const wall = (x: number, z: number, w: number, d: number) => {
    solid(x, FLOOR + H / 2, z, w, H, d, mat.cream);
    solid(x, FLOOR + 0.6, z, w + 0.06, 1.2, d + 0.06, mat.tiles, false);
    solid(x, top - 0.15, z, w + 0.1, 0.3, d + 0.1, mat.red, false);
  };
  // north wall: central opening to the ticket barriers and two side doors
  for (const [a, b] of [[-25, -20], [-16, -6], [6, 16], [20, 25]]) wall((a + b) / 2, 18.15, b - a, 0.3);
  // south facade: main entrance
  for (const [a, b] of [[-25, -4], [4, 25]]) wall((a + b) / 2, 35.85, b - a, 0.3);
  for (const x of [-24.85, 24.85]) wall(x, 27, 0.3, 18);
  for (const z of [18.15, 35.85]) solid(0, top - 0.6, z, 50, 1.2, 0.34, mat.cream, false);
  for (const x of [-4.2, 4.2]) solid(x, FLOOR + 2.4, 36.1, 0.5, 4.8, 0.5, mat.red);
  solid(0, top + 0.3, 36, 51, 0.6, 1, mat.red, false);
  // roof with a central skylight
  for (const x of [-15, 15]) solid(x, top + 0.05, 27, 21, 0.12, 18.4, mat.roof, false);
  for (let x = -24; x <= 24; x += 6) solid(x, top - 0.1, 27, 0.2, 0.25, 18, mat.steel, false);
  for (const x of [-11, 11]) for (const z of [23, 31]) solid(x, FLOOR + H / 2, z, 0.45, H, 0.45, mat.steel);
  // ticket counters
  for (const z of [23, 27, 31]) {
    solid(-17, FLOOR + 0.55, z, 1, 1.1, 3, mat.tiles);
    solid(-16.9, FLOOR + 1.14, z, 1.3, 0.08, 3.1, mat.granite, false);
    solid(-17.3, FLOOR + 2.1, z, 0.06, 1.8, 3, mat.glass);
  }
  for (const z of [21.2, 25, 29, 32.8]) solid(-17, FLOOR + 1.6, z, 0.9, 3.2, 1, mat.ochre);
  solid(-17, FLOOR + 3.45, 27, 0.9, 0.5, 12.6, mat.red, false);
  // information desk and food stalls
  solid(7, FLOOR + 0.55, 26, 3, 1.1, 0.7, mat.wood);
  solid(7, FLOOR + 1.14, 26.05, 3.3, 0.08, 0.95, mat.granite, false);
  for (const x of [-9, 9]) {
    solid(x, FLOOR + 0.55, 33.4, 4, 1.1, 0.8, mat.wood);
    solid(x, FLOOR + 1.13, 33.4, 4.2, 0.07, 1, mat.steel, false);
    for (const dx of [-2, 2]) solid(x + dx, FLOOR + 1.7, 33.2, 0.1, 3.4, 0.1, mat.steel);
    solid(x, FLOOR + 3.4, 33.9, 4.6, 0.12, 2.2, mat.red, false);
  }

  // ---------- safety railings along platform edges ----------
  const railing = (x0: number, x1: number, z: number) => {
    solid((x0 + x1) / 2, FLOOR + 0.75, z, x1 - x0, 1.5, 0.12, null);
    for (const y of [0.55, 1.05]) solid((x0 + x1) / 2, FLOOR + y, z, x1 - x0, 0.07, 0.07, mat.steel, false);
    for (let x = x0; x <= x1; x += 2.5) solid(x, FLOOR + 0.55, z, 0.09, 1.1, 0.09, mat.steel, false);
  };
  railing(-62, 62, 10.65);
  railing(-62, 62, 1.55);
  railing(-62, 62, -6.55);
  for (const x of [-62, 62]) for (const [z0, z1] of [[10.6, 18], [-6.6, 1.6]]) solid(x, FLOOR + 0.75, (z0 + z1) / 2, 0.15, 1.5, z1 - z0, mat.steel);
  // platform 1 outer edge beside the concourse, and the forecourt kerb
  for (const [a, b] of [[-62, -25], [25, 62]]) railing(a, b, 17.9);
  railing(-40, 40, 44);
  for (const x of [-40, 40]) solid(x, FLOOR + 0.75, 31, 0.12, 1.5, 26, null);

  for (const [material, list] of staticParts) {
    const merged = mergeGeometries(list);
    if (!merged) throw new Error(`Could not merge ${material.name}`);
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const rotateBoards = await addSigns(scene);
  const fans = await addProps(scene, world, loader);

  const spin = new THREE.Matrix4();
  let clock = 0, angle = 0, boardAge = 0;
  return {
    update(dt: number) {
      if ((boardAge += dt) > 12) { boardAge = 0; rotateBoards(); }
      clock = (clock + dt) % 60;
      // platform 3 train: waits, departs, returns from the other end
      const t = clock < 30 ? 0 : clock - 30;
      train.position.x = t === 0 ? 0 : t < 15 ? 0.6 * t * t : -0.6 * (30 - t) * (30 - t);
      angle += dt * 5;
      spin.makeRotationY(angle);
      for (const fan of fans) {
        fan.matrices.forEach((m, i) => fan.mesh.setMatrixAt(i, m.clone().multiply(spin).multiply(fan.local)));
        fan.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

async function addSigns(scene: THREE.Scene) {
  await Promise.all([
    document.fonts.load('700 64px "Noto Sans Kannada"', 'ಕ'),
    document.fonts.load('700 64px "Noto Sans Devanagari"', 'क'),
    document.fonts.load('700 64px "Noto Sans"'),
  ]);
  const boards: (() => void)[] = [];
  for (const s of layout.signs) {
    const w = s.w || 4.5, h = s.h || 1.8;
    const canvas = document.createElement('canvas');
    canvas.width = 1536;
    canvas.height = Math.round((1536 * h) / w);
    const c = canvas.getContext('2d')!;
    const rows = [...s.text];
    const draw = () => {
      c.fillStyle = s.board ? '#0d1117' : '#f4c20d';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = s.board ? '#ffb347' : '#111';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const row = canvas.height / rows.length;
      rows.forEach((line, i) => {
        c.font = `700 ${Math.floor(row * 0.6)}px "Noto Sans Kannada", "Noto Sans Devanagari", "Noto Sans"`;
        c.fillText(line, 768, row * (i + 0.52), 1480);
      });
    };
    draw();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    if (s.board) boards.push(() => { rows.push(...rows.splice(1, 1)); draw(); map.needsUpdate = true; });
    const material = new THREE.MeshBasicMaterial({ map, toneMapped: false });
    const geometry = new THREE.PlaneGeometry(w, h);
    for (const turn of s.double ? [0, Math.PI] : [0]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(s.pos[0], s.pos[1], s.pos[2]);
      mesh.rotation.y = s.rotationY + turn;
      mesh.translateZ(0.02);
      scene.add(mesh);
    }
  }
  return () => boards.forEach((b) => b());
}

async function addProps(scene: THREE.Scene, world: RAPIER.World, loader: GLTFLoader) {
  type Spot = [number, number, number, number];
  const props = layout.props as unknown as Record<string, { spots: Spot[]; solid?: boolean; hang?: boolean; anchor?: 'centre' }>;
  const fans: { mesh: THREE.InstancedMesh; matrices: THREE.Matrix4[]; local: THREE.Matrix4 }[] = [];
  await Promise.all(Object.entries(props).map(async ([id, { spots, solid, hang, anchor }]) => {
    const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/models/${id}.glb`);
    gltf.scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const size = bounds.getSize(new THREE.Vector3());
    const lift = anchor === 'centre' ? 0 : hang ? -bounds.max.y : -bounds.min.y;
    const matrices = spots.map(([x, y, z, r]) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y + lift, z), new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, r), new THREE.Vector3(1, 1, 1)));
    gltf.scene.traverse((o) => {
      const part = o as THREE.Mesh;
      if (!part.isMesh) return;
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, spots.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m.clone().multiply(part.matrixWorld)));
      mesh.castShadow = !hang;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);
      if (id === 'ceiling_fan') fans.push({ mesh, matrices, local: part.matrixWorld.clone() });
    });
    if (solid) for (const [x, y, z, r] of spots) {
      const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
      world.createCollider(RAPIER.ColliderDesc.cuboid((size.x * c + size.z * s) / 2, size.y / 2, (size.x * s + size.z * c) / 2).setTranslation(x, y + size.y / 2, z));
    }
  }));
  return fans;
}
