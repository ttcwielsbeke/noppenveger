// Tests voor de kluis: het bord vermengd in het geheugen
const test = require('node:test');
const assert = require('node:assert');
globalThis.NV_TEST = true; // zet de testhaak aan vóór kluis.js laadt
require('../config.js');
require('../rng.js');
require('../bord.js');
require('../kluis.js');
const NV = globalThis.NV;
const cfg = globalThis.NV_CONFIG;

function maak(k, s) {
  const { cols, rows } = cfg.game.niveaus[k];
  const rng = NV.makeRng('kluis-' + k + '-' + s);
  const eersteCel = NV.rngInt(rng, cols * rows);
  return NV.maakBord('kluis-' + k + '-' + s, k, eersteCel);
}

test('kluis antwoordt hetzelfde als het gewone bord', () => {
  for (const k of cfg.game.volgorde) {
    const gewoon = NV.alsBord(maak(k, 1));
    const kluis = NV.kluis(maak(k, 1));
    assert.strictEqual(kluis.cols, gewoon.cols);
    assert.strictEqual(kluis.rows, gewoon.rows);
    assert.strictEqual(kluis.aantal, gewoon.aantal);
    for (let i = 0; i < gewoon.cols * gewoon.rows; i++) {
      assert.strictEqual(kluis.isBlad(i), gewoon.isBlad(i), k + ' cel ' + i);
    }
  }
});

test('het origineel is gewist', () => {
  const m = maak('A', 2);
  const verwijzing = m.bladen;
  assert.ok(verwijzing.some((x) => x === 1));
  NV.kluis(m);
  assert.strictEqual(m.bladen, null);
  assert.ok(verwijzing.every((x) => x === 0));
});

test('niets leesbaars op het object', () => {
  const k = NV.kluis(maak('B', 3));
  assert.deepStrictEqual(Object.keys(k), ['cols', 'rows', 'aantal', 'isBlad']);
  assert.ok(Object.isFrozen(k));
  const json = JSON.stringify(k);
  assert.ok(!json.includes('['), json);
  assert.throws(() => { 'use strict'; k.bladen = [1]; }, TypeError);
});

test('twee kluizen van hetzelfde bord hebben een andere sleutel', () => {
  const a = NV.kluis(maak('C', 4));
  const b = NV.kluis(maak('C', 4));
  const sa = NV.kluis._sleutelVoorTest(a);
  const sb = NV.kluis._sleutelVoorTest(b);
  assert.ok(sa instanceof Uint32Array);
  assert.notDeepStrictEqual(Array.from(sa), Array.from(sb));
  // en de sleutel is een kopie: eraan prutsen verandert de kluis niet
  sa.fill(0);
  assert.notDeepStrictEqual(Array.from(NV.kluis._sleutelVoorTest(a)), Array.from(sa));
});
