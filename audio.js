/* ============================================================
   NOPPENVEGER — geluid
   Alles gesynthetiseerd met Web Audio: geen geluidsbestanden.
   NV.maakGeluid(sound) → { tik(), open(n), bal(), blad(), winst(), leeg() }
     sound = de api van TTCW.ui.muteButton (sound.on = aan/uit).
   De AudioContext komt pas bij het eerste geluid (browsers laten
   geen geluid toe vóór een tik van de speler). Zonder Web Audio
   doet alles gewoon niets.
   ============================================================ */
(function (root) {
  const NV = root.NV = root.NV || {};

  function maakGeluid(sound) {
    let ac = null, uit = null, ruis = null;
    const VOLUME = 0.8;
    // vaste ruis (geen Math.random nodig): eenvoudige generator
    let zaad = 12345;
    const rand = () => { zaad = (zaad * 16807) % 2147483647; return zaad / 2147483647; };

    const aan = () => (sound == null ? true : !!sound.on);

    function klaar() {
      if (!ac) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return false;
        try { ac = new AC(); } catch (e) { return false; }
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4;
        comp.attack.value = 0.003; comp.release.value = 0.2;
        uit = ac.createGain();
        uit.gain.value = VOLUME;
        uit.connect(comp);
        comp.connect(ac.destination);
        ruis = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = ruis.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
      }
      if (ac.state === 'suspended' && ac.resume) {
        try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* laat maar */ }
      }
      return true;
    }

    /* ---------- bouwstenen ---------- */
    function omhul(g, t, a, top, d) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(top, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    }
    function toon(t, type, f0, f1, a, d, vol) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
      omhul(g, t, a, vol, d);
      o.connect(g); g.connect(uit);
      o.start(t); o.stop(t + a + d + 0.05);
      return o;
    }
    function sis(t, soort, f0, f1, q, a, d, vol, doel) {
      const src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = ruis; src.loop = true;
      fl.type = soort; fl.Q.value = q;
      fl.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + a + d);
      omhul(g, t, a, vol, d);
      src.connect(fl); fl.connect(g); g.connect(doel || uit);
      src.start(t, rand() * 0.8); src.stop(t + a + d + 0.05);
    }
    // het balletje op de tafel: korte holle 'pok'
    function pok(t, f, vol) {
      sis(t, 'bandpass', f * 1.6, 0, 9, 0.001, 0.025, vol * 0.9);
      toon(t, 'sine', f, f * 0.94, 0.001, 0.05, vol * 0.55);
    }

    function speel(fn) {
      if (!aan() || !klaar()) return false;
      try { fn(ac.currentTime + 0.005); } catch (e) { return false; }
      return true;
    }

    return {
      // een cel aantikken: droog klikje
      tik() {
        return speel((t) => {
          sis(t, 'highpass', 3200, 0, 0.8, 0.001, 0.018, 0.22);
          toon(t, 'square', 1900, 1500, 0.001, 0.012, 0.035);
        });
      },
      // een stuk gaat open: een rits, langer en voller naarmate er meer cellen opengaan
      open(n) {
        const k = Math.max(1, Math.min(60, n | 0));
        return speel((t) => {
          if (k <= 1) { sis(t, 'bandpass', 2400, 2800, 3, 0.002, 0.04, 0.18); return; }
          const d = 0.06 + 0.26 * (k / 60);
          const vol = 0.16 + 0.12 * (k / 60);
          // rits: ruis die omhoog schuift, met korte tandjes (amplitudemodulatie)
          const tand = ac.createGain();
          tand.gain.value = 0.55;
          const lfo = ac.createOscillator(), diepte = ac.createGain();
          lfo.type = 'square'; lfo.frequency.setValueAtTime(55, t);
          lfo.frequency.linearRampToValueAtTime(95, t + d);
          diepte.gain.value = 0.45;
          lfo.connect(diepte); diepte.connect(tand.gain);
          tand.connect(uit);
          sis(t, 'bandpass', 900, 3600, 2.2, 0.01, d, vol, tand);
          lfo.start(t); lfo.stop(t + d + 0.08);
          // en een heel zacht 'tsjing' op het einde bij een grote cascade
          if (k >= 12) toon(t + d * 0.8, 'triangle', 1760, 1760, 0.004, 0.12, 0.04);
        });
      },
      // een bal leggen of weghalen: pok op de tafel, met een klein nastuitje
      bal() {
        return speel((t) => {
          pok(t, 1250, 0.5);
          pok(t + 0.085, 1300, 0.2);
          pok(t + 0.13, 1340, 0.08);
        });
      },
      // een blad geraakt: rubber (doffe klets) en een "boing"
      blad() {
        return speel((t) => {
          sis(t, 'lowpass', 700, 250, 1, 0.002, 0.12, 0.45);
          toon(t, 'sine', 170, 80, 0.003, 0.16, 0.35);
          // boing: toon die zakt, met een snelle vibrato
          const o = ac.createOscillator(), g = ac.createGain();
          const vib = ac.createOscillator(), vibG = ac.createGain();
          const t0 = t + 0.07;
          o.type = 'triangle';
          o.frequency.setValueAtTime(330, t0);
          o.frequency.exponentialRampToValueAtTime(140, t0 + 0.55);
          vib.frequency.setValueAtTime(14, t0);
          vibG.gain.setValueAtTime(40, t0);
          vibG.gain.linearRampToValueAtTime(6, t0 + 0.55);
          vib.connect(vibG); vibG.connect(o.frequency);
          omhul(g, t0, 0.01, 0.22, 0.55);
          o.connect(g); g.connect(uit);
          o.start(t0); vib.start(t0); o.stop(t0 + 0.62); vib.stop(t0 + 0.62);
        });
      },
      // bord uitgespeeld: korte fanfare
      winst() {
        return speel((t) => {
          const noten = [523, 659, 784, 1047, 784, 1047];
          const op = [0, 0.1, 0.2, 0.3, 0.45, 0.55];
          noten.forEach((f, i) => toon(t + op[i], 'square', f, f, 0.01, i === 5 ? 0.45 : 0.09, 0.06));
          // het slotakkoord iets voller
          [523, 659].forEach((f) => toon(t + 0.55, 'triangle', f, f, 0.01, 0.45, 0.07));
        });
      },
      // ballenkar leeg: twee korte lage piepjes, "gaat niet"
      leeg() {
        return speel((t) => {
          toon(t, 'square', 247, 220, 0.004, 0.08, 0.06);
          toon(t + 0.11, 'square', 220, 196, 0.004, 0.1, 0.06);
        });
      }
    };
  }

  NV.maakGeluid = maakGeluid;
  if (typeof module !== 'undefined' && module.exports) module.exports = { maakGeluid };
})(typeof globalThis !== 'undefined' ? globalThis : this);
