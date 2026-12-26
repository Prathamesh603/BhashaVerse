// Walking route and its length. No DOM or three.js, so it can be unit tested.
import { LANES, CROSS, CROSS_STREETS, CROSSWALK_Z } from '../world/layout.js';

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
export const length = (points) => points.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0), 0);
