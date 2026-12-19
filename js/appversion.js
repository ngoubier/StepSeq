/*
 * Numéro de version de l'application, affiché en petit (menu principal de l'ordinateur, bas de l'accueil du
 * téléphone), et message « Nouvelle version » quand une version plus récente est en ligne.
 *   - version : SS_VERSION de js/version.js (MAJEUR.MINEUR.CORRECTIF), augmentée à chaque fusion dans master par
 *     .github/workflows/version.yml (tools/version-bump.js) ;
 *   - date : date de mise en ligne de la page (document.lastModified, envoyée par le serveur).
 * Au retour sur la page (autre application, autre onglet) et toutes les 10 minutes, js/version.js est relu sans
 * cache : si le numéro a changé, une barre « Nouvelle version x.y.z · Recharger » apparaît en bas ; la toucher
 * recharge la page (rien ne se recharge tout seul : une chanson en cours n'est jamais perdue).
 * Expose SS.appVersion : { current(), date(text), label(doc), parse(text), newer(a, b), check() } ; date, parse et
 * newer sont purs (tests/appversion.test.js). Utilisé par js/main.js (menu principal) et js/phone.js (accueil).
 */
(function () {
  window.SS = window.SS || {};
  const current = () => String(window.SS_VERSION || '');

  /** « 19/12/2026 » à partir de document.lastModified (« 12/19/2026 17:40:05 »), '' si illisible. */
  function date(text) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(text || '');
    return m ? `${m[2]}/${m[1]}/${m[3]}` : '';
  }

  /** Texte affiché : « Version 1.4.2 · 19/12/2026 ». */
  function label(doc = document) {
    return ['Version ' + (current() || '?'), date(doc.lastModified)].filter(Boolean).join(' · ');
  }

  /** Numéro lu dans le texte de js/version.js, '' si absent. */
  const parse = (text) => {
    const m = /SS_VERSION\s*=\s*'(\d+\.\d+\.\d+)'/.exec(text || '');
    return m ? m[1] : '';
  };
  /** Vrai si la version `b` est plus récente que `a`. */
  function newer(a, b) {
    const x = String(a).split('.').map(Number);
    const y = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((y[i] || 0) !== (x[i] || 0)) return (y[i] || 0) > (x[i] || 0);
    return false;
  }

  let shown = false;
  let lastCheck = 0;
  /** Relit js/version.js en ligne ; affiche la barre si une version plus récente existe. */
  async function check() {
    if (shown || !current() || typeof fetch === 'undefined') return;
    lastCheck = Date.now();
    try {
      const r = await fetch('js/version.js?t=' + Date.now(), { cache: 'no-store' });
      const v = r.ok ? parse(await r.text()) : '';
      if (v && newer(current(), v)) show(v);
    } catch (e) {
      /* hors ligne : on réessaiera au prochain retour */
    }
  }
  function show(v) {
    shown = true;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'app-update';
    b.innerHTML = `Nouvelle version ${v}<b>Recharger</b>`;
    b.addEventListener('click', () => location.reload());
    document.body.appendChild(b);
  }

  if (typeof document !== 'undefined' && document.addEventListener && typeof location !== 'undefined' && /^https?:/.test(location.protocol)) {
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && Date.now() - lastCheck > 30000 && check());
    setInterval(() => document.visibilityState === 'visible' && check(), 10 * 60 * 1000);
    window.addEventListener('load', () => setTimeout(check, 5000));
  }

  window.SS.appVersion = { current, date, label, parse, newer, check };
})();
