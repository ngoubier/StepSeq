/*
 * Téléphone (telephone.html) : reprendre une chanson depuis un MP3. Fonctions pures, sans DOM.
 * L'analyse de js/audiochords.js (tempo, tonalité, accords par demi-mesure, parties et leur ordre) devient une recette
 * du téléphone (js/phonesong.js) : une scène par partie trouvée (Couplet, Refrain… ; une partie de plus du même genre
 * devient « Couplet 2 », « Pré-refrain »… par les scènes dupliquées de phonesong), ses mesures, ses accords en
 * chiffres romains (écran Accords) et l'ordre des parties (répétitions ×n).
 *
 *   SS.phoneReprise.recipeOf(analyse, style, { name, src })  → recette (phonesong) avec recipe.cover
 *   SS.phoneReprise.summary(analyse)                         « 132 BPM · Fa mineur · Intro, Couplet, Refrain »
 *   SS.phoneReprise.romanOf(sym, key)                        « Db » en Fa mineur → « VI » (null si illisible)
 *   SS.phoneReprise.doubts(r, sc)                            cases de la grille encore douteuses : { [case]: [toks] }
 *   SS.phoneReprise.settle(r, sc, i)                         la case i a été vérifiée : plus douteuse
 *   SS.phoneReprise.cleanCover(cover, scenes)                recipe.cover lu d'un fichier (phonesong clean)
 *   SS.phoneReprise.spanOf(r, sc)                            passage du MP3 d'une scène : { src, t0, t1 } ou null
 *   SS.phoneReprise.peaksOf(données, sr, t0, t1, n)          forme d'onde d'un passage (0..1)
 *
 * recipe.cover = { name, src: { key, name } (le MP3 rangé dans « Mes sons »), spans: { [scène]: [t0, t1] } (secondes,
 * première fois que la partie passe), doubt: { [scène]: { [case]: [accord entendu, autres lectures…] } } }.
 * Une case reste douteuse tant que son accord est l'une de ces lectures et qu'on ne l'a pas gardée (settle).
 * L'écran (tuile « ♪ Reprendre un MP3 », feuilles, « ♪ Original | Musiciens ») est dans js/phone.js.
 */
