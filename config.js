/* ============================================================
   NOPPENVEGER — instellingen
   Het enige bestand dat je moet aanraken om de erelijst van
   dit-toestel-alleen naar heel-de-club om te schakelen, of om
   aan de moeilijkheid te draaien.
   ============================================================ */
(function (root) {
  const NV_CONFIG = {

    board: {
      /* 'local'    = ieder zijn eigen lijst, op zijn eigen toestel.
         'supabase' = één gedeelde ranglijst voor heel de club.
         Blijft 'local' tot de SQL gedraaid en de functie gedeployed is. */
      provider: 'local',

      url: 'https://aqaikstibteqcdgxtuiw.supabase.co',        // zelfde clubproject als de andere spellen
      key: 'sb_publishable_yt1HRtTr-Z8WCiZv3_uCkQ_on2j5ZJ4',  // publieke sleutel: hoort publiek te zijn

      limit: 25,     // hoeveel spelers in de erelijst
      robotLimit: 5  // hoeveel robots er hoogstens onder de mensen staan
    },

    game: {
      version: 1,    // spelversie: verhogen bij elke wijziging aan spellogica

      /* niveaus van makkelijk naar moeilijk; bladen = aantal ballen (mijnen) */
      volgorde: ['NG', 'E', 'D', 'C', 'B', 'A'],
      niveaus: {
        NG: { cols: 8,  rows: 8,  bladen: 8 },
        E:  { cols: 9,  rows: 10, bladen: 12 },
        D:  { cols: 9,  rows: 12, bladen: 18 },
        C:  { cols: 10, rows: 14, bladen: 26 },
        B:  { cols: 11, rows: 15, bladen: 33 },
        A:  { cols: 12, rows: 16, bladen: 43 }
      },

      maxPogingen: 5000,      // hoeveel keer het bord opnieuw wordt gegenereerd voor we opgeven
      verdachtVanaf: 4,       // aantal verdachte signalen vanaf wanneer een ronde een vlag krijgt
      klokSpelingMs: 4000,    // toegelaten verschil tussen client- en serverklok
      maxRondeMs: 3600000,    // een ronde langer dan een uur telt niet
      minTikMs: 30,           // sneller tikken dan dit kan niet menselijk zijn
      maxActies: 3000,        // hoogste aantal acties in één ronde
      opslagWachtMs: 2000,    // hoe lang we op de opslag wachten voor het een oefenronde wordt
      langDrukMs: 450         // vanaf hier is een tik een lange druk (bal leggen)
    }
  };

  root.NV_CONFIG = NV_CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = NV_CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
