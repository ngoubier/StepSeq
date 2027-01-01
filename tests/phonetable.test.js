/*
 * Onglet Scènes du téléphone (js/phonetable.js) : les notes d'une partie pour son petit dessin.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesong.js', 'phonepc.js', 'phonetable.js'].forEach((f) => require('../js/' + f));
const P = globalThis.SS.phoneSong;
const points = globalThis.SS.phoneTable.points;

test('dessin : tout tient dans la case, le grave en bas, rien quand la piste se tait', () => {
  const r = P.fresh();
  P.addPlayer(r, 'pad');
  const proj = P.build(r);
  P.players(r).forEach((m) => P.sceneTypes(r).forEach((sc) => {
    const l = points(proj, m.id, sc);
    assert.equal(l.length > 0, P.partLabel(r, m.id, sc).plays, `${m.id} ${sc}`);
    assert.ok(l.every(([x, w, y]) => x >= 0 && w > 0 && x + w <= 1.001 && y >= 0 && y <= 1));
  }));
  // batterie : grosse caisse en bas, caisse claire au milieu, charleston en haut
  assert.deepEqual([...new Set(points(proj, 'drums', 'verse').map((p) => p[2]))].sort(), [0, 0.5, 1]);
});

test('dessin : une Nappe avec Flanger (deux pistes) ne compte qu’une fois ; une scène d’une mesure remplit la case', () => {
  const r = P.fresh();
  P.addPlayer(r, 'pad');
  const n = points(P.build(r), 'pad', 'verse').length;
  P.setFlanger(r, 'pad', 'verse', 'mid');
  assert.equal(points(P.build(r), 'pad', 'verse').length, n);
  P.setBars(r, 'verse', 1);
  assert.ok(Math.max(...points(P.build(r), 'bass', 'verse').map(([x, w]) => x + w)) > 0.8);
});
