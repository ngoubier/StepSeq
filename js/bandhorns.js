/* Assistant « Nouvelle chanson », étape Cuivres : le jeu de la section par scène, puis une ligne par musicien.
 * Sorti de js/band.js sans changement de comportement : SS.bandHorns(ctx) reçoit au premier usage les outils
 * de band.js (état S, rendu, parties des scènes…) et rend les fonctions que band.js appelle. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js. */
'use strict';

SS.bandHorns = (ctx) => {
  const { partOf, mutedIn, putPart, partChanged, musState, groupChanged, S, renderWiz, hformOf, partHead, partCheck, putOff, sectionMotifCard, h, hplayersOf, SPB, hitsHtml, hitCells, motifTargets, partSeg, gridOf, chordOf, toggleMS, silenced } = ctx;
  /* --- Section de cuivres (étape Cuivres) : le jeu de la section par scène, puis une ligne par musicien ---
   * SS.bandSong.build écrit chaque musicien avec SS.horns.write (js/horns.js) et laisse son rapport dans sc.horns[musicien] ;
   * réglages de la scène : parts[sec].inst[musicien].horns = { jeu, nu: p | mf | f, off: [musiciens coupés] }.
   * La formation et les musiciens ajoutés (doublures) valent pour toute la chanson : ms.form, ms.add (une piste chacun). */
  const HN = () => SS.horns;
  const HN_ROLE_C = { lead: 'var(--c-amber)', harm: 'var(--c-blue)', bass: 'var(--c-green)', dbl: 'var(--c-teal)' };
  const hornsSet = (sc, T) => (partOf(sc.sec, T) || {}).horns || {};
  function hornsSub(x, T) {
    if (mutedIn(x.sec, T)) return 'se tait';
    const r = x.horns && x.horns[T.musician];
    const j = r && HN().jeux(r.form).find((y) => y.id === r.jeu);
    return j ? j.label : '';
  }
  function hornsEdit(sc, T, patch, focus) {
    const o = { ...hornsSet(sc, T), ...patch };
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    putPart(sc.sec, T, { horns: Object.keys(o).length ? o : undefined });
    partChanged(focus);
  }
  /** Ajoute (instrument) ou retire (index) un musicien de la section : une piste de plus ou de moins, pour toute la chanson. */
  function hornsMember(T, inst, rm) {
    const ms = musState()[T.musician];
    const add = (ms.add || []).slice();
    if (inst && add.length < 4) add.push(inst);
    if (rm != null) add.splice(rm, 1);
    if (add.length) ms.add = add;
    else delete ms.add;
    groupChanged();
    if (S.wiz) renderWiz();
  }
  function hornsBody(sc, T) {
    const r = sc.horns && sc.horns[T.musician];
    const muted = mutedIn(sc.sec, T);
    const own = hornsSet(sc, T);
    const ms = musState()[T.musician];
    const F = hformOf(ms);
    const head = partHead(sc, T, `cuivres · ${F.label.toLowerCase()}`, true);
    const play = partCheck('bwp-on-horns', 'Joue dans cette scène', !muted, (on) => (putOff(sc.sec, T, !on), partChanged()));
    const motifCard = (fixed) =>
      sectionMotifCard(sc, {
        k: 'hn',
        ids: { card: 'bwHornsMot', fam: 'bwHornsFam', cards: 'bwHornsJeu' },
        title: 'Cuivres',
        cur: r && r.jeu,
        muted: muted || !r,
        play,
        fixed: [h('span', { class: 'bh-info mot-form' }, `Formation : ${F.label} (${hplayersOf(ms).map((p) => p.label.toLowerCase()).join(', ')})`), ...fixed],
        all: HN().jeux(F.id),
        fams: HN().FAMS,
        stars: HN().sceneStars(sc.sec, F.id),
        auto: r && r.auto ? r.jeu : null,
        svg: (id) => hornSvg(id),
        onPick: (id) => hornsPick(id),
        help: SS.helpTip('Le motif de la section dans cette scène. Les motifs marqués ★ conviennent à ce type de scène ; le premier est joué d’office (auto). Les Transitions et fins s’écrivent sur toute la scène : la dernière mesure change. Chaque motif est recalculé sur les accords de la scène, degré par degré : chaque musicien garde son registre. La formation se change à l’étape Instruments. Survolez une carte pour sa description.', 'Motif de la section'),
      });
    if (muted || !r) return [head, motifCard([]), h('p', { class: 'dlg-hint', id: 'bwHornsMuted' }, 'La section se tait dans cette scène.')];
    const spb = SPB();
    const total = sc.bars * spb;
    const players = hplayersOf(ms);
    const off = Array.isArray(own.off) ? own.off : HN().offByDefault(F.id);
    // motifs : la carte Motif commune, chaque carte montre les attaques de la section sur la scène (4 mesures au plus)
    const vb = Math.max(1, Math.min(4, sc.bars));
    const hornSvg = (jeu) => hitsHtml(hitCells(Object.values(HN().write({ form: F.id, add: ms.add || [], jeu, off, model: true, bars: vb, spb: 16, beat: 4 }).lines).flatMap((L) => L.events), vb * 8));
    const hornsPick = (id) => {
      const scenes = motifTargets(sc, T, (x) => !!(x.horns && x.horns[T.musician]));
      scenes.forEach((x) => {
        const rx = x.horns && x.horns[T.musician];
        const a = (rx && rx.autoJeu) || HN().sceneStars(x.sec, F.id)[0];
        putOff(x.sec, T, false);
        const o = { ...hornsSet(x, T), jeu: id === a ? undefined : id };
        Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
        putPart(x.sec, T, { horns: Object.keys(o).length ? o : undefined });
      });
      partChanged(`#bwHornsJeu [data-id="${id}"]`);
    };
    const nu = partSeg('Nuance', 'bwHornsNu', [['p', 'p', 'Doux'], ['mf', 'mf', 'Moyen'], ['f', 'f', 'Fort']], own.nu || 'mf', (v) => hornsEdit(sc, T, { nu: v === 'mf' ? undefined : v }, `#bwHornsNu [data-v="${v}"]`));
    // une ligne par musicien : interrupteur (enregistré), nom, rôle, partie de la scène (accords au-dessus), registre, Muet / Solo
    const colOf = (key) => T.cols.find((c) => ((c.o.band && c.o.band.key) || '').split(':')[1] === key);
    const chords = gridOf(sc).filter((c) => c.step < total).map((c) => {
      let name = '';
      try {
        name = chordOf(sc.key, c).name;
      } catch (e) {}
      return h('span', { style: `left:${((c.step / total) * 100).toFixed(2)}%;width:${((Math.min(c.len, total - c.step) / total) * 100).toFixed(2)}%` }, name);
    });
    const bars = Array.from({ length: sc.bars }, (_, b) => h('i', { class: 'bwhn-bar', style: `left:${((b / sc.bars) * 100).toFixed(2)}%` }));
    let dbl = -1;
    const row = (p) => {
      const L = r.lines[p.id] || { events: [], lo: null, hi: null };
      const on = !off.includes(p.id);
      const c = colOf(p.key);
      const di = p.role === 'dbl' ? ++dbl : -1;
      const color = HN_ROLE_C[p.role];
      const lo = p.lo - 2;
      const hi = p.hi + 2;
      const ms2 = (set, cls, label, tip) => h('button', { type: 'button', class: 'bwor-ms ' + cls + (c && set.has(c.id) ? ' on' : ''), 'aria-pressed': String(!!(c && set.has(c.id))), title: tip, disabled: !c || !on, onclick: () => c && toggleMS(set, [c.id]) }, label);
      return h(
        'div',
        { class: 'bwhn-row' + (on ? '' : ' off') + (c && silenced(c.id) ? ' quiet' : ''), 'data-player': p.id },
        h('button', { type: 'button', class: 'bwor-sw bwhn-sw' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': `${p.label} joue dans la scène`, title: on ? 'Couper ce musicien dans la scène' : 'Faire jouer ce musicien', onclick: () => hornsEdit(sc, T, { off: on ? [...off, p.id] : off.filter((y) => y !== p.id) }, `#bwHornsTable [data-player="${p.id}"] .bwor-sw`) }),
        h('span', { class: 'bwhn-name' }, p.label, di >= 0 ? h('button', { type: 'button', class: 'bwhn-x', title: 'Retirer ce musicien de la section', 'aria-label': `Retirer ${p.label}`, onclick: () => hornsMember(T, null, di) }, '✕') : null),
        h('span', { class: 'bwhn-role', style: `color:${on ? color : 'var(--c-faint)'}` }, on ? HN().ROLE_LABEL[p.role] : 'Coupé'),
        h('span', { class: 'bwhn-lane' }, ...bars, h('i', { class: 'bwhn-ph', hidden: true }), ...(on ? L.events : []).map((e) => h('i', { class: 'bwhn-nt', 'data-s': e.step + (e.shift || 0), 'data-e': e.step + (e.shift || 0) + e.len, style: `left:${(((e.step + (e.shift || 0)) / total) * 100).toFixed(2)}%;width:calc(${((e.len / total) * 100).toFixed(2)}% - 1px);top:${((1 - (e.notes[0] - lo) / (hi - lo)) * 28 + 2).toFixed(1)}px;background:${color}` }))),
        h('span', { class: 'bwhn-rng' }, on && L.lo !== null ? (L.lo === L.hi ? HN().midiName(L.lo) : `${HN().midiName(L.lo)} – ${HN().midiName(L.hi)}`) : '—'),
        h('span', { class: 'bwor-mss' }, ms2(S.wiz.mute, 'm', 'M', 'Muet : écouter sans ce musicien'), ms2(S.wiz.solo, 's', 'S', 'Solo : écouter ce musicien seul'))
      );
    };
    const addSel = h(
      'select',
      { class: 'bwhn-add', id: 'bwHornsAdd', 'aria-label': 'Ajouter un musicien à la section', onchange: (e) => e.target.value && hornsMember(T, e.target.value) },
      h('option', { value: '' }, '+ Musicien'),
      ...Object.entries(HN().INST).map(([k, x]) => h('option', { value: k }, x.label))
    );
    if ((ms.add || []).length >= 4) addSel.disabled = true;
    const table = h(
      'div',
      { class: 'bwar-card bwhn-table', id: 'bwHornsTable', 'data-scene': sc.id, 'data-bars': sc.bars },
      h(
        'div',
        { class: 'bwhn-row bwhn-thead' },
        h('span', {}, SS.helpTip('L’interrupteur fait jouer ou coupe le musicien dans cette scène (c’est enregistré) ; les autres gardent leur partie.', 'Joue dans la scène')),
        h('span', {}, F.label),
        h('span', {}, 'Rôle'),
        h('span', { class: 'bwhn-chs' }, ...chords),
        h('span', {}, 'Registre'),
        h('span', { class: 'bwor-mss' }, SS.helpTip('M (muet) et S (solo) servent seulement à écouter : rien n’est réécrit.', 'Muet et Solo'))
      ),
      ...players.map(row),
      h('div', { class: 'bwhz-legend' }, ...['lead', 'harm', 'bass', 'dbl'].filter((k) => players.some((p) => p.role === k)).map((k) => h('span', {}, h('i', { class: 'bwhz-sw', style: `background:${HN_ROLE_C[k]}` }), HN().ROLE_LABEL[k])))
    );
    return [
      head,
      motifCard([h('span', { class: 'spacer' }), nu, addSel, SS.helpTip('Ajoute un musicien à la section (4 au plus), pour toute la chanson : il double la voix la plus proche de son registre, sur sa propre piste. La formation se change à l’étape Instruments.', 'Ajouter un musicien')]),
      table,
    ];
  }
  return { hornsSub, hornsBody };
};
