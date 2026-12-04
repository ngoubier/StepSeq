/*
 * Échantillonneur, piste Boucle (js/sampler.js) : réglages relus, mesures devinées, tranches d'Étirer,
 * bibliothèque « Mes sons », relecture d'un projet.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

globalThis.window = globalThis;
const load = (f) => (0, eval)(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'));
load('sounds.js');
load('arp.js');
load('project.js');
load('depart.js');
load('sampler.js');
const M = SS.sampler;

test('la famille Échantillonneur et son instrument Boucle existent', () => {
  const inst = SS.findInstrument('sampler', 'boucle');
  assert.equal(inst.kind, 'sampler');
  assert.ok(SS.isSampler({ type: 'instrument', family: 'sampler', instrument: 'boucle' }));
  assert.ok(!SS.isSampler({ type: 'instrument', family: 'ambient', instrument: 'jardin' }));
});

test('réglages : clés connues seulement, bornées', () => {
  const c = M.clean({ src: { lib: 'depart', id: 'bt_shuffle' }, bars: 99, warp: 'bidon', rev: 'oui', norm: true, dj: -3, octets: [1, 2] });
  assert.deepEqual(c, { src: { lib: 'depart', id: 'bt_shuffle' }, bars: M.MAX_BARS, warp: 'stretch', norm: true, dj: -1 });
  assert.equal(M.clean({ src: { lib: 'user', key: '../x' } }).src, null);
  assert.deepEqual(M.clean({ src: { lib: 'user', key: 'abcdef0123456789abcdef01', name: 'boucle.wav', buf: 'x' } }).src, { lib: 'user', key: 'abcdef0123456789abcdef01', name: 'boucle.wav' });
});

test('mesures devinées : le tempo le plus plausible', () => {
  assert.equal(M.guessBars(2, 4), 1); // 120 BPM en 1 mesure
  assert.equal(M.guessBars(8, 4), 4); // 4 mesures à 120
  assert.equal(M.guessBars(4.364, 4), 2); // 110 BPM en 2 mesures
  assert.equal(M.guessBars(0), 1);
  assert.equal(M.srcBpm(4, 2, 4), 120);
  assert.equal(M.beatsOfMeter('6/8'), 2);
  assert.equal(M.beatsOfMeter('3/4'), 3);
  assert.equal(M.beatsOfMeter(undefined), 4);
});

test('sons de départ : mesures du catalogue, Sans pour un coup', () => {
  const loop = SS.DEPART.sons.find((s) => s.bpm);
  const hit = SS.DEPART.sons.find((s) => !s.bpm);
  const a = M.settingsFor({ lib: 'depart', id: loop.id });
  assert.equal(a.bars, loop.mesures);
  assert.equal(a.warp, 'stretch');
  const b = M.settingsFor({ lib: 'depart', id: hit.id });
  assert.equal(b.warp, 'off');
  assert.equal(b.bars, 1);
  const s = M.settings({ type: 'instrument', family: 'sampler', instrument: 'boucle', sampler: { src: { lib: 'depart', id: loop.id } } });
  assert.equal(s.bars, loop.mesures);
  assert.equal(s.info.nom, loop.nom);
  // son importé : mesures devinées d'après sa durée
  const u = M.settingsFor({ lib: 'user', key: 'abcdef0123456789abcdef01', name: 'x.wav' }, { dur: 8, tempo: 120 });
  assert.equal(u.bars, 4);
  assert.equal(u.dur, 8);
});

test('Étirer : une tranche par pas, comblée quand la lecture est plus lente', () => {
  // plus rapide que l'original : la tranche est coupée à la durée du pas
  assert.deepEqual(M.slicePlan(3, 0.2, 0.15), [{ at: 0, off: 0.6000000000000001, len: 0.15 }]);
  // plus lent : la tranche entière, puis sa seconde moitié reprise jusqu'à remplir le pas
  const parts = M.slicePlan(2, 0.1, 0.16);
  assert.equal(parts[0].off, 0.2);
  assert.equal(parts[0].len, 0.1);
  const total = parts.reduce((a, x) => a + x.len, 0);
  assert.ok(Math.abs(total - 0.16) < 1e-9);
  parts.slice(1).forEach((x) => assert.ok(x.off >= 0.25 - 1e-9 && x.off + x.len <= 0.3 + 1e-9));
});

test('longueur de la boucle en pas, d’après la mesure de la chanson', () => {
  assert.equal(M.loopSteps({ timeSig: [4, 4] }, 2), 32);
  assert.equal(M.loopSteps({ timeSig: [6, 8] }, 1), 12);
});

test('Mes sons : importés d’abord, puis les familles de départ ; recherche', () => {
  const users = [{ key: 'abcdef0123456789abcdef01', name: 'ma boucle.wav', dur: 4 }];
  const g = M.library('', users);
  assert.equal(g[0].nom, 'Importés');
  assert.equal(g[0].sons[0].nom, 'ma boucle');
  assert.equal(g.length, 1 + SS.DEPART.familles.length);
  const n = g.slice(1).reduce((a, x) => a + x.sons.length, 0);
  assert.equal(n, SS.DEPART.sons.length);
  const f = M.library('shuffle', users);
  assert.ok(f.length >= 1 && f.every((x) => x.sons.every((s) => /shuffle/i.test(s.nom))));
});

test('relecture d’un projet : la piste Boucle garde son son, jamais d’octets', () => {
  const p = SS.normalizeProject({
    tempo: 100,
    tracks: [{ id: 'b1', name: 'Boucle', type: 'instrument', family: 'sampler', instrument: 'boucle', events: [], sampler: { src: { lib: 'depart', id: 'bt_shuffle' }, bars: 2, warp: 'platine', octets: 'xxx' } }],
  });
  const t = p.tracks[0];
  assert.deepEqual(t.sampler, { src: { lib: 'depart', id: 'bt_shuffle' }, bars: 2, warp: 'platine' });
  assert.ok(SS.isSampler(t));
});
