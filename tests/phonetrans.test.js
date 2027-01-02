/* js/phonetrans.js : les transitions entre les scènes d'une chanson du téléphone (recette, niveaux, scènes, sons, passage). */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesounds.js', 'phonefinish.js', 'transitions.js', 'phonetrans.js', 'phonesong.js', 'phonepc.js', 'phonehist.js'].forEach((f) => require('../js/' + f));
const P = SS.phoneSong;
const T = SS.phoneTrans;
const base = { id: 'x', title: 'x' };
const song = (lv = 0) => {
  const r = P.fresh('pop'); // Intro, Couplet, Refrain, Couplet, Refrain, Fin
  if (lv) T.setLevel(r, lv);
  return r;
};
const all = (r) => r.scenes.slice(1).map((_, i) => T.at(r, i)).join();
const played = (p) => p.song.map((b) => `${p.scenes.find((s) => s.id === b.scene).name}×${b.repeat}`);
const track = (p, name) => p.tracks.find((t) => t.name === name);

test('sans transition, rien ne change : ni la recette, ni la chanson', () => {
  const r = song();
  assert.ok(!('trans' in P.clean(r)));
  const p = P.build(r, base);
  assert.equal(p.scenes.length, 4);
  assert.ok(!track(p, 'Effets') && !track(p, 'Impact'));
  assert.equal(all(r), 'none,none,none,none,none');
});

test('niveaux : la transition dépend de la scène qui suit', () => {
  assert.equal(all(song(1)), 'none,soft,none,soft,none');
  assert.equal(all(song(2)), 'soft,rise,soft,rise,soft');
  assert.equal(all(song(3)), 'rise,boom,cut,boom,cut');
  const r = song(2);
  P.addScene(r, 'chorus');
  assert.equal(T.at(r, 5), 'rise', 'une scène ajoutée suit le niveau');
});

test('un choix à la main : gardé à part, il suit sa scène ; un nouveau niveau l’efface', () => {
  const r = song(2);
  T.setAt(r, 1, 'boom');
  assert.equal(T.level(r), null);
  P.moveScene(r, 2, 5);
  assert.equal(T.at(r, 4), 'boom');
  P.removeScene(r, 0);
  assert.equal(T.at(r, 3), 'boom');
  P.duplicateScene(r, 0);
  assert.equal(T.at(r, 4), 'boom');
  assert.deepEqual(P.clean(r).trans, r.trans);
  T.setAt(r, 4, 'rise');
  assert.equal(T.level(r), 2, 'revenu au choix du niveau : il se rallume');
  T.setAt(r, 4, 'cut');
  T.setLevel(r, 0);
  assert.ok(!('trans' in r));
});

test('recette abîmée : les valeurs inconnues sont retirées', () => {
  const r = song();
  assert.deepEqual(P.clean({ ...r, trans: { lv: 2, own: ['cut', 'quoi', 3, 'boom'] } }).trans, { lv: 2, own: ['cut', null, null, 'boom', null, null] });
  for (const bad of [{ lv: 9 }, 'x', { own: ['non'] }, null]) assert.ok(!('trans' in P.clean({ ...r, trans: bad })));
});

test('chanson : chaque passage a sa transition, une scène ×3 ne la joue qu’à la fin', () => {
  const r = song();
  P.setRep(r, 1, 3);
  T.setAt(r, 1, 'risecut');
  const p = P.build(r, base);
  assert.deepEqual(played(p), ['Intro×1', 'Couplet×2', 'Couplet (montée + coupure)×1', 'Refrain (coup)×1', 'Couplet×1', 'Refrain×1', 'Fin×1']);
  assert.deepEqual(p.song.map((_, b) => T.rowOf(p, b)), [0, 1, 1, 2, 3, 4, 5]);
  assert.equal(T.blockOf(p, 2), 3);
  assert.equal(P.typeIn(p, p.song[2].scene), 'verse');
  assert.equal(P.sceneIn(p, 'verse').name, 'Couplet', 'la scène en boucle reste sans transition');
  const packed = P.pack(r, base);
  assert.ok(packed.scenes.every((s) => packed.song.some((b) => b.scene === s.id)), 'enregistrée : pas de scène inutilisée');
  const back = SS.normalizeProject(JSON.parse(SS.serialize(packed)));
  assert.deepEqual(played(back), played(p));
  assert.deepEqual(P.fromProject(JSON.parse(SS.serialize(packed))).recipe.trans, r.trans);
});

