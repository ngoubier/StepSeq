/*
 * Tests de la bibliothèque « Sons de départ » de l'échantillonneur (js/depart.js, samples/depart) — sans navigateur.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
globalThis.window = globalThis;
require('../js/depart.js');
const D = globalThis.SS.DEPART;
const ROOT = path.join(__dirname, '..', 'samples', 'depart');

test('une centaine de sons, chacun avec son fichier', () => {
  assert.ok(D.sons.length >= 100, `${D.sons.length} sons`);
  assert.equal(new Set(D.sons.map((s) => s.id)).size, D.sons.length, 'identifiants uniques');
  D.sons.forEach((s) => assert.ok(fs.existsSync(path.join(ROOT, s.fichier)), s.fichier));
});

test('chaque famille demandée est remplie', () => {
  const ids = D.familles.map((f) => f.id);
  D.sons.forEach((s) => assert.ok(ids.includes(s.famille), s.id));
  const count = (f) => D.sons.filter((s) => s.famille === f).length;
  assert.ok(count('extraits') >= 10, 'extraits type chanson');
  assert.ok(count('guitare') >= 10, 'guitare folk et arpèges');
  ids.forEach((f) => assert.ok(count(f) > 0, f));
});

test('les boucles donnent leur tempo et leur longueur, qui collent à la durée du fichier', () => {
  D.sons.filter((s) => s.genre === 'loop').forEach((s) => {
    assert.ok(s.bpm > 0 && s.mesures > 0, s.id);
    const [num, den] = (s.mesure || '4/4').split('/').map(Number);
    const temps = den === 8 ? num / 3 : num; // 6/8 : deux temps (noires pointées) par mesure, tempo à la noire pointée
    const sec = (s.mesures * temps * 60) / s.bpm;
    assert.ok(Math.abs(s.duree - sec) < 0.02, `${s.id} : ${s.duree} s au lieu de ${sec.toFixed(3)} s`);
  });
});

test('chaque source est déclarée et citée dans LICENSE.txt ; les voix nomment leur auteur', () => {
  const lic = fs.readFileSync(path.join(ROOT, 'LICENSE.txt'), 'utf8');
  D.sons.forEach((s) => {
    assert.ok(s.sources.length, s.id);
    s.sources.forEach((k) => assert.ok(D.sources[k], `${s.id} : source ${k}`));
  });
  Object.entries(D.sources).forEach(([k, v]) => v.url && assert.ok(lic.includes(v.url), `${k} absent de LICENSE.txt`));
  D.sons.filter((s) => s.famille === 'voix').forEach((s) => {
    assert.ok(/CC0/.test(s.credit || ''), s.id);
    assert.ok(lic.includes(s.credit.split(',')[0]), `${s.id} : auteur absent de LICENSE.txt`);
  });
});
