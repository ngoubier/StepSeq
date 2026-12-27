/*
 * Looper du téléphone : les trois écrans sous les boucles, Pads | Mixeur | Effets (js/looperpanel.js).
 * ⏱ lecture en temps réel (≈ 30 s).   node tests/e2e/looper-modes.js [dossier-captures]
 * 1. Batterie et Basse enregistrées ; Pads : couches en fines lignes, 16 pads.
 * 2. Mixeur : une tranche par couche, curseur vertical au doigt, vumètre, S (solo), M, ⋯ (Notes, Retirer).
 * 3. Effets : phaser réglé au doigt puis gardé sur la Basse (track.fx), pastille sur la tranche, ✕ le retire.
 * 4. Gardé avec la chanson (flanger et phaser), solo jamais gardé ; Modifier les retrouve ; un autre son les garde.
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
      localStorage.setItem('stepseq.looper', JSON.stringify({ len: 1, count: false, click: false, quant: true }));
    });
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.click('[data-act="looper"]');
    await page.waitForSelector('.lp-pad');
    const shot = async (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n + '.png') });
    const state = () => page.evaluate(() => SS.looperPanel.state());
    const tracks = (n) => page.evaluate((n) => SS.looperPanel.tracksOf(n).map((t) => ({ volume: t.volume, mute: !!t.mute, solo: !!t.solo, fx: t.fx || {} })), n);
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

    // 1. Pads
    const pads = await page.evaluate(() => ({ view: SS.looperPanel.view(), n: document.querySelectorAll('.lp-pad').length, row: document.querySelector('.lp-layer').getBoundingClientRect().height, pad: document.querySelector('.lp-pad').getBoundingClientRect().height, fxb: getComputedStyle(document.querySelector('#lpFx')).display, bottom: document.querySelector('.lp-pads').getBoundingClientRect().bottom }));
    ok(pads.view === 'pads' && pads.n === 16 && pads.row <= 8 && pads.pad >= 58 && pads.fxb === 'none' && pads.bottom <= 821, `Pads : couches en lignes fines, 16 grands pads (${JSON.stringify(pads)})`);
    await shot('modes-pads');

    // 2. Mixeur
    await page.tap('#lpViews [data-view="mix"]');
    const mix = await page.evaluate(() => {
      const r = [...document.querySelectorAll('.lp-layer')].map((x) => x.getBoundingClientRect());
      const f = document.querySelector('.lp-layer input[type=range]').getBoundingClientRect();
      return { strips: r.length, side: r[1].left > r[0].right - 1, h: r[0].height, fader: [f.width, f.height], pads: getComputedStyle(document.querySelector('.lp-pads')).display };
    });
    ok(mix.strips === 2 && mix.side && mix.h > 250 && mix.fader[1] > mix.fader[0] * 3 && mix.pads === 'none', `Mixeur : deux tranches côte à côte, curseurs verticaux (${JSON.stringify(mix)})`);
    const f = await page.locator('.lp-layer >> nth=1 >> input[type=range]').boundingBox();
    await page.mouse.move(f.x + f.width / 2, f.y + f.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(f.x + f.width / 2, f.y + f.height * 0.1, { steps: 4 });
    await page.mouse.up();
    const vol = (await tracks('Basse 1'))[0].volume;
    ok(vol > 1.2, `curseur monté au doigt : volume de la Basse ${vol}`);
    let lvl = 0;
    for (let i = 0; i < 20; i++) {
      lvl = Math.max(lvl, await page.evaluate(() => Math.max(...[...document.querySelectorAll('.lp-lvl b')].map((x) => parseFloat(x.style.height) || 0))));
      await page.waitForTimeout(80);
    }
    ok(lvl > 10, `vumètre qui bouge (${lvl} %)`);
    await page.tap('.lp-layer >> nth=1 >> [data-a="s"]');
    const solo = { bass: (await tracks('Basse 1'))[0].solo, drums: (await tracks('Batterie 1')).some((t) => t.solo), dim: await page.evaluate(() => document.querySelector('.lp-layer').classList.contains('muted')) };
    ok(solo.bass && !solo.drums && solo.dim, `S : la Basse seule (${JSON.stringify(solo)})`);
    await shot('modes-mixeur');
    await page.tap('.lp-layer >> nth=0 >> [data-a="more"]');
    ok((await page.isVisible('#lpPopEdit')) && (await page.isVisible('#lpPopDel')) && (await page.isVisible('#lpVolSnd')) && (await page.isVisible('#lpDup')), '⋯ : son, Dupliquer, Notes, Retirer');
    await page.tap('#lpVolClose');

    // 3. Effets : garder le phaser
    await page.tap('#lpViews [data-view="fx"]');
    ok(await page.isDisabled('#lpFxKeep').catch(() => true) || !(await page.isVisible('#lpFxKeep')), 'pas de « Garder » avant d’avoir réglé un effet');
    await page.tap('#lpFxTgt [data-t="1"]');
    await page.tap('.lp-fxk[data-mode="phaser"]');
    const box = await page.locator('#lpXY').boundingBox();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.waitForTimeout(300);
    await page.mouse.up();
    ok((await page.textContent('#lpFxKeep')) === 'Garder le phaser sur Basse 1' && !(await page.isDisabled('#lpFxKeep')), 'doigt levé : « Garder le phaser sur Basse 1 »');
    await shot('modes-effets-regler');
    await page.tap('#lpFxKeep');
    await page.waitForTimeout(300);
    let t = (await tracks('Basse 1'))[0];
    let mod = await page.evaluate(() => SS.audio._modState(SS.looperPanel.tracksOf('Basse 1')[0].id));
    const wet = await page.evaluate(() => SS.perfFx._sweep().wet.gain.value);
    ok(t.fx.phaser > 0.8 && t.fx.phaserDepth > 0.5 && mod && mod.phaser === 6 && wet < 0.05, `gardé : phaser ${t.fx.phaser} sur la piste, branché, pad au repos (${wet.toFixed(2)})`);
    ok(await page.isVisible('#lpFxSaved [data-unfx="phaser"]'), 'pastille « Phaser ✕ »');
    await shot('modes-effets-garde');
    await page.tap('#lpFxSaved [data-unfx="phaser"]');
    t = (await tracks('Basse 1'))[0];
    mod = await page.evaluate(() => SS.audio._modState(SS.looperPanel.tracksOf('Basse 1')[0].id));
    ok(t.fx.phaser === 0 && mod.phaser === null && !(await state()).couches[1].gardes, `✕ : phaser retiré (${JSON.stringify(mod)})`);
    await page.evaluate(() => SS.looperPanel.effects({ flanger: true, x: 0.2, y: 0.8, garder: true }));
    await page.evaluate(() => SS.looperPanel.effects({ phaser: true, x: -0.2, y: 0.5, garder: true }));
    ok(String([...(await state()).couches[1].gardes].sort()) === 'flanger,phaser', 'phaser et flanger ensemble (outil looper({ effets: { garder } }))');
    await page.tap('#lpViews [data-view="mix"]');
    ok((await page.locator('.lp-layer >> nth=1 >> .lp-badges button').count()) === 2, 'les deux effets rappelés sur la tranche');
    await page.tap('.lp-layer >> nth=1 >> [data-fx="flanger"]');
    ok((await page.evaluate(() => SS.looperPanel.view())) === 'fx' && (await state()).effets.cible === 'Basse 1' && (await state()).effets.mode === 'flanger', 'toucher la pastille ouvre Effets sur cette couche');

    // un autre son garde les effets
    await page.evaluate(() => SS.looperPanel.setLayerSound('Basse 1', 'syn_sub'));
    t = (await tracks('Basse 1'))[0];
    ok(t.fx.phaser > 0 && t.fx.flanger > 0, 'autre son : les effets gardés restent');

    // 4. ✓ Garder puis Modifier : effets retrouvés, solo oublié
    ok((await tracks('Basse 1'))[0].solo, 'le solo tient d’un écran à l’autre');
    await page.tap('#lpToSong');
    await page.waitForFunction(() => !SS.looperPanel.isOpen(), null, { timeout: 3000 }).catch(() => {});
    await page.waitForSelector('.ph-song .t:text("Looper 1")', { timeout: 5000 });
    const saved = await page.evaluate(async () => {
      const s = (await SS.store.list()).find((x) => x.title === 'Looper 1');
      const p = JSON.parse(await SS.store.get(s.id));
      return { solo: p.tracks.some((x) => x.solo), fx: p.scenes.find((x) => x.looper).looper.layers.map((l) => Object.keys(l.fx || {}).join('+')) };
    });
    ok(!saved.solo && saved.fx[1].split('+').sort().join('+') === 'flanger+phaser', `rangé : effets gardés, pas de solo (${JSON.stringify(saved)})`);
    await page.tap('#phFoot [data-act="edit"]');
    await page.waitForSelector('.lp-dialog[open]');
    t = (await tracks('Basse 1'))[0];
    ok((await page.evaluate(() => SS.looperPanel.view())) === 'pads' && String([...(await state()).couches[1].gardes].sort()) === 'flanger,phaser' && t.fx.phaser > 0 && t.fx.flanger > 0, 'Modifier : les effets sont toujours là, écran Pads');
    ok(!errs.length, 'aucune erreur ' + errs.join(' | '));
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await b.close();
    server.close();
  }
})();
