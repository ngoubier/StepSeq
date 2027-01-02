/* js/phonemod.js : la tonalité d'une scène du téléphone (recette, portée, notes transposées ou réécrites, arrivée préparée). */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesounds.js', 'phonefinish.js', 'transitions.js', 'phonemod.js', 'phonetrans.js', 'phonesong.js', 'phonepc.js', 'phonehist.js'].forEach((f) => require('../js/' + f));
const P = SS.phoneSong;
const M = SS.phoneMod;
const T = SS.phoneTrans;
const base = { id: 'x', title: 'x' };
const pop = () => P.fresh('pop'); // Do majeur : Intro, Couplet, Refrain, Couplet, Refrain, Fin
const put = (r, i, scope, x) => M.set(r, M.without(r, i), i, scope, x);
const ups = (r) => r.scenes.map((_, i) => M.at(r, i).up).join();
const sceneOf = (p, k) => p.scenes.find((s) => s.id === p.song[k].scene);
const notes = (p, sc, t) => ((sc.data[t.id] || {}).events || []).map((e) => e.notes);
const tuned = (p) => p.tracks.filter((t) => t.type !== 'drum');
const TON = { up: 2, prep: false };

test('sans tonalité de scène, rien ne change', () => {
  const r = pop();
  assert.ok(!('keys' in P.clean(r)));
  assert.equal(P.build(r, base).scenes.length, 4);
  assert.equal(M.view(r, 2), r);
  put(r, 2, 'one', { up: 0, mode: 'major' });
  assert.ok(!('keys' in r), 'la tonalité de la chanson ne se range pas');
});

test('un ton plus haut : toutes les notes de la scène montent de 2, la batterie et les autres scènes non', () => {
  const r = pop();
  r.mus.solo.on = true;
  P.setEdit(r, 'keys', 'chorus', { abs: [[0, 4, 60, 0.8], [4, 4, 64, 0.8]] });
  put(r, 4, 'one', TON);
  const p = P.build(r, base);
  const [a, b] = [sceneOf(p, 2), sceneOf(p, 4)];
  assert.notEqual(a.id, b.id);
  assert.equal(b.name, 'Refrain (Ré majeur)');
  assert.deepEqual(b.key, { tonic: 'D', mode: 'major' });
  assert.ok(tuned(p).length >= 3);
  tuned(p).forEach((t) => assert.deepEqual(notes(p, b, t), notes(p, a, t).map((l) => l.map((m) => m + 2)), t.name));
  p.tracks.filter((t) => t.type === 'drum').forEach((t) => assert.deepEqual(b.data[t.id], a.data[t.id]));
  assert.equal(P.typeIn(p, b), 'chorus');
  assert.equal(P.sceneIn(p, 'chorus').id, a.id, 'les écrans gardent la scène de départ');
  assert.equal(P.chordsOf(M.view(r, 4), 'chorus'), 'G · D · A · Bm');
});

test('autre mode : les mêmes accords dans ce mode, à l’écran comme dans les notes', () => {
  const r = pop();
  const rel = M.choices(r).find((c) => c.id === 'rel');
  put(r, 2, 'all', rel);
  assert.equal(P.keyLabel(M.view(r, 2)), 'La mineur');
  assert.equal(P.chordsOf(M.view(r, 2), 'chorus'), 'Dm · Am · Em · F');
  const p = P.build(r, base);
  const sc = sceneOf(p, 2);
  assert.equal(sc.id, sceneOf(p, 4).id);
  const bass = p.tracks.find((t) => t.name === 'Basse');
  assert.equal(notes(p, sc, bass)[0][0] % 12, 2, 'la basse commence sur Ré');
  assert.ok(tuned(p).every((t) => notes(p, sc, t).flat().every((m) => [0, 2, 4, 5, 7, 9, 11].includes(m % 12))));
  put(r, 2, 'all', { up: 0, mode: 'minor' });
  assert.equal(P.chordsOf(M.view(r, 2), 'chorus'), 'Fm · Cm · Gm · A♭');
});

