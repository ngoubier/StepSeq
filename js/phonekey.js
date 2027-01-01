/*
 * Tonalité d'une chanson du téléphone : transposer et changer de mode, accords et notes écrites compris (fonctions pures).
 *
 * Expose SS.phoneKey :
 *   MODES                       les quatre modes proposés, [id, nom] ; modeOf(mode) : le plus proche (les autres : majeur, mineur)
 *   famOf(mode)                 « major » ou « minor » : la gamme des chiffres romains et de l'écriture de la tonique
 *   scaleOf(mode)               ses sept notes, en demi-tons
 *   convert(tok, de, vers)      accord en chiffres romains d'un mode à l'autre : V en majeur → bVII en mixolydien
 *   convertGrid(txt, de, vers)  une grille entière (« I | V/vi | IV »)
 *   isColor(tok, mode)          l'accord porte-t-il la note typique du mode (IV en dorien, bVII en mixolydien) ?
 *   mapNote(n, tonique, de, vers)  note d'une gamme à la même place dans l'autre (les notes hors gamme restent)
 *   normUp(n)                   un écart en demi-tons ramené entre −5 et +6
 *   setKey(recette, { tonic, mode })  change la tonalité ; rend le nombre de parties écrites qui ont bougé
 *
 * recipe.up : demi-tons depuis le départ de la chanson ; les notes écrites (edits[scène][piste].abs) bougent avec lui, et
 * reviennent à leur hauteur quand la tonalité revient. recipe.chordMode[scène] : le mode dans lequel ses accords ont été
 * choisis (absent : celui de la chanson) ; ils sont convertis à la lecture, donc rien ne se perd d'un mode à l'autre.
 * Utilisé par js/phonesong.js, js/phonepc.js, js/phonereprise.js, js/phone.js et js/phoneactions.js.
 */
window.SS = window.SS || {};

