/*
 * Notes d'un enregistrement (js/audionotes.js) : une chanson synthétisée (accords tenus, ligne de basse, mélodie au
 * timbre riche, batterie) dont on retrouve la mélodie et la basse note par note.
 *   node --test tests/audionotes.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
['sounds.js', 'harmony.js', 'audiochords.js', 'audionotes.js'].forEach((f) => require('../js/' + f));
const AC = SS.audioChords;
const AN = SS.audioNotes;

const SR = 22050;
const BPM = 100;
const BEAT = 60 / BPM;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// 8 mesures, deux fois : C Am F G | C Am Dm G
const CH = { C: [60, 64, 67, 48], Am: [57, 60, 64, 45], F: [57, 60, 65, 41], G: [55, 59, 62, 43], Dm: [57, 62, 65, 38] };
const GRID = ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'G'];
// mélodie : [pas de double croche dans la mesure, durée en pas, note] par mesure
const MEL = [
  [[0, 4, 76], [4, 4, 74], [8, 8, 72]],
  [[0, 6, 72], [6, 2, 71], [8, 8, 69]],
  [[0, 4, 69], [4, 4, 72], [8, 4, 77], [12, 4, 76]],
  [[0, 8, 74], [8, 8, 79]],
  [[0, 4, 79], [4, 4, 77], [8, 8, 76]],
  [[0, 4, 72], [4, 4, 76], [8, 8, 81]],
  [[0, 4, 77], [4, 4, 74], [8, 8, 74]],
  [[0, 8, 74], [8, 4, 71], [12, 4, 67]],
];
// basse : fondamentale, puis quinte au 3e temps
const BASS = (root) => [[0, 6, root], [6, 2, root], [8, 6, root + 7], [14, 2, root + 12]];

function song() {
  const bars = [...GRID, ...GRID];
  const lead = 0.5;
  const step = BEAT / 4;
  const len = Math.ceil((lead + bars.length * 4 * BEAT + 1) * SR);
  const x = new Float32Array(len);
  const add = (t0, dur, f, amp, harm, decay = 1.5) => {
    const a = Math.round(t0 * SR), n = Math.round(dur * SR);
    for (let i = 0; i < n && a + i < len; i++) {
      const t = i / SR;
      const env = Math.min(1, t * 200) * Math.min(1, (dur - t) * 60) * Math.exp(-t * decay);
      let s = 0;
      for (let h = 1; h <= harm; h++) s += Math.sin(2 * Math.PI * f * h * t) / h;
      x[a + i] += s * env * amp;
    }
  };
  const want = { melody: [], bass: [] };
  bars.forEach((c, bi) => {
    const t0 = lead + bi * 4 * BEAT;
    const [a, b, d, root] = CH[c];
    [a, b, d].forEach((m) => add(t0, 4 * BEAT, hz(m), 0.05, 2, 0.6));
    BASS(root).forEach(([st, du, m]) => {
      add(t0 + st * step, du * step * 0.95, hz(m), 0.22, 4, 2);
      want.bass.push({ t0: t0 + st * step, midi: m });
    });
    MEL[bi % 8].forEach(([st, du, m]) => {
      add(t0 + st * step, du * step * 0.92, hz(m), 0.12, 6, 1);
      want.melody.push({ t0: t0 + st * step, midi: m });
    });
    for (let k = 0; k < 4; k++) {
      const a0 = Math.round((t0 + k * BEAT) * SR);
      for (let i = 0; i < 0.1 * SR; i++) x[a0 + i] += Math.sin(2 * Math.PI * (50 + 60 * Math.exp(-i / SR * 30)) * (i / SR)) * Math.exp(-(i / SR) * 25) * 0.5;
    }
  });
  return { x, want };
}

let cache = null;
async function run() {
  if (cache) return cache;
  const { x, want } = song();
  const r = await AC.analyze(x, SR);
  const t = Date.now();
  const found = await AN.find(x, SR, r);
  cache = { r, found, want, ms: Date.now() - t };
  return cache;
}
/** Part des notes attendues retrouvées : une note trouvée qui sonne à leur début (± 60 ms), à la bonne hauteur. */
function score(found, want) {
  let ok = 0;
  want.forEach((w) => {
    const n = found.find((f) => f.t0 <= w.t0 + 0.06 && f.t1 >= w.t0 + 0.06);
    if (n && n.midi === w.midi) ok++;
  });
  return ok / want.length;
}

test('mélodie : au moins 80 % des notes justes', async () => {
  const { found, want } = await run();
  const s = score(found.melody, want.melody);
  assert.ok(s >= 0.8, `${Math.round(s * 100)} % — ${found.melody.slice(0, 12).map((n) => n.midi).join(' ')}`);
});

test('basse : au moins 85 % des notes justes', async () => {
  const { found, want } = await run();
  const s = score(found.bass, want.bass);
  assert.ok(s >= 0.85, `${Math.round(s * 100)} % — ${found.bass.slice(0, 12).map((n) => n.midi).join(' ')}`);
});

test('notes en pas de double croche, sans chevauchement', async () => {
  const { r, found } = await run();
  const ev = AN.toSteps(found.melody, r.bars, 0, 8);
  assert.ok(ev.length >= 15, `${ev.length} notes`);
  ev.forEach((e, i) => {
    assert.ok(e.step >= 0 && e.step + e.len <= 128, JSON.stringify(e));
    if (i) assert.ok(ev[i - 1].step + ev[i - 1].len <= e.step);
  });
});

test('toSteps : une mesure = 16 pas', () => {
  const bars = [{ t0: 0, t1: 2 }, { t0: 2, t1: 4 }];
  const ev = AN.toSteps([{ t0: 0.5, t1: 1, midi: 60, vel: 0.8 }, { t0: 2, t1: 3.9, midi: 62, vel: 0.8 }], bars, 0, 2);
  assert.deepEqual(ev.map((e) => [e.step, e.len, e.midi]), [[4, 4, 60], [16, 15, 62]]);
  assert.deepEqual(AN.toSteps([{ t0: 2.5, t1: 3, midi: 64 }], bars, 1, 2).map((e) => [e.step, e.len]), [[4, 4]]);
});
