// Tests voor de instellingen
const test = require('node:test');
const assert = require('node:assert');
require('../config.js');
const cfg = globalThis.NV_CONFIG;

test('niveaus volgens het ontwerp', () => {
  assert.deepStrictEqual(cfg.game.niveaus, {
    NG: { cols: 8, rows: 8, bladen: 8 },
    E: { cols: 9, rows: 10, bladen: 12 },
    D: { cols: 9, rows: 12, bladen: 18 },
    C: { cols: 10, rows: 14, bladen: 26 },
    B: { cols: 11, rows: 15, bladen: 33 },
    A: { cols: 12, rows: 16, bladen: 43 }
  });
  assert.deepStrictEqual(cfg.game.volgorde, ['NG', 'E', 'D', 'C', 'B', 'A']);
  for (const k of cfg.game.volgorde) assert.ok(cfg.game.niveaus[k].cols <= 12);
  assert.strictEqual(cfg.board.provider, 'local');
});
