/*
 * js/phonedirect.js — écran « Direct » du téléphone : lancer les scènes en direct, au doigt ou au clavier MIDI.
 *
 * Plein écran au-dessus de la page : un gros bouton par scène (deux colonnes), ■, réglage du départ, l'ordre joué et
 * « Garder l'ordre ». Le son passe par js/sceneloops.js : chaque scène est calculée d'avance en boucle, puis enchaînée
 * pile au départ suivant (pas de calcul au moment du changement).
 *
 *   SS.phoneDirect.open({ ctx, scenes: [{ key, label, color, bars }], beats, render(key, signal, onPc), onKeep(order), onClose })
 *   SS.phoneDirect.close() · SS.phoneDirect.isOpen() · SS.phoneDirect.api() (tests : le lecteur de js/sceneloops.js)
 *
 * Utilisé par js/phone.js (bouton « ▶ Direct » de l'écran Scènes).
 */
window.SS = window.SS || {};
SS.phoneDirect = (() => {
  const QKEY = 'ss.phone.direct.quant';
  let el = null;
  let lp = null;
  let o = null;
  let raf = 0;
  let midiPrev = null;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function savedQuant() {
    try {
      return localStorage.getItem(QKEY) || '1';
    } catch (e) {
      return '1';
    }
  }

  function render() {
    if (!el) return;
    const st = lp.state();
    const h = lp.heard();
    const now = lp.playing() && h ? h.key : null;
    el.querySelector('.pd-pads').innerHTML = o.scenes.map((sc) => {
      const ready = lp.ready(sc.key);
      const pc = lp.progress(sc.key);
      const cls = ['pd-pad', now === sc.key ? 'playing' : '', st.queued === sc.key ? 'queued' : '', ready ? '' : 'calc'].join(' ');
      return `<button class="${cls}" data-key="${esc(sc.key)}" style="--c:${sc.color}"><i class="pd-fill"></i><b>${esc(sc.label)}</b><small>${sc.bars} mes.${ready ? '' : ` · ${pc ? pc + ' %' : '…'}`}</small></button>`;
    }).join('') + `<button class="pd-pad pd-stop${st.stopAsked ? ' queued' : ''}" data-stop="1" aria-label="Arrêter à la fin de la mesure">■</button>`;
    const ord = lp.order();
    const tot = ord.reduce((a, b) => a + (byKey(b.scene) ? byKey(b.scene).bars : 1) * b.repeat, 0) || 1;
    el.querySelector('.pd-order').innerHTML = ord.length
      ? ord.map((b) => {
        const sc = byKey(b.scene);
        return sc ? `<span class="pd-o" style="--c:${sc.color};flex:${(sc.bars * b.repeat) / tot} 1 0">${esc(sc.label)}${b.repeat > 1 ? ' ×' + b.repeat : ''}</span>` : '';
      }).join('')
      : '<span class="pd-empty">–</span>';
    el.querySelector('[data-pd="keep"]').disabled = !ord.length;
    el.querySelector('.pd-play').classList.toggle('on', lp.playing());
    el.querySelector('.pd-play').textContent = lp.playing() ? '■' : '▶';
  }
  const byKey = (k) => o.scenes.find((s) => s.key === k);

  function frame() {
    raf = requestAnimationFrame(frame);
    if (!el) return;
    const h = lp.heard();
    const key = lp.playing() && h ? h.key : null;
    if (key !== frame.key) {
      frame.key = key;
      render();
    }
    el.querySelectorAll('.pd-pad').forEach((b) => {
      const f = b.querySelector('.pd-fill');
      if (f) f.style.width = h && b.dataset.key === h.key ? `${h.frac * 100}%` : '0';
    });
    const beats = el.querySelectorAll('.pd-beats i');
    const sc = h && byKey(h.key);
    const beat = sc ? Math.floor((h.frac * sc.bars * beats.length) % beats.length) : -1;
    beats.forEach((b, i) => b.classList.toggle('on', i === beat));
  }

  function launch(key) {
    if (!byKey(key)) return;
    lp.launch(key);
  }

  function open(opts) {
    if (el) close();
    o = opts;
    lp = SS.sceneLoops.create({ ctx: o.ctx, render: o.render, bars: (k) => (byKey(k) || {}).bars || 1, beats: o.beats || 4, onChange: render });
    lp.setQuant(savedQuant());
    el = document.createElement('div');
    el.className = 'pd-screen';
    el.innerHTML = `<div class="pd-top"><button class="ph-back" data-pd="back" aria-label="Retour">‹</button><span class="ph-title">Direct</span><button class="ph-ic play pd-play" data-pd="play" aria-label="Lecture ou arrêt">▶</button></div>
      <div class="pd-sub"><span class="pd-beats">${Array.from({ length: o.beats || 4 }, (_, i) => `<i class="${i ? '' : 'one'}"></i>`).join('')}</span><span class="pd-sp"></span>
        <select class="pd-quant" aria-label="Départ">${SS.sceneLive.QUANTS.map(([v, l]) => `<option value="${v}">${esc(l.replace('toutes les ', ''))}</option>`).join('')}</select></div>
      <div class="pd-pads"></div>
      <div class="pd-order"></div>
      <div class="pd-foot"><button class="ph-more" data-pd="clear">Effacer</button><button class="ph-next" data-pd="keep" data-act="dkeep">✓ Garder l’ordre</button></div>`;
    const sel = el.querySelector('.pd-quant');
    sel.value = lp.state().quant;
    sel.addEventListener('change', () => {
      lp.setQuant(sel.value);
      try {
        localStorage.setItem(QKEY, sel.value);
      } catch (e) {
        /* ignore */
      }
    });
    if (SS.helpTip) el.querySelector('.pd-sub').append(SS.helpTip('Touche une scène : elle clignote puis démarre au prochain départ, et tourne en boucle. ■ : arrêt à la fin de la mesure. Un clavier MIDI déjà branché (Jouer) lance aussi les scènes : Do = 1re, Do♯ = 2e… « Garder l’ordre » range ce que tu as joué dans Scènes.', 'Direct'));
    el.querySelector('.pd-pads').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.pd-pad');
      if (!b) return;
      if (b.dataset.stop) lp.stop();
      else launch(b.dataset.key);
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pd]');
      if (!b) return;
      const a = b.dataset.pd;
      if (a === 'back') close(true);
      else if (a === 'play') (lp.playing() ? lp.stop() : launch(lp.state().cur || o.scenes[0].key));
      else if (a === 'clear') lp.clearOrder();
      else if (a === 'keep') {
        const ord = lp.order();
        if (ord.length && o.onKeep) o.onKeep(ord);
      }
    });
    document.body.append(el);
    document.body.classList.add('pd-open');
    lp.prepare(o.scenes.map((s) => s.key));
    if (SS.midiIn && SS.midiIn.granted()) {
      midiPrev = SS.midiIn.handler();
      SS.midiIn.start((m) => {
        if (m && m.type === 'on' && o.scenes[m.note % 12]) launch(o.scenes[m.note % 12].key);
      });
    }
    render();
    frame();
  }

  function close(user) {
    if (!el) return;
    cancelAnimationFrame(raf);
    lp.dispose();
    el.remove();
    el = null;
    document.body.classList.remove('pd-open');
    if (midiPrev && SS.midiIn) SS.midiIn.start(midiPrev);
    midiPrev = null;
    const cb = o.onClose;
    o = null;
    if (cb) cb(!!user);
  }

  return { open, close, isOpen: () => !!el, api: () => lp };
})();
