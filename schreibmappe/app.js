/* Schreibmappe – eine Schreibmaschine fürs iPad. Keine Abhängigkeiten, alles lokal. */
(() => {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), paper = $('#paper'), linesEl = $('#lines'), caretEl = $('#caret');
const input = $('#input'), carriage = $('#carriage'), capsule = $('#capsule'), rail = $('#rail');
const placeholder = $('#placeholder'), hint = $('#hint');
const tmark = $('.tbar');

const STORE = 'schreibmappe.v1';

/* ------------------------------------------------------------------ Kataloge */
const CAPSULES = {
  chalk:    { name: 'Chalk',    bg: 'linear-gradient(180deg,#f6f2ea 0%,#ebe5da 55%,#d9d1c3 100%)', hi: .75, lo: .12 },
  graphit:  { name: 'Graphit',  bg: 'linear-gradient(180deg,#4a4642 0%,#35322f 55%,#262321 100%)', hi: .12, lo: .3 },
  salbei:   { name: 'Salbei',   bg: 'linear-gradient(180deg,#c3d1bd 0%,#a9b9a2 55%,#8e9f88 100%)', hi: .55, lo: .15 },
  ziegel:   { name: 'Ziegel',   bg: 'linear-gradient(180deg,#d38a6d 0%,#bb6c4f 55%,#9c5539 100%)', hi: .4, lo: .18 },
  tinte:    { name: 'Tinte',    bg: 'linear-gradient(180deg,#4b5a7c 0%,#36446a 55%,#263252 100%)', hi: .2, lo: .3 },
};
const NIGHT_CAPSULE = { bg: 'linear-gradient(180deg,#3a3632 0%,#2c2926 55%,#211f1c 100%)', hi: .08, lo: .35 };
const RAILS = {
  anthrazit: { name: 'Original-Anthrazit', bg: 'linear-gradient(180deg,#24272a 0%,#3c4146 18%,#79818a 38%,#555c63 60%,#2e3236 85%,#1b1d1f 100%)' },
  chrom:     { name: 'Chrom',     bg: 'linear-gradient(180deg,#5d6267 0%,#9aa1a8 20%,#eef1f3 40%,#b4bac0 62%,#6f757b 86%,#45494d 100%)' },
  messing:   { name: 'Messing',   bg: 'linear-gradient(180deg,#5a4320 0%,#97733a 20%,#e8c983 40%,#b8914d 62%,#7a5a28 86%,#4a3516 100%)' },
  schwarz:   { name: 'Mattschwarz', bg: 'linear-gradient(180deg,#0c0d0e 0%,#1d1f22 25%,#2e3135 45%,#1c1e20 70%,#0a0b0c 100%)' },
};
const PAPERS = {
  naturbeige: { name: 'Naturbeige', bg: '#ebe3d3' },
  elfenbein:  { name: 'Elfenbein',  bg: '#f2ede3' },
  weiss:      { name: 'Weiß',       bg: '#f6f5f1' },
  luftpost:   { name: 'Luftpost-Blau', bg: '#dfe5ea' },
  rose:       { name: 'Rosé',       bg: '#efe0da' },
  salbei:     { name: 'Salbei',     bg: '#dfe4d4' },
};
const INKS = {
  original: { name: 'Original',    color: '#25221f' },
  koenigsblau: { name: 'Königsblau', color: '#243f82' },
  siegelrot:{ name: 'Siegelrot',   color: '#8c2720' },
  tanne:    { name: 'Tannengrün',  color: '#284a36' },
  sepia:    { name: 'Sepia',       color: '#5c3f28' },
};
const RIBBONS = {
  eingearbeitet: { name: 'Eingearbeitet Farbband', jitter: 1,   fade: .24 },
  frisch:        { name: 'Frisches Farbband',      jitter: .45, fade: .07 },
  trocken:       { name: 'Trockenes Farbband',     jitter: 1.2, fade: .5 },
};
const SCALES = { '1': '100%', '1.12': '112%', '1.25': '125%', '1.4': '140%' };
const STAMPS = { keine: 'Keine', luftpost: 'Par Avion', blume: 'Blume', berg: 'Berg', mond: 'Mond' };
const BORDERS = { keiner: 'Kein Rand', luftpost: 'Luftpost-Rand', doppel: 'Doppellinie' };
const MARGINS = { schmal: { name: 'Schmal', l: 5 }, normal: { name: 'Normal', l: 9 }, breit: { name: 'Breit', l: 12 } };
const SPACINGS = { '1': 'Einzeilig', '1.5': 'Anderthalbzeilig', '2': 'Zweizeilig' };
const SOUNDS = { mechanisch: 'Mechanisch', leise: 'Leise', aus: 'Aus' };
const BELLS = { laut: 'laute Glocke', leise: 'leise Glocke', aus: 'ohne Glocke' };
const HAPTICS = { aus: 'keine Haptik', leicht: 'leichte Haptik', mittel: 'mittlere Haptik', stark: 'starke Haptik' };
const DELETES = { sauber: 'Sauber löschen', gesperrt: 'Löschen gesperrt (wie echt)' };
const LAMPS = { warm: { name: 'Warm', c: 'rgba(255,214,150,.6)' }, neutral: { name: 'Neutral', c: 'rgba(255,245,225,.5)' }, kerze: { name: 'Kerze', c: 'rgba(255,180,100,.7)' } };

const DEFAULTS = {
  capsule: 'chalk', rail: 'anthrazit',
  curved: true, margins: 'normal', spacing: '1', del: 'sauber',
  sound: 'mechanisch', volume: .8, bell: 'leise', haptics: 'mittel',
  night: false, longPress: true, light: .8, lamp: 'warm',
  showMachine: true,
  paper: 'naturbeige', ink: 'original', ribbon: 'eingearbeitet', scale: '1.25',
  stamp: 'keine', border: 'keiner',
  counter: true, autohide: false, texture: true,
};

/* ------------------------------------------------------------------ Speicher */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function newDoc() {
  const s = state ? state.settings : DEFAULTS;
  return { id: uid(), created: Date.now(), updated: Date.now(), pages: [''], page: 0,
    paper: s.paper, ink: s.ink, ribbon: s.ribbon, scale: s.scale, stamp: s.stamp, border: s.border, deleted: null };
}
let state = null;
function load() {
  let st = null;
  try { st = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { st = null; }
  if (!st || !Array.isArray(st.docs)) st = { settings: {}, docs: [], current: null };
  st.settings = Object.assign({}, DEFAULTS, st.settings || {});
  // Papierkorb: nach 30 Tagen endgültig weg
  const cutoff = Date.now() - 30 * 864e5;
  st.docs = st.docs.filter(d => !d.deleted || d.deleted > cutoff);
  // Endlospapier: frühere Einzelseiten zu einem durchgehenden Text zusammenführen
  st.docs.forEach(d => { if (!Array.isArray(d.pages) || !d.pages.length) d.pages = ['']; if (d.pages.length > 1) d.pages = [d.pages.join('\n\n')]; d.page = 0; });
  return st;
}
state = load();
if (!state.docs.some(d => !d.deleted)) { const d = newDoc(); state.docs.unshift(d); state.current = d.id; }
if (!state.docs.find(d => d.id === state.current && !d.deleted)) state.current = state.docs.find(d => !d.deleted).id;

let saveTimer = 0;
function save(now) {
  clearTimeout(saveTimer);
  const run = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { toast('Speichern nicht möglich'); } };
  if (now) run(); else saveTimer = setTimeout(run, 300);
}
const S = () => state.settings;
const doc = () => state.docs.find(d => d.id === state.current);

/* ------------------------------------------------------------------ Papiertextur */
function makeTexture(dark) {
  const c = document.createElement('canvas'); c.width = c.height = 520;
  const g = c.getContext('2d');
  let seed = dark ? 7 : 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // feines Korn
  const img = g.createImageData(520, 520);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rnd();
    if (dark) { img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = v * 6; }
    else { const k = v < .5 ? 0 : 255; img.data[i] = k; img.data[i + 1] = k * .95; img.data[i + 2] = k * .85; img.data[i + 3] = Math.abs(v - .5) * 22; }
  }
  g.putImageData(img, 0, 0);
  if (dark) {
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${.2 + rnd() * .3})`; g.beginPath(); g.arc(rnd() * 520, rnd() * 520, .5 + rnd(), 0, 7); g.fill(); }
    return c.toDataURL();
  }
  // Fasern
  for (let i = 0; i < 38; i++) {
    const x = rnd() * 520, y = rnd() * 520, a = rnd() * Math.PI * 2, l = 3 + rnd() * 9;
    g.strokeStyle = `rgba(${110 + rnd() * 60},${80 + rnd() * 40},${50 + rnd() * 30},${.12 + rnd() * .2})`;
    g.lineWidth = .5 + rnd() * .6; g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + .6) * l * .6, y + Math.sin(a + .6) * l * .6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  // Einschlüsse / Sprenkel
  for (let i = 0; i < 150; i++) {
    const r = rnd(); let col;
    if (r < .78) col = `rgba(${40 + rnd() * 40},${30 + rnd() * 30},${20 + rnd() * 20},${.35 + rnd() * .45})`;
    else if (r < .9) col = `rgba(${170 + rnd() * 60},${90 + rnd() * 50},${30 + rnd() * 30},${.4 + rnd() * .4})`;
    else if (r < .96) col = `rgba(${150 + rnd() * 60},${40 + rnd() * 30},${40 + rnd() * 20},${.3 + rnd() * .3})`;
    else col = `rgba(${60 + rnd() * 30},${80 + rnd() * 40},${130 + rnd() * 50},${.3 + rnd() * .3})`;
    g.fillStyle = col; g.beginPath();
    const s = rnd() < .85 ? .45 + rnd() * .7 : 1 + rnd() * 1.1;
    g.ellipse(rnd() * 520, rnd() * 520, s, s * (.5 + rnd() * .6), rnd() * 3, 0, 7); g.fill();
  }
  return c.toDataURL();
}
document.documentElement.style.setProperty('--tex', `url(${makeTexture(false)})`);
document.documentElement.style.setProperty('--tex-dark', `url(${makeTexture(true)})`);

/* ------------------------------------------------------------------ Klang */
function silentWavURL() {
  // 0,5 s Stille als WAV – hält auf älteren iPads die Audio-Sitzung auf "Wiedergabe" (spielt trotz Stummschalter)
  const n = 4000, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
// iPad/iPhone: Ton als "Wiedergabe" einstufen, damit er auch im Stumm-Modus spielt – vor dem Anlegen des Audio-Kontexts
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}

const Sound = {
  ctx: null, out: null, noise: null, keepAlive: null, listeners: [],
  // Nur aus einer echten Nutzeraktion (Fingertipp, Klick, Taste) aufrufen – Safari gibt Ton sonst nicht frei.
  unlock() {
    if (!this.ctx) this.create();
    const c = this.ctx; if (!c) return;
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
    if (c.state !== 'running') {
      // ältere iPads verlangen, dass in der Geste wirklich etwas abgespielt wird
      try { const src = c.createBufferSource(); src.buffer = c.createBuffer(1, 1, 22050); src.connect(c.destination); src.start(0); } catch (e) {}
      c.resume().then(() => this.changed(), () => {});
    }
    if (!navigator.audioSession) {
      // ältere Versionen: stille Audiodatei stellt die Sitzung auf Wiedergabe (spielt trotz Stummschalter)
      try {
        if (!this.keepAlive) { const a = this.keepAlive = new Audio(silentWavURL()); a.loop = true; a.setAttribute('playsinline', ''); a.volume = 0.01; }
        if (this.keepAlive.paused) this.keepAlive.play().catch(() => {});
      } catch (e) {}
    }
  },
  // nur fortsetzen, nie neu anlegen (kann außerhalb einer Geste aufgerufen werden)
  init() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); },
  status() {
    if (!(window.AudioContext || window.webkitAudioContext)) return 'nicht verfügbar in diesem Browser';
    if (!this.ctx) return 'wartet – einmal aufs Papier tippen';
    return this.ctx.state === 'running' ? 'läuft' : 'angehalten – einmal aufs Papier tippen';
  },
  changed() { this.listeners.forEach(f => f()); },
  create() {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    let ctx; try { ctx = new C({ latencyHint: 'interactive' }); } catch (e) { ctx = new C(); }
    this.ctx = ctx;
    ctx.onstatechange = () => this.changed();
    this.out = ctx.createGain(); this.out.connect(ctx.destination);
    // etwas Raum: kurzer Hall über Faltung mit abklingendem Rauschen
    const conv = ctx.createConvolver(), len = ctx.sampleRate * .35, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    conv.buffer = ir; this.wet = ctx.createGain(); this.wet.gain.value = .12; conv.connect(this.wet).connect(ctx.destination);
    this.out.connect(conv);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
  },
  get v() { const s = S(); return s.sound === 'aus' ? 0 : s.volume * (s.sound === 'leise' ? .38 : 1); },
  get soft() { return S().sound === 'leise'; },
  burst(t, dur, freq, q, gain, type = 'bandpass') {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(Math.max(gain, .0001), t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(f).connect(g).connect(this.out); src.start(t, Math.random() * 1.5); src.stop(t + dur + .03);
  },
  thump(t, freq, dur, gain) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * .55, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(gain, .0002), t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + .02);
  },
  ready() { if (!this.ctx || this.v === 0) return false; if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return true; },
  key() {
    if (!this.ready()) return; const t = this.ctx.currentTime + .002, v = this.v, r = Math.random(), sf = this.soft ? .55 : 1;
    this.burst(t, .028, (2400 + r * 1100) * sf, 1.1, .9 * v);           // Typenhebel trifft
    this.burst(t + .003, .05, 780 + r * 200, .9, .55 * v);              // Walze
    this.thump(t, 150 + r * 40, .07, .75 * v);                           // Körper
    this.burst(t + .05 + r * .015, .018, 3600 * sf, 2.5, .22 * v);      // Hebel fällt zurück
    this.burst(t + .012, .012, 5200 * sf, 4, .2 * v);                    // Schaltklinke
  },
  space() {
    if (!this.ready()) return; const t = this.ctx.currentTime + .002, v = this.v;
    this.thump(t, 100, .09, .8 * v); this.burst(t, .05, 1100, .7, .4 * v); this.burst(t + .01, .012, 4800, 4, .18 * v);
  },
  back() {
    if (!this.ready()) return; const t = this.ctx.currentTime + .002, v = this.v;
    this.burst(t, .03, 1700, 1.2, .5 * v); this.thump(t, 120, .05, .45 * v); this.burst(t + .02, .015, 4200, 3, .2 * v);
  },
  knob() {   // Walze rastet eine Zeile weiter (Pfeiltasten)
    if (!this.ready()) return; const t = this.ctx.currentTime + .002, v = this.v;
    this.burst(t, .016, 3100, 3, .32 * v); this.thump(t, 180, .03, .25 * v);
  },
  paste(n) {  // Einfügen: schnelle Folge von Anschlägen
    const k = Math.min(8, n);
    for (let i = 0; i < k; i++) setTimeout(() => this.key(), i * 38);
  },
  blocked() {
    if (!this.ready()) return; const t = this.ctx.currentTime + .002, v = this.v;
    this.thump(t, 70, .12, .7 * v); this.burst(t, .04, 500, .8, .3 * v);
  },
  ret(dist = 1) {
    if (!this.ready()) return; const c = this.ctx, t = c.currentTime + .002, v = this.v;
    // Zeilenschaltung: Ratsche
    for (let k = 0; k < 3; k++) this.burst(t + k * .038, .018, 2900 + k * 200, 3, .42 * v);
    // Wagen gleitet zurück
    const dur = .12 + .22 * Math.min(1, dist), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; f.type = 'bandpass'; f.Q.value = .8;
    f.frequency.setValueAtTime(1400, t + .1); f.frequency.linearRampToValueAtTime(800, t + .1 + dur);
    g.gain.setValueAtTime(.0001, t + .1); g.gain.linearRampToValueAtTime(.32 * v, t + .14); g.gain.linearRampToValueAtTime(.18 * v, t + .1 + dur);
    g.gain.exponentialRampToValueAtTime(.0001, t + .12 + dur);
    src.connect(f).connect(g).connect(this.out); src.start(t + .1, Math.random()); src.stop(t + .15 + dur);
    // Anschlag
    const e = t + .1 + dur;
    this.thump(e, 85, .16, 1 * v); this.burst(e, .06, 650, .8, .6 * v); this.burst(e + .002, .03, 3000, 1.5, .35 * v);
  },
  feed() {
    if (!this.ready()) return; const t = this.ctx.currentTime + .002, v = this.v;
    for (let k = 0; k < 10; k++) this.burst(t + k * .035, .02, 2400 + Math.random() * 600, 3, .3 * v);
    this.thump(t + .38, 90, .14, .7 * v);
  },
  bell() {
    const s = S(); if (!this.ctx || s.bell === 'aus' || s.sound === 'aus') return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const c = this.ctx, t = c.currentTime + .005, bv = s.volume * (s.bell === 'leise' ? .22 : .55);
    [[2093, 1, 1.6], [2093 * 2.76, .32, .7], [2093 * 5.4, .12, .35], [2093 * .5, .1, 1]].forEach(([f, a, d]) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(a * bv, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g).connect(this.out); o.start(t); o.stop(t + d + .05);
    });
  },
};
// Jede Berührung und jeder Tastendruck gibt den Ton frei (Safari verlangt eine Nutzeraktion)
['touchend', 'click', 'keydown', 'mousedown'].forEach(ev => document.addEventListener(ev, () => Sound.unlock(), { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden && Sound.ctx && Sound.ctx.state !== 'running') Sound.ctx.resume().catch(() => {}); });

function haptic(kind = 1) {
  const h = S().haptics; if (h === 'aus' || !navigator.vibrate) return;
  const ms = { leicht: 5, mittel: 10, stark: 18 }[h] * kind; try { navigator.vibrate(Math.round(ms)); } catch (e) {}
}

/* ------------------------------------------------------------------ Geometrie */
let G = {};
// Laufweite der Courier Prime (monospace) → Schriftgröße, bei der ein Zeichen genau eine Typenbreite hat
let ADV = 0;
function courierAdvance() {
  if (ADV) return ADV;
  const c = document.createElement('canvas').getContext('2d'); c.font = '100px "Courier Prime", "Courier New", monospace';
  const a = c.measureText('MMMMMMMMMM').width / 1000;
  if (document.fonts && document.fonts.check && document.fonts.check('16px "Courier Prime"')) ADV = a;
  return a || .6;
}
function computeGeometry() {
  const vv = window.visualViewport;
  const vw = window.innerWidth, ih = window.innerHeight, vh = vv ? vv.height : ih;
  const wide = vw >= 700;
  const W = Math.round(wide ? Math.min(vw * .695, ih * 1.0, 980) : vw * .94);
  const s = W / 695;
  const d = doc(), st = S();
  const scale = parseFloat(d.scale || st.scale);
  const unit = W / 62;                         // Grundteilung des Blatts
  const cw = unit * scale / 1.25;              // Zeichenbreite
  const mL = unit * MARGINS[st.margins].l, mR = unit * Math.max(4, MARGINS[st.margins].l - 1);
  const cols = Math.max(12, Math.floor((W - mL - mR) / cw));
  const fs = cw / .6;
  const lineH = cw * 1.85 * parseFloat(st.spacing);
  const H = W * 1.4142;
  const topM = 286 * s;
  const lines = Math.max(6, Math.floor((H - topM - 64 * s) / lineH) + 1);
  let railY = vh - 113 * s;
  // Hochformat: Schiene höher setzen, damit nicht nur schwarzer Himmel zu sehen ist
  if (ih > vw * 1.15) railY = Math.min(railY, vh * .66);
  if (railY < vh * .45) railY = vh - 60 * s;
  const base = railY - 70 * s;
  const taFs = cw / courierAdvance();
  G = { vw, vh, W, H, s, cw, fs, taFs, lineH, mL, cols, topM, lines, railY, base, left: Math.round((vw - W) / 2), offY: vv ? vv.offsetTop : 0 };
}

/* ------------------------------------------------------------------ Textlayout */
// Der Zeilenumbruch wird vom Browser selbst ermittelt – an einem unsichtbaren Zwilling des Textfelds.
// So stimmen die getippten Zeilen auf dem Papier exakt mit dem echten Textfeld überein (Tippen, Markieren, Pfeiltasten).
const mirror = document.createElement('div'); mirror.id = 'mirror'; document.body.appendChild(mirror);
const paraCache = new Map(); let mirrorKey = '';
function setMirror(key, css) { if (key === mirrorKey) return; mirrorKey = key; paraCache.clear(); verified.clear(); lastVer = null; Object.assign(mirror.style, css); }
// Umbruchstellen ab einem Zeilenanfang messen (der Umbruch hängt nur vom folgenden Text ab)
function measureFrom(p, from) {
  const part = p.slice(from);
  mirror.textContent = part;
  const node = mirror.firstChild, r = document.createRange(), res = [];
  if (!node) return res;
  let prevTop = null;
  for (let i = 0; i < part.length; i++) {
    const code = part.charCodeAt(i); if (code >= 0xDC00 && code <= 0xDFFF) continue;
    r.setStart(node, i); r.setEnd(node, i + 1);
    const rect = r.getClientRects()[0]; if (!rect) continue;
    if (prevTop !== null && rect.top > prevTop + G.lineH * .5) res.push(from + i);
    prevTop = rect.top;
  }
  return res;
}
// Schnelle Nachbildung des Browser-Umbruchs (pre-wrap, break-word): Umbruch nach Leerzeichen-Folgen
// und nach Bindestrichen/Gedankenstrichen, sonst hart nach `cols` Zeichen.
function emulateBreaks(p, cols) {
  const res = []; let s = 0; const n = p.length;
  const canBreakAfter = i => { const c = p[i], d = p[i + 1]; return (c === ' ' && d !== ' ') || ((c === '-' || c === '–' || c === '—' || c === '/') && d !== undefined && d !== ' ' && !/[0-9]/.test(d) && i > s && p[i - 1] !== ' '); };
  while (n - s > cols) {
    // längste Zeile: Inhalt bis s+cols, danach dürfen Leerzeichen "hängen"
    let b = -1;
    for (let i = Math.min(n - 1, s + cols); i >= s; i--) {
      if (p[i] === ' ') { let j = i; while (j < n && p[j] === ' ') j++; if (j >= n) return res; b = j; break; }
      if (i < s + cols && canBreakAfter(i)) { b = i + 1; break; }
    }
    if (b <= s) b = s + cols;
    res.push(b); s = b;
  }
  return res;
}
let verifyQueue = new Set(), verifyTimer = 0;
function scheduleVerify(p) {
  verifyQueue.add(p);
  if (verifyTimer) return;
  // nach dem Zeichnen messen: dann ist das Layout frisch und die Messung kostet kaum etwas
  verifyTimer = requestAnimationFrame(() => setTimeout(() => {
    verifyTimer = 0; let changed = false;
    for (const q of verifyQueue) {
      const em = paraCache.get(q); if (!em) continue;
      // nur ab der Stelle messen, an der sich der Absatz vom zuletzt geprüften unterscheidet
      let from = 0, keep = [];
      if (lastVer) {
        const n = Math.min(q.length, lastVer.p.length); let k = 0;
        while (k < n && q.charCodeAt(k) === lastVer.p.charCodeAt(k)) k++;
        let j = 0; while (j < lastVer.br.length && lastVer.br[j] <= k) j++;
        keep = lastVer.br.slice(0, Math.max(0, j - 2)); from = keep.length ? keep[keep.length - 1] : 0;
      }
      const real = keep.concat(measureFrom(q, from));
      lastVer = { p: q, br: real };
      if (real.length !== em.length || real.some((v, i) => v !== em[i])) { paraCache.set(q, real); changed = true; }
      verified.add(q);
    }
    verifyQueue.clear();
    if (changed) { renderText(); place({ instant: true }); }
  }, 0));
}
const verified = new Set(); let lastVer = null;
function breaksOf(p, cols) {
  if (p.length <= cols) return [];
  let res = paraCache.get(p);
  if (res) return res;
  res = emulateBreaks(p, cols);
  if (paraCache.size > 4000) { paraCache.clear(); verified.clear(); }
  paraCache.set(p, res);
  scheduleVerify(p);
  return res;
}
function wrap(text, cols) {
  const out = []; let ls = 0; const n = text.length;
  while (true) {
    let nl = text.indexOf('\n', ls); if (nl === -1) nl = n;
    const p = text.slice(ls, nl), br = breaksOf(p, cols);
    let s = 0;
    for (const b of br) { out.push({ start: ls + s, end: ls + b }); s = b; }
    out.push({ start: ls + s, end: nl });
    if (nl >= n) break;
    ls = nl + 1;
  }
  return out;
}
function posOf(lines, idx) {
  let lo = 0, hi = lines.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lines[m].start <= idx) lo = m; else hi = m - 1; }
  return { line: lo, col: Math.min(idx - lines[lo].start, G.cols) };
}

/* deterministischer Zufall je Zeichen → gleichmäßig "gealterter" Anschlag */
function hash(i, c) { let h = (i + 1) * 2654435761 ^ (c * 40503); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^ (h >>> 16)) >>> 0; }
const esc = ch => ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '&' ? '&amp;' : ch;

let layout = [], lastLen = 0, freshIdx = -1, prevCaret = { line: 0, col: 0 }, bellRung = -1;

// Schreibstelle = bewegtes Ende der Auswahl
let holdPaper = false, curPy = null, touching = false, selByPointer = false;
function caretIndex() { return input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd; }
const lineCache = new Map();
let renderedGeo = '', paperLen = 0;
const breaksEl = document.createElement('div'); breaksEl.id = 'breaks'; paper.insertBefore(breaksEl, linesEl);

function rowHTML(text, L, rib, fresh, sa, sb) {
  let row = '';
  for (let i = L.start; i < L.end; i++) {
    const ch = text[i], sel = i >= sa && i < sb;
    if (ch === ' ') { row += sel ? '<i class="s"> </i>' : '<i> </i>'; continue; }
    const h = hash(i, ch.charCodeAt(0)), j = rib.jitter;
    const dy = (((h & 255) / 255) - .5) * .9 * j, dx = ((((h >>> 8) & 255) / 255) - .5) * .5 * j;
    const rot = ((((h >>> 16) & 255) / 255) - .5) * 2.2 * j;
    const op = 1 - (((h >>> 24) & 255) / 255) * rib.fade;
    row += `<i${i === fresh ? ' class="f"' : sel ? ' class="s"' : ''} style="--j:translate(${dx.toFixed(2)}px,${dy.toFixed(2)}px) rotate(${rot.toFixed(2)}deg);opacity:${op.toFixed(2)}">${esc(ch)}</i>`;
  }
  return row;
}

function renderText() {
  const d = doc(), text = input.value, rib = RIBBONS[d.ribbon] || RIBBONS.eingearbeitet;
  layout = wrap(text, G.cols);
  const geo = `${G.cw}|${G.lineH}|${G.mL}|${G.topM}|${d.ribbon}|${G.cols}`;
  if (geo !== renderedGeo) { linesEl.textContent = ''; lineCache.clear(); renderedGeo = geo; }
  // Nur die Zeilen rund um die Schreibstelle zeichnen – so bleibt auch ein sehr langer Text flüssig
  const cl = posOf(layout, caretIndex()).line;
  const sa = input.selectionStart, sb = input.selectionEnd;
  const above = Math.ceil(G.vh / G.lineH) + 4, from = Math.max(0, cl - above), to = Math.min(layout.length - 1, cl + Math.ceil((G.vh - G.base) / G.lineH) + 4);
  for (const [li, e] of lineCache) if (li < from || li > to) { e.el.remove(); lineCache.delete(li); }
  for (let li = from; li <= to; li++) {
    const L = layout[li], fresh = freshIdx >= L.start && freshIdx < L.end ? freshIdx : -1;
    const key = `${L.start}|${fresh}|${text.slice(L.start, L.end)}`;
    let e = lineCache.get(li);
    if (e && e.key === key) continue;
    if (!e) {
      e = { el: document.createElement('div') }; e.el.className = 'ln';
      e.el.style.top = `${(G.topM + li * G.lineH - G.fs * .82).toFixed(1)}px`; e.el.style.left = `${G.mL.toFixed(1)}px`;
      linesEl.appendChild(e.el); lineCache.set(li, e);
    }
    e.key = key; e.el.innerHTML = rowHTML(text, L, rib, fresh, -1, -1);
  }
  // Papier wächst seitenweise mit (Endlosrolle), Seitenwechsel als feine Perforation
  const pages = Math.max(1, Math.ceil(layout.length / G.lines));
  if (pages !== paperLen) {
    paperLen = pages;
    paper.style.height = `${Math.max(G.H, G.topM + pages * G.lines * G.lineH + 64 * G.s).toFixed(0)}px`;
    let b = '';
    for (let k = 1; k < pages; k++) b += `<div class="pbreak" style="top:${(G.topM + (k * G.lines - .62) * G.lineH).toFixed(1)}px"><span>A4 · ${k + 1}</span></div>`;
    breaksEl.innerHTML = b;
  }
  input.style.height = `${((layout.length + 2) * G.lineH).toFixed(0)}px`;
  const empty = text.length === 0;
  placeholder.hidden = !empty; hint.hidden = !empty;
  updateCounter(cl);
}

function pageInfo(cl) {
  if (cl === undefined) cl = posOf(layout, caretIndex()).line;
  return { page: Math.floor(cl / G.lines) + 1, pages: Math.max(1, Math.ceil(layout.length / G.lines)) };
}
function updateCounter(cl) {
  const c = $('#counter'), n = input.value.length;
  c.textContent = `${n.toLocaleString('de-DE')} Zeichen`;
  c.classList.toggle('hide', !S().counter);
  const p = pageInfo(cl);
  $('#btn-page').innerHTML = `A4&nbsp;&nbsp;${p.page} / ${p.pages}`;
}

/* ------------------------------------------------------------------ Platzierung */
function place(opts = {}) {
  const caret = posOf(layout, caretIndex());
  const lineChanged = caret.line !== prevCaret.line;
  const colJump = Math.abs(caret.col - prevCaret.col);
  // Papier: aktuelle Zeile steht immer an der Anschlagstelle
  // Beim Markieren mit dem Finger bleibt das Papier stehen, sonst steht die Schreibzeile an der Anschlagstelle
  const hold = (touching || (selByPointer && input.selectionStart !== input.selectionEnd)) && curPy !== null;
  const py = hold ? curPy : G.base - G.topM - caret.line * G.lineH;
  curPy = py;
  paper.style.setProperty('--feed', opts.instant ? '0ms' : lineChanged ? '260ms' : '90ms');
  paper.style.transform = `translate3d(${G.left}px, ${py.toFixed(1)}px, 0)`;
  // Wagen
  const cx = G.left + G.mL + caret.col * G.cw + G.cw / 2;
  let dur = '70ms', ease = 'cubic-bezier(.2,.9,.35,1.25)';
  if (opts.instant) dur = '0ms';
  else if (lineChanged || colJump > 3) { dur = `${Math.round(180 + Math.min(1, colJump / G.cols) * 220)}ms`; ease = 'cubic-bezier(.3,.7,.2,1)'; }
  carriage.style.setProperty('--carry', dur); carriage.style.setProperty('--carry-ease', ease);
  carriage.style.transform = `translate3d(${cx.toFixed(1)}px, ${G.railY.toFixed(1)}px, 0)`;
  // Cursor (rote Linie)
  caretEl.style.left = `${(G.mL + caret.col * G.cw + G.cw * .08).toFixed(1)}px`;
  caretEl.style.top = `${(G.topM + caret.line * G.lineH + G.fs * .2).toFixed(1)}px`;
  caretEl.style.width = `${(G.cw * .84).toFixed(1)}px`;
  // Lichtkegel relativ zum Papier
  const lx = cx - G.left, ly = G.base + 43 * G.s - py;
  paper.style.setProperty('--lx', `${lx.toFixed(0)}px`);
  paper.style.setProperty('--cx', `${(lx + 70 * G.s).toFixed(0)}px`);
  paper.style.setProperty('--ly', `${ly.toFixed(0)}px`);
  // Klingelzone
  const bz = caret.col >= G.cols - 7;
  app.classList.toggle('bellzone', bz);
  if (opts.typed && caret.col === G.cols - 7 && bellRung !== caret.line) { bellRung = caret.line; Sound.bell(); }
  if (caret.col < G.cols - 8 && bellRung === caret.line) bellRung = -1;
  prevCaret = caret;
  return { lineChanged, colJump };
}

function applyGeometry() {
  computeGeometry();
  const st = S(), d = doc();
  app.style.height = `${G.vh}px`;
  app.style.transform = G.offY ? `translateY(${G.offY}px)` : '';
  const sideW = Math.max(0, G.left);
  $('.side-l').style.width = $('.side-r').style.width = `${sideW}px`;
  const well = $('#well'); well.style.left = `${G.left}px`; well.style.width = `${G.W}px`;
  paper.style.width = `${G.W}px`;
  paper.style.setProperty('--paper', (PAPERS[d.paper] || PAPERS.naturbeige).bg);
  paper.style.setProperty('--ink', (INKS[d.ink] || INKS.original).color);
  paper.style.setProperty('--rx', `${(470 * G.s).toFixed(0)}px`);
  paper.style.setProperty('--ry', `${(360 * G.s).toFixed(0)}px`);
  paper.style.setProperty('--shade-a', (.55 + .3 * st.light).toFixed(2));
  paper.style.setProperty('--lamp', (LAMPS[st.lamp] || LAMPS.warm).c);
  paper.style.setProperty('--tex-o', st.texture ? 1 : 0);
  paper.classList.toggle('flat', !st.curved);
  // Wölbung in px, damit sie gleich bleibt, auch wenn die Rolle länger wird
  paper.style.borderRadius = st.curved ? `${(G.W * .14).toFixed(0)}px ${(G.W * .14).toFixed(0)}px 0 0 / ${(G.W * .4).toFixed(0)}px ${(G.W * .4).toFixed(0)}px 0 0` : '6px 6px 0 0';
  linesEl.style.fontSize = `${G.fs.toFixed(2)}px`;
  linesEl.style.setProperty('--cw', `${G.cw.toFixed(3)}px`);
  // echtes Textfeld deckungsgleich über den Typen (durchsichtig)
  const taCss = { fontSize: `${G.taFs.toFixed(3)}px`, lineHeight: `${G.lineH.toFixed(3)}px`, width: `${(G.cols * G.cw + .5).toFixed(2)}px` };
  Object.assign(input.style, taCss, { left: `${G.mL.toFixed(2)}px`, top: `${(G.topM - G.fs * .25 - G.lineH / 2).toFixed(2)}px` });
  setMirror(`${taCss.fontSize}|${taCss.lineHeight}|${taCss.width}`, taCss);
  placeholder.style.cssText = `left:${G.mL}px;top:${G.topM - G.fs * .82}px;font-size:${G.fs}px;letter-spacing:${(G.cw - G.fs * .6).toFixed(2)}px`;
  hint.style.cssText = `right:${(48 * G.s).toFixed(0)}px;top:${G.topM - 132 * G.s}px;font-size:${Math.max(9, 11 * G.s)}px`;
  // Rand & Marke
  const b = $('.paper-border'); b.className = 'paper-border ' + (d.border || 'keiner');
  b.style.setProperty('--bw', `${Math.round(11 * G.s)}px`); b.style.setProperty('--bi', `${Math.round(26 * G.s)}px`);
  renderStamp(d.stamp);
  // Schiene, Klammern, Wagen
  rail.style.top = `${G.railY - 13 * G.s}px`; rail.style.height = `${26 * G.s}px`;
  rail.style.setProperty('--rail-day', RAILS[st.rail].bg);
  $('.clamp-l').style.cssText = `left:${G.left + 10 * G.s - 10 * G.s}px;width:${20 * G.s}px;height:${34 * G.s}px;top:${-4 * G.s}px`;
  $('.clamp-r').style.cssText = `left:${G.left + G.W - 25 * G.s}px;width:${20 * G.s}px;height:${34 * G.s}px;top:${-4 * G.s}px`;
  carriage.style.setProperty('--s', G.s);
  carriage.style.setProperty('--capw', `${130 * G.s}px`); carriage.style.setProperty('--caph', `${55 * G.s}px`);
  const cap = st.night ? NIGHT_CAPSULE : CAPSULES[st.capsule];
  capsule.style.setProperty('--cap-bg', cap.bg); capsule.style.setProperty('--cap-hi', cap.hi); capsule.style.setProperty('--cap-lo', cap.lo);
  app.classList.toggle('night', !!st.night);
  app.classList.toggle('no-machine', !st.showMachine);
  app.classList.toggle('autohide', !!st.autohide);
  paperLen = 0;
  renderText();
  place({ instant: true });
}

function renderStamp(kind) {
  const el = $('.paper-stamp');
  if (!kind || kind === 'keine') { el.style.display = 'none'; return; }
  const w = 74 * G.s, h = 90 * G.s;
  el.style.cssText = `display:block;right:${46 * G.s}px;top:${60 * G.s}px;width:${w}px;height:${h}px;transform:rotate(3deg)`;
  const motifs = {
    luftpost: `<rect x="14" y="16" width="52" height="58" fill="#2a4c8f"/><text x="40" y="44" fill="#f2ede3" font-family="Special Elite" font-size="11" text-anchor="middle">PAR</text><text x="40" y="58" fill="#f2ede3" font-family="Special Elite" font-size="11" text-anchor="middle">AVION</text><path d="M20 68h40" stroke="#b8342c" stroke-width="3"/>`,
    blume: `<rect x="14" y="16" width="52" height="58" fill="#e7d8c4"/><circle cx="40" cy="40" r="6" fill="#d89a2e"/>${[0, 60, 120, 180, 240, 300].map(a => `<ellipse cx="40" cy="29" rx="5" ry="9" fill="#b8342c" opacity=".85" transform="rotate(${a} 40 40)"/>`).join('')}<path d="M40 48v20" stroke="#3d6b45" stroke-width="2"/><text x="60" y="70" font-family="Special Elite" font-size="8" fill="#3b2f25" text-anchor="end">80</text>`,
    berg: `<rect x="14" y="16" width="52" height="58" fill="#cfdde6"/><path d="M14 64l16-22 9 11 9-16 18 27z" fill="#3e5a72"/><path d="M48 37l5 7-4-1-3 3z" fill="#fff"/><circle cx="56" cy="27" r="4" fill="#e7b04b"/><text x="20" y="27" font-family="Special Elite" font-size="8" fill="#22313f">95</text>`,
    mond: `<rect x="14" y="16" width="52" height="58" fill="#20273d"/><circle cx="44" cy="40" r="12" fill="#efe3bf"/><circle cx="50" cy="36" r="11" fill="#20273d"/>${[[24, 26], [58, 60], [28, 60], [52, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="#efe3bf"/>`).join('')}<text x="22" y="70" font-family="Special Elite" font-size="8" fill="#efe3bf">110</text>`,
  };
  const perf = Array.from({ length: 9 }, (_, i) => `<circle cx="${8 + i * 8}" cy="8" r="2.6"/><circle cx="${8 + i * 8}" cy="82" r="2.6"/>`).join('') +
    Array.from({ length: 11 }, (_, i) => `<circle cx="8" cy="${8 + i * 7.4}" r="2.6"/><circle cx="72" cy="${8 + i * 7.4}" r="2.6"/>`).join('');
  el.innerHTML = `<svg viewBox="0 0 80 90"><defs><mask id="pm"><rect width="80" height="90" fill="#fff"/><g fill="#000">${perf}</g></mask></defs>
    <g mask="url(#pm)"><rect x="4" y="4" width="72" height="82" fill="#f7f3ea" stroke="rgba(0,0,0,.12)"/>${motifs[kind] || ''}</g>
    <g fill="none" stroke="rgba(40,30,25,.45)" stroke-width="1.2"><circle cx="16" cy="68" r="15"/><path d="M28 60c8-3 16 3 24 0s16 3 26 0M30 66c8-3 16 3 24 0s16 3 24 0M30 72c8-3 16 3 24 0s16 3 24 0"/></g></svg>`;
}

/* ------------------------------------------------------------------ Bewegung des Zeigers (Typenhebel) */
const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const Motion = {
  cur: null,
  play(el, frames, opts) { if (reduceMotion || !el.animate) return null; return el.animate(frames, opts); },
  // Buchstabe: Hebel schnellt aus dem Typenkorb hoch, schlägt ans Papier und fällt zurück
  strike(ch) {
    const s = G.s, code = ch.charCodeAt(0);
    // jede Taste kommt aus einem anderen Winkel des Typenkorbs
    const ang = ((((code * 37) % 13) - 6) * 1.4).toFixed(1);
    const up = (-10 * s).toFixed(1), rest = (-6 * s).toFixed(1), drop = (1.6 * s).toFixed(1);
    if (this.cur) this.cur.cancel();
    this.cur = this.play(tmark, [
      { transform: 'translateY(0) rotate(0deg) scaleY(1)', easing: 'cubic-bezier(.5,0,.9,.4)' },
      { transform: `translateY(${up}px) rotate(${ang}deg) scaleY(1.18)`, offset: .32, easing: 'linear' },
      { transform: `translateY(${(up * .82).toFixed(1)}px) rotate(${ang}deg) scaleY(.94)`, offset: .4, easing: 'cubic-bezier(.2,.6,.3,1)' },   // Anschlag
      { transform: `translateY(${rest}px) rotate(${(ang * .3).toFixed(1)}deg) scaleY(1.02)`, offset: .55, easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: `translateY(${drop}px) rotate(${(-ang * .15).toFixed(1)}deg) scaleY(.98)`, offset: .82 },
      { transform: 'translateY(0) rotate(0deg) scaleY(1)' },
    ], { duration: 170 });
    // Kapsel federt beim Anschlag kurz nach
    this.play(capsule, [{ transform: 'translateY(0)' }, { transform: `translateY(${(1.4 * s).toFixed(1)}px)`, offset: .4 }, { transform: 'translateY(0)' }], { duration: 120, easing: 'ease-out' });
  },
  // Leertaste: kein Anschlag, nur der Wagen rückt – Zeiger wippt leicht
  space() {
    if (this.cur) this.cur.cancel();
    this.cur = this.play(tmark, [{ transform: 'none' }, { transform: `translateY(${(1.5 * G.s).toFixed(1)}px) rotate(2deg)`, offset: .35 }, { transform: `translateY(${(-.6 * G.s).toFixed(1)}px)`, offset: .7 }, { transform: 'none' }], { duration: 130, easing: 'ease-out' });
  },
  back() {
    if (this.cur) this.cur.cancel();
    this.cur = this.play(tmark, [{ transform: 'none' }, { transform: `translateY(${(-2.5 * G.s).toFixed(1)}px) rotate(-6deg)`, offset: .3 }, { transform: 'rotate(2deg)', offset: .7 }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
  },
  // Zeilenschaltung: Zeiger neigt sich gegen die Fahrtrichtung und schwingt am Anschlag aus
  ret(fromCol) {
    const dur = Math.round(180 + Math.min(1, fromCol / G.cols) * 220);
    if (this.cur) this.cur.cancel();
    this.cur = this.play(tmark, [
      { transform: 'none' },
      { transform: `translateY(${(1.5 * G.s).toFixed(1)}px) rotate(14deg)`, offset: .18 },
      { transform: `translateY(${(1 * G.s).toFixed(1)}px) rotate(10deg)`, offset: .8 },
      { transform: 'rotate(-7deg)', offset: .88 },
      { transform: 'rotate(3deg)', offset: .95 },
      { transform: 'none' },
    ], { duration: dur + 160, easing: 'ease-out' });
    this.play(capsule, [{ transform: 'none' }, { transform: `translateX(${(3 * G.s).toFixed(1)}px)`, offset: dur / (dur + 160) }, { transform: 'none' }], { duration: dur + 160, easing: 'ease-out' });
  },
};

/* ------------------------------------------------------------------ Eingabe */
let lastValue = '', lastSel = 0, lastSelStart = 0, typingTimer = 0;
function sync() { lastValue = input.value; lastSel = input.selectionEnd; lastSelStart = input.selectionStart; }

function loadPage() {
  const d = doc();
  input.value = d.pages[d.page] || '';
  const end = input.value.length;
  try { input.setSelectionRange(end, end); } catch (e) {}
  sync(); freshIdx = -1; bellRung = -1; paperLen = 0;
  renderText();
  prevCaret = posOf(layout, end);
  place({ instant: true });
}

input.addEventListener('beforeinput', e => {
  if (S().del === 'gesperrt' && e.inputType.startsWith('delete')) { e.preventDefault(); Sound.blocked(); haptic(.6); toast('Löschen ist gesperrt – wie auf der echten Maschine'); }
});

input.addEventListener('input', () => {
  if (input.value.includes('\t')) {   // Tabulatoren als Leerzeichen, damit jede Type gleich breit bleibt
    const c = input.selectionEnd, before = input.value.slice(0, c).split('\t').length - 1;
    input.value = input.value.replace(/\t/g, '    '); input.setSelectionRange(c + before * 3, c + before * 3);
  }
  const v = input.value, old = lastValue, pageBefore = Math.floor(prevCaret.line / G.lines);
  const diff = v.length - old.length;
  const sel = input.selectionEnd;
  if (diff > 0) {
    const ins = sel >= diff ? v.slice(sel - diff, sel) : '';
    const last = ins[ins.length - 1] || v[sel - 1] || ' ';   // Autokorrektur kann Text vor der Schreibstelle ersetzen
    if (last === '\n') { const from = prevCaret.col; freshIdx = -1; renderText(); place({ typed: true }); Sound.ret(from / G.cols); haptic(1.6); Motion.ret(from); }
    else {
      freshIdx = sel - 1; renderText();
      const r = place({ typed: true });
      if (diff > 1) Sound.paste(diff); else if (r.lineChanged) Sound.ret(1); else if (last === ' ') Sound.space(); else Sound.key();
      haptic(last === ' ' ? .7 : 1);
      if (r.lineChanged) Motion.ret(G.cols); else if (last === ' ') Motion.space(); else Motion.strike(last);
    }
  } else if (diff < 0) {
    freshIdx = -1; renderText(); place(); Sound.back(); haptic(.6); Motion.back();
  } else { freshIdx = -1; renderText(); place(); }
  sync();
  // neue A4-Seite erreicht: Papier wird nachgezogen
  if (diff > 0 && Math.floor(prevCaret.line / G.lines) > pageBefore) { Sound.feed(); toast(`Seite ${Math.floor(prevCaret.line / G.lines) + 1}`); }
  const d = doc(); d.pages[0] = v; d.page = 0; d.updated = Date.now(); save();
  app.classList.add('typing'); clearTimeout(typingTimer); typingTimer = setTimeout(() => app.classList.remove('typing'), 2200);
});

let goalCol = null;   // Spalte merken, wenn man mit ↑/↓ durch kürzere Zeilen geht
function moveCaretTo(ni, extend) {
  const cur = caretIndex();
  if (extend) {
    const anchor = input.selectionStart === input.selectionEnd ? cur : (input.selectionDirection === 'backward' ? input.selectionEnd : input.selectionStart);
    input.setSelectionRange(Math.min(anchor, ni), Math.max(anchor, ni), ni < anchor ? 'backward' : 'forward');
  } else input.setSelectionRange(ni, ni);
  updateSelection();
}
function updateSelection() {
  const before = prevCaret.line;
  lastSel = input.selectionEnd; lastSelStart = input.selectionStart;
  freshIdx = -1; renderText(); place();
  if (prevCaret.line !== before) Sound.knob();
}
input.addEventListener('keydown', e => {
  selByPointer = false;
  const vertical = { ArrowUp: -1, ArrowDown: 1, UIKeyInputUpArrow: -1, UIKeyInputDownArrow: 1, PageUp: -G.lines, PageDown: G.lines, UIKeyInputPageUp: -G.lines, UIKeyInputPageDown: G.lines }[e.key];
  if (vertical && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    const pos = posOf(layout, caretIndex());
    if (goalCol === null) goalCol = pos.col;
    const tl = pos.line + vertical;
    let ni;
    if (tl < 0) ni = 0;
    else if (tl >= layout.length) ni = input.value.length;
    else { const L = layout[tl]; ni = Math.min(L.start + goalCol, L.end); }
    holdPaper = false;
    moveCaretTo(ni, e.shiftKey);
    return;
  }
  if (!['Shift', 'Meta', 'Control', 'Alt'].includes(e.key)) goalCol = null;
  if (e.key === 'Tab') {   // Tabulator: zur nächsten 5er-Stopp
    e.preventDefault();
    const n = 5 - (prevCaret.col % 5);
    input.setRangeText(' '.repeat(n), input.selectionStart, input.selectionEnd, 'end');
    input.dispatchEvent(new Event('input'));
  }
  if (e.key === 'Escape') input.blur();
});
const onSel = () => {
  if (document.activeElement === input && input.value === lastValue && (input.selectionEnd !== lastSel || input.selectionStart !== lastSelStart)) updateSelection();
};
document.addEventListener('selectionchange', onSel);
input.addEventListener('keyup', onSel);
input.addEventListener('focus', () => app.classList.remove('blur-input'));
input.addEventListener('blur', () => app.classList.add('blur-input'));
app.classList.add('blur-input');

function focusInput() {
  if (isPanelOpen()) return;
  input.focus({ preventScroll: true });
}
$('#well').addEventListener('click', focusInput);

// Stelle auf dem Papier → Position im Text
function indexAt(cx, cy) {
  const r = paper.getBoundingClientRect();
  const x = cx - r.left, y = cy - r.top;
  const li = Math.max(0, Math.min(layout.length - 1, Math.floor((y - G.topM + G.lineH * .78) / G.lineH)));
  const L = layout[li], col = Math.max(0, Math.round((x - G.mL) / G.cw));
  return Math.min(L.start + col, L.end);
}
// Fingertipp/Markieren im Textfeld macht das iPad selbst. Währenddessen steht das Papier still.
const touchOn = () => { touching = true; selByPointer = true; };
const touchOff = () => { if (!touching) return; touching = false; setTimeout(updateSelection, 30); };
input.addEventListener('pointerdown', touchOn, { passive: true });
input.addEventListener('touchstart', touchOn, { passive: true });
['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach(ev => input.addEventListener(ev, touchOff, { passive: true }));
// Tipp aufs Papier neben dem Text (Rand, unter der letzten Zeile): Schreibstelle dorthin
paper.addEventListener('click', e => {
  if (e.target === input || isPanelOpen()) return;
  const idx = indexAt(e.clientX, e.clientY);
  input.focus({ preventScroll: true });
  input.setSelectionRange(idx, idx); updateSelection();
});
// iOS scrollt gern versteckte Container, um die Schreibstelle zu zeigen – das Papier positioniert sich selbst
[paper, app].forEach(el => el.addEventListener('scroll', () => { if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; } }));
input.addEventListener('scroll', () => { if (input.scrollTop) input.scrollTop = 0; });
window.addEventListener('scroll', () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); });

/* ------------------------------------------------------------------ Kopieren / Einfügen */
function selectedText() { return input.value.slice(input.selectionStart, input.selectionEnd); }
async function copySel(cut) {
  const txt = selectedText(); if (!txt) { toast('Nichts markiert'); return; }
  let ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {
    try { input.focus({ preventScroll: true }); ok = document.execCommand('copy'); } catch (_) {}
  }
  if (!ok) { toast('Kopieren nicht möglich'); return; }
  if (cut) {
    if (S().del === 'gesperrt') { toast('Kopiert – Löschen ist gesperrt'); return; }
    const a = input.selectionStart;
    input.setRangeText('', a, input.selectionEnd, 'end'); input.dispatchEvent(new Event('input'));
    toast('Ausgeschnitten');
  } else toast('Kopiert');
  input.focus({ preventScroll: true });
}
async function pasteClip() {
  let txt = null;
  try { txt = await navigator.clipboard.readText(); } catch (e) {}
  if (txt === null) { toast('Einfügen: ⌘V oder Einfügen in der Tastaturleiste'); input.focus({ preventScroll: true }); return; }
  if (!txt) { toast('Zwischenablage ist leer'); return; }
  txt = txt.replace(/\r\n?/g, '\n');
  input.focus({ preventScroll: true });
  input.setRangeText(txt, input.selectionStart, input.selectionEnd, 'end');
  input.dispatchEvent(new Event('input'));
}
function selectAll() { input.focus({ preventScroll: true }); input.setSelectionRange(0, input.value.length, 'forward'); updateSelection(); }
document.addEventListener('keydown', e => {
  if (document.activeElement === input || isPanelOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace') focusInput();
});

/* ------------------------------------------------------------------ Kapsel: Tippen & Halten */
let pressTimer = 0, longDone = false, pressStart = null;
capsule.addEventListener('pointerdown', e => {
  longDone = false; pressStart = { x: e.clientX, y: e.clientY };
  try { capsule.setPointerCapture(e.pointerId); } catch (_) {}
  if (!S().longPress) return;
  capsule.classList.add('pressing');
  pressTimer = setTimeout(() => {
    longDone = true; capsule.classList.remove('pressing');
    toggleNight();
  }, 550);
});
const endPress = e => {
  clearTimeout(pressTimer); capsule.classList.remove('pressing');
  if (e.type === 'pointerup' && !longDone) focusInput();
};
capsule.addEventListener('pointerup', endPress);
capsule.addEventListener('click', () => { if (!longDone) focusInput(); });
capsule.addEventListener('pointercancel', endPress);
capsule.addEventListener('pointermove', e => { if (pressStart && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 12) { clearTimeout(pressTimer); capsule.classList.remove('pressing'); } });
capsule.addEventListener('contextmenu', e => e.preventDefault());

function toggleNight(force) {
  const st = S(); st.night = force ?? !st.night; save();
  haptic(2); Sound.ready() && Sound.thump(Sound.ctx.currentTime + .01, 220, .08, .35 * Sound.v);
  applyGeometry();
  toast(st.night ? 'Nachtlicht an' : 'Nachtlicht aus');
  if (studioOpen) renderStudio();
}

/* ------------------------------------------------------------------ Seiten */
function newPage() {
  // so viele Zeilenschaltungen, bis die nächste A4-Seite beginnt
  const p = pageInfo(), lastLine = layout.length - 1;
  const target = Math.max(p.pages, Math.floor(lastLine / G.lines) + 1) * G.lines;
  const end = input.value.length;
  input.focus({ preventScroll: true });
  input.setSelectionRange(end, end);
  input.setRangeText('\n'.repeat(Math.max(1, target - lastLine)), end, end, 'end');
  input.dispatchEvent(new Event('input'));
}
function gotoPage(i) {
  const L = layout[Math.min(layout.length - 1, (i - 1) * G.lines)];
  const pos = L ? L.start : 0;
  input.setSelectionRange(pos, pos); lastSel = pos;
  renderText(); place(); Sound.ret(1);
}

/* ------------------------------------------------------------------ Menüs */
const menuEl = $('#menu'), scrim = $('#scrim');
function openMenu(anchor, items, align = 'left') {
  menuEl.innerHTML = '';
  items.forEach(it => {
    if (it === '-') { menuEl.appendChild(document.createElement('hr')); return; }
    if (it.head) { const h = document.createElement('div'); h.className = 'mh'; h.textContent = it.head; menuEl.appendChild(h); return; }
    const b = document.createElement('button'); b.textContent = it.label; if (it.on) b.className = 'on';
    b.onclick = () => { closeMenu(); it.run(); }; menuEl.appendChild(b);
  });
  menuEl.classList.toggle('bar', align === 'bar');
  menuEl.hidden = false; scrim.hidden = false;
  const r = anchor.getBoundingClientRect(), mw = menuEl.offsetWidth, mh = menuEl.offsetHeight;
  let x = align === 'right' ? r.right - mw : align === 'bar' ? r.left - mw / 2 : r.left, y = r.bottom + 8;
  if (align === 'bar') { y = r.top - mh - 8; if (y < 8) y = r.bottom + 8; }
  else if (y + mh > G.vh - 10) y = r.top - mh - 8;
  menuEl.style.left = `${Math.max(8, Math.min(x, G.vw - mw - 8))}px`; menuEl.style.top = `${Math.max(8, y)}px`;
}
menuEl.addEventListener('mousedown', e => e.preventDefault());
function closeMenu() { menuEl.hidden = true; if (!isPanelOpen()) scrim.hidden = true; }
scrim.addEventListener('click', () => { closeMenu(); closePanels(); });

$('#btn-page').onclick = e => {
  const d = doc(), p = pageInfo(), text = input.value;
  const items = [{ head: `${(PAPERS[d.paper] || PAPERS.naturbeige).name} · A4 · endlos` }];
  for (let i = 1; i <= p.pages; i++) {
    const L = layout[(i - 1) * G.lines], snippet = L ? text.slice(L.start, L.start + 18).trim() : '';
    items.push({ label: `Seite ${i}${snippet ? ' · ' + snippet : ''}`, on: i === p.page, run: () => gotoPage(i) });
  }
  items.push('-', { label: 'Neue Seite beginnen', run: newPage }, { label: 'Zum Textende', run: () => { const n = input.value.length; input.setSelectionRange(n, n); lastSel = n; renderText(); place(); } });
  openMenu(e.currentTarget, items);
};

$('#btn-more').onclick = e => {
  const st = S();
  openMenu(e.currentTarget, [
    { label: 'Neuer Brief', run: () => openDoc(createDoc()) },
    { label: 'Neue Seite beginnen', run: newPage },
    '-',
    { label: st.night ? 'Nachtlicht ausschalten' : 'Nachtlicht einschalten', run: () => toggleNight() },
    { label: 'Tastatur zeigen', run: focusInput },
    { label: 'Einfügen', run: pasteClip },
    { label: 'Alles auswählen', run: selectAll },
    { label: document.fullscreenElement ? 'Vollbild beenden' : 'Vollbild', run: toggleFullscreen },
    '-',
    { label: 'Brief leeren', run: () => {
      if (!input.value || confirm('Den ganzen Text dieses Briefs löschen?')) { input.value = ''; const d = doc(); d.pages = ['']; d.page = 0; save(); loadPage(); Sound.feed(); }
    } },
  ], 'right');
};

$('#btn-share').onclick = e => {
  openMenu(e.currentTarget, [
    { label: 'Text teilen', run: shareText },
    { label: 'Text kopieren', run: copyText },
    { label: 'Als Bild sichern (PNG)', run: exportImage },
    { label: 'Drucken / PDF', run: printDoc },
    { label: 'Als Textdatei sichern', run: () => download(`${docTitle(doc())}.txt`, fullText(doc()), 'text/plain') },
  ], 'right');
};

function toggleFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement) document.exitFullscreen?.();
  else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
}

/* ------------------------------------------------------------------ Teilen / Export */
function fullText(d) { if (d.id === state.current) d.pages[d.page] = input.value; return d.pages.join('\n\n\f\n\n'); }
function docTitle(d) { const t = d.pages.join(' ').trim().split(/\s+/).slice(0, 5).join(' '); return t ? t.slice(0, 40) : 'Ohne Titel'; }
async function shareText() {
  const text = fullText(doc());
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copyText();
}
async function copyText() {
  try { await navigator.clipboard.writeText(fullText(doc())); toast('Text kopiert'); }
  catch (e) { toast('Kopieren nicht möglich'); }
}
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]/g, '_');
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function exportImage() {
  const d = doc(); d.pages[d.page] = input.value;
  const text = d.pages[d.page], pg = pageInfo().page, W = 1240, H = Math.round(W * 1.4142), k = W / G.W;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = (PAPERS[d.paper] || PAPERS.naturbeige).bg; g.fillRect(0, 0, W, H);
  const tex = new Image(); tex.src = getComputedStyle(document.documentElement).getPropertyValue('--tex').trim().slice(4, -1);
  await tex.decode().catch(() => {});
  if (S().texture && tex.width) { g.fillStyle = g.createPattern(tex, 'repeat'); g.fillRect(0, 0, W, H); }
  await document.fonts.load(`${G.fs * k}px "Special Elite"`).catch(() => {});
  g.font = `${G.fs * k}px "Special Elite", monospace`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const ink = (INKS[d.ink] || INKS.original).color, rib = RIBBONS[d.ribbon] || RIBBONS.eingearbeitet;
  const lines = wrap(text, G.cols).slice((pg - 1) * G.lines, pg * G.lines), topM = 150 * k * G.s;
  lines.forEach((L, li) => {
    for (let i = L.start; i < L.end; i++) {
      const ch = text[i]; if (ch === ' ') continue;
      const h = hash(i, ch.charCodeAt(0));
      g.save(); g.globalAlpha = 1 - (((h >>> 24) & 255) / 255) * rib.fade; g.fillStyle = ink;
      g.translate((G.mL + (i - L.start) * G.cw + G.cw / 2) * k + (((h >>> 8) & 255) / 255 - .5) * .5 * rib.jitter * k,
                  topM + li * G.lineH * k + (((h & 255) / 255) - .5) * .9 * rib.jitter * k);
      g.rotate(((((h >>> 16) & 255) / 255) - .5) * 2.2 * rib.jitter * Math.PI / 180);
      g.fillText(ch, 0, 0); g.restore();
    }
  });
  c.toBlob(async blob => {
    const file = new File([blob], `${docTitle(d)} – Seite ${pg}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    download(file.name, blob);
  }, 'image/png');
}
function printDoc() {
  const d = doc(); d.pages[d.page] = input.value;
  let sheet = $('#print-sheet'); if (!sheet) { sheet = document.createElement('div'); sheet.id = 'print-sheet'; document.body.appendChild(sheet); }
  sheet.innerHTML = '';
  d.pages.forEach(p => { const pp = document.createElement('div'); pp.className = 'pp'; pp.textContent = p; pp.style.color = INKS[d.ink].color; pp.style.background = PAPERS[d.paper].bg; sheet.appendChild(pp); });
  setTimeout(() => window.print(), 50);
}

/* ------------------------------------------------------------------ Briefe (Box) */
function createDoc() { const d = newDoc(); state.docs.unshift(d); save(); return d; }
function openDoc(d) {
  const cur = doc(); if (cur) cur.pages[cur.page] = input.value;
  state.current = d.id; save(); closePanels();
  applyGeometry(); loadPage();
  // neues Blatt einziehen
  paper.style.setProperty('--feed', '0ms'); paper.style.transform = `translate3d(${G.left}px, ${G.vh + 20}px, 0)`; void paper.offsetWidth;
  requestAnimationFrame(() => place());
  Sound.feed();
}
function fmtDate(t) { return new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' · ' + new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); }

const boxEl = $('#box'), studioEl = $('#studio');
let studioOpen = false, boxOpen = false;
function isPanelOpen() { return studioOpen || boxOpen; }
function openPanel(el) { closeMenu(); el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); scrim.hidden = false; input.blur(); }
function closePanels() {
  studioOpen = boxOpen = false; scrim.hidden = true;
  [boxEl, studioEl].forEach(el => { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); });
}
boxEl.querySelector('.close').onclick = closePanels;
studioEl.querySelector('.close').onclick = closePanels;
$('#btn-box').onclick = () => { if (boxOpen) return closePanels(); closePanels(); boxOpen = true; renderBox(); openPanel(boxEl); };
$('#btn-studio').onclick = () => { if (studioOpen) return closePanels(); closePanels(); studioOpen = true; studioPage = 'root'; studioQuery = ''; renderStudio(); openPanel(studioEl); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); closePanels(); } });

function renderBox() {
  const body = boxEl.querySelector('.panel-body'); body.innerHTML = '';
  const cur = doc(); cur.pages[cur.page] = input.value;
  body.appendChild(section('Deine Briefe', `${state.docs.filter(d => !d.deleted).length} in der Box`));
  body.appendChild(rowEl({ title: 'Neuer Brief', sub: `${PAPERS[S().paper].name} · ${INKS[S().ink].name}`, onClick: () => openDoc(createDoc()), chevron: true }));
  state.docs.filter(d => !d.deleted).sort((a, b) => b.updated - a.updated).forEach(d => {
    const chars = d.pages.reduce((n, p) => n + p.length, 0);
    const r = rowEl({ title: docTitle(d), sub: `${fmtDate(d.updated)} · ${chars.toLocaleString('de-DE')} Zeichen`, onClick: () => openDoc(d) });
    r.classList.add('doc-row'); if (d.id === state.current) r.classList.add('current');
    const x = document.createElement('span'); x.className = 'del'; x.textContent = '✕'; x.setAttribute('role', 'button'); x.setAttribute('aria-label', 'Löschen');
    x.onclick = ev => {
      ev.stopPropagation(); d.deleted = Date.now();
      if (d.id === state.current) {
        const next = state.docs.find(o => !o.deleted) || createDoc();
        state.current = next.id; applyGeometry(); loadPage();
      }
      save(); renderBox(); toast('In „Zuletzt gelöscht“ verschoben');
    };
    r.appendChild(x); body.appendChild(r);
  });
}

/* ------------------------------------------------------------------ Studio */
let studioPage = 'root', studioQuery = '';
const chev = '<svg class="chev" viewBox="0 0 10 18"><path d="M1.5 1.5L8.5 9l-7 7.5"/></svg>';
function section(title, sub) { const s = document.createElement('div'); s.className = 'sec'; s.innerHTML = `<h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}`; return s; }
function rowEl({ title, sub, onClick, chevron, check, swatch, cls }) {
  const r = document.createElement('button'); r.className = 'row' + (cls ? ' ' + cls : '');
  r.innerHTML = `${swatch ? `<span class="swatch" style="background:${swatch}"></span>` : ''}<span class="txt"><span class="t"></span>${sub ? '<span class="st"></span>' : ''}</span>` +
    (check !== undefined ? `<span class="box">[<b>${check ? 'x' : ' '}</b>]</span>` : chevron ? chev : '');
  r.querySelector('.t').textContent = title; if (sub) r.querySelector('.st').textContent = sub;
  if (onClick) r.onclick = onClick;
  return r;
}
function setS(k, v) { S()[k] = v; save(); applyGeometry(); renderStudio(); }

function choiceList(key, options, label = o => typeof o === 'string' ? o : o.name, sw) {
  return Object.entries(options).map(([k, o]) => ({ choice: true, title: label(o), on: String(S()[key]) === k, swatch: sw ? sw(o) : null, run: () => setS(key, key === 'volume' || key === 'light' ? +k : k) }));
}
function docChoice(key, options, sw) {
  return Object.entries(options).map(([k, o]) => ({ choice: true, title: typeof o === 'string' ? o : o.name, on: S()[key] === k, swatch: sw ? sw(o) : null, run: () => setS(key, k) }));
}

const PAGES = {
  machine: () => ({ title: 'Maschine & Schiene', items: [
    { sec: 'Kapsel', sub: 'Farbe des Wagens auf der Schiene' }, ...choiceList('capsule', CAPSULES, undefined, o => o.bg),
    { sec: 'Schiene' }, ...choiceList('rail', RAILS, undefined, o => o.bg),
    { note: 'Im Nachtlicht wird die Kapsel dunkel, damit das Licht nicht blendet.' },
  ] }),
  layout: () => ({ title: 'Seitenlayout & Tippen', items: [
    { sec: 'Papier' }, { check: 'Gewölbtes Papier', key: 'curved', sub: 'Blatt biegt sich über die Walze' },
    { sec: 'Ränder' }, ...choiceList('margins', MARGINS),
    { sec: 'Zeilenabstand' }, ...choiceList('spacing', SPACINGS),
    { sec: 'Löschen' }, ...choiceList('del', DELETES),
    { note: '<kbd>Tab</kbd> springt zum nächsten Tabulator (alle 5 Anschläge). Kurz vor dem Zeilenende klingelt die Glocke, die dritte Lampe an der Kapsel leuchtet rot.' },
  ] }),
  sound: () => ({ title: 'Klang und Haptik', items: [
    { note: `<b>Tonausgabe:</b> <span id="snd-status">${Sound.status()}</span>` },
    { sec: 'Anschlag' }, ...choiceList('sound', SOUNDS),
    { slider: 'Lautstärke', key: 'volume', min: 0, max: 1, step: .05, fmt: v => `${Math.round(v * 100)} %` },
    { sec: 'Glocke am Zeilenende' }, ...choiceList('bell', BELLS),
    { sec: 'Haptik', sub: 'Vibration – nur auf Geräten, die sie unterstützen' }, ...choiceList('haptics', HAPTICS),
    { note: 'Kein Ton auf dem iPad? Lautstärketaste drücken (Medienlautstärke), Stumm-Modus im Kontrollzentrum ausschalten, Bluetooth-Kopfhörer prüfen, dann „Probeanschlag“.' },
    { button: 'Probeanschlag', run: () => { Sound.unlock(); Sound.key(); setTimeout(() => Sound.key(), 140); setTimeout(() => Sound.space(), 280); setTimeout(() => Sound.key(), 400); setTimeout(() => Sound.bell(), 600); setTimeout(() => Sound.ret(1), 1100); haptic(); } },
  ] }),
  night: () => ({ title: 'Nachtlicht', items: [
    { check: 'Nachtlicht', key: 'night', sub: 'Eine kleine Lampe in der Kapsel beleuchtet die Zeile' },
    { check: 'Kapsel gedrückt halten zum Umschalten', key: 'longPress' },
    { slider: 'Dunkelheit des Raums', key: 'light', min: 0, max: 1, step: .05, fmt: v => `${Math.round(v * 100)} %` },
    { sec: 'Lichtfarbe' }, ...choiceList('lamp', LAMPS),
  ] }),
  stamps: () => ({ title: 'Briefmarken & Ränder', items: [
    { sec: 'Briefmarke', sub: 'Startauswahl für neue Briefe' }, ...docChoice('stamp', STAMPS),
    { sec: 'Rand' }, ...docChoice('border', BORDERS),
    { button: 'Auf diesen Brief anwenden', run: () => { const d = doc(); d.stamp = S().stamp; d.border = S().border; save(); applyGeometry(); toast('Übernommen'); } },
  ] }),
  paper: () => ({ title: 'Papier & Tinte', items: [
    { sec: 'Papier', sub: 'Startauswahl für neue Briefe' }, ...docChoice('paper', PAPERS, o => o.bg),
    { sec: 'Tinte' }, ...docChoice('ink', INKS, o => o.color),
    { sec: 'Farbband' }, ...docChoice('ribbon', RIBBONS),
    { sec: 'Schriftgröße' }, ...docChoice('scale', SCALES),
    { button: 'Auf diesen Brief anwenden', run: () => {
      const d = doc(); Object.assign(d, { paper: S().paper, ink: S().ink, ribbon: S().ribbon, scale: S().scale });
      save(); applyGeometry(); loadPage(); toast('Übernommen');
    } },
  ] }),
  display: () => ({ title: 'Anzeige', items: [
    { check: 'Zeichenzähler', key: 'counter', sub: 'Oben rechts' },
    { check: 'Bedienelemente beim Tippen abblenden', key: 'autohide' },
    { check: 'Papierstruktur', key: 'texture', sub: 'Fasern und Einschlüsse im Papier' },
    { button: 'Vollbild', run: toggleFullscreen },
    { note: 'Tipp: In Safari über „Teilen → Zum Home-Bildschirm“ hinzufügen – dann startet die Schreibmappe ohne Browserleiste.' },
  ] }),
  backup: () => ({ title: 'Backup', items: [
    { note: 'Alle Briefe liegen nur lokal in diesem Browser. Sichere sie regelmäßig als Datei, z. B. in iCloud Drive über „Dateien“.' },
    { button: 'Backup als Datei sichern', run: () => { const cur = doc(); cur.pages[cur.page] = input.value; download(`schreibmappe-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state, null, 1), 'application/json'); } },
    { button: 'Backup wiederherstellen …', run: importBackup },
  ] }),
  trash: () => {
    const del = state.docs.filter(d => d.deleted).sort((a, b) => b.deleted - a.deleted);
    return { title: 'Zuletzt gelöscht', items: [
      { note: 'Gelöschte Briefe bleiben 30 Tage hier.' },
      ...(del.length ? del.map(d => ({ title: docTitle(d), sub: `gelöscht ${fmtDate(d.deleted)} · tippen zum Wiederherstellen`, run: () => { d.deleted = null; d.updated = Date.now(); save(); renderStudio(); toast('Wiederhergestellt'); } }))
        : [{ note: 'Nichts gelöscht.' }]),
      ...(del.length ? [{ button: 'Papierkorb leeren', danger: true, run: () => { if (confirm('Alle gelöschten Briefe endgültig entfernen?')) { state.docs = state.docs.filter(d => !d.deleted); save(); renderStudio(); } } }] : []),
    ] };
  },
  help: () => ({ title: 'Hilfe', items: [
    { note: '<b>Schreiben:</b> Aufs Papier oder die Kapsel tippen öffnet die Tastatur. Mit einer Hardware-Tastatur einfach lostippen.' },
    { note: '<b>Nachtlicht:</b> Die Kapsel auf der Schiene gedrückt halten, bis der Ring sich schließt.' },
    { note: '<b>Endlos schreiben:</b> Es gibt keine Zeichengrenze. Das Papier läuft wie eine Rolle weiter; die Anzeige „A4 1 / 1“ zählt nur die A4-Seiten mit und springt auf Wunsch zu einer Seite.' },
    { note: '<b>Kein Ton?</b> Einmal aufs Papier tippen, Lautstärke am iPad hochdrehen und im Studio unter „Klang und Haptik“ den Probeanschlag drücken.' },
    { note: '<b>Zeilen wechseln:</b> <kbd>↑</kbd> <kbd>↓</kbd> gehen eine Zeile hoch oder runter, <kbd>⇞</kbd> <kbd>⇟</kbd> eine Seite. Oder einfach auf eine Stelle im Papier tippen.' },
    { note: '<b>Kopieren & Einfügen:</b> wie überall auf dem iPad – auf ein Wort doppelt tippen oder lange drücken, die Griffe ziehen, dann Kopieren / Einfügen im Menü. Oder die Tasten in der Tastaturleiste bzw. <kbd>⌘C</kbd> <kbd>⌘X</kbd> <kbd>⌘V</kbd> <kbd>⌘A</kbd>.' },
    { note: '<b>Box:</b> Alle Briefe. Links oben. Gelöschte landen in „Zuletzt gelöscht“.' },
    { note: '<b>Teilen:</b> Als Text, Bild (PNG), Textdatei oder über Drucken als PDF.' },
  ] }),
};

