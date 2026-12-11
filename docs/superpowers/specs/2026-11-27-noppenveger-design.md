# NOPPENVEGER — ontwerp

Status: **goedgekeurd door Jo op 2026-11-27**.
Spel 6 van TTC Wielsbeke-Spotit. Mag vóór NOPPENLADDER uitkomen.

> *"Materiaalcommissie verstopt noppenbladen in de sporthal. Bestuur ontkent elke betrokkenheid."*
> — Wielsbeke nieuwsflits

## 1. Wat en waarom

Een mijnenveger in tafeltennisthema, voorgesteld door een clublid. De mijnen zijn **pips-out bladen**, de vlaggen
zijn **ballen**. Het publiek is de hele club, van NG tot de beste spelers, dus er zijn zes niveaus genoemd naar het
Belgische klassement. Het spel moet kort zijn (kantine, bus), op de gsm, en een **eerlijke** erelijst hebben: Jo wil
uitdrukkelijk geen valsspelers.

Succes =
- een NG-speler snapt het spel zonder uitleg, een A-speler vindt niveau A echt moeilijk;
- wie verliest, verliest door een denkfout, nooit door pech (geen 50/50);
- een tijd op de erelijst is echt gespeeld, op een bord dat de server heeft uitgedeeld, in de tijd die de server zag;
- het voelt als een clubspel: nieuwsflits, ticker, noppenspeler, clubkleuren.

### Doelen, niet-doelen, anti-doelen

| | |
|---|---|
| **doelen** | zes niveaus · willekeurige borden zonder gokken · erelijst per niveau (vandaag + aller tijden) · servercontrole van elke tijd · zoveel mogelijk verstoppen voor de ontwikkelaarstools |
| **niet-doelen** | een vast dagbord ("dagzaal") · time-out of tip van de trainer · een ladder die je moet beklimmen · een bord dat groter is dan het gsm-scherm (geen scrollen, geen zoomen) · elke tik langs de server |
| **anti-doelen** | een speler verliest op een gok · een nagemaakte tijd komt op de lijst · het spel voelt traag omdat het op het netwerk wacht · een eerlijke speler wordt geweigerd omdat hij snel is |

## 2. Benaderingen (besproken en gekozen)

| vraag | opties | gekozen | waarom |
|---|---|---|---|
| niveaus | (1) zes vaste niveaus naar het klassement · (2) het klassement opklimmen, NG → A, ~17 stappen | **(1)** | elke speler weet meteen waar hij hoort; (2) zit dicht tegen de ladder van NOPPENLADDER |
| borden | (1) één dagbord voor iedereen (zoals de stijlgids zegt) · (2) altijd willekeurig | **(2)** | Jo: "zelfde bord is na twee keer een geheugenspel". *Vandaag* is gewoon een erelijst die elke dag leeg begint. Bewuste uitzondering op de stijlgids (§1, dagzaal) |
| speelveld tekenen | (1) raster van HTML-cellen (CSS grid) · (2) alles op canvas | **(1)** | tikken, lang drukken en rechtsklik zijn betrouwbaar op de gsm, scherp op elk scherm; canvas enkel voor effecten |
| anti-cheat | (A) enkel browser + databaseregels · (B) server deelt het bord uit en speelt de tikken opnieuw af · (C) server beoordeelt elke tik | **(B)**, plus elk trucje om het bord te verstoppen | (A) laat een verzonnen tijd door; (C) maakt elke tik traag, werkt niet zonder netwerk en gaat over het gratis Supabase-plan |

## 3. Het spel

### 3.1 Niveaus

| niveau | bord (kolommen × rijen) | bladen | dichtheid |
|---|---|---|---|
| **NG** | 8 × 8 | 8 | 12,5 % |
| **E** | 9 × 10 | 12 | 13,3 % |
| **D** | 9 × 12 | 18 | 16,7 % |
| **C** | 10 × 14 | 26 | 18,6 % |
| **B** | 11 × 15 | 33 | 20,0 % |
| **A** | 12 × 16 | 43 | 22,4 % (zoals de klassieke "expert") |

- Hoogstens 12 kolommen: op 440 px speelveld is een cel dan ±36 px, groot genoeg om te tikken. Moeilijker = hoger,
  niet breder. Het hele bord past op het scherm, zonder scrollen.
