/*
 * Aller-retour téléphone ↔ ordinateur (js/phonepc.js) : le téléphone ne refait que ce qu'on y touche.
 *   node --test tests/phonepc.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'modulation.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'phonesounds.js', 'phonesd.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesong.js', 'phonepc.js', 'phonereprise.js', 'midi-file.js', 'midi.js', 'phonemidi.js', 'rhythmwheel.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const X = SS.phonePc;
const json = (x) => JSON.parse(JSON.stringify(x ?? null));
const norm = (p) => SS.normalizeProject(json(p));
/** La chanson enregistrée par le téléphone, puis ouverte et enregistrée par l'ordinateur après `change`. */
const saved = (r) => JSON.parse(SS.serialize(P.pack(r, { id: 'abcd1234', title: 'Essai' })));
function onPc(d, change = () => {}) {
  const p = norm(d);
  change(p);
  SS.loadScene(p, p.current, { commit: false }); // le changement est fait dans les scènes
  return JSON.parse(SS.serialize(p));
}
/** Chanson d'un modèle de l'assistant (comme « Créer la chanson »). */
function modelSong(p) {
  const proj = SS.newProject();
  Object.assign(proj, { id: 'modele01', title: p.id, tempo: p.tempo });
  const B = SS.Band;
  const add = (m, o, key) => proj.tracks.push({ ...SS.newTrack({ ...o, name: key, color: '#fff' }, proj), band: { style: p.style, preset: p.id, musician: m.id, key } });
  p.musicians.filter((m) => !m.injected).forEach((m) => {
    const cat = m.cat || B.ROLES[m.role].cat || 'mono';
    if (m.kits) return m.pieces.forEach((pc) => add(m, B.pieceOpts(m.kits[0], pc).opts, `${m.role}:${pc.split('@')[0]}`));
    if (m.horns) return SS.horns.players(m.form).forEach((x) => add(m, { ...B.choiceOpts(x.tok, 'mono'), category: 'mono' }, 'horns:' + x.key));
    add(m, { ...B.choiceOpts((m.pick || []).find((x) => !x.startsWith('j:')) || 'piano', cat), category: cat }, m.role);
  });
  const res = SS.bandSong.build(SS.BandSongs[p.id], p.id, proj.tracks);
  proj.scenes = res.scenes.map(({ spans, ...sc }) => sc); // eslint-disable-line no-unused-vars
  proj.song = res.song;
  SS.loadScene(proj, proj.scenes[0].id, { commit: false });
  return JSON.parse(SS.serialize(proj));
}
const sec = (p, type) => P.sceneIn(p, type);
const tracksOf = (p, mu) => p.tracks.filter((t) => P.playerOfTrack(t) === mu);
const heard = (p, mu, type) => tracksOf(p, mu).filter((t) => !(sec(p, type).mute || {})[t.id]).map((t) => sec(p, type).data[t.id] || {}).map((d) => d.events || d.steps);
const any = (list) => list.some((l) => (l || []).some(Boolean));
function phoneSong() {
  const r = P.fresh('soul');
  P.addPlayer(r, 'guitar');
  P.addPlayer(r, 'horns');
  P.setPart(r, 'keys', 'verse', P.stars('keys', 'chorus', r)[0]);
  P.setPart(r, 'bass', 'intro', 'off');
  P.setEdit(r, 'bass', 'chorus', { abs: [[0, 4, 36, 0.8], [8, 4, 43, 0.8]] });
  P.setMixer(r, 'keys', { db: -6, pan: 20 });
  P.setTenue(r, 'keys', 'long');
  return P.clean(json(r));
}

test('chanson du téléphone enregistrée par l’ordinateur sans rien changer : la même recette revient', () => {
  const r = phoneSong();
  const d = saved(r);
  assert.equal(P.originOf(d), 'phone');
  const back = P.fromProject(onPc(d));
  assert.equal(back.phone, true);
  assert.deepEqual(back.recipe, r);
  assert.equal(P.originOf(onPc(d)), 'pc', 'l’icône d’écran : passée par l’ordinateur');
});

