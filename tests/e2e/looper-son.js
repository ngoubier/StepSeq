/*
 * Looper : changer le son d'une couche déjà enregistrée et la dupliquer (fenêtre de l'appui long) :
 *   node tests/e2e/looper-son.js [dossier-captures]
 * Page téléphone : Batterie et Basse jouées, puis appui long → ‹ › et la liste (mêmes notes, même volume, pistes
 * gardées), kit de la batterie, ⧉ Dupliquer (copie affichée, son propre), ↶ la retire, outil Claude.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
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
    await page.addInitScript(() => localStorage.setItem('stepseq.looper', JSON.stringify({ len: 1, count: false, click: false, quant: true })));
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.click('[data-act="looper"]');
    await page.waitForSelector('.lp-pad');
    const state = () => page.evaluate(() => SS.looperPanel.state());
    const tracks = (n) => page.evaluate((n) => SS.looperPanel.tracksOf(n).map((t) => ({ id: t.id, son: t.instrument || t.machine || t.bank, volume: t.volume, notes: JSON.stringify(t.events || t.steps) })), n);
    const rec = async (src, pads) => {
      await page.evaluate((s) => SS.looperPanel.setSource(s), src);
      await page.waitForTimeout(400);
      await page.evaluate(() => SS.looperPanel.press());
      for (const i of pads) {
        await page.evaluate((i) => {
          SS.looperPanel.pad(i);
          setTimeout(() => SS.looperPanel.pad(i, false), 150);
        }, i);
        await page.waitForTimeout(430);
      }
      await page.waitForTimeout(2600);
      if ((await state()).mode === 'dub') await page.evaluate(() => SS.looperPanel.press());
    };
    await rec('drums', [12, 13, 12, 13]);
    await rec('bass', [12, 13, 14, 15]);
    const before = await tracks('Basse 1');
    const drumsBefore = await tracks('Batterie 1');

    await page.tap('#lpViews [data-view="mix"]');
    // appui long sur la couche (sa tranche du Mixeur) : sa fenêtre
    const longPress = async (i) => {
      const r = await page.locator(`.lp-layer[data-i="${i}"] .lp-lname`).boundingBox();
      await page.mouse.move(r.x + 60, r.y + r.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(700);
      await page.mouse.up();
    };
    // le nom du son ouvre le panneau des sons : on y cherche, on touche, la boucle continue
    const pickSound = async (i, tok) => {
      await page.click('#lpVolSnd');
      await page.click(`#lpSnd .sp-pk[data-tok="${tok}"]`);
      await page.click('#lpSndOk');
      await page.tap('#lpViews [data-view="mix"]');
      await longPress(i);
    };
    const shown = () => page.getAttribute('#lpVolSnd', 'data-tok');
    await longPress(1);
    ok((await page.isVisible('#lpVolSnd')) && (await page.isVisible('#lpDup')), 'appui long : son, volume, Dupliquer');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-son-fenetre.png') });

    const first = await shown();
    await page.click('#lpVolPop [data-snd="1"]');
    await page.waitForFunction((f) => SS.looperPanel.tracksOf('Basse 1')[0].instrument !== f, first);
    let after = await tracks('Basse 1');
    ok(after[0].id === before[0].id && after[0].notes === before[0].notes && after[0].volume === before[0].volume, '› : autre son, mêmes piste, notes et volume');
    ok((await state()).mode !== 'idle', 'la boucle tourne toujours');
    await pickSound(1, 'syn_sub');
    await page.waitForFunction(() => SS.looperPanel.tracksOf('Basse 1')[0].instrument === 'syn_sub');
    ok((await state()).couches[1].son === 'syn_sub', 'panneau : le son choisi est celui de la couche');

    await longPress(0);
    await pickSound(0, 'RolandTR909');
    await page.waitForFunction(() => SS.looperPanel.tracksOf('Batterie 1').every((t) => t.machine === 'RolandTR909'));
    after = await tracks('Batterie 1');
    ok(after.length === drumsBefore.length && after.every((t, i) => t.notes === drumsBefore[i].notes), 'batterie : tous les éléments changent de kit, mêmes coups');
    ok((await shown()) === 'RolandTR909', 'la fenêtre montre le nouveau kit');

    await page.click('#lpVolClose');
    await longPress(1);
    await page.click('#lpDup');
    let s = await state();
    ok(s.couches.length === 3 && s.couches[2].nom === 'Basse 2' && s.couches[2].son === 'syn_sub', '⧉ : « Basse 2 » en bas, même son');
    ok((await page.textContent('#lpVolName')) === 'Basse 2', 'la fenêtre passe sur la copie');
    await pickSound(2, 'syn_reese');
    await page.waitForFunction(() => SS.looperPanel.tracksOf('Basse 2')[0].instrument === 'syn_reese');
    const copy = await tracks('Basse 2');
    const orig = await tracks('Basse 1');
    ok(copy[0].id !== orig[0].id && copy[0].notes === orig[0].notes && orig[0].son === 'syn_sub', 'la copie change seule de son, mêmes notes');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-son-copie.png') });

    await page.click('#lpVolClose');
    await page.click('#lpUndo');
    s = await state();
    ok(s.couches.length === 2 && !(await page.isVisible('#lpVolPop')), '↶ retire la copie');

    // page rechargée : le projet garde les sons (rien de neuf dans le format)
    await page.evaluate(() => SS.looperPanel.duplicate('Basse 1'));
    await page.evaluate(() => SS.looperPanel.setLayerSound('Basse 2', 'syn_acid'));
    ok((await state()).couches[2].son === 'syn_acid', 'par leur nom (outil Claude)');
    ok(!errs.length, 'aucune erreur ' + errs.join(' | '));
  } finally {
    await b.close();
    server.close();
  }
})();