- **Kleinste scherm (keuze van de ontwerper)**: 360 × 640 px zichtbaar. De celmaat volgt uit wat past in breedte én
  hoogte (HUD, bord, TIK/BAL); op zo'n scherm is een cel op A ±30 px. Tijdens het spelen geen ticker onder het bord
  (die staat op het titel- en eindscherm). Daarom zijn A en B 16 en 15 rijen hoog, niet meer.
- Alle niveaus staan van bij de start open; je kiest zelf.
- De getallen mogen na het testen nog schuiven (vooral A, zie §5.3), maar het aantal niveaus en hun namen liggen vast.

### 3.2 Een ronde

1. **Titelscherm**: nieuwsflits, logo NOPPENVEGER, een rij met de zes niveaus (het gekozen niveau licht op),
   de rode knop SPELEN, ERELIJST als ghost-knop, clublogo + Spotit. Daaronder **"jouw klassement"**: het hoogste
   niveau dat je op dit toestel ooit uitspeelde (of "nog geen klassement").
2. **Speelveld**: bovenaan de HUD met tijd, ballen over, en het niveau. Het bord is een tafel van bovenaf: blauw
   blad (`#1f4fa3`), witte lijnen, het net dwars over het midden. Een gesloten cel is blad, een open cel is een donkere, verzonken vlek (`#0b1e44`): op het tafelblauw zelf
   zijn de clubkleuren blauw en rood niet leesbaar. Goedgekeurd door Jo op 2026-11-28.
   Onderaan twee knoppen: **TIK** en **BAL** (welke modus actief is, licht op).
3. **De opslag**: de eerste tik is altijd veilig en is altijd een 0, dus er gaat meteen een stuk open.
   De klok start als dat eerste stuk opengaat (na het antwoord van de server, §4.1).
4. **Getallen in clubkleuren**: 1 blauw `#0092d6`, 2 groen `#78be20`, 3 rood `#e30613`, 4–8 lichtere tinten
   (de bouwer koos ze; leesbaar op de donkere open cel is de eis).
5. **Ballen**: je hebt er precies zoveel als er bladen zijn. Is de ballenkar leeg, dan kan je geen bal meer leggen
   ("ballenkar leeg!"). Een bal leg en haal je weg met: de BAL-modus en tikken, **lang drukken** (in beide modi), of
   **rechtsklik** op de computer. Een cel met een bal kan je niet openen.
6. **Akkoord (keuze van de bouwer-ontwerper, Jo kan het schrappen)**: tik je op een open getal dat al evenveel ballen
   rond zich heeft, dan gaan al zijn andere buren open. Ligt een van die ballen fout, dan raak je een blad.
   Standaard in elke mijnenveger en nodig voor snelle tijden.
7. **Een blad geraakt**: de noppenspeler (rood shirt, rode noppen) springt in beeld met **"PIPS OUT!"**, alle bladen
   komen bloot, en elke bal die fout lag krijgt **"bal in het net"** (een balletje in het net getekend).
   Kort, cursief quipje. Verloren rondes gaan niet naar de server.
8. **Bord uitgespeeld** (alle veilige cellen open): de tijd verschijnt, de overgebleven bladen krijgen vanzelf een bal,
   de tijd gaat naar de server (§6) en naar de lijst op het toestel.
   - **3-sterren bal** 🟠 naast je tijd als je **nooit een bal fout legde**: elke bal die je in die ronde legde, lag op
     een blad, en je haalde er nooit een weg. (Bij winst kan er geen foute bal meer liggen, want een cel met een bal
     kan niet open; daarom telt "ooit fout gelegd".)
   - Eerste keer dit niveau uitgespeeld en het is hoger dan je klassement → **"je stijgt naar C!"**.
9. **Klok**: tot 999,9 s op het scherm. Na 60 minuten is de ronde nog speelbaar, maar telt ze niet meer (§6.2).

### 3.3 Toon, geluid, beweging

- Ticker onderaan met 8–12 kopjes (materiaalcommissie, bladen kwijt, noppenspeler, kantine, Spotit). De bouwer schrijft ze.
- Geluid, allemaal Web Audio: tik (droog klikje), stuk open (rits), bal leggen (pok op tafel), blad geraakt
  (rubbergeluid + "boing"), winst (korte fanfare). Geluid aan/uit met `#mute`.
- `prefers-reduced-motion`: geen schudden, geen ticker-animatie, de noppenspeler verschijnt zonder sprong.

## 4. Willekeur en het bord

### 4.1 Wie maakt het bord

