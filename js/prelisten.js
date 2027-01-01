/*
 * Écoute pré-calculée : la chanson (ou la scène) est rendue hors temps réel (js/render.js), puis jouée telle quelle par
 * js/audio.js (« backing ») : plus aucune coupure sur un appareil lent, au prix d'une attente. Le son arrive par morceaux
 * et la lecture part dès qu'il y a assez d'avance. Utilisée par l'assistant (js/band.js) et la page téléphone (js/phone.js).
 *
 *   SS.preListen.render(proj, range, from, { signal, ready, onProgress }) → Promise<backing>
 *     range : 'song' (à partir du bloc `from`) | 'scene' (la scène en cours, deux passages, bouclée sur le second)
 *     at : { rep, step } : ne calcule qu'à partir de cet endroit du bloc `from` (ou de la scène), pour qu'un son
 *          changé en cours d'écoute arrive vite ; backing.posOf / secOf font passer d'un calcul à l'autre
 *     ready(backing) : appelé dès que la lecture peut partir ; onProgress(pourcent) : avancement du calcul
 *     options du téléphone (js/phone.js, sinon comme l'assistant) : ctx (contexte du lecteur léger), fed(backing) (un
 *     morceau est arrivé ; par défaut SS.audio.backingFed), sampleRate (fréquence du rendu, plus basse = moins de calcul),
 *     trust et margin (départ plus prudent, voir streamReady)
 */
