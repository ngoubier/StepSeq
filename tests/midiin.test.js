// Clavier MIDI (js/midiin.js) : lecture des messages bruts.
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../js/midiin.js');
const { parse, GM_DRUMS } = window.SS.midiIn;

test('notes : note on, note off, note on à force 0 = note off', () => {
  assert.deepStrictEqual(parse([0x90, 60, 100]), { type: 'on', ch: 0, note: 60, vel: 100 });
  assert.deepStrictEqual(parse([0x83, 60, 64]), { type: 'off', ch: 3, note: 60 });
  assert.deepStrictEqual(parse([0x91, 62, 0]), { type: 'off', ch: 1, note: 62 });
});
test('contrôleurs : sustain, molette', () => {
  assert.deepStrictEqual(parse([0xb0, 64, 127]), { type: 'cc', ch: 0, cc: 64, val: 127 });
  assert.deepStrictEqual(parse([0xb0, 1, 0]), { type: 'cc', ch: 0, cc: 1, val: 0 });
});
test('pitch bend de -1 à 1, 0 au milieu', () => {
  assert.strictEqual(parse([0xe0, 0, 64]).bend, 0);
  assert.strictEqual(parse([0xe0, 127, 127]).bend, 1);
  assert.strictEqual(parse([0xe0, 0, 0]).bend, -1);
});
test('le reste est ignoré (horloge, aftertouch, message trop court)', () => {
  assert.strictEqual(parse([0xf8]), null);
  assert.strictEqual(parse([0xd0, 40]), null);
  assert.strictEqual(parse([]), null);
});
test('batterie : carte General MIDI', () => {
  assert.strictEqual(GM_DRUMS[36], 'bd');
  assert.strictEqual(GM_DRUMS[38], 'sd');
  assert.strictEqual(GM_DRUMS[42], 'hh');
  assert.strictEqual(GM_DRUMS[46], 'oh');
});
