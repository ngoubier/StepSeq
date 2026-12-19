/*
 * Porte « Reprendre » de l'Assistant : reprendre une chanson depuis un fichier audio (MP3, WAV, M4A, OGG).
 * Le fichier est décodé dans le navigateur (mono, 22 050 Hz), écouté par SS.audioChords (tempo, tonalité, accords,
 * parties), puis le formulaire de reprise de js/band.js est rempli. Rien n'est envoyé sur internet.
 *
 *   SS.coverAudio.el({ apply, keep }) bloc à placer en tête du formulaire (js/band.js, renderCover) ; apply(reprise)
 *                                 reçoit { title, tempo, key, parts, order, keep } (SS.audioChords.coverOf, puis
 *                                 SS.audioNotes.cover : parts[i].mel et .bass) ; keep({ mel, bass }) : ce qu'on garde.
 *   SS.coverAudio.decode(octets)  → { x, sr, duration } (aussi utilisé par l'outil Claude repriseAudio).
 *   SS.coverAudio.state()         ce qui est affiché : 'vide', 'calcul' ou 'pret', avec le résultat.
 *
 * Le bloc garde son état d'un rendu à l'autre (le même élément est repris) : bouton « ♪ Depuis un MP3… » ou fichier
 * glissé ; pendant le calcul, la jauge et ses étapes ; ensuite un lecteur simple (▶, blocs des parties et forme
 * d'onde où un clic fait partir l'écoute, accords sous chaque mesure, douteux soulignés en pointillé : un clic
 * propose les autres lectures), les notes de la mélodie et de la basse (js/audionotes.js) en deux lignes (douteuses en
 * pointillé : un clic propose la note voisine ou l'octave), « Au piano » (Rien | Accords | Mélodie | Basse | Tout, joué
 * par-dessus le fichier) et « Garder » Mélodie, Basse (api.keep(keep) si le formulaire le prend, sinon il est rempli
 * de nouveau) : les notes gardées deviennent les parties écrites des scènes (js/band.js coverNotes).
 */
