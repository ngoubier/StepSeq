/*
 * Mesure 5/4 sur le téléphone (telephone.html, js/phone.js, js/phonesong.js) :
 *   node tests/e2e/phone-meter.js [dossier-captures]
 * Tempo et tonalité : cinq mesures au choix ; en 5/4, l'écran Pas a trois pages par mesure (8 + 8 + 4 pas), le
 * décompte va jusqu'à cinq, la chanson créée porte la mesure ; un riff MIDI en 5/4 s'importe en vrai 5/4.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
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
const shot = async (page, name) => SHOTS && (await page.waitForTimeout(300), await page.screenshot({ path: path.join(SHOTS, name) }));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  await page.click('[data-act="new"]');
  await page.click('[data-act="style"]');
  ok((await page.$$('[data-act="meter"]')).length === 5, 'cinq mesures proposées');
  await page.click('[data-act="meter"][data-m="5/4"]');
  ok((await page.getAttribute('[data-act="meter"][data-m="5/4"]', 'aria-pressed')) === 'true', '5/4 choisi');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'rien ne déborde');
  await shot(page, '1-tempo.png');
  await page.click('[data-act="step"][data-v="parties"]');
  await page.waitForSelector('[data-act="cell"]');

  // Batterie, écran Pas : trois pages de 8, 8 et 4 pas
  await page.click('[data-act="cell"][data-mu="drums"]');
  await page.click('[data-act="tab"][data-tab="pas"]');
  const cols = () => page.$$eval('.ph-pash', (l) => l.map((x) => +x.dataset.col));
  ok((await page.$$('[data-act="page"]')).length === 3 && (await cols()).join() === '0,1,2,3,4,5,6,7', 'Pas : trois pages, la première a les temps 1 et 2');
  await shot(page, '2-pas.png');
  await page.click('[data-act="page"][data-p="2"]');
  ok((await cols()).join() === '16,17,18,19' && (await page.textContent('.ph-pash')) === '5', 'troisième page : le 5e temps');
  await page.click('[data-act="pas"][data-row="K"][data-i="19"]');
  ok(/\bon/.test(await page.getAttribute('[data-act="pas"][data-row="K"][data-i="19"]', 'class')), 'un pas posé sur le 5e temps');
  const xs = await page.$$eval('[data-act="pas"][data-i="16"]', (l) => [...new Set(l.map((x) => Math.round(x.getBoundingClientRect().left)))]);
  ok(xs.length === 1, 'les lignes de la grille restent alignées');
  await shot(page, '3-pas-temps-5.png');
  await page.click('.ph-set[data-k="len"]');
  await page.click('[data-act="len"][data-n="2"]');
  ok((await page.$$('[data-act="page"]')).length === 6, 'piste de deux mesures : six pages');
  await page.click('[data-act="page"][data-p="3"]');
  ok((await cols())[0] === 20, 'la 4e page ouvre la deuxième mesure');

  // Jouer : le décompte va jusqu'à cinq
  await page.click('[data-act="tab"][data-tab="jouer"]');
  await page.evaluate(() => {
    window.__n = new Set();
    setInterval(() => { const x = document.querySelector('#phCountN'); if (x && /\d/.test(x.textContent)) window.__n.add(x.textContent); }, 20);
  });
  await page.click('[data-act="rec"]');
  await page.waitForFunction(() => window.__n.has('5'), null, { timeout: 20000 }).catch(() => {});
  ok((await page.evaluate(() => [...window.__n].join(' '))) === '1 2 3 4 5', 'décompte : 1 2 3 4 5');
  await shot(page, '4-decompte.png');
  await page.click('[data-act="rec"]');

  // un riff MIDI en 5/4 (une mesure, kick sur les cinq temps) : vrai 5/4
  const bytes = await page.evaluate(() => {
    const r = SS.phoneSong.fresh('pop');
    r.tempo = 127;
    SS.phoneSong.setMeter(r, '5/4');
    return Array.from(SS.midi.exportProject(SS.phoneSong.build(r)).bytes);
  });
  const got = await page.evaluate((l) => {
    const an = SS.phoneMidi.read(new Uint8Array(l).buffer, 'riff.mid');
    return [an.meter, an.odd, an.tempo, SS.phoneMidi.recipeOf(an, 'pop').recipe.meter];
  }, bytes);
  ok(got.join() === '5/4,,127,5/4', `import MIDI en vrai 5/4 (${got.join(' ')})`);
  ok(!errs.length, `aucune erreur (${errs.join(' · ')})`);
  await b.close();
  server.close();
})();
