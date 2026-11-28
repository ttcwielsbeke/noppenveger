/* ============================================================
   NOPPENVEGER — Edge Function `noppenveger`, twee routes
   POST …/noppenveger/opslag  de eerste tik: maakt een seed, onthoudt
                              wanneer de ronde begon, antwoordt
                              { ok, game_id, seed }
   POST …/noppenveger/submit  een gewonnen ronde: speelt ze opnieuw af
                              op het bord van de server, claimt of
                              controleert de naam en bewaart de run
   Alle controles op het verzoek zelf zitten in core.js (getest in
   node); dit bestand doet enkel HTTP, CORS, hashen en database.
   Ontwerp: docs/superpowers/specs/2026-11-27-noppenveger-design.md, §6
   ============================================================ */

// De gedeelde scripts hangen zich aan globalThis. Volgorde telt.
import '../_shared/config.js';
import '../_shared/rng.js';
import '../_shared/bord.js';
import '../_shared/spel.js';
import './core.js';
import { createClient } from 'npm:@supabase/supabase-js@2';

// ---------- minimale types voor wat core.js teruggeeft ----------

type Game = {
  seed: string; niveau: string; eerste_cel: number;
  first_tap_at: Date; used_at: Date | null;
};

type CheckedRun = {
  name: string; secretHex: string; version: number; niveau: string; dag: string;
  tijdMs: number; bv3: number; sterren: boolean; tijdAfwijking: boolean;
  flags: { verdacht: boolean; devtools: boolean; bv3PerS: number; ritmeSpreiding: number; verstrekenMs: number };
};

type Fout = { ok: false; status: number; code: string; message: string };

type SubmitCore = {
  checkOpslag(body: unknown): { ok: true; niveau: string; eersteCel: number } | Fout;
  checkSubmit(body: unknown, game: Game, now: Date): { ok: true; run: CheckedRun } | Fout;
  MESSAGES: Record<string, string>;
};

const G = globalThis as unknown as {
  NV: { submitCore: SubmitCore; randomSeedHex(bytes?: number): string };
  NV_CONFIG: { game: { maxRondeMs: number } };
};
const NV = G.NV;
const core = NV.submitCore;
const MAX_RONDE_MS = G.NV_CONFIG.game.maxRondeMs;
const MESSAGES = core.MESSAGES;

const MAX_BODY = 131072;          // 128 KB: 3000 acties zijn ±60 KB
// tempo per ip_hash (§6.1). Ruim: op de clubwifi of achter CGNAT delen veel gsm's één IP,
// en te streng hindert wie snel herbegint. Een opwarmverzoek (leeg lichaam) telt niet: 400 vóór deze controle.
const OPSLAG_PER_MINUUT = 120;
const BEWAAR_MS = 2 * 24 * 3600 * 1000;   // veger_games ouder dan 2 dagen mogen weg
const GAME_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Eén client voor alle verzoeken; de service-rol omzeilt RLS. Beide waarden zet Supabase zelf.
const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } }
);

// ---------- CORS ----------
// Vast in de code: de projectgeheimen gelden voor alle functies (ook die van de andere spellen).

const ALLOWED_ORIGINS = ['https://ttcwielsbeke.github.io'];
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

function originAllowed(origin: string): boolean {
  return ALLOWED_ORIGINS.includes(origin) || LOCAL_ORIGIN.test(origin);
}

