/*
 * Décompte et clic de l'écran Jouer du téléphone (js/phoneclick.js), avec un faux contexte audio.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../js/phoneclick.js');
const C = globalThis.SS.phoneClick;

test('une mesure de tics selon la mesure de la chanson', () => {
  assert.deepEqual(C.pattern('4/4'), { ticks: 4, every: 4, levels: [2, 1, 1, 1], beats: 4 });
  assert.deepEqual(C.pattern('3/4').levels, [2, 1, 1]);
  assert.deepEqual(C.pattern('6/8'), { ticks: 6, every: 2, levels: [2, 0, 0, 1, 0, 0], beats: 2 });
  assert.deepEqual(C.pattern('5/4'), { ticks: 5, every: 4, levels: [2, 1, 1, 1, 1], beats: 5 });
  assert.equal(C.countLabel('5/4', 4), '5');
  assert.equal(C.pattern('12/8').ticks, 12);
  assert.equal(C.pattern('12/8').beats, 4);
  assert.deepEqual(C.pattern('?'), C.pattern('4/4'));
});

test('le chiffre affiché est celui du temps', () => {
  assert.equal([0, 1, 2, 3].map((k) => C.countLabel('4/4', k)).join(''), '1234');
  assert.equal([0, 1, 2, 3, 4, 5].map((k) => C.countLabel('6/8', k)).join(''), '111222');
  assert.equal(C.countLabel('12/8', 11), '4');
});

test('les tics tombent sur les temps, le décompte avant le pas 0, sans doublon', async () => {
  const made = [];
  const node = () => ({ connect: (x) => x || node(), disconnect() {}, frequency: { value: 0 }, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } });
  const ctx = {
    currentTime: 0,
    destination: {},
    createGain: node,
    createOscillator() {
      const o = node();
      o.start = (t) => made.push({ t, f: o.frequency.value });
      o.stop = () => {};
      return o;
    },
  };
  const m = C.create(ctx);
  const step = 0.125; // 120 à la noire : une double-croche = 0,125 s ; une mesure de 4/4 = 2 s
  const heard = [];
  m.run(() => ({ when: 2, step }), (k) => (heard.push(k), true), () => '4/4');
  for (let t = 0; t <= 3; t += 0.025) {
    ctx.currentTime = t;
    await new Promise((r) => setTimeout(r, 26));
  }
  m.stop();
  const ks = [...new Set(heard)];
  assert.deepEqual(ks.slice(0, 6), [-4, -3, -2, -1, 0, 1]); // décompte « 1 2 3 4 », puis le 1 de la scène
  assert.equal(heard.length, ks.length); // chaque tic une seule fois
  assert.deepEqual(made.slice(0, 5).map((x) => x.t), [0, 0.5, 1, 1.5, 2]);
  assert.equal(made[0].f, made[4].f); // le premier temps sonne pareil au décompte et dans la scène
  assert.ok(made[0].f > made[1].f); // premier temps plus aigu
});
