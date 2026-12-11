// Tests voor de controles van de Edge Function noppenveger (ontwerp §5.4, §6.1 en §6.2)
const test = require('node:test');
const assert = require('node:assert/strict');
const { speelPerfect } = require('./bots.js');
const core = require('../supabase/functions/noppenveger/core.js');
const NV = globalThis.NV;
const cfg = globalThis.NV_CONFIG.game;

const SECRET = 'ab'.repeat(32);
const GAME_ID = '3f2a9c1e-7b4d-4e58-9a6c-1d2e3f4a5b6c';
// 28 november 2026, 15:00 in Brussel (UTC+1)
const NU = new Date('2026-11-28T14:00:00Z');
const SEED = '9f3a6c1e2b7d4058';
const NIVEAU = 'E';          // 9 × 10, dus cellen 0..89
const CEL = 27;
const MAAK = NV.maakBord(SEED, NIVEAU, CEL);
const BV3 = NV.bv3(MAAK.cols, MAAK.rows, MAAK.bladen);

// alle tikken een vast stuk later, zodat de laatste op doelMs valt (de afstand tussen de tikken blijft)
function opTijd(acties, doelMs) {
  const d = doelMs - acties[acties.length - 1][0];
  return acties.map((a) => [a[0] + d, a[1], a[2]]);
}
const kopie = (acties) => acties.map((a) => a.slice());

// een echte winst van 10 s: tikken om de 200 ms, de laatste op 10 000 ms
const TIJD = 10000;
const ECHT = opTijd(speelPerfect(SEED, NIVEAU, CEL), TIJD);
const ms = (n) => new Date(NU.getTime() - n);

// de rij in veger_games; standaard tikte de speler 11 s geleden voor het eerst (1 s netwerk)
const game = (extra) => Object.assign({
  seed: SEED, niveau: NIVEAU, eerste_cel: CEL, first_tap_at: ms(TIJD + 1000), used_at: null
}, extra);
const body = (extra) => Object.assign({
  game_id: GAME_ID, name: 'Jo', secret: SECRET, version: cfg.version, acties: ECHT, tijdMs: TIJD, devtools: false
}, extra);
const check = (b, g, nu) => core.checkSubmit(b, g === undefined ? game() : g, nu || NU);
const zelfde = (r, status, code) => {
  assert.equal(r.ok, false);
  assert.equal(r.status, status);
  assert.equal(r.code, code);
  assert.equal(r.message, core.MESSAGES[code]);
};

test('de proefronde is echt: gewonnen, minstens 3 tikken, niet verdacht', () => {
  assert.ok(ECHT.length >= 3);
  assert.equal(NV.replay(SEED, NIVEAU, CEL, ECHT).fase, 'gewonnen');
  assert.ok(BV3 * 1000 / TIJD <= cfg.verdachtVanaf);
});

test('echte ronde: ok, met herberekende tijd', () => {
  const r = check(body());
  assert.equal(r.ok, true);
  assert.equal(r.run.name, 'Jo');
  assert.equal(r.run.secretHex, SECRET);
  assert.equal(r.run.niveau, NIVEAU);
  assert.equal(r.run.dag, '2026-11-28');
  assert.equal(r.run.tijdMs, TIJD);
  assert.equal(r.run.bv3, BV3);
  assert.equal(r.run.sterren, true);
  assert.equal(r.run.tijdAfwijking, false);
  assert.deepEqual(r.run.flags, {
    verdacht: false, devtools: false, bv3PerS: BV3 * 1000 / TIJD, ritmeSpreiding: 0, verstrekenMs: TIJD + 1000
  });
});

test('echte ronde: ook als body.tijdMs 1 is telt de herberekende tijd (en tijdAfwijking staat aan)', () => {
  const r = check(body({ tijdMs: 1 }));
  assert.equal(r.ok, true);
  assert.equal(r.run.tijdMs, TIJD);
  assert.equal(r.run.tijdAfwijking, true);
});

test('naam wordt opgekuist; het geheim gaat ongewijzigd door', () => {
  const r = check(body({ name: '  Jo \u0007  Boer  ' }));
  assert.equal(r.ok, true);
  assert.equal(r.run.name, 'Jo Boer');
});

test('verzonnen acties: 400 replay', () => {
  // de winst van een ander bord: tikt ergens een blad of gaat door na het einde
  zelfde(check(body({ acties: speelPerfect('0123456789abcdef', NIVEAU, CEL) })), 400, 'replay');
});

test('een halve ronde (niet gewonnen): 400 replay', () => {
  const half = opTijd(ECHT.slice(0, -1), TIJD);
  zelfde(check(body({ acties: half })), 400, 'replay');
});

