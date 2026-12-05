/*
 * Échantillonneur : un .zip de sons = un kit (js/samplerkit.js) : type d'après le nom, place sur les pads, débuts
 * des tranches, noms des pads, et la piste Tranches qui choisit le son du kit.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

globalThis.window = globalThis;
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const load = (f) => (0, eval)(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'));
load('sounds.js');
load('arp.js');
load('project.js');
load('depart.js');
load('sampler.js');
load('samplerkit.js');
const K = SS.samplerKit;

const FILES = ['BB90_Kick_Dusty.wav', 'BB90_Kick_Sub.wav', 'BB90_Snare_Crack.wav', 'BB90_Snare_Rim.wav', 'BB90_Clap_Vinyl.wav', 'BB90_HH_Closed.wav', 'BB90_HH_Closed2.wav', 'BB90_HH_Open.wav', 'BB90_Tom_Lo.wav', 'BB90_Tom_Hi.wav', 'BB90_Perc_Shaker.wav', 'BB90_Perc_Cowbell.wav', 'BB90_Crash.wav', 'BB90_Vox_Chop_Yeah.wav'];

test('type d’après le nom du fichier', () => {
  const t = FILES.map(K.typeOf);
  assert.deepEqual(t, ['kick', 'kick', 'snare', 'rim', 'clap', 'hh', 'hh', 'open', 'tom', 'tom', 'perc', 'perc', 'cym', 'vox']);
  assert.equal(K.typeOf('kit/808 BD 01.wav'), 'kick');
  assert.equal(K.typeOf('OH.aif'), 'open');
  assert.equal(K.typeOf('fx_laser.wav'), 'autre');
});

test('pads par type (comme le kit de batterie) ou par nom, banque B au-delà de 16, sons décochés', () => {
  const items = FILES.map((name) => ({ name }));
  const s = K.layout(items, 'type');
  const at = (p) => FILES[s[p - 1]];
  assert.equal(at(1), 'BB90_Kick_Dusty.wav');
  assert.equal(at(2), 'BB90_Snare_Crack.wav');
  assert.equal(at(3), 'BB90_HH_Closed.wav');
  assert.equal(at(4), 'BB90_Clap_Vinyl.wav');
  assert.equal(at(7), 'BB90_HH_Open.wav');
  assert.equal(at(9), 'BB90_Kick_Sub.wav');
  assert.equal(s.filter((i) => i >= 0).length, 14);
  assert.ok(s.length <= 16);
  const byName = K.layout(items, 'nom');
  assert.equal(FILES[byName[0]], 'BB90_Clap_Vinyl.wav');
  const many = Array.from({ length: 20 }, (_, i) => ({ name: `s${i + 1}.wav` }));
  assert.equal(K.layout(many, 'nom').length, 20, 'banque B');
  assert.equal(K.layout([...many, ...many, ...many], 'nom').length, K.MAX);
  const off = K.layout([{ name: 'a.wav' }, { name: 'b.wav', on: false }], 'nom');
  assert.deepEqual(off, [0]);
  assert.deepEqual(K.swap([0, 1, -1], 0, 2), [-1, 1, 0]);
});

test('débuts des tranches, noms des pads, un zip de projet n’est pas un kit', () => {
  const p = K.plan([0, -1, 1], [0.5, 0.25], 0.02);
  assert.deepEqual(p.starts, [0, 0.52, 0.54]);
  assert.ok(Math.abs(p.total - 0.81) < 1e-9);
  assert.deepEqual(K.padNames([1, -1, 0], ['BB90_Kick_Dusty.wav', 'BB90_Snare_Crack.wav']), ['Snare Crack', '', 'Kick Dusty']);
  assert.ok(K.isKitNames(['Kit/kick.wav', 'Kit/snare.wav']));
  assert.ok(!K.isKitNames(['Projet/Projet.als', 'Projet/Samples/kick.wav']));
  assert.deepEqual(K.audioNames(['__MACOSX/._kick.wav', 'kick.wav', 'notes.txt']), ['kick.wav']);
});

test('un son de kit dans Mes sons : la piste passe en Tranches, un pad par son, nommés', () => {
  const kit = { names: ['Kick', 'Snare', ''], starts: [0, 0.4, 0.8] };
  localStorage.setItem('stepseq-mes-sons', JSON.stringify([{ key: 'abcdef0123456789', name: 'Kit BB.wav', dur: 0.82, coup: true, kit }]));
  const src = { lib: 'user', key: 'abcdef0123456789', name: 'Kit BB.wav' };
  const o = SS.sampler.settingsFor(src, { tempo: 100 });
  assert.equal(o.mode, 'tranches');
  assert.deepEqual(o.slices, [0, 0.4, 0.8]);
  const S = SS.sampler.settings({ sampler: o });
  assert.equal(K.padName(S, 1), 'Snare');
  assert.equal(S.warp, 'off');
  assert.equal(K.padName({ ...S, slices: [0, 0.3] }, 1), null, 'tranches changées : plus les noms du kit');
  assert.equal(SS.sampler.library('').flatMap((g) => g.sons).find((x) => x.nom === 'Kit BB').meta, 'kit · 3 pads');
});
