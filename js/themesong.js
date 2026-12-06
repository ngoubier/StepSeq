/*
 * Chanson construite autour d'un thème joué ou écrit (assistant Nouvelle chanson › « ♪ D'après un thème »).
 * Maquette validée : maquettes/maquette-accompagner-theme.html (2026-12-06).
 *
 * Un thème = des notes { step, len, midi } en doubles croches (4/4), sur 4 ou 8 mesures. On en déduit :
 *   - keys(notes)                 les tonalités possibles (SS.harmony.suggestKeys, celles de « ✦ Proposer ») ;
 *   - harmonize(key, notes, bars) trois harmonisations, un accord par mesure (SS.harmony.harmonize, celles
 *                                 d'« Harmoniser la mélodie »), avec la part du thème qui tombe dans ses accords ;
 *   - plan(o)                     les scènes de la chanson : Intro, Couplet, Refrain, Pont, Outro, leurs accords
 *                                 (le thème harmonisé dans sa scène, des grilles qui contrastent ailleurs, ↻ pour en changer)
 *                                 et leur mélodie (le thème, une variante sur son rythme, ou rien) ;
 *   - melodyOf(sec, notes, bars, key) les notes d'une scène pour le musicien Mélodie « Thème » ;
 *   - variation(notes, chords, key, lift) le rythme du thème, chaque note ramenée sur une note de l'accord de sa mesure.
 * Fonctions pures, sans DOM (testées sous Node : tests/themesong.test.js). Fenêtre : js/themesongpanel.js.
 */
window.SS = window.SS || {};