test('une partie changée sur l’ordinateur est gardée telle quelle, les autres gardent leur motif', () => {
  const r = phoneSong();
  const pc = onPc(saved(r), (p) => {
    const t = tracksOf(p, 'keys')[0];
    const sc = p.scenes.find((x) => x.sec === 'verse');
    sc.data[t.id].events = [{ step: 0, len: 3, notes: [61, 66], vel: 0.9 }];
    t.volume = 0.31;
    p.tempo = 97;
  });
  const { recipe: q, phone } = P.fromProject(pc);
  assert.equal(phone, false);
  assert.ok(X.isPc(q.parts.verse.keys));
  assert.equal(P.partLabel(q, 'keys', 'verse').name, 'De l’ordinateur');
  assert.equal(P.partLabel(q, 'keys', 'chorus').id, P.partLabel(r, 'keys', 'chorus').id);
  assert.deepEqual(q.edits.chorus.bass, r.edits.chorus.bass);
  assert.equal(q.parts.intro.bass, 'off');
  assert.equal(q.mus.keys.pick, r.mus.keys.pick);
  assert.equal(q.mus.keys.son, undefined, 'son pas changé');
  assert.equal(q.tempo, 97);
  const out = P.build(q, { id: 'abcd1234', title: 'Essai' });
  const src = norm(pc);
  assert.ok(Math.abs(tracksOf(out, 'keys')[0].volume - 0.31) < 1e-6, 'le mixage de l’ordinateur reste');
  assert.deepEqual(heard(out, 'keys', 'verse')[0], [{ step: 0, len: 3, notes: [61, 66], vel: 0.9 }]);
  ['bass', 'drums', 'guitar', 'horns'].forEach((mu) => src.tracks.filter((t) => P.playerOfTrack(t) === mu).forEach((t) => src.scenes.forEach((sc) => assert.deepEqual(json(out.scenes.find((x) => x.id === sc.id).data[t.id]), json(sc.data[t.id]), `${mu} ${sc.sec}`))));
  // enregistrée par le téléphone puis rouverte
  const again = P.fromProject(JSON.parse(SS.serialize(P.pack(q, { id: 'abcd1234', title: 'Essai' }))));
  assert.equal(again.phone, true);
  assert.deepEqual(again.recipe, json(q));
});

test('tous les modèles de l’assistant s’ouvrent, et rien ne bouge tant qu’on ne touche à rien', () => {
  let n = 0;
  SS.Band.STYLES.flatMap((s) => s.presets.map((p) => ({ ...p, style: s.id }))).filter((p) => SS.BandSongs[p.id]).forEach((p) => {
    const d = modelSong(p);
    n++;
    const src = norm(d);
    const got = P.fromProject(d);
    assert.ok(got, p.id);
    const r = P.clean(json(got.recipe));
    assert.deepEqual(r, json(got.recipe), p.id + ' : recette stable');
    const out = P.build(r, { id: src.id, title: src.title });
    assert.deepEqual(json(out.scenes), json(src.scenes), p.id + ' : scènes');
    assert.deepEqual(json(out.song), json(src.song), p.id + ' : ordre');
    assert.deepEqual(json(out.tracks).map(({ tel, ...t }) => t), json(src.tracks), p.id + ' : pistes');
    assert.deepEqual(json(out.master), json(src.master));
    assert.equal(out.tempo, src.tempo);
    // une seule case changée : seule cette case bouge
    const m = P.players(r).find((x) => ['bass', 'keys', 'drums', 'pad'].includes(x.kind));
    const type = m && r.scenes.find((sc) => P.partLabel(r, m.id, sc).pc);
    if (!type) return;
    P.setPart(r, m.id, type, P.motifs(m.id, r)[0]);
    const two = P.build(r, { id: src.id, title: src.title });
    const mine = tracksOf(two, m.id).map((t) => t.id);
    src.scenes.forEach((sc) => src.tracks.forEach((t) => {
      if (mine.includes(t.id) && sc.id === r.pc.sc[type]) return;
      assert.deepEqual(json(two.scenes.find((x) => x.id === sc.id).data[t.id]), json(sc.data[t.id]), `${p.id} ${sc.name} ${t.name}`);
    }));
  });
  assert.ok(n > 40, `${n} modèles`);
});

