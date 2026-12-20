/*
 * Session jam (menu principal → Session jam…) : la partie sans DOM. On joue des accords au clavier, un groupe virtuel
 * (batterie, basse, nappe, clavier) les suit en direct. L'interface et le moteur sont dans js/jampanel.js.
 *
 * Expose SS.jam :
 *   strike(held, now)        notes frappées ensemble (à moins de STRIKE_MS) parmi les notes tenues : ce qui fait un accord
 *   detect(notes, opts)      accord joué → { rootPc, type, bassPc } ou null (un doigt : l'accord de la tonalité sur cette note)
 *   name(chord, key?)        « Am », « B♭ », « C/E » (symboles comme on les tape ; épelé dans la tonalité si key)
 *   guessKey(chords)         tonalité devinée des accords joués → { tonic, mode } (format de js/harmony.js)
 *   roman(chord, key)        chiffre romain lisible par la recette du téléphone (js/phonesong.js), ou null
 *   notesOfName('C/E')       notes d'un accord écrit (outil de Claude)
 *   when(quant, heard)       quand le groupe change d'accord : 'now' | 'beat' | 'bar'
 *   retrigger(events, step)  la mesure d'une piste à partir du pas `step` (notes en cours rejouées à ce pas)
 *   bars(take), phrases(bars), plan(take)   prise → mesures → phrases de 4 → scènes de la chanson
 *   recipe(base, take, opts) recette de la chanson (scènes, accords, parties) ; userEvents(take, from, n) : ta partie
 *   histPush, histChange, gridOf, gridOfChords, barName   grille qui tourne seule (mesures jouées, grilles toutes faites)
 *   PARTS                    parties choisies en jouant (Couplet, Refrain, Pont, Intro) ; take.sections → scènes nommées
 *   advice(key, played)      accords conseillés après le dernier joué : { strong, weak } (degrés 0-6) et la fin d'une grille connue
 * Utilisé par js/jampanel.js et les tests (tests/jam.test.js).
 */
