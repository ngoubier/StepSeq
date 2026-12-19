/*
 * Écoute du micro en direct (js/micpitch.js) : hauteur d'une note (YIN), suivi des notes, accord d'un spectre,
 * tonalité entendue.
 *   node --test tests/micpitch.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
['sounds.js', 'harmony.js', 'audiochords.js', 'micpitch.js'].forEach((f) => require('../js/' + f));
const M = SS.micPitch;
const SR = 44100;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
/** Une trame de son riche (6 harmoniques) à la fréquence f. */
const frame = (f, n = 2048, amp = 0.3, at = 0) => Float32Array.from({ length: n }, (_, i) => {
  let s = 0;
  for (let h = 1; h <= 6; h++) s += Math.sin((2 * Math.PI * f * h * (i + at)) / SR) / h;
  return s * amp;
});

test('YIN : La3, Mi2 de guitare, Do5 chanté, à quelques cents près', () => {
  for (const m of [57, 40, 72]) {
    const r = M.yin(frame(hz(m)), SR);
    const n = M.noteOf(r.hz);
    assert.equal(n.midi, m, `note ${m} : ${r.hz.toFixed(1)} Hz`);
    assert.ok(Math.abs(n.cents) <= 5, `justesse ${n.cents}`);
  }
  const sharp = M.noteOf(M.yin(frame(hz(57.2)), SR).hz);
  assert.ok(sharp.midi === 57 && sharp.cents >= 15 && sharp.cents <= 25, `La3 + 20 cents : ${JSON.stringify(sharp)}`);
});

test('YIN : silence et bruit ne donnent pas de note', () => {
  assert.equal(M.yin(new Float32Array(2048), SR), null);
  let seed = 3;
  const noise = Float32Array.from({ length: 2048 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.5);
  const r = M.yin(noise, SR);
  assert.ok(!r || r.clarity < 0.8, JSON.stringify(r));
});

test('suivi : la note se pose après deux trames, change, puis s’arrête au silence', () => {
  const t = M.tracker({ sr: SR });
  const ev = [];
  const feed = (x, k) => ev.push(t.push(x)) && ev[ev.length - 1];
  let at = 0;
  const step = (m) => {
    const r = t.push(m == null ? new Float32Array(2048) : frame(hz(m), 2048, 0.3, at));
    at += 1024;
    return r;
  };
  assert.ok(!step(60).on);
  assert.equal(step(60).on.midi, 60);
  assert.ok(!step(60).on);
  assert.ok(!step(64).on);
  const ch = step(64);
  assert.ok(ch.off && ch.on.midi === 64, JSON.stringify(ch));
  assert.ok(!step(null).off);
  assert.ok(step(null).off);
  assert.equal(t.note, null);
  void feed;
});

test('accord d’un spectre : Am, C, G7, et la basse d’un Do/Mi', () => {
  const n = 8192;
  const spec = (notes) => {
    const x = new Float32Array(n);
    notes.forEach((m) => {
      const f = hz(m);
      for (let i = 0; i < n; i++) for (let h = 1; h <= 4; h++) x[i] += (Math.sin((2 * Math.PI * f * h * i) / SR) / h) * 0.1;
    });
    const re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2 + 1);
    SS.audioChords.magAt(x, 0, n, re, im, mag);
    return M.chroma(mag, SR, n);
  };
  const chord = (notes) => {
    const c = spec(notes);
    return M.chordOf(c.chroma, c.bass);
  };
  assert.equal(chord([45, 57, 60, 64, 69]).sym, 'Am');
  assert.equal(chord([48, 55, 60, 64, 67]).sym, 'C');
  assert.equal(chord([43, 59, 62, 65, 67]).sym, 'G7');
  const ce = chord([52, 60, 64, 67]);
  assert.equal(ce.sym, 'C');
  assert.equal(ce.bassPc, 4);
});

test('tonalité entendue : une mélodie en La mineur', () => {
  const tune = [69, 72, 76, 74, 72, 71, 69, 64, 69, 72, 71, 69].map((midi) => ({ midi, len: 1 }));
  tune[tune.length - 1].len = 3;
  const k = M.keys(tune);
  assert.equal(k.length, 3);
  assert.ok(k.slice(0, 2).some((x) => x.key.tonic === 'A' && x.key.mode === 'minor'), JSON.stringify(k.map((x) => x.key)));
});

test('suivi d’accord : retenu après quelques trames, silence ignoré', () => {
  const n = 8192;
  const x = new Float32Array(n);
  [45, 57, 60, 64].forEach((m) => {
    for (let i = 0; i < n; i++) x[i] += Math.sin((2 * Math.PI * hz(m) * i) / SR) * 0.1;
  });
  const re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2 + 1);
  SS.audioChords.magAt(x, 0, n, re, im, mag);
  const f = M.chordFollower({ hold: 3 });
  assert.equal(f.push(mag, SR, n, 0).changed, false); // trop bas : rien
  const got = [1, 2, 3, 4].map(() => f.push(mag, SR, n, 0.1).changed);
  assert.deepEqual(got, [false, false, true, false]);
  assert.equal(f.shown.sym, 'Am');
});
