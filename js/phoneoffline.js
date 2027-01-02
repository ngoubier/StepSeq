/*
 * Téléphone : ouvrir StepSeq sans réseau, sans l'écran. La copie elle-même est tenue par sw.js (service worker).
 *   SS.phoneOffline.start(tell)     met la copie en place après le chargement ; tell() : quelque chose a changé
 *   SS.phoneOffline.state()         'absent' (navigateur sans copie, page en http), 'arret' (place libérée par
 *                                   l'utilisateur), 'copie' (première copie en cours), 'pret'
 *   SS.phoneOffline.online()        le réseau répond-il ? (demande aussi js/version.js : navigator.onLine dit « oui »
 *                                   dès qu'un Wi-Fi est là, même sans internet)
 *   SS.phoneOffline.refresh()       relit la liste des sons gardés ; missing(urls) : ceux qui manquent
 *   SS.phoneOffline.sizes()         { app, sons } en octets
 *   SS.phoneOffline.download(urls, { onProgress, signal })   → true si tout est là
 *   SS.phoneOffline.free(), on()    efface la copie et les sons (jamais les chansons) ; les remet
 *   SS.phoneOffline.songFiles(s, lire), styleFiles(id), soundFiles(r, id, i), packFiles()   les sons d'une chanson, d'un
 *                                   style, d'un son du panneau, de tout ce qu'il faut pour créer partout
 * En local (http), pas de copie : un fichier modifié doit se voir tout de suite. localStorage['ss.sansreseau'] = '1'
 * l'essaie quand même (tests) ; '0' : arrêtée par l'utilisateur.
 * Utilisé par js/phoneofflineui.js. Tests : tests/phoneoffline.test.js, node tests/e2e/phone-sans-reseau.js.
 */
window.SS = window.SS || {};

