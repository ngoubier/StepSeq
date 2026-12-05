/*
 * js/sceneloops.js — mode Direct avec des écoutes pré-calculées (téléphone, et l'Assistant plus tard).
 *
 * Chaque scène est rendue d'avance en boucle (js/prelisten.js, portée 'scene' : deux passages, bouclés sur le second).
 * La scène lancée joue sa boucle ; la suivante, mise en file (js/scenelive.js), démarre pile au prochain départ
 * (au temps, à la mesure…) grâce à l'horloge Web Audio : rien n'est calculé au moment du changement, donc pas de retard,
 * même sur un téléphone lent. Une scène pas encore calculée attend le départ suivant.
 *
 *   const lp = SS.sceneLoops.create({ ctx, dest, render(key, signal) → Promise<backing>, bars(key), beats, onChange })
 *   lp.launch(key) · lp.stop() · lp.setQuant(q) · lp.prepare(keys) · lp.dispose()
 *   lp.heard()  → { key, frac } (scène entendue, avancée 0..1 dans sa boucle) ou null
 *   lp.ready(key) / lp.progress(key) · lp.order() → [{ scene: key, repeat }] (ordre joué) · lp.clearOrder()
 *   lp.state() → état de SS.sceneLive (quant, queued, stopAsked)
 *
 * Utilisé par js/phonedirect.js.
 */
