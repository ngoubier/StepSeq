/*
 * Téléphone : les transitions entre les scènes, l'écran (onglet Song : niveaux, pastilles entre les scènes, feuille).
 *   SS.phoneTransUi(ctx) → { head, pill, open, play, choose, level, closed }
 *     ctx : l'état et les fonctions de js/phone.js (S, $, closeSheet, startPlay, stopPlay, render, play : l'écoute en cours,
 *           player : le lecteur), DRAFT
 *   head()        « Transitions » et les quatre niveaux, au-dessus des scènes ; pill(i) : la pastille du passage i
 *   open(i)       la feuille du passage de la scène n° i à la suivante
 *   play()        ▶ : la fin de la scène et le début de la suivante, en boucle ; choose(k) : une transition (la musique
 *                 continue, le nouveau son prend le relais dès qu'il est calculé) ; level(lv) : toute la chanson
 *   closed()      la feuille se ferme : l'écoute du passage s'arrête
 * Les règles et les sons : js/phonetrans.js. Utilisé par js/phone.js et js/phoneactions.js.
 * Test : node tests/e2e/phone-transitions.js.
 */
window.SS = window.SS || {};

SS.phoneTransUi = (ctx) => {
  const T = SS.phoneTrans;
  const P = SS.phoneSong;
  const { S, $, DRAFT, closeSheet, startPlay, stopPlay, render } = ctx;
  const TIP_ALL = 'Ce qui relie une scène à la suivante : un souffle, un bruit qui monte, un silence, un coup. Le niveau règle toute la chanson d’après la scène qui suit ; touche une pastille entre deux scènes pour en changer une seule.';
  const TIP_ONE = '▶ joue la fin de la scène puis le début de la suivante, en boucle. Touche une autre transition : la musique continue, et le nouveau son arrive dès qu’il est calculé.';
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  /** La feuille ouverte : { i, before, after, raf }. */
  let M = null;

  /* ---------- Dessins : la scène d'avant à gauche, celle d'après à droite ---------- */
  const flat = (a, b) => `<rect class="s" x="${a}" y="14" width="${b - a}" height="8" rx="1"/>`;
  const up = (a, b) => `<path d="M${a} 22L${b} 4V22Z"/>`;
  const hit = '<rect x="35" y="2" width="4" height="20" rx="1"/>';
  const DRAW = {
    none: flat(2, 31) + flat(34, 64),
    soft: `${flat(2, 31)}<path d="M20 12Q30 11 33 3V12Z"/>${flat(34, 64)}`,
    rise: up(3, 33) + flat(35, 64),
    risecut: up(3, 26) + hit + flat(41, 64),
    cut: flat(2, 25) + hit + flat(41, 64),
    boom: `${up(3, 26)}${hit}<path d="M41 5L62 22H41Z"/>`,
  };
  const draw = (k) => `<svg viewBox="0 0 66 26" aria-hidden="true">${DRAW[k]}</svg>`;
  const kind = (k) => T.KINDS.find((x) => x.id === k);
  const scene = (i) => P.sceneType(S.recipe.scenes[i], S.recipe);

  /* ---------- Onglet Song ---------- */
  function head() {
    if (S.recipe.scenes.length < 2) return '';
    const lv = T.level(S.recipe);
    return `<div class="ph-lbl ph-trhd">Transitions </div><div class="ph-trlv">${T.LEVELS.map((n, i) => `<button data-act="trlv" data-lv="${i}" class="${i === lv ? 'on' : ''}" aria-pressed="${i === lv}">${n}</button>`).join('')}</div>`;
  }
  /** Le « ? » se pose après l'écriture de l'écran. */
  const help = () => $('.ph-trhd') && $('.ph-trhd').appendChild(SS.helpTip(TIP_ALL, 'Transitions'));
  function pill(i) {
    if (i + 1 >= S.recipe.scenes.length) return '';
    const k = T.at(S.recipe, i);
    const name = `Transition ${scene(i).label} → ${scene(i + 1).label} : ${kind(k).label}`;
    return `<button class="ph-trj${k === 'none' ? ' no' : ''}" data-act="tr" data-i="${i}" aria-label="${SS.esc(name)}"><span>${k === 'none' ? '＋' : draw(k) + kind(k).label}</span></button>`;
  }
  function level(lv) {
    T.setLevel(S.recipe, lv);
  }

  /* ---------- La feuille ---------- */
  function open(i) {
    closeSheet();
    S.scSel = null;
    const r = S.recipe;
    const [a, b] = [scene(i), scene(i + 1)];
    const before = Math.min(4, P.barsOf(r.scenes[i], r));
    const after = Math.min(2, P.barsOf(r.scenes[i + 1], r));
    M = { i, before, after, raf: 0 };
    const el = document.createElement('div');
    el.className = 'ph-veil';
    const bar = (t, n) => `<b style="flex:${n};--sc:${t.color}">${SS.esc(t.label)}</b>`;
    el.innerHTML = `<div class="ph-sheet ph-trsheet" role="dialog" aria-label="Transition"><h3>${SS.esc(a.label)} → ${SS.esc(b.label)} </h3>
      <div class="ph-finpl"><button data-act="trplay" aria-label="Écouter le passage"${P.players(r).length ? '' : ' disabled'}>${PLAY}</button><div class="ph-trbar">${bar(a, before)}${bar(b, after)}<i hidden></i><small role="status"></small></div></div>
      <div class="ph-trg">${T.KINDS.map((x) => `<button data-act="trset" data-k="${x.id}">${draw(x.id)}<b>${x.label}</b><small>${x.sub}</small></button>`).join('')}</div>
      <button class="ph-next" data-act="sheetno">Terminé</button></div>`;
    el.querySelector('h3').appendChild(SS.helpTip(TIP_ONE, 'Transition'));
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
    paint();
  }
  function paint() {
    const k = T.at(S.recipe, M.i);
    document.querySelectorAll('.ph-trg button').forEach((/** @type {HTMLElement} */ b) => {
      b.classList.toggle('on', b.dataset.k === k);
      b.setAttribute('aria-pressed', String(b.dataset.k === k));
    });
  }

  /* ---------- Écoute ---------- */
  const mine = () => (M && ctx.play && ctx.play.id === DRAFT && ctx.play.trans === M.i ? ctx.play : null);
  function start() {
    const proj = P.listenMix(P.build(S.recipe, { id: 'telephone', title: 'Passage' }), S.mix);
    const cut = proj && T.passage(proj, M.i);
    if (!cut) return;
    startPlay(DRAFT, cut.proj, 'passage', { swap: !!mine() });
    if (ctx.play) ctx.play.trans = M.i;
    sync();
  }
  function play() {
    if (!M) return;
    if (mine()) stopPlay();
    else start();
    sync();
  }
  function choose(k) {
    if (!M) return;
    T.setAt(S.recipe, M.i, k);
    paint();
    if (mine()) start();
  }
  /** Le bouton, le curseur et le calcul suivent l'écoute. */
  function sync() {
    if (!M) return;
    cancelAnimationFrame(M.raf);
    const p = mine();
    const btn = $('.ph-trsheet [data-act="trplay"]');
    if (!btn) return;
    if (btn.classList.contains('on') !== !!p) {
      btn.classList.toggle('on', !!p);
      btn.innerHTML = p ? PAUSE : PLAY;
      btn.setAttribute('aria-label', p ? 'Arrêter' : 'Écouter le passage');
    }
    const msg = !p ? '' : p.calc != null ? `Calcul… ${p.calc} %` : p.next ? 'Le nouveau son arrive…' : '';
    const st = $('.ph-trbar small');
    if (st.textContent !== msg) st.textContent = msg;
    const at = p && p.calc == null && !p.live ? ctx.player().pos() : null;
    const head = /** @type {HTMLElement} */ ($('.ph-trbar i'));
    if (!p || p.calc != null) head.hidden = true;
    const total = (M.before + M.after) * P.STEPS;
    if (at && at.step >= 0) {
      head.hidden = false; // au relais d'un nouveau son, il attend là où il est
      head.style.left = `${(((at.step % total) / total) * 100).toFixed(2)}%`;
    }
    if (p) M.raf = requestAnimationFrame(sync);
  }
  function closed() {
    if (!M) return;
    cancelAnimationFrame(M.raf);
    const on = mine();
    M = null;
    if (on) stopPlay();
    render();
  }

  return { head, help, pill, open, play, choose, level, closed };
};
