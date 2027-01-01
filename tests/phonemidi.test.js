/*
 * Importer un MIDI sur téléphone (js/phonemidi.js) : un fichier devient une recette (scènes, accords, notes).
 *   node --test tests/phonemidi.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonekey.js', 'phonearp.js', 'phonesong.js', 'phonereprise.js', 'midi-file.js', 'midi.js', 'phonemidi.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const P = SS.phoneSong;
const M = SS.phoneMidi;

/** Fichier MIDI à la main : tracks = [{ name, ch, program, notes: [[pas (double-croche), durée, note, vélocité]] }]. */
function midiOf(tracks, { bpm = 120, sig = [4, 4] } = {}) {
  const PPQ = 480;
  const vlq = (n) => {
    const out = [n & 0x7f];
    while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
    return out;
  };
  const chunk = (evs) => {
    let at = 0;
    const body = [];
    evs.sort((a, b) => a[0] - b[0]).forEach(([t, ...bytes]) => (body.push(...vlq(t - at), ...bytes), (at = t)));
    body.push(0, 0xff, 0x2f, 0);
    return [...Buffer.from('MTrk'), ...[24, 16, 8, 0].map((s) => (body.length >>> s) & 0xff), ...body];
  };
  const us = Math.round(60000000 / bpm);
  const meta = [[0, 0xff, 0x51, 3, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff], [0, 0xff, 0x58, 4, sig[0], Math.log2(sig[1]), 24, 8]];
  const chunks = [chunk(meta), ...tracks.map((t) => {
    const name = [...Buffer.from(t.name || '')];
    const evs = [[0, 0xff, 0x03, name.length, ...name]];
    if (t.program != null) evs.push([0, 0xc0 | t.ch, t.program]);
    t.notes.forEach(([s, len, n, v = 100]) => evs.push([s * (PPQ / 4), 0x90 | t.ch, n, v], [(s + len) * (PPQ / 4) - 1, 0x80 | t.ch, n, 0]));
    return chunk(evs);
  })];
  const head = [...Buffer.from('MThd'), 0, 0, 0, 6, 0, 1, 0, chunks.length, PPQ >> 8, PPQ & 0xff];
  return Uint8Array.from([...head, ...chunks.flat()]).buffer;
}

/** 8 mesures Am F C G (deux fois), puis 8 mesures F G Am Am sans mélodie : batterie, basse, piano, lead. */
function song() {
  const CH = { Am: [57, 60, 64], F: [53, 57, 60], C: [52, 55, 60], G: [55, 59, 62] };
  const ROOT = { Am: 45, F: 41, C: 36, G: 43 };
  const bars = ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G', 'Am', 'Am', 'F', 'G', 'Am', 'Am'];
  const drums = [], bass = [], piano = [], lead = [];
  bars.forEach((c, b) => {
    const s = b * 16;
    [0, 8].forEach((x) => drums.push([s + x, 1, 36]));
    [4, 12].forEach((x) => drums.push([s + x, 1, 38]));
    for (let x = 0; x < 16; x += 2) drums.push([s + x, 1, 42, 60]);
    [0, 4, 8, 12].forEach((x) => bass.push([s + x, 3, ROOT[c]]));
    CH[c].forEach((n) => piano.push([s, 16, n]));
    if (b < 8) lead.push([s, 4, CH[c][2] + 12], [s + 8, 4, CH[c][1] + 12]);
  });
  return midiOf([
    { name: 'Drums', ch: 9, notes: drums },
    { name: 'Bass', ch: 0, program: 33, notes: bass },
    { name: 'Piano', ch: 1, program: 0, notes: piano },
    { name: 'Lead', ch: 2, program: 80, notes: lead },
  ]);
}

test('lecture : tempo, tonalité, pistes et musiciens devinés', () => {
  const an = M.read(song(), 'train-de-nuit.mid');
  assert.equal(an.name, 'Train de nuit');
  assert.equal(M.summary(an), '120 BPM · La mineur · 16 mesures');
  assert.deepEqual(an.rows.map((r) => [r.name, r.guess]), [['Batterie', 'drums'], ['Bass', 'bass'], ['Piano', 'keys'], ['Lead', 'solo']]);
});

