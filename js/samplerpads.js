/*
 * Échantillonneur, mode Tranches (js/sampler.js) : la partie « pads » de la fenêtre de la piste (js/samplerui.js),
 * d'après la maquette validée le 2026-12-04 :
 *   - Découper : Aux attaques (seuil), Parts égales (4, 8, 16, 32), Au temps (1/4, 1/8, 1/16) ; les débuts des tranches
 *     sont rangés dans track.sampler.slices ;
 *   - Motif des tranches : les pas de la scène, chacun joue un pad (notes 36, 37… de la piste, que la Grille montre
 *     aussi) ; D'origine (chaque tranche à sa place : la boucle se rejoue telle quelle), Mélanger, Effacer ;
 *   - Pads : 4 banques de 16 (A–D), pad 1 en bas à gauche, au clavier 1 2 3 4 / A Z E R / Q S D F / W X C V (du haut
 *     vers le bas) ; réglages du pad choisi : Hauteur, Volume, Coupure (groupe 1–3), Sens.
 *   - 16 niveaux (PR 4) : le pad choisi est copié sur les 16 pads d'une banque libre, de plus en plus fort, ouvert ou
 *     aigu (copies enregistrées dans track.sampler.pads : { slice, lv, vol | lp | tune }) ;
 *   - Répétition (Note Repeat) : un pad tenu (souris ou clavier) se répète en 1/8, 1/16, 1/16 T ou 1/32 du tempo ;
 *   - mode Instrument : un pad = une note (pad 5 = note d'origine, les banques montent d'une octave et un tiers),
 *     réglages Note d'origine et Jeu (Tenue / Entier).
 *   - Au doigt : ● Taper, la boucle joue et chaque Espace pose un trait (recalé sur l'attaque proche ou la grille) ;
 *     traits à glisser sur la forme d'onde (bindWave), double-clic ajoute, clic droit enlève.
 * SS.samplerPads.build(host) -> { chop, seq, pads, render, key, keyUp, marks, head, bindWave, stop, reset } ; host : { track(), S(),
 * changed(), renderTrack(), project(), redraw() }.
 */
window.SS = window.SS || {};

