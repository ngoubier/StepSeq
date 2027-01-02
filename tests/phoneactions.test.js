/* js/phoneactions.js : chaque bouton de la page téléphone a son action, et chaque action son bouton. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

globalThis.window = globalThis;
require('../js/phoneactions.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const names = SS.phoneActions({}).names();
const sources = read('js/phone.js') + read('js/phonesave.js') + read('js/phonesend.js') + read('js/phonetabs.js') + read('js/phoneset.js') + read('js/phoneexport.js') + read('js/phonefinishui.js') + read('js/phonetransui.js') + read('js/phonemodui.js') + read('js/phonepassage.js') + read('js/phoneofflineui.js') + read('js/phonelist.js') + read('js/phonetable.js') + read('telephone.html');

test('chaque data-act écrit dans la page téléphone a une action', () => {
  const acts = new Set([...sources.matchAll(/data-act="([a-z]+)"/g)].map((m) => m[1]));
  assert.ok(acts.size > 80, `${acts.size} boutons trouvés`);
  // rp… et reprise : écran « Reprendre un MP3 » (repriseAct, js/phone.js) ; mdopen : « Importer un MIDI » (mdOpen)
  const missing = [...acts].filter((a) => !names.includes(a) && !a.startsWith('rp') && a !== 'reprise' && a !== 'mdopen');
  assert.deepEqual(missing, []);
});

test('js/phone.js : deux fonctions ne portent pas le même nom (la seconde remplacerait la première)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'js', 'phone.js'), 'utf8');
  const noms = [...src.matchAll(/^  (?:async )?function (\w+)/gm)].map((m) => m[1]);
  assert.deepEqual(noms.filter((n, i) => noms.indexOf(n) !== i), []);
});

test('aucune action sans bouton', () => {
  const orphans = names.filter((n) => !new RegExp(`['"\`]${n}['"\`]|data-act="[^"]*\\b${n}\\b`).test(sources));
  assert.deepEqual(orphans, []);
});
