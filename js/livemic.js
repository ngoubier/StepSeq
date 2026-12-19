/*
 * Source « Micro » du mode Jouer (maquette validée : maquettes/maquette-micro-direct.html, 2026-12-19).
 * On chante, on siffle ou on joue devant l'ordinateur : la note (mode Notes) ou l'accord (mode Accords) est reconnu en
 * direct (js/micpitch.js, capture js/micin.js).
 *   Notes   : la note entendue passe par la même porte que le clavier (SS.live.noteOn / noteOff, source « mic ») :
 *             touche allumée, enregistrée comme au clavier MIDI ; on l'entend avec le son de la piste seulement si
 *             « Entendre la piste » est coché (sinon le micro réentendrait le haut-parleur). Aiguille de justesse.
 *   Accords : l'accord entendu s'affiche en grand ; en enregistrement, chaque mesure (ou demi-mesure) reçoit l'accord
 *             le plus entendu dans la piste Accords de la scène.
 *   Tonalité entendue : après quelques notes ou accords, trois propositions ; un clic la donne à la scène.
 * Sorti de js/live.js : SS.liveMic(ctx) reçoit { noteOn, noteOff, posNow, project, changed, isRec, wrote, toast } et
 * rend { row(), bar(), sync(), start(), stop(), set(), state() }.
 */
