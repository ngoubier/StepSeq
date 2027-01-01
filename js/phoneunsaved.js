/*
 * Chansons du téléphone que « Mes chansons » n'a pas pu enregistrer (stockage plein) : gardées à part, pour les
 * reprendre après avoir libéré de la place, même si la page est rechargée. Sans DOM ; utilisé par js/phone.js.
 *
 * Une chanson en attente : { id, title, recipe, editId, entry, view, mix } (créée pas à pas) ou
 * { id, title, looper: projet } (Looper). pend : pas refusée, seulement pas encore écrite (js/phonesave.js l'écrit peu
 * après chaque geste, ou au démarrage si la page a été fermée entre-temps) ; l'accueil ne la montre pas. Expose SS.phoneUnsaved = { list, get, keep, drop, why }.
 */
window.SS = window.SS || {};

SS.phoneUnsaved = (() => {
  const KEY = 'stepseq.phone.unsaved';
  let items = null; // en mémoire d'abord : la copie locale peut être refusée elle aussi

  function list() {
    if (items) return items;
    try {
      const a = JSON.parse(localStorage.getItem(KEY) || '[]');
      items = Array.isArray(a) ? a.filter((x) => x && typeof x.id === 'string' && (x.recipe || x.looper)) : [];
    } catch (e) {
      items = [];
    }
    return items;
  }
  function write() {
    try {
      if (list().length) localStorage.setItem(KEY, JSON.stringify(items));
      else localStorage.removeItem(KEY);
    } catch (e) {
      /* stockage plein ici aussi : la chanson reste en mémoire tant que la page est ouverte */
    }
  }

  const get = (id) => list().find((x) => x.id === id) || null;
  /** Garde une chanson (ou remplace la sienne). La copie est à part : la suite du travail ne la change pas. */
  function keep(item) {
    const copy = JSON.parse(JSON.stringify(item));
    const i = list().findIndex((x) => x.id === item.id);
    if (i < 0) items.push(copy);
    else items[i] = copy;
    write();
  }
  /** Retire une chanson (enregistrée ou abandonnée) et la rend. */
  function drop(id) {
    const it = get(id);
    if (!it) return null;
    items = items.filter((x) => x !== it);
    write();
    return it;
  }
  /** La raison d'un échec, en quelques mots. */
  const why = (e) => (SS.store.isFull(e) ? 'Stockage du téléphone plein' : 'Le navigateur a refusé l’enregistrement');

  return { list, get, keep, drop, why };
})();
