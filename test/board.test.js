// Tests voor het netwerkdeel van het spel (board.js): erelijst, opslag, insturen, klassement (ontwerp §6, §7)
const test = require('node:test');
const assert = require('node:assert/strict');
const NV_CONFIG = require('../config.js');
const core = require('../supabase/functions/noppenveger/core.js');
require('../board.js');
const NV = globalThis.NV;

function memStorage() {
  const m = {};
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    keys: () => Object.keys(m)
  };
}

// een eigen kopie van de instellingen, met een korte wachttijd op de opslag
function maakCfg(board) {
  const cfg = JSON.parse(JSON.stringify(NV_CONFIG));
  cfg.game.opslagWachtMs = 50;
  Object.assign(cfg.board, board || {});
  return cfg;
}
const lokaal = (storage) => NV.createBoard(maakCfg({ provider: 'local' }), storage || memStorage(), null);

// antwoorden: functie (url, init) → { status, body }, een Error om te gooien, of { na: ms, status, body }
function nepNet(antwoord) {
  const calls = [];
  const fetchFn = (url, init) => {
    calls.push({ url, init });
    const a = antwoord(url, init);
    if (a instanceof Error) return Promise.reject(a);
    const res = { ok: a.status >= 200 && a.status < 300, status: a.status, json: async () => a.body };
    if (!a.na) return Promise.resolve(res);
    // trage server: antwoordt pas na `na` ms, en trekt zich niets aan van het afbreken
    return new Promise((resolve) => setTimeout(() => resolve(res), a.na));
  };
  return { calls, fetchFn };
}
const online = (net, storage) => NV.createBoard(
  maakCfg({ provider: 'supabase', url: 'https://x.supabase.co/', key: 'pub', limit: 25, robotLimit: 5 }),
  storage || memStorage(), net.fetchFn);

const SECRET = 'ab'.repeat(32);
const GAME_ID = '3f2a9c1e-7b4d-4e58-9a6c-1d2e3f4a5b6c';
const SEED = '9f3a6c1e2b7d40589f3a6c1e2b7d4058';
const ronde = (extra) => Object.assign({
  game_id: GAME_ID, oefen: false, niveau: 'E', name: 'Jo', secret: SECRET, version: 1,
  acties: [[0, 'open', 3], [400, 'bal', 9]], tijdMs: 400, sterren: true, devtools: false
}, extra || {});

// Date.now even op een ander ogenblik zetten
async function opHetOgenblik(ms, fn) {
  const echt = Date.now;
  Date.now = () => ms;
  try { return await fn(); } finally { Date.now = echt; }
}
const GISTEREN = Date.now() - 24 * 3600 * 1000;

/* ---------- lokaal ---------- */

test('lokaal: snelste tijd per naam per niveau, vandaag apart', async () => {
  const store = memStorage();
  const b = lokaal(store);
  await b.submitRun(ronde({ oefen: true, name: 'Jo', tijdMs: 9000, sterren: false }));
  await b.submitRun(ronde({ oefen: true, name: 'jo', tijdMs: 7000, sterren: true }));
  await b.submitRun(ronde({ oefen: true, name: 'An', tijdMs: 8000 }));
  await b.submitRun(ronde({ oefen: true, name: 'Jo', tijdMs: 1000, niveau: 'D' }));   // ander niveau
  // gisteren, en sneller: telt voor aller tijden, niet voor vandaag
  await opHetOgenblik(GISTEREN, () => b.submitRun(ronde({ oefen: true, name: 'Lies', tijdMs: 3000 })));

  const vandaag = await b.today('E');
  assert.equal(vandaag.source, 'local');
  assert.deepEqual(vandaag.rows, [
    { name: 'jo', tijdMs: 7000, sterren: true, robot: false },
    { name: 'An', tijdMs: 8000, sterren: true, robot: false }
  ]);
  const altijd = await b.allTime('E');
  assert.equal(altijd.source, 'local');
  assert.deepEqual(altijd.rows.map((r) => [r.name, r.tijdMs]), [['Lies', 3000], ['jo', 7000], ['An', 8000]]);
  assert.deepEqual((await b.today('D')).rows.map((r) => [r.name, r.tijdMs]), [['Jo', 1000]]);
  assert.deepEqual((await b.allTime('A')).rows, []);

  // zo staat een rij op het toestel
  const rij = JSON.parse(store.getItem('ttcw_board_noppenveger'))
    .find((r) => r.name === 'An');
  assert.deepEqual(Object.keys(rij).sort(), ['dag', 'name', 'niveau', 'oefen', 'sterren', 'tijdMs', 'ts']);
  assert.equal(rij.dag, core.brusselsDate(new Date()));
  assert.equal(rij.oefen, true);
});

