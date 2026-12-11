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
         Blijft 'local' tot de SQL gedraaid en de functie gedeployed is.
         Na het omzetten: node tools/sync-function.js (dit bestand heeft een kopie in de functie). */
      provider: 'supabase',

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

      maxPogingen: 5000,      // hoogstens zoveel keer bladen leggen en oplossen; daarna een fout, nooit een bord met gokken
      verdachtVanaf: 1.5,     // 3BV per seconde: wie sneller veegt, krijgt een privé vlag "verdacht" (§5.4), geen weigering.
                              // Was 4; eerlijke clubrondes zaten op 0,1–0,8, een ronde met zichtbare ballen op 2,0 (11/12/2026).
      klokSpelingMs: 4000,    // zoveel mag de tijd van de ronde onder de tijd liggen die de server zelf zag (netwerk)
      maxRondeMs: 3600000,    // een ronde die meer dan een uur na de eerste tik binnenkomt, telt niet
      minTikMs: 30,           // twee acties dichter bij elkaar dan dit: niet menselijk, de server weigert
      maxActies: 3000,        // hoogste aantal acties in één ronde
      opslagWachtMs: 2000,    // zo lang wachten we op de opslag (met preflight en koude start) voor het een oefenronde wordt
      langDrukMs: 450         // vanaf hier is een tik een lange druk (bal leggen)
    }
  };

  root.NV_CONFIG = NV_CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = NV_CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
