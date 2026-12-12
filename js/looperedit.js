/*
 * Éditeur d'une couche du Looper : à l'arrêt, un double toucher sur une couche ouvre ses notes en plein écran.
 * Batterie : une ligne par élément (toucher = coup ou silence, tenir = force fort → moyen → léger ; « Les 16 » montre
 * aussi les éléments pas encore joués). Basse / Clavier : rouleau de notes sur la gamme de la scène (toucher une case =
 * note de la durée choisie, toucher une note = la retirer, glisser sa poignée = durée, tenir puis glisser = la déplacer ;
 * « Toutes » ajoute les notes hors gamme). Une page par mesure, ▶ écoute en boucle (couche seule ou avec tout),
 * ↶ ↷ pour les retouches, ✓ OK revient au Looper. Les notes restent celles des pistes de la couche (Grille).
 *
 * Expose SS.looperEdit : open(opts), close(), isOpen(), undo(), redo(), layer().
 *   opts : { host (élément où poser le panneau), layer ({ name, src }), tracks() (pistes de la couche),
 *   addPiece(piece) (piste d'un élément de batterie pas encore joué), others() (pistes des autres couches),
 *   scale() ({ notes: notes des pads, pcs: gamme, tonic }), label(midi) (nom de note), steps() (pas de la boucle),
 *   spb() (pas par mesure), spbeat() (pas par temps), play(), stop(), playing(), pos() (pas joué ou null),
 *   changed() (après une retouche), onClose() }
 * Utilisé par js/looperpanel.js.
 */
window.SS = window.SS || {};

