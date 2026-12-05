/*
 * Direct sur le téléphone (js/phonedirect.js, js/sceneloops.js) : lancer les scènes en direct.
 *   node tests/e2e/phone-direct.js [dossier-captures]
 * Nouvelle chanson → Scènes → ▶ Direct : scènes calculées en boucle ; la 2e part au départ suivant, du début de sa
 * boucle ; ■ arrête ; « Garder l'ordre » remplace l'ordre des scènes, ↶ le remet.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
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
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => delete Navigator.prototype.requestMIDIAccess);
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.waitForSelector('[data-act="new"]');
    await page.click('[data-act="new"]');
    await page.click('[data-act="style"]');
    for (let i = 0; i < 2; i++) await page.click('#phFoot [data-act="next"]');
    await page.waitForFunction(() => location.hash === '#scenes');
    const before = await page.evaluate(() => document.querySelectorAll('#phBody .ph-sc').length);

    // 1. ▶ Direct : plein écran, un bouton par type de scène, calculés d'avance
    await page.click('[data-act="direct"]');
    await page.waitForSelector('.pd-screen');
    const pads = await page.$$eval('.pd-pad:not(.pd-stop) b', (l) => l.map((x) => x.textContent));
    ok(pads.length >= 2, `Direct : ${pads.join(', ')}`);
    ok((await page.evaluate(() => location.hash)) === '#direct', 'adresse #direct (le retour du téléphone ferme l’écran)');
    await page.waitForFunction(() => document.querySelectorAll('.pd-pad.calc').length === 0, null, { timeout: 120000 });
    ok(true, 'toutes les scènes calculées en boucle');

    // 2. 1re scène, puis la 2e : elle part au début d'une mesure
    await page.locator('.pd-pad:not(.pd-stop)').nth(0).dispatchEvent('pointerdown');
    await page.waitForFunction(() => SS.phoneDirect.api().heard(), null, { timeout: 5000 });
    const k0 = await page.evaluate(() => SS.phoneDirect.api().heard().key);
    await page.waitForTimeout(700);
    await page.locator('.pd-pad:not(.pd-stop)').nth(1).dispatchEvent('pointerdown');
    ok(await page.evaluate(() => SS.phoneDirect.api().state().queued != null), '2e scène en file');
    const sw = await page.evaluate(() => new Promise((res) => {
      const t = performance.now();
      const k = SS.phoneDirect.api().heard().key;
      const iv = setInterval(() => {
        const h = SS.phoneDirect.api().heard();
        if (h && h.key !== k) {
          clearInterval(iv);
          res({ ms: performance.now() - t, frac: h.frac, key: h.key });
        }
      }, 10);
      setTimeout(() => res(null), 8000);
    }));
    ok(sw && sw.ms > 30, `la 2e scène part au départ suivant (${sw && Math.round(sw.ms)} ms), pas tout de suite`);
    ok(sw && sw.frac < 0.05, `elle part du début de sa boucle (${sw && sw.frac.toFixed(3)})`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'telephone-direct.png') });

    // 3. ■ : arrêt à la fin de la mesure
    await page.locator('.pd-stop').dispatchEvent('pointerdown');
    await page.waitForFunction(() => !SS.phoneDirect.api().playing(), null, { timeout: 8000 });
    ok(true, '■ : la lecture s’arrête');
    const order = await page.evaluate(() => SS.phoneDirect.api().order());
    ok(order.length === 2 && order[0].scene === k0, `ordre joué : ${JSON.stringify(order)}`);

    // 4. Garder l'ordre → écran Scènes ; ↶ revient
    await page.click('[data-pd="keep"]');
    await page.click('[data-pd="back"]');
    await page.waitForFunction(() => location.hash === '#scenes' && !document.querySelector('.pd-screen'));
    const after = await page.evaluate(() => document.querySelectorAll('#phBody .ph-sc').length);
    ok(after === 2, `Scènes = l’ordre joué (${after} scènes au lieu de ${before})`);
    await page.click('[data-act="undo"]');
    const undone = await page.evaluate(() => document.querySelectorAll('#phBody .ph-sc').length);
    ok(undone === before, `↶ : l’ordre d’avant revient (${undone})`);
    ok(!errs.length, `pas d'erreur (${errs.join(' | ')})`);
  } finally {
    await b.close();
    server.close();
  }
})();
