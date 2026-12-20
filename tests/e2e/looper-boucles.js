/*
 * Boucles A, B, C du Looper, sur le téléphone (js/looperpanel.js, js/phonelooper.js) :
 *   node tests/e2e/looper-boucles.js [dossier-captures]
 * 1. Boucle A d'une mesure ; 2. ＋ Copie de A sur 2 mesures en jouant : B part à la fin de A, sans arrêt ;
 * 3. deux touchers sur A : retour au temps suivant ; 4. ＋ Vide : C, une couche jouée par-dessus ;
 * 5. appui long : B renommée ; 6. ✓ Garder : trois scènes dans l'ordre, Modifier rouvre les trois boucles.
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
    const page = await b.newPage({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => {
      delete Navigator.prototype.requestMIDIAccess;
      localStorage.setItem('stepseq.looper', JSON.stringify({ len: 1, count: false, click: true, quant: true }));
    });
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.waitForSelector('[data-act="looper"]');
    await page.click('[data-act="looper"]');
    await page.waitForSelector('.lp-dialog[open]');
    const st = () => page.evaluate(() => SS.looperPanel.state());
    const playing = (letter) => page.waitForFunction((l) => SS.looperPanel.state().boucles.some((x) => x.lettre === l && x.joue), letter, { timeout: 8000 }).then(() => true, () => false);

    // 1. boucle A : une mesure de batterie, la boucle tourne
    await page.tap('#lpBig');
    await page.waitForFunction(() => SS.looperPanel.state().mode === 'rec' && SS.audio.stepAt(SS.audio.heardTime()) >= 0, null, { timeout: 5000 }).catch(() => {});
    for (const i of [12, 8, 13, 8]) {
      await page.tap(`.lp-pad >> nth=${i}`);
      await page.waitForTimeout(250);
    }
    await page.waitForFunction(() => SS.looperPanel.state().mode === 'play', null, { timeout: 6000 }).catch(() => {});
    const s1 = await st();
    ok(s1.mode === 'play' && s1.boucles.length === 1 && s1.couches.length === 1, `boucle A enregistrée et jouée (${JSON.stringify(s1.boucles)})`);

    // 2. ＋ Copie de A sur 2 mesures, en jouant : B part à la fin de A, sans arrêt
    await page.tap('.lp-loop.add');
    await page.tap('#lpLoopPop [data-bars="2"]');
    await page.tap('#lpLoopPop [data-a="new"]');
    const s2 = await st();
    ok(s2.boucles.length === 2 && s2.boucles[1].ensuite && s2.boucles[0].joue, `B en file pendant que A joue (${JSON.stringify(s2.boucles)})`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'boucle-b-en-file.png') });
    const onB = await playing('B');
    const s3 = await st();
    const notes = await page.evaluate(() => SS.looperPanel.tracksOf('Batterie 1').reduce((n, t) => n + t.steps.filter((v) => v > 0).length, 0));
    ok(onB && s3.mode === 'play' && s3.couches.length === 1 && s3.boucles[1].mesures === 2 && notes >= 4 && s3.scene === 'Looper 1 B', `B joue à la suite, copie de A répétée sur 2 mesures (${notes} coups, ${JSON.stringify(s3.boucles)})`);

    // 3. toucher A deux fois : A repart au prochain temps
    await page.tap('.lp-loop[data-l="0"]');
    await page.tap('.lp-loop[data-l="0"]');
    const t0 = Date.now();
    const onA = await playing('A');
    ok(onA && Date.now() - t0 < 1500, `deux touchers : A repart au temps suivant (${Date.now() - t0} ms)`);

    // 4. nouvelle boucle C vide, une couche jouée par-dessus pendant qu'elle tourne
    await page.tap('.lp-loop.add');
    await page.tap('#lpLoopPop [data-copy="0"]');
    await page.tap('#lpLoopPop [data-bars="1"]');
    await page.tap('#lpLoopPop [data-a="new"]');
    ok(await playing('C'), 'C (vide) part à la fin de A');
    await page.waitForFunction(() => { const p = SS.audio.stepAt(SS.audio.heardTime()); return p % 16 > 10; }, null, { timeout: 4000 }).catch(() => {});
    await page.tap('#lpBig');
    await page.waitForFunction(() => { const p = SS.audio.stepAt(SS.audio.heardTime()); return p % 16 < 4; }, null, { timeout: 4000 }).catch(() => {});
    for (const i of [13, 14]) {
      await page.tap(`.lp-pad >> nth=${i}`);
      await page.waitForTimeout(300);
    }
    await page.tap('#lpBig');
    const s4 = await st();
    ok(s4.couches.length === 1 && s4.boucles[2].couches === 1 && s4.boucles[0].couches === 1, `couche ajoutée dans C seulement (${JSON.stringify(s4.boucles)})`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'boucle-c-joue.png') });

    // 5. à l'arrêt : appui long sur B → menu ; renommée « Refrain »
    await page.tap('#lpStop');
    const box = await page.locator('.lp-loop[data-l="1"]').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.up();
    await page.waitForSelector('#lpLoopPop:not([hidden]) #lpLoopName', { timeout: 2000 }).catch(() => {});
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'boucle-menu.png') });
    await page.fill('#lpLoopName', 'Refrain');
    await page.dispatchEvent('#lpLoopName', 'change');
    const s5 = await st();
    ok(s5.boucles[1].nom === 'Refrain' && s5.boucles[0].nom === 'Looper 1 A', `B renommée « Refrain » (${s5.boucles.map((x) => x.nom).join(', ')})`);
    await page.tap('#lpTempo'); // ferme le menu

    // 6. ✓ Garder : une scène par boucle, dans l'ordre ; Modifier rouvre les trois boucles
    await page.tap('#lpToSong');
    await page.waitForFunction(() => !SS.looperPanel.isOpen(), null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(500);
    const s6 = await page.evaluate(async () => {
      const list = await SS.store.list();
      const s = list.find((x) => x.title === 'Looper 1');
      const p = s && JSON.parse(await SS.store.get(s.id));
      return p ? { scenes: p.scenes.map((x) => x.name), song: p.song.map((x) => [p.scenes.find((y) => y.id === x.scene).name, x.repeat]) } : null;
    });
    ok(s6 && s6.scenes.length === 3 && s6.song.length === 3 && s6.song[1][0] === 'Refrain', `chanson gardée : ${JSON.stringify(s6)}`);
    await page.tap('.ph-song >> nth=0');
    await page.tap('#phFoot [data-act="edit"]');
    await page.waitForSelector('.lp-dialog[open]');
    const s7 = await st();
    ok(s7.boucles.length === 3 && s7.boucles.every((x) => x.couches === 1), `Modifier rouvre les 3 boucles (${JSON.stringify(s7.boucles)})`);
    ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  } finally {
    await b.close();
    server.close();
  }
})();
