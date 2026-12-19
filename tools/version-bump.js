/*
 * Version sémantique de StepSeq (js/version.js), augmentée à chaque fusion dans master par
 * .github/workflows/version.yml, d'après le titre de la PR fusionnée :
 *   - MAJEUR : titre qui contient « (majeur) » (changement qui casse l'existant, ex. format des chansons) ;
 *   - CORRECTIF : titre qui commence par Correctif, Corrige, Corriger, Répare, Réparer ou Fix ;
 *   - MINEUR : tout le reste (nouvelle fonction, nouveaux sons, morceaux…).
 *
 *   node tools/version-bump.js "<titre de la PR>"   écrit la nouvelle version et l'affiche
 *
 * kindOf et bump sont purs (tests/appversion.test.js).
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'js', 'version.js');
const RE = /SS_VERSION = '(\d+)\.(\d+)\.(\d+)'/;

/** 'major' | 'patch' | 'minor' d'après le titre de la PR. */
function kindOf(title) {
  const t = String(title || '').trim();
  if (/\(majeur\)/i.test(t)) return 'major';
  if (/^(correctif|corrige[rs]?|r[ée]pare[rs]?|fix)\b/i.test(t)) return 'patch';
  return 'minor';
}

/** « 1.4.2 » + 'minor' → « 1.5.0 ». */
function bump(v, kind) {
  const [a, b, c] = String(v).split('.').map(Number);
  if (kind === 'major') return `${a + 1}.0.0`;
  if (kind === 'patch') return `${a}.${b}.${c + 1}`;
  return `${a}.${b + 1}.0`;
}

if (require.main === module) {
  const src = fs.readFileSync(FILE, 'utf8');
  const m = RE.exec(src);
  if (!m) throw new Error('version introuvable dans js/version.js');
  const next = bump(`${m[1]}.${m[2]}.${m[3]}`, kindOf(process.argv[2]));
  fs.writeFileSync(FILE, src.replace(RE, `SS_VERSION = '${next}'`));
  console.log(next);
}

module.exports = { kindOf, bump };
