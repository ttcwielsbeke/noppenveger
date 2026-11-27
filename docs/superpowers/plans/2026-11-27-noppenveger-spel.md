# NOPPENVEGER — bouwplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** een mijnenveger in tafeltennisthema (bladen = mijnen, ballen = vlaggen) met zes klassementsniveaus, willekeurige borden zonder gokken en een erelijst die de server zelf narekent.

**Architecture:** pure spellogica (`rng.js`, `bord.js`, `spel.js`, `config.js`) die in de browser, in node (tests) en in de Edge Function (Deno) exact hetzelfde uitkomt. De browser tekent een raster van HTML-cellen en houdt de ronde in een closure; het bord staat vermengd in het geheugen (`kluis.js`). Eén Edge Function `noppenveger` met twee routes: `opslag` (eerste tik: geeft de seed, noteert de tijd) en `submit` (speelt de tikken opnieuw af, controleert de klok, bewaart).

**Tech Stack:** vanilla HTML/CSS/JS zonder build, `node --test` (node 22), Supabase (Postgres + Edge Function in Deno), kit van de hub.

**Spec:** `noppenveger/docs/superpowers/specs/2026-11-27-noppenveger-design.md` — lees die eerst. §-verwijzingen hieronder gaan naar dat ontwerp.

## Global Constraints

- Vanilla HTML/CSS/JS, geen build, geen npm, geen frameworks. Enige externe bron: Google Fonts (Press Start 2P).
- Alle tekst voor spelers, docs en code-commentaar in het Nederlands (Vlaams).
- Geluid enkel Web Audio. Kit is een kopie in `noppenveger/kit/`: nooit aanpassen, enkel `python kit/tools/sync-kit.py noppenveger` vanuit de hub.
- Pure modules volgen het patroon van NOPPENLADDER: `(function (root) { const NV = root.NV = root.NV || {}; … })(typeof globalThis !== 'undefined' ? globalThis : this);` plus `module.exports` voor node. Geen `document`/`window` in pure modules.
- Determinisme: in `rng.js`, `bord.js`, `spel.js` enkel gehele bewerkingen, `Math.imul`, `Math.floor`, vaste lusvolgorde (index 0 → n−1). Geen `Math.random`, geen `Date`, geen `Map`/`Set`-volgorde waar die de uitkomst bepaalt.
- Niveaus (§3.1): NG 8×8/8 · E 9×10/12 · D 9×12/18 · C 10×14/26 · B 11×15/33 · A 12×16/43 (kolommen × rijen / bladen).
- Kleinste scherm 360 × 640 px zichtbaar; hele bord zonder scrollen; geen ticker tijdens het spelen.
- localStorage: `ttcw_board_noppenveger`, `ttcw_sound_noppenveger`, `ttcw_secret_noppenveger`, `ttcw_klassement_noppenveger`, gedeeld `ttcw_name`.
- Supabase-project `aqaikstibteqcdgxtuiw`, tabellen met voorvoegsel `veger_`; anon enkel `select` op `veger_players`, `veger_runs`, views. `veger_games`, `veger_secrets`, `veger_flags`: niemand.
- Tijdzone `Europe/Brussels`; spelklok `performance.now()`.
- `config.js` blijft op `provider: 'local'` tot Jo de SQL heeft gedraaid en de functie heeft gedeployed (§9). Niets live zetten, niets pushen zonder Jo.
- Commits in de repo `noppenveger/` (eigen git-repo); hubwijzigingen in de hub-repo.

## Review Focus

1. **Tik op een cel met een bal in TIK-modus** → er gebeurt niets (geen blad geraakt). Test in Taak 4 (`open op een bal doet niets`).
2. **Lang drukken** geeft na het loslaten geen extra tik → enkel de bal wordt gelegd. Test in Taak 8 (`lang drukken geeft geen tik bij loslaten`).
3. **Akkoord op een getal met te weinig of te veel ballen** → niets gaat open. Test in Taak 4 (`akkoord met verkeerd aantal ballen doet niets`).
4. **Trage opslag**: komt het antwoord pas na 2 s, dan blijft de ronde een oefenronde en wordt het late antwoord genegeerd. Test in Taak 7 (`opslag na de wachttijd telt niet`).
5. **Tabblad verlaten tijdens het spelen** → de klok loopt door, maar de devtools-vlag slaat níet aan op die sprong. Test in Taak 8 (`sprong terwijl verborgen is geen vlag`).

---

### Taak 1: Map, sjabloon en hub

