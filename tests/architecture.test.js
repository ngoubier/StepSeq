/*
 * Les cartes du dépôt restent à jour : docs/ARCHITECTURE.md (chaque js/*.js y a sa ligne, chaque fichier cité existe,
 * chaque script commence par son en-tête), tests/AGENTS.md (chaque test e2e dans « Quel test pour quelle zone ») et
 * tools/AGENTS.md (chaque script décrit) ; plus le sommaire des gros fichiers (tools/sommaire.js).
 *   node --test tests/architecture.test.js
 * En cas d'échec : ajouter (ou retirer) la ligne du fichier dans la carte que le message nomme.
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

test('chaque test e2e a sa ligne dans la carte de tests/AGENTS.md', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'tests/AGENTS.md'), 'utf8');
  const table = doc.slice(doc.indexOf('### Quel test pour quelle zone'));
  const missing = fs.readdirSync(path.join(ROOT, 'tests/e2e')).filter((f) => f.endsWith('.js') && f !== 'fake-google.js')
    .filter((f) => !table.includes('`' + f + '`'));
  assert.deepEqual(missing, [], 'ajouter ces tests à la carte de tests/AGENTS.md :\n' + missing.join('\n'));
  const gone = [...table.matchAll(/`([\w.-]+\.js)`/g)].map((m) => m[1]).filter((f) => !fs.existsSync(path.join(ROOT, 'tests/e2e', f)));
  assert.deepEqual(gone, [], 'tests cités mais introuvables :\n' + gone.join('\n'));
});

test('chaque script de tools/ est décrit dans tools/AGENTS.md', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'tools/AGENTS.md'), 'utf8');
  const missing = fs.readdirSync(path.join(ROOT, 'tools')).filter((f) => /\.(js|py)$/.test(f))
    .filter((f) => !doc.includes('| `' + f + '` |'));
  assert.deepEqual(missing, [], 'décrire ces scripts dans tools/AGENTS.md :\n' + missing.join('\n'));
});

test('sommaire d’un fichier : repères de section, sous-sections et bannières', () => {
  const { sections } = require('../tools/sommaire.js');
  const text = [
    '  /* ---------- Écoute ---------- */',
    '  /* --- Basse : mode de jeu --- */',
    '    // ---- qui joue où',
    '  /* ------------------------------------------------------------------ */',
    '  /* Rendu                                                              */',
    '  /* ------------------------------------------------------------------ */',
    '  const x = 1; // --- pas un repère : code avant',
  ].join('\n');
  assert.deepEqual(sections(text), [
    { line: 1, depth: 0, title: 'Écoute' },
    { line: 2, depth: 1, title: 'Basse : mode de jeu' },
    { line: 3, depth: 1, title: 'qui joue où' },
    { line: 5, depth: 0, title: 'Rendu' },
  ]);
  const band = sections(fs.readFileSync(path.join(ROOT, 'js/band.js'), 'utf8'));
  assert.ok(band.length > 50 && band.some((s) => s.title.startsWith('Étape Mix')), 'js/band.js a ses sections');
});

test('chaque fiche de docs/decisions/ est dans son index', () => {
  const dir = path.join(ROOT, 'docs/decisions');
  const index = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
  const files = fs.readdirSync(dir).filter((f) => /^\d{4}-.+\.md$/.test(f));
  assert.ok(files.length >= 10);
  const missing = files.filter((f) => !index.includes(`(${f})`));
  assert.deepEqual(missing, [], 'ajouter ces fiches à docs/decisions/README.md :\n' + missing.join('\n'));
  const gone = [...index.matchAll(/\((\d{4}-[^)]+\.md)\)/g)].map((m) => m[1]).filter((f) => !files.includes(f));
  assert.deepEqual(gone, []);
  files.forEach((f) => {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    ['**Statut**', '**Date**', '## Contexte', '## Décision', '## Conséquences', '## Sources'].forEach((h) => assert.ok(t.includes(h), `${f} : « ${h} » manque`));
  });
});
