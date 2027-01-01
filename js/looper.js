/*
 * Looper (façon pédale) : parties pures, sans DOM ni Web Audio. L'interface est dans js/looperpanel.js.
 *
 * Le Looper construit une scène couche par couche : on enregistre une phrase calée sur le tempo, elle tourne en
 * boucle, on ajoute une couche par-dessus, puis une autre. Chaque couche est faite de pistes ordinaires du projet
 * (une piste par élément de batterie frappé, une piste pour la basse ou le clavier, une piste Échantillonneur pour une
 * prise au micro) ; la scène garde la liste de ses
 * couches dans scene.looper = { layers: [{ name, src, tracks: [idPiste] }] }. La scène est donc jouée, exportée et
 * retouchée comme n'importe quelle autre.
 *
 * Nappe et Guitare jouent des accords : les 16 pads sont les accords de la gamme de la scène (chordPads), voisés
 * autour d'une hauteur réglable (un renversement par cran) ; la guitare double la basse une octave plus bas.
 *
 * Expose SS.looper : SRCS, DRUM_PADS, PAD_KEYS, LENGTHS, CHORD_COLORS, INV_MIN, INV_MAX, srcOf, isChord, padNotes, gridNotes,
 * chordPads, chordLow, chordPadOfMidi, strumDelays, transposeNote, drumPadOf, roundBars, wrapSteps, wrapEvents, layerName, normalize,
 * MAX_LOOPS, LETTERS, setOf, loopsOf, loopName, renameLoops, fitLoop (boucles A, B, C, D). Utilisé par js/looperpanel.js, js/project.js (normalisation) et les tests.
 */
