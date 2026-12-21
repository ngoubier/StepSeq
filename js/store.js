/*
 * Enregistrement automatique des chansons, sans aucun message.
 *
 *  1. Bibliothèque « Mes chansons » dans le navigateur (IndexedDB) : chaque chanson est enregistrée
 *     sous son identifiant (project.id) peu après chaque modification, avec un historique de versions
 *     (un instantané au plus toutes les 10 minutes, 40 par chanson). Un contenu écrit ailleurs (autre onglet, page
 *     téléphone) est gardé dans les versions avant d'être remplacé.
 *  2. Fichier lié (Chrome / Edge, File System Access) : une fois la chanson enregistrée ou ouverte depuis
 *     un fichier, chaque modification réécrit ce fichier. Le lien est gardé d'une session à l'autre ;
 *     après un redémarrage du navigateur, un clic sur l'indicateur redonne l'autorisation d'écrire.
 *  3. Copie locale (SS.localSong, localStorage) : la chanson en cours, relue tout de suite au démarrage. Elle est datée :
 *     si « Mes chansons » a un contenu plus récent, c'est lui qui s'ouvre (SS.localSong.newest, js/main.js).
 *
 * Chanson ouverte dans deux onglets : celui qui prend du retard n'écrit plus, son indicateur dit « Modifiée ailleurs »
 * et le panneau demande quelle version garder ; l'autre reste dans les versions.
 *
 * Un petit indicateur (#saveStatus) dit où en est l'enregistrement ; il n'y a ni fenêtre ni toast. Si l'enregistrement
 * échoue (stockage plein), il devient rouge, « Pas enregistré », et ouvre le panneau de js/savepanel.js ; chaque
 * modification réessaie.
 */
window.SS = window.SS || {};