test('verloren ronde: 400 replay', () => {
  let blad = -1;
  for (let i = 0; i < MAAK.bladen.length && blad < 0; i++) if (MAAK.bladen[i]) blad = i;
  const acties = kopie(ECHT.slice(0, 2)).concat([[TIJD, 'open', blad]]);
  zelfde(check(body({ acties })), 400, 'replay');
});

test('een actie na de winst: 400 replay', () => {
  const acties = kopie(ECHT);
  acties[acties.length - 1][0] = TIJD - 100;
  acties.push([TIJD, 'open', CEL]);
  zelfde(check(body({ acties })), 400, 'replay');
});

test('oude versie: 426', () => {
  zelfde(check(body({ version: cfg.version - 1 })), 426, 'version');
  zelfde(check(body({ version: cfg.version + 1 })), 426, 'version');
});

test('ronde al ingestuurd (used_at gezet): 400 ronde', () => {
  zelfde(check(body(), game({ used_at: ms(500) })), 400, 'ronde');
});

test('ronde ouder dan 60 min: 400 ronde', () => {
  zelfde(check(body(), game({ first_tap_at: ms(cfg.maxRondeMs + 1) })), 400, 'ronde');
  // precies 60 minuten is nog een ronde (dan valt hij wel door op de klok)
  assert.notEqual(check(body(), game({ first_tap_at: ms(cfg.maxRondeMs) })).code, 'ronde');
});

test('geen of kapotte ronde: 400 ronde', () => {
  zelfde(check(body(), null), 400, 'ronde');
  zelfde(check(body(), game({ first_tap_at: 'gisteren' })), 400, 'ronde');
  zelfde(check(body(), game({ first_tap_at: new Date('nee') })), 400, 'ronde');
});

test('tijden samengedrukt: 400 replay', () => {
  // echte acties met een tijd van 10 s, maar de eerste tik was 30 s geleden
  zelfde(check(body(), game({ first_tap_at: ms(30000) })), 400, 'replay');
});

test('sneller dan de klok: 400 replay', () => {
  // tijdMs groter dan verstreken: de gsm zou langer gespeeld hebben dan er tijd voorbij is
  zelfde(check(body(), game({ first_tap_at: ms(TIJD - 1) })), 400, 'replay');
});

test('binnen de speling: ok', () => {
  assert.equal(check(body(), game({ first_tap_at: ms(TIJD + 3900) })).ok, true);
  assert.equal(check(body(), game({ first_tap_at: ms(TIJD + cfg.klokSpelingMs) })).ok, true);  // de rand telt mee
  assert.equal(check(body(), game({ first_tap_at: ms(TIJD) })).ok, true);                      // geen netwerk
  zelfde(check(body(), game({ first_tap_at: ms(TIJD + cfg.klokSpelingMs + 1) })), 400, 'replay');
});

test('de klok gebruikt de herberekende tijd, niet body.tijdMs', () => {
  // wie een kleine tijdMs opgeeft, komt daarmee niet door een klok die 30 s zegt
  zelfde(check(body({ tijdMs: 29000 }), game({ first_tap_at: ms(30000) })), 400, 'replay');
});

test('twee acties binnen 30 ms: 400 format', () => {
  const acties = kopie(ECHT);
  acties[1][0] = acties[0][0] + cfg.minTikMs - 1;
  zelfde(check(body({ acties })), 400, 'format');
  // precies 30 ms mag
  acties[1][0] = acties[0][0] + cfg.minTikMs;
  assert.equal(check(body({ acties })).ok, true);
});

test('het tempo komt na herberekening en klok (stap 6)', () => {
  const acties = kopie(ECHT);
  acties[1][0] = acties[0][0] + 1;
  zelfde(check(body({ acties }), game({ first_tap_at: ms(30000) })), 400, 'replay');
});

test('meer dan 3000 acties: 400 format', () => {
  const veel = [];
  for (let k = 0; k <= cfg.maxActies; k++) veel.push([100 * k, 'bal', 0]);
  assert.equal(veel.length, cfg.maxActies + 1);
  zelfde(check(body({ acties: veel })), 400, 'format');
});

test('cel buiten het bord: 400 format', () => {
  const met = (cel) => { const a = kopie(ECHT); a[0][2] = cel; return body({ acties: a }); };
  zelfde(check(met(MAAK.cols * MAAK.rows)), 400, 'format');
  zelfde(check(met(-1)), 400, 'format');
  zelfde(check(met(1.5)), 400, 'format');
  zelfde(check(met('3')), 400, 'format');
});

