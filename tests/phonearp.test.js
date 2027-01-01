/*
 * Arpège du téléphone (js/phonearp.js, js/phonesong.js) : motifs, vitesse, octaves, notes écrites.
 *   node --test tests/phonearp.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesounds.js', 'phonesong.js', 'phonepc.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const A = SS.phoneArp;
const copy = (x) => JSON.parse(JSON.stringify(x));
/** Une chanson du style avec sa piste Arpège. */
const song = (more = {}) => {
  const r = P.fresh(more.style);
  r.mus.arp = { ...r.mus.arp, on: true };
  return P.clean({ ...r, ...more });
};
/** Notes de la piste dans une scène : [[pas, hauteur]]. */
const notes = (r, sec = 'verse', name = 'arp') => {
  const p = P.build(r);
  const ts = p.tracks.filter((t) => t.band && t.band.key === 'arp');
  const t = name === 'arp' ? ts[0] : ts[1];
  return p.scenes.find((s) => s.sec === sec).data[t.id].events.flatMap((e) => e.notes.map((n) => [e.step, n]));
};
const range = (l) => Math.max(...l.map((x) => x[1])) - Math.min(...l.map((x) => x[1]));

test('les motifs proposés tombent juste dans la mesure, avec nom et dessin ; les ★ en font partie', () => {
  ['4/4', '3/4', '5/4', '6/8', '12/8'].forEach((meter) => {
    const all = A.all(meter);
    assert.ok(all.length > 10, `${meter} : ${all.length}`);
    assert.equal(new Set(all).size, all.length);
    all.forEach((id) => assert.ok(A.name(id) !== id && A.svg(id).startsWith('<svg'), id));
    P.STYLES.forEach((s) => ['intro', 'verse', 'chorus', 'bridge', 'outro'].forEach((sc) => {
      const st = A.stars(s.id, sc, meter);
      assert.ok(st.length >= 1 && st.every((id) => all.includes(id)), `${s.id} ${sc} ${meter} : ${st}`);
    }));
  });
  assert.ok(!A.ratesOf('6/8').some(([, l]) => l === 'Triolet'));
});

test('au départ la piste se tait ; ajoutée, elle joue les accords de chaque scène', () => {
  assert.ok(!P.build(P.fresh()).tracks.some((t) => t.band && t.band.key === 'arp'));
  const r = song();
  const first = notes(r).filter(([s]) => s < 16).map(([, n]) => n % 12); // Couplet de Pop rock : C
  assert.ok(first.length >= 4 && first.every((n) => [0, 4, 7].includes(n)), String(first));
  const up = song({ tonic: 2 });
  assert.ok(notes(up).filter(([s]) => s < 16).every(([, n]) => [2, 6, 9].includes(n % 12)), 'suit la tonalité');
});

test('vitesse et octaves : par scène, seulement ce que l’on choisit', () => {
  const r = song();
  const n8 = notes(r).length;
  assert.deepEqual(P.arpOf(r, 'arp', 'verse'), { rate: 0.5, oct: 1 }); // Alberti : écrit note par note, une octave
  P.setArp(r, 'arp', 'verse', { rate: 1 });
  assert.deepEqual(r.arp, { verse: { arp: { rate: 1 } } });
  assert.equal(notes(r).length, n8 * 2);
  P.setArp(r, 'arp', 'verse', { oct: 1 });
  const one = range(notes(r));
  P.setArp(r, 'arp', 'verse', { oct: 3 });
  assert.ok(range(notes(r)) >= one + 12);
  assert.deepEqual(P.clean(copy(r)).arp, { verse: { arp: { rate: 1, oct: 3 } } });
  assert.equal(P.clean({ ...copy(r), arp: { verse: { arp: { rate: 7, oct: 9 }, bass: { rate: 1 } } } }).arp, undefined);
});

test('les octaves s’entendent avec chaque motif', () => {
  A.all('4/4').forEach((id) => {
    const r = song({ parts: { verse: { arp: id } } });
    const of = (oct) => (P.setArp(r, 'arp', 'verse', { rate: 1, oct }), String(notes(r)));
    assert.notEqual(of(1), of(3), id);
  });
});

test('copier et dupliquer emportent motif, vitesse et octaves ; un second Arpège joue à part', () => {
  const r = song({ scenes: ['verse', 'chorus', 'bridge'] });
  P.setPart(r, 'arp', 'verse', 'pulse');
  P.setArp(r, 'arp', 'verse', { rate: 2, oct: 1 });
  P.copyPart(r, 'arp', 'verse', ['bridge']);
  assert.equal(P.partLabel(r, 'arp', 'bridge').id, 'pulse');
  assert.deepEqual(P.arpOf(r, 'arp', 'bridge'), { rate: 2, oct: 1 });
  const i = r.scenes.indexOf('verse');
  P.duplicateScene(r, i);
  const sc = Object.keys(r.arp).find((k) => k !== 'verse' && k !== 'bridge');
  assert.deepEqual(r.arp[sc], r.arp.verse);
  r.mus.arp2 = { on: true };
  const two = P.clean(r);
  assert.notDeepEqual(notes(two, 'verse', 'arp2'), notes(two));
});

test('notes écrites : elles remplacent le motif, 4 par pas au plus', () => {
  const r = song({ edits: { verse: { arp: { abs: [[0, 2, 60, 0.8], [0, 2, 64, 0.8], [0, 2, 67, 0.8], [0, 2, 71, 0.8], [0, 2, 74, 0.8]] } } } });
  assert.equal(r.edits.verse.arp.abs.length, 4);
  assert.deepEqual(notes(r).filter(([s]) => s < 16).map((x) => x[1]), [60, 64, 67, 71]);
});