SS.phoneOffline = (() => {
  const KEY = 'ss.sansreseau';
  const APP = 'stepseq-app'; // mêmes noms que dans sw.js
  const SONS = 'stepseq-sons';
  const RETRY = 20000; // sans réseau : on redemande toutes les 20 s
  const P = () => SS.phoneSong;
  let tell = () => {};
  let ready = false;
  let failed = false; // copie impossible (stockage refusé…) : rien à l'écran, on réessaie à la prochaine ouverture
  let net = typeof navigator === 'undefined' || navigator.onLine !== false;
  let have = new Set();
  let timer = null;

  const pref = () => {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  };
  const setPref = (v) => {
    try {
      if (v) localStorage.setItem(KEY, v);
      else localStorage.removeItem(KEY);
    } catch (e) {
      /* stockage indisponible : pour cette fois */
    }
  };
  const can = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof caches !== 'undefined' && (location.protocol === 'https:' || pref() !== null);
  const state = () => (!can() || failed ? 'absent' : pref() === '0' ? 'arret' : ready ? 'pret' : 'copie');

  /* ---------- Le réseau ---------- */
  async function check() {
    clearTimeout(timer);
    let ok = navigator.onLine !== false;
    if (ok) {
      try {
        ok = (await fetch('js/version.js?t=' + Date.now(), { cache: 'no-store' })).ok;
      } catch (e) {
        ok = false;
      }
    }
    if (!ok) timer = setTimeout(check, RETRY);
    if (ok === net) return;
    net = ok;
    tell();
  }

  /* ---------- La copie ---------- */
  const ask = async (what) => {
    const to = (await navigator.serviceWorker.ready).active;
    return new Promise((done) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => done(e.data);
      to.postMessage(what, [ch.port2]);
    });
  };
  async function register() {
    failed = false;
    try {
      await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      await navigator.serviceWorker.ready;
      if (pref() === '0') return; // place libérée entre-temps
      await refresh();
      const copied = () => caches.match('telephone.html', { cacheName: APP });
      if (!(await copied())) await ask('copie');
      ready = !!(await copied());
      failed = !ready;
    } catch (e) {
      failed = true;
      console.warn('Sans réseau : copie impossible pour cette fois', e);
    }
    tell();
  }
  function start(fn) {
    tell = fn;
    if (!can()) return;
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    const go = () => {
      check();
      if (pref() !== '0') register();
    };
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go);
  }
  /** Efface la copie et les sons ; rien ne revient tant que l'utilisateur ne l'a pas redemandé. */
  async function free() {
    const before = await sizes();
    setPref('0');
    ready = false;
    have = new Set();
    await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()));
    await Promise.all([APP, SONS].map((n) => caches.delete(n)));
    return before.app + before.sons;
  }
  function on() {
    setPref(location.protocol === 'https:' ? null : '1');
    return register();
  }

  /* ---------- Les sons gardés ---------- */
  async function refresh() {
    try {
      have = new Set((await caches.has(SONS)) ? (await (await caches.open(SONS)).keys()).map((q) => q.url) : []);
    } catch (e) {
      have = new Set();
    }
    return have;
  }
  const missing = (urls) => urls.filter((u) => !have.has(u));
  async function sizes() {
    const sum = async (name) => {
      if (!(await caches.has(name))) return 0;
      const c = await caches.open(name);
      const all = await Promise.all((await c.keys()).map(async (q) => {
        const r = await c.match(q);
        return r ? +r.headers.get('Content-Length') || 0 : 0;
      }));
      return all.reduce((a, n) => a + n, 0);
    };
    try {
      return { app: await sum(APP), sons: await sum(SONS) };
    } catch (e) {
      return { app: 0, sons: 0 };
    }
  }
  /** @param {string[]} urls @param {{ onProgress?: (p: number) => void, signal?: AbortSignal }} [opts] */
  async function download(urls, { onProgress, signal } = {}) {
    await refresh();
    const all = [...new Set(urls)];
    const todo = missing(all);
    let bad = 0;
    const cache = await caches.open(SONS);
    const worker = async () => {
      while (todo.length && !(signal && signal.aborted)) {
        const url = todo.pop();
        try {
          const r = await fetch(url, { signal });
          if (!r.ok) throw new Error(String(r.status));
          const body = await r.arrayBuffer();
          if (!navigator.serviceWorker.controller) // sinon, sw.js vient de le ranger
            await cache.put(url, new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream', 'Content-Length': String(body.byteLength) } }));
          have.add(url);
        } catch (e) {
          bad++;
          if (navigator.onLine === false || bad > 4) return; // réseau perdu : on reprendra où on en est
        }
        if (onProgress) onProgress((all.length - missing(all).length) / all.length);
      }
    };
    await Promise.all([1, 2, 3, 4].map(worker));
    await refresh();
    return !missing(all).length;
  }

  /* ---------- Ce qu'il faut garder ---------- */
  const files = async (project) => {
    try {
      return await SS.audio.projectFiles(project);
    } catch (e) {
      return ['banque absente']; // sans réseau, la liste des sons elle-même n'est pas là : elle manque
    }
  };
  const songs = new Map(); // id -> { at, urls }
  async function songFiles(s, read) {
    const k = songs.get(s.id);
    if (k && k.at === s.updated) return k.urls;
    const p = await read(s.id);
    const urls = p ? await files(SS.normalizeProject(p)) : [];
    if (!urls.includes('banque absente')) songs.set(s.id, { at: s.updated, urls });
    return urls;
  }
  const tracksOf = (opts) => {
    const p = SS.newProject();
    return { tracks: opts.map((o) => SS.newTrack(o, p)), scenes: [] };
  };
  const styleFiles = (id) => files(P().build(P().fresh(id), { id: 'sans-reseau', title: id }));
  const soundFiles = (r, id, i) => files(tracksOf(P().soundTrackOpts(r, id, i)));
  /** Les 15 styles, les musiciens qu'on peut y ajouter (leur premier son), la Rhythm Wheel et le départ du Looper. */
  async function packFiles() {
    const out = new Set();
    const add = async (p) => (await p).forEach((u) => out.add(u));
    for (const st of P().STYLES) {
      const r = P().fresh(st.id);
      await add(styleFiles(st.id));
      for (const m of ['bass', 'keys', 'pad', 'horns', 'guitar', 'solo', 'arp']) if (r.mus[m] && !r.mus[m].on) await add(soundFiles(r, m, 0));
      await new Promise((done) => setTimeout(done)); // l'écran respire
    }
    await add(files(tracksOf(SS.wheel.INS.map((ins) => ({ type: 'drum', ...SS.wheel.soundOf(ins) })))));
    const B = SS.Band;
    const loop = SS.looper.SRCS.filter((x) => x.sound).flatMap((x) => (x.id === 'drums' ? Object.keys(B.KITS[x.sound].map).map((pc) => B.pieceOpts(x.sound, pc).opts) : [B.choiceOpts(x.sound, 'mono')]));
    await add(files(tracksOf(loop)));
    return [...out];
  }

  return { start, state, online: () => net, check, refresh, missing, sizes, download, free, on, songFiles, styleFiles, soundFiles, packFiles };
})();