window.SS = window.SS || {};
SS.looper = (() => {
  /** Sources d'une couche : couleur de la palette (--c-…) et son de départ. */
  const SRCS = [
    { id: 'drums', label: 'Batterie', color: 'teal', sound: 'livePop' },
    { id: 'bass', label: 'Basse', color: 'violet', sound: 'syn_moogbass' },
    { id: 'keys', label: 'Clavier', color: 'amber', sound: 'vcsl_steinway' },
    { id: 'pad', label: 'Nappe', color: 'cyan', sound: 'syn_softpad', chords: true }, // accords tenus (nappe légère : 2 voix, filtre simple)
    { id: 'guitar', label: 'Guitare', color: 'green', sound: 'gm_acoustic_guitar_steel', chords: true }, // accords grattés
    { id: 'mic', label: 'Micro', color: 'pink', sound: null }, // une prise d'une boucle entière : piste Échantillonneur
  ];
  const srcOf = (id) => SRCS.find((s) => s.id === id) || null;
  /** Source qui joue des accords (Nappe, Guitare). */
  const isChord = (id) => !!(srcOf(id) || {}).chords;
  /**
   * Les 16 pads de la batterie (4×4, rangés de haut en bas comme à l'écran ; identifiants des éléments de SS.Band) :
   * même disposition que les pads de Jouer du téléphone, Kick Snare Clap Rimshot en bas.
   */
  const DRUM_PADS = ['cr', 'rd', 'cb', 'tb', 'lt', 'mt', 'ht', 'sh', 'hh', 'oh', 'perc', 'misc', 'bd', 'sd', 'cp', 'rim'];
  /** Touches du clavier d'ordinateur pour les 16 pads, à la même place (event.code ; AZERTY : 1 2 3 4, A Z E R, Q S D F, W X C V). */
  const PAD_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyZ', 'KeyX', 'KeyC', 'KeyV'];
  /** Longueurs proposées, en mesures ; 0 = Libre (la 1re prise donne la longueur). */
  const LENGTHS = [0, 1, 2, 4, 8];
  /** Longueurs possibles d'une boucle libre, et l'espace laissé à la 1re prise. */
  const FREE_BARS = [1, 2, 4, 8, 16];
  const FREE_MAX = 16;

  const MODES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  /**
   * Les n notes (8 par défaut) de la basse ou du clavier, de grave à aigu : la gamme de la tonalité, depuis la tonique.
   * key = { tonic: 'A', mode: 'minor' } (SS.harmony) ou null (la mineur). Basse : octave 1-2 ; clavier : octave 4
   * (octave 3 pour 16 notes). opts : { chroma (toutes les notes, demi-ton par demi-ton, depuis la tonique), oct
   * (octaves en plus ou en moins, -2 à +2) }.
   */
  function padNotes(key, src, n = 8, opts = {}) {
    let pcs;
    let tonic = 9;
    if (key && SS.harmony && SS.harmony.valid(key)) {
      pcs = SS.harmony.scale(key).map((d) => d.pc);
      tonic = pcs[0];
    } else pcs = MODES.minor.map((i) => (9 + i) % 12);
    // tonique : de Sol1 à Fa♯2 pour la basse, de Do4 à Si4 pour le clavier
    const root = src === 'bass' ? 36 + tonic - (tonic >= 7 ? 12 : 0) : (n > 8 ? 48 : 60) + tonic;
    const shift = 12 * Math.max(-2, Math.min(2, Math.round(opts.oct || 0)));
    if (opts.chroma) return Array.from({ length: n }, (_, i) => root + i + shift);
    const out = [];
    let prev = root - 1;
    for (let i = 0; i < n; i++) {
      let m = root - tonic + pcs[i % 7];
      while (m <= prev) m += 12;
      out.push(m);
      prev = m;
    }
    return out.map((m) => m + shift);
  }

  /**
   * Notes des 16 pads de la basse ou du clavier, dans l'ordre de l'écran (4×4, de haut en bas) : les graves en bas,
   * de gauche à droite, comme sur un Circuit.
   */
  function gridNotes(key, src, opts) {
    const asc = padNotes(key, src, 16, opts);
    return asc.map((_, i) => asc[(3 - (i >> 2)) * 4 + (i & 3)]);
  }


  /* ---------- Accords (Nappe, Guitare) ---------- */
  /** Couleur des deux rangées du haut : degrés de la gamme empilés au-dessus de la fondamentale (0 = fondamentale). */
  const CHORD_COLORS = [
    { id: '7', label: '7e', deg: [0, 2, 4, 6] },
    { id: 'sus4', label: 'sus4', deg: [0, 3, 4] },
    { id: 'add9', label: 'add9', deg: [0, 2, 4, 8] },
    { id: 'sus2', label: 'sus2', deg: [0, 1, 4] },
  ];
  const TRIAD = [0, 2, 4];
  const INV_MIN = -6;
  const INV_MAX = 8;
  const keyOr = (key) => (key && SS.harmony && SS.harmony.valid(key) ? key : { tonic: 'A', mode: 'minor' });
  const pcsOf = (key) => SS.harmony.scale(keyOr(key)).map((d) => d.pc);
  /** Fondamentale de l'accord de tonique : La3 (57) pour les pads comme pour la guitare (de Do3 à Si3 ; guitare de Mi3 à Ré♯4). */
  const baseRoot = (tonic, src) => (src === 'guitar' ? 52 + ((tonic - 4 + 12) % 12) : 48 + tonic);
  /** Classes de notes d'un accord construit sur un degré (0-6) avec les degrés empilés `deg`. */
  const chordPcs = (pcs, d, deg) => deg.map((k) => pcs[(d + k) % 7]);
  /**
   * Note la plus grave des accords des pads : la fondamentale de l'accord de tonique déplacée de `inv` notes de cet
   * accord (+1 : Am → Am/C → Am/E → Am à l'octave ; −1 : vers le grave). Guitare : la basse est doublée une octave plus bas.
   */
  function voiceLow(key, src, inv = 0) {
    const pcs = pcsOf(key);
    const tri = new Set(chordPcs(pcs, 0, TRIAD));
    const root = baseRoot(pcs[0], src);
    const k = Math.max(INV_MIN, Math.min(INV_MAX, Math.round(inv || 0)));
    let m = root;
    for (let i = 0; i < Math.abs(k); i++) {
      do m += Math.sign(k);
      while (!tri.has(((m % 12) + 12) % 12));
    }
    return m;
  }
  /** Note la plus grave jouée par les pads (affichée entre − et ＋). */
  const chordLow = (key, src, inv) => voiceLow(key, src, inv) - (src === 'guitar' ? 12 : 0);
  /** Accord voisé : la note de l'accord la plus proche au-dessus de `low` à la basse, les autres serrées au-dessus. */
  function voice(pcList, low, src) {
    let b = low;
    while (!pcList.includes(((b % 12) + 12) % 12)) b++;
    const bp = ((b % 12) + 12) % 12;
    const up = [...new Set(pcList)].filter((pc) => pc !== bp).map((pc) => b + ((pc - bp + 12) % 12));
    const out = [b, ...up].sort((x, y) => x - y);
    return src === 'guitar' ? [b - 12, ...out] : out;
  }
  /** Nom (« Am », « Fmaj7 », « B° ») et chiffrage (« i », « VI », « ii° ») d'un accord en position fondamentale, ou null. */
  function nameOf(key, pcs, d, deg) {
    const H = SS.harmony;
    const k = keyOr(key);
    const notes = deg.map((x) => 48 + pcs[d] + ((pcs[(d + x) % 7] - pcs[d] + 12) % 12) + (x >= 7 ? 12 : 0));
    const id = H.identify(notes);
    if (!id || id.rootPc !== pcs[d]) return null;
    const tri = H.identify(chordPcs(pcs, d, TRIAD).map((pc) => 48 + pcs[d] + ((pc - pcs[d] + 12) % 12)));
    const num = (H.numeral(d, tri ? tri.type : id.type, null).match(/^[ivxIVX]+°?/) || [''])[0];
    return { name: H.chordName(k, { ...id, bassPc: id.rootPc }), num };
  }
  /**
   * Les 16 pads d'accords, dans l'ordre de l'écran (4×4, de haut en bas) : les deux rangées du bas sont les 7 accords
   * de la gamme et la tonique à l'octave (degrés 1-4 en bas, 5-8 au-dessus) ; les deux du haut, les mêmes avec la
   * couleur choisie (7e, sus4…). opts : { color, inv }. Chaque pad : { notes, name, num, deg, color }.
   */
  function chordPads(key, src, opts = {}) {
    const pcs = pcsOf(key);
    const col = CHORD_COLORS.find((c) => c.id === opts.color) || CHORD_COLORS[0];
    const low = voiceLow(key, src, opts.inv);
    const out = [];
    /** @type {Array<{ c: { id: string, label: string, deg: number[] } | null, d0: number }>} */
    const rows = [{ c: col, d0: 4 }, { c: col, d0: 0 }, { c: null, d0: 4 }, { c: null, d0: 0 }];
    rows.forEach(({ c, d0 }) => {
      for (let j = 0; j < 4; j++) {
        const d = d0 + j;
        // une couleur qui ne tient pas sur ce degré (sus4 sur une quinte diminuée…) : l'accord de trois sons
        const named = c && nameOf(key, pcs, d % 7, c.deg);
        const deg = named ? c.deg : TRIAD;
        const notes = voice(chordPcs(pcs, d % 7, deg), low + (d >= 7 ? 12 : 0), src);
        out.push({ notes, deg: d, color: named ? c.id : '', ...(named || nameOf(key, pcs, d % 7, TRIAD) || { name: '', num: '' }) });
      }
    });
    return out;
  }
  /** Pad joué par une touche du clavier MIDI : l'accord du degré de la note (hors gamme : le degré juste en dessous). */
  function chordPadOfMidi(key, midi) {
    const pcs = pcsOf(key);
    let pc = ((midi % 12) + 12) % 12;
    let d = pcs.indexOf(pc);
    for (let i = 0; d < 0 && i < 12; i++) d = pcs.indexOf((pc = (pc + 11) % 12));
    return d < 4 ? 12 + d : 8 + d - 4; // rangées du bas : degrés 1-4 en bas, 5-7 au-dessus
  }
  /** Décalage (s) de chaque note d'un accord gratté : du grave à l'aigu vers le bas, l'inverse vers le haut. */
  function strumDelays(notes, up = false, total = 0.03) {
    const ord = notes.map((m, i) => [m, i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    if (up) ord.reverse();
    const out = notes.map(() => 0);
    ord.forEach((i, j) => (out[i] = (total * j) / Math.max(1, ord.length - 1)));
    return out;
  }

  /**
   * Note d'une couche passée d'une tonalité à une autre : même degré de la gamme (le Mi de La mineur devient le Ré de
   * Sol mineur, le Do♯ de La majeur s'il passe en majeur), tonique déplacée de -6 à +5 demi-tons ; une note hors gamme
   * suit seulement la tonique.
   */
  function transposeNote(midi, from, to) {
    const H = SS.harmony;
    if (!H || !H.valid(from) || !H.valid(to)) return midi;
    const sf = H.scale(from).map((d) => d.pc);
    const sto = H.scale(to).map((d) => d.pc);
    const shift = ((((sto[0] - sf[0]) % 12) + 18) % 12) - 6;
    const pc = ((midi % 12) + 12) % 12;
    const deg = sf.indexOf(pc);
    if (deg < 0) return midi + shift;
    const ivFrom = (pc - sf[0] + 12) % 12;
    const ivTo = (sto[deg] - sto[0] + 12) % 12;
    return midi - ivFrom + shift + ivTo;
  }

  /** Pad de batterie d'une note MIDI (General MIDI : 36 grosse caisse, 38 caisse claire…), sinon la note modulo 16. */
  function drumPadOf(note) {
    const gm = SS.midiIn && SS.midiIn.GM_DRUMS ? SS.midiIn.GM_DRUMS[note] : null;
    const i = gm ? DRUM_PADS.indexOf(gm) : -1;
    if (i >= 0) return i;
    if ([41, 43].includes(note)) return DRUM_PADS.indexOf('lt');
    if ([45, 47].includes(note)) return DRUM_PADS.indexOf('mt');
    if ([48, 50].includes(note)) return DRUM_PADS.indexOf('ht');
    if (note === 37) return DRUM_PADS.indexOf('rim');
    return ((note % 16) + 16) % 16;
  }

  /** Longueur d'une boucle libre : la plus proche de 1, 2, 4, 8 ou 16 mesures (à égalité, la plus courte). */
  function roundBars(bars) {
    let best = FREE_BARS[0];
    for (const b of FREE_BARS) if (Math.abs(b - bars) < Math.abs(best - bars)) best = b;
    return best;
  }

  /** Pas d'une piste de batterie repliés sur une boucle de n pas (le coup le plus fort l'emporte). */
  function wrapSteps(steps, n) {
    const out = new Array(n).fill(0);
    (steps || []).forEach((v, i) => {
      if (v > 0) out[i % n] = Math.max(out[i % n], v);
    });
    return out;
  }
  /** Notes d'une piste instrument repliées sur une boucle de n pas ; une note ne déborde pas de la fin. */
  function wrapEvents(events, n) {
    return (events || []).map((e) => {
      const step = ((e.step % n) + n) % n;
      return { ...e, notes: [...e.notes], step, len: Math.max(0.25, Math.min(e.len, n - step)) };
    });
  }

  /** Nom de la prochaine couche d'une source : « Batterie 1 », « Batterie 2 »… */
  function layerName(layers, src) {
    const s = srcOf(src);
    const label = s ? s.label : 'Couche';
    const used = new Set((layers || []).map((l) => l.name));
    for (let i = 1; ; i++) if (!used.has(`${label} ${i}`)) return `${label} ${i}`;
  }

  /*
   * Boucles A, B, C, D : plusieurs scènes du Looper qu'on enchaîne en jouant (couplet, refrain…). Elles partagent un
   * même `set` (nom de la 1re boucle, « Looper 1 ») ; une ancienne scène sans set forme un groupe à elle seule.
   * Une boucle porte son nom par défaut (« Looper 1 A ») tant qu'on ne l'a pas renommée (named).
   */
  const MAX_LOOPS = 4;
  const LETTERS = 'ABCD';
  const setOf = (sc) => (sc && sc.looper ? sc.looper.set || '#' + sc.id : null);
  /** Les boucles du groupe de la scène sc, dans l'ordre des scènes. */
  const loopsOf = (scenes, sc) => {
    const k = setOf(sc);
    return k ? (scenes || []).filter((x) => setOf(x) === k) : [];
  };
  /** Nom par défaut de la boucle i sur n : « Looper 1 » seule, « Looper 1 A », « Looper 1 B »… à plusieurs. */
  const loopName = (base, i, n) => (n > 1 ? `${base} ${LETTERS[i] || i + 1}` : base);
  /** Redonne leur nom par défaut aux boucles qu'on n'a pas renommées (après un ajout, un retrait, un déplacement). */
  function renameLoops(loops, base) {
    loops.forEach((sc, i) => !sc.looper.named && (sc.name = loopName(base, i, loops.length)));
    return loops;
  }
  /**
   * Contenu d'une piste (scene.data[id] : { steps } ou { events }) ajusté d'une boucle de `from` pas à une de `to` pas :
   * répété si elle s'allonge (une copie de 2 mesures en 4 rejoue deux fois), coupé si elle raccourcit.
   */
  function fitLoop(d, from, to) {
    if (!d || !(from > 0) || !(to > 0) || from === to) return d;
    const o = { ...d };
    if (Array.isArray(d.steps)) o.steps = Array.from({ length: to }, (_, i) => (i < from ? d.steps[i] : d.steps[i % from]) || 0);
    if (Array.isArray(d.events)) {
      const ev = [];
      for (let k = 0; k * from < to; k++)
        d.events.forEach((e) => {
          const step = e.step + k * from;
          if (e.step < from && step < to) ev.push({ ...e, notes: [...e.notes], step, len: Math.min(e.len, to - step) });
        });
      o.events = ev;
    }
    ['rat', 'cond', 'shf', 'auto', 'autoLen'].forEach((k) => delete o[k]);
    return o;
  }

  /** scene.looper nettoyé : couches valides dont les pistes existent (ids = Set des pistes du projet), ou null. */
  /** Phaser et flanger gardés sur une couche : { phaser?: { x, y }, flanger?: { x, y } } (doigt, 0 à 1), ou null. */
  function keptFx(fx) {
    const o = {};
    ['phaser', 'flanger'].forEach((m) => {
      const p = fx && fx[m];
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) o[m] = { x: Math.max(0, Math.min(1, p.x)), y: Math.max(0, Math.min(1, p.y)) };
    });
    return Object.keys(o).length ? o : null;
  }
  function normalize(lp, ids) {
    if (!lp || typeof lp !== 'object' || !Array.isArray(lp.layers)) return null;
    const layers = lp.layers
      .filter((l) => l && typeof l === 'object' && srcOf(l.src))
      .slice(0, 64)
      .map((l) => {
        const layer = {
          name: String(l.name || srcOf(l.src).label).slice(0, 40),
          src: l.src,
          tracks: (Array.isArray(l.tracks) ? l.tracks : []).map(String).filter((id) => !ids || ids.has(id)).slice(0, 16),
        };
        const fx = keptFx(l.fx);
        if (fx) layer.fx = fx;
        return layer;
      })
      .filter((l) => l.tracks.length);
    const o = { layers };
    if (typeof lp.set === 'string' && lp.set) o.set = lp.set.slice(0, 40);
    if (lp.named === true) o.named = true;
    return o;
  }

  return { SRCS, DRUM_PADS, PAD_KEYS, LENGTHS, FREE_MAX, CHORD_COLORS, INV_MIN, INV_MAX, srcOf, isChord, padNotes, gridNotes, chordPads, chordLow, chordPadOfMidi, strumDelays, transposeNote, drumPadOf, roundBars, wrapSteps, wrapEvents, layerName, normalize, MAX_LOOPS, LETTERS, setOf, loopsOf, loopName, renameLoops, fitLoop };
})();
