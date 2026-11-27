/* ============================================================
   NOPPENVEGER — effecten op een canvas boven het raster
   NV.maakFx(canvas) → { noppenspeler(), cascade(cellen), stop() }

   noppenspeler(): de noppenspeler (rood shirt vol rode noppen)
     springt in beeld met "PIPS OUT!" (±1,1 s). Geeft de duur in ms.
   cascade(cellen): een lichtgolf over de cellen die net opengingen.
     cellen = celindexen (zoals in data-i) of de cel-elementen zelf.
   stop(): alles weg, canvas leeg.

   Minder beweging (prefers-reduced-motion): geen sprong, geen
   schudden, geen golf; de noppenspeler staat er gewoon en
   vervaagt, de cellen lichten zacht op en vervagen.
   Het canvas krijgt de maat van zijn element × devicePixelRatio.
   Het beeld beslist niets en kent het bord niet.
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  const DUUR_SPELER = 1100; // ms
  const DUUR_GOLF = 520;    // ms per cel
  const MAX_GOLF = 90;      // hoogstens zoveel cellen tegelijk laten oplichten

  const clamp01 = (x) => (x < 0 ? 0 : (x > 1 ? 1 : x));
  const easeOut = (x) => 1 - (1 - x) * (1 - x);
  // korte overshoot: de sprong schiet iets te hoog en zakt terug
  const easeBack = (x) => { const s = 1.9; x -= 1; return x * x * ((s + 1) * x + s) + 1; };

  function kleuren() {
    const T = root.TTCW || {};
    const C = T.c || {}, W = T.world || {}, N = T.nopper || {};
    return {
      ink: C.ink || '#02132b',
      red: C.red || '#c8242a',
      redShadow: C.redShadow || '#5d0e11',
      gold: C.gold || '#ffd23f',
      white: C.white || '#f4f4f4',
      skin: W.skin || '#f0c39a',
      shirt: N.shirt || '#c8242a',
      trim: N.trim || '#8d1519',
      shorts: N.shorts || '#1c2430',
      pips: N.pips || ['#f0716a', '#d94a44', '#8b1a1f'],
      font: T.font || '"Press Start 2P", "Courier New", monospace'
    };
  }

  function minderBeweging() {
    const ui = root.TTCW && root.TTCW.ui;
    if (ui && ui.REDUCED) return true;
    try {
      return typeof root.matchMedia === 'function' && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { return false; }
  }

  /* ---------- tekenhulpjes ---------- */
  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function dot(g, x, y, r, col) {
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  function limb(g, x0, y0, x1, y1, w, col, ink) {
    g.lineCap = 'round';
    g.strokeStyle = ink; g.lineWidth = w + 3;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = col; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.lineCap = 'butt';
  }
  // noppen: een verspringend raster van stipjes binnen het huidige clip-pad
  function noppen(g, x0, y0, w, h, step, r, col) {
    g.fillStyle = col;
    g.beginPath();
    let j = 0;
    for (let y = y0; y <= y0 + h; y += step * 0.87, j++) {
      for (let x = x0 + (j % 2 ? step / 2 : 0); x <= x0 + w; x += step) {
        g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2);
      }
    }
    g.fill();
  }

  /* De noppenspeler in eigen coördinaten: (0, 0) = tussen zijn voeten,
     y omhoog negatief, hoogte ±200. Hij juicht: bat omhoog, vrije arm omhoog. */
  function tekenSpeler(g, K, zwaai) {
    // benen en broek
    limb(g, -12, -62, -16, -4, 11, K.skin, K.ink);
    limb(g, 12, -62, 16, -4, 11, K.skin, K.ink);
    g.fillStyle = K.white; g.strokeStyle = K.ink; g.lineWidth = 2;
    rrect(g, -27, -6, 20, 8, 3); g.fill(); g.stroke();     // schoenen
    rrect(g, 7, -6, 20, 8, 3); g.fill(); g.stroke();
    rrect(g, -24, -78, 48, 28, 5);
    g.fillStyle = K.shorts; g.fill(); g.stroke();

    // vrije arm omhoog (juichen)
    limb(g, 22, -138, 46, -176 - 6 * zwaai, 9, K.skin, K.ink);

    // romp: rood shirt vol rode noppen (het PIPS OUT!-tenue)
    rrect(g, -27, -150, 54, 80, 8);
    g.fillStyle = K.shirt; g.fill();
    g.strokeStyle = K.ink; g.lineWidth = 2; g.stroke();
    g.save();
    rrect(g, -25, -146, 50, 74, 6); g.clip();
    noppen(g, -23, -142, 48, 70, 9, 2.4, K.pips[0]);
    g.restore();
    g.fillStyle = K.trim; g.fillRect(-11, -150, 22, 5);     // boord

    // hoofd
    g.fillStyle = K.skin; g.fillRect(-5, -160, 10, 12);     // hals
    dot(g, 0, -172, 19, K.ink);
    dot(g, 0, -172, 17, K.skin);
    g.fillStyle = K.ink;
    g.beginPath(); g.arc(0, -175, 17, Math.PI, 0); g.fill(); // haar
    g.fillStyle = K.trim; g.fillRect(-17, -180, 34, 4);     // zweetband
    g.fillStyle = K.ink;
    g.fillRect(-8, -172, 4, 4); g.fillRect(4, -172, 4, 4);  // ogen
    g.beginPath(); g.arc(0, -164, 6, 0, Math.PI); g.fill(); // brede lach

    // batarm omhoog, met het bat: rood rubber vol noppen (pips out)
    const hx = -46, hy = -172 - 6 * zwaai;
    limb(g, -22, -138, hx, hy, 9, K.skin, K.ink);
    limb(g, hx, hy, hx - 4, hy - 14, 5, '#8a5a2b', K.ink);   // steel
    const bx = hx - 8, by = hy - 34;
    g.beginPath(); g.ellipse(bx, by, 19, 21, -0.2, 0, Math.PI * 2);
    g.fillStyle = K.ink; g.fill();
    g.beginPath(); g.ellipse(bx, by, 17, 19, -0.2, 0, Math.PI * 2);
    g.fillStyle = K.red; g.fill();
    g.save(); g.clip();
    noppen(g, bx - 17, by - 19, 34, 38, 5.5, 1.5, K.pips[0]);
    g.restore();
  }

  function maakFx(canvas) {
    const g = canvas.getContext ? canvas.getContext('2d') : null;
    let w = 0, h = 0, dpr = 1;
    let effecten = [];  // { soort, start, ... }
    let raf = 0;

    // lettertype vooraf laden (stijlgids §4): het is er tegen het eerste blad
    try {
      if (root.document && root.document.fonts && root.document.fonts.load) {
        root.document.fonts.load('20px "Press Start 2P"').catch(() => {});
      }
    } catch (e) { /* laat maar */ }

    function maat() {
      const r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      const cw = (r && r.width) || canvas.clientWidth || canvas.width;
      const ch = (r && r.height) || canvas.clientHeight || canvas.height;
      const d = Math.min(2, root.devicePixelRatio || 1);
      if (cw !== w || ch !== h || d !== dpr) {
        w = cw; h = ch; dpr = d;
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
      }
    }

    const nu = () => (root.performance && root.performance.now ? root.performance.now() : 0);

    function start() {
      if (raf || !g) return;
      const req = root.requestAnimationFrame;
      if (!req) return;
      raf = req(stap);
    }

    function wis() {
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
    }

    function stap() {
      raf = 0;
      const t = nu();
      wis();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      effecten = effecten.filter((e) => t - e.start < e.duur);
      // eerst de golf, dan de noppenspeler erboven
      for (const e of effecten) if (e.soort === 'golf') tekenGolf(e, t);
      for (const e of effecten) if (e.soort === 'speler') tekenSpelerFx(e, t);
      if (effecten.length) raf = root.requestAnimationFrame(stap);
      else wis();
    }

    /* ---------- de lichtgolf ---------- */
    function rechthoek(c, bron) {
      let elC = c;
      if (typeof c === 'number') {
        const zoek = canvas.parentElement || root.document;
        elC = zoek && zoek.querySelector ? zoek.querySelector('[data-i="' + c + '"]') : null;
      }
      if (!elC || !elC.getBoundingClientRect) return null;
      const r = elC.getBoundingClientRect();
      return { x: r.left - bron.left, y: r.top - bron.top, w: r.width, h: r.height };
    }

    function cascade(cellen) {
      if (!g || !cellen || !cellen.length) return;
      maat();
      const bron = canvas.getBoundingClientRect();
      // bij een grote cascade: een gelijkmatige greep, nooit meer dan MAX_GOLF
      const stapje = Math.max(1, Math.ceil(cellen.length / MAX_GOLF));
      const vakken = [];
      for (let i = 0; i < cellen.length; i += stapje) {
        const r = rechthoek(cellen[i], bron);
        if (r) vakken.push(r);
      }
      if (!vakken.length) return;
      // de golf vertrekt uit de eerste cel en loopt naar buiten
      const o = vakken[0];
      const ox = o.x + o.w / 2, oy = o.y + o.h / 2;
      let ver = 1;
      for (const v of vakken) {
        v.d = Math.hypot(v.x + v.w / 2 - ox, v.y + v.h / 2 - oy);
        if (v.d > ver) ver = v.d;
      }
      const rustig = minderBeweging();
      const spreiding = rustig ? 0 : Math.min(380, 60 + vakken.length * 4); // ms tussen eerste en laatste cel
      for (const v of vakken) v.vertraging = (v.d / ver) * spreiding;
      effecten.push({ soort: 'golf', start: nu(), duur: spreiding + DUUR_GOLF, vakken, rustig });
      start();
    }

    function tekenGolf(e, t) {
      const K = kleuren();
      for (const v of e.vakken) {
        const f = (t - e.start - v.vertraging) / DUUR_GOLF;
        if (f < 0 || f > 1) continue;
        const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
        if (e.rustig) {
          // enkel zacht oplichten en vervagen, zonder beweging
          g.fillStyle = 'rgba(255,255,255,' + (0.28 * (1 - f)).toFixed(3) + ')';
          g.fillRect(v.x, v.y, v.w, v.h);
          continue;
        }
        const a = 1 - f;
        g.fillStyle = 'rgba(158,212,255,' + (0.35 * a * a).toFixed(3) + ')';
        g.fillRect(v.x, v.y, v.w, v.h);
        // een glinstering: klein ruitje dat opkomt en vervaagt
        const s = v.w * (0.12 + 0.22 * Math.sin(Math.PI * f));
        g.fillStyle = K.white;
        g.globalAlpha = 0.9 * a;
        g.beginPath();
        g.moveTo(cx, cy - s); g.lineTo(cx + s * 0.35, cy); g.lineTo(cx, cy + s); g.lineTo(cx - s * 0.35, cy);
        g.closePath(); g.fill();
        g.beginPath();
        g.moveTo(cx - s, cy); g.lineTo(cx, cy - s * 0.35); g.lineTo(cx + s, cy); g.lineTo(cx, cy + s * 0.35);
        g.closePath(); g.fill();
        g.globalAlpha = 1;
      }
    }

    /* ---------- de noppenspeler ---------- */
    function noppenspeler() {
      if (!g) return 0;
      maat();
      effecten = effecten.filter((e) => e.soort !== 'speler');
      effecten.push({ soort: 'speler', start: nu(), duur: DUUR_SPELER, rustig: minderBeweging() });
      start();
      return DUUR_SPELER;
    }

    function tekenSpelerFx(e, t) {
      const K = kleuren();
      const ms = t - e.start;
      // zichtbaarheid: snel erin, de laatste 280 ms vervagen
      const uit = clamp01((e.duur - ms) / 280);
      const inn = e.rustig ? clamp01(ms / 160) : 1;
      const alpha = Math.min(uit, inn);

      // schaal: de figuur (±200 hoog) neemt ±55 % van de hoogte, nooit breder dan het canvas
      const s = Math.min(h * 0.55 / 200, w * 0.8 / 140);
      const basisY = h * 0.98;
      let dy = 0, schud = 0, zwaai = 0;
      if (!e.rustig) {
        const sprong = clamp01(ms / 300);
        dy = (1 - easeBack(sprong)) * (h * 0.6);               // van onder het canvas omhoog
        zwaai = Math.sin(ms / 70);                             // armen juichen
        if (ms > 300 && ms < 520) schud = Math.sin(ms / 18) * 3 * (1 - (ms - 300) / 220); // kort schudden bij de landing
      }

      g.save();
      g.globalAlpha = alpha;
      // donkere waas over het bord zodat hij eruit springt
      g.fillStyle = 'rgba(2,19,43,' + (0.45 * alpha).toFixed(3) + ')';
      g.fillRect(0, 0, w, h);

      g.translate(w / 2 + schud, basisY + dy);
      g.scale(s, s);
      tekenSpeler(g, K, zwaai);
      g.restore();

      // "PIPS OUT!": rood met harde schaduw, zoals het logo
      const fs = Math.max(14, Math.min(w * 0.85 / 9, 40)); // 9 tekens, elk ±1 em breed
      const tekstIn = e.rustig ? 1 : easeOut(clamp01((ms - 120) / 220));
      const groei = e.rustig ? 1 : 0.6 + 0.4 * tekstIn;
      g.save();
      g.globalAlpha = alpha * (e.rustig ? 1 : tekstIn);
      g.translate(w / 2, h * 0.2);
      g.scale(groei, groei);
      g.rotate(e.rustig ? 0 : -0.06);
      g.font = Math.round(fs) + 'px ' + K.font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = Math.max(4, fs / 5);
      g.strokeStyle = K.ink;
      g.strokeText('PIPS OUT!', 3, 3);
      g.fillStyle = K.redShadow;
      g.fillText('PIPS OUT!', 3, 3);
      g.strokeText('PIPS OUT!', 0, 0);
      g.fillStyle = K.red;
      g.fillText('PIPS OUT!', 0, 0);
      g.lineWidth = 1.5;
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.strokeText('PIPS OUT!', -1, -1);
      g.restore();
    }

    function stop() {
      if (raf && root.cancelAnimationFrame) root.cancelAnimationFrame(raf);
      raf = 0;
      effecten = [];
      wis();
    }

    // bij een nieuwe maat van het venster: canvas opnieuw schalen
    if (typeof root.addEventListener === 'function') root.addEventListener('resize', () => { if (g) maat(); });

    return { noppenspeler, cascade, stop };
  }

  NV.maakFx = maakFx;
  if (typeof module !== 'undefined' && module.exports) module.exports = { maakFx };
})(typeof globalThis !== 'undefined' ? globalThis : this);
