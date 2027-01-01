/* js/mp3.js et les tailles de js/phoneexport.js : un .wav de StepSeq devient un .mp3 bien formé, de la taille annoncée. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

globalThis.window = globalThis;
require('../js/mp3.js');
require('../js/phoneexport.js');

const lame = vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../vendor/lamejs/lamejs.iife.js'), 'utf8') + ';lamejs');
/** Un .wav stéréo 16 bits comme SS.render.encodeWav. */
function wav(seconds, sr = 44100) {
  const n = Math.round(seconds * sr);
  const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0);
  b.write('WAVEfmt ', 8);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.round(12000 * Math.sin((i * 440 * 2 * Math.PI) / sr)), 44 + i * 4);
    b.writeInt16LE(Math.round(8000 * Math.sin((i * 660 * 2 * Math.PI) / sr)), 46 + i * 4);
  }
  return new Uint8Array(b);
}

test('.wav → .mp3 : trames MPEG 1 couche III, 192 kbit/s, 44,1 kHz, et la taille annoncée', () => {
  const steps = [];
  const mp3 = SS.mp3.run(lame, wav(2), SS.mp3.KBPS, (p) => steps.push(p));
  assert.equal(mp3[0], 0xff);
  assert.equal(mp3[1] & 0xfe, 0xfa);
  assert.equal(mp3[2] >> 4, 11); // 192 kbit/s
  assert.equal((mp3[2] >> 2) & 3, 0); // 44,1 kHz
  assert.ok(Math.abs(mp3.length - SS.mp3.bytes(2)) < 3000, `${mp3.length} octets`);
  assert.ok(steps[steps.length - 1] > 0.98 && steps.length > 50, 'avancement jusqu’au bout');
  assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
});

test('un autre fichier qu’un .wav stéréo 16 bits est refusé', () => {
  const mono = wav(0.1);
  mono[22] = 1;
  assert.throws(() => SS.mp3.run(lame, mono), /stéréo 16 bits/);
});

test('tailles affichées', () => {
  const { sizeOf } = SS.phoneExport;
  assert.equal(sizeOf(SS.mp3.bytes(185)), '4 Mo');
  assert.equal(sizeOf(185 * 44100 * 4), '31 Mo');
  assert.equal(sizeOf(SS.mp3.bytes(25)), '0,6 Mo');
  assert.equal(sizeOf(10), '0,1 Mo');
});
