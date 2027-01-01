/*
 * Envoyer une chanson vers le Looper ou la Session jam (js/songsend.js).
 *   node --test tests/songsend.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'vsco.js', 'libre.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'phonesong.js', 'chords.js', 'jam.js', 'looper.js', 'songsend.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const S = SS.songSend;

function song() {
  const r = P.fresh();
  r.scenes = ['intro', 'verse', 'chorus', 'bridge', 'outro'];
  const p = P.build(P.clean(r), { id: 'abcd1234', title: 'Nuit claire' });
  return JSON.parse(SS.serialize(p));
}

test('vers le Looper : une boucle par scène, 4 au plus, chacune avec ses pistes', () => {
  const data = song();
  const before = JSON.stringify(data);
  const scenes = S.scenesOf(data);
  assert.equal(scenes.length, 5);
  const p = SS.normalizeProject(S.looperProject(data, scenes.map((s) => s.id), data.title));
  assert.equal(JSON.stringify(data), before, 'la chanson d’origine n’est pas modifiée');
  assert.equal(p.title, 'Nuit claire · Looper');
  assert.equal(p.scenes.length, SS.looper.MAX_LOOPS);
  assert.notEqual(p.id, 'abcd1234');
  const ids = p.scenes.map((sc) => sc.looper.layers.flatMap((l) => l.tracks));
  assert.ok(ids.every((x) => x.length));
  assert.equal(new Set(ids.flat()).size, ids.flat().length, 'aucune piste partagée entre deux boucles');
  assert.deepEqual([...new Set(p.scenes.map((sc) => sc.looper.set))], ['Looper']);
  const verse = p.scenes[1];
  assert.equal(verse.bars, scenes[1].bars);
  assert.ok(verse.looper.layers.some((l) => l.src === 'drums') && verse.looper.layers.some((l) => l.src === 'bass'));
  verse.looper.layers.flatMap((l) => l.tracks).forEach((id) => assert.ok(verse.data[id], 'notes de la couche dans sa boucle'));
});

test('vers la Session jam : tempo, tonalité et une grille par partie', () => {
  const data = song();
  const { recipe } = P.fromProject(data);
  const j = S.jamFromRecipe(recipe, data.title);
  assert.equal(j.tempo, recipe.tempo);
  assert.deepEqual(j.parts.map((x) => x.id), ['verse', 'chorus', 'bridge', 'intro']);
  assert.equal(j.parts[0].grid.length, P.barsOf('verse', recipe));
  assert.ok(j.parts.every((x) => x.grid.every((b) => b.length && b[0].at === 0)));
});

test('du Looper à la jam : accords lus dans les couches, mesures de la boucle répétées', () => {
  const data = song();
  const scenes = S.scenesOf(data);
  const loop = JSON.parse(SS.serialize(SS.normalizeProject(S.looperProject(data, [scenes[1].id, scenes[2].id], data.title))));
  const j = S.jamFromLooper(loop);
  assert.deepEqual(j.parts.map((x) => x.id), ['verse', 'chorus']);
  assert.equal(j.picks.drums.on, false, 'la batterie du groupe se tait : la couche joue');
  assert.equal(j.parts[0].grid.length, scenes[1].bars);
  assert.ok(j.layers.length);
  const d = { steps: Array.from({ length: 32 }, (_, i) => (i === 16 ? 1 : 0)) };
  assert.equal(S.slice(d, 32, 1, true).steps[0], 1);
  assert.equal(S.slice(d, 32, 2, true).steps[0], 0);
  assert.deepEqual(S.slice({ events: [{ step: 20, notes: [60], len: 2 }] }, 32, 3, false).events.map((e) => e.step), [4]);
});
