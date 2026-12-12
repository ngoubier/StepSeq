/*
 * Looper (js/looper.js) : notes des pads, longueur d'une boucle libre, notes repliées sur la boucle, nom des couches,
 * nettoyage de scene.looper à l'ouverture d'une chanson.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'midiin.js', 'looper.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const L = SS.looper;

test('pads de basse et de clavier : la gamme de la scène, de la tonique à son octave', () => {
  assert.deepEqual(L.padNotes({ tonic: 'C', mode: 'major' }, 'keys'), [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.deepEqual(L.padNotes(null, 'keys'), [69, 71, 72, 74, 76, 77, 79, 81], 'sans tonalité : la mineur');
  const bass = L.padNotes({ tonic: 'A', mode: 'minor' }, 'bass');
  assert.equal(bass[0], 33, 'La1');
  assert.equal(bass[7], 45, 'son octave');
  assert.equal(L.padNotes({ tonic: 'E', mode: 'minor' }, 'bass')[0], 40, 'Mi2');
});

test('16 pads en 4×4 : batterie comme les pads de Jouer, notes graves en bas', () => {
  assert.equal(L.DRUM_PADS.length, 16);
  assert.equal(L.PAD_KEYS.length, 16);
  assert.deepEqual(L.DRUM_PADS.slice(12), ['bd', 'sd', 'cp', 'rim'], 'Kick Snare Clap Rimshot en bas');
  assert.equal(new Set(L.DRUM_PADS).size, 16);
  const asc = L.padNotes({ tonic: 'C', mode: 'major' }, 'keys', 16);
  assert.equal(asc.length, 16);
  assert.equal(asc[0], 48, 'clavier à 16 notes : depuis Do3');
  const grid = L.gridNotes({ tonic: 'C', mode: 'major' }, 'keys');
  assert.deepEqual(grid.slice(12), asc.slice(0, 4), 'rangée du bas : les 4 plus graves');
  assert.deepEqual(grid.slice(0, 4), asc.slice(12), 'rangée du haut : les 4 plus aiguës');
});

test('clavier MIDI sur la batterie : notes General MIDI, sinon modulo 16', () => {
  assert.equal(L.DRUM_PADS[L.drumPadOf(36)], 'bd');
  assert.equal(L.DRUM_PADS[L.drumPadOf(38)], 'sd');
  assert.equal(L.DRUM_PADS[L.drumPadOf(42)], 'hh');
  assert.equal(L.DRUM_PADS[L.drumPadOf(41)], 'lt');
  assert.equal(L.DRUM_PADS[L.drumPadOf(45)], 'mt');
  assert.equal(L.DRUM_PADS[L.drumPadOf(50)], 'ht');
  assert.equal(L.drumPadOf(61), 61 % 16);
});

test('boucle libre : la longueur jouée arrondie à 1, 2, 4, 8 ou 16 mesures', () => {
  assert.equal(L.roundBars(0.3), 1);
  assert.equal(L.roundBars(1.4), 1);
  assert.equal(L.roundBars(2.9), 2);
  assert.equal(L.roundBars(3.2), 4);
  assert.equal(L.roundBars(6.5), 8);
  assert.equal(L.roundBars(20), 16);
});

test('notes repliées sur la boucle : les coups après la fin reviennent au début', () => {
  const steps = new Array(64).fill(0);
  steps[2] = 0.5;
  steps[34] = 0.9;
  steps[40] = 0.4;
  const out = L.wrapSteps(steps, 32);
  assert.equal(out.length, 32);
  assert.equal(out[2], 0.9, 'le coup le plus fort l’emporte');
  assert.equal(out[8], 0.4);
  const ev = L.wrapEvents([{ step: 30, len: 6, notes: [60], vel: 1 }, { step: 36, len: 2, notes: [62], vel: 1 }], 32);
  assert.deepEqual(ev.map((e) => [e.step, e.len]), [[30, 2], [4, 2]]);
});

test('couches : nom suivant, et nettoyage des couches dont les pistes ont disparu', () => {
  assert.equal(L.layerName([], 'drums'), 'Batterie 1');
  assert.equal(L.layerName([{ name: 'Batterie 1' }], 'drums'), 'Batterie 2');
  const lp = { layers: [{ name: 'Basse 1', src: 'bass', tracks: ['a'] }, { name: 'X', src: 'micro', tracks: ['b'] }, { name: 'Clavier 1', src: 'keys', tracks: ['zz'] }] };
  assert.deepEqual(L.normalize(lp, new Set(['a', 'b'])), { layers: [{ name: 'Basse 1', src: 'bass', tracks: ['a'] }] });
  assert.equal(L.normalize(null), null);
});

test('une chanson avec une scène du Looper se relit telle quelle', () => {
  const p = SS.newProject();
  const t = SS.newTrack({ type: 'instrument', family: SS.FAMILIES[0].id, instrument: SS.FAMILIES[0].instruments[0].id, name: 'Basse 1', color: '#fff' }, p);
  p.tracks.push(t);
  SS.currentScene(p).looper = { layers: [{ name: 'Basse 1', src: 'bass', tracks: [t.id] }, { name: 'Batterie 1', src: 'drums', tracks: ['disparue'] }] };
  const q = SS.normalizeProject(JSON.parse(SS.serialize(p)));
  assert.deepEqual(SS.currentScene(q).looper, { layers: [{ name: 'Basse 1', src: 'bass', tracks: [t.id] }] });
});

test('pads de Basse / Clavier : Notes (demi-tons) et octaves', () => {
  const C = { tonic: 'C', mode: 'major' };
  assert.deepEqual(L.padNotes(C, 'keys', 16, { chroma: true }).slice(0, 4), [48, 49, 50, 51], 'toutes les notes depuis la tonique');
  assert.deepEqual(L.padNotes(C, 'keys', 3, { oct: 1 }), [72, 74, 76], 'une octave plus haut');
  assert.deepEqual(L.padNotes(C, 'keys', 2, { oct: -5 }), [36, 38], 'pas plus de deux octaves');
  const g = L.gridNotes(C, 'keys', { chroma: true });
  assert.equal(g[12], 48, 'grave en bas à gauche');
  assert.equal(g[3], 63, 'aigu en haut à droite');
});

test('changer la tonalité d’une couche : même degré de la gamme', () => {
  const Am = { tonic: 'A', mode: 'minor' };
  assert.equal(L.transposeNote(64, Am, { tonic: 'G', mode: 'minor' }), 62, 'Mi4 (quinte de La) → Ré4 (quinte de Sol)');
  assert.equal(L.transposeNote(57, Am, { tonic: 'D', mode: 'minor' }), 62, 'La3 → Ré4 (tonique, +5)');
  assert.equal(L.transposeNote(57, Am, { tonic: 'E', mode: 'minor' }), 52, 'La3 → Mi3 (tonique, -5)');
  assert.equal(L.transposeNote(60, Am, { tonic: 'A', mode: 'major' }), 61, 'Do (tierce mineure) → Do♯ en La majeur');
  assert.equal(L.transposeNote(63, Am, { tonic: 'B', mode: 'minor' }), 65, 'note hors gamme : suit la tonique');
});
