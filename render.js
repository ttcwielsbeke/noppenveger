/* ============================================================
   NOPPENVEGER — het raster
   Het speelveld is een raster van HTML-cellen (CSS grid), een
   tafel van bovenaf. Het beeld beslist niets: het toont enkel
   wat app.js zegt dat zichtbaar is.

   NV.maakRaster(el, cols, rows) → { toon(cel, staat, getal?), reset(), celMaat() }
     staat: 'dicht' | 'bal' | 'open' | 'blad' | 'geraakt' | 'fouteBal'

   Verstoppen (ontwerp §5.2 punt 2): elke gesloten cel is in de
   HTML exact <div class="cel" data-i="…"></div>. Geen tekst, geen
   aria-label, geen title, geen ander data-attribuut, geen style.
   Wat eronder zit, komt pas in de pagina als de cel opengaat.

   Celmaat = min(floor(breedte / cols), floor(hoogte / rows)),
   met breedte en hoogte van de ouder van el (de lay-out van
   app.js bepaalt dus de ruimte). Opnieuw bij elke resize.
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  /* getallen in clubkleuren (ontwerp §3.2 punt 4). 1–3 liggen vast;
     4–8 gekozen op leesbaarheid op een open cel (#0b1e44, zie style.css):
     4 lila, 5 oranje, 6 Spotit-turkoois, 7 goud, 8 lichtgrijs. */
  const GETAL_KLEUR = ['', '#0092d6', '#78be20', '#e30613', '#c39bff', '#ff8a1f', '#18b0be', '#ffd23f', '#e8eef6'];

  // klasse per staat; 'dicht' en 'open' worden apart behandeld
  const KLASSE = {
    bal: 'cel bal',
    blad: 'cel blad',
    geraakt: 'cel blad geraakt',
    fouteBal: 'cel fouteBal'
  };

  const STANDAARD_MAAT = 28; // tot er gemeten kan worden (zelfde als --cel in style.css)

  // per raster-element de opruimfunctie van de vorige keer (nieuw niveau = nieuw raster)
  const vorige = typeof WeakMap === 'function' ? new WeakMap() : null;

  function maakRaster(el, cols, rows) {
    if (vorige && vorige.has(el)) vorige.get(el)();

    const n = cols * rows;
    let maat = STANDAARD_MAAT;

    el.textContent = '';
    el.style.removeProperty('--cel'); // geen maat van een vorig niveau laten hangen
    el.classList.add('raster');
    el.style.setProperty('--cols', String(cols));
    el.style.setProperty('--rows', String(rows));
    for (let k = 1; k < GETAL_KLEUR.length; k++) el.style.setProperty('--n' + k, GETAL_KLEUR[k]);

    // alle cellen in één keer; enkel klasse en data-i
    const cellen = new Array(n);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'cel';
      c.setAttribute('data-i', String(i));
      cellen[i] = c;
      frag.appendChild(c);
    }
    el.appendChild(frag);

    const px = (v) => parseFloat(v) || 0;
    const stijl = (x) => (typeof root.getComputedStyle === 'function' ? root.getComputedStyle(x) : null);

    // meet de ruimte van de ouder en zet de celmaat; verborgen (0 × 0) = niets veranderen
    function pas() {
      const ouder = el.parentElement;
      if (!ouder) return maat;
      const co = stijl(ouder), ce = stijl(el);
      // clientWidth/-Height = inhoud + padding van de ouder; daarvan af: die padding,
      // en wat het raster zelf rond de cellen nodig heeft (zijn padding + border)
      const breedte = ouder.clientWidth -
        (co ? px(co.paddingLeft) + px(co.paddingRight) : 0) -
        (ce ? px(ce.paddingLeft) + px(ce.paddingRight) + px(ce.borderLeftWidth) + px(ce.borderRightWidth) : 0);
      const hoogte = ouder.clientHeight -
        (co ? px(co.paddingTop) + px(co.paddingBottom) : 0) -
        (ce ? px(ce.paddingTop) + px(ce.paddingBottom) + px(ce.borderTopWidth) + px(ce.borderBottomWidth) : 0);
      if (breedte <= 0 || hoogte <= 0) return maat;
      const m = Math.max(8, Math.min(Math.floor(breedte / cols), Math.floor(hoogte / rows)));
      maat = m;
      // vergelijken met wat er echt op het element staat, niet met een geheugen ervan
      if (el.style.getPropertyValue('--cel') !== m + 'px') el.style.setProperty('--cel', m + 'px');
      return maat;
    }

    // opnieuw meten bij resize van het venster én van de ouder (lay-out verandert, scherm draait)
    let wacht = 0;
    function opResize() {
      if (wacht) return;
      const raf = root.requestAnimationFrame || ((f) => setTimeout(f, 16));
      wacht = raf(() => { wacht = 0; pas(); }) || 1;
    }
    const luister = typeof root.addEventListener === 'function';
    if (luister) {
      root.addEventListener('resize', opResize);
      root.addEventListener('orientationchange', opResize);
    }
    let ro = null;
    if (typeof root.ResizeObserver === 'function' && el.parentElement) {
      ro = new root.ResizeObserver(opResize);
      ro.observe(el.parentElement);
    }
    pas();

    function opruimen() {
      if (luister) {
        root.removeEventListener('resize', opResize);
        root.removeEventListener('orientationchange', opResize);
      }
      if (ro) ro.disconnect();
    }
    if (vorige) vorige.set(el, opruimen);

    /* één cel tonen. cel = index; getal enkel bij 'open' (0–8) */
    function toon(cel, staat, getal) {
      const c = cellen[cel];
      if (!c) throw new RangeError('geen cel ' + cel);
      c.textContent = '';
      if (staat === 'dicht') { c.className = 'cel'; return; }
      if (staat === 'open') {
        const g = getal | 0;
        if (g > 0 && g <= 8) {
          c.className = 'cel open n' + g;
          const b = document.createElement('b');
          b.textContent = String(g);
          c.appendChild(b);
        } else {
          c.className = 'cel open';
        }
        return;
      }
      const k = KLASSE[staat];
      if (!k) throw new TypeError('onbekende staat: ' + staat);
      c.className = k;
    }

    // alles terug dicht (zelfde bord, nieuwe ronde)
    function reset() {
      for (let i = 0; i < n; i++) {
        cellen[i].className = 'cel';
        cellen[i].textContent = '';
      }
    }

    function celMaat() { return pas(); }

    return { toon, reset, celMaat };
  }

  NV.GETAL_KLEUR = GETAL_KLEUR;
  NV.maakRaster = maakRaster;
  if (typeof module !== 'undefined' && module.exports) module.exports = { GETAL_KLEUR, maakRaster };
})(typeof globalThis !== 'undefined' ? globalThis : this);