test('lokaal: gelijke tijd, de vroegste staat eerst; hoogstens limit rijen', async () => {
  const b = lokaal();
  await opHetOgenblik(Date.now() - 5000, () => b.submitRun(ronde({ oefen: true, name: 'Eerst', tijdMs: 5000 })));
  await b.submitRun(ronde({ oefen: true, name: 'Later', tijdMs: 5000 }));
  assert.deepEqual((await b.today('E')).rows.map((r) => r.name), ['Eerst', 'Later']);
  for (let i = 0; i < 30; i++) await b.submitRun(ronde({ oefen: true, name: 'Speler' + i, tijdMs: 6000 + i }));
  assert.equal((await b.allTime('E')).rows.length, 25);
});

test('lokaal: een ronde met een kapot niveau of een kapotte tijd wordt niet bewaard', async () => {
  const store = memStorage();
  const b = lokaal(store);
  for (const fout of [{ niveau: 'Z' }, { niveau: 'toString' }, { tijdMs: -1 }, { tijdMs: NaN }, { tijdMs: '400' }]) {
    const res = await b.submitRun(ronde(Object.assign({ oefen: true }, fout)));
    assert.deepEqual(res, { ok: false, source: 'local', code: 'format' });
  }
  assert.equal(store.getItem('ttcw_board_noppenveger'), null);
});

test('opslag die gooit (privemodus): werkt via het geheugen', async () => {
  const kapot = { getItem() { throw new Error('geblokkeerd'); }, setItem() { throw new Error('geblokkeerd'); } };
  const b = NV.createBoard(maakCfg({ provider: 'local' }), kapot, null);
  const res = await b.submitRun(ronde({ oefen: true }));
  assert.equal(res.ok, true);
  assert.deepEqual((await b.today('E')).rows.map((r) => r.tijdMs), [400]);
  assert.equal(b.setName('An'), 'An');
  assert.equal(b.getName(), 'An');
  assert.equal(b.zetKlassement('C'), true);
  assert.equal(b.klassement(), 'C');
});

/* ---------- opslag (de eerste tik) ---------- */

test('opslag zonder server: meteen ok false', async () => {
  let gebeld = false;
  const f = () => { gebeld = true; return Promise.reject(new Error('mag niet')); };
  for (const board of [{ provider: 'local', url: 'https://x', key: 'k' }, { provider: 'supabase', url: '', key: 'k' }]) {
    const b = NV.createBoard(maakCfg(board), memStorage(), f);
    const voor = Date.now();
    assert.deepEqual(await b.opslag('E', 27), { ok: false });
    assert.ok(Date.now() - voor < 40, 'zonder op de wachttijd te wachten');
    assert.equal(b.remote, false);
  }
  assert.equal(gebeld, false);
});

test('opslag op tijd: game_id en seed van de server', async () => {
  const net = nepNet(() => ({ status: 200, body: { ok: true, game_id: GAME_ID, seed: SEED } }));
  const res = await online(net).opslag('E', 27);
  assert.deepEqual(res, { ok: true, game_id: GAME_ID, seed: SEED });
  const c = net.calls[0];
  assert.equal(c.url, 'https://x.supabase.co/functions/v1/noppenveger/opslag');
  assert.equal(c.init.method, 'POST');
  assert.equal(c.init.headers.apikey, 'pub');
  assert.deepEqual(JSON.parse(c.init.body), { niveau: 'E', eersteCel: 27, version: NV_CONFIG.game.version });
});

