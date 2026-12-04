/*
 * Échantillonneur, pads d'effets du mode Boucle (Flex Beat de la MPC, js/sampler.js) : la colonne de droite de la
 * fenêtre de la piste quand elle est en mode Boucle.
 *   - 8 pads : Bégaie 1/16, Bégaie 1/8, À l'envers, Scratch, Coupure, Filtre, Arrêt (de bande), Silence ; tenus
 *     (souris ou clavier 1 2 3 4 / A Z E R) pendant la lecture, ils changent ce que joue la boucle ;
 *   - ● Enregistrer : pendant la lecture de la scène en boucle, l'effet tenu s'écrit dans la piste (des notes 0–7,
 *     propres à la scène), comme un geste de la console Live ; une prise = une étape Ctrl+Z ; Effacer les retire.
 * SS.samplerFx.build(host) -> { box, render, key, keyUp, stop } ; host : { track(), changed(), renderTrack() }.
 */
window.SS = window.SS || {};

SS.samplerFx = (() => {
  const SM = () => SS.sampler;
  const el = (tag, cls, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null) continue;
      if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    kids.flat().forEach((k) => k != null && n.append(k));
    return n;
  };
  const KEYS = ['1', '2', '3', '4', 'a', 'z', 'e', 'r'];
  const HUES = ['--c-amber', '--c-orange', '--c-violet', '--c-pink', '--c-cyan', '--c-blue', '--c-green', '--c-muted'];

  function build(host) {
    const T = () => host.track();
    let rec = false;
    let held = null; // { id, recorded }
    let dirty = false;
    SM().setRecorder((t, at, id) => {
      if (t !== T()) return;
      const before = t.events;
      t.events = SM().writeFx(t.events, at, id);
      if (t.events !== before) dirty = true;
    });
    const recBtn = el('button', 'btn smp-rec', { type: 'button', text: '● Enregistrer', 'aria-pressed': 'false' });
    const clearBtn = el('button', 'btn', { type: 'button', text: 'Effacer' });
    const count = el('span', 'smp-val');
    const grid = el('div', 'smp-pads-grid smp-fx-grid');
    const box = el(
      'section',
      'smp-fxbox',
      {},
      el('div', 'smp-row', {}, el('h3', null, { text: 'Effets' }), SS.helpTip('Pads d’effets (Flex Beat de la MPC) : tiens un pad pendant la lecture, la boucle bégaie, part à l’envers, est scratchée, coupée en rythme, filtrée, ralentit jusqu’à l’arrêt, ou se tait. Clavier : 1 2 3 4 / A Z E R.', 'Effets')),
      el('div', 'smp-row', {}, recBtn, SS.helpTip('Pendant la lecture de la scène en boucle, l’effet tenu s’écrit dans la piste, au pas près, comme un geste de la console Live : il rejouera à chaque passage de la scène. Une prise = un Ctrl+Z. Effacer retire les effets de la scène.', 'Enregistrer'), clearBtn, count),
      grid
    );
    recBtn.addEventListener('click', () => {
      rec = !rec;
      recBtn.classList.toggle('on', rec);
      recBtn.setAttribute('aria-pressed', String(rec));
    });
    clearBtn.addEventListener('click', () => {
      const evs = (T().events || []).filter((e) => !SM().isFxEvent(e));
      if (evs.length === (T().events || []).length) return;
      T().events = evs;
      host.changed();
      host.renderTrack();
      render();
    });
    function press(id) {
      release();
      const playing = SS.audio.heardPos && SS.audio.heardPos();
      if (!playing) SS.ui && SS.ui.toast('Les effets s’entendent pendant la lecture : lance-la (barre d’espace hors de cette fenêtre, ou ▶).');
      held = { id };
      SM().fxHold(T().id, id, { rec });
      grid.querySelectorAll('.smp-pad').forEach((b) => b.classList.toggle('hit', b.dataset.fx === id));
    }
    function release() {
      if (!held) return;
      held = null;
      SM().fxHold(T().id, null);
      grid.querySelectorAll('.smp-pad.hit').forEach((b) => b.classList.remove('hit'));
      if (dirty) {
        dirty = false;
        host.changed(); // une prise = une étape Ctrl+Z
        host.renderTrack();
        render();
      }
    }
    function render() {
      const fx = SM().FX;
      const used = new Set((T().events || []).filter((e) => SM().isFxEvent(e)).map((e) => e.notes[0]));
      const n = (T().events || []).filter((e) => SM().isFxEvent(e)).length;
      count.textContent = n ? `${n} dans la scène` : '';
      grid.replaceChildren(
        ...fx.map((f, i) => {
          const b = el('button', 'smp-pad smp-fx' + (used.has(i) ? ' used' : ''), { type: 'button', 'data-fx': f.id, 'aria-label': f.label }, el('span', 'n', { text: String(i + 1) }), el('span', 'k', { text: KEYS[i].toUpperCase() }), el('span', 't', { text: f.label }), el('span', 'bar'));
          b.style.setProperty('--pc', `var(${HUES[i]})`);
          b.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            try {
              b.setPointerCapture(e.pointerId);
            } catch (err) {
              /* pas de capture */
            }
            press(f.id);
          });
          b.addEventListener('pointerup', release);
          b.addEventListener('pointercancel', release);
          return b;
        })
      );
    }
    function key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return false;
      const i = KEYS.indexOf(String(e.key).toLowerCase());
      if (i < 0) return false;
      press(SM().FX[i].id);
      return true;
    }
    function keyUp(e) {
      const i = KEYS.indexOf(String(e.key).toLowerCase());
      if (i >= 0 && held && held.id === SM().FX[i].id) release();
    }
    return { box, render, key, keyUp, stop: release };
  }
  return { build };
})();
