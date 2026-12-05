/*
 * Assistant « Nouvelle chanson », étape Mix : l'écran de la console (portée chanson ou scène, une tranche par instrument,
 * le Master, les vumètres et le tiroir des effets). Le modèle du mix est dans js/wizmix.js.
 * Sorti de js/band.js sans changement de comportement : SS.bandMixStep(ctx) reçoit au premier usage les outils et l'état
 * de l'assistant et rend les fonctions que band.js appelle.
 */
window.SS = window.SS || {};
SS.bandMixStep = (ctx) => {
  const { S, ST, wizCols, L, playScene, listenSong, liveMix, h, wizSong, $, B, kitOf, musState, secColor, kindOf, splitView, renderWizSteps, updateTransport } = ctx;

  /* ---------- Étape Mix : la console de la chanson, pour toute la chanson ou une scène ----------
   * Le modèle et son application à la création sont dans js/wizmix.js (SS.wizMix, S.wiz.mix) ; ici, l'écran :
   *  - à gauche, la portée : « Toute la chanson » (réglage de base) puis une scène (réglages propres, clés = section) ;
   *  - une tranche par instrument (la batterie : une par élément, sous un cadre), puis le Master ;
   *  - le bouton FX ouvre le tiroir des effets de la tranche, qui écrit dans la portée choisie.
   * Dans une scène, seuls le volume, Muet, le filtre et les envois hall / écho / Cosmos s'automatisent (voir wizmix.js) : les autres
   * réglages sont grisés (« chanson seulement »). L'écoute joue la scène choisie en boucle (ou toute la chanson) avec le mix appliqué.
   */
  const mixStep = () => !!S.wiz && S.wiz.step === ST.mix;
  const mixScope = () => S.wiz.mixScope || 'song';
  const MIX_FX = [
    ['eq', 'EQ', 'Graves, médiums, aigus'], ['comp', 'Compresseur', 'Tient le niveau'], ['filter', 'Filtre', 'Passe-bas qui s’ouvre'],
    ['chorus', 'Chorus', 'Élargit, fait onduler'], ['delay', 'Delay', 'Écho calé sur le tempo'], ['reverb', 'Reverb', 'Espace propre à la piste'],
    ['sends', 'Envois', 'Bus du morceau : plate, hall, écho, Cosmos'], ['sidechain', 'Sidechain', 'Pompe sur le kick'],
  ];
  /** Réglages qu'une scène peut avoir en propre (le reste vaut pour toute la chanson). */
  const mixSceneOk = (path) => path === 'vol' || path === 'mute' || /^fx\.filter\./.test(path) || /^fx\.sends\.(hall|echo|cosmos)$/.test(path);
  const mixDb = (v) => `${v > 0 ? '+' : ''}${(+v).toFixed(1)} dB`;
  const mixPan = (p) => (Math.abs(p) < 0.03 ? 'C' : `${p < 0 ? 'G' : 'D'} ${Math.round(Math.abs(p) * 100)}`);

  /** Met le mix en phase avec les pistes de l'assistant (première visite : le réglage automatique du style). */
  function mixSync() {
    const tr = wizCols().map((c) => ({ type: c.o.type, sound: c.o.sound, band: c.o.band, levelKey: c.o.levelKey, instrument: c.o.instrument }));
    const style = (tr.find((t) => t.band) || { band: {} }).band.style || 'synthwave';
    S.wiz.mix = SS.wizMix.sync(S.wiz.mix, style, tr);
    return S.wiz.mix;
  }
  const mixSig = () => JSON.stringify(S.wiz.mix);
  /** Un réglage a changé : l'écoute en cours le prend sans tout reconstruire. */
  let mixTimer = 0;
  function mixTouched() {
    if (!L.proj || !L.mode) return;
    // écoute pré-calculée (ou en calcul) : elle ne peut pas suivre un réglage ; on la reprend en direct, au même endroit
    if ((L.pre || L.calc != null) && !L.paused && !L.junc) {
      clearTimeout(mixTimer);
      if (L.mode === 'scene' && L.scene) playScene(L.scene);
      else if (L.mode === 'song') listenSong(Math.max(0, L.block));
      return;
    }
    clearTimeout(mixTimer);
    mixTimer = setTimeout(() => S.wiz && L.proj && liveMix(), 40);
  }
  function mixSet(id, path, value) {
    SS.wizMix.set(S.wiz.mix, mixScope(), id, path, value);
    mixTouched();
  }
  const mixEqSvg = (f) => {
    const W = 400, H = 90, y = (db) => H / 2 - db * 3.5;
    const pts = [];
    for (let x = 0; x <= W; x += 8) {
      const t = x / W;
      const db = f.on ? f.low * Math.exp(-((t - 0.1) ** 2) / 0.02) + f.mid * Math.exp(-((t - 0.5) ** 2) / 0.03) + f.high * Math.exp(-((t - 0.9) ** 2) / 0.02) : 0;
      pts.push(`${x},${y(db).toFixed(1)}`);
    }
    return h('div', { class: 'mx-eq', html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="currentColor" opacity=".25"/><polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>` });
  };

  /** Le bouton FX montre combien d'effets sont actifs ; la liste, lesquels. */
  function mixFxOn(f, master) {
    const out = [];
    MIX_FX.forEach(([k, name]) => {
      if (master && k !== 'eq' && k !== 'comp') return;
      const on = k === 'sends' ? ['plate', 'hall', 'echo', 'cosmos'].some((s) => f.sends[s] > 0) : f[k].on;
      if (on) out.push([k, name]);
    });
    return out;
  }

  function renderMix() {
    const { cols, res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const M = SS.wizMix;
    const mix = mixSync();
    if (mixScope() !== 'song' && !res.scenes.some((x) => x.sec === mixScope())) S.wiz.mixScope = 'song';
    const scope = mixScope();
    const scene = res.scenes.find((x) => x.sec === scope) || null;
    const keep = $('#bwMix');
    const scrollTop = keep ? keep.scrollTop : 0;
    const keepCons = keep && $('.mx-console', keep);
    const scrollLeft = keepCons ? keepCons.scrollLeft : 0;
    const focus = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.mx ? [document.activeElement.dataset.mx, document.activeElement.dataset.id] : null;
    const fxTab = document.activeElement && document.activeElement.closest && document.activeElement.closest('#mxFx') && document.activeElement.dataset.tab ? document.activeElement.dataset.tab : null;
    const fxPaneTop = $('#mxFx .mx-fxin') ? $('#mxFx .mx-fxin').scrollTop : 0;

    // couleur et instrument de chaque tranche : ceux de la première piste de l'assistant qui la porte
    const colOf = new Map();
    cols.forEach((c) => !colOf.has(M.idOf(c.o)) && colOf.set(M.idOf(c.o), c));
    const strips = M.strips(cols.map((c) => ({ band: c.o.band })));
    const drumCol = cols.find((c) => c.role === 'drums');
    const kit = drumCol ? (B().KITS[kitOf(musState()[drumCol.musician])] || {}).label || '' : '';
    const ownOf = (id) => (scene && mix.own[scope] && mix.own[scope][id]) || null;

    // ---- portée : toute la chanson, puis une scène (colonne de gauche)
    const nav = h(
      'nav',
      { class: 'bh-scenes mx-scenes', 'aria-label': 'Portée du mixage' },
      h('div', { class: 'bh-label' }, 'Mixer pour'),
      h(
        'button',
        { type: 'button', class: 'bh-scene mx-song' + (scope === 'song' ? ' on' : ''), id: 'mxSong', 'aria-pressed': String(scope === 'song'), onclick: () => mixPickScope('song') },
        h('span', { class: 'bh-sname' }, h('b', {}, 'Toute la chanson')),
        h('small', { class: 'bh-ssub' }, 'Réglage de base de chaque piste')
      ),
      h('div', { class: 'bh-label' }, 'ou une scène'),
      ...res.scenes.map((x) => {
        const n = M.ownCount(mix, x.sec);
        return h(
          'button',
          { type: 'button', class: 'bh-scene' + (x.sec === scope ? ' on' : ''), style: `--c:${secColor(x.sec)}`, 'data-scene': x.id, 'data-sec': x.sec, 'aria-pressed': String(x.sec === scope), onclick: () => mixPickScope(x.sec) },
          h('span', { class: 'bh-sname' }, h('b', {}, x.name), h('small', {}, `${x.bars} mes.`)),
          h('small', { class: 'bh-ssub mx-ownct' + (n ? ' own' : ''), 'data-n': n }, n ? `${n} réglage${n > 1 ? 's' : ''} propre${n > 1 ? 's' : ''}` : 'comme la chanson')
        );
      })
    );

    // ---- bandeau de portée
    const same = scene ? res.scenes.filter((x) => x.id !== scene.id && kindOf(x.sec) === kindOf(scene.sec)) : [];
    const nOwn = scene ? M.ownCount(mix, scope) : 0;
    const bar = h(
      'div',
      { class: 'mx-scope', style: `--c:${scene ? secColor(scene.sec) : 'var(--bw-text)'}` },
      h('div', { class: 'mx-who' }, h('i', {}), scene ? `${scene.name} seulement` : 'Toute la chanson'),
      h('p', { 'data-helpify': true }, scene
        ? `Ce que tu touches ici ne vaut que pour « ${scene.name} » ; le trait gris sur le fader montre le réglage de la chanson.`
        : 'Chaque réglage vaut pour toutes les scènes, sauf celles qui ont leur propre réglage (point doré).'),
      scene ? h('button', { type: 'button', class: 'btn', id: 'mxCopy', disabled: !nOwn || !same.length, title: same.length ? `Copie ces réglages vers : ${same.map((x) => x.name).join(', ')}` : 'Aucune autre scène du même type', onclick: () => { M.copyToSameType(mix, scope, same.map((x) => x.sec)); mixAfter(); } }, 'Copier vers les scènes du même type') : null,
      scene ? h('button', { type: 'button', class: 'btn', id: 'mxResetScene', disabled: !nOwn, onclick: () => { M.reset(mix, scope); mixAfter(); } }, `↺ Comme la chanson (${nOwn})`) : null
    );

    // ---- console
    const stripEl = (s) => {
      const id = s.id;
      const master = id === 'master';
      const e = M.eff(mix, scope, id);
      const o = ownOf(id);
      const isOwn = !!o && Object.keys(o).length > 0;
      const song = master ? mix.master : mix.tracks[id];
      const sec = !!s.section; // tranche Section des cuivres : volume, Muet et Solo de toute la section
      const c = colOf.get(sec ? strips.find((x) => x.group === s.group && !x.section)?.id : id);
      const color = master ? '#d0d0da' : c ? c.o.color : '#9c9ca8';
      const inst = master ? 'Mastering' : sec ? `${s.form || 'Cuivres'} · ${s.size} musicien${s.size > 1 ? 's' : ''}` : c ? B().describe(c.o).name : '';
      const lockedAll = !!scene && master; // le Master ne s'automatise pas
      const on = mixFxOn(e.fx, master);
      const ownFx = o && o.fx ? Object.keys(o.fx) : [];
      const pct = (v) => (Math.max(-40, Math.min(6, v)) + 40) / 46;
      const ctl = (path, attrs) => ({ 'data-mx': path, 'data-id': id, ...attrs });
      const only = (path) => !!scene && !mixSceneOk(path);
      const open = S.wiz.mixOpen === id;
      return h(
        'div',
        { class: 'mx-strip' + (s.group ? ' drum' : '') + (sec ? ' section' : '') + (master ? ' master' : '') + (open ? ' sel' : '') + (isOwn ? ' own' : ''), style: `--c:${color}`, 'data-id': id },
        h('div', { class: 'mx-name' }, s.name, h('small', {}, inst)),
        sec ? h('div', { class: 'mx-secnote' }, SS.helpTip('Monte ou baisse toute la section d’un coup : le volume de chaque musicien bouge d’autant, leur équilibre reste le même. M et S coupent ou isolent toute la section.', 'Tranche Section')) : null,
        sec ? null : h('button', { type: 'button', class: 'mx-fxb' + (open ? ' open' : ''), 'data-fx': id, 'aria-expanded': String(open), title: lockedAll ? 'Le Master se règle pour toute la chanson' : `Effets de ${s.name}`, disabled: lockedAll, onclick: () => mixFxToggle(id) }, 'FX ', h('span', { class: 'n' }, String(on.length))),
        sec ? null : h('div', { class: 'mx-fxlist' }, ...(on.length ? on.slice(0, 4).map(([k, name]) => h('span', { class: ownFx.includes(k) ? 'own' : '', 'data-k': k }, name)) : [h('span', {}, 'aucun effet')])),
        sec
          ? h('div', { class: 'mx-pan mx-nopan' })
          : master
          ? h('div', { class: 'mx-pan' }, h('div', {}, h('span', {}, 'Stéréo'), h('b', {}, '—')), h('input', { type: 'range', disabled: true, value: 60, 'aria-label': 'Largeur du Master' }), scene ? h('small', { class: 'mx-only' }, 'chanson seulement') : null)
          : h('div', { class: 'mx-pan' }, h('div', {}, h('span', {}, 'Pan'), h('b', {}, mixPan(e.pan))), h('input', { type: 'range', min: -1, max: 1, step: 0.05, value: e.pan, ...ctl('pan', { 'aria-label': `Panoramique ${s.name}`, disabled: only('pan'), title: only('pan') ? 'chanson seulement' : null }) }), only('pan') ? h('small', { class: 'mx-only' }, 'chanson seulement') : null),
        h('div', { class: 'mx-gr', title: 'Réduction de gain : compresseur (C) et limiteur (L)' }, h('span', {}, 'C', h('b', {}, h('i', { 'data-grc': id }))), h('span', {}, 'L', h('b', {}, h('i', { 'data-grl': id })))),
        h(
          'div',
          { class: 'mx-fader' },
          h('div', { class: 'mx-scale', 'aria-hidden': 'true' }, ...MX_SCALE.map((d) => h('span', { style: `bottom:${(mxPos(d) * 100).toFixed(1)}%` }, d > 0 ? '+' + d : String(d)))),
          h(
            'div',
            { class: 'mx-fwrap' },
            h('input', { type: 'range', min: -40, max: 6, step: 0.1, value: e.vol, ...ctl('vol', { 'aria-label': `Volume ${s.name}`, disabled: lockedAll, orient: 'vertical' }) }),
            scene && o && o.vol != null ? h('span', { class: 'mx-ghost', title: `Chanson : ${mixDb(song.vol)}`, style: `top:${((1 - pct(song.vol)) * 100).toFixed(1)}%` }) : null
          ),
          h('div', { class: 'mx-meter', 'data-meter': id, 'aria-hidden': 'true' }, h('i', { class: 'pk' }), h('i', { class: 'rms' }), h('b', { class: 'hold' }))
        ),
        h(
          'div',
          { class: 'mx-vals' },
          h('div', { class: 'mx-db' + (o && o.vol != null ? ' own' : '') }, mixDb(e.vol)),
          h('div', { class: 'mx-peak', 'data-peak': id, title: 'Crête (cliquer pour remettre à zéro)', onclick: () => mixMeterReset(id) }, mixPeakText(id))
        ),
        master
          ? h('div', { class: 'mx-ms' }, h('button', { type: 'button', disabled: true }, '—'), h('button', { type: 'button', disabled: true }, '—'))
          : h(
              'div',
              { class: 'mx-ms' },
              h('button', { type: 'button', class: 'm' + (e.mute ? ' on' : ''), 'data-mute': id, 'aria-pressed': String(!!e.mute), title: 'Muet', onclick: () => { mixSet(id, 'mute', !e.mute); mixAfter(); } }, 'M'),
              h('button', { type: 'button', class: 's' + (song.solo ? ' on' : ''), 'data-solo': id, 'aria-pressed': String(!!song.solo), disabled: !!scene, title: scene ? 'chanson seulement' : 'Solo', onclick: () => { mixSet(id, 'solo', !song.solo); mixAfter(); } }, 'S')
            ),
        isOwn ? h('button', { type: 'button', class: 'mx-back', 'data-back': id, title: 'Revient au réglage de la chanson pour cette tranche', onclick: () => { M.reset(mix, scope, id); mixAfter(); } }, '↺ chanson') : null
      );
    };
    const isHorn = (s) => /^horns/.test(s.group || '');
    const drums = strips.filter((s) => s.group && !isHorn(s));
    const rest = strips.filter((s) => !s.group);
    const dCol = '#e3179c';
    // section de cuivres : un groupe par musicien Cuivres, la tranche Section en tête
    const hornGroups = [...new Set(strips.filter(isHorn).map((s) => s.group))].map((g) => {
      const list = strips.filter((s) => s.group === g);
      const head = list.find((s) => s.section) || {};
      const first = colOf.get((list.find((s) => !s.section) || {}).id);
      const n = list.filter((s) => !s.section).length;
      return h('div', { class: 'mx-group mx-horns', style: `--c:${first ? first.o.color : 'var(--c-orange)'}`, 'data-group': g }, h('div', { class: 'mx-ghead' }, `${head.label || 'Cuivres'}${head.form ? ' · ' + head.form : ''}`, h('small', {}, `${n} musicien${n > 1 ? 's' : ''}`)), h('div', { class: 'mx-gstrips' }, ...list.map(stripEl)));
    });
    const consoleEl = h(
      'div',
      { class: 'mx-console' },
      drums.length ? h('div', { class: 'mx-group', style: `--c:${dCol}` }, h('div', { class: 'mx-ghead' }, `Batterie${kit ? ' · ' + kit : ''}`, h('small', {}, `${drums.length} élément${drums.length > 1 ? 's' : ''}`)), h('div', { class: 'mx-gstrips' }, ...drums.map(stripEl))) : null,
      ...hornGroups,
      ...rest.map(stripEl),
      stripEl({ id: 'master', name: 'Master', group: null })
    );

    const root = h('div', { class: 'bwc mx', id: 'bwMix' }, bar, consoleEl, mixDrawer(res, scene, strips, colOf));
    const onInput = (ev) => {
      const el = ev.target;
      const path = el.dataset && el.dataset.mx;
      if (!path || el.type === 'checkbox') return;
      const id = el.dataset.id;
      const v = +el.value;
      mixSet(id, path, v);
      const lab = el.previousElementSibling && el.previousElementSibling.querySelector && el.previousElementSibling.querySelector('b');
      if (lab) lab.textContent = /eq\.(low|mid|high)$/.test(path) ? mixDb(v) : path === 'pan' ? mixPan(v) : `${Math.round(v)} %`;
      if (path === 'vol') {
        const st = el.closest('.mx-strip');
        const db = $('.mx-db', st);
        db.textContent = mixDb(v);
        db.classList.toggle('own', !!scene);
      }
    };
    root.addEventListener('input', onInput);
    root.addEventListener('change', (ev) => {
      const el = ev.target;
      if (!el.dataset || !el.dataset.mx) return;
      if (el.type === 'checkbox') mixSet(el.dataset.id, el.dataset.mx, el.checked);
      mixAfter();
    });
    splitView(nav, root);
    root.scrollTop = scrollTop;
    const cons = $('.mx-console', root);
    if (cons) cons.scrollLeft = scrollLeft;
    if (focus) {
      const again = root.querySelector(`[data-mx="${focus[0]}"][data-id="${focus[1]}"]`);
      if (again && !again.disabled) again.focus({ preventScroll: true });
    }
    if (fxTab) $(`#mxFx [data-tab="${fxTab}"]`)?.focus({ preventScroll: true });
    mixFxPlace(false);
    const fxIn = $('#mxFx .mx-fxin');
    if (fxIn) fxIn.scrollTop = fxPaneTop;
    mixFxListen();
    mixMeterStart();
    renderWizSteps();
  }

  /* ---------- Vumètres de la console ----------
   * Chaque tranche lit la sortie de ses pistes d'écoute (après fader et sidechain, SS.audio.levels) : la plus forte si plusieurs
   * pistes portent la même tranche. Le Master lit la sortie finale. Barre claire = crête, barre pleine = RMS, trait = maintien
   * de crête (redescend après 0,8 s) ; sous le volume, la crête max depuis le début de l'écoute (rouge au-delà de 0 dB).
   * La boucle s'arrête d'elle-même quand la console n'est plus affichée.
   */
  const MX_LO = -40, MX_HI = 6; // même échelle que le fader : la graduation sert aux deux
  const MX_SCALE = [6, 0, -6, -12, -20, -30, -40];
  const mxPos = (db) => (db <= MX_LO ? 0 : Math.min(1, (db - MX_LO) / (MX_HI - MX_LO)));
  const mxMeters = new Map(); // id -> { hold, holdT, max }
  let mxRaf = 0;
  let mxLast = 0;
  const mixPeakText = (id) => {
    const m = mxMeters.get(id);
    return m && m.max > -100 ? `${m.max > 0 ? '+' : ''}${m.max.toFixed(1)}` : '−∞';
  };
  function mixMeterReset(id) {
    if (id) mxMeters.delete(id);
    else mxMeters.clear();
    const el = id ? $(`#bwMix [data-peak="${id}"]`) : null;
    if (el) {
      el.textContent = '−∞';
      el.classList.remove('clip');
    }
  }
  /** Niveau d'une tranche : { peak, rms } en linéaire (0 sans écoute). */
  function mixLevel(id) {
    const none = { peak: 0, rms: 0, comp: 0, lim: 0 };
    if (!L.proj || !SS.audio.levels) return none;
    const one = (l) => (l ? { peak: l.peak, rms: l.rms, comp: (l.gr && l.gr.comp) || 0, lim: (l.gr && l.gr.lim) || 0 } : none);
    if (id === 'master') return one(SS.audio.levels('__master'));
    const out = { ...none };
    L.proj.tracks.forEach((t) => {
      const tid = SS.wizMix.idOf(t);
      if (tid !== id && SS.wizMix.sectionOf(tid) !== id) return; // tranche Section des cuivres : tous ses musiciens
      const l = one(SS.audio.levels(t.id));
      out.peak = Math.max(out.peak, l.peak);
      out.rms = Math.max(out.rms, l.rms);
      out.comp = Math.min(out.comp, l.comp); // réductions en dB négatifs : la plus forte
      out.lim = Math.min(out.lim, l.lim);
    });
    return out;
  }
  function mixMeterStart() {
    if (mxRaf) return;
    mxLast = performance.now();
    const db = (g) => (g > 1e-5 ? 20 * Math.log10(g) : -Infinity);
    const tick = (now) => {
      const box = $('#bwMix');
      if (!box || !mixStep()) {
        mxRaf = 0;
        return;
      }
      const dt = Math.min(0.1, (now - mxLast) / 1000);
      mxLast = now;
      const live = !!L.proj && !!L.mode && !L.paused;
      box.querySelectorAll('.mx-meter').forEach((el) => {
        const id = el.dataset.meter;
        const lv = live ? mixLevel(id) : { peak: 0, rms: 0, comp: 0, lim: 0 };
        const gr = (sel, v) => {
          const g = box.querySelector(`[${sel}="${id}"]`);
          if (g) g.style.width = Math.max(0, Math.min(100, (-v / 20) * 100)).toFixed(1) + '%';
        };
        gr('data-grc', lv.comp);
        gr('data-grl', lv.lim);
        const pk = db(lv.peak);
        const m = mxMeters.get(id) || { hold: -Infinity, holdT: 0, max: -Infinity };
        if (pk >= m.hold) {
          m.hold = pk;
          m.holdT = 0.8;
        } else if ((m.holdT -= dt) <= 0) m.hold -= 20 * dt;
        if (pk > m.max) m.max = pk;
        mxMeters.set(id, m);
        el.style.setProperty('--pk', mxPos(pk).toFixed(3));
        el.style.setProperty('--rms', mxPos(db(lv.rms)).toFixed(3));
        el.style.setProperty('--hold', mxPos(m.hold).toFixed(3));
        el.classList.toggle('clip', m.hold >= 0);
        const pe = box.querySelector(`[data-peak="${id}"]`);
        if (pe) {
          pe.textContent = mixPeakText(id);
          pe.classList.toggle('clip', m.max >= 0);
        }
      });
      mxRaf = requestAnimationFrame(tick);
    };
    mxRaf = requestAnimationFrame(tick);
  }

  /* ---------- Popover des effets (#mxFx) ----------
   * Panneau flottant (position: fixed) ancré à la tranche ouverte : à droite s'il y a la place dans la zone visible de la
   * console, sinon à gauche ; haut aligné sur celui de la tranche, borné à la fenêtre (le contenu défile dedans). Il suit la
   * tranche quand la console ou la page défile ; si la tranche sort de la vue, il se ferme (un panneau resté en l'air, détaché
   * de sa tranche, serait trompeur). Sous 760 px : feuille du bas (CSS), aucune position calculée.
   */
  const phoneMq = window.matchMedia('(max-width: 760px)');
  function mixFxPlace(closeIfGone) {
    const pop = $('#mxFx');
    if (!pop || pop.hidden || !S.wiz || !S.wiz.mixOpen) return;
    const id = S.wiz.mixOpen;
    const strip = $(`#bwMix .mx-strip[data-id="${id}"]`);
    if (!strip) return;
    const set = (o) => ['left', 'top', 'maxHeight', 'width'].forEach((k) => (pop.style[k] = o ? o[k] : ''));
    if (phoneMq.matches) return set(null);
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const sr = strip.getBoundingClientRect();
    const cons = strip.closest('.mx-console');
    const cr = cons ? cons.getBoundingClientRect() : sr;
    const gone = sr.right < cr.left + 24 || sr.left > cr.right - 24 || sr.bottom < 24 || sr.top > vh - 24 || sr.right < 24 || sr.left > vw - 24;
    if (gone && closeIfGone) return mixFxClose(false);
    const gap = 12;
    const lo = Math.max(8, cr.left);
    const hi = Math.min(vw - 8, cr.right);
    const W = 560;
    const roomR = hi - sr.right - gap;
    const roomL = sr.left - gap - lo;
    const right = roomR >= W || roomR >= roomL;
    const w = Math.max(280, Math.min(W, right ? roomR : roomL, vw - 16));
    const left = right ? sr.right + gap : sr.left - gap - w;
    pop.style.width = w + 'px';
    pop.style.left = Math.max(8, Math.min(left, vw - 8 - w)) + 'px';
    pop.style.maxHeight = vh - 16 + 'px';
    const h = pop.offsetHeight;
    const top = Math.max(8, Math.min(sr.top, vh - 8 - h));
    pop.style.top = top + 'px';
    pop.classList.toggle('left', !right);
    const btn = $('.mx-fxb', strip);
    const br = (btn || strip).getBoundingClientRect();
    pop.style.setProperty('--arr', Math.max(14, Math.min(br.top + br.height / 2 - top, h - 14)) + 'px');
  }
  let fxRaf = 0;
  function mixFxListen() {
    if (mixFxListen.on) return;
    mixFxListen.on = true;
    const again = (ev) => {
      if (!$('#mxFx') || $('#mxFx').hidden || (ev && ev.target && ev.target.nodeType === 1 && ev.target.closest && ev.target.closest('#mxFx'))) return;
      cancelAnimationFrame(fxRaf);
      fxRaf = requestAnimationFrame(() => mixFxPlace(true));
    };
    window.addEventListener('scroll', again, true);
    window.addEventListener('resize', again);
    // clic en dehors (ni console ni popover) : ferme ; une cible déjà retirée du DOM (réaffichage) ne compte pas
    document.addEventListener('click', (ev) => {
      const pop = $('#mxFx');
      if (!pop || pop.hidden || !S.wiz || !ev.target.isConnected) return;
      if (ev.target.closest('#mxFx, .mx-console')) return;
      mixFxClose(false);
    });
  }
  function mixFxToggle(id) {
    if (S.wiz.mixOpen === id) return mixFxClose(true);
    S.wiz.mixOpen = id;
    renderMix();
    const t = $('#mxFx .mx-tabs [aria-selected="true"]') || $('#mxFx button');
    if (t) t.focus({ preventScroll: true });
  }
  /** Ferme le popover ; vrai s'il était ouvert. `focus` : le focus revient au bouton FX de la tranche. */
  function mixFxClose(focus) {
    const id = S.wiz && S.wiz.mixOpen;
    if (!id) return false;
    S.wiz.mixOpen = null;
    renderMix();
    if (focus) $(`#bwMix .mx-fxb[data-fx="${id}"]`)?.focus({ preventScroll: true });
    return true;
  }
  /** Un réglage vient d'être posé (relâché, case, bouton) : l'écran est redessiné, l'écoute suit. */
  function mixAfter() {
    mixTouched();
    renderMix();
  }
  /** Choix de la portée : la lecture en cours suit (la scène en boucle, ou toute la chanson). */
  function mixPickScope(scope) {
    if (scope === mixScope()) return;
    S.wiz.mixScope = scope;
    renderMix();
    updateTransport();
    if (!L.mode || L.paused) return;
    const sc = scope === 'song' ? null : S.wiz.res.scenes.find((x) => x.sec === scope);
    if (sc) playScene(sc.id);
    else if (L.mode === 'scene') listenSong(0);
  }
  /** Lecture dans l'étape Mix : la scène choisie en boucle, ou toute la chanson. */
  function mixPlay() {
    mixMeterReset();
    const { res } = wizSong();
    const sc = mixScope() === 'song' || !res ? null : res.scenes.find((x) => x.sec === mixScope());
    if (sc) playScene(sc.id);
    else listenSong(0);
  }

  /** Tiroir des effets de la tranche ouverte : onglets à gauche, réglages à droite ; écrit dans la portée choisie. */
  function mixDrawer(res, scene, strips, colOf) {
    const id = S.wiz.mixOpen;
    const M = SS.wizMix;
    const mix = S.wiz.mix;
    const st = id && (id === 'master' ? { id, name: 'Master' } : strips.find((s) => s.id === id));
    if (!st || (scene && id === 'master')) {
      if (st) S.wiz.mixOpen = null;
      return h('section', { class: 'mx-fx', hidden: true, id: 'mxFx' });
    }
    const master = id === 'master';
    const scope = mixScope();
    const e = M.eff(mix, scope, id);
    const f = e.fx;
    const o = (scene && mix.own[scope] && mix.own[scope][id]) || null;
    const ownFx = (o && o.fx) || {};
    const c = colOf.get(id);
    const color = master ? '#d0d0da' : c ? c.o.color : '#9c9ca8';
    const keys = MIX_FX.filter(([k]) => !master || k === 'eq' || k === 'comp');
    if (!keys.some(([k]) => k === S.wiz.mixTab)) S.wiz.mixTab = keys[0][0];
    const k = S.wiz.mixTab;
    const info = MIX_FX.find((x) => x[0] === k);
    const x = f[k];
    const pct = (v) => `${Math.round(v)} %`;
    const lock = (path) => !!scene && !mixSceneOk(path);
    const knob = (path, label, v, min, max, step, fmt) =>
      h('div', { class: 'mx-k' }, h('label', {}, label, h('b', {}, fmt(v))), h('input', { type: 'range', min, max, step, value: v, 'data-mx': path, 'data-id': id, 'aria-label': label, disabled: lock(path), title: lock(path) ? 'chanson seulement' : null }));
    const on = (path, val) => h('label', { class: 'sw' }, h('input', { type: 'checkbox', 'data-mx': path, 'data-id': id, checked: val, disabled: lock(path) }), val ? 'actif' : 'éteint');
    const onlyKeys = !scene || k === 'filter' || k === 'sends';
    const pane = [h('h4', {}, info[1], k === 'sends' ? null : on(`fx.${k}.on`, !!x.on), ownFx[k] ? h('span', { class: 'mx-tag' }, `propre à ${scene.name}`) : null)];
    pane.push(h('p', { class: 'hint' }, info[2] + (scene ? (onlyKeys ? ` · ce réglage ne vaudra que pour « ${scene.name} »` : ' · chanson seulement : le réglage de la chanson vaut dans toutes les scènes') : ' · pour toute la chanson') + '.'));
    if (k === 'eq') pane.push(mixEqSvg(x), h('div', { class: 'mx-knobs' }, knob('fx.eq.low', 'Graves (120 Hz)', x.low, -12, 12, 0.5, mixDb), knob('fx.eq.mid', 'Médiums (800 Hz)', x.mid, -12, 12, 0.5, mixDb), knob('fx.eq.high', 'Aigus (8 kHz)', x.high, -12, 12, 0.5, mixDb)));
    if (k === 'comp') pane.push(h('div', { class: 'mx-knobs' }, knob('fx.comp.amount', 'Quantité', x.amount, 0, 100, 1, pct)));
    if (k === 'filter') pane.push(h('div', { class: 'mx-knobs' }, knob('fx.filter.cut', 'Ouverture', x.cut, 0, 100, 1, pct)), h('p', { class: 'hint', 'data-helpify': true }, 'Astuce : filtre fermé dans l’intro, ouvert au refrain (réglage propre à la scène).'));
    if (k === 'chorus' || k === 'reverb') pane.push(h('div', { class: 'mx-knobs' }, knob(`fx.${k}.mix`, 'Dosage', x.mix, 0, 100, 1, pct)));
    if (k === 'delay') {
      pane.push(h('div', { class: 'mx-knobs' }, knob('fx.delay.mix', 'Dosage', x.mix, 0, 100, 1, pct), h('div', { class: 'mx-k' }, h('label', {}, 'Temps', h('b', {}, (SS.DELAY_TIMES.find((d) => d.id === x.time) || { label: x.time }).label)), h('div', { class: 'mx-chips' }, ...SS.DELAY_TIMES.map((d) => h('button', { type: 'button', class: 'chip' + (x.time === d.id ? ' active' : ''), 'data-dtime': d.id, disabled: lock('fx.delay.time'), onclick: () => { mixSet(id, 'fx.delay.time', d.id); mixAfter(); } }, d.label))))));
    }
    if (k === 'sends') pane.push(h('div', { class: 'mx-knobs' }, ...['plate', 'hall', 'echo', 'cosmos'].map((s) => knob(`fx.sends.${s}`, { plate: 'Plate', hall: 'Hall', echo: 'Écho à bande', cosmos: 'Cosmos' }[s] + (lock(`fx.sends.${s}`) ? ' · chanson seulement' : ''), x[s], 0, 100, 1, pct))), h('p', { class: 'hint', 'data-helpify': true }, 'Les bus sont partagés par toutes les pistes : leurs réglages (durée, couleur) sont dans la fenêtre FX de la piste, une fois la chanson créée.'));
    if (k === 'sidechain') pane.push(h('div', { class: 'mx-knobs' }, knob('fx.sidechain.amount', 'Profondeur', x.amount, 0, 100, 1, pct)), h('p', { class: 'hint', 'data-helpify': true }, 'La piste baisse à chaque coup de kick : la « pompe » de l’EDM et de la synthwave.'));
    const tab = ([key, name]) => {
      const t = f[key];
      const act = key === 'sends' ? ['plate', 'hall', 'echo', 'cosmos'].some((s) => t[s] > 0) : t.on;
      return h('button', { type: 'button', role: 'tab', class: key === k ? 'on' : '', 'data-tab': key, 'aria-selected': String(key === k), onclick: () => { S.wiz.mixTab = key; renderMix(); } }, name, h('i', { class: act ? 'act' : '' }, act ? (ownFx[key] ? 'scène' : 'on') : 'off'));
    };
    return h(
      'section',
      { class: 'mx-fx', id: 'mxFx', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'mxFxTitle', style: `--c:${color}` },
      h('span', { class: 'mx-fxarr', 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'mx-fxin' },
        h('div', { class: 'mx-fxh' }, h('b', { id: 'mxFxTitle' }, `Effets · ${st.name}`), h('span', { class: 'mx-tag' }, scene ? `${scene.name} seulement` : 'Toute la chanson'), h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn btn-small', id: 'mxFxClose', onclick: () => mixFxClose(true) }, 'Fermer')),
        h('div', { class: 'mx-tabs', role: 'tablist', 'aria-label': 'Effets' }, ...keys.map(tab)),
        h('div', { class: 'mx-pane' }, ...pane)
      )
    );
  }


  return { mixStep, mixScope, mixSync, mixSig, renderMix, mixFxClose, mixPlay };
};
