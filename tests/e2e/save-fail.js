/*
 * Quand « Mes chansons » refuse l'enregistrement (stockage plein, simulé : Chromium sans écran ignore les quotas imposés) :
 *   node tests/e2e/save-fail.js [dossier-captures]
 *  - ordinateur (js/store.js, js/savepanel.js) : indicateur rouge, panneau, nouvel essai, question avant de quitter ;
 *  - téléphone (js/phone.js, js/phoneunsaved.js) : la chanson reste ouverte, l'accueil propose de la reprendre.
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
const SHOTS = process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const URL = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } }); // noms de fichiers accentués
  const errs = [];
  /** Un navigateur neuf. full(true) : IndexedDB refuse d'écrire, comme un stockage plein ; full(false) : place faite. */
  const start = async (opts) => {
    const ctx = await b.newContext({ deviceScaleFactor: SHOTS ? 2 : 1, ...opts });
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        if (sessionStorage.getItem('test.full')) throw new DOMException('stockage plein', 'QuotaExceededError');
        return put.apply(this, a);
      };
    });
    const full = (on) => page.evaluate((v) => (v ? sessionStorage.setItem('test.full', '1') : sessionStorage.removeItem('test.full')), on);
    return { ctx, page, full };
  };
  const shot = (page, n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n) });
  const saved = (page, id) => page.evaluate(async (i) => JSON.parse(await SS.store.get(i)), id);
  const status = (page) => page.evaluate(() => ({ text: document.querySelector('#saveStatus .ss-text').textContent, red: document.querySelector('#saveStatus').classList.contains('error') }));

  const desktop = async () => {
    const { ctx, page, full } = await start({ viewport: { width: 1440, height: 860 }, acceptDownloads: true });
    const asked = [];
    let answer = false;
    page.on('dialog', (d) => {
      asked.push(d.message());
      return answer ? d.accept() : d.dismiss();
    });
    await page.goto(URL + 'telephone.html');
    await page.evaluate((s) => localStorage.setItem('stepseq.autosave', s), SONG);
    await page.goto(URL + 'index.html');
    await wait(1800);
    const setTitle = async (t) => {
      await page.fill('#title', t);
      await page.dispatchEvent('#title', 'input');
      await wait(1700);
    };
    ok((await status(page)).text === 'Enregistré', 'ordinateur : « Enregistré » au départ');
    await full(true);
    await setTitle('Stockage plein');
    let s = await status(page);
    ok(s.red && s.text === 'Pas enregistré', `stockage plein : indicateur rouge « ${s.text} »`);
    ok((await saved(page, ID)).title === 'Départ', '… « Mes chansons » a bien gardé l’ancien état');
    await page.click('#saveStatus');
    const pop = (await page.textContent('.save-pop')).replace(/\s+/g, ' ');
    ok(/Stockage du navigateur plein/.test(pop) && /Dernier enregistrement à \d\d:\d\d/.test(pop) && /Enregistrer un fichier/.test(pop) && /Libérer de la place/.test(pop), `panneau : ${pop}`);
    await shot(page, 'ordinateur.png');
    await page.keyboard.press('Escape');
    ok(!(await page.$('.save-pop')) && (await page.evaluate(() => document.activeElement.id)) === 'saveStatus', 'Échap ferme le panneau et rend le focus');
    await page.click('#saveStatus');
    await page.click('.save-pop >> text=Réessayer');
    await wait(400);
    ok((await page.isVisible('.save-pop')) && (await status(page)).red, 'Réessayer, toujours plein : le panneau reste');

    // quitter la chanson : on demande d'abord
    await page.keyboard.press('Escape');
    await page.click('#appMenuBtn');
    await page.click('#newProject');
    await wait(600);
    ok(asked.length === 1 && /n’est pas enregistrée/.test(asked[0]) && (await page.inputValue('#title')) === 'Stockage plein', 'Nouvelle chanson : confirmation, et « Annuler » garde la chanson');

    // la place est faite : redevient vert tout seul
    await full(false);
    await page.click('#saveStatus');
    await page.click('.save-pop >> text=Réessayer');
    await wait(600);
    s = await status(page);
    ok(!s.red && s.text === 'Enregistré' && !(await page.$('.save-pop')), 'place faite, Réessayer : vert, panneau fermé');
    ok((await saved(page, ID)).title === 'Stockage plein', '… et la chanson est dans « Mes chansons »');
    await full(true);
    await setTitle('Encore plein');
    ok((await status(page)).red, 'de nouveau plein : rouge');
    await full(false);
    await setTitle('De nouveau bon');
    ok(!(await status(page)).red && (await saved(page, ID)).title === 'De nouveau bon', 'la modification suivante réessaie toute seule');
    answer = true;
    await page.click('#appMenuBtn');
    await page.click('#newProject');
    await wait(600);
    ok(asked.length === 1 && (await page.isVisible('#bandDialog')), 'enregistrée : Nouvelle chanson sans question');
    await ctx.close();
  };

  const phone = async () => {
    const { ctx, page, full } = await start({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
    const count = () => page.evaluate(async () => (await SS.store.list()).length);
    const toMix = async () => {
      await page.click('[data-act="new"]');
      await page.click('[data-act="style"]');
      for (let i = 0; i < 4 && !(await page.$('#phFoot [data-act="create"]')); i++) await page.click('#phFoot .ph-next');
    };
    await page.goto(URL + 'telephone.html');
    await wait(1000);
    // une vieille chanson, à supprimer pour faire de la place
    await page.evaluate((s) => SS.store.put(JSON.parse(s), s), SONG);
    await page.reload();
    await wait(1000);
    await full(true);
    await toMix();
    await page.click('#phFoot [data-act="create"]');
    await page.waitForSelector('.ph-failsheet');
    const sheet = (await page.textContent('.ph-failsheet')).replace(/\s+/g, ' ');
    ok(/Stockage du téléphone plein/.test(sheet) && /Libérer de la place/.test(sheet) && /Enregistrer un fichier/.test(sheet), `téléphone : ${sheet}`);
    ok((await page.evaluate(() => location.hash)) === '#mix' && (await count()) === 1, '… on reste sur l’écran, rien n’est effacé');
    await shot(page, 'telephone-1.png');
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 5000 }).catch(() => null),
      page.evaluate(() => (navigator.canShare = () => false)).then(() => page.click('.ph-failsheet [data-act="unfile"]')),
    ]);
    ok(!!dl && /\.stepseq\.json$/.test(dl.suggestedFilename()) && (await page.isVisible('.ph-failsheet')), 'Enregistrer un fichier : la chanson est téléchargée, la feuille reste' + (dl ? ` (${dl.suggestedFilename()})` : ' : aucun fichier'));

    await page.click('.ph-failsheet [data-act="unfree"]');
    await page.waitForSelector('.ph-unsaved');
    const title = await page.textContent('.ph-unsaved b');
    ok((await page.evaluate(() => location.hash)) === '' && !!title, `Libérer de la place : l’accueil propose de reprendre « ${title} »`);
    await shot(page, 'telephone-2.png');
    await page.reload();
    await wait(1000);
    ok((await page.textContent('.ph-unsaved b')) === title, 'page rechargée : toujours proposée');
    await page.click('[data-act="undrop"]');
    ok(!(await page.$('.ph-unsaved')), '✕ : abandonnée');
    await page.click('[data-act="undropundo"]');
    ok((await page.textContent('.ph-unsaved b')) === title, '… Annuler la remet');

    await page.click(`.ph-song[data-id="${ID}"]`);
    await page.click('.ph-act[data-act="songmore"]');
    await page.click('[data-act="del"]');
    await page.click('[data-act="unresume"]');
    await wait(400);
    ok((await page.evaluate(() => location.hash)) === '#mix' && (await count()) === 0, 'Reprendre : l’écran d’avant, et la suppression en attente est faite');
    await page.goBack();
    ok((await page.evaluate(() => location.hash)) === '#parties', 'Retour passe par les étapes d’avant');
    await page.goForward();
    await full(false);
    await page.click('#phFoot [data-act="create"]');
    await wait(1500);
    const list = await page.evaluate(async () => (await SS.store.list()).map((s) => s.title));
    ok(list.length === 1 && list[0] === title && !(await page.$('.ph-unsaved')) && (await page.evaluate(() => location.hash)) === '', 'place faite, Créer : enregistrée sous le même nom, plus de bandeau');
    await full(true);
    await page.click('.ph-act[data-act="songmore"]');
    await page.click('[data-act="songren"]');
    await page.fill('.ph-sheet input', 'Autre nom');
    await page.click('.ph-sheet .ph-next');
    await wait(400);
    ok(/Pas renommée/.test(await page.textContent('.ph-toast')), 'Renommer sans place : un message');
    await ctx.close();
  };

  await Promise.all([desktop(), phone()]);
  ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