SS.samplerPads = (() => {
  const SM = () => SS.sampler;
  const el = (tag, cls, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null) continue;
      if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    kids.flat().forEach((k) => k != null && n.append(k));
    return n;
  };
  // clavier : rangées du haut vers le bas (pads 13–16, 9–12, 5–8, 1–4), lettres d'un clavier AZERTY
  const KEYS = ['1', '2', '3', '4', 'a', 'z', 'e', 'r', 'q', 's', 'd', 'f', 'w', 'x', 'c', 'v'];
  const keyPad = (k) => {
    const i = KEYS.indexOf(String(k).toLowerCase());
    if (i < 0) return -1;
    return (3 - Math.floor(i / 4)) * 4 + (i % 4); // index dans la banque (0 = pad 1, en bas à gauche)
  };
  const keyOf = (j) => KEYS[(3 - Math.floor(j / 4)) * 4 + (j % 4)].toUpperCase();
  /** Couleur d'une tranche (palette, une teinte par pad). */
  const HUES = ['--c-amber', '--c-cyan', '--c-pink', '--c-green', '--c-violet', '--c-orange', '--c-blue', '--c-yellow'];
  const colorOf = (i) => `var(${HUES[i % HUES.length]})`;

  function build(host) {
    let bank = 0;
    let sel = 0; // pad choisi (0–63)
    const ctx = () => SS.audio.ensureCtx();
    const T = () => host.track();
    const slices = () => SM().slicesOf(ctx(), host.S()) || [];
    const inst = () => SM().modeOf(T()) === 'instrument';
    /** Note jouée par le pad i : Tranches, le pad (36 = pad 1) ; Instrument, pad 5 = note d'origine. */
    const noteOf = (i) => (inst() ? host.S().root - 4 + i : SM().PAD_NOTE + i);
    let rep = 0; // répétition de note : coups par temps (0 : non)

    /* ---------- découpe ---------- */
    const chopSeg = el('span', 'smp-seg', { role: 'group', 'aria-label': 'Découper' });
    SM().CHOPS.forEach((c) => chopSeg.append(el('button', null, { type: 'button', 'data-c': c.id, text: c.label })));
    const opt = el('span', 'smp-row smp-chopopt');
    const count = el('span', 'smp-val');
    const chop = el('div', 'smp-row smp-chop', {}, el('span', 'smp-lab', { text: 'Découper' }), chopSeg, SS.helpTip('Les découpes de la MPC : aux attaques (chaque coup devient une tranche ; le seuil garde seulement les coups les plus nets), en parts égales, sur la grille du tempo, ou au doigt. Au doigt : ● Taper, la boucle joue et tu tapes Espace (ou un pad du clavier) à chaque endroit où une tranche doit commencer ; Échap pour arrêter. Sur la forme d’onde, glisse un trait pour le déplacer (hors du son : il disparaît), double-clic pour en ajouter un, clic droit pour l’enlever. Chaque tranche va sur un pad.', 'Découper'), opt, count);

    /* ---------- découpe Au doigt : taper pendant que la boucle joue, traits à glisser ---------- */
    let tap = null; // { src, g, t0, dur, onsets, raf } : la boucle qui joue pendant qu'on tape
    let hist = []; // traits d'avant chaque tape (↶ Dernière)
    const snapOf = () => (host.S().chop || {}).snap || 0;
    function setSlices(sl, keepHist) {
      const d = (T().sampler = T().sampler || {});
      if (!keepHist) hist.push((d.slices || slices()).slice());
      if (hist.length > 64) hist.shift();
      d.slices = sl;
      d.chop = { how: 'doigt', ...(snapOf() ? { snap: snapOf() } : {}) };
      host.changed();
      render();
    }
    function tapStart() {
      const S = host.S();
      const c = ctx();
      const buf = SM().bufferFor(c, S);
      if (!buf) return;
      tapStop();
      release();
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = c.createGain();
      g.gain.value = 0.8;
      src.connect(g).connect(c.destination);
      const t0 = c.currentTime + 0.05;
      src.start(t0);
      tap = { src, g, t0, dur: buf.duration, onsets: SM().detectOnsets(buf.getChannelData(0), buf.sampleRate, 0.15, 64) };
      document.addEventListener('keydown', tapKey, true);
      setSlices([0]);
      const anim = () => {
        if (!tap) return;
        host.redraw();
        tap.raf = requestAnimationFrame(anim);
      };
      anim();
    }
    function tapStop() {
      if (!tap) return;
      const t = tap;
      tap = null;
      document.removeEventListener('keydown', tapKey, true);
      cancelAnimationFrame(t.raf);
      try {
        t.src.stop();
      } catch (e) {
        /* déjà arrêtée */
      }
      t.g.disconnect();
      render();
    }
    /** Position (s) de ce qu'on entend dans la boucle, latence de sortie déduite. */
    function tapPos() {
      const c = ctx();
      const t = c.currentTime - (c.outputLatency || 0) - tap.t0;
      return ((t % tap.dur) + tap.dur) % tap.dur;
    }
    function tapHit() {
      if (!tap) return tapStart();
      const S = host.S();
      const sl = SM().tapSlice(slices(), tapPos(), { dur: tap.dur, snap: snapOf(), onsets: tap.onsets, bars: S.bars, beats: (S.info || {}).beats || 4 });
      if (sl.length !== slices().length) setSlices(sl);
      tapBtn.classList.add('smp-flash');
      setTimeout(() => tapBtn.classList.remove('smp-flash'), 90);
    }
    /** Pendant la prise, où que soit le focus : Espace ou un pad du clavier pose un trait (Échap : voir tapping()). */
    function tapKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || !(e.key === ' ' || keyPad(e.key) >= 0)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) tapHit();
    }
    const tapBtn = el('button', 'btn smp-tap', { type: 'button' });
    tapBtn.addEventListener('click', tapHit);
    function tapControls(c) {
      tapBtn.classList.toggle('on', !!tap);
      tapBtn.textContent = tap ? '● Tape à chaque coup (Échap)' : '● Taper';
      const snap = el('span', 'smp-seg', { 'aria-label': 'Aimanter' });
      [[0, 'Libre'], [16, '1/16'], [8, '1/8']].forEach(([v, lab]) => {
        const b = el('button', (c.snap || 0) === v ? 'on' : null, { type: 'button', text: lab });
        b.addEventListener('click', () => {
          const d = (T().sampler = T().sampler || {});
          d.chop = { how: 'doigt', ...(v ? { snap: v } : {}) };
          host.changed();
          chopOptions();
        });
        snap.append(b);
      });
      const undo = el('button', 'btn', { type: 'button', text: '↶ Dernière', title: 'Enlever le dernier trait' });
      undo.disabled = !hist.length;
      undo.addEventListener('click', () => hist.length && setSlices(hist.pop(), true));
      const clear = el('button', 'btn', { type: 'button', text: 'Tout effacer' });
      clear.addEventListener('click', () => setSlices([0]));
      return [tapBtn, el('span', 'smp-lab', { text: 'Aimanter' }), snap, SS.helpTip('Libre : la tranche commence là où tu as tapé, recalée sur l’attaque la plus proche (30 ms au plus). 1/16 ou 1/8 : recalée sur la grille du tempo.', 'Aimanter'), undo, clear];
    }
    /** Position de lecture (0–1) à dessiner pendant qu'on tape, sinon null. */
    const head = () => (tap ? tapPos() / tap.dur : null);
    /** Traits sur la forme d'onde : glisser (hors du son : enlevé), double-clic ajoute, clic droit enlève. */
    function bindWave(cv) {
      let drag = null; // { i, list }
      const dur = () => {
        const buf = SM().bufferFor(ctx(), host.S());
        return buf ? buf.duration : 0;
      };
      const at = (e) => {
        const r = cv.getBoundingClientRect();
        return { f: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: e.clientY - r.top, h: r.height, w: r.width };
      };
      const near = (e) => {
        const p = at(e), D = dur();
        if (!D || inst() || SM().modeOf(T()) !== 'tranches') return -1;
        let best = -1, bd = 7 / p.w; // 7 px
        slices().forEach((t, i) => {
          const d = Math.abs(t / D - p.f);
          if (i && d <= bd) (best = i), (bd = d); // le premier trait (début du son) ne bouge pas
        });
        return best;
      };
      cv.addEventListener('pointermove', (e) => {
        if (!drag) return void (cv.style.cursor = near(e) > 0 ? 'ew-resize' : '');
        const p = at(e);
        const d = (T().sampler = T().sampler || {});
        const out = p.y < -30 || p.y > p.h + 30;
        d.slices = out ? drag.list.filter((x, i) => i !== drag.i) : drag.list.map((x, i) => (i === drag.i ? Math.round(p.f * dur() * 10000) / 10000 : x));
        host.redraw();
      });
      cv.addEventListener('pointerdown', (e) => {
        const i = e.button === 0 ? near(e) : -1;
        if (i < 1) return;
        drag = { i, list: slices().slice() };
        cv.setPointerCapture(e.pointerId);
      });
      const end = () => {
        if (!drag) return;
        const d = (T().sampler = T().sampler || {});
        const moved = d.slices;
        d.slices = drag.list;
        drag = null;
        const sl = SM().moveSlice(moved, -1, 0, dur());
        if (sl.join() !== d.slices.join()) setSlices(sl);
        else host.redraw();
      };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      cv.addEventListener('dblclick', (e) => {
        const D = dur();
        if (!D || inst() || SM().modeOf(T()) !== 'tranches' || slices().length >= SM().TAP_MAX) return;
        setSlices(SM().moveSlice([...slices(), Math.round(at(e).f * D * 10000) / 10000], -1, 0, D));
      });
      cv.addEventListener('contextmenu', (e) => {
        const i = near(e);
        if (i < 1) return;
        e.preventDefault();
        setSlices(SM().moveSlice(slices(), i, null, dur()));
      });
    }
    function setChop(c) {
      const S = host.S();
      const buf = SM().bufferFor(ctx(), S);
      const info = S.info || {};
      // Au doigt : on part des tranches de la découpe d'avant (rien n'est perdu), 16 au plus
      const times = !buf ? null : c.how === 'doigt' ? SM().moveSlice(slices().slice(0, SM().TAP_MAX), -1, 0, buf.duration) : SM().chopTimes(c, { dur: buf.duration, bars: S.bars, beats: info.beats || 4, data: c.how === 'attaques' ? buf.getChannelData(0) : null, sr: buf.sampleRate });
      const d = (T().sampler = T().sampler || {});
      d.chop = c;
      if (times) d.slices = times;
      else delete d.slices;
      host.changed();
      render();
    }
    chopSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-c]');
      if (!b) return;
      const how = b.dataset.c;
      if (how === (host.S().chop || {}).how) return;
      tapStop();
      setChop(how === 'attaques' ? { how, seuil: 0.5 } : how === 'egales' ? { how, n: 16 } : how === 'doigt' ? { how } : { how, div: 8 });
    });
    function chopOptions() {
      const c = host.S().chop || { how: 'attaques', seuil: 0.5 };
      chopSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.c === c.how));
      if (c.how === 'attaques') {
        const r = el('input', null, { type: 'range', min: 0, max: 1, step: 0.05, 'aria-label': 'Seuil' });
        r.value = c.seuil ?? 0.5;
        r.addEventListener('change', () => setChop({ how: 'attaques', seuil: +r.value }));
        opt.replaceChildren(el('span', 'smp-lab', { text: 'Seuil' }), r);
      } else if (c.how === 'doigt') {
        opt.replaceChildren(...tapControls(c));
      } else {
        const list = c.how === 'egales' ? [4, 8, 16, 32].map((n) => [n, String(n)]) : [[4, '1/4'], [8, '1/8'], [16, '1/16']];
        const seg = el('span', 'smp-seg');
        list.forEach(([v, lab]) => {
          const b = el('button', (c.how === 'egales' ? c.n : c.div) === v ? 'on' : null, { type: 'button', text: lab });
          b.addEventListener('click', () => setChop(c.how === 'egales' ? { how: 'egales', n: v } : { how: 'temps', div: v }));
          seg.append(b);
        });
        opt.replaceChildren(seg);
      }
      const n = slices().length;
      count.textContent = n ? `${n} tranche${n > 1 ? 's' : ''}` : '';
    }

    /* ---------- motif des tranches (notes de la piste, scène en cours) ---------- */
    const grid = el('div', 'smp-seq');
    const seqHead = el('div', 'smp-row smp-seqhead', {}, el('span', 'smp-lab', { text: 'Motif des tranches' }), SS.helpTip('Chaque case est un pas de la scène. Choisis un pad, puis clique les cases : le pas joue ce pad (clic sur une case de ce pad : la vide). D’origine remet chaque tranche à sa place, la boucle se rejoue telle quelle ; Mélanger les redistribue, à la Daft Punk. Les notes sont aussi dans la Grille.', 'Motif des tranches'), el('span', 'spacer'));
    const btn = (label, fn) => {
      const b = el('button', 'btn', { type: 'button', text: label });
      b.addEventListener('click', fn);
      seqHead.append(b);
    };
    const steps = () => SS.trackLen(host.project(), T());
    function writeEvents(evs) {
      T().events = evs;
      host.changed();
      host.renderTrack();
      renderSeq();
    }
    btn('D’origine', () => {
      const S = host.S();
      const buf = SM().bufferFor(ctx(), S);
      if (!buf) return;
      const L = SM().loopSteps(host.project(), S.bars);
      const one = SM().originalPattern(slices(), buf.duration, L);
      const n = steps();
      const evs = [];
      for (let o = 0; o < n; o += L) one.forEach((e) => o + e.step < n && evs.push({ ...e, step: o + e.step, len: Math.min(e.len, n - o - e.step), notes: e.notes.slice() }));
      writeEvents(evs);
    });
    btn('Mélanger', () => {
      const n = slices().length;
      if (!n) return;
      writeEvents((T().events || []).map((e) => ({ ...e, notes: [SM().PAD_NOTE + Math.floor(Math.random() * n)] })));
    });
    btn('Effacer', () => writeEvents([]));
    const seq = el('div', 'smp-seqbox', {}, seqHead, grid);
    function renderSeq() {
      const n = steps();
      const spb = SS.stepsPerBeat(host.project());
      const at = new Map();
      (T().events || []).forEach((e) => at.set(e.step, e));
      grid.replaceChildren(
        ...Array.from({ length: n }, (_, s) => {
          const e = at.get(s);
          const pad = e ? SM().padOfNote(e.notes[0]) : -1;
          const c = el('button', 'smp-step' + (s % (spb * 4) === 0 ? ' bar' : s % spb === 0 ? ' beat' : '') + (e ? ' full' : ''), { type: 'button', 'aria-label': `Pas ${s + 1}${e ? ', pad ' + (pad + 1) : ''}`, text: e ? String(pad + 1) : '' });
          if (e) c.style.setProperty('--pc', colorOf(pad));
          c.addEventListener('click', () => {
            const evs = (T().events || []).filter((x) => x.step !== s);
            if (!(e && pad === sel)) evs.push({ step: s, len: 1, notes: [SM().PAD_NOTE + sel], vel: 0.9 });
            if (!(e && pad === sel)) hitPad(sel);
            writeEvents(evs.sort((a, b) => a.step - b.step));
          });
          return c;
        })
      );
    }

    /* ---------- pads ---------- */
    const bankSeg = el('span', 'smp-seg', { role: 'group', 'aria-label': 'Banque de pads' });
    ['A', 'B', 'C', 'D'].forEach((b, i) =>
      bankSeg.append(
        el('button', null, {
          type: 'button',
          text: b,
          'data-b': i,
          onclick: () => {
            bank = i;
            renderPads();
          },
        })
      )
    );
    const padGrid = el('div', 'smp-pads-grid');
    const insp = el('div', 'smp-insp');
    const lvSeg = el('span', 'smp-seg', { role: 'group', 'aria-label': '16 niveaux' });
    [{ id: '', label: 'Non' }, ...SM().LEVELS].forEach((l) => lvSeg.append(el('button', null, { type: 'button', 'data-l': l.id, text: l.label })));
    lvSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-l]');
      if (b) levels(b.dataset.l || null);
    });
    const lvRow = el('div', 'smp-row', {}, el('span', 'smp-lab', { text: '16 niveaux' }), lvSeg, SS.helpTip('16 Levels de la MPC : le pad choisi est copié sur les 16 pads d’une banque libre, du plus doux au plus fort, du plus fermé au plus ouvert (filtre), ou du plus grave au plus aigu (pad 5 : sa hauteur). Les copies restent dans la piste, le motif peut les jouer. Non : vide la banque affichée.', '16 niveaux'));
    const repSeg = el('span', 'smp-seg', { role: 'group', 'aria-label': 'Répétition' });
    SM().REPEATS.forEach((r) => repSeg.append(el('button', null, { type: 'button', 'data-r': r.id, text: r.label })));
    repSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-r]');
      if (!b) return;
      rep = +b.dataset.r;
      repSeg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', +x.dataset.r === rep));
    });
    const repRow = el('div', 'smp-row', {}, el('span', 'smp-lab', { text: 'Répétition' }), repSeg, SS.helpTip('Note Repeat : tant que tu tiens un pad (souris ou touche), il se répète à cette vitesse, calée sur le tempo de la chanson.', 'Répétition'));
    const pads = el('section', 'smp-padsbox', {}, el('div', 'smp-row', {}, el('h3', null, { text: 'Pads' }), bankSeg, SS.helpTip('16 pads par banque, comme la MPC. Tranches : une tranche par pad ; Instrument : une note par pad (pad 5 = note d’origine). Clic ou clavier : 1 2 3 4 / A Z E R / Q S D F / W X C V (pad 1 en bas à gauche). Dans la Grille, en Tranches, le pad 1 est la note Do1, le pad 2 Do♯1…', 'Pads')), lvRow, repRow, padGrid, insp);
    const toSounds = el('button', 'btn', { type: 'button', text: 'Tranches → sons' });
    toSounds.addEventListener('click', async () => {
      toSounds.disabled = true;
      try {
        const made = await SM().slicesToSounds(ctx(), T());
        if (made.length) SS.ui && SS.ui.toast(`${made.length} sons ajoutés à Mes sons.`);
        host.lib && host.lib();
      } catch (e) {
        console.warn(e);
      } finally {
        toSounds.disabled = false;
      }
    });
    const toRow = el('div', 'smp-row', {}, toSounds, SS.helpTip('Convert to new samples de la MPC : chaque tranche devient un son à part de « Mes sons » (un coup), à jouer sur une autre piste.', 'Tranches → sons'));
    pads.append(toRow);
    /** 16 niveaux du pad choisi (how null : vide la banque affichée si c'en est une). */
    function levels(how) {
      const S = host.S();
      const n = slices().length;
      if (!how) {
        if (!bankLevels()) return;
        T().sampler.pads = SM().applyLevels(S.pads, n, sel, null, bank).pads;
      } else {
        if (!SM().padOn(S, sel, n)) return SS.ui && SS.ui.toast('Choisis d’abord un pad qui joue une tranche.');
        const r = SM().applyLevels(S.pads, n, sel, how, bankLevels() ? bank : null); // une banque de niveaux affichée : refaite sur place
        if (r.bank < 0) return SS.ui && SS.ui.toast('Plus de banque libre pour 16 niveaux : vide une banque avec Non.');
        T().sampler.pads = r.pads;
        bank = r.bank;
      }
      if (!T().sampler.pads.length) delete T().sampler.pads;
      host.changed();
      renderPads();
      host.redraw();
    }
    function flash(i, at) {
      setTimeout(() => {
        const b = padGrid.querySelector(`[data-p="${i}"]`);
        if (!b) return;
        b.classList.add('hit');
        setTimeout(() => b.classList.remove('hit'), 90);
      }, Math.max(0, (at - ctx().currentTime) * 1000));
    }
    /** Un coup du pad i à l'instant `at` ; en mode Instrument une note tenue (rend sa voix, à relâcher). */
    function trigger(i, at, len) {
      const t = T();
      const out = SS.audio.ensureBus(t);
      flash(i, at);
      if (inst()) return SM().play(ctx(), t, noteOf(i), at, len, 0.85, out);
      SM().hit(ctx(), t, noteOf(i), at, len, 0.9, out);
      return null;
    }
    let held = null; // { i, timer, voice } : pad tenu
    function release() {
      if (!held) return;
      clearInterval(held.timer);
      if (held.voice) SM().release(held.voice, ctx().currentTime);
      held = null;
    }
    /** Pad enfoncé : un coup, puis la répétition tant qu'il reste tenu. */
    function hold(i) {
      release();
      const c = ctx();
      const now = c.currentTime + 0.01;
      const every = SM().repeatEvery(host.project().tempo, rep);
      if (!every) {
        held = { i, timer: null, voice: trigger(i, now, inst() ? 60 : 0.3) };
        return;
      }
      let next = now;
      const tick = () => {
        while (next < c.currentTime + 0.08) {
          trigger(i, next, every * 0.8);
          next += every;
        }
      };
      held = { i, timer: setInterval(tick, 20), voice: null };
      tick();
    }
    const hitPad = (i) => {
      trigger(i, ctx().currentTime + 0.01, inst() ? 0.4 : 0.3);
    };
    /** Texte d'un pad : sa tranche, ou pour une copie des 16 niveaux sa tranche et son niveau. */
    function padText(i, p, on) {
      if (inst()) return SS.noteNameFr(noteOf(i));
      if (!on) return '—';
      const kn = !p.lv && SS.samplerKit ? SS.samplerKit.padName(host.S(), i) : null; // un kit : le nom du son
      if (kn != null) return kn || '—';
      if (!p.lv) return `Tranche ${i + 1}`;
      const lvl = p.lv === 'force' ? `${Math.round((p.vol ?? 1) * 100)} %` : p.lv === 'filtre' ? (p.lp ? `${p.lp >= 1000 ? (p.lp / 1000).toFixed(1).replace('.', ',') + ' k' : p.lp}Hz` : 'ouvert') : `${p.tune > 0 ? '+' : ''}${p.tune || 0}`;
      return `T${p.slice + 1} · ${lvl}`;
    }
    /** La banque affichée est-elle une banque de 16 niveaux (son type, sinon null) ? */
    function bankLevels() {
      const P = host.S().pads || [];
      for (let i = bank * 16; i < bank * 16 + 16; i++) if (P[i] && P[i].lv) return P[i].lv;
      return null;
    }
    function renderPads() {
      const n = slices().length;
      const S = host.S();
      const P = S.pads || [];
      const ins = inst();
      bankSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.b === bank));
      lvRow.hidden = ins;
      toRow.hidden = ins;
      const lv = bankLevels();
      lvSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.l === (lv || '')));
      repSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.r === rep));
      const cells = [];
      for (let row = 3; row >= 0; row--)
        for (let col = 0; col < 4; col++) {
          const j = row * 4 + col;
          const i = bank * 16 + j;
          const p = (!ins && P[i]) || {};
          const on = ins || SM().padOn(S, i, n);
          const b = el('button', 'smp-pad' + (on ? '' : ' empty') + (i === sel ? ' sel' : '') + (ins && noteOf(i) === S.root ? ' root' : ''), { type: 'button', 'data-p': i, 'aria-label': `Pad ${i + 1}` }, el('span', 'n', { text: String(i + 1) }), el('span', 'k', { text: keyOf(j) }), el('span', 't', { text: padText(i, p, on) }), el('span', 'bar'));
          if (ins) b.style.setProperty('--pc', noteOf(i) === S.root ? 'var(--c-amber)' : SS.isBlackKey(noteOf(i)) ? 'var(--c-violet)' : 'var(--c-blue)');
          else if (on) b.style.setProperty('--pc', colorOf(p.slice ?? i));
          if (p.cut) b.append(el('span', 'cut', { text: `✂${p.cut}` }));
          b.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            try {
              b.setPointerCapture(e.pointerId);
            } catch (err) {
              /* pas de capture */
            }
            sel = i;
            if (on) hold(i);
            padGrid.querySelectorAll('.smp-pad.sel').forEach((x) => x.classList.remove('sel'));
            b.classList.add('sel');
            renderInsp();
            host.redraw();
          });
          b.addEventListener('pointerup', release);
          b.addEventListener('pointercancel', release);
          cells.push(b);
        }
      padGrid.replaceChildren(...cells);
      renderInsp();
    }
    function padSet(k, v) {
      const d = (T().sampler = T().sampler || {});
      const list = (d.pads || []).slice();
      while (list.length <= sel) list.push(null);
      list[sel] = SM().cleanPad({ ...(list[sel] || {}), [k]: v });
      d.pads = list;
      host.changed();
      renderPads();
    }
    function setS(k, v) {
      const d = (T().sampler = T().sampler || {});
      if (v == null) delete d[k];
      else d[k] = v;
      host.changed();
      renderPads();
    }
    function renderInsp() {
      if (inst()) {
        const S = host.S();
        const st = el('span', 'smp-stepper');
        st.append(
          el('button', null, { type: 'button', text: '−', 'aria-label': 'Un demi-ton plus bas', onclick: () => setS('root', Math.max(SM().ROOT_MIN, S.root - 1)) }),
          el('span', null, { text: SS.noteNameFr(S.root) }),
          el('button', null, { type: 'button', text: '＋', 'aria-label': 'Un demi-ton plus haut', onclick: () => setS('root', Math.min(SM().ROOT_MAX, S.root + 1)) })
        );
        const jeu = el('span', 'smp-seg');
        [['tenue', 'Tenue'], ['entier', 'Entier']].forEach(([v, lab]) => jeu.append(el('button', (S.jeu || 'tenue') === v ? 'on' : null, { type: 'button', text: lab, onclick: () => setS('jeu', v === 'entier' ? 'entier' : null) })));
        insp.replaceChildren(
          el('div', 'smp-insp-title', { text: `Pad ${sel + 1} · ${SS.noteNameFr(noteOf(sel))}` }),
          el('span', 'smp-lab', {}, 'Note d’origine', SS.helpTip('La note que le son joue tel quel. Si le son est en La, mets La : les notes de la piste tombent alors juste. Les autres notes le jouent plus vite (plus aigu) ou plus lentement (plus grave).', 'Note d’origine')), st, el('span'),
          el('span', 'smp-lab', {}, 'Jeu', SS.helpTip('Tenue : le son s’arrête avec la note (nappe, basse). Entier : le son va jusqu’au bout, quelle que soit la note (coup, accord, voix).', 'Jeu')), jeu, el('span')
        );
        return;
      }
      const p = (host.S().pads || [])[sel] || {};
      const tune = el('input', null, { type: 'range', min: -24, max: 24, step: 1, 'aria-label': 'Hauteur' });
      tune.value = p.tune || 0;
      const tv = el('span', 'smp-val', { text: `${p.tune > 0 ? '+' : ''}${p.tune || 0} demi-ton${Math.abs(p.tune || 0) > 1 ? 's' : ''}` });
      tune.addEventListener('change', () => padSet('tune', +tune.value));
      const vol = el('input', null, { type: 'range', min: 0, max: 1.5, step: 0.05, 'aria-label': 'Volume' });
      vol.value = p.vol ?? 1;
      const vv = el('span', 'smp-val', { text: `${Math.round((p.vol ?? 1) * 100)} %` });
      vol.addEventListener('change', () => padSet('vol', +vol.value));
      const cut = el('span', 'smp-seg');
      [[0, 'Non'], [1, '1'], [2, '2'], [3, '3']].forEach(([v, lab]) => cut.append(el('button', (p.cut || 0) === v ? 'on' : null, { type: 'button', text: lab, onclick: () => padSet('cut', v || undefined) })));
      const dir = el('span', 'smp-seg');
      [[false, '▶'], [true, '◀']].forEach(([v, lab]) => dir.append(el('button', !!p.rev === v ? 'on' : null, { type: 'button', text: lab, 'aria-label': v ? 'À l’envers' : 'À l’endroit', onclick: () => padSet('rev', v || undefined) })));
      insp.replaceChildren(
        el('div', 'smp-insp-title', { text: `Pad ${sel + 1}` }),
        el('span', 'smp-lab', { text: 'Hauteur' }), tune, tv,
        el('span', 'smp-lab', { text: 'Volume' }), vol, vv,
        el('span', 'smp-lab', {}, 'Coupure', SS.helpTip('Les pads d’un même groupe se coupent entre eux : un charleston ouvert s’arrête quand le fermé joue.', 'Coupure')), cut, el('span'),
        el('span', 'smp-lab', { text: 'Sens' }), dir, el('span')
      );
    }

    function render() {
      chopOptions();
      renderSeq();
      renderPads();
      host.redraw();
    }
    /** Touche du clavier pendant que la fenêtre est ouverte : true si elle a joué un pad. */
    function key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return false;
      // Au doigt : Espace (ou un pad du clavier pendant la prise) pose un trait, Échap arrête
      // (Échap pendant la prise : la fenêtre ne se ferme pas, voir tapping() dans samplerui)
      if (!inst() && !tap && (host.S().chop || {}).how === 'doigt' && e.key === ' ') return tapStart(), true;
      const j = keyPad(e.key);
      if (j < 0) return false;
      const i = bank * 16 + j;
      if (!inst() && !SM().padOn(host.S(), i, slices().length)) return true;
      sel = i;
      hold(i);
      renderPads();
      host.redraw();
      return true;
    }
    /** Touche relâchée : le pad tenu s'arrête (répétition, note tenue). */
    function keyUp(e) {
      const j = keyPad(e.key);
      if (j >= 0 && held && held.i === bank * 16 + j) release();
    }
    /** Tranches à dessiner sur la forme d'onde : [{ from, to (0–1), color, label, sel }]. */
    function marks() {
      if (inst()) return null;
      const S = host.S();
      const buf = SM().bufferFor(ctx(), S);
      if (!buf) return null;
      const sl = slices();
      return sl.map((t, i) => ({ from: t / buf.duration, to: (i + 1 < sl.length ? sl[i + 1] : buf.duration) / buf.duration, color: colorOf(i), label: String(i + 1), sel: i === sel }));
    }
    /** Autre piste ou autre mode : banque A, pad 1, rien de tenu. */
    function reset() {
      release();
      tapStop();
      hist = [];
      bank = 0;
      sel = 0;
    }
    const stop = () => (release(), tapStop());
    return { chop, seq, pads, render, key, keyUp, marks, head, bindWave, stop, reset, tapping: () => !!tap };
  }
  return { build, keyPad };
})();
