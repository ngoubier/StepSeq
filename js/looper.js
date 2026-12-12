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
 * Expose SS.looper : SRCS, DRUM_PADS, PAD_KEYS, LENGTHS, srcOf, padNotes, gridNotes, transposeNote, drumPadOf, roundBars, wrapSteps,
 * wrapEvents, layerName, normalize. Utilisé par js/looperpanel.js, js/project.js (normalisation) et les tests.
 */
window.SS = window.SS || {};
SS.looper = (() => {
  /** Sources d'une couche : couleur de la palette (--c-…) et son de départ. */
  const SRCS = [
    { id: 'drums', label: 'Batterie', color: 'teal', sound: 'livePop' },
    { id: 'bass', label: 'Basse', color: 'violet', sound: 'syn_moogbass' },
    { id: 'keys', label: 'Clavier', color: 'amber', sound: 'vcsl_steinway' },
    { id: 'mic', label: 'Micro', color: 'pink', sound: null }, // une prise d'une boucle entière : piste Échantillonneur
  ];
  const srcOf = (id) => SRCS.find((s) => s.id === id) || null;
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

  /** scene.looper nettoyé : couches valides dont les pistes existent (ids = Set des pistes du projet), ou null. */
  function normalize(lp, ids) {
    if (!lp || typeof lp !== 'object' || !Array.isArray(lp.layers)) return null;
    const layers = lp.layers
      .filter((l) => l && typeof l === 'object' && srcOf(l.src))
      .slice(0, 64)
      .map((l) => ({
        name: String(l.name || srcOf(l.src).label).slice(0, 40),
        src: l.src,
        tracks: (Array.isArray(l.tracks) ? l.tracks : []).map(String).filter((id) => !ids || ids.has(id)).slice(0, 16),
      }))
      .filter((l) => l.tracks.length);
    return { layers };
  }

  return { SRCS, DRUM_PADS, PAD_KEYS, LENGTHS, FREE_MAX, srcOf, padNotes, gridNotes, transposeNote, drumPadOf, roundBars, wrapSteps, wrapEvents, layerName, normalize };
})();
