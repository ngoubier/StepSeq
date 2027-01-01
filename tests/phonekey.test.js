/*
 * Tonalité du téléphone (js/phonekey.js) : transposer et changer de mode, accords et notes écrites compris.
 *   node --test tests/phonekey.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesong.js', 'phonepc.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const K = SS.phoneKey;
const copy = (x) => JSON.parse(JSON.stringify(x));
const bass = (r) => r.edits.verse.bass.abs.map((x) => x[2]);
const song = (more = {}) => ({ ...P.fresh(), edits: { verse: { bass: { abs: [[0, 4, 36, 0.8], [4, 4, 40, 0.8], [8, 4, 43, 0.8], [12, 4, 42, 0.8]] } } }, ...more });

test('transposer : accords et notes écrites montent ensemble, et la chanson construite aussi', () => {
  const r = song();
  assert.equal(K.setKey(r, { tonic: 2 }), 1);
  assert.deepEqual([P.keyLabel(r), P.chordsOf(r, 'verse'), r.up], ['Ré majeur', 'D · A · Bm · G', 2]);
  assert.deepEqual(bass(r), [38, 42, 45, 44]);
  const p = P.build(r);
  const t = p.tracks.find((x) => x.band.key === 'bass');
  assert.deepEqual(p.scenes.find((s) => s.sec === 'verse').data[t.id].events[0].notes, [38]);
});

test('faire le tour des tonalités ramène les notes écrites à leur hauteur', () => {
  const r = song();
  const was = bass(r);
  [4, 8, 0].forEach((tonic) => K.setKey(r, { tonic }));
  assert.deepEqual([bass(r), r.up], [was, undefined]);
  for (let i = 1; i <= 12; i++) K.setKey(r, { tonic: i % 12 });
  assert.deepEqual(bass(r), was);
  for (let i = 0; i < 12; i++) {
    K.setKey(r, { tonic: i });
    assert.ok(Math.abs(bass(r)[0] - was[0]) <= 6, `tonique ${i}`);
  }
});

test('changer de mode : chaque note garde sa place dans la gamme, une note hors gamme reste', () => {
  const r = song();
  assert.equal(K.setKey(r, { mode: 'minor' }), 1);
  assert.deepEqual(bass(r), [36, 39, 43, 42]); // Mi → Mi♭, Fa♯ (hors gamme) reste
  K.setKey(r, { mode: 'major' });
  assert.deepEqual(bass(r), [36, 40, 43, 42]);
});

test('batterie, pads et tranches du Sampler ne bougent pas ; un instrument échantillonné, si', () => {
  const r = song({ edits: { verse: { sampler: { abs: [[0, 1, 3, 0.8], [4, 1, 60, 0.8]] }, drums: { K: 'x---' } } } });
  const was = copy(r.edits);
  assert.equal(K.setKey(r, { tonic: 2 }), 0);
  assert.deepEqual(r.edits, was);
  r.mus.sampler.mode = 'instrument';
  assert.equal(K.setKey(r, { tonic: 4 }), 1);
  assert.deepEqual(r.edits.verse.sampler.abs.map((x) => x[2]), [3, 62]);
});

test('les accords du style prennent la couleur du mode, dans tous les styles', () => {
  const r = { ...P.fresh('pop'), tonic: 2 };
  assert.equal(P.chordsOf({ ...r, mode: 'dorian' }, 'verse'), 'Dm · G · F · C');
  assert.equal(P.chordsOf({ ...r, mode: 'mixolydian' }, 'verse'), 'D · C · Bm · G');
  assert.deepEqual([P.keyLabel({ ...r, mode: 'dorian' }), P.keyLabel({ ...r, mode: 'mixolydian' })], ['Ré dorien', 'Ré mixolydien']);
  P.STYLES.forEach((st) => ['dorian', 'mixolydian'].forEach((mode) => {
    const x = { ...P.fresh(st.id), tonic: 0, mode };
    const p = P.build(x);
    assert.ok(p.scenes.every((s) => s.key.mode === mode && s.key.tonic === 'C'), st.id);
    const all = ['intro', 'verse', 'chorus', 'bridge', 'outro'].flatMap((id) => P.chordLine(x, id));
    assert.ok(all.some((c) => c.color), `${st.id} ${mode} : la note typique s'entend`);
  }));
  assert.equal(P.chordsOf({ ...P.fresh('rock'), tonic: 0, mode: 'major' }, 'verse'), 'C · B♭ · F · C', 'rock majeur : ♭VII');
});

test('accords choisis : adaptés au mode, retrouvés au retour ; un nouveau choix est écrit dans le mode du moment', () => {
  const r = P.fresh();
  P.setChords(r, 'verse', ['I', 'V7', 'iv', 'vi'], [1, 1, 1, 1]);
  const names = () => P.chordList(r, 'verse');
  K.setKey(r, { mode: 'mixolydian' });
  assert.deepEqual(names(), ['I', 'bVII', 'iv', 'vi']);
  K.setKey(r, { mode: 'dorian' });
  assert.deepEqual(names(), ['i', 'v7', 'iv', 'IV']);
  assert.deepEqual(r.chordMode, { verse: 'major' });
  assert.deepEqual(P.clean(copy(r)).chordMode, { verse: 'major' });
  K.setKey(r, { mode: 'major' });
  assert.deepEqual([names(), r.chordMode], [['I', 'V7', 'iv', 'vi'], undefined]);
  K.setKey(r, { mode: 'dorian' });
  P.setChords(r, 'verse', ['i', 'IV'], [1, 1]);
  assert.equal(r.chordMode, undefined);
  const k = P.duplicateScene(r, 1);
  assert.ok(k > 0);
  assert.deepEqual(P.chordList(r, r.scenes[k]), ['i', 'IV']);
});

test('emprunts : la même hauteur d’une famille à l’autre', () => {
  const c = (t, a, b) => K.convert(t, a, b);
  assert.deepEqual(['bVI', 'iv', 'bVII', 'III'].map((t) => c(t, 'major', 'minor')), ['VI', 'iv', 'VII', '#III']);
  assert.deepEqual(['V7', 'IV', 'bII', 'I'].map((t) => c(t, 'minor', 'major')), ['V7', 'IV', 'bII', 'I']);
  assert.deepEqual(['I7', 'IV7'].map((t) => c(t, 'major', 'mixolydian')), ['I7', 'IV7'], 'blues');
  assert.equal(K.convertGrid('I | V/vi | IVmaj7', 'major', 'mixolydian'), 'I | bVII/vi | IVmaj7');
});

test('palette et grilles toutes prêtes existent dans chaque mode et se lisent', () => {
  K.MODES.forEach(([mode]) => {
    const r = { ...P.fresh(), tonic: 2, mode };
    assert.equal(P.palette(r).length, 12, mode);
    assert.ok(P.palette(r).every((x) => x.name && P.validRoman(x.tok)), mode);
    assert.ok(P.readyGrids(r).length >= 1, mode);
  });
  assert.deepEqual(P.readyGrids({ ...P.fresh(), tonic: 2, mode: 'mixolydian' })[0].names, ['D', 'C', 'G', 'D']);
  assert.deepEqual(P.scalePcs({ tonic: 2, mode: 'dorian' }), [2, 4, 5, 7, 9, 11, 0]);
});

test('recette relue : mode inconnu ramené à sa famille, écart borné', () => {
  const r = P.clean({ ...copy(P.fresh()), mode: 'phrygian', up: 9 });
  assert.deepEqual([r.mode, r.up], ['minor', -3]);
  assert.equal(P.clean({ ...copy(P.fresh()), mode: 'dorian' }).mode, 'dorian');
});
