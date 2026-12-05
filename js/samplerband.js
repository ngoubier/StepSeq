/*
 * Musicien « Sampler » de l'assistant (js/band.js) : une piste Échantillonneur (js/sampler.js) qui joue une boucle, et
 * son jeu scène par scène. Fonctions pures, sans DOM (tests/samplerband.test.js).
 *
 * Choix du musicien (dans le groupe, js/bandgroup.js) : ms.smp = { src, pitch?, mode? } (le son, la transposition en
 * demi-tons, mode 'tranches' : la boucle découpée, jouée par les notes).
 * Jeu d'une scène : parts[section].inst[id].smp = { jeu } ; sans réglage, le jeu ★ de la scène (starJeu, d'après son
 * énergie). Les jeux sont des recettes posées dans la piste de la scène, retouchables ensuite dans la Grille :
 *  - Filtrée, Le filtre s'ouvre, Le filtre se ferme : courbe du Filtre DJ de la piste (track.auto.filter) ;
 *  - Hachée : en Boucle, des pads d'effets en rythme (Bégaie, À l'envers, Coupure) ; en Tranches, les tranches mélangées ;
 *  - Bégaie en fin : la dernière mesure bégaie (pads d'effets Bégaie 1/8 puis 1/16 ; en Tranches, la tranche répétée) ;
 *  - Ne joue pas : effet Silence sur toute la scène (en Tranches : aucune note).
 */