window.SS = window.SS || {};
SS.coverAudio = (() => {
  const SR = 22050;
  const MAX_SEC = 12 * 60;
  const PART_COLORS = ['var(--c-teal)', 'var(--c-violet)', 'var(--c-pink)', 'var(--c-amber)', 'var(--c-cyan)', 'var(--c-orange)', 'var(--c-blue)', 'var(--c-yellow)'];
  const S = { phase: 'vide', file: null, name: '', duration: 0, step: '', frac: 0, result: null, peaks: null, error: '', url: null, hear: 'rien', keep: { mel: true, bass: true }, cancel: false, pop: null, npop: null };
  /** « Au piano » : ce qui est joué par-dessus le fichier. */
  const HEAR = [['rien', 'Rien'], ['accords', 'Accords'], ['melodie', 'Mélodie'], ['basse', 'Basse'], ['tout', 'Tout']];
  const hears = (what) => S.hear === 'tout' || S.hear === what;
  let root = null;
  let api = { apply: () => {} };
  let audio = null;
  let raf = 0;

  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c != null && e.append(c.nodeType ? c : document.createTextNode(String(c))));
    return e;
  }
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const isAudio = (f) => !!f && (/^audio\//.test(f.type) || /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|webm)$/i.test(f.name || ''));

  /** Décode des octets audio en mono 22 050 Hz (SS.audioChords.decode). */
  const decode = (bytes) => SS.audioChords.decode(bytes, SR);
  /** Forme d'onde : le maximum de chaque tranche. */
  function peaksOf(x, n = 600) {
    const out = new Float32Array(n);
    const w = Math.max(1, Math.floor(x.length / n));
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let j = i * w, z = Math.min(x.length, j + w); j < z; j += 8) m = Math.max(m, Math.abs(x[j]));
      out[i] = m;
    }
    const top = Math.max(...out) || 1;
    return out.map((v) => v / top);
  }

  /** Remplit le formulaire de reprise : accords et parties, et les notes de la mélodie et de la basse. */
  function applyResult(r) {
    const cv = SS.audioChords.coverOf(r, (S.name || '').replace(/\.[^.]+$/, ''));
    api.apply(SS.audioNotes && r.notes ? SS.audioNotes.cover(cv, r, S.keep) : cv);
  }

  /* ---------- Calcul ---------- */
  async function open(file) {
    if (!isAudio(file)) {
      S.error = 'Ce fichier n’est pas un son (MP3, WAV, M4A, OGG).';
      return render();
    }
    stop();
    if (S.url) URL.revokeObjectURL(S.url);
    Object.assign(S, { phase: 'calcul', file, name: file.name, duration: 0, step: 'Lecture du fichier', frac: 0, result: null, peaks: null, error: '', url: URL.createObjectURL(file), cancel: false, pop: null, npop: null });
    render();
    try {
      const { x, sr, duration } = await decode(await file.arrayBuffer());
      if (S.cancel) return;
      if (duration > MAX_SEC) throw new Error(`fichier trop long (${clock(duration)}, ${MAX_SEC / 60} min au plus)`);
      if (duration < 8) throw new Error('fichier trop court');
      S.duration = duration;
      S.peaks = peaksOf(x);
      const labels = Object.fromEntries(SS.audioChords.STEPS.map((s) => [s.id, s.label]));
      const r = await SS.audioChords.analyze(x, sr, {
        stop: () => S.cancel,
        onStep: (id, f) => {
          S.frac = SS.audioNotes ? 0.7 * f : f;
          const step = labels[id] ? labels[id] + '…' : S.step;
          if (step !== S.step) {
            S.step = step;
            render();
          } else paintGauge();
        },
      });
      if (!r.bars.length) throw new Error('aucun accord trouvé');
      if (SS.audioNotes) {
        // notes de la basse puis de la mélodie (js/audionotes.js), après les accords dont la basse se sert
        const nl = Object.fromEntries(SS.audioNotes.STEPS.map((s, i) => [s.id, [s.label, i]]));
        r.notes = await SS.audioNotes.find(x, sr, r, {
          stop: () => S.cancel,
          onStep: (id, f) => {
            const [label, i] = nl[id] || [S.step, 0];
            S.frac = 0.7 + 0.15 * (i + f);
            if (label + '…' !== S.step) {
              S.step = label + '…';
              render();
            } else paintGauge();
          },
        });
      }
      S.result = r;
      S.phase = 'pret';
      applyResult(r);
    } catch (e) {
      if (S.cancel) return;
      S.phase = 'vide';
      S.error = 'Écoute impossible : ' + (e && e.message ? e.message : e);
    }
    render();
  }
  function cancel() {
    S.cancel = true;
    S.phase = S.result ? 'pret' : 'vide';
    render();
  }
  function close() {
    stop();
    if (S.url) URL.revokeObjectURL(S.url);
    Object.assign(S, { phase: 'vide', file: null, result: null, peaks: null, url: null, pop: null, npop: null, error: '' });
    if (audio) audio.removeAttribute('src');
    render();
  }

  /* ---------- Écoute ---------- */
  let actx = null;
  let voices = [];
  function player() {
    if (!audio) {
      audio = new Audio();
      audio.addEventListener('ended', () => {
        silence();
        render();
      });
    }
    if (S.url && audio.getAttribute('src') !== S.url) audio.src = S.url;
    return audio;
  }
  const playing = () => !!audio && !audio.paused;
  function play(from = null) {
    const a = player();
    if (from !== null) a.currentTime = Math.max(0, Math.min(S.duration - 0.05, from));
    a.play().then(() => {
      schedulePiano();
      tick();
      render();
    }).catch(() => {});
  }
  function stop() {
    if (audio) audio.pause();
    silence();
    cancelAnimationFrame(raf);
  }
  function toggle() {
    if (playing()) {
      stop();
      render();
    } else play();
  }
  function seek(t) {
    if (playing()) {
      silence();
      play(t);
    } else {
      player().currentTime = t;
      paintHead();
    }
  }
  function tick() {
    cancelAnimationFrame(raf);
    const loop = () => {
      paintHead();
      if (playing()) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  /* Accords joués au piano : trois notes douces par accord, calées sur le temps du fichier */
  const PC = Object.fromEntries(SS.NOTE_NAMES.map((n, i) => [n, i]));
  function tonesOf(sym) {
    const m = /^([A-G])(#|b)?(m?)/.exec(sym);
    if (!m) return [];
    const r = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
    return [48 + r, 48 + ((r + (m[3] ? 3 : 4)) % 12) + 12, 48 + ((r + 7) % 12) + 12];
  }
  function silence() {
    voices.forEach((v) => {
      try {
        v.stop();
      } catch (e) {
        /* déjà arrêtée */
      }
    });
    voices = [];
  }
  function schedulePiano() {
    silence();
    if (S.hear === 'rien' || !S.result || !playing()) return;
    actx = actx || new AudioContext();
    if (actx.state === 'suspended') actx.resume();
    const now = audio.currentTime;
    const base = actx.currentTime + 0.05;
    const out = actx.createGain();
    out.gain.value = 0.18;
    out.connect(actx.destination);
    const note = (m, t0, t1, peak, type = 'triangle') => {
      if (t1 <= now) return;
      const at = base + Math.max(0, t0 - now);
      const end = Math.max(at + 0.06, base + (t1 - now));
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = type;
      o.frequency.value = 440 * 2 ** ((m - 69) / 12);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.01);
      g.gain.exponentialRampToValueAtTime(peak * 0.4, Math.max(at + 0.03, end - 0.03));
      g.gain.linearRampToValueAtTime(0, end);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(end + 0.02);
      o.onended = () => g.disconnect();
      voices.push(o);
    };
    const notes = S.result.notes || { melody: [], bass: [] };
    if (hears('melodie')) notes.melody.forEach((n) => note(n.midi, n.t0, n.t1, 0.45, 'triangle'));
    if (hears('basse')) notes.bass.forEach((n) => note(n.midi + 12, n.t0, n.t1, 0.5, 'sine'));
    if (hears('accords')) S.result.bars.forEach((b) => {
      const half = (b.t1 - b.t0) / b.chords.length;
      b.chords.forEach((c, k) => {
        const t0 = b.t0 + k * half, t1 = t0 + half;
        if (t1 <= now) return;
        const at = base + Math.max(0, t0 - now);
        const end = base + (t1 - now);
        tonesOf(c.sym).forEach((m) => {
          const o = actx.createOscillator();
          const g = actx.createGain();
          o.type = 'triangle';
          o.frequency.value = 440 * 2 ** ((m - 69) / 12);
          g.gain.setValueAtTime(0, at);
          g.gain.linearRampToValueAtTime(0.3, at + 0.01);
          g.gain.exponentialRampToValueAtTime(0.08, Math.max(at + 0.05, end - 0.05));
          g.gain.linearRampToValueAtTime(0, end);
          o.connect(g).connect(out);
          o.start(at);
          o.stop(end + 0.02);
          o.onended = () => g.disconnect();
          voices.push(o);
        });
      });
    });
    voices.push({ stop: () => out.disconnect() });
  }

  /** Remplace l'accord douteux d'une mesure par une autre lecture, puis remplit de nouveau le formulaire. */
  function choose(bi, ci, sym) {
    const r = S.result;
    const c = r.bars[bi].chords[ci];
    c.sym = sym;
    c.doubt = false;
    r.bars[bi].text = r.bars[bi].chords.map((x) => x.sym).join(' ');
    const sec = SS.audioChords.sections(r.bars);
    Object.assign(r, { parts: sec.parts, order: sec.order, labels: sec.labels });
    S.pop = null;
    applyResult(r);
    if (playing()) schedulePiano();
    render();
  }
  /** Corrige une note douteuse (autre hauteur, ou retirée), puis remplit de nouveau le formulaire. */
  function chooseNote(kind, i, midi) {
    const list = S.result.notes[kind];
    if (midi == null) list.splice(i, 1);
    else Object.assign(list[i], { midi, doubt: false });
    S.npop = null;
    applyResult(S.result);
    if (playing()) schedulePiano();
    render();
  }
  /** Garder ou non la mélodie, la basse : le formulaire garde ses retouches (api.keep), sinon il est rempli de nouveau. */
  function setKeep(k, on) {
    S.keep = { ...S.keep, [k]: on };
    if (api.keep) api.keep({ ...S.keep });
    else applyResult(S.result);
    render();
  }

  /* ---------- Affichage ---------- */
  function paintGauge() {
    const g = root && root.querySelector('.bca-gauge b');
    if (g) g.style.width = Math.round(S.frac * 100) + '%';
  }
  function paintHead() {
    if (!root || !audio) return;
    const t = audio.currentTime || 0;
    const head = root.querySelector('.bca-head');
    if (head) head.style.left = (100 * t) / (S.duration || 1) + '%';
    const time = root.querySelector('.bca-time');
    if (time) time.textContent = `${clock(t)} / ${clock(S.duration)}`;
  }
  function drawWave(cv) {
    const w = cv.clientWidth || 600, hh = cv.clientHeight || 56;
    cv.width = w * (window.devicePixelRatio || 1);
    cv.height = hh * (window.devicePixelRatio || 1);
    const g = cv.getContext('2d');
    if (!g || !S.peaks) return;
    g.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
    g.fillStyle = getComputedStyle(cv).color;
    const n = S.peaks.length;
    for (let i = 0; i < w; i += 2) {
      const v = S.peaks[Math.floor((i / w) * n)] || 0;
      const y = (v * hh) / 2;
      g.fillRect(i, hh / 2 - y, 1.2, Math.max(1, 2 * y));
    }
  }
  function onDrop(e) {
    e.preventDefault();
    root.classList.remove('over');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) open(f);
  }
  function chooseFile() {
    const inp = h('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.m4a,.ogg,.flac', style: 'display:none' });
    inp.addEventListener('change', () => inp.files[0] && open(inp.files[0]));
    document.body.append(inp);
    inp.click();
    setTimeout(() => inp.remove(), 60000);
  }

  function viewEmpty() {
    return [
      h('div', { class: 'bca-drop' },
        h('button', { type: 'button', class: 'btn bca-open', id: 'bcaOpen', onclick: chooseFile }, '♪ Depuis un MP3…'),
        h('span', { class: 'bca-hint' }, 'ou glisser un fichier audio ici'),
        SS.helpTip ? SS.helpTip('StepSeq écoute le fichier sur cet ordinateur (rien n’est envoyé sur internet) : tempo, tonalité, accords mesure par mesure et parties qui reviennent. Le formulaire ci-dessous est rempli ; tout reste modifiable. Mesure à 4 temps, accords majeurs et mineurs. MP3, WAV, M4A ou OGG, 12 minutes au plus.', 'Depuis un MP3') : null),
      S.error ? h('p', { class: 'bca-err' }, '⚠ ' + S.error) : null,
    ];
  }
  function viewBusy() {
    return h('div', { class: 'bca-busy' },
      h('b', { class: 'bca-name' }, S.name),
      S.duration ? h('span', { class: 'bca-dim' }, clock(S.duration)) : null,
      h('span', { class: 'bca-gauge' }, h('b', { style: `width:${Math.round(S.frac * 100)}%` })),
      h('span', { class: 'bca-step', 'aria-live': 'polite' }, S.step),
      h('button', { type: 'button', class: 'btn btn-small', onclick: cancel }, 'Annuler'));
  }
  function viewPlayer() {
    const r = S.result;
    const D = S.duration || 1;
    const pct = (t) => `${(100 * t) / D}%`;
    // blocs des parties : une suite de mesures de la même partie
    const blocks = [];
    r.bars.forEach((b, i) => {
      const p = r.labels[i];
      const last = blocks[blocks.length - 1];
      if (last && last.p === p && last.i1 === i - 1) Object.assign(last, { i1: i, t1: b.t1 });
      else blocks.push({ p, i0: i, i1: i, t0: b.t0, t1: b.t1 });
    });
    const lane = h('div', { class: 'bca-lane' }, ...blocks.map((bk) =>
      h('button', {
        type: 'button', class: 'bca-seg', title: `${r.parts[bk.p].name} · ${clock(bk.t0)}`,
        style: `left:${pct(bk.t0)};width:${pct(bk.t1 - bk.t0)};background:${PART_COLORS[bk.p % PART_COLORS.length]}`,
        onclick: () => seek(bk.t0),
      }, r.parts[bk.p].name)));
    const cv = h('canvas', { class: 'bca-wave' });
    const wave = h('div', { class: 'bca-wavebox', onclick: (e) => {
      const rc = e.currentTarget.getBoundingClientRect();
      seek(((e.clientX - rc.left) / rc.width) * D);
    } }, cv, h('i', { class: 'bca-head' }));
    const chords = h('div', { class: 'bca-chords' });
    r.bars.forEach((b, bi) => {
      const half = (b.t1 - b.t0) / b.chords.length;
      b.chords.forEach((c, ci) => {
        const t = b.t0 + ci * half;
        chords.append(h('button', {
          type: 'button', class: 'bca-ch' + (c.doubt ? ' doubt' : ''), style: `left:${pct(t)};width:${pct(half)}`,
          title: c.doubt ? 'Accord douteux : autres lectures' : `${c.sym} · ${clock(t)}`,
          onclick: (e) => {
            e.stopPropagation();
            if (c.doubt) {
              S.pop = S.pop && S.pop.bi === bi && S.pop.ci === ci ? null : { bi, ci };
              render();
            } else seek(t);
          },
        }, c.sym));
      });
    });
    let pop = null;
    if (S.pop) {
      const c = r.bars[S.pop.bi].chords[S.pop.ci];
      const t = r.bars[S.pop.bi].t0;
      pop = h('div', { class: 'bca-pop', role: 'menu', style: `left:min(${pct(t)}, calc(100% - 160px))` },
        ...c.alts.map((a, k) => h('button', { type: 'button', role: 'menuitem', class: a === c.sym ? 'on' : '', onclick: () => choose(S.pop.bi, S.pop.ci, a) },
          a, h('small', {}, k === 0 ? ' le plus probable' : ' autre lecture'))),
        h('button', { type: 'button', role: 'menuitem', onclick: () => seek(Math.max(0, t - 1)) }, '▶ Écouter cette mesure'));
    }
    // notes de la mélodie et de la basse : une ligne chacune, hauteur de la note = hauteur dans la ligne
    const notes = r.notes || null;
    const noteLane = (kind, label, cls) => {
      const list = notes[kind];
      if (!list.length) return null;
      const lo = Math.min(...list.map((n) => n.midi)), hi = Math.max(...list.map((n) => n.midi));
      const span = Math.max(6, hi - lo);
      const box = h('div', { class: 'bca-roll' });
      list.forEach((n, i) => box.append(h('button', {
        type: 'button', class: `bca-n ${cls}` + (n.doubt ? ' doubt' : ''),
        style: `left:${pct(n.t0)};width:${pct(Math.max(0.05, n.t1 - n.t0))};top:${(100 * (hi - n.midi)) / span * 0.82}%`,
        title: `${SS.noteNameFr ? SS.noteNameFr(n.midi) : n.midi} · ${clock(n.t0)}` + (n.doubt ? ' · note douteuse : autres lectures' : ''),
        onclick: (e) => {
          e.stopPropagation();
          if (n.doubt) {
            S.npop = S.npop && S.npop.kind === kind && S.npop.i === i ? null : { kind, i };
            render();
          } else seek(n.t0);
        },
      })));
      let np = null;
      if (S.npop && S.npop.kind === kind && list[S.npop.i]) {
        const n = list[S.npop.i];
        const name = (m) => (SS.noteNameFr ? SS.noteNameFr(m) : String(m));
        np = h('div', { class: 'bca-pop', role: 'menu', style: `left:min(${pct(n.t0)}, calc(100% - 160px))` },
          ...[[n.midi, 'trouvée'], [n.midi + 1, 'un demi-ton plus haut'], [n.midi - 1, 'un demi-ton plus bas'], [n.midi + 12, 'une octave plus haut'], [n.midi - 12, 'une octave plus bas']].map(([m, how]) =>
            h('button', { type: 'button', role: 'menuitem', class: m === n.midi ? 'on' : '', onclick: () => chooseNote(kind, S.npop.i, m) }, name(m), h('small', {}, ' ' + how))),
          h('button', { type: 'button', role: 'menuitem', onclick: () => chooseNote(kind, S.npop.i, null) }, 'Retirer la note'),
          h('button', { type: 'button', role: 'menuitem', onclick: () => seek(Math.max(0, n.t0 - 1)) }, '▶ Écouter ici'));
      }
      return h('div', { class: 'bca-nlane', 'data-kind': kind }, box, h('span', { class: 'bca-nlabel' }, h('i', { class: cls }), label), np);
    };
    const lanes = notes ? [noteLane('melody', 'Mélodie', 'mel'), noteLane('bass', 'Basse', 'bas')] : [];
    const keepBtn = (k, label) => h('button', { type: 'button', class: 'btn btn-small bca-keep' + (S.keep[k] ? ' on' : ''), 'aria-pressed': String(!!S.keep[k]), 'data-keep': k, onclick: () => setKeep(k, !S.keep[k]) }, (S.keep[k] ? '✓ ' : '') + label);
    const el = h('div', { class: 'bca-player' },
      h('div', { class: 'bca-top' },
        h('button', { type: 'button', class: 'btn bca-play', 'aria-label': playing() ? 'Pause' : 'Écouter', onclick: toggle }, playing() ? '❚❚' : '▶'),
        h('b', { class: 'bca-name' }, S.name),
        h('span', { class: 'bca-time bca-dim' }, `${clock(audio ? audio.currentTime : 0)} / ${clock(S.duration)}`),
        h('span', { class: 'bca-dim' }, `· ${Math.round(r.bpm)} BPM`),
        h('span', { class: 'bca-sp' }),
        h('button', { type: 'button', class: 'btn btn-small', title: 'Écouter le fichier de nouveau et remplir le formulaire', onclick: () => S.file && open(S.file) }, '↻ Réécouter'),
        h('button', { type: 'button', class: 'btn btn-small btn-icon', 'aria-label': 'Fermer le lecteur', title: 'Fermer le lecteur', onclick: close }, '✕')),
      lane, wave, h('div', { class: 'bca-chordbox' }, chords, pop),
      ...lanes,
      h('div', { class: 'bca-ctl' },
        h('span', { class: 'bca-dim' }, 'Au piano'),
        h('span', { class: 'seg bca-hear', role: 'group', 'aria-label': 'Joué au piano par-dessus le fichier' }, ...HEAR.filter(([id]) => notes || ['rien', 'accords'].includes(id)).map(([id, label]) =>
          h('button', { type: 'button', class: 'seg-btn' + (S.hear === id ? ' on' : ''), 'aria-pressed': String(S.hear === id), 'data-hear': id, onclick: () => {
            S.hear = id;
            schedulePiano();
            render();
          } }, label))),
        SS.helpTip ? SS.helpTip('Ce qui a été trouvé, joué au piano par-dessus le fichier, pour vérifier à l’oreille. Les notes en pointillé sont douteuses : un clic propose d’autres lectures. La mélodie est plus sûre quand la voix ou l’instrument principal ressort du mix.', 'Au piano') : null,
        h('span', { class: 'bca-sp' }),
        notes ? h('span', { class: 'bca-dim' }, 'Garder') : null,
        notes ? keepBtn('mel', 'Mélodie') : null,
        notes ? keepBtn('bass', 'Basse') : null));
    requestAnimationFrame(() => drawWave(cv));
    return el;
  }
  function render() {
    if (!root) return;
    root.className = 'bca' + (S.phase === 'pret' ? ' ready' : '');
    root.replaceChildren(...[].concat(S.phase === 'calcul' ? viewBusy() : S.phase === 'pret' && S.result ? viewPlayer() : viewEmpty()));
    if (S.phase === 'pret') paintHead();
  }

  /** Le bloc, créé une fois puis repris à chaque rendu du formulaire. */
  function el(a) {
    api = a || api;
    if (!root) {
      root = h('div', { class: 'bca', id: 'bcaBox' });
      root.addEventListener('dragover', (e) => {
        e.preventDefault();
        root.classList.add('over');
      });
      root.addEventListener('dragleave', () => root.classList.remove('over'));
      root.addEventListener('drop', onDrop);
    }
    render();
    return root;
  }
  const state = () => ({ phase: S.phase, name: S.name, step: S.step, error: S.error, result: S.result, hear: S.hear, keep: { ...S.keep } });
  return { el, decode, open, state, close, stop, peaksOf };
})();