function rootItems() {
  const s = S();
  return [
    { sec: 'Dein Schreibplatz', sub: 'Schreibplatz auf diesem Gerät' },
    { title: 'Maschine & Schiene', sub: `${CAPSULES[s.capsule].name} · ${RAILS[s.rail].name}`, go: 'machine' },
    { title: 'Seitenlayout & Tippen', sub: `${s.curved ? 'Gewölbtes' : 'Flaches'} Papier · ${DELETES[s.del].split(' (')[0]}`, go: 'layout' },
    { title: 'Klang und Haptik', sub: `${SOUNDS[s.sound]} · ${BELLS[s.bell]} · ${HAPTICS[s.haptics]}`, go: 'sound' },
    { title: 'Nachtlicht', sub: `${s.night ? 'Ein' : 'Aus'}${s.longPress ? ' · Kapsel gedrückt halten zum Umschalten' : ''}`, go: 'night' },
    { check: 'Maschine anzeigen', key: 'showMachine', sub: `Start & Studio · ${s.showMachine ? 'Ein' : 'Aus'}` },
    { title: 'Briefmarken & Ränder', sub: 'Startauswahl für neue Briefe', go: 'stamps' },
    { sec: 'Neue Briefe', sub: 'Startauswahl für neue Briefe' },
    { title: 'Standard für Papier & Tinte', sub: `${PAPERS[s.paper].name} · ${INKS[s.ink].name} · ${RIBBONS[s.ribbon].name} · ${SCALES[s.scale]}`, go: 'paper' },
    { sec: 'Dieses Gerät' },
    { title: 'Anzeige', go: 'display' },
    { sec: 'Deine Notizen' },
    { title: 'Backup', sub: 'Als Datei sichern & wiederherstellen', go: 'backup' },
    { title: 'Zuletzt gelöscht', go: 'trash' },
    { sec: 'Schreibmappe' },
    { title: 'Hilfe', go: 'help' },
  ];
}

