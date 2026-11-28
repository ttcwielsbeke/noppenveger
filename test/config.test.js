// Tests voor de instellingen
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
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
});

// 'local' tot het live gaat, daarna 'supabase' (README, Live zetten stap 4): beide zijn goed
test('provider is local of supabase', () => {
  assert.ok(['local', 'supabase'].includes(cfg.board.provider), 'provider: ' + cfg.board.provider);
});

// na een versiewissel mag de browser geen oude bestanden uit zijn cache halen (README, versie verhogen)
test('index.html laadt elk eigen script en stylesheet met ?v=<version>', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const tags = [];
  const re = /<(script|link)\b[^>]*\b(src|href)="([^"]+)"[^>]*>/g;
  let m;
  while ((m = re.exec(html))) {
    const [tag, soort, , url] = m;
    if (/^https?:/.test(url)) continue;                                    // Google Fonts
    if (soort === 'link' && !/rel="stylesheet"/.test(tag)) continue;       // icoon, canonical
    tags.push(url);
  }
  assert.ok(tags.length >= 15, 'gevonden: ' + tags.length);
  for (const url of tags) assert.ok(url.endsWith('?v=' + cfg.game.version), url);
});
