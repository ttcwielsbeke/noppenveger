/* Testhelpers: spelers die het bord spelen via de spelfuncties.
   speelPerfect kent het hele bord (dat mag, het is een test) en opent
   elke nog dichte veilige cel in indexvolgorde; cellen die een vroegere
   vloed al opende, slaat hij over. Hij legt geen ballen en doet dus
   nooit iets fout. Acties starten op 200 ms, telkens 200 ms verder. */
require('../config.js');
require('../rng.js');
require('../bord.js');
require('../spel.js');
const NV = globalThis.NV;

function speelPerfect(seed, niveau, cel) {
  const maak = NV.maakBord(seed, niveau, cel);
  const ronde = NV.startRonde(NV.alsBord(maak), cel);
  const acties = [];
  let ms = 200;
  for (let i = 0; i < maak.bladen.length && ronde.fase === 'bezig'; i++) {
    if (maak.bladen[i] || NV.isOpen(ronde, i)) continue;
    NV.open(ronde, i);
    acties.push([ms, 'open', i]);
    ms += 200;
  }
  if (ronde.fase !== 'gewonnen') throw new Error('speelPerfect won niet');
  return acties;
}

module.exports = { speelPerfect };
