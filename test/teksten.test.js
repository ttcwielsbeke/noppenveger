// Tests voor de teksten: ticker, quips en meldingen (ontwerp §3.3, stijlgids §2)
const test = require('node:test');
const assert = require('node:assert');
require('../teksten.js');
const T = globalThis.NV.TEKSTEN;

const KOP = 'Materiaalcommissie verstopt noppenbladen in de sporthal. Bestuur ontkent elke betrokkenheid.';

test('ticker heeft 8 tot 12 kopjes', () => {
  assert.ok(Array.isArray(T.ticker));
  assert.ok(T.ticker.length >= 8 && T.ticker.length <= 12, 'aantal: ' + T.ticker.length);
});

test('de krantenkop van het spel staat letterlijk in de ticker', () => {
  assert.ok(T.ticker.includes(KOP));
});

// De krantenkop van het spel zelf (92 tekens, vastgelegd in het ontwerp) is de enige uitzondering op 90.
test('elk kopje en elke quip is niet leeg en hoogstens 90 tekens', () => {
  const alles = [].concat(T.ticker, T.quipWinst, T.quipVerlies);
  for (const s of alles) {
    assert.strictEqual(typeof s, 'string');
    assert.ok(s.trim().length > 0, 'leeg');
    if (s === KOP) continue;
    assert.ok(s.length <= 90, 'te lang (' + s.length + '): ' + s);
  }
});

test('er zijn quips voor winst en voor verlies', () => {
  assert.ok(Array.isArray(T.quipWinst) && T.quipWinst.length >= 3);
  assert.ok(Array.isArray(T.quipVerlies) && T.quipVerlies.length >= 3);
});

test('geen dubbele teksten', () => {
  const alles = [].concat(T.ticker, T.quipWinst, T.quipVerlies);
  assert.strictEqual(new Set(alles).size, alles.length);
});

test('meldingen zoals in het bouwplan', () => {
  const m = T.meldingen;
  assert.strictEqual(m.leeg, 'ballenkar leeg!');
  assert.strictEqual(m.net, 'bal in het net');
  assert.strictEqual(m.oefen, 'geen verbinding: oefenronde');
  assert.strictEqual(m.opslag, 'opslag…');
  assert.strictEqual(m.stijg('C'), 'je stijgt naar C!');
  assert.strictEqual(m.stijg('NG'), 'je stijgt naar NG!');
});

// een oefenronde zegt eerlijk waarom (eindreview punt 3)
test('oefenronde: de melding zegt waarom', () => {
  const m = T.meldingen;
  assert.strictEqual(m.oefenMelding('lokaal'), 'oefenronde');                        // provider local of ?lokaal
  assert.strictEqual(m.oefenMelding('rate'), 'even te druk: oefenronde');            // 429
  assert.strictEqual(m.oefenMelding('version'), 'herlaad de pagina voor een nieuwe versie: oefenronde'); // 426
  assert.strictEqual(m.oefenMelding(undefined), 'geen verbinding: oefenronde');      // geen antwoord, time-out
  assert.strictEqual(m.oefenMelding(null), 'geen verbinding: oefenronde');
  assert.strictEqual(m.oefenMelding('error'), 'serverfout: oefenronde');             // elke andere weigering
  assert.strictEqual(m.oefenMelding('format'), 'serverfout: oefenronde');
  assert.strictEqual(m.oefenMelding('toString'), 'serverfout: oefenronde');          // geen sleutel uit Object.prototype
  assert.strictEqual(m.oefenMelding('net'), 'geen verbinding: oefenronde');
});
