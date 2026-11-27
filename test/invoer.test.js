// Tests voor de drukLogica: tik, lang drukken, rechtsklik
const test = require('node:test');
const assert = require('node:assert');
require('../invoer.js');
const NV = globalThis.NV;

test('kort drukken is een tik', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(7, 1000);
  assert.strictEqual(d.tik(1100), null);
  assert.deepStrictEqual(d.op(7, 1150), { soort: 'tik', cel: 7 });
});

test('lang drukken is een bal', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(7, 1000);
  assert.strictEqual(d.tik(1449), null);
  assert.deepStrictEqual(d.tik(1450), { soort: 'lang', cel: 7 });
  assert.strictEqual(d.tik(1500), null, 'maar één keer');
});

test('lang drukken geeft geen tik bij loslaten', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(7, 1000);
  assert.deepStrictEqual(d.tik(1500), { soort: 'lang', cel: 7 });
  assert.strictEqual(d.op(7, 1700), null);
});

test('loslaten na langMs zonder tik() telt als lang, nooit allebei', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(3, 1000);
  assert.deepStrictEqual(d.op(3, 1600), { soort: 'lang', cel: 3 });
  assert.strictEqual(d.tik(1700), null);
});

test('schuiven annuleert', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(7, 1000);
  assert.strictEqual(d.op(8, 1100), null);
  assert.strictEqual(d.op(7, 1200), null);
  d.neer(7, 2000);
  d.weg();
  assert.strictEqual(d.tik(2600), null);
  assert.strictEqual(d.op(7, 2700), null);
});

test('rechtsklik is lang', () => {
  const d = NV.drukLogica({ langMs: 450 });
  assert.deepStrictEqual(d.rechts(12), { soort: 'lang', cel: 12 });
});

test('een nieuwe druk begint schoon', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(1, 0);
  d.tik(500);
  d.op(1, 600);
  d.neer(2, 1000);
  assert.deepStrictEqual(d.op(2, 1100), { soort: 'tik', cel: 2 });
});

test('rechtsklik na een lang drukken geeft geen tweede lang', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(7, 1000);
  assert.deepStrictEqual(d.tik(1450), { soort: 'lang', cel: 7 });
  assert.strictEqual(d.rechts(7), null);
});

test('rechtsklik tijdens een druk (ctrl-klik) geeft lang en geen tik of tweede lang', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(7, 1000);
  assert.deepStrictEqual(d.rechts(7), { soort: 'lang', cel: 7 });
  assert.strictEqual(d.tik(1600), null);
  assert.strictEqual(d.op(7, 1700), null);
});

test('na een lang geeft een nieuw gebaar weer gewoon een tik', () => {
  const d = NV.drukLogica({ langMs: 450 });
  d.neer(7, 0); d.tik(500);
  d.neer(7, 1000);
  assert.deepStrictEqual(d.op(7, 1100), { soort: 'tik', cel: 7 });
});