window.SS = window.SS || {};
SS.liveMic = (ctx) => {
  const MP = () => SS.micPitch;
  const PREFS = 'stepseq.livemic';
  const s = { on: false, mode: 'notes', sound: false, gate: 0.012, unit: 'bar' };
  try {
    Object.assign(s, JSON.parse(localStorage.getItem(PREFS) || '{}'), { on: false });
  } catch (e) {
    /* stockage indisponible */
  }
  const save = () => {
    try {
      const { mode, sound, gate, unit } = s;
      localStorage.setItem(PREFS, JSON.stringify({ mode, sound, gate, unit }));
    } catch (e) {
      /* ignore */
    }
  };
  let unlisten = null, trk = null;
  let fol = null; // suivi d'accord (SS.micPitch.chordFollower)
  let shown = null;
  let heard = []; // notes entendues pour la tonalité : [{ midi, len }]
  let noteAt = 0, chordAt = 0;
  let keys = [], keysAt = 0;
  let votes = null; // { idx, map: sym -> { c, w } }
  const $ = (q) => document.querySelector(q);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c != null && el.append(c.nodeType ? c : document.createTextNode(String(c))));
    return el;
  };

  /* ---------- Micro ouvert / fermé ---------- */
  async function start() {
    if (s.on || !SS.micIn || !SS.micIn.supported()) return;
    try {
      unlisten = await SS.micIn.listen(onFrame);
      s.on = true;
      reset();
    } catch (e) {
      ctx.toast('Micro refusé ou introuvable : autorise le micro pour ce site (icône à gauche de l’adresse).', 5000);
    }
    sync();
  }
  function stop() {
    if (unlisten) unlisten();
    unlisten = null;
    if (trk && trk.note != null) ctx.noteOff('mic');
    s.on = false;
    votes = null;
    sync();
  }
  function reset() {
    trk = MP().tracker({ sr: 48000, gate: s.gate, low: 28, high: 96 });
    fol = MP().chordFollower({ gate: s.gate });
    shown = null;
    heard = [];
    keys = [];
    votes = null;
  }

  /* ---------- Trame par trame ---------- */
  function onFrame(f) {
    if (!s.on) return;
    if (!trk || trk.sr !== f.sr) trk = Object.assign(MP().tracker({ sr: f.sr, gate: s.gate, low: 28, high: 96 }), { sr: f.sr });
    const lvl = $('#kbMicLevel b');
    const level = MP().rms(f.time);
    if (lvl) lvl.style.width = Math.min(100, Math.round(Math.sqrt(level) * 220)) + '%';
    if (s.mode === 'notes') notesFrame(f);
    else chordsFrame(f, level);
    const now = performance.now();
    if (now - keysAt > 1200) {
      keysAt = now;
      const enough = s.mode === 'notes' ? heard.length >= 6 : heard.length >= 9;
      const k = enough ? MP().keys(heard.slice(-80)) : [];
      if (JSON.stringify(k.map((x) => x.key)) !== JSON.stringify(keys.map((x) => x.key))) {
        keys = k;
        paintKeys();
      }
    }
  }
  function notesFrame(f) {
    const r = trk.push(f.time);
    const now = performance.now();
    if (r.off) {
      const prev = trk.last;
      if (prev != null) heard.push({ midi: prev, len: Math.max(0.05, (now - noteAt) / 1000) });
      ctx.noteOff('mic');
    }
    if (r.on) {
      trk.last = r.on.midi;
      noteAt = now;
      ctx.noteOn('mic', r.on.midi, r.on.vel, { silent: !s.sound });
    }
    const read = $('#kbMicRead');
    if (!read) return;
    if (trk.note == null) {
      read.querySelector('.nm').textContent = '—';
      read.querySelector('.cents').textContent = '';
      read.querySelector('.needle i').style.left = '50%';
      read.classList.add('idle');
    } else {
      const c = r.midi === trk.note ? r.cents : 0;
      read.classList.remove('idle');
      read.querySelector('.nm').textContent = SS.noteNameFr(trk.note);
      read.querySelector('.cents').textContent = `${c > 0 ? '+' : ''}${c} c`;
      read.querySelector('.needle i').style.left = `${50 + c}%`;
      read.classList.toggle('ok', Math.abs(c) <= 10);
    }
  }
  function chordsFrame(f, level) {
    if (!fol) fol = MP().chordFollower({ gate: s.gate });
    const r = fol.push(f.mag, f.sr, f.n, level);
    const c = r.chord;
    const now = performance.now();
    if (r.changed) {
      if (shown) heard.push(...chordTones(shown, (now - chordAt) / 1000));
      shown = fol.shown;
      chordAt = now;
      paintChord();
    }
    // enregistrement : chaque mesure (ou demi-mesure) garde l'accord le plus entendu
    const pos = ctx.isRec() ? ctx.posNow() : null;
    if (pos == null || pos < 0) {
      votes = null;
      return;
    }
    const p = ctx.project();
    const unit = s.unit === 'half' ? SS.stepsPerBar(p) / 2 : SS.stepsPerBar(p);
    const idx = Math.floor(pos / unit);
    if (votes && votes.idx !== idx) writeChord(votes, unit);
    if (!votes || votes.idx !== idx) votes = { idx, map: new Map() };
    if (c && r.steady >= 2) {
      const v = votes.map.get(c.sym) || { c, w: 0 };
      v.w += c.score;
      votes.map.set(c.sym, v);
    }
  }
  const chordTones = (c, len) => {
    const iv = { maj: [0, 4, 7], min: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] }[c.type] || [0, 4, 7];
    return iv.map((i, k) => ({ midi: 48 + ((c.rootPc + i) % 12) + (k ? 12 : 0), len: Math.max(0.05, len) * (k ? 1 : 2) }));
  };

  /** L'accord le plus entendu d'une mesure va dans la piste Accords de la scène, à sa place dans la boucle. */
  function writeChord(v, unit) {
    const best = [...v.map.values()].sort((a, z) => z.w - a.w)[0];
    if (!best) return;
    const p = ctx.project();
    const sc = SS.currentScene(p);
    if (!sc) return;
    let key = SS.sceneKey(p);
    if (!key) {
      // scène sans tonalité : la tonalité entendue, sinon celle du premier accord
      const mode = best.c.type === 'min' || best.c.type === 'm7' ? 'minor' : 'major';
      key = keys[0] ? keys[0].key : { tonic: SS.TONIC_NAMES[mode][best.c.rootPc], mode };
      sc.key = { ...key };
    }
    const gc = SS.harmony.toGridChord(key, { rootPc: best.c.rootPc, type: best.c.type });
    if (!gc) return;
    const n = SS.totalSteps(p);
    const step = (v.idx * unit) % n;
    const bass = (best.c.bassPc - best.c.rootPc + 12) % 12;
    SS.gridPut(SS.sceneGrid(sc), { step, len: Math.min(unit, n - step), degree: gc.degree, type: gc.type, acc: gc.acc || 0, ...(bass ? { bass } : {}) });
    ctx.wrote();
    if (SS.ui && SS.ui.renderChordLane) SS.ui.renderChordLane();
    const lane = $('#kbMicLane');
    if (lane) {
      lane.append(h('span', { class: 'new', text: best.c.sym }));
      while (lane.children.length > 8) lane.firstChild.remove();
    }
  }

  /* ---------- Tonalité entendue ---------- */
  function pickKey(k) {
    const p = ctx.project();
    const sc = SS.currentScene(p);
    if (!sc) return;
    sc.key = { ...k.key };
    ctx.changed();
    ctx.toast(`Tonalité de la scène : ${SS.harmony.label(k.key)} (Ctrl+Z pour revenir).`, 2600);
    paintKeys();
  }
  function paintKeys() {
    const box = $('#kbMicKeys');
    if (!box) return;
    const cur = ctx.project() ? SS.sceneKey(ctx.project()) : null;
    box.replaceChildren(
      ...(keys.length
        ? [h('span', { class: 'kb-mic-klabel', text: 'Tonalité entendue' }),
          ...keys.map((k, i) => h('button', { type: 'button', class: 'kb-mic-key' + (i === 0 ? ' top' : '') + (cur && cur.tonic === k.key.tonic && cur.mode === k.key.mode ? ' on' : ''), title: k.why, onclick: () => pickKey(k) }, SS.harmony.label(k.key), h('small', { text: ` ${k.pct} %` })))]
        : [])
    );
  }
  function paintChord() {
    const el = $('#kbMicChord');
    if (!el) return;
    el.querySelector('b').textContent = shown ? shown.sym : '—';
    const hist = el.querySelector('.hist');
    if (shown) {
      hist.prepend(h('span', { text: shown.sym }));
      while (hist.children.length > 4) hist.lastChild.remove();
    }
  }

  /* ---------- Affichage ---------- */
  const seg = (id, items, value, set) =>
    h('div', { class: 'kb-seg', id, role: 'group' }, items.map(([v, label]) => h('button', { type: 'button', 'data-v': v, class: v === value ? 'on' : null, onclick: () => set(v) }, label)));

  /** Ligne « Micro » de la colonne Sources. */
  function row() {
    if (!SS.micIn || !SS.micIn.supported()) return null;
    return h('div', { class: 'kb-mic', id: 'kbMic' },
      h('div', { class: 'kb-midi' },
        h('button', { type: 'button', id: 'kbMicBtn', class: 'kb-midibtn', 'aria-pressed': 'false', onclick: () => (s.on ? stop() : start()) },
          h('i', { class: 'kb-led off' }), h('span', { class: 'nm', text: '🎤 Micro' }), h('span', { class: 'sub', text: 'Écouter' })),
        SS.helpTip('Chantez, sifflez ou jouez devant l’ordinateur. Notes : la note entendue joue sur la piste armée et s’enregistre comme au clavier ; l’aiguille dit si c’est juste. Accords : grattez la guitare ou plaquez un accord ; en enregistrement, chaque mesure reçoit l’accord entendu dans la piste Accords. Après quelques notes, StepSeq propose la tonalité entendue. Le micro n’est ni envoyé sur internet ni joué dans les haut-parleurs. Métronome : au casque, sinon le micro l’entend aussi.', 'Micro')),
      h('div', { class: 'kb-mic-opts', id: 'kbMicOpts' },
        seg('kbMicMode', [['notes', 'Notes'], ['chords', 'Accords']], s.mode, (v) => {
          if (trk && trk.note != null) ctx.noteOff('mic');
          s.mode = v;
          save();
          reset();
          sync();
        }),
        h('div', { class: 'kb-mic-level', id: 'kbMicLevel', title: 'Niveau du micro' }, h('b')),
        h('label', { class: 'kb-mic-gate' }, 'Sensibilité', h('input', { type: 'range', id: 'kbMicGate', min: 1, max: 60, value: Math.round(61 - s.gate * 1000), 'aria-label': 'Sensibilité du micro', oninput: (e) => {
          s.gate = (61 - +e.target.value) / 1000;
          if (trk) trk.setGate(s.gate);
          if (fol) fol.setGate(s.gate);
          save();
        } })),
        h('label', { class: 'kb-check kb-mic-notes' }, h('input', { type: 'checkbox', id: 'kbMicSound', checked: s.sound, onchange: (e) => { s.sound = e.target.checked; save(); } }), 'Entendre la piste'),
        h('div', { class: 'kb-mic-chords' }, seg('kbMicUnit', [['bar', 'Une mesure'], ['half', '½ mesure']], s.unit, (v) => { s.unit = v; save(); sync(); }))));
  }
  /** Bandeau au-dessus du clavier : note et justesse, ou accord en grand ; tonalité entendue. */
  function bar() {
    if (!SS.micIn || !SS.micIn.supported()) return null;
    return h('div', { class: 'kb-micbar', id: 'kbMicBar', hidden: true },
      h('div', { class: 'kb-mic-read idle', id: 'kbMicRead' }, h('b', { class: 'nm', text: '—' }), h('span', { class: 'needle' }, h('em'), h('i')), h('span', { class: 'cents' })),
      h('div', { class: 'kb-mic-chord', id: 'kbMicChord' }, h('b', { text: '—' }), h('span', { class: 'hist' }), h('span', { class: 'kb-mic-lane', id: 'kbMicLane' })),
      h('div', { class: 'kb-mic-keys', id: 'kbMicKeys' }));
  }
  function sync() {
    const b = $('#kbMicBtn');
    if (!b) return;
    b.classList.toggle('live', s.on);
    b.setAttribute('aria-pressed', String(s.on));
    b.querySelector('.kb-led').classList.toggle('off', !s.on);
    b.querySelector('.sub').textContent = s.on ? 'Couper' : 'Écouter';
    $('#kbMicOpts').hidden = !s.on;
    $('#kbMicOpts').classList.toggle('chords', s.mode === 'chords');
    document.querySelectorAll('#kbMicMode button').forEach((x) => x.classList.toggle('on', x.dataset.v === s.mode));
    document.querySelectorAll('#kbMicUnit button').forEach((x) => x.classList.toggle('on', x.dataset.v === s.unit));
    const barEl = $('#kbMicBar');
    if (barEl) {
      barEl.hidden = !s.on;
      barEl.classList.toggle('chords', s.mode === 'chords');
    }
    paintKeys();
  }

  /** Claude : réglages { mode: 'notes'|'chords', unit: 'bar'|'half', sound }. */
  function set(o = {}) {
    if (o.mode && o.mode !== s.mode && ['notes', 'chords'].includes(o.mode)) {
      if (trk && trk.note != null) ctx.noteOff('mic');
      s.mode = o.mode;
      reset();
    }
    if (o.unit && ['bar', 'half'].includes(o.unit)) s.unit = o.unit;
    if (o.sound != null) s.sound = !!o.sound;
    save();
    sync();
  }

  return { row, bar, sync, stop, start, set, state: () => ({ on: s.on, mode: s.mode, note: trk ? trk.note : null, chord: shown ? shown.sym : null, keys: keys.map((k) => ({ ...k.key, pct: k.pct })) }), _frame: onFrame };
};