test('opslag na de wachttijd telt niet', async () => {
  // de server antwoordt pas na 250 ms, de wachttijd is 50 ms
  const net = nepNet(() => ({ na: 250, status: 200, body: { ok: true, game_id: GAME_ID, seed: SEED } }));
  const store = memStorage();
  const b = online(net, store);
  const voor = Date.now();
  const res = await b.opslag('E', 27);
  const gewacht = Date.now() - voor;
  assert.deepEqual(res, { ok: false });
  assert.ok(gewacht >= 45 && gewacht < 200, 'na de wachttijd opgegeven, niet op de server gewacht: ' + gewacht);
  assert.equal(net.calls[0].init.signal.aborted, true, 'het verzoek wordt afgebroken');
  // het late antwoord komt binnen en verandert niets
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(res, { ok: false });
  assert.deepEqual(store.keys(), []);
});

// een eigen nep-fetch: zoals nepNet, maar ok volgt de status en een Error wordt een afwijzing
const kaal = (fout) => ({ fetchFn: (url, init) => { const a = fout(url, init); return a instanceof Error ? Promise.reject(a) : Promise.resolve({ ok: a.status < 300, status: a.status, json: async () => a.body }); } });

test('opslag geweigerd door de server: de code komt mee (eerlijke melding in de app)', async () => {
  const gevallen = [
    [{ status: 429, body: { ok: false, code: 'rate', message: 'Even geduld…' } }, 'rate'],
    [{ status: 426, body: { ok: false, code: 'version', message: 'Herlaad de pagina om je tijd te bewaren.' } }, 'version'],
    [{ status: 400, body: { ok: false, code: 'format', message: 'Deze ronde klopt niet.' } }, 'format'],
    [{ status: 500, body: { ok: false, code: 'error', message: 'Er ging iets mis bij het bewaren.' } }, 'error'],
    // zonder (bruikbare) code in het antwoord: de status beslist
    [{ status: 429, body: null }, 'rate'],
    [{ status: 426, body: { message: 'x' } }, 'version'],
    [{ status: 503, body: null }, 'error'],
    [{ status: 429, body: { ok: false, code: '<script>' } }, 'rate']
  ];
  for (const [antwoord, code] of gevallen) {
    assert.deepEqual(await online(kaal(() => antwoord)).opslag('E', 27), { ok: false, code }, JSON.stringify(antwoord));
  }
  // een 4xx waarvan de body geen JSON is
  const geenJson = { fetchFn: () => Promise.resolve({ ok: false, status: 429, json: async () => { throw new Error('geen json'); } }) };
  assert.deepEqual(await online(geenJson).opslag('E', 27), { ok: false, code: 'rate' });
});

test('opslag: een weigering na de wachttijd telt niet (geen code: geen verbinding)', async () => {
  const net = nepNet(() => ({ na: 250, status: 429, body: { ok: false, code: 'rate' } }));
  assert.deepEqual(await online(net).opslag('E', 27), { ok: false });
});

test('opslag: kapot antwoord of geen netwerk → ok false zonder code', async () => {
  const fouten = [
    () => new Error('net'),
    () => ({ status: 200, body: { ok: true, game_id: 'geen-uuid', seed: SEED } }),
    () => ({ status: 200, body: { ok: true, game_id: GAME_ID, seed: 42 } }),
    () => ({ status: 200, body: null }),
    () => { throw new Error('fetch gooit meteen'); }
  ];
  for (const fout of fouten) {
    assert.deepEqual(await online(kaal(fout)).opslag('E', 27), { ok: false });
  }
});

/* ---------- opwarmen (bij SPELEN: de functie en de preflight wakker maken) ---------- */

test('opwarmen: één POST naar de opslag met een leeg lichaam, het antwoord doet niets', async () => {
  const net = nepNet(() => ({ status: 400, body: { ok: false, code: 'format' } }));
  const store = memStorage();
  const b = online(net, store);
  assert.equal(await b.opwarmen(), undefined);
  assert.equal(net.calls.length, 1);
  const c = net.calls[0];
  assert.equal(c.url, 'https://x.supabase.co/functions/v1/noppenveger/opslag');
  assert.equal(c.init.method, 'POST');
  assert.equal(c.init.headers.apikey, 'pub');
  assert.equal(c.init.headers['Content-Type'], 'application/json');   // zelfde preflight als de echte opslag
  assert.deepEqual(JSON.parse(c.init.body), {});                       // ongeldig: 400 vóór de tempocontrole
  assert.deepEqual(store.keys(), []);
});

