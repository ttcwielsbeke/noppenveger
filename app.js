/* ============================================================
   NOPPENVEGER — het spel aan elkaar
   Schermen (titel, speelveld, einde, erelijst), de ronde, de
   klok, de waakhond en het insturen.

   Verstoppen (ontwerp §5.2): alles hier zit in één gesloten
   functie. Er komt niets op window bij (ook geen NV.app): de
   ronde, de kluis, game_id en de acties leven enkel hierbinnen.
   app.js neemt de functies van de pure modules bij het laden
   één keer vast en roept daarna enkel die eigen verwijzingen
   op: wie later NV.open vervangt, verandert niets aan app.js.
   Dat is geen slot: de pure modules zoeken elkaar wel nog via NV
   op (bv. NV.makeRng, NV.buren), dus wie vóór de eerste tik in de
   console NV-functies vervangt, kan meer. Lastiger, niet
   onmogelijk (§5.2).

   Verloop van een ronde (§3.2, §4.1, §7):
     SPELEN → gesloten raster, modus TIK, klok op 0,0; de functie
       wordt alvast opgewarmd (board.opwarmen)
     ✕ in de HUD → terug naar het menu, niets ingestuurd
     eerste tik → opslag bij de server (≤ opslagWachtMs), anders
       oefenronde met een eigen seed (de melding zegt waarom) → maakBord → seed weg →
       kluis → startRonde → klok loopt (performance.now())
     elke actie die iets veranderde → [ms, soort, cel]
     verloren → noppenspeler, bladen bloot, "bal in het net"
     gewonnen → meteen insturen (de serverklok laat maar enkele
       seconden speling), tijd, 3-sterren bal, klassement
   ============================================================ */
