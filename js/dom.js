/*
 * Petits outils pour écrire dans la page, communs à toutes les fenêtres. À prendre ici plutôt que de les recopier.
 *   SS.esc(texte)                          → texte sans danger dans du HTML (contenu ou attribut entre guillemets)
 *   SS.h(balise, { attributs }, …enfants)  → élément ; attributs null ou false ignorés, true = attribut sans valeur
 *   SS.hc(balise, classe, { attributs }, …enfants) → pareil, classe d'abord ; true et false écrits « true » / « false »
 *   SS.whenText(date)                      → « à l’instant », « il y a 5 min », « hier à 21:04 » (Mes chansons, Versions)
 * Attributs particuliers : class, style (texte), html, text, on<événement> (fonction).
 * Utilisé par presque toutes les fenêtres (toutes les pages) : chargé en premier.
 */
window.SS = window.SS || {};
(() => {
  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  SS.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

  SS.h = (tag, attrs, ...kids) => {
    const e = /** @type {any} */ (document.createElement(tag));
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'value' && tag === 'textarea') e.value = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
    return e;
  };

  SS.hc = (tag, cls, attrs, ...kids) => {
    const out = { class: cls || null };
    for (const [k, v] of Object.entries(attrs || {})) out[k] = typeof v === 'boolean' ? String(v) : v;
    return SS.h(tag, out, ...kids);
  };

  /** « à l'instant », « il y a 5 min », « hier à 21:04 », « 3 nov. à 10:12 » */
  SS.whenText = (t) => {
    const d = Date.now() - t;
    if (d < 60e3) return 'à l’instant';
    if (d < 3600e3) return `il y a ${Math.floor(d / 60e3)} min`;
    const date = new Date(t);
    const hm = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const today = new Date();
    const yest = new Date(Date.now() - 864e5);
    if (date.toDateString() === today.toDateString()) return `aujourd’hui à ${hm}`;
    if (date.toDateString() === yest.toDateString()) return `hier à ${hm}`;
    return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' })} à ${hm}`;
  };
})();
