/*
 * Paroles (js/lyrics.js, dictionnaire js/rimes.js) : rimes, syllabes, phrases de la mélodie, « Caler », syllabes
 * posées sous les notes, et leur passage par SS.bandSong.build (option lyrics).
 *   node --test tests/lyrics.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['dirt.js', 'dirt-tuning.js', 'sounds.js', 'harmony.js', 'project.js', 'band-presets.js', 'band-songs.js', 'drum-patterns.js', 'arp.js', 'motifs.js', 'melody.js', 'rimes.js', 'lyrics.js', 'bandsong.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const L = SS.lyrics;

const VERS = ['Je marche seul dans la ville endormie', 'Les néons pleurent sur le trottoir', 'Ton visage revient sans un bruit', 'Comme un phare au fond du soir'];
/** Une phrase de n notes d'une croche (2 pas), la dernière d'une noire, puis une demi-mesure de silence. */
const phrase = (at, n, p0 = 60) => Array.from({ length: n }, (_, i) => ({ step: at + i * 2, len: i === n - 1 ? 4 : 2, notes: [p0 + (i % 5)], vel: 0.8 }));
const MEL = [...phrase(0, 8), ...phrase(32, 8), ...phrase(64, 8), ...phrase(96, 8)];

test('rimes : le son de la rime vient du dictionnaire, puis de l’orthographe', () => {
  assert.equal(L.rimeOf('soir').key, L.rimeOf('trottoir').key);
  assert.equal(L.rimeOf('nuit').key, L.rimeOf('endormie').key);
  assert.notEqual(L.rimeOf('soir').key, L.rimeOf('nuit').key);
  assert.equal(L.rimeOf('soirs').key, L.rimeOf('soir').key, 'pluriel');
  assert.equal(L.rimeOf('Kingstonne').known, false);
  const r = L.rhymes('soir', { max: 40 }).map((x) => x.word);
  assert.ok(r.includes('espoir') && r.includes('miroir'));
  assert.ok(!r.includes('soir') && !r.includes('soirs'), 'ni le mot ni son pluriel');
  const rich = L.rhymes('soir', { max: 400 });
  assert.ok(rich[0].riche, 'les rimes riches d’abord');
  assert.ok(rich.findIndex((x) => !x.riche) > 0 && rich.slice(rich.findIndex((x) => !x.riche)).every((x) => !x.riche));
});

test('lettres de rime : ABAB, un vers isolé, un vers vide', () => {
  assert.deepEqual(L.scheme(VERS), ['A', 'B', 'A', 'B']);
  assert.deepEqual(L.scheme(['Il fait nuit', 'Je chante', '']), ['·', '·', '']);
});

test('syllabes : e muets parlés ou chantés', () => {
  assert.equal(L.scan(VERS[2]).count, 8); // vi-sa(ge)
  assert.equal(L.scan(VERS[2], { sung: true }).count, 9); // vi-sa-ge
  assert.equal(L.scan(VERS[3], { sung: true }).count, 7, 'un e muet devant une voyelle reste élidé');
  assert.equal(L.scan('').count, 0);
});

test('phrases : un silence d’une croche après au moins une mesure ; une levée reste dans la dernière phrase', () => {
  assert.deepEqual(L.phrases(MEL).map((p) => p.length), [8, 8, 8, 8]);
  const tail = [...MEL, { step: 126, len: 1, notes: [62], vel: 0.7 }];
  assert.deepEqual(L.phrases(tail).map((p) => p.length), [8, 8, 8, 9]);
  const a = L.analyse(VERS, MEL);
  assert.deepEqual(a.lines.map((x) => [x.count, x.notes]), [[9, 8], [8, 8], [8, 8], [7, 8]]);
});

test('Caler : la phrase prend une note par syllabe, les autres phrases ne bougent pas', () => {
  for (const [i, n] of [[0, 9], [3, 7], [1, 11], [2, 3]]) {
    const r = L.fit(MEL, i, n);
    assert.ok(r.ok, `phrase ${i} → ${n}`);
    const ph = L.phrases(r.events);
    assert.equal(ph[i].length, n);
    ph.forEach((p, j) => j !== i && assert.equal(p.length, 8));
    // la phrase garde son début et sa fin
    const before = L.phrases(MEL)[i].map((k) => MEL[k]);
    const after = ph[i].map((k) => r.events[k]);
    assert.equal(after[0].step, before[0].step);
    const end = (l) => l[l.length - 1].step + l[l.length - 1].len;
    assert.equal(end(after), end(before));
    assert.deepEqual(after[after.length - 1].notes, before[before.length - 1].notes, 'la note finale reste');
  }
  // plus aucune note à couper : ok faux
  const short = [{ step: 0, len: 1, notes: [60], vel: 1 }, { step: 1, len: 1, notes: [62], vel: 1 }, { step: 2, len: 1, notes: [64], vel: 1 }];
  assert.equal(L.fit(short, 0, 5).ok, false);
});

test('les syllabes sont posées sous les notes, vers par vers', () => {
  const ev = L.apply(MEL, VERS);
  const ph = L.phrases(ev);
  assert.equal(ev[ph[1][0]].lyric, 'Les');
  assert.equal(ev[ph[1][7]].lyric, 'toir');
  assert.equal(ev[ph[3][6]].lyric, 'soir');
  assert.equal(ev[ph[3][7]].lyric, undefined, 'note sans syllabe');
  assert.equal(L.apply(ev, []).filter((e) => e.lyric).length, 0, 'sans vers, plus de paroles');
});

test('bandSong.build : les paroles d’une section vont sous les notes de la première piste chantante', () => {
  const spec = { key: 'A minor', groove: 'synthpop', form: 'a b', sections: { a: { bars: 8, chords: 'i | VI | III | VII', lead: 'verse' }, b: { bars: 8, chords: 'i | VI | III | VII', lead: 'verse' } } };
  const tr = [{ id: 'bass', type: 'instrument', category: 'mono', band: { key: 'bass' } }, { id: 'lead', type: 'instrument', category: 'mono', band: { key: 'lead' } }];
  const s0 = SS.bandSong.build(spec, 'test', tr);
  const s = SS.bandSong.build(spec, 'test', tr, { lyrics: { a: { lines: VERS } } });
  assert.equal(s.scenes[0].lyricTrack, 'lead');
  const a = s.scenes[0].data.lead.events;
  assert.ok(a.filter((e) => e.lyric).length >= 15, 'des syllabes sous les notes');
  assert.equal(a.find((e) => e.lyric).lyric, 'Je');
  assert.ok(!s.scenes[1].data.lead.events.some((e) => e.lyric), 'la section b n’a pas de paroles');
  // mêmes notes qu'avant
  assert.deepEqual(a.map(({ step, len, notes }) => [step, len, notes]), s0.scenes[0].data.lead.events.slice().sort((x, y) => x.step - y.step).map(({ step, len, notes }) => [step, len, notes]));
  assert.ok(!s.scenes[0].data.bass.events.some((e) => e.lyric));
});

test('le format garde une syllabe courte sur une note', () => {
  const ev = { step: 0, len: 2, notes: [60], vel: 1, lyric: 'soir' };
  assert.equal(SS.cleanLyric(ev).lyric, 'soir');
  assert.equal(SS.cleanLyric({ lyric: '  ' }).lyric, undefined);
  assert.equal(SS.cleanLyric({ lyric: 'x'.repeat(80) }).lyric.length, 40);
});
