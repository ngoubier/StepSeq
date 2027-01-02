/*
 * Échantillonneur, mode Boucle : une piste qui joue un son enregistré (boucle de batterie, extrait, guitare…) calé
 * sur le tempo de la chanson, comme un Clip de la MPC.
 *
 * La piste est une piste instrument de la famille « sampler » (track.instrument = 'boucle'). Ses réglages :
 *   track.sampler = {
 *     src:  { lib: 'depart', id } (sons de départ, js/depart.js, samples/depart/) | { lib: 'user', key, name }
 *           (son importé, rangé dans le navigateur : IndexedDB « stepseq-sounds », js/usersamples.js ; le projet ne
 *           garde que sa clé et son nom, jamais le son),
 *     bars: nombre de mesures de la boucle (deviné à l'import, retouchable),
 *     warp: 'stretch' (Étirer : suit le tempo sans changer de hauteur) | 'platine' (vitesse et hauteur suivent le
 *           tempo, comme un vinyle) | 'off' (Sans : vitesse d'origine, la boucle repart à chaque tour),
 *     rev:  à l'envers, norm : normalisé, dj : filtre DJ (-1 passe-bas … 0 ouvert … 1 passe-haut),
 *   }
 * La boucle repart au début de chaque bloc de l'arrangement (lecture Chanson) ou de la scène (lecture Scène) ;
 * dans une scène, Muet (par scène) la fait taire comme toute piste.
 *
 * Étirer : la boucle est coupée en tranches d'un pas de la grille ; chaque tranche repart sur son pas (comme une
 * boucle découpée sur une MPC ou un fichier REX). Plus lent que l'original : la fin de la tranche est reprise pour
 * combler le pas. Au tempo d'origine, la boucle est jouée d'un seul tenant.
 *
 * Mes sons : sons de départ (SS.DEPART) et sons importés (liste dans localStorage « stepseq-mes-sons » : clé, nom,
 * durée ; les octets restent dans IndexedDB).
 *
 * Fonctions pures testées sous Node (tests/sampler.test.js) : settings, clean, guessBars, beatsOfMeter, srcBpm,
 * loopSteps, slicePlan, library, findSound, silenceBounds, trimFit, trimBeats (Rogner).
 */
window.SS = window.SS || {};
SS.isSampler = (t) => !!t && t.type === 'instrument' && t.family === 'sampler';