test('opwarmen: nooit bij provider local of zonder server', async () => {
  let gebeld = 0;
  const f = () => { gebeld++; return Promise.resolve({ ok: true, status: 200, json: async () => ({}) }); };
  for (const board of [{ provider: 'local', url: 'https://x', key: 'k' }, { provider: 'supabase', url: '', key: 'k' }]) {
    const b = NV.createBoard(maakCfg(board), memStorage(), f);
    assert.equal(await b.opwarmen(), undefined);
  }
  assert.equal(gebeld, 0);
});

test('opwarmen: fouten worden genegeerd', async () => {
  for (const fetchFn of [
    () => Promise.reject(new Error('net')),
    () => { throw new Error('fetch gooit meteen'); },
    () => Promise.resolve(null)
  ]) {
    const b = online({ fetchFn });
    assert.equal(await b.opwarmen(), undefined);
  }
});

/* ---------- online lezen ---------- */

test('online lezen: mensen eerst, dan robots, per niveau en vandaag', async () => {
  const net = nepNet((url) => ({ status: 200, body: url.includes('robot=is.true')
    ? [{ name: 'Bot', niveau: 'E', tijd_ms: 900, sterren: true, robot: true }]
    : [{ name: 'Jo', niveau: 'E', tijd_ms: 12345, sterren: false, robot: false }] }));
  const b = online(net);
  const r = await b.today('E');
  assert.equal(r.source, 'supabase');
  assert.deepEqual(r.rows, [
    { name: 'Jo', tijdMs: 12345, sterren: false, robot: false },
    { name: 'Bot', tijdMs: 900, sterren: true, robot: true }
  ]);
  const u = net.calls[0].url;
  assert.ok(u.startsWith('https://x.supabase.co/rest/v1/veger_daily_best?'), u);
  assert.ok(u.includes('niveau=eq.E'));
  assert.ok(u.includes('dag=eq.' + core.brusselsDate(new Date())));
  assert.ok(u.includes('order=tijd_ms.asc,created_at.asc'));
  assert.ok(u.includes('limit=25'));
  assert.ok(net.calls[1].url.includes('robot=is.true') && net.calls[1].url.includes('limit=5'));
  assert.equal(net.calls[0].init.headers.apikey, 'pub');
  const all = await b.allTime('A');
  assert.equal(all.source, 'supabase');
  assert.ok(net.calls[2].url.includes('/rest/v1/veger_alltime_best?'));
  assert.ok(net.calls[2].url.includes('niveau=eq.A'));
  assert.ok(!net.calls[2].url.includes('dag='));
});

test('online lezen faalt: stil terug naar de lijst op het toestel', async () => {
  const store = memStorage();
  await lokaal(store).submitRun(ronde({ oefen: true }));
  for (const fout of [() => new Error('net'), () => ({ status: 500, body: {} }), () => ({ status: 200, body: { x: 1 } })]) {
    const b = online(nepNet(fout), store);
    for (const r of [await b.today('E'), await b.allTime('E')]) {
      assert.equal(r.source, 'local');
      assert.equal(r.rows[0].name, 'Jo');
    }
  }
});

/* ---------- insturen ---------- */

test('submit: eerst lokaal, dan de functie; het antwoord van de server telt', async () => {
  const store = memStorage();
  const net = nepNet(() => ({ status: 200, body: { ok: true, tijdMs: 400, sterren: true, personalBest: 350, todayBest: 400, newBest: false, robot: false } }));
  const b = online(net, store);
  const res = await b.submitRun(ronde({ name: '  Jo  ', devtools: true }));
  assert.deepEqual(res, { ok: true, tijdMs: 400, sterren: true, personalBest: 350, todayBest: 400, newBest: false, robot: false, source: 'supabase' });
  const rijen = JSON.parse(store.getItem('ttcw_board_noppenveger'));
  assert.equal(rijen.length, 1);
  assert.equal(rijen[0].name, 'Jo');
  assert.equal(rijen[0].oefen, false);
  const c = net.calls[0];
  assert.equal(c.url, 'https://x.supabase.co/functions/v1/noppenveger/submit');
  assert.equal(c.init.method, 'POST');
  const sent = JSON.parse(c.init.body);
  assert.deepEqual(Object.keys(sent).sort(), ['acties', 'devtools', 'game_id', 'name', 'secret', 'tijdMs', 'version']);
  assert.equal(sent.game_id, GAME_ID);
  assert.equal(sent.devtools, true);
  assert.deepEqual(sent.acties, ronde().acties);
});

