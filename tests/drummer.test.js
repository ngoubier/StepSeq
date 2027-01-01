// Batteur virtuel (js/drummer.js) : choix du motif selon le pavé simple ↔ complexe / doux ↔ fort, nuances, fills,
// grille de 2 mesures pour chaque pièce du kit, et rien d'autre que le format habituel de l'Assistant.
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../js/drum-patterns.js');
require('../js/drummer.js');
const D = SS.drummer;
const KIT = ['K', 'S', 'C', 'H', 'O'].map((key) => ({ key, snd: key })).concat([{ key: 'rim', snd: 'rim' }, { key: 'lt', snd: 'lt' }, { key: 'sh', snd: 'sh' }, { key: 'cr', snd: 'cr' }, { key: 'rd', snd: 'rd' }]);
const count = (s, re = /[xo.]/) => [...(s || '')].filter((c) => re.test(c)).length;
const play = (o) => D.play({ drummer: 'leo', kit: KIT, spb: 16, lib: SS.DRUM_PATTERNS, seed: 'couplet', fills: 0.4, ...o });

test('chaque batteur a un kit, des motifs à jouer et un style', () => {
  const B = require('../js/band-presets.js') && SS.Band;
  D.DRUMMERS.forEach((d) => {
    assert.ok(D.candidates(d).length >= 4, `${d.name} : au moins 4 motifs`);
    if (B && B.KITS) assert.ok(B.KITS[d.kit], `${d.name} : kit ${d.kit} connu`);
    assert.ok(d.style && d.fills.length === 2);
  });
  assert.equal(D.forStyle('funk').id, 'jules');
  assert.equal(D.forStyle('inconnu').id, 'leo');
});

test('simple et doux : moins de coups et plus légers que complexe et fort', () => {
  const a = play({ x: 0.1, y: 0.15 });
  const b = play({ x: 0.9, y: 0.9 });
  const all = (p) => ['K', 'S', 'H'].reduce((n, k) => n + count(p.edits[k]), 0);
  const loud = (p) => ['K', 'S', 'H'].reduce((n, k) => n + count(p.edits[k], /x/), 0);
  assert.ok(all(a) < all(b), `${all(a)} < ${all(b)}`);
  assert.ok(loud(a) < loud(b));
  assert.equal(a.crash, undefined);
  assert.equal(b.crash, true);
  assert.deepEqual(a.player, { x: 0.1, y: 0.15 });
});

test('la grille : 2 mesures pour chaque pièce du kit, toms et crash muets (fills et crash à part)', () => {
  const p = play({ x: 0.7, y: 0.6 });
  assert.equal(p.edits.bars, 2);
  KIT.forEach(({ key }) => assert.equal(p.edits[key].length, 32, key));
  assert.ok(!/[xo.]/.test(p.edits.cr));
  assert.equal(p.edits.rd, p.edits.O, 'la ride joue la ligne O du motif');
  assert.ok(/[xo.]/.test(p.edits.K) && /[xo.]/.test(p.edits.S + p.edits.C + p.edits.rim));
  assert.ok(Object.values(p.edits).every((v) => typeof v === 'number' || /^[xo.r-]+$/.test(v)));
});

test('les fills suivent le curseur, et le batteur a son roulement', () => {
  assert.equal(play({ fills: 0 }).fill, 'off');
  assert.equal(play({ fills: 0.3 }).fill, 'end');
  assert.equal(play({ fills: 0.6 }).fill, '8');
  assert.equal(play({ fills: 1 }).fill, '4');
  assert.equal(play({ x: 0.9 }).fillType, 'toms');
  assert.equal(play({ drummer: 'nora', x: 0.1 }).fillType, 'clap4');
  assert.ok(SS.DRUM_FILLS[play({ drummer: 'sami', x: 0.9 }).fillType]);
});

test('percussions : une ligne pour la première percussion du kit', () => {
  const p = play({ x: 0.5, y: 0.5, perc: true });
  assert.ok(/[xo.]/.test(p.edits.sh));
  assert.ok(!/[xo.]/.test(play({ x: 0.5, y: 0.5 }).edits.sh));
});

test('même réglage, même jeu ; mesures ternaires : motifs de la mesure', () => {
  assert.deepEqual(play({ x: 0.55, y: 0.4 }), play({ x: 0.55, y: 0.4 }));
  const p = D.play({ drummer: 'leo', x: 0.5, y: 0.5, kit: KIT, spb: 12, meter: SS.DRUM_PATTERNS_METER['6/8'] });
  assert.equal(p.edits.K.length, 24);
  assert.ok(SS.DRUM_PATTERNS_METER['6/8'].some((m) => m.name === p.base));
});

test('5/4 : six motifs de 20 pas, le batteur les joue sans les couper', () => {
  const pats = SS.DRUM_PATTERNS_METER['5/4'];
  assert.equal(pats.length, 6);
  for (const m of pats) for (const [k, l] of Object.entries(m.lanes)) assert.match(l, /^[xo.r-]{20}$/, `${m.id} ${k}`);
  for (const [x, y] of [[0.1, 0.1], [0.5, 0.5], [0.9, 0.9]]) {
    const p = D.play({ drummer: 'leo', x, y, kit: KIT, spb: 20, meter: pats });
    assert.ok(p.edits.K.length % 20 === 0 && /[xo]/.test(Object.values(p.edits).join('')), `${x}/${y}`);
  }
});

test('suivre la chanson : intro douce, refrain fort', () => {
  assert.ok(D.follow('intro').y < D.follow('verse').y && D.follow('verse').y < D.follow('chorus').y);
  assert.ok(D.follow('bridge').x < D.follow('chorus').x);
  assert.ok(D.describe(0.1, 0.9).c === 'très simple' && D.describe(0.1, 0.9).f === 'à fond');
});
