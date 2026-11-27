/* ============================================================
   NOPPENVEGER — één ronde
   De regels van een ronde (ontwerp §3.2): openen met vloed, ballen
   leggen en weghalen, akkoord, winst en verlies, en de replay die
   de server letterlijk nadoet om de tijd te herberekenen (§6.2).
   De rondefuncties kennen het bord enkel in de gewone vorm
   { cols, rows, aantal, isBlad(i) } (alsBord of kluis), nooit de
   bladen-rij zelf. Enkel replay maakt zelf het bord.
   Determinisme zoals in bord.js: gehele bewerkingen, vaste
   lusvolgorde (index 0 → n−1), getypte rijen, geen Math.random,
   geen Date.
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  const DICHT = 0, OPEN = 1, BAL = 2;
  const NIETS = () => ({ geopend: [], geraakt: null });

  function geldig(ronde, cel) {
    return Number.isInteger(cel) && cel >= 0 && cel < ronde.n;
  }

  function eisCel(ronde, cel) {
    if (!geldig(ronde, cel)) throw new Error('cel');
  }

  /* ---------- de ronde ----------
     fase, ballenOver en ooitFout zijn de velden voor de buitenwereld;
     de rest is de toestand van het bord. */
  function startRonde(bord, eersteCel) {
    const n = bord.cols * bord.rows;
    const burenVan = new Array(n);
    for (let i = 0; i < n; i++) burenVan[i] = NV.buren(bord.cols, bord.rows, i);
    const ronde = {
      fase: 'bezig',
      ballenOver: bord.aantal,
      ooitFout: false,
      bord,
      n,
      burenVan,
      st: new Uint8Array(n),        // DICHT / OPEN / BAL
      getallen: new Int8Array(n),   // enkel geldig voor open cellen
      open: 0,
      doel: n - bord.aantal,        // zoveel cellen moeten open voor de winst
      geraakt: null
    };
    eisCel(ronde, eersteCel);
    openCel(ronde, eersteCel);
    return ronde;
  }

  // alle veilige cellen open → gewonnen; de overige bladen krijgen een bal (enkel voor het beeld)
  function kijkWinst(ronde) {
    if (ronde.fase !== 'bezig' || ronde.open !== ronde.doel) return;
    ronde.fase = 'gewonnen';
    for (let i = 0; i < ronde.n; i++) {
      if (ronde.st[i] === DICHT) ronde.st[i] = BAL;  // na de winst is elke dichte cel een blad
    }
    ronde.ballenOver = 0;
  }

  /* opent één dichte cel, met vloed: een 0 opent al zijn dichte buren,
     herhaald; cellen met een bal blijven dicht. Raakt het een blad,
     dan is de ronde verloren. Geeft { geopend, geraakt }. */
  function openCel(ronde, cel) {
    const uit = NIETS();
    if (ronde.fase !== 'bezig' || ronde.st[cel] !== DICHT) return uit;
    const bord = ronde.bord, st = ronde.st;
    if (bord.isBlad(cel)) {
      ronde.fase = 'verloren';
      ronde.geraakt = cel;
      uit.geraakt = cel;
      return uit;
    }
    const stapel = [cel];
    st[cel] = OPEN;
    while (stapel.length > 0) {
      const c = stapel.pop();
      const bu = ronde.burenVan[c];
      let g = 0;
      for (let p = 0; p < bu.length; p++) g += bord.isBlad(bu[p]) ? 1 : 0;
      ronde.getallen[c] = g;
      ronde.open++;
      uit.geopend.push({ cel: c, getal: g });
      if (g === 0) {
        for (let p = 0; p < bu.length; p++) {
          const b = bu[p];
          if (st[b] === DICHT) { st[b] = OPEN; stapel.push(b); }
        }
      }
    }
    kijkWinst(ronde);
    return uit;
  }

  // tik op een cel; niets bij een bal, een open cel of na het einde
  function open(ronde, cel) {
    eisCel(ronde, cel);
    return openCel(ronde, cel);
  }

  // bal leggen; een bal op een veilige cel is meteen "ooit fout"
  function bal(ronde, cel) {
    eisCel(ronde, cel);
    if (ronde.fase !== 'bezig' || ronde.st[cel] !== DICHT) return 'ongeldig';
    if (ronde.ballenOver === 0) return 'leeg';
    ronde.st[cel] = BAL;
    ronde.ballenOver--;
    if (!ronde.bord.isBlad(cel)) ronde.ooitFout = true;
    return 'gelegd';
  }

  // bal weghalen; dat kost altijd de sterren (§3.2 punt 8)
  function weg(ronde, cel) {
    eisCel(ronde, cel);
    if (ronde.fase !== 'bezig' || ronde.st[cel] !== BAL) return 'ongeldig';
    ronde.st[cel] = DICHT;
    ronde.ballenOver++;
    ronde.ooitFout = true;
    return 'weg';
  }

  /* akkoord (§3.2 punt 6): op een open getal met precies evenveel
     ballen rond zich gaan alle andere dichte buren open, in
     indexvolgorde; de eerste die een blad is, beëindigt de ronde. */
  function akkoord(ronde, cel) {
    eisCel(ronde, cel);
    const uit = NIETS();
    if (ronde.fase !== 'bezig' || ronde.st[cel] !== OPEN) return uit;
    const g = ronde.getallen[cel];
    if (g === 0) return uit;
    const bu = ronde.burenVan[cel];
    let ballen = 0;
    for (let p = 0; p < bu.length; p++) ballen += ronde.st[bu[p]] === BAL ? 1 : 0;
    if (ballen !== g) return uit;
    for (let p = 0; p < bu.length && ronde.fase === 'bezig'; p++) {
      const stuk = openCel(ronde, bu[p]);
      for (let k = 0; k < stuk.geopend.length; k++) uit.geopend.push(stuk.geopend[k]);
      if (stuk.geraakt !== null) uit.geraakt = stuk.geraakt;
    }
    return uit;
  }

  function getal(ronde, cel) {
    return geldig(ronde, cel) && ronde.st[cel] === OPEN ? ronde.getallen[cel] : null;
  }

  function heeftBal(ronde, cel) {
    return geldig(ronde, cel) && ronde.st[cel] === BAL;
  }

  function isOpen(ronde, cel) {
    return geldig(ronde, cel) && ronde.st[cel] === OPEN;
  }

  // wat er na het einde bloot komt: alle bladen, en de ballen die fout lagen ("bal in het net")
  function eindBeeld(ronde) {
    if (ronde.fase === 'bezig') throw new Error('bezig');
    const bladen = [], fouteBallen = [];
    for (let i = 0; i < ronde.n; i++) {
      const blad = ronde.bord.isBlad(i);
      if (blad) bladen.push(i);
      else if (ronde.st[i] === BAL) fouteBallen.push(i);
    }
    return { bladen, fouteBallen };
  }

  /* ---------- replay (draait ook op de server) ----------
     acties = [[ms, soort, cel], …], soort ∈ open bal weg akkoord.
     Gooit Error('actie') bij een misvormde actie, een onbekende
     soort, dalende ms of een actie na het einde; Error('cel') bij
     een cel buiten het bord. Acties die niets veranderen, mogen. */
  function replay(seed, niveau, eersteCel, acties) {
    if (!Array.isArray(acties)) throw new Error('actie');
    const maak = NV.maakBord(seed, niveau, eersteCel);
    const bv3 = NV.bv3(maak.cols, maak.rows, maak.bladen);
    const ronde = startRonde(NV.alsBord(maak), eersteCel);
    const intervallen = [];
    let vorige = 0;
    for (let k = 0; k < acties.length; k++) {
      const a = acties[k];
      if (!Array.isArray(a)) throw new Error('actie');
      const ms = a[0], soort = a[1], cel = a[2];
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) throw new Error('actie');
      if (k > 0) {
        if (ms < vorige) throw new Error('actie');
        intervallen.push(ms - vorige);
      }
      vorige = ms;
      if (ronde.fase !== 'bezig') throw new Error('actie');
      if (soort === 'open') open(ronde, cel);
      else if (soort === 'bal') bal(ronde, cel);
      else if (soort === 'weg') weg(ronde, cel);
      else if (soort === 'akkoord') akkoord(ronde, cel);
      else throw new Error('actie');
    }
    return {
      fase: ronde.fase,
      tijdMs: acties.length > 0 ? vorige : 0,
      bv3,
      sterren: ronde.fase === 'gewonnen' && !ronde.ooitFout,
      intervallen
    };
  }

  NV.startRonde = startRonde;
  NV.open = open;
  NV.bal = bal;
  NV.weg = weg;
  NV.akkoord = akkoord;
  NV.getal = getal;
  NV.heeftBal = heeftBal;
  NV.isOpen = isOpen;
  NV.eindBeeld = eindBeeld;
  NV.replay = replay;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { startRonde, open, bal, weg, akkoord, getal, heeftBal, isOpen, eindBeeld, replay };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
