/*
 * Format d'une chanson (docs/FORMAT.md, schéma docs/stepseq.schema.json) : les chansons que StepSeq écrit respectent le
 * schéma, et chaque champ qu'elles contiennent y est déclaré. Un nouveau champ du projet, d'une piste, d'une note ou
 * d'une scène doit donc entrer dans le schéma (et dans docs/FORMAT.md) pour que ce test passe.
 *   node --test tests/format.test.js
 * Chansons vérifiées : les démos de demos/, les modèles de l'Assistant (js/band-templates.js), une chanson neuve, une
 * chanson du téléphone (avec sa recette), chacune relue par SS.normalizeProject.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
globalThis.window = globalThis;
['library.js', 'dirt.js', 'sounds.js', 'harmony.js', 'emotions.js', 'arp.js', 'project.js', 'band-presets.js', 'band-songs.js', 'band-levels.js', 'band-drive.js', 'mixref.js', 'horns-motifs.js', 'horns.js', 'bandmix.js', 'melody.js', 'keys-motifs.js', 'motifpicker.js', 'guitar-arp.js', 'guitar-riffs.js', 'guitarist.js', 'keyboardist.js', 'drum-patterns.js', 'padmotifs.js', 'depart.js', 'sampler.js', 'samplerband.js', 'bandsong.js', 'mybass.js', 'bassmotifs.js', 'scenestars.js', 'motifs.js', 'phonesounds.js', 'phonekey.js', 'phonearp.js', 'phonefinish.js', 'transitions.js', 'phonemod.js', 'phonetrans.js', 'phonesong.js', 'phonepc.js', 'wizdraft.js', 'band-templates.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;

const ROOT = path.join(__dirname, '..');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/stepseq.schema.json'), 'utf8'));

/* Validateur réduit aux mots du schéma (type, const, enum, bornes, required, properties, additionalProperties, items). */
const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
function validate(v, sch, at = '$', errs = []) {
  const bad = (m) => errs.push(`${at} : ${m}`);
  if (sch.type) {
    const types = [].concat(sch.type);
    const k = kind(v);
    if (!types.includes(k) && !(k === 'integer' && types.includes('number'))) return bad(`type ${k}, attendu ${types.join('|')}`), errs;
  }
  if ('const' in sch && v !== sch.const) bad(`vaut ${JSON.stringify(v)}, attendu ${JSON.stringify(sch.const)}`);
  if (sch.enum && !sch.enum.includes(v)) bad(`${JSON.stringify(v)} hors de ${JSON.stringify(sch.enum)}`);
  if (typeof v === 'number') {
    if (sch.minimum !== undefined && v < sch.minimum) bad(`${v} < ${sch.minimum}`);
    if (sch.maximum !== undefined && v > sch.maximum) bad(`${v} > ${sch.maximum}`);
    if (sch.exclusiveMinimum !== undefined && v <= sch.exclusiveMinimum) bad(`${v} ≤ ${sch.exclusiveMinimum}`);
  }
  if (typeof v === 'string') {
    if (sch.maxLength !== undefined && v.length > sch.maxLength) bad(`plus de ${sch.maxLength} caractères`);
    if (sch.pattern && !new RegExp(sch.pattern).test(v)) bad(`ne suit pas ${sch.pattern}`);
  }
  if (Array.isArray(v)) {
    if (sch.minItems !== undefined && v.length < sch.minItems) bad(`moins de ${sch.minItems} éléments`);
    if (sch.maxItems !== undefined && v.length > sch.maxItems) bad(`plus de ${sch.maxItems} éléments`);
    if (sch.items) v.forEach((x, i) => validate(x, sch.items, `${at}[${i}]`, errs));
  }
  if (kind(v) === 'object') {
    (sch.required || []).forEach((k) => !(k in v) && bad(`champ « ${k} » manquant`));
    for (const [k, x] of Object.entries(v)) {
      if (x === undefined) continue;
      if (sch.properties && sch.properties[k]) validate(x, sch.properties[k], `${at}.${k}`, errs);
      else if (sch.additionalProperties === false) bad(`champ « ${k} » absent du schéma`);
      else if (sch.additionalProperties && typeof sch.additionalProperties === 'object') validate(x, sch.additionalProperties, `${at}.${k}`, errs);
    }
  }
  return errs;
}

/* Les chansons à vérifier, telles qu'enregistrées (JSON de SS.serialize). */
const asSaved = (p) => JSON.parse(SS.serialize(p));
function songs() {
  const out = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'demos')).filter((x) => x.endsWith('.stepseq.json'))) {
    out.push([`démo ${f}`, SS.normalizeProject(JSON.parse(fs.readFileSync(path.join(ROOT, 'demos', f), 'utf8')))]);
  }
  SS.BandTemplates.forEach((s) => s.templates.forEach((t) => out.push([`modèle ${t.id}`, SS.normalizeProject(JSON.parse(JSON.stringify(t.project)))])));
  out.push(['chanson neuve', SS.newProject()]);
  const r = SS.phoneSong.fresh();
  Object.keys(r.mus).forEach((id) => (r.mus[id].on = id !== 'sampler'));
  out.push(['chanson du téléphone', SS.phoneSong.build(r)]);
  const r2 = SS.phoneSong.fresh();
  SS.phoneTrans.setLevel(r2, 3);
  SS.phoneTrans.setAt(r2, 0, 'soft');
  SS.phoneMod.set(r2, SS.phoneMod.without(r2, 4), 4, 'end', { up: 2, mode: 'minor', prep: true });
  r2.finish = { k: 'equilibre', drive: 1, key: 'x' };
  out.push(['chanson du téléphone avec transitions et finition', SS.phoneSong.build(SS.phoneSong.clean(r2))]);
  return out.map(([name, p]) => [name, asSaved(p)]);
}
const SONGS = songs();

