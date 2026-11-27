// Tests voor het raster, met een kleine nagemaakte DOM (geen browser nodig)
const test = require('node:test');
const assert = require('node:assert');

/* ---------- een minimale DOM: net genoeg voor maakRaster ---------- */
function maakStijl() {
  const props = new Map();
  return {
    setProperty(k, v) { props.set(k, String(v)); },
    getPropertyValue(k) { return props.has(k) ? props.get(k) : ''; },
    removeProperty(k) { const v = this.getPropertyValue(k); props.delete(k); return v; },
    get lengte() { return props.size; }
  };
}

class NepElement {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.parentElement = null;
    this.attrs = new Map();
    this._klasse = '';
    this._tekst = '';
    this.style = maakStijl();
    const el = this;
    this.classList = {
      add(k) { const l = el._klasse ? el._klasse.split(' ') : []; if (!l.includes(k)) l.push(k); el._klasse = l.join(' '); }
    };
  }
  get className() { return this._klasse; }
  set className(v) { this._klasse = String(v); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  appendChild(c) {
    const kids = c.isFragment ? c.children.splice(0) : [c];
    for (const k of kids) { k.parentElement = this; this.children.push(k); }
    return c;
  }
  set textContent(v) { this.children = []; this._tekst = String(v); }
  get textContent() { return this._tekst + this.children.map((c) => c.textContent).join(''); }
  // zoals outerHTML: tag, attributen (klasse, data-*, style, …) en inhoud
  get html() {
    const a = [];
    if (this._klasse) a.push('class="' + this._klasse + '"');
    for (const [k, v] of this.attrs) a.push(k + '="' + v + '"');
    if (this.style.lengte) a.push('style="…"');
    return '<' + this.tag + (a.length ? ' ' + a.join(' ') : '') + '>' +
      this._tekst + this.children.map((c) => c.html).join('') + '</' + this.tag + '>';
  }
}

globalThis.document = {
  createElement: (t) => new NepElement(t),
  createDocumentFragment: () => { const f = new NepElement('#frag'); f.isFragment = true; return f; }
};
globalThis.getComputedStyle = () => ({}); // geen padding, geen border

require('../render.js');
const NV = globalThis.NV;

// een ouder (het bordvak) met een vaste maat, en het raster erin
function opstelling(breedte, hoogte) {
  const ouder = new NepElement('div');
  ouder.clientWidth = breedte; ouder.clientHeight = hoogte;
  const el = new NepElement('div');
  ouder.appendChild(el);
  return { ouder, el };
}

test('celmaat = kleinste van breedte/cols en hoogte/rows', () => {
  const { el } = opstelling(340, 514);
  const r = NV.maakRaster(el, 12, 16);
  assert.strictEqual(r.celMaat(), 28);
  assert.strictEqual(el.style.getPropertyValue('--cel'), '28px');
});

test('celmaat klopt ook na een ander niveau op hetzelfde element', () => {
  const { ouder, el } = opstelling(336, 336);
  NV.maakRaster(el, 8, 8); // NG: 336 / 8 = 42
  assert.strictEqual(el.style.getPropertyValue('--cel'), '42px');
  ouder.clientWidth = 340; ouder.clientHeight = 514;
  const r = NV.maakRaster(el, 12, 16); // A: exact 28, gelijk aan de standaardmaat
  assert.strictEqual(r.celMaat(), 28);
  assert.strictEqual(el.style.getPropertyValue('--cel'), '28px');
});

test('elke gesloten cel is identiek op data-i na, ook na reset', () => {
  const { el } = opstelling(340, 514);
  const r = NV.maakRaster(el, 12, 16);
  const cellen = el.children;
  assert.strictEqual(cellen.length, 192);
  const zoalsDicht = (c, i) => c.html === '<div class="cel" data-i="' + i + '"></div>';
  assert.ok(cellen.every(zoalsDicht));
  r.toon(0, 'open', 3); r.toon(1, 'bal'); r.toon(2, 'geraakt'); r.toon(3, 'fouteBal'); r.toon(4, 'blad');
  assert.strictEqual(cellen[0].html, '<div class="cel open n3" data-i="0"><b>3</b></div>');
  r.toon(0, 'dicht'); r.toon(2, 'dicht');
  assert.ok(zoalsDicht(cellen[0], 0) && zoalsDicht(cellen[2], 2));
  r.reset();
  assert.ok(cellen.every(zoalsDicht));
});
