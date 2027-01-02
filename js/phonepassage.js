/*
 * Téléphone : écouter un passage de l'onglet Song en boucle, la fin d'une scène et le début de la suivante.
 *   SS.phonePassage(ctx) → { html, play, again, closed }
 *     ctx : l'état et les fonctions de js/phone.js (S, $, DRAFT, startPlay, stopPlay, play : l'écoute en cours,
 *           player : le lecteur)
 *   html(i, avant, après)   le bouton ▶ et la barre des deux scènes (mesures de chacune), à mettre dans une feuille ;
 *                           i : la scène d'avant, −1 pour entendre la première scène seule
 *   play()                  ▶ ou arrêt ; again() : la chanson a changé, le nouveau son prend le relais sans couper
 *   closed()                la feuille se ferme : l'écoute du passage s'arrête
 * Une seule feuille à la fois s'en sert. Utilisé par js/phonetransui.js (transitions), js/phonemodui.js (tonalité d'une
 * scène), js/phone.js et js/phoneactions.js (trplay). La découpe : SS.phoneTrans.passage.
 */
window.SS = window.SS || {};

SS.phonePassage = (ctx) => {
  const P = SS.phoneSong;
  const { S, $, DRAFT, startPlay, stopPlay } = ctx;
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  /** Le passage de la feuille ouverte : { i, before, after, raf }. */
  let M = null;

  function html(i, before, after) {
    const r = S.recipe;
    const n = (k, max) => (k < 0 ? 0 : Math.min(max, P.barsOf(r.scenes[k], r)));
    M = { i, before: n(i, before), after: n(i + 1, after), raf: 0 };
    const bar = (k, len) => {
      if (!len) return '';
      const t = P.sceneType(r.scenes[k], r);
      return `<b style="flex:${len};--sc:${t.color}"><span>${SS.esc(t.label)}</span></b>`;
    };
    return `<div class="ph-finpl"><button data-act="trplay" aria-label="Écouter le passage"${P.players(r).length ? '' : ' disabled'}>${PLAY}</button><div class="ph-trbar">${bar(i, M.before)}${bar(i + 1, M.after)}<i hidden></i><small></small></div></div>`;
  }

  const mine = () => (M && ctx.play && ctx.play.id === DRAFT && ctx.play.passageOf === M ? ctx.play : null);
  function start() {
    const proj = P.listenMix(P.build(S.recipe, { id: 'telephone', title: 'Passage' }), S.mix);
    const cut = proj && SS.phoneTrans.passage(proj, M.i, M.before, M.after);
    if (!cut) return;
    startPlay(DRAFT, cut.proj, 'passage', { swap: !!mine() });
    if (ctx.play) ctx.play.passageOf = M;
    sync();
  }
  function play() {
    if (!M) return;
    if (mine()) stopPlay();
    else start();
    sync();
  }
  function again() {
    if (mine()) start();
  }
  /** Le bouton, le curseur et le calcul suivent l'écoute. */
  function sync() {
    if (!M) return;
    cancelAnimationFrame(M.raf);
    const p = mine();
    const btn = $('.ph-finpl [data-act="trplay"]');
    if (!btn) return;
    if (btn.classList.contains('on') !== !!p) {
      btn.classList.toggle('on', !!p);
      btn.innerHTML = p ? PAUSE : PLAY;
      btn.setAttribute('aria-label', p ? 'Arrêter' : 'Écouter le passage');
    }
    const msg = !p ? '' : p.calc != null ? `Calcul… ${p.calc} %` : p.next ? 'Le nouveau son arrive…' : '';
    const st = $('.ph-trbar > small');
    if (st.textContent !== msg) st.textContent = msg;
    const at = p && p.calc == null && !p.live ? ctx.player().pos() : null;
    const head = /** @type {HTMLElement} */ ($('.ph-trbar > i'));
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
  }

  return { html, play, again, closed };
};
