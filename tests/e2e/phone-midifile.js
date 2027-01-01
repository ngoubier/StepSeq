/*
 * Importer un MIDI sur le téléphone (telephone.html, js/phone.js « Importer un MIDI » ; js/phonemidi.js) :
 *   node tests/e2e/phone-midifile.js [dossier-captures]
 * Le fichier est exporté par StepSeq lui-même (une chanson du téléphone), puis redonné à la tuile : la chanson est
 * créée aussitôt, enregistrée et sélectionnée dans Mes chansons ; « Modifier » rouvre ses scènes et ses notes.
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
  await page.waitForFunction(() => !location.hash || location.hash === '#home', null, { timeout: 20000 });
  await page.waitForSelector('text=Train de nuit');
  ok(true, 'la chanson est dans Mes chansons');
  await shot(page, '2-creee.png');
  const saved = await page.evaluate(async () => {
    const [s] = await SS.store.list();
    const got = await SS.store.get(s.id);
    const d = typeof got === 'string' ? JSON.parse(got) : got.data ? (typeof got.data === 'string' ? JSON.parse(got.data) : got.data) : got;
    return { title: s.title, tempo: d.tempo, drums: Object.keys(d.phone.edits).length };
  });
  ok(saved.title === 'Train de nuit' && saved.tempo === 112 && saved.drums >= 3, `enregistrée : ${JSON.stringify(saved)}`);
  await page.click('[data-act="edit"]');
  if (await page.$('[data-act="editok"]')) await page.click('[data-act="editok"]');
  await page.waitForSelector('#phBody .ph-sc, #phBody [data-act]');
  await shot(page, '3-modifier.png');
  ok(!errs.length, `aucune erreur (${errs.join(' · ')})`);
  await b.close();
  server.close();
})();
