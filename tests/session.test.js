import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
globalThis.addEventListener = () => {};
const session = await import('../apps/shared/session.js');

test.beforeEach(() => store.clear());

test('a new player starts in the city with no return position', () => {
  const s = session.load();
  assert.equal(s.zone, 'city');
  assert.equal(s.cityReturn, null);
});

test('saving one setting keeps the others', () => {
  session.save({ quality: 'low' });
  session.save({ sensitivity: 1.5 });
  const s = session.load();
  assert.equal(s.quality, 'low');
  assert.equal(s.sensitivity, 1.5);
});

test('damaged stored data falls back to defaults', () => {
  store.set('bhashaverse.session', '{broken');
  assert.equal(session.load().zone, 'city');
});

test('both zones have a same-origin path', () => {
  assert.deepEqual(session.ZONES, { city: '/', station: '/station/' });
});
