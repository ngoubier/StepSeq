/*
 * Décrit pour la vérification des types ce qu'exposent les dix modules les plus utilisés de SS : écrit types/ss.d.ts
 * (interfaces StepSeqAudio, StepSeqUi… et StepSeqModules). À relancer quand un de ces modules gagne, perd ou renomme une
 * fonction (tests/types-ss.test.js le signale) :
 *   npx -p typescript@6.0.2 node tools/types-ss.js
 *
 * Les types viennent du code : JSDoc, valeurs par défaut, valeur rendue quand elle est simple. Le reste est « any » :
 * le but est d'attraper un nom de fonction mal écrit et un argument du mauvais genre, pas de tout figer. Les arguments
 * sont tous facultatifs, comme en JavaScript.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MODULES = [
  ['audio', 'js/audio.js', 'StepSeqAudio'],
  ['ui', 'js/ui.js', 'StepSeqUi'],
  ['harmony', 'js/harmony.js', 'StepSeqHarmony'],
  ['sampler', 'js/sampler.js', 'StepSeqSampler'],
  ['bandSong', 'js/bandsong.js', 'StepSeqBandSong'],
  ['midiIn', 'js/midiin.js', 'StepSeqMidiIn'],
  ['band', 'js/band.js', 'StepSeqBand'],
  ['store', 'js/store.js', 'StepSeqStore'],
  ['horns', 'js/horns.js', 'StepSeqHorns'],
  ['keyboardist', 'js/keyboardist.js', 'StepSeqKeyboardist'],
];

/** typescript donné par npx : son dossier est dans le PATH (…/node_modules/.bin). */
function loadTypescript() {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter((d) => d.endsWith('.bin')).map((d) => path.dirname(d));
  return require(require.resolve('typescript', { paths: [ROOT, ...dirs] }));
}

function main() {
  const ts = loadTypescript();
  const files = MODULES.map(([, f]) => path.join(ROOT, f));
  const program = ts.createProgram([path.join(ROOT, 'types/globals.d.ts'), path.join(ROOT, 'types/stepseq.d.ts'), ...files], {
    allowJs: true, checkJs: true, noEmit: true, target: ts.ScriptTarget.ES2022, strict: false, skipLibCheck: true, types: [],
  });
  const checker = program.getTypeChecker();
  const F = ts.TypeFormatFlags.NoTruncation;

  // types gardés tels quels ; les autres (objets du module, unions compliquées) deviennent any
  const SIMPLE = /^(void|string|number|boolean|any|never|Promise<(void|string|number|boolean|any)>|(string|number|boolean|any)\[\]|Set<(string|number|any)>|(AudioContext|AudioBuffer|AudioNode|ArrayBuffer|HTMLElement|Element|File|Blob|Float32Array)|StepSeq\w+(\[\])?)$/;
  const simple = (type) => {
    const s = checker.typeToString(checker.getBaseTypeOfLiteralType(type), undefined, F).replace(/<ArrayBuffer(Like)?>/, '');
    if (s === 'never') return 'any';
    return SIMPLE.test(s) ? s : s.startsWith('Promise<') ? 'Promise<any>' : /\[\]$/.test(s) ? 'any[]' : 'any';
  };

  // noms d'arguments qui veulent toujours dire la même chose dans le code
  const BY_NAME = { track: 'StepSeqTrack', project: 'StepSeqProject', time: 'number', vel: 'number' };

  const member = (sym, at) => {
    const type = checker.getTypeOfSymbolAtLocation(sym, at);
    const [sig] = type.getCallSignatures();
    let doc = ts.displayPartsToString(sym.getDocumentationComment(checker)).split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
    if (doc.length > 110) doc = '';
    const head = doc ? `  /** ${doc.replace(/\*\//g, '')} */\n` : '';
    if (!sig) return `${head}  ${sym.name}: ${simple(type)};\n`;
    const params = sig.getParameters().map((p, i) => {
      const decl = p.valueDeclaration;
      const named = decl && ts.isParameter(decl) && ts.isIdentifier(decl.name);
      const name = named ? decl.name.text : `options${i || ''}`;
      if (decl && ts.isParameter(decl) && decl.dotDotDotToken) return `...${name}: any[]`;
      const found = simple(checker.getTypeOfSymbolAtLocation(p, at));
      return `${name}?: ${(found === 'any' && BY_NAME[name]) || found}`;
    });
    // une promesse seulement parfois (« le son, ou sa préparation ») : any
    const decl = sig.getDeclaration();
    const isAsync = decl && (ts.getCombinedModifierFlags(decl) & ts.ModifierFlags.Async) !== 0;
    const ret = simple(sig.getReturnType());
    return `${head}  ${sym.name}(${params.join(', ')}): ${ret.startsWith('Promise<') && !isAsync ? 'any' : ret};\n`;
  };

  let out = `/*
 * GÉNÉRÉ par tools/types-ss.js : ne pas éditer. Ce qu'exposent les dix modules les plus utilisés de SS.
 * À relancer après un changement de leur objet : npx -p typescript@6.0.2 node tools/types-ss.js
 */
`;
  for (const [name, file, iface] of MODULES) {
    const src = program.getSourceFile(path.join(ROOT, file));
    let rhs = null;
    src.forEachChild(function visit(n) {
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && n.left.getText(src) === `SS.${name}`) rhs = rhs || n.right;
      if (!rhs) ts.forEachChild(n, visit);
    });
    if (!rhs) throw new Error(`SS.${name} introuvable dans ${file}`);
    const props = checker.getPropertiesOfType(checker.getTypeAtLocation(rhs));
    if (!props.length) throw new Error(`SS.${name} : aucune fonction trouvée`);
    out += `\n/** SS.${name} (${file}) */\ninterface ${iface} {\n${props.map((p) => member(p, rhs)).join('')}}\n`;
  }
  out += `\ninterface StepSeqModules {\n${MODULES.map(([name, , iface]) => `  ${name}: ${iface};\n`).join('')}}\n`;
  fs.writeFileSync(path.join(ROOT, 'types/ss.d.ts'), out);
  console.log(`types/ss.d.ts : ${MODULES.length} modules, ${(out.match(/^  \w+[(:]/gm) || []).length - MODULES.length} noms`);
}

module.exports = { MODULES };
if (require.main === module) main();
