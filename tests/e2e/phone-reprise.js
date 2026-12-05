/*
 * Reprendre un MP3 sur le téléphone (telephone.html, js/phone.js « Reprendre un MP3 » ; js/phonereprise.js) :
 *   node tests/e2e/phone-reprise.js [dossier-captures]
 * On donne demos/train-de-nuit.mp3 (132 BPM, Fa mineur) à la tuile « ♪ Reprendre un MP3 » de l'écran Style : la feuille
 * d'écoute avance, « Qui la joue ? » propose les styles, « Créer la reprise » remplit l'écran Scènes (tempo, tonalité,
 * scènes, accords) ; l'écran Accords fait entendre l'original (« ♪ Original | Musiciens », forme d'onde), une case
 * douteuse ouvre ses autres lectures, et la chanson créée porte le nom du morceau.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg' };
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
const shot = async (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });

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
  ok(await page.isVisible('[data-act="reprise"]'), 'tuile « Reprendre un MP3 » sur l’écran Style');
  await shot(page, '1-style.png');

  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="reprise"]')]);
  await fc.setFiles(path.join(ROOT, 'demos', 'train-de-nuit.mp3'));
  await page.waitForSelector('.ph-rpsheet');
  await page.waitForFunction(() => /BPM/.test((document.getElementById('phRp_tempo') || {}).textContent || ''), null, { timeout: 60000 });
  await shot(page, '2-ecoute.png');
  await page.waitForSelector('[data-act="rpgo"]', { timeout: 120000 });
  const sum = await page.textContent('.ph-rpsheet .ph-meta');
  ok(/13[0-4] BPM · Fa mineur/.test(sum), `trouvé : ${sum}`);
  await page.click('[data-act="rpstyle"][data-id="pop"]');
  await shot(page, '3-qui-la-joue.png');
  await page.click('[data-act="rpgo"]');
  await page.waitForFunction(() => location.hash === '#scenes', null, { timeout: 20000 });
  const r = await page.evaluate(() => {
    const t = document.querySelectorAll('#phBody .ph-sc');
    return { n: t.length, txt: [...t].map((x) => x.textContent).join(' / '), doubt: document.querySelectorAll('#phBody .ph-doubt').length };
  });
  ok(r.n >= 3 && /Fm/.test(r.txt) && /D♭/.test(r.txt), `écran Scènes rempli (${r.n} scènes) : ${r.txt.slice(0, 160)}`);
  await page.waitForTimeout(400);
  await shot(page, '4-scenes.png');

  // écran Accords de la première scène : ♪ Original
  await page.click('#phBody .ph-sc >> nth=0');
  await page.click('[data-act="chords"]');
  await page.waitForSelector('[data-act="rporig"]');
  await page.click('[data-act="rporig"][data-v="1"]');
  await page.waitForFunction(() => SS.sampler.listenAt() != null, null, { timeout: 15000 });
  ok(true, 'l’original joue en boucle');
  const wave = await page.evaluate(() => {
    const cv = document.getElementById('phRpWave');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) n += d[i] > 0;
    return n;
  });
  ok(wave > 500, 'forme d’onde du passage');
  ok(/original/.test(await page.textContent('#phFoot')), 'lecteur du bas : « en boucle · original »');
  await page.waitForTimeout(600);
  await shot(page, '5-original.png');

  // une case douteuse (s'il y en a une dans la chanson) : ses autres lectures
  const doubtScene = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.ph-slot.doubt')];
    return cards.length;
  });
  if (!doubtScene) {
    await page.goBack();
    const idx = await page.evaluate(() => [...document.querySelectorAll('#phBody .ph-sc')].findIndex((x) => x.querySelector('.ph-doubt')));
    if (idx >= 0) {
      await page.click(`#phBody .ph-sc >> nth=${idx}`);
      await page.click('[data-act="chords"]');
      await page.waitForSelector('.ph-slot');
    }
  }
  const slot = await page.$('.ph-slot.doubt');
  if (slot) {
    await slot.click();
    await page.waitForSelector('.ph-rpalts');
    const n = await page.$$eval('.ph-rpalt', (x) => x.length);
    ok(n >= 2, `autres lectures : ${n}`);
    await shot(page, '6-lectures.png');
    await page.click('.ph-rpalt >> nth=1');
    await page.click('[data-act="rpkeep"]');
    await page.waitForTimeout(200);
    ok(!(await page.isVisible('.ph-rpalts')), 'Garder ferme la feuille');
  } else ok(true, 'aucun accord douteux dans ce morceau (feuille non vérifiée)');

  // la chanson se crée avec le nom du morceau
  await page.goBack();
  await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('phBody').click()); // plus de scène sélectionnée
  await page.waitForTimeout(500);
  for (let k = 0; k < 4 && !(await page.isVisible('[data-act="create"]')); k++) {
    await page.click('#phFoot [data-act="next"]');
    await page.waitForTimeout(400);
  }
  await page.click('[data-act="create"]');
  await page.waitForFunction(() => !location.hash, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  ok(/Train de nuit/.test(await page.textContent('#phBody')), 'chanson « Train de nuit » dans Mes chansons');
  ok(!errs.length, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})();
