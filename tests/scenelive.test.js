/* Scènes en direct (js/scenelive.js) : départs, arrêt, ordre joué → arrangement. */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../js/scenelive.js');
const L = SS.sceneLive;

/** Joue `n` pas d'une séance : scène de `bars` mesures en 4/4 (16 pas par mesure). Rend les actions. */
function run(st, n, bars, from = { abs: 0, step: 0 }, onStep) {
  const acts = [];
  let { abs, step } = from;
  for (let k = 0; k < n; k++) {
    let wrap = false;
    if (step >= bars * 16) {
      step = 0;
      wrap = true;
    }
    if (onStep) onStep(abs, st);
    const a = L.step(st, { step, abs, wrap, spb: 16, beat: 4 });
    if (a) acts.push({ abs, ...a });
    if (a && a.stop) break;
    if (a && a.scene) step = 0;
    step++;
    abs++;
  }
  return acts;
}

test('la première scène part tout de suite, la suivante à la mesure', () => {
  const st = L.launch(L.create(), 'intro');
  const acts = run(st, 64, 4, undefined, (abs, s) => abs === 21 && L.launch(s, 'couplet'));
  assert.deepEqual(acts, [{ abs: 0, scene: 'intro' }, { abs: 32, scene: 'couplet' }]);
});

test('départs au temps, toutes les 2 mesures, en fin de scène', () => {
  const at = (quant, when) => {
    const st = L.launch(L.create({ quant }), 'a');
    return run(st, 200, 4, undefined, (abs, s) => abs === when && L.launch(s, 'b'))[1].abs;
  };
  assert.equal(at('beat', 21), 24);
  assert.equal(at('2', 21), 32);
  assert.equal(at('end', 21), 64);
});

test('arrêt à la fin de la mesure', () => {
  const st = L.launch(L.create({ quant: '4' }), 'a');
  const acts = run(st, 200, 8, undefined, (abs, s) => abs === 5 && L.stop(s));
  assert.deepEqual(acts.at(-1), { abs: 16, stop: true });
});

test('ordre joué : passages regroupés, scène coupée = passage entier', () => {
  const st = L.launch(L.create(), 'intro');
  // scènes de 2 mesures (32 pas) : intro coupée pendant son 2e passage, couplet lancé à la fin du sien
  run(st, 200, 2, undefined, (abs, s) => {
    if (abs === 40) L.launch(s, 'couplet'); // part au pas 48
    if (abs === 70) L.launch(s, 'refrain'); // part au pas 80, fin du couplet : pas de passage en plus
  });
  assert.deepEqual(L.toSong(st.log), [{ scene: 'intro', repeat: 2 }, { scene: 'couplet', repeat: 1 }, { scene: 'refrain', repeat: 4 }]);
});

test('écoutes pré-calculées : prochain départ selon le réglage', () => {
  require('../js/sceneloops.js');
  const N = SS.sceneLoops.nextStart;
  const o = { t0: 10, barSec: 2, beatSec: 0.5, loopSec: 8 };
  assert.equal(N('1', { ...o, now: 10.5 }), 12);
  assert.equal(N('1', { ...o, now: 11.97 }), 14); // trop près du départ : le suivant
  assert.equal(N('beat', { ...o, now: 10.6 }), 11);
  assert.equal(N('2', { ...o, now: 12.5 }), 14);
  assert.equal(N('4', { ...o, now: 12.5 }), 18);
  assert.equal(N('end', { ...o, now: 12.5 }), 18);
});
