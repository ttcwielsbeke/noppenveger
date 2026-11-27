/* ============================================================
   NOPPENVEGER — de kluis
   Bewaart het bord vermengd in het geheugen: de bladen staan als
   bits in een Uint32Array, per woord vermengd (XOR) met een
   willekeurige sleutel die voor elke kluis opnieuw wordt getrokken.
   Een cel wordt pas ontcijferd als ze gevraagd wordt (isBlad).
   Eerlijk gezegd: dit houdt een nieuwsgierige blik in de
   ontwikkelaarstools tegen (heap-snapshot, console, scope-
   inspector), niet een vastberaden valsspeler met een breekpunt
   (ontwerp §5.2). Enkel voor de browser; niet op de server.
   Celnummers: blad van cel i = bit (i & 31) van woord (i >>> 5).
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  // enkel bij het testen: sleutel van een kluis terugvinden (als kopie)
  const sleutels = root.NV_TEST === true ? new WeakMap() : null;

  /* maak is de uitvoer van NV.maakBord. Daarna is maak.bladen gewist
     (nullen) en op null gezet. */
  function kluis(maak) {
    const { cols, rows, aantal } = maak;
    const n = cols * rows;
    const woorden = (n + 31) >>> 5;
    const sleutel = new Uint32Array(woorden);
    root.crypto.getRandomValues(sleutel);
    const bits = new Uint32Array(woorden);
    const bladen = maak.bladen;
    for (let i = 0; i < n; i++) {
      if (bladen[i] === 1) bits[i >>> 5] |= (1 << (i & 31));
    }
    for (let w = 0; w < woorden; w++) bits[w] = (bits[w] ^ sleutel[w]) >>> 0;
    bladen.fill(0);
    maak.bladen = null;

    function isBlad(i) {
      return (((bits[i >>> 5] ^ sleutel[i >>> 5]) >>> (i & 31)) & 1) === 1;
    }

    const uit = Object.freeze({ cols, rows, aantal, isBlad });
    if (sleutels) sleutels.set(uit, sleutel);
    return uit;
  }

  if (sleutels) kluis._sleutelVoorTest = (k) => Uint32Array.from(sleutels.get(k));

  NV.kluis = kluis;
  if (typeof module !== 'undefined' && module.exports) module.exports = { kluis };
})(typeof globalThis !== 'undefined' ? globalThis : this);
