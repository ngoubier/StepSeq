/* js/phonefinish.js : la finition d'une chanson du téléphone (recette, Master, extrait écouté, recherche du gain). */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesounds.js', 'phonefinish.js', 'phonesong.js', 'phonepc.js', 'render.js', 'phonehist.js'].forEach((f) => require('../js/' + f));
const P = SS.phoneSong;
const F = SS.phoneFinish;
const base = { id: 'x', title: 'x' };

test('recette : la finition est gardée, une valeur abîmée est retirée', () => {
  const r = P.fresh('pop');
  assert.ok(!('finish' in P.clean(r)));
  assert.deepEqual(P.clean({ ...r, finish: { k: 'puissant', drive: 99.123, key: 'abc', x: 1 } }).finish, { k: 'puissant', drive: 24, key: 'abc' });
  for (const bad of [{ k: 'fort', drive: 3 }, { k: 'doux' }, 'doux', null]) assert.ok(!('finish' in P.clean({ ...r, finish: bad })));
});

test('empreinte : elle change avec la chanson, pas avec la finition ni les paroles', () => {
  const r = P.fresh('pop');
  const key = F.keyOf(r);
  assert.equal(F.keyOf({ ...r, finish: { k: 'doux', drive: 3, key } }), key);
  assert.equal(F.keyOf(JSON.parse(JSON.stringify(r))), key);
  P.setMixer(r, 'bass', { db: -4 });
  assert.notEqual(F.keyOf(r), key);
});

test('chanson : le Master prend la finition ; sans elle, rien ne change', () => {
  const r = P.fresh('pop');
  const plain = P.build(r, base).master;
  const m = P.build({ ...r, finish: { k: 'puissant', drive: 14.2, key: '' } }, base).master;
  assert.equal(m.mastering.drive, 14.2);
  assert.equal(m.mastering.ceiling, -1);
  assert.ok(m.mix.eq.low.g > plain.mix.eq.low.g && m.mastering.clip > plain.mastering.clip);
  assert.deepEqual(m.mix.eq.lm, plain.mix.eq.lm);
  assert.deepEqual(F.shape(F.shape(plain, 'doux'), 'doux'), F.shape(plain, 'doux'), 'posée deux fois : la même');
  assert.deepEqual(P.build(r, base).master, plain);
  const back = SS.normalizeProject(JSON.parse(SS.serialize(P.pack({ ...r, finish: { k: 'doux', drive: 5, key: 'k' } }, base))));
  assert.deepEqual(back.phone.finish, { k: 'doux', drive: 5, key: 'k' });
  assert.equal(back.master.mastering.drive, 5);
});

test('volumes visés : la référence du style, jamais sous −14 LUFS pour Équilibré, toujours dans l’ordre', () => {
  for (const st of P.STYLES) {
    const pr = P.build(P.fresh(st.id), base);
    const [a, b, c] = F.KINDS.map((k) => F.target(pr, k.id));
    assert.ok(a < b && b < c && b >= -14 && b <= -12, `${st.id} : ${a} ${b} ${c}`);
  }
});

test('extrait : la scène qui précède et la plus forte, une fois chacune ; une seule scène : elle seule', () => {
  const r = P.fresh('pop');
  const pr = P.build(r, base);
  const ex = F.excerpt(pr, r);
  assert.deepEqual(ex.map((b) => P.typeIn(pr, b.scene)), ['verse', 'chorus']);
  assert.ok(ex.every((b) => b.repeat === 1));
  const one = { ...r, scenes: ['verse'] };
  delete one.reps;
  assert.equal(F.excerpt(P.build(one, base), one).length, 1);
});

test('historique : l’étape porte son nom', () => {
  const H = SS.phoneHist;
  const r = P.fresh('pop');
  const h = H.create(r);
  H.mark(h, { ...r, finish: { k: 'doux', drive: 5, key: '' } });
  assert.equal(h.undo[0].label, 'Finition du son');
});
