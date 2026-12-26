import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CROSS_STREETS, CROSS } from '../apps/city/src/world/layout.js';

const locations = JSON.parse(readFileSync(new URL('../apps/city/src/bhasha/locations.json', import.meta.url)));

test('nine locations with unique ids, one per number key', () => {
  assert.equal(locations.length, 9);
  assert.equal(new Set(locations.map((l) => l.id)).size, 9);
});

test('every location is named in English, Kannada, Hindi and Marathi', () => {
  for (const l of locations) {
    assert.match(l.en, /[A-Za-z]/, l.id);
    assert.match(l.kn, /\p{Script=Kannada}/u, l.id);
    assert.match(l.hi, /\p{Script=Devanagari}/u, l.id);
    assert.match(l.mr, /\p{Script=Devanagari}/u, l.id);
  }
});

test('the railway station is the only portal', () => {
  assert.deepEqual(locations.filter((l) => l.portal).map((l) => l.id), ['blr.station']);
});

test('no doorway stands inside a cross street', () => {
  for (const l of locations.filter((l) => l.x < -20)) {
    const blocked = CROSS_STREETS.some((c) => Math.abs(l.z - c.z) < CROSS.hw);
    assert.ok(!blocked, l.id);
  }
});
