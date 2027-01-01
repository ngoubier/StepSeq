/*
 * Importer un MIDI sur le téléphone (telephone.html, js/phone.js « Importer un MIDI » ; js/phonemidi.js) :
 *   node tests/e2e/phone-midifile.js [dossier-captures]
 * Le fichier est exporté par StepSeq lui-même (une chanson du téléphone), puis redonné à la tuile : la feuille « Qui
 * joue quoi » propose les musiciens, « Créer la chanson » remplit l'écran Scènes, l'écoute démarre.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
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
const shot = async (page, name) => SHOTS && (await page.waitForTimeout(300), await page.screenshot({ path: path.join(SHOTS, name) }));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  const bytes = await page.evaluate(() => {
    const r = SS.phoneSong.fresh('pop');
    r.tempo = 112;
    r.tonic = 9;
    r.mode = 'minor';
    const p = SS.phoneSong.build(r);
    return Array.from(SS.midi.exportProject(p).bytes);
  });
  await page.click('[data-act="new"]');
  ok(await page.isVisible('[data-act="mdopen"]'), 'tuile « Importer un MIDI » sur l’écran Style');
  await shot(page, '1-style.png');

  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="mdopen"]')]);
  await fc.setFiles({ name: 'train-de-nuit.mid', mimeType: 'audio/midi', buffer: Buffer.from(bytes) });
  await page.waitForSelector('.ph-mdsheet');
  const sum = await page.textContent('.ph-mdsheet .ph-meta');
  ok(/112 BPM · La mineur/.test(sum), `trouvé : ${sum}`);
  const rows = await page.$$eval('.ph-mdrow', (l) => l.map((x) => x.textContent));
  ok(rows.length >= 3 && /Batterie/.test(rows[0]), `pistes : ${rows.join(' / ')}`);
  await shot(page, '2-qui-joue-quoi.png');
  await page.click('[data-act="mdwho"] >> nth=0');
  await shot(page, '3-changer.png');
  await page.click('[data-act="mdset"][data-k=""]');
  ok(/Ignorée/.test(await page.textContent('.ph-mdsheet')), 'une piste peut être ignorée');
  await page.click('[data-act="mdwho"] >> nth=0');
  await page.click('[data-act="mdset"][data-k="bass"]');
  await page.click('[data-act="mdnotes"][data-v="0"]');
  await page.click('[data-act="mdnotes"][data-v="1"]');
  await page.click('[data-act="mdstyle"][data-id="pop"]');
  await page.click('[data-act="mdgo"]');
  await page.waitForFunction(() => location.hash === '#scenes', null, { timeout: 20000 });
  const sc = await page.$$eval('#phBody .ph-sc', (l) => l.map((x) => x.textContent));
  ok(sc.length >= 3 && /Am/.test(sc.join()), `écran Scènes (${sc.length}) : ${sc.join(' / ').slice(0, 200)}`);
  await shot(page, '4-scenes.png');
  await page.click('#phBody .ph-sc >> nth=1');
  await page.waitForTimeout(600);
  await shot(page, '5-scene.png');
  ok(!errs.length, `aucune erreur (${errs.join(' · ')})`);
  await b.close();
  server.close();
})();
