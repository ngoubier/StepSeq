/*
 * Assistant « Nouvelle chanson », fenêtre « Varier » (maquette validée le 2026-12-06) : la scène telle qu'elle est (A) et
 * trois variantes (B, C, D) à écouter puis à garder. Moteur : js/scenevary.js (choix des motifs) ; chaque variante est
 * une partie de scène (parts[section]) que la chanson construit comme les autres (buildWith de js/band.js).
 *
 * Ouverture : bouton « ✦ Varier » de la tête de scène des étapes des musiciens, ou clic droit sur une scène de la frise.
 * Écoute : la scène tourne en boucle ; cliquer une carte fait passer à cette variante à la fin de la mesure en cours (les
 * notes de la scène sont remplacées sur place dans le projet d'écoute). Écoute pré-calculée : la scène repart du début.
 * « Garder » écrit la partie dans le brouillon, pour tous les passages de la scène ou à partir du 2e (copie « Couplet 2 ») ;
 * le message qui suit propose « Annuler ».
 *
 * SS.bandVary(ctx) reçoit au premier usage les outils de band.js et rend { open, close, render, onStep, frise, apply, state }.
 * Utilisé par : js/band.js (et js/bandclaude.js pour Claude).
 */
'use strict';

SS.bandVary = (ctx) => {
  const { $, S, h, el, clone, renderWiz, wizSong, buildWith, insSteps, partOf, planMode, mutedIn, putPart, BS, SPB, BEAT, L, LID, listenProject, playScene, stopListen, drumStyle, meterLib, kbFits, gtFits, gtName, arpName, KIND_COLOR, copySec, formOf, SEC_STATE, secName, PLAY, STOP } = ctx;
  const V = () => SS.sceneVary;
  const LETTERS = 'ABCD';
  const KIND_WORD = { drums: 'Batterie', bass: 'Basse', chords: 'Nappe', keys: 'Clavier', guitar: 'Guitare', arp: 'Arpège' };
  /** Énergie d'une scène sans motif de batterie choisi (le plan joue) : calme, moyenne ou intense selon son type. */
  const SEC_ENERGY = { intro: 1, verse: 2, pre: 2, chorus: 3, bridge: 1, outro: 1 };

  const styleOf = () => (SS.sceneStars ? SS.sceneStars.styleOfPreset(S.presetId) : null);
  const sceneOf = (sec) => (S.wiz.res ? S.wiz.res.scenes.find((x) => x.sec === sec) : null);
  const plays = (sec) => {
    const res = S.wiz.res;
    const sc = sceneOf(sec);
    return sc ? res.song.reduce((a, b) => a + (b.scene === sc.id ? b.repeat : 0), 0) : 0;
  };

  /**
   * Musiciens de la scène qui peuvent changer, avec leurs motifs possibles (format de SS.sceneVary.propose) :
   * [{ T, m: { key, kind, cur, energy, voicing, options } }]. Un musicien muet, sans jeu, ou réglé finement (Arp One,
   * riff de guitare) n'est pas proposé.
   */
  function varIns(sc) {
    const st = styleOf();
    const out = [];
    insSteps().forEach((T) => {
      if (mutedIn(sc.sec, T)) return;
      const d = partOf(sc.sec, T) || {};
      if (T.kit) {
        const lib = meterLib() || (SS.DRUM_PATTERNS[drumStyle()] || []).map((p) => ({ ...p, st: drumStyle() }));
        const list = lib.filter((p) => BS().fitLanes(p.lanes) && /[xo]/.test(p.lanes.K || '') && /[xo]/.test((p.lanes.S || '') + (p.lanes.C || '') + (p.lanes.R || ''))); // un vrai groove : grosse caisse et caisse claire (ou clap, rimshot)
        if (!list.length || (!d.pattern && !planMode(sc, T))) return;
        const cur = d.pattern && (d.style || drumStyle()) === (list[0] || {}).st ? list.find((p) => p.id === d.pattern) : null;
        const energy = cur ? cur.energy : SEC_ENERGY[SS.sceneStars ? SS.sceneStars.kindOf(sc.sec) : 'verse'] || 2;
        out.push({ T, m: { key: T.key, kind: 'drums', cur: cur ? cur.id : null, energy, options: list.map((p) => ({ id: p.id, name: p.name, energy: p.energy, st: p.st })) } });
        return;
      }
      const cur = d.mode || planMode(sc, T);
      if (!cur || d.one) return;
      const ok = (kind) => (m) => BS().MODES()[kind].includes(m) && BS().meterOK(kind, m);
      if (T.kind === 'bass' || T.kind === 'chords') {
        if (!SS.sceneStars) return;
        if (T.kind === 'chords' && /^g:/.test(cur)) return; // guitare jouée comme une nappe : motifs de guitare, pas de nappe
        const c = SS.sceneStars.candidates(T.kind, st, { ok: ok(T.kind), spb: SPB() });
        const L0 = T.kind === 'bass' ? SS.bassMotifs : SS.padMotifs;
        out.push({ T, label: L0.name(cur), m: { key: T.key, kind: T.kind, cur, voicing: d.voicing, options: c.ids.map((id) => ({ id, name: L0.name(id), fam: c.familyOf(id) })) } });
      } else if (T.kind === 'keys' && SS.keyboardist) {
        const KB = SS.keyboardist;
        const ids = [...KB.modesOf('acc'), ...KB.modesOf('arp')].filter((id) => kbFits(id) && (!st || KB.inStyle(id, st)));
        out.push({ T, label: KB.name(cur), m: { key: T.key, kind: 'keys', cur, options: ids.map((id) => ({ id, name: KB.name(id), fam: KB.familyOf(id) })) } });
      } else if (T.kind === 'guitar' && SS.guitarist) {
        const jeu = SS.guitarist.jeuOf(cur) || 'acc';
        if (jeu === 'riff' || !SS.sceneStars) return;
        const c = SS.sceneStars.candidates('guitar', st, { ok: (m) => ok('guitar')(m) && gtFits(m), spb: SPB(), jeu });
        out.push({ T, label: gtName(cur), m: { key: T.key, kind: 'guitar', cur, options: c.ids.map((id) => ({ id, name: gtName(id), fam: c.familyOf(id) })) } });
      } else if (T.kind === 'arp' && SS.sceneStars) {
        const ids = SS.sceneStars.ARP_IDS.filter(ok('arp'));
        out.push({ T, label: arpName(cur), m: { key: T.key, kind: 'arp', cur, options: ids.map((id) => ({ id, name: arpName(id) })) } });
      }
    });
    return out.filter((x) => x.m.options.length > 1 || x.m.kind === 'chords');
  }

  /** Partie de la scène avec les changements d'une variante (le brouillon n'est pas touché). */
  function partWith(sec, changes, ins) {
    const saved = S.wiz.parts;
    S.wiz.parts = clone(saved);
    try {
      changes.forEach((c) => {
        const x = ins.find((i) => i.m.key === c.key);
        if (!x) return;
        if (c.kind === 'drums') {
          const o = x.m.options.find((p) => p.id === c.to);
          if (o && c.to !== c.from) putPart(sec, x.T, { style: o.st, pattern: o.id, edits: undefined });
        } else {
          const patch = {};
          if (c.to !== c.from) patch.mode = c.to;
          if (c.voicing) patch.voicing = c.voicing;
          if (Object.keys(patch).length) putPart(sec, x.T, patch);
        }
      });
      return S.wiz.parts[sec] ? clone(S.wiz.parts[sec]) : null;
    } finally {
      S.wiz.parts = saved;
    }
  }

  /** Calcule A et les variantes (chacune construite pour l'écoute et les miniatures). */
  function compute(w) {
    const res = wizSong().res;
    const sc = res && res.scenes.find((x) => x.sec === w.sec);
    if (!sc) return false;
    const ins = varIns(sc);
    w.ins = ins.map((x) => ({ key: x.T.key, kind: x.m.kind, name: x.T.title || x.T.name, cols: x.T.cols.map((c) => c.id), kit: !!x.T.kit, cur: x.m.cur, curName: curName(x) }));
    ins.forEach((x) => w.free[x.T.key] === undefined && (w.free[x.T.key] = true));
    const props = V().propose(ins.filter((x) => w.free[x.T.key]).map((x) => x.m), { seed: w.seed });
    const base = S.wiz.parts[w.sec] ? clone(S.wiz.parts[w.sec]) : null;
    w.list = [{ intent: 'base', label: 'Actuelle', changes: [], part: base, data: sc.data }];
    props.forEach((v) => {
      const part = partWith(w.sec, v.changes, ins);
      const parts = { ...S.wiz.parts };
      if (part) parts[w.sec] = part;
      else delete parts[w.sec];
      const r = buildWith(parts);
      const vs = r && r.scenes.find((x) => x.sec === w.sec);
      if (vs) w.list.push({ ...v, part, data: vs.data });
    });
    if (w.sel >= w.list.length) w.sel = 0;
    return true;
  }
  function curName(x) {
    const m = x.m;
    if (!m.cur) return m.kind === 'drums' ? 'Jeu de l’inspiration' : '—';
    const o = m.options.find((p) => p.id === m.cur);
    return o ? o.name : x.label || (m.kind === 'drums' ? 'Jeu de l’inspiration' : m.cur);
  }

  /* ---------- ouverture, fermeture ---------- */
  function open(sec) {
    if (!S.wiz || !sceneOf(sec)) return false;
    if (S.wiz.vary) close();
    const w = { sec, seed: 1 + Math.floor(Math.random() * 1e6), free: {}, sel: 0, playing: 0, pending: null, keep: 'all', list: [], ins: [] };
    if (!compute(w)) return false;
    S.wiz.vary = w;
    renderWiz();
    return true;
  }
  /** Remet la scène A dans le projet d'écoute (elle continue de jouer), puis ferme. */
  function close() {
    const w = S.wiz && S.wiz.vary;
    if (!w) return;
    if (w.playing) swap(w, 0, true);
    S.wiz.vary = null;
    renderWiz();
  }

  /* ---------- écoute ---------- */
  /** Notes de la variante i dans la scène du projet d'écoute (now : rechargées tout de suite dans les pistes). */
  function swap(w, i, now) {
    const proj = L.proj;
    const sc = sceneOf(w.sec);
    const v = w.list[i];
    if (!proj || !sc || !v) return;
    const psc = proj.scenes.find((x) => x.id === sc.id);
    if (!psc) return;
    psc.data = Object.fromEntries(Object.entries(v.data).map(([id, d]) => [LID(id), clone(d)]));
    w.playing = i;
    if (now && proj.current === sc.id) SS.loadScene(proj, sc.id, { commit: false });
  }
  const hearing = (w) => {
    const sc = sceneOf(w.sec);
    return !!sc && L.mode === 'scene' && L.scene === sc.id && !L.paused;
  };
  /** Écoute la variante i : en lecture, au début de la mesure suivante ; sinon la scène part en boucle. */
  function listen(i) {
    const w = S.wiz.vary;
    if (!w || !w.list[i]) return;
    w.sel = i;
    const sc = sceneOf(w.sec);
    if (hearing(w) && !L.pre && L.step >= 0) {
      w.pending = i === w.playing ? null : i;
      return render();
    }
    listenProject();
    swap(w, i, false);
    w.pending = null;
    playScene(sc.id);
    render();
  }
  /** Pas joué (écoute de l'assistant) : le changement de variante attend le dernier temps de la mesure. */
  function onStep(step) {
    const w = S.wiz && S.wiz.vary;
    if (!w) return;
    if (w.pending != null && step >= 0 && hearing(w) && step % SPB() >= SPB() - BEAT()) {
      swap(w, w.pending, true);
      w.pending = null;
      render();
    } else if (step < 0 && w.pending != null) {
      w.pending = null;
      render();
    }
    markCursor(step);
  }
  /** Curseur des miniatures de la carte qui joue. */
  function markCursor(step) {
    const box = $('#bwVary');
    if (!box) return;
    box.querySelectorAll('.bwv-mini i.now').forEach((x) => x.classList.remove('now'));
    const w = S.wiz.vary;
    if (!w || step < 0 || !hearing(w)) return;
    const s = step % SPB();
    box.querySelectorAll(`.bwv-card[data-i="${w.playing}"] .bwv-mini i[data-s="${s}"]`).forEach((x) => x.classList.add('now'));
  }

  /* ---------- garder ---------- */
  /** À partir du 2e passage : les passages suivants deviennent une copie de la scène (« Couplet 2 »). → id de la copie */
  function splitLater(sec) {
    const flat = [];
    formOf().forEach((b, i) => { for (let r = 0; r < b.repeat; r++) flat.push({ id: b.id, blk: i }); });
    const first = flat.findIndex((x) => x.id === sec);
    if (first < 0) return null;
    const nid = copySec(sec);
    if (!nid) return null;
    flat.forEach((x, k) => k > first && x.id === sec && ((x.id = nid), (x.blk = -1 - x.blk)));
    const f = [];
    flat.forEach((x) => {
      const b = f[f.length - 1];
      if (b && b.id === x.id && b.blk === x.blk) b.repeat++;
      else f.push({ id: x.id, repeat: 1, blk: x.blk });
    });
    S.wiz.form = f.map((b) => ({ id: b.id, repeat: b.repeat }));
    return nid;
  }
  /** Garde la variante i (scope : 'all' ou 'later'). → { sec, name, label } ou null */
  function apply(i, scope) {
    const w = S.wiz && S.wiz.vary;
    const v = w && w.list[i];
    if (!v || !i) return null;
    const snap = { parts: clone(S.wiz.parts), secs: clone(S.wiz.secs), form: clone(S.wiz.form || null) };
    let sec = w.sec;
    if ((scope || w.keep) === 'later' && plays(w.sec) > 1) {
      const nid = splitLater(w.sec);
      if (nid) sec = nid;
    }
    if (v.part) S.wiz.parts[sec] = clone(v.part);
    else delete S.wiz.parts[sec];
    const name = secName(sec);
    S.wiz.vary = null;
    renderWiz();
    const undo = () => {
      S.wiz.parts = snap.parts;
      S.wiz.secs = snap.secs;
      S.wiz.form = snap.form;
      if (sec !== w.sec) SEC_STATE.forEach((k) => k !== 'parts' && delete S.wiz[k][sec]);
      renderWiz();
    };
    const msg = sec !== w.sec ? `« ${name} » créée avec la variante ${LETTERS[i]} (${v.label})` : `${name} : variante ${LETTERS[i]} gardée (${v.label})`;
    if (SS.ui && SS.ui.toast) SS.ui.toast(msg, 7000, { label: 'Annuler', run: undo });
    return { sec, name, label: v.label, undo };
  }

  /* ---------- fenêtre ---------- */
  /** Miniature d'une variante : une ligne par musicien qui peut changer, sur la première mesure. */
  function mini(w, v) {
    const n = SPB();
    const rows = w.ins.map((x) => {
      const on = new Array(n).fill(0); // 0 rien, 1 attaque, 2 tenue
      x.cols.forEach((id) => {
        const d = v.data[id];
        if (!d) return;
        if (d.steps) d.steps.slice(0, n).forEach((s, k) => s > 0 && (on[k] = 1));
        (d.events || []).forEach((e) => {
          if (e.step >= n) return;
          on[e.step] = 1;
          for (let k = e.step + 1; k < Math.min(n, e.step + e.len); k++) on[k] = on[k] || 2;
        });
      });
      return [h('span', { class: 'bwv-mlab' }, KIND_WORD[x.kind] || x.name), ...on.map((o, s) => h('i', { class: o === 1 ? 'a' : o === 2 ? 't' : '', 'data-s': s, style: `--k:${KIND_COLOR[x.kind]}` }))];
    });
    return h('div', { class: 'bwv-mini', style: `grid-template-columns:64px repeat(${n},1fr)` }, ...rows.flat());
  }
  function card(w, v, i) {
    const playingNow = hearing(w) && w.playing === i;
    const lines = w.ins.map((x) => {
      const c = v.changes.find((y) => y.key === x.key);
      const changed = !!c && (c.to !== c.from || !!c.voicing);
      const what = c && c.to !== c.from ? c.name : x.curName;
      const extra = c && c.voicing ? ` · voicing ${c.voicing === 'open' ? 'ouvert' : 'serré'}` : '';
      return h('div', { class: 'bwv-line' + (i > 0 && !changed ? ' same' : '') }, h('i', { style: `background:${KIND_COLOR[x.kind]}` }), h('span', { class: 'bwv-who' }, x.name), h('span', { class: 'bwv-what' }, what + extra), i > 0 && changed ? h('span', { class: 'bwv-new', title: 'Change dans cette variante' }, '●') : null);
    });
    return h(
      'div',
      {
        class: 'bwv-card' + (i === w.sel ? ' on' : '') + (playingNow ? ' playing' : '') + (w.pending === i ? ' pending' : ''),
        role: 'radio', tabindex: 0, 'aria-checked': String(i === w.sel), 'data-i': i,
        onclick: () => listen(i),
        onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), listen(i)),
      },
      h('div', { class: 'bwv-top' }, h('b', { class: 'bwv-let' }, LETTERS[i]), h('b', { class: 'bwv-lab' }, v.label), h('span', { class: 'spacer' }), h('span', { class: 'bwi-state' }, playingNow ? '♪ en écoute' : w.pending === i ? '… à la mesure' : '▶')),
      mini(w, v),
      h('div', { class: 'bwv-lines' }, ...lines)
    );
  }
  function render() {
    let box = $('#bwVary');
    const w = S.wiz && S.wiz.vary;
    if (w && !sceneOf(w.sec)) S.wiz.vary = null;
    if (!S.wiz || !S.wiz.vary) {
      if (box) box.remove();
      return;
    }
    if (!box) {
      box = h('div', { class: 'bw-insp bw-vary', id: 'bwVary' });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      });
      el.querySelector('.band-shell').append(box);
    }
    const sc = sceneOf(w.sec);
    const n = plays(w.sec);
    const on = hearing(w);
    const reroll = () => {
      w.seed++;
      compute(w);
      if (on && w.sel) w.pending = w.sel;
      render();
    };
    const body = h(
      'div',
      { class: 'bwi-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bwvTitle' },
      h(
        'header',
        { class: 'bwi-head' },
        h('h3', { id: 'bwvTitle' }, `✦ Varier « ${sc.name} »`),
        SS.helpTip('Trois autres façons de jouer la même scène, sur les mêmes accords et la même mélodie : d’autres motifs de batterie, de basse, de nappe, de clavier, de guitare ou d’arpège. Clique une carte pour l’écouter : pendant la lecture, la scène passe à cette variante au début de la mesure suivante. Rien ne change tant que tu ne gardes pas.', 'Varier une scène'),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn bt-btn bt-play' + (on ? ' on' : ''), id: 'bwvPlay', title: on ? 'Arrêter' : 'Écouter la carte choisie en boucle', 'aria-label': on ? 'Arrêter' : 'Écouter', html: on ? STOP : PLAY, onclick: () => (on ? (stopListen(), render()) : listen(w.sel)) }),
        h('button', { type: 'button', class: 'btn btn-icon', id: 'bwvClose', 'aria-label': 'Fermer sans rien changer', title: 'Fermer sans rien changer', onclick: close, html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' })
      ),
      h(
        'div',
        { class: 'bwi-body' },
        h(
          'div',
          { class: 'bwi-row', id: 'bwvFree' },
          h('span', { class: 'bh-lbl' }, 'Peut changer'),
          ...w.ins.map((x) => h('button', {
            type: 'button', class: 'chip bwv-free' + (w.free[x.key] ? ' active' : ''), 'aria-pressed': String(!!w.free[x.key]), 'data-key': x.key, style: `--k:${KIND_COLOR[x.kind]}`,
            disabled: w.free[x.key] && w.ins.filter((y) => w.free[y.key]).length === 1,
            onclick: () => {
              w.free[x.key] = !w.free[x.key];
              compute(w);
              if (on && w.sel) w.pending = w.sel;
              render();
            },
          }, x.name)),
          SS.helpTip('Éteins un musicien pour qu’il joue comme avant dans toutes les variantes. Les variantes sont alors tirées de nouveau.', 'Peut changer')
        ),
        w.ins.length
          ? h('div', { class: 'bwv-cards', role: 'radiogroup', 'aria-label': 'Variantes' }, ...w.list.map((v, i) => card(w, v, i)))
          : h('p', { class: 'bh-info' }, 'Aucun musicien de cette scène n’a de motif à changer.')
      ),
      h(
        'footer',
        { class: 'bwi-foot' },
        h('button', { type: 'button', class: 'btn', id: 'bwvReroll', disabled: !w.ins.length, onclick: reroll }, '↻ Trois autres'),
        h('span', { class: 'spacer' }),
        n > 1
          ? h('label', { class: 'bwv-keep' }, h('span', { class: 'bh-lbl' }, 'Garder pour'), h('select', { id: 'bwvScope', onchange: (e) => (w.keep = e.target.value) },
              h('option', { value: 'all', selected: w.keep === 'all' }, `les ${n} passages`),
              h('option', { value: 'later', selected: w.keep === 'later' }, 'à partir du 2ᵉ passage (nouvelle scène)')),
            SS.helpTip(`Les ${n} passages : « ${sc.name} » change partout où elle joue. À partir du 2ᵉ passage : le premier reste comme il est, les suivants deviennent une scène à part (« ${sc.name.replace(/\s+\d+$/, '')} 2 »), avec la variante.`, 'Garder pour'))
          : null,
        h('button', { type: 'button', class: 'btn', id: 'bwvCancel', onclick: close }, 'Annuler'),
        h('button', { type: 'button', class: 'btn btn-accent', id: 'bwvKeep', disabled: !w.sel, onclick: () => apply(w.sel) }, `Garder ${LETTERS[w.sel]}`)
      )
    );
    const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id || (document.activeElement.dataset.i != null ? 'i' + document.activeElement.dataset.i : null) : null;
    box.replaceChildren(body);
    const f = focus && (focus[0] === 'i' && /^i\d$/.test(focus) ? $(`.bwv-card[data-i="${focus.slice(1)}"]`, box) : $('#' + CSS.escape(focus), box));
    (f || $('#bwvClose', box)).focus();
  }

  /* ---------- frise : clic droit sur une scène ---------- */
  let menu = null;
  const closeMenu = () => (menu && menu.remove(), (menu = null));
  function frise(bar) {
    bar.addEventListener('contextmenu', (e) => {
      const c = e.target.closest('.wpb-sc');
      const b = c && bar._pb ? bar._pb.m.blocks[Number(c.dataset.i)] : null;
      if (!b || !b.sec) return;
      e.preventDefault();
      closeMenu();
      const item = h('button', { type: 'button', role: 'menuitem', id: 'bwvMenuVary', onclick: () => (closeMenu(), open(b.sec)) }, '✦ Varier cette scène…');
      menu = h('div', { class: 'pbm-menu', role: 'menu', 'aria-label': b.name }, h('div', { class: 'pbm-head' }, b.name), item);
      document.body.append(menu);
      const r = c.getBoundingClientRect();
      const x = e.clientX || r.left;
      const y = e.clientY ? e.clientY + 4 : r.bottom + 4;
      menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4)) + 'px';
      menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4)) + 'px';
      item.focus({ preventScroll: true });
    });
    document.addEventListener('pointerdown', (e) => menu && !menu.contains(e.target) && closeMenu(), true);
    document.addEventListener('keydown', (e) => menu && e.key === 'Escape' && (e.preventDefault(), closeMenu()), true);
  }

  const state = () => S.wiz && S.wiz.vary;
  return { open, close, render, onStep, frise, apply, listen, state, varIns, reroll: () => { const w = state(); if (w) { w.seed++; compute(w); render(); } } };
};
