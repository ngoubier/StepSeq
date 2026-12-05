/*
 * Interface du musicien « Sampler » de l'assistant (js/band.js) : choix de la boucle (panneau du musicien) et étape
 * scène par scène (7 jeux). La logique est dans js/samplerband.js ; js/band.js fournit ses outils d'affichage (u) :
 * { h, sndCard, nowCard, detBlock }.
 */
window.SS = window.SS || {};
SS.samplerBandUI = (() => {
  const SB = () => SS.samplerBand;
  const SM = () => SS.sampler;
  // allure de chaque jeu (0 : filtre fermé ou silence, 1 : la boucle entière), pour les petites courbes des cartes
  const CURVE = {
    entiere: () => 1,
    filtree: () => 0.3,
    ouvre: (t) => 0.1 + 0.9 * t * t,
    ferme: (t) => 1 - 0.85 * t,
    hachee: (t) => (Math.floor(t * 16) % 4 === 3 ? 0.35 : 1),
    begaie: (t) => (t > 0.85 ? ((t * 48) % 1 > 0.5 ? 1 : 0.35) : 1),
    non: () => -1,
  };
  function mini(id) {
    const c = CURVE[id] || CURVE.entiere;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const f = c(i / 40);
      pts.push(`${i * 2.5},${f < 0 ? 24 : 24 - f * 20}`);
    }
    return `<svg viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(' ')}"/></svg>`;
  }

  /** Nom et détail d'un son : { nom, meta } (« La mineur · 120 BPM · 2 mes. »). */
  function about(src) {
    const info = SM().findSound(src);
    if (!info) return { nom: src && (src.name || src.id) ? String(src.name || src.id) : 'Son introuvable', meta: '', info: null };
    const meta = [String(info.nom || '').includes(info.tonalite || '\u0000') ? '' : info.tonalite, info.bpm ? `${info.bpm} BPM` : '', info.bars ? `${info.bars} mes.` : ''].filter(Boolean).join(' · ');
    return { nom: String(info.nom || '').replace(/\.[a-z0-9]{2,5}$/i, ''), meta, info };
  }
  const sameSrc = (a, b) => !!a && !!b && a.lib === b.lib && (a.lib === 'user' ? a.key === b.key : a.id === b.id);

  /** Ligne Tonalité : la boucle va avec la chanson, sinon « Transposer de −1 ». */
  function keyRow(ms, u, songKey, changed) {
    const h = u.h;
    const a = about(ms.smp.src);
    const fit = SB().keyFit(a.info && a.info.tonalite, songKey);
    if (!fit.known) return null;
    const p = ms.smp.pitch || 0;
    const now = p ? SB().tonaliteShift(a.info.tonalite, p) : a.info.tonalite;
    const kids = [h('span', { class: 'bh-lbl' }, 'Tonalité'), h('span', {}, 'Boucle en ', h('b', {}, now))];
    if (p) kids.push(h('span', { class: 'smpb-ok' }, ` transposée de ${p > 0 ? '+' : '−'}${Math.abs(p)}`), h('button', { type: 'button', class: 'btn btn-small', id: 'bwSmpUntranspose', title: 'Revenir à la hauteur d’origine', onclick: () => ((delete ms.smp.pitch), changed()) }, '↺'));
    else if (fit.ok) kids.push(h('span', { class: 'smpb-ok' }, ' ✓ elle va avec la chanson'));
    else kids.push(h('span', { class: 'smpb-warn' }, ' pas dans la tonalité'), h('button', { type: 'button', class: 'btn btn-small', id: 'bwSmpTranspose', onclick: () => ((ms.smp.pitch = fit.shift), changed()) }, `Transposer de ${fit.shift > 0 ? '+' : '−'}${Math.abs(fit.shift)}`));
    kids.push(SS.helpTip('StepSeq compare la tonalité de la boucle (quand on la connaît) à celle de la chanson. Si elles ne s’accordent pas, il propose de transposer la boucle : la hauteur change, la durée reste calée sur le tempo.', 'Tonalité'));
    return h('div', { class: 'bwp-row smpb-key', id: 'bwSmpKey' }, ...kids);
  }

  /**
   * Cartes de choix du son (panneau du musicien, ajout au groupe) : le son retenu, la tonalité, les ★ du style, les
   * sons importés, puis toute la bibliothèque. o : { styleId, styleLabel, songKey, tempo, changed }.
   */
  function loopCards(ms, u, o) {
    const h = u.h;
    const cur = about(ms.smp.src);
    const pick = (src) => {
      const keep = { mode: ms.smp.mode, chop: ms.smp.chop };
      ms.smp = SM().settingsFor(src, { tempo: o.tempo || 110 });
      if (keep.mode === 'tranches') Object.assign(ms.smp, { mode: 'tranches', chop: keep.chop || chopFor(ms.smp) });
      o.changed();
    };
    const play = (src) => () => SM().listen(src);
    const card = (src, nom, meta, star) => u.sndCard({ name: nom, src: null, detail: meta, active: sameSrc(src, ms.smp.src), star, onPick: () => pick(src), onPlay: play(src), mainAttrs: { class: 'bc-main smpb-loop', 'data-src': src.lib === 'user' ? 'user:' + src.key : src.id } });
    const stars = SB().starLoops(o.styleId).map((id) => ({ lib: 'depart', id }));
    const users = SM().userList().filter((x) => !x.coup);
    const groups = SB().departLoops();
    return [
      u.nowCard({ name: cur.nom, src: null, detail: cur.meta, onPlay: play(ms.smp.src) }),
      keyRow(ms, u, o.songKey, o.changed),
      h('div', { class: 'bpn-sec' }, `★ Pour ${o.styleLabel || 'ce style'}`),
      h('div', { class: 'bpn-grid bg-snds', role: 'radiogroup', 'aria-label': 'Boucles conseillées' }, ...stars.map((src) => card(src, about(src).nom, about(src).meta, true))),
      users.length ? h('div', { class: 'bpn-sec' }, 'Mes sons') : null,
      users.length ? h('div', { class: 'bpn-grid bg-snds', role: 'radiogroup', 'aria-label': 'Mes sons' }, ...users.map((x) => card({ lib: 'user', key: x.key, name: x.name }, x.name.replace(/\.[a-z0-9]{2,5}$/i, ''), x.bpm ? `${x.bpm} · ${x.bars} mes.` : '', false))) : null,
      u.detBlock(
        'smpLib',
        'Toute la bibliothèque',
        false,
        ...groups.flatMap((g) => [h('div', { class: 'bpn-sec' }, g.nom), h('div', { class: 'bpn-grid bg-snds', role: 'radiogroup', 'aria-label': g.nom }, ...g.sons.map((s) => card({ lib: 'depart', id: s.id }, s.nom, [s.tonalite, `${s.mesures} mes.`].filter(Boolean).join(' · '), false)))])
      ),
      h('p', { class: 'dlg-hint', 'data-helpify': true }, 'Tes propres boucles s’importent dans l’échantillonneur de la Grille (Ouvrir un fichier…, glisser-déposer, micro) : elles restent dans ton navigateur et apparaissent ici dans Mes sons.'),
    ].filter(Boolean);
  }
  /** Découpe des Tranches de l'assistant : parts égales, une par croche (16 au plus). */
  function chopFor(smp) {
    const info = SM().findSound(smp.src) || {};
    const n = Math.min(16, Math.max(4, (smp.bars || info.bars || 2) * (info.beats || 4) * 2));
    return { how: 'egales', n: [4, 8, 16].find((x) => x >= n) || 16 };
  }

  /** Une ligne pour la colonne des scènes : « Filtrée ★ ». */
  function sub(r) {
    if (!r) return '';
    const j = SB().JEU[r.jeu];
    return (j ? j.label : r.jeu) + (r.jeu === r.star ? ' ★' : '');
  }

  /**
   * Étape scène par scène : les 7 jeux de la scène (★ selon l'énergie), puis la boucle pour toute la chanson (Jouée,
   * Warp, Tonalité). o : { sc, ms, head, report: { jeu, star }, setJeu(j), changed, songKey }.
   */
  function stepBody(u, o) {
    const h = u.h;
    const { sc, ms } = o;
    const r = o.report || { jeu: 'entiere', star: 'entiere' };
    const smp = ms.smp;
    const a = about(smp.src);
    const loops = smp.bars ? Math.round((sc.bars / smp.bars) * 10) / 10 : null;
    const jeux = h(
      'div',
      { class: 'smpb-jeux', role: 'radiogroup', 'aria-label': 'Jeu de la boucle', id: 'bwSmpJeux' },
      ...SB().JEUX.map((j) =>
        h(
          'button',
          { type: 'button', role: 'radio', class: 'smpb-jeu' + (j.id === r.jeu ? ' on' : ''), 'aria-checked': String(j.id === r.jeu), 'data-jeu': j.id, onclick: () => o.setJeu(j.id) },
          j.id === r.star ? h('span', { class: 'smpb-star', title: 'Conseillé pour cette scène' }, '★') : null,
          h('span', { class: 'smpb-mini', html: mini(j.id) }),
          h('b', {}, j.label),
          h('small', {}, j.sub)
        )
      )
    );
    const sceneCard = h(
      'section',
      { class: 'bw-card bwam-card' },
      h('h4', { class: 'bwam-h' }, `Dans « ${sc.name} »`, h('span', { class: 'bh-info' }, loops ? ` la boucle × ${String(loops).replace('.', ',')}` : ''), SS.helpTip('Les jeux sont des recettes posées dans la piste : Filtrée, Le filtre s’ouvre, Le filtre se ferme = courbe du Filtre DJ ; Hachée et Bégaie en fin = pads d’effets (en Tranches : les tranches mélangées ou répétées) ; Ne joue pas = Silence. Les ★ suivent l’énergie de l’arrangement. Tout se retouche ensuite dans la Grille.', 'Jeux')),
      jeux
    );
    const seg = (label, id, opts, cur, pick, tip) =>
      h(
        'div',
        { class: 'bwp-row' },
        h('div', { class: 'bwp-field' }, h('span', { class: 'bh-lbl' }, label), h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': label, id }, ...opts.map(([v, t]) => h('button', { type: 'button', role: 'radio', class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), 'data-v': v, onclick: () => pick(v) }, t)))),
        tip ? SS.helpTip(tip, label) : null
      );
    const mode = smp.mode === 'tranches' ? 'tranches' : 'boucle';
    const loopCard = h(
      'section',
      { class: 'bw-card bwam-card' },
      h('h4', { class: 'bwam-h' }, 'La boucle, pour toute la chanson', SS.helpTip('Le son se change à l’étape Instruments (panneau du musicien). Dans la Grille, le musicien devient une piste Échantillonneur ; le filtre devient l’automation Filtre DJ de la piste.', 'Boucle')),
      h('div', { class: 'bwam-modhead', style: '--mc:var(--c-amber)' }, h('span', { class: 'bwam-ico' }, '◉'), h('div', {}, h('b', {}, a.nom), h('small', {}, a.meta)), h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn btn-small', id: 'bwSmpListen', onclick: () => SM().listen(smp.src) }, '▷ Le son seul')),
      seg('Jouée', 'bwSmpMode', [['boucle', 'Boucle'], ['tranches', 'Tranches']], mode, (v) => {
        if (v === mode) return;
        if (v === 'tranches') Object.assign(smp, { mode: 'tranches', chop: smp.chop || chopFor(smp) });
        else delete smp.mode;
        o.changed('#bwSmpMode [data-v="' + v + '"]');
      }, 'Boucle : le son entier, calé sur le tempo. Tranches : découpé en parts égales, rejouées dans l’ordre par les notes de la piste ; « Hachée » les mélange.'),
      mode === 'boucle'
        ? seg('Warp', 'bwSmpWarp', SM().WARPS.map((w) => [w.id, w.label]), smp.warp, (v) => ((smp.warp = v), o.changed('#bwSmpWarp [data-v="' + v + '"]')), 'Étirer : le son suit le tempo de la chanson sans changer de hauteur. Rythmique : recalé coup par coup (batterie). Platine : plus vite = plus aigu, comme un disque. Sans : à sa vitesse d’origine.')
        : null,
      keyRow(ms, u, o.songKey, () => o.changed())
    );
    return [o.head, sceneCard, loopCard];
  }

  return { loopCards, stepBody, sub, about, chopFor, mini };
})();
