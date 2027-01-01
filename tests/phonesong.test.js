/*
 * Nouvelle chanson sur téléphone (js/phonesong.js) : la recette (tempo, tonalité, musiciens, scènes) devient une chanson.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesounds.js', 'phonesong.js', 'phonepc.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;

test('recette de départ : Do majeur, trois musiciens (la Nappe en option), structure courte', () => {
  const r = P.fresh();
  assert.equal(P.keyLabel(r), 'Do majeur');
  assert.deepEqual(P.MUSICIANS.map((m) => m.id), ['drums', 'bass', 'keys', 'pad', 'horns', 'guitar', 'solo', 'arp', 'sampler']);
  assert.ok(P.MUSICIANS.every((m) => r.mus[m.id].on === !['pad', 'horns', 'guitar', 'solo', 'arp', 'sampler'].includes(m.id) && P.sounds(m.id).length >= 1));
  assert.ok(P.MUSICIANS.every((m) => P.sounds(m.id).every((s) => !s.tok.startsWith('j:'))), 'pas de synthé Juno sur téléphone');
  assert.equal(P.chordsOf(r, 'verse'), 'C · G · Am · F');
});

test('la tonalité choisie donne les accords : La mineur, Do♯ mineur', () => {
  const r = { ...P.fresh(), tonic: 9, mode: 'minor' };
  assert.equal(P.keyLabel(r), 'La mineur');
  assert.equal(P.chordsOf(r, 'verse'), 'Am · F · C · G');
  assert.equal(P.keyLabel({ ...r, tonic: 1 }), 'Do♯ mineur');
  assert.equal(P.keyLabel({ ...r, tonic: 1, mode: 'major' }), 'Ré♭ majeur');
});

test('la chanson construite suit la recette', () => {
  const r = { ...P.fresh(), tempo: 92, tonic: 2, mode: 'minor', scenes: ['intro', 'verse', 'chorus', 'bridge', 'chorus', 'outro'] };
  r.mus.keys.on = false;
  const p = P.build(r, { id: 'abcd1234', title: 'Essai' });
  assert.equal(p.id, 'abcd1234');
  assert.equal(p.tempo, 92);
  assert.ok(p.tracks.some((t) => t.type === 'drum'), 'batterie');
  assert.ok(p.tracks.some((t) => t.band.key === 'bass'), 'basse');
  assert.ok(!p.tracks.some((t) => t.band.key === 'keys'), 'pas de clavier');
  assert.deepEqual(p.scenes.map((s) => s.name), ['Intro', 'Couplet', 'Refrain', 'Pont', 'Fin']);
  assert.deepEqual(p.song.map((b) => p.scenes.find((s) => s.id === b.scene).name), ['Intro', 'Couplet', 'Refrain', 'Pont', 'Refrain', 'Fin']);
  assert.ok(p.scenes.every((s) => s.key.tonic === 'D' && s.key.mode === 'minor'));
  const bass = p.tracks.find((t) => t.band.key === 'bass');
  assert.ok(p.scenes.some((s) => s.data[bass.id].events.length), 'la basse joue');
  assert.deepEqual(P.clean(p.phone), P.clean(r), 'la recette est rangée dans la chanson');
});

test('recette lue : bornée, inutilisable → null', () => {
  assert.equal(P.clean(null), null);
  assert.equal(P.clean({ v: 99 }), null);
  const r = P.clean({ v: 1, tempo: 999, tonic: 40, mode: 'x', mus: { bass: { on: false, pick: 50 } }, scenes: ['verse', 'nope'] });
  assert.equal(r.tempo, P.TEMPO_MAX);
  assert.equal(r.tonic, 11);
  assert.equal(r.mode, 'major');
  assert.equal(r.mus.bass.on, false);
  assert.ok(r.mus.bass.pick < P.sounds('bass').length);
  assert.deepEqual(r.scenes, ['verse']);
  assert.equal(P.build({ ...r, scenes: [] }), null, 'sans scène, pas de chanson');
});

test('Qui joue quoi : ★ par scène, partie du modèle, motif choisi', () => {
  const r = P.fresh();
  for (const mu of ['drums', 'bass', 'keys']) {
    assert.ok(P.motifs(mu).length >= 10, `${mu} : des motifs`);
    for (const sc of ['intro', 'verse', 'chorus']) assert.ok(P.stars(mu, sc).every((id) => P.motifs(mu).includes(id)), `${mu} ${sc} : ★ jouables`);
  }
  assert.deepEqual(P.partLabel(r, 'bass', 'intro'), { id: null, name: 'Ne joue pas', plays: false }, 'le modèle ne fait pas jouer la basse dans l’intro');
  assert.equal(P.partLabel(r, 'bass', 'verse').name, 'Croches');
  assert.ok(P.motifs('bass').every((id) => SS.bassMotifs.fits(id, 16)), 'basse : motifs en 4/4 seulement');
  P.setPart(r, 'bass', 'verse', 'gallop');
  assert.equal(P.partLabel(r, 'bass', 'verse').name, 'Galop');
  P.setPart(r, 'bass', 'verse', null);
  assert.deepEqual(r.parts, {}, 'retour au modèle');
});

test('Qui joue quoi : les parties choisies changent la chanson, et seulement leur scène', () => {
  const r = P.fresh();
  const base = P.build(r);
  const ev = (p, key, sec) => {
    const t = p.tracks.find((x) => x.band.key === key);
    const d = p.scenes.find((s) => s.sec === sec).data[t.id];
    return JSON.stringify(d.steps || d.events);
  };
  P.setPart(r, 'bass', 'verse', 'gallop');
  P.setPart(r, 'drums', 'verse', P.stars('drums', 'verse')[1]);
  P.setPart(r, 'keys', 'verse', P.stars('keys', 'verse')[0]);
  P.setPart(r, 'keys', 'chorus', 'off');
  const p = P.build(r);
  assert.notEqual(ev(p, 'bass', 'verse'), ev(base, 'bass', 'verse'), 'basse du couplet');
  assert.notEqual(ev(p, 'drums:bd', 'verse'), ev(base, 'drums:bd', 'verse'), 'grosse caisse du couplet');
  assert.notEqual(ev(p, 'keys', 'verse'), ev(base, 'keys', 'verse'), 'clavier du couplet');
  assert.equal(ev(p, 'keys', 'chorus'), '[]', 'clavier coupé au refrain');
  assert.equal(ev(p, 'bass', 'intro'), ev(base, 'bass', 'intro'), 'intro inchangée');
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(p.phone))).parts, r.parts, 'les parties sont gardées dans la chanson');
  assert.deepEqual(P.clean({ ...r, parts: { verse: { bass: 'inconnu', keys: 'off' }, nope: { bass: 'off' } } }).parts, { verse: { keys: 'off' } });
});

test('Batterie Dance : snare ajoutée au clap, l’écran Pas et les pads les montrent', () => {
  const r = P.fresh('dance');
  assert.deepEqual(P.drumLanes(r).map(([k, , n]) => k + n), ['KGrosse caisse', 'SCaisse claire', 'CClap', 'HCharleston fermé', 'OCharleston ouvert']);
  const sd = (rr, sc) => {
    const p = P.build({ ...rr, scenes: [sc] });
    const t = p.tracks.find((x) => x.band && x.band.key === 'drums:sd');
    return p.scenes[0].data[t.id].steps.slice(0, 16).map((v) => (v ? 1 : 0)).join('');
  };
  assert.equal(sd(r, 'chorus'), '0'.repeat(16), 'la snare ajoutée ne change pas le modèle');
  assert.deepEqual(P.drumLanes(P.fresh('pop')).map(([k]) => k), ['K', 'S', 'H', 'O']);
  const steps = (rr, sc) => {
    const p = P.build({ ...rr, scenes: [sc] });
    const t = p.tracks.find((x) => x.band && x.band.key === 'drums:cp');
    return p.scenes[0].data[t.id].steps.slice(0, 16).map((v) => (v ? 1 : 0)).join('');
  };
  const e = P.startEdit(r, 'drums', 'chorus');
  assert.ok(e.C.includes('x'), 'départ : le clap du motif');
  P.setEdit(r, 'drums', 'chorus', { ...e, C: 'x-x-x-x-x-x-x-x-' });
  assert.equal(steps(r, 'chorus'), '1010101010101010', 'le clap écrit est joué');
  // partie écrite avant la piste Clap : le clap jouait la caisse claire écrite, il la garde
  P.setEdit(r, 'drums', 'verse', { K: 'x---------------', S: '--x-------------', H: '-'.repeat(16), O: '-'.repeat(16) });
  assert.equal(P.editOf(r, 'drums', 'verse').C, undefined);
  assert.equal(steps(r, 'verse'), '0010000000000000');
  assert.equal(P.startEdit(r, 'drums', 'verse').C, '--x-------------');
  assert.equal(sd(r, 'verse'), '0010000000000000', 'la snare écrite est jouée');
});

test('Pas : la partie retouchée remplace le motif dans sa scène, et voyage avec la chanson', () => {
  const r = P.fresh();
  const base = P.build(r);
  const ev = (p, key, sec) => {
    const t = p.tracks.find((x) => x.band.key === key);
    const d = p.scenes.find((s) => s.sec === sec).data[t.id];
    return d.steps || d.events;
  };
  const drums = P.startEdit(r, 'drums', 'verse');
  assert.deepEqual(Object.keys(drums), ['K', 'S', 'C', 'H', 'O']);
  assert.ok(drums.K.includes('x'), 'départ : le groove du modèle');
  P.setEdit(r, 'drums', 'verse', { ...drums, K: 'x---x---x---x---' });
  assert.equal(P.toggleBass([], 4, 7).length, 1);
  P.setEdit(r, 'bass', 'intro', P.toggleBass(P.toggleBass([], 0, 0), 8, 7)); // le modèle ne fait pas jouer la basse dans l'intro
  const keys = P.toggleKeys(P.startEdit(r, 'keys', 'verse'), 2, 'lh');
  assert.equal(keys[2], 'B');
  P.setEdit(r, 'keys', 'verse', P.keysPat(keys));
  const p = P.build(r);
  assert.equal(ev(p, 'drums:bd', 'verse').slice(0, 16).map((v) => (v ? 1 : 0)).join(''), '1000100010001000');
  assert.deepEqual(ev(p, 'bass', 'intro').slice(0, 2).map((e) => [e.step, e.notes[0]]), [[0, 36], [8, 43]], 'Do puis Sol (quinte)');
  assert.notEqual(JSON.stringify(ev(p, 'keys', 'verse')), JSON.stringify(ev(base, 'keys', 'verse')));
  assert.equal(JSON.stringify(ev(p, 'bass', 'chorus')), JSON.stringify(ev(base, 'bass', 'chorus')), 'refrain inchangé');
  assert.deepEqual(Object.keys(p.bassMotifs), [P.bassId(r.edits.intro.bass)], 'la basse écrite voyage avec la chanson');
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(p.phone))).edits, r.edits);
  P.setPart(r, 'bass', 'intro', 'gallop');
  assert.equal(P.editOf(r, 'bass', 'intro'), null, 'un autre motif oublie la retouche');
  P.setPart(r, 'keys', 'verse', 'off');
  assert.ok(!ev(P.build(r), 'keys', 'verse').length, 'Ne joue pas l’emporte');
});

test('Jouer : accord du pas et lignes de basse', () => {
  const r = { ...P.fresh(), mode: 'minor', tonic: 9 };
  assert.equal(P.chordAt(r, 'verse', 0).name, 'Am');
  assert.equal(P.chordAt(r, 'verse', 16).name, 'F');
  assert.equal(P.rowSemis('t', P.chordAt(r, 'verse', 0)), 3);
  assert.equal(P.rowSemis('t', P.chordAt(r, 'verse', 16)), 4);
  assert.deepEqual(P.toggleBass([[0, 4, 0, 0.8]], 0, 0, { keep: true }), [[0, 4, 0, 0.8]], 'enregistré : la note reste');
  assert.deepEqual(P.toggleKeys(['C', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''], 0, 'rh', { tok: 'c', keep: true })[0], 'c');
});

test('Modifier une chanson existante : celle du téléphone, celle de l’ordinateur', () => {
  const r = { ...P.fresh(), tempo: 92, tonic: 2, mode: 'minor', scenes: ['intro', 'verse', 'chorus', 'bridge', 'chorus', 'outro'] };
  const d = JSON.parse(SS.serialize(P.build(r)));
  assert.equal(P.originOf(d), 'phone');
  assert.equal(P.fromProject(d).phone, true, 'faite sur le téléphone');
  delete d.phone; // comme une chanson de l'assistant (le détail : tests/phonepc.test.js)
  assert.equal(P.originOf(d), 'pc');
  const x = P.fromProject(d);
  assert.equal(x.phone, false);
  assert.deepEqual([x.recipe.tempo, x.recipe.tonic, x.recipe.mode, x.recipe.scenes], [92, 2, 'minor', r.scenes]);
  assert.equal(P.partLabel(x.recipe, 'bass', 'verse').name, 'De l’ordinateur');
  assert.equal(P.fromProject({ ...d, timeSig: [7, 8] }), null, '7/8');
  assert.equal(P.fromProject({ ...d, timeSig: [6, 8] }).recipe.meter, '6/8', 'une chanson en 6/8 se modifie aussi');
  assert.equal(P.fromProject({ ...d, tracks: [] }), null, 'sans piste');
});

test('Écoute : M et S coupent ou isolent un musicien sans toucher à la recette', () => {
  const P = SS.phoneSong;
  const r = P.fresh();
  const before = JSON.stringify(r);
  const proj = P.listenMix(P.build(r, { id: 't', title: 't' }), { mute: ['bass'], solo: [] });
  const role = (t) => t.band.key.split(':')[0];
  assert.ok(proj.tracks.some((t) => role(t) === 'bass'));
  proj.tracks.forEach((t) => assert.equal(t.mute, role(t) === 'bass'));
  P.listenMix(proj, { mute: [], solo: ['drums'] });
  proj.tracks.forEach((t) => {
    assert.equal(t.mute, false);
    assert.equal(t.solo, role(t) === 'drums');
  });
  assert.equal(JSON.stringify(r), before);
});

test('Accords par scène : palette, grilles toutes prêtes, chanson construite avec les accords choisis', () => {
  const P = SS.phoneSong;
  const r = P.fresh();
  assert.deepEqual(P.chordList(r, 'verse'), ['I', 'V', 'vi', 'IV']);
  assert.equal(P.chordsEdited(r, 'verse'), false);
  // palette en Do majeur
  const pal = P.palette(r);
  assert.deepEqual(pal.map((c) => c.name), ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°', 'G7', 'B♭', 'Fm', 'A♭', 'E']);
  // chaque grille toute prête redonne les accords de js/harmony.js
  const key = { tonic: 'C', mode: 'major' };
  const grids = P.readyGrids(r);
  assert.ok(grids.length >= 10);
  SS.harmony.progressions(key).forEach((pr) => {
    const g = grids.find((x) => x.id === pr.id);
    assert.ok(g, pr.id);
    pr.chords.forEach((c, i) => {
      const p = SS.bandSong.parseChord(g.toks[i], key);
      assert.equal(p.rootPc, c.rootPc, pr.id + ' ' + g.toks[i]);
      assert.equal(p.type, c.type, pr.id + ' ' + g.toks[i]);
    });
  });
  // accords choisis : affichés, construits, gardés en degrés quand la tonalité change
  P.setChords(r, 'verse', ['vi', 'IV', 'I', 'V', 'nimp']);
  assert.deepEqual(P.chordList(r, 'verse'), ['vi', 'IV', 'I', 'V']);
  assert.equal(P.chordsOf(r, 'verse'), 'Am · F · C · G');
  assert.equal(P.chordAt(r, 'verse', 16).name, 'F');
  r.tonic = 7;
  assert.equal(P.chordsOf(r, 'verse'), 'Em · C · G · D');
  r.tonic = 0;
  const proj = P.build(r, { id: 't', title: 't' });
  assert.ok(proj && proj.tracks.length);
  // relue (fichier, IndexedDB) : les accords restent
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(r))).chords, { verse: ['vi', 'IV', 'I', 'V'] });
  // pas plus d'accords que de mesures (Intro : 4)
  P.setChords(r, 'intro', ['I', 'ii', 'iii', 'IV', 'V', 'vi']);
  assert.equal(P.chordList(r, 'intro').length, 4);
  P.setChords(r, 'verse', null);
  assert.equal(P.chordsEdited(r, 'verse'), false);
});

test('Nappe (téléphone) : absente au départ et dans les recettes déjà faites, modèle par scène, motifs de nappe', () => {
  const r = P.fresh();
  assert.equal(r.mus.pad.on, false);
  const old = JSON.parse(JSON.stringify(r));
  delete old.mus.pad;
  assert.equal(P.clean(old).mus.pad.on, false, 'une chanson faite avant la Nappe ne la gagne pas');
  assert.equal(P.build(r, { id: 't', title: 't' }).tracks.some((t) => t.band.key === 'pad'), false);
  assert.equal(P.sounds('pad')[0].label, 'Cordes');
  r.mus.pad.on = true;
  assert.equal(P.clean(JSON.parse(JSON.stringify(r))).mus.pad.on, true);
  const evOf = (proj, sc) => {
    const t = proj.tracks.find((x) => x.band.key === 'pad');
    return proj.scenes.find((x) => x.sec === sc).data[t.id].events;
  };
  const proj = P.build(r, { id: 't', title: 't' });
  assert.ok(evOf(proj, 'verse').length && evOf(proj, 'verse').every((e) => e.len === 16), 'Couplet : accords tenus');
  assert.deepEqual(P.planPart('pad', 'intro'), { id: 'swell', name: 'Montée douce' });
  assert.ok(P.motifs('pad').includes('pulse8') && P.stars('pad', 'chorus').length);
  P.setPart(r, 'pad', 'verse', 'pulse8');
  assert.ok(evOf(P.build(r, { id: 't', title: 't' }), 'verse').every((e) => e.len === 2), 'Croches');
  P.setPart(r, 'pad', 'verse', 'off');
  assert.equal(evOf(P.build(r, { id: 't', title: 't' }), 'verse').length, 0);
  // relue par « Modifier » : la Nappe et sa partie restent
  P.setPart(r, 'pad', 'verse', 'pulse8');
  const back = P.fromProject(JSON.parse(SS.serialize(P.build(r, { id: 't', title: 't' }))));
  assert.equal(back.recipe.mus.pad.on, true);
});

test('Styles : Pop rock, Dance, Latino, Ambient, Rock, Ballade, Soul, Funk, Reggae, Synthwave, Reggaeton, Techno, Drum & bass, Hip-hop, Orchestre donnent leur départ, leurs sons, leurs motifs et une chanson qui joue', () => {
  assert.deepEqual(P.STYLES.map((s) => s.id), ['pop', 'dance', 'latin', 'ambient', 'rock', 'ballade', 'soul', 'funk', 'reggae', 'synthwave', 'reggaeton', 'techno', 'dnb', 'hiphop', 'orchestre']);
  // une recette d'avant les styles reste en Pop rock
  const old = P.fresh();
  delete old.style;
  assert.equal(P.clean(old).style, 'pop');
  const role = (t) => t.band.key.split(':')[0];
  P.STYLES.forEach((st) => {
    const r = P.fresh(st.id);
    assert.equal(r.style, st.id);
    assert.equal(r.tempo, st.tempo);
    assert.equal(r.mus.pad.on, !!st.padOn);
    r.mus.pad.on = true;
    r.scenes = ['intro', 'verse', 'chorus', 'bridge', 'outro'];
    const proj = P.build(r, { id: 't', title: 't' });
    assert.ok(proj, st.id);
    assert.ok(proj.tracks.every((t) => t.band.style === st.band), st.id + ' : pistes du modèle');
    // chaque musicien qui joue dans le modèle a des notes dans la scène
    proj.scenes.forEach((sc) => {
      ['drums', 'bass', 'keys', 'pad'].forEach((mu) => {
        const n = proj.tracks.filter((t) => role(t) === mu).reduce((a, t) => a + (((sc.data[t.id] || {}).events || []).length + ((sc.data[t.id] || {}).steps || []).filter(Boolean).length), 0);
        assert.equal(n > 0, P.partLabel(r, mu, sc.sec).plays, `${st.id} ${sc.sec} ${mu}`);
      });
    });
    ['drums', 'bass', 'keys', 'pad'].forEach((mu) => {
      assert.ok(P.motifs(mu, r).length, `${st.id} ${mu} : motifs`);
      assert.ok(P.stars(mu, 'verse', r).every((id) => P.motifs(mu, r).includes(id)), `${st.id} ${mu} : ★ parmi les motifs`);
      assert.ok(P.sounds(mu, r).every((s) => !s.tok.startsWith('j:')), 'pas de Juno');
    });
    // relue par Modifier (chanson du téléphone, puis chanson de l'assistant du même modèle)
    assert.equal(P.fromProject(JSON.parse(SS.serialize(proj))).recipe.style, st.id);
    const pc = JSON.parse(SS.serialize(proj));
    delete pc.phone;
    assert.equal(P.fromProject(pc).recipe.style, st.id);
  });
  assert.equal(P.planPart('bass', 'verse', P.fresh('latin')).id, 'tumbao23');
  assert.equal(P.planPart('keys', 'verse', P.fresh('dance')).id, 'house');
  assert.equal(P.chordsOf(P.fresh('latin'), 'chorus'), 'Am · Dm · E7 · Am');
});

test('Musiciens : ajouter et retirer, un second Clavier avec sa propre partie', () => {
  const r = P.fresh();
  assert.deepEqual(P.players(r).map((m) => m.id), ['drums', 'bass', 'keys']);
  assert.equal(P.canAdd(r, 'drums'), false, 'une seule Batterie');
  assert.equal(P.addPlayer(r, 'keys'), 'keys2');
  assert.equal(P.playerInfo('keys2').label, 'Clavier 2');
  assert.equal(P.canAdd(r, 'keys'), false, 'deux Claviers au plus');
  // Clavier 2 : sa propre piste (musicien ajouté x2), sa partie dans chaque scène, autre que celle du Clavier
  let proj = P.build(r);
  const k2 = proj.tracks.find((t) => P.playerOfTrack(t) === 'keys2');
  assert.equal(k2.band.musician, 'x2');
  const verse = proj.scenes.find((s) => s.sec === 'verse');
  assert.ok(verse.data[k2.id].events.length > 0);
  assert.notEqual(P.planPart('keys2', 'verse', r).id, P.planPart('keys', 'verse', r).id);
  // une partie à lui : « Ne joue pas » ne fait taire que lui
  P.setPart(r, 'keys2', 'verse', 'off');
  proj = P.build(r);
  const v2 = proj.scenes.find((s) => s.sec === 'verse');
  const k1 = proj.tracks.find((t) => P.playerOfTrack(t) === 'keys');
  assert.equal(v2.data[proj.tracks.find((t) => P.playerOfTrack(t) === 'keys2').id].events.length, 0);
  assert.ok(v2.data[k1.id].events.length > 0, 'le Clavier joue encore');
  // M et S par musicien
  P.listenMix(proj, { mute: ['keys2'], solo: [] });
  proj.tracks.forEach((t) => assert.equal(t.mute, P.playerOfTrack(t) === 'keys2'));
  // retour sur le téléphone, et depuis l'ordinateur (musicien ajouté de l'assistant)
  const d = JSON.parse(SS.serialize(proj));
  assert.deepEqual(P.players(P.fromProject(d).recipe).map((m) => m.id), ['drums', 'bass', 'keys', 'keys2']);
  delete d.phone;
  assert.deepEqual(P.players(P.fromProject(d).recipe).map((m) => m.id), ['drums', 'bass', 'keys', 'keys2']);
  assert.deepEqual(P.players(P.fromProject({ ...d, tracks: [...d.tracks, { ...k2, id: 'zz', band: { ...k2.band, musician: 'x7' } }] }).recipe).map((m) => m.id), ['drums', 'bass', 'keys', 'keys2', 'ordA'], 'un troisième Clavier, gardé tel quel');
  // retirer oublie ses parties et ses retouches ; il reste toujours un musicien
  P.setEdit(r, 'keys2', 'chorus', 'C . . . C . . . C . . . C . . .');
  assert.equal(P.hasEdits(r, 'keys2'), true);
  P.removePlayer(r, 'keys2');
  assert.equal(P.hasEdits(r, 'keys2'), false);
  assert.equal(P.partLabel(r, 'keys2', 'verse').id, null);
  // 6 au plus ; une recette d'avant reste la même
  ['bass', 'pad', 'keys', 'pad'].forEach((k) => P.addPlayer(r, k));
  assert.equal(P.players(r).length, P.MAX_PLAYERS);
  assert.equal(P.addPlayer(r, 'bass'), null);
  const old = { v: 1, tempo: 100, tonic: 0, mode: 'major', mus: { drums: { on: true, pick: 0 }, bass: { on: true, pick: 0 }, keys: { on: true, pick: 0 } }, scenes: ['verse'] };
  assert.deepEqual(P.players(P.clean(old)).map((m) => m.id), ['drums', 'bass', 'keys']);
});

test('Répétitions : chaque scène jouée ×1 à ×8, durée, blocs ×n, aller-retour', () => {
  const r = P.fresh();
  const s0 = P.seconds(r);
  assert.equal(r.reps, undefined, 'toutes à ×1 : rien de rangé');
  P.setRep(r, 1, 2);
  P.setRep(r, 2, 12);
  assert.deepEqual([P.repOf(r, 1), P.repOf(r, 2)], [2, P.REPS_MAX]);
  assert.equal(P.seconds(r) > s0, true);
  P.moveScene(r, 2, 1);
  assert.deepEqual([r.scenes[1], P.repOf(r, 1), P.repOf(r, 2)], ['chorus', 8, 2]);
  assert.equal(P.duplicateScene(r, 1), 2);
  assert.deepEqual([r.scenes[2], P.repOf(r, 2)], ['chorus2', 8]);
  P.removeScene(r, 2);
  assert.equal(r.types, undefined, 'la dernière scène dupliquée retirée emporte ses réglages');
  P.addScene(r, 'bridge');
  assert.equal(P.repOf(r, r.scenes.length - 1), 1);
  P.removeScene(r, 0);
  assert.deepEqual(r.reps.slice(0, 2), [8, 2]);
  const proj = P.build(r);
  assert.deepEqual(proj.song.slice(0, 2).map((b) => b.repeat), [8, 2]);
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(r))).reps, r.reps);
  const d = JSON.parse(SS.serialize(proj));
  delete d.phone; // chanson de l'assistant : le ×n du bloc
  const x = P.fromProject(d).recipe;
  assert.deepEqual([x.scenes, x.reps], [r.scenes, r.reps]);
  P.setRep(r, 0, 1);
  P.setRep(r, 1, 1);
  assert.equal(r.reps, undefined);
});

test('Dupliquer : un nouveau type indépendant, sa couleur ; Renommer', () => {
  const r = P.fresh();
  P.setBars(r, 'verse', 12);
  P.setPart(r, 'bass', 'verse', P.motifs('bass', r)[0]);
  const i = P.duplicateScene(r, 1); // le premier Couplet
  assert.equal(i, 2);
  assert.equal(r.scenes[2], 'verse2');
  const t = P.sceneType('verse2', r);
  assert.deepEqual([t.label, t.base], ['Couplet 2', 'verse']);
  assert.notEqual(t.color, P.sceneType('verse', r).color, 'une couleur à elle');
  assert.deepEqual([P.barsOf('verse2', r), r.parts.verse2.bass], [12, r.parts.verse.bass], 'copie des réglages');
  // indépendante : changer la copie ne touche pas l'original
  P.setBars(r, 'verse2', 4);
  P.setPart(r, 'bass', 'verse2', 'off');
  assert.deepEqual([P.barsOf('verse', r), r.parts.verse.bass !== 'off'], [12, true]);
  assert.equal(P.planPart('drums', 'verse2', r).id, P.planPart('drums', 'verse', r).id, 'le jeu du type d’origine');
  // une deuxième copie : numéro et couleur suivants
  P.duplicateScene(r, 2);
  assert.equal(r.scenes[3], 'verse3');
  assert.notEqual(P.sceneType('verse3', r).color, t.color);
  // Renommer : partout où la scène revient ; nom vide ou pris refusé
  assert.equal(P.renameScene(r, 'verse2', '  Couplet   calme '), true);
  assert.equal(P.sceneType('verse2', r).label, 'Couplet calme');
  assert.equal(P.renameScene(r, 'verse3', 'couplet CALME'), false);
  assert.equal(P.renameScene(r, 'verse3', '   '), false);
  assert.equal(P.renameScene(r, 'chorus', 'Refrain final'), true);
  const proj = P.build(r);
  assert.deepEqual(proj.song.map((b) => proj.scenes.find((s) => s.id === b.scene).name).slice(0, 5), ['Intro', 'Couplet', 'Couplet calme', 'Couplet 3', 'Refrain final']);
  const c = P.clean(JSON.parse(JSON.stringify(r)));
  assert.deepEqual([c.scenes, c.types, c.bars], [r.scenes, r.types, r.bars]);
  assert.equal(P.renameScene(r, 'chorus', 'Refrain'), true);
  assert.equal(r.types.chorus, undefined, 'le nom d’origine : rien de rangé');
});

test('Renommer un musicien : nom partout, pistes, nom vide ou pris refusé', () => {
  const r = P.fresh();
  P.addPlayer(r, 'keys'); // keys2 : « Clavier 2 »
  assert.equal(P.playerInfo('keys2', r).label, 'Clavier 2');
  assert.equal(P.renamePlayer(r, 'keys2', '  Orgue   Hammond '), true);
  assert.equal(P.playerInfo('keys2', r).label, 'Orgue Hammond');
  assert.equal(P.players(r).find((m) => m.id === 'keys2').label, 'Orgue Hammond');
  assert.equal(P.renamePlayer(r, 'keys', 'orgue hammond'), false, 'déjà pris');
  assert.equal(P.renamePlayer(r, 'keys', ' '), false, 'vide');
  assert.equal(P.renamePlayer(r, 'drums', 'Batterie jazz'), true);
  const proj = P.build(r);
  const names = proj.tracks.map((t) => t.name);
  assert.ok(names.includes('Orgue Hammond'), names.join(', '));
  assert.ok(names.some((n) => /^Batterie jazz · /.test(n)), names.join(', '));
  assert.equal(P.clean(JSON.parse(JSON.stringify(r))).mus.keys2.name, 'Orgue Hammond');
  assert.equal(P.renamePlayer(r, 'keys2', 'Clavier 2'), true);
  assert.equal(r.mus.keys2.name, undefined, 'le nom d’origine : rien de rangé');
  P.removePlayer(r, 'drums');
  assert.equal(r.mus.drums.name, undefined, 'retiré : le nom est oublié');
});

test('Mixeur : volume et panoramique par musicien, rangés dans la chanson', () => {
  const r = P.fresh();
  P.addPlayer(r, 'keys');
  const base = P.build(r);
  const vol = (proj, id) => proj.tracks.find((t) => P.playerOfTrack(t) === id).volume;
  const pan = (proj, id) => proj.tracks.find((t) => P.playerOfTrack(t) === id).mix.pan;
  P.setMixer(r, 'bass', { db: 6 });
  P.setMixer(r, 'keys2', { pan: -40 });
  P.setMixer(r, 'keys', { db: P.DB_MIN });
  const proj = P.build(r);
  assert.ok(Math.abs(vol(proj, 'bass') / vol(base, 'bass') - 2) < 0.02, '+6 dB');
  assert.equal(vol(proj, 'keys'), 0, 'coupé');
  assert.ok(Math.abs(pan(proj, 'keys2') - (pan(base, 'keys2') - 0.4)) < 0.011);
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(r))).mixer, r.mixer);
  P.removePlayer(r, 'keys2');
  assert.equal(r.mixer.keys2, undefined);
  P.setMixer(r, 'bass', null);
  P.setMixer(r, 'keys', null);
  assert.equal(r.mixer, undefined, 'tout au mix auto : rien de rangé');
});

test('Clavier de pads : notes écrites au pas (fixes), Basse une note par pas, Clavier jusqu’à 6', () => {
  const r = P.fresh();
  // nettoyage : hors limites retirés, une note par pas à la Basse, 6 au Clavier
  assert.deepEqual(P.cleanAbs([[0, 2, 36, 0.8], [0, 2, 40, 0.8], [16, 1, 36], [3, 99, 38, 2]], 'bass').abs, [[0, 2, 36, 0.8], [3, 13, 38, 1]]);
  assert.equal(P.cleanAbs([0, 1, 2, 3, 4, 5, 6, 7].map((k) => [4, 4, 60 + k, 0.7]), 'keys').abs.length, 6);
  // la partie de départ : les notes que joue le musicien dans la première mesure
  const start = P.startAbs(r, 'bass', 'verse');
  assert.ok(start.length > 0 && start.every((x) => x[0] >= 0 && x[0] < P.STEPS));
  // notes écrites : elles remplacent la partie, répétées à chaque mesure, et ne suivent pas les accords
  const abs = [[0, 4, 33, 0.95], [8, 2, 45, 0.45]];
  const r2 = P.fresh();
  P.setEdit(r2, 'bass', 'verse', { abs });
  assert.deepEqual(P.startAbs(r2, 'bass', 'verse'), abs);
  const proj = P.build({ ...r2, scenes: ['verse'] });
  const t = proj.tracks.find((x) => P.playerOfTrack(x) === 'bass');
  const sc = proj.scenes[0];
  const ev = sc.data[t.id].events;
  assert.equal(ev.length, 2 * sc.bars);
  assert.deepEqual(ev.filter((e) => e.notes[0] === 33).map((e) => e.step), Array.from({ length: sc.bars }, (_, b) => b * 16));
  // Clavier : un accord sur un pas = un seul événement à plusieurs notes
  const r3 = P.fresh();
  P.setEdit(r3, 'keys', 'verse', { abs: [[0, 8, 60, 0.7], [0, 8, 64, 0.7], [0, 8, 67, 0.7]] });
  const p3 = P.build({ ...r3, scenes: ['verse'] });
  const k = p3.tracks.find((x) => P.playerOfTrack(x) === 'keys');
  assert.deepEqual(p3.scenes[0].data[k.id].events[0].notes, [60, 64, 67]);
  assert.deepEqual(P.scalePcs({ tonic: 9, mode: 'minor' }), [9, 11, 0, 2, 4, 5, 7]);
});

test('Mesures par scène et longueur des accords (½, 1, 2, 4 mesures)', () => {
  const r = P.fresh();
  assert.equal(P.barsOf('verse', r), 8);
  P.setBars(r, 'verse', 12);
  assert.equal(P.barsOf('verse', r), 12);
  assert.equal(P.build({ ...r, scenes: ['verse'] }).scenes[0].bars, 12);
  // accords : C sur 2 mesures, G 1, Am et F d'une demi-mesure chacun (dans la même mesure)
  P.setChords(r, 'verse', ['I', 'V', 'vi', 'IV'], [2, 1, 0.5, 0.5]);
  assert.deepEqual(P.chordGrid(r, 'verse').map((c) => c.len), [2, 1, 0.5, 0.5]);
  assert.equal(P.chordsOf(r, 'verse'), 'C · G · Am · F');
  assert.deepEqual([0, 16, 32, 48, 56, 64].map((st) => P.chordAt(r, 'verse', st).name), ['C', 'C', 'G', 'Am', 'F', 'C']);
  // une demi-mesure seule en fin de grille devient une mesure ; la grille ne dépasse pas la scène
  P.setChords(r, 'verse', ['I', 'V'], [1, 0.5]);
  assert.deepEqual(P.chordGrid(r, 'verse').map((c) => c.len), [1, 1]);
  P.setBars(r, 'verse', 2);
  P.setChords(r, 'verse', ['I', 'V', 'vi'], [2, 2, 1]);
  assert.deepEqual(P.chordGrid(r, 'verse').map((c) => c.tok), ['I']);
  // aller-retour par clean, retour à la longueur du modèle
  P.setBars(r, 'verse', 12);
  P.setChords(r, 'verse', ['I', 'V', 'vi', 'IV'], [2, 1, 0.5, 0.5]);
  const c = P.clean(JSON.parse(JSON.stringify(r)));
  assert.deepEqual(c.bars, { verse: 12 });
  assert.deepEqual(c.chordLen, { verse: [2, 1, 0.5, 0.5] });
  P.setBars(r, 'verse', 8);
  assert.equal(r.bars, undefined);
});

test('Cuivres : une section (formation du style) ou un soliste, avec leurs jeux par scène', () => {
  const r = { ...P.fresh(), scenes: ['intro', 'verse', 'chorus', 'bridge', 'outro'] };
  assert.equal(P.addPlayer(r, 'horns'), 'horns');
  assert.equal(P.addPlayer(r, 'horns'), 'horns2');
  assert.equal(P.sounds('horns', r)[0].label, 'Section Rock à cuivres', 'Pop rock : la formation rock d’abord');
  assert.equal(P.sounds('horns', 'latin')[0].tok, 'f:salsa');
  P.setPart(r, 'horns', 'verse', 'antic');
  P.setPick(r, 'horns2', P.sounds('horns2', r).findIndex((s) => s.tok === 's:tb'));
  assert.deepEqual(P.hornOf('horns2', r), { solo: true, inst: 'tb' });
  // le soliste : le thème au refrain, un solo au pont, rien au couplet
  assert.equal(P.partLabel(r, 'horns2', 'chorus').name, 'Thème');
  assert.equal(P.partLabel(r, 'horns2', 'bridge').name, 'Solo');
  assert.equal(P.partLabel(r, 'horns2', 'verse').plays, false);
  const proj = P.build(r);
  const sec = proj.tracks.filter((t) => P.playerOfTrack(t) === 'horns');
  const solo = proj.tracks.filter((t) => P.playerOfTrack(t) === 'horns2');
  assert.deepEqual(sec.map((t) => t.band.key), ['horns:rock-tp', 'horns:rock-ts', 'horns:rock-tb']);
  assert.equal(solo.length, 1);
  const ev = (sc, t) => (proj.scenes.find((x) => x.sec === sc).data[t.id] || {}).events || [];
  assert.ok(proj.scenes.every((sc) => sec.every((t) => ev(sc.sec, t).length > 0)), 'la section joue dans toutes les scènes');
  assert.equal(ev('verse', solo[0]).length, 0);
  const notes = ev('bridge', solo[0]).flatMap((e) => e.notes);
  assert.ok(notes.length > 8 && notes.every((n) => n >= 40 && n <= 72), 'le solo de trombone reste dans sa tessiture');
  // un autre son : les jeux de section ne valent plus pour un soliste
  P.setPick(r, 'horns', P.sounds('horns', r).findIndex((s) => s.tok === 's:tp'));
  assert.equal(P.partLabel(r, 'horns', 'verse').name, 'Ne joue pas');
  const back = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(back.mus.horns2.on, true);
  assert.deepEqual(P.hornOf('horns2', back), { solo: true, inst: 'tb' });
});

test('Cuivres soliste : notes écrites au clavier de pads (Pas, Jouer), même là où le modèle se tait', () => {
  const r = { ...P.fresh(), scenes: ['verse', 'chorus'] };
  P.addPlayer(r, 'horns');
  P.setPick(r, 'horns', P.sounds('horns', r).findIndex((s) => s.tok === 's:tp'));
  assert.equal(P.partLabel(r, 'horns', 'verse').plays, false);
  P.setEdit(r, 'horns', 'verse', { abs: [[0, 4, 72, 0.8], [0, 2, 76, 0.8], [8, 4, 74, 0.7]] });
  assert.deepEqual(P.editOf(r, 'horns', 'verse').abs, [[0, 4, 72, 0.8], [8, 4, 74, 0.7]], 'une note à la fois');
  assert.equal(P.partLabel(r, 'horns', 'verse').plays, true);
  const proj = P.build(r);
  const t = proj.tracks.find((x) => P.playerOfTrack(x) === 'horns');
  const sc = proj.scenes.find((x) => x.sec === 'verse');
  const ev = sc.data[t.id].events;
  assert.equal(ev.length, 2 * (sc.bars || 1));
  assert.deepEqual(ev.slice(0, 2).map((e) => e.notes[0]), [72, 74]);
  // en section, les notes écrites sont oubliées
  P.setPick(r, 'horns', 0);
  assert.equal(P.editOf(r, 'horns', 'verse'), null);
});

test('Guitariste : acoustique (arpèges, grattages) ou électrique (accords, riffs, solos)', () => {
  const r = { ...P.fresh(), scenes: ['intro', 'verse', 'chorus', 'bridge', 'outro'] };
  assert.equal(P.addPlayer(r, 'guitar'), 'guitar');
  assert.equal(P.addPlayer(r, 'guitar'), 'guitar2');
  assert.equal(P.sounds('guitar', r)[0].label, 'Guitare folk', 'Pop rock : la folk d’abord');
  assert.equal(P.sounds('guitar', 'latin')[0].tok, 'gm_acoustic_guitar_nylon');
  P.setPick(r, 'guitar2', P.sounds('guitar2', r).findIndex((s) => s.tok === 'gm_overdriven_guitar'));
  assert.equal(P.guitarOf('guitar', r).electric, false);
  assert.equal(P.guitarOf('guitar2', r).electric, true);
  // jeux de chaque guitare, en 4/4
  const jeux = (id) => new Set(P.motifs(id, r).map((m) => P.motifSub(id, m)));
  assert.deepEqual([...jeux('guitar')], ['Arpèges', 'Accords']);
  assert.deepEqual([...jeux('guitar2')], ['Accords', 'Riffs', 'Solos']);
  ['guitar', 'guitar2'].forEach((id) => P.motifs(id, r).forEach((m) => assert.ok(P.motifName(id, m, r) && P.motifName(id, m, r) !== m && P.motifName(id, m, r) !== 'undefined', m)));
  assert.ok(!P.motifs('guitar', r).includes('g:folk68') && !P.motifs('guitar', r).includes('g:palm'), 'pas de 6/8 ni d’étouffés en acoustique');
  // le modèle : la folk arpège à l'intro et gratte au refrain ; l'électrique prend le solo du pont
  assert.equal(P.motifSub('guitar', P.planPart('guitar', 'intro', r).id), 'Arpèges');
  assert.equal(P.motifSub('guitar', P.planPart('guitar', 'chorus', r).id), 'Accords');
  assert.equal(P.partLabel(r, 'guitar2', 'bridge').name, 'Solo');
  ['intro', 'verse', 'chorus', 'bridge', 'outro'].forEach((sc) => assert.ok(P.stars('guitar2', sc, r).length >= 2, sc));
  const proj = P.build(r);
  const of = (id) => proj.tracks.filter((t) => P.playerOfTrack(t) === id);
  assert.deepEqual(of('guitar').map((t) => t.band.key), ['guitar']);
  assert.deepEqual(of('guitar2').map((t) => t.band.key), ['guitar', 'lead']);
  const ev = (sc, t) => (proj.scenes.find((x) => x.sec === sc).data[t.id] || {}).events || [];
  const [rhy, lead] = of('guitar2');
  assert.ok(proj.scenes.every((sc) => ev(sc.sec, of('guitar')[0]).length > 0), 'la folk joue partout');
  assert.ok(ev('verse', rhy).length > 0 && ev('verse', lead).length === 0);
  assert.ok(ev('bridge', rhy).length === 0 && ev('bridge', lead).length > 4, 'au pont, le solo remplace les accords');
  // une guitare classique ne garde pas le solo ; la recette se relit
  P.setPart(r, 'guitar2', 'verse', 'r:penta');
  P.setPick(r, 'guitar2', P.sounds('guitar2', r).findIndex((s) => s.tok === 'gm_acoustic_guitar_nylon'));
  assert.equal(P.partLabel(r, 'guitar2', 'verse').id, null);
  const back = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(back.mus.guitar2.on, true);
  assert.equal(P.guitarOf('guitar2', back).tok, 'gm_acoustic_guitar_nylon');
});

test('Guitariste : notes écrites au pas (une ligne ou des accords), même à la place du solo', () => {
  const r = { ...P.fresh(), scenes: ['verse', 'bridge'] };
  P.addPlayer(r, 'guitar');
  P.setPick(r, 'guitar', P.sounds('guitar', r).findIndex((s) => s.tok === 'gm_overdriven_guitar'));
  assert.equal(P.partLabel(r, 'guitar', 'bridge').name, 'Solo');
  const many = [0, 1, 2, 3, 4, 5, 6].map((k) => [0, 4, 52 + k * 5, 0.8]);
  P.setEdit(r, 'guitar', 'verse', { abs: many });
  assert.equal(P.editOf(r, 'guitar', 'verse').abs.length, 6, 'un accord de 6 notes au plus');
  P.setEdit(r, 'guitar', 'bridge', { abs: [[0, 2, 76, 0.8], [2, 2, 79, 0.8], [4, 4, 81, 0.9]] });
  const proj = P.build(r);
  const [gt, lead] = proj.tracks.filter((t) => P.playerOfTrack(t) === 'guitar');
  const sc = proj.scenes.find((x) => x.sec === 'bridge');
  assert.deepEqual(sc.data[gt.id].events.slice(0, 3).map((e) => e.notes), [[76], [79], [81]]);
  assert.equal(((sc.data[lead.id] || {}).events || []).length, 0, 'le solo du moteur se tait');
  assert.equal(P.startAbs(r, 'guitar', 'bridge').length, 3);
  const back = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(P.editOf(back, 'guitar', 'bridge').abs.length, 3);
});

test('Guitariste : bends (notes écrites des électriques, solo du moteur)', () => {
  const r = { ...P.fresh(), scenes: ['verse', 'bridge'] };
  P.addPlayer(r, 'guitar');
  P.addPlayer(r, 'guitar');
  P.setPick(r, 'guitar2', P.sounds('guitar2', r).findIndex((s) => s.tok === 'gm_overdriven_guitar'));
  assert.equal(P.canBend(r, 'guitar'), false, 'la folk ne bende pas');
  assert.equal(P.bendsOn(r, 'guitar2'), true, 'saturée : bends du solo allumés d’office');
  P.setEdit(r, 'guitar2', 'verse', { abs: [[0, 4, 76, 0.8, { amt: 1, kind: 'back' }], [4, 4, 74, 0.8, { amt: 4 }], [8, 4, 72, 0.8]] });
  assert.deepEqual(P.editOf(r, 'guitar2', 'verse').abs.map((x) => x[4] || null), [{ amt: 1, kind: 'back' }, null, null], 'bend inconnu oublié');
  const proj = P.build(r);
  const [gt, lead] = proj.tracks.filter((t) => P.playerOfTrack(t) === 'guitar2');
  const ev = (sc, t) => (proj.scenes.find((x) => x.sec === sc).data[t.id] || {}).events || [];
  assert.deepEqual(ev('verse', gt)[0].bend, { amt: 1, kind: 'back' });
  assert.equal(ev('verse', gt)[1].bend, undefined);
  const solo = ev('bridge', lead);
  assert.ok(solo.some((e) => e.bend && e.bend.amt === 1), 'le solo du moteur pousse des notes');
  // interrupteur éteint : le solo reste droit
  P.setBends(r, 'guitar2', false);
  const p2 = P.build(r);
  const lead2 = p2.tracks.filter((t) => P.playerOfTrack(t) === 'guitar2')[1];
  assert.ok(p2.scenes.find((x) => x.sec === 'bridge').data[lead2.id].events.every((e) => !e.bend));
  assert.equal(P.clean(JSON.parse(JSON.stringify(r))).mus.guitar2.bends, false);
  // autoBends : une note longue sur deux part un ton plus bas, la fin de phrase vibre
  const out = P.autoBends([{ step: 0, len: 4, notes: [72] }, { step: 4, len: 4, notes: [74] }, { step: 8, len: 6, notes: [76] }]);
  assert.deepEqual(out.map((e) => [e.notes[0], e.bend && e.bend.kind]), [[70, 'hold'], [74, undefined], [76, 'vib']]);
});

test('Longueur de la piste écrite : un diviseur de la scène, recopiée en rallongeant, gardée en raccourcissant', () => {
  const r = P.fresh();
  assert.equal(P.barsOf('verse', r), 8);
  assert.deepEqual(P.loopChoices(8), [1, 2, 4, 8]);
  assert.deepEqual(P.loopChoices(12), [1, 2, 3, 4, 6, 12]);
  assert.equal(P.loopOf(r, 'bass', 'verse'), 1);
  assert.equal(P.setLoop(r, 'bass', 'verse', 3), false, '3 ne tombe pas juste dans 8 mesures');
  // Basse : une mesure, puis 4 (recopiée), puis une note changée dans la mesure 3
  P.setEdit(r, 'bass', 'verse', { abs: [[0, 4, 33, 0.9], [8, 2, 45, 0.5]] });
  assert.ok(P.setLoop(r, 'bass', 'verse', 4));
  assert.equal(P.loopOf(r, 'bass', 'verse'), 4);
  const e = P.editOf(r, 'bass', 'verse');
  assert.deepEqual(e.abs.map((x) => x[0]), [0, 8, 16, 24, 32, 40, 48, 56]);
  P.setEdit(r, 'bass', 'verse', { ...e, abs: e.abs.map((x) => (x[0] === 40 ? [40, 2, 47, 0.5] : x)) });
  const evOf = (rr, sec, mu) => {
    const p = P.build({ ...rr, scenes: [sec] });
    const t = p.tracks.find((x) => P.playerOfTrack(x) === mu);
    return p.scenes[0].data[t.id];
  };
  const ev = evOf(r, 'verse', 'bass').events;
  assert.equal(ev.length, 16, '4 mesures × 2 notes, deux fois sur 8 mesures');
  assert.deepEqual(ev.filter((x) => x.notes[0] === 47).map((x) => x.step), [40, 104]);
  // raccourcir à 2 : on n'entend que les 2 premières mesures, les autres restent écrites et reviennent à 4
  P.setLoop(r, 'bass', 'verse', 2);
  assert.ok(!evOf(r, 'verse', 'bass').events.some((x) => x.notes[0] === 47));
  assert.equal(P.clean(JSON.parse(JSON.stringify(r))).edits.verse.bass.top, 4, 'les mesures en trop voyagent avec la chanson');
  P.setLoop(r, 'bass', 'verse', 4);
  assert.ok(evOf(r, 'verse', 'bass').events.some((x) => x.notes[0] === 47));
  // la scène passe à 6 mesures : une piste de 4 joue 3 mesures (la plus grande qui tombe juste)
  P.setBars(r, 'verse', 6);
  assert.equal(P.loopOf(r, 'bass', 'verse'), 3);
  assert.equal(evOf(r, 'verse', 'bass').events.length, 12);
  // Batterie : 2 mesures, la 2e avec un roulement de caisse claire
  const r2 = P.fresh();
  P.setEdit(r2, 'drums', 'verse', { K: 'x---x---x---x---', S: '----x-------x---', H: '-'.repeat(16), O: '-'.repeat(16) });
  P.setLoop(r2, 'drums', 'verse', 2);
  const d = P.editOf(r2, 'drums', 'verse');
  assert.equal(d.K.length, 32);
  assert.equal(d.len, 2);
  P.setEdit(r2, 'drums', 'verse', { ...d, S: d.S.slice(0, 28) + 'xxxx' });
  const p2 = P.build({ ...r2, scenes: ['verse'] });
  const sd = p2.tracks.find((x) => x.band && x.band.key === 'drums:sd');
  const st = p2.scenes[0].data[sd.id].steps.map((v) => (v ? 1 : 0)).join('');
  assert.equal(st.slice(0, 32), '0000100000001000' + '0000100000001111');
  assert.equal(st.slice(32, 64), st.slice(0, 32), 'la piste de 2 mesures se répète');
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(r2))).edits, r2.edits);
});

test('Tenue : relâchement du son par musicien, rangé dans la recette et posé sur ses pistes', () => {
  const r = P.fresh();
  assert.equal(P.tenueOf(r, 'keys'), 'normal');
  const base = P.build(r);
  const keys0 = base.tracks.find((t) => P.playerOfTrack(t) === 'keys' && t.type !== 'drum');
  const rel0 = SS.soundParams(keys0).release;
  P.setTenue(r, 'keys', 'vlong');
  P.setTenue(r, 'bass', 'dry');
  P.setTenue(r, 'drums', 'long');
  assert.equal(P.tenueOf(r, 'drums'), 'normal', 'pas de tenue pour la batterie');
  const back = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(P.tenueOf(back, 'keys'), 'vlong');
  assert.equal(P.tenueOf(back, 'bass'), 'dry');
  const proj = P.build(back);
  const keys = proj.tracks.find((t) => P.playerOfTrack(t) === 'keys' && t.type !== 'drum');
  const bass = proj.tracks.find((t) => P.playerOfTrack(t) === 'bass' && t.type !== 'drum');
  assert.equal(SS.soundParams(keys).release, Math.max(rel0, 3));
  assert.ok(SS.soundParams(bass).release <= 0.04);
  // changée sur une piste déjà construite : retour à Normale = le son d'origine
  P.tenueTrack(keys, 'long');
  assert.equal(SS.soundParams(keys).release, Math.max(rel0, 1.2));
  P.tenueTrack(keys, 'normal');
  assert.equal(SS.soundParams(keys).release, rel0);
  P.setTenue(r, 'keys', 'normal');
  assert.equal(r.mus.keys.tenue, undefined);
});

test('Pencher le téléphone : un effet par musicien (Filtre ou Vibrato), gardé dans la recette', () => {
  const r = P.fresh();
  assert.equal(P.tiltOf(r, 'keys'), 'filter');
  P.setTilt(r, 'keys', 'vib');
  P.setTilt(r, 'drums', 'vib');
  assert.equal(P.tiltOf(r, 'drums'), 'filter', 'pas d’effet penché pour la batterie');
  const back = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(P.tiltOf(back, 'keys'), 'vib');
  assert.equal(P.tiltOf(back, 'bass'), 'filter');
  P.setTilt(r, 'keys', 'filter');
  assert.equal(r.mus.keys.tilt, undefined);
});

test('Pencher le téléphone : angle → valeur de -1 à 1, zone morte et pleine course à 30°', () => {
  require('../js/phonetilt.js');
  const T = SS.phoneTilt;
  assert.equal(T.amount(52, 50), 0, 'zone morte');
  assert.equal(T.amount(90, 50), 1);
  assert.equal(T.amount(10, 50), -1);
  assert.ok(Math.abs(T.amount(67, 50) - 0.5) < 1e-9);
  assert.ok(Math.abs(T.amount(-173, 170) - T.amount(187, 170)) < 1e-9, 'passage par ±180°');
  // haut du téléphone au loin (beta diminue) : fb positif ; penché à droite (gamma augmente) : lr positif
  const v = T.read({ beta: 15, gamma: 40 }, { beta: 45, gamma: 0 });
  assert.equal(v.fb, 1);
  assert.equal(v.lr, 1);
});

test('mesure de la chanson : 4/4 par défaut, 3/4, 5/4, 6/8, 12/8 (pas par mesure, motifs, chanson construite)', () => {
  const r = P.fresh();
  assert.equal(P.meterOf(r), '4/4');
  assert.equal(r.meter, undefined, '4/4 : rien dans la recette');
  const spb = { '4/4': 16, '3/4': 12, '5/4': 20, '6/8': 12, '12/8': 24 };
  for (const m of ['3/4', '5/4', '6/8', '12/8', '4/4']) {
    assert.ok(P.setMeter(r, m) || m === '4/4');
    assert.equal(P.STEPS, spb[m]);
    const proj = P.build(r);
    assert.deepEqual(proj.timeSig, m.split('/').map(Number));
    assert.ok(P.motifs('drums', r).every((id) => P.motifs('drums', r).length && (m === '4/4' || SS.drumPattern(m, id))), 'batterie : motifs de la mesure');
    ['drums', 'bass', 'keys', 'guitar'].forEach((mu) => assert.ok(P.stars(mu, 'verse', { ...r, mus: { ...r.mus, guitar: { on: true, pick: 0 } } }).length, `${m} : ★ ${mu}`));
    if (m !== '4/4') assert.ok(P.motifs('bass', r).every((id) => SS.bandSong.meterOK('bass', id, m)), 'basse dans la mesure');
  }
  assert.equal(P.setMeter(r, '4/4'), false, 'déjà en 4/4');
  assert.equal(P.setMeter(r, '7/8'), false, 'mesure inconnue');
});

test('changer de mesure efface les parties écrites et les motifs qui n’y vont pas ; la recette garde sa mesure', () => {
  const r = P.fresh();
  P.setPart(r, 'drums', 'verse', P.motifs('drums', r)[0]);
  P.setPart(r, 'keys', 'chorus', 'off');
  P.setEdit(r, 'bass', 'verse', { abs: [[0, 4, 40, 0.8]] });
  assert.equal(P.editCount(r), 1);
  P.setMeter(r, '6/8');
  assert.equal(P.editCount(r), 0);
  assert.equal(P.partLabel(r, 'drums', 'verse').id, null, 'motif de 4/4 oublié');
  assert.equal(P.partLabel(r, 'keys', 'chorus').id, 'off', '« Ne joue pas » gardé');
  P.setEdit(r, 'drums', 'verse', { K: 'x-----x-----', S: '-'.repeat(12), H: 'x-x-x-x-x-x-', O: '-'.repeat(12) });
  const c = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(c.meter, '6/8');
  assert.equal(c.edits.verse.drums.K, 'x-----x-----', 'batterie de 12 pas lue en 6/8');
  assert.equal(P.STEPS, 12, 'lire une recette ne change pas la mesure en cours');
  P.useMeter(P.fresh());
  assert.equal(P.STEPS, 16);
  assert.deepEqual([0, 2, 6].map((i) => P.stepMark({ meter: '6/8' }, i)), [{ lab: '1', beat: true }, { lab: '2', beat: false }, { lab: '4', beat: true }]);
  assert.deepEqual([0, 4].map((i) => P.stepMark({ meter: '3/4' }, i).lab), ['1', '2']);
});

test('Pencher le téléphone : courbe du Filtre (coupure, résonance, aigus)', () => {
  require('../js/phonetilt.js');
  const T = SS.phoneTilt;
  assert.deepEqual(T.tone(0), { freq: 20000, q: 0.7, shelf: 0 }, 'à plat : le son tel quel');
  const shut = T.tone(-1);
  assert.ok(Math.abs(shut.freq - 150) < 1e-6 && Math.abs(shut.q - 5) < 1e-9, 'vers soi : fermé à 150 Hz, résonance Q 5');
  assert.ok(T.tone(-0.5).freq < 2000, 'à mi-course, déjà bien fermé');
  assert.equal(T.tone(1).shelf, 15);
});

test('Flanger de la Nappe par scène : une piste « · Flanger » qui joue dans ces scènes, l’autre s’y tait', () => {
  const r = P.fresh();
  r.mus.pad.on = true;
  P.setFlanger(r, 'pad', 'chorus', 'strong');
  P.setFlanger(r, 'keys', 'chorus', 'strong');
  assert.equal(P.flangerOf(r, 'keys', 'chorus'), null, 'la Nappe seulement');
  const back = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(P.flangerOf(back, 'pad', 'chorus'), 'strong');
  const proj = P.build(back);
  const pads = proj.tracks.filter((t) => P.playerOfTrack(t) === 'pad');
  assert.equal(pads.length, 2);
  const [main, fl] = pads;
  assert.ok(fl.fx.flanger > 0 && !(main.fx && main.fx.flanger > 0));
  proj.scenes.forEach((sc) => {
    const n = (t) => ((sc.data[t.id] || {}).events || []).length;
    if (sc.sec === 'chorus') assert.ok(n(fl) > 0 && n(main) === 0, 'refrain : la piste Flanger joue');
    else assert.ok(n(fl) === 0 && n(main) > 0, sc.sec + ' : la Nappe normale');
  });
  // Couplet 2 dupliqué : il garde le flanger de son modèle
  const i = back.scenes.indexOf('chorus');
  const j = P.duplicateScene(back, i);
  assert.equal(P.flangerOf(back, 'pad', back.scenes[j]), 'strong');
  P.setFlanger(r, 'pad', 'chorus', null);
  assert.equal(r.flanger, undefined);
});

test('break de fin de la Batterie : rangé par scène, joué par le moteur sur la dernière mesure, gardé au nettoyage', () => {
  const r = P.fresh();
  assert.deepEqual(P.breakOf(r, 'verse'), { t: 'auto', crash: false });
  assert.ok(!P.breakChoices(r).some(([k]) => k === 'clap4'), 'Pop : pas de clap, pas de Clap × 4');
  const dance = { ...P.fresh(), style: 'dance' };
  assert.ok(P.breakChoices(dance).some(([k]) => k === 'clap4'), 'Dance : Clap × 4');
  const sdLast = (x) => {
    const p = P.build(x, { id: 'x', title: 't' });
    const t = p.tracks.find((y) => y.type === 'drum' && y.sound === 'sd');
    const st = p.scenes.find((s) => s.sec === 'verse').data[t.id].steps;
    return st.slice(-8);
  };
  P.setBreak(r, 'verse', { t: 'cut' });
  assert.ok(sdLast(r).slice(-4).every((v) => !v), 'Coupure : silence à la fin de la scène');
  P.setBreak(r, 'verse', { t: 'roll', crash: true });
  assert.ok(sdLast(r).every((v) => v > 0), 'Roulement : la caisse claire joue les 8 derniers pas');
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(r))).breaks, { verse: { t: 'roll', crash: true } });
  P.setBreak(r, 'verse', { t: 'auto', crash: false });
  assert.equal(r.breaks, undefined, 'Auto sans crash : rien de rangé');
});

test('Varier : un autre motif du style, jamais le même ; ↶ revient à la partie retouchée', () => {
  const r = P.fresh();
  ['drums', 'bass', 'keys'].forEach((mu) => {
    for (let i = 0; i < 20; i++) {
      const cur = P.partLabel(r, mu, 'verse').id || P.planPart(mu, 'verse', r).id;
      const id = P.varyPick(r, mu, 'verse');
      assert.ok(P.motifs(mu, r).includes(id) && id !== cur);
      P.setPart(r, mu, 'verse', id);
    }
  });
  // deux fois sur trois parmi les ★ : un tirage bas tombe dans les ★
  assert.ok(P.stars('bass', 'chorus', r).includes(P.varyPick(r, 'bass', 'chorus', () => 0)));
  P.setEdit(r, 'bass', 'verse', P.startEdit(r, 'bass', 'verse'));
  const ed = P.editOf(r, 'bass', 'verse');
  const st = P.partState(r, 'bass', 'verse');
  P.setPart(r, 'bass', 'verse', P.varyPick(r, 'bass', 'verse'));
  assert.equal(P.editOf(r, 'bass', 'verse'), null);
  P.restorePart(r, 'bass', 'verse', st);
  assert.deepEqual(P.editOf(r, 'bass', 'verse'), ed);
  assert.ok(ed, 'partie retouchée');
});

test('énergie d’une scène : les parties du modèle suivent, pas un motif choisi ni une partie retouchée', () => {
  const hits = (r, sc) => {
    const p = P.build(r);
    const s = P.sceneIn(p, sc);
    const all = p.tracks.flatMap((t) => [...((s.data[t.id] || {}).steps || []).filter((v) => v > 0), ...((s.data[t.id] || {}).events || []).map((e) => e.vel)]);
    return { n: all.length, v: all.reduce((a, v) => a + v, 0) / all.length };
  };
  P.STYLES.forEach((st) => {
    const r = P.fresh(st.id);
    ['pad', 'horns', 'guitar'].forEach((k) => P.addPlayer(r, k));
    const [calm, , full] = [1, 2, 3].map((e) => {
      const x = JSON.parse(JSON.stringify(r));
      P.setEnergy(x, 'verse', e);
      assert.equal(P.levelOf(x, 'verse'), e);
      assert.deepEqual(P.clean(x), JSON.parse(JSON.stringify(x)), 'relue telle quelle');
      // l'écran dit ce que la chanson joue
      const proj = P.build(x);
      const sc = P.sceneIn(proj, 'verse');
      P.players(x).forEach((m) => {
        const plays = proj.tracks.some((t) => P.playerOfTrack(t) === m.id && (((sc.data[t.id] || {}).steps || []).some((v) => v > 0) || ((sc.data[t.id] || {}).events || []).length));
        assert.equal(plays, P.partLabel(x, m.id, 'verse').plays, `${st.id}, ${m.id}, énergie ${e}`);
      });
      return hits(x, 'verse');
    });
    assert.ok(calm.n < full.n && calm.v < full.v, `${st.id} : Calme plus clairsemé et plus doux qu’Énergique`);
  });
  const r = P.fresh();
  const was = JSON.stringify(P.build(r).scenes.map((s) => s.data));
  P.setEnergy(r, 'verse', 2);
  assert.equal(r.energy, undefined, 'celle du modèle : rien à ranger');
  P.setPart(r, 'bass', 'verse', 'octaves');
  P.setEdit(r, 'keys', 'verse', P.startEdit(r, 'keys', 'verse'));
  const ed = JSON.stringify(P.editOf(r, 'keys', 'verse'));
  P.setEnergy(r, 'verse', 1);
  assert.equal(P.partLabel(r, 'bass', 'verse').id, 'octaves');
  assert.equal(JSON.stringify(P.editOf(r, 'keys', 'verse')), ed);
  assert.equal(P.partLabel(r, 'drums', 'verse').name, 'Léger');
  P.duplicateScene(r, r.scenes.indexOf('verse'));
  assert.equal(r.energy[r.scenes.find((s) => s !== 'verse' && P.baseOf(s) === 'verse')], 1, 'la copie garde son énergie');
  const q = P.fresh();
  P.setEnergy(q, 'verse', 3);
  P.setEnergy(q, 'verse', 2);
  assert.equal(JSON.stringify(P.build(q).scenes.map((s) => s.data)).length, was.length, 'revenue à celle du modèle');
  assert.equal(P.clean({ ...q, energy: { verse: 7, x: 1 } }).energy, undefined);
});

test('copier la partie d’un musicien vers une autre scène : copie indépendante, modèle nommé, annulable', () => {
  const r = { ...P.fresh(), scenes: ['intro', 'verse', 'chorus', 'outro'] };
  // une partie retouchée sur 2 mesures, copiée vers le refrain et la fin
  P.setPart(r, 'bass', 'verse', P.motifs('bass', r)[1]);
  P.setLoop(r, 'bass', 'verse', 2);
  const undo = P.copyPart(r, 'bass', 'verse', ['chorus', 'outro', 'verse']);
  assert.deepEqual(Object.keys(undo), ['chorus', 'outro']);
  assert.deepEqual(P.editOf(r, 'bass', 'chorus'), P.editOf(r, 'bass', 'verse'));
  assert.equal(P.partLabel(r, 'bass', 'chorus').id, P.motifs('bass', r)[1]);
  P.editOf(r, 'bass', 'chorus').abs.push([3, 1, 40, 0.8]);
  assert.notDeepEqual(P.editOf(r, 'bass', 'chorus'), P.editOf(r, 'bass', 'verse'), 'pas de lien entre les deux');
  P.undoCopy(r, 'bass', undo);
  assert.equal(P.editOf(r, 'bass', 'chorus'), null);
  assert.equal(P.partLabel(r, 'bass', 'chorus').id, null);
  // le modèle d'une scène arrive nommé dans l'autre ; « Ne joue pas » aussi
  const plan = P.planPart('keys', 'chorus', r).id;
  P.copyPart(r, 'keys', 'chorus', 'intro');
  assert.equal(P.partLabel(r, 'keys', 'intro').id, plan === P.planPart('keys', 'intro', r).id ? null : plan);
  P.setPart(r, 'drums', 'outro', 'off');
  P.copyPart(r, 'drums', 'outro', 'verse');
  assert.equal(P.partLabel(r, 'drums', 'verse').plays, false);
  // la batterie du modèle (sans motif écrit) arrive comme partie écrite
  P.copyPart(r, 'drums', 'chorus', 'intro');
  assert.ok(P.partLabel(r, 'drums', 'intro').plays);
  assert.equal(P.clean(r).edits.chorus, undefined, 'la scène copiée ne change pas');
});

test('break de fin : seulement ceux que le kit peut jouer (Clap × 4 avec un clap, Charleston ouvert avec un charleston ouvert)', () => {
  P.STYLES.forEach((st) => {
    const r = { ...P.fresh(), style: st.id };
    const have = P.kitSounds(r);
    const ks = P.breakChoices(r).map(([k]) => k);
    assert.equal(ks.includes('clap4'), have.has('cp'), st.id);
    assert.equal(ks.includes('open'), have.has('oh'), st.id);
    if (!have.has('cp')) {
      P.setBreak(r, 'verse', { t: 'clap4' });
      assert.equal(P.breakDrums(r, 'verse'), null, `${st.id} : Clap × 4 sans clap redevient Auto`);
    }
  });
});

test('Sampler : un seul, la boucle ★ du style transposée, un jeu par scène', () => {
  const r = P.fresh('dance');
  assert.equal(P.addPlayer(r, 'sampler'), 'sampler');
  assert.equal(P.canAdd(r, 'sampler'), false, 'un seul Sampler');
  assert.equal(P.smpTok(r), 'ml_piano_house');
  const k = P.smpKey(r);
  assert.equal(k.played, -3, 'Do mineur → La mineur');
  assert.equal(k.now, 'La mineur');
  const fams = P.soundFamilies('sampler', r);
  assert.deepEqual(fams.slice(0, 2).map((f) => f.id), ['style', 'mine']);
  const proj = P.build(r);
  const t = proj.tracks.find((x) => x.family === 'sampler');
  assert.ok(t, 'une piste Échantillonneur');
  assert.equal(P.playerOfTrack(t), 'sampler');
  assert.equal(t.sampler.pitch, -3);
  assert.deepEqual(t.sampler.src, { lib: 'depart', id: 'ml_piano_house' });
  const intro = proj.scenes.find((sc) => sc.sec === 'intro');
  assert.equal(P.partLabel(r, 'sampler', 'intro').name, 'Filtrée');
  assert.ok(intro.data[t.id].auto.filter, 'Intro filtrée : courbe de Filtre DJ');
  P.setPart(r, 'sampler', 'chorus', 'hachee');
  const p2 = P.build(r);
  const ch = p2.scenes.find((sc) => sc.sec === 'chorus');
  assert.ok(ch.data[p2.tracks.find((x) => x.family === 'sampler').id].events.some((e) => e.notes[0] < 8), 'Hachée : des pads d’effets');
  P.setSmpOrig(r, true);
  assert.equal(P.smpSettings(r).pitch, undefined, 'Garder l’original');
});

test('Sampler : Tranches, notes écrites, son absent gardé à la relecture', () => {
  const r = P.fresh('pop');
  P.addPlayer(r, 'sampler');
  P.setEdit(r, 'sampler', 'verse', { abs: [[0, 4, 2, 0.9]] });
  P.setSmpMode(r, 'tranches');
  assert.equal(P.editOf(r, 'sampler', 'verse'), null, 'les effets ne vont pas aux Tranches');
  assert.equal(P.smpSettings(r).chop.how, 'egales');
  P.setEdit(r, 'sampler', 'verse', { abs: [[0, 1, 36, 0.9], [4, 1, 39, 0.9], [8, 1, 200, 0.9]] });
  assert.deepEqual(P.editOf(r, 'sampler', 'verse').abs.map((x) => x[2]), [36, 39]);
  r.mus.sampler.tok = 'user:0123456789abcdef';
  const c = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(c.mus.sampler.tok, 'user:0123456789abcdef', 'un son de Mes sons absent de cet appareil reste nommé');
  assert.equal(c.mus.sampler.mode, 'tranches');
  assert.equal(P.sounds('sampler', c).find((o) => o.tok === c.mus.sampler.tok).label, 'Son absent');
  const proj = P.build(c);
  const t = proj.tracks.find((x) => x.family === 'sampler');
  const ev = proj.scenes.find((sc) => sc.sec === 'verse').data[t.id].events;
  assert.deepEqual(ev.slice(0, 2).map((e) => [e.step, e.notes[0]]), [[0, 36], [4, 39]]);
});

test('Sampler : Tranches toujours en 16 pads, Instrument joué en notes', () => {
  const r = P.fresh('pop');
  P.addPlayer(r, 'sampler');
  P.setSmpMode(r, 'tranches');
  assert.equal(P.smpSlices(r), 16, '16 pads, même pour une boucle courte');
  P.setPart(r, 'sampler', 'chorus', 'filtree');
  P.setSmpMode(r, 'instrument');
  assert.equal(P.smpMode(r), 'instrument');
  assert.deepEqual(P.motifs('sampler', r), [], 'pas de jeux de boucle en Instrument');
  assert.equal(P.partLabel(r, 'sampler', 'chorus').plays, false, 'sans notes écrites, il se tait');
  assert.equal(P.smpSettings(r).mode, 'instrument');
  assert.equal(P.smpSettings(r).pitch, undefined, 'la hauteur vient des notes');
  P.setSmpRoot(r, 57);
  P.setSmpJeu(r, 'entier');
  P.setEdit(r, 'sampler', 'verse', { abs: [[0, 4, 60, 0.8], [0, 4, 64, 0.8], [8, 2, 67, 0.9]] });
  assert.equal(P.editOf(r, 'sampler', 'verse').abs.length, 3, 'accords permis');
  const c = P.clean(JSON.parse(JSON.stringify(r)));
  assert.deepEqual([c.mus.sampler.mode, c.mus.sampler.root, c.mus.sampler.jeu], ['instrument', 57, 'entier']);
  const proj = P.build(c);
  const t = proj.tracks.find((x) => x.family === 'sampler');
  assert.deepEqual([t.sampler.mode, t.sampler.root, t.sampler.jeu], ['instrument', 57, 'entier']);
  const ev = proj.scenes.find((sc) => sc.sec === 'verse').data[t.id].events;
  assert.deepEqual(ev.slice(0, 2).map((e) => [e.step, e.notes]), [[0, [60, 64]], [8, [67]]]);
  const ch = proj.scenes.find((sc) => sc.sec === 'chorus');
  assert.ok(!ch.data[t.id] || !(ch.data[t.id].events || []).length, 'le refrain sans notes : silence');
  P.setSmpMode(r, 'boucle');
  assert.equal(P.editOf(r, 'sampler', 'verse'), null, 'les notes ne vont pas à la Boucle');
});

test('Sampler : découpe au doigt gardée, relue, oubliée avec un autre son', () => {
  const r = P.fresh('pop');
  P.addPlayer(r, 'sampler');
  P.setSmpMode(r, 'tranches');
  P.setSmpCut(r, [0.9, 0, 0.45, 0.45, -1]);
  assert.deepEqual(r.mus.sampler.cut, [0, 0.45, 0.9]);
  assert.equal(P.smpSettings(r).chop.how, 'doigt');
  assert.deepEqual(P.smpSettings(r).slices, [0, 0.45, 0.9]);
  assert.equal(P.smpSlices(r), 3);
  const c = P.clean(JSON.parse(JSON.stringify(r)));
  assert.deepEqual(c.mus.sampler.cut, [0, 0.45, 0.9]);
  const other = P.sounds('sampler', r).findIndex((o) => o.tok !== r.mus.sampler.tok);
  P.setPick(r, 'sampler', other);
  assert.equal(r.mus.sampler.cut, undefined, 'la découpe va avec son son');
});

test('Pads de batterie : 16 pièces, pad ajouté qui ne joue que ce qu’on écrit, un kit par pad, force', () => {
  const r = P.fresh('pop');
  assert.equal(P.PAD_GRID.length, 16);
  assert.ok(P.PAD_GRID.every((k) => P.sndOfLane(k)), 'chaque pad a son son');
  assert.ok(!P.kitSounds(r).has('cb'), 'pas de cloche dans le kit pop');
  assert.ok(P.addPiece(r, 'drums', 'cb'), 'la cloche entre dans le kit');
  assert.ok(!P.addPiece(r, 'drums', 'cb'), 'une seule fois');
  const e = P.startEdit(r, 'drums', 'verse');
  e.cb = 'x---o---.-------';
  P.setEdit(r, 'drums', 'verse', e);
  const c = P.clean(JSON.parse(JSON.stringify(r)));
  assert.deepEqual(c.mus.drums.add, ['cb'], 'gardée dans la chanson');
  assert.equal(c.edits.verse.drums.cb, e.cb);
  const steps = (rr, sc, snd) => {
    const p = P.build({ ...rr, scenes: [sc] });
    const t = p.tracks.find((x) => x.band && x.band.key === 'drums:' + snd);
    return t ? p.scenes[0].data[t.id].steps.slice(0, 16).map((v) => (v ? 1 : 0)).join('') : null;
  };
  assert.equal(steps(c, 'verse', 'cb'), '1000100010000000', 'la cloche joue ce qui est écrit');
  assert.equal(steps(c, 'chorus', 'cb'), '0'.repeat(16), 'ailleurs elle se tait');
  assert.deepEqual(P.drumLanes(c, 'drums').map(([k]) => k), ['K', 'S', 'H', 'O', 'cb'], 'Pas : une ligne Cloche');
  // un kit par pad
  const kits = P.padKits(c, 'drums', 'sd');
  assert.ok(kits[0].mine && kits.length > 5);
  assert.ok(P.setPadKit(c, 'drums', 'sd', 'RolandTR909'));
  assert.equal(P.padKitOf(c, 'drums', 'sd'), 'RolandTR909');
  const sd = P.build({ ...c, scenes: ['verse'] }).tracks.find((x) => x.band && x.band.key === 'drums:sd');
  assert.equal(sd.machine, 'RolandTR909', 'la caisse claire vient de la TR-909');
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(c))).mus.drums.padKit, { sd: 'RolandTR909' });
  assert.ok(P.setPadKit(c, 'drums', 'sd', kits[0].kit) && c.mus.drums.padKit === undefined, 'retour au kit de la Batterie');
  // force
  assert.equal(P.padLevel(P.padVel('doigt', 1)), 'x');
  assert.equal(P.padLevel(P.padVel('doigt', 0.5)), 'o');
  assert.equal(P.padLevel(P.padVel('doigt', 0)), '.');
  assert.equal(P.padLevel(P.padVel('doux', 1)), '.');
});

test('chanson vide : aucun musicien, une scène, une chanson sans piste', () => {
  const r = P.empty();
  assert.equal(P.players(r).length, 0, 'aucun musicien');
  assert.deepEqual(r.scenes, ['verse']);
  const p = P.build(r);
  assert.equal(p.tracks.length, 0, 'aucune piste');
  assert.equal(p.scenes.length, 1);
  assert.equal(P.players(P.clean(JSON.parse(JSON.stringify(p.phone)))).length, 0, 'rouverte (Modifier) : toujours vide');
});

test('Direct : l’ordre joué devient l’ordre des scènes (au-delà de ×8, la scène revient)', () => {
  const r = P.fresh();
  assert.equal(P.setOrder(r, [{ scene: 'nope', repeat: 1 }]), false);
  assert.ok(P.setOrder(r, [{ scene: 'intro', repeat: 1 }, { scene: 'chorus', repeat: 11 }, { scene: 'verse', repeat: 2 }]));
  assert.deepEqual(r.scenes, ['intro', 'chorus', 'chorus', 'verse']);
  assert.deepEqual(r.scenes.map((_, i) => P.repOf(r, i)), [1, 8, 3, 2]);
});
