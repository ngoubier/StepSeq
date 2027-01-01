/*
 * Écran Rhythm Wheel du téléphone (telephone.html) : des roues l'une dans l'autre, des aiguilles qui tournent comme sur
 * une montre et jouent chacune une percussion. Les calculs sont dans js/rhythmwheel.js, les styles dans css/wheel.css.
 *
 * SS.phoneWheel.open({ project, title, onClose }) : project = chanson à reprendre (null : le brouillon laissé la
 * dernière fois, sinon le premier modèle) ; title = titre d'une nouvelle chanson ; onClose(id) à la fermeture (id de la
 * chanson gardée, ou null). SS.phoneWheel.isWheel(project) : la chanson peut-elle être rouverte ici ?
 * Envoyer ▸ › Garder le rythme seul range la chanson dans « Mes chansons » (js/store.js) ; ensuite, ses changements sont enregistrés en sortant.
 * La lecture passe par le moteur complet (SS.audio), en direct. Utilisé par js/phone.js (tuile « Rhythm Wheel » de
 * l'accueil, Modifier).
 */
window.SS = window.SS || {};

SS.phoneWheel = (() => {
  const W = SS.wheel;
  const DRAFT = 'stepseq.wheel';
  const FLASH = 0.35; // durée de l'éclat d'un coup (s)
  let el = null;
  let proj = null;
  let st = null; // { same, turn, wheels } : le même objet que la scene.wheel du projet
  let sel = 0;
  let fam = W.MODEL_FAMILIES[0][0]; // onglet ouvert de la feuille Modèles
  let undo = [];
  let done = null;
  let sender = null; // les envois du rythme (js/phonesend.js)
  let kept = false; // la chanson est dans Mes chansons
  let dirty = false;
  let raf = 0;
  let pal = {};

  const $ = (s) => el.querySelector(s);
  const col = (name) => pal[name] || '#fff';
  const isOpen = () => !!el;
  const playing = () => SS.audio.isPlaying();

  /* ---------- Projet ---------- */
  function sync() {
    const { added, removed } = W.build(proj, st, { color: col });
    removed.forEach((id) => SS.audio.removeTrack(id));
    added.forEach((t) => SS.audio.prepareTrack(t));
    proj.tracks.forEach((t) => SS.audio.setTrackGain(t, t.volume));
  }
  /** Avant un changement : l'état d'avant va dans Annuler. */
  function snap() {
    undo.push(JSON.stringify({ st, sel, tempo: proj.tempo }));
    if (undo.length > 60) undo.shift();
  }
  function changed() {
    dirty = true;
    sync();
    render();
  }
  function saveDraft() {
    try {
      if (kept || !dirty) return;
      localStorage.setItem(DRAFT, JSON.stringify({ st, tempo: proj.tempo }));
    } catch (e) {
      /* stockage plein ou refusé : pas de brouillon */
    }
  }
  function readDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
      const state = d && W.normalize(d.st);
      if (!state) return null;
      state.wheels.forEach((w) => w.hands.forEach((h) => delete h.track));
      return { state, tempo: Math.min(200, Math.max(40, Math.round(d.tempo) || 96)) };
    } catch (e) {
      return null;
    }
  }
  /** Copie rangée dans Mes chansons : la scène dure jusqu'à ce que les roues se retrouvent (8 mesures au plus). */
  function toSave() {
    const p = JSON.parse(SS.serialize(proj));
    const q = SS.normalizeProject(p);
    const state = W.normalize(st);
    W.build(q, state, { len: W.bars(state), color: col });
    SS.commitScene(q);
    q.song = [{ scene: q.current, repeat: Math.max(1, Math.round(8 / q.bars)) }];
    return q;
  }
  async function save() {
    const q = toSave();
    try {
      await SS.store.put(q, SS.serialize(q));
      SS.phoneUnsaved.drop(q.id);
      return true;
    } catch (e) {
      console.warn('Rhythm Wheel', e);
      SS.phoneUnsaved.keep({ id: q.id, title: q.title, looper: JSON.parse(SS.serialize(q)) }); // l'accueil propose de la reprendre
      SS.phoneWheel.toast(`Pas enregistrée : ${SS.phoneUnsaved.why(e).toLowerCase()}`);
      return false;
    }
  }
  async function keep() {
    dirty = false;
    if (!(await save())) return void (dirty = true);
    kept = true;
    try {
      localStorage.removeItem(DRAFT);
    } catch (e) {
      /* pas de brouillon à retirer */
    }
    SS.phoneWheel.toast(`« ${proj.title} » est dans Mes chansons.`);
  }

  /* ---------- Lecture ---------- */
  function toggle() {
    if (playing() || SS.audio.isLoading()) SS.audio.stop();
    else SS.audio.start(() => proj, () => {}, { from: 0 });
    if (SS.phoneWake) SS.phoneWake.hold(playing());
    renderPlay();
  }
  /** Fait entendre une aiguille à l'arrêt (percussion choisie, coup posé). */
  async function hear(h, hit = 1) {
    if (playing()) return;
    const t = proj.tracks.find((x) => x.id === h.track);
    if (!t) return;
    const c = SS.audio.ensureCtx();
    if (c.state === 'suspended') await c.resume();
    await SS.audio.prepareTrack(t);
    if (el && !t.mute) SS.audio.playDrum(t, c.currentTime + 0.01, W.insOf(h.ins).v[hit - 1]);
  }

  /* ---------- Cadran ---------- */
  function geo() {
    const s = $('canvas').clientWidth;
    const R = s / 2 - 17;
    const gap = Math.min(s * 0.125, (R - 54) / Math.max(1, st.wheels.length - 1));
    return { s, c: s / 2, gap, r: (i) => R - i * gap };
  }
  const unit = (w) => (st.same ? (16 * W.turnOf(st)) / w.n : 1); // durée d'un temps de la roue, en doubles-croches
  function draw() {
    if (!el) return;
    raf = requestAnimationFrame(draw);
    const cv = $('canvas');
    const { s, c, r, gap } = geo();
    if (!s) return;
    const d = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(s * d)) cv.width = cv.height = Math.round(s * d);
    const cx = cv.getContext('2d');
    cx.setTransform(d, 0, 0, d, 0, 0);
    cx.clearRect(0, 0, s, s);
    const tick = playing() ? Math.max(0, SS.audio.tickAt(SS.audio.heardTime()) || 0) : 0;
    const sec = 15 / proj.tempo;
    const disc = (x, y, R) => {
      cx.beginPath();
      cx.arc(x, y, R, 0, 7);
    };
    cx.fillStyle = col('surface-1');
    disc(c, c, s / 2 - 1);
    cx.fill();
    st.wheels.forEach((w, i) => {
      const R = r(i);
      const base = col(W.colorOf(st, i));
      // éclat : le dernier temps touché par chaque aiguille, s'il porte un coup et sonne depuis moins de FLASH s
      const lit = {};
      if (playing() && !w.mute)
        w.hands.forEach((h, hi) => {
          const k = Math.floor(tick / unit(w));
          const age = (tick - k * unit(w)) * sec;
          const b = (k + h.off) % w.n;
          if (w.on[b] && age < FLASH) lit[b] = { k: 1 - age / FLASH, c: col(W.colorOf(st, i, hi)) };
        });
      cx.globalAlpha = 1;
      const z = Math.min(1, gap / 25, (2 * Math.PI * R) / w.n / 21); // roues serrées ou temps nombreux : points plus petits
      cx.lineWidth = Math.min(gap - Math.min(6, gap * 0.2), 32);
      cx.strokeStyle = col(i === sel ? 'panel-3' : 'panel');
      disc(c, c, R);
      cx.stroke();
      for (let b = 0; b < w.n; b++) {
        const a = (b / w.n) * 2 * Math.PI;
        const x = c + R * Math.sin(a);
        const y = c - R * Math.cos(a);
        const f = lit[b];
        const k = f ? f.k : 0;
        cx.globalAlpha = w.mute ? 0.3 : 1;
        if (!w.on[b]) {
          cx.fillStyle = col(b ? 'faint' : 'muted');
          disc(x, y, (b ? 3.5 : 4.5) * Math.max(z, 0.55));
          cx.fill();
          continue;
        }
        if (k) {
          cx.globalAlpha = k * 0.35;
          cx.fillStyle = f.c;
          disc(x, y, (11 + 10 * (1 - k)) * z);
          cx.fill();
          cx.globalAlpha = 1;
        }
        cx.fillStyle = k > 0.4 ? col('text') : base;
        disc(x, y, ((w.on[b] === 2 ? 11.5 : 8.5) + 2 * k) * z);
        cx.fill();
        if (w.on[b] === 2) {
          cx.fillStyle = col('bg');
          disc(x, y, 4 * z);
          cx.fill();
        }
      }
    });
    // aiguilles, de la plus longue à la plus courte
    st.wheels.forEach((w, i) => w.hands.forEach((h, hi) => {
      const R = r(i);
      const q = Math.min(15, Math.max(8, gap * 0.45)); // anneau au bout de l'aiguille
      cx.save();
      cx.translate(c, c);
      cx.rotate(((tick / unit(w) + h.off) / w.n) * 2 * Math.PI);
      cx.globalAlpha = w.mute ? 0.25 : i === sel ? 1 : 0.8;
      cx.fillStyle = cx.strokeStyle = col(W.colorOf(st, i, hi));
      cx.beginPath();
      cx.moveTo(-3.6, -20);
      cx.lineTo(-1.3, q - R);
      cx.lineTo(1.3, q - R);
      cx.lineTo(3.6, -20);
      cx.closePath();
      cx.fill();
      cx.lineWidth = 2.5;
      cx.beginPath();
      cx.arc(0, -R, q, 0, 7);
      cx.stroke();
      cx.restore();
    }));
    cx.globalAlpha = 1;
  }
  /** Point touché : la roue la plus proche et son temps, ou null. */
  function beatAt(e) {
    const q = $('canvas').getBoundingClientRect();
    const { c, r, gap } = geo();
    const x = e.clientX - q.left - c;
    const y = e.clientY - q.top - c;
    const R = Math.hypot(x, y);
    let i = 0;
    st.wheels.forEach((_, j) => Math.abs(r(j) - R) < Math.abs(r(i) - R) && (i = j));
    if (Math.abs(r(i) - R) > Math.max(26, gap / 2)) return null;
    const n = st.wheels[i].n;
    return { i, b: Math.round((Math.atan2(x, -y) / (2 * Math.PI) + 1) * n) % n };
  }

  /* ---------- Commandes ---------- */
  const dot = (c) => `<i class="rw-dot" style="--c:var(--c-${c})"></i>`;
  const num = (act, value, label, less, more) => `<div class="rw-num"><button data-rw="${act}" data-d="-1" aria-label="${less}">−</button><span>${value}<small>${label}</small></span><button data-rw="${act}" data-d="1" aria-label="${more}">＋</button></div>`;
  function renderPlay() {
    if (!el) return;
    const on = playing();
    const b = $('.rw-play');
    if (b.dataset.on === String(on)) return;
    b.dataset.on = String(on);
    b.setAttribute('aria-label', on ? 'Arrêter' : 'Lecture');
    b.innerHTML = `<svg viewBox="0 0 22 22" aria-hidden="true">${on ? '<rect x="4" y="4" width="14" height="14" rx="2" fill="currentColor"/>' : '<path d="M6 3.5v15l13-7.5z" fill="currentColor"/>'}</svg>`;
  }
  function render() {
    if (!el) return;
    const w = st.wheels[sel];
    $('[data-rw="tempo"]').textContent = String(proj.tempo);
    $('[data-rw="tempo"]').setAttribute('aria-label', `Tempo ${proj.tempo}`);
    $('[data-rw="undo"]').disabled = !undo.length;
    const more = st.wheels.length < W.MAX_WHEELS;
    const turn = W.turnOf(st);
    const seg = (v, name) => `<button data-rw="same" data-v="${v}" class="${turn === v ? 'on' : ''}" aria-pressed="${turn === v}">${name}</button>`;
    $('.rw-ctl').innerHTML = `
      <div class="rw-row rw-tabs">${st.wheels.map((x, i) => `<button data-rw="wheel" data-i="${i}" class="${i === sel ? 'on' : ''}${x.mute ? ' off' : ''}" style="--c:var(--c-${W.colorOf(st, i)})" aria-pressed="${i === sel}" aria-label="Roue ${i + 1}, ${x.n} temps">${dot(W.colorOf(st, i))}${x.n}${st.wheels.length < 4 ? ' temps' : ''}</button>`).join('')}${more ? '<button class="rw-add" data-rw="addwheel" aria-label="Ajouter une roue">＋</button>' : ''}</div>
      <div class="rw-row">${num('n', w.n, 'Temps', 'Moins de temps', 'Plus de temps')}${num('hits', w.on.filter(Boolean).length, 'Coups', 'Moins de coups', 'Plus de coups')}</div>
      <div class="rw-row"><div class="rw-row rw-hands">${w.hands.map((h, i) => `<button data-rw="hand" data-i="${i}">${dot(W.colorOf(st, sel, i))}${SS.esc(W.insOf(h.ins).label)}</button>`).join('')}${w.hands.length < W.MAX_HANDS ? '<button class="rw-add" data-rw="addhand">＋ Aiguille</button>' : ''}</div><button class="rw-sq${w.mute ? ' on' : ''}" data-rw="mute" aria-label="Roue muette" aria-pressed="${!!w.mute}">M</button><button class="rw-sq rw-del" data-rw="delwheel" aria-label="Retirer la roue"${st.wheels.length < 2 ? ' disabled' : ''}>✕</button></div>
      <div class="rw-row"><div class="rw-seg">${seg(1, 'Même tour')}${seg(2, '2 mesures')}${seg(0, 'Même pas')}</div><button class="rw-keep" data-rw="send">Envoyer ▸</button></div>`;
    renderPlay();
  }

  function closeSheet() {
    const v = el && $('.rw-veil');
    if (v) v.remove();
  }
  function sheet(title, html, color) {
    closeSheet();
    const v = document.createElement('div');
    v.className = 'ph-veil rw-veil';
    v.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="${SS.esc(title)}"${color ? ` style="--c:var(--c-${color})"` : ''}><h3>${color ? dot(color) : ''}${SS.esc(title)}<button data-rw="close" aria-label="Fermer">✕</button></h3>${html}</div>`;
    v.addEventListener('click', (e) => e.target === v && closeSheet());
    el.appendChild(v);
    return v;
  }
  /** Modèles : un onglet par famille, le dernier ouvert revient. */
  function modelSheet() {
    const x = $('.rw-chips')?.scrollLeft || 0;
    const v = sheet('Modèles', `<div class="rw-chips">${W.MODEL_FAMILIES.map(([f, name]) => `<button data-rw="fam" data-id="${f}" class="${f === fam ? 'on' : ''}" aria-pressed="${f === fam}">${name}</button>`).join('')}</div>
      <div class="rw-scroll rw-list">${W.MODELS.filter((m) => m.fam === fam).map((m) => `<button data-rw="model" data-id="${m.id}"><b>${SS.esc(m.label)}${m.by ? `<small>${SS.esc(m.by)}</small>` : ''}</b>${m.src ? `<small class="rw-src${m.src === 'vu' ? ' ok' : ''}">${W.SOURCES[m.src]}</small>` : `<small>${m.make().map((w) => w.n).join(' · ')}</small>`}</button>`).join('')}</div>`);
    v.querySelector('.rw-chips').scrollLeft = x;
  }
  function handSheet(i) {
    const w = st.wheels[sel];
    const h = w.hands[i];
    const at = $('.rw-scroll')?.scrollTop; // feuille déjà ouverte : la liste reste où elle est
    const v = sheet(`Aiguille ${i + 1}`, `<div class="rw-scroll">${W.FAMILIES.map(([f, name]) => `<h4>${name}</h4><div class="rw-grid">${W.INS.filter((x) => x.fam === f).map((x) => `<button data-rw="ins" data-h="${i}" data-id="${x.id}" class="${x.id === h.ins ? 'on' : ''}" aria-pressed="${x.id === h.ins}">${SS.esc(x.label)}</button>`).join('')}</div>`).join('')}</div>
      <div class="rw-row">${num('off', h.off ? '+' + h.off : '0', 'Avance, en temps', 'Moins d’avance', 'Plus d’avance').replaceAll('data-rw="off"', `data-rw="off" data-h="${i}"`)}<button class="rw-del" data-rw="delhand" data-h="${i}"${w.hands.length < 2 ? ' disabled' : ''}>Retirer</button></div>
      <label class="rw-vol">Volume<input type="range" min="0" max="100" value="${h.vol}"></label>`, W.colorOf(st, sel, i));
    const list = v.querySelector('.rw-scroll');
    list.scrollTop = at ?? list.querySelector('.on').getBoundingClientRect().top - list.getBoundingClientRect().top - 60;
    slider(v, (x) => {
      h.vol = x;
      changed();
    });
  }
  /** Curseur d'une feuille : tout le geste est une seule étape d'Annuler. */
  function slider(v, set) {
    const r = v.querySelector('input[type="range"]');
    let open = false;
    r.addEventListener('input', () => {
      if (!open) snap();
      open = true;
      set(Number(r.value));
    });
    r.addEventListener('change', () => (open = false));
  }
  function setTempo(x) {
    proj.tempo = Math.min(200, Math.max(40, x));
    changed();
    const v = $('.rw-veil');
    if (!v) return;
    v.querySelector('.rw-num span').textContent = String(proj.tempo);
    v.querySelector('input').value = String(proj.tempo);
  }

  const ACTS = {
    back: () => close(),
    play: toggle,
    close: closeSheet,
    send: () => {
      const b = (id, icon, label) => `<button data-rw="sendto" data-id="${id}"><i class="rw-to-${id}">${icon}</i>${label}</button>`;
      sheet('Envoyer le rythme', `<div class="rw-to">${b('looper', '⟲', 'Looper')}${b('jam', '♫', 'Session jam')}${b('song', '＋', 'Chanson')}${b('keep', '✓', 'Garder le rythme seul')}</div>`);
    },
    sendto: (b) => {
      const to = b.dataset.id;
      closeSheet();
      if (to === 'keep') return keep();
      const q = toSave();
      if (to === 'song') return sender.wheelSong(q, sheet, closeSheet);
      // Looper et jam prennent la place de la roue : elle se ferme d'abord (brouillon ou chanson rangée)
      close(() => (to === 'jam' ? sender.wheelJam(q) : sender.wheelLooper(q)));
    },
    undo: () => {
      const u = undo.pop();
      if (!u) return;
      const o = JSON.parse(u);
      st = o.st;
      sel = o.sel;
      proj.tempo = o.tempo;
      changed();
    },
    wheel: (b) => {
      sel = Number(b.dataset.i);
      render();
    },
    addwheel: () => {
      snap();
      const used = st.wheels.flatMap((w) => w.hands.map((h) => h.ins));
      const n = [12, 6, 5, 7].find((k) => !st.wheels.some((w) => w.n === k)) || 9;
      st.wheels.push({ n, on: W.spread(n, 1), hands: [{ ins: W.INS.find((x) => !used.includes(x.id)).id, off: 0, vol: 80 }] });
      sel = st.wheels.length - 1;
      changed();
    },
    delwheel: () => {
      if (st.wheels.length < 2) return;
      snap();
      st.wheels.splice(sel, 1);
      sel = Math.min(sel, st.wheels.length - 1);
      changed();
    },
    mute: () => {
      snap();
      const w = st.wheels[sel];
      if (w.mute) delete w.mute;
      else w.mute = true;
      changed();
    },
    n: (b) => {
      const w = st.wheels[sel];
      const n = w.n + Number(b.dataset.d);
      if (n < W.MIN_N || n > W.MAX_N) return;
      snap();
      w.on = Array.from({ length: n }, (_, i) => w.on[i] || 0);
      w.n = n;
      w.hands.forEach((h) => (h.off %= n));
      changed();
    },
    hits: (b) => {
      const w = st.wheels[sel];
      const k = w.on.filter(Boolean).length + Number(b.dataset.d);
      if (k < 0 || k > w.n) return;
      snap();
      w.on = W.spread(w.n, k);
      changed();
    },
    same: (b) => {
      const turn = Number(b.dataset.v);
      if (turn === W.turnOf(st)) return;
      snap();
      st.same = turn > 0;
      if (turn === 2) st.turn = 2;
      else delete st.turn;
      changed();
    },
    hand: (b) => handSheet(Number(b.dataset.i)),
    addhand: () => {
      snap();
      const w = st.wheels[sel];
      const used = w.hands.map((h) => h.ins);
      w.hands.push({ ins: ['tumba', 'bongo', 'conga', 'cloche'].find((x) => !used.includes(x)), off: Math.floor(w.n / 2), vol: 70 });
      changed();
      handSheet(w.hands.length - 1);
    },
    ins: (b) => {
      const h = st.wheels[sel].hands[Number(b.dataset.h)];
      if (h.ins !== b.dataset.id) {
        snap();
        h.ins = b.dataset.id;
        changed();
        handSheet(Number(b.dataset.h));
      }
      hear(h);
    },
    off: (b) => {
      snap();
      const w = st.wheels[sel];
      const h = w.hands[Number(b.dataset.h)];
      h.off = (h.off + Number(b.dataset.d) + w.n) % w.n;
      changed();
      handSheet(Number(b.dataset.h));
    },
    delhand: (b) => {
      if (st.wheels[sel].hands.length < 2) return;
      snap();
      st.wheels[sel].hands.splice(Number(b.dataset.h), 1);
      changed();
      closeSheet();
    },
    tempo: () => slider(sheet('Tempo', `<div class="rw-row">${num('bpm', proj.tempo, '', 'Moins vite', 'Plus vite').replace('<small></small>', '')}</div><input type="range" min="40" max="200" value="${proj.tempo}" aria-label="Tempo">`), setTempo),
    bpm: (b) => {
      snap();
      setTempo(proj.tempo + Number(b.dataset.d));
    },
    models: () => modelSheet(),
    fam: (b) => {
      fam = b.dataset.id;
      modelSheet();
    },
    model: (b) => {
      snap();
      const m = W.model(b.dataset.id);
      st = m.state;
      proj.tempo = m.tempo;
      sel = 0;
      changed();
      closeSheet();
      if (!playing()) toggle();
    },
    keep,
  };

  function open({ project = null, title = '', onClose = null, send = null } = {}) {
    sender = send;
    if (el) return;
    const css = getComputedStyle(document.documentElement);
    pal = Object.fromEntries([...W.COLORS, 'surface-1', 'panel', 'panel-3', 'faint', 'muted', 'text', 'bg'].map((n) => [n, css.getPropertyValue('--c-' + n).trim()]));
    kept = !!project;
    if (project) {
      proj = SS.normalizeProject(project);
      st = W.readMix(proj, SS.currentScene(proj).wheel);
    } else {
      proj = SS.newProject();
      proj.title = title || 'Rhythm Wheel';
      proj.tracks = [];
      SS.currentScene(proj).name = 'Rhythm Wheel';
      const from = readDraft() || W.model(W.MODELS[0].id);
      st = from.state;
      proj.tempo = from.tempo;
    }
    sel = 0;
    undo = [];
    dirty = false;
    done = onClose;
    el = document.createElement('div');
    el.className = 'rw';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Rhythm Wheel');
    el.innerHTML = `<div class="rw-top"><button class="ph-back" data-rw="back" aria-label="Retour">‹</button><b>${SS.esc(kept ? proj.title : 'Rhythm Wheel')}</b><button data-rw="undo" aria-label="Annuler">↶</button><button data-rw="tempo"></button><button data-rw="models">Modèles</button></div>
      <div class="rw-dial"><canvas role="img" aria-label="Roues et aiguilles"></canvas><button class="rw-play" data-rw="play"></button></div><div class="rw-ctl"></div>`;
    $('.rw-top').appendChild(SS.helpTip('Touche un point : coup, coup fort, vide. Une aiguille joue sa percussion quand elle passe sur un coup ; touche son nom pour changer la percussion, son avance ou son volume. « Même tour » : toutes les roues font un tour ensemble (3 contre 4). « 2 mesures » : le même tour, deux fois plus long. « Même pas » : les temps ont la même durée, les roues se décalent.', 'Rhythm Wheel'));
    el.addEventListener('click', (e) => {
      const b = /** @type {HTMLElement} */ (e.target).closest('[data-rw]');
      if (b && ACTS[/** @type {HTMLElement} */ (b).dataset.rw]) ACTS[/** @type {HTMLElement} */ (b).dataset.rw](b);
    });
    $('canvas').addEventListener('pointerdown', (e) => {
      const p = beatAt(e);
      if (!p) return;
      snap();
      sel = p.i;
      const w = st.wheels[p.i];
      w.on[p.b] = (w.on[p.b] + 1) % 3;
      changed();
      if (w.on[p.b]) hear(w.hands[0], w.on[p.b]);
    });
    document.body.appendChild(el);
    SS.audio.ensureCtx();
    sync();
    render();
    draw();
  }
  async function close(then) {
    if (!el) return;
    cancelAnimationFrame(raf);
    if (playing() || SS.audio.isLoading()) SS.audio.stop();
    if (SS.phoneWake) SS.phoneWake.hold(false);
    el.remove();
    el = null;
    saveDraft();
    if (kept && dirty) await save();
    proj.tracks.forEach((t) => SS.audio.removeTrack(t.id));
    const cb = done;
    const id = kept ? proj.id : null;
    done = null;
    if (cb) cb(id, typeof then === 'function' ? then : null);
  }

  return {
    open,
    close,
    isOpen,
    isWheel: (p) => W.matches(p),
    /** État pour les tests : roues, roue choisie, tempo, projet joué. */
    state: () => (el ? { ...JSON.parse(JSON.stringify(st)), sel, tempo: proj.tempo, tracks: proj.tracks.length } : null),
    toast: (msg) => console.log(msg), // remplacé par js/phone.js (bulle du téléphone)
  };
})();