window.SS = window.SS || {};
SS.phoneReprise = (() => {
  const P = () => SS.phoneSong;
  const LETTERS = 'CDEFGAB';
  const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const pc = (n) => ((n % 12) + 12) % 12;

  /** Clé de tonalité de l'analyse ({ pc, mode }) au format des plans ({ tonic: 'F', mode: 'minor' }). */
  const keyOf = (k) => ({ tonic: SS.TONIC_NAMES[k.mode][k.pc], mode: k.mode });

  /**
   * Chiffre romain d'un accord de l'analyse (« Fm », « Db », « C/E » : la basse est laissée) dans la tonalité k
   * ({ pc, mode }) : le degré se lit sur la lettre (D♭ en Fa mineur = VI, pas ♯V), l'altération sur la gamme.
   */
  function romanOf(sym, k) {
    const m = /^([A-G])([#b]?)(m?)(?:\/.*)?$/.exec(String(sym || '').trim());
    if (!m) return null;
    const type = m[3] ? 'min' : 'maj';
    const root = pc(SS.LETTER_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
    const key = keyOf(k);
    const sc = SCALE[k.mode === 'minor' ? 'minor' : 'major'];
    const tries = [];
    const deg = (LETTERS.indexOf(m[1]) - LETTERS.indexOf(key.tonic[0]) + 7) % 7;
    tries.push([deg, pc(root - k.pc - sc[deg] + 6) - 6]);
    const iv = pc(root - k.pc);
    sc.forEach((s, d) => {
      if (s === iv) tries.push([d, 0]);
      if (pc(s - 1) === iv) tries.push([d, -1]);
      if (pc(s + 1) === iv) tries.push([d, 1]);
    });
    for (const [d, acc] of tries) {
      if (Math.abs(acc) > 1) continue;
      const tok = P().romanOf(d, type, acc);
      try {
        if (tok && SS.bandSong.parseChord(tok, key).rootPc === root) return tok;
      } catch (e) {
        /* chiffre suivant */
      }
    }
    return null;
  }

  /** Type de scène d'une partie d'après son nom (Pré-refrain : comme un couplet ; Solo : comme le pont). */
  function baseOfName(name) {
    const n = String(name || '').toLowerCase();
    if (/^intro/.test(n)) return 'intro';
    if (/^(outro|fin)/.test(n)) return 'outro';
    if (/^refrain/.test(n)) return 'chorus';
    if (/^(couplet|pré-refrain|pre-refrain)/.test(n)) return 'verse';
    return 'bridge';
  }

  /** Longueur de scène permise (1, 2, 4, 6, 8…) la plus proche au-dessus. */
  const barsFit = (n) => P().BARS.find((b) => b >= n) || P().BARS[P().BARS.length - 1];

  /**
   * Grille d'une partie : mesures de l'analyse → { toks, lens, doubt } pour setChords. Une grille qui se répète dans
   * la partie n'est gardée qu'une fois (la scène la rejoue) ; des mesures pareilles se suivent en une case de 2 ou 4
   * mesures ; au-delà de 8 cases, les deuxièmes accords des mesures coupées en deux sont laissés.
   */
  function gridOf(bars, max) {
    let B = bars.map((b) => b.map((c) => ({ ...c })));
    const same = (x, y) => x.length === y.length && x.every((c, i) => c.tok === y[i].tok);
    for (const p of [1, 2, 4]) {
      if (p < B.length && B.length % p === 0 && B.every((b, i) => same(b, B[i % p]))) {
        B = B.slice(0, p);
        break;
      }
    }
    const build = () => {
      const toks = [], lens = [], doubt = {};
      const push = (c, l) => {
        if (c.doubt) doubt[toks.length] = c.alts;
        toks.push(c.tok);
        lens.push(l);
      };
      for (let i = 0; i < B.length; ) {
        const b = B[i];
        if (b.length === 2) {
          push(b[0], 0.5);
          push(b[1], 0.5);
          i++;
          continue;
        }
        let run = 1;
        while (i + run < B.length && B[i + run].length === 1 && B[i + run][0].tok === b[0].tok) run++;
        for (let left = run; left > 0; ) {
          const l = [4, 2, 1].find((x) => x <= left);
          push({ ...b[0], doubt: b[0].doubt && left === run }, l);
          left -= l;
        }
        i += run;
      }
      return { toks, lens, doubt };
    };
    let g = build();
    for (let i = B.length - 1; g.toks.length > max && i >= 0; i--) {
      if (B[i].length === 2) {
        B[i] = [B[i][0]];
        g = build();
      }
    }
    return g;
  }

  /** Accords d'une partie, mesure par mesure, en chiffres romains : [[{ tok, doubt, alts }]] (alts : toks). */
  function partBars(an, part) {
    const text = String(part.text || '').split('|').map((s) => s.trim().split(/\s+/).filter(Boolean));
    const k = an.key;
    let prev = 'I';
    return text.map((syms, j) => {
      const heard = (an.bars[part.bars[0] + j] || { chords: [] }).chords;
      const out = syms.map((sym) => {
        const tok = romanOf(sym, k) || prev;
        prev = tok;
        // doute et autres lectures : ceux de la première fois que la partie passe, si l'accord y est le même
        const h = heard.find((c) => romanOf(c.sym, k) === tok);
        const alts = [tok];
        let doubt = false;
        if (h) {
          doubt = !!h.doubt;
          (h.alts || []).forEach((a) => {
            const t = romanOf(a, k);
            if (t && !alts.includes(t)) alts.push(t);
          });
        } else {
          doubt = true; // la partie, d'une fois à l'autre, ne s'entend pas pareil
          heard.forEach((c) => {
            const t = romanOf(c.sym, k);
            if (t && !alts.includes(t)) alts.push(t);
          });
        }
        return { tok, doubt: doubt && alts.length > 1, alts: alts.slice(0, 4) };
      });
      // deux fois le même accord dans la mesure : un seul
      return out.length === 2 && out[0].tok === out[1].tok ? [{ ...out[0], doubt: out[0].doubt || out[1].doubt }] : out.slice(0, 2);
    });
  }

  /** Nom du morceau d'après le fichier (« train-de-nuit.mp3 » → « Train de nuit »). */
  function titleOf(file) {
    const s = String(file || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    return s ? s[0].toUpperCase() + s.slice(1) : 'Reprise';
  }

  /**
   * Recette du téléphone pour une analyse (SS.audioChords.analyze) jouée dans un style (Pop rock, Dance, Latino).
   * o = { name (nom du fichier), src ({ key, name } du MP3 dans « Mes sons »), meta (scènes en plus) }.
   */
  function recipeOf(an, styleId, o = {}) {
    const p = P();
    const r = p.fresh(styleId);
    r.tempo = Math.round(Math.min(p.TEMPO_MAX, Math.max(p.TEMPO_MIN, an.bpm)));
    r.tonic = an.key.pc;
    r.mode = an.key.mode === 'minor' ? 'minor' : 'major';
    r.scenes = [];
    r.parts = {};
    r.edits = {};
    const ids = an.parts.map(() => null);
    const used = new Set();
    an.parts.forEach((part, i) => {
      const b = baseOfName(part.name);
      let id = b;
      for (let n = 2; used.has(id) && n <= 24; n++) id = b + n;
      if (used.has(id)) return;
      used.add(id);
      ids[i] = id;
    });
    const cover = { name: titleOf(o.name), spans: {}, doubt: {} };
    if (o.src && o.src.key) cover.src = { key: o.src.key, name: String(o.src.name || o.name || '').slice(0, 80) };
    // l'ordre des parties ; ×n au plus 8, et 24 scènes au plus
    const reps = [];
    an.order.forEach((x) => {
      const id = ids[x.part];
      if (!id) return;
      for (let n = x.n; n > 0 && r.scenes.length < 24; n -= p.REPS_MAX) {
        r.scenes.push(id);
        reps.push(Math.min(p.REPS_MAX, n));
      }
    });
    if (!r.scenes.length) return null;
    if (reps.some((n) => n > 1)) r.reps = reps;
    // couleur et nom des scènes « dupliquées » (Couplet 2, Pré-refrain…)
    let k = 0;
    an.parts.forEach((part, i) => {
      const id = ids[i];
      if (!id) return;
      const t = {};
      if (id !== p.baseOf(id)) t.color = p.COPY_COLORS[k++ % p.COPY_COLORS.length];
      if (r.scenes.includes(id)) {
        r.types = r.types || {};
        r.types[id] = t;
        if (!/^outro$/i.test(part.name)) p.renameScene(r, id, part.name); // garde le nom s'il diffère de « Couplet 2 »…
      }
      const n = part.bars[1] - part.bars[0];
      p.setBars(r, id, barsFit(n));
      const g = gridOf(partBars(an, part), Math.min(p.CHORDS_MAX, p.barsOf(id, r)));
      p.setChords(r, id, g.toks, g.lens);
      const kept = (r.chords && r.chords[id]) || [];
      const d = {};
      Object.entries(g.doubt).forEach(([s, alts]) => {
        if (+s < kept.length && alts.length > 1) d[s] = alts;
      });
      if (Object.keys(d).length) cover.doubt[id] = d;
      const b0 = an.bars[part.bars[0]], b1 = an.bars[part.bars[1] - 1];
      if (b0 && b1) cover.spans[id] = [Math.round(b0.t0 * 1000) / 1000, Math.round(b1.t1 * 1000) / 1000];
    });
    if (r.types) Object.keys(r.types).forEach((x) => !Object.keys(r.types[x]).length && delete r.types[x]);
    if (r.types && !Object.keys(r.types).length) delete r.types;
    if (!Object.keys(cover.doubt).length) delete cover.doubt;
    r.cover = cover;
    return r;
  }

  /** Ce que l'analyse a trouvé, en une ligne. */
  function summary(an) {
    const key = { tonic: an.key.pc, mode: an.key.mode === 'minor' ? 'minor' : 'major' };
    const names = [];
    an.parts.forEach((p) => !names.includes(p.name) && names.push(p.name));
    return `${Math.round(an.bpm)} BPM · ${P().keyLabel(key)} · ${names.join(', ')}`;
  }

  /** Cases encore douteuses d'une scène : { [case]: [lectures…] } (l'accord de la case est l'une d'elles). */
  function doubts(r, sc) {
    const d = r && r.cover && r.cover.doubt && r.cover.doubt[sc];
    const own = r && r.chords && r.chords[sc];
    if (!d || !own) return {};
    const from = (r.chordMode && r.chordMode[sc]) || r.mode; // accords entendus, lus dans le mode de la chanson
    const out = {};
    Object.entries(d).forEach(([i, alts]) => {
      if (alts.includes(own[+i])) out[i] = alts.map((t) => SS.phoneKey.convert(t, from, r.mode));
    });
    return out;
  }
  /** La case i de la scène a été vérifiée (gardée) : elle n'est plus douteuse. */
  function settle(r, sc, i) {
    const d = r.cover && r.cover.doubt && r.cover.doubt[sc];
    if (!d || !(i in d)) return false;
    delete d[i];
    if (!Object.keys(d).length) delete r.cover.doubt[sc];
    if (!Object.keys(r.cover.doubt).length) delete r.cover.doubt;
    return true;
  }

  /** recipe.cover lu d'un fichier : seulement des champs connus, pour des scènes de la chanson ; null sinon. */
  function cleanCover(c, scenes) {
    if (!c || typeof c !== 'object') return null;
    const has = (sc) => Array.isArray(scenes) && scenes.includes(sc);
    const out = { name: String(c.name || 'Reprise').slice(0, 60), spans: {} };
    if (c.src && typeof c.src.key === 'string' && /^[0-9a-f]{8,64}$/.test(c.src.key)) out.src = { key: c.src.key, name: String(c.src.name || '').slice(0, 80) };
    Object.entries((c.spans && typeof c.spans === 'object' && c.spans) || {}).forEach(([sc, s]) => {
      if (has(sc) && Array.isArray(s) && s.length === 2 && s.every(Number.isFinite) && s[0] >= 0 && s[1] > s[0]) out.spans[sc] = [s[0], s[1]];
    });
    const doubt = {};
    Object.entries((c.doubt && typeof c.doubt === 'object' && c.doubt) || {}).forEach(([sc, row]) => {
      if (!has(sc) || !row || typeof row !== 'object') return;
      Object.entries(row).forEach(([i, alts]) => {
        if (!/^\d+$/.test(i) || !Array.isArray(alts)) return;
        const a = alts.filter((t) => typeof t === 'string' && P().validRoman(t)).slice(0, 4);
        if (a.length > 1) (doubt[sc] = doubt[sc] || {})[i] = a;
      });
    });
    if (Object.keys(doubt).length) out.doubt = doubt;
    return out;
  }

  /** Passage du MP3 qu'une scène reprend : { src, t0, t1 }, ou null (pas une reprise, ou scène ajoutée ensuite). */
  function spanOf(r, sc) {
    const c = r && r.cover;
    const s = c && c.src && c.spans && c.spans[sc];
    return s ? { src: { lib: 'user', key: c.src.key, name: c.src.name }, t0: s[0], t1: s[1] } : null;
  }

  /** Forme d'onde d'un passage : n maxima (0..1, le plus fort à 1). */
  function peaksOf(data, sr, t0, t1, n = 120) {
    const a = Math.max(0, Math.floor(t0 * sr)), z = Math.min(data.length, Math.ceil(t1 * sr));
    const out = new Float32Array(n);
    const per = Math.max(1, (z - a) / n);
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let j = Math.floor(a + i * per), e = Math.min(z, Math.floor(a + (i + 1) * per)); j < e; j += 4) m = Math.max(m, Math.abs(data[j]));
      out[i] = m;
    }
    const top = Math.max(...out) || 1;
    return out.map((v) => v / top);
  }

  return { recipeOf, summary, romanOf, titleOf, gridOf, partBars, doubts, settle, cleanCover, spanOf, peaksOf, baseOfName };
})();
