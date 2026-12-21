/*
 * Navigateur qui ne sait pas calculer une chanson (OfflineAudioContext sans suspend, comme Firefox) :
 *   node tests/e2e/no-render.js [dossier-captures]
 * Export audio : message et bouton éteint ; ❄ : message, la piste joue en direct ; Assistant et téléphone : l'écoute
 * part en direct ; téléphone, Exporter ▸ Audio : message.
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
const SHOTS = process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  const open = async (name, opts) => {
    const ctx = await b.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => delete OfflineAudioContext.prototype.suspend);
    await page.goto(url + name);
    await page.waitForTimeout(1500);
    return page;
  };
  const toast = (page) => page.evaluate(() => (document.querySelector('#toast, .toast') || {}).textContent || '');
  const demo = fs.readFileSync(path.join(ROOT, 'demos', 'train-de-nuit.stepseq.json'), 'utf8');

  const desktop = async () => {
    const page = await open('telephone.html', { viewport: { width: 1280, height: 860 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    await page.evaluate((s) => localStorage.setItem('stepseq.autosave', s), demo);
    await page.goto(url + 'index.html');
    await page.waitForTimeout(1500);
    await page.click('#appMenuBtn');
    await page.click('#exportBtn');
    await page.waitForSelector('#audioExportDialog[open]');
    const txt = await page.textContent('#axReport');
    ok(/Export audio impossible/.test(txt) && /Chrome, Edge ou Safari/.test(txt) && (await page.isDisabled('#axGo')), `export audio : ${txt}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'export.png') });
    await page.click('#axCancel');
    const frz = page.locator('.th-frz').first();
    await frz.click();
    await page.waitForTimeout(300);
    ok(/Impossible de figer/.test(await toast(page)) && !(await page.$('.th-frz.frozen')), `❄ : ${await toast(page)}`);
    // Assistant, écoute calculée à l'avance demandée : elle part en direct, sans message d'échec
    await page.evaluate(() => localStorage.setItem('ss.prerender', '1'));
    await page.click('#appMenuBtn');
    await page.click('#newProject');
    await page.click('#bandStyles [data-v="synthwave"]');
    await page.click('#bandPresets .band-preset >> nth=0');
    await page.waitForTimeout(300);
    await page.dispatchEvent('#bwNext', 'click');
    await page.waitForTimeout(500);
    await page.evaluate(() => StepSeq.assistantEcouter({}));
    await page.waitForFunction(() => SS.audio.isPlaying(), null, { timeout: 8000 }).catch(() => {});
    ok((await page.evaluate(() => SS.audio.isPlaying())) && !/écoute impossible/.test(await toast(page)), 'Assistant : l’écoute part en direct, sans message d’échec');
  };

  const phone = async () => {
    const page = await open('telephone.html', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
    await page.evaluate((s) => SS.store.put({ ...JSON.parse(s), id: 'chansontest3' }, JSON.stringify({ ...JSON.parse(s), id: 'chansontest3' })), demo);
    await page.reload();
    await page.waitForTimeout(1200);
    await page.click('.ph-song');
    await page.click('.ph-act >> text=Écouter');
    await page.waitForFunction(() => SS.audio.isPlaying(), null, { timeout: 15000 }).catch(() => {});
    ok(await page.evaluate(() => SS.audio.isPlaying()), 'téléphone : l’écoute part en direct');
    await page.click('.ph-act >> text=Exporter');
    await page.click('[data-act="expok"]');
    await page.waitForFunction(() => /Pas d’audio/.test(document.querySelector('.ph-sheet').textContent));
    ok(true, `téléphone, Exporter ▸ Audio : ${(await page.textContent('.ph-sheet')).match(/Pas d’audio[^.]*\.[^.]*\./)[0]}`);
  };

  await Promise.all([desktop(), phone()]);
  ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
