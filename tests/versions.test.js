/*
 * Numéros de version des scripts (tools/versions.js) : chaque js/….js et css/….css appelé par une page porte
 * l'empreinte de son contenu, pour que le navigateur ne garde pas une ancienne copie.
 *   node --test
 * En cas d'échec : node tools/versions.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { run, stamp } = require('../tools/versions.js');

test('les pages appellent chaque script avec le numéro de version de son contenu', () => {
  const report = run(true);
  const lines = report.map(({ page, stale }) => `${page} : ${stale.join(', ')}`);
  assert.deepEqual(lines, [], 'numéros périmés, lancer « node tools/versions.js » :\n' + lines.join('\n'));
});

test('le numéro remplace l’ancien sans toucher aux adresses externes', () => {
  const { html } = stamp('<script src="js/help.js?v=old-1"></script><script src="https://exemple.org/x.js"></script>');
  assert.match(html, /^<script src="js\/help\.js\?v=[0-9a-f]{8}"><\/script>/);
  assert.ok(html.includes('src="https://exemple.org/x.js"'));
});
