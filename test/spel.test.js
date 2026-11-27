// Tests voor één ronde: openen, ballen, akkoord, winst/verlies en de replay
const test = require('node:test');
const assert = require('node:assert');
require('../config.js');
require('../rng.js');
require('../bord.js');
require('../spel.js');
const { speelPerfect } = require('./bots.js');
const NV = globalThis.NV;
const cfg = globalThis.NV_CONFIG;

// handgemaakt bord in de gewone vorm
function klein(cols, rows, lijst) {
  const bladen = Uint8Array.from(lijst);
  let aantal = 0;
  for (let i = 0; i < bladen.length; i++) aantal += bladen[i];
  return NV.alsBord({ cols, rows, aantal, bladen });
}

/* 3×3 met bladen in de onderste hoeken:
     0 0 0        getallen na de eerste tik op 0:  0 0 0
     0 0 0                                         1 2 1
     B . B                                         ? ? ?   (7 is de enige veilige dichte cel) */
const HOEKEN = [0, 0, 0, 0, 0, 0, 1, 0, 1];

// het NG-bord uit de brief
const T1 = NV.maakBord('t1', 'NG', 0);
const eersteBlad = (m) => { for (let i = 0; i < m.bladen.length; i++) if (m.bladen[i]) return i; return -1; };
const alleBladen = (m) => { const u = []; for (let i = 0; i < m.bladen.length; i++) if (m.bladen[i]) u.push(i); return u; };

test('eerste tik opent een 0 en zijn buren', () => {
  const r = NV.startRonde(NV.alsBord(T1), 0);
  assert.strictEqual(r.fase, 'bezig');
  assert.strictEqual(r.ballenOver, 8);
  assert.strictEqual(r.ooitFout, false);
  assert.strictEqual(NV.isOpen(r, 0), true);
  assert.strictEqual(NV.getal(r, 0), 0);
  for (const b of NV.buren(8, 8, 0)) {
    assert.strictEqual(NV.isOpen(r, b), true);
    assert.strictEqual(NV.getal(r, b), NV.telBuren(8, 8, T1.bladen, b));
  }
  // geen blad open, en dichte cellen hebben geen getal
  for (let i = 0; i < 64; i++) {
    if (T1.bladen[i]) assert.strictEqual(NV.isOpen(r, i), false);
    if (!NV.isOpen(r, i)) assert.strictEqual(NV.getal(r, i), null);
  }
});

test('open op een bal doet niets', () => {
  const r = NV.startRonde(NV.alsBord(T1), 0);
  const blad = eersteBlad(T1);
  assert.strictEqual(NV.bal(r, blad), 'gelegd');
  assert.strictEqual(NV.heeftBal(r, blad), true);
  const uit = NV.open(r, blad);
  assert.deepStrictEqual(uit.geopend, []);
  assert.strictEqual(uit.geraakt, null);
  assert.strictEqual(r.fase, 'bezig');
  assert.strictEqual(NV.isOpen(r, blad), false);
  // een open cel nog eens openen doet ook niets
  assert.deepStrictEqual(NV.open(r, 0), { geopend: [], geraakt: null });
});

test('open op een blad verliest', () => {
  const r = NV.startRonde(NV.alsBord(T1), 0);
  assert.throws(() => NV.eindBeeld(r), /bezig/);
  const blad = eersteBlad(T1);
  const uit = NV.open(r, blad);
  assert.deepStrictEqual(uit.geopend, []);
  assert.strictEqual(uit.geraakt, blad);
  assert.strictEqual(r.fase, 'verloren');
  assert.deepStrictEqual(NV.eindBeeld(r), { bladen: alleBladen(T1), fouteBallen: [] });
  // na het einde verandert niets meer
  assert.deepStrictEqual(NV.open(r, 63), { geopend: [], geraakt: null });
  assert.strictEqual(NV.bal(r, 63), 'ongeldig');
});