window.SS = window.SS || {};
SS.jam = (() => {
  const pcOf = (m) => ((m % 12) + 12) % 12;
  const STRIKE_MS = 90; // notes frappées à moins de 90 ms l'une de l'autre : un même accord (accord égrené compris)
  const SPLIT = 7; // basse jouée à part : au moins une quinte sous la note suivante

  /**
   * Notes qui forment le dernier accord frappé : held = Map(note → { at: ms }). Les notes tenues depuis plus longtemps
   * (main gauche qui garde son accord pendant que la droite joue une mélodie) n'en font pas partie.
   */
  function strike(held, now) {
    const list = [...held.entries()].sort((a, b) => b[1].at - a[1].at);
    if (!list.length) return [];
    const last = list[0][1].at;
    if (now != null && now - last > 1000) return [];
    return list.filter(([, v]) => last - v.at <= STRIKE_MS).map(([n]) => n).sort((a, b) => a - b);
  }

  // types que la recette sait jouer (js/phonesong.js, SUFFIX_OF) ; les autres sont rapprochés
  const NEAR = { aug: 'maj', 5: 'maj', '7b9': '7', '7sus4': 'sus4', '7no3': '7', '5add9': 'sus2', add4: 'maj', madd4: 'min', mmaj7: 'min', madd11: 'min', maj7s11: 'maj7', '6sus2': 'sus2' };
  const playable = (type) => NEAR[type] || type;
  const TRIADS = { major: ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'], minor: ['min', 'dim', 'maj', 'min', 'min', 'maj', 'maj'] };

  /**
   * Accord joué. notes : notes MIDI (au moins deux), ou une seule avec opts.oneFinger (l'accord de la gamme de opts.key
   * sur cette note). La basse ne compte que jouée à part (main gauche une quinte sous le reste) : sinon l'accord est
   * nommé sans renversement, le groupe joue sa fondamentale.
   */
  function detect(notes, opts = {}) {
    const s = [...new Set(notes || [])].sort((a, b) => a - b);
    if (!s.length) return null;
    const pcs = [...new Set(s.map(pcOf))];
    if (pcs.length === 1) {
      if (!opts.oneFinger || s.length > 1) return s.length > 1 ? { rootPc: pcs[0], type: 'maj', bassPc: pcs[0], power: true } : null;
      const key = opts.key || { tonic: 'C', mode: 'major' };
      const sc = SS.harmony.scale(key);
      const deg = sc.findIndex((d) => d.pc === pcs[0]);
      return { rootPc: pcs[0], type: deg < 0 ? 'maj' : TRIADS[key.mode === 'minor' ? 'minor' : 'major'][deg], bassPc: pcs[0], one: true };
    }
    const apart = s.length >= 3 && s[1] - s[0] >= SPLIT;
    // deux notes : quinte = accord sans tierce, tierce = majeur ou mineur sur la note grave
    if (pcs.length === 2) {
      const lo = pcOf(s[0]);
      const iv = pcOf(pcs.find((p) => p !== lo) - lo);
      if (iv === 7) return { rootPc: lo, type: 'maj', bassPc: lo, power: true };
      if (iv === 5) return { rootPc: pcOf(lo + 5), type: 'maj', bassPc: pcOf(lo + 5), power: true };
      if (iv === 3 || iv === 4) return { rootPc: lo, type: iv === 3 ? 'min' : 'maj', bassPc: lo };
      if (iv === 8 || iv === 9) return { rootPc: pcOf(lo + iv), type: iv === 8 ? 'maj' : 'min', bassPc: pcOf(lo + iv) };
      return null;
    }
    const id = SS.harmony.identify(s) || best(s);
    if (!id) return null;
    const lowPc = pcOf(s[0]);
    return { rootPc: id.rootPc, type: id.type, bassPc: apart && lowPc !== id.rootPc ? lowPc : id.rootPc };
  }
  // accord incomplet ou chargé : le modèle qui couvre le plus de notes (fondamentale grave préférée)
  function best(s) {
    const pcs = [...new Set(s.map(pcOf))];
    const lo = pcOf(s[0]);
    let out = null;
    let sc = -1e9;
    for (const root of [lo, ...pcs.filter((p) => p !== lo)])
      for (const c of SS.CHORDS) {
        const iv = new Set(c.iv.map(pcOf));
        const hit = pcs.filter((p) => iv.has(pcOf(p - root))).length;
        const v = hit * 2 - (iv.size - hit) - (pcs.length - hit) * 3 - (root === lo ? 0 : 0.5) - (c.ext ? 0.3 : 0);
        if (v > sc) {
          sc = v;
          out = { rootPc: root, type: c.id };
        }
      }
    return out;
  }

  const same = (a, b) => !!a && !!b && a.rootPc === b.rootPc && a.type === b.type && a.bassPc === b.bassPc;
  const DEFAULT_KEY = { tonic: 'C', mode: 'major' };
  /**
   * Nom d'un accord comme on le tape : « Am », « B♭ », « C/E ». Sans tonalité : C♯, E♭, F♯, A♭, B♭ ; avec key, épelé
   * dans la tonalité (D♭ en La♭ majeur, C♯ en La majeur).
   */
  function name(c, key) {
    if (!c) return '';
    if (key && SS.harmony.valid(key)) return SS.harmony.chordName(key, { rootPc: c.rootPc, type: c.type, bassPc: c.bassPc ?? c.rootPc });
    const suffix = SS.harmony.chordName(DEFAULT_KEY, { rootPc: 0, type: c.type, bassPc: 0 }).slice(1); // suffixe de js/harmony.js
    const bass = c.bassPc ?? c.rootPc;
    return SS.CHORD_ROOTS[c.rootPc] + suffix + (bass !== c.rootPc ? '/' + SS.CHORD_ROOTS[bass] : '');
  }
  const notesOf = (c) => (SS.CHORDS.find((x) => x.id === c.type) || SS.CHORDS[0]).iv.map((i) => pcOf(c.rootPc + i));

  /**
   * Tonalité devinée des accords joués (les derniers comptent plus) : la gamme majeure qui couvre le mieux leurs notes,
   * puis majeur ou relatif mineur selon l'accord sur lequel on revient le plus (et le premier joué).
   */
  function guessKey(chords) {
    const list = (chords || []).slice(-16);
    if (!list.length) return null;
    const w = new Array(12).fill(0);
    list.forEach((c, i) => {
      const k = 1 + i / list.length;
      notesOf(c).forEach((p) => (w[p] += k));
      w[c.rootPc] += k;
    });
    const MAJ = [0, 2, 4, 5, 7, 9, 11];
    let tonic = 0;
    let bv = -1e9;
    for (let t = 0; t < 12; t++) {
      const v = w.reduce((a, x, p) => a + (MAJ.includes(pcOf(p - t)) ? x : -1.5 * x), 0) + (w[t] + w[pcOf(t + 7)]) * 0.15;
      if (v > bv) {
        bv = v;
        tonic = t;
      }
    }
    // tonique majeure ou relatif mineur : l'accord le plus présent (le premier compte double)
    const rel = pcOf(tonic + 9);
    const score = (pc, minor) => list.reduce((a, c, i) => a + (c.rootPc === pc && /^(min|m7|m9|m6|madd9)$/.test(c.type) === minor ? (i === 0 ? 2 : 1) : 0), 0);
    const minor = score(rel, true) > score(tonic, false);
    const t = minor ? rel : tonic;
    return { tonic: SS.TONIC_NAMES[minor ? 'minor' : 'major'][t], mode: minor ? 'minor' : 'major' };
  }

  /** Chiffre romain d'un accord dans la tonalité (degré de la gamme, altéré si besoin), lisible par js/phonesong.js. */
  function roman(c, key = DEFAULT_KEY) {
    if (!c || !SS.phoneSong) return null;
    const sc = SS.harmony.scale(key);
    let deg = sc.findIndex((d) => d.pc === c.rootPc);
    let acc = 0;
    if (deg < 0) {
      deg = sc.findIndex((d) => d.pc === pcOf(c.rootPc + 1));
      acc = -1;
      if (deg < 0) {
        deg = sc.findIndex((d) => d.pc === pcOf(c.rootPc - 1));
        acc = 1;
      }
    }
    const tok = SS.phoneSong.romanOf(deg, playable(c.type), acc) || SS.phoneSong.romanOf(deg, /^(min|m)/.test(c.type) ? 'min' : 'maj', acc);
    return tok && SS.phoneSong.validRoman(tok) ? tok : null;
  }

  /**
   * Quand le groupe passe au nouvel accord. quant : 'now' | 'beat' | 'bar' (réglage « Changement ») ; heard : position
   * entendue en pas (null à l'arrêt). Un accord joué juste après le temps (moins d'un pas et demi) part tout de suite :
   * le temps est déjà programmé, attendre le suivant ferait entendre l'ancien accord tout un temps.
   */
  function when(quant, heard, beat = 4, bar = 16) {
    if (quant === 'now' || heard == null) return 'now';
    const unit = quant === 'bar' ? bar : beat;
    const into = ((heard % unit) + unit) % unit;
    if (into < 1.5) return 'now';
    return quant === 'bar' ? 'bar' : 'beat';
  }

  /**
   * La mesure d'une piste instrument à partir du pas `step` : ses notes après ce pas, et celles qui le couvrent rejouées
   * à ce pas (une nappe tenue change d'accord au milieu de la mesure). Les pas d'avant ne sont plus joués.
   */
  function retrigger(events, step) {
    if (!step) return events;
    const out = [];
    (events || []).forEach((e) => {
      if (e.step >= step) out.push(e);
      else if (e.step + e.len > step) out.push({ ...e, step, len: e.step + e.len - step, shift: 0 });
    });
    return out;
  }

  /* ---------------- Prise → chanson ----------------
   * take = { start (pas absolu du début, sur une mesure), end (pas absolu de la fin), spb (pas par mesure), beat,
   *          changes: [{ abs, chord }] (accord entendu à partir de abs), energy: [{ abs, e }], notes: [{ s, e, midi, vel }],
   *          key (tonalité choisie dans la fenêtre ; sinon devinée des accords) }
   */
  /** Accords de chaque mesure : ceux qui durent au moins deux temps (sinon le plus long), dans l'ordre. */
  function bars(take) {
    const { start, end, spb = 16, beat = 4 } = take;
    const n = Math.max(0, Math.ceil((end - start) / spb - 0.25)); // une mesure à peine commencée ne compte pas
    const ch = [...(take.changes || [])].sort((a, b) => a.abs - b.abs);
    const at = (abs) => {
      let c = null;
      for (const x of ch) if (x.abs <= abs + 0.01) c = x.chord;
      return c;
    };
    const out = [];
    for (let b = 0; b < n; b++) {
      const segs = [];
      for (let t = 0; t < spb / beat; t++) {
        const c = at(start + b * spb + t * beat);
        const l = segs[segs.length - 1];
        if (l && same(l.c, c)) l.k++;
        else segs.push({ c, k: 1 });
      }
      let keep = segs.filter((x) => x.k >= 2 && x.c);
      if (!keep.length) keep = [segs.filter((x) => x.c).sort((a, b2) => b2.k - a.k)[0]].filter(Boolean);
      keep = keep.filter((x, i) => !i || !same(x.c, keep[i - 1].c)).slice(0, 2);
      const chords = keep.map((x) => x.c);
      out.push({ chords, names: chords.map((c) => name(c)), energy: energyAt(take, start + b * spb + spb / 2) });
    }
    return out;
  }
  function energyAt(take, abs) {
    let e = 1;
    for (const x of take.energy || []) if (x.abs <= abs) e = x.e;
    return e;
  }

  /** Mesures rangées par phrases de 4 ; une phrase qui revient a la même clé (même scène). */
  function phrases(bs, size = 4) {
    const out = [];
    for (let i = 0; i < bs.length; i += size) {
      const list = bs.slice(i, i + size);
      out.push({ from: i, bars: list, key: list.map((b) => b.names.join(' ') || '—').join(' | ') });
    }
    return out;
  }

  const TYPES = ['verse', 'chorus', 'bridge', 'intro', 'outro'];
  const LETTERS = ['Couplet', 'Refrain', 'Pont', 'Partie D', 'Partie E'];
  const MAX_SCENES = 24;
  /**
   * Plan de la chanson : une scène par phrase jouée (ta partie y est gardée telle quelle). Les phrases qui reviennent
   * prennent le nom et les accords de la première (Couplet, Couplet 2…). → { key, scenes: [{ type, base, name, bars, phrase }] }
   */
  /** Parties qu'on choisit en jouant (Couplet, Refrain, ＋ Pont, Intro) : id = type de scène, énergie de départ. */
  const PARTS = [
    { id: 'verse', name: 'Couplet', energy: '1' },
    { id: 'chorus', name: 'Refrain', energy: '2' },
    { id: 'bridge', name: 'Pont', energy: '1' },
    { id: 'intro', name: 'Intro', energy: '0' },
  ];
  /**
   * Plan d'une prise où l'on a touché des parties (take.sections = [{ abs, id }]) : chaque passage dans une partie donne
   * ses scènes (par 4 mesures), nommées comme elle (Couplet, Refrain, Couplet 2…).
   */
  function planParts(take, key) {
    const bs = bars(take);
    const secs = [...take.sections].sort((a, b) => a.abs - b.abs);
    const spb = take.spb || 16;
    const idAt = (i) => {
      let id = secs[0].id;
      for (const x of secs) if (x.abs <= take.start + i * spb + spb / 2) id = x.id;
      return id;
    };
    // passages dans une même partie
    const segs = [];
    bs.forEach((b, i) => {
      const id = idAt(i);
      const l = segs[segs.length - 1];
      if (l && l.id === id) l.bars.push(b);
      else segs.push({ id, from: i, bars: [b] });
    });
    // 1re mesure d'une partie où l'accord d'avant continue (le nouvel accord vient à la mesure suivante) : elle reste
    // avec la partie d'avant s'il y a la place, sinon elle est laissée de côté (pas de scène d'une seule mesure)
    segs.forEach((g, i) => {
      const prev = segs[i - 1];
      if (!prev || g.bars.length % 4 !== 1 || g.bars.length < 2) return;
      const last = prev.bars[prev.bars.length - 1];
      if (last.names.join(' ') !== g.bars[0].names.join(' ')) return;
      const b = g.bars.shift();
      g.from++;
      if (prev.bars.length % 4) prev.bars.push(b);
    });
    // scènes de 4 mesures au plus
    const runs = [];
    segs.forEach((g) => {
      for (let k = 0; k < g.bars.length; k += 4) runs.push({ id: g.id, from: g.from + k, bars: g.bars.slice(k, k + 4) });
    });
    const distinct = [];
    const num = {};
    const scenes = runs.slice(0, MAX_SCENES).map((r) => {
      if (!distinct.includes(r.id)) distinct.push(r.id);
      const part = PARTS.find((x) => x.id === r.id) || PARTS[0];
      const n = (num[r.id] = (num[r.id] || 0) + 1);
      const phrase = { from: r.from, bars: r.bars, key: r.bars.map((b) => b.names.join(' ') || '—').join(' | ') };
      return { type: n === 1 ? part.id : part.id + n, base: part.id, k: distinct.indexOf(r.id), name: n === 1 ? part.name : `${part.name} ${n}`, bars: r.bars.length, phrase };
    });
    // une dernière mesure seule (le coup de Finir) : la fin du morceau
    const end = scenes[scenes.length - 1];
    if (scenes.length > 1 && end.bars === 1) Object.assign(end, { type: 'outro', base: 'outro', name: 'Fin' });
    return { key, scenes, distinct: distinct.length };
  }
  function plan(take) {
    const key = take.key || guessKey((take.changes || []).map((x) => x.chord).filter(Boolean)) || DEFAULT_KEY;
    if (take.sections && new Set(take.sections.map((x) => x.id)).size > 1) return planParts(take, key); // parties touchées en jouant
    const ph = phrases(bars(take)).slice(0, MAX_SCENES);
    const distinct = [];
    const count = {}; // fois où la phrase est déjà venue
    const num = {}; // dernier numéro pris par type de scène (verse, verse2, verse3…)
    const scenes = ph.map((p) => {
      let k = distinct.indexOf(p.key);
      if (k < 0) {
        distinct.push(p.key);
        k = distinct.length - 1;
      }
      const base = TYPES[k % TYPES.length];
      const n = (count[k] = (count[k] || 0) + 1);
      const m = (num[base] = (num[base] || 0) + 1);
      const label = k < LETTERS.length ? LETTERS[k] : `Partie ${String.fromCharCode(65 + Math.min(k, 25))}`;
      return { type: m === 1 ? base : base + m, base, k, name: n === 1 ? label : `${label} ${n}`, bars: p.bars.length, phrase: p };
    });
    // une dernière phrase courte jouée une seule fois : la fin du morceau
    const last = scenes[scenes.length - 1];
    if (scenes.length > 1 && last.bars < 4 && scenes.filter((x) => x.k === last.k).length === 1 && !num.outro) Object.assign(last, { type: 'outro', base: 'outro', name: 'Fin' });
    return { key, scenes, distinct: distinct.length };
  }
  /** Résumé pour l'écran : scènes qui se suivent à l'identique regroupées (« Couplet ×2 »). */
  function summary(pl) {
    const out = [];
    pl.scenes.forEach((s) => {
      const l = out[out.length - 1];
      if (l && l.k === s.k) l.n++;
      else out.push({ k: s.k, name: s.name.replace(/ \d+$/, ''), n: 1, chords: [...new Set(s.phrase.bars.flatMap((b) => b.names))] });
    });
    return out;
  }

  /** Sons de l'Arpège, par famille : [famille, [[jeton, nom], …]] (synthés intégrés et échantillons, pas de Juno-106 : trop lourd en direct). */
  const ARP_SOUNDS = [
    ['Synthés d’arpège', [['syn_arp80', 'Arpège années 80'], ['syn_blarp', 'Arpège nocturne'], ['syn_outrunarp', 'Arpège Outrun'], ['syn_arptrance', 'Arpège trance'], ['syn_arpcrystal', 'Arpège cristal'], ['syn_arpacid', 'Arpège acide'], ['syn_arpberlin', 'Séquence berlinoise'], ['syn_chase', 'Séquence disco pulsée']]],
    ['Plucks', [['syn_pluck', 'Pluck'], ['syn_swpluck', 'Pluck synthwave'], ['syn_blpluck', 'Pluck en contre-chant'], ['syn_faded', 'Pluck doux pop'], ['syn_firestone', 'Pluck tropical']]],
    ['Cloches et mallets', [['vcsl_vibraphone_soft', 'Vibraphone doux'], ['vsco_glockenspiel', 'Glockenspiel'], ['libre_celesta', 'Célesta'], ['vsco_marimba', 'Marimba'], ['vcsl_handchimes', 'Cloches à main']]],
    ['Cordes pincées', [['vsco_harp', 'Harpe de concert'], ['syn_synharp', 'Harpe synthé']]],
  ];
  /** Son de l'Arpège au départ, selon le style. */
  const ARP_FIRST = { pop: 'syn_arp80', dance: 'syn_arptrance', latin: 'syn_firestone', ambient: 'libre_celesta', rock: 'syn_pluck', ballade: 'vsco_harp', soul: 'vcsl_vibraphone_soft', funk: 'syn_swpluck', reggae: 'vsco_marimba', synthwave: 'syn_outrunarp', reggaeton: 'syn_pluck', techno: 'syn_arptrance', dnb: 'syn_pluck', hiphop: 'vcsl_vibraphone_soft', orchestre: 'vsco_glockenspiel' };
  /** Son de l'Arpège : celui choisi s'il est dans la liste, sinon celui du style. */
  function arpSound(style, picked) {
    const all = ARP_SOUNDS.flatMap(([, l]) => l.map(([t]) => t));
    return all.includes(picked) ? picked : ARP_FIRST[style] || all[0];
  }

  /** Type de scène du plan joué selon l'énergie (0 Douce, 1 Normale, 2 Forte) : la batterie suit celle de ce type. */
  const ENERGY_SCENE = ['intro', 'verse', 'chorus'];
  /** Calme : les notes des musiciens jouent moins fort (×), la batterie aussi. */
  const CALM_VEL = 0.7;
  /** Parties candidates du Calme, dans l'ordre de préférence à densité égale. */
  const CALM_SCENES = ['outro', 'bridge', 'intro', 'verse'];
  /** Calme : parties tenues essayées en plus, quand le style les a (basse en rondes, qui respire ou bossa ; nappe et clavier tenus). */
  const CALM_EXTRA = { bass: ['whole', 'dc_respire', 'bossa'], pad: ['sustain'], keys: ['sustain'] };
  const calmCache = new Map();
  /**
   * Calme : pour chaque musicien, la partie la plus clairsemée (le moins d'attaques sur une mesure) parmi celles que le
   * style lui donne en Fin, Pont, Intro et Couplet ; il joue toujours (jamais « Ne joue pas » si une partie existe).
   * → { [musicien]: motif }
   */
  function calmParts(r, mus) {
    const P = SS.phoneSong;
    const key = JSON.stringify([r.style, r.meter || '', mus, mus.map((mu) => r.mus && r.mus[mu] && [r.mus[mu].tok, r.mus[mu].snd])]);
    if (calmCache.has(key)) return calmCache.get(key);
    const cands = {};
    mus.forEach((mu) => {
      if (mu === 'drums') return;
      const ok = P.motifs(mu, r);
      const ids = [...new Set(CALM_SCENES.map((sc) => P.planPart(mu, sc, r).id).concat(CALM_EXTRA[mu] || []).filter((id) => id && ok.includes(id)))];
      if (ids.length) cands[mu] = ids;
    });
    const n = Math.max(0, ...Object.values(cands).map((l) => l.length));
    const hits = {}; // musicien → nombre d'attaques de chaque candidate
    for (let k = 0; k < n; k++) {
      const x = JSON.parse(JSON.stringify(r));
      x.scenes = ['verse'];
      x.parts = {};
      Object.keys(cands).forEach((mu) => x.mus && x.mus[mu] && (x.mus[mu].on = true));
      P.setBars(x, 'verse', 1);
      P.setChords(x, 'verse', ['I'], [1]);
      Object.entries(cands).forEach(([mu, l]) => P.setPart(x, mu, 'verse', l[Math.min(k, l.length - 1)]));
      const pj = P.build(P.clean(x));
      (pj ? pj.tracks : []).forEach((t) => {
        const mu = P.playerOfTrack(t);
        if (!cands[mu] || k >= cands[mu].length) return;
        (hits[mu] = hits[mu] || [])[k] = (t.events || []).length;
      });
    }
    const out = {};
    Object.entries(cands).forEach(([mu, l]) => {
      const h = hits[mu] || [];
      let best = 0;
      l.forEach((_, i) => h[i] != null && (h[best] == null || h[i] < h[best]) && (best = i));
      out[mu] = l[best];
    });
    if (calmCache.size > 50) calmCache.clear();
    calmCache.set(key, out);
    return out;
  }
  /**
   * Parties jouées selon l'énergie : en Normal, basse, nappe, clavier, guitariste jouent celles du Couplet, en Énergique
   * celles du Refrain, en Calme les plus clairsemées du style (calmParts) ; la batterie suit le type de scène
   * (ENERGY_SCENE), sauf motif choisi dans sa carte. Un choix fait dans une carte l'emporte.
   * → { [musicien]: motif | 'off' } (la batterie n'y est que choisie)
   */
  function partsFor(r, energy, mus, chosen = {}) {
    const P = SS.phoneSong;
    const out = {};
    const calm = energy === 0 ? calmParts(r, mus.filter((mu) => !chosen[mu])) : {};
    mus.forEach((mu) => {
      if (chosen[mu]) return (out[mu] = chosen[mu]);
      if (mu === 'drums') return;
      out[mu] = calm[mu] || P.planPart(mu, energy === 2 ? 'chorus' : 'verse', r).id || 'off';
    });
    return out;
  }

  /** Bornes d'une liste de grilles (BARS de js/phonesong.js) : 3 mesures deviennent 4 (le dernier accord tenu). */
  const fitBars = (n) => (n <= 1 ? 1 : n <= 2 ? 2 : 4);

  /**
   * Recette de la chanson (js/phonesong.js) d'après la prise. base : recette de la jam (style, sons, musiciens) ;
   * opts : { chosen: motifs choisis par musicien, mus: musiciens du groupe }. → { recipe, plan }
   */
  function recipe(base, take, opts = {}) {
    const P = SS.phoneSong;
    const pl = plan(take);
    const key = pl.key;
    const r = JSON.parse(JSON.stringify(base));
    const tonics = key.mode === 'minor' ? SS.TONIC_NAMES.minor : SS.TONIC_NAMES.major;
    r.tonic = Math.max(0, tonics.indexOf(key.tonic));
    r.mode = key.mode;
    r.scenes = pl.scenes.map((s) => s.type);
    ['parts', 'edits', 'chords', 'chordLen', 'bars', 'types', 'reps', 'breaks', 'flanger'].forEach((k) => delete r[k]);
    const mus = opts.mus || ['drums', 'bass', 'pad', 'keys'];
    pl.scenes.forEach((s) => {
      const bs = s.phrase.bars;
      const toks = [];
      const lens = [];
      const nb = fitBars(bs.length);
      for (let i = 0; i < nb; i++) {
        const b = bs[Math.min(i, bs.length - 1)];
        const cs = b.chords.length ? b.chords : toks.length ? [null] : [];
        cs.forEach((c) => {
          const tok = c ? roman(c, key) : toks[toks.length - 1];
          toks.push(tok || toks[toks.length - 1] || 'I');
          lens.push(cs.length === 2 ? 0.5 : 1);
        });
        if (!cs.length) {
          toks.push(toks[toks.length - 1] || 'I');
          lens.push(1);
        }
      }
      P.setBars(r, s.type, nb);
      P.setChords(r, s.type, toks, lens);
      // énergie de la phrase : la plus fréquente de ses mesures
      const es = [0, 0, 0];
      bs.forEach((b) => es[b.energy]++);
      const e = es.indexOf(Math.max(...es));
      const parts = partsFor(r, e, mus, opts.chosen || {});
      Object.entries(parts).forEach(([mu, v]) => P.setPart(r, mu, s.type, v));
      if (s.type !== s.base || s.name !== P.sceneType(s.type, r).label) {
        r.types = r.types || {};
        r.types[s.type] = { ...(r.types[s.type] || {}), name: P.cleanName(s.name) };
      }
    });
    return { recipe: r, plan: pl };
  }

  /**
   * Ta partie dans une scène : notes de la prise entre les pas absolus `from` et `from + n`, au format de track.events
   * (pas, durée, décalage fin gardé : le jeu reste tel quel).
   */
  function userEvents(take, from, n) {
    const max = SS.SHIFT_MAX || 0.45;
    const groups = new Map();
    (take.notes || []).forEach((x) => {
      const s = x.s - from;
      if (s < -0.5 || s >= n - 0.5) return;
      const step = Math.max(0, Math.round(s));
      const shift = Math.round(Math.max(-max, Math.min(max, s - step)) * 100) / 100;
      const len = Math.max(1, Math.min(n - step, Math.round((x.e ?? x.s + 1) - x.s)));
      const vel = Math.round(Math.max(0.05, Math.min(1, x.vel)) * 100) / 100;
      const k = `${step}|${len}|${vel}|${shift}`;
      if (!groups.has(k)) groups.set(k, { step, len, notes: [], vel, ...(shift ? { shift } : {}) });
      const g = groups.get(k);
      if (!g.notes.includes(x.midi)) g.notes.push(x.midi);
    });
    return [...groups.values()].map((g) => ({ ...g, notes: g.notes.sort((a, b) => a - b) })).sort((a, b) => a.step - b.step);
  }

  /** Notes d'un accord écrit (Am, C/E, G7, Bbmaj7, F♯m) : la main droite autour du La 3, la basse à part après « / ». */
  const SUFFIXES = { '': 'maj', M: 'maj', m: 'min', min: 'min', '-': 'min', 7: '7', maj7: 'maj7', M7: 'maj7', m7: 'm7', dim: 'dim', '°': 'dim', aug: 'aug', '+': 'aug', sus2: 'sus2', sus4: 'sus4', sus: 'sus4', add9: 'add9', 6: '6', m6: 'm6', 9: '9', m9: 'm9', 5: '5', m7b5: 'm7b5', 'ø': 'm7b5', dim7: 'dim7', '°7': 'dim7', maj9: 'maj9', '7sus4': '7sus4' };
  function notesOfName(txt) {
    const m = /^\s*([A-Ga-g])([#♯b♭]?)([^/\s]*)(?:\/([A-Ga-g])([#♯b♭]?))?\s*$/.exec(String(txt || ''));
    if (!m) return null;
    const pcOfLetter = (l, a) => pcOf({ c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[l.toLowerCase()] + (a === '#' || a === '♯' ? 1 : a ? -1 : 0));
    const type = SUFFIXES[m[3].replace('♭', 'b')];
    if (!type) return null;
    const root = 57 + pcOf(pcOfLetter(m[1], m[2]) - 9);
    const notes = SS.chordNotes(root, type).filter((n) => n < root + 13);
    if (m[4]) notes.unshift(40 + pcOf(pcOfLetter(m[4], m[5]) - 4));
    return notes;
  }

  /*
   * Grille qui tourne seule : une mesure = liste [{ at (pas dans la mesure), chord }], le 1er à at 0.
   * L'historique garde les dernières mesures jouées ; « ⟳ Faire tourner » boucle les n dernières.
   */
  const GRID_LENS = [4, 8];
  const HIST_MAX = 8;
  /** Ajoute une mesure à l'historique (accord en cours au temps 1) ; garde les HIST_MAX dernières. */
  function histPush(hist, chord) {
    if (!chord) return hist;
    hist.push([{ at: 0, chord }]);
    if (hist.length > HIST_MAX) hist.splice(0, hist.length - HIST_MAX);
    return hist;
  }
  /** Accord changé au pas `at` de la dernière mesure de l'historique. */
  function histChange(hist, at, chord) {
    const bar = hist[hist.length - 1];
    if (!bar || !chord || at <= 0) return hist;
    if (!same(bar[bar.length - 1].chord, chord)) bar.push({ at, chord });
    return hist;
  }
  /** Les n dernières mesures de l'historique, copiées : la grille à faire tourner. */
  /**
   * Les n dernières mesures. open : la dernière mesure est encore en train de jouer ; si on n'y a rien joué (l'accord
   * d'avant continue), elle est laissée de côté (Am F C G puis ⟳ pendant que G continue = Am F C G, pas F C G G).
   */
  function gridOf(hist, n, open = false) {
    let h = hist;
    const last = h[h.length - 1];
    const prev = h[h.length - 2];
    if (open && last && prev && last.length === 1 && same(last[0].chord, prev[prev.length - 1].chord)) h = h.slice(0, -1);
    return h.slice(-n).map((bar) => bar.map((x) => ({ ...x })));
  }
  /** Grille toute faite : chaque accord ({ rootPc, type }) sur `per` mesures. */
  const gridOfChords = (chords, per = 1) => chords.flatMap((c) => Array.from({ length: Math.max(1, per) }, () => [{ at: 0, chord: { rootPc: c.rootPc, type: c.type, bassPc: c.rootPc } }]));
  /** Nom court d'une mesure de grille : « F G » si deux accords. */
  const barName = (bar, key) => bar.map((x) => name(x.chord, key)).join(' ');

  /*
   * Accords conseillés : après le dernier accord joué, les degrés qui le suivent souvent (strong) ou bien aussi (weak),
   * dans la gamme majeure ou mineure naturelle de la tonalité. Et si les derniers accords sont le début d'une grille
   * toute faite (SS.harmony.progressions), l'accord qui la continue (next).
   */
  const NEXT = {
    major: [[[3, 4, 5], [1, 2]], [[4], [0, 3, 6]], [[5], [1, 3]], [[4, 0], [1, 5]], [[0, 5], [3]], [[3, 1], [2, 4]], [[0], [2, 5]]],
    minor: [[[3, 5, 6], [2, 4]], [[4], [0]], [[5, 6], [0, 3]], [[0, 4], [5, 6]], [[0], [5]], [[2, 3, 6], [0, 4]], [[0, 2, 5], [4]]],
  };
  /** Degré (0-6) d'une fondamentale dans la gamme de la tonalité, ou -1 (accord emprunté). */
  const degreeOf = (key, rootPc) => SS.harmony.scale(key).findIndex((d) => d.pc === pcOf(rootPc));
  /**
   * played : accords joués, du plus ancien au plus récent (les répétitions comptent une fois).
   * → { degree, strong: number[], weak: number[], next: { rootPc, type } | null, grid: string | null }
   */
  function advice(key, played) {
    const seq = [];
    (played || []).forEach((c) => c && !(seq.length && seq[seq.length - 1].rootPc === c.rootPc) && seq.push(c));
    const last = seq[seq.length - 1];
    const out = { degree: -1, strong: [], weak: [], next: null, grid: null };
    if (!last || !key || !SS.harmony.valid(key)) return out;
    const minor = ['minor', 'aeolian', 'harmonic', 'melodic', 'dorian', 'phrygian'].includes(key.mode);
    const d = degreeOf(key, last.rootPc);
    out.degree = d;
    if (d >= 0) [out.strong, out.weak] = NEXT[minor ? 'minor' : 'major'][d].map((x) => [...x]);
    // grille connue : les 3 (ou 2) derniers accords = le début d'une grille toute faite
    const prog = SS.harmony.progressions(key);
    for (let k = Math.min(3, seq.length); k >= 2 && !out.next; k--) {
      const tail = seq.slice(-k).map((c) => c.rootPc);
      for (const pr of prog) {
        const roots = [];
        pr.chords.forEach((c) => roots[roots.length - 1] !== c.rootPc && roots.push(c.rootPc));
        if (roots.length <= k || !tail.every((r, i) => r === roots[i])) continue;
        const c = pr.chords.find((x) => x.rootPc === roots[k]);
        out.next = { rootPc: c.rootPc, type: c.type };
        out.grid = pr.chords.map((x) => x.name).join(' ');
        break;
      }
    }
    return out;
  }

  return { CALM_VEL, calmParts, PARTS, advice, GRID_LENS, HIST_MAX, histPush, histChange, gridOf, gridOfChords, barName, ARP_SOUNDS, ARP_FIRST, arpSound, ENERGY_SCENE, STRIKE_MS, strike, notesOfName, detect, same, name, notesOf, guessKey, roman, when, retrigger, bars, phrases, plan, summary, partsFor, recipe, userEvents, playable };
})();
