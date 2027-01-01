/*
 * Téléphone : le musicien dont on règle le son (son, Réglages) joue en direct avec le moteur (js/audio.js), les autres
 * restent calculés à l'avance (js/prelisten.js, sans lui). Chaque changement s'entend alors tout de suite, sans
 * recalculer le morceau. Le passage d'un mode à l'autre se fait sur un temps, sans arrêter la musique.
 *
 *   const live = SS.phoneLive.create({ play, player, swapStart, rate, changed })  // pour js/phone.js
 *   live.on(mu)          // prépare le groupe sans `mu`, puis passe `mu` en direct (play.live devient vrai)
 *   live.update(built)   // son ou réglages de `mu` changés : pris au vol (false : autre chose a changé)
 *   live.off()           // revient à l'écoute entièrement calculée
 *   live.drop()          // lecture arrêtée ou refaite : tout est abandonné
 *
 * L'état est dans play.solo = { mu, on, pending, dirty, proj } (dirty : un changement attend le passage en direct).
 */
window.SS = window.SS || {};
SS.phoneLive = (() => {
  const START = 0.08; // délai de départ du moteur (SS.audio : begin)
  const lat = (c) => (c ? c.outputLatency || c.baseLatency || 0 : 0);

  function create({ play, player, swapStart, rate, changed }) {
    const P = () => SS.phoneSong;
    const idsOf = (proj, mu) => proj.tracks.filter((t) => P().playerOfTrack(t) === mu).map((t) => t.id);
    const sceneOf = (proj, id) => proj.scenes.find((x) => x.id === id);
    const total = (proj, sc) => Math.max(1, sc.bars * SS.stepsPerBar(proj));
    const stepSec = (proj, sc) => 15 / SS.tempoOf(proj, sc);
    const load = (proj, id) => id !== proj.current && SS.loadScene(proj, id, { commit: false });

    /** Tout ce que le groupe calculé à l'avance contient : s'il change, le calcul est à refaire. */
    function rest(proj, mu) {
      const skip = new Set(idsOf(proj, mu));
      const p = JSON.parse(JSON.stringify(proj));
      SS.commitScene(p);
      p.tracks = p.tracks.filter((t) => !skip.has(t.id)).map((t) => ({ ...t, steps: undefined, events: undefined }));
      (p.scenes || []).forEach((sc) => Object.values(sc).forEach((v) => v && typeof v === 'object' && !Array.isArray(v) && skip.forEach((id) => delete v[id])));
      const solo = proj.tracks.some((t) => t.solo); // « S » sur ce musicien tait les autres
      return JSON.stringify([solo, p.tempo, p.swing, p.timeSig, p.song, p.scenes, p.tracks, p.master]);
    }

    /** La chanson refaite a de nouveaux identifiants : on lui rend ceux de l'ancienne (pistes et scènes, dans l'ordre). */
    function adopt(built, old, mu) {
      const pairs = [];
      const match = (a, b) => a.length === b.length && a.forEach((x, i) => pairs.push([x.id, b[i].id]));
      const own = (p, yes) => p.tracks.filter((t) => (P().playerOfTrack(t) === mu) === yes);
      match(own(built, false), own(old, false));
      match(built.scenes, old.scenes);
      const mine = own(built, true);
      own(old, true).forEach((t, i) => mine[i] && pairs.push([mine[i].id, t.id]));
      const ids = new Map(pairs);
      const json = JSON.stringify(built).replace(new RegExp(pairs.map((x) => x[0]).join('|'), 'g'), (id) => ids.get(id));
      return Object.assign(built, JSON.parse(json));
    }

    function prepare(proj, mu) {
      SS.audio.ensureCtx();
      return Promise.all(proj.tracks.filter((t) => P().playerOfTrack(t) === mu).map((t) => SS.audio.prepareTrack(t)));
    }

    /** Où l'on en est : { block, step } depuis le début du bloc (ou de la scène), quel que soit ce qui joue. */
    function where(me) {
      if (me.live) {
        const h = SS.audio.heardPos();
        if (!h) return null;
        const blk = h.song ? h.song.index : 0;
        const sc = sceneOf(me.solo.proj, h.song ? me.solo.proj.song[blk].scene : me.solo.proj.current);
        return { block: blk, step: h.step + (h.song ? h.song.rep * total(me.solo.proj, sc) : 0) };
      }
      const ps = player().pos();
      return ps && { block: ps.block, step: ps.step };
    }

    /**
     * Calcule le groupe (silent : les musiciens tus) à partir d'un peu devant, puis appelle `go(backing, départ)` sur
     * le premier temps où il est prêt. Scène en boucle : calculée en entier, elle sert partout.
     */
    function compute(me, s, proj, silent, go) {
      const song = !me.scene;
      const muted = new Set(silent ? idsOf(proj, silent) : []);
      const p = JSON.parse(JSON.stringify(proj));
      p.tracks.forEach((t) => muted.has(t.id) && (t.mute = true));
      const { from, at } = song ? swapStart(p, null) : { from: 0, at: null };
      load(p, me.scene || p.song[from].scene);
      let backing = null;
      let done = false;
      const ctrl = (s.ctrl = new AbortController());
      const tryGo = () => {
        if (done || !backing || play() !== me || ctrl.signal.aborted) return;
        const now = where(me);
        if (!now) return;
        const sc = sceneOf(proj, me.scene || proj.song[now.block].scene);
        const sd = stepSec(proj, sc);
        let block = now.block;
        let step = Math.ceil((now.step + 0.3 / sd) / 4) * 4; // le prochain temps, avec un peu de marge
        const last = backing.chunks && backing.chunks[backing.chunks.length - 1];
        const reach = (sec) => backing.buffer || (last && last.start + last.buf.duration >= sec + 2); // assez d'avance
        if (!song && !reach(backing.secOf((step % total(proj, sc)) * sd, 0))) return;
        if (song) {
          const len = total(proj, sc) * proj.song[block].repeat;
          if (step >= len && block + 1 < proj.song.length) (block += 1), (step = 0);
          const sec = backing.secOf(step * stepSec(proj, sceneOf(proj, proj.song[block].scene)), block);
          if (sec < 0) return; // le calcul commence plus loin : on l'y attend
          if (!reach(sec)) return;
        }
        done = true;
        clearInterval(s.retry);
        const dt = block === now.block ? (step - now.step) * sd : (total(proj, sc) * proj.song[now.block].repeat - now.step) * sd;
        go(backing, { block, step, dt });
      };
      s.pending = true;
      clearInterval(s.retry);
      s.retry = setInterval(tryGo, 100);
      const got = (b) => {
        backing = b;
        SS.audio.backingFed(b);
        tryGo();
      };
      SS.preListen.render(p, song ? 'song' : 'scene', from, { at, signal: ctrl.signal, ctx: player().ctx, fed: () => backing && got(backing), ready: got, sampleRate: rate, trust: 0.75, margin: 3 }).then(got, (e) => {
        if (ctrl.signal.aborted) return;
        console.warn('musicien en direct', e);
        clearInterval(s.retry);
        s.pending = false;
        changed();
      });
      changed();
    }

    /** Le moteur prend la suite : `mu` en direct, les autres depuis leur calcul. */
    function engage(me, s, backing, { block, step, dt }) {
      const song = !me.scene;
      backing.only = new Set(idsOf(s.proj, s.mu));
      s.backing = backing;
      const wait = Math.max(0, dt - START - lat(SS.audio.ctx));
      if (!me.live) player().stopAt(player().ctx.currentTime + Math.max(0, dt - lat(player().ctx)));
      s.timer = setTimeout(() => {
        if (play() !== me || me.solo !== s) return;
        if (me.live) SS.audio.stop(); // changement de musicien : le moteur repart avec le nouveau calcul
        const sc = sceneOf(s.proj, me.scene || s.proj.song[block].scene);
        const t = total(s.proj, sc);
        load(s.proj, sc.id);
        const opts = { backing, from: step % t };
        if (song) {
          opts.song = {
            index: block,
            rep: Math.floor(step / t),
            onBlock: (i) => s.proj.song[i] && load(s.proj, s.proj.song[i].scene),
            onBlockVisible: (i) => play() === me && me.block !== i && ((me.block = i), changed()),
            onEnd: () => play() === me && me.onEnd && me.onEnd(),
          };
        }
        me.live = true;
        s.on = true;
        s.pending = s.dirty = false;
        SS.audio.start(() => s.proj, () => {}, opts);
        changed();
      }, wait * 1000);
    }

    function on(mu) {
      const me = play();
      if (!me || !me.proj || me.calc != null || me.passage || me.noSmp || (me.live && !me.solo)) return;
      let s = me.solo;
      if (s && s.mu === mu && !s.leaving) return;
      let pending = null; // son changé dont le calcul complet n'est pas fini : c'est lui que l'on règle
      if (me.next) {
        pending = me.nextProj && adopt(me.nextProj, me.proj, mu);
        me.next.abort(); // ce calcul ne sert plus
        me.next = null;
        if (pending) load((me.proj = pending), me.scene || pending.song[me.block].scene);
      }
      if (s) cancel(s);
      else s = me.solo = { proj: me.proj, on: false, pending: false };
      s.mu = mu;
      if (pending) (s.proj = pending), (s.dirty = true);
      s.leaving = false;
      if (s.on) SS.audio.applyAllFx(s.proj);
      prepare(s.proj, mu).then(() => play() === me && me.solo === s && s.mu === mu && !s.leaving && compute(me, s, s.proj, mu, (b, at) => engage(me, s, b, at)));
      s.pending = true;
    }

    function cancel(s) {
      if (s.ctrl) s.ctrl.abort();
      clearTimeout(s.timer);
      clearInterval(s.retry);
      s.pending = false;
    }

    /** Chanson refaite pendant le direct. Seul `mu` a changé : pris au vol ; sinon le groupe est recalculé. */
    function update(built) {
      const me = play();
      const s = me && me.solo;
      if (!s || built.scenes.length !== s.proj.scenes.length) return false;
      built.playMode = 'song';
      adopt(built, s.proj, s.mu);
      load(built, me.scene || built.song[me.block].scene);
      const same = rest(built, s.mu) === rest(s.proj, s.mu);
      prepare(built, s.mu).then(() => {
        if (play() !== me || me.solo !== s) return;
        load(built, me.scene || built.song[me.block].scene);
        s.proj = me.proj = built;
        if (!s.on || !same) s.dirty = true;
        if (s.on) {
          if (s.backing) s.backing.only = new Set(idsOf(built, s.mu));
          if (!same) SS.audio.applyAllFx(built);
          // sinon seules les tranches de `mu` : rebrancher le Master à chaque réglage s'entendait
          built.tracks.forEach((t) => {
            if (P().playerOfTrack(t) !== s.mu) return;
            SS.audio.setTrackGain(t, t.volume);
            SS.audio.applyFx(t);
            SS.audio.applyMix(t);
          });
        }
        if (s.leaving) {
          cancel(s);
          s.leaving = false;
          off();
        } else if (!same) {
          cancel(s);
          compute(me, s, built, s.mu, (b, at) => engage(me, s, b, at));
        }
        changed();
      });
      return true;
    }

    function off() {
      const me = play();
      const s = me && me.solo;
      if (!s || s.leaving) return;
      cancel(s);
      if (!s.on) {
        me.solo = null;
        return changed();
      }
      s.leaving = true;
      compute(me, s, s.proj, null, (backing, { block, step, dt }) => {
        const song = !me.scene;
        const proj = s.proj;
        const sd = stepSec(proj, sceneOf(proj, me.scene || proj.song[block].scene));
        const sec = backing.secOf(step * sd, song ? block : 0);
        if (!backing.chunks) backing.chunks = [{ start: 0, buf: backing.buffer }];
        const ctx = player().ctx;
        player().play(backing, {
          blocks: song ? proj.song.length : 0,
          block,
          from: sec,
          at: ctx.currentTime + Math.max(0.02, dt - lat(ctx)),
          onBlock: (i) => play() === me && ((me.block = i), changed()),
          onEnd: me.onEnd,
        });
        s.timer = setTimeout(() => {
          if (play() !== me) return;
          SS.audio.stop();
          me.live = false;
          me.block = block;
          me.proj = proj;
          me.solo = null;
          me.ctrl.abort();
          me.ctrl = s.ctrl;
          changed();
        }, dt * 1000);
      });
    }

    function drop() {
      const me = play();
      if (!me || !me.solo) return;
      cancel(me.solo);
      if (me.solo.on) SS.audio.stop();
      me.solo = null;
    }

    return { on, off, update, drop };
  }

  return { create };
})();
