/* Assistant « Nouvelle chanson », étape Orchestration : densité et jeux de cordes par scène, puis une ligne par pupitre (joue / coupé, rôle, registre, pourquoi, Muet / Solo).
 * Sorti de js/band.js sans changement de comportement : SS.bandOrch(ctx) reçoit au premier usage les outils
 * de band.js (état S, rendu, parties des scènes…) et rend les fonctions que band.js appelle. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js. */
'use strict';

SS.bandOrch = (ctx) => {
  const { $, partOf, mutedIn, putPart, partChanged, ensOf, musState, partHead, partCheck, putOff, h, partSeg, toggleMS, silenced, S, renderWiz, motifScope, motifTargets, SPB, gridOf, chordOf } = ctx;
  /* --- Orchestre (étape Orchestration) : densité par scène, puis une ligne par pupitre (joue / coupé, rôle, registre, pourquoi, Muet / Solo) ---
   * SS.bandSong.build écrit chaque pupitre avec SS.orchestra.orchestrate et laisse son rapport dans sc.orch[musicien] ;
   * réglages de la scène : parts[sec].inst[musicien].orch = { level: light | mid | full, off: [pupitres coupés] }. */
  const OR = () => SS.orchestra;
  const ORCH_ROLE_C = { melody: '#9b5cff', counter: '#13c2a3', harmony: '#4f6bff', bass: '#3fcf3f', pad: '#c9a227', arp: '#ff8fc8', motor: '#ff6a3d', stabs: '#ffb020', accent: '#e8d36a', tacet: '#55555f', tenue: 'var(--c-blue)', offbeat: 'var(--c-teal)', hits: 'var(--c-teal)', riff: 'var(--c-amber)', rise: 'var(--c-amber)', run: 'var(--c-amber)', trem: 'var(--c-pink)' };
  const orchSet = (sc, T) => (partOf(sc.sec, T) || {}).orch || {};
  function orchSub(x, T) {
    if (mutedIn(x.sec, T)) return 'muet';
    const r = x.orch && x.orch[T.musician];
    if (!r) return '';
    const L = OR().LEVELS.find((l) => l.id === r.level);
    if (r.view && SS.orchJeux.JEU[r.jeu]) return `${L ? L.label : r.level} · ${SS.orchJeux.JEU[r.jeu].label}`;
    const n = Object.values(r.lines).filter((l) => l.role !== 'tacet').length;
    return `${L ? L.label : r.level} · ${n} pupitre${n > 1 ? 's' : ''}`;
  }
  function orchEdit(sc, T, patch, focus) {
    const o = { ...orchSet(sc, T), ...patch };
    Object.keys(o).forEach((k) => (o[k] === undefined || (Array.isArray(o[k]) && !o[k].length)) && delete o[k]);
    putPart(sc.sec, T, { orch: Object.keys(o).length ? o : undefined });
    partChanged(focus);
  }
  function orchBody(sc, T) {
    const r = sc.orch && sc.orch[T.musician];
    const muted = mutedIn(sc.sec, T);
    const own = orchSet(sc, T);
    const ens = ensOf(musState()[T.musician]);
    const head = partHead(sc, T, `orchestre · ${ens.label.toLowerCase()}`, true);
    const play = partCheck('bwp-on-orch', 'Joue dans cette scène', !muted, (on) => (putOff(sc.sec, T, !on), partChanged()));
    if (muted || !r) return [head, SS.orchJeux ? orchMotifCard(sc, T, r, ens, play, []) : h('div', { class: 'bwp-row' }, play), h('p', { class: 'dlg-hint', id: 'bwOrchMuted' }, 'L’orchestre se tait dans cette scène.')];
    const lvl = partSeg('Densité', 'bwOrchLevel', [['auto', `Auto · ${OR().LEVELS.find((l) => l.id === r.level).label}`, 'D’après l’énergie de la scène'], ...OR().LEVELS.map((l) => [l.id, l.label, l.text])], own.level || 'auto', (v) => orchEdit(sc, T, { level: v === 'auto' ? undefined : v }, `#bwOrchLevel [data-v="${v}"]`));
    const off = own.off || [];
    const lvlHelp0 = SS.helpTip('Auto suit l’énergie de la scène. La densité dit combien l’orchestre pèse : légère, sans contrebasses ; pleine, contrebasses doublées à l’octave grave. Le motif dit comment les cordes jouent.', 'Densité');
    if (r.view) return [head, SS.orchJeux ? orchMotifCard(sc, T, r, ens, play, [h('span', { class: 'spacer' }), lvl, lvlHelp0]) : h('div', { class: 'bwp-row bwor-ctl' }, play, lvl, lvlHelp0), orchJeuTable(sc, T, r, ens, off)];
    const L0 = OR().LEVELS.find((l) => l.id === r.level);
    const lvlHelp = SS.helpTip(`Auto suit l’énergie de la scène. ${L0.label} : ${L0.text}. Les cuivres (sauf le cor) attendent les scènes fortes.`, 'Densité');
    // À voir : un badge (clic : les pupitres concernés s'allument) ; chaque ligne concernée porte son ⚠
    const warns = r.items.filter((i) => i.kind === 'warn');
    const warnOf = (id) => warns.filter((i) => (i.parts || []).includes(id));
    const items = h(
      'button',
      { type: 'button', class: 'bwor-badge' + (warns.length ? ' warn' : ' ok'), id: 'bwOrchItems', title: r.items.map((i) => i.text).join('\n'), 'aria-pressed': 'false', onclick: (e) => {
        const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
        e.currentTarget.setAttribute('aria-pressed', String(on));
        $('#bwOrchTable')?.classList.toggle('flash', on);
      } },
      warns.length ? `⚠ À voir · ${warns.length}` : '✓ Rien à voir'
    );
    // une ligne par pupitre, rangés par famille : interrupteur (enregistré), rôle, registre, pourquoi, ⚠, Muet / Solo (écoute)
    const LO = 26;
    const HI = 100;
    const cl = (m) => Math.max(LO, Math.min(HI, m));
    const x = (m) => `${(((cl(m) - LO) / (HI - LO)) * 100).toFixed(2)}%`;
    const w = (a, b) => `${(((cl(b) - cl(a)) / (HI - LO)) * 100).toFixed(2)}%`;
    const colOf = (id) => T.cols.find((c) => ((c.o.band && c.o.band.key) || '').split(':')[1] === id);
    const FAMS = [['bois', 'Bois'], ['cuivres', 'Cuivres'], ['cordes', 'Cordes'], ['synthé', 'Synthé'], ['cordes pincées', 'Harpe et claviers'], ['claviers', 'Harpe et claviers']];
    const famLabel = (id) => (FAMS.find(([f]) => f === OR().PART[id].fam) || [0, 'Autres'])[1];
    const order = [...new Set(FAMS.map((f) => f[1])), 'Autres'];
    const groups = order.map((g) => [g, ens.parts.filter((id) => famLabel(id) === g)]).filter(([, ids]) => ids.length);
    const row = (id) => {
      const p = OR().PART[id];
      const L = r.lines[id];
      const on = !off.includes(id);
      const c = colOf(id);
      const ws = warnOf(id);
      const role = on ? OR().ROLE_LABEL[L.role] : 'Coupé';
      const color = on ? ORCH_ROLE_C[L.role] : ORCH_ROLE_C.tacet;
      let wi = null;
      if (ws.length) {
        wi = SS.helpTip(ws.map((i) => `${i.text} ${i.hint || ''}`.trim()).join(' '), `À voir : ${p.label}`);
        wi.classList.add('bwor-wi');
        wi.textContent = '⚠';
      }
      const ms = (set, cls, label, tip) => h('button', { type: 'button', class: 'bwor-ms ' + cls + (c && set.has(c.id) ? ' on' : ''), 'aria-pressed': String(!!(c && set.has(c.id))), title: tip, disabled: !c || !on, onclick: () => c && toggleMS(set, [c.id]) }, label);
      return h(
        'div',
        { class: 'bwor-row' + (on ? '' : ' off') + (L.role === 'tacet' ? ' tacet' : '') + (ws.length ? ' warn' : '') + (c && silenced(c.id) ? ' quiet' : ''), 'data-part': id },
        h('button', { type: 'button', class: 'bwor-sw' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': `${p.label} joue dans la scène`, title: on ? 'Couper ce pupitre dans la scène' : 'Faire jouer ce pupitre', onclick: () => orchEdit(sc, T, { off: on ? [...off, id] : off.filter((y) => y !== id) }, `#bwOrchTable [data-part="${id}"] .bwor-sw`) }),
        h('span', { class: 'bwor-name' }, p.label),
        h('span', { class: 'bwor-role', style: `color:${color}` }, role),
        h(
          'span',
          { class: 'bwor-reg' },
          h(
            'span',
            { class: 'bwor-lane' },
            h('i', { class: 'bwor-tess', style: `left:${x(p.lo)};width:${w(p.lo, p.hi)}` }),
            h('i', { class: 'bwor-comf', style: `left:${x(p.clo)};width:${w(p.clo, p.chi)}` }),
            on && L.lo !== null ? h('i', { class: 'bwor-part', style: `left:${x(L.lo)};width:max(4px, ${w(L.lo, L.hi)});background:${ORCH_ROLE_C[L.role]}` }) : null
          ),
          h('span', { class: 'bwor-rng' }, on && L.lo !== null ? (L.lo === L.hi ? OR().midiName(L.lo) : `${OR().midiName(L.lo)} – ${OR().midiName(L.hi)}`) : '—')
        ),
        h('span', { class: 'bwor-why' }, on ? L.why : ''),
        h('span', { class: 'bwor-wcell' }, wi),
        h('span', { class: 'bwor-mss' }, ms(S.wiz.mute, 'm', 'M', 'Muet : écouter sans ce pupitre'), ms(S.wiz.solo, 's', 'S', 'Solo : écouter ce pupitre seul'))
      );
    };
    const axis = h('span', { class: 'bwor-axis' }, ...[36, 48, 60, 72, 84, 96].map((m) => h('span', { style: `left:${x(m)}` }, OR().midiName(m))));
    const table = h(
      'div',
      { class: 'bwar-card bwor-table', id: 'bwOrchTable' },
      h(
        'div',
        { class: 'bwor-row bwor-thead' },
        h('span', {}, SS.helpTip('L’interrupteur fait jouer ou coupe le pupitre dans cette scène. C’est enregistré : l’orchestration se réécrit et les autres pupitres reprennent son rôle.', 'Joue dans la scène')),
        h('span', {}, 'Pupitre'),
        h('span', {}, 'Rôle'),
        h('span', { class: 'bwor-reg-h' }, h('span', {}, 'Registre', SS.helpTip('Gris foncé : tessiture de l’instrument. Gris clair : zone confortable, où il sonne sans forcer. En couleur : les notes qu’il joue dans cette scène.', 'Registre')), axis),
        h('span', {}, 'Pourquoi'),
        h('span', {}),
        h('span', { class: 'bwor-mss' }, SS.helpTip('M (muet) et S (solo) servent seulement à écouter : rien n’est réécrit, les autres pupitres jouent pareil.', 'Muet et Solo'))
      ),
      ...groups.flatMap(([g, ids]) => [h('div', { class: 'bwor-fam' }, g), ...ids.map(row)]),
      h('div', { class: 'bwhz-legend' }, ...[...new Set(Object.values(r.lines).map((l) => l.role))].filter((k) => k !== 'tacet').map((k) => h('span', {}, h('i', { class: 'bwhz-sw', style: `background:${ORCH_ROLE_C[k]}` }), OR().ROLE_LABEL[k])))
    );
    return [head, SS.orchJeux ? orchMotifCard(sc, T, r, ens, play, [h('span', { class: 'spacer' }), items, lvl, lvlHelp]) : h('div', { class: 'bwp-row bwor-ctl' }, play, lvl, lvlHelp, h('span', { class: 'spacer' }), items), table];
  }
  /**
   * Carte Motif commune des Cuivres et de l'Orchestre (js/motifpicker.js, sans ligne de styles : la formation ou
   * l'effectif se choisit à l'étape Instruments) : en-tête « Cuivres de « Scène » » et motif joué, « Joue dans cette
   * scène » à droite, ligne fixe (formation, réglages), familles avec « ★ Pour cette scène », cartes au dessin des
   * attaques, pied « Scènes ». o = { k: 'hn' | 'or' (S.wiz.hnFam / orFam), ids: { card, fam, cards }, title, cur, muted,
   *   play, fixed: [éléments de la ligne fixe], all: [{ id, fam, label, text, n? }], fams, stars, auto, svg(id), onPick(id), help }
   */
  function sectionMotifCard(sc, o) {
    const MP = SS.motifPicker;
    const J = Object.fromEntries(o.all.map((j) => [j.id, j]));
    const curJ = !o.muted && J[o.cur];
    const ch = h('div', { class: 'bwp-ch' }, h('b', {}, `${o.title} de « ${sc.name} »`), h('span', { class: 'mot-now' }, curJ ? curJ.label : 'ne joue pas'), o.help, h('span', { class: 'spacer' }), o.play);
    if (o.muted) return h('section', { class: 'bwp-card bw-card bwp-mot mot-pick mot-sec', id: o.ids.card }, ch);
    const ids = o.all.map((j) => j.id);
    let fam = S.wiz[o.k + 'Fam'];
    if (fam && fam !== 'star' && fam !== 'all' && !o.fams.some((f) => f[0] === fam)) fam = undefined;
    const familyOf = (id) => J[id] && J[id].fam;
    const stars = o.stars.filter((id) => J[id]);
    const [fm, cards] = MP.render({
      styles: null,
      fams: o.fams,
      fam,
      onFam: (f) => ((S.wiz[o.k + 'Fam'] = f), renderWiz(), $(`#${o.ids.fam} [data-f="${f}"]`) && $(`#${o.ids.fam} [data-f="${f}"]`).focus()),
      familyOf,
      stars,
      ids,
      cur: o.cur,
      auto: o.auto,
      name: (id) => J[id].label,
      desc: (id) => J[id].text + (J[id].n ? ` · motif ${J[id].n} du fichier` : ''),
      svg: o.svg,
      onPick: o.onPick,
      label: 'Motifs',
      surprise: () => {
        const pool = MP.visible(ids, { fam, stars, familyOf }).filter((id) => id !== o.cur);
        if (pool.length) o.onPick(pool[Math.floor(Math.random() * pool.length)]);
      },
    });
    fm.id = o.ids.fam;
    cards.id = o.ids.cards;
    const sb = fm.querySelector('.mot-surprise');
    if (sb) sb.id = o.ids.fam + 'Surprise';
    return h(
      'section',
      { class: 'bwp-card bw-card bwp-mot mot-pick mot-sec', id: o.ids.card },
      ch,
      h('div', { class: 'bwp-row mot-fixed' }, ...o.fixed),
      fm,
      cards,
      h('div', { class: 'bwp-row mot-foot' }, motifScope())
    );
  }
  /** Vignette d'un motif : les attaques en croches (x : attaque, h : tenue ; p, s, t : pincé, sautillé, tremblé). */
  const hitsHtml = (cells) => `<span class="bwhn-hits" style="grid-template-columns:repeat(${cells.length}, 1fr)">${cells.map((x, i) => `<i class="${x}${i % 8 === 0 && i ? ' bar' : ''}"></i>`).join('')}</span>`;
  /** Cellules d'une vignette : events [{ step, len, art? }] en doubles-croches, n croches. */
  function hitCells(events, n) {
    const c = Array(n).fill('');
    const ART = { pizz: ' p', spic: ' s', trem: ' t' };
    events.forEach((e) => {
      const i = Math.floor(e.step / 2);
      if (i >= n) return;
      c[i] = 'x' + (ART[e.art] || '');
      for (let k = 1; k < Math.ceil(e.len / 2) && i + k < n; k++) if (!c[i + k]) c[i + k] = 'h' + (ART[e.art] || '');
    });
    return c;
  }
  // vignettes des motifs de cordes : chaque motif écrit sur Do | Lam | Fa | Sol (4 mesures), une fois pour toutes
  const ORCH_SVG = {};
  function orchSvg(id) {
    const OJ = SS.orchJeux;
    if (!(id in ORCH_SVG)) {
      const pcs = (r, q) => q.map((i) => (r + i) % 12);
      const spans = [[0, [0, 4, 7]], [9, [0, 3, 7]], [5, [0, 4, 7]], [7, [0, 4, 7]]].map(([r, q], i) => ({ step: i * 16, len: 16, rootPc: r, pcs: pcs(r, q) }));
      const W = OJ.writeStrings({ jeu: id === 'orch' ? 'tenues' : id, parts: OJ.STR, spans });
      ORCH_SVG[id] = hitsHtml(hitCells(Object.values(W).flatMap((L) => L.events), 32));
    }
    return ORCH_SVG[id];
  }
  /**
   * Motifs de cordes de l'orchestre (js/orchjeux.js) sur la carte Motif commune : familles (★ = conseillés pour la scène
   * et l'effectif), une carte par motif ; le motif de la scène est enregistré dans parts[sec].inst[musicien].orch.jeu.
   */
  function orchMotifCard(sc, T, r, ens, play, fixed) {
    const OJ = SS.orchJeux;
    const muted = mutedIn(sc.sec, T) || !r;
    const cur = (r && r.jeu) || 'orch';
    const pick = (id) => {
      const scenes = motifTargets(sc, T, (x) => !!(x.orch && x.orch[T.musician]));
      scenes.forEach((x) => {
        const rx = x.orch && x.orch[T.musician];
        const a = (rx && rx.autoJeu) || OJ.stars(x.sec, ens.id)[0];
        putOff(x.sec, T, false);
        const o = { ...orchSet(x, T), jeu: id === a ? undefined : id };
        Object.keys(o).forEach((k) => (o[k] === undefined || (Array.isArray(o[k]) && !o[k].length)) && delete o[k]);
        putPart(x.sec, T, { orch: Object.keys(o).length ? o : undefined });
      });
      partChanged(`#bwOrchJeu [data-id="${id}"]`);
    };
    return sectionMotifCard(sc, {
      k: 'or',
      ids: { card: 'bwOrchMot', fam: 'bwOrchFam', cards: 'bwOrchJeu' },
      title: 'Orchestre',
      cur,
      muted,
      play,
      fixed: [h('span', { class: 'bh-info mot-form' }, `Effectif : ${ens.label}`), ...fixed],
      all: OJ.JEUX,
      fams: OJ.FAMS,
      stars: OJ.stars(sc.sec, ens.id),
      auto: r && r.jeuAuto ? cur : null,
      svg: orchSvg,
      onPick: pick,
      help: SS.helpTip('Le motif des cordes dans cette scène. Les motifs marqués ★ conviennent à ce type de scène et à cet effectif ; le premier est joué d’office (auto). « Orchestration » : une note de l’accord par pupitre, sans motif. Bois, cuivres et harpe gardent leur rôle quel que soit le motif. L’effectif se change à l’étape Instruments. Survolez une carte pour sa description.', 'Motif des cordes'),
    });
  }
  /** Étape Orchestre avec un jeu : une ligne par pupitre (les pupitres d'articulation sont rangés sous le leur). */
  function orchJeuTable(sc, T, r, ens, off) {
    const OJ = SS.orchJeux;
    const spb = SPB();
    const total = sc.bars * spb;
    const colOf = (id) => T.cols.find((c) => ((c.o.band && c.o.band.key) || '').split(':')[1] === id);
    const chords = gridOf(sc).filter((c) => c.step < total).map((c) => {
      let name = '';
      try {
        name = chordOf(sc.key, c).name;
      } catch (e) {}
      return h('span', { style: `left:${((c.step / total) * 100).toFixed(2)}%;width:${((Math.min(c.len, total - c.step) / total) * 100).toFixed(2)}%` }, name);
    });
    const bars = Array.from({ length: sc.bars }, (_, b) => h('i', { class: 'bwhn-bar', style: `left:${((b / sc.bars) * 100).toFixed(2)}%` }));
    const row = (id) => {
      const p = OR().PART[id];
      const strg = OJ.STR.includes(id);
      const V = strg ? r.view[id] || { role: 'tacet', arts: [], events: [] } : { ...r.lines[id], arts: [] };
      const on = !off.includes(id);
      const role = on ? V.role : 'tacet';
      const color = ORCH_ROLE_C[role] || ORCH_ROLE_C.tacet;
      const ns = V.events.flatMap((e) => e.notes);
      const lo = Math.min(p.lo, ...ns) - 2;
      const hi = Math.max(p.hi, ...ns) + 2;
      const ids = [id, ...Object.values(OJ.ROUTE[id] || {})].map(colOf).filter(Boolean).map((c) => c.id);
      const cids = [...new Set(ids)];
      const has = (set) => cids.length > 0 && cids.every((x) => set.has(x));
      const ms = (set, cls, label, tip) => h('button', { type: 'button', class: 'bwor-ms ' + cls + (has(set) ? ' on' : ''), 'aria-pressed': String(has(set)), title: tip, disabled: !cids.length || !on, onclick: () => cids.length && toggleMS(set, cids) }, label);
      return h(
        'div',
        { class: 'bwhn-row' + (on ? '' : ' off') + (cids.length && cids.every((x) => silenced(x)) ? ' quiet' : ''), 'data-part': id },
        h('button', { type: 'button', class: 'bwor-sw' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': `${p.label} joue dans la scène`, title: on ? 'Couper ce pupitre dans la scène' : 'Faire jouer ce pupitre', onclick: () => orchEdit(sc, T, { off: on ? [...off, id] : off.filter((y) => y !== id) }, `#bwOrchJeuTable [data-part="${id}"] .bwor-sw`) }),
        h('span', { class: 'bwhn-name' }, p.label),
        h('span', { class: 'bwor-jrole' }, h('span', { class: 'bwhn-role', style: `color:${on ? color : 'var(--c-faint)'}` }, on ? OR().ROLE_LABEL[role] || role : 'Coupé'), on && V.arts.length ? h('span', { class: 'bwor-arts' }, ...V.arts.map((a) => h('span', { class: 'bwor-art' }, OJ.ART_LABEL[a]))) : null),
        h('span', { class: 'bwhn-lane' }, ...bars, h('i', { class: 'bwhn-ph', hidden: true }), ...(on ? V.events : []).map((e) => h('i', { class: 'bwhn-nt' + (e.art === 'trem' ? ' bwor-trem' : ''), 'data-s': e.step, 'data-e': e.step + e.len, style: `left:${((e.step / total) * 100).toFixed(2)}%;width:calc(${((e.len / total) * 100).toFixed(2)}% - 1px);top:${((1 - (e.notes[0] - lo) / (hi - lo)) * 28 + 2).toFixed(1)}px;background-color:${color}` }))),
        h('span', { class: 'bwhn-rng' }, on && ns.length ? (Math.min(...ns) === Math.max(...ns) ? OR().midiName(ns[0]) : `${OR().midiName(Math.min(...ns))} – ${OR().midiName(Math.max(...ns))}`) : '—'),
        h('span', { class: 'bwor-mss' }, ms(S.wiz.mute, 'm', 'M', 'Muet : écouter sans ce pupitre'), ms(S.wiz.solo, 's', 'S', 'Solo : écouter ce pupitre seul'))
      );
    };
    const shownIds = ens.parts.filter((id) => !OJ.ARTS.includes(id));
    const roles = [...new Set(shownIds.filter((id) => !off.includes(id)).map((id) => (OJ.STR.includes(id) ? (r.view[id] || {}).role : r.lines[id].role)).filter((k) => k && k !== 'tacet'))];
    return h(
      'div',
      { class: 'bwar-card bwhn-table', id: 'bwOrchJeuTable', 'data-scene': sc.id, 'data-bars': sc.bars },
      h(
        'div',
        { class: 'bwhn-row bwhn-thead' },
        h('span', {}, SS.helpTip('L’interrupteur fait jouer ou coupe le pupitre dans cette scène (c’est enregistré) ; les autres gardent leur partie.', 'Joue dans la scène')),
        h('span', {}, 'Pupitre'),
        h('span', {}, 'Rôle · jeu', SS.helpTip('Le jeu donne à chaque pupitre un rôle et une façon de jouer : archet, pizzicato (pincé), spiccato (archet sautillé, très court) ou trémolo (archet tremblé). Les notes pincées, sautillées ou tremblées partent sur les pistes « pizzicato », « spiccato » ou « trémolo » de l’effectif quand il les a.', 'Rôle et jeu')),
        h('span', { class: 'bwhn-chs' }, ...chords),
        h('span', {}, 'Registre'),
        h('span', { class: 'bwor-mss' }, SS.helpTip('M (muet) et S (solo) servent seulement à écouter : rien n’est réécrit.', 'Muet et Solo'))
      ),
      ...shownIds.map(row),
      h('div', { class: 'bwhz-legend' }, ...roles.map((k) => h('span', {}, h('i', { class: 'bwhz-sw', style: `background:${ORCH_ROLE_C[k]}` }), OR().ROLE_LABEL[k])))
    );
  }
  return { orchSub, orchBody, sectionMotifCard, hitsHtml, hitCells };
};
