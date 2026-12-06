/*
 * « ♪ D'après un thème » : tonalités, harmonisations, plan de la chanson et variantes du thème (js/themesong.js).
 *   node --test tests/themesong.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../js/sounds.js');
require('../js/harmony.js');
require('../js/themesong.js');
const T = SS.themeSong;
const H = SS.harmony;
const pcs = (key, c) => T.chordOf(key, c).pcs;

test('exemples : la tonalité attendue arrive en tête', () => {
  const want = { ballade: 'A minor', pop: 'C major', funk: 'E minor' };
  T.EXAMPLES.forEach((ex) => {
    const k = T.keys(ex.notes)[0].key;
    assert.equal(`${k.tonic} ${k.mode}`, want[ex.id], ex.id);
  });
  assert.deepEqual(T.keys([{ step: 0, len: 4, midi: 60 }]), [], 'une seule note : pas de tonalité');
});

test('trois harmonisations, un accord par mesure, qui portent bien le thème', () => {
  T.EXAMPLES.forEach((ex) => {
    const key = T.keys(ex.notes)[0].key;
    const hz = T.harmonize(key, ex.notes, ex.bars);
    assert.equal(hz.length, 3, ex.id);
    hz.forEach((p) => {
      assert.equal(p.bars.length, ex.bars);
      assert.equal(p.names.length, ex.bars);
      assert.ok(p.fit >= 0.6, `${ex.id} ${p.title} : ${p.fit}`);
    });
    assert.notDeepEqual(hz[0].names, hz[1].names, 'deux propositions différentes');
  });
});

test('plan : le thème harmonisé dans sa scène, des grilles qui contrastent ailleurs', () => {
  const ex = T.EXAMPLES[1];
  const key = T.keys(ex.notes)[0].key;
  const theme = T.harmonize(key, ex.notes, 4)[0].bars;
  const pl = T.plan({ key, theme, at: 'refrain' });
  assert.deepEqual(pl.sections.map((s) => s.name), ['Intro', 'Couplet', 'Refrain', 'Pont', 'Outro']);
  assert.equal(pl.form.length, 8);
  const by = Object.fromEntries(pl.sections.map((s) => [s.sid, s]));
  assert.deepEqual(by.refrain.chords, theme);
  assert.equal(by.refrain.mel, 'theme');
  assert.equal(by.couplet.mel, 'var', 'l’autre scène reprend le rythme du thème');
  assert.equal(by.pont.mel, null);
  assert.deepEqual(by.outro.chords[3], { degree: 0, type: 'maj', acc: 0 }, 'l’outro finit sur la tonique');
  // ↻ : une autre grille ; ♪ : la variante s'allume ou s'éteint
  const alt = T.plan({ key, theme, at: 'refrain', alt: { pont: 1 }, mel: { couplet: false, pont: true } });
  const a = Object.fromEntries(alt.sections.map((s) => [s.sid, s]));
  assert.notDeepEqual(a.pont.chords, by.pont.chords);
  assert.equal(a.couplet.mel, null);
  assert.equal(a.pont.mel, 'var');
  // le thème au couplet
  const c = Object.fromEntries(T.plan({ key, theme, at: 'couplet' }).sections.map((s) => [s.sid, s]));
  assert.equal(c.couplet.mel, 'theme');
  assert.equal(c.refrain.mel, 'var');
  // en mineur aussi, chaque grille proposée est faite d'accords connus
  const am = { tonic: 'A', mode: 'minor' };
  ['couplet', 'refrain', 'pont'].forEach((kind) => T.otherGrids(am, kind).forEach((g) => g.forEach((ch) => assert.ok(H.gridChord(am, ch.degree, ch.type, ch.acc).name))));
});

test('variante : même rythme, notes appuyées dans l’accord de leur mesure', () => {
  const ex = T.EXAMPLES[0];
  const key = T.keys(ex.notes)[0].key;
  const chords = T.otherGrids(key, 'couplet')[0];
  const v = T.variation(ex.notes, chords, key, -2);
  assert.equal(v.length, ex.notes.length);
  v.forEach((n, i) => {
    assert.equal(n.step, ex.notes[i].step);
    assert.equal(n.len, ex.notes[i].len);
    if (n.step % 4 === 0 || n.len >= 4) assert.ok(pcs(key, chords[Math.floor(n.step / 16) % 4]).includes(n.midi % 12), `note ${i}`);
  });
  assert.notDeepEqual(v.map((n) => n.midi), ex.notes.map((n) => n.midi), 'ce n’est pas une copie du thème');
});

test('mélodie d’une scène : le thème répété sur ses mesures, coupé à la fin', () => {
  const ex = T.EXAMPLES[1];
  const key = T.keys(ex.notes)[0].key;
  const pl = T.plan({ key, theme: T.harmonize(key, ex.notes, 4)[0].bars });
  const by = Object.fromEntries(pl.sections.map((s) => [s.sid, s]));
  const m = T.melodyOf(by.refrain, ex.notes, 4, key);
  assert.equal(m.length, ex.notes.length * 2);
  assert.equal(m[ex.notes.length].step, 64);
  assert.ok(m.every((n) => n.step + n.len <= 128));
  assert.deepEqual(T.melodyOf(by.intro, ex.notes, 4, key), []);
  // un thème de 8 mesures dans une scène de 8 mesures : une fois
  const long = [...ex.notes, ...ex.notes.map((n) => ({ ...n, step: n.step + 64 }))];
  assert.equal(T.melodyOf(by.refrain, long, 8, key).length, long.length);
});

test('nettoyage : notes hors du thème retirées, longueurs bornées', () => {
  const c = T.clean([{ step: 70, len: 4, midi: 60 }, { step: 62, len: 8, midi: 62 }, { step: 0, len: 0, midi: 64 }, { step: 4, len: 2, midi: 'x' }], 4);
  assert.deepEqual(c, [{ step: 62, len: 2, midi: 62 }]);
});
