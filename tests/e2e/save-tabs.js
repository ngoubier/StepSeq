/*
 * La même chanson ouverte dans deux pages du même navigateur (js/store.js, js/savepanel.js, js/phone.js) :
 *   node tests/e2e/save-tabs.js [dossier-captures]
 *  - ordinateur : l'onglet en retard n'écrit plus et demande ; Recharger, Garder celle-ci ; rien ne se perd ;
 *  - téléphone : une chanson modifiée ailleurs entre-temps n'est pas remplacée sans le demander.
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
  const b = await chromium.launch();
  const errs = [];
  const open = async (ctx, name) => {
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(URL + name);
    await wait(1800);
    return page;
  };
  const shot = (page, n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n) });
  const setTitle = async (page, t) => {
    await page.fill('#title', t);
    await page.dispatchEvent('#title', 'input');
    await wait(1700);
  };
  const setTempo = async (page, v) => {
    await page.fill('#tempo', String(v));
    await page.dispatchEvent('#tempo', 'change');
    await wait(1700);
  };
  const saved = (page, id = ID) => page.evaluate(async (i) => JSON.parse(await SS.store.get(i)), id);
  const status = (page) => page.textContent('#saveStatus .ss-text');
  const pop = async (page) => ((await page.$('.save-pop')) ? (await page.textContent('.save-pop')).replace(/\s+/g, ' ') : '');
  const versions = (page) =>
    page.evaluate(async (i) => {
      const out = [];
      for (const v of await SS.store.versions(i)) out.push(JSON.parse(await SS.store.getVersion(v.vid)));
      return out.map((p) => `${p.title}/${p.tempo}`);
    }, ID);

  const desktop = async () => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const x = await open(ctx, 'telephone.html');
    await x.evaluate((s) => localStorage.setItem('stepseq.autosave', s), SONG);
    await x.close();
    const a = await open(ctx, 'index.html');
    const c = await open(ctx, 'index.html');
    ok((await status(a)) === 'Enregistré' && !(await pop(a)) && !(await pop(c)), 'ouverte dans deux onglets sans modification : aucune alerte');
    await setTempo(c, 77);
    ok((await status(a)) === 'Modifiée ailleurs' && /Modifiée dans un autre onglet/.test(await pop(a)), `l’autre onglet est prévenu : ${await pop(a)}`);
    ok((await status(c)) === 'Enregistré' && !(await pop(c)), '… celui qui a écrit ne l’est pas');
    await a.bringToFront();
    await shot(a, 'ordinateur.png');

    // Recharger, sans changement ici
    await a.click('.save-pop >> text=Recharger');
    await wait(900);
    ok((await a.inputValue('#tempo')) === '77' && (await status(a)) === 'Enregistré' && !(await pop(a)), 'Recharger : le tempo 77 arrive, plus d’alerte');
    ok((await status(c)) === 'Enregistré' && !(await pop(c)), '… et l’autre onglet n’est pas alerté à son tour');

    // des changements des deux côtés, puis Recharger : ceux d'ici restent dans les versions
    await setTempo(c, 88);
    await a.click('#title'); // un clic ailleurs ferme le panneau
    ok(!(await pop(a)) && (await status(a)) === 'Modifiée ailleurs', 'un clic ailleurs ferme le panneau, l’indicateur reste');
    await setTitle(a, 'Écrit en retard');
    ok(/Tes derniers changements ici/.test(await pop(a)) || (await a.isVisible('.save-pop')), 'modifier ici le rouvre');
    ok((await a.evaluate(() => document.activeElement.id)) === 'title', '… sans prendre le clavier');
    ok((await saved(a)).title === 'Départ' && (await saved(a)).tempo === 88, '… et n’écrase pas l’autre version');
    await a.click('.save-pop >> text=Recharger');
    await wait(900);
    ok((await a.inputValue('#title')) === 'Départ' && (await a.inputValue('#tempo')) === '88', 'Recharger : la version de l’autre onglet');
    ok((await versions(a)).includes('Écrit en retard/77'), `… les changements d’ici sont dans les versions (${(await versions(a)).join(', ')})`);

    // Garder celle-ci
    await setTempo(c, 99);
    await setTitle(a, 'La mienne');
    await a.click('.save-pop >> text=Garder celle-ci');
    await wait(900);
    ok((await saved(a)).title === 'La mienne' && (await status(a)) === 'Enregistré', 'Garder celle-ci : elle est enregistrée');
    ok((await versions(a)).includes('Départ/99'), '… l’autre est dans les versions');
    ok((await status(c)) === 'Modifiée ailleurs', '… et c’est l’autre onglet qui est prévenu');
    await ctx.close();
  };

  const phone = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: SHOTS ? 2 : 1 });
    const page = await open(ctx, 'telephone.html');
    await page.click('[data-act="new"]');
    await page.click('[data-act="style"]');
    for (let i = 0; i < 4 && !(await page.$('#phFoot [data-act="create"]')); i++) await page.click('#phFoot .ph-next');
    await page.click('#phFoot [data-act="create"]');
    await wait(1500);
    const songs = () => page.evaluate(async () => (await SS.store.list()).map((s) => ({ id: s.id, title: s.title, tempo: s.tempo })));
    const [first] = await songs();
    const other = await open(ctx, 'telephone.html');
    const elsewhere = (tempo) =>
      other.evaluate(async ([id, t]) => {
        const p = JSON.parse(await SS.store.get(id));
        p.tempo = t;
        await SS.store.put(p, SS.serialize(p));
      }, [first.id, tempo]);
    const edit = async (before = null) => {
      await page.click(`.ph-song[data-id="${first.id}"]`);
      await page.click('.ph-act[data-act="edit"]');
      await wait(300);
      if (before) await before();
      await page.click('[data-act="tempo"][data-d="1"]'); // sans changement, rien ne serait réécrit
      for (let i = 0; i < 5 && !(await page.$('#phFoot [data-act="create"]')); i++) await page.click('#phFoot .ph-next');
    };
    await edit(() => elsewhere(61));
    await page.click('#phFoot [data-act="create"]');
    await page.waitForSelector('.ph-elsesheet');
    ok((await songs())[0].tempo === 61, `téléphone : ${(await page.textContent('.ph-elsesheet')).replace(/\s+/g, ' ')}`);
    await shot(page, 'telephone.png');
    await page.click('[data-act="createboth"]');
    await wait(1500);
    let l = await songs();
    ok(l.length === 2 && l.some((s) => s.title === `${first.title} (2)`) && l.some((s) => s.id === first.id && s.tempo === 61), `Garder les deux : ${l.map((s) => s.title).join(', ')}`);
    await edit();
    await page.click('#phFoot [data-act="create"]');
    await wait(1200);
    l = await songs();
    ok(!(await page.$('.ph-elsesheet')) && l.length === 2, 'personne d’autre n’a écrit : enregistrée sans question');
    await edit(() => elsewhere(62));
    await page.click('#phFoot [data-act="create"]');
    await page.click('[data-act="createreplace"]');
    await wait(1200);
    l = await songs();
    ok(l.length === 2 && l.find((s) => s.id === first.id).tempo !== 62, 'Remplacer : la version du téléphone est enregistrée');
    await ctx.close();
  };

  await Promise.all([desktop(), phone()]);
  ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