SS.looperEdit = (() => {
  const FORCES = [
    ['x', 'Fort', 1],
    ['o', 'Moyen', 0.7],
    ['d', 'Léger', 0.4],
  ];
  const LENS = [
    [1, '1/16'],
    [2, '1/8'],
    [4, '1/4'],
    [8, '1/2'],
  ];
  const levelOf = (v) => (v > 0.8 ? 'x' : v > 0.55 ? 'o' : v > 0 ? 'd' : '');
  const velOf = (k) => (FORCES.find((f) => f[0] === k) || FORCES[0])[2];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PREFS = 'stepseq.looperedit';
  const ui = { force: 'x', len: 2, all: false, solo: true };
  try {
    Object.assign(ui, JSON.parse(localStorage.getItem(PREFS) || '{}'));
  } catch (e) {
    /* stockage indisponible */
  }
  const savePrefs = () => {
    try {
      localStorage.setItem(PREFS, JSON.stringify(ui));
    } catch (e) {
      /* ignore */
    }
  };

  let o = null; // options de l'éditeur ouvert
  let el = null;
  let page = 0;
  let hist = [];
  let fut = [];
  let mutes = null; // pistes coupées pour l'écoute « Seule » : piste -> mute d'avant
  let raf = 0;
  const $ = (q) => el.querySelector(q);
  const drums = () => o.layer.src === 'drums';
  const pages = () => Math.max(1, Math.ceil(o.steps() / o.spb()));

  /* ---------- Annuler / Rétablir : instantanés des pistes de la couche ---------- */
  const snap = () => o.tracks().map((t) => ({ id: t.id, steps: t.steps ? [...t.steps] : null, events: t.events ? JSON.parse(JSON.stringify(t.events)) : null }));
  function restore(s) {
    const ts = o.tracks();
    s.forEach((x) => {
      const t = ts.find((y) => y.id === x.id);
      if (!t) return;
      if (x.steps) t.steps = [...x.steps];
      if (x.events) t.events = JSON.parse(JSON.stringify(x.events));
    });
    // élément ajouté après l'instantané : vidé
    ts.filter((t) => !s.some((x) => x.id === t.id)).forEach((t) => (t.type === 'drum' ? (t.steps = t.steps.map(() => 0)) : (t.events = [])));
  }
  function before() {
    hist.push(snap());
    if (hist.length > 100) hist.shift();
    fut = [];
  }
  function undo() {
    if (!hist.length) return;
    fut.push(snap());
    restore(hist.pop());
    after();
  }
  function redo() {
    if (!fut.length) return;
    hist.push(snap());
    restore(fut.pop());
    after();
  }
  function after() {
    render();
    o.changed();
  }

  /* ---------- Écoute ---------- */
  function hear(track, midi, vel) {
    try {
      const h = SS.audio.liveNoteOn(track, midi, vel);
      setTimeout(() => SS.audio.liveNoteOff(track, h), 160);
    } catch (e) {
      /* son pas encore chargé */
    }
  }
  function soloOn() {
    if (!ui.solo || mutes) return;
    mutes = new Map();
    o.others().forEach((t) => {
      mutes.set(t, t.mute);
      t.mute = true;
    });
  }
  function soloOff() {
    if (!mutes) return;
    mutes.forEach((m, t) => (t.mute = m));
    mutes = null;
  }
  function togglePlay() {
    if (o.playing()) {
      o.stop();
      soloOff();
    } else {
      soloOn();
      o.play();
      tick();
    }
    renderHead();
  }
  function tick() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (!el) return;
      const ph = $('.le-ph');
      const pos = o.playing() ? o.pos() : null;
      if (pos == null) {
        if (ph) ph.hidden = true;
        renderHead();
        return;
      }
      const n = o.steps();
      const p = ((pos % n) + n) % n;
      const spb = o.spb();
      if (ph) {
        ph.hidden = Math.floor(p / spb) !== page;
        ph.style.left = `calc(78px + (100% - 78px) * ${((p - page * spb) / spb).toFixed(4)})`;
      }
      tick();
    });
  }

  /* ---------- Rangées ---------- */
  function drumRows() {
    const ts = o.tracks().filter((t) => t.type === 'drum');
    const pads = SS.looper.DRUM_PADS;
    const used = new Set(ts.map((t) => t.sound));
    return pads.filter((pc) => ui.all || used.has(pc)).map((pc) => ({ key: pc, label: SS.Band.drumLabel(pc), track: ts.find((t) => t.sound === pc) || null }));
  }
  function noteTrack() {
    return o.tracks().find((t) => t.type !== 'drum') || null;
  }
  function noteRows() {
    const sc = o.scale();
    const t = noteTrack();
    const used = new Set();
    (t ? t.events : []).forEach((e) => e.notes.forEach((m) => used.add(m)));
    const all = [...sc.notes, ...used];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const out = [];
    for (let m = hi; m >= lo; m--) {
      const pc = ((m % 12) + 12) % 12;
      if (ui.all || sc.pcs.includes(pc) || used.has(m)) out.push({ key: m, label: o.label(m), root: pc === sc.tonic, out: !sc.pcs.includes(pc) });
    }
    return out;
  }

  /* ---------- Affichage ---------- */
  function build() {
    el = document.createElement('div');
    el.className = 'le-ed';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Modifier la couche');
    el.innerHTML = `<div class="le-head">
        <span class="lp-dot ${o.layer.src}"></span><b class="le-name"></b><span class="spacer"></span>
        <button type="button" class="btn le-sq" data-a="play" aria-label="Écouter">▶</button>
        <button type="button" class="btn le-sq" data-a="undo" aria-label="Annuler">↶</button>
        <button type="button" class="btn le-sq" data-a="redo" aria-label="Rétablir">↷</button>
        <button type="button" class="btn le-ok" data-a="ok">✓ OK</button>
      </div>
      <div class="le-bars"><span class="le-lbl">Mesure</span><span class="le-pages"></span><span class="spacer"></span>
        <select class="le-solo" aria-label="Écoute"><option value="1">Seule</option><option value="0">Avec tout</option></select></div>
      <div class="le-ruler"></div>
      <div class="le-grid"></div>
      <div class="le-foot"></div>`;
    o.host.append(el);
    el.addEventListener('click', onClick);
    el.querySelector('.le-solo').addEventListener('change', (e) => {
      ui.solo = e.target instanceof HTMLSelectElement && e.target.value === '1';
      savePrefs();
      if (o.playing()) {
        soloOff();
        soloOn();
      }
    });
    const grid = $('.le-grid');
    grid.addEventListener('pointerdown', onDown);
    grid.addEventListener('pointermove', onMove);
    grid.addEventListener('pointerup', onUp);
    grid.addEventListener('pointercancel', onCancel);
  }
  function renderHead() {
    if (!el) return;
    $('.le-name').textContent = o.layer.name;
    const play = $('[data-a="play"]');
    play.textContent = o.playing() ? '■' : '▶';
    play.setAttribute('aria-label', o.playing() ? 'Arrêter' : 'Écouter');
    $('[data-a="undo"]').disabled = !hist.length;
    $('[data-a="redo"]').disabled = !fut.length;
  }
  function render() {
    if (!el) return;
    page = Math.min(page, pages() - 1);
    renderHead();
    const n = pages();
    $('.le-pages').innerHTML = n > 1 ? Array.from({ length: n }, (_, i) => `<button type="button" class="btn${i === page ? ' on' : ''}" data-page="${i}">${i + 1}</button>`).join('') : '<span class="le-lbl">1</span>';
    $('.le-solo').value = ui.solo ? '1' : '0';
    const spb = o.spb();
    const spbeat = o.spbeat();
    $('.le-ruler').style.gridTemplateColumns = `repeat(${spb}, 1fr)`;
    $('.le-ruler').innerHTML = Array.from({ length: spb }, (_, i) => `<span>${i % spbeat ? '' : i / spbeat + 1}</span>`).join('');
    const cols = `grid-template-columns: repeat(${spb}, 1fr)`;
    const p0 = page * spb;
    const cell = (i, extra) => `<div class="le-cell${Math.floor(i / spbeat) % 2 ? ' b' : ''}${extra || ''}" data-s="${p0 + i}"></div>`;
    let rows;
    if (drums()) {
      rows = drumRows()
        .map((r) => {
          const v = r.track ? r.track.steps : [];
          return `<div class="le-row${r.track ? '' : ' unused'}"><span class="le-lab">${esc(r.label)}</span><div class="le-cells" data-k="${r.key}" style="${cols}">${Array.from({ length: spb }, (_, i) => cell(i, levelOf(v[p0 + i] || 0) ? ' ' + levelOf(v[p0 + i]) : '')).join('')}</div></div>`;
        })
        .join('');
    } else {
      const t = noteTrack();
      rows = noteRows()
        .map((r) => `<div class="le-row${r.out ? ' out' : ''}"><span class="le-lab${r.root ? ' root' : ''}">${esc(r.label)}</span><div class="le-cells" data-k="${r.key}" style="${cols}">${Array.from({ length: spb }, (_, i) => cell(i)).join('')}${t ? notesHtml(t, r.key, p0, spb) : ''}</div></div>`)
        .join('');
    }
    const grid = $('.le-grid');
    const top = grid.scrollTop;
    const first = !grid.dataset.ready;
    grid.innerHTML = `<div class="le-rows">${rows || '<div class="le-none">—</div>'}<i class="le-ph" hidden></i></div>`;
    grid.classList.toggle('drums', drums());
    if (first) {
      grid.dataset.ready = '1';
      // les graves en bas : on commence en bas du rouleau
      if (!drums()) grid.scrollTop = grid.scrollHeight;
    } else grid.scrollTop = top;
    renderFoot();
    if (o.playing()) tick();
  }
  function notesHtml(t, midi, p0, spb) {
    let out = '';
    t.events.forEach((e, ei) => {
      if (!e.notes.includes(midi)) return;
      const s = e.step + (e.shift || 0);
      const end = e.step + e.len;
      const a = Math.max(s, p0);
      const b = Math.min(end, p0 + spb);
      if (b <= a) return;
      const cls = `le-note ${o.layer.src}${e.shift ? ' off' : ''}${drag && drag.ev === e && drag.midi === midi && drag.mode === 'move' ? ' moving' : ''}`;
      out += `<div class="${cls}" data-ev="${ei}" data-m="${midi}" style="left:calc(${((a - p0) / spb) * 100}% + 1px);width:calc(${((b - a) / spb) * 100}% - 3px);opacity:${(0.55 + 0.45 * e.vel).toFixed(2)}">${end <= p0 + spb ? '<i class="le-handle"></i>' : ''}</div>`;
    });
    return out;
  }
  function renderFoot() {
    const chip = (attr, v, label, on) => `<button type="button" class="btn${on ? ' on' : ''}" ${attr}="${v}">${label}</button>`;
    const force = FORCES.map(([k, l]) => chip('data-force', k, l, ui.force === k)).join('');
    $('.le-foot').innerHTML = drums()
      ? `<div class="le-r"><span class="le-lbl">Force</span>${force}</div><div class="le-r"><span class="le-lbl">Afficher</span>${chip('data-all', '0', 'Joués', !ui.all)}${chip('data-all', '1', 'Les 16', ui.all)}</div>`
      : `<div class="le-r"><span class="le-lbl">Durée</span>${LENS.map(([n, l]) => chip('data-len', n, l, ui.len === n)).join('')}</div><div class="le-r"><span class="le-lbl">Notes</span>${chip('data-all', '0', 'Gamme', !ui.all)}${chip('data-all', '1', 'Toutes', ui.all)}</div><div class="le-r"><span class="le-lbl">Force</span>${force}</div>`;
  }
  function onClick(e) {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'play') return togglePlay();
    if (a === 'undo') return undo();
    if (a === 'redo') return redo();
    if (a === 'ok') return close();
    if (b.dataset.page != null) {
      page = +b.dataset.page;
      return render();
    }
    if (b.dataset.force) ui.force = b.dataset.force;
    if (b.dataset.len) ui.len = +b.dataset.len;
    if (b.dataset.all) ui.all = b.dataset.all === '1';
    savePrefs();
    render();
  }

  /* ---------- Gestes sur la grille ---------- */
  let drag = null; // { kind: 'cell'|'note', mode: 'tap'|'hold'|'resize'|'move', … }
  const HOLD = 380;
  function stepAt(cells, x) {
    // l'élément du geste peut avoir été redessiné : toutes les rangées ont les mêmes colonnes
    if (!cells.isConnected) cells = el.querySelector('.le-cells') || cells;
    const r = cells.getBoundingClientRect();
    const spb = o.spb();
    const i = Math.max(0, Math.min(spb - 1, Math.floor(((x - r.left) / r.width) * spb)));
    return page * spb + i;
  }
  function onDown(e) {
    const t = e.target instanceof Element ? e.target : null;
    if (!t || drag) return;
    const note = t.closest('.le-note');
    const cell = t.closest('.le-cell');
    const cells = t.closest('.le-cells');
    if (!cells) return;
    if (note) {
      const tr = noteTrack();
      const ev = tr && tr.events[+note.dataset.ev];
      if (!ev) return;
      drag = { kind: 'note', mode: t.classList.contains('le-handle') ? 'resize' : 'tap', ev, midi: +note.dataset.m, x0: e.clientX, y0: e.clientY, cells, s0: stepAt(cells, e.clientX), saved: false };
      if (drag.mode === 'resize') begin();
      else drag.timer = setTimeout(() => drag && drag.mode === 'tap' && ((drag.mode = 'move'), begin(), render()), HOLD);
      el.querySelector('.le-grid').setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (!cell) return;
    drag = { kind: 'cell', mode: 'tap', s: +cell.dataset.s, k: cells.dataset.k, x0: e.clientX, y0: e.clientY };
    if (drums()) drag.timer = setTimeout(() => drag && drag.mode === 'tap' && holdDrum(), HOLD);
  }
  /** Une seule étape d'annulation par geste (glisser une note, la déplacer). */
  function begin() {
    if (drag.saved) return;
    drag.saved = true;
    before();
  }
  function moved(e) {
    return Math.abs(e.clientX - drag.x0) > 8 || Math.abs(e.clientY - drag.y0) > 8;
  }
  function onMove(e) {
    if (!drag) return;
    if (drag.mode === 'tap') {
      if (moved(e)) {
        clearTimeout(drag.timer);
        drag.mode = 'none'; // le doigt fait défiler : pas de note
      }
      return;
    }
    if (drag.kind !== 'note') return;
    const t = noteTrack();
    if (!t) return;
    const n = o.steps();
    if (drag.mode === 'resize') {
      const s = stepAt(drag.cells, e.clientX);
      const len = Math.max(1, Math.min(n - drag.ev.step, s - drag.ev.step + 1));
      if (len !== drag.ev.len || drag.ev.notes.length > 1) drag.ev = rewrite(t, drag.ev, drag.midi, { len });
      render();
    } else if (drag.mode === 'move') {
      const s = stepAt(drag.cells, e.clientX);
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const row = hit && hit.closest ? hit.closest('.le-cells') : null;
      const midi = row ? +row.dataset.k : drag.midi;
      const step = Math.max(0, Math.min(n - drag.ev.len, drag.ev.step + (s - drag.s0)));
      if (step !== drag.ev.step || midi !== drag.midi) {
        drag.s0 = s;
        const pitch = midi !== drag.midi;
        drag.ev = rewrite(t, drag.ev, drag.midi, { step, midi });
        drag.midi = midi;
        if (pitch) hear(t, midi, drag.ev.vel);
        render();
      }
    }
  }
  function onUp(e) {
    if (!drag) return;
    const d = drag;
    clearTimeout(d.timer);
    drag = null;
    if (d.mode === 'tap') {
      if (d.kind === 'note') removeNote(d.ev, d.midi);
      else if (drums()) toggleDrum(d.k, d.s);
      else addNote(+d.k, d.s);
    } else if (d.mode === 'resize' || d.mode === 'move') {
      render();
      o.changed();
    }
    e.preventDefault();
  }
  function onCancel() {
    if (!drag) return;
    clearTimeout(drag.timer);
    const d = drag;
    drag = null;
    if (d.saved) after();
  }

  /* ---------- Batterie ---------- */
  function drumTrack(piece, create) {
    const t = o.tracks().find((x) => x.type === 'drum' && x.sound === piece);
    return t || (create ? o.addPiece(piece) : null);
  }
  function toggleDrum(piece, s) {
    const existing = drumTrack(piece, false);
    before();
    const t = existing || drumTrack(piece, true);
    if (!t) return;
    if (t.steps[s] > 0) t.steps[s] = 0;
    else {
      t.steps[s] = velOf(ui.force);
      hear(t, null, t.steps[s]);
    }
    after();
  }
  /** Tenir une case jouée : force suivante (fort → moyen → léger). */
  function holdDrum() {
    const d = drag;
    d.mode = 'done';
    const t = drumTrack(d.k, false);
    if (!t || !(t.steps[d.s] > 0)) return;
    const k = levelOf(t.steps[d.s]);
    const next = FORCES[(FORCES.findIndex((f) => f[0] === k) + 1) % FORCES.length];
    before();
    t.steps[d.s] = next[2];
    hear(t, null, next[2]);
    if (navigator.vibrate) navigator.vibrate(10);
    after();
  }

  /* ---------- Notes ---------- */
  /** Retire une hauteur d'un événement (accord : les autres notes restent). */
  function takeOut(t, ev, midi) {
    ev.notes = ev.notes.filter((m) => m !== midi);
    if (!ev.notes.length) t.events = t.events.filter((x) => x !== ev);
  }
  /** Réécrit une note avec d'autres réglages ; rend son nouvel événement. */
  function rewrite(t, ev, midi, ch) {
    const note = { step: ev.step, len: ev.len, shift: ev.shift || 0, vel: ev.vel, midi, ...ch };
    takeOut(t, ev, midi);
    SS.live.writeNote(t, note);
    return t.events.find((x) => x.step === note.step && x.notes.includes(note.midi));
  }
  function removeNote(ev, midi) {
    const t = noteTrack();
    if (!t) return;
    before();
    takeOut(t, ev, midi);
    after();
  }
  function addNote(midi, s) {
    const t = noteTrack();
    if (!t) return;
    before();
    const vel = velOf(ui.force) * 0.85;
    SS.live.writeNote(t, { step: s, len: Math.min(ui.len, o.steps() - s), midi, vel });
    hear(t, midi, vel);
    after();
  }

  /* ---------- Ouvrir / fermer ---------- */
  function open(opts) {
    if (el) close();
    o = opts;
    page = 0;
    hist = [];
    fut = [];
    build();
    render();
  }
  function close() {
    if (!el) return;
    cancelAnimationFrame(raf);
    if (o.playing()) o.stop();
    soloOff();
    el.remove();
    el = null;
    drag = null;
    const cb = o.onClose;
    o = null;
    if (cb) cb();
  }
  return {
    open,
    close,
    isOpen: () => !!el,
    undo: () => el && undo(),
    redo: () => el && redo(),
    layer: () => (o ? o.layer : null),
    /** Pour les tests : poser ou retirer un coup / une note comme au doigt. */
    _tap: (k, s) => (drums() ? toggleDrum(k, s) : addNote(+k, s)),
  };
})();