SS.themeSong = (() => {
  const H = () => SS.harmony;
  const BAR = 16; // le thème est en 4/4 : 16 doubles croches par mesure
  const BARS = [4, 8];
  const pcOf = (m) => ((m % 12) + 12) % 12;

  /** Notes valides du thème, triées, dans `bars` mesures. */
  function clean(notes, bars = 8) {
    const total = bars * BAR;
    return (notes || [])
      .filter((n) => n && n.len > 0 && n.step >= 0 && n.step < total && Number.isFinite(n.midi))
      .map((n) => ({ step: Math.round(n.step), len: Math.max(1, Math.min(Math.round(n.len), total - Math.round(n.step))), midi: Math.round(n.midi), ...(n.vel ? { vel: n.vel } : {}) }))
      .sort((a, b) => a.step - b.step || a.midi - b.midi);
  }

  /** Tonalités possibles du thème : [{ key, pct, why }] (3 au plus, meilleure d'abord). */
  const keys = (notes) => (clean(notes).length >= 2 ? H().suggestKeys(clean(notes), 3) : []);

  /** Accord de la grille { degree, type, acc } → { degree, type, acc, name, numeral, pcs }. */
  function chordOf(key, c) {
    const g = H().gridChord(key, c.degree, c.type, c.acc || 0);
    const iv = (SS.CHORDS.find((x) => x.id === g.type) || SS.CHORDS[0]).iv;
    return { degree: c.degree, type: c.type, acc: c.acc || 0, name: g.name, numeral: g.numeral, pcs: iv.map((i) => pcOf(g.rootPc + i)) };
  }
  /** Un accord par mesure d'une grille { step, len, degree, type, acc } (l'accord qui joue au début de la mesure). */
  function perBar(grid, bars) {
    return Array.from({ length: bars }, (_, b) => {
      const g = grid.find((x) => b * BAR >= x.step && b * BAR < x.step + x.len) || grid[grid.length - 1];
      return { degree: g.degree, type: g.type, acc: g.acc || 0 };
    });
  }
  /** Part de la durée du thème qui tombe dans ses accords (0..1). */
  function fitOf(key, notes, bars) {
    let tot = 0;
    let inC = 0;
    notes.forEach((n) => {
      const c = chordOf(key, bars[Math.floor(n.step / BAR) % bars.length]);
      tot += n.len;
      if (c.pcs.includes(pcOf(n.midi))) inC += n.len;
    });
    return tot ? Math.round((inC / tot) * 100) / 100 : 0;
  }

  /**
   * Trois harmonisations du thème, un accord par mesure : [{ id, title, why, bars: [{ degree, type, acc }], names, numerals, fit }].
   * bars : longueur du thème en mesures (4 ou 8).
   */
  function harmonize(key, notes, bars = 4) {
    notes = clean(notes, bars);
    const props = H().harmonize(key, notes, bars * BAR, { slot: BAR, loop: 0, bar: BAR }) || [];
    return props.map((p) => {
      const list = perBar(p.grid, bars);
      const cs = list.map((c) => chordOf(key, c));
      return { id: p.id, title: p.title, why: p.why, bars: list, names: cs.map((c) => c.name), numerals: cs.map((c) => c.numeral), fit: fitOf(key, notes, list) };
    });
  }

  /*
   * Grilles des autres scènes (degrés de la tonalité) : la scène qui n'a pas le thème (le refrain quand le thème est le
   * couplet, et l'inverse) et le pont. Un degré seul = l'accord de la gamme ; sinon [degré, type, altération].
   */
  const OTHER = {
    major: {
      refrain: [[3, 4, 0, 5], [5, 3, 0, 4], [3, 0, 4, 5]],
      couplet: [[5, 3, 0, 4], [0, 2, 3, 4], [1, 4, 0, 5]],
      pont: [[3, [3, 'min'], 0, 4], [5, 2, 3, 4], [[5, 'maj', -1], [6, 'maj', -1], 0, 0]],
    },
    minor: {
      refrain: [[5, 6, 0, 0], [5, 2, 6, 0], [3, 5, [4, 'maj'], 0]],
      couplet: [[0, 5, 2, 6], [0, 3, 6, 2], [0, 6, 5, [4, 'maj']]],
      pont: [[3, 4, 5, [4, 'maj']], [5, 3, 0, [4, 'maj']], [2, 6, 3, [4, 'maj']]],
    },
  };
  /** Mode de référence des tables : majeur si la tierce de la gamme est majeure. */
  const side = (key) => {
    const sc = H().scale(key);
    return pcOf(sc[2].pc - sc[0].pc) === 4 ? 'major' : 'minor';
  };
  function degChord(key, d) {
    if (Array.isArray(d)) return { degree: d[0], type: d[1], acc: d[2] || 0 };
    const diat = H().chords(key).diatonic[d];
    return { degree: d, type: diat.type === 'dim' ? 'min' : diat.type, acc: 0 };
  }
  /** Grilles possibles d'une scène sans thème : kind 'couplet' | 'refrain' | 'pont' → [[{ degree, type, acc } ×4]]. */
  const otherGrids = (key, kind) => OTHER[side(key)][kind].map((g) => g.map((d) => degChord(key, d)));

  /** Scènes de la chanson : id (sert aussi de clé des réglages), type de section de l'assistant, nom, mesures. */
  const SCENES = [
    { sid: 'intro', type: 'intro', name: 'Intro', bars: 4 },
    { sid: 'couplet', type: 'verse', name: 'Couplet', bars: 8 },
    { sid: 'refrain', type: 'chorus', name: 'Refrain', bars: 8 },
    { sid: 'pont', type: 'bridge', name: 'Pont', bars: 8 },
    { sid: 'outro', type: 'outro', name: 'Outro', bars: 4 },
  ];
  const FORM = ['intro', 'couplet', 'refrain', 'couplet', 'refrain', 'pont', 'refrain', 'outro'];

  /**
   * Plan de la chanson. o : { key, theme: [{ degree, type, acc }] (harmonisation choisie, un accord par mesure),
   * at: 'couplet' | 'refrain' (scène du thème), alt: { sid: n } (grille choisie par ↻), mel: { sid: bool } (♪ allumé ou non) }.
   * → { sections: [{ sid, type, name, bars, chords: [{ degree, type, acc }], names, src, mel: 'theme' | 'var' | null, alts }], form: [sid] }
   */
  function plan({ key, theme, at = 'refrain', alt = {}, mel = {} }) {
    at = at === 'couplet' ? 'couplet' : 'refrain';
    const other = at === 'refrain' ? 'couplet' : 'refrain';
    const th = theme && theme.length ? theme : [degChord(key, 0)];
    const sections = SCENES.map((s) => {
      let chords;
      let src;
      let alts = 0;
      let def = null; // mélodie par défaut
      if (s.sid === at) (chords = th), (src = 'theme'), (def = 'theme');
      else if (s.sid === 'intro') (chords = th), (src = 'intro');
      else if (s.sid === 'outro') {
        chords = [...th];
        chords[chords.length - 1] = degChord(key, 0);
        src = 'outro';
      } else {
        const list = otherGrids(key, s.sid === 'pont' ? 'pont' : other);
        alts = list.length;
        chords = list[((alt[s.sid] || 0) % alts + alts) % alts];
        src = s.sid === 'pont' ? 'pont' : 'other';
        if (s.sid === other) def = 'var';
      }
      const m = def === 'theme' ? 'theme' : mel[s.sid] === undefined ? def : mel[s.sid] ? 'var' : null;
      return { ...s, chords, names: chords.map((c) => chordOf(key, c).name), src, mel: m, alts };
    });
    return { sections, form: [...FORM] };
  }

  /**
   * Variante du thème sur d'autres accords : même rythme, chaque note ramenée sur la note de l'accord de sa mesure la plus
   * proche de la note d'origine décalée de `lift` demi-tons (le contour est gardé).
   */
  function variation(notes, chords, key, lift = 0) {
    const cs = chords.map((c) => chordOf(key, c));
    const scale = H().scale(key).map((d) => d.pc);
    let prevIn = null;
    let prevOut = null;
    return clean(notes).map((n) => {
      const c = cs[Math.floor(n.step / BAR) % cs.length];
      const want = n.midi + lift;
      // notes appuyées (sur un temps ou longues) : une note de l'accord ; notes de passage brèves : une note de la gamme
      const leaned = n.step % 4 === 0 || n.len >= 4;
      const ok = (m) => (leaned ? c.pcs : scale).includes(pcOf(m));
      // le contour est gardé : une note qui montait monte encore, une note répétée reste
      const dir = prevIn == null ? 0 : Math.sign(n.midi - prevIn);
      const cands = [];
      for (let m = want - 7; m <= want + 7; m++) if (ok(m)) cands.push(m);
      const along = prevOut == null || !dir ? cands : cands.filter((m) => (dir > 0 ? m > prevOut : m < prevOut));
      const pool = prevOut != null && !dir && ok(prevOut) ? [prevOut] : along.length ? along : cands;
      let best = want;
      let bd = 99;
      pool.forEach((m) => {
        const d = Math.abs(m - want) + (m > want ? 0.1 : 0); // à égalité, la note du dessous
        if (d < bd) (bd = d), (best = m);
      });
      prevIn = n.midi;
      prevOut = best;
      return { ...n, midi: best };
    });
  }
  /** Décalage de la variante selon la scène : plus haut au refrain, plus bas au pont. */
  const LIFT = { refrain: 3, couplet: -2, pont: -3, intro: 0, outro: 0 };

  /**
   * Notes d'une scène pour le musicien « Thème » : [{ step, len, midi, vel }] sur toute la scène (le thème répété sur
   * ses mesures, coupé à la fin). sec : section de plan() ; bars : longueur du thème.
   */
  function melodyOf(sec, notes, bars, key) {
    if (!sec.mel) return [];
    const src = sec.mel === 'theme' ? clean(notes, bars) : variation(clean(notes, bars), sec.chords, key, LIFT[sec.sid] || 0);
    const total = sec.bars * BAR;
    const out = [];
    for (let r = 0; r * bars * BAR < total; r++)
      src.forEach((n) => {
        const step = r * bars * BAR + n.step;
        if (step < total) out.push({ step, len: Math.min(n.len, total - step), midi: n.midi, vel: n.vel || (sec.mel === 'theme' ? 0.8 : 0.7) });
      });
    return out;
  }

  /** Thèmes d'exemple (originaux) pour essayer la fenêtre. */
  const EXAMPLES = [
    { id: 'ballade', label: 'Ballade', tempo: 84, bars: 4, notes: [[0, 4, 69], [4, 2, 72], [6, 2, 71], [8, 6, 69], [14, 2, 67], [16, 4, 65], [20, 2, 67], [22, 2, 69], [24, 8, 72], [32, 4, 71], [36, 2, 69], [38, 2, 67], [40, 6, 64], [46, 2, 67], [48, 4, 69], [52, 4, 71], [56, 8, 69]] },
    { id: 'pop', label: 'Pop', tempo: 112, bars: 4, notes: [[0, 2, 64], [2, 2, 64], [4, 4, 67], [8, 2, 69], [10, 2, 67], [12, 4, 64], [16, 2, 65], [18, 2, 65], [20, 4, 69], [24, 2, 72], [26, 2, 71], [28, 4, 69], [32, 2, 67], [34, 2, 67], [36, 4, 64], [40, 2, 62], [42, 2, 64], [44, 4, 67], [48, 2, 65], [50, 2, 64], [52, 4, 62], [56, 8, 60]] },
    { id: 'funk', label: 'Funk', tempo: 104, bars: 4, notes: [[0, 2, 64], [3, 1, 67], [4, 2, 69], [7, 2, 71], [10, 2, 69], [12, 2, 67], [14, 2, 64], [16, 3, 62], [19, 1, 64], [20, 4, 67], [26, 2, 64], [28, 4, 62], [32, 2, 64], [35, 1, 67], [36, 2, 69], [39, 2, 74], [42, 2, 73], [44, 2, 71], [46, 2, 69], [48, 4, 71], [54, 2, 67], [56, 8, 64]] },
  ].map((e) => ({ ...e, notes: e.notes.map(([step, len, midi]) => ({ step, len, midi })) }));

  return { BAR, BARS, SCENES, FORM, LIFT, EXAMPLES, clean, keys, chordOf, harmonize, otherGrids, plan, variation, melodyOf };
})();