window.SS = window.SS || {};
SS.sceneLoops = (() => {
  const FADE = 0.012; // fondu au changement (évite le clic)
  const COMMIT = 0.3; // le changement est programmé quand le départ est à moins de COMMIT s
  const MARGIN = 0.06; // un départ trop proche (moins de MARGIN s) passe au suivant

  /** Pur : prochain départ (heure) après `now` pour une boucle commencée à t0. */
  function nextStart(quant, { now, t0, barSec, beatSec, loopSec }) {
    const q = quant === 'beat' ? beatSec : quant === 'end' ? loopSec : barSec * Math.max(1, parseInt(quant, 10) || 1);
    if (!(q > 0)) return now;
    return t0 + Math.ceil((now + MARGIN - t0) / q - 1e-9) * q;
  }

  function create({ ctx, dest = null, render, bars, beats = 4, onChange = () => {} }) {
    const L = SS.sceneLive;
    const st = L.create();
    const loops = new Map(); // key → { backing, pc, promise }
    const ctrl = new AbortController();
    let cur = null; // { key, src, gain, t0, loopSec }
    let next = null; // changement programmé : { key, at, src, gain } ou { stop: true, at }
    let timer = null;
    let done = [];
    const out = dest || ctx.destination;

    function load(key) {
      let e = loops.get(key);
      if (e) return e.promise;
      e = { backing: null, pc: 0 };
      loops.set(key, e);
      e.promise = render(key, ctrl.signal, (pc) => {
        e.pc = pc;
        onChange();
      }).then((b) => {
        e.backing = b && b.buffer && b.loop ? b : null;
        onChange();
        return e.backing;
      }, (err) => {
        if (!ctrl.signal.aborted) console.warn('Direct : calcul de la scène', key, err);
        loops.delete(key);
        return null;
      });
      return e.promise;
    }
    /** Calcule les scènes l'une après l'autre (la scène touchée passe devant). */
    let chain = Promise.resolve();
    function prepare(keys) {
      keys.forEach((k) => (chain = chain.then(() => !ctrl.signal.aborted && load(k))));
      return chain;
    }
    const entry = (key) => loops.get(key);
    const isReady = (key) => !!(entry(key) && entry(key).backing);

    function source(key, at) {
      const b = entry(key).backing;
      const src = ctx.createBufferSource();
      src.buffer = b.buffer;
      src.loop = true;
      src.loopStart = b.loop.start;
      src.loopEnd = b.loop.end;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, Math.max(ctx.currentTime, at - FADE));
      gain.gain.linearRampToValueAtTime(1, at);
      src.connect(gain).connect(out);
      src.start(at, b.loop.start);
      return { key, src, gain, t0: at, loopSec: b.loop.end - b.loop.start };
    }
    function fadeOut(v, at) {
      v.gain.gain.setValueAtTime(1, Math.max(ctx.currentTime, at - FADE));
      v.gain.gain.linearRampToValueAtTime(0, at);
      try {
        v.src.stop(at + 0.02);
      } catch (e) {
        /* déjà arrêtée */
      }
    }
    const barOf = (v) => v.loopSec / Math.max(1, bars(v.key));
    /** Passages joués de la boucle v jusqu'à l'heure `at` (une boucle coupée compte pour un passage). */
    const passes = (v, at) => Math.max(1, Math.ceil((at - v.t0) / v.loopSec - 1e-6));

    function tick() {
      const now = ctx.currentTime;
      // le changement programmé est passé : la nouvelle scène est celle qu'on entend
      if (next && now >= next.at) {
        if (cur) for (let i = 0; i < passes(cur, next.at); i++) done.push({ scene: cur.key });
        cur = next.stop ? null : next.v;
        st.cur = cur ? cur.key : null;
        next = null;
        if (!cur) {
          clearInterval(timer);
          timer = null;
        }
        onChange();
      }
      if (next || (st.queued == null && !st.stopAsked)) return;
      if (st.stopAsked && !cur) {
        st.stopAsked = false;
        return;
      }
      if (!cur) {
        // rien ne joue : la scène part dès qu'elle est prête
        if (!isReady(st.queued)) return void load(st.queued);
        const v = source(st.queued, now + 0.08);
        st.queued = null;
        next = { at: v.t0, v };
        onChange();
        return;
      }
      const opts = { now, t0: cur.t0, barSec: barOf(cur), beatSec: barOf(cur) / Math.max(1, beats), loopSec: cur.loopSec };
      const at = st.stopAsked ? nextStart('1', opts) : nextStart(st.quant, opts);
      if (at - now > COMMIT) return;
      if (st.stopAsked) {
        st.stopAsked = false;
        fadeOut(cur, at);
        next = { at, stop: true };
        onChange();
        return;
      }
      if (!isReady(st.queued)) return void load(st.queued); // pas encore calculée : départ suivant
      const v = source(st.queued, at);
      fadeOut(cur, at);
      st.queued = null;
      next = { at, v };
      onChange();
    }
    function run() {
      if (!timer) timer = setInterval(tick, 25);
      tick();
    }

    function launch(key) {
      L.launch(st, key);
      load(key);
      if (ctx.state !== 'running') ctx.resume();
      run();
      onChange();
    }
    function stop() {
      if (!cur && !next) {
        st.queued = null;
        return onChange();
      }
      L.stop(st);
      run();
      onChange();
    }
    function heard() {
      const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
      const v = next && !next.stop && now >= next.at ? next.v : cur;
      if (!v || now < v.t0) return cur && now >= cur.t0 ? { key: cur.key, frac: ((now - cur.t0) % cur.loopSec) / cur.loopSec } : null;
      return { key: v.key, frac: ((now - v.t0) % v.loopSec) / v.loopSec };
    }
    /** Ordre joué (le passage en cours compris). */
    function order() {
      const log = done.slice();
      if (cur) for (let i = 0; i < passes(cur, Math.max(ctx.currentTime, cur.t0 + 0.001)); i++) log.push({ scene: cur.key });
      return L.toSong(log);
    }
    function clearOrder() {
      done = [];
      if (cur) cur.t0 += Math.floor((ctx.currentTime - cur.t0) / cur.loopSec) * cur.loopSec; // le passage en cours reste
      onChange();
    }
    function dispose() {
      ctrl.abort();
      clearInterval(timer);
      timer = null;
      [cur, next && next.v].forEach((v) => v && fadeOut(v, ctx.currentTime + FADE));
      cur = next = null;
    }
    return {
      launch,
      stop,
      prepare,
      dispose,
      heard,
      order,
      clearOrder,
      ready: isReady,
      progress: (key) => (entry(key) ? entry(key).pc : 0),
      playing: () => !!(cur || next),
      setQuant: (q) => (st.quant = q),
      state: () => st,
    };
  }

  return { create, nextStart };
})();
