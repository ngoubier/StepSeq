/*
 * Téléphone : l'écran Motifs de l'Arpège (js/phonearp.js) : vitesse, octaves, et les motifs en tuiles dessinées.
 *   SS.phoneArpUi = { set(recette, piste, scène), tiles(ids, choisi), all(recette, choisi) } → HTML
 *   set     la carte Vitesse (data-act="arprate") et Octaves (data-act="arpoct")
 *   tiles   des motifs en tuiles (data-act="motif") ; all : tous ceux de la mesure, par famille
 * Utilisé par js/phone.js (motifsHtml). Test : node tests/e2e/phone-arpege.js.
 */
window.SS = window.SS || {};

SS.phoneArpUi = (() => {
  const A = () => SS.phoneArp;
  const esc = SS.esc;
  const seg = (act, label, list, cur) => `<div class="ph-seg" role="group" aria-label="${label}">${list.map(([v, l]) => `<button data-act="${act}" data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;

  function set(r, mu, sc) {
    const P = SS.phoneSong;
    const o = P.arpOf(r, mu, sc);
    return `<div class="ph-arpset"><span id="phArpRate">Vitesse</span>${seg('arprate', 'Vitesse', A().ratesOf(P.meterOf(r)), o.rate)}<span>Octaves</span>${seg('arpoct', 'Octaves', A().OCTS.map((n) => [n, String(n)]), o.oct)}</div>`;
  }
  const tiles = (ids, cur) => `<div class="ph-arps">${ids.map((id) => `<button class="ph-arpt${id === cur ? ' on' : ''}" data-act="motif" data-id="${esc(id)}" aria-pressed="${id === cur}">${A().svg(id)}<span>${esc(A().name(id))}</span></button>`).join('')}</div>`;
  const all = (r, cur) => A().cats(SS.phoneSong.meterOf(r)).map((c) => `<div class="ph-lbl">${esc(c.label)}</div>${tiles(c.ids, cur)}`).join('');

  return { set, tiles, all };
})();
