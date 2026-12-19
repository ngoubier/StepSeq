/*
 * Numéro de version affiché (js/appversion.js) : empreinte des `?v=` de la page et date de mise en ligne.
 */
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../js/appversion.js');
const V = globalThis.SS.appVersion;

test('le code change dès qu’un fichier change, pas avec l’ordre', () => {
  const a = V.code(['js/a.js?v=11111111', 'css/b.css?v=22222222']);
  assert.match(a, /^[0-9a-z]{6}$/);
  assert.strictEqual(V.code(['css/b.css?v=22222222', 'js/a.js?v=11111111']), a);
  assert.notStrictEqual(V.code(['js/a.js?v=11111112', 'css/b.css?v=22222222']), a);
  assert.strictEqual(V.code(['https://exemple.org/x.js']), '');
});

test('date de document.lastModified au format français', () => {
  assert.strictEqual(V.date('12/19/2026 17:40:05'), '19/12/2026 17:40');
  assert.strictEqual(V.date(''), '');
});

test('les pages ont un code', () => {
  const fs = require('fs');
  const path = require('path');
  for (const page of ['index.html', 'telephone.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    const refs = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map((m) => m[1]);
    assert.match(V.code(refs), /^[0-9a-z]{6}$/, page);
    assert.ok(refs.some((r) => r.startsWith('js/appversion.js')), page + ' charge js/appversion.js');
  }
});
