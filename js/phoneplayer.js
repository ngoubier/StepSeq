/*
 * Lecteur léger du téléphone (telephone.html) : il joue l'écoute pré-calculée (js/prelisten.js) dans son propre contexte
 * audio, qui ne contient rien d'autre que le son déjà mixé. Le moteur complet (js/audio.js : tranches de console,
 * réverbérations, mastering, vumètres) n'est pas construit pour écouter : sur un téléphone, il calculait du silence
 * pendant toute l'écoute, en même temps que le rendu, et faisait saccader le son. Il ne sert plus qu'aux pads (Pas, Jouer).
 *
 *   const pl = SS.phonePlayer.create()          // dans le geste de l'utilisateur
 *   pl.play(backing, { blocks, onBlock, onEnd }) // backing : SS.preListen.render ; blocks : nombre de blocs (chanson)
 *   pl.fed()                                     // un nouveau morceau du rendu est arrivé
 *   pl.swap(backing)                             // un son changé : le nouveau calcul prend le relais au même endroit
 *   pl.pos()                                     // { sec, block, step } entendus, ou null ; pl.stop(), pl.stopAt(heure)
 *   pl.layers(back, stem)                        // scène en boucle, téléphone penché : le musicien à part (tone, vib)
 *   pl.play(backing, { lead })                   // lead : secondes de silence avant le départ (décompte de ●)
 *   pl.clock()                                   // { when, step, lat } : heure du pas 0, durée d'un pas, latence
 *
 * Un morceau qui arrive en retard ne fait pas sauter la musique : la lecture l'attend (petit silence) puis reprend là où
 * elle en était.
 */
