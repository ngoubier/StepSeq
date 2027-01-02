/*
 * Téléphone : l'onglet Scènes, un tableau types de scène × pistes, avec le petit dessin de ce que joue chaque piste.
 *   SS.phoneTable(ctx) → { render, bar, sync }
 *     ctx : l'état de js/phone.js (S, DRAFT), $, icon(piste), player(), et ctx.play
 *   render()     dessine le tableau (#phBody) et son « ? » (en haut, à côté du nom de la chanson)
 *   bar()        la scène choisie (S.mxSel), à la place de la ligne ▶ : ▶ en boucle, et son énergie (Calme, Normal,
 *                Énergique : SS.phoneSong.setEnergy) ; '' sans choix
 *   sync()       curseur des dessins et bouton Écouter pendant l'écoute, sans rien refaire
 *   SS.phoneTable.points(proj, piste, type)   → les notes d'une partie, [[x, largeur, y]] de 0 à 1 (fonction pure)
 * Toucher le nom d'une scène la choisit, une case ouvre la piste. Les dessins viennent de la chanson construite
 * (SS.phoneSong.build), gardée tant que la recette ne change pas.
 * Utilisé par js/phone.js. Test : tests/phonetable.test.js, node tests/e2e/phone-tableau.js.
 */
window.SS = window.SS || {};