- De **server** geeft een `seed` (128 bits uit `crypto.getRandomValues`) en een `game_id`, en wel pas **op de eerste
  tik**: de gsm stuurt `niveau + eersteCel`, de server noteert het moment (`first_tap_at`) en antwoordt met de seed.
  Zo ziet de server zelf wanneer de ronde begint (§6.2 stap 5). Niets van het bord staat in de repo.
- Dat kost één heen-en-weer op de eerste tik (meestal 0,1–0,3 s). Het spel vult die met de opslag-animatie; de klok
  start pas als het bord opengaat, dus de speler verliest er geen tijd door.
- Het bord zelf ontstaat pas bij de **eerste tik**: `maakBord(seed, niveau, eersteCel)`. Zo is de eerste cel altijd
  een 0, en bestaat het bord vóór de eerste tik nergens, ook niet in het geheugen.
- Dezelfde functie draait op de server (§6), dus `seed + niveau + eersteCel` → altijd exact hetzelfde bord.
  Enkel gehele bewerkingen, eigen random generator (cyrb53 + mulberry32 zoals in `noppenladder/rng.js`),
  geen `Math.random`, geen afhankelijkheid van de volgorde van objecteigenschappen.

### 4.2 Zonder gokken

1. Leg de bladen willekeurig, nooit op de eerste cel of haar buren.
2. Laat een **oplosser** het bord spelen vanaf de eerste cel, met enkel logica:
   - één getal: alle gesloten buren zijn bladen, of alle gesloten buren zijn veilig;
   - twee getallen samen (deelverzamelingregel): wat het ene meer weet dan het andere;
   - op het einde: het totaal aantal bladen dat overblijft.
3. Komt de oplosser niet tot het einde, dan nieuwe bladen (volgende getallen uit dezelfde random reeks) en opnieuw.
4. De oplosser is **streng**: zegt hij "oplosbaar", dan is het echt zonder gokken op te lossen. Een te zwakke oplosser
   weigert enkel meer borden; dat kost tijd, nooit eerlijkheid.

### 4.3 Grenzen

- Een niet-oplosbaar bord uitdelen mag nooit, ook niet als noodoplossing. Er is een veiligheidsgrens `maxPogingen`
  (instelbaar, bv. 5000); wordt die ooit gehaald, dan is de dichtheid te hoog. De bouwer meet (§5.3) en zet het aantal
  bladen van A lager tot dat in de praktijk nooit gebeurt.

## 5. Valsspelen

### 5.1 Wat we tegenhouden, en wat niet

| truc | tegengehouden? | hoe |
|---|---|---|
| de repo laten lezen door AI om de bladen te vinden | **ja** | er staat geen bord in de repo; elk bord is nieuw en volgt uit een seed van de server |
| een tijd verzinnen (`tijd: 1,2 s` insturen) | **ja** | de server speelt alle tikken opnieuw af op zijn eigen bord en gelooft geen enkel getal |
| zelf een seed kiezen die je vooraf hebt opgelost | **ja** | de seed komt van de server, pas op de eerste tik, en hoort bij één `game_id` |
| sneller zijn dan de klok (traag spelen en de tijden in de inzending samendrukken) | **ja** | de server ziet zelf de eerste tik en de inzending; de opgegeven tijd moet daar binnen enkele seconden mee kloppen, naar boven én naar onder |
| een ronde twee keer insturen, of die van een ander | **ja** | een `game_id` kan maar één keer ingestuurd worden |
| onder iemands naam spelen | **ja** | naam hoort bij het toestel (toestelgeheim, zoals NOPPENLADDER) |
| schrijven of wissen met de publieke sleutel | **ja** | RLS: het publiek mag enkel lezen; enkel de functie schrijft |
| het bord uit het geheugen lezen met de ontwikkelaarstools | **moeilijker, niet onmogelijk** | §5.2 maakt het werk; §5.4 vlagt wie verdacht snel is |
| een bot die het bord leest en tikt | **nee, wel gevlagd** | niet te onderscheiden van een snelle speler; Jo zet zo iemand op robot (§5.4) |

### 5.2 Verstoppen voor de ontwikkelaarstools

Geen enkel trucje is waterdicht: wat de browser moet tonen, kan de browser ook verklappen. Samen maken ze het wel
traag en lastig, zeker tijdens een ronde die op tijd gaat.