SS.sampler = (() => {
  const BASE = 'samples/depart/';
  const WARPS = [
    { id: 'stretch', label: 'Étirer' }, // étirement continu (WSOLA, précalculé) : voix, accords, guitares
    { id: 'beats', label: 'Rythmique' }, // une tranche par double croche, attaques intactes : batterie
    { id: 'platine', label: 'Platine' },
    { id: 'off', label: 'Sans' },
  ];
  const PITCH_MAX = 12;
  const MAX_BARS = 32;
  const MAX_PADS = 64; // 4 banques de 16 pads (A, B, C, D)
  const PAD_NOTE = 36; // pad 1 = Do1 (note 36), comme une MPC ou un kit General MIDI
  const CHOPS = [
    { id: 'attaques', label: 'Aux attaques' },
    { id: 'egales', label: 'Parts égales' },
    { id: 'temps', label: 'Au temps' },
    { id: 'doigt', label: 'Au doigt' },
  ];
  const TAP_MAX = 16; // Au doigt : une banque de pads
  const TAP_SNAPS = [0, 16, 8]; // Au doigt : libre (recalé sur l'attaque proche), 1/16, 1/8
  const FADE = 0.004; // fondu des tranches (s)
  const ROOT_MIN = 12, ROOT_MAX = 108; // note d'origine du mode Instrument (Do0 … Do8)
  const RELEASE = 0.12; // relâchement d'une note tenue du mode Instrument (s)
  const LEVELS = [
    { id: 'force', label: 'Force' },
    { id: 'filtre', label: 'Filtre' },
    { id: 'hauteur', label: 'Hauteur' },
  ];
  /*
   * Pads d'effets du mode Boucle (Flex Beat de la MPC) : tenus pendant la lecture, ils changent ce que joue la boucle ;
   * enregistrés, ils deviennent des notes de la piste (note = n° de l'effet, 0–7), invisibles dans la Grille (la bande
   * de la boucle) mais propres à chaque scène, comme les notes de toute piste.
   */
  const FX = [
    { id: 'begaie', label: 'Bégaie 1/16' },
    { id: 'begaie8', label: 'Bégaie 1/8' },
    { id: 'envers', label: 'À l’envers' },
    { id: 'scratch', label: 'Scratch' },
    { id: 'coupure', label: 'Coupure' },
    { id: 'filtre', label: 'Filtre' },
    { id: 'arret', label: 'Arrêt' },
    { id: 'silence', label: 'Silence' },
  ];
  const FX_NOTES = FX.length; // notes 0–7 : effets (mode Boucle) ; les pads des Tranches commencent à 36
  // répétition de note (Note Repeat) : pas par temps
  const REPEATS = [
    { id: 0, label: 'Non' },
    { id: 2, label: '1/8' },
    { id: 4, label: '1/16' },
    { id: 6, label: '1/16 T' },
    { id: 8, label: '1/32' },
  ];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const LIB_KEY = 'stepseq-mes-sons';

  /* ================================================================== */
  /* Sons : départ et importés                                           */
  /* ================================================================== */
  const departList = () => (SS.DEPART && SS.DEPART.sons) || [];
  /** Temps par mesure d'après la mesure du son (« 6/8 » : 2 temps pointés). */
  function beatsOfMeter(m) {
    const r = /^(\d+)\/(\d+)$/.exec(m || '');
    if (!r) return 4;
    const n = +r[1], d = +r[2];
    return d === 8 && n % 3 === 0 ? n / 3 : n;
  }
  /** Liste des sons importés (sans les octets). */
  let userMemo = { raw: null, list: [] }; // relue à chaque pas de lecture : on ne refait pas le JSON si rien n'a changé
  function userList() {
    try {
      const raw = (typeof localStorage !== 'undefined' && localStorage.getItem(LIB_KEY)) || '[]';
      if (raw === userMemo.raw) return userMemo.list;
      const a = JSON.parse(raw);
      userMemo = { raw, list: Array.isArray(a) ? a.filter((x) => x && typeof x.key === 'string') : [] };
      return userMemo.list;
    } catch (e) {
      return [];
    }
  }
  function saveUserList(list) {
    try {
      localStorage.setItem(LIB_KEY, JSON.stringify(list.slice(0, 500)));
    } catch (e) {
      /* stockage plein : le son reste utilisable par sa piste */
    }
  }
  /**
   * Ajoute à « Mes sons » un son déjà rangé dans le navigateur (chanson ouverte avec ses sons, js/songsounds.js) :
   * seulement les champs connus ; rien si la clé y est déjà. -> true si ajouté.
   */
  function remember(x) {
    if (!x || typeof x.key !== 'string' || !/^[0-9a-f]{8,64}$/.test(x.key) || userList().some((u) => u.key === x.key)) return false;
    const o = { key: x.key, name: String(x.name || 'Son importé').slice(0, 80), dur: Number.isFinite(x.dur) ? x.dur : 0, date: Date.now() };
    if (Number.isInteger(x.bars) && x.bars > 0) o.bars = x.bars;
    if (x.bpm > 0) o.bpm = Math.round(x.bpm * 10) / 10;
    if (x.coup) o.coup = true;
    const kit = x.kit && SS.samplerKit ? SS.samplerKit.cleanKit(x.kit) : null;
    if (kit) Object.assign(o, { coup: true, kit });
    saveUserList([o, ...userList()]);
    return true;
  }
  /** Retire un son de la liste « Mes sons » (les pistes qui l'utilisent le gardent). */
  function forget(key) {
    saveUserList(userList().filter((x) => x.key !== key));
  }
  /**
   * Bibliothèque « Mes sons » : [{ id, nom, sons: [{ src, nom, meta, duree, bars, bpm, boucle }] }], sons importés
   * d'abord, puis les sons de départ par famille. q : filtre sur le nom, la famille, la tonalité.
   */
  function library(q = '', users = userList()) {
    const s = String(q || '').trim().toLowerCase();
    const hit = (txt) => !s || txt.toLowerCase().includes(s);
    const groups = [];
    const mine = users
      .filter((u) => hit(`${u.name} mes sons importé`))
      .map((u) => ({ src: { lib: 'user', key: u.key, name: u.name }, nom: u.name.replace(/\.[a-z0-9]{2,5}$/i, ''), meta: u.kit && u.kit.starts ? `kit · ${u.kit.starts.length} pads` : u.bpm ? `${u.bpm} · ${u.bars} mes.` : u.coup ? 'coup' : u.dur ? `${u.dur.toFixed(1).replace('.', ',')} s` : '', duree: u.dur || 0, bars: u.bars || null, bpm: u.bpm || null, boucle: !u.coup }));
    if (mine.length) groups.push({ id: 'mes-sons', nom: 'Importés', sons: mine });
    const fams = (SS.DEPART && SS.DEPART.familles) || [];
    fams.forEach((f) => {
      const sons = departList()
        .filter((x) => x.famille === f.id && hit(`${x.nom} ${f.nom} ${x.tonalite || ''} ${x.id}`))
        .map((x) => ({
          src: { lib: 'depart', id: x.id },
          nom: x.nom,
          meta: x.bpm ? `${x.bpm} · ${x.mesures} mes.` : 'coup',
          duree: x.duree,
          bars: x.mesures || null,
          bpm: x.bpm || null,
          boucle: !!x.bpm,
          tonalite: x.tonalite || null,
        }));
      if (sons.length) groups.push({ id: f.id, nom: f.nom, sons });
    });
    return groups;
  }
  /** Fiche d'un son : { nom, duree, bpm?, bars?, beats, boucle } (null : son introuvable). */
  function findSound(src, users = userList()) {
    if (!src) return null;
    if (src.lib === 'depart') {
      const x = departList().find((s) => s.id === src.id);
      return x ? { nom: x.nom, duree: x.duree, bpm: x.bpm || null, bars: x.mesures || null, beats: beatsOfMeter(x.mesure), boucle: !!x.bpm, fichier: x.fichier, credit: x.credit || null, tonalite: x.tonalite || null, famille: x.famille } : null;
    }
    if (src.lib === 'user') {
      const u = users.find((x) => x.key === src.key);
      const kit = u && u.kit && SS.samplerKit ? SS.samplerKit.cleanKit(u.kit) : null;
      return { nom: (src.name || (u && u.name) || 'Son importé').replace(/\.[a-z0-9]{2,5}$/i, ''), duree: (u && u.dur) || 0, bpm: (u && u.bpm) || null, bars: (u && u.bars) || null, beats: 4, boucle: !(u && u.coup), ...(kit ? { kit } : {}) };
    }
    return null;
  }

  /* ================================================================== */
  /* Réglages                                                            */
  /* ================================================================== */
  /** Source propre (ou null). */
  function cleanSrc(s) {
    if (!s || typeof s !== 'object') return null;
    if (s.lib === 'depart' && typeof s.id === 'string' && /^[a-z0-9_]{1,40}$/.test(s.id)) return { lib: 'depart', id: s.id };
    if (s.lib === 'user' && typeof s.key === 'string' && /^[0-9a-f]{8,64}$/.test(s.key)) return { lib: 'user', key: s.key, name: String(s.name || 'Son importé').slice(0, 80) };
    return null;
  }
  /** Réglages enregistrés (relecture d'un projet) : seulement les clés connues, bornées. */
  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const o = { src: cleanSrc(r.src) };
    if (Number.isInteger(r.bars) && r.bars >= 1) o.bars = Math.min(MAX_BARS, r.bars);
    o.warp = WARPS.some((w) => w.id === r.warp) ? r.warp : 'stretch';
    if (r.rev === true) o.rev = true;
    if (r.norm === true) o.norm = true;
    if (Number.isFinite(r.dj) && Math.abs(r.dj) >= 0.005) o.dj = Math.round(clamp(r.dj, -1, 1) * 1000) / 1000;
    if (Number.isFinite(r.pitch) && Math.round(r.pitch)) o.pitch = clamp(Math.round(r.pitch), -PITCH_MAX, PITCH_MAX); // transposition (demi-tons), durée gardée
    if (Number.isFinite(r.dur) && r.dur > 0) o.dur = Math.round(r.dur * 1000) / 1000; // durée du son importé (pour deviner les mesures)
    // mode Tranches (PR 2) : la découpe, les débuts des tranches (s) et les réglages de chaque pad
    if (r.mode === 'tranches' || r.mode === 'instrument') o.mode = r.mode;
    // mode Instrument (PR 4) : la note d'origine du son et la façon de jouer (tenue avec la note, ou en entier)
    if (Number.isFinite(r.root)) o.root = clamp(Math.round(r.root), ROOT_MIN, ROOT_MAX);
    if (r.jeu === 'entier') o.jeu = 'entier';
    const ch = r.chop && typeof r.chop === 'object' ? r.chop : null;
    if (ch && CHOPS.some((c) => c.id === ch.how)) {
      o.chop = { how: ch.how };
      if (ch.how === 'attaques') o.chop.seuil = Number.isFinite(ch.seuil) ? clamp(Math.round(ch.seuil * 100) / 100, 0, 1) : 0.5;
      if (ch.how === 'egales') o.chop.n = [4, 8, 16, 32].includes(ch.n) ? ch.n : 16;
      if (ch.how === 'temps') o.chop.div = [4, 8, 16].includes(ch.div) ? ch.div : 8;
      if (ch.how === 'doigt' && TAP_SNAPS.includes(ch.snap) && ch.snap) o.chop.snap = ch.snap;
    }
    if (Array.isArray(r.slices)) {
      const sl = r.slices.filter((x) => Number.isFinite(x) && x >= 0).map((x) => Math.round(x * 10000) / 10000);
      o.slices = [...new Set(sl)].sort((a, b) => a - b).slice(0, MAX_PADS);
      if (!o.slices.length) delete o.slices;
    }
    if (Array.isArray(r.pads)) {
      const pads = r.pads.slice(0, MAX_PADS).map((x) => cleanPad(x));
      if (pads.some((x) => x)) o.pads = pads;
    }
    return o;
  }
  /**
   * Réglages d'un pad : { tune (demi-tons), vol (0–1,5), cut (groupe de coupure 1–3), rev, slice (tranche jouée, si
   * ce n'est pas celle du pad : copies des 16 niveaux), lp (filtre passe-bas, Hz), lv (niveau : force|filtre|hauteur) } ;
   * null : par défaut.
   */
  function cleanPad(x) {
    if (!x || typeof x !== 'object') return null;
    const o = {};
    if (Number.isInteger(x.slice) && x.slice >= 0 && x.slice < MAX_PADS) o.slice = x.slice;
    if (Number.isFinite(x.lp) && x.lp >= 20 && x.lp < 20000) o.lp = Math.round(x.lp);
    if (LEVELS.some((l) => l.id === x.lv)) o.lv = x.lv;
    if (Number.isFinite(x.tune) && x.tune) o.tune = clamp(Math.round(x.tune * 10) / 10, -24, 24);
    if (Number.isFinite(x.vol) && x.vol !== 1) o.vol = clamp(Math.round(x.vol * 100) / 100, 0, 1.5);
    if ([1, 2, 3].includes(x.cut)) o.cut = x.cut;
    if (x.rev === true) o.rev = true;
    return Object.keys(o).length ? o : null;
  }
  /**
   * Nombre de mesures deviné d'après la durée : celui qui donne un tempo le plus proche de `near` (110 BPM par
   * défaut, ou le tempo de la chanson), parmi 1, 2, 4, 8, 16 mesures.
   */
  function guessBars(dur, beats = 4, near = 110) {
    if (!(dur > 0)) return 1;
    let best = 1, bestD = Infinity;
    [1, 2, 4, 8, 16].forEach((b) => {
      const bpm = (b * beats * 60) / dur;
      if (bpm < 50 || bpm > 200) return;
      const d = Math.abs(Math.log2(bpm / near));
      if (d < bestD) (best = b), (bestD = d);
    });
    return best;
  }
  /**
   * Note d'origine devinée d'après la fiche du son (pure) : « Mi3 » -> 52 ; une tonalité sans octave (« La mineur »)
   * -> sa tonique à l'octave 4, ou 2 pour une basse ; sinon Do4 (60).
   */
  function rootGuess(info) {
    const m = info && /^(do|ré|re|mi|fa|sol|la|si)([♯#♭b]?)(-?\d)?/i.exec(String(info.tonalite || ''));
    if (!m) return 60;
    const pc = SS.LETTER_PC[SS.FR_LETTER[m[1].toLowerCase()]] + (/[♯#]/.test(m[2]) ? 1 : /[♭b]/.test(m[2]) ? -1 : 0);
    const oct = m[3] != null ? +m[3] : info.famille === 'basse' ? 2 : 4;
    return clamp(pc + (oct + 1) * 12, ROOT_MIN, ROOT_MAX);
  }
  /* ---------- 16 niveaux (pure) ---------- */
  /** Réglages du niveau k (0–15) d'un pad copié : de plus en plus fort, ouvert ou aigu (pad 5 = hauteur d'origine). */
  function levelPad(base, slice, how, k) {
    const b = { ...(base || {}) };
    delete b.lv;
    delete b.lp;
    const o = { ...b, slice: b.slice ?? slice, lv: how };
    if (how === 'force') o.vol = Math.round((b.vol ?? 1) * Math.pow((k + 1) / 16, 1.3) * 100) / 100 || 0.01;
    if (how === 'filtre') o.lp = Math.min(20000, Math.round(120 * Math.pow(2, k * 0.5)));
    if (how === 'hauteur') o.tune = (b.tune || 0) + k - 4;
    return cleanPad(o);
  }
  /** Banque libre pour 16 niveaux : aucune tranche, seulement des pads vides ou des copies (-1 : aucune). */
  function levelsBank(pads, nSlices) {
    for (let b = 0; b < MAX_PADS / 16; b++) {
      let ok = true;
      for (let i = b * 16; i < b * 16 + 16 && ok; i++) ok = i >= nSlices && (!(pads || [])[i] || !!pads[i].lv);
      if (ok) return b;
    }
    return -1;
  }
  /**
   * 16 niveaux (16 Levels de la MPC, pure) : le pad `from` est copié sur les 16 pads d'une banque libre (ou de
   * `bank`), du plus doux au plus fort, du plus fermé au plus ouvert, ou du plus grave au plus aigu. how null : la
   * banque est vidée. -> { pads, bank } (bank -1 : pas de banque libre).
   */
  function applyLevels(pads, nSlices, from, how, bank = null) {
    const list = (pads || []).slice();
    const b = bank != null ? bank : levelsBank(list, nSlices);
    if (b < 0 || b * 16 < nSlices) return { pads: list, bank: -1 };
    const base = list[from] || {};
    const slice = base.slice ?? from;
    while (list.length < b * 16 + 16) list.push(null);
    for (let k = 0; k < 16; k++) list[b * 16 + k] = how ? levelPad(base, slice, how, k) : null;
    while (list.length && !list[list.length - 1]) list.pop();
    return { pads: list, bank: b };
  }
  /** Le pad i joue-t-il quelque chose (sa tranche, ou une copie d'une tranche) ? */
  const padOn = (S, i, nSlices) => i < nSlices || !!((S.pads || [])[i] && S.pads[i].slice != null && S.pads[i].slice < nSlices);
  /**
   * Effet joué au pas `step` d'après les notes de la piste (pure) : { id, from (premier pas de l'effet), len } ou null.
   */
  function fxAt(events, step) {
    for (const e of events || []) {
      const n = e.notes && e.notes[0];
      if (!(n >= 0 && n < FX_NOTES)) continue;
      const len = Math.max(1, e.len || 1);
      if (step >= e.step && step < e.step + len) return { id: FX[n].id, from: e.step, len };
    }
    return null;
  }
  /** Les notes d'effets de la piste (mode Boucle) ; `without` : les autres. */
  const isFxEvent = (e) => !!e && e.notes && e.notes.length === 1 && e.notes[0] >= 0 && e.notes[0] < FX_NOTES;
  /**
   * Enregistre l'effet `id` au pas `step` (pure) : prolonge la note du même effet qui finit juste avant, sinon en pose
   * une d'un pas ; remplace l'effet qui occupait ce pas. -> nouvelles notes.
   */
  function writeFx(events, step, id) {
    const n = FX.findIndex((f) => f.id === id);
    const out = [];
    let grown = false;
    for (const e of events || []) {
      if (!isFxEvent(e)) {
        out.push(e);
        continue;
      }
      const len = Math.max(1, e.len || 1);
      if (step >= e.step && step < e.step + len) {
        if (e.notes[0] === n) return events; // déjà là
        if (step > e.step) out.push({ ...e, len: step - e.step }); // l'effet précédent s'arrête ici
        continue;
      }
      if (e.notes[0] === n && e.step + len === step) {
        out.push({ ...e, len: len + 1 });
        grown = true;
        continue;
      }
      out.push(e);
    }
    if (!grown) out.push({ step, len: 1, notes: [n], vel: 0.9 });
    return out.sort((a, b) => a.step - b.step);
  }
  /** Durée d'un pas de répétition de note (s) : `per` coups par temps. */
  const repeatEvery = (tempo, per) => (per > 0 ? 60 / tempo / per : 0);
  /** Tempo d'origine d'une boucle de `bars` mesures qui dure `dur` secondes. */
  const srcBpm = (dur, bars, beats = 4) => (dur > 0 ? Math.round(((bars * beats * 60) / dur) * 10) / 10 : null);
  /** Réglages complets de la piste (valeurs par défaut comprises). */
  function settings(track) {
    const S = clean(track && track.sampler);
    const info = findSound(S.src);
    const d = (info && info.duree) || S.dur;
    if (!S.bars) S.bars = info && info.bars ? info.bars : d ? guessBars(d, (info && info.beats) || 4) : 1;
    if (track && track.sampler && !track.sampler.warp && info && !info.boucle) S.warp = 'off'; // un coup : vitesse d'origine
    if (S.root == null) S.root = rootGuess(info);
    S.info = info;
    return S;
  }
  /* ================================================================== */
  /* Découpe en tranches (pure)                                          */
  /* ================================================================== */
  /**
   * Attaques d'un son (pure) : débuts (s) des coups. data : échantillons (mono), sr : fréquence. seuil 0 (tout) … 1
   * (seulement les coups nets). Deux enveloppes par fenêtres de 256 échantillons : les graves (grosse caisse, basse)
   * et la dérivée (les aigus d'une attaque) ; force = hausse de leur logarithme sur la moyenne des 6 fenêtres d'avant.
   * Une attaque = un pic de force au-dessus du seuil, à 60 ms au moins de la précédente.
   */
  function detectOnsets(data, sr, seuil = 0.5, max = MAX_PADS) {
    const hop = 256;
    const n = Math.floor(data.length / hop);
    if (n < 4) return [0];
    const A = new Float32Array(n), B = new Float32Array(n);
    let lp = 0;
    const kLp = 1 - Math.exp((-2 * Math.PI * 350) / sr);
    for (let k = 0; k < n; k++) {
      let a = 0, b = 0;
      for (let i = k * hop + 1; i < (k + 1) * hop; i++) {
        lp += kLp * (data[i] - lp);
        a += lp * lp;
        const d = data[i] - data[i - 1];
        b += d * d;
      }
      A[k] = Math.sqrt(a / hop);
      B[k] = Math.sqrt(b / hop);
    }
    let pa = 0, pb = 0;
    for (let k = 0; k < n; k++) (pa = Math.max(pa, A[k])), (pb = Math.max(pb, B[k]));
    if (!(pa > 0 || pb > 0)) return [0];
    const S = new Float32Array(n);
    for (let k = 1; k < n; k++) {
      let ma = 0, mb = 0;
      const k0 = Math.max(0, k - 6);
      for (let j = k0; j < k; j++) (ma += A[j]), (mb += B[j]);
      ma /= k - k0;
      mb /= k - k0;
      const sa = Math.log((A[k] + pa * 0.01) / (ma + pa * 0.01));
      const sb = Math.log((B[k] + pb * 0.01) / (mb + pb * 0.01));
      S[k] = Math.max(0, sa) + Math.max(0, sb);
    }
    const th = 0.3 + 1.1 * clamp(seuil, 0, 1);
    const gap = Math.round((0.06 * sr) / hop);
    let hits = [];
    let last = -Infinity;
    for (let k = 1; k < n - 1; k++) {
      if (S[k] > th && S[k] >= S[k - 1] && S[k] >= S[k + 1] && k - last >= gap) {
        hits.push({ t: ((k - 0.5) * hop) / sr, s: S[k] }); // un peu avant la fenêtre : le début du coup est gardé
        last = k;
      }
    }
    if (hits.length > max) hits = hits.sort((a, b) => b.s - a.s).slice(0, max).sort((a, b) => a.t - b.t);
    const times = hits.map((x) => Math.round(x.t * 10000) / 10000);
    if (!times.length || times[0] > 0.03) times.unshift(0);
    else times[0] = 0;
    return times.slice(0, max);
  }
  /** Débuts des tranches d'une découpe (pure) : dur (s), bars, beats (temps par mesure), data/sr pour « attaques ». */
  function chopTimes(chop, { dur, bars = 1, beats = 4, data = null, sr = 44100 } = {}) {
    const c = chop || { how: 'egales', n: 16 };
    if (c.how === 'attaques' && data) return detectOnsets(data, sr, c.seuil ?? 0.5);
    if (c.how === 'doigt') return [0]; // les traits posés au doigt sont dans slices
    const n = c.how === 'temps' ? Math.min(MAX_PADS, Math.round((bars * beats * (c.div || 8)) / 4)) : c.n || 16;
    return Array.from({ length: n }, (_, i) => Math.round(((i * dur) / n) * 10000) / 10000);
  }
  /* ---------- découpe Au doigt (pure) ---------- */
  const r4 = (x) => Math.round(x * 10000) / 10000;
  /** Ajoute ou ôte un trait sans doublon (2 cl d'écart au moins), trié, 16 au plus. */
  function tidySlices(list, dur) {
    const out = [];
    list
      .filter((x) => Number.isFinite(x) && x >= 0 && x < dur)
      .map(r4)
      .sort((a, b) => a - b)
      .forEach((x) => (!out.length || x - out[out.length - 1] >= 0.02) && out.push(x));
    return out.slice(0, TAP_MAX);
  }
  /**
   * Recale un temps tapé (s) : sur la grille (snap 16 ou 8 : double croche, croche) d'une boucle de `bars` mesures,
   * ou, libre, sur l'attaque la plus proche (onsets) à `tol` près. Un temps tout au bout du son revient au début.
   */
  function snapTap(t, { dur, snap = 0, onsets = null, bars = 1, beats = 4, tol = 0.03 } = {}) {
    let v = Math.max(0, Math.min(dur, t));
    if (snap) {
      const n = Math.max(1, Math.round((bars * beats * snap) / 4));
      v = (Math.round((v / dur) * n) / n) * dur;
    } else if (onsets && onsets.length) {
      const near = onsets.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
      if (Math.abs(near - v) <= tol) v = near;
    }
    return dur - v < 0.02 ? 0 : r4(v);
  }
  /** Ajoute le trait tapé au temps t (s) : nouvelle liste (inchangée si déjà 16 traits ou trait trop proche). */
  function tapSlice(slices, t, o) {
    const sl = slices && slices.length ? slices : [0];
    if (sl.length >= TAP_MAX) return sl.slice();
    return tidySlices([...sl, snapTap(t, o)], o.dur);
  }
  /** Déplace le trait i au temps t (s), ou l'ôte (t null) ; le premier trait reste au début s'il est seul. */
  function moveSlice(slices, i, t, dur) {
    const sl = slices.slice();
    if (t == null) sl.splice(i, 1);
    else sl[i] = t;
    const out = tidySlices(sl, dur);
    return out.length ? out : [0];
  }

  /** Tranche i : { start, end } (s), d'après les débuts et la durée du son. */
  const sliceSpan = (slices, i, dur) => ({ start: slices[i], end: i + 1 < slices.length ? slices[i + 1] : dur });
  /**
   * Motif « D'origine » (pure) : chaque tranche sur le pas où elle tombe dans la boucle (notes 36, 37…), longue
   * jusqu'à la suivante. Renvoie des événements de la Grille { step, len, notes, vel }.
   */
  function originalPattern(slices, dur, steps) {
    const sps = dur / steps; // secondes du son par pas
    return slices
      .map((t, i) => {
        const step = Math.round(t / sps);
        const end = i + 1 < slices.length ? Math.round(slices[i + 1] / sps) : steps;
        return { step, len: Math.max(1, end - step), notes: [PAD_NOTE + i], vel: 0.9 };
      })
      .filter((e, i, a) => e.step < steps && (i === 0 || e.step > a[i - 1].step))
      .map((e) => ({ ...e, len: Math.min(e.len, steps - e.step) }));
  }
  const padOfNote = (midi) => midi - PAD_NOTE;

  /** Pas de la grille occupés par une boucle de `bars` mesures. */
  const loopSteps = (project, bars) => Math.max(1, bars * SS.stepsPerBar(project));

  /**
   * Étirer : ce que joue le pas `pos` de la boucle (pure). srcStep : secondes du son par pas ; sd : durée d'un pas à la
   * lecture. Renvoie des morceaux [{ at (s depuis le pas), off (s dans le son), len (s) }] : la tranche, puis, si le
   * pas est plus long que la tranche, des reprises de sa seconde moitié.
   */
  function slicePlan(pos, srcStep, sd, rate = 1) {
    const off = pos * srcStep;
    const real = srcStep / rate; // durée de la tranche jouée à la vitesse `rate` (transposition)
    if (real >= sd) return [{ at: 0, off, len: sd }];
    const parts = [{ at: 0, off, len: real }];
    const tl = real / 2;
    let at = real;
    while (at < sd - 0.001 && parts.length < 16) {
      const len = Math.min(tl, sd - at);
      parts.push({ at, off: off + srcStep - tl * rate, len });
      at += len;
    }
    return parts;
  }

  /**
   * Étirement sans changer la hauteur (WSOLA, pure) : chs = canaux (Float32Array), alpha = durée voulue / durée.
   * Fenêtres de Hann de N échantillons posées tous les N/2 en sortie ; chacune est prise dans le son près de sa place
   * nominale, au décalage (± N/8) qui prolonge le mieux la fenêtre précédente (corrélation sur un signal réduit) :
   * pas de grain ni de déphasage. Générateur : rend la main toutes les `chunk` fenêtres (calcul étalé pendant la
   * lecture) ; la valeur finale est la liste des canaux étirés.
   */
  function* wsolaGen(chs, alpha, { N = 2048, chunk = 24 } = {}) {
    const len = chs[0].length;
    const outLen = Math.max(1, Math.round(len * alpha));
    const out = chs.map(() => new Float32Array(outLen + N));
    const Hs = N / 2;
    const Ha = Hs / alpha;
    const tol = N / 8; // ± 5,8 ms à 44,1 kHz : les attaques restent à leur place
    const win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
    // signal de recherche : la somme des canaux
    const mono = new Float32Array(len);
    chs.forEach((c) => {
      for (let i = 0; i < len; i++) mono[i] += c[i];
    });
    const at = (i) => (i >= 0 && i < len ? mono[i] : 0);
    let prev = 0; // début (dans le son) de la fenêtre précédente
    const frames = Math.ceil(outLen / Hs) + 1;
    for (let k = 0; k < frames; k++) {
      const nominal = Math.round(k * Ha);
      let pos = nominal;
      if (k > 0) {
        const nat = prev + Hs; // ce qui suivrait naturellement la fenêtre précédente
        let best = -Infinity;
        for (let d = -tol; d <= tol; d += 4) {
          const c0 = nominal + d;
          let sum = 0;
          for (let i = 0; i < Hs; i += 8) sum += at(nat + i) * at(c0 + i);
          if (sum > best) (best = sum), (pos = c0);
        }
        // affinage autour du meilleur
        const p0 = pos;
        for (let d = -3; d <= 3; d++) {
          if (!d) continue;
          let sum = 0;
          for (let i = 0; i < Hs; i += 2) sum += at(nat + i) * at(p0 + d + i);
          let ref = 0;
          for (let i = 0; i < Hs; i += 2) ref += at(nat + i) * at(pos + i);
          if (sum > ref) pos = p0 + d;
        }
      }
      const o = k * Hs;
      for (let c = 0; c < chs.length; c++) {
        const src = chs[c], dst = out[c];
        for (let i = 0; i < N; i++) {
          const j = pos + i;
          if (j >= 0 && j < len && o + i < dst.length) dst[o + i] += src[j] * win[i];
        }
      }
      prev = pos;
      if (chunk && k % chunk === chunk - 1) yield k / frames;
    }
    return out.map((d) => d.subarray(0, outLen));
  }
  /** WSOLA d'un seul tenant (tests, rendu hors temps réel). */
  function wsola(chs, alpha, opts) {
    const g = wsolaGen(chs, alpha, { ...opts, chunk: 0 });
    let r = g.next();
    while (!r.done) r = g.next();
    return r.value;
  }

  /* ================================================================== */
  /* Moteur                                                              */
  /* ================================================================== */
  const banks = new WeakMap(); // ctx -> { raw: Map, loading: Map, made: Map }
  const bank = (ctx) => {
    let b = banks.get(ctx);
    if (!b) banks.set(ctx, (b = { raw: new Map(), loading: new Map(), made: new Map() }));
    return b;
  };
  const srcKey = (src) => (src.lib === 'depart' ? 'd:' + src.id : 'u:' + src.key);
  async function fetchBytes(src) {
    if (src.lib === 'depart') {
      const x = departList().find((s) => s.id === src.id);
      if (!x) return null;
      const r = await fetch(BASE + x.fichier);
      if (!r.ok) throw new Error('son introuvable : ' + x.fichier);
      return r.arrayBuffer();
    }
    return SS.userSamples.get(src.key);
  }
  /** Son brut déjà chargé : AudioBuffer, null (introuvable), undefined (pas encore cherché). */
  const loaded = (ctx, src) => (src ? bank(ctx).raw.get(srcKey(src)) : undefined);
  /** Charge (une fois) le son brut ; null si introuvable. */
  function loadRaw(ctx, src) {
    const b = bank(ctx);
    const k = srcKey(src);
    if (b.raw.has(k)) return Promise.resolve(b.raw.get(k));
    if (!b.loading.has(k))
      b.loading.set(
        k,
        (async () => {
          try {
            const ab = await fetchBytes(src);
            const buf = ab ? await ctx.decodeAudioData(ab.slice(0)) : null;
            b.raw.set(k, buf);
            return buf;
          } catch (e) {
            console.warn(e);
            b.raw.set(k, null);
            return null;
          } finally {
            b.loading.delete(k);
          }
        })()
      );
    return b.loading.get(k);
  }
  /** Son prêt à jouer (à l'envers, normalisé) ; null tant qu'il n'est pas chargé. */
  function bufferFor(ctx, S) {
    if (!S.src) return null;
    const b = bank(ctx);
    const k = srcKey(S.src);
    const raw = b.raw.get(k);
    if (!raw) {
      if (raw === undefined) loadRaw(ctx, S.src);
      return null;
    }
    if (!S.rev && !S.norm) return raw;
    const mk = `${k}|${S.rev ? 'r' : ''}${S.norm ? 'n' : ''}`;
    if (b.made.has(mk)) return b.made.get(mk);
    const out = ctx.createBuffer(raw.numberOfChannels, raw.length, raw.sampleRate);
    let peak = 0;
    for (let c = 0; c < raw.numberOfChannels; c++) {
      const d = raw.getChannelData(c);
      for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    }
    const g = S.norm && peak > 0 ? 0.89 / peak : 1;
    for (let c = 0; c < raw.numberOfChannels; c++) {
      const d = raw.getChannelData(c);
      const o = out.getChannelData(c);
      const n = d.length;
      for (let i = 0; i < n; i++) o[i] = d[S.rev ? n - 1 - i : i] * g;
    }
    b.made.set(mk, out);
    return out;
  }
  /** Le fichier du son d'une piste, ou null (son importé : il est dans le navigateur). */
  function fileOf(track) {
    const { src } = settings(track);
    const x = src && src.lib === 'depart' && departList().find((s) => s.id === src.id);
    return x ? BASE + x.fichier : null;
  }
  /** Préchargement (js/audio.js prepareTrack). */
  async function prepare(ctx, track) {
    const S = settings(track);
    if (!S.src) return;
    await loadRaw(ctx, S.src);
    bufferFor(ctx, S);
  }

  // sortie de chaque piste : gain -> (filtre DJ, seulement s'il est réglé) -> tranche de la piste
  const outs = new Map(); // trackId -> { ctx, dest, g, lp, hp, dj }
  function outFor(ctx, track, dest, dj) {
    let o = outs.get(track.id);
    if (o && (o.ctx !== ctx || o.dest !== dest)) {
      o.g.disconnect();
      o = null;
    }
    if (!o) {
      o = { ctx, dest, g: ctx.createGain(), lp: null, hp: null, dj: null };
      outs.set(track.id, o);
    }
    const v = dj || 0;
    if (o.dj !== (v ? 'on' : 'off')) {
      o.g.disconnect();
      if (o.lp) o.lp.disconnect(), o.hp.disconnect();
      if (v) {
        if (!o.lp) {
          o.lp = ctx.createBiquadFilter();
          o.hp = ctx.createBiquadFilter();
          o.lp.type = 'lowpass';
          o.hp.type = 'highpass';
          o.lp.Q.value = o.hp.Q.value = 0.9;
        }
        o.g.connect(o.lp).connect(o.hp).connect(dest);
      } else {
        o.g.connect(dest);
        o.lp = o.hp = null; // un module éteint est débranché, pas seulement mis à zéro
      }
      o.dj = v ? 'on' : 'off';
    }
    if (v) {
      const f = SS.autoFilterHz(v);
      const t = ctx.currentTime;
      o.lp.frequency.setTargetAtTime(Math.min(ctx.sampleRate / 2 - 100, f.lp), t, 0.02);
      o.hp.frequency.setTargetAtTime(f.hp, t, 0.02);
    }
    return o.g;
  }

  const lives = new Map(); // trackId -> { src, g, key, loopStart } : boucle jouée d'un seul tenant
  const slices = new Map(); // trackId -> [{ src, end }] : tranches programmées (pour tout couper à l'arrêt)
  function stopLive(id, at) {
    const lv = lives.get(id);
    if (!lv) return;
    lives.delete(id);
    try {
      const t = Math.max(at, lv.g.context.currentTime);
      lv.g.gain.cancelScheduledValues(t);
      lv.g.gain.setTargetAtTime(0, t, 0.005);
      lv.src.stop(t + 0.05);
    } catch (e) {
      /* déjà arrêtée */
    }
  }
  function playPart(ctx, buf, out, t, off, len, id, fadeIn, rate = 1) {
    if (off >= buf.duration || len <= 0) return;
    const now = ctx.currentTime;
    if (t + len <= now) return;
    if (t < now) {
      off += (now - t) * rate;
      len -= now - t;
      t = now;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const end = t + len + FADE;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + (fadeIn ? 0.0015 : 0.0005)); // attaque de la tranche gardée ; la précédente s'efface en FADE
    g.gain.setValueAtTime(1, t + len);
    g.gain.linearRampToValueAtTime(0, end);
    src.playbackRate.value = rate;
    src.connect(g).connect(out);
    src.start(t, off, (len + FADE) * rate);
    src.onended = () => g.disconnect();
    let l = slices.get(id);
    if (!l) slices.set(id, (l = []));
    const keep = l.filter((x) => x.end > now);
    keep.push({ src, end });
    slices.set(id, keep);
  }

  // sons étirés (Étirer), par contexte : clé (son, réglages, durée voulue) -> AudioBuffer | 'calcul'
  const stretched = new WeakMap();
  function stretchedFor(ctx, S, buf, seconds) {
    let m = stretched.get(ctx);
    if (!m) stretched.set(ctx, (m = new Map()));
    const key = `${srcKey(S.src)}|${S.rev ? 'r' : ''}${S.norm ? 'n' : ''}|${seconds.toFixed(3)}`;
    const v = m.get(key);
    if (v && v !== 'calcul') return v;
    if (v === 'calcul') return null;
    const chs = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const alpha = seconds / buf.duration;
    const finish = (data) => {
      const out = ctx.createBuffer(data.length, data[0].length, buf.sampleRate);
      data.forEach((d, c) => out.getChannelData(c).set(d));
      if (m.size > 12) m.delete(m.keys().next().value); // quelques tempos gardés, pas plus
      m.set(key, out);
      return out;
    };
    // rendu hors temps réel (export, Figer) : calcul tout de suite, le temps ne presse pas
    if (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext) return finish(wsola(chs, alpha));
    m.set(key, 'calcul');
    const g = wsolaGen(chs, alpha);
    const run = () => {
      const t0 = performance.now();
      let r = g.next();
      while (!r.done && performance.now() - t0 < 8) r = g.next();
      if (r.done) finish(r.value);
      else setTimeout(run, 0);
    };
    setTimeout(run, 0);
    return null;
  }

  /**
   * Programme ce qui tombe dans un pas (js/audio.js scheduleStep). pos : pas depuis le début du bloc (Chanson) ou de
   * la lecture (Scène) ; time : heure du pas sur la grille (sans swing) ; sd : durée d'un pas ; dest : tranche.
   */
  /* ---------- pads d'effets : effet tenu à la main (remplace l'effet enregistré), enregistrement ---------- */
  const fxLive = new Map(); // trackId -> { id, from (pas de départ, posé au premier pas joué), rec }
  let onRecord = null; // (track, step, id) : écrit l'effet tenu (scène en boucle seulement)
  function fxHold(trackId, id, { rec = false } = {}) {
    if (id) fxLive.set(trackId, { id, from: null, rec });
    else fxLive.delete(trackId);
  }
  const fxHeld = (trackId) => (fxLive.get(trackId) || {}).id || null;
  /** Joue un morceau du son avec ses effets : vitesse qui glisse, sens, filtre, coupures. */
  function playFx(ctx, buf, out, t, off, dur, id, { rate = 1, rateTo = null, rev = false, lp = 0, gate = 0 } = {}) {
    const now = ctx.currentTime;
    if (t + dur <= now) return;
    const b = rev ? reversed(ctx, buf) : buf;
    if (rev) off = Math.max(0, buf.duration - off);
    if (off >= b.duration - 0.002) return;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.setValueAtTime(rate, t);
    if (rateTo != null) src.playbackRate.exponentialRampToValueAtTime(Math.max(0.01, rateTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.0015);
    if (gate > 0) {
      // coupure rythmée : la moitié de chaque période
      for (let x = gate / 2; x < dur - 0.004; x += gate) {
        g.gain.setValueAtTime(1, t + x - 0.002);
        g.gain.linearRampToValueAtTime(0, t + x);
        g.gain.setValueAtTime(0, t + x + gate / 2 - 0.002);
        g.gain.linearRampToValueAtTime(1, Math.min(t + dur, t + x + gate / 2));
      }
    }
    g.gain.setValueAtTime(1, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + FADE);
    let f = null;
    if (lp) {
      f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      f.Q.value = 7;
      src.connect(f).connect(g);
    } else src.connect(g);
    g.connect(out);
    src.start(t, off);
    src.stop(t + dur + FADE + 0.01);
    src.onended = () => {
      g.disconnect();
      if (f) f.disconnect();
    };
    let l = slices.get(id);
    if (!l) slices.set(id, (l = []));
    const keep = l.filter((x) => x.end > now);
    keep.push({ src, end: t + dur + FADE });
    slices.set(id, keep);
  }
  /** Un pas de la boucle sous un effet : k = pas depuis le début de l'effet, p0 = position de la boucle à ce début. */
  function fxStep(ctx, buf, out, track, fx, k, p, p0, time, sd, srcStep, pr, len) {
    const o = (q) => (((q % len) + len) % len) * srcStep; // position du pas q dans le son (s)
    const id = track.id;
    switch (fx.id) {
      case 'begaie':
        return playFx(ctx, buf, out, time, o(p0), sd, id, { rate: pr });
      case 'begaie8':
        if (k % 2 === 0) playFx(ctx, buf, out, time, o(p0), 2 * sd, id, { rate: pr });
        return;
      case 'envers':
        return playFx(ctx, buf, out, time, o(p) + srcStep, sd, id, { rate: pr, rev: true });
      case 'scratch':
        // aller-retour du disque : en avant puis en arrière, la main qui freine
        return k % 2 === 0 ? playFx(ctx, buf, out, time, o(p0), sd, id, { rate: 1.7 * pr, rateTo: 0.35 * pr }) : playFx(ctx, buf, out, time, o(p0) + 0.6 * srcStep, sd, id, { rate: 1.7 * pr, rateTo: 0.35 * pr, rev: true });
      case 'coupure':
        return playFx(ctx, buf, out, time, o(p), sd, id, { rate: pr, gate: sd / 2 });
      case 'filtre':
        return playFx(ctx, buf, out, time, o(p), sd, id, { rate: pr, lp: 700 });
      case 'arret':
        // arrêt de bande : la vitesse tombe sur toute la durée de l'effet
        if (k === 0) playFx(ctx, buf, out, time, o(p0), Math.max(2, fx.len) * sd, id, { rate: pr, rateTo: 0.03 * pr });
        return;
      default:
        return; // silence
    }
  }

  function step({ ctx, project, track, pos, time, sd, dest, at = null, rec = false }) {
    const S = settings(track);
    const buf = bufferFor(ctx, S);
    if (!buf) return;
    const L = loopSteps(project, S.bars);
    const p = ((pos % L) + L) % L;
    const out = outFor(ctx, track, dest, S.dj);
    const srcStep = buf.duration / L;
    // pads d'effets : l'effet tenu à la main, sinon celui enregistré à ce pas
    const held = fxLive.get(track.id);
    let fx = null;
    if (held) {
      if (held.from == null) (held.from = pos), (held.p0 = p);
      fx = { id: held.id, from: held.from, len: Infinity, p0: held.p0, k: pos - held.from };
      if (held.rec && rec && at != null && onRecord) onRecord(track, at, held.id);
    } else if (at != null) {
      const f = fxAt(track.events, at);
      if (f) fx = { ...f, k: at - f.from, p0: p - (at - f.from) };
    }
    if (fx) {
      stopLive(track.id, time);
      fxStep(ctx, buf, out, track, fx, fx.k, p, fx.p0, time, sd, srcStep, Math.pow(2, (S.pitch || 0) / 12), L);
      return;
    }
    let mode = S.warp;
    const pr = Math.pow(2, (S.pitch || 0) / 12); // transposition : vitesse de lecture, durée gardée par l'étirement
    let play = buf;
    let rate = mode === 'platine' ? srcStep / sd : mode === 'off' ? pr : 1;
    if ((mode === 'stretch' || mode === 'beats') && !S.pitch && Math.abs(srcStep / sd - 1) < 0.003) mode = 'platine'; // tempo d'origine : d'un seul tenant
    else if (mode === 'stretch') {
      // le son étiré à la longueur de la boucle (× la transposition), joué d'un seul tenant ; Rythmique en attendant
      const st = stretchedFor(ctx, S, buf, L * sd * pr);
      if (st) (play = st), (rate = pr), (mode = 'stretched');
      else mode = 'beats';
    }
    if (mode === 'beats') {
      stopLive(track.id, time);
      slicePlan(p, srcStep, sd, pr).forEach((x, i) => playPart(ctx, buf, out, time + x.at, x.off, x.len, track.id, i > 0 || p > 0, pr));
      return;
    }
    if (mode === 'platine') rate = srcStep / sd;
    const loopStart = time - p * sd;
    const key = `${srcKey(S.src)}|${S.rev}|${S.norm}|${mode}|${rate.toFixed(4)}|${S.bars}|${play.length}`;
    const lv = lives.get(track.id);
    if (lv && lv.key === key && Math.abs(lv.loopStart - loopStart) < sd / 2) return;
    if (lv) stopLive(track.id, time);
    const off = p * sd * rate;
    if (off >= play.duration - 0.005) return; // Sans : le son est fini avant la fin de la boucle
    const now = ctx.currentTime;
    const t = Math.max(time, now);
    const src = ctx.createBufferSource();
    src.buffer = play;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    const end = loopStart + L * sd;
    g.gain.setValueAtTime(p > 0 ? 0 : 1, t);
    if (p > 0) g.gain.linearRampToValueAtTime(1, t + FADE);
    g.gain.setValueAtTime(1, Math.max(t, end - FADE));
    g.gain.linearRampToValueAtTime(0, Math.max(t + FADE, end));
    src.connect(g).connect(out);
    src.start(t, off + (t - time) * rate);
    src.stop(Math.max(t + FADE, end) + 0.01);
    src.onended = () => g.disconnect();
    lives.set(track.id, { src, g, key, loopStart });
  }
  /** Arrêt de la lecture : tout se tait. */
  function stopAll() {
    fxLive.clear();
    [...lives.keys()].forEach((id) => stopLive(id, 0));
    slices.forEach((l) => l.forEach((x) => {
      try {
        x.src.stop();
      } catch (e) {
        /* déjà finie */
      }
    }));
    slices.clear();
  }
  /** Piste retirée : sa sortie est débranchée. */
  function remove(id) {
    stopLive(id, 0);
    (slices.get(id) || []).forEach((x) => {
      try {
        x.src.stop();
      } catch (e) {
        /* déjà finie */
      }
    });
    slices.delete(id);
    const o = outs.get(id);
    if (o) {
      o.g.disconnect();
      if (o.lp) o.lp.disconnect(), o.hp.disconnect();
      outs.delete(id);
    }
  }
  /* ---------- mode Tranches : une tranche par pad, jouée par les notes de la piste ---------- */
  const sliceCache = new WeakMap(); // AudioBuffer -> Map(découpe -> débuts)
  /** Débuts des tranches de la piste : ceux enregistrés, sinon calculés d'après sa découpe (16 parts égales par défaut). */
  function slicesOf(ctx, S) {
    if (S.slices && S.slices.length) return S.slices;
    const buf = bufferFor(ctx, S);
    if (!buf) return null;
    const chop = S.chop || { how: 'attaques', seuil: 0.5 };
    const k = JSON.stringify(chop) + '|' + S.bars;
    let m = sliceCache.get(buf);
    if (!m) sliceCache.set(buf, (m = new Map()));
    if (!m.has(k)) {
      const info = S.info || {};
      m.set(k, chopTimes(chop, { dur: buf.duration, bars: S.bars, beats: info.beats || 4, data: chop.how === 'attaques' ? buf.getChannelData(0) : null, sr: buf.sampleRate }));
    }
    return m.get(k);
  }
  const choke = new Map(); // trackId|groupe -> { src, g } : la dernière tranche jouée du groupe de coupure
  /**
   * Joue le pad d'une note (PAD_NOTE = pad 1) : sa tranche entière (« one shot »), à sa hauteur, son volume, dans son
   * sens ; un pad d'un groupe de coupure coupe le pad du même groupe qui sonne encore (charleston ouvert / fermé).
   */
  function hit(ctx, track, midi, time, dur, vel, out) {
    const S = settings(track);
    const buf = bufferFor(ctx, S);
    if (!buf) return prepare(ctx, track);
    const sl = slicesOf(ctx, S);
    const i = padOfNote(midi);
    if (!sl || i < 0 || i >= MAX_PADS) return;
    const pad = (S.pads && S.pads[i]) || {};
    const si = pad.slice ?? i; // une copie (16 niveaux) joue la tranche d'un autre pad
    if (si >= sl.length) return;
    const { start, end } = sliceSpan(sl, si, buf.duration);
    const len = Math.max(0.005, end - start);
    const rate = Math.pow(2, (pad.tune || 0) / 12);
    const now = ctx.currentTime;
    const t = Math.max(time, now);
    const src = ctx.createBufferSource();
    src.buffer = pad.rev ? reversed(ctx, buf) : buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    const lvl = (pad.vol ?? 1) * Math.max(0.05, Math.min(1, vel));
    const real = len / rate;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lvl, t + 0.001);
    g.gain.setValueAtTime(lvl, t + Math.max(0.002, real - FADE));
    g.gain.linearRampToValueAtTime(0, t + real);
    let lp = null;
    if (pad.lp) {
      lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = pad.lp;
      lp.Q.value = 1.2;
      src.connect(lp).connect(g);
    } else src.connect(g);
    g.connect(out);
    src.start(t, pad.rev ? buf.duration - end : start, len + 0.002);
    src.onended = () => {
      g.disconnect();
      if (lp) lp.disconnect();
    };
    if (pad.cut) {
      const key = track.id + '|' + pad.cut;
      const prev = choke.get(key);
      if (prev && prev.src !== src) {
        try {
          prev.g.gain.cancelScheduledValues(t);
          prev.g.gain.setTargetAtTime(0, t, 0.004);
          prev.src.stop(t + 0.03);
        } catch (e) {
          /* déjà finie */
        }
      }
      choke.set(key, { src, g });
    }
    let l = slices.get(track.id);
    if (!l) slices.set(track.id, (l = []));
    if (l.length > 64) slices.set(track.id, (l = l.filter((x) => x.end > now)));
    l.push({ src, end: t + real });
  }
  /* ---------- mode Instrument : le son joué à toutes les hauteurs (Keygroup de la MPC) ---------- */
  /**
   * Joue le son à la hauteur de la note (la note d'origine le joue tel quel ; une octave plus haut : deux fois plus
   * vite). Tenue : le son s'arrête avec la note (relâchement court) ; Entier : il va jusqu'au bout.
   */
  function play(ctx, track, midi, time, dur, vel, out) {
    const S = settings(track);
    const base = bufferFor(ctx, S);
    if (!base) return prepare(ctx, track);
    const buf = base;
    const rate = Math.pow(2, (midi - S.root) / 12);
    const t = Math.max(time, ctx.currentTime);
    const full = buf.duration / rate;
    const real = S.jeu === 'entier' ? full : Math.min(full, Math.max(0.02, dur) + RELEASE);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    const lvl = Math.max(0.05, Math.min(1, vel));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lvl, t + 0.002);
    if (real < full) {
      g.gain.setValueAtTime(lvl, t + Math.max(0.003, real - RELEASE));
      g.gain.setTargetAtTime(0, t + Math.max(0.003, real - RELEASE), RELEASE / 4);
    } else {
      g.gain.setValueAtTime(lvl, t + Math.max(0.003, real - FADE));
      g.gain.linearRampToValueAtTime(0, t + real);
    }
    src.connect(g).connect(out);
    src.start(t, 0);
    src.stop(t + real + 0.01);
    src.onended = () => g.disconnect();
    let l = slices.get(track.id);
    if (!l) slices.set(track.id, (l = []));
    const now = ctx.currentTime;
    if (l.length > 64) slices.set(track.id, (l = l.filter((x) => x.end > now)));
    const v = { src, g, end: t + real, lvl, entier: S.jeu === 'entier' };
    l.push(v);
    return v;
  }
  /** Note tenue relâchée (pad du mode Instrument) : le son s'éteint, sauf en jeu Entier. */
  function release(v, at) {
    if (!v || v.entier || at >= v.end) return;
    try {
      v.g.gain.cancelScheduledValues(at);
      v.g.gain.setValueAtTime(v.lvl, at);
      v.g.gain.setTargetAtTime(0, at, RELEASE / 4);
      v.src.stop(at + RELEASE + 0.02);
    } catch (e) {
      /* déjà finie */
    }
  }
  const modeOf = (t) => (t && t.sampler && (t.sampler.mode === 'tranches' || t.sampler.mode === 'instrument') ? t.sampler.mode : 'boucle');
  const revCache = new WeakMap();
  function reversed(ctx, buf) {
    if (revCache.has(buf)) return revCache.get(buf);
    const out = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c), o = out.getChannelData(c), n = d.length;
      for (let i = 0; i < n; i++) o[i] = d[n - 1 - i];
    }
    revCache.set(buf, out);
    return out;
  }

  /** Bouton Écouter de la piste : le début de la boucle, tel quel. */
  function note(ctx, track, time, dur, out, midi = null, vel = 0.9) {
    const m = modeOf(track);
    if (m === 'tranches' && midi != null) return hit(ctx, track, midi, time, dur, vel, out);
    if (m === 'instrument' && midi != null) return play(ctx, track, midi, time, dur, vel, out);
    const S = settings(track);
    const buf = bufferFor(ctx, S);
    if (!buf) return prepare(ctx, track);
    playPart(ctx, buf, out, time, 0, Math.min(buf.duration, Math.max(dur, 2)), track.id, false);
  }

  /* ---------- écoute dans « Mes sons » (hors lecture, droit à la sortie) ---------- */
  let audition = null;
  /** Écoute brute d'un son ; loop : en boucle jusqu'à stopListen(). */
  async function listen(src, { onEnd, loop = false, from = 0, to = null } = {}) {
    stopListen();
    const ctx = SS.audio.ensureCtx();
    const buf = await loadRaw(ctx, src);
    if (!buf) return false;
    // from..to (s) : seulement ce morceau (Rogner)
    const a = clamp(from || 0, 0, buf.duration), b = to == null ? buf.duration : clamp(to, a + 0.001, buf.duration);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = !!loop;
    if (loop) (s.loopStart = a), (s.loopEnd = b);
    const g = ctx.createGain();
    g.gain.value = 0.8;
    s.connect(g).connect(ctx.destination);
    if (loop) s.start(0, a);
    else s.start(0, a, b - a);
    const me = { s, g, ctx, t0: ctx.currentTime, dur: buf.duration, loop: !!loop, a, len: b - a };
    audition = me;
    s.onended = () => {
      g.disconnect();
      if (audition === me) audition = null;
      onEnd && onEnd();
    };
    return true;
  }
  /** Où en est l'écoute : 0..1 dans le son (la boucle repart à 0), ou null si rien ne joue. */
  function listenAt() {
    const a = audition;
    if (!a || !(a.dur > 0) || !(a.len > 0)) return null;
    const t = a.ctx.currentTime - a.t0;
    return (a.a + (a.loop ? t % a.len : Math.min(a.len, t))) / a.dur;
  }
  function stopListen() {
    if (!audition) return;
    try {
      audition.s.stop();
    } catch (e) {
      /* finie */
    }
    audition = null;
  }

  /* ---------- import ---------- */
  const AUDIO_RX = /\.(wav|wave|mp3|m4a|aac|ogg|oga|opus|flac|aif|aiff|webm)$/i;
  const VIDEO_RX = /\.(mp4|m4v|mov|3gp|mkv)$/i;
  /** Une vidéo (enregistrement d'écran du téléphone…) : on n'en garde que le son. */
  const isVideoFile = (f) => !!f && (VIDEO_RX.test(f.name || '') || /^video\//.test(f.type || ''));
  const isAudioFile = (f) => !!f && (AUDIO_RX.test(f.name || '') || /^audio\//.test(f.type || '') || isVideoFile(f));
  const VIDEO_MAX = 300; // s : son gardé d'une vidéo (5 min), en WAV dans Mes sons
  /**
   * Importe un fichier audio dans « Mes sons » (rangé dans le navigateur) : { src, dur }. extra : { bars, bpm } d'une
   * boucle (rééchantillonnage), ou { coup: true } pour un coup (tranche devenue son).
   */
  async function importFile(file, extra = {}) {
    const ab = await file.arrayBuffer();
    const ctx = SS.audio.ensureCtx();
    const buf = await ctx.decodeAudioData(ab.slice(0));
    if (/^video\//.test(file.type || '') || VIDEO_RX.test(file.name || '')) {
      // vidéo : seul son son est rangé (WAV), pas l'image ; 5 minutes au plus
      const n = Math.min(buf.length, Math.round(VIDEO_MAX * buf.sampleRate));
      const L = buf.getChannelData(0).slice(0, n), R = (buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0)).slice(0, n);
      const base = String(file.name || 'Vidéo').replace(/\.[a-z0-9]{2,5}$/i, '');
      const out = await importFile(wavFile(L, R, buf.sampleRate, `${base} (son)`), extra);
      return { ...out, video: true, cut: n < buf.length };
    }
    const key = await SS.userSamples.put(ab);
    bank(ctx).raw.set('u:' + key, buf);
    const dur = Math.round(buf.duration * 1000) / 1000;
    const name = String(file.name || 'Son importé').slice(0, 80);
    const more = {};
    if (Number.isInteger(extra.bars) && extra.bars > 0) more.bars = extra.bars;
    if (extra.bpm > 0) more.bpm = Math.round(extra.bpm * 10) / 10;
    if (extra.coup) more.coup = true;
    if (extra.kit) Object.assign(more, { coup: true, kit: extra.kit }); // un kit (js/samplerkit.js) : un coup par tranche
    saveUserList([{ key, name, dur, date: Date.now(), ...more }, ...userList().filter((x) => x.key !== key)]);
    return { src: { lib: 'user', key, name }, dur };
  }
  /* ---------- Rééchantillonner, tranches en sons, micro ---------- */
  const wavFile = (l, r, sr, name) => new File([SS.render.encodeWav(l, r, sr, 16)], name.replace(/[\\/:*?"<>|]/g, '-').slice(0, 76) + '.wav', { type: 'audio/wav' });
  /**
   * Rééchantillonner (Resample de la MPC) : la piste seule, telle qu'on l'entend dans la scène en cours (motif, Warp,
   * effets, filtre, effets de la tranche), une fois, devient un son de « Mes sons », calé sur le nombre de mesures de la
   * scène. -> { src, dur, bars }.
   */
  async function resample(project, track, name) {
    const sc = (project.scenes || []).find((x) => x.id === project.current);
    const plan = SS.freeze.prepare(project, track, [{ scene: project.current, repeat: 1 }]);
    const sr = 44100;
    const R = await SS.render.renderOnce(plan.json, { seconds: plan.seconds, sampleRate: sr, seed: 1 });
    const [at, secs] = plan.offs[0];
    const from = Math.round(at * sr), to = Math.min(R.left.length, from + Math.round(secs * sr));
    const l = R.left.slice(from, to), r = R.right.slice(from, to);
    let pk = 0;
    for (let i = 0; i < l.length; i++) pk = Math.max(pk, Math.abs(l[i]), Math.abs(r[i]));
    if (pk < 1e-4) return null; // rien n'a joué
    const bars = (sc && sc.bars) || project.bars || 1;
    const out = await importFile(wavFile(l, r, sr, name), { bars, bpm: SS.tempoOf ? SS.tempoOf(project, sc) : project.tempo });
    return { ...out, bars };
  }
  /** Tranches -> nouveaux sons (Convert to new samples) : chaque tranche devient un coup de « Mes sons ». */
  async function slicesToSounds(ctx, track) {
    const S = settings(track);
    const buf = bufferFor(ctx, S);
    const sl = buf && slicesOf(ctx, S);
    if (!sl || !sl.length) return [];
    const nom = (S.info && S.info.nom) || track.name;
    const sr = buf.sampleRate;
    const L = buf.getChannelData(0), Rr = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
    const made = [];
    for (let i = 0; i < sl.length; i++) {
      const { start, end } = sliceSpan(sl, i, buf.duration);
      const a = Math.round(start * sr), b = Math.round(end * sr);
      const l = L.slice(a, b), r = Rr.slice(a, b);
      const n = Math.min(l.length, Math.round(0.004 * sr)); // petit fondu de fin
      for (let j = 0; j < n; j++) (l[l.length - 1 - j] *= j / n), (r[r.length - 1 - j] *= j / n);
      made.push(await importFile(wavFile(l, r, sr, `${nom} T${i + 1}`), { coup: true }));
    }
    return made;
  }
  /**
   * Un morceau d'un enregistrement (from secondes après son début, secs secondes, complété de silence) rangé dans
   * « Mes sons » : la prise au micro en mesures du téléphone. extra : { bars, bpm }.
   */
  async function importClip(file, from, secs, name, extra = {}) {
    const ctx = SS.audio.ensureCtx();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const sr = buf.sampleRate;
    const a = Math.max(0, Math.round(from * sr));
    const n = Math.max(1, Math.round(secs * sr));
    const L = new Float32Array(n), R = new Float32Array(n);
    const l0 = buf.getChannelData(0), r0 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : l0;
    L.set(l0.subarray(a, Math.min(l0.length, a + n)));
    R.set(r0.subarray(a, Math.min(r0.length, a + n)));
    const f = Math.min(n, Math.round(0.004 * sr)); // petits fondus aux deux bouts
    for (let j = 0; j < f; j++) {
      const g = j / f;
      L[j] *= g, R[j] *= g, L[n - 1 - j] *= g, R[n - 1 - j] *= g;
    }
    return importFile(wavFile(L, R, sr, name.replace(/\.[a-z0-9]{2,5}$/i, '')), extra);
  }
  /* ---------- Rogner : garder un morceau d'un son (début, fin) ---------- */
  /**
   * Bords du son sans les blancs (pure) : { a, b } (s), du premier au dernier échantillon au-dessus de frac × le pic
   * (5 ms de marge avant, 20 ms après). data : échantillons (mono), sr : fréquence.
   */
  function silenceBounds(data, sr, frac = 0.06) {
    let pk = 0;
    for (let i = 0; i < data.length; i++) pk = Math.max(pk, Math.abs(data[i]));
    const dur = data.length / sr;
    if (!(pk > 0)) return { a: 0, b: dur };
    const th = pk * frac;
    let a = 0, b = data.length - 1;
    while (a < b && Math.abs(data[a]) < th) a++;
    while (b > a && Math.abs(data[b]) < th) b--;
    return { a: Math.max(0, a / sr - 0.005), b: Math.min(dur, (b + 1) / sr + 0.02) };
  }
  const TRIM_MIN = 0.02; // morceau gardé le plus court (s)
  /**
   * Poignées du rognage (pure) : { a, b } bornés au son, a avant b. moved : 'a' ou 'b' (la poignée qu'on bouge) ;
   * mag : 'off', 'att' (le début se cale sur l'attaque proche, à 120 ms près ; onsets : débuts des coups, s) ou 'tps'
   * (la durée tombe sur un nombre entier de temps de beat secondes, au moins un).
   */
  function trimFit({ a, b }, { dur, moved = 'b', mag = 'off', onsets = [], beat = 0.5 } = {}) {
    a = clamp(a, 0, dur);
    b = clamp(b, 0, dur);
    if (mag === 'att' && moved === 'a') {
      let best = a, bd = 0.12;
      onsets.forEach((t) => Math.abs(t - a) < bd && ((bd = Math.abs(t - a)), (best = t)));
      a = best;
    }
    if (moved === 'a') a = Math.min(a, b - TRIM_MIN);
    else b = Math.max(b, a + TRIM_MIN);
    a = Math.max(0, a);
    b = Math.min(dur, b);
    if (mag === 'tps' && beat > 0 && dur >= beat) {
      if (a > dur - beat) a = dur - beat; // la place d'un temps au moins
      const n = Math.max(1, Math.min(Math.round((b - a) / beat), Math.floor((dur - a) / beat + 1e-6)));
      b = a + n * beat;
    }
    return { a: Math.round(a * 10000) / 10000, b: Math.round(b * 10000) / 10000 };
  }
  /** Nombre de temps du morceau a..b s'il tombe juste (à 20 ms près), sinon 0 (pure). */
  function trimBeats(a, b, beat) {
    if (!(beat > 0)) return 0;
    const n = Math.round((b - a) / beat);
    return n >= 1 && Math.abs(b - a - n * beat) < 0.02 ? n : 0;
  }
  /**
   * Rogner : le morceau from..to (s) d'un son devient un nouveau son de « Mes sons » (petits fondus aux deux bouts ;
   * l'original reste). o : { name, bars, bpm } (une boucle tombée juste), coup (un coup, pas une boucle). -> { src, dur }.
   */
  async function trimSound(src, from, to, o = {}) {
    const ctx = SS.audio.ensureCtx();
    const buf = await loadRaw(ctx, src);
    if (!buf) return null;
    const sr = buf.sampleRate;
    const a = clamp(Math.round(from * sr), 0, buf.length - 1);
    const b = clamp(Math.round(to * sr), a + 1, buf.length);
    const L = buf.getChannelData(0).slice(a, b);
    const R = (buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0)).slice(a, b);
    const n = L.length, f = Math.min(Math.floor(n / 4), Math.round(0.004 * sr));
    for (let j = 0; j < f; j++) {
      const g = j / f;
      L[j] *= g, R[j] *= g, L[n - 1 - j] *= g, R[n - 1 - j] *= g;
    }
    const extra = Number.isInteger(o.bars) && o.bars > 0 && o.bpm > 0 ? { bars: o.bars, bpm: o.bpm } : o.coup ? { coup: true } : {};
    const name = String(o.name || (findSound(src) || {}).nom || 'Son').replace(/ \(rogné\)$/, '');
    return importFile(wavFile(L, R, sr, `${name} (rogné)`), extra);
  }
  /**
   * Enregistrement au micro (ou à l'entrée de la carte son) : start() -> { stop(o) -> Promise<{ src, dur }>, cancel() }.
   * clock : horloge (s) relevée quand l'enregistrement démarre ; stop({ from, secs, bars, bpm }) garde seulement le
   * morceau qui commence à l'heure from de cette horloge (téléphone : les mesures au tempo).
   */
  async function micStart({ clock = null } = {}) {
    const stream = await SS.audioSession.mic({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : {});
    const parts = [];
    let t0 = null;
    rec.onstart = () => (t0 = clock ? clock() : null);
    rec.ondataavailable = (e) => e.data && e.data.size && parts.push(e.data);
    rec.start(250);
    const done = () => stream.getTracks().forEach((t) => t.stop());
    const ext = /mp4/.test(rec.mimeType) ? 'm4a' : /ogg/.test(rec.mimeType) ? 'ogg' : 'webm';
    return {
      stop: (o = {}) =>
        new Promise((ok, ko) => {
          rec.onstop = async () => {
            done();
            try {
              const d = new Date();
              const name = `Micro ${d.toLocaleDateString('fr-FR')} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}.${ext}`;
              const file = new File(parts, name, { type: rec.mimeType || 'audio/webm' });
              if (o.from != null && o.secs > 0 && t0 != null) return ok(await importClip(file, o.from - t0, o.secs, name, { bars: o.bars, bpm: o.bpm }));
              ok(await importFile(file));
            } catch (e) {
              ko(e);
            }
          };
          rec.stop();
        }),
      cancel: () => {
        rec.onstop = done;
        if (rec.state !== 'inactive') rec.stop();
        else done();
      },
    };
  }
  /** Nouveaux réglages d'une piste pour un son choisi (mesures devinées, Étirer ou Sans pour un coup). */
  function settingsFor(src, { dur = 0, tempo = 110 } = {}) {
    const info = findSound(src);
    const d = (info && info.duree) || dur;
    const bars = info && info.bars ? info.bars : guessBars(d, (info && info.beats) || 4, tempo);
    const drums = src.lib === 'depart' && /^bt_/.test(src.id); // boucles de batterie : Rythmique garde les attaques
    const o = { src: cleanSrc(src), bars, warp: info && !info.boucle ? 'off' : drums ? 'beats' : 'stretch' };
    if (src.lib === 'user' && d) o.dur = Math.round(d * 1000) / 1000;
    if (info && info.kit) Object.assign(o, { bars: 1, mode: 'tranches', chop: { how: 'doigt' }, slices: info.kit.starts.slice() }); // un kit : un pad par son
    return o;
  }
  /** Forme d'onde réduite (pics par colonne) d'un son chargé, pour l'affichage : Float32Array(n) ou null. */
  const peakCache = new WeakMap(); // AudioBuffer -> Map(n -> pics)
  function peaks(ctx, S, n) {
    const buf = bufferFor(ctx, S);
    if (!buf) return null;
    let pc = peakCache.get(buf);
    if (!pc) peakCache.set(buf, (pc = new Map()));
    if (pc.has(n)) return pc.get(n);
    const out = new Float32Array(n);
    const chs = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const per = buf.length / n;
    for (let i = 0; i < n; i++) {
      let m = 0;
      const a = Math.floor(i * per), b = Math.min(buf.length, Math.floor((i + 1) * per));
      for (let j = a; j < b; j += 4) for (const d of chs) m = Math.max(m, Math.abs(d[j]));
      out[i] = m;
    }
    pc.set(n, out);
    return out;
  }
  const duration = (ctx, S) => {
    const b = bufferFor(ctx, S);
    return b ? b.duration : null;
  };

  return { fetchBytes, wsola, wsolaGen, PITCH_MAX, hit, slicesOf, BASE, WARPS, MAX_BARS, MAX_PADS, PAD_NOTE, CHOPS, TAP_MAX, TAP_SNAPS, snapTap, tapSlice, moveSlice, cleanPad, detectOnsets, chopTimes, sliceSpan, originalPattern, padOfNote, resample, slicesToSounds, micStart, importClip, silenceBounds, trimFit, trimBeats, trimSound, TRIM_MIN, modeOf, play, release, rootGuess, FX, FX_NOTES, fxAt, isFxEvent, writeFx, fxHold, fxHeld, setRecorder: (fn) => (onRecord = fn),  levelPad, levelsBank, applyLevels, padOn, repeatEvery, LEVELS, REPEATS, ROOT_MIN, ROOT_MAX, beatsOfMeter, userList, remember, loaded, forget, library, findSound, clean, cleanSrc, guessBars, srcBpm, settings, settingsFor, loopSteps, slicePlan, fileOf, prepare, loadRaw, bufferFor, step, stopAll, remove, note, listen, listenAt, stopListen, isAudioFile, isVideoFile, VIDEO_MAX, importFile, peaks, duration };
})();
