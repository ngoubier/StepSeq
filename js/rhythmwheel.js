/*
 * Rhythm Wheel (roues et aiguilles) : parties pures, sans DOM ni Web Audio. L'écran est dans js/phonewheel.js.
 *
 * Une scène Rhythm Wheel porte scene.wheel = { same, turn?, wheels: [{ n, on, mute?, hands: [{ ins, off, vol, track }] }] } :
 *   n     : temps de la roue (2 à 32) ; on[temps] = 0 (vide), 1 (coup) ou 2 (coup fort) ;
 *   hands : les aiguilles ; chacune joue sa percussion (ins) quand elle passe sur un coup, avec off temps d'avance ;
 *   same  : true = « Même tour » (chaque roue fait un tour en une mesure : 3 contre 4), false = « Même pas » (un temps
 *           = une double-croche pour toutes : les roues se décalent) ;
 *   turn  : 2 = « 2 mesures » (en « Même tour », un tour dure deux mesures : motifs de 32 doubles-croches).
 * Chaque aiguille est une piste de batterie ordinaire (hand.track = son id) : « Même pas » passe par la longueur propre
 * de la piste (track.length), « Même tour » par les micro-décalages des pas (track.shf). La scène se joue, s'exporte et
 * s'ouvre donc dans la Grille comme n'importe quelle autre.
 *
 * Expose SS.wheel : INS, FAMILIES, insOf, MODELS, MODEL_FAMILIES, SOURCES, COLORS, MIN_N, MAX_N, MAX_WHEELS, MAX_HANDS, model, spread, normalize, part, colorOf,
 * turnOf, bars, build, sceneOf, matches, readMix. Utilisé par js/phonewheel.js, js/project.js (normalisation) et les tests.
 */
