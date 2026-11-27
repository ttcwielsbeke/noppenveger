/* ============================================================
   NOPPENVEGER — het bord
   Bladen leggen, de strenge oplosser (zonder gokken), 3BV en
   maakBord. Dit bestand draait in de browser, in de node-tests én
   letterlijk in de Edge Function op de server: zelfde seed +
   niveau + eerste cel → altijd byte voor byte hetzelfde bord.
   Daarom: enkel gehele bewerkingen, vaste lusvolgorde (index
   0 → n−1), getypte rijen, geen Math.random, geen Date, geen
   Map/Set-volgorde die de uitkomst bepaalt.
   Celnummers lopen rij per rij: cel = rij × cols + kolom.
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  /* ---------- burentabel ----------
     Per bordmaat één keer berekend: de buren van cel i staan in
     lijst[start[i]] … lijst[start[i + 1] − 1], oplopend. De cache is
     een gewoon object met sleutel "colsxrows"; enkel opzoeken,
     nooit erover lopen, dus de volgorde speelt geen rol. */
  const tabellen = {};

  function tabel(cols, rows) {
    const sleutel = cols + 'x' + rows;
    const bestaand = tabellen[sleutel];
    if (bestaand) return bestaand;
    const n = cols * rows;
    const start = new Int32Array(n + 1);
    const lijst = new Int32Array(n * 8);
    let p = 0;
    for (let i = 0; i < n; i++) {
      start[i] = p;
      const k = i % cols, r = (i - k) / cols;
      // rij erboven, eigen rij, rij eronder; telkens links → rechts: zo blijft het oplopend
      for (let dr = -1; dr <= 1; dr++) {
        const rr = r + dr;
        if (rr < 0 || rr >= rows) continue;
        for (let dk = -1; dk <= 1; dk++) {
          const kk = k + dk;
          if (kk < 0 || kk >= cols || (dr === 0 && dk === 0)) continue;
          lijst[p++] = rr * cols + kk;
        }
      }
    }
    start[n] = p;
    const t = { n, start, lijst };
    tabellen[sleutel] = t;
    return t;
  }

  function geldigeCel(cols, rows, i) {
    return Number.isInteger(i) && i >= 0 && i < cols * rows;
  }

  // de buren van cel i, oplopend (3 in een hoek, 5 op een rand, 8 in het midden)
  function buren(cols, rows, i) {
    const t = tabel(cols, rows);
    const uit = [];
    for (let p = t.start[i]; p < t.start[i + 1]; p++) uit.push(t.lijst[p]);
    return uit;
  }

  // hoeveel bladen er rond cel i liggen
  function telBuren(cols, rows, bladen, i) {
    const t = tabel(cols, rows);
    let g = 0;
    for (let p = t.start[i]; p < t.start[i + 1]; p++) g += bladen[t.lijst[p]] ? 1 : 0;
    return g;
  }

  /* ---------- bladen leggen ----------
     Toegelaten = elke cel behalve eersteCel en haar buren, in
     indexvolgorde (0 → n−1). Daarna een gedeeltelijke Fisher–Yates
     VOORWAARTS, precies zo (de server moet dit exact nadoen):
       voor k = 0, 1, …, aantal − 1:
         j = k + rngInt(rng, L − k)      (L = aantal toegelaten cellen)
         wissel toegelaten[k] en toegelaten[j]
     De eerste `aantal` cellen van de lijst krijgen een blad.
     Per oproep worden dus precies `aantal` getallen uit de rng
     getrokken; een volgende poging gaat verder in dezelfde reeks. */
  function legBladen(rng, cols, rows, aantal, eersteCel) {
    if (!geldigeCel(cols, rows, eersteCel)) throw new Error('cel');
    const t = tabel(cols, rows);
    const n = t.n;
    const verboden = new Uint8Array(n);
    verboden[eersteCel] = 1;
    for (let p = t.start[eersteCel]; p < t.start[eersteCel + 1]; p++) verboden[t.lijst[p]] = 1;
    const toegelaten = new Int32Array(n);
    let L = 0;
    for (let i = 0; i < n; i++) if (!verboden[i]) toegelaten[L++] = i;
    if (aantal > L || aantal < 0) throw new Error('te veel bladen');
    for (let k = 0; k < aantal; k++) {
      const j = k + NV.rngInt(rng, L - k);
      const tmp = toegelaten[k];
      toegelaten[k] = toegelaten[j];
      toegelaten[j] = tmp;
    }
    const bladen = new Uint8Array(n);
    for (let k = 0; k < aantal; k++) bladen[toegelaten[k]] = 1;
    return bladen;
  }

  /* ---------- de strenge oplosser (ontwerp §4.2) ----------
     Speelt het bord zoals een speler die nooit gokt. De oplosser
     kijkt enkel onder een cel (de bladen-rij) op het moment dat hij
     ze opent, en hij opent enkel cellen die hij bewezen veilig heeft;
     de getallen kent hij dus pas na het openen. Het totaal aantal
     bladen kent hij wel, net als de speler (de ballenkar).
     Regels:
       1. één getal: m = getal − gemarkeerde buren; m == 0 → alle
          gesloten buren veilig; m == aantal gesloten buren → bladen;
       2. deelverzameling: beperkingen (A, mA) en (B, mB) met A ⊂ B
          strikt → D = B \ A heeft d = mB − mA bladen; d == 0 → D
          veilig, d == |D| → D bladen;
       3. totaal (tenzij opties.totaal === false): blijven er 0 bladen
          over → al het dichte veilig; evenveel bladen als dichte
          cellen → alles bladen.
     De volgorde: regel 1 tot er niets meer verandert, dan regel 2,
     dan regel 3, en opnieuw van voren. Elke regel leidt enkel ware
     feiten af en meer kennis geeft nooit minder besluiten, dus het
     eindpunt (en dus true/false) hangt niet af van die volgorde;
     goedkoopste regels eerst is enkel sneller.
     Geeft true als elke cel zonder blad open is. */
  const GESLOTEN = 0, OPEN = 1, GEMARKEERD = 2;

  function losOp(cols, rows, bladen, eersteCel, opties) {
    const metTotaal = !(opties && opties.totaal === false);
    if (!geldigeCel(cols, rows, eersteCel)) throw new Error('cel');
    const t = tabel(cols, rows);
    const n = t.n, start = t.start, lijst = t.lijst;

    let aantal = 0;
    for (let i = 0; i < n; i++) aantal += bladen[i] ? 1 : 0;
    const doel = n - aantal;              // zoveel cellen moeten open

    const st = new Uint8Array(n);         // GESLOTEN / OPEN / GEMARKEERD
    const getal = new Int8Array(n);       // enkel ingevuld (en gelezen) voor open cellen
    const stapel = new Int32Array(n);
    let open = 0, gemarkeerd = 0, kapot = false;

    // opent cel i, met vloed: een 0 opent al zijn buren, herhaald
    function openMet(i) {
      if (st[i] !== GESLOTEN) return;
      let sp = 0;
      st[i] = OPEN;
      stapel[sp++] = i;
      while (sp > 0) {
        const c = stapel[--sp];
        // hier pas wordt gekeken wat eronder ligt
        if (bladen[c]) { kapot = true; return; } // kan niet bij een juiste oplosser: veiligheidsnet
        open++;
        let g = 0;
        for (let p = start[c]; p < start[c + 1]; p++) g += bladen[lijst[p]] ? 1 : 0;
        getal[c] = g;
        if (g === 0) {
          for (let p = start[c]; p < start[c + 1]; p++) {
            const b = lijst[p];
            if (st[b] === GESLOTEN) { st[b] = OPEN; stapel[sp++] = b; }
          }
        }
      }
    }

    function markeer(i) {
      if (st[i] !== GESLOTEN) return;
      st[i] = GEMARKEERD;
      gemarkeerd++;
    }

    // beperkingen voor regel 2: cellen plat in bCel, beperking q = bCel[bStart[q]] … (bLen[q] cellen), bM[q] bladen
    const bStart = new Int32Array(n), bLen = new Int32Array(n), bM = new Int32Array(n);
    const bCel = new Int32Array(n * 8);
    // per cel: in welke beperkingen ze zit (hoogstens 8)
    const inAantal = new Uint8Array(n), inLijst = new Int32Array(n * 8);
    const stempel = new Int32Array(n);    // stempel[cel] = q + 1 als cel in beperking q zit

    openMet(eersteCel);

    let veranderd = true;
    while (veranderd && !kapot && open < doel) {
      veranderd = false;

      // regel 1: één getal
      for (let c = 0; c < n; c++) {
        if (st[c] !== OPEN || getal[c] === 0) continue;
        let u = 0, f = 0;
        for (let p = start[c]; p < start[c + 1]; p++) {
          const s = st[lijst[p]];
          if (s === GESLOTEN) u++; else if (s === GEMARKEERD) f++;
        }
        if (u === 0) continue;
        const m = getal[c] - f;
        if (m === 0) {
          for (let p = start[c]; p < start[c + 1]; p++) openMet(lijst[p]);
          veranderd = true;
        } else if (m === u) {
          for (let p = start[c]; p < start[c + 1]; p++) markeer(lijst[p]);
          veranderd = true;
        }
        if (kapot) return false;
      }
      if (veranderd) continue;

      // regel 2: deelverzamelingen; enkel beperkingen die een cel delen worden vergeleken.
      // Gaan er tijdens deze ronde cellen open of krijgen ze een markering, dan blijven de
      // opgebouwde beperkingen toch ware feiten over het bord; de volgende ronde bouwt ze opnieuw.
      let q = 0, pc = 0;
      inAantal.fill(0);
      for (let c = 0; c < n; c++) {
        if (st[c] !== OPEN || getal[c] === 0) continue;
        let f = 0;
        const s0 = pc;
        for (let p = start[c]; p < start[c + 1]; p++) {
          const b = lijst[p], s = st[b];
          if (s === GESLOTEN) bCel[pc++] = b; else if (s === GEMARKEERD) f++;
        }
        if (pc === s0) continue;
        bStart[q] = s0; bLen[q] = pc - s0; bM[q] = getal[c] - f;
        for (let p = s0; p < pc; p++) { const b = bCel[p]; inLijst[b * 8 + inAantal[b]++] = q; }
        q++;
      }
      stempel.fill(0);
      for (let a = 0; a < q && !kapot; a++) {
        const aS = bStart[a], aL = bLen[a];
        for (let p = aS; p < aS + aL; p++) stempel[bCel[p]] = a + 1;
        // elke B ⊃ A bevat zeker de eerste cel van A
        const eerste = bCel[aS];
        for (let x = 0; x < inAantal[eerste]; x++) {
          const b = inLijst[eerste * 8 + x];
          const bS = bStart[b], bL = bLen[b];
          if (b === a || bL <= aL) continue;
          let gedeeld = 0;
          for (let p = bS; p < bS + bL; p++) if (stempel[bCel[p]] === a + 1) gedeeld++;
          if (gedeeld !== aL) continue;   // A zit niet helemaal in B
          const d = bM[b] - bM[a], dL = bL - aL;
          if (d === 0) {
            for (let p = bS; p < bS + bL; p++) {
              const cel = bCel[p];
              if (stempel[cel] !== a + 1 && st[cel] === GESLOTEN) { openMet(cel); veranderd = true; }
            }
          } else if (d === dL) {
            for (let p = bS; p < bS + bL; p++) {
              const cel = bCel[p];
              if (stempel[cel] !== a + 1 && st[cel] === GESLOTEN) { markeer(cel); veranderd = true; }
            }
          }
          if (kapot) break;
        }
      }
      if (kapot) return false;
      if (veranderd) continue;

      // regel 3: het totaal
      if (metTotaal) {
        const dicht = n - open - gemarkeerd;
        const over = aantal - gemarkeerd;
        if (dicht > 0 && (over === 0 || over === dicht)) {
          for (let i = 0; i < n; i++) {
            if (st[i] !== GESLOTEN) continue;
            if (over === 0) openMet(i); else markeer(i);
          }
          veranderd = true;
        }
      }
    }
    return !kapot && open === doel;
  }

  /* ---------- 3BV ----------
     Het kleinste aantal klikken om het bord te openen zonder ballen:
     elk aaneengesloten nulgebied (met zijn rand) telt 1, elk getal
     dat aan geen enkele 0 grenst telt 1. */
  function bv3(cols, rows, bladen) {
    const t = tabel(cols, rows);
    const n = t.n, start = t.start, lijst = t.lijst;
    const getal = new Int8Array(n);
    for (let i = 0; i < n; i++) getal[i] = bladen[i] ? -1 : telBuren(cols, rows, bladen, i);
    const gezien = new Uint8Array(n);
    const stapel = new Int32Array(n);
    let bv = 0;
    for (let i = 0; i < n; i++) {
      if (getal[i] !== 0 || gezien[i]) continue;
      bv++;
      let sp = 0;
      gezien[i] = 1;
      stapel[sp++] = i;
      while (sp > 0) {
        const c = stapel[--sp];
        if (getal[c] !== 0) continue;
        for (let p = start[c]; p < start[c + 1]; p++) {
          const b = lijst[p];
          if (!gezien[b]) { gezien[b] = 1; stapel[sp++] = b; }
        }
      }
    }
    for (let i = 0; i < n; i++) if (getal[i] > 0 && !gezien[i]) bv++;
    return bv;
  }

  /* ---------- maakBord ----------
     rng = makeRng(seed + '|' + niveau + '|' + eersteCel); dan in een
     lus legBladen → losOp, tot een oplosbaar bord (poging 1, 2, …).
     Boven maxPogingen: Error('te veel pogingen'), nooit een bord
     met gokken. */
  function maakBord(seed, niveau, eersteCel) {
    const game = root.NV_CONFIG.game;
    if (typeof niveau !== 'string' || !Object.prototype.hasOwnProperty.call(game.niveaus, niveau)) {
      throw new Error('niveau');
    }
    const nv = game.niveaus[niveau];
    const cols = nv.cols, rows = nv.rows, aantal = nv.bladen;
    if (!geldigeCel(cols, rows, eersteCel)) throw new Error('cel');
    const rng = NV.makeRng(seed + '|' + niveau + '|' + eersteCel);
    for (let pogingen = 1; pogingen <= game.maxPogingen; pogingen++) {
      const bladen = legBladen(rng, cols, rows, aantal, eersteCel);
      if (losOp(cols, rows, bladen, eersteCel)) return { cols, rows, aantal, bladen, pogingen };
    }
    throw new Error('te veel pogingen');
  }

  // gewone vorm van een bord (voor de server en de tests): een kopie, met isBlad(i)
  function alsBord(maak) {
    const bladen = Uint8Array.from(maak.bladen);
    return {
      cols: maak.cols,
      rows: maak.rows,
      aantal: maak.aantal,
      isBlad: (i) => Number.isInteger(i) && i >= 0 && i < bladen.length && bladen[i] === 1
    };
  }

  NV.buren = buren;
  NV.legBladen = legBladen;
  NV.telBuren = telBuren;
  NV.losOp = losOp;
  NV.bv3 = bv3;
  NV.maakBord = maakBord;
  NV.alsBord = alsBord;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { buren, legBladen, telBuren, losOp, bv3, maakBord, alsBord };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