test('ballenkar leeg', () => {
  const r = NV.startRonde(NV.alsBord(T1), 0);
  let gelegd = 0;
  const met = [];
  for (let i = 0; i < 64 && gelegd < T1.aantal; i++) {
    if (NV.isOpen(r, i)) continue;
    assert.strictEqual(NV.bal(r, i), 'gelegd');
    met.push(i);
    gelegd++;
  }
  assert.strictEqual(r.ballenOver, 0);
  let nog = -1;
  for (let i = 0; i < 64; i++) if (!NV.isOpen(r, i) && !NV.heeftBal(r, i)) { nog = i; break; }
  assert.strictEqual(NV.bal(r, nog), 'leeg');
  assert.strictEqual(NV.heeftBal(r, nog), false);
  assert.strictEqual(NV.weg(r, met[0]), 'weg');
  assert.strictEqual(r.ballenOver, 1);
  assert.strictEqual(r.ooitFout, true);
  assert.strictEqual(NV.bal(r, nog), 'gelegd');
  assert.strictEqual(r.ballenOver, 0);
});

test('bal en weg: ongeldige plaatsen', () => {
  const r = NV.startRonde(NV.alsBord(T1), 0);
  const blad = eersteBlad(T1);
  assert.strictEqual(NV.bal(r, 0), 'ongeldig');           // open cel
  assert.strictEqual(NV.weg(r, 0), 'ongeldig');           // open cel
  assert.strictEqual(NV.weg(r, blad), 'ongeldig');        // geen bal
  assert.strictEqual(r.ooitFout, false, 'weg zonder bal is geen fout');
  assert.strictEqual(NV.bal(r, blad), 'gelegd');
  assert.strictEqual(NV.bal(r, blad), 'ongeldig');        // al een bal
  assert.strictEqual(r.ballenOver, T1.aantal - 1);
  assert.strictEqual(r.ooitFout, false, 'een bal op een blad is juist');
});

test('een bal op een veilige cel is meteen fout', () => {
  const r = NV.startRonde(klein(3, 3, HOEKEN), 0);
  assert.strictEqual(NV.bal(r, 7), 'gelegd');
  assert.strictEqual(r.ooitFout, true);
});

test('foute cel gooit', () => {
  const r = NV.startRonde(klein(3, 3, HOEKEN), 0);
  for (const c of [-1, 9, 1.5, '3', null, undefined, NaN]) {
    assert.throws(() => NV.open(r, c), /cel/);
    assert.throws(() => NV.bal(r, c), /cel/);
    assert.throws(() => NV.weg(r, c), /cel/);
    assert.throws(() => NV.akkoord(r, c), /cel/);
  }
  assert.throws(() => NV.startRonde(klein(3, 3, HOEKEN), 9), /cel/);
});

test('akkoord met verkeerd aantal ballen doet niets', () => {
  const r = NV.startRonde(klein(3, 3, HOEKEN), 0);
  assert.strictEqual(NV.getal(r, 4), 2);
  assert.strictEqual(NV.getal(r, 3), 1);
  // te weinig: getal 2 met 1 bal rond
  NV.bal(r, 6);
  assert.deepStrictEqual(NV.akkoord(r, 4), { geopend: [], geraakt: null });
  assert.strictEqual(NV.isOpen(r, 7), false);
  // te veel: getal 1 met 2 ballen rond
  NV.bal(r, 7);
  assert.deepStrictEqual(NV.akkoord(r, 3), { geopend: [], geraakt: null });
  assert.strictEqual(r.fase, 'bezig');
  // akkoord op een dichte cel of een 0 doet ook niets
  assert.deepStrictEqual(NV.akkoord(r, 8), { geopend: [], geraakt: null });
  assert.deepStrictEqual(NV.akkoord(r, 0), { geopend: [], geraakt: null });
});

test('akkoord met juiste ballen opent de rest (en wint)', () => {
  const r = NV.startRonde(klein(3, 3, HOEKEN), 0);
  NV.bal(r, 6);
  NV.bal(r, 8);
  const uit = NV.akkoord(r, 4);
  assert.deepStrictEqual(uit, { geopend: [{ cel: 7, getal: 2 }], geraakt: null });
  assert.strictEqual(r.fase, 'gewonnen');
  assert.strictEqual(r.ooitFout, false);
});

test('akkoord met foute bal raakt een blad', () => {
  const r = NV.startRonde(klein(3, 3, HOEKEN), 0);
  NV.bal(r, 7);                       // fout: het blad ligt op 6
  const uit = NV.akkoord(r, 3);
  assert.strictEqual(uit.geraakt, 6);
  assert.strictEqual(r.fase, 'verloren');
  assert.deepStrictEqual(NV.eindBeeld(r), { bladen: [6, 8], fouteBallen: [7] });
});

