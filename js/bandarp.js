/* Assistant « Nouvelle chanson », étape Arpèges : Arp One en mode Intuitif (motif, vitesse, potentiomètres, fenêtre de choix du motif, « Avancé… »), arpège de guitare ; l'arpège peut s'allumer dans une scène où l'inspiration n'en avait pas.
 * Sorti de js/band.js sans changement de comportement : SS.bandArp(ctx) reçoit au premier usage les outils
 * de band.js (état S, rendu, parties des scènes…) et rend les fonctions que band.js appelle. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js. */
'use strict';

SS.bandArp = (ctx) => {
  const { partOf, BS, planMode, mutedIn, nameOf, ARP_MODES, typeChanged, h, rhythmSvg, partSeg, gtAdvBtn, guitarAdvanced, gtApplied, GUITAR_MODES, gtrFits, putOff, putPart, partChanged, specEff, SPB, listenProject, stopListen, S, motifTargets, BG, sceneStarsOf, partHead, rollBox, autoCard, playBox, isGuitarist, motifScope } = ctx;
  /* --- Arpèges : Arp One, mode Intuitif (js/arp.js, js/motifs.js) ; l'arpège peut être allumé dans une scène où l'inspiration n'en avait pas ---
   * Tant qu'on n'a rien touché, l'arpège de l'inspiration joue (parts[section].arp absent). Le premier réglage crée
   * parts[section].arp.one à partir du motif d'Arp One le plus proche du mode de l'inspiration (ARP_START).
   */
  const A1 = () => SS.Arp;
  /** Mode de l'inspiration → [motif d'Arp One, vitesse] (vitesse : 1 = doubles-croches, 0,5 = croches). */
  const ARP_START = {
    up16: ['up', 1], updown16: ['updown', 1], up8: ['up', 0.5], bells: ['pedalehaute', 0.5], strobe: ['pendule', 1],
    pluck16: ['alberti', 1], ost16: ['ostinato', 1], dotted: ['up', 1 / 3], rise: ['wave', 1],
    alb3: ['valsealb', 0.5], wave6: ['vague6', 0.5], tri8: ['trislow', 0.5],
  };
  const motifById = (id) => SS.MOTIFS.find((m) => m.id === id);
  /** Réglages Arp One qui jouent comme le mode donné (ou, sans mode, le motif « Midnight Drive »). */
  function arpStart(mode) {
    const [id, rate] = ARP_START[mode] || ['midnight', 1];
    const m = motifById(id);
    return A1().normalize({ ...SS.motifPatch({}, m), rate, octaves: m.arp.octaves || 2 });
  }
  /** Réglages Arp One affichés pour la scène : les siens, sinon le point de départ d'après l'inspiration. */
  const arpOne = (sc, T) => {
    const o = partOf(sc.sec, T) || {};
    return o.one ? A1().normalize(o.one) : arpStart(BS().fitMode('arp', o.mode || planMode(sc, T))); // hors 4/4 : l'arpège ternaire qui remplace celui du plan
  };
  const motifLabel = (one) => {
    const m = SS.motifOf(one);
    return m ? m.name : 'Motif perso';
  };
  function arpSub(x, T) {
    const o = partOf(x.sec, T) || {};
    if (mutedIn(x.sec, T)) return 'muet';
    if (o.one) return motifLabel(o.one);
    const m = BS().fitMode('arp', o.mode || planMode(x, T)); // hors 4/4 : l'arpège ternaire joué à la place
    return (m ? nameOf(ARP_MODES, m) : 'aucun') + (o.mode ? '' : m && !typeChanged(T) ? ' · inspiration' : '');
  }
  /** Change les réglages Arp One de la scène (f reçoit les réglages actuels et rend les nouveaux) ; l'arpège s'allume. */
  /**
   * Musicien Arpège au son de guitare : jouer l'arpège comme une guitare (mode Guitare d'Arp One, js/guitar-arp.js)
   * ou comme un clavier (motifs d'Arp One).
   */
  function arpGuitar(sc, T, one) {
    const GA = SS.GuitarArp;
    const g = GA.normalize(one.guitar);
    const on = !!(one.guitar && one.guitar.on);
    const card = ([id, name, desc, notes]) => {
      const mid = id.slice(2);
      const sel = on && g.motif === mid;
      return h(
        'button',
        { type: 'button', role: 'radio', class: 'bwp-mode' + (sel ? ' on' : ''), 'data-v': id, 'aria-checked': String(sel), title: desc, onclick: () => arpEdit(sc, T, (a) => ({ ...a, guitar: { ...GA.normalize(a.guitar), on: true, motif: mid } }), `.bwp-mode[data-v="${id}"]`) },
        h('b', {}, name),
        h('span', { class: 'bwp-rhy', html: rhythmSvg(notes) }),
        h('small', {}, desc)
      );
    };
    return h(
      'div',
      { class: 'bwp-guitar' },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, 'Jouer comme une guitare'),
        h('span', { class: 'spacer' }),
        partSeg('Jeu', 'bwaGuitar', [['clavier', 'Clavier', 'Les motifs d’Arp One'], ['guitare', 'Guitare', 'Formes d’accord sur le manche, cordes qui résonnent']], on ? 'guitare' : 'clavier', (v) => arpEdit(sc, T, (a) => ({ ...a, guitar: { ...GA.normalize(a.guitar), on: v === 'guitare' } }), `#bwaGuitar [data-v="${v}"]`)),
        on ? gtAdvBtn(false, () => { const g2 = GA.normalize(arpOne(sc, T).guitar); return guitarAdvanced(sc, g2, (p) => (arpEdit(sc, T, (a) => ({ ...a, guitar: { ...GA.normalize(a.guitar), ...p } })), gtApplied()), (id) => (arpEdit(sc, T, (a) => ({ ...a, guitar: { ...GA.normalize(a.guitar), on: true, motif: id } })), gtApplied())); }) : null
      ),
      on
        ? GA.HANDS.map((hd) => [
            h('span', { class: 'dlg-label' }, hd.label),
            h('div', { class: 'bwp-modes', role: 'radiogroup', 'aria-label': hd.label, style: '--c:#ff4d6d' }, GUITAR_MODES.filter(([id]) => (GA.MOTIFS.find((m) => 'g:' + m.id === id) || {}).hand === hd.id && gtrFits(id)).map(card)),
          ]).flat()
        : h('p', { class: 'dlg-hint' }, 'Son de guitare : « Guitare » joue les arpèges aux doigts, au médiator ou en grattage, avec de vraies formes d’accord.')
    );
  }
  function arpEdit(sc, T, f, focus) {
    const next = A1().normalize(f(arpOne(sc, T)));
    putOff(sc.sec, T, false);
    putPart(sc.sec, T, { one: next, mode: undefined });
    partChanged(focus);
  }

  /** Potentiomètre rotatif d'un réglage Arp One (même rendu que le panneau Arp One) : glisser, molette, flèches ; appliqué au lâcher. */
  function arpKnob(sc, T, one, mc) {
    const A = A1();
    let v = A.macroValue(one, mc.id);
    const num = h('b', {}, String(v));
    const ring = h('div', { class: 'arp-knob-ring' }, h('div', { class: 'arp-knob-cap' }, num));
    const now = h('span', { class: 'arp-knob-now' }, A.macroText(one, mc.id));
    const dial = h('div', { class: 'arp-knob-dial', id: 'bwaK-' + mc.id, role: 'slider', tabindex: '0', 'aria-label': mc.label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(v), 'aria-valuetext': now.textContent }, ring);
    const paint = () => {
      ring.style.setProperty('--p', v + '%');
      num.textContent = String(v);
      dial.setAttribute('aria-valuenow', String(v));
    };
    const live = (x) => {
      v = Math.max(0, Math.min(100, Math.round(x)));
      const p = A.normalize({ ...one, ...A.macroPatch(one, mc.id, v), macros: { ...one.macros, [mc.id]: v } });
      now.textContent = A.macroText(p, mc.id);
      dial.setAttribute('aria-valuetext', now.textContent);
      paint();
    };
    const commit = () => arpEdit(sc, T, (a) => ({ ...a, ...A.macroPatch(a, mc.id, v), macros: { ...a.macros, [mc.id]: v }, preset: '' }), '#bwaK-' + mc.id);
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
      if (moved) commit();
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointercancel', end);
    let wt = 0;
    dial.addEventListener('wheel', (e) => {
      e.preventDefault();
      live(v + (e.deltaY < 0 ? 2 : -2));
      clearTimeout(wt);
      wt = setTimeout(commit, 350);
    }, { passive: false });
    dial.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20 }[e.key];
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : d != null ? v + d : null;
      if (to == null) return;
      e.preventDefault();
      live(to);
      commit();
    });
    paint();
    return h('div', { class: 'arp-knob bwa-knob', 'data-k': mc.id, title: mc.what }, dial, h('b', { class: 'arp-knob-name' }, mc.label), now);
  }

  /** Fenêtre de choix du motif (même présentation que celle d'Arp One) : on choisit une tuile, puis « Choisir ». */
  function openMotifPicker(cur, apply) {
    const tools = SS.arpPanel.motifTools;
    const pick = { id: cur ? cur.id : '', cat: (cur && cur.cat) || 'all', q: '' };
    let dlg = document.getElementById('bwaMotifDialog');
    if (dlg) dlg.remove();
    dlg = h('dialog', { id: 'bwaMotifDialog', class: 'sd-dialog motif-dialog' }, h('form', { method: 'dialog' }));
    document.body.append(dlg);
    const done = () => (dlg.close(), dlg.remove());
    dlg.addEventListener('cancel', (e) => (e.preventDefault(), done()));
    const draw = () => {
      const q = pick.q.trim().toLowerCase();
      const recents = tools.recents();
      const match = (m) => !q || (m.name + ' ' + (m.tags || '') + ' ' + tools.example(m)).toLowerCase().includes(q);
      const inCat = (m, c) => c === 'all' || (c === 'recent' ? recents.includes(m.id) : m.cat === c);
      const cats = [{ id: 'recent', label: '★ Récents' }, { id: 'all', label: 'Tous les motifs' }, ...SS.MOTIF_CATS];
      const list = SS.MOTIFS.filter((m) => match(m) && inCat(m, q ? 'all' : pick.cat));
      const groups = q || pick.cat === 'all'
        ? SS.MOTIF_CATS.map((c) => ({ c, items: list.filter((m) => m.cat === c.id) })).filter((g) => g.items.length)
        : [{ c: null, items: pick.cat === 'recent' ? recents.map((id) => list.find((m) => m.id === id)).filter(Boolean) : list }];
      const sel = motifById(pick.id);
      const tile = (m) => h('button', { type: 'button', class: 'arp-style' + (m.id === pick.id ? ' active' : ''), 'data-id': m.id, onclick: () => ((pick.id = m.id), draw()) },
        h('span', { html: tools.icon(m) }), h('span', { class: 'arp-style-name' }, m.name), h('small', { class: 'arp-style-ex' }, tools.example(m)));
      const search = h('input', { type: 'search', class: 'motif-search', placeholder: 'Rechercher : octave, basse, montée, synthwave…', value: pick.q });
      search.addEventListener('input', () => {
        pick.q = search.value;
        draw();
        const s2 = dlg.querySelector('.motif-search');
        s2.focus();
        s2.setSelectionRange(s2.value.length, s2.value.length);
      });
      dlg.querySelector('form').replaceChildren(
        h('div', { class: 'motif-head' }, h('h2', {}, 'Choisir un motif'), search),
        h('div', { class: 'motif-body' },
          h('nav', { class: 'motif-cats' }, cats.map((c) => h('button', { type: 'button', class: 'motif-cat' + (!q && pick.cat === c.id ? ' active' : ''), onclick: () => ((pick.cat = c.id), (pick.q = ''), draw()) },
            h('span', {}, c.label), h('small', {}, String(c.id === 'recent' ? recents.length : SS.MOTIFS.filter((m) => inCat(m, c.id)).length))))),
          h('div', { class: 'motif-list' },
            groups.length ? groups.map((g) => h('section', { class: 'motif-group' }, g.c ? h('h3', {}, g.c.label) : null, h('div', { class: 'arp-styles' }, g.items.map(tile)))) : h('p', { class: 'arp-help' }, 'Aucun motif ne correspond.'))
        ),
        h('div', { class: 'dlg-footer motif-foot' },
          h('span', { class: 'motif-now' }, sel ? [h('span', { html: tools.icon(sel) }), h('span', {}, h('b', {}, sel.name), h('small', {}, tools.example(sel)))] : null),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn', id: 'bwaMotifCancel', onclick: done }, 'Annuler'),
          h('button', { type: 'button', class: 'btn btn-accent', id: 'bwaMotifOk', disabled: !sel, onclick: () => { const m = motifById(pick.id); done(); if (m) { tools.remember(m.id); apply(m, '#bwaName'); } } }, 'Choisir'))
      );
    };
    draw();
    dlg.showModal();
  }
  /*
   * « Avancé… » : la fenêtre Arp One de la Grille (js/arppanel.js, tous les niveaux et modules) sur les réglages de la
   * scène. Elle joue avec la piste d'écoute du musicien, en boucle sur les accords de la scène ; OK (ou fermer) les
   * enregistre dans la scène, ou dans toutes celles où l'arpège joue ; la part garde adv (pastille « Réglages avancés »).
   */
  function arpHostChords(sc) {
    const sec = specEff().sections[sc.sec];
    if (!sec || !sec.chords) return { bars: 1, chords: [] };
    let spans = [];
    try {
      spans = SS.bandSong.spansOf(sec, sc.key, sc.bars);
    } catch (e) {
      return { bars: 1, chords: [] };
    }
    // la boucle : la plus courte grille qui se répète dans la scène (8 mesures au plus)
    const sig = (b) => spans.filter((x) => x.step >= b * SPB() && x.step < (b + 1) * SPB()).map((x) => `${x.step % SPB()}:${x.chord.rootPc}${x.chord.type}`).join(',');
    let bars = Math.min(sc.bars, 8);
    for (let p = 1; p <= Math.min(sc.bars, 8); p++) {
      if (sc.bars % p) continue;
      let same = true;
      for (let b = p; b < sc.bars && same; b++) same = sig(b) === sig(b % p);
      if (same) {
        bars = p;
        break;
      }
    }
    let prev = null;
    const chords = spans.filter((x) => x.step < bars * SPB()).map((x) => {
      const notes = SS.bandSong.voiceChord(x.chord, prev, 57, 76);
      prev = notes;
      return { step: x.step, len: Math.min(x.len, bars * SPB() - x.step), notes, bass: x.chord.bassPc != null && x.chord.bassPc !== x.chord.rootPc ? x.chord.bassPc : undefined, name: SS.harmony.chordName(sc.key, { ...x.chord, bassPc: x.chord.bassPc ?? x.chord.rootPc }) };
    });
    return { bars, chords };
  }
  function openArpAdvanced(sc, T) {
    const proj = listenProject();
    const lt = proj && proj.tracks.find((t) => t.col === T.col.id);
    if (!lt || !SS.arpPanel) return;
    stopListen();
    const { bars, chords } = arpHostChords(sc);
    const proxy = { ...lt, arp: JSON.parse(JSON.stringify(arpOne(sc, T))), arpOn: true, events: [] };
    delete proxy.follow;
    const plays = (x) => !mutedIn(x.sec, T) && !!((partOf(x.sec, T) || {}).one || (partOf(x.sec, T) || {}).mode || planMode(x, T));
    SS.arpPanel.open(proxy, {
      host: {
        project: () => proj,
        changed: () => {},
        title: `${lt.name} — ${sc.name}`,
        level: 'avance',
        bars,
        chords,
        apply: (arp, all) => {
          const to = all ? S.wiz.res.scenes.filter((x) => x.sec === sc.sec || plays(x)) : [sc];
          [...new Set(to.map((x) => x.sec))].forEach((sec) => {
            putOff(sec, T, false);
            putPart(sec, T, { one: arp, mode: undefined, adv: true });
          });
          partChanged('#bwaAdv');
        },
      },
    });
  }
  const ARP_RATES = [[0.5, '1/8'], [1, '1/16'], [1.5, '1/16 triolet'], [2, '1/32']];
  function arpBody(sc, T) {
    const A = A1();
    const o = partOf(sc.sec, T) || {};
    const insp = planMode(sc, T);
    const one = arpOne(sc, T);
    const muted = mutedIn(sc.sec, T);
    const cur = SS.motifOf(one);
    const cat = cur && SS.MOTIF_CATS.find((c) => c.id === cur.cat);
    // un motif d'Arp One va aux scènes choisies au pied (Scènes : Cette scène | Même type | Toutes) ; les boutons, à la scène
    const applyMotif = (m, focus) => {
      motifTargets(sc, T, (x) => !!((partOf(x.sec, T) || {}).one || (partOf(x.sec, T) || {}).mode || planMode(x, T))).forEach((x) => {
        const a = arpOne(x, T);
        putOff(x.sec, T, false);
        putPart(x.sec, T, { one: A.normalize({ ...a, ...SS.motifPatch(a, m) }), mode: undefined });
      });
      partChanged(focus);
    };
    const rateKey = (r) => String(ARP_RATES.find(([x]) => Math.abs(x - r) < 1e-6)?.[0] ?? r);
    const rates = ARP_RATES.map(([r, t]) => [String(r), t]);
    if (!ARP_RATES.some(([r]) => rateKey(one.rate) === String(r))) rates.push([String(one.rate), A.rateLabel(one.rate)]);
    const tools = SS.arpPanel.motifTools;
    const motifLine = h(
      'div',
      { class: 'bwa-motif' },
      h(
        'button',
        { type: 'button', class: 'bwa-name', id: 'bwaName', title: 'Choisir un autre motif', 'aria-haspopup': 'dialog', onclick: () => openMotifPicker(cur, applyMotif) },
        h('span', { class: 'bwa-icon', html: cur ? tools.icon(cur) : '' }),
        h('span', { class: 'bwa-nt' }, h('b', {}, cur ? cur.name : 'Motif perso'), h('small', {}, (cat ? cat.label : 'Réglages à toi') + (o.one ? '' : ' · départ d’après l’inspiration'))),
        h('span', { class: 'bwa-chev', 'aria-hidden': 'true' }, '›')
      ),
      h('button', { type: 'button', class: 'btn bwa-nav', id: 'bwaPrev', 'aria-label': 'Motif précédent', title: 'Motif précédent', onclick: () => applyMotif(SS.motifStep(one, -1), '#bwaPrev') }, '‹'),
      h('button', { type: 'button', class: 'btn bwa-nav', id: 'bwaNext', 'aria-label': 'Motif suivant', title: 'Motif suivant', onclick: () => applyMotif(SS.motifStep(one, 1), '#bwaNext') }, '›'),
      h('button', { type: 'button', class: 'btn bwa-surprise', id: 'bwaSurprise', title: 'Un nouvel arpège tiré au hasard', onclick: () => arpEdit(sc, T, (a) => A.normalize(SS.arpSurprise(a, {})), '#bwaSurprise') }, 'Surprends-moi'),
      partSeg('Vitesse', 'bwaRate', rates, rateKey(one.rate), (v) => arpEdit(sc, T, (a) => ({ ...a, rate: +v }), `#bwaRate [data-v="${v}"]`))
    );
    const knobs = h('div', { class: 'bwa-knobs' }, ...A.MACROS.map((mc) => arpKnob(sc, T, one, mc)));
    // ★ Pour cette scène : les arpèges conseillés pour ce type de scène (js/scenestars.js) ; un arpège ajouté joue le premier
    const extra = BG().isExtraId(T.musician);
    const playing = muted || o.one ? null : BS().fitMode('arp', o.mode || insp);
    const pickArp = (id) => {
      motifTargets(sc, T, (x) => !!((partOf(x.sec, T) || {}).one || (partOf(x.sec, T) || {}).mode || planMode(x, T))).forEach((x) => {
        putOff(x.sec, T, false);
        putPart(x.sec, T, { mode: id === planMode(x, T) ? undefined : id, one: undefined, adv: undefined });
      });
      partChanged(`#bwaStars [data-id="${id}"]`);
    };
    const stars = sceneStarsOf(sc, T);
    const starRow = stars.length
      ? h(
          'div',
          { class: 'mot-chips bwa-stars', id: 'bwaStars', role: 'radiogroup', 'aria-label': 'Arpèges conseillés pour cette scène' },
          h('span', { class: 'bh-lbl' }, '★ Pour cette scène'),
          ...stars.map((id) =>
            h(
              'button',
              { type: 'button', role: 'radio', class: 'mot-chip star' + (id === playing ? ' on' : ''), 'aria-checked': String(id === playing), 'data-id': id, title: nameOf(ARP_MODES, id) + ' : ' + (ARP_MODES.find((x) => x[0] === id) || [])[2], onclick: () => pickArp(id) },
              '★ ' + nameOf(ARP_MODES, id),
              extra && !o.mode && !o.one && id === playing ? h('em', { class: 'mot-n' }, 'auto') : null
            )
          ),
          SS.helpTip('Les arpèges qui conviennent à ce type de scène (intro, couplet, refrain…). Un arpège ajouté joue d’office le premier (auto). Un clic le pose sur la scène (ou sur les scènes choisies au pied) et remet ses réglages au départ ; ‹ › et Surprends-moi parcourent tous les motifs d’Arp One.', '★ Pour cette scène')
        )
      : null;
    return [
      partHead(sc, T, 'arpège', true),
      rollBox(sc, T),
      autoCard(sc, T, { fit: true }),
      h(
        'section',
        { class: 'bwp-card bwa mot-pick' },
        h(
          'div',
          { class: 'bwp-ch' },
          h('b', {}, `Arpège de « ${sc.name} »`),
          h('span', { class: 'bh-info' }, 'Arp One'),
          o.adv && o.one ? h('button', { type: 'button', class: 'bwa-advchip', id: 'bwaAdvChip', title: 'Réglages faits dans la fenêtre Arp One : clic pour la rouvrir', onclick: () => openArpAdvanced(sc, T) }, '✎ Réglages avancés') : null,
          h('span', { class: 'spacer' }),
          one.guitar && one.guitar.on ? null : h('button', { type: 'button', class: 'btn btn-small', id: 'bwaAdv', 'aria-haspopup': 'dialog', title: 'Arp One complet : grille des pas, lignes, modules (Geste, Écho, Ratchet, Évolution…)', onclick: () => openArpAdvanced(sc, T) }, 'Avancé…'),
          playBox(sc, T, 'up16')
        ),
        isGuitarist(T) ? arpGuitar(sc, T, one) : null,
        one.guitar && one.guitar.on ? null : starRow,
        one.guitar && one.guitar.on ? null : motifLine,
        one.guitar && one.guitar.on ? null : knobs,
        muted ? h('p', { class: 'dlg-hint' }, 'L’arpège est coupé dans cette scène : un réglage le rallume.') : null,
        !insp && !o.one && !o.mode ? h('p', { class: 'dlg-hint' }, 'L’inspiration ne joue pas d’arpège dans cette scène : un premier réglage (motif, bouton, vitesse) l’allume.') : null,
        one.guitar && one.guitar.on ? null : h('div', { class: 'bwp-row mot-foot' }, motifScope())
      ),
    ];
  }
  return { A1, ARP_START, arpStart, arpOne, arpSub, arpHostChords, arpBody };
};
