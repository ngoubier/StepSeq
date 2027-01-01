/*
 * Réglages du son d'un musicien dans les chansons du téléphone (js/phonesd.js, js/phonesdui.js) :
 *   node tests/e2e/phone-reglages.js [dossier-captures]
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f, (e, d) => {
    if (e) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    r.end(d);
  });
});
let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? '✓' : '✗'} ${msg}`);
  if (!cond) failed++;
};

server.listen(0, async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n + '.png') });
    const next = async () => {
      await page.click('[data-act="next"]');
      await page.waitForTimeout(200);
    };
    const settled = () => page.waitForFunction(() => !(document.querySelector('.ph-sndwait') || {}).textContent, null, { timeout: 60000 });
    const over = () => page.evaluate(() => {
      const s = document.querySelector('.ph-sdsheet');
      const body = document.querySelector('#phBody');
      return [s.scrollHeight - s.clientHeight, body.scrollHeight - body.clientHeight, document.documentElement.scrollWidth - window.innerWidth];
    });
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.click('[data-act="new"]');
    await page.click('.ph-style[data-act="style"]');
    await next();
    await next();
    await next();
    await page.click('[data-act="cell"][data-mu="bass"]');
    await page.click('[data-act="loop"]');
    await page.waitForSelector('.ph-sndbar', { timeout: 30000 });
    await page.waitForTimeout(1500);

    // un synthé (le son de départ du Pop rock est une basse enregistrée, sans oscillateur)
    await page.click('.ph-sndbar .name');
    await page.click('.ph-livesnd .sp-pk[data-tok="syn_sawbass"]');
    await page.click('[data-act="sndclose"]');
    await settled();

    // 1. onglet Filtre : le doigt sur le pad, la scène continue
    await page.click('[data-act="sdopen"]');
    await page.waitForSelector('.ph-sdtabs');
    const box = await page.locator('.ph-sdpad').boundingBox();
    const hz = () => page.textContent('[data-o="cutoff"]');
    const before = await hz();
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4, { steps: 4 });
    await page.mouse.up();
    ok((await hz()) !== before, `pad : cut off ${before} → ${await hz()}`);
    await settled();
    ok((await page.getAttribute('#phFoot .ph-ic.play', 'data-act')) === 'stop', 'la scène tourne toujours');
    await shot('reglages-filtre');
    console.log('  débordement (feuille, écran, largeur) :', (await over()).join(', '));

    // 2. les autres onglets
    for (const [t, n] of [['wave', 'onde'], ['env', 'enveloppe'], ['lfo', 'lfo'], ['fx', 'effets']]) {
      await page.click(`.ph-sdtabs [data-t="${t}"]`);
      if (t === 'wave') await page.click('[data-c="wave"][data-v="square"]');
      if (t === 'lfo') await page.click('[data-c="lfo1Dest"][data-v="cutoff"]');
      if (t === 'fx') await page.fill('input[data-k="delay"]', '500');
      await page.waitForTimeout(200);
      console.log(' ', n, 'débordement :', (await over()).join(', '));
      await shot('reglages-' + n);
    }
    await settled();

    // 3. origine, annuler, son changé
    await page.click('[data-sd="orig"]');
    ok((await page.getAttribute('[data-sd="orig"]', 'aria-pressed')) === 'true', 'Écouter l’origine');
    await page.click('.ph-sdtabs [data-t="filter"]');
    await page.fill('input[data-k="drive"]', '200');
    ok((await page.getAttribute('[data-sd="orig"]', 'aria-pressed')) === 'false', 'un réglage touché : on réentend le son réglé');
    await page.click('[data-act="sdopen"]');
    ok((await page.textContent('[data-act="sdopen"]')).includes('●'), 'fermé : ● montre un son réglé');
    await page.click('[data-act="sdopen"]');
    await page.click('[data-act="back"]');
    ok((await page.locator('.ph-sd').count()) === 0 && (await page.locator('.ph-tabs').count()) === 1, '‹ ferme les réglages, on reste sur la Basse');

    // 4. la chanson enregistrée garde les réglages
    await page.click('[data-act="stop"]');
    await page.click('[data-act="back"]');
    await next();
    await page.click('[data-act="create"]');
    await page.waitForSelector('[data-act="songsnd"]', { timeout: 60000 });
    const saved = await page.evaluate(async () => {
      const s = (await window.SS.store.list())[0];
      const p = JSON.parse(await window.SS.store.get(s.id));
      const t = p.tracks.find((x) => x.band && /bass/.test(x.band.key));
      return { sd: t.sd || {}, fx: t.fx || {}, shape: p.phone.mus.bass.shape };
    });
    ok(saved.sd.wave === 'square' && saved.sd.cutoff > 0 && saved.fx.delay > 0 && !!saved.shape, 'chanson enregistrée : ' + JSON.stringify(saved.shape));
    ok(!errs.length, 'aucune erreur ' + errs.join(' | '));
  } catch (e) {
    console.log(e.message);
    failed++;
  }
  await b.close();
  server.close();
  process.exit(failed ? 1 : 0);
});
