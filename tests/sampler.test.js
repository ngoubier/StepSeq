/*
 * Échantillonneur, piste Boucle (js/sampler.js) : réglages relus, mesures devinées, tranches d'Étirer,
 * bibliothèque « Mes sons », relecture d'un projet.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

globalThis.window = globalThis;
const load = (f) => (0, eval)(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'));
load('sounds.js');
load('arp.js');
load('project.js');
load('depart.js');
load('sampler.js');
const M = SS.sampler;

test('la famille Échantillonneur et son instrument Boucle existent', () => {
  const inst = SS.findInstrument('sampler', 'boucle');
  assert.equal(inst.kind, 'sampler');
  assert.ok(SS.isSampler({ type: 'instrument', family: 'sampler', instrument: 'boucle' }));
  assert.ok(!SS.isSampler({ type: 'instrument', family: 'ambient', instrument: 'jardin' }));
});

test('réglages : clés connues seulement, bornées', () => {
  const c = M.clean({ src: { lib: 'depart', id: 'bt_shuffle' }, bars: 99, warp: 'bidon', rev: 'oui', norm: true, dj: -3, octets: [1, 2] });
  assert.deepEqual(c, { src: { lib: 'depart', id: 'bt_shuffle' }, bars: M.MAX_BARS, warp: 'stretch', norm: true, dj: -1 });
  assert.equal(M.clean({ src: { lib: 'user', key: '../x' } }).src, null);
  assert.deepEqual(M.clean({ src: { lib: 'user', key: 'abcdef0123456789abcdef01', name: 'boucle.wav', buf: 'x' } }).src, { lib: 'user', key: 'abcdef0123456789abcdef01', name: 'boucle.wav' });
});

test('mesures devinées : le tempo le plus plausible', () => {
  assert.equal(M.guessBars(2, 4), 1); // 120 BPM en 1 mesure
  assert.equal(M.guessBars(8, 4), 4); // 4 mesures à 120
  assert.equal(M.guessBars(4.364, 4), 2); // 110 BPM en 2 mesures
  assert.equal(M.guessBars(0), 1);
  assert.equal(M.srcBpm(4, 2, 4), 120);
  assert.equal(M.beatsOfMeter('6/8'), 2);
  assert.equal(M.beatsOfMeter('3/4'), 3);
  assert.equal(M.beatsOfMeter(undefined), 4);
});

test('sons de départ : mesures du catalogue, Sans pour un coup', () => {
  const loop = SS.DEPART.sons.find((s) => s.bpm);
  const hit = SS.DEPART.sons.find((s) => !s.bpm);
  const a = M.settingsFor({ lib: 'depart', id: loop.id });
  assert.equal(a.bars, loop.mesures);
  assert.equal(a.warp, /^bt_/.test(loop.id) ? 'beats' : 'stretch'); // batterie : Rythmique (attaques gardées)
  const mel = SS.DEPART.sons.find((x) => x.bpm && x.famille === 'guitare');
  assert.equal(M.settingsFor({ lib: 'depart', id: mel.id }).warp, 'stretch');
  const b = M.settingsFor({ lib: 'depart', id: hit.id });
  assert.equal(b.warp, 'off');
  assert.equal(b.bars, 1);
  const s = M.settings({ type: 'instrument', family: 'sampler', instrument: 'boucle', sampler: { src: { lib: 'depart', id: loop.id } } });
  assert.equal(s.bars, loop.mesures);
  assert.equal(s.info.nom, loop.nom);
  // son importé : mesures devinées d'après sa durée
  const u = M.settingsFor({ lib: 'user', key: 'abcdef0123456789abcdef01', name: 'x.wav' }, { dur: 8, tempo: 120 });
  assert.equal(u.bars, 4);
  assert.equal(u.dur, 8);
});

test('Étirer : une tranche par pas, comblée quand la lecture est plus lente', () => {
  // plus rapide que l'original : la tranche est coupée à la durée du pas
  assert.deepEqual(M.slicePlan(3, 0.2, 0.15), [{ at: 0, off: 0.6000000000000001, len: 0.15 }]);
  // plus lent : la tranche entière, puis sa seconde moitié reprise jusqu'à remplir le pas
  const parts = M.slicePlan(2, 0.1, 0.16);
  assert.equal(parts[0].off, 0.2);
  assert.equal(parts[0].len, 0.1);
  const total = parts.reduce((a, x) => a + x.len, 0);
  assert.ok(Math.abs(total - 0.16) < 1e-9);
  parts.slice(1).forEach((x) => assert.ok(x.off >= 0.25 - 1e-9 && x.off + x.len <= 0.3 + 1e-9));
});

test('longueur de la boucle en pas, d’après la mesure de la chanson', () => {
  assert.equal(M.loopSteps({ timeSig: [4, 4] }, 2), 32);
  assert.equal(M.loopSteps({ timeSig: [6, 8] }, 1), 12);
});

test('Mes sons : importés d’abord, puis les familles de départ ; recherche', () => {
  const users = [{ key: 'abcdef0123456789abcdef01', name: 'ma boucle.wav', dur: 4 }];
  const g = M.library('', users);
  assert.equal(g[0].nom, 'Importés');
  assert.equal(g[0].sons[0].nom, 'ma boucle');
  assert.equal(g.length, 1 + SS.DEPART.familles.length);
  const n = g.slice(1).reduce((a, x) => a + x.sons.length, 0);
  assert.equal(n, SS.DEPART.sons.length);
  const f = M.library('shuffle', users);
  assert.ok(f.length >= 1 && f.every((x) => x.sons.every((s) => /shuffle/i.test(s.nom))));
});

test('relecture d’un projet : la piste Boucle garde son son, jamais d’octets', () => {
  const p = SS.normalizeProject({
    tempo: 100,
    tracks: [{ id: 'b1', name: 'Boucle', type: 'instrument', family: 'sampler', instrument: 'boucle', events: [], sampler: { src: { lib: 'depart', id: 'bt_shuffle' }, bars: 2, warp: 'platine', octets: 'xxx' } }],
  });
  const t = p.tracks[0];
  assert.deepEqual(t.sampler, { src: { lib: 'depart', id: 'bt_shuffle' }, bars: 2, warp: 'platine' });
  assert.ok(SS.isSampler(t));
});

test('Tranches : réglages de la découpe et des pads relus et bornés', () => {
  const c = M.clean({ src: { lib: 'depart', id: 'bt_funk' }, mode: 'tranches', chop: { how: 'egales', n: 7 }, slices: [0.5, 0, 0.5, -1, 'x', 0.25], pads: [{ tune: 40, vol: 2, cut: 9, rev: true }, null, { vol: 1 }] });
  assert.equal(c.mode, 'tranches');
  assert.deepEqual(c.chop, { how: 'egales', n: 16 });
  assert.deepEqual(c.slices, [0, 0.25, 0.5]);
  assert.deepEqual(c.pads, [{ tune: 24, vol: 1.5, rev: true }, null, null]);
  assert.equal(M.clean({ mode: 'autre' }).mode, undefined);
  assert.equal(M.modeOf({ sampler: { mode: 'tranches' } }), 'tranches');
  assert.equal(M.modeOf({}), 'boucle');
});

test('Tranches : découpes en parts égales et au temps', () => {
  assert.deepEqual(M.chopTimes({ how: 'egales', n: 4 }, { dur: 2 }), [0, 0.5, 1, 1.5]);
  // 2 mesures en 4/4 à la croche : 16 tranches
  assert.equal(M.chopTimes({ how: 'temps', div: 8 }, { dur: 4, bars: 2, beats: 4 }).length, 16);
  assert.deepEqual(M.sliceSpan([0, 0.5, 1.2], 2, 2), { start: 1.2, end: 2 });
});

test('Tranches : attaques trouvées sur des coups réguliers, le seuil en garde moins', () => {
  const sr = 22050;
  const d = new Float32Array(sr * 2);
  const hits = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75];
  hits.forEach((t, i) => {
    const a = i % 2 ? 0.25 : 1; // un coup fort, un coup faible
    for (let j = 0; j < 2000; j++) d[Math.round(t * sr) + j] += a * Math.sin(j * 0.3) * Math.exp(-j / 400);
  });
  for (let i = 0; i < d.length; i++) d[i] += (Math.random() - 0.5) * 0.002;
  const all = M.detectOnsets(d, sr, 0.1);
  assert.equal(all.length, 8);
  all.forEach((t, i) => assert.ok(Math.abs(t - hits[i]) < 0.02, `attaque ${i} : ${t}`));
  assert.ok(M.detectOnsets(d, sr, 1).length <= all.length);
});

test('Tranches : motif d’origine, chaque tranche sur son pas', () => {
  // 4 tranches dans 2 s, boucle de 16 pas
  const ev = M.originalPattern([0, 0.5, 1, 1.5], 2, 16);
  assert.deepEqual(ev.map((e) => [e.step, e.len, e.notes[0]]), [[0, 4, 36], [4, 4, 37], [8, 4, 38], [12, 4, 39]]);
  assert.equal(M.padOfNote(37), 1);
});

test('Étirer (WSOLA) : la durée change, la hauteur reste', () => {
  const sr = 8000;
  const f = 220;
  const x = Float32Array.from({ length: sr }, (_, i) => Math.sin((2 * Math.PI * f * i) / sr) * 0.5);
  const zc = (d) => {
    let n = 0;
    for (let i = 2000; i < d.length - 2000; i++) if (d[i - 1] < 0 && d[i] >= 0) n++;
    return n / ((d.length - 4000) / sr);
  };
  for (const alpha of [0.8, 1.25]) {
    const [y] = M.wsola([x], alpha, { N: 512 });
    assert.equal(y.length, Math.round(sr * alpha));
    assert.ok(Math.abs(zc(y) - f) < 3, `hauteur ${zc(y)} Hz pour ${f} Hz (×${alpha})`);
    // niveau régulier (fenêtres bien recollées)
    let mx = 0, mn = 1;
    for (let b = 1000; b + 400 < y.length - 1000; b += 400) {
      let e = 0;
      for (let i = b; i < b + 400; i++) e = Math.max(e, Math.abs(y[i]));
      mx = Math.max(mx, e);
      mn = Math.min(mn, e);
    }
    assert.ok(mn > 0.4 && mx < 0.6, `niveau ${mn}–${mx}`);
  }
});

test('Rythmique transposée : la tranche dure moins, le pas reste comblé', () => {
  const parts = M.slicePlan(0, 0.1, 0.1, 2); // une octave plus haut : la tranche dure 0,05 s
  assert.equal(parts[0].len, 0.05);
  assert.ok(Math.abs(parts.reduce((a, x) => a + x.len, 0) - 0.1) < 1e-9);
  assert.equal(M.clean({ pitch: 30 }).pitch, 12);
  assert.equal(M.clean({ pitch: 0 }).pitch, undefined);
});

test('mode Instrument : réglages relus, note d’origine devinée', () => {
  const c = M.clean({ src: { lib: 'depart', id: 'gt_note_folk' }, mode: 'instrument', root: 200, jeu: 'entier' });
  assert.equal(c.mode, 'instrument');
  assert.equal(c.root, M.ROOT_MAX);
  assert.equal(c.jeu, 'entier');
  assert.equal(M.clean({ jeu: 'bidon', mode: 'clavier' }).jeu, undefined);
  assert.equal(M.clean({ mode: 'clavier' }).mode, undefined);
  assert.equal(M.modeOf({ sampler: { mode: 'instrument' } }), 'instrument');
  assert.equal(M.rootGuess({ tonalite: 'Mi3' }), 52);
  assert.equal(M.rootGuess({ tonalite: 'La1' }), 33);
  assert.equal(M.rootGuess({ tonalite: 'Si♭ mineur' }), 70);
  assert.equal(M.rootGuess({ tonalite: 'Ré♭', famille: 'basse' }), 37);
  assert.equal(M.rootGuess(null), 60);
  assert.equal(M.settings({ sampler: { src: { lib: 'depart', id: 'bs_note_electrique' }, mode: 'instrument' } }).root, 28);
  assert.equal(M.settings({ sampler: { src: { lib: 'depart', id: 'bs_note_electrique' }, mode: 'instrument', root: 40 } }).root, 40);
});

test('16 niveaux : copies du pad sur une banque libre', () => {
  const base = [{ tune: 2, vol: 0.8 }];
  const f = M.applyLevels(base, 5, 0, 'force');
  assert.equal(f.bank, 1); // la banque A a des tranches
  assert.equal(f.pads.length, 32);
  const lv = f.pads.slice(16);
  assert.ok(lv.every((p) => p.slice === 0 && p.lv === 'force' && p.tune === 2));
  assert.ok(lv[0].vol < lv[8].vol && lv[8].vol < lv[15].vol);
  assert.equal(lv[15].vol, 0.8);
  const h = M.applyLevels(base, 5, 0, 'hauteur', 1);
  assert.equal(h.pads[16 + 4].tune, 2); // pad 5 : hauteur du pad d'origine
  assert.equal(h.pads[16].tune, -2);
  const fl = M.applyLevels([], 5, 3, 'filtre').pads.slice(16);
  assert.equal(fl[0].lp, 120);
  assert.ok(fl[15].lp === undefined && fl[15].slice === 3); // ouvert
  // une banque de copies peut être refaite ; une deuxième va sur la banque suivante
  assert.equal(M.levelsBank(f.pads, 5), 1);
  assert.equal(M.levelsBank(f.pads.concat(Array(16).fill({ tune: 1 })), 5), 1);
  // copies jouées : padOn, relecture
  const S = M.clean({ pads: f.pads });
  assert.ok(M.padOn(S, 20, 5) && M.padOn(S, 2, 5) && !M.padOn(S, 6, 5));
  assert.equal(S.pads[20].slice, 0);
  // Non : la banque est vidée
  assert.equal(M.applyLevels(f.pads, 5, 0, null, 1).pads.length, 1);
  // aucune banque libre
  assert.equal(M.applyLevels([], 64, 0, 'force').bank, -1);
});

test('répétition de note : durée d’un coup', () => {
  assert.equal(M.repeatEvery(120, 4), 0.125);
  assert.equal(M.repeatEvery(120, 0), 0);
  assert.ok(Math.abs(M.repeatEvery(120, 6) - 1 / 12) < 1e-9);
});

test('pads d’effets : effet à un pas, prise enregistrée', () => {
  let evs = [{ step: 0, len: 4, notes: [60], vel: 0.8 }];
  evs = M.writeFx(evs, 4, 'begaie');
  evs = M.writeFx(evs, 5, 'begaie');
  evs = M.writeFx(evs, 6, 'begaie');
  assert.equal(evs.filter(M.isFxEvent).length, 1);
  assert.deepEqual(M.fxAt(evs, 5), { id: 'begaie', from: 4, len: 3 });
  assert.equal(M.fxAt(evs, 7), null);
  assert.equal(M.fxAt(evs, 1), null); // une note ordinaire n'est pas un effet
  // un autre effet au milieu coupe le premier
  evs = M.writeFx(evs, 5, 'scratch');
  assert.deepEqual(M.fxAt(evs, 4), { id: 'begaie', from: 4, len: 1 });
  assert.equal(M.fxAt(evs, 5).id, 'scratch');
  assert.equal(M.writeFx(evs, 5, 'scratch'), evs); // déjà là
  assert.equal(M.FX.length, M.FX_NOTES);
});

test('Mes sons : boucle rééchantillonnée et coups gardent mesures et nature', () => {
  const users = [{ key: 'abcdef12', name: 'Rééch.wav', dur: 4, bars: 2, bpm: 120 }, { key: 'abcdef13', name: 'Coup T1.wav', dur: 0.2, coup: true }];
  const a = M.findSound({ lib: 'user', key: 'abcdef12' }, users);
  assert.equal(a.bars, 2);
  assert.equal(a.boucle, true);
  assert.equal(M.findSound({ lib: 'user', key: 'abcdef13' }, users).boucle, false);
  const lib = M.library('', users)[0].sons;
  assert.equal(lib[0].meta, '120 · 2 mes.');
  assert.equal(lib[1].meta, 'coup');
});

test('découpe Au doigt : trait recalé sur l’attaque ou la grille, sans doublon, 16 au plus, glissé, enlevé', () => {
  const o = { dur: 4, onsets: [0, 1, 2.02, 3], bars: 2, beats: 4 };
  assert.equal(M.snapTap(1.02, o), 1, 'attaque à 20 ms');
  assert.equal(M.snapTap(1.5, o), 1.5, 'pas d’attaque proche : là où on a tapé');
  assert.equal(M.snapTap(0.3, { ...o, snap: 8 }), 0.25, 'croche : 16 cases sur 2 mesures');
  assert.equal(M.snapTap(3.995, o), 0, 'au bout du son : le début');
  let sl = M.tapSlice(null, 1.01, o);
  assert.deepEqual(sl, [0, 1]);
  assert.deepEqual(M.tapSlice(sl, 1.005, o), [0, 1], 'même trait');
  for (let k = 0; k < 30; k++) sl = M.tapSlice(sl, 0.1 + k * 0.12, { dur: 4 });
  assert.equal(sl.length, M.TAP_MAX);
  assert.deepEqual(M.moveSlice([0, 1, 2], 1, 2.5, 4), [0, 2, 2.5]);
  assert.deepEqual(M.moveSlice([0, 1, 2], 2, null, 4), [0, 1]);
  const c = M.clean({ mode: 'tranches', chop: { how: 'doigt', snap: 16 }, slices: [0, 0.5] });
  assert.deepEqual(c.chop, { how: 'doigt', snap: 16 });
  assert.deepEqual(M.chopTimes({ how: 'doigt' }, { dur: 2 }), [0]);
});

test('Rogner : blancs enlevés, poignées bornées, aimants Attaques et Temps', () => {
  const sr = 1000;
  const d = new Float32Array(3000); // 3 s : silence, un son de 1 s à 1 s, silence
  for (let i = 1000; i < 2000; i++) d[i] = 0.5;
  const s = M.silenceBounds(d, sr);
  assert.ok(Math.abs(s.a - 0.995) < 1e-6 && Math.abs(s.b - 2.02) < 1e-6);
  assert.deepEqual(M.silenceBounds(new Float32Array(500), sr), { a: 0, b: 0.5 });
  // bornes, et pas plus court que TRIM_MIN
  assert.deepEqual(M.trimFit({ a: -1, b: 9 }, { dur: 3 }), { a: 0, b: 3 });
  assert.deepEqual(M.trimFit({ a: 2.995, b: 3 }, { dur: 3, moved: 'a' }), { a: 2.98, b: 3 });
  // Attaques : le début se cale sur le coup proche (120 ms)
  assert.equal(M.trimFit({ a: 1.05, b: 3 }, { dur: 3, moved: 'a', mag: 'att', onsets: [0, 1, 2] }).a, 1);
  assert.equal(M.trimFit({ a: 1.5, b: 3 }, { dur: 3, moved: 'a', mag: 'att', onsets: [0, 1, 2] }).a, 1.5);
  // Temps : la durée tombe sur des temps entiers, dans le son
  assert.deepEqual(M.trimFit({ a: 0.2, b: 1.3 }, { dur: 3, mag: 'tps', beat: 0.5 }), { a: 0.2, b: 1.2 });
  assert.deepEqual(M.trimFit({ a: 2.8, b: 3 }, { dur: 3, moved: 'a', mag: 'tps', beat: 0.5 }), { a: 2.5, b: 3 });
  assert.equal(M.trimBeats(0.2, 1.2, 0.5), 2);
  assert.equal(M.trimBeats(0.2, 1.3, 0.5), 0);
});
