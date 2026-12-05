/* Assistant « Nouvelle chanson », musicien Ambient (piste générative, js/ambient.js) : présence, mouvement et hasard par scène, courbe sur toute la chanson.
 * Sorti de js/band.js sans changement de comportement : SS.bandAmbient(ctx) reçoit au premier usage les outils
 * de band.js (état S, rendu, parties des scènes…) et rend les fonctions que band.js appelle. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js. */
'use strict';

SS.bandAmbient = (ctx) => {
  const { partOf, mutedIn, S, nameOf, putPart, partChanged, wizSong, h, secColor, BG, ambMod, muById, ambInfo, group, baseNameOf, listenProject, musState, partHead, partCheck, putOff, partSeg, AMB_SPACE } = ctx;
  /* --- Musicien Ambient (piste générative, js/ambient.js) : présence, mouvement et hasard par scène, courbe sur toute la chanson ---
   * Réglages de la scène : parts[sec].inst[id].amb = { p, mv, r } (voir js/bandsong.js, ambientCurves) ; off : il se tait.
   * Réglages du module pour toute la chanson : dans le groupe (ms.mod, ms.amb, ms.space ; ms.drawn : courbe de présence dessinée). */
  const AMB_P = [['far', 'Lointain', 'Un fond à peine audible'], ['soft', 'Discret', 'Derrière les autres'], ['mid', 'Présent', 'Bien là, à sa place'], ['front', 'Premier plan', 'Il porte la scène']];
  const AMB_MV = [
    ['stable', 'Stable', 'M1 6H25', 'La même présence toute la scène'],
    ['up', 'Monte', 'M1 11L25 1', 'Entre en fondu'],
    ['down', 'Descend', 'M1 1L25 11', 'Sort en fondu'],
    ['breathe', 'Respire', 'M1 11Q13 -5 25 11', 'Gonfle puis se retire lentement'],
  ];
  const ambSet = (sc, T) => (partOf(sc.sec, T) || {}).amb || {};
  function ambSub(x, T) {
    if (mutedIn(x.sec, T)) return 'se tait';
    const a = SS.bandSong.ambientOf(S.wiz.parts, x.sec, T.key);
    return `${nameOf(AMB_P, a.p)} · ${nameOf(AMB_MV, a.mv).toLowerCase()}`;
  }
  function ambEdit(sc, T, patch, focus) {
    const o = { ...ambSet(sc, T), ...patch };
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    putPart(sc.sec, T, { amb: Object.keys(o).length ? o : undefined });
    partChanged(focus);
  }
  /** Le module d'un musicien Ambient a changé (son, réglages, courbe dessinée) : la chanson est refaite. */
  function ambChanged(focus) {
    if (S.wiz) S.wiz.sig = null;
    partChanged(focus);
  }
  /** Frise « Présence sur toute la chanson » : les blocs de l'arrangement, la courbe (celle des scènes, ou dessinée à la souris). */
  function ambFrise(sc, T, ms) {
    const { res } = wizSong();
    const NS = 'http://www.w3.org/2000/svg';
    const W = 1000;
    const HT = 100;
    const TOP = 0;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${HT}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('class', 'bwam-frise');
    svg.id = 'bwAmbFrise';
    const blocks = [];
    res.song.forEach((b) => {
      const x = res.scenes.find((y) => y.id === b.scene);
      if (x) for (let i = 0; i < Math.max(1, b.repeat || 1); i++) blocks.push(x);
    });
    const total = blocks.reduce((a, b) => a + b.bars, 0) || 1;
    let x0 = 0;
    const add = (name, attrs, text) => {
      const n = document.createElementNS(NS, name);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (text) n.textContent = text;
      svg.append(n);
      return n;
    };
    // les blocs de l'arrangement (en HTML : le texte ne s'étire pas avec la frise)
    const row = h('div', { class: 'bwam-blocks' }, ...blocks.map((b) => h('span', { class: 'bwam-blk' + (b.sec === sc.sec ? ' on' : ''), style: `flex:${b.bars};--bc:${secColor(b.sec)}`, title: `${b.name} · ${b.bars} mesures` }, b.name)));
    blocks.forEach((b) => {
      const w = (b.bars / total) * W;
      if (b.sec === sc.sec) add('rect', { x: x0, y: TOP, width: w, height: HT - TOP, class: 'bwam-cur' });
      x0 += w;
    });
    const PN = SS.ambient.PN;
    const auto = (res.ambient && res.ambient[T.col.id] && res.ambient[T.col.id].presence) || new Array(PN).fill(0.8);
    let cur = (ms.drawn || auto).slice();
    const yOf = (v) => HT - 2 - v * (HT - TOP - 6);
    const pts = () => cur.map((v, i) => `${(i / (PN - 1)) * W},${yOf(v)}`).join(' ');
    const area = add('polygon', { class: 'bwam-area', points: `0,${HT} ${pts()} ${W},${HT}` });
    const line = add('polyline', { class: 'bwam-line' + (ms.drawn ? ' drawn' : ''), points: pts() });
    let down = false;
    const at = (e) => {
      const r = svg.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const y = Math.max(0, Math.min(1, (HT - 2 - ((e.clientY - r.top) / r.height) * HT) / (HT - TOP - 6)));
      const i = Math.round(x * (PN - 1));
      for (let k = -1; k <= 1; k++) if (cur[i + k] !== undefined) cur[i + k] = Math.round(y * 1000) / 1000;
      area.setAttribute('points', `0,${HT} ${pts()} ${W},${HT}`);
      line.setAttribute('points', pts());
      line.classList.add('drawn');
    };
    svg.addEventListener('pointerdown', (e) => {
      down = true;
      svg.setPointerCapture(e.pointerId);
      at(e);
    });
    svg.addEventListener('pointermove', (e) => down && at(e));
    svg.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      ms.drawn = cur.slice();
      ambChanged();
    });
    return h('div', { class: 'bwam-fr' }, row, svg);
  }
  /** Fenêtre « Changer de module » (le musicien garde les réglages de chaque module). */
  function ambModDialog(T, ms) {
    const dlg = h('dialog', { class: 'dlg bwam-dlg', id: 'bwAmbModDlg' });
    const close = () => (dlg.close(), dlg.remove());
    dlg.append(
      h('h3', {}, 'Changer de module', SS.helpTip('Changer de module garde les réglages de l’autre : tu peux revenir en arrière sans rien perdre.', 'Changer de module')),
      h(
        'div',
        { class: 'bwam-mods', role: 'radiogroup', 'aria-label': 'Module' },
        ...BG().AMB_MODS.map((id) => {
          const m = SS.ambient.MODULES[id];
          const on = ambMod(ms) === id;
          return h(
            'button',
            {
              type: 'button', role: 'radio', class: 'bwam-mod' + (on ? ' on' : ''), 'aria-checked': String(on), 'data-mod': id, style: `--mc:var(${m.color})`, title: m.desc,
              onclick: () => {
                const mu = muById(T.musician);
                const prev = ambInfo(ms).label;
                ms.mod = id;
                close();
                if (mu && BG().stripNum(mu.name) === prev) BG().rename(group(), mu.id, BG().freeName(group().list, ambInfo(ms).label, mu.id), baseNameOf(mu));
                ambChanged();
              },
            },
            h('span', { class: 'bwam-ico' }, m.icon),
            h('b', {}, m.label),
            h('small', {}, m.sub)
          );
        })
      ),
      h('div', { class: 'dlg-footer' }, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn', id: 'bwAmbModClose', onclick: close }, 'Fermer'))
    );
    document.body.append(dlg);
    dlg.addEventListener('cancel', () => dlg.remove());
    dlg.showModal();
  }
  /** « Réglages du module… » : la fenêtre de la grille, sur la piste d'écoute (tout s'entend aussitôt) ; à la fermeture, le musicien garde les réglages. */
  function ambSettings(T, ms) {
    const proj = listenProject();
    const t = proj && proj.tracks.find((x) => x.col === T.col.id);
    if (!t) return;
    SS.ambientPanel.open(t, {
      project: () => proj,
      changed: () => {},
      wizard: true,
      onClose: (ok) => {
        if (!ok) return;
        ms.amb = BG().ambOwn(t.ambient);
        ambChanged();
      },
    });
  }
  function ambBody(sc, T) {
    const ms = musState()[T.musician];
    const M = ambInfo(ms);
    const muted = mutedIn(sc.sec, T);
    const a = SS.bandSong.ambientOf(S.wiz.parts, sc.sec, T.key);
    const own = ambSet(sc, T);
    const head = partHead(sc, T, `ambient · ${M.label.toLowerCase()}`, true);
    const friseCard = h(
      'section',
      { class: 'bw-card bwam-card' },
      h(
        'h4',
        { class: 'bwam-h' },
        'Présence sur toute la chanson',
        SS.helpTip('La courbe suit la présence et le mouvement choisis scène par scène. Tu peux aussi la dessiner à la souris : elle devient « retouchée », et ↺ revient à celle des scènes. Dans la grille, c’est la courbe de présence de la piste générative.', 'Présence'),
        ms.drawn
          ? h('span', { class: 'bwam-drawn' }, 'retouchée', h('button', { type: 'button', class: 'btn btn-small', id: 'bwAmbUndraw', title: 'Revenir à la courbe des scènes', onclick: () => (delete ms.drawn, ambChanged()) }, '↺'))
          : null
      ),
      ambFrise(sc, T, ms)
    );
    const play = partCheck('bwp-on-amb', 'Joue dans cette scène', !muted, (on) => (putOff(sc.sec, T, !on), partChanged()));
    const sceneRows = muted
      ? [h('p', { class: 'dlg-hint', id: 'bwAmbMuted' }, `${T.title} se tait dans cette scène.`)]
      : [
          h('div', { class: 'bwp-row' }, partSeg('Présence', 'bwAmbPres', AMB_P, a.p, (v) => ambEdit(sc, T, { p: v === 'mid' ? undefined : v }, `#bwAmbPres [data-v="${v}"]`)), SS.helpTip('Le volume du module dans la scène : Lointain, un fond à peine audible ; Premier plan, il porte la scène.', 'Présence')),
          h(
            'div',
            { class: 'bwp-row' },
            h(
              'div',
              { class: 'bwp-field' },
              h('span', { class: 'bh-lbl' }, 'Mouvement'),
              h(
                'span',
                { class: 'segmented bwam-mv', role: 'radiogroup', 'aria-label': 'Mouvement', id: 'bwAmbMove' },
                ...AMB_MV.map(([v, t, d, tip]) =>
                  h('button', { type: 'button', role: 'radio', class: v === a.mv ? 'active' : '', 'aria-checked': String(v === a.mv), 'data-v': v, title: tip, onclick: () => ambEdit(sc, T, { mv: v === 'stable' ? undefined : v }, `#bwAmbMove [data-v="${v}"]`) }, h('span', { html: `<svg viewBox="0 0 26 12" aria-hidden="true"><path d="${d}"/></svg>` }), t)
                )
              )
            ),
            SS.helpTip('Comment la présence évolue pendant la scène : Monte et Descend font des entrées et sorties en fondu ; Respire gonfle et se retire lentement.', 'Mouvement')
          ),
          h(
            'div',
            { class: 'bwp-row' },
            h(
              'label',
              { class: 'bwp-field bwam-range' },
              h('span', { class: 'bh-lbl' }, 'Hasard'),
              h('input', { type: 'range', id: 'bwAmbRand', min: 0, max: 100, value: Math.round((a.r ?? (ms.amb && typeof ms.amb.rand === 'number' ? ms.amb.rand : 0.5)) * 100), oninput: (e) => (e.target.nextSibling.textContent = `${e.target.value} %`), onchange: (e) => ambEdit(sc, T, { r: +e.target.value / 100 }, '#bwAmbRand') }),
              h('output', {}, `${Math.round((a.r ?? (ms.amb && typeof ms.amb.rand === 'number' ? ms.amb.rand : 0.5)) * 100)} %`)
            ),
            own.r !== undefined ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwAmbRandBack', title: 'Revenir au hasard du module', onclick: () => ambEdit(sc, T, { r: undefined }) }, '↺') : null,
            SS.helpTip('Peu : le module répète ses figures. Beaucoup : il improvise davantage (notes, moments, variations). Réglable par scène : calme dans l’intro, plus libre au sommet.', 'Hasard')
          ),
        ];
    const sceneCard = h('section', { class: 'bw-card bwam-card' }, h('h4', { class: 'bwam-h' }, `Dans « ${sc.name} »`), h('div', { class: 'bwp-row' }, play), ...sceneRows);
    const follow = !ms.amb || ms.amb.follow !== false;
    const space = typeof ms.space === 'number' ? ms.space : AMB_SPACE;
    const modCard = h(
      'section',
      { class: 'bw-card bwam-card' },
      h('h4', { class: 'bwam-h' }, 'Le module, pour toute la chanson', SS.helpTip('Un musicien Ambient = un module, comme une piste générative de la grille. Pour en entendre deux, ajoute un 2e musicien Ambient à l’étape Instruments.', 'Module')),
      h(
        'div',
        { class: 'bwam-modhead', style: `--mc:var(${M.color})` },
        h('span', { class: 'bwam-ico' }, M.icon),
        h('div', {}, h('b', {}, M.label), h('small', {}, M.sub)),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwAmbSettings', onclick: () => ambSettings(T, ms) }, `Réglages du ${M.label}…`),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwAmbChange', onclick: () => ambModDialog(T, ms) }, 'Changer de module…')
      ),
      h(
        'div',
        { class: 'bwp-row' },
        partCheck('bwAmbFollow', 'Suit les accords', follow, (on) => {
          ms.amb = { ...(ms.amb || {}) };
          if (on) delete ms.amb.follow;
          else ms.amb.follow = false;
          ambChanged('#bwAmbFollow');
        }),
        SS.helpTip('Coché : il joue les notes de l’accord de chaque scène (étape Accords). Décoché : toutes les notes de la gamme, plus flottant.', 'Suit les accords'),
        h(
          'label',
          { class: 'bwp-field bwam-range' },
          h('span', { class: 'bh-lbl' }, 'Cosmos'),
          h('input', { type: 'range', id: 'bwAmbSpace', min: 0, max: 100, value: Math.round(space * 100), oninput: (e) => (e.target.nextSibling.textContent = `${e.target.value} %`), onchange: (e) => ((ms.space = +e.target.value / 100), ambChanged('#bwAmbSpace')) }),
          h('output', {}, `${Math.round(space * 100)} %`)
        ),
        SS.helpTip('L’envoi vers la grande réverbe Cosmos, commune à toute la chanson (shimmer, gel). Réglable aussi à l’étape Mix.', 'Cosmos')
      )
    );
    return [head, friseCard, sceneCard, modCard];
  }
  return { AMB_P, AMB_MV, ambSub, ambChanged, ambBody };
};
