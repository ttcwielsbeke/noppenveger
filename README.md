# NOPPENVEGER — TTC Wielsbeke-Spotit

> *"Materiaalcommissie verstopt noppenbladen in de sporthal. Bestuur ontkent elke betrokkenheid."*
> — Wielsbeke nieuwsflits

Het zesde clubspel: een mijnenveger in tafeltennisthema. Veeg de sporthal vrij zonder op een noppenblad te tikken.
De mijnen zijn pips-out bladen, de vlaggen zijn pingpongballen. Voorgesteld door een clublid.

**Status: speelbaar, nog niet online.** Het spel draait op `provider: 'local'`: elke erelijst blijft op het toestel
tot Jo het online zet (zie "Live zetten").

## Spelen

Het bord is een tafel van bovenaf. Een gesloten cel is tafelblad, een open cel is kale tafel. Onder elk open vakje
staat een getal: hoeveel van de acht buren een noppenblad zijn. Open alle veilige cellen en je hebt gewonnen.

Zes niveaus, genoemd naar het Belgische klassement (kolommen × rijen, en het aantal bladen):

| niveau | bord | bladen |
|---|---|---|
| **NG** | 8 × 8 | 8 |
| **E** | 9 × 10 | 12 |
| **D** | 9 × 12 | 18 |
| **C** | 10 × 14 | 26 |
| **B** | 11 × 15 | 33 |
| **A** | 12 × 16 | 43 |

Alle niveaus staan van bij de start open; je kiest zelf. Het hele bord past op het scherm, ook op 360 × 640 px.

- **TIK en BAL**: onderaan staan twee knoppen, de actieve licht op. In TIK-modus open je een cel; in BAL-modus leg
  je er een bal op (of haal je hem weer weg). Een cel met een bal kan je niet openen, dus een tik erop doet niets.
- **Lang drukken** (in beide modi) en **rechtsklik** op de computer leggen of halen een bal ook weg. Na een lange
  druk volgt geen extra tik.
- **De opslag**: je eerste tik is altijd veilig en altijd een 0, dus er gaat meteen een stuk open. De klok start
  als dat stuk opengaat.
- **Ballen**: je hebt er precies zoveel als er bladen zijn. Is de ballenkar leeg, dan kan je geen bal meer leggen.
- **Akkoord**: tik je op een open getal dat al evenveel ballen rond zich heeft, dan gaan al zijn andere buren open.
  Ligt een van die ballen fout, dan raak je een blad. Zonder akkoord haal je geen snelle tijden.
- **Een blad geraakt**: de noppenspeler springt in beeld met "PIPS OUT!", alle bladen komen bloot en elke bal die
  fout lag krijgt "bal in het net". Een verloren ronde gaat nooit naar de server.
- **Gewonnen**: je tijd verschijnt. Elk bord is zonder gokken op te lossen: wie verliest, verliest door een denkfout,
  nooit door pech.
- **3-sterren bal**: een oranje bal naast je tijd als je nooit een bal fout legde en er nooit een weghaalde.
- **Klassement**: speel je een niveau voor het eerst uit en het is hoger dan wat je had, dan "stijg je naar C!". Het
  titelscherm toont "jouw klassement": het hoogste niveau dat je op dit toestel ooit uitspeelde.
- **✕** linksboven in de HUD: terug naar het menu, op elk ogenblik van de ronde. Die ronde wordt niet ingestuurd.
- Een ronde die langer dan 60 minuten duurt, blijft speelbaar maar telt niet meer voor de erelijst.
- Geluid kan uit met het knopje rechtsboven. Met `prefers-reduced-motion` schudt er niets.

## De meting: hoe snel is een bord klaar?

Elk bord wordt pas gemaakt bij de eerste tik, en alleen als een oplosser het zonder gokken kan uitspelen. Lukt dat
niet, dan komen er nieuwe bladen en probeert hij opnieuw. Dat moet snel genoeg blijven, ook op een oude gsm.
`node tools/meet.js` maakt per niveau 300 borden (node 22, pc):

| niveau | bord | pogingen gem | pogingen max | ms gem | ms max |
|---|---|---|---|---|---|
| NG | 8×8/8 | 1,2 | 5 | 0,05 | 0,36 |
| E | 9×10/12 | 1,3 | 4 | 0,03 | 0,30 |
| D | 9×12/18 | 2,1 | 11 | 0,09 | 1,24 |
| C | 10×14/26 | 3,4 | 30 | 0,09 | 0,49 |
| B | 11×15/33 | 6,2 | 50 | 0,18 | 1,33 |
| A | 12×16/43 | 28,2 | 131 | 0,84 | 3,71 |