SS.phoneKey = (() => {
  const MODES = [['major', 'Majeur'], ['minor', 'Mineur'], ['dorian', 'Dorien'], ['mixolydian', 'Mixolydien']];
  const find = (mode) => SS.harmony.MODES.find((m) => m.id === mode) || SS.harmony.MODES[0];
  const famOf = (mode) => (find(mode).fam === 'minor' ? 'minor' : 'major');
  const modeOf = (mode) => (MODES.some(([id]) => id === mode) ? mode : famOf(mode));
  const scaleOf = (mode) => find(mode).iv;
  const mod = (n, m) => ((n % m) + m) % m;
  const normUp = (n) => mod(n + 5, 12) - 5;

  const NUM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  // l'accord de chaque degré dans le mode ; un degré diminué laisse la place à celui qui partage deux de ses notes
  const TRIADS = {
    major: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'V'],
    minor: ['i', 'iv', 'III', 'iv', 'v', 'VI', 'VII'],
    dorian: ['i', 'ii', 'III', 'IV', 'v', 'IV', 'VII'],
    mixolydian: ['I', 'ii', 'v', 'IV', 'bVII', 'vi', 'bVII'],
  };
  // majuscule + « 7 » = septième de dominante : les autres accords majeurs prennent la septième majeure
  const DOMINANT = { major: ['V'], minor: ['VII'], dorian: ['IV'], mixolydian: ['I'] };
  const RE = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/;

  /** Degré du mode (0–6) d'un accord écrit dans la famille de ce mode, ou -1 (emprunt). */
  function degreeOf(acc, num, from) {
    const ref = scaleOf(famOf(from));
    const deg = NUM.indexOf(num.toUpperCase());
    return scaleOf(from).indexOf(mod(ref[deg] + (acc === 'b' ? -1 : acc ? 1 : 0), 12));
  }
  /** Un emprunt garde sa hauteur : bVI en majeur s'écrit VI en mineur. */
  function respell(acc, num, rest, from, to) {
    const a = scaleOf(famOf(from));
    const b = scaleOf(famOf(to));
    const pc = mod(a[NUM.indexOf(num.toUpperCase())] + (acc === 'b' ? -1 : acc ? 1 : 0), 12);
    /** @type {[string, number][]} */
    const near = famOf(to) === 'minor' && pc !== 1 ? [['#', -1], ['b', 1]] : [['b', 1], ['#', -1]]; // Mi et non Fa♭ en Do mineur
    /** @type {[string, number][]} */
    const tries = [['', 0], ...near];
    for (const [s, d] of tries) {
      const i = b.indexOf(mod(pc + d, 12));
      if (i >= 0) return s + (num === num.toUpperCase() ? NUM[i] : NUM[i].toLowerCase()) + rest;
    }
    return null;
  }
  /** L'accord est-il un accord du mode (et non un emprunt comme iv en majeur) ? */
  function inMode(num, rest, deg, from) {
    if (/^(°|ø|dim|m7b5)/.test(rest)) return true;
    const iv = scaleOf(from);
    const third = mod(iv[(deg + 2) % 7] - iv[deg], 12);
    return third === (num === num.toUpperCase() ? 4 : 3);
  }
  function convert(tok, from, to) {
    const m = from !== to && typeof tok === 'string' ? tok.match(RE) : null;
    if (!m) return tok;
    const [, acc, num, rest0] = m;
    const [rest, bass] = rest0.split('>');
    const deg = degreeOf(acc, num, from);
    const dom = famOf(from) === 'minor' && deg === 4 && num === 'V'; // V du mineur : sa dominante habituelle
    if (dom && (to === 'major' || to === 'minor')) return tok;
    if (deg < 0 || (!dom && !inMode(num, rest, deg, from))) return famOf(from) === famOf(to) ? tok : respell(acc, num, rest0, from, to) || tok;
    const out = to === 'minor' && from === 'major' && deg === 4 && /^[79]/.test(rest) ? 'V' : TRIADS[to][deg];
    const big = (x) => x === x.toUpperCase();
    const same = out === acc + num;
    let end = rest;
    if (/^(°|dim|5|maj)$/.test(rest)) end = '';
    else if (/^(ø|m7b5|dim7|m7)$/.test(rest)) end = '7';
    if (/^(7|9|maj7|maj9)$/.test(end)) {
      const n = /9/.test(end) ? '9' : '7';
      const blues = same && big(num) && end === n && !dom && !DOMINANT[from].includes(num); // IV7 d'un blues : voulu
      if (out === 'bVII' && deg === 4) end = ''; // la dominante devient un simple accord majeur
      else if (!blues) end = big(out.replace(/^b/, '')) && out !== 'V' && !DOMINANT[to].includes(out) ? 'maj' + n : n;
    }
    return out + end + (bass && same ? '>' + bass : '');
  }
  const convertGrid = (txt, from, to) => (from === to ? txt : String(txt).replace(/[^\s|/]+/g, (t) => convert(t, from, to)));
  const isColor = (tok, mode) => (mode === 'dorian' ? /^(IV|ii)(?![iIvV°ø])/.test(tok) : mode === 'mixolydian' ? /^(bVII|v)(?![iI])/.test(tok) : false);

  function mapNote(n, tonic, from, to) {
    const a = scaleOf(from);
    const i = a.indexOf(mod(n - tonic, 12));
    return from === to || i < 0 ? n : n + scaleOf(to)[i] - a[i];
  }

  function setKey(r, { tonic = r.tonic, mode = r.mode } = {}) {
    const from = r.mode;
    const old = r.tonic;
    const up0 = r.up || 0;
    const up = normUp(up0 + tonic - old);
    const d = up - up0;
    if (mode !== from) Object.keys(r.chords || {}).forEach((sc) => {
      r.chordMode = r.chordMode || {};
      if (!r.chordMode[sc]) r.chordMode[sc] = from;
      if (r.chordMode[sc] === mode) delete r.chordMode[sc];
    });
    if (r.chordMode && !Object.keys(r.chordMode).length) delete r.chordMode;
    let n = 0;
    Object.values(r.edits || {}).forEach((row) => Object.entries(row || {}).forEach(([id, e]) => {
      if (!e || !Array.isArray(e.abs)) return;
      const smp = id === 'sampler';
      if (smp && (r.mus.sampler || {}).mode !== 'instrument') return; // pads et tranches : pas des notes
      let moved = false;
      const list = e.abs.map((x) => {
        if (smp && x[2] < 12) return x; // pads d'effets
        const y = [...x];
        y[2] = mapNote(x[2], old, from, mode) + d;
        moved = moved || y[2] !== x[2];
        return y;
      });
      if (!moved) return;
      e.abs = list;
      n++;
    }));
    r.tonic = tonic;
    r.mode = mode;
    if (up) r.up = up;
    else delete r.up;
    return n;
  }

  return { MODES, famOf, modeOf, scaleOf, normUp, convert, convertGrid, isColor, mapNote, setKey };
})();
