// Tests voor het bord: bladen leggen, de strenge oplosser, 3BV en maakBord
const test = require('node:test');
const assert = require('node:assert');
require('../config.js');
require('../rng.js');
require('../bord.js');
const NV = globalThis.NV;
const cfg = globalThis.NV_CONFIG;

// bladen als Uint8Array uit een gewone lijst
const bord = (lijst) => Uint8Array.from(lijst);

test('buren van hoek, rand en midden', () => {
  assert.deepStrictEqual(NV.buren(8, 8, 0), [1, 8, 9]);
  assert.deepStrictEqual(NV.buren(8, 8, 7), [6, 14, 15]);
  assert.deepStrictEqual(NV.buren(8, 8, 9), [0, 1, 2, 8, 10, 16, 17, 18]);
  assert.deepStrictEqual(NV.buren(8, 8, 63), [54, 55, 62]);
  assert.deepStrictEqual(NV.buren(8, 8, 15), [6, 7, 14, 22, 23]);
});

test('eerste cel en buren zijn altijd vrij', () => {
  for (const k of cfg.game.volgorde) {
    const { cols, rows, bladen: aantal } = cfg.game.niveaus[k];
    const n = cols * rows;
    for (let s = 0; s < 200; s++) {
      const rng = NV.makeRng('leg-' + k + '-' + s);
      const eersteCel = NV.rngInt(rng, n);
      const b = NV.legBladen(rng, cols, rows, aantal, eersteCel);
      assert.ok(b instanceof Uint8Array);
      assert.strictEqual(b.length, n);
      assert.strictEqual(b[eersteCel], 0);
      for (const j of NV.buren(cols, rows, eersteCel)) assert.strictEqual(b[j], 0);
      let som = 0;
      for (let i = 0; i < n; i++) { assert.ok(b[i] === 0 || b[i] === 1); som += b[i]; }
      assert.strictEqual(som, aantal);
    }
  }
});

test('legBladen volgt de rng (zelfde reeks → zelfde bladen)', () => {
  const a = NV.legBladen(NV.makeRng('x'), 12, 16, 43, 50);
  const b = NV.legBladen(NV.makeRng('x'), 12, 16, 43, 50);
  assert.deepStrictEqual(a, b);
});

