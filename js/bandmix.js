/*
 * Band : mixage et mastering automatiques des pistes créées par Band.
 *
 * Règles (inspirées des usages de mixage synthwave / EDM) :
 *  1. Niveau : chaque instrument est d'abord ramené à un niveau commun grâce à sa mesure (js/band-levels.js,
 *     tools/measure-levels.js), puis placé à la hauteur de son rôle (LU, en dB relatifs) : le kick et la basse
 *     portent le morceau, la caisse claire et le lead sont devant, les nappes et l'arpège derrière, les
 *     percussions en fond.
 *  2. Égalisation : un passe-haut sur tout ce qui n'a pas besoin de graves (seuls le kick et la basse descendent
 *     sous 100 Hz), un creux dans le bas-médium (250–500 Hz, la « boue ») des nappes et claviers, de la présence
 *     (2–5 kHz) pour la caisse claire et le lead, de l'air sur les cymbales.
 *  3. Dynamique : compresseur sur kick, caisse claire, basse, piano et voix lead ; sidechain sur le kick pour la
 *     basse et les nappes (fort en EDM, léger en synthwave).
 *  4. Espace : panoramique (kick, caisse claire, basse, lead au centre ; charleston, percussions, guitare et
 *     claviers répartis à gauche et à droite) ; envois vers trois bus partagés : « plate » courte pour la
 *     batterie, « hall » pour les instruments, écho ping-pong synchronisé au tempo. Kick et basse restent secs.
 *     Chorus sur les nappes, la guitare et la voix.
 *  5. Master : légère inclinaison d'EQ, compresseur « glue » 2:1 lent, puis mastering (js/master-dsp.js) : graves
 *     en mono, aigus un peu élargis, écrêtage doux des pointes, limiteur à anticipation à −1 dBTP ; gain d'entrée
 *     réglé sur la partie la plus forte du morceau (visée court terme : référence commune js/mixref.js, −9,5 LUFS en synthwave, −8,5 en EDM,
 *     js/band-drive.js) ; mesuré après limiteur : refrains et drops vers −10 à −11,5 LUFS, −12 à −13 LUFS intégrés.
 */
window.SS = window.SS || {};