test('accords choisis à la main : convertis depuis le mode où ils l’ont été', () => {
  const r = pop();
  P.setChords(r, 'chorus', ['I', 'vi', 'IV', 'V']);
  put(r, 2, 'one', { up: 0, mode: 'minor' });
  assert.equal(P.chordsOf(M.view(r, 2), 'chorus'), 'Cm · A♭ · Fm · Gm');
  SS.phoneKey.setKey(r, { mode: 'dorian' });
  assert.equal(P.chordsOf(M.view(r, 2), 'chorus'), 'Cm · A♭ · Fm · Gm', 'le mode de la chanson change, pas celui de la scène');
});

test('chaque style et chaque choix : les pistes restent, les notes sont dans la gamme des accords affichés', () => {
  for (const st of P.STYLES) for (const c of M.choices(P.fresh(st.id)).slice(1)) {
    const r = P.fresh(st.id);
    put(r, 2, 'one', { ...c, prep: true });
    const p = P.build(r, base);
    const sc = sceneOf(p, p.song.findIndex((b) => b.scene.includes('~k')));
    assert.deepEqual(Object.keys(sc.data).sort(), Object.keys(sceneOf(p, 0).data).sort(), `${st.id} ${c.id}`);
    assert.equal(sc.key.mode, c.mode);
    assert.ok(SS.normalizeProject(JSON.parse(SS.serialize(p))));
  }
});

test('la portée : cette fois, jusqu’à la fin, chaque Refrain', () => {
  const r = pop();
  assert.deepEqual(M.scopes(r, 2), ['one', 'end', 'all']);
  assert.deepEqual(M.scopes(r, 5), ['one']);
  assert.equal(M.scopeOf(r, 2), 'one');
  assert.equal(M.scopeOf(r, 4), 'end', 'le dernier Refrain : jusqu’à la fin');
  put(r, 4, 'end', TON);
  assert.equal(ups(r), '0,0,0,0,2,2');
  assert.equal(M.scopeOf(r, 4), 'end');
  put(r, 4, 'all', TON);
  assert.equal(ups(r), '0,0,2,0,2,0', 'la portée d’avant est défaite');
  assert.equal(M.scopeOf(r, 2), 'all');
  put(r, 2, 'one', { up: 1 });
  assert.equal(ups(r), '0,0,1,0,0,0');
});

test('l’ordre change : la tonalité suit sa scène', () => {
  const r = pop();
  put(r, 4, 'end', TON);
  P.addScene(r, 'chorus');
  assert.equal(ups(r), '0,0,0,0,2,2,2', 'une scène ajoutée reste dans la tonalité de la fin');
  P.moveScene(r, 4, 0);
  assert.equal(ups(r), '2,0,0,0,0,2,2');
  P.duplicateScene(r, 0);
  assert.equal(ups(r), '2,2,0,0,0,0,2,2');
  P.removeScene(r, 2);
  assert.equal(ups(r), '2,2,0,0,0,2,2');
  assert.deepEqual(P.clean(r).keys, r.keys);
  const q = pop();
  put(q, 2, 'all', TON);
  P.addScene(q, 'verse');
  P.addScene(q, 'chorus');
  assert.equal(ups(q), '0,0,2,0,2,0,0,2', 'chaque Refrain : le nouveau aussi, pas le Couplet');
  P.setOrder(q, [{ scene: 'chorus', repeat: 1 }, { scene: 'verse', repeat: 2 }, { scene: 'chorus', repeat: 1 }]);
  assert.equal(ups(q), '2,0,2');
});

test('transposer la chanson emmène les scènes ; une recette abîmée est nettoyée', () => {
  const r = pop();
  put(r, 4, 'one', TON);
  SS.phoneKey.setKey(r, { tonic: 5 });
  assert.equal(P.keyLabel(M.view(r, 4)), 'Sol majeur');
  assert.deepEqual(P.clean({ ...r, keys: ['x', { up: 0 }, { up: 14, mode: 'quoi' }, null, { up: 0, mode: 'minor', prep: 1 }] }).keys, [null, null, { up: 2 }, null, { up: 0, mode: 'minor' }, null]);
  for (const bad of ['x', {}, [null], [{ mode: 'major' }]]) assert.ok(!('keys' in P.clean({ ...r, keys: bad })));
});

