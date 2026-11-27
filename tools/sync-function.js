// Kopieert de spellogica byte voor byte naar de Edge Function, zodat de server exact dezelfde code
// afspeelt als de browser. Draai na elke wijziging aan de spellogica: node tools/sync-function.js
// (test/sync.test.js faalt zolang de kopie verschilt.)
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const dest = path.join(root, 'supabase', 'functions', '_shared');
// enkel de pure spellogica, in laadvolgorde; nooit de UI (kluis.js, de schermen, ...)
const NAMES = ['config', 'rng', 'bord', 'spel'];

if (require.main === module) {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of NAMES) {
    fs.copyFileSync(path.join(root, name + '.js'), path.join(dest, name + '.js'));
    console.log('gekopieerd: ' + name + '.js -> supabase/functions/_shared/' + name + '.js');
  }
}
module.exports = { NAMES };
