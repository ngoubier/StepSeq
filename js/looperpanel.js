/*
 * Fenêtre du Looper (menu principal → Looper…) : construire une scène couche par couche, comme avec une pédale de
 * boucle. Logique pure dans js/looper.js.
 *
 * Le gros bouton enchaîne : ● Enregistrer (décompte d'une mesure si 1-2-3-4) → la 1re prise tourne en boucle (seule à
 * la fin de la longueur choisie, ou au 2e toucher en longueur Libre) → ＋ Ajouter une couche par-dessus → la garder.
 * On joue sur 8 pads (souris, doigt, touches Q S D F G H J K) ou au clavier MIDI ; Micro : une prise d'une boucle
 * entière (voix, guitare), du début de la boucle à sa fin, rangée dans « Mes sons » et jouée par une piste Échantillonneur. Chaque couche est faite de pistes
 * ordinaires (js/looper.js) : M la coupe, le curseur règle son volume, × la retire, ↶ retire la dernière, ↷ la remet.
 * La scène du Looper (« Looper 1 ») est une vraie scène : « → Chanson » l'ajoute à l'arrangement.
 * Boucles A, B, C, D (rangée au-dessus des couches) : chaque boucle est une scène du même groupe (SS.looper.loopsOf),
 * avec ses couches et sa longueur ; tempo et tonalité sont communs. Pendant la lecture, toucher une boucle la met en
 * file : elle part à la fin de la boucle en cours (une 2e fois : au temps suivant). Le moteur joue en mode Direct
 * (opts.live de SS.audio.start, comme js/scenelive.js). ＋ crée une boucle vide ou la copie de la boucle en cours ;
 * l'appui long sur une boucle : la renommer, la dupliquer, la déplacer, changer sa longueur, l'effacer.
 * Appui long sur une couche : sa fenêtre (son, volume, ⧉ Dupliquer) ; le son change sans toucher aux notes.
 * Toucher le nom du son : le panneau des sons (js/soundpanel.js, recherche et catégories) ; la boucle continue, les
 * pads restent dessous, le son touché va aux pads et à la couche de cet instrument (ou aux pads seulement).
 * Nappe et Guitare : chaque pad joue un accord de la tonalité (SS.looper.chordPads) ; − / ＋ change sa hauteur, ⚙ ouvre
 * leurs réglages (son, couleur des accords du haut, volume ; Nappe : tenue, attaque ; Guitare : gratté, rythme, étouffé).
 *
 *
 * SS.looperPanel.init({ project, changed, play, stop, switchScene, setBarsQuiet, removeTracks, renderAll, liveScene? })
 *   play(extra) reçoit extra.live (mode Direct du moteur) ; liveScene(id) : la scène vient d'être chargée en jouant
 *   (affichage de la Grille).
 *   options du téléphone (js/phonelooper.js) : toast(msg, ms), drumName(son) (nom d'un élément de batterie), songLabel (texte du bouton « → Chanson »), toJam() (bouton « ♫ Jam » ; absent : pas de bouton),
 *   songToast(scène) (message après ce bouton), onClose() (fenêtre fermée).
 * SS.looperPanel.open() ; close() ; isOpen() ; state() (pour Claude, js/claude-tools.js).
 */
window.SS = window.SS || {};

