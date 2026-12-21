/*
 * Panneau « Pas enregistré » (ordinateur) : ouvert par l'indicateur de la barre du haut quand « Mes chansons » refuse
 * l'enregistrement (stockage plein). Enregistrer un fichier, Libérer de la place, Réessayer.
 * Expose SS.savePanel = { init, toggle, close, isOpen }. L'état vient de SS.autosave.failure() (js/store.js), qui ferme
 * le panneau dès que l'enregistrement remarche ; les actions sont données par js/main.js.
 */
window.SS = window.SS || {};

SS.savePanel = (() => {
  const $ = (q) => document.querySelector(q);
  let app = null; // { saveFile, freeSpace, retry }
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

  function open() {
    const f = SS.autosave.failure();
    if (!f) return;
    opener = $('#saveStatus');
    el = document.createElement('div');
    el.className = 'save-pop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Pas enregistré');
    const t = document.createElement('b');
    t.textContent = 'Pas enregistré';
    const why = document.createElement('p');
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
    el.append(t, why, file, row);
    document.body.append(el);
    if (opener) opener.setAttribute('aria-expanded', 'true');
    place();
    file.focus();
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

  return { init, toggle: () => (el ? close() : open()), close, isOpen: () => !!el };
})();