**Eerlijk gezegd**: de seed komt over het netwerk binnen en `bord.js` staat publiek in de repo. Wie het netwerktabblad
van de ontwikkelaarstools openzet en een klaargemaakt scriptje draait, rekent het bord in een paar seconden na.
Dat kan enkel een server die elke tik beoordeelt (optie C) tegenhouden, en die is bewust niet gekozen. De trucjes
hieronder houden de nieuwsgierige en de half-handige tegen; tegen de echte knutselaar zijn de vlaggen van §5.4 en
de server-klok (hij moet het nog altijd live en snel doen) de verdediging. Jo kent en aanvaardt dat (2026-11-27).

1. **Geen ingang van buiten.** Alle spellogica zit in een gesloten functie (closure). Er hangt niets aan `window` dat het
   bord kent: geen `window.NV.bord`, geen debugfuncties online. De rest van het spel krijgt enkel een smalle ingang:
   `open(cel)`, `bal(cel)`, `akkoord(cel)`, en die geeft enkel terug wat nu zichtbaar wordt.
   Debughulp (`?debug`) werkt enkel op `localhost`.
2. **Niets in de pagina.** Elke gesloten cel is in de HTML identiek: zelfde klasse, geen `data-`-attribuut, geen
   verschillende tekst of `aria-label`. Wat eronder zit, komt pas in de pagina als de cel opengaat.
3. **Geen leesbare lijst in het geheugen.** De bladen staan als bits, vermengd (XOR) met een willekeurige sleutel per
   ronde; een cel wordt pas ontcijferd als ze opengaat. De getallen worden pas berekend bij het openen.
4. **Seed weg na gebruik.** Na `maakBord` overschrijft het spel de seed in het geheugen. Voor de inzending is enkel de
   `game_id` nodig; de server kent de seed zelf.
5. **Na verlies of winst** wordt het bord pas getoond als de ronde voorbij is; tijdens de ronde is er geen pad
   waarlangs de pagina alle bladen tegelijk kent.
6. **Ontwikkelaarstools open? Een vlag, geen straf.** Een eenvoudige controle (venstermaat tegenover schermmaat, en
   of er een breekpunt de klok ophield: een sprong in `performance.now()` tussen twee frames) zet `devtools: true`
   in de inzending. De server bewaart het en weigert niets: zulke controles slaan ook aan bij een gezoomd of
   gedokt venster. Jo kijkt ernaar als een tijd verdacht is.
7. **Bewust niet gedaan**: code onleesbaar maken (er is geen build, en een clubspel moet onderhoudbaar blijven), een
   `debugger`-val die de pagina doet hangen (vijandig, en hindert Jo zelf), console uitschakelen (heeft geen nut).

### 5.3 Wat de bouwer moet meten

- `maakBord` op een gewone gsm: per niveau het gemiddelde en het slechtste aantal pogingen en de tijd.
  Doel: hoogstens 150 ms op niveau A (een eerste tik die langer wacht, voelt traag). Is het meer: bladen van A omlaag.
- Dezelfde functie in de Edge Function: ruim onder de CPU-limiet van Supabase (2 s per verzoek op het gratis plan).
- De meting en de gekozen getallen komen in de README.

### 5.4 Vlaggen voor Jo

De server weigert nooit een tijd omdat hij te goed is (zoals bij NOPPENLADDER). Hij bewaart wel genoeg om een
verdachte tijd te herkennen:
- **3BV**: het minimum aantal tikken om het bord zonder ballen uit te spelen (vaste maat voor hoe zwaar een bord is);
- **3BV/s**: 3BV gedeeld door de tijd. De beste mijnenvegers ter wereld halen rond 5 tot 7 op kleine borden;
- de **tikritme-spreiding**: wie het bord kent, tikt opvallend gelijkmatig;
- `devtools` (§5.2).

Is 3BV/s hoger dan `verdachtVanaf` (instelbaar; startte op 4, sinds 11/12/2026 op 1,5), dan zet de server `verdacht = true`. Die run
staat gewoon op de lijst. **Alle vlaggen zijn privé** (tabel `veger_flags`, §6.3): enkel Jo ziet ze in de SQL Editor.
In een kleine club mag niemand publiek "verdacht" heten, zeker niet door een gezoomd venster. Jo beslist: `update veger_players set robot = true where name_key = lower('naam');`
Robots staan onderaan, apart, zonder rangnummer (zoals NOPPENLADDER).

## 6. Server

Bouwt op het model van NOPPENLADDER (`noppenladder/supabase/`, ontwerp `2026-11-21-online-erelijst-design.md`),
met één stap extra: de **opslag** (de eerste tik gaat langs de server).

