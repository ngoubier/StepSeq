/*
 * Téléphone : les onglets du bas et la ligne ▶ (js/phonetabs.js) :
 *   node tests/e2e/phone-onglets.js [dossier-captures]
 *  1. après le style : cinq onglets, le point montre le suivant ; le nom de la chanson en haut ;
 *  2. une scène ou une piste choisie : les onglets restent, l'écran reste dans la page (360 × 640, et couché) ;
 *  3. la ligne ▶ : toucher un bloc écoute depuis lui ; l'écoute continue d'un onglet à l'autre ; un tempo changé la
 *     relance au même bloc ; les blocs vont avec ceux de la chanson ;
 *  4. l'écran d'une piste cache les onglets, ‹ ramène à Scènes, ‹ encore à l'accueil ;
 *  5. Terminé ; Modifier ouvre Scènes, sans Terminé ni point ; ↶ dans Accords puis ‹ revient bien.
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
const SHOTS = process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(8000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  const shot = async (n) => SHOTS && (await wait(250), page.screenshot({ path: path.join(SHOTS, `${n}.png`) }));
  const c = (act, more = '') => page.click(`[data-act="${act}"]${more}`);
  const tab = (v) => c('step', `[data-v="${v}"]`);
  const text = async (q) => ((await page.$(q)) ? (await page.textContent(q)).replace(/\s+/g, ' ').trim() : '');
  const hash = () => page.evaluate(() => location.hash);
  const state = () =>
    page.evaluate(() => {
      const t = (q) => (document.querySelector(q) || {}).textContent || '';
      const nav = document.querySelector('#phTabs');
      return { on: t('.ph-tab.on'), next: t('.ph-tab.new'), n: nav.hidden ? 0 : nav.children.length, title: t('#phTop .ph-title'), block: [...document.querySelectorAll('.ph-blocks button')].findIndex((x) => x.classList.contains('on')) };
    });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#phTabs').getBoundingClientRect().bottom <= innerHeight + 1 && document.querySelector('#phBody').clientHeight > 90);

  // 1. nouvelle chanson
  ok((await state()).n === 0, 'accueil : pas d’onglets');
  await c('new');
  ok((await state()).n === 0, 'Style : pas d’onglets');
  await c('style');
  let s = await state();
  ok(s.n === 5 && s.on === 'Tempo' && s.next === 'Pistes' && s.title === 'Nouvelle chanson', `après le style : ${JSON.stringify(s)}`);
  ok((await page.$$eval('.ph-tab', (l) => l.map((x) => x.textContent).join(' '))) === 'Tempo Pistes Song Scènes Mixeur', 'Tempo, Pistes, Song, Scènes, Mixeur');
  await tab('musiciens');
  await page.waitForSelector('.ph-saved.ok');
  s = await state();
  ok(s.on === 'Pistes' && s.next === 'Song' && s.title !== 'Nouvelle chanson' && !!s.title, `onglet suivant : ${JSON.stringify(s)}`);
  await shot('1-pistes');

  // 2. une sélection ne cache pas les onglets
  await c('musel', '[data-id="bass"] .ph-ico');
  ok(!!(await page.$('[data-act="muren"]')) && (await state()).n === 5, 'piste choisie : Renommer, Retirer, et les onglets');
  await tab('scenes');
  await c('scsel', '[data-i="1"]');
  ok(!!(await page.$('[data-act="scdup"]')) && (await state()).n === 5, 'scène choisie : ses actions, et les onglets');
  await shot('2-song');
  await page.setViewportSize({ width: 360, height: 640 });
  ok(await fits(), '360 × 640 : tout tient, scène choisie');
  await page.setViewportSize({ width: 740, height: 360 });
  await tab('scenes');
  ok(await fits(), 'couché (740 × 360) : tout tient');
  await shot('6-couche');
  await page.setViewportSize({ width: 390, height: 760 });
  ok(!(await page.$('.ph-sc.sel')), 'l’onglet ouvert touché encore : plus de sélection');

  // 3. la ligne ▶
  const same = await page.evaluate(() => SS.phoneSong.STYLES.filter((st) => {
    const r = SS.phoneSong.fresh(st.id);
    const p = SS.phoneSong.build(r, { id: 'x', title: 'x' });
    return p.song.length !== r.scenes.length || p.song.some((x, i) => SS.phoneSong.typeIn(p, x.scene) !== r.scenes[i]);
  }).map((st) => st.id));
  ok(!same.length, `un bloc de la ligne = un bloc de la chanson, dans tous les styles ${same.join(' ')}`);
  await c('from', '[data-i="2"]');
  const starts = async (i, what) => {
    await page.waitForFunction((n) => !document.querySelector('.ph-head').hidden && [...document.querySelectorAll('.ph-blocks button')].findIndex((x) => x.classList.contains('on')) === n, i, { timeout: 40000 }).catch(() => {});
    ok((await state()).block === i && (await text('[data-act="draft"]')) === '■', what);
  };
  await starts(2, 'bloc 3 touché : l’écoute part du Refrain');
  const head = () => page.$eval('.ph-head', (x) => x.getBoundingClientRect().left);
  const h0 = await head();
  await wait(1200);
  ok((await head()) > h0, 'le trait avance');
  await tab('parties');
  await page.waitForFunction(() => document.querySelector('.ph-blocks button:nth-child(3).on'), null, { timeout: 2000 }).catch(() => {}); // le bloc se rallume à l'image suivante
  ok((await state()).block === 2 && (await text('#phFoot')).includes('Sons'), 'Scènes : l’écoute continue, ♪ Sons');
  await shot('3-scenes');
  await tab('tempo');
  await c('tempo', '[data-d="1"]');
  await page.waitForFunction(() => /Calcul/.test(document.querySelector('.ph-calc').textContent), null, { timeout: 5000 }).catch(() => {});
  ok(/Calcul/.test(await text('.ph-calc')), `tempo changé : ${await text('.ph-calc')}`);
  await starts(2, '… et l’écoute reprend au même bloc');
  await c('draft');
  ok((await text('[data-act="draft"]')) === '▶' && (await state()).block === -1, '■ arrête');

  // 4. l'écran d'une piste
  await tab('parties');
  ok((await state()).next === 'Mixeur', 'le point suit l’étape la plus avancée');
  await c('cell', '[data-mu="bass"][data-sc="verse"]');
  s = await state();
  ok(s.n === 0 && /^Basse · Couplet/.test(s.title), `écran d’une piste : pas d’onglets, « ${s.title} »`);
  await c('back');
  await page.waitForFunction(() => location.hash === '#parties');
  ok((await state()).on === 'Scènes', '‹ : Scènes');
  await tab('mix');
  ok((await text('[data-act="create"]')) === 'Terminé' && !(await state()).next, 'Mixeur : Terminé, plus de point');
  await shot('4-mixeur');
  await c('back');
  await page.waitForFunction(() => !location.hash);
  await wait(400);
  ok((await text('.ph-todo')).includes('Mixeur'), `‹ d’un onglet : l’accueil, « ${await text('.ph-todo')} »`);

  // 5. Terminé, puis Modifier
  await c('edit');
  await page.waitForFunction(() => location.hash === '#mix');
  await c('create');
  await page.waitForFunction(() => !location.hash);
  await wait(900);
  await c('edit');
  await page.waitForFunction(() => location.hash === '#parties');
  await tab('mix');
  s = await state();
  ok(!(await page.$('[data-act="create"]')) && !s.next && s.n === 5, 'Modifier ouvre Scènes ; au Mixeur, ni Terminé ni point');
  await tab('scenes');
  await c('add', '[data-id="bridge"]');
  if (!(await page.$('[data-act="chords"]'))) await page.click('.ph-sclist .ph-sc:last-child .t');
  await c('chords');
  await page.waitForFunction(() => location.hash === '#accords');
  await c('undo'); // le Pont n'existe plus : Song
  ok((await hash()) === '#scenes' && (await state()).on === 'Song', '↶ dans Accords d’une scène ajoutée : Song');
  await c('back');
  await wait(500);
  ok((await hash()) === '' && !!(await page.$('[data-act="new"]')), '… et ‹ ramène à l’accueil');
  ok(!errs.length, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