test('recette avec les notes du fichier : scènes, accords, parties écrites, et la chanson se construit', () => {
  const an = M.read(song(), 'train-de-nuit.mid');
  const { recipe: r, cut } = M.recipeOf(an, 'pop');
  assert.equal(cut, 0);
  assert.equal(r.tempo, 120);
  assert.equal(r.tonic, 9);
  assert.equal(r.mode, 'minor');
  assert.deepEqual(P.players(r).map((m) => m.id), ['drums', 'bass', 'keys', 'solo']);
  assert.equal(r.cover.name, 'Train de nuit');
  const total = r.scenes.reduce((a, id, i) => a + P.barsOf(id, r) * P.repOf(r, i), 0);
  assert.equal(total, 16);
  const first = r.scenes[0];
  const last = r.scenes[r.scenes.length - 1];
  assert.match(P.chordsOf(r, first), /^Am · F · C · G/);
  assert.match(P.chordsOf(r, last), /^F · G · Am/);
  assert.equal(r.parts[last].solo, 'off'); // la mélodie se tait dans la seconde partie
  const proj = P.build(r, { id: 't', title: 'T' });
  const sc = proj.scenes[0];
  const notesOf = (mu) => proj.tracks.filter((t) => P.playerOfTrack(t) === mu).flatMap((t) => (sc.data[t.id] && sc.data[t.id].events) || []);
  assert.deepEqual(notesOf('bass').slice(0, 5).map((e) => [e.step, e.notes[0]]), [[0, 45], [4, 45], [8, 45], [12, 45], [16, 41]]);
  assert.deepEqual(notesOf('keys')[0].notes, [57, 60, 64]);
  assert.equal(notesOf('solo')[0].notes[0], 76);
  const hits = (sound) => {
    const t = proj.tracks.find((x) => x.type === 'drum' && x.sound === sound);
    return sc.data[t.id].steps.slice(0, 16).map((v, i) => (v > 0 ? i : null)).filter((x) => x != null);
  };
  assert.deepEqual(hits('bd'), [0, 8]);
  assert.deepEqual(hits('sd'), [4, 12]);
  // la recette relue (chanson enregistrée) est la même
  assert.deepEqual(P.clean(proj.phone), r);
});

test('chaque musicien qui joue dans le fichier joue dans la chanson, avec ses notes ou le jeu StepSeq', () => {
  const an = M.read(song(), 'a.mid');
  for (const notes of [true, false]) {
    const { recipe: r } = M.recipeOf(an, 'pop', { notes });
    const proj = P.build(r);
    proj.scenes.forEach((sc) => P.players(r).forEach((m) => {
      if (r.parts[sc.sec] && r.parts[sc.sec][m.id] === 'off') return;
      const plays = proj.tracks.filter((t) => P.playerOfTrack(t) === m.id).some((t) => {
        const d = sc.data[t.id] || {};
        return (d.events || []).length || (d.steps || []).some((v) => v > 0);
      });
      assert.ok(plays, `${m.id} muet dans ${sc.sec} (notes : ${notes})`);
    }));
  }
});

test('tonalité : le mineur annoncé par l’armure l’emporte sur le majeur relatif', () => {
  const an = M.read(song(), 'a.mid');
  assert.deepEqual(an.key, { pc: 9, mode: 'minor' });
});

test('jeu StepSeq : pas de notes écrites ; une piste ignorée ne joue pas', () => {
  const an = M.read(song(), 'a.mid');
  const roles = Object.fromEntries(an.rows.map((x) => [x.id, x.name === 'Lead' ? null : x.guess]));
  const { recipe: r } = M.recipeOf(an, 'dance', { notes: false, roles });
  assert.deepEqual(r.edits, {});
  assert.equal(r.style, 'dance');
  assert.deepEqual(P.players(r).map((m) => m.id), ['drums', 'bass', 'keys']);
  assert.ok(P.build(r).tracks.length > 3);
});

test('musiciens : deux du même type, la troisième piste rejoint la deuxième, 6 au plus', () => {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ id: 'r' + i, notes: 100 - i, drum: false }));
  const who = M.assign(rows, { r1: 'keys', r2: 'keys', r3: 'keys', r4: 'bass', r5: 'pad', r6: 'solo', r7: 'guitar', r8: 'horns' });
  assert.deepEqual(who, { r1: 'keys', r2: 'keys2', r3: 'keys2', r4: 'bass', r5: 'pad', r6: 'solo', r7: 'guitar', r8: null });
});