### 6.1 Edge Function `noppenveger` met twee routes

`supabase/functions/noppenveger/`: `core.js` (alle controles, puur, getest in node), `index.ts` (HTTP, CORS,
database), `../_shared/` (byte-voor-byte kopieën van `config.js`, `rng.js`, `bord.js`, `spel.js`; `replay` zit in `spel.js`;
`node tools/sync-function.js` en een test die bewaakt dat ze gelijk zijn).
CORS enkel `https://ttcwielsbeke.github.io` en `localhost`. `verify_jwt = false`, zoals de andere twee.

**`POST …/noppenveger/opslag`** `{ niveau, eersteCel, version }` — gestuurd op de eerste tik
→ maakt een seed, bewaart `veger_games(game_id, seed, niveau, eerste_cel, first_tap_at)`, antwoordt `{ game_id, seed }`.
Tempo: hoogstens 120 per minuut per `ip_hash` (R12: op de clubwifi of achter CGNAT delen veel gsm's één IP, en een te
strenge grens zou wie snel herbegint hinderen).

**`POST …/noppenveger/submit`** `{ game_id, name, secret, version, acties, tijdMs, devtools }`
- `acties` = lijst `[ms sinds het bord opengaat, soort, cel]`, soort ∈ `open`, `bal`, `weg`, `akkoord`.
  De eerste cel staat niet in `acties`: die kent de server al.

### 6.2 Controles bij submit, in volgorde

1. **Vorm**: lengtes, types, hoogstens 3000 acties, `ms` niet dalend, cellen binnen het bord. Fout → 400.
2. **Versie** gelijk aan `GAME_VERSION`. Fout → 426 "Herlaad de pagina om je tijd te bewaren."
3. **Ronde**: `game_id` bestaat, is nog niet ingestuurd, en `first_tap_at` is hoogstens 60 minuten geleden. Fout → 400 "Deze ronde telt niet meer."
4. **Herberekening**: `replay(seed, niveau, eerste_cel, acties)` (bord opengezet met de eerste cel, dan de acties)
   moet eindigen in **gewonnen**, zonder actie na de winst. Levert: tijd (= ms van de laatste actie, of 0 als de
   eerste tik al alles opende), 3BV, of de 3-sterren bal verdiend is. Fout → 400 "Deze ronde klopt niet."
5. **Klok, naar boven én naar onder**: `verstreken = nu − first_tap_at`. De klok van de gsm start pas als het
   antwoord op de opslag binnen is en stopt bij de laatste tik, dus de echte tijd ligt altijd iets onder `verstreken`
   (twee keer de netwerkvertraging). Eis: `verstreken − klokSpeling ≤ tijd ≤ verstreken` met `klokSpeling` instelbaar
   (start op 4 s). Wie traag speelt en zijn tijden samendrukt, valt hier door. Fout → 400 "Deze ronde klopt niet."
   (Een eerlijke speler met heel traag netwerk op het einde kan hier ook uitvallen; dan blijft zijn tijd lokaal.)
6. **Menselijk tempo**: geen twee acties minder dan 30 ms na elkaar. Fout → 400.
7. **Naam ↔ geheim** zoals NOPPENLADDER (claim bij eerste gebruik; anders 409 "Deze naam is al in gebruik op een ander toestel.").
8. **Bewaren**: `veger_runs`, `veger_games.used_at` invullen (in dezelfde transactie, zodat een dubbele inzending
   tegelijk niet doorglipt). Vlaggen volgens §5.4.

Antwoord: `{ ok, tijdMs, sterren, personalBest, todayBest, newBest, robot }` of `{ ok: false, code, message }`
(Nederlandse melding, mag zo op het scherm). De **herberekende** tijd is de waarheid; wijkt ze af van `tijdMs`, dan
een `console.warn` (determinismefout).

### 6.3 Database (`supabase/veger.sql`, mag meermaals draaien)

Voorvoegsel `veger_`; niets van andere spellen wordt aangeraakt.

