/*
 * Fenêtre « Jeu des musiciens » (maquette validée le 2026-12-06) : un jeu tout prêt (Machine, Studio serré, Groupe
 * live, Posé, Pressé) ou, par musicien, Placement (devant ↔ derrière le temps), Souplesse et Nuances. Comparer
 * Machine | Humain pendant l'écoute. Un petit dessin par musicien montre où tombe chaque note de la première mesure.
 * Le moteur est dans js/humanize.js (fonctions pures) ; la fenêtre ne fait que régler les pistes du projet.
 *
 *   SS.playFeel.open(ctx)  ctx = { project() (projet réglé et entendu), changed() (après chaque réglage),
 *                          onFeel(id), onGroup(key, v) (l'Assistant garde les réglages dans son brouillon),
 *                          onClose(ok) }
 *   SS.playFeel.feelName(p)  nom du jeu choisi (« Groupe live », « Perso »…)
 *
 * Ouverture : bouton « Jeu » de l'étape Batterie de l'Assistant (js/banddrums.js), fenêtre Groove de la Grille
 * (js/groove.js), Claude (StepSeq.jeuMusiciens, js/claude-tools.js).
 */
window.SS = window.SS || {};

SS.playFeel = (() => {
  const H = () => SS.humanize;
  let dlg = null;
  let ctx = null;
  let snap = null;
  let raf = 0;

  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((k) => k != null && e.append(k));
    return e;
  }

  function feelName(p) {
    const id = p && p.groove && p.groove.feel;
    if (id === 'perso') return 'Perso';
    const f = H().FEELS.find((x) => x.id === id);
    if (f) return f.name;
    return p && p.groove && p.groove.human ? `humain ${Math.round(p.groove.human * 100)} %` : 'Machine';
  }

  const P = () => ctx.project();
  const fmtP = (v) => (v === 0 ? 'sur le temps' : (v > 0 ? '+' : '') + v + ' ms');
  const fmtPc = (zero) => (v) => (v ? v + ' %' : zero);
  const SLIDERS = [
    { i: 0, label: 'Placement', min: -H_P(), max: H_P(), fmt: fmtP, ends: ['devant', 'derrière'], help: 'Joue un peu avant le temps (pressé, énergique) ou après (posé, décontracté). La grosse caisse reste à mi-chemin : elle tient le groupe.' },
    { i: 1, label: 'Souplesse', min: 0, max: 100, fmt: fmtPc('pile'), ends: ['pile', 'libre'], help: 'Petits écarts de placement qui varient doucement d’une mesure à l’autre, comme un musicien qui pousse puis se retient. Le premier temps de chaque mesure reste serré.' },
    { i: 2, label: 'Nuances', min: 0, max: 100, fmt: fmtPc('égal'), ends: ['égal', 'marqué'], help: null },
  ];
  function H_P() {
    return (SS.humanize && SS.humanize.P_MAX) || 30;
  }
  const NUANCE_HELP = {
    drums: 'Temps forts appuyés, contretemps plus légers, charleston main droite / main gauche, petites différences de frappe.',
    bass: 'Temps forts appuyés, contretemps plus légers, petites différences de force d’une note à l’autre.',
    other: 'Temps forts appuyés, contretemps plus légers, petites différences de force d’une note à l’autre.',
  };

  function build() {
    dlg = el('dialog', { class: 'pf-dialog', 'aria-label': 'Jeu des musiciens' });
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(false);
    });
    // la barre d'espace reste utilisable pour lancer / arrêter la lecture pendant le réglage
    dlg.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'BUTTON') return;
      e.stopPropagation();
    });
    document.body.append(dlg);
  }

  function render() {
    const p = P();
    const feel = (p.groove && p.groove.feel) || '';
    const human = !H().bypass;
    dlg.replaceChildren(
      el('div', { class: 'pf-head' },
        el('h2', {}, 'Jeu des musiciens'),
        SS.helpTip ? SS.helpTip('Chaque musicien garde ses notes, mais les joue comme un vrai musicien : un peu en avance ou en retard, avec des temps forts plus appuyés et de petites différences d’une mesure à l’autre. Les mêmes écarts à chaque écoute et dans l’export ; les notes de la Grille ne bougent pas.', 'Jeu des musiciens') : null,
        el('span', { class: 'spacer' }),
        el('button', { type: 'button', class: 'btn pf-play' + (playing() ? ' on' : ''), title: 'Écouter', onclick: togglePlay }, playing() ? '■' : '▶'),
        el('div', { class: 'pf-ab', role: 'group', 'aria-label': 'Comparer' },
          el('button', { type: 'button', class: human ? '' : 'on', onclick: () => setBypass(true) }, 'Machine'),
          el('button', { type: 'button', class: human ? 'on' : '', onclick: () => setBypass(false) }, 'Humain')),
        el('button', { type: 'button', class: 'pf-x', title: 'Fermer', onclick: () => close(true) }, '✕')),
      el('div', { class: 'pf-feels' },
        H().FEELS.map((f) => el('button', { type: 'button', class: 'pf-feel' + (feel === f.id ? ' on' : ''), 'data-feel': f.id, onclick: () => pickFeel(f.id) }, el('b', {}, f.name), el('small', {}, f.sub))),
        el('div', { class: 'pf-feel perso' + (feel === 'perso' ? ' on' : '') }, el('b', {}, 'Perso'), el('small', {}, 'réglé à la main'))),
      el('div', { class: 'pf-rows' }, H().groups(p).map(row)),
      el('div', { class: 'dlg-footer pf-foot' },
        el('span', { class: 'spacer' }),
        el('button', { type: 'button', class: 'btn', onclick: () => pickFeel('machine') }, 'Machine partout'),
        el('button', { type: 'button', class: 'btn', onclick: () => close(false) }, 'Annuler'),
        el('button', { type: 'button', class: 'btn btn-accent', onclick: () => close(true) }, 'OK')),
    );
    draw();
  }

  function row(g) {
    const col = (g.tracks[0] && g.tracks[0].color) || 'var(--c-blue)';
    const v = g.v.slice();
    const sliders = SLIDERS.map((s) => {
      const out = el('output', {}, s.fmt(v[s.i]));
      const inp = el('input', {
        type: 'range', min: s.min, max: s.max, step: 1, value: v[s.i], 'aria-label': `${s.label} : ${g.name}`,
        oninput: () => {
          v[s.i] = +inp.value;
          out.textContent = s.fmt(v[s.i]);
          H().setGroup(P(), g.key, v);
          if (ctx.onGroup) ctx.onGroup(g.key, v.slice());
          ctx.changed();
          dlg.querySelectorAll('.pf-feel').forEach((b) => b.classList.toggle('on', b.classList.contains('perso')));
          draw();
        },
      });
      return el('label', { class: 'pf-sl' },
        el('span', { class: 'pf-lab' }, s.label, SS.helpTip ? SS.helpTip(s.help || NUANCE_HELP[g.role], s.label) : null, out),
        inp,
        el('span', { class: 'pf-ends' }, el('span', {}, s.ends[0]), el('span', {}, s.ends[1])));
    });
    return el('div', { class: 'pf-row', style: `--k:${col}`, 'data-group': g.key },
      el('div', { class: 'pf-who' }, el('span', { class: 'pf-dot' }), el('b', {}, g.name)),
      el('div', { class: 'pf-sls' }, sliders),
      el('canvas', { class: 'pf-cv', width: 600, height: 108, 'data-group': g.key, title: 'Première mesure : chaque note là où elle sera jouée (écarts grossis ×4), sa hauteur montre sa force' }));
  }

  /** Dessin de la première mesure : traits = temps de la grille ; chaque note à sa place jouée, hauteur = force. */
  function draw() {
    if (!dlg || !dlg.open) return;
    const p = P();
    const spb = SS.stepsPerBeat(p);
    const bar = SS.stepsPerBar(p);
    const sd = 60 / (p.tempo || 120) / spb;
    const css = getComputedStyle(document.documentElement);
    const grid = css.getPropertyValue('--c-line-strong').trim() || '#55555c';
    const fine = css.getPropertyValue('--c-panel-2').trim() || '#2c2c30';
    H().groups(p).forEach((g) => {
      const c = dlg.querySelector(`canvas[data-group="${CSS.escape(g.key)}"]`);
      if (!c) return;
      const x2 = c.getContext('2d');
      const W = c.width;
      const Hh = c.height;
      x2.clearRect(0, 0, W, Hh);
      const px = (st) => 8 + (st / bar) * (W - 16);
      for (let s = 0; s <= bar; s++) {
        x2.fillStyle = s % spb === 0 ? grid : fine;
        x2.fillRect(px(s), 0, s % spb === 0 ? 2 : 1, Hh);
      }
      g.tracks.forEach((t) => {
        const notes = [];
        if (t.type === 'drum') (t.steps || []).forEach((v, st) => st < bar && v > 0 && notes.push({ st, v }));
        else (SS.playEvents ? SS.playEvents(p, t) : t.events || []).forEach((ev) => ev.step < bar && notes.push({ st: ev.step + (ev.shift || 0), v: ev.vel || 0.8 }));
        x2.fillStyle = t.color || g.tracks[0].color || '#8fc3ff';
        notes.forEach((n) => {
          const h = H().play(p, t, n.st, 0, 0);
          const dt = (H().bypass ? 0 : (t.nudge || 0) / 1000) + (h ? h.dt : 0);
          const v = Math.min(1, n.v * (h ? h.vk : 1));
          const x = px(n.st) + (dt / sd) * ((W - 16) / bar) * 4;
          const hh = (Hh - 8) * v;
          x2.fillRect(x - 3, Hh - hh, t.type === 'drum' ? 4 : 6, hh);
        });
      });
    });
  }

  const playing = () => !!(SS.audio && SS.audio.isPlaying && SS.audio.isPlaying());
  function togglePlay() {
    const b = /** @type {HTMLElement | null} */ (document.querySelector('#play'));
    if (b) b.click();
    setTimeout(() => {
      const pb = dlg && dlg.querySelector('.pf-play');
      if (!pb) return;
      pb.textContent = playing() ? '■' : '▶';
      pb.classList.toggle('on', playing());
    }, 150);
  }
  function setBypass(on) {
    H().bypass = on;
    render();
  }
  function pickFeel(id) {
    H().applyFeel(P(), id);
    if (ctx.onFeel) ctx.onFeel(id);
    ctx.changed();
    render();
  }

  function open(c) {
    if (!SS.humanize) return;
    if (!dlg) build();
    ctx = c;
    const p = P();
    snap = { groove: { ...(p.groove || {}) }, tracks: p.tracks.map((t) => ({ t, nudge: t.nudge, feel: t.feel ? { ...t.feel } : undefined })) };
    H().bypass = false;
    render();
    dlg.showModal();
  }
  function close(ok) {
    if (!dlg || !dlg.open) return;
    H().bypass = false;
    if (!ok && snap) {
      const p = P();
      p.groove = snap.groove;
      snap.tracks.forEach(({ t, nudge, feel }) => {
        if (nudge) t.nudge = nudge;
        else delete t.nudge;
        if (feel) t.feel = feel;
        else delete t.feel;
      });
      ctx.changed();
    }
    snap = null;
    dlg.close();
    const c = ctx;
    if (c && c.onClose) c.onClose(ok);
  }

  return { open, close, feelName, isOpen: () => !!(dlg && dlg.open), draw };
})();
