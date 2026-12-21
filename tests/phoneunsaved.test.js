// Chansons du téléphone que le stockage a refusées (js/phoneunsaved.js) : gardées, reprises, abandonnées.
const test = require('node:test');
const assert = require('node:assert');

const mem = new Map();
globalThis.window = globalThis;
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.SS = { store: { isFull: (e) => !!e && e.name === 'QuotaExceededError' } };
require('../js/phoneunsaved.js');
const U = globalThis.SS.phoneUnsaved;

test('garder, retrouver, remplacer, retirer', () => {
  U.keep({ id: 'a', title: 'Un', recipe: { bpm: 100 } });
  U.keep({ id: 'b', title: 'Deux', recipe: { bpm: 90 } });
  U.keep({ id: 'a', title: 'Un', recipe: { bpm: 120 } });
  assert.deepStrictEqual(U.list().map((x) => x.id).sort(), ['a', 'b']);
  assert.strictEqual(U.get('a').recipe.bpm, 120);
  assert.strictEqual(U.drop('a').title, 'Un');
  assert.strictEqual(U.get('a') || null, null);
  assert.strictEqual(U.list().length, 1);
  U.drop('b');
});

test('une liste illisible ne bloque rien, et la raison est dite', () => {
  // page rechargée : le fichier est relu, avec ce que la copie locale contient
  const reload = (v) => {
    mem.set('stepseq.phone.unsaved', v);
    delete require.cache[require.resolve('../js/phoneunsaved.js')];
    require('../js/phoneunsaved.js');
    return globalThis.SS.phoneUnsaved.list();
  };
  assert.strictEqual(reload('{abîmé').length, 0);
  assert.strictEqual(reload('[null, {"id":"x"}, {"id":"y","recipe":{}}]').length, 1);
  assert.match(U.why({ name: 'QuotaExceededError' }), /plein/);
  assert.doesNotMatch(U.why(new Error('autre')), /plein/);
});