- Niveau A: gemiddeld 0,8 ms, slechtste van 300 borden 3,7 ms. Het doel was hoogstens 50 ms op de pc (een gsm is
  ongeveer 3× trager: 150 ms). Er is dus ruim marge.
- Het allereerste bord na het opstarten is trager: de JIT van de engine moet nog wakker worden. Eén koud bord op
  niveau A kost een paar ms tot ±8 ms. De meting warmt daarom eerst op.
- Een grotere steekproef (3000 borden) gaf op A hoogstens 7,0 ms en 232 pogingen, ver onder `maxPogingen` (5000).
- Daarom zijn de bladenaantallen van het ontwerp (§3.1) niet verlaagd.

## Valsspelen, in het kort

Jo wil een eerlijke erelijst. Het bord en de tijd komen daarom van de server (ontwerp §5.1). Eerlijk over wat wel en
niet tegengehouden wordt:

| truc | tegengehouden? | hoe |
|---|---|---|
| de repo laten lezen door AI om de bladen te vinden | **ja** | er staat geen bord in de repo; elk bord is nieuw en volgt uit een seed van de server |
| een tijd verzinnen (`tijd: 1,2 s` insturen) | **ja** | de server speelt alle tikken opnieuw af op zijn eigen bord en gelooft geen enkel getal |
| zelf een seed kiezen die je vooraf hebt opgelost | **ja** | de seed komt van de server, pas op de eerste tik, en hoort bij één `game_id` |
| sneller zijn dan de klok (traag spelen en de tijden in de inzending samendrukken) | **ja** | de server ziet zelf de eerste tik en de inzending; de opgegeven tijd moet daar binnen enkele seconden mee kloppen, naar boven én naar onder |
| een ronde twee keer insturen, of die van een ander | **ja** | een `game_id` kan maar één keer ingestuurd worden |
| onder iemands naam spelen | **ja** | naam hoort bij het toestel (toestelgeheim, zoals NOPPENLADDER) |
| schrijven of wissen met de publieke sleutel | **ja** | RLS: het publiek mag enkel lezen; enkel de functie schrijft |
| het bord uit het geheugen lezen met de ontwikkelaarstools | **moeilijker, niet onmogelijk** | het spel verstopt wat het kan, en wie verdacht snel is, krijgt een vlag voor Jo (zie hieronder) |
| een bot die het bord leest en tikt | **nee, wel gevlagd** | niet te onderscheiden van een snelle speler; Jo zet zo iemand op robot |

**Wat een handige programmeur wel kan.** Het bord moet in de browser gemaakt worden, dus het spel kan het nooit volledig verstoppen: een handige programmeur kan het bord toch achterhalen. Daar is geen sluitende verdediging tegen. Wat wel helpt, is de klokcontrole van de server (de opgegeven tijd moet kloppen met wat de server zelf zag) en de vlaggen die enkel Jo ziet (ontwerp §5.2 en §5.4): wie verdacht snel is, wordt bekeken en kan op robot gezet worden. Jo wist dit en heeft het op 2026-11-27 zo aanvaard: de erelijst is eerlijk tegen valsspelen met een verzonnen tijd, niet tegen elke slimme omweg.

Zonder verbinding wordt een ronde een oefenronde met een lokale seed: speelbaar, op de lijst van het toestel, nooit
naar de server. De melding zegt eerlijk waarom: "geen verbinding", "even te druk" (meer dan 120 opslagen per minuut
van één IP, bv. de clubwifi) of "herlaad de pagina voor een nieuwe versie". Met `?lokaal` in de url praat het spel
helemaal niet met de server. Lukt de clublijst niet, dan toont de erelijst de tijden van het toestel, met het briefje
"lijst van dit toestel".

## Live zetten — enkel na Jo's akkoord

