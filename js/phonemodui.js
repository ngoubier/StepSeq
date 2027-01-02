/*
 * Téléphone : la tonalité d'une scène, l'écran (onglet Song : bouton « Tonalité » d'une scène, pastille, feuille).
 *   SS.phoneModUi(ctx) → { badge, chords, open, choose, note, mode, back, prep, scope, closed }
 *     ctx : l'état et les fonctions de js/phone.js (S, $, closeSheet, render), passage (js/phonepassage.js)
 *   badge(i)      la pastille d'une scène qui n'est pas dans la tonalité de la chanson (« ↗ Ré majeur »)
 *   chords(i)     l'accord qui finit la scène quand elle prépare la suivante (« · A7 »)
 *   open(i)       la feuille de la scène n° i : ▶ (la fin de la scène d'avant puis elle), les choix, la portée
 *   choose(id)    un choix (SS.phoneMod.choices) ou « other » : les douze notes (note) et les quatre modes (mode) ; back()
 *   prep()        préparer l'arrivée, oui ou non ; scope(s) : cette fois, jusqu'à la fin, chaque Refrain
 * Les règles et les notes : js/phonemod.js. Utilisé par js/phone.js et js/phoneactions.js.
 * Test : node tests/e2e/phone-tonalite-scene.js.
 */
window.SS = window.SS || {};