test('vorm van de acties: 400 format', () => {
  const met = (fn) => { const a = kopie(ECHT); fn(a); return body({ acties: a }); };
  zelfde(check(body({ acties: 'open' })), 400, 'format');
  zelfde(check(body({ acties: null })), 400, 'format');
  zelfde(check(met((a) => { a[2][0] = a[1][0] - 1; })), 400, 'format');        // ms dalend
  zelfde(check(met((a) => { a[0][0] = 200.5; })), 400, 'format');               // geen breuken
  zelfde(check(met((a) => { a[0][0] = -1; })), 400, 'format');
  zelfde(check(met((a) => { a[0][0] = '200'; })), 400, 'format');
  zelfde(check(met((a) => { a[0][1] = 'boem'; })), 400, 'format');              // onbekende soort
  zelfde(check(met((a) => { a[0] = [200, 'open']; })), 400, 'format');          // te kort
  zelfde(check(met((a) => { a[0] = [200, 'open', 3, 'extra']; })), 400, 'format');
  zelfde(check(met((a) => { a[0] = 'open'; })), 400, 'format');
});

test('vorm van de inzending: 400 format', () => {
  zelfde(check(null), 400, 'format');
  zelfde(check([]), 400, 'format');
  zelfde(check(body({ game_id: 'abc' })), 400, 'format');
  zelfde(check(body({ game_id: 7 })), 400, 'format');
  zelfde(check(body({ secret: 'AB'.repeat(32) })), 400, 'format');   // hoofdletters: niet wat de gsm maakt
  zelfde(check(body({ secret: 'ab'.repeat(31) })), 400, 'format');
  zelfde(check(body({ name: ' \u0007 ' })), 400, 'format');
  zelfde(check(body({ name: 7 })), 400, 'format');
  zelfde(check(body({ version: '1' })), 400, 'format');
  zelfde(check(body({ tijdMs: '10000' })), 400, 'format');
  zelfde(check(body({ tijdMs: -1 })), 400, 'format');
});

test('volgorde: vorm → versie → ronde → herberekening', () => {
  // slechte vorm wint van een oude versie
  zelfde(check(body({ version: 0, acties: 'open' })), 400, 'format');
  // oude versie wint van een gebruikte ronde
  zelfde(check(body({ version: 0 }), game({ used_at: ms(1) })), 426, 'version');
  // een gebruikte ronde wint van een verzonnen inzending
  zelfde(check(body({ acties: [[200, 'open', 0]] }), game({ used_at: ms(1) })), 400, 'ronde');
});

test('verdacht bij 3BV/s boven verdachtVanaf, maar toch ok', () => {
  // dezelfde tikken, maar om de 30 ms
  const snel = ECHT.map((a, k) => [cfg.minTikMs * (k + 1), a[1], a[2]]);
  const tijd = cfg.minTikMs * snel.length;
  const r = check(body({ acties: snel, tijdMs: tijd }), game({ first_tap_at: ms(tijd + 500) }));
  assert.equal(r.ok, true);
  assert.equal(r.run.tijdMs, tijd);
  assert.equal(r.run.flags.bv3PerS, BV3 * 1000 / tijd);
  assert.ok(r.run.flags.bv3PerS > cfg.verdachtVanaf);
  assert.equal(r.run.flags.verdacht, true);
});

test('devtools wordt doorgegeven, weigert niets', () => {
  const r = check(body({ devtools: true }));
  assert.equal(r.ok, true);
  assert.equal(r.run.flags.devtools, true);
  // enkel true telt; al de rest is gewoon geen vlag
  for (const v of ['ja', 1, null, undefined]) {
    const s = check(body({ devtools: v }));
    assert.equal(s.ok, true);
    assert.equal(s.run.flags.devtools, false);
  }
});

test('ritmeSpreiding: standaardafwijking gedeeld door het gemiddelde van de intervallen', () => {
  const acties = kopie(ECHT);
  acties[0][0] = acties[1][0] - 100;   // eerste interval 100 ms, de rest 200 ms
  const r = check(body({ acties }));
  assert.equal(r.ok, true);
  const iv = [];
  for (let k = 1; k < acties.length; k++) iv.push(acties[k][0] - acties[k - 1][0]);
  const gem = iv.reduce((s, x) => s + x, 0) / iv.length;
  const sd = Math.sqrt(iv.reduce((s, x) => s + (x - gem) * (x - gem), 0) / iv.length);
  assert.ok(Math.abs(r.run.flags.ritmeSpreiding - sd / gem) < 1e-12);
  assert.ok(r.run.flags.ritmeSpreiding > 0);
});

