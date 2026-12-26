import * as THREE from 'three/webgpu';

const textures = new THREE.TextureLoader();
export async function pbr(id: string, tile: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  const [map, normalMap, arm] = await Promise.all(['color', 'normal', 'arm'].map((n) => textures.loadAsync(`${import.meta.env.BASE_URL}assets/tex/${id}_${n}.webp`)));
  for (const t of [map, normalMap, arm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map, normalMap, aoMap: arm, roughnessMap: arm, ...extra });
  m.userData.tile = tile;
  return m;
}

/** Writes box-projected UVs in world metres so any mesh tiles at real-world size. Geometry must be non-indexed. */
export function worldUV(g: THREE.BufferGeometry, tile: number) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv.set([u / tile, v / tile], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export async function createPalette() {
  const [granite, cream, ochre, tiles, concrete, roof] = await Promise.all([
    pbr('granite_tile_03', 2.4), pbr('painted_plaster_wall', 3, { color: 0xfff0d4 }), pbr('yellow_plaster', 3),
    pbr('long_white_tiles', 1.5), pbr('concrete_floor_worn_001', 3), pbr('corrugated_iron_02', 2.5, { metalness: 0.4, side: THREE.DoubleSide }),
  ]);
  const red = new THREE.MeshStandardMaterial({ color: 0x8e2f22, roughness: 0.75 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x2f5d8a, metalness: 0.5, roughness: 0.5 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xbcd8e0, transparent: true, opacity: 0.25, roughness: 0.1 });
  return { granite, cream, ochre, tiles, concrete, roof, red, steel, wood, glass };
}
export type Palette = Awaited<ReturnType<typeof createPalette>>;
