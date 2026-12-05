/*
 * Rogner un son sur le téléphone (telephone.html, js/phone.js trimSheet) : node tests/e2e/phone-rogner.js [dossier-captures]
 * Un son importé (blanc, son, blanc) : ✂ Rogner dans la tête du Sampler, Enlever les blancs, poignée glissée, aimant
 * Temps, écoute du morceau, Garder (nouveau son « (rogné) », l'original reste), ↶ ; puis ✂ après une prise au micro.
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** WAV mono 16 bits : 0,5 s de blanc, 1,5 s de son (coups à chaque demi-seconde), 1 s de blanc. */
function wav() {
  const sr = 22050, n = sr * 3;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const v = t >= 0.5 && t < 2 ? Math.sin(2 * Math.PI * 220 * t) * (0.3 + 0.6 * Math.exp(-((t - 0.5) % 0.5) * 8)) : 0;
    b.writeInt16LE(Math.round(v * 32000), 44 + i * 2);
  }
  return b;
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, permissions: ['microphone'] });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const shot = (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });
  const mine = () => page.evaluate(() => JSON.parse(localStorage.getItem('stepseq-mes-sons') || '[]'));
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  await page.click('[data-act="new"]');
  await page.click('[data-act="style"][data-id="dance"]');
  await page.click('#phFoot [data-act="next"]');
  await page.click('[data-act="madd"]');
  await page.click('[data-act="maddk"][data-k="sampler"]');

  // 1. Importer un son dans Mes sons
  await page.click('[data-act="snd"][data-id="sampler"]');
  await page.click('.ph-sndsheet .ph-chip:nth-child(2)');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="smpimport"]')]);
  await fc.setFiles({ name: 'Essai.wav', mimeType: 'audio/wav', buffer: wav() });
  await page.waitForFunction(() => /Essai/.test(document.querySelector('.ph-mus:last-of-type').textContent), null, { timeout: 10000 }).catch(() => {});
  ok(/Essai/.test(await page.textContent('.ph-mus:last-of-type')), 'son importé : il joue dans le Sampler');

  // 2. ✂ Rogner dans la tête du Sampler
  await page.click('#phFoot [data-act="next"]');
  await page.click('#phFoot [data-act="next"]');
  await page.click('[data-act="cell"][data-mu="sampler"][data-sc="chorus"]');
  ok(/Essai · 3,00 s/.test(await page.textContent('.ph-smptrim')), 'tête du Sampler : ' + (await page.textContent('.ph-smptrim')));
  await page.click('[data-act="trim"]');
  await page.waitForSelector('.ph-trimsheet');
  ok((await page.textContent('#phTrimD')) === '3,00 s', 'fenêtre Rogner : tout le son');
  await page.click('[data-act="trimauto"]');
  const a = await page.textContent('#phTrimA'), d = await page.textContent('#phTrimD');
  ok(/^0,(49|50) s$/.test(a) && /^1,5\d s$/.test(d), `Enlever les blancs : début ${a}, durée ${d}`);
  // glisser la poignée de fin vers la gauche (loupe pendant le geste)
  const box = await page.locator('#phTrimBox').boundingBox();
  const xb = box.x + (parseFloat(d) + 0.5) / 3 * box.width;
  await page.mouse.move(xb, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(xb - box.width / 12, box.y + box.height / 2, { steps: 4 });
  ok(await page.isVisible('.ph-trimloupe'), 'loupe affichée pendant le glissement');
  await shot('rogner-1-loupe.png');
  await page.mouse.up();
  ok(!(await page.isVisible('.ph-trimloupe')), 'loupe cachée au lâcher');
  // aimant Temps : la durée tombe sur des temps de la chanson
  await page.click('[data-act="trimmag"][data-m="tps"]');
  const d2 = await page.textContent('#phTrimD');
  ok(/temps$/.test(d2), 'aimant Temps : ' + d2);
  await page.click('[data-act="trimplay"]');
  await wait(600);
  const head = await page.$eval('.ph-trimbox .ph-michead', (e) => e.style.display === 'block' && parseFloat(e.style.left));
  ok(head !== false && head >= 16 && head <= 70, `écoute du morceau gardé, curseur à ${head && head.toFixed(0)} %`);
  await shot('rogner-2-fenetre.png');
  await page.click('[data-act="trimok"]');
  await page.waitForFunction(() => !document.querySelector('.ph-trimveil'), null, { timeout: 10000 }).catch(() => {});
  const list = await mine();
  const cut = list.find((x) => /\(rogné\)/.test(x.name));
  ok(!!cut && list.some((x) => x.name === 'Essai.wav'), `Mes sons : ${list.map((x) => `${x.name} ${x.dur}`).join(', ')}`);
  ok(/Essai \(rogné\)/.test(await page.textContent('.ph-smptrim')), 'le Sampler joue le son rogné');
  await shot('rogner-3-garde.png');
  await page.click('[data-act="undo"]');
  ok(/Essai · 3,00 s/.test(await page.textContent('.ph-smptrim')), '↶ : retour au son entier');

  // 3. ✂ après une prise au micro : la prise rognée est gardée, la prise entière s'en va
  await page.click('#phBack, [data-act="back"]').catch(() => {});
  await page.evaluate(() => (location.hash = '#musiciens'));
  await page.waitForSelector('[data-act="snd"][data-id="sampler"]');
  await page.click('[data-act="snd"][data-id="sampler"]');
  await page.click('.ph-sndsheet .ph-chip:nth-child(2)');
  await page.click('[data-act="mic"]');
  await page.click('[data-act="micbars"][data-n="0"]');
  await page.click('[data-act="micgo"]');
  await wait(1500);
  await page.click('[data-act="micgo"]');
  await page.waitForSelector('[data-act="mictrim"]', { timeout: 15000 }).catch(() => {});
  await shot('rogner-4-micro.png');
  const before = (await mine()).length;
  await page.click('[data-act="mictrim"]');
  await page.waitForSelector('.ph-trimsheet');
  ok(!(await page.isVisible('.ph-micveil')), 'micro : la fenêtre Rogner passe devant');
  const box2 = await page.locator('#phTrimBox').boundingBox();
  await page.mouse.click(box2.x + box2.width * 0.3, box2.y + box2.height / 2);
  await page.click('[data-act="trimok"]');
  await page.waitForFunction(() => !document.querySelector('.ph-veil'), null, { timeout: 10000 }).catch(() => {});
  const l2 = await mine();
  ok(l2.length === before && /\(rogné\)/.test(l2[0].name), `prise rognée gardée seule : ${l2[0] && l2[0].name}`);
  ok(errs.length === 0, 'pas d’erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})();
