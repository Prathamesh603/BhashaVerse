import * as THREE from 'three/webgpu';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const HEIGHT: Record<string, number> = { f: 1.64, m: 1.74 };
export type Clip = 'idle' | 'walk' | 'talk' | 'sit' | 'wave' | 'look';

/** Loads each avatar once; every instance shares its geometry, textures and the clip library. */
export async function loadCast(loader: GLTFLoader, names: string[]) {
  const [library, ...avatars] = await Promise.all(['clips', ...new Set(names)].map((n) => loader.loadAsync(`${import.meta.env.BASE_URL}assets/chars/${n}.glb`)));
  const byName = new Map<string, GLTF>([...new Set(names)].map((n, i) => [n, avatars[i]]));
  return {
    create(name: string, clip: Clip) {
      const gltf = byName.get(name);
      if (!gltf) throw new Error(`Unknown avatar ${name}`);
      return new Character(gltf, library.animations, name.includes('Female') ? 'f' : 'm', clip);
    },
  };
}

export class Character {
  readonly model = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private current?: THREE.AnimationAction;
  private clip = '';
  private pending = 0;
  private meshes: THREE.Mesh[] = [];
  constructor(gltf: GLTF, private clips: THREE.AnimationClip[], private gender: 'f' | 'm', clip: Clip) {
    const body = SkeletonUtils.clone(gltf.scene);
    body.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(body, true);
    const scale = HEIGHT[gender] / (box.max.y - box.min.y);
    body.scale.multiplyScalar(scale);
    body.position.y = -box.min.y * scale;
    body.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const skinned = o as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh) {
        // A padded bind-pose sphere lets off-screen people be culled without popping during animation.
        skinned.computeBoundingSphere();
        skinned.boundingSphere!.radius *= 1.6;
      }
      if (mesh.isMesh) this.meshes.push(mesh);
    });
    this.model.add(body);
    this.mixer = new THREE.AnimationMixer(body);
    this.play(clip);
    this.mixer.update(Math.random() * 3); // de-synchronise the crowd
  }
  play(name: Clip, speed = 1) {
    if (this.current) this.current.timeScale = speed;
    if (name === this.clip) return;
    const clip = THREE.AnimationClip.findByName(this.clips, `${this.gender}_${name}`);
    if (!clip) return;
    const next = this.mixer.clipAction(clip).reset().fadeIn(0.2);
    next.timeScale = speed;
    this.current?.fadeOut(0.2);
    next.play();
    this.current = next;
    this.clip = name;
  }
  /** Far people are hidden or animated less often. */
  update(dt: number, distance = 0) {
    this.model.visible = distance < 55;
    for (const mesh of this.meshes) mesh.castShadow = distance < 12;
    this.pending += dt;
    if (distance > 30 && this.pending < 0.12) return;
    if (this.model.visible) this.mixer.update(this.pending);
    this.pending = 0;
  }
}
