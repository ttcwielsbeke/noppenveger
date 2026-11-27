// De Edge Function speelt rondes af met een kopie van de spellogica: die moet gelijk zijn aan het origineel.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { NAMES } = require('../tools/sync-function.js');

const root = path.join(__dirname, '..');
const shared = path.join(root, 'supabase', 'functions', '_shared');
// regeleinden tellen niet (git zet ze op Windows soms om), de inhoud wel
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

test('de kopieën voor de Edge Function zijn gelijk aan de originelen', () => {
  for (const name of NAMES) {
    const original = read(path.join(root, name + '.js'));
    const copy = read(path.join(shared, name + '.js'));
    assert.ok(original === copy, name + '.js verschilt; draai node tools/sync-function.js');
  }
});

test('de functie krijgt enkel pure spellogica (geen UI, geen DOM)', () => {
  const files = fs.readdirSync(shared).sort();
  assert.deepEqual(files, NAMES.map((n) => n + '.js').sort());
  for (const f of files) assert.ok(!/\b(document|window)\./.test(read(path.join(shared, f))), f);
});