function corsHeaders(origin: string | null): Record<string, string> {
  const h: Record<string, string> = { 'Vary': 'Origin' };
  if (origin && originAllowed(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Headers'] = 'authorization, x-client-info, apikey, content-type';
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

function reply(status: number, body: unknown, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function failure(status: number, code: string, cors: Record<string, string>): Response {
  return reply(status, { ok: false, code, message: MESSAGES[code] ?? MESSAGES.error }, cors);
}

// ---------- hulpjes ----------

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

// vergelijkt de volledige strings, zonder vroeg te stoppen (beide zijn 64 hex-tekens)
function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Body: eerst de grootte, dan pas JSON.parse. undefined = te groot of geen JSON.
async function readBody(req: Request): Promise<unknown> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY) return undefined;
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// het IP van de gsm: de eerste in x-forwarded-for (Supabase zet die). We bewaren enkel de hash.
function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for') ?? '';
  return xff.split(',')[0].trim() || 'onbekend';
}

// Eerst op name_key (lower() in Postgres), dan op de naam zoals hij binnenkwam: bij letters als İ geeft
// toLowerCase() in JS soms iets anders dan lower() in Postgres.
async function findPlayer(name: string): Promise<{ id: string; robot: boolean } | null> {
  const byKey = await db.from('veger_players').select('id, robot').eq('name_key', name.toLowerCase()).maybeSingle();
  if (byKey.error) throw byKey.error;
  if (byKey.data) return byKey.data;
  const byName = await db.from('veger_players').select('id, robot').eq('name', name).maybeSingle();
  if (byName.error) throw byName.error;
  return byName.data;
}

// De speler, of null als de naam bij een ander toestel hoort. (Zoals NOPPENLADDER.)
async function claimName(name: string, hash: string):
  Promise<{ id: string; robot: boolean; isNew: boolean } | null> {
  let player = await findPlayer(name);

  if (!player) {
    const ins = await db.from('veger_players').insert({ name }).select('id, robot').single();
    if (ins.error) {
      if (ins.error.code !== '23505') throw ins.error;
      player = await findPlayer(name); // iemand anders claimde de naam net: de unieke index beslist
      if (!player) return null;
    } else {
      const sec = await db.from('veger_secrets').insert({ player_id: ins.data.id, secret_hash: hash });
      if (sec.error) {
        // Een ander toestel claimde de naam in het gaatje tussen onze twee inserts: de naam is van hem.
        // Niet wissen, anders gaat zijn geheim mee (cascade).
        if (sec.error.code === '23505') return null;
        // geen naam zonder geheim laten staan: die zou de naam voor iedereen blokkeren
        await db.from('veger_players').delete().eq('id', ins.data.id);
        throw sec.error;
      }
      return { id: ins.data.id, robot: ins.data.robot === true, isNew: true };
    }
  }

  const { data, error } = await db.from('veger_secrets')
    .select('secret_hash').eq('player_id', player.id).maybeSingle();
  if (error) throw error;
  if (!data) {
    // Jo gaf de naam vrij (geheim gewist in SQL): wie hem nu gebruikt, claimt hem
    const sec = await db.from('veger_secrets').insert({ player_id: player.id, secret_hash: hash });
    if (sec.error) {
      if (sec.error.code === '23505') return claimName(name, hash); // tegelijk met iemand anders: opnieuw kijken
      throw sec.error;
    }
    return { id: player.id, robot: player.robot === true, isNew: false };
  }
  if (!sameHash(String(data.secret_hash), hash)) return null;
  return { id: player.id, robot: player.robot === true, isNew: false };
}

// de snelste tijd van een speler op een niveau, eventueel op één dag; null zonder runs
async function bestTijd(playerId: string, niveau: string, dag?: string): Promise<number | null> {
  let q = db.from('veger_runs').select('tijd_ms').eq('player_id', playerId).eq('niveau', niveau);
  if (dag) q = q.eq('dag', dag);
  const { data, error } = await q.order('tijd_ms', { ascending: true }).limit(1).maybeSingle();
  if (error) throw error;
  return data ? Number(data.tijd_ms) : null;
}

// ---------- POST …/opslag: { niveau, eersteCel, version } ----------

async function opslag(req: Request, cors: Record<string, string>): Promise<Response> {
  const body = await readBody(req);
  if (body === undefined) return failure(400, 'format', cors);

  // 1. Vorm en versie (core.js)
  const check = core.checkOpslag(body);
  if (!check.ok) return reply(check.status, { ok: false, code: check.code, message: check.message }, cors);

  // 2. Tempo: hoogstens OPSLAG_PER_MINUUT opslagen per IP in de laatste minuut
  const now = new Date();
  const ipHash = await sha256Hex(clientIp(req));
  const recent = await db.from('veger_games').select('game_id', { count: 'exact', head: true })
    .eq('ip_hash', ipHash).gte('first_tap_at', new Date(now.getTime() - 60000).toISOString());
  if (recent.error) throw recent.error;
  if ((recent.count ?? 0) >= OPSLAG_PER_MINUUT) return failure(429, 'rate', cors);

  // 3. Een nieuwe seed en de klok van de server (first_tap_at zetten we zelf, geen default in de database)
  const seed = NV.randomSeedHex();
  const ins = await db.from('veger_games').insert({
    seed,
    niveau: check.niveau,
    eerste_cel: check.eersteCel,
    first_tap_at: now.toISOString(),
    ip_hash: ipHash
  }).select('game_id').single();
  if (ins.error) throw ins.error;

  // 4. Af en toe (1 op 100) opruimen: rondes ouder dan 2 dagen tellen toch niet meer.
  //    Een fout hier mag de opslag niet tegenhouden.
  if (Math.random() < 0.01) {
    const weg = await db.from('veger_games').delete()
      .lt('first_tap_at', new Date(now.getTime() - BEWAAR_MS).toISOString());
    if (weg.error) console.error(JSON.stringify({ opruimen: weg.error.message }));
  }

  return reply(200, { ok: true, game_id: ins.data.game_id, seed }, cors);
}

// ---------- POST …/submit: { game_id, name, secret, version, acties, tijdMs, devtools } ----------

async function submit(req: Request, cors: Record<string, string>): Promise<Response> {
  // "nu" is het ogenblik dat de inzending binnenkwam, niet na het lezen van het lichaam en de database
  const ontvangen = new Date();
  const body = await readBody(req);
  if (body === undefined) return failure(400, 'format', cors);

  // 1. De ronde ophalen. Eerst de vorm van game_id: anders vraagt de database naar een kapotte uuid.
  const gameId = body && typeof body === 'object' ? (body as { game_id?: unknown }).game_id : undefined;
  if (typeof gameId !== 'string' || !GAME_ID.test(gameId)) return failure(400, 'ronde', cors);
  const g = await db.from('veger_games')
    .select('seed, niveau, eerste_cel, first_tap_at, used_at, gecontroleerd_at')
    .eq('game_id', gameId).maybeSingle();
  if (g.error) throw g.error;
  if (!g.data) return failure(400, 'ronde', cors);
  // supabase-js geeft tijdstippen als tekst: checkSubmit wil Date
  const game: Game = {
    seed: String(g.data.seed),
    niveau: String(g.data.niveau),
    eerste_cel: Number(g.data.eerste_cel),
    first_tap_at: new Date(g.data.first_tap_at),
    used_at: g.data.used_at ? new Date(g.data.used_at) : null
  };

  // 2. Vorm, versie, ronde, herberekening, klok en tempo (core.js, §6.2 stappen 1–6).
  //    Een tweede poging (andere naam na "naam bezet") wordt gecontroleerd met het ogenblik van de
  //    eerste geslaagde controle: anders valt elke herkansing door de klok (verstreken − klokSpeling ≤ tijd).
  //    Ook die herkansing kan maar tot maxRondeMs na de eerste controle (§7: de 60 minuten lopen af).
  const gecontroleerd = g.data.gecontroleerd_at ? new Date(g.data.gecontroleerd_at) : null;
  if (gecontroleerd && ontvangen.getTime() - gecontroleerd.getTime() > MAX_RONDE_MS) return failure(400, 'ronde', cors);
  const now = gecontroleerd ?? ontvangen;
  const check = core.checkSubmit(body, game, now);
  if (!check.ok) return reply(check.status, { ok: false, code: check.code, message: check.message }, cors);
  const run = check.run;

  // de herberekende tijd is de waarheid; wijkt die van de gsm af, dan is er een determinismefout
  if (run.tijdAfwijking) {
    console.warn(JSON.stringify({
      determinisme: true, game_id: gameId, version: run.version, niveau: run.niveau,
      tijdMs: run.tijdMs, gsm: (body as { tijdMs?: unknown }).tijdMs
    }));
  }

  // 3. De eerste geslaagde controle onthouden, vóór de naam (zie hierboven)
  if (!gecontroleerd) {
    const gc = await db.from('veger_games').update({ gecontroleerd_at: now.toISOString() })
      .eq('game_id', gameId).is('gecontroleerd_at', null);
    if (gc.error) throw gc.error;
  }

  // 4. Naam: claimen of het toestelgeheim controleren (§6.2 stap 7)
  const hash = await sha256Hex(run.secretHex);
  const player = await claimName(run.name, hash);
  if (!player) return failure(409, 'name', cors);

  const before = player.isNew ? null : await bestTijd(player.id, run.niveau);

  // 5. De ronde opeisen: enkel als ze nog niet ingestuurd is. Twee inzendingen tegelijk: één wint.
  const used = await db.from('veger_games').update({ used_at: new Date().toISOString() })
    .eq('game_id', gameId).is('used_at', null).select('game_id');
  if (used.error) throw used.error;
  if (!used.data || used.data.length === 0) return failure(409, 'copy', cors);

  // 6. Bewaren (§6.2 stap 8). game_id is ook uniek in veger_runs: een tweede vangnet.
  const ins = await db.from('veger_runs').insert({
    player_id: player.id,
    game_id: gameId,
    niveau: run.niveau,
    dag: run.dag,
    tijd_ms: run.tijdMs,
    bv3: run.bv3,
    sterren: run.sterren === true,
    game_version: run.version
  }).select('id').single();
  if (ins.error) {
    if (ins.error.code === '23505') return failure(409, 'copy', cors);
    // niet bewaard: de ronde terug vrijgeven, zodat een nieuwe poging nog kan
    await db.from('veger_games').update({ used_at: null }).eq('game_id', gameId);
    throw ins.error;
  }

  // vlaggen (§5.4): privé, enkel voor Jo. Een fout hier kost de speler zijn tijd niet.
  const f = run.flags;
  const fl = await db.from('veger_flags').insert({
    run_id: ins.data.id,
    verdacht: f.verdacht === true,
    devtools: f.devtools === true,
    bv3_per_s: f.bv3PerS,
    ritme_spreiding: f.ritmeSpreiding,
    verstreken_ms: Math.round(f.verstrekenMs)
  });
  if (fl.error) console.error(JSON.stringify({ vlaggen: fl.error.message, run_id: ins.data.id }));

  // 7. Antwoord: lager is beter
  return reply(200, {
    ok: true,
    tijdMs: run.tijdMs,
    sterren: run.sterren === true,
    personalBest: (await bestTijd(player.id, run.niveau)) ?? run.tijdMs,
    todayBest: (await bestTijd(player.id, run.niveau, run.dag)) ?? run.tijdMs,
    newBest: before === null || run.tijdMs < before,
    robot: player.robot
  }, cors);
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get('origin');
  const cors = corsHeaders(origin);
  try {
    // Een browser van een vreemde site krijgt niets; zonder Origin (curl) mag het wel.
    // CORS is geen beveiliging, de opslag en de herberekening wel.
    if (origin && !originAllowed(origin)) return failure(403, 'origin', cors);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return reply(405, { ok: false, code: 'method', message: MESSAGES.error }, cors);
    // route op het einde van het pad: …/noppenveger/opslag of …/noppenveger/submit
    const pad = new URL(req.url).pathname.replace(/\/+$/, '');
    if (pad.endsWith('/opslag')) return await opslag(req, cors);
    if (pad.endsWith('/submit')) return await submit(req, cors);
    return reply(404, { ok: false, code: 'route', message: MESSAGES.error }, cors);
  } catch (err) {
    // geen geheimen in de logs: enkel de foutmelding
    const message = err && typeof err === 'object' && 'message' in err ? String(err.message) : String(err);
    console.error(JSON.stringify({ error: message }));
    return failure(500, 'error', cors);
  }
});
