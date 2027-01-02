/*
 * Annuler / Rétablir de la page téléphone (js/phone.js), sans DOM.
 *
 * L'historique garde des instantanés de la recette (JSON) : après chaque geste, `mark` compare la recette à celle du
 * point précédent ; si elle a changé, l'état d'avant devient une étape (avec un libellé : « Tempo 96 → 104 »,
 * « Effacer · Batterie · Couplet »…). Ainsi tout ce qui change la chanson s'annule, sans rien prévoir pour chaque
 * bouton ; ce qui ne la change pas (écoute, M et S, écrans) ne laisse pas de trace.
 *
 *   create(recipe, names)   un historique vide pour la chanson ouverte ; names = { mu(id, r), sc(id, r), key(r) }
 *   mark(h, recipe, info)   point d'arrêt : info = { label, merge, group, cell } (tout est facultatif)
 *   undo(h) / redo(h)       { recipe, entry } ou null
 *   jump(h, n)              n étapes en arrière (n > 0) ou en avant (n < 0) : la dernière { recipe, entry } ou null
 *   rows(h)                 l'historique à montrer, du plus récent au plus ancien (pas posés à la suite regroupés)
 */
(() => {
  const MAX = 100; // étapes gardées
  const MERGE_MS = 2000; // gestes « merge » à la suite (tempo − ＋, Taper, répétitions…) : une seule étape
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const noNames = { mu: (id) => id, sc: (id) => id, key: () => '' };

  function create(r, names = noNames) {
    return { undo: [], redo: [], cur: r ? JSON.stringify(r) : null, names: { ...noNames, ...names } };
  }

  /** Les cases (type de scène, musicien) dont la partie a changé entre a et b. */
  function cellsChanged(a, b) {
    const out = [];
    ['parts', 'edits', 'flanger', 'arp'].forEach((k) => {
      const A = a[k] || {};
      const B = b[k] || {};
      new Set([...Object.keys(A), ...Object.keys(B)]).forEach((sc) => {
        const x = A[sc] || {};
        const y = B[sc] || {};
        new Set([...Object.keys(x), ...Object.keys(y)]).forEach((mu) => {
          if (!same(x[mu], y[mu]) && !out.some((c) => c.sc === sc && c.mu === mu)) out.push({ sc, mu });
        });
      });
    });
    return out;
  }

  /** Libellé d'une étape : ce qui a changé entre la recette a (avant) et b (après). */
  function describe(a, b, info, names) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k]));
    const cells = cellsChanged(a, b);
    const mus = [...new Set(cells.map((c) => c.mu))];
    const scs = [...new Set(cells.map((c) => c.sc))];
    let label = 'Modification';
    let sub = '';
    let mu = mus.length === 1 ? mus[0] : null;
    if (cells.length === 1) sub = `${names.mu(mu, b)} · ${names.sc(scs[0], b)}`;
    else if (mus.length === 1 && cells.length) sub = `${names.mu(mu, b)} · ${scs.length} scènes`;
    else if (scs.length === 1 && cells.length) sub = names.sc(scs[0], b);
    const only = (...ks) => keys.length && keys.every((k) => ks.includes(k));
    if (only('tempo')) label = `Tempo ${a.tempo} → ${b.tempo}`;
    else if (keys.some((k) => k === 'tonic' || k === 'mode') && only('tonic', 'mode', 'up', 'edits', 'chordMode')) {
      label = `Tonalité : ${names.key(b)}`;
      sub = ''; // les notes écrites ont suivi
      mu = null;
    }
    else if (keys.includes('meter')) label = `Mesure ${b.meter || '4/4'}`;
    else if (keys.includes('style')) label = 'Style';
    else if (keys.includes('mus')) {
      const A = a.mus || {};
      const B = b.mus || {};
      const ids = Object.keys({ ...A, ...B }).filter((id) => !same(A[id], B[id]));
      const id = ids.length === 1 ? ids[0] : null;
      const on = (x, i) => !!(x[i] && x[i].on);
      if (id && on(A, id) !== on(B, id)) label = on(B, id) ? 'Musicien ajouté' : 'Musicien retiré';
      else if (id && (A[id] || {}).name !== (B[id] || {}).name) label = 'Musicien renommé';
      else if (id && ((A[id] || {}).pick !== (B[id] || {}).pick || (A[id] || {}).tok !== (B[id] || {}).tok)) label = 'Son';
      else if (id && !same((A[id] || {}).shape, (B[id] || {}).shape)) label = 'Réglages du son';
      else label = 'Réglage du musicien';
      if (id) {
        mu = id;
        sub = names.mu(id, on(B, id) ? b : a);
      }
    } else if (keys.some((k) => ['scenes', 'reps', 'bars', 'types'].includes(k))) label = 'Scènes';
    else if (keys.some((k) => k === 'chords' || k === 'chordLen')) label = 'Accords';
    else if (only('trans')) label = 'Transitions';
    else if (only('keys')) label = 'Tonalité d’une scène';
    else if (only('lyrics')) label = 'Paroles';
    else if (only('mixer')) label = 'Mixeur';
    else if (only('finish')) label = 'Finition du son';
    else if (cells.length) label = 'Partie';
    if (info.label) label = info.label;
    return { label, sub, mu };
  }

  /** Point d'arrêt après un geste ; vrai si une étape a été ajoutée (ou prolongée). */
  function mark(h, r, info = {}) {
    if (!r) {
      h.undo = [];
      h.redo = [];
      h.cur = null;
      return false;
    }
    const now = JSON.stringify(r);
    if (h.cur === null) {
      h.cur = now;
      return false;
    }
    if (now === h.cur) return false;
    const at = info.at != null ? info.at : Date.now();
    const top = h.undo[h.undo.length - 1];
    const merge = !!(info.merge && top && !h.redo.length && top.merge === info.merge && at - top.at < MERGE_MS); // pas juste après un ↶
    const before = merge ? top.before : h.cur;
    const d = describe(JSON.parse(before), r, info, h.names);
    const entry = { before, label: d.label, sub: d.sub, mu: d.mu, at, merge: info.merge || null, group: info.group || null, cell: info.cell || null };
    if (merge && now === top.before) h.undo.pop(); // revenu au point de départ (− puis ＋) : plus rien à annuler
    else if (merge) h.undo[h.undo.length - 1] = entry;
    else {
      h.undo.push(entry);
      if (h.undo.length > MAX) h.undo.shift();
    }
    h.redo = [];
    h.cur = now;
    return true;
  }

  function undo(h) {
    const e = h.undo.pop();
    if (!e) return null;
    h.redo.push({ ...e, after: h.cur });
    h.cur = e.before;
    return { recipe: JSON.parse(e.before), entry: e };
  }
  function redo(h) {
    const e = h.redo.pop();
    if (!e) return null;
    const { after, ...rest } = e;
    h.undo.push(rest);
    h.cur = after;
    return { recipe: JSON.parse(after), entry: e };
  }
  function jump(h, n) {
    let last = null;
    for (let k = 0; k < Math.abs(n); k++) last = (n > 0 ? undo(h) : redo(h)) || last;
    return last;
  }

  /**
   * Lignes de l'historique, la plus récente d'abord : { label, sub, mu, at, n (gestes regroupés), state ('future' :
   * peut être rétablie, 'now' : l'état actuel, 'past'), steps (à passer à jump pour revenir juste après cette ligne) }.
   * Les pas posés à la suite sur la même partie (group) font une seule ligne.
   */
  function rows(h) {
    const out = [];
    const push = (e, state, steps) => {
      const prev = out[out.length - 1];
      if (prev && e.group && prev.group === e.group && prev.sub === e.sub && (prev.state === state || (prev.state === 'now' && state === 'past'))) {
        prev.n += 1; // la ligne ramène juste après le geste le plus récent du groupe (le premier vu)
        return;
      }
      out.push({ label: e.label, sub: e.sub, mu: e.mu, at: e.at, group: e.group, n: 1, state, steps });
    };
    // à rétablir : du plus lointain (fond de redo) au plus proche
    h.redo.forEach((e, j) => push(e, 'future', -(h.redo.length - j)));
    for (let i = h.undo.length - 1; i >= 0; i--) push(h.undo[i], i === h.undo.length - 1 ? 'now' : 'past', h.undo.length - 1 - i);
    return out;
  }

  SS.phoneHist = { create, mark, undo, redo, jump, rows, describe, MAX };
})();