function renderItems(body, items) {
  items.forEach(it => {
    if (it.sec) body.appendChild(section(it.sec, it.sub));
    else if (it.note) { const n = document.createElement('p'); n.className = 'note'; n.innerHTML = it.note; body.appendChild(n); }
    else if (it.check) body.appendChild(rowEl({ title: it.check, sub: it.sub, check: !!S()[it.key], onClick: () => it.key === 'night' ? toggleNight() : setS(it.key, !S()[it.key]) }));
    else if (it.choice) {
      const r = rowEl({ title: it.title, check: it.on, swatch: it.swatch, onClick: it.run, cls: 'choice' });
      // [x] steht bei Auswahllisten vorne
      const bx = r.querySelector('.box'); r.insertBefore(bx, r.firstChild); body.appendChild(r);
    }
    else if (it.slider) {
      const w = document.createElement('div'); w.className = 'slider';
      w.innerHTML = `<label><span>${it.slider}</span><span class="v">${it.fmt(S()[it.key])}</span></label><input type="range" min="${it.min}" max="${it.max}" step="${it.step}" value="${S()[it.key]}">`;
      const inp = w.querySelector('input');
      inp.oninput = () => { S()[it.key] = +inp.value; w.querySelector('.v').textContent = it.fmt(+inp.value); save(); applyGeometry(); };
      inp.onchange = () => { if (it.key === 'volume') Sound.key(); };
      body.appendChild(w);
    }
    else if (it.button) body.appendChild(rowEl({ title: it.button, onClick: it.run, chevron: true, cls: it.danger ? 'danger' : '' }));
    else body.appendChild(rowEl({ title: it.title, sub: it.sub, chevron: !!it.go || !!it.run, onClick: it.go ? () => goStudio(it.go) : it.run }));
  });
}

