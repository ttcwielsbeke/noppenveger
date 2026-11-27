/* ============================================================
   NOPPENVEGER — Edge Function noppenveger: de controles
   Pure logica zonder HTTP of database, zodat node ze kan testen
   (test/submit-core.test.js). index.ts (Deno) doet enkel netwerk,
   hashen, naam ↔ geheim en database. Ontwerp: docs/superpowers/
   specs/2026-11-27-noppenveger-design.md, §5.4, §6.1 en §6.2.

   Twee ingangen:
   - checkOpslag(body): de eerste tik, vóór er een seed bestaat;
   - checkSubmit(body, game, now): een gewonnen ronde, die we hier
     zelf opnieuw afspelen. De herberekende tijd is de waarheid;
     geen enkel getal van de gsm wordt geloofd.
   ============================================================ */
(function (root) {
  'use strict';
  const NV = root.NV = root.NV || {};
  if (!NV.replay && typeof require === 'function') {
    // in node: dezelfde kopieën laden die de functie in Deno laadt, in dezelfde volgorde
    ['config', 'rng', 'bord', 'spel'].forEach(function (n) { require('../_shared/' + n + '.js'); });
  }
  const GAME = root.NV_CONFIG.game;

  const SOORTEN = ['open', 'bal', 'weg', 'akkoord'];
  const GAME_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const MESSAGES = {
    format: 'Deze ronde klopt niet.',
    replay: 'Deze ronde klopt niet.',
    version: 'Herlaad de pagina om je tijd te bewaren.',
    ronde: 'Deze ronde telt niet meer.',
    name: 'Deze naam is al in gebruik op een ander toestel.',
    copy: 'Deze ronde werd al ingestuurd.',
    rate: 'Even geduld…',
    origin: 'Deze site mag geen tijden insturen.',
    error: 'Er ging iets mis bij het bewaren.'
  };

  // identiek aan cleanName in NOPPENLADDER (noppenladder-submit/core.js)
  // per teken (code point), zodat een emoji op plaats 16 niet doormidden gaat
  function cleanName(raw) {
    const tekens = Array.from(String(raw == null ? '' : raw)
      .split('').filter(function (c) { return c >= ' ' && c !== '\x7f'; }).join('')
      .replace(/\s+/g, ' ')
      .trim());
    return tekens.slice(0, 16).join('').trim();
  }

  // kalenderdatum (JJJJ-MM-DD) in Brussel
  function brusselsDate(date) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(date);
  }

  function fail(status, code) {
    return { ok: false, status: status, code: code, message: MESSAGES[code] };
  }

  const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  // een niveau uit de lijst; hasOwnProperty, zodat 'toString' en co. geen niveau zijn
  const isNiveau = (n) => typeof n === 'string' && GAME.volgorde.indexOf(n) !== -1 &&
    Object.prototype.hasOwnProperty.call(GAME.niveaus, n);
  function celAantal(niveau) {
    const nv = GAME.niveaus[niveau];
    return nv.cols * nv.rows;
  }
  const isCel = (c, n) => Number.isInteger(c) && c >= 0 && c < n;

  /* ---------- de vorm van de acties (stap 1) ----------
     Elke actie precies [ms, soort, cel]: ms geheel en ≥ 0 en nooit
     dalend, soort uit de lijst, cel geheel en binnen het bord.
     celN = aantal cellen van het bord; null als we het bord (nog)
     niet kennen, dan enkel "geheel en ≥ 0" (stap 3 weigert dan toch). */
  function validActies(acties, celN) {
    if (!Array.isArray(acties) || acties.length > GAME.maxActies) return false;
    let vorige = 0;
    for (let k = 0; k < acties.length; k++) {
      const a = acties[k];
      if (!Array.isArray(a) || a.length !== 3) return false;
      const ms = a[0], soort = a[1], cel = a[2];
      if (!Number.isInteger(ms) || ms < 0 || ms < vorige) return false;
      if (SOORTEN.indexOf(soort) === -1) return false;
      if (celN === null ? !(Number.isInteger(cel) && cel >= 0) : !isCel(cel, celN)) return false;
      vorige = ms;
    }
    return true;
  }

  // standaardafwijking (over de hele populatie) gedeeld door het gemiddelde; 0 bij minder dan 3 acties
  function ritmeSpreiding(intervallen) {
    if (!Array.isArray(intervallen) || intervallen.length < 2) return 0;
    let som = 0;
    for (let k = 0; k < intervallen.length; k++) som += intervallen[k];
    const gem = som / intervallen.length;
    if (gem === 0) return 0;
    let kw = 0;
    for (let k = 0; k < intervallen.length; k++) kw += (intervallen[k] - gem) * (intervallen[k] - gem);
    return Math.sqrt(kw / intervallen.length) / gem;
  }

  /* ---------- POST …/noppenveger/opslag: { niveau, eersteCel, version } ----------
     volgorde: vorm → versie */
  function checkOpslag(body) {
    if (!isObject(body)) return fail(400, 'format');
    if (!isNiveau(body.niveau)) return fail(400, 'format');
    if (!isCel(body.eersteCel, celAantal(body.niveau))) return fail(400, 'format');
    if (!Number.isInteger(body.version)) return fail(400, 'format');
    if (body.version !== GAME.version) return fail(426, 'version');
    return { ok: true, niveau: body.niveau, eersteCel: body.eersteCel };
  }

  /* ---------- POST …/noppenveger/submit ----------
     body = { game_id, name, secret, version, acties, tijdMs, devtools }
     game = de rij uit veger_games: { seed, niveau, eerste_cel, first_tap_at: Date, used_at: Date|null }
     (index.ts zoekt die op; ontbreekt ze, dan geeft index.ts zelf 400 ronde).
     Volgorde exact zoals §6.2, stappen 1–6:
       1 vorm → 2 versie → 3 ronde → 4 herberekening → 5 klok → 6 menselijk tempo.
     Stap 7 (naam ↔ geheim) en 8 (bewaren) doet index.ts. */
  function checkSubmit(body, game, now) {
    // 1. vorm: lengtes, types, hoogstens maxActies acties, ms niet dalend, cellen binnen het bord
    if (!isObject(body)) return fail(400, 'format');
    if (typeof body.game_id !== 'string' || !GAME_ID.test(body.game_id)) return fail(400, 'format');
    if (typeof body.secret !== 'string' || !/^[0-9a-f]{64}$/.test(body.secret)) return fail(400, 'format');
    const name = typeof body.name === 'string' ? cleanName(body.name) : '';
    if (name.length < 1) return fail(400, 'format');
    if (!Number.isInteger(body.version)) return fail(400, 'format');
    if (typeof body.tijdMs !== 'number' || !Number.isFinite(body.tijdMs) || body.tijdMs < 0) return fail(400, 'format');
    // het bord hoort bij de ronde op de server; een kapotte ronde valt in stap 3
    const rondeGeldig = isObject(game) && isNiveau(game.niveau);
    if (!validActies(body.acties, rondeGeldig ? celAantal(game.niveau) : null)) return fail(400, 'format');

    // 2. versie
    if (body.version !== GAME.version) return fail(426, 'version');

    // 3. ronde: bestaat, nog niet ingestuurd, eerste tik hoogstens maxRondeMs geleden
    if (!rondeGeldig || !isCel(game.eerste_cel, celAantal(game.niveau))) return fail(400, 'ronde');
    if (game.used_at != null) return fail(400, 'ronde');
    if (!(game.first_tap_at instanceof Date) || !Number.isFinite(game.first_tap_at.getTime())) return fail(400, 'ronde');
    const verstreken = now.getTime() - game.first_tap_at.getTime();
    if (verstreken > GAME.maxRondeMs) return fail(400, 'ronde');

    // 4. herberekening op het bord van de server: moet eindigen in gewonnen (geen actie na de winst)
    let r;
    try {
      r = NV.replay(game.seed, game.niveau, game.eerste_cel, body.acties);
    } catch (_) {
      return fail(400, 'replay');
    }
    if (r.fase !== 'gewonnen') return fail(400, 'replay');
    const tijdMs = r.tijdMs;   // de herberekende tijd; body.tijdMs geloven we niet

    // 5. klok, naar boven én naar onder: verstreken − klokSpeling ≤ tijd ≤ verstreken
    if (tijdMs < verstreken - GAME.klokSpelingMs || tijdMs > verstreken) return fail(400, 'replay');

    // 6. menselijk tempo: geen twee acties minder dan minTikMs na elkaar
    for (let k = 0; k < r.intervallen.length; k++) {
      if (r.intervallen[k] < GAME.minTikMs) return fail(400, 'format');
    }

    // vlaggen (§5.4): enkel bewaren, nooit weigeren
    const bv3PerS = r.bv3 * 1000 / Math.max(tijdMs, 1);
    return {
      ok: true,
      run: {
        name: name,
        secretHex: body.secret,
        version: body.version,
        niveau: game.niveau,
        dag: brusselsDate(now),
        tijdMs: tijdMs,
        bv3: r.bv3,
        sterren: r.sterren,
        // wijkt de tijd van de gsm af, dan is er een determinismefout: index.ts geeft een console.warn
        tijdAfwijking: body.tijdMs !== tijdMs,
        flags: {
          verdacht: bv3PerS > GAME.verdachtVanaf,
          devtools: body.devtools === true,
          bv3PerS: bv3PerS,
          ritmeSpreiding: ritmeSpreiding(r.intervallen),
          verstrekenMs: verstreken
        }
      }
    };
  }

  const api = {
    cleanName, brusselsDate, validActies, ritmeSpreiding, checkOpslag, checkSubmit, MESSAGES
  };
  NV.submitCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
