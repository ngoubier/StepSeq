/*
 * Console Live au contrôleur MIDI (js/livemidi.js) : étiquettes du Launch Control XL, colonnes, rattrapage des potards,
 * Apprendre, gestes envoyés à la console.
 *   node --test tests/livemidi.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = String(v)) };
['library.js', 'dirt.js', 'dirt-tuning.js', 'sounds.js', 'juno.js', 'arp.js', 'beatauto.js', 'project.js', 'liveconsole.js', 'livemidi.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const LC = SS.liveConsole;
const LM = SS.liveMidi;

test('Launch Control XL : étiquettes des potards et des faders', () => {
  assert.equal(LM.lcxlLabel(13), 'A1');
  assert.equal(LM.lcxlLabel(20), 'A8');
  assert.equal(LM.lcxlLabel(29), 'B1');
  assert.equal(LM.lcxlLabel(56), 'C8');
  assert.equal(LM.lcxlLabel(77), 'F1');
  assert.equal(LM.lcxlLabel(84), 'F8');
  assert.equal(LM.lcxlLabel(21), null);
  assert.ok(LM.isLcxlName('Launch Control XL'));
  assert.ok(LM.isLcxlName('LCXL Launch Control XL MIDI 1'));
  assert.ok(!LM.isLcxlName('Arturia MiniFreak'));
});

test('colonne : filtre en haut, résonance au milieu, écho en bas, volume au fader', () => {
  assert.deepEqual(LM.columnTargets(['cut', 'res', 'env', 'dec', 'dj', 'mov', 'echo', 'hall', 'vol']), { A: 'cut', B: 'res', C: 'echo', F: 'vol' });
  assert.deepEqual(LM.columnTargets(['dj', 'mov', 'echo', 'hall', 'vol']), { A: 'dj', B: 'mov', C: 'echo', F: 'vol' });
  assert.deepEqual(LM.columnTargets(['dj', 'echo', 'hall', 'vol']), { A: 'dj', B: null, C: 'echo', F: 'vol' });
});

test('rattrapage : le potard prend la main en croisant la valeur', () => {
  assert.ok(!LM.crossed(0.1, 0.2, 0.5));
  assert.ok(LM.crossed(0.4, 0.6, 0.5));
  assert.ok(LM.crossed(0.6, 0.4, 0.5));
  assert.ok(LM.crossed(null, 0.51, 0.5));
  assert.ok(!LM.crossed(null, 0.9, 0.5));
});

function setup() {
  const p = SS.newProject();
  const b = SS.newTrack({ type: 'instrument', category: 'mono', family: 'bass', instrument: 'syn_pwmbass', name: 'Basse' }, p);
  const d = SS.newTrack({ type: 'drum', name: 'Batterie' }, p);
  p.tracks.push(b, d);
  SS.commitScene(p);
  p.song = [{ scene: p.current, repeat: 1 }];
  LC.init({ project: () => p, changed() {} });
  LC.setOpen(true);
  const vals = {};
  const ks = (t) => (SS.beatAuto.hasFilter(t) ? ['cut', 'res', 'env', 'dec', 'dj', 'echo', 'hall', 'vol'] : ['dj', 'echo', 'hall', 'vol']);
  SS.midiIn = { inputs: () => ['Launch Control XL'], granted: () => true };
  LM.init({ tracks: () => p.tracks, knobsFor: ks, current: (tid, k) => vals[`${tid}|${k}`] ?? 0.5, changed() {} });
  LM.clear();
  return { p, b, d, vals };
}
const cc = (n, val, ch = 8) => LM.onMessage({ type: 'cc', ch, cc: n, val, src: 'Launch Control XL' });

test('une colonne par piste, puis changer la colonne d’une piste', () => {
  const { b, d } = setup();
  LM.columnsInOrder();
  const l = LM.links().map((x) => `${x.label}=${x.tid === b.id ? 'B' : 'D'}.${x.k}`);
  assert.deepEqual(l, ['A1=B.cut', 'A2=D.dj', 'B1=B.res', 'C1=B.echo', 'C2=D.echo', 'F1=B.vol', 'F2=D.vol']);
  LM.setColumn(b.id, 2); // la colonne 2 quitte la batterie
  assert.equal(LM.column(b.id), 2);
  assert.equal(LM.column(d.id), 0);
  assert.equal(LM.labelOf(b.id, 'cut'), 'A2');
  assert.equal(LM.labelOf(d.id, 'dj'), '');
});

test('potard : rattrapage, puis gestes tenus et lâchés', async () => {
  const { b } = setup();
  LM.columnsInOrder();
  // le cutoff est à 0.5 : un potard à 0.1 qui monte à 0.3 n'agit pas, le trait bleu le suit
  assert.equal(cc(13, 13), true);
  cc(13, 38);
  assert.equal(LC.liveValue(b.id, 'cut'), null);
  assert.ok(Math.abs(LM.ghost(b.id, 'cut') - 38 / 127) < 1e-9);
  // il croise 0.5 : il prend la main
  cc(13, 80);
  const X = SS.beatAuto.P.cut;
  assert.ok(Math.abs(LC.liveValue(b.id, 'cut') - (X.min + (80 / 127) * (X.max - X.min))) < 1e-9);
  assert.equal(LM.ghost(b.id, 'cut'), null);
  assert.ok(LM.turning(b.id, 'cut'));
  await new Promise((r) => setTimeout(r, 600));
  assert.ok(!LM.turning(b.id, 'cut')); // lâché après une demi-seconde
  // un CC sans lien passe au clavier
  assert.equal(cc(100, 10), false);
  LC.stopped();
});

test('Apprendre : un bouton choisi, un potard tourné, le lien est fait', () => {
  const { b } = setup();
  LM.setLearning(true);
  LM.setWait(b.id, 'dec');
  assert.equal(cc(40, 64, 0), true); // CC hors des colonnes
  assert.equal(LM.wait(), null);
  assert.equal(LM.labelOf(b.id, 'dec'), 'CC 40');
  LM.setWait(b.id, 'dec');
  cc(30, 64); // potard B2 : il remplace le lien
  assert.equal(LM.labelOf(b.id, 'dec'), 'B2');
  assert.equal(LM.links().length, 1);
  LM.setLearning(false);
  assert.ok(JSON.parse(mem['stepseq.liveMidi'])['Launch Control XL'].links['*:30']);
});
