// BhashaVerse locations: a doorway with a trilingual fascia per registry entry, and the station portal.
import * as THREE from 'three';
import LOCATIONS from './locations.json';
import { HK_FONT } from '../world/hk-buildings.js';
import * as session from '../../../shared/session.js';

const REACH = 3.2;
const WEST_FRONT = -30; // building line of the west footpath; the east one is at x = -10

// where a player stands in front of a location, and the compass heading that faces its door
export const standAt = (loc) => (loc.x < -20 ? { x: WEST_FRONT + 1.6, z: loc.z, heading: 270 } : { x: -11.6, z: loc.z, heading: 90 });

function sign(loc, w, h, lines) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = Math.round((1024 * h) / w);
  const g = cv.getContext('2d');
  g.fillStyle = loc.portal ? '#8a1f1f' : '#0d4f8b'; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(10, 10, cv.width - 20, cv.height - 20);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((text, i) => {
    g.font = `800 ${(cv.height / lines.length) * 0.62}px ${HK_FONT}`;
    g.fillText(text, cv.width / 2, (cv.height * (i + 0.5)) / lines.length, cv.width - 60);
  });
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
}

// built facing +x, its back on the building line
function doorway(loc) {
  const group = new THREE.Group();
  const width = loc.portal ? 4.6 : 2.8;
  const stone = new THREE.MeshStandardMaterial({ color: loc.portal ? 0xb98a5a : 0x8d8f91, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.4 });
  const box = (sx, sy, sz, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  for (const side of [-1, 1]) box(0.5, 3.2, 0.35, 0.25, 1.6, (side * width) / 2, stone);
  box(0.5, 0.25, width + 0.35, 0.25, 3.3, 0, stone);
  box(0.06, 2.3, width - 0.35, 0.03, 1.15, 0, dark);
  const fascia = sign(loc, width - 0.4, 0.95, [loc.kn, `${loc.hi} · ${loc.mr}`, loc.en]);
  fascia.position.set(0.52, 2.75, 0);
  fascia.rotation.y = Math.PI / 2;
  group.add(fascia);
  const status = sign(loc, 1.3, 0.22, [loc.portal ? 'F · Enter station' : 'Coming later']);
  status.position.set(0.08, 1.5, 0);
  status.rotation.y = Math.PI / 2;
  group.add(status);
  return group;
}

// open square marker: a ringed paving disc and a trilingual banner, no door
function plaza(loc) {
  const group = new THREE.Group();
  [[2.6, 0xc9a35b], [1.9, 0x7a3b2e], [1.1, 0xc9a35b]].forEach(([radius, color], i) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), new THREE.MeshStandardMaterial({ color, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 - i }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(2.8, 0.02 + i * 0.004, 0);
    group.add(disc);
  });
  const banner = sign(loc, 2.6, 0.95, [loc.kn, `${loc.hi} · ${loc.mr}`, loc.en]);
  banner.position.set(0.3, 2.6, 0);
  banner.rotation.y = Math.PI / 2;
  group.add(banner);
  return group;
}

export function buildLocations(scene, walkWorld, camera, controls) {
  for (const loc of LOCATIONS) {
    const west = loc.x < -20;
    const door = loc.id === 'blr.plaza' ? plaza(loc) : doorway(loc);
    door.position.set(west ? WEST_FRONT : -10, walkWorld.heightAt(standAt(loc).x, loc.z, -Infinity), loc.z);
    door.rotation.y = west ? 0 : Math.PI;
    door.name = loc.id;
    scene.add(door);
  }

  const portal = LOCATIONS.find((l) => l.portal);
  const spot = standAt(portal);
  const near = () => Math.hypot(camera.position.x - spot.x, camera.position.z - spot.z) < REACH;
  const prompt = document.createElement('div');
  prompt.id = 'bv-prompt';
  prompt.setAttribute('aria-live', 'polite');
  prompt.style.cssText = 'position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:8;pointer-events:none;color:#fff;background:rgba(0,0,0,.65);padding:8px 18px;border-radius:6px;font:600 17px system-ui,sans-serif';
  prompt.textContent = `Press F to enter the ${portal.en}`;
  prompt.hidden = true;
  document.body.append(prompt);
  setInterval(() => { prompt.hidden = !near(); }, 150);
  addEventListener('keydown', (ev) => {
    if (ev.code !== 'KeyF' || ev.repeat || !near()) return;
    session.save({ cityReturn: { x: spot.x, z: spot.z, heading: 90 } });
    void session.goToZone('station', 'Entering Mallige Circle railway station…');
  });
  const state = session.load();
  controls.sensitivity = state.sensitivity;
  // coming back from the station: stand by its door instead of the plaza
  const back = state.cityReturn; // used once, so a later refresh starts at the plaza
  session.save({ zone: 'city', cityReturn: null });
  return back;
}