window.SS = window.SS || {};
SS.wheel = (() => {
  const MIN_N = 2;
  const MAX_N = 32;
  const MAX_WHEELS = 8;
  const MAX_HANDS = 4;
  const TURN = 16; // un tour en « Même tour » : une mesure à 4 temps, en doubles-croches
  const MAX_BARS = 8; // chanson gardée en « Même pas » : les roues repartent ensemble au plus tard après 8 mesures

  /**
   * Percussions : banque enregistrée (bibliothèque « live »), élément de batterie, force d'un coup et d'un coup fort
   * (elles choisissent aussi la manière de frapper : même enregistrement pour les deux), niveau de la piste à 100 %.
   * fam : famille dans la feuille de l'aiguille (FAMILIES). `machine` (et `variant`) au lieu de `bank` : son d'une boîte à
   * rythmes (tidal-drum-machines), chargé en ligne comme les autres kits électroniques ; `tune` : hauteur, en demi-tons.
   */
  const FAMILIES = [['graves', 'Tambours graves'], ['machines', 'TR-909 et TR-808'], ['cr78', 'CR-78'], ['dmx', 'Oberheim DMX'], ['linn', 'LM-1 et LinnDrum'], ['iles', 'Îles'], ['afrique', 'Afrique'], ['latines', 'Latines'], ['batterie', 'Batterie et mains']];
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
    { id: 'mains2', label: 'Claquements secs', fam: 'batterie', bank: 'christmas_cp', sound: 'cp', v: [0.62, 1], gain: 0.83 },
    { id: 'cajonS', label: 'Cajón claqué', fam: 'graves', bank: 'cajon_sd', sound: 'sd', v: [0.62, 1], gain: 0.87 },
    { id: 'k909', label: 'Kick 909', fam: 'machines', machine: 'RolandTR909', sound: 'bd', v: [0.62, 1], gain: 0.5 },
    { id: 'k808', label: 'Kick 808', fam: 'machines', machine: 'RolandTR808', variant: 12, sound: 'bd', v: [0.62, 1], gain: 1.2 },
    { id: 'sn909', label: 'Caisse 909', fam: 'machines', machine: 'RolandTR909', variant: 2, sound: 'sd', v: [0.62, 1], gain: 0.7 },
    { id: 'cp909', label: 'Clap 909', fam: 'machines', machine: 'RolandTR909', sound: 'cp', v: [0.62, 1], gain: 0.7 },
    { id: 'hh909', label: 'Charley 909', fam: 'machines', machine: 'RolandTR909', sound: 'hh', v: [0.62, 1], gain: 0.7 },
    { id: 'oh909', label: 'Charley ouvert', fam: 'machines', machine: 'RolandTR909', sound: 'oh', v: [0.62, 1], gain: 0.7 },
    { id: 'rd909', label: 'Ride 909', fam: 'machines', machine: 'RolandTR909', sound: 'rd', v: [0.62, 1], gain: 0.7 },
    { id: 'rim909', label: 'Rim 909', fam: 'machines', machine: 'RolandTR909', sound: 'rim', v: [0.62, 1], gain: 0.7 },
    { id: 'lt909', label: 'Tom 909', fam: 'machines', machine: 'RolandTR909', sound: 'lt', v: [0.62, 1], gain: 0.7 },
    { id: 'cb808', label: 'Cloche 808', fam: 'machines', machine: 'RolandTR808', sound: 'cb', v: [0.62, 1], gain: 1 },
    { id: 'cg808', label: 'Conga 808', fam: 'machines', machine: 'RolandTR808', variant: 9, sound: 'perc', v: [0.62, 1], gain: 1.04 },
    { id: 'cl808', label: 'Clave 808', fam: 'machines', machine: 'RolandTR808', sound: 'perc', v: [0.62, 1], gain: 1.18 },
    { id: 'ma808', label: 'Maracas 808', fam: 'machines', machine: 'RolandTR808', variant: 1, sound: 'sh', v: [0.62, 1], gain: 0.93 },
    { id: 'sn808', label: 'Caisse 808', fam: 'machines', machine: 'RolandTR808', variant: 12, sound: 'sd', v: [0.62, 1], gain: 1.78 },
    { id: 'cp808', label: 'Clap 808', fam: 'machines', machine: 'RolandTR808', sound: 'cp', v: [0.62, 1], gain: 0.73 },
    { id: 'hh808', label: 'Charley 808', fam: 'machines', machine: 'RolandTR808', sound: 'hh', v: [0.62, 1], gain: 1.6 },
    { id: 'oh808', label: 'Ouvert 808', fam: 'machines', machine: 'RolandTR808', variant: 2, sound: 'oh', v: [0.62, 1], gain: 0.99 },
    { id: 'lt808', label: 'Tom grave 808', fam: 'machines', machine: 'RolandTR808', variant: 2, sound: 'lt', v: [0.62, 1], gain: 1.12 },
    { id: 'mt808', label: 'Tom médium 808', fam: 'machines', machine: 'RolandTR808', variant: 2, sound: 'mt', v: [0.62, 1], gain: 1.19 },
    { id: 'ht808', label: 'Tom aigu 808', fam: 'machines', machine: 'RolandTR808', variant: 2, sound: 'ht', v: [0.62, 1], gain: 1.14 },
    { id: 'k78', label: 'Kick CR-78', fam: 'cr78', machine: 'RolandCompurhythm78', sound: 'bd', v: [0.62, 1], gain: 0.73 },
    { id: 'sn78', label: 'Caisse CR-78', fam: 'cr78', machine: 'RolandCompurhythm78', sound: 'sd', v: [0.62, 1], gain: 0.73 },
    { id: 'hh78', label: 'Charley CR-78', fam: 'cr78', machine: 'RolandCompurhythm78', sound: 'hh', v: [0.62, 1], gain: 0.72 },
    { id: 'oh78', label: 'Ouvert CR-78', fam: 'cr78', machine: 'RolandCompurhythm78', sound: 'oh', v: [0.62, 1], gain: 0.71 },
    { id: 'cgH78', label: 'Conga aiguë', fam: 'cr78', machine: 'RolandCompurhythm78', sound: 'perc', v: [0.62, 1], gain: 0.73 },
    { id: 'cgM78', label: 'Conga médium', fam: 'cr78', machine: 'RolandCompurhythm78', variant: 2, sound: 'perc', v: [0.62, 1], gain: 0.73 },
    { id: 'cgL78', label: 'Conga basse', fam: 'cr78', machine: 'RolandCompurhythm78', variant: 1, sound: 'perc', v: [0.62, 1], gain: 0.73 },
    { id: 'wb78', label: 'Bois CR-78', fam: 'cr78', machine: 'RolandCompurhythm78', variant: 4, sound: 'perc', v: [0.62, 1], gain: 0.74 },
    { id: 'tb78', label: 'Tambourin CR-78', fam: 'cr78', machine: 'RolandCompurhythm78', sound: 'tb', v: [0.62, 1], gain: 0.72 },
    { id: 'cb78', label: 'Cloche CR-78', fam: 'cr78', machine: 'RolandCompurhythm78', sound: 'cb', v: [0.62, 1], gain: 0.73 },
    { id: 'kdmx', label: 'Kick DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'bd', v: [0.62, 1], gain: 0.74 },
    { id: 'sndmx', label: 'Caisse DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'sd', v: [0.62, 1], gain: 0.74 },
    { id: 'cpdmx', label: 'Clap DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'cp', v: [0.62, 1], gain: 0.74 },
    { id: 'hhdmx', label: 'Charley DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'hh', v: [0.62, 1], gain: 0.72 },
    { id: 'ohdmx', label: 'Ouvert DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'oh', v: [0.62, 1], gain: 0.7 },
    { id: 'tbdmx', label: 'Tambourin DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'tb', v: [0.62, 1], gain: 0.75 },
    { id: 'ltdmx', label: 'Tom grave DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'lt', v: [0.62, 1], gain: 0.73 },
    { id: 'mtdmx', label: 'Tom médium DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'mt', v: [0.62, 1], gain: 0.73 },
    { id: 'htdmx', label: 'Tom aigu DMX', fam: 'dmx', machine: 'OberheimDMX', sound: 'ht', v: [0.62, 1], gain: 0.73 },
    { id: 'klm1', label: 'Kick LM-1', fam: 'linn', machine: 'LinnLM1', variant: 1, sound: 'bd', v: [0.62, 1], gain: 1.04 },
    { id: 'snlm1', label: 'Caisse LM-1', fam: 'linn', machine: 'LinnLM1', sound: 'sd', v: [0.62, 1], gain: 1.04 },
    { id: 'knock', label: 'Rim grave LM-1', fam: 'linn', machine: 'LinnLM1', tune: -13, sound: 'rim', v: [0.62, 1], gain: 1.02 },
    { id: 'hhlm1', label: 'Charley LM-1', fam: 'linn', machine: 'LinnLM1', sound: 'hh', v: [0.62, 1], gain: 0.84 },
    { id: 'ohlm1', label: 'Ouvert LM-1', fam: 'linn', machine: 'LinnLM1', sound: 'oh', v: [0.62, 1], gain: 0.99 },
    { id: 'cplm1', label: 'Clap LM-1', fam: 'linn', machine: 'LinnLM1', sound: 'cp', v: [0.62, 1], gain: 1.06 },
    { id: 'tblm1', label: 'Tambourin LM-1', fam: 'linn', machine: 'LinnLM1', sound: 'tb', v: [0.62, 1], gain: 0.9 },
    { id: 'ltlm1', label: 'Tom LM-1', fam: 'linn', machine: 'LinnLM1', sound: 'lt', v: [0.62, 1], gain: 1.04 },
    { id: 'kld', label: 'Kick LinnDrum', fam: 'linn', machine: 'LinnDrum', sound: 'bd', v: [0.62, 1], gain: 0.73 },
    { id: 'snld', label: 'Caisse LinnDrum', fam: 'linn', machine: 'LinnDrum', sound: 'sd', v: [0.62, 1], gain: 0.72 },
    { id: 'hhld', label: 'Charley LinnDrum', fam: 'linn', machine: 'LinnDrum', sound: 'hh', v: [0.62, 1], gain: 0.7 },
    { id: 'ltld', label: 'Tom grave LinnDrum', fam: 'linn', machine: 'LinnDrum', sound: 'lt', v: [0.62, 1], gain: 0.73 },
    { id: 'mtld', label: 'Tom médium LinnDrum', fam: 'linn', machine: 'LinnDrum', sound: 'mt', v: [0.62, 1], gain: 0.75 },
    { id: 'caisse', label: 'Caisse claire', fam: 'batterie', bank: 'pop_sd', sound: 'sd', v: [0.62, 1], gain: 0.73 },
    { id: 'charleyO', label: 'Charleston ouvert', fam: 'batterie', bank: 'pop_oh', sound: 'oh', v: [0.62, 1], gain: 1.04 },
  ];
  /** Réglages de son d'une piste pour cette percussion : banque enregistrée, ou élément d'une boîte à rythmes. */
  const soundOf = (ins) => (ins.machine
    ? { source: 'tdm', machine: ins.machine, variant: ins.variant || 0, bank: undefined, sound: ins.sound, tune: ins.tune }
    : { source: 'live', machine: undefined, variant: 0, bank: ins.bank, sound: ins.sound, tune: undefined });
  /** La piste joue-t-elle cette percussion ? */
  const plays = (t, ins) => (ins.machine ? !t.bank && t.machine === ins.machine && t.sound === ins.sound && (t.variant || 0) === (ins.variant || 0) && (t.tune || 0) === (ins.tune || 0) : t.bank === ins.bank);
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
  const ALL16 = Array.from({ length: 16 }, (_, i) => i);
  /** Onglets de la feuille Modèles (fam). */
  const MODEL_FAMILIES = [['annees80', 'Années 80'], ['techno', 'Techno'], ['iles', 'Îles'], ['afrique', 'Afrique'], ['latines', 'Latines'], ['orient', 'Orient, Espagne'], ['jeux', 'Jeux de roue']];
  /** D'où vient le motif d'un modèle repris d'une chanson (src). */
  const SOURCES = { vu: 'Grille d’époque', partiel: 'En partie', oreille: 'De mémoire' };
  const MODELS = [
    { id: 'conversation', fam: 'latines', label: 'Conversation', tempo: 96, same: true, make: () => [wheel(16, [3, 6, 10, 12], [['clave']], [0]), wheel(8, [3, 6], [['quinto'], ['tumba', 4]], [0]), wheel(3, [0, 1, 2], [['campana', 0, 45]])] },
    { id: 'clave', fam: 'latines', label: 'Son clave 3-2', tempo: 92, same: true, make: () => [wheel(16, [0, 3, 6, 10, 12], [['clave']]), wheel(16, [6, 7, 14, 15], [['conga'], ['slap', 4, 60]]), wheel(4, [0, 1, 2, 3], [['maracas', 0, 60]])] },
    { id: 'afro12', fam: 'latines', label: 'Afro-cubain à 12', tempo: 100, same: true, make: () => [wheel(12, [2, 4, 5, 7, 9, 11], [['campana', 0, 60]], [0]), wheel(4, [0, 1, 2, 3], [['tumba']]), wheel(6, [1, 2, 4, 5], [['bongo', 0, 70]])] },
    { id: '3c4', fam: 'jeux', label: '3 contre 4', tempo: 100, same: true, make: () => [wheel(4, [1, 2, 3], [['tumba']], [0]), wheel(3, [0, 1, 2], [['clave']])] },
    { id: '5c7', fam: 'jeux', label: '5 contre 7', tempo: 80, same: true, make: () => [wheel(7, [1, 2, 3, 4, 5, 6], [['cascara']], [0]), wheel(5, [0, 1, 2, 3, 4], [['bongoG']])] },
    { id: 'canon', fam: 'jeux', label: 'Trois aiguilles en canon', tempo: 88, same: true, make: () => [wheel(8, [0, 2, 3, 5, 6], [['quinto'], ['bongo', 3, 60], ['tumba', 5]])] },
    { id: 'decale', fam: 'jeux', label: 'Roues qui se décalent', tempo: 104, same: false, make: () => [wheel(16, [0, 4, 8, 12], [['kick']]), wheel(7, [0, 3, 5], [['conga']]), wheel(5, [0, 2], [['cloche', 0, 50]])] },
    // îles : troncs creux qui se répondent, gros tambours dessous ; rythmes originaux
    { id: 'pirogues', fam: 'iles', label: 'Départ des pirogues', tempo: 112, same: true, make: () => [wheel(16, [2, 3, 6, 8, 10, 11, 14], [['tronc2']], [0, 4, 12]), wheel(16, [1, 3, 5, 6, 9, 11, 13, 14, 15], [['tronc3', 0, 60]], [7]), wheel(8, [3, 5], [['tronc1'], ['grand']], [0]), wheel(4, [1, 3], [['mains', 0, 55]])] },
    { id: 'etoiles', fam: 'iles', label: 'La route des étoiles', tempo: 88, same: true, make: () => [wheel(8, [3, 6], [['grand'], ['cadre', 4, 65]], [0]), wheel(12, [2, 3, 5, 8, 9, 11], [['tronc2', 0, 65]], [0, 6]), wheel(6, [2, 5], [['tronc1', 0, 70]]), wheel(2, [0], [['ocean', 0, 30]])] },
    { id: 'reponse', fam: 'iles', label: 'Troncs qui se répondent', tempo: 120, same: true, make: () => [wheel(16, [2, 3, 5, 6], [['tronc3', 0, 65], ['tronc2', 8]], [0]), wheel(8, [0, 3, 4, 6], [['tronc1']]), wheel(4, [2], [['grand']], [0])] },
    { id: 'recif', fam: 'iles', label: 'Autour du récif', tempo: 108, same: false, make: () => [wheel(16, [6, 10], [['grand']], [0]), wheel(12, [0, 3, 4, 7, 10], [['tronc1', 0, 75]]), wheel(7, [0, 2, 5], [['tronc3', 0, 60]])] },
    // Afrique : cloche en repère, tambours graves, balafon
    { id: 'cloche12', fam: 'afrique', label: 'Cloche à 12', tempo: 116, same: true, make: () => [wheel(12, [2, 4, 5, 7, 9, 11], [['agogoG', 0, 60]], [0]), wheel(4, [1, 2, 3], [['maillet']], [0]), wheel(6, [1, 2, 4, 5], [['doum', 0, 75]]), wheel(12, [1, 2, 4, 5, 7, 8, 10, 11], [['hochet', 0, 35]], [0, 3, 6, 9])] },
    { id: 'place', fam: 'afrique', label: 'La place du village', tempo: 104, same: true, make: () => [wheel(16, [3, 6, 10, 14], [['agogo', 0, 45]], [0]), wheel(16, [3, 8, 11], [['grand']], [0, 10]), wheel(8, [1, 3, 6, 7], [['tak', 0, 65], ['doum', 2]], [4]), wheel(4, [0, 1, 2, 3], [['hochet', 0, 45]])] },
    { id: 'balafons', fam: 'afrique', label: 'Deux balafons', tempo: 100, same: true, make: () => [wheel(12, [2, 3, 5, 7, 10], [['balafonG'], ['balafon', 5, 65]], [0]), wheel(4, [2], [['maillet']], [0]), wheel(3, [0, 1, 2], [['cadreM', 0, 65]])] },
    // techno : kick droit, autres roues autour
    { id: 'technoroues', fam: 'techno', label: 'Techno à roues', tempo: 128, same: false, make: () => [wheel(4, [], [['k909']], [0]), wheel(5, [0, 3], [['rim909', 0, 45]]), wheel(7, [4], [['lt909', 0, 60]], [0]), wheel(11, [0, 3, 7], [['cb808', 0, 40]])] },
    { id: 'entrepot', fam: 'techno', label: 'Entrepôt', tempo: 134, same: true, make: () => [wheel(4, [], [['k909']], [0, 1, 2, 3]), wheel(8, [1, 3, 5, 7], [['oh909', 0, 50]]), wheel(4, [1, 3], [['cp909', 0, 65]]), wheel(3, [1, 2], [['lt909', 0, 60]], [0])] },
    { id: 'detroit', fam: 'techno', label: 'Détroit', tempo: 124, same: true, make: () => [wheel(4, [], [['k909']], [0, 1, 2, 3]), wheel(16, ALL16, [['hh909', 0, 45]], [2, 6, 10, 14]), wheel(16, [3, 6, 11, 14], [['cb808', 0, 40]]), wheel(4, [1, 3], [['cp909', 0, 65]])] },
    { id: 'hypnose', fam: 'techno', label: 'Hypnose', tempo: 130, same: false, make: () => [wheel(4, [], [['k909']], [0]), wheel(4, [2], [['oh909', 0, 50]]), wheel(3, [0], [['rim909', 0, 40]]), wheel(10, [6], [['lt909', 0, 60]], [3])] },
    { id: 'tunnel', fam: 'techno', label: 'Tunnel', tempo: 140, same: true, make: () => [wheel(4, [], [['k909']], [0, 1, 2, 3]), wheel(16, [2, 3, 6, 7, 10, 11, 14, 15], [['lt909', 0, 45]]), wheel(8, [1, 3, 5, 7], [['rd909', 0, 35]]), wheel(5, [0, 1, 2, 3, 4], [['rim909', 0, 50]])] },
    { id: 'tribale', fam: 'techno', label: 'Techno tribale', tempo: 126, same: true, make: () => [wheel(4, [], [['k909']], [0, 1, 2, 3]), wheel(16, [2, 3, 7, 10], [['tronc2', 0, 65], ['tronc3', 8, 55]], [6]), wheel(12, [2, 5, 8, 11], [['conga', 0, 50]]), wheel(8, [1, 3, 5, 7], [['hochet', 0, 55]])] },
    { id: 'acier', fam: 'techno', label: 'Acier', tempo: 138, same: true, make: () => [wheel(4, [], [['k909']], [0, 1, 2, 3]), wheel(7, [1, 2, 4, 5], [['rim909', 0, 50]], [0]), wheel(16, [3, 9, 14], [['sn909', 0, 55]], [12]), wheel(3, [1, 2], [['lt909', 0, 60]], [0])] },
    { id: 'minimale', fam: 'techno', label: 'Minimale', tempo: 125, same: true, make: () => [wheel(4, [], [['k808']], [0, 1, 2, 3]), wheel(16, [3, 6, 11, 13], [['cl808', 0, 45]]), wheel(8, [1, 3, 5, 7], [['ma808', 0, 55]]), wheel(5, [2, 4], [['cg808', 0, 50]])] },
    { id: 'dub', fam: 'techno', label: 'Dub profond', tempo: 120, same: true, make: () => [wheel(4, [], [['k808']], [0, 1, 2, 3]), wheel(8, [1, 3, 5, 7], [['oh909', 0, 40]]), wheel(16, [3, 10], [['cg808', 0, 65]], [6]), wheel(6, [1, 4], [['rim909', 0, 35]])] },
    { id: 'cassee', fam: 'techno', label: 'Techno cassée', tempo: 132, same: true, make: () => [wheel(16, [3, 13], [['k909']], [0, 6, 10]), wheel(16, [7, 15], [['sn909', 0, 75]], [4, 12]), wheel(8, [0, 2, 4, 6], [['hh909', 0, 55]], [1, 3, 5, 7]), wheel(12, [2, 7, 10], [['cb808', 0, 35]])] },
    { id: 'electro808', fam: 'techno', label: 'Électro 808', tempo: 128, same: true, make: () => [wheel(16, [3], [['k808', 0, 90]], [0, 6, 10]), wheel(4, [], [['sn909', 0, 70]], [1, 3]), wheel(16, [0, 3, 6, 8, 11, 14], [['cb808', 0, 40]]), wheel(16, ALL16, [['ma808', 0, 35]], [2, 6, 10, 14])] },
    { id: 'nuit', fam: 'techno', label: 'Nuit berlinoise', tempo: 134, same: false, make: () => [wheel(4, [], [['k909']], [0]), wheel(4, [2], [['rd909', 0, 40]]), wheel(6, [3, 5], [['lt909', 0, 55]], [2]), wheel(9, [4, 7], [['cl808', 0, 40]], [0])] },
    { id: 'cascade', fam: 'techno', label: 'Toms en cascade', tempo: 130, same: true, make: () => [wheel(4, [], [['k909']], [0, 1, 2, 3]), wheel(16, [2, 5, 11], [['lt909', 0, 60], ['cg808', 4, 60]], [14]), wheel(8, [1, 3, 5, 7], [['hh909', 0, 65]]), wheel(16, [], [['cp909', 0, 45]], [12])] },
    { id: 'triolets', fam: 'techno', label: 'Kick et triolets', tempo: 136, same: true, make: () => [wheel(4, [], [['k909']], [0, 1, 2, 3]), wheel(12, [1, 2, 4, 5, 7, 8, 10, 11], [['hh909', 0, 55]]), wheel(6, [1, 3, 5], [['rim909', 0, 45]]), wheel(3, [0, 2], [['cg808', 0, 60]], [1])] },
    // rythmes du monde et jeux de roue
    { id: 'maloya', fam: 'iles', label: 'Maloya', tempo: 100, same: true, make: () => [wheel(12, [1, 2, 4, 5, 7, 8, 10, 11], [['hochet', 0, 55]], [0, 3, 6, 9]), wheel(12, [3, 5, 9, 11], [['grand']], [0, 6]), wheel(6, [1, 2, 4, 5], [['cadreM', 0, 55]]), wheel(4, [0, 1, 2, 3], [['tronc3', 0, 45]])] },
    { id: 'gahu', fam: 'afrique', label: 'Gahu', tempo: 108, same: true, make: () => [wheel(16, [3, 6, 10, 14], [['agogo', 0, 50]]), wheel(2, [0], [['agogoG', 0, 60]]), wheel(16, [2, 3, 8], [['maillet'], ['doum', 8, 70]], [6]), wheel(8, [0, 1, 2, 3, 4, 5, 6, 7], [['hochet', 0, 40]])] },
    { id: 'gnawa', fam: 'afrique', label: 'Transe gnawa', tempo: 108, same: true, make: () => [wheel(12, [2, 3, 5, 6, 8, 9, 11], [['agogo', 0, 50], ['charley', 0, 65]], [0, 6]), wheel(3, [1, 2], [['maillet', 0, 100]], [0]), wheel(2, [1], [['grand', 0, 100]], [0])] },
    { id: 'samba', fam: 'latines', label: 'Samba', tempo: 104, same: true, make: () => [wheel(4, [1], [['grand']], [3]), wheel(16, [2, 4, 7, 9, 11, 14], [['timbales', 0, 45]], [0]), wheel(16, ALL16, [['maracas', 0, 35]], [0, 3, 4, 7, 8, 11, 12, 15]), wheel(8, [0, 3, 5], [['agogo', 0, 40], ['agogoG', 2, 40]])] },
    { id: 'bossa', fam: 'latines', label: 'Bossa nova', tempo: 70, same: true, make: () => [wheel(16, [0, 3, 6, 10, 13], [['cascara', 0, 95]]), wheel(16, [3, 4, 7, 11, 12, 15], [['kick', 0, 85]], [0, 8]), wheel(16, ALL16, [['charley', 0, 40]])] },
    { id: 'maqsoum', fam: 'orient', label: 'Maqsoum', tempo: 104, same: true, make: () => [wheel(8, [4], [['doum']], [0]), wheel(8, [1, 3], [['tak', 0, 75]], [6]), wheel(16, [2, 5, 7, 10, 11, 15], [['tak', 0, 22]]), wheel(4, [2], [['cadre', 0, 45]], [0])] },
    { id: 'neufturc', fam: 'orient', label: 'Neuf turc', tempo: 130, same: true, make: () => [wheel(9, [4], [['doum']], [0]), wheel(9, [2, 7, 8], [['tak', 0, 75]], [6]), wheel(9, [1, 3, 5], [['hochet', 0, 40]]), wheel(9, [6], [['grand', 0, 60]], [0])] },
    { id: 'septgrec', fam: 'orient', label: 'Sept grec', tempo: 150, same: true, make: () => [wheel(7, [3], [['doum', 0, 100]], [0]), wheel(7, [2, 4, 6], [['tak', 0, 90]], [5]), wheel(7, [0, 3, 5], [['cadre', 0, 65]])] },
    { id: 'buleria', fam: 'orient', label: 'Bulería', tempo: 80, same: true, make: () => [wheel(12, [1, 2, 4, 5, 7, 9, 11], [['mains', 0, 90]], [0, 3, 6, 8, 10]), wheel(12, [6], [['cajon', 0, 100]], [0]), wheel(12, [3, 8, 10], [['cajonS', 0, 95]]), wheel(12, [1, 4, 7, 9, 11], [['mains2', 0, 75]])] },
    { id: 'mains', fam: 'jeux', label: 'Mains en décalage', tempo: 96, same: true, make: () => [wheel(12, [0, 1, 3, 4, 6, 8, 9], [['mains', 0, 100], ['mains2', 5, 100]]), wheel(4, [0, 1, 2, 3], [['cajon', 0, 50]])] },
    { id: 'pluie', fam: 'jeux', label: 'Pluie lente', tempo: 66, same: false, make: () => [wheel(16, [0], [['ocean', 0, 35]]), wheel(13, [0, 7], [['balafonG', 0, 100]]), wheel(11, [2, 6], [['balafon', 0, 80]]), wheel(16, [5, 12], [['tronc3', 0, 70]])] },
    // années 80 : la batterie des chansons, avec les sons de leurs machines. src « vu » : grille recopiée d'International
    // Musician, mars 1986 (« The Rhythm Method », muzines.co.uk) ; « partiel » : leçon ou analyse publiée, complétée de
    // mémoire ; « oreille » : de mémoire, à corriger dès qu'une grille est trouvée.
    { id: 'glass', fam: 'annees80', label: 'Heart of Glass', by: 'Blondie, 1978', src: 'oreille', tempo: 115, same: true, make: () => [wheel(16, ALL16, [['hh78', 0, 45]], [0, 4, 8, 12]), wheel(16, [2, 3, 6, 10, 11, 14], [['cgH78', 0, 45]]), wheel(16, [0, 7, 8, 15], [['cgL78', 0, 60]]), wheel(8, [1, 3, 5, 7], [['wb78', 0, 30], ['charleyO', 0, 30]]), wheel(4, [], [['kick', 0, 90]], [0, 1, 2, 3]), wheel(4, [], [['caisse', 0, 75]], [1, 3])] },
    { id: 'air', fam: 'annees80', label: 'In the Air Tonight', by: 'Phil Collins, 1981', src: 'vu', tempo: 95, same: true, turn: 2, make: () => [wheel(32, [10, 16, 18, 22, 24, 26, 28, 30], [['k78', 0, 100]], [20]), wheel(16, [0, 1, 3, 5, 6, 7, 8, 9, 11, 13, 14, 15], [['hh78', 0, 80]]), wheel(32, [2, 6, 12, 18, 22, 28], [['cgL78', 0, 100]]), wheel(32, [0, 12, 16, 28], [['oh78', 0, 55]])] },
    { id: 'wantme', fam: 'annees80', label: 'Don’t You Want Me', by: 'The Human League, 1981', src: 'oreille', tempo: 118, same: true, make: () => [wheel(16, ALL16, [['hhlm1', 0, 45]], [2, 6, 10, 14]), wheel(4, [], [['klm1', 0, 100]], [0, 1, 2, 3]), wheel(4, [], [['snlm1', 0, 95]], [1, 3]), wheel(8, [1, 3, 5, 7], [['ohlm1', 0, 35]])] },
    { id: 'healing', fam: 'annees80', label: 'Sexual Healing', by: 'Marvin Gaye, 1982', src: 'vu', tempo: 94, same: true, turn: 2, make: () => [wheel(32, [7, 8, 10, 12, 15, 24, 31], [['k808', 0, 100]], [0, 16]), wheel(32, [0, 3, 6, 16, 19, 22, 26, 29], [['cl808', 0, 75]]), wheel(32, [2, 6, 10, 11, 14, 15, 18, 22, 26, 30, 31], [['hh808', 0, 70]]), wheel(32, [10, 11, 25, 27, 29], [['sn808', 0, 90]]), wheel(32, [28, 30, 31], [['lt808', 0, 100]]), wheel(32, [22, 23], [['mt808', 0, 100]]), wheel(32, [29], [['oh808', 0, 55]]), wheel(16, [], [['cp808', 0, 100], ['ht808', 1, 85]], [2, 10])] },
    { id: 'bluemonday', fam: 'annees80', label: 'Blue Monday, intro', by: 'New Order, 1983', src: 'vu', tempo: 130, same: true, turn: 2, make: () => [wheel(32, [], [['kdmx', 0, 100]], [0, 4, 8, 9, 10, 11, 12, 13, 14, 15, 16, 20, 24, 28]), wheel(32, [2, 3, 4, 6, 7, 10, 11, 12, 14, 15, 18, 19, 20, 22, 23, 24, 26, 27, 28, 30, 31], [['hhdmx', 0, 55]]), wheel(8, [], [['sndmx', 0, 75], ['cpdmx', 0, 75]], [1, 3, 5, 7])] },
    { id: 'bluemonday2', fam: 'annees80', label: 'Blue Monday, refrain', by: 'New Order, 1983', src: 'vu', tempo: 130, same: true, make: () => [wheel(8, [], [['hhdmx', 0, 75]], [1, 3, 5, 7]), wheel(4, [], [['kdmx', 0, 100]], [0, 1, 2, 3]), wheel(4, [], [['sndmx', 0, 75], ['cpdmx', 0, 75]], [1, 3])] },
    { id: 'holiday', fam: 'annees80', label: 'Holiday', by: 'Madonna, 1983', src: 'oreille', tempo: 116, same: true, make: () => [wheel(16, ALL16, [['hhdmx', 0, 45]], [0, 4, 8, 12]), wheel(8, [1, 3, 5, 7], [['ohdmx', 0, 45]]), wheel(4, [], [['kdmx', 0, 100]], [0, 1, 2, 3]), wheel(4, [], [['sndmx', 0, 80], ['cpdmx', 0, 60]], [1, 3]), wheel(16, [2, 3, 6, 7, 10, 11, 14, 15], [['tbdmx', 0, 35]])] },
    { id: 'doves', fam: 'annees80', label: 'When Doves Cry', by: 'Prince, 1984', src: 'partiel', tempo: 126, same: true, turn: 2, make: () => [wheel(32, [], [['klm1', 0, 100]], [0, 4, 12, 16, 20, 28]), wheel(32, [2, 3, 6, 10, 11, 14, 18, 19, 22, 26, 30, 31], [['knock', 0, 85]]), wheel(32, [8], [['ltlm1', 0, 45]]), wheel(16, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15], [['hhlm1', 0, 40]]), wheel(8, [], [['snlm1', 0, 75]], [1, 3, 5, 7]), wheel(16, [1, 3, 5, 7, 9, 11, 13, 15], [['tblm1', 0, 25]])] },
    { id: 'groove', fam: 'annees80', label: 'Into the Groove', by: 'Madonna, 1985', src: 'oreille', tempo: 117, same: true, make: () => [wheel(16, ALL16, [['hhdmx', 0, 45]], [2, 6, 10, 14]), wheel(4, [], [['kdmx', 0, 100]], [0, 1, 2, 3]), wheel(4, [], [['sndmx', 0, 75], ['cpdmx', 0, 75]], [1, 3]), wheel(16, [3, 6, 10, 11, 14], [['htdmx', 0, 45]]), wheel(8, [1, 3, 5, 7], [['ohdmx', 0, 35]])] },
    { id: 'hill', fam: 'annees80', label: 'Running Up That Hill', by: 'Kate Bush, 1985', src: 'partiel', tempo: 109, same: true, make: () => [wheel(16, [3, 7, 11, 15], [['ltld', 0, 70]], [0, 4, 8, 12]), wheel(16, [], [['mtld', 0, 65]], [9]), wheel(4, [], [['kld', 0, 80]], [0, 1, 2, 3]), wheel(4, [], [['snld', 0, 70]], [1, 3])] },
    { id: 'dance', fam: 'annees80', label: 'I Wanna Dance with Somebody', by: 'Whitney Houston, 1987', src: 'oreille', tempo: 119, same: true, make: () => [wheel(16, ALL16, [['hh808', 0, 45]], [2, 6, 10, 14]), wheel(16, [0, 3, 6, 8, 11, 14], [['cb808', 0, 40]]), wheel(4, [], [['k808', 0, 100]], [0, 1, 2, 3]), wheel(4, [], [['cp808', 0, 85], ['sn808', 0, 60]], [1, 3]), wheel(8, [1, 3, 5, 7], [['oh808', 0, 30]])] },
  ];
  /** Un modèle prêt à jouer : { tempo, state }. */
  const model = (id) => {
    const m = MODELS.find((x) => x.id === id) || MODELS[0];
    return { tempo: m.tempo, state: { same: m.same, ...(m.turn ? { turn: m.turn } : {}), wheels: m.make() } };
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
    const same = w.same !== false;
    return wheels.length ? { same, ...(same && w.turn === 2 ? { turn: 2 } : {}), wheels } : null;
  }

  /** Mesures d'un tour commun : 1 ou 2 ; 0 en « Même pas » (chaque roue a le sien). */
  const turnOf = (state) => (state.same ? state.turn || 1 : 0);
  /** Ce que joue une aiguille : { length (en pas), steps, shf (micro-décalages) } sur un tour de sa roue ; turn : turnOf. */
  function part(turn, w, h) {
    const length = turn ? TURN * turn : w.n;
    const v = insOf(h.ins).v;
    const steps = new Array(length).fill(0);
    const shf = {};
    for (let k = 0; k < w.n; k++) {
      const hit = w.on[(k + h.off) % w.n];
      if (!hit) continue;
      const at = turn ? (k * length) / w.n : k;
      const s = Math.round(at);
      steps[s] = v[hit - 1];
      const d = Math.round((at - s) * 100) / 100;
      if (d) shf[s] = d;
    }
    return { length, steps, shf };
  }

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  /** Mesures à garder pour la chanson : celles du tour en « Même tour » ; sinon jusqu'à ce que les roues se retrouvent, 8 au plus. */
  function bars(state) {
    if (state.same) return turnOf(state);
    let l = TURN;
    for (const w of state.wheels) {
      l = (l * w.n) / gcd(l, w.n);
      if (l > TURN * MAX_BARS) return MAX_BARS;
    }
    return l / TURN;
  }

  /**
   * Écrit l'état dans le projet : une piste par aiguille (reprise si elle existe, avec ses effets et son mix), les
   * pistes en trop retirées. `len` : mesures de la scène (au moins de quoi loger la plus longue roue) ; `color(nom)` : couleur d'une aiguille.
   * Rend { added, removed } : pistes créées ou au son changé, ids des pistes retirées.
   */
  /** La piste d'une aiguille (qui boucle sur t.length) déroulée sur n pas : { steps, shf? }. */
  function unroll(t, n) {
    const len = t.length || t.steps.length;
    const steps = Array.from({ length: n }, (_, i) => t.steps[i % len] || 0);
    const shf = {};
    if (t.shf) steps.forEach((v, i) => v && t.shf[i % len] && (shf[i] = t.shf[i % len]));
    return { steps, ...(Object.keys(shf).length ? { shf } : {}) };
  }
  function build(project, state, { len = 1, color = (c) => c } = {}) {
    const added = [];
    const keep = new Set();
    project.bars = Math.max(len, turnOf(state), ...(state.same ? [] : state.wheels.map((w) => Math.ceil(w.n / TURN))));
    const total = SS.totalSteps(project);
    const tracks = [];
    state.wheels.forEach((w, wi) =>
      w.hands.forEach((h, hi) => {
        const ins = insOf(h.ins);
        let t = h.track && !keep.has(h.track) ? project.tracks.find((x) => x.id === h.track) : null;
        if (!t) {
          t = SS.newTrack({ type: 'drum', ...soundOf(ins), name: ins.label, color: '' }, project);
          if (h.track && !keep.has(h.track)) t.id = h.track; // aiguille revenue par Annuler
          h.track = t.id;
          added.push(t);
        } else if (!plays(t, ins)) added.push(t);
        keep.add(t.id);
        const p = part(turnOf(state), w, h);
        Object.assign(t, soundOf(ins));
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
      const a = part(turnOf(state), w, h);
      if (!t || t.type !== 'drum' || !plays(t, insOf(h.ins)) || t.length !== a.length) return false;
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

  return { INS, FAMILIES, insOf, soundOf, MODELS, MODEL_FAMILIES, SOURCES, COLORS, MIN_N, MAX_N, MAX_WHEELS, MAX_HANDS, model, spread, normalize, part, colorOf, turnOf, bars, unroll, build, sceneOf, matches, readMix };
})();
