/*
 * La carte du code (docs/ARCHITECTURE.md) reste à jour : chaque js/*.js y a sa ligne, chaque fichier cité existe, et
 * chaque script commence par son en-tête (commentaire qui dit son rôle).
 *   node --test
 * En cas d'échec : ajouter (ou retirer) la ligne du fichier dans la carte des modules de docs/ARCHITECTURE.md.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DOC = fs.readFileSync(path.join(ROOT, 'docs/ARCHITECTURE.md'), 'utf8');
const FILES = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).sort();
// Lignes de la carte des modules : « | `js/x.js` | … »
const MAPPED = new Set([...DOC.matchAll(/^\| `js\/([\w.-]+\.js)` \|/gm)].map((m) => m[1]));

test('chaque script de js/ a sa ligne dans la carte des modules', () => {
  const missing = FILES.filter((f) => !MAPPED.has(f));
  assert.deepEqual(missing, [], 'ajouter ces fichiers à docs/ARCHITECTURE.md (§ 4) :\n' + missing.join('\n'));
});

test('chaque fichier cité par docs/ARCHITECTURE.md existe', () => {
  const cited = new Set([...DOC.matchAll(/`((?:js|tests|tools|css)\/[\w./-]+\.(?:js|css|py))`/g)].map((m) => m[1]));
  const gone = [...cited].filter((f) => !fs.existsSync(path.join(ROOT, f)));
  assert.deepEqual(gone, [], 'fichiers cités mais introuvables :\n' + gone.join('\n'));
});

test('une seule ligne par script dans la carte', () => {
  const rows = [...DOC.matchAll(/^\| `js\/([\w.-]+\.js)` \|/gm)].map((m) => m[1]);
  const twice = rows.filter((f, i) => rows.indexOf(f) !== i);
  assert.deepEqual(twice, []);
});

test('chaque script commence par un en-tête qui dit son rôle', () => {
  const bare = FILES.filter((f) => !/^\s*(\/\*|\/\/)/.test(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')));
  assert.deepEqual(bare, [], 'scripts sans commentaire d’en-tête :\n' + bare.join('\n'));
});