test('les chansons enregistrées respectent le schéma', () => {
  assert.ok(SONGS.length >= 8, 'démos, modèles, chanson neuve, téléphone');
  for (const [name, p] of SONGS) {
    const errs = validate(p, SCHEMA);
    assert.deepEqual(errs.slice(0, 10), [], `${name} :\n${errs.slice(0, 10).join('\n')}`);
  }
});

test('chaque champ d’une piste, d’une note et d’une scène est déclaré dans le schéma', () => {
  const T = SCHEMA.properties.tracks.items.properties;
  const E = T.events.items.properties;
  const SC = SCHEMA.properties.scenes.items.properties;
  const missing = new Set();
  for (const [name, p] of SONGS) {
    p.tracks.forEach((t) => {
      Object.keys(t).forEach((k) => !T[k] && missing.add(`${name} : piste.${k}`));
      (t.events || []).forEach((e) => Object.keys(e).forEach((k) => !E[k] && missing.add(`${name} : note.${k}`)));
    });
    p.scenes.forEach((sc) => Object.keys(sc).forEach((k) => !SC[k] && missing.add(`${name} : scène.${k}`)));
  }
  assert.deepEqual([...missing], [], 'à déclarer dans docs/stepseq.schema.json et docs/FORMAT.md');
});

test('relire une chanson enregistrée la rend à l’identique (SS.normalizeProject est stable)', () => {
  for (const [name, p] of SONGS.filter(([n]) => !n.startsWith('chanson du téléphone'))) {
    const again = asSaved(SS.normalizeProject(JSON.parse(JSON.stringify(p))));
    assert.deepEqual(again, p, name);
  }
});

test('fichier abîmé : ce qui est illisible est retiré dans toutes les scènes, le reste est gardé', () => {
  const good = { step: 4, len: 2, notes: [60, 64], vel: 0.7 };
  const events = [good, null, 'x', { step: 0 }, { step: 'a', len: 1, notes: [60], vel: 1 }, { step: 2, len: 1, notes: ['do'], vel: 1 }, { step: 8, len: -3, notes: [60, null, 67], vel: 9, cond: 'jamais' }];
  const drum = { steps: [0.8, 'x', null, 5, -1], rat: { 0: 3, 1: 2 }, cond: { 0: 'p50', 3: 'faux' } };
  const p = SS.normalizeProject({
    title: 'Abîmée', timeSig: [0, 4], bars: 1, current: 'a',
    tracks: [null, { id: 'i', name: 'Basse', color: '#fff', type: 'instrument', family: 'bass', instrument: 'syn_sawbass', volume: 1e9, events: JSON.parse(JSON.stringify(events)) }, { id: 'd', name: 'Kick', color: '#fff', type: 'drum', sound: 'bd', volume: NaN, steps: [1] }],
    scenes: [{ id: 'a', name: 'A', bars: 1, data: {} }, { id: 'b', name: 'B', bars: 1, data: { i: { events: JSON.parse(JSON.stringify(events)) }, d: drum, z: null } }],
    song: [{ scene: 'a', repeat: 1 }],
  });
  assert.deepEqual(p.timeSig, [4, 4]);
  assert.deepEqual(p.tracks.map((t) => t.volume), [4, 0.8]);
  const want = [good, { step: 8, len: 1, notes: [60, 67], vel: 1 }];
  assert.deepEqual(p.tracks[0].events, want, 'scène en cours');
  assert.deepEqual(p.scenes[1].data.i.events, want, 'scène pas affichée');
  assert.deepEqual(p.scenes[1].data.d, { steps: [0.8, 0, 0, 1, 0], rat: { 0: 3 }, cond: { 0: 'p50' } });
  SS.loadScene(p, 'b');
  SS.loadScene(p, 'a');
  assert.deepEqual(validate(asSaved(p), SCHEMA), [], 'la chanson réparée respecte le schéma');
});

test('fichier d’une version plus récente : signalé, sans que la marque soit enregistrée', () => {
  const src = JSON.parse(JSON.stringify(SONGS[0][1]));
  assert.equal(SS.normalizeProject(JSON.parse(JSON.stringify(src))).newer, undefined);
  const p = SS.normalizeProject({ ...src, version: SS.FORMAT_VERSION + 1 });
  assert.equal(p.newer, true);
  assert.equal('newer' in asSaved(p), false);
});

test('le schéma refuse une chanson abîmée', () => {
  const p = JSON.parse(JSON.stringify(SONGS[0][1]));
  p.tempo = 900;
  p.tracks[0].type = 'guitare';
  p.inconnu = 1;
  const errs = validate(p, SCHEMA).join('\n');
  assert.match(errs, /\$\.tempo/);
  assert.match(errs, /tracks\[0\]\.type/);
  assert.match(errs, /inconnu/);
});

test('docs/FORMAT.md parle de chaque champ du projet', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs/FORMAT.md'), 'utf8');
  const missing = Object.keys(SCHEMA.properties).filter((k) => !doc.includes('`' + k + '`'));
  assert.deepEqual(missing, []);
});