test('telBuren', () => {
  // 3×3 met één blad in hoek 8
  const b = bord([0, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.strictEqual(NV.telBuren(3, 3, b, 0), 0);
  assert.strictEqual(NV.telBuren(3, 3, b, 4), 1);
  assert.strictEqual(NV.telBuren(3, 3, b, 7), 1);
  assert.strictEqual(NV.telBuren(3, 3, bord([1, 1, 1, 1, 0, 1, 1, 1, 1]), 4), 8);
});

test('oplosser: bekend oplosbaar bord', () => {
  assert.strictEqual(NV.losOp(3, 3, bord([0, 0, 0, 0, 0, 0, 0, 0, 1]), 0), true);
});

test('oplosser: bekende 50/50 weigert', () => {
  // 2 kolommen × 3 rijen, blad in cel 4: cellen 4 en 5 zijn niet te onderscheiden
  assert.strictEqual(NV.losOp(2, 3, bord([0, 0, 0, 0, 1, 0]), 0), false);
});

test('oplosser: eerste cel op een blad is nooit oplosbaar', () => {
  assert.strictEqual(NV.losOp(3, 3, bord([1, 0, 0, 0, 0, 0, 0, 0, 0]), 0), false);
});

test('oplosser gebruikt het totaal', () => {
  // Eenmalig gevonden met een brute-force zoektocht over alle borden tot 4×4 (tijdens de bouw,
  // niet in deze test). 2 kolommen × 4 rijen, bladen in 2 en 3, eerste cel 6 (een 0):
  //   rij 0:  0  1     ← afgesloten achter een muur van bladen: geen enkel getal zegt er iets over
  //   rij 1: [2][3]    ← bladen; cellen 4 en 5 tonen elk een 2, dus beide worden gemarkeerd
  //   rij 2:  4  5
  //   rij 3:  6  7     ← eerste cel 6, de vloed opent 4, 5, 7
  // Enkel het totaal (2 bladen, beide al gemarkeerd → 0 over) bewijst dat 0 en 1 veilig zijn.
  const b = bord([0, 0, 1, 1, 0, 0, 0, 0]);
  assert.strictEqual(NV.telBuren(2, 4, b, 6), 0);
  assert.strictEqual(NV.losOp(2, 4, b, 6, { totaal: false }), false);
  assert.strictEqual(NV.losOp(2, 4, b, 6), true);
  assert.strictEqual(NV.losOp(2, 4, b, 6, { totaal: true }), true);
});

test('maakBord is deterministisch', () => {
  for (const k of cfg.game.volgorde) {
    const a = NV.maakBord('vast-seed', k, 5);
    const b = NV.maakBord('vast-seed', k, 5);
    assert.deepStrictEqual(a.bladen, b.bladen);
    assert.strictEqual(a.pogingen, b.pogingen);
    assert.strictEqual(a.cols, cfg.game.niveaus[k].cols);
    assert.strictEqual(a.rows, cfg.game.niveaus[k].rows);
    assert.strictEqual(a.aantal, cfg.game.niveaus[k].bladen);
    assert.ok(a.pogingen >= 1);
    const c = NV.maakBord('vast-seed', k, 6 + cfg.game.niveaus[k].cols * 3);
    assert.notDeepStrictEqual(a.bladen, c.bladen, 'andere cel geeft een ander bord');
  }
});

test('maakBord: vaste uitkomst (zelfde bord op server en gsm)', () => {
  // vingerafdruk van één bord (niveau A, 7 pogingen: test ook dat elke nieuwe poging verder trekt
  // uit dezelfde rng-reeks). Wijzigt die, dan maakt een oude gsm andere borden dan de server:
  // enkel aanpassen samen met een hogere game.version.
  const VINGERAFDRUK = {
    plaatsen: [1, 5, 6, 11, 22, 25, 30, 31, 45, 47, 50, 54, 71, 75, 81, 82, 92, 96, 98, 99, 104, 105,
      111, 117, 128, 133, 134, 137, 146, 147, 148, 150, 151, 155, 157, 163, 174, 176, 177, 179, 182, 187, 190],
    pogingen: 7
  };
  const m = NV.maakBord('abc123', 'A', 27);
  const plaatsen = [];
  for (let i = 0; i < m.bladen.length; i++) if (m.bladen[i]) plaatsen.push(i);
  assert.deepStrictEqual({ plaatsen, pogingen: m.pogingen }, VINGERAFDRUK);
});

test('maakBord geeft enkel oplosbare borden', () => {
  const kies = NV.makeRng('kies-cel');
  for (const k of cfg.game.volgorde) {
    const { cols, rows, bladen: aantal } = cfg.game.niveaus[k];
    for (let s = 0; s < 50; s++) {
      const cel = NV.rngInt(kies, cols * rows);
      const m = NV.maakBord('opl-' + s, k, cel);
      assert.strictEqual(NV.losOp(cols, rows, m.bladen, cel), true);
      assert.strictEqual(NV.telBuren(cols, rows, m.bladen, cel), 0);
      assert.strictEqual(m.bladen[cel], 0);
      let som = 0;
      for (let i = 0; i < m.bladen.length; i++) som += m.bladen[i];
      assert.strictEqual(som, aantal);
    }
  }
});

test('3BV', () => {
  assert.strictEqual(NV.bv3(3, 3, bord([0, 0, 0, 0, 0, 0, 0, 0, 1])), 1);
  assert.strictEqual(NV.bv3(3, 1, bord([0, 1, 0])), 2);
  // twee aparte nulgebieden + geen losse getallen: 5×1 [0,0,1,0,0] → nullen 0 en 4, getallen 1 en 3 grenzen eraan
  assert.strictEqual(NV.bv3(5, 1, bord([0, 0, 1, 0, 0])), 2);
});

test('alsBord geeft de gewone vorm', () => {
  const m = NV.maakBord('als', 'E', 0);
  const g = NV.alsBord(m);
  assert.strictEqual(g.cols, m.cols);
  assert.strictEqual(g.rows, m.rows);
  assert.strictEqual(g.aantal, m.aantal);
  for (let i = 0; i < m.bladen.length; i++) assert.strictEqual(g.isBlad(i), m.bladen[i] === 1);
  assert.strictEqual(g.isBlad(-1), false);
  assert.strictEqual(g.isBlad(m.bladen.length), false);
});

test('foute invoer', () => {
  assert.throws(() => NV.maakBord('x', 'Z', 0), /niveau/);
  assert.throws(() => NV.maakBord('x', 'toString', 0), /niveau/);
  assert.throws(() => NV.maakBord('x', 'NG', 64), /cel/);
  assert.throws(() => NV.maakBord('x', 'NG', -1), /cel/);
  assert.throws(() => NV.maakBord('x', 'NG', 1.5), /cel/);
  assert.throws(() => NV.maakBord('x', 'NG', '3'), /cel/);
});

test('te veel pogingen gooit', () => {
  const oud = cfg.game.maxPogingen;
  // 2 kolommen × 3 rijen, 1 blad, eerste cel 0: het blad kan enkel op 4 of 5 → altijd 50/50
  cfg.game.niveaus.TEST = { cols: 2, rows: 3, bladen: 1 };
  cfg.game.maxPogingen = 3;
  try {
    assert.throws(() => NV.maakBord('x', 'TEST', 0), /te veel pogingen/);
  } finally {
    cfg.game.maxPogingen = oud;
    delete cfg.game.niveaus.TEST;
  }
});