/** Une chanson de la Grille : une batterie, une basse, un piano et des cordes de l'assistant, sans recette. */
function gridSong() {
  const p = SS.newProject();
  Object.assign(p, { id: 'grille01', title: 'Grille', tempo: 101.5 });
  const add = (o, band) => p.tracks[p.tracks.push({ ...SS.newTrack({ color: '#fff', ...o }, p), ...(band ? { band } : {}) }) - 1];
  const bd = add({ type: 'drum', name: 'BD', sound: 'bd', source: 'tdm', machine: 'RolandTR909' });
  const tb = add({ type: 'drum', name: 'TB', sound: 'tb', source: 'tdm', machine: 'RolandTR909' });
  const ba = add({ type: 'instrument', name: 'Ma basse', family: 'bass', instrument: 'gm_acoustic_bass' });
  const pi = add({ type: 'instrument', name: 'Piano', family: 'keys', instrument: 'piano' });
  const st = add({ type: 'instrument', name: 'Violons', family: 'strings', instrument: 'gm_string_ensemble_1' }, { style: 'x', preset: 'y', musician: 'strings', key: 'strings' });
  const steps = (n, every) => Array.from({ length: n * 16 }, (_, i) => (i % every ? 0 : 1));
  const chords = (list, lo) => list.map((notes, i) => ({ step: i * 16, len: 16, notes: notes.map((x) => x + lo), vel: 0.7 }));
  const A = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]];
  const mk = (id, name, bars, list) => ({ id, name, bars, key: { tonic: 'C', mode: 'major' }, data: { [bd.id]: { steps: steps(bars, 4) }, [tb.id]: { steps: steps(bars, 2) }, [ba.id]: { events: chords(list.map((x) => [x[0]]), 36) }, [pi.id]: { events: chords(list, 60) }, [st.id]: { events: name === 'Refrain' ? chords(list, 72) : [] } } });
  p.scenes = [mk('sA', 'Couplet', 4, A), mk('sB', 'Refrain', 7, [...A, ...A.slice(0, 3)]), mk('sC', 'Essai', 4, A)];
  p.scenes[1].tempo = 120;
  p.scenes[0].mute = { [ba.id]: true };
  p.song = [{ scene: 'sA', repeat: 2 }, { scene: 'sB', repeat: 12 }];
  p.current = 'sA';
  SS.loadScene(p, 'sA', { commit: false });
  return JSON.parse(SS.serialize(p));
}
const open = (d) => P.clean(json(P.fromProject(d).recipe));

test('chanson de la Grille : musiciens, scènes, mesures, accords et silences', () => {
  const r = open(gridSong());
  assert.deepEqual(P.players(r).map((m) => [m.id, m.label]), [['drums', 'Batterie'], ['bass', 'Ma basse'], ['keys', 'Piano'], ['ordA', 'Cordes']]);
  assert.deepEqual(r.scenes, ['verse', 'chorus']);
  assert.equal(P.barsOf('chorus', r), 7);
  assert.deepEqual(P.chordList(r, 'verse'), ['I', 'V', 'vi', 'IV']);
  assert.equal(P.partLabel(r, 'bass', 'verse').plays, false, 'coupée dans la fiche Scène');
  assert.equal(P.partLabel(r, 'ordA', 'verse').plays, false);
  assert.equal(P.partLabel(r, 'ordA', 'chorus').pc, true);
  assert.equal(r.tempo, 102);
  assert.ok(X.points(r, 'keys', 'verse').length === 12);
  assert.ok(P.seconds(r) > 0);
  assert.equal(P.fromProject({ ...gridSong(), timeSig: [7, 8] }), null, '7/8 : pas sur le téléphone');
});

test('couper, remettre, retirer, renommer, changer de son', () => {
  const r = open(gridSong());
  const go = () => P.build(r, { id: 'x', title: 'x' });
  P.setPart(r, 'ordA', 'chorus', 'off');
  assert.equal(any(heard(go(), 'ordA', 'chorus')), false);
  P.setPart(r, 'ordA', 'chorus', X.cellOf(r, 'ordA', 'chorus'));
  assert.equal(any(heard(go(), 'ordA', 'chorus')), true);
  P.setPart(r, 'bass', 'verse', X.cellOf(r, 'bass', 'verse'));
  assert.equal(any(heard(go(), 'bass', 'verse')), true, 'remise au téléphone');
  P.renamePlayer(r, 'keys', 'Vieux piano');
  assert.equal(tracksOf(go(), 'keys')[0].name, 'Vieux piano');
  P.setMixer(r, 'keys', { db: -6, pan: 0 });
  const v0 = norm(gridSong()).tracks[3].volume;
  assert.ok(Math.abs(tracksOf(go(), 'keys')[0].volume - v0 * 0.501) < 0.01);
  P.setPick(r, 'keys', 2);
  assert.equal(r.mus.keys.son, undefined);
  const t = tracksOf(go(), 'keys')[0];
  assert.equal(t.instrument, SS.Band.choiceOpts(P.sounds('keys', r)[2].tok, 'chord').instrument);
  assert.equal(heard(go(), 'keys', 'verse')[0].length, 4, 'ses notes restent');
  P.removePlayer(r, 'ordA');
  assert.equal(go().tracks.length, 4);
  assert.equal(P.players(r).length, 3);
});

