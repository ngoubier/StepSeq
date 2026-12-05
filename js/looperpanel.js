/*
 * Fenêtre du Looper (menu principal → Looper…) : construire une scène couche par couche, comme avec une pédale de
 * boucle. Logique pure dans js/looper.js.
 *
 * Le gros bouton enchaîne : ● Enregistrer (décompte d'une mesure si 1-2-3-4) → la 1re prise tourne en boucle (seule à
 * la fin de la longueur choisie, ou au 2e toucher en longueur Libre) → ＋ Ajouter une couche par-dessus → la garder.
 * On joue sur 8 pads (souris, doigt, touches Q S D F G H J K) ou au clavier MIDI. Chaque couche est faite de pistes
 * ordinaires (js/looper.js) : M la coupe, le curseur règle son volume, × la retire, ↶ retire la dernière, ↷ la remet.
 * La scène du Looper (« Looper 1 ») est une vraie scène : « → Chanson » l'ajoute à l'arrangement.
 *
 * SS.looperPanel.init({ project, changed, play, stop, switchScene, setBarsQuiet, removeTracks, renderAll })
 * SS.looperPanel.open() ; isOpen() ; state() (pour Claude, js/claude-tools.js).
 */
window.SS = window.SS || {};

SS.looperPanel = (() => {
  const L = () => SS.looper;
  let app = null;
  let dlg = null;
  const $ = (q) => dlg.querySelector(q);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PREFS = 'stepseq.looper';
  const st = {
    mode: 'idle', // idle | count | rec | play | dub
    src: 'drums',
    sound: {}, // son choisi par source
    len: 2, // mesures ; 0 = Libre
    click: true,
    count: true,
    quant: true,
    cur: null, // couche en cours d'enregistrement : { layer, sound, first }
    free: false, // 1re prise en longueur Libre
    redo: [], // couches retirées par ↶ : { layer, tracks, index }
    sceneId: null,
    backTo: null, // scène d'avant l'ouverture (retour si le Looper est fermé sans couche)
    prevMidi: null,
  };
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) || '{}');
    ['len', 'click', 'count', 'quant', 'sound'].forEach((k) => p[k] !== undefined && (st[k] = p[k]));
  } catch (e) {
    /* stockage indisponible */
  }
  const savePrefs = () => {
    try {
      const { len, click, count, quant, sound } = st;
      localStorage.setItem(PREFS, JSON.stringify({ len, click, count, quant, sound }));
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
  const COLOR = { drums: SS.COLORS[5], bass: SS.COLORS[8], keys: SS.COLORS[2] };
  const preview = new Map(); // `${src}|${son}|${pad}` -> piste hors projet, pour jouer les pads hors enregistrement
  function trackOpts(src, sound, pad) {
    if (src === 'drums') return SS.Band.pieceOpts(sound, L().DRUM_PADS[pad]).opts;
    return SS.Band.choiceOpts(sound);
  }
  function previewTrack(src, pad) {
    const sound = soundOf(src);
    const k = `${src}|${sound}|${src === 'drums' ? pad : 0}`;
    if (!preview.has(k)) preview.set(k, SS.newTrack({ ...trackOpts(src, sound, pad), name: 'Looper', color: COLOR[src] }, P()));
    return preview.get(k);
  }
  /** Charge les sons des pads de la source en cours (avant le premier coup). */
  function preload() {
    const src = st.src;
    if (src === 'drums') L().DRUM_PADS.forEach((_, i) => SS.audio.preparePreview(previewTrack(src, i), null).catch(() => {}));
    else SS.audio.preparePreview(previewTrack(src, 0), padNotes()).catch(() => {});
  }
  const padNotes = () => L().padNotes(SS.sceneKey(P(), scene() || undefined), st.src);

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
    render();
    return layer;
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
      gridSoon();
      render();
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
      SS.ui.toast('Rien de joué : pas de couche gardée.');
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
      return SS.ui.toast('Touche encore « Tout effacer » pour retirer toutes les couches.', 2500);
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
        st.mode = 'play';
        startPlay(0);
      } else startFirst();
    } else if (st.mode === 'count') stopAll();
    else if (st.mode === 'rec') finishFirst();
    else if (st.mode === 'play') {
      newLayer(false);
      st.mode = 'dub';
    } else if (st.mode === 'dub') {
      endLayer();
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
      const tracks = layerTracks(st.cur.layer);
      const content = tracks.map((t) => (t.type === 'drum' ? L().wrapSteps(t.steps, n) : L().wrapEvents(t.events, n)));
      app.setBarsQuiet(bars);
      tracks.forEach((t, i) => (t.type === 'drum' ? (t.steps = content[i]) : (t.events = content[i])));
      st.free = false;
    }
    const kept = endLayer();
    if (!kept) return stopAll();
    st.mode = 'play';
    render();
  }
  function stopAll() {
    releaseAll();
    if (st.cur) endLayer();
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
    if (st.mode === 'count' && pos >= 0) {
      st.mode = 'rec';
      render();
    } else if (st.mode === 'rec' && !st.free && pos >= steps()) finishFirst();
  }

  /* ---------------- Jeu ---------------- */
  const held = new Map(); // source (« pad:3 », « key:KeyA », « midi:60 ») -> { track, midi, handle, start, vel }
  function noteOn(key, pad, midi, vel) {
    if (held.has(key)) noteOff(key);
    SS.audio.ensureCtx();
    let pos = recording() ? posNow() : null;
    if (pos != null && pos < 0) pos = null;
    const src = st.cur && pos != null ? st.cur.layer.src : st.src;
    if (src === 'drums' && pad == null) pad = L().drumPadOf(midi);
    if (src !== 'drums' && midi == null) midi = L().padNotes(SS.sceneKey(P(), scene() || undefined), src)[pad];
    const track = pos != null && st.cur ? trackFor(src === 'drums' ? pad : 0) : previewTrack(src, pad);
    const handle = SS.audio.liveNoteOn(track, midi, vel);
    const h = { track, midi, handle, start: pos, vel };
    held.set(key, h);
    light(src === 'drums' ? pad : padNotes().indexOf(midi), true);
    if (pos != null && track.type === 'drum') {
      SS.live.writeNote(track, { ...SS.live.place(pos, pos + 0.5, 1, steps()), midi, vel });
      h.start = null;
      laneSoon();
    }
  }
  function noteOff(key) {
    const h = held.get(key);
    if (!h) return;
    held.delete(key);
    SS.audio.liveNoteOff(h.track, h.handle);
    light(h.track.type === 'drum' ? L().DRUM_PADS.indexOf(h.track.sound) : padNotes().indexOf(h.midi), false);
    if (h.start == null || !P().tracks.includes(h.track)) return;
    const end = posNow();
    const stop = end == null ? h.start + 1 : Math.max(end, h.start + 0.05);
    SS.live.writeNote(h.track, { ...SS.live.place(h.start, stop, st.quant ? 1 : 0, steps()), midi: h.midi, vel: h.vel });
    laneSoon();
  }
  function releaseAll() {
    [...held.keys()].forEach(noteOff);
  }
  function light(i, on) {
    const el = dlg && dlg.querySelector(`.lp-pad[data-i="${i}"]`);
    if (el) el.classList.toggle('hit', on);
  }
  function onMidi(m) {
    if (m.type === 'on') noteOn('midi:' + m.note, null, m.note, Math.max(0.05, m.vel / 127));
    else if (m.type === 'off') noteOff('midi:' + m.note);
  }

  /* ---------------- Affichage ---------------- */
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
    dub: () => ['● Ajoute…', 'garder'],
  };
  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'lp-dialog';
    dlg.setAttribute('aria-label', 'Looper');
    const lens = L().LENGTHS.map((n) => `<option value="${n}">${n ? n + ' mes.' : 'Libre'}</option>`).join('');
    dlg.innerHTML = `<div class="lp-top">
        <h2>⟲ Looper</h2><span class="lp-scene" id="lpScene"></span><span class="spacer"></span>
        <label class="lp-field">Tempo <input id="lpTempo" type="number" min="40" max="240" step="1"></label>
        <label class="lp-field">Longueur <select id="lpLen">${lens}</select></label>
        <button type="button" class="btn lp-tog" id="lpClick">♩ Clic</button>
        <button type="button" class="btn lp-tog" id="lpCount">1-2-3-4</button>
        <button type="button" class="btn lp-tog" id="lpQuant">⌗ Calé</button>
        <span id="lpHelpTop"></span>
        <button type="button" class="btn btn-icon" id="lpClose" aria-label="Fermer le Looper">✕</button>
      </div>
      <div class="lp-body">
        <div class="lp-ped">
          <button type="button" class="lp-big" id="lpBig"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" class="lp-ring" id="lpRing"/></svg><span class="lp-big-t" id="lpBigT"></span><small id="lpBigS"></small></button>
          <div class="lp-pos" id="lpPos">—</div>
          <div class="lp-beats" id="lpBeats"></div>
          <div class="lp-row">
            <button type="button" class="btn" id="lpStop">■ Stop</button>
            <button type="button" class="btn" id="lpUndo" title="Retirer la dernière couche (Ctrl+Z)">↶ Annuler</button>
            <button type="button" class="btn" id="lpRedo" title="Remettre la couche retirée">↷</button>
            <button type="button" class="btn" id="lpClear">Tout effacer</button>
          </div>
          <div class="lp-hint" id="lpHint"></div>
        </div>
        <div class="lp-main">
          <div class="lp-head"><span class="lp-lab">Couches</span><span id="lpHelpLayers"></span><span class="spacer"></span><button type="button" class="btn" id="lpToSong">→ Chanson</button></div>
          <div class="lp-layers" id="lpLayers"></div>
          <div class="lp-head lp-srcs"><span class="lp-tabs" id="lpTabs"></span><span id="lpHelpSrc"></span><span class="spacer"></span><select id="lpSound" aria-label="Son"></select></div>
          <div class="lp-pads" id="lpPads"></div>
        </div>
      </div>`;
    document.body.append(dlg);
    $('#lpHelpTop').append(SS.helpTip('Longueur : Libre = la boucle prend la longueur de la 1re prise (1, 2, 4, 8 ou 16 mesures). 1-2-3-4 : une mesure de décompte avant la 1re prise. Calé : les notes jouées tombent sur la double croche la plus proche. Le tempo est celui de la scène du Looper.', 'Looper'));
    $('#lpHelpLayers').append(SS.helpTip('Chaque passage enregistré est une couche : M la coupe, le curseur règle son volume, × la retire (↷ la remet). Les couches sont des pistes de la Grille, dans la scène « Looper » ; « → Chanson » ajoute cette scène à l’arrangement.', 'Couches'));
    $('#lpHelpSrc').append(SS.helpTip('Avec quoi on joue la prochaine couche. Pads à la souris ou au doigt, touches Q S D F G H J K, ou clavier MIDI branché. Basse et Clavier : les pads jouent la gamme de la scène. Espace : le gros bouton.', 'Jouer'));
    $('#lpBig').addEventListener('click', press);
    $('#lpStop').addEventListener('click', stopAll);
    $('#lpUndo').addEventListener('click', undo);
    $('#lpRedo').addEventListener('click', restoreLayer);
    $('#lpClear').addEventListener('click', clearAll);
    $('#lpClose').addEventListener('click', () => dlg.close());
    $('#lpToSong').addEventListener('click', toSong);
    $('#lpLen').addEventListener('change', (e) => {
      st.len = +e.target.value;
      savePrefs();
    });
    $('#lpTempo').addEventListener('change', (e) => {
      const v = Math.round(+e.target.value);
      if (v >= 40 && v <= 240) st.tempo = v;
      render();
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
      preload();
      render();
    });
    $('#lpSound').addEventListener('change', (e) => {
      st.sound[st.src] = e.target.value;
      savePrefs();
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
      layerTracks(layers()[+row.dataset.i]).forEach((t) => (t.volume = +e.target.value / 100));
    });
    $('#lpLayers').addEventListener('change', (e) => {
      if (e.target.type === 'range') {
        app.renderAll();
        app.changed();
      }
    });
    dlg.addEventListener('keydown', onKey);
    dlg.addEventListener('keyup', onKeyUp);
    dlg.addEventListener('close', onClose);
  }
  function onKey(e) {
    e.stopPropagation(); // pas de raccourcis de la Grille derrière la fenêtre
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
    if (e.key === 'Escape') return;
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
    $('#lpTempo').value = st.tempo || (sc ? SS.tempoOf(P(), sc) : P().tempo);
    $('#lpLen').value = String(st.len);
    const locked = ls.length > 0 || st.mode !== 'idle';
    $('#lpTempo').disabled = locked;
    $('#lpLen').disabled = locked;
    $('#lpClick').classList.toggle('on', st.click);
    $('#lpCount').classList.toggle('on', st.count);
    $('#lpQuant').classList.toggle('on', st.quant);
    $('#lpUndo').disabled = !ls.length;
    $('#lpRedo').disabled = !st.redo.length;
    $('#lpClear').disabled = !ls.length;
    $('#lpStop').disabled = st.mode === 'idle';
    $('#lpToSong').disabled = !ls.length;
    const p = P();
    $('#lpHint').textContent = ls.length || st.mode !== 'idle' ? (st.free ? 'Boucle libre' : `Boucle de ${p.bars} mesure${p.bars > 1 ? 's' : ''} à ${SS.tempoOf(p)}`) : '';
    $('#lpLayers').innerHTML = ls.length
      ? ls
          .map((l, i) => {
            const ts = layerTracks(l);
            const muted = ts.length && ts.every((t) => t.mute);
            const vol = ts.length ? Math.round(ts[0].volume * 100) : 80;
            const live = st.cur && st.cur.layer === l;
            return `<div class="lp-layer${muted ? ' muted' : ''}${live ? ' live' : ''}" data-i="${i}">
              <span class="lp-dot ${l.src}"></span>
              <div class="lp-lname"><div>${esc(l.name)}</div><div class="lp-lane" data-i="${i}"><i class="lp-ph"></i></div></div>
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
    const labels = st.src === 'drums' ? L().DRUM_PADS.map((d) => SS.Band.drumLabel(d)) : padNotes().map((m) => SS.noteNameFr(m));
    const keys = 'QSDFGHJK';
    $('#lpPads').innerHTML = labels.map((t, i) => `<button type="button" class="lp-pad ${st.src}" data-i="${i}">${esc(t)}<kbd>${keys[i]}</kbd></button>`).join('');
  }
  let soundSrc = '';
  function renderSound() {
    const sel = $('#lpSound');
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
        if (t.type === 'drum') t.steps.forEach((v, s) => v > 0 && marks.push([s, 0.5, v]));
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
    SS.ui.toast(`« ${sc.name} » est dans l’arrangement.`);
  }
  function open() {
    if (!app) return;
    if (SS.band && SS.band.active && SS.band.active()) return SS.ui.toast('Le Looper s’ouvre depuis la Grille.');
    if (!dlg) build();
    if (dlg.open) return;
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
    // clavier MIDI : les notes viennent au Looper tant que la fenêtre est ouverte
    if (SS.midiIn && SS.midiIn.supported()) {
      st.prevMidi = SS.midiIn.handler();
      SS.midiIn.wasGranted().then((ok) => ok && dlg.open && SS.midiIn.start(onMidi));
    }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function onClose() {
    stopAll();
    preview.forEach((t) => SS.audio.removeTrack(t.id));
    preview.clear();
    if (SS.midiIn && SS.midiIn.granted() && SS.midiIn.handler() === onMidi) SS.midiIn.start(st.prevMidi || (() => {}));
    dropEmptyScene();
    st.sceneId = null;
  }

  return {
    init: (a) => (app = a),
    open,
    isOpen: () => !!(dlg && dlg.open),
    press: () => dlg && dlg.open && press(),
    /** État lisible (Claude) : scène, mode, couches. */
    state: () => ({
      ouvert: !!(dlg && dlg.open),
      scene: scene() ? scene().name : null,
      mode: st.mode,
      source: st.src,
      couches: layers().map((l) => ({ nom: l.name, source: l.src, pistes: layerTracks(l).map((t) => t.name), muette: layerTracks(l).every((t) => t.mute) })),
    }),
  };
})();