SS.phoneModUi = (ctx) => {
  const K = SS.phoneMod;
  const P = SS.phoneSong;
  const { S, $, closeSheet, render, passage } = ctx;
  const TIP = 'La scène passe dans une autre tonalité : ses accords, sa mélodie et les notes écrites suivent. ▶ joue la fin de la scène d’avant puis celle-ci, en boucle. Relatif : les mêmes notes, un autre point de repos. Préparer l’arrivée : le dernier temps de la scène d’avant joue l’accord qui mène à la nouvelle tonalité. Pas et Jouer gardent la tonalité de la chanson.';
  /** La feuille ouverte : { i, rest, scope, other } ; rest : les tonalités des autres scènes. */
  let M = null;

  /* ---------- Dessins : la scène d'avant à gauche, celle-ci à droite ---------- */
  const box = (x, y, c) => `<rect class="${c}" x="${x}" y="${y}" width="27" height="8" rx="2"/>`;
  const DRAW = {
    base: box(4, 10, 's') + box(35, 10, 's'),
    demi: box(4, 14, 's') + box(35, 8, 'u'),
    ton: box(4, 17, 's') + box(35, 3, 'u'),
    rel: box(4, 10, 's') + box(35, 10, 'v'),
    par: `${box(4, 10, 's')}${box(35, 10, 'v')}<path class="d" d="M35 18L62 10V18Z"/>`,
    other: [13, 23, 33, 43, 53].map((x) => `<circle class="${x === 43 ? 'u' : 's'}" cx="${x}" cy="13" r="3.4"/>`).join(''),
  };
  const draw = (id) => `<svg viewBox="0 0 66 26" aria-hidden="true">${DRAW[id]}</svg>`;
  const label = (k) => P.keyLabel(k);
  const at = (i) => K.at(S.recipe, i);
  const five = (k) => P.chordName(k, 'V7');

  /* ---------- Onglet Song ---------- */
  function badge(i) {
    const k = at(i);
    return k.moved ? ` <em class="ph-sckey">${k.up > 0 && k.mode === S.recipe.mode ? '↗ ' : ''}${SS.esc(label(k))}</em>` : '';
  }
  function chords(i) {
    const to = K.prepares(S.recipe, i);
    return to ? ` · <em class="ph-k7">${SS.esc(five(to))}</em>` : '';
  }

  /* ---------- La feuille ---------- */
  const idOf = (k) => (K.choices(S.recipe).find((c) => c.up === k.up && c.mode === k.mode) || { id: 'other' }).id;
  function open(i) {
    closeSheet();
    S.scSel = null;
    const r = S.recipe;
    const t = P.sceneType(r.scenes[i], r);
    M = { i, rest: K.without(r, i), scope: K.scopeOf(r, i), other: false };
    const NAMES = { one: 'Cette fois', end: 'Jusqu’à la fin', all: `Chaque ${t.label}` };
    const can = K.scopes(r, i);
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet ph-trsheet ph-ksheet" role="dialog" aria-label="Tonalité de la scène"><h3>Tonalité : ${SS.esc(t.label)} </h3>
      ${passage.html(i - 1, 2, 4)}
      <div class="ph-kmain"><div class="ph-trg">${[...K.choices(r), { id: 'other', label: 'Autre…' }].map((c) => `<button data-act="kset" data-k="${c.id}">${draw(c.id)}<b>${c.label}</b><small></small></button>`).join('')}</div>
        <button class="ph-kprep" data-act="kprep" role="switch"><span>Préparer l’arrivée <small></small></span><i></i></button>
        ${can.length > 1 ? `<div class="ph-trlv">${can.map((s) => `<button data-act="kscope" data-s="${s}">${SS.esc(NAMES[s])}</button>`).join('')}</div>` : ''}
        <button class="ph-next" data-act="sheetno">Terminé</button></div>
      <div class="ph-kother" hidden><div class="ph-notes">${Array.from({ length: 12 }, (_, pc) => `<button data-act="knote" data-pc="${pc}">${P.tonicLabel(pc)}</button>`).join('')}</div>
        <div class="ph-seg ph-modes">${SS.phoneKey.MODES.map(([m, l]) => `<button data-act="kmode" data-m="${m}">${l}</button>`).join('')}</div>
        <div class="ph-keych"><span>${SS.esc(t.label)}</span><b></b></div>
        <button class="ph-next" data-act="kback">Choisir</button></div></div>`;
    el.querySelector('h3').appendChild(SS.helpTip(TIP, 'Tonalité'));
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    // sous chaque scène de la barre, sa tonalité
    el.querySelectorAll('.ph-trbar b').forEach((b) => b.appendChild(document.createElement('small')));
    document.body.appendChild(el);
    paint();
  }
  const mark = (sel, on) => document.querySelectorAll(sel).forEach((/** @type {HTMLElement} */ b) => {
    b.classList.toggle('on', on(b.dataset));
    b.setAttribute('aria-pressed', String(on(b.dataset)));
  });
  function paint() {
    const r = S.recipe;
    const { i } = M;
    const k = at(i);
    const bars = [...document.querySelectorAll('.ph-trbar b > small')];
    bars.forEach((x, n) => (x.textContent = label(at(i - (bars.length - 1 - n)))));
    $('.ph-kmain').hidden = M.other;
    $('.ph-kother').hidden = !M.other;
    const id = idOf(k);
    mark('.ph-ksheet .ph-trg button', (d) => d.k === id);
    K.choices(r).forEach((c) => ($(`.ph-ksheet [data-k="${c.id}"] small`).textContent = label({ tonic: (r.tonic + c.up + 12) % 12, mode: c.mode })));
    $('.ph-ksheet [data-k="other"] small').textContent = id === 'other' ? label(k) : '12 notes, 4 modes';
    mark('.ph-ksheet [data-act="kscope"]', (d) => d.s === M.scope);
    mark('.ph-ksheet [data-act="knote"]', (d) => +d.pc === k.tonic);
    mark('.ph-ksheet [data-act="kmode"]', (d) => d.m === k.mode);
    $('.ph-kother .ph-keych b').textContent = P.chordsOf(K.view(r, i), r.scenes[i]);
    const a = i > 0 ? at(i - 1) : k;
    const turns = k.moved && (a.tonic !== k.tonic || a.mode !== k.mode);
    const sw = /** @type {HTMLButtonElement} */ ($('.ph-kprep'));
    sw.disabled = !turns;
    sw.setAttribute('aria-checked', String(turns && k.prep));
    sw.querySelector('small').textContent = turns ? `${five(k)} juste avant` : '';
  }
  /** Pose { up, mode, prep } sur la portée ; la musique continue avec. */
  function put(x) {
    K.set(S.recipe, M.rest, M.i, M.scope, { ...at(M.i), ...x });
    paint();
    passage.again();
  }

  function choose(id) {
    if (!M) return;
    if (id === 'other') {
      M.other = true;
      return paint();
    }
    const c = K.choices(S.recipe).find((x) => x.id === id);
    const k = at(M.i);
    if (c && idOf(k) !== id) put({ up: c.up, mode: c.mode, prep: id === 'ton' || k.prep }); // un ton plus haut : préparé, comme sur l'ordinateur
  }
  const note = (pc) => M && put({ up: SS.phoneKey.normUp(pc - S.recipe.tonic) });
  const mode = (m) => M && put({ mode: m });
  function back() {
    if (!M) return;
    M.other = false;
    paint();
  }
  const prep = () => M && put({ prep: !at(M.i).prep });
  function scope(s) {
    if (!M || M.scope === s) return;
    M.scope = s;
    put({});
  }
  function closed() {
    if (!M) return;
    M = null;
    passage.closed();
    render();
  }

  return { badge, chords, open, choose, note, mode, back, prep, scope, closed };
};
