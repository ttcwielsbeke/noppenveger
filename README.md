# NOPPENVEGER — TTC Wielsbeke-Spotit

> *"Materiaalcommissie verstopt noppenbladen in de sporthal. Bestuur ontkent elke betrokkenheid."*
> — Wielsbeke nieuwsflits

Veeg de sporthal vrij zonder op een noppenblad te tikken.

**Status: in opbouw.** Het spel is nog niet speelbaar en staat nog niet online.

## Ontwerp en bouwplan

- Ontwerp: [`docs/superpowers/specs/2026-11-27-noppenveger-design.md`](docs/superpowers/specs/2026-11-27-noppenveger-design.md)
- Bouwplan: [`docs/superpowers/plans/2026-11-27-noppenveger-spel.md`](docs/superpowers/plans/2026-11-27-noppenveger-spel.md)

## Technisch

Geen build, geen dependencies, geen server. Alle geluid is gesynthetiseerd.
`kit/` is een **kopie** van de clubhuisstijl: niet hier aanpassen, maar in de hub, en daarna overzetten met:

```bash
python ../kit/tools/sync-kit.py noppenveger
```

## Lokaal draaien

```bash
python -m http.server 8134
```

Dan naar <http://localhost:8134>. Tests (zodra ze er zijn): `node --test`.