SS.looperPanel = (() => {
  const L = () => SS.looper;
  let app = null;
  let dlg = null;
  const $ = (q) => dlg.querySelector(q);
  const esc = SS.esc;
  const PREFS = 'stepseq.looper';
  /** Nom d'un élément de batterie (le téléphone donne les siens, les mêmes que dans Jouer). */
  const drumName = (snd) => (app && app.drumName && app.drumName(snd)) || SS.Band.drumLabel(snd);
  const toast = (msg, ms) => (app && app.toast ? app.toast(msg, ms) : SS.ui.toast(msg, ms));
  const st = {
    mode: 'idle', // idle | count | rec | play | dub
    src: 'drums',
    sound: {}, // son choisi par source
    len: 2, // mesures ; 0 = Libre
    click: true,
    count: true,
    quant: true,
    kb: { bass: { chroma: false, oct: 0 }, keys: { chroma: false, oct: 0 } }, // pads de Basse / Clavier : Gamme ou Notes, octave
    ch: {}, // réglages de la Nappe et de la Guitare (voir CH_DEF)
    cur: null, // couche en cours d'enregistrement : { layer, sound, first }
    free: false, // 1re prise en longueur Libre
    redo: [], // couches retirées par ↶ : { layer, tracks, index }
    sceneId: null,
    backTo: null, // scène d'avant l'ouverture (retour si le Looper est fermé sans couche)
    prevMidi: null,
    next: null, // boucle en file pendant la lecture : { id, now } (now : au temps suivant, sinon en fin de boucle)
    nextAbs: 0,
    bases: [{ abs: 0 }], // pas (depuis le début de la lecture) où chaque boucle jouée a commencé
    fx: false, // surface d'effets ✦ ouverte à la place des pads (js/perffx.js)
    fxLayer: null, // couche visée par les effets (null : tout le Looper)
    view: 'pads', // téléphone : 'pads' | 'mix' | 'fx'
    lastXY: null, // dernière position du doigt sur le phaser ou le flanger : { mode, x, y }, pour le garder
  };
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) || '{}');
    ['len', 'click', 'count', 'quant', 'sound', 'kb', 'ch'].forEach((k) => p[k] !== undefined && (st[k] = p[k]));
  } catch (e) {
    /* stockage indisponible */
  }
  const savePrefs = () => {
    try {
      const { len, click, count, quant, sound, kb, ch } = st;
      localStorage.setItem(PREFS, JSON.stringify({ len, click, count, quant, sound, kb, ch }));
    } catch (e) {
      /* ignore */
    }
  };

  const P = () => app.project();
  const scene = () => P().scenes.find((sc) => sc.id === st.sceneId) || null;
  const layers = () => {
    const sc = scene();
    return sc && sc.looper ? sc.looper.layers : [];
  };
  const trackById = (id) => P().tracks.find((t) => t.id === id);
  const layerTracks = (l) => l.tracks.map(trackById).filter(Boolean);
  const soundOf = (src) => st.sound[src] || L().srcOf(src).sound;
  /**
   * Réglages des sources d'accords : couleur des rangées du haut, hauteur (renversements), volume (0-150) ;
   * Nappe : tenue (latch = jusqu'à l'accord suivant), attaque ; Guitare : gratté (sinon plaqué), rythme quand on tient
   * le pad (1 = une fois, 2 = croches, 1/2… en pas : 0 une fois), étouffé.
   */
  const CH_DEF = {
    pad: { color: '7', inv: 0, vol: 80, latch: false, attack: 'soft' },
    guitar: { color: '7', inv: 0, vol: 80, strum: true, rate: 0, mute: false },
  };
  const chOf = (src) => ({ ...(CH_DEF[src] || {}), ...((st.ch && st.ch[src]) || {}) });
  const ATTACKS = { soft: 0.35, mid: 0.12, hard: 0.005 };
  /**
   * Fin des notes de la Nappe : une nappe gardait la fin de son preset (2 à 3 s) ; les accords joués à la suite
   * s'empilaient, le son montait et finissait par saturer (et le téléphone par craquer). La fin est linéaire
   * (relShape 'lin') : le volume baisse régulièrement sur toute la durée, au lieu de tomber d'un coup.
   */
  const RELEASES = { soft: 0.7, mid: 0.5, hard: 0.35 };
  /** Force d'une note d'accord : plusieurs notes ensemble, chacune un peu moins fort (comme un accord à la lecture). */
  const CHORD_VEL = 0.7;
  const steps = () => SS.totalSteps(P());
  const recording = () => st.mode === 'rec' || st.mode === 'dub';
  /**
   * Position jouée dans la boucle en cours (en pas, sans revenir à 0 ; négative pendant le décompte), ou null à
   * l'arrêt. Après un changement de boucle, comptée depuis le début de la nouvelle boucle.
   */
  const posNow = () => {
    if (!SS.audio.isPlaying()) return null;
    const r = SS.audio.stepAt(SS.audio.heardTime());
    let base = 0;
    st.bases.forEach((b) => r >= b.abs && (base = b.abs));
    return r - base;
  };

  /* ---------------- Sons ---------------- */
  const COLOR = { drums: SS.COLORS[5], bass: SS.COLORS[8], keys: SS.COLORS[2], pad: SS.COLORS[6], guitar: SS.COLORS[4], mic: SS.COLORS[0] };
  const preview = new Map(); // `${src}|${son}|${pad}|${réglages}` -> piste hors projet, pour jouer les pads hors enregistrement
  /** Réglages du son d'une piste de Nappe ou de Guitare (attaque, strum) et son volume. */
  function chordKeep(src) {
    if (!L().isChord(src)) return null;
    const c = chOf(src);
    const sd = src === 'pad' ? { attack: ATTACKS[c.attack] ?? ATTACKS.soft, release: RELEASES[c.attack] ?? RELEASES.soft, relShape: 'lin' } : c.strum ? { expr: 'natural' } : null;
    return { volume: Math.max(0, Math.min(150, c.vol)) / 100, ...(sd ? { sd } : {}) };
  }
  const keepSig = (src) => JSON.stringify(chordKeep(src) || '');
  function trackOpts(src, sound, pad) {
    if (src === 'drums') return SS.Band.pieceOpts(sound, L().DRUM_PADS[pad]).opts;
    const keep = chordKeep(src);
    return { ...SS.Band.choiceOpts(sound), ...(keep ? { keep } : {}) };
  }
  function previewTrack(src, pad, sound = soundOf(src)) {
    const k = `${src}|${sound}|${src === 'drums' ? pad : 0}|${keepSig(src)}`;
    if (!preview.has(k)) preview.set(k, SS.newTrack({ ...trackOpts(src, sound, pad), name: 'Looper', color: COLOR[src] }, P()));
    return preview.get(k);
  }
  /**
   * Retire les pistes d'écoute d'un son qu'on quitte : un synthé (Juno…) calcule tant que sa piste existe ; après
   * quelques changements de son, les anciens tournaient encore ensemble et le téléphone saturait (son sale, craquements).
   */
  function dropPreviews(src, sound) {
    const busy = new Set([...held.values()].map((h) => h.play));
    preview.forEach((t, k) => {
      if (!k.startsWith(`${src}|${sound}|`) || busy.has(t)) return;
      SS.audio.removeTrack(t.id);
      preview.delete(k);
    });
  }
  /** Retire les pistes d'écoute d'une source dont les réglages ont changé (attaque, strum, volume). */
  function dropStale(src) {
    const busy = new Set([...held.values()].map((h) => h.play));
    const sig = `|${keepSig(src)}`;
    preview.forEach((t, k) => {
      if (!k.startsWith(`${src}|`) || k.endsWith(sig) || busy.has(t)) return;
      SS.audio.removeTrack(t.id);
      preview.delete(k);
    });
  }
  /** Charge les sons des pads de la source en cours (avant le premier coup). */
  function preload() {
    const src = st.src;
    if (src === 'mic') return;
    const warm = (t, midi) => {
      SS.audio.ensureBus(t); // tranche de console créée d'avance : rien à construire sous le doigt
      SS.audio.preparePreview(t, midi).catch(() => {});
    };
    if (src === 'drums') L().DRUM_PADS.forEach((_, i) => warm(previewTrack(src, i), null));
    else warm(previewTrack(src, 0), padNotes());
  }
  const kbOf = (src) => (st.kb && st.kb[src]) || { chroma: false, oct: 0 };
  /** Les 16 accords des pads (Nappe, Guitare), dans l'ordre de l'écran. */
  const chordsOf = (src) => L().chordPads(curKey(), src, chOf(src));
  /** Notes des 16 pads ; Nappe et Guitare : toutes les notes de leurs accords. */
  const notesOf = (src) => (L().isChord(src) ? [...new Set(chordsOf(src).flatMap((c) => c.notes))] : L().gridNotes(SS.sceneKey(P(), scene() || undefined), src, kbOf(src)));
  const padNotes = () => notesOf(st.src);

  /* ---------------- Scène du Looper ---------------- */
  /** La scène en cours si c'est une scène du Looper, sinon une nouvelle scène vide « Looper N ». */
  function ensureScene() {
    const p = P();
    const cur = SS.currentScene(p);
    if (cur.looper) {
      st.sceneId = cur.id;
      return;
    }
    st.backTo = cur.id;
    const id = SS.addScene(p, { copy: false });
    const sc = p.scenes.find((x) => x.id === id);
    const used = new Set(p.scenes.map((x) => x.name));
    let i = 1;
    while (used.has('Looper ' + i)) i++;
    sc.name = 'Looper ' + i;
    sc.looper = { layers: [], set: sc.name };
    // les pistes de la chanson se taisent dans la scène du Looper (pistes qui suivent les accords, génératives…)
    const mute = {};
    p.tracks.forEach((t) => (mute[t.id] = true));
    if (p.tracks.length) sc.mute = mute;
    if (cur.key) sc.key = { ...cur.key };
    st.sceneId = id;
    app.switchScene(id);
  }
  /**
   * Scène encore vide à la fermeture : elle disparaît, on revient à la scène d'avant. Avec plusieurs boucles, les
   * boucles vides disparaissent et on reste sur une boucle jouée.
   */
  function dropEmptyScene() {
    const ls = loops();
    const full = ls.filter((x) => x.looper.layers.length);
    if (full.length && full.length < ls.length) {
      if (!full.includes(scene())) {
        app.switchScene(full[0].id);
        st.sceneId = full[0].id;
      }
      ls.filter((x) => !x.looper.layers.length).forEach((x) => SS.deleteScene(P(), x.id));
      L().renameLoops(full, full[0].looper.set || full[0].name);
      app.renderAll();
      return;
    }
    const sc = scene();
    if (!sc || layers().length) return;
    const back = st.backTo && P().scenes.some((x) => x.id === st.backTo) ? st.backTo : null;
    if (back) app.switchScene(back);
    SS.deleteScene(P(), sc.id);
    app.renderAll();
    st.sceneId = null;
  }

  /* ---------------- Boucles A, B, C, D ---------------- */
  /** Les boucles du groupe de la scène du Looper, dans l'ordre. */
  const loops = () => {
    const sc = scene();
    return sc ? L().loopsOf(P().scenes, sc) : [];
  };
  const letterOf = (sc) => L().LETTERS[loops().indexOf(sc)] || '';
  const barsOf = (sc) => (sc.id === P().current ? P().bars : sc.bars || P().bars);
  /** Nom de base du groupe (« Looper 1 ») ; une ancienne scène sans groupe en reçoit un. */
  function baseOf() {
    const ls = loops();
    const first = ls[0];
    if (!first) return '';
    if (!first.looper.set) {
      const base = first.looper.named ? first.name : first.name.replace(/ [A-D]$/, '');
      ls.forEach((x) => (x.looper.set = base));
    }
    return first.looper.set;
  }
  const busyWhy = () => (st.mode === 'rec' ? 'Ferme d’abord la boucle en cours.' : st.mic ? 'Attends la fin de la prise au micro.' : '');
  /** À l'arrêt : la boucle devient la scène en cours (ses couches s'affichent). */
  function selectLoop(sc) {
    clearSolo(); // le solo ne vaut que pour la boucle à l'écran
    if (sc.id !== P().current) app.switchScene(sc.id);
    st.sceneId = sc.id;
    st.redo = [];
    closePop();
    $('#lpLoopPop').hidden = true;
    render();
  }
  /** Toucher une boucle : à l'arrêt, on la choisit ; en jouant, elle part à la fin de la boucle (2e toucher : au temps). */
  function tapLoop(i) {
    const sc = loops()[i];
    if (!sc) return;
    if (st.mode === 'idle') return selectLoop(sc);
    if (busyWhy()) return toast(busyWhy(), 2500);
    if (sc.id === P().current) st.next = null;
    else if (st.next && st.next.id === sc.id) st.next = { id: sc.id, now: true };
    else {
      st.next = { id: sc.id, now: false };
      toast(`${letterOf(sc)} part à la fin de la boucle. Touche-la encore : au prochain temps.`, 2500);
    }
    render();
  }
  /** Mode Direct du moteur : avant chaque pas, faut-il passer à la boucle en file ? */
  function liveOpts() {
    return {
      pick: (pos) => {
        const n = st.next;
        if (!n) return null;
        if (n.id === P().current || !P().scenes.some((x) => x.id === n.id)) return ((st.next = null), null);
        if (st.mode === 'rec' || st.mic) return null;
        if (!(pos.wrap || (n.now && pos.abs > 0 && pos.step % Math.max(1, pos.beat) === 0))) return null;
        st.nextAbs = pos.abs;
        return { scene: n.id };
      },
      onScene: (id) => {
        // la couche en cours se termine avec sa boucle
        if (st.cur && !st.mic) {
          endLayer();
          st.mode = 'play';
        }
        clearSolo();
        SS.loadScene(P(), id);
        closePop();
        st.sceneId = id;
        st.next = null;
        st.redo = [];
        st.bases = st.bases.slice(-3).concat({ abs: st.nextAbs });
        if (app.liveScene) app.liveScene(id);
        renderSoon();
        laneSoon();
      },
      onVisible: () => renderSoon(),
    };
  }
  /**
   * Nouvelle boucle après la dernière du groupe : vide, ou copie de la boucle `from` (ses couches sur de nouvelles
   * pistes : la copie se change sans toucher l'original), de `bars` mesures. À l'arrêt on y passe ; en jouant, elle
   * part à la fin de la boucle.
   */
  function addLoop(from, copy, bars) {
    const p = P();
    const ls = loops();
    if (!from || ls.length >= L().MAX_LOOPS) return null;
    if (busyWhy()) return toast(busyWhy(), 2500);
    const base = baseOf();
    SS.commitScene(p);
    const id = SS.addScene(p, { copy: false });
    const sc = p.scenes.find((x) => x.id === id);
    p.scenes.splice(p.scenes.indexOf(sc), 1);
    p.scenes.splice(p.scenes.indexOf(ls[ls.length - 1]) + 1, 0, sc);
    sc.bars = bars;
    sc.looper = { layers: [], set: base };
    if (from.mute) sc.mute = { ...from.mute };
    if (from.key) sc.key = { ...from.key };
    if (from.tempo) sc.tempo = from.tempo;
    const letter = L().LETTERS[ls.length];
    if (copy) {
      const spb = SS.stepsPerBar(p);
      from.looper.layers.forEach((l) => {
        const nl = { name: l.name, src: l.src, tracks: [], ...(l.fx ? { fx: JSON.parse(JSON.stringify(l.fx)) } : {}) };
        l.tracks.forEach((tid) => {
          const t = trackById(tid);
          if (!t) return;
          const c = JSON.parse(JSON.stringify(t));
          c.id = SS.uid();
          c.name = `${t.name.replace(/ · [A-D]$/, '')} · ${letter}`;
          // la nouvelle piste ne joue que dans sa boucle : vide dans la scène en cours
          if (c.type === 'drum') c.steps = new Array(t.steps.length).fill(0);
          else c.events = [];
          delete c.auto;
          delete c.autoLen;
          delete c.solo;
          p.tracks.push(c);
          SS.audio.prepareTrack(c);
          sc.data[c.id] = L().fitLoop(JSON.parse(JSON.stringify((from.data || {})[tid] || {})), barsOf(from) * spb, bars * spb);
          nl.tracks.push(c.id);
        });
        if (nl.tracks.length) sc.looper.layers.push(nl);
      });
    }
    L().renameLoops(loops(), base);
    if (st.mode === 'idle') selectLoop(sc);
    else st.next = { id: sc.id, now: false };
    app.renderAll();
    app.changed();
    render();
    return sc;
  }
  /** Efface une boucle (à l'arrêt) avec ses pistes ; la dernière boucle reste (« Tout effacer » vide ses couches). */
  let delAt = 0;
  function deleteLoop(sc) {
    const ls = loops();
    if (ls.length < 2) return;
    if (st.mode !== 'idle') return toast('Arrête la boucle (■) pour effacer une boucle.', 2500);
    if (sc.looper.layers.length && Date.now() - delAt > 2500) {
      delAt = Date.now();
      return toast(`Touche encore « Effacer » pour retirer la boucle ${letterOf(sc)} et ses couches.`, 2500);
    }
    const i = ls.indexOf(sc);
    if (sc.id === P().current) selectLoop(ls[i === 0 ? 1 : i - 1]);
    const ids = new Set(sc.looper.layers.flatMap((l) => l.tracks));
    app.removeTracks(P().tracks.filter((t) => ids.has(t.id)));
    SS.deleteScene(P(), sc.id);
    L().renameLoops(loops(), baseOf());
    $('#lpLoopPop').hidden = true;
    app.renderAll();
    app.changed();
    render();
  }
  /** Déplace une boucle d'un cran (d = -1 : avant, +1 : après) ; les lettres suivent l'ordre. */
  function moveLoop(sc, d) {
    const ls = loops();
    const j = ls.indexOf(sc) + d;
    if (j < 0 || j >= ls.length) return;
    const sl = P().scenes;
    const a = sl.indexOf(sc);
    const b = sl.indexOf(ls[j]);
    [sl[a], sl[b]] = [sl[b], sl[a]];
    L().renameLoops(loops(), baseOf());
    app.renderAll();
    app.changed();
    render();
    renderLoopPop();
  }
  function renameLoop(sc, name) {
    const v = String(name || '').trim().slice(0, 40);
    sc.looper.named = !!v;
    if (v) sc.name = v;
    L().renameLoops(loops(), baseOf());
    app.renderAll();
    app.changed();
    render();
  }
  /** Longueur d'une boucle (à l'arrêt) : ses couches sont répétées ou coupées. */
  function setLoopBars(sc, bars) {
    if (st.mode !== 'idle') return toast('Arrête la boucle (■) pour changer sa longueur.', 2500);
    if (barsOf(sc) === bars) return;
    if (sc.looper.layers.some((l) => l.src === 'mic')) return toast('Une couche Micro est un enregistrement : sa boucle garde sa longueur.', 3000);
    selectLoop(sc);
    const p = P();
    const spb = SS.stepsPerBar(p);
    const from = p.bars * spb;
    SS.commitScene(p);
    const ids = new Set(sc.looper.layers.flatMap((l) => l.tracks));
    Object.keys(sc.data || {}).forEach((id) => ids.has(id) && (sc.data[id] = L().fitLoop(sc.data[id], from, bars * spb)));
    sc.bars = bars;
    SS.loadScene(p, sc.id, { commit: false });
    app.setBarsQuiet(bars);
    app.renderAll();
    app.changed();
    render();
    renderLoopPop();
  }

  /* ---------------- Couches ---------------- */
  function newLayer(first) {
    const sc = scene();
    if (!sc.looper) sc.looper = { layers: [] };
    clearSolo();
    const layer = { name: L().layerName(sc.looper.layers, st.src), src: st.src, tracks: [] };
    sc.looper.layers.push(layer);
    st.cur = { layer, sound: soundOf(st.src), first: !!first };
    st.redo = [];
    if (st.src === 'mic') micBegin(first);
    render();
    return layer;
  }
  /** Piste de la couche pour ce pad, si elle existe déjà. */
  function layerTrack(pad) {
    const c = st.cur;
    if (c.layer.src !== 'drums') return layerTracks(c.layer)[0] || null;
    const piece = L().DRUM_PADS[pad];
    return layerTracks(c.layer).find((x) => x.sound === piece) || null;
  }
  /** Piste de la couche pour ce pad (créée au premier coup). */
  function trackFor(pad) {
    const c = st.cur;
    const p = P();
    const src = c.layer.src;
    let t;
    if (src === 'drums') {
      const piece = L().DRUM_PADS[pad];
      t = layerTracks(c.layer).find((x) => x.sound === piece);
      if (!t) {
        const po = SS.Band.pieceOpts(c.sound, piece);
        t = SS.newTrack({ ...po.opts, name: `${c.layer.name} · ${po.label}`, color: COLOR[src] }, p);
      }
    } else {
      t = layerTracks(c.layer)[0];
      if (!t) t = SS.newTrack({ ...trackOpts(src, c.sound), name: c.layer.name, color: COLOR[src] }, p);
    }
    if (!p.tracks.includes(t)) {
      p.tracks.push(t);
      c.layer.tracks.push(t.id);
      applyLayerFx(c.layer, [t]);
      SS.audio.prepareTrack(t);
      SS.audio.ensureBus(t); // pour le coup suivant (celui-ci est déjà parti par la piste d'écoute)
      gridSoon();
      renderSoon(); // après le coup : le son d'abord, l'affichage ensuite
    }
    return t;
  }
  const hasNotes = (t) => (t.type === 'drum' ? t.steps.some((v) => v > 0) : t.events.length > 0);
  /** Fin d'une couche : gardée (une étape Ctrl+Z) si elle a des notes, sinon retirée. */
  function endLayer() {
    releaseAll();
    const c = st.cur;
    st.cur = null;
    if (!c) return false;
    const empty = layerTracks(c.layer).filter((t) => !hasNotes(t));
    if (empty.length) app.removeTracks(empty);
    c.layer.tracks = c.layer.tracks.filter((id) => trackById(id));
    if (!c.layer.tracks.length) {
      const sc = scene();
      sc.looper.layers = sc.looper.layers.filter((l) => l !== c.layer);
      app.renderAll();
      render();
      toast('Rien de joué : pas de couche gardée.');
      return false;
    }
    app.renderAll();
    app.changed();
    render();
    return true;
  }
  function removeLayer(layer) {
    const sc = scene();
    const index = sc.looper.layers.indexOf(layer);
    if (index < 0) return;
    if (st.mic && st.cur && st.cur.layer === layer) return void micFinish(false);
    if (st.cur && st.cur.layer === layer) {
      releaseAll();
      st.cur = null;
      if (st.mode === 'dub') st.mode = 'play';
    }
    closePop();
    const tracks = layerTracks(layer);
    const saved = tracks.map((t) => JSON.parse(JSON.stringify(t)));
    app.removeTracks(tracks);
    sc.looper.layers.splice(index, 1);
    st.redo.push({ layer, tracks: saved, index });
    if (!loops().some((x) => x.looper.layers.length) && st.mode !== 'idle') stopAll();
    app.renderAll();
    app.changed();
    render();
  }
  function restoreLayer() {
    const r = st.redo.pop();
    if (!r || !scene()) return;
    const p = P();
    r.tracks.forEach((t) => {
      p.tracks.push(t);
      SS.audio.prepareTrack(t);
    });
    const ls = scene().looper.layers;
    ls.splice(Math.min(r.index, ls.length), 0, r.layer);
    app.renderAll();
    app.changed();
    render();
  }
  function undo() {
    const ls = layers();
    if (st.cur) return removeLayer(st.cur.layer);
    if (ls.length) removeLayer(ls[ls.length - 1]);
  }
  let clearAt = 0;
  function clearAll() {
    if (Date.now() - clearAt > 2500) {
      clearAt = Date.now();
      return toast('Touche encore « Tout effacer » pour retirer toutes les couches.', 2500);
    }
    stopAll();
    const all = layers().flatMap(layerTracks);
    app.removeTracks(all);
    scene().looper.layers = [];
    st.redo = [];
    app.renderAll();
    app.changed();
    render();
  }

  /* ---------------- Gros bouton ---------------- */
  let watch = null;
  function startPlay(preroll) {
    SS.audio.setMetronome(st.click);
    st.next = null;
    st.bases = [{ abs: 0 }];
    app.play({ loop: true, preroll, live: liveOpts() });
    clearInterval(watch);
    watch = setInterval(onWatch, 30);
  }
  function press() {
    SS.audio.ensureCtx();
    if (st.mode === 'idle') {
      if (layers().length) {
        // Lecture : le décompte 1-2-3-4 aussi, s'il est allumé (on se prépare à jouer par-dessus)
        st.mode = st.count ? 'count' : 'play';
        startPlay(st.count ? SS.stepsPerBar(P()) : 0);
      } else startFirst();
    } else if (st.mode === 'count') stopAll();
    else if (st.mode === 'rec') finishFirst();
    else if (st.mode === 'play') {
      newLayer(false);
      st.mode = 'dub';
    } else if (st.mode === 'dub') {
      if (st.mic) micFinish(false); // prise au micro pas finie : annulée
      else endLayer();
      st.mode = 'play';
    }
    render();
  }
  function startFirst() {
    const p = P();
    // une boucle ajoutée (B, C, D) a déjà sa longueur ; seule la boucle seule peut être Libre
    const fixed = loops().length > 1;
    st.free = !fixed && !st.len;
    app.setBarsQuiet(fixed ? p.bars : st.free ? L().FREE_MAX : st.len);
    if (st.tempo && st.tempo !== SS.tempoOf(p)) scene().tempo = st.tempo;
    newLayer(true);
    st.mode = st.count ? 'count' : 'rec';
    startPlay(st.count ? SS.stepsPerBar(p) : 0);
  }
  /** Fin de la 1re prise : en Libre, la boucle prend la longueur jouée (1, 2, 4, 8 ou 16 mesures). */
  function finishFirst() {
    releaseAll();
    const p = P();
    if (st.free && st.cur) {
      const pos = posNow();
      const spb = SS.stepsPerBar(p);
      const bars = L().roundBars(pos == null ? 1 : pos / spb);
      const n = bars * spb;
      const tracks = st.mic ? [] : layerTracks(st.cur.layer);
      const content = tracks.map((t) => (t.type === 'drum' ? L().wrapSteps(t.steps, n) : L().wrapEvents(t.events, n)));
      app.setBarsQuiet(bars);
      tracks.forEach((t, i) => (t.type === 'drum' ? (t.steps = content[i]) : (t.events = content[i])));
      st.free = false;
    }
    if (st.mic) {
      st.mode = 'play';
      micFinish(true);
      return render();
    }
    const kept = endLayer();
    if (!kept) return stopAll();
    st.mode = 'play';
    render();
  }
  function stopAll() {
    releaseAll();
    if (st.mic) micFinish(false);
    else if (st.cur) endLayer();
    clearInterval(watch);
    watch = null;
    if (SS.audio.isPlaying() || SS.audio.isPaused() || SS.audio.isLoading()) app.stop();
    SS.audio.setMetronome(false);
    st.mode = 'idle';
    st.free = false;
    st.next = null;
    render();
  }
  function onWatch() {
    if (!SS.audio.isPlaying() && !SS.audio.isLoading()) {
      if (st.mode !== 'idle') stopAll();
      return;
    }
    const pos = posNow();
    if (pos == null) return;
    const m = st.mic;
    if (m && m.from == null && st.mode === 'rec' && pos >= 0) m.from = SS.audio.heardTime() - pos * stepSec();
    if (m && m.end != null && pos >= m.end) {
      st.mode = 'play';
      micFinish(true);
      return;
    }
    if (st.mode === 'count' && pos >= 0) {
      st.mode = st.cur ? 'rec' : 'play'; // décompte d'une 1re prise, ou de la lecture
      render();
    } else if (st.mode === 'rec' && !st.free && pos >= steps()) finishFirst();
  }

  /* ---------------- Jeu ---------------- */
  /** Une note jouée jusqu'à une croche avant le début de la boucle (fin du décompte) compte comme jouée sur le « 1 ». */
  const EARLY = 2;
  const held = new Map(); // source (« pad:3 », « key:KeyA », « midi:60 », « pad:3#2 » note d'un accord) -> { track, midi, handle, start, vel }
  /**
   * Une note jouée. x : { delay (s, corde d'un accord gratté), mute (guitare étouffée : son bref, note écrite « étouffée »),
   * pad (pad à allumer, pour les notes d'un accord) }.
   */
  function noteOn(key, pad, midi, vel, x = {}) {
    if (held.has(key)) noteOff(key);
    if (st.src === 'mic' && !(st.cur && st.cur.layer.src !== 'mic')) return;
    SS.audio.ensureCtx();
    let pos = null;
    let early = false;
    if (st.cur && (recording() || st.mode === 'count')) {
      // 1re note : jouée un peu avant le « 1 » (fin du décompte, ou avant que la lecture n'ait démarré), elle compte
      // quand même, calée sur le début de la boucle, au lieu d'être perdue
      pos = posNow();
      if (pos == null) pos = st.mode === 'rec' ? 0 : null;
      else if (pos < 0) pos = pos >= -EARLY ? 0 : null;
      early = pos === 0 && !(posNow() >= 0);
    }
    const src = st.cur && pos != null ? st.cur.layer.src : st.src;
    if (src === 'drums' && pad == null) pad = L().drumPadOf(midi);
    if (src !== 'drums' && midi == null) midi = notesOf(src)[pad];
    // le son part tout de suite : par la piste de la couche si elle existe, sinon par la piste d'écoute (déjà chargée,
    // tranche déjà créée) ; la piste de la couche n'est créée qu'après, pour y écrire la note
    const rec = pos != null && st.cur;
    const ready = rec ? layerTrack(src === 'drums' ? pad : 0) : null;
    const play = ready || previewTrack(src, pad, rec ? st.cur.sound : soundOf(src));
    const handle = SS.audio.liveNoteOn(play, midi, vel, x.delay || 0);
    const track = rec ? ready || trackFor(src === 'drums' ? pad : 0) : play;
    const lit = x.pad ?? (src === 'drums' ? pad : padNotes().indexOf(midi));
    const h = { track, play, midi, handle, start: pos, vel, early, pad: lit, mute: !!x.mute, cut: false };
    held.set(key, h);
    // guitare étouffée : la paume coupe la corde aussitôt
    if (x.mute && handle) setTimeout(() => !h.cut && ((h.cut = true), SS.audio.liveNoteOff(play, handle)), 140 + (x.delay || 0) * 1000);
    light(lit, true);
    if (pos != null && track.type === 'drum') {
      const p0 = pos;
      afterStart(early, () => {
        SS.live.writeNote(track, { ...SS.live.place(p0, p0 + 0.5, 1, steps()), midi, vel });
        laneSoon();
      });
      h.start = null;
    }
  }
  function noteOff(key) {
    const h = held.get(key);
    if (!h) return;
    held.delete(key);
    if (!h.cut) SS.audio.liveNoteOff(h.play, h.handle);
    h.cut = true;
    light(h.pad, false);
    if (h.start == null || !P().tracks.includes(h.track)) return;
    const end = posNow();
    const stop = end == null || end < h.start ? h.start + 1 : Math.max(end, h.start + 0.05);
    afterStart(h.early, () => {
      const at = SS.live.place(h.start, stop, st.quant ? 1 : 0, steps());
      SS.live.writeNote(h.track, { ...at, midi: h.midi, vel: h.vel });
      if (h.mute) h.track.events.forEach((e) => e.step === at.step && e.notes.includes(h.midi) && (e.art = 'mute'));
      laneSoon();
    });
  }
  /**
   * Note jouée avant le « 1 » et calée dessus : déjà entendue en direct, elle n'est écrite qu'une fois le début de la
   * boucle passé, sinon la lecture la rejouerait aussitôt (double coup).
   */
  function afterStart(early, write) {
    if (!early) return write();
    const t0 = Date.now();
    const wait = () => {
      const pos = posNow();
      if (pos != null && pos >= 0.5) return write();
      if (Date.now() - t0 > 4000 || st.mode === 'idle') return; // lecture arrêtée entre-temps
      setTimeout(wait, 30);
    };
    wait();
  }
  /* ---------- Accords (Nappe, Guitare) : un pad = toutes les notes de son accord ---------- */
  const groups = new Map(); // source (« pad:3 »…) -> { src, pad, notes, vel, next (pas du prochain coup, rythme), rate, t0 }
  let latched = null; // Nappe en « jusqu'au suivant » : la source de l'accord qui tient encore
  /** Source jouée maintenant : celle de la couche en cours d'enregistrement, sinon l'onglet choisi. */
  const srcNow = () => (st.cur && (recording() || st.mode === 'count') ? st.cur.layer.src : st.src);
  /** Instant en pas : position de la boucle si elle tourne, sinon le temps écoulé depuis le début de l'accord. */
  const stepNow = (g) => {
    const pos = posNow();
    return pos != null ? pos : (performance.now() - g.t0) / 1000 / stepSec();
  };
  function chordOn(key, pad, midi, vel) {
    const src = srcNow();
    if (pad == null) pad = L().chordPadOfMidi(curKey(), midi);
    if (latched) {
      // Nappe tenue jusqu'au suivant : le nouvel accord remplace l'ancien ; le même pad l'arrête
      const same = (groups.get(latched) || {}).pad === pad;
      chordRelease(latched);
      if (same) return;
    }
    if (groups.has(key)) chordRelease(key);
    const c = chordsOf(src)[pad];
    if (!c) return;
    const o = chOf(src);
    const g = { src, pad, notes: c.notes, vel, rate: src === 'guitar' ? o.rate || 0 : 0, t0: performance.now(), next: null };
    groups.set(key, g);
    const now = stepNow(g);
    strike(key, g, now);
    if (g.rate) {
      g.next = (Math.floor(now / g.rate + 0.5) + 1) * g.rate;
      if (!rateT) rateT = setInterval(rateTick, 8);
    }
  }
  /** Un coup de l'accord : gratté vers le bas sur le temps, vers le haut sur le contretemps du rythme. */
  function strike(key, g, at) {
    const o = chOf(g.src);
    const up = g.rate > 0 && Math.round(at / g.rate) % 2 === 1;
    const dl = g.src === 'guitar' && o.strum ? L().strumDelays(g.notes, up, up ? 0.022 : 0.03) : g.notes.map(() => 0);
    const mute = g.src === 'guitar' && !!o.mute;
    g.notes.forEach((m, j) => noteOn(`${key}#${j}`, g.pad, m, g.vel * CHORD_VEL * (up ? 0.85 : 1), { delay: dl[j], mute, pad: g.pad }));
  }
  const unstrike = (key, g) => g.notes.forEach((_, j) => noteOff(`${key}#${j}`));
  function chordRelease(key) {
    const g = groups.get(key);
    if (!g) return;
    groups.delete(key);
    if (latched === key) latched = null;
    unstrike(key, g);
  }
  function chordOff(key) {
    const g = groups.get(key);
    if (!g) return;
    if (g.src === 'pad' && chOf('pad').latch && latched !== key) {
      latched = key; // l'accord tient jusqu'au suivant
      return;
    }
    chordRelease(key);
  }
  // rythme de la guitare tenue (croches, doubles croches) : l'accord est regratté à chaque division
  let rateT = 0;
  function rateTick() {
    let any = false;
    groups.forEach((g, key) => {
      if (!g.rate || g.next == null) return;
      any = true;
      const now = stepNow(g);
      if (now < g.next) return;
      unstrike(key, g);
      strike(key, g, g.next);
      g.next += g.rate;
      if (now >= g.next) g.next = (Math.floor(now / g.rate) + 1) * g.rate; // en retard (onglet caché…) : pas de rafale
    });
    if (!any) {
      clearInterval(rateT);
      rateT = 0;
    }
  }
  /** Pad, touche ou note MIDI : un accord pour Nappe et Guitare, une note sinon. */
  function padOn(key, pad, midi, vel) {
    if (L().isChord(srcNow())) chordOn(key, pad, midi, vel);
    else noteOn(key, pad, midi, vel);
  }
  function padOff(key) {
    if (groups.has(key)) chordOff(key);
    else noteOff(key);
  }
  function releaseAll() {
    latched = null;
    [...groups.keys()].forEach(chordRelease);
    [...held.keys()].forEach(noteOff);
  }
  // passage à une autre application (téléphone) : aucun doigt ne sera levé, la note tiendrait pour toujours
  if (typeof document !== 'undefined' && document.addEventListener)
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && releaseAll());
  const lit = new Map(); // pad -> instant où il s'est allumé
  /** Pad allumé tant qu'il est tenu, et au moins 120 ms (un coup bref se voit aussi). */
  function light(i, on) {
    const el = dlg && dlg.querySelector(`.lp-pad[data-i="${i}"]`);
    if (!el) return;
    if (on) {
      lit.set(i, performance.now());
      return el.classList.add('hit');
    }
    const at = lit.get(i) || 0;
    const left = 120 - (performance.now() - at);
    const off = () => lit.get(i) === at && el.classList.remove('hit');
    if (left > 0) setTimeout(off, left);
    else off();
  }
  function onMidi(m) {
    if (m.type === 'on') padOn('midi:' + m.note, null, m.note, Math.max(0.05, m.vel / 127));
    else if (m.type === 'off') padOff('midi:' + m.note);
  }

  /* ---------------- Micro ---------------- */
  const stepSec = () => 60 / SS.tempoOf(P()) / 4;
  /**
   * Début d'une prise au micro. 1re prise : elle commence au début de la boucle (après le décompte) ; couche ajoutée :
   * au prochain début de boucle, pour une boucle entière, puis elle est gardée seule. from : heure (horloge de ce
   * qu'on entend, SS.audio.heardTime) du début de la boucle ; end : position (en pas) où la prise s'arrête.
   */
  function micBegin(first) {
    const m = { pending: SS.sampler.micStart({ clock: () => SS.audio.heardTime() }), from: null, end: null };
    m.pending.catch(() => {});
    st.mic = m;
    if (first) {
      if (!st.free) m.end = steps();
      return;
    }
    const pos = posNow();
    const n = steps();
    if (pos == null) return micFinish(false);
    const k = Math.ceil(pos / n) * n;
    m.from = SS.audio.heardTime() + (k - pos) * stepSec();
    m.end = k + n;
  }
  /** Fin d'une prise : gardée (une boucle entière, rangée dans Mes sons, jouée par une piste Échantillonneur) ou annulée. */
  async function micFinish(keep) {
    const m = st.mic;
    const c = st.cur;
    st.mic = null;
    st.cur = null;
    if (!m || !c) return;
    const drop = (msg) => {
      const sc = scene();
      if (sc && sc.looper) sc.looper.layers = sc.looper.layers.filter((l) => l !== c.layer);
      if (msg) toast(msg, 4000);
      render();
    };
    let rec;
    try {
      rec = await m.pending;
    } catch (e) {
      return drop('Micro indisponible : autorise le micro pour ce site dans le navigateur.');
    }
    if (!keep || m.from == null) {
      rec.cancel();
      return drop(keep ? '' : 'Prise au micro annulée.');
    }
    c.layer.busy = true;
    render();
    try {
      const p = P();
      const n = steps();
      const tempo = SS.tempoOf(p);
      const out = await rec.stop({ from: m.from, secs: n * stepSec(), bars: p.bars, bpm: tempo });
      delete c.layer.busy;
      if (!scene() || !scene().looper.layers.includes(c.layer)) return; // retirée entre-temps
      const t = SS.newTrack({ type: 'instrument', family: 'sampler', instrument: 'boucle', name: c.layer.name, color: COLOR.mic }, p);
      // un seul pad : la prise entière, jouée au début de la boucle (seulement dans cette scène)
      t.sampler = { ...SS.sampler.settingsFor(out.src, { tempo }), mode: 'tranches', chop: { how: 'doigt' }, slices: [0] };
      t.events = [{ step: 0, len: n, notes: [SS.sampler.PAD_NOTE], vel: 1 }];
      p.tracks.push(t);
      c.layer.tracks.push(t.id);
      SS.audio.prepareTrack(t);
      app.renderAll();
      app.changed();
      render();
    } catch (e) {
      console.warn(e);
      delete c.layer.busy;
      drop('Prise au micro impossible : ' + e.message);
    }
  }
  /** Niveau du micro (onglet Micro) : un flux à part, seulement pour le vumètre. */
  const meter = { stream: null, an: null, src: null, buf: null };
  async function meterOn() {
    if (meter.stream || !navigator.mediaDevices) return;
    try {
      meter.stream = await SS.audioSession.mic({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      toast('Micro indisponible : autorise le micro pour ce site dans le navigateur.', 4000);
      return;
    }
    if (!dlg.open || st.src !== 'mic') return meterOff();
    const ctx = SS.audio.ensureCtx();
    meter.src = ctx.createMediaStreamSource(meter.stream);
    meter.an = ctx.createAnalyser();
    meter.an.fftSize = 1024;
    meter.buf = new Float32Array(meter.an.fftSize);
    meter.src.connect(meter.an);
  }
  function meterOff() {
    if (meter.src) meter.src.disconnect();
    if (meter.stream) meter.stream.getTracks().forEach((t) => t.stop());
    Object.assign(meter, { stream: null, an: null, src: null, buf: null });
  }
  function meterLevel() {
    if (!meter.an) return 0;
    meter.an.getFloatTimeDomainData(meter.buf);
    let pk = 0;
    for (let i = 0; i < meter.buf.length; i += 2) pk = Math.max(pk, Math.abs(meter.buf[i]));
    return pk;
  }

  /* ---------------- Affichage ---------------- */
  let renderT = 0;
  const renderSoon = () => {
    clearTimeout(renderT);
    renderT = setTimeout(render, 0);
  };
  let gridT = 0;
  const gridSoon = () => {
    clearTimeout(gridT);
    gridT = setTimeout(() => app.renderAll(), 60);
  };
  let laneT = 0;
  const laneSoon = () => {
    clearTimeout(laneT);
    laneT = setTimeout(() => {
      renderLanes();
      gridSoon();
    }, 40);
  };
  const BIG = {
    idle: () => (layers().length ? ['▶ Lecture', ''] : ['● Enregistrer', '']),
    count: () => ['1-2-3-4…', ''],
    rec: () => ['● Enregistre', st.free ? 'fermer la boucle' : ''],
    play: () => ['＋ Ajouter', 'une couche'],
    dub: () => {
      if (!st.mic) return ['● Ajoute…', 'garder'];
      const pos = posNow();
      return st.mic.end != null && pos != null && pos < st.mic.end - steps() ? ['● Micro', 'au début de la boucle'] : ['● Micro', 'une boucle entière'];
    },
  };
  /* ---------- Tonalité (scène du Looper) : les pads de Basse et Clavier jouent sa gamme ---------- */
  const KEY_TONICS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const KEY_MODES = [
    ['major', 'Majeur', ''],
    ['minor', 'Mineur', 'm'],
    ['harmonic', 'Harmonique', 'm h'],
    ['dorian', 'Dorien', 'dor'],
    ['phrygian', 'Phrygien', 'phr'],
    ['lydian', 'Lydien', 'lyd'],
    ['mixolydian', 'Mixolydien', 'mix'],
    ['phrygdom', 'Phryg. dom.', 'phr d'],
    ['locrian', 'Locrien', 'loc'],
  ];
  /** Tonalité de la scène du Looper (La mineur si la scène n'en a pas, comme les pads). */
  const curKey = () => SS.sceneKey(P(), scene() || undefined) || { tonic: 'A', mode: 'minor' };
  const keyShort = (k) => (SS.harmony.french(k.tonic) + ' ' + ((KEY_MODES.find((m) => m[0] === k.mode) || [])[2] || '')).trim();
  /**
   * Tempo et tonalité se changent à l'arrêt, même après les couches : Batterie, Basse et Clavier suivent (notes
   * transposées). Une couche Micro est un enregistrement : elle ne suivrait pas, on ne change plus rien.
   */
  const hasMic = () => loops().some((x) => x.looper.layers.some((l) => l.src === 'mic'));
  const lockWhy = () =>
    st.mode !== 'idle'
      ? 'Arrête la boucle (■) pour changer le tempo ou la tonalité.'
      : hasMic()
        ? 'Une couche Micro est un enregistrement : elle ne peut pas suivre un autre tempo ou une autre tonalité. Retire-la (×) pour les changer.'
        : '';
  const keyLocked = () => !!lockWhy();
  function setKey(k) {
    if (keyLocked() || !SS.harmony.valid(k) || !scene()) return;
    const from = curKey();
    // les couches de Basse et de Clavier déjà jouées passent dans la nouvelle tonalité (même degré de la gamme)
    const moved = layers()
      .filter((l) => l.src === 'bass' || l.src === 'keys' || L().isChord(l.src))
      .flatMap(layerTracks)
      .filter((t) => t.events && t.events.length);
    moved.forEach((t) => t.events.forEach((e) => (e.notes = e.notes.map((m) => L().transposeNote(m, from, k)))));
    // les autres boucles : leurs notes sont rangées dans leur scène
    loops().forEach((x) => {
      if (x !== scene())
        x.looper.layers
          .filter((l) => l.src !== 'drums' && l.src !== 'mic')
          .forEach((l) => l.tracks.forEach((id) => {
            const d = x.data && x.data[id];
            if (d && d.events) d.events.forEach((e) => (e.notes = e.notes.map((m) => L().transposeNote(m, from, k))));
          }));
      x.key = k;
    });
    if (moved.length) {
      renderLanes();
      gridSoon();
      app.changed();
    }
    render();
    renderKeyPop();
    renderChPop();
  }
  /** Nom d'une note de pad écrit dans la tonalité (Sol♯ en La majeur, La♭ en Fa mineur). */
  function noteInKey(m) {
    const name = SS.harmony.spell(curKey(), m);
    const pc = ((m % 12) + 12) % 12;
    const oct = Math.floor(m / 12) - 1 + (name[0] === 'B' && pc < 2 ? -1 : 0) + (name[0] === 'C' && pc > 9 ? 1 : 0);
    return SS.harmony.french(name) + oct;
  }
  function renderKeyPop() {
    const pop = $('#lpKeyPop');
    if (!pop || pop.hidden) return;
    const k = curKey();
    pop.innerHTML =
      `<div class="lp-keyrow">${KEY_TONICS.map((t) => `<button type="button" class="btn${k.tonic === t ? ' on' : ''}" data-t="${t}">${SS.harmony.french(t)}</button>`).join('')}</div>` +
      `<div class="lp-keyrow lp-modes">${KEY_MODES.map(([id, lab]) => `<button type="button" class="btn${k.mode === id ? ' on' : ''}" data-m="${id}">${lab}</button>`).join('')}</div>`;
  }

  /* ---------- Tempo : − / ＋, valeur, Tap tempo ---------- */
  const curTempo = () => st.tempo || (scene() ? SS.tempoOf(P(), scene()) : P().tempo);
  const tempoLocked = keyLocked;
  function setTempo(v) {
    if (tempoLocked() || !(v > 0)) return;
    st.tempo = Math.max(40, Math.min(240, Math.round(v)));
    // couches déjà là : la scène prend le nouveau tempo tout de suite (les notes sont en pas, elles suivent)
    if (loops().some((x) => x.looper.layers.length) && scene() && scene().tempo !== st.tempo) {
      loops().forEach((x) => (x.tempo = st.tempo));
      gridSoon();
      app.changed();
    }
    render();
  }
  let taps = [];
  /** Tap tempo : la moyenne des derniers écarts entre les touchers (on recommence après 2 s sans toucher). */
  function tapTempo() {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now);
    if (taps.length > 6) taps.shift();
    const b = $('#lpTap');
    b.classList.add('hit');
    setTimeout(() => b.classList.remove('hit'), 90);
    if (taps.length < 2) return;
    const gaps = taps.slice(1).map((t, i) => t - taps[i]);
    setTempo(60000 / (gaps.reduce((a, x) => a + x, 0) / gaps.length));
  }

  /** Volume d'une piste de couche : rangé dans la piste et appliqué tout de suite à sa tranche (le fader n'est lu qu'à sa création). */
  function setLayerVol(t, v) {
    t.volume = v;
    SS.audio.setTrackGain(t, v);
  }
  /* ---------- Fenêtre d'une couche (appui long) : son, volume, Dupliquer ---------- */
  let volAt = -1;
  function openVol(i, row) {
    const pop = $('#lpVolPop');
    if (!pop.hidden && volAt === i) return closePop();
    showPop(i, row);
  }
  function closePop() {
    $('#lpVolPop').hidden = true;
    dlg.querySelectorAll('.lp-layer.sel').forEach((el) => el.classList.remove('sel'));
  }
  function showPop(i, row) {
    const pop = $('#lpVolPop');
    volAt = i;
    const l = layers()[i];
    if (!l) return;
    $('#lpVolName').textContent = l.name;
    $('#lpVolDot').className = 'lp-dot ' + l.src;
    // une couche Micro est un enregistrement : pas de son à choisir
    $('#lpVolSndRow').hidden = l.src === 'mic';
    if (l.src !== 'mic') showLayerSound(l.src, layerSound(l));
    pop.hidden = false;
    dlg.querySelectorAll('.lp-layer').forEach((el) => el.classList.toggle('sel', el === row));
    // sous la couche touchée (au-dessus si elle est trop bas, sans sortir de la fenêtre)
    const r = row.getBoundingClientRect();
    const d = dlg.getBoundingClientRect();
    const below = r.bottom - d.top + 4;
    const top = below + pop.offsetHeight > d.height - 8 ? r.top - d.top - pop.offsetHeight - 4 : below;
    pop.style.top = `${top < 8 ? Math.max(8, d.height - pop.offsetHeight - 8) : top}px`;
    showVol();
  }
  function showVol() {
    const ts = layerTracks(layers()[volAt] || { tracks: [] });
    const v = ts.length ? Math.round(ts[0].volume * 100) : 80;
    /** @type {HTMLInputElement} */ ($('#lpVolIn')).value = String(v);
    $('#lpVolV').textContent = String(v);
  }
  function setVol(v, done) {
    const l = layers()[volAt];
    if (!l) return;
    v = Math.max(0, Math.min(150, Math.round(v)));
    layerTracks(l).forEach((t) => setLayerVol(t, v / 100));
    $('#lpVolV').textContent = String(v);
    const rng = dlg.querySelector(`.lp-layer[data-i="${volAt}"] input[type=range]`);
    if (rng) /** @type {HTMLInputElement} */ (rng).value = String(v);
    if (done) {
      app.renderAll();
      app.changed();
    }
  }

  /** Son joué par une couche, lu sur ses pistes (la Grille a pu le changer) : un kit pour la batterie. */
  function layerSound(l) {
    const ts = layerTracks(l);
    if (!ts.length) return st.cur && st.cur.layer === l ? st.cur.sound : null;
    if (l.src === 'drums') {
      // le kit le plus fréquent : un élément absent du kit est emprunté à un autre
      const n = new Map();
      ts.forEach((t) => {
        const k = SS.Band.kitOfTrack(t);
        if (k) n.set(k, (n.get(k) || 0) + 1);
      });
      return [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || null;
    }
    const t = ts[0];
    return t.family === 'analog' && t.instrument === 'juno106' ? 'j:' + t.junoPatch : t.instrument;
  }
  /** Ce qui fait le son d'une piste (remplacé quand on en change) ; le reste (notes, volume, nom) ne bouge pas. */
  const SOUND_KEYS = ['source', 'sound', 'machine', 'bank', 'variant', 'fx', 'family', 'instrument', 'sfv', 'junoPatch', 'octave', 'sd'];
  let soundSeq = 0;
  /** Change le son d'une couche déjà enregistrée, même pendant que la boucle tourne. */
  async function setLayerSound(layer, sound) {
    if (!layer || layer.src === 'mic' || !sound) return false;
    const seq = ++soundSeq;
    const p = P();
    const src = layer.src;
    const next = layerTracks(layer).map((t) => {
      if (src === 'drums') {
        const po = SS.Band.pieceOpts(sound, t.sound);
        return { t, n: SS.newTrack({ ...po.opts, name: `${layer.name} · ${po.label}`, color: t.color }, p) };
      }
      return { t, n: SS.newTrack({ ...SS.Band.choiceOpts(sound), name: t.name, color: t.color }, p) };
    });
    // le nouveau son est chargé avant de remplacer l'ancien : pas de trou dans la boucle
    SS.audio.ensureCtx();
    await Promise.all(next.map(({ t, n }) => SS.audio.preparePreview(n, src === 'drums' ? null : [...new Set((t.events || []).flatMap((e) => e.notes))]).catch(() => {})));
    if (seq !== soundSeq) return false; // un autre son a été choisi entre-temps
    next.forEach(({ t, n }) => {
      if (!p.tracks.includes(t)) return;
      // Nappe et Guitare : tenue, attaque et gratté de la couche restent
      const sd = L().isChord(src) ? t.sd : null;
      SS.audio.removeTrack(t.id);
      SOUND_KEYS.forEach((k) => delete t[k]);
      SOUND_KEYS.forEach((k) => n[k] !== undefined && (t[k] = n[k]));
      if (sd) t.sd = sd;
      t.name = n.name;
      applyLayerFx(layer, [t]); // le phaser ou le flanger gardé reste sur la couche
      SS.audio.prepareTrack(t);
      SS.audio.ensureBus(t);
    });
    if (st.cur && st.cur.layer === layer) st.cur.sound = sound;
    if (st.fx && st.fxLayer === layer) fxTarget(layer);
    if (!$('#lpVolPop').hidden && layers()[volAt] === layer) showLayerSound(layer.src, sound);
    app.renderAll();
    app.changed();
    render();
    return true;
  }
  /** Son suivant (d = 1) ou précédent (-1) de la couche de la fenêtre, dans l'ordre du panneau. */
  async function stepSound(d) {
    const l = layers()[volAt];
    if (!l || l.src === 'mic') return;
    const next = SS.soundPanel.neighbour(l.src, sndItems(l.src), $('#lpVolSnd').dataset.tok, d);
    showLayerSound(l.src, next);
    await setLayerSound(l, next);
  }
  function showLayerSound(src, tok) {
    const b = $('#lpVolSnd');
    b.dataset.tok = tok || '';
    b.textContent = tok ? soundLabel(tok, src) : '—';
    b.setAttribute('aria-label', 'Son de la couche : ' + b.textContent);
  }

  /* ---------- Panneau des sons (js/soundpanel.js) : recherche et catégories, la boucle continue ---------- */
  let snd = null; // { layer, pad, layerSound } : la couche visée et les sons à l'ouverture
  let sndPanel = null;
  let both = true; // le son choisi va aussi sur la couche déjà enregistrée
  /** Les sons d'une source pour le panneau (ceux de ses familles, plus le son en cours s'il n'y est pas). */
  function sndItems(src) {
    const toks = SS.phoneSounds.allOf(src);
    const cur = soundOf(src);
    if (cur && !toks.includes(cur)) toks.push(cur);
    return toks.map((tok) => ({ tok, ...SS.phoneSounds.info(tok, src) }));
  }
  /** La couche que le nouveau son peut changer : celle de la prise en cours, sinon la dernière de cet instrument. */
  function sndLayer(src) {
    if (src === 'mic') return null;
    if (st.cur && st.cur.layer.src === src) return st.cur.layer;
    return [...layers()].reverse().find((l) => l.src === src) || null;
  }
  /** Pendant une prise, les pads sonnent par la couche : le son va forcément aux deux. */
  const toBoth = (layer) => !!layer && (both || !!(st.cur && st.cur.layer === layer));
  function chooseSound(sound, layer) {
    const src = st.src;
    const old = soundOf(src);
    st.sound[src] = sound;
    savePrefs();
    if (old !== sound) dropPreviews(src, old);
    preload();
    const done = toBoth(layer) ? setLayerSound(layer, sound) : null;
    render();
    renderSnd();
    return done;
  }
  function openSnd(layer) {
    if (layer) {
      if (layer.src === 'mic') return;
      if (app.modes) setView('pads');
      st.src = layer.src;
      both = true;
      meterOff();
    } else layer = sndLayer(st.src);
    if (st.src === 'mic' || st.fx) return;
    closePop();
    $('#lpChPop').hidden = true;
    snd = { layer, pad: soundOf(st.src), layerSound: layer ? layerSound(layer) : null };
    if (!sndPanel) sndPanel = SS.soundPanel.create($('#lpSndBody'), { kind: () => st.src, items: () => sndItems(st.src), current: () => soundOf(st.src), onPick: (tok) => chooseSound(tok, snd.layer) });
    dlg.classList.add('sndmode');
    $('#lpSnd').hidden = false;
    preload();
    render();
    renderSnd();
    sndPanel.reset();
  }
  function closeSnd() {
    snd = null;
    if (!dlg) return;
    dlg.classList.remove('sndmode');
    $('#lpSnd').hidden = true;
    render();
  }
  /** « Mes pads seulement » rend à la couche son son d'avant ; « Pads + couche » lui donne celui des pads. */
  function setBoth(on) {
    both = on;
    const l = snd && snd.layer;
    if (l) setLayerSound(l, on ? soundOf(st.src) : snd.layerSound);
    renderSnd();
  }
  function backSound() {
    if (!snd) return;
    const src = st.src;
    const old = soundOf(src);
    st.sound[src] = snd.pad;
    savePrefs();
    if (old !== snd.pad) dropPreviews(src, old);
    preload();
    if (snd.layer && snd.layerSound) setLayerSound(snd.layer, snd.layerSound);
    render();
    renderSnd();
    sndPanel.render();
  }
  function renderSnd() {
    if (!snd) return;
    const src = st.src;
    const sc = scene();
    const on = st.mode !== 'idle';
    $('#lpSndNow').innerHTML = `<span class="lp-dot ${src}"></span>${esc(L().srcOf(src).label)}${on && sc ? ` · ${esc(sc.name)} en cours` : ''}`;
    $('#lpSndStop').disabled = !on;
    const l = snd.layer && layers().includes(snd.layer) ? snd.layer : null;
    const recording = !!(l && st.cur && st.cur.layer === l);
    $('#lpSndTo').hidden = !l || recording;
    if (l) $('#lpSndLayer').textContent = `Pads + couche « ${l.name} »`;
    $('#lpSndTo').querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.both === '1') === both));
    const back = soundOf(src) !== snd.pad;
    $('#lpSndBack').hidden = !back;
    if (back) $('#lpSndBack').textContent = `↶ Revenir à « ${soundLabel(snd.pad, src)} »`;
  }

  /** Copie d'une couche (mêmes notes, même son) en bas de la liste de la même boucle. */
  function duplicateLayer(layer) {
    const p = P();
    const ls = layers();
    if (!layer || !ls.includes(layer)) return null;
    if (layer.busy) return void toast('Attends la fin de la prise au micro.', 2500);
    if (ls.length >= 64) return void toast('64 couches au plus.', 2500);
    clearSolo();
    const copy = { name: L().layerName(ls, layer.src), src: layer.src, tracks: [], ...(layer.fx ? { fx: JSON.parse(JSON.stringify(layer.fx)) } : {}) };
    layerTracks(layer).forEach((t) => {
      const c = JSON.parse(JSON.stringify(t));
      c.id = SS.uid();
      c.name = t.name.startsWith(layer.name) ? copy.name + t.name.slice(layer.name.length) : copy.name;
      p.tracks.push(c);
      SS.audio.prepareTrack(c);
      copy.tracks.push(c.id);
    });
    if (!copy.tracks.length) return null;
    ls.push(copy);
    st.redo = [];
    app.renderAll();
    app.changed();
    render();
    return copy;
  }

  /* ---------- Réglages de la Nappe et de la Guitare (⚙) ---------- */
  /** Change des réglages de la source en cours (Nappe ou Guitare) ; quiet : sans redessiner la fenêtre (curseur du volume). */
  function setCh(patch, quiet) {
    const src = st.src;
    if (!L().isChord(src)) return;
    st.ch = { ...(st.ch || {}), [src]: { ...chOf(src), ...patch } };
    savePrefs();
    if ('vol' in patch) {
      // le volume s'entend tout de suite sur les pistes d'écoute (et la prochaine couche le prend)
      preview.forEach((t, k) => k.startsWith(src + '|') && setLayerVol(t, chOf(src).vol / 100));
      const v = dlg.querySelector('#lpChVolV');
      if (v) v.textContent = String(chOf(src).vol);
    }
    dropStale(src);
    preload();
    if (quiet) return;
    render();
    renderChPop();
  }
  const ATTACK_LABELS = [['soft', 'Douce'], ['mid', 'Moyenne'], ['hard', 'Franche']];
  const RATE_LABELS = [[0, 'Une fois'], [2, '♪ Croches'], [1, '♬ Doubles']];
  function renderChPop() {
    const pop = $('#lpChPop');
    if (!pop || pop.hidden) return;
    if (!L().isChord(st.src)) return void (pop.hidden = true);
    const o = chOf(st.src);
    const seg = (name, list, cur) => `<div class="lp-seg">${list.map(([v, lab]) => `<button type="button" class="btn${String(cur) === String(v) ? ' on' : ''}" data-c="${name}" data-v="${v}">${lab}</button>`).join('')}</div>`;
    const line = (lab, html) => `<div class="lp-chline"><span class="lp-chlab">${lab}</span>${html}</div>`;
    const low = noteInKey(L().chordLow(curKey(), st.src, o.inv));
    let html =
      `<div class="lp-chtitle"><span class="lp-dot ${st.src}"></span>${esc(L().srcOf(st.src).label)}<span id="lpChHelp"></span></div>` +
      line('Hauteur', `<button type="button" class="btn" data-c="inv" data-v="-1" aria-label="Plus grave">−</button><b class="lp-chval">${esc(low)}</b><button type="button" class="btn" data-c="inv" data-v="1" aria-label="Plus aigu">＋</button>`) +
      line('Accords du haut', seg('color', L().CHORD_COLORS.map((c) => [c.id, c.label]), o.color)) +
      line('Volume', `<button type="button" class="btn" data-c="vol" data-v="-10" aria-label="Moins fort">−</button><input type="range" id="lpChVol" min="0" max="150" step="1" value="${o.vol}" aria-label="Volume"><button type="button" class="btn" data-c="vol" data-v="10" aria-label="Plus fort">＋</button><b class="lp-chval" id="lpChVolV">${o.vol}</b>`);
    if (st.src === 'pad')
      html +=
        line('Tenue', seg('latch', [[0, 'Doigt posé'], [1, 'Jusqu’au suivant']], o.latch ? 1 : 0)) +
        line('Attaque', seg('attack', ATTACK_LABELS, o.attack));
    else
      html +=
        line('Jeu', seg('strum', [[1, 'Gratté'], [0, 'Plaqué']], o.strum ? 1 : 0)) +
        line('Rythme', seg('rate', RATE_LABELS, o.rate || 0)) +
        line('Étouffé', seg('mute', [[0, 'Non'], [1, 'Oui']], o.mute ? 1 : 0));
    pop.innerHTML = html;
    $('#lpChHelp').append(
      SS.helpTip(
        st.src === 'pad'
          ? 'Les 16 pads jouent les accords de la tonalité de la scène : en bas les 7 accords de la gamme et la tonique à l’octave, en haut les mêmes avec la couleur choisie. Hauteur : un renversement par cran (la note la plus grave est affichée). Volume : celui de la prochaine couche (ensuite, appui long sur la couche). Tenue « Jusqu’au suivant » : l’accord tient sans garder le doigt, jusqu’au pad suivant (le même pad l’arrête).'
          : 'Les 16 pads jouent les accords de la tonalité de la scène : en bas les 7 accords de la gamme et la tonique à l’octave, en haut les mêmes avec la couleur choisie. Hauteur : un renversement par cran (la note la plus grave est affichée). Gratté : vers le bas sur le temps, vers le haut sur le contretemps. Rythme : tant que le pad est tenu, l’accord est regratté en croches ou en doubles croches, calé sur le tempo. Étouffé : la paume sur les cordes.',
        L().srcOf(st.src).label
      )
    );
  }
  function onChPop(e) {
    const b = e.target instanceof Element ? e.target.closest('button[data-c]') : null;
    if (!b) return;
    const c = /** @type {HTMLElement} */ (b).dataset.c;
    const v = /** @type {HTMLElement} */ (b).dataset.v;
    const o = chOf(st.src);
    if (c === 'inv') return setCh({ inv: Math.max(L().INV_MIN, Math.min(L().INV_MAX, o.inv + +v)) });
    if (c === 'vol') return setCh({ vol: Math.max(0, Math.min(150, o.vol + +v)) });
    if (c === 'color' || c === 'attack') return setCh({ [c]: v });
    if (c === 'rate') return setCh({ rate: +v });
    setCh({ [c]: v === '1' });
  }

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'lp-dialog';
    dlg.setAttribute('aria-label', 'Looper');
    const lens = L().LENGTHS.map((n) => `<option value="${n}">${n ? n + ' mes.' : 'Libre'}</option>`).join('');
    dlg.innerHTML = `<div class="lp-top">
        <h2>⟲<span class="lp-long"> Looper</span></h2><span class="lp-scene" id="lpScene"></span><span class="spacer"></span>
        <button type="button" class="btn lp-key" id="lpKey" aria-haspopup="true" aria-label="Tonalité"></button>
        <button type="button" class="btn lp-tempo" id="lpTempo" aria-haspopup="true" aria-label="Tempo"><span class="lp-long">Tempo </span><b id="lpTempoV"></b></button>
        <label class="lp-field"><span class="lp-long">Longueur</span> <select id="lpLen" aria-label="Longueur">${lens}</select></label>
        <button type="button" class="btn lp-tog" id="lpClick" aria-label="Clic">♩<span class="lp-long"> Clic</span></button>
        <button type="button" class="btn lp-tog" id="lpCount" aria-label="Décompte"><span class="lp-nm">Décompte</span>1-2-3-4</button>
        <button type="button" class="btn lp-tog" id="lpQuant" aria-label="Calé">⌗<span class="lp-long"> Calé</span></button>
        <span id="lpHelpTop"></span>
        <button type="button" class="btn btn-icon" id="lpClose" aria-label="Fermer le Looper">✕</button>
      </div>
      <div class="lp-keypop" id="lpKeyPop" hidden></div>
      <div class="lp-keypop lp-volpop" id="lpVolPop" hidden><div class="lp-volname"><span id="lpVolDot"></span><span id="lpVolName"></span><span class="spacer"></span><button type="button" class="btn" id="lpVolClose" aria-label="Fermer">✕</button></div>
        <div class="lp-sndrow" id="lpVolSndRow"><button type="button" class="btn" data-snd="-1" aria-label="Son précédent">‹</button><button type="button" class="btn lp-sndname" id="lpVolSnd" aria-haspopup="true"></button><button type="button" class="btn" data-snd="1" aria-label="Son suivant">›</button></div>
        <div class="lp-volrow"><button type="button" class="btn" data-dv="-10" aria-label="Moins fort">−</button><input type="range" id="lpVolIn" min="0" max="150" step="1" aria-label="Volume"><button type="button" class="btn" data-dv="10" aria-label="Plus fort">＋</button><b id="lpVolV"></b></div>
        <button type="button" class="btn lp-dup" id="lpDup">⧉ Dupliquer</button>
        <div class="lp-poprow" id="lpPopRow" hidden><button type="button" class="btn" id="lpPopEdit">✎ Notes</button><button type="button" class="btn" id="lpPopDel">× Retirer</button></div>
      </div>
      <div class="lp-keypop lp-chpop" id="lpChPop" hidden></div>
      <div class="lp-keypop lp-looppop" id="lpLoopPop" hidden></div>
      <div class="lp-keypop lp-tempop" id="lpTempoPop" hidden>
        <div class="lp-tempo-row"><button type="button" class="btn" data-d="-1" aria-label="Tempo moins un">−</button><input id="lpTempoIn" type="number" min="40" max="240" step="1" inputmode="numeric" aria-label="Tempo"><button type="button" class="btn" data-d="1" aria-label="Tempo plus un">＋</button></div>
        <button type="button" class="btn lp-tap" id="lpTap">Tap tempo</button>
      </div>
      <div class="lp-body">
        <div class="lp-ped">
          <button type="button" class="lp-big" id="lpBig"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" class="lp-ring" id="lpRing"/></svg><span class="lp-big-t" id="lpBigT"></span><small id="lpBigS"></small></button>
          <div class="lp-posrow"><div class="lp-pos" id="lpPos">—</div><div class="lp-beats" id="lpBeats"></div></div>
          <div class="lp-row">
            <button type="button" class="btn" id="lpStop" aria-label="Stop">■<span class="lp-long"> Stop</span></button>
            <button type="button" class="btn" id="lpUndo" title="Retirer la dernière couche (Ctrl+Z)" aria-label="Annuler">↶<span class="lp-long"> Annuler</span></button>
            <button type="button" class="btn" id="lpRedo" title="Remettre la couche retirée">↷</button>
            <button type="button" class="btn" id="lpClear">Tout effacer</button>
            <button type="button" class="btn" id="lpToSong">→ Chanson</button>
            <button type="button" class="btn" id="lpToJam" title="Jouer en Session jam avec ces boucles" hidden>♫ Jam</button>
          </div>
        </div>
        <div class="lp-main">
          <div class="lp-loops" id="lpLoops"></div>
          <div class="lp-views" id="lpViews" hidden><button type="button" class="btn" data-view="pads">▦ Pads</button><button type="button" class="btn" data-view="mix">🎚 Mixeur</button><button type="button" class="btn" data-view="fx">✦ Effets</button></div>
          <div class="lp-layers" id="lpLayers"></div>
          <div class="lp-head lp-srcs"><span class="lp-tabs" id="lpTabs"></span><span id="lpHelpSrc"></span><span class="spacer"></span><span class="lp-sndpick" id="lpSound"><button type="button" class="btn" data-snd="-1" aria-label="Son précédent">‹</button><button type="button" class="btn lp-sndname" id="lpSndBtn" aria-haspopup="true"></button><button type="button" class="btn" data-snd="1" aria-label="Son suivant">›</button></span><span class="lp-kb" id="lpKb"><button type="button" class="btn" id="lpChroma" aria-label="Notes des pads"></button><button type="button" class="btn" id="lpOctDn" aria-label="Octave plus grave">−</button><span class="lp-oct" id="lpOct" title="Octave de la note la plus grave"></span><button type="button" class="btn" id="lpOctUp" aria-label="Octave plus aiguë">＋</button></span><span class="lp-kb lp-ch" id="lpCh"><button type="button" class="btn" id="lpChSet" aria-haspopup="true" aria-label="Réglages">⚙</button><button type="button" class="btn" id="lpInvDn" aria-label="Accords plus graves">−</button><span class="lp-oct lp-low" id="lpLow" title="Note la plus grave des accords"></span><button type="button" class="btn" id="lpInvUp" aria-label="Accords plus aigus">＋</button></span><span class="lp-fxbar" id="lpFxBar" hidden><span class="lp-fxtgt" id="lpFxTgt"></span><button type="button" class="btn lp-tog" id="lpFxLock" aria-label="Tenir les effets">🔒<span class="lp-long"> Tenir</span></button><span id="lpFxHelp"></span></span><button type="button" class="btn lp-fxb" id="lpFx" aria-label="Effets au doigt">✦</button></div>
          <div class="lp-snd" id="lpSnd" hidden>
            <div class="lp-sndhead"><span class="lp-sndnow" id="lpSndNow"></span><span class="spacer"></span><button type="button" class="btn" id="lpSndStop" aria-label="Stop">■</button><button type="button" class="btn" id="lpSndOk">✓ OK</button></div>
            <div class="lp-sndto" id="lpSndTo"><button type="button" class="btn" data-both="0">Mes pads seulement</button><button type="button" class="btn" data-both="1" id="lpSndLayer"></button></div>
            <div class="lp-sndbody" id="lpSndBody"></div>
            <button type="button" class="btn lp-sndback" id="lpSndBack" hidden></button>
          </div>
          <div class="lp-pads" id="lpPads"></div>
        </div>
      </div>`;
    document.body.append(dlg);
    $('#lpHelpTop').append(SS.helpTip('Longueur : Libre = la boucle prend la longueur de la 1re prise (1, 2, 4, 8 ou 16 mesures). 1-2-3-4 : une mesure de décompte avant la 1re prise et avant ▶ Lecture. Calé : les notes jouées tombent sur la double croche la plus proche. Le tempo et la tonalité sont ceux de la scène du Looper ; les pads de Basse et Clavier jouent la gamme de la tonalité. On les change à l’arrêt, même après les couches : Batterie, Basse et Clavier suivent (notes transposées) ; pas avec une couche Micro, qui est un enregistrement. Chaque passage enregistré est une couche : double toucher (à l’arrêt) pour voir et modifier ses notes (− / ＋ ½ ton les transpose toutes), appui long pour son volume, M la coupe, le curseur règle son volume, × la retire (↷ la remet). Les couches sont des pistes de la Grille, dans la scène « Looper » ; « → Chanson » ajoute cette scène à l’arrangement. Boucles A, B, C, D : ＋ en crée une (vide ou copie de la boucle en cours) ; en jouant, toucher une boucle la fait partir à la fin de la boucle en cours (une 2e fois : au temps suivant ; touches F1 à F4) ; appui long : renommer, dupliquer, déplacer, longueur, effacer. Chaque boucle est une scène.', 'Looper'));
    $('#lpHelpSrc').append(SS.helpTip('Avec quoi on joue la prochaine couche. Pads à la souris ou au doigt, touches 1 2 3 4, A Z E R, Q S D F, W X C V (à la place des pads), ou clavier MIDI branché. Basse et Clavier : les pads jouent la gamme de la scène (Gamme) ou toutes les notes demi-ton par demi-ton (Notes) ; − et ＋ changent d’octave (au milieu : l’octave de la note la plus grave). Nappe et Guitare : chaque pad joue un accord de la tonalité ; − et ＋ changent sa hauteur, ⚙ ouvre les réglages. Espace : le gros bouton.', 'Jouer'));
    $('#lpBig').addEventListener('click', press);
    $('#lpStop').addEventListener('click', stopAll);
    $('#lpUndo').addEventListener('click', undo);
    $('#lpRedo').addEventListener('click', restoreLayer);
    $('#lpClear').addEventListener('click', clearAll);
    $('#lpToJam').addEventListener('click', () => app.toJam());
    $('#lpClose').addEventListener('click', () => dlg.close());
    $('#lpToSong').addEventListener('click', toSong);
    $('#lpKey').addEventListener('click', () => {
      if (keyLocked()) return toast(lockWhy(), 3500);
      const pop = $('#lpKeyPop');
      pop.hidden = !pop.hidden;
      if (!pop.hidden) renderKeyPop();
    });
    // toucher ailleurs ferme le choix de tonalité et celui du tempo
    dlg.addEventListener('pointerdown', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (t && !t.closest('#lpKeyPop, #lpKey')) $('#lpKeyPop').hidden = true;
      if (t && !t.closest('#lpTempoPop, #lpTempo')) $('#lpTempoPop').hidden = true;
      if (t && !t.closest('#lpVolPop')) closePop();
      if (t && !t.closest('#lpChPop, #lpChSet')) $('#lpChPop').hidden = true;
      if (t && !t.closest('#lpLoopPop, #lpLoops')) $('#lpLoopPop').hidden = true;
    });
    // boucles : toucher = choisir / mettre en file ; appui long = menu de la boucle ; ＋ = nouvelle boucle
    let lpLoop = null;
    $('#lpLoops').addEventListener('pointerdown', (e) => {
      const b = e.target instanceof Element ? e.target.closest('.lp-loop') : null;
      if (lpLoop) clearTimeout(lpLoop.timer);
      lpLoop = null;
      if (!b || b.dataset.l === '+') return;
      const o = { x: e.clientX, y: e.clientY, fired: false, timer: 0 };
      o.timer = setTimeout(() => {
        o.fired = true;
        if (navigator.vibrate) navigator.vibrate(10);
        openLoopPop(loops()[+(/** @type {HTMLElement} */ (b)).dataset.l]);
      }, 450);
      lpLoop = o;
    });
    $('#lpLoops').addEventListener('pointermove', (e) => {
      if (lpLoop && !lpLoop.fired && Math.hypot(e.clientX - lpLoop.x, e.clientY - lpLoop.y) > 10) clearTimeout(lpLoop.timer);
    });
    $('#lpLoops').addEventListener('pointercancel', () => lpLoop && clearTimeout(lpLoop.timer));
    $('#lpLoops').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('.lp-loop') : null;
      const held = lpLoop && lpLoop.fired;
      if (lpLoop) clearTimeout(lpLoop.timer);
      lpLoop = null;
      if (!b || held) return;
      if (/** @type {HTMLElement} */ (b).dataset.l === '+') return openLoopPop(null);
      tapLoop(+(/** @type {HTMLElement} */ (b)).dataset.l);
    });
    $('#lpLoopPop').addEventListener('click', onLoopPop);
    $('#lpLoopPop').addEventListener('change', (e) => {
      const t = /** @type {HTMLInputElement} */ (e.target);
      if (t.id === 'lpLoopName' && loopPop.sc) renameLoop(loopPop.sc, t.value);
    });
    $('#lpTempo').addEventListener('click', () => {
      if (tempoLocked()) return toast(lockWhy(), 3500);
      const pop = $('#lpTempoPop');
      pop.hidden = !pop.hidden;
      $('#lpKeyPop').hidden = true;
      taps = [];
      render();
    });
    let hold = 0;
    const stopHold = () => clearTimeout(hold);
    $('#lpTempoPop').addEventListener('pointerdown', (e) => {
      const b = e.target instanceof Element ? e.target.closest('button[data-d]') : null;
      if (!b) return;
      // − / ＋ : un pas par toucher, puis de plus en plus vite si on tient
      const d = +b.dataset.d;
      let wait = 400;
      const step = () => {
        setTempo(curTempo() + d);
        hold = setTimeout(step, (wait = Math.max(50, wait * 0.7)));
      };
      stopHold();
      step();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((k) => $('#lpTempoPop').addEventListener(k, stopHold));
    $('#lpTempoIn').addEventListener('change', (e) => setTempo(Math.round(+(/** @type {HTMLInputElement} */ (e.target).value))));
    $('#lpTap').addEventListener('pointerdown', tapTempo);
    $('#lpVolIn').addEventListener('input', (e) => setVol(+(/** @type {HTMLInputElement} */ (e.target).value), false));
    $('#lpVolIn').addEventListener('change', (e) => setVol(+(/** @type {HTMLInputElement} */ (e.target).value), true));
    $('#lpVolClose').addEventListener('click', closePop);
    $('#lpVolSnd').addEventListener('click', () => {
      const l = layers()[volAt];
      closePop();
      openSnd(l);
    });
    $('#lpDup').addEventListener('click', () => {
      // la fenêtre passe sur la copie : on lui change de son tout de suite
      if (!duplicateLayer(layers()[volAt])) return;
      const i = layers().length - 1;
      const row = dlg.querySelector(`.lp-layer[data-i="${i}"]`);
      if (!row) return;
      row.scrollIntoView({ block: 'nearest' });
      showPop(i, row);
    });
    $('#lpVolPop').addEventListener('click', (e) => {
      const s = e.target instanceof Element ? e.target.closest('button[data-snd]') : null;
      if (s) return stepSound(+(/** @type {HTMLElement} */ (s)).dataset.snd);
      const b = e.target instanceof Element ? e.target.closest('button[data-dv]') : null;
      if (!b) return;
      setVol(+(/** @type {HTMLInputElement} */ ($('#lpVolIn')).value) + +(/** @type {HTMLElement} */ (b).dataset.dv), true);
      showVol();
    });
    $('#lpKeyPop').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('button') : null;
      if (!b || !scene()) return;
      const k = { ...curKey() };
      if (b.dataset.t) k.tonic = b.dataset.t;
      if (b.dataset.m) k.mode = b.dataset.m;
      setKey(k);
    });
    $('#lpLen').addEventListener('change', (e) => {
      st.len = +e.target.value;
      savePrefs();
    });
    const tog = (id, k) =>
      $(id).addEventListener('click', () => {
        st[k] = !st[k];
        if (k === 'click' && st.mode !== 'idle') SS.audio.setMetronome(st.click);
        savePrefs();
        render();
      });
    tog('#lpClick', 'click');
    tog('#lpCount', 'count');
    tog('#lpQuant', 'quant');
    $('#lpTabs').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-s]');
      if (!b) return;
      st.src = b.dataset.s;
      if (st.fx) setFx(false);
      $('#lpChPop').hidden = true;
      if (st.src === 'mic') meterOn();
      else meterOff();
      preload();
      render();
    });
    // pads de Basse / Clavier : la gamme ou toutes les notes (demi-tons), une octave plus grave ou plus aiguë
    const kb = (f) => {
      if (st.src !== 'bass' && st.src !== 'keys') return;
      if (!st.kb) st.kb = { bass: { chroma: false, oct: 0 }, keys: { chroma: false, oct: 0 } };
      st.kb[st.src] = f({ ...kbOf(st.src) });
      savePrefs();
      preload();
      render();
    };
    $('#lpChroma').addEventListener('click', () => kb((k) => ({ ...k, chroma: !k.chroma })));
    $('#lpOctDn').addEventListener('click', () => kb((k) => ({ ...k, oct: Math.max(-2, (k.oct || 0) - 1) })));
    $('#lpOctUp').addEventListener('click', () => kb((k) => ({ ...k, oct: Math.min(2, (k.oct || 0) + 1) })));
    // Nappe et Guitare : hauteur des accords (un renversement par cran) et fenêtre des réglages
    $('#lpInvDn').addEventListener('click', () => setCh({ inv: Math.max(L().INV_MIN, chOf(st.src).inv - 1) }));
    $('#lpInvUp').addEventListener('click', () => setCh({ inv: Math.min(L().INV_MAX, chOf(st.src).inv + 1) }));
    $('#lpChSet').addEventListener('click', () => {
      const pop = $('#lpChPop');
      pop.hidden = !pop.hidden;
      renderChPop();
    });
    $('#lpChPop').addEventListener('click', onChPop);
    $('#lpChPop').addEventListener('input', (e) => {
      const t = /** @type {HTMLInputElement} */ (e.target);
      if (t.id === 'lpChVol') setCh({ vol: +t.value }, true);
    });
    $('#lpSound').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? /** @type {HTMLElement} */ (e.target.closest('button')) : null;
      if (!b) return;
      if (b.id === 'lpSndBtn') return openSnd();
      const layer = sndLayer(st.src);
      chooseSound(SS.soundPanel.neighbour(st.src, sndItems(st.src), soundOf(st.src), +b.dataset.snd), layer);
    });
    $('#lpSndOk').addEventListener('click', closeSnd);
    $('#lpSndStop').addEventListener('click', stopAll);
    $('#lpSndTo').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? /** @type {HTMLElement} */ (e.target.closest('button[data-both]')) : null;
      if (b) setBoth(b.dataset.both === '1');
    });
    $('#lpSndBack').addEventListener('click', backSound);
    // Échap ferme d'abord le panneau des sons, pas le Looper
    dlg.addEventListener('cancel', (e) => {
      if (!snd) return;
      e.preventDefault();
      closeSnd();
    });
    const pads = $('#lpPads');
    pads.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.lp-pad');
      if (!b) return;
      e.preventDefault();
      pads.setPointerCapture(e.pointerId);
      padOn('pad:' + e.pointerId, +b.dataset.i, null, 0.85);
    });
    // appui long sur un pad : ni sélection du texte, ni menu, ni loupe (cela coupait le jeu au doigt)
    pads.addEventListener('touchstart', (e) => e.target.closest('.lp-pad') && e.cancelable && e.preventDefault(), { passive: false });
    const inField = (e) => !!(e.target instanceof Element && e.target.closest('input, select'));
    dlg.addEventListener('contextmenu', (e) => !inField(e) && e.preventDefault());
    dlg.addEventListener('selectstart', (e) => !inField(e) && e.preventDefault());
    const up = (e) => padOff('pad:' + e.pointerId);
    pads.addEventListener('pointerup', up);
    pads.addEventListener('pointercancel', up);
    fxWire(pads);
    $('#lpFx').addEventListener('click', () => setFx(!st.fx));
    dlg.classList.toggle('lp-modes', !!app.modes);
    $('#lpViews').hidden = !app.modes;
    if (app.modes) $('#lpViews').append($('#lpHelpTop')); // téléphone : le « ? » au bout des onglets, la place va aux noms du haut
    $('#lpPopRow').hidden = !app.modes;
    $('#lpViews').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('button[data-view]') : null;
      if (b) setView(/** @type {HTMLElement} */ (b).dataset.view);
    });
    $('#lpPopEdit').addEventListener('click', () => {
      const l = layers()[volAt];
      closePop();
      openEdit(l);
    });
    $('#lpPopDel').addEventListener('click', () => {
      const l = layers()[volAt];
      if (l) removeLayer(l);
    });
    $('#lpFxLock').addEventListener('click', () => {
      SS.perfFx.lock(!(SS.perfFx.state() || {}).tenir);
      renderFx();
    });
    $('#lpFxTgt').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('button[data-t]') : null;
      if (!b) return;
      if (b.dataset.t === 'all') return fxTarget(null);
      if (app.modes) return fxTarget(layers()[+b.dataset.t]);
      if (!st.fxLayer) toast('Touche une couche : les effets n’agiront que sur elle.', 3000);
    });
    $('#lpFxHelp').append(SS.helpTip('Effets au doigt, pendant que la boucle tourne. La surface : glisser à gauche étouffe le son (filtre qui garde le grave), à droite l’affine (filtre qui garde l’aigu), au milieu rien ; plus haut, plus d’écho et de résonance. ◠ Filtre (on / off) : la surface règle le cut off (gauche fermé, droite ouvert) et la résonance (vers le haut). ◍ Phaser et ≋ Flanger (on / off) : la surface règle la vitesse (gauche lent, droite rapide) et la profondeur (vers le haut ; tout en bas, rien). Un seul des trois à la fois. Les boutons à tenir : Répéter (un bout de temps rejoué en boucle : ¼, ⅛ ou 1/16 de temps, glisser pour changer), Ralenti (le son freine comme un disque), Coupures (le son coupé en rythme), Écho (lance un écho qui s’éteint). On lâche : tout redevient normal ; 🔒 Tenir garde l’effet. Tout : tout le Looper ; toucher une couche : les effets n’agissent que sur elle. Rien n’est enregistré, sauf « Garder » : le phaser ou le flanger réglé au doigt reste sur la couche (✕ pour le retirer).', 'Effets'));
    $('#lpLayers').addEventListener('click', (e) => {
      const row = e.target.closest('.lp-layer');
      const b = e.target.closest('button[data-a]');
      if (!row || !b) return;
      const layer = layers()[+row.dataset.i];
      if (!layer) return;
      if (b.dataset.a === 'x') return removeLayer(layer);
      if (b.dataset.a === 'more') return openVol(+row.dataset.i, row);
      if (b.dataset.a === 's') return toggleSolo(layer);
      if (b.dataset.a === 'fx') {
        setView('fx');
        fxTarget(layer);
        if ((SS.perfFx.state() || {}).mode !== b.dataset.fx) SS.perfFx.pad(b.dataset.fx);
        return renderFx();
      }
      const tracks = layerTracks(layer);
      const mute = !tracks.every((t) => t.mute);
      tracks.forEach((t) => (t.mute = mute));
      app.renderAll();
      app.changed();
      render();
    });
    $('#lpLayers').addEventListener('input', (e) => {
      const row = e.target.closest('.lp-layer');
      if (!row || e.target.type !== 'range') return;
      layerTracks(layers()[+row.dataset.i]).forEach((t) => setLayerVol(t, +e.target.value / 100));
    });
    $('#lpLayers').addEventListener('change', (e) => {
      if (e.target.type === 'range') {
        app.renderAll();
        app.changed();
      }
    });
    // tenir le doigt sur une couche : son volume (curseur en grand sous la couche)
    let lpress = null;
    $('#lpLayers').addEventListener('pointerdown', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      const row = t && t.closest('.lp-layer');
      if (lpress) clearTimeout(lpress.timer);
      lpress = null;
      if (!row || t.closest('button, input')) return;
      const p = { x: e.clientX, y: e.clientY, fired: false, timer: 0 };
      p.timer = setTimeout(() => {
        p.fired = true;
        lastTap = { i: -1, at: 0 };
        if (navigator.vibrate) navigator.vibrate(10);
        openVol(+(/** @type {HTMLElement} */ (row)).dataset.i, row);
      }, 450);
      lpress = p;
    });
    $('#lpLayers').addEventListener('pointermove', (e) => {
      if (lpress && !lpress.fired && Math.hypot(e.clientX - lpress.x, e.clientY - lpress.y) > 10) clearTimeout(lpress.timer);
    });
    $('#lpLayers').addEventListener('pointercancel', () => lpress && clearTimeout(lpress.timer));
    // double toucher (ou double clic) sur une couche, à l'arrêt : son éditeur de notes
    let lastTap = { i: -1, at: 0 };
    $('#lpLayers').addEventListener('pointerup', (e) => {
      if (lpress) {
        clearTimeout(lpress.timer);
        const fired = lpress.fired;
        lpress = null;
        if (fired) return; // appui long : le volume, pas un toucher
      }
      const t = e.target instanceof Element ? e.target : null;
      const row = t && t.closest('.lp-layer');
      if (!row || t.closest('button, input')) return;
      const i = +row.dataset.i;
      if (st.fx) return fxTarget(layers()[i]); // surface d'effets ouverte : toucher une couche = les effets sur elle
      const now = Date.now();
      if (lastTap.i === i && now - lastTap.at < 400) {
        lastTap = { i: -1, at: 0 };
        return openEdit(layers()[i]);
      }
      lastTap = { i, at: now };
    });
    // Échap ferme d'abord l'éditeur de couche, pas le Looper
    dlg.addEventListener('cancel', (e) => {
      if (!SS.looperEdit.isOpen()) return;
      e.preventDefault();
      SS.looperEdit.close();
    });
    dlg.addEventListener('keydown', onKey);
    dlg.addEventListener('keyup', onKeyUp);
    dlg.addEventListener('close', onClose);
  }

  /* ---------------- Éditeur d'une couche (js/looperedit.js) ---------------- */
  function openEdit(layer) {
    if (!layer) return;
    if (st.mode !== 'idle') return toast('Arrête la boucle (■) pour modifier une couche.');
    if (layer.src === 'mic') return toast('Une couche Micro est un enregistrement : elle n’a pas de notes à modifier.');
    if (!layerTracks(layer).length) return;
    releaseAll();
    const p = P();
    const first = layerTracks(layer)[0]; // son kit reste celui de la couche même si tous ses instruments sont retirés
    const kit = layer.src === 'drums' ? SS.Band.kitOfTrack(first) || soundOf('drums') : null;
    const scId = scene().id;
    const putTrack = (t) => {
      P().tracks.push(t);
      layer.tracks.push(t.id);
      applyLayerFx(layer, [t]);
      SS.audio.prepareTrack(t);
      SS.audio.ensureBus(t);
    };
    SS.looperEdit.open({
      host: dlg,
      layer,
      tracks: () => layerTracks(layer),
      others: () => layers().filter((l) => l !== layer).flatMap(layerTracks),
      addPiece: (piece) => {
        const po = SS.Band.pieceOpts(kit, piece);
        const t = SS.newTrack({ ...po.opts, name: `${layer.name} · ${po.label}`, color: COLOR.drums }, p);
        putTrack(t);
        return t;
      },
      removePiece: (t) => {
        app.removeTracks([t]);
        layer.tracks = layer.tracks.filter((id) => id !== t.id);
      },
      restorePiece: putTrack,
      scale: () => {
        const k = curKey();
        const pcs = SS.harmony.scale(k).map((d) => d.pc);
        return { notes: L().isChord(layer.src) ? notesOf(layer.src) : L().gridNotes(k, layer.src), pcs, tonic: pcs[0] };
      },
      label: noteInKey,
      drumName,
      steps,
      spb: () => SS.stepsPerBar(P()),
      spbeat: () => SS.stepsPerBeat(P()),
      play: () => app.play({ loop: true, preroll: 0 }),
      stop: () => app.stop(),
      playing: () => SS.audio.isPlaying(),
      pos: posNow,
      changed: () => {
        renderLanes();
        gridSoon();
        app.changed();
      },
      onClose: () => {
        // tous les instruments retirés : la couche n'a plus rien à jouer
        const sc = loops().find((x) => x.id === scId);
        if (sc && !layerTracks(layer).length) sc.looper.layers = sc.looper.layers.filter((l) => l !== layer);
        app.renderAll();
        app.changed();
        render();
      },
    });
  }
  function onKey(e) {
    e.stopPropagation(); // pas de raccourcis de la Grille derrière la fenêtre
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
    if (e.key === 'Escape') return;
    if (SS.looperEdit.isOpen()) {
      // éditeur ouvert : Ctrl+Z annule ses retouches, les touches des pads ne jouent pas
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) SS.looperEdit.redo();
        else SS.looperEdit.undo();
      } else if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey && !e.altKey) SS.looperEdit.erase('bascule'); // ✏ ⌫
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      return e.shiftKey ? restoreLayer() : undo();
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const f = /^F([1-4])$/.exec(e.key);
    if (f && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      if (!e.repeat) tapLoop(+f[1] - 1);
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) press();
      return;
    }
    const i = L().PAD_KEYS.indexOf(e.code);
    if (i < 0 || e.target.tagName === 'SELECT') return;
    e.preventDefault();
    if (!e.repeat) padOn('key:' + e.code, i, null, 0.85);
  }
  function onKeyUp(e) {
    e.stopPropagation();
    if (e.code === 'Space' && e.target.tagName === 'BUTTON') e.preventDefault(); // pas de clic du bouton en plus du gros bouton
    if (L().PAD_KEYS.includes(e.code)) padOff('key:' + e.code);
  }
  /* ---------------- Téléphone : trois écrans, solo, phaser et flanger gardés ---------------- */
  function setView(view) {
    if (!app.modes || !['pads', 'mix', 'fx'].includes(view)) return;
    closePop();
    $('#lpChPop').hidden = true;
    st.view = view;
    if (st.fx === (view === 'fx')) render();
    else setFx(view === 'fx');
  }
  const allLayerTracks = () => loops().flatMap((x) => x.looper.layers).flatMap(layerTracks);
  /** Le solo sert à écouter : il n'est jamais gardé avec la chanson. */
  function clearSolo() {
    if (app.modes) allLayerTracks().forEach((t) => delete t.solo);
  }
  function toggleSolo(layer) {
    const tracks = layerTracks(layer);
    const on = !tracks.every((t) => t.solo);
    tracks.forEach((t) => (on ? (t.solo = true) : delete t.solo));
    render();
  }
  /** Pose sur les pistes d'une couche le phaser et le flanger qu'on y a gardés. */
  function applyLayerFx(layer, tracks = layerTracks(layer)) {
    if (!layer.fx) return;
    tracks.forEach((t) => {
      Object.entries(layer.fx).forEach(([m, p]) => (t.fx = { ...t.fx, ...SS.perfFx.trackFx(m, p.x, p.y) }));
      SS.audio.applyFx(t);
    });
  }
  /** Garde le phaser ou le flanger réglé au doigt sur la couche visée. */
  function keepFx() {
    const l = st.fxLayer;
    const k = st.lastXY;
    if (!l || !k || k.y < 0.03) return false;
    l.fx = { ...l.fx, [k.mode]: { x: Math.round(k.x * 1000) / 1000, y: Math.round(k.y * 1000) / 1000 } };
    applyLayerFx(l);
    SS.perfFx.pad(k.mode); // le pad revient au repos : l'effet ne s'ajoute pas deux fois
    st.lastXY = null;
    app.renderAll();
    app.changed();
    render();
    return true;
  }
  function removeFx(layer, m) {
    if (!layer || !layer.fx || !layer.fx[m]) return false;
    delete layer.fx[m];
    if (!Object.keys(layer.fx).length) delete layer.fx;
    layerTracks(layer).forEach((t) => {
      t.fx = { ...t.fx, [m]: 0 };
      SS.audio.applyFx(t);
    });
    app.renderAll();
    app.changed();
    render();
    return true;
  }
  const FX_NAMES = { phaser: '◍ Phaser', flanger: '≋ Flanger' };

  function render() {
    if (!dlg || !dlg.open) return;
    if (app.modes) {
      ['pads', 'mix', 'fx'].forEach((v) => dlg.classList.toggle('v-' + v, st.view === v));
      dlg.querySelectorAll('#lpViews button').forEach((b) => b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.view === st.view));
    }
    const sc = scene();
    const ls = layers();
    $('#lpScene').textContent = sc ? sc.name : '';
    const big = BIG[st.mode]();
    $('#lpBigT').textContent = big[0];
    $('#lpBigS').textContent = big[1];
    $('#lpBig').className = 'lp-big ' + st.mode;
    $('#lpTempoV').textContent = String(curTempo());
    if (document.activeElement !== $('#lpTempoIn')) $('#lpTempoIn').value = String(curTempo());
    $('#lpLen').value = String(st.len);
    const locked = ls.length > 0 || st.mode !== 'idle';
    // tempo et tonalité : boutons grisés mais touchables (un message dit pourquoi)
    $('#lpTempo').classList.toggle('dim', tempoLocked());
    if (tempoLocked()) $('#lpTempoPop').hidden = true;
    $('#lpKey').innerHTML = `<span class="lp-long">Tonalité </span>${esc(keyShort(curKey()))}`;
    $('#lpKey').title = 'Tonalité : ' + SS.harmony.label(curKey());
    $('#lpKey').classList.toggle('dim', keyLocked());
    if (keyLocked()) $('#lpKeyPop').hidden = true;
    $('#lpLen').disabled = locked;
    $('#lpClick').classList.toggle('on', st.click);
    $('#lpCount').classList.toggle('on', st.count);
    $('#lpQuant').classList.toggle('on', st.quant);
    $('#lpUndo').disabled = !ls.length;
    $('#lpRedo').disabled = !st.redo.length;
    $('#lpClear').disabled = !ls.length;
    $('#lpToJam').disabled = !loops().some((x) => x.looper.layers.length);
    $('#lpStop').disabled = st.mode === 'idle';
    $('#lpToSong').disabled = !ls.length;
    renderLoops();
    const soloed = app.modes && ls.some((l) => layerTracks(l).some((t) => t.solo));
    $('#lpLayers').innerHTML = ls.length
      ? ls
          .map((l, i) => {
            const ts = layerTracks(l);
            const muted = ts.length && ts.every((t) => t.mute);
            const solo = ts.length && ts.every((t) => t.solo);
            const range = `<input type="range" min="0" max="150" value="${ts.length ? Math.round(ts[0].volume * 100) : 80}" aria-label="Volume de ${esc(l.name)}">`;
            const live = st.cur && st.cur.layer === l;
            const fxOn = (st.fx && st.fxLayer === l);
            return `<div class="lp-layer${muted || (soloed && !solo) ? ' muted' : ''}${live ? ' live' : ''}${fxOn ? ' fx' : ''}" data-i="${i}">
              <span class="lp-dot ${l.src}"></span>
              <div class="lp-lname"><div>${esc(l.name)}${l.busy ? ' …' : ''}</div><div class="lp-lane" data-i="${i}"><i class="lp-ph"></i></div></div>
              ${app.modes ? `<div class="lp-badges">${Object.keys(l.fx || {}).map((m) => `<button type="button" data-a="fx" data-fx="${m}">${FX_NAMES[m]}</button>`).join('')}</div>
              <div class="lp-fader">${range}<span class="lp-lvl"><b></b></span></div>` : range}
              <button type="button" class="btn lp-tog${muted ? ' on' : ''}" data-a="m" aria-label="Couper ${esc(l.name)}">M</button>
              ${app.modes ? `<button type="button" class="btn lp-tog${solo ? ' on' : ''}" data-a="s" aria-label="Solo ${esc(l.name)}">S</button>
              <button type="button" class="btn" data-a="more" aria-label="Plus : ${esc(l.name)}">⋯</button>` : ''}
              <button type="button" class="btn" data-a="x" aria-label="Retirer ${esc(l.name)}">×</button>
            </div>`;
          })
          .join('')
      : '<div class="lp-empty">—</div>';
    renderLanes();
    $('#lpTabs').innerHTML = L()
      .SRCS.map((s) => `<button type="button" class="btn${st.src === s.id ? ' on' : ''}" data-s="${s.id}"><span class="lp-dot ${s.id}"></span>${s.label}</button>`)
      .join('');
    renderSound();
    if (st.fx) return renderFx();
    if (st.src === 'mic') {
      if (!$('#lpPads .lp-mic')) {
        $('#lpPads').innerHTML = '<div class="lp-mic"><span class="lp-mic-ico">🎙</span><div class="lp-vu"><b id="lpVu"></b></div><span id="lpMicHelp"></span></div>';
        $('#lpMicHelp').append(SS.helpTip('Une couche au micro (voix, guitare branchée) dure une boucle entière : ＋ Ajouter, elle commence au prochain début de la boucle et s’arrête seule à la fin. Un casque évite que le micro réentende la boucle. La prise est rangée dans Mes sons.', 'Micro'));
      }
      return;
    }
    const chords = L().isChord(st.src) ? chordsOf(st.src) : null;
    const labels = st.src === 'drums' ? L().DRUM_PADS.map(drumName) : chords ? chords.map((c) => c.name) : padNotes().map(noteInKey);
    const keys = '1234AZERQSDFWXCV';
    // pads reconstruits seulement s'ils changent : un pad tenu n'est pas remplacé sous le doigt
    const sig = st.src + '|' + labels.join(',') + (chords ? '|' + chords.map((c) => c.notes.join('.')).join(',') : '');
    const padsEl = $('#lpPads');
    if (padsEl.dataset.sig === sig && padsEl.querySelector('.lp-pad')) return;
    padsEl.dataset.sig = sig;
    padsEl.innerHTML = labels
      .map((t, i) => {
        const c = chords && chords[i];
        const num = c && c.num ? `<small class="lp-num">${esc(c.num)}</small>` : '';
        return `<button type="button" class="lp-pad ${st.src}${c && c.color ? ' color' : ''}" data-i="${i}">${esc(t)}${num}<kbd>${keys[i]}</kbd></button>`;
      })
      .join('');
  }
  /* ---------------- Effets au doigt (bouton ✦, js/perffx.js) ---------------- */
  /** Ouvre ou ferme la surface d'effets à la place des pads ; le module n'est branché que pendant ce temps. */
  function setFx(on) {
    if (on === st.fx) return;
    st.fx = on;
    st.lastXY = null;
    if (app.modes) st.view = on ? 'fx' : st.view === 'fx' ? 'pads' : st.view;
    if (on) {
      releaseAll();
      if (st.fxLayer && !layers().includes(st.fxLayer)) st.fxLayer = null;
      fxAttach();
    } else {
      SS.perfFx.detach();
      $('#lpPads').dataset.sig = '';
    }
    render();
  }
  function fxAttach() {
    SS.perfFx.setBpm(curTempo());
    const ids = st.fxLayer ? layerTracks(st.fxLayer).map((t) => t.id) : null;
    if (SS.perfFx.attach(ids)) return true;
    // couche jamais jouée depuis l'ouverture : pas encore de son à brancher
    st.fxLayer = null;
    SS.perfFx.attach(null);
    toast('Cette couche n’a pas encore sonné : lance la lecture, puis touche-la.', 3500);
    return false;
  }
  function fxTarget(layer) {
    if (!st.fx) return;
    st.fxLayer = layer || null;
    st.lastXY = null;
    if (layer) layerTracks(layer).forEach((t) => SS.audio.ensureBus(t)); // pas encore jouée : sa tranche est créée
    SS.perfFx.detach();
    fxAttach();
    render();
  }
  /** Surface (x : filtre, y : écho) et boutons à tenir ; plusieurs doigts à la fois. */
  function fxWire(pads) {
    const held = new Map(); // pointerId → { kind: 'xy' } | { kind: 'k', name }
    const xyAt = (el, e) => {
      const r = el.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      SS.perfFx.xy(x * 2 - 1, 1 - y);
      const mode = (SS.perfFx.state() || {}).mode;
      st.lastXY = mode === 'phaser' || mode === 'flanger' ? { mode, x, y: 1 - y } : null;
      renderFx();
    };
    const rateAt = (e) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const r = el && el.closest('[data-r]');
      return r ? /** @type {HTMLElement} */ (r).dataset.r : null;
    };
    pads.addEventListener('pointerdown', (e) => {
      if (!st.fx) return;
      const t = e.target instanceof Element ? e.target : null;
      const xy = t && t.closest('#lpXY');
      const k = t && t.closest('.lp-fxk');
      if (!xy && !k) return;
      const mode = k && /** @type {HTMLElement} */ (k).dataset.mode;
      if (mode) {
        // un interrupteur, pas un effet tenu : il change ce que règle le pad
        e.preventDefault();
        SS.perfFx.pad((SS.perfFx.state() || {}).mode === mode ? null : mode);
        st.lastXY = null;
        return renderFx();
      }
      e.preventDefault();
      pads.setPointerCapture(e.pointerId);
      if (xy) {
        held.set(e.pointerId, { kind: 'xy' });
        xyAt(xy, e);
      } else {
        const name = /** @type {HTMLElement} */ (k).dataset.fx;
        const st0 = SS.perfFx.state();
        // déjà gardé par 🔒 : un toucher le relâche
        if (st0 && st0.gardes.includes(name)) {
          SS.perfFx.release(name);
          return renderFx();
        }
        held.set(e.pointerId, { kind: 'k', name });
        SS.perfFx.hold(name, true, rateAt(e) || undefined);
        renderFx();
      }
    });
    pads.addEventListener('pointermove', (e) => {
      const h = held.get(e.pointerId);
      if (!h) return;
      if (h.kind === 'xy') return xyAt($('#lpXY'), e);
      if (h.name !== 'repeat') return;
      const r = rateAt(e);
      const cur = SS.perfFx.state();
      if (r && cur && r !== cur.repetition) {
        SS.perfFx.hold('repeat', true, r);
        renderFx();
      }
    });
    const end = (e) => {
      const h = held.get(e.pointerId);
      if (!h) return;
      held.delete(e.pointerId);
      if (h.kind === 'xy') SS.perfFx.xyEnd();
      else SS.perfFx.hold(h.name, false);
      renderFx();
    };
    pads.addEventListener('pointerup', end);
    pads.addEventListener('pointercancel', end);
    pads.addEventListener('click', (e) => {
      const b = st.fx && e.target instanceof Element ? e.target.closest('#lpFxKeep, button[data-unfx]') : null;
      if (!b) return;
      if (b.id === 'lpFxKeep') keepFx();
      else removeFx(st.fxLayer, /** @type {HTMLElement} */ (b).dataset.unfx);
    });
    pads.addEventListener('touchstart', (e) => st.fx && e.target.closest('#lpXY, .lp-fxk') && e.cancelable && e.preventDefault(), { passive: false });
  }
  function renderFx() {
    if (!dlg || !dlg.open || !st.fx) return;
    if (st.fxLayer && !layers().includes(st.fxLayer)) return fxTarget(null); // couche retirée, ou autre boucle
    const padsEl = $('#lpPads');
    if (padsEl.dataset.sig !== 'fx') {
      padsEl.dataset.sig = 'fx';
      const RL = { '1/4': '¼', '1/8': '⅛', '1/16': '1/16' };
      padsEl.innerHTML =
        `<div class="lp-fx"><div class="lp-fxsaved" id="lpFxSaved"></div><div class="lp-xy" id="lpXY"><i class="lp-xymid"></i><svg class="lp-xycurve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path id="lpXYC"></path></svg><span class="lp-xyt"></span><span class="lp-xyl"></span><span class="lp-xyr"></span><span class="lp-xyb"></span><em class="lp-xyval" id="lpXYV"></em><b class="lp-xyf" id="lpXYF"></b></div>` +
        `<div class="lp-fxks lp-fxmodes">` +
        `<button type="button" class="lp-fxk" data-mode="filtre" aria-pressed="false"><b>◠</b>Filtre</button>` +
        `<button type="button" class="lp-fxk" data-mode="phaser" aria-pressed="false"><b>◍</b>Phaser</button>` +
        `<button type="button" class="lp-fxk" data-mode="flanger" aria-pressed="false"><b>≋</b>Flanger</button></div>` +
        `<div class="lp-fxks">` +
        `<button type="button" class="lp-fxk" data-fx="repeat"><b>⟳</b>Répéter<span class="lp-rates">${Object.keys(SS.perfFx.RATES).map((r) => `<i data-r="${r}">${RL[r]}</i>`).join('')}</span></button>` +
        `<button type="button" class="lp-fxk" data-fx="brake"><b>◡</b>Ralenti</button>` +
        `<button type="button" class="lp-fxk" data-fx="gate"><b>▮▯</b>Coupures</button>` +
        `<button type="button" class="lp-fxk" data-fx="echo"><b>◎</b>Écho</button></div><button type="button" class="btn lp-fxkeep" id="lpFxKeep"></button></div>`;
    }
    const s = SS.perfFx.state() || { x: 0, y: 0, mode: null, tenus: [], gardes: [], tenir: false, repetition: '1/8' };
    const f = $('#lpXYF');
    const on = s.mode === 'filtre' ? s.x < 1 || s.y > 0 : s.mode ? s.y > 0 : s.x !== 0 || s.y !== 0;
    paintPad(s, on);
    // doigt levé : un repère en pointillé sur le dernier réglage, ou sur celui que la couche a gardé
    const sweep = s.mode === 'phaser' || s.mode === 'flanger';
    const kept = (st.fxLayer && st.fxLayer.fx) || {};
    const mark = !on && sweep ? (st.lastXY && st.lastXY.mode === s.mode ? st.lastXY : kept[s.mode]) : null;
    f.hidden = !on && !mark;
    f.classList.toggle('ghost', !!mark);
    f.style.left = (mark ? mark.x : (s.x + 1) / 2) * 100 + '%';
    f.style.top = (1 - (mark ? mark.y : s.y)) * 100 + '%';
    const saved = Object.keys(kept);
    $('#lpFxSaved').classList.toggle('off', !st.fxLayer || (!saved.length && !sweep));
    $('#lpFxSaved').innerHTML = saved.length ? '<span>Gardé :</span>' + saved.map((m) => `<button type="button" data-unfx="${m}" aria-label="Retirer le ${m}">${FX_NAMES[m]} ✕</button>`).join('') : '<span>Gardé : rien</span>';
    const keep = /** @type {HTMLButtonElement} */ ($('#lpFxKeep'));
    const ready = sweep && st.lastXY && st.lastXY.mode === s.mode && st.lastXY.y >= 0.03;
    keep.classList.toggle('off', !sweep);
    keep.disabled = !st.fxLayer || !ready;
    keep.textContent = !st.fxLayer ? 'Choisis une couche pour le garder' : ready ? `Garder le ${s.mode} sur ${st.fxLayer.name}` : `Règle le ${s.mode} au doigt`;
    dlg.querySelectorAll('.lp-fxk').forEach((b) => {
      const { fx: n, mode } = /** @type {HTMLElement} */ (b).dataset;
      b.classList.toggle('on', mode ? s.mode === mode : s.tenus.includes(n));
      if (mode) b.setAttribute('aria-pressed', String(s.mode === mode));
      b.classList.toggle('kept', s.gardes.includes(n));
    });
    dlg.querySelectorAll('.lp-rates i').forEach((i) => i.classList.toggle('on', /** @type {HTMLElement} */ (i).dataset.r === s.repetition));
    $('#lpFxLock').classList.toggle('on', s.tenir);
    const name = st.fxLayer ? st.fxLayer.name : 'Couche…';
    // réécrit seulement s'il change : la rangée des couches garde sa place quand on l'a fait défiler
    const tgt = $('#lpFxTgt');
    const html = app.modes
      ? `<button type="button" class="btn${st.fxLayer ? '' : ' on'}" data-t="all">Tout</button>` +
        layers().map((l, i) => `<button type="button" class="btn${st.fxLayer === l ? ' on' : ''}" data-t="${i}"><span class="lp-dot ${l.src}"></span>${esc(l.name)}${l.fx ? ' ✦' : ''}</button>`).join('')
      : `<span class="lp-seg"><button type="button" class="btn${st.fxLayer ? '' : ' on'}" data-t="all">Tout</button><button type="button" class="btn${st.fxLayer ? ' on' : ''}" data-t="layer">${esc(name)}</button></span>`;
    if (tgt.dataset.html !== html) {
      tgt.dataset.html = html;
      tgt.innerHTML = html;
      const on = tgt.querySelector('.btn.on');
      if (app.modes && on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  /** Libellés de la surface selon ce qu'elle règle, avec la courbe (filtre ou balayage) et les valeurs. */
  function paintPad(s, on) {
    const el = $('#lpXY');
    const sweep = s.mode === 'phaser' || s.mode === 'flanger';
    el.classList.toggle('flt', !!s.mode);
    el.classList.toggle('phs', s.mode === 'phaser');
    el.classList.toggle('flg', s.mode === 'flanger');
    const set = (cls, t) => (el.querySelector(cls).textContent = t);
    const [top, left, right, bottom] = sweep
      ? ['▲ profondeur', '◀ lent', 'rapide ▶', 'vitesse']
      : s.mode
        ? ['▲ résonance', '◀ fermé', 'ouvert ▶', 'cut off']
        : ['↑ écho', '◀ grave', 'aigu ▶', 'filtre'];
    set('.lp-xyt', top);
    set('.lp-xyl', left);
    set('.lp-xyr', right);
    set('.lp-xyb', bottom);
    let val = '';
    let d = '';
    const x = (s.x + 1) / 2;
    if (s.mode === 'filtre') {
      const f = SS.perfFx.filterOf(x, s.y);
      const hz = f.lp < 1000 ? `${Math.round(f.lp)} Hz` : `${(f.lp / 1000).toFixed(1).replace('.', ',')} kHz`;
      if (on) val = `Cut off ${hz} · Réso ${Math.round(s.y * 100)} %`;
      // réponse d'un passe-bas d'ordre 2 : l'axe suit celui du doigt, la bosse monte avec la résonance
      const q = Math.pow(10, f.q / 20);
      for (let i = 0; i <= 100; i++) {
        const w = SS.perfFx.filterOf(i / 100, 0).lp / f.lp;
        const db = Math.max(-36, -20 * Math.log10(Math.hypot(1 - w * w, w / q)));
        d += `${i ? 'L' : 'M'}${i} ${(55 - db * 1.6).toFixed(1)}`;
      }
    } else if (sweep) {
      const { rate } = SS.perfFx.sweepOf(s.mode, x, s.y);
      if (on) val = `Vitesse ${rate.toFixed(rate < 1 ? 2 : 1).replace('.', ',')} Hz · Profondeur ${Math.round(s.y * 100)} %`;
      // le dessin du balayage : plus serré quand il va vite, plus haut quand il est profond
      const cycles = 0.6 + x * 7;
      for (let i = 0; i <= 200; i++) {
        const t = (i / 200) * cycles;
        const w = s.mode === 'phaser' ? Math.sin(2 * Math.PI * t) : 2 * Math.abs(2 * (t % 1) - 1) - 1;
        d += `${i ? 'L' : 'M'}${i / 2} ${(55 - w * 30 * s.y).toFixed(1)}`;
      }
    }
    set('.lp-xyval', val);
    $('#lpXYC').setAttribute('d', d);
  }
  /** La rangée des boucles : A B C D et ＋. */
  function renderLoops() {
    const ls = loops();
    const cur = P().current;
    const playing = st.mode !== 'idle';
    const sub = (x) => (st.next && st.next.id === x.id ? 'ensuite' : x.looper.named ? x.name : x.looper.layers.length ? `${barsOf(x)} mes.` : 'vide');
    $('#lpLoops').innerHTML =
      ls
        .map((x, i) => {
          const cls = ['lp-loop', x.id === cur ? 'cur' : '', x.id === cur && playing ? 'play' : '', st.next && st.next.id === x.id ? 'next' : '', x.looper.layers.length ? '' : 'empty'].filter(Boolean).join(' ');
          return `<button type="button" class="${cls}" data-l="${i}" aria-pressed="${x.id === cur}" aria-label="Boucle ${L().LETTERS[i]}"><b>${L().LETTERS[i]}</b><small>${esc(sub(x))}</small><i class="lp-lbar"></i></button>`;
        })
        .join('') + (ls.length < L().MAX_LOOPS ? '<button type="button" class="lp-loop add" data-l="+" aria-label="Nouvelle boucle">＋</button>' : '');
  }
  /** Menu d'une boucle (appui long) ou choix d'une nouvelle boucle (＋ : sc = null). */
  const loopPop = { sc: null, copy: true, bars: 2 };
  function openLoopPop(sc) {
    if (!sc && busyWhy()) return toast(busyWhy(), 2500);
    loopPop.sc = sc || null;
    if (!sc) {
      loopPop.copy = layers().length > 0;
      loopPop.bars = P().bars;
    }
    $('#lpLoopPop').hidden = false;
    renderLoopPop();
  }
  function renderLoopPop() {
    const pop = $('#lpLoopPop');
    if (!pop || pop.hidden) return;
    const seg = (k, opts, v) => `<div class="lp-seg">${opts.map(([x, t]) => `<button type="button" class="btn${x === v ? ' on' : ''}" data-${k}="${x}">${t}</button>`).join('')}</div>`;
    const BARS = [1, 2, 4, 8].map((b) => [b, b === 8 ? '8 mes.' : String(b)]);
    const sc = loopPop.sc;
    if (!sc) {
      const cur = scene();
      pop.innerHTML =
        `<div class="lp-volname">Nouvelle boucle ${L().LETTERS[loops().length]}</div>` +
        `<div class="lp-plbl">Partir de</div>${seg('copy', [[0, 'Vide'], [1, `Copie de ${letterOf(cur)}`]], loopPop.copy ? 1 : 0)}` +
        `<div class="lp-plbl">Longueur</div>${seg('bars', BARS, loopPop.bars)}` +
        `<button type="button" class="btn lp-go" data-a="new">${st.mode === 'idle' ? 'Créer' : 'Créer et jouer ensuite'}</button>`;
      pop.querySelector('[data-copy="1"]').toggleAttribute('disabled', !layers().length);
      return;
    }
    const ls = loops();
    const i = ls.indexOf(sc);
    if (i < 0) return void (pop.hidden = true);
    pop.innerHTML =
      `<div class="lp-volname">Boucle ${L().LETTERS[i]}</div>` +
      `<input type="text" id="lpLoopName" maxlength="40" placeholder="Nom (Couplet, Refrain…)" aria-label="Nom de la boucle" value="${sc.looper.named ? esc(sc.name) : ''}">` +
      `<div class="lp-seg"><button type="button" class="btn" data-a="dup"${ls.length >= L().MAX_LOOPS ? ' disabled' : ''}>⧉ Dupliquer</button><button type="button" class="btn" data-a="left"${i ? '' : ' disabled'} aria-label="Avant">←</button><button type="button" class="btn" data-a="right"${i < ls.length - 1 ? '' : ' disabled'} aria-label="Après">→</button></div>` +
      `<div class="lp-plbl">Longueur</div>${seg('lbars', BARS, barsOf(sc))}` +
      `<button type="button" class="btn lp-del" data-a="del"${ls.length < 2 ? ' disabled' : ''}>🗑 Effacer la boucle</button>`;
  }
  function onLoopPop(e) {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (!b || /** @type {HTMLButtonElement} */ (b).disabled) return;
    const d = /** @type {HTMLElement} */ (b).dataset;
    const sc = loopPop.sc;
    if (d.copy != null) loopPop.copy = d.copy === '1';
    if (d.bars) loopPop.bars = +d.bars;
    if (d.a === 'new') {
      $('#lpLoopPop').hidden = true;
      return void addLoop(scene(), loopPop.copy && layers().length > 0, loopPop.bars);
    }
    if (sc && d.a === 'dup') {
      $('#lpLoopPop').hidden = true;
      return void addLoop(sc, true, barsOf(sc));
    }
    if (sc && (d.a === 'left' || d.a === 'right')) return moveLoop(sc, d.a === 'left' ? -1 : 1);
    if (sc && d.lbars) return setLoopBars(sc, +d.lbars);
    if (sc && d.a === 'del') return deleteLoop(sc);
    renderLoopPop();
  }
  function renderSound() {
    $('#lpFx').classList.toggle('on', st.fx);
    $('#lpFxBar').hidden = !st.fx;
    dlg.querySelector('.lp-srcs').classList.toggle('fxmode', st.fx);
    const k = kbOf(st.src);
    $('#lpKb').hidden = st.src !== 'bass' && st.src !== 'keys';
    $('#lpCh').hidden = !L().isChord(st.src);
    if (L().isChord(st.src)) {
      const o = chOf(st.src);
      $('#lpLow').textContent = noteInKey(L().chordLow(curKey(), st.src, o.inv));
      $('#lpInvDn').disabled = o.inv <= L().INV_MIN;
      $('#lpInvUp').disabled = o.inv >= L().INV_MAX;
    }
    $('#lpChroma').textContent = k.chroma ? 'Notes' : 'Gamme';
    $('#lpChroma').title = k.chroma ? 'Pads : toutes les notes, demi-ton par demi-ton' : 'Pads : les notes de la gamme';
    $('#lpOctDn').disabled = (k.oct || 0) <= -2;
    $('#lpOctUp').disabled = (k.oct || 0) >= 2;
    if (st.src === 'bass' || st.src === 'keys') $('#lpOct').textContent = String(Math.floor(Math.min(...padNotes()) / 12) - 1);
    $('#lpChroma').classList.toggle('on', !!k.chroma);
    $('#lpSound').hidden = st.src === 'mic' || st.fx;
    if (st.fx) {
      $('#lpKb').hidden = true;
      $('#lpCh').hidden = true;
    }
    if (st.src === 'mic') return;
    const name = soundLabel(soundOf(st.src), st.src);
    $('#lpSndBtn').innerHTML = `<span>${esc(name)}</span><i>▴</i>`;
    $('#lpSndBtn').setAttribute('aria-label', 'Son : ' + name);
    renderSnd();
  }
  const soundLabel = (tok, src) => SS.phoneSounds.info(tok, src).label;
  /** Les notes de chaque couche, en petits traits sur toute la boucle. */
  function renderLanes() {
    if (!dlg || !dlg.open) return;
    const n = steps();
    layers().forEach((l, i) => {
      const el = dlg.querySelector(`.lp-lane[data-i="${i}"]`);
      if (!el) return;
      const marks = [];
      layerTracks(l).forEach((t) => {
        if (SS.isSampler(t)) marks.push([0, n, 0.7]);
        else if (t.type === 'drum') t.steps.forEach((v, s) => v > 0 && marks.push([s, 0.5, v]));
        else t.events.forEach((e) => marks.push([e.step, Math.max(0.5, e.len), e.vel]));
      });
      el.querySelectorAll('b').forEach((b) => b.remove());
      el.insertAdjacentHTML(
        'afterbegin',
        marks
          .slice(0, 400)
          .map(([s, len, v]) => `<b style="left:${((s / n) * 100).toFixed(2)}%;width:max(2px,${((len / n) * 100).toFixed(2)}%);opacity:${(0.4 + 0.6 * v).toFixed(2)}"></b>`)
          .join('')
      );
    });
  }
  let raf = 0;
  function frame() {
    raf = 0;
    if (!dlg || !dlg.open) return;
    const p = P();
    const spb = SS.stepsPerBar(p);
    const spbeat = SS.stepsPerBeat ? SS.stepsPerBeat(p) : 4;
    const beats = Math.max(1, Math.round(spb / spbeat));
    const pos = st.mode === 'idle' ? null : posNow();
    const n = steps();
    const ring = $('#lpRing');
    const C = 2 * Math.PI * 48;
    let frac = 0;
    let txt = '—';
    let beat = -1;
    if (pos != null && pos < 0) {
      txt = String(Math.ceil(-pos / spbeat));
      beat = (((Math.floor(pos / spbeat) % beats) + beats) % beats);
    } else if (pos != null) {
      const lp = ((pos % n) + n) % n;
      frac = st.free && st.mode === 'rec' ? (pos % spb) / spb : lp / n;
      beat = Math.floor((lp % spb) / spbeat);
      txt = `${Math.floor(lp / spb) + 1}.${beat + 1}`;
    }
    ring.style.strokeDasharray = `${(frac * C).toFixed(1)} 999`;
    $('#lpPos').textContent = txt;
    const bEl = $('#lpBeats');
    if (bEl.childElementCount !== beats) bEl.innerHTML = Array.from({ length: beats }, (_, i) => `<i class="${i ? '' : 'one'}"></i>`).join('');
    [...bEl.children].forEach((x, i) => x.classList.toggle('on', i === beat));
    if (app.modes && st.view === 'mix') {
      const ls = layers();
      dlg.querySelectorAll('.lp-lvl b').forEach((b, i) => {
        const peak = ls[i] ? Math.max(0, ...layerTracks(ls[i]).map((t) => (SS.audio.levels(t.id) || {}).peak || 0)) : 0;
        /** @type {HTMLElement} */ (b).style.height = Math.max(0, Math.min(100, ((20 * Math.log10(peak || 1e-4) + 48) / 48) * 100)).toFixed(0) + '%';
      });
    }
    const vu = dlg.querySelector('#lpVu');
    if (vu) vu.style.width = Math.min(100, meterLevel() * 140).toFixed(0) + '%';
    if (st.mic && st.mode === 'dub') $('#lpBigS').textContent = BIG.dub()[1];
    const lb = dlg.querySelector('.lp-loop.play .lp-lbar');
    if (lb) /** @type {HTMLElement} */ (lb).style.width = (pos != null && pos >= 0 ? (((pos % n) + n) % n) / n : 0) * 100 + '%';
    const ph = pos != null && pos >= 0 ? ((((pos % n) + n) % n) / n) * 100 : -10;
    dlg.querySelectorAll('.lp-ph').forEach((x) => (x.style.left = ph + '%'));
    raf = requestAnimationFrame(frame);
  }

  /* ---------------- Ouvrir, fermer ---------------- */
  function toSong() {
    const p = P();
    const sc = scene();
    if (!sc || !layers().length) return;
    // toutes les boucles jouées, dans l'ordre A, B, C, D
    loops()
      .filter((x) => x.looper.layers.length)
      .forEach((x) => !p.song.some((b) => b.scene === x.id) && p.song.push({ scene: x.id, repeat: 1 }));
    app.changed();
    if (SS.song && SS.song.render) SS.song.render();
    dlg.close();
    toast(app.songToast ? app.songToast(sc) : `« ${sc.name} » est dans l’arrangement.`);
  }
  function open() {
    if (!app) return;
    if (SS.band && SS.band.active && SS.band.active()) return toast('Le Looper s’ouvre depuis la Grille.');
    if (!dlg) build();
    if (dlg.open) return;
    $('#lpToSong').textContent = app.songLabel || '→ Chanson';
    $('#lpToJam').hidden = !app.toJam;
    app.stop();
    if (SS.live && SS.live.setOn) SS.live.setOn(false);
    st.backTo = null;
    st.redo = [];
    st.tempo = null;
    st.view = 'pads';
    ensureScene();
    clearSolo();
    if (!layers().length) st.tempo = SS.tempoOf(P());
    preview.clear();
    dlg.showModal();
    render();
    $('#lpBig').focus();
    SS.audio.ensureCtx();
    preload();
    if (st.src === 'mic') meterOn();
    // clavier MIDI : les notes viennent au Looper tant que la fenêtre est ouverte
    if (SS.midiIn && SS.midiIn.supported()) {
      st.prevMidi = SS.midiIn.handler();
      SS.midiIn.wasGranted().then((ok) => ok && dlg.open && SS.midiIn.start(onMidi));
    }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function onClose() {
    if (SS.looperEdit.isOpen()) SS.looperEdit.close();
    closePop();
    if (snd) closeSnd();
    if (st.fx) {
      st.fx = false;
      SS.perfFx.detach();
    }
    stopAll();
    meterOff();
    clearSolo();
    preview.forEach((t) => SS.audio.removeTrack(t.id));
    preview.clear();
    if (SS.midiIn && SS.midiIn.granted() && SS.midiIn.handler() === onMidi) SS.midiIn.start(st.prevMidi || (() => {}));
    dropEmptyScene();
    st.sceneId = null;
    if (app.onClose) app.onClose();
  }

  return {
    init: (a) => (app = a),
    open,
    close: () => dlg && dlg.open && dlg.close(),
    isOpen: () => !!(dlg && dlg.open),
    press: () => dlg && dlg.open && press(),
    /** Ouvre l'éditeur de la couche nommée (comme un double toucher), ou le ferme (null). */
    edit: (name) => {
      if (name == null) return SS.looperEdit.close();
      const l = layers().find((x) => x.name === name);
      if (!l) throw new Error(`couche inconnue : ${layers().map((x) => x.name).join(', ') || 'aucune'}`);
      openEdit(l);
    },
    /** Choisit la source des pads (drums, bass, keys, pad, guitar, mic), comme un toucher sur son onglet. */
    /** Téléphone : écran affiché sous les boucles, 'pads', 'mix' ou 'fx' (tests). */
    view: (v) => (v ? setView(v) : st.view),
    setSource: (src) => {
      if (!L().srcOf(src)) throw new Error(`source inconnue : ${L().SRCS.map((x) => x.id).join(', ')}`);
      const b = dlg && dlg.querySelector(`#lpTabs button[data-s="${src}"]`);
      if (b) /** @type {HTMLElement} */ (b).click();
      else st.src = src;
    },
    /** Réglages de la Nappe ou de la Guitare : { color, inv, vol, latch, attack, strum, rate, mute } (source en cours). */
    setChords: (patch) => {
      if (!L().isChord(st.src)) throw new Error('choisis d’abord Nappe ou Guitare');
      setCh(patch || {});
    },
    /** Change le son d'une couche (par son nom), comme dans sa fenêtre (appui long) ; rend une promesse. */
    setLayerSound: (name, sound) => {
      const l = layers().find((x) => x.name === name);
      if (!l) throw new Error(`couche inconnue : ${layers().map((x) => x.name).join(', ') || 'aucune'}`);
      if (l.src === 'mic') throw new Error('une couche Micro est un enregistrement : pas de son à choisir');
      const fams = SS.phoneSounds.FAMS[l.src];
      if (!fams.some((f) => f[2].includes(sound))) throw new Error(`son inconnu pour cette couche : ${fams.flatMap((f) => f[2]).join(', ')}`);
      return setLayerSound(l, sound);
    },
    /** Duplique une couche (par son nom) ; rend le nom de la copie. */
    duplicate: (name) => {
      const l = layers().find((x) => x.name === name);
      if (!l) throw new Error(`couche inconnue : ${layers().map((x) => x.name).join(', ') || 'aucune'}`);
      const c = duplicateLayer(l);
      return c ? c.name : null;
    },
    /** Pistes d'une couche (par son nom), pour Claude et les tests. */
    tracksOf: (name) => layerTracks(layers().find((x) => x.name === name) || { tracks: [] }),
    /** Joue (ou lâche) le pad i (0-15) comme un doigt : un accord pour Nappe et Guitare. */
    pad: (i, on = true) => (on ? padOn('claude:' + i, i, null, 0.85) : padOff('claude:' + i)),
    /** Tonalité de la scène du Looper ({ tonic, mode }) ; refusée une fois une couche de Basse, Clavier ou Micro jouée. */
    setKey: (k) => {
      if (keyLocked() || !SS.harmony.valid(k)) return false;
      setKey(k);
      return true;
    },
    /**
     * Boucles A, B, C, D (Claude, tests) : lettre → la toucher (à l'arrêt : la choisir ; en jouant : en file, deux fois :
     * au temps) ; { nouvelle: 'vide'|'copie', mesures } → ＋ ; { effacer: lettre }.
     */
    /**
     * Claude, tests : effets au doigt. { ouvrir, filtre, cible: 'tout' | nom de couche, x, y, lacher, tenir, effet, on, repetition }
     */
    effects: (o = {}) => {
      if (!dlg || !dlg.open) return null;
      if (typeof o.ouvrir === 'boolean') setFx(o.ouvrir);
      if (!st.fx) return null;
      if (o.cible != null) {
        const l = o.cible === 'tout' ? null : layers().find((x) => x.name === o.cible);
        if (o.cible !== 'tout' && !l) throw new Error(`couche inconnue : ${layers().map((x) => x.name).join(', ') || 'aucune'}`);
        fxTarget(l);
      }
      if (typeof o.filtre === 'boolean') SS.perfFx.filter(o.filtre);
      for (const m of ['phaser', 'flanger']) {
        if (typeof o[m] === 'boolean' && o[m] !== ((SS.perfFx.state() || {}).mode === m)) SS.perfFx.pad(o[m] ? m : null);
      }
      if (typeof o.tenir === 'boolean') SS.perfFx.lock(o.tenir);
      if (o.x != null || o.y != null) {
        const s = SS.perfFx.state();
        SS.perfFx.xy(o.x ?? s.x, o.y ?? s.y);
      }
      if (o.x != null || o.y != null) {
        const s = SS.perfFx.state();
        st.lastXY = s.mode === 'phaser' || s.mode === 'flanger' ? { mode: s.mode, x: (s.x + 1) / 2, y: s.y } : null;
      }
      if (o.lacher) SS.perfFx.xyEnd();
      if (o.garder && !keepFx()) throw new Error('rien à garder : une couche en cible, phaser ou flanger, et x / y (y > 0)');
      if (o.retirer && !removeFx(st.fxLayer, o.retirer)) throw new Error('rien à retirer : une couche en cible et \'phaser\' ou \'flanger\' gardé');
      if (o.effet) SS.perfFx.hold(o.effet, o.on !== false, o.repetition);
      renderFx();
      return { ...SS.perfFx.state(), cible: st.fxLayer ? st.fxLayer.name : 'tout' };
    },
    loop: (arg) => {
      const ls = loops();
      if (typeof arg === 'string') {
        const i = L().LETTERS.indexOf(arg.toUpperCase());
        if (i < 0 || !ls[i]) throw new Error(`boucle inconnue : ${ls.map((_, j) => L().LETTERS[j]).join(', ')}`);
        return tapLoop(i);
      }
      if (arg && arg.effacer) {
        const sc = ls[L().LETTERS.indexOf(String(arg.effacer).toUpperCase())];
        if (!sc) throw new Error('boucle inconnue');
        delAt = Date.now();
        return deleteLoop(sc);
      }
      if (arg && arg.nouvelle) {
        if (ls.length >= L().MAX_LOOPS) throw new Error(`${L().MAX_LOOPS} boucles au plus`);
        const bars = [1, 2, 4, 8].includes(+arg.mesures) ? +arg.mesures : P().bars;
        return addLoop(scene(), arg.nouvelle === 'copie' && layers().length > 0, bars) ? true : false;
      }
      throw new Error('boucle : une lettre, { nouvelle: \'vide\'|\'copie\', mesures } ou { effacer: lettre }');
    },
    /** État lisible (Claude) : scène, mode, couches. */
    state: () => ({
      ouvert: !!(dlg && dlg.open),
      scene: scene() ? scene().name : null,
      mode: st.mode,
      source: st.src,
      accords: L().isChord(st.src) ? { ...chOf(st.src), pads: chordsOf(st.src).map((c) => c.name) } : null,
      tonalite: SS.harmony.label(curKey()),
      editeur: SS.looperEdit.isOpen() ? SS.looperEdit.layer().name : null,
      crayon: SS.looperEdit.isOpen() ? (SS.looperEdit.erase() ? 'effacer' : 'ecrire') : null,
      couches: layers().map((l) => ({ ...(l.fx ? { gardes: Object.keys(l.fx) } : {}), nom: l.name, source: l.src, son: l.src === 'mic' ? null : layerSound(l), pistes: layerTracks(l).map((t) => t.name), muette: layerTracks(l).every((t) => t.mute) })),
      effets: st.fx ? { ...SS.perfFx.state(), cible: st.fxLayer ? st.fxLayer.name : 'tout' } : null,
      boucles: loops().map((x, i) => ({ lettre: L().LETTERS[i], nom: x.name, mesures: barsOf(x), couches: x.looper.layers.length, joue: x.id === P().current, ensuite: !!(st.next && st.next.id === x.id) })),
    }),
  };
})();
