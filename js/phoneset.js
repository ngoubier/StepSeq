/*
 * Téléphone : les réglages de Pas et de Jouer sur une seule ligne, pour laisser la place aux cases et aux pads.
 *   SS.phoneSet(ctx) → { wide, tile, info, choices, box, pages, line, shut }
 *     ctx : l'état de js/phone.js (S)
 *   tile(k, nom, valeur)   une tuile : son nom et sa valeur ; la toucher ouvre ses choix en dessous (S.setOpen)
 *   info(nom, html)        une case qui montre sans se toucher (l'accord en cours)
 *   choices(act, liste, courant)   les boutons d'un panneau
 *   box(tuiles, panneaux, suite)   la ligne, et le panneau ouvert ; suite : à droite d'une tuile seule (pages, repère)
 *   pages(p)               Pas : les pages de la piste (une mesure : « Temps 1 – 2 », plusieurs : une case par mesure)
 *   line(p)                Jouer : un fin repère qui suit la lecture
 *   wide()                 téléphone couché : Pas montre la mesure entière (css/phone.css, même condition)
 *   shut()                 ferme le panneau sans redessiner l'écran (le pad sous le doigt reste le même)
 *   SS.phoneSet.beats(i0, n, mark) → « Temps 1 – 2 » pour n pas à partir de i0 (fonction pure)
 * Utilisé par js/phone.js. Test : tests/phoneset.test.js, node tests/e2e/phone-pas-jouer.js.
 */
window.SS = window.SS || {};

SS.phoneSet = (ctx) => {
  const { S } = ctx;
  const esc = SS.esc;
  const mq = window.matchMedia('(max-height: 480px) and (orientation: landscape)');
  const wide = () => mq.matches;

  /** cls : on (ambre : réglé), act : une action directe au lieu d'un panneau, more : ajout (jauge de Pencher). */
  function tile(k, name, value, { cls = '', act = '', svg = '', more = '' } = {}) {
    const open = !act && S.setOpen === k;
    return `<button class="ph-set ${cls}${open ? ' open' : ''}" data-act="${act || 'setopen'}" data-k="${k}"${act ? '' : ` aria-expanded="${open}"`}><small>${esc(name)}</small>${svg || `<b>${esc(value)}</b>`}${more}</button>`;
  }
  const info = (name, html) => `<div class="ph-set info"><small>${esc(name)}</small>${html}</div>`;
  const choices = (act, list, cur) => `<div class="ph-setopts" style="--n:${list.length > 5 ? Math.ceil(list.length / 2) : list.length}">${list.map(([k, l]) => `<button data-act="${act}" data-k="${k}" data-n="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${esc(l)}</button>`).join('')}</div>`;

  function box(tiles, panels, rest = '') {
    const list = tiles.filter(Boolean);
    const pop = S.setOpen && panels[S.setOpen] ? `<div class="ph-setpop">${panels[S.setOpen]()}</div>` : '';
    return `<div class="ph-setbox"><div class="ph-sets${rest ? ' rest' : ''}" style="--n:${list.length}">${list.join('')}${rest}</div>${pop}</div>`;
  }

  /**
   * p : { n mesures, pp pages par mesure, len(k) pas de la page k, from(k) son premier pas, has(k) a des notes, cur la page
   * ouverte, mark(i) le repère du pas i, follow bouton Suivre, note texte quand il n'y a qu'une page }.
   */
  function pages(p) {
    const total = p.n * p.pp;
    const follow = p.follow ? '<button class="ph-follow" data-act="follow">● Suivre</button>' : '';
    if (total === 1) return `<span class="ph-setnote">${esc(p.note)}</span>`;
    const btn = (k, txt = '') => `<button data-act="page" data-p="${k}" data-half="${k}" class="${p.has(k) ? 'has' : ''}${p.cur === k ? ' on' : ''}" aria-label="Mesure ${Math.floor(k / p.pp) + 1}, ${SS.phoneSet.beats(p.from(k), p.len(k), p.mark).toLowerCase()}">${txt}</button>`;
    const cols = Array.from({ length: p.pp }, (_, j) => `minmax(0,${p.len(j)}fr)`).join(' ');
    if (p.n === 1) return `<div class="ph-pgs" style="grid-template-columns:${cols}">${Array.from({ length: p.pp }, (_, k) => btn(k, SS.phoneSet.beats(p.from(k), p.len(k), p.mark))).join('')}</div>${follow}`;
    const bars = Array.from({ length: p.n }, (_, b) => `<span class="ph-mbar" style="--pp:${cols}"><b>${b + 1}</b>${Array.from({ length: p.pp }, (_, j) => btn(p.pp * b + j)).join('')}</span>`).join('');
    return `<div class="ph-map" style="--n:${p.n <= 4 || wide() ? Math.min(p.n, 8) : p.n <= 8 ? 4 : 8}">${bars}</div>${follow}`;
  }
  const line = (p) => `<div class="ph-line">${Array.from({ length: p.n * p.pp }, (_, k) => `<i data-half="${k}"></i>`).join('')}</div>`;

  function shut() {
    if (!S.setOpen) return;
    S.setOpen = null;
    document.querySelectorAll('.ph-setpop').forEach((x) => x.remove());
    document.querySelectorAll('.ph-set.open').forEach((x) => {
      x.classList.remove('open');
      x.setAttribute('aria-expanded', 'false');
    });
  }
  // toucher ailleurs ferme le panneau ; un pad touché sonne quand même
  document.addEventListener('pointerdown', (e) => S.setOpen && !/** @type {Element} */ (e.target).closest('.ph-setbox, .ph-veil') && shut());
  mq.addEventListener('change', () => ctx.turned());

  return { wide, tile, info, choices, box, pages, line, shut };
};

SS.phoneSet.beats = (i0, n, mark) => {
  const nums = [];
  let b = 0;
  for (let j = 0; j < i0 + n; j++) {
    if (!mark(j).beat) continue;
    b++;
    if (j >= i0) nums.push(b);
  }
  return nums.length > 1 ? `Temps ${nums[0]} – ${nums[nums.length - 1]}` : `Temps ${nums[0] || b}`;
};
