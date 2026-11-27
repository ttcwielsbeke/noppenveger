/* ============================================================
   NOPPENVEGER — seedbare random generator
   Zelfde seed → altijd dezelfde reeks, in de browser en op de
   server. Enkel gehele bewerkingen. Geen Math.random.
   randomSeedHex is de enige niet-deterministische functie: enkel
   voor oefenrondes en de server, nooit bij het maken van een bord.
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  // cyrb53: hasht een tekst naar een getal van 53 bits
  function hash(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  }

  // mulberry32: geeft een functie die telkens een getal in [0,1) teruggeeft
  function makeRng(seed) {
    let a = hash(String(seed)) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // geheel getal in 0..n-1
  function rngInt(rng, n) {
    return Math.floor(rng() * n);
  }

  // willekeurige seed als hex-tekst (2 tekens per byte); niet deterministisch
  function randomSeedHex(bytes) {
    const n = bytes === undefined ? 16 : bytes;
    const buf = new Uint8Array(n);
    globalThis.crypto.getRandomValues(buf);
    let out = '';
    for (let i = 0; i < n; i++) out += (buf[i] < 16 ? '0' : '') + buf[i].toString(16);
    return out;
  }

  NV.hash = hash;
  NV.makeRng = makeRng;
  NV.rngInt = rngInt;
  NV.randomSeedHex = randomSeedHex;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { hash, makeRng, rngInt, randomSeedHex };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
