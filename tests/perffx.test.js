// Effets de jeu au doigt du Looper (js/perffx.js) : calculs purs.
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../js/perffx.js');
const F = SS.perfFx;

test('surface : filtre DJ et écho', () => {
  assert.deepEqual(F.djHz(0), { lp: 20000, hp: 20 }, 'au milieu, rien n’est filtré');
  assert.deepEqual(F.djHz(0.03), { lp: 20000, hp: 20 }, 'petite zone morte au milieu');
  assert.ok(Math.abs(F.djHz(-1).lp - 200) < 1e-6, 'tout à gauche : passe-bas à 200 Hz');
  assert.ok(Math.abs(F.djHz(1).hp - 4000) < 1e-6, 'tout à droite : passe-haut à 4 kHz');
  assert.ok(F.djHz(-0.5).lp < 20000 && F.djHz(-0.5).lp > 200);
  assert.equal(F.echoOf(0).send, 0);
  assert.ok(F.echoOf(1).send > F.echoOf(0.5).send && F.echoOf(1).fb < 0.7, 'plus haut : plus d’écho, jamais sans fin');
});

test('pad Filtre : cut off et résonance', () => {
  assert.ok(Math.abs(F.filterOf(0, 0).lp - 80) < 1e-9, 'tout à gauche : fermé à 80 Hz');
  assert.ok(Math.abs(F.filterOf(1, 0).lp - 20000) < 1e-6, 'tout à droite : ouvert');
  assert.equal(F.filterOf(0.5, 0).q, 0.7);
  assert.equal(F.filterOf(0.5, 1).q, 18);
  assert.equal(F.filterOf(0.5, 0).gain, 1);
  assert.ok(F.filterOf(0.5, 1).gain < 0.6, 'forte résonance : le niveau baisse');
});

test('Répéter, Ralenti, Coupures', () => {
  assert.equal(F.sliceSec(120, '1/4'), 0.5);
  assert.equal(F.sliceSec(120, '1/16'), 0.125);
  const c = F.brakeCurve(1.4, 8);
  assert.equal(c[0], 0);
  assert.ok(Math.abs(c[7] - 0.7) < 1e-6, 'retard final T/2 (le module garde 1 s de retard au plus)');
  assert.ok(c[2] - c[1] > c[1] - c[0], 'le retard s’allonge de plus en plus vite : le son freine');
  const g = F.gateTimes(10, 0.125, 10.5);
  assert.deepEqual(g.map((x) => x[1]), [1, 0, 1, 0]);
  assert.equal(g[1][0], 10.125);
});

test('phaser et flanger : vitesse en x, profondeur en y, rien en bas', () => {
  for (const mode of ['phaser', 'flanger']) {
    assert.ok(Math.abs(F.sweepOf(mode, 0, 0).rate - 0.05) < 1e-9);
    assert.ok(Math.abs(F.sweepOf(mode, 1, 0).rate - 6) < 1e-9);
    const off = F.sweepOf(mode, 0.5, 0);
    assert.deepEqual([off.depth, off.fb, off.wet, off.dry], [0, 0, 0, 1]);
    const full = F.sweepOf(mode, 0.5, 1);
    assert.ok(full.depth > 0 && full.wet > 0.8 && full.fb < 1, 'réinjection stable');
  }
  assert.ok(F.sweepOf('flanger', 0, 1).depth < 0.0035, 'le retard reste positif');
});

test('trackFx : le phaser et le flanger du doigt en réglages de piste, dans les bornes ; keptFx sur la couche', () => {
  for (const [x, y] of [[0, 0.1], [0.6, 0.7], [1, 1]]) {
    const p = SS.perfFx.trackFx('phaser', x, y);
    assert.ok(p.phaser > 0 && p.phaser <= 1 && p.phaserDepth <= 1 && p.phaserFb <= 0.9 && p.phaserStages === 6);
    const f = SS.perfFx.trackFx('flanger', x, y);
    assert.ok(f.flanger > 0 && f.flanger <= 1 && f.flangerDepth <= 1 && Math.abs(f.flangerFb) <= 0.9);
  }
  require('../js/looper.js');
  const n = SS.looper.normalize({ layers: [{ name: 'B', src: 'bass', tracks: ['t'], fx: { phaser: { x: 2, y: 0.5 }, flanger: { x: 'a' }, autre: 1 } }] });
  assert.deepEqual(n.layers[0].fx, { phaser: { x: 1, y: 0.5 } });
});
