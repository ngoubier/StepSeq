/*
 * Musicien Sampler de l'assistant (js/samplerband.js) : tonalité, jeu ★ par scène, recettes des 7 jeux, groupe
 * (js/bandgroup.js) et partie écrite par SS.bandSong.build.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['dirt.js', 'dirt-tuning.js', 'sounds.js', 'harmony.js', 'project.js', 'depart.js', 'sampler.js', 'samplerband.js', 'band-presets.js', 'bandgroup.js', 'band-songs.js', 'drum-patterns.js', 'arp.js', 'motifs.js', 'melody.js', 'bandsong.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const SB = SS.samplerBand;
const BG = SS.bandGroup;
const FX = (id) => SS.sampler.FX.findIndex((f) => f.id === id);

test('tonalité : la boucle va avec la chanson, sinon la transposition la plus courte', () => {
  assert.deepEqual(SB.parseTonalite('La mineur'), { pc: 9, minor: true });
  assert.deepEqual(SB.parseTonalite('Mi♭'), { pc: 3, minor: false });
  assert.equal(SB.parseTonalite('Mi3'), null); // une note seule n'est pas une tonalité
  assert.equal(SB.keyFit('La mineur', 'A minor').ok, true);
  assert.equal(SB.keyFit('La mineur', 'C major').ok, true); // relatif : mêmes notes
  assert.equal(SB.keyFit('La mineur', 'A dorian').ok, true); // 6 notes sur 7
  const f = SB.keyFit('Si♭', 'A major');
  assert.equal(f.ok, false);
  assert.equal(f.shift, -1);
  assert.equal(SB.keyFit(null, 'A minor').known, false);
  assert.equal(SB.tonaliteShift('La mineur', 2), 'Si mineur');
});

test('jeu ★ selon la scène : intro filtrée, montée qui s’ouvre, coupure muette, fin qui se ferme', () => {
  assert.equal(SB.starJeu('intro', { energy: 0.8 }), 'filtree');
  assert.equal(SB.starJeu('build', { energy: 0.9 }), 'ouvre');
  assert.equal(SB.starJeu('verse', { energy: 0.86, drums: 'build' }), 'ouvre');
  assert.equal(SB.starJeu('drop', { energy: 1 }), 'entiere');
  assert.equal(SB.starJeu('break', { energy: 0.7 }), 'non');
  assert.equal(SB.starJeu('outro', { energy: 0.8 }), 'ferme');
  assert.equal(SB.starJeu('chorus2', { energy: 1, last: true }), 'entiere');
});

test('recettes des jeux en Boucle : courbe de Filtre DJ, pads d’effets', () => {
  const o = { bars: 4, spb: 16, beat: 4 };
  assert.deepEqual(SB.partFor('entiere', o), { events: [], auto: null });
  const f = SB.partFor('ouvre', o).auto.filter;
  assert.ok(f[0] < -0.8 && f[63] === 0);
  assert.ok(SB.partFor('ferme', o).auto.filter[63] < -0.8);
  const non = SB.partFor('non', o).events;
  assert.deepEqual(non, [{ step: 0, len: 64, notes: [FX('silence')], vel: 0.9 }]);
  const beg = SB.partFor('begaie', o).events;
  assert.deepEqual(beg.map((e) => [e.step, e.len, e.notes[0]]), [[48, 12, FX('begaie8')], [60, 4, FX('begaie')]]);
  const hach = SB.partFor('hachee', o).events;
  assert.ok(hach.length >= 4 && hach.every((e) => SS.sampler.isFxEvent(e) && e.step + e.len <= 64));
  // les effets posés sont bien ceux que la piste rejoue (js/sampler.js fxAt)
  assert.equal(SS.sampler.fxAt(non, 30).id, 'silence');
});

test('recettes en Tranches : les tranches dans l’ordre, mélangées, répétées', () => {
  const o = { bars: 2, spb: 16, beat: 4, mode: 'tranches', loopSteps: 32, nSlices: 16 };
  const ent = SB.partFor('entiere', o).events;
  assert.equal(ent.length, 16);
  assert.deepEqual(ent.slice(0, 3).map((e) => [e.step, e.len, e.notes[0]]), [[0, 2, 36], [2, 2, 37], [4, 2, 38]]);
  const h = SB.partFor('hachee', { ...o, seed: 'x' }).events;
  assert.equal(h.length, 16);
  assert.deepEqual(h.map((e) => e.notes[0]).sort((a, b) => a - b), ent.map((e) => e.notes[0])); // les mêmes tranches
  assert.equal(h[0].notes[0], 36); // le temps fort garde sa tranche
  assert.notDeepEqual(h.map((e) => e.notes[0]), ent.map((e) => e.notes[0]));
  assert.deepEqual(SB.partFor('hachee', { ...o, seed: 'x' }), SB.partFor('hachee', { ...o, seed: 'x' })); // reproductible
  assert.deepEqual(SB.partFor('non', o).events, []);
  const beg = SB.partFor('begaie', o).events;
  assert.ok(beg.filter((e) => e.step >= 24).every((e) => e.notes[0] === beg.find((x) => x.step === 24).notes[0]));
});

test('groupe : type sampler, boucle ★ du style, relu du brouillon', () => {
  assert.ok(BG.TYPES.includes('sampler'));
  assert.equal(BG.ROLE_OF_TYPE.sampler, 'sampler');
  assert.equal(BG.BASE_NAME.sampler, 'Sampler');
  assert.equal(BG.recommended('sampler', 'funk', 'getlucky').pick[0], 'ch_disco');
  const p = SS.Band.STYLES.find((s) => s.id === 'funk').presets[0];
  const g = BG.defaultGroup(p);
  const rec = BG.add(g, 'sampler', { ms: { on: true, smp: { src: { lib: 'depart', id: 'ch_funk' }, bars: 2, warp: 'stretch', pitch: 2, mode: 'tranches', chop: { how: 'egales', n: 16 } } } });
  assert.equal(rec.name, 'Sampler');
  const back = BG.clean(JSON.parse(JSON.stringify(g)), p).list.at(-1);
  assert.deepEqual(back.ms.smp.src, { lib: 'depart', id: 'ch_funk' });
  assert.equal(back.ms.smp.pitch, 2);
  assert.equal(back.ms.smp.mode, 'tranches');
  // sans son : celui de départ
  assert.ok(BG.clean({ nextId: 2, list: [...g.list.filter((x) => x.base), { id: 'x9', base: null, name: 'S', type: 'sampler', ms: {} }] }, p).list.at(-1).ms.smp.src);
});

test('build : la piste Sampler reçoit le jeu ★ de chaque scène, ou celui choisi', () => {
  const p = SS.Band.STYLES.find((s) => s.id === 'funk').presets.find((x) => x.id === 'getlucky');
  const spec = SS.BandSongs[p.id];
  const tracks = [
    ...p.musicians.filter((m) => !m.optional && !m.kits).map((m) => ({ id: m.id, type: 'instrument', band: { style: 'funk', preset: p.id, musician: m.id, key: m.role } })),
    { id: 'smp', type: 'instrument', band: { style: 'funk', preset: p.id, musician: 'x1', key: 'sampler', label: 'Sampler' }, sampler: { src: { lib: 'depart', id: 'ch_disco' }, bars: 4 } },
  ];
  const res = SS.bandSong.build(spec, p.id, tracks);
  const sec0 = spec.form.split(/\s+/)[0].split('*')[0];
  const sc = res.scenes.find((x) => x.sec === sec0);
  const r = sc.smp['x1:sampler'];
  assert.ok(SB.JEU[r.star]);
  assert.equal(r.jeu, r.star);
  // une scène réglée « Ne joue pas » : l'effet Silence couvre la scène
  const parts = { [sec0]: { inst: { 'x1:sampler': { smp: { jeu: 'non' } } } } };
  const res2 = SS.bandSong.build(spec, p.id, tracks, { parts });
  const sc2 = res2.scenes.find((x) => x.sec === sec0);
  assert.equal(sc2.smp['x1:sampler'].jeu, 'non');
  assert.equal(SS.sampler.fxAt(sc2.data.smp.events, 0).id, 'silence');
  // coupé dans la scène (joue: false) = il se tait aussi
  const res3 = SS.bandSong.build(spec, p.id, tracks, { parts: { [sec0]: { inst: { 'x1:sampler': { off: true } } } } });
  assert.equal(res3.scenes.find((x) => x.sec === sec0).smp['x1:sampler'].jeu, 'non');
});