test('mode : les notes de l’ordinateur gardent leur place dans la gamme, et reviennent', () => {
  const r = open(gridSong());
  const go = () => P.build(r, { id: 'x', title: 'x' });
  const was = JSON.stringify(heard(go(), 'keys', 'verse'));
  SS.phoneKey.setKey(r, { mode: 'minor' });
  const p = go();
  assert.deepEqual(heard(p, 'keys', 'verse')[0][0].notes, [60, 63, 67]);
  assert.equal(sec(p, 'verse').key.mode, 'minor');
  SS.phoneKey.setKey(r, { mode: 'mixolydian', tonic: 2 });
  assert.deepEqual(heard(go(), 'keys', 'verse')[0][0].notes, [62, 66, 69]);
  assert.deepEqual(sec(go(), 'verse').key, { tonic: 'D', mode: 'mixolydian' });
  const again = P.clean(JSON.parse(JSON.stringify(r)));
  assert.equal(again.mode, 'mixolydian');
  SS.phoneKey.setKey(r, { mode: 'major', tonic: 0 });
  assert.equal(JSON.stringify(heard(go(), 'keys', 'verse')), was);
});

test('tonalité, tempo, mesures, ordre des scènes', () => {
  const r = open(gridSong());
  const go = () => P.build(r, { id: 'x', title: 'x' });
  r.tonic = 2;
  let p = go();
  assert.deepEqual(heard(p, 'keys', 'verse')[0][0].notes, [62, 66, 69]);
  assert.equal(sec(p, 'verse').key.tonic, 'D');
  assert.deepEqual(p.scenes.find((s) => s.id === 'sC').key, { tonic: 'D', mode: 'major' });
  assert.equal(p.tempo, 101.5, 'tempo pas touché : la décimale reste');
  r.tonic = 0;
  r.tempo = 204;
  p = go();
  assert.equal(p.tempo, 204);
  assert.equal(sec(p, 'chorus').tempo, 241);
  assert.deepEqual(p.song.map((b) => b.repeat), [2, 12], '×12 gardé');
  P.setBars(r, 'verse', 8);
  p = go();
  assert.equal(heard(p, 'keys', 'verse')[0].length, 8, 'rejoué depuis le début');
  const i = P.duplicateScene(r, 0);
  const id = r.scenes[i];
  p = go();
  assert.deepEqual(heard(p, 'keys', id), heard(p, 'keys', 'verse'));
  assert.equal(p.song.length, 3);
  assert.equal(p.song[2].repeat, 12);
  P.addScene(r, 'bridge');
  p = go();
  assert.ok(any(heard(p, 'keys', 'bridge')), 'nouvelle scène : le modèle du téléphone');
  assert.equal(any(heard(p, 'ordA', 'bridge')), false);
  P.removeScene(r, r.scenes.indexOf('verse'));
  p = go();
  assert.equal(p.scenes.some((s) => s.id === 'sA'), false);
  assert.ok(p.scenes.some((s) => s.id === 'sC'), 'scène hors de l’ordre joué : gardée');
  assert.deepEqual(norm(p).song.length, 3);
});

test('motif, Pas et Jouer sur une partie de l’ordinateur', () => {
  const r = open(gridSong());
  const go = () => P.build(r, { id: 'x', title: 'x' });
  // Pas part des notes de l'ordinateur, sur toute leur longueur
  assert.equal(P.loopOf(r, 'keys', 'verse'), 4);
  const list = P.startAbs(r, 'keys', 'verse');
  assert.deepEqual([...new Set(list.map((x) => x[0]))], [0, 16, 32, 48]);
  P.setEdit(r, 'keys', 'verse', { abs: [...list, [8, 2, 72, 0.9]], len: 4, top: 4 });
  assert.equal(P.partLabel(r, 'keys', 'verse').pc, false);
  const ev = heard(go(), 'keys', 'verse')[0];
  assert.ok(ev.some((e) => e.step === 8 && e.notes[0] === 72) && ev.some((e) => e.step === 48));
  P.setEdit(r, 'keys', 'verse', null);
  assert.equal(heard(go(), 'keys', 'verse')[0].length, 4, 'retour à la partie de l’ordinateur');
  // batterie : le tambourin que le kit du téléphone n'a pas se retouche aussi
  assert.equal(P.loopOf(r, 'drums', 'verse'), 1);
  const e = P.startEdit(r, 'drums', 'verse');
  assert.equal(e.tb, 'x-x-x-x-x-x-x-x-');
  P.setEdit(r, 'drums', 'verse', { ...e, tb: 'x---------------' });
  const p = go();
  const tb = tracksOf(p, 'drums').find((t) => t.sound === 'tb');
  assert.deepEqual(sec(p, 'verse').data[tb.id].steps.map((v, i) => (v ? i : -1)).filter((i) => i >= 0), [0, 16, 32, 48]);
  assert.equal(sec(p, 'chorus').data[tb.id].steps.filter(Boolean).length, 56, 'le Refrain ne bouge pas');
  // un motif de basse suit les accords entendus, sur la piste de l'ordinateur, avec son son
  P.setPart(r, 'bass', 'chorus', P.motifs('bass', r)[0]);
  const q = go();
  assert.equal(tracksOf(q, 'bass').length, 1);
  assert.equal(tracksOf(q, 'bass')[0].instrument, 'gm_acoustic_bass');
  const roots = sec(q, 'chorus').data[tracksOf(q, 'bass')[0].id].events.filter((x) => x.step % 16 === 0).map((x) => x.notes[0] % 12);
  assert.deepEqual(roots.slice(0, 4), [0, 7, 9, 5]);
  // musicien ajouté au téléphone
  P.addPlayer(r, 'solo');
  assert.ok(any(heard(go(), 'solo', 'chorus')));
});

