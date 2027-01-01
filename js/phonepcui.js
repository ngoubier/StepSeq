/*
 * Téléphone : ce qui vient de l'ordinateur, à l'écran (js/phonepc.js). L'icône d'écran bleue dit « fait sur l'ordinateur ».
 *   SS.phonePcUi.icon(libellé)          → l'icône (SVG) ; sans libellé : décorative
 *   SS.phonePcUi.roll(points, classe)   → le petit dessin des notes d'une partie (SS.phonePc.points)
 *   SS.phonePcUi.cell(points)           → l'intérieur d'une case de l'onglet Scènes
 *   SS.phonePcUi.card(r, mu, sc)        → la carte « De l'ordinateur » en tête des Motifs, '' s'il n'y a pas de partie
 *   SS.phonePcUi.ICONS                  → dessins des musiciens que le téléphone ne sait pas écrire, par rôle de l'assistant
 * Utilisé par js/phone.js. Styles : css/phone.css.
 */
window.SS = window.SS || {};
SS.phonePcUi = (() => {
  const icon = (label = '') => `<svg class="ph-pcico" viewBox="0 0 24 24" ${label ? `role="img" aria-label="${SS.esc(label)}"` : 'aria-hidden="true"'}><rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M9 20.5h6M12 16.5v4"/></svg>`;
  /** Les notes en traits : x et largeur en temps, le grave en bas. */
  const roll = (points, cls) => `<svg class="${cls}" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d="${points.map(([x, w, y]) => `M${+(x * 100).toFixed(1)} ${+(2.5 + y * 25).toFixed(1)}h${+Math.max(1.2, w * 100 - 0.6).toFixed(1)}`).join('')}"/></svg>`;
  const cell = (points) => icon() + roll(points, 'ph-pcmini');
  function card(r, mu, sc) {
    const id = SS.phonePc.cellOf(r, mu, sc);
    if (!id) return '';
    const on = SS.phoneSong.partLabel(r, mu, sc).pc === true;
    return `<button class="ph-mo ph-pcmo${on ? ' on' : ''}" data-act="motif" data-id="${SS.esc(id)}" aria-pressed="${on}">${roll(SS.phonePc.points(r, mu, sc), 'ph-pcroll')}<span class="t">De l’ordinateur</span>${icon()}</button>`;
  }
  const ICONS = {
    strings: '<path d="M21 3l8 8M24 6L11 19M13 11c-3-2-6 0-6 3-3 0-5 3-4 6 1 4 5 8 9 9 3 1 6-1 6-4 3 0 5-3 3-6"/>',
    arp: '<path d="M4 25h5v-6h5v-6h5V7h5v6h5"/>',
    perc: '<circle cx="11" cy="14" r="8"/><path d="M6 20l-2 9M16 20l2 9M21 9l8-4M21 14h9"/>',
    fx: '<path d="M3 26C12 26 20 20 28 5M22 6l6-1 1 6"/>',
    vox: '<rect x="11" y="3" width="10" height="16" rx="5"/><path d="M6 15c0 12 20 12 20 0M16 24v5"/>',
    other: '<path d="M12 24V6l14-3v17"/><circle cx="8" cy="24" r="4"/><circle cx="22" cy="20" r="4"/>',
  };
  return { icon, roll, cell, card, ICONS };
})();
