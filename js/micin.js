/*
 * Capture du micro pour l'écoute en direct (Web Audio) : un AnalyserNode lit le micro, et toutes les 23 ms les
 * auditeurs reçoivent une trame { time (2048 échantillons), mag (amplitudes du spectre, 4096 cases), sr, n }.
 * Le micro n'est jamais envoyé vers les haut-parleurs ni sur internet. Calculs : js/micpitch.js.
 * Utilisé par js/livemic.js (mode Jouer) et js/jampanel.js (Session jam).
 *
 *   SS.micIn.supported()          getUserMedia présent
 *   await SS.micIn.listen(fn)     ouvre le micro (au premier auditeur) et appelle fn(trame) ; rend une fonction qui
 *                                 retire l'auditeur (le micro se ferme quand il n'en reste aucun)
 *   SS.micIn.active()             le micro est ouvert
 */
window.SS = window.SS || {};
SS.micIn = (() => {
  const N = 8192; // fenêtre du spectre (accords) : ≈ 0,17 s à 48 kHz
  const T = 2048; // trame de hauteur (notes)
  const HOP_MS = 23;
  const fns = new Set();
  let ctx = null, stream = null, src = null, an = null, timer = null, opening = null;
  let time = null, db = null, mag = null;

  const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  async function open() {
    if (an) return;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    src = ctx.createMediaStreamSource(stream);
    an = ctx.createAnalyser();
    an.fftSize = N;
    an.smoothingTimeConstant = 0;
    src.connect(an); // pas vers la sortie : on n'entend pas le micro
    const full = new Float32Array(N);
    db = new Float32Array(N / 2);
    mag = new Float32Array(N / 2 + 1);
    timer = setInterval(() => {
      an.getFloatTimeDomainData(full);
      time = full.subarray(N - T);
      an.getFloatFrequencyData(db);
      for (let k = 0; k < db.length; k++) mag[k] = db[k] > -140 ? 10 ** (db[k] / 20) : 0;
      const f = { time, mag, sr: ctx.sampleRate, n: N };
      fns.forEach((fn) => {
        try {
          fn(f);
        } catch (e) {
          console.error(e);
        }
      });
    }, HOP_MS);
  }

  function close() {
    clearInterval(timer);
    timer = null;
    try {
      if (src) src.disconnect();
    } catch (e) {
      /* déjà débranché */
    }
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close().catch(() => {});
    ctx = stream = src = an = null;
  }

  async function listen(fn) {
    fns.add(fn);
    try {
      opening = opening || open();
      await opening;
    } catch (e) {
      fns.delete(fn);
      throw e;
    } finally {
      opening = null;
    }
    return () => {
      fns.delete(fn);
      if (!fns.size) close();
    };
  }

  return { supported, listen, active: () => !!an };
})();
