// Annuler / Rétablir de la page téléphone (js/phonehist.js)
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
globalThis.SS = globalThis.SS || {};
require('../js/phonehist.js');
const H = SS.phoneHist;

const recipe = () => ({ tempo: 96, tonic: 'C', mode: 'major', mus: { drums: { on: true }, bass: { on: true } }, scenes: ['intro', 'verse'], parts: {}, edits: {} });

test('un geste qui change la recette devient une étape ; ↶ et ↷ la défont et la refont', () => {
  const r = recipe();
  const h = H.create(r);
  assert.strictEqual(H.mark(h, r), false, 'rien de changé : pas d’étape');
  r.edits = { verse: { drums: { K: 'x---' } } };
  assert.ok(H.mark(h, r, { label: 'Pas', group: 'pas' }));
  assert.strictEqual(h.undo[0].label, 'Pas');
  assert.strictEqual(h.undo[0].sub, 'drums · verse');
  const u = H.undo(h);
  assert.deepStrictEqual(u.recipe.edits, {});
  assert.strictEqual(h.redo.length, 1);
  const d = H.redo(h);
  assert.deepStrictEqual(d.recipe.edits, { verse: { drums: { K: 'x---' } } });
  assert.strictEqual(H.undo(h).entry.label, 'Pas');
  // un nouveau geste après ↶ : plus rien à rétablir
  const r2 = u.recipe;
  r2.tempo = 100;
  H.mark(h, r2);
  assert.strictEqual(h.redo.length, 0);
  assert.strictEqual(h.undo[0].label, 'Tempo 96 → 100');
});

test('tempo − ＋ à la suite : une seule étape ; retour au départ : aucune', () => {
  const r = recipe();
  const h = H.create(r);
  r.tempo = 97;
  H.mark(h, r, { merge: 'tempo', at: 1000 });
  r.tempo = 98;
  H.mark(h, r, { merge: 'tempo', at: 1500 });
  assert.strictEqual(h.undo.length, 1);
  assert.strictEqual(h.undo[0].label, 'Tempo 96 → 98');
  r.tempo = 96;
  H.mark(h, r, { merge: 'tempo', at: 1800 });
  assert.strictEqual(h.undo.length, 0);
});

test('libellés tirés de la recette : musicien, scènes', () => {
  const r = recipe();
  const h = H.create(r, { mu: (id) => ({ bass: 'Basse', drums: 'Batterie', keys: 'Clavier' })[id], sc: (id) => id });
  r.mus.keys = { on: true };
  H.mark(h, r);
  assert.strictEqual(h.undo[0].label, 'Musicien ajouté');
  assert.strictEqual(h.undo[0].sub, 'Clavier');
  r.scenes.push('chorus');
  H.mark(h, r);
  assert.strictEqual(h.undo[1].label, 'Scènes');
});

test('historique : pas regroupés, lignes à rétablir, retour en arrière de plusieurs étapes', () => {
  const r = recipe();
  const h = H.create(r);
  r.tempo = 120;
  H.mark(h, r);
  for (let i = 0; i < 3; i++) {
    r.edits = { verse: { drums: { K: 'x'.repeat(i + 1) } } };
    H.mark(h, r, { label: 'Pas', group: 'pas' });
  }
  let rows = H.rows(h);
  assert.deepStrictEqual(rows.map((x) => [x.label, x.n, x.state, x.steps]), [['Pas', 3, 'now', 0], ['Tempo 96 → 120', 1, 'past', 3]]);
  const back = H.jump(h, 3); // juste après le tempo
  assert.strictEqual(back.recipe.tempo, 120);
  assert.deepStrictEqual(back.recipe.edits, {});
  rows = H.rows(h);
  assert.deepStrictEqual(rows.map((x) => [x.n, x.state, x.steps]), [[3, 'future', -3], [1, 'now', 0]]);
  assert.deepStrictEqual(H.jump(h, -3).recipe.edits, { verse: { drums: { K: 'xxx' } } });
});

test('100 étapes au plus', () => {
  const r = recipe();
  const h = H.create(r);
  for (let i = 0; i < 130; i++) {
    r.tempo = 60 + i;
    H.mark(h, r);
  }
  assert.strictEqual(h.undo.length, H.MAX);
});
