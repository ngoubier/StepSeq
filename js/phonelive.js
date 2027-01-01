/*
 * Téléphone : pendant le sound design (feuille des sons ou Réglages ouverts), le musicien joue seul, en direct avec le
 * moteur (js/audio.js) : chaque changement s'entend tout de suite et rien n'est à recalculer. À la fermeture, le
 * groupe revient (écoute calculée à l'avance, js/prelisten.js). Les deux passages se font sur un temps.
 *
 *   const live = SS.phoneLive.create({ play, player, swapStart, rate, changed })  // pour js/phone.js
 *   live.on(mu)          // `mu` seul, en direct (play.live devient vrai)
 *   live.update(built)   // son ou réglages changés : pris au vol
 *   live.off()           // le groupe revient
 *   live.drop()          // lecture arrêtée ou refaite : tout est abandonné
 *
 * Entre le premier temps choisi et le départ du moteur (engaging), l'écoute calculée est déjà programmée pour
 * s'arrêter : on ne revient plus en arrière, changements et fermeture sont pris au départ.
 *
 * L'état est dans play.solo = { mu, on, engaging, full (la chanson entière), proj (la même, les autres muets) }.
 */
window.SS = window.SS || {};
SS.phoneLive = (() => {
  const START = 0.08; // délai de départ du moteur (SS.audio : begin)
  const MARGIN = 0.2; // avance en plus du moteur : un réglage occupe la page sans bousculer le tempo
  const lat = (c) => (c ? c.outputLatency || c.baseLatency || 0 : 0);

  function create({ play, player, swapStart, rate, changed }) {
    const P = () => SS.phoneSong;
    const idsOf = (proj, mu) => proj.tracks.filter((t) => P().playerOfTrack(t) === mu).map((t) => t.id);
    const sceneOf = (proj, id) => proj.scenes.find((x) => x.id === id);
    const total = (proj, sc) => Math.max(1, sc.bars * SS.stepsPerBar(proj));
    const stepSec = (proj, sc) => 15 / SS.tempoOf(proj, sc);
    const load = (proj, id) => SS.loadScene(proj, id, { commit: false });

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

    /** La chanson où seul `mu` s'entend (même s'il était coupé dans le mixage d'écoute). */
    function soloOf(me, full, mu) {
      const p = JSON.parse(JSON.stringify(full));
      p.playMode = 'song';
      load(p, me.scene || p.song[me.block].scene);
      p.tracks.forEach((t) => {
        t.mute = P().playerOfTrack(t) !== mu;
        t.solo = false;
      });
      return p;
    }

    /** Le prochain temps après `lead` secondes : { block, step, dt }, ou null. */
    function nextBeat(me, proj, lead) {
      const now = where(me);
      if (!now) return null;
      const song = !me.scene;
      const sc = sceneOf(proj, me.scene || proj.song[now.block].scene);
      let block = now.block;
      let step = Math.ceil((now.step + lead / stepSec(proj, sc)) / 4) * 4;
      const len = song ? total(proj, sc) * proj.song[block].repeat : 0;
      const over = song && step >= len && block + 1 < proj.song.length;
      const dt = ((over ? len : step) - now.step) * stepSec(proj, sc);
      if (over) (block += 1), (step = 0);
      return { block, step, dt };
    }

    /** Le moteur prend la suite, sur un temps. */
    function engage(me, s) {
      const at = nextBeat(me, s.proj, START + 0.1);
      if (!at) return void (s.retry = setTimeout(() => play() === me && me.solo === s && engage(me, s), 100)); // juste après un raccord
      const { block, step, dt } = at;
      s.engaging = true;
      player().stopAt(player().ctx.currentTime + Math.max(0, dt - lat(player().ctx)));
      s.timer = setTimeout(() => {
        if (play() !== me || me.solo !== s) return;
        const song = !me.scene;
        const sc = sceneOf(s.proj, me.scene || s.proj.song[block].scene);
        const t = total(s.proj, sc);
        load(s.proj, sc.id);
        const opts = { from: step % t, margin: MARGIN };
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
        s.engaging = false;
        SS.audio.start(() => s.proj, () => {}, opts);
        if (s.closing) off();
        changed();
      }, Math.max(0, dt - START - lat(SS.audio.ctx)) * 1000);
    }

    function on(mu) {
      const me = play();
      if (!me || !me.proj || me.calc != null || me.passage || me.noSmp || (me.live && !me.solo)) return;
      let s = me.solo;
      if (s) s.closing = false;
      if (s && s.mu === mu && !s.leaving) return;
      let full = s ? s.full : me.proj;
      if (me.next) {
        // un son changé dont le calcul n'est pas fini : c'est lui que l'on règle, ce calcul ne sert plus
        if (me.nextProj) full = adopt(me.nextProj, full, mu);
        me.next.abort();
        me.next = null;
      }
      if (s && !s.engaging) cancel(s);
      else if (!s) s = me.solo = { on: false };
      s.mu = mu;
      s.leaving = false;
      s.full = me.proj = full;
      const next = soloOf(me, full, mu);
      s.proj = next;
      prepare(next, mu).then(() => {
        if (play() !== me || me.solo !== s || s.proj !== next || s.leaving) return;
        if (s.on) apply(next, mu);
        else if (!s.engaging) engage(me, s);
        changed();
      });
    }

    function cancel(s) {
      if (s.ctrl) s.ctrl.abort();
      clearTimeout(s.timer);
      clearInterval(s.retry);
    }

    /** Les tranches du musicien suivent ses réglages (le reste du moteur ne bouge pas). */
    function apply(proj, mu) {
      proj.tracks.forEach((t) => {
        if (P().playerOfTrack(t) !== mu) return;
        SS.audio.setTrackGain(t, t.volume);
        SS.audio.applyFx(t);
        SS.audio.applyMix(t);
      });
    }

    function update(built) {
      const me = play();
      const s = me && me.solo;
      if (!s || built.scenes.length !== s.full.scenes.length) return false;
      built.playMode = 'song';
      adopt(built, s.full, s.mu);
      load(built, me.scene || built.song[me.block].scene);
      s.full = built;
      const next = soloOf(me, built, s.mu);
      prepare(next, s.mu).then(() => {
        if (play() !== me || me.solo !== s || s.full !== built) return;
        s.proj = next;
        me.proj = built;
        if (s.on) apply(next, s.mu);
        if (s.leaving) {
          cancel(s);
          s.leaving = false;
          off();
        } else if (!s.on && !s.engaging) engage(me, s);
        changed();
      });
      return true;
    }

    /** Le groupe revient : calculé d'un peu devant, il reprend sur un temps dès qu'il est prêt. */
    function off() {
      const me = play();
      const s = me && me.solo;
      if (!s || s.leaving) return;
      if (s.engaging) return void (s.closing = true);
      cancel(s);
      if (!s.on) {
        // le moteur n'avait pas encore pris la suite : l'écoute calculée reprend (son changé compris)
        me.solo = null;
        return changed(s.full);
      }
      s.leaving = true;
      const song = !me.scene;
      const full = JSON.parse(JSON.stringify(s.full));
      const { from, at } = song ? swapStart(full, null) : { from: 0, at: null };
      load(full, me.scene || full.song[from].scene);
      const ctrl = (s.ctrl = new AbortController());
      let backing = null;
      let done = false;
      const go = () => {
        if (done || !backing || play() !== me || ctrl.signal.aborted) return;
        const beat = nextBeat(me, full, 0.3);
        if (!beat) return;
        const { block, step, dt } = beat;
        const sc = sceneOf(full, me.scene || full.song[block].scene);
        const sec = backing.secOf((song ? step : step % total(full, sc)) * stepSec(full, sc), song ? block : 0);
        if (sec < 0) return; // le calcul commence plus loin : on l'y attend
        const last = backing.chunks && backing.chunks[backing.chunks.length - 1];
        if (!backing.buffer && !(last && last.start + last.buf.duration >= sec + 2)) return;
        done = true;
        clearInterval(s.retry);
        if (!backing.chunks) backing.chunks = [{ start: 0, buf: backing.buffer }];
        const ctx = player().ctx;
        player().play(backing, {
          blocks: song ? full.song.length : 0,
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
          me.proj = full;
          me.solo = null;
          me.ctrl.abort();
          me.ctrl = ctrl;
          changed();
        }, dt * 1000);
      };
      s.retry = setInterval(go, 100);
      const got = (b) => {
        backing = b;
        go();
      };
      SS.preListen.render(full, song ? 'song' : 'scene', from, { at, signal: ctrl.signal, ctx: player().ctx, fed: () => backing && (player().fed(), go()), ready: got, sampleRate: rate, trust: 0.75, margin: 3 }).then(got, (e) => {
        if (ctrl.signal.aborted) return;
        console.warn('retour du groupe', e);
        clearInterval(s.retry);
      });
      changed();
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
