/*
 * Sommaire d'un gros fichier : ses sections (repères « ---------- Titre ---------- » des commentaires) avec leur numéro
 * de ligne, pour aller droit à la bonne partie de js/band.js (13 000 lignes), js/ui.js, js/phone.js, js/audio.js…
 * Lu dans le fichier à chaque fois : il ne peut pas être périmé.
 *
 *   node tools/sommaire.js js/band.js            sections et sous-sections (« --- Basse », « ---- qui joue où »)
 *   node tools/sommaire.js js/band.js basse      seulement les titres qui contiennent « basse » (sans accents ni casse)
 *   node tools/sommaire.js                       les fichiers de js/ de plus de 1 000 lignes, avec leur nombre de sections
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
// Repères reconnus :
//   /* ---------- Titre ---------- */   /* ---- Titre ---- */   // --- Titre   (8 tirets ou plus : section, sinon sous-section)
//   /* ------------------------------ */
//   /* Titre                          */   (bannière : une ligne de titre entre deux filets de - ou de =)
//   /* ------------------------------ */
const MARK = /^\s*(?:\/\*|\/\/)\s*(-{3,})\s*([^-*\s].*?)\s*(?:-{3,}.*)?(?:\*\/)?\s*$/;
const RULE = /^\s*\/\*\s*(?:-{10,}|={10,})\s*\*?\/?\s*$/;
const BANNER = /^\s*\/\*\s*(.+?)\s*\*\/\s*$/;
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Sections d'un texte : [{ line, depth, title }] ; depth 0 = section, 1 = sous-section. */
function sections(text) {
  const lines = text.split('\n');
  const out = [];
  lines.forEach((l, i) => {
    if (RULE.test(l)) {
      const b = BANNER.exec(lines[i + 1] || '');
      if (b && RULE.test(lines[i + 2] || '') && !RULE.test(lines[i + 1])) out.push({ line: i + 2, depth: 0, title: b[1] });
      return;
    }
    const m = MARK.exec(l);
    if (m) out.push({ line: i + 1, depth: m[1].length >= 8 ? 0 : 1, title: m[2].replace(/\s*\*\/$/, '') });
  });
  return out;
}

function main(args) {
  if (!args.length) {
    const dir = path.join(ROOT, 'js');
    fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => {
      const text = fs.readFileSync(path.join(dir, f), 'utf8');
      return { f, lines: text.split('\n').length, n: sections(text).length };
    }).filter((x) => x.lines > 1000).sort((a, b) => b.lines - a.lines)
      .forEach((x) => console.log(`${String(x.lines).padStart(6)} lignes  ${String(x.n).padStart(3)} sections  js/${x.f}`));
    return;
  }
  const [file, filter] = args;
  const list = sections(fs.readFileSync(path.resolve(file), 'utf8'))
    .filter((s) => !filter || plain(s.title).includes(plain(filter)));
  list.forEach((s) => console.log(`${String(s.line).padStart(6)}  ${s.depth ? '    ' : ''}${s.title}`));
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { sections };
