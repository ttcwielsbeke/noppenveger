// Tests voor de waakhond: privé vlag als de ontwikkelaarstools open lijken
const test = require('node:test');
const assert = require('node:assert');
require('../waak.js');
const NV = globalThis.NV;
const maak = () => NV.maakWaker({ sprongMs: 1000, maatVerschil: 160 });

test('sprong terwijl zichtbaar is een vlag', () => {
  const w = maak();
  w.frame(0, true); w.frame(16, true);
  assert.strictEqual(w.verdacht(), false);
  w.frame(1500, true);
  assert.strictEqual(w.verdacht(), true);
});

test('sprong terwijl verborgen is geen vlag', () => {
  const w = maak();
  w.frame(0, true);
  w.frame(1500, false);
  w.frame(1516, true);
  assert.strictEqual(w.verdacht(), false);
});

test('na een verborgen frame begint de referentie opnieuw', () => {
  const w = maak();
  w.frame(0, true);
  w.frame(500, false);
  w.frame(5000, true);
  w.frame(5016, true);
  assert.strictEqual(w.verdacht(), false);
});

test('groot venster-verschil is een vlag', () => {
  const a = maak();
  a.venster(1600, 1200, 900, 880);
  assert.strictEqual(a.verdacht(), true);
  const b = maak();
  b.venster(1600, 1590, 900, 820);
  assert.strictEqual(b.verdacht(), false);
  const c = maak();
  c.venster(1600, 1590, 900, 700);
  assert.strictEqual(c.verdacht(), true);
});

test('de vlag blijft staan', () => {
  const w = maak();
  w.venster(1600, 1200, 900, 880);
  w.venster(1600, 1600, 900, 900);
  w.frame(0, true); w.frame(16, true);
  assert.strictEqual(w.verdacht(), true);
});
