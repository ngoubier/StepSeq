/* Assistant « Nouvelle chanson », étapes Guitare : « Avancé » de l'arpégiateur Guitare d'Arp One, motifs du mode Guitare, musicien Guitariste (arpèges, accords) et ses riffs.
 * Sorti de js/band.js sans changement de comportement : SS.bandGuitar(ctx) reçoit au premier usage les outils
 * de band.js (état S, rendu, parties des scènes…) et rend les fonctions que band.js appelle. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js. */
'use strict';

SS.bandGuitar = (ctx) => {
  const { specEff, h, tempo, partSeg, partOf, putPart, partChanged, planMode, mutedIn, putOff, GUITAR_MODES, gtrFits, modeCards, nameOf, padModes, typeChanged, isGuitarist, partHead, rollBox, autoCard, playBox, S, motifTargets, BG, SPB, sceneStarsOf, BS, renderWiz, motifScope, rhythmSvg } = ctx;
  /* --- Guitare « Avancé » : l'arpégiateur Guitare d'Arp One (schéma, tablature, manche, jeu) sur le premier accord de la scène ---
   * g : réglages guitare (SS.GuitarArp.normalize) ; apply(patch) les enregistre. la fenêtre « Avancé… » (openGtDialog) le dessine. */
  function sceneChordNotes(sc) {
    const sec = specEff().sections[sc.sec];
    const tok = sec && sec.chords ? sec.chords.split('|')[0].trim().split(/\s+/)[0] : 'i';
    try {
      const [main, bass] = tok.split('/');
      const c = SS.bandSong.parseChord(main, sc.key);
      return { notes: SS.chordNotes(48 + c.rootPc, c.type), bass: bass ? SS.bandSong.parseChord(bass, sc.key).rootPc : undefined };
    } catch (e) {
      return { notes: [57, 60, 64] };
    }
  }
  /** Bouton « Avancé » : ouvre la fenêtre de l'arpégiateur Guitare d'Arp One (draw dessine son contenu). */
  const gtAdvBtn = (disabled, draw) =>
    h('button', { type: 'button', class: 'btn btn-small bwp-gtadv', id: 'bwGtAdv', disabled: disabled || null, 'aria-haspopup': 'dialog', title: 'L’arpégiateur Guitare d’Arp One : manche, capodastre, accordage, jeu, tablature', onclick: () => openGtDialog(draw) }, 'Avancé…');
  let gtRedraw = null;
  function openGtDialog(draw, brand = 'ARP ONE', title = 'Guitare') {
    let dlg = document.getElementById('bwGtDialog');
    if (dlg) dlg.remove();
    const body = h('div', { class: 'bwgt-body' });
    const done = () => {
      gtRedraw = null;
      dlg.close();
      dlg.remove();
    };
    dlg = h(
      'dialog',
      { id: 'bwGtDialog', class: 'sd-dialog bwgt-dlg' },
      h('div', { class: 'bwgt-dhead' }, h('span', { class: 'bwgt-brand' }, brand), h('b', {}, title), h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn', id: 'bwGtClose', onclick: done }, 'Fermer')),
      body
    );
    dlg.addEventListener('cancel', (e) => (e.preventDefault(), done()));
    document.body.append(dlg);
    gtRedraw = () => body.replaceChildren(draw());
    gtRedraw();
    dlg.showModal();
  }
  /** Après un réglage fait dans la fenêtre : l'étape se redessine (partChanged), puis la fenêtre. */
  const gtApplied = () => gtRedraw && gtRedraw();
  function guitarAdvanced(sc, g, apply, onMotif) {
    const GA = SS.GuitarArp;
    const tools = SS.arpPanel && SS.arpPanel.guitarTools;
    const ch = sceneChordNotes(sc);
    const pv = GA.preview({ guitar: g }, ch.notes, tempo() || 100, ch.bass);
    const sh = pv.shape;
    const m = pv.motif;
    const slider = (label, key, min, max, fmt, help) => {
      const val = key === 'spread' ? g.spread : Math.round(g[key] * 100);
      const out = h('span', {}, fmt(val));
      return h(
        'label',
        { class: 'bwgt-sl' },
        h('span', { class: 'bwgt-slh' }, h('b', {}, label), help ? SS.helpTip(help, label) : null, h('span', { class: 'spacer' }), out),
        h('input', { type: 'range', min, max, step: 1, value: val, id: 'bwGt-' + key, 'aria-label': label, oninput: (e) => (out.textContent = fmt(+e.target.value)), onchange: (e) => apply({ [key]: key === 'spread' ? +e.target.value : +e.target.value / 100 }, '#bwGt-' + key) })
      );
    };
    const pct = (v) => v + ' %';
    return h(
      'div',
      { class: 'bwgt', id: 'bwGtAdvanced' },
      h('div', { class: 'bwp-ch' }, h('b', {}, m.name), h('span', { class: 'bh-info' }, `sur ${sh.name} · premier accord de « ${sc.name} »`)),
      h(
        'div',
        { class: 'gt-main' },
        h('div', { class: 'gt-card gt-chord' }, h('div', { class: 'gt-chordname' }, sh.name), tools ? tools.diagram(sh) : null),
        h('div', { class: 'gt-card' }, tools ? tools.tab(pv) : null, h('div', { class: 'gt-legend' }, h('span', { class: 'thumb' }, 'pouce p'), h('span', { class: 'finger' }, 'doigts i m a'), h('span', { class: 'pick' }, 'médiator ↓ ↑'), h('span', { class: 'strum' }, 'grattage (× étouffé)')))
      ),
      h(
        'div',
        { class: 'bwgt-mods' },
        onMotif
          ? h(
              'div',
              { class: 'gt-card' },
              h('h3', {}, 'Motif guitare'),
              GA.HANDS.map((hd) => h('div', { class: 'gt-group' }, h('span', { class: 'dlg-label' }, hd.label), h('div', { class: 'gt-chips' }, GA.MOTIFS.filter((x) => x.hand === hd.id).map((x) => h('button', { type: 'button', class: 'gt-chip ' + hd.id + (x.id === g.motif ? ' on' : ''), 'data-m': x.id, title: x.desc, onclick: () => onMotif(x.id) }, x.name)))))
            )
          : null,
        h(
          'div',
          { class: 'gt-card' },
          h('h3', {}, 'Accord sur le manche'),
          g.tuning === 'standard' ? partSeg('Position', 'bwGtPos', GA.POSITIONS.map((x) => [x.id, x.label, x.hint]), g.pos, (v) => apply({ pos: v }, `#bwGtPos [data-v="${v}"]`)) : null,
          h('span', { class: 'dlg-label' }, 'Capodastre'),
          h('select', { id: 'bwGtCapo', 'aria-label': 'Capodastre', onchange: (e) => apply({ capo: +e.target.value, pos: 'open' }, '#bwGtCapo') }, GA.CAPOS.map((c) => h('option', { value: c, selected: g.capo === c || null }, c ? `Case ${c}` : 'Sans'))),
          h('span', { class: 'dlg-label' }, 'Accordage'),
          h('select', { id: 'bwGtTuning', 'aria-label': 'Accordage', onchange: (e) => apply({ tuning: e.target.value }, '#bwGtTuning') }, GA.TUNINGS.map((t) => h('option', { value: t.id, selected: g.tuning === t.id || null, title: t.hint }, `${t.label} (${t.hint.split(' :')[0]})`)))
        ),
        h(
          'div',
          { class: 'gt-card' },
          h('h3', {}, 'Jeu'),
          slider('Résonance', 'ring', 0, 100, pct, 'Une corde rejouée coupe sa note ; au changement d’accord, tout s’arrête.'),
          slider('Mélodie en avant', 'mel', 0, 100, pct, 'La note la plus aiguë du motif plus forte, les autres aigus plus légers.'),
          slider('Pouce accentué', 'thumb', 0, 100, pct, 'Les basses plus fortes que les doigts.'),
          slider('Main humaine', 'human', 0, 100, pct, 'Placement et force varient un peu ; les basses sur les temps ne bougent pas.'),
          m.hand === 'gratte' ? slider('Étalement du grattage', 'spread', 0, 40, (v) => v + ' ms', 'Temps entre deux cordes d’un même coup.') : null
        )
      )
    );
  }
  /** Réglages guitare d'une scène pour le type Accords (mode « g:<motif> ») : le motif du mode, le reste dans parts…gtr. */
  const GTR_KEYS = ['pos', 'capo', 'tuning', 'ring', 'mel', 'thumb', 'human', 'spread', 'pat'];
  function gtrEdit(sc, T, patch, focus) {
    const o = partOf(sc.sec, T) || {};
    const g = { ...SS.GuitarArp.normalize({ ...(o.gtr || {}) }), ...patch };
    const def = SS.GuitarArp.normalize({});
    const gtr = Object.fromEntries(GTR_KEYS.filter((k) => g[k] !== def[k]).map((k) => [k, g[k]]));
    putPart(sc.sec, T, { gtr: Object.keys(gtr).length ? gtr : undefined });
    partChanged(focus);
    gtApplied();
  }
  /* --- Guitare : les motifs du mode Guitare d'Arp One (doigts, médiator, grattage), une ligne par main, « Avancé… » en fenêtre --- */
  function guitarModes(sc, T) {
    const GA = SS.GuitarArp;
    const o = partOf(sc.sec, T) || {};
    const cur = o.mode || planMode(sc, T);
    const gmode = !mutedIn(sc.sec, T) && /^g:/.test(cur || '') ? cur.slice(2) : null;
    const draw = () => {
      const o2 = partOf(sc.sec, T) || {};
      const c2 = o2.mode || planMode(sc, T);
      const mo = /^g:/.test(c2 || '') ? c2.slice(2) : 'classA';
      return guitarAdvanced(sc, GA.normalize({ ...(o2.gtr || {}), on: true, motif: mo }), (p) => gtrEdit(sc, T, p), (id) => {
        putOff(sc.sec, T, false);
        putPart(sc.sec, T, { mode: 'g:' + id === planMode(sc, T) ? undefined : 'g:' + id });
        partChanged();
        gtApplied();
      });
    };
    return h(
      'div',
      { class: 'bwp-guitar' },
      ...GA.HANDS.map((hd) => {
        const list = GUITAR_MODES.filter(([id]) => (GA.MOTIFS.find((m) => 'g:' + m.id === id) || {}).hand === hd.id && gtrFits(id));
        return h('div', { class: 'bwp-grp' }, h('span', { class: 'bwp-glbl' }, hd.label.replace(/ \(.*/, '')), modeCards(sc, T, list, '#ff4d6d', null, true));
      }),
      h('div', { class: 'bwp-row' }, gtAdvBtn(!gmode, draw))
    );
  }
  function padSub(x, T) {
    const o = partOf(x.sec, T) || {};
    const m = o.mode || planMode(x, T);
    return mutedIn(x.sec, T) ? 'muette' : (m ? nameOf(padModes(T), m) : 'aucune') + (o.voicing === 'open' ? ' · ouvert' : '') + (o.mode ? '' : m && !typeChanged(T) ? ' · inspiration' : '');
  }
  /** Guitariste : jeu affiché, « guitare » (motifs g:) ou « plaques » (modes de nappe), d'après le mode de la scène. */
  const gtView = (sc, T) => (/^g:/.test((partOf(sc.sec, T) || {}).mode || planMode(sc, T) || '') ? 'guitare' : 'plaques');
  function gtViewSeg(sc, T) {
    return partSeg('Jeu', 'bwpGtView', [['guitare', 'Guitare', 'Arpèges aux doigts, médiator, grattage'], ['plaques', 'Accords plaqués', 'L’accord d’un bloc, tenu ou en rythme']], gtView(sc, T), (v) => {
      if (v === gtView(sc, T)) return;
      const insp = planMode(sc, T);
      const inspG = /^g:/.test(insp || '');
      putOff(sc.sec, T, false);
      // Guitare : le motif de l'inspiration s'il en est un, sinon l'arpège classique ; Accords plaqués : le mode de l'inspiration, sinon Tenue
      putPart(sc.sec, T, { mode: v === 'guitare' ? (inspG ? undefined : 'g:classA') : insp && !inspG ? undefined : 'sustain' });
      partChanged(`#bwpGtView [data-v="${v}"]`);
    });
  }
  function padBody(sc, T) {
    const o = partOf(sc.sec, T) || {};
    const gt = isGuitarist(T);
    return [
      partHead(sc, T, 'nappe', false),
      rollBox(sc, T),
      autoCard(sc, T, { fit: true }),
      // guitare : Jeu Guitare (ses motifs) | Accords plaqués (les motifs de nappe)
      gt ? h('section', { class: 'bwp-card bw-card' }, h('div', { class: 'bwp-ch' }, h('b', {}, `Guitare de « ${sc.name} »`), h('span', { class: 'spacer' }), gtViewSeg(sc, T), gtView(sc, T) === 'guitare' ? playBox(sc, T, 'sustain') : null), gtView(sc, T) === 'guitare' ? guitarModes(sc, T) : null) : null,
      gt && gtView(sc, T) === 'guitare' ? null : padMotifCard(sc, T, o),
    ];
  }
  /**
   * Nappe : la carte Motif commune (SS.bassMotifs.picker avec la bibliothèque SS.padMotifs) : menu Style (celui du
   * style de la chanson présélectionnée), familles Tenues | Rythmées | En mouvement, cartes ; puis Scènes et Voicing.
   */
  function padMotifCard(sc, T, o) {
    const P = SS.padMotifs;
    const insp = planMode(sc, T);
    const muted = mutedIn(sc.sec, T);
    const m = muted ? null : o.mode || insp;
    const cur = m && !/^g:/.test(m) ? m : null;
    if (!S.wiz.padGroup) S.wiz.padGroup = P.groupOfStyle(S.styleId);
    const targets = () => motifTargets(sc, T);
    const pick = (id) => {
      targets().forEach((x) => (putOff(x.sec, T, false), putPart(x.sec, T, { mode: id === planMode(x, T) ? undefined : id })));
      partChanged(`.bwp-mot .mot-card[data-id="${id}"]`);
    };
    const setVoicing = (v) => {
      targets().forEach((x) => putPart(x.sec, T, { voicing: v === 'close' ? undefined : v }));
      partChanged();
    };
    const extra = BG().isExtraId(T.musician) && T.kind === 'chords';
    const picked = SS.bassMotifs.picker({
      lib: P,
      group: SPB() === 16 ? S.wiz.padGroup : S.wiz.padGroupT || 'ternary', // hors 4/4 : les motifs de la mesure d'abord
      mark: P.groupOfStyle(S.styleId),
      cur,
      insp: extra ? null : insp,
      auto: extra && !o.mode ? cur : null, // nappe ajoutée : le premier ★ de la scène, joué d'office
      stars: sceneStarsOf(sc, { kind: 'chords' }),
      spb: SPB(),
      keep: (id) => BS().meterOK('chords', id),
      onGroup: (g) => (SPB() === 16 ? (S.wiz.padGroup = g) : (S.wiz.padGroupT = g), renderWiz()),
      fam: S.wiz.padFam,
      onFam: (f) => ((S.wiz.padFam = f), renderWiz()),
      onPick: pick,
      surprise: () => {
        const ids = [...document.querySelectorAll('#bwPadMotif .mot-card')].map((c) => c.dataset.id).filter((id) => id !== cur);
        if (ids.length) pick(ids[Math.floor(Math.random() * ids.length)]);
      },
    });
    return h(
      'section',
      { class: 'bwp-card bw-card bwp-mot mot-pick mot-pad', id: 'bwPadMotif' },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, `${isGuitarist(T) ? 'Guitare' : 'Nappe'} de « ${sc.name} »`),
        h('span', { class: 'mot-now' }, cur ? P.name(cur) : m ? nameOf(padModes(T), m) : 'ne joue pas'),
        SS.helpTip('Cliquez un motif : il s’entend dans la scène et la nappe le joue sur ses accords, avec le son de la piste. Le menu Style part du style de la chanson à chaque scène ; le dé choisit un motif au hasard. Survolez une carte pour sa description. Dans le dessin, chaque trait est une note de l’accord (grave en bas) ; la ligne claire montre le volume ou le filtre qui bouge.', 'Motif de nappe'),
        h('span', { class: 'spacer' }),
        playBox(sc, T, 'sustain')
      ),
      ...picked,
      h(
        'div',
        { class: 'bwp-row mot-foot' },
        motifScope(),
        partSeg('Voicing', 'bwpVoicing', [['close', 'Serré', 'Accord au plus proche du précédent'], ['open', 'Ouvert', 'La note grave descend d’une octave']], o.voicing || 'close', setVoicing)
      )
    );
  }

  /* --- Guitariste (type « guitar », js/guitarist.js) : Jeu Arpèges | Accords, puces de style, cartes par famille,
   * potentiomètres de la main droite, « Avancé… » = la fenêtre Guitare d'Arp One. Le jeu de la scène est un mode
   * « g:<motif> » (moteur de guitare) ou un accord plaqué (strum, pluck…) ; les réglages guitare vont dans parts…gtr. */
  const GT = () => SS.guitarist;
  const gtFits = (id) => (/^g:/.test(id) ? gtrFits(id) : BS().meterOK('chords', id));
  const gtName = (id) => (/^g:/.test(id || '') ? nameOf(GUITAR_MODES, id) : /^r:/.test(id || '') && SS.GuitarRiffs ? (SS.GuitarRiffs.byId(id.slice(2)) || { name: id }).name : SS.padMotifs ? SS.padMotifs.name(id) : id);
  /** Réglages faits dans la fenêtre Avancé (manche) : la pastille ✎ les signale. */
  const gtAdvSet = (o) => !!(o && ((o.gtr && ['pos', 'capo', 'tuning', 'pat'].some((k) => o.gtr[k] !== undefined)) || (o.riff && ['pat', 'fixed', 'oct'].some((k) => o.riff[k] !== undefined))));
  function gtrSub(x, T) {
    if (mutedIn(x.sec, T)) return 'muette';
    const o = partOf(x.sec, T) || {};
    const m = o.mode || planMode(x, T);
    return (m ? gtName(m) : 'aucune') + (gtAdvSet(o) ? ' ✎' : '') + (o.mode || !m || typeChanged(T) || BG().isExtraId(T.musician) ? '' : ' · inspiration');
  }
  /** Potentiomètre rotatif (rendu d'Arp One) : glisser, molette, flèches ; commit(v) au lâcher. */
  function dialKnob({ id, label, value, text, help, commit }) {
    let v = value;
    const num = h('b', {}, String(v));
    const ring = h('div', { class: 'arp-knob-ring' }, h('div', { class: 'arp-knob-cap' }, num));
    const now = h('span', { class: 'arp-knob-now' }, text(v));
    const dial = h('div', { class: 'arp-knob-dial', id, role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(v), 'aria-valuetext': now.textContent }, ring);
    const live = (x) => {
      v = Math.max(0, Math.min(100, Math.round(x)));
      ring.style.setProperty('--p', v + '%');
      num.textContent = String(v);
      now.textContent = text(v);
      dial.setAttribute('aria-valuenow', String(v));
      dial.setAttribute('aria-valuetext', now.textContent);
    };
    let drag = null;
    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dial.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, v, moved: false };
    });
    dial.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.moved = true;
      live(drag.v + (drag.y - e.clientY) * 0.6);
    });
    const end = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) commit(v);
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointercancel', end);
    let wt = 0;
    dial.addEventListener('wheel', (e) => {
      e.preventDefault();
      live(v + (e.deltaY < 0 ? 2 : -2));
      clearTimeout(wt);
      wt = setTimeout(() => commit(v), 350);
    }, { passive: false });
    dial.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20 }[e.key];
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : d != null ? v + d : null;
      if (to == null) return;
      e.preventDefault();
      live(to);
      commit(v);
    });
    live(v);
    return h('div', { class: 'arp-knob bwa-knob', 'data-k': id }, dial, h('b', { class: 'arp-knob-name' }, label, help ? SS.helpTip(help, label) : null), now);
  }
  /* --- Riffs du Guitariste (js/guitar-riffs.js) : réglages de la scène dans parts…riff --- */
  const RF = () => SS.GuitarRiffs;
  const RIFF_KEYS = ['mute', 'swing', 'energy', 'human', 'fixed', 'oct', 'pat'];
  function riffEdit(sc, T, patch, focus) {
    const o = partOf(sc.sec, T) || {};
    const r = { ...RF().normalize(o.riff), ...patch };
    const def = RF().DEFAULTS;
    const riff = Object.fromEntries(RIFF_KEYS.filter((k) => r[k] !== undefined && r[k] !== def[k]).map((k) => [k, r[k]]));
    putPart(sc.sec, T, { riff: Object.keys(riff).length ? riff : undefined });
    partChanged(focus);
    gtApplied();
  }
  /** Dessin d'un riff (une mesure) : fondamentale en bas, tierces à sixtes au milieu, septième et octave en haut. */
  const riffDraw = (steps) =>
    steps.flatMap((t, i) => {
      const p = RF().parts(t);
      if (!p.length) return [];
      const lv = p.includes('8') || p.includes('b7') ? 2 : p.some((d) => d !== 'R' && d !== 'x') ? 1 : 0;
      let n = 1;
      while (n < 4 && i + n < 16 && (!steps[i + n] || steps[i + n] === '.')) n++;
      return [[i, p[0] === 'x' || t.endsWith('_') ? 0.6 : n * 0.9, lv]];
    });
  /** Grille pas à pas : lignes [clé, nom], n pas ; on(clé, pas) → 'on' | 'soft' | null ; clic, clic droit. */
  function stepGrid(id, rows, n, on, click, ctx) {
    return h(
      'div',
      { class: 'bwg-ed', id, style: `grid-template-columns: 110px repeat(${n}, minmax(0, 1fr))` },
      ...rows.flatMap(([k, label]) => [
        h('span', { class: 'bwg-edl' }, label),
        ...Array.from({ length: n }, (_, i) => {
          const st = on(k, i);
          return h('button', {
            type: 'button', class: 'bwg-cell' + (i % (n % 3 === 0 ? 3 : 4) === 0 ? ' beat' : '') + (st ? ' ' + st : ''), 'data-k': k, 'data-s': i, 'aria-pressed': String(!!st), 'aria-label': `${label}, pas ${i + 1}`,
            onclick: () => click(k, i),
            oncontextmenu: ctx ? (e) => (e.preventDefault(), ctx(k, i)) : null,
          }, st && k === 'coup' ? st.split(' ')[1] : '');
        }),
      ])
    );
  }
  /** Éditeur pas à pas d'un motif de guitare (cordes ou coups), écrit dans parts…gtr.pat. */
  function gtMotifEditor(sc, T, g) {
    const GA = SS.GuitarArp;
    const m = GA.MOTIFS.find((x) => x.id === g.motif);
    const steps = (g.pat || m.pat).split(' ');
    const write = (st, focus) => gtrEdit(sc, T, { pat: st.join(' ') }, focus);
    let grid;
    if (m.hand === 'gratte') {
      const CYC = ['.', 'D', 'U', 'd', 'u', 'x', 'P', 'c'];
      grid = stepGrid('bwgEd', [['coup', 'Coups']], steps.length,
        (k, i) => (steps[i] === '.' ? null : ('du'.includes(steps[i]) ? 'soft ' : 'on ') + (GA.STROKES[steps[i]] || {}).label),
        (k, i) => { const st = steps.slice(); st[i] = CYC[(CYC.indexOf(st[i]) + 1) % CYC.length]; write(st, `#bwgEd [data-s="${i}"]`); },
        (k, i) => { const st = steps.slice(); st[i] = '.'; write(st); });
    } else {
      const ROWS = [['1', 'mi aigu (a)'], ['2', 'si (m)'], ['3', 'sol (i)'], ['4', 'ré'], ['A', 'basse alt. (p)'], ['B', 'basse (p)']];
      const has = (i) => (steps[i] === '.' ? [] : steps[i].split('+'));
      grid = stepGrid('bwgEd', ROWS, steps.length, (k, i) => (has(i).includes(k) ? (k === 'A' || k === 'B' ? 'on bass' : 'on') : null), (k, i) => {
        const a = has(i);
        const b = a.includes(k) ? a.filter((x) => x !== k) : [...a, k];
        const st = steps.slice();
        st[i] = b.length ? b.join('+') : '.';
        write(st, `#bwgEd [data-k="${k}"][data-s="${i}"]`);
      });
    }
    return h(
      'div',
      { class: 'gt-card bwg-edcard' },
      h('div', { class: 'bwp-ch' }, h('h3', {}, m.hand === 'gratte' ? 'Coups pas à pas' : 'Cordes pas à pas'), SS.helpTip(m.hand === 'gratte' ? 'Clic : coup suivant (↓ ↑, plus léger, × étouffé, P palm mute, ✂ coup court) ; clic droit : silence.' : 'Clic : la corde joue (ou se tait) sur ce pas. Basse et basse alternée suivent la forme de l’accord.', 'Éditeur'), h('span', { class: 'spacer' }), g.pat ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwgEdReset', onclick: () => gtrEdit(sc, T, { pat: undefined }) }, '↺ Motif d’origine') : null),
      grid
    );
  }
  /** Fenêtre Avancé d'un riff : éditeur des degrés, riffs, notes du riff. */
  function riffAdvanced(sc, T) {
    const o = partOf(sc.sec, T) || {};
    const mode = o.mode || planMode(sc, T);
    const id = /^r:/.test(mode || '') ? mode.slice(2) : 'power';
    const r = RF().normalize(o.riff);
    const steps = RF().stepsOf(id, r).slice();
    const write = (st, focus) => riffEdit(sc, T, { pat: st.join(' ') }, focus);
    const rows = [...RF().DEGREES, ['x', 'note morte ×']];
    const grid = stepGrid('bwgRiffEd', rows, 16, (k, i) => {
      const p = RF().parts(steps[i]);
      return p.includes(k) ? (steps[i].endsWith('_') ? 'soft' : 'on') : null;
    }, (k, i) => {
      const t = steps[i];
      let p = RF().parts(t).filter((x) => x !== 'x');
      const was = RF().parts(t).includes(k);
      if (k === 'x') p = was ? [] : ['x'];
      else if (was) p = p.filter((x) => x !== k);
      else p = p.length === 1 && ((p[0] === 'R' && ['5', '6', '8'].includes(k)) || (k === 'R' && ['5', '6', '8'].includes(p[0]))) ? ['R', p[0] === 'R' ? k : p[0]] : [k];
      steps[i] = p.length ? p.join('') + (t.endsWith('_') && p[0] !== 'x' ? '_' : '') : '.';
      write(steps, `#bwgRiffEd [data-k="${k}"][data-s="${i}"]`);
    }, (k, i) => {
      const t = steps[i];
      if (!t || t === '.' || t === 'x') return;
      steps[i] = t.endsWith('_') ? t.slice(0, -1) : t + '_';
      write(steps);
    });
    const rf = RF().byId(id);
    return h(
      'div',
      { class: 'bwgt', id: 'bwRiffAdvanced' },
      h('div', { class: 'bwp-ch' }, h('b', {}, (r.pat ? '✎ ' : '') + rf.name), h('span', { class: 'bh-info' }, `« ${sc.name} » · ${r.fixed ? 'notes fixes, sur le premier accord' : 'suit les accords'}`), h('span', { class: 'spacer' }), r.pat ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwgEdReset', onclick: () => riffEdit(sc, T, { pat: undefined }) }, '↺ Riff d’origine') : null),
      h('div', { class: 'gt-card bwg-edcard' }, h('div', { class: 'bwp-ch' }, h('h3', {}, 'Notes du riff, pas à pas'), SS.helpTip('Chaque ligne est un degré de l’accord : le riff suit les accords de la scène. Clic : la note joue ; R + 5 (ou 6, 8) = power chord. Clic droit : palm mute sur ce pas (case pâle).', 'Éditeur de riff')), grid),
      h(
        'div',
        { class: 'bwgt-mods' },
        h('div', { class: 'gt-card' }, h('h3', {}, 'Riff'), RF().FAMILIES.map(([f, label]) => h('div', { class: 'gt-group' }, h('span', { class: 'dlg-label' }, label), h('div', { class: 'gt-chips' }, RF().RIFFS.filter((x) => x.fam === f).map((x) => h('button', { type: 'button', class: 'gt-chip gratte' + (x.id === id && !r.pat ? ' on' : ''), 'data-m': x.id, title: x.desc, onclick: () => gtSetMode(sc, T, 'r:' + x.id) }, x.name)))))),
        h(
          'div',
          { class: 'gt-card' },
          h('h3', {}, 'Notes du riff'),
          partSeg('Sur les accords', 'bwgRiffFixed', [['follow', 'Suivent les accords', 'Le riff se transpose sur chaque accord'], ['fixed', 'Fixes 🔒', 'Les mêmes notes sur toute la scène (celles du premier accord)']], r.fixed ? 'fixed' : 'follow', (v) => riffEdit(sc, T, { fixed: v === 'fixed' }, `#bwgRiffFixed [data-v="${v}"]`)),
          partSeg('Hauteur', 'bwgRiffOct', [['0', 'Grave', 'Fondamentale entre Mi 2 et Ré♯ 3'], ['12', 'Octave au-dessus', 'Une octave plus haut']], String(r.oct), (v) => riffEdit(sc, T, { oct: +v }, `#bwgRiffOct [data-v="${v}"]`))
        )
      )
    );
  }
  /** Change le jeu de la scène : un autre motif oublie le motif réécrit (pat) de l'ancien. */
  function gtSetMode(sc, T, id, focus, scenes = [sc]) {
    scenes.forEach((x) => {
      const o = partOf(x.sec, T) || {};
      const insp = planMode(x, T);
      putOff(x.sec, T, false);
      const patch = { mode: id === insp ? undefined : id };
      if (o.gtr && o.gtr.pat && id !== (o.mode || insp)) {
        const { pat, ...rest } = o.gtr;
        patch.gtr = Object.keys(rest).length ? rest : undefined;
      }
      if (o.riff && o.riff.pat && id !== (o.mode || insp)) {
        const { pat, ...rest } = o.riff;
        patch.riff = Object.keys(rest).length ? rest : undefined;
      }
      putPart(x.sec, T, patch);
    });
    partChanged(focus);
    gtApplied();
  }
  /**
   * Carte Motif commune du Guitariste et du Clavier (js/motifpicker.js) : styles communs et puces propres (L.CHIPS), familles
   * du jeu (« ★ Pour cette scène » en tête quand la scène en a), cartes. L : SS.guitarist ou SS.keyboardist ; k : 'gt' ou
   * 'kb' (S.wiz.gtStyle / gtFam…). jeuStyle donne la puce de style affichée, jeuPicker rend [styles, familles, cartes].
   */
  function jeuStyle(L, k, all) {
    const MP = SS.motifPicker;
    let st = S.wiz[k + 'Style'];
    if (st !== undefined && st !== 'all' && !MP.STYLE_IDS.includes(st) && !L.CHIPS.some((c) => c[0] === st)) st = L.TAG_STYLE[st] || (MP.STYLE_IDS.includes(st) ? st : 'all'); // ancienne puce (Rock, Ballade…)
    if (st === undefined) st = MP.styleOfSong(S.styleId);
    return st !== 'all' && !all.some((id) => L.inStyle(id, st)) ? 'all' : st;
  }
  function jeuPicker(sc, T, { L, k, jeu, all, style, cur, muted, stars = [], name, desc, svg, onPick, surprise }) {
    const MP = SS.motifPicker;
    const o = partOf(sc.sec, T) || {};
    const own = typeChanged(T) || BG().isExtraId(T.musician);
    const ids = all.filter((id) => id === cur || L.inStyle(id, style));
    let fam = S.wiz[k + 'Fam'];
    if (fam && fam !== 'star' && fam !== 'all' && !L.FAMILIES[jeu].some((f) => f[0] === fam)) fam = undefined; // famille d'un autre jeu
    const [fm, cards] = MP.render({
      styles: [...MP.STYLES, ...L.CHIPS],
      styleId: k === 'gt' ? 'bwgStyle' : 'bwkStyle',
      group: style,
      mark: MP.styleOfSong(S.styleId),
      onGroup: (v) => ((S.wiz[k + 'Style'] = v), renderWiz()),
      count: (v) => all.filter((id) => L.inStyle(id, v)).length,
      fams: L.FAMILIES[jeu],
      fam,
      onFam: (f) => ((S.wiz[k + 'Fam'] = f), renderWiz()),
      familyOf: L.familyOf,
      stars: stars.filter((id) => ids.includes(id)),
      ids,
      cur: muted ? null : cur,
      insp: own ? null : planMode(sc, T),
      auto: own && !o.mode ? cur : null,
      name,
      desc,
      svg,
      onPick,
      label: 'Motifs',
      surprise,
      help: SS.helpTip('Le menu Style montre les motifs qui sonnent juste dans un style ; il part du style de la chanson à chaque scène. ★ : conseillé pour ce type de scène (intro, couplet, refrain…). Le dé choisit un motif au hasard. Survolez une carte pour sa description.', 'Style'),
    });
    fm.id = k === 'gt' ? 'bwgFam' : 'bwkFam';
    const sb = fm.querySelector('.mot-surprise');
    if (sb) (sb.id = k === 'gt' ? 'bwgSurprise' : 'bwkSurprise'), (sb.title = 'Surprends-moi : un motif du style au hasard, et des réglages de jeu au hasard');
    return [fm, cards];
  }
  function guitarBody(sc, T) {
    const G = GT();
    const GA = SS.GuitarArp;
    const o = partOf(sc.sec, T) || {};
    const insp = planMode(sc, T);
    const muted = mutedIn(sc.sec, T);
    const cur = o.mode || insp;
    const jeu = cur ? G.jeuOf(cur) : S.wiz.gtJeu || 'acc';
    const isG = /^g:/.test(cur || '') && !muted;
    const isR = /^r:/.test(cur || '') && !muted;
    const setMode = (id, focus) => gtSetMode(sc, T, id, focus);
    const pickJeu = (v) => {
      if (v === jeu) return;
      S.wiz.gtJeu = v;
      const id = G.firstOf(v, style, gtFits);
      if (id) setMode(id, `#bwgJeu [data-v="${v}"]`);
      else renderWiz();
    };
    const draw = () => {
      const o2 = partOf(sc.sec, T) || {};
      const c2 = o2.mode || planMode(sc, T);
      if (/^r:/.test(c2 || '')) return riffAdvanced(sc, T);
      const mo = /^g:/.test(c2 || '') ? c2.slice(2) : 'classA';
      const g2 = GA.normalize({ ...(o2.gtr || {}), on: true, motif: mo });
      return h('div', {}, guitarAdvanced(sc, g2, (p) => gtrEdit(sc, T, p), (id) => setMode('g:' + id)), gtMotifEditor(sc, T, g2));
    };
    const openAdv = () => (isR ? openGtDialog(draw, 'RIFF', 'Guitare · Riff') : openGtDialog(draw));
    const gtPic = (id) => {
      const gm = GUITAR_MODES.find((x) => x[0] === id);
      const rf = /^r:/.test(id) ? RF().byId(id.slice(2)) : null;
      return gm ? rhythmSvg(gm[3]) : rf ? rhythmSvg(riffDraw(rf.steps)) : SS.padMotifs ? SS.padMotifs.svg(id) : '';
    };
    const gtDesc = (id) => {
      const gm = GUITAR_MODES.find((x) => x[0] === id);
      const rf = /^r:/.test(id) ? RF().byId(id.slice(2)) : null;
      return gm ? gm[2] : rf ? rf.desc : SS.padMotifs ? SS.padMotifs.desc(id) : '';
    };
    const allIds = [...G.modesOf(jeu).filter(gtFits), ...(cur && !G.modesOf(jeu).includes(cur) && G.jeuOf(cur) === jeu ? [cur] : [])];
    const store = G.knobStore(jeu);
    const kv = store === 'riff' ? RF().normalize(o.riff) : GA.normalize({ ...(o.gtr || {}) });
    const knobEdit = (patch, focus) => (store === 'riff' ? riffEdit(sc, T, patch, focus) : gtrEdit(sc, T, patch, focus));
    const surprise = () => {
      const id = G.surprise(jeu, style, cur, Math.random(), gtFits);
      if (!id) return;
      gtSetMode(sc, T, id, null, motifTargets(sc, T));
      if (/^[gr]:/.test(id)) knobEdit(Object.assign({}, ...G.KNOBS[jeu].map(([k]) => G.knobPatch(k, 20 + Math.round(Math.random() * 60)))), '#bwgSurprise');
    };
    const adv = gtAdvSet(o);
    const style = jeuStyle(G, 'gt', allIds);
    const picked = jeuPicker(sc, T, {
      L: G, k: 'gt', jeu, all: allIds, style, cur, muted, stars: sceneStarsOf(sc, T, jeu),
      name: (id) => (id === cur && !muted && ((isG && o.gtr && o.gtr.pat) || (isR && o.riff && o.riff.pat)) ? '✎ ' : '') + gtName(id),
      desc: (id) => gtDesc(id) + ' · ' + G.stylesOf(id).map((s) => (G.STYLES.find((x) => x[0] === s) || [, s])[1]).join(', '),
      svg: gtPic,
      onPick: (id) => gtSetMode(sc, T, id, `#bwGuitarist .mot-card[data-id="${id}"]`, motifTargets(sc, T)),
      surprise,
    });
    return [
      partHead(sc, T, 'guitare', true),
      rollBox(sc, T),
      autoCard(sc, T, { fit: true }),
      h(
        'section',
        { class: 'bwp-card bw-card bwg bwp-mot mot-pick', id: 'bwGuitarist', 'data-jeu': jeu },
        h(
          'div',
          { class: 'bwp-ch' },
          h('b', {}, `Guitare de « ${sc.name} »`),
          partSeg('Jeu', 'bwgJeu', G.JEUX.filter(([v]) => v !== 'riff' || G.modesOf('riff').some(gtFits)), jeu, pickJeu),
          SS.helpTip('Arpèges : les cordes une à une, aux doigts ou au médiator. Accords : l’accord en entier, gratté, étouffé ou plaqué. Riffs : des notes écrites en degrés, qui suivent les accords (en 4/4). Le son de la guitare se choisit à l’étape Instruments ; « Avancé… » ouvre l’éditeur pas à pas, le manche et les réglages fins.', 'Jeu du guitariste'),
          h('span', { class: 'spacer' }),
          adv ? h('button', { type: 'button', class: 'bwa-advchip', id: 'bwgAdvChip', title: 'Réglages faits dans la fenêtre Avancé : clic pour la rouvrir', onclick: openAdv }, '✎ Réglages avancés') : null,
          h('button', { type: 'button', class: 'btn btn-small bwp-gtadv', id: 'bwGtAdv', disabled: isG || isR ? null : true, 'aria-haspopup': 'dialog', title: 'Éditeur pas à pas, manche, capodastre, accordage, tablature', onclick: openAdv }, 'Avancé…'),
          playBox(sc, T, SS.bandSong.DEFAULT_MODE.guitar)
        ),
        ...picked,
        isG || isR
          ? h(
              'div',
              { class: 'arp-knobs bwg-knobs' },
              ...G.KNOBS[jeu].map(([k, label, help, text]) => dialKnob({ id: 'bwgK-' + k, label, help, value: G.knobValue(kv, k), text, commit: (v) => knobEdit(G.knobPatch(k, v), '#bwgK-' + k) }))
            )
          : null,
        h('div', { class: 'bwp-row mot-foot' }, motifScope())
      ),
    ];
  }
  return { gtAdvBtn, openGtDialog, gtApplied, guitarAdvanced, padSub, padBody, gtFits, gtName, gtrSub, dialKnob, stepGrid, jeuStyle, jeuPicker, guitarBody };
};
