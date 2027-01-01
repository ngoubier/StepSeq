/*
 * Réglages du son d'un musicien dans les chansons du téléphone (js/phonesd.js).
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'modulation.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'phonesounds.js', 'phonesd.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesong.js', 'phonehist.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const D = SS.phoneSd;

const synth = () => {
  const r = P.fresh();
  P.setPick(r, 'bass', P.sounds('bass', r).findIndex((o) => o.tok === 'syn_sawbass'));
  return r;
};
const bass = (r) => P.build(r).tracks.find((t) => P.playerOfTrack(t) === 'bass');

test('les réglages vont sur la piste du musicien, synthé et effets', () => {
  const r = synth();
  D.set(r, 'bass', { cutoff: 900, q: 8, wave: 'square', delay: 0.4 });
  const t = bass(r);
  assert.equal(t.sd.cutoff, 900);
  assert.equal(t.sd.wave, 'square');
  assert.equal(t.fx.delay, 0.4);
  assert.equal(t.fx.delayTime, '3/16');
  assert.ok(P.build(r).tracks.filter((x) => P.playerOfTrack(x) !== 'bass').every((x) => !x.sd || x.sd.cutoff == null));
});

test('chaque son garde ses réglages ; « Son d’origine » les retire', () => {
  const r = synth();
  D.set(r, 'bass', { cutoff: 900 });
  P.setPick(r, 'bass', 0);
  assert.equal(D.changed(r, 'bass'), false);
  P.setPick(r, 'bass', P.sounds('bass', r).findIndex((o) => o.tok === 'syn_sawbass'));
  assert.equal(D.own(r, 'bass').cutoff, 900);
  D.reset(r, 'bass');
  assert.equal(r.mus.bass.shape, undefined);
});

test('la recette relue garde les réglages, sans les valeurs inconnues ou hors bornes', () => {
  const r = synth();
  D.set(r, 'bass', { cutoff: 900, lfo1Dest: 'cutoff' });
  r.mus.bass.shape.syn_sawbass.attack = 99;
  r.mus.bass.shape.syn_sawbass.zzz = 1;
  assert.deepEqual(P.clean(r).mus.bass.shape, { syn_sawbass: { cutoff: 900, lfo1Dest: 'cutoff', attack: 4 } });
});

test('tous les sons réglés sont gardés, quel que soit leur nom', () => {
  const r = synth();
  const toks = ['bass', 'keys', 'pad', 'solo', 'guitar', 'horns'].flatMap((id) => P.sounds(id, r).map((o) => o.tok));
  const shape = Object.fromEntries(toks.map((t) => [t, { cutoff: 900 }]));
  assert.ok(toks.length > 100);
  assert.deepEqual(D.clean(shape), shape);
});

test('unisson, passe-haut et force du LFO suivent', () => {
  const t = bass(synth());
  assert.equal(D.patch(t, { wave: 'supersaw' }).sd.voices, 5);
  assert.equal(D.patch(t, { detune: 12 }).sd.voices, 2);
  assert.equal(D.patch({ ...t, sd: { cutoff: 20000 } }, { filter: 'highpass' }).sd.cutoff, 300);
  assert.equal(D.patch(t, { lfo1Dest: 'amp', lfo1Amt: 0.5 }).sd.lfo1Amt, 0.5);
  assert.equal(D.patch(t, { lfo1Dest: 'cutoff', lfo1Amt: 1 }).sd.lfo1Amt, 0.75);
});

test('l’historique nomme l’étape', () => {
  const r = synth();
  const h = SS.phoneHist.create(r);
  D.set(r, 'bass', { cutoff: 900 });
  SS.phoneHist.mark(h, r);
  assert.equal(h.undo[0].label, 'Réglages du son');
});
