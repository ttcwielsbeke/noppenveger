/* ============================================================
   NOPPENVEGER — erelijst en netwerk
   Twee opslagplaatsen achter dezelfde deur (zoals NOPPENLADDER):
     local    — localStorage, ieder op zijn eigen toestel
     supabase — één gedeelde lijst voor heel de club: lezen uit de
                views, de opslag en het insturen via de Edge
                Function `noppenveger` (supabase/, ontwerp §6)
   Er wordt altijd eerst lokaal bewaard, zodat je tijd niet weg is
   als het net even niet meezit (§7).
   Dit bestand kent het bord niet: de seed uit de opslag geeft het
   enkel door, het bewaart hem nergens.
   ============================================================ */
(function (root) {
  'use strict';
  const NV = root.NV = root.NV || {};

  // sleutels volgens de stijlgids: ttcw_<wat>_<slug>, en de naam gedeeld met de andere clubspellen
  const SCORES_KEY = 'ttcw_board_noppenveger';
  const KLASSEMENT_KEY = 'ttcw_klassement_noppenveger';
  const NAME_KEY = 'ttcw_name';
  const KEEP = 100;                 // per niveau: zoveel snelste én zoveel recentste tijden bewaren we lokaal
  const TIMEOUT_MS = 5000;          // langer wachten we niet op de lijst
  const SUBMIT_TIMEOUT_MS = 15000;  // de server speelt de ronde na: dat mag even duren
  const FUNCTION = 'noppenveger';
  const GAME_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const SEED = /^[0-9a-f]{8,128}$/;
  const CODE = /^[a-z]{1,20}$/;                         // een foutcode van de server ('rate', 'version', ...)
  const STATUS_CODE = { 426: 'version', 429: 'rate' };  // zonder code in het antwoord: de status beslist

  // identiek aan cleanName in de Edge Function (supabase/functions/noppenveger/core.js)
  // per teken (code point), zodat een emoji op plaats 16 niet doormidden gaat
  function cleanName(raw) {
    const tekens = Array.from(String(raw == null ? '' : raw)
      .split('').filter(function (c) { return c >= ' ' && c !== '\x7f'; }).join('')
      .replace(/\s+/g, ' ')
      .trim());
    return tekens.slice(0, 16).join('').trim();
  }

  // kalenderdatum (JJJJ-MM-DD) in Brussel, zoals de server hem rekent
  function brusselsDate(date) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(date);
  }

  /* cfg = heel NV_CONFIG: { board, game } */
  function createBoard(cfg, storage, fetchFn) {
    if (arguments.length < 1 || cfg === undefined) cfg = root.NV_CONFIG;
    if (arguments.length < 2) {
      try { storage = root.localStorage; } catch (_) { storage = undefined; }
    }
    if (arguments.length < 3) fetchFn = root.fetch && root.fetch.bind(root);
    cfg = cfg || {};
    const board = cfg.board || {};
    const game = cfg.game || {};
    const volgorde = Array.isArray(game.volgorde) ? game.volgorde : [];
    const limit = board.limit > 0 ? board.limit : 25;
    const robotLimit = board.robotLimit > 0 ? board.robotLimit : 5;   // robots onderaan, hoogstens zoveel
    const wachtMs = game.opslagWachtMs > 0 ? game.opslagWachtMs : 2000;
    const remote = board.provider === 'supabase' && !!board.url && !!board.key && typeof fetchFn === 'function';

    // een niveau uit de lijst; indexOf, zodat 'toString' en co. geen niveau zijn
    const isNiveau = (n) => typeof n === 'string' && volgorde.indexOf(n) !== -1;

    /* ---------- opslag: localStorage, met geheugen als vangnet ---------- */
    const mem = {};
    function read(key) {
      try {
        if (storage && typeof storage.getItem === 'function') {
          const v = storage.getItem(key);
          return v == null ? (mem[key] == null ? null : mem[key]) : v;
        }
      } catch (_) { /* privemodus of geblokkeerd */ }
      return mem[key] == null ? null : mem[key];
    }
    function write(key, value) {
      mem[key] = value;
      try {
        if (storage && typeof storage.setItem === 'function') storage.setItem(key, value);
      } catch (_) { /* dan maar alleen in het geheugen */ }
    }

    /* ---------- lokale tijden: { name, niveau, tijdMs, sterren, dag, ts, oefen } ---------- */
    function readLocal() {
      try {
        const rows = JSON.parse(read(SCORES_KEY));
        return Array.isArray(rows)
          ? rows.filter(function (r) { return r && isNiveau(r.niveau) && Number.isFinite(r.tijdMs); })
          : [];
      } catch (_) { return []; }
    }
    // snelste eerst; gelijke tijd: de vroegste
    function snelsteEerst(a, b) { return (a.tijdMs - b.tijdMs) || ((a.ts || 0) - (b.ts || 0)); }
    function addLocal(entry) {
      const rows = readLocal();
      rows.push(entry);
      // per niveau de KEEP snelste en de KEEP recentste houden (zodat ook een trage tijd van vandaag blijft)
      const houden = [];
      volgorde.forEach(function (n) {
        const van = rows.filter(function (r) { return r.niveau === n; });
        const snel = van.slice().sort(snelsteEerst).slice(0, KEEP);
        const recent = van.slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }).slice(0, KEEP);
        van.forEach(function (r) { if (snel.indexOf(r) !== -1 || recent.indexOf(r) !== -1) houden.push(r); });
      });
      write(SCORES_KEY, JSON.stringify(houden));
    }
    // per naam (hoofdletters tellen niet) de snelste houden
    function bestPerName(rows) {
      const seen = {};
      return rows.sort(snelsteEerst).filter(function (r) {
        const k = String(r.name).toLowerCase();
        if (seen[k]) return false;
        seen[k] = true;
        return true;
      });
    }
    function localRows(niveau, dag) {
      return bestPerName(readLocal().filter(function (r) {
        return r.niveau === niveau && (dag === undefined || r.dag === dag);
      }))
        .slice(0, limit)
        .map(function (r) {
          return { name: r.name, tijdMs: r.tijdMs, sterren: r.sterren === true, robot: false };
        });
    }

    /* ---------- Supabase, via gewone REST ---------- */
    function baseUrl() { return String(board.url).replace(/\/+$/, ''); }
    function headers(extra) {
      return Object.assign({ apikey: board.key, Authorization: 'Bearer ' + board.key }, extra || {});
    }
    // fetch met time-out; gooit bij alles wat geen 2xx is, behalve met opts.keepErrors:
    // dan komt ook een 4xx/5xx terug, met de JSON-body (binnen de time-out gelezen)
    async function request(url, init, opts) {
      opts = opts || {};
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctl ? setTimeout(function () { ctl.abort(); }, opts.timeout || TIMEOUT_MS) : null;
      try {
        const fetchOpts = Object.assign({}, init);
        if (ctl) fetchOpts.signal = ctl.signal;
        const res = await fetchFn(url, fetchOpts);
        if (!res) throw new Error('Geen antwoord');
        if (!res.ok && !opts.keepErrors) throw new Error('HTTP ' + res.status);
        return { ok: res.ok, status: res.status, body: await res.json() };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    async function getRows(view, query) {
      const res = await request(baseUrl() + '/rest/v1/' + view + query, { method: 'GET', headers: headers() });
      if (!Array.isArray(res.body)) throw new Error('Onverwacht antwoord');
      return res.body;
    }
    // een rij van de server in dezelfde vorm als een lokale rij
    function fromServer(r) {
      const tijd = Math.floor(Number(r.tijd_ms));
      return {
        name: cleanName(r.name) || '?',
        tijdMs: Number.isFinite(tijd) ? Math.max(0, tijd) : 0,
        sterren: r.sterren === true,
        robot: r.robot === true
      };
    }
    // eerst de mensen (top `limit`), dan de robots (hoogstens `robotLimit`); faalt één, dan faalt het geheel
    async function humansThenRobots(view, query) {
      const order = '&order=tijd_ms.asc,created_at.asc';
      const both = await Promise.all([
        getRows(view, query + '&robot=is.false' + order + '&limit=' + limit),
        getRows(view, query + '&robot=is.true' + order + '&limit=' + robotLimit)
      ]);
      return both[0].concat(both[1]).map(fromServer);
    }
    const COLS = 'name,niveau,tijd_ms,sterren,robot';
    async function lijst(niveau, dag) {
      niveau = String(niveau == null ? '' : niveau);
      if (remote && isNiveau(niveau)) {
        try {
          const view = dag === undefined ? 'veger_alltime_best' : 'veger_daily_best';
          let q = '?select=' + COLS + '&niveau=eq.' + encodeURIComponent(niveau);
          if (dag !== undefined) q += '&dag=eq.' + encodeURIComponent(dag);
          return { rows: await humansThenRobots(view, q), source: 'supabase' };
        } catch (_) { /* valt terug op lokaal */ }
      }
      return { rows: localRows(niveau, dag), source: 'local' };
    }
    const vandaag = () => brusselsDate(new Date(Date.now()));

    function klassement() {
      const k = read(KLASSEMENT_KEY);
      return isNiveau(k) ? k : null;
    }

    return {
      remote: remote,

      /* De eerste tik: de server maakt een seed en onthoudt wanneer je begon (§6.1).
         { ok:true, game_id, seed } binnen opslagWachtMs, anders wordt het een oefenronde (§7):
           { ok:false, code } — de server weigerde (bv. 'rate' bij 429, 'version' bij 426)
           { ok:false }       — geen (bruikbaar) antwoord op tijd: geen verbinding
         Een antwoord dat te laat komt, verandert niets meer. */
      opslag(niveau, eersteCel) {
        if (!remote) return Promise.resolve({ ok: false });
        return new Promise(function (resolve) {
          let klaar = false;
          const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = setTimeout(function () {
            if (klaar) return;
            klaar = true;
            if (ctl) ctl.abort();
            resolve({ ok: false });
          }, wachtMs);
          function einde(uitkomst) {
            if (klaar) return;   // te laat: de ronde is al een oefenronde
            klaar = true;
            clearTimeout(timer);
            resolve(uitkomst);
          }
          Promise.resolve().then(function () {
            const init = {
              method: 'POST',
              headers: headers({ 'Content-Type': 'application/json' }),
              body: JSON.stringify({ niveau: niveau, eersteCel: eersteCel, version: game.version })
            };
            if (ctl) init.signal = ctl.signal;
            return fetchFn(baseUrl() + '/functions/v1/' + FUNCTION + '/opslag', init);
          }).then(function (res) {
            if (klaar || !res) return { ok: false };
            if (!res.ok) {
              // geweigerd: de code van de server, of anders wat de status zegt
              const vanStatus = STATUS_CODE[res.status] || 'error';
              return Promise.resolve().then(function () { return res.json(); }).then(function (body) {
                const c = body && typeof body.code === 'string' && CODE.test(body.code) ? body.code : vanStatus;
                return { ok: false, code: c };
              }, function () { return { ok: false, code: vanStatus }; });
            }
            return res.json().then(function (body) {
              if (body && body.ok === true && typeof body.game_id === 'string' && GAME_ID.test(body.game_id) &&
                  typeof body.seed === 'string' && SEED.test(body.seed)) {
                return { ok: true, game_id: body.game_id, seed: body.seed };
              }
              return { ok: false };
            });
          }).then(einde, function () { einde({ ok: false }); });
        });
      },

      /* Bij SPELEN: de functie (koude start) en de CORS-preflight alvast wakker maken, zodat de echte
         opslag binnen opslagWachtMs blijft. Een leeg lichaam geeft 400 vóór de tempocontrole: er wordt
         niets bewaard en het telt niet mee voor het tempo. Fire-and-forget: fouten worden genegeerd. */
      opwarmen() {
        if (!remote) return Promise.resolve();
        return Promise.resolve().then(function () {
          return fetchFn(baseUrl() + '/functions/v1/' + FUNCTION + '/opslag', {
            method: 'POST',
            headers: headers({ 'Content-Type': 'application/json' }),
            body: '{}'
          });
        }).then(function () {}, function () {});
      },

      /* {rows:[{name,tijdMs,sterren,robot}], source}: de snelste van vandaag op dat niveau,
         eerst de mensen, dan de robots */
      today(niveau) { return lijst(niveau, vandaag()); },

      /* aller tijden op dat niveau: per speler zijn snelste */
      allTime(niveau) { return lijst(niveau, undefined); },

      /* Een gewonnen ronde insturen. Eerst lokaal, dan (geen oefenronde, wel een game_id) naar de server,
         die de ronde zelf opnieuw afspeelt. De tijd van de server is de waarheid.
         ok + source 'supabase'      -> {tijdMs, sterren, personalBest, todayBest, newBest, robot} van de server
         niet ok + source 'supabase' -> {code, message}: de server weigert de ronde (bv. 'name': naam bezet)
         ok + source 'local'         -> {tijdMs, offline:true}: enkel lokaal (oefenronde, geen (werkende) server)
         niet ok + source 'local'    -> {code:'format'}: kapot niveau of kapotte tijd, niets bewaard
         skipLocal: een tweede poging (andere naam na 'name') bewaart niet nog eens lokaal. */
      async submitRun(run) {
        run = run || {};
        const tijdMs = run.tijdMs;
        if (!isNiveau(run.niveau) || typeof tijdMs !== 'number' || !Number.isFinite(tijdMs) || tijdMs < 0) {
          return { ok: false, source: 'local', code: 'format' };
        }
        const name = cleanName(run.name);
        const nu = Date.now();
        if (!run.skipLocal) addLocal({
          name: name || 'Anoniem',
          niveau: run.niveau,
          tijdMs: tijdMs,
          sterren: run.sterren === true,
          dag: brusselsDate(new Date(nu)),
          ts: nu,
          oefen: run.oefen === true
        });
        const offline = { ok: true, tijdMs: tijdMs, source: 'local', offline: true };
        // oefenronde, geen ronde van de server, of geen toestelgeheim: enkel lokaal
        if (!remote || run.oefen === true || typeof run.game_id !== 'string' || !GAME_ID.test(run.game_id) ||
            !/^[0-9a-f]{64}$/.test(String(run.secret || ''))) return offline;
        try {
          const res = await request(baseUrl() + '/functions/v1/' + FUNCTION + '/submit', {
            method: 'POST',
            headers: headers({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              game_id: run.game_id, name: name, secret: run.secret, version: run.version,
              acties: run.acties, tijdMs: tijdMs, devtools: run.devtools === true
            })
          }, { keepErrors: true, timeout: SUBMIT_TIMEOUT_MS });
          const body = res.body;
          if (!body || typeof body !== 'object') return offline;
          if (res.ok && body.ok === true) {
            return {
              ok: true, tijdMs: body.tijdMs, sterren: body.sterren === true,
              personalBest: body.personalBest, todayBest: body.todayBest,
              newBest: body.newBest === true, robot: body.robot === true, source: 'supabase'
            };
          }
          if (!res.ok && body.ok === false && typeof body.code === 'string') {
            return { ok: false, code: body.code, message: String(body.message || ''), source: 'supabase' };
          }
          return offline;
        } catch (_) {
          return offline; // geen netwerk, time-out of onleesbaar antwoord
        }
      },

      cleanName: cleanName,
      getName() { return cleanName(read(NAME_KEY)); },
      setName(n) {
        const schoon = cleanName(n);
        write(NAME_KEY, schoon);
        return schoon;
      },

      /* jouw klassement: het moeilijkste niveau dat je ooit won, of null */
      klassement: klassement,
      /* enkel hoger in `volgorde`; true als je klassement steeg */
      zetKlassement(niveau) {
        if (!isNiveau(niveau)) return false;
        const nu = klassement();
        if (nu !== null && volgorde.indexOf(niveau) <= volgorde.indexOf(nu)) return false;
        write(KLASSEMENT_KEY, niveau);
        return true;
      }
    };
  }

  NV.createBoard = createBoard;
  if (typeof module !== 'undefined' && module.exports) module.exports = { createBoard };
})(typeof globalThis !== 'undefined' ? globalThis : this);
