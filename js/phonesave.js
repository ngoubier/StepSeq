/*
 * Téléphone : la chanson en cours s'enregistre toute seule dans « Mes chansons », et on y revient.
 *   SS.phoneSave(ctx) → { song, open, resume, touch, leave, finish, recover, title, statusHtml, fix, moreSheet, versionsSheet,
 *                         playVersion, restore, putBack, paint }
 *     ctx : l'état et les fonctions de js/phone.js (S, go, toast, stopPlay, startPlay…), ctx.play
 *
 * La chanson en cours (S.song) : { id, title, todo, view, started, stored, state, json, kept, before }
 *   todo     étape la plus avancée d'une chanson pas terminée (« À finir · Song »), null une fois « Terminé » touché ;
 *            rangée dans la chanson (project.phoneTodo) ; l'ordinateur ne la garde pas
 *   started  au moins un choix après le style : avant, rien n'est gardé (pas de brouillon vide)
 *   stored, born  elle est déjà dans « Mes chansons » ; née dans cette page
 *   state    '' | run (en cours) | ok | fail (stockage plein) | else (modifiée par un autre onglet)
 *   before   ce que « Mes chansons » contenait avant le premier changement d'une chanson rouverte (« Annuler »)
 * Après chaque geste (touch), la recette est posée tout de suite dans js/phoneunsaved.js (page rechargée au mauvais
 * moment : recover la range au démarrage), puis la chanson complète est écrite par js/store.js un peu plus tard.
 * Une écriture à la fois ; refusée, la chanson reste en attente et le geste suivant réessaie.
 * Plus : les envois vers le Looper et la Session jam (js/phonesend.js), Renommer, Versions, Supprimer. Versions : celles de js/store.js, à écouter et à reprendre.
 * Utilisé par js/phone.js et js/phoneactions.js. Test : node tests/e2e/phone-brouillon.js.
 */
window.SS = window.SS || {};

