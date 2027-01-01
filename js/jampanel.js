/*
 * Fenêtre « Session jam » (menu principal → Session jam…) : on touche un des 16 pads d'accords de la tonalité,
 * rangés comme ceux du Looper (SS.looper.chordPads : en bas les 7 accords et la tonique à l'octave, en haut les mêmes
 * avec une couleur, 7e par défaut ; touches 1 2 3 4 / A Z E R / Q S D F / W X C V), ou on joue au clavier MIDI ou au
 * micro ; un groupe virtuel suit en direct. À gauche de l'accord : l'énergie (Calme, Normal, Énergique) ; à droite :
 * Roulement, Break, Finir ; ▶ et ● dans le cadre de l'accord. Style, tempo, tonalité, couleur, micro, clavier MIDI et
 * réglages fins sont dans « ⚙ Paramètres ». Six musiciens : Batterie, Basse, Nappe, Clavier, Guitariste et Arpège
 * (un second clavier qui ne joue que des arpèges). Logique pure dans js/jam.js.
 *
 * Le groupe est une petite chanson d'une mesure construite par la recette du téléphone (js/phonesong.js : style, sons,
 * motifs des musiciens de l'assistant), jouée en boucle par le moteur en mode Direct (SS.audio.start, opts.live) : avant
 * chaque pas, pick() pose dans les pistes la mesure de l'accord en cours (construite une fois par accord, puis gardée).
 * Un nouvel accord part au pas choisi (tout de suite, au temps, à la mesure) : les notes tenues y sont rejouées.
 * Roulement, Break et Finir changent la batterie d'une mesure. ● garde la jam : accords par temps, énergie, notes jouées
 * (js/jam.js plan/recipe) ; « Créer la chanson » ouvre une nouvelle chanson dans la Grille (tes notes MIDI sur une piste).
 *
 * Bouton « 🎤 Micro » : l'accord gratté ou plaqué devant l'ordinateur (js/micin.js, js/micpitch.js) est suivi comme au clavier.
 * SS.jamPanel.init({ project, stop, loadSong, toast }) ; open() ; close() ; isOpen() ; state() ; play(notes) (Claude).
 */
window.SS = window.SS || {};

