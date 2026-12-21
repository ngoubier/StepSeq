/*
 * Test de bout en bout de la bascule Assistant | Grille (barre du haut, js/main.js syncView) :
 *   node tests/e2e/view-switch.js [dossier-captures]
 * Grille puis Assistant : même étape, rien de créé ; bandeau « pas encore dans la grille » ; il disparaît après la création.
 * Chanson déjà créée : un instrument ajouté dans l’assistant arrive dans la grille en cliquant Grille (changer d’étape ne
 * compte pas) ; avec une piste retouchée, la fenêtre de mise à jour demande d’abord (Plus tard : grille + bandeau). Étape 2 : une piste retouchée
 * dans la grille est marquée ✎ et gardée (mêmes pas, même id) quand on met la grille à jour ; les autres sont régénérées.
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

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1000);
  const shot = (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n) });
  const step = () => page.evaluate(() => SS.band._state.wiz && SS.band._state.wiz.step);
  const tracks = () => page.evaluate(() => document.querySelectorAll('#tracks .track').length);
  // la grille a changé depuis le dernier passage : « Reprendre la grille dans l’assistant » (testée dans grid-read.js), on passe
  const skipRead = async () => {
    await page.waitForTimeout(200);
    if (await page.isVisible('#brgSkip')) await page.click('#brgSkip');
  };

  ok(await page.isVisible('#viewSeg') && !(await page.isVisible('#wizBanner')), 'sélecteur visible, pas de bandeau sans assistant');
  const before = await tracks();
  await page.click('#viewWiz');
  await skipRead();
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => SS.band.active()), 'Assistant : l’assistant s’ouvre');
  ok((await page.getAttribute('#viewWiz', 'aria-checked')) === 'true', 'le sélecteur montre Assistant');
  for (let i = 0; i < 3; i++) await page.dispatchEvent('#bwNext', 'click');
  await page.waitForTimeout(400);
  const s = await step();
  await shot('bascule-assistant.png');
  await page.click('#viewGrid');
  await page.waitForTimeout(600);
  ok(!(await page.evaluate(() => SS.band.active())) && (await tracks()) === before, 'Grille : retour aux pistes, rien de créé');
  ok(await page.isVisible('#wizBanner') && (await page.isVisible('#viewDot')), 'bandeau et point doré : la chanson n’est pas dans la grille');
  await shot('bascule-grille-bandeau.png');
  await page.click('#viewWiz');
  await skipRead();
  await page.waitForTimeout(500);
  ok((await step()) === s, `Assistant : même étape (${s})`);
  await page.click('#viewGrid');
  await page.waitForTimeout(300);
  await page.click('#wizBannerPut');
  await page.waitForTimeout(400);
  if (await page.isVisible('#bcfSong')) await page.click('#bcfSong');
  await page.waitForTimeout(1500);
  ok(!(await page.evaluate(() => SS.band.active())) && (await tracks()) > 2, 'Mettre la chanson dans la grille : pistes créées, on est dans la grille');
  ok(!(await page.isVisible('#wizBanner')) && !(await page.isVisible('#viewDot')), 'grille à jour : plus de bandeau ni de point');
  await page.click('#viewWiz');
  await skipRead();
  await page.waitForTimeout(500);
  await page.dispatchEvent('#bwNext', 'click');
  await page.waitForTimeout(300);
  await page.click('#viewGrid');
  await page.waitForTimeout(2200);
  ok(!(await page.isVisible('#wizBanner')), 'changer d’étape seulement : la grille reste à jour');
  await page.click('#viewWiz');
  await skipRead();
  await page.waitForTimeout(500);
  const nTracks = await tracks();
  await page.evaluate(() => SS.band.setTempo(SS.band._state.wiz.tempo ? SS.band._state.wiz.tempo + 7 : 133));
  await page.evaluate(() => StepSeq.assistantMusicien({ ajouter: 'arpege', nom: 'Arpège ajouté' }));
  await page.waitForTimeout(300);
  await page.click('#viewGrid');
  await page.waitForTimeout(1500);
  const names = await page.evaluate(() => [...document.querySelectorAll('#tracks .th-name b')].map((b) => b.textContent));
  ok(!(await page.evaluate(() => SS.band.active())) && names.some((n) => /Arpège ajouté/.test(n)) && (await tracks()) === nTracks + 1, 'instrument ajouté dans l’assistant : Grille le met dans la grille');
  ok(!(await page.isVisible('#wizBanner')), 'Grille a mis la grille à jour : plus de bandeau');

  // étape 2 : pistes retouchées, mise à jour piste par piste
  const P = () => page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave')));
  await page.reload();
  await page.waitForTimeout(1200);
  ok((await page.locator('.th-retouch').count()) === 0, 'après rechargement : aucune piste marquée retouchée');
  const kick = await page.evaluate(() => document.querySelector('#tracks .track').dataset.id);
  await page.click(`.track[data-id="${kick}"] .cell[data-step="1"]`);
  await page.waitForTimeout(800);
  ok((await page.locator(`.track[data-id="${kick}"] .th-retouch`).count()) === 1, 'un pas ajouté sur la 1re piste : ✎ retouchée');
  ok((await page.locator('.th-retouch').count()) === 1, 'les autres pistes ne sont pas marquées');
  const kSteps = (await P()).tracks.find((t) => t.id === kick).steps.join(',');
  await page.click('#viewWiz');
  await skipRead();
  await page.waitForTimeout(500);
  await page.evaluate(() => SS.band.setTempo(SS.band._state.wiz.tempo - 3));
  await page.click('#viewGrid');
  await page.waitForTimeout(500);
  ok(await page.isVisible('#bguGo'), 'piste retouchée : Grille ouvre d’abord « Mettre la grille à jour »');
  await page.click('#bcfBack');
  await page.waitForTimeout(600);
  ok(!(await page.evaluate(() => SS.band.active())) && (await page.isVisible('#wizBanner')), 'Plus tard : on est dans la grille, le bandeau rappelle les changements');
  await shot('bascule-grille-retard.png');
  await page.click('#wizBannerPut');
  await page.waitForTimeout(500);
  ok(await page.isVisible('#bguGo'), 'la grille vient de l’assistant : fenêtre « Mettre la grille à jour »');
  ok((await page.locator('.bgu-row[data-id]').count()) === 1, 'une seule piste retouchée proposée');
  await shot('bascule-mise-a-jour.png');
  const otherBefore = (await P()).tracks.filter((t) => t.id !== kick).map((t) => t.id);
  await page.click('#bguGo');
  await page.waitForTimeout(1500);
  const pr = await P();
  const k2 = pr.tracks.find((t) => t.id === kick);
  ok(!!k2 && k2.steps.join(',') === kSteps, 'piste gardée : même id, mêmes pas');
  ok(pr.tracks.filter((t) => t.id !== kick).every((t) => !otherBefore.includes(t.id)) && pr.tracks.length === otherBefore.length + 1, 'les autres pistes sont régénérées');
  await page.waitForTimeout(800);
  ok((await page.locator('.th-retouch').count()) === 1 && !(await page.isVisible('#wizBanner')), 'après la mise à jour : la piste gardée reste retouchée, plus de bandeau');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(800);
  ok((await P()).tracks.some((t) => otherBefore.includes(t.id)), 'Ctrl+Z revient à la grille d’avant');

  // réglages de scène posés dans la grille : la mise à jour les garde, « Reprendre » ou non
  const o = await P();
  const other = o.tracks.find((t) => t.band && t.band.col && t.id !== kick);
  const name = o.scenes[1].name;
  const block = o.song.findIndex((x) => x.scene === o.scenes[1].id);
  Object.assign(o.scenes[1], { mute: { [kick]: true, [other.id]: true }, tempo: 95, energy: 5, tension: 2 });
  o.song[block].bauto = { ...(o.song[block].bauto || {}), [kick]: { vol: [{ 0: 0.5 }] } };
  await page.evaluate((t) => localStorage.setItem('stepseq.autosave', t), JSON.stringify(o));
  await page.reload();
  await page.waitForTimeout(1300);
  const seen = (p) => {
    const sc = p.scenes.find((x) => x.name === name);
    const muted = Object.keys(sc.mute || {}).map((id) => (p.tracks.find((t) => t.id === id) || { band: {} }).band.col).sort();
    const bl = p.song.find((x) => x.scene === sc.id);
    return JSON.stringify([muted, sc.tempo, sc.energy, sc.tension, bl && bl.bauto && !!bl.bauto[kick]]);
  };
  const want = seen(await P());
  ok(/95,5,2,true/.test(want), `réglages de scène posés dans la grille : ${want}`);
  for (const how of ['#brgSkip', '#brgGo']) {
    const ids = (await P()).tracks.map((t) => t.id).join();
    await page.click('#viewWiz');
    await page.waitForTimeout(500);
    if (await page.isVisible(how)) await page.click(how);
    await page.waitForTimeout(500);
    await page.evaluate(() => SS.band.setTempo(SS.band._state.wiz.tempo - 2));
    await page.click('#viewGrid');
    await page.waitForTimeout(600);
    if (await page.isVisible('#bguGo')) await page.click('#bguGo');
    await page.waitForTimeout(1700);
    const now = await P();
    ok(now.tracks.map((t) => t.id).join() !== ids && seen(now) === want, `… toujours là après la mise à jour (${how === '#brgGo' ? 'Reprendre' : 'sans reprendre'}) : ${seen(now)}`);
  }
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
