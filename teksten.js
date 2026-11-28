/* ============================================================
   NOPPENVEGER — de teksten
   De nieuwsflits onderaan (ticker), de quips na afloop en de
   korte meldingen tijdens een ronde. Toon: de Wielsbeke
   nieuwsflits (stijlgids §2): droog, plagend, nooit gemeen.
   Verzonnen figuren enkel: nooit echte leden bij naam.
   Puur: geen DOM.
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  /* de ticker: 8–12 kopjes (ontwerp §3.3). Het eerste is de krantenkop van het spel. */
  const ticker = [
    'Materiaalcommissie verstopt noppenbladen in de sporthal. Bestuur ontkent elke betrokkenheid.',
    'Bestuur belooft onderzoek naar de noppenbladen, zodra het eigen bat terecht is',
    'Noppenspeler meldt drie bladen kwijt en verdenkt de jeugd van tafel 4',
    'Jeugdspeler vindt noppenblad onder de ballenkar en wil er meteen mee spelen',
    'Kantine sluit vroeger: de barman moet mee de sporthal vegen',
    'Materiaalcommissie telt de ballen na: er liggen er meer in het net dan in de kar',
    'Trainer raadt aan om eerst te tellen en dan pas te tikken. Niemand luistert.',
    'Noppenspeler ontkent alles, maar zijn rubber ruikt naar de sporthal',
    'Spotit biedt aan om de bladen terug te vinden. Met een app. Die nog niet bestaat.',
    'Bestuur overweegt metaaldetector voor de sporthal. Kantine vreest voor de frietpot.',
    'Bal in het net gevonden na drie weken. Hij maakt het goed, zegt de materiaalcommissie.'
  ];

  /* na een uitgespeeld bord: kort, cursief, plagend */
  const quipWinst = [
    'Sporthal proper. De materiaalcommissie is stil van verbazing.',
    'Geen enkel blad geraakt. De noppenspeler zoekt een nieuwe schuilplaats.',
    'Veeg, veeg, klaar. De kantine trakteert. Bijna.',
    'Zo snel heeft niemand ooit de sporthal geveegd. Ook de poetsploeg niet.',
    'Het bestuur noemt het "een overwinning voor heel de club".'
  ];

  /* na een geraakt blad: plagend, nooit gemeen */
  const quipVerlies = [
    'Pips out! De noppenspeler had je al van ver zien komen.',
    'Geraakt. Volgende keer eerst tellen, zegt de trainer.',
    'Dat blad lag daar al sinds 1987. Nu weet jij het ook.',
    'De materiaalcommissie noteert het: één noppenblad, één verraste veger.',
    'Een gok? Hier hoeft nooit gegokt te worden. Tel nog eens na.',
    'Rustig. Ook de beste veger tikt eens op een blad.'
  ];

  /* waarom een ronde een oefenronde werd: eerlijk, niet altijd "geen verbinding" */
  const OEFEN_WAAROM = {
    lokaal: 'oefenronde',                                            // provider 'local' of ?lokaal
    rate: 'even te druk: oefenronde',                                // 429: te veel opslagen van dit IP
    version: 'herlaad de pagina voor een nieuwe versie: oefenronde'  // 426: deze pagina is een oude versie
  };

  /* korte meldingen tijdens de ronde (vast in het bouwplan) */
  const meldingen = {
    leeg: 'ballenkar leeg!',
    net: 'bal in het net',
    oefen: 'geen verbinding: oefenronde',
    opslag: 'opslag…',
    stijg: (niveau) => 'je stijgt naar ' + niveau + '!',
    /* reden: 'lokaal', een foutcode van de server, of niets (geen antwoord op tijd) */
    oefenMelding: (reden) => {
      if (reden == null || reden === 'net') return meldingen.oefen;
      return Object.prototype.hasOwnProperty.call(OEFEN_WAAROM, reden) ? OEFEN_WAAROM[reden] : 'serverfout: oefenronde';
    }
  };

  NV.TEKSTEN = { ticker, quipWinst, quipVerlies, meldingen };
  if (typeof module !== 'undefined' && module.exports) module.exports = NV.TEKSTEN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