SS.store = (() => {
  const DB_NAME = 'stepseq';
  const VERSION_EVERY = 10 * 60 * 1000; // un instantané au plus toutes les 10 minutes
  const MAX_VERSIONS = 40;
  let dbp = null;

  const req = (r) => new Promise((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))));
  const done = (tx) => new Promise((res, rej) => ((tx.oncomplete = () => res()), (tx.onerror = tx.onabort = (e) => rej(tx.error || (e.target && e.target.error) || new Error('écriture refusée')))));
  /** L'erreur vient d'un stockage plein. */
  const isFull = (e) => !!e && e.name === 'QuotaExceededError';

  function db() {
    if (!dbp) {
      dbp = new Promise((res, rej) => {
        if (!window.indexedDB) return rej(new Error('IndexedDB indisponible'));
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore('songs', { keyPath: 'id' });
          const v = d.createObjectStore('versions', { keyPath: 'vid', autoIncrement: true });
          v.createIndex('song', 'songId');
          d.createObjectStore('meta', { keyPath: 'key' });
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error('IndexedDB bloquée'));
      });
      dbp.catch(() => {});
    }
    return dbp;
  }

  async function available() {
    try {
      await db();
      return true;
    } catch (e) {
      return false;
    }
  }

  /** Résumé affiché dans la liste (sans le contenu). */
  function summary(p, json) {
    return {
      id: p.id,
      title: p.title || 'Sans titre',
      tempo: p.tempo,
      tracks: (p.tracks || []).length,
      scenes: (p.scenes || []).length,
      size: json.length,
      wiz: wizInfo(p),
    };
  }

  /** Travail de l'assistant « Nouvelle chanson » rangé dans la chanson (project.wizard) : étape où on l'a laissé. */
  function wizInfo(p) {
    const d = p && p.wizard;
    if (!d || typeof d !== 'object') return null;
    const w = (d.state && d.state.w) || {};
    return { step: Number.isFinite(w.step) ? w.step : 1, label: typeof d.stepLabel === 'string' ? d.stepLabel : null };
  }

  const versionsOf = (d, songId) => versionsIn(d.transaction('versions'), songId);
  /** Versions d'une chanson, de la plus récente à la plus ancienne. */
  async function versionsIn(tx, songId) {
    const list = await req(tx.objectStore('versions').index('song').getAll(songId));
    return list.sort((a, b) => b.at - a.at);
  }

  // contenu de chaque chanson connu de cette page (id → date d'écriture) : une autre date = écrit ailleurs entre-temps
  const seen = new Map();
  // les autres pages ouvertes (onglet, téléphone, Jam) sont prévenues de chaque écriture : { id, saved }
  const channel = typeof indexedDB !== 'undefined' && typeof BroadcastChannel === 'function' ? new BroadcastChannel('stepseq.songs') : null;
  /** fn({ id, saved }) quand une autre page du navigateur enregistre une chanson. */
  const onElsewhere = (fn) => channel && channel.addEventListener('message', (e) => e.data && fn(e.data));
  /** Date de la dernière écriture (`updated` est la date affichée : renommer sur le téléphone ne la change pas). */
  const stampOf = (s) => (s && (s.saved || s.updated)) || 0;

  /** Ajoute des versions (`at` : leur date) et retire les plus anciennes au-delà du maximum. */
  function addVersions(tx, versions, songId, added) {
    const st = tx.objectStore('versions');
    added.forEach((v) => st.add({ songId, at: v.at, title: v.title, tracks: v.tracks, data: v.data }));
    versions.slice(Math.max(0, MAX_VERSIONS - added.length)).forEach((v) => st.delete(v.vid));
  }

  /**
   * Enregistre la chanson. `json` = SS.serialize(project). touch: false garde sa date (et sa place dans la liste).
   * Contenu remplacé que cette page ne connaissait pas (autre onglet, téléphone) : il est d'abord gardé dans les versions.
   * guard: true refuse plutôt de le remplacer : l'erreur porte `elsewhere: true` et rien n'est écrit.
   * Lecture et écriture dans une seule transaction : deux onglets ne peuvent pas s'intercaler.
   */
  async function put(project, json, { touch = true, guard = false } = {}) {
    const d = await db();
    const id = project.id;
    const tx = d.transaction(['songs', 'versions'], 'readwrite');
    const old = await req(tx.objectStore('songs').get(id));
    if (old && old.data === json) {
      seen.set(id, stampOf(old));
      return old;
    }
    if (guard && old && seen.has(id) && seen.get(id) !== stampOf(old)) throw Object.assign(new Error('modifiée ailleurs'), { elsewhere: true });
    const versions = await versionsIn(tx, id);
    const now = Math.max(Date.now(), stampOf(old) + 1); // toujours après la précédente, même dans la même milliseconde
    const song = { ...summary(project, json), created: old ? old.created : now, updated: touch || !old ? now : old.updated, saved: now, data: json };
    const added = [];
    if (old && seen.get(id) !== stampOf(old) && !versions.some((v) => v.data === old.data)) added.push({ ...old, at: stampOf(old) });
    if (!versions.length || now - versions[0].at >= VERSION_EVERY) added.push({ ...song, at: now });
    tx.objectStore('songs').put(song);
    if (added.length) addVersions(tx, versions, id, added);
    await done(tx);
    seen.set(id, now);
    if (channel) channel.postMessage({ id, saved: now });
    return song;
  }

  /** Ajoute tout de suite une version avec le contenu enregistré (avant de le remplacer). */
  async function keepVersion(songId) {
    const d = await db();
    const old = await req(d.transaction('songs').objectStore('songs').get(songId));
    if (old) await addVersion(songId, old, Date.now());
  }

  /** Ajoute aux versions un contenu qui n'y est pas déjà (`s` : { title, tracks, data }, `at` : sa date). */
  async function addVersion(songId, s, at) {
    const d = await db();
    const versions = await versionsOf(d, songId);
    if (versions.some((v) => v.data === s.data)) return;
    const tx = d.transaction('versions', 'readwrite');
    addVersions(tx, versions, songId, [{ ...s, at }]);
    await done(tx);
  }

  /** La chanson enregistrée : { data, title, saved (date d'écriture) }, ou null. */
  async function peek(id) {
    const d = await db();
    const s = await req(d.transaction('songs').objectStore('songs').get(id));
    return s ? { data: s.data, title: s.title, saved: stampOf(s) } : null;
  }
  /** Date de l'enregistrement que cette page connaît (0 : aucun). */
  const known = (id) => seen.get(id) || 0;
  /** Cette page part de l'enregistrement daté `saved` : le remplacer n'est pas un conflit. */
  const adopt = (id, saved) => void seen.set(id, saved);

  async function list() {
    const d = await db();
    const all = await req(d.transaction('songs').objectStore('songs').getAll());
    const files = await req(d.transaction('meta').objectStore('meta').getAll());
    const fileOf = new Map(files.filter((m) => m.key.startsWith('file:')).map((m) => [m.key.slice(5), m.handle && m.handle.name]));
    return all
      .map(({ data, ...s }) => {
        if (!('wiz' in s)) {
          // chanson enregistrée avant le résumé de l'assistant : on le lit dans son contenu
          try {
            s.wiz = wizInfo(JSON.parse(data));
          } catch (e) {
            s.wiz = null;
          }
        }
        return { ...s, file: fileOf.get(s.id) || null };
      })
      .sort((a, b) => b.updated - a.updated);
  }

  async function get(id) {
    const d = await db();
    const s = await req(d.transaction('songs').objectStore('songs').get(id));
    return s ? s.data : null;
  }

  async function versions(id) {
    const d = await db();
    return (await versionsOf(d, id)).map(({ data, ...v }) => v);
  }

  async function getVersion(vid) {
    const d = await db();
    const v = await req(d.transaction('versions').objectStore('versions').get(vid));
    return v ? v.data : null;
  }

  async function remove(id) {
    const d = await db();
    const vs = await versionsOf(d, id);
    const tx = d.transaction(['songs', 'versions', 'meta'], 'readwrite');
    tx.objectStore('songs').delete(id);
    vs.forEach((v) => tx.objectStore('versions').delete(v.vid));
    tx.objectStore('meta').delete('file:' + id);
    await done(tx);
  }

  /** Supprime plusieurs chansons d'un coup (avec leurs versions). */
  async function removeMany(ids) {
    for (const id of ids) await remove(id);
  }

  async function setMeta(key, value) {
    const d = await db();
    const tx = d.transaction('meta', 'readwrite');
    if (value == null) tx.objectStore('meta').delete(key);
    else tx.objectStore('meta').put({ key, ...value });
    await done(tx);
  }
  async function getMeta(key) {
    const d = await db();
    return req(d.transaction('meta').objectStore('meta').get(key));
  }

  /** Demande au navigateur de ne pas effacer ces données pour faire de la place (sans message en général). */
  function persist() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) {
      /* ignore */
    }
  }

  return { available, isFull, onElsewhere, put, keepVersion, addVersion, peek, known, adopt, list, get, versions, getVersion, remove, removeMany, setMeta, getMeta, persist };
})();

