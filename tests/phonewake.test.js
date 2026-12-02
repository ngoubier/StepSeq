/*
 * Écran allumé pendant l'écoute sur téléphone (js/phonewake.js), avec un faux Wake Lock.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
const listeners = {};
const doc = { visibilityState: 'visible', addEventListener: (t, f) => (listeners[t] = f) };
let asked = 0;
let released = 0;
function fakeLock() {
  const ev = {};
  return { addEventListener: (t, f) => (ev[t] = f), release: async () => { released++; ev.release && ev.release(); }, lose: () => ev.release && ev.release() };
}
let last = null;
Object.defineProperty(globalThis, 'navigator', { value: { wakeLock: { request: async () => (asked++, (last = fakeLock())) } }, configurable: true });
globalThis.document = doc;
require('../js/phonewake.js');
const W = globalThis.SS.phoneWake;
const tick = () => new Promise((r) => setTimeout(r, 0));

test("l'écran reste allumé pendant l'écoute, puis se relâche à l'arrêt", async () => {
  await W.hold(true);
  assert.equal(W.held(), true);
  W.hold(false);
  assert.equal(W.held(), false);
  assert.equal(released, 1);
});

test("redemandé au retour sur la page si l'écoute continue, pas après l'arrêt", async () => {
  await W.hold(true);
  last.lose(); // page passée en arrière-plan : le téléphone rend la main
  assert.equal(W.held(), false);
  await listeners.visibilitychange();
  assert.equal(W.held(), true);
  W.hold(false);
  last.lose();
  const n = asked;
  await listeners.visibilitychange();
  await tick();
  assert.equal(asked, n);
  assert.equal(W.held(), false);
});

test("une demande refusée pendant que la page se cachait est refaite au retour sur la page", async () => {
  const req = navigator.wakeLock.request;
  let fail;
  navigator.wakeLock.request = () => new Promise((_, rej) => (fail = rej));
  const p = W.hold(true);
  navigator.wakeLock.request = req;
  listeners.visibilitychange(); // retour sur la page pendant la demande
  fail(new Error('page cachée'));
  await p;
  assert.equal(W.held(), true);
  W.hold(false);
});