test('submit: naam bezet → { ok:false, code:\'name\' }', async () => {
  const net = nepNet(() => ({ status: 409, body: { ok: false, code: 'name', message: 'Deze naam is al in gebruik op een ander toestel.' } }));
  const res = await online(net).submitRun(ronde());
  assert.deepEqual(res, { ok: false, code: 'name', message: 'Deze naam is al in gebruik op een ander toestel.', source: 'supabase' });
});

test('submit: geen netwerk → lokaal, offline', async () => {
  for (const fout of [() => new Error('net'), () => ({ status: 502, body: null }), () => ({ status: 404, body: { message: 'not found' } })]) {
    const store = memStorage();
    const res = await online(nepNet(fout), store).submitRun(ronde());
    assert.deepEqual(res, { ok: true, tijdMs: 400, source: 'local', offline: true });
    assert.equal(JSON.parse(store.getItem('ttcw_board_noppenveger')).length, 1);
  }
});

test('submit: oefen → nooit fetch', async () => {
  for (const extra of [{ oefen: true }, { game_id: null }, { game_id: undefined }, { secret: 'kort' }]) {
    const net = nepNet(() => ({ status: 200, body: { ok: true } }));
    const res = await online(net).submitRun(ronde(extra));
    assert.deepEqual(res, { ok: true, tijdMs: 400, source: 'local', offline: true });
    assert.equal(net.calls.length, 0, JSON.stringify(extra));
  }
});

test('submit: skipLocal (tweede poging met een andere naam) bewaart niet nog eens lokaal', async () => {
  const store = memStorage();
  const net = nepNet(() => ({ status: 409, body: { ok: false, code: 'name', message: 'bezet' } }));
  const b = online(net, store);
  await b.submitRun(ronde({ name: 'Jo' }));
  await b.submitRun(ronde({ name: 'Jos', skipLocal: true }));
  assert.equal(JSON.parse(store.getItem('ttcw_board_noppenveger')).length, 1);
  assert.equal(net.calls.length, 2);
});

/* ---------- naam en klassement ---------- */

test('klassement stijgt enkel', () => {
  const store = memStorage();
  const b = lokaal(store);
  assert.equal(b.klassement(), null);
  assert.equal(b.zetKlassement('C'), true);
  assert.equal(b.klassement(), 'C');
  assert.equal(b.zetKlassement('D'), false);   // D is makkelijker dan C
  assert.equal(b.klassement(), 'C');
  assert.equal(b.zetKlassement('C'), false);
  assert.equal(b.zetKlassement('A'), true);
  assert.equal(b.klassement(), 'A');
  assert.equal(store.getItem('ttcw_klassement_noppenveger'), 'A');
  assert.equal(b.zetKlassement('Z'), false);
  assert.equal(b.klassement(), 'A');
  // een kapotte waarde op het toestel is geen klassement
  store.setItem('ttcw_klassement_noppenveger', 'toString');
  assert.equal(lokaal(store).klassement(), null);
});

test('cleanName gelijk aan core.cleanName', () => {
  const b = lokaal();
  const namen = [
    '  Jo  ', 'a\u0001b   c', 'x'.repeat(40), '\t\nLotte\r\n', 'Jo\x7fs',
    'Ëlise van den Broeck-Vercruysse', '😀'.repeat(20), 'abcdefghijklmno😀z', '   ', null
  ];
  for (const n of namen) assert.equal(b.cleanName(n), core.cleanName(n), JSON.stringify(n));
  assert.equal(b.cleanName('abcdefghijklmno😀z'), 'abcdefghijklmno😀');
});

test('de naam staat in ttcw_name, gedeeld met de andere clubspellen', () => {
  const store = memStorage();
  store.setItem('ttcw_name', '  Lotte  ');
  const b = lokaal(store);
  assert.equal(b.getName(), 'Lotte');
  assert.equal(b.setName('x'.repeat(40)), 'x'.repeat(16));
  assert.equal(store.getItem('ttcw_name'), 'x'.repeat(16));
});
