// Meting van maakBord (ontwerp §5.3): per niveau 300 borden, gemiddelde en slechtste
// aantal pogingen en tijd. Draaien vanuit noppenveger/: node tools/meet.js
// Doel: niveau A hoogstens 50 ms op de pc (een gsm is ±3× trager → 150 ms).
const path = require('path');
const { performance } = require('perf_hooks');
require(path.join(__dirname, '..', 'config.js'));
require(path.join(__dirname, '..', 'rng.js'));
require(path.join(__dirname, '..', 'bord.js'));
const NV = globalThis.NV;
const game = globalThis.NV_CONFIG.game;

const AANTAL = 300;
const kies = NV.makeRng('meet');   // eerste cel per bord

// opwarmen: de JIT van node eerst wakker maken, anders telt de traagheid van de eerste borden mee
for (let s = 0; s < 50; s++) NV.maakBord('opwarm-' + s, 'C', 0);

const rijen = [];
for (const k of game.volgorde) {
  const { cols, rows, bladen } = game.niveaus[k];
  let somP = 0, maxP = 0, somMs = 0, maxMs = 0;
  for (let s = 0; s < AANTAL; s++) {
    const cel = NV.rngInt(kies, cols * rows);
    const t0 = performance.now();
    const m = NV.maakBord('meet-' + s, k, cel);
    const ms = performance.now() - t0;
    somP += m.pogingen; if (m.pogingen > maxP) maxP = m.pogingen;
    somMs += ms; if (ms > maxMs) maxMs = ms;
  }
  rijen.push({
    niveau: k,
    bord: cols + '×' + rows + '/' + bladen,
    'pogingen gem': +(somP / AANTAL).toFixed(1),
    'pogingen max': maxP,
    'ms gem': +(somMs / AANTAL).toFixed(2),
    'ms max': +maxMs.toFixed(2)
  });
}
console.log('maakBord, ' + AANTAL + ' borden per niveau (node ' + process.version + ')');
console.table(rijen);
