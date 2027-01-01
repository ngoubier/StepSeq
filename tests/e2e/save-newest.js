/*
 * Aucune version récente n'est remplacée par une ancienne (js/store.js, SS.store.put et SS.localSong ; js/main.js) :
 *   node tests/e2e/save-newest.js
 *  1. chanson renommée sur la page téléphone puis « Version complète » : le nouveau nom reste ;
 *  2. copie locale impossible (stockage plein) puis rechargement : c'est l'état de « Mes chansons » qui s'ouvre, aussi
 *     quand la chanson en cours a changé entre-temps ;
 *  3. même chanson dans deux onglets : ce que l'autre onglet avait enregistré reste dans les versions ;
 *  4. page fermée avant l'enregistrement dans « Mes chansons » : la copie locale, plus récente, s'ouvre ;
 *  5. chanson restée dans l'assistant (sans piste) : elle s'y rouvre toujours.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf' };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const ID = 'chansontest1';
const SONG = JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(ROOT, 'demos', 'train-de-nuit.stepseq.json'), 'utf8')), id: ID, title: 'Départ' });

(async () => {
  await new Promise((r) => server.listen(0, r));
  const URL = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch();
  const errs = [];
  /** Un navigateur neuf où la chanson est ouverte et enregistrée. */
  const start = async () => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 860 } });
    const page = await open(ctx, 'telephone.html'); // cette page n'écrit pas la copie locale : elle sert à la poser
    await page.evaluate((s) => localStorage.setItem('stepseq.autosave', s), SONG);
    await go(page, 'index.html');
    return { ctx, page };
  };
  const open = async (ctx, name) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(e.message));
    await go(page, name);
    return page;
  };
  const go = async (page, name) => {
    await page.goto(URL + name);
    await wait(1800);
  };
  const setTitle = async (page, t) => {
    await page.fill('#title', t);
    await page.dispatchEvent('#title', 'input');
  };
  const setTempo = async (page, v) => {
    await page.fill('#tempo', String(v));
    await page.dispatchEvent('#tempo', 'change');
  };
  const saved = (page, id = ID) => page.evaluate(async (i) => JSON.parse(await SS.store.get(i)), id);
  const versions = (page) =>
    page.evaluate(async (i) => {
      const out = [];
      for (const v of await SS.store.versions(i)) out.push(JSON.parse(await SS.store.getVersion(v.vid)));
      return out.map((p) => `${p.title}/${p.tempo}`);
    }, ID);
  /** Le navigateur refuse la copie locale, comme quand son stockage est plein. */
  const fullStorage = (page) =>
    page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (String(k).startsWith('stepseq.autosave')) throw new DOMException('plein', 'QuotaExceededError');
        return set.call(this, k, v);
      };
    });

  await Promise.all([
    // 1. téléphone puis version complète
    (async () => {
      const { ctx, page } = await start();
      ok((await saved(page)).title === 'Départ', 'chanson de départ enregistrée');
      await go(page, 'telephone.html');
      await page.click('.ph-song');
      await page.click('.ph-act[data-act="songmore"]');
      await page.click('[data-act="songren"]');
      await page.fill('.ph-sheet input', 'Renommée au téléphone');
      await page.click('.ph-sheet .ph-next');
      await wait(600);
      await go(page, 'index.html');
      ok((await page.inputValue('#title')) === 'Renommée au téléphone', 'renommée au téléphone : le nom reste à l’écran');
      ok((await saved(page)).title === 'Renommée au téléphone', '… et dans « Mes chansons »');
      await page.reload();
      await wait(1500);
      ok((await page.inputValue('#title')) === 'Renommée au téléphone', '… et après un rechargement');
      await ctx.close();
    })(),
    // 2. stockage plein
    (async () => {
      const { ctx, page } = await start();
      await fullStorage(page);
      await setTitle(page, 'Modifiée, stockage plein');
      await wait(1700);
      await page.reload();
      await wait(1800);
      ok((await page.inputValue('#title')) === 'Modifiée, stockage plein', 'stockage plein puis rechargement : la version récente s’ouvre');
      ok((await saved(page)).title === 'Modifiée, stockage plein', '… et reste dans « Mes chansons »');
      await fullStorage(page);
      await page.click('#appMenuBtn');
      await page.click('#newProject');
      await wait(600);
      await page.click('#bwEmpty');
      await wait(300);
      await setTitle(page, 'Autre chanson');
      await wait(1700);
      await page.reload();
      await wait(1800);
      ok((await page.inputValue('#title')) === 'Autre chanson', 'stockage plein, chanson suivante : c’est elle qui s’ouvre');
      ok((await saved(page)).title === 'Modifiée, stockage plein', '… la précédente est intacte');
      await ctx.close();
    })(),
    // 3. deux onglets
    (async () => {
      const { ctx, page: a } = await start();
      const c = await open(ctx, 'index.html');
      await setTempo(c, 77);
      await wait(1700);
      ok((await saved(a)).tempo === 77, 'deux onglets : le second enregistre le tempo 77');
      await setTitle(a, 'Onglet A');
      await wait(1700);
      ok((await saved(a)).title === 'Départ', '… le premier, en retard, n’écrit plus (suite : save-tabs.js)');
      await a.click('.save-pop >> text=Garder celle-ci');
      await wait(500);
      const v = await versions(a);
      ok((await saved(a)).title === 'Onglet A' && v.includes('Départ/77'), `… remplacé par le premier, il reste dans les versions (${v.join(', ')})`);
      const n = v.length;
      await setTitle(a, 'Onglet A, suite');
      await wait(1700);
      ok((await versions(a)).length === n, 'un seul onglet qui continue n’ajoute pas de version');
      await ctx.close();
    })(),
    // 4. fermée avant l'enregistrement dans la bibliothèque (0,4 s : copie locale ; 1,2 s : bibliothèque)
    (async () => {
      const { ctx, page } = await start();
      await setTitle(page, 'Fermée vite');
      await wait(700);
      ok((await saved(page)).title === 'Départ', 'fermée vite : « Mes chansons » a encore l’ancien titre');
      const n = (await versions(page)).length;
      await page.reload();
      await wait(1800);
      ok((await page.inputValue('#title')) === 'Fermée vite' && (await saved(page)).title === 'Fermée vite', '… la copie locale s’ouvre et s’enregistre');
      ok((await versions(page)).length === n, '… sans version en trop');
      await ctx.close();
    })(),
    // 5. chanson seulement dans l'assistant
    (async () => {
      const { ctx, page } = await start();
      await page.click('#appMenuBtn');
      await page.click('#newProject');
      await wait(600);
      await page.click('#bandStyles [data-v="synthwave"]');
      await page.click('#bandPresets .band-preset >> nth=0');
      await wait(300);
      await page.dispatchEvent('#bwNext', 'click');
      await wait(2600);
      const before = await page.evaluate(() => SS.band.active() && SS.band._state.wiz.step);
      await page.reload();
      await wait(1800);
      const after = await page.evaluate(() => SS.band.active() && SS.band._state.wiz.step);
      ok(before > 1 && after === before, `chanson de l’assistant : rouverte à la même étape (${before} → ${after})`);
      await ctx.close();
    })(),
  ]);
  ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
