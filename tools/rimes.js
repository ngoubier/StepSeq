#!/usr/bin/env node
/*
 * Dictionnaire de rimes de l'étape Paroles : écrit js/rimes.js (table générée, ne pas l'éditer à la main).
 *
 * Source : Lexique 3.83 (New, Pallier et coll., www.lexique.org), licence CC BY-SA 4.0 (licenses/Lexique383.txt) :
 * la prononciation de ~140 000 formes du français. On garde les formes assez courantes (fréquence dans les
 * sous-titres de films ou les livres ≥ FREQ par million), rangées par son de rime.
 *
 *   node tools/rimes.js <chemin de Lexique383.tsv ou .txt>
 *
 * Le fichier : http://www.lexique.org/databases/Lexique383/Lexique383.zip, ou dans le paquet Python pylexique
 * (`pip download pylexique==1.5.1 --no-deps` puis décompresser : pylexique/Lexique383/Lexique383.txt).
 *
 * Son de rime (clé) : la dernière voyelle prononcée et ce qui la suit, en notation Lexique (soir swaR → « aR »,
 * ville vil → « il », pleurent pl9R → « 2R »). Les voyelles proches que la chanson fait rimer sont confondues
 * (é/è, o ouvert/fermé, eu, in/un). Dans une clé, du plus courant au plus rare, chaque mot est précédé de son appui :
 * le son juste avant la voyelle (« w » pour soir, espoir ; « f » pour phare) ; même appui = rime riche.
 */
const fs = require('fs');
const path = require('path');

const FREQ = 2; // par million de mots
const VOWELS = new Set('aiyuoOeE°2951@§'.split(''));
const NORM = { O: 'o', E: 'e', 9: '2', 1: '5' };
const norm = (s) => [...s].map((c) => NORM[c] || c).join('');

/** Clé de rime et son d'appui (le phonème juste avant la voyelle) d'une prononciation Lexique. */
function rimeOf(phon) {
  const p = [...phon];
  let v = -1;
  for (let i = p.length - 1; i >= 0; i--) if (VOWELS.has(p[i])) { v = i; break; }
  if (v < 0) return null;
  return { key: norm(p.slice(v).join('')), before: v > 0 ? norm(p[v - 1]) : '' };
}

/** Le fichier est-il en UTF-8 valide ? */
function isUtf8(buf) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch (e) {
    return false;
  }
}

function main() {
  const src = process.argv[2];
  if (!src || !fs.existsSync(src)) {
    console.error('Usage : node tools/rimes.js <Lexique383.tsv>');
    process.exit(1);
  }
  const buf = fs.readFileSync(src);
  // Lexique 3.83 est en Windows-1252 (ISO-8859) ; une copie déjà convertie en UTF-8 est lue telle quelle
  const rows = (isUtf8(buf) ? buf.toString('utf8') : new TextDecoder('windows-1252').decode(buf)).split('\n');
  const head = rows[0].split('\t');
  const col = (name) => head.findIndex((h) => h.replace(/^\d+_/, '') === name);
  const C = { ortho: col('ortho'), phon: col('phon'), cgram: col('cgram'), films: col('freqfilms2'), livres: col('freqlivres') };
  const num = (s) => parseFloat(String(s || '0').replace(',', '.')) || 0;
  const best = new Map(); // forme → { phon, f }
  const tool = new Set(); // formes qui sont aussi des mots outils (« est », « les ») : écartées
  rows.slice(1).forEach((line) => {
    const r = line.split('\t');
    const w = r[C.ortho];
    if (!w || !/^[a-zà-ÿœæ'-]+$/.test(w) || /^-|-$/.test(w) || w.length < 2 && !/^[aàyô]$/.test(w)) return;
    // mots outils (le, ce, que, dans, est…) : pas de rime à proposer ; les pronoms personnels (moi, toi, nous) restent
    if (/^(ONO|ART|PRE|CON|AUX|ADJ:(dem|pos|ind|int)|PRO:(dem|rel|int|ind|pos))/.test(r[C.cgram] || '')) return void tool.add(w);
    const f = Math.max(num(r[C.films]), num(r[C.livres]));
    const cur = best.get(w);
    if (!cur || f > cur.f) best.set(w, { phon: r[C.phon], f: cur ? Math.max(f, cur.f) : f });
    else cur.f = Math.max(cur.f, f);
  });
  const groups = {}; // clé → [[appui, forme, fréquence]]
  let n = 0;
  best.forEach(({ phon, f }, w) => {
    if (f < FREQ || tool.has(w)) return;
    const r = rimeOf(phon);
    if (!r || r.key[0] === '°') return; // « ce », « le », « que » : un e muet ne porte pas la rime
    (groups[r.key] ||= []).push([r.before || '.', w, f]);
    n++;
  });
  const keys = Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length || (a < b ? -1 : 1));
  const out = {};
  keys.forEach((k) => (out[k] = groups[k].sort((x, y) => y[2] - x[2] || (x[1] < y[1] ? -1 : 1)).map((x) => x[0] + x[1]).join(' ')));
  const body =
    '/*\n * GÉNÉRÉ par tools/rimes.js : ne pas éditer à la main.\n' +
    ` * Dictionnaire de rimes (${n} mots) tiré de Lexique 3.83 (www.lexique.org), licence CC BY-SA 4.0 (licenses/Lexique383.txt).\n` +
    ' * SS.RIMES[clé] = « wsoir wvoir fphare… » : clé = son de la rime (notation Lexique) ; chaque mot, du plus courant au\n' +
    ' * plus rare, est précédé de son appui (le son avant la voyelle, « . » sans appui ; même appui = rime riche). Lu par js/lyrics.js.\n */\n' +
    'window.SS = window.SS || {};\nSS.RIMES = ' + JSON.stringify(out).replace(/","/g, '",\n"') + ';\n';
  const dest = path.join(__dirname, '..', 'js', 'rimes.js');
  fs.writeFileSync(dest, body);
  console.log(`${dest} : ${n} mots, ${keys.length} sons de rime, ${(body.length / 1024).toFixed(0)} Ko`);
}

if (require.main === module) main();
module.exports = { rimeOf };
