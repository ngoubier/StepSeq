/* js/phoneactions.js : chaque bouton de la page téléphone a son action, et chaque action son bouton. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

globalThis.window = globalThis;
require('../js/phoneactions.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const names = SS.phoneActions({}).names();
const sources = read('js/phone.js') + read('telephone.html');

test('chaque data-act écrit dans la page téléphone a une action', () => {
  const acts = new Set([...sources.matchAll(/data-act="([a-z]+)"/g)].map((m) => m[1]));
  assert.ok(acts.size > 80, `${acts.size} boutons trouvés`);
  // rp… et reprise : écran « Reprendre un MP3 » (repriseAct) ; md… : « Importer un MIDI » (midiAct, js/phone.js)
  const missing = [...acts].filter((a) => !names.includes(a) && !a.startsWith('rp') && !a.startsWith('md') && a !== 'reprise' && a !== 'midi');
  assert.deepEqual(missing, []);
});

test('aucune action sans bouton', () => {
  const orphans = names.filter((n) => !new RegExp(`['"\`]${n}['"\`]|data-act="[^"]*\\b${n}\\b`).test(sources));
  assert.deepEqual(orphans, []);
});
