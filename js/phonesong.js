/*
 * Nouvelle chanson sur téléphone (telephone.html, js/phone.js) : la recette de la chanson et sa construction, sans DOM.
 *
 * La recette tient en peu de choses : tempo, tonalité, musiciens (batterie, basse, clavier) et liste des scènes.
 * Elle est jouée par le même moteur que l'assistant « Nouvelle chanson » : le plan « Créer de zéro » (SS.BandSongs.zero,
 * ses parties par scène), SS.bandSong.build pour les notes, js/bandmix.js pour le mixage. La chanson obtenue est un projet
 * ordinaire : elle s'ouvre telle quelle dans la Grille. La recette y est rangée (project.phone) pour être reprise
 * sur le téléphone.
 *
 *   recipe = { v: 1, style, tempo, tonic: 0..11, mode: 'major' | 'minor', mus: { drums, bass, bass2, keys, keys2, pad, pad2, horns, horns2, guitar, guitar2 }, scenes: ['intro', 'verse', …] }
 *   guitar : Guitariste ; son pick choisit la guitare (guitarOf), ses parties sont des motifs de js/guitarist.js (« g:… », « r:… »,
 *     accords plaqués) ou, pour une électrique, des jeux de solo (« m:solo »…)
 *   horns : Cuivres ; son pick choisit une section (formation de js/horns.js) ou un soliste (hornOf), ses parties sont des jeux
 *     de la section (sig, swell, m21…) ou du soliste (solo, hook, answer, riff, long, rise)
 *   mus[id] = { on, pick, tok, name } : pick = indice du son dans la liste du musicien (sounds), tok = ce son par son nom
 *     (relu d'abord : la liste peut s'allonger), name = nom choisi (Renommer), snd = son imposé hors de la liste (l'Arpège de la
 *     Session jam, js/jampanel.js).
 *     « keys2 » : un second Clavier (PLAYERS)
 *   parts = { [type de scène]: { [musicien]: motif | 'off' } } : la partie jouée par chaque musicien dans chaque type de
 *     scène (onglet Scènes) ; absente, le musicien joue la partie du plan. Les scènes de même type (deux couplets)
 *     jouent la même partie, comme dans l'assistant.
 *   edits = { [type de scène]: { drums: { K, S, C?, H, O }, bass: [[pas, durée, ligne, vélocité]], keys: 'motif' } } : la partie
 *     retouchée dans l'écran Pas (ou jouée au doigt dans Jouer), une mesure qui se répète sur la scène. Batterie : pistes de
 *     16 caractères (x o . -) de la grille de l'assistant ; basse : notes d'un motif écrit (js/mybass.js, lignes par rapport
 *     à l'accord) ; clavier : motif réécrit du Clavier (16 jetons, js/keyboardist.js). Une partie « Ne joue pas » l'emporte.
 *   types = { [type de scène]: { name, color } } : nom choisi (Renommer) ; « verse2 », « chorus3 »… sont des scènes
 *     dupliquées, des types indépendants avec leur couleur (nom de la palette --c-*).
 *   cover = { name, src, spans, doubt } : une reprise d'un MP3 (js/phonereprise.js) : le MP3 dans « Mes sons », le passage
 *     repris par chaque scène et les accords encore douteux.
 */