(function () {
  'use strict';

  const NV = window.NV, CFG = window.NV_CONFIG, UI = window.TTCW.ui, T = NV.TEKSTEN;
  const GAME = CFG.game;

  // eigen verwijzingen, één keer genomen bij het laden (zie boven: lastiger, geen slot)
  const maakBord = NV.maakBord, kluis = NV.kluis, startRonde = NV.startRonde;
  const openCel = NV.open, legBal = NV.bal, haalWeg = NV.weg, doeAkkoord = NV.akkoord;
  const getalVan = NV.getal, heeftBal = NV.heeftBal, isOpen = NV.isOpen, eindBeeld = NV.eindBeeld;
  const randomSeedHex = NV.randomSeedHex, maakWaker = NV.maakWaker, maakRaster = NV.maakRaster;
  const nu = () => performance.now();

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const LOKAAL = params.has('lokaal');   // altijd oefenronde, geen netwerk
  // bladen zichtbaar op het raster: enkel lokaal aan het ontwikkelen
  const DEBUG = params.has('debug') && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');

  const board = NV.createBoard(CFG, window.localStorage, window.fetch && window.fetch.bind(window));
  const sound = UI.muteButton($('mute'), 'noppenveger');
  const audio = NV.maakGeluid(sound);
  const fx = NV.maakFx($('fx'));

  /* ---------- toestelgeheim: jouw naam hoort bij dit toestel ---------- */
  // 32 willekeurige bytes (64 hex-tekens, zoals de server eist); de server kent enkel de hash
  const SECRET_KEY = 'ttcw_secret_noppenveger';
  let geheimMem = null;
  function toestelGeheim() {
    if (geheimMem) return geheimMem;
    let bewaard = null;
    try { bewaard = window.localStorage.getItem(SECRET_KEY); } catch (_) { /* privémodus */ }
    if (bewaard && /^[0-9a-f]{64}$/.test(bewaard)) return (geheimMem = bewaard);
    geheimMem = randomSeedHex(32);
    try { window.localStorage.setItem(SECRET_KEY, geheimMem); } catch (_) { /* dan enkel deze sessie */ }
    return geheimMem;
  }

  /* ---------- tijden zoals een Belg ze leest ---------- */
  // HUD: tienden, blijft op 999,9 staan
  function tienden(ms) {
    const t = Math.min(9999, Math.floor(Math.max(0, ms) / 100));
    return Math.floor(t / 10) + ',' + (t % 10);
  }
  // einde en erelijst: honderdsten
  function honderdsten(ms) {
    const h = Math.floor(Math.max(0, ms) / 10);
    const r = h % 100;
    return Math.floor(h / 100) + ',' + (r < 10 ? '0' : '') + r;
  }
  const kies = (lijst) => lijst[Math.floor(Math.random() * lijst.length)];

  /* ---------- de toestand ---------- */
  let niveau = board.klassement() || GAME.volgorde[0];
  let scherm = 'title';     // title | spel | over | kijk | board
  let fase = 'uit';         // uit | wacht | opslag | bezig | gewonnen | verloren
  let modus = 'tik';        // tik | bal
  let rondeNr = 0;          // nieuwe ronde = nieuw nummer: late antwoorden van een vorige ronde negeren
  let raster = null;
  let ronde = null;         // enkel tijdens 'bezig'
  let gameId = null, oefen = false;
  let acties = [];
  let start = 0;            // performance.now() toen het bord openging
  let waker = null;
  let laatste = null;       // de gewonnen ronde zoals ingestuurd (voor een tweede poging met een andere naam)
  let eindTimer = 0;

  /* ---------- schermen ---------- */
  const SCHERMEN = ['title', 'over', 'board'];
  function toon(naam) {
    scherm = naam;
    SCHERMEN.forEach((s) => $('screen-' + s).classList.toggle('hidden', s !== naam));
    const spelend = naam === 'spel' || naam === 'kijk';
    $('app').classList.toggle('spelen', spelend);
    $('modi').classList.toggle('uit', naam !== 'spel');
  }

  /* ---------- korte melding boven het bord ---------- */
  let meldTimer = 0;
  function melding(tekst, ms) {
    const el = $('melding');
    clearTimeout(meldTimer);
    el.textContent = tekst;
    el.classList.add('hidden');
    void el.offsetWidth;            // animatie opnieuw laten lopen
    el.classList.remove('hidden');
    if (ms > 0) meldTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }
  function geenMelding() {
    clearTimeout(meldTimer);
    $('melding').classList.add('hidden');
  }

  /* ---------- HUD ---------- */
  let getoondeTijd = '';
  function hudTijd(ms) {
    const s = tienden(ms);
    if (s !== getoondeTijd) { getoondeTijd = s; $('tijd').textContent = s; }
  }
  function hudBallen(n) { $('ballen').textContent = String(n); }
  function hudNiveau() { $('niveau').textContent = niveau; }

  /* ---------- modus TIK / BAL ---------- */
  function zetModus(m) {
    modus = m;
    [['btnTik', 'tik'], ['btnBal', 'bal']].forEach(([id, w]) => {
      $(id).classList.toggle('on', w === m);
      $(id).setAttribute('aria-pressed', String(w === m));
    });
  }
  $('btnTik').addEventListener('click', () => { if (scherm === 'spel') zetModus('tik'); });
  $('btnBal').addEventListener('click', () => { if (scherm === 'spel') zetModus('bal'); });

  /* ---------- titelscherm: niveaus, naam, klassement ---------- */
  function el(tag, cls, txt) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  const nivRij = $('niveaus');
  GAME.volgorde.forEach((n) => {
    const b = el('button', 'niv', n);
    b.type = 'button';
    b.dataset.niveau = n;
    b.addEventListener('click', () => { niveau = n; tekenTitel(); });
    nivRij.appendChild(b);
  });

  function tekenTitel() {
    nivRij.querySelectorAll('.niv').forEach((b) => {
      const on = b.dataset.niveau === niveau;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const nv = GAME.niveaus[niveau];
    const info = $('nivInfo');
    info.textContent = '';
    info.appendChild(el('b', null, nv.cols + ' × ' + nv.rows));
    info.appendChild(document.createTextNode(' · ' + nv.bladen + ' bladen'));
    const k = board.klassement();
    const kl = $('klassement');
    kl.textContent = 'jouw klassement: ';
    kl.appendChild(el('b', null, k || 'nog geen klassement'));
    kl.classList.toggle('geen', !k);
    // zonder naam eerst de naam (de server koppelt hem aan dit toestel)
    $('titelNaamForm').classList.toggle('hidden', !!board.getName());
    hudNiveau();
    if (fase === 'uit') { hudTijd(0); hudBallen(nv.bladen); }
  }

  function titelNoot(txt) {
    const n = $('titelNoot');
    n.textContent = txt;
    n.classList.toggle('hidden', !txt);
  }

  function spelen() {
    if (!board.getName()) {
      const naam = board.setName($('titelNaam').value);
      if (!naam) {
        titelNoot('Eerst je naam, dan spelen.');
        $('titelNaam').focus();
        return;
      }
    }
    titelNoot('');
    nieuweRonde();
  }
  $('btnStart').addEventListener('click', spelen);
  $('titelNaamForm').addEventListener('submit', (e) => { e.preventDefault(); spelen(); });

  function naarTitel() {
    afbreken();
    tekenTitel();
    toon('title');
  }

  /* ---------- een ronde ---------- */
  // alles van een vorige ronde loslaten
  function afbreken() {
    rondeNr++;
    clearTimeout(eindTimer);
    fx.stop();
    geenMelding();
    ronde = null; gameId = null; oefen = false; acties = []; waker = null; laatste = null;
    fase = 'uit';
  }

  function nieuweRonde() {
    afbreken();
    const nv = GAME.niveaus[niveau];
    raster = maakRaster($('raster'), nv.cols, nv.rows);
    fase = 'wacht';
    zetModus('tik');
    hudNiveau(); hudTijd(0); hudBallen(nv.bladen);
    toon('spel');
    // koude start en preflight nu al, niet op de eerste tik (die wacht hoogstens opslagWachtMs)
    if (!LOKAAL) board.opwarmen();
  }

  // ✕ in de HUD: weg uit de ronde, in elke fase. Er wordt niets ingestuurd; afbreken() verhoogt
  // rondeNr, dus een opslag- of submit-antwoord dat nog onderweg is, verandert niets meer.
  $('btnStop').addEventListener('click', () => { if (scherm === 'spel' || scherm === 'kijk') naarTitel(); });

  // De venstermaat zegt enkel iets op een computer: op een gsm verschillen buiten- en binnenmaat
  // door de adresbalk en het toetsenbord, en daar zijn geen ingedokte ontwikkelaarstools.
  const fijneMuis = () => !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
  function meetVenster() {
    if (waker && fijneMuis()) waker.venster(window.outerWidth, window.innerWidth, window.outerHeight, window.innerHeight);
  }

  // de eerste tik: opslag, bord maken, ronde starten
  async function eersteTik(cel) {
    fase = 'opslag';
    const mijn = rondeNr;
    audio.tik();
    let antwoord = null;
    if (!LOKAAL) {
      if (board.remote) melding(T.meldingen.opslag, 0);
      try { antwoord = await board.opslag(niveau, cel); } catch (_) { antwoord = null; }
      if (mijn !== rondeNr) return;   // intussen een andere ronde
    }
    let seed, waarom = null;
    if (antwoord && antwoord.ok === true) {
      gameId = antwoord.game_id;
      seed = antwoord.seed;
      oefen = false;
    } else {
      seed = randomSeedHex();
      oefen = true;
      // waarom: geen server (local, ?lokaal), een weigering ('rate', 'version', ...), of geen antwoord op tijd
      waarom = LOKAAL || !board.remote ? 'lokaal' : (antwoord && antwoord.code) || null;
    }
    antwoord = null;                  // het antwoord (met de seed) niet bewaren
    let maak;
    try {
      maak = maakBord(seed, niveau, cel);
    } catch (_) {
      seed = null;
      gameId = null;
      fase = 'wacht';
      melding('dit bord lukte niet: tik opnieuw', 2400);
      return;
    }
    seed = null;                      // seed weg na gebruik (§5.2 punt 4)
    const bord = kluis(maak);         // wist de bladen-rij van maak
    maak = null;
    ronde = startRonde(bord, cel);
    acties = [];
    waker = maakWaker({ sprongMs: 1000, maatVerschil: 160 });
    meetVenster();

    // startRonde geeft geen lijst: alles overlopen wat open ging
    const geopend = [];
    const n = GAME.niveaus[niveau].cols * GAME.niveaus[niveau].rows;
    for (let i = 0; i < n; i++) {
      if (isOpen(ronde, i)) { raster.toon(i, 'open', getalVan(ronde, i)); geopend.push(i); }
    }
    if (geopend.length > 1) fx.cascade(geopend);
    audio.open(geopend.length);
    if (oefen) melding(T.meldingen.oefenMelding(waarom), waarom === 'version' ? 4500 : 2600); else geenMelding();

    start = nu();
    fase = 'bezig';
    debugTeken();
    if (ronde.fase === 'gewonnen') { gewonnen(); return; }
    requestAnimationFrame(lus);
  }

  // milliseconden sinds het bord openging, geheel (de server weigert breuken)
  const msNu = () => Math.round(nu() - start);

  // een open- of akkoordactie: enkel bewaren als er iets veranderde
  function verwerk(soort, cel, ms, uit) {
    if (uit.geopend.length === 0 && uit.geraakt === null) return;
    acties.push([ms, soort, cel]);
    const cellen = [];
    for (let k = 0; k < uit.geopend.length; k++) {
      const g = uit.geopend[k];
      raster.toon(g.cel, 'open', g.getal);
      cellen.push(g.cel);
    }
    if (cellen.length >= 6) fx.cascade(cellen);
    if (cellen.length > 0) audio.open(cellen.length);
    if (ronde.fase === 'verloren') verloren(uit.geraakt);
    else if (ronde.fase === 'gewonnen') gewonnen();
    else debugTeken();
  }

  // bal leggen of weghalen (BAL-modus, lang drukken, rechtsklik)
  function balGebaar(cel) {
    if (isOpen(ronde, cel)) return;
    const ms = msNu();
    if (heeftBal(ronde, cel)) {
      if (haalWeg(ronde, cel) !== 'weg') return;
      acties.push([ms, 'weg', cel]);
      raster.toon(cel, 'dicht');
    } else {
      const r = legBal(ronde, cel);
      if (r === 'leeg') { melding(T.meldingen.leeg, 1400); audio.leeg(); return; }
      if (r !== 'gelegd') return;
      acties.push([ms, 'bal', cel]);
      raster.toon(cel, 'bal');
    }
    audio.bal();
    hudBallen(ronde.ballenOver);
    debugTeken();
  }

  /* ---------- de invoer: één gebaar = hoogstens één actie ---------- */
  function opTik(cel) {
    if (scherm !== 'spel') return;
    if (fase === 'wacht') {
      if (modus === 'bal') { melding('tik eerst een cel open', 1600); return; }
      eersteTik(cel);
      return;
    }
    if (fase !== 'bezig') return;
    if (modus === 'bal') { balGebaar(cel); return; }
    const ms = msNu();
    if (isOpen(ronde, cel)) {
      // tik op een open getal: akkoord, en niets anders
      if ((getalVan(ronde, cel) || 0) > 0) verwerk('akkoord', cel, ms, doeAkkoord(ronde, cel));
      return;
    }
    if (heeftBal(ronde, cel)) return;   // een cel met een bal gaat niet open
    audio.tik();
    verwerk('open', cel, ms, openCel(ronde, cel));
  }
  function opLang(cel) {
    if (scherm !== 'spel') return;
    if (fase === 'wacht') { melding('tik eerst een cel open', 1600); return; }
    if (fase !== 'bezig') return;
    balGebaar(cel);
  }
  NV.maakInvoer($('raster'), { langMs: GAME.langDrukMs, opTik, opLang });

  /* ---------- de klok en de waakhond ---------- */
  function lus() {
    if (fase !== 'bezig') return;
    const t = nu();
    waker.frame(t, document.visibilityState === 'visible');
    hudTijd(t - start);
    requestAnimationFrame(lus);
  }
  // verborgen tabblad: de klok loopt door, maar de sprong bij het terugkomen is geen vlag
  document.addEventListener('visibilitychange', () => {
    if (fase === 'bezig' && waker) waker.frame(nu(), document.visibilityState === 'visible');
  });
  window.addEventListener('resize', () => { if (fase === 'bezig') meetVenster(); });

  /* ---------- verloren ---------- */
  function verloren(geraakt) {
    fase = 'verloren';
    audio.blad();
    // trillen enkel na een echte tik (anders meldt Chrome een geblokkeerde oproep)
    if (!navigator.userActivation || navigator.userActivation.hasBeenActive) UI.buzz(120);
    fx.noppenspeler();
    const beeld = eindBeeld(ronde);
    for (let k = 0; k < beeld.bladen.length; k++) {
      const b = beeld.bladen[k];
      if (b === geraakt) raster.toon(b, 'geraakt');
      else if (!heeftBal(ronde, b)) raster.toon(b, 'blad');   // een juiste bal blijft liggen
    }
    for (let k = 0; k < beeld.fouteBallen.length; k++) raster.toon(beeld.fouteBallen[k], 'fouteBal');
    const fout = beeld.fouteBallen.length;
    ronde = null;
    acties = [];
    if (fout > 0) melding(T.meldingen.net + (fout > 1 ? ' ×' + fout : ''), 2200);

    $('overTitel').textContent = 'PIPS OUT!';
    $('overTitel').classList.add('over');
    $('tijdrij').classList.add('hidden');
    $('stijg').classList.add('hidden');
    $('overInfo').textContent = 'Niveau ' + niveau + (fout > 0 ? ' · ' + T.meldingen.net + ': ' + fout : '');
    $('quip').textContent = kies(T.quipVerlies);
    $('btnShare').classList.add('hidden');
    $('nameForm').classList.add('hidden');
    note('');
    // eerst de bladen laten zien, dan het eindscherm (niets naar de server)
    const mijn = rondeNr;
    eindTimer = setTimeout(() => { if (mijn === rondeNr && scherm === 'spel') toon('over'); }, 1900);
  }

  /* ---------- gewonnen ---------- */
  function gewonnen() {
    fase = 'gewonnen';
    const tijdMs = acties.length > 0 ? acties[acties.length - 1][0] : 0;  // zoals de server rekent
    const sterren = !ronde.ooitFout;
    // meteen insturen: de server laat maar enkele seconden tussen de laatste tik en de inzending
    laatste = {
      niveau, tijdMs, sterren,
      name: board.getName(), secret: toestelGeheim(), version: GAME.version,
      acties: acties.slice(), game_id: gameId, oefen: oefen || LOKAAL,
      devtools: waker ? waker.verdacht() : false
    };
    inzenden(laatste, false);

    hudTijd(tijdMs);
    const n = GAME.niveaus[niveau].cols * GAME.niveaus[niveau].rows;
    for (let i = 0; i < n; i++) if (heeftBal(ronde, i)) raster.toon(i, 'bal');  // de overige bladen kregen een bal
    hudBallen(0);
    ronde = null;
    audio.winst();
    const stijg = board.zetKlassement(niveau);

    $('overTitel').textContent = 'GEVEEGD!';
    $('overTitel').classList.remove('over');
    $('tijdrij').classList.remove('hidden');
    const f = $('final');
    f.textContent = honderdsten(tijdMs) + ' s';
    f.classList.toggle('long', f.textContent.length > 8);
    $('sterren').classList.toggle('hidden', !sterren);
    $('stijg').textContent = stijg ? T.meldingen.stijg(niveau) : '';
    $('stijg').classList.toggle('hidden', !stijg);
    $('overInfo').textContent = 'Niveau ' + niveau + (sterren ? ' · 3-sterren bal' : '') + (laatste.oefen ? ' · oefenronde' : '');
    $('quip').textContent = kies(T.quipWinst);
    $('btnShare').classList.remove('hidden');
    const mijn = rondeNr;
    eindTimer = setTimeout(() => { if (mijn === rondeNr && scherm === 'spel') toon('over'); }, 1200);
  }

  /* ---------- insturen en het antwoord ---------- */
  function note(txt) {
    const n = $('noted');
    n.textContent = txt;
    n.classList.toggle('hidden', !txt);
  }
  function inzendNoot(res, run) {
    if (!res) return 'Niet bewaard, sorry.';
    if (res.ok && res.source === 'supabase') {
      return 'Bewaard voor ' + run.name + '.' + (res.newBest ? ' Je beste ooit!' : '') +
        (res.robot ? ' ' + String.fromCodePoint(0x1F916) : '');
    }
    if (res.ok) {
      if (!board.remote || LOKAAL) return 'Bewaard op dit toestel.';
      return run.oefen ? 'Oefenronde: enkel op dit toestel bewaard.' : 'Niet ingestuurd: bewaard op dit toestel.';
    }
    if (res.code === 'name') return (res.message || 'Deze naam is al in gebruik op een ander toestel.') + ' Kies een andere naam.';
    return res.message || 'Niet bewaard, sorry.';
  }
  async function inzenden(run, opnieuw) {
    const mijn = rondeNr;
    note(board.remote && !run.oefen ? 'Even bewaren…' : '');
    let res = null;
    try {
      res = await board.submitRun(Object.assign({}, run, { skipLocal: opnieuw }));
    } catch (_) { res = null; }
    if (mijn !== rondeNr) return;
    if (res && res.ok && res.source === 'supabase' && res.tijdMs !== run.tijdMs) {
      console.warn('NOPPENVEGER: de server rekende ' + res.tijdMs + ' ms, de gsm ' + run.tijdMs + ' ms');
    }
    note(inzendNoot(res, run));
    if (res && !res.ok && res.code === 'name') {
      $('playerName').value = '';
      $('nameForm').classList.remove('hidden');
    }
  }
  // naam bezet: een andere naam kiezen en dezelfde ronde nog eens insturen (niet nog eens lokaal)
  $('nameForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!laatste) return;
    const naam = board.setName($('playerName').value);
    if (!naam) return;
    $('nameForm').classList.add('hidden');
    laatste.name = naam;
    inzenden(laatste, true);
  });

  /* ---------- eindscherm: knoppen ---------- */
  $('btnAgain').addEventListener('click', nieuweRonde);
  $('btnMenu').addEventListener('click', naarTitel);
  // het bord bekijken; een tik op het bord brengt het eindscherm terug
  $('btnKijk').addEventListener('click', () => toon('kijk'));
  $('bordvak').addEventListener('click', () => { if (scherm === 'kijk') toon('over'); });
  $('btnShare').addEventListener('click', async () => {
    if (!laatste) return;
    const tekst = 'Ik veegde niveau ' + laatste.niveau + ' van NOPPENVEGER in ' + honderdsten(laatste.tijdMs) + ' s' +
      (laatste.sterren ? ', met de 3-sterren bal' : '') + (laatste.oefen ? ' (oefenronde)' : '') + '!';
    const r = await UI.share(tekst);
    if (r === 'copied') note('Gekopieerd! Plak maar in de clubgroep.');
  });

  /* ---------- erelijst: zes niveaus × vandaag / aller tijden ---------- */
  let bordNiveau = niveau, bordVandaag = true, bordVraag = 0, bordVan = 'title';
  const bordTabs = $('bordNiveaus');
  GAME.volgorde.forEach((n) => {
    const b = el('button', 'tab', n);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.dataset.niveau = n;
    b.addEventListener('click', () => { bordNiveau = n; vulBord(); });
    bordTabs.appendChild(b);
  });
  document.querySelectorAll('#bordDag .tab').forEach((t) => {
    t.addEventListener('click', () => { bordVandaag = t.dataset.today === '1'; vulBord(); });
  });

  async function vulBord() {
    const mijn = ++bordVraag;
    bordTabs.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.niveau === bordNiveau;
      t.classList.toggle('on', on);
      t.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('#bordDag .tab').forEach((t) => {
      const on = (t.dataset.today === '1') === bordVandaag;
      t.classList.toggle('on', on);
      t.setAttribute('aria-selected', String(on));
    });
    const ol = $('board');
    ol.textContent = '';
    $('bordNoot').classList.add('hidden');
    let rows = [], bron = 'local';
    try {
      const lijst = bordVandaag ? await board.today(bordNiveau) : await board.allTime(bordNiveau);
      rows = lijst.rows || [];
      bron = lijst.source;
    } catch (_) { rows = []; }
    if (mijn !== bordVraag) return;   // intussen een andere tab gekozen
    // de clublijst lukte niet: niet verbergen dat dit enkel de tijden van dit toestel zijn
    const terugval = board.remote && bron !== 'supabase';
    $('bordNoot').textContent = terugval ? 'lijst van dit toestel' : '';
    $('bordNoot').classList.toggle('hidden', !terugval);
    if (!rows.some((r) => !r.robot)) ol.appendChild(el('li', 'leeg', 'Nog niemand. Jij eerst?'));
    const mijnNaam = String(board.getName() || '').toLowerCase();
    let rang = 0;
    rows.forEach((r) => {
      const cls = [String(r.name).toLowerCase() === mijnNaam ? 'me' : '', r.robot ? 'robot' : ''].join(' ').trim();
      const li = el('li', cls || null);
      li.appendChild(el('span', 'rk', r.robot ? '\u{1F916}' : String(++rang)));
      li.appendChild(el('span', 'nm', r.name));
      if (r.sterren) {
        const bal = el('i', 'balicoon oranje');
        bal.setAttribute('role', 'img');
        bal.setAttribute('aria-label', '3-sterren bal');
        li.appendChild(bal);
      }
      li.appendChild(el('span', 'sc', honderdsten(r.tijdMs) + ' s'));
      ol.appendChild(li);
    });
  }
  function toonBord(van) {
    bordVan = van;
    bordNiveau = niveau;
    bordVandaag = true;
    toon('board');
    vulBord();
  }
  $('btnBoard').addEventListener('click', () => toonBord('title'));
  $('btnOverBoard').addEventListener('click', () => toonBord('over'));
  $('btnBack').addEventListener('click', () => {
    if (bordVan === 'over' && (fase === 'gewonnen' || fase === 'verloren')) toon('over');
    else naarTitel();
  });

  /* ---------- ?debug op localhost: bladen zichtbaar ---------- */
  function debugTeken() {
    if (!DEBUG || !ronde) return;
    const cellen = $('raster').children;
    for (let i = 0; i < cellen.length; i++) {
      const blad = ronde.bord.isBlad(i) && !isOpen(ronde, i) && !heeftBal(ronde, i);
      cellen[i].classList.toggle('nv-debug', blad);
    }
  }

  /* ---------- start ---------- */
  UI.ticker($('tickText'), T.ticker);
  tekenTitel();
  toon('title');
})();
