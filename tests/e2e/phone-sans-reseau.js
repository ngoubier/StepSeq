/*
 * Téléphone : ouvrir StepSeq sans réseau (sw.js, js/phoneoffline.js, js/phoneofflineui.js) :
 *   node tests/e2e/phone-sans-reseau.js [dossier-captures]
 *   node tests/e2e/phone-sans-reseau.js --taille   télécharge « Les 15 styles » et donne leur taille (PACK_MB)
 *  1. avec du réseau : « Prêt sans réseau », les sons des chansons arrivent tout seuls, la feuille le dit ;
 *     une nouvelle version en ligne s'ouvre tout de suite, et la copie suit ;
 *  2. serveur et internet coupés : la page s'ouvre (aussi par l'adresse courte), la chanson gardée sonne pareil, ce qui
 *     attend le réseau est grisé (Drive, chanson, styles, sons) ;
 *  3. le réseau revient : ce qui manquait arrive ; Libérer la place efface tout sauf les chansons ; Garder remet la copie.
 * Le même profil de navigateur sert aux trois lancements ; « internet coupé » : un proxy qui ne répond pas.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf' };
const swap = new Map(); // fichiers servis autrement : la « nouvelle version »
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, name);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  if (swap.has(name)) return res.end(swap.get(name));
  fs.createReadStream(file).pipe(res);
});
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};
const SIZE = process.argv.includes('--taille');
const SHOTS = SIZE ? null : process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  const url = `http://localhost:${port}/`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stepseq-sans-reseau-'));
  const errs = [];
  const open = async (offline, size = { width: 390, height: 844 }) => {
    const cx = await chromium.launchPersistentContext(dir, {
      viewport: size, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, args: ['--autoplay-policy=no-user-gesture-required'],
      ...(offline ? { proxy: { server: 'http://127.0.0.1:1', bypass: 'localhost' } } : {}),
    });
    await cx.addInitScript(() => localStorage.getItem('ss.sansreseau') || localStorage.setItem('ss.sansreseau', '1')); // http : à demander
    const p = cx.pages()[0] || (await cx.newPage());
    p.setDefaultTimeout(40000);
    p.on('pageerror', (e) => errs.push(e.message));
    return [cx, p];
  };
  const shot = async (p, n) => {
    if (!SHOTS) return;
    await p.waitForTimeout(250);
    await p.screenshot({ path: path.join(SHOTS, `${n}.png`) });
  };
  const ready = (p) => p.waitForFunction(() => /Prêt sans réseau/.test((document.querySelector('.ph-offline') || { textContent: '' }).textContent));
  const song = (p, style, title) => p.evaluate(async ([st, t]) => {
    const P = SS.phoneSong;
    const proj = P.build(P.fresh(st), { id: t, title: t });
    const sc = P.sceneIn(proj, 'chorus') || proj.scenes[0];
    proj.song = [{ scene: sc.id, repeat: 1 }]; // une scène : calcul court
    await SS.store.put(proj, SS.serialize(proj));
  }, [style, title]);
  /** Niveau de la chanson calculée : sans ses sons, il tombe. */
  const level = (p, id) => p.evaluate(async (x) => {
    const r = await SS.preListen.render(SS.normalizeProject(JSON.parse(await SS.store.get(x))), 'song', 0, { sampleRate: 22050, signal: new AbortController().signal });
    const d = r.buffer.getChannelData(0);
    let e = 0;
    for (let i = 0; i < d.length; i += 5) e += d[i] * d[i];
    return 10 * Math.log10((e * 5) / d.length);
  }, id);
  const songRow = (p) => p.waitForFunction(() => document.querySelectorAll('.ph-offrow .ph-offtick').length >= 2);

  // 1. avec du réseau
  let [cx, p] = await open(false);
  await p.goto(url + 'telephone.html');
  await ready(p);
  ok(true, 'première ouverture : « Prêt sans réseau »');
  if (SIZE) {
    await p.evaluate(async () => {
      if (!(await SS.phoneOffline.download(await SS.phoneOffline.packFiles()))) throw new Error('pas tout arrivé');
    });
    console.log('Les 15 styles :', await p.evaluate(async () => `${((await SS.phoneOffline.sizes()).sons / 1e6).toFixed(1)} Mo, ${(await SS.phoneOffline.refresh()).size} fichiers`));
    await cx.close();
    return server.close();
  }
  await song(p, 'ballade', 'Ville dorée');
  await p.reload();
  await ready(p);
  await p.click('.ph-offline');
  await songRow(p);
  const sheet = await p.$eval('.ph-offrows', (x) => x.textContent);
  ok(/L’application[3-6] Mo✓Ta chansonses sons, \d+ Mo✓Les 15 styles.*Télécharger/.test(sheet), `la feuille : les sons de la chanson sont arrivés tout seuls (${sheet})`);
  ok(await p.$$eval('.ph-offsheet button:not(.help-tip)', (l) => l.every((x) => x.getBoundingClientRect().height >= 43)), 'boutons de 44 px');
  await shot(p, '2-feuille');
  await p.click('[data-act="sheetno"]');
  await shot(p, '1-accueil');
  const before = await level(p, 'Ville dorée');
  // l'ordinateur n'est jamais copié
  const desk = await p.evaluate(async () => (await (await caches.open('stepseq-app')).keys()).map((q) => new URL(q.url).pathname).filter((x) => /index\.html|\/band\.js$|\/main\.js$/.test(x)));
  ok(!desk.length, 'la version de l’ordinateur n’est pas copiée');
  // une nouvelle version en ligne
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  swap.set('js/version.js', read('js/version.js').replace(/\d+\.\d+\.\d+/, '99.0.0'));
  ['telephone.html', 'jam.html'].forEach((f) => swap.set(f, read(f).replace(/js\/version\.js\?v=\w+/, 'js/version.js?v=nouvelle')));
  await p.reload();
  ok((await p.evaluate(() => window.SS_VERSION)) === '99.0.0', 'une nouvelle version en ligne s’ouvre tout de suite, sans passer par la copie');
  await p.waitForFunction(async () => /version\.js\?v=nouvelle/.test(await (await caches.match('telephone.html', { cacheName: 'stepseq-app' })).text()));
  const kept = await p.evaluate(async () => (await (await caches.open('stepseq-app')).keys()).map((q) => q.url).filter((x) => /js\/version\.js/.test(x)));
  ok(kept.length === 1 && /nouvelle$/.test(kept[0]), 'la copie suit, l’ancienne est retirée');
  await song(p, 'reggae', 'Soleil couchant'); // jamais passée par l'accueil : ses sons ne sont pas là
  await cx.close();
  server.closeAllConnections();
  await new Promise((r) => server.close(r));

  // 2. sans réseau
  [cx, p] = await open(true);
  const t0 = Date.now();
  await p.goto(url + 'telephone.html');
  await p.waitForSelector('.ph-offbadge');
  ok((await p.evaluate(() => window.SS_VERSION)) === '99.0.0', `sans réseau : StepSeq s’ouvre en ${Date.now() - t0} ms, dernière version copiée`);
  await p.waitForSelector('.ph-song.away');
  const songs = await p.$$eval('.ph-song', (l) => l.map((x) => `${x.querySelector('.t').textContent}${x.classList.contains('away') ? ' (grisée)' : ''}`).sort().join(', '));
  ok(songs === 'Soleil couchant (grisée), Ville dorée', `les chansons : ${songs}`);
  ok((await p.$('.ph-offline')) === null && (await p.$$eval('.ph-drive', (l) => l.every((x) => x.disabled))), 'Drive attend le réseau');
  await shot(p, '3-sans-reseau');
  const after = await level(p, 'Ville dorée');
  ok(Math.abs(after - before) < 0.5, `la chanson gardée sonne pareil (${before.toFixed(1)} et ${after.toFixed(1)} dB)`);
  await p.click('[data-act="new"]');
  await p.waitForSelector('.ph-style.away[data-id="reggae"]');
  await p.waitForTimeout(300);
  ok((await p.$('.ph-style.away[data-id="ballade"]')) === null, 'écran Style : Ballade est là, Reggae attend ses sons');
  await p.click('[data-act="style"][data-id="ballade"]');
  await p.click('[data-act="step"][data-v="musiciens"]');
  await p.click('[data-act="snd"][data-id="keys"]');
  await p.waitForSelector('.sp-row.away');
  const rows = await p.evaluate(() => ({ on: document.querySelector('.sp-row.on').classList.contains('away'), syn: [...document.querySelectorAll('.sp-row')].filter((x) => /data-tok="syn_/.test(x.innerHTML) && x.classList.contains('away')).length, n: document.querySelectorAll('.sp-row.away').length }));
  ok(!rows.on && !rows.syn && rows.n > 5, `sons du Clavier : ${rows.n} attendent le réseau, ni le son choisi ni les synthés`);
  await p.click('.sp-row.away .sp-pk');
  ok(/attend le réseau/.test(await p.textContent('.ph-toast')), 'en toucher un le dit');
  await shot(p, '4-sons');
  await p.goto(url);
  await p.waitForSelector('.ph-offbadge');
  ok(/telephone\.html$/.test(p.url().split('#')[0]), 'l’adresse courte mène aussi à la page du téléphone');
  await p.goto(url + 'jam.html');
  ok(await p.evaluate(() => !!(window.SS && SS.audio)), 'la Session jam s’ouvre');
  await cx.close();

  // 3. le réseau revient
  swap.clear();
  await new Promise((r) => server.listen(port, r));
  [cx, p] = await open(false, { width: 360, height: 640 });
  await p.goto(url + 'telephone.html');
  await ready(p);
  await p.click('.ph-offline');
  await songRow(p);
  const two = await p.$eval('.ph-offrows', (x) => x.textContent);
  ok(/Tes 3 chansonsleurs sons/.test(two), `le réseau revient : les sons qui manquaient arrivent (${two})`);
  const fit = await p.$eval('.ph-offsheet', (x) => x.scrollHeight <= x.clientHeight + 1 && x.scrollWidth <= x.clientWidth);
  ok(fit, '360 × 640 : la feuille tient');
  // (trois chansons : celle commencée sans réseau est enregistrée aussi)
  await p.click('[data-act="offfree"]');
  await p.waitForSelector('[data-act="offon"]');
  const left = await p.evaluate(async () => ({ caches: await caches.keys(), songs: (await SS.store.list()).length, sw: (await navigator.serviceWorker.getRegistrations()).length }));
  ok(!left.caches.length && left.songs === 3, `Libérer la place : ${await p.textContent('.ph-toast')}, les 3 chansons restent`);
  await shot(p, '5-libere');
  await p.click('[data-act="offon"]');
  await songRow(p);
  ok(true, 'Garder : la copie et les sons reviennent');
  await cx.close();
  ok(!errs.length, 'aucune erreur JavaScript ' + errs.join(' | '));
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
