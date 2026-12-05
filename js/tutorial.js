/*
 * Mode tutoriel « Musique de film » : un coach à droite de l'assistant apprend à composer pour l'image, d'après le guide
 * « Composer une musique de film » (de l'émoticône au mixage à l'image).
 *
 * Le bouton « 🎓 Tutoriel » de la carte de scène (js/band.js, renderFilm) ouvre ou ferme le coach. Chaque leçon est une
 * suite d'étapes : une consigne courte, un projecteur sur le contrôle de l'assistant à utiliser, des écoutes, une
 * question ou un geste vérifié tout seul (lecture de l'état par SS.band.claude.film()). La progression est gardée dans
 * le navigateur. Échap ferme le coach (l'assistant reste ouvert). Coach fermé, l'assistant ne montre aucun texte en plus.
 *
 * Les leçons travaillent sur une scène d'exercice (« Exercice : le couloir », l'étude « La lumière revient » du guide
 * sans ses repères), que le coach propose d'ouvrir à la place de « Ma scène ».
 *
 * Les écoutes passent par l'aperçu de l'application (SS.audio.playNote : piano, cordes et cor VSCO) et par quelques sons de synthèse
 * (clic de métronome, relais électrique, voix simulée) ; rien n'est écrit dans la chanson.
 *
 * Données des leçons : SS.tutorial.LESSONS (ici) : 1 à 3 (intention, repérage, tempo), 4 à 6 (motif, harmonie, courbes),
 * 7 à 9 (orchestrer, mixer à l'image, livrer), puis le projet guidé « La lumière revient » (proj: true, sur le modèle
 * de l'assistant, écouté couche par couche) et l'examen « Ta scène » (exam: true, sur la propre scène de l'élève : la fiche
 * de travail se remplit depuis l'assistant, Montrer éclaire le réglage à revoir).
 */
window.SS = window.SS || {};

