/*
 * Écran allumé pendant l'écoute (telephone.html) : demande au téléphone de ne pas éteindre l'écran tant qu'une
 * chanson joue (Screen Wake Lock). Le téléphone rend la main quand la page passe en arrière-plan : on la redemande au
 * retour si l'écoute continue. Sans Wake Lock (vieux navigateur), rien ne change.
 */
(function () {
  const SS = (window.SS = window.SS || {});
  let want = false;
  let lock = null;
  let asking = false;
  let again = false; // la page est revenue pendant une demande : redemander si elle échoue

  async function grab() {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (asking) return void (again = true);
    if (!want || lock || !nav || !nav.wakeLock) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    asking = true;
    again = false;
    try {
      const l = await nav.wakeLock.request('screen');
      if (!want) l.release().catch(() => {});
      else {
        lock = l;
        l.addEventListener('release', () => lock === l && (lock = null));
      }
    } catch (e) {
      // refusé (économie d'énergie, page cachée) : l'écran s'éteindra comme d'habitude
    } finally {
      asking = false;
    }
    if (again) return grab();
  }

  /** hold(true) pendant l'écoute, hold(false) à l'arrêt. */
  function hold(on) {
    want = !!on;
    if (want) return grab();
    if (lock) {
      const l = lock;
      lock = null;
      l.release().catch(() => {});
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', grab);

  SS.phoneWake = { hold, held: () => !!lock };
})();