test('préparer l’arrivée : La7 au dernier temps du Couplet, une fois, seulement si la tonalité change', () => {
  const r = pop();
  r.mus.pad.on = true;
  P.setRep(r, 3, 3);
  put(r, 4, 'end', { ...TON, prep: true });
  assert.equal(M.prepares(r, 2), null);
  assert.deepEqual(M.prepares(r, 3), { tonic: 2, mode: 'major' });
  assert.equal(M.prepares(r, 4), null, 'la Fin est déjà en Ré');
  const p = P.build(r, base);
  assert.deepEqual(p.song.map((b) => `${p.scenes.find((s) => s.id === b.scene).name}×${b.repeat}`).slice(3, 6), ['Couplet×2', 'Couplet (vers Ré majeur)×1', 'Refrain (Ré majeur)×1']);
  assert.equal(T.rowOf(p, 5), 4);
  const sc = sceneOf(p, 4);
  const from = sc.bars * 16 - 4;
  tuned(p).forEach((t) => (sc.data[t.id].events || []).forEach((e) => {
    const late = e.step + e.len > from;
    if (late && e.step < from) assert.ok(e.notes.every((m) => [9, 1, 4, 7].includes(m % 12)), `${t.name} tenue`);
    if (e.step >= from) assert.ok(e.notes.every((m) => [9, 1, 4, 7].includes(m % 12)), `${t.name} ${e.notes}`);
  }));
  const last = sc.grid.chords[sc.grid.chords.length - 1];
  assert.equal(SS.harmony.gridChord(sc.key, last.degree, last.type, last.acc || 0).name, 'A7');
  assert.deepEqual([last.step, last.len], [from, 4]);
});

test('avec les transitions : la montée et la préparation sur la même copie, rien d’oublié en enregistrant', () => {
  const r = pop();
  T.setLevel(r, 2);
  put(r, 4, 'end', { ...TON, prep: true });
  const p = P.pack(r, base);
  const names = p.song.map((b) => p.scenes.find((s) => s.id === b.scene).name);
  assert.deepEqual(names, ['Intro (douce)', 'Couplet (montée)', 'Refrain (douce)', 'Couplet (montée, vers Ré majeur)', 'Refrain (Ré majeur, douce)', 'Fin (Ré majeur)']);
  const cut = T.passage(P.build(r, base), 3, 2, 4);
  assert.deepEqual([cut.before, cut.after, cut.proj.scenes[0].bars], [2, 4, 6]);
});

test('chaque Refrain change : la scène de départ n’est pas enregistrée', () => {
  const r = pop();
  put(r, 2, 'all', TON);
  assert.equal(P.build(r, base).scenes.length, 5);
  assert.deepEqual(P.pack(r, base).scenes.map((s) => s.name), ['Intro', 'Couplet', 'Refrain (Ré majeur)', 'Fin']);
});

test('chanson venue de l’ordinateur : la scène monte, le reste garde l’original', () => {
  const src = SS.normalizeProject(JSON.parse(SS.serialize(P.pack(pop(), base))));
  delete src.phone;
  delete src.phoneSig;
  const r = P.clean(P.fromProject(src).recipe);
  assert.ok(r.pc);
  const i = r.scenes.lastIndexOf('chorus');
  put(r, i, 'one', TON);
  const p = P.build(r, base);
  const [a, b] = [sceneOf(p, 2), sceneOf(p, i)];
  tuned(p).forEach((t) => assert.deepEqual(notes(p, b, t), notes(p, a, t).map((l) => l.map((m) => m + 2)), t.name));
  put(r, i, 'one', M.choices(r).find((c) => c.id === 'rel'));
  assert.deepEqual(sceneOf(P.build(r, base), i).key, { tonic: 'A', mode: 'minor' });
});

test('reprise de l’ordinateur avec ses copies de scènes : chaque type retrouve la sienne, et peut encore changer', () => {
  const r0 = pop();
  T.setLevel(r0, 2);
  put(r0, 4, 'end', { ...TON, prep: true });
  const src = SS.normalizeProject(JSON.parse(SS.serialize(P.pack(r0, base))));
  delete src.phone;
  delete src.phoneSig;
  const r = P.clean(P.fromProject(src).recipe);
  const i = r.scenes.indexOf('chorus2');
  assert.ok(i > 0);
  put(r, i, 'one', { up: 1, prep: true });
  const p = P.build(r, base);
  r.scenes.forEach((id) => assert.equal(P.typeIn(p, P.sceneIn(p, id)), id));
  assert.deepEqual(P.pack(r, base).scenes.length, r.scenes.length);
});