test('sons : le bruit monte puis tout se tait, le coup tombe au premier pas', () => {
  const r = song();
  T.setAt(r, 1, 'risecut');
  const p = P.build(r, base);
  const sc = (name) => p.scenes.find((s) => s.name === name);
  const out = sc('Couplet (montée + coupure)');
  const n = out.bars * 16;
  const fx = out.data[track(p, 'Effets').id];
  assert.equal(fx.events[0].step, n - 64);
  assert.ok(fx.auto.volume[n - 1] > fx.auto.volume[n - 64], 'il monte');
  for (const t of p.tracks) {
    const d = out.data[t.id];
    assert.ok(!(d.steps || []).slice(n - 4).some(Boolean) && !(d.events || []).some((e) => e.step + e.len > n - 4), `${t.name} se tait au dernier temps`);
  }
  assert.ok(sc('Couplet').data[track(p, 'Kick').id].steps.slice(n - 4).some(Boolean) || sc('Couplet').data[track(p, 'Basse').id].events.some((e) => e.step + e.len > n - 4), 'la scène d’origine est intacte');
  const hit = sc('Refrain (coup)').data[track(p, 'Impact').id].events;
  assert.deepEqual([hit.length, hit[0].step], [1, 0]);
  assert.equal(P.playerOfTrack(track(p, 'Effets')), null, 'pas une piste de plus dans Pistes et Mixeur');
});

test('les six mesures et tous les styles se construisent', () => {
  for (const st of P.STYLES) for (const m of P.METERS) {
    const r = P.fresh(st.id);
    P.setMeter(r, m);
    T.setLevel(r, 3);
    const p = P.build(r, base);
    const spb = SS.stepsPerBar(p);
    p.scenes.forEach((s) => p.tracks.forEach((t) => {
      const d = s.data[t.id];
      assert.ok(!d.events || d.events.every((e) => e.len > 0 && e.step >= 0 && e.step + e.len <= s.bars * spb + 64), `${st.id} ${m} ${s.name} ${t.name}`);
    }));
  }
  SS.bandSong.setMeter('4/4');
});

test('courbes par temps d’un bloc répété : chaque bout garde les siennes', () => {
  const r = song();
  const p = P.build(r, base);
  p.song[1] = { ...p.song[1], repeat: 3, bauto: { t1: { cut: [{ 0: 1 }, { 0: 2 }, { 0: 3 }] } } };
  T.setAt(r, 1, 'rise');
  T.apply(p, r);
  assert.deepEqual(p.song.slice(1, 3).map((b) => [b.repeat, b.bauto.t1.cut.map((x) => x[0])]), [[2, [1, 2]], [1, [3]]]);
});

test('passage à écouter : quatre mesures avant, deux après, bout à bout', () => {
  const r = song();
  T.setAt(r, 1, 'rise');
  const whole = P.build(r, base);
  const q = T.passage(whole, 1);
  assert.deepEqual([q.before, q.after, q.proj.bars], [4, 2, 6]);
  const kick = track(q.proj, 'Kick');
  const src = whole.scenes.find((s) => s.name === 'Couplet (montée)').data[kick.id].steps;
  assert.deepEqual(kick.steps.slice(0, 64), src.slice(src.length - 64));
  const bass = track(q.proj, 'Basse').events;
  assert.ok(bass.some((e) => e.step >= 64) && bass.every((e) => e.step + e.len <= 96));
  assert.equal(whole.scenes.length, 5, 'la chanson n’est pas touchée');
  assert.equal(T.passage(whole, 5), null);
});

test('historique : « Transitions »', () => {
  const h = SS.phoneHist.create ? SS.phoneHist.create() : { undo: [], redo: [], cur: null, names: {} };
  SS.phoneHist.mark(h, song(), {});
  SS.phoneHist.mark(h, song(2), { at: 1 });
  assert.equal(h.undo[h.undo.length - 1].label, 'Transitions');
});
