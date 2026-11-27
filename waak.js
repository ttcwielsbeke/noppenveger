/* ============================================================
   NOPPENVEGER — de waakhond
   Zet een privé vlag als de ontwikkelaarstools open lijken te staan:
   (1) een sprong in de tijd tussen twee zichtbare frames (een
   breekpunt hield de klok op), of (2) een groot verschil tussen
   buiten- en binnenmaat van het venster (ingedokt paneel).
   Dit is enkel een vlag, geen straf: ze slaat ook aan bij een
   gezoomd of gedokt venster (ontwerp §5.2 punt 6, §5.4).
   Puur: geen DOM, de tijd en de maten komen van buitenaf.
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  function maakWaker(opties) {
    const sprongMs = opties.sprongMs;
    const maatVerschil = opties.maatVerschil;
    let vorige = null; // tijd van het vorige zichtbare frame
    let vlag = false;

    // nu = tijd van dit frame; zichtbaar = is het tabblad in beeld
    function frame(nu, zichtbaar) {
      if (!zichtbaar) { vorige = null; return; } // verborgen: referentie wissen
      if (vorige !== null && nu - vorige > sprongMs) vlag = true;
      vorige = nu;
    }

    function venster(outerW, innerW, outerH, innerH) {
      if (outerW - innerW > maatVerschil || outerH - innerH > maatVerschil) vlag = true;
    }

    // blijft waar tot het einde van de ronde
    function verdacht() { return vlag; }

    return { frame, venster, verdacht };
  }

  NV.maakWaker = maakWaker;
  if (typeof module !== 'undefined' && module.exports) module.exports = { maakWaker };
})(typeof globalThis !== 'undefined' ? globalThis : this);