window.SS = window.SS || {};
SS.phonePlayer = (() => {
  const LEAD = 0.06; // départ (s) et rattrapage d'un morceau en retard
  const AHEAD = 2; // avance (s) qu'il faut à un nouveau calcul pour prendre le relais en cours de route

  function create() {
    const AC = window.AudioContext || window.webkitAudioContext;
    let ctx;
    try {
      ctx = new AC({ latencyHint: 'playback' }); // rien d'interactif ici : un grand tampon, moins de risques
    } catch (e) {
      ctx = new AC();
    }
    let cur = null; // { b, gain, srcs, next, when, offset, looped, blocks, onBlock, onEnd, block, ended, timer }

    const at = (p, sec) => p.when + (sec - p.offset); // heure de sortie d'une seconde de l'enregistrement
    function feed(p) {
      const b = p.b;
      const now = ctx.currentTime;
      for (; p.next < b.chunks.length; p.next++) {
        const c = b.chunks[p.next];
        if (b.loop && c.start >= b.loop.end) continue; // au-delà de la boucle : jamais entendu
        if (c.start + c.buf.duration <= p.offset) continue;
        const late = now + 0.02 - at(p, Math.max(c.start, p.offset));
        if (late > 0) p.when += late + LEAD; // en retard : la lecture attend ce morceau au lieu de le sauter
        const skip = Math.max(0, p.offset - c.start);
        const src = ctx.createBufferSource();
        src.buffer = c.buf;
        src.connect(p.gain);
        src.start(at(p, c.start + skip), skip, b.loop ? Math.max(0, Math.min(c.buf.duration, b.loop.end - c.start) - skip) : undefined);
        p.srcs.push(src);
      }
      // scène en boucle : une fois le son entier rendu, la boucle prend le relais à la fin du second passage
      if (b.loop && b.buffer && !p.looped) {
        p.looped = true;
        const src = ctx.createBufferSource();
        src.buffer = b.buffer;
        src.loop = true;
        src.loopStart = b.loop.start;
        src.loopEnd = b.loop.end;
        src.connect(p.gain);
        src.start(Math.max(ctx.currentTime, at(p, b.loop.end)), b.loop.start);
        p.srcs.push(src);
      }
    }

    function stop() {
      const p = cur;
      cur = null;
      if (!p) return;
      clearInterval(p.timer);
      const now = ctx.currentTime;
      p.gain.gain.setTargetAtTime(0, now, 0.01);
      p.srcs.forEach((s) => {
        try {
          s.stop(now + 0.06);
        } catch (e) {
          /* déjà arrêté */
        }
      });
      setTimeout(() => p.gain.disconnect(), 200);
    }

    /** Seconde de l'enregistrement que l'on entend (boucle ramenée dans le second passage), ou null. */
    function heard(p) {
      const lat = ctx.outputLatency || ctx.baseLatency || 0;
      let sec = p.offset + (ctx.currentTime - lat - p.when);
      if (sec < p.offset) return null;
      const L = p.b.loop;
      if (L && sec >= L.end) sec = L.start + ((sec - L.start) % (L.end - L.start));
      return sec;
    }
    function pos() {
      const p = cur;
      if (!p) return null;
      const sec = heard(p);
      if (sec == null) return null;
      const t0 = p.b.timeOf(p.block, 0, 0);
      const sd = p.b.timeOf(p.block, 0, 1) - t0; // durée d'un pas
      return { sec, block: p.block, step: sd > 0 ? (sec - t0) / sd : 0 };
    }

    /** Joue un backing (js/prelisten.js) depuis son début. blocks : nombre de blocs de la chanson (0 : scène en boucle). */
    function play(b, { blocks = 0, onBlock = null, onEnd = null, lead = 0, from = null, at: start = null, block = 0 } = {}) {
      if (start == null) stop();
      if (ctx.state === 'suspended') ctx.resume();
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      const offset = from == null ? b.timeOf(0, 0, 0) : from; // from, at, block : reprise en cours de route (js/phonelive.js)
      const p = (cur = { b, gain, srcs: [], next: 0, when: start == null ? ctx.currentTime + LEAD + Math.max(0, lead) : start, offset, looped: false, blocks, onBlock, onEnd, block });
      if (b.buffer && !b.chunks) b.chunks = [{ start: 0, buf: b.buffer }]; // déjà calculé (cache) : un seul morceau
      feed(p);
      watch(p);
    }

    /** S'arrête à l'heure `when` : le moteur prend la suite (js/phonelive.js). */
    function stopAt(when) {
      const p = cur;
      if (!p) return;
      cur = null;
      clearInterval(p.timer);
      p.gain.gain.setTargetAtTime(0, when, 0.01);
      p.srcs.forEach((s) => {
        try {
          s.stop(when + 0.06);
        } catch (e) {
          /* déjà arrêté */
        }
      });
      setTimeout(() => p.gain.disconnect(), Math.max(0, when - ctx.currentTime) * 1000 + 300);
    }

    /** Bloc entendu (frise) et fin de la chanson. */
    function watch(p) {
      const { b, blocks, onBlock, onEnd } = p;
      p.timer = setInterval(() => {
        if (cur !== p || !blocks) return;
        const sec = heard(p);
        if (sec == null) return;
        let i = p.block;
        while (i + 1 < blocks && sec >= b.timeOf(i + 1, 0, 0)) i++;
        if (i !== p.block) {
          p.block = i;
          if (onBlock) onBlock(i);
        }
        if (sec >= b.timeOf(blocks, 0, 0) + 0.5 && onEnd) {
          stop();
          onEnd();
        }
      }, 100);
    }

    /**
     * Passe sur un autre calcul de la même musique (un son changé) sans s'arrêter : même endroit, court fondu. Le
     * nouveau calcul peut commencer au bloc en cours (chanson). false tant qu'il n'a pas assez d'avance.
     */
    function swap(b) {
      const p = cur;
      if (!p) return false;
      const T = ctx.currentTime + 0.12;
      let sec = p.offset + (T - p.when);
      if (sec < p.offset) return false; // pas encore parti
      const L = p.b.loop;
      if (L && sec >= L.end) sec = L.start + ((sec - L.start) % (L.end - L.start));
      const offset = b.secOf(p.b.posOf(sec, p.block), p.block);
      if (offset < 0) return false; // le nouveau calcul commence plus loin : on l'y attend
      const last = b.chunks && b.chunks[b.chunks.length - 1];
      if (!b.buffer && !(last && last.start + last.buf.duration >= offset + AHEAD)) return false;
      if (b.buffer && !b.chunks) b.chunks = [{ start: 0, buf: b.buffer }];
      clearInterval(p.timer);
      p.gain.gain.setTargetAtTime(0, T, 0.015);
      p.srcs.forEach((s) => {
        try {
          s.stop(T + 0.1);
        } catch (e) {
          /* déjà arrêté */
        }
      });
      setTimeout(() => p.gain.disconnect(), 500);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, T, 0.015);
      gain.connect(ctx.destination);
      const n = (cur = { b, gain, srcs: [], next: 0, when: T, offset, looped: false, blocks: p.blocks, onBlock: p.onBlock, onEnd: p.onEnd, block: p.block });
      feed(n);
      watch(n);
      return true;
    }

    /**
     * Scène en boucle, téléphone penché (js/phone.js) : la boucle passe sur deux sons calculés en entier, le reste du
     * groupe (back) et le musicien seul (stem), lancés ensemble là où en est la lecture ; le musicien passe par un
     * filtre et un vibrato que l'on règle avec tone(x) (-1 sourd … 1 brillant) et vib(a) (0 … 1). null si rien ne
     * boucle. Renvoie { tone, vib, alive() } ; arrêté avec la lecture.
     */
    function layers(back, stem) {
      const p = cur;
      if (!p || !p.b.loop || !back || !stem || !back.buffer || !stem.buffer) return null;
      const t = ctx.currentTime + 0.12;
      let sec = p.offset + (t - p.when);
      if (sec >= p.b.loop.end) sec = p.b.loop.start + ((sec - p.b.loop.start) % (p.b.loop.end - p.b.loop.start));
      if (sec < 0) return null;
      const L = back.loop; // les deux sons sont calculés en entier : même endroit de la scène, dans leur boucle
      if (p.b.off) sec = L.start + p.b.posOf(sec);
      p.next = Infinity; // plus aucun morceau du premier calcul
      p.looped = true;
      p.srcs.forEach((x) => {
        try {
          x.stop(t);
        } catch (e) {
          /* déjà arrêté */
        }
      });
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 20000;
      lp.Q.value = 0.7;
      const hs = ctx.createBiquadFilter();
      hs.type = 'highshelf';
      hs.frequency.value = 2000;
      hs.gain.value = 0;
      lp.connect(hs).connect(p.gain);
      const osc = ctx.createOscillator();
      const depth = ctx.createGain();
      osc.frequency.value = 5.5;
      depth.gain.value = 0;
      osc.connect(depth);
      const mk = (buf, dest) => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.loopStart = L.start;
        src.loopEnd = L.end;
        src.connect(dest);
        src.start(t, sec);
        p.srcs.push(src);
        return src;
      };
      mk(back.buffer, p.gain);
      const st = mk(stem.buffer, lp);
      if (st.detune) depth.connect(st.detune);
      osc.start(t);
      p.srcs.push(osc);
      p.layers = true;
      return {
        alive: () => cur === p,
        tone(x) {
          const v = Math.max(-1, Math.min(1, +x || 0));
          const now = ctx.currentTime;
          const f = SS.phoneTilt.tone(v); // courbe du Filtre (js/phonetilt.js)
          lp.frequency.setTargetAtTime(f.freq, now, 0.03);
          lp.Q.setTargetAtTime(f.q, now, 0.03);
          hs.gain.setTargetAtTime(f.shelf, now, 0.03);
        },
        vib(a) {
          depth.gain.setTargetAtTime(Math.max(0, Math.min(1, a || 0)) * 45, ctx.currentTime, 0.05);
        },
      };
    }

    /** Heure (contexte audio) où sort le pas 0 de la lecture, durée d'un pas (s) et latence de sortie ; null à l'arrêt. */
    function clock() {
      const p = cur;
      if (!p) return null;
      const t0 = p.b.timeOf(0, 0, 0);
      return { when: p.when - (p.offset - t0), step: p.b.timeOf(0, 0, 1) - t0, lat: ctx.outputLatency || ctx.baseLatency || 0 };
    }

    return {
      ctx,
      clock,
      layers,
      play,
      swap,
      stop,
      stopAt,
      pos,
      fed: () => cur && feed(cur),
      playing: () => !!cur,
      resume: () => ctx.state === 'suspended' && ctx.resume(),
    };
  }

  return { create };
})();
