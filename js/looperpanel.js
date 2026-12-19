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
 *
 * SS.looperPanel.init({ project, changed, play, stop, switchScene, setBarsQuiet, removeTracks, renderAll })
 *   options du téléphone (js/phonelooper.js) : toast(msg, ms), songLabel (texte du bouton « → Chanson »),
 *   songToast(scène) (message après ce bouton), onClose() (fenêtre fermée).
 * SS.looperPanel.open() ; close() ; isOpen() ; state() (pour Claude, js/claude-tools.js).
 */
window.SS = window.SS || {};

SS.looperPanel = (() => {
  const L = () => SS.looper;
  let app = null;
  let dlg = null;
  const $ = (q) => dlg.querySelector(q);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PREFS = 'stepseq.looper';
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
    cur: null, // couche en cours d'enregistrement : { layer, sound, first }
    free: false, // 1re prise en longueur Libre
    redo: [], // couches retirées par ↶ : { layer, tracks, index }
    sceneId: null,
    backTo: null, // scène d'avant l'ouverture (retour si le Looper est fermé sans couche)
    prevMidi: null,
  };
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) || '{}');
    ['len', 'click', 'count', 'quant', 'sound', 'kb'].forEach((k) => p[k] !== undefined && (st[k] = p[k]));
  } catch (e) {
    /* stockage indisponible */
  }
  const savePrefs = () => {
    try {
      const { len, click, count, quant, sound, kb } = st;
      localStorage.setItem(PREFS, JSON.stringify({ len, click, count, quant, sound, kb }));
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
  const steps = () => SS.totalSteps(P());
  const recording = () => st.mode === 'rec' || st.mode === 'dub';
  /** Position jouée (en pas, sans revenir à 0 ; négative pendant le décompte), ou null à l'arrêt. */
  const posNow = () => (SS.audio.isPlaying() ? SS.audio.stepAt(SS.audio.heardTime()) : null);

  /* ---------------- Sons ---------------- */
  const COLOR = { drums: SS.COLORS[5], bass: SS.COLORS[8], keys: SS.COLORS[2], mic: SS.COLORS[0] };
  const preview = new Map(); // `${src}|${son}|${pad}` -> piste hors projet, pour jouer les pads hors enregistrement
  function trackOpts(src, sound, pad) {
    if (src === 'drums') return SS.Band.pieceOpts(sound, L().DRUM_PADS[pad]).opts;
    return SS.Band.choiceOpts(sound);
  }
  function previewTrack(src, pad, sound = soundOf(src)) {
    const k = `${src}|${sound}|${src === 'drums' ? pad : 0}`;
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
  const notesOf = (src) => L().gridNotes(SS.sceneKey(P(), scene() || undefined), src, kbOf(src));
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
    sc.looper = { layers: [] };
    // les pistes de la chanson se taisent dans la scène du Looper (pistes qui suivent les accords, génératives…)
    const mute = {};
    p.tracks.forEach((t) => (mute[t.id] = true));
    if (p.tracks.length) sc.mute = mute;
    if (cur.key) sc.key = { ...cur.key };
    st.sceneId = id;
    app.switchScene(id);
  }
  /** Scène encore vide à la fermeture : elle disparaît, on revient à la scène d'avant. */
  function dropEmptyScene() {
    const sc = scene();
    if (!sc || layers().length) return;
    const back = st.backTo && P().scenes.some((x) => x.id === st.backTo) ? st.backTo : null;
    if (back) app.switchScene(back);
    SS.deleteScene(P(), sc.id);
    app.renderAll();
    st.sceneId = null;
  }

  /* ---------------- Couches ---------------- */
  function newLayer(first) {
    const sc = scene();
    if (!sc.looper) sc.looper = { layers: [] };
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
    const tracks = layerTracks(layer);
    const saved = tracks.map((t) => JSON.parse(JSON.stringify(t)));
    app.removeTracks(tracks);
    sc.looper.layers.splice(index, 1);
    st.redo.push({ layer, tracks: saved, index });
    if (!sc.looper.layers.length && st.mode !== 'idle') stopAll();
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
    app.play({ loop: true, preroll });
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
    st.free = !st.len;
    app.setBarsQuiet(st.free ? L().FREE_MAX : st.len);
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
  const held = new Map(); // source (« pad:3 », « key:KeyA », « midi:60 ») -> { track, midi, handle, start, vel }
  function noteOn(key, pad, midi, vel) {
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
    const handle = SS.audio.liveNoteOn(play, midi, vel);
    const track = rec ? ready || trackFor(src === 'drums' ? pad : 0) : play;
    const h = { track, play, midi, handle, start: pos, vel, early };
    held.set(key, h);
    light(src === 'drums' ? pad : padNotes().indexOf(midi), true);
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
    SS.audio.liveNoteOff(h.play, h.handle);
    light(h.track.type === 'drum' ? L().DRUM_PADS.indexOf(h.track.sound) : padNotes().indexOf(h.midi), false);
    if (h.start == null || !P().tracks.includes(h.track)) return;
    const end = posNow();
    const stop = end == null || end < h.start ? h.start + 1 : Math.max(end, h.start + 0.05);
    afterStart(h.early, () => {
      SS.live.writeNote(h.track, { ...SS.live.place(h.start, stop, st.quant ? 1 : 0, steps()), midi: h.midi, vel: h.vel });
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
  function releaseAll() {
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
    if (m.type === 'on') noteOn('midi:' + m.note, null, m.note, Math.max(0.05, m.vel / 127));
    else if (m.type === 'off') noteOff('midi:' + m.note);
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
      meter.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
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
  const hasMic = () => layers().some((l) => l.src === 'mic');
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
      .filter((l) => l.src === 'bass' || l.src === 'keys')
      .flatMap(layerTracks)
      .filter((t) => t.events && t.events.length);
    moved.forEach((t) => t.events.forEach((e) => (e.notes = e.notes.map((m) => L().transposeNote(m, from, k)))));
    scene().key = k;
    if (moved.length) {
      renderLanes();
      gridSoon();
      app.changed();
    }
    render();
    renderKeyPop();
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
    if (layers().length && scene() && scene().tempo !== st.tempo) {
      scene().tempo = st.tempo;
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
  /* ---------- Volume d'une couche (téléphone : bouton du volume → curseur en grand) ---------- */
  let volAt = -1;
  function openVol(i, row) {
    const pop = $('#lpVolPop');
    if (!pop.hidden && volAt === i) return void (pop.hidden = true);
    volAt = i;
    const l = layers()[i];
    if (!l) return;
    $('#lpVolName').textContent = l.name;
    pop.hidden = false;
    // sous la couche touchée (au-dessus si elle est trop bas)
    const r = row.getBoundingClientRect();
    const d = dlg.getBoundingClientRect();
    const below = r.bottom - d.top + 4;
    pop.style.top = `${below + pop.offsetHeight > d.height - 8 ? r.top - d.top - pop.offsetHeight - 4 : below}px`;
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
        <button type="button" class="btn lp-tog" id="lpCount" aria-label="Décompte">1-2-3-4</button>
        <button type="button" class="btn lp-tog" id="lpQuant" aria-label="Calé">⌗<span class="lp-long"> Calé</span></button>
        <span id="lpHelpTop"></span>
        <button type="button" class="btn btn-icon" id="lpClose" aria-label="Fermer le Looper">✕</button>
      </div>
      <div class="lp-keypop" id="lpKeyPop" hidden></div>
      <div class="lp-keypop lp-volpop" id="lpVolPop" hidden><div class="lp-volname" id="lpVolName"></div><div class="lp-volrow"><button type="button" class="btn" data-dv="-10" aria-label="Moins fort">−</button><input type="range" id="lpVolIn" min="0" max="150" step="1" aria-label="Volume"><button type="button" class="btn" data-dv="10" aria-label="Plus fort">＋</button><b id="lpVolV"></b></div></div>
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
          </div>
        </div>
        <div class="lp-main">
          <div class="lp-layers" id="lpLayers"></div>
          <div class="lp-head lp-srcs"><span class="lp-tabs" id="lpTabs"></span><span id="lpHelpSrc"></span><span class="spacer"></span><select id="lpSound" aria-label="Son"></select><span class="lp-kb" id="lpKb"><button type="button" class="btn" id="lpChroma" aria-label="Notes des pads"></button><button type="button" class="btn" id="lpOctDn" aria-label="Octave plus grave">−</button><span class="lp-oct" id="lpOct" title="Octave de la note la plus grave"></span><button type="button" class="btn" id="lpOctUp" aria-label="Octave plus aiguë">＋</button></span></div>
          <div class="lp-pads" id="lpPads"></div>
        </div>
      </div>`;
    document.body.append(dlg);
    $('#lpHelpTop').append(SS.helpTip('Longueur : Libre = la boucle prend la longueur de la 1re prise (1, 2, 4, 8 ou 16 mesures). 1-2-3-4 : une mesure de décompte avant la 1re prise et avant ▶ Lecture. Calé : les notes jouées tombent sur la double croche la plus proche. Le tempo et la tonalité sont ceux de la scène du Looper ; les pads de Basse et Clavier jouent la gamme de la tonalité. On les change à l’arrêt, même après les couches : Batterie, Basse et Clavier suivent (notes transposées) ; pas avec une couche Micro, qui est un enregistrement. Chaque passage enregistré est une couche : double toucher (à l’arrêt) pour voir et modifier ses notes, appui long pour son volume, M la coupe, le curseur règle son volume, × la retire (↷ la remet). Les couches sont des pistes de la Grille, dans la scène « Looper » ; « → Chanson » ajoute cette scène à l’arrangement.', 'Looper'));
    $('#lpHelpSrc').append(SS.helpTip('Avec quoi on joue la prochaine couche. Pads à la souris ou au doigt, touches 1 2 3 4, A Z E R, Q S D F, W X C V (à la place des pads), ou clavier MIDI branché. Basse et Clavier : les pads jouent la gamme de la scène (Gamme) ou toutes les notes demi-ton par demi-ton (Notes) ; − et ＋ changent d’octave (au milieu : l’octave de la note la plus grave). Espace : le gros bouton.', 'Jouer'));
    $('#lpBig').addEventListener('click', press);
    $('#lpStop').addEventListener('click', stopAll);
    $('#lpUndo').addEventListener('click', undo);
    $('#lpRedo').addEventListener('click', restoreLayer);
    $('#lpClear').addEventListener('click', clearAll);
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
      if (t && !t.closest('#lpVolPop')) $('#lpVolPop').hidden = true;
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
    $('#lpVolPop').addEventListener('click', (e) => {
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
    $('#lpSound').addEventListener('change', (e) => {
      const old = soundOf(st.src);
      st.sound[st.src] = e.target.value;
      savePrefs();
      dropPreviews(st.src, old);
      preload();
    });
    const pads = $('#lpPads');
    pads.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.lp-pad');
      if (!b) return;
      e.preventDefault();
      pads.setPointerCapture(e.pointerId);
      noteOn('pad:' + e.pointerId, +b.dataset.i, null, 0.85);
    });
    // appui long sur un pad : ni sélection du texte, ni menu, ni loupe (cela coupait le jeu au doigt)
    pads.addEventListener('touchstart', (e) => e.target.closest('.lp-pad') && e.cancelable && e.preventDefault(), { passive: false });
    const inField = (e) => !!(e.target instanceof Element && e.target.closest('input, select'));
    dlg.addEventListener('contextmenu', (e) => !inField(e) && e.preventDefault());
    dlg.addEventListener('selectstart', (e) => !inField(e) && e.preventDefault());
    const up = (e) => noteOff('pad:' + e.pointerId);
    pads.addEventListener('pointerup', up);
    pads.addEventListener('pointercancel', up);
    $('#lpLayers').addEventListener('click', (e) => {
      const row = e.target.closest('.lp-layer');
      const b = e.target.closest('button[data-a]');
      if (!row || !b) return;
      const layer = layers()[+row.dataset.i];
      if (!layer) return;
      if (b.dataset.a === 'x') return removeLayer(layer);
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
    SS.looperEdit.open({
      host: dlg,
      layer,
      tracks: () => layerTracks(layer),
      others: () => layers().filter((l) => l !== layer).flatMap(layerTracks),
      addPiece: (piece) => {
        const kit = SS.Band.kitOfTrack(layerTracks(layer)[0]) || soundOf('drums');
        const po = SS.Band.pieceOpts(kit, piece);
        const t = SS.newTrack({ ...po.opts, name: `${layer.name} · ${po.label}`, color: COLOR.drums }, p);
        p.tracks.push(t);
        layer.tracks.push(t.id);
        SS.audio.prepareTrack(t);
        SS.audio.ensureBus(t);
        return t;
      },
      scale: () => {
        const k = curKey();
        const pcs = SS.harmony.scale(k).map((d) => d.pc);
        return { notes: L().gridNotes(k, layer.src), pcs, tonic: pcs[0] };
      },
      label: noteInKey,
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
        // éléments de batterie ajoutés puis vidés : retirés
        const empty = layerTracks(layer).filter((t) => !hasNotes(t));
        if (empty.length && empty.length < layerTracks(layer).length) {
          app.removeTracks(empty);
          layer.tracks = layer.tracks.filter((id) => trackById(id));
        }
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
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      return e.shiftKey ? restoreLayer() : undo();
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) press();
      return;
    }
    const i = L().PAD_KEYS.indexOf(e.code);
    if (i < 0 || e.target.tagName === 'SELECT') return;
    e.preventDefault();
    if (!e.repeat) noteOn('key:' + e.code, i, null, 0.85);
  }
  function onKeyUp(e) {
    e.stopPropagation();
    if (e.code === 'Space' && e.target.tagName === 'BUTTON') e.preventDefault(); // pas de clic du bouton en plus du gros bouton
    if (L().PAD_KEYS.includes(e.code)) noteOff('key:' + e.code);
  }
  function render() {
    if (!dlg || !dlg.open) return;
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
    $('#lpStop').disabled = st.mode === 'idle';
    $('#lpToSong').disabled = !ls.length;
    $('#lpLayers').innerHTML = ls.length
      ? ls
          .map((l, i) => {
            const ts = layerTracks(l);
            const muted = ts.length && ts.every((t) => t.mute);
            const vol = ts.length ? Math.round(ts[0].volume * 100) : 80;
            const live = st.cur && st.cur.layer === l;
            return `<div class="lp-layer${muted ? ' muted' : ''}${live ? ' live' : ''}" data-i="${i}">
              <span class="lp-dot ${l.src}"></span>
              <div class="lp-lname"><div>${esc(l.name)}${l.busy ? ' …' : ''}</div><div class="lp-lane" data-i="${i}"><i class="lp-ph"></i></div></div>
              <input type="range" min="0" max="150" value="${vol}" aria-label="Volume de ${esc(l.name)}">
              <button type="button" class="btn lp-tog${muted ? ' on' : ''}" data-a="m" aria-label="Couper ${esc(l.name)}">M</button>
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
    if (st.src === 'mic') {
      if (!$('#lpPads .lp-mic')) {
        $('#lpPads').innerHTML = '<div class="lp-mic"><span class="lp-mic-ico">🎙</span><div class="lp-vu"><b id="lpVu"></b></div><span id="lpMicHelp"></span></div>';
        $('#lpMicHelp').append(SS.helpTip('Une couche au micro (voix, guitare branchée) dure une boucle entière : ＋ Ajouter, elle commence au prochain début de la boucle et s’arrête seule à la fin. Un casque évite que le micro réentende la boucle. La prise est rangée dans Mes sons.', 'Micro'));
      }
      return;
    }
    const labels = st.src === 'drums' ? L().DRUM_PADS.map((d) => SS.Band.drumLabel(d)) : padNotes().map(noteInKey);
    const keys = '1234AZERQSDFWXCV';
    // pads reconstruits seulement s'ils changent : un pad tenu n'est pas remplacé sous le doigt
    const sig = st.src + '|' + labels.join(',');
    const padsEl = $('#lpPads');
    if (padsEl.dataset.sig === sig && padsEl.querySelector('.lp-pad')) return;
    padsEl.dataset.sig = sig;
    padsEl.innerHTML = labels.map((t, i) => `<button type="button" class="lp-pad ${st.src}" data-i="${i}">${esc(t)}<kbd>${keys[i]}</kbd></button>`).join('');
  }
  let soundSrc = '';
  function renderSound() {
    const sel = $('#lpSound');
    const k = kbOf(st.src);
    $('#lpKb').hidden = st.src !== 'bass' && st.src !== 'keys';
    $('#lpChroma').textContent = k.chroma ? 'Notes' : 'Gamme';
    $('#lpChroma').title = k.chroma ? 'Pads : toutes les notes, demi-ton par demi-ton' : 'Pads : les notes de la gamme';
    $('#lpOctDn').disabled = (k.oct || 0) <= -2;
    $('#lpOctUp').disabled = (k.oct || 0) >= 2;
    if (st.src === 'bass' || st.src === 'keys') $('#lpOct').textContent = String(Math.floor(Math.min(...padNotes()) / 12) - 1);
    $('#lpChroma').classList.toggle('on', !!k.chroma);
    sel.hidden = st.src === 'mic';
    if (st.src === 'mic') return;
    if (soundSrc !== st.src) {
      soundSrc = st.src;
      const fams = (SS.phoneSounds && SS.phoneSounds.FAMS[st.src]) || [];
      const kind = st.src === 'drums' ? 'drums' : st.src;
      sel.innerHTML = fams
        .map((f) => `<optgroup label="${esc(f[1])}">${f[2].map((tok) => `<option value="${esc(tok)}">${esc(SS.phoneSounds.info(tok, kind).label)}</option>`).join('')}</optgroup>`)
        .join('');
      if (![...sel.options].some((o) => o.value === soundOf(st.src))) sel.append(new Option(soundOf(st.src), soundOf(st.src)));
    }
    sel.value = soundOf(st.src);
  }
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
    const vu = dlg.querySelector('#lpVu');
    if (vu) vu.style.width = Math.min(100, meterLevel() * 140).toFixed(0) + '%';
    if (st.mic && st.mode === 'dub') $('#lpBigS').textContent = BIG.dub()[1];
    const ph = pos != null && pos >= 0 ? ((((pos % n) + n) % n) / n) * 100 : -10;
    dlg.querySelectorAll('.lp-ph').forEach((x) => (x.style.left = ph + '%'));
    raf = requestAnimationFrame(frame);
  }

  /* ---------------- Ouvrir, fermer ---------------- */
  function toSong() {
    const p = P();
    const sc = scene();
    if (!sc || !layers().length) return;
    if (!p.song.some((b) => b.scene === sc.id)) p.song.push({ scene: sc.id, repeat: 1 });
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
    app.stop();
    if (SS.live && SS.live.setOn) SS.live.setOn(false);
    st.backTo = null;
    st.redo = [];
    st.tempo = null;
    ensureScene();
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
    stopAll();
    meterOff();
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
    /** Tonalité de la scène du Looper ({ tonic, mode }) ; refusée une fois une couche de Basse, Clavier ou Micro jouée. */
    setKey: (k) => {
      if (keyLocked() || !SS.harmony.valid(k)) return false;
      setKey(k);
      return true;
    },
    /** État lisible (Claude) : scène, mode, couches. */
    state: () => ({
      ouvert: !!(dlg && dlg.open),
      scene: scene() ? scene().name : null,
      mode: st.mode,
      source: st.src,
      tonalite: SS.harmony.label(curKey()),
      editeur: SS.looperEdit.isOpen() ? SS.looperEdit.layer().name : null,
      couches: layers().map((l) => ({ nom: l.name, source: l.src, pistes: layerTracks(l).map((t) => t.name), muette: layerTracks(l).every((t) => t.mute) })),
    }),
  };
})();
