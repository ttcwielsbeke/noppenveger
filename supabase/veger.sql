-- ============================================================
-- NOPPENVEGER — online erelijst
-- Plak dit hele bestand in Supabase -> SQL Editor -> Run. Enkel na Jo's akkoord:
-- het project wordt gedeeld met de andere clubspellen.
-- Opnieuw draaien mag, er gaat niets stuk. Het raakt enkel tabellen met `veger_`.
--
-- Schrijven kan enkel de Edge Function `noppenveger` (service-rol, die RLS omzeilt).
-- Het publiek (anon-sleutel) mag alleen lezen, en enkel spelers, tijden en de twee views.
-- Ontwerp: docs/superpowers/specs/2026-11-27-noppenveger-design.md, §5.4 en §6.3
-- ============================================================

-- ------------------------------------------------------------
-- Tabellen
-- ------------------------------------------------------------

-- Spelers. `name_key` is de naam in kleine letters: "Jo" en "jo" zijn dezelfde speler.
create table if not exists public.veger_players (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 16),
  name_key   text generated always as (lower(name)) stored unique,
  robot      boolean not null default false,  -- door Jo met de hand gezet (zie onderaan)
  created_at timestamptz not null default now()
);

-- Het toestelgeheim (enkel de SHA-256-hash, hex). Door niemand te lezen behalve de functie.
create table if not exists public.veger_secrets (
  player_id   uuid primary key references public.veger_players (id) on delete cascade,
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$')
);

-- Eén rij per opslag (de eerste tik). Door niemand te lezen: wie de seed kan lezen, kent het bord.
-- Rijen ouder dan 2 dagen ruimt de functie zelf op (af en toe, bij een opslag).
create table if not exists public.veger_games (
  game_id          uuid primary key default gen_random_uuid(),
  seed             text not null check (seed ~ '^[0-9a-f]{8,128}$'),
  niveau           text not null check (niveau in ('NG', 'E', 'D', 'C', 'B', 'A')),
  eerste_cel       int  not null check (eerste_cel between 0 and 999),
  -- bewust geen default: de functie zet de klok zelf (new Date() in index.ts), één klok voor alles
  first_tap_at     timestamptz not null,
  used_at          timestamptz,           -- ingestuurd en bewaard: daarna telt de ronde niet meer
  gecontroleerd_at timestamptz,           -- zie het commentaar hieronder
  ip_hash          text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$')  -- SHA-256 van het IP, nooit het IP zelf
);

comment on column public.veger_games.gecontroleerd_at is
  'Het ogenblik van de eerste geslaagde controle (checkSubmit). Een tweede poging (andere naam na "naam bezet") '
  'wordt met dit ogenblik gecontroleerd, niet met het nieuwe "nu": anders valt elke herkansing door de klok '
  '(verstreken − klokSpeling ≤ tijd ≤ verstreken).';
comment on column public.veger_games.ip_hash is
  'SHA-256 (hex) van het IP van de opslag, enkel voor het tempo (hoogstens 120 per minuut). Nooit het IP zelf.';

create index if not exists veger_games_ip_tap_idx on public.veger_games (ip_hash, first_tap_at desc);
create index if not exists veger_games_tap_idx    on public.veger_games (first_tap_at);

-- Eén rij per nagerekende, gewonnen ronde. Enkel de uitkomst: de acties zelf bewaren we niet.
create table if not exists public.veger_runs (
  id           bigint generated always as identity primary key,
  player_id    uuid not null references public.veger_players (id) on delete cascade,
  -- uniek: een ronde telt maar één keer. Géén foreign key: oude veger_games worden opgeruimd.
  game_id      uuid not null unique,
  niveau       text not null check (niveau in ('NG', 'E', 'D', 'C', 'B', 'A')),
  dag          text not null check (dag ~ '^\d{4}-\d{2}-\d{2}$'),   -- kalenderdag in Europe/Brussels
  tijd_ms      int  not null check (tijd_ms between 0 and 3600000),
  bv3          int  not null check (bv3 between 0 and 1000),
  sterren      boolean not null default false,                     -- de 3-sterren bal (§3.2)
  game_version int  not null check (game_version >= 1),
  created_at   timestamptz not null default now()
);

