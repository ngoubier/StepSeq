/*
 * Écoute d'un enregistrement pour une reprise (js/audiochords.js) : une chanson synthétisée (accords tenus, basse,
 * grosse caisse et charleston) à tempo connu, dont on retrouve le tempo, la tonalité, les accords et les parties.
 *   node --test tests/audiochords.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
['sounds.js', 'harmony.js', 'audiochords.js'].forEach((f) => require('../js/' + f));
const A = SS.audioChords;

const SR = 11025;
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const tones = (sym) => {
  const m = /^([A-G])(#|b)?(m?)(?:\/([A-G])(#|b)?)?$/.exec(sym);
  const r = (NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const b = m[4] ? (NOTE[m[4]] + (m[5] === '#' ? 1 : m[5] === 'b' ? -1 : 0) + 12) % 12 : r;
  return { notes: [r, r + (m[3] ? 3 : 4), r + 7], bass: b };
};
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Une chanson : liste de mesures [accord, volume], 4 temps par mesure. Rend un Float32Array mono. */
function synth(bars, bpm, lead = 0.7) {
  const beat = 60 / bpm;
  const lead0 = Math.round(lead * SR);
  const len = lead0 + Math.ceil(bars.length * 4 * beat * SR) + SR;
  const x = new Float32Array(len);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  bars.forEach(([sym, vol], bi) => {
    const { notes, bass } = tones(sym);
    const t0 = lead0 + Math.round(bi * 4 * beat * SR);
    const n = Math.round(4 * beat * SR);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, t * 40) * Math.exp(-t * 0.4);
      let s = 0;
      notes.forEach((p, k) => {
        const f = hz(60 + p);
        s += (Math.sin(2 * Math.PI * f * t + k) + 0.3 * Math.sin(4 * Math.PI * f * t)) * 0.12;
      });
      s += Math.sin(2 * Math.PI * hz(36 + bass) * t) * 0.25;
      x[t0 + i] += s * env * vol;
    }
    for (let b = 0; b < 4; b++) {
      const k0 = t0 + Math.round(b * beat * SR);
      for (let i = 0; i < 0.12 * SR; i++) {
        const t = i / SR;
        x[k0 + i] += Math.sin(2 * Math.PI * (55 + 60 * Math.exp(-t * 30)) * t) * Math.exp(-t * 25) * 0.6 * vol;
      }
      const h0 = k0 + Math.round(0.5 * beat * SR);
      for (let i = 0; i < 0.03 * SR; i++) x[h0 + i] += rnd() * Math.exp(-i / (0.006 * SR)) * 0.15 * vol;
    }
  });
  return x;
}

const I = ['C', 'F', 'C', 'F'];
const V = ['C', 'Am', 'F', 'G'];
const V2 = ['C', 'Am', 'Dm', 'G'];
const R = ['F', 'G', 'Em', 'Am'];
const R2 = ['F', 'G', 'C', 'C'];
const B = ['Dm', 'Em', 'F', 'G'];
const O = ['C', 'G/B', 'Am', 'C'];
const at = (list, vol) => list.map((c) => [c, vol]);
const SONG = [
  ...at(I, 0.6), ...at(V, 0.7), ...at(V2, 0.7), ...at(R, 1), ...at(R2, 1),
  ...at(V, 0.7), ...at(V2, 0.7), ...at(R, 1), ...at(R2, 1), ...at(B, 0.8), ...at(R, 1), ...at(R2, 1), ...at(O, 0.6),
];

let result = null;
const analyzed = async () => result || (result = await A.analyze(synth(SONG, 100), SR));

test('FFT : un sinus tombe dans sa case', () => {
  const n = 256;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * 10 * i) / n);
  A.fft(re, im);
  const mag = Array.from({ length: n / 2 }, (_, k) => Math.hypot(re[k], im[k]));
  assert.equal(mag.indexOf(Math.max(...mag)), 10);
});

test('tempo et temps retrouvés', async () => {
  const r = await analyzed();
  assert.ok(Math.abs(r.bpm - 100) < 1.5, `tempo ${r.bpm}`);
  const gaps = r.beats.slice(1).map((b, i) => b - r.beats[i]);
  const med = gaps.sort((a, z) => a - z)[Math.floor(gaps.length / 2)];
  assert.ok(Math.abs(med - 0.6) < 0.02, `écart entre temps ${med}`);
});

test('tonalité : Do majeur', async () => {
  const r = await analyzed();
  assert.equal(SS.TONIC_NAMES[r.key.mode][r.key.pc] + ' ' + r.key.mode, 'C major');
});

test('accords mesure par mesure, au moins 85 % justes', async () => {
  const r = await analyzed();
  const want = SONG.map(([c]) => c);
  const got = r.bars.map((b) => b.text);
  // l'alignement peut décaler d'une mesure au début : on cherche le meilleur
  let best = 0;
  for (let off = -1; off <= 1; off++) {
    let ok = 0;
    want.forEach((c, i) => {
      if (got[i + off] === c) ok++;
    });
    best = Math.max(best, ok / want.length);
  }
  assert.ok(best >= 0.85, `${Math.round(best * 100)} % — trouvé : ${got.join(' | ')}`);
});

test('parties : intro, couplet, refrain, pont, outro, dans l’ordre', async () => {
  const r = await analyzed();
  const cv = A.coverOf(r, 'Essai');
  const names = cv.parts.map((p) => p.name);
  ['Intro', 'Couplet', 'Refrain', 'Pont', 'Outro'].forEach((n) => assert.ok(names.includes(n), `${n} dans ${names.join(', ')}`));
  assert.equal(cv.order, 'Intro Couplet Refrain Couplet Refrain Pont Refrain Outro');
  const couplet = cv.parts.find((p) => p.name === 'Couplet');
  assert.equal(couplet.chords, 'C | Am | F | G | C | Am | Dm | G');
  assert.equal(cv.tempo, 100);
  assert.equal(cv.key, 'C major');
});

test('parties : blocs regroupés et répétitions comptées', () => {
  const bars = ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'C', 'D', 'C', 'D'].map((t, i) => ({ text: t + '' + (i % 4), energy: t === 'C' || t === 'D' ? 2 : 1 }));
  // deux blocs identiques puis un bloc plus fort répété
  const s = A.sections(bars);
  assert.equal(s.order.length, 2);
  assert.deepEqual(s.order.map((o) => o.n), [2, 1]);
  assert.equal(s.labels.length, 12);
});

test('accord à basse imposée : G/B', async () => {
  const r = await analyzed();
  assert.ok(r.bars.some((b) => b.text === 'G/B'), r.bars.map((b) => b.text).join(' | '));
});
