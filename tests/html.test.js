/*
 * Pages : ids uniques dans index.html, et chaque page charge les fichiers dont ses scripts se servent.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('index.html : pas deux éléments avec le même id', () => {
  const html = read('index.html');
  const seen = new Map();
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) seen.set(m[1], (seen.get(m[1]) || 0) + 1);
  const dup = [...seen].filter(([, n]) => n > 1).map(([id]) => id);
  assert.deepEqual(dup, [], 'ids en double : ' + dup.join(', '));
});

/*
 * Modules nommés par un script de la page (SS.xxx) et absents exprès. Avant d'en ajouter un, vérifier que le script s'en
 * passe vraiment : un module oublié ne donne pas d'erreur, il fait disparaître une fonction ou un morceau de la chanson.
 */
// interface de l'ordinateur : jamais appelée depuis ces pages
const ORDINATEUR = ['ui', 'band', 'song', 'savePanel', 'freeze', 'liveConsole', 'liveMic'];
// étapes de l'Assistant que les chansons du téléphone et de la Jam n'utilisent pas (bandsong.js s'en passe)
const ASSISTANT = ['develop', 'orchestra', 'orchJeux', 'transitions', 'lyrics'];
// ouvert à part : js/render.js crée la page render.html et lit son SS.renderHost
const RENDU = ['renderHost'];
const ABSENTS = {
  'index.html': [...RENDU, 'phoneTilt', 'phoneReprise', 'phoneSd', 'songSend', 'phonePc', 'phoneFinish', 'phoneMod', 'phoneTrans'], // propres au téléphone (songSend : chanson reçue, jam.html seulement)
  'telephone.html': [...ORDINATEUR, ...ASSISTANT.filter((x) => x !== 'lyrics' && x !== 'transitions'), ...RENDU, 'micPitch', 'jam', 'RIMES'], // jam : les envois vers la jam se calculent sur jam.html ; RIMES : chargé à l'ouverture de l'écran Paroles (#phRimes)
  // sons et kits ne s'exportent pas depuis la Jam
  'jam.html': [...ORDINATEUR.filter((x) => x !== 'song'), ...ASSISTANT, 'songSounds', 'render', 'scoreRead', 'phoneSd', 'phoneFinish', 'phoneMod', 'phoneTrans', 'midi', 'midiFile'],
  // le rendu joue une chanson déjà composée : ni composition, ni enregistrement
  'render.html': [
    'audioSession', 'freeze', 'liveConsole', 'phoneTilt', 'render', 'samplerKit', 'songSounds', 'wizDraft', 'looper', 'findEmotion', ...ASSISTANT.filter((x) => x !== 'transitions'),
    'Band', 'BandSongs', 'padMotifs', 'sceneStars', 'guitarist', 'DRUM_FILLS', 'DRUM_FILLS_METER', 'drumPattern', 'resolveMelodyProfile',
    'MELODY_CONTOURS', 'MELODY_TARGETS', 'MELODY_ENDINGS', 'MELODY_REPEATS', 'MELODY_ORNAMENTS', 'MELODY_PROFILES',
  ],
};

const code = (f) => read('js/' + f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1'); // sans les commentaires
const sources = new Map(fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => [f, code(f)]));
/** Nom exposé (SS.xxx = …) → fichiers qui l'exposent. */
const providers = new Map();
for (const [f, src] of sources) for (const m of src.matchAll(/\bSS\.(\w+)\s*=(?![=>])/g)) providers.set(m[1], (providers.get(m[1]) || new Set()).add(f));
/** Modules dont les scripts `list` se servent et qu'aucun d'eux n'expose : Map nom → scripts qui le nomment. */
function missing(list) {
  const out = new Map();
  for (const f of list)
    for (const m of sources.get(f).matchAll(/\bSS\.(\w+)/g)) {
      const from = providers.get(m[1]);
      if (from && !list.some((x) => from.has(x))) out.set(m[1], (out.get(m[1]) || new Set()).add(f));
    }
  return out;
}
const scriptsOf = (page) => [...read(page).matchAll(/<script src="js\/([^"?]+)/g)].map((m) => m[1]);

for (const [page, allowed] of Object.entries(ABSENTS)) {
  test(`${page} : les fichiers dont ses scripts se servent sont chargés`, () => {
    const list = scriptsOf(page);
    assert.ok(list.length > 10, 'liste des scripts illisible');
    assert.equal(new Set(list).size, list.length, 'script chargé deux fois');
    const miss = missing(list);
    const bad = [...miss].filter(([n]) => !allowed.includes(n)).map(([n, by]) => `SS.${n} (js/${[...providers.get(n)].join(', js/')}), utilisé par ${[...by].join(', ')}`);
    assert.deepEqual(bad, [], `à charger dans ${page}, ou à noter dans ABSENTS si c'est voulu`);
    assert.deepEqual(allowed.filter((n) => !miss.has(n)), [], 'ABSENTS : noms à retirer (chargés, ou plus utilisés)');
  });
}

test('un script retiré d’une page se voit', () => {
  const sans = (page, f) => missing(scriptsOf(page).filter((x) => x !== f)).size > missing(scriptsOf(page)).size;
  assert.ok(sans('render.html', 'beatauto.js'));
  assert.ok(sans('telephone.html', 'horns.js'));
  assert.ok(sans('telephone.html', 'wizdraft.js')); // sans lui, normalizeProject perd le travail de l'Assistant
  assert.ok(sans('jam.html', 'horns.js'));
});