1. `supabase/veger.sql` plakken in Supabase → SQL Editor → Run.
2. `supabase functions deploy noppenveger --project-ref aqaikstibteqcdgxtuiw --no-verify-jwt`.
3. Controle zonder testscore: een verzonnen inzending geeft 400, lezen geeft een lege lijst. De publieke sleutel staat
   in `config.js` (hij hoort publiek te zijn; de beveiliging zit in RLS en in de functie):

   ```bash
   # een inzending met een verzonnen game_id → HTTP 400 {"ok":false,"code":"ronde",...}
   curl -i -X POST "https://aqaikstibteqcdgxtuiw.supabase.co/functions/v1/noppenveger/submit" \
     -H "apikey: <PUBLIEKE-SLEUTEL>" -H "Authorization: Bearer <PUBLIEKE-SLEUTEL>" \
     -H "Content-Type: application/json" \
     -d '{"game_id":"00000000-0000-4000-8000-000000000000","name":"Test","secret":"00","version":1,"acties":[],"tijdMs":0}'

   # de erelijst lezen → HTTP 200 []
   curl -s "https://aqaikstibteqcdgxtuiw.supabase.co/rest/v1/veger_alltime_best?select=name,niveau,tijd_ms&limit=5" \
     -H "apikey: <PUBLIEKE-SLEUTEL>" -H "Authorization: Bearer <PUBLIEKE-SLEUTEL>"
   ```

   (`<PUBLIEKE-SLEUTEL>` = `board.key` uit `config.js`.)
4. `provider: 'supabase'` in `config.js`, dan `node tools/sync-function.js` (config.js heeft een kopie in de functie;
   zonder dit faalt `sync.test.js`), dan `node --test`, commit, push. De functie hoeft niet opnieuw gedeployed te
   worden: de server leest `board` niet, enkel `game`. Repo op GitHub aanmaken en Pages aanzetten doet Jo.
5. `og.jpg` uit het echte spel (`tools/og.html`, `python ../kit/tools/ogsave.py`).

(`og.jpg` staat er al; stap 5 is enkel nodig als het uiterlijk van het spel verandert.)

## Tests

```bash
node --test                    # alle tests, zonder installatie
node tools/sync-function.js    # kopieert de spellogica naar supabase/functions/_shared/; daarna moet git status schoon zijn
node tools/meet.js             # de meting van maakBord (zie boven)
```

Na elke wijziging aan de spellogica (`config.js`, `rng.js`, `bord.js`, `spel.js`): `node tools/sync-function.js`
(de test `sync.test.js` herinnert je eraan), `version` in `config.js` verhogen en de functie opnieuw deployen.
Verhoog je `version`, verhoog dan ook het getal in `?v=1` achter elk script en stylesheet in `index.html`
(zelfde getal als `version`), anders haalt een gsm de oude bestanden uit zijn cache. `config.test.js` bewaakt dat.
De spellogica heeft geen DOM en geen klok en gebruikt enkel gehele bewerkingen: dezelfde code draait in de browser,
in node en in de Edge Function.

## Lokaal draaien en testen

```bash
python -m http.server 8134
```

Dan naar <http://localhost:8134>. Vanuit de hub kan het ook met de launch-config (`noppenveger`, poort 8134).

- `?lokaal`: altijd oefenrondes, geen netwerk.
- `?debug`: toont de bladen op het raster. Werkt **enkel op `localhost` of `127.0.0.1`**, nooit online.

## De link-preview opnieuw maken

Wie de link deelt op Facebook of WhatsApp, krijgt `og.jpg` (1200 × 630) te zien. `tools/og.html` speelt met de echte
spelcode (`bord.js`, `spel.js`) een half gespeeld C-bord met een vaste oefenseed en tekent dat met de maten en kleuren
van het spel, naast de spelnaam, het clublogo en de drie clubstrepen.

```bash
python ../kit/tools/ogsave.py   # luistert op poort 8124 en schrijft enkel og.jpg in deze map
python -m http.server 8134      # in een tweede terminal
```

Open dan <http://localhost:8134/tools/og.html>: na een paar seconden staat er `KLAAR` en is `og.jpg` vervangen.
Daarna committen en pushen; Facebook haalt de nieuwe versie op via <https://developers.facebook.com/tools/debug/>
→ **Scrape Again**.

## Technisch

Vanilla HTML, CSS en JavaScript: geen build, geen dependencies, geen frameworks. Alle geluid is gesynthetiseerd met
Web Audio. Enige externe bron: het lettertype Press Start 2P van Google Fonts.

`kit/` is een **kopie** van de clubhuisstijl: niet hier aanpassen, maar in de hub, en daarna overzetten met:

```bash
python ../kit/tools/sync-kit.py noppenveger
```

Ontwerp en bouwplan: [`docs/superpowers/specs/2026-11-27-noppenveger-design.md`](docs/superpowers/specs/2026-11-27-noppenveger-design.md)
en [`docs/superpowers/plans/2026-11-27-noppenveger-spel.md`](docs/superpowers/plans/2026-11-27-noppenveger-spel.md).

Hosten: repo `ttcwielsbeke/noppenveger`, GitHub Pages vanaf `main` / `(root)`, op
<https://ttcwielsbeke.github.io/noppenveger/>. Elke push naar `main` is meteen een release.