SS.bandMix = (() => {
  const eq = ({ hp, low, lm, hm, high } = {}) => ({
    on: true,
    hp: { on: !!hp, f: hp || 40 },
    low: { f: low ? low[0] : 100, g: low ? low[1] : 0 },
    lm: { f: lm ? lm[0] : 400, g: lm ? lm[1] : 0, q: lm ? lm[2] ?? 1 : 1 },
    hm: { f: hm ? hm[0] : 2500, g: hm ? hm[1] : 0, q: hm ? hm[2] ?? 1 : 1 },
    high: { f: high ? high[0] : 8000, g: high ? high[1] : 0 },
  });
  const comp = (th, ratio, att, rel, makeup = 0, knee = 6) => ({ on: true, th, ratio, att, rel, knee, makeup });

  /*
   * Règles par rôle (« rôle » ou « rôle:élément » pour la batterie).
   *   lu : niveau visé (unités de js/band-levels.js) ; pan ; eq ; comp (below : seuil en dB sous la crête mesurée
   *   du son) ; plate / hall / echo : envois ;
   *   chorus : [mix, vitesse, profondeur].
   */
  const DRUM = {
    bd: { lu: -15, below: 6, eq: eq({ hp: 30, low: [60, 1.5], lm: [350, -3.5, 1.2], hm: [3500, 2, 1] }), comp: comp(-14, 3, 0.012, 0.08, 1.5) },
    sd: { lu: -16.5, below: 6, eq: eq({ hp: 120, lm: [450, -2.5, 1], hm: [5000, 3, 0.8], high: [10000, 1.5] }), comp: comp(-16, 3, 0.005, 0.12, 1.5), plate: 0.3 },
    cp: { lu: -16.5, eq: eq({ hp: 220, high: [9000, 2] }), pan: 0.06, plate: 0.28 },
    rim: { lu: -24, eq: eq({ hp: 300 }), pan: -0.2, plate: 0.15 },
    hh: { lu: -25, eq: eq({ hp: 400, hm: [7500, 2.5, 0.6], high: [10000, 3.5] }), pan: 0.25 },
    oh: { lu: -26, eq: eq({ hp: 350, hm: [7500, 2.5, 0.6], high: [11000, 3.5] }), pan: -0.25, plate: 0.08 },
    rd: { lu: -27, eq: eq({ hp: 350, hm: [8000, 2.5, 0.6], high: [11000, 3] }), pan: -0.3 },
    cr: { lu: -25, eq: eq({ hp: 350, hm: [8000, 2.5, 0.6], high: [12000, 3] }), pan: -0.35, hall: 0.1 },
    lt: { lu: -20, eq: eq({ hp: 60, lm: [400, -2, 1] }), pan: 0.3, plate: 0.22 },
    mt: { lu: -20, eq: eq({ hp: 80, lm: [450, -2, 1] }), pan: 0, plate: 0.22 },
    ht: { lu: -20, eq: eq({ hp: 100, lm: [500, -2, 1] }), pan: -0.3, plate: 0.22 },
    tb: { lu: -27, eq: eq({ hp: 500, high: [10000, 1] }), pan: 0.35, plate: 0.1 },
    sh: { lu: -28, eq: eq({ hp: 500 }), pan: -0.4 },
    cb: { lu: -28, eq: eq({ hp: 300 }), pan: 0.3, plate: 0.1 },
    perc: { lu: -27, eq: eq({ hp: 150 }), pan: -0.3, plate: 0.12 },
    misc: { lu: -27, eq: eq({ hp: 150 }), pan: 0.4, plate: 0.12 },
  };
  const INST = {
    bass: { lu: -22, below: 9, eq: eq({ hp: 32, lm: [250, -2.5, 1], hm: [1200, 1.5, 1] }), comp: comp(-20, 4, 0.004, 0.1, 2) },
    pad: { lu: -20.5, eq: eq({ hp: 230, lm: [340, -5, 0.7], high: [11000, 4] }), hall: 0.4, chorus: [0.35, 0.5, 0.45] },
    strings: { lu: -21, eq: eq({ hp: 200, lm: [340, -4.5, 0.7], high: [11000, 3] }), hall: 0.35, pan: -0.15 },
    keys: { lu: -25, below: 8, eq: eq({ hp: 130, lm: [330, -4, 0.8], hm: [3000, 1, 1] }), comp: comp(-18, 2.5, 0.01, 0.15, 1), hall: 0.22, pan: 0.2 },
    guitar: { lu: -22, eq: eq({ hp: 110, lm: [350, -2.5, 1], hm: [3000, 1.5, 1] }), hall: 0.15, echo: 0.12, pan: -0.25, chorus: [0.22, 0.7, 0.35] },
    arp: { lu: -24, eq: eq({ hp: 280, lm: [400, -5, 0.7], hm: [3000, -1, 1.2], high: [11000, 3.5] }), hall: 0.2, echo: 0.25, pan: 0.3 },
    lead: { lu: -21, below: 7, eq: eq({ hp: 220, lm: [380, -5.5, 0.7], hm: [3000, 1.5, 0.9], high: [11000, 3] }), comp: comp(-18, 2.5, 0.01, 0.15, 1.5), hall: 0.25, echo: 0.18 },
    vox: { lu: -22, below: 8, eq: eq({ hp: 170, lm: [350, -3.5, 0.9], hm: [2500, 2, 1], high: [11000, 2] }), comp: comp(-20, 3, 0.008, 0.15, 1.5), hall: 0.3, echo: 0.12, chorus: [0.2, 0.6, 0.3] },
    sax: { lu: -21, below: 7, eq: eq({ hp: 140, lm: [500, -1.5, 1], hm: [2500, 1.5, 1] }), comp: comp(-18, 2.5, 0.01, 0.15, 1), hall: 0.3, pan: 0.08 },
    // cuivres : brillants, devant, un peu de salle (section de salsa, soul)
    brass: { lu: -18, below: 5, eq: eq({ hp: 160, lm: [450, -2, 1], hm: [2200, 1.5, 1] }), comp: comp(-18, 2.5, 0.006, 0.12, 1), hall: 0.28, pan: -0.12 },
    // effets (montées de bruit, ambiances, impacts) : en fond, sans graves, très réverbérés
    fx: { lu: -25, eq: eq({ hp: 220, lm: [500, -2, 0.8], high: [9000, -1.5] }), hall: 0.5, echo: 0.1, pan: 0 },
    // musicien Ambient (piste générative) : envoi Cosmos choisi dans l'assistant (t.fx.sendSpace). Pas de mesure dans
    // js/band-levels.js (pas de notes à jouer) : volume de la piste (dB) par module, mesuré par rendu complet des 10
    // modèles Ambient (tools/render-band-song.js, SOLO=ambient, présence « Présent ») pour que le musicien reste un fond
    // environ 7 LU sous les autres musiciens (à 0,8, il les couvrait de 4 à 16 dB ; 4 LU dessous, encore un peu fort à l'écoute)
    ambient: { eq: eq({ hp: 40 }), pan: 0, vol: { jardin: -16, paysage: -18, fresque: -14.5 } },
  };
  /**
   * Orchestre (musique de film) : placement sur scène (violons à gauche, violoncelles et contrebasses à droite, bois au
   * centre) et réverbe par famille : les cordes plus loin dans la salle, les bois puis les cuivres au milieu ; la harpe,
   * les claviers et les cloches baignent dans la salle. Le piano (rôle keys) reste proche.
   */
  const ORCH_SEAT = {
    vl1: [-0.45, 0.42], vlt: [-0.45, 0.42], vlp: [-0.45, 0.4], vs: [-0.2, 0.36], vl2: [-0.2, 0.42], va: [0.15, 0.42],
    vc: [0.35, 0.4], vcs: [0.35, 0.36], cb: [0.5, 0.36], cbp: [0.5, 0.34],
    fl: [-0.1, 0.36], pic: [-0.1, 0.36], ob: [0.1, 0.34], cl: [-0.15, 0.34], bn: [0.15, 0.34],
    hn: [-0.3, 0.32], tp: [0.1, 0.3], tb: [0.3, 0.3], tu: [0.4, 0.28],
    hp: [-0.35, 0.45], gl: [0.25, 0.5], ma: [0.2, 0.45], bl: [-0.2, 0.55], syn: [0, 0.4],
  };
  const ORCH_HP = { cb: 30, cbp: 30, tu: 30, vc: 45, vcs: 45, bn: 45, tb: 50, hn: 60, hp: 40 };
  function orchRule(part) {
    const [pan, hall] = ORCH_SEAT[part] || [0, 0.4];
    return { lu: -24, eq: eq({ hp: ORCH_HP[part] || 90 }), hall, pan };
  }
  /**
   * Section de cuivres (js/horns.js) : chaque membre à sa place dans la section (pan de la formation, resserré), un passe-haut
   * selon son registre, un peu de salle ; un peu plus bas qu'un musicien Cuivres seul (ils jouent à plusieurs).
   */
  function hornsRule(key) {
    const H = SS.horns;
    const fk = H ? H.fromKeys([key]) : null;
    const p = fk ? H.players(fk.form, fk.add).find((x) => x.id === fk.ids[0]) : null;
    return { lu: -22, eq: eq({ hp: p ? H.INST[p.i].hp : 120, lm: [450, -2, 1], hm: [2200, 1.5, 1] }), comp: comp(-18, 2.5, 0.006, 0.12, 1), hall: 0.28, pan: p ? +(p.pan * 0.8).toFixed(2) : 0 };
  }
  // percussionniste : un peu plus loin et plus écarté que le batteur
  const PERC_SHIFT = { lu: -2, pan: 1.3 };

  /** EDM et techno : le drop doit être large. Chorus plus marqué sur l'arpège, le lead, la nappe et les claviers (mix, vitesse, profondeur ; remplace celui du rôle). */
  const WIDE = { pad: [0.8, 0.4, 0.6], strings: [0.6, 0.5, 0.55], keys: [0.5, 0.6, 0.45], arp: [0.65, 0.45, 0.55], lead: [0.55, 0.55, 0.55], vox: [0.35, 0.6, 0.4], guitar: [0.45, 0.7, 0.45] };

  /** Techno : la basse et les nappes sont déjà plus larges (grande reverb, arpège analogique) ; un peu moins de chorus sur la nappe et l'arpège. */
  const WIDE_TECHNO = { ...WIDE, pad: [0.6, 0.4, 0.55], strings: [0.5, 0.5, 0.5], arp: [0.5, 0.45, 0.5] };

  /** EDM et techno : charleston, cymbales et arpège plus écartés (le centre est pris par le kick, la caisse claire, la basse et le lead). */
  const WIDE_PAN = { 'drums:hh': 0.5, 'drums:oh': -0.5, 'drums:rd': -0.55, 'drums:cr': -0.45, arp: 0.4 };

  /** Réglages propres au style : espace, sidechain, volume visé. */
  const STYLE = {
    synthwave: {
      returns: { plate: { size: 1.6, predelay: 0.015, hp: 250, lp: 8500 }, hall: { size: 3.2, predelay: 0.035, hp: 300, lp: 6000 }, echo: { time: '3/16', feedback: 0.32, hp: 250, lp: 4000 } },
      plate: 1.25, // grosse caisse claire « années 80 »
      hall: 1.1,
      sc: { bass: 0, pad: 0.25, strings: 0.2, keys: 0 },
      loud: -9.5, // volume court terme visé pour la partie la plus forte (LUFS)
      drive: 7,
    },
    edm: {
      returns: { plate: { size: 1.2, predelay: 0.01, hp: 300, lp: 9500 }, hall: { size: 2.5, predelay: 0.025, hp: 350, lp: 7000 }, echo: { time: '3/16', feedback: 0.35, hp: 300, lp: 5000 } },
      plate: 0.7,
      hall: 1,
      sc: { bass: 0.7, pad: 0.5, strings: 0.45, keys: 0.35 },
      lu: { bass: 2.5 }, // la basse sidechainée sur les contretemps paraît plus discrète
      chorus: WIDE,
      pan: WIDE_PAN,
      loud: -8.5,
      drive: 8,
    },
    // techno mélodique : grande reverb sombre, écho en croche pointée, sidechain fort sur la basse « et-a »
    techno: {
      returns: { plate: { size: 1.1, predelay: 0.01, hp: 300, lp: 9000 }, hall: { size: 4.2, predelay: 0.03, hp: 300, lp: 5500 }, echo: { time: '3/16', feedback: 0.42, hp: 300, lp: 4500 } },
      plate: 0.6,
      hall: 1.15,
      sc: { bass: 0.75, pad: 0.55, strings: 0.45, keys: 0.3, arp: 0.25, fx: 0.3 },
      lu: { bass: 2.5 },
      chorus: WIDE_TECHNO,
      pan: WIDE_PAN,
      loud: -8.5,
      drive: 8,
    },
    // ambient : très grande salle claire, écho long, pas de sidechain, de la dynamique (volume visé plus bas)
    ambient: {
      returns: { plate: { size: 1.8, predelay: 0.02, hp: 250, lp: 8000 }, hall: { size: 5, predelay: 0.05, hp: 250, lp: 6500 }, echo: { time: '3/8', feedback: 0.45, hp: 300, lp: 4000 } },
      plate: 0.6,
      hall: 1.35,
      sc: { bass: 0, pad: 0, strings: 0, keys: 0 },
      loud: -13,
      drive: 4,
    },
    // styles de nov. 2026
    // pop-rock : salle moyenne, caisse claire présente, pas de sidechain, fort sans écraser
    pop: {
      returns: { plate: { size: 1.4, predelay: 0.015, hp: 250, lp: 9000 }, hall: { size: 2.4, predelay: 0.03, hp: 300, lp: 6500 }, echo: { time: '1/8', feedback: 0.25, hp: 300, lp: 4500 } },
      plate: 1,
      hall: 0.85,
      sc: { bass: 0, pad: 0.1, strings: 0, keys: 0 },
      loud: -9.5,
      drive: 7,
    },
    // funk et disco : sec et serré, un peu de pompe sur les nappes et les cordes
    funk: {
      returns: { plate: { size: 1.1, predelay: 0.01, hp: 300, lp: 9500 }, hall: { size: 2.2, predelay: 0.025, hp: 300, lp: 7000 }, echo: { time: '1/8', feedback: 0.22, hp: 300, lp: 5000 } },
      plate: 0.7,
      hall: 0.75,
      sc: { bass: 0.15, pad: 0.3, strings: 0.25, keys: 0.1 },
      chorus: WIDE,
      loud: -9.5,
      drive: 7,
    },
    // French touch / filter house : tout pompe sur la grosse caisse (sauf elle), saturation douce sur la basse et la
    // batterie, salle courte ; choisi par le modèle (mix: 'frenchtouch' dans js/band-presets.js), quel que soit le style
    frenchtouch: {
      returns: { plate: { size: 0.9, predelay: 0.01, hp: 300, lp: 9000 }, hall: { size: 1.8, predelay: 0.02, hp: 350, lp: 6500 }, echo: { time: '3/16', feedback: 0.3, hp: 300, lp: 4500 } },
      plate: 0.6,
      hall: 0.7,
      sc: { bass: 0.8, pad: 0.7, strings: 0.7, keys: 0.6, guitar: 0.6, brass: 0.6, arp: 0.5, lead: 0.35, vox: 0.4, fx: 0.5, perc: 0.4 },
      // la grosse caisse devant, charleston discret, la boucle (cordes, guitare) bien présente, talkbox posé dedans
      // (mesuré au drop de « Disque rayé », 2026-12-04)
      lu: { 'drums:bd': 6, 'drums:sd': -3, 'drums:cp': -1, 'drums:hh': -4, 'drums:oh': -5, bass: 2.5, strings: 3, brass: 0, guitar: 6, vox: -4, fx: -12 },
      dist: {
        bass: { dist: 0.5, distMode: 'soft', distDrive: 0.45, distTone: 8000 },
        'drums:bd': { dist: 0.6, distMode: 'soft', distDrive: 0.5, distTone: 10000 },
        'drums:sd': { dist: 0.4, distMode: 'soft', distDrive: 0.4, distTone: 9000 },
        'drums:cp': { dist: 0.4, distMode: 'soft', distDrive: 0.4, distTone: 9000 },
      },
      loud: -8.5,
      drive: 8,
    },
    // hip-hop et lo-fi : salle petite et sombre, écho en croche, plus de dynamique
    hiphop: {
      returns: { plate: { size: 1.2, predelay: 0.015, hp: 250, lp: 6500 }, hall: { size: 2.6, predelay: 0.03, hp: 300, lp: 5000 }, echo: { time: '1/8', feedback: 0.3, hp: 300, lp: 3500 } },
      plate: 0.8,
      hall: 0.9,
      sc: { bass: 0, pad: 0.15, strings: 0, keys: 0 },
      loud: -11,
      drive: 6,
    },
    // drum & bass : large, sidechain franc sur la basse et les nappes, fort comme l'EDM
    dnb: {
      returns: { plate: { size: 1.1, predelay: 0.01, hp: 300, lp: 9500 }, hall: { size: 3.6, predelay: 0.03, hp: 300, lp: 6500 }, echo: { time: '3/16', feedback: 0.35, hp: 300, lp: 5000 } },
      plate: 0.7,
      hall: 1.1,
      sc: { bass: 0.45, pad: 0.45, strings: 0.35, keys: 0.25 },
      lu: { bass: 1.5 },
      chorus: WIDE,
      pan: WIDE_PAN,
      loud: -8.5,
      drive: 8,
    },
    // latin, afro, reggae : percussions écartées, écho dub, basse pleine
    latin: {
      returns: { plate: { size: 1.3, predelay: 0.015, hp: 250, lp: 9000 }, hall: { size: 2.6, predelay: 0.03, hp: 300, lp: 6500 }, echo: { time: '3/16', feedback: 0.35, hp: 300, lp: 4500 } },
      plate: 0.8,
      hall: 0.9,
      sc: { bass: 0.2, pad: 0.25, strings: 0.2, keys: 0 },
      loud: -9.5,
      drive: 7,
    },
    // soul et jazz : salle chaleureuse, pas de sidechain, de la dynamique
    soul: {
      returns: { plate: { size: 1.5, predelay: 0.02, hp: 220, lp: 8000 }, hall: { size: 2.8, predelay: 0.035, hp: 250, lp: 6000 }, echo: { time: '1/8', feedback: 0.2, hp: 300, lp: 4000 } },
      plate: 1,
      hall: 1,
      sc: { bass: 0, pad: 0, strings: 0, keys: 0 },
      loud: -11,
      drive: 5,
    },
  };
  // électro saturée (modèle « Court-circuit ») : même traitement que la French touch, mais caisse claire et grosse caisse
  // plus en avant, riff de stabs et lead posés derrière (mesuré au drop, 2026-12-04) ; montée saturée (fx) −12 dB
  // (seule, elle sonnait aussi fort que tout le morceau)
  STYLE.electrosat = { ...STYLE.frenchtouch, lu: { ...STYLE.frenchtouch.lu, 'drums:bd': 8, 'drums:sd': 0, 'drums:cp': 0, keys: -2, lead: -5 } };
  // électro baroque (« Couronne d'acier ») : la même, mais l'orgue qui ouvre le morceau seul doit porter (+11 dB), grosse caisse un peu moins saturée en avant
  STYLE.electrobaroque = { ...STYLE.electrosat, lu: { ...STYLE.electrosat.lu, 'drums:bd': 4, keys: 9 } };
  // clichés (pop de Noël) : le « mur de son » des années 60 revu en 90, grande salle claire, pas de sidechain
  STYLE.cliches = {
    returns: { plate: { size: 1.8, predelay: 0.02, hp: 250, lp: 9000 }, hall: { size: 3.6, predelay: 0.035, hp: 280, lp: 7500 }, echo: { time: '1/8', feedback: 0.2, hp: 300, lp: 4500 } },
    plate: 1.35,
    hall: 1.5,
    sc: { bass: 0, pad: 0, strings: 0, keys: 0 },
    lu: { keys: 6, lead: -1, strings: 1.5 }, // le piano en accords répétés est le moteur : devant ; la mélodie un peu en retrait
    loud: -10,
    drive: 6,
  };
  STYLE.zero = STYLE.pop; // « Créer de zéro » : un mix pop, neutre (batterie acoustique, peu d'effets)
  // musique de film : orchestre sans batterie, pas de sidechain ; mastering doux (de la place pour le dialogue)
  STYLE.film = { ...STYLE.synthwave, sc: { bass: 0, pad: 0, strings: 0, keys: 0 }, drive: 1 };
  // volume visé : la référence commune (js/mixref.js), partagée avec Auto Mix, le bilan et le Mastering
  for (const id in STYLE) if (SS.mixRef.of(id)) STYLE[id].loud = SS.mixRef.of(id).loud;

  // gestion du gain : le mix arrive au master vers −18 LUFS, crêtes vers −6 dBFS (marge pour la glue et le limiteur)
  const HEADROOM = -11;
  const dbToGain = (db) => Math.pow(10, db / 20);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = (v, n = 3) => +v.toFixed(n);

  /** Règle d'une piste Band (rôle, élément de batterie) ou null. */
  function ruleOf(track) {
    const key = track.band && track.band.key;
    if (!key) return null;
    const [role, sound] = key.split(':');
    if (role === 'drums' || role === 'perc') {
      const r = DRUM[sound] || DRUM.perc;
      return role === 'perc' ? { ...r, lu: r.lu + PERC_SHIFT.lu, pan: clamp((r.pan || 0) * PERC_SHIFT.pan, -0.6, 0.6) } : r;
    }
    if (role === 'orch') return orchRule(sound);
    if (role === 'horns') return hornsRule(sound);
    return INST[role] || null;
  }

  /** Niveau mesuré du son de la piste (js/band-levels.js), ou null si inconnu (instrument choisi hors catalogue). */
  /**
   * Corrections d'écoute (dB ajoutés au volume mesuré) : sons très percussifs dont le LUFS intégré, mesuré sur des notes
   * qui s'éteignent vite, sous-estime le volume perçu. Glockenspiel VSCO : mesuré −41 LUFS, mais 8 dB au-dessus du
   * piano dans la chanson « Grelots de minuit » (rendu solo comparé) ; +8 le remet juste au-dessus du piano.
   */
  const LEVEL_TRIM = { vsco_glockenspiel: 8 };
  function measured(levelKey, isDrum, field = 0) {
    const L = SS.BAND_LEVELS;
    if (!L || !levelKey) return null;
    const v = (isDrum ? L.drum : L.inst)[levelKey];
    if (!v) return null;
    return v[field] + (field === 0 && !isDrum ? LEVEL_TRIM[levelKey.split('|')[1]] || 0 : 0);
  }

  /**
   * Mixe les pistes créées par Band. `tracks` : pistes du projet (avec t.band) ; `levelKeys` : Map id -> clé de
   * mesure ; `style` : 'synthwave' | 'edm' | 'techno'. Modifie volume, mix, fx et nudge des pistes.
   */
  /** Réglage de mix d'un modèle qui a le sien (preset.mix, ex. 'frenchtouch'), sinon celui du style. */
  function mixStyleOf(tracks, style) {
    const t = tracks.find((x) => x.band && x.band.preset);
    const st = t && SS.Band && SS.Band.STYLES.find((y) => y.id === (t.band.style || style));
    const pr = st && st.presets.find((y) => y.id === t.band.preset);
    return pr && pr.mix && STYLE[pr.mix] ? pr.mix : style;
  }
  function mixTracks(tracks, levelKeys, style) {
    const S = STYLE[mixStyleOf(tracks, style)] || STYLE.synthwave;
    const roles = new Set(tracks.map((t) => t.band && t.band.key.split(':')[0]));
    const kick = tracks.find((t) => t.band && t.band.key === 'drums:bd');
    tracks.forEach((t) => {
      const r = ruleOf(t);
      if (!r) return;
      const role = t.band.key.split(':')[0];
      const m = measured(levelKeys.get(t.id), t.type === 'drum');
      // décalage du style : par élément (« drums:bd ») ou par rôle
      // décalage du plan du modèle (js/band-songs.js, plan.lu[rôle], en dB : effets plus discrets…)
      const plan = SS.BandSongs && t.band.preset && SS.BandSongs[t.band.preset];
      const off = ((S.lu && (S.lu[t.band.key] ?? S.lu[role])) || 0) + ((plan && plan.lu && plan.lu[role]) || 0);
      if (m != null) t.volume = round(clamp(dbToGain(r.lu + off + HEADROOM - m), 0.01, 2));
      else if (r.vol && r.vol[t.instrument] != null) t.volume = round(dbToGain(r.vol[t.instrument] + off));
      // piano et guitare de part et d'autre ; sans guitare, le piano reste plus près du centre
      let pan = (S.pan && S.pan[t.band.key]) ?? (r.pan || 0);
      if (role === 'keys' && !roles.has('guitar')) pan = 0.12;
      if (role === 'arp' && roles.has('keys') && !roles.has('guitar')) pan = -0.3;
      t.mix = { ...JSON.parse(JSON.stringify(SS.MIX_DEFAULTS)), pan, eq: JSON.parse(JSON.stringify(r.eq || SS.MIX_DEFAULTS.eq)) };
      if (r.comp) {
        t.mix.comp = { ...r.comp };
        // seuil calé sous la crête mesurée du son (le compresseur est avant le fader) : 3 à 6 dB de réduction sur
        // les coups forts, quel que soit le niveau d'origine de l'instrument
        const pk = measured(levelKeys.get(t.id), t.type === 'drum', 1);
        if (pk != null && r.below) t.mix.comp.th = round(clamp(pk - r.below, -50, -1), 1);
      }
      // batterie : limiteur-écrêteur 3 dB sous la crête du son ; arrondit l'attaque (la partie la plus pointue du
      // mix) pour que le mastering n'ait pas à écraser tout le morceau à cause d'elle
      const pkD = t.type === 'drum' ? measured(levelKeys.get(t.id), true, 1) : null;
      if (pkD != null && ['bd', 'sd', 'cp', 'lt', 'mt', 'ht'].includes(t.band.key.split(':')[1])) t.mix.lim = { on: true, ceil: round(clamp(pkD - 3, -40, -0.5), 1), rel: 0.05 };
      const fx = { ...(t.fx || {}) };
      delete fx.room;
      delete fx.delay;
      const isSnare = role === 'drums' && ['sd', 'cp'].includes(t.band.key.split(':')[1]);
      if (r.plate) fx.sendPlate = round(Math.min(1, r.plate * (isSnare ? S.plate : 1)), 2);
      if (r.hall) fx.sendHall = round(Math.min(1, r.hall * S.hall), 2);
      if (r.echo) fx.sendEcho = r.echo;
      const ch = (S.chorus && S.chorus[role]) || r.chorus;
      if (ch) Object.assign(fx, { chorus: ch[0], chorusRate: ch[1], chorusDepth: ch[2] });
      // effets qui font partie du son du preset (distorsion de la basse tronçonneuse, phaser du piano house…)
      if (t.type === 'instrument') for (const k of Object.keys(fx)) if (k.startsWith('dist')) delete fx[k]; // batterie : celle du kit reste
      const pf = t.type === 'instrument' && SS.presetFx ? SS.presetFx(t.family, t.instrument) : null;
      if (pf) for (const [k, v] of Object.entries(pf)) if (k.startsWith('dist') || k.startsWith('phaser')) fx[k] = v;
      // saturation du style (French touch) là où le son n'en a pas déjà une
      const sd = S.dist && (S.dist[t.band.key] || S.dist[role]);
      if (sd && !(fx.dist > 0)) Object.assign(fx, sd);
      const sc = S.sc[role];
      if (kick && sc) Object.assign(fx, { scSource: kick.id, scDepth: sc, scRelease: role === 'bass' ? 0.16 : 0.22 });
      else if (fx.scSource && !sc) delete fx.scSource;
      // effets écrits dans le plan du modèle (js/band-songs.js, plan.fx[rôle] : phaser du drone, écho de la basse…)
      const planFx = SS.BandSongs && t.band.preset && SS.BandSongs[t.band.preset] && SS.BandSongs[t.band.preset].fx;
      if (planFx && planFx[role]) Object.assign(fx, planFx[role]);
      // effets retouchés dans l'assistant (pastilles sous le son de l'instrument, js/wizfx.js) : par-dessus ceux du modèle
      if (t.band.fxo) Object.assign(fx, t.band.fxo);
      for (const [k, v] of Object.entries(fx)) if (v === SS.FX_DEFAULTS[k]) delete fx[k];
      if (Object.keys(fx).length) t.fx = fx;
      else delete t.fx;
      // jeu humain : caisse claire et clap légèrement en retard
      if (t.band.key === 'drums:sd') t.nudge = 7;
      if (t.band.key === 'drums:cp') t.nudge = 4;
    });
  }

  /** Bus partagés et master du projet (chanson complète). `drive` : gain d'entrée du mastering (dB). */
  function mixMaster(project, style, drive) {
    const S = STYLE[mixStyleOf(project.tracks || [], style)] || STYLE.synthwave;
    project.returns = SS.cleanReturns(S.returns);
    const master = JSON.parse(JSON.stringify(SS.MASTER_DEFAULTS));
    master.volume = 1;
    master.mix.eq = eq({ hp: 25, lm: [300, -1, 0.7], high: [11000, 3.5] });
    master.mix.comp = comp(-10, 2, 0.03, 0.2, 0, 8); // « glue » : 1 à 2 dB de réduction sur les passages forts
    master.mix.lim = { ...master.mix.lim, on: false }; // le limiteur du mastering prend le relais
    const club = style === 'edm' || style === 'techno';
    master.mastering = { on: true, drive, ceiling: -1, width: style === 'edm' || style === 'techno' ? 1.35 : 1.12, mono: club ? 120 : 100, release: club ? 0.12 : 0.18, clip: 0.5 };
    project.master = master;
  }

  /** Gain d'entrée du mastering : mesuré pour chaque chanson (js/band-drive.js), sinon la valeur du style. */
  const driveFor = (presetId, style) => (SS.BAND_DRIVE && SS.BAND_DRIVE[presetId]) ?? (STYLE[style] || STYLE.synthwave).drive;

  return { mixTracks, mixMaster, driveFor, STYLE, DRUM, INST, ruleOf };
})();
