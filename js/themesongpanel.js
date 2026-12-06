/*
 * Fenêtre « ♪ D'après un thème » (assistant Nouvelle chanson, étape Style : tuile à côté de « ✦ D'après une émotion »).
 * Maquette validée : maquettes/maquette-accompagner-theme.html (2026-12-06).
 *
 * On joue un thème de 4 ou 8 mesures (clavier d'ordinateur, mêmes touches que le mode Jouer de js/live.js, clavier MIDI
 * par js/midiin.js, ou le petit clavier à la souris), avec une mesure de décompte et le clic ; ou on l'écrit en cliquant
 * dans la grille. Le calcul est dans js/themesong.js : tonalités, trois harmonisations, scènes et accords, variantes.
 * « Créer cette chanson » règle l'assistant par son pont (SS.band.claude) : inspiration du style, tempo, tonalité, scènes,
 * arrangement, accords, et un musicien Mélodie « Thème » qui joue le thème (les autres mélodies se taisent). Tout reste un
 * brouillon de l'assistant, modifiable étape par étape.
 *
 * Les écoutes de la fenêtre (le thème sur ses accords, une esquisse de la chanson) passent par le moteur audio
 * (SS.audio.playNote / playDrum) avec des pistes d'essai qui ne sont pas dans le projet.
 *
 *   SS.themeSongPanel.card()    tuile de l'étape Style (js/band.js) ; open() ; close()
 *   SS.themeSongPanel.claude    { proposer(o), appliquer(o) } pour l'outil StepSeq.assistantTheme (js/claude-tools.js)
 */
window.SS = window.SS || {};

