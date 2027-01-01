/*
 * Session jam (js/jam.js) : accord joué → accord suivi par le groupe, quand il change, prise → chanson.
 *   node --test tests/jam.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['library.js', 'vsco.js', 'libre.js', 'dirt.js', 'sounds.js', 'harmony.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonesounds.js', 'phonekey.js', 'phonearp.js', 'phonesong.js', 'chords.js', 'jam.js', 'looper.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const J = SS.jam;
const P = SS.phoneSong;
const nm = (notes, opts) => J.name(J.detect(notes, opts));
const ch = (rootPc, type) => ({ rootPc, type, bassPc: rootPc });

test('accords joués : renversements, accords à quatre sons, deux notes, un doigt', () => {
  assert.equal(nm([57, 60, 64]), 'Am');
  assert.equal(nm([52, 55, 60]), 'C', 'un renversement joué serré garde le nom de l’accord');
  assert.equal(nm([40, 60, 64, 67]), 'C/E', 'la basse jouée à part, une quinte plus bas, fait un accord renversé');
  assert.equal(nm([62, 65, 69, 72]), 'Dm7');
  assert.equal(nm([55, 59, 62, 65]), 'G7');
  assert.equal(nm([58, 62, 65, 69]), 'B♭maj7', 'les noms s’écrivent comme on les tape (B♭, pas A♯)');
  assert.equal(nm([60, 65, 67]), 'Csus4');
  assert.equal(nm([60, 67]), 'C', 'quinte seule : le groupe joue l’accord sur la note grave');
  assert.equal(nm([64, 67]), 'Em', 'tierce mineure : mineur');
  assert.equal(J.detect([57]), null, 'une seule note ne change rien sans « Un doigt »');
  assert.equal(nm([57], { oneFinger: true }), 'Am', 'un doigt : l’accord de Do majeur sur La');
  assert.equal(nm([59], { oneFinger: true }), 'B°');
  assert.equal(nm([55], { oneFinger: true, key: { tonic: 'A', mode: 'minor' } }), 'G', 'un doigt dans la tonalité devinée');
});

test('accord frappé : seules les notes jouées ensemble comptent (mélodie sur un accord tenu)', () => {
  const held = new Map([[48, { at: 0 }], [52, { at: 10 }], [55, { at: 30 }]]);
  assert.deepEqual(J.strike(held, 40), [48, 52, 55]);
  held.set(72, { at: 900 });
  assert.deepEqual(J.strike(held, 910), [72], 'une note de mélodie jouée plus tard est seule : elle ne refait pas l’accord');
  assert.deepEqual(J.strike(new Map(), 0), []);
});

test('changement : au temps, à la mesure, tout de suite si l’accord arrive juste après le temps', () => {
  assert.equal(J.when('beat', 6), 'beat');
  assert.equal(J.when('beat', 8.5), 'now', 'un peu en retard sur le temps : on change tout de suite');
  assert.equal(J.when('bar', 20), 'bar');
  assert.equal(J.when('bar', 16.4), 'now');
  assert.equal(J.when('now', 7), 'now');
  assert.equal(J.when('beat', null), 'now', 'à l’arrêt : le groupe démarre sur l’accord');
});

test('retrigger : une nappe tenue rejoue le nouvel accord au milieu de la mesure', () => {
  const ev = [{ step: 0, len: 16, notes: [60] }, { step: 4, len: 2, notes: [62] }, { step: 10, len: 2, notes: [64] }];
  assert.deepEqual(J.retrigger(ev, 6), [{ step: 6, len: 10, notes: [60], shift: 0 }, { step: 10, len: 2, notes: [64] }]);
  assert.equal(J.retrigger(ev, 0), ev);
});

test('tonalité devinée et chiffres romains lisibles par la recette', () => {
  const am = ch(9, 'min');
  const k = J.guessKey([am, ch(5, 'maj'), ch(0, 'maj'), ch(7, 'maj')]);
  assert.deepEqual(k, { tonic: 'A', mode: 'minor' });
  assert.deepEqual(J.guessKey([ch(0, 'maj'), ch(7, 'maj'), am, ch(5, 'maj')]), { tonic: 'C', mode: 'major' });
  assert.equal(J.roman(am, k), 'i');
  assert.equal(J.roman(ch(4, '7'), k), 'V7');
  assert.equal(J.roman(ch(10, 'maj'), { tonic: 'C', mode: 'major' }), 'bVII');
  assert.equal(J.roman(ch(8, 'aug'), { tonic: 'C', mode: 'major' }), 'bVI', 'un accord que la recette ne connaît pas est rapproché');
  for (let pc = 0; pc < 12; pc++)
    for (const c of SS.CHORDS) assert.ok(P.validRoman(J.roman(ch(pc, c.id))), `${pc} ${c.id}`);
});

// prise : Am F C G deux fois, puis Dm Am E7 E7, puis deux mesures de G (fin)
function takeOf(list, extra = {}) {
  return { start: 32, end: 32 + 16 * list.length, spb: 16, beat: 4, changes: list.map((c, i) => ({ abs: 32 + 16 * i, chord: c })), energy: [{ abs: 32, e: 1 }], notes: [], ...extra };
}
const AM = ch(9, 'min');
const F = ch(5, 'maj');
const C = ch(0, 'maj');
const G = ch(7, 'maj');
const SONG = [AM, F, C, G, AM, F, C, G, ch(2, 'min'), AM, ch(4, '7'), ch(4, '7'), G, G];

test('prise → scènes : phrases de 4 mesures, phrases qui reviennent, fin courte', () => {
  const pl = J.plan(takeOf(SONG));
  assert.deepEqual(pl.key, { tonic: 'A', mode: 'minor' });
  assert.deepEqual(pl.scenes.map((s) => [s.type, s.name, s.bars]), [['verse', 'Couplet', 4], ['verse2', 'Couplet 2', 4], ['chorus', 'Refrain', 4], ['outro', 'Fin', 2]]);
  assert.deepEqual(J.summary(pl).map((s) => `${s.name}×${s.n}`), ['Couplet×2', 'Refrain×1', 'Fin×1']);
  // deux accords dans une mesure (deux temps chacun) ; un accord d'un seul temps ne compte pas
  const t = takeOf([C]);
  t.changes.push({ abs: 40, chord: G });
  assert.deepEqual(J.bars(t)[0].names, ['C', 'G']);
  t.changes.push({ abs: 44, chord: F });
  assert.deepEqual(J.bars(t)[0].names, ['C']);
});

test('prise → chanson : accords par scène, parties selon l’énergie, ta partie gardée telle quelle', () => {
  const take = takeOf(SONG, { energy: [{ abs: 32, e: 1 }, { abs: 32 + 16 * 8, e: 2 }], notes: [{ s: 33.2, e: 35, midi: 72, vel: 0.8 }, { s: 33.2, e: 35, midi: 76, vel: 0.8 }, { s: 100, e: 104, midi: 74, vel: 0.6 }] });
  const base = P.fresh();
  base.mus.pad.on = true;
  base.mus.keys.on = false;
  const { recipe } = J.recipe(base, take, { mus: ['drums', 'bass', 'pad'] });
  assert.equal(recipe.tonic, 9);
  assert.equal(recipe.mode, 'minor');
  assert.deepEqual(recipe.scenes, ['verse', 'verse2', 'chorus', 'outro']);
  assert.deepEqual(recipe.chords.verse, ['i', 'VI', 'III', 'VII']);
  assert.deepEqual(recipe.chords.chorus, ['iv', 'i', 'V7', 'V7']);
  assert.equal(recipe.bars.outro, 2);
  assert.equal(recipe.parts.chorus.pad, P.planPart('pad', 'chorus', recipe).id, 'énergie Forte : la nappe du Refrain');
  const pj = P.build(P.clean(recipe));
  assert.deepEqual(pj.scenes.map((s) => s.name), ['Couplet', 'Couplet 2', 'Refrain', 'Fin']);
  assert.deepEqual(pj.scenes[2].grid.chords.map((c) => [c.step, c.degree, c.type]), [[0, 3, 'min'], [16, 0, 'min'], [32, 4, '7'], [48, 4, '7']]);
  assert.deepEqual(J.userEvents(take, 32, 64), [{ step: 1, len: 2, notes: [72, 76], vel: 0.8, shift: 0.2 }]);
  assert.deepEqual(J.userEvents(take, 96, 64), [{ step: 4, len: 4, notes: [74], vel: 0.6 }]);
});

test('parties selon l’énergie : la batterie suit le type de scène, un motif choisi l’emporte', () => {
  const r = P.fresh();
  assert.equal(J.partsFor(r, 1, ['drums', 'bass']).drums, undefined);
  assert.equal(J.partsFor(r, 1, ['bass']).bass, P.planPart('bass', 'verse', r).id);
  assert.equal(J.partsFor(r, 2, ['drums'], { drums: 'rock8' }).drums, 'rock8');
  assert.deepEqual(J.ENERGY_SCENE, ['intro', 'verse', 'chorus']);
});

test('accord écrit → notes (outil de Claude)', () => {
  for (const x of ['Am', 'C/E', 'G7', 'Bbmaj7', 'F♯m', 'Dm7', 'Csus4']) assert.equal(J.name(J.detect(J.notesOfName(x))).replace('B♭', 'Bb').replace('F♯', 'F♯'), x, x);
  assert.equal(J.notesOfName('Xyz'), null);
});

test('nom d’un accord épelé dans la tonalité', () => {
  const ch = (rootPc, type) => ({ rootPc, type, bassPc: rootPc });
  assert.equal(J.name(ch(1, 'maj'), { tonic: 'A♭', mode: 'major' }), 'D♭');
  assert.equal(J.name(ch(1, 'min'), { tonic: 'A', mode: 'major' }), 'C♯m');
  assert.equal(J.name(ch(1, 'maj')), 'C♯');
});

test('prise : la tonalité choisie passe avant la tonalité devinée', () => {
  const ch = (rootPc, type) => ({ rootPc, type, bassPc: rootPc });
  const take = { start: 0, end: 64, spb: 16, beat: 4, changes: [{ abs: 0, chord: ch(0, 'maj') }, { abs: 32, chord: ch(7, 'maj') }], energy: [], notes: [] };
  assert.deepEqual(J.plan({ ...take, key: { tonic: 'G', mode: 'major' } }).key, { tonic: 'G', mode: 'major' });
});

test('les 16 pavés du Looper sont des accords que le groupe sait jouer, dans toutes les couleurs', () => {
  for (const key of [{ tonic: 'C', mode: 'major' }, { tonic: 'A', mode: 'minor' }, { tonic: 'E♭', mode: 'major' }, { tonic: 'F♯', mode: 'minor' }])
    for (const col of SS.looper.CHORD_COLORS)
      SS.looper.chordPads(key, 'pad', { color: col.id }).forEach((p, i) => {
        const id = SS.harmony.identify(p.notes);
        assert.ok(id, `${key.tonic} ${col.id} pavé ${i}`);
        assert.ok(J.roman({ rootPc: id.rootPc, type: id.type, bassPc: id.rootPc }, key), `${key.tonic} ${col.id} ${p.name}`);
      });
});

test('Arpège : 20 sons à lui, celui du style au départ, joués par la piste construite', () => {
  const all = J.ARP_SOUNDS.flatMap(([, l]) => l.map(([t]) => t));
  assert.equal(all.length, 20);
  assert.equal(J.arpSound('dance', ''), 'syn_arptrance');
  assert.equal(J.arpSound('pop', 'vsco_harp'), 'vsco_harp');
  assert.equal(J.arpSound('latin', 'piano'), 'syn_firestone'); // hors liste : celui du style
  P.STYLES.forEach((s) => assert.ok(all.includes(J.arpSound(s.id, '')), s.id));
  all.forEach((tok) => {
    const r = P.fresh('pop');
    r.mus.keys2 = { on: true, pick: 0, snd: tok };
    const c = P.clean(r);
    assert.equal(c.mus.keys2.snd, tok, `${tok} gardé par clean`);
    const t = P.build(c).tracks.find((x) => P.playerOfTrack(x) === 'keys2');
    assert.equal(t.instrument, tok, `${tok} joué`);
  });
});

test('style Ambient : sans batterie en Calme, Célesta à l’Arpège', () => {
  const amb = P.STYLES.find((s) => s.id === 'ambient');
  assert.ok(amb);
  assert.equal(J.arpSound('ambient', ''), 'libre_celesta');
  const MUS = ['drums', 'bass', 'pad', 'keys', 'guitar', 'keys2'];
  const hits = (e) => {
    const r = P.fresh('ambient');
    r.mus.keys2 = { on: true, pick: 0, snd: J.arpSound('ambient', '') };
    Object.keys(r.mus).forEach((k) => (r.mus[k].on = MUS.includes(k)));
    const sc = J.ENERGY_SCENE[e];
    r.scenes = [sc];
    P.setBars(r, sc, 1);
    P.setChords(r, sc, ['i'], [1]);
    Object.entries(J.partsFor(r, e, MUS, {})).forEach(([mu, v]) => P.setPart(r, mu, sc, v));
    const pj = P.build(P.clean(r));
    return { drums: pj.tracks.filter((t) => t.type === 'drum').reduce((a, t) => a + t.steps.filter((v) => v > 0).length, 0), mel: pj.tracks.filter((t) => t.type !== 'drum' && t.events.length).length };
  };
  assert.equal(hits(0).drums, 0, 'Calme : pas de batterie');
  assert.ok(hits(1).drums > 0, 'Normal : percussions');
  [0, 1, 2].forEach((e) => assert.equal(hits(e).mel, 5, `énergie ${e} : basse, piano, arpège, nappe, guitare jouent`));
});

test('grille qui tourne seule : historique des mesures, n dernières, grilles toutes faites', () => {
  const h = [];
  for (let i = 0; i < 10; i++) J.histPush(h, ch(i % 12, 'maj'));
  assert.equal(h.length, J.HIST_MAX, 'les 8 dernières mesures seulement');
  J.histChange(h, 8, ch(7, 'maj'));
  J.histChange(h, 12, ch(7, 'maj'));
  assert.deepEqual(h[7].map((x) => x.at), [0, 8], 'un changement au temps 3, pas deux fois le même accord');
  assert.equal(J.barName(h[7]), 'A G');
  const g = J.gridOf(h, 4);
  assert.equal(g.length, 4);
  g[3].push({ at: 4, chord: ch(0, 'maj') });
  assert.equal(h[7].length, 2, 'la grille est une copie');
  const h2 = [];
  [ch(9, 'min'), ch(5, 'maj'), ch(0, 'maj'), ch(7, 'maj'), ch(7, 'maj')].forEach((c) => J.histPush(h2, c));
  assert.deepEqual(J.gridOf(h2, 4, true).map((b) => J.barName(b)), ['Am', 'F', 'C', 'G'], 'mesure en cours où G continue : laissée de côté');
  assert.deepEqual(J.gridOf(h2, 4).map((b) => J.barName(b)), ['F', 'C', 'G', 'G'], 'mesure finie : gardée');
  const prog = SS.harmony.progressions({ tonic: 'C', mode: 'major' })[0];
  const g2 = J.gridOfChords(prog.chords, 2);
  assert.equal(g2.length, 8);
  assert.deepEqual(g2.filter((_, i) => i % 2 === 0).map((b) => J.barName(b)), ['C', 'G', 'Am', 'F']);
});

test('accords conseillés : suites courantes et fin d’une grille connue', () => {
  const am = { tonic: 'A', mode: 'minor' };
  const a = J.advice(am, [ch(9, 'min')]);
  assert.equal(a.degree, 0);
  assert.deepEqual(a.strong.sort(), [3, 5, 6], 'après Am : Dm, F, G');
  assert.equal(a.next, null, 'un seul accord : pas encore de grille');
  const g = J.advice(am, [ch(9, 'min'), ch(9, 'min'), ch(5, 'maj'), ch(0, 'maj')]);
  assert.equal(g.next && g.next.rootPc, 7, 'Am F C → G (Am F C G)');
  assert.equal(g.grid, 'Am F C G');
  const c = J.advice({ tonic: 'C', mode: 'major' }, [ch(2, 'min'), ch(7, '7')]);
  assert.deepEqual(c.strong, [0, 5], 'après G7 en Do : C, Am');
  assert.equal(c.next && c.next.rootPc, 0, 'Dm G7 → C (cadence)');
  assert.equal(J.advice(am, [ch(1, 'maj')]).degree, -1, 'accord emprunté : pas de conseil');
});

test('parties touchées en jouant : scènes nommées Couplet, Refrain, Couplet 2…', () => {
  const am = ch(9, 'min'), f = ch(5, 'maj'), c = ch(0, 'maj'), g = ch(7, 'maj');
  const changes = [];
  const seq = [am, f, c, g, f, g, c, am, am, f, c, g, f, g, c, am];
  seq.forEach((x, i) => changes.push({ abs: i * 16, chord: x }));
  const take = { start: 0, end: 16 * 16, spb: 16, beat: 4, key: { tonic: 'A', mode: 'minor' }, changes, energy: [], sections: [{ abs: 0, id: 'verse' }, { abs: 64, id: 'chorus' }, { abs: 128, id: 'verse' }, { abs: 192, id: 'chorus' }] };
  const pl = J.plan(take);
  assert.deepEqual(pl.scenes.map((s) => s.name), ['Couplet', 'Refrain', 'Couplet 2', 'Refrain 2']);
  assert.deepEqual(pl.scenes.map((s) => s.type), ['verse', 'chorus', 'verse2', 'chorus2']);
  assert.equal(pl.scenes[1].phrase.bars.map((b) => b.names[0]).join(' '), 'F G C Am');
  const long = J.plan({ ...take, sections: [{ abs: 0, id: 'verse' }, { abs: 128, id: 'chorus' }] });
  assert.deepEqual(long.scenes.map((s) => s.name), ['Couplet', 'Couplet 2', 'Refrain', 'Refrain 2'], '8 mesures de couplet : deux scènes de 4');
  assert.deepEqual(J.summary(long).map((x) => `${x.name}×${x.n}`), ['Couplet×2', 'Refrain×2']);
});

test('parties : la mesure où l’accord d’avant continue reste avec la partie d’avant ; Finir = Fin', () => {
  const am = ch(9, 'min'), f = ch(5, 'maj'), c = ch(0, 'maj'), g = ch(7, 'maj');
  const seq = [am, f, f, g, c, am, am];
  const take = { start: 0, end: seq.length * 16, spb: 16, beat: 4, key: { tonic: 'A', mode: 'minor' }, changes: seq.map((x, i) => ({ abs: i * 16, chord: x })), energy: [], sections: [{ abs: 0, id: 'verse' }, { abs: 32, id: 'chorus' }] };
  const pl = J.plan(take);
  assert.deepEqual(pl.scenes.map((s) => `${s.name}:${s.bars}`), ['Couplet:3', 'Refrain:4'], 'F tenu au passage : reste au Couplet');
  const t2 = { ...take, end: 8 * 16, changes: [...take.changes, { abs: 112, chord: am }], sections: [{ abs: 0, id: 'verse' }, { abs: 48, id: 'chorus' }] };
  assert.equal(J.plan(t2).scenes.at(-1).name, 'Fin');
});

test('Calme : chaque musicien prend sa partie la plus clairsemée du style, et joue toujours', () => {
  const P = SS.phoneSong;
  const r = P.fresh('pop');
  const mus = ['drums', 'bass', 'pad', 'keys', 'guitar'];
  mus.forEach((mu) => r.mus[mu] && (r.mus[mu].on = true));
  const calm = SS.jam.partsFor(r, 0, mus);
  const normal = SS.jam.partsFor(r, 1, mus);
  assert.equal(calm.bass, 'whole'); // basse en rondes au lieu des croches
  assert.equal(calm.keys, 'sustain'); // clavier tenu
  assert.notEqual(calm.keys, normal.keys);
  assert.ok(mus.filter((mu) => mu !== 'drums').every((mu) => calm[mu] && calm[mu] !== 'off'));
  ['dance', 'latin', 'ambient'].forEach((style) => {
    const x = P.fresh(style);
    mus.forEach((mu) => x.mus[mu] && (x.mus[mu].on = true));
    const c = SS.jam.partsFor(x, 0, mus);
    Object.entries(c).forEach(([mu, id]) => assert.ok(P.motifs(mu, x).includes(id), `${style} ${mu} ${id}`));
  });
  // un motif choisi dans la carte du musicien l'emporte
  assert.equal(SS.jam.partsFor(r, 0, mus, { bass: '8' }).bass, '8');
});

test('nouveaux styles (Rock, Ballade, Soul, Funk, Reggae, Synthwave, Reggaeton, Techno, Drum & bass, Hip-hop, Orchestre) : leurs musiciens, leurs sons, et chacun joue en Calme, Normal, Énergique', () => {
  const MUS = ['drums', 'bass', 'pad', 'keys', 'guitar', 'keys2'];
  const want = { rock: ['gm_rock_organ', 'gm_overdriven_guitar'], ballade: ['vcsl_steinway', 'gm_acoustic_guitar_steel'], soul: ['gm_epiano1', 'gm_electric_guitar_jazz'], funk: ['gm_clavinet', 'gm_electric_guitar_muted'], reggae: ['vcsl_organ_full', 'gm_electric_guitar_clean'], synthwave: ['gm_epiano2', 'gm_electric_guitar_clean'], reggaeton: ['piano', 'gm_acoustic_guitar_nylon'], techno: ['piano', 'gm_electric_guitar_clean'], dnb: ['gm_epiano1', 'gm_electric_guitar_clean'], hiphop: ['gm_epiano1', 'gm_electric_guitar_jazz'], orchestre: ['vsco_horn', 'vsco_harp'] };
  Object.entries(want).forEach(([id, [keys, guitar]]) => {
    const sty = P.STYLES.find((s) => s.id === id);
    assert.ok(sty && sty.jamOn && sty.jamOn.every((mu) => MUS.includes(mu)), id);
    assert.ok(J.ARP_SOUNDS.flatMap(([, l]) => l).some(([t]) => t === J.arpSound(id, '')), `${id} : son d’Arpège`);
    const r0 = P.fresh(id);
    assert.equal(P.sounds('keys', r0)[0].tok, keys, `${id} : clavier`);
    assert.equal(P.sounds('guitar', r0)[0].tok, guitar, `${id} : guitare`);
    const notes = (e) => {
      const r = P.fresh(id);
      r.mus.keys2 = { on: true, pick: 0, snd: J.arpSound(id, '') };
      Object.keys(r.mus).forEach((k) => (r.mus[k].on = sty.jamOn.includes(k)));
      const sc = J.ENERGY_SCENE[e];
      r.scenes = [sc];
      P.setBars(r, sc, 1);
      P.setChords(r, sc, ['I'], [1]);
      Object.entries(J.partsFor(r, e, sty.jamOn, {})).forEach(([mu, v]) => P.setPart(r, mu, sc, v));
      const pj = P.build(P.clean(r));
      const out = {};
      pj.tracks.forEach((t) => {
        const mu = P.playerOfTrack(t);
        out[mu] = (out[mu] || 0) + (t.type === 'drum' ? t.steps.filter((v) => v > 0).length : t.events.length);
      });
      return out;
    };
    [0, 1, 2].forEach((e) => {
      const n = notes(e);
      sty.jamOn.filter((mu) => mu !== 'drums' && mu !== 'keys2').forEach((mu) => assert.ok(n[mu] > 0, `${id} énergie ${e} : ${mu} joue`));
    });
    if (id === 'ballade' || id === 'orchestre') assert.ok(!notes(1).drums && notes(2).drums > 0, `${id} : batterie seulement en Énergique`);
    else assert.ok(notes(2).drums > 0, `${id} : batterie en Énergique`);
  });
});
