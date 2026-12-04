/*
 * Distorsion de piste (js/audio.js, onglet Distorsion de la fenêtre Effets js/fx.js), sons French touch qui la
 * suggèrent (basse tronçonneuse), voyelles du synthé intégré (talkbox) et outil Claude « effets ».
 *   node tests/e2e/distortion.js            (CAPTURE=dossier : capture de la fenêtre)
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

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: process.env.CAPTURE ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.evaluate(() => localStorage.setItem('stepseq.autosave', JSON.stringify(SS.newProject())));
  await page.reload();
  await page.waitForTimeout(600);

  // la basse tronçonneuse arrive avec sa fuzz (effet suggéré par le preset)
  await page.evaluate(() => window.StepSeq.ajouterPiste({ role: 'basse', son: 'syn_chainsaw', nom: 'Tronço' }));
  await page.evaluate(() => window.StepSeq.ajouterPiste({ role: 'lead', son: 'syn_talkbox', nom: 'Talkbox' }));
  await page.waitForTimeout(400);
  const saved = async () => {
    await page.waitForTimeout(700); // sauvegarde automatique différée
    return page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave')).tracks);
  };
  let tr = await saved();
  const bass = tr.find((t) => t.name === 'Tronço');
  ok(bass && bass.fx && bass.fx.dist === 1 && bass.fx.distMode === 'fuzz', 'basse tronçonneuse : fuzz posée par le preset');
  const tid = bass.id;
  const mod = () => page.evaluate((id) => SS.audio._modState(id), tid);

  // écoute : les voix du talkbox passent par les voyelles, la distorsion est branchée
  await page.mouse.click(5, 300);
  await page.evaluate(() => window.StepSeq.jouer({ chanson: false }));
  await page.waitForTimeout(800);
  ok((await mod()) && (await mod()).dist === 'fuzz:40', 'distorsion branchée dans la tranche (fuzz 80 %)');
  await page.evaluate(() => window.StepSeq.stop());

  // fenêtre Effets : onglet Distorsion, mode, préréglage
  await page.locator(`.track[data-id="${tid}"] .fx-btn`).first().click();
  ok(await page.locator('#fxDialog').isVisible(), 'fenêtre Effets ouverte');
  await page.click('#fxTabs .fx-tab[data-tab="dist"]');
  ok(await page.locator('.fx-pane[data-pane="dist"]').isVisible(), 'onglet Distorsion');
  ok((await page.locator('#fxDistMode button.active').innerText()) === 'Fuzz', 'mode Fuzz sélectionné');
  await page.locator('[data-presets="dist"] .chip', { hasText: 'Batterie écrasée' }).click();
  await page.waitForTimeout(300);
  tr = await saved();
  let f = tr.find((t) => t.id === tid).fx;
  ok(f.distMode === 'bits' && f.dist === 0.7, 'préréglage Batterie écrasée : mode Bits');
  ok((await mod()).dist.startsWith('bits'), 'courbe Bits dans la tranche');
  if (process.env.CAPTURE) await page.locator('#fxDialog').screenshot({ path: path.join(process.env.CAPTURE, 'distorsion-app.png') });
  await page.locator('#fxDistMode button', { hasText: 'Dure' }).click();
  await page.waitForTimeout(200);
  ok((await saved()).find((t) => t.id === tid).fx.distMode === undefined, 'mode Dure = valeur par défaut, non écrite');
  await page.locator('[data-presets="dist"] .chip', { hasText: 'Off' }).click();
  await page.waitForTimeout(300);
  ok(!(await mod()).dist, 'Off : la distorsion est débranchée');
  await page.click('#fxForm button[type="submit"]');

  // outil Claude
  await page.evaluate(() => window.StepSeq.effets({ piste: 'Tronço', distorsion: 0.8, distorsionMode: 'Douce', distorsionQuantite: 0.3 }));
  f = (await saved()).find((t) => t.id === tid).fx;
  ok(f.dist === 0.8 && f.distMode === 'soft' && f.distDrive === 0.3, 'outil effets : distorsion Douce');

  // voyelles : la voyelle avance d'une lettre par pas de temps
  const v = await page.evaluate(() => [0, 1, 2, 3, 4].map((x) => SS.vowelAt('aoe', x, 1)).join('') + '|' + SS.vowelAt('ou', 3, 2) + '|' + SS.vowelAt('', 1));
  ok(v === 'aoeao|u|null', 'suite de voyelles : ' + v);

  ok(errs.length === 0, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})();
