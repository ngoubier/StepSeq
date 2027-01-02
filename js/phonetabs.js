/*
 * Téléphone : le bas de l'écran pendant qu'on crée une chanson, les cinq onglets et la ligne ▶.
 *   SS.phoneTabs(ctx) → { NAMES, is, html, paint, line, sync }
 *     ctx : l'état de js/phone.js (S, DRAFT), view(), player(), et ctx.play
 *   Les adresses gardent leur nom d'origine : #scenes est l'onglet Song (l'ordre des scènes), #parties l'onglet Scènes (qui
 *   joue quoi dans chaque scène).
 *   NAMES        nom de chaque onglet (aussi « À finir · Song » à l'accueil)
 *   is(v)        cet écran est un onglet
 *   paint(v)     dessine les onglets (#phTabs) ; cachés hors des onglets (accueil, Style, écran d'une piste, Accords)
 *   line(more)   la ligne ▶ : la chanson en blocs de couleur, un par scène ; toucher un bloc écoute à partir de lui
 *   sync()       la ligne suit la lecture sans être refaite (le bouton sous le doigt reste le même)
 * Nouvelle chanson : un point montre l'onglet à voir ensuite, celui qui suit le plus avancé (S.song.todo).
 * Utilisé par js/phone.js. Test : node tests/e2e/phone-onglets.js.
 */
window.SS = window.SS || {};

SS.phoneTabs = (ctx) => {
  const P = SS.phoneSong;
  const esc = SS.esc;
  const { S, DRAFT, view, player } = ctx;
  const NAMES = { tempo: 'Tempo', musiciens: 'Pistes', scenes: 'Song', parties: 'Scènes', mix: 'Mixeur' };
  const KEYS = Object.keys(NAMES);
  // métronome, deux têtes, blocs de la chanson, tableau, faders
  const ICONS = {
    tempo: '<path d="M8.5 3h7L19 21H5z"/><path d="M12 16l6.5-10M6.3 16h11.4"/>',
    musiciens: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 2.8-6.5 6.5-6.5s6.5 2.5 6.5 6.5M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2c2.2.9 3.5 3 3.5 5.8"/>',
    scenes: '<rect x="3" y="4" width="18" height="4.5" rx="1.5"/><rect x="3" y="10" width="12" height="4.5" rx="1.5"/><rect x="3" y="16" width="15" height="4.5" rx="1.5"/>',
    parties: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/>',
    mix: '<path d="M6 3v18M12 3v18M18 3v18"/><path d="M3.5 15h5M9.5 8h5M15.5 13h5" stroke-width="3.2"/>',
  };
  const is = (v) => KEYS.includes(v);
  const box = () => document.getElementById('phTabs');

  /** L'onglet à voir ensuite, tant que la chanson n'est pas terminée. */
  function nextTab(v) {
    const todo = S.song && S.song.todo;
    return todo ? KEYS[Math.max(KEYS.indexOf(todo), KEYS.indexOf(v)) + 1] : null;
  }
  function html(v) {
    const next = nextTab(v);
    const none = !S.recipe.scenes.length; // sans scène, rien à séquencer ni à mixer
    return KEYS.map((k) => {
      const on = k === v;
      return `<button class="ph-tab${on ? ' on' : ''}${k === next ? ' new' : ''}" data-act="step" data-v="${k}"${on ? ' aria-current="page"' : ''}${none && (k === 'parties' || k === 'mix') ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${NAMES[k]}</button>`;
    }).join('');
  }
  function paint(v) {
    const on = is(v);
    document.body.classList.toggle('ph-tabbed', on);
    box().hidden = !on;
    box().innerHTML = on ? html(v) : '';
  }

  /* ---------- La ligne ▶ ---------- */
  const mine = () => (ctx.play && ctx.play.id === DRAFT ? ctx.play : null);
  /** Une écoute de toute la chanson (pas une scène en boucle, ni le passage d'une scène à l'autre). */
  /** La scène de la liste que joue le bloc b (js/phonetrans.js). */
  const row = (p, b) => (p.proj ? SS.phoneTrans.rowOf(p.proj, b) : b);
  const whole = (p) => !!p && !p.scene && !p.passage;
  const canPlay = () => S.recipe.scenes.length > 0 && P.players(S.recipe).length > 0;

  function line(more = '') {
    const r = S.recipe;
    const on = !!mine();
    const blocks = r.scenes.map((id, i) => {
      const t = P.sceneType(id, r);
      return `<button data-act="from" data-i="${i}" style="--w:${P.barsOf(id, r) * P.repOf(r, i)};--sc:${t.color}" aria-label="Écouter à partir de ${esc(t.label)}"${canPlay() ? '' : ' disabled'}><i></i></button>`;
    }).join('');
    requestAnimationFrame(sync);
    return `<div class="ph-pl"><button class="ph-ic play${on ? ' on' : ''}" data-act="draft" aria-label="${on ? 'Arrêter' : 'Écouter la chanson'}"${canPlay() ? '' : ' disabled'}>${on ? '■' : '▶'}</button><div class="ph-blocks">${blocks}<b class="ph-head" hidden></b><span class="ph-calc" role="status"></span></div>${more}</div>`;
  }

  let raf = 0;
  function sync() {
    cancelAnimationFrame(raf);
    const el = document.querySelector('.ph-pl');
    if (!el || !S.recipe) return;
    const p = mine();
    const calc = p && p.calc != null;
    const list = [...el.querySelectorAll('[data-act="from"]')];
    list.forEach((b, i) => b.classList.toggle('on', !!p && !calc && (whole(p) ? i === row(p, p.block) : !!p.scene && S.recipe.scenes[i] === p.sec)));
    el.querySelector('.ph-calc').textContent = calc ? `Calcul… ${p.calc} %` : '';
    el.classList.toggle('wait', !!calc);
    const head = /** @type {HTMLElement} */ (el.querySelector('.ph-head'));
    const at = p && !calc && whole(p) && !p.live ? headAt(p, list) : null;
    head.hidden = at == null;
    if (at == null) return;
    head.style.transform = `translateX(${at}px)`;
    raf = requestAnimationFrame(sync);
  }
  /** Où en est la lecture, en pixels depuis le début de la ligne. */
  function headAt(p, list) {
    const ps = player().pos();
    const i = ps ? row(p, ps.block) : -1;
    const b = list[i];
    if (!b || !p.proj) return 0;
    const spb = SS.stepsPerBar(p.proj);
    let steps = 0; // longueur de la scène de la liste : un bloc, ou plusieurs quand une transition n'en touche qu'un bout
    let done = ps.step;
    p.proj.song.forEach((blk, k) => {
      if (row(p, k) !== i) return;
      const sc = p.proj.scenes.find((x) => x.id === blk.scene);
      const n = sc ? sc.bars * spb * blk.repeat : 0;
      steps += n;
      if (k < ps.block) done += n;
    });
    return b.offsetLeft + Math.max(0, Math.min(1, done / (steps || 1))) * b.offsetWidth;
  }

  return { NAMES, is, html, paint, line, sync };
};
