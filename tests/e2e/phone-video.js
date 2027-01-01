/*
 * Sampler le son d'une vidéo sur le téléphone (telephone.html, js/phone.js smpImport ; js/sampler.js importFile) :
 * node tests/e2e/phone-video.js [dossier-captures]
 * Une vidéo (WebM image + son, faite dans le navigateur comme un enregistrement d'écran) importée dans le Sampler :
 * seul le son est rangé dans Mes sons (WAV « … (son) »), puis la feuille Rogner s'ouvre toute seule.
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

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  // une petite vidéo (image animée + son de 440 Hz, 2 s), comme un enregistrement d'écran
  const b64 = await page.evaluate(async () => {
    const cv = Object.assign(document.createElement('canvas'), { width: 160, height: 120 });
    const g = cv.getContext('2d');
    const ac = new AudioContext();
    const osc = ac.createOscillator();
    const dst = ac.createMediaStreamDestination();
    osc.connect(dst);
    osc.start();
    const stream = new MediaStream([...cv.captureStream(15).getVideoTracks(), ...dst.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' });
    const parts = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    let i = 0;
    const t = setInterval(() => ((g.fillStyle = i++ % 2 ? '#f00' : '#00f'), g.fillRect(0, 0, 160, 120)), 60);
    rec.start(200);
    await new Promise((r) => setTimeout(r, 2000));
    await new Promise((r) => ((rec.onstop = r), rec.stop()));
    clearInterval(t);
    osc.stop();
    const u8 = new Uint8Array(await new Blob(parts).arrayBuffer());
    let s = '';
    for (let k = 0; k < u8.length; k++) s += String.fromCharCode(u8[k]);
    return btoa(s);
  });
  await page.waitForSelector('[data-act="new"]');
  await page.click('[data-act="new"]');
  await page.click('[data-act="style"][data-id="dance"]');
  await page.click('[data-act="step"][data-v="musiciens"]');
  await page.click('[data-act="madd"]');
  await page.click('[data-act="maddk"][data-k="sampler"]');
  await page.click('[data-act="snd"][data-id="sampler"]');
  await page.click('.ph-sndsheet .ph-chip:nth-child(2)');
  ok(/vidéo/.test(await page.textContent('[data-act="smpimport"]')), 'bouton « Importer un son, une vidéo ou un kit »');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="smpimport"]')]);
  await fc.setFiles({ name: 'Screen_Recording.webm', mimeType: 'video/webm', buffer: Buffer.from(b64, 'base64') });
  await page.waitForSelector('.ph-trimsheet', { timeout: 15000 }).catch(() => {});
  ok(await page.isVisible('.ph-trimsheet'), 'la feuille Rogner s’ouvre toute seule');
  const mine = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq-mes-sons') || '[]'));
  ok(mine.length === 1 && /Screen_Recording \(son\)\.wav/.test(mine[0].name), `son rangé en WAV : ${mine[0] && mine[0].name}`);
  ok(mine[0] && mine[0].dur > 1.5 && mine[0].dur < 2.6, `durée du son ≈ 2 s : ${mine[0] && mine[0].dur}`);
  const head = await page.evaluate(async (k) => {
    const ab = await SS.userSamples.get(k);
    return String.fromCharCode(...new Uint8Array(ab instanceof ArrayBuffer ? ab : await new Blob([ab]).arrayBuffer()).slice(0, 4));
  }, mine[0].key).catch((e) => 'err ' + e.message);
  ok(head === 'RIFF', `seul le son est gardé (fichier WAV, pas la vidéo) : ${head}`);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'telephone-video-rogner.png') });
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
