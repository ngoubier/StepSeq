// Panneau de choix d'un son (js/soundpanel.js) : catégories, recherche, filtres, ‹ ›.
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../js/phonesounds.js');
require('../js/soundpanel.js');
const P = window.SS.soundPanel;
const S = window.SS.phoneSounds;
const basses = S.allOf('bass').map((tok) => ({ tok, label: tok, detail: '', tag: '' }));

test('chaque basse tombe dans une catégorie, une seule fois', () => {
  const g = P.groups('bass', basses);
  assert.strictEqual(g.reduce((n, x) => n + x.items.length, 0), basses.length);
  assert.ok(!g.some((x) => x.id === 'autres'));
  assert.strictEqual(P.categoryOf('syn_moogbass'), 'moog');
  assert.strictEqual(P.categoryOf('gm_slap_bass_1'), 'ac');
  assert.strictEqual(P.categoryOf('gm_synth_bass_1'), 'other');
  assert.strictEqual(P.categoryOf('dirt_moog'), 'dirt');
});

test('les jetons rangés par catégorie existent tous dans les basses', () => {
  const all = new Set(S.allOf('bass'));
  P.CAT_BASS.forEach(([, , l]) => l.forEach((t) => assert.ok(all.has('syn_' + t), 'syn_' + t)));
});

test('recherche sans accents, chaque mot ; filtres', () => {
  const o = { tok: 'x', label: 'Basse électrique', detail: '★ Blue Monday', tag: 'rec' };
  assert.ok(P.match(o, 'electrique monday', ''));
  assert.ok(!P.match(o, 'moog', ''));
  assert.ok(P.match(o, '', 'star') && P.match(o, '', 'rec') && !P.match(o, '', 'gm'));
  assert.ok(!P.match(o, '', 'fav', new Set()) && P.match(o, '', 'fav', new Set(['x'])));
});

test('‹ › suivent l’ordre affiché, en boucle', () => {
  const l = P.ordered('bass', basses);
  assert.strictEqual(P.neighbour('bass', basses, l[0], -1), l[l.length - 1]);
  assert.strictEqual(P.neighbour('bass', basses, l[0], 1), l[1]);
});
