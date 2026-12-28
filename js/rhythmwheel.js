/*
 * Rhythm Wheel (roues et aiguilles) : parties pures, sans DOM ni Web Audio. L'écran est dans js/phonewheel.js.
 *
 * Une scène Rhythm Wheel porte scene.wheel = { same, wheels: [{ n, on, mute?, hands: [{ ins, off, vol, track }] }] } :
 *   n     : temps de la roue (2 à 16) ; on[temps] = 0 (vide), 1 (coup) ou 2 (coup fort) ;
 *   hands : les aiguilles ; chacune joue sa percussion (ins) quand elle passe sur un coup, avec off temps d'avance ;
 *   same  : true = « Même tour » (chaque roue fait un tour en une mesure : 3 contre 4), false = « Même pas » (un temps
 *           = une double-croche pour toutes : les roues se décalent).
 * Chaque aiguille est une piste de batterie ordinaire (hand.track = son id) : « Même pas » passe par la longueur propre
 * de la piste (track.length), « Même tour » par les micro-décalages des pas (track.shf). La scène se joue, s'exporte et
 * s'ouvre donc dans la Grille comme n'importe quelle autre.
 *
 * Expose SS.wheel : INS, FAMILIES, insOf, MODELS, MODEL_FAMILIES, COLORS, MIN_N, MAX_N, MAX_WHEELS, MAX_HANDS, model, spread, normalize, part, colorOf,
 * bars, build, sceneOf, matches, readMix. Utilisé par js/phonewheel.js, js/project.js (normalisation) et les tests.
 */
