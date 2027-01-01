/*
 * Changer de son pendant l'écoute, sur le téléphone (telephone.html, js/soundpanel.js) :
 *   node tests/e2e/phone-sons.js [dossier-captures]
 * 1. Scène en boucle sur l'écran de la Basse : ‹ son › change le son sans arrêter la lecture.
 * 2. Le nom du son ouvre le panneau : recherche, son touché, ↶ Revenir.
 * 3. « Mes chansons », pendant l'écoute : ♪ Sons, un son choisi est gardé avec la chanson à la fermeture.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg' };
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
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n + '.png') });
    const next = async () => {
      await page.click('[data-act="next"]');
      await page.waitForTimeout(200);
    };
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.click('[data-act="new"]');
    await page.click('.ph-style[data-act="style"]');
    await next();
    await next();
    await next();

    // 1. ‹ › pendant la boucle
    await page.click('[data-act="cell"][data-mu="bass"]');
    await page.click('[data-act="loop"]');
    await page.waitForSelector('.ph-sndbar', { timeout: 30000 });
    await page.waitForTimeout(2000);
    const name = () => page.textContent('.ph-sndbar .name span');
    const first = await name();
    await shot('sons-barre');
    await page.click('[data-act="sndstep"][data-d="1"]');
    ok((await name()) !== first && (await page.textContent('#phFoot .ph-player')).includes('en boucle'), '› : autre son');
    await page.waitForFunction(() => !document.querySelector('.ph-sndwait').textContent, null, { timeout: 60000 });
    ok((await page.getAttribute('#phFoot .ph-ic.play', 'data-act')) === 'stop', 'le nouveau calcul a pris le relais, la scène tourne toujours');

    // 2. le panneau
    await page.click('.ph-sndbar .name');
    await page.waitForSelector('.ph-livesnd');
    const before = await name();
    await page.fill('.ph-livesnd input', 'moog');
    const found = await page.$$eval('.ph-livesnd .sp-pk', (l) => l.length);
    ok(found > 5 && found < 30, `recherche « moog » : ${found} sons`);
    await page.click('.ph-livesnd .sp-pk[data-tok="syn_minimoog"]');
    ok((await name()) === 'Minimoog grasse' && (await page.isVisible('.ph-livesnd')), 'son touché : il joue, la feuille reste ouverte');
    await shot('sons-panneau');
    await page.click('[data-act="sndback"]');
    ok((await name()) === before, '↶ Revenir');
    await page.click('[data-act="sndclose"]');

    // 3. chanson enregistrée
    await page.click('[data-act="stop"]');
    await page.click('[data-act="back"]');
    await next();
    await page.click('[data-act="create"]');
    await page.waitForSelector('[data-act="songsnd"]', { timeout: 60000 });
    await page.waitForTimeout(2000);
    await shot('sons-accueil');
    await page.click('[data-act="songsnd"]');
    await page.click('.ph-sndmu[data-id="bass"]');
    await page.click('.ph-livesnd .sp-pk[data-tok="syn_sub"]');
    await page.click('[data-act="sndclose"]');
    await page.waitForFunction(async () => {
      const [s] = await SS.store.list();
      return JSON.parse(await SS.store.get(s.id)).tracks.some((t) => t.instrument === 'syn_sub');
    }, null, { timeout: 15000, polling: 500 });
    ok(true, '♪ Sons : le son choisi est gardé avec la chanson');
    ok(!errs.length, 'aucune erreur ' + errs.join(' | '));
  } finally {
    await b.close();
    server.close();
  }
})();