/* ------------------------------------------------------------------ */
/* Copie locale de la chanson en cours (localStorage), datée.           */
SS.localSong = (() => {
  const KEY = 'stepseq.autosave';
  /** { id, at, size, base } : date et taille du texte, et date de l'enregistrement de « Mes chansons » dont il part. */
  const INFO = 'stepseq.autosave.info';
  let failed = false;

  /** Écrit la copie. false : stockage plein ou indisponible (l'ancienne copie et sa date restent). */
  function write(id, json) {
    try {
      localStorage.setItem(KEY, json);
      localStorage.setItem(INFO, JSON.stringify({ id, at: Date.now(), size: json.length, base: SS.store.known(id) }));
      failed = false;
    } catch (e) {
      failed = true;
    }
    return !failed;
  }

  /** La copie : { id, json, at, base } ou null. at: 0 si sa date est inconnue (écrite par une ancienne version de l'appli). */
  function read() {
    try {
      const json = localStorage.getItem(KEY);
      if (!json) return null;
      const id = JSON.parse(json).id;
      let i = null;
      try {
        i = JSON.parse(localStorage.getItem(INFO) || 'null');
      } catch (e) {
        /* date illisible : inconnue */
      }
      const dated = i && i.id === id && i.size === json.length;
      return { id, json, at: (dated && Number(i.at)) || 0, base: (dated && Number(i.base)) || 0 };
    } catch (e) {
      return null;
    }
  }

  /**
   * Faut-il ouvrir l'enregistrement de « Mes chansons » plutôt que la copie de la même chanson ? (fonction pure)
   *  - la copie part de cet enregistrement (base) : elle est au moins aussi récente ;
   *  - date de la copie inconnue : on la garde, comme avant (l'enregistrement remplacé va dans les versions).
   */
  function libraryWins(local, lib) {
    if (!lib || lib.data === local.json) return false;
    if (!local.at || local.base === lib.saved) return false;
    return lib.saved > local.at;
  }

  /**
   * Au démarrage : { id, data, saved } à ouvrir à la place de la copie `local` (ou null), et dit à la bibliothèque de
   * quel enregistrement part la copie gardée. La copie écartée est rangée dans les versions.
   */
  async function newest(local) {
    // la dernière chanson n'avait pas pu être copiée ici (stockage plein) : la copie en est une autre, ou n'existe pas
    const last = await SS.store.getMeta('last');
    if (last && last.uncopied && last.at > (local ? local.at : 0) && !(local && local.id === last.id)) {
      const s = await SS.store.peek(last.id);
      if (s) return { id: last.id, ...s };
    }
    if (!local || !local.id) return null;
    const lib = await SS.store.peek(local.id);
    if (!libraryWins(local, lib)) {
      if (lib && local.base === lib.saved) SS.store.adopt(local.id, lib.saved);
      return null;
    }
    const p = JSON.parse(local.json);
    await SS.store.addVersion(local.id, { title: p.title || 'Sans titre', tracks: (p.tracks || []).length, data: local.json }, local.at);
    return { id: local.id, ...lib };
  }

  return { write, read, libraryWins, newest, failed: () => failed };
})();

