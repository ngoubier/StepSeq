/* js/audiosession.js : la page dit « joue », « joue et enregistre » pendant le micro, puis « joue » de nouveau. */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
require('../js/audiosession.js');

const track = () => ({ stopped: false, on: {}, stop() { this.stopped = true; }, addEventListener(k, fn) { this.on[k] = fn; } });
/** Un faux téléphone : sa session audio, et un micro qui donne ces pistes (ou une erreur). */
function phone(tracks) {
  const nav = { audioSession: { type: 'auto' }, mediaDevices: { getUserMedia: async () => {
    nav.during = nav.audioSession.type;
    if (!tracks) throw new Error('refusé');
    const l = tracks.shift();
    return { getTracks: () => l };
  } } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: nav });
  SS.audioSession.start(nav);
  return nav;
}

test('au chargement : la page joue de la musique', () => {
  assert.equal(phone([]).audioSession.type, 'playback');
});

test('micro : « joue et enregistre » avant de l’ouvrir, jusqu’à la fin du dernier', async () => {
  const [a, b, c] = [track(), track(), track()];
  const nav = phone([[a, b], [c]]);
  const s1 = await SS.audioSession.mic({ audio: true });
  assert.equal(nav.during, 'play-and-record');
  await SS.audioSession.mic({ audio: true });
  s1.getTracks().forEach((t) => t.stop());
  s1.getTracks().forEach((t) => t.stop()); // arrêté deux fois : compté une fois
  assert.ok(a.stopped && b.stopped);
  assert.equal(nav.audioSession.type, 'play-and-record');
  c.on.ended(); // micro débranché
  assert.equal(nav.audioSession.type, 'playback');
});

test('micro refusé : l’erreur remonte, la page joue de nouveau', async () => {
  const nav = phone(null);
  await assert.rejects(SS.audioSession.mic({ audio: true }), /refusé/);
  assert.equal(nav.audioSession.type, 'playback');
});

test('navigateur sans Audio Session, ou qui refuse le type : rien ne casse', async () => {
  const nav = phone([[track()]]);
  SS.audioSession.start({});
  assert.equal((await SS.audioSession.mic({ audio: true })).getTracks().length, 1);
  Object.defineProperty(nav.audioSession, 'type', { set() { throw new TypeError('non'); } });
  assert.doesNotThrow(() => SS.audioSession.start(nav));
});
