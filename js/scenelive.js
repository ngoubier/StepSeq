/*
 * js/scenelive.js — pur : lancer les scènes en direct (mode « Direct », façon vue Session d'Ableton).
 *
 * Pendant la lecture, toucher une scène la met en file ; elle démarre au prochain « départ » (au temps, à la mesure,
 * toutes les 2 ou 4 mesures, ou en fin de scène). La scène qui joue repart en boucle tant qu'on n'en choisit pas
 * une autre. Chaque passage joué est noté : `toSong` en fait un arrangement (blocs { scene, repeat }), une scène
 * coupée en route comptant pour un passage entier.
 *
 * Expose SS.sceneLive : { QUANTS, create, launch, stop, step, toSong }.
 * Utilisé par js/audio.js (opts.live : la décision est prise à chaque pas programmé) et js/scenelivepanel.js.
 */
(function () {
  const SS = (window.SS = window.SS || {});

  /** Départs proposés : valeur → libellé. */
  const QUANTS = [
    ['beat', 'au temps'],
    ['1', 'à la mesure'],
    ['2', 'toutes les 2 mesures'],
    ['4', 'toutes les 4 mesures'],
    ['end', 'en fin de scène'],
  ];

  /** État d'une séance : scène en cours, scène en file, arrêt demandé, passages joués. */
  function create(opts = {}) {
    return { quant: QUANTS.some(([q]) => q === opts.quant) ? opts.quant : '1', cur: null, queued: null, stopAsked: false, log: [] };
  }

  /** Met une scène en file (la même scène : elle repartira du début au prochain départ). */
  function launch(st, id) {
    st.queued = id;
    st.stopAsked = false;
    return st;
  }

  /** Demande l'arrêt au prochain départ (au plus tard à la mesure). */
  function stop(st) {
    st.queued = null;
    st.stopAsked = true;
    return st;
  }

  /** Le pas `pos` est-il un départ ? pos : { step (dans la scène), abs (depuis le début de la lecture), spb, beat } */
  function isStart(quant, pos) {
    if (quant === 'end') return pos.step === 0;
    if (quant === 'beat') return pos.abs % Math.max(1, pos.beat) === 0;
    const n = Math.max(1, parseInt(quant, 10) || 1);
    return pos.abs % (pos.spb * n) === 0;
  }

  /**
   * Appelé à chaque pas programmé, avant de le jouer. pos.wrap : la scène vient de finir et repart du début.
   * Rend { scene } (charger cette scène et la jouer depuis son début), { stop: true } ou null (continuer).
   */
  function step(st, pos) {
    if (st.cur == null && st.queued != null) return begin(st);
    // un arrêt demandé part à la mesure, même réglé sur 2, 4 mesures ou en fin de scène
    if (st.stopAsked && (pos.abs % pos.spb === 0 || pos.wrap)) {
      st.stopAsked = false;
      st.cur = null;
      return { stop: true };
    }
    if (st.queued != null && isStart(st.quant, pos)) return begin(st);
    if (pos.wrap && st.cur != null) st.log.push({ scene: st.cur });
    return null;
  }

  function begin(st) {
    st.cur = st.queued;
    st.queued = null;
    st.log.push({ scene: st.cur });
    return { scene: st.cur };
  }

  /** Passages joués → arrangement : les passages successifs d'une même scène deviennent un bloc répété. */
  function toSong(log) {
    const out = [];
    (log || []).forEach((e) => {
      const last = out[out.length - 1];
      if (last && last.scene === e.scene && last.repeat < 64) last.repeat++;
      else out.push({ scene: e.scene, repeat: 1 });
    });
    return out;
  }

  SS.sceneLive = { QUANTS, create, launch, stop, step, toSong, isStart };
})();
