const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../js/project.js');

test('micro-décalage : borné à un demi-pas, arrondi au centième, absent si nul', () => {
  assert.strictEqual(SS.cleanShift({ shift: 0.8 }).shift, 0.5);
  assert.strictEqual(SS.cleanShift({ shift: -0.9 }).shift, -0.5);
  assert.strictEqual(SS.cleanShift({ shift: 0.123 }).shift, 0.12);
  assert.ok(!('shift' in SS.cleanShift({ shift: 0 })));
  assert.ok(!('shift' in SS.cleanShift({ shift: 'x' })));
  assert.ok(!('shift' in SS.cleanShift({})));
});

test('plus de mesures : le micro-décalage d’un pas est recopié avec lui', () => {
  const p = { bars: 2, timeSig: [4, 4], tracks: [{ type: 'drum', steps: [0.8, 0, 0, 0, 0.5, ...new Array(27).fill(0)], shf: { 0: 0.12, 4: -0.2, 20: 0.3 } }] };
  SS.repeatBars(p, 1);
  assert.deepStrictEqual(p.tracks[0].shf, { 0: 0.12, 4: -0.2, 16: 0.12, 20: -0.2 });
});
