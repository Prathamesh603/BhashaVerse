import * as session from '../../../shared/session.js';
import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { StationAudio } from './audio';
import { loadCast } from './characters';
import crowd from '../content/crowd.json';
import rehearsal from '../content/rehearsal.json';
import { createPalette } from './materials';
import { buildStation } from './station';
import { store, type Quality } from '../store';
import layout from '../content/station.json';
import dialogue from '../content/dialogue.json';

const STEP = 1 / 60;
const STAND = 0.55, CROUCH = 0.2, RADIUS = 0.3;

export async function startGame(container: HTMLElement) {
  const params = new URLSearchParams(location.search);
  const started = performance.now();
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.get('backend') === 'webgl' });
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);
  await renderer.init();
  const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';

  const scene = new THREE.Scene();
  const sky = await new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}assets/sky.hdr`);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.fog = new THREE.Fog(0xbfd6ee, 70, 190);
  scene.environment = sky;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 300);
  camera.rotation.order = 'YXZ';

  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x7a6650, 0.6));
  const sun = new THREE.DirectionalLight(0xffdcb0, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 90 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const lamps: THREE.PointLight[] = [];
  for (const [x, z] of [[-18, 27], [0, 27], [18, 27]]) {
    const light = new THREE.PointLight(0xfff0d2, 40, 18, 2);
    light.position.set(x, 8, z);
    scene.add(light);
    lamps.push(light);
  }

  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const PLAYER = 'Business_Male_02';
  const [palette, cast] = await Promise.all([
    createPalette(),
    loadCast(loader, [PLAYER, ...dialogue.npcs.map((n) => n.avatar), ...crowd.walkers.map((w) => w.avatar), ...crowd.seated.map((s) => s.avatar)]),
  ]);
  const station = await buildStation(scene, world, loader, palette);

  const sitter = (avatar: string, clip: 'sit' | 'talk' | 'idle', [x, y, z]: number[], rotationY: number) => {
    const character = cast.create(avatar, clip);
    character.model.position.set(x, y, z);
    character.model.rotation.y = rotationY;
    scene.add(character.model);
    return character;
  };
  const npcs = dialogue.npcs.map((data) => {
    const character = sitter(data.avatar, data.clip as 'sit' | 'talk' | 'idle', data.position, data.rotationY);
    const [x, y, z] = data.position;
    if (data.clip !== 'sit') world.createCollider(RAPIER.ColliderDesc.cylinder(0.85, 0.3).setTranslation(x, y + 0.85, z));
    return { data, character, line: 0, talking: 0 };
  });
  const seated = crowd.seated.map((s) => sitter(s.avatar, 'sit', s.position, s.rotationY));
  const walkers = crowd.walkers.map((w) => {
    const character = cast.create(w.avatar, 'walk');
    character.model.position.set(w.points[0][0], 3.5, w.points[0][1]);
    scene.add(character.model);
    return { character, points: w.points, next: 1, wait: 0 };
  });
  function updatePeople(dt: number, player: { x: number; z: number }) {
    const far = (m: THREE.Object3D) => Math.hypot(m.position.x - player.x, m.position.z - player.z);
    for (const n of npcs) {
      n.talking = Math.max(0, n.talking - dt);
      if (n.data.clip !== 'sit') n.character.play(n.talking > 0 ? 'talk' : 'idle');
      n.character.update(dt, far(n.character.model));
    }
    for (const s of seated) s.update(dt, far(s.model));
    for (const w of walkers) {
      const model = w.character.model, [tx, tz] = w.points[w.next];
      const dx = tx - model.position.x, dz = tz - model.position.z, d = Math.hypot(dx, dz);
      const blocked = far(model) < 1.1; // stop instead of walking through the player
      if (w.wait > 0) w.wait -= dt;
      else if (d < 0.15) { w.next = (w.next + 1) % w.points.length; w.wait = 2 + (w.next % 3); }
      else if (!blocked) {
        const step = Math.min(d, 1.1 * dt);
        model.position.x += (dx / d) * step;
        model.position.z += (dz / d) * step;
        model.rotation.y = Math.atan2(dx, dz);
      }
      w.character.play(w.wait > 0 ? 'look' : blocked ? 'idle' : 'walk');
      w.character.update(dt, far(model));
    }
  }

  // ---------- rehearsal (client-side mock, not the quest engine) ----------
  let done = 0;
  const showObjective = () => store.set({ objective: done < rehearsal.steps.length ? `${done + 1}/${rehearsal.steps.length} · ${rehearsal.steps[done].text}` : 'Rehearsal complete. Press R to start again.' });
  const advance = (event: { talk?: string; area?: string }) => {
    const step = rehearsal.steps[done] as { talk?: string; area?: string } | undefined;
    if (step && ((step.talk && step.talk === event.talk) || (step.area && step.area === event.area))) { done++; showObjective(); }
  };
  showObjective();

  // ---------- player ----------
  const [sx, sy, sz] = layout.spawn;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(sx, sy, sz));
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(STAND, RADIUS), body);
  const controller = world.createCharacterController(0.02);
  controller.enableAutostep(0.35, 0.1, true);
  controller.enableSnapToGround(0.4);
  controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
  const avatar = cast.create(PLAYER, 'idle');
  scene.add(avatar.model);
  const audio = new StationAudio();

  const keys = new Set<string>();
  let yaw = 0, pitch = 0, velocityY = 0, crouched = false, stride = 0, facing = Math.PI, moving = 0;

  const reset = () => {
    body.setTranslation({ x: sx, y: sy, z: sz }, true);
    body.setNextKinematicTranslation({ x: sx, y: sy, z: sz });
    velocityY = 0; yaw = 0; pitch = 0;
    done = 0;
    showObjective();
  };
  const nearest = () => {
    const p = body.translation();
    return npcs.find((n) => Math.hypot(n.data.position[0] - p.x, n.data.position[2] - p.z) < ((n.data as { reach?: number }).reach ?? 3) && Math.abs(n.data.position[1] + 0.9 - p.y) < 2);
  };
  // The station exit sits at the back of the concourse, under the station name sign.
  const atExit = () => { const p = body.translation(); return p.z > 33.5 && Math.abs(p.x) < 4 && p.y > 3.5; };
  const leave = () => void session.goToZone('city', 'Stepping out to Mallige Circle…');
  const interact = () => {
    const npc = nearest();
    if (!npc) return;
    const line = npc.data.lines[npc.line++ % npc.data.lines.length];
    store.set({ dialogue: { speaker: npc.data.name, ...line } });
    npc.talking = 5;
    advance({ talk: npc.data.id });
  };
  const toggleCamera = () => store.set({ thirdPerson: !store.get().thirdPerson });
  const setCrouch = (want: boolean) => {
    if (want === crouched) return;
    const p = body.translation();
    if (!want) {
      // only stand up when there is headroom
      const blocked = world.castRay(new RAPIER.Ray({ x: p.x, y: p.y + CROUCH + RADIUS, z: p.z }, { x: 0, y: 1, z: 0 }), 2 * (STAND - CROUCH), true, undefined, undefined, capsule);
      if (blocked) return;
    }
    crouched = want;
    capsule.setHalfHeight(want ? CROUCH : STAND);
    body.setTranslation({ x: p.x, y: p.y + (want ? -1 : 1) * (STAND - CROUCH), z: p.z }, true);
  };

  const resume = () => {
    audio.start(store.get().master, store.get().ambient);
    store.set({ paused: false });
    void Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {});
  };
  const applyQuality = (quality: Quality) => {
    renderer.setPixelRatio(quality === 'low' ? 0.65 : quality === 'medium' ? 0.85 : Math.min(devicePixelRatio, 1.25));
    sun.castShadow = quality !== 'low';
    for (const lamp of lamps) lamp.visible = quality === 'high';
    renderer.setSize(container.clientWidth, container.clientHeight);
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
  };
  // WebGL2 is the fallback tier, so it starts lower. ?quality= overrides for testing.
  const shared = session.load();
  const initial = (params.get('quality') as Quality | null) ?? shared.quality ?? (backend === 'WebGL2' ? 'low' : 'high');
  store.set({ sensitivity: shared.sensitivity, master: shared.master, ambient: shared.ambient, thirdPerson: shared.thirdPerson });
  session.save({ zone: 'station' });
  store.set({ quality: initial });
  applyQuality(initial);

  const listen = new AbortController();
  const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => addEventListener(type, fn, { signal: listen.signal });
  on('keydown', (e) => {
    if (store.get().paused) return;
    keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyE') interact();
    if (e.code === 'KeyM') store.set({ map: !store.get().map });
    if (e.code === 'KeyF' && atExit()) leave();
    if (e.code === 'KeyV') toggleCamera();
    if (e.code === 'KeyR') reset();
    if (e.code === 'Escape') store.set({ paused: true });
  });
  on('keyup', (e) => keys.delete(e.code));
  on('blur', () => { keys.clear(); store.set({ paused: true }); });
  on('resize', () => applyQuality(store.get().quality));
  on('mousemove', (e) => {
    if (document.pointerLockElement !== renderer.domElement) return;
    const s = 0.0022 * store.get().sensitivity;
    yaw -= e.movementX * s;
    pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * s));
  });
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) { keys.clear(); store.set({ paused: true }); }
  }, { signal: listen.signal });
  renderer.domElement.addEventListener('click', resume, { signal: listen.signal });

  function step() {
    setCrouch(keys.has('KeyC'));
    const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const len = Math.hypot(f, r) || 1;
    const speed = crouched ? 1.2 : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.8 : 2.4;
    const grounded = controller.computedGrounded();
    if (grounded) velocityY = keys.has('Space') && !crouched ? 3.6 : -0.5;
    else velocityY -= 9.81 * STEP;
    if (velocityY > 0) controller.disableSnapToGround(); else controller.enableSnapToGround(0.4);
    const vx = ((-Math.sin(yaw) * f + Math.cos(yaw) * r) / len) * speed;
    const vz = ((-Math.cos(yaw) * f - Math.sin(yaw) * r) / len) * speed;
    controller.computeColliderMovement(capsule, { x: vx * STEP, y: velocityY * STEP, z: vz * STEP });
    const m = controller.computedMovement();
    const p = body.translation();
    body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
    world.step();
    moving = Math.hypot(m.x, m.z) / STEP;
    if (moving > 0.3) {
      facing = Math.atan2(vx, vz);
      stride += moving * STEP;
      if (grounded && stride > 0.85) { stride = 0; audio.footstep(); }
    }
    if (p.y < -5) reset();
  }

  // ---------- loop ----------
  const timer = new THREE.Timer();
  const frames: number[] = [];
  const eye = new THREE.Vector3(), back = new THREE.Vector3();
  let accumulator = 0, fixed: number[] | null = null;
  renderer.setAnimationLoop((now: number) => {
    timer.update(now);
    const raw = timer.getDelta();
    if (raw > 0) { frames.push(raw * 1000); if (frames.length > 2000) frames.shift(); }
    const dt = Math.min(raw, 0.1);
    const { paused, thirdPerson } = store.get();
    if (!paused) {
      accumulator += dt;
      while (accumulator >= STEP) { step(); accumulator -= STEP; }
    }
    station.update(dt);
    const p = body.translation();
    const half = crouched ? CROUCH : STAND;
    updatePeople(dt, p);
    avatar.model.visible = thirdPerson;
    avatar.model.position.set(p.x, p.y - half - RADIUS, p.z);
    avatar.model.rotation.y = facing;
    avatar.play(moving > 0.3 ? 'walk' : 'idle', moving > 3 ? 1.9 : 1);
    avatar.update(paused ? 0 : dt);

    eye.set(p.x, p.y + half * 0.9 + 0.2, p.z);
    camera.rotation.set(pitch, yaw, 0);
    camera.position.copy(eye);
    if (thirdPerson) {
      back.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const hit = world.castRay(new RAPIER.Ray(eye, back), 3.2, true, undefined, undefined, capsule);
      camera.position.addScaledVector(back, hit ? Math.max(0.2, hit.timeOfImpact - 0.2) : 3.2);
    }
    if (fixed) { camera.position.set(fixed[0], fixed[1], fixed[2]); camera.rotation.set(fixed[4], fixed[3], 0); }
    sun.position.set(p.x + 14, p.y + 30, p.z - 22);
    sun.target.position.set(p.x, p.y, p.z);

    if (store.get().map) { const [x, z] = store.get().at; if (Math.hypot(p.x - x, p.z - z) > 0.3) store.set({ at: [p.x, p.z] }); }
    const near = nearest();
    const area = layout.areas.find((a) => p.x >= a.x[0] && p.x <= a.x[1] && p.z >= a.z[0] && p.z <= a.z[1]);
    if (area) advance({ area: area.name });
    store.set({ prompt: atExit() ? 'Press F to exit to Mallige Circle' : near ? `Press E to talk to: ${near.data.name}` : '', area: area?.name ?? 'Station grounds', ...(near ? {} : { dialogue: null }) });
    renderer.render(scene, camera);
  });

  store.set({ status: 'ready', backend });
  addEventListener('pagehide', () => { const s = store.get(); session.save({ quality: s.quality, sensitivity: s.sensitivity, master: s.master, ambient: s.ambient, thirdPerson: s.thirdPerson }); }, { signal: listen.signal });

  // Hooks for the automated browser test only.
  const test = {
    loadMs: Math.round(performance.now() - started), backend, resume, reset,
    position: () => ({ ...body.translation() }),
    rehearsal: () => done,
    grounded: () => controller.computedGrounded(),
    face: (x: number, z: number) => { const p = body.translation(); yaw = Math.atan2(p.x - x, p.z - z); },
    key: (code: string, down: boolean) => { if (down) keys.add(code); else keys.delete(code); },
    view: (v: number[] | null) => { fixed = v; },
    perf() {
      const s = [...frames].sort((a, b) => a - b);
      const at = (q: number) => +(s[Math.floor(q * (s.length - 1))] ?? 0).toFixed(1);
      const info = renderer.info;
      return { frames: s.length, p50: at(0.5), p95: at(0.95), drawCalls: info.render.drawCalls, triangles: info.render.triangles, textures: info.memory.textures };
    },
    clearPerf: () => { frames.length = 0; },
  };
  (window as unknown as { __game: typeof test }).__game = test;

  return {
    resume, reset, toggleCamera, leave,
    setQuality(quality: Quality) { store.set({ quality }); applyQuality(quality); },
    setVolume(master: number, ambient: number) { store.set({ master, ambient }); audio.setVolume(master, ambient); },
    dispose() { listen.abort(); renderer.setAnimationLoop(null); audio.dispose(); renderer.dispose(); world.free(); },
  };
}
export type Game = Awaited<ReturnType<typeof startGame>>;