SS.phoneTable = (ctx) => {
  const P = SS.phoneSong;
  const X = SS.phonePc;
  const pcUi = SS.phonePcUi;
  const esc = SS.esc;
  const { S, DRAFT, $, icon, player } = ctx;

  /** La chanson construite, pour les dessins ; refaite seulement quand la recette a changé. */
  let base = { key: '', proj: null };
  function song() {
    const key = JSON.stringify(S.recipe);
    if (base.key !== key) base = { key, proj: P.build(S.recipe, { id: 'telephone', title: 'Scènes' }) };
    return base.proj;
  }

  /** Petites barres d'énergie (1 à 3), sous le nom d'une scène et dans les boutons. */
  const meter = (e) => `<i class="ph-lv" aria-hidden="true">${[1, 2, 3].map((n) => `<u${n <= e ? ' class="f"' : ''}></u>`).join('')}</i>`;
  const nameOf = (e) => P.ENERGIES.find(([n]) => n === e)[1];

  /** La scène choisie, si la chanson l'a encore (Annuler, scène supprimée). */
  const chosen = () => (S.mxSel && P.sceneTypes(S.recipe).includes(S.mxSel) ? S.mxSel : null);

  function cell(m, sc, lb) {
    const r = S.recipe;
    const p = P.partLabel(r, m.id, sc);
    const at = `style="--mc:${m.color};--mv:${m.vivid}" data-act="cell" data-mu="${m.id}" data-sc="${sc}"`;
    const head = '<i class="ph-mxhd" hidden></i>';
    if (p.pc) return `<button class="ph-mxc pc" ${at} aria-label="${esc(m.label)}, ${lb} : faite sur l’ordinateur">${pcUi.cell(X.points(r, m.id, sc))}${head}</button>`;
    if (!p.plays) return `<button class="ph-mxc off" ${at} aria-label="${esc(m.label)}, ${lb} : ${esc(p.name)}">—</button>`;
    const ed = !!P.editOf(r, m.id, sc); // partie retouchée (Pas, Jouer)
    const bk = P.kindOf(m.id) === 'drums' ? P.breakOf(r, sc).t : 'auto';
    const bkName = bk !== 'auto' ? P.BREAKS.find(([k]) => k === bk)[1] : '';
    const fl = !!P.flangerOf(r, m.id, sc);
    const marks = (ed ? '✎' : '') + (fl ? '∿' : '') + (bkName ? '↯' : '');
    return `<button class="ph-mxc${p.id || ed ? ' own' : ''}" ${at} aria-label="${esc(m.label)}, ${lb} : ${esc(p.name)}${ed ? ' retouchée' : ''}${fl ? ', flanger' : ''}${bkName ? `, break : ${esc(bkName)}` : ''}">${pcUi.roll(SS.phoneTable.points(song(), m.id, sc), 'ph-mxd')}${head}${marks ? `<span class="ph-mxm" aria-hidden="true">${marks}</span>` : ''}</button>`;
  }

  function render() {
    const r = S.recipe;
    const mus = P.players(r);
    const sel = chosen();
    // « Guitariste » ne tient pas dans une colonne étroite
    const short = (m) => (mus.length > 5 ? m.label.replace(/^Guitariste/, 'Guitare') : m.label);
    const head = mus.map((m) => `<span class="ph-mxh" style="--sc:${m.vivid}">${icon(m)}<span>${esc(short(m))}</span></span>`).join('');
    const rows = P.sceneTypes(r).map((sc) => {
      const t = P.sceneType(sc, r);
      const lb = esc(t.label);
      return `<div class="ph-mxr${sel && sel !== sc ? ' dim' : ''}" data-row="${sc}"><button class="ph-mxs${sel === sc ? ' on' : ''}" style="--sc:${t.color}" data-act="mxsel" data-sc="${sc}" aria-pressed="${sel === sc}" aria-label="${lb}, énergie : ${nameOf(P.levelOf(r, sc))}"><span>${lb}</span>${meter(P.levelOf(r, sc))}<small hidden></small></button>${mus.map((m) => cell(m, sc, lb)).join('')}</div>`;
    }).join('');
    $('#phBody').innerHTML = `<div class="ph-mx${mus.length > P.MAX_PLAYERS ? ' wide' : ''}" style="--n:${mus.length}"><span></span>${head}${rows}</div>`;
    $('#phTop .ph-title').after(SS.helpTip((r.pc ? 'Écran bleu : fait sur l’ordinateur, gardé tel quel. ' : '') + 'Chaque case montre ce que joue une piste dans une scène (les deux couplets jouent la même chose). Touche une case pour la changer, ou le nom d’une scène pour avoir ses boutons en bas : ▶ la joue en boucle ; Calme, Normal ou Énergique change le motif de ses pistes et la force du jeu (un motif choisi ou retouché reste) ; ↶ en haut revient en arrière. Les petites barres : l’énergie de chaque scène. Case grise : le motif du modèle ; en couleur : celui que tu as choisi ; — : ne joue pas. ✎ : retouchée ; ∿ : flanger ; ↯ : break de fin de la batterie.', 'Scènes'));
    sync();
  }

  /* ---------- La scène choisie ---------- */
  const mine = () => (ctx.play && ctx.play.id === DRAFT ? ctx.play : null);
  const loops = (sc) => !!mine() && !!mine().scene && mine().sec === sc;
  function bar() {
    const sc = chosen();
    if (!sc) return '';
    const r = S.recipe;
    const lb = esc(P.sceneType(sc, r).label);
    const on = loops(sc);
    const mus = P.players(r);
    const e = P.levelOf(r, sc);
    const free = mus.some((m) => !P.partLabel(r, m.id, sc).pc); // toute la scène vient de l'ordinateur : rien à changer
    return `<div class="ph-mxbar"><button class="ph-ic play${on ? ' on' : ''}" data-act="mxplay" data-sc="${sc}" aria-label="${on ? 'Arrêter' : 'Écouter'} : ${lb}"${mus.length ? '' : ' disabled'}>${on ? '■' : '▶'}</button><div class="ph-en" role="group" aria-label="Énergie : ${lb}">${P.ENERGIES.map(([n, name]) => `<button data-act="mxen" data-sc="${sc}" data-e="${n}" class="${n === e ? 'on' : ''}" aria-pressed="${n === e}"${free ? '' : ' disabled'}>${meter(n)}${name}</button>`).join('')}</div></div>`;
  }

  /* ---------- Pendant l'écoute ---------- */
  let raf = 0;
  function sync() {
    cancelAnimationFrame(raf);
    const box = document.querySelector('.ph-mx');
    if (!box || !S.recipe) return;
    const p = mine();
    const ps = p && p.proj && p.calc == null && !p.live && !p.passage ? player().pos() : null;
    const sec = ps && (p.scene ? p.sec : S.recipe.scenes[SS.phoneTrans.rowOf(p.proj, ps.block)]);
    const sc = sec && P.sceneIn(p.proj, sec);
    const spb = sc ? SS.stepsPerBar(p.proj) : 1;
    box.querySelectorAll('.ph-mxr').forEach((row) => {
      const calc = /** @type {HTMLElement} */ (row.querySelector('.ph-mxs small')); // avant l'écoute : le calcul, à la place des barres
      const wait = !!p && !!p.scene && p.calc != null && /** @type {HTMLElement} */ (row).dataset.row === p.sec;
      calc.hidden = !wait;
      calc.textContent = wait ? `${p.calc} %` : '';
      const on = !!sc && ps.step >= 0 && /** @type {HTMLElement} */ (row).dataset.row === sec;
      row.querySelectorAll('.ph-mxhd').forEach((h) => {
        const el = /** @type {HTMLElement} */ (h);
        el.hidden = !on;
        if (!on) return;
        // le dessin montre le début de la scène : le curseur y repasse à chaque tour ; une partie de l'ordinateur, toute la scène
        const len = (el.parentElement.classList.contains('pc') ? sc.bars : Math.min(sc.bars, SS.phoneTable.BARS)) * spb;
        el.style.left = `calc(4px + (100% - 8px) * ${((ps.step % len) / len).toFixed(3)})`;
      });
    });
    if (p && p.calc == null && !p.live) raf = requestAnimationFrame(sync); // aussi avant le premier son
  }

  return { render, bar, sync };
};