window.SS = window.SS || {};
SS.phoneSong = (() => {
  const B = () => SS.Band;
  const K = () => SS.phoneKey; // tonalité et modes (js/phonekey.js)
  /** La tonique écrite comme dans SS.TONIC_NAMES (Do♯ mineur, mais Ré♭ majeur). */
  const tonicName = (r) => SS.TONIC_NAMES[K().famOf(r.mode)][r.tonic];
  const PRESET = 'zero'; // inspiration « Créer de zéro » : la structure des scènes (longueurs, accords du Pop rock)
  const VERSION = 1;
  const TEMPO_MIN = 40;
  const TEMPO_MAX = 240;

  /* ---------- Mesure de la chanson : 4/4, 3/4, 5/4, 6/8 ou 12/8 (recipe.meter, absent = 4/4) ----------
   * Toute la chanson la suit, comme dans l'assistant (js/bandsong.js setMeter) : motifs proposés, pas par mesure de
   * l'écran Pas (16, 12, 20 ou 24 doubles-croches), longueur des pistes. Le tempo reste compté à la noire. */
  const METERS = ['4/4', '3/4', '5/4', '6/8', '12/8'];
  const SPB_OF = { '4/4': 16, '3/4': 12, '5/4': 20, '6/8': 12, '12/8': 24 };
  /** Mesure d'une recette (ou de tout objet { meter }) ; '4/4' pour un style seul ou une recette sans mesure. */
  const meterOf = (x) => (x && typeof x === 'object' && METERS.includes(x.meter) ? x.meter : '4/4');
  /** Pas (doubles-croches) par mesure. */
  const spbOf = (x) => SPB_OF[meterOf(x)];
  /** Pas d'une page de l'écran Pas : 8 en 4/4 et 5/4 (deux temps ; en 5/4, la 3e page n'a que le 5e temps), 6 ailleurs (un temps de 6/8 ou de 12/8, un temps et demi de 3/4). */
  const pageOf = (x) => (['4/4', '5/4'].includes(meterOf(x)) ? 8 : 6);
  /** Le pas `i` de la mesure : son repère au-dessus de la grille (temps en x/4, croche en x/8) et s'il ouvre un temps. */
  function stepMark(x, i) {
    const m = meterOf(x);
    const j = i % SPB_OF[m];
    if (m === '6/8' || m === '12/8') return { lab: j % 2 ? '' : String(j / 2 + 1), beat: j % 6 === 0 };
    return { lab: j % 4 ? '' : String(j / 4 + 1), beat: j % 4 === 0 };
  }
  /** Règle le téléphone et le moteur sur la mesure de cette recette (à appeler quand la chanson en cours change). */
  let CUR = '4/4'; // mesure de la chanson en cours
  let STEPS = 16; // ses pas par mesure : 16 en 4/4, 12 en 3/4 et 6/8, 20 en 5/4, 24 en 12/8
  function useMeter(x) {
    CUR = meterOf(x);
    STEPS = spbOf(x);
    if (SS.bandSong && SS.bandSong.setMeter) SS.bandSong.setMeter(meterOf(x));
  }
  /**
   * Change la mesure de la chanson. Les parties écrites (Pas, Jouer) ne tombent plus juste : elles sont effacées ; un motif
   * choisi qui n'existe pas dans la nouvelle mesure revient au plan (★ de la scène). Rend false si rien ne change.
   */
  function setMeter(r, m) {
    if (!METERS.includes(m) || m === meterOf(r)) return false;
    if (m === '4/4') delete r.meter;
    else r.meter = m;
    useMeter(r);
    r.edits = {};
    delete r.wheels; // la Rhythm Wheel tourne en mesures à 4 temps
    Object.entries(r.parts || {}).forEach(([sc, row]) => Object.entries(row).forEach(([mu, v]) => v !== 'off' && !motifs(mu, r).includes(v) && delete row[mu]));
    Object.keys(r.parts || {}).forEach((sc) => !Object.keys(r.parts[sc]).length && delete r.parts[sc]);
    return true;
  }
  /** Nombre de parties écrites (Pas, Jouer) de la recette, que changer de mesure effacerait. */
  const editCount = (r) => Object.values(r.edits || {}).reduce((n, row) => n + Object.keys(row || {}).length, 0);

  /** Les musiciens du téléphone, dans l'ordre de l'écran ; couleurs adoucies (30 % de la couleur, le reste en gris) ;
   * vivid : la couleur vive, pour le trait à gauche de l'écran Musiciens. */
  const MUSICIANS = [
    { id: 'drums', label: 'Batterie', icon: '🥁', color: 'color-mix(in srgb, var(--c-pink) 30%, var(--c-muted))', vivid: 'var(--c-pink)' },
    { id: 'bass', label: 'Basse', icon: '🎸', color: 'color-mix(in srgb, var(--c-green) 30%, var(--c-muted))', vivid: 'var(--c-green)' },
    { id: 'keys', label: 'Clavier', icon: '🎹', color: 'color-mix(in srgb, var(--c-yellow) 30%, var(--c-muted))', vivid: 'var(--c-yellow)' },
    // téléphone seulement : la nappe (cordes ou pad) du modèle, absente au départ (offAtStart)
    { id: 'pad', label: 'Nappe', icon: '🎻', color: 'color-mix(in srgb, var(--c-blue) 30%, var(--c-muted))', vivid: 'var(--c-blue)', offAtStart: true },
    // téléphone seulement : une section de cuivres (js/horns.js) ou un soliste (mélodie du moteur, js/melody.js)
    { id: 'horns', label: 'Cuivres', icon: '🎺', color: 'color-mix(in srgb, var(--c-orange) 30%, var(--c-muted))', vivid: 'var(--c-orange)', offAtStart: true },
    // téléphone seulement : un Guitariste (motifs de js/guitarist.js ; solos de l'électrique : mélodie du moteur)
    { id: 'guitar', label: 'Guitariste', icon: '🎸', color: 'color-mix(in srgb, var(--c-red) 30%, var(--c-muted))', vivid: 'var(--c-red)', offAtStart: true },
    // téléphone seulement : un Soliste (mélodie du moteur, js/melody.js) joué par un bois, un sax, un violon, un harmonica ou un synthé
    { id: 'solo', label: 'Soliste', icon: '🪈', color: 'color-mix(in srgb, var(--c-teal) 30%, var(--c-muted))', vivid: 'var(--c-teal)', offAtStart: true },
    // téléphone seulement : un Arpège (motifs d'Arp One sur les accords de la scène, js/phonearp.js)
    { id: 'arp', label: 'Arpège', icon: '🎼', color: 'color-mix(in srgb, var(--c-violet) 30%, var(--c-muted))', vivid: 'var(--c-violet)', offAtStart: true },
    // un Sampler (le musicien de l'assistant, js/samplerband.js) : une boucle et son jeu par scène ; un seul par chanson
    { id: 'sampler', label: 'Sampler', icon: '🎛', color: 'color-mix(in srgb, var(--c-amber) 30%, var(--c-muted))', vivid: 'var(--c-amber)', offAtStart: true },
  ];
  /**
   * Musiciens de la chanson (écran Musiciens : liste où l'on ajoute et retire) : une Batterie au plus, deux Basses, deux
   * Claviers, deux Nappes, 6 au plus. Le second d'un type (« keys2 ») joue comme un musicien ajouté de l'assistant
   * (identifiant x1, x2, x3 sur sa piste) : sa propre partie dans chaque scène, le ★ de la scène au départ.
   */
  const PLAYERS = ['drums', 'bass', 'bass2', 'keys', 'keys2', 'pad', 'pad2', 'horns', 'horns2', 'guitar', 'guitar2', 'solo', 'solo2', 'arp', 'arp2', 'sampler'];
  /** Musiciens qu'une chanson n'a qu'une fois. */
  const ONLY_ONE = ['drums', 'sampler'];
  const MAX_PLAYERS = 6;
  const SECOND = { bass: 'x1', keys: 'x2', pad: 'x3', horns: 'x5', guitar: 'x7', solo: 'x9', arp: 'x12' };
  /** Musiciens du téléphone seulement (absents des modèles) : identifiant du premier sur ses pistes. */
  const FIRST = { horns: 'x4', guitar: 'x6', solo: 'x8', sampler: 'x10', arp: 'x11' };
  const kindOf = (id) => String(id || '').replace(/2$/, '');
  const ARP = () => SS.phoneArp;
  const isSecond = (id) => /2$/.test(String(id || ''));
  /** Chansons venues de l'ordinateur (js/phonepc.js) : parties « pc:… », musiciens « ordA »… que le téléphone ne sait pas écrire. */
  const PC = () => SS.phonePc;
  const isOrd = (id) => !!PC() && PC().isOrd(id);
  const isPc = (v) => !!PC() && PC().isPc(v);
  /** Nom d'origine d'un musicien : « Clavier », « Clavier 2 ». */
  function playerLabel(id) {
    if (isOrd(id)) return 'Musicien';
    const m = MUSICIANS.find((x) => x.id === kindOf(id));
    return m ? (isSecond(id) ? `${m.label} 2` : m.label) : '';
  }
  /** Nom choisi d'un musicien (Renommer, mus[id].name) ; null s'il garde son nom d'origine. */
  const ownName = (r, id) => (r && r.mus && r.mus[id] && r.mus[id].name) || null;
  /** Fiche d'un musicien de la chanson : { id, kind, label (« Clavier 2 » ou le nom choisi dans r), icon, color }. */
  function playerInfo(id, r) {
    if (isOrd(id)) {
      const ro = (B().ROLES[((r && r.mus[id]) || {}).role] || {}).color;
      const color = ro || 'var(--c-cyan)';
      return { id, kind: 'ord', label: ownName(r, id) || playerLabel(id), icon: '🎵', color: `color-mix(in srgb, ${color} 30%, var(--c-muted))`, vivid: color };
    }
    const m = MUSICIANS.find((x) => x.id === kindOf(id));
    return m ? { ...m, id, kind: m.id, label: ownName(r, id) || playerLabel(id) } : null;
  }
  /** Musiciens présents, dans l'ordre de l'écran. */
  const players = (r) => [...PLAYERS, ...Object.keys(r.mus || {}).filter(isOrd)].filter((id) => r.mus && r.mus[id] && r.mus[id].on).map((id) => playerInfo(id, r));
  /** Le nom est-il déjà celui d'un autre musicien présent (sans tenir compte des majuscules) ? */
  const playerNameTaken = (r, id, name) => players(r).some((m) => m.id !== id && m.label.toLowerCase() === cleanName(name).toLowerCase());
  /** Renomme un musicien ; false si le nom est vide ou déjà pris. Son nom d'origine efface le nom choisi. */
  function renamePlayer(r, id, name) {
    const s = cleanName(name);
    if (!r.mus || !r.mus[id] || !s || playerNameTaken(r, id, s)) return false;
    if (s === playerLabel(id)) delete r.mus[id].name;
    else r.mus[id].name = s;
    return true;
  }
  /** Peut-on ajouter un musicien de ce type ? */
  function canAdd(r, kind) {
    if (players(r).length >= MAX_PLAYERS || !MUSICIANS.some((m) => m.id === kind)) return false;
    if (!r.mus[kind].on) return true;
    return !ONLY_ONE.includes(kind) && !r.mus[kind + '2'].on;
  }
  /** Ajoute un musicien de ce type (le premier libre) ; son identifiant, ou null. */
  function addPlayer(r, kind) {
    if (!canAdd(r, kind)) return null;
    const id = r.mus[kind].on ? kind + '2' : kind;
    r.mus[id] = { on: true, pick: 0 };
    forget(r, id);
    return id;
  }
  /** Retire un musicien : ses parties et ses retouches sont oubliées. */
  function removePlayer(r, id) {
    if (!r.mus[id]) return;
    if (isOrd(id)) delete r.mus[id];
    else r.mus[id] = { on: false, pick: 0 };
    forget(r, id);
    setMixer(r, id, null);
  }
  function forget(r, id) {
    ['parts', 'edits', 'arp'].forEach((k) => Object.keys(r[k] || {}).forEach((sc) => {
      delete r[k][sc][id];
      if (!Object.keys(r[k][sc]).length) delete r[k][sc];
    }));
  }
  /** Identifiant du musicien sur sa piste (band.musician) : celui du modèle, ou x1/x2/x3 pour le second d'un type. */
  const bandMuOf = (id, r) => (isSecond(id) ? SECOND[kindOf(id)] : FIRST[kindOf(id)] || musician(kindOf(id), r).id);
  /** Identifiant d'instrument de l'assistant (« musicien:clé », js/bandsong.js) : réglages parts[section].inst[id]. */
  const instOf = (id, r, key = null) => `${bandMuOf(id, r)}:${key || (kindOf(id) === 'horns' || kindOf(id) === 'solo' ? 'lead' : ['guitar', 'sampler', 'arp'].includes(kindOf(id)) ? kindOf(id) : musician(kindOf(id), r).role)}`;
  /** Musicien de la chanson qui joue une piste construite (« keys2 »), ou null. */
  function playerOfTrack(t) {
    if (t && typeof t.tel === 'string') return t.tel; // chanson de l'ordinateur reprise au téléphone (js/phonepc.js)
    const role = roleOf(t);
    const hm = t && t.band && t.band.musician;
    if ((role === 'horns' || role === 'lead') && (hm === 'x4' || hm === 'x5')) return hm === 'x4' ? 'horns' : 'horns2'; // Cuivres du téléphone
    if ((role === 'guitar' || role === 'lead') && (hm === 'x6' || hm === 'x7')) return hm === 'x6' ? 'guitar' : 'guitar2'; // Guitariste du téléphone (son solo : piste lead)
    if (role === 'lead' && (hm === 'x8' || hm === 'x9')) return hm === 'x8' ? 'solo' : 'solo2'; // Soliste du téléphone
    if (role === 'arp') return hm === 'x11' ? 'arp' : hm === 'x12' ? 'arp2' : null; // Arpège du téléphone
    if (role === 'sampler') return hm === 'x10' ? 'sampler' : null; // Sampler du téléphone (celui de l'assistant : non)
    if (role === 'guitar') return null; // Guitariste d'une chanson de l'assistant
    if (!MUSICIANS.some((m) => m.id === role)) return null;
    return /^x\d+$/.test((t.band && t.band.musician) || '') ? role + '2' : role;
  }
  /** Change le son d'un musicien ; pour un Cuivres, les parties que sa nouvelle façon de jouer n'a pas sont oubliées. */
  function setPick(r, id, i) {
    if (!r.mus[id] || isOrd(id)) return;
    delete r.mus[id].son; // le son de l'ordinateur laisse la place
    const list = sounds(id, r);
    if (kindOf(id) === 'sampler') {
      const o = list[Math.round(+i) || 0];
      if (o && o.tok !== r.mus[id].tok) delete r.mus[id].cut; // découpe au doigt : propre à un son
      if (o) r.mus[id].tok = o.tok;
      r.mus[id].pick = Math.max(0, list.findIndex((x) => x.tok === r.mus[id].tok));
      return;
    }
    r.mus[id].pick = Math.max(0, Math.min(list.length - 1, Math.round(+i) || 0));
    r.mus[id].tok = list[r.mus[id].pick].tok;
    if (kindOf(id) !== 'horns' && kindOf(id) !== 'guitar') return; // Soliste : ses jeux ne dépendent pas de son son
    if (kindOf(id) === 'horns' && !hornOf(id, r).solo) Object.keys(r.edits || {}).forEach((sc) => setEdit(r, id, sc, null)); // une section ne joue pas de notes écrites
    const ok = motifs(id, r);
    Object.keys(r.parts || {}).forEach((sc) => {
      const v = r.parts[sc][id];
      if (v && v !== 'off' && !ok.includes(v)) delete r.parts[sc][id];
      if (!Object.keys(r.parts[sc]).length) delete r.parts[sc];
    });
  }
  /** Le musicien a-t-il des parties retouchées (Pas, Jouer) ? */
  const hasEdits = (r, id) => Object.values(r.edits || {}).some((row) => row && row[id]);
  /** Sons de la Nappe : les cordes d'abord, avec des noms simples (les sons du modèle, sans le Juno). */
  /*
   * Cuivres (téléphone seulement). Sa liste de sons choisit la façon de jouer : une section (formation de js/horns.js,
   * celle du style d'abord ; une piste par musicien, jeux et motifs de l'étape Cuivres de l'assistant) ou un soliste
   * (trompette, sax ténor, trombone : une piste « lead » jouée par le moteur de mélodie, js/melody.js, toujours originale).
   * Sur les pistes : musicien x4 (x5 pour le second Cuivres), comme un musicien ajouté de l'assistant.
   */
  const SOLO = [['tp', 'Trompette solo'], ['st', 'Sax ténor solo'], ['tb', 'Trombone solo'], ['sa', 'Sax alto solo'], ['sb', 'Sax baryton solo'], ['hn', 'Cor solo'], ['bt', 'Trombone basse solo'], ['tu', 'Tuba solo']];
  // le moteur écrit dans le registre de la trompette : une octave plus bas pour les ténors et barytons, deux pour le tuba
  const SOLO_SHIFT = { tp: 0, sa: 0, st: -12, tb: -12, sb: -12, hn: -12, bt: -12, tu: -24 };
  /** Décalage (demi-tons) du registre d'un soliste des Cuivres par rapport à la trompette. */
  const soloShift = (inst) => SOLO_SHIFT[inst] || 0;
  const SOLO_JEUX = [['solo', 'Solo'], ['hook', 'Thème'], ['answer', 'Réponse'], ['riff', 'Riff'], ['long', 'Tenues longues'], ['rise', 'Montée']];
  const SOLO_STARS = { intro: ['long', 'hook'], verse: ['answer', 'long'], chorus: ['hook', 'answer'], bridge: ['solo', 'riff'], outro: ['hook', 'long'] };
  const SOLO_PLAN = { chorus: 'hook', bridge: 'solo', outro: 'hook' }; // le modèle : le thème au refrain et à la fin, un solo au pont
  // Soliste : des tenues à l'intro, le thème au refrain, un solo au pont, des tenues pour finir
  const SOLOIST_PLAN = { intro: 'long', chorus: 'hook', bridge: 'solo', outro: 'long' };
  function hornSounds(x) {
    const first = styleOf(x).horns;
    const forms = [...SS.horns.FORMS.filter((f) => f.id === first), ...SS.horns.FORMS.filter((f) => f.id !== first)];
    return [...forms.map((f) => ({ tok: 'f:' + f.id, label: `Section ${f.label}` })), ...SOLO.map(([i, label]) => ({ tok: 's:' + i, label }))];
  }
  /** Façon de jouer d'un Cuivres de la recette : { solo: false, form } ou { solo: true, inst }. */
  function hornOf(id0, x) {
    const list = hornSounds(x);
    const st = x && typeof x === 'object' && x.mus && x.mus[id0];
    const s = list[(st && st.pick) || 0] || list[0];
    return s.tok[0] === 'f' ? { solo: false, form: s.tok.slice(2) } : { solo: true, inst: s.tok.slice(2) };
  }
  /*
   * Guitariste (téléphone seulement). Sa guitare (liste des sons) décide de ses jeux : classique et folk jouent des
   * arpèges et des accords grattés ; les électriques des accords (grattés, étouffés, plaqués), des riffs et des solos.
   * Motifs : ceux du Guitariste de l'assistant (js/guitarist.js) jouables en 4/4 ; solos : mélodie du moteur (js/melody.js,
   * toujours originale), sur une seconde piste « lead » du même musicien. Pistes : musicien x6 (x7 pour le second).
   */
  // [son, nom, électrique, saturée, arpèges seulement] ; les six premières dans leur ordre d'origine (chansons enregistrées).
  // Folk, classique, claire et jazz : des guitares enregistrées (js/libre.js). Un « :nom » après le son le distingue dans la
  // liste sans changer l'instrument (la claire et la Strat funk sont la même guitare, traitée ou non).
  const GUITARS = [
    ['libre_guitar_folk', 'Guitare folk', false],
    ['libre_guitar_nylon', 'Guitare classique', false],
    ['libre_guitar_clean:claire', 'Électrique claire', true],
    ['libre_guitar_jazz', 'Électrique jazz', true],
    ['gm_overdriven_guitar', 'Électrique saturée', true, true],
    ['gm_distortion_guitar', 'Électrique distorsion', true, true],
    // cordes pincées : jouent comme une acoustique (la harpe, la cithare, le psaltérion, le sitar et le koto en arpèges seulement)
    ['gm_electric_guitar_muted', 'Électrique étouffée', true],
    ['vsco_harp', 'Harpe de concert', false, false, true],
    ['vcsl_strumstick', 'Strumstick', false],
    ['vcsl_dantranh', 'Đàn tranh', false, false, true],
    ['vcsl_psaltery_pluck', 'Psaltérion pincé', false, false, true],
    ['gm_banjo', 'Banjo', false],
    ['gm_sitar', 'Sitar', false, false, true],
    ['gm_koto', 'Koto', false, false, true],
    ['libre_guitar_clean', 'Strat funk', true], // claire et compressée, branchée sans ampli (STRAT_MIX)
  ];
  /* Style Funk & Disco, « Basse électrique aux doigts » : le son disco funk, rond, peu d'aigu, l'attaque des doigts
   * gardée (haut-médium) et les notes égalisées (le compresseur du mix). */
  const FUNK_BASS_EQ = { on: true, hp: { on: true, f: 35 }, low: { f: 95, g: 2.5 }, lm: { f: 320, g: -3, q: 1 }, hm: { f: 1100, g: 2.5, q: 0.9 }, high: { f: 4500, g: -5 } };
  function funkBass(proj, sty) {
    if (sty.id !== 'funk') return;
    proj.tracks.forEach((t) => {
      if (t.instrument === 'libre_bass_finger' && kindOf(playerOfTrack(t) || '') === 'bass') t.mix = { ...t.mix, eq: JSON.parse(JSON.stringify(FUNK_BASS_EQ)) };
    });
  }

  /* La « Strat funk » : branchée droit dans la console, comme en studio disco funk : grave coupé, brillance,
   * compresseur rapide qui égalise les coups, ni chorus ni écho. */
  const STRAT_MIX = {
    eq: { on: true, hp: { on: true, f: 220 }, low: { f: 100, g: 0 }, lm: { f: 500, g: -4, q: 0.9 }, hm: { f: 3200, g: 4, q: 0.9 }, high: { f: 7000, g: 3 } },
    comp: { on: true, th: -28, ratio: 4, att: 0.006, rel: 0.09, knee: 6, makeup: 0 },
    trim: 0.25, // l'échantillon est fort : ramené au niveau des autres guitares
  };
  /* Les guitares enregistrées sortent plus fort que les General MIDI qu'elles remplacent : volume de la piste ramené. */
  const GTR_TRIM = { libre_guitar_folk: 0.7, libre_guitar_nylon: 0.7, libre_guitar_clean: 0.63 };
  /** Son des guitares d'un Guitariste : traitement « Strat funk » si c'est elle, sinon le volume de la guitare. */
  function guitarTone(proj, r) {
    proj.tracks.forEach((t) => {
      const id = playerOfTrack(t) || '';
      if (kindOf(id) !== 'guitar' || !r.mus[id]) return;
      const g = guitarOf(id, r);
      if (t.instrument !== g.tok) return; // son de l'ordinateur : laissé tel quel
      if (!g.strat) {
        if (GTR_TRIM[g.tok]) t.volume = Math.round(t.volume * GTR_TRIM[g.tok] * 1000) / 1000;
        return;
      }
      const { eq, comp, trim } = JSON.parse(JSON.stringify(STRAT_MIX));
      t.mix = { ...t.mix, eq, comp };
      t.volume = Math.round(t.volume * trim * 1000) / 1000;
      t.fx = { ...(t.fx || {}), chorus: 0, sendEcho: 0, sendHall: 0.08 };
    });
  }

  /*
   * Bends (électriques) : la corde poussée pendant que la note sonne. Une note écrite porte en 5e valeur
   * { amt: 0.5 | 1 | 1.5 ton, kind: 'hold' (monte et tient) | 'back' (monte et revient) | 'vib' (vibrato) } ;
   * le moteur audio la joue (ev.bend, js/audio.js bendVoice). Le solo du moteur en prend tout seul (autoBends) si
   * l'interrupteur du musicien est allumé (mus[id].bends ; d'office pour les guitares saturées).
   */
  const BEND_AMTS = [0.5, 1, 1.5, 2, 3]; // en tons : 3 tons au plus
  const BEND_KINDS = [['hold', 'Monte et tient'], ['back', 'Monte et revient'], ['vib', 'Vibrato']];
  function cleanBend(b) {
    if (!b || typeof b !== 'object' || !BEND_AMTS.includes(+b.amt)) return null;
    return { amt: +b.amt, kind: BEND_KINDS.some((k) => k[0] === b.kind) ? b.kind : 'hold' };
  }
  /** Ce Guitariste peut-il bender (une électrique) ? */
  const canBend = (r, id) => kindOf(id) === 'guitar' && !!r.mus[id] && guitarOf(id, r).electric;
  /** Bends automatiques dans le solo du moteur : l'interrupteur du musicien, sinon allumé pour les guitares saturées. */
  function bendsOn(r, id) {
    if (!canBend(r, id)) return false;
    const v = r.mus[id].bends;
    return typeof v === 'boolean' ? v : guitarOf(id, r).saturated;
  }
  function setBends(r, id, on) {
    if (canBend(r, id)) r.mus[id].bends = !!on;
  }
  /**
   * Bends du solo du moteur : une note longue sur deux est attaquée un ton plus bas et poussée jusqu'à elle ; la note
   * qui finit une phrase (suivie d'un silence) prend un vibrato. Les autres restent droites.
   */
  function autoBends(events) {
    let long = 0;
    return events.map((e, i) => {
      if (!e || !e.notes || e.notes.length !== 1 || e.bend) return e;
      const nx = events[i + 1];
      const end = !nx || nx.step >= e.step + e.len + 2;
      if (e.len >= 6 && end) return { ...e, bend: { amt: 0.5, kind: 'vib' } };
      if (e.len >= 3 && long++ % 2 === 0) return { ...e, notes: [e.notes[0] - 2], bend: { amt: 1, kind: e.len >= 8 ? 'back' : 'hold' } };
      return e;
    });
  }
  /* ---------- Tenue : ce que la note fait quand on la lâche (doigt levé dans Jouer, fin de note à la lecture) ----------
   * r.mus[id].tenue = 'dry' | 'long' | 'vlong' (absent : Normale, le son tel quel). Elle règle le relâchement (release)
   * du son du musicien : la Batterie n'en a pas, le Juno n'est pas proposé sur le téléphone. */
  const TENUES = [['dry', 'Sèche'], ['normal', 'Normale'], ['long', 'Longue'], ['vlong', 'Très longue']];
  const TENUE_SEC = { dry: 0.04, long: 1.2, vlong: 3 };
  const tenueOf = (r, id) => (r.mus[id] && r.mus[id].tenue) || 'normal';
  function setTenue(r, id, v) {
    if (!r.mus[id] || kindOf(id) === 'drums') return;
    if (v && v !== 'normal' && TENUE_SEC[v]) r.mus[id].tenue = v;
    else delete r.mus[id].tenue;
  }
  /** Relâchement (secondes) d'une tenue pour un son dont le relâchement d'origine est base (null : Normale). */
  const tenueRelease = (v, base) => (v === 'dry' ? Math.min(base, TENUE_SEC.dry) : TENUE_SEC[v] ? Math.max(base, TENUE_SEC[v]) : null);
  /** Pose la tenue de chaque musicien sur ses pistes (track.sd.release : réglage du son, gardé dans la Grille). */
  function applyTenue(proj, r) {
    proj.tracks.forEach((t) => tenueTrack(t, tenueOf(r, playerOfTrack(t) || '')));
    return proj;
  }
  const REL0 = new WeakMap(); // piste → relâchement réglé avant la tenue (null : celui du son)
  /** Tenue d'une piste déjà construite (Jouer : la note suivante l'entend tout de suite). */
  function tenueTrack(t, v) {
    if (!t || t.type === 'drum' || !SS.soundParams || t.family === 'sampler') return;
    if (!REL0.has(t)) REL0.set(t, t.sd && t.sd.release != null ? t.sd.release : null); // relâchement d'avant la tenue
    const sd = { ...(t.sd || {}) };
    if (REL0.get(t) == null) delete sd.release;
    else sd.release = REL0.get(t);
    const base = SS.soundParams({ ...t, sd }).release;
    const rel = tenueRelease(v, base);
    if (rel != null) sd.release = Math.round(rel * 1000) / 1000;
    t.sd = sd;
  }
  /* ---------- Pencher le téléphone (Jouer) : un effet par musicien ----------
   * r.mus[id].tilt = 'vib' (absent : Filtre). Le Filtre se joue en penchant vers soi ou au loin, le Vibrato à gauche ou
   * à droite (js/phonetilt.js). Pour les musiciens qui jouent des notes au clavier de pads (pas la Batterie ni la Nappe). */
  const TILTS = [['filter', 'Filtre'], ['vib', 'Vibrato']];
  const tiltOf = (r, id) => (r.mus[id] && r.mus[id].tilt === 'vib' ? 'vib' : 'filter');
  function setTilt(r, id, v) {
    if (!r.mus[id] || kindOf(id) === 'drums' || kindOf(id) === 'pad') return;
    if (v === 'vib') r.mus[id].tilt = v;
    else delete r.mus[id].tilt;
  }
  /* ---------- Flanger de la Nappe, scène par scène ----------
   * r.flanger[scène][id] = 'light' | 'mid' | 'strong' (absent : éteint). Le moteur n'a de flanger que par piste : la
   * Nappe joue sur une seconde piste « · Flanger » (une par profondeur utilisée) dans les scènes où il est allumé, et
   * se tait sur la sienne ; le son, le volume et le mixage sont les mêmes. Le Flanger est celui de la fenêtre Effets. */
  const FLANGERS = {
    light: { label: 'Léger', fx: { flanger: 0.35, flangerRate: 0.2, flangerSync: 0, flangerDepth: 0.4, flangerDelay: 2.5, flangerFb: 0.2 } },
    mid: { label: 'Moyen', fx: { flanger: 0.45, flangerSync: 2, flangerDepth: 0.7, flangerDelay: 3, flangerFb: 0.5 } },
    strong: { label: 'Fort', fx: { flanger: 0.55, flangerSync: 2, flangerDepth: 0.9, flangerDelay: 3.5, flangerFb: 0.7 } },
  };
  const FLANGER_LEVELS = Object.keys(FLANGERS).map((k) => [k, FLANGERS[k].label]);
  const flangerOf = (r, id, sc) => (r.flanger && r.flanger[sc] && FLANGERS[r.flanger[sc][id]] ? r.flanger[sc][id] : null);
  function setFlanger(r, id, sc, v) {
    if (kindOf(id) !== 'pad' || !sceneType(sc)) return;
    r.flanger = r.flanger || {};
    if (FLANGERS[v]) (r.flanger[sc] = r.flanger[sc] || {})[id] = v;
    else if (r.flanger[sc]) {
      delete r.flanger[sc][id];
      if (!Object.keys(r.flanger[sc]).length) delete r.flanger[sc];
    }
    if (!Object.keys(r.flanger).length) delete r.flanger;
  }
  function applyFlanger(proj, r) {
    if (!r.flanger) return proj;
    const out = [];
    proj.tracks.forEach((t) => {
      out.push(t);
      const id = playerOfTrack(t);
      if (!id || kindOf(id) !== 'pad' || t.type === 'drum') return;
      Object.keys(FLANGERS).forEach((lvl, i) => {
        const scs = proj.scenes.filter((sc) => flangerOf(r, id, sc.sec) === lvl && sc.data[t.id]);
        if (!scs.length) return;
        const c = JSON.parse(JSON.stringify(t));
        c.id = `${t.id}fl${i}`;
        c.name = `${t.name} · Flanger`;
        c.fx = { ...(t.fx || {}), ...FLANGERS[lvl].fx };
        scs.forEach((sc) => {
          sc.data[c.id] = sc.data[t.id];
          sc.data[t.id] = { ...sc.data[t.id], events: [] };
        });
        out.push(c);
      });
    });
    proj.tracks = out;
    return proj;
  }
  /* ---------- Break de fin de la Batterie, scène par scène ----------
   * r.breaks[scène] = { t, crash } (absent : Auto, le roulement du modèle). t : 'off' (aucun, le motif continue) ou un
   * fill de js/drum-patterns.js joué sur la dernière mesure de la scène ; crash : cymbale au premier temps de la scène.
   * Le moteur s'en charge (js/bandsong.js, réglages drums { fill, fillType, crash }). Clap × 4 demande un clap dans le kit,
   * Crash une cymbale crash ; les kits du téléphone n'ont pas de toms (pas de break « Toms »). */
  const BREAKS = [['auto', 'Auto', 'comme le modèle'], ['off', 'Aucun', 'le motif continue'], ['roll', 'Roulement'], ['kick', 'Kick qui accélère'], ['cut', 'Coupure'], ['open', 'Charleston ouvert'], ['clap4', 'Clap × 4']];
  const breakOf = (r, sc) => {
    const b = r && r.breaks && r.breaks[sc];
    return { t: b && BREAKS.some(([k]) => k === b.t) ? b.t : 'auto', crash: !!(b && b.crash) };
  };
  /** Breaks possibles avec le kit de la chanson (Clap × 4 seulement avec un clap, Charleston ouvert avec un charleston ouvert). */
  const NEEDS = { clap4: 'cp', open: 'oh' };
  const breakChoices = (r) => {
    const have = kitSounds(r);
    return BREAKS.filter(([k]) => !NEEDS[k] || have.has(NEEDS[k]));
  };
  /** La Crash n'est proposée qu'avec une cymbale crash dans le kit. */
  const canCrash = (r) => kitSounds(r).has('cr');
  /** Range le break d'un type de scène ({ t, crash } ; Auto sans crash : rien n'est rangé). */
  function setBreak(r, sc, v) {
    if (!sceneType(sc)) return;
    const b = { ...breakOf(r, sc), ...(v || {}) };
    r.breaks = r.breaks || {};
    if (b.t === 'auto' && !b.crash) delete r.breaks[sc];
    else r.breaks[sc] = { t: BREAKS.some(([k]) => k === b.t) ? b.t : 'auto', ...(b.crash ? { crash: true } : {}) };
    if (!Object.keys(r.breaks).length) delete r.breaks;
  }
  /** Réglages du moteur pour le break d'une scène : { fill, fillType, crash } ou null (Auto). */
  function breakDrums(r, sc) {
    const b = breakOf(r, sc);
    if (!breakChoices(r).some(([k]) => k === b.t)) b.t = 'auto'; // break que le kit ne peut pas jouer (autre kit choisi depuis)
    const o = {};
    if (b.t === 'off') o.fill = 'off';
    else if (b.t !== 'auto') Object.assign(o, { fill: 'end', fillType: b.t });
    if (b.crash && canCrash(r)) o.crash = true;
    return Object.keys(o).length ? o : null;
  }
  function applyBends(proj, r) {
    proj.tracks.forEach((t) => {
      const id = playerOfTrack(t);
      if (!id || kindOf(id) !== 'guitar' || roleOf(t) !== 'lead' || !bendsOn(r, id)) return;
      proj.scenes.forEach((sc) => {
        const d = sc.data[t.id];
        if (d && Array.isArray(d.events) && d.events.length) d.events = autoBends(d.events);
      });
    });
  }
  const GTR_SOLO = [['m:solo', 'Solo'], ['m:hook', 'Thème'], ['m:answer', 'Réponse'], ['m:long', 'Tenues longues']];
  /** Familles conseillées par type de scène (★ et modèle), solos compris pour l'électrique. */
  const GTR_PREFS = {
    acoustic: { intro: ['doigts', 'mediator'], verse: ['doigts', 'gratte'], chorus: ['gratte', 'doigts'], bridge: ['doigts', 'gratte'], outro: ['doigts', 'gratte'] },
    electric: { intro: ['plaque', 'quintes'], verse: ['etouffe', 'lignes', 'gratte'], chorus: ['quintes', 'gratte', 'etouffe'], bridge: ['m:solo', 'lignes', 'etouffe'], outro: ['m:hook', 'plaque', 'quintes'] },
  };
  const GTR_JEU = { arp: 'Arpèges', acc: 'Accords', riff: 'Riffs', solo: 'Solos' };
  /** L'instrument d'un son de la liste (sans son « :nom »). */
  const instOfSound = (tok) => String(tok).replace(/:claire$/, '');
  /* Les General MIDI des chansons d'avant les guitares enregistrées : le son de la liste qui les remplace. */
  const GTR_OLD = {
    gm_acoustic_guitar_steel: 'libre_guitar_folk',
    gm_acoustic_guitar_nylon: 'libre_guitar_nylon',
    gm_electric_guitar_clean: 'libre_guitar_clean:claire',
    gm_electric_guitar_jazz: 'libre_guitar_jazz',
  };
  /** Son du Guitariste qui remplace un ancien jeton (les autres jetons sont rendus tels quels). */
  const gtrNow = (tok) => GTR_OLD[tok] || tok;
  function guitarSounds(x) {
    const first = styleOf(x).guitar;
    const list = GUITARS.map(([tok, label]) => ({ tok, label }));
    const old = list.slice(0, 6);
    if (!old.some((o) => o.tok === first)) return [...list.filter((o) => o.tok === first), ...list.filter((o) => o.tok !== first)]; // ex. guitare étouffée du Funk
    return [...old.filter((o) => o.tok === first), ...old.filter((o) => o.tok !== first), ...list.slice(6)];
  }
  /** Guitare d'un Guitariste de la recette : { tok (l'instrument), electric, saturated, arpOnly, strat }. */
  function guitarOf(id0, x) {
    const list = guitarSounds(x);
    const st = x && typeof x === 'object' && x.mus && x.mus[id0];
    const tok = (list[(st && st.pick) || 0] || list[0]).tok;
    const g = GUITARS.find((y) => y[0] === tok);
    return { tok: instOfSound(tok), electric: g[2], saturated: !!g[3], arpOnly: !!g[4], strat: tok === 'libre_guitar_clean' };
  }
  const G = () => SS.guitarist;
  const gtr44 = (mode) => {
    const m = /^g:/.test(mode) && SS.GuitarArp ? SS.GuitarArp.MOTIFS.find((y) => y.id === mode.slice(2)) : null;
    return !m || !m.meter || m.meter === '4/4';
  };
  /** Motif du Guitariste jouable dans la mesure de la chanson (hors 4/4 : arpèges et grattages écrits pour elle, sans riffs). */
  const gtrOK = (x) => (meterOf(x) === '4/4' ? gtr44 : (mode) => /^m:/.test(mode) || SS.bandSong.meterOK('chords', mode, meterOf(x)));
  /** Jeu d'un motif du Guitariste : arp | acc | riff | solo. */
  const gtrJeu = (id) => (/^m:/.test(id) ? 'solo' : G() ? G().jeuOf(id) : 'acc');
  const gtrFam = (id) => (/^m:/.test(id) ? id : G() ? G().familyOf(id) : 'plaque');
  /** Motifs d'un Guitariste : acoustique = arpèges + grattages ; électrique = accords + riffs + solos. */
  function guitarMotifs(id0, x) {
    if (!G()) return [];
    const g = guitarOf(id0, x);
    if (g.arpOnly) return G().modesOf('arp').filter(gtrOK(x));
    if (!g.electric) return [...G().modesOf('arp'), ...G().modesOf('acc').filter((m) => G().familyOf(m) === 'gratte')].filter(gtrOK(x));
    return [...G().modesOf('acc'), ...G().modesOf('riff'), ...GTR_SOLO.map((j) => j[0])].filter(gtrOK(x));
  }
  /** ★ d'un Guitariste : un motif par famille préférée de la scène, ceux du style de la chanson d'abord. */
  function guitarStars(id0, sc, x) {
    const all = guitarMotifs(id0, x);
    const el = guitarOf(id0, x).electric;
    const chip = styleOf(x).gtrStyle[el ? 1 : 0];
    const mine = all.filter((m) => /^m:/.test(m) || G().stylesOf(m).includes(chip));
    const ids = [...mine, ...all.filter((m) => !mine.includes(m))];
    const prefs = GTR_PREFS[el ? 'electric' : 'acoustic'][baseOf(sc) || sc] || [];
    const skip = el ? 0 : baseOf(sc) === 'verse' ? 1 : 0; // la folk : au couplet, un autre arpège que celui de l'intro
    const out = [];
    for (let i = 0; out.length < 3 && i < 4; i++) prefs.forEach((f) => {
      const fam = ids.filter((m) => gtrFam(m) === f);
      const id = fam[(i + skip) % Math.max(1, fam.length)];
      if (id && out.length < 3 && !out.includes(id)) out.push(id);
    });
    return out;
  }
  const PAD_SOUNDS = [['gm_string_ensemble_1', 'Cordes'], ['gm_synth_strings_1', 'Cordes synthé'], ['syn_softpad', 'Nappe douce'], ['gm_pad_warm', 'Nappe chaude'], ['syn_superpad', 'Super nappe']];

  /** Types de scène proposés : ceux du plan « Créer de zéro ». minor : accords en mineur (le plan est écrit en majeur). */
  const SCENES = [
    { id: 'intro', label: 'Intro', color: 'var(--c-violet)', minor: 'i | VI | III | VII' },
    { id: 'verse', label: 'Couplet', color: 'var(--c-cyan)', minor: 'i | VI | III | VII' },
    { id: 'chorus', label: 'Refrain', color: 'var(--c-amber)', minor: 'VI | III | VII | i' },
    { id: 'bridge', label: 'Pont', color: 'var(--c-green)', minor: 'iv | VI | III | VII' },
    { id: 'outro', label: 'Fin', color: 'var(--c-pink)', minor: 'i | VI | VII | i' },
  ];
  /*
   * Scène dupliquée : un nouveau type indépendant, « verse2 », « verse3 »… (le type d'origine + un numéro). Il garde le
   * jeu du type d'origine (le nom commence pareil : les ★ du moteur se lisent d'après le nom) mais ses propres parties,
   * accords, mesures et notes. recipe.types[id] = { name, color } : nom choisi (Renommer) et couleur d'une scène dupliquée
   * (nom de la palette --c-*).
   */
  const SCENE_ID = /^(intro|verse|chorus|bridge|outro)([2-9]|1\d|2[0-4])?$/;
  /** Type d'origine d'une scène (« verse » pour « verse2 ») ; null si l'identifiant est inconnu. */
  const baseOf = (id) => {
    const m = SCENE_ID.exec(String(id));
    return m ? m[1] : null;
  };
  /** Couleurs des scènes dupliquées : la première que n'a aucune autre scène de la chanson. */
  const COPY_COLORS = ['blue', 'teal', 'orange', 'yellow', 'red', 'blue-soft', 'teal-soft', 'orange-soft', 'yellow-soft', 'violet-soft', 'cyan-soft', 'green-soft', 'pink-soft', 'amber-soft'];
  const NAME_MAX = 24;
  /** Nom propre : espaces resserrés, 24 caractères au plus. */
  const cleanName = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  /** Nom d'une scène sans nom choisi : « Couplet », « Couplet 2 ». */
  function defaultLabel(id) {
    const b = baseOf(id);
    const t = b && SCENES.find((s) => s.id === b);
    return t ? `${t.label}${id.length > b.length ? ` ${id.slice(b.length)}` : ''}` : '';
  }
  /** Une scène : { id, base, label, color, minor } avec le nom et la couleur de la chanson r ; null si inconnue. */
  function sceneType(id, r) {
    const b = baseOf(id);
    const t = b && SCENES.find((s) => s.id === b);
    if (!t) return null;
    const own = (r && r.types && r.types[id]) || {};
    return { ...t, id, base: b, label: own.name || defaultLabel(id), color: own.color ? `var(--c-${own.color})` : t.color };
  }

  /**
   * Styles d'une nouvelle chanson (écran Style). Chacun s'appuie sur un modèle de l'assistant (band : style de SS.Band.STYLES,
   * preset : son modèle) pour les sons, le groove, le mixage et les motifs, et dit ce que joue le modèle du téléphone dans
   * chaque type de scène (sec : jeu de batterie, motif de basse, du clavier, de la nappe) et ses accords (chords).
   * Les longueurs de scène restent celles de « Créer de zéro ». Pop rock : le plan de « Créer de zéro » tel quel.
   */
  const STYLES = [
    {
      id: 'pop', label: 'Pop rock', icon: '🎸', color: 'var(--c-orange)', band: 'zero', preset: 'zero', drums: 'pop', horns: 'rock', guitar: 'libre_guitar_folk', solo: 'vcsl_harmonica', gtrStyle: ['folk', 'rock'], tempo: 100, tonic: 0, mode: 'major', info: 'batterie, basse, piano',
      sec: { intro: { pad: 'swell' }, verse: { pad: 'sustain' }, chorus: { pad: 'add9' }, bridge: { pad: 'float' }, outro: { pad: 'sustain' } },
      chords: { minor: { intro: 'i | VI | III | VII', verse: 'i | VI | III | VII', chorus: 'VI | III | VII | i', bridge: 'iv | VI | III | VII', outro: 'i | VI | VII | i' } },
    },
    {
      id: 'dance', label: 'Dance', icon: '🪩', color: 'var(--c-violet)', band: 'edm', preset: 'levels', drums: 'edm', horns: 'disco', guitar: 'libre_guitar_clean:claire', solo: 'syn_swlead', gtrStyle: ['pop', 'funk'], tempo: 126, tonic: 9, mode: 'minor', padOn: true, padFirst: 'syn_superpad', info: 'kick à chaque temps, basse synthé, nappe',
      sec: {
        intro: { drums: 'light', bass: null, keys: 'house', pad: 'swell' },
        verse: { drums: 'main', bass: 'offbeat', keys: 'house', pad: 'sustain' },
        chorus: { drums: 'full', bass: 'offbeat', keys: 'house', pad: 'stabs' },
        bridge: { drums: 'break', bass: null, keys: 'sustain', pad: 'swell' },
        outro: { drums: 'main', bass: 'offbeat', keys: 'house', pad: null },
      },
      chords: {
        major: { intro: 'I | V | vi | IV', verse: 'vi | IV | I | V', chorus: 'IV | V | vi | I', bridge: 'ii | IV | vi | V', outro: 'I | V | vi | IV' },
        minor: { intro: 'i | VI | III | VII', verse: 'i | VI | III | VII', chorus: 'VI | VII | i | III', bridge: 'iv | VI | III | VII', outro: 'i | VI | III | VII' },
      },
    },
    {
      id: 'latin', label: 'Latino', icon: '🌴', color: 'var(--c-pink)', band: 'latin', preset: 'calle', drums: 'latin', horns: 'salsa', guitar: 'libre_guitar_nylon', solo: 'vsco_flute', gtrStyle: ['bossa', 'funk'], tempo: 95, tonic: 9, mode: 'minor', info: 'salsa : clave, tumbao, montuno au piano',
      sec: {
        intro: { drums: 'main', bass: 'tumbao23', keys: 'montuno23', pad: null },
        verse: { drums: 'main', bass: 'tumbao23', keys: 'montuno23', pad: 'sustain' },
        chorus: { drums: 'full', bass: 'tumbao23', keys: 'montuno23', pad: 'sustain' },
        bridge: { drums: 'full', bass: 'tumbao23', keys: 'mambo23', pad: 'swell' },
        outro: { drums: 'full', bass: 'tumbao23', keys: 'montuno23', pad: null },
      },
      chords: {
        major: { intro: 'I | IV | V7 | IV', verse: 'I | IV | V7 | IV', chorus: 'I | IV | V7 | I', bridge: 'ii | V7 | I | vi', outro: 'I | IV | V7 | I' },
        minor: { intro: 'i | iv | V7 | iv', verse: 'i | iv | VII | III', chorus: 'i | iv | V7 | i', bridge: 'iv | VII | III | V7', outro: 'i | iv | V7 | i' },
      },
    },
    {
      // nappes lentes, piano épars, cloches ; Calme de la Session jam sans batterie (intro)
      id: 'ambient', label: 'Ambient', icon: '🌌', color: 'var(--c-teal)', band: 'ambient', preset: 'airports', drums: 'ambient', horns: 'rock', guitar: 'libre_guitar_nylon', solo: 'vsco_flute', gtrStyle: ['folk'], tempo: 64, tonic: 2, mode: 'minor', padOn: true, padFirst: 'syn_softpad', info: 'nappes lentes, piano épars, cloches',
      sec: {
        intro: { drums: null, bass: 'whole', keys: 'sustain', pad: 'swell' },
        verse: { drums: 'light', bass: 'whole', keys: 'k:neuv', pad: 'sustain' },
        chorus: { drums: 'main', bass: 'whole', keys: 'k:blanches', pad: 'float' },
        bridge: { drums: null, bass: null, keys: 'sustain', pad: 'swell' },
        outro: { drums: null, bass: 'whole', keys: 'sustain', pad: 'sustain' },
      },
      chords: {
        major: { intro: 'I | IV | I | IV', verse: 'I | vi | IV | I', chorus: 'IV | I | vi | V', bridge: 'vi | IV | I | V', outro: 'I | IV | I | I' },
        minor: { intro: 'i | VI | i | VI', verse: 'i | VI | III | VII', chorus: 'VI | III | VII | i', bridge: 'iv | VI | i | VII', outro: 'i | VI | i | i' },
      },
    },
    /*
     * Styles ajoutés pour la Session jam (aussi sur l'écran Style du téléphone). first : le son de départ d'un musicien
     * (mis en tête de sa liste, ajouté s'il n'y est pas) ; jamOn : musiciens allumés au départ dans la Session jam ;
     * grids : mots du style des grilles toutes faites (SS.harmony.progressions) marquées ★ dans « Grilles ▾ ».
     */
    {
      id: 'rock', label: 'Rock', icon: '🔥', color: 'var(--c-red)', band: 'pop', preset: 'brightside', drums: 'pop', horns: 'rock', guitar: 'gm_overdriven_guitar', solo: 'syn_screamer', gtrStyle: ['folk', 'rock'], tempo: 140, tonic: 4, mode: 'minor', info: 'guitare saturée, batterie live',
      first: { keys: 'gm_rock_organ' }, jamOn: ['drums', 'bass', 'keys', 'guitar'], grids: ['Rock'],
      sec: {
        intro: { drums: 'light', bass: 'quarter', keys: 'sustain', pad: 'swell' },
        verse: { drums: 'main', bass: 'rock8', keys: 'k:rocktenu', pad: 'sustain' },
        chorus: { drums: 'full', bass: 'rock8', keys: 'k:rockh', pad: 'sustain' },
        bridge: { drums: 'break', bass: 'ballade', keys: 'sustain', pad: 'swell' },
        outro: { drums: 'main', bass: 'rootfifth', keys: 'k:rocktenu', pad: 'sustain' },
      },
      chords: {
        major: { intro: 'I | bVII | IV | I', verse: 'I | bVII | IV | I', chorus: 'IV | I | V | vi', bridge: 'vi | IV | I | V', outro: 'I | bVII | IV | I' },
        minor: { intro: 'i | VII | VI | VII', verse: 'i | VII | VI | VII', chorus: 'VI | VII | i | i', bridge: 'iv | VI | III | VII', outro: 'i | VII | VI | i' },
      },
    },
    {
      id: 'ballade', label: 'Ballade piano', icon: '🎹', color: 'var(--c-blue)', band: 'pop', preset: 'lettre', drums: 'pop', horns: 'rock', guitar: 'libre_guitar_folk', solo: 'vsco_flute', gtrStyle: ['ballade', 'pop'], tempo: 70, tonic: 9, mode: 'major', padOn: true, info: 'piano à queue, cordes, balais',
      first: { pad: 'vsco_violins' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'guitar'], grids: ['Pop lumineuse', 'cinématique'],
      sec: {
        intro: { drums: null, bass: 'ballade', keys: 'ballad', pad: 'swell' },
        verse: { drums: null, bass: 'ballade', keys: 'ballad', pad: 'sustain' },
        chorus: { drums: 'main', bass: 'quarter', keys: 'block4', pad: 'sustain' },
        bridge: { drums: null, bass: 'ballade', keys: 'ballad', pad: 'swell' },
        outro: { drums: null, bass: 'ballade', keys: 'ballad', pad: 'sustain' },
      },
      chords: {
        major: { intro: 'I | iii | vi | IV', verse: 'I | iii | vi | IV', chorus: 'IV | V | vi | I', bridge: 'vi | IV | I | V', outro: 'IV | iv | I | I' },
        minor: { intro: 'i | VI | III | VII', verse: 'i | VI | III | VII', chorus: 'VI | VII | III | i', bridge: 'iv | VI | i | V', outro: 'iv | V | i | i' },
      },
    },
    {
      id: 'soul', label: 'Soul & Jazz', icon: '🎷', color: 'var(--c-amber)', band: 'soul', preset: 'lovely', drums: 'soul', horns: 'soul', guitar: 'libre_guitar_jazz', solo: 'libre_sax_tenor', gtrStyle: ['folk', 'blues'], tempo: 90, tonic: 3, mode: 'major', padOn: true, info: 'Rhodes, contrebasse, balais',
      first: { drums: 'liveRods', bass: 'gm_acoustic_bass', pad: 'gm_drawbar_organ', keys: 'gm_epiano1' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'guitar'], grids: ['soul', 'jazz'],
      sec: {
        intro: { drums: 'light', bass: 'ballade', keys: 'rhodes', pad: 'sustain', guitar: 'sustain' },
        verse: { drums: 'main', bass: 'motown', keys: 'k:soulc', pad: 'sustain', guitar: 'chop' },
        chorus: { drums: 'full', bass: 'walking', keys: 'k:gospelp', pad: 'gospel', guitar: 'chop' },
        bridge: { drums: 'main', bass: 'walkskip', keys: 'rhodes', pad: 'swell', guitar: 'chop' },
        outro: { drums: 'light', bass: 'ballade', keys: 'rhodes', pad: 'sustain', guitar: 'sustain' },
      },
      chords: {
        major: { intro: 'Imaj7 | vi7 | ii7 | V7', verse: 'Imaj7 | vi7 | ii7 | V7', chorus: 'IVmaj7 | iii7 | ii7 | V7', bridge: 'iii7 | vi7 | ii7 | V7', outro: 'IVmaj7 | iv | Imaj7 | Imaj7' },
        minor: { intro: 'i7 | iv7 | VII7 | IIImaj7', verse: 'i7 | iv7 | VII7 | IIImaj7', chorus: 'VImaj7 | ii | V7 | i7', bridge: 'iv7 | VII7 | IIImaj7 | V7', outro: 'iv7 | V7 | i7 | i7' },
      },
    },
    {
      id: 'funk', label: 'Funk & Disco', icon: '🕺', color: 'var(--c-yellow)', band: 'funk', preset: 'getlucky', drums: 'funk', horns: 'disco', guitar: 'gm_electric_guitar_muted', solo: 'syn_luckyman', gtrStyle: ['pop', 'funk'], tempo: 116, tonic: 11, mode: 'minor', padOn: true, info: 'clavinet, slap, cordes synthé',
      first: { bass: 'gm_slap_bass_1', pad: 'gm_synth_strings_1', keys: 'gm_clavinet' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'guitar'], grids: ['soul', 'Pop-rock'],
      sec: {
        intro: { drums: 'hats', bass: 'oct', keys: 'clav', pad: 'swell', guitar: 'chop' },
        verse: { drums: 'main', bass: 'disco16', keys: 'k:clavi', pad: 'sustain', guitar: 'g:funk' },
        chorus: { drums: 'full', bass: 'slap', keys: 'k:funkstab', pad: 'disco', guitar: 'g:disco' },
        bridge: { drums: 'break', bass: 'oct', keys: 'clav', pad: 'swell', guitar: 'r:funk1' },
        outro: { drums: 'main', bass: 'disco16', keys: 'k:clavi', pad: 'sustain', guitar: 'g:funk' },
      },
      chords: {
        major: { intro: 'I7 | IV7 | I7 | IV7', verse: 'I7 | IV7 | I7 | IV7', chorus: 'ii7 | V7 | Imaj7 | vi7', bridge: 'IV7 | IV7 | I7 | V7', outro: 'I7 | IV7 | I7 | I7' },
        minor: { intro: 'i7 | III | v | IV', verse: 'i7 | III | v | IV', chorus: 'i7 | III | v | IV', bridge: 'iv7 | VII | i7 | i7', outro: 'i7 | III | v | i7' },
      },
    },
    {
      id: 'reggae', label: 'Reggae', icon: '🇯🇲', color: 'var(--c-green)', band: 'latin', preset: 'kingston', drums: 'latin', horns: 'rock', guitar: 'libre_guitar_clean:claire', solo: 'vcsl_harmonica', gtrStyle: ['folk', 'reggae'], tempo: 76, tonic: 7, mode: 'minor', padOn: true, info: 'one drop, skank, orgue',
      first: { pad: 'vcsl_steinway', keys: 'vcsl_organ_full' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'guitar'], grids: ['Reggae'],
      sec: {
        intro: { drums: null, bass: 'roots', keys: 'bubble', pad: 'skank', guitar: 'g:skank2' },
        verse: { drums: 'main', bass: 'onedrop', keys: 'bubble', pad: 'skank', guitar: 'g:reggae' },
        chorus: { drums: 'full', bass: 'roots', keys: 'bubble', pad: 'skank2', guitar: 'g:roots' },
        bridge: { drums: 'main', bass: 'onedrop', keys: 'sustain', pad: 'skank', guitar: 'g:reggae' },
        outro: { drums: 'light', bass: 'roots', keys: 'bubble', pad: 'skank', guitar: 'g:reggae' },
      },
      chords: {
        major: { intro: 'I | IV | I | IV', verse: 'I | iii | IV | V', chorus: 'IV | I | V | vi', bridge: 'vi | iii | IV | V', outro: 'I | IV | I | I' },
        minor: { intro: 'i | iv | i | iv', verse: 'i | VII | VI | VII', chorus: 'iv | i | VII | i', bridge: 'VI | VII | i | i', outro: 'i | iv | i | i' },
      },
    },
    {
      id: 'synthwave', label: 'Synthwave', icon: '🌆', color: 'var(--c-pink-soft)', band: 'synthwave', preset: 'smalltown', drums: 'synthwave', horns: 'rock', guitar: 'libre_guitar_clean:claire', solo: 'syn_monolead', gtrStyle: ['pop', 'synth'], tempo: 108, tonic: 9, mode: 'minor', padOn: true, info: 'LinnDrum, basse Moog, arpège 80',
      first: { drums: 'LinnDrum', bass: 'syn_moogbass', pad: 'syn_superpad', keys: 'gm_epiano2' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'guitar', 'keys2'], grids: ['synthwave'],
      sec: {
        intro: { drums: 'light', bass: 'whole', keys: 'sustain', pad: 'swell', guitar: 'sustain' },
        verse: { drums: 'main', bass: 'pulse8', keys: 'pulse8', pad: 'sustain', guitar: 'g:palm' },
        chorus: { drums: 'full', bass: 'oct', keys: 'block4', pad: 'sustain', guitar: 'pulse8' },
        bridge: { drums: 'break', bass: 'whole', keys: 'sustain', pad: 'float', guitar: 'sustain' },
        outro: { drums: 'light', bass: 'pulse8', keys: 'pulse8', pad: 'swell', guitar: 'g:palm' },
      },
      chords: {
        major: { intro: 'I | V | vi | IV', verse: 'vi | IV | I | V', chorus: 'IV | V | vi | I', bridge: 'ii | IV | vi | V', outro: 'I | V | IV | I' },
        minor: { intro: 'i | VI | III | VII', verse: 'i | VI | III | VII', chorus: 'VI | VII | i | i', bridge: 'iv | VI | III | VII', outro: 'i | VI | VII | i' },
      },
    },
    {
      id: 'reggaeton', label: 'Reggaeton', icon: '💃', color: 'var(--c-pink-deep)', band: 'latin', preset: 'despacito', drums: 'latin', horns: 'rock', guitar: 'libre_guitar_nylon', solo: 'gm_lead_6_voice', gtrStyle: ['bossa', 'pop'], tempo: 92, tonic: 11, mode: 'minor', padOn: true, info: 'dembow 808, guitare nylon',
      first: { pad: 'syn_softpad' }, jamOn: ['drums', 'bass', 'pad', 'guitar', 'keys2'], grids: ['Mineur'],
      sec: {
        intro: { drums: null, bass: 'bossa', keys: 'sustain', pad: 'swell', guitar: 'g:pince' },
        verse: { drums: 'main', bass: 'dembow', keys: 'sustain', pad: 'sustain', guitar: 'g:pince' },
        chorus: { drums: 'full', bass: 'dembow', keys: 'sustain', pad: 'sustain', guitar: 'g:batida' },
        bridge: { drums: 'break', bass: 'bossa', keys: 'sustain', pad: 'swell', guitar: 'g:pince' },
        outro: { drums: 'light', bass: 'dembow', keys: 'sustain', pad: 'swell', guitar: 'g:pince' },
      },
      chords: {
        major: { intro: 'vi | IV | I | V', verse: 'vi | IV | I | V', chorus: 'IV | V | vi | vi', bridge: 'ii | IV | I | V', outro: 'vi | IV | I | V' },
        minor: { intro: 'i | VI | III | VII', verse: 'i | VI | III | VII', chorus: 'VI | VII | i | i', bridge: 'iv | VI | III | VII', outro: 'i | VI | III | VII' },
      },
    },
    {
      id: 'techno', label: 'Techno mélodique', icon: '🌑', color: 'var(--c-blue-soft)', band: 'techno', preset: 'monolithe', drums: 'techno', horns: 'rock', guitar: 'libre_guitar_clean:claire', solo: 'syn_sine', gtrStyle: ['folk', 'synth'], tempo: 122, tonic: 9, mode: 'minor', padOn: true, info: '909, basse ronde, arpège',
      first: { drums: 'RolandTR909', pad: 'syn_superpad', keys: 'piano' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'keys2'], grids: ['Mineur'],
      sec: {
        intro: { drums: 'light', bass: 'dc_respire', keys: 'sustain', pad: 'float' },
        verse: { drums: 'main', bass: 'off16', keys: 'ballad', pad: 'sustain' },
        chorus: { drums: 'full', bass: 'off16', keys: 'ballad', pad: 'stabs' },
        bridge: { drums: 'break', bass: 'dc_respire', keys: 'sustain', pad: 'float' },
        outro: { drums: 'light', bass: 'off16', keys: 'ballad', pad: 'swell' },
      },
      chords: {
        major: { intro: 'vi | IV | I | V', verse: 'vi | IV | I | V', chorus: 'IV | V | vi | vi', bridge: 'ii | IV | vi | V', outro: 'vi | IV | I | I' },
        minor: { intro: 'i | VI | III | VII', verse: 'i | VI | III | VII', chorus: 'VI | VII | i | i', bridge: 'iv | VI | i | VII', outro: 'i | VI | i | i' },
      },
    },
    {
      id: 'dnb', label: 'Drum & bass', icon: '⚡', color: 'var(--c-cyan)', band: 'dnb', preset: 'lk', drums: 'dnb', horns: 'rock', guitar: 'libre_guitar_clean:claire', solo: 'syn_sqlead', gtrStyle: ['folk', 'synth'], tempo: 172, tonic: 5, mode: 'minor', padOn: true, info: 'breakbeat, basse Reese',
      first: { bass: 'syn_reese', pad: 'gm_pad_warm', keys: 'gm_epiano1' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'keys2'], grids: ['Drum & bass'],
      sec: {
        intro: { drums: 'light', bass: 'reese', keys: 'ballad', pad: 'float' },
        verse: { drums: 'main', bass: 'reese', keys: 'pluck', pad: 'sustain' },
        chorus: { drums: 'full', bass: 'dnbroll', keys: 'block4', pad: 'sustain' },
        bridge: { drums: 'break', bass: 'reese', keys: 'ballad', pad: 'float' },
        outro: { drums: 'light', bass: 'reese', keys: 'ballad', pad: 'swell' },
      },
      chords: {
        major: { intro: 'Imaj7 | iii7 | vi7 | IVmaj7', verse: 'Imaj7 | iii7 | vi7 | IVmaj7', chorus: 'IVmaj7 | V | iii7 | vi7', bridge: 'ii7 | V | Imaj7 | vi7', outro: 'IVmaj7 | iv | Imaj7 | Imaj7' },
        minor: { intro: 'i7 | VImaj7 | III | VII', verse: 'i7 | VImaj7 | III | VII', chorus: 'iv7 | VII | IIImaj7 | VImaj7', bridge: 'VImaj7 | VII | i7 | i7', outro: 'i7 | VImaj7 | i7 | i7' },
      },
    },
    {
      id: 'hiphop', label: 'Hip-hop lo-fi', icon: '🎧', color: 'var(--c-green-soft)', band: 'hiphop', preset: 'feather', drums: 'hiphop', horns: 'soul', guitar: 'libre_guitar_jazz', solo: 'vsco_flute', gtrStyle: ['folk', 'blues'], tempo: 84, tonic: 5, mode: 'major', padOn: true, info: 'boom bap, Rhodes, contrebasse',
      first: { drums: 'AkaiMPC60', bass: 'gm_acoustic_bass', pad: 'gm_pad_warm', keys: 'gm_epiano1' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'guitar'], grids: ['lo-fi', 'soul'],
      sec: {
        intro: { drums: 'light', bass: 'boombap', keys: 'ballad', pad: 'swell', guitar: 'pluck' },
        verse: { drums: 'main', bass: 'boombap', keys: 'lofi', pad: 'sustain', guitar: 'pluck' },
        chorus: { drums: 'full', bass: 'boombap', keys: 'block4', pad: 'sustain', guitar: 'chop' },
        bridge: { drums: 'light', bass: 'boombap', keys: 'ballad', pad: 'swell', guitar: 'pluck' },
        outro: { drums: 'light', bass: 'boombap', keys: 'lofi', pad: 'sustain', guitar: 'pluck' },
      },
      chords: {
        major: { intro: 'IVmaj7 | iii7 | ii7 | Imaj7', verse: 'ii7 | V7 | Imaj7 | vi7', chorus: 'IVmaj7 | iii7 | ii7 | Imaj7', bridge: 'iii7 | vi7 | ii7 | V7', outro: 'IVmaj7 | iv | Imaj7 | Imaj7' },
        minor: { intro: 'i7 | iv7 | VII7 | IIImaj7', verse: 'i7 | iv7 | VII7 | IIImaj7', chorus: 'VImaj7 | ii | V7 | i7', bridge: 'iv7 | VII7 | IIImaj7 | V7', outro: 'iv7 | V7 | i7 | i7' },
      },
    },
    {
      // orchestre VSCO : percussions d'orchestre, violoncelles, violons, cors, harpe (le Guitariste), glockenspiel (l'Arpège)
      id: 'orchestre', label: 'Orchestre', icon: '🎻', color: 'var(--c-orange-soft)', band: 'pop', preset: 'phares', drums: 'ambient', horns: 'rock', guitar: 'vsco_harp', solo: 'vsco_flute', gtrStyle: ['ballade', 'pop'], tempo: 90, tonic: 2, mode: 'minor', padOn: true, info: 'cordes, cors, harpe, timbales',
      first: { drums: 'orchperc', bass: 'vsco_cellos', pad: 'vsco_violins', keys: 'vsco_horn' }, jamOn: ['drums', 'bass', 'pad', 'keys', 'guitar'], grids: ['cinématique', 'dramatique'],
      sec: {
        intro: { drums: null, bass: 'ballade', keys: 'sustain', pad: 'swell' },
        verse: { drums: null, bass: 'ballade', keys: 'sustain', pad: 'sustain' },
        chorus: { drums: 'full', bass: 'quarter', keys: 'block4', pad: 'spicc' },
        bridge: { drums: null, bass: 'ballade', keys: 'sustain', pad: 'trem' },
        outro: { drums: 'light', bass: 'ballade', keys: 'sustain', pad: 'swell' },
      },
      chords: {
        major: { intro: 'I | IV | vi | V', verse: 'I | vi | IV | V', chorus: 'IV | V | iii | vi', bridge: 'vi | IV | I | V', outro: 'IV | iv | I | I' },
        minor: { intro: 'i | VI | III | VII', verse: 'i | iv | VI | V', chorus: 'VI | VII | III | i', bridge: 'iv | VI | i | V', outro: 'iv | V | i | i' },
      },
    },
  ];
  /** Style d'une recette (ou d'un identifiant) ; Pop rock par défaut (chansons faites avant les styles). */
  const styleOf = (x) => STYLES.find((st) => st.id === (typeof x === 'string' ? x : x && x.style)) || STYLES[0];
  const presetOf = (bandId, presetId) => B().STYLES.find((s) => s.id === bandId).presets.find((p) => p.id === presetId);
  const preset = (x) => presetOf(styleOf(x).band, styleOf(x).preset);
  /** Musicien du modèle du style (la Nappe de « Créer de zéro » si le modèle n'en a pas). */
  const musician = (id, x) => preset(x).musicians.find((m) => m.id === id) || presetOf('zero', 'zero').musicians.find((m) => m.id === id);
  const plan = () => SS.BandSongs[PRESET];

  /**
   * Sons proposés pour un musicien : les kits de la batterie, les choix de la basse et du piano. Les synthés Juno (« j: »)
   * sont laissés de côté : ils sont trop lourds à calculer sur un téléphone.
   */
  function sounds(id0, x) {
    const id = kindOf(id0);
    if (id === 'sampler') return smpSounds(x);
    const own = styleSounds(id, x);
    if (!SS.phoneSounds || id === 'horns') return own;
    // puis les sons des familles (js/phonesounds.js) : la liste s'allonge, les sons du style gardent leur place
    const seen = new Set(own.map((o) => o.tok));
    const more = SS.phoneSounds.allOf(id).filter((tok) => !seen.has(tok) && (id === 'guitar' || id === 'drums' || known(tok)));
    return [...own, ...more.map((tok) => ({ tok, label: soundLabel(tok, id === 'solo' ? 'mono' : id === 'arp' ? 'arp' : catOf(musician(id, x)), id) }))].map((o) => ({ ...o, ...soundMeta(o.tok, id) }));
  }
  function known(tok) {
    try {
      const { inst } = SS.locateInstrument(null, tok);
      return !!inst && inst.id === tok;
    } catch (e) {
      return false;
    }
  }
  /** Options de piste (SS.newTrack) du son i d'un musicien, pour l'écouter avant de le choisir (feuille « Son de … »). */
  function soundTrackOpts(r, id, i) {
    if (!r.mus[id]) return [];
    const list = sounds(id, r);
    const pick = Math.max(0, Math.min(list.length - 1, Math.round(+i) || 0));
    const r2 = { ...r, mus: { ...r.mus, [id]: { ...r.mus[id], on: true, pick } } };
    const mu = bandMuOf(id, r2);
    return trackOpts(r2).filter((o) => o.band && o.band.musician === mu);
  }
  /** Sons du style (ceux d'avant les familles, dans leur ordre d'origine). */
  function styleSounds(id, x) {
    if (id === 'horns') return hornSounds(x);
    if (id === 'guitar') return guitarSounds(x);
    if (id === 'solo') return [{ tok: styleOf(x).solo, label: soundLabel(styleOf(x).solo, 'mono', id) }]; // le son du style d'abord
    if (id === 'arp') return SS.phoneSounds ? [SS.phoneSounds.ARP_FIRST[styleOf(x).id]].map((tok) => ({ tok, label: soundLabel(tok, 'arp', id) })) : [];
    const mu = musician(id, x);
    if (!mu) return [];
    const st = styleOf(x);
    const first = (st.first && st.first[id]) || (id === 'pad' && st.padFirst) || null;
    let list;
    if (id === 'pad') list = PAD_SOUNDS.map(([tok, label]) => ({ tok, label }));
    else if (mu.kits) list = mu.kits.map((k) => ({ tok: k, label: soundLabel(k, null, 'drums') }));
    else list = mu.pick.filter((tok) => !tok.startsWith('j:')).map((tok) => ({ tok, label: soundLabel(tok, catOf(mu), id) }));
    if (!first) return list;
    // le son de départ du style en tête (ajouté s'il manque à la liste : orgue du Rock, piano « skank » du Reggae…)
    const own = list.find((o) => o.tok === first) || { tok: first, label: soundLabel(first, id === 'drums' ? null : catOf(mu), id) };
    return [own, ...list.filter((o) => o.tok !== first)];
  }
  /** Détail (bibliothèque, ★ morceau) et pastille (rec | syn | gm) d'un son. */
  function soundMeta(tok, id) {
    if (id === 'guitar' && !SS.phoneSounds) return {};
    const i = SS.phoneSounds ? SS.phoneSounds.info(id === 'guitar' ? instOfSound(tok) : tok, id) : null;
    return i ? { detail: i.detail, tag: i.tag } : {};
  }
  /**
   * Familles de la feuille « Son de … » : [{ id, label, idx }] (idx : indices dans sounds). En tête, « ★ Style » : les
   * sons du style (sauf Guitariste et Cuivres, rangés par familles seulement).
   */
  function soundFamilies(id0, x) {
    const id = kindOf(id0);
    const list = sounds(id0, x);
    const at = (tok) => list.findIndex((o) => o.tok === tok);
    if (id === 'sampler') {
      const fam = (fid, label) => ({ id: fid, label, idx: list.map((o, i) => (o.fam === fid ? i : -1)).filter((i) => i >= 0) });
      return [fam('style', '★ Style'), fam('mine', 'Mes sons'), ...SB().departLoops().map((f) => fam(f.id, f.nom))].filter((f) => f.idx.length || f.id === 'mine');
    }
    if (id === 'horns') {
      const fam = (lab, pre) => ({ id: pre, label: lab, idx: list.map((o, i) => (o.tok.startsWith(pre + ':') ? i : -1)).filter((i) => i >= 0) });
      return [fam('Sections', 'f'), fam('Solistes', 's')];
    }
    const out = [];
    if (id !== 'guitar' && id !== 'solo' && id !== 'arp') out.push({ id: 'style', label: '★ Style', idx: styleSounds(id, x).map((o) => at(o.tok)).filter((i) => i >= 0) });
    ((SS.phoneSounds && SS.phoneSounds.FAMS[id]) || []).forEach(([fid, label, toks]) => {
      // Guitariste : la famille nomme des instruments, la liste peut en avoir deux réglages (claire et Strat funk)
      const idx = id === 'guitar' ? toks.flatMap((t) => list.map((o, i) => (instOfSound(o.tok) === t ? i : -1)).filter((i) => i >= 0)) : toks.map(at).filter((i) => i >= 0);
      if (idx.length) out.push({ id: fid, label, idx });
    });
    // un son du style rangé dans aucune famille : dans la famille la plus proche, sinon une famille « Autres »
    const lost = list.map((_, i) => i).filter((i) => !out.some((f) => f.id !== 'style' && f.idx.includes(i)));
    if (lost.length && id !== 'guitar' && id !== 'solo') out.push({ id: 'autres', label: 'Autres', idx: lost });
    return out;
  }
  /** Indice du son d'un musicien dont le jeton est tok (-1 s'il n'est pas dans sa liste). */
  const pickOfTok = (id, x, tok) => sounds(id, x).findIndex((o) => o.tok === tok);
  const catOf = (mu) => mu.cat || B().ROLES[mu.role].cat || 'mono';
  function soundLabel(tok, cat, id) {
    if (id === 'drums') return SS.phoneSounds ? SS.phoneSounds.kitInfo(tok).label : (B().KITS[tok] || { label: tok }).label;
    if (id === 'guitar') return (GUITARS.find((g) => g[0] === tok) || [tok, tok])[1];
    if (SS.phoneSounds) {
      const i = SS.phoneSounds.info(tok, id);
      if (i.label !== tok) return i.label;
    }
    try {
      const { family, inst } = SS.locateInstrument(null, tok);
      return (inst && inst.label) || (family && family.label) || tok;
    } catch (e) {
      return B().describe(B().choiceOpts(tok, cat)).name;
    }
  }

  /*
   * Sampler (téléphone) : le musicien Sampler de l'assistant (js/samplerband.js) sur une piste Échantillonneur (js/sampler.js).
   * mus.sampler = { on, pick, tok, mode?: 'tranches' | 'instrument', orig?: true, cut?: [s…] (découpe au doigt), root?: note MIDI
   * du son (Instrument), jeu?: 'entier' (Instrument : le son va jusqu'au bout) } : tok = son de départ (« ch_disco ») ou « user:<clé> »
   * (un son de Mes sons, rangé dans ce navigateur : sur un autre appareil, il manque). La boucle est calée au tempo de la
   * chanson et transposée dans son ton (sauf orig : « Garder l'original ») ; en Tranches, découpée en 16 parts égales ; en
   * Instrument, jouée à la hauteur des notes (une note par touche du clavier, comme un Keygroup de MPC).
   * Ses parties sont les jeux de l'assistant (Entière, Filtrée…) ; Pas et Jouer écrivent des notes (edits[scène].sampler.abs) :
   * pads d'effets 0–7 en Boucle, tranches 36… en Tranches (une note par pas), notes MIDI en Instrument (accords permis ;
   * sans notes écrites, il se tait). Pistes : musicien x10, clé « sampler ».
   */
  const SB = () => SS.samplerBand;
  const SMP_STYLE = { pop: 'pop', dance: 'edm', latin: 'latin' }; // style du téléphone → boucles ★ de l'assistant
  const SMP_TOK = /^([a-z0-9_]{1,40}|user:[0-9a-f]{8,64})$/;
  const userSounds = (coups = false) => (SS.sampler ? SS.sampler.userList().filter((x) => coups || !x.coup || x.kit) : []); // les boucles et les kits ; les coups seuls en Instrument
  /** Source (track.sampler.src) d'un son du Sampler. */
  function smpSrc(tok) {
    if (!/^user:/.test(tok)) return { lib: 'depart', id: tok };
    const key = tok.slice(5);
    const u = userSounds(true).find((x) => x.key === key);
    return { lib: 'user', key, name: u ? u.name : 'Son absent' };
  }
  /** Son du Sampler de la recette (le premier ★ du style par défaut). */
  function smpTok(x) {
    const st = x && typeof x === 'object' && x.mus && x.mus.sampler;
    return (st && typeof st.tok === 'string' && SMP_TOK.test(st.tok) && st.tok) || SB().starLoops(SMP_STYLE[styleOf(x).id])[0] || 'ch_disco';
  }
  const smpDetail = (d) => [d.tonalite, d.bpm ? `${d.bpm} BPM` : '', d.mesures ? `${d.mesures} mes.` : ''].filter(Boolean).join(' · ');
  const userLabel = (u) => String(u.name || 'Son').replace(/\.[a-z0-9]{2,5}$/i, '');
  /** Sons du Sampler : les ★ du style, Mes sons (sauf les coups), puis les boucles de la bibliothèque ; fam : famille de la feuille. */
  function smpSounds(x) {
    if (!SB() || !SS.DEPART) return [];
    const stars = SB().starLoops(SMP_STYLE[styleOf(x).id]);
    const dep = (id, fam) => {
      const d = SB().departOf(id);
      return { tok: id, label: d ? d.nom : id, detail: d ? smpDetail(d) : '', fam, tag: 'rec' };
    };
    const out = stars.map((id) => dep(id, 'style'));
    userSounds(smpMode(x) === 'instrument').forEach((u) => out.push({ tok: 'user:' + u.key, label: userLabel(u), detail: u.bars ? `${u.bars} mes.${u.bpm ? ` · ${u.bpm} BPM` : ''}` : u.dur > 0 && !u.kit ? `${u.dur.toFixed(1).replace('.', ',')} s` : '', fam: 'mine' }));
    SB().departLoops().forEach((f) => f.sons.forEach((d) => !stars.includes(d.id) && out.push(dep(d.id, f.id))));
    const cur = x && typeof x === 'object' && x.mus && x.mus.sampler && x.mus.sampler.tok;
    if (cur && SMP_TOK.test(cur) && !out.some((o) => o.tok === cur)) out.push({ tok: cur, label: 'Son absent', detail: 'pas sur cet appareil', fam: 'mine' });
    return out;
  }
  /** Tonalité de la boucle face à la chanson : { tonalite, known, ok, shift (conseillé), played (joué), now (tonalité jouée) }. */
  function smpKey(r) {
    const tok = smpTok(r);
    const d = /^user:/.test(tok) ? null : SB().departOf(tok);
    const ton = (d && d.tonalite) || null;
    const fit = SB().keyFit(ton, `${tonicName(r)} ${K().famOf(r.mode)}`);
    const played = fit.ok || (r.mus.sampler && r.mus.sampler.orig) ? 0 : fit.shift;
    return { tonalite: ton, ...fit, played, now: ton ? SB().tonaliteShift(ton, played) : null };
  }
  /** Réglages de la piste du Sampler (track.sampler). */
  function smpSettings(r) {
    const st = r.mus.sampler || {};
    const o = SS.sampler.settingsFor(smpSrc(smpTok(r)), { tempo: r.tempo });
    const k = smpKey(r);
    if (k.played && st.mode !== 'instrument') o.pitch = k.played; // Instrument : la hauteur vient des notes
    // Tranches : la découpe au doigt, sinon celle du kit (un son par pad, js/samplerkit.js), sinon 16 parts égales (16 pads)
    if (st.mode === 'tranches') Object.assign(o, st.cut ? { mode: 'tranches', chop: { how: 'doigt' }, slices: st.cut } : o.slices ? {} : { mode: 'tranches', chop: { how: 'egales', n: 16 } });
    else {
      if (o.mode === 'tranches') ['mode', 'chop', 'slices'].forEach((k) => delete o[k]); // un kit joué en Boucle ou en Instrument : en entier
      if (st.mode === 'instrument') Object.assign(o, { mode: 'instrument', root: smpRoot(r) }, st.jeu === 'entier' ? { jeu: 'entier' } : {});
    }
    return SS.sampler.clean(o);
  }
  /** Découpe au doigt du mode Tranches : débuts des tranches (s), 0 en tête, 16 au plus ; null si invalide. */
  function cleanCut(x) {
    if (!Array.isArray(x)) return null;
    const sl = [...new Set(x.filter((t) => Number.isFinite(t) && t >= 0 && t < 600).map((t) => Math.round(t * 10000) / 10000))].sort((a, b) => a - b).slice(0, 16);
    return sl.length > 1 ? sl : null;
  }
  /** Garde (ou oublie, list null) la découpe au doigt du Sampler. */
  function setSmpCut(r, list) {
    if (!r.mus.sampler) return;
    const cut = cleanCut(list);
    if (cut) r.mus.sampler.cut = cut;
    else delete r.mus.sampler.cut;
  }
  /** Mode du Sampler : 'boucle', 'tranches' ou 'instrument'. */
  const smpMode = (r) => {
    const m = r && r.mus && r.mus.sampler && r.mus.sampler.mode;
    return m === 'tranches' || m === 'instrument' ? m : 'boucle';
  };
  /** Change le mode ; les notes écrites (effets, tranches ou notes) ne vont plus : elles sont oubliées. En Instrument, les jeux de la boucle non plus. */
  function setSmpMode(r, mode) {
    if (!r.mus.sampler || smpMode(r) === mode) return;
    if (mode === 'tranches' || mode === 'instrument') r.mus.sampler.mode = mode;
    else delete r.mus.sampler.mode;
    Object.keys(r.edits || {}).forEach((sc) => setEdit(r, 'sampler', sc, null));
    if (mode === 'instrument') Object.keys(r.parts || {}).forEach((sc) => r.parts[sc].sampler !== 'off' && setPart(r, 'sampler', sc, null));
  }
  /** Instrument : la note que l'on entend dans le son (réglée, sinon devinée d'après sa fiche, Do4 sans fiche). */
  function smpRoot(r) {
    const st = (r.mus && r.mus.sampler) || {};
    if (Number.isFinite(st.root)) return st.root;
    const tok = smpTok(r);
    return SS.sampler.rootGuess(/^user:/.test(tok) ? null : SB().departOf(tok));
  }
  /** Instrument : règle la note du son (bornée), ou revient à celle devinée (null). */
  function setSmpRoot(r, n) {
    if (!r.mus.sampler) return;
    if (Number.isFinite(n)) r.mus.sampler.root = Math.max(SS.sampler.ROOT_MIN, Math.min(SS.sampler.ROOT_MAX, Math.round(n)));
    else delete r.mus.sampler.root;
  }
  /** Instrument : seules les notes écrites jouent ; les coups du jeu de la boucle (pads d'effets 0–7, Silence d'une scène muette) s'en vont. */
  function smpNotesOnly(proj) {
    proj.tracks.filter((t) => t.family === 'sampler').forEach((t) => proj.scenes.forEach((sc) => {
      const d = sc.data[t.id];
      if (d && d.events) d.events = d.events.filter((e) => e.notes.every((n) => n >= 12));
    }));
  }
  /** Instrument : 'tenu' (le son s'arrête avec la note) ou 'entier' (il va jusqu'au bout). */
  const smpJeu = (r) => (r.mus.sampler && r.mus.sampler.jeu === 'entier' ? 'entier' : 'tenu');
  function setSmpJeu(r, jeu) {
    if (!r.mus.sampler) return;
    if (jeu === 'entier') r.mus.sampler.jeu = 'entier';
    else delete r.mus.sampler.jeu;
  }
  /** Garder la boucle dans sa tonalité d'origine (true) ou la transposer dans celle de la chanson. */
  function setSmpOrig(r, on) {
    if (!r.mus.sampler) return;
    if (on) r.mus.sampler.orig = true;
    else delete r.mus.sampler.orig;
  }
  /** Nombre de tranches (pads) du mode Tranches. */
  const smpSlices = (r) => {
    const o = smpSettings(r);
    return o.chop && o.chop.how === 'doigt' ? o.slices.length : (o.chop || {}).n || 16;
  };
  /** Piste du Sampler (options de SS.newTrack). */
  function samplerOpts(r, id, sty, p) {
    return [{ type: 'instrument', family: 'sampler', instrument: 'boucle', category: 'mono', name: ownName(r, id) || 'Sampler', color: B().ROLES.sampler.color, band: { style: sty.band, preset: p.id, musician: bandMuOf(id, r), key: 'sampler' }, levelKey: null, keep: { sampler: smpSettings(r) } }];
  }

  /** Recette de départ d'un style (Pop rock : 100 BPM, Do majeur, les trois musiciens), la structure courte du plan. */
  function fresh(styleId = 'pop') {
    const st = styleOf(styleId);
    return {
      v: VERSION,
      style: st.id,
      tempo: st.tempo,
      tonic: st.tonic,
      mode: st.mode,
      mus: Object.fromEntries(PLAYERS.map((id) => [id, { on: isSecond(id) ? false : id === 'pad' ? !!st.padOn : !MUSICIANS.find((m) => m.id === id).offAtStart, pick: 0 }])),
      scenes: ['intro', 'verse', 'chorus', 'verse', 'chorus', 'outro'],
      parts: {},
      edits: {},
    };
  }

  /** Chanson vide (tuile de l'écran Style) : aucun musicien, une seule scène (Couplet) ; les sons et le groove du Pop rock. */
  function empty() {
    const r = fresh('pop');
    Object.values(r.mus).forEach((m) => (m.on = false));
    r.scenes = ['verse'];
    return r;
  }

  /** Recette lue (projet enregistré, fichier) : valeurs bornées, champs manquants remplacés ; null si inutilisable. */
  function clean(r) {
    if (!r || typeof r !== 'object' || r.v !== VERSION) return null;
    const was = CUR;
    useMeter(r); // les parties écrites se lisent dans la mesure de la chanson
    try {
      return cleanIn(r);
    } finally {
      useMeter({ meter: was });
    }
  }
  function cleanIn(r) {
    const style = styleOf(r).id;
    const meter = meterOf(r);
    const f = fresh(style);
    const int = (x, lo, hi, d) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d);
    const mus = {};
    PLAYERS.forEach((id) => {
      const x = (r.mus && r.mus[id]) || {};
      const offAtStart = isSecond(id) || MUSICIANS.find((m) => m.id === id).offAtStart;
      if (id === 'sampler') {
        // le son par son nom, même absent de cet appareil (un son de Mes sons)
        const tok = typeof x.tok === 'string' && SMP_TOK.test(x.tok) ? x.tok : null;
        mus[id] = { on: x.on === true, pick: Math.max(0, tok ? pickOfTok(id, { style, mus: { sampler: { tok } } }, tok) : 0), ...(tok ? { tok } : {}), ...(x.mode === 'tranches' || x.mode === 'instrument' ? { mode: x.mode } : {}), ...(x.orig === true ? { orig: true } : {}), ...(x.jeu === 'entier' ? { jeu: 'entier' } : {}) };
        if (Number.isFinite(x.root)) mus[id].root = int(x.root, 24, 96, 60);
        const cut = cleanCut(x.cut);
        if (cut) mus[id].cut = cut;
        const nm = cleanName(x.name);
        if (nm && nm !== playerLabel(id)) mus[id].name = nm;
        return;
      }
      const tok = kindOf(id) === 'guitar' ? gtrNow(x.tok) : x.tok; // ancienne guitare : celle qui la remplace
      const byTok = typeof tok === 'string' ? pickOfTok(id, { style }, tok) : -1; // le son par son nom d'abord
      mus[id] = { on: offAtStart ? x.on === true : x.on !== false, pick: byTok >= 0 ? byTok : int(x.pick, 0, Math.max(0, sounds(id, style).length - 1), 0) };
      if (byTok >= 0) mus[id].tok = tok;
      if (typeof x.snd === 'string' && kindOf(id) !== 'drums' && known(x.snd)) mus[id].snd = x.snd; // son imposé hors de la liste
      const name = cleanName(x.name);
      if (name && name !== playerLabel(id)) mus[id].name = name;
      if (kindOf(id) === 'drums') Object.assign(mus[id], cleanPads(x));
      if (kindOf(id) === 'guitar' && typeof x.bends === 'boolean') mus[id].bends = x.bends; // bends dans les solos (sinon : selon la guitare)
      if (TENUES.some(([k]) => k === x.tenue && k !== 'normal') && kindOf(id) !== 'drums') mus[id].tenue = x.tenue; // tenue des notes (sinon : Normale)
      if (x.tilt === 'vib' && kindOf(id) !== 'drums' && kindOf(id) !== 'pad') mus[id].tilt = 'vib'; // téléphone penché (sinon : Filtre)
      const shape = kindOf(id) !== 'drums' && SS.phoneSd ? SS.phoneSd.clean(x.shape) : null; // réglages du son (js/phonesd.js)
      if (shape) mus[id].shape = shape;
    });
    const pc = PC() ? PC().clean(r.pc) : null; // chanson de l'ordinateur : ce qui la relie à l'original
    if (pc) Object.entries(r.mus || {}).forEach(([id, x]) => {
      if (!x || typeof x !== 'object') return;
      if (isOrd(id)) mus[id] = PC().cleanMus(x);
      else if (mus[id] && x.son === 'pc') mus[id].son = 'pc';
    });
    while (!pc && PLAYERS.filter((id) => mus[id].on).length > MAX_PLAYERS) mus[[...PLAYERS].reverse().find((id) => mus[id].on)].on = false;
    const own = (r.trans && Array.isArray(r.trans.own) && r.trans.own) || [];
    const pairs = Array.isArray(r.scenes) ? r.scenes.map((s, i) => [s, int(Array.isArray(r.reps) ? r.reps[i] : 1, 1, REPS_MAX, 1), own[i], Array.isArray(r.keys) ? r.keys[i] : null]).filter(([s]) => sceneType(s)).slice(0, pc ? 200 : 24) : f.scenes.map((s) => [s, 1, null]);
    const scenes = pairs.map(([s]) => s);
    const reps = pairs.map(([, n]) => n);
    const trans = SS.phoneTrans && r.trans ? SS.phoneTrans.clean({ lv: r.trans.lv, own: pairs.map(([, , k]) => k) }, scenes.length) : null; // js/phonetrans.js
    const keys = SS.phoneMod && r.keys ? SS.phoneMod.clean(pairs.map((x) => x[3]), { scenes, mode: K().modeOf(r.mode) }) : null; // js/phonemod.js
    const parts = {};
    Object.entries((r.parts && typeof r.parts === 'object' && r.parts) || {}).forEach(([sc, row]) => {
      if (!sceneType(sc) || !row || typeof row !== 'object') return;
      PLAYERS.forEach((id) => {
        const v = row[id];
        if (v === 'off' || (pc && isPc(v)) || (typeof v === 'string' && motifs(id, { style, mus, meter }).includes(v))) (parts[sc] = parts[sc] || {})[id] = v;
      });
      if (pc) Object.keys(mus).filter(isOrd).forEach((id) => (row[id] === 'off' || isPc(row[id])) && ((parts[sc] = parts[sc] || {})[id] = row[id]));
    });
    const edits = {};
    Object.entries((r.edits && typeof r.edits === 'object' && r.edits) || {}).forEach(([sc, row]) => {
      if (!sceneType(sc) || !row || typeof row !== 'object') return;
      PLAYERS.forEach((id) => {
        const v = cleanEdit(id, row[id]);
        if (v) (edits[sc] = edits[sc] || {})[id] = v;
      });
    });
    const bars = {};
    Object.entries((r.bars && typeof r.bars === 'object' && r.bars) || {}).forEach(([sc, n]) => {
      if (sceneType(sc) && (BARS.includes(n) || (pc && Number.isInteger(n) && n >= 1 && n <= 64)) && n !== barsOf(sc)) bars[sc] = n;
    });
    const mode = K().modeOf(r.mode);
    const up = K().normUp(int(r.up, -11, 11, 0));
    const tmp = { bars, chords: {}, chordLen: {}, pc };
    const chordMode = {};
    Object.entries((r.chords && typeof r.chords === 'object' && r.chords) || {}).forEach(([sc, list]) => {
      if (!sceneType(sc) || !Array.isArray(list)) return;
      setChords(tmp, sc, list, r.chordLen && Array.isArray(r.chordLen[sc]) ? r.chordLen[sc] : null);
    });
    const chords = tmp.chords;
    const chordLen = tmp.chordLen || {};
    Object.entries((r.chordMode && typeof r.chordMode === 'object' && r.chordMode) || {}).forEach(([sc, m]) => {
      if (chords[sc] && m !== mode && K().MODES.some(([id]) => id === m)) chordMode[sc] = m;
    });
    const types = {};
    Object.entries((r.types && typeof r.types === 'object' && r.types) || {}).forEach(([sc, t]) => {
      if (!sceneType(sc) || !t || typeof t !== 'object') return;
      const o = {};
      const name = cleanName(t.name);
      if (name && name !== defaultLabel(sc)) o.name = name;
      if (sc !== baseOf(sc) && COPY_COLORS.includes(t.color)) o.color = t.color;
      if (Object.keys(o).length) types[sc] = o;
    });
    const flanger = {};
    Object.entries((r.flanger && typeof r.flanger === 'object' && r.flanger) || {}).forEach(([sc, row]) => {
      if (!sceneType(sc) || !row || typeof row !== 'object') return;
      PLAYERS.forEach((id) => {
        if (kindOf(id) === 'pad' && FLANGERS[row[id]]) (flanger[sc] = flanger[sc] || {})[id] = row[id];
      });
    });
    const arp = {};
    Object.entries((r.arp && typeof r.arp === 'object' && r.arp) || {}).forEach(([sc, row]) => {
      if (!sceneType(sc) || !row || typeof row !== 'object') return;
      ['arp', 'arp2'].forEach((id) => {
        const v = ARP().clean(row[id]);
        if (v) (arp[sc] = arp[sc] || {})[id] = v;
      });
    });
    const breaks = {};
    Object.entries((r.breaks && typeof r.breaks === 'object' && r.breaks) || {}).forEach(([sc, b]) => {
      if (!sceneType(sc) || !b || typeof b !== 'object' || !BREAKS.some(([k]) => k === b.t)) return;
      if (b.t !== 'auto' || b.crash === true) breaks[sc] = { t: b.t, ...(b.crash === true ? { crash: true } : {}) };
    });
    const energy = {};
    Object.entries((r.energy && typeof r.energy === 'object' && r.energy) || {}).forEach(([sc, e]) => {
      if (sceneType(sc) && ENERGY_VEL[e] && e !== energyOf(sc)) energy[sc] = e;
    });
    const mixer = {};
    Object.entries((r.mixer && typeof r.mixer === 'object' && r.mixer) || {}).forEach(([id, m]) => {
      if (!(PLAYERS.includes(id) || (pc && isOrd(id))) || !m || typeof m !== 'object') return;
      const c = { db: int(m.db, DB_MIN, DB_MAX, 0), pan: int(m.pan, -100, 100, 0) };
      if (c.db || c.pan) mixer[id] = c;
    });
    const wheels = {};
    Object.entries((r.wheels && typeof r.wheels === 'object' && r.wheels) || {}).forEach(([sc, w]) => {
      const state = sceneType(sc) && meter === '4/4' && SS.wheel ? SS.wheel.normalize(w) : null;
      if (!state) return;
      state.wheels.forEach((x) => x.hands.forEach((h) => delete h.track));
      wheels[sc] = state;
    });
    const words = SS.phoneLyrics ? SS.phoneLyrics.clean(r.lyrics, (sc) => !!sceneType(sc), (id) => PLAYERS.includes(id) || (!!pc && isOrd(id))) : null; // paroles (js/phonelyrics.js)
    const cover = SS.phoneReprise ? SS.phoneReprise.cleanCover(r.cover, scenes) : null; // reprise d'un MP3 (js/phonereprise.js)
    const finish = SS.phoneFinish ? SS.phoneFinish.clean(r.finish) : null; // « Finir le son » (js/phonefinish.js)
    return { v: VERSION, style, ...(meter !== '4/4' ? { meter } : {}), tempo: int(r.tempo, TEMPO_MIN, TEMPO_MAX, f.tempo), tonic: int(r.tonic, 0, 11, 0), mode, ...(up ? { up } : {}), mus, scenes, parts, edits, ...(pc ? { pc } : {}), ...(cover ? { cover } : {}), ...(words ? { lyrics: words } : {}), ...(Object.keys(bars).length ? { bars } : {}), ...(Object.keys(chords).length ? { chords } : {}), ...(Object.keys(chordLen).length ? { chordLen } : {}), ...(Object.keys(chordMode).length ? { chordMode } : {}), ...(reps.some((n) => n > 1) ? { reps } : {}), ...(trans ? { trans } : {}), ...(keys ? { keys } : {}), ...(Object.keys(types).length ? { types } : {}), ...(Object.keys(flanger).length ? { flanger } : {}), ...(Object.keys(arp).length ? { arp } : {}), ...(Object.keys(breaks).length ? { breaks } : {}), ...(Object.keys(energy).length ? { energy } : {}), ...(Object.keys(mixer).length ? { mixer } : {}), ...(Object.keys(wheels).length ? { wheels } : {}), ...(finish ? { finish } : {}) };
  }

  /** Nom de la tonalité à l'écran : « Do majeur », « Do♯ mineur » (la tonique écrite comme dans SS.TONIC_NAMES). */
  function keyLabel(r) {
    const name = tonicName(r);
    return `${SS.LETTER_FR[name[0]]}${name.slice(1)} ${K().MODES.find(([id]) => id === K().modeOf(r.mode))[1].toLowerCase()}`;
  }
  /** Nom d'une tonique pour la grille des 12 notes (Do, Do♯, Ré, Mi♭…). */
  /** Les accords d'une scène, l'un après l'autre : [{ name, color }], color : il porte la note typique du mode. */
  const chordLine = (r, id) => chordList(r, id).map((tok) => ({ name: chordName(r, tok), color: K().isColor(tok, r.mode) }));
  const tonicLabel = (pc) => SS.NOTE_NAMES_FR[pc];

  /** Plan de la chanson (format SS.BandSongs) : la tonalité, les scènes choisies et leur ordre. */
  function spec(r) {
    const st = styleOf(r);
    const base = SS.BandSongs[st.preset] || plan(); // groove, croches… du modèle du style
    const sections = {};
    r.scenes.forEach((id) => {
      if (!sections[id]) sections[id] = secOf(r, id);
    });
    return { ...base, key: `${tonicName(r)} ${r.mode}`, sections, form: r.scenes.map((id, i) => (repOf(r, i) > 1 ? `${id}*${repOf(r, i)}` : id)).join(' ') };
  }
  /** Une scène du plan : longueur de « Créer de zéro », jeux du style, accords du style ou choisis. */
  function secOf(r, id) {
    const st = styleOf(r);
    const b = baseOf(id) || id; // une scène dupliquée part du jeu de son type d'origine
    const sec = { ...plan().sections[b], ...(st.sec[b] || {}) };
    Object.keys(sec).forEach((k) => sec[k] === null && delete sec[k]);
    const at = r.modFrom || r.mode; // scène dans un autre mode que la chanson (js/phonemod.js) : ses accords, amenés dans ce mode
    const fam = K().famOf(at);
    const ch = st.chords[fam] && st.chords[fam][b];
    sec.chords = K().convertGrid(K().convertGrid(ch || sec.chords, fam, at), at, r.mode); // Dorien, Mixolydien : les accords du style, à leur couleur
    const own = ownChords(r, id);
    if (own && own.length) sec.chords = barTokens(own, (r.chordLen && r.chordLen[id]) || []).join(' | '); // accords choisis à l'écran Accords
    else if (r.pc && r.pc.ch[id]) sec.chords = K().convertGrid(r.pc.ch[id].join(' | '), r.pc.mode, r.mode); // accords entendus dans la chanson de l'ordinateur
    sec.bars = barsOf(id, r);
    const e = energySet(r, id); // les autres musiciens : buildParts
    if (e) {
      const d = energyPart('drums', e, r).id;
      if (d) sec.drums = d;
      else delete sec.drums;
      sec.energy = ENERGY_VEL[e];
    }
    return sec;
  }

  /**
   * Longueur d'une scène en mesures : celle choisie à l'écran Scènes (recipe.bars, pour toutes les scènes du même
   * type), sinon celle du modèle.
   */
  const BARS = [1, 2, 4, 5, 6, 8, 12, 16];
  const barsOf = (id, r) => (r && r.bars && r.bars[id]) || (plan().sections[baseOf(id) || id] || { bars: 4 }).bars;
  /** Change la longueur d'un type de scène (n absent ou égal au modèle : longueur du modèle). */
  function setBars(r, id, n) {
    r.bars = r.bars || {};
    delete r.bars[id];
    if (BARS.includes(n) && n !== barsOf(id)) r.bars[id] = n;
    if (!Object.keys(r.bars).length) delete r.bars;
    // la grille d'accords ne dépasse pas la scène
    const g = r.chords && r.chords[id];
    if (g) setChords(r, id, g, r.chordLen && r.chordLen[id], r.chordMode && r.chordMode[id]);
  }

  /** Accords d'une scène par leur nom (« Am | F | C | G »). */
  function chordsOf(r, id) {
    const sp = spec(r);
    const key = keyOf(r);
    const sec = sp.sections[id];
    if (!sec) return '';
    const toks = chordList(r, id); // une fois chaque case de la grille
    return SS.bandSong.spansOf({ chords: toks.join(' | ') }, key, toks.length).map((s) => nameOf(r, s.chord, key)).join(' · ');
  }

  /* ---------- Accords d'une scène (écran Accords) ---------- */
  // Un accord est rangé en chiffre romain (« vi », « V7 », « bVII »), comme dans les plans de SS.BandSongs : il suit la
  // tonalité si on la change. La palette : les accords de la tonalité, puis quelques emprunts courants.
  const PALETTE = {
    major: { own: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'V7'], borrowed: ['bVII', 'iv', 'bVI', 'III'] },
    minor: { own: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII', 'V7'], borrowed: ['V', 'IV', 'bII', 'I'] },
    dorian: { own: ['i', 'ii', 'III', 'IV', 'v', 'VII', 'i7', 'IV7'], borrowed: ['V', 'iv', 'VI', 'bII'] },
    mixolydian: { own: ['I', 'ii', 'IV', 'v', 'vi', 'bVII', 'I7', 'v7'], borrowed: ['V', 'iv', 'bVI', 'bIII'] },
  };
  const CHORDS_MAX = 8;
  const keyOf = (r) => ({ tonic: tonicName(r), mode: r.mode });
  /** Accords choisis d'une scène, dans le mode de la chanson (rangés dans celui où ils ont été choisis : r.chordMode). */
  const ownChords = (r, id) => {
    const own = r.chords && r.chords[id];
    const from = (r.chordMode && r.chordMode[id]) || r.mode;
    return own && from !== r.mode ? own.map((t) => K().convert(t, from, r.mode)) : own;
  };
  const MINORISH = /^(min|m7|m9|m6|madd9|madd4|dim|dim7|m7b5)$/;
  const SUFFIX_OF = { maj: '', min: '', 7: '7', m7: '7', maj7: 'maj7', dim: '°', m7b5: 'ø', dim7: 'dim7', 9: '9', m9: '9', 6: '6', m6: '6', sus2: 'sus2', sus4: 'sus4', add9: 'add9', madd9: 'add9', maj9: 'maj9' };
  /** Chiffre romain d'un accord rangé par degré (0–6), type et altération (format des grilles de js/harmony.js), ou null. */
  function romanOf(degree, type, acc = 0) {
    if (!(type in SUFFIX_OF) || degree < 0 || degree > 6) return null;
    const n = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][degree];
    return (acc < 0 ? 'b' : acc > 0 ? '#' : '') + (MINORISH.test(type) ? n.toLowerCase() : n) + SUFFIX_OF[type];
  }
  /** Un chiffre romain lisible par le plan (SS.bandSong.parseChord) ? */
  function validRoman(tok) {
    try {
      SS.bandSong.parseChord(tok, { tonic: 'C', mode: 'major' });
      return typeof tok === 'string' && !tok.includes('>') && !tok.includes('/');
    } catch (e) {
      return false;
    }
  }
  /** Nom d'un accord du plan (spansOf) : par son chiffre romain s'il en a un. */
  function nameOf(r, chord, key) {
    try {
      return chordName(r, chord.tok);
    } catch (e) {
      return SS.harmony.chordName(key, { ...chord, bassPc: chord.rootPc });
    }
  }
  /** Nom d'un accord dans la tonalité de la chanson (« Am », « B♭ », « G7 »). */
  function chordName(r, tok) {
    const key = { ...keyOf(r), mode: K().famOf(r.mode) }; // les chiffres romains se lisent en majeur ou en mineur naturel
    const c = SS.bandSong.parseChord(tok, key);
    const m = tok.match(/^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)/);
    try {
      // écrit sur la lettre du degré : ♭VII en Do = B♭ (pas A♯)
      return SS.harmony.makeChord(key, ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'].indexOf(m[2].toLowerCase()), c.type, m[1] === 'b' ? -1 : m[1] ? 1 : 0).name;
    } catch (e) {
      return SS.harmony.chordName(key, { ...c, bassPc: c.rootPc });
    }
  }
  /** Accords d'une scène, un par mesure (chiffres romains) : ceux choisis, sinon ceux du plan. */
  function chordList(r, id) {
    return chordGrid(r, id).map((c) => c.tok);
  }
  /**
   * Grille de la scène, case par case : [{ tok, len }] (len en mesures : 0.5, 1, 2 ou 4). Accords choisis, sinon ceux du
   * modèle (une mesure chacun ; « A/B » : deux demi-mesures).
   */
  function chordGrid(r, id) {
    const own = ownChords(r, id);
    if (own && own.length) {
      const lens = (r.chordLen && r.chordLen[id]) || [];
      return own.map((tok, i) => ({ tok, len: lens[i] || 1 }));
    }
    const sec = sceneType(id) && secOf(r, id);
    if (!sec) return [];
    const out = [];
    String(sec.chords).split(/\s+/).filter((t) => t && t !== '|').forEach((bar) => {
      const parts = bar.split('/');
      parts.forEach((tok) => out.push({ tok, len: parts.length === 2 ? 0.5 : 1 / parts.length }));
    });
    if (!(r.pc && r.pc.ch[id])) return out;
    // grille lue mesure par mesure : un accord qui dure tient en une case de 2 ou 4 mesures
    return out.reduce((list, c) => {
      const p = list[list.length - 1];
      if (p && p.tok === c.tok && p.len === c.len && (c.len === 1 || c.len === 2)) p.len *= 2;
      else list.push(c);
      const q = list[list.length - 2];
      const e = list[list.length - 1];
      if (q && q.tok === e.tok && q.len === 2 && e.len === 2) list.splice(-2, 2, { tok: e.tok, len: 4 });
      return list;
    }, []);
  }
  const LENS = [0.5, 1, 2, 4];
  /** Longueurs propres : ½ par paires (deux accords dans une mesure), le total ne dépasse pas max mesures. */
  function normLens(lens, n, max) {
    const out = [];
    let tot = 0;
    for (let i = 0; i < n; i++) {
      let l = LENS.includes(lens[i]) ? lens[i] : 1;
      if (l === 0.5) {
        if (i + 1 >= n) l = 1; // une demi-mesure seule en fin de grille : une mesure
        else {
          if (tot + 1 > max) break;
          out.push(0.5, 0.5); // elle partage sa mesure avec la suivante
          tot += 1;
          i++;
          continue;
        }
      }
      if (tot + l > max) l = [4, 2, 1].find((x) => tot + x <= max);
      if (!l) break;
      out.push(l);
      tot += l;
    }
    return out;
  }
  /** Accords mesure par mesure pour le moteur : 2 mesures = deux fois l'accord ; deux demi-mesures = « A/B ». */
  function barTokens(toks, lens) {
    const L = normLens(lens, toks.length, Infinity);
    const bars = [];
    for (let i = 0; i < L.length; i++) {
      if (L[i] === 0.5) {
        bars.push(`${toks[i]}/${toks[i + 1]}`);
        i++;
      } else for (let k = 0; k < L[i]; k++) bars.push(toks[i]);
    }
    return bars;
  }
  /** Mesures occupées par une grille. */
  const gridBars = (lens) => lens.reduce((a, l) => a + l, 0);
  /** Les accords de la scène ont-ils été changés ? */
  const chordsEdited = (r, id) => !!(r.chords && r.chords[id] && r.chords[id].length);
  /** Range les accords d'une scène (null : ceux du modèle). Au plus une mesure par accord, 8 au plus. mode : celui où ils sont écrits. */
  function setChords(r, id, toks, lens, mode = r.mode) {
    r.chords = r.chords || {};
    r.chordLen = r.chordLen || {};
    const ok = (toks || []).map((t, i) => [t, (lens || [])[i]]).filter(([t]) => validRoman(t));
    const L = normLens(ok.map((x) => x[1]), ok.length, r.pc ? barsOf(id, r) : Math.min(CHORDS_MAX, barsOf(id, r)));
    const list = ok.slice(0, L.length).map((x) => x[0]);
    if (list.length) r.chords[id] = list;
    else delete r.chords[id];
    if (list.length && L.some((l) => l !== 1)) r.chordLen[id] = L;
    else delete r.chordLen[id];
    if (!Object.keys(r.chordLen).length) delete r.chordLen;
    if (r.chordMode) delete r.chordMode[id];
    if (list.length && mode && mode !== r.mode) r.chordMode = { ...r.chordMode, [id]: mode };
    if (r.chordMode && !Object.keys(r.chordMode).length) delete r.chordMode;
  }
  /** Palette de l'écran Accords : { tok, name, numeral, borrowed }. */
  function palette(r) {
    const P = PALETTE[r.mode];
    return [...P.own.map((tok) => [tok, false]), ...P.borrowed.map((tok) => [tok, true])].map(([tok, borrowed]) => ({ tok, name: chordName(r, tok), numeral: tok.replace(/^b/, '♭').replace(/^#/, '♯'), borrowed }));
  }
  /** Grilles toutes prêtes de l'assistant (js/harmony.js), dans le mode de la chanson : { id, style, toks, names }. */
  function readyGrids(r) {
    const fam = K().famOf(r.mode);
    const ref = K().scaleOf(fam);
    const iv = K().scaleOf(r.mode);
    const list = SS.harmony.progressions(keyOf(r));
    // Mixolydien : les grilles rock du majeur, avec leur ♭VII
    if (r.mode === 'mixolydian') SS.harmony.progressions({ ...keyOf(r), mode: fam }).filter((pr) => pr.seq.some(([d, , a]) => d === 6 && a === -1)).forEach((pr) => list.push({ ...pr, major: true }));
    return list.map((pr) => {
      const toks = pr.seq.map(([d, t, a]) => romanOf(d, t, (a || 0) + (pr.major ? 0 : iv[d] - ref[d]))); // degré du mode, écrit dans sa famille
      return toks.every((t) => t && validRoman(t)) ? { id: pr.id, style: pr.style, toks, names: toks.map((t) => chordName(r, t)) } : null;
    }).filter(Boolean);
  }

  /** Options de piste (SS.newTrack) des musiciens présents, comme l'assistant les crée (band, levelKey pour le mixage). */
  function trackOpts(r) {
    const p = preset(r);
    const sty = styleOf(r);
    const out = [];
    PLAYERS.forEach((id) => {
      const st = r.mus[id];
      if (kindOf(id) === 'horns') return st && st.on && out.push(...hornOpts(r, id, sty, p));
      if (kindOf(id) === 'guitar') return st && st.on && out.push(...guitarOpts(r, id, sty, p));
      if (kindOf(id) === 'solo') return st && st.on && out.push(...soloOpts(r, id, sty, p));
      if (kindOf(id) === 'arp') return st && st.on && out.push(arpOpts(r, id, sty, p));
      if (kindOf(id) === 'sampler') return st && st.on && SS.sampler && out.push(...samplerOpts(r, id, sty, p));
      const mu = musician(kindOf(id), r);
      if (!st || !st.on || !mu) return;
      const color = B().ROLES[mu.role].color;
      const tag = (sound) => ({ style: sty.band, preset: p.id, musician: bandMuOf(id, r), key: mu.role + (sound ? ':' + sound : '') });
      const own = !mu.kits && typeof st.snd === 'string' && known(st.snd) ? st.snd : null; // son imposé hors de la liste (Arpège de la Session jam)
      const tok = own || (sounds(id, r)[st.pick] || sounds(id, r)[0]).tok;
      if (mu.kits) {
        const own = new Set(mu.pieces.map((pc) => pc.split('@')[0]));
        const pads = new Set((st.add || []).filter((x) => !drumPieces(mu).some((pc) => pc.split('@')[0] === x)));
        kitPieces(r, id, mu).forEach((pc) => {
          const info = B().pieceOpts(tok, pc);
          const snd = pc.split('@')[0];
          const band = { ...tag(info.opts.sound), ...(own.has(snd) ? {} : { added: true }), ...(pads.has(snd) ? { pad: true } : {}) }; // snare ou pad ajoutés (voir quietAdded)
          out.push({ ...info.opts, name: ownName(r, id) ? `${ownName(r, id)} · ${info.label}` : info.label, color, band, levelKey: `${tok}|${pc}` });
        });
      } else {
        const cat = catOf(mu);
        const arpKey = own && SS.BAND_LEVELS && SS.BAND_LEVELS.inst[`arp|${tok}|arp`] ? `arp|${tok}|arp` : null; // niveau mesuré en arpège
        out.push({ ...B().choiceOpts(tok, cat), category: cat, arpOn: false, name: ownName(r, id) || B().ROLES[mu.role].short + (isSecond(id) ? ' 2' : ''), color, band: tag(null), levelKey: arpKey || `${mu.role}|${tok}|${cat}` });
      }
    });
    return out;
  }

  /**
   * La snare ajoutée à un kit qui n'en a pas ne joue que ce qu'on lui donne (motif choisi, partie écrite dans Pas ou Jouer) :
   * le jeu du modèle, écrit sans elle, reste celui d'origine.
   */
  /**
   * Les rythmes de la Rhythm Wheel (recipe.wheels) : une piste de batterie par aiguille, qui ne joue que dans sa scène ; la
   * Batterie du groupe s'y tait. Les pistes comptent pour la Batterie (M, S, Mixeur).
   */
  function addWheels(proj, r) {
    if (!r.wheels || !SS.wheel) return;
    const spb = SS.stepsPerBar(proj);
    const drums = proj.tracks.filter((t) => t.type === 'drum' && playerOfTrack(t) === 'drums');
    proj.scenes.forEach((sc) => {
      const state = r.wheels[sc.sec || sc.id];
      if (!state) return;
      drums.forEach((t) => sc.data[t.id] && (sc.data[t.id] = { steps: sc.data[t.id].steps.map(() => 0) }));
      const tmp = SS.newProject();
      tmp.tracks = [];
      SS.wheel.build(tmp, JSON.parse(JSON.stringify(state)), { len: sc.bars, color: (c) => `var(--c-${c})` });
      tmp.tracks.forEach((t) => {
        const n = spb * sc.bars;
        t.id = SS.uid();
        t.band = { key: 'drums:wheel' };
        const own = SS.wheel.unroll(t, n);
        proj.scenes.forEach((x) => (x.data[t.id] = x === sc ? own : { steps: new Array(spb * x.bars).fill(0) }));
        delete t.shf;
        delete t.length; // déroulée sur toute la scène
        t.steps = new Array(spb * proj.bars).fill(0);
        proj.tracks.push(t);
      });
    });
  }
  function quietAdded(proj, parts) {
    proj.tracks.filter((t) => t.band && t.band.added).forEach((t) => proj.scenes.forEach((sc) => {
      const dp = parts[sc.sec || sc.id] && parts[sc.sec || sc.id].drums;
      const d = sc.data[t.id];
      const lane = laneOfSnd(t.band.key.split(':')[1]);
      const plays = t.band.pad ? !!(dp && dp.edits && typeof dp.edits[lane] === 'string') : !!(dp && (dp.pattern || dp.edits)); // pad ajouté : seulement là où on l'a écrit
      if (d && Array.isArray(d.steps) && !plays) {
        d.steps = d.steps.map(() => 0);
        delete d.rat;
        delete d.cond;
      }
    }));
  }
  /**
   * Pièces jouées par la Batterie d'une chanson : celles du modèle (drumPieces), plus les pads ajoutés en jouant
   * (st.add), chacune avec son kit à elle si on lui en a choisi un (st.padKit { son: kit } → « sd@RolandTR909 »).
   */
  function kitPieces(r, id, mu) {
    const st = (r && r.mus && r.mus[id]) || {};
    const snd = (pc) => pc.split('@')[0];
    const list = drumPieces(mu);
    const have = new Set(list.map(snd));
    const all = [...list, ...(st.add || []).filter((x) => !have.has(x))];
    const pk = st.padKit || {};
    return all.map((pc) => (pk[snd(pc)] ? `${snd(pc)}@${pk[snd(pc)]}` : pc));
  }
  /** Pièces du kit d'un batteur : celles du modèle, plus une snare s'il n'en a pas (Dance : le clap seul ne suffit pas). */
  function drumPieces(mu) {
    const snd = (pc) => pc.split('@')[0];
    if (mu.pieces.some((pc) => snd(pc) === 'sd')) return mu.pieces;
    const i = mu.pieces.findIndex((pc) => snd(pc) === 'cp');
    const at = i >= 0 ? i : Math.min(1, mu.pieces.length);
    return [...mu.pieces.slice(0, at), 'sd', ...mu.pieces.slice(at)];
  }

  /** Pistes d'un Cuivres : une par musicien de la section, ou celle du soliste (rôle lead). */
  function hornOpts(r, id, sty, p) {
    const h = hornOf(id, r);
    const color = B().ROLES.horns.color;
    const band = (key) => ({ style: sty.band, preset: p.id, musician: bandMuOf(id, r), key });
    const n = isSecond(id) ? ' 2' : '';
    if (h.solo) {
      const I = SS.horns.INST[h.inst];
      const lk = SS.BAND_LEVELS && SS.BAND_LEVELS.inst[`lead|${I.tok}|mono`] ? `lead|${I.tok}|mono` : `horns|${I.tok}|mono`;
      return [{ ...B().choiceOpts(I.tok, 'mono'), category: 'mono', arpOn: false, name: ownName(r, id) || `${I.label} solo${n}`, color, band: band('lead'), levelKey: lk }];
    }
    return SS.horns.players(h.form).map((x) => ({ ...B().choiceOpts(x.tok, 'mono'), category: 'mono', arpOn: false, name: `${ownName(r, id) || `Cuivres${n}`} · ${x.label}`, color, band: band('horns:' + x.key), levelKey: `horns|${x.tok}|mono` }));
  }
  /** Son d'un Soliste de la recette (jeton de l'instrument). */
  const soloTok = (id, r) => (sounds(id, r)[(r.mus[id] && r.mus[id].pick) || 0] || sounds(id, r)[0]).tok;
  /** Piste d'un Soliste : rôle lead, la mélodie du moteur. */
  function soloOpts(r, id, sty, p) {
    const tok = soloTok(id, r);
    return [{ ...B().choiceOpts(tok, 'mono'), category: 'mono', arpOn: false, name: ownName(r, id) || `Soliste${isSecond(id) ? ' 2' : ''}`, color: B().ROLES.lead.color, band: { style: sty.band, preset: p.id, musician: bandMuOf(id, r), key: 'lead' }, levelKey: `lead|${tok}|mono` }];
  }
  /** Piste d'un Arpège : les notes sont écrites par le moteur (Arp One), l'arpégiateur de la piste reste éteint. */
  function arpOpts(r, id, sty, p) {
    const { tok } = sounds(id, r)[(r.mus[id] && r.mus[id].pick) || 0] || sounds(id, r)[0];
    return { ...B().choiceOpts(tok, 'arp'), category: 'arp', arpOn: false, name: ownName(r, id) || playerLabel(id), color: B().ROLES.arp.color, band: { style: sty.band, preset: p.id, musician: bandMuOf(id, r), key: 'arp' }, levelKey: `arp|${tok}|arp` };
  }
  /** Vitesse et octaves de l'Arpège dans un type de scène : { rate, oct } ; sans choix, celles du motif et de l'énergie. */
  function arpOf(r, id, sc) {
    const own = (r.arp && r.arp[sc] && r.arp[sc][id]) || {};
    const st = ARP().startOf(partOf(r, id, sc) || planPart(id, sc, r).id, partOf(r, id, sc) ? energyOf(sc) : levelOf(r, sc)); // l'énergie choisie ne change pas un motif choisi
    return { rate: ARP().ratesOf(meterOf(r)).some(([v]) => v === own.rate) ? own.rate : st.rate, oct: own.oct || st.oct };
  }
  /** Règle la vitesse ou les octaves ({ rate } ou { oct }) ; null : tout revient au départ. */
  function setArp(r, id, sc, v) {
    if (kindOf(id) !== 'arp' || !sceneType(sc)) return;
    const next = v && ARP().clean({ ...((r.arp && r.arp[sc] && r.arp[sc][id]) || {}), ...v });
    const row = { ...((r.arp && r.arp[sc]) || {}) };
    if (next) row[id] = next;
    else delete row[id];
    r.arp = { ...(r.arp || {}), [sc]: row };
    if (!Object.keys(row).length) delete r.arp[sc];
    if (!Object.keys(r.arp).length) delete r.arp;
  }
  /** Décalage (demi-tons) du registre d'un Soliste ou d'un soliste des Cuivres par rapport à la trompette. */
  function leadShift(id, r) {
    if (kindOf(id) === 'solo') return SS.phoneSounds ? SS.phoneSounds.soloReg(soloTok(id, r)) : 0;
    const h = kindOf(id) === 'horns' && hornOf(id, r);
    return (h && h.solo && SOLO_SHIFT[h.inst]) || 0;
  }
  /** Pistes d'un Guitariste : sa guitare (rôle guitar) et, pour une électrique, la piste de ses solos (rôle lead). */
  function guitarOpts(r, id, sty, p) {
    const g = guitarOf(id, r);
    const color = B().ROLES.guitar.color;
    const band = (key) => ({ style: sty.band, preset: p.id, musician: bandMuOf(id, r), key });
    const n = isSecond(id) ? ' 2' : '';
    const L = (SS.BAND_LEVELS && SS.BAND_LEVELS.inst) || {};
    const out = [{ ...B().choiceOpts(g.tok, 'chord'), category: 'chord', arpOn: false, name: ownName(r, id) || `Guitare${n}`, color, band: band('guitar'), levelKey: `guitar|${g.tok}|chord` }];
    if (g.electric) {
      const lk = [`lead|${g.tok}|mono`, `guitar|${g.tok}|mono`].find((k) => L[k]) || `guitar|${g.tok}|chord`;
      out.push({ ...B().choiceOpts(g.tok, 'mono'), category: 'mono', arpOn: false, name: `${ownName(r, id) || `Guitare${n}`} solo`, color, band: band('lead'), levelKey: lk });
    }
    return out;
  }
  /** Soliste ténor ou trombone : sa mélodie une octave plus bas (le moteur l'écrit dans le registre de la trompette). */
  function shiftSolo(proj, r) {
    proj.tracks.forEach((t) => {
      const id = playerOfTrack(t);
      if (!id || (kindOf(id) !== 'horns' && kindOf(id) !== 'solo') || roleOf(t) !== 'lead') return;
      const sh = leadShift(id, r);
      if (sh) proj.scenes.forEach((sc) => ((sc.data[t.id] && sc.data[t.id].events) || []).forEach((e) => (e.notes = e.notes.map((m) => m + sh))));
    });
  }

  /**
   * Chanson complète (projet StepSeq) : pistes, scènes, arrangement, mixage et mastering automatiques. null sans scène.
   * Chanson de l'ordinateur (r.pc) : l'original, où seul ce qui a été touché au téléphone est refait (js/phonepc.js).
   */
  function build(r, base = null) {
    if (r.pc && r.pc.src) {
      const made = build({ ...PC().forEngine(r), trans: undefined, keys: undefined }, base || { id: 'telephone', title: 'Chanson' });
      if (!made) return null;
      const song = PC().merge(made, r);
      song.phone = JSON.parse(JSON.stringify(r));
      if (SS.phoneFinish) SS.phoneFinish.apply(song, r);
      if (SS.phoneLyrics) SS.phoneLyrics.attach(song, r);
      if (SS.phoneMod) SS.phoneMod.apply(song, r);
      if (SS.phoneTrans) SS.phoneTrans.apply(song, r);
      SS.loadScene(song, song.current, { commit: false });
      return song;
    }
    const opts = trackOpts(r);
    if (!r.scenes.length) return null; // sans musicien (chanson vide) : une chanson sans piste
    const proj = SS.newProject();
    if (base) {
      proj.id = base.id;
      proj.title = base.title;
    }
    useMeter(r);
    proj.tempo = r.tempo;
    proj.timeSig = meterOf(r).split('/').map(Number);
    const levelKeys = new Map();
    proj.tracks = opts.map((o) => {
      const t = SS.newTrack(o, proj);
      t.band = { ...o.band };
      levelKeys.set(t.id, o.levelKey);
      return t;
    });
    const mine = bassMotifs(r);
    if (mine.length && SS.myBass) SS.myBass.register(mine); // basse retouchée : le moteur la joue comme un motif écrit
    const sty = styleOf(r);
    const parts = buildParts(r);
    const res = SS.bandSong.build(spec(r), sty.preset, proj.tracks, { sig: meterOf(r), parts });
    proj.scenes = res.scenes.map(({ spans, ...sc }) => sc); // eslint-disable-line no-unused-vars -- comme « Créer la chanson » (js/main.js)
    quietAdded(proj, parts);
    proj.scenes.forEach((sc) => sceneType(sc.sec || sc.id) && (sc.name = sceneType(sc.sec || sc.id, r).label)); // noms de l'écran (« Fin », pas « Outro », « Couplet 2 », nom choisi)
    proj.song = res.song;
    proj.playMode = 'song';
    proj.songLoop = false;
    SS.bandMix.mixTracks(proj.tracks, levelKeys, sty.band);
    SS.bandMix.mixMaster(proj, sty.band, SS.bandMix.driveFor(sty.preset, sty.band));
    funkBass(proj, sty);
    guitarTone(proj, r);
    shiftSolo(proj, r);
    applyBends(proj, r);
    applyAbs(proj, r);
    if (smpMode(r) === 'instrument') smpNotesOnly(proj);
    addWheels(proj, r);
    applyMixer(proj, r);
    if (SS.phoneSd) SS.phoneSd.apply(proj, r); // réglages du son, avant la tenue qui allonge son relâchement
    applyTenue(proj, r);
    applyFlanger(proj, r);
    if (SS.phoneFinish) SS.phoneFinish.apply(proj, r);
    proj.groove = { ...(proj.groove || { res: 0, swing: 0.5 }), human: 0.15 };
    proj.phone = JSON.parse(JSON.stringify(r));
    if (SS.phoneLyrics) SS.phoneLyrics.attach(proj, r); // vers dans les scènes, syllabes sous les notes
    if (SS.myBass) mine.forEach((m) => SS.myBass.toProject(proj, m.id)); // ils voyagent avec la chanson (Grille)
    if (SS.phoneMod) SS.phoneMod.apply(proj, r); // scènes dans une autre tonalité
    if (SS.phoneTrans) SS.phoneTrans.apply(proj, r); // transitions entre les scènes : en dernier, sur les parties finies
    SS.loadScene(proj, proj.scenes[0].id, { commit: false });
    return proj;
  }


  /**
   * La même, prête à ranger dans « Mes chansons » : avec son empreinte (ce que l'ordinateur changera se verra) et, pour une
   * chanson de l'ordinateur, l'original. phoneHere : enregistrée par le téléphone (l'ordinateur ne garde pas ce champ).
   */
  function pack(r, base) {
    const proj = build(r, base);
    if (proj && SS.phoneTrans) SS.phoneTrans.tidy(proj);
    if (!proj || !PC()) return proj;
    proj.phoneSig = PC().sig(SS.normalizeProject(JSON.parse(SS.serialize(proj))));
    proj.phoneHere = true;
    if (r.pc) proj.phoneSrc = PC().get(r.pc.src);
    return proj;
  }
  /** Scène d'un type dans une chanson construite, et l'inverse : le type d'une scène (identifiant ou scène). */
  // la copie d'une scène qui porte une transition ou une autre tonalité (js/phonetrans.js, js/phonemod.js) : la même scène
  const isOf = (id, of) => !!of && (id === of || String(id).startsWith(`${of}~`));
  const pcMap = (proj) => (proj && proj.phone && proj.phone.pc && proj.phone.pc.sc) || {};
  const sceneIn = (proj, type) => (proj ? proj.scenes.find((sc) => sc.id === pcMap(proj)[type]) || proj.scenes.find((sc) => isOf(sc.id, pcMap(proj)[type])) || proj.scenes.find((sc) => sc.sec === type) || null : null);
  function typeIn(proj, x) {
    const sc = proj && (typeof x === 'string' ? proj.scenes.find((y) => y.id === x) : x);
    if (!sc) return null;
    const all = Object.entries(pcMap(proj));
    return (all.find(([, id]) => id === sc.id) || all.find(([, id]) => isOf(sc.id, id)) || [])[0] || sc.sec || null;
  }

  /* ---------- Onglet Scènes : la partie de chaque musicien dans chaque type de scène ----------
   * Les motifs sont ceux de l'assistant : motifs de batterie du style pop (celui de « Créer de zéro », js/drum-patterns.js,
   * ★ = la nuance de la scène), modes de basse (js/bassmotifs.js, ★ de js/scenestars.js), motifs du Clavier
   * (js/keyboardist.js, Accords puis Arpèges, ★ du fichier de motifs). */
  /** Jeu de batterie du plan « Créer de zéro » (sec.drums) : son nom à l'écran. */
  const DRUM_PLAN = { hats: 'Charleston seul', main: 'Groove', full: 'Groove plein', break: 'Break', light: 'Léger' };
  /** Style des motifs de batterie : celui du style de la chanson en 4/4, sinon la mesure (motifs de l'assistant, '6/8'…). */
  const drumStyle = (x) => (meterOf(x) === '4/4' ? styleOf(x).drums : meterOf(x));
  const drumList = (x) => (meterOf(x) === '4/4' ? SS.DRUM_PATTERNS[styleOf(x).drums] : (SS.DRUM_PATTERNS_METER || {})[meterOf(x)]) || [];
  /** Nuance d'une scène pour la batterie : 1 calme, 2 moyen, 3 intense (comme l'étape Batterie de l'assistant). */
  const energyOf = (sc0) => {
    const sc = baseOf(sc0) || sc0;
    return sc === 'intro' || sc === 'outro' ? 1 : sc === 'chorus' ? 3 : 2;
  };

  /** Motif du Clavier jouable en 4/4. */
  const in44 = (id) => (!SS.keyboardist.meterOf(id) || SS.keyboardist.meterOf(id) === '4/4') && !(SS.padMotifs && SS.padMotifs.meterOf(id) === '5/4');
  /** Motif du Clavier jouable dans la mesure de la chanson. */
  const keysOK = (x) => (meterOf(x) === '4/4' ? in44 : (id) => SS.bandSong.meterOK('keys', id, meterOf(x)));
  /** Motif de basse jouable dans la mesure de la chanson (hors 4/4 : ceux de la mesure et ceux qui vont partout). */
  const bassOK = (x) => (meterOf(x) === '4/4' ? (id) => SS.bassMotifs.fits(id, 16) : (id) => SS.bandSong.meterOK('bass', id, meterOf(x)));
  /** Motif de nappe jouable dans la mesure de la chanson. */
  const padOK = (x) => (meterOf(x) === '4/4' ? (id) => !SS.padMotifs.meterOf(id) || SS.padMotifs.meterOf(id) === '4/4' : (id) => SS.bandSong.meterOK('chords', id, meterOf(x)));
  /**
   * Jeu de la section de Cuivres qui sonne dans la mesure de la chanson : hors 4/4, certains motifs du fichier (écrits en
   * noires de 4/4) n'ont plus de note ; on ne les propose pas. Essai d'écriture sur quatre mesures, gardé en mémoire.
   */
  const hornsMemo = {};
  const hornsOK = (form, x) => {
    const m = meterOf(x);
    if (m === '4/4') return () => true;
    const key = `${form}|${m}`;
    if (!hornsMemo[key]) {
      const spb = SPB_OF[m];
      const beat = m === '6/8' || m === '12/8' ? 6 : 4;
      const spans = [{ step: 0, len: 4 * spb, rootPc: 0, pcs: [0, 4, 7] }];
      hornsMemo[key] = new Set(SS.horns.jeux(form).map((j) => j.id).filter((jeu) => Object.values(SS.horns.write({ form, jeu, spans, bars: 4, spb, beat }).lines).some((l) => l.events.length)));
    }
    return (id) => hornsMemo[key].has(id);
  };
  /** Tous les motifs d'un musicien, dans l'ordre du catalogue. */
  function motifs(mu0, x) {
    const mu = kindOf(mu0);
    if (mu === 'drums') return drumList(x).map((p) => p.id);
    if (mu === 'bass') return SS.bassMotifs ? (meterOf(x) === '4/4' ? SS.bassMotifs.inGroup(SS.bassMotifs.groupOfStyle(styleOf(x).band)) : SS.bassMotifs.all()).filter((id) => !SS.bassMotifs.isMine(id) && bassOK(x)(id)) : [];
    if (mu === 'keys') return SS.keyboardist ? [...SS.keyboardist.modesOf('acc'), ...SS.keyboardist.modesOf('arp')].filter(keysOK(x)) : [];
    if (mu === 'pad') return SS.padMotifs ? SS.padMotifs.all().filter(padOK(x)) : [];
    if (mu === 'horns') {
      const h = hornOf(mu0, x);
      return h.solo ? SOLO_JEUX.map((j) => j[0]) : SS.horns.jeux(h.form).map((j) => j.id).filter(hornsOK(h.form, x));
    }
    if (mu === 'guitar') return guitarMotifs(mu0, x);
    if (mu === 'solo') return SOLO_JEUX.map((j) => j[0]);
    if (mu === 'arp') return ARP().all(meterOf(x));
    if (mu === 'sampler') return SB() && !(x && smpMode(x) === 'instrument') ? SB().JEUX.map((j) => j.id).filter((j) => j !== 'non') : []; // Instrument : ses notes seulement
    return [];
  }
  /** Jeu ★ du Sampler dans un type de scène (celui de l'assistant, d'après son énergie) ; null : il se tait. */
  const smpStar = (sc) => {
    const j = SB().starJeu(baseOf(sc) || sc, { energy: { 1: 0.75, 2: 0.9, 3: 1 }[energyOf(sc)] });
    return j === 'non' ? null : j;
  };
  /** ★ : les motifs conseillés pour ce musicien dans ce type de scène. */
  function stars(mu0, sc, x) {
    const mu = kindOf(mu0);
    if (mu === 'drums') return drumList(x).filter((p) => p.energy === energyOf(sc)).slice(0, 4).map((p) => p.id);
    if (mu === 'bass') return SS.sceneStars && SS.bassMotifs ? SS.sceneStars.sceneStars('bass', sc, styleOf(x).band, { ok: bassOK(x), spb: spbOf(x) }) : [];
    if (mu === 'keys') {
      if (!SS.keyboardist) return [];
      const kst = (style) => [...SS.keyboardist.stars(sc, 'acc', style, keysOK(x)), ...SS.keyboardist.stars(sc, 'arp', style, keysOK(x))];
      const own = styleOf(x).id === 'pop' ? [] : kst(styleOf(x).band); // les motifs du style d'abord (salsa, house…)
      return [...new Set([...own, ...kst('all')])].slice(0, 4);
    }
    if (mu === 'pad') return SS.sceneStars ? SS.sceneStars.sceneStars('chords', sc, styleOf(x).band, { ok: (id) => motifs('pad').includes(id) }) : [];
    if (mu === 'horns') {
      const h = hornOf(mu0, x);
      return h.solo ? SOLO_STARS[baseOf(sc) || sc] || [] : SS.horns.sceneStars(sc, h.form).filter(hornsOK(h.form, x)).slice(0, 4);
    }
    if (mu === 'guitar') return guitarStars(mu0, sc, x);
    if (mu === 'solo') return SOLO_STARS[baseOf(sc) || sc] || [];
    if (mu === 'arp') return ARP().stars(styleOf(x).id, baseOf(sc) || sc, meterOf(x));
    if (mu === 'sampler') return SB() && !(x && smpMode(x) === 'instrument') && smpStar(sc) ? [smpStar(sc)] : [];
    return [];
  }
  /** Nom d'un motif. */
  function motifName(mu0, id, x) {
    const mu = kindOf(mu0);
    if (mu === 'drums') return (drumList(x).find((p) => p.id === id) || { name: id }).name;
    if (mu === 'bass') return SS.bassMotifs ? SS.bassMotifs.name(id) : id;
    if (mu === 'keys') return SS.keyboardist ? SS.keyboardist.name(id) : id;
    if (mu === 'pad') return SS.padMotifs ? SS.padMotifs.name(id) : id;
    if (mu === 'horns') {
      const h = hornOf(mu0, x);
      const j = h.solo ? SOLO_JEUX.find((y) => y[0] === id) : SS.horns.jeux(h.form).find((y) => y.id === id);
      return j ? (h.solo ? j[1] : j.label) : id;
    }
    if (mu === 'guitar') return guitarName(id);
    if (mu === 'solo') return (SOLO_JEUX.find((y) => y[0] === id) || [id, id])[1];
    if (mu === 'arp') return ARP().name(id);
    if (mu === 'sampler') return (SB() && SB().JEU[id] && SB().JEU[id].label) || id;
    return id;
  }
  /** Nom d'un motif du Guitariste (motif de guitare, riff, accord plaqué ou jeu de solo). */
  function guitarName(id) {
    const s = GTR_SOLO.find((j) => j[0] === id);
    if (s) return s[1];
    if (/^r:/.test(id) && SS.GuitarRiffs && SS.GuitarRiffs.byId(id.slice(2))) return SS.GuitarRiffs.byId(id.slice(2)).name;
    const m = /^g:/.test(id) && SS.GuitarArp ? SS.GuitarArp.MOTIFS.find((y) => y.id === id.slice(2)) : null;
    if (m) return m.name;
    return { strum: 'Accords grattés', pluck: 'Accords pincés', chop: 'Accords hachés', pulse8: 'Accords en croches', sustain: 'Accords tenus' }[id] || id;
  }
  /** Petit texte sous le nom d'un motif (le jeu du Guitariste : Arpèges, Accords, Riffs, Solos) ; '' pour les autres. */
  const motifSub = (mu0, id) => (kindOf(mu0) === 'guitar' ? GTR_JEU[gtrJeu(id)] || '' : '');
  /** Ce que joue le plan pour ce musicien dans ce type de scène : { id, name } ; id null si le musicien ne joue pas. */
  function planPart(mu0, sc, x) {
    const mu = kindOf(mu0);
    if (isOrd(mu)) return { id: null, name: 'Ne joue pas' };
    if (energySet(x, sc)) return energyPart(mu0, energySet(x, sc), x);
    if (mu === 'horns') {
      // chaque Cuivres suit sa façon de jouer : la section le premier ★ de la scène, le soliste le plan du modèle
      const h = hornOf(mu0, x);
      const d = h.solo ? null : SS.horns.defaultJeu(sc, h.form);
      const id = h.solo ? SOLO_PLAN[baseOf(sc) || sc] : d && !hornsOK(h.form, x)(d) ? stars(mu0, sc, x)[0] || null : d;
      return id ? { id, name: motifName(mu0, id, x) } : { id: null, name: 'Ne joue pas' };
    }
    if (mu === 'sampler') {
      const id = x && smpMode(x) === 'instrument' ? null : smpStar(sc); // Instrument : il ne joue que ses notes
      return id ? { id, name: motifName(mu0, id, x) } : { id: null, name: 'Ne joue pas' };
    }
    if (mu === 'solo') {
      const id = SOLOIST_PLAN[baseOf(sc) || sc] || null;
      return id ? { id, name: motifName(mu0, id, x) } : { id: null, name: 'Ne joue pas' };
    }
    if (mu === 'guitar') {
      // le jeu écrit par le style pour cette scène (skank du Reggae…), s'il va avec la guitare choisie
      const fix = !isSecond(mu0) && ((styleOf(x).sec[baseOf(sc) || sc] || {}).guitar);
      if (fix && guitarMotifs(mu0, x).includes(fix)) return { id: fix, name: motifName(mu0, fix, x) };
      // le premier ★ de la scène ; le second Guitariste évite de doubler le premier
      const st = guitarStars(mu0, sc, x);
      const main = isSecond(mu0) && x && x.mus && x.mus.guitar && x.mus.guitar.on ? planPart('guitar', sc, x).id : null;
      const id = st.find((m) => m !== main) || st[0] || null;
      return id ? { id, name: motifName(mu0, id, x) } : { id: null, name: 'Ne joue pas' };
    }
    if (mu === 'arp') {
      // le premier ★ de la scène ; le second Arpège évite de doubler le premier
      const st = stars(mu, sc, x);
      const main = isSecond(mu0) && x && x.mus && x.mus.arp && x.mus.arp.on ? planPart('arp', sc, x).id : null;
      const id = st.find((m) => m !== main) || st[0];
      return { id, name: motifName(mu, id, x) };
    }
    if (isSecond(mu0)) {
      // le second d'un type : le premier ★ de la scène qui ne double pas le premier musicien
      const main = planPart(mu, sc, x).id;
      const st = stars(mu, sc, x);
      const id = st.find((m) => m !== main) || st[0] || main || motifs(mu, x)[0];
      return id ? { id, name: motifName(mu, id, x) } : { id: null, name: 'Ne joue pas' };
    }
    const sec = sceneType(sc) ? secOf(typeof x === 'object' && x ? x : { style: styleOf(x).id, mode: 'major', scenes: [] }, sc) : {};
    const m = mu === 'drums' ? sec.drums : mu === 'bass' ? sec.bass : mu === 'pad' ? sec.pad : sec.keys;
    if (!m) return { id: null, name: 'Ne joue pas' };
    if (mu !== 'drums' && meterOf(x) !== '4/4') {
      // hors 4/4 : le mode du plan ramené à la mesure, comme le fait le moteur (js/bandsong.js fitMode)
      const f = SS.bandSong.fitMode(mu === 'pad' ? 'chords' : mu, m);
      return { id: f, name: motifName(mu, f, x) };
    }
    return { id: m, name: mu === 'drums' ? DRUM_PLAN[m] || m : motifName(mu, m, x) };
  }

  /* ---------- Énergie d'une scène : 1 Calme, 2 Normal, 3 Énergique ----------
   * r.energy[scène] = 1 | 2 | 3 (absent : celle du modèle, energyOf). Elle change la partie du « modèle » de chaque piste
   * (planPart), donc pas un motif choisi ni une partie retouchée ou venue de l'ordinateur, et la nuance de toute la scène.
   * Comme la Session jam : Normal joue le Couplet du style, Énergique son Refrain, Calme les parties les plus clairsemées. */
  const ENERGIES = [[1, 'Calme'], [2, 'Normal'], [3, 'Énergique']];
  const ENERGY_VEL = { 1: 0.68, 2: 0.86, 3: 1 };
  /** Énergie choisie pour une scène, ou 0 (celle du modèle). */
  const energySet = (r, sc) => (r && typeof r === 'object' && r.energy && r.energy[sc]) || 0;
  const levelOf = (r, sc) => energySet(r, sc) || energyOf(sc);
  function setEnergy(r, sc, e) {
    if (!sceneType(sc) || !ENERGY_VEL[e]) return;
    r.energy = { ...(r.energy || {}), [sc]: e };
    if (e === energyOf(sc)) delete r.energy[sc];
    if (!Object.keys(r.energy).length) delete r.energy;
  }
  /** La partie d'un musicien pour une énergie choisie : { id, name }, comme planPart. */
  function energyPart(mu0, e, x) {
    const bare = { ...x, energy: undefined };
    const at = (sc) => planPart(mu0, sc, bare);
    if (e > 1) return at(e === 3 ? 'chorus' : 'verse');
    const mu = kindOf(mu0);
    if (mu === 'drums') return at('verse').id ? { id: 'light', name: DRUM_PLAN.light } : at('verse');
    if (mu === 'sampler') return at('intro');
    const id = calmParts(bare, [...new Set([...PLAYERS.filter((k) => bare.mus[k] && bare.mus[k].on), mu0])])[mu0];
    return id ? { id, name: motifName(mu0, id, x) } : { id: null, name: 'Ne joue pas' };
  }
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
    const key = JSON.stringify([r.style, r.meter || '', mus, mus.map((mu) => r.mus && r.mus[mu] && [r.mus[mu].tok, r.mus[mu].snd])]);
    if (calmCache.has(key)) return calmCache.get(key);
    const cands = {};
    mus.forEach((mu) => {
      if (mu === 'drums') return;
      const ok = motifs(mu, r);
      const ids = [...new Set(CALM_SCENES.map((sc) => planPart(mu, sc, r).id).concat(CALM_EXTRA[mu] || []).filter((id) => id && ok.includes(id)))];
      if (ids.length) cands[mu] = ids;
    });
    const n = Math.max(0, ...Object.values(cands).map((l) => l.length));
    const hits = {}; // musicien → nombre d'attaques de chaque candidate
    for (let k = 0; k < n; k++) {
      const x = JSON.parse(JSON.stringify(r));
      x.scenes = ['verse'];
      x.parts = {};
      Object.keys(cands).forEach((mu) => x.mus && x.mus[mu] && (x.mus[mu].on = true));
      setBars(x, 'verse', 1);
      setChords(x, 'verse', ['I'], [1]);
      Object.entries(cands).forEach(([mu, l]) => setPart(x, mu, 'verse', l[Math.min(k, l.length - 1)]));
      const pj = build(clean(x));
      (pj ? pj.tracks : []).forEach((t) => {
        const mu = playerOfTrack(t);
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
  /** Partie choisie : un motif, 'off', ou null (celle du plan). */
  const partOf = (r, mu, sc) => (r.parts && r.parts[sc] && r.parts[sc][mu]) || null;
  /** Partie à l'écran : { id (motif, 'off' ou null : plan), name, plays }. */
  function partLabel(r, mu, sc) {
    if (wheelOf(r, mu, sc)) return { id: 'wheel', name: 'Rythme Wheel', plays: true };
    const p = partOf(r, mu, sc);
    if (p === 'off') return { id: 'off', name: 'Ne joue pas', plays: false };
    if (isPc(p)) return { id: p, name: 'De l’ordinateur', plays: true, pc: !editOf(r, mu, sc) }; // gardée telle quelle (pc), ou retouchée ici
    if (p) return { id: p, name: motifName(mu, p, r), plays: true };
    const pl = planPart(mu, sc, r);
    if (!pl.id && isAbs(editOf(r, mu, sc))) return { id: null, name: 'Mes notes', plays: true }; // notes écrites là où le modèle se tait : elles jouent
    return { id: null, name: pl.name, plays: !!pl.id };
  }
  /** Choisit la partie (motif, 'off' ou null pour revenir au plan). */
  /** Le rythme de la Rhythm Wheel d'une scène (il remplace la Batterie) est retiré : un motif ou une retouche le remplace. */
  function dropWheel(r, mu, sc) {
    if (kindOf(mu) !== 'drums' || !r.wheels || !r.wheels[sc]) return;
    delete r.wheels[sc];
    if (!Object.keys(r.wheels).length) delete r.wheels;
  }
  /** Met un rythme de la Rhythm Wheel (état de js/rhythmwheel.js) à la place de la Batterie d'un type de scène. */
  function setWheel(r, sc, state) {
    const w = SS.wheel.normalize(JSON.parse(JSON.stringify(state)));
    if (!w || !sceneType(sc) || meterOf(r) !== '4/4') return false;
    w.wheels.forEach((x) => x.hands.forEach((h) => delete h.track));
    setPart(r, 'drums', sc, null);
    // Batterie pas encore là : elle arrive pour ce rythme seulement, les autres scènes restent sans
    if (!r.mus.drums.on) r.scenes.filter((x) => x !== sc && !wheelOf(r, 'drums', x)).forEach((x) => setPart(r, 'drums', x, 'off'));
    r.mus.drums.on = true;
    r.wheels = { ...(r.wheels || {}), [sc]: w };
    return true;
  }
  const wheelOf = (r, mu, sc) => (kindOf(mu) === 'drums' && r.wheels && r.wheels[sc]) || null;
  function setPart(r, mu, sc, v) {
    dropWheel(r, mu, sc);
    setEdit(r, mu, sc, null); // un autre motif : la retouche est oubliée
    r.parts = r.parts || {};
    const row = { ...(r.parts[sc] || {}) };
    if (v) row[mu] = v;
    else delete row[mu];
    if (Object.keys(row).length) r.parts[sc] = row;
    else delete r.parts[sc];
  }
  /**
   * Varier : un autre motif du style tiré au hasard pour ce musicien dans ce type de scène, jamais celui qu'il joue
   * déjà ; deux fois sur trois parmi les ★ de la scène (s'il en reste). rnd : fonction 0..1 (Math.random par défaut).
   * Retourne l'identifiant du motif, ou null s'il n'y a pas d'autre motif.
   */
  function varyPick(r, mu, sc, rnd = Math.random) {
    const cur = partOf(r, mu, sc) || planPart(mu, sc, r).id;
    const all = motifs(mu, r).filter((id) => id !== cur);
    if (!all.length) return null;
    const st = stars(mu, sc, r).filter((id) => all.includes(id));
    const pool = st.length && rnd() < 2 / 3 ? st : all;
    return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
  }
  /** Ce qu'il faut garder pour revenir en arrière après Varier : le motif choisi et la partie retouchée. */
  const partState = (r, mu, sc) => ({ part: partOf(r, mu, sc), edit: editOf(r, mu, sc) ? JSON.parse(JSON.stringify(editOf(r, mu, sc))) : null, wheel: wheelOf(r, mu, sc) });
  /** Remet un état rangé par partState. */
  function restorePart(r, mu, sc, st) {
    setPart(r, mu, sc, st.part);
    if (st.wheel) setWheel(r, sc, st.wheel);
    if (st.edit) setEdit(r, mu, sc, st.edit);
  }
  /** Types de scène de la chanson, dans l'ordre de leur première apparition. */
  const sceneTypes = (r) => [...new Set(r.scenes)];

  /** Réglages par scène pour SS.bandSong.build (option parts). */
  function buildParts(r) {
    const out = {};
    const seconds = PLAYERS.filter((id) => (isSecond(id) || FIRST[kindOf(id)]) && r.mus[id] && r.mus[id].on);
    // un second musicien (ou un Cuivres) joue toujours une partie dite (sinon le moteur lui donnerait celle du premier)
    const types = new Set([...Object.keys(r.parts || {}), ...Object.keys(r.edits || {}), ...Object.keys(r.breaks || {}), ...Object.keys(r.energy || {}), ...(seconds.length ? r.scenes : [])]);
    types.forEach((sc) => {
      const row = (r.parts && r.parts[sc]) || {};
      const ed = (r.edits && r.edits[sc]) || {};
      const p = {};
      const off = [];
      const inst = (id, v) => ((p.inst = p.inst || {})[instOf(id, r)] = v);
      PLAYERS.forEach((id) => {
        const kind = kindOf(id);
        if (kind === 'horns') {
          if (!r.mus[id] || !r.mus[id].on) return;
          const h = hornOf(id, r);
          const jeu = row[id] === 'off' ? null : row[id] || planPart(id, sc, r).id;
          if (h.solo) inst(id, jeu ? { mode: jeu } : { off: true });
          else (p.inst = p.inst || {})[bandMuOf(id, r)] = jeu ? { horns: { jeu } } : { off: true }; // section : réglages par musicien (js/bandsong.js)
          return;
        }
        if (kind === 'solo') {
          if (!r.mus[id] || !r.mus[id].on) return;
          const jeu = row[id] === 'off' ? null : row[id] || planPart(id, sc, r).id;
          inst(id, jeu ? { mode: jeu } : { off: true });
          return;
        }
        if (kind === 'arp') {
          // son motif, à sa vitesse ; des notes écrites (Pas, Jouer) le remplacent (applyAbs)
          if (!r.mus[id] || !r.mus[id].on) return;
          inst(id, row[id] === 'off' ? { off: true } : { one: ARP().one(row[id] || planPart(id, sc, r).id, arpOf(r, id, sc)) });
          return;
        }
        if (kind === 'sampler') {
          // le jeu de la scène ; des notes écrites (Pas, Jouer) jouent la boucle Entière (applyAbs pose les notes)
          if (!r.mus[id] || !r.mus[id].on) return;
          const jeu = row[id] === 'off' ? null : isAbs(ed[id]) ? 'entiere' : smpMode(r) === 'instrument' ? null : row[id] || planPart(id, sc, r).id;
          inst(id, jeu ? { smp: { jeu } } : { off: true });
          return;
        }
        if (kind === 'guitar') {
          if (!r.mus[id] || !r.mus[id].on) return;
          const m = row[id] === 'off' ? null : row[id] || planPart(id, sc, r).id;
          const mine = row[id] !== 'off' && isAbs(ed[id]); // notes écrites (Pas, Jouer) : la piste de la guitare les joue (applyAbs), même au solo
          const solo = !mine && !!m && /^m:/.test(m);
          inst(id, mine ? { mode: m && !/^m:/.test(m) ? m : 'strum' } : m && !solo ? { mode: m } : { off: true });
          if (guitarOf(id, r).electric) (p.inst = p.inst || {})[instOf(id, r, 'lead')] = solo ? { mode: m.slice(2) } : { off: true }; // solo : la piste lead joue, la guitare se tait
          return;
        }
        const mu = musician(kind, r);
        if (!mu || !mu.role || !r.mus[id] || !r.mus[id].on) return;
        const v = row[id];
        if (kind === 'drums') {
          if (v === 'off') return off.push(mu.role);
          const e = ed[id];
          if (e) {
            const L = fitLoop(lenOf(e), barsOf(sc, r)); // la piste (1 mesure ou plus) se répète sur la scène
            const quiet = (r.mus[id].add || []).filter((snd) => typeof e[laneOfSnd(snd)] !== 'string').map((snd) => [laneOfSnd(snd), '-'.repeat(L * STEPS)]); // pad ajouté, rien d'écrit ici : il se tait
            p.drums = { pattern: v || drumList(r)[0].id, style: drumStyle(r), edits: { bars: L, ...Object.fromEntries(quiet), ...Object.fromEntries(DRUM_LANES.filter(([k]) => typeof e[k] === 'string').map(([k]) => [k, e[k].slice(0, L * STEPS)])) } };
          } else if (v) p.drums = { pattern: v, style: drumStyle(r) };
          const brk = breakDrums(r, sc); // break de fin (sans motif choisi : il s'ajoute au jeu du modèle)
          if (brk) p.drums = { ...(p.drums || {}), ...brk };
          return;
        }
        if (v === 'off') return inst(id, { off: true }); // seul ce musicien se tait (pas l'autre du même type)
        const e = ed[id];
        const said = isSecond(id) || !!energySet(r, sc); // partie toujours dite au moteur, qui ne connaît que celle du modèle
        const m = v || (said ? planPart(id, sc, r).id : null);
        if (isAbs(e)) {
          // notes écrites au clavier : le moteur joue le motif, puis ses notes sont remplacées (applyAbs)
          if (m || isSecond(id)) inst(id, { mode: m || planPart(id, sc, r).id || (kind === 'bass' ? 'pulse8' : 'sustain') });
        } else if (kind === 'bass' && e) inst(id, { mode: bassId(e) });
        else if (kind === 'keys' && e) inst(id, { mode: m || planPart(id, sc, r).id || 'sustain', keys: { pat: e } });
        else if (m) inst(id, { mode: m });
        else if (said) inst(id, { off: true });
      });
      if (off.length) p.off = off;
      if (Object.keys(p).length) out[sc] = p;
    });
    return out;
  }

  /* ---------- Pas : la partie retouchée (une mesure de 16 pas) ---------- */
  /** Pistes de batterie de l'écran Pas : [lettre de la grille de l'assistant, son du kit, nom]. */
  /**
   * Pistes de batterie : les cinq d'origine (lettres des motifs de js/drum-patterns.js), puis les autres pièces du moteur,
   * rangées sous l'identifiant de leur son (comme la grille de l'assistant, voir gridSteps de js/bandsong.js).
   */
  const DRUM_LANES = [['K', 'bd', 'Grosse caisse'], ['S', 'sd', 'Caisse claire'], ['C', 'cp', 'Clap'], ['H', 'hh', 'Charleston fermé'], ['O', 'oh', 'Charleston ouvert'],
    ['rim', 'rim', 'Rimshot'], ['lt', 'lt', 'Tom grave'], ['mt', 'mt', 'Tom médium'], ['ht', 'ht', 'Tom aigu'], ['cr', 'cr', 'Crash'], ['rd', 'rd', 'Ride'],
    ['cb', 'cb', 'Cloche'], ['tb', 'tb', 'Tambourin'], ['sh', 'sh', 'Shaker'], ['perc', 'perc', 'Percussion'], ['misc', 'misc', 'Divers']];
  /** Les cinq pistes d'origine : toujours dans le point de départ d'une partie (les autres pièces gardent le jeu du modèle tant qu'on ne les écrit pas). */
  const FIRST_LANES = DRUM_LANES.slice(0, 5);
  /** Les 16 pads de Jouer, de haut en bas (rangée du bas : grosse caisse, caisse claire, clap, rim, comme un Circuit ou une MPC). */
  const PAD_GRID = ['cr', 'rd', 'cb', 'tb', 'lt', 'mt', 'ht', 'sh', 'H', 'O', 'perc', 'misc', 'K', 'S', 'C', 'rim'];
  /** Répéter (roulements) : [pas de 16e entre deux coups, nom] ; 0 = pas de répétition. */
  const PAD_REPS = [[0, 'Non'], [4, '1/4'], [2, '1/8'], [1, '1/16'], [0.5, '1/32'], [4 / 3, '1/8 T'], [2 / 3, '1/16 T']];
  /** Force des pads : au doigt (hauteur du toucher sur le pad) ou fixe. */
  const PAD_FORCES = [['doigt', 'Doigt'], ['fort', 'Fort', 1], ['moyen', 'Moyen', 0.68], ['doux', 'Doux', 0.4]];
  /** Force d'un toucher : f = hauteur sur le pad (0 en bas, 1 en haut) ; mode fixe : sa valeur. */
  const padVel = (mode, f) => {
    const fx = PAD_FORCES.find((x) => x[0] === mode && x[2]);
    return fx ? fx[2] : Math.max(0.25, Math.min(1, 0.2 + 0.9 * f));
  };
  /** Lettre de la piste pour une force : x accent, o normal, . ghost note (les nuances de js/drum-patterns.js). */
  const padLevel = (v) => (v > 0.8 ? 'x' : v > 0.55 ? 'o' : '.');
  const laneOfSnd = (snd) => (DRUM_LANES.find((l) => l[1] === snd) || [])[0];
  const sndOfLane = (k) => (DRUM_LANES.find((l) => l[0] === k) || [])[1];
  /** Réglages des pads rangés dans la recette : pièces ajoutées (add) et kit choisi pièce par pièce (padKit). */
  function cleanPads(x) {
    const out = {};
    const ok = (snd) => DRUM_LANES.some((l) => l[1] === snd);
    const add = Array.isArray(x.add) ? [...new Set(x.add.filter((v) => typeof v === 'string' && ok(v)))] : [];
    if (add.length) out.add = add;
    const pk = {};
    if (x.padKit && typeof x.padKit === 'object') Object.entries(x.padKit).forEach(([snd, k]) => ok(snd) && B().KITS[k] && B().kitHas(k, snd) && (pk[snd] = k));
    if (Object.keys(pk).length) out.padKit = pk;
    return out;
  }
  /** Pad absent du kit : joué une première fois avec ●, il entre dans le kit (il ne joue que ce qu'on écrit). */
  function addPiece(r, mu, snd) {
    const st = r.mus && r.mus[mu];
    if (!st || !laneOfSnd(snd) || kitSounds(r, mu).has(snd)) return false;
    st.add = [...(st.add || []), snd];
    return true;
  }
  /** Kit d'une pièce : celui choisi pour ce pad, sinon celui de la Batterie. */
  function padKitOf(r, mu, snd) {
    const st = r.mus && r.mus[mu];
    const pk = st && st.padKit && st.padKit[snd];
    if (pk) return pk;
    const list = sounds(mu, r);
    return (list[st && st.pick] || list[0] || {}).tok;
  }
  /** Kits qui ont cette pièce : { kit, label, mine (celui de la Batterie) }, celui de la Batterie d'abord. */
  function padKits(r, mu, snd) {
    const list = sounds(mu, r);
    const st = r.mus && r.mus[mu];
    const mine = (list[st && st.pick] || list[0] || {}).tok;
    const ids = Object.keys(B().KITS).filter((k) => B().kitHas(k, snd));
    if (mine && !ids.includes(mine)) ids.unshift(mine);
    return [mine, ...ids.filter((k) => k !== mine)].filter(Boolean).map((k) => ({ kit: k, label: (B().KITS[k] || {}).label || k, mine: k === mine }));
  }
  /** Choisit le kit d'un pad (celui de la Batterie : on revient au kit). */
  function setPadKit(r, mu, snd, kit) {
    const st = r.mus && r.mus[mu];
    if (!st || !laneOfSnd(snd)) return false;
    const pk = { ...(st.padKit || {}) };
    const list = sounds(mu, r);
    if (!kit || kit === (list[st.pick] || list[0] || {}).tok) delete pk[snd];
    else if (B().KITS[kit] && B().kitHas(kit, snd)) pk[snd] = kit;
    else return false;
    if (Object.keys(pk).length) st.padKit = pk;
    else delete st.padKit;
    return true;
  }
  /** Pistes toujours écrites dans une partie retouchée ; le clap (C) n'y est que s'il a été écrit (sinon il joue le motif). */
  const BASE_LANES = ['K', 'S', 'H', 'O'];
  /**
   * Pistes de l'écran Pas : celles des pièces du kit de ce musicien (Dance : snare et clap), e = partie écrite.
   * Un kit inconnu garde les quatre pistes d'origine.
   */
  function drumLanes(r, mu0 = 'drums', e = null) {
    const have = kitSounds(r, mu0);
    const add = (r && r.mus && r.mus[mu0] && r.mus[mu0].add) || [];
    // les cinq pistes d'origine du kit ; les autres pièces dès qu'elles sont ajoutées ou écrites (sinon le modèle les joue)
    const out = DRUM_LANES.filter(([k, snd], i) => have.has(snd) && (i < 5 || add.includes(snd) || (e && typeof e[k] === 'string')));
    return out.length ? out : FIRST_LANES.filter(([k]) => BASE_LANES.includes(k));
  }
  /** Sons des pièces du kit de ce musicien (bd, sd, cp, hh, oh, cr…). */
  function kitSounds(r, mu0 = 'drums') {
    const m = musician('drums', r);
    const st = r && r.mus && r.mus[mu0];
    const pieces = m && m.pieces ? kitPieces(r, mu0, m) : [];
    const list = st ? sounds(mu0, r) : [];
    const tok = (list[st && st.pick] || list[0] || {}).tok;
    const have = new Set(st && st.son === 'pc' ? PC().pieces(r, mu0) : []); // batterie de l'ordinateur : ses pièces aussi
    pieces.forEach((pc) => {
      try {
        have.add(B().pieceOpts(tok, pc).opts.sound);
      } catch (e) {}
    });
    return have;
  }
  /** Lignes de la basse dans l'écran Pas (de l'aigu au grave), par rapport à l'accord en cours (noms de js/mybass.js). */
  const BASS_ROWS = [12, 's', 7, 5, 't', 0, -5];
  const rowName = (v) => ((SS.myBass && SS.myBass.ROWS.find((x) => x[0] === v)) || [v, String(v)])[1];
  /** Jetons de la main gauche du Clavier (les autres sont ceux de la main droite). */
  const isLH = (t) => /^(B|b|O|F|L[1358])$/.test(t);

  /* ---------- Longueur de la piste écrite (Pas, Jouer) : 1 mesure ou plus, un diviseur de la longueur de la scène ----------
   * edits[scène][musicien].len = mesures jouées en boucle (absent : 1) ; .top (notes) ou la longueur des pistes (batterie) =
   * mesures écrites, len ou plus : raccourcir garde les mesures en trop, qui reviennent si on rallonge. */
  const LOOP_MAX = 16;
  const intIn = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
  const lenOf = (e) => intIn(e && e.len, 1, LOOP_MAX, 1);
  /** Mesures écrites de la partie retouchée (au moins 1). */
  const topOf = (e) => (!e || typeof e !== 'object' ? 1 : Array.isArray(e.abs) ? Math.max(lenOf(e), intIn(e.top, 1, LOOP_MAX, 1)) : typeof e.K === 'string' ? Math.max(1, Math.floor(e.K.length / STEPS)) : 1);
  const loopMeta = (v, top) => {
    const len = Math.min(top, lenOf(v));
    return { ...(len > 1 ? { len } : {}), ...(Array.isArray(v.abs) && top > len ? { top } : {}) };
  };
  /** Longueurs possibles d'une piste dans une scène de `bars` mesures : ses diviseurs (8 → 1, 2, 4, 8). */
  const loopChoices = (bars) => Array.from({ length: bars }, (_, i) => i + 1).filter((d) => bars % d === 0);
  /** Longueur jouée : la plus grande qui tombe juste dans la scène, sans dépasser celle choisie. */
  const fitLoop = (len, bars) => Math.max(...loopChoices(Math.max(1, bars)).filter((d) => d <= len));
  /** Mesures jouées en boucle par ce musicien dans ce type de scène (1 sans retouche). */
  const loopOf = (r, mu, sc) => (!editOf(r, mu, sc) && isPc(partOf(r, mu, sc)) ? pcLoop(r, mu, sc) : fitLoop(lenOf(editOf(r, mu, sc)), barsOf(sc, r)));
  /** Partie de l'ordinateur : la plus petite longueur qui la rejoue en entier (16 mesures au plus). */
  function pcLoop(r, mu, sc) {
    const pts = PC().points(r, mu, sc, Infinity);
    const B = barsOf(sc, r);
    const ok = loopChoices(B).filter((n) => n <= LOOP_MAX);
    const key = (x, n) => `${Math.round(((x[0] * B) % n) * STEPS * 4) / 4}|${Math.round(x[1] * B * STEPS * 4) / 4}|${x[2]}`;
    return ok.find((n) => {
      const bars = Array.from({ length: B / n }, (_, i) => pts.filter((x) => Math.floor((x[0] * B) / n + 1e-6) === i).map((x) => key(x, n)).sort().join(' '));
      return bars.every((x) => x === bars[0]);
    }) || ok[ok.length - 1];
  }
  /**
   * Change la longueur de la piste (Pas, Jouer). Rallonger recopie les mesures déjà écrites (on entend la même chose) ;
   * raccourcir garde les mesures en trop pour plus tard.
   */
  function setLoop(r, mu, sc, n) {
    if (!loopChoices(barsOf(sc, r)).includes(n)) return false;
    const kind = kindOf(mu);
    const drums = kind === 'drums';
    const e0 = editOf(r, mu, sc);
    const e = drums ? startEdit(r, mu, sc) : { abs: startAbs(r, mu, sc) };
    const top = drums ? topOf(e) : e0 ? topOf(e0) : loopOf(r, mu, sc); // mesures déjà écrites
    if (n > top) {
      const from = Math.min(top, loopOf(r, mu, sc)); // la boucle qu'on entend, recopiée
      const W = from * STEPS;
      if (drums) DRUM_LANES.filter(([k]) => typeof e[k] === 'string').forEach(([k]) => {
        const src = e[k].slice(0, W);
        e[k] = e[k].slice(0, top * STEPS) + Array.from({ length: (n - top) * STEPS }, (_, i) => src[(top * STEPS + i) % W]).join('');
      });
      else {
        const add = [];
        for (let b = top; b < n; b++) e.abs.filter((x) => x[0] < W && Math.floor(x[0] / STEPS) === b % from).forEach((x) => add.push([x[0] + (b - (b % from)) * STEPS, ...x.slice(1).map((y) => (y && typeof y === 'object' ? { ...y } : y))]));
        e.abs = [...e.abs.filter((x) => x[0] < top * STEPS), ...add];
      }
    }
    e.len = n;
    if (!drums) e.top = Math.max(top, n);
    setEdit(r, mu, sc, e);
    return true;
  }

  function cleanEdit(mu0, v) {
    const mu = kindOf(mu0);
    if (mu === 'drums') {
      if (!v || typeof v !== 'object') return null;
      // pistes de 16 pas × top mesures (toutes de la même longueur) ; len : mesures jouées en boucle (1 si absent)
      const lens = DRUM_LANES.map(([k]) => (typeof v[k] === 'string' && /^[xo.r-]+$/.test(v[k]) && v[k].length % STEPS === 0 ? v[k].length / STEPS : 0));
      const top = Math.min(LOOP_MAX, Math.max(1, ...lens));
      const out = {};
      DRUM_LANES.forEach(([k], i) => {
        if (lens[i]) out[k] = v[k].slice(0, top * STEPS).padEnd(top * STEPS, '-');
        else if (BASE_LANES.includes(k)) out[k] = '-'.repeat(top * STEPS); // clap non écrit : il garde le jeu du motif
      });
      return { ...out, ...loopMeta(v, top) };
    }
    if ((mu === 'bass' || mu === 'keys' || mu === 'horns' || mu === 'guitar' || mu === 'solo' || mu === 'arp' || mu === 'sampler') && v && typeof v === 'object' && Array.isArray(v.abs)) {
      const top = Math.max(lenOf(v), intIn(v.top, 1, LOOP_MAX, 1));
      return { ...cleanAbs(v.abs, mu, top), ...loopMeta(v, top) };
    }
    if (mu === 'bass') return Array.isArray(v) && SS.myBass ? SS.myBass.cleanNotes(v, STEPS, 1) : null;
    if (mu === 'keys') return SS.keyboardist && SS.keyboardist.parsePat(v) ? v.trim().split(/\s+/).join(' ') : null;
    return null;
  }
  /** Identifiant du motif de basse écrit d'après ses notes (le même pour les mêmes notes, sur le téléphone comme sur l'ordinateur). */
  function bassId(notes) {
    const txt = JSON.stringify(notes);
    let h = 2166136261;
    for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 16777619);
    return 'my_tel' + (h >>> 0).toString(36);
  }
  /** Motifs de basse écrits d'une recette ({ id, name, meter, notes }), à faire connaître au moteur avant la construction. */
  function bassMotifs(r) {
    return Object.entries(r.edits || {}).flatMap(([sc, e]) => ['bass', 'bass2'].filter((id) => e[id] && !isAbs(e[id])).map((id) => ({ id: bassId(e[id]), name: `${sceneType(sc, r).label}${isSecond(id) ? ' 2' : ''} (téléphone)`, meter: meterOf(r), notes: e[id] })));
  }

  /** Partie retouchée de ce musicien dans ce type de scène, ou null. */
  const editOf = (r, mu, sc) => (r.edits && r.edits[sc] && r.edits[sc][mu]) || null;
  /** Range la partie retouchée (null : on revient au motif). */
  function setEdit(r, mu, sc, v) {
    r.edits = r.edits || {};
    const row = { ...(r.edits[sc] || {}) };
    const c = v == null ? null : cleanEdit(mu, v);
    if (c) dropWheel(r, mu, sc);
    if (c) row[mu] = c;
    else delete row[mu];
    if (Object.keys(row).length) r.edits[sc] = row;
    else delete r.edits[sc];
  }

  /**
   * Point de départ de l'écran Pas : ce que joue la partie choisie (motif ou modèle), en une mesure. Batterie : { K, S, C, H, O } ;
   * basse : notes ; clavier : 16 pas (textes, '' = rien). La partie déjà retouchée l'emporte.
   */
  function startEdit(r, mu0, sc) {
    const mu = kindOf(mu0);
    const e = editOf(r, mu0, sc);
    if (mu === 'keys') return e ? SS.keyboardist.stepsOf(null, e) : SS.keyboardist.startSteps(partLabel(r, mu0, sc).plays ? partOf(r, mu0, sc) || planPart(mu0, sc, r).id : null);
    if (e && mu === 'drums' && typeof e.C !== 'string') {
      // partie écrite avant la piste Clap : le clap y jouait la caisse claire écrite (voir patternLane de js/bandsong.js)
      return { ...JSON.parse(JSON.stringify(e)), C: e.S };
    }
    if (e) return JSON.parse(JSON.stringify(e));
    if (mu === 'drums') return drumStart(r, mu0, sc);
    const p = partLabel(r, mu0, sc);
    if (mu === 'bass') return p.plays && SS.myBass ? SS.myBass.fromMotif(partOf(r, mu0, sc) || planPart(mu0, sc, r).id).filter((n) => n[0] < STEPS).map((n) => [n[0], Math.min(n[1], STEPS - n[0]), n[2], n[3]]) : [];
    return [];
  }
  /** Batterie : ce que joue la partie choisie (motif ou modèle), une mesure de chaque piste. */
  function drumStart(r, mu0, sc) {
    const p = partLabel(r, mu0, sc);
    const empty = Object.fromEntries(FIRST_LANES.map(([k]) => [k, '-'.repeat(STEPS)]));
    if (!p.plays) return empty;
    const pat = partOf(r, mu0, sc) && SS.drumPattern(drumStyle(r), partOf(r, mu0, sc));
    // un motif sans clap fait jouer au clap sa caisse claire (patternLane de js/bandsong.js)
    const laneOf = (k) => (k === 'C' && !/[xo.r]/.test(pat.lanes.C || '') ? pat.lanes.S : pat.lanes[k]) || '';
    if (pat) return Object.fromEntries(FIRST_LANES.map(([k]) => [k, laneOf(k).padEnd(STEPS, '-').slice(0, STEPS).replace(/[^xo.r-]/g, '-')]));
    // jeu du modèle (généré, sans motif écrit) : la première mesure de la scène construite
    const proj = build({ ...r, mus: { ...r.mus, drums: { ...r.mus.drums, on: true } }, scenes: [sc], reps: undefined });
    const scene = sceneIn(proj, sc);
    if (!scene) return empty;
    const own = isPc(partOf(r, mu0, sc));
    const n = own ? pcLoop(r, mu0, sc) : 1; // partie de l'ordinateur : toutes ses pièces, sur toute sa longueur
    const lv = (v) => (!v ? '-' : v > 0.8 ? 'x' : v > 0.55 ? 'o' : '.');
    const lanes = DRUM_LANES.map(([k, snd], i) => {
      const t = proj.tracks.find((x) => x.type === 'drum' && ((x.band && x.band.key === 'drums:' + snd) || (own && playerOfTrack(x) === mu0 && x.sound === snd)));
      const st = (t && !(scene.mute && scene.mute[t.id]) && scene.data[t.id] && scene.data[t.id].steps) || [];
      return i < FIRST_LANES.length || (own && t) ? [k, Array.from({ length: n * STEPS }, (_, j) => lv(st[j])).join('')] : null;
    });
    return { ...Object.fromEntries(lanes.filter(Boolean)), ...(n > 1 ? { len: n } : {}) };
  }

  /** Accord joué au pas `step` (depuis le début de la scène) : { rootPc, type, name }. */
  function chordAt(r, sc, step) {
    const sec = spec(r).sections[sc];
    if (!sec) return null;
    const key = keyOf(r);
    const sp = SS.bandSong.spansOf(sec, key, barsOf(sc, r));
    const s = sp.find((x) => step >= x.step && step < x.step + x.len) || sp[0];
    return s ? { rootPc: s.chord.rootPc, type: s.chord.type, name: nameOf(r, s.chord, key) } : null;
  }
  /** Demi-tons d'une ligne de basse au-dessus de la fondamentale de l'accord ('t' tierce, 's' septième). */
  function rowSemis(row, chord) {
    const minor = !!chord && /^(min|dim|m7|m$)/.test(chord.type || '');
    if (row === 't') return minor ? 3 : 4;
    if (row === 's') return chord && /maj7/.test(chord.type || '') ? 11 : 10;
    return typeof row === 'number' ? row : 0;
  }

  /**
   * Pose ou retire une note de basse (une note par pas ; elle tient jusqu'à la suivante, un temps au plus). keep : la note
   * est posée même si elle y était déjà (jeu au doigt enregistré).
   */
  function toggleBass(notes, step, row, { vel = 0.8, keep = false } = {}) {
    const had = notes.find((n) => n[0] === step);
    let out = notes.filter((n) => n[0] !== step);
    if (keep || !had || had[2] !== row) out.push([step, 1, row, had ? had[3] : vel]);
    out = out.sort((a, b) => a[0] - b[0]);
    return out.map((n, i) => {
      const next = i + 1 < out.length ? out[i + 1][0] : STEPS;
      const len = n[0] === step ? Math.min(4, next - n[0]) : Math.min(n[1], next - n[0]);
      return [n[0], Math.max(1, len), n[2], n[3]];
    });
  }
  /**
   * Pose ou retire l'accord (main droite) ou la basse (main gauche) du Clavier à un pas. tok : le jeton posé (C accord,
   * c accord court, B basse, O octave…) ; keep : il remplace celui de la même main au lieu de l'enlever (jeu au doigt).
   */
  function toggleKeys(steps, step, hand, { tok = hand === 'lh' ? 'B' : 'C', keep = false } = {}) {
    const toks = steps[step] ? steps[step].split('+') : [];
    const mine = toks.filter((t) => (hand === 'lh' ? isLH(t) : !isLH(t)));
    const rest = toks.filter((t) => !mine.includes(t));
    const next = mine.length && !keep ? rest : [...rest, tok];
    const out = steps.slice();
    out[step] = next.join('+');
    return out;
  }
  /** Les 16 pas du Clavier en motif réécrit (texte). */
  const keysPat = (steps) => SS.keyboardist.patText(steps);


  /* ---------- Chanson existante → recette (modifier sur le téléphone) ----------
   * Chanson du téléphone : sa recette, rangée avec elle (project.phone). Chanson faite ou retouchée sur l'ordinateur : une
   * recette où tout ce que l'ordinateur a fait est gardé tel quel (js/phonepc.js). */
  /** Hauteur (0..11) d'un nom de tonique (« D », « F♯ », « Bb »), ou null. */
  function tonicPc(name) {
    if (typeof name !== 'string' || !(name[0] in SS.LETTER_PC)) return null;
    const acc = name.slice(1).replace('#', '♯').replace('b', '♭');
    const d = acc === '♯' ? 1 : acc === '♭' ? -1 : acc === '' ? 0 : null;
    return d == null ? null : (((SS.LETTER_PC[name[0]] + d) % 12) + 12) % 12;
  }
  /** Musicien d'une piste construite (drums, bass, keys), ou null. */
  const roleOf = (t) => (t && t.band && typeof t.band.key === 'string' ? t.band.key.split(':')[0] : null);

  /**
   * Écoute seulement : coupe (M) ou isole (S) des musiciens dans une chanson construite, sans toucher à la recette.
   * mix : { mute: ['bass'], solo: ['drums'] }.
   */
  function listenMix(proj, mix) {
    const mute = (mix && mix.mute) || [];
    const solo = (mix && mix.solo) || [];
    (proj && proj.tracks ? proj.tracks : []).forEach((t) => {
      const id = playerOfTrack(t);
      const off = proj.phone && proj.phone.pc && PC().mutedAt(proj.phone, t.id); // piste coupée sur l'ordinateur : elle le reste
      t.mute = !!off || (!!id && mute.includes(id));
      t.solo = !!id && solo.includes(id);
    });
    return proj;
  }

  /** D'où vient une chanson enregistrée : 'phone' (sa recette suffit), 'pc' (faite ou retouchée sur l'ordinateur), ou null. */
  function originOf(d) {
    if (!d || typeof d !== 'object') return null;
    if (d.phone && d.phone.v === VERSION && !d.phone.pc && (!d.phoneSig || d.phoneHere)) return 'phone';
    const meter = (Array.isArray(d.timeSig) ? d.timeSig : [4, 4]).join('/');
    return PC() && Array.isArray(d.tracks) && d.tracks.length && METERS.includes(meter) ? 'pc' : null;
  }
  /**
   * Recette d'une chanson enregistrée (JSON, avant SS.normalizeProject) : { recipe, phone }, phone vrai quand le téléphone
   * l'a enregistrée le dernier ; null si le téléphone ne peut pas l'ouvrir (une mesure qu'il n'a pas).
   */
  function fromProject(d) {
    const from = originOf(d);
    if (!from) return null;
    const own = clean(d.phone);
    if (from === 'phone') return own ? { recipe: own, phone: true } : null;
    const was = CUR;
    try {
      if (own && own.pc && d.phoneSrc) {
        PC().load(own.pc.src, d.phoneSrc);
        return { recipe: own, phone: true };
      }
      const sig = own && d.phoneSig;
      if (sig && !own.pc && PC().same(sig, PC().sig(SS.normalizeProject(JSON.parse(JSON.stringify(d)))))) return { recipe: own, phone: true }; // l'ordinateur n'a rien changé
      const r = PC().importer(d, sig ? own : null, sig || null);
      return r ? { recipe: r, phone: false } : null;
    } finally {
      useMeter({ meter: was });
    }
  }

  /* ---------- Répétitions : combien de fois chaque scène de la liste est jouée de suite (×1 à ×8) ---------- */
  // recipe.reps[i] va avec recipe.scenes[i] ; absent : toutes à ×1 (chansons faites avant). Sur l'ordinateur : le ×n du bloc.
  const REPS_MAX = 8;
  const repOf = (r, i) => (Array.isArray(r.reps) && Number.isInteger(r.reps[i]) ? Math.min(REPS_MAX, Math.max(1, r.reps[i])) : 1);
  const repList = (r) => r.scenes.map((_, i) => repOf(r, i));
  function storeReps(r, list) {
    if (list.some((n) => n > 1)) r.reps = list;
    else delete r.reps;
  }
  /** Les transitions choisies une à une et les tonalités suivent leur scène (js/phonetrans.js, js/phonemod.js). */
  const following = (r, fn, keys = fn) => {
    const all = [SS.phoneTrans && SS.phoneTrans.move(r, fn), SS.phoneMod && SS.phoneMod.move(r, keys)].filter(Boolean);
    return () => all.forEach((f) => f());
  };
  /** Règle les répétitions de la scène n° i. */
  function setRep(r, i, n) {
    const list = repList(r);
    if (i < 0 || i >= list.length) return;
    list[i] = Math.min(REPS_MAX, Math.max(1, Math.round(n) || 1));
    storeReps(r, list);
  }
  /** L'ordre joué en Direct devient l'ordre des scènes : [{ scene, repeat }] (au-delà de ×8, la scène revient). */
  function setOrder(r, blocks) {
    const scenes = [];
    const reps = [];
    (blocks || []).forEach((b) => {
      if (!sceneType(b.scene)) return;
      for (let n = Math.max(1, b.repeat | 0); n > 0 && scenes.length < 24; n -= REPS_MAX) {
        scenes.push(b.scene);
        reps.push(Math.min(REPS_MAX, n));
      }
    });
    if (!scenes.length) return false;
    const key = SS.phoneMod ? SS.phoneMod.byType(r) : {};
    // un nouvel ordre joué : le niveau des transitions reste, pas les choix un par un ; une tonalité, si tout le type l'avait
    const keep = following(r, (own) => own.fill(null), (keys) => keys.splice(0, keys.length, ...scenes.map((id) => key[id] || null)));
    r.scenes = scenes;
    keep();
    storeReps(r, reps);
    return true;
  }
  /** Ajoute une scène (×1) à la fin. */
  function addScene(r, id) {
    if (!sceneType(id) || r.scenes.length >= 24) return;
    const list = repList(r);
    const keep = SS.phoneMod ? SS.phoneMod.grow(r, id) : () => {};
    r.scenes.push(id);
    keep();
    storeReps(r, [...list, 1]);
  }
  /** Réglages rangés par type de scène. */
  const BY_TYPE = ['parts', 'edits', 'chords', 'chordLen', 'chordMode', 'bars', 'types', 'flanger', 'arp', 'breaks', 'wheels', 'energy', 'lyrics'];
  /** Retire la scène n° i ; la dernière d'un type dupliqué emporte ses réglages. */
  function removeScene(r, i) {
    const list = repList(r);
    const keep = following(r, (own) => own.splice(i, 1));
    const [id] = r.scenes.splice(i, 1);
    list.splice(i, 1);
    keep();
    storeReps(r, list);
    if (id && id !== baseOf(id) && !r.scenes.includes(id))
      BY_TYPE.forEach((k) => {
        if (!r[k] || typeof r[k] !== 'object') return;
        delete r[k][id];
        if (!Object.keys(r[k]).length && k !== 'parts' && k !== 'edits') delete r[k];
      });
  }
  /** Déplace la scène n° from à la place to (glisser-déposer), avec ses répétitions. */
  function moveScene(r, from, to) {
    const n = r.scenes.length;
    if (from < 0 || from >= n || to < 0 || to >= n || from === to) return;
    const list = repList(r);
    const keep = following(r, (own) => own.splice(to, 0, own.splice(from, 1)[0]));
    r.scenes.splice(to, 0, r.scenes.splice(from, 1)[0]);
    keep();
    list.splice(to, 0, list.splice(from, 1)[0]);
    storeReps(r, list);
  }
  /**
   * Duplique la scène n° i : un nouveau type indépendant (« Couplet 2 »), juste après, avec une copie de ses parties,
   * notes, accords et mesures, et sa propre couleur. Son numéro dans la liste, ou -1.
   */
  function duplicateScene(r, i) {
    if (i < 0 || i >= r.scenes.length || r.scenes.length >= 24) return -1;
    const id = r.scenes[i];
    const b = baseOf(id);
    if (!b) return -1;
    let n = 2;
    while (n <= 24 && (r.scenes.includes(b + n) || (r.types && r.types[b + n]) || (r.pc && r.pc.sc[b + n]))) n++;
    if (n > 24) return -1;
    const nid = b + n;
    BY_TYPE.forEach((k) => {
      if (k !== 'types' && r[k] && r[k][id] != null) r[k][nid] = JSON.parse(JSON.stringify(r[k][id]));
    });
    if (r.pc) {
      const from = r.pc.sc[id] || r.pc.dup[id];
      if (from) r.pc.dup[nid] = from;
      if (r.pc.ch[id]) r.pc.ch[nid] = [...r.pc.ch[id]];
    }
    const used = new Set(sceneTypes(r).map((sc) => r.types && r.types[sc] && r.types[sc].color).filter(Boolean));
    r.types = r.types || {};
    r.types[nid] = { color: COPY_COLORS.find((c) => !used.has(c)) || COPY_COLORS[(n - 2) % COPY_COLORS.length] };
    const list = repList(r);
    const keep = following(r, (own) => own.splice(i + 1, 0, null), (keys) => keys.splice(i + 1, 0, keys[i]));
    r.scenes.splice(i + 1, 0, nid);
    keep();
    list.splice(i + 1, 0, list[i]);
    storeReps(r, list);
    return i + 1;
  }
  /* ---------- Copier la partie d'un musicien vers une autre scène (bouton ⧉ de l'écran du musicien) ----------
   * La scène visée reçoit le motif choisi, « Ne joue pas » ou la partie retouchée (avec sa longueur, rejouée à la
   * longueur qui tombe juste dans la scène), et le Flanger de la Nappe. C'est une copie : retoucher l'une ne change pas l'autre. */
  const partSnap = (r, mu, sc) => ({ part: partOf(r, mu, sc), edit: editOf(r, mu, sc) && JSON.parse(JSON.stringify(editOf(r, mu, sc))), flanger: flangerOf(r, mu, sc), arp: kindOf(mu) === 'arp' ? arpOf(r, mu, sc) : null, wheel: wheelOf(r, mu, sc) });
  /** Remet la partie d'un musicien dans une scène telle qu'elle était (partSnap) : sert aussi à « Annuler ». */
  function putPart(r, mu, sc, snap) {
    setPart(r, mu, sc, snap.part);
    if (snap.wheel) setWheel(r, sc, snap.wheel);
    if (snap.edit) {
      r.edits = r.edits || {};
      r.edits[sc] = { ...(r.edits[sc] || {}), [mu]: JSON.parse(JSON.stringify(snap.edit)) };
    }
    if (kindOf(mu) === 'pad') setFlanger(r, mu, sc, snap.flanger);
    if (kindOf(mu) === 'arp') setArp(r, mu, sc, snap.arp);
  }
  /** La partie de `from` telle qu'elle doit arriver dans `to` (le modèle de `from` devient son motif, nommé). */
  function copySnap(r, mu, from, to) {
    const s = partSnap(r, mu, from);
    if (s.part || s.edit || s.wheel) return s;
    const src = planPart(mu, from, r).id;
    if (src === planPart(mu, to, r).id) return s; // le même modèle des deux côtés
    if (!src) return { ...s, part: 'off' };
    if (motifs(mu, r).includes(src)) return { ...s, part: src };
    if (kindOf(mu) === 'drums') return { ...s, edit: cleanEdit(mu, drumStart(r, mu, from)) }; // jeu du modèle sans motif écrit
    return s;
  }
  /** Copie la partie du musicien `mu` de la scène `from` vers chaque scène de `to` ; rend de quoi annuler ({ scène: partSnap }). */
  function copyPart(r, mu, from, to) {
    const undo = {};
    (Array.isArray(to) ? to : [to]).filter((sc) => sc !== from && r.scenes.includes(sc)).forEach((sc) => {
      undo[sc] = partSnap(r, mu, sc);
      putPart(r, mu, sc, copySnap(r, mu, from, sc));
    });
    return undo;
  }
  /** Défait copyPart. */
  const undoCopy = (r, mu, undo) => Object.entries(undo || {}).forEach(([sc, s]) => putPart(r, mu, sc, s));
  /** Le nom est-il déjà celui d'une autre scène de la chanson (sans tenir compte des majuscules) ? */
  const nameTaken = (r, id, name) => sceneTypes(r).some((sc) => sc !== id && sceneType(sc, r).label.toLowerCase() === cleanName(name).toLowerCase());
  /** Renomme un type de scène (toutes ses places dans la liste) ; false si le nom est vide ou déjà pris. */
  function renameScene(r, id, name) {
    const s = cleanName(name);
    if (!sceneType(id) || !s || nameTaken(r, id, s)) return false;
    r.types = r.types || {};
    const t = { ...(r.types[id] || {}) };
    if (s === defaultLabel(id)) delete t.name;
    else t.name = s;
    if (Object.keys(t).length) r.types[id] = t;
    else delete r.types[id];
    if (!Object.keys(r.types).length) delete r.types;
    return true;
  }

  /* ---------- Notes écrites au clavier de pads (écran Pas de la Basse et du Clavier, façon Circuit Tracks) ----------
   * edits[scène][musicien] = { abs: [[pas, durée, note MIDI, vélocité], …] } : une mesure de 16 pas, qui se répète sur la
   * scène. Les notes restent celles tapées (elles ne suivent pas les accords). Basse : une note par pas ; Clavier et Guitariste : 6 au plus. */
  const isAbs = (e) => !!(e && typeof e === 'object' && Array.isArray(e.abs));
  const ABS_MAX = { bass: 1, keys: 6, horns: 1, guitar: 6, solo: 1, arp: 4, sampler: 6 }; // Cuivres : le soliste, une note à la fois ; Guitariste : notes seules ou accords (6 cordes)
  function cleanAbs(list, kind, top = 1) {
    const W = top * STEPS; // pas écrits (une mesure, ou plus pour une piste longue)
    const out = [];
    (Array.isArray(list) ? list : []).forEach((x) => {
      if (!Array.isArray(x)) return;
      const st = Math.round(+x[0]);
      const n = Math.round(+x[2]);
      // Sampler : pads d'effets (0–7), tranches (36 = la première) ou notes (Instrument) ; une note par pas sauf en Instrument (accords)
      const okN = kind === 'sampler' ? (n >= 0 && n < 8) || (n >= 12 && n <= 108) : n >= 12 && n <= 108;
      if (!(st >= 0 && st < W) || !okN) return;
      const same = out.filter((y) => y[0] === st);
      if (same.length >= ABS_MAX[kind] || same.some((y) => y[2] === n)) return;
      const len = Math.max(1, Math.min(W - st, Math.round(+x[1]) || 1));
      const b = kind === 'guitar' ? cleanBend(x[4]) : null; // bend d'une note de guitare
      out.push([st, len, n, Math.round(Math.max(0.1, Math.min(1, +x[3] || 0.75)) * 100) / 100, ...(b ? [b] : [])]);
    });
    out.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    return { abs: out };
  }
  /** Remplace, dans la chanson construite, la partie des musiciens dont les notes ont été écrites au clavier. */
  function applyAbs(proj, r) {
    proj.scenes.forEach((sc) => {
      const row = r.edits && r.edits[sc.sec];
      if (!row) return;
      proj.tracks.forEach((t) => {
        const id = playerOfTrack(t);
        const e = id && row[id];
        if (kindOf(id) === 'horns' && !hornOf(id, r).solo) return; // section de cuivres : jamais de notes écrites
        if (kindOf(id) === 'guitar' && roleOf(t) === 'lead') return; // Guitariste : ses notes vont sur la piste de la guitare, la piste du solo se tait
        if (!isAbs(e) || (r.parts && r.parts[sc.sec] && r.parts[sc.sec][id] === 'off')) return;
        const groups = new Map(); // un événement par pas et par durée (un accord)
        const bendOk = canBend(r, id);
        e.abs.forEach(([st, len, n, vel, bd]) => {
          const bend = bendOk && bd ? bd : null; // une électrique seulement
          const k = `${st}|${len}|${bend ? bend.amt + bend.kind : ''}`;
          if (!groups.has(k)) groups.set(k, { step: st, len, notes: [], vel, ...(bend ? { bend: { ...bend } } : {}) });
          const g = groups.get(k);
          g.notes.push(n);
          g.vel = Math.max(g.vel, vel);
        });
        const L = fitLoop(lenOf(e), sc.bars || 1) * STEPS; // la piste (1 mesure ou plus) se répète sur la scène
        const bar = [...groups.values()].filter((g) => g.step < L).map((g) => ({ ...g, len: Math.min(g.len, L - g.step) }));
        const events = [];
        for (let b = 0; b < (sc.bars || 1) * STEPS; b += L) bar.forEach((g) => events.push({ ...g, step: g.step + b, notes: [...g.notes], ...(g.bend ? { bend: { ...g.bend } } : {}) }));
        sc.data[t.id] = { ...(sc.data[t.id] || {}), events };
      });
    });
    return proj;
  }
  /**
   * Notes de départ de l'écran Pas (Basse, Clavier) : celles déjà écrites, sinon ce que joue la partie choisie (motif,
   * modèle ou ancienne retouche) dans la première mesure de la scène. [[pas, durée, note, vélocité], …]
   */
  function startAbs(r, mu, sc) {
    const e = editOf(r, mu, sc);
    if (isAbs(e)) return e.abs.map((x) => [...x]);
    if (kindOf(mu) === 'sampler') return []; // Sampler : ce qu'on écrit remplace le jeu de la scène (la boucle seule)
    if (!partLabel(r, mu, sc).plays) return [];
    const proj = build({ ...r, scenes: [sc], reps: undefined });
    const scene = sceneIn(proj, sc);
    const n = loopOf(r, mu, sc); // 1, ou toute la longueur d'une partie de l'ordinateur
    const evOf = (x) => (scene && x && scene.data[x.id] && scene.data[x.id].events) || [];
    const mine = proj ? proj.tracks.filter((x) => playerOfTrack(x) === mu) : [];
    const evs = evOf(mine.find((x) => evOf(x).length) || mine[0]); // Guitariste : la piste du solo quand c'est elle qui joue
    const out = [];
    evs.filter((ev) => ev.step >= 0 && ev.step < n * STEPS).forEach((ev) => ev.notes.forEach((m) => out.push([ev.step, Math.max(1, Math.min(n * STEPS - ev.step, Math.round(ev.len))), m, ev.vel ?? 0.75, ...(ev.bend ? [ev.bend] : [])])));
    return cleanAbs(out, kindOf(mu), n).abs;
  }
  /** Notes de la gamme de la chanson (classes de hauteur, la tonique d'abord). */
  const scalePcs = (r) => K().scaleOf(r.mode).map((d) => (r.tonic + d) % 12);

  /* ---------- Mixeur : une tranche par musicien, par-dessus le mix automatique ----------
   * recipe.mixer = { [musicien]: { db: -30..+6 (-30 : coupé), pan: -100..100 } } ; absent : 0 dB, panoramique du mix auto.
   * Le panoramique s'ajoute à celui du mix auto (une batterie garde l'écart de ses éléments). */
  const DB_MIN = -30;
  const DB_MAX = 6;
  const mixerOf = (r, id) => ({ db: 0, pan: 0, ...((r.mixer && r.mixer[id]) || {}) });
  /** Range le réglage d'une tranche ({ db, pan } ou null : retour au mix auto). */
  function setMixer(r, id, v) {
    const m = { ...mixerOf(r, id), ...(v || { db: 0, pan: 0 }) };
    const c = { db: Math.min(DB_MAX, Math.max(DB_MIN, Math.round(+m.db) || 0)), pan: Math.min(100, Math.max(-100, Math.round(+m.pan) || 0)) };
    r.mixer = { ...(r.mixer || {}) };
    if (c.db || c.pan) r.mixer[id] = c;
    else delete r.mixer[id];
    if (!Object.keys(r.mixer).length) delete r.mixer;
  }
  /** Gain d'un réglage en dB (0 : coupé). */
  const dbGain = (db) => (db <= DB_MIN ? 0 : Math.pow(10, db / 20));
  /** Applique les tranches du mixeur aux pistes construites (volume, panoramique). */
  function applyMixer(proj, r) {
    proj.tracks.forEach((t) => {
      const id = playerOfTrack(t);
      const m = id && r.mixer && r.mixer[id];
      if (!m) return;
      t.volume = Math.round(t.volume * dbGain(m.db) * 1000) / 1000;
      t.mix = t.mix || JSON.parse(JSON.stringify(SS.MIX_DEFAULTS));
      t.mix.pan = Math.round(Math.min(1, Math.max(-1, (t.mix.pan || 0) + m.pan / 100)) * 100) / 100;
    });
    return proj;
  }

  /** Durée de la chanson en secondes. */
  function seconds(r) {
    const bars = r.scenes.reduce((a, id, i) => a + barsOf(id, r) * repOf(r, i), 0);
    return Math.round((bars * 4 * 60) / r.tempo);
  }

  return { COPY_COLORS, smpSounds, smpSrc, smpTok, smpKey, smpSettings, smpMode, setSmpMode, smpRoot, setSmpRoot, smpJeu, setSmpJeu, setSmpOrig, setSmpCut, cleanCut, smpSlices, METERS, meterOf, spbOf, pageOf, stepMark, useMeter, setMeter, editCount, get STEPS() { return STEPS; }, LOOP_MAX, loopChoices, fitLoop, loopOf, setLoop, topOf, BARS, setBars, chordGrid, gridBars, LENS, isAbs, cleanAbs, applyAbs, startAbs, scalePcs, ABS_MAX, DB_MIN, DB_MAX, mixerOf, setMixer, dbGain, applyMixer, REPS_MAX, repOf, setRep, setOrder, addScene, removeScene, moveScene, duplicateScene, copyPart, undoCopy, renameScene, nameTaken, cleanName, renamePlayer, playerNameTaken, playerLabel, NAME_MAX, baseOf, STYLES, styleOf, MUSICIANS, PLAYERS, MAX_PLAYERS, setPick, soundFamilies, soundTrackOpts, soloShift, leadShift, hornOf, guitarOf, gtrNow, motifSub, TENUES, tenueOf, setTenue, tenueRelease, applyTenue, tenueTrack, TILTS, tiltOf, setTilt, FLANGER_LEVELS, flangerOf, setFlanger, arpOf, setArp, BREAKS, breakOf, breakChoices, canCrash, setBreak, breakDrums, kitSounds, varyPick, partState, restorePart, BEND_AMTS, BEND_KINDS, cleanBend, canBend, bendsOn, setBends, autoBends, kindOf, isSecond, playerInfo, players, canAdd, addPlayer, removePlayer, isOrd, hasEdits, playerOfTrack, SCENES, TEMPO_MIN, TEMPO_MAX, sceneType, sounds, fresh, empty, clean, keyLabel, tonicLabel, chordLine, spec, barsOf, chordsOf, trackOpts, build, pack, sceneIn, typeIn, originOf, tonicPc, seconds, motifs, stars, motifName, planPart, partLabel, setPart, sceneTypes, buildParts, energyOf, ENERGIES, levelOf, setEnergy, calmParts, DRUM_LANES, FIRST_LANES, PAD_GRID, PAD_REPS, PAD_FORCES, padVel, padLevel, laneOfSnd, sndOfLane, addPiece, padKitOf, padKits, setPadKit, drumLanes, BASS_ROWS, rowName, isLH, editOf, setEdit, startEdit, chordAt, rowSemis, toggleBass, toggleKeys, keysPat, bassId, fromProject, listenMix, CHORDS_MAX, romanOf, validRoman, chordName, chordList, chordsEdited, setChords, palette, readyGrids, setWheel, wheelOf };
})();
