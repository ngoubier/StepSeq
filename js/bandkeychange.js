/* Assistant « Nouvelle chanson », fenêtre « Changement » : changer de tonalité ou de mode d'une scène à l'autre (moteur : js/keychange.js).
 * Sorti de js/band.js sans changement de comportement : SS.bandKeyChange(ctx) reçoit au premier usage les outils
 * de band.js (état S, rendu, parties des scènes…) et rend les fonctions que band.js appelle. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js. */
'use strict';

SS.bandKeyChange = (ctx) => {
  const { $, S, clone, renderWiz, wizSong, songKey, gridOf, SEC_STATE, formOf, copySec, SPB, BEAT, L, listenSong, stopListen, secName, h, ST, el, HM, PAUSE, PLAY, STOP, refreshMelFrame } = ctx;
  /* ---------- Fenêtre « Changement » : changer de tonalité ou de mode d'une scène à l'autre (js/keychange.js) ----------
   * Elle part de la scène jouée juste avant dans l'arrangement (sinon de la tonalité de la chanson) et propose les gestes
   * qui ont un sens depuis son mode. Clic sur un geste : la chanson s'écoute à partir de la scène d'avant, avec le
   * changement (S.wiz.kc.preview, lu par harmonyOpts). « Appliquer » écrit la tonalité et les accords dans le brouillon.
   */
  /** Scène jouée juste avant la première fois que `sc` joue : { sc, block } (null si elle ouvre la chanson ou ne joue pas). */
  function kcPrev(res, sc) {
    const i = res.song.findIndex((b) => b.scene === sc.id);
    for (let j = i - 1; j >= 0; j--) {
      const p = res.scenes.find((x) => x.id === res.song[j].scene);
      if (p && p.sec !== sc.sec) return { sc: p, block: j };
    }
    return null;
  }
  /** Pastille d'une scène qui change de tonalité par rapport à celle d'avant (« ↗ ½ ton », « relatif »), sinon null. */
  function kcBadge(res, sc) {
    const p = kcPrev(res, sc);
    return p ? SS.keyChange.describe(p.sc.key, sc.key) : null;
  }
  /** Nombre de fois qu'une scène joue dans l'arrangement. */
  const kcPlays = (res, id) => res.song.reduce((a, b) => a + (b.scene === id ? b.repeat : 0), 0);
  function openKc(sc) {
    const res = S.wiz.res;
    if (!res) return;
    S.wiz.ab = null; // un essai A/B en cours ne se mélange pas au changement
    S.wiz.kc = {
      sec: sc.sec,
      multi: kcPlays(res, sc.id) > 1,
      // l'arrangement avant la fenêtre : « Seulement la dernière fois » le découpe le temps de l'écoute, Annuler le remet
      snap: { form: clone(S.wiz.form || null), secs: clone(S.wiz.secs) },
      snapGrids: clone(S.wiz.grids),
      made: [],
      g: null, pass: false, own: true, follow: false, where: 'all', fam: 'all', preview: null, ctx: null,
    };
    S.wiz.kc.ctx = kcCtx(S.wiz.kc);
    renderWiz();
  }
  /**
   * Ce que le changement touche, d'après l'arrangement en cours (sans l'aperçu) : la scène (`sec` : la copie
   * « … final » si l'on ne change que la dernière fois), la scène d'avant, la tonalité de départ, les scènes d'après.
   */
  function kcCtx(w, sec = w.made[0] || w.sec) {
    w.preview = null;
    const res = wizSong().res;
    const sc = res.scenes.find((x) => x.sec === sec);
    const at = (id) => res.song.map((b, i) => (b.scene === id ? i : -1)).filter((i) => i >= 0);
    const first = at(sc.id)[0] ?? -1;
    const prev = kcPrev(res, sc);
    // « Les scènes d'après suivent » : celles qui ne jouent qu'après, dans la même tonalité que la scène
    const after = first < 0 ? [] : res.scenes.filter((x) => x.sec !== sc.sec && at(x.id).length && at(x.id).every((i) => i > first) && SS.keyChange.same(x.key, sc.key));
    return {
      sec: sc.sec,
      name: sc.name,
      from: prev ? prev.sc.key : songKey(),
      prev: prev ? { sec: prev.sc.sec, name: prev.sc.name, bars: prev.sc.bars, grid: gridOf(prev.sc).map((c) => ({ ...c })), block: prev.block } : null,
      base: { key: sc.key, bars: sc.bars, grid: gridOf(sc).map((c) => ({ ...c })) },
      after: after.map((x) => ({ sec: x.sec, name: x.name, key: x.key, grid: gridOf(x).map((c) => ({ ...c })) })),
      block: prev ? prev.block : Math.max(0, first),
    };
  }
  /** Remet l'arrangement d'avant la fenêtre (copies faites pour « Seulement la dernière fois » retirées). */
  function kcRestore(w) {
    S.wiz.form = clone(w.snap.form);
    S.wiz.secs = clone(w.snap.secs);
    w.made.forEach((id) => SEC_STATE.forEach((k) => delete S.wiz[k][id]));
    w.made = [];
  }
  /**
   * « Seulement la dernière fois » : la dernière reprise de la scène devient une copie « … final » (même mélodie) ; avec
   * un passage préparé dont la scène d'avant est la même scène (Refrain ×4), la reprise d'avant devient aussi une copie,
   * qui portera la dominante sans toucher aux autres refrains. → [copie finale, copie d'avant ?]
   */
  function kcSplit(sec, prepToo) {
    const flat = [];
    formOf().forEach((b, i) => { for (let r = 0; r < b.repeat; r++) flat.push({ id: b.id, blk: i }); });
    const last = flat.map((x) => x.id).lastIndexOf(sec);
    if (last < 0) return [];
    const made = [];
    const fin = copySec(sec, (stem) => `${stem} final`, { same: true });
    if (!fin) return [];
    flat[last] = { id: fin, blk: -1 };
    made.push(fin);
    if (prepToo && last > 0 && flat[last - 1].id === sec) {
      const pre = copySec(sec, null, { same: true });
      if (pre) {
        flat[last - 1] = { id: pre, blk: -2 };
        made.push(pre);
      }
    }
    // l'arrangement, bloc par bloc (les reprises qui se suivent dans un même bloc restent groupées)
    const f = [];
    flat.forEach((x) => {
      const b = f[f.length - 1];
      if (b && b.id === x.id && b.blk === x.blk) b.repeat++;
      else f.push({ id: x.id, repeat: 1, blk: x.blk });
    });
    S.wiz.form = f.map((b) => ({ id: b.id, repeat: b.repeat }));
    return made;
  }
  /** Tonalités et grilles que le geste choisi écrit : { keys, chords, to, g } (null sans geste). */
  function kcPatch(w) {
    const K = SS.keyChange;
    const c = w.ctx;
    const g = w.g && K.find(c.from, w.g);
    if (!g) return null;
    const to = g.to;
    const keys = { [c.sec]: to };
    const chords = { [c.sec]: !w.own && g.grid ? K.fitGrid(g.grid, c.base.bars, SPB()) : K.adaptGrid(c.base.grid, c.base.key, to) };
    if (w.pass && c.prev && g.iv) chords[c.prev.sec] = K.withPrep(c.prev.grid, c.from, to, c.prev.bars * SPB(), BEAT());
    if (w.follow) {
      const iv = K.tonicPc(to.tonic) - K.tonicPc(c.base.key.tonic);
      c.after.forEach((x) => {
        const mode = x.key.mode === c.base.key.mode ? to.mode : x.key.mode;
        const nk = K.target(x.key, { iv: (iv + 12) % 12, mode });
        keys[x.sec] = nk;
        if (mode !== x.key.mode) chords[x.sec] = K.adaptGrid(x.grid, x.key, nk);
      });
    }
    return { keys, chords, to, g };
  }
  /** Refait l'arrangement (découpe éventuelle) et le contexte du changement, sans l'aperçu. */
  function kcBuild(w) {
    kcRestore(w);
    if (w.where === 'last' && w.multi) w.made = kcSplit(w.sec, w.pass);
    w.ctx = kcCtx(w);
  }
  /** Le réglage a changé : l'écoute (si elle tourne, ou si `play`) repart de la scène d'avant avec le changement. */
  function kcHear(play) {
    const w = S.wiz.kc;
    const was = !!L.mode && !L.paused;
    kcBuild(w);
    const p = kcPatch(w);
    w.preview = p ? { keys: p.keys, chords: p.chords } : null;
    const go = p && (play || was);
    renderWiz();
    if (go) listenSong(Math.min(w.ctx.block, (S.wiz.res.song.length || 1) - 1));
  }
  function kcPick(id) {
    const w = S.wiz.kc;
    const g = SS.keyChange.find(w.ctx.from, id);
    if (!g) return;
    w.g = id;
    w.pass = !!g.prep;
    w.own = !g.grid; // un geste qui a sa grille la propose (pivot, modes…) ; sinon la scène garde ses accords
    kcHear(true);
  }
  function kcSet(k, v) {
    S.wiz.kc[k] = v;
    kcHear(false);
  }
  function closeKc() {
    const w = S.wiz.kc;
    if (!w) return;
    const heard = !!w.preview;
    kcRestore(w);
    S.wiz.kc = null;
    if (heard && L.mode) stopListen();
    renderWiz();
  }
  function applyKc() {
    const w = S.wiz.kc;
    if (!w) return;
    kcBuild(w); // l'arrangement tel qu'à l'écoute (copies comprises)
    const p = kcPatch(w);
    if (!p) return;
    Object.assign(S.wiz.keys, p.keys);
    Object.assign(S.wiz.grids, p.chords);
    if (!w.own && p.g.grid) delete S.wiz.peds[w.ctx.sec]; // les pédales allaient avec les anciens accords
    // une mélodie écrite à la main (étape Mélodie) suit la copie finale : transposée comme la scène
    const fin = w.made[0] && S.wiz.parts[w.made[0]];
    if (fin && fin.inst && p.to.mode === w.ctx.base.key.mode) {
      const K = SS.keyChange;
      const sh = ((K.tonicPc(p.to.tonic) - K.tonicPc(w.ctx.base.key.tonic) + 18) % 12) - 6;
      Object.values(fin.inst).forEach((o) => o.lead && Array.isArray(o.lead.events) && (o.lead.events = o.lead.events.map((e) => ({ ...e, notes: (e.notes || []).map((n) => n + sh) }))));
    }
    // la copie finale garde de quoi revenir en arrière (raccourci « Dernier refrain » de l'étape Arrangement)
    const prepSec = w.pass && w.ctx.prev && p.g.iv ? w.ctx.prev.sec : null;
    if (w.made.length && S.wiz.secs[w.made[0]]) S.wiz.secs[w.made[0]].kc = { g: p.g.id, pre: w.made[1] || null, prep: prepSec && !w.made.includes(prepSec) ? { sec: prepSec, grid: w.snapGrids[prepSec] ?? null } : null };
    S.wiz.gsel = null;
    if (L.mode) stopListen();
    S.wiz.kc = null;
    S.wiz.hscene = S.wiz.hsec = w.ctx.sec; // on regarde la scène changée (la copie finale), même si l'écoute était ailleurs
    S.wiz.follow = true;
    renderWiz();
  }

  /*
   * Raccourci « Dernier refrain » de l'étape Arrangement : le refrain qui joue plusieurs fois, sa dernière reprise
   * montée d'un demi-ton ou d'un ton préparé (même chemin que la fenêtre « Changement », Seulement la dernière fois).
   */
  function lastChorus(res) {
    const fin = Object.entries(S.wiz.secs).find(([id, o]) => o.kc && o.same && res.scenes.some((x) => x.sec === id));
    if (fin) return { root: fin[1].from, fin: fin[0], g: fin[1].kc.g };
    const isChorus = (sec) => /^chorus/.test(sec) || /^refrain/i.test(secName(sec));
    const lastAt = (x) => res.song.map((b) => b.scene).lastIndexOf(x.id);
    const sc = res.scenes.filter((x) => isChorus(x.sec) && kcPlays(res, x.id) > 1).sort((a, b) => lastAt(b) - lastAt(a))[0];
    return sc ? { root: sc.sec, fin: null, g: null } : null;
  }
  /** Retire une copie finale (et la copie d'avant) : ses reprises redeviennent la scène d'origine, la préparation est enlevée. */
  function undoFinal(fin) {
    const o = S.wiz.secs[fin];
    if (!o) return;
    const ids = [fin, o.kc && o.kc.pre].filter(Boolean);
    S.wiz.form = formOf().map((b) => (ids.includes(b.id) ? { ...b, id: o.from } : b));
    ids.forEach((id) => {
      delete S.wiz.secs[id];
      SEC_STATE.forEach((k) => delete S.wiz[k][id]);
    });
    const pr = o.kc && o.kc.prep;
    if (pr) {
      if (pr.grid) S.wiz.grids[pr.sec] = pr.grid;
      else delete S.wiz.grids[pr.sec];
    }
  }
  /** v : 0 (même tonalité), 'demi' ou 'ton'. */
  function setLastChorus(v) {
    const lc = lastChorus(wizSong().res);
    if (!lc) return;
    if (lc.fin) undoFinal(lc.fin);
    if (!v) return renderWiz();
    const sc = wizSong().res.scenes.find((x) => x.sec === lc.root);
    openKc(sc);
    const w = S.wiz.kc;
    w.where = 'last';
    w.pass = v === 'ton';
    kcBuild(w);
    if (!SS.keyChange.find(w.ctx.from, v)) return closeKc();
    w.g = v;
    w.own = true;
    if (!w.ctx.prev) w.pass = false;
    const step = S.wiz.step;
    applyKc();
    S.wiz.step = step;
  }
  function lastChorusSeg(res) {
    const lc = lastChorus(res);
    if (!lc) return null;
    const cur = lc.fin ? lc.g : 0;
    return h(
      'span',
      { class: 'bwar-lastk' },
      h('span', { class: 'bh-lbl' }, `Dernier ${secName(lc.root).toLowerCase()}`),
      h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Dernier refrain', id: 'bwArrLast' }, ...[[0, 'Même tonalité'], ['demi', '+½ ton'], ['ton', '+1 ton préparé']].map(([v, t]) => h('button', { type: 'button', role: 'radio', 'data-v': String(v), class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), onclick: () => setLastChorus(v) }, t))),
      SS.helpTip(`La dernière reprise de « ${secName(lc.root)} » monte d’un demi-ton, ou d’un ton préparé par la dominante de la nouvelle tonalité : elle devient une scène « ${secName(lc.root)} final », même mélodie, transposée. D’autres changements : étape Accords, bouton ⇅ Changement…`, 'Dernier refrain')
    );
  }

  function renderKc() {
    let box = $('#bwKc');
    const w = S.wiz && S.wiz.step === ST.chords && S.wiz.kc;
    if (!w) {
      if (box) box.remove();
      return;
    }
    if (!box) {
      box = h('div', { class: 'bw-insp bw-kc', id: 'bwKc' });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeKc();
        }
      });
      el.querySelector('.band-shell').append(box);
    }
    const K = SS.keyChange;
    const H = HM();
    const all = K.gestures(w.ctx.from);
    const fams = K.FAMS.filter((f) => all.some((g) => g.fam === f.id));
    const list = all.filter((g) => w.fam === 'all' || g.fam === w.fam);
    const p = kcPatch(w);
    const playing = !!w.preview && !!L.mode && !L.paused;
    const chip = (key, c) => {
      const x = H.gridChord(key, c.degree, c.type, c.acc || 0, c.bass || 0);
      return h('span', { class: `hm-step role-${x.role.id}${x.borrowed ? ' borrowed' : ''}`, title: x.notes.join('–') }, h('b', {}, x.numeral), x.name);
    };
    // accords d'une carte : la grille du geste (4 mesures), sinon ceux de la scène dans la nouvelle tonalité
    const cardChords = (g) => {
      const grid = g.grid ? K.fitGrid(g.grid, g.grid.length, SPB()) : K.adaptGrid(w.ctx.base.grid, w.ctx.base.key, g.to);
      const seen = [];
      grid.forEach((c) => (seen.length < 6 && !(seen.length && JSON.stringify(seen[seen.length - 1]) === JSON.stringify([c.degree, c.type, c.acc || 0, c.bass || 0])) ? seen.push([c.degree, c.type, c.acc || 0, c.bass || 0]) : null));
      return seen.map(([degree, type, acc, bass]) => chip(g.to, { degree, type, acc, bass }));
    };
    const card = (g) =>
      h(
        'div',
        {
          class: 'hm-ex pick bwk-card' + (g.id === w.g ? ' on' : ''), role: 'radio', tabindex: 0, 'aria-checked': String(g.id === w.g), 'data-g': g.id,
          onclick: () => kcPick(g.id),
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), kcPick(g.id)),
        },
        h(
          'div',
          { class: 'hm-ex-top' },
          h('b', { class: 'hm-ref-l' }, g.label),
          SS.helpTip(g.tip, g.label),
          h('span', { class: 'spacer' }),
          h('span', { class: 'bwi-state' }, g.id === w.g ? (playing ? '♪ en écoute' : 'choisi') : '▶ écouter')
        ),
        h('div', { class: 'bwk-to' }, 'vers ', h('b', {}, H.label(g.to))),
        h('div', { class: 'hm-progchords' }, ...cardChords(g)),
        h('div', { class: 'bwk-tags' }, ...g.tags.map((t) => h('span', { class: 'bwk-tag', style: `--tc:var(--c-${K.TAGS[t].color})` }, K.TAGS[t].label)))
      );
    const seg = (id, label, cur, opts, tip) =>
      h(
        'div',
        { class: 'bwi-row' },
        h('span', { class: 'bh-lbl' }, label),
        h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': label, id }, ...opts.map(([v, t, dis]) => h('button', { type: 'button', role: 'radio', 'data-v': String(v), class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), disabled: dis ? true : null, onclick: () => kcSet(id.slice(3).toLowerCase(), v) }, t))),
        tip ? SS.helpTip(tip, label) : null
      );
    const g = p && p.g;
    const card0 = h(
      'div',
      { class: 'bwi-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bwkTitle' },
      h(
        'header',
        { class: 'bwi-head' },
        h('h3', { id: 'bwkTitle' }, '⇅ Changement de tonalité'),
        SS.helpTip('Une modulation change le point de repos de la musique ; un changement de mode garde la même tonique et change la couleur. Choisis un geste : la chanson s’écoute à partir de la scène d’avant, avec le changement. Rien ne change tant que tu n’appliques pas.', 'Changement de tonalité'),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-icon', id: 'bwkClose', 'aria-label': 'Fermer sans rien changer', title: 'Fermer sans rien changer', onclick: closeKc, html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' })
      ),
      h(
        'div',
        { class: 'bwi-bar bwk-fromto' },
        h('button', { type: 'button', class: 'btn bt-btn bt-play' + (playing ? ' on' : ''), id: 'bwkPlay', disabled: !p, title: playing ? 'Pause' : 'Écouter à partir de la scène d’avant', 'aria-label': playing ? 'Pause' : 'Écouter', html: playing ? PAUSE : PLAY, onclick: () => {
            if (playing) {
              SS.audio.pause();
              L.paused = true;
            } else if (L.mode && L.paused) {
              L.paused = false;
              SS.audio.resume();
            } else kcHear(true);
            renderWiz();
          } }),
        h('button', { type: 'button', class: 'btn bt-btn bt-stop', id: 'bwkStop', title: 'Stop', 'aria-label': 'Stop', html: STOP, disabled: !L.mode, onclick: () => (stopListen(), renderWiz()) }),
        h('span', { class: 'bh-info' }, w.ctx.prev ? w.ctx.prev.name : 'Tonalité de la chanson'),
        h('span', { class: 'bwk-key' }, H.label(w.ctx.from)),
        h('span', { 'aria-hidden': 'true' }, '→'),
        h('span', { class: 'bh-info' }, w.ctx.name),
        h('span', { class: 'bwk-key to', id: 'bwkTo' }, g ? H.label(g.to) : '?')
      ),
      h(
        'div',
        { class: 'bwi-body' },
        h(
          'div',
          { class: 'bwi-row' },
          ...[{ id: 'all', label: 'Tous' }, ...fams].map((f) => h('button', { type: 'button', class: 'chip' + (f.id === w.fam ? ' active' : ''), 'data-fam': f.id, 'aria-pressed': String(f.id === w.fam), onclick: () => ((w.fam = f.id), renderWiz()) }, f.label))
        ),
        h('div', { class: 'bwi-props bwk-cards', role: 'radiogroup', 'aria-label': 'Gestes' }, ...list.map(card)),
        seg('bwkPass', 'Passage', w.pass, [[false, 'Direct'], [true, 'Préparé', !w.ctx.prev || !g || !g.iv]], 'Direct : la nouvelle tonalité arrive au premier temps, plus surprenant. Préparé : le dernier temps de la scène d’avant devient l’accord de dominante de la nouvelle tonalité (La7 avant Ré) ; plus d’attraction, puis un soulagement à l’arrivée.'),
        seg('bwkOwn', 'Accords', w.own, [[true, 'Les miens'], [false, 'Ceux du geste', !g || !g.grid]], 'Les miens : la scène garde ses accords, sur les mêmes degrés de la nouvelle tonalité (dans un autre mode, ils en prennent la couleur). Ceux du geste : la grille de la carte, répétée sur toute la scène.'),
        w.multi ? seg('bwkWhere', 'Où', w.where, [['all', `Chaque fois que ${secName(w.sec)} joue`], ['last', `Seulement la dernière fois`]], `Seulement la dernière fois : la dernière reprise de « ${secName(w.sec)} » devient une scène « ${secName(w.sec)} final », avec les mêmes réglages et la même mélodie, transposée. Avec un passage préparé, la reprise d’avant devient aussi une copie, qui porte l’accord de préparation sans toucher aux autres.`) : null,
        w.ctx.after.length ? seg('bwkFollow', 'Scènes d’après', w.follow, [[false, 'Gardent leur tonalité'], [true, 'Suivent']], `Scènes qui ne jouent qu’après « ${w.ctx.name} » : ${w.ctx.after.map((x) => x.name).join(', ')}. Suivent : elles passent dans la nouvelle tonalité elles aussi.`) : null
      ),
      h(
        'footer',
        { class: 'bwi-foot' },
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn', id: 'bwkCancel', onclick: closeKc }, 'Annuler'),
        h('button', { type: 'button', class: 'btn btn-accent', id: 'bwkApply', disabled: !p, onclick: applyKc }, g ? `Appliquer : ${g.label}` : 'Appliquer')
      )
    );
    const scroll = $('.bwi-body', box);
    const top = scroll ? scroll.scrollTop : 0;
    const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id || document.activeElement.dataset.g : null;
    box.replaceChildren(card0);
    $('.bwi-body', box).scrollTop = top;
    const f = focus && ($('#' + CSS.escape(focus), box) || $(`[data-g="${focus}"]`, box));
    (f || $('#bwkClose', box)).focus();
  }

  /** Menu « Pistes » : une case par piste (la batterie en une seule) ; la mélodie reste affichée. */
  function tracksMenu(cols, melIds) {
    const entries = [];
    const drums = cols.filter((c) => c.o.type === 'drum');
    cols.forEach((c) => {
      if (c.o.type === 'drum') {
        if (c === drums[0]) entries.push({ ids: drums.map((d) => d.id), name: 'Batterie', color: c.o.color });
      } else entries.push({ ids: [c.id], name: c.o.name, color: c.o.color, mel: melIds.has(c.id) });
    });
    const shownN = entries.filter((e) => e.mel || !e.ids.every((id) => S.hide.has(id))).length;
    const redraw = () => {
      S.tracksOpen = true;
      refreshMelFrame();
    };
    const box = h(
      'details',
      { class: 'bh-tracks', id: 'bwTracks' },
      h('summary', { class: 'btn btn-small', title: 'Choisir les pistes d’accompagnement affichées (la mélodie reste affichée)' }, `Pistes · ${shownN} / ${entries.length}`),
      h(
        'div',
        { class: 'bh-tpop', id: 'bwTracksPop' },
        ...entries.map((e) => {
          const cb = h('input', { type: 'checkbox', 'data-ids': e.ids.join(' '), disabled: !!e.mel });
          cb.checked = e.mel || !e.ids.every((id) => S.hide.has(id));
          cb.addEventListener('change', () => {
            e.ids.forEach((id) => (cb.checked ? S.hide.delete(id) : S.hide.add(id)));
            redraw();
          });
          return h('label', { class: e.mel ? 'mel' : '' }, cb, h('i', { style: `--c:${e.color}` }), h('span', {}, e.name), e.mel ? h('small', {}, 'mélodie') : null);
        }),
        h(
          'div',
          { class: 'bh-tbtns' },
          h('button', { type: 'button', class: 'btn btn-small', id: 'bwTracksAll', onclick: () => (S.hide.clear(), redraw()) }, 'Tout'),
          h('button', { type: 'button', class: 'btn btn-small', id: 'bwTracksMel', onclick: () => (cols.forEach((c) => !melIds.has(c.id) && S.hide.add(c.id)), redraw()) }, 'Aucune')
        )
      )
    );
    box.open = !!S.tracksOpen;
    box.addEventListener('toggle', () => (S.tracksOpen = box.open));
    return box;
  }
  return { kcPrev, kcBadge, kcPlays, openKc, kcBuild, closeKc, applyKc, lastChorusSeg, renderKc, tracksMenu };
};
