/*
 * Téléphone : l'onglet Scènes, tableau scènes × pistes (js/phonetable.js) :
 *   node tests/e2e/phone-tableau.js [dossier-captures]
 *  1. une case par piste et par scène, avec son dessin ; « — » quand elle se tait ; six pistes tiennent en 360 × 640 ;
 *  2. toucher le nom d'une scène la choisit : ▶ et Calme | Normal | Énergique en bas ; encore, ou ailleurs : plus de choix ;
 *  3. ▶ joue la scène en boucle, les curseurs avancent dans sa ligne ; choisir une autre scène y passe ;
 *  4. Énergique change les dessins, pas un motif choisi ; ↶ revient ; gardé après rechargement ;
 *  5. une case ouvre la piste ; au retour, la scène reste choisie ; un autre onglet l'oublie.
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
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#phTabs').getBoundingClientRect().bottom <= innerHeight + 1 && document.querySelector('#phBody').clientHeight > 90);

  const rows = () =>
    page.$$eval('.ph-mxr', (l) => l.map((x) => ({ sc: x.dataset.row, lv: x.querySelectorAll('.ph-mxs u.f').length, on: x.querySelector('.ph-mxs').getAttribute('aria-pressed') === 'true', cells: [...x.querySelectorAll('.ph-mxc')].map((c) => (c.querySelector('path') ? c.querySelector('path').getAttribute('d') : c.textContent)), names: [...x.querySelectorAll('.ph-mxc')].map((c) => c.getAttribute('aria-label')) })));
  const row = async (sc) => (await rows()).find((x) => x.sc === sc);
  const sel = (sc) => c('mxsel', `[data-sc="${sc}"]`);
  const energy = () => page.$$eval('.ph-en button', (l) => l.map((x) => (x.classList.contains('on') ? `[${x.textContent}]` : x.textContent)).join(' '));
  const heads = () => page.$$eval('.ph-mxhd', (l) => l.filter((x) => !x.hidden).map((x) => `${x.closest('.ph-mxr').dataset.row} ${x.style.left}`));

  // 1. le tableau
  await c('new');
  await c('style');
  await tab('musiciens');
  for (const k of ['pad', 'horns', 'guitar']) {
    await c('madd');
    await c('maddk', `[data-k="${k}"]`);
  }
  await tab('parties');
  let l = await rows();
  ok(l.length === 4 && l.every((x) => x.cells.length === 6), `${l.length} scènes × ${l[0].cells.length} pistes`);
  ok(l[0].cells[1] === '—' && /Ne joue pas/.test(l[0].names[1]) && l.every((x, i) => x.cells.every((d, j) => (i === 0 && j === 1) || /^M/.test(d))), 'un dessin par case, — quand la piste se tait');
  ok(l.map((x) => x.lv).join('') === '1231', `barres d’énergie : ${l.map((x) => x.lv)}`);
  await shot('1-tableau');
  await page.setViewportSize({ width: 360, height: 640 });
  const sizes = await page.evaluate(() => {
    const z = (q) => [...document.querySelectorAll(q)].map((x) => x.getBoundingClientRect());
    const b = document.querySelector('#phBody');
    return { name: Math.min(...z('.ph-mxs').map((r) => Math.min(r.width, r.height))), cell: Math.min(...z('.ph-mxc').map((r) => r.width)), h: Math.min(...z('.ph-mxc').map((r) => r.height)), scroll: b.scrollHeight - b.clientHeight, cut: [...document.querySelectorAll('.ph-mxh span')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent) };
  });
  ok((await fits()) && sizes.name >= 60 && sizes.cell >= 40 && sizes.h >= 60 && sizes.scroll <= 0 && !sizes.cut.length, `360 × 640, six pistes : ${JSON.stringify(sizes)}`);

  // 2. une scène choisie
  await sel('verse');
  ok((await row('verse')).on && (await energy()) === 'Calme [Normal] Énergique' && !(await page.$('.ph-pl')) && !(await page.$('[data-act="mxvary"]')), `Couplet choisi : ${await energy()}`);
  ok((await fits()) && (await page.$$eval('.ph-mxbar button', (b) => b.every((x) => x.getBoundingClientRect().height >= 44 && x.scrollWidth <= x.clientWidth + 1))), 'boutons du bas : 44 points au moins, mots entiers');
  await page.setViewportSize({ width: 390, height: 760 });
  await shot('2-couplet');
  await sel('verse');
  ok(!(await row('verse')).on && !!(await page.$('.ph-pl')), 'touché encore : la ligne ▶ revient');
  await sel('verse');
  await page.click('#phBody', { position: { x: 200, y: 500 } });
  ok(!(await row('verse')).on, 'toucher ailleurs : plus de choix');

  // 3. la scène en boucle
  await sel('verse');
  await c('mxplay');
  await page.waitForFunction(() => document.querySelector('.ph-mxhd:not([hidden])'), null, { timeout: 15000 });
  const h1 = await heads();
  await wait(400);
  const h2 = await heads();
  ok(h1.length === 6 && h1.every((x) => x.startsWith('verse')) && h1[0] !== h2[0] && (await text('[data-act="mxplay"]')) === '■', `les curseurs avancent : ${h1[0]} puis ${h2[0]}`);
  await shot('3-ecoute');
  await sel('chorus');
  await page.waitForFunction(() => [...document.querySelectorAll('.ph-mxhd')].some((x) => !x.hidden && x.closest('.ph-mxr').dataset.row === 'chorus'), null, { timeout: 15000 });
  ok((await heads()).every((x) => x.startsWith('chorus')), 'Refrain choisi pendant l’écoute : la boucle y passe');
  await c('mxplay');
  ok((await text('[data-act="mxplay"]')) === '▶' && !(await heads()).length && (await row('chorus')).on, '■ arrête, le Refrain reste choisi');

  // 4. l'énergie
  await c('cell', '[data-mu="bass"][data-sc="verse"]');
  await page.locator('[data-act="motif"]:not([data-id=""]):not([data-id="off"]):not(.on)').first().click();
  await page.goBack();
  await sel('verse');
  const was = await row('verse');
  const others = JSON.stringify((await rows()).filter((x) => x.sc !== 'verse'));
  await c('mxen', '[data-e="3"]');
  const full = await row('verse');
  ok((await energy()) === 'Calme Normal [Énergique]' && full.lv === 3, `Énergique : ${await energy()}`);
  ok(full.cells[1] === was.cells[1] && full.cells[2] !== was.cells[2] && full.cells[5] !== was.cells[5], 'clavier et guitare changent, la basse choisie reste');
  ok(JSON.stringify((await rows()).filter((x) => x.sc !== 'verse')) === others, 'les autres scènes ne changent pas');
  await c('mxen', '[data-e="1"]');
  ok((await row('verse')).lv === 1 && /Léger/.test((await row('verse')).names[0]), `Calme : ${(await row('verse')).names[0]}`);
  await shot('4-calme');
  await c('undo');
  ok((await row('verse')).lv === 3 && /Couplet : Calme/.test(await text('.ph-toast')), `↶ : ${await text('.ph-toast')}`);
  await c('mxplay');

  // 5. une case, puis retour
  await c('cell', '[data-mu="keys"][data-sc="verse"]');
  ok((await hash()) === '#partie', 'une case ouvre la piste');
  await page.goBack();
  await page.waitForSelector('.ph-mx');
  ok((await row('verse')).on, 'au retour, le Couplet est toujours choisi');
  await tab('mix');
  await tab('parties');
  ok(!(await row('verse')).on, 'un autre onglet oublie le choix');
  await page.waitForSelector('.ph-saved.ok');
  await page.reload();
  await c('sel');
  await c('edit');
  await tab('parties');
  ok(JSON.stringify(await row('verse')) === JSON.stringify({ ...full, on: false }), 'rechargé : le Couplet est toujours Énergique');
  ok(!errs.length, `aucune erreur ${errs.join(' | ')}`);
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
