// Variations d'une scène (js/scenevary.js) : intentions, motifs différents de la scène, graine reproductible.
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../js/scenevary.js');
const V = SS.sceneVary;

const ins = [
  { key: 'drums', kind: 'drums', cur: 'pop', energy: 2, options: [
    { id: 'pop', name: 'Pop', energy: 2 }, { id: 'funk', name: 'Funk', energy: 3 }, { id: 'half', name: 'Demi-temps', energy: 1 }, { id: 'rock', name: 'Rock', energy: 2 },
  ] },
  { key: 'bass', kind: 'bass', cur: '8', options: [
    { id: '8', name: 'Croches', fam: 'regul' }, { id: 'sync', name: 'Syncopée', fam: 'synco' }, { id: 'whole', name: 'Rondes', fam: 'tenue' }, { id: 'walking', name: 'Walking', fam: 'ligne' },
  ] },
  { key: 'pad', kind: 'chords', cur: 'sustain', voicing: 'close', options: [
    { id: 'sustain', name: 'Tenue', fam: 'tenue' }, { id: 'pulse8', name: 'Croches', fam: 'rythme' }, { id: 'float', name: 'Flotte', fam: 'mouv' },
  ] },
];

test('trois variantes, chacune avec un changement, jamais le motif joué', () => {
  const vs = V.propose(ins, { seed: 7 });
  assert.strictEqual(vs.length, 3);
  const sigs = new Set();
  vs.forEach((v) => {
    assert.ok(v.changes.length > 0);
    v.changes.forEach((c) => {
      const m = ins.find((x) => x.key === c.key);
      assert.ok(c.to !== m.cur || c.voicing, `${v.intent} ${c.key}`);
    });
    sigs.add(JSON.stringify(v.changes));
  });
  assert.strictEqual(sigs.size, 3);
});

test('les intentions choisissent les bons motifs', () => {
  const [light] = V.propose(ins, { intents: ['light'], count: 1 });
  const by = (k) => light.changes.find((c) => c.key === k);
  assert.strictEqual(by('drums').to, 'half');
  assert.strictEqual(by('bass').to, 'whole');
  assert.strictEqual(by('pad').voicing, 'open');
  const [groove] = V.propose(ins, { intents: ['groove'], count: 1 });
  assert.strictEqual(groove.changes.find((c) => c.key === 'drums').to, 'funk');
  assert.strictEqual(groove.changes.find((c) => c.key === 'bass').to, 'sync');
  assert.strictEqual(groove.changes.find((c) => c.key === 'pad').to, 'pulse8');
  const [move] = V.propose(ins, { intents: ['move'], count: 1 });
  assert.strictEqual(move.changes.find((c) => c.key === 'drums').to, 'rock'); // même énergie
});

test('même graine, mêmes variantes ; un musicien sans autre motif ne change pas', () => {
  assert.deepStrictEqual(V.propose(ins, { seed: 3 }), V.propose(ins, { seed: 3 }));
  const solo = [{ key: 'b', kind: 'bass', cur: '8', options: [{ id: '8', fam: 'regul' }] }];
  assert.deepStrictEqual(V.propose(solo, { seed: 1 }), []);
});

test('batterie : règles d’énergie', () => {
  assert.ok(V.drumOk('groove', 3, 3));
  assert.ok(!V.drumOk('groove', 2, 2));
  assert.ok(V.drumOk('light', 1, 1));
  assert.ok(!V.drumOk('light', 3, 2));
  assert.ok(V.drumOk('move', 2, null));
});
