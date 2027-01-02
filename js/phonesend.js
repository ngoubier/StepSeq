/*
 * Téléphone : les deux envois du menu « Plus » d'une chanson (js/phonesave.js) : « Ouvrir dans le Looper » (au-delà de
 * 4 scènes, on choisit) et « Jouer en Session jam » (page jam.html). La chanson d'origine n'est pas modifiée ; le calcul
 * est dans js/songsend.js. SS.phoneSend(ctx) → { rows(s, row), looper(id), toggle(sceneId), looperOk(id), jam(id),
 * wheelLooper(q), wheelJam(q), wheelSong(q, sheet, close) } (les trois derniers : un rythme de js/phonewheel.js).
 * Utilisé par js/phone.js et js/phoneactions.js. Test : node tests/e2e/phone-envoyer.js.
 */
window.SS = window.SS || {};

SS.phoneSend = (ctx) => {
  const esc = SS.esc;
  const P = SS.phoneSong;
  const MAX = SS.looper.MAX_LOOPS;
  const { S, closeSheet, openLooper, stopPlay, toast, loadSongs } = ctx;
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
    // (d'abord celles sans transition : une copie « Couplet (montée) », id avec ~, tournerait avec sa montée à chaque tour)
    const seen = new Set();
    const made = (sc) => +sc.id.includes('~');
    const scenes = SS.songSend.scenesOf(data).sort((a, b) => made(a) - made(b)).filter((sc) => !seen.has(sc.sec || sc.name) && seen.add(sc.sec || sc.name));
    if (scenes.length <= MAX) return send(data, scenes.map((sc) => sc.id));
    const own = P.fromProject(data);
    pick = { id, data, r: own && own.recipe, scenes, sel: new Set(scenes.slice(0, MAX).map((sc) => sc.id)) };
    sheet();
  }

  function sheet() {
    const row = (sc) => {
      const r = pick.r;
      const type = r && P.typeIn({ phone: r, scenes: pick.scenes }, sc.id); // chanson de l'ordinateur : le type de sa scène est dans la recette
      const t = type ? P.sceneType(type, r) : null;
      const chords = type ? ` · ${esc(P.chordsOf(r, type))}` : '';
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

  /* ---------- Un rythme de la Rhythm Wheel (projet q, js/phonewheel.js) ---------- */
  function wheelLooper(q) {
    openLooper(null, SS.songSend.looperFromWheel(JSON.parse(SS.serialize(q))));
  }
  function wheelJam(q) {
    sessionStorage.setItem('stepseq.jamFrom', SS.serialize(q)); // pas forcément rangé : la jam reçoit le rythme lui-même
    location.href = 'jam.html';
  }

  /** Les chansons qui peuvent recevoir un rythme : faites au téléphone, à 4 temps. */
  const hosts = () => S.songs.filter((s) => s.phone && P.meterOf(s.phone) === '4/4');

  /** « Dans quelle scène ? » ; sheet(titre, html) et close() sont ceux de la roue. */
  function wheelSong(q, sheet, close) {
    const songs = hosts();
    let songId = songs.some((s) => s.id === S.sel) ? S.sel : songs.length ? songs[0].id : null;
    let sc = songId ? null : 'new';
    let busy = false;
    const row = (id, name, sub, color) => `<button class="ph-pickrow${sc === id ? ' on' : ''}" data-sc="${esc(id)}" aria-pressed="${sc === id}" style="--sc:${color}"><span><b>${esc(name)}</b><small>${esc(sub)}</small></span><i>${sc === id ? '✓' : ''}</i></button>`;
    const body = () => {
      const song = songs.find((s) => s.id === songId);
      const r = song && song.phone;
      const rows = r ? [...new Set(r.scenes)].map((id) => {
        const t = P.sceneType(id, r);
        const n = P.barsOf(id, r);
        return row(id, t.label, `${n} mesure${n > 1 ? 's' : ''}${sc === id ? ' · le rythme remplace la batterie' : ''}`, t.color);
      }) : [];
      const select = songs.length ? `<select class="ph-songsel" aria-label="Chanson">${songs.map((s) => `<option value="${esc(s.id)}"${s.id === songId ? ' selected' : ''}>${esc(s.title)}</option>`).join('')}</select>` : '';
      return `${select}<div class="rw-scroll">${rows.join('')}${row('new', '＋ Nouvelle chanson', '1 scène, le rythme seul', 'var(--c-line-strong)')}</div><button class="ph-next" data-ok${sc ? '' : ' disabled'}>Mettre le rythme</button>`;
    };
    const draw = () => {
      const v = sheet('Dans quelle scène ?', `<div class="ph-wsong">${body()}</div>`);
      v.addEventListener('change', (e) => {
        songId = /** @type {HTMLSelectElement} */ (e.target).value;
        sc = null;
        draw();
      });
      v.addEventListener('click', async (e) => {
        const b = /** @type {HTMLElement} */ (e.target).closest('button');
        if (!b) return;
        if (b.dataset.sc) {
          sc = b.dataset.sc;
          draw();
        } else if ('ok' in b.dataset && sc && !busy) {
          busy = true;
          if (await putWheel(q, sc === 'new' ? null : songId, sc)) close();
          busy = false;
        }
      });
    };
    draw();
  }

  /** Range le rythme dans la scène sc de la chanson id (null : une nouvelle chanson d'une scène). Vrai si c'est fait. */
  async function putWheel(q, id, sc) {
    const state = SS.wheel.sceneOf(q).wheel;
    let r;
    let home;
    let data = null;
    if (id) {
      data = await read(id);
      const own = data && P.fromProject(data);
      if (!own) return void toast('Chanson introuvable');
      r = own.recipe;
      home = { id, title: data.title };
      if (!r.mus.drums.on && P.PLAYERS.filter((mu) => r.mus[mu].on).length >= P.MAX_PLAYERS) return void toast('Le groupe est complet : retire un musicien d’abord');
    } else {
      r = P.fresh();
      P.PLAYERS.forEach((mu) => (r.mus[mu].on = mu === 'drums'));
      r.scenes = ['verse'];
      r.parts = {};
      r.tempo = Math.max(P.TEMPO_MIN, Math.min(P.TEMPO_MAX, Math.round(q.tempo)));
      sc = 'verse';
      const taken = new Set(S.songs.map((s) => s.title));
      let title = q.title;
      for (let n = 2; taken.has(title); n++) title = `${q.title} ${n}`;
      home = { id: SS.uid(), title };
    }
    try {
      if (!P.setWheel(r, sc, state)) return void toast('Ce rythme ne va pas dans cette chanson');
      const proj = P.pack(r, home);
      if (data && data.phoneTodo) proj.phoneTodo = data.phoneTodo;
      if (data) await SS.store.keepVersion(id); // l'état d'avant reste dans Versions
      await SS.store.put(proj, SS.serialize(proj));
    } catch (e) {
      console.warn('rythme', e);
      return void toast(`Pas enregistrée : ${SS.phoneUnsaved.why(e).toLowerCase()}`);
    } finally {
      if (S.recipe) P.useMeter(S.recipe);
    }
    const name = P.sceneType(sc, r).label;
    await loadSongs();
    toast(id ? `Rythme mis dans « ${home.title} », ${name}` : `« ${home.title} » est dans Mes chansons`);
    return true;
  }

  return { rows, looper, toggle, looperOk, jam, wheelLooper, wheelJam, wheelSong };
};