function goStudio(page, back) {
  studioPage = page; renderStudio();
  const body = studioEl.querySelector('.panel-body');
  body.classList.remove('slide-in', 'slide-back'); void body.offsetWidth; body.classList.add(back ? 'slide-back' : 'slide-in');
  body.scrollTop = 0;
}
studioEl.querySelector('.back').onclick = () => goStudio('root', true);

function renderStudio() {
  const body = studioEl.querySelector('.panel-body'), keep = body.scrollTop;
  const backBtn = studioEl.querySelector('.back'), h2 = studioEl.querySelector('h2');
  body.innerHTML = '';
  if (studioPage === 'root') {
    backBtn.hidden = true; h2.textContent = 'Studio';
    const q = document.createElement('input'); q.className = 'search'; q.placeholder = 'Einstellung suchen…'; q.value = studioQuery;
    q.setAttribute('autocomplete', 'off'); q.setAttribute('autocorrect', 'off'); q.spellcheck = false;
    body.appendChild(q);
    const list = document.createElement('div'); body.appendChild(list);
    const fill = () => {
      list.innerHTML = '';
      const term = studioQuery.trim().toLowerCase();
      if (!term) { renderItems(list, rootItems()); return; }
      // Suche in Überschriften und in den Unterseiten
      const hits = [];
      rootItems().forEach(it => {
        if (it.sec) return;
        const own = `${it.title || it.check} ${it.sub || ''}`.toLowerCase();
        const inner = it.go ? JSON.stringify(PAGES[it.go]().items.map(x => [x.title, x.check, x.sec, x.slider, x.button, x.sub])).toLowerCase() : '';
        if (own.includes(term) || inner.includes(term)) hits.push(it);
      });
      if (hits.length) renderItems(list, hits); else { const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'Keine Einstellung gefunden.'; list.appendChild(p); }
    };
    q.oninput = () => { studioQuery = q.value; fill(); };
    fill();
  } else {
    const pg = PAGES[studioPage]();
    backBtn.hidden = false; h2.textContent = '';
    const t = section(pg.title); t.querySelector('h3').style.cssText = 'font-size:15px;letter-spacing:.14em;text-transform:none;color:#2a2620';
    t.style.marginTop = '6px';
    body.appendChild(t);
    renderItems(body, pg.items);
  }
  body.scrollTop = keep;
}