- `veger_players(id, name, name_key uniek, robot, created_at)` — publiek leesbaar (naam, robot)
- `veger_secrets(player_id, secret_hash)` — door niemand leesbaar
- `veger_games(game_id uuid, seed, niveau, eerste_cel, first_tap_at, used_at, gecontroleerd_at, ip_hash)` — door niemand leesbaar (wie de seed
  kan lezen, kent het bord). Rijen ouder dan 2 dagen ruimt de functie zelf op bij een opslag (af en toe, bv. 1 op 100).
  `gecontroleerd_at` (R7): het ogenblik van de eerste geslaagde controle; een tweede poging (andere naam na "naam
  bezet") wordt met dat ogenblik gecontroleerd, niet met het nieuwe "nu". `ip_hash`: SHA-256 van het IP, enkel voor het tempo.
- `veger_runs(id, player_id, game_id uniek, niveau, dag, tijd_ms, bv3, sterren, game_version, created_at)` — publiek
  leesbaar, met checks (`niveau` ∈ NG E D C B A, `tijd_ms` 0..3 600 000, `dag` als `JJJJ-MM-DD` in Europe/Brussels)
- `veger_flags(run_id, verdacht, devtools, bv3_per_s, ritme_spreiding, verstreken_ms)` — **door niemand leesbaar**
  behalve Jo in de SQL Editor (§5.4)
- views `veger_daily_best` (per dag, niveau, speler de snelste tijd) en `veger_alltime_best` (per niveau, speler),
  gelijke tijd: de vroegste; met `robot`; `security_invoker`
- RLS aan op alles; `anon` krijgt enkel `select` op `veger_players`, `veger_runs` en de twee views.

## 7. Zonder verbinding

- Het gesloten bord verschijnt meteen na SPELEN. De eerste tik vraagt de opslag aan de server en wacht daar
  hoogstens 2 s op ("opslag…").
- Geen antwoord binnen 2 s: de ronde wordt een **oefenronde** met een lokale seed. Speelbaar, op de lijst van het toestel, nooit
  naar de server. Op het scherm: "geen verbinding: oefenronde".
- Een gewonnen ronde die niet ingestuurd raakt (netwerk weg op het einde): lokaal bewaard, "niet ingestuurd".
  Geen nieuwe poging later (de 60 minuten lopen toch af).
- `?lokaal` = altijd oefenrondes, geen netwerk (zoals NOPPENLADDER).

## 8. Bestanden en afspraken

| | |
|---|---|
| map, repo, url | `noppenveger/`, `github.com/ttcwielsbeke/noppenveger`, `https://ttcwielsbeke.github.io/noppenveger/` |
| starten | `python tools/nieuw-spel.py noppenveger --titel "NOPPENVEGER" --bestaande-map --kop "Materiaalcommissie verstopt noppenbladen in de sporthal. Bestuur ontkent elke betrokkenheid."` (deze map met het ontwerp bestaat al) |
| poort | de volgende vrije (8134) |
| logica, puur, getest | `rng.js`, `bord.js` (maken + oplossen + 3BV), `replay.js`, `config.js` — `node --test` |
| rest | `app.js` (schermen, invoer), `render.js` (raster, effecten op canvas), `audio.js`, `board.js` (erelijst, zoals NOPPENLADDER) |
| localStorage | `ttcw_board_noppenveger`, `ttcw_sound_noppenveger`, `ttcw_secret_noppenveger`, `ttcw_klassement_noppenveger`, gedeeld `ttcw_name` |
| config | `config.js`: niveaus (§3.1), `maxPogingen`, `verdachtVanaf`, `provider: 'local'` tot de functie draait |
| hub | `noppenveger` in `.gitignore` en `.claude/launch.json` (doet `nieuw-spel.py`), in de stijlgids: poort en de uitzondering op de dagzaal |

## 9. Live zetten — enkel na Jo's akkoord

1. `supabase/veger.sql` plakken in Supabase → SQL Editor → Run.
2. `supabase functions deploy noppenveger --project-ref aqaikstibteqcdgxtuiw --no-verify-jwt`.
3. Controle zonder testscore: een verzonnen inzending geeft 400, lezen geeft een lege lijst.
4. `provider: 'supabase'`, `node --test`, commit, push. Repo op GitHub aanmaken en Pages aanzetten doet Jo.
5. `og.jpg` uit het echte spel (`tools/og.html`, `python ../kit/tools/ogsave.py`).

## 10. Aan de bouwer gelaten

Exacte tinten voor de getallen 4–8, het tekenen van tafel, net, bal en noppenspeler, de geluiden, de quips en de
tickerkopjes, de animatie bij het openen, de indeling van de erelijst (zes niveaus × vandaag / aller tijden), en
de precieze devtools-controle — binnen de regels van `kit/STIJLGIDS.md`.
