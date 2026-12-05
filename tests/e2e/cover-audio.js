/*
 * Test de bout en bout de « ♪ Depuis un MP3… » (porte « Reprendre » de l'assistant, js/coveraudio.js) :
 *   node tests/e2e/cover-audio.js [dossier de captures]
 * On donne demos/train-de-nuit.mp3 (132 BPM, Fa mineur) : le formulaire de reprise est rempli (tempo, tonalité,
 * parties, ordre), le lecteur montre parties et accords, un accord douteux se remplace, le piano s'allume, et la
 * chanson se crée. L'outil Claude assistantRepriseAudio fait de même avec un son de « Mes sons ».
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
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
const SHOTS = process.env.SHOTS || process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1000);

  await page.click('#appMenuBtn');
  await page.click('#newProject');
  await page.waitForTimeout(400);
  await page.click('#bandMode [data-mode="cover"]');
  ok(await page.isVisible('#bcaOpen'), 'bouton « ♪ Depuis un MP3… » en tête du formulaire');
  if (SHOTS) await page.locator('#bandCover').screenshot({ path: path.join(SHOTS, '1-bouton.png') });

  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#bcaOpen')]);
  await fc.setFiles(path.join(ROOT, 'demos', 'train-de-nuit.mp3'));
  await page.waitForSelector('.bca-player', { timeout: 60000 });
  ok(await page.inputValue('#bcvTitle') === 'train-de-nuit', 'titre : le nom du fichier');
  const bpm = +(await page.inputValue('#bcvTempo'));
  ok(Math.abs(bpm - 132) <= 1, `tempo trouvé : ${bpm} (132)`);
  ok(await page.inputValue('#bcvKey') === 'F minor', `tonalité trouvée : ${await page.inputValue('#bcvKey')} (Fa mineur)`);
  const rows = await page.locator('.bcv-row').count();
  ok(rows >= 3, `${rows} parties trouvées`);
  const chords = await page.$$eval('.bcv-chords', (l) => l.map((e) => e.value).join(' | '));
  ok(/Fm/.test(chords) && /Db/.test(chords) && /Ab/.test(chords) && /Eb/.test(chords), `accords de la chanson (Fm, Db, Ab, Eb) écrits en bémols : ${chords}`);
  ok((await page.inputValue('#bcvOrder')).split(' ').length >= 4, `ordre des parties : ${await page.inputValue('#bcvOrder')}`);
  ok(!/⚠/.test(await page.textContent('#bcvSum')), `reprise valide : ${await page.textContent('#bcvSum')}`);
  ok((await page.locator('.bca-seg').count()) >= 4, 'blocs des parties dans le lecteur');
  ok((await page.locator('.bca-ch').count()) >= 40, 'accords sous les mesures');
  if (SHOTS) await page.locator('#bandCover').screenshot({ path: path.join(SHOTS, '2-resultat.png') });

  // accord douteux : ses autres lectures
  const doubt = page.locator('.bca-ch.doubt').first();
  if (await doubt.count()) {
    await doubt.click();
    ok(await page.isVisible('.bca-pop'), 'un accord douteux propose d’autres lectures');
    if (SHOTS) await page.locator('#bandCover').screenshot({ path: path.join(SHOTS, '3-douteux.png') });
    const alt = page.locator('.bca-pop button:not(.on)').first();
    const name = (await alt.textContent()).replace(/ autre lecture| le plus probable/, '').trim();
    await alt.click();
    ok(!(await page.isVisible('.bca-pop')), `autre lecture choisie : ${name}`);
  } else ok(true, 'aucun accord douteux');

  // lecture et piano
  await page.click('.bca-ctl .btn');
  ok(await page.getAttribute('.bca-ctl .btn', 'aria-pressed') === 'true', 'Accords joués au piano allumé');
  await page.click('.bca-seg >> nth=2');
  await page.click('.bca-play');
  await page.waitForTimeout(600);
  ok(/^0:[0-9]{2} \/ [0-9]:[0-9]{2}$/.test(await page.textContent('.bca-time')), `lecture : ${await page.textContent('.bca-time')}`);
  await page.click('.bca-play');

  // la chanson se crée sur ces accords
  await page.click('#bandPresets .band-preset >> nth=0');
  const sig = await page.evaluate(() => SS.band._spec && SS.band._spec() && SS.band._spec().key);
  ok(sig === 'F minor', `plan de la chanson en Fa mineur : ${sig}`);

  // outil Claude : même chose avec un son de « Mes sons »
  const r = await page.evaluate(async () => {
    try {
      return await StepSeq.assistantRepriseAudio({ son: 'gt_folk_gratte' });
    } catch (e) {
      return { erreur: e.message };
    }
  });
  ok(r && r.reprise && /D \| Em/.test(r.reprise.parts.map((x) => x.chords).join(' ')), `outil assistantRepriseAudio (grattage folk Sol, Ré, Mi m, Do) : ${r.message || r.erreur} · ${r.reprise ? r.reprise.parts.map((x) => x.chords).join(' / ') : ''}`);

  ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
