/*
 * Échantillonneur, mode Tranches (js/sampler.js) : la partie « pads » de la fenêtre de la piste (js/samplerui.js),
 * d'après la maquette validée le 2026-12-04 :
 *   - Découper : Aux attaques (seuil), Parts égales (4, 8, 16, 32), Au temps (1/4, 1/8, 1/16) ; les débuts des tranches
 *     sont rangés dans track.sampler.slices ;
 *   - Motif des tranches : les pas de la scène, chacun joue un pad (notes 36, 37… de la piste, que la Grille montre
 *     aussi) ; D'origine (chaque tranche à sa place : la boucle se rejoue telle quelle), Mélanger, Effacer ;
 *   - Pads : 4 banques de 16 (A–D), pad 1 en bas à gauche, au clavier 1 2 3 4 / A Z E R / Q S D F / W X C V (du haut
 *     vers le bas) ; réglages du pad choisi : Hauteur, Volume, Coupure (groupe 1–3), Sens.
 * SS.samplerPads.build(host) -> { chop, seq, pads, render, key } ; host : { track(), S(), set(k, v), changed(),
 * renderTrack(), project(), redraw() }.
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

    /* ---------- découpe ---------- */
    const chopSeg = el('span', 'smp-seg', { role: 'group', 'aria-label': 'Découper' });
    SM().CHOPS.forEach((c) => chopSeg.append(el('button', null, { type: 'button', 'data-c': c.id, text: c.label })));
    const opt = el('span', 'smp-row smp-chopopt');
    const count = el('span', 'smp-val');
    const chop = el('div', 'smp-row', {}, el('span', 'smp-lab', { text: 'Découper' }), chopSeg, SS.helpTip('Les découpes de la MPC : aux attaques (chaque coup devient une tranche ; le seuil garde seulement les coups les plus nets), en parts égales, ou sur la grille du tempo. Chaque tranche va sur un pad.', 'Découper'), opt, count);
    function setChop(c) {
      const S = host.S();
      const buf = SM().bufferFor(ctx(), S);
      const info = S.info || {};
      const times = buf ? SM().chopTimes(c, { dur: buf.duration, bars: S.bars, beats: info.beats || 4, data: c.how === 'attaques' ? buf.getChannelData(0) : null, sr: buf.sampleRate }) : null;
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
      setChop(how === 'attaques' ? { how, seuil: 0.5 } : how === 'egales' ? { how, n: 16 } : { how, div: 8 });
    });
    function chopOptions() {
      const c = host.S().chop || { how: 'attaques', seuil: 0.5 };
      chopSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.c === c.how));
      if (c.how === 'attaques') {
        const r = el('input', null, { type: 'range', min: 0, max: 1, step: 0.05, 'aria-label': 'Seuil' });
        r.value = c.seuil ?? 0.5;
        r.addEventListener('change', () => setChop({ how: 'attaques', seuil: +r.value }));
        opt.replaceChildren(el('span', 'smp-lab', { text: 'Seuil' }), r);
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
    const pads = el('section', 'smp-padsbox', {}, el('div', 'smp-row', {}, el('h3', null, { text: 'Pads' }), bankSeg, SS.helpTip('16 pads par banque, comme la MPC ; une tranche par pad. Clic ou clavier : 1 2 3 4 / A Z E R / Q S D F / W X C V (pad 1 en bas à gauche). Dans la Grille, le pad 1 est la note Do1, le pad 2 Do♯1…', 'Pads')), padGrid, insp);
    function hitPad(i) {
      const t = T();
      SS.audio.preview(t, SM().PAD_NOTE + i, 0.3);
      const b = padGrid.querySelector(`[data-p="${i}"]`);
      if (b) {
        b.classList.add('hit');
        setTimeout(() => b.classList.remove('hit'), 120);
      }
    }
    function renderPads() {
      const n = slices().length;
      const P = host.S().pads || [];
      bankSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.b === bank));
      const cells = [];
      for (let row = 3; row >= 0; row--)
        for (let col = 0; col < 4; col++) {
          const j = row * 4 + col;
          const i = bank * 16 + j;
          const p = P[i] || {};
          const b = el('button', 'smp-pad' + (i >= n ? ' empty' : '') + (i === sel ? ' sel' : ''), { type: 'button', 'data-p': i, 'aria-label': `Pad ${i + 1}` }, el('span', 'n', { text: String(i + 1) }), el('span', 'k', { text: keyOf(j) }), el('span', 't', { text: i < n ? `Tranche ${i + 1}` : '—' }), el('span', 'bar'));
          if (i < n) b.style.setProperty('--pc', colorOf(i));
          if (p.cut) b.append(el('span', 'cut', { text: `✂${p.cut}` }));
          b.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            sel = i;
            if (i < n) hitPad(i);
            renderPads();
            host.redraw();
          });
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
    function renderInsp() {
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
      const j = keyPad(e.key);
      if (j < 0) return false;
      const i = bank * 16 + j;
      if (i >= slices().length) return true;
      sel = i;
      hitPad(i);
      renderPads();
      host.redraw();
      return true;
    }
    /** Tranches à dessiner sur la forme d'onde : [{ from, to (0–1), color, label, sel }]. */
    function marks() {
      const S = host.S();
      const buf = SM().bufferFor(ctx(), S);
      if (!buf) return null;
      const sl = slices();
      return sl.map((t, i) => ({ from: t / buf.duration, to: (i + 1 < sl.length ? sl[i + 1] : buf.duration) / buf.duration, color: colorOf(i), label: String(i + 1), sel: i === sel }));
    }
    return { chop, seq, pads, render, key, marks };
  }
  return { build, keyPad };
})();
