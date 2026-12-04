// Phrases d'essai des sons (js/previewphrase.js)
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../js/previewphrase.js');
const P = SS.previewPhrase;

test('le genre de phrase suit le rôle et le sous-groupe du son', () => {
  assert.strictEqual(P.kindOf('bass'), 'bass');
  assert.strictEqual(P.kindOf('keys'), 'chords');
  assert.strictEqual(P.kindOf('guitar'), 'strum');
  assert.strictEqual(P.kindOf('pads'), 'held');
  assert.strictEqual(P.kindOf('synth', 'lead'), 'melody');
  assert.strictEqual(P.kindOf('synth', 'pluck'), 'arp');
  assert.strictEqual(P.kindOf('synth', 'bass'), 'bass'); // patch de basse rangé ailleurs
  assert.strictEqual(P.kindOf('inconnu'), 'melody');
});

test('la basse joue une note à la fois, sous le Do du registre, avec des notes liées', () => {
  const ev = P.events('bass', 36);
  assert.ok(ev.every((e) => e.notes.length === 1));
  assert.ok(ev.every((e) => e.notes[0] >= 29 && e.notes[0] <= 48));
  assert.ok(ev.some((e) => e.tie));
  const n = P.notes('bass', 36, 0.15);
  const tied = n.filter((x, i) => i < n.length - 1 && x.at + x.dur >= n[i + 1].at);
  assert.strictEqual(tied.length, ev.filter((e) => e.tie).length); // seules les notes liées touchent la suivante
});

test('chaque phrase tient en deux mesures', () => {
  ['bass', 'chords', 'strum', 'held', 'melody', 'arp', 'long'].forEach((k) => {
    const ev = P.events(k, 60);
    assert.ok(ev.length > 0, k);
    assert.ok(ev.every((e) => e.step >= 0 && e.step + e.len <= 32), k);
  });
  assert.ok(P.events('held', 60).every((e) => e.notes.length === 3));
});
