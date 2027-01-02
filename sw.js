/*
 * Ouvrir StepSeq sans réseau, sur téléphone : la copie gardée par le navigateur (service worker).
 * Mis en place par js/phoneoffline.js, depuis telephone.html seulement ; l'ordinateur (index.html) n'est jamais servi
 * par une copie. Décision : docs/decisions/0013-sans-reseau.md.
 *
 * Avec du réseau, c'est toujours la version en ligne qui s'ouvre :
 *   - une page (telephone.html, render.html, jam.html) est demandée au réseau d'abord ; la copie ne sert que s'il ne
 *     répond pas (ou pas dans les 4 s) ;
 *   - un script ou une feuille de style porte l'empreinte de son contenu (?v=, tools/versions.js) : sa copie est donc
 *     forcément la bonne ;
 *   - les copies des pages ne sont remplacées qu'une fois tous leurs fichiers arrivés : jamais deux versions mélangées ;
 *   - js/version.js?t=… (js/appversion.js, « y a-t-il une nouvelle version ? ») n'est jamais pris dans la copie.
 * Les sons (samples/, banques figées par SS.SOUND_PINS) sont gardés dès qu'ils ont été entendus ou téléchargés : leur
 * contenu ne change pas.
 */
const APP = 'stepseq-app';
const SONS = 'stepseq-sons';
const PAGES = ['telephone.html', 'render.html', 'jam.html'];
const WAIT = 4000;
const EXTRA = ['manifest.webmanifest', 'icons/favicon-32.png', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'vendor/lamejs/lamejs.iife.js'];

/**
 * Que faire d'une adresse ? base : le dossier de l'application.
 * 'page' (réseau d'abord), 'app' (fichier à empreinte : copie d'abord), 'son' (copie d'abord, gardé), 'frais' (réseau
 * d'abord, copie sinon), null (on ne s'en mêle pas).
 */
function rule(url, base) {
  const u = new URL(url);
  const b = new URL(base);
  if (u.origin !== b.origin) {
    const m = /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/([^/]+)\//.exec(url);
    return m && /^[0-9a-f]{40}$/.test(m[1]) ? 'son' : null;
  }
  if (!u.pathname.startsWith(b.pathname)) return null;
  const path = u.pathname.slice(b.pathname.length);
  if (PAGES.includes(path)) return 'page';
  if (/^(js|css)\//.test(path)) return u.searchParams.has('v') ? 'app' : null;
  if (path.startsWith('samples/')) return path.endsWith('.json') ? 'frais' : 'son';
  return EXTRA.includes(path) || path.startsWith('fonts/') ? 'frais' : null;
}
/** Les scripts et feuilles de style d'une page, avec leur empreinte. */
const refs = (html) => [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+\?v=[^"]+)"/g)].map((m) => m[1]);

if (typeof module !== 'undefined') module.exports = { rule, refs, PAGES, EXTRA };
else serve(/** @type {any} */ (self));

function serve(sw) {
  const base = sw.registration.scope;
  const full = (path) => new URL(path, base).href;
  const find = (name, url) => caches.match(url, { ignoreVary: true, cacheName: name });

  const sized = (r, body) => new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream', 'Content-Length': String(body.byteLength) } });

  /** Copie les pages et tout ce qu'elles chargent ; ce qui ne sert plus est retiré. */
  let copying = null;
  function copyApp() {
    if (!copying) copying = doCopy().finally(() => (copying = null));
    return copying;
  }
  async function doCopy() {
    const cache = await caches.open(APP);
    const pages = await Promise.all(PAGES.map(async (path) => {
      const r = await fetch(full(path), { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status + ' ' + path);
      return { url: full(path), r, files: refs(await r.clone().text()).map(full) };
    }));
    const files = [...new Set(pages.flatMap((p) => p.files))];
    await Promise.all([...files, ...EXTRA.map(full)].map(async (url) => {
      if (await find(APP, url)) return;
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status + ' ' + url);
      await cache.put(url, sized(r, await r.arrayBuffer()));
    }));
    await Promise.all(pages.map((p) => cache.put(p.url, p.r)));
    const keep = new Set([...files, ...EXTRA.map(full), ...pages.map((p) => p.url)]);
    await Promise.all((await cache.keys()).filter((q) => rule(q.url, base) === 'app' && !keep.has(q.url)).map((q) => cache.delete(q)));
  }

  async function page(url, request) {
    const key = url.split(/[?#]/)[0];
    const net = fetch(request);
    const late = new Promise((done) => setTimeout(done, WAIT));
    const first = await Promise.race([net, late]).catch(() => null);
    if (first && first.ok) return first;
    const kept = await find(APP, key);
    return kept || net;
  }
  async function app(url, request) {
    return (await find(APP, url)) || fetch(request);
  }
  async function fresh(url, request) {
    const name = rule(url, base) === 'frais' && new URL(url).pathname.includes('/samples/') ? SONS : APP;
    try {
      const r = await fetch(request);
      if (r.ok) return await keep(name, url, r);
      return r;
    } catch (e) {
      const kept = await find(name, url);
      if (kept) return kept;
      throw e;
    }
  }
  async function sound(url, request) {
    const kept = await find(SONS, url);
    if (kept) return kept;
    const r = await fetch(request);
    return r.ok && r.status === 200 ? keep(SONS, url, r) : r;
  }
  /**
   * Range une réponse, avec sa vraie taille (la feuille « Sans réseau » l'additionne). Place manquante : tant pis. Plus de
   * copie de l'application : l'utilisateur a libéré la place, on ne garde plus rien.
   */
  async function keep(name, url, r) {
    if (!(await caches.has(APP))) return r;
    const body = await r.arrayBuffer();
    const make = () => sized(r, body.slice(0));
    try {
      await (await caches.open(name)).put(url, make());
    } catch (e) {
      console.warn('Sans réseau : son pas gardé', e);
    }
    return make();
  }

  sw.addEventListener('install', (e) => {
    sw.skipWaiting();
    e.waitUntil(copyApp());
  });
  sw.addEventListener('activate', (e) => e.waitUntil(sw.clients.claim()));
  // « copie » (js/phoneoffline.js) : la copie manque alors que le service worker est déjà là (place libérée, puis remise)
  sw.addEventListener('message', (e) => e.data === 'copie' && e.waitUntil(copyApp().then(() => e.ports[0].postMessage(true), () => e.ports[0].postMessage(false))));
  sw.addEventListener('fetch', (e) => {
    const { request } = e;
    if (request.method !== 'GET' || request.headers.has('range')) return;
    const { url } = request;
    const what = rule(url, base);
    if (what === 'page') {
      e.respondWith(page(url, request));
      if (request.destination === 'document') e.waitUntil(copyApp().catch(() => {})); // une nouvelle version : la copie suit
    } else if (what === 'app') e.respondWith(app(url, request));
    else if (what === 'frais') e.respondWith(fresh(url, request));
    else if (what === 'son') e.respondWith(sound(url, request));
    else if (request.mode === 'navigate' && [base, full('index.html')].includes(url.split(/[?#]/)[0]))
      // l'adresse courte, qui renvoie les téléphones vers leur page : sans réseau, on y va directement
      e.respondWith(fetch(request).catch(() => Response.redirect(full('telephone.html'))));
  });
}