**Files:**
- Create (door het script): `noppenveger/` uit `template/` + `noppenveger/kit/`
- Delete: `noppenveger/game.js` (voorbeeldspel van het sjabloon), `noppenveger/style.css`-inhoud leegmaken tot een kop
- Create: `noppenveger/test/.gitkeep`, `noppenveger/README.md` (vervangt de sjabloon-README: korte uitleg, link naar het ontwerp)
- Modify (hub): `kit/STIJLGIDS.md` §1 en §8, `CLAUDE.md` (structuur-lijst), `.gitignore` en `.claude/launch.json` (doet het script)

- [ ] **Stap 1:** vanuit de hub:
  `python tools/nieuw-spel.py noppenveger --titel "NOPPENVEGER" --bestaande-map --kop "Materiaalcommissie verstopt noppenbladen in de sporthal. Bestuur ontkent elke betrokkenheid." --omschrijving "Veeg de sporthal vrij zonder op een noppenblad te tikken."`
  Verwacht: poort 8134 in `.claude/launch.json`, `/noppenveger/` in `.gitignore`, `noppenveger/.git` bestaat, het ontwerp en dit plan zijn blijven staan.
- [ ] **Stap 2:** `game.js` weg, `<script src="game.js">` uit `index.html` (komt terug als `app.js` in Taak 10). README vervangen.
- [ ] **Stap 3:** hub: in `kit/STIJLGIDS.md` §1 onder de dagzaal-regel: *"Uitzondering: NOPPENVEGER heeft altijd willekeurige borden (een vast bord wordt een geheugenspel); 'vandaag' is daar een erelijst die elke dag leeg begint."* In §8 de poorttabel: `| 8134 | NOPPENVEGER |` en `8135+` voor nieuwe spellen. In `CLAUDE.md` `noppenveger/` (spel 6, in opbouw) aan de lijst toevoegen.
- [ ] **Stap 4:** `cd noppenveger && node --test` → "no test files"/0 tests, geen fout.
- [ ] **Stap 5: Commit** (twee repo's)
  - `noppenveger`: `git add -A && git commit -m "Start NOPPENVEGER vanuit het sjabloon, met ontwerp en bouwplan"`
  - hub: `git add kit/STIJLGIDS.md CLAUDE.md .gitignore .claude/launch.json && git commit -m "NOPPENVEGER: poort 8134, uitzondering op de dagzaal"`

### Taak 2: `config.js` en `rng.js`

**Files:**
- Create: `noppenveger/config.js`, `noppenveger/rng.js`
- Test: `noppenveger/test/rng.test.js`, `noppenveger/test/config.test.js`

**Interfaces:**
- Produces:
  - `globalThis.NV_CONFIG = { board: { provider: 'local', url, key, limit: 25, robotLimit: 5 }, game: { version: 1, volgorde: ['NG','E','D','C','B','A'], niveaus: { NG: { cols: 8, rows: 8, bladen: 8 }, … }, maxPogingen: 5000, verdachtVanaf: 4, klokSpelingMs: 4000, maxRondeMs: 3600000, minTikMs: 30, maxActies: 3000, opslagWachtMs: 2000, langDrukMs: 450 } }` (url en key: dezelfde waarden als `noppenladder/config.js`)
  - `NV.hash(str: string) → number` (cyrb53, overgenomen uit `noppenladder/rng.js`)
  - `NV.makeRng(seed: string) → () => number` (mulberry32, `[0,1)`)
  - `NV.rngInt(rng, n: number) → number` = `Math.floor(rng() * n)`, geheel in `0..n-1`
  - `NV.randomSeedHex(bytes = 16) → string` via `globalThis.crypto.getRandomValues` (32 hex-tekens). Enkel voor oefenrondes en de server, nooit in `maakBord`.

- [ ] **Stap 1: tests schrijven**
  - `zelfde seed geeft dezelfde reeks`: twee `makeRng('abc')` → eerste 100 waarden gelijk.
  - `rngInt blijft binnen bereik`: 10 000× `rngInt(r, 7)` ∈ 0..6, elk getal komt voor.
  - `randomSeedHex geeft 32 hex-tekens en verschilt`: `/^[0-9a-f]{32}$/`, twee oproepen ongelijk.
  - `niveaus volgens het ontwerp`: `NV_CONFIG.game.niveaus` exact `{NG:{cols:8,rows:8,bladen:8}, E:{cols:9,rows:10,bladen:12}, D:{cols:9,rows:12,bladen:18}, C:{cols:10,rows:14,bladen:26}, B:{cols:11,rows:15,bladen:33}, A:{cols:12,rows:16,bladen:43}}`, `volgorde` in die orde, alle `cols ≤ 12`, `provider === 'local'`.
- [ ] **Stap 2:** `node --test` → FAIL (modules ontbreken).
- [ ] **Stap 3:** beide bestanden schrijven.
- [ ] **Stap 4:** `node --test` → PASS.
- [ ] **Stap 5: Commit** `git commit -m "Instellingen en seedbare random generator"`

### Taak 3: `bord.js` — bladen leggen, oplosser, 3BV, maakBord

**Files:**
- Create: `noppenveger/bord.js`, `noppenveger/tools/meet.js`
- Test: `noppenveger/test/bord.test.js`

**Interfaces:**
- Consumes: `NV.makeRng`, `NV.rngInt`, `NV_CONFIG.game`
- Produces:
  - `NV.buren(cols, rows, i) → number[]` (oplopende index, 3 tot 8 cellen)
  - `NV.legBladen(rng, cols, rows, aantal, eersteCel) → Uint8Array` (1 = blad; nooit op `eersteCel` of haar buren; Fisher-Yates over de toegelaten cellen in indexvolgorde)
  - `NV.telBuren(cols, rows, bladen, i) → number`
  - `NV.losOp(cols, rows, bladen, eersteCel, opties = { totaal: true }) → boolean`
  - `NV.bv3(cols, rows, bladen) → number`
  - `NV.maakBord(seed: string, niveau: string, eersteCel: number) → { cols, rows, aantal, bladen: Uint8Array, pogingen: number }`; gooit `Error('te veel pogingen')` boven `maxPogingen`, `Error('niveau')` of `Error('cel')` bij foute invoer
  - `NV.alsBord(maak) → { cols, rows, aantal, isBlad(i) → boolean }` (gewone vorm, voor server en tests)

**Oplosser** (§4.2; streng = enkel zekere besluiten, de echte getallen worden pas gelezen als een cel bewezen veilig is):
```
open := vloed vanaf eersteCel (een 0 opent zijn buren, herhaald)
herhaal tot er niets meer verandert:
  voor elke open cel c met getal g en gesloten, niet-gemarkeerde buren U (indexvolgorde):
     m := g − (gemarkeerde buren van c)
     m == 0      → alle U veilig: openen (met vloed)
     m == |U|    → alle U markeren
     bewaar beperking (U, m)
  voor elk paar beperkingen (A, mA), (B, mB) met A ⊂ B (strikt):
     D := B \ A, d := mB − mA
     d == 0 → D veilig; d == |D| → D markeren
  overblijvend := aantal − gemarkeerd; dicht := gesloten, niet-gemarkeerde cellen
     overblijvend == 0 → alles in dicht veilig; overblijvend == |dicht| → alles markeren
klaar als elke cel zonder blad open is → true; anders false
```
**maakBord**: `rng = makeRng(seed + '|' + niveau + '|' + eersteCel)`; in een lus `legBladen` → `losOp`; eerste oplosbare teruggeven met `pogingen`.

- [ ] **Stap 1: tests schrijven**
  - `buren van hoek, rand en midden`: op 8×8: cel 0 → `[1,8,9]`; cel 7 → `[6,14,15]`; cel 9 → 8 buren.
  - `eerste cel en buren zijn altijd vrij`: 200 seeds per niveau, `legBladen` → `bladen[eersteCel]` en alle buren 0, som = `aantal`.
  - `oplosser: bekend oplosbaar bord`: 3×3 met één blad in hoek 8, eerste cel 0 → `true`.
  - `oplosser: bekende 50/50 weigert`: 2 kolommen × 3 rijen, bladen `[0,0, 0,0, 1,0]` (index 4), eerste cel 0 → `false` (cellen 4 en 5 zijn niet te onderscheiden).
  - `oplosser gebruikt het totaal`: `losOp` heeft een vierde parameter `opties = { totaal: true }`. Zoek in de test met een kleine brute-force (borden tot 4×4) een bord waarvoor `losOp(…, { totaal: false }) === false` en `losOp(…) === true`; zet dat bord vast in de test met een commentaar waarom.
  - `maakBord is deterministisch`: zelfde `(seed, niveau, cel)` → zelfde `bladen` (byte voor byte) en `pogingen`; andere cel → ander bord.
  - `maakBord geeft enkel oplosbare borden`: 50 seeds × 6 niveaus × willekeurige eerste cel → `losOp(...) === true`, `telBuren(eersteCel) === 0`.
  - `3BV`: 3×3 met blad in cel 8, eerste cel 0 → `bv3 === 1`; 3×1 `[0,1,0]` → `bv3 === 2`.
  - `foute invoer`: `maakBord('x', 'Z', 0)` gooit; `maakBord('x', 'NG', 64)` gooit.
- [ ] **Stap 2:** `node --test test/bord.test.js` → FAIL.
- [ ] **Stap 3:** `bord.js` schrijven.
- [ ] **Stap 4:** `node --test` → PASS.
- [ ] **Stap 5:** `tools/meet.js`: per niveau 300 borden (seeds `meet-0…`, eerste cel willekeurig uit `makeRng('meet')`), print gemiddelde en maximum van `pogingen` en ms. `node tools/meet.js`.
  Verwacht: niveau A max ≤ 150 ms op deze pc gedeeld door 3 (een gsm is ±3× trager) → doel **≤ 50 ms max op de pc**. Haalt A dat niet: `bladen` van A met 1 verlagen, opnieuw meten, tot het lukt (B evenzo). Wijzig dan ook de test van Taak 2 en noteer het in het ontwerp §3.1 en de README.
- [ ] **Stap 6: Commit** `git commit -m "Bord: bladen leggen, strenge oplosser, 3BV, meting"`

### Taak 4: `spel.js` — de ronde en de replay

**Files:**
- Create: `noppenveger/spel.js`
- Test: `noppenveger/test/spel.test.js`

**Interfaces:**
- Consumes: bord-vorm `{ cols, rows, aantal, isBlad(i) }` (Taak 3 `alsBord`, Taak 5 `kluis`), `NV.buren`, `NV.maakBord`, `NV.bv3`
- Produces:
  - `NV.startRonde(bord, eersteCel) → ronde` met velden `fase: 'bezig'|'gewonnen'|'verloren'`, `ballenOver: number`, `ooitFout: boolean`; opent de eerste cel (vloed)
  - `NV.open(ronde, cel) → { geopend: Array<{cel, getal}>, geraakt: number|null }` — niets bij een bal of open cel
  - `NV.bal(ronde, cel) → 'gelegd'|'leeg'|'ongeldig'` — `'leeg'` als `ballenOver === 0`, `'ongeldig'` op een open cel of bestaande bal
  - `NV.weg(ronde, cel) → 'weg'|'ongeldig'` — zet `ooitFout = true`
  - `NV.akkoord(ronde, cel) → { geopend, geraakt }` (§3.2 punt 6)
  - `NV.getal(ronde, cel) → number|null` (enkel voor open cellen), `NV.heeftBal(ronde, cel) → boolean`, `NV.isOpen(ronde, cel)`
  - `NV.eindBeeld(ronde) → { bladen: number[], fouteBallen: number[] }` — gooit zolang `fase === 'bezig'`
  - `NV.replay(seed, niveau, eersteCel, acties) → { fase, tijdMs, bv3, sterren: boolean, intervallen: number[] }`; `acties` = `[ms, soort, cel]`, soort ∈ `open bal weg akkoord`; gooit `Error('actie')` bij een onbekende soort, een actie na het einde of dalende `ms`. `sterren = fase === 'gewonnen' && !ooitFout`. Bij winst krijgen de overige bladen vanzelf een bal (enkel voor het beeld).
  - Een bal op een veilige cel zet `ooitFout = true` op het moment van leggen (`NV.bal` kent de onderliggende cel via `bord.isBlad`).

- [ ] **Stap 1: tests schrijven** (bord via `alsBord(maakBord('t1','NG',0))`, plus handgemaakte 3×3-borden voor randgevallen)
  - `eerste tik opent een 0 en zijn buren`.
  - `open op een bal doet niets`: bal leggen op een blad, `open` daarop → `geopend` leeg, `geraakt === null`, `fase === 'bezig'`.
  - `open op een blad verliest`: `geraakt === cel`, `fase === 'verloren'`, `eindBeeld` geeft alle bladen.
  - `ballenkar leeg`: `aantal` ballen leggen → volgende `bal` geeft `'leeg'`; `weg` → `ballenOver` +1.
  - `akkoord met verkeerd aantal ballen doet niets`: getal 2 met 1 bal rond → `geopend` leeg.
  - `akkoord met foute bal raakt een blad`: getal 1, bal op de verkeerde buur → `fase === 'verloren'`, `eindBeeld().fouteBallen` bevat die cel.
  - `winst als alle veilige cellen open zijn`, ook met nul ballen gelegd.
  - `replay: echte winst geeft tijd van de laatste actie, 3BV en sterren` (los het NG-bord op met `NV.losOp`-logica in een testhelper `speelPerfect(seed, niveau, cel)` in `test/bots.js` die acties `[ms, 'open', cel]` met 200 ms tussen elk teruggeeft).
  - `replay: een bal weghalen kost de sterren`.
  - `replay: actie na de winst gooit`; `dalende ms gooit`; `onbekende soort gooit`.
- [ ] **Stap 2:** `node --test test/spel.test.js` → FAIL.
- [ ] **Stap 3:** `spel.js` en `test/bots.js` schrijven.
- [ ] **Stap 4:** `node --test` → PASS.
- [ ] **Stap 5: Commit** `git commit -m "Spel: een ronde met ballen, akkoord en replay"`

### Taak 5: `kluis.js` — het bord vermengd in het geheugen

**Files:**
- Create: `noppenveger/kluis.js`
- Test: `noppenveger/test/kluis.test.js`

**Interfaces:**
- Consumes: uitvoer van `NV.maakBord`
- Produces: `NV.kluis(maak) → { cols, rows, aantal, isBlad(i) → boolean }`. Bewaart de bladen als bits in een `Uint32Array`, XOR met een sleutel uit `crypto.getRandomValues` (per kluis nieuw); `maak.bladen` wordt met nullen overschreven (`fill(0)`) en `maak.bladen = null`. Geen enkel eigen veld bevat de bladen leesbaar; de sleutel en de bits zitten enkel in de closure.

- [ ] **Stap 1: tests**
  - `kluis antwoordt hetzelfde als het gewone bord` (alle cellen, 6 niveaus).
  - `het origineel is gewist`: na `kluis(maak)` → `maak.bladen === null` en een vooraf bewaarde verwijzing naar de array is overal 0.
  - `niets leesbaars op het object`: `Object.keys(k)` is exact `['cols','rows','aantal','isBlad']`; `JSON.stringify(k)` bevat geen array.
  - `twee kluizen van hetzelfde bord hebben een andere sleutel` (via een testhaak `NV.kluis._sleutelVoorTest` die enkel bestaat als `globalThis.NV_TEST === true`).
- [ ] **Stap 2–4:** FAIL → schrijven → `node --test` PASS.
- [ ] **Stap 5: Commit** `git commit -m "Kluis: het bord vermengd bewaren"`

### Taak 6: Edge Function — controles (`core.js`) en kopieën

**Files:**
- Create: `noppenveger/supabase/functions/noppenveger/core.js`, `noppenveger/tools/sync-function.js`, `noppenveger/supabase/functions/_shared/` (kopieën)
- Test: `noppenveger/test/submit-core.test.js`, `noppenveger/test/sync.test.js`

**Interfaces:**
- Consumes: `NV.replay`, `NV_CONFIG.game`, `NV.bv3`
- Produces (`NV.submitCore`, ook `module.exports`):
  - `checkOpslag(body) → { ok: true, niveau, eersteCel } | { ok: false, status, code, message }` — `niveau` in `volgorde`, `eersteCel` geheel binnen het bord, `version === NV_CONFIG.game.version` (anders 426)
  - `checkSubmit(body, game, now: Date) → { ok: true, run } | { ok: false, status, code, message }` met `game = { seed, niveau, eerste_cel, first_tap_at: Date, used_at: Date|null }` en `run = { name, secretHex, niveau, dag, tijdMs, bv3, sterren, flags: { verdacht, devtools, bv3PerS, ritmeSpreiding, verstrekenMs } }`
  - `cleanName(raw)` (zelfde als NOPPENLADDER), `brusselsDate(date)`
  - `MESSAGES` met minstens `format`, `replay`, `version`, `ronde`, `name`, `copy`, `rate`, `origin`, `error` (teksten uit §6.2)
- Volgorde in `checkSubmit` exact zoals §6.2 stappen 1–6 (naam en bewaren doet `index.ts`). Klokregel: `verstreken = now − first_tap_at`; ok als `verstreken − klokSpelingMs ≤ tijdMs ≤ verstreken`. `ritmeSpreiding` = standaardafwijking / gemiddelde van de intervallen (0 bij < 3 acties). `verdacht = bv3PerS > verdachtVanaf`.
- `sync-function.js` `NAMES = ['config', 'rng', 'bord', 'spel']` (zoals `noppenladder/tools/sync-function.js`).

- [ ] **Stap 1: tests** (een echte winst uit `speelPerfect`, `first_tap_at` zo gekozen dat de klok klopt)
  - `echte ronde: ok, met herberekende tijd` (ook als `body.tijdMs` 1 is).
  - `verzonnen acties: 400 replay`; `verloren ronde: 400 replay`.
  - `oude versie: 426`; `ronde al ingestuurd (used_at gezet): 400 ronde`; `ronde ouder dan 60 min: 400 ronde`.
  - `tijden samengedrukt: 400 replay` — echte acties, maar `now` 30 s na `first_tap_at` terwijl de tijd 10 s is.
  - `sneller dan de klok: 400 replay` — `tijdMs` groter dan `verstreken`.
  - `binnen de speling: ok` — `verstreken = tijd + 3,9 s`.
  - `twee acties binnen 30 ms: 400 format`; `meer dan 3000 acties: 400 format`; `cel buiten het bord: 400 format`.
  - `verdacht bij 3BV/s boven 4, maar toch ok`.
  - `devtools wordt doorgegeven, weigert niets`.
  - `checkOpslag`: geldig → ok; niveau `'Z'` → 400; cel −1 → 400; oude versie → 426.
  - sync-test zoals `noppenladder/test/sync.test.js` (gelijk aan origineel, geen `document.`/`window.`).
- [ ] **Stap 2–4:** FAIL → `core.js`, `sync-function.js` schrijven, `node tools/sync-function.js` → `node --test` PASS.
- [ ] **Stap 5: Commit** `git commit -m "Edge Function: controles op opslag en inzending"`

### Taak 7: SQL, `index.ts` en het netwerkdeel van het spel (`board.js`)

**Files:**
- Create: `noppenveger/supabase/veger.sql`, `noppenveger/supabase/config.toml`, `noppenveger/supabase/functions/noppenveger/index.ts`, `noppenveger/board.js`
- Test: `noppenveger/test/board.test.js`

**Interfaces:**
- `veger.sql`: exact §6.3, idempotent zoals `noppenladder/supabase/ladder.sql` (zelfde stijl: kop, `if not exists`, `drop policy if exists`, `revoke`/`grant`). `veger_games` krijgt ook `ip_hash text` (tempo §6.1). `veger_runs.game_id` uniek maar géén foreign key (oude `veger_games` worden opgeruimd). Onderaan het robot-commando als commentaar.
- `config.toml`: `[functions.noppenveger] verify_jwt = false`.
- `index.ts` (zoals `noppenladder-submit/index.ts`, zelfde CORS-lijst): route op het einde van het pad.
  - `/opslag`: `checkOpslag` → tempo (≤ 30 rijen met dezelfde `ip_hash` in de laatste minuut, anders 429 `rate`) → `randomSeedHex()` → insert `veger_games` → 1 op 100: delete rijen ouder dan 2 dagen → `{ ok: true, game_id, seed }`.
  - `/submit`: body ≤ 128 KB → game ophalen (geen → 400 `ronde`) → `checkSubmit` → naam claimen/controleren (zoals NOPPENLADDER) → `update veger_games set used_at = now() where game_id = … and used_at is null returning game_id` (0 rijen → 409 `copy`) → insert `veger_runs` + `veger_flags` → antwoord `{ ok, tijdMs, sterren, personalBest, todayBest, newBest, robot }`.
- `board.js` — `NV.createBoard(cfg, storage, fetchFn) →`
  - `opslag(niveau, eersteCel) → Promise<{ ok: true, game_id, seed } | { ok: false }>`; time-out `opslagWachtMs`; `provider !== 'supabase'` → meteen `{ ok: false }`
  - `today(niveau)`, `allTime(niveau) → Promise<{ rows: [{ name, tijdMs, sterren, robot }], source }>`: van de views (mensen eerst, dan hoogstens `robotLimit` robots, zoals NOPPENLADDER), terugval op lokaal
  - `submitRun({ game_id, oefen, niveau, name, secret, version, acties, tijdMs, sterren, devtools }) →` zelfde vorm van antwoorden als `noppenladder/board.js` `submitRun`, met `tijdMs` in plaats van `score`. Eerst lokaal bewaren `{ name, niveau, tijdMs, sterren, dag, ts, oefen }`; `oefen` of geen `game_id` → enkel lokaal.
  - `getName()`, `setName(n)`, `cleanName(raw)`; `klassement() → niveau|null`, `zetKlassement(niveau)` (enkel als het hoger is in `volgorde`)

- [ ] **Stap 1: tests** (nep-`fetch` en nep-`storage`, zoals `noppenladder/test/board.test.js`)
  - `lokaal: snelste tijd per naam per niveau, vandaag apart`.
  - `opslag na de wachttijd telt niet`: nep-fetch antwoordt na 2500 ms (nep-klok of echte `setTimeout` met `opslagWachtMs: 50` in de test-config) → `{ ok: false }`.
  - `opslag zonder server: meteen ok false`.
  - `submit: naam bezet → { ok:false, code:'name' }`; `geen netwerk → lokaal, offline`; `oefen → nooit fetch`.
  - `klassement stijgt enkel`: C, dan D → blijft C; dan A → A.
  - `cleanName gelijk aan core.cleanName` (10 lastige namen).
- [ ] **Stap 2–4:** FAIL → schrijven → `node --test` PASS.
- [ ] **Stap 5:** `veger.sql` en `index.ts` nalezen tegen §6.2–6.3 (geen deno hier; een fresh reviewer leest ze in de eindreview). Niets uitvoeren op Supabase.
- [ ] **Stap 6: Commit** `git commit -m "Erelijst: SQL, Edge Function en netwerkdeel van het spel"`

### Taak 8: invoer en waakhond (`invoer.js`, `waak.js`)

**Files:**
- Create: `noppenveger/invoer.js`, `noppenveger/waak.js`
- Test: `noppenveger/test/invoer.test.js`, `noppenveger/test/waak.test.js`

**Interfaces:**
- `NV.drukLogica({ langMs }) → { neer(cel, t), op(cel, t), weg(), tik(t) → event|null, rechts(cel) }` — puur, met eigen tijd. Events: `{ soort: 'tik', cel }` (kort drukken en loslaten op dezelfde cel), `{ soort: 'lang', cel }` (na `langMs` ingedrukt; `tik(t)` levert het zodra `t − neer ≥ langMs`), `{ soort: 'lang', cel }` bij `rechts`. Na een `lang` geeft het loslaten niets. Schuiven naar een andere cel of `weg()` annuleert.
- `NV.maakInvoer(raster: HTMLElement, opties: { langMs, opTik(cel), opLang(cel) })` — pointer events + `contextmenu` (preventDefault) die `drukLogica` voeden; cel = `data-i` op het celelement (een index, verklapt niets).
- `NV.maakWaker({ sprongMs: 1000, maatVerschil: 160 }) → { frame(nu, zichtbaar), venster(outerW, innerW, outerH, innerH), verdacht() → boolean }`.

- [ ] **Stap 1: tests**
  - `kort drukken is een tik`; `lang drukken is een bal`; `lang drukken geeft geen tik bij loslaten`; `schuiven annuleert`; `rechtsklik is lang`.
  - `sprong terwijl zichtbaar is een vlag`: frames 0, 16, 1500 (zichtbaar) → `verdacht() === true`.
  - `sprong terwijl verborgen is geen vlag`: frame 0 zichtbaar, 1500 met `zichtbaar=false`, 1516 zichtbaar → `false`.
  - `groot venster-verschil is een vlag`: `venster(1600, 1200, 900, 880)` → `true`; `venster(1600, 1590, 900, 820)` → `false`.
- [ ] **Stap 2–4:** FAIL → schrijven → PASS.
- [ ] **Stap 5: Commit** `git commit -m "Invoer (tik, lang drukken, rechtsklik) en waakhond"`

### Taak 9: raster, tekenen en geluid (`render.js`, `fx.js`, `audio.js`, `teksten.js`)

**Files:**
- Create: `noppenveger/render.js`, `noppenveger/fx.js`, `noppenveger/audio.js`, `noppenveger/teksten.js`, `noppenveger/style.css`
- Test: `noppenveger/test/teksten.test.js`

**Interfaces:**
- `NV.maakRaster(el, cols, rows) → { toon(cel, staat, getal?), reset(), celMaat() }`; `staat` ∈ `dicht | bal | open | blad | geraakt | fouteBal`. Elke `dicht`-cel heeft exact dezelfde klasse en geen tekst, `aria-label`, `title` of `data-` buiten `data-i` (§5.2 punt 2). Celmaat = `min(floor(breedte/cols), floor(hoogteVoorBord/rows))`, opnieuw bij `resize`.
- `NV.GETAL_KLEUR = ['', '#0092d6', '#78be20', '#e30613', …]` (4–8: donkere tinten, leesbaar op `#1f4fa3`; de bouwer kiest).
- `NV.maakFx(canvas) → { noppenspeler(), cascade(cellen), stop() }` — respecteert `prefers-reduced-motion` (geen sprong, geen schudden).
- `NV.maakGeluid(sound) → { tik(), open(n), bal(), blad(), winst(), leeg() }` (Web Audio, `sound.on` van `TTCW.ui.muteButton`).
- `NV.TEKSTEN = { ticker: string[8..12], quipWinst: string[], quipVerlies: string[], meldingen: { leeg: 'ballenkar leeg!', net: 'bal in het net', oefen: 'geen verbinding: oefenronde', opslag: 'opslag…', stijg: niveau => 'je stijgt naar ' + niveau + '!' } }`.
- `style.css`: tafel `#1f4fa3`, witte lijnen, het net dwars over het midden van het raster, kit-tokens; HUD (tijd, ballen, niveau), knoppen TIK/BAL (actieve modus licht op), niveau-rij op het titelscherm.

- [ ] **Stap 1: test** `teksten.test.js`: ticker heeft 8–12 kopjes; elke quip en elk kopje is niet leeg en hoogstens 90 tekens; `meldingen.stijg('C') === 'je stijgt naar C!'`. (Geen echte leden bij naam: dat controleert de reviewer, niet een test.)
- [ ] **Stap 2–4:** FAIL → schrijven → PASS.
- [ ] **Stap 5: Commit** `git commit -m "Raster, effecten, geluid en teksten"`

### Taak 10: het spel aan elkaar (`index.html`, `app.js`)

**Files:**
- Modify: `noppenveger/index.html` (HUD, `#raster` + `<canvas id="fx">` in `#stage`, TIK/BAL-knoppen, niveau-rij en "jouw klassement" op het titelscherm, eindscherm, erelijst met niveau-tabs + vandaag/aller tijden, scripts in volgorde `kit/tokens.js kit/ttcw.js config.js rng.js bord.js spel.js kluis.js board.js invoer.js waak.js render.js fx.js audio.js teksten.js app.js`)
- Create: `noppenveger/app.js`

**Interfaces:**
- Consumes: alles hierboven.
- `app.js` is één IIFE; **niets** op `window` (ook geen `NV.app`). De ronde, de kluis, `game_id` en de acties leven enkel in die closure. `?debug` (raster met bladen zichtbaar) enkel als `location.hostname` `localhost` of `127.0.0.1` is. `?lokaal` → altijd oefenronde.
- Verloop (§3.2, §4.1, §7):
  1. SPELEN → gesloten raster meteen; modus TIK. De HUD-klok toont tienden van seconden en blijft op 999,9 staan.
  2. Eerste tik → `board.opslag(niveau, cel)` (≤ `opslagWachtMs`, toont `opslag…`). Ok → `maakBord(seed, niveau, cel)`, `seed` en het antwoordobject wissen; anders → `randomSeedHex()` en `oefen = true` (melding). Dan `kluis(maak)`, `startRonde`, klok start (`performance.now()`), acties vanaf nu met `ms` sinds die start.
  3. Tik: TIK-modus → op open getal `akkoord`, anders `open`; BAL-modus → `bal`/`weg`. Lang/rechts → `bal`/`weg`. Elke actie in `acties` (`[ms, soort, cel]`), behalve een actie die niets deed.
  4. Verloren → `fx.noppenspeler()`, "PIPS OUT!", `eindBeeld` tonen (fouteBallen met "bal in het net"), quip; niets naar de server.
  5. Gewonnen → tijd, 3-sterren bal als `!ooitFout`, `zetKlassement` + "je stijgt naar X!" bij een hoger niveau, `submitRun` met `devtools: waker.verdacht()`; antwoord tonen (bewaard / naam bezet → naamveld / herladen / geweigerd / niet ingestuurd).
- [ ] **Stap 1:** schrijven.
- [ ] **Stap 2:** `node --test` → alles PASS (niets mag breken).
- [ ] **Stap 3: in de browser nagaan** (preview `noppenveger`, poort 8134), met `?lokaal`:
  - elk niveau: hele bord zichtbaar zonder scrollen bij 360 × 640 (`resize_window`) én bij 460 breed;
  - eerste tik opent een stuk; lang drukken legt een bal en opent niets; tik op een bal doet niets; akkoord werkt;
  - een blad raken toont de noppenspeler en "bal in het net"; winnen toont tijd en sterren; klassement stijgt;
  - `Object.keys(window)` bevat niets nieuws dat het bord kent; in de DOM zijn alle gesloten cellen identiek (`javascript_tool`: unieke `outerHTML` zonder `data-i`).
  - console zonder fouten. Schermafdruk als bewijs.
- [ ] **Stap 4: Commit** `git commit -m "NOPPENVEGER speelbaar: schermen, ronde, erelijst"`

### Taak 11: afwerking

**Files:**
- Modify: `noppenveger/README.md`, `noppenveger/tools/og.html`, `noppenveger/docs/superpowers/specs/2026-11-27-noppenveger-design.md` (enkel §3.1 als Taak 3 de getallen wijzigde)
- Create: `noppenveger/og.jpg`

- [ ] **Stap 1:** README: spelen (niveaus, TIK/BAL, lang drukken, akkoord, 3-sterren bal), de meting uit Taak 3, valsspelen in het kort (§5.1), live zetten = §9 van het ontwerp woordelijk, tests (`node --test`, `node tools/sync-function.js`, `node tools/meet.js`).
- [ ] **Stap 2:** `og.jpg` uit het echte spel: `tools/og.html` aanpassen (een half gespeeld C-bord met een vaste oefenseed), `python ../kit/tools/ogsave.py` vanuit `noppenveger/`. Controleer 1200 × 630.
- [ ] **Stap 3:** `node --test` PASS, `node tools/sync-function.js` geeft geen verschil (`git status` schoon na het draaien).
- [ ] **Stap 4: Commit** `git commit -m "README en link-preview"`
- [ ] **Stap 5:** Jo melden wat hij zelf doet (§9): repo `ttcwielsbeke/noppenveger` aanmaken en pushen, Pages aanzetten, `veger.sql` draaien, de functie deployen, dan `provider: 'supabase'`. Niets daarvan zelf doen.
