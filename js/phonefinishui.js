/*
 * Téléphone : « Finir le son », l'écran (bouton du Mixeur, feuille Avant | Après, ligne « Finition » d'Exporter).
 *   SS.phoneFinishUi(ctx) → { button, label, open, play, side, choose, keep, closed }
 *     ctx : l'état et les fonctions de js/phone.js (S, $, closeSheet, stopPlay, audio : son contexte audio, saveSong, after)
 *   button()       le bouton sous les tranches du Mixeur ; label(r) : « Équilibré », ou « Aucune »
 *   open(song)     la feuille : la chanson ouverte, ou song, une chanson de « Mes chansons » (depuis Exporter)
 *   play, side(k), choose(k), keep   les boutons de la feuille ; closed() : elle se ferme (calcul et écoute arrêtés)
 * La chanson n'est calculée qu'une fois (js/phonefinish.js) ; les quatre sons tournent ensemble, un seul s'entend : on
 * passe de l'un à l'autre sans couper la musique. Le dernier résultat est gardé tant que la chanson ne change pas.
 * Utilisé par js/phone.js et js/phoneactions.js. Test : node tests/e2e/phone-finition.js.
 */
window.SS = window.SS || {};

SS.phoneFinishUi = (ctx) => {
  const F = SS.phoneFinish;
  const P = SS.phoneSong;
  const { S, $, closeSheet, stopPlay, audio, saveSong, after } = ctx;
  const BARS = 45; // traits de la forme d'onde
  const TIP = 'StepSeq écoute ta chanson, puis règle son volume, ses graves, sa clarté et sa densité. Doux garde de l’air entre les passages calmes et forts ; Équilibré prend le volume habituel du style ; Puissant est plus fort et plus serré. Avant : sans finition (Garder avec Avant l’enlève). Si tu changes la chanson ensuite, le volume est recalé à l’export.';
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  /** Le dernier résultat : { key, clips: { avant, doux… : { left, right, bars, drive } }, mid, secs, names }. */
  let done = null;
  /** La feuille ouverte : { song, r, key, side, k, ctrl, on, t0, srcs, gains, raf }. */
  let M = null;

  const label = (r) => {
    const f = r && F.clean(r.finish);
    return f ? F.KINDS.find((x) => x.id === f.k).label : 'Aucune';
  };
  function button() {
    const f = F.clean(S.recipe.finish);
    const off = P.players(S.recipe).length && S.recipe.scenes.length ? '' : ' disabled';
    return f
      ? `<button class="ph-fin ok" data-act="fin"${off}><i>✓</i>Son fini<span>${label(S.recipe)} ›</span></button>`
      : `<button class="ph-fin" data-act="fin"${off}><i>✦</i>Finir le son</button>`;
  }

  /* ---------- Calcul ---------- */
  /** Le passage à écouter : la fin de la scène calme, le début de la forte, en mesures entières. */
  function passage(L, proj) {
    const bar = (proj.timeSig[0] * 4 / proj.timeSig[1]) * (60 / proj.tempo) * L.sr;
    const bars = (secs, max) => Math.min(max, Math.max(1, Math.round((secs * L.sr) / bar)) * bar);
    return [Math.round(L.mid - (L.mid > L.from ? bars(5, L.mid - L.from) : 0)), Math.round(L.mid + bars(11, L.to - L.mid))];
  }
  function clip(x, a, z) {
    const left = x.left.slice(a, z);
    const right = x.right.slice(a, z);
    const w = Math.floor(left.length / BARS);
    const bars = Array.from({ length: BARS }, (_, i) => {
      let e = 0;
      for (let j = i * w; j < (i + 1) * w; j += 4) e += left[j] * left[j] + right[j] * right[j];
      return Math.sqrt((e * 2) / w);
    });
    return { left, right, bars, drive: x.drive };
  }
  async function compute(me, show) {
    const bare = { ...me.r, finish: undefined };
    const proj = P.build(bare, { id: 'telephone', title: 'Finition' });
    const signal = me.ctrl.signal;
    const L = await F.listen(proj, bare, { signal, onProgress: (p) => show(p * 0.8) });
    const [a, z] = passage(L, proj);
    const master = SS.masterParams(proj);
    const clips = { avant: clip(await F.pass(L, master), a, z) };
    let n = 0;
    await Promise.all(F.KINDS.map(async ({ id }) => {
      clips[id] = clip(await F.tune(L, F.shape(master, id), F.target(proj, id), signal), a, z);
      show(0.8 + (0.2 * ++n) / F.KINDS.length);
    }));
    const song = F.excerpt(proj, bare);
    const nameOf = (b) => (proj.scenes.find((x) => x.id === b.scene) || { name: '' }).name;
    return { key: me.key, clips, mid: (L.mid - a) / (z - a), secs: (z - a) / L.sr, names: song.map(nameOf) };
  }

  /* ---------- La feuille ---------- */
  function sheet(html) {
    document.querySelectorAll('.ph-veil').forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet ph-finsheet" role="dialog" aria-label="Finir le son"><h3>Finir le son </h3>${html}</div>`;
    el.querySelector('h3').appendChild(SS.helpTip(TIP, 'Finir le son'));
    document.body.appendChild(el);
    return el;
  }
  async function open(song = null) {
    closeSheet();
    stopPlay();
    const r = P.clean(song ? song.phone : S.recipe);
    P.useMeter(r);
    const f = F.clean(r.finish);
    const me = (M = { song, r, key: F.keyOf(r), side: 'apres', k: f ? f.k : 'equilibre', ctrl: new AbortController(), on: false, t0: 0, srcs: [], gains: {}, raf: 0 });
    audio(); // le contexte audio naît dans le toucher (ou se réveille)
    if (!done || done.key !== me.key) {
      done = null;
      const el = sheet('<div class="ph-meta" id="phFinMsg" role="status">J’écoute ta chanson… 0 %</div><div class="ph-prog"><i id="phFinBar"></i></div><button class="ph-more" data-act="finno">Annuler</button>');
      const show = (p) => {
        if (M !== me) return;
        el.querySelector('#phFinMsg').textContent = `J’écoute ta chanson… ${Math.round(p * 100)} %`;
        /** @type {HTMLElement} */ (el.querySelector('#phFinBar')).style.width = `${Math.round(p * 100)}%`;
      };
      try {
        const res = await compute(me, show);
        if (M !== me) return;
        done = res;
      } catch (e) {
        if (M !== me || e.name === 'AbortError') return;
        console.warn('finition', e);
        el.querySelector('#phFinMsg').textContent = e.unsupported ? `Pas de finition : ${e.message}` : 'La chanson n’a pas pu être écoutée.';
        return;
      }
    }
    sheet(`<div class="ph-finpl"><button data-act="finplay" aria-label="Écouter">${PLAY}</button><div><div class="w">${'<i></i>'.repeat(BARS)}</div>
        <div class="n">${done.names.map((n, i) => `<span style="flex:${done.names.length < 2 ? 1 : i ? 1 - done.mid : done.mid}">${SS.esc(n)}</span>`).join('')}</div></div></div>
      <div class="ph-seg ph-finab"><button data-act="finab" data-k="avant">Avant</button><button data-act="finab" data-k="apres">Après</button></div>
      <div class="ph-finca">${F.KINDS.map((x) => `<button data-act="finca" data-k="${x.id}"><b>${x.label}</b><small>${x.sub}</small></button>`).join('')}</div>
      <button class="ph-next" data-act="finok">Garder</button><button class="ph-more" data-act="finno">Annuler</button>`);
    paint();
  }
  const heard = () => (M.side === 'avant' ? 'avant' : M.k);
  function paint() {
    if (!M || !$('.ph-finab')) return;
    const bars = done.clips[heard()].bars;
    const top = Math.max(0.01, ...Object.values(done.clips).flatMap((c) => c.bars)); // même échelle : on voit aussi le volume
    document.querySelectorAll('.ph-finpl .w i').forEach((/** @type {HTMLElement} */ x, i) => (x.style.height = `${Math.max(6, Math.round((bars[i] / top) * 100))}%`));
    const mark = (q, k) => document.querySelectorAll(q).forEach((/** @type {HTMLElement} */ b) => {
      b.classList.toggle('on', b.dataset.k === k);
      b.setAttribute('aria-pressed', String(b.dataset.k === k));
    });
    mark('.ph-finab button', M.side);
    mark('.ph-finca button', M.k);
    $('.ph-finca').classList.toggle('dim', M.side === 'avant');
    const now = M.on ? audio().currentTime : 0;
    Object.entries(M.gains).forEach(([k, g]) => g.gain.setTargetAtTime(k === heard() ? 1 : 0, now, 0.012));
  }

  /* ---------- Écoute ---------- */
  function stop() {
    if (!M) return;
    cancelAnimationFrame(M.raf);
    M.srcs.forEach((s) => s.stop());
    Object.values(M.gains).forEach((g) => g.disconnect());
    Object.assign(M, { on: false, srcs: [], gains: {} });
  }
  function play() {
    if (!M || !done) return;
    const btn = $('.ph-finpl button');
    if (M.on) {
      stop();
      document.querySelectorAll('.ph-finpl .w i.p').forEach((x) => x.classList.remove('p'));
      btn.innerHTML = PLAY;
      btn.setAttribute('aria-label', 'Écouter');
      return;
    }
    const ac = audio();
    M.t0 = ac.currentTime + 0.05;
    Object.entries(done.clips).forEach(([k, c]) => {
      const buf = ac.createBuffer(2, c.left.length, 44100);
      buf.copyToChannel(c.left, 0);
      buf.copyToChannel(c.right, 1);
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = (M.gains[k] = ac.createGain());
      g.gain.value = k === heard() ? 1 : 0;
      src.connect(g).connect(ac.destination);
      src.start(M.t0);
      M.srcs.push(src);
    });
    M.on = true;
    btn.innerHTML = PAUSE;
    btn.setAttribute('aria-label', 'Arrêter');
    const me = M;
    const bars = [...document.querySelectorAll('.ph-finpl .w i')];
    const tick = () => {
      if (M !== me || !me.on) return;
      const at = (Math.max(0, ac.currentTime - me.t0) % done.secs) / done.secs;
      bars.forEach((x, i) => x.classList.toggle('p', i / BARS < at));
      me.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  function side(k) {
    if (!M) return;
    M.side = k;
    paint();
  }
  function choose(k) {
    if (!M) return;
    M.k = k;
    M.side = 'apres';
    paint();
  }
  /** Garder : la finition choisie, ou aucune (Avant). */
  async function keep() {
    if (!M || !done) return;
    const { song, r, key } = M;
    const k = heard();
    const f = k === 'avant' ? null : F.clean({ k, drive: done.clips[k].drive, key });
    closeSheet();
    if (!song) {
      if (f) S.recipe.finish = f;
      else delete S.recipe.finish;
      return after(null);
    }
    if (f) r.finish = f;
    else delete r.finish;
    await saveSong(song, r);
    after(song);
  }
  function cancel() {
    const song = M && M.song;
    closeSheet();
    if (song) after(song);
  }
  function closed() {
    if (!M) return;
    M.ctrl.abort();
    stop();
    M = null;
  }

  return { button, label, open, play, side, choose, keep, cancel, closed };
};
