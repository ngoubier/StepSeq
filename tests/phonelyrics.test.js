/*
 * Paroles du téléphone (js/phonelyrics.js) : vers par scène, mélodie créée sur les vers, « Caler », ordinateur.
 *   node --test tests/phonelyrics.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'modulation.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'phonesounds.js', 'phonesd.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'rimes.js', 'lyrics.js', 'phonelyrics.js', 'phonesong.js', 'phonepc.js', 'phonereprise.js', 'midi-file.js', 'midi.js', 'phonemidi.js', 'rhythmwheel.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const W = SS.phoneLyrics;
const copy = (x) => JSON.parse(JSON.stringify(x));
const LINES = ['La ville dort sous la lumière', 'On roule encore jusqu’au matin', 'Tes yeux dessinent la frontière', 'Et moi je garde le chemin'];
const song = (more = {}) => {
  const r = P.fresh(more.style);
  P.addPlayer(r, 'solo');
  return P.clean({ ...r, lyrics: { verse: { lines: LINES } }, ...more });
};
const proj = (r) => P.build(r, { id: 'abcd1234', title: 'Essai' });
const tell = (r, sc = 'verse') => W.rows(r, sc, proj(r)).rows.map((x) => `${x.letter}${x.count}/${x.notes}`);

test('les vers vont avec la scène, comptés et rimés sans mélodie', () => {
  const r = song();
  assert.deepEqual(tell(r), ['A7/null', 'B8/null', 'A7/null', 'B7/null']); // le Soliste se tait au couplet
  const p = proj(r);
  assert.deepEqual(P.sceneIn(p, 'verse').lyrics, { lines: LINES });
  assert.equal(P.sceneIn(p, 'chorus').lyrics, undefined);
  W.set(r, 'verse', { lines: ['', ' '] });
  assert.equal(r.lyrics, undefined);
  assert.equal(P.clean({ ...copy(r), lyrics: { verse: { lines: 'x' }, rien: { lines: LINES }, chorus: { lines: [] } } }).lyrics, undefined);
});

test('créer la mélodie : une note par syllabe, dans la gamme, la syllabe sous chaque note', () => {
  const r = song();
  assert.equal(W.sing(r, 'verse'), '');
  assert.deepEqual(tell(r), ['A7/7', 'B8/8', 'A7/7', 'B7/7']);
  const sc = P.sceneIn(proj(r), 'verse');
  const ev = sc.data[sc.lyrics.track].events;
  assert.equal(ev.length, 29);
  assert.ok(ev.every((e) => e.lyric && e.notes.length === 1));
  assert.deepEqual(ev.slice(7, 10).map((e) => e.lyric), ['On', 'rou', 'l(e)‿en']);
  assert.ok(ev.filter((e) => P.scalePcs(r).includes(e.notes[0] % 12)).length >= 27, 'dans la gamme, aux emprunts près');
  const first = JSON.stringify(r.edits.verse.solo.abs);
  W.sing(r, 'verse', { again: true });
  assert.notEqual(JSON.stringify(r.edits.verse.solo.abs), first);
  assert.deepEqual(P.clean(copy(r)), P.clean(copy(P.clean(copy(r)))));
});

test('toutes les mesures, tous les modes, tous les styles : autant de notes que de syllabes', () => {
  const bad = [];
  const check = (more, name) => {
    const r = song(more);
    const msg = W.sing(r, 'verse');
    if (msg || tell(r).some((x) => x.slice(1).split('/')[0] !== x.split('/')[1])) bad.push(`${name} : ${msg || tell(r)}`);
  };
  P.METERS.forEach((meter) => ['major', 'minor', 'dorian', 'mixolydian'].forEach((mode) => check({ meter, mode, tonic: 3 }, `${meter} ${mode}`)));
  P.STYLES.forEach((s) => check({ style: s.id }, s.id));
  P.palette(song()).forEach((c) => check({ chords: { verse: [c.tok, 'V'] } }, c.tok));
  P.palette(song({ mode: 'minor' })).forEach((c) => check({ mode: 'minor', chords: { verse: [c.tok, 'i'] }, chordLen: { verse: [0.5, 0.5] } }, 'mineur ' + c.tok));
  assert.deepEqual(bad, []);
});

test('le nombre de vers et la longueur de la scène', () => {
  const of = (n, bars) => {
    const r = song({ lyrics: { verse: { lines: Array.from({ length: n }, (_, i) => LINES[i % 4]) } }, bars: { verse: bars } });
    return [W.sing(r, 'verse'), r];
  };
  [[1, 8], [2, 8], [3, 8], [5, 8], [8, 8], [4, 4], [1, 1], [16, 16]].forEach(([n, bars]) => {
    const [msg, r] = of(n, bars);
    assert.equal(msg, '', `${n} vers, ${bars} mesures`);
    assert.ok(tell(r).every((x) => x.slice(1).split('/')[0] === x.split('/')[1]), `${n} vers, ${bars} mesures : ${tell(r)}`);
  });
  assert.equal(of(5, 4)[0], '4 vers au plus pour 4 mesures');
  assert.equal(W.sing(song({ lyrics: undefined }), 'verse'), 'Écris d’abord un vers');
});

test('caler : un vers réécrit, sa phrase prend une note par syllabe, les autres ne bougent pas', () => {
  const r = song();
  W.sing(r, 'verse');
  const lines = [...LINES.slice(0, 3), 'Et moi je garde encore le chemin'];
  W.set(r, 'verse', { lines });
  assert.equal(tell(r)[3], 'B9/7');
  assert.ok(W.fit(r, 'verse', 3, proj(r)));
  assert.deepEqual(tell(r), ['A7/7', 'B8/8', 'A7/7', 'B9/9']);
  // le thème du modèle, au refrain : Caler en fait des notes écrites
  W.set(r, 'chorus', { lines: [LINES[0]] });
  assert.ok(W.rows(r, 'chorus', proj(r)).rows[0].notes > 7);
  W.fit(r, 'chorus', 0, proj(r));
  assert.equal(tell(r, 'chorus')[0], '·7/7');
});

test('pendant l’écoute : le vers, la syllabe, et où elle s’écrit', () => {
  const r = song();
  W.sing(r, 'verse');
  const R = W.rows(r, 'verse', proj(r));
  const e = R.events[9];
  assert.deepEqual([W.at(R, e.step).line, W.at(R, e.step).syl], [1, 2]);
  const cut = (i) => {
    const ends = W.cuts(LINES[i], R.rows[i].syllables);
    return ends.map((x, k) => LINES[i].slice(k ? ends[k - 1] : 0, x)).join('|');
  };
  assert.equal(cut(1), 'On| rou|le en|core| jusq|u’au| ma|tin');
  ['L’été s’en va, déjà !', 'Aujourd’hui peut-être', 'Œil pour œil, 2 cœurs'].forEach((l) => assert.ok(W.cuts(l, SS.lyrics.scan(l).syllables), l));
});

test('rimes : avec quel mot, et comment le mot entre dans le vers', () => {
  assert.equal(W.rhymeWith(LINES.slice(0, 2).concat(''), 2)[0], 'lumière');
  assert.equal(W.rhymeWith([LINES[0], ''], 1)[0], 'lumière');
  assert.equal(W.putRhyme('Tes yeux dessinent la', 'frontière'), 'Tes yeux dessinent la frontière');
  assert.equal(W.putRhyme('Tes yeux dessinent la frontière', 'rivière'), 'Tes yeux dessinent la rivière');
  assert.equal(W.putRhyme('Je vois la riv', 'rivière'), 'Je vois la rivière');
  assert.equal(W.putRhyme('Sous l’', 'hiver'), 'Sous l’hiver');
});

test('dupliquer, retirer le Soliste, changer de mesure', () => {
  const r = song();
  W.sing(r, 'verse');
  P.duplicateScene(r, r.scenes.indexOf('verse'));
  W.set(r, 'verse2', { lines: ['Autre couplet'] });
  assert.deepEqual([r.lyrics.verse.lines.length, r.lyrics.verse2.lines.length, r.lyrics.verse2.every], [4, 1, r.lyrics.verse.every]);
  P.setMeter(r, '3/4');
  assert.equal(W.everyOf(r, 'verse'), 0);
  assert.equal(tell(r).length, 4);
  P.removePlayer(r, 'solo');
  const p = proj(P.clean(copy(r)));
  assert.deepEqual(P.sceneIn(p, 'verse').lyrics, { lines: LINES });
});

test('l’ordinateur lit les vers, les change ; le téléphone les retrouve et garde sa mélodie', () => {
  const r = song();
  W.sing(r, 'verse');
  const d = JSON.parse(SS.serialize(P.pack(r, { id: 'abcd1234', title: 'Essai' })));
  const p = SS.normalizeProject(copy(d));
  const sc = P.sceneIn(p, 'verse');
  assert.equal(sc.lyrics.every, 32);
  assert.equal(P.fromProject(JSON.parse(SS.serialize(p))).phone, true);
  // un vers changé dans le tiroir Paroles : mêmes notes, autres syllabes
  sc.lyrics.lines[0] = 'Paris s’endort sous la lumière';
  sc.data[sc.lyrics.track].events = SS.lyrics.apply(sc.data[sc.lyrics.track].events, sc.lyrics.lines, { spb: 16, every: 32 });
  SS.loadScene(p, p.current, { commit: false });
  const back = P.fromProject(JSON.parse(SS.serialize(p)));
  assert.equal(back.recipe.lyrics.verse.lines[0], 'Paris s’endort sous la lumière');
  assert.deepEqual([back.recipe.lyrics.verse.by, back.recipe.edits.verse.solo], ['solo', r.edits.verse.solo]);
  // des vers effacés au téléphone le sont aussi dans la chanson
  const q = copy(back.recipe);
  W.set(q, 'verse', { lines: [] });
  const out = P.sceneIn(proj(P.clean(q)), 'verse');
  assert.ok(!out.lyrics && !Object.values(out.data).some((x) => (x.events || []).some((e) => e.lyric)));
  // et gardés quand on n'y touche pas
  assert.equal(P.sceneIn(proj(P.clean(copy(back.recipe))), 'verse').lyrics.lines[0], 'Paris s’endort sous la lumière');
});
