/*
 * Tests du catalogue rangé par rôle (js/catalog.js) — sans navigateur.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../js/library.js');
require('../js/vsco.js');
require('../js/libre.js');
require('../js/dirt.js');
require('../js/sounds.js');
require('../js/juno.js');
require('../js/catalog.js');
const SS = globalThis.SS;
const C = SS.catalog;

test('chaque patch du Juno-106 a un rôle', () => {
  assert.equal(SS.JUNO_PATCHES.length, 128);
  SS.JUNO_PATCHES.forEach((p) => assert.ok(C.JUNO_ROLE[p.id] && C.ROLE[C.JUNO_ROLE[p.id]], p.id));
  assert.equal(Object.keys(C.JUNO_ROLE).length, 128, 'aucun patch rangé deux fois ni inconnu');
});

test('chaque famille du catalogue est rangée dans un rôle, chaque instrument y apparaît une fois', () => {
  SS.FAMILIES.forEach((f) => assert.ok(C.ROLES.some((r) => r.families.includes(f.id)), f.id));
  const all = C.ROLES.flatMap((r) => C.soundsOf(r.id));
  const n = SS.FAMILIES.reduce((a, f) => a + f.instruments.length, 0) + SS.JUNO_PATCHES.length;
  assert.equal(all.length, n);
  assert.equal(new Set(all.map((e) => e.v)).size, n);
});

test('valeur ↔ réglages de piste, rôle retrouvé', () => {
  assert.deepEqual(C.valueOf({ type: 'synth', patch: 'A36' }), { v: 'j:A36', role: 'strings' });
  assert.deepEqual(C.stateOf('j:A48'), { type: 'synth', analog: 'juno106', patch: 'A48' });
  const bass = SS.findFamily('bass').instruments[0];
  assert.deepEqual(C.valueOf({ type: 'instrument', family: 'bass', instrument: bass.id }), { v: `i:bass:${bass.id}`, role: 'bass' });
  assert.deepEqual(C.stateOf(`i:bass:${bass.id}`), { type: 'instrument', family: 'bass', instrument: bass.id });
  assert.equal(C.valueOf({ type: 'drum' }).role, 'drums');
});

test('mode General MIDI : les 128 programmes, rangés par rôle, sans Juno', () => {
  const all = C.ROLES.flatMap((r) => C.soundsOf(r.id, { gm: true }));
  assert.equal(all.length, 128);
  assert.ok(all.every((e) => /^p\d+$/.test(e.v) && e.src === 'gm'));
  assert.deepEqual(C.soundsOf('bass', { gm: true }).map((e) => e.v), ['p32', 'p33', 'p34', 'p35', 'p36', 'p37', 'p38', 'p39']);
});

test('noms nettoyés, recherche dans tous les rôles', () => {
  assert.deepEqual(C.cleanName('Moog Bass (synthé, ladder + glide)'), { name: 'Moog Bass', detail: 'ladder + glide' });
  assert.deepEqual(C.cleanName('Sax (VCSL)'), { name: 'Sax', detail: '' });
  const g = C.search('strings');
  assert.ok(g.find((x) => x.role.id === 'strings').entries.some((e) => e.v === 'j:A36'));
  assert.ok(C.search('steinway').some((x) => x.role.id === 'keys'), 'le piano Steinway est dans Piano & claviers');
});

test('fichiers VCSL à virgule servis depuis samples/vcsl/ (Chrome refuse la version GitHub)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const base = 'https://raw.githubusercontent.com/sgossner/VCSL/master/';
  const file = 'Chordophones/Zithers/Grand%20Piano%2C%20Steinway%20B/Sus/JHPiano_Sus_Close_A%230_vl4_rr1.wav';
  const url = SS.vcslLocal(base, file);
  assert.equal(url, 'samples/vcsl/Chordophones/Zithers/Grand_Piano_Steinway_B/Sus/JHPiano_Sus_Close_A_0_vl4_rr1.mp3');
  assert.ok(fs.existsSync(path.join(__dirname, '..', url)), 'la copie locale existe');
  assert.equal(SS.vcslLocal(base, 'Idiophones/Struck%20Idiophones/Glockenspiel/x.wav'), null, 'sans virgule : GitHub');
});

test('banques de sons : toutes les adresses GitHub sont figées à un commit', () => {
  const raw = /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/([^/]+)\//;
  for (const [k, url] of Object.entries(SS.SOURCES)) {
    const m = raw.exec(url);
    if (m) assert.match(m[1], /^[0-9a-f]{40}$/, k);
    else assert.match(url, /^samples\//, k);
  }
  // l'adresse écrite dans une banque est figée au chargement, et la copie locale VCSL reste reconnue
  const base = SS.pinUrl('https://raw.githubusercontent.com/sgossner/VCSL/master/');
  assert.equal(base, `https://raw.githubusercontent.com/sgossner/VCSL/${SS.SOUND_PINS['sgossner/VCSL/master']}/`);
  assert.ok(SS.vcslLocal(base, 'a/Kalimba,%20Kenya/x.wav').startsWith('samples/vcsl/'));
  assert.equal(SS.pinUrl('samples/vsco/'), 'samples/vsco/');
});

test('orchestre VSCO 2 : instruments rangés par rôle, fichiers présents, programme General MIDI', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const bank = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'vsco', 'vsco.json'), 'utf8'));
  assert.ok(SS.LIB.vsco.length >= 20);
  for (const v of SS.LIB.vsco) {
    const files = Object.values(bank[v.key] || {});
    assert.ok(files.length >= 5, v.key);
    files.forEach((f) => assert.ok(fs.existsSync(path.join(__dirname, '..', bank._base, f)), f));
    assert.equal(SS.findInstrument(v.family, v.id).gmProgram, v.gm, v.id);
  }
  const strings = C.search('violoncelles').find((x) => x.role.id === 'strings');
  assert.ok(strings && strings.entries.some((e) => e.v === 'i:strings:vsco_cellos' && e.name === 'Violoncelles' && e.detail === 'section'));
});

test('instruments libres (célesta, FreePats, crash inversée, cuivres et saxophones) : fichiers présents, rangés par rôle', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const bank = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'libre', 'libre.json'), 'utf8'));
  ['celesta', 'bass_finger', 'guitar_jazz', 'choir_pad', 'reverse_crash', 'tuba', 'sax_alto', 'sax_tenor', 'sax_bari', 'trombone', 'bass_trombone'].forEach((k) => assert.ok(SS.LIB.libre.some((v) => v.key === k), k));
  for (const v of SS.LIB.libre) {
    const files = Object.values(bank[v.key] || {});
    assert.ok(files.length >= (v.key === 'reverse_crash' ? 1 : 10), v.key);
    files.forEach((f) => assert.ok(fs.existsSync(path.join(__dirname, '..', bank._base, f)), f));
    assert.equal(SS.findInstrument(v.family, v.id).bank, 'libre', v.id);
  }
  assert.ok(C.search('célesta').some((r) => r.entries.some((e) => e.v === 'i:mallets:libre_celesta')));
});

test('presets du synthé intégré : sous-groupes, sons célèbres et réglages du preset', () => {
  const syn = C.soundsOf('synth').filter((e) => e.src === 'syn');
  ['lead', 'arp', 'pluck'].forEach((g) => assert.ok(syn.filter((e) => e.sub === g).length >= 5, g));
  const famous = C.ROLES.flatMap((r) => C.soundsOf(r.id)).filter((e) => e.song);
  assert.equal(famous.length, 62);
  famous.forEach((e) => assert.ok(e.artist && e.desc, e.v));
  assert.ok(C.search('van halen').some((g) => g.entries.some((e) => e.song === 'Jump')));
  const d = SS.soundDefaults({ type: 'instrument', family: 'pads', instrument: 'syn_synchoir' });
  assert.equal(d.filter, 'bandpass');
  assert.ok(SS.soundDefaults({ type: 'instrument', family: 'keys', instrument: 'syn_synorgan' }).gain < 1);
  // basses synthwave : 2e oscillateur, sub sinus, FM / Sync, écho placé à droite
  const nc = SS.soundDefaults({ type: 'instrument', family: 'bass', instrument: 'syn_nightsweep' });
  assert.deepEqual([nc.osc2, nc.osc2Wave, nc.osc2Oct], [0.9, 'sawtooth', -1]);
  const gs = SS.soundDefaults({ type: 'instrument', family: 'bass', instrument: 'syn_grainsub' });
  assert.equal(gs.subWave, 'sine');
  assert.ok(gs.fm > 0 && gs.sync > 0);
  const plain = SS.soundDefaults({ type: 'instrument', family: 'bass', instrument: 'syn_crockett' });
  assert.deepEqual([plain.osc2, plain.subWave, plain.fm, plain.sync], [0, 'square', 0, 0]);
  // basses d'arpège : sans glide, filtre qui claque (decay court), sub sinus
  ['arpmassue', 'arpsync', 'arpfm', 'arppulse', 'arpoctaves', 'arpdark'].forEach((id) => {
    const a = SS.soundDefaults({ type: 'instrument', family: 'bass', instrument: 'syn_' + id });
    assert.ok(!a.glide && a.fdecay <= 0.11 && a.sub > 0, id);
  });
  const fx = SS.presetFx('bass', 'syn_discostereo');
  assert.deepEqual([fx.delayTime, fx.delayFeedback, fx.delayPan], ['1/16', 0, 0.8]);
});

test('batterie : une caisse claire acoustique se trouve dans chaque bibliothèque acoustique', () => {
  const libs = { live: [{ id: 'pop_sd' }, { id: 'pop_bd' }, { id: 'rock_sd' }], vcsl: [{ id: 'snare_modern' }, { id: 'conga' }], tdm: ['RolandTR808'], dirt: [{ id: 'sn', count: 52 }, { id: 'bd', count: 24 }, { id: 'birds', count: 10 }] };
  const sd = C.drumEntries('sd', libs);
  assert.deepEqual(sd.filter((e) => e.char === 'ac').map((e) => e.v), ['live|pop_sd', 'live|rock_sd', 'vcsl|snare_modern', 'gm|38', 'gm|40']);
  assert.equal(sd.find((e) => e.v === 'live|pop_sd').name, 'Pop');
  assert.equal(sd.find((e) => e.src === 'tdm').name, 'Roland TR-808');
  assert.ok(sd.some((e) => e.v === 'dirt|sn' && e.char === 'mx'));
  // les banques Dirt sans élément connu vont dans « Divers »
  assert.ok(C.drumEntries('misc', libs).some((e) => e.v === 'dirt|birds'));
  assert.ok(C.drumEntries('perc', libs).some((e) => e.v === 'vcsl|conga'));
  // en mode General MIDI : seulement les sons General MIDI
  assert.ok(C.drumEntries('sd', libs, { gm: true }).every((e) => e.src === 'gm'));
});

test('batterie : élément d’une piste existante, quelle que soit sa source', () => {
  assert.equal(C.drumElementOf({ source: 'tdm', sound: 'hh' }), 'hh');
  assert.equal(C.drumElementOf({ source: 'live', bank: 'reggae_sd' }), 'sd');
  assert.equal(C.drumElementOf({ source: 'gm', bank: '42' }), 'hh');
  assert.equal(C.drumElementOf({ source: 'vcsl', bank: 'snare_rim' }), 'rim');
  assert.equal(C.drumElementOf({ source: 'dirt', bank: '808bd' }), 'bd');
  assert.equal(C.drumSourceName({ source: 'live', bank: 'rock_sd' }), 'Rock');
  assert.equal(C.drumSourceName({ source: 'tdm', machine: 'RolandTR808' }), 'TR-808');
});

test('familles : chaque son d’un rôle est dans une famille listée, les noms sont en français', () => {
  C.ROLES.forEach((r) => {
    const all = C.soundsOf(r.id);
    const fams = C.familiesOf(r.id, all);
    if (!fams.length) return;
    const ids = new Set(fams.map((f) => f.id));
    all.forEach((e) => assert.ok(ids.has(C.familyOf(r.id, e)), `${r.id} : ${e.name}`));
    assert.equal(fams.reduce((n, f) => n + f.n, 0), all.length, r.id);
  });
  const keys = C.soundsOf('keys');
  assert.ok(keys.some((e) => e.name === 'Piano FM' && e.orig === 'Fmpiano'));
  assert.ok(C.search('fmpiano').length, 'le nom d’origine reste cherchable');
});