test('winst als alle veilige cellen open zijn, ook met nul ballen gelegd', () => {
  const r = NV.startRonde(klein(3, 3, HOEKEN), 0);
  assert.strictEqual(r.ballenOver, 2);
  const uit = NV.open(r, 7);
  assert.deepStrictEqual(uit, { geopend: [{ cel: 7, getal: 2 }], geraakt: null });
  assert.strictEqual(r.fase, 'gewonnen');
  // de overige bladen krijgen vanzelf een bal; dat is geen fout
  assert.strictEqual(NV.heeftBal(r, 6), true);
  assert.strictEqual(NV.heeftBal(r, 8), true);
  assert.strictEqual(r.ballenOver, 0);
  assert.strictEqual(r.ooitFout, false);
  assert.deepStrictEqual(NV.eindBeeld(r), { bladen: [6, 8], fouteBallen: [] });
});

test('winst op de eerste tik (bord zonder bladen)', () => {
  const r = NV.startRonde(klein(3, 3, [0, 0, 0, 0, 0, 0, 0, 0, 0]), 4);
  assert.strictEqual(r.fase, 'gewonnen');
  for (let i = 0; i < 9; i++) assert.strictEqual(NV.isOpen(r, i), true);
});

test('vloed opent geen cel met een bal', () => {
  // 5×1 [0 B 0 0 0]; de eerste tik op 0 toont een 1 en opent verder niets
  const r3 = NV.startRonde(klein(5, 1, [0, 1, 0, 0, 0]), 0);
  assert.deepStrictEqual([0, 1, 2, 3, 4].map((i) => NV.isOpen(r3, i)), [true, false, false, false, false]);
  assert.strictEqual(NV.bal(r3, 3), 'gelegd');
  const uit = NV.open(r3, 4);
  // 4 is een 0, haar buur 3 heeft een bal en blijft dicht
  assert.deepStrictEqual(uit.geopend, [{ cel: 4, getal: 0 }]);
  assert.strictEqual(NV.isOpen(r3, 3), false);
  assert.strictEqual(r3.fase, 'bezig');
  assert.strictEqual(NV.weg(r3, 3), 'weg');
  NV.open(r3, 3);
  assert.strictEqual(NV.isOpen(r3, 2), true, 'de 0 op 3 opent 2');
  assert.strictEqual(r3.fase, 'gewonnen');
  assert.strictEqual(r3.ooitFout, true);
});

test('replay: echte winst geeft tijd van de laatste actie, 3BV en sterren', () => {
  const acties = speelPerfect('t1', 'NG', 0);
  assert.ok(acties.length >= 2);
  acties.forEach((a, k) => {
    assert.strictEqual(a[0], 200 * (k + 1));
    assert.strictEqual(a[1], 'open');
  });
  const uit = NV.replay('t1', 'NG', 0, acties);
  assert.deepStrictEqual(uit, {
    fase: 'gewonnen',
    tijdMs: acties[acties.length - 1][0],
    bv3: NV.bv3(8, 8, T1.bladen),
    sterren: true,
    intervallen: new Array(acties.length - 1).fill(200)
  });
});

test('replay: elk niveau, verschillende eerste cellen', () => {
  const kies = NV.makeRng('replay-cel');
  for (const k of cfg.game.volgorde) {
    const { cols, rows } = cfg.game.niveaus[k];
    for (let s = 0; s < 5; s++) {
      const cel = NV.rngInt(kies, cols * rows);
      const acties = speelPerfect('rp-' + s, k, cel);
      const a = NV.replay('rp-' + s, k, cel, acties);
      const b = NV.replay('rp-' + s, k, cel, acties);
      assert.deepStrictEqual(a, b, 'zelfde invoer, zelfde uitkomst');
      assert.strictEqual(a.fase, 'gewonnen');
      assert.strictEqual(a.sterren, true);
      assert.strictEqual(a.tijdMs, acties.length ? acties[acties.length - 1][0] : 0);
    }
  }
});

