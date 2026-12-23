/*
 * Pencher le téléphone (écran Jouer de telephone.html) : lit l'inclinaison du téléphone (DeviceOrientation) et la
 * ramène à deux valeurs de -1 à 1 autour de la position de départ (le « zéro », prise au premier relevé après
 * l'allumage) :
 *   fb  avant/arrière : 1 quand le haut du téléphone part au loin, -1 quand il revient vers soi ;
 *   lr  gauche/droite : 1 penché à droite, -1 à gauche.
 * Une petite zone morte autour du zéro (la main qui tremble ne fait rien), pleine course à 30° (loin du basculement
 * de l'écran en paysage). Sur iPhone, la permission se demande au toucher du bouton (requestPermission).
 */
(function () {
  const SS = (window.SS = window.SS || {});
  const DEAD = 4; // degrés sans effet autour du zéro
  const FULL = 30; // degrés pour la pleine course

  /** Écart (degrés) entre deg et zero ramené de -1 à 1 : 0 dans la zone morte, ±1 à partir de 30°. */
  function amount(deg, zero) {
    if (!Number.isFinite(deg) || !Number.isFinite(zero)) return 0;
    let d = deg - zero;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    const a = Math.abs(d);
    if (a <= DEAD) return 0;
    return Math.sign(d) * Math.min(1, (a - DEAD) / (FULL - DEAD));
  }
  /** Valeurs fb et lr d'un relevé { beta, gamma } par rapport au zéro (beta diminue quand le haut part au loin). */
  const read = (o, zero) => ({ fb: amount(zero.beta, o.beta), lr: amount(o.gamma, zero.gamma) });

  /**
   * Réglage du Filtre pour une inclinaison x de -1 à 1 (moteur des pads : SS.audio.liveTone ; boucle : SS.phonePlayer).
   * Vers soi (x < 0) : passe-bas qui se ferme, de 20 kHz à 150 Hz, vite au début (courbe en x^0,6), avec une résonance
   * qui monte (Q 0,7 à 5 : le « miaou » du filtre). Au loin (x > 0) : aigus relevés (jusqu'à +15 dB au-dessus de 2 kHz).
   * Renvoie { freq, q, shelf } (Hz, facteur Q, dB).
   */
  function tone(x) {
    const v = Math.max(-1, Math.min(1, +x || 0));
    if (v >= 0) return { freq: 20000, q: 0.7, shelf: 15 * v };
    const a = Math.pow(-v, 0.6);
    return { freq: 20000 * Math.pow(150 / 20000, a), q: 0.7 + 4.3 * -v, shelf: 0 };
  }

  /**
   * Looper (js/loopermove.js) : deux réglages séparés. fb (avant/arrière) = filtre : 0 rien, -1 (vers soi) passe-bas
   * fermé à 150 Hz, 1 (au loin) passe-haut monté à 4 kHz. lr (gauche/droite) = résonance : -1 aucune (0 dB), 0 légère
   * (5 dB), 1 forte (18 dB ; le Q d'un passe-bas/passe-haut Web Audio se compte en dB). Au-delà de 6 dB, le niveau
   * baisse un peu pour ne pas saturer. Filtre à 0 : rien n'est coupé, donc pas de résonance.
   * Renvoie { lp, hp, q, gain } (Hz, Hz, dB, facteur).
   */
  function move(fb, lr) {
    const x = Math.max(-1, Math.min(1, +fb || 0));
    const y = Math.max(-1, Math.min(1, +lr || 0));
    const res = x === 0 ? 0 : y < 0 ? 5 * (1 + y) : 5 + 13 * y;
    return {
      lp: x < 0 ? 20000 * Math.pow(150 / 20000, Math.pow(-x, 0.6)) : 20000,
      hp: x > 0 ? 20 * Math.pow(4000 / 20, x) : 20,
      q: res,
      gain: Math.pow(10, (-0.5 * Math.max(0, res - 6)) / 20),
    };
  }

  const st = { on: false, zero: null, cb: null, seen: false };
  function onEvent(e) {
    if (!st.on || e.beta == null || e.gamma == null) return;
    st.seen = true;
    if (!st.zero) st.zero = { beta: e.beta, gamma: e.gamma };
    if (st.cb) st.cb(read(e, st.zero));
  }
  /** Un téléphone (écran tactile) qui peut donner son inclinaison, sur une page https. */
  const supported = () => typeof window.DeviceOrientationEvent !== 'undefined' && navigator.maxTouchPoints > 0 && window.isSecureContext !== false;
  /**
   * Allume la lecture : cb({ fb, lr }) à chaque relevé. Renvoie une promesse de true (allumé) ou false (permission
   * refusée). À appeler dans le toucher du bouton : l'iPhone ne demande la permission que là.
   */
  function start(cb) {
    const D = window.DeviceOrientationEvent;
    const ask = D && typeof D.requestPermission === 'function' ? D.requestPermission() : Promise.resolve('granted');
    return Promise.resolve(ask)
      .then((r) => {
        if (r !== 'granted') return false;
        st.cb = cb;
        st.zero = null;
        st.seen = false;
        if (!st.on) window.addEventListener('deviceorientation', onEvent);
        st.on = true;
        return true;
      })
      .catch(() => false);
  }
  function stop() {
    if (st.on) window.removeEventListener('deviceorientation', onEvent);
    st.on = false;
    st.cb = null;
    st.zero = null;
  }
  /** La position du prochain relevé devient le nouveau zéro. */
  const rezero = () => (st.zero = null);
  SS.phoneTilt = { DEAD, FULL, amount, read, tone, move, rezero, supported, start, stop, seen: () => st.seen, isOn: () => st.on };
})();
