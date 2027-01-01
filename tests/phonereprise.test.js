/*
 * Reprendre un MP3 sur téléphone (js/phonereprise.js) : l'analyse de js/audiochords.js devient une recette.
 *   node --test tests/phonereprise.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesong.js', 'phonereprise.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const R = SS.phoneReprise;

/** Une analyse comme celle de SS.audioChords.analyze : mesures de 2 s, parties et ordre. */
function fake() {
  const plan = [
    ['Intro', 'Fm | Db | Ab | Eb'],
    ['Couplet', 'Fm | Db | Ab | Eb | Fm | Db | Ab | Eb'],
    ['Couplet', 'Fm | Db | Ab | Eb | Fm | Db | Ab | Eb'],
    ['Refrain', 'Db | Ab | Eb | Fm Eb | Db | Ab | Eb | Fm'],
    ['Pont', 'Bbm | Db | C | Eb'],
    ['Refrain', 'Db | Ab | Eb | Fm Eb | Db | Ab | Eb | Fm'],
    ['Outro', 'Fm | Db | Fm'],
  ];
  const bars = [];
  const parts = [];
  const order = [];
  plan.forEach(([name, text]) => {
    const a = bars.length;
    text.split('|').forEach((b) => {
      const syms = b.trim().split(/\s+/);
      const t0 = bars.length * 2;
      bars.push({ t0, t1: t0 + 2, chords: syms.map((sym) => ({ sym, doubt: sym === 'C', alts: sym === 'C' ? ['C', 'Cm', 'Ab'] : [sym] })), text: syms.join(' ') });
    });
    let p = parts.findIndex((x) => x.name === name);
    if (p < 0) p = parts.push({ name, bars: [a, bars.length], text: text.split('|').map((s) => s.trim()).join(' | ') }) - 1;
    const last = order[order.length - 1];
    if (last && last.part === p) last.n++;
    else order.push({ part: p, n: 1 });
  });
  return { bpm: 131.6, key: { pc: 5, mode: 'minor' }, bars, parts, order };
}

test('accords en chiffres romains, écrits sur la lettre du degré', () => {
  const k = { pc: 5, mode: 'minor' };
  assert.deepEqual(['Fm', 'Db', 'Ab', 'Eb', 'Bbm', 'C', 'C/E'].map((s) => R.romanOf(s, k)), ['i', 'VI', 'III', 'VII', 'iv', 'V', 'V']);
  assert.deepEqual(['C', 'Am', 'Bb', 'Eb'].map((s) => R.romanOf(s, { pc: 0, mode: 'major' })), ['I', 'vi', 'bVII', 'bIII']);
  assert.equal(R.romanOf('???', k), null);
});

test('une analyse devient une recette : tempo, tonalité, scènes dans l’ordre, mesures et accords', () => {
  const an = fake();
  const r = R.recipeOf(an, 'pop', { name: 'train-de-nuit.mp3', src: { key: 'abcdef0123', name: 'train-de-nuit.mp3' } });
  assert.equal(r.tempo, 132);
  assert.equal(P.keyLabel(r), 'Fa mineur');
  assert.deepEqual(r.scenes, ['intro', 'verse', 'chorus', 'bridge', 'chorus', 'outro']);
  assert.deepEqual(r.reps, [1, 2, 1, 1, 1, 1]);
  assert.equal(P.chordsOf(r, 'intro'), 'Fm · D♭ · A♭ · E♭');
  assert.equal(P.barsOf('verse', r), 8);
  assert.equal(P.chordsOf(r, 'verse'), 'Fm · D♭ · A♭ · E♭', 'la grille qui se répète est gardée une fois');
  assert.equal(P.chordsOf(r, 'chorus'), 'D♭ · A♭ · E♭ · Fm · D♭ · A♭ · E♭ · Fm', '9 accords : le 2e de la mesure coupée est laissé (8 cases au plus)');
  assert.equal(P.barsOf('outro', r), 4, '3 mesures : une scène de 4');
  assert.equal(P.sceneType('outro', r).label, 'Fin');
  assert.equal(r.cover.name, 'Train de nuit');
  assert.deepEqual(r.cover.spans.bridge, [56, 64]);
  assert.deepEqual(R.doubts(r, 'bridge'), { 2: ['V', 'v', 'III'] }, 'le C douteux du pont et ses autres lectures');
  assert.equal(R.summary(an), '132 BPM · Fa mineur · Intro, Couplet, Refrain, Pont, Outro');
  // la recette survit au nettoyage (fichier relu) et se construit
  const c = P.clean(JSON.parse(JSON.stringify(r)));
  assert.deepEqual(c.cover, r.cover);
  assert.ok(P.build(c, { id: 'x', title: 'Train de nuit' }).tracks.length >= 3);
});

test('un accord douteux gardé ou changé n’est plus douteux', () => {
  const r = R.recipeOf(fake(), 'dance', { name: 'a.mp3' });
  assert.ok(!r.cover.src, 'sans son rangé : pas de passage à écouter');
  assert.equal(R.spanOf(r, 'bridge'), null);
  const g = P.chordGrid(r, 'bridge').map((x) => x.tok);
  g[2] = 'v';
  P.setChords(r, 'bridge', g);
  assert.deepEqual(Object.keys(R.doubts(r, 'bridge')), ['2'], 'une autre lecture choisie : encore à garder');
  R.settle(r, 'bridge', 2);
  assert.deepEqual(R.doubts(r, 'bridge'), {});
  assert.equal(r.cover.doubt, undefined);
});

test('deux parties du même genre : Couplet 2, Pré-refrain ; forme d’onde d’un passage', () => {
  const an = fake();
  an.parts[1].name = 'Pré-refrain';
  an.parts.push({ name: 'Couplet 2', bars: [0, 4], text: 'Fm | Db | Ab | Eb' });
  an.order.push({ part: an.parts.length - 1, n: 1 });
  const r = R.recipeOf(an, 'latin', { name: 'b.wav', src: { key: '0123456789', name: 'b.wav' } });
  assert.equal(P.sceneType('verse', r).label, 'Pré-refrain');
  assert.equal(P.sceneType('verse2', r).label, 'Couplet 2');
  assert.ok(r.types.verse2.color);
  assert.deepEqual(R.spanOf(r, 'verse2'), { src: { lib: 'user', key: '0123456789', name: 'b.wav' }, t0: 0, t1: 8 });
  const x = new Float32Array(1000).map((_, i) => (i < 500 ? 0.1 : 0.5));
  const pk = R.peaksOf(x, 100, 0, 10, 10);
  assert.equal(pk.length, 10);
  assert.equal(pk[9], 1);
  assert.ok(pk[0] < 0.3);
});
