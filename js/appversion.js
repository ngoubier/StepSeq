/*
 * Numéro de version de l'application, affiché en petit (menu principal de l'ordinateur, bas de l'accueil du
 * téléphone) pour savoir si la version ouverte, ou installée sur le téléphone, est la dernière.
 * Pas de fichier à tenir à jour (il créerait un conflit à chaque PR) : la version se lit dans la page elle-même.
 *   - code : empreinte courte des numéros `?v=` de tous les scripts et feuilles de style de la page
 *     (tools/versions.js les change dès qu'un fichier change) : deux pages au même code ont le même programme ;
 *   - date : date de mise en ligne de la page (document.lastModified, envoyée par le serveur).
 * Expose SS.appVersion : { code(refs), date(text), label(doc) } ; code et date sont purs (tests/appversion.test.js).
 * Utilisé par js/main.js (menu principal) et js/phone.js (accueil).
 */
(function () {
  window.SS = window.SS || {};

  /** Empreinte (6 caractères) d'une liste d'adresses `js/x.js?v=…` ; l'ordre ne compte pas. */
  function code(refs) {
    const list = refs.map((r) => String(r).replace(/^.*?((?:js|css)\/)/, '$1')).filter((r) => /\?v=/.test(r)).sort();
    let h = 0x811c9dc5; // FNV-1a 32 bits
    for (const ch of list.join('|')) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return list.length ? h.toString(36).padStart(7, '0').slice(-6) : '';
  }

  /** « 19/12/2026 17:40 » à partir de document.lastModified (« 12/19/2026 17:40:05 »), '' si illisible. */
  function date(text) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/.exec(text || '');
    return m ? `${m[2]}/${m[1]}/${m[3]} ${m[4]}:${m[5]}` : '';
  }

  /** Texte affiché : « Version 19/12/2026 17:40 · k3x9qa ». */
  function label(doc = document) {
    const refs = [...doc.querySelectorAll('script[src], link[rel="stylesheet"][href]')].map((el) => el.getAttribute('src') || el.getAttribute('href'));
    return ['Version', date(doc.lastModified), code(refs)].filter(Boolean).join(' ').replace(/(\d{2}:\d{2}) /, '$1 · ');
  }

  SS.appVersion = { code, date, label };
})();