SS.phoneSave = (ctx) => {
  const P = SS.phoneSong;
  const U = SS.phoneUnsaved;
  const esc = SS.esc;
  const { $, S, STEPS, closeSheet, copyTitle, delNow, elsewhereSheet, failSheet, loadSongs, pcSource, render, startPlay, stopPlay, toast, view } = ctx;
  const DELAY = 700; // après le dernier geste
  const VER = 'version'; // écoute d'une version : identifiant de lecture
  let timer = null;
  let queue = /** @type {Promise<any>} */ (Promise.resolve());

  /** L'étape du parcours où l'on est (l'écran d'un musicien compte pour l'onglet Scènes, les accords et les paroles pour Song). */
  const stepOf = (v) => (v === 'partie' ? 'parties' : v === 'accords' || v === 'paroles' ? 'scenes' : STEPS.includes(v) ? v : null);

  /* ---------- Ouvrir ---------- */
  /** Une autre chanson prend la place de celle en cours (importer un MIDI depuis Style) : son dernier geste est écrit. */
  function flush() {
    clearTimeout(timer);
    const s = S.song;
    if (s && s.recipe && s.state === 'run') write(s, s.recipe);
  }
  /** Une nouvelle chanson. started : vient d'un morceau importé, à garder tout de suite. */
  function open({ started = false } = {}) {
    flush();
    S.song = { id: SS.uid(), title: '', todo: 'tempo', view: 'tempo', started, stored: false, born: true, state: '', json: '', kept: '', before: null };
  }
  /** Une chanson de « Mes chansons » (s) ou en attente (it, js/phoneunsaved.js). */
  function resume(s, it = null) {
    flush();
    const json = JSON.stringify(S.recipe);
    const todo = it ? it.todo || null : s.todo || null;
    S.song = { id: it ? it.id : s.id, title: it ? it.title : s.title, todo, view: todo || 'tempo', started: !!it || !!todo, stored: !!s, state: it ? 'fail' : '', json, kept: it ? '' : json, before: null };
  }

  /* ---------- Enregistrer ---------- */
  const item = (s, r) => ({ id: s.id, title: s.title, recipe: r, editId: s.stored ? s.id : null, view: s.todo || s.view, mix: S.mix, todo: s.todo, base: SS.store.known(s.id) });

  /** Après un geste : la chanson a-t-elle changé ? Si oui, elle est gardée (tout de suite en attente, puis pour de bon). */
  function touch(act = '') {
    const s = S.song;
    if (!s || !S.recipe || S.rec) return;
    const json = JSON.stringify(S.recipe);
    const step = stepOf(view());
    if (step) s.view = step;
    if (!s.started && (act === 'new' || act === 'style' || act === 'empty' || step === 'style')) return void (s.json = s.kept = json); // le style seul ne fait pas une chanson
    const ahead = s.todo && step && STEPS.indexOf(step) > STEPS.indexOf(s.todo);
    if (ahead) s.todo = step;
    if (json === s.json && !ahead) return;
    s.started = true;
    s.json = json;
    s.recipe = S.recipe; // celle à écrire, même si une autre chanson s'ouvre entre-temps
    if (!s.title) s.title = (S.recipe.cover && S.recipe.cover.name) || SS.songName.invent(S.songs.map((x) => x.title));
    U.keep({ ...item(s, S.recipe), ...(s.state === 'fail' ? {} : { pend: true }) });
    if (s.state !== 'else') {
      if (s.state !== 'fail') s.state = 'run';
      clearTimeout(timer);
      timer = setTimeout(() => write(s, s.recipe), DELAY);
    }
    paint();
  }
  const dirty = (s) => s.started && (s.json !== s.kept || !s.stored || (s.keptTodo !== undefined && s.keptTodo !== s.todo));

  /** Écrit la chanson. Rend son état : 'ok', 'fail' ou 'else'. how 'replace' : par-dessus ce qu'un autre onglet a écrit. */
  function write(s, recipe, how = '') {
    clearTimeout(timer);
    const r = JSON.parse(JSON.stringify(recipe)); // la suite du travail ne change pas ce qu'on écrit
    const it = item(s, r);
    queue = queue.then(() => writeNow(s, r, it, how)).catch((e) => (console.warn('enregistrement', e), 'fail'));
    return queue;
  }
  async function writeNow(s, r, it, how) {
    const json = JSON.stringify(r);
    const todo = s.todo;
    const proj = P.pack(r, { id: s.id, title: s.title });
    if (S.recipe) P.useMeter(S.recipe); // la mesure de l'écran ouvert
    if (!proj) return (s.state = ''); // plus aucune scène : « Mes chansons » garde l'état d'avant
    if (todo) proj.phoneTodo = todo;
    s.proj = proj;
    try {
      if (s.stored && !s.born && !s.before) {
        const old = await SS.store.peek(s.id);
        if (old) {
          s.before = old.data;
          await SS.store.keepVersion(s.id); // l'état d'avant reste dans Versions
        }
      }
      await SS.store.put(proj, SS.serialize(proj), { guard: how !== 'replace' });
    } catch (e) {
      if (!e || !e.elsewhere) console.warn('enregistrement', e);
      s.state = e && e.elsewhere ? 'else' : 'fail';
      s.err = e;
      const now = U.get(s.id);
      U.keep({ ...it, ...(now && now.recipe ? { recipe: now.recipe } : {}), pend: s.state === 'else' });
      paint();
      return s.state;
    }
    s.stored = true;
    s.kept = json;
    s.keptTodo = todo;
    if (s.json === json || !s.json) {
      U.drop(s.id);
      s.state = 'ok';
    }
    paint();
    return 'ok';
  }

  /** La même chanson sous un autre nom, à côté de celle qu'un autre onglet a modifiée. */
  function fork(s) {
    U.drop(s.id);
    const title = copyTitle(s);
    return Object.assign(s, { id: SS.uid(), title, stored: false, born: true, before: null, state: 'run' });
  }

  /** Accueil : on quitte la chanson, tout est gardé, sans question. */
  function leave() {
    const s = S.song;
    const r = S.recipe;
    if (!s || !r) return;
    touch('leave');
    clearTimeout(timer);
    S.recipe = null;
    S.song = null;
    S.cell = null;
    S.mix = { mute: [], solo: [] };
    if (!s.started) return;
    S.sel = s.id;
    (async () => {
      if (dirty(s) || s.state === 'run') await write(s, r);
      else await queue;
      let note = s.before ? 'Changements gardés' : '';
      if (/** @type {string} */ (s.state) === 'else') {
        fork(s);
        await write(s, r);
        note = `Gardée à part : « ${s.title} »`;
      }
      await loadSongs();
      if (s.state === 'fail' || view() !== 'home') return;
      if (S.songs.some((x) => x.id === s.id)) S.sel = s.id;
      render();
      if (s.before) S.putBack = { id: s.id, data: s.before };
      if (note) toast(note, s.before ? 'putback' : null);
    })();
  }

  /** « Terminé » : la chanson n'est plus à finir ; retour à l'accueil, elle joue. how : 'both' ou 'replace' (autre onglet). */
  async function finish(how = '') {
    const s = S.song;
    const r = S.recipe;
    if (!s || !r || !r.scenes.length) return;
    touch('done');
    if (how === 'both') fork(s);
    const was = s.todo;
    if (was || !s.stored) s.started = true;
    if (!s.title) s.title = (r.cover && r.cover.name) || SS.songName.invent(S.songs.map((x) => x.title));
    if (s.state === 'else' && !how) return elsewhereSheet(s.title);
    s.todo = null;
    await delNow(); // une suppression en attente libère sa place tout de suite
    ctx.hideToast();
    if (was || how || dirty(s) || s.state === 'run') await write(s, r, how);
    if (S.song !== s) return; // l'écran a été quitté entre-temps
    if (s.state === 'else' || s.state === 'fail') {
      s.todo = was;
      return s.state === 'else' ? elsewhereSheet(s.title) : failSheet(s.proj, s.err);
    }
    closeSheet();
    const back = ctx.stepsBack();
    stopPlay();
    S.recipe = null;
    S.song = null;
    S.mix = { mute: [], solo: [] };
    S.cell = null;
    history.go(-back); // retour à l'accueil
    await loadSongs();
    S.sel = s.id; // la chanson est sélectionnée (après la liste : sinon la première l'est)
    startPlay(s.id, s.kept ? s.proj : null);
  }

  /** Au démarrage : ce que la page n'a pas eu le temps d'écrire avant d'être fermée rejoint « Mes chansons ». */
  async function recover() {
    for (const it of U.list().filter((x) => x.pend && x.recipe)) {
      const s = { id: it.id, title: it.title, todo: it.todo || null, view: it.view, started: true, stored: !!it.editId, state: '', json: '', kept: '', before: null };
      try {
        if (!(await pcSource(it.recipe, it.id))) continue; // chanson de l'ordinateur introuvable : elle reste en attente
        if (it.base) SS.store.adopt(it.id, it.base);
        if ((await write(s, it.recipe)) === 'else') await write(fork(s), it.recipe);
      } catch (e) {
        console.warn('reprise', e);
      }
    }
  }

  /* ---------- État, en haut de l'écran ---------- */
  /** Le nom de la chanson, en haut des onglets ; « Nouvelle chanson » tant qu'elle n'en a pas. */
  const titleOf = () => (S.song && S.song.title) || 'Nouvelle chanson';
  function statusHtml() {
    const st = S.song && S.song.state;
    if (!st) return '';
    if (st === 'fail' || st === 'else') return `<button class="ph-saved bad" data-act="savefix"><b>⚠</b><span>${st === 'fail' ? 'Pas enregistré' : 'Modifiée ailleurs'}</span></button>`;
    return `<span class="ph-saved ${st}" role="status" aria-label="${st === 'run' ? 'Enregistrement' : 'Enregistré'}"><b>${st === 'run' ? '' : '✓'}</b><span>Enregistré</span></span>`;
  }
  /** Redessine l'état (et les ▶ de la feuille Versions) ; sans place pour le mot, il reste le signe. */
  function paint() {
    const box = $('#phTop .ph-savebox');
    if (box) {
      box.innerHTML = statusHtml();
      box.classList.remove('tight');
      const title = $('#phTop .ph-title');
      if (title && title.hasAttribute('data-song')) title.firstChild.nodeValue = titleOf(); // « ? » à côté : gardé
      if (title && title.scrollWidth > title.clientWidth + 1) box.classList.add('tight');
    }
    const on = ctx.play && ctx.play.id === VER ? S.verPlay : null;
    document.querySelectorAll('.ph-ver [data-act="verplay"]').forEach((b) => {
      const go = /** @type {HTMLElement} */ (b).dataset.v === on;
      b.textContent = go ? '■' : '▶';
      b.setAttribute('aria-label', go ? 'Arrêter' : 'Écouter');
    });
  }
  /** Toucher l'état rouge : pourquoi, et que faire. */
  const fix = () => S.song && (S.song.state === 'else' ? elsewhereSheet(S.song.title) : failSheet(S.song.proj, S.song.err));

  /* ---------- Accueil : Plus et Versions ---------- */
  function sheet(label, html) {
    closeSheet();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="${esc(label)}">${html}</div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
    return el;
  }
  function moreSheet(s) {
    const row = (act, ic, label, cls = '') => `<button class="ph-morerow ${cls}" data-act="${act}" data-id="${esc(s.id)}"><b>${ic}</b>${label}</button>`;
    sheet('Plus', `<h3>${esc(s.title)}</h3>${ctx.sendRows(s, row)}${row('songren', 'Aa', 'Renommer')}${row('versions', '↺', 'Versions')}${row('del', '🗑', 'Supprimer', 'del')}`);
  }
  const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
  const infoOf = (p) => `${p.tempo} BPM · ${plural((p.song || p.scenes || []).length, 'scène')}`;
  /** Ce qui distingue deux versions à l'oreille : la recette, sinon toute la chanson. */
  const musicOf = (data) => {
    const p = read(data);
    return p && p.phone ? JSON.stringify(p.phone) : data;
  };
  async function versionsSheet(id) {
    const s = S.songs.find((x) => x.id === id);
    if (!s) return;
    const row = (v, when, now) => `<div class="ph-ver${now ? ' now' : ''}"><span><b>${esc(when)}</b><small data-info="${v}"></small></span><button class="ph-ic" data-act="verplay" data-id="${esc(id)}" data-v="${v}" aria-label="Écouter">▶</button>${now ? '' : `<button class="ph-more" data-act="verback" data-id="${esc(id)}" data-v="${v}">Revenir</button>`}</div>`;
    const el = sheet('Versions', `<h3>Versions</h3>${row('now', 'Maintenant', true)}<div class="ph-vers"></div>`);
    const cur = await SS.store.get(id);
    const list = [];
    const seen = new Set([musicOf(cur)]);
    for (const v of await SS.store.versions(id)) {
      const data = await SS.store.getVersion(v.vid);
      if (!data || seen.has(musicOf(data))) continue; // même musique qu'une plus récente (renommée, étape suivante)
      seen.add(musicOf(data));
      list.push({ ...v, data });
    }
    if (!el.isConnected) return;
    $('.ph-vers').innerHTML = list.map((v) => row(v.vid, SS.whenText(v.at))).join('') || '<div class="ph-empty">Aucune version plus ancienne</div>';
    for (const [v, data] of [['now', cur], ...list.map((x) => [x.vid, x.data])]) {
      const p = read(data);
      const i = el.querySelector(`[data-info="${v}"]`);
      if (p && i) i.textContent = infoOf(p);
    }
    paint();
  }
  const read = (data) => {
    try {
      return JSON.parse(data);
    } catch (e) {
      return null;
    }
  };
  const dataOf = (id, v) => (v === 'now' ? SS.store.get(id) : SS.store.getVersion(+v));
  async function playVersion(id, v) {
    if (ctx.play && ctx.play.id === VER && S.verPlay === v) return stopPlay();
    const p = read(await dataOf(id, v));
    if (!p) return;
    S.verPlay = v;
    startPlay(VER, SS.normalizeProject(p));
  }
  /** Remplace la chanson par un texte enregistré avant ; ce qu'elle était reste dans Versions. Rend ce qui a été remplacé. */
  async function swap(id, data) {
    const cur = await SS.store.get(id);
    await SS.store.keepVersion(id);
    await SS.store.put({ ...read(data), id }, data);
    await loadSongs();
    S.sel = id;
    render();
    return cur;
  }
  async function restore(id, v) {
    const data = await dataOf(id, v);
    closeSheet();
    stopPlay();
    if (!data) return;
    try {
      S.putBack = { id, data: await swap(id, data) };
      toast('Version reprise', 'putback');
    } catch (e) {
      console.warn('version', e);
      toast(`Pas reprise : ${U.why(e).toLowerCase()}`);
    }
  }
  /** « Annuler » après des changements gardés ou une version reprise. */
  async function putBack() {
    const b = S.putBack;
    S.putBack = null;
    ctx.hideToast();
    if (!b) return;
    stopPlay();
    await swap(b.id, b.data).catch((e) => toast(`Pas annulé : ${U.why(e).toLowerCase()}`));
  }

  return { VER, open, resume, touch, leave, finish, recover, title: titleOf, statusHtml, fix, moreSheet, versionsSheet, playVersion, restore, putBack, paint };
};
