/*
 * Une chanson avec ses sons (js/songsounds.js) : les sons de « Mes sons » d'une chanson, le zip d'une chanson,
 * Retrouver… (rebrancher un son absent).
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

globalThis.window = globalThis;
const load = (f) => (0, eval)(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'));
load('songsounds.js');
const SD = SS.songSounds;

const P = () => ({
  tracks: [
    { name: 'Boucle', sampler: { src: { lib: 'user', key: 'aaaa1111bbbb', name: 'Ma boucle.wav' } } },
    { name: 'Kit', sampler: { src: { lib: 'user', key: 'cccc2222dddd', name: 'Kit.wav' } } },
    { name: 'Disco', sampler: { src: { lib: 'depart', id: 'ch_disco' } } },
    { name: 'Batterie', source: 'user', bank: 'aaaa1111bbbb', sampleName: 'kick.wav' },
  ],
  scenes: [],
});

test('les sons de Mes sons d’une chanson, une fois chacun, avec leurs pistes', () => {
  const l = SD.soundsOf(P());
  assert.deepEqual(l.map((x) => [x.key, x.name, x.tracks.join('+')]), [['aaaa1111bbbb', 'Ma boucle.wav', 'Boucle+Batterie'], ['cccc2222dddd', 'Kit.wav', 'Kit']]);
  assert.deepEqual(SD.soundsOf({ tracks: [] }), []);
});

test('zip d’une chanson avec ses sons, Retrouver… rebranche toutes les pistes', () => {
  assert.ok(SD.isSongZip(['chanson.stepseq.json', 'sons.json', 'sons/aaaa']));
  assert.ok(SD.isSongZip(['sons.json', 'sons/aaaa']), 'sons seuls (Drive)');
  assert.ok(!SD.isSongZip(['Kit/kick.wav', 'Kit/snare.wav']), 'un kit');
  const p = P();
  assert.equal(SD.relinkProject(p, 'aaaa1111bbbb', { key: 'eeee3333ffff', name: 'Ma boucle (2).wav' }), 2);
  assert.deepEqual(p.tracks[0].sampler.src, { lib: 'user', key: 'eeee3333ffff', name: 'Ma boucle (2).wav' });
  assert.equal(p.tracks[3].bank, 'eeee3333ffff');
  assert.equal(p.tracks[1].sampler.src.key, 'cccc2222dddd');
});
