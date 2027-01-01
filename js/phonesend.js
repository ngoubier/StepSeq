/*
 * Téléphone : les deux envois du menu « Plus » d'une chanson (js/phonesave.js) : « Ouvrir dans le Looper » (au-delà de
 * 4 scènes, on choisit) et « Jouer en Session jam » (page jam.html). La chanson d'origine n'est pas modifiée ; le calcul
 * est dans js/songsend.js. SS.phoneSend(ctx) → { rows(s, row), looper(id), toggle(sceneId), looperOk(id), jam(id) }.
 * Utilisé par js/phone.js et js/phoneactions.js. Test : node tests/e2e/phone-envoyer.js.
 */
window.SS = window.SS || {};

SS.phoneSend = (ctx) => {
  const esc = SS.esc;
  const P = SS.phoneSong;
  const MAX = SS.looper.MAX_LOOPS;
  const { S, closeSheet, openLooper, stopPlay, toast } = ctx;
  let pick = null; // { id, data, scenes, sel: Set }

  const read = async (id) => {
    try {
      return JSON.parse(await SS.store.get(id));
    } catch (e) {
      return null;
    }
  };

  /** Les lignes du menu « Plus » pour la chanson s ; row(act, icône, libellé) les dessine comme les autres. */
  function rows(s, row) {
    if (s.wheel) return '';
    const loop = s.looper ? '' : row('songloop', '⟲', 'Ouvrir dans le Looper');
    const jam = s.looper || s.edit ? row('songjam', '♫', 'Jouer en Session jam') : '';
    return loop + jam;
  }

  function send(data, ids) {
    const p = SS.songSend.looperProject(data, ids, data.title);
    if (!p || !p.tracks.length) return toast('Rien à jouer dans ces scènes');
    openLooper(null, p);
  }

  /** « Ouvrir dans le Looper » : tout de suite jusqu'à 4 scènes différentes, sinon la feuille de choix. */
  async function looper(id) {
    const data = await read(id);
    closeSheet();
    if (!data) return toast('Chanson introuvable');
    stopPlay();
    // les scènes de même nom (le même couplet rejoué) ne sont proposées qu'une fois
    const seen = new Set();
    const scenes = SS.songSend.scenesOf(data).filter((sc) => !seen.has(sc.sec || sc.name) && seen.add(sc.sec || sc.name));
    if (scenes.length <= MAX) return send(data, scenes.map((sc) => sc.id));
    pick = { id, data, scenes, sel: new Set(scenes.slice(0, MAX).map((sc) => sc.id)) };
    sheet();
  }

  function sheet() {
    const s = S.songs.find((x) => x.id === pick.id);
    const r = s && s.edit ? s.edit.recipe : null;
    const row = (sc) => {
      const t = r && sc.sec ? P.sceneType(sc.sec, r) : null;
      const chords = r && sc.sec ? ` · ${esc(P.chordsOf(r, sc.sec))}` : '';
      const on = pick.sel.has(sc.id);
      return `<button class="ph-pickrow${on ? ' on' : ''}" data-act="loopsc" data-id="${esc(sc.id)}" aria-pressed="${on}" style="--sc:${t ? t.color : 'var(--c-line-strong)'}"><span><b>${esc(sc.name)}</b><small>${sc.bars} mesure${sc.bars > 1 ? 's' : ''}${chords}</small></span><i>${on ? '✓' : ''}</i></button>`;
    };
    const n = pick.sel.size;
    closeSheet();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Scènes à mettre en boucle"><h3>Quelles scènes en boucle ?</h3>${pick.scenes.map(row).join('')}<button class="ph-next" data-act="loopok"${n ? '' : ' disabled'}>Ouvrir ${n} boucle${n > 1 ? 's' : ''}</button><button class="ph-more" data-act="sheetno">Annuler</button></div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
  }

  /** Coche ou décoche une scène (4 au plus). */
  function toggle(sceneId) {
    if (!pick) return;
    if (pick.sel.has(sceneId)) pick.sel.delete(sceneId);
    else if (pick.sel.size >= MAX) return toast(`${MAX} boucles au plus : décoche d’abord une scène`);
    else pick.sel.add(sceneId);
    const box = document.querySelector('.ph-veil .ph-sheet');
    const top = box ? box.scrollTop : 0;
    sheet();
    document.querySelector('.ph-veil .ph-sheet').scrollTop = top;
  }

  function looperOk() {
    if (!pick || !pick.sel.size) return;
    const { data, sel } = pick;
    pick = null;
    closeSheet();
    send(data, [...sel]);
  }

  /** La page jam.html lit la chanson dans « Mes chansons » (js/jampage.js). */
  function jam(id) {
    closeSheet();
    stopPlay();
    sessionStorage.setItem('stepseq.jamFrom', id);
    location.href = 'jam.html';
  }

  return { rows, looper, toggle, looperOk, jam };
};
