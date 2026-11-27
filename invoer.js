/* ============================================================
   NOPPENVEGER — de invoer
   Zet aanwijzergebeurtenissen op het raster om in spelgebaren:
   kort drukken = tik, lang drukken of rechtsklik = bal leggen/weghalen.
   drukLogica is puur (eigen tijd, geen DOM) en geeft gebeurtenissen
   als waarde terug; maakInvoer is de dunne DOM-laag erboven.
   De cel is een index in data-i: die verklapt niets (ontwerp §5.2).
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  function drukLogica(opties) {
    const langMs = opties.langMs;
    let cel = null;   // cel die nu ingedrukt is (null = niets actief)
    let t0 = 0;       // tijdstip van het indrukken
    let langGeweest = false; // gaf dit gebaar al een lang? (wist bij de volgende neer)

    function neer(c, t) { cel = c; t0 = t; langGeweest = false; }

    // het lang-gebaar vuurt zodra de tijd om is, terwijl je nog vasthoudt
    function tik(t) {
      if (cel === null || t - t0 < langMs) return null;
      const uit = { soort: 'lang', cel };
      langGeweest = true;
      cel = null; // daarna geeft loslaten niets meer
      return uit;
    }

    function op(c, t) {
      if (cel === null) return null;
      const was = cel;
      cel = null;
      if (c !== was) return null; // naar een andere cel geschoven: geannuleerd
      // te late timer: wie lang genoeg hield, krijgt toch een bal, nooit een tik
      const soort = t - t0 >= langMs ? 'lang' : 'tik';
      if (soort === 'lang') langGeweest = true;
      return { soort, cel: was };
    }

    function weg() { cel = null; }

    // één gebaar, één lang: een contextmenu na een lang (of tijdens een druk,
    // zoals ctrl-klik op een Mac) wordt geen tweede gebeurtenis
    function rechts(c) {
      if (langGeweest) return null;
      cel = null; // een lopende druk is hiermee opgegaan: geen tik of lang meer
      langGeweest = true;
      return { soort: 'lang', cel: c };
    }

    return { neer, op, weg, tik, rechts };
  }

  /* De DOM-laag. opties: { langMs, opTik(cel), opLang(cel) }. */
  function maakInvoer(raster, opties) {
    const logica = drukLogica({ langMs: opties.langMs });
    let actief = null; // pointerId van de primaire druk
    let gedrukt = null; // cel waar de druk begon
    let timer = 0;

    // cel onder de vinger/muis (bij aanraking blijft e.target de eerste cel)
    function celOnder(e) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const c = el && el.closest('[data-i]');
      return c && raster.contains(c) ? Number(c.dataset.i) : null;
    }
    function celVan(e) {
      const el = e.target && e.target.closest ? e.target.closest('[data-i]') : null;
      return el && raster.contains(el) ? Number(el.dataset.i) : null;
    }
    function geef(ev) {
      if (!ev) return;
      if (ev.soort === 'tik') opties.opTik(ev.cel); else opties.opLang(ev.cel);
    }
    function stop() { clearTimeout(timer); actief = null; }
    function wacht() {
      timer = setTimeout(() => {
        const ev = logica.tik(performance.now());
        if (ev) { actief = null; geef(ev); } else if (actief !== null) wacht();
      }, 50);
    }

    raster.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) return;
      if (e.button > 0) { logica.neer(null, 0); return; } // rechtermuisknop: contextmenu doet het werk; nieuw gebaar

      const c = celVan(e);
      if (c === null) return;
      actief = e.pointerId;
      gedrukt = c;
      logica.neer(c, performance.now());
      wacht();
    });
    raster.addEventListener('pointermove', (e) => {
      if (e.pointerId !== actief) return;
      if (celOnder(e) !== gedrukt) { logica.weg(); stop(); } // naar een andere cel: annuleren
    });
    raster.addEventListener('pointerup', (e) => {
      if (e.pointerId !== actief) return;
      const c = celOnder(e);
      const ev = c === null ? (logica.weg(), null) : logica.op(c, performance.now());
      stop();
      geef(ev);
    });
    raster.addEventListener('pointercancel', () => { logica.weg(); stop(); });
    raster.addEventListener('pointerleave', () => { logica.weg(); stop(); });
    raster.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (e.pointerType === 'touch' || e.pointerType === 'pen') return; // daar beheert de timer het lang drukken
      const c = celVan(e);
      if (c === null) return;
      const ev = logica.rechts(c);
      stop(); // geen timer of loslaten meer na een rechtsklik
      geef(ev);
    });
  }

  NV.drukLogica = drukLogica;
  NV.maakInvoer = maakInvoer;
  if (typeof module !== 'undefined' && module.exports) module.exports = { drukLogica };
})(typeof globalThis !== 'undefined' ? globalThis : this);