test('une longue partie est coupée aux longueurs du téléphone, sans perdre de mesure ; 3/4 accepté', () => {
  const notes = [];
  for (let b = 0; b < 22; b++) notes.push([b * 16, 2 + (b % 7), 40 + (b % 11)]);
  const an = M.read(midiOf([{ name: 'Bass', ch: 0, program: 33, notes }]), 'long.mid');
  const { recipe: r } = M.recipeOf(an, 'pop');
  assert.equal(r.scenes.reduce((a, id, i) => a + P.barsOf(id, r) * P.repOf(r, i), 0), 22);
  const waltz = M.read(midiOf([{ name: 'Piano', ch: 0, notes: [[0, 12, 60], [0, 12, 64], [0, 12, 67], [12, 12, 65], [12, 12, 69], [12, 12, 72]] }], { sig: [3, 4] }), 'v.mid');
  assert.equal(M.recipeOf(waltz, 'pop').recipe.meter, '3/4');
  P.useMeter({});
});

test('un riff en 5/4 reste en 5/4 : une mesure de 20 pas, le kick sur les cinq temps', () => {
  const bass = Array.from({ length: 20 }, (_, i) => [i, 1, i % 3 ? 36 : 48]);
  const kick = [0, 4, 8, 12, 16].map((s) => [s, 1, 36]);
  const an = M.read(midiOf([{ name: 'Basse', ch: 0, program: 38, notes: bass }, { name: 'Kick', ch: 9, notes: kick }], { bpm: 127, sig: [5, 4] }), 'riff.mid');
  assert.deepEqual([an.odd, an.meter, an.bars], [null, '5/4', 1]);
  const { recipe: r } = M.recipeOf(an, 'pop');
  assert.deepEqual([r.meter, r.tempo, r.scenes.length, P.barsOf(r.scenes[0], r)], ['5/4', 127, 1, 1]);
  const proj = P.build(r);
  assert.deepEqual(proj.timeSig, [5, 4]);
  const sc = proj.scenes[0];
  const t = proj.tracks.find((x) => P.playerOfTrack(x) === 'bass');
  assert.deepEqual(sc.data[t.id].events.map((e) => [e.step, e.notes[0]]), Array.from({ length: 20 }, (_, i) => [i, i % 3 ? 36 : 48]));
  assert.equal(r.edits[r.scenes[0]].drums.K.replace(/o/g, 'x'), 'x---x---x---x---x---');
  P.useMeter({});
});

test('un riff en 10/8 est posé en 4/4 et répété jusqu’à tomber juste : 5 mesures, la même boucle', () => {
  const bass = Array.from({ length: 20 }, (_, i) => [i, 1, i % 3 ? 36 : 48]);
  const an = M.read(midiOf([{ name: 'Basse', ch: 0, program: 38, notes: bass }], { bpm: 127, sig: [10, 8] }), 'riff.mid');
  assert.equal(an.odd, '10/8');
  assert.match(M.summary(an), /5 mesures de 4\/4 \(fichier en 10\/8\)/);
  const { recipe: r } = M.recipeOf(an, 'pop');
  assert.equal(r.scenes.length, 1);
  assert.equal(P.barsOf(r.scenes[0], r), 5);
  const proj = P.build(r);
  const sc = proj.scenes[0];
  const t = proj.tracks.find((x) => P.playerOfTrack(x) === 'bass');
  const got = sc.data[t.id].events.map((e) => [e.step, e.notes[0]]);
  assert.deepEqual(got, Array.from({ length: 80 }, (_, i) => [i, (i % 20) % 3 ? 36 : 48]));
});

test('une note tenue par-dessus une coupure de scène continue dans la suivante', () => {
  const notes = [];
  for (let b = 0; b < 22; b++) notes.push([b * 16 + 8, 16, 40 + (b % 11)]); // chaque note déborde sur la mesure suivante (aucune phrase répétée)
  const an = M.read(midiOf([{ name: 'Bass', ch: 0, program: 33, notes }]), 'long.mid');
  const { recipe: r } = M.recipeOf(an, 'pop');
  const second = r.edits[r.scenes[1]].bass.abs[0];
  const first = P.barsOf(r.scenes[0], r);
  assert.deepEqual(second.slice(0, 3), [0, 8, 40 + ((first - 1) % 11)]);
});

test('accords lus dans les notes : la basse départage', () => {
  const w = new Array(12).fill(0);
  [9, 0, 4].forEach((n) => (w[n] = 4));
  assert.equal(M.bestChord(w, 9), 'Am');
  assert.equal(M.bestChord(new Array(12).fill(0), null), null);
});
