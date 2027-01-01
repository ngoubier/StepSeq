/*
 * Écran « Réglages » du son d'un musicien sur le téléphone : cinq onglets (Onde, Filtre, Enveloppe, LFO, Effets), à la
 * place des Motifs / Pas / Jouer pendant que la scène tourne.
 *
 * Expose SS.phoneSdUi(ctx) → { mount(élément, musicien) }.
 *   ctx : recipe(), track(id) (sa piste aux réglages d'origine), commit() (après un geste : la lecture reprend le son),
 *         orig() / setOrig(oui) (écouter le son d'origine), tab() / setTab(t)
 * Les réglages eux-mêmes sont dans js/phonesd.js. Utilisé par js/phone.js.
 */
window.SS = window.SS || {};
SS.phoneSdUi = (ctx) => {
  const D = SS.phoneSd;
  const esc = SS.esc;
  const path = (d) => `<svg viewBox="0 0 24 20" aria-hidden="true"><path d="${d}"/></svg>`;
  /* mêmes tracés que les boutons d'onde de l'ordinateur (js/sounddesign.js) */
  const ICON = {
    sawtooth: 'M2 16 L10 4 L10 16 L18 4 L18 16 L22 10',
    square: 'M2 16 V5 H8 V16 H14 V5 H20 V16 H22',
    triangle: 'M2 14 L7 5 L12 14 L17 5 L22 14',
    sine: 'M2 10 C5 1 8 1 10 10 S15 19 18 10 S21 4 22 7',
    supersaw: 'M2 16 L10 4 L10 16 L18 4 L18 16 M2 13 L9 3 L9 13 L17 3 L17 13',
    pulse: 'M2 16 V5 H5 V16 H14 V5 H17 V16 H22',
    rampup: 'M2 16 L10 4 L10 16 L18 4 L18 16 L22 10',
    lowpass: 'M2 7 H11 C15 7 16 10 21 18',
    highpass: 'M3 18 C8 10 9 7 13 7 H22',
    bandpass: 'M3 18 C8 16 9 5 12 5 S16 16 21 18',
  };
  const TABS = [
    ['wave', 'Onde', ICON.sawtooth],
    ['filter', 'Filtre', ICON.lowpass],
    ['env', 'Enveloppe', 'M3 18 L7 3 L11 11 H17 L21 18'],
    ['lfo', 'LFO', 'M2 10 C6 -1 8 -1 12 10 S18 21 22 10'],
    ['fx', 'Effets', 'M4 5 V15 M10 7 V13 M16 8 V12 M21 9 V11'],
  ];

  const slider = (k, p) => `<label class="ph-sdsl"><span>${D.PARAMS[k].label}</span><input type="range" min="0" max="1000" data-k="${k}" value="${Math.round(D.toUnit(k, p[k]) * 1000)}"><output data-o="${k}">${D.text(k, p[k])}</output></label>`;
  const choices = (k, list, p, { icons = false, cls = '' } = {}) =>
    `<div class="ph-sdch ${cls}" style="--n:${cls === 'three' ? 3 : list.length}">${list.map(([v, l]) => `<button data-c="${k}" data-v="${v}" class="${p[k] === v ? 'on' : ''}" aria-pressed="${p[k] === v}">${icons ? path(ICON[v]) : ''}<span>${esc(l)}</span></button>`).join('')}</div>`;

  function pane(tab, p, synth) {
    if (tab === 'wave')
      return synth
        ? choices('wave', D.WAVES, p, { icons: true, cls: 'three' }) + '<canvas class="ph-sdview" data-draw="wave"></canvas>' + (p.wave === 'pulse' ? slider('pw', p) : '') + slider('sub', p) + slider('detune', p)
        : '<div class="ph-sdnone">Instrument enregistré : pas d’oscillateur à régler</div>';
    if (tab === 'filter')
      return choices('filter', D.FILTERS, p, { icons: true }) + `<div class="ph-sdpad" data-pad="filter"><canvas data-draw="filter"></canvas><span class="x">Cut off →</span><span class="y">↑ Résonance</span></div><div class="ph-sdvals"><div><small>Cut off</small><b data-o="cutoff">${D.text('cutoff', p.cutoff)}</b></div><div><small>Résonance</small><b data-o="q">${D.text('q', p.q)}</b></div></div>` + slider('env', p) + slider('drive', p);
    if (tab === 'env') return '<div class="ph-sdpad env" data-pad="env"><canvas data-draw="env"></canvas></div>' + ['attack', 'decay', 'sustain', 'release', 'glide'].map((k) => slider(k, p)).join('');
    if (tab === 'lfo')
      return '<div class="ph-sdlb">Agit sur</div>' + choices('lfo1Dest', D.DESTS, p) + '<div class="ph-sdlb">Vitesse</div>' + choices('lfo1Rate', D.RATES, p) + '<div class="ph-sdlb">Forme</div>' + choices('lfo1Shape', D.SHAPES, p, { icons: true }) + '<canvas class="ph-sdview" data-draw="lfo"></canvas>' + slider('lfo1Amt', p);
    return slider('delay', p) + '<div class="ph-sdlb">Temps de l’écho</div>' + choices('delayTime', D.TIMES, p) + slider('sendHall', p) + slider('chorus', p);
  }

  /* ---------- Dessins ---------- */
  function canvas(c) {
    const r = c.getBoundingClientRect();
    const k = window.devicePixelRatio || 1;
    c.width = r.width * k;
    c.height = r.height * k;
    const g = c.getContext('2d');
    g.scale(k, k);
    g.strokeStyle = g.fillStyle = getComputedStyle(c).color;
    g.lineWidth = 2;
    return [g, r.width, r.height];
  }
  const line = (g, w, f) => {
    g.beginPath();
    for (let x = 0; x <= w; x += 1) g[x ? 'lineTo' : 'moveTo'](x, f(x));
    g.stroke();
  };
  const dot = (g, x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fill();
  };
  const saw = (x) => 2 * (x - Math.floor(x + 0.5));
  const SHAPE = {
    sawtooth: saw,
    rampup: saw,
    square: (x) => (x % 1 < 0.5 ? 1 : -1),
    triangle: (x) => 1 - 4 * Math.abs(((x + 0.25) % 1) - 0.5),
    sine: (x) => Math.sin(2 * Math.PI * x),
    supersaw: (x) => (saw(x) + saw(x * 1.07) + saw(x * 0.93)) / 2.2,
  };
  /** Les points de l'enveloppe (départ, attaque, decay, fin du maintien, release) dans le cadre w × h. */
  function envPoints(p, w, h) {
    const x1 = 14 + D.toUnit('attack', p.attack) * w * 0.22;
    const x2 = x1 + 10 + D.toUnit('decay', p.decay) * w * 0.22;
    const y = h - 14 - p.sustain * (h - 28);
    const x3 = Math.max(x2 + 20, w * 0.64);
    const x4 = Math.min(w - 14, x3 + 10 + D.toUnit('release', p.release) * w * 0.3);
    return [[14, h - 14], [x1, 14], [x2, y], [x3, y], [x4, h - 14]];
  }
  const DRAW = {
    wave(c, p) {
      const [g, w, h] = canvas(c);
      const f = p.wave === 'pulse' ? (x) => (x % 1 < p.pw ? 1 : -1) : SHAPE[p.wave] || SHAPE.sawtooth;
      line(g, w, (x) => h / 2 - f((x / w) * 3) * h * 0.34);
    },
    filter(c, p) {
      const [g, w, h] = canvas(c);
      const x0 = D.toUnit('cutoff', p.cutoff) * w;
      const res = D.toUnit('q', p.q);
      line(g, w, (x) => {
        const d = (x - x0) / (w * 0.22);
        const level = p.filter === 'highpass' ? (x > x0 ? 1 : Math.max(0, 1 + d)) : p.filter === 'bandpass' ? Math.max(0, 1 - Math.abs(d)) : x < x0 ? 1 : Math.max(0, 1 - d);
        return h - 4 - level * h * 0.45 - res * h * 0.38 * Math.exp(-(((x - x0) / (w * 0.07)) ** 2));
      });
      dot(g, Math.min(w - 12, Math.max(12, x0)), Math.min(h - 12, Math.max(12, h - res * h)), 12);
    },
    env(c, p) {
      const [g, w, h] = canvas(c);
      const pts = envPoints(p, w, h);
      g.beginPath();
      pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
      g.stroke();
      [1, 2, 4].forEach((i) => dot(g, pts[i][0], pts[i][1], 10));
    },
    lfo(c, p) {
      const [g, w, h] = canvas(c);
      const n = { b1: 1, n4: 4, n8: 8, n16: 16 }[p.lfo1Rate] || 1;
      const a = p.lfo1Dest === 'off' ? 0 : p.lfo1Amt;
      const f = SHAPE[p.lfo1Shape] || SHAPE.sine;
      line(g, w, (x) => h / 2 - f((x / w) * n) * a * h * 0.4);
    },
  };

  function mount(root, id) {
    const track = ctx.track(id);
    if (!track) return;
    const synth = D.isSynth(track);
    let tab = ctx.tab();
    const values = () => (ctx.orig() ? {} : D.own(ctx.recipe(), id));
    const draw = (p) => root.querySelectorAll('canvas[data-draw]').forEach((c) => DRAW[c.dataset.draw](c, p));
    root.innerHTML = `<div class="ph-sd"><div class="ph-sdtabs" role="tablist">${TABS.map(([t, l, d]) => `<button role="tab" data-t="${t}" class="${t === tab ? 'on' : ''}" aria-selected="${t === tab}">${path(d)}<span>${l}</span></button>`).join('')}</div><div class="ph-sdsheet"></div><div class="ph-sdfoot"><button data-sd="orig" class="${ctx.orig() ? 'on' : ''}" aria-pressed="${ctx.orig()}">Écouter l’origine</button><button data-sd="reset">↶ Son d’origine</button><span data-sd="tip"></span></div></div>`;
    const sheet = /** @type {HTMLElement} */ (root.querySelector('.ph-sdsheet'));
    root.querySelector('[data-sd="tip"]').appendChild(SS.helpTip('Ces réglages valent pour cette piste dans toute la chanson, et pour ce son : un autre son arrive tel quel. La musique continue et le nouveau son arrive dès qu’il est calculé. Filtre : le doigt à droite ouvre le son, en haut il siffle ; « Mouvement » le rouvre à chaque note. LFO : un mouvement automatique calé sur le tempo. Sur l’ordinateur, on retrouve tout dans la Grille.', 'Réglages du son'));
    /** « Écouter l'origine » allumé ou éteint : le bouton suit, d'où que vienne le changement. */
    const setOrig = (v) => {
      ctx.setOrig(v);
      const b = root.querySelector('[data-sd="orig"]');
      b.classList.toggle('on', v);
      b.setAttribute('aria-pressed', String(v));
    };
    const show = () => {
      const p = D.params(track, values());
      sheet.innerHTML = pane(tab, p, synth);
      draw(p);
    };
    /** Pendant un geste : la recette, les valeurs écrites et les dessins ; le son suit au lâcher. */
    const move = (patch) => {
      setOrig(false);
      D.set(ctx.recipe(), id, patch);
      const p = D.params(track, values());
      Object.keys(D.PARAMS).forEach((k) => {
        sheet.querySelectorAll(`[data-o="${k}"]`).forEach((o) => (o.textContent = D.text(k, p[k])));
        const input = /** @type {HTMLInputElement} */ (sheet.querySelector(`input[data-k="${k}"]`));
        if (input && !(k in patch)) input.value = String(Math.round(D.toUnit(k, p[k]) * 1000));
      });
      draw(p);
    };

    root.querySelectorAll('.ph-sdtabs button').forEach((b) =>
      b.addEventListener('click', () => {
        tab = /** @type {HTMLElement} */ (b).dataset.t;
        ctx.setTab(tab);
        root.querySelectorAll('.ph-sdtabs button').forEach((o) => {
          o.classList.toggle('on', o === b);
          o.setAttribute('aria-selected', String(o === b));
        });
        show();
      })
    );
    sheet.addEventListener('input', (e) => {
      const i = /** @type {HTMLInputElement} */ (e.target);
      if (i.dataset.k) move({ [i.dataset.k]: D.fromUnit(i.dataset.k, +i.value / 1000) });
    });
    sheet.addEventListener('change', () => ctx.commit());
    sheet.addEventListener('click', (e) => {
      const b = /** @type {HTMLElement} */ (e.target).closest('[data-c]');
      if (!b) return;
      const d = /** @type {HTMLElement} */ (b).dataset;
      setOrig(false);
      D.set(ctx.recipe(), id, { [d.c]: d.v });
      show();
      ctx.commit();
    });
    // pads au doigt : filtre (cut off × résonance) et enveloppe (la poignée la plus proche)
    sheet.addEventListener('pointerdown', (e) => {
      const pad = /** @type {HTMLElement} */ (/** @type {HTMLElement} */ (e.target).closest('[data-pad]'));
      if (!pad) return;
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      let grab = 0;
      const go = (ev) => {
        const r = pad.getBoundingClientRect();
        const x = ev.clientX - r.left;
        const y = ev.clientY - r.top;
        const w = r.width;
        const h = r.height;
        if (pad.dataset.pad === 'filter') return move({ cutoff: D.fromUnit('cutoff', x / w), q: D.fromUnit('q', (h - y) / h) });
        const pts = envPoints(D.params(track, values()), w, h);
        const far = (i) => Math.hypot(pts[i][0] - x, pts[i][1] - y);
        grab = grab || [1, 2, 4].reduce((best, i) => (far(i) < far(best) ? i : best), 1);
        if (grab === 1) move({ attack: D.fromUnit('attack', (x - 14) / (w * 0.22)) });
        else if (grab === 2) move({ decay: D.fromUnit('decay', (x - pts[1][0] - 10) / (w * 0.22)), sustain: D.fromUnit('sustain', (h - 14 - y) / (h - 28)) });
        else move({ release: D.fromUnit('release', (x - pts[3][0] - 10) / (w * 0.3)) });
      };
      const end = () => {
        pad.removeEventListener('pointermove', go);
        pad.removeEventListener('pointerup', end);
        pad.removeEventListener('pointercancel', end);
        ctx.commit();
      };
      pad.addEventListener('pointermove', go);
      pad.addEventListener('pointerup', end);
      pad.addEventListener('pointercancel', end);
      go(e);
    });
    root.querySelector('[data-sd="orig"]').addEventListener('click', () => {
      setOrig(!ctx.orig());
      show();
      ctx.commit();
    });
    root.querySelector('[data-sd="reset"]').addEventListener('click', () => {
      setOrig(false);
      D.reset(ctx.recipe(), id);
      show();
      ctx.commit();
    });
    show();
  }
  return { mount };
};