SS.jamPanel = (() => {
  const J = () => SS.jam;
  const P = () => SS.phoneSong;
  let app = null;
  let dlg = null;
  const $ = (q) => dlg.querySelector(q);
  const esc = SS.esc;
  const toast = (msg, ms) => (app && app.toast ? app.toast(msg, ms) : SS.ui.toast(msg, ms));
  const PREFS = 'stepseq.jam';
  const MUS = ['drums', 'bass', 'pad', 'keys', 'guitar', 'keys2']; // keys2 : l'Arpège (second clavier, arpèges seulement)
  /** Jeu qui a son son : le choisir prend aussi ce son (on peut en changer ensuite). */
  const PART_SOUND = { funkpique: 'libre_bass_finger', 'g:chic': 'libre_guitar_clean' };
  /** Jeux proposés dans Paramètres en plus de ceux du style (énergie et ★). */
  const STYLE_PARTS = { funk: { drums: ['disco-droit'], bass: ['funkpique'], guitar: ['g:chic'] } };
  const LABEL = { drums: 'Batterie', bass: 'Basse', pad: 'Nappe', keys: 'Clavier', guitar: 'Guitariste', keys2: 'Arpège' };
  const ENERGY = [['0', 'Calme'], ['1', 'Normal'], ['2', 'Énergique']];
  const COLORS_LABEL = { 7: '7e', sus4: 'sus4', add9: 'add9', sus2: 'sus2' };
  const QUANT = [['now', 'Tout de suite'], ['beat', 'Au temps'], ['bar', 'À la mesure']];
  const MY_SOUNDS = ['vcsl_steinway', 'vcsl_piano1', 'syn_riders', 'gm_epiano1', 'vcsl_organ_full', 'gm_drawbar_organ', 'syn_synep', 'vcsl_vibraphone'];
  const SPB = 16;
  const BEAT = 4;

  const st = {
    // réglages (gardés dans le navigateur)
    style: 'pop',
    tempo: null, // null : celui du style
    quant: 'beat',
    start: 'first', // 'first' : au premier accord ; 'count' : une mesure de décompte
    oneFinger: true,
    energy: '1', // '0' Calme, '1' Normal, '2' Énergique, 'auto' : suit la force du jeu (clavier MIDI)
    key: { tonic: 'C', mode: 'major' }, // tonalité choisie (pads d'accords, un doigt, chanson créée)
    color: '7', // couleur des deux rangées du haut des pads (SS.looper.CHORD_COLORS)
    on: { drums: true, bass: true, pad: true, keys: false, guitar: false, keys2: false },
    db: { drums: 0, bass: 0, pad: 0, keys: 0, guitar: 0, keys2: 0 },
    pick: { drums: 0, bass: 0, pad: 0, keys: 0, guitar: 0, keys2: 0 },
    part: { drums: '', bass: '', pad: '', keys: '', guitar: '', keys2: '' }, // '' : selon l'énergie
    mine: MY_SOUNDS[0],
    arpSnd: '', // son de l'Arpège choisi ('' : celui du style, SS.jam.arpSound)
    playMode: 'chords', // pads : 'chords' (accords) ou 'solo' (Soliste : notes de la gamme)
    gridLen: 4, // mesures de la Grille (4 ou 8)
    soloSnd: 'syn_swlead', // son du Soliste
    soloOct: 1, // octave du Soliste (-1 à 2) : 1 = la note la plus grave à l'octave 4
    // en jeu
    proj: null,
    sig: '', // empreinte de la recette du projet joué (sons, style)
    cache: new Map(), // mesure construite par accord / énergie / batterie
    playing: false,
    starting: false,
    chord: null,
    pending: null, // { chord, when }
    first: null, // groupe arrêté : accord de départ choisi d'un toucher (seuls ▶ et Espace lancent le groupe)
    gsel: null, // case de la Grille choisie (n°, depuis 0) : le prochain pad remplace son accord
    gUndo: [], // remplacements de cases : { arr, bar, old } (↶)
    gNew: null, // case remplacée à l'instant (verte un moment)
    played: [], // accords joués
    bar: -1, // mesures jouées depuis le départ
    barAbs: 0,
    e: 1, // énergie de la mesure en cours
    fill: null, // 'this' | 'next' | 'now'
    brk: false, // break demandé (mesure suivante)
    inBreak: false,
    crash: false,
    ending: 0, // 1 : la prochaine mesure est la fin ; 2 : mesure de fin en cours
    velAvg: 0.7,
    rec: false, // ● armé ou en cours
    take: null,
    result: null,
    heard: 0,
    hist: [], // dernières mesures jouées : [[{ at, chord }]] (js/jam.js histPush)
    grid: null, // grille qui tourne seule : { bars, i } (i : prochaine mesure à jouer)
    gridBar: null, // mesure de la grille en cours (changements au milieu de la mesure)
    gridIdx: -1, // mesure de la grille programmée (affichage)
    gridPer: 1, // grilles toutes faites : mesures par accord
    parts: J().PARTS.slice(0, 2).map((x) => ({ ...x, grid: null })), // Couplet, Refrain (＋ : Pont, Intro) : grille et énergie de chacune
    partNo: 0, // partie en cours
    partBar: 0, // mesures jouées depuis l'entrée dans la partie (couches du Looper)
    partNext: null, // partie demandée en jouant : { i, at } (at : mesures avant le passage)
    tiltMode: 'energy', // 📱 pencher : 'energy' (Calme / Normal / Énergique) ou 'filter' (son étouffé ou brillant)
    tiltOn: false,
    tiltVal: 0,
    sent: null, // chanson reçue (js/songsend.js) : { title, layers (pistes du Looper ou null), parts, mine (couches allumées) }
    advice: 'soft', // accords conseillés : 'off' | 'soft' (contours) | 'strong' (les autres assombris)
  };
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) || '{}');
    ['style', 'quant', 'start', 'oneFinger', 'energy', 'color', 'mine', 'arpSnd', 'playMode', 'gridLen', 'soloSnd', 'soloOct', 'advice', 'tiltMode'].forEach((k) => p[k] !== undefined && (st[k] = p[k]));
    if (p.key && SS.harmony.valid(p.key) && ['major', 'minor'].includes(p.key.mode)) st.key = p.key;
    ['on', 'db', 'pick', 'part'].forEach((k) => p[k] && Object.assign(st[k], p[k]));
  } catch (e) {
    /* stockage indisponible */
  }
  const savePrefs = () => {
    try {
      const { style, quant, start, oneFinger, energy, color, key, mine, arpSnd, on, db, pick, part, playMode, gridLen, soloSnd, soloOct, advice, tiltMode } = st;
      const own = { quant, start, oneFinger, color, mine, playMode, gridLen, soloSnd, soloOct, advice, tiltMode };
      // chanson reçue : son style, sa tonalité, ses musiciens et ses sons ne remplacent pas les tiens
      const all = st.sent ? { ...JSON.parse(localStorage.getItem(PREFS) || '{}'), ...own } : { ...own, style, energy, key, arpSnd, on, db, pick, part };
      localStorage.setItem(PREFS, JSON.stringify(all));
    } catch (e) {
      /* ignore */
    }
  };

  /* ---------------- Recette et mesures du groupe ---------------- */
  /** Recette de la jam : une scène d'une mesure, les quatre musiciens (les éteints sont coupés, pas retirés). */
  function base() {
    const r = P().fresh();
    r.style = st.style;
    const sty = P().styleOf(r) || {};
    r.tempo = st.tempo || sty.tempo || 100;
    r.tonic = 0;
    r.mode = 'major';
    r.mus.keys2 = r.mus.keys2 || { on: true, pick: 0 };
    Object.keys(r.mus).forEach((k) => (r.mus[k].on = MUS.includes(k)));
    MUS.forEach((mu) => P().setPick(r, mu, st.pick[mu] || 0));
    r.mus.keys2.snd = J().arpSound(st.style, st.arpSnd); // l'Arpège a ses propres sons
    r.scenes = ['verse'];
    P().setBars(r, 'verse', 1);
    return r;
  }
  /** Arpèges que l'Arpège sait jouer (motifs du Clavier en arpèges), du plus calme au plus vif. */
  const arpList = (r) => {
    const arps = SS.keyboardist ? SS.keyboardist.modesOf('arp') : [];
    return P().motifs('keys2', r || base()).filter((m) => arps.includes(m));
  };
  const ARP_BY_E = [0, 1, 2]; // l'arpège pris selon l'énergie, dans la liste
  /** Parties choisies dans Paramètres ; l'Arpège joue toujours un arpège (selon l'énergie s'il n'est pas choisi). */
  const chosen = (e = 1) => {
    const out = {};
    MUS.forEach((mu) => st.part[mu] && (out[mu] = st.part[mu]));
    if (!out.keys2) {
      const l = arpList();
      if (l.length) out.keys2 = l[Math.min(ARP_BY_E[e] ?? 1, l.length - 1)];
    }
    return out;
  };
  /** La mesure du groupe pour un accord : pistes (événements, pas de batterie) dans l'ordre du projet joué. */
  function measure(chord, e, drums = {}) {
    const tok = J().roman(chord) || 'I';
    const k = JSON.stringify([st.sig, tok, chord.bassPc, e, drums.fill || 0, drums.crash || 0, chosen(e)]);
    if (st.cache.has(k)) return st.cache.get(k);
    const r = base();
    const sc = J().ENERGY_SCENE[e] || 'verse'; // la batterie du plan suit le type de scène
    r.scenes = [sc];
    P().setBars(r, sc, 1);
    P().setChords(r, sc, [tok], [1]);
    Object.entries(J().partsFor(r, e, MUS, chosen(e))).forEach(([mu, v]) => P().setPart(r, mu, sc, v));
    // pas de roulement ni de crash à chaque mesure : seulement quand on les demande
    P().setBreak(r, sc, { t: drums.fill ? 'roll' : 'off', crash: !!drums.crash && P().canCrash(r) });
    const pj = P().build(P().clean(r));
    // accord renversé (C/E) : la basse joue la note de basse à la place de la fondamentale
    const slash = (t, n) => (chord.bassPc !== chord.rootPc && muOf(t) === 'bass' && (n % 12) === chord.rootPc ? n + ((((chord.bassPc - chord.rootPc) % 12) + 18) % 12) - 6 : n);
    const g = e === 0 ? J().CALM_VEL : 1; // Calme : tout le groupe joue moins fort
    const soft = (v) => (g === 1 || !v ? v : Math.max(0.05, Math.round(v * g * 100) / 100));
    const out = pj.tracks.map((t) => (t.type === 'drum' ? { steps: t.steps.map((v, i) => (t.sound === 'cr' && !drums.crash && !i ? 0 : typeof v === 'number' ? soft(v) : v)) } : { events: t.events.map((x) => ({ ...x, ...(x.vel != null ? { vel: soft(x.vel) } : {}), notes: x.notes.map((n) => slash(t, n)) })) }));
    if (st.cache.size > 400) st.cache.clear();
    st.cache.set(k, out);
    return out;
  }

  /** Projet joué : la recette construite, plus la piste de ton jeu (dernière). */
  /** Dans la chanson créée : tes couches (ou ton rythme), comme elles ont tourné, scène par scène. */
  function songLayers(pj, plan) {
    if (!st.sent || !st.sent.layers || !st.sent.mine) return;
    const first = pj.tracks.length;
    addLayers(pj);
    const added = pj.tracks.slice(first);
    let from = 0; // 1re mesure de la partie en cours : les couches repartent à chaque changement de partie
    pj.scenes.forEach((sc, i) => {
      const s = plan.scenes[i];
      if (!s) return;
      if (!i || (plan.scenes[i - 1] || {}).base !== s.base) from = s.phrase.from;
      const part = st.sent.every || st.sent.parts.find((x) => x.id === s.base);
      added.forEach((t) => {
        const drum = t.type === 'drum';
        const d = part && part.data[t.looperId];
        const out = drum ? { steps: [], shf: {} } : { events: [] };
        for (let b = 0; b < (sc.bars || 4); b++) {
          const x = d ? SS.songSend.slice(d, part.len, s.phrase.from - from + b, drum, part.spb) : drum ? { steps: new Array(16).fill(0) } : { events: [] };
          if (drum) {
            out.steps.push(...x.steps);
            Object.entries(x.shf || {}).forEach(([k, v]) => (out.shf[b * 16 + Number(k)] = v));
          } else out.events.push(...x.events.map((e) => ({ ...e, step: e.step + b * 16 })));
        }
        if (drum && !Object.keys(out.shf).length) delete out.shf;
        sc.data[t.id] = out;
      });
    });
    const cur = pj.scenes.find((sc) => sc.id === pj.current) || pj.scenes[0];
    added.forEach((t) => {
      delete t.looperId;
      t.mute = false;
      Object.assign(t, JSON.parse(JSON.stringify(cur.data[t.id] || {})));
    });
  }

  function makeProject() {
    const r = base();
    const pj = P().build(P().clean(r));
    pj.title = 'Session jam';
    pj.playMode = 'scene';
    nameArp(pj);
    addLayers(pj); // couches du Looper : avant le Soliste et ton clavier MIDI (les deux dernières pistes)
    const solo = SS.newTrack({ ...SS.Band.choiceOpts(st.soloSnd), name: 'Solo', color: 'var(--c-pink)' }, pj);
    solo.volume = (typeof solo.volume === 'number' ? solo.volume : 0.8) * soloLevel(st.soloSnd);
    pj.tracks.push(solo); // le Soliste (pads en mode Soliste), avant ton clavier MIDI
    const mine = SS.newTrack({ ...SS.Band.choiceOpts(st.mine), name: 'Mon jeu', color: 'var(--c-amber)' }, pj);
    pj.tracks.push(mine);
    st.sig = JSON.stringify([r.style, MUS.map((mu) => r.mus[mu].tok), r.mus.keys2.snd]);
    st.cache.clear();
    J().partsFor(r, 0, MUS); // parties du Calme calculées d'avance (pas pendant la lecture)
    return pj;
  }
  /* ---------------- Chanson reçue du téléphone (Looper, « Plus ») ---------------- */
  /** Les couches du Looper : des pistes à part du groupe (sans musicien), remplies mesure par mesure. */
  function addLayers(pj) {
    ((st.sent && st.sent.layers) || []).forEach((src) => {
      const t = JSON.parse(JSON.stringify(src));
      delete t.band;
      delete t.auto;
      delete t.autoLen;
      delete t.length;
      delete t.shf;
      t.looperId = src.id;
      t.mute = !st.sent.mine;
      if (t.type === 'drum') t.steps = new Array(16).fill(0);
      else t.events = [];
      pj.tracks.push(t);
    });
  }
  /** La mesure n° bar de la boucle de la partie en cours, dans chaque couche. */
  function putLayers(bar, silent) {
    if (!st.sent || !st.sent.layers || !st.proj) return;
    const id = (st.parts[st.partNo] || {}).id;
    const part = st.sent.every || st.sent.parts.find((x) => x.id === id); // un rythme joue dans toutes les parties
    st.proj.tracks.forEach((t) => {
      if (!t.looperId) return;
      const d = part && !silent ? part.data[t.looperId] : null;
      const drum = t.type === 'drum';
      const x = d ? SS.songSend.slice(d, part.len, bar, drum, part.spb) : drum ? { steps: new Array(16).fill(0) } : { events: [] };
      delete t.shf;
      Object.assign(t, x);
    });
  }
  /** Bouton « Mes couches » : les boucles du Looper jouent ou se taisent. */
  function toggleLayers() {
    if (!st.sent || !st.sent.layers) return;
    st.sent.mine = !st.sent.mine;
    if (st.proj) st.proj.tracks.forEach((t) => t.looperId && (t.mute = !st.sent.mine));
    if (st.proj) SS.audio.applyMutes(st.proj);
    render();
  }
  /**
   * Reçoit une chanson (js/songsend.js jamFromRecipe, jamFromLooper) : style, tempo, tonalité, sons, et une grille par
   * partie qui tourne au lancement. Avec des couches du Looper, les musiciens qui les doublent sont éteints au départ.
   */
  function load(o) {
    if (st.playing) halt();
    st.sent = { title: o.title, layers: null, parts: o.parts, every: o.every, label: o.label, mine: true }; // dès maintenant : tes réglages ne sont pas touchés
    if (o.style && P().STYLES.some((s) => s.id === o.style)) setStyle(o.style);
    st.sent.layers = o.layers;
    st.tempo = Math.max(P().TEMPO_MIN, Math.min(P().TEMPO_MAX, Math.round(o.tempo)));
    if (o.key) st.key = { ...o.key };
    Object.entries(o.picks || {}).forEach(([mu, x]) => {
      st.on[mu] = x.on;
      if (x.pick != null) st.pick[mu] = x.pick;
    });
    st.parts = J().PARTS.filter((x, i) => i < 2 || o.parts.some((p) => p.id === x.id)).map((x) => {
      const p = o.parts.find((y) => y.id === x.id);
      return { ...x, grid: p ? p.grid : null };
    });
    st.partNo = Math.max(0, st.parts.findIndex((x) => x.grid));
    const first = st.parts[st.partNo];
    if (first.energy !== undefined) st.energy = st.energy === 'auto' ? st.energy : first.energy;
    st.grid = null;
    st.hist = [];
    st.first = first.grid ? { ...first.grid[0][0].chord } : null;
    rebuild();
    render();
    if (st.first) renderChord(st.first);
  }

  /** La piste du second clavier s'appelle « Arpège » (sinon « Piano 2 »…). */
  const nameArp = (pj) => pj.tracks.forEach((t) => P().playerOfTrack(t) === 'keys2' && (t.name = 'Arpège'));
  const mineTrack = () => st.proj && st.proj.tracks[st.proj.tracks.length - 1];
  const soloTrack = () => st.proj && st.proj.tracks[st.proj.tracks.length - 2];
  const muOf = (t) => P().playerOfTrack(t);
  /**
   * Volume et coupure des musiciens (cartes). Le curseur s'ajoute au volume de mixage de la piste (js/bandmix.js) :
   * le remplacer (gain 1) faisait entrer le groupe 10 à 15 dB trop fort dans le limiteur du mastering, qui saturait.
   */
  function applyMix() {
    if (!st.proj) return;
    st.proj.tracks.forEach((t) => {
      const mu = muOf(t);
      if (!MUS.includes(mu)) return;
      t.mute = !st.on[mu];
      SS.audio.setTrackGain(t, (typeof t.volume === 'number' ? t.volume : 0.8) * P().dbGain(st.db[mu]));
    });
    SS.audio.applyMutes(st.proj);
  }

  /*
   * Le Soliste a son propre moteur (SS.newAudioEngine, js/audio.js) : au doigt, le son doit partir tout de suite, alors
   * que le groupe garde sur téléphone un tampon plus long et 24 kHz pour ne pas grésiller, et retarde toutes ses pistes
   * de 25 ms (calage et compresseurs). Les deux sorties s'additionnent dans l'appareil : en mode Soliste, le groupe
   * baisse un peu (BACK) pour que l'ensemble ne sature pas.
   */
  const BACK = 0.65;
  /**
   * Volume d'un son du Soliste : tous au niveau du Lead synthwave (niveaux mesurés, js/band-levels.js), sans dépasser sa
   * crête de plus de 1 dB. Sans mastering pour les rattraper, un lead GM saturerait et une flûte à bec serait couverte.
   */
  function soloLevel(tok) {
    const L = SS.BAND_LEVELS.inst;
    const ref = L['lead|syn_swlead|mono'];
    const m = L[`lead|${tok}|mono`];
    if (!ref || !m) return 1;
    return Math.min(4, SS.dbToGain(Math.min(ref[0] - m[0], ref[1] + 1 - m[1])));
  }
  const DIRECT_KINDS = ['synth', 'sf', 'multi', 'dirt'];
  let direct = null;
  /** Le moteur qui joue le Soliste : le direct, ou celui du groupe pour un son qu'il ne sait pas jouer. */
  function soloEngine() {
    const inst = SS.findInstrument(soloTrack().family, soloTrack().instrument);
    if (!SS.newAudioEngine || !inst || !DIRECT_KINDS.includes(inst.kind)) return SS.audio;
    if (!direct) direct = SS.newAudioEngine(true);
    return direct;
  }
  /** Mode Soliste : moteur réveillé, sons chargés, piste réglée d'avance. Mode Accords : le groupe à plein niveau. */
  function warmSolo() {
    const on = st.playMode === 'solo' && !!st.proj;
    const eng = on ? soloEngine() : null;
    SS.audio.setOutTrim(eng && eng !== SS.audio ? BACK : 1);
    if (!eng || eng === SS.audio) return;
    const t = soloTrack();
    eng.ensureCtx();
    eng.ensureBus(t);
    // les effets de la piste au tempo de la jam, sans le traitement du Master
    eng.applyAllFx({ ...st.proj, tracks: [t], master: { mix: { comp: { on: false }, lim: { on: false } }, mastering: { on: false }, effects: { on: false } } });
    eng.preparePreview(t, Array.from({ length: 61 }, (_, i) => 36 + i)).catch(() => {});
  }
  const dropTracks = (pj) => pj.tracks.forEach((t) => [SS.audio, direct].forEach((eng) => eng && eng.removeTrack(t.id)));

  /** Notes que le groupe peut jouer, chargées d'avance (sinon un accord lointain arriverait sans son). */
  function preload() {
    if (!st.proj) return;
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    st.proj.tracks.forEach((t) => {
      if (t.type === 'drum') return void SS.audio.prepareTrack(t);
      const mu = muOf(t);
      const notes = t === mineTrack() || t === soloTrack() ? range(36, 96) : mu === 'bass' ? range(28, 60) : range(43, 84);
      SS.audio.preparePreview(t, notes).catch(() => {});
    });
    warmSolo();
  }
  /** Sons ou style changés : nouveau projet ; en jeu, il prend la place de l'ancien dès que ses sons sont prêts. */
  function rebuild() {
    const old = st.proj;
    const pj = makeProject();
    const ready = Promise.all(pj.tracks.map((t) => SS.audio.prepareTrack(t).catch(() => {})));
    const swap = () => {
      st.proj = pj;
      applyMix();
      if (st.chord) put(measure(st.chord, st.e), 0);
      preload();
      if (old) setTimeout(() => dropTracks(old), 3000);
    };
    if (st.playing) ready.then(swap);
    else swap();
  }

  /** Pose une mesure dans les pistes, à partir du pas `from` ; drumsOff / bassOff : break. */
  function put(m, from, opts = {}) {
    st.proj.tracks.forEach((t, i) => {
      const x = m[i];
      if (!x) return;
      const mu = muOf(t);
      if (t.type === 'drum') t.steps = opts.silent ? t.steps.map(() => 0) : [...x.steps];
      else t.events = opts.silent && mu === 'bass' ? [] : J().retrigger(x.events, from);
    });
  }
  /** Mesure de fin : un coup sur le temps 1 (grosse caisse, crash), la basse et les accords tenus toute la mesure. */
  function putEnd() {
    const m = measure(st.chord, 2, { crash: true });
    st.proj.tracks.forEach((t, i) => {
      const x = m[i];
      if (!x) return;
      if (t.type === 'drum') t.steps = x.steps.map((v, s) => (s === 0 ? v : 0));
      else {
        const first = x.events.filter((ev) => ev.step === 0);
        t.events = first.length ? [{ ...first[0], notes: [...new Set(first.flatMap((ev) => ev.notes))], len: SPB }] : [];
      }
    });
  }

  /* ---------------- Moteur : avant chaque pas ---------------- */
  const energyNow = () => (st.energy === 'auto' ? (st.velAvg < 0.45 ? 0 : st.velAvg > 0.8 ? 2 : 1) : +st.energy);
  function pick({ step, abs, wrap }) {
    if (!st.proj) return { stop: true }; // fenêtre fermée ou chanson créée : le moteur peut encore demander un pas
    if (step === 0) {
      st.barAbs = abs;
      if (wrap || st.bar < 0) st.bar++;
      if (st.ending === 2) return { stop: true };
      if (st.rec && !st.take) startTake(abs);
      if (st.ending === 1) {
        st.ending = 2;
        if (st.pending) commitChord(st.pending.chord, abs);
        putEnd();
        putLayers(0, true);
        return null;
      }
      if (st.partNext && --st.partNext.at <= 0) {
        enterPart(st.partNext.i, abs);
        st.partNext = null;
      }
      st.e = energyNow();
      if (st.take) st.take.energy.push({ abs, e: st.e });
      // grille qui tourne seule : sa mesure suivante, sauf si un pad vient d'être touché (joué une fois)
      st.gridBar = null;
      if (st.grid && st.grid.bars.length) {
        st.gridIdx = st.grid.i % st.grid.bars.length;
        st.gridBar = st.grid.bars[st.gridIdx];
        st.grid.i++;
        if (!st.pending) commitChord(st.gridBar[0].chord, abs);
      }
      if (st.pending) commitChord(st.pending.chord, abs);
      J().histPush(st.hist, st.chord);
      putLayers(st.partBar++, false);
      const silent = st.brk;
      st.brk = false;
      const fill = st.fill === 'next';
      if (fill) st.fill = null;
      put(measure(st.chord, st.e, { fill, crash: st.crash && !silent }), 0, { silent });
      st.crash = silent; // après un break, le groupe repart avec une crash
      st.inBreak = silent;
      return null;
    }
    const g = st.gridBar && !st.pending ? st.gridBar.find((x) => x.at === step) : null;
    if (g && !J().same(g.chord, st.chord)) {
      commitChord(g.chord, abs);
      put(measure(st.chord, st.e), step, { silent: st.inBreak });
    }
    if (st.pending && (st.pending.when === 'now' || (st.pending.when === 'beat' && step % BEAT === 0))) {
      commitChord(st.pending.chord, abs);
      if (!st.inBreak) put(measure(st.chord, st.e, { fill: st.fill === 'now' }), step);
      else put(measure(st.chord, st.e), step, { silent: true });
    }
    if (st.fill === 'this') {
      // roulement demandé pendant la mesure : la batterie de cette mesure prend sa fin en roulement
      st.fill = 'now';
      const m = measure(st.chord, st.e, { fill: true });
      st.proj.tracks.forEach((t, i) => t.type === 'drum' && m[i] && (t.steps = [...m[i].steps]));
    }
    return null;
  }
  function commitChord(c, abs) {
    st.pending = null;
    if (!J().same(c, st.chord) && st.take) st.take.changes.push({ abs, chord: c });
    st.chord = c;
    J().histChange(st.hist, abs - st.barAbs, c);
  }

  function onStep(step) {
    if (step < 0 || !dlg || !dlg.open) return;
    st.heard = step;
    const b = Math.floor(step / BEAT);
    dlg.querySelectorAll('#jmBeats i').forEach((el, i) => el.classList.toggle('on', i === b));
    if (step % BEAT === 0) {
      renderPos();
      if (step === 0) {
        renderTake();
        renderGrid();
      }
    }
    flash(step);
  }
  // voyant de chaque carte : le musicien joue à ce pas
  function flash(step) {
    if (!st.proj) return;
    st.proj.tracks.forEach((t) => {
      const mu = muOf(t);
      if (!MUS.includes(mu) || t.mute) return;
      const hit = t.type === 'drum' ? t.steps[step] > 0 : t.events.some((ev) => ev.step === step);
      if (!hit) return;
      const led = dlg.querySelector(`[data-mu="${mu}"] .jm-led`);
      if (!led) return;
      led.classList.add('hit');
      clearTimeout(led._t);
      led._t = setTimeout(() => led.classList.remove('hit'), 90);
    });
  }

  function startBand(first) {
    if (st.playing || st.starting) return;
    if (app && app.stop) app.stop();
    if (SS.audio.isPlaying()) SS.audio.stop();
    if (!st.proj) st.proj = makeProject();
    applyMix();
    st.chord = first;
    st.pending = null;
    st.bar = -1;
    st.ending = 0;
    st.fill = null;
    st.brk = false;
    st.crash = false;
    st.inBreak = false;
    st.hist = [];
    st.gridIdx = -1;
    st.e = energyNow();
    st.partBar = 0;
    // chanson reçue : la grille de la partie tourne dès le départ, si on part de son 1er accord
    const g = st.sent && st.parts[st.partNo].grid;
    st.grid = g && J().same(g[0][0].chord, first) ? { bars: g, i: 0 } : null;
    put(measure(first, st.e), 0);
    putLayers(0, false);
    st.starting = true;
    SS.audio.start(() => st.proj, onStep, {
      preroll: st.start === 'count' ? SPB : 0,
      live: {
        pick,
        onScene: () => {},
        onVisible: () => {},
        onEnd: () => halt(),
      },
    });
    st.playing = true;
    st.starting = false;
    render();
  }
  /** Arrêt (■, Espace, fermeture) : la prise en cours est finie. */
  function halt() {
    if (app && app.stop) app.stop(); // arrête le moteur et remet le bouton Lecture de la barre du haut
    if (SS.audio.isPlaying()) SS.audio.stop(); // jam.html : sa fonction stop ne fait rien, le moteur s'arrête ici
    const was = st.playing;
    st.playing = false;
    st.pending = null;
    st.ending = 0;
    st.grid = null;
    st.gridBar = null;
    st.partNext = null;
    soloAll();
    if (st.take) endTake();
    if (was) render();
  }

  /* ---------------- Jeu : notes tenues → accord ---------------- */
  const held = new Map(); // note -> { at, vel, src, handle }
  const srcNotes = new Map(); // source (« key:KeyA », « midi:60 », « ptr ») -> note
  const pedal = { on: false, keep: new Set() };
  let detectT = null;
  function noteOn(src, midi, vel) {
    if (srcNotes.has(src)) noteOff(src);
    SS.audio.ensureCtx();
    if (!st.proj) st.proj = makeProject();
    if (held.has(midi)) release(midi);
    const handle = SS.audio.liveNoteOn(mineTrack(), midi, vel);
    const pos = st.playing ? SS.audio.stepAt(SS.audio.heardTime()) : null;
    held.set(midi, { at: performance.now(), vel, handle, pos });
    srcNotes.set(src, midi);
    pedal.keep.delete(midi);
    st.velAvg = st.velAvg * 0.75 + vel * 0.25;
    clearTimeout(detectT);
    detectT = setTimeout(detect, 30);
  }
  function noteOff(src) {
    const midi = srcNotes.get(src);
    if (midi == null) return;
    srcNotes.delete(src);
    if (pedal.on) return void pedal.keep.add(midi);
    release(midi);
  }
  function release(midi) {
    const h = held.get(midi);
    if (!h) return;
    held.delete(midi);
    SS.audio.liveNoteOff(mineTrack(), h.handle);
    if (st.take && h.pos != null && h.pos >= st.take.start - 0.5) {
      const end = st.playing ? SS.audio.stepAt(SS.audio.heardTime()) : null;
      st.take.notes.push({ s: h.pos, e: end == null ? h.pos + 1 : Math.max(end, h.pos + 0.25), midi, vel: h.vel });
    }
  }
  function setPedal(on) {
    pedal.on = on;
    if (on) return;
    pedal.keep.forEach((m) => release(m));
    pedal.keep.clear();
  }
  function releaseAll() {
    srcNotes.clear();
    pedal.keep.clear();
    [...held.keys()].forEach(release);
  }

  /** Le dernier accord frappé → le groupe. */
  function detect() {
    const down = new Map([...held].filter(([m]) => !pedal.keep.has(m)));
    const notes = J().strike(down, performance.now());
    if (!notes.length) return;
    // Une note seule jouée sur un accord tenu = mélodie : l'accord ne change pas.
    if (notes.length === 1 && down.size > 1) return;
    const c = J().detect(notes, { oneFinger: st.oneFinger, key: st.key });
    if (c) useChord(c);
  }
  /** Un accord reconnu (clavier ou micro) → le groupe le suit. */
  function useChord(c) {
    const target = st.pending ? st.pending.chord : st.chord;
    if (J().same(c, target)) return;
    st.played.push(c);
    if (st.played.length > 40) st.played.shift();
    if (!st.playing) startBand(c);
    else {
      const heard = SS.audio.stepAt(SS.audio.heardTime());
      st.pending = { chord: c, when: J().when(st.quant, heard, BEAT, SPB) };
    }
    renderChord(c);
  }

  /** Les 16 pads d'accords, dans l'ordre de l'écran (comme le Looper) : { chord, name, num, deg, color }. */
  function pads() {
    return SS.looper.chordPads(st.key, 'pad', { color: st.color }).map((p) => {
      const id = SS.harmony.identify(p.notes);
      return { ...p, chord: id ? { rootPc: id.rootPc, type: id.type, bassPc: id.rootPc } : null };
    });
  }
  /** Pad n° i (0 à 15, de haut en bas) → le groupe suit son accord. */
  let lastPad = null; // { i, t } : dernier pad touché (double toucher)
  /** Double toucher : un accord qui attend la mesure ou le temps part tout de suite (au pas suivant). */
  const DOUBLE_MS = 400;
  function pickPad(i) {
    const c = (pads()[i] || {}).chord;
    if (!c) return false;
    SS.audio.ensureCtx();
    if (!st.proj) st.proj = makeProject();
    const t = performance.now();
    const again = lastPad && lastPad.i === i && t - lastPad.t < DOUBLE_MS;
    const replaced = lastPad && lastPad.replaced;
    lastPad = { i, t };
    if (st.gsel != null) {
      lastPad.replaced = replaceBar(st.gsel, c);
    } else if (again && replaced) {
      // double toucher après un remplacement : si c'est la case en cours de la grille, l'accord part tout de suite
      if (replaced.now && st.playing && !J().same(c, st.chord)) st.pending = { chord: c, when: 'now' };
      lastPad = null;
    } else if (again && st.pending && J().same(c, st.pending.chord)) {
      st.pending.when = 'now';
      lastPad = null;
    } else useChord(c);
    const pad = dlg && dlg.querySelector(`.jm-cpad[data-i="${i}"]`);
    if (pad) {
      pad.classList.add('hit');
      setTimeout(() => pad.classList.remove('hit'), 120);
    }
    return true;
  }
  /**
   * Toucher un pad (doigt ou clavier d'ordinateur). Groupe arrêté : le pad choisit l'accord de départ sans lancer
   * (seuls ▶ et Espace lancent, même deux touchers rapides ne lancent pas) ; en jeu, ou une case de la Grille choisie : pickPad.
   */
  function tapPad(i) {
    if (st.playing || st.starting || st.gsel != null) return pickPad(i);
    const c = (pads()[i] || {}).chord;
    if (!c) return false;
    SS.audio.ensureCtx();
    if (!st.proj) st.proj = makeProject();
    lastPad = null;
    st.first = c;
    renderChord(c);
    const pad = dlg && dlg.querySelector(`.jm-cpad[data-i="${i}"]`);
    if (pad) {
      pad.classList.add('hit');
      setTimeout(() => pad.classList.remove('hit'), 120);
    }
    return true;
  }
  /** ▶ à l'arrêt : le groupe démarre sur l'accord choisi (sinon la grille qui tourne, sinon un message). */
  function startFirst() {
    const c = st.first || st.chord;
    if (!c) return void toast('Touche un accord, puis ▶ : le groupe démarre avec toi.');
    st.first = null;
    st.played.push(c);
    if (st.played.length > 40) st.played.shift();
    startBand(c);
    renderChord(c);
    return true;
  }
  function setKey(k) {
    if (!SS.harmony.valid(k)) return;
    st.key = k;
    savePrefs();
    if (dlg && dlg.open) render();
  }

  /* ---------------- Soliste : les pads jouent les notes de la gamme ---------------- */
  /** Les 16 notes du Soliste, dans l'ordre de l'écran (grave en bas, comme le Looper) : la gamme de la tonalité. */
  const soloNotes = () => SS.looper.gridNotes(st.key, 'keys', { oct: st.soloOct });
  const soloHeld = new Map(); // source (« pad:1 », « key:KeyA ») -> { midi, handle, pos, vel, eng, track }
  function soloOn(src, i, vel = 0.85) {
    const midi = soloNotes()[i];
    if (midi == null) return;
    if (soloHeld.has(src)) soloOff(src);
    if (!st.proj) st.proj = makeProject();
    const track = soloTrack();
    const eng = soloEngine();
    const handle = eng.liveNoteOn(track, midi, vel);
    const pos = st.playing ? SS.audio.stepAt(SS.audio.heardTime()) : null;
    soloHeld.set(src, { midi, handle, pos, vel, eng, track });
    const pad = dlg && dlg.querySelector(`.jm-cpad[data-i="${i}"]`);
    if (pad) pad.classList.add('hit');
  }
  function soloOff(src) {
    const h = soloHeld.get(src);
    if (!h) return;
    soloHeld.delete(src);
    h.eng.liveNoteOff(h.track, h.handle);
    const i = soloNotes().indexOf(h.midi);
    const pad = dlg && dlg.querySelector(`.jm-cpad[data-i="${i}"]`);
    if (pad && ![...soloHeld.values()].some((x) => x.midi === h.midi)) setTimeout(() => pad.classList.remove('hit'), 60);
    if (st.take && h.pos != null && h.pos >= st.take.start - 0.5) {
      const end = st.playing ? SS.audio.stepAt(SS.audio.heardTime()) : null;
      st.take.solo.push({ s: h.pos, e: end == null ? h.pos + 1 : Math.max(end, h.pos + 0.25), midi: h.midi, vel: h.vel });
    }
  }
  const soloAll = () => [...soloHeld.keys()].forEach(soloOff);
  function setPlayMode(m) {
    soloAll();
    st.playMode = m === 'solo' ? 'solo' : 'chords';
    savePrefs();
    warmSolo();
    render();
  }

  /* ---------------- Grille qui tourne seule ---------------- */
  /** ⟳ : les dernières mesures jouées (4 ou 8) tournent en boucle à partir du prochain temps 1. */
  function loopGrid(bars) {
    const g = bars || J().gridOf(st.hist, st.gridLen, st.playing);
    if (!g.length) return toast('Joue d’abord quelques accords : la Grille les garde.', 3000);
    st.grid = { bars: g, i: 0 };
    st.parts[st.partNo].grid = g;
    if (!st.playing) startBand(g[0][0].chord);
    render();
  }
  function stopGrid() {
    st.grid = null;
    st.gridBar = null;
    st.parts[st.partNo].grid = null;
    st.gsel = null;
    render();
  }
  /** Les mesures montrées dans la Grille, et où elles vivent : la grille qui tourne, ou l'historique des mesures jouées. */
  function gridView() {
    if (st.grid) return { arr: st.grid.bars, off: 0, bars: st.grid.bars };
    const bars = J().gridOf(st.hist, st.gridLen, st.playing);
    const held = st.playing && J().gridOf(st.hist, J().HIST_MAX, true).length < st.hist.length;
    return { arr: st.hist, off: st.hist.length - (held ? 1 : 0) - bars.length, bars };
  }
  /** Toucher une case de la Grille : elle attend un pad (orange) ; la retoucher annule. */
  function selectBar(i) {
    const v = gridView();
    st.gsel = st.gsel === i || !(i >= 0 && i < v.bars.length) ? null : i;
    renderGrid();
    renderPads();
  }
  /**
   * La case i de la Grille prend l'accord c, pour de bon (la grille qui tourne le joue au prochain passage ;
   * à l'arrêt, ⟳ Faire tourner le reprend). → { now } (la case est celle qui joue) ou null.
   */
  function replaceBar(i, c) {
    const v = gridView();
    st.gsel = null;
    const k = v.off + i;
    if (!v.arr[k]) return renderGrid(), renderPads(), null;
    const bar = [{ at: 0, chord: { ...c } }];
    st.gUndo.push({ arr: v.arr, bar, old: v.arr[k] });
    if (st.gUndo.length > 20) st.gUndo.shift();
    v.arr[k] = bar;
    const now = !!st.grid && st.gridIdx === i;
    if (now) st.gridBar = bar;
    st.gNew = bar;
    setTimeout(() => {
      if (st.gNew === bar) st.gNew = null;
      renderGrid();
    }, 900);
    renderGrid();
    renderPads();
    return { now };
  }
  /** ↶ : la dernière case remplacée reprend son accord. */
  function undoBar() {
    while (st.gUndo.length) {
      const u = st.gUndo.pop();
      const k = u.arr.indexOf(u.bar);
      if (k < 0) continue; // mesure sortie de la Grille entre-temps
      u.arr[k] = u.old;
      if (st.gridBar === u.bar) st.gridBar = u.old;
      break;
    }
    renderGrid();
  }

  /* ---------------- Parties : Couplet, Refrain, ＋ Pont, Intro ---------------- */
  const tiltEnergy = () => st.tiltOn && st.tiltMode === 'energy';
  /** On passe dans la partie i (au temps 1) : sa grille tourne si elle en a une, son énergie revient ; la prise le note. */
  function enterPart(i, abs) {
    const old = st.parts[st.partNo];
    // la partie quittée garde ses dernières mesures jouées comme grille (elle tournera au retour)
    if (!st.grid && st.hist.length >= 2) old.grid = J().gridOf(st.hist, st.gridLen);
    st.partNo = i;
    st.partBar = 0;
    const p = st.parts[i];
    st.hist = [];
    st.gsel = null;
    st.grid = p.grid && st.playing ? { bars: p.grid, i: 0 } : null;
    st.gridBar = null;
    if (st.energy !== 'auto' && !tiltEnergy()) st.energy = p.energy;
    if (st.take && abs != null) st.take.sections.push({ abs, id: p.id });
  }
  /** Toucher une partie : à l'arrêt, elle est choisie ; en jouant, le groupe y passe à la fin de la mesure, avec un roulement. */
  function pickPart(i) {
    if (!st.parts[i]) return false;
    if (!st.playing) {
      enterPart(i, null);
      st.partNext = null;
    } else if (i === st.partNo && !st.partNext) return true;
    else if (st.partNext && st.partNext.i === i) {
      st.partNext = null; // 2e toucher : on reste
      st.fill = null;
    } else {
      const late = st.heard >= 10;
      st.partNext = { i, at: late ? 2 : 1 };
      st.fill = late ? 'next' : 'this';
    }
    render();
    return true;
  }
  function addPart() {
    const next = J().PARTS.find((x) => !st.parts.some((p) => p.id === x.id));
    if (!next) return false;
    st.parts.push({ ...next, grid: null });
    pickPart(st.parts.length - 1);
    return true;
  }
  function renderParts() {
    const EN = { 0: 'Calme', 1: 'Normal', 2: 'Énergique', auto: 'Ta force' };
    $('#jmParts').innerHTML =
      st.parts
        .map((p, i) => {
          const cur = i === st.partNo;
          const next = st.partNext && st.partNext.i === i;
          const sub = next ? 'ensuite' : p.grid ? `${EN[p.energy] || ''} · ${p.grid.length} mes.` : cur && st.hist.length ? EN[p.energy] : 'vide';
          return `<button type="button" class="jm-part${cur ? ' cur' : ''}${next ? ' next' : ''}" data-p="${i}"><b>${esc(p.name)}</b><small>${esc(sub)}</small></button>`;
        })
        .join('') + (st.parts.length < J().PARTS.length ? '<button type="button" class="jm-part add" data-p="+" aria-label="Ajouter une partie">＋</button>' : '');
  }

  /* ---------------- 📱 Pencher le téléphone : énergie ou filtre (js/phonetilt.js, js/perffx.js) ---------------- */
  const tiltOk = () => !!(SS.phoneTilt && SS.phoneTilt.supported());
  let tiltRaf = 0;
  function onTilt({ fb }) {
    st.tiltVal = fb;
    if (st.tiltMode === 'energy') {
      // vers soi = Calme, à plat = Normal, vers l'avant = Énergique ; le groupe change au temps 1 suivant
      const v = fb < -0.35 ? '0' : fb > 0.35 ? '2' : '1';
      if (v !== st.energy) {
        st.energy = v;
        st.parts[st.partNo].energy = v;
      }
    } else if (SS.perfFx) {
      if (!SS.perfFx.attached()) SS.perfFx.attach(null);
      SS.perfFx.xy(fb < 0 ? fb : fb * 0.5, 0); // vers soi : étouffé ; vers l'avant : plus fin, brillant
    }
    if (!tiltRaf)
      tiltRaf = requestAnimationFrame(() => {
        tiltRaf = 0;
        render();
      });
  }
  async function toggleTilt() {
    if (st.tiltOn) return tiltOff();
    if (!tiltOk()) return toast('Ce navigateur ne donne pas l’inclinaison du téléphone.', 3000);
    const ok = await SS.phoneTilt.start(onTilt);
    if (!ok) return toast('Inclinaison refusée : autorise les capteurs de mouvement pour ce site.', 4000);
    st.tiltOn = true;
    render();
  }
  function tiltOff() {
    if (SS.phoneTilt) SS.phoneTilt.stop();
    st.tiltOn = false;
    st.tiltVal = 0;
    if (SS.perfFx && SS.perfFx.attached()) SS.perfFx.detach();
    if (dlg && dlg.open) render();
  }

  /* ---------------- Micro : on gratte ou on plaque un accord devant l'ordinateur (js/micin.js, js/micpitch.js) ---------------- */
  const mic = { off: true, fol: null };
  async function micStart() {
    if (!SS.micIn || !SS.micIn.supported()) return;
    try {
      mic.fol = SS.micPitch.chordFollower({ gate: 0.012, hold: 3 });
      mic.off = await SS.micIn.listen(micFrame);
    } catch (e) {
      mic.off = true;
      toast('Micro refusé ou introuvable : autorise le micro pour ce site.', 5000);
    }
    render();
  }
  function micStop() {
    if (typeof mic.off === 'function') mic.off();
    mic.off = true;
    if (dlg && dlg.open) render();
  }
  function micFrame(f) {
    const r = mic.fol.push(f.mag, f.sr, f.n, SS.micPitch.rms(f.time));
    if (r.changed) useChord({ rootPc: mic.fol.shown.rootPc, type: mic.fol.shown.type, bassPc: mic.fol.shown.bassPc });
  }

  /* ---------------- Prise ---------------- */
  function startTake(abs) {
    st.take = { start: abs, end: abs, spb: SPB, beat: BEAT, key: { ...st.key }, changes: st.chord ? [{ abs, chord: st.chord }] : [], energy: [], notes: [], solo: [], sections: [{ abs, id: st.parts[st.partNo].id }] };
    renderTake();
  }
  function endTake() {
    const t = st.take;
    st.take = null;
    st.rec = false;
    [...held.keys()].forEach((m) => {
      const h = held.get(m);
      if (h.pos != null && h.pos >= t.start) t.notes.push({ s: h.pos, e: h.pos + 4, midi: m, vel: h.vel });
    });
    soloHeld.forEach((h) => h.pos != null && h.pos >= t.start && t.solo.push({ s: h.pos, e: h.pos + 4, midi: h.midi, vel: h.vel }));
    const now = SS.audio.stepAt(SS.audio.heardTime());
    t.end = st.ending === 2 ? st.barAbs + SPB : now != null ? now : st.barAbs + SPB;
    const pl = J().plan(t);
    st.result = pl.scenes.length ? { take: t, plan: pl, sum: J().summary(pl) } : null;
    render();
  }
  function toggleRec() {
    if (st.take) return void endTake(); // le groupe continue
    st.rec = !st.rec;
    st.result = st.rec ? null : st.result;
    render();
  }
  /** La prise devient une chanson (Grille) : scènes, accords, parties, et ta partie sur la piste « Mon jeu ». */
  function createSong() {
    const res = st.result;
    if (!res) return;
    const chosenSong = chosen(1);
    const r = base();
    MUS.forEach((mu) => {
      r.mus[mu].on = !!st.on[mu];
      if (st.db[mu]) P().setMixer(r, mu, { db: st.db[mu] });
    });
    const mus = MUS.filter((mu) => st.on[mu]);
    const { recipe, plan } = J().recipe(r, res.take, { mus, chosen: chosenSong });
    const pj = P().build(P().clean(recipe));
    if (!pj) return;
    nameArp(pj);
    const played = res.take.notes.length > 0; // notes jouées au clavier MIDI (les pads ne font que les accords)
    if (played) {
      const mine = SS.newTrack({ ...SS.Band.choiceOpts(st.mine), name: 'Mon jeu', color: 'var(--c-amber)' }, pj);
      pj.tracks.push(mine);
      pj.scenes.forEach((sc, i) => {
        const s = plan.scenes[i];
        const from = res.take.start + (s ? s.phrase.from : 0) * SPB;
        sc.data[mine.id] = { events: J().userEvents(res.take, from, (sc.bars || 4) * SPB) };
      });
      const cur = pj.scenes.find((sc) => sc.id === pj.current) || pj.scenes[0];
      mine.events = (cur && cur.data[mine.id].events) || [];
    }
    songLayers(pj, plan);
    // le Soliste : sa piste « Solo », scène par scène
    const soloed = (res.take.solo || []).length > 0;
    if (soloed) {
    const solo = SS.newTrack({ ...SS.Band.choiceOpts(st.soloSnd), name: 'Solo', color: 'var(--c-pink)' }, pj);
      pj.tracks.push(solo);
      const take = { ...res.take, notes: res.take.solo };
      pj.scenes.forEach((sc, i) => {
        const s = plan.scenes[i];
        const from = res.take.start + (s ? s.phrase.from : 0) * SPB;
        sc.data[solo.id] = { events: J().userEvents(take, from, (sc.bars || 4) * SPB) };
      });
      const cur = pj.scenes.find((sc) => sc.id === pj.current) || pj.scenes[0];
      solo.events = (cur && cur.data[solo.id].events) || [];
    }
    if (played || soloed) delete pj.phone; // la recette ne connaît pas ces pistes : le téléphone les garde telles quelles (js/phonepc.js)
    const d = new Date();
    pj.title = `Jam du ${d.getDate()} ${d.toLocaleDateString('fr-FR', { month: 'short' })}`;
    st.result = null;
    dlg.close();
    app.loadSong(pj);
    toast(`« ${pj.title} » : ${pj.scenes.length} scène${pj.scenes.length > 1 ? 's' : ''} dans la Grille${played ? ', avec ta partie sur la piste « Mon jeu »' : ''}${soloed ? ', ton solo sur la piste « Solo »' : ''}.`, 5000);
  }

  /* ---------------- Fenêtre ---------------- */
  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'jm-dialog';
    dlg.setAttribute('aria-label', 'Session jam');
    const seg = (id, list, cur) => `<div class="jm-seg" id="${id}">${list.map(([v, l]) => `<button type="button" data-v="${v}"${v === cur ? ' class="on"' : ''}>${esc(l)}</button>`).join('')}</div>`;
    const vcol = (id, list, cls) => `<div class="jm-vcol" id="${id}">${list.map(([v, l, i]) => `<button type="button" class="btn ${cls}" ${v ? `data-v="${v}"` : `id="${i}"`}>${esc(l)}</button>`).join('')}</div>`;
    dlg.innerHTML = `<div class="jm-top">
        <h2>Session jam</h2><span id="jmHelpTop"></span>
        <span class="spacer"></span>
        <button type="button" class="btn" id="jmGear" aria-expanded="false">⚙ Paramètres</button>
        <button type="button" class="btn btn-icon" id="jmClose" aria-label="Fermer la session jam">✕</button>
      </div>
      <div class="jm-main">
        <div class="jm-stage">
          ${vcol('jmEnergy', [...ENERGY, [0, '📱', 'jmTilt']], 'jm-en')}
          <div class="jm-chord">
            <span class="jm-pend" id="jmPend"></span>
            <div class="jm-name wait" id="jmName">Touche un accord</div>
            <div class="jm-notes" id="jmNotes"></div>
            <div class="jm-beats" id="jmBeats"><i class="one"></i><i></i><i></i><i></i></div>
            <div class="jm-pos" id="jmPos">—</div>
            <div class="jm-info-key" id="jmKeyInfo"></div>
            <div class="jm-cardacts">
              <button type="button" class="jm-play" id="jmPlay" aria-label="Arrêter le groupe">▶</button>
              <button type="button" class="btn jm-rec" id="jmRec" aria-label="Enregistrer">●<span class="jm-rectxt"> Enregistrer</span></button>
            </div>
          </div>
          ${vcol('jmActs', [[0, 'Roulement', 'jmFill'], [0, 'Break', 'jmBreak'], [0, 'Finir', 'jmEnd']], 'jm-big')}
        </div>
        <div class="jm-modes">${seg('jmPlayMode', [['chords', 'Accords'], ['solo', 'Soliste']], st.playMode)}</div>
        <div class="jm-solobar" id="jmSoloBar"><select id="jmSoloSnd" aria-label="Son du Soliste"></select><span class="jm-oct"><button type="button" class="btn" id="jmOctDn" aria-label="Octave plus grave">−</button><b id="jmOct"></b><button type="button" class="btn" id="jmOctUp" aria-label="Octave plus aiguë">＋</button></span><span id="jmHelpSolo"></span></div>
        <div class="jm-pads" id="jmPads"></div>
        <button type="button" class="jm-layers" id="jmLayers" hidden><span>⟲ Mes couches</span><i></i></button>
        <div class="jm-row jm-band" id="jmBand"></div>
        <div class="jm-grid" id="jmGrid">
          <div class="jm-parts" id="jmParts"></div>
          <div class="jm-ghd"><span class="jm-lab">Grille</span><span id="jmHelpGrid"></span><span class="spacer"></span>${seg('jmGridLen', J().GRID_LENS.map((n) => [String(n), String(n)]), String(st.gridLen))}<button type="button" class="btn" id="jmGrids" aria-haspopup="true">Grilles ▾</button><button type="button" class="btn jm-gloop" id="jmLoop">⟳ Faire tourner</button></div>
          <div class="jm-grow"><div class="jm-gbars" id="jmGBars"></div><button type="button" class="btn jm-gundo" id="jmGUndo" aria-label="Annuler le dernier accord remplacé" hidden>↶</button></div>
        </div>
      </div>
      <div class="jm-gsheet" id="jmGSheet" hidden></div>
      <div class="jm-gsheet jm-ssheet" id="jmSSheet" hidden></div>
      <div class="jm-take">
        <div class="jm-row"><span class="jm-lab">Prise</span><span class="jm-info" id="jmTakeInfo"></span></div>
        <div class="jm-strip" id="jmStrip"></div>
        <div class="jm-result" id="jmResult"></div>
      </div>
      <div class="jm-sheet" id="jmSheet" hidden>
        <div class="jm-sheet-hd"><b>Paramètres</b><button type="button" class="btn btn-icon" id="jmSheetX" aria-label="Fermer les paramètres">✕</button></div>
        <div class="jm-sec">Morceau</div>
        <div class="jm-ctl">
          <div class="jm-row"><span class="jm-lab">Style</span><button type="button" class="jm-stylebtn" id="jmStyle" aria-label="Style"></button></div>
          <div class="jm-row"><span class="jm-lab">Tempo</span><span class="jm-tempo"><button type="button" class="btn" id="jmTm" aria-label="Moins vite">−</button><b id="jmBpm"></b><button type="button" class="btn" id="jmTp" aria-label="Plus vite">＋</button></span></div>
          <div class="jm-row"><span class="jm-lab">Tonalité</span><select class="jm-keysel" id="jmTonic" aria-label="Note de la tonalité"></select>${seg('jmMode', [['major', 'Majeur'], ['minor', 'Mineur']], st.key.mode)}</div>
          <div class="jm-row"><span class="jm-lab">Couleur</span>${seg('jmColor', Object.entries(COLORS_LABEL), st.color)}<span id="jmHelpColor"></span></div>
          <div class="jm-row" id="jmTiltRow"><span class="jm-lab">Pencher</span>${seg('jmTiltMode', [['energy', 'Énergie'], ['filter', 'Filtre']], st.tiltMode)}<span id="jmHelpTilt"></span></div>
          <div class="jm-row"><span class="jm-lab">Conseils</span>${seg('jmAdvice', [['off', 'Non'], ['soft', 'Discrets'], ['strong', 'Forts']], st.advice)}<span id="jmHelpAdvice"></span></div>
        </div>
        <div class="jm-sec">Jouer aussi avec</div>
        <div class="jm-ctl">
          <div class="jm-row"><span class="jm-lab">Micro</span><button type="button" class="btn jm-midi" id="jmMic" aria-pressed="false"><i class="jm-mled"></i><span>🎤 Micro</span></button></div>
          <div class="jm-row"><span class="jm-lab">Clavier MIDI</span><button type="button" class="btn jm-midi" id="jmMidi"><i class="jm-mled"></i><span id="jmMidiName">Clavier MIDI</span></button></div>
          <div class="jm-row"><span class="jm-lab">Mon son</span><select id="jmMine" aria-label="Son de ton clavier MIDI"></select></div>
          <div class="jm-row"><span class="jm-lab">Un doigt</span><button type="button" class="jm-tg" id="jmOne" aria-label="Un doigt"></button><span id="jmHelpOne"></span></div>
          <div class="jm-row"><span class="jm-lab">Suit ta force</span><button type="button" class="jm-tg" id="jmAuto" aria-label="L'énergie suit ta force"></button><span id="jmHelpAuto"></span></div>
        </div>
        <div class="jm-sec">Groupe</div>
        <div class="jm-ctl">
          <div class="jm-row"><span class="jm-lab">Changement</span>${seg('jmQuant', QUANT, st.quant)}<span id="jmHelpQ"></span></div>
          <div class="jm-row"><span class="jm-lab">Départ</span>${seg('jmStart', [['first', '1er accord'], ['count', 'Décompte']], st.start)}</div>
        </div>
        <div class="jm-cards" id="jmCards"></div>
      </div>`;
    document.body.append(dlg);
    $('#jmHelpTop').append(SS.helpTip('Touche un accord (ou les touches 1 2 3 4 / A Z E R / Q S D F / W X C V) : le groupe te suit en direct. À l’arrêt, un toucher choisit l’accord de départ ; ▶ (ou Espace) lance le groupe. En bas, les accords de la tonalité ; en haut, les mêmes avec une couleur (7e…). À gauche, l’énergie du groupe ; à droite, Roulement, Break et Finir. Style, tempo, tonalité, micro et clavier MIDI sont dans ⚙ Paramètres. Espace lance ou arrête le groupe ; ● Enregistrer garde la jam pour en faire une chanson.', 'Session jam'));
    $('#jmHelpQ').append(SS.helpTip('Quand le groupe passe au nouvel accord. « Au temps » rattrape un accord joué un peu tôt ou un peu tard. Un accord frappé juste après le temps part tout de suite. Toucher deux fois vite un pad le fait partir tout de suite.', 'Changement'));
    $('#jmHelpOne').append(SS.helpTip('Au clavier MIDI, une seule note jouée = l’accord de la tonalité sur cette note (La en Do majeur → Am). Une mélodie jouée pendant qu’un accord est tenu ne change pas l’accord.', 'Un doigt'));
    $('#jmHelpAuto').append(SS.helpTip('Au clavier MIDI : plus tu joues fort, plus le groupe joue fort. Toucher Calme, Normal ou Énergique reprend la main.', 'Suit ta force'));
    $('#jmHelpAdvice').append(SS.helpTip('Accords conseillés : après l’accord joué, les pads qui vont bien ensuite s’entourent de vert (vert pâle : possibles aussi). Une étoile orange : l’accord qui termine une grille connue que tu as commencée. Forts : les autres pads sont assombris.', 'Accords conseillés'));
    $('#jmHelpColor').append(SS.helpTip('Les deux rangées du haut : les accords de la tonalité avec cette couleur (7e : Cmaj7, Dm7, G7…). Quand la couleur ne va pas sur un accord, il reste à trois sons.', 'Couleur'));
    // style
    $('#jmStyle').addEventListener('click', () => {
      const sh = $('#jmSSheet');
      sh.hidden = !sh.hidden;
      renderSSheet();
    });
    $('#jmSSheet').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-s], [data-prev], [data-a]') : null;
      if (!b) return;
      if (b.dataset.a === 'x') return void ($('#jmSSheet').hidden = true);
      if (b.dataset.prev) return void preview(b.dataset.prev);
      $('#jmSSheet').hidden = true;
      if (b.dataset.s !== st.style) setStyle(b.dataset.s);
    });
    const tempo = (d) => {
      st.tempo = Math.max(P().TEMPO_MIN, Math.min(P().TEMPO_MAX, curTempo() + d));
      setTempo();
    };
    $('#jmTm').addEventListener('click', () => tempo(-2));
    $('#jmTp').addEventListener('click', () => tempo(2));
    $('#jmPlay').addEventListener('click', () => (st.playing ? halt() : startFirst()));
    $('#jmRec').addEventListener('click', toggleRec);
    const segOn = (id, fn) =>
      $(id).addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        $(id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        fn(b.dataset.v);
        savePrefs();
      });
    segOn('#jmQuant', (v) => (st.quant = v));
    segOn('#jmStart', (v) => (st.start = v));
    $('#jmEnergy').addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      st.energy = b.dataset.v;
      st.parts[st.partNo].energy = st.energy;
      savePrefs();
      render();
    });
    $('#jmAuto').addEventListener('click', () => {
      st.energy = st.energy === 'auto' ? '1' : 'auto';
      savePrefs();
      render();
    });
    segOn('#jmTiltMode', (v) => {
      const was = st.tiltOn;
      if (was) tiltOff();
      st.tiltMode = v;
      if (was) toggleTilt();
    });
    $('#jmTilt').addEventListener('click', toggleTilt);
    $('#jmParts').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-p]') : null;
      if (!b) return;
      const v = /** @type {HTMLElement} */ (b).dataset.p;
      if (v === '+') addPart();
      else pickPart(+v);
    });
    $('#jmHelpTilt').append(SS.helpTip('📱 (sous Énergique) : pencher le téléphone. Énergie : vers soi = Calme, à plat = Normal, vers l’avant = Énergique (le groupe change au temps 1 suivant). Filtre : vers soi = son étouffé, vers l’avant = son plus fin, sur tout le groupe. Le zéro est la position du téléphone quand on allume 📱.', 'Pencher'));
    segOn('#jmAdvice', (v) => {
      st.advice = v;
      render();
    });
    segOn('#jmColor', (v) => {
      st.color = v;
      render();
    });
    segOn('#jmMode', (v) => {
      // même note, autre mode (Do majeur → Do mineur) ; écrite comme le veut le mode (D♭ majeur, C♯ mineur)
      const pc = SS.LETTER_PC[st.key.tonic[0]] + (st.key.tonic.includes('♯') ? 1 : st.key.tonic.includes('♭') ? -1 : 0);
      setKey({ tonic: SS.TONIC_NAMES[v][(pc + 12) % 12], mode: v });
    });
    $('#jmTonic').addEventListener('change', (e) => setKey({ tonic: e.target.value, mode: st.key.mode }));
    $('#jmPads').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b || e.button !== 0) return;
      e.preventDefault();
      if (st.playMode === 'solo') {
        $('#jmPads').setPointerCapture(e.pointerId);
        return soloOn('pad:' + e.pointerId, +b.dataset.i, 0.85);
      }
      tapPad(+b.dataset.i);
    });
    const padUp = (e) => soloOff('pad:' + e.pointerId);
    $('#jmPads').addEventListener('pointerup', padUp);
    $('#jmPads').addEventListener('pointercancel', padUp);
    // au doigt, le navigateur n'autorise le son qu'au relâchement : le moteur du Soliste démarre dès le premier toucher
    dlg.addEventListener('pointerup', () => st.playMode === 'solo' && st.proj && soloEngine().ensureCtx());
    $('#jmPads').addEventListener('touchstart', (e) => e.target.closest('[data-i]') && e.cancelable && e.preventDefault(), { passive: false });
    segOn('#jmPlayMode', (v) => setPlayMode(v));
    $('#jmSoloSnd').innerHTML = ((SS.phoneSounds && SS.phoneSounds.FAMS.solo) || [])
      .map((fm) => `<optgroup label="${esc(fm[1])}">${fm[2].map((tok) => `<option value="${esc(tok)}">${esc(soundLabel(tok, 'solo'))}</option>`).join('')}</optgroup>`)
      .join('');
    $('#jmSoloSnd').addEventListener('change', (e) => {
      st.soloSnd = e.target.value;
      savePrefs();
      soloAll();
      rebuild();
    });
    const oct = (d) => {
      st.soloOct = Math.max(-1, Math.min(2, st.soloOct + d));
      savePrefs();
      soloAll();
      render();
    };
    $('#jmOctDn').addEventListener('click', () => oct(-1));
    $('#jmOctUp').addEventListener('click', () => oct(1));
    segOn('#jmGridLen', (v) => {
      st.gridLen = +v;
      renderGrid();
    });
    $('#jmLoop').addEventListener('click', () => (st.grid ? stopGrid() : loopGrid()));
    $('#jmGUndo').addEventListener('click', undoBar);
    $('#jmGBars').addEventListener('click', (e) => {
      const b = e.target.closest('.jm-gbar[data-g]');
      if (b) selectBar(+b.dataset.g);
    });
    $('#jmGrids').addEventListener('click', () => {
      const sh = $('#jmGSheet');
      sh.hidden = !sh.hidden;
      renderGSheet();
    });
    $('#jmGSheet').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.per) {
        st.gridPer = +b.dataset.per;
        return renderGSheet();
      }
      if (b.dataset.a === 'x') return void ($('#jmGSheet').hidden = true);
      if (b.dataset.g != null) {
        const pr = SS.harmony.progressions(st.key)[+b.dataset.g];
        if (!pr) return;
        $('#jmGSheet').hidden = true;
        loopGrid(J().gridOfChords(pr.chords, st.gridPer));
      }
    });
    $('#jmHelpSolo').append(SS.helpTip('Soliste : les pads jouent les notes de la gamme de la tonalité, les graves en bas. Les notes de l’accord en cours sont entourées : les viser sur les temps forts sonne posé. Le son se choisit à gauche, l’octave à droite. Avec ●, ton solo devient la piste « Solo » de la chanson. Tab : Accords ↔ Soliste.', 'Soliste'));
    $('#jmHelpGrid').append(SS.helpTip('La Grille garde tes dernières mesures (4 ou 8). ⟳ Faire tourner les joue en boucle à partir du prochain temps 1 : tes mains sont libres pour le Soliste, Roulement, Break ou l’énergie. Un pad touché pendant que la grille tourne joue son accord une fois, puis la grille reprend. Pour changer un accord de la Grille pour de bon : touche sa case (orange), puis un pad ; ↶ annule. « Grilles ▾ » : des grilles toutes faites dans la tonalité. Touche G : ⟳ / ■.', 'Grille'));
    const sheet = (open) => {
      $('#jmSheet').hidden = !open;
      $('#jmGear').setAttribute('aria-expanded', String(open));
      $('#jmGear').classList.toggle('on', open);
    };
    $('#jmGear').addEventListener('click', () => sheet($('#jmSheet').hidden));
    $('#jmSheetX').addEventListener('click', () => sheet(false));
    $('#jmOne').addEventListener('click', () => {
      st.oneFinger = !st.oneFinger;
      savePrefs();
      render();
    });
    $('#jmMine').innerHTML = MY_SOUNDS.map((tok) => `<option value="${tok}">${esc(soundLabel(tok, 'keys'))}</option>`).join('');
    $('#jmMine').addEventListener('change', (e) => {
      st.mine = e.target.value;
      savePrefs();
      releaseAll();
      rebuild();
    });
    $('#jmFill').addEventListener('click', () => {
      if (!st.playing) return;
      st.fill = st.heard < 10 ? 'this' : 'next';
      render();
    });
    $('#jmBreak').addEventListener('click', () => {
      if (!st.playing) return;
      st.brk = true;
      render();
    });
    $('#jmEnd').addEventListener('click', () => {
      if (!st.playing) return;
      st.ending = 1;
      render();
    });
    $('#jmClose').addEventListener('click', () => dlg.close());
    $('#jmMidi').addEventListener('click', () => {
      if (!SS.midiIn || !SS.midiIn.supported()) return toast('Ce navigateur ne reçoit pas le MIDI : essaie Chrome ou Edge.');
      SS.midiIn.start(onMidi).then((ok) => {
        if (!ok) toast('Le navigateur a refusé le MIDI.');
        else if (!SS.midiIn.inputs().length) toast('Aucun clavier MIDI branché.');
        render();
      });
    });
    if (SS.midiIn) SS.midiIn.onChange(() => dlg.open && render());
    $('#jmMic').addEventListener('click', () => (typeof mic.off === 'function' ? micStop() : micStart()));
    dlg.addEventListener('close', micStop);
    $('#jmLayers').addEventListener('click', toggleLayers);
    $('#jmBand').addEventListener('click', (e) => {
      const tg = e.target.closest('[data-on]');
      if (!tg) return;
      const mu = tg.dataset.on;
      st.on[mu] = !st.on[mu];
      savePrefs();
      applyMix();
      render();
    });
    $('#jmCards').addEventListener('change', (e) => {
      const s = e.target.closest('select');
      if (!s) return;
      const mu = s.closest('[data-mu]').dataset.mu;
      let newSound = s.dataset.k === 'snd';
      if (s.dataset.k === 'snd' && mu === 'keys2') st.arpSnd = s.value;
      else if (s.dataset.k === 'snd') st.pick[mu] = +s.value;
      else {
        st.part[mu] = s.value;
        const i = PART_SOUND[s.value] ? P().sounds(mu, base()).findIndex((o) => o.tok === PART_SOUND[s.value]) : -1;
        if (i >= 0 && i !== st.pick[mu]) {
          st.pick[mu] = i;
          newSound = true;
        }
      }
      savePrefs();
      if (newSound) {
        rebuild();
        render();
      }
      else if (st.playing && st.chord) put(measure(st.chord, st.e), 0);
    });
    $('#jmCards').addEventListener('input', (e) => {
      const r = e.target.closest('input[type=range]');
      if (!r) return;
      st.db[r.closest('[data-mu]').dataset.mu] = +r.value;
      applyMix();
    });
    $('#jmCards').addEventListener('change', (e) => e.target.matches('input[type=range]') && savePrefs());
    $('#jmResult').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.a === 'keep') createSong();
      if (b.dataset.a === 'drop') {
        st.result = null;
        render();
      }
    });
    dlg.addEventListener('keydown', onKey);
    dlg.addEventListener('keyup', onKeyUp);
    dlg.addEventListener('close', onClose);
  }
  const curTempo = () => st.tempo || (P().styleOf({ style: st.style }) || {}).tempo || 100;
  function setTempo() {
    $('#jmBpm').textContent = curTempo();
    if (st.proj) {
      st.proj.tempo = curTempo();
      st.proj.scenes.forEach((sc) => sc.tempo && (sc.tempo = curTempo()));
    }
    if (st.proj && st.playing) SS.audio.applyAllFx(st.proj); // les échos suivent le tempo
    warmSolo();
  }
  function soundLabel(tok, kind) {
    return SS.phoneSounds ? SS.phoneSounds.info(tok, kind).label : tok;
  }
  function onKey(e) {
    e.stopPropagation(); // pas de raccourcis de la Grille derrière la fenêtre
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
    if (e.key === 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) st.playing ? halt() : startFirst();
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      return void setPlayMode(st.playMode === 'solo' ? 'chords' : 'solo');
    }
    if (e.code === 'KeyG' && e.target.tagName !== 'SELECT') {
      e.preventDefault();
      if (!e.repeat) st.grid ? stopGrid() : loopGrid();
      return;
    }
    // 1 2 3 4 / A Z E R / Q S D F / W X C V (touches du Looper) : les 16 pads d'accords, ou les notes du Soliste
    const i = SS.looper.PAD_KEYS.indexOf(e.code);
    if (i < 0 || e.target.tagName === 'SELECT') return;
    e.preventDefault();
    if (e.repeat) return;
    if (st.playMode === 'solo') soloOn('key:' + e.code, i, 0.85);
    else tapPad(i);
  }
  function onKeyUp(e) {
    e.stopPropagation();
    if (SS.looper.PAD_KEYS.includes(e.code)) soloOff('key:' + e.code);
    if (e.code === 'Space' && e.target.tagName === 'BUTTON') e.preventDefault();
  }
  function onMidi(m) {
    if (m.type === 'on') noteOn('midi:' + m.note, m.note, Math.max(0.05, m.vel / 127));
    else if (m.type === 'off') noteOff('midi:' + m.note);
    else if (m.type === 'cc' && m.cc === 64) setPedal(m.val >= 64);
    const led = dlg && dlg.querySelector('.jm-mled');
    if (led && m.type === 'on') {
      led.classList.add('hit');
      setTimeout(() => led.classList.remove('hit'), 80);
    }
  }

  /* ---------------- Affichage ---------------- */
  function renderChord(c) {
    if (!dlg) return;
    const shown = c || (!st.playing && st.first) || st.chord;
    const nm = $('#jmName');
    nm.classList.toggle('wait', !shown);
    nm.textContent = shown ? J().name(shown, st.key) : 'Touche un accord';
    $('#jmNotes').textContent = shown ? J().notesOf(shown).map((p) => SS.NOTE_NAMES_FR[p]).join(' · ') : '';
    $('#jmPend').textContent = st.pending ? '→ ' + J().name(st.pending.chord, st.key) : '';
    renderPads();
  }
  /** Les 16 pads (ordre du Looper) : l'accord entendu en bleu, celui qui attend le temps en ambre, couleur en violet. */
  function renderPads() {
    if (st.playMode === 'solo') return renderSoloPads();
    const cur = (!st.playing && st.first) || st.chord;
    const pend = st.pending && st.pending.chord;
    const AZ = { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W' }; // lettres d'un clavier AZERTY (touches physiques du Looper)
    const keys = SS.looper.PAD_KEYS.map((c) => AZ[c] || c.replace(/^(Key|Digit)/, ''));
    const adv = advice();
    $('#jmPads').classList.toggle('pick', st.gsel != null);
    $('#jmPads').innerHTML = pads().map((p, i) => {
      const c = p.chord;
      const cls = (c && cur && J().same(c, cur) ? ' on' : '') + (c && pend && J().same(c, pend) ? ' next' : '') + (p.color ? ' col' : '') + adviceCls(adv, p);
      return `<button type="button" class="jm-cpad${cls}" data-i="${i}" aria-label="Accord ${esc(p.name)}"><b>${esc(p.name)}</b><small>${esc(p.num)}${p.deg === 7 ? ' ↑' : ''}</small><kbd>${esc(keys[i])}</kbd></button>`;
    }).join('');
  }
  /** Accords conseillés après le dernier accord entendu (ou celui qui attend), d'après les mesures jouées. */
  function advice() {
    if (st.advice === 'off' || !st.chord) return null;
    const played = st.hist.flat().map((x) => x.chord);
    if (!played.length || !J().same(played[played.length - 1], st.chord)) played.push(st.chord);
    if (st.pending) played.push(st.pending.chord);
    return J().advice(st.key, played);
  }
  /** Classe d'un pad : adv1 (suite courante), adv2 (possible), star (termine une grille connue), dim (Forts : le reste). */
  function adviceCls(adv, p) {
    if (!adv || adv.degree < 0 || !p.chord) return '';
    const d = p.deg % 7;
    if (d === adv.degree) return '';
    if (adv.next && adv.next.rootPc === p.chord.rootPc) return ' star';
    if (adv.strong.includes(d)) return ' adv1';
    if (adv.weak.includes(d)) return ' adv2';
    return st.advice === 'strong' ? ' dim' : '';
  }
  /** Pads du Soliste : les notes de la gamme ; celles de l'accord en cours entourées. */
  function renderSoloPads() {
    const pcs = new Set(st.chord ? J().notesOf(st.chord) : []);
    const held = new Set([...soloHeld.values()].map((h) => h.midi));
    const name = (m) => SS.harmony.french(SS.harmony.spell(st.key, m)) + (Math.floor(m / 12) - 1);
    const sig = 'solo|' + soloNotes().join(',') + '|' + [...pcs].join(',');
    const el = $('#jmPads');
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig;
    el.innerHTML = soloNotes()
      .map((m, i) => `<button type="button" class="jm-cpad jm-note${pcs.has(m % 12) ? ' ct' : ''}${held.has(m) ? ' hit' : ''}" data-i="${i}" aria-label="Note ${esc(name(m))}"><b>${esc(name(m))}</b></button>`)
      .join('');
  }
  /** La Grille : la grille qui tourne (mesure jouée en vert), sinon les dernières mesures jouées. */
  function renderGrid() {
    if (!dlg || !dlg.open) return;
    renderParts();
    const looping = !!st.grid;
    // sans grille : ce que ⟳ fera tourner (la mesure en cours est laissée de côté si l'accord d'avant y continue)
    const held = st.playing && J().gridOf(st.hist, J().HIST_MAX, true).length < st.hist.length;
    const bars = looping ? st.grid.bars : J().gridOf(st.hist, st.gridLen, st.playing);
    const now = looping ? st.gridIdx : st.playing && !held ? bars.length - 1 : -1;
    $('#jmGrid').classList.toggle('on', looping);
    $('#jmLoop').textContent = looping ? '■ Grille' : '⟳ Faire tourner';
    $('#jmLoop').classList.toggle('stop', looping);
    $('#jmLoop').disabled = !looping && !st.hist.length;
    $('#jmGridLen').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.v === st.gridLen));
    if (st.gsel != null && st.gsel >= bars.length) st.gsel = null;
    const gv = gridView();
    $('#jmGUndo').hidden = !st.gUndo.some((u) => u.arr.includes(u.bar));
    $('#jmGBars').innerHTML = bars.length
      ? bars.map((b, i) => `<div class="jm-gbar${i === now ? ' now' : ''}${i === st.gsel ? ' sel' : ''}${st.gNew && gv.arr[gv.off + i] === st.gNew ? ' new' : ''}" data-g="${i}" role="button" aria-label="Remplacer l’accord de la mesure ${i + 1}"><b>${esc(J().barName(b, st.key))}</b><small>${i + 1}</small></div>`).join('') + ghost(bars)
      : '<div class="jm-gempty">—</div>';
  }
  /** Grille connue commencée : son accord suivant en pointillé après les mesures jouées (« G ? »). */
  function ghost(bars) {
    if (st.grid || bars.length >= st.gridLen) return '';
    const adv = advice();
    return adv && adv.next ? `<div class="jm-gbar ghost"><b>${esc(J().name(adv.next, st.key))} ?</b></div>` : '';
  }
  /**
   * Change de style : tempo, tonalité, sons, parties et musiciens allumés de ce style (jamOn de js/phonesong.js) ;
   * l'Arpège reprend le son du style.
   */
  function setStyle(id) {
    const sty = P().STYLES.find((x) => x.id === id);
    if (!sty) return false;
    stopPreview();
    st.style = id;
    st.tempo = null;
    st.arpSnd = '';
    MUS.forEach((mu) => {
      st.pick[mu] = 0;
      st.part[mu] = '';
      if (sty.jamOn) st.on[mu] = sty.jamOn.includes(mu);
    });
    if (sty.jamOn && !st.take && !st.grid) st.key = { tonic: SS.TONIC_NAMES[sty.mode][sty.tonic], mode: sty.mode };
    savePrefs();
    rebuild();
    render();
    return true;
  }
  /*
   * ▶ d'une tuile Style : deux mesures du groupe dans ce style, sur l'accord de la tonique, puis le style d'avant revient.
   * Seulement groupe arrêté (pendant le jeu, la tuile se choisit directement).
   */
  let prev = null; // { style, on, key, timer }
  function preview(id) {
    if (st.playing && !prev) return;
    const back = prev ? { style: prev.style, on: prev.on, key: prev.key } : { style: st.style, on: { ...st.on }, key: { ...st.key } };
    stopPreview();
    const sty = P().STYLES.find((x) => x.id === id);
    if (!sty) return;
    st.style = id;
    if (sty.jamOn) MUS.forEach((mu) => (st.on[mu] = sty.jamOn.includes(mu)));
    rebuild();
    pickPad(12); // la tonique (rangée du bas, à gauche)
    prev = { ...back, timer: setTimeout(stopPreview, (8 * 60000) / (sty.tempo || 100)) };
    renderSSheet();
  }
  function stopPreview() {
    if (!prev) return;
    clearTimeout(prev.timer);
    const p = prev;
    prev = null;
    if (st.playing) halt();
    st.style = p.style;
    st.on = p.on;
    st.key = p.key;
    rebuild();
    render();
  }
  /** Feuille Style : une tuile par style (icône, couleur, instruments, tempo), ▶ pour l'entendre. */
  function renderSSheet() {
    const sh = $('#jmSSheet');
    if (!sh || sh.hidden) return;
    sh.innerHTML =
      `<div class="jm-sheet-hd"><b>Style</b><button type="button" class="btn btn-icon" data-a="x" aria-label="Fermer">✕</button></div><div class="jm-tiles">` +
      P().STYLES.map((x) => `<div class="jm-tile${x.id === st.style ? ' on' : ''}" style="--tc:${x.color}"><button type="button" class="jm-tile-b" data-s="${esc(x.id)}"><b>${x.icon} ${esc(x.label)}</b><small>${esc(x.info)} · ${x.tempo}</small></button><button type="button" class="jm-tile-p${prev && st.style === x.id ? ' on' : ''}" data-prev="${esc(x.id)}" aria-label="Écouter ${esc(x.label)}"${st.playing && !prev ? ' disabled' : ''}>${prev && st.style === x.id ? '■' : '▶'}</button></div>`).join('') +
      '</div>';
  }
  /** « Grilles ▾ » : les grilles toutes faites de la tonalité. */
  function renderGSheet() {
    const sh = $('#jmGSheet');
    if (sh.hidden) return;
    const list = SS.harmony.progressions(st.key);
    sh.innerHTML =
      `<div class="jm-sheet-hd"><b>Grilles en ${esc(SS.harmony.label(st.key))}</b><button type="button" class="btn btn-icon" data-a="x" aria-label="Fermer">✕</button></div>` +
      list.map((pr, i) => `<button type="button" class="jm-prog${styleGrid(pr) ? ' star' : ''}" data-g="${i}"><b>${styleGrid(pr) ? '★ ' : ''}${esc(pr.chords.map((c) => J().name({ rootPc: c.rootPc, type: c.type, bassPc: c.rootPc }, st.key)).join(' '))}</b><small>${esc(pr.label)} · ${esc(pr.style)}</small><i>⟳</i></button>`).join('') +
      `<div class="jm-row"><span class="jm-lab">Un accord dure</span><div class="jm-seg">${[[1, '1 mesure'], [2, '2 mesures']].map(([v, l]) => `<button type="button" data-per="${v}"${v === st.gridPer ? ' class="on"' : ''}>${l}</button>`).join('')}</div></div>`;
  }
  /** Grille toute faite qui va avec le style (mots de grids dans son style). */
  const styleGrid = (pr) => ((P().STYLES.find((x) => x.id === st.style) || {}).grids || []).some((w) => String(pr.style || '').toLowerCase().includes(w.toLowerCase()));
  let shownChord = null;
  function renderPos() {
    // accord changé par la grille qui tourne : nom, notes et pads suivent ce qu'on entend
    if (st.chord && !J().same(st.chord, shownChord)) {
      shownChord = st.chord;
      renderChord();
    }
    $('#jmPos').textContent = st.playing && st.bar >= 0 ? `Mesure ${st.bar + 1} · temps ${Math.floor(st.heard / BEAT) + 1}` : '—';
    if (st.pending === null) $('#jmPend').textContent = '';
    $('#jmName').textContent = st.chord ? J().name(st.chord, st.key) : $('#jmName').textContent;
  }
  function render() {
    if (!dlg || !dlg.open) return;
    const sty = P().STYLES.find((x) => x.id === st.style) || P().STYLES[0];
    $('#jmStyle').innerHTML = `${sty.icon} ${esc(sty.label)} <i>▸</i>`;
    $('#jmStyle').style.setProperty('--tc', sty.color);
    renderSSheet();
    $('#jmBpm').textContent = curTempo();
    $('#jmPlay').textContent = st.playing ? '■' : '▶';
    $('#jmPlay').classList.toggle('on', st.playing);
    $('#jmRec').classList.toggle('on', st.rec || !!st.take);
    $('#jmOne').classList.toggle('on', st.oneFinger);
    $('#jmAuto').classList.toggle('on', st.energy === 'auto');
    $('#jmEnergy').querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === st.energy));
    $('#jmTilt').hidden = !tiltOk() && !st.tiltOn;
    $('#jmTiltRow').hidden = !tiltOk();
    $('#jmTilt').classList.toggle('on', st.tiltOn);
    $('#jmTilt').innerHTML = '📱' + (st.tiltOn ? `<span class="jm-tiltg"><i style="top:${Math.round((1 - (st.tiltVal + 1) / 2) * 100)}%"></i></span>` : '');
    $('#jmTilt').setAttribute('aria-label', st.tiltOn ? 'Arrêter le pencher' : 'Pencher le téléphone');
    $('#jmColor').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === st.color));
    $('#jmKeyInfo').textContent = `${SS.harmony.label(st.key)} · ${(P().STYLES.find((x) => x.id === st.style) || {}).label || ''} · ${curTempo()}`;
    const ton = $('#jmTonic');
    if (ton.dataset.mode !== st.key.mode) {
      ton.dataset.mode = st.key.mode;
      ton.innerHTML = SS.TONIC_NAMES[st.key.mode].map((t) => `<option value="${esc(t)}">${esc(SS.harmony.french(t))}</option>`).join('');
    }
    ton.value = st.key.tonic;
    $('#jmMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === st.key.mode));
    $('#jmFill').classList.toggle('armed', !!st.fill);
    $('#jmBreak').classList.toggle('armed', st.brk);
    $('#jmEnd').classList.toggle('armed', st.ending === 1);
    ['#jmFill', '#jmBreak', '#jmEnd'].forEach((id) => ($(id).disabled = !st.playing));
    $('#jmMine').value = st.mine;
    const midi = SS.midiIn && SS.midiIn.granted() ? SS.midiIn.inputs() : [];
    $('#jmMidi').classList.toggle('none', !midi.length);
    $('#jmMidi').closest('.jm-row').hidden = !(SS.midiIn && SS.midiIn.supported());
    $('#jmMidiName').textContent = midi[0] || 'Clavier MIDI';
    $('#jmMic').closest('.jm-row').hidden = !(SS.micIn && SS.micIn.supported() && SS.micPitch);
    const hearing = typeof mic.off === 'function';
    $('#jmMic').classList.toggle('none', !hearing);
    $('#jmMic').setAttribute('aria-pressed', String(hearing));
    $('#jmMic .jm-mled').classList.toggle('on', hearing);
    dlg.querySelector('.jm-mled').classList.toggle('on', !!midi.length);
    const solo = st.playMode === 'solo';
    $('#jmPlayMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === st.playMode));
    $('#jmSoloBar').hidden = !solo;
    $('#jmSoloSnd').value = st.soloSnd;
    $('#jmOct').textContent = String(Math.floor(Math.min(...soloNotes()) / 12) - 1);
    $('#jmOctDn').disabled = st.soloOct <= -1;
    $('#jmOctUp').disabled = st.soloOct >= 2;
    $('#jmPads').classList.toggle('solo', solo);
    if (!solo) delete $('#jmPads').dataset.sig;
    $('#jmLayers').hidden = !(st.sent && st.sent.layers);
    $('#jmLayers span').textContent = (st.sent && st.sent.label && `◷ ${st.sent.label}`) || '⟲ Mes couches';
    $('#jmLayers').classList.toggle('on', !!(st.sent && st.sent.mine));
    $('#jmLayers').setAttribute('aria-pressed', String(!!(st.sent && st.sent.mine)));
    renderBand();
    renderChord();
    renderPos();
    renderTake();
    renderGrid();
    renderGSheet();
  }
  /** Son d'un musicien en quelques mots (sous son nom) : « Orgue rock », « Basse dub »… */
  function soundName(mu, r) {
    if (mu === 'drums' && !st.on.drums && st.sent && st.sent.every) return 'ton rythme joue';
    if (mu === 'keys2') {
      const tok = J().arpSound(st.style, st.arpSnd);
      const hit = J().ARP_SOUNDS.flatMap(([, l]) => l).find(([t]) => t === tok);
      return hit ? hit[1] : '';
    }
    const o = P().sounds(mu, r)[st.pick[mu] || 0];
    return o ? o.label : '';
  }
  function renderBand() {
    const r = base();
    $('#jmBand').innerHTML = MUS.map((mu) => `<button type="button" class="jm-chip jm-${mu}${st.on[mu] ? ' on' : ''}" data-on="${mu}" data-mu="${mu}" aria-pressed="${st.on[mu]}"><i class="jm-led"></i><span class="jm-chip-t">${LABEL[mu]}<small>${esc(soundName(mu, r))}</small></span></button>`).join('');
    $('#jmCards').innerHTML = MUS.map((mu) => {
      const arp = J().arpSound(st.style, st.arpSnd);
      const snd = mu === 'keys2'
        ? J().ARP_SOUNDS.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(([t, n]) => `<option value="${t}"${t === arp ? ' selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')
        : P().sounds(mu, r).map((o, i) => `<option value="${i}"${i === (st.pick[mu] || 0) ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
      const ids = mu === 'keys2' ? arpList(r).slice(0, 24) : [...new Set([0, 1, 2].map((e) => J().partsFor(r, e, [mu])[mu]).concat(['verse', 'chorus', 'intro'].flatMap((sc) => P().stars(mu, sc, r))).filter((x) => x && x !== 'off'))];
      ((STYLE_PARTS[st.style] || {})[mu] || []).forEach((x) => !ids.includes(x) && ids.push(x));
      if (st.part[mu] && !ids.includes(st.part[mu])) ids.push(st.part[mu]);
      const parts = [`<option value="">Selon l’énergie</option>`, ...ids.map((id) => `<option value="${esc(id)}"${id === st.part[mu] ? ' selected' : ''}>${esc(P().motifName(mu, id, r))}</option>`)].join('');
      return `<div class="jm-mus jm-${mu}${st.on[mu] ? '' : ' off'}" data-mu="${mu}">
        <b>${LABEL[mu]}</b>
        <select data-k="snd" aria-label="Son de ${LABEL[mu]}">${snd}</select>
        <select data-k="part" aria-label="Jeu de ${LABEL[mu]}">${parts}</select>
        <input type="range" min="-30" max="6" step="1" value="${st.db[mu] || 0}" aria-label="Volume de ${LABEL[mu]}">
      </div>`;
    }).join('');
  }
  const COLORS = ['blue', 'red', 'green', 'amber', 'violet', 'cyan'];
  function renderTake() {
    if (!dlg || !dlg.open) return;
    const t = st.take;
    const info = $('#jmTakeInfo');
    const strip = $('#jmStrip');
    if (t) {
      const now = st.barAbs + SPB;
      const bs = J().bars({ ...t, end: Math.max(t.start, now) });
      const ph = J().phrases(bs);
      const keys = [...new Set(ph.map((p) => p.key))];
      strip.innerHTML = bs.length ? bs.map((b, i) => `<div class="jm-bar c-${COLORS[keys.indexOf(ph[Math.floor(i / 4)].key) % COLORS.length]}${i === bs.length - 1 ? ' now' : ''}"><b>${esc(b.names.join(' ') || '—')}</b><small>${i + 1}</small></div>`).join('') : '';
      strip.scrollLeft = strip.scrollWidth;
      info.textContent = `● ${bs.length} mesure${bs.length > 1 ? 's' : ''} · ${t.notes.length + t.solo.length} note${t.notes.length + t.solo.length > 1 ? 's' : ''}`;
    } else {
      info.textContent = st.rec ? '● prête : la prise commence au prochain temps 1' : '';
      if (!st.result) strip.innerHTML = '';
    }
    const res = $('#jmResult');
    res.hidden = !st.result;
    if (st.result) {
      const { plan, sum } = st.result;
      const nb = plan.scenes.reduce((a, s) => a + s.phrase.bars.length, 0);
      res.innerHTML = `<div class="jm-row"><b>Ta jam : ${nb} mesure${nb > 1 ? 's' : ''}, ${plan.distinct} scène${plan.distinct > 1 ? 's' : ''} différente${plan.distinct > 1 ? 's' : ''}</b></div>
        <div class="jm-scenes">${sum.map((s) => `<div class="jm-scn c-${COLORS[s.k % COLORS.length]}"><b>${esc(s.name)}${s.n > 1 ? ' ×' + s.n : ''}</b><span>${esc(s.chords.join(' · '))}</span></div>`).join('')}</div>
        <div class="jm-row"><button type="button" class="btn jm-keep" data-a="keep">✓ Créer la chanson</button><button type="button" class="btn" data-a="drop">Jeter</button></div>`;
    }
  }

  function open() {
    if (!app) return;
    if (SS.band && SS.band.active && SS.band.active()) return toast('La session jam s’ouvre depuis la Grille.');
    if (!dlg) build();
    if (dlg.open) return;
    if (app.stop) app.stop();
    if (SS.live && SS.live.setOn) SS.live.setOn(false);
    dlg.showModal();
    SS.audio.ensureCtx();
    st.proj = makeProject();
    applyMix();
    preload();
    render();
    // clavier MIDI : les notes viennent à la jam tant que la fenêtre est ouverte
    if (SS.midiIn && SS.midiIn.supported()) {
      st.prevMidi = SS.midiIn.handler();
      SS.midiIn.wasGranted().then((ok) => ok && dlg.open && SS.midiIn.start(onMidi).then(render));
    }
  }
  function onClose() {
    halt();
    tiltOff();
    releaseAll();
    if (st.proj) dropTracks(st.proj);
    if (direct) direct.rest();
    SS.audio.setOutTrim(1);
    st.proj = null;
    st.chord = null;
    st.played = [];
    st.rec = false;
    st.result = null;
    if (SS.midiIn && SS.midiIn.granted() && SS.midiIn.handler() === onMidi) SS.midiIn.start(st.prevMidi || (() => {}));
  }

  return {
    init: (a) => (app = a),
    open,
    load,
    close: () => {
      if (!dlg || !dlg.open) return;
      dlg.close();
      onClose(); // l'événement « close » arrive plus tard : couper le son tout de suite
    },
    isOpen: () => !!(dlg && dlg.open),
    /** Claude : joue un accord (notes MIDI) comme au clavier, puis le relâche ; le groupe le suit. */
    play: (notes, ms = 120) => {
      if (!dlg || !dlg.open) return false;
      notes.forEach((n, i) => noteOn('claude:' + i, n, 0.8));
      setTimeout(() => notes.forEach((_, i) => noteOff('claude:' + i)), ms);
      return true;
    },
    stop: () => halt(),
    /** Claude, tests : touche le pad n° i (0 à 15, de haut en bas et de gauche à droite, comme le Looper). */
    pickPad: (i) => !!(dlg && dlg.open) && pickPad(i),
    /** Tests : une trame du micro (js/micin.js), comme si le micro était ouvert. */
    _micFrame: (f) => {
      mic.fol = mic.fol || SS.micPitch.chordFollower({ gate: 0.012, hold: 3 });
      micFrame(f);
    },
    record: () => dlg && dlg.open && toggleRec(),
    /** Claude, tests : grille qui tourne. 'boucle' : les dernières mesures ; un n° de grille toute faite (0…) ; null : arrêt. */
    grid: (what, per = 1) => {
      if (!dlg || !dlg.open) return false;
      if (what == null || what === false) return void stopGrid();
      if (what === 'boucle' || what === true) return loopGrid();
      const pr = SS.harmony.progressions(st.key)[+what];
      if (!pr) throw new Error(`grille inconnue : 0 à ${SS.harmony.progressions(st.key).length - 1}`);
      loopGrid(J().gridOfChords(pr.chords, per));
    },
    /** Claude, tests : la case i (depuis 0) de la Grille prend l'accord c ({ rootPc, type }) ; i null : ↶. */
    replaceBar: (i, c) => {
      if (!dlg || !dlg.open) return false;
      if (i == null) return void undoBar();
      if (!(i >= 0 && i < gridView().bars.length)) throw new Error(`mesure : 1 à ${gridView().bars.length} (cases de la Grille)`);
      return !!replaceBar(i, c);
    },
    selectBar: (i) => !!(dlg && dlg.open) && (selectBar(i), true),
    /** Claude, tests : partie (n° ou id : verse, chorus, bridge, intro ; '+' en ajoute une). */
    part: (p) => {
      if (!dlg || !dlg.open) return false;
      if (p === '+') return addPart();
      const i = typeof p === 'number' ? p : st.parts.findIndex((x) => x.id === p);
      if (i < 0) {
        const def = J().PARTS.find((x) => x.id === p);
        if (!def) throw new Error('partie : couplet, refrain, pont ou intro');
        st.parts.push({ ...def, grid: null });
        return pickPart(st.parts.length - 1);
      }
      return pickPart(i);
    },
    /** Tests : une inclinaison (fb de −1 à 1) comme si 📱 était allumé ; mode 'energy' | 'filter'. */
    _tilt: (fb, mode) => {
      if (mode) st.tiltMode = mode;
      st.tiltOn = true;
      onTilt({ fb, lr: 0 });
    },
    tiltOff: () => tiltOff(),
    /** Claude, tests : ▶ d'une tuile Style (deux mesures dans ce style, puis retour) ; null : arrête l'écoute. */
    preview: (id) => (id ? preview(id) : stopPreview()),
    /** Claude : ce que fait 📱 pencher ('energy' | 'filter'), gardé dans les préférences. */
    tiltMode: (m) => {
      if (m !== 'energy' && m !== 'filter') return false;
      if (st.tiltOn && m !== st.tiltMode) tiltOff();
      st.tiltMode = m;
      savePrefs();
      if (dlg && dlg.open) render();
      return true;
    },
    /** Claude, tests : mode des pads ('chords' | 'solo') ; note(i, on) : la note n° i du Soliste (0 à 15). */
    setPlayMode: (m) => setPlayMode(m),
    note: (i, on = true) => (on ? soloOn('claude:' + i, i, 0.85) : soloOff('claude:' + i)),
    finish: () => st.playing && (st.ending = 1),
    createSong: () => (st.result ? (createSong(), true) : false),
    set: (o = {}) => {
      if (o.style && P().STYLES.some((s) => s.id === o.style) && o.style !== st.style) setStyle(o.style); // tempo, tonalité, sons, musiciens du style
      if (o.tempo) st.tempo = Math.max(P().TEMPO_MIN, Math.min(P().TEMPO_MAX, Math.round(o.tempo)));
      if (['now', 'beat', 'bar'].includes(o.changement)) st.quant = o.changement;
      if (['0', '1', '2', 'auto'].includes(String(o.energie))) st.energy = String(o.energie);
      const ms = { ...(o.musiciens || {}) };
      if (typeof ms.arp === 'boolean') ms.keys2 = ms.arp; // l'Arpège
      MUS.forEach((mu) => typeof ms[mu] === 'boolean' && (st.on[mu] = ms[mu]));
      if (SS.looper.CHORD_COLORS.some((c) => c.id === o.couleur)) st.color = o.couleur;
      if (['off', 'soft', 'strong'].includes(o.conseils)) st.advice = o.conseils;
      if (o.sonArpege && J().arpSound(st.style, o.sonArpege) === o.sonArpege && o.sonArpege !== J().arpSound(st.style, st.arpSnd)) {
        st.arpSnd = o.sonArpege;
        rebuild();
      }
      if (o.tonalite && SS.harmony.valid(o.tonalite) && ['major', 'minor'].includes(o.tonalite.mode)) st.key = { tonic: o.tonalite.tonic, mode: o.tonalite.mode };
      savePrefs();
      if (o.tempo && dlg && dlg.open) setTempo();
      applyMix();
      render();
    },
    /** État lisible (Claude) : réglages, accord entendu, prise. */
    state: () => ({
      ouvert: !!(dlg && dlg.open),
      joue: st.playing,
      style: st.style,
      tempo: curTempo(),
      changement: st.quant,
      energie: st.energy,
      musiciens: { ...st.on },
      accord: st.chord ? J().name(st.chord) : null,
      enAttente: st.pending ? J().name(st.pending.chord) : null,
      tonalite: st.key,
      couleur: st.color,
      conseils: (() => {
        const a = advice();
        return a ? { mode: st.advice, forts: pads().filter((p) => adviceCls(a, p) === ' adv1').map((p) => p.name), possibles: pads().filter((p) => adviceCls(a, p) === ' adv2').map((p) => p.name), grilleConnue: a.grid, ensuite: a.next ? J().name(a.next, st.key) : null } : { mode: st.advice };
      })(),
      sonArpege: J().arpSound(st.style, st.arpSnd),
      paves: pads().map((p) => p.name),
      parties: st.parts.map((p, i) => ({ nom: p.name, id: p.id, energie: p.energy, grille: p.grid ? p.grid.map((b) => J().barName(b)) : null, enCours: i === st.partNo, ensuite: !!(st.partNext && st.partNext.i === i) })),
      pencher: { allume: st.tiltOn, mode: st.tiltMode, valeur: st.tiltVal },
      pavesMode: st.playMode,
      notesSoliste: soloNotes(),
      // moteur du Soliste (null : celui du groupe) : fréquence, tampon et sortie annoncés par le navigateur
      moteurSoliste: (() => {
        const x = direct && direct.probe();
        return x ? { etat: x.state, frequence: x.sampleRate, tamponMs: Math.round((x.baseLatency || 0) * 1000), sortieMs: Math.round((x.outputLatency || 0) * 1000) } : null;
      })(),
      grille: st.grid ? { tourne: true, mesures: st.grid.bars.map((b) => J().barName(b)), enCours: st.gridIdx + 1 } : { tourne: false, mesures: J().gridOf(st.hist, st.gridLen, st.playing).map((b) => J().barName(b)) },
      grillesToutesFaites: SS.harmony.progressions(st.key).map((pr, i) => `${i} : ${pr.chords.map((c) => J().name({ rootPc: c.rootPc, type: c.type, bassPc: c.rootPc })).join(' ')}`),
      mesure: st.bar + 1,
      enregistre: !!st.take || st.rec,
      prise: st.result ? { mesures: st.result.plan.scenes.reduce((a, s) => a + s.phrase.bars.length, 0), scenes: st.result.sum.map((s) => `${s.name}${s.n > 1 ? ' ×' + s.n : ''} (${s.chords.join(' ')})`) } : null,
      _pistes: st.proj ? st.proj.tracks.map((t) => ({ nom: t.name, muette: !!t.mute, evenements: t.type === 'drum' ? t.steps.filter((v) => v > 0).length : t.events.map((e) => `${e.step}:${e.notes.join('.')}`).join(' ') })) : [],
    }),
  };
})();
