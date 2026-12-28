/*
 * Rhythm Wheel (js/rhythmwheel.js) : coups répartis, « Même tour » et « Même pas », pistes écrites, format, retouches.
 *   node --test tests/rhythmwheel.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
globalThis.window = globalThis;
['library.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'looper.js', 'rhythmwheel.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const W = SS.wheel;

function project(id, len = 1) {
  const { state, tempo } = W.model(id);
  const p = SS.newProject();
  p.tracks = [];
  p.tempo = tempo;
  W.build(p, state, { len, color: () => '#ffffff' });
  SS.commitScene(p);
  return { p, state };
}

test('coups répartis régulièrement, le premier sur le 1 : tresillo et cinquillo', () => {
  assert.deepEqual(W.spread(8, 3), [1, 0, 0, 1, 0, 0, 1, 0]);
  assert.equal(W.spread(8, 5).reduce((a, b) => a + b), 5);
  for (let n = 2; n <= 16; n++) for (let k = 0; k <= n; k++) assert.equal(W.spread(n, k).filter(Boolean).length, k);
});

test('Même tour : n temps égaux dans la mesure, quel que soit n', () => {
  for (let n = 2; n <= 16; n++) {
    const a = W.part(1, { n, on: new Array(n).fill(1) }, { ins: 'clave', off: 0 });
    const at = a.steps.flatMap((v, i) => (v ? [i + (a.shf[i] || 0)] : []));
    assert.equal(at.length, n);
    at.forEach((x, k) => assert.ok(Math.abs(x - (k * 16) / n) < 0.006, `${n} temps, coup ${k} : ${x}`));
  }
});

test('2 mesures : un tour de 32 doubles-croches ; la scène s’allonge toute seule', () => {
  const { p, state } = project('bluemonday');
  assert.equal(p.bars, 2);
  assert.equal(W.bars(state), 2);
  assert.ok(p.tracks.every((t) => t.length === 32));
  const kick = p.tracks[0].steps.flatMap((v, i) => (v ? [i] : []));
  assert.deepEqual(kick, [0, 4, 8, 9, 10, 11, 12, 13, 14, 15, 16, 20, 24, 28]);
  assert.deepEqual(p.tracks[2].steps.flatMap((v, i) => (v ? [i] : [])), [4, 12, 20, 28]);
  // une roue de 32 temps en « Même pas » a aussi besoin de deux mesures
  const q = SS.newProject();
  W.build(q, { same: false, wheels: [{ n: 32, on: [1], hands: [{ ins: 'clave', off: 0, vol: 80 }] }] });
  assert.equal(q.bars, 2);
  assert.equal(W.normalize({ same: false, turn: 2, wheels: [{ n: 4, on: [1], hands: [{ ins: 'clave' }] }] }).turn, undefined);
});

test('années 80 : machines d’origine, source du motif dite pour chaque morceau, limites de la roue respectées', () => {
  W.MODELS.filter((m) => m.fam === 'annees80').forEach((m) => assert.ok(m.by && W.SOURCES[m.src], m.id));
  W.MODELS.forEach((m) => {
    const w = m.make();
    assert.ok(w.length <= W.MAX_WHEELS && w.every((x) => x.n <= W.MAX_N), m.id);
  });
  // le rim de « When Doves Cry » est joué 13 demi-tons plus bas ; changer de percussion rend la hauteur normale
  const { p, state } = project('doves');
  const i = p.tracks.findIndex((t) => t.sound === 'rim');
  assert.equal(p.tracks[i].tune, -13);
  state.wheels[1].hands[0].ins = 'clave';
  W.build(p, state);
  assert.equal(p.tracks[i].tune, undefined);
});

test('Même pas : la piste boucle sur le nombre de temps ; l’avance décale l’aiguille', () => {
  const w = { n: 5, on: [2, 0, 1, 0, 0] };
  const a = W.part(0, w, { ins: 'clave', off: 0 });
  assert.equal(a.length, 5);
  assert.deepEqual(a.steps, [1, 0, 0.68, 0, 0]);
  // deux temps d'avance : elle part du 3e temps
  assert.deepEqual(W.part(0, w, { ins: 'clave', off: 2 }).steps, [0.68, 0, 0, 1, 0]);
});

test('une piste par aiguille ; percussions et couleurs différentes ; pistes reprises, retirées, revenues', () => {
  const { p, state } = project('conversation');
  assert.equal(p.tracks.length, 4);
  assert.equal(new Set(p.tracks.map((t) => t.bank)).size, 4);
  const first = p.tracks[0];
  const gone = state.wheels[1].hands[1];
  state.wheels[1].hands.pop();
  assert.deepEqual(W.build(p, state).removed, [gone.track]);
  assert.equal(p.tracks[0], first);
  state.wheels[1].hands.push(gone);
  assert.equal(W.build(p, state).added[0].id, gone.track);
});

test('percussions : chaque banque existe dans la bibliothèque enregistrée', () => {
  const live = JSON.parse(fs.readFileSync(path.join(__dirname, '../samples/live/live.json'), 'utf8'));
  const rec = W.INS.filter((x) => !x.machine);
  rec.forEach((x) => assert.ok(Array.isArray(live[x.bank]), x.bank));
  // un fichier manquant serait une aiguille muette
  rec.forEach((x) => live[x.bank].forEach((f) => assert.ok(fs.existsSync(path.join(__dirname, '../samples/live', f)), f)));
});

test('boîtes à rythmes : chaque son existe sur sa machine ; changer d’instrument change toute la source de la piste', () => {
  require('../js/band-presets.js');
  W.INS.filter((x) => x.machine).forEach((x) => assert.ok(SS.Band.KITS[x.machine].sounds.split(' ').includes(x.sound), x.id));
  const { p, state } = project('entrepot');
  assert.deepEqual([p.tracks[0].source, p.tracks[0].machine, p.tracks[0].bank], ['tdm', 'RolandTR909', undefined]);
  state.wheels[0].hands[0].ins = 'k808';
  assert.equal(W.build(p, state).added.length, 1);
  state.wheels[0].hands[0].ins = 'grand';
  assert.equal(W.build(p, state).added.length, 1);
  assert.deepEqual([p.tracks[0].source, p.tracks[0].machine, p.tracks[0].bank], ['live', undefined, 'monde_bd']);
  assert.equal(W.build(p, state).added.length, 0);
});

test('familles : chaque percussion et chaque modèle est dans une famille affichée ; les modèles ne citent que des percussions connues', () => {
  const fam = (list) => list.map(([id]) => id);
  W.INS.forEach((x) => assert.ok(fam(W.FAMILIES).includes(x.fam), x.id));
  W.MODELS.forEach((m) => {
    assert.ok(fam(W.MODEL_FAMILIES).includes(m.fam), m.id);
    m.make().forEach((w) => {
      assert.ok(w.on.some(Boolean), m.id);
      w.hands.forEach((h) => assert.ok(W.INS.some((x) => x.id === h.ins), `${m.id} : ${h.ins}`));
    });
  });
  assert.equal(new Set(W.INS.map((x) => x.id)).size, W.INS.length);
  assert.equal(new Set(W.MODELS.map((x) => x.id)).size, W.MODELS.length);
});

test('mesures gardées : 1 en Même tour ; en Même pas, jusqu’aux retrouvailles, 8 au plus', () => {
  assert.equal(W.bars({ same: true, wheels: [{ n: 7 }] }), 1);
  assert.equal(W.bars({ same: false, wheels: [{ n: 16 }, { n: 12 }] }), 3);
  assert.equal(W.bars({ same: false, wheels: [{ n: 16 }, { n: 7 }, { n: 5 }] }), 8);
});

test('enregistrée puis relue : mêmes roues, tous les modèles ; retouchée dans la Grille, elle n’est plus rouverte ici', () => {
  for (const m of W.MODELS) {
    const { p, state } = project(m.id, W.bars(W.model(m.id).state));
    const q = SS.normalizeProject(JSON.parse(SS.serialize(p)));
    assert.deepEqual(q.scenes[0].wheel, W.normalize(state), m.id);
    assert.ok(W.matches(q), m.id);
    q.tracks[0].steps[1] = q.tracks[0].steps[1] ? 0 : 0.8;
    assert.ok(!W.matches(q), m.id);
  }
  assert.ok(!W.matches(SS.newProject()));
});

test('volume et Muet réglés dans la Grille repris par la roue', () => {
  const { p, state } = project('3c4');
  p.tracks[0].volume /= 2;
  p.tracks[1].mute = true;
  W.readMix(p, state);
  assert.equal(state.wheels[0].hands[0].vol, 40);
  assert.equal(state.wheels[1].mute, true);
});

test('état abîmé : nettoyé ou refusé', () => {
  assert.equal(W.normalize(null), null);
  assert.equal(W.normalize({ wheels: [{ n: 4, on: [1], hands: [{ ins: 'inconnu' }] }] }), null);
  const s = W.normalize({ wheels: [{ n: 99, on: [5, 'x'], hands: [{ ins: 'clave', off: 20, vol: 300, track: 'absente' }] }] }, new Set());
  assert.deepEqual([s.same, s.wheels[0].n, s.wheels[0].on.slice(0, 3), s.wheels[0].hands], [true, 32, [2, 0, 0], [{ ins: 'clave', off: 20, vol: 100 }]]);
});
