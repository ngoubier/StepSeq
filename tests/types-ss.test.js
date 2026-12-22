/* types/ss.d.ts (généré par tools/types-ss.js) dit bien ce qu'exposent les dix modules les plus utilisés de SS. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { MODULES } = require('../tools/types-ss.js');

const ROOT = path.join(__dirname, '..');
const dts = fs.readFileSync(path.join(ROOT, 'types/ss.d.ts'), 'utf8');
const REDO = 'relancer : npx -p typescript@6.0.2 node tools/types-ss.js';

const declared = (iface) => {
  const body = dts.split(`interface ${iface} {\n`)[1].split('\n}\n')[0];
  return [...body.matchAll(/^ {2}([\w$]+)[(:]/gm)].map((m) => m[1]).sort();
};

/** Noms de l'objet rendu à la fin du module « SS.x = (() => { … return { … }; })() », lus dans le code. */
function exported(name, file) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  let from = src.slice(src.indexOf(`SS.${name} = `));
  // « SS.x = fabrique(); » (js/audio.js) : le module est la fonction, écrite plus haut
  const make = /^SS\.\w+ = (\w+)\(\);/.exec(from);
  if (make) from = src.slice(src.indexOf(`function ${make[1]}(`));
  // « SS.x = { … } », ou l'objet rendu par le module
  const start = from.startsWith(`SS.${name} = {`) ? from.indexOf('{') + 1 : from.indexOf('\n  return {') + '\n  return {'.length;
  let depth = 1;
  let i = start;
  let flat = ''; // le texte de premier niveau de l'objet, sans commentaires, textes ni sous-objets
  while (depth > 0) {
    const two = from.slice(i, i + 2);
    const c = from[i];
    if (two === '//') i = from.indexOf('\n', i);
    else if (two === '/*') i = from.indexOf('*/', i) + 2;
    else if (c === "'" || c === '`') i = from.indexOf(c, i + 1) + 1;
    else {
      if ('{(['.includes(c)) depth++;
      if ('})]'.includes(c)) depth--;
      if (depth === 1 && !'})]'.includes(c)) flat += c;
      i++;
    }
  }
  return flat.split(',').map((x) => (/^\s*(?:async\s+|get\s+)?([\w$]+)/.exec(x) || [])[1]).filter(Boolean).sort();
}

for (const [name, file, iface] of MODULES)
  test(`SS.${name} : les noms décrits sont ceux du code`, () => {
    const a = exported(name, file);
    assert.ok(a.length > 5, `${a.length} noms lus dans ${file}`);
    assert.deepEqual(declared(iface), a, REDO);
  });