function importBackup() {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'application/json,.json';
  f.onchange = async () => {
    try {
      const data = JSON.parse(await f.files[0].text());
      if (!data || !Array.isArray(data.docs)) throw new Error('kein Backup');
      if (!confirm(`Backup mit ${data.docs.length} Briefen laden? Vorhandene Briefe bleiben erhalten.`)) return;
      const have = new Set(state.docs.map(d => d.id));
      data.docs.forEach(d => { if (!have.has(d.id) && Array.isArray(d.pages)) state.docs.push(Object.assign(newDoc(), d, { pages: [d.pages.join('\n\n')], page: 0 })); });
      save(true); renderStudio(); toast('Backup geladen');
    } catch (e) { toast('Datei ist kein gültiges Backup'); }
  };
  f.click();
}

Sound.listeners.push(() => { const el = document.getElementById('snd-status'); if (el) el.textContent = Sound.status(); });

/* ------------------------------------------------------------------ Toast */
let toastTimer = 0;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

/* ------------------------------------------------------------------ Start */
let rz = 0;
const relayout = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { applyGeometry(); }); };
window.addEventListener('resize', relayout);
window.visualViewport && window.visualViewport.addEventListener('resize', relayout);
window.visualViewport && window.visualViewport.addEventListener('scroll', relayout);
window.addEventListener('orientationchange', () => setTimeout(relayout, 300));
document.addEventListener('visibilitychange', () => { if (document.hidden) { const d = doc(); d.pages[d.page] = input.value; save(true); } });
window.addEventListener('pagehide', () => save(true));

function start() {
  paper.appendChild(input);   // Textfeld liegt im Papier und fährt mit
  ADV = 0; applyGeometry(); loadPage();
  requestAnimationFrame(() => requestAnimationFrame(() => app.classList.remove('booting')));
}
(document.fonts && document.fonts.load) ? Promise.all([document.fonts.load('20px "Special Elite"'), document.fonts.load('16px "Courier Prime"')]).catch(() => {}).then(start) : start();

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
