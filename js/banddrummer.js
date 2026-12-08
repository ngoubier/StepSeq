/*
 * Assistant « Nouvelle chanson », étape Batterie : la carte « Batteur » (batteur virtuel, maquette validée le 2026-12-08).
 * Un personnage (js/drummer.js) choisi dans la liste, et un pavé simple ↔ complexe / doux ↔ fort : un point par scène.
 * Cliquer (ou glisser) sur le pavé fait jouer la scène par le batteur ; il écrit la partie habituelle de la scène
 * (grille edits, fill, crash) avec player = { x, y }. Toucher ensuite la grille ou le motif rend la main (player effacé,
 * voir putPart dans js/banddrums.js).
 *
 * Réglages du musicien (pour toute la chanson) : musState()[T.musician].player = { id, fills (0..1), perc (bool) } ;
 * choisir un batteur prend aussi son kit (ms.kit).
 *
 * SS.bandDrummer(ctx) : ctx = { S, h, B, SPB, kindOf, partOf, putPart, partChanged, musState, kitLanes, meterLib, isBuild,
 * wizSong, mixSync, dropListen } (donnés par js/banddrums.js) ; rend { card(sc, T), sub(d, T), face(d), api } ;
 * api (pour Claude, js/bandclaude.js) : choose(T, { id, fills, perc }), place(sec, T, x, y), follow(T), state(T).
 */