test('ritmeSpreiding is 0 bij minder dan 3 acties of een gemiddelde van 0', () => {
  assert.equal(core.ritmeSpreiding([]), 0);
  assert.equal(core.ritmeSpreiding([250]), 0);           // 2 acties
  assert.equal(core.ritmeSpreiding([0, 0, 0]), 0);
  assert.ok(Math.abs(core.ritmeSpreiding([100, 300]) - 0.5) < 1e-12);
});

test('dag in Brussel, ook rond middernacht en in de zomer', () => {
  assert.equal(core.brusselsDate(new Date('2026-11-28T22:59:00Z')), '2026-11-28');
  assert.equal(core.brusselsDate(new Date('2026-11-28T23:30:00Z')), '2026-11-29');   // UTC+1
  assert.equal(core.brusselsDate(new Date('2026-07-01T22:30:00Z')), '2026-07-02');   // UTC+2
  const r = check(body(), game({ first_tap_at: new Date('2026-11-28T23:29:49Z') }), new Date('2026-11-28T23:30:00Z'));
  assert.equal(r.ok, true);
  assert.equal(r.run.dag, '2026-11-29');
});

test('cleanName: zoals NOPPENLADDER', () => {
  assert.equal(core.cleanName('  Jo   Boermans '), 'Jo Boermans');
  assert.equal(core.cleanName('a\u0000b\u007fc'), 'abc');
  assert.equal(core.cleanName(null), '');
  assert.equal(core.cleanName('x'.repeat(20)), 'x'.repeat(16));
  assert.equal(core.cleanName('a'.repeat(15) + '\u{1F3D3}z'), 'a'.repeat(15) + '\u{1F3D3}');  // emoji blijft heel
});

test('MESSAGES: alle codes, in het Nederlands', () => {
  for (const c of ['format', 'replay', 'version', 'ronde', 'name', 'copy', 'rate', 'origin', 'error']) {
    assert.equal(typeof core.MESSAGES[c], 'string', c);
    assert.ok(core.MESSAGES[c].length > 0, c);
  }
  assert.equal(core.MESSAGES.version, 'Herlaad de pagina om je tijd te bewaren.');
  assert.equal(core.MESSAGES.ronde, 'Deze ronde telt niet meer.');
  assert.equal(core.MESSAGES.replay, 'Deze ronde klopt niet.');
  assert.equal(core.MESSAGES.name, 'Deze naam is al in gebruik op een ander toestel.');
});

/* ---------- opslag ---------- */

test('checkOpslag: geldig → ok', () => {
  assert.deepEqual(core.checkOpslag({ niveau: 'E', eersteCel: 27, version: cfg.version }),
    { ok: true, niveau: 'E', eersteCel: 27 });
  assert.equal(core.checkOpslag({ niveau: 'A', eersteCel: 12 * 16 - 1, version: cfg.version }).ok, true);
  assert.equal(core.checkOpslag({ niveau: 'NG', eersteCel: 0, version: cfg.version }).ok, true);
});

test('checkOpslag: niveau Z → 400', () => {
  zelfde(core.checkOpslag({ niveau: 'Z', eersteCel: 0, version: cfg.version }), 400, 'format');
  zelfde(core.checkOpslag({ niveau: 'toString', eersteCel: 0, version: cfg.version }), 400, 'format');
  zelfde(core.checkOpslag({ eersteCel: 0, version: cfg.version }), 400, 'format');
});

test('checkOpslag: cel −1 → 400 (en andere cellen buiten het bord)', () => {
  zelfde(core.checkOpslag({ niveau: 'E', eersteCel: -1, version: cfg.version }), 400, 'format');
  zelfde(core.checkOpslag({ niveau: 'E', eersteCel: 90, version: cfg.version }), 400, 'format');
  zelfde(core.checkOpslag({ niveau: 'E', eersteCel: 2.5, version: cfg.version }), 400, 'format');
  zelfde(core.checkOpslag({ niveau: 'E', eersteCel: '3', version: cfg.version }), 400, 'format');
});

test('checkOpslag: oude versie → 426', () => {
  zelfde(core.checkOpslag({ niveau: 'E', eersteCel: 27, version: cfg.version - 1 }), 426, 'version');
});

test('checkOpslag: geen object of geen versie → 400', () => {
  zelfde(core.checkOpslag(null), 400, 'format');
  zelfde(core.checkOpslag([]), 400, 'format');
  zelfde(core.checkOpslag({ niveau: 'E', eersteCel: 27 }), 400, 'format');
  zelfde(core.checkOpslag({ niveau: 'E', eersteCel: 27, version: '1' }), 400, 'format');
});