/* ------------------------------------------------------------------ */
/* Enregistrement automatique : bibliothèque + fichier lié, indicateur. */
SS.autosave = (() => {
  const LIB_DELAY = 1200;
  const FILE_DELAY = 2000;
  const $ = (q) => document.querySelector(q);
  let app = null;
  let libOk = false;
  let libTimer = null;
  let fileTimer = null;
  let lastSaved = 0;
  let saving = false;
  let elsewhere = null; // { at } : une autre page a enregistré cette chanson ; ici on n'écrit plus tant qu'on n'a pas choisi
  let pending = false; // des modifications d'ici ne sont pas encore dans la bibliothèque
  let failure = null; // l'erreur du dernier enregistrement dans la bibliothèque, null s'il a réussi
  // fichier lié à la chanson en cours : { songId, handle, state: 'ok' | 'paused' | 'error' }
  let file = null;
  const memHandles = new Map(); // repli si le lien ne peut pas être rangé dans IndexedDB

  /* ---------- Indicateur ---------- */
  function hhmm(t) {
    return new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  function render() {
    const el = $('#saveStatus');
    if (!el) return;
    let text;
    let title;
    let cls = '';
    if (!libOk) {
      text = 'Copie locale';
      title = 'La bibliothèque du navigateur est indisponible : seule la dernière chanson est gardée.';
    } else if (elsewhere) {
      cls = 'paused';
      text = 'Modifiée ailleurs';
      title = 'Cette chanson a été modifiée dans un autre onglet. Clique pour choisir la version à garder.';
    } else if (failure) {
      cls = 'error';
      text = 'Pas enregistré';
      title = 'La chanson n’a pas pu être enregistrée dans « Mes chansons ». Clique pour voir quoi faire.';
    } else if (saving) {
      text = 'Enregistrement…';
      title = 'Enregistrement automatique en cours';
    } else {
      text = 'Enregistré';
      title = `Enregistré automatiquement dans le navigateur${lastSaved ? ' à ' + hhmm(lastSaved) : ''} (Mes chansons).`;
    }
    if (elsewhere) {
      /* le fichier lié attend lui aussi le choix */
    } else if (failure && file && file.state === 'ok') {
      cls = 'paused';
      text = 'Fichier seulement';
      title = `La chanson est à jour dans « ${file.handle.name} », mais pas dans « Mes chansons ». Clique pour voir quoi faire.`;
    } else if (file && file.state === 'ok') {
      text += ' · ' + file.handle.name;
      title += `\nLe fichier « ${file.handle.name} » est aussi mis à jour à chaque modification.`;
    } else if (!failure && file && file.state === 'paused') {
      cls = 'paused';
      text = `Reprendre ${file.handle.name}`;
      title = `Le navigateur demande l'autorisation de continuer à écrire dans « ${file.handle.name} ». Clique pour la donner.`;
    } else if (!failure && file && file.state === 'error') {
      cls = 'error';
      text = `${file.handle.name} : non écrit`;
      title = "Le fichier lié n'a pas pu être écrit (déplacé ou supprimé ?). La chanson reste enregistrée dans le navigateur. Clique pour réessayer.";
    }
    el.className = 'save-status ' + cls + (saving ? ' saving' : '');
    el.querySelector('svg path').setAttribute('d', failure || elsewhere ? 'M12 8v5M12 16.5v.01M12 3l9.5 17h-19z' : 'M20 6L9 17l-5-5');
    el.querySelector('.ss-text').textContent = text;
    el.title = title;
    el.setAttribute('aria-label', title);
  }

  /* ---------- Bibliothèque ---------- */
  function schedule() {
    clearTimeout(libTimer);
    if (elsewhere) {
      if (!pending) SS.savePanel.open({ auto: true }); // première modification faite ici depuis : on le redit
      pending = true;
      return;
    }
    pending = true;
    libTimer = setTimeout(saveNow, LIB_DELAY);
    if (file && file.state === 'ok') {
      clearTimeout(fileTimer);
      fileTimer = setTimeout(writeFile, FILE_DELAY);
    }
  }

  /** guard: false remplace aussi un contenu écrit ailleurs (il est alors gardé dans les versions). */
  async function saveNow({ guard = true } = {}) {
    clearTimeout(libTimer);
    if (!libOk) return;
    if (!guard) elsewhere = null;
    if (elsewhere) return;
    const p = app.project();
    saving = true;
    pending = false;
    render();
    try {
      await SS.store.put(p, SS.serialize(p), { guard });
      await SS.store.setMeta('last', { id: p.id, at: Date.now(), uncopied: SS.localSong.failed() });
      lastSaved = Date.now();
      failure = null;
    } catch (e) {
      if (p === app.project()) pending = true;
      if (e && e.elsewhere) {
        saving = false;
        return checkElsewhere();
      }
      failure = e || new Error('refusé');
      console.warn('Enregistrement automatique impossible', e);
    }
    saving = false;
    render();
    if (!failure && SS.savePanel) SS.savePanel.close();
  }

  /* ---------- Chanson modifiée dans un autre onglet ---------- */
  /** L'enregistrement n'est plus celui que cette page connaît : on prévient (panneau ouvert dès que l'onglet est visible). */
  async function checkElsewhere() {
    const p = app.project();
    if (!libOk || saving || !SS.store.known(p.id)) return;
    const s = await SS.store.peek(p.id).catch(() => null);
    if (!s || saving || p !== app.project() || s.saved === SS.store.known(p.id)) return;
    if (s.data === SS.serialize(p)) return SS.store.adopt(p.id, s.saved); // même contenu
    clearTimeout(libTimer);
    clearTimeout(fileTimer);
    elsewhere = { at: s.saved };
    render();
    if (document.visibilityState === 'visible') SS.savePanel.open({ auto: true });
  }
  /** Prend la version de l'autre onglet. Ce qui a été changé ici va dans les versions de la chanson. */
  async function takeElsewhere() {
    const p = app.project();
    const was = elsewhere;
    try {
      const s = await SS.store.peek(p.id);
      if (!s) return keepMine(); // supprimée entre-temps
      if (pending) await SS.store.addVersion(p.id, { title: p.title, tracks: p.tracks.length, data: SS.serialize(p) }, Date.now());
      elsewhere = null;
      await app.reload(s.data);
    } catch (e) {
      elsewhere = was;
      render();
      console.warn('Version de l’autre onglet illisible', e);
      SS.ui.toast('L’autre version n’a pas pu s’ouvrir. Rien n’a changé.', 5000);
    }
  }
  /** Garde la version d'ici. Celle de l'autre onglet va dans les versions de la chanson. */
  async function keepMine() {
    await saveNow({ guard: false });
    await writeFile();
  }

  /* ---------- Fichier lié ---------- */
  async function permission(handle, ask) {
    try {
      const opts = { mode: 'readwrite' };
      if ((await handle.queryPermission(opts)) === 'granted') return true;
      return ask ? (await handle.requestPermission(opts)) === 'granted' : false;
    } catch (e) {
      return false;
    }
  }

  async function writeFile() {
    clearTimeout(fileTimer);
    if (elsewhere || !file || file.state !== 'ok') return;
    const p = app.project();
    if (file.songId !== p.id) return;
    try {
      if (!(await permission(file.handle, false))) {
        file.state = 'paused';
        return render();
      }
      const w = await file.handle.createWritable();
      await w.write(/\.zip$/i.test(file.handle.name || '') && SS.songSounds ? await SS.songSounds.pack(p) : SS.serialize(p)); // .stepseq.zip : avec ses sons
      await w.close();
    } catch (e) {
      console.warn('Écriture du fichier lié impossible', e);
      file.state = 'error';
    }
    render();
  }

  /** Lie un fichier (handle) à la chanson en cours : il sera réécrit à chaque modification. */
  async function linkFile(handle) {
    const p = app.project();
    if (!handle) return;
    file = { songId: p.id, handle, state: 'ok' };
    memHandles.set(p.id, handle);
    try {
      await SS.store.setMeta('file:' + p.id, { handle });
    } catch (e) {
      /* le lien reste valable pour cette session */
    }
    render();
  }

  /** Retrouve le fichier lié de la chanson en cours (au démarrage, à l'ouverture d'une chanson). */
  async function loadFile() {
    const p = app.project();
    file = null;
    let handle = memHandles.get(p.id);
    if (!handle && libOk) {
      try {
        const m = await SS.store.getMeta('file:' + p.id);
        handle = m && m.handle;
      } catch (e) {
        /* ignore */
      }
    }
    if (handle && app.project().id === p.id) {
      file = { songId: p.id, handle, state: (await permission(handle, false)) ? 'ok' : 'paused' };
    }
    SS.files.setHandle(handle || null);
    render();
  }

  /** Clic sur l'indicateur : redonner l'autorisation, réessayer, ou ouvrir « Mes chansons ». */
  async function onStatusClick() {
    if ((failure || elsewhere) && SS.savePanel) return SS.savePanel.toggle();
    if (file && (file.state === 'paused' || file.state === 'error')) {
      if (await permission(file.handle, true)) {
        file.state = 'ok';
        await writeFile();
      }
      return render();
    }
    app.openLibrary();
  }

  /** La chanson en cours a changé (Nouveau, Ouvrir, Mes chansons) : on la range tout de suite. */
  async function songChanged() {
    elsewhere = null;
    // faite par une version plus récente : l'original reste dans les versions, avec les réglages que celle-ci ne connaît pas
    if (libOk && app.project().newer) await SS.store.keepVersion(app.project().id).catch(() => {});
    await loadFile();
    await saveNow({ guard: false });
  }

  async function init(api) {
    app = api;
    const el = $('#saveStatus');
    if (el) el.addEventListener('click', onStatusClick);
    libOk = await SS.store.available();
    if (libOk) SS.store.persist();
    SS.store.onElsewhere((m) => m.id === app.project().id && checkElsewhere());
    // onglet qu'on retrouve : un message a pu se perdre pendant qu'il dormait
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (elsewhere) SS.savePanel.open({ auto: true });
      else checkElsewhere();
    });
    render();
  }

  return {
    init,
    schedule,
    saveNow,
    songChanged,
    linkFile,
    libraryAvailable: () => libOk,
    /** Rien ne se perd en quittant la chanson : la bibliothèque marche et le dernier enregistrement a réussi. */
    safe: () => libOk && !failure && !(elsewhere && pending),
    /** Enregistrée par une autre page : { at (heure), pending (des changements d'ici attendent) }, ou null. */
    elsewhere: () => (elsewhere ? { at: hhmm(elsewhere.at), pending } : null),
    takeElsewhere,
    keepMine,
    /** Échec en cours : { full, last (heure du dernier enregistrement réussi) }, ou null. */
    failure: () => (failure ? { full: SS.store.isFull(failure), last: lastSaved ? hhmm(lastSaved) : null } : null),
    fileName: () => (file ? file.handle.name : null),
  };
})();