create index if not exists veger_runs_niveau_dag_tijd_idx on public.veger_runs (niveau, dag, tijd_ms, created_at);
create index if not exists veger_runs_niveau_tijd_idx     on public.veger_runs (niveau, tijd_ms, created_at);
create index if not exists veger_runs_player_niveau_idx   on public.veger_runs (player_id, niveau, tijd_ms);

-- De vlaggen van een run (§5.4). Door niemand te lezen behalve Jo in de SQL Editor:
-- in een kleine club mag niemand publiek "verdacht" heten.
create table if not exists public.veger_flags (
  run_id          bigint primary key references public.veger_runs (id) on delete cascade,
  verdacht        boolean not null default false,   -- 3BV/s hoger dan verdachtVanaf
  devtools        boolean not null default false,   -- de gsm zag ontwikkelaarstools (§5.2)
  bv3_per_s       double precision not null,
  ritme_spreiding double precision not null,        -- standaardafwijking / gemiddelde van de tikafstanden
  verstreken_ms   bigint not null                   -- nu − first_tap_at bij de controle
);

-- ------------------------------------------------------------
-- Views: de snelste run per speler. security_invoker: de RLS van de tabellen blijft gelden.
-- Gelijke tijd: de vroegste telt. Nooit seed, game_id of vlaggen.
-- (created_at staat erin om bij gelijke tijd op te sorteren.)
-- ------------------------------------------------------------

create or replace view public.veger_daily_best
  with (security_invoker = true) as
select distinct on (r.niveau, r.dag, r.player_id)
  p.name, r.niveau, r.dag, r.tijd_ms, r.sterren, p.robot, r.created_at
from public.veger_runs r
join public.veger_players p on p.id = r.player_id
order by r.niveau, r.dag, r.player_id, r.tijd_ms asc, r.created_at asc;

create or replace view public.veger_alltime_best
  with (security_invoker = true) as
select distinct on (r.niveau, r.player_id)
  p.name, r.niveau, r.tijd_ms, r.sterren, p.robot, r.created_at
from public.veger_runs r
join public.veger_players p on p.id = r.player_id
order by r.niveau, r.player_id, r.tijd_ms asc, r.created_at asc;

-- ------------------------------------------------------------
-- Toegang (RLS): lezen mag op spelers en tijden, schrijven enkel via de service-rol
-- ------------------------------------------------------------

alter table public.veger_players enable row level security;
alter table public.veger_secrets enable row level security;
alter table public.veger_games   enable row level security;
alter table public.veger_runs    enable row level security;
alter table public.veger_flags   enable row level security;

drop policy if exists "veger_players lezen" on public.veger_players;
create policy "veger_players lezen" on public.veger_players
  for select to anon, authenticated using (true);

drop policy if exists "veger_runs lezen" on public.veger_runs;
create policy "veger_runs lezen" on public.veger_runs
  for select to anon, authenticated using (true);

-- Op veger_secrets, veger_games en veger_flags bewust geen enkele policy, en nergens
-- insert/update/delete: de service-rol omzeilt RLS toch.

-- Supabase geeft nieuwe tabellen en views standaard alle rechten aan anon en authenticated.
-- Eerst alles intrekken, dan enkel `select` teruggeven.
revoke all on public.veger_players, public.veger_secrets, public.veger_games,
  public.veger_runs, public.veger_flags,
  public.veger_daily_best, public.veger_alltime_best
  from anon, authenticated;

grant select on public.veger_players, public.veger_runs,
  public.veger_daily_best, public.veger_alltime_best
  to anon, authenticated;

-- De API (PostgREST) leest de nieuwe tabellen meteen in.
notify pgrst, 'reload schema';

-- ------------------------------------------------------------
-- Voor Jo (SQL Editor), nooit automatisch:
--   robot zetten:     update public.veger_players set robot = true  where name_key = lower('naam');
--   terug mens:       update public.veger_players set robot = false where name_key = lower('naam');
--   vlaggen bekijken: select p.name, r.niveau, r.dag, r.tijd_ms, f.*
--                     from public.veger_flags f
--                     join public.veger_runs r on r.id = f.run_id
--                     join public.veger_players p on p.id = r.player_id
--                     where f.verdacht or f.devtools order by r.created_at desc;
--   naam vrijgeven (toestel kwijt): delete from public.veger_secrets
--                     where player_id = (select id from public.veger_players where name_key = lower('naam'));
--                     (de volgende die de naam gebruikt, claimt hem; de oude runs blijven bij die naam)
-- ------------------------------------------------------------
