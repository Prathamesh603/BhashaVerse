import test from 'node:test';
import assert from 'node:assert/strict';
import { route, length } from '../apps/city/src/bhasha/route.js';
import { LANES, CROSSWALK_Z } from '../apps/city/src/world/layout.js';

const west = (z) => ({ x: -28.4, z });
const east = (z) => ({ x: -11.6, z });

test('route starts and ends at the given points', () => {
  const points = route(west(14), west(-6));
  assert.deepEqual(points[0], west(14));
  assert.deepEqual(points.at(-1), west(-6));
});

test('same side of the road: never steps onto the road', () => {
  assert.ok(route(west(14), west(120)).every((p) => p.x < LANES.x0));
});

test('other side of the road: crosses once, straight across', () => {
  const points = route(west(0), east(30));
  const crossings = points.slice(1).filter((p, i) => (p.x < LANES.centerX) !== (points[i].x < LANES.centerX));
  assert.equal(crossings.length, 1);
  const at = points.indexOf(crossings[0]);
  assert.equal(points[at - 1].z, points[at].z);
});

test('uses the nearby crosswalk', () => {
  const points = route(west(CROSSWALK_Z), east(CROSSWALK_Z));
  assert.ok(points.some((p) => p.z === CROSSWALK_Z));
});

test('length adds the legs', () => {
  assert.equal(length([{ x: 0, z: 0 }, { x: 3, z: 4 }, { x: 3, z: 10 }]), 11);
});
