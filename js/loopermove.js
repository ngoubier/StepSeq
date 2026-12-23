/*
 * Looper sur téléphone, bouton 📱 : jouer du filtre et de la résonance en bougeant le téléphone. Avant/arrière = filtre
 * (vers soi : étouffé, au loin : aigu et fin), gauche/droite = résonance (courbe : SS.phoneTilt.move). La position au
 * moment d'allumer est le zéro ; toucher le bandeau en prend un nouveau ; 🔒 fige le réglage. Sur le son joué aux pads,
 * une couche ou tout le Looper : un filtre par piste (SS.audio.liveMove), débranché dès qu'on éteint. Rien n'est
 * enregistré.
 *
 * Expose SS.looperMove(ctx), ctx = { button, band, toast, layers(), tracks(cible, couche), render() } : rend
 * { toggle(on?), apply(), refresh(), pick(couche), set(o), state(), on() }. Utilisé par js/looperpanel.js.
 */
window.SS = window.SS || {};
SS.looperMove = (ctx) => {
  const st = { on: false, target: 'sound', layer: null, fb: 0, lr: 0, hold: false };
  const applied = new Map(); // id de piste -> piste filtrée
  let timer = 0;
  let raf = 0;
  let silent = 0;
  const supported = () => !!(SS.phoneTilt && SS.phoneTilt.supported());

  /** Met le réglage du moment sur les pistes visées et débranche celles qui ne le sont plus. */
  function apply() {
    if (!st.on) return;
    if (st.layer && !ctx.layers().includes(st.layer)) {
      st.layer = null;
      if (st.target === 'layer') st.target = 'sound';
    }
    const f = SS.phoneTilt.move(st.fb, st.lr);
    const want = new Map(ctx.tracks(st.target, st.layer).map((t) => [t.id, t]));
    applied.forEach((t, id) => {
      if (!want.has(id)) SS.audio.liveMove(t, null);
    });
    applied.clear();
    want.forEach((t, id) => {
      SS.audio.liveMove(t, f);
      applied.set(id, t);
    });
  }
  const label = () => {
    const pc = (v) => Math.round(Math.abs(v) * 100) + ' %';
    const t = st.fb === 0 ? 'son normal' : `${st.fb < 0 ? 'étouffé' : 'aigu'} ${pc(st.fb)} · réso ${Math.round((SS.phoneTilt.move(st.fb, st.lr).q / 18) * 100)} %`;
    return (st.hold ? 'figé : ' : '') + t;
  };
  function paint() {
    const dot = ctx.band.querySelector('.lp-mvdot');
    if (!dot) return;
    // le point reste entier dans le cadre, même à fond (rayon 16 px)
    const at = (v) => `calc(16px + (100% - 32px) * ${v.toFixed(3)})`;
    /** @type {HTMLElement} */ (dot).style.left = at((st.lr + 1) / 2);
    /** @type {HTMLElement} */ (dot).style.top = at((1 - st.fb) / 2);
    ctx.band.querySelector('.lp-mvval').textContent = label();
  }
  /** Le bandeau : choix de la cible, 🔒 et le point. */
  function refresh() {
    ctx.button.hidden = !supported() && !st.on;
    ctx.button.classList.toggle('on', st.on);
    ctx.button.setAttribute('aria-pressed', String(st.on));
    ctx.band.hidden = !st.on;
    if (!st.on) return;
    apply();
    const b = (t, txt) => `<button type="button" class="btn${st.target === t ? ' on' : ''}" data-t="${t}">${txt}</button>`;
    ctx.band.querySelector('.lp-mvtgt').innerHTML = b('sound', 'Ce son') + b('layer', st.layer ? SS.esc(st.layer.name) : 'Couche…') + b('all', 'Tout');
    ctx.band.querySelector('.lp-mvlock').classList.toggle('on', st.hold);
    paint();
  }
  function onTilt({ fb, lr }) {
    if (!st.on || st.hold) return;
    st.fb = fb;
    st.lr = lr;
    apply();
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        paint();
      });
  }
  function off() {
    if (!st.on) return;
    st.on = false;
    clearInterval(timer);
    clearTimeout(silent);
    if (SS.phoneTilt) SS.phoneTilt.stop();
    applied.forEach((t) => SS.audio.liveMove(t, null));
    applied.clear();
    Object.assign(st, { fb: 0, lr: 0, hold: false, target: 'sound', layer: null });
  }
  async function toggle(want = !st.on) {
    if (!want) {
      off();
      return ctx.render();
    }
    if (st.on) return;
    if (!SS.phoneTilt) return ctx.toast('Bouger le téléphone : seulement dans la page téléphone.', 3000);
    SS.audio.ensureCtx();
    if (!(await SS.phoneTilt.start(onTilt))) return ctx.toast('L’inclinaison du téléphone est refusée.', 3000);
    st.on = true;
    // les pistes changent (nouvelle couche, autre son) même quand le téléphone ne bouge pas
    timer = setInterval(apply, 150);
    silent = setTimeout(() => {
      if (st.on && !SS.phoneTilt.seen()) {
        ctx.toast('Ce téléphone ne donne pas son inclinaison.', 3500);
        toggle(false);
      }
    }, 1500);
    ctx.render();
  }
  /** Toucher une couche (📱 allumé) : le mouvement n'agit que sur elle. */
  function pick(layer) {
    if (!st.on || !layer) return;
    st.layer = layer;
    st.target = 'layer';
    ctx.render();
  }

  ctx.band.innerHTML =
    '<div class="lp-mvbar"><span>Sur</span><span class="lp-mvtgt"></span><button type="button" class="btn lp-mvlock" aria-label="Figer le réglage">🔒</button><span class="lp-mvhelp"></span></div>' +
    '<div class="lp-mvpad"><i class="lp-mvv"></i><i class="lp-mvh"></i><span class="lp-mvt">▲ aigu</span><span class="lp-mvb">▼ étouffé</span><span class="lp-mvl">◀ sans résonance</span><span class="lp-mvr">résonance ▶</span><b class="lp-mvdot"></b><em class="lp-mvval"></em></div>';
  ctx.band.querySelector('.lp-mvhelp').append(SS.helpTip('Avant / arrière : le filtre (vers soi le son est étouffé, au loin il devient aigu et fin). Gauche / droite : la résonance. La position au moment d’allumer est le zéro : toucher le cadre en prend un nouveau. Sur : le son joué aux pads, une couche (la toucher) ou tout le Looper. 🔒 fige le réglage, on peut alors reposer le téléphone. Rien n’est enregistré.', 'Bouger le téléphone'));
  ctx.button.addEventListener('click', () => toggle());
  ctx.band.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;
    if (el.closest('.lp-mvlock')) st.hold = !st.hold;
    else if (el.closest('[data-t]')) {
      const t = /** @type {HTMLElement} */ (el.closest('[data-t]')).dataset.t;
      if (t === 'layer' && !st.layer) return ctx.toast('Touche une couche.', 2000);
      st.target = t;
    } else if (el.closest('.lp-mvpad')) {
      SS.phoneTilt.rezero();
      Object.assign(st, { fb: 0, lr: 0, hold: false });
    } else return;
    ctx.render();
  });

  return {
    toggle,
    apply,
    refresh,
    pick,
    on: () => st.on,
    /** Claude, tests : { cible: 'son' | 'tout' | couche (objet), filtre: -1…1, resonance: -1…1, figer }. */
    set: (o) => {
      if (!st.on) return;
      if (o.layer) Object.assign(st, { layer: o.layer, target: 'layer' });
      if (o.target) st.target = o.target;
      if (o.fb != null) st.fb = Math.max(-1, Math.min(1, +o.fb || 0));
      if (o.lr != null) st.lr = Math.max(-1, Math.min(1, +o.lr || 0));
      if (typeof o.hold === 'boolean') st.hold = o.hold;
      ctx.render();
    },
    state: () => (st.on ? { cible: st.target === 'layer' ? st.layer && st.layer.name : st.target === 'all' ? 'tout' : 'ce son', filtre: st.fb, resonance: st.lr, fige: st.hold, pistes: applied.size } : null),
  };
};