SS.tutorial = (() => {
  const KEY = 'stepseq.tutorial.film';
  const $ = (s, r = document) => r.querySelector(s);
  const W = () => SS.band && SS.band.claude;
  const FM = () => SS.film;

  /* ---------- état et progression ---------- */
  let on = false;
  let view = 'path'; // 'path' (parcours) ou 'lesson'
  let box = null; // le panneau du coach
  let timer = null;
  const mem = { done: {}, ok: {}, les: 0, step: 0, ans: {} };
  function load() {
    try {
      Object.assign(mem, JSON.parse(localStorage.getItem(KEY) || '{}'));
    } catch (e) {
      /* stockage indisponible : la progression ne survit pas au rechargement */
    }
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(mem));
    } catch (e) {
      /* stockage indisponible */
    }
  }

  /* ---------- lecture de l'assistant ---------- */
  /** État de la scène de film (null si l'assistant n'est pas sur « Musique de film »). */
  function film() {
    try {
      return W() ? W().film() : null;
    } catch (e) {
      return null;
    }
  }
  const EX = {
    id: 'scene',
    title: 'Exercice : le couloir',
    story: 'Une mère et sa fille attendent dans un couloir pendant une coupure. On entend le bâtiment, quelques mots vers 00:26, puis un relais électrique à 00:42 : la lumière se rallume et elles se regardent.',
    key: 'D minor',
    start: 0,
    end: 57,
    bpm: null,
    cues: [{ t: 0, emo: 'suspense', name: 'Le couloir', ten: 3, ene: 2 }],
  };
  const onExercise = (f = film()) => !!f && !f.modele && f.titre === EX.title;
  const near = (a, b, tol) => a != null && Math.abs(a - b) <= tol;
  const syncCue = (f) => (f ? f.reperes.find((r) => r.synchro && r.index > 0) : null);

  /* ---------- sons des écoutes ---------- */
  let token = 0;
  let out = null;
  let playing = null; // bouton en cours
  const pianoTrack = () => ({ id: null, type: 'instrument', family: 'keys', instrument: 'piano', category: 'mono', octave: SS.findFamily ? SS.findFamily('keys').octave : 4 });
  /** Pupitres des écoutes (note.i) : piano par défaut, cordes et cor de l'orchestre VSCO ; note.perc : percussions d'orchestre (kit VCSL orchperc). */
  const INST = { vl: ['strings', 'vsco_violins'], va: ['strings', 'vsco_violas'], vc: ['strings', 'vsco_cellos'], cb: ['strings', 'vsco_contrabass'], hn: ['brass', 'vsco_horn'] };
  const trackOf = (i) => (i.startsWith('perc:') ? { id: null, ...SS.Band.pieceOpts('orchperc', i.slice(5)).opts } : INST[i] ? { id: null, type: 'instrument', family: INST[i][0], instrument: INST[i][1], category: 'mono', octave: SS.findFamily ? SS.findFamily(INST[i][0]).octave : 4 } : pianoTrack());
  function stop() {
    token++;
    if (out) {
      try {
        out.gain.cancelScheduledValues(0);
        out.disconnect();
      } catch (e) {
        /* déjà débranché */
      }
      out = null;
    }
    if (playing) {
      playing.classList.remove('on');
      playing.textContent = playing.dataset.label;
      playing = null;
    }
  }
  /** Sons de synthèse : clic de métronome, relais électrique, voix simulée (formants, syllabes). */
  function sfx(ctx, dest, e, t) {
    const g = ctx.createGain();
    g.connect(dest);
    if (e.k === 'click') {
      const o = ctx.createOscillator();
      o.frequency.value = e.v > 0.8 ? 1800 : 1200;
      o.connect(g);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3 * (e.v || 0.6), t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.start(t);
      o.stop(t + 0.08);
    } else if (e.k === 'relay') {
      const len = Math.round(ctx.sampleRate * 0.25);
      const b = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 8);
      const n = ctx.createBufferSource();
      n.buffer = b;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2500;
      n.connect(bp);
      bp.connect(g);
      g.gain.value = 0.8;
      n.start(t);
      const o = ctx.createOscillator();
      const g2 = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = 100;
      lp.frequency.value = 400;
      o.connect(lp);
      lp.connect(g2);
      g2.connect(dest);
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.linearRampToValueAtTime(0.05, t + 0.05);
      g2.gain.linearRampToValueAtTime(0.0001, t + 2.4);
      o.start(t);
      o.stop(t + 2.5);
    } else if (e.k === 'voice') {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const sy = ctx.createGain();
      o.connect(sy);
      [[700, 6, 1], [1150, 7, 0.7], [2600, 8, 0.35]].forEach(([f, q, a]) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = q;
        const fg = ctx.createGain();
        fg.gain.value = a * 2.2;
        sy.connect(bp);
        bp.connect(fg);
        fg.connect(g);
      });
      for (let k = 0; k * 0.22 < e.d; k++) {
        const ts = t + k * 0.22;
        o.frequency.setValueAtTime(170 + ((k * 37) % 60), ts);
        sy.gain.setValueAtTime(0.0001, ts);
        sy.gain.linearRampToValueAtTime(k % 5 === 4 ? 0.0001 : 0.5, ts + 0.05);
        sy.gain.linearRampToValueAtTime(0.08, ts + 0.2);
      }
      g.gain.value = 0.8;
      o.start(t);
      o.stop(t + e.d + 0.1);
    }
  }
  /**
   * Joue des notes de piano { m, s (secondes de la scène), d, v } et des sons { k, s, d, v } entre from et to.
   * onTick(t) reçoit le temps de la scène pendant l'écoute (null à la fin).
   */
  async function play(btn, { notes = [], fx = [], from = 0, to = Infinity, onTick = null }) {
    if (playing === btn) return stop();
    stop();
    const my = ++token;
    const ns = notes.filter((n) => n.s >= from - 0.001 && n.s < to);
    const fs = fx.filter((e) => e.s >= from - 0.001 && e.s < to);
    const tracks = {};
    const trOf = (i = 'pno') => (tracks[i] = tracks[i] || trackOf(i));
    try {
      SS.audio.ensureCtx();
      const by = {};
      ns.forEach((n) => (n.perc ? trOf('perc:' + n.perc) : (by[n.i || 'pno'] = by[n.i || 'pno'] || new Set()).add(n.m)));
      await Promise.all(Object.keys(tracks).filter((i) => i.startsWith('perc:')).map((i) => SS.audio.preparePreview(tracks[i])));
      await Promise.all(Object.entries(by).map(([i, ms]) => SS.audio.preparePreview(trOf(i), [...ms])));
    } catch (e) {
      console.warn(e);
    }
    if (my !== token) return;
    const master = SS.audio._master();
    const ctx = master.context;
    if (ctx.state === 'suspended') await ctx.resume();
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(master);
    const t0 = ctx.currentTime + 0.1;
    ns.forEach((n) => (n.perc ? SS.audio.playDrum(trOf('perc:' + n.perc), t0 + n.s - from, n.v == null ? 0.8 : n.v, out) : SS.audio.playNote(trOf(n.i), n.m, t0 + n.s - from, n.d, n.v == null ? 0.7 : n.v, out)));
    fs.forEach((e) => sfx(ctx, out, e, t0 + e.s - from));
    const end = Math.max(0, ...ns.map((n) => n.s + n.d + 1.2), ...fs.map((e) => e.s + (e.d || 0.5)));
    playing = btn;
    btn.classList.add('on');
    btn.textContent = '■ Arrêter';
    mem.heard = mem.heard || {};
    mem.heard[btn.dataset.id] = true;
    save();
    ping();
    const loop = () => {
      if (my !== token) return onTick && onTick(null);
      const t = from + ctx.currentTime - t0;
      if (onTick) onTick(t);
      if (t > Math.min(to, end)) return stop(), onTick && onTick(null);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* ---------- l'étude « La lumière revient » (guide, § 9) : 80 BPM, entrée 00:06 ---------- */
  const BEAT = 0.75;
  const barT = (bar, beat = 1) => 6 + (bar - 1) * 4 * BEAT + (beat - 1) * BEAT;
  /** Thème [mesure, temps, midi, durée en temps] du modèle (js/film.js) → notes de piano. */
  const theme = (b0, b1, v = 0.62) => FM().LUMIERE.theme.filter(([b]) => b >= b0 && b <= b1).map(([b, bt, m, d]) => ({ bar: b, m, s: barT(b, bt), d: d * BEAT, v }));
  // basse et accords nus du piano, mesures 1 à 4 et 11 à 14 (répartition des voix du guide)
  const ACC = { 1: [[1, [38], 2], [2, [57], 1]], 2: [[1, [46, 62], 2]], 3: [[1, [45, 60], 2]], 4: [[1, [48, 55], 2]], 11: [[1, [45], 2], [2.5, [60], 0.5], [3.5, [65], 0.5]], 12: [[1, [48], 2], [3, [53, 55], 2]], 13: [[1, [41, 53, 60, 67], 2]], 14: [[1, [40, 55, 60], 2]] };
  const acc = (b0, b1, v = 0.42) => Object.entries(ACC).filter(([b]) => b >= b0 && b <= b1).flatMap(([b, ev]) => ev.flatMap(([bt, ms, d]) => ms.map((m) => ({ bar: +b, m, s: barT(+b, bt), d: d * BEAT, v }))));
  const SCENE_FX = [{ k: 'voice', s: 26, d: 2.5 }, { k: 'relay', s: 42, d: 2.4 }];

  /* ---------- leçons 4 à 6 : motif, harmonie, courbes ---------- */
  /** Le motif du guide (La4 – Fa4 – Mi4, noire noire blanche) transformé par js/film.js, sur Ré puis Si♭ graves. */
  function motifNotes(tr) {
    const key = FM().parseKey('D minor');
    const M = [{ t: 0, d: 1, m: 69 }, { t: 1, d: 1, m: 65 }, { t: 2, d: 2, m: 64 }];
    const ns = FM().TRANSFORMS[tr].f(M, key).map((n) => ({ m: n.m, s: n.t * BEAT, d: n.d * BEAT, v: 0.62 }));
    return [...ns, { m: 38, s: 0, d: 4 * BEAT, v: 0.38 }, { m: 46, s: 4 * BEAT, d: 4 * BEAT, v: 0.34 }];
  }
  const chord = (ms, s, d, v = 0.45) => ms.map((m) => ({ m, s, d, v }));
  /** Les procédés de l'harmonie de film (guide, § 5), en Ré mineur. */
  const PROCS = {
    'Pédale': () => [{ m: 38, s: 0, d: 7, v: 0.5 }, ...chord([62, 65, 69], 0, 2.3), ...chord([62, 65, 70], 2.3, 2.3), ...chord([64, 67, 72], 4.6, 2.4)],
    'Note commune': () => [...chord([50, 53, 57, 64], 0, 2.4), ...chord([41, 53, 57, 60], 2.4, 2.8)],
    'Suspension': () => [...chord([50, 57, 62, 67], 0, 2.4), ...chord([50, 57, 62, 65], 2.4, 3)],
    'Fin ouverte': () => [...chord([62, 65, 69], 0, 2.2), ...chord([38, 45, 50, 57, 62], 2.2, 3.5, 0.4)],
  };
  /** Trois accords possibles sur la synchro (mesure 13 = 00:42) ; celui de l'étude est Fa(add9). */
  const SYNC_CH = { 'Rém': [38, 50, 53, 57], 'Fa(add9)': [41, 53, 60, 67], 'Do/Mi': [40, 48, 55, 60] };
  const syncNotes = (c) => [...theme(11, 13), ...acc(11, 12), ...chord(SYNC_CH[c], barT(13), 4 * BEAT, 0.42)];
  /** Le repère de la réplique (vers 00:26), ajouté à la leçon 6. */
  const replica = (f) => (f ? f.reperes.find((r) => r.index > 0 && near(r.temps, 26, 0.5)) : null);

  /* ---------- leçons 7 à 9 : orchestrer, mixer à l'image, livrer ---------- */
  // accords de l'étude par mesure (guide, § 9) : basse et deux voix intérieures (altos), la plus haute pour le cor
  const BARS = {
    1: [38, [57, 64]], 2: [46, [57, 62]], 3: [45, [60, 65]], 4: [48, [55, 62]], 5: [38, [57, 64]], 6: [46, [57, 62]], 7: [43, [58, 62]], 8: [48, [55, 65]],
    9: [38, [57, 64]], 10: [46, [57, 62]], 11: [45, [60, 65]], 12: [48, [55, 64]], 13: [41, [60, 67]], 14: [40, [55, 60]], 15: [38, [57, 60]], 16: [38, [57, 62]],
  };
  const rowsOf = (b0, b1) => Object.entries(BARS).filter(([b]) => b >= b0 && b <= b1).map(([b, v]) => [+b, ...v]);
  const pianoBars = (b0, b1) => rowsOf(b0, b1).flatMap(([b, bs, ch]) => [{ m: bs, s: barT(b), d: 2 * BEAT, v: 0.42 }, ...ch.map((m) => ({ m, s: barT(b, 2), d: BEAT, v: 0.3 }))]);
  const cellos = (b0, b1) => rowsOf(b0, b1).map(([b, bs]) => ({ i: 'vc', m: bs + 12, s: barT(b), d: 4 * BEAT, v: 0.55 }));
  const altos = (b0, b1) => rowsOf(b0, b1).flatMap(([b, , ch]) => ch.map((m) => ({ i: 'va', m, s: barT(b), d: 4 * BEAT, v: 0.42 })));
  const horn = (b0, b1) => rowsOf(b0, b1).map(([b, , ch], k) => ({ i: 'hn', m: ch[1], s: barT(b), d: 4 * BEAT, v: 0.35 + k * 0.07 }));
  /** Mesures 9 à 12 en trois perspectives : piano seul, musique de chambre, ensemble avec cor. */
  const PERSP = {
    piano: () => [...theme(9, 12), ...pianoBars(9, 12)],
    chambre: () => [...theme(9, 12), ...pianoBars(9, 12), ...cellos(9, 12), ...altos(9, 12)],
    ensemble: () => [...theme(9, 12, 0.7).map((n) => ({ ...n, i: 'vl' })), ...pianoBars(9, 12), ...cellos(9, 12), ...altos(9, 12), ...horn(9, 12)],
  };
  /** Un rôle par pupitre (guide, § 7). */
  const ROLES = { 'Thème': 'Violons', 'Basse': 'Violoncelles', 'Voix intérieures': 'Altos', 'Soutien': 'Cor' };
  // un arpège naïf qui passe sous la réplique de 00:26 (mesures 7 et 8)
  const ARP = [55, 62, 69, 70, 69, 62, 55, 62, 48, 55, 65, 67, 65, 55, 48, 55].map((m, k) => ({ m, s: barT(7) + (k * BEAT) / 2, d: BEAT / 2, v: 0.45 }));
  const DELIV = [
    ['WAV 48 kHz / 24 bits, à confirmer avec la postproduction', true],
    ['Tous les stems démarrent au même point et ont la même durée', true],
    ['La réverbe complète est copiée dans chaque stem', false],
    ['Le niveau visé dépend de la spécification du projet', true],
    ['On coupe les queues pour gagner du temps', false],
  ];
  const monitor = () => (SS.audio && SS.audio.monitorState ? SS.audio.monitorState() : {});

  /* ---------- projet guidé : « La lumière revient » couche par couche (guide, § 9) ---------- */
  const perc = (p, s, v = 0.85) => ({ perc: p, s, v, d: 2 });
  /** Les couches de l'étude, dans l'ordre du guide : ce qu'on ajoute, ce qu'on écoute (mesures b0 à b1). */
  const LAYERS = [
    { id: 'piano', name: 'Piano seul', what: 'Thème et basse nue, mes. 1–8', b0: 1, b1: 5, notes: () => [...theme(1, 8), ...pianoBars(1, 16)],
      say: 'Pose d’abord le <b>piano seul</b> : thème et basse nue. Ajoute la couche, puis écoute les mesures 1 à 4.', ok: 'Le motif La – Fa – Mi s’éteint à chaque fois : l’attente est installée.' },
    { id: 'cordes', name: 'Altos et violoncelles', what: 'Voix intérieures et basse chantée, dès la mes. 5', b0: 5, b1: 9, notes: () => [...cellos(5, 16), ...altos(5, 16)],
      say: 'Mesure 5, la réplique approche. Ajoute <b>altos et violoncelles</b> : la texture s’épaissit sans monter en volume.', ok: 'Mesure 7, le thème s’arrête à 00:25,875 pour laisser passer la réplique.' },
    { id: 'violons', name: 'Violons sur le thème', what: 'Ils reprennent le thème mes. 9 et grandissent', b0: 9, b1: 13, notes: () => theme(9, 16, 0.7).map((n) => ({ ...n, i: 'vl' })),
      say: 'Mesure 9, les <b>violons reprennent le thème</b> et grandissent jusqu’à la synchro.', ok: 'Le premier plan, c’est eux. Le piano passe en accompagnement.' },
    { id: 'cor', name: 'Cor en soutien', what: 'Il grandit mes. 9–14, se retire mes. 15', b0: 9, b1: 16, notes: () => horn(9, 14),
      say: 'Ajoute le <b>cor</b>. Il soutient la montée, puis se retire pour laisser le piano finir.', ok: 'Il grandit avant la lumière, pas après.' },
    { id: 'synchro', name: 'La synchro de 00:42', what: 'Cymbale qui monte, timbale et contrebasse sur Fa', b0: 11, b1: 15, notes: () => [perc('oh', barT(12), 0.7), perc('mt', barT(12, 3), 0.6), perc('lt', barT(13)), { i: 'cb', m: 41, s: barT(13), d: 2 * BEAT, v: 0.7 }],
      say: 'Dernière couche : la <b>synchro de 00:42</b>. La cymbale monte vers le relais ; timbale et contrebasse frappent le Fa. Écoute avec l’image.', ok: 'Compare : sans la timbale, la synchro tiendrait-elle par le seul changement d’accord ? Oui : Fa(add9) suffit à faire entrer la lumière.' },
  ];
  const layerNotes = (ids) => LAYERS.filter((l) => ids.includes(l.id)).flatMap((l) => l.notes());

  /* ---------- « Ta scène » : la fiche de travail (guide, § 10), remplie depuis l'assistant ---------- */
  const fmtS = (t) => FM().fmt(t);
  const cueRow = (i) => `.bfm-cues tbody tr:nth-child(${i + 1})`;
  /** Les dix points de la fiche : { k, label, value, ok, show (contrôle à éclairer), act ({ label, run }) }. */
  function sheetRows(f) {
    if (!f) return [];
    const R = f.reperes;
    const sync = R.find((r) => r.synchro && r.index > 0);
    const cross = R.some((r, i) => i > 0 && Math.sign(r.tension - r.energie) * Math.sign(R[i - 1].tension - R[i - 1].energie) < 0);
    const loud = R.find((r) => r.dialogue && r.energie > 3);
    const pre = sync ? R[sync.index - 1] : null;
    const moved = f.motif ? R.filter((r) => r.theme && r.theme !== 'enonce') : [];
    const ex = SS.audioExport && SS.audioExport.prefs ? SS.audioExport.prefs() : {};
    const ens = f.orchestre ? (SS.orchestra.ENS[f.orchestre] || {}).label || f.orchestre : null;
    const early = f.orchestre === 'epique' && R[0].energie >= 4;
    const intent = (mem.intent || '').trim();
    return [
      { k: 'intent', label: 'Intention', value: intent ? `« ${intent} »` : 'Qui ressent quoi, et ce qui va changer ?', ok: intent.length >= 10, input: true },
      { k: 'traj', label: 'Trajectoire', value: R.map((r) => FM().emoOf(r.emotion).label).join(' → '), ok: new Set(R.map((r) => r.emotion)).size >= 2, show: cueRow(R.length > 1 ? 1 : 0) + ' .bfm-emo', fix: 'Au moins deux émotions : la scène doit changer.' },
      { k: 'cues', label: 'Repères', value: sync ? `Entrée ${fmtS(f.entree)} · synchro ${fmtS(sync.temps)} (mes. ${sync.mesure}) · fin ${fmtS(f.fin)}` : `Entrée ${fmtS(f.entree)} · pas de synchro · fin ${fmtS(f.fin)}`, ok: !!sync, show: R.length > 1 ? cueRow(1) + ' input[name="bfmSync"]' : '#bfmAdd', fix: 'Marque la synchro : l’instant que la musique doit souligner.' },
      { k: 'tempo', label: 'Tempo calé', value: !sync ? '—' : Math.abs(sync.ecart) < 0.05 ? `${f.bpm} BPM : la synchro tombe sur le temps 1` : `La synchro tombe ${Math.round(Math.abs(sync.ecart) * 1000)} ms ${sync.ecart > 0 ? 'après' : 'avant'} le temps 1`, ok: !!sync && Math.abs(sync.ecart) < 0.05, show: '.bfm-opts', fix: 'Choisis un tempo calé.' },
      { k: 'theme', label: 'Thème', value: !f.motif ? 'Pas encore de motif' : `${f.motif.midi.map(SS.noteNameFr).join(' – ')}${moved.length ? ' · transformé dans ' + moved.length + ' passage' + (moved.length > 1 ? 's' : '') : ''}`, ok: !!f.motif && moved.length > 0, show: f.motif ? '.bfm-leit' : '#bfmThemeNew' },
      { k: 'harm', label: 'Harmonie', value: R.map((r) => (FM().HARM[r.harmonie] || {}).label || r.harmonie).join(' → '), ok: !!sync && !!pre && pre.harmonie !== sync.harmonie, show: sync ? `.bfm-harmt tbody tr:nth-child(${sync.index + 1})` : '.bfm-harmt', fix: 'La synchro change d’harmonie.' },
      { k: 'curves', label: 'Courbes', value: cross ? 'Tension et énergie se croisent' : 'Les deux courbes montent et descendent ensemble', ok: cross, show: sync ? cueRow(sync.index) : '.bfm-cues' },
      { k: 'dlg', label: 'Dialogue', value: loud ? `« ${loud.nom || 'Passage ' + (loud.index + 1)} » : énergie ${loud.energie} sous les mots` : R.some((r) => r.dialogue) ? 'La musique s’efface sous les mots' : 'Aucun passage avec dialogue', ok: !loud, show: loud ? cueRow(loud.index) : null },
      { k: 'orch', label: 'Orchestre', value: !ens ? 'Pas d’orchestre' : early ? `${ens} · les cuivres entrent dès le début` : ens, ok: !!ens && !early, show: '#bfmEns' },
      { k: 'deliv', label: 'Livraison', value: ex.stems === 'family' && ex.sampleRate === 48000 ? 'WAV 48 kHz / 24 bits · stems par famille' : 'Export pas encore réglé', ok: ex.stems === 'family' && ex.sampleRate === 48000 && ex.bits === 24, act: { label: 'Régler l’export', run: () => SS.audioExport.prefer({ stems: 'family', sampleRate: 48000, bits: 24, master: true }) } },
    ];
  }
  /** Les cinq exercices du guide (§ 11), à cocher soi-même. */
  const EXOS = [
    ['Deux lectures d’une émotion', 'La même tristesse vue du personnage, puis d’un témoin.'],
    ['Une mélodie, trois orchestrations', 'Piano, musique de chambre, ensemble avec cors.'],
    ['Tension à niveau voisin', 'Huit mesures où le doute grandit sans monter le volume.'],
    ['Mixage sous dialogue', 'Deux balances pour la même réplique.'],
    ['Contrôle de livraison', 'Réimporter mix et stems depuis le même repère et comparer.'],
  ];
  /** Ta scène se compose sur « Ma scène » : ni la scène d'exercice ni un modèle. */
  const onOwn = (f = film()) => !!f && !f.modele && !onExercise(f);
  const BLANK = { id: 'scene', title: 'Ma scène', story: '', key: 'D minor', start: 0, end: 60, bpm: null, cues: [{ t: 0, emo: 'suspense', name: '', ten: 3, ene: 3 }] };

  /* ---------- l'écran (image simulée) ---------- */
  function screen() {
    const d = document.createElement('div');
    d.className = 'tut-screen';
    d.innerHTML = '<div class="tut-room"></div><i class="tut-fig"></i><i class="tut-fig b"></i><span class="tut-ev">Couloir · coupure</span><span class="tut-tc">00:00</span><span class="tut-sub">« Tu crois qu’elle va revenir ? »</span>';
    d.at = (t) => {
      if (t == null) return;
      $('.tut-tc', d).textContent = FM().fmt(t);
      const lit = t >= 42;
      const talk = t >= 26 && t < 28.5;
      d.classList.toggle('lit', lit);
      d.classList.toggle('talk', talk);
      $('.tut-ev', d).textContent = lit ? 'La lumière revient' : talk ? 'Réplique' : 'Couloir · coupure';
    };
    d.at(0);
    return d;
  }

  /* ---------- les leçons ----------
   * Étape : say (consigne, HTML), spot (sélecteur ou fonction → élément de l'assistant), listen ([{ id, label, play }]),
   * quiz ({ opts, ans, no: { option: message } }) ou ask ({ label, unit, ans, hint }), check (() → true | message | null),
   * multi ({ opts: [[texte, juste]], no(index) }, cases à cocher puis Valider), act ({ label, run }, un bouton du coach),
   * ok (message quand c'est réussi, ou (film) → message), media (() → élément affiché dans le coach). */
  const LESSONS = [
    {
      id: 'intent',
      title: 'L’intention',
      color: '#8aa0d6',
      sum: 'De l’émotion à une phrase qui guide l’écriture.',
      steps: [
        { say: 'Avant de choisir des notes, demande-toi <b>qui ressent quoi, à quel moment</b>, et ce que la musique révèle au spectateur. Lis la scène.', spot: '#bandSong .bs-desc', ok: 'Trois sons racontent déjà la scène : le bâtiment, une réplique, un relais.' },
        {
          say: 'Choisis l’intention la plus utile pour écrire. Elle dit <b>ce que le spectateur doit sentir</b> et <b>ce qui va changer</b>.',
          quiz: { opts: ['C’est triste', 'On doit sentir que l’attente dure et que tout peut basculer', 'Une musique de couloir, calme'], ans: 1, no: 'Trop vague : cette phrase ne dit ni ce que vit le spectateur, ni ce qui va changer.' },
          ok: 'Oui. « Tout peut basculer » appelle déjà une pédale, une attente, un silence possible.',
        },
        {
          say: 'Quelle est la <b>trajectoire</b> de la scène, jusqu’au dernier regard ?',
          quiz: { opts: ['Doute → soulagement', 'Calme → peur', 'Joie → chagrin'], ans: 0, no: 'Relis la fin : la lumière revient, elles se regardent.' },
          ok: 'Une scène peut être intense avec une activation faible : c’est ce qui rend l’attente palpable.',
        },
        {
          say: 'Écoute A puis B. <b>Mêmes notes, même tempo</b> : seules la durée des notes et les accents changent. Laquelle sert l’attente ?',
          listen: [
            { id: 'i-a', label: '▶ Version A', play: () => ({ notes: [...theme(1, 4, 0.42).map((n) => ({ ...n, d: n.d * 1.4 })), ...acc(1, 4, 0.3)] }) },
            { id: 'i-b', label: '▶ Version B', play: () => ({ notes: [...theme(1, 4, 0.6).map((n, i) => ({ ...n, d: Math.min(n.d, BEAT * 0.45), v: i % 3 === 0 ? 0.85 : 0.6 })), ...acc(1, 4, 0.5).map((n) => ({ ...n, d: BEAT * 0.4 }))] }) },
          ],
          quiz: { opts: ['A', 'B'], ans: 0, no: 'B est décidée : attaques franches, notes courtes. Elle pousse vers l’action.' },
          ok: 'A retient : notes liées, accents doux, une phrase qui s’éteint.',
        },
        {
          say: 'À toi, dans l’assistant : le couloir dans le noir porte un souvenir chaud et douloureux. Donne au premier passage l’émotion <b>Nostalgie</b>.',
          spot: '.bfm-cues tbody tr:first-child .bfm-emo',
          check: (f) => (f.reperes[0].emotion === 'nostalgie' ? true : null),
          ok: 'Sa couleur apparaît sur la frise et sur les courbes. Le tempo des émotions guide déjà le tempo de la scène.',
        },
      ],
    },
    {
      id: 'spot',
      title: 'Repérer et synchroniser',
      color: '#a98bff',
      sum: 'Entrée, synchro, sortie, et le rapport à l’action.',
      steps: [
        {
          say: 'Regarde d’abord la scène <b>sans musique</b>. Repère ce que le son raconte déjà : le bâtiment, la réplique, le relais.',
          media: 'screen',
          listen: [{ id: 's-watch', label: '▶ La scène, 00:22 à 00:46', play: (scr) => ({ fx: SCENE_FX, from: 22, to: 46, onTick: scr.at }) }],
          check: () => (mem.heard && mem.heard['s-watch'] ? true : null),
          ok: 'Le relais est déjà un événement sonore : la musique devra lui laisser sa place.',
        },
        {
          say: 'La musique entre après une respiration du bâtiment. Règle l’<b>entrée</b> vers 6 secondes.',
          spot: '#bfmStart',
          check: (f) => (near(f.entree, 6, 2) ? true : f.entree > 0 ? 'Vers 00:06 : assez tôt pour accompagner l’attente, assez tard pour entendre le lieu.' : null),
          ok: 'Dans le guide, l’entrée est à 00:06.',
        },
        {
          say: 'Règle la <b>fin</b> de la musique vers 54 secondes, quand le regard est compris.',
          spot: '#bfmEnd',
          check: (f) => (f.fin >= 52 && f.fin <= 57 ? true : f.fin !== 57 ? 'Laisse la scène respirer jusqu’au regard, vers 00:54.' : null),
          ok: 'Garde jusqu’à trois secondes de queue après la fin du cue.',
        },
        {
          say: 'Ajoute un repère avec <b>+ Repère</b>, puis mets son temps à <b>42</b> secondes : le relais.',
          spot: () => (film() && film().reperes.length > 1 ? $('.bfm-cues tbody tr:last-child .bfm-time') : $('#bfmAdd')),
          check: (f) => (f.reperes.some((r) => r.index > 0 && near(r.temps, 42, 0.25)) ? true : null),
          ok: 'Un repère ouvre un passage : il a sa propre émotion, sa tension et son énergie.',
        },
        {
          say: 'Coche <b>Synchro</b> sur ce repère : c’est l’instant qui doit changer la musique.',
          spot: () => {
            const f = film();
            const i = f ? f.reperes.findIndex((r) => near(r.temps, 42, 0.25)) : -1;
            return i > 0 ? $(`.bfm-cues tbody tr:nth-child(${i + 1}) input[name="bfmSync"]`) : null;
          },
          check: (f) => (near((syncCue(f) || {}).temps, 42, 0.25) ? true : syncCue(f) ? 'La synchro doit être sur le relais, à 00:42.' : null),
          ok: 'Le tempo se cale aussitôt pour que la synchro tombe sur le premier temps d’une mesure.',
        },
        {
          say: 'Même musique, arrivée déplacée de trois quarts de temps. Écoute les trois versions avec l’image. Laquelle <b>donne du poids</b> au retour de la lumière ?',
          media: 'screen',
          listen: [-0.75, 0, 0.75].map((sh, k) => ({
            id: 's-arr' + k,
            label: '▶ ' + ['00:41,25', '00:42', '00:42,75'][k],
            play: (scr) => ({ notes: [...theme(11, 14), ...acc(11, 14)].map((n) => (n.bar >= 13 ? { ...n, s: n.s + sh } : n)), fx: SCENE_FX, from: 36, to: 50, onTick: scr.at }),
          })),
          quiz: { opts: ['Anticiper', 'Coïncider', 'Entrer après'], ans: 1, no: { 0: 'En avance, le spectateur devine le rallumage avant de le voir.', 2: 'En retard, la musique commente le regard qui suit, pas la lumière.' } },
          ok: 'Coïncider donne du poids. Anticiper prépare, entrer après commente : les trois sont justes selon ce que tu veux dire.',
        },
      ],
    },
    {
      id: 'tempo',
      title: 'Le tempo calé',
      color: '#ff9326',
      sum: 'BPM = 60 × noires ÷ secondes.',
      steps: [
        {
          say: 'De l’entrée (00:06) à la synchro (00:42), tu veux <b>12 mesures</b> en 4/4. Combien de noires ?',
          ask: { label: '12 mesures =', unit: 'noires', ans: 48, hint: '12 mesures × 4 temps.' },
          ok: '48 noires, en 36 secondes.',
        },
        {
          say: 'Applique la formule : <b>BPM = 60 × noires ÷ secondes</b>.',
          ask: { label: '60 × 48 ÷ 36 =', unit: 'BPM', ans: 80, hint: '60 × 48 = 2 880, à diviser par 36.' },
          ok: '80 BPM : la mesure dure 3 secondes, chaque noire 0,75 seconde.',
        },
        {
          say: 'Écoute quatre mesures depuis l’entrée. À 80, le temps 1 de la mesure 5 tombe <b>sur le clac</b> de 00:18. À 84, il arrive en avance.',
          listen: [80, 84].map((bpm) => ({
            id: 't-' + bpm,
            label: `▶ ${bpm} BPM`,
            play: () => ({ fx: [...Array(17)].map((_, k) => ({ k: 'click', s: 6 + (k * 60) / bpm, v: k % 4 === 0 ? 1 : 0.5 })).concat([{ k: 'relay', s: 18, d: 0.4 }]), from: 6, to: 19.5 }),
          })),
          check: () => (mem.heard && mem.heard['t-80'] && mem.heard['t-84'] ? true : null),
          ok: 'Si le tempo calculé gêne le jeu, place le repère sur un autre temps ou ménage une tenue libre.',
        },
        {
          say: 'Dans <b>Tempo calé</b>, l’assistant fait ce calcul pour toi. Choisis <b>12 mesures · 80 BPM</b>.',
          spot: () => $('.bfm-opts [data-bpm="80"]') || $('.bfm-opts'),
          check: (f) => (!syncCue(f) ? 'Il faut d’abord une synchro à 00:42 (leçon 2).' : f.bpm === 80 && syncCue(f).mesure === 13 ? true : null),
          ok: 'La synchro tombe pile au début de la mesure 13, comme dans l’étude « La lumière revient ».',
        },
      ],
    },
    {
      id: 'motif',
      title: 'Le motif',
      color: 'var(--c-yellow)',
      sum: 'Trois notes, un profil, un changement à la fois.',
      steps: [
        {
          say: 'Un motif de film tient en <b>trois à cinq notes</b> avec un contour qu’on reconnaît. Dans le bloc Thème, clique <b>Inventer un thème</b> : l’assistant le règle d’après l’émotion du premier passage. Écoute la proposition choisie avec ▶.',
          spot: () => (film() && film().motif ? $('.bfm-prop.on') : $('#bfmThemeNew')),
          check: (f) => (f.motif ? true : null),
          ok: (f) => `${f.motif.midi.map(SS.noteNameFr).join(' – ')} : ${f.reperes[0].emotion === 'nostalgie' ? 'pour la nostalgie, un saut qui descend puis une note qui tient' : 'un profil simple'}. C’est ce contour qu’on reconnaîtra plus tard.`,
        },
        {
          say: 'Change <b>un seul</b> réglage : l’intervalle-clé en <b>Sixte</b>, le saut qui serre le cœur. Écoute de nouveau la proposition choisie.',
          spot: '#bfmIntv',
          check: (f) => (!f.motif ? 'Il faut d’abord un thème : « Inventer un thème ».' : f.motif.intervalle === 's6' ? true : null),
          ok: 'Même contour, même rythme, mais le grand saut rend le souvenir plus douloureux. Tu peux revenir à Tierce : on ne change qu’une chose à la fois.',
        },
        {
          say: 'Un motif se développe <b>sans perdre son identité</b>. Écoute La – Fa – Mi, puis le mystère : quelle transformation entends-tu ?',
          listen: [
            { id: 'm-o', label: '▶ Original', play: () => ({ notes: motifNotes('id') }) },
            { id: 'm-q', label: '▶ Mystère', play: () => ({ notes: motifNotes('frag') }) },
          ],
          quiz: {
            opts: ['Renversement', 'Augmentation', 'Fragmentation', 'Séquence'],
            ans: 2,
            no: { 0: 'Les intervalles changeraient de sens : ici, ça descend toujours.', 1: 'Il serait deux fois plus lent. Ici, c’est plus court et morcelé.', 3: 'Il serait répété en montant. Ici, seule la tête revient, en hésitant.' },
          },
          ok: 'La tête du motif, morcelée : c’est le doute. L’assistant la joue d’office dans un passage de suspense.',
        },
        {
          say: 'Quand la lumière revient, le spectateur doit <b>reconnaître l’idée et entendre qu’elle a changé</b>. Dans « Le thème dans chaque passage », donne au passage de la synchro le traitement <b>Mode opposé</b>.',
          spot: () => {
            const f = film();
            const s = syncCue(f);
            return s ? $(`.bfm-leit tbody tr:nth-child(${s.index + 1}) .bfm-treat`) : null;
          },
          check: (f) => (!f.motif ? 'Il faut d’abord un thème : « Inventer un thème ».' : !syncCue(f) ? 'Il faut d’abord une synchro à 00:42 (leçon 2).' : syncCue(f).theme === 'mode' ? true : null),
          ok: 'Le motif passe en majeur : la même idée, éclairée. C’est le leitmotiv, une idée que l’histoire transforme.',
        },
      ],
    },
    {
      id: 'harm',
      title: 'L’harmonie de film',
      color: 'var(--c-blue)',
      sum: 'Pédale, note commune, suspension, fin ouverte.',
      steps: [
        {
          say: 'Quatre procédés font sonner l’harmonie « cinéma ». Écoute-en <b>au moins trois</b> : suis la basse, et la note qui reste ou qui se résout.',
          listen: Object.keys(PROCS).map((k, i) => ({ id: 'h-' + i, label: '▶ ' + k, play: () => ({ notes: PROCS[k]() }) })),
          check: () => (Object.keys(PROCS).filter((k, i) => mem.heard && mem.heard['h-' + i]).length >= 3 ? true : null),
          ok: 'Astuce du guide : joue d’abord la basse et la mélodie seules, puis ajoute les voix du milieu.',
        },
        {
          say: 'Écoute le mystère et reconnais le procédé.',
          listen: [{ id: 'h-q', label: '▶ Mystère', play: () => ({ notes: PROCS.Suspension() }) }],
          quiz: { opts: ['Pédale', 'Suspension', 'Fin ouverte'], ans: 1, no: { 0: 'Écoute la basse : elle ne reste pas seule, immobile, sous des accords qui changent.', 2: 'La note du haut se résout : la fin n’est pas ouverte.' } },
          ok: 'Une note étrangère qui tient, puis descend se poser : la retenue.',
        },
        {
          say: 'Dans le couloir, rien ne bouge et tout peut basculer. Dans <b>Harmonie de chaque passage</b>, choisis <b>Pédale</b> pour le premier passage.',
          spot: '.bfm-harmt tbody tr:first-child [data-harm="pedal"]',
          check: (f) => (f.reperes[0].harmonie === 'pedal' ? true : null),
          ok: 'La basse tient le Ré, les accords glissent au-dessus : l’attente devient physique. Le ✓ montre le choix automatique, que tu viens de remplacer.',
        },
        {
          say: 'Écoute l’arrivée de la lumière avec trois accords possibles sur la synchro. Lequel <b>fait entendre la lumière</b> ?',
          media: 'screen',
          listen: Object.keys(SYNC_CH).map((c, k) => ({ id: 'h-s' + k, label: '▶ ' + c, play: (scr) => ({ notes: syncNotes(c), fx: SCENE_FX, from: 36, to: 47, onTick: scr.at }) })),
          quiz: { opts: Object.keys(SYNC_CH), ans: 1, no: { 0: 'On reste en Ré mineur : la lumière revient, mais rien ne s’ouvre.', 2: 'Lumineux, mais la basse Mi laisse la phrase en suspens.' } },
          ok: 'Fa(add9) : on quitte Ré mineur pour son relatif majeur, le registre s’ouvre. C’est l’accord de l’étude « La lumière revient ».',
        },
      ],
    },
    {
      id: 'curves',
      title: 'Tension et énergie',
      color: 'var(--c-red)',
      sum: 'Deux courbes qui ne montent pas ensemble.',
      steps: [
        {
          say: 'La réplique de 00:26 change la scène : elle mérite son passage. Ajoute un repère avec <b>+ Repère</b> et mets son temps à <b>26</b> secondes.',
          spot: () => {
            const f = film();
            const extra = f ? f.reperes.find((r) => r.index > 0 && !near(r.temps, 42, 0.25) && !near(r.temps, 26, 0.5)) : null;
            return extra ? $(`.bfm-cues tbody tr:nth-child(${extra.index + 1}) .bfm-time`) : $('#bfmAdd');
          },
          check: (f) => (replica(f) ? true : null),
          ok: 'Trois passages : le couloir, la réplique, la lumière. Les courbes en ont maintenant trois aussi.',
        },
        {
          say: 'Un couloir silencieux peut être <b>très tendu</b>. Règle la réplique : <b>tension 4 ou plus</b>, <b>énergie 2 ou moins</b>.',
          spot: () => {
            const r = replica(film());
            return r ? $(`.bfm-cues tbody tr:nth-child(${r.index + 1})`) : null;
          },
          check: (f) => {
            const r = replica(f);
            return !r ? 'Il faut d’abord le repère de 00:26.' : r.tension >= 4 && r.energie <= 2 ? true : null;
          },
          ok: 'La tension vient de l’attente, d’une pédale, du silence. Pas du volume.',
        },
        {
          say: 'Quand la lumière revient, la menace disparaît mais l’orchestre s’ouvre. Règle le passage de la synchro : <b>tension 2 ou moins</b>, <b>énergie 4 ou plus</b>. Regarde les courbes.',
          spot: () => $('.bfm-cues tbody tr.sync'),
          check: (f) => {
            const s = syncCue(f);
            return !s ? 'Il faut d’abord une synchro à 00:42 (leçon 2).' : s.tension <= 2 && s.energie >= 4 ? true : null;
          },
          ok: 'Les deux courbes se croisent sur la synchro. C’est ce croisement qui fait le soulagement.',
        },
        {
          say: 'Chaque passage a un rôle : <b>installer, faire évoluer, révéler, laisser retomber</b>. Quel est celui du passage de la synchro ?',
          quiz: {
            opts: ['Installer', 'Faire évoluer', 'Révéler', 'Laisser retomber'],
            ans: 2,
            no: { 0: 'Le couloir installe déjà le lieu et l’attente.', 1: 'C’est le rôle de la réplique : le doute grandit.', 3: 'Ce sera la fin, quand elles se regardent.' },
          },
          ok: 'Le sommet se rattache à une action précise : le relais. Tout ce qui précède le prépare.',
        },
      ],
    },
    {
      id: 'orch',
      title: 'Orchestrer',
      color: 'var(--c-green)',
      sum: 'Une mélodie, trois perspectives, un rôle par pupitre.',
      steps: [
        {
          say: 'Le thème reste le même ; le timbre et le registre changent <b>sa perspective</b>. Écoute les mesures 9 à 12 en trois versions.',
          listen: [
            { id: 'o-1', label: '▶ Piano seul', play: () => ({ notes: PERSP.piano(), from: barT(9) - 0.2 }) },
            { id: 'o-2', label: '▶ Musique de chambre', play: () => ({ notes: PERSP.chambre(), from: barT(9) - 0.2 }) },
            { id: 'o-3', label: '▶ Ensemble avec cor', play: () => ({ notes: PERSP.ensemble(), from: barT(9) - 0.2 }) },
          ],
          check: () => (['o-1', 'o-2', 'o-3'].every((k) => mem.heard && mem.heard[k]) ? true : null),
          ok: 'Seul, le thème est intime. En chambre, il est partagé. En ensemble, il devient un événement.',
        },
        {
          say: 'Donne <b>un rôle à chaque pupitre</b> : chaque voix doit rester lisible.',
          roles: true,
          check: () => {
            const a = mem.roles || {};
            const ks = Object.keys(ROLES);
            if (ks.some((k) => !a[k])) return null;
            if (new Set(ks.map((k) => a[k])).size < ks.length) return 'Deux rôles sur le même pupitre : on ne les distinguerait plus.';
            const bad = ks.find((k) => a[k] !== ROLES[k]);
            return !bad ? true : { 'Thème': 'Le thème qui s’ouvre vers l’aigu va aux violons.', 'Basse': 'La basse chantée va au grave : les violoncelles.', 'Voix intérieures': 'Le médium des accords : les altos.', 'Soutien': 'Le cor, dans le médium, soutient sans couvrir.' }[bad];
          },
          ok: 'Réflexe du guide : écoute les voix deux par deux avant d’ajouter la suivante.',
        },
        {
          say: 'Le couloir est filmé de près, deux personnes dans le noir. Dans <b>05 Orchestre</b>, choisis la couleur <b>Intime</b>.',
          spot: '#bfmEns [data-ens="intime"]',
          check: (f) => (!f.orchestre ? 'Ajoute d’abord l’orchestre à l’étape Instruments.' : f.orchestre === 'intime' ? true : null),
          ok: 'Violon solo, violoncelles et harpe : une pièce de chambre. La densité suit toujours l’énergie de chaque passage.',
        },
        {
          say: 'Les cuivres se <b>réservent</b>. Avec la couleur Épique, quand les trompettes jouent-elles ?',
          quiz: { opts: ['Dès la première mesure', 'Sur les passages d’énergie 4 ou 5', 'Seulement à la fin'], ans: 1, no: { 0: 'Entrés trop tôt, ils n’ont plus rien à révéler.', 2: 'La fin, c’est le regard : elle appelle le calme.' } },
          ok: 'Regarde la colonne Densité : seul un passage très énergique joue tout l’effectif.',
        },
      ],
    },
    {
      id: 'mix',
      title: 'Mixer à l’image',
      color: 'var(--c-pink)',
      sum: 'Laisser passer les mots, vérifier en mono et bas.',
      steps: [
        {
          say: 'La réplique tombe à 00:26. Écoute les deux versions avec l’image. Quel est le <b>premier geste</b> pour que les mots passent ?',
          media: 'screen',
          listen: [
            { id: 'x-1', label: '▶ Avec l’arpège', play: (scr) => ({ notes: [...theme(6, 6), ...pianoBars(6, 8), ...ARP], fx: SCENE_FX, from: 23, to: 31, onTick: scr.at }) },
            { id: 'x-2', label: '▶ Écrite pour la réplique', play: (scr) => ({ notes: [...theme(6, 6), ...pianoBars(6, 8)], fx: SCENE_FX, from: 23, to: 31, onTick: scr.at }) },
          ],
          quiz: { opts: ['Baisser toute la musique de 6 dB', 'Retirer les notes sous la phrase', 'Ajouter de la réverbe'], ans: 1, no: { 0: 'La musique s’éteint partout pour un seul moment : on perd l’attente.', 2: 'La réverbe allonge les notes : elle remplit encore plus l’espace des mots.' } },
          ok: 'Écrire moins avant de toucher au niveau. Le creux de volume vient en complément.',
        },
        {
          say: 'Dans le tableau des repères, coche <b>Dialogue</b> sur le passage de la réplique (00:26).',
          spot: () => {
            const r = replica(film());
            return r ? $(`.bfm-cues tbody tr:nth-child(${r.index + 1}) .bfm-dlg`) : null;
          },
          check: (f) => {
            const r = replica(f);
            return !r ? 'Il faut d’abord le repère de 00:26 (leçon 6).' : r.dialogue ? true : null;
          },
          ok: 'La musique s’efface sous les mots : −4 dB, un cran d’énergie en moins, sans harpe ni percussions.',
        },
        {
          say: 'Écoute en <b>Mono</b>, puis à <b>Faible volume</b> : ce qui disparaît là disparaîtra à la télévision. Coupe-les ensuite.',
          spot: '.bfm-mon',
          check: () => {
            const m = monitor();
            mem.mon = mem.mon || {};
            if (m.mono) mem.mon.mono = true;
            if (m.low) mem.mon.low = true;
            if (!(mem.mon.mono && mem.mon.low)) return null;
            return m.mono || m.low ? 'Coupe Mono et Faible volume pour revenir à l’écoute normale.' : true;
          },
          ok: 'Ces deux écoutes ne changent ni la chanson ni les exports.',
        },
        {
          say: 'L’impact de 00:42 s’entend mal. Quel est le <b>premier geste</b> ?',
          quiz: { opts: ['Monter la timbale de 6 dB', 'Créer un vide et alléger le grave juste avant', 'Compresser tout le mix'], ans: 1, no: { 0: 'Ça traite le symptôme. Le guide commence par l’écriture.', 2: 'La compression écrase justement l’écart qui fait l’impact.' } },
          ok: 'Le vide avant l’impact le rend plus fort que n’importe quel fader. L’assistant laisse déjà un temps de silence avant une synchro forte.',
        },
      ],
    },
    {
      id: 'deliv',
      title: 'Livrer',
      color: 'var(--c-muted)',
      sum: 'Mix, stems, queues et niveau.',
      steps: [
        {
          say: 'Avant d’envoyer, vérifie ta livraison. <b>Coche les affirmations justes</b>, puis valide.',
          multi: {
            opts: DELIV,
            no: (k) => (DELIV[k][1] ? `Il en manque une : « ${DELIV[k][0]} ».` : `« ${DELIV[k][0]} » : non. ${k === 2 ? 'Additionnés, les stems doubleraient la réverbe.' : 'Les queues font partie de la musique.'}`),
          },
          ok: 'Une livraison propre se remonte sans surprise au montage.',
        },
        {
          say: 'Comment <b>vérifier</b> ta livraison avant de l’envoyer ?',
          quiz: { opts: ['Réécouter le mix une dernière fois', 'Réimporter mix et stems depuis le même repère et comparer', 'Regarder les vumètres'], ans: 1, no: { 0: 'Le mix seul ne dit rien des stems.', 2: 'Les vumètres ne voient ni un décalage ni une réverbe doublée.' } },
          ok: 'La somme des stems doit sonner comme le mix complet, au même instant.',
        },
        {
          say: 'Dans StepSeq, on exporte depuis la Grille : menu, <b>Exporter…</b>. Le coach règle l’export pour toi : <b>WAV 48 kHz / 24 bits</b>, <b>stems par famille</b>.',
          act: { label: 'Régler l’export', run: () => SS.audioExport && SS.audioExport.prefer({ stems: 'family', sampleRate: 48000, bits: 24, master: true }) },
          check: () => {
            const o = SS.audioExport && SS.audioExport.prefs ? SS.audioExport.prefs() : {};
            return o.stems === 'family' && o.sampleRate === 48000 && o.bits === 24 ? true : null;
          },
          ok: 'C’est réglé : un fichier par famille (cordes, bois, cuivres, thème, piano, percussions), chacun avec sa réverbe, tous alignés.',
        },
      ],
    },
    {
      id: 'proj',
      proj: true,
      title: 'La lumière revient',
      color: 'var(--c-yellow)',
      sum: 'L’étude du guide, couche par couche, à l’image.',
      steps: [
        {
          say: 'On reconstruit l’étude du guide. Ouvre le modèle <b>La lumière revient</b> dans l’assistant : Ré mineur, 80 BPM, synchro à la mesure 13 (00:42).',
          act: { label: 'Ouvrir l’étude', run: () => W().style('film', 'lumiere') },
          check: (f) => (f.modele === 'lumiere' ? true : null),
          ok: 'Les repères, les accords et le thème du guide sont posés. On l’écoute maintenant couche par couche.',
        },
        ...LAYERS.map((l) => ({ say: l.say, layer: l.id, media: 'screen', check: () => (mem.layers && mem.layers.includes(l.id) && mem.heard && mem.heard['p-' + l.id] ? true : null), ok: l.ok })),
        {
          say: 'Écoute maintenant <b>toute la scène</b> jouée par l’assistant, avec son orchestre : <b>Générer et écouter</b>.',
          spot: '#bwGo',
          check: () => (mem.go || ($('#bwGo') && $('#bwGo').getAttribute('aria-pressed') === 'true') ? true : null),
          ok: 'Ton étude est prête. « Voir la grille » en fait des pistes que tu peux tout modifier.',
        },
      ],
    },
    {
      id: 'exam',
      exam: true,
      title: 'Ta scène',
      color: 'var(--c-orange)',
      sum: 'Ta propre scène, avec la fiche de travail qui se remplit seule.',
      steps: [
        {
          say: 'Compose ta propre scène. La fiche se remplit toute seule à partir de l’assistant ; <b>Montrer</b> éclaire le réglage à revoir.',
          sheet: true,
          spot: () => (mem.show ? $(mem.show) : null),
          check: (f) => {
            const rows = sheetRows(f);
            const todo = rows.filter((r) => !r.ok).length;
            return todo ? `${todo} point${todo > 1 ? 's' : ''} sur ${rows.length} à revoir.` : true;
          },
          ok: 'Ta scène est prête à livrer. Les cinq exercices du guide t’attendent pour aller plus loin.',
        },
      ],
    },
  ];

  /* ---------- le coach ---------- */
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'onclick') e.addEventListener('click', v);
      else if (k === 'html') e.innerHTML = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((c) => c != null && e.append(c));
    return e;
  };
  const lesson = () => LESSONS[mem.les] || LESSONS[0];
  const stepKey = (k = mem.step) => lesson().id + ':' + k;

  /** Résultat de l'étape : true (réussie), un message (pas encore), null (rien à dire). */
  function result(sp) {
    const a = mem.ans[stepKey()];
    if (sp.quiz) {
      if (a == null) return null;
      if (a !== sp.quiz.ans) return typeof sp.quiz.no === 'string' ? sp.quiz.no : sp.quiz.no[a] || 'Pas tout à fait.';
      if (!sp.check) return true;
    }
    if (sp.multi) {
      if (!a || !a.v) return null;
      const bad = sp.multi.opts.findIndex(([, good], k) => good !== a.sel.includes(k));
      return bad < 0 ? true : sp.multi.no(bad);
    }
    if (sp.ask) {
      if (a == null || a === '') return null;
      return Math.abs(+String(a).replace(',', '.') - sp.ask.ans) < 0.01 ? true : sp.ask.hint;
    }
    if (!sp.check) return true;
    const f = film();
    if (!f && sp.check.length) return null;
    return sp.check(f);
  }
  function ping() {
    if (!on || !box || view !== 'lesson') return;
    const sp = lesson().steps[mem.step];
    if (!sp) return;
    const r = result(sp);
    if (r === true && !mem.ok[stepKey()]) {
      mem.ok[stepKey()] = true;
      save();
    }
    const fb = $('.tut-fb', box);
    if (fb) {
      fb.className = 'tut-fb' + (r === true ? ' ok' : typeof r === 'string' ? ' no' : '');
      fb.textContent = r === true ? '✓ ' + ((typeof sp.ok === 'function' ? sp.ok(film()) : sp.ok) || 'C’est ça.') : typeof r === 'string' ? r : '';
    }
    const nx = $('.tut-next', box);
    if (nx) nx.disabled = !mem.ok[stepKey()];
    progress();
    spotlight(sp);
  }
  function progress() {
    const p = $('.tut-prog', box);
    if (p) p.innerHTML = lesson().steps.map((_, k) => `<i class="${mem.ok[stepKey(k)] ? 'done' : k === mem.step ? 'cur' : ''}"></i>`).join('');
  }
  /** Projecteur sur le contrôle visé (l'assistant redessine souvent : il est remis à chaque vérification). */
  function spotlight(sp) {
    const want = !sp || !sp.spot || !(lesson().proj ? (film() || {}).modele === 'lumiere' : lesson().exam ? onOwn() : onExercise()) ? null : typeof sp.spot === 'function' ? sp.spot() : $(sp.spot);
    document.querySelectorAll('.tut-spot').forEach((x) => x !== want && x.classList.remove('tut-spot'));
    if (want && !want.classList.contains('tut-spot')) {
      want.classList.add('tut-spot');
      want.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  function clearSpot() {
    document.querySelectorAll('.tut-spot').forEach((x) => x.classList.remove('tut-spot'));
  }

  function head(title) {
    return el('div', { class: 'tut-head' },
      el('span', { class: 'tut-cap' }, '🎓 ' + title),
      el('span', { class: 'tut-sp' }),
      view === 'lesson' ? el('button', { type: 'button', class: 'btn btn-small tut-path', onclick: () => show('path') }, 'Parcours') : null,
      el('button', { type: 'button', class: 'btn btn-small btn-icon tut-close', title: 'Fermer le tutoriel (Échap)', 'aria-label': 'Fermer le tutoriel', onclick: () => toggle(false) }, '✕'));
  }
  /** Avant toute leçon : l'assistant sur « Musique de film », puis la scène d'exercice. */
  function gate() {
    const f = film();
    if (!f)
      return el('div', { class: 'tut-gate' }, el('p', {}, 'Le tutoriel travaille dans l’assistant, style 🎬 Musique de film.'),
        el('button', { type: 'button', class: 'btn btn-accent', onclick: () => { try { W().style('film', 'scene'); } catch (e) { console.warn(e); } render(); } }, 'Passer en Musique de film'));
    if (lesson().exam) {
      if (onOwn(f)) return null;
      return el('div', { class: 'tut-gate' }, el('p', {}, f.modele ? 'L’examen se fait sur ta propre scène, pas sur un modèle.' : 'L’examen se fait sur ta propre scène : une scène vierge remplace la scène d’exercice.'),
        el('button', { type: 'button', class: 'btn btn-accent tut-open-own', onclick: () => { W().filmScene(BLANK); render(); } }, 'Partir d’une scène vierge'));
    }
    if (onExercise(f) || lesson().proj) return null;
    return el('div', { class: 'tut-gate' }, el('p', {}, 'Les leçons se font sur une scène d’exercice : le couloir de l’étude « La lumière revient », sans ses repères. Elle remplace « Ma scène ».'),
      el('button', { type: 'button', class: 'btn btn-accent tut-open-ex', onclick: () => { W().filmScene(EX); render(); } }, 'Ouvrir la scène d’exercice'));
  }
  function renderPath() {
    const done = LESSONS.filter((l) => mem.done[l.id]).length;
    const next = LESSONS.findIndex((l) => !mem.done[l.id]);
    box.append(head('Tutoriel'),
      el('h3', { class: 'tut-title' }, 'Composer une musique de film'),
      el('div', { class: 'tut-bar' }, el('i', { style: `width:${(done / LESSONS.length) * 100}%` })),
      el('div', { class: 'tut-muted' }, `${done} sur ${LESSONS.length}`),
      el('div', { class: 'tut-list' }, ...LESSONS.map((l, k) =>
        el('button', { type: 'button', class: 'tut-les' + (mem.done[l.id] ? ' done' : ''), style: `--c:${l.color}`, 'data-les': l.id, onclick: () => start(k) },
          el('small', {}, l.proj ? 'Projet guidé' : l.exam ? 'Examen' : `Leçon ${k + 1}`), el('b', {}, l.title), el('span', {}, l.sum), el('em', {}, mem.done[l.id] ? '✓' : `${l.steps.length} étapes`)))),
      el('button', { type: 'button', class: 'btn btn-accent tut-go', onclick: () => start(next < 0 ? 0 : next) }, next < 0 ? 'Recommencer' : done ? 'Continuer' : 'Commencer'));
  }
  function renderLesson() {
    const L = lesson();
    const sp = L.steps[mem.step];
    box.append(head(L.proj ? 'Projet guidé' : L.exam ? 'Examen' : `Leçon ${mem.les + 1} / ${LESSONS.filter((x) => !x.proj && !x.exam).length}`),
      el('h3', { class: 'tut-title' }, el('i', { class: 'tut-dot', style: `--c:${L.color}` }), L.title),
      el('div', { class: 'tut-prog' }));
    const g = gate();
    if (g) {
      box.append(g);
      progress();
      return clearSpot();
    }
    box.append(el('div', { class: 'tut-say', html: sp.say }));
    let scr = null;
    if (sp.media === 'screen') box.append((scr = screen()));
    if (sp.listen)
      box.append(el('div', { class: 'tut-listen' }, ...sp.listen.map((x) => {
        const b = el('button', { type: 'button', class: 'btn tut-play', 'data-id': x.id, 'data-label': x.label }, x.label);
        b.addEventListener('click', () => play(b, x.play(scr)));
        return b;
      })));
    if (sp.quiz) {
      const a = mem.ans[stepKey()];
      box.append(el('div', { class: 'tut-quiz', role: 'radiogroup' }, ...sp.quiz.opts.map((o, k) =>
        el('button', { type: 'button', role: 'radio', 'aria-checked': String(a === k), class: 'chip' + (a === k ? (k === sp.quiz.ans ? ' good' : ' bad') : ''), onclick: () => answer(k) }, o))));
    }
    if (sp.multi) {
      const a = mem.ans[stepKey()] || { sel: [], v: false };
      const tick = (k) => {
        const sel = a.sel.includes(k) ? a.sel.filter((x) => x !== k) : [...a.sel, k];
        mem.ans[stepKey()] = { sel, v: false };
        save();
        render();
      };
      box.append(el('div', { class: 'tut-multi', role: 'group' }, ...sp.multi.opts.map(([t], k) =>
        el('button', { type: 'button', role: 'checkbox', 'aria-checked': String(a.sel.includes(k)), class: 'chip' + (a.sel.includes(k) ? ' active' : ''), onclick: () => tick(k) }, t))),
      el('button', { type: 'button', class: 'btn btn-small tut-check', onclick: () => ((mem.ans[stepKey()] = { sel: a.sel, v: true }), save(), ping()) }, 'Valider'));
    }
    if (sp.roles) {
      mem.roles = mem.roles || {};
      box.append(el('div', { class: 'tut-roles' }, ...Object.keys(ROLES).map((r) => {
        const sel = el('select', { 'aria-label': r }, el('option', { value: '' }, '—'), ...['Violons', 'Altos', 'Violoncelles', 'Cor'].map((x) => el('option', { value: x, selected: mem.roles[r] === x }, x)));
        sel.addEventListener('change', () => ((mem.roles[r] = sel.value), save(), ping()));
        return el('label', {}, el('span', {}, r), sel);
      })));
    }
    if (sp.layer) {
      mem.layers = mem.layers || [];
      const cur = LAYERS.findIndex((l) => l.id === sp.layer);
      box.append(el('div', { class: 'tut-layers' }, ...LAYERS.map((l, k) => {
        const has = mem.layers.includes(l.id);
        let b = null;
        if (has) {
          b = el('button', { type: 'button', class: 'btn btn-small tut-play', 'data-id': 'p-' + l.id, 'data-label': '▶ Écouter' }, '▶ Écouter');
          b.addEventListener('click', () => play(b, { notes: layerNotes(mem.layers), fx: SCENE_FX, from: barT(l.b0) - 0.4, to: barT(l.b1), onTick: scr.at }));
        } else if (k === cur) b = el('button', { type: 'button', class: 'btn btn-small btn-accent tut-add', onclick: () => ((mem.layers = [...mem.layers, l.id]), save(), render()) }, '+ Ajouter');
        return el('div', { class: 'tut-layer' + (has ? ' on' : '') + (k === cur ? ' cur' : ''), 'data-layer': l.id }, el('i', {}, has ? '✓' : String(k + 1)), el('span', {}, el('b', {}, l.name), el('small', {}, l.what)), b);
      })));
    }
    if (sp.sheet) {
      const rows = sheetRows(film());
      box.append(el('table', { class: 'tut-sheet' }, el('tbody', {}, ...rows.map((r) => {
        let val = el('span', {}, r.value);
        if (r.input) {
          val = el('input', { type: 'text', class: 'tut-intent', value: mem.intent || '', placeholder: r.value, 'aria-label': 'Intention : qui ressent quoi, et ce qui va changer' });
          val.addEventListener('change', () => ((mem.intent = val.value), save(), render()));
        }
        const fix = r.ok ? null : r.act
          ? el('button', { type: 'button', class: 'btn btn-small tut-fix', 'data-k': r.k, onclick: () => (r.act.run(), render()) }, r.act.label)
          : r.show ? el('button', { type: 'button', class: 'btn btn-small tut-fix', 'data-k': r.k, title: r.fix || '', onclick: () => ((mem.show = r.show), ping()) }, 'Montrer') : null;
        return el('tr', { class: r.ok ? 'ok' : 'no', 'data-k': r.k }, el('th', {}, r.label), el('td', {}, val, fix), el('td', { class: 'tut-st', 'aria-label': r.ok ? 'fait' : 'à revoir' }, r.ok ? '✓' : '○'));
      }))));
      mem.exos = mem.exos || [];
      box.append(el('details', { class: 'tut-exos' }, el('summary', {}, `Les 5 exercices du guide (${mem.exos.length}/5)`), ...EXOS.map(([t, d], k) => {
        const c = el('input', { type: 'checkbox', checked: mem.exos.includes(k) });
        c.addEventListener('change', () => ((mem.exos = c.checked ? [...mem.exos, k] : mem.exos.filter((x) => x !== k)), save(), render()));
        return el('label', {}, c, el('span', {}, el('b', {}, t), el('small', {}, d)));
      })));
    }
    if (sp.act) box.append(el('button', { type: 'button', class: 'btn btn-accent tut-act', onclick: () => (sp.act.run(), ping()) }, sp.act.label));
    if (sp.ask) {
      const inp = el('input', { type: 'text', inputmode: 'decimal', class: 'tut-num', value: mem.ans[stepKey()] || '', 'aria-label': sp.ask.unit });
      inp.addEventListener('input', () => {
        mem.ans[stepKey()] = inp.value.trim();
        save();
        ping();
      });
      box.append(el('label', { class: 'tut-ask' }, sp.ask.label, ' ', inp, ' ', sp.ask.unit));
    }
    const last = mem.step === L.steps.length - 1;
    box.append(el('div', { class: 'tut-fb', 'aria-live': 'polite' }),
      el('div', { class: 'tut-nav' },
        el('button', { type: 'button', class: 'btn tut-prev', disabled: mem.step === 0, onclick: () => go(mem.step - 1) }, '← Précédent'),
        el('button', { type: 'button', class: 'btn btn-accent tut-next', onclick: next }, last ? (mem.les < LESSONS.length - 1 ? 'Leçon suivante →' : 'Terminer') : 'Suivant →')),
      el('div', { class: 'tut-muted' }, `Étape ${mem.step + 1} sur ${L.steps.length} · Échap : fermer`));
    ping();
  }
  function answer(k) {
    mem.ans[stepKey()] = k;
    save();
    render();
  }
  function go(k) {
    stop();
    mem.step = Math.max(0, Math.min(lesson().steps.length - 1, k));
    save();
    render();
  }
  function next() {
    if (!mem.ok[stepKey()]) return;
    if (mem.step < lesson().steps.length - 1) return go(mem.step + 1);
    mem.done[lesson().id] = true;
    if (mem.les < LESSONS.length - 1) start(mem.les + 1);
    else show('path');
  }
  function start(k) {
    mem.les = k;
    mem.step = 0;
    save();
    show('lesson');
  }
  function show(v) {
    stop();
    view = v;
    mem.view = v;
    save();
    render();
  }
  function render() {
    if (!box) return;
    box.replaceChildren();
    if (view === 'lesson') renderLesson();
    else {
      clearSpot();
      renderPath();
    }
  }

  /* ---------- ouverture ---------- */
  function mount() {
    const dlg = $('#bandDialog');
    if (!dlg) return null;
    if (!box) {
      box = el('aside', { class: 'tut-coach', id: 'tutCoach', 'aria-label': 'Tutoriel : composer une musique de film' });
      dlg.append(box);
      // chaque geste dans l'assistant peut réussir une étape
      ['change', 'input', 'click'].forEach((t) => dlg.addEventListener(t, (e) => !box.contains(e.target) && setTimeout(ping, 0)));
      dlg.addEventListener('click', (e) => e.target.closest && e.target.closest('#bwGo') && lesson().proj && ((mem.go = true), save()), true);
    }
    return dlg;
  }
  function toggle(want = !on) {
    const dlg = mount();
    if (!dlg) return;
    on = !!want;
    dlg.classList.toggle('tut-on', on);
    box.hidden = !on;
    const b = $('#bfmTuto');
    if (b) b.setAttribute('aria-pressed', String(on));
    clearInterval(timer);
    stop();
    if (!on) return clearSpot();
    load();
    view = mem.view === 'lesson' ? 'lesson' : 'path';
    render();
    // l'assistant redessine la carte de scène à chaque changement : projecteur et vérification suivent
    timer = setInterval(() => (!$('#bandDialog') || !document.body.classList.contains('wizard-mode') ? toggle(false) : ping()), 600);
  }
  // Échap ferme le coach avant l'assistant
  document.addEventListener(
    'keydown',
    (e) => {
      if (!on || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopPropagation();
      toggle(false);
    },
    true
  );
  load();

  return { toggle, isOn: () => on, LESSONS, EX, _mem: mem, _ping: ping };
})();
