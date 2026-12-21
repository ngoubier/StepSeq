/*
 * Annuler pendant la lecture de la chanson (js/main.js restoreSnapshot) : la scène qui joue reste celle qu'on entend.
 *   node tests/e2e/undo-play.js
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
const steps = (...on) => Array.from({ length: 64 }, (_, i) => (on.includes(i) ? 0.8 : 0));
// deux scènes de 4 mesures, un kick à des pas différents : on sait laquelle est chargée
const SONG = {
  format: 'stepseq', version: 3, id: 'chansontest2', title: 'Deux scènes', tempo: 240, timeSig: [4, 4], bars: 4, current: 'a', playMode: 'song',
  tracks: [{ id: 'k', type: 'drum', name: 'Kick', color: '#ffffff', sound: 'bd', machine: 'RolandTR909', volume: 0.8, steps: steps(0) }],
  scenes: [{ id: 'a', name: 'Intro', bars: 4, data: { k: { steps: steps(0) } } }, { id: 'b', name: 'Drop', bars: 4, data: { k: { steps: steps(5) } } }],
  song: [{ scene: 'a', repeat: 1 }, { scene: 'b', repeat: 4 }],
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 1400, height: 860 } });
  page.setDefaultTimeout(8000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript((s) => localStorage.getItem('stepseq.autosave') || localStorage.setItem('stepseq.autosave', s), JSON.stringify(SONG));
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1500);
  // le projet que le moteur lit
  await page.evaluate(() => {
    const start = SS.audio.start;
    SS.audio.start = (get, ...a) => ((window.__proj = get), start(get, ...a));
  });
  const now = () => page.evaluate(() => ({ scene: window.__proj().current, step: window.__proj().tracks[0].steps.findIndex((v) => v > 0), tempo: window.__proj().tempo }));
  const setTempo = async (v) => {
    await page.fill('#tempo', String(v));
    await page.dispatchEvent('#tempo', 'change');
    await page.waitForTimeout(500);
  };
  await setTempo(236); // une étape à annuler, faite pendant que l'Intro est affichée
  await page.click('#play');
  await page.waitForFunction(() => window.__proj && window.__proj().current === 'b', null, { timeout: 15000 });
  ok((await now()).step === 5, 'lecture de la chanson : le Drop joue');
  await page.click('#undoBtn');
  let n = await now();
  ok(n.tempo === 240 && n.scene === 'b' && n.step === 5, `Annuler pendant le Drop : tempo ${n.tempo}, scène « ${n.scene} », ses notes restent`);
  await page.click('#redoBtn');
  n = await now();
  ok(n.tempo === 236 && n.scene === 'b' && n.step === 5, 'Rétablir : pareil');
  await page.click('#stop');
  await page.click('#undoBtn');
  n = await now();
  ok(n.tempo === 240, 'à l’arrêt : Annuler marche toujours');
  const saved = await page.evaluate(() => {
    const p = window.__proj();
    SS.commitScene(p);
    return p.scenes.map((sc) => sc.data.k.steps.findIndex((v) => v > 0)).join();
  });
  ok(saved === '0,5', `les notes des deux scènes sont intactes (${saved})`);
  ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
