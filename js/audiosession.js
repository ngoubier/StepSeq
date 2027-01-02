/*
 * iPhone et iPad : StepSeq sonne aussi quand l'appareil est en mode silencieux, comme une application de musique.
 *   SS.audioSession.start(nav)          dit au navigateur que la page joue de la musique (Audio Session API, Safari d'iOS 17
 *                                       et suivants ; ailleurs, rien ne change) ; appelé au chargement de ce fichier
 *   SS.audioSession.mic(constraints)    comme navigator.mediaDevices.getUserMedia : la page « joue et enregistre » tant
 *                                       qu'un micro est ouvert, puis revient à « joue » quand toutes ses pistes sont arrêtées
 * Toute prise de son passe par mic() : ouvrir le micro pendant que la page se dit « joue » seulement peut être refusé.
 * Utilisé par js/sampler.js, js/looperpanel.js, js/micin.js. Test : tests/audiosession.test.js.
 */
window.SS = window.SS || {};

SS.audioSession = (() => {
  let session = null;
  let open = 0; // micros ouverts
  const say = (type) => {
    try {
      if (session) session.type = type;
    } catch (e) {
      /* type inconnu de ce navigateur : il garde son choix */
    }
  };
  /** @param {any} nav */
  function start(nav) {
    session = (nav && nav.audioSession) || null;
    open = 0;
    say('playback');
  }
  const closed = () => {
    open = Math.max(0, open - 1);
    if (!open) say('playback');
  };
  /** @param {MediaStreamConstraints} constraints */
  async function mic(constraints) {
    open++;
    say('play-and-record');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (e) {
      closed();
      throw e;
    }
    const live = new Set(stream.getTracks());
    const gone = (t) => live.delete(t) && !live.size && closed();
    for (const t of [...live]) {
      const stop = t.stop.bind(t);
      t.stop = () => {
        stop(); // l'arrêt demandé par la page ne prévient pas (pas d'événement « ended »)
        gone(t);
      };
      t.addEventListener('ended', () => gone(t)); // micro débranché ou repris par le téléphone
    }
    return stream;
  }
  start(typeof navigator === 'undefined' ? null : navigator);
  return { start, mic };
})();
