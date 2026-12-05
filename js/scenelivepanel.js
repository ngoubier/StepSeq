/*
 * js/scenelivepanel.js — mode « Direct » de la Grille : lancer les scènes en direct (logique dans js/scenelive.js).
 *
 * Bouton « Direct » à côté de Chanson | Scène (frise du haut) → bandeau en bas de l'écran : un gros bouton par scène
 * (touches 1 à 9, notes d'un clavier MIDI ou de pads), réglage du départ, ■ Arrêt, et la ligne « Joué » avec
 * « Garder comme arrangement » (une étape Ctrl+Z). Le moteur (js/audio.js, opts.live) demande à chaque pas s'il faut
 * changer de scène.
 *
 * Expose SS.sceneLivePanel : { init, on, toggle(on, hôte), engineOpts, launch, stop, keep, clear, state, inWizard }.
 * Utilisé par js/main.js (lecture), js/song.js (bouton Direct), js/band.js (Direct de l'Assistant, avec son hôte) et
 * js/claude-tools.js (outil scenesDirect).
 */
window.SS = window.SS || {};

SS.sceneLivePanel = (() => {
  const L = () => SS.sceneLive;
  const QKEY = 'stepseq.direct.quant';
  let app = null;
  let host = null; // { project, play, stop, loadScene, keep(blocks), onVisible? } : la Grille, ou l'Assistant (toggle(true, hôte))
  let grid = null;
  let dock, padsEl, orderEl, quantSel, keepBtn, beatsEl;
  let isOn = false;
  let st = null;
  let shownScene = null; // scène qu'on entend (l'affichage suit le son, pas la programmation)
  let midiPrev = null;

  const h = (tag, attrs = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    children.flat().forEach((c) => c != null && el.append(c));
    return el;
  };
  const p = () => host.project();
  const colorOf = (sc) => SS.wizPlayBar.colorOf(String(sc.sec || sc.name || '').replace(/\s*\d+$/, ''));
  const sceneOf = (id) => p().scenes.find((s) => s.id === id);
  const playing = () => SS.audio.isPlaying();

  /** Départ choisi (retenu d'une fois sur l'autre). */
  function setQuant(q) {
    state().quant = q;
    if (quantSel) quantSel.value = q;
    try {
      localStorage.setItem(QKEY, q);
    } catch (e) {
      /* ignore */
    }
  }
  function readQuant() {
    try {
      return localStorage.getItem(QKEY) || '1';
    } catch (e) {
      return '1';
    }
  }

  function state() {
    if (!st) st = L().create({ quant: readQuant() });
    return st;
  }

  /** Options du moteur pour une lecture en mode Direct (js/main.js → SS.audio.start). */
  function engineOpts() {
    const s = state();
    s.cur = null;
    s.stopAsked = false;
    if (s.queued == null) s.queued = p().current; // ▶ sans choix : la scène en cours
    shownScene = null;
    return {
      pick: (pos) => {
        const act = L().step(s, pos);
        if (act && act.scene != null && !sceneOf(act.scene)) return null; // scène supprimée entre-temps
        return act;
      },
      onScene: (id) => host.loadScene(id),
      onVisible: (id) => {
        if (id != null) shownScene = id;
        if (id != null && host.onVisible) host.onVisible(id);
        render();
      },
      onEnd: () => {
        shownScene = null;
        host.stop();
        render();
      },
    };
  }

  /** Toucher une scène : en lecture, elle part au prochain départ ; à l'arrêt, la lecture démarre sur elle. */
  function launch(id) {
    if (!sceneOf(id)) return false;
    L().launch(state(), id);
    if (!playing()) host.play();
    render();
    return true;
  }
  function stop() {
    if (!playing()) return;
    L().stop(state());
    render();
  }

  /** L'ordre joué devient l'arrangement (une étape Ctrl+Z). */
  function keep() {
    const s = state();
    const blocks = L().toSong(s.log).filter((b) => sceneOf(b.scene));
    if (!blocks.length || !host.keep(blocks)) return false;
    s.log = s.cur != null ? [{ scene: s.cur }] : []; // le passage en cours continue d'être noté
    render();
    return true;
  }
  function clear() {
    const s = state();
    s.log = s.cur != null && playing() ? [{ scene: s.cur }] : [];
    render();
  }

  /* ---------- dessin ---------- */
  function render() {
    if (!dock || !isOn) return;
    const s = state();
    const scenes = p().scenes;
    const now = playing() ? shownScene : null;
    padsEl.replaceChildren(
      ...scenes.map((sc, i) =>
        h('button', {
          type: 'button',
          class: `sl-pad${now === sc.id ? ' playing' : ''}${s.queued === sc.id && playing() ? ' queued' : ''}`,
          style: `--c:${colorOf(sc)}`,
          'data-id': sc.id,
          'aria-pressed': now === sc.id ? 'true' : 'false',
        },
        i < 9 ? h('kbd', {}, String(i + 1)) : null,
        h('b', {}, sc.name),
        h('small', {}, `${sc.bars} mes.`),
        h('i', { class: 'sl-fill' }))
      )
    );
    const blocks = L().toSong(s.log);
    const total = blocks.reduce((a, b) => a + ((sceneOf(b.scene) || {}).bars || 1) * b.repeat, 0) || 1;
    orderEl.replaceChildren(
      ...(blocks.length
        ? blocks.map((b) => {
          const sc = sceneOf(b.scene);
          if (!sc) return null;
          return h('span', { class: 'sl-o', style: `--c:${colorOf(sc)};flex:${(sc.bars * b.repeat) / total} 1 0` }, sc.name + (b.repeat > 1 ? ` ×${b.repeat}` : ''));
        })
        : [h('span', { class: 'sl-empty' }, '–')])
    );
    keepBtn.disabled = !blocks.length;
    dock.querySelector('.sl-stop').classList.toggle('queued', !!s.stopAsked && playing());
  }

  /** À chaque pas entendu : avancée dans la scène (remplissage du bouton) et temps de la mesure. */
  function setStep(step) {
    if (!isOn || !dock) return;
    const pr = p();
    const pad = shownScene && padsEl.querySelector(`.sl-pad[data-id="${shownScene}"] .sl-fill`);
    if (pad) pad.style.width = step < 0 ? '0' : `${((step + 1) / SS.totalSteps(pr)) * 100}%`;
    const beat = step < 0 ? -1 : Math.floor((step % SS.stepsPerBar(pr)) / SS.stepsPerBeat(pr));
    [...beatsEl.children].forEach((b, i) => b.classList.toggle('on', i === beat));
    if (step < 0 && shownScene) {
      shownScene = null;
      render();
    }
  }

  function renderBeats() {
    const n = Math.max(1, Math.round(SS.stepsPerBar(p()) / SS.stepsPerBeat(p())));
    beatsEl.replaceChildren(...Array.from({ length: n }, (_, i) => h('i', { class: i ? '' : 'one' })));
  }

  /* ---------- ouverture ---------- */
  function toggle(want = !isOn, other = null) {
    if (want && isOn && (other || grid) !== host) toggle(false); // la Grille passe la main à l'Assistant (ou l'inverse)
    if (want === isOn) return;
    const wasPlaying = playing() || SS.audio.isPaused();
    if (wasPlaying) host.stop();
    isOn = want;
    host = want && other ? other : grid;
    dock.hidden = !want;
    dock.classList.toggle('sl-wiz', host !== grid);
    document.body.classList.toggle('scene-live', want);
    if (want) {
      st = null;
      quantSel.value = state().quant;
      renderBeats();
      render();
      midiOn();
    } else midiOff();
    if (host === grid) SS.song.render();
  }

  function midiOn() {
    if (!SS.midiIn || !SS.midiIn.granted()) return; // l'accord se demande au bouton MIDI du mode Jouer
    midiPrev = SS.midiIn.handler();
    SS.midiIn.start((m) => {
      if (!m || m.type !== 'on') return;
      const sc = p().scenes[m.note % 12];
      if (sc) launch(sc.id);
    });
  }
  function midiOff() {
    if (!SS.midiIn || !SS.midiIn.granted()) return;
    SS.midiIn.start(midiPrev || (() => {}));
    midiPrev = null;
  }

  function onKey(e) {
    if (!isOn || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || document.querySelector('dialog[open]')) return;
    if (!/^[1-9]$/.test(e.key)) return;
    const sc = p().scenes[+e.key - 1];
    if (!sc) return;
    e.preventDefault();
    e.stopPropagation();
    launch(sc.id);
  }

  function init(a) {
    app = a;
    // hôte par défaut : la Grille (l'ordre gardé devient project.song, une étape Ctrl+Z)
    host = grid = {
      project: () => app.project(),
      play: () => app.play(),
      stop: () => app.stop(),
      loadScene: (id) => app.loadScene(id),
      keep: (blocks) => {
        const pr = app.project();
        SS.commitScene(pr);
        pr.song = blocks;
        app.state.songStart = 0;
        app.changed();
        SS.song.render();
        SS.ui.toast('L’ordre joué est maintenant l’arrangement (Ctrl+Z pour revenir)', 2400);
        return true;
      },
    };
    dock = document.getElementById('sceneLiveDock');
    if (!dock) return;
    quantSel = h('select', { class: 'sl-quant', 'aria-label': 'Départ' },
      L().QUANTS.map(([v, label]) => h('option', { value: v }, label)));
    quantSel.value = readQuant();
    quantSel.addEventListener('change', () => setQuant(quantSel.value));
    beatsEl = h('span', { class: 'sl-beats', 'aria-hidden': 'true' });
    padsEl = h('div', { class: 'sl-pads' });
    padsEl.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.sl-pad');
      if (b && e.button === 0) launch(b.dataset.id);
    });
    orderEl = h('div', { class: 'sl-order' });
    keepBtn = h('button', { type: 'button', class: 'btn btn-small btn-accent', onclick: keep }, '✓ Garder comme arrangement');
    dock.append(
      h('div', { class: 'sl-row' },
        h('span', { class: 'sl-title' }, 'Direct'),
        beatsEl,
        h('span', { class: 'spacer' }),
        h('span', { class: 'sl-lbl' }, 'Départ'),
        quantSel,
        h('button', { type: 'button', class: 'btn btn-small sl-stop', onclick: stop }, '■ Arrêt'),
        SS.helpTip('Pendant la lecture, touche une scène : elle clignote puis démarre au prochain départ, et joue en boucle tant qu’on n’en choisit pas une autre. ■ Arrêt : fin de la mesure. Touches 1 à 9 ; avec un clavier MIDI déjà autorisé (mode Jouer), Do = 1re scène, Do♯ = 2e… Ce que tu joues s’inscrit dans « Joué » : « Garder » en fait l’arrangement.', 'Direct')),
      padsEl,
      h('div', { class: 'sl-row' }, h('span', { class: 'sl-lbl' }, 'Joué'), orderEl,
        h('button', { type: 'button', class: 'btn btn-small', onclick: clear }, 'Effacer'), keepBtn)
    );
    document.addEventListener('keydown', onKey, true);
  }

  return { init, setQuant, on: () => isOn, inWizard: () => isOn && host !== grid, toggle, engineOpts, launch, stop, keep, clear, setStep, render, state: () => state() };
})();