window.SS = window.SS || {};
SS.samplerBand = (() => {
  const JEUX = [
    { id: 'entiere', label: 'Entière', sub: 'telle quelle' },
    { id: 'filtree', label: 'Filtrée', sub: 'passe-bas' },
    { id: 'ouvre', label: 'Le filtre s’ouvre', sub: 'montée' },
    { id: 'ferme', label: 'Le filtre se ferme', sub: 'descente' },
    { id: 'hachee', label: 'Hachée', sub: 'en morceaux' },
    { id: 'begaie', label: 'Bégaie en fin', sub: 'dernière mesure' },
    { id: 'non', label: 'Ne joue pas', sub: 'silence' },
  ];
  const JEU = Object.fromEntries(JEUX.map((j) => [j.id, j]));
  const FILTER_LOW = -0.6; // Filtre DJ d'une boucle filtrée (passe-bas, -1 … 0)
  const FILTER_SHUT = -0.85; // filtre presque fermé (début d'une ouverture, fin d'une fermeture)

  /** Boucles ★ de chaque style (sons de départ, js/depart.js), la première est proposée d'office. */
  const STAR_LOOPS = {
    funk: ['ch_disco', 'ft_disco_la', 'ft_disco_fa', 'ch_funk', 'gt_disco_octaves', 'ml_sax_disco', 'bs_disco'],
    synthwave: ['gt_arpeges_electrique', 'ml_piano_arpege', 'ch_disco_rhodes'],
    edm: ['ml_piano_house', 'ft_disco_la_filtre', 'ft_piano_fa', 'bs_house', 'ch_disco'],
    techno: ['bs_house', 'ml_piano_house', 'bt_house'],
    pop: ['gt_folk_gratte', 'gt_picking', 'ch_folk'],
    hiphop: ['ch_lofi', 'ml_rhodes_lofi', 'bt_boombap'],
    dnb: ['bt_breakbeat', 'ch_lofi'],
    latin: ['ch_bossa', 'bt_bossa', 'gt_folk_gratte'],
    soul: ['ch_soul', 'ml_rhodes_soul', 'ch_gospel'],
    ambient: ['ml_piano_arpege', 'gt_arpeges_lam'],
    cliches: ['ch_gospel', 'ch_swing_sax'],
  };
  const DEFAULT_STARS = ['ch_disco', 'ch_funk', 'ch_soul'];
  const departOf = (id) => (SS.DEPART && SS.DEPART.sons ? SS.DEPART.sons.find((s) => s.id === id) : null) || null;
  /** Boucles ★ d'un style (celles qui existent dans la bibliothèque). */
  const starLoops = (styleId) => (STAR_LOOPS[styleId] || DEFAULT_STARS).filter((id) => !SS.DEPART || departOf(id));
  /** Son de départ d'un style : { lib: 'depart', id }. */
  const defaultSrc = (styleId) => ({ lib: 'depart', id: starLoops(styleId)[0] || 'ch_disco' });
  /** Les boucles de la bibliothèque de départ (sons qui ont un tempo et des mesures), par famille. */
  function departLoops() {
    const D = SS.DEPART;
    if (!D) return [];
    return D.familles
      .map((f) => ({ id: f.id, nom: f.nom, sons: D.sons.filter((s) => s.famille === f.id && s.bpm && s.mesures) }))
      .filter((f) => f.sons.length);
  }

  /* ---------- tonalité ---------- */
  const MAJ = [0, 2, 4, 5, 7, 9, 11];
  const MIN = [0, 2, 3, 5, 7, 8, 10];
  /** « La mineur », « Mi♭ », « Ré♭ » → { pc, minor } ; null sans tonalité (ou une note seule : « Mi3 »). */
  function parseTonalite(s) {
    const m = /^(do|ré|re|mi|fa|sol|la|si)([♯#♭b]?)(\s+mineur|\s+majeur)?$/i.exec(String(s || '').trim());
    if (!m) return null;
    const pc = (SS.LETTER_PC[SS.FR_LETTER[m[1].toLowerCase()]] + (/[♯#]/.test(m[2]) ? 1 : /[♭b]/.test(m[2]) ? 11 : 0)) % 12;
    return { pc, minor: /mineur/i.test(m[3] || '') };
  }
  /** Notes de la gamme d'une chanson (« A minor », « F♯ dorian ») : Set de classes de hauteur. */
  function songPcs(songKey) {
    const [tonic, mode] = String(songKey || 'C major').split(' ');
    return new Set(SS.harmony.scale({ tonic, mode: mode || 'major' }).map((x) => x.pc));
  }
  /**
   * La boucle (tonalité « La mineur ») va-t-elle avec la chanson (« A minor ») ? { ok, shift, known } : ok si 6 notes
   * de sa gamme sur 7 sont dans celle de la chanson ; sinon shift = la transposition (−6…+6 demi-tons) qui en met le
   * plus, la plus petite à égalité. known : faux si la boucle n'a pas de tonalité (batterie, effets).
   */
  function keyFit(tonalite, songKey) {
    const t = parseTonalite(tonalite);
    if (!t || !songKey) return { ok: true, shift: 0, known: false };
    const song = songPcs(songKey);
    const iv = t.minor ? MIN : MAJ;
    const common = (s) => iv.filter((i) => song.has((t.pc + i + s + 120) % 12)).length;
    if (common(0) >= 6) return { ok: true, shift: 0, known: true };
    let best = 0;
    for (let s = -6; s <= 6; s++) if (common(s) > common(best) || (common(s) === common(best) && Math.abs(s) < Math.abs(best))) best = s;
    return { ok: false, shift: best, known: true };
  }
  /** Nom français d'une tonalité transposée : « La mineur » + 2 → « Si mineur ». */
  function tonaliteShift(tonalite, shift) {
    const t = parseTonalite(tonalite);
    if (!t) return tonalite || '';
    return SS.NOTE_NAMES_FR[(t.pc + shift + 120) % 12] + (t.minor ? ' mineur' : '');
  }

  /* ---------- jeu par scène ---------- */
  /**
   * Jeu ★ d'une scène d'après son rôle et son énergie : intro filtrée, montée qui s'ouvre, fin qui se ferme, coupure
   * qui se tait, le reste entier. secId : id de section (« intro », « chorus2 »…) ; o.drums : jeu de batterie du plan.
   */
  function starJeu(secId, { energy = 0.9, drums = null, last = false } = {}) {
    const base = String(secId || '').replace(/\d+$/, '');
    if (drums === 'build' || base === 'build' || base === 'pre') return 'ouvre';
    if (base === 'intro') return 'filtree';
    if (base === 'outro' || (last && energy < 0.9)) return 'ferme';
    if (base === 'break' || drums === 'off') return energy <= 0.78 ? 'non' : 'filtree';
    if (base === 'bridge' || energy < 0.8) return 'filtree';
    return 'entiere';
  }
  /** Jeu le plus proche d'une courbe de filtre écrite dans un modèle ({ filter: [[0, a], [1, b]] }) ; null sans courbe. */
  function jeuOfPlan(plan) {
    const f = plan && Array.isArray(plan.filter) && plan.filter.length ? plan.filter : null;
    if (!f) return null;
    const a = f[0][1], b = f[f.length - 1][1];
    if (b - a > 0.2) return 'ouvre';
    if (a - b > 0.2) return 'ferme';
    return Math.max(a, b) < -0.3 ? 'filtree' : 'entiere';
  }
  /** Jeu choisi pour une scène (null : celui ★). */
  function ownJeu(parts, sec, id) {
    const ie = parts && parts[sec] && parts[sec].inst && parts[sec].inst[id];
    const j = ie && ie.smp && ie.smp.jeu;
    return JEU[j] ? j : null;
  }

  /** Petit tirage reproductible (graine texte). */
  function rng(seed) {
    let h = 2166136261;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }
  const fxNote = (id) => Math.max(0, SS.sampler ? SS.sampler.FX.findIndex((f) => f.id === id) : ['begaie', 'begaie8', 'envers', 'scratch', 'coupure', 'filtre', 'arret', 'silence'].indexOf(id));
  const fx = (id, step, len) => ({ step, len: Math.max(1, len), notes: [fxNote(id)], vel: 0.9 });
  /** Tranches égales de la boucle, en notes (36 = pad 1), répétées sur toute la scène. */
  function slicePattern(nSlices, loopSteps, total, order = null) {
    const out = [];
    const n = Math.max(1, nSlices);
    const at = (i) => Math.round((i * loopSteps) / n);
    for (let base = 0; base < total; base += loopSteps)
      for (let i = 0; i < n; i++) {
        const step = base + at(i);
        if (step >= total) break;
        const len = Math.min(at(i + 1) - at(i), total - step);
        if (len > 0) out.push({ step, len, notes: [36 + (order ? order(base, i) : i)], vel: 0.9 });
      }
    return out;
  }
  /**
   * Partie d'une scène pour un jeu (pure) : { events, auto }. o : { bars, spb (pas par mesure), beat (pas par temps),
   * mode 'boucle' | 'tranches', loopSteps (pas de la boucle), nSlices (tranches), seed }.
   */
  function partFor(jeu, { bars = 4, spb = 16, beat = 4, mode = 'boucle', loopSteps = 32, nSlices = 16, seed = '' } = {}) {
    const total = bars * spb;
    const last = total - 1;
    const auto = jeu === 'filtree' ? { filter: { 0: FILTER_LOW, [last]: FILTER_LOW } } : jeu === 'ouvre' ? { filter: { 0: FILTER_SHUT, [last]: 0 } } : jeu === 'ferme' ? { filter: { 0: 0, [last]: FILTER_SHUT } } : null;
    const lastBar = (bars - 1) * spb;
    if (mode === 'tranches') {
      if (jeu === 'non') return { events: [], auto: null };
      if (jeu === 'hachee') {
        // les tranches mélangées dans chaque mesure ; la première tranche de la mesure reste sur le temps fort
        const r = rng(seed + '/hachee');
        const perBar = Math.max(1, Math.round((nSlices * spb) / Math.max(1, loopSteps)));
        const perms = new Map();
        const order = (b, i) => {
          const bar = Math.floor(i / perBar);
          const k = `${b}/${bar}`;
          if (!perms.has(k)) {
            const ids = Array.from({ length: perBar }, (_, j) => bar * perBar + j).filter((x) => x < nSlices);
            for (let j = ids.length - 1; j > 1; j--) {
              const q = 1 + Math.floor(r() * j);
              [ids[j], ids[q]] = [ids[q], ids[j]];
            }
            perms.set(k, ids);
          }
          return perms.get(k)[i % perBar] ?? i;
        };
        return { events: slicePattern(nSlices, loopSteps, total, order), auto };
      }
      let ev = slicePattern(nSlices, loopSteps, total);
      if (jeu === 'begaie' && bars >= 1) {
        // deuxième moitié de la dernière mesure : la tranche du milieu répétée en croches, puis en doubles
        const mid = lastBar + Math.floor(spb / 2);
        const keep = ev.filter((e) => e.step < mid).map((e) => ({ ...e, len: Math.min(e.len, mid - e.step) }));
        const at = ev.filter((e) => e.step <= mid).pop();
        const note = at ? at.notes[0] : 36;
        const rep = [];
        for (let s = mid; s < total; s += s < total - beat ? 2 : 1) rep.push({ step: s, len: s < total - beat ? 2 : 1, notes: [note], vel: 0.85 });
        ev = [...keep, ...rep];
      }
      return { events: ev, auto };
    }
    // Boucle : la boucle joue seule, les jeux sont des pads d'effets et des courbes de filtre
    if (jeu === 'non') return { events: [fx('silence', 0, total)], auto: null };
    if (jeu === 'begaie') return { events: [fx('begaie8', lastBar, Math.max(1, spb - beat)), fx('begaie', lastBar + spb - beat, beat)].filter((e) => e.step >= 0 && e.len > 0), auto };
    if (jeu === 'hachee') {
      // une mesure sur deux, la fin hachée : Coupure sur le dernier temps ; l'autre : À l'envers puis Bégaie 1/8
      const ev = [];
      for (let b = 0; b < bars; b++) {
        const s = b * spb;
        const lb = s + spb - beat; // dernier temps
        if (b % 2 === 0) ev.push(fx('coupure', lb, beat));
        else {
          if (spb >= 3 * beat) ev.push(fx('envers', lb - beat, beat));
          ev.push(fx('begaie8', lb, beat));
        }
      }
      return { events: ev, auto };
    }
    return { events: [], auto };
  }
  /** Découpe du mode Tranches : des parts égales, deux par temps de la boucle (4, 8 ou 16 tranches). */
  function chopFor(smp) {
    const info = (SS.sampler && SS.sampler.findSound(smp.src)) || {};
    const n = Math.min(16, Math.max(4, (smp.bars || info.bars || 2) * (info.beats || 4) * 2));
    return { how: 'egales', n: [4, 8, 16].find((x) => x >= n) || 16 };
  }
  /** Silence (pad d'effet) sur la fin d'une scène, pour une boucle qui doit se taire là (trou de fin de scène). */
  const silenceFrom = (step, total) => (total > step ? fx('silence', step, total - step) : null);

  return { JEUX, JEU, STAR_LOOPS, starLoops, defaultSrc, departOf, departLoops, parseTonalite, keyFit, tonaliteShift, starJeu, jeuOfPlan, ownJeu, partFor, slicePattern, silenceFrom, chopFor, FILTER_LOW, FILTER_SHUT };
})();
