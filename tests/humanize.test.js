// Jeu des musiciens (js/humanize.js) : jeux tout prêts par rôle, réglages par musicien, écarts « à graine »
// (les mêmes à chaque écoute), temps forts appuyés, premier temps serré, nettoyage du format.
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
['library.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js'].forEach((f) => require('../js/' + f));
require('../js/humanize.js');
const H = SS.humanize;

function song() {
  const p = SS.newProject();
  p.timeSig = [4, 4];
  p.tracks = [
    { id: 'k', type: 'drum', name: 'Kick', band: { key: 'drums:bd' }, steps: new Array(16).fill(0) },
    { id: 'h', type: 'drum', name: 'Hat', band: { key: 'drums:hh' }, steps: new Array(16).fill(0.7) },
    { id: 'b', type: 'instrument', name: 'Basse', band: { key: 'bass', col: 'c1' }, events: [] },
    { id: 'p', type: 'instrument', name: 'Piano', band: { key: 'keys', col: 'c2' }, events: [] },
    { id: 'p2', type: 'instrument', name: 'Piano main gauche', band: { key: 'keys', col: 'c2' }, events: [] },
  ];
  return p;
}

test('les musiciens : toute la batterie ensemble, les pistes d’un musicien de l’Assistant ensemble', () => {
  const g = H.groups(song());
  assert.deepEqual(g.map((x) => x.key), ['drums', 'col:c1', 'col:c2']);
  assert.deepEqual(g.map((x) => x.role), ['drums', 'bass', 'other']);
  assert.equal(g[0].name, 'Batterie');
  assert.equal(g[2].tracks.length, 2);
});

test('un jeu tout prêt règle chaque rôle ; la grosse caisse reste à mi-chemin du temps', () => {
  const p = song();
  H.applyFeel(p, 'pose');
  const v = H.FEELS.find((f) => f.id === 'pose').v;
  assert.equal(p.groove.feel, 'pose');
  assert.equal(p.groove.human, 0);
  assert.equal(p.tracks[1].nudge, v.drums[0]);
  assert.equal(p.tracks[0].nudge, v.drums[0] / 2);
  assert.deepEqual(p.tracks[1].feel, { s: v.drums[1], n: v.drums[2] });
  assert.equal(p.tracks[2].nudge, v.bass[0]);
  assert.deepEqual(H.groups(p)[0].v, v.drums);
  H.applyFeel(p, 'machine');
  assert.ok(p.tracks.every((t) => !t.nudge && !t.feel));
});

test('régler un musicien passe en « Perso » et touche toutes ses pistes', () => {
  const p = song();
  H.applyFeel(p, 'live');
  H.setGroup(p, 'col:c2', [-10, 80, 20]);
  assert.equal(p.groove.feel, 'perso');
  assert.deepEqual([p.tracks[3].nudge, p.tracks[4].nudge], [-10, -10]);
  assert.deepEqual(p.tracks[4].feel, { s: 80, n: 20 });
  // réglages perso de l'Assistant (clé du musicien) par-dessus un jeu
  const q = song();
  H.applyFeel(q, 'studio', { 'col:c1': [5, 0, 0] });
  assert.equal(q.tracks[2].nudge, 5);
  assert.equal(q.tracks[2].feel, undefined);
  assert.equal(q.groove.feel, 'perso');
});

test('les mêmes écarts à chaque écoute, différents d’un passage à l’autre', () => {
  const p = song();
  H.applyFeel(p, 'live');
  const t = p.tracks[1];
  const a = [...Array(16).keys()].map((s) => H.play(p, t, s, 0, 0));
  const b = [...Array(16).keys()].map((s) => H.play(p, t, s, 0, 0));
  assert.deepEqual(a, b);
  const c = [...Array(16).keys()].map((s) => H.play(p, t, s, 1, 0));
  assert.notDeepEqual(a, c);
  // écarts raisonnables : moins de 15 ms
  a.forEach((h) => assert.ok(Math.abs(h.dt) < 0.015, `écart ${h.dt}`));
});

test('temps forts plus appuyés, premier temps plus serré, Machine = rien', () => {
  const p = song();
  H.setGroup(p, 'drums', [0, 100, 100]);
  const t = p.tracks[1];
  let one = 0;
  let off = 0;
  let vOne = 0;
  let vOff = 0;
  for (let pass = 0; pass < 40; pass++) {
    one += Math.abs(H.play(p, t, 0, pass, 0).dt);
    off += Math.abs(H.play(p, t, 6, pass, 0).dt);
    vOne += H.play(p, t, 0, pass, 0).vk;
    vOff += H.play(p, t, 3, pass, 0).vk;
  }
  assert.ok(one < off, 'le 1 reste plus serré');
  assert.ok(vOne > vOff * 1.2, 'le 1 plus fort que la double-croche');
  H.applyFeel(p, 'machine');
  assert.equal(H.play(p, t, 3, 0, 0), null);
  H.applyFeel(p, 'live');
  H.bypass = true;
  assert.equal(H.play(p, t, 3, 0, 0), null);
  H.bypass = false;
});

test('avance maximale (début du rendu) et nettoyage du format', () => {
  const p = song();
  assert.equal(H.earliest(p), 0);
  H.applyFeel(p, 'presse');
  assert.ok(H.earliest(p) > 0.008);
  const back = SS.normalizeProject(JSON.parse(SS.serialize(p)));
  assert.equal(back.groove.feel, 'presse');
  assert.deepEqual(back.tracks[1].feel, p.tracks[1].feel);
  const bad = SS.normalizeProject({ ...JSON.parse(SS.serialize(p)), groove: { res: 0, swing: 0.5, human: 0, feel: 'zzz' } });
  assert.equal(bad.groove.feel, undefined);
});

test('jeu par défaut selon le style', () => {
  assert.equal(H.feelForStyle('techno'), 'studio');
  assert.equal(H.feelForStyle('hiphop'), 'pose');
  assert.equal(H.feelForStyle('pop'), 'live');
});
