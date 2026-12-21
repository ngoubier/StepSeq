/*
 * Panneau « Pas enregistré » (ordinateur) : ouvert par l'indicateur de la barre du haut quand « Mes chansons » refuse
 * l'enregistrement (stockage plein). Enregistrer un fichier, Libérer de la place, Réessayer.
 * Panneau « Modifiée ailleurs » : la même chanson a été enregistrée par un autre onglet. Recharger, Garder celle-ci.
 * Expose SS.savePanel = { init, open, toggle, close, isOpen }. L'état vient de SS.autosave.failure() et elsewhere()
 * (js/store.js), qui ouvre ce second panneau et ferme le premier dès que l'enregistrement remarche ; les actions
 * sont données par js/main.js.
 */
window.SS = window.SS || {};

SS.savePanel = (() => {
  const $ = (q) => document.querySelector(q);
  let app = null; // { saveFile, freeSpace, retry, reload, keepMine }
  let el = null;
  let opener = null;

  function init(api) {
    app = api;
    document.addEventListener('pointerdown', (e) => {
      if (el && e.target instanceof Node && !el.contains(e.target) && !(opener && opener.contains(e.target))) close(false);
    });
    document.addEventListener('keydown', (e) => {
      if (!el || e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    }, true);
    window.addEventListener('resize', place);
  }

  /** Sous l'indicateur, sans sortir de la fenêtre. */
  function place() {
    if (!el || !opener) return;
    const r = opener.getBoundingClientRect();
    el.style.top = `${Math.round(r.bottom + 8)}px`;
    el.style.right = `${Math.max(8, Math.min(Math.round(window.innerWidth - r.right), window.innerWidth - el.offsetWidth - 8))}px`;
  }

  function button(cls, label, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ' + cls;
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  }

  /** auto: true quand le panneau s'ouvre tout seul : il ne prend pas le clavier à ce qu'on est en train de faire. */
  function open({ auto = false } = {}) {
    const e = SS.autosave.elsewhere();
    const f = e ? null : SS.autosave.failure();
    if (!e && !f) return;
    close(false);
    opener = $('#saveStatus');
    el = document.createElement('div');
    const first = e ? fillElsewhere(e) : fillFailure(f);
    document.body.append(el);
    if (opener) opener.setAttribute('aria-expanded', 'true');
    place();
    if (!auto) first.focus();
  }

  /** Titre et phrase du panneau ; rend la phrase. */
  function head(cls, title) {
    el.className = 'save-pop ' + cls;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', title);
    const t = document.createElement('b');
    t.textContent = title;
    const why = document.createElement('p');
    el.append(t, why);
    return why;
  }

  /** Enregistrée par un autre onglet ; rend le bouton principal. */
  function fillElsewhere(e) {
    const why = head('elsewhere', 'Modifiée dans un autre onglet');
    why.textContent = `Enregistrée là-bas à ${e.at}.${e.pending ? ' Tes derniers changements ici ne sont pas enregistrés.' : ''} `;
    why.append(SS.helpTip('Recharger prend la version de l’autre onglet. Garder celle-ci la remplace par ce que tu vois ici. La version écartée reste dans Mes chansons, sous Versions.', 'Quelle version garder ?'));
    const again = button('btn-accent', 'Recharger', () => (close(), app.reload()));
    const row = document.createElement('div');
    row.className = 'save-pop-row';
    row.append(button('', 'Garder celle-ci', () => (close(), app.keepMine())));
    el.append(again, row);
    return again;
  }

  /** Enregistrement refusé ; rend le bouton principal. */
  function fillFailure(f) {
    const why = head('', 'Pas enregistré');
    why.textContent = f.full ? 'Stockage du navigateur plein.' : 'Le navigateur a refusé l’enregistrement.';
    if (f.last) why.textContent += ` Dernier enregistrement à ${f.last}.`;
    const row = document.createElement('div');
    row.className = 'save-pop-row';
    if (f.full) row.append(button('', 'Libérer de la place', () => (close(), app.freeSpace())));
    const again = button('', 'Réessayer', async () => {
      again.disabled = true;
      await app.retry(); // réussi : js/store.js ferme le panneau
      again.disabled = false;
    });
    row.append(again);
    const file = button('btn-accent', 'Enregistrer un fichier', () => (close(), app.saveFile()));
    el.append(file, row);
    return file;
  }

  function close(refocus = true) {
    if (!el) return;
    const had = refocus && el.contains(document.activeElement);
    el.remove();
    el = null;
    if (opener) {
      opener.removeAttribute('aria-expanded');
      if (had) opener.focus();
    }
  }

  return { init, open, toggle: () => (el ? close() : open()), close, isOpen: () => !!el };
})();