window.SS = window.SS || {};
SS.preListen = (() => {
  const preCache = new Map(); // portée + projet -> AudioBuffer (les 3 derniers)
  /**
   * Seuil de départ de l'écoute pré-calculée en continu : `have` secondes déjà rendues sur `total`, rendues à `rate`
   * secondes de son par seconde. Sans attendre la fin, il faut que le rendu garde de l'avance jusqu'au bout.
   */
  function streamReady(have, total, rate, { trust = 1, margin = STREAM_MARGIN } = {}) {
    if (have >= total) return true;
    rate *= trust; // trust < 1 : vitesse comptée plus bas (téléphone : le rendu ralentit quand l'écoute démarre)
    if (!(rate > 0)) return false;
    const need = Math.max(STREAM_MIN, (total - have) * (1 - rate) + margin);
    return have >= need;
  }
  const STREAM_MIN = 2; // secondes d'avance au moins
  const STREAM_MARGIN = 1; // marge si le rendu est plus lent que la lecture
  /**
   * Rend l'écoute hors temps réel et renvoie le « backing » complet (js/audio.js). Pendant le rendu, le son arrive par
   * morceaux : `ready(backing)` est appelé dès qu'il y a assez d'avance pour jouer sans attendre la fin (le reste
   * se calcule pendant l'écoute ; il était attendu en entier avant : 45 s pour une chanson de 2 min 40).
   */
  async function render(proj, range, from, { signal, ready, onProgress, sampleRate = null, ctx: own = null, fed = null, trust = 1, margin = STREAM_MARGIN, at = null } = {}) {
    const ctx = own || SS.audio.ensureCtx();
    const feed = fed || SS.audio.backingFed;
    const sr = sampleRate || ctx.sampleRate; // fréquence du rendu : celle de la sortie, ou plus basse (téléphone : moitié moins de calcul)
    const PRE = 0.08; // la première note part 0,08 s après le début du rendu (js/render.js, PREROLL)
    const sub = range === 'song' ? { ...proj, song: proj.song.slice(from) } : proj;
    const plan = SS.render.prepare(sub, { range, loops: 2 });
    // chanson : 4 s de queue (reverbs) ; scène : deux passages, on boucle sur le second (il contient les queues du premier)
    const half = plan.songSeconds / 2;
    const backing = preTiming(proj, range, from, PRE, half, at);
    const seconds = (range === 'song' ? PRE + plan.songSeconds + 4 : PRE + plan.songSeconds + 0.05) - backing.off;
    const start = at ? { rep: at.rep || 0, step: at.step || 0 } : null;
    const key = range + '|' + sr + '|' + (start ? start.rep + ':' + start.step : '') + '|' + plan.json;
    const cached = preCache.get(key);
    if (cached) return Object.assign(backing, { buffer: cached });
    backing.chunks = [];
    let have = 0;
    let first = null; // [secondes rendues, heure] au premier morceau : la vitesse se mesure ensuite (sans le chargement des sons)
    const r = await SS.render.renderOnce(plan.json, { seconds, sampleRate: sr, seed: 1, start }, {
      signal,
      onProgress: (f) => onProgress && onProgress(Math.min(99, Math.round(f * 100))),
      onChunk: ({ frame, left, right }) => {
        if (signal.aborted) return;
        const buf = ctx.createBuffer(2, left.length, sr);
        buf.copyToChannel(left, 0);
        buf.copyToChannel(right, 1);
        backing.chunks.push({ start: frame / sr, buf });
        have = (frame + left.length) / sr;
        feed(backing);
        const now = performance.now();
        if (!first) first = [have, now];
        const rate = now > first[1] ? (have - first[0]) / ((now - first[1]) / 1000) : 0;
        if (ready && backing.chunks.length >= 2 && streamReady(have, seconds, rate, { trust, margin })) ready(backing);
      },
    });
    const buffer = ctx.createBuffer(2, r.left.length, r.sampleRate);
    buffer.copyToChannel(r.left, 0);
    buffer.copyToChannel(r.right, 1);
    preCache.set(key, buffer);
    while (preCache.size > 3) preCache.delete(preCache.keys().next().value);
    // la fin (dernier morceau incomplet) vient du son entier ; les reprises et sauts suivants le prennent directement
    const done = Math.round(have * r.sampleRate);
    if (done < r.left.length) {
      const tail = ctx.createBuffer(2, r.left.length - done, r.sampleRate);
      tail.copyToChannel(r.left.subarray(done), 0);
      tail.copyToChannel(r.right.subarray(done), 1);
      backing.chunks.push({ start: have, buf: tail });
    }
    backing.buffer = buffer;
    feed(backing);
    return backing;
  }
  /**
   * Où tombe chaque pas dans l'enregistrement : { timeOf(bloc, répétition, pas), loop } (sans le son). at : le calcul
   * commence à cet endroit ; off : les secondes laissées de côté. posOf(seconde, bloc) : où l'on en est dans la scène
   * (ou le bloc) ; secOf(position, bloc) : la seconde de cet enregistrement qui s'y trouve (-1 : pas encore calculée).
   */
  function preTiming(proj, range, from, PRE, half, at = null) {
    const spb = SS.stepsPerBar(proj);
    const sceneOf = (id) => proj.scenes.find((x) => x.id === id);
    const stepSec = (sc) => 60 / SS.tempoOf(proj, sc) / 4;
    if (range === 'scene') {
      const sc = sceneOf(proj.current);
      const total = Math.max(1, (sc ? sc.bars : proj.bars) * spb);
      const off = at ? ((at.step || 0) % total) * stepSec(sc) : 0;
      return {
        buffer: null,
        off,
        loop: { start: PRE + half - off, end: PRE + 2 * half - off },
        timeOf: (b, rep, step) => PRE + (step % total) * stepSec(sc) - off,
        posOf: (sec) => (((sec - PRE + off) % half) + half) % half,
        secOf: (x) => PRE + x - off + (x >= off - 1e-6 ? 0 : half),
      };
    }
    const blockSec = (b) => {
      const sc = sceneOf(b.scene);
      return sc ? sc.bars * spb * stepSec(sc) : 0;
    };
    const first = proj.song[from];
    const off = at && first ? (at.rep || 0) * blockSec(first) + (at.step || 0) * stepSec(sceneOf(first.scene)) : 0;
    const timeOf = (block, rep, step) => {
      let t = PRE - off;
      for (let i = from; i < block && i < proj.song.length; i++) t += blockSec(proj.song[i]) * proj.song[i].repeat;
      const b = proj.song[block];
      if (b) t += rep * blockSec(b) + step * stepSec(sceneOf(b.scene));
      return t;
    };
    return {
      buffer: null,
      off,
      timeOf,
      posOf: (sec, block) => sec - timeOf(block, 0, 0),
      secOf: (x, block) => (block < from ? -1 : timeOf(block, 0, 0) + x),
    };
  }

  return { render, streamReady };
})();
