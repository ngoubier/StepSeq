/*
 * Copie locale de la chanson en cours (js/store.js, SS.localSong) : sa date, et le choix entre elle et « Mes chansons ».
 * Le trajet complet (téléphone, stockage plein, deux onglets) est dans tests/e2e/save-newest.js.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

globalThis.window = globalThis;
const data = new Map();
let full = false;
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => {
      if (full) throw new Error('QuotaExceededError');
      data.set(k, v);
    },
  },
});
(0, eval)(fs.readFileSync(path.join(__dirname, '..', 'js', 'store.js'), 'utf8'));
const L = SS.localSong;
const song = (title) => JSON.stringify({ id: 'a', title });

test('la copie locale se relit avec sa date', () => {
  const t = Date.now();
  assert.equal(L.write('a', song('Un')), true);
  const r = L.read();
  assert.equal(r.id, 'a');
  assert.equal(r.json, song('Un'));
  assert.ok(r.at >= t);
});

test('stockage plein : l’ancienne copie garde sa date, et on le sait', () => {
  L.write('a', song('Un'));
  const before = L.read();
  full = true;
  assert.equal(L.write('a', song('Deux, plus long')), false);
  full = false;
  assert.equal(L.failed(), true);
  assert.deepEqual(L.read(), before);
});

test('copie écrite par une ancienne version de l’appli : date inconnue', () => {
  L.write('a', song('Un'));
  data.set('stepseq.autosave', song('Écrite sans date'));
  assert.equal(L.read().at, 0);
  data.set('stepseq.autosave', 'abîmé');
  assert.equal(L.read(), null);
  data.delete('stepseq.autosave');
  assert.equal(L.read(), null);
});

test('« Mes chansons » ne l’emporte que si elle est plus récente et différente', () => {
  const local = { json: 'A', at: 1000, base: 500 };
  assert.equal(L.libraryWins(local, { data: 'B', saved: 2000 }), true, 'écrite après la copie (téléphone, autre onglet)');
  assert.equal(L.libraryWins(local, { data: 'A', saved: 2000 }), false, 'même contenu');
  assert.equal(L.libraryWins(local, { data: 'B', saved: 900 }), false, 'plus ancienne');
  assert.equal(L.libraryWins(local, { data: 'B', saved: 500 }), false, 'page fermée avant l’enregistrement');
  assert.equal(L.libraryWins({ json: 'A', at: 0, base: 0 }, { data: 'B', saved: 2000 }), false, 'date inconnue : la copie');
  assert.equal(L.libraryWins(local, null), false, 'chanson absente');
});