SS.themeSongPanel = (() => {
  const T = () => SS.themeSong;
  const H = () => SS.harmony;
  const BAR = 16;
  /** Sons proposés pour le thème (jetons de son de l'assistant). */
  const SOUNDS = [
    ['vcsl_steinway', 'Piano'],
    ['syn_saw', 'Synthé lead'],
    ['vsco_flute', 'Flûte'],
    ['vcsl_sax', 'Saxophone'],
    ['vsco_violin_solo', 'Violon'],
  ];
  const PAD_SOUND = 'syn_softpad';
  const BASS_SOUND = 'syn_moogbass';
  const KIT = 'livePop';
  const SC_COLOR = { intro: 'var(--c-faint)', couplet: 'var(--c-blue)', refrain: 'var(--c-red)', pont: 'var(--c-violet)', outro: 'var(--c-faint)' };
  const ENERGY = { intro: 0.35, couplet: 0.7, refrain: 1, pont: 0.5, outro: 0.35 };
  const QUANTS = [
    [1, '♬', 'double croche'],
    [2, '♪', 'croche'],
    [4, '♩', 'noire'],
  ];
  const LENS = [
    [2, '♪'],
    [4, '♩'],
    [6, '♩.'],
    [8, '𝅗𝅥'],
  ];

  const st = {
    mode: 'play', // 'play' | 'write'
    tempo: 100,
    bars: 4,
    quant: 2,
    len: 4,
    oct: 0,
    notes: [],
    keys: [],
    key: 0,
    harms: [],
    harm: 0,
    style: null,
    preset: null,
    at: 'refrain',
    sound: SOUNDS[0][0],
    alt: {},
    mel: {},
    msg: '',
  };
  let dlg = null;
  const $ = (q) => dlg.querySelector(q);

  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c != null && c !== false && e.append(c.nodeType ? c : document.createTextNode(String(c))));
    return e;
  }
  const svgEl = (tag, attrs) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    return e;
  };

  /* ---------- styles et inspirations (4/4, plan ordinaire) ---------- */
  const inspirations = (styleId) => {
    const s = SS.Band.STYLES.find((x) => x.id === styleId);
    return s ? s.presets.filter((p) => SS.BandSongs[p.id] && (!SS.BandSongs[p.id].meter || SS.BandSongs[p.id].meter === '4/4')) : [];
  };
  const styles = () => SS.Band.STYLES.filter((s) => !s.blank && !s.film && inspirations(s.id).length);
  function setStyle(id, pid) {
    const ok = styles().find((s) => s.id === id) || styles().find((s) => s.id === 'pop') || styles()[0];
    st.style = ok.id;
    const list = inspirations(ok.id);
    st.preset = (list.find((p) => p.id === pid) || list[0]).id;
    // sans thème, le tempo suit l'inspiration
    if (!st.notes.length) st.tempo = Math.round(SS.Band.STYLES.find((s) => s.id === st.style).presets.find((p) => p.id === st.preset).tempo || st.tempo);
  }

  /* ---------- analyse ---------- */
  const curKey = () => (st.keys[st.key] || { key: { tonic: 'C', mode: 'major' } }).key;
  function analyse(resetKey) {
    st.notes = T().clean(st.notes, st.bars);
    if (resetKey) {
      const keep = st.keys[st.key] && st.keys[st.key].key;
      st.keys = T().keys(st.notes);
      // la tonalité choisie reste choisie si elle est encore proposée
      const i = keep ? st.keys.findIndex((k) => k.key.tonic === keep.tonic && k.key.mode === keep.mode) : -1;
      st.key = Math.max(0, i);
    }
    st.harms = st.notes.length >= 2 && st.keys.length ? T().harmonize(curKey(), st.notes, st.bars) : [];
    if (st.harm >= st.harms.length) st.harm = 0;
  }
  const planOf = () => T().plan({ key: curKey(), theme: st.harms[st.harm] ? st.harms[st.harm].bars : null, at: st.at, alt: st.alt, mel: st.mel });

  /* ---------- son : pistes d'essai et lecture ---------- */
  const tracks = {};
  const fakeProject = { timeSig: [4, 4], bars: 1, tracks: [] };
  function track(kind) {
    const tok = kind === 'theme' ? st.sound : kind === 'pad' ? PAD_SOUND : kind === 'bass' ? BASS_SOUND : null;
    const k = kind + '|' + (tok || KIT);
    if (!tracks[k]) {
      const opts = tok ? SS.Band.choiceOpts(tok) : SS.Band.pieceOpts(KIT, kind).opts;
      tracks[k] = SS.newTrack({ ...opts, name: 'Thème (essai)', color: 'var(--c-teal)' }, fakeProject);
    }
    return tracks[k];
  }
  const ctx = () => (SS.audio.ensureCtx(), SS.audio._master().context);
  const out = () => SS.audio._master();
  let play = null; // { iv, raf, kind, t0, total }
  function stopPlay() {
    if (!play) return;
    clearInterval(play.iv);
    cancelAnimationFrame(play.raf);
    play = null;
    if (dlg) {
      drawRoll();
      drawFrise();
      dlg.querySelectorAll('.ts-sc.play').forEach((e) => e.classList.remove('play'));
      updButtons();
    }
  }
  /** Joue des événements { s (pas), f(t, sd) } ; loop : en boucle sur `total` pas. */
  async function run(kind, evs, total, loop, needs) {
    stopPlay();
    const me = { kind, iv: 0, raf: 0, t0: 0, total, loading: true };
    play = me;
    updButtons();
    try {
      await Promise.all(needs.map((k) => SS.audio.prepareTrack(track(k))));
    } catch (e) {
      /* un son qui ne charge pas : on joue le reste */
    }
    if (play !== me) return;
    me.loading = false;
    const c = ctx();
    if (c.state === 'suspended') await c.resume();
    const sd = 60 / st.tempo / 4;
    evs.sort((a, b) => a.s - b.s);
    me.t0 = c.currentTime + 0.1;
    let base = me.t0;
    let i = 0;
    const pump = () => {
      const until = c.currentTime + 0.3;
      for (;;) {
        if (i >= evs.length) {
          if (!loop) break;
          base += total * sd;
          i = 0;
        }
        const t = base + evs[i].s * sd;
        if (t > until) break;
        try {
          evs[i].f(t, sd);
        } catch (e) {
          /* note impossible (son absent) */
        }
        i++;
      }
      if (!loop && c.currentTime > me.t0 + total * sd + 0.5) stopPlay();
    };
    pump();
    me.iv = setInterval(pump, 50);
    const frame = () => {
      if (play !== me) return;
      const pos = (c.currentTime - me.t0) / sd;
      if (kind === 'song') {
        drawFrise(pos);
        const b = me.blocks.find((x) => pos >= x.from && pos < x.to);
        dlg.querySelectorAll('.ts-sc').forEach((e) => e.classList.toggle('play', !!b && e.dataset.sid === b.sid));
      } else drawRoll(pos >= 0 ? pos % total : null);
      me.raf = requestAnimationFrame(frame);
    };
    me.raf = requestAnimationFrame(frame);
    updButtons();
    return me;
  }
  const note = (kind, midi, dur, vel) => (t) => SS.audio.playNote(track(kind), midi, t, dur, vel, out());
  const drum = (piece, vel) => (t) => SS.audio.playDrum(track(piece), t, vel, out());
  /** Notes de la nappe (autour du do central) et de la basse d'un accord. */
  function voicing(c) {
    const cc = T().chordOf(curKey(), c);
    const v = cc.pcs.map((pc) => 57 + ((pc - 57 + 120) % 12)).sort((a, b) => a - b);
    return { pad: v, bass: 36 + ((cc.pcs[0] - 36 + 120) % 12) };
  }
  function chordEvents(evs, chords, from, bars, energy, last) {
    for (let b = 0; b < bars; b++) {
      const v = voicing(chords[b % chords.length]);
      const s0 = (from + b) * BAR;
      v.pad.forEach((m) => evs.push({ s: s0, f: (t, sd) => note('pad', m, BAR * sd * (last && b === bars - 1 ? 2 : 0.98), 0.5)(t) }));
      if (energy >= 0.5 || energy === 0) {
        const hits = energy >= 0.9 ? [0, 4, 8, 12] : [0, 8];
        hits.forEach((p) => evs.push({ s: s0 + p, f: (t, sd) => note('bass', v.bass, (energy >= 0.9 ? 3.6 : 7.6) * sd, 0.75)(t) }));
      }
    }
  }
  function playTheme(force) {
    if (play && play.kind === 'theme' && !force) return stopPlay();
    if (st.notes.length < 1) return;
    const evs = st.notes.map((n) => ({ s: n.step, f: (t, sd) => note('theme', n.midi, n.len * sd * 0.95, n.vel || 0.8)(t) }));
    const hz = st.harms[st.harm];
    if (hz) chordEvents(evs, hz.bars, 0, st.bars, 0, false);
    run('theme', evs, st.bars * BAR, true, hz ? ['theme', 'pad', 'bass'] : ['theme']);
  }
  function playSong() {
    if (play && play.kind === 'song') return stopPlay();
    if (st.notes.length < 2) return;
    const pl = planOf();
    const evs = [];
    const blocks = [];
    let bar = 0;
    pl.form.forEach((sid, fi) => {
      const sec = pl.sections.find((s) => s.sid === sid);
      const e = ENERGY[sid];
      const last = fi === pl.form.length - 1;
      blocks.push({ sid, from: bar * BAR, to: (bar + sec.bars) * BAR });
      chordEvents(evs, sec.chords, bar, sec.bars, e, last);
      for (let b = 0; b < sec.bars - (last ? 1 : 0); b++) {
        const s0 = (bar + b) * BAR;
        for (let p = 0; p < BAR; p += 2) {
          if (e >= 0.5 && (p === 0 || p === 8 || (e >= 0.9 && p === 10))) evs.push({ s: s0 + p, f: drum('bd', 0.8 * e + 0.2) });
          if (e >= 0.5 && (p === 4 || p === 12) && !(sid === 'pont' && b < sec.bars / 2)) evs.push({ s: s0 + p, f: drum('sd', 0.75 * e + 0.2) });
          if (e >= 0.5 || p % 4 === 0) evs.push({ s: s0 + p, f: drum('hh', p % 4 ? 0.35 : 0.55) });
        }
        if (b === 0 && e >= 1) evs.push({ s: s0, f: drum('cr', 0.6) });
      }
      T().melodyOf(sec, st.notes, st.bars, curKey()).forEach((n) => evs.push({ s: bar * BAR + n.step, f: (t, sd) => note('theme', n.midi, n.len * sd * 0.95, n.vel)(t) }));
      bar += sec.bars;
    });
    run('song', evs, bar * BAR, false, ['theme', 'pad', 'bass', 'bd', 'sd', 'hh', 'cr']).then((me) => me && (me.blocks = blocks));
    play.blocks = blocks;
  }

  /* ---------- jeu et enregistrement ---------- */
  const held = new Map(); // source → { midi, h, t, vel }
  let rec = null; // { t0, raf, on }
  const baseMidi = () => 60 + st.oct * 12;
  function noteOn(src, midi, vel = 0.8) {
    if (held.has(src)) noteOff(src);
    const c = ctx();
    if (c.state === 'suspended') c.resume();
    const hnd = SS.audio.liveNoteOn(track('theme'), midi, vel);
    held.set(src, { midi, h: hnd, t: c.currentTime, vel });
    markKey(midi, true);
  }
  function noteOff(src) {
    const x = held.get(src);
    if (!x) return;
    held.delete(src);
    const c = ctx();
    SS.audio.liveNoteOff(track('theme'), x.h);
    markKey(x.midi, false);
    if (!rec || !rec.on) return;
    const sd = 60 / st.tempo / 4;
    const start = (x.t - rec.t0) / sd;
    const total = st.bars * BAR;
    if (start < -st.quant / 2 || start >= total - st.quant / 2) return;
    const p = SS.live.place(Math.max(0, start), Math.max(0, (c.currentTime - rec.t0) / sd), st.quant, total);
    st.notes = st.notes.filter((n) => !(n.step === p.step && n.midi === x.midi));
    st.notes.push({ step: p.step, len: p.len, midi: x.midi, vel: Math.round(x.vel * 100) / 100 });
    drawRoll(rec.pos);
  }
  function clickAt(t, accent) {
    const c = ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = accent ? 1760 : 1175;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.3 : 0.18, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.06);
  }
  async function record() {
    if (rec) return endRec();
    stopPlay();
    const c = ctx();
    if (c.state === 'suspended') await c.resume();
    SS.audio.prepareTrack(track('theme')).catch(() => {});
    st.notes = [];
    st.alt = {};
    st.mel = {};
    view = null;
    const sd = 60 / st.tempo / 4;
    const total = st.bars * BAR;
    rec = { t0: c.currentTime + 0.15 + BAR * sd, on: false, pos: null, raf: 0 };
    // décompte d'une mesure puis le clic à chaque temps
    for (let b = -4; b < total / 4; b++) clickAt(rec.t0 + b * 4 * sd, b % 4 === 0);
    const tick = () => {
      if (!rec) return;
      const pos = (c.currentTime - rec.t0) / sd;
      const cnt = $('#tsCount');
      if (pos < 0) {
        cnt.hidden = false;
        cnt.textContent = String(Math.min(4, Math.floor((pos + BAR) / 4) + 1));
      } else {
        cnt.hidden = true;
        rec.on = true;
        rec.pos = pos;
      }
      if (pos >= total) return endRec();
      drawRoll(pos >= 0 ? pos : null);
      rec.raf = requestAnimationFrame(tick);
    };
    rec.raf = requestAnimationFrame(tick);
    updButtons();
  }
  function endRec() {
    if (!rec) return;
    cancelAnimationFrame(rec.raf);
    [...held.keys()].forEach(noteOff);
    rec = null;
    $('#tsCount').hidden = true;
    view = null;
    analyse(true);
    render();
  }
  function onKey(e) {
    if (!dlg || !dlg.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) playSong();
      return;
    }
    if (st.mode !== 'play') return;
    const n = new Map(SS.live.KEYMAP).get(e.code);
    if (n == null) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) noteOn('key:' + e.code, baseMidi() + n);
  }
  function onKeyUp(e) {
    if (held.has('key:' + e.code)) noteOff('key:' + e.code);
  }
  function onMidi(m) {
    if (!dlg || !dlg.open || !m) return;
    if (m.type === 'on') noteOn('midi:' + m.note, m.note, 0.35 + (m.vel / 127) * 0.6);
    else if (m.type === 'off') noteOff('midi:' + m.note);
  }
  let prevMidi = null;
  function midiStart(ask) {
    const M = SS.midiIn;
    if (!M || !M.supported()) return ($('#tsMidi').textContent = 'MIDI : non pris en charge par ce navigateur');
    const go = () =>
      M.start(onMidi).then((ok) => {
        const ins = ok ? M.inputs() : [];
        $('#tsMidi').textContent = ok ? (ins.length ? '🎹 ' + ins.join(', ') : 'Aucun clavier MIDI branché') : 'Accès MIDI refusé';
      });
    if (!prevMidi) prevMidi = M.handler();
    if (ask) go();
    else M.wasGranted().then((ok) => ok && dlg.open && go());
  }

  /* ---------- dessin ---------- */
  function range() {
    let lo = 60;
    let hi = 76;
    if (st.notes.length) {
      lo = Math.min(...st.notes.map((n) => n.midi)) - 2;
      hi = Math.max(...st.notes.map((n) => n.midi)) + 2;
    }
    if (hi - lo < 16) {
      lo = Math.round((hi + lo) / 2 - 8);
      hi = lo + 16;
    }
    // la vue ne bouge pas tant que les notes y tiennent (on écrit sans que la grille saute)
    const v = view;
    if (v && st.notes.every((n) => n.midi >= v.lo && n.midi <= v.hi)) return v;
    view = v ? { lo: Math.min(v.lo, lo), hi: Math.max(v.hi, hi) } : { lo, hi };
    return view;
  }
  let view = null;
  let geo = null;
  function drawRoll(pos = null) {
    if (!dlg) return;
    const svg = $('#tsRoll');
    const W = Math.round(svg.getBoundingClientRect().width) || 640;
    const { lo, hi } = range();
    const RH = Math.max(9, Math.min(14, Math.floor(230 / (hi - lo + 1))));
    const Hh = (hi - lo + 1) * RH;
    const LW = 38;
    const total = st.bars * BAR;
    const cw = (W - LW) / total;
    geo = { LW, cw, RH, hi };
    svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    svg.setAttribute('height', Hh);
    svg.style.height = `${Hh}px`;
    svg.textContent = '';
    const hz = st.harms[st.harm];
    const key = curKey();
    const inKey = st.notes.length >= 2 ? H().scale(key).map((d) => d.pc) : [];
    const cs = hz ? hz.bars.map((c) => T().chordOf(key, c)) : [];
    for (let m = lo; m <= hi; m++) {
      const y = (hi - m) * RH;
      const blk = [1, 3, 6, 8, 10].includes(m % 12);
      svg.append(svgEl('rect', { x: LW, y, width: W - LW, height: RH, class: blk ? 'ts-row blk' : 'ts-row' }));
      if (inKey.includes(m % 12)) svg.append(svgEl('rect', { x: LW, y, width: 3, height: RH, class: 'ts-inkey' }));
      cs.forEach((c, b) => c.pcs.includes(m % 12) && svg.append(svgEl('rect', { x: LW + b * BAR * cw, y, width: BAR * cw, height: RH, class: 'ts-ctone' })));
      if (m % 12 === 0 || (!blk && RH >= 12)) {
        const t = svgEl('text', { x: 4, y: y + RH - 2, class: m % 12 === 0 ? 'ts-lab c' : 'ts-lab' });
        t.textContent = SS.NOTE_NAMES_FR[m % 12] + (m % 12 === 0 ? Math.floor(m / 12) - 1 : '');
        svg.append(t);
      }
    }
    for (let s = 0; s <= total; s += 4) svg.append(svgEl('line', { x1: LW + s * cw, y1: 0, x2: LW + s * cw, y2: Hh, class: s % BAR ? 'ts-beat' : 'ts-bar' }));
    st.notes.forEach((n) => {
      const c = cs[Math.floor(n.step / BAR)];
      svg.append(svgEl('rect', { x: LW + n.step * cw + 1, y: (hi - n.midi) * RH + 1, width: Math.max(3, n.len * cw - 2), height: RH - 2, rx: 2, class: !c || c.pcs.includes(n.midi % 12) ? 'ts-note' : 'ts-note out' }));
    });
    if (pos != null) svg.append(svgEl('line', { x1: LW + pos * cw, y1: 0, x2: LW + pos * cw, y2: Hh, class: 'ts-head' }));
    if (!st.notes.length && !rec) {
      const t = svgEl('text', { x: (W + LW) / 2, y: Hh / 2 + 5, class: 'ts-empty' });
      t.textContent = st.mode === 'play' ? '● Enregistrer' : '＋';
      svg.append(t);
    }
    svg.classList.toggle('write', st.mode === 'write');
    const lane = $('#tsLane');
    lane.style.gridTemplateColumns = `${LW}px repeat(${st.bars}, 1fr)`;
    lane.replaceChildren(h('span'), ...Array.from({ length: st.bars }, (_, b) => h('span', {}, cs[b] ? cs[b].name : '')));
  }
  function rollClick(e) {
    if (st.mode !== 'write' || !geo) return;
    const svg = e.currentTarget;
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const x = ((e.clientX - r.left) * vb.width) / r.width;
    const y = ((e.clientY - r.top) * vb.height) / r.height;
    if (x < geo.LW) return;
    const step = Math.floor((x - geo.LW) / geo.cw);
    const midi = geo.hi - Math.floor(y / geo.RH);
    const hit = st.notes.find((n) => n.midi === midi && step >= n.step && step < n.step + n.len);
    if (hit) st.notes = st.notes.filter((n) => n !== hit);
    else {
      const s = Math.floor(step / 2) * 2;
      const len = Math.min(st.len, st.bars * BAR - s);
      st.notes = st.notes.filter((n) => !(n.midi === midi && n.step < s + len && n.step + n.len > s));
      st.notes.push({ step: s, len, midi });
      SS.audio.preview(track('theme'), midi, 0.3).catch(() => {});
    }
    analyse(true);
    render();
  }
  function drawKeyboard() {
    const kb = $('#tsKb');
    const base = baseMidi();
    const code = new Map(SS.live.KEYMAP.map(([c, n]) => [n, c]));
    const top = Math.min(28, Math.max(...SS.live.KEYMAP.map((x) => x[1])));
    const blk = (m) => [1, 3, 6, 8, 10].includes(m % 12);
    const whites = [];
    for (let i = 0; i <= top; i++) if (!blk(base + i)) whites.push(i);
    const ww = 100 / whites.length;
    const keys = [];
    whites.forEach((i, wi) => {
      const m = base + i;
      keys.push(h('span', { class: 'ts-w', 'data-m': m, style: `left:${wi * ww}%;width:${ww}%` }, m % 12 === 0 ? h('small', {}, `Do${Math.floor(m / 12) - 1}`) : null, SS.live.AZERTY[code.get(i)] || ''));
    });
    for (let i = 0; i <= top; i++) {
      const m = base + i;
      if (!blk(m)) continue;
      const wi = whites.filter((x) => x < i).length;
      keys.push(h('span', { class: 'ts-b', 'data-m': m, style: `left:${(wi - 0.3) * ww}%;width:${ww * 0.6}%` }, SS.live.AZERTY[code.get(i)] || ''));
    }
    kb.replaceChildren(...keys);
    $('#tsOct').textContent = `Octave ${Math.floor(base / 12) - 1}`;
  }
  function markKey(m, on) {
    const k = dlg && dlg.querySelector(`#tsKb [data-m="${m}"]`);
    if (k) k.classList.toggle('down', on);
  }
  const seg = (items, cur, onPick, label) =>
    h('div', { class: 'segmented ts-seg', role: 'group', 'aria-label': label }, ...items.map(([v, txt, title]) => h('button', { type: 'button', class: v === cur ? 'active' : '', title: title || null, onclick: () => onPick(v) }, txt)));

  function drawLeft() {
    const playRow = h(
      'div',
      { class: 'ts-row-ctl' },
      h('button', { type: 'button', class: 'btn ts-rec', id: 'tsRec', onclick: record }, '● Enregistrer'),
      h('button', { type: 'button', class: 'btn', id: 'tsListen', onclick: () => playTheme(false) }, '▶ Écouter'),
      seg(QUANTS, st.quant, (v) => ((st.quant = v), drawLeft()), 'Calage'),
      SS.helpTip('Les notes jouées sont calées sur la double croche (♬), la croche (♪) ou la noire (♩).', 'Calage'),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn btn-small', onclick: () => midiStart(true) }, 'Clavier MIDI')
    );
    const writeRow = h(
      'div',
      { class: 'ts-row-ctl' },
      h('span', { class: 'ts-lbl' }, 'Durée'),
      seg(LENS, st.len, (v) => ((st.len = v), drawLeft()), 'Durée'),
      h('button', { type: 'button', class: 'btn', id: 'tsListen', onclick: () => playTheme(false) }, '▶ Écouter'),
      h('span', { class: 'spacer' })
    );
    const ex = h(
      'select',
      { 'aria-label': 'Exemple', onchange: (e) => e.target.value && useExample(e.target.value) },
      h('option', { value: '' }, 'Exemple…'),
      ...T().EXAMPLES.map((x) => h('option', { value: x.id }, x.label))
    );
    $('#tsLeftCtl').replaceChildren(
      h(
        'div',
        { class: 'ts-row-ctl' },
        seg([['play', 'Jouer'], ['write', 'Écrire']], st.mode, (v) => ((st.mode = v), drawLeft(), drawRoll()), 'Jouer ou écrire'),
        SS.helpTip('Jouer : clavier d’ordinateur (W S X D C… et A Z E R T…), clavier MIDI ou petit clavier, avec une mesure de décompte et le clic. Écrire : clique dans la grille pour poser une note, clique sur une note pour la retirer.', 'Ton thème'),
        h('span', { class: 'spacer' }),
        h('span', { class: 'ts-lbl' }, 'Tempo'),
        h('button', { type: 'button', class: 'btn btn-icon', 'aria-label': 'Plus lent', onclick: () => setTempo(st.tempo - 2) }, '−'),
        h('input', { type: 'number', class: 'ts-tempo', min: 40, max: 220, value: st.tempo, 'aria-label': 'Tempo', onchange: (e) => setTempo(+e.target.value) }),
        h('button', { type: 'button', class: 'btn btn-icon', 'aria-label': 'Plus rapide', onclick: () => setTempo(st.tempo + 2) }, '＋'),
        seg(T().BARS.map((b) => [b, `${b} mes.`]), st.bars, (v) => ((st.bars = v), analyse(true), render()), 'Longueur du thème')
      ),
      st.mode === 'play' ? playRow : writeRow,
      h('div', { class: 'ts-row-ctl' }, ex, h('button', { type: 'button', class: 'btn btn-small', onclick: clear }, 'Effacer'), h('span', { class: 'spacer' }), h('span', { class: 'ts-midi', id: 'tsMidi' }, (dlg.querySelector('#tsMidi') || {}).textContent || ''))
    );
    updButtons();
  }
  function drawRight() {
    const key = curKey();
    const chips = st.keys.length
      ? st.keys.map((k, i) => h('button', { type: 'button', class: 'ts-chip' + (i === st.key ? ' on' : ''), title: k.why, onclick: () => ((st.key = i), (st.harm = 0), analyse(false), render()) }, h('b', {}, H().label(k.key)), ` ${k.pct} %`))
      : [h('span', { class: 'ts-muted' }, '—')];
    const hzs = st.harms.length
      ? st.harms.map((p, i) =>
          h(
            'div',
            { class: 'ts-hz' + (i === st.harm ? ' on' : ''), role: 'button', tabindex: 0, title: p.why.join(' '), onclick: () => ((st.harm = i), render()) },
            h('span', { class: 'ts-hz-t' }, p.title),
            h('span', { class: 'ts-hz-c' }, h('b', {}, p.names.join(' | ')), h('small', {}, p.numerals.join(' · '))),
            h('span', { class: 'ts-meter', title: `${Math.round(p.fit * 100)} % du thème dans les accords` }, h('i', { style: `width:${Math.round(p.fit * 100)}%` })),
            h('button', { type: 'button', class: 'btn btn-icon', 'aria-label': `Écouter ${p.title}`, onclick: (e) => (e.stopPropagation(), (st.harm = i), render(), playTheme(true)) }, '▶')
          )
        )
      : [h('span', { class: 'ts-muted' }, st.notes.length ? 'Il faut au moins deux notes.' : '—')];
    $('#tsKeys').replaceChildren(...chips);
    $('#tsHz').replaceChildren(...hzs);

    const styleSel = h('select', { 'aria-label': 'Style', onchange: (e) => (setStyle(e.target.value), render()) }, ...styles().map((s) => h('option', { value: s.id, selected: s.id === st.style }, s.label)));
    const inspSel = h('select', { class: 'ts-insp', 'aria-label': 'Inspiration', onchange: (e) => (setStyle(st.style, e.target.value), render()) }, ...inspirations(st.style).map((p) => h('option', { value: p.id, selected: p.id === st.preset }, p.song + (p.artist ? ` · ${p.artist}` : ''))));
    const sndSel = h('select', { 'aria-label': 'Son du thème', onchange: (e) => ((st.sound = e.target.value), stopPlay()) }, ...SOUNDS.map(([v, l]) => h('option', { value: v, selected: v === st.sound }, l)));
    $('#tsSong').replaceChildren(
      h('div', { class: 'ts-row-ctl' }, h('span', { class: 'ts-lbl' }, 'Style'), styleSel, inspSel),
      h(
        'div',
        { class: 'ts-row-ctl' },
        h('span', { class: 'ts-lbl' }, 'Le thème est'),
        seg([['couplet', 'Couplet'], ['refrain', 'Refrain']], st.at, (v) => ((st.at = v), (st.alt = {}), (st.mel = {}), render()), 'Scène du thème'),
        SS.helpTip('La scène où ton thème est joué tel quel. Les autres scènes reçoivent des accords qui contrastent ; la mélodie ♪ des autres scènes reprend le rythme de ton thème sur leurs accords.', 'Le thème est'),
        h('span', { class: 'spacer' }),
        h('span', { class: 'ts-lbl' }, 'Joué par'),
        sndSel
      ),
      h('div', { class: 'ts-sub' }, h('span', { class: 'ts-lbl' }, 'Scènes et accords'), SS.helpTip('↻ propose d’autres accords pour une scène. ♪ : la scène a une mélodie (orange : ton thème ; vert : une variante sur son rythme). Tout se change ensuite dans l’assistant.', 'Scènes et accords')),
      h('div', { class: 'ts-scenes' }, ...scenes(key))
    );
  }
  const SRC = { theme: 'ton thème harmonisé', intro: 'accords du thème, sans mélodie', outro: 'accords du thème, finit sur la tonique', pont: 'pour contraster', other: '' };
  function scenes() {
    const pl = planOf();
    return pl.sections.map((s) => {
      const src = s.src === 'other' ? (st.at === 'refrain' ? 'prépare le refrain' : 'monte après le thème') : SRC[s.src];
      const mel = s.mel === 'theme' ? h('span', { class: 'ts-mel theme', title: 'Ton thème' }, '♪ thème') : h('button', { type: 'button', class: 'ts-mel' + (s.mel ? ' on' : ''), title: s.mel ? 'Variante du thème : cliquer pour la retirer' : 'Ajouter une variante du thème', onclick: () => ((st.mel[s.sid] = !s.mel), render()) }, '♪');
      return h(
        'div',
        { class: 'ts-sc', 'data-sid': s.sid },
        h('i', { style: `background:${SC_COLOR[s.sid]}` }),
        h('span', { class: 'ts-sc-n' }, h('b', {}, s.name), h('small', {}, `${s.bars} mes.`)),
        h('span', { class: 'ts-sc-c' }, h('b', {}, s.names.slice(0, 8).join(' ')), h('small', {}, src)),
        mel,
        h('button', { type: 'button', class: 'btn btn-icon', title: 'Autres accords', 'aria-label': `Autres accords : ${s.name}`, disabled: !s.alts, onclick: () => ((st.alt[s.sid] = (st.alt[s.sid] || 0) + 1), render()) }, '↻')
      );
    });
  }
  function drawFrise(pos = null) {
    if (!dlg) return;
    const pl = planOf();
    const total = pl.form.reduce((s, sid) => s + pl.sections.find((x) => x.sid === sid).bars, 0);
    const f = $('#tsFrise');
    f.replaceChildren(
      ...pl.form.map((sid) => {
        const s = pl.sections.find((x) => x.sid === sid);
        return h('span', { style: `flex:${s.bars};background:${SC_COLOR[sid]}` }, s.name);
      }),
      ...(pos != null ? [h('em', { style: `left:${Math.min(100, (pos / (total * BAR)) * 100)}%` })] : [])
    );
  }
  function updButtons() {
    if (!dlg) return;
    const r = $('#tsRec');
    if (r) {
      r.textContent = rec ? '■ Fin' : '● Enregistrer';
      r.classList.toggle('on', !!rec);
    }
    const l = $('#tsListen');
    if (l) l.textContent = play && play.kind === 'theme' ? '■ Arrêter' : '▶ Écouter';
    $('#tsSongBtn').textContent = play && play.kind === 'song' ? '■ Arrêter' : '▶ Écouter la chanson';
    $('#tsSongBtn').disabled = st.notes.length < 2;
    $('#tsCreate').disabled = st.notes.length < 2 || !st.harms.length;
  }
  function render() {
    if (!dlg) return;
    drawLeft();
    drawRoll();
    drawRight();
    drawFrise();
    $('#tsMsg').textContent = st.msg;
  }

  /* ---------- actions ---------- */
  function setTempo(v) {
    if (!Number.isFinite(v)) return;
    st.tempo = Math.max(40, Math.min(220, Math.round(v)));
    stopPlay();
    drawLeft();
  }
  function useExample(id) {
    const x = T().EXAMPLES.find((e) => e.id === id);
    if (!x) return;
    stopPlay();
    st.tempo = x.tempo;
    st.bars = x.bars;
    st.notes = x.notes.map((n) => ({ ...n }));
    st.alt = {};
    st.mel = {};
    st.keys = [];
    view = null;
    analyse(true);
    render();
  }
  function clear() {
    stopPlay();
    view = null;
    st.notes = [];
    analyse(true);
    render();
  }

  /** Règle l'assistant d'après le thème : style, tempo, tonalité, scènes, arrangement, accords, musicien « Thème ». */
  function apply() {
    const W = SS.band.claude;
    if (st.notes.length < 2 || !st.harms.length) throw new Error('Il faut un thème d’au moins deux notes');
    const key = curKey();
    const pl = planOf();
    W.porte('create');
    W.style(st.style, st.preset);
    W.tempo(st.tempo);
    W.tonalite(key);
    // chaque scène prend une section de l'inspiration (copiée si elle sert déjà), renommée
    const FALL = SS.emotionSongPanel.FALL;
    const base = W.etat().scenes.map((s) => s.id);
    const used = new Set();
    const map = {};
    pl.sections.forEach((s) => {
      const cands = [...(FALL[s.type] || [s.type]), ...base];
      const free = cands.find((id) => base.includes(id) && !used.has(id));
      const id = free || W.scene(cands.find((x) => base.includes(x)), { dupliquer: true });
      used.add(id);
      map[s.sid] = id;
    });
    base.filter((id) => !used.has(id)).forEach((id) => W.scene(id, { supprimer: true }));
    pl.sections.forEach((s) => W.scene(map[s.sid], { nom: s.name, mesures: s.bars }));
    const blocs = [];
    pl.form.forEach((sid) => {
      const last = blocs[blocs.length - 1];
      if (last && last.scene === map[sid]) last.fois++;
      else blocs.push({ scene: map[sid], fois: 1 });
    });
    W.structure(blocs);
    pl.sections.forEach((s) => W.accords(map[s.sid], s.chords.map((c) => [c])));
    // les mélodies de l'inspiration se taisent : le thème chante seul
    (W.etat().musiciens || []).filter((m) => m.type === 'melody').forEach((m) => {
      try {
        W.jeu(m.id, '*', { joue: false });
      } catch (e) {
        /* musicien sans réglage par scène */
      }
    });
    const mu = W.ajouter('melody', st.sound, 'Thème');
    pl.sections.forEach((s) => {
      const notes = T().melodyOf(s, st.notes, st.bars, key);
      if (notes.length) W.ecrireMelodie(mu.id, map[s.sid], notes.map((n) => ({ pas: n.step, dur: n.len, midi: n.midi, vel: n.vel })), s.mel === 'theme' ? 'ton thème' : 'variante de ton thème');
      else W.jeu(mu.id, map[s.sid], { joue: false });
    });
    try {
      W.etapeInstrument(mu.id);
    } catch (e) {
      /* l'étape s'ouvrira au prochain clic */
    }
    return { map, musicien: mu.id };
  }

  /* ---------- tuile et fenêtre ---------- */
  function card() {
    return h(
      'button',
      { type: 'button', class: 'bsty bsty-emo bsty-theme', title: 'Joue ou écris une mélodie : tonalité, accords, scènes et groupe se construisent autour', onclick: open },
      tileArt(),
      h(
        'span',
        { class: 'bsty-body' },
        h('span', { class: 'bsty-name' }, '♪ D’après un thème'),
        h('span', { class: 'bsty-desc' }, 'Joue ou écris une mélodie : la chanson se construit autour.'),
        h('dl', { class: 'bsty-list' }, h('dt', {}, 'Départ'), h('dd', {}, 'Ton thème, 4 ou 8 mesures'), h('dt', {}, 'Déduit'), h('dd', {}, 'Tonalité, accords, scènes, groupe'))
      )
    );
  }
  /** Image de la tuile : une mélodie sur ses accords. */
  function tileArt() {
    const svg = svgEl('svg', { class: 'bsty-art ts-art', viewBox: '0 0 300 110', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
    [[30, 62, 28], [62, 54, 14], [80, 46, 28], [112, 54, 14], [130, 38, 44], [180, 46, 14], [198, 54, 28], [230, 62, 40]].forEach(([x, y, w]) => svg.append(svgEl('rect', { x, y, width: w, height: 7, rx: 2, class: 'ts-art-n' })));
    [[30, 70], [104, 70], [178, 46], [228, 42]].forEach(([x, w]) => svg.append(svgEl('rect', { x, y: 80, width: w, height: 14, rx: 3, class: 'ts-art-c' })));
    return svg;
  }
  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'ts-dialog';
    dlg.setAttribute('aria-labelledby', 'tsTitle');
    dlg.innerHTML = `<div class="sc-head">
        <h2 id="tsTitle">♪ D’après un thème<span id="tsHelp"></span></h2>
        <button type="button" id="tsClose" class="sc-x" aria-label="Fermer">×</button>
      </div>
      <div class="ts-body">
        <div class="ts-col">
          <div id="tsLeftCtl"></div>
          <div class="ts-rollwrap"><svg id="tsRoll" class="ts-roll"></svg><div id="tsLane" class="ts-lane"></div><div id="tsCount" class="ts-count" hidden></div></div>
          <div id="tsKb" class="ts-kb"></div>
          <div class="ts-row-ctl"><button type="button" class="btn btn-icon" id="tsOctDown" aria-label="Octave plus grave">−</button><span id="tsOct" class="ts-muted"></span><button type="button" class="btn btn-icon" id="tsOctUp" aria-label="Octave plus aiguë">＋</button></div>
        </div>
        <div class="ts-right">
          <div class="ts-col">
            <div class="ts-sub"><span class="ts-lbl">Tonalité</span><span id="tsHelpKey"></span></div>
            <div id="tsKeys" class="ts-chips"></div>
            <div class="ts-sub"><span class="ts-lbl">Accords du thème</span><span id="tsHelpHz"></span></div>
            <div id="tsHz"></div>
          </div>
          <div class="ts-col" id="tsSong"></div>
        </div>
      </div>
      <div class="dlg-footer sc-foot">
        <button type="button" id="tsSongBtn" class="btn">▶ Écouter la chanson</button>
        <div id="tsFrise" class="ts-frise"></div>
        <span class="es-msg" id="tsMsg" aria-live="polite"></span>
        <button type="button" id="tsCancel" class="btn">Annuler</button>
        <button type="button" id="tsCreate" class="btn btn-accent">Créer cette chanson</button>
      </div>`;
    document.body.append(dlg);
    $('#tsHelp').append(SS.helpTip('Joue ou écris ton thème. StepSeq en déduit la tonalité et les accords, puis construit la chanson dans le style choisi : scènes, accords, groupe, et un musicien « Thème » qui joue tes notes. Rien ne change avant « Créer cette chanson ».', 'D’après un thème'));
    $('#tsHelpKey').append(SS.helpTip('Les trois tonalités qui collent le mieux aux notes du thème (durée des notes, dernière note). Clique pour en changer : les accords suivent.', 'Tonalité'));
    $('#tsHelpHz').append(SS.helpTip('Trois harmonisations du thème, un accord par mesure. La barre verte dit quelle part du thème tombe dans les accords. ▶ joue le thème avec ces accords.', 'Accords du thème'));
    $('#tsClose').addEventListener('click', close);
    $('#tsCancel').addEventListener('click', close);
    $('#tsSongBtn').addEventListener('click', playSong);
    $('#tsFrise').addEventListener('click', playSong);
    $('#tsRoll').addEventListener('mousedown', rollClick);
    $('#tsOctDown').addEventListener('click', () => ((st.oct = Math.max(-2, st.oct - 1)), drawKeyboard()));
    $('#tsOctUp').addEventListener('click', () => ((st.oct = Math.min(2, st.oct + 1)), drawKeyboard()));
    $('#tsKb').addEventListener('pointerdown', (e) => {
      const m = +(e.target.closest('[data-m]') || {}).dataset?.m;
      if (!m) return;
      noteOn('mouse', m);
      const up = () => (noteOff('mouse'), removeEventListener('pointerup', up));
      addEventListener('pointerup', up);
    });
    $('#tsCreate').addEventListener('click', () => {
      try {
        apply();
        close();
      } catch (e) {
        st.msg = e.message;
        $('#tsMsg').textContent = st.msg;
      }
    });
    dlg.addEventListener('keydown', onKey);
    dlg.addEventListener('keyup', onKeyUp);
    dlg.addEventListener('close', () => {
      stopPlay();
      if (rec) endRec();
      [...held.keys()].forEach(noteOff);
      if (SS.midiIn && SS.midiIn.granted() && SS.midiIn.handler() === onMidi) SS.midiIn.start(prevMidi || (() => {}));
      prevMidi = null;
    });
    new ResizeObserver(() => dlg.open && drawRoll()).observe($('#tsRoll'));
  }
  function open() {
    if (!dlg) build();
    if (!st.style) {
      // le style de l'assistant s'il en a un, sinon Pop-rock
      let cur = null;
      try {
        cur = SS.band.claude.etat();
      } catch (e) {
        /* assistant pas encore prêt */
      }
      setStyle(cur && cur.style, cur && cur.inspiration && cur.inspiration.id);
    }
    st.msg = '';
    analyse(false);
    if (!dlg.open) dlg.showModal();
    drawKeyboard();
    render();
    midiStart(false);
  }
  function close() {
    stopPlay();
    if (dlg && dlg.open) dlg.close();
  }

  /* ---------- pour Claude (StepSeq.assistantTheme) ---------- */
  /** o : { notes: [{ step, len, midi }], bars, tempo, style, preset, at, sound, key (index), harm (index), alt, mel } */
  function load(o = {}) {
    if (o.bars) st.bars = T().BARS.includes(+o.bars) ? +o.bars : 4;
    if (o.notes) st.notes = [];
    if (o.style || o.preset) setStyle(o.style || st.style, o.preset); // sans notes : le tempo suit l'inspiration
    else if (!st.style) setStyle('pop');
    if (o.notes) st.notes = o.notes.map((n) => ({ ...n }));
    if (o.tempo) st.tempo = Math.max(40, Math.min(220, Math.round(+o.tempo)));
    if (o.at) st.at = o.at === 'couplet' ? 'couplet' : 'refrain';
    if (o.sound) st.sound = o.sound;
    if (o.alt) st.alt = { ...o.alt };
    if (o.mel) st.mel = { ...o.mel };
    st.keys = [];
    analyse(true);
    if (o.key != null) st.key = Math.max(0, Math.min(st.keys.length - 1, +o.key || 0));
    analyse(false);
    if (o.harm != null) st.harm = Math.max(0, Math.min(st.harms.length - 1, +o.harm || 0));
    if (dlg && dlg.open) render();
  }
  const summary = () => {
    const pl = planOf();
    return {
      tempo: st.tempo,
      style: st.style,
      inspiration: st.preset,
      tonalites: st.keys.map((k, i) => ({ tonalite: H().label(k.key), pct: k.pct, choisie: i === st.key })),
      harmonisations: st.harms.map((p, i) => ({ titre: p.title, accords: p.names.join(' '), degres: p.numerals.join(' '), dansLesAccords: `${Math.round(p.fit * 100)} %`, choisie: i === st.harm })),
      scenes: pl.sections.map((s) => ({ scene: s.name, mesures: s.bars, accords: s.names.join(' '), melodie: s.mel === 'theme' ? 'thème' : s.mel ? 'variante' : 'aucune' })),
      forme: pl.form.map((sid) => pl.sections.find((s) => s.sid === sid).name).join(' → '),
    };
  };
  const claude = {
    proposer: (o) => (load(o), summary()),
    appliquer: (o) => {
      load(o);
      const r = apply();
      return { ...summary(), ...r };
    },
  };

  return { card, open, close, claude, SOUNDS, _state: st };
})();
