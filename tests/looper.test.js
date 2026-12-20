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

test('Pads et Guitare : 16 accords de la gamme, triades en bas, accords colorés en haut', () => {
  const am = { tonic: 'A', mode: 'minor' };
  assert.ok(L.isChord('pad') && L.isChord('guitar') && !L.isChord('keys'));
  const p = L.chordPads(am, 'pad', {});
  assert.equal(p.length, 16);
  // rangée du bas : degrés 1-4 ; au-dessus : 5-8 (tonique à l'octave)
  assert.deepEqual(p.slice(12).map((c) => c.name), ['Am', 'B°', 'C', 'Dm']);
  assert.deepEqual(p.slice(8, 12).map((c) => c.name), ['Em', 'F', 'G', 'Am']);
  assert.deepEqual(p.slice(4, 8).map((c) => c.name), ['Am7', 'Bm7♭5', 'Cmaj7', 'Dm7'], '7e par défaut');
  assert.deepEqual(p.slice(12).map((c) => c.num), ['i', 'ii°', 'III', 'iv']);
  assert.deepEqual(p[12].notes, [57, 60, 64], 'La m en position fondamentale depuis La3');
  assert.equal(p[11].notes[0], 69, 'tonique à l’octave');
  // couleur qui ne tient pas sur un degré (sus4 sur Si°) : la triade
  const sus = L.chordPads({ tonic: 'C', mode: 'major' }, 'pad', { color: 'sus4' });
  assert.equal(sus[2].name, 'B°');
  assert.equal(sus[4].name, 'Csus4');
  // toutes les notes de chaque accord sont dans la gamme
  const pcs = new Set([9, 11, 0, 2, 4, 5, 7]);
  p.forEach((c) => c.notes.forEach((m) => assert.ok(pcs.has(m % 12), c.name)));
});

test('hauteur des accords : un renversement par cran, la guitare double la basse', () => {
  const am = { tonic: 'A', mode: 'minor' };
  assert.equal(L.chordLow(am, 'pad', 0), 57);
  assert.equal(L.chordLow(am, 'pad', 1), 60, 'Am/C');
  assert.equal(L.chordLow(am, 'pad', 2), 64, 'Am/E');
  assert.equal(L.chordLow(am, 'pad', 3), 69, 'Am à l’octave');
  assert.equal(L.chordLow(am, 'pad', -1), 52, 'Mi en dessous');
  assert.deepEqual(L.chordPads(am, 'pad', { inv: 1 })[12].notes, [60, 64, 69]);
  const g = L.chordPads(am, 'guitar', {});
  assert.deepEqual(g[12].notes, [45, 57, 60, 64], 'La2 + La m');
  assert.equal(L.chordLow(am, 'guitar', 0), 45);
  // accords voisés près les uns des autres : la basse de chaque accord ne s'éloigne pas de plus d'une octave
  L.chordPads(am, 'pad', { inv: 2 }).forEach((c) => assert.ok(c.notes[0] >= 64 + (c.deg === 7 ? 12 : 0) && c.notes[0] < 76 + (c.deg === 7 ? 12 : 0), c.name));
});

test('clavier MIDI sur les accords : la note donne le degré ; gratté du grave à l’aigu', () => {
  const am = { tonic: 'A', mode: 'minor' };
  assert.equal(L.chordPadOfMidi(am, 57), 12, 'La → i');
  assert.equal(L.chordPadOfMidi(am, 64), 8, 'Mi → v');
  assert.equal(L.chordPadOfMidi(am, 58), 12, 'Si♭ (hors gamme) → degré du dessous');
  assert.equal(L.chordPadOfMidi(am, 67), 10, 'Sol → VII');
  assert.deepEqual(L.strumDelays([60, 45, 64], false, 0.03), [0.015, 0, 0.03]);
  assert.deepEqual(L.strumDelays([60, 45, 64], true, 0.03), [0.015, 0.03, 0]);
});

test('couches Pads et Guitare gardées par la normalisation', () => {
  const lp = L.normalize({ layers: [{ name: 'Pads 1', src: 'pad', tracks: ['a'] }, { name: 'Guitare 1', src: 'guitar', tracks: ['b'] }] }, new Set(['a', 'b']));
  assert.deepEqual(lp.layers.map((l) => l.src), ['pad', 'guitar']);
  assert.equal(L.layerName(lp.layers, 'guitar'), 'Guitare 2');
});

test('boucles A, B, C, D : groupe, noms par défaut, renommée gardée', () => {
  const mk = (id, name, lp) => ({ id, name, bars: 2, data: {}, looper: lp });
  const a = mk('a', 'Looper 1', { layers: [], set: 'Looper 1' });
  const b = mk('b', 'x', { layers: [], set: 'Looper 1' });
  const c = mk('c', 'Refrain', { layers: [], set: 'Looper 1', named: true });
  const other = mk('o', 'Looper 2', { layers: [] });
  const scenes = [a, other, b, c, { id: 'z', name: 'Couplet', bars: 2, data: {} }];
  assert.deepEqual(L.loopsOf(scenes, b).map((s) => s.id), ['a', 'b', 'c']);
  assert.deepEqual(L.loopsOf(scenes, other).map((s) => s.id), ['o'], 'ancienne scène sans groupe : seule');
  L.renameLoops(L.loopsOf(scenes, a), 'Looper 1');
  assert.deepEqual([a.name, b.name, c.name], ['Looper 1 A', 'Looper 1 B', 'Refrain']);
  L.renameLoops([a], 'Looper 1');
  assert.equal(a.name, 'Looper 1', 'une seule boucle : sans lettre');
});

test('boucle copiée sur une autre longueur : répétée si plus longue, coupée si plus courte', () => {
  assert.deepEqual(L.fitLoop({ steps: [1, 0, 0, 0.5] }, 4, 8).steps, [1, 0, 0, 0.5, 1, 0, 0, 0.5]);
  assert.deepEqual(L.fitLoop({ steps: [1, 0, 0, 0.5] }, 4, 2).steps, [1, 0]);
  const ev = L.fitLoop({ events: [{ step: 1, len: 4, notes: [60], vel: 1 }] }, 4, 8).events;
  assert.deepEqual(ev.map((e) => [e.step, e.len]), [[1, 4], [5, 3]]);
  const d = { steps: [1, 0] };
  assert.equal(L.fitLoop(d, 2, 2), d, 'même longueur : rien ne change');
});

test('scene.looper : groupe et nom gardés à l’ouverture', () => {
  assert.deepEqual(L.normalize({ layers: [], set: 'Looper 1', named: true }, new Set()), { layers: [], set: 'Looper 1', named: true });
  assert.deepEqual(L.normalize({ layers: [], set: 3, named: 'oui' }, new Set()), { layers: [] });
});
