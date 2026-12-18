/*
 * Fenêtre « Effets » d'une piste : distorsion, chorus, phaser, flanger, delay, reverb, sidechain et envois vers les bus partagés
 * (reverbs plate / hall et écho communs à tout le morceau, réglés dans project.returns).
 * Delay et reverb reprennent les paramètres de strudel.cc
 * (delay / delaytime / delayfeedback, room / roomsize / roomlp).
 * Les réglages sont dans track.fx et s'entendent immédiatement, y compris pendant la lecture.
 */
window.SS = window.SS || {};

SS.fx = (() => {
  const $ = (s) => document.querySelector(s);
  let app;
  let track = null;
  let snapshot = null;
  const inputs = new Map();

  const lin = (min, max) => ({ to: (x) => min + (max - min) * x, from: (v) => (v - min) / (max - min) });
  const logf = (min, max) => ({ to: (x) => min * Math.pow(max / min, x), from: (v) => Math.log(v / min) / Math.log(max / min) });
  const pct = (v) => (v ? `${Math.round(v * 100)} %` : 'off');

  const SPECS = {
    dist: { label: 'Mix', scale: lin(0, 1), fmt: pct, box: '#fxDistSliders' },
    distDrive: { label: 'Quantité', scale: lin(0, 1), fmt: (v) => `${Math.round(v * 100)} %`, box: '#fxDistSliders' },
    distTone: { label: 'Ton', scale: logf(500, 20000), fmt: (v) => (v < 1000 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1)} kHz`), box: '#fxDistSliders' },
    chorus: { label: 'Mix', scale: lin(0, 1), fmt: pct, box: '#fxChorusSliders' },
    chorusRate: { label: 'Vitesse', scale: logf(0.1, 6), fmt: (v) => `${v.toFixed(2)} Hz`, box: '#fxChorusSliders' },
    chorusDepth: { label: 'Profondeur', scale: lin(0, 1), fmt: (v) => `${Math.round(v * 100)} %`, box: '#fxChorusSliders' },
    phaser: { label: 'Mix', scale: lin(0, 1), fmt: pct, box: '#fxPhaserSliders' },
    phaserRate: { label: 'Vitesse libre', scale: logf(0.03, 10), fmt: (v) => `${v.toFixed(2)} Hz`, box: '#fxPhaserSliders' },
    phaserDepth: { label: 'Profondeur', scale: lin(0, 1), fmt: (v) => `${Math.round(v * 100)} %`, box: '#fxPhaserSliders' },
    phaserCenter: { label: 'Centre', scale: logf(200, 4000), fmt: (v) => (v < 1000 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1)} kHz`), box: '#fxPhaserSliders' },
    phaserFb: { label: 'Résonance', scale: lin(0, 0.9), fmt: (v) => `${Math.round(v * 100)} %`, box: '#fxPhaserSliders' },
    flanger: { label: 'Mix', scale: lin(0, 1), fmt: pct, box: '#fxFlangerSliders' },
    flangerRate: { label: 'Vitesse libre', scale: logf(0.03, 10), fmt: (v) => `${v.toFixed(2)} Hz`, box: '#fxFlangerSliders' },
    flangerDepth: { label: 'Profondeur', scale: lin(0, 1), fmt: (v) => `${Math.round(v * 100)} %`, box: '#fxFlangerSliders' },
    flangerDelay: { label: 'Retard', scale: logf(0.5, 10), fmt: (v) => `${v.toFixed(1).replace('.', ',')} ms`, box: '#fxFlangerSliders' },
    flangerFb: { label: 'Résonance', scale: lin(-0.9, 0.9), fmt: (v) => `${v > 0.005 ? '+' : v < -0.005 ? '−' : ''}${Math.round(Math.abs(v) * 100)} %`, box: '#fxFlangerSliders' },
    delay: { label: 'Mix', scale: lin(0, 1), fmt: pct, box: '#fxDelaySliders' },
    delayFeedback: { label: 'Feedback (répétitions)', scale: lin(0, 0.9), fmt: (v) => `${Math.round(v * 100)} %`, box: '#fxDelaySliders' },
    delayPan: { label: 'Place de l’écho', scale: lin(-1, 1), fmt: (v) => (Math.abs(v) < 0.02 ? 'centre' : v < 0 ? `G ${Math.round(-v * 100)}` : `D ${Math.round(v * 100)}`), box: '#fxDelaySliders' },
    room: { label: 'Mix', scale: lin(0, 1), fmt: pct, box: '#fxRoomSliders' },
    roomSize: { label: 'Taille (durée)', scale: logf(0.2, 10), fmt: (v) => `${v.toFixed(1)} s`, box: '#fxRoomSliders' },
    scDepth: { label: 'Profondeur (baisse du volume)', scale: lin(0, 1), fmt: (v) => `${Math.round(v * 100)} %`, box: '#fxScSliders' },
    scRelease: { label: 'Relâchement (remontée)', scale: logf(0.03, 1), fmt: (v) => `${Math.round(v * 1000)} ms`, box: '#fxScSliders' },
    sendPlate: { label: 'Plate (batterie)', scale: lin(0, 1), fmt: pct, box: '#fxSendSliders' },
    sendHall: { label: 'Hall (instruments)', scale: lin(0, 1), fmt: pct, box: '#fxSendSliders' },
    sendEcho: { label: 'Écho (délai à bande)', scale: lin(0, 1), fmt: pct, box: '#fxSendSliders' },
    sendSpace: { label: 'Cosmos (reverb longue, ambient)', scale: lin(0, 1), fmt: pct, box: '#fxSendSliders' },
    gated: { label: 'Reverb gated (années 80)', scale: lin(0, 1), fmt: pct, box: '#fxGatedSliders' },
    roomLp: { label: 'Brillance', scale: logf(500, 20000), fmt: (v) => (v < 1000 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1)} kHz`), box: '#fxRoomSliders' },
  };

  const PRESETS = {
    dist: [
      { label: 'Chaude', v: { dist: 0.6, distMode: 'soft', distDrive: 0.4, distTone: 9000 } },
      { label: 'Basse électro', v: { dist: 1, distMode: 'fuzz', distDrive: 0.75, distTone: 6000 } },
      { label: 'Stabs saturés', v: { dist: 0.85, distMode: 'hard', distDrive: 0.6, distTone: 5000 } },
      { label: 'Batterie écrasée', v: { dist: 0.7, distMode: 'bits', distDrive: 0.65, distTone: 11000 } },
      { label: 'Off', v: { dist: 0 } },
    ],
    chorus: [
      { label: 'Léger', v: { chorus: 0.3, chorusRate: 0.6, chorusDepth: 0.35 } },
      { label: 'Large', v: { chorus: 0.5, chorusRate: 0.9, chorusDepth: 0.6 } },
      { label: 'Profond', v: { chorus: 0.7, chorusRate: 2.5, chorusDepth: 0.85 } },
      { label: 'Off', v: { chorus: 0 } },
    ],
    phaser: [
      { label: 'Lent (nappe)', v: { phaser: 0.5, phaserRate: 0.12, phaserSync: 0, phaserDepth: 0.75, phaserCenter: 650, phaserFb: 0.4, phaserStages: 6 } },
      { label: 'Disco 70', v: { phaser: 0.55, phaserSync: 4, phaserDepth: 0.85, phaserCenter: 550, phaserFb: 0.55, phaserStages: 8 } },
      { label: 'Psyché', v: { phaser: 0.6, phaserRate: 0.55, phaserSync: 0, phaserDepth: 0.9, phaserCenter: 900, phaserFb: 0.75, phaserStages: 12 } },
      { label: 'Piano électrique', v: { phaser: 0.45, phaserRate: 0.45, phaserSync: 0, phaserDepth: 0.5, phaserCenter: 1100, phaserFb: 0.25, phaserStages: 4 } },
      { label: 'Off', v: { phaser: 0 } },
    ],
    flanger: [
      { label: 'Jet', v: { flanger: 0.55, flangerSync: 2, flangerDepth: 0.9, flangerDelay: 3.5, flangerFb: 0.7 } },
      { label: 'Léger', v: { flanger: 0.35, flangerRate: 0.2, flangerSync: 0, flangerDepth: 0.4, flangerDelay: 2.5, flangerFb: 0.2 } },
      { label: 'Métallique', v: { flanger: 0.5, flangerRate: 0.35, flangerSync: 0, flangerDepth: 0.6, flangerDelay: 1.2, flangerFb: 0.85 } },
      { label: 'Creux', v: { flanger: 0.5, flangerRate: 0.25, flangerSync: 0, flangerDepth: 0.7, flangerDelay: 3, flangerFb: -0.7 } },
      { label: 'Off', v: { flanger: 0 } },
    ],
    delay: [
      { label: 'Slapback', v: { delay: 0.3, delayTime: '1/16', delayFeedback: 0.1 } },
      { label: 'Écho 1/8', v: { delay: 0.35, delayTime: '1/8', delayFeedback: 0.35 } },
      { label: 'Dub 1/8 pointée', v: { delay: 0.45, delayTime: '3/16', delayFeedback: 0.6 } },
      { label: '1/4', v: { delay: 0.3, delayTime: '1/4', delayFeedback: 0.45 } },
      { label: 'Off', v: { delay: 0 } },
    ],
    sc: [
      { label: 'Léger', v: { scDepth: 0.35, scRelease: 0.15 } },
      { label: 'Pompe house', v: { scDepth: 0.7, scRelease: 0.22 } },
      { label: 'Extrême', v: { scDepth: 0.95, scRelease: 0.4 } },
    ],
    send: [
      { label: 'Sec', v: { sendPlate: 0, sendHall: 0, sendEcho: 0, sendSpace: 0 } },
      { label: 'Batterie', v: { sendPlate: 0.3, sendHall: 0, sendEcho: 0 } },
      { label: 'Nappe', v: { sendPlate: 0, sendHall: 0.4, sendEcho: 0 } },
      { label: 'Lead', v: { sendPlate: 0, sendHall: 0.25, sendEcho: 0.18 } },
      { label: 'Arpège', v: { sendPlate: 0, sendHall: 0.2, sendEcho: 0.25 } },
      { label: 'Ambient', v: { sendPlate: 0, sendHall: 0.1, sendEcho: 0.15, sendSpace: 0.55 } },
      { label: 'Dub techno', v: { sendPlate: 0, sendHall: 0.1, sendEcho: 0.45, sendSpace: 0.2 } },
    ],
    room: [
      { label: 'Pièce', v: { room: 0.2, roomSize: 0.8, roomLp: 9000 } },
      { label: 'Hall', v: { room: 0.35, roomSize: 2.8, roomLp: 7000 } },
      { label: 'Cathédrale', v: { room: 0.5, roomSize: 7, roomLp: 5000 } },
      { label: 'Plate', v: { room: 0.3, roomSize: 1.6, roomLp: 16000 } },
      { label: 'Off', v: { room: 0 } },
    ],
  };

  const params = () => SS.fxParams(track);

  /* ---------- Onglets verticaux : une section à la fois ; on rouvre sur le dernier onglet utilisé ---------- */
  const TAB_KEY = 'stepseq.fxTab';
  let tab = 'sends';
  try {
    tab = localStorage.getItem(TAB_KEY) || tab;
  } catch (e) {
    /* stockage indisponible : onglet par défaut */
  }
  function showTab(id, focus = false) {
    const btns = [...document.querySelectorAll('#fxTabs .fx-tab')];
    if (!btns.some((b) => b.dataset.tab === id)) id = 'sends';
    tab = id;
    btns.forEach((b) => {
      const on = b.dataset.tab === id;
      b.classList.toggle('active', on);
      b.setAttribute('aria-current', on ? 'page' : 'false');
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    document.querySelectorAll('#fxDialog .fx-pane').forEach((p) => (p.hidden = p.dataset.pane !== id));
    const pane = document.querySelector(`#fxDialog .fx-pane[data-pane="${id}"]`);
    if (pane) pane.scrollTop = 0;
    try {
      localStorage.setItem(TAB_KEY, id);
    } catch (e) {
      /* rien */
    }
  }
  function buildTabs() {
    const nav = $('#fxTabs');
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('.fx-tab');
      if (b) showTab(b.dataset.tab);
    });
    // flèches : onglet précédent / suivant
    nav.addEventListener('keydown', (e) => {
      const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
      if (!(e.key in keys) && e.key !== 'Home' && e.key !== 'End') return;
      const btns = [...nav.querySelectorAll('.fx-tab')];
      let i = btns.findIndex((b) => b.dataset.tab === tab);
      if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = btns.length - 1;
      else i = (i + keys[e.key] + btns.length) % btns.length;
      e.preventDefault();
      showTab(btns[i].dataset.tab, true);
    });
  }

  function build() {
    buildTabs();
    for (const [key, spec] of Object.entries(SPECS)) {
      const id = 'fx_' + key;
      const row = document.createElement('div');
      row.className = 'sd-row';
      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = spec.label;
      const out = document.createElement('output');
      out.htmlFor = id;
      const input = document.createElement('input');
      input.type = 'range';
      input.id = id;
      input.min = 0;
      input.max = 1000;
      input.addEventListener('input', () => {
        let v = +spec.scale.to(+input.value / 1000).toPrecision(3);
        if (key === 'delayPan' && Math.abs(v) < 0.04) v = 0; // le centre « accroche »
        set({ [key]: v });
      });
      input.addEventListener('change', () => preview());
      row.append(label, out, input);
      $(spec.box).append(row);
      inputs.set(key, { input, out, spec });
    }
    SS.DELAY_TIMES.forEach((d) => {
      const o = document.createElement('option');
      o.value = d.id;
      o.textContent = d.label;
      $('#fxDelayTime').append(o);
    });
    // vitesse du phaser et du flanger : libre (curseur, Hz) ou au tempo (période en mesures) ; étages du phaser
    const seg = (box, items, key) =>
      items.forEach(({ id, label }) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.v = id;
        b.textContent = label;
        b.addEventListener('click', () => {
          set({ [key]: id });
          preview();
        });
        $(box).append(b);
      });
    seg('#fxDistMode', SS.DIST_MODES, 'distMode');
    seg('#fxPhaserSync', SS.MOD_SYNCS, 'phaserSync');
    seg('#fxFlangerSync', SS.MOD_SYNCS, 'flangerSync');
    seg('#fxPhaserStages', SS.PHASER_STAGES.map((n) => ({ id: n, label: String(n) })), 'phaserStages');
    $('#fxScSource').addEventListener('change', (e) => {
      set({ scSource: e.target.value });
      refresh();
    });
    $('#fxDelayTime').addEventListener('change', (e) => {
      set({ delayTime: e.target.value });
      preview();
    });
    document.querySelectorAll('#fxDialog [data-presets]').forEach((box) => {
      PRESETS[box.dataset.presets].forEach((p) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = p.label;
        b.addEventListener('click', () => {
          set(p.v);
          // un préréglage de sidechain sans source : on prend la première piste proposée (le kick s'il existe)
          if (box.dataset.presets === 'sc' && !params().scSource && $('#fxScSource').options[1]) set({ scSource: $('#fxScSource').options[1].value });
          refresh();
          preview();
        });
        box.append(b);
      });
    });

    buildReturns();

    const dlg = $('#fxDialog');
    $('#fxPreview').addEventListener('click', () => preview());
    // Boucle : la piste tourne en boucle pendant les réglages (js/trackloop.js)
    const loopBtn = $('#fxLoop');
    const setLoopBtn = (on) => {
      loopBtn.classList.toggle('active', on);
      loopBtn.setAttribute('aria-pressed', String(on));
      loopBtn.querySelector('span').textContent = on ? 'Arrêter la boucle' : 'Boucle';
    };
    loopBtn.addEventListener('click', () => {
      if (SS.trackLoop.active(track)) return SS.trackLoop.stop();
      if (SS.audio.isPlaying()) return SS.ui && SS.ui.toast && SS.ui.toast('Lecture en cours : tu entends déjà la piste dans le morceau.', 3000);
      SS.trackLoop.start(track, app.project(), () => preview(true), setLoopBtn);
    });
    $('#fxReset').addEventListener('click', () => {
      delete track.fx;
      SS.audio.applyFx(track);
      refresh();
      app.changed();
    });
    $('#fxCancel').addEventListener('click', () => dlg.close('cancel'));
    $('#fxForm').addEventListener('submit', (e) => {
      e.preventDefault();
      dlg.close('ok');
    });
    dlg.addEventListener('close', () => {
      SS.trackLoop.stop();
      if (!track) return;
      if (dlg.returnValue !== 'ok') {
        if (snapshot) track.fx = snapshot;
        else delete track.fx;
        SS.audio.applyFx(track);
        app.changed();
      }
      app.renderTrack(track);
      track = null;
    });
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
  }

  /* Réglages communs des bus partagés (project.returns), par groupe */
  const ms = (v) => `${Math.round(v * 1000)} ms`;
  const hz = (v) => (v < 1000 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1).replace('.', ',')} kHz`);
  const RETURN_GROUPS = [
    { id: 'rev', label: 'Reverbs plate et hall' },
    { id: 'echo', label: 'Écho · délai à bande' },
    { id: 'space', label: 'Cosmos · reverb longue' },
  ];
  const RETURN_SPECS = [
    { group: 'rev', bus: 'plate', key: 'size', label: 'Plate : durée', scale: logf(0.3, 4), fmt: (v) => `${v.toFixed(1)} s` },
    { group: 'rev', bus: 'hall', key: 'size', label: 'Hall : durée', scale: logf(0.5, 8), fmt: (v) => `${v.toFixed(1)} s` },
    { group: 'rev', bus: 'hall', key: 'predelay', label: 'Hall : pré-délai', scale: lin(0, 0.12), fmt: ms },
    { group: 'echo', bus: 'echo', key: 'feedback', label: 'Répétitions (réinjection)', scale: lin(0, 1), fmt: (v) => `${Math.round(v * 100)} %${v > 0.9 ? ' · très longues' : ''}` },
    { group: 'echo', bus: 'echo', key: 'lp', label: 'Couleur (filtre dans la boucle)', scale: logf(800, 12000), fmt: hz },
    { group: 'echo', bus: 'echo', key: 'drive', label: 'Saturation de la bande', scale: lin(0, 1), fmt: pct },
    { group: 'echo', bus: 'echo', key: 'wow', label: 'Wow / flutter', scale: lin(0, 1), fmt: pct },
    { group: 'space', bus: 'space', key: 'decay', label: 'Durée de la queue', scale: logf(0.5, 60), fmt: (v) => `${v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)} s` },
    { group: 'space', bus: 'space', key: 'size', label: 'Taille', scale: lin(0.1, 1), fmt: (v) => `${Math.round(v * 100)} %` },
    { group: 'space', bus: 'space', key: 'predelay', label: 'Pré-délai', scale: lin(0, 0.4), fmt: ms },
    { group: 'space', bus: 'space', key: 'damp', label: 'Amortissement des aigus', scale: logf(500, 20000), fmt: hz },
    { group: 'space', bus: 'space', key: 'mod', label: 'Modulation de la queue', scale: lin(0, 1), fmt: (v) => `${Math.round(v * 100)} %` },
    { group: 'space', bus: 'space', key: 'shimmer', label: 'Shimmer (octave réinjectée)', scale: lin(0, 1), fmt: pct },
    { group: 'space', bus: 'space', key: 'level', label: 'Niveau du retour', scale: lin(0, 2), fmt: (v) => `${Math.round(v * 100)} %` },
  ];
  const SPACE_PRESETS = [
    { label: 'Salle', v: { decay: 3.5, size: 0.6, damp: 7000, mod: 0.25, shimmer: 0, predelay: 0.03 } },
    { label: 'Cathédrale', v: { decay: 12, size: 0.9, damp: 5000, mod: 0.35, shimmer: 0, predelay: 0.06 } },
    { label: 'Infini', v: { decay: 45, size: 1, damp: 4000, mod: 0.5, shimmer: 0, predelay: 0.08 } },
    { label: 'Shimmer', v: { decay: 16, size: 0.9, damp: 7000, mod: 0.4, shimmer: 0.55, predelay: 0.05 } },
  ];
  const returnInputs = [];
  function setReturn(bus, patch) {
    const p = app.project();
    const r = SS.returnParams(p);
    r[bus] = { ...r[bus], ...patch };
    p.returns = SS.cleanReturns(r);
    SS.audio.applyMaster(p);
    if (track) update();
    else updateReturns();
    app.changed();
  }
  function buildReturns() {
    // un onglet par groupe (« Bus du morceau ») : les curseurs vont dans son panneau
    const boxes = {};
    RETURN_GROUPS.forEach((g) => {
      const box = document.createElement('div');
      box.className = 'sd-sliders fx-ret-group';
      box.id = `fxRet_${g.id}`;
      $(`#fxPane_${g.id}`).append(box);
      boxes[g.id] = box;
    });
    // Cosmos : préréglages et gel
    const tools = document.createElement('div');
    tools.className = 'gv-presets fx-space-tools';
    SPACE_PRESETS.forEach((pr) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = pr.label;
      b.addEventListener('click', () => setReturn('space', pr.v));
      tools.append(b);
    });
    const freeze = document.createElement('button');
    freeze.type = 'button';
    freeze.id = 'fxFreeze';
    freeze.className = 'chip fx-freeze';
    freeze.textContent = 'Freeze';
    freeze.title = 'Gèle la queue du Cosmos : elle tient indéfiniment, les nouvelles notes n’y entrent plus';
    freeze.addEventListener('click', () => setReturn('space', { freeze: !SS.returnParams(app.project()).space.freeze }));
    tools.append(freeze);
    boxes.space.before(tools);
    RETURN_SPECS.forEach((spec) => {
      const id = `fxRet_${spec.bus}_${spec.key}`;
      const row = document.createElement('div');
      row.className = 'sd-row';
      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = spec.label;
      const out = document.createElement('output');
      const input = document.createElement('input');
      input.type = 'range';
      input.id = id;
      input.min = 0;
      input.max = 1000;
      input.addEventListener('input', () => setReturn(spec.bus, { [spec.key]: +spec.scale.to(+input.value / 1000).toPrecision(3) }));
      row.append(label, out, input);
      boxes[spec.group].append(row);
      returnInputs.push({ spec, input, out });
    });
    SS.DELAY_TIMES.forEach((d) => {
      const o = document.createElement('option');
      o.value = d.id;
      o.textContent = d.label;
      $('#fxEchoTime').append(o);
    });
    $('#fxEchoTime').addEventListener('change', (e) => setReturn('echo', { time: e.target.value }));
  }
  function updateReturns() {
    const p = app.project();
    const r = SS.returnParams(p);
    returnInputs.forEach(({ spec, input, out }) => {
      const v = r[spec.bus][spec.key];
      if (document.activeElement !== input) input.value = Math.round(Math.max(0, Math.min(1, spec.scale.from(v))) * 1000);
      out.textContent = spec.fmt(v);
    });
    $('#fxEchoTime').value = r.echo.time;
    const fz = $('#fxFreeze');
    fz.classList.toggle('active', !!r.space.freeze);
    fz.setAttribute('aria-pressed', String(!!r.space.freeze));
    fz.textContent = r.space.freeze ? 'Freeze · gelé' : 'Freeze';
    $('#fxEchoMs').textContent = `${Math.round(SS.delaySeconds({ delayTime: r.echo.time }, p.tempo) * 1000)} ms`;
  }

  function set(patch) {
    track.fx = { ...(track.fx || {}), ...patch };
    // ne garde que ce qui diffère des valeurs par défaut
    for (const [k, v] of Object.entries(track.fx)) if (v === SS.FX_DEFAULTS[k]) delete track.fx[k];
    if (!Object.keys(track.fx).length) delete track.fx;
    SS.audio.applyFx(track);
    update();
    app.changed();
  }

  function refresh() {
    update(true);
  }

  function update(moveSliders = false) {
    const f = params();
    const clear = $('#fxReset');
    if (clear && track) clear.disabled = !track.fx || !Object.keys(track.fx).length;
    for (const [key, { input, out, spec }] of inputs) {
      if (moveSliders || document.activeElement !== input) input.value = Math.round(Math.max(0, Math.min(1, spec.scale.from(f[key]))) * 1000);
      out.textContent = spec.fmt(f[key]);
    }
    $('#fxDelayTime').value = f.delayTime;
    $('#fxDelayMs').textContent = `${Math.round(SS.delaySeconds(f, app.project().tempo) * 1000)} ms`;
    const state = (id, on) => {
      const el = $(id);
      el.textContent = on ? 'actif' : 'off';
      el.classList.toggle('on', on);
    };
    state('#fxChorusState', f.chorus > 0);
    state('#fxDistState', f.dist > 0);
    document.querySelectorAll('#fxDistMode button').forEach((b) => b.classList.toggle('active', b.dataset.v === f.distMode));
    ['distDrive', 'distTone'].forEach((k) => inputs.get(k).input.closest('.sd-row').classList.toggle('dim', !f.dist));
    $('#fxDistMode').closest('.sd-row').classList.toggle('dim', !f.dist);
    state('#fxPhaserState', f.phaser > 0);
    state('#fxFlangerState', f.flanger > 0);
    const tempo = app.project().tempo;
    const bpb = (app.project().timeSig || [4, 4])[0] * (4 / (app.project().timeSig || [4, 4])[1]);
    for (const [fx, box] of [['phaser', 'Phaser'], ['flanger', 'Flanger']]) {
      const sync = f[fx + 'Sync'];
      document.querySelectorAll(`#fx${box}Sync button`).forEach((b) => b.classList.toggle('active', +b.dataset.v === sync));
      const hz = SS.modRate(f[fx + 'Rate'], sync, tempo, bpb);
      $(`#fx${box}SyncOut`).textContent = sync > 0 ? `${(1 / hz).toFixed(1).replace('.', ',')} s` : '';
      inputs.get(fx + 'Rate').input.closest('.sd-row').classList.toggle('dim', !f[fx] || sync > 0);
      [fx + 'Depth', fx === 'phaser' ? 'phaserCenter' : 'flangerDelay', fx + 'Fb'].forEach((k) => inputs.get(k).input.closest('.sd-row').classList.toggle('dim', !f[fx]));
      $(`#fx${box}Sync`).closest('.sd-row').classList.toggle('dim', !f[fx]);
      drawMod($(`#fx${box}Curve`), f[fx], f[fx + 'Depth'], hz, fx === 'flanger');
    }
    document.querySelectorAll('#fxPhaserStages button').forEach((b) => b.classList.toggle('active', +b.dataset.v === f.phaserStages));
    $('#fxPhaserStages').closest('.sd-row').classList.toggle('dim', !f.phaser);
    state('#fxDelayState', f.delay > 0);
    state('#fxRoomState', f.room > 0);
    // envois : nombre de bus utilisés
    const nSends = ['sendPlate', 'sendHall', 'sendEcho', 'sendSpace'].filter((k) => f[k] > 0).length;
    state('#fxSendState', nSends > 0);
    if (nSends) $('#fxSendState').textContent = String(nSends);
    // bus du morceau : ce que cette piste y envoie, et l'état du Cosmos
    const rp = SS.returnParams(app.project());
    const echoOn = f.sendEcho > 0;
    $('#fxEchoState').textContent = echoOn ? `${Math.round(f.sendEcho * 100)} %` : '';
    $('#fxEchoState').classList.toggle('on', echoOn);
    $('#fxSpaceState').textContent = rp.space.freeze ? 'gelé' : f.sendSpace > 0 ? `${Math.round(f.sendSpace * 100)} %` : '';
    $('#fxSpaceState').classList.toggle('on', rp.space.freeze || f.sendSpace > 0);
    $('#fxSpaceState').classList.toggle('frozen', !!rp.space.freeze);
    updateReturns();
    const sc = !!f.scSource && f.scDepth > 0;
    state('#fxScState', sc);
    $('#fxScSource').value = f.scSource;
    ['scDepth', 'scRelease'].forEach((k) => inputs.get(k).input.closest('.sd-row').classList.toggle('dim', !f.scSource));
    $('#fxScCurve').classList.toggle('dim', !f.scSource);
    drawDuck(f);
    ['chorusRate', 'chorusDepth'].forEach((k) => inputs.get(k).input.closest('.sd-row').classList.toggle('dim', !f.chorus));
    ['delayFeedback', 'delayPan'].forEach((k) => inputs.get(k).input.closest('.sd-row').classList.toggle('dim', !f.delay));
    $('#fxDelayTime').closest('.sd-row').classList.toggle('dim', !f.delay);
    ['roomSize', 'roomLp'].forEach((k) => inputs.get(k).input.closest('.sd-row').classList.toggle('dim', !f.room));
    $('#fxGatedBox').hidden = track.type !== 'drum'; // calculée dans l'échantillon : pistes Drum seulement
    $('#fxCode').textContent = strudelCode(f);
  }

  /** Balayage du phaser ou du flanger sur 8 secondes (sinus, ou triangle pour le flanger). */
  function drawMod(svg, mix, depth, hz, tri) {
    const W = 300, H = 50, span = 8;
    let d = '';
    for (let x = 0; x <= W; x += 2) {
      const ph = ((x / W) * span * hz) % 1;
      const v = tri ? 1 - 4 * Math.abs(ph - 0.5) : Math.sin(2 * Math.PI * ph);
      d += (x ? 'L' : 'M') + x + ' ' + (H / 2 - v * depth * (H / 2 - 4)).toFixed(1);
    }
    svg.querySelector('.line').setAttribute('d', d);
    svg.classList.toggle('dim', !mix);
  }

  /** Schéma du volume sur une mesure à 4 temps (déclenchement sur chaque temps). */
  function drawDuck(f) {
    const W = 300;
    const H = 60;
    const beat = (60 / app.project().tempo) * 1; // secondes par temps
    const pts = [];
    for (let x = 0; x <= W; x += 2) {
      const t = (x / W) * 4 * beat;
      const since = t % beat;
      let g = 1;
      if (f.scSource && f.scDepth > 0) {
        const floor = 1 - f.scDepth;
        g = since < 0.03 ? floor : 1 - (1 - floor) * Math.exp(-(since - 0.03) / Math.max(0.01, f.scRelease / 3));
      }
      pts.push([x, H - 4 - g * (H - 10)]);
    }
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1].toFixed(1)).join(' ');
    const svg = $('#fxScCurve');
    svg.querySelector('.line').setAttribute('d', d);
    svg.querySelector('.fill-area').setAttribute('d', d + ` L${W} ${H} L0 ${H} Z`);
  }

  function strudelCode(f) {
    const r = (v, n = 2) => +v.toFixed(n);
    const parts = [];
    if (f.room > 0) parts.push(`room(${r(f.room)})`, `roomsize(${r(f.roomSize, 1)})`, `roomlp(${Math.round(f.roomLp)})`);
    if (f.delay > 0)
      parts.push(`delay(${r(f.delay)})`, `delaytime(${r(SS.delaySeconds(f, app.project().tempo), 3)})`, `delayfeedback(${r(f.delayFeedback)})`);
    let code = parts.length ? '.' + parts.join('.') : '';
    if (f.dist > 0) code += `  // + distorsion ${(SS.DIST_MODES.find((m) => m.id === f.distMode) || {}).label || ''} ${Math.round(f.distDrive * 100)} % (effet StepSeq)`;
    if (f.chorus > 0) code += `  // + chorus ${Math.round(f.chorus * 100)} % (effet StepSeq)`;
    if (f.phaser > 0) code += `  // + phaser ${Math.round(f.phaser * 100)} % (effet StepSeq)`;
    if (f.flanger > 0) code += `  // + flanger ${Math.round(f.flanger * 100)} % (effet StepSeq)`;
    const sends = [['sendPlate', 'plate'], ['sendHall', 'hall'], ['sendEcho', 'écho'], ['sendSpace', 'cosmos']].filter(([k]) => f[k] > 0);
    if (sends.length) code += `  // + bus ${sends.map(([k, n]) => `${n} ${Math.round(f[k] * 100)} %`).join(', ')}`;
    if (f.scSource && f.scDepth > 0) {
      const src = app.project().tracks.find((t) => t.id === f.scSource);
      code += `  // + sidechain sur « ${src ? src.name : '?'} » ${Math.round(f.scDepth * 100)} %`;
    }
    code = code.trim();
    if (!code) code = 'aucun effet';
    return code;
  }

  function preview(fromLoop) {
    if (!track || SS.audio.isPlaying()) return 0; // en lecture, on entend déjà le résultat dans la boucle
    if (!fromLoop && SS.trackLoop.mode() === 'note') return 0; // la boucle rejoue déjà la note d'essai
    if (track.type === 'drum') {
      SS.audio.preview(track);
      return 0.6;
    }
    const root = track.lastRoot ?? (track.octave + 1) * 12;
    SS.audio.preview(track, SS.arpOn(track) || SS.follows(track) ? SS.chordNotes(root, track.chord) : root, 0.35);
    return 0.8; // un peu plus long : la reverb et l'écho ont le temps de s'entendre
  }

  function open(t) {
    SS.audio.ensureCtx();
    track = t;
    snapshot = t.fx ? { ...t.fx } : null;
    $('#fxTrack').textContent = t.name;
    // sources possibles : toutes les autres pistes (le kick en premier, s'il existe)
    const others = app.project().tracks.filter((x) => x !== t);
    others.sort((a, b) => (b.sound === 'bd') - (a.sound === 'bd'));
    const opt = (v, label) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = label;
      return o;
    };
    $('#fxScSource').replaceChildren(opt('', 'Aucune (sidechain coupé)'), ...others.map((x) => opt(x.id, x.name)));
    refresh();
    $('#fxDialog').returnValue = '';
    $('#fxDialog').showModal();
    // après l'ouverture : l'onglet actif est visible (rangée défilante sur téléphone) et reçoit le focus
    showTab(tab, true);
  }

  function init(appApi) {
    app = appApi;
    build();
  }

  return { init, open };
})();
