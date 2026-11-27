// Tests voor de seedbare rng
const test = require('node:test');
const assert = require('node:assert');
require('../rng.js');
const NV = globalThis.NV;

test('zelfde seed geeft dezelfde reeks', () => {
  const a = NV.makeRng('abc'), b = NV.makeRng('abc');
  for (let i = 0; i < 100; i++) assert.strictEqual(a(), b());
});

test('rngInt blijft binnen bereik', () => {
  const r = NV.makeRng('int');
  const gezien = new Array(7).fill(false);
  for (let i = 0; i < 10000; i++) {
    const n = NV.rngInt(r, 7);
    assert.ok(Number.isInteger(n) && n >= 0 && n <= 6);
    gezien[n] = true;
  }
  assert.ok(gezien.every(Boolean), 'elk getal 0..6 komt voor');
});

test('randomSeedHex geeft 32 hex-tekens en verschilt', () => {
  const a = NV.randomSeedHex(), b = NV.randomSeedHex();
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.match(b, /^[0-9a-f]{32}$/);
  assert.notStrictEqual(a, b);
});