/** Mesures montrées dans une case : au-delà, les notes seraient trop serrées pour se lire. */
SS.phoneTable.BARS = 2;
/**
 * Les notes d'une piste du téléphone dans un type de scène, pour son petit dessin : [[x, largeur, y]] de 0 à 1 (y = 0 : aigu).
 * Batterie : charleston et cymbales en haut, caisse claire au milieu, grosse caisse en bas.
 */
SS.phoneTable.points = (proj, mu, type) => {
  const P = SS.phoneSong;
  const sc = proj && P.sceneIn(proj, type);
  if (!sc) return [];
  const all = sc.bars * SS.stepsPerBar(proj);
  const list = proj.tracks.filter((t) => P.playerOfTrack(t) === mu);
  const drums = list.filter((t) => t.type === 'drum');
  const hits = drums.flatMap((t) => ((sc.data[t.id] || {}).steps || []).map((v, s) => [v, s, t.sound])).filter(([v, s]) => v > 0 && s < all);
  const notes = list.filter((t) => t.type !== 'drum').flatMap((t) => ((sc.data[t.id] || {}).events || []).flatMap((e) => (e.notes || []).map((n) => [e.step, e.len, n]))).filter(([s]) => s < all);
  const short = Math.min(sc.bars, SS.phoneTable.BARS) * SS.stepsPerBar(proj);
  const row = (snd) => (snd === 'bd' ? 1 : ['hh', 'oh', 'ph', 'cy', 'cr', 'rd', 'ride', 'crash', 'sh'].includes(snd) ? 0 : 0.5);
  const hi = Math.max(...notes.map((n) => n[2]));
  const lo = Math.min(...notes.map((n) => n[2]));
  const out = new Map(); // deux pistes qui jouent la même note (flanger) : un seul trait
  const put = (x, w, y) => out.set(`${x}|${y}`, [x, w, y].map((v) => Math.round(v * 1000) / 1000));
  hits.filter(([, s]) => s < short).forEach(([, s, snd]) => put(s / short, 0.6 / short, row(snd)));
  notes.filter(([s]) => s < short).forEach(([s, l, n]) => put(s / short, Math.min(l, short - s) / short, hi === lo ? 0.5 : (hi - n) / (hi - lo)));
  return [...out.values()];
};
