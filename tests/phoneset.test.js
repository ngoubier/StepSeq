/* js/phoneset.js : le nom des pages de Pas (« Temps 1 – 2 ») dans chaque mesure. */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
require('../js/phoneset.js');

const mark = (six) => (j) => ({ beat: j % (six ? 6 : 4) === 0 });
const names = (steps, page, six = false) => Array.from({ length: Math.ceil(steps / page) }, (_, k) => SS.phoneSet.beats(k * page, Math.min(page, steps - k * page), mark(six)));

test('4/4 et 5/4 : deux temps par page, le cinquième seul', () => {
  assert.deepEqual(names(16, 8), ['Temps 1 – 2', 'Temps 3 – 4']);
  assert.deepEqual(names(20, 8), ['Temps 1 – 2', 'Temps 3 – 4', 'Temps 5']);
});
test('3/4, 6/8 et 12/8 : des pages de 6 pas', () => {
  assert.deepEqual(names(12, 6), ['Temps 1 – 2', 'Temps 3']);
  assert.deepEqual(names(12, 6, true), ['Temps 1', 'Temps 2']);
  assert.deepEqual(names(24, 6, true), ['Temps 1', 'Temps 2', 'Temps 3', 'Temps 4']);
});
test('téléphone couché : la mesure entière', () => assert.deepEqual(names(16, 16), ['Temps 1 – 4']));
