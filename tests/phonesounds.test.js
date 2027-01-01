/*
 * Sons des musiciens du téléphone (js/phonesounds.js, js/phonesong.js) : familles, ordre gardé pour les anciennes
 * chansons, son rangé par son nom, niveaux mesurés.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'sample-tuning.js', 'vsco.js', 'libre.js', 'sounds.js', 'catalog.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'phonesounds.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesong.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const KINDS = ['drums', 'bass', 'keys', 'pad', 'horns', 'guitar', 'solo'];

test('chaque son des familles existe (kit de batterie ou instrument du catalogue), sans Juno', () => {
  Object.entries(SS.phoneSounds.FAMS).forEach(([kind, fams]) => fams.forEach(([, , toks]) => toks.forEach((tok) => {
    if (kind === 'drums') assert.ok(SS.Band.KITS[tok], tok);
    else assert.equal(SS.locateInstrument(null, tok).inst.id, tok);
    assert.ok(!tok.startsWith('j:'), tok);
  })));
});

test('beaucoup plus de sons, ceux du style d’abord et à leur place d’avant', () => {
  const old = {
    pop: { drums: ['RolandR8', 'livePop', 'liveRock'], bass: ['gm_electric_bass_finger', 'gm_acoustic_bass'], keys: ['piano', 'gm_epiano1'], pad: ['gm_string_ensemble_1', 'gm_synth_strings_1', 'syn_softpad', 'gm_pad_warm', 'syn_superpad'], guitar: ['gm_acoustic_guitar_steel', 'gm_acoustic_guitar_nylon', 'gm_electric_guitar_clean'] },
    dance: { pad: ['syn_superpad', 'gm_string_ensemble_1'], guitar: ['gm_electric_guitar_clean', 'gm_acoustic_guitar_steel'] },
  };
  Object.entries(old).forEach(([style, byKind]) => Object.entries(byKind).forEach(([kind, toks]) => {
    assert.deepEqual(P.sounds(kind, P.fresh(style)).slice(0, toks.length).map((s) => s.tok), toks, `${style} ${kind}`);
  }));
  const r = P.fresh('pop');
  const n = Object.fromEntries(KINDS.map((k) => [k, P.sounds(k, r).length]));
  assert.ok(n.drums >= 30 && n.bass >= 40 && n.keys >= 45 && n.pad >= 35 && n.guitar >= 15 && n.horns >= 18 && n.solo >= 40, JSON.stringify(n));
  // les Cuivres gardent leurs trois premiers solistes à la même place
  assert.deepEqual(P.sounds('horns', r).filter((s) => s.tok.startsWith('s:')).map((s) => s.tok).slice(0, 3), ['s:tp', 's:st', 's:tb']);
});

test('familles de la feuille : ★ Style en tête, chaque son dans une famille, pastilles et détails', () => {
  P.STYLES.forEach((st) => {
    const r = P.fresh(st.id);
    KINDS.forEach((k) => {
      const list = P.sounds(k, r);
      const fams = P.soundFamilies(k, r);
      if (!['horns', 'guitar', 'solo'].includes(k)) assert.equal(fams[0].id, 'style', k);
      const seen = new Set(fams.filter((f) => f.id !== 'style').flatMap((f) => f.idx));
      assert.equal(seen.size, list.length, `${st.id} ${k} : un son sans famille`);
      assert.ok(fams.every((f) => f.idx.every((i) => list[i])));
    });
  });
  const keys = P.sounds('keys', P.fresh('pop'));
  const stein = keys.find((s) => s.tok === 'vcsl_steinway');
  assert.equal(stein.label, 'Piano à queue Steinway');
  assert.equal(stein.detail, 'VCSL');
  assert.equal(stein.tag, 'rec');
  assert.equal(keys.find((s) => s.tok === 'syn_riders').tag, 'syn');
  assert.equal(keys.find((s) => s.tok === 'gm_epiano1').tag, 'gm');
  const kit = P.sounds('drums', P.fresh('pop')).find((s) => s.tok === 'livePop');
  assert.deepEqual([kit.label, kit.detail, kit.tag], ['Batterie pop', 'Pearl', 'rec']);
});

test('le son choisi est rangé par son nom : une liste qui change ne le perd pas', () => {
  const r = P.fresh('pop');
  const i = P.sounds('keys', r).findIndex((s) => s.tok === 'vsco_marimba');
  P.setPick(r, 'keys', i);
  assert.equal(r.mus.keys.tok, 'vsco_marimba');
  const back = P.clean(JSON.parse(JSON.stringify({ ...r, mus: { ...r.mus, keys: { ...r.mus.keys, pick: 2 } } })));
  assert.equal(P.sounds('keys', back)[back.mus.keys.pick].tok, 'vsco_marimba', 'relu par son nom');
  const old = P.clean(JSON.parse(JSON.stringify({ ...r, mus: { ...r.mus, keys: { on: true, pick: 1 } } })));
  assert.equal(P.sounds('keys', old)[old.mus.keys.pick].tok, 'gm_epiano1', 'chanson d’avant : son indice');
  const p = P.build(back);
  assert.ok(p.tracks.some((t) => t.band.key === 'keys' && t.instrument === 'vsco_marimba'));
});

test('écoute d’un son : les pistes de ce seul musicien, avec le son demandé', () => {
  const r = P.fresh('pop');
  const i = P.sounds('bass', r).findIndex((s) => s.tok === 'vsco_contrabass_pizz');
  const o = P.soundTrackOpts(r, 'bass', i);
  assert.equal(o.length, 1);
  assert.equal(o[0].instrument, 'vsco_contrabass_pizz');
  assert.equal(r.mus.bass.pick, 0, 'la recette ne change pas');
  const kit = P.soundTrackOpts(r, 'drums', P.sounds('drums', r).findIndex((s) => s.tok === 'liveTama'));
  assert.ok(kit.length >= 3 && kit.every((x) => x.type === 'drum'));
});

test('cordes pincées : en arpèges seulement pour la harpe, arpèges et grattages pour le banjo', () => {
  const r = P.fresh('pop');
  r.mus.guitar.on = true;
  P.setPick(r, 'guitar', P.sounds('guitar', r).findIndex((s) => s.tok === 'vsco_harp'));
  assert.ok(P.guitarOf('guitar', r).arpOnly);
  assert.ok(P.motifs('guitar', r).length && P.motifs('guitar', r).every((m) => SS.guitarist.jeuOf(m) === 'arp'));
  P.setPick(r, 'guitar', P.sounds('guitar', r).findIndex((s) => s.tok === 'gm_banjo'));
  assert.ok(P.motifs('guitar', r).some((m) => SS.guitarist.jeuOf(m) === 'acc'));
  assert.ok(P.build(r).tracks.some((t) => t.band.key === 'guitar' && t.instrument === 'gm_banjo'));
});

test('Cuivres : huit solistes, le tuba deux octaves sous la trompette', () => {
  const r = P.fresh('pop');
  r.mus.horns.on = true;
  P.setPick(r, 'horns', P.sounds('horns', r).findIndex((s) => s.tok === 's:tu'));
  assert.deepEqual(P.hornOf('horns', r), { solo: true, inst: 'tu' });
  assert.equal(P.soloShift('tu'), -24);
  assert.equal(P.soloShift('sa'), 0);
  const t = P.build(r).tracks.find((x) => x.band && x.band.key === 'lead');
  assert.equal(t.instrument, SS.horns.INST.tu.tok);
});

test('chaque son proposé a son niveau mesuré (mixage automatique)', () => {
  const L = SS.BAND_LEVELS;
  const miss = [];
  P.STYLES.forEach((st) => {
    const r = P.fresh(st.id);
    ['drums', 'bass', 'keys', 'pad', 'guitar', 'solo'].forEach((id) => P.sounds(id, r).forEach((_, i) => P.soundTrackOpts(r, id, i).forEach((o) => {
      if (!(o.type === 'drum' ? L.drum : L.inst)[o.levelKey]) miss.push(o.levelKey);
    })));
  });
  assert.deepEqual([...new Set(miss)], []);
});

test('Soliste : 7e musicien, mélodie du moteur jouée par l’instrument choisi, dans son registre', () => {
  const r = P.fresh('latin');
  assert.equal(P.addPlayer(r, 'solo'), 'solo');
  assert.equal(P.sounds('solo', r)[0].tok, 'vsco_flute', 'la flûte d’abord en Latino');
  assert.equal(P.sounds('solo', P.fresh('dance'))[0].tok, 'syn_swlead');
  assert.deepEqual(P.motifs('solo', r), ['solo', 'hook', 'answer', 'riff', 'long', 'rise']);
  assert.equal(P.planPart('solo', 'bridge', r).id, 'solo');
  assert.equal(P.planPart('solo', 'verse', r).id, null);
  const p = P.build(r);
  const t = p.tracks.find((x) => x.band && x.band.musician === 'x8');
  assert.equal(t.instrument, 'vsco_flute');
  assert.equal(P.playerOfTrack(t), 'solo');
  const notes = (tr, pr) => pr.scenes.flatMap((sc) => ((sc.data[tr.id] && sc.data[tr.id].events) || []).flatMap((e) => e.notes));
  const flute = notes(t, p);
  assert.ok(flute.length > 10, 'il joue');
  // basson : la même mélodie une octave plus bas
  P.setPick(r, 'solo', P.sounds('solo', r).findIndex((s) => s.tok === 'vsco_bassoon'));
  assert.equal(P.leadShift('solo', r), -12);
  const p2 = P.build(r);
  const t2 = p2.tracks.find((x) => x.band && x.band.musician === 'x8');
  assert.equal(t2.instrument, 'vsco_bassoon');
  assert.deepEqual(notes(t2, p2), flute.map((n) => n - 12));
  // un second Soliste, et des notes écrites au doigt
  assert.equal(P.addPlayer(r, 'solo'), 'solo2');
  P.setEdit(r, 'solo2', 'verse', { abs: [[0, 4, 72, 0.8], [0, 4, 76, 0.8], [8, 4, 74, 0.8]] });
  assert.deepEqual(P.editOf(r, 'solo2', 'verse').abs.map((x) => x[2]), [72, 74], 'une note à la fois');
  const p3 = P.build(r);
  const t3 = p3.tracks.find((x) => x.band && x.band.musician === 'x9');
  const v = p3.scenes.find((sc) => sc.sec === 'verse');
  assert.deepEqual(v.data[t3.id].events.slice(0, 2).map((e) => e.notes), [[72], [74]]);
});
