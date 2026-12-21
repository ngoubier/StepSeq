/*
 * Mise à jour de la Grille depuis l'Assistant : réglages de scène posés à la main reportés (js/gridsync.js, carryScenes).
 *   node --test tests/gridsync.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['sounds', 'harmony', 'project', 'melody', 'rimes', 'lyrics', 'gridsync'].forEach((f) => require(`../js/${f}.js`));
const G = globalThis.SS.gridSync;

const ev = (n) => Array.from({ length: n }, (_, i) => ({ step: i * 4, len: 4, notes: [60 + i], vel: 0.8 }));
/** Avant : k (batterie, gardée), m (mélodie de l'assistant, régénérée en m2), h (ajoutée à la main), x (retirée). */
function setup() {
  const old = {
    tracks: [{ id: 'k', band: { col: 'kick' } }, { id: 'm', band: { col: 'mel' } }, { id: 'h' }, { id: 'x', band: { col: 'pad' } }],
    scenes: [
      { id: 'a', name: 'Couplet', data: {} },
      { id: 'b', name: 'Refrain', data: {}, mute: { k: true, m: true, x: true }, tempo: 95, energy: 5, tension: 2, looper: { set: 'x', layers: [{ name: 'Basse', src: 'bass', tracks: ['h'] }, { name: 'Nappe', src: 'pad', tracks: ['x'] }] } },
    ],
    song: [{ scene: 'a', repeat: 1 }, { scene: 'b', repeat: 2 }, { scene: 'a', repeat: 1 }],
  };
  const p = {
    timeSig: [4, 4],
    tracks: [{ id: 'k' }, { id: 'm2' }, { id: 'h' }],
    scenes: [{ id: 'A', name: 'Couplet', data: { m2: { events: ev(4) } } }, { id: 'B', name: 'Refrain', data: { m2: { events: ev(4) } } }],
    song: [{ scene: 'A', repeat: 1 }, { scene: 'B', repeat: 1 }, { scene: 'A', repeat: 1 }],
  };
  const idOf = (id) => ({ k: 'k', m: 'm2', h: 'h' })[id] || null;
  return { old, p, idOf };
}

test('pistes muettes, tempo, énergie, tension et couches du Looper suivent leur scène', () => {
  const { old, p, idOf } = setup();
  G.carryScenes(p, old, idOf);
  const [a, b] = p.scenes;
  assert.deepEqual(b.mute, { k: true, m2: true });
  assert.deepEqual([b.tempo, b.energy, b.tension], [95, 5, 2]);
  assert.deepEqual(b.looper, { set: 'x', layers: [{ name: 'Basse', src: 'bass', tracks: ['h'] }] });
  assert.deepEqual(Object.keys(a).sort(), ['data', 'id', 'name'], 'rien ne passe à une autre scène');
});

test('passage de film : ses valeurs viennent du film, sauf celles changées dans la Grille', () => {
  const { old, p, idOf } = setup();
  old.scenes[1].film = { emo: 'peur', ene: 5, ten: 4 };
  p.scenes[1] = { ...p.scenes[1], film: { emo: 'peur', ene: 3, ten: 3 }, energy: 3, tension: 3, tempo: 80 };
  G.carryScenes(p, old, idOf);
  assert.deepEqual([p.scenes[1].energy, p.scenes[1].tension, p.scenes[1].tempo], [3, 2, 80]);
});

test('paroles : écrites dans la Grille, elles restent et se posent sur la nouvelle mélodie', () => {
  const { old, p, idOf } = setup();
  old.scenes[1].lyrics = { lines: ['Je marche encore'], track: 'm' };
  G.carryScenes(p, old, idOf);
  const sc = p.scenes[1];
  assert.equal(sc.lyrics.track, 'm2');
  assert.ok(sc.data.m2.events.some((e) => e.lyric), 'syllabes posées');
});

test('paroles de l’Assistant : effacées dans l’Assistant, elles ne reviennent pas ; changées, les nouvelles restent', () => {
  let s = setup();
  s.old.scenes[1].lyrics = { lines: ['Ancien vers'], wiz: true, track: 'm' };
  G.carryScenes(s.p, s.old, s.idOf);
  assert.equal(s.p.scenes[1].lyrics, undefined);
  s = setup();
  s.old.scenes[1].lyrics = { lines: ['Ancien vers'], wiz: true, track: 'm' };
  s.p.scenes[1].lyrics = { lines: ['Nouveau vers'], wiz: true, track: 'm2' };
  G.carryScenes(s.p, s.old, s.idOf);
  assert.deepEqual(s.p.scenes[1].lyrics.lines, ['Nouveau vers']);
});

test('automation par temps : celle d’une piste gardée, ou dessinée à la main, suit le même passage de la scène', () => {
  const { old, p, idOf } = setup();
  old.song[2].bauto = { k: { vol: [{ 0: 0.5 }] } }; // second Couplet
  old.song[1].bauto = { m: { vol: [{ 0: 0.2 }, { 0: 0.9 }] }, x: { vol: [{ 0: 0.1 }] } };
  old.tracks[1].band.bsig = 'autre'; // dessinée depuis la création
  p.song[1].bauto = { m2: { vol: [{ 0: 0.7 }] } };
  G.carryScenes(p, old, idOf);
  assert.equal(p.song[0].bauto, undefined);
  assert.deepEqual(p.song[2].bauto, { k: { vol: [{ 0: 0.5 }] } });
  assert.deepEqual(p.song[1].bauto, { m2: { vol: [{ 0: 0.2 }] } }, 'une seule répétition dans le nouvel arrangement');
});

test('automation de l’Assistant pas retouchée : la nouvelle la remplace, même si elle est vide', () => {
  const { old, p, idOf } = setup();
  old.song[1].bauto = { m: { vol: [{ 0: 0.2 }] } };
  old.tracks[1].band.bsig = G.beatSig(old.song, 'm');
  G.carryScenes(p, old, idOf);
  assert.equal(p.song[1].bauto, undefined);
});