test('replay: juiste bal houdt de sterren, een bal weghalen kost ze', () => {
  const acties = speelPerfect('t1', 'NG', 0);
  const blad = eersteBlad(T1);
  const juist = NV.replay('t1', 'NG', 0, [[100, 'bal', blad]].concat(acties));
  assert.strictEqual(juist.fase, 'gewonnen');
  assert.strictEqual(juist.sterren, true);
  assert.strictEqual(juist.intervallen[0], 100);

  const weg = NV.replay('t1', 'NG', 0, [[100, 'bal', blad], [150, 'weg', blad]].concat(acties));
  assert.strictEqual(weg.fase, 'gewonnen');
  assert.strictEqual(weg.sterren, false);
  assert.strictEqual(weg.tijdMs, acties[acties.length - 1][0]);
});

test('replay: verloren ronde', () => {
  const blad = eersteBlad(T1);
  const uit = NV.replay('t1', 'NG', 0, [[300, 'open', blad]]);
  assert.strictEqual(uit.fase, 'verloren');
  assert.strictEqual(uit.sterren, false);
  assert.strictEqual(uit.tijdMs, 300);
  assert.deepStrictEqual(uit.intervallen, []);
  assert.throws(() => NV.replay('t1', 'NG', 0, [[300, 'open', blad], [400, 'open', 63]]), /actie/);
});

test('replay: zonder acties', () => {
  const uit = NV.replay('t1', 'NG', 0, []);
  assert.strictEqual(uit.fase, 'bezig');
  assert.strictEqual(uit.tijdMs, 0);
  assert.strictEqual(uit.sterren, false);
  assert.deepStrictEqual(uit.intervallen, []);
});

test('replay: acties die niets veranderen gooien niet', () => {
  const acties = speelPerfect('t1', 'NG', 0);
  const blad = eersteBlad(T1);
  let dicht = -1;
  const r = NV.startRonde(NV.alsBord(T1), 0);
  for (let i = 0; i < 64; i++) if (!NV.isOpen(r, i) && !T1.bladen[i]) { dicht = i; break; }
  const nutteloos = [
    [10, 'open', 0],          // al open
    [20, 'bal', 0],           // bal op een open cel
    [30, 'weg', blad],        // weg zonder bal: geen fout
    [40, 'akkoord', dicht],   // akkoord op een dichte cel
    [50, 'akkoord', 0],       // akkoord op een 0
    [60, 'bal', blad],
    [70, 'open', blad]        // open op een bal
  ];
  const uit = NV.replay('t1', 'NG', 0, nutteloos.concat(acties));
  assert.strictEqual(uit.fase, 'gewonnen');
  assert.strictEqual(uit.sterren, true);
  assert.strictEqual(uit.intervallen.length, nutteloos.length + acties.length - 1);
});

test('replay: actie na de winst gooit', () => {
  const acties = speelPerfect('t1', 'NG', 0);
  const laatste = acties[acties.length - 1][0];
  assert.throws(() => NV.replay('t1', 'NG', 0, acties.concat([[laatste + 200, 'open', 0]])), /actie/);
  assert.throws(() => NV.replay('t1', 'NG', 0, acties.concat([[laatste + 200, 'weg', 0]])), /actie/);
});

test('replay: dalende ms gooit', () => {
  const acties = speelPerfect('t1', 'NG', 0).map((a) => a.slice());
  acties[1][0] = acties[0][0] - 1;
  assert.throws(() => NV.replay('t1', 'NG', 0, acties), /actie/);
  // gelijke ms mag (twee acties in dezelfde milliseconde)
  const gelijk = speelPerfect('t1', 'NG', 0).map((a) => a.slice());
  gelijk[1][0] = gelijk[0][0];
  assert.strictEqual(NV.replay('t1', 'NG', 0, gelijk).fase, 'gewonnen');
});

test('replay: onbekende soort gooit', () => {
  assert.throws(() => NV.replay('t1', 'NG', 0, [[200, 'vlag', 0]]), /actie/);
  assert.throws(() => NV.replay('t1', 'NG', 0, [[200, 'toString', 0]]), /actie/);
  assert.throws(() => NV.replay('t1', 'NG', 0, [[200, 'open']]), /cel/);
  assert.throws(() => NV.replay('t1', 'NG', 0, [[200, 'open', 64]]), /cel/);
  assert.throws(() => NV.replay('t1', 'NG', 0, ['open']), /actie/);
  assert.throws(() => NV.replay('t1', 'NG', 0, [[-1, 'open', 0]]), /actie/);
  assert.throws(() => NV.replay('t1', 'NG', 0, 'open'), /actie/);
});