window.SS = window.SS || {};
/** La carte « Batteur » est-elle affichée ? (Options › Affichage, « Batteur virtuel dans l'Assistant », oui par défaut) */
SS.drummerShown = () => {
  try {
    return localStorage.getItem('stepseq.drummer') !== '0';
  } catch (_) {
    return true;
  }
};
SS.bandDrummer = (ctx) => {
  const { S, h, B, SPB, kindOf, partOf, putPart, partChanged, musState, kitLanes, meterLib, isBuild, wizSong, mixSync, dropListen } = ctx;
  const D = SS.drummer;

  /** Visage dessiné (SVG, couleurs de la palette) : fond, peau, cheveux, coupe. */
  function face(d, cls = 'bdr-face') {
    const [bg, skin, hair, cut] = d.look;
    const v = (c) => `var(--c-${c})`;
    const hairs = [
      `<path d="M18 26c-1-11 6-16 12-16s14 4 12 16c-2-6-6-8-12-8s-10 2-12 8z" fill="${v(hair)}"/>`,
      `<path d="M16 40c-4-18 3-30 14-30s18 12 14 30l-4-2c2-10-1-18-10-18s-12 8-10 18z" fill="${v(hair)}"/>`,
      `<circle cx="30" cy="9" r="6" fill="${v(hair)}"/><path d="M18 26c-1-11 6-15 12-15s14 4 12 15c-2-6-6-8-12-8s-10 2-12 8z" fill="${v(hair)}"/>`,
      `<path d="M17 24c0-10 6-15 13-15s13 5 13 15z" fill="${v(hair)}"/><rect x="16" y="21" width="28" height="5" rx="2.5" fill="${v(hair)}"/>`,
    ];
    return h('span', {
      class: cls,
      'aria-hidden': 'true',
      html: `<svg viewBox="0 0 60 60"><rect width="60" height="60" fill="${v(bg)}"/><path d="M10 60c2-14 10-19 20-19s18 5 20 19z" fill="var(--c-panel-2)"/><rect x="25" y="34" width="10" height="9" rx="3" fill="${v(skin)}"/><ellipse cx="30" cy="27" rx="11" ry="13" fill="${v(skin)}"/>${hairs[cut] || hairs[0]}<circle cx="26" cy="28" r="1.3" fill="var(--c-bg-deep)"/><circle cx="34" cy="28" r="1.3" fill="var(--c-bg-deep)"/><path d="M27 34q3 2 6 0" stroke="var(--c-bg-deep)" stroke-width="1.2" fill="none" stroke-linecap="round"/></svg>`,
    });
  }

  /** Réglages du batteur (toute la chanson). */
  function settings(T) {
    const ms = musState()[T.musician] || {};
    const p = ms.player || {};
    return { ms, id: D.byId(p.id || D.forStyle(S.styleId).id).id, fills: p.fills ?? 0.4, perc: !!p.perc, chosen: !!p.id };
  }
  /** Scènes de la chanson (une par section), dans l'ordre. */
  function sections() {
    const res = (wizSong && wizSong().res) || S.wiz.res;
    const seen = new Set();
    return ((res && res.scenes) || []).filter((x) => !seen.has(x.sec) && seen.add(x.sec));
  }
  const driven = (sec, T) => {
    const d = partOf(sec, T);
    return d && d.player && d.edits ? d.player : null;
  };
  /** La partie de la scène jouée par le batteur au point (x, y). */
  function partAt(sec, T, x, y) {
    const st = settings(T);
    const kit = kitLanes(T).map((l) => ({ key: l.key, snd: l.snd }));
    const { base, ...part } = D.play({ drummer: st.id, x, y, fills: st.fills, perc: st.perc, kit, spb: SPB(), lib: SS.DRUM_PATTERNS, meter: meterLib(), seed: sec });
    return part;
  }
  function apply(sec, T, x, y) {
    putPart(sec, T, partAt(sec, T, x, y));
  }
  /** Rejoue toutes les scènes tenues par le batteur (autre batteur, fills, percussions). */
  function replay(T) {
    sections().forEach((x) => {
      const p = driven(x.sec, T);
      if (p) apply(x.sec, T, p.x, p.y);
    });
  }
  function setPlayer(T, patch, focus) {
    choose(T, patch);
    partChanged(focus);
  }
  /** Change le batteur ou ses réglages (toute la chanson) et rejoue ses scènes, sans redessiner. */
  function choose(T, patch) {
    const st = settings(T);
    st.ms.player = { id: st.id, fills: st.fills, perc: st.perc, ...patch };
    if (patch.id) {
      st.ms.kit = D.byId(patch.id).kit; // le batteur vient avec son kit
      if (S.wiz.mix && mixSync) mixSync();
      if (dropListen) dropListen();
    }
    replay(T);
  }
  /** « ✦ Suivre la chanson » : chaque scène à la place conseillée par son type (les montées gardent leur progression). */
  function followSong(T) {
    followAll(T);
    partChanged('#bdrFollow');
  }
  function followAll(T) {
    sections().forEach((x) => {
      if (isBuild(x)) return;
      const f = D.follow(kindOf(x.sec));
      apply(x.sec, T, f.x, f.y);
    });
    const st = settings(T);
    if (!st.chosen) st.ms.player = { id: st.id, fills: st.fills, perc: st.perc };
  }

  /** Le pavé : les autres scènes en étiquettes, la ligne de la chanson, le point de la scène. */
  function padView(sc, T) {
    const cur = driven(sc.sec, T);
    const sugg = D.follow(kindOf(sc.sec));
    const at = cur || sugg;
    const pts = [];
    const others = sections().map((x) => {
      const p = driven(x.sec, T);
      if (p) pts.push(`${p.x * 100},${(1 - p.y) * 100}`);
      if (!p || x.sec === sc.sec) return null;
      return h('span', { class: 'bdr-oth', style: `left:${p.x * 100}%;top:${(1 - p.y) * 100}%` }, x.name);
    });
    const dot = h('span', { class: 'bdr-dot' + (cur ? '' : ' idle'), style: `left:${at.x * 100}%;top:${(1 - at.y) * 100}%` });
    const pad = h(
      'div',
      { class: 'bdr-pad', id: 'bdrPad', role: 'slider', tabindex: '0', 'aria-label': 'Jeu du batteur : gauche simple, droite complexe, bas doux, haut fort', 'aria-valuetext': `${D.describe(at.x, at.y).c}, ${D.describe(at.x, at.y).f}` },
      h('span', { class: 'bdr-trail', html: pts.length > 1 ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${pts.join(' ')}" vector-effect="non-scaling-stroke"/></svg>` : '' }),
      ...others,
      dot
    );
    const pos = (e) => {
      const r = pad.getBoundingClientRect();
      return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height)) };
    };
    let last = null;
    pad.addEventListener('pointerdown', (e) => {
      if (pad.setPointerCapture) pad.setPointerCapture(e.pointerId);
      last = pos(e);
      dot.style.left = `${last.x * 100}%`;
      dot.style.top = `${(1 - last.y) * 100}%`;
      dot.classList.remove('idle');
    });
    pad.addEventListener('pointermove', (e) => {
      if (!last) return;
      last = pos(e);
      dot.style.left = `${last.x * 100}%`;
      dot.style.top = `${(1 - last.y) * 100}%`;
    });
    pad.addEventListener('pointerup', () => {
      if (!last) return;
      const p = last;
      last = null;
      apply(sc.sec, T, p.x, p.y);
      partChanged('#bdrPad');
    });
    // clavier : flèches = petits pas, Entrée = le batteur joue la scène au point affiché
    pad.addEventListener('keydown', (e) => {
      const k = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1], Enter: [0, 0] }[e.key];
      if (!k) return;
      e.preventDefault();
      const c = (v) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
      apply(sc.sec, T, c(at.x + k[0]), c(at.y + k[1]));
      partChanged('#bdrPad');
    });
    return h('div', { class: 'bdr-padwrap' }, h('span', { class: 'bdr-ax t' }, 'Fort'), h('span', { class: 'bdr-ax b' }, 'Doux'), h('span', { class: 'bdr-ax l' }, 'Simple'), h('span', { class: 'bdr-ax r' }, 'Complexe'), pad);
  }

  const FILL_NAMES = [[0.12, 'jamais'], [0.45, 'fin de scène'], [0.75, '1 mesure sur 8'], [1.01, '1 mesure sur 4']];
  const fillName = (v) => FILL_NAMES.find(([lim]) => v < lim)[1];

  function card(sc, T) {
    if (isBuild(sc)) return null; // montée : sa progression de roulement se règle plus bas
    const st = settings(T);
    const d = D.byId(st.id);
    const kit = (B().KITS[d.kit] || {}).label || d.kit;
    const cur = driven(sc.sec, T);
    const part = partOf(sc.sec, T) || {};
    const took = !cur && (part.edits || part.pattern);
    const desc = cur ? D.describe(cur.x, cur.y) : null;
    const open = S.wiz.drRoster === T.id;
    const roster = open
      ? h(
          'div',
          { class: 'bdr-roster', role: 'radiogroup', 'aria-label': 'Batteurs' },
          ...D.DRUMMERS.map((x) =>
            h(
              'button',
              { type: 'button', role: 'radio', class: 'bdr-pick' + (x.id === d.id ? ' on' : ''), 'aria-checked': String(x.id === d.id), 'data-drummer': x.id, title: `${x.style} · ${(B().KITS[x.kit] || {}).label || x.kit}`, onclick: () => ((S.wiz.drRoster = null), setPlayer(T, { id: x.id }, '#bdrWho')) },
              face(x),
              h('b', {}, x.name),
              h('small', {}, x.style)
            )
          )
        )
      : null;
    const who = h(
      'div',
      { class: 'bdr-who' },
      face(d, 'bdr-face big'),
      h(
        'div',
        { class: 'bdr-id' },
        h('b', { class: 'bdr-name' }, d.name),
        h('span', {}, d.style),
        h('span', { class: 'bdr-kit' }, kit),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bdrWho', 'aria-expanded': String(open), onclick: () => ((S.wiz.drRoster = open ? null : T.id), partChanged('#bdrWho')) }, open ? 'Fermer' : 'Changer de batteur')
      )
    );
    const fillIn = h('input', {
      type: 'range',
      id: 'bdrFills',
      min: 0,
      max: 100,
      value: Math.round(st.fills * 100),
      'aria-label': 'Fills',
      oninput: (e) => (fillOut.textContent = fillName(e.target.value / 100)),
      onchange: (e) => setPlayer(T, { fills: e.target.value / 100 }, '#bdrFills'),
    });
    const fillOut = h('span', { class: 'bdr-val' }, fillName(st.fills));
    const state = cur
      ? h('span', { class: 'bdr-state', role: 'status' }, h('b', {}, `${desc.c}, ${desc.f}`), ` · ${desc.how}`)
      : took
        ? h('span', { class: 'bdr-state', role: 'status' }, 'Tu as la main sur cette scène')
        : h('span', { class: 'bdr-state muted', role: 'status' }, `${d.name} ne joue pas encore cette scène`);
    const ctl = h(
      'div',
      { class: 'bdr-ctl' },
      state,
      h('label', { class: 'bdr-row' }, h('span', { class: 'bh-lbl' }, 'Fills'), fillIn, fillOut),
      h('label', { class: 'bdr-row' }, h('input', { type: 'checkbox', id: 'bdrPerc', checked: st.perc, onchange: (e) => setPlayer(T, { perc: e.target.checked }, '#bdrPerc') }), h('span', {}, 'Percussions'), SS.helpTip('Tambourin, shaker ou congas selon le batteur. S’il manque une percussion au kit, elle apparaît en pointillés sous la grille : un clic l’ajoute.', 'Percussions')),
      h(
        'div',
        { class: 'bdr-btns' },
        h('button', { type: 'button', class: 'btn btn-small', id: 'bdrFollow', title: 'Place chaque scène d’après son énergie : intro douce, couplet moyen, refrain fort, pont plus simple', onclick: () => followSong(T) }, '✦ Suivre la chanson'),
        !cur ? h('button', { type: 'button', class: 'btn btn-small', id: 'bdrPlay', onclick: () => (apply(sc.sec, T, D.follow(kindOf(sc.sec)).x, D.follow(kindOf(sc.sec)).y), partChanged('#bdrPad')) }, took ? `↺ Rendre à ${d.name}` : `${d.name} joue cette scène`) : null
      )
    );
    return h(
      'section',
      { class: 'bwp-card bw-card bdr', id: 'bdrCard', 'data-drummer': d.id, 'data-driven': cur ? '1' : '0' },
      h('div', { class: 'bwp-ch' }, h('b', {}, 'Batteur'), SS.helpTip('Choisis un batteur, puis place le point sur le pavé : à gauche simple, à droite complexe, en bas doux, en haut fort. Chaque scène a son point ; le batteur choisit ses rythmes, ses nuances, ses notes fantômes et ses fills. Modifier la grille ou choisir un motif plus bas te rend la main.', 'Batteur')),
      h('div', { class: 'bdr-body' }, who, padView(sc, T), ctl),
      roster
    );
  }

  /** Ligne de la scène (colonne des scènes) quand le batteur la joue, sinon null. */
  function sub(d, T) {
    if (!d || !d.player || !d.edits) return null;
    const x = D.describe(d.player.x, d.player.y);
    return `${D.byId(settings(T).id).name} · ${x.c}, ${x.f}`;
  }

  /** État du batteur pour Claude : { batteur, style, kit, fills, percussions, scenes: [{ scene, sec, x, y } | joue: false] }. */
  function state(T) {
    const st = settings(T);
    const d = D.byId(st.id);
    return {
      batteur: d.name,
      id: d.id,
      style: d.style,
      kit: (B().KITS[d.kit] || {}).label || d.kit,
      fills: Math.round(st.fills * 100) / 100,
      percussions: st.perc,
      scenes: sections().map((x) => {
        const p = driven(x.sec, T);
        return p ? { scene: x.name, sec: x.sec, x: p.x, y: p.y, jeu: `${D.describe(p.x, p.y).c}, ${D.describe(p.x, p.y).f}` } : { scene: x.name, sec: x.sec, batteur: false };
      }),
    };
  }

  return { card, sub, face, api: { choose, place: apply, follow: followAll, state } };
};