test('relue sans la chanson d’origine : une erreur, jamais une chanson vide', () => {
  const r = open(gridSong());
  r.pc.src = 'inconnue';
  assert.throws(() => P.build(r, { id: 'x', title: 'x' }), /introuvable/);
});

test('piste coupée (M) sur l’ordinateur : elle le reste à l’écoute du téléphone', () => {
  const d = gridSong();
  d.tracks[3].mute = true;
  const r = open(d);
  const p = P.listenMix(P.build(r, { id: 'x', title: 'x' }), { mute: ['bass'], solo: [] });
  assert.deepEqual(p.tracks.map((t) => t.mute), [false, false, true, true, false]);
  P.listenMix(p, { mute: [], solo: [] });
  assert.deepEqual(p.tracks.map((t) => t.mute), [false, false, false, true, false]);
});

test('rythme de la Rhythm Wheel : il revient de l’ordinateur, et se met dans une chanson de l’ordinateur', () => {
  const state = { same: false, wheels: [{ n: 8, on: [1, 0, 0, 1, 0, 0, 1, 0], hands: [{ ins: 'clave', off: 0 }, { ins: 'campana', off: 2 }] }] };
  const wheel = (p) => p.tracks.filter((t) => t.band && t.band.key === 'drums:wheel');
  // du téléphone, une basse changée sur l'ordinateur
  const r = phoneSong();
  assert.ok(P.setWheel(r, 'verse', state));
  const d = saved(P.clean(json(r)));
  const n = wheel(d).length;
  assert.ok(n >= 1, 'une piste par aiguille');
  const back = P.fromProject(onPc(d, (p) => {
    const t = tracksOf(p, 'bass')[0];
    p.scenes[0].data[t.id] = { events: [{ step: 0, len: 4, notes: [40], vel: 0.8 }] };
  })).recipe;
  assert.ok(back.wheels && back.wheels.verse, 'le rythme est encore celui du téléphone');
  const again = P.build(back, { id: 'x', title: 'x' });
  assert.equal(wheel(again).length, n, 'pas de piste en double');
  wheel(again).forEach((t, i) => assert.deepEqual(sec(again, 'verse').data[t.id].steps, sec(d, 'verse').data[wheel(d)[i].id].steps));
  // dans un modèle de l'assistant : la batterie de la scène se tait, ses autres scènes ne bougent pas
  const B = SS.Band;
  const p0 = B.STYLES.flatMap((st) => st.presets.map((p) => ({ ...p, style: st.id }))).find((p) => SS.BandSongs[p.id] && p.musicians.some((m) => m.kits));
  const m = modelSong(p0);
  const q = P.fromProject(json(m)).recipe;
  const type = q.scenes.find((x) => P.partLabel(q, 'drums', x).pc);
  assert.ok(P.setWheel(q, type, state));
  const out = P.build(P.clean(json(q)), { id: 'y', title: 'y' });
  assert.equal(wheel(out).length, n);
  const sc = sec(out, type);
  tracksOf(out, 'drums').filter((t) => !wheel(out).includes(t)).forEach((t) => assert.ok((sc.mute || {})[t.id] || !(sc.data[t.id].steps || []).some(Boolean), t.name + ' se tait'));
  const other = m.scenes.find((x) => x.id !== sc.id);
  m.tracks.forEach((t) => assert.deepEqual(json(out.scenes.find((x) => x.id === other.id).data[t.id]), json(norm(m).scenes.find((x) => x.id === other.id).data[t.id])));
});
