/*
 * Google Drive sur le téléphone (telephone.html, js/phone.js), avec le faux Google de tests/e2e/fake-google.js :
 *   node tests/e2e/gdrive-phone.js [dossier-captures]
 * Exporter ▸ Où : Drive (fichier StepSeq, puis MIDI), connexion au premier envoi, nuage vert sur l'accueil,
 * « Ouvrir depuis Drive » qui range une chanson du Drive dans « Mes chansons ».
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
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

const { drive, install } = require('./fake-google');

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await install(page);
  const url = `http://localhost:${server.address().port}/telephone.html`;
  await page.goto(url);
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });
  // une chanson dans « Mes chansons »
  const id = await ev(async () => {
    const p = SS.newProject();
    p.title = 'Ma chanson';
    await SS.store.put(p, SS.serialize(p));
    return p.id;
  });
  await page.goto(url);
  await page.waitForSelector('.ph-song');
  ok(await page.isVisible('[data-act="dropen"]'), 'accueil : « Ouvrir depuis Drive »');
  ok(!(await page.isVisible('.ph-cloud')), 'pas de nuage avant le premier envoi');

  // Exporter ▸ Drive ▸ Fichier StepSeq
  await page.click(`#phFoot [data-act="send"]`);
  await page.waitForSelector('.ph-dest');
  await page.click('[data-act="dest"][data-d="drive"]');
  await page.click('[data-act="fmt"][data-f="ss"]');
  ok((await page.textContent('[data-act="expok"]')) === 'Envoyer sur Drive', 'Où : Drive, le bouton devient « Envoyer sur Drive »');
  await shot('8-telephone-exporter.png');
  await page.click('[data-act="expok"]');
  await page.waitForFunction(() => (document.getElementById('phExpMsg') || {}).textContent?.includes('Enregistré sur Drive'), null, { timeout: 8000 });
  await shot('9-telephone-envoye.png');
  const song = drive.files.find((f) => f.appProperties && f.appProperties.kind === 'song');
  ok(song && song.name === 'Ma chanson.stepseq.json' && JSON.parse(song.data.toString('utf8')).id === id, 'le fichier StepSeq est dans le dossier StepSeq');
  await page.waitForSelector('.ph-cloud.ok', { timeout: 5000 }).catch(() => null);
  ok(await page.isVisible('.ph-cloud.ok'), 'accueil : nuage vert après l’envoi');

  // MIDI sur Drive : la destination est retenue, pas de nouvelle connexion
  await page.click(`#phFoot [data-act="send"]`);
  await page.waitForSelector('.ph-dest');
  ok(await page.isVisible('.ph-dest [data-d="drive"].on'), 'la feuille se rouvre sur Drive');
  await page.click('[data-act="fmt"][data-f="mid"]');
  await page.click('[data-act="expok"]');
  await page.waitForFunction(() => (document.getElementById('phExpMsg') || {}).textContent?.includes('Enregistré sur Drive'), null, { timeout: 8000 });
  const mid = drive.files.find((f) => f.appProperties && f.appProperties.kind === 'midi');
  ok(mid && mid.name === 'Ma chanson.mid' && mid.data.slice(0, 4).toString() === 'MThd', 'MIDI : un .mid à côté');
  // audio : un .wav (ordinateur) puis un .mp3 (téléphone) de la même chanson = un seul fichier, renommé
  await ev(async (i) => {
    const p = JSON.parse(await SS.store.get(i));
    await SS.gdrive.saveSong(p, { wav: new Uint8Array([1, 2]) });
    await SS.gdrive.saveSong(p, { mp3: new Uint8Array([255, 251, 176]) });
  }, id);
  const aud = drive.files.filter((f) => f.appProperties && f.appProperties.kind === 'audio');
  ok(aud.length === 1 && aud[0].name === 'Ma chanson.mp3' && aud[0].mimeType === 'audio/mpeg' && aud[0].data[0] === 255, 'audio : le .mp3 remplace le .wav, même fichier');
  ok((await ev(() => window.__gisCalls)).length === 1, 'une seule connexion à Google');

  // Ouvrir depuis Drive : une chanson faite ailleurs
  const other = await ev(() => {
    const p = SS.newProject();
    p.title = 'Faite sur l’ordinateur';
    p.wizard = { v: 5, savedAt: 1, state: { mode: 'create', styleId: 'synthwave', w: { step: 3 } }, stepLabel: 'Accords' };
    return { id: p.id, json: SS.serialize(p) };
  });
  drive.files.push({ id: 'autre', name: 'Faite sur l’ordinateur.stepseq.json', mimeType: 'application/json', parents: [drive.files[0].id], modifiedTime: new Date(Date.now() + 99e6).toISOString(), appProperties: { stepseqId: other.id, kind: 'song' }, data: Buffer.from(other.json) });
  await page.waitForTimeout(1700); // la feuille Exporter se ferme seule
  await page.click('[data-act="dropen"]');
  await page.waitForSelector('#phDrList [data-act="drget"]');
  const rows = await page.$$eval('#phDrList .ph-song', (rs) => rs.map((r) => r.textContent));
  ok(rows.length === 2 && rows[0].includes('Faite sur l’ordinateur'), `feuille Ouvrir depuis Drive : ${rows.length} chansons, la plus récente en haut`);
  await shot('10-telephone-ouvrir.png');
  await page.click('#phDrList [data-act="drget"]');
  await page.waitForFunction(() => [...document.querySelectorAll('.ph-song.on .t')].some((t) => t.textContent === 'Faite sur l’ordinateur'), null, { timeout: 5000 });
  ok(true, 'la chanson du Drive est rangée dans « Mes chansons » et sélectionnée');
  const wiz = await ev(async (i) => JSON.parse(await SS.store.get(i)).wizard, other.id);
  ok(wiz && wiz.state.styleId === 'synthwave', 'elle garde le travail de l’Assistant (project.wizard)');
  ok(await page.isVisible('.ph-song.on .ph-cloud.ok'), 'elle a son nuage vert');
  await shot('11-telephone-accueil.png');
  ok(!errs.length, `pas d’erreur JavaScript${errs.length ? ' : ' + errs.join(' | ') : ''}`);
  await b.close();
  server.close();
})();
