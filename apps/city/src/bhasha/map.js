// Full city map (M) and walking waypoint, drawn on a 2D canvas from the layout and the location
// registry. Nothing is rendered in 3D for it. The city is a long north-south strip, so the map is
// drawn with north to the left and the street width stretched.
import { SIDEWALK_W, SIDEWALK_E, LANES, PARKING, CROSS, CROSS_STREETS, CROSSWALK_Z, DISTRICT } from '../world/layout.js';
import LOCATIONS from './locations.json';
import { standAt } from './locations.js';

const W = 1100, H = 420, PAD = 30;
const Z0 = DISTRICT.zMin, Z1 = DISTRICT.zMax, X0 = -46, X1 = 6;
const sx = (z) => PAD + ((z - Z0) / (Z1 - Z0)) * (W - 2 * PAD);
const sy = (x) => H - PAD - ((x - X0) / (X1 - X0)) * (H - 2 * PAD);
const WEST = -27, EAST = -12.2; // footpath centre lines
const CROSSINGS = [CROSSWALK_Z, ...CROSS_STREETS.filter((c) => !c.far).map((c) => c.z + CROSS.hw + CROSS.R)];

// walking route on the two footpaths, changing side only at a crossing
export function route(from, to) {
  const side = (x) => (x < LANES.centerX ? WEST : EAST);
  const a = side(from.x), b = side(to.x);
  const points = [from, { x: a, z: from.z }];
  if (a !== b) {
    const cost = (z) => Math.abs(from.z - z) + Math.abs(to.z - z);
    const z = CROSSINGS.reduce((best, c) => (cost(c) < cost(best) ? c : best));
    points.push({ x: a, z }, { x: b, z });
  }
  points.push({ x: b, z: to.z }, to);
  return points;
}
const length = (points) => points.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0), 0);

export function createMap(getPose) {
  let target = null, open = false;
  const root = document.createElement('div');
  root.id = 'bv-map';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Mallige Circle map');

  root.style.cssText = 'position:fixed;inset:0;z-index:20;background:rgba(8,12,18,.82);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#fff;font:600 14px system-ui,sans-serif';
  root.style.display = 'none';
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  canvas.style.cssText = 'width:min(94vw,1100px);background:#2b313a;border-radius:8px;cursor:pointer';
  const list = document.createElement('div');
  list.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:94vw';
  const info = document.createElement('div');
  root.append(canvas, list, info);
  const trail = document.createElement('div');
  trail.id = 'bv-waypoint';
  trail.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:8;pointer-events:none;color:#ffe08a;background:rgba(0,0,0,.6);padding:6px 14px;border-radius:6px;font:600 15px system-ui,sans-serif';
  trail.hidden = true;
  document.body.append(root, trail);

  const g = canvas.getContext('2d');
  const band = (x0, x1, color) => { g.fillStyle = color; g.fillRect(sx(Z0), sy(x1), sx(Z1) - sx(Z0), sy(x0) - sy(x1)); };
  function draw() {
    const p = getPose();
    g.clearRect(0, 0, W, H);
    band(X0, SIDEWALK_W.x0, '#7d6258'); band(SIDEWALK_E.x1, X1, '#7d6258');
    band(SIDEWALK_W.x0, SIDEWALK_W.x1, '#b9ad9d'); band(SIDEWALK_E.x0, SIDEWALK_E.x1, '#b9ad9d');
    band(PARKING.x0, PARKING.x1, '#55565a'); band(LANES.x0, LANES.x1, '#3d3f44');
    g.font = '600 11px system-ui,sans-serif'; g.textAlign = 'center';
    for (const c of CROSS_STREETS.filter((c) => !c.far)) {
      g.fillStyle = '#3d3f44'; g.fillRect(sx(c.z - CROSS.hw), sy(SIDEWALK_W.x1), sx(c.z + CROSS.hw) - sx(c.z - CROSS.hw), sy(X0) - sy(SIDEWALK_W.x1));
      g.fillStyle = '#dfe4ea'; g.fillText(c.name, sx(c.z), H - 8);
    }
    g.fillStyle = '#fff'; g.fillText('STATION ROAD', sx(0), sy(LANES.centerX) + 4);
    g.textAlign = 'left'; g.fillText('◀ N', 8, 18);
    if (target) {
      const points = route(p, standAt(target));
      g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.setLineDash([9, 6]); g.beginPath();
      points.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](sx(q.z), sy(q.x)));
      g.stroke(); g.setLineDash([]);
    }
    g.textAlign = 'center';
    LOCATIONS.forEach((loc, i) => {
      const x = sx(loc.z), y = sy(standAt(loc).x < LANES.centerX ? -34 : -5);
      g.fillStyle = loc.portal ? '#d23b3b' : loc === target ? '#ffb000' : '#1f6fb8';
      g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.fillText(String(i + 1), x, y + 4);
      g.fillText(loc.en, x, y + (i % 2 ? 26 : -18));
    });
    g.save(); g.translate(sx(p.z), sy(p.x)); g.rotate(Math.atan2(-Math.sin(p.heading), -Math.cos(p.heading)) + Math.PI / 2);
    g.fillStyle = '#4dff9a'; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(-8, 9); g.closePath(); g.fill(); g.restore();
  }
  function describe() {
    info.textContent = target
      ? `${target.en}: ${Math.round(length(route(getPose(), standAt(target))))} m on foot${target.portal ? '' : ' · interior coming later'}`
      : 'Pick a destination. 1-9 jumps there. Press M or Esc to close.';
  }
  function choose(loc) { target = loc; draw(); describe(); }
  for (const loc of [...LOCATIONS, null]) {
    const button = document.createElement('button');
    button.textContent = loc ? `${LOCATIONS.indexOf(loc) + 1}. ${loc.en}` : 'Remove waypoint';
    button.style.cssText = 'padding:5px 10px;border-radius:5px;border:1px solid #889;background:#1b222c;color:#fff;cursor:pointer';
    button.addEventListener('click', () => choose(loc));
    list.append(button);
  }
  canvas.addEventListener('click', (ev) => {
    const box = canvas.getBoundingClientRect(), px = ((ev.clientX - box.left) / box.width) * W;
    choose(LOCATIONS.reduce((best, l) => (Math.abs(sx(l.z) - px) < Math.abs(sx(best.z) - px) ? l : best)));
  });
  function toggle(show = !open) {
    open = show;
    root.style.display = open ? 'flex' : 'none';
    if (open) { document.exitPointerLock?.(); draw(); describe(); }
  }
  addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    if (ev.code === 'KeyM') toggle();
    else if (ev.code === 'Escape') toggle(false);
  });
  setInterval(() => {
    if (open) { draw(); describe(); }
    trail.hidden = !target || open;
    if (!target || open) return;
    const points = route(getPose(), standAt(target));
    const metres = Math.round(length(points));
    // direction of the next leg relative to where the player looks
    const p = getPose(), next = points.find((q) => Math.hypot(q.x - p.x, q.z - p.z) > 3) ?? points.at(-1);
    const turn = (Math.atan2(next.x - p.x, -(next.z - p.z)) - p.heading + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    const arrow = Math.abs(turn) < 0.6 ? '↑' : Math.abs(turn) > 2.5 ? '↓' : turn > 0 ? '→' : '←';
    trail.textContent = metres < 4 ? `Arrived: ${target.en}` : `${arrow} ${target.en} · ${metres} m`;
  }, 200);
  return { get target() { return target ? standAt(target) : null; }, toggle };
}
