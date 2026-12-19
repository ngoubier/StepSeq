/*
 * Version de l'application : affichage et comparaison (js/appversion.js), augmentation à chaque fusion
 * (tools/version-bump.js), chargement par les pages.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
globalThis.window = globalThis;
require('../js/version.js');
require('../js/appversion.js');
const V = globalThis.SS.appVersion;
const { kindOf, bump } = require('../tools/version-bump.js');
const ROOT = path.join(__dirname, '..');

test('js/version.js porte une version sémantique lisible', () => {
  assert.match(V.current(), /^\d+\.\d+\.\d+$/);
  assert.strictEqual(V.parse(fs.readFileSync(path.join(ROOT, 'js/version.js'), 'utf8')), V.current());
});

test('comparaison de versions', () => {
  assert.ok(V.newer('1.4.2', '1.5.0'));
  assert.ok(V.newer('1.9.0', '1.10.0'));
  assert.ok(V.newer('1.4.2', '2.0.0'));
  assert.ok(!V.newer('1.5.0', '1.5.0'));
  assert.ok(!V.newer('1.5.1', '1.5.0'));
});

test('date de document.lastModified au format français', () => {
  assert.strictEqual(V.date('12/19/2026 17:40:05'), '19/12/2026');
  assert.strictEqual(V.date(''), '');
});

test('augmentation d’après le titre de la PR', () => {
  assert.strictEqual(kindOf('Looper : son cassé au retour (#420)'), 'minor');
  assert.strictEqual(kindOf('Correctif : son du looper (#420)'), 'patch');
  assert.strictEqual(kindOf('Répare la frise'), 'patch');
  assert.strictEqual(kindOf('Fix tempo'), 'patch');
  assert.strictEqual(kindOf('Nouveau format des chansons (majeur)'), 'major');
  assert.strictEqual(bump('1.4.2', 'minor'), '1.5.0');
  assert.strictEqual(bump('1.4.2', 'patch'), '1.4.3');
  assert.strictEqual(bump('1.4.2', 'major'), '2.0.0');
});

test('les pages chargent la version avant son affichage', () => {
  for (const page of ['index.html', 'telephone.html']) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    const a = html.indexOf('src="js/version.js');
    const b = html.indexOf('src="js/appversion.js');
    assert.ok(a > 0 && b > a, page);
  }
});
