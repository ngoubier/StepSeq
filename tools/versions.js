/*
 * Numéros de version des scripts et feuilles de style : chaque `js/….js` et `css/….css` appelé par une page
 * (index.html, render.html, telephone.html, guide.html, jam.html) reçoit `?v=` suivi des 8 premiers caractères de
 * l'empreinte de son contenu. Un fichier modifié change d'adresse : le navigateur le recharge au lieu de garder une
 * ancienne copie à côté de fichiers neufs (cause probable de la lenteur et des pannes en ligne du 25 novembre).
 *
 *   node tools/versions.js           met les numéros à jour dans les pages
 *   node tools/versions.js --check   liste les numéros périmés sans rien écrire (sortie 1 s'il y en a)
 *
 * tests/versions.test.js lance la vérification : après avoir changé un script, lancer `node tools/versions.js`.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const PAGES = ['index.html', 'render.html', 'telephone.html', 'guide.html', 'jam.html'];
const REF = /((?:src|href)=")((?:js|css)\/[\w.-]+\.(?:js|css))(?:\?v=[^"]*)?(")/g;

const hashes = new Map();
function hashOf(file) {
  if (!hashes.has(file)) {
    const full = path.join(ROOT, file);
    hashes.set(file, fs.existsSync(full) ? crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex').slice(0, 8) : null);
  }
  return hashes.get(file);
}

/** Page avec des numéros à jour, et la liste des références périmées ou introuvables. */
function stamp(html) {
  const stale = [];
  const out = html.replace(REF, (all, pre, file, post) => {
    const v = hashOf(file);
    if (!v) {
      stale.push(`${file} (fichier introuvable)`);
      return all;
    }
    const next = `${pre}${file}?v=${v}${post}`;
    if (next !== all) stale.push(file);
    return next;
  });
  return { html: out, stale };
}

function run(check) {
  const report = [];
  for (const page of PAGES) {
    const full = path.join(ROOT, page);
    if (!fs.existsSync(full)) continue;
    const before = fs.readFileSync(full, 'utf8');
    const { html, stale } = stamp(before);
    if (stale.length) report.push({ page, stale });
    if (!check && html !== before) fs.writeFileSync(full, html);
  }
  return report;
}

module.exports = { run, stamp, PAGES };

if (require.main === module) {
  const check = process.argv.includes('--check');
  const report = run(check);
  for (const { page, stale } of report) console.log(`${page} : ${stale.length} ${check ? 'à mettre à jour' : 'mis à jour'} (${stale.join(', ')})`);
  if (!report.length) console.log('Numéros de version à jour.');
  if (check && report.length) process.exit(1);
}