window.SS = window.SS || {};
SS.wheel = (() => {
  const MIN_N = 2;
  const MAX_N = 16;
  const MAX_WHEELS = 4;
  const MAX_HANDS = 4;
  const TURN = 16; // un tour en « Même tour » : une mesure à 4 temps, en doubles-croches
  const MAX_BARS = 8; // chanson gardée en « Même pas » : les roues repartent ensemble au plus tard après 8 mesures

  /**
   * Percussions : banque enregistrée (bibliothèque « live »), élément de batterie, force d'un coup et d'un coup fort
   * (elles choisissent aussi la manière de frapper : même enregistrement pour les deux), niveau de la piste à 100 %.
   * fam : famille dans la feuille de l'aiguille (FAMILIES).
   */
  const FAMILIES = [['graves', 'Tambours graves'], ['iles', 'Îles'], ['afrique', 'Afrique'], ['latines', 'Latines'], ['batterie', 'Batterie et mains']];
  const INS = [
    { id: 'clave', label: 'Clave', fam: 'latines', bank: 'salsa_cp', sound: 'cp', v: [0.68, 1], gain: 0.7 },
    { id: 'campana', label: 'Campana', fam: 'latines', bank: 'salsa_oh', sound: 'oh', v: [0.81, 1], gain: 1.27 },
    { id: 'cloche', label: 'Cloche', fam: 'latines', bank: 'salsa_cb', sound: 'cb', v: [0.68, 1], gain: 0.89 },
    { id: 'conga', label: 'Conga', fam: 'latines', bank: 'salsa_perc', sound: 'perc', v: [0.81, 1], gain: 1.2 },
    { id: 'slap', label: 'Conga claquée', fam: 'latines', bank: 'salsa_perc', sound: 'perc', v: [0.41, 0.59], gain: 1.07 },
    { id: 'quinto', label: 'Quinto', fam: 'latines', bank: 'salsa_ht', sound: 'ht', v: [0.68, 1], gain: 0.7 },
    { id: 'tumba', label: 'Tumba', fam: 'latines', bank: 'salsa_lt', sound: 'lt', v: [0.68, 1], gain: 0.76 },
    { id: 'bongo', label: 'Bongo aigu', fam: 'latines', bank: 'salsa_misc', sound: 'misc', v: [0.41, 0.59], gain: 1.13 },
    { id: 'bongoG', label: 'Bongo grave', fam: 'latines', bank: 'salsa_misc', sound: 'misc', v: [0.81, 1], gain: 0.7 },
    { id: 'timbales', label: 'Timbales', fam: 'latines', bank: 'salsa_sd', sound: 'sd', v: [0.62, 1], gain: 0.81 },
    { id: 'cascara', label: 'Cáscara', fam: 'latines', bank: 'salsa_rim', sound: 'rim', v: [0.68, 1], gain: 0.9 },
    { id: 'guiro', label: 'Güiro', fam: 'latines', bank: 'salsa_sh', sound: 'sh', v: [0.61, 0.79], gain: 0.9 },
    { id: 'maracas', label: 'Maracas', fam: 'latines', bank: 'salsa_tb', sound: 'tb', v: [0.68, 1], gain: 1.12 },
    { id: 'kick', label: 'Kick', fam: 'batterie', bank: 'pop_bd', sound: 'bd', v: [0.62, 1], gain: 0.73 },
    { id: 'charley', label: 'Charleston', fam: 'batterie', bank: 'pop_hh', sound: 'hh', v: [0.62, 1], gain: 0.6 },
    { id: 'mains', label: 'Claquements', fam: 'batterie', bank: 'pop_cp', sound: 'cp', v: [0.62, 1], gain: 0.75 },
    { id: 'grand', label: 'Grand tambour', fam: 'graves', bank: 'monde_bd', sound: 'bd', v: [0.68, 1], gain: 0.6 },
    { id: 'maillet', label: 'Tom au maillet', fam: 'graves', bank: 'monde_lt', sound: 'lt', v: [0.68, 1], gain: 0.68 },
    { id: 'cadre', label: 'Tambour sur cadre', fam: 'graves', bank: 'monde_mt', sound: 'mt', v: [0.55, 1], gain: 0.72 },
    { id: 'cadreM', label: 'Cadre étouffé', fam: 'graves', bank: 'monde_ht', sound: 'ht', v: [0.55, 1], gain: 0.84 },
    { id: 'cajon', label: 'Cajón', fam: 'graves', bank: 'cajon_bd', sound: 'bd', v: [0.62, 1], gain: 0.79 },
    { id: 'tronc1', label: 'Gros tronc', fam: 'iles', bank: 'monde_sd', sound: 'sd', v: [0.68, 1], gain: 0.64 },
    { id: 'tronc2', label: 'Tronc creux', fam: 'iles', bank: 'monde_perc', sound: 'perc', v: [0.68, 1], gain: 0.64 },
    { id: 'tronc3', label: 'Petit tronc', fam: 'iles', bank: 'monde_misc', sound: 'misc', v: [0.68, 1], gain: 0.64 },
    { id: 'ocean', label: 'Tambour-océan', fam: 'iles', bank: 'monde_cr', sound: 'cr', v: [0.62, 1], gain: 0.88 },
    { id: 'balafonG', label: 'Balafon grave', fam: 'afrique', bank: 'monde_oh', sound: 'oh', v: [0.68, 1], gain: 1.46 },
    { id: 'balafon', label: 'Balafon aigu', fam: 'afrique', bank: 'monde_hh', sound: 'hh', v: [0.68, 1], gain: 0.91 },
    { id: 'doum', label: 'Darbouka doum', fam: 'afrique', bank: 'monde_rim', sound: 'rim', v: [0.55, 1], gain: 0.77 },
    { id: 'tak', label: 'Darbouka tak', fam: 'afrique', bank: 'monde_cp', sound: 'cp', v: [0.55, 1], gain: 0.79 },
    { id: 'agogoG', label: 'Agogo grave', fam: 'afrique', bank: 'monde_cb', sound: 'cb', v: [0.55, 1], gain: 1.18 },
    { id: 'agogo', label: 'Agogo aigu', fam: 'afrique', bank: 'monde_rd', sound: 'rd', v: [0.68, 1], gain: 0.78 },
    { id: 'hochet', label: 'Hochet', fam: 'afrique', bank: 'monde_sh', sound: 'sh', v: [0.55, 1], gain: 0.97 },
  ];
  const insOf = (id) => INS.find((x) => x.id === id) || INS[0];
  /** Couleurs des aiguilles (palette --c-…), dans l'ordre ; une roue prend celle de sa première aiguille. */
  const COLORS = ['amber', 'cyan', 'pink', 'teal', 'violet', 'orange', 'green-soft', 'pink-soft'];
  function colorOf(state, wi, hi = 0) {
    let k = hi;
    for (let i = 0; i < wi; i++) k += state.wheels[i].hands.length;
    return COLORS[k % COLORS.length];
  }

  /** Une roue : temps, coups, aiguilles [percussion, avance, volume], coups forts. */
  const wheel = (n, hits, hands, strong = []) => ({
    n,
    on: Array.from({ length: n }, (_, i) => (strong.includes(i) ? 2 : hits.includes(i) ? 1 : 0)),
    hands: hands.map(([ins, off = 0, vol = 80]) => ({ ins, off, vol })),
  });
  /** Familles de la feuille Modèles (fam). */
  const MODEL_FAMILIES = [['iles', 'Îles'], ['afrique', 'Afrique'], ['depart', 'Clave et polyrythmies']];
  const MODELS = [
    { id: 'conversation', fam: 'depart', label: 'Conversation', tempo: 96, same: true, make: () => [wheel(16, [3, 6, 10, 12], [['clave']], [0]), wheel(8, [3, 6], [['quinto'], ['tumba', 4]], [0]), wheel(3, [0, 1, 2], [['campana', 0, 45]])] },
    { id: 'clave', fam: 'depart', label: 'Son clave 3-2', tempo: 92, same: true, make: () => [wheel(16, [0, 3, 6, 10, 12], [['clave']]), wheel(16, [6, 7, 14, 15], [['conga'], ['slap', 4, 60]]), wheel(4, [0, 1, 2, 3], [['maracas', 0, 60]])] },
    { id: 'afro12', fam: 'depart', label: 'Afro-cubain à 12', tempo: 100, same: true, make: () => [wheel(12, [2, 4, 5, 7, 9, 11], [['campana', 0, 60]], [0]), wheel(4, [0, 1, 2, 3], [['tumba']]), wheel(6, [1, 2, 4, 5], [['bongo', 0, 70]])] },
    { id: '3c4', fam: 'depart', label: '3 contre 4', tempo: 100, same: true, make: () => [wheel(4, [1, 2, 3], [['tumba']], [0]), wheel(3, [0, 1, 2], [['clave']])] },
    { id: '5c7', fam: 'depart', label: '5 contre 7', tempo: 80, same: true, make: () => [wheel(7, [1, 2, 3, 4, 5, 6], [['cascara']], [0]), wheel(5, [0, 1, 2, 3, 4], [['bongoG']])] },
    { id: 'canon', fam: 'depart', label: 'Trois aiguilles en canon', tempo: 88, same: true, make: () => [wheel(8, [0, 2, 3, 5, 6], [['quinto'], ['bongo', 3, 60], ['tumba', 5]])] },
    { id: 'decale', fam: 'depart', label: 'Roues qui se décalent', tempo: 104, same: false, make: () => [wheel(16, [0, 4, 8, 12], [['kick']]), wheel(7, [0, 3, 5], [['conga']]), wheel(5, [0, 2], [['cloche', 0, 50]])] },
    // îles : troncs creux qui se répondent, gros tambours dessous ; rythmes originaux
    { id: 'pirogues', fam: 'iles', label: 'Départ des pirogues', tempo: 112, same: true, make: () => [wheel(16, [2, 3, 6, 8, 10, 11, 14], [['tronc2']], [0, 4, 12]), wheel(16, [1, 3, 5, 6, 9, 11, 13, 14, 15], [['tronc3', 0, 60]], [7]), wheel(8, [3, 5], [['tronc1'], ['grand']], [0]), wheel(4, [1, 3], [['mains', 0, 55]])] },
    { id: 'etoiles', fam: 'iles', label: 'La route des étoiles', tempo: 88, same: true, make: () => [wheel(8, [3, 6], [['grand'], ['cadre', 4, 65]], [0]), wheel(12, [2, 3, 5, 8, 9, 11], [['tronc2', 0, 65]], [0, 6]), wheel(6, [2, 5], [['tronc1', 0, 70]]), wheel(2, [0], [['ocean', 0, 30]])] },
    { id: 'reponse', fam: 'iles', label: 'Troncs qui se répondent', tempo: 120, same: true, make: () => [wheel(16, [2, 3, 5, 6], [['tronc3', 0, 65], ['tronc2', 8]], [0]), wheel(8, [0, 3, 4, 6], [['tronc1']]), wheel(4, [2], [['grand']], [0])] },
    { id: 'recif', fam: 'iles', label: 'Autour du récif', tempo: 108, same: false, make: () => [wheel(16, [6, 10], [['grand']], [0]), wheel(12, [0, 3, 4, 7, 10], [['tronc1', 0, 75]]), wheel(7, [0, 2, 5], [['tronc3', 0, 60]])] },
    // Afrique : cloche en repère, tambours graves, balafon
    { id: 'cloche12', fam: 'afrique', label: 'Cloche à 12', tempo: 116, same: true, make: () => [wheel(12, [2, 4, 5, 7, 9, 11], [['agogoG', 0, 60]], [0]), wheel(4, [1, 2, 3], [['maillet']], [0]), wheel(6, [1, 2, 4, 5], [['doum', 0, 75]]), wheel(12, [1, 2, 4, 5, 7, 8, 10, 11], [['hochet', 0, 35]], [0, 3, 6, 9])] },
    { id: 'place', fam: 'afrique', label: 'La place du village', tempo: 104, same: true, make: () => [wheel(16, [3, 6, 10, 14], [['agogo', 0, 45]], [0]), wheel(16, [3, 8, 11], [['grand']], [0, 10]), wheel(8, [1, 3, 6, 7], [['tak', 0, 65], ['doum', 2]], [4]), wheel(4, [0, 1, 2, 3], [['hochet', 0, 45]])] },
    { id: 'balafons', fam: 'afrique', label: 'Deux balafons', tempo: 100, same: true, make: () => [wheel(12, [2, 3, 5, 7, 10], [['balafonG'], ['balafon', 5, 65]], [0]), wheel(4, [2], [['maillet']], [0]), wheel(3, [0, 1, 2], [['cadreM', 0, 65]])] },
  ];
  /** Un modèle prêt à jouer : { tempo, state }. */
  const model = (id) => {
    const m = MODELS.find((x) => x.id === id) || MODELS[0];
    return { tempo: m.tempo, state: { same: m.same, wheels: m.make() } };
  };

  /** k coups répartis le plus régulièrement possible sur n temps (rythme euclidien), le premier sur le 1. */
  const spread = (n, k) => Array.from({ length: n }, (_, i) => ((i * k) % n < k ? 1 : 0));

  const int = (v, lo, hi, def) => (Number.isFinite(Number(v)) && v !== null ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : def);
  /** État nettoyé (fichier ouvert, brouillon), ou null ; trackIds : pistes du projet (un id inconnu est oublié). */
  function normalize(w, trackIds = null) {
    if (!w || typeof w !== 'object' || !Array.isArray(w.wheels)) return null;
    const seen = new Set();
    const wheels = w.wheels.slice(0, MAX_WHEELS).filter((x) => x && typeof x === 'object' && Array.isArray(x.hands)).map((x) => {
      const n = int(x.n, MIN_N, MAX_N, 8);
      const on = Array.isArray(x.on) ? x.on : [];
      const hands = x.hands.slice(0, MAX_HANDS).filter((h) => h && INS.some((i) => i.id === h.ins)).map((h) => {
        const track = typeof h.track === 'string' && !seen.has(h.track) && (!trackIds || trackIds.has(h.track)) ? h.track : null;
        if (track) seen.add(track);
        return { ins: h.ins, off: int(h.off, 0, MAX_N, 0) % n, vol: int(h.vol, 0, 100, 80), ...(track ? { track } : {}) };
      });
      return { n, on: Array.from({ length: n }, (_, i) => int(on[i], 0, 2, 0)), ...(x.mute === true ? { mute: true } : {}), hands };
    }).filter((x) => x.hands.length);
    return wheels.length ? { same: w.same !== false, wheels } : null;
  }

  /** Ce que joue une aiguille : { length (en pas), steps, shf (micro-décalages) } sur un tour de sa roue. */
  function part(same, w, h) {
    const length = same ? TURN : w.n;
    const v = insOf(h.ins).v;
    const steps = new Array(length).fill(0);
    const shf = {};
    for (let k = 0; k < w.n; k++) {
      const hit = w.on[(k + h.off) % w.n];
      if (!hit) continue;
      const at = same ? (k * TURN) / w.n : k;
      const s = Math.round(at);
      steps[s] = v[hit - 1];
      const d = Math.round((at - s) * 100) / 100;
      if (d) shf[s] = d;
    }
    return { length, steps, shf };
  }

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  /** Mesures à garder pour la chanson : 1 en « Même tour » ; sinon jusqu'à ce que les roues se retrouvent, 8 au plus. */
  function bars(state) {
    if (state.same) return 1;
    let l = TURN;
    for (const w of state.wheels) {
      l = (l * w.n) / gcd(l, w.n);
      if (l > TURN * MAX_BARS) return MAX_BARS;
    }
    return l / TURN;
  }

  /**
   * Écrit l'état dans le projet : une piste par aiguille (reprise si elle existe, avec ses effets et son mix), les
   * pistes en trop retirées. `len` : mesures de la scène ; `color(nom)` : couleur d'une aiguille.
   * Rend { added, removed } : pistes créées ou au son changé, ids des pistes retirées.
   */
  function build(project, state, { len = 1, color = (c) => c } = {}) {
    const added = [];
    const keep = new Set();
    project.bars = len;
    const total = SS.totalSteps(project);
    const tracks = [];
    state.wheels.forEach((w, wi) =>
      w.hands.forEach((h, hi) => {
        const ins = insOf(h.ins);
        let t = h.track && !keep.has(h.track) ? project.tracks.find((x) => x.id === h.track) : null;
        if (!t) {
          t = SS.newTrack({ type: 'drum', source: 'live', sound: ins.sound, bank: ins.bank, name: ins.label, color: '' }, project);
          if (h.track && !keep.has(h.track)) t.id = h.track; // aiguille revenue par Annuler
          h.track = t.id;
          added.push(t);
        } else if (t.bank !== ins.bank) added.push(t);
        keep.add(t.id);
        const p = part(state.same, w, h);
        t.sound = ins.sound;
        t.bank = ins.bank;
        t.name = ins.label;
        t.color = color(colorOf(state, wi, hi));
        t.volume = Math.round(((h.vol * ins.gain) / 100) * 1000) / 1000;
        t.mute = !!w.mute;
        t.steps = p.steps.concat(new Array(Math.max(0, total - p.steps.length)).fill(0));
        t.length = p.length;
        if (Object.keys(p.shf).length) t.shf = p.shf;
        else delete t.shf;
        tracks.push(t);
      }));
    const removed = project.tracks.filter((t) => !keep.has(t.id)).map((t) => t.id);
    project.tracks = tracks;
    SS.currentScene(project).wheel = state;
    return { added, removed };
  }

  /** La scène Rhythm Wheel d'un projet (une seule scène), ou null. */
  const sceneOf = (p) => (p && Array.isArray(p.scenes) && p.scenes.length === 1 && p.scenes[0].wheel ? p.scenes[0] : null);
  /**
   * Les pistes jouent-elles encore ce que disent les roues ? Non si la chanson a été retouchée dans la Grille (coup
   * déplacé, piste ajoutée ou retirée, son changé) : la rouvrir ici effacerait ces retouches.
   */
  function matches(p) {
    const sc = sceneOf(p);
    const state = sc && normalize(sc.wheel);
    if (!state) return false;
    const hands = state.wheels.flatMap((w) => w.hands.map((h) => ({ w, h })));
    if (hands.length !== (p.tracks || []).length) return false;
    return hands.every(({ w, h }) => {
      const t = p.tracks.find((x) => x.id === h.track);
      const a = part(state.same, w, h);
      if (!t || t.type !== 'drum' || t.bank !== insOf(h.ins).bank || t.length !== a.length) return false;
      if (Object.keys(t.cond || {}).length || Object.keys(t.rat || {}).length) return false;
      return a.steps.every((v, i) => Math.abs((t.steps[i] || 0) - v) < 0.005 && Math.abs(((t.shf || {})[i] || 0) - (a.shf[i] || 0)) < 0.005);
    });
  }
  /** Volumes et Muet réglés ailleurs (console de la Grille) repris dans les roues. */
  function readMix(p, state) {
    state.wheels.forEach((w) => {
      const ts = w.hands.map((h) => p.tracks.find((t) => t.id === h.track));
      w.hands.forEach((h, i) => ts[i] && (h.vol = int((ts[i].volume / insOf(h.ins).gain) * 100, 0, 100, h.vol)));
      if (ts.every((t) => t && t.mute)) w.mute = true;
      else delete w.mute;
    });
    return state;
  }

  return { INS, FAMILIES, insOf, MODELS, MODEL_FAMILIES, COLORS, MIN_N, MAX_N, MAX_WHEELS, MAX_HANDS, model, spread, normalize, part, colorOf, bars, build, sceneOf, matches, readMix };
})();
