/*
 * Test de bout en bout de la fenêtre « Jeu des musiciens » (js/playfeel.js, moteur js/humanize.js) :
 *   node tests/e2e/play-feel.js [dossier de captures]
 * Assistant, étape Batterie : bouton « Jeu » (celui du style), fenêtre, jeu Posé, réglage d'un musicien (Perso),
 * Annuler ; la chanson créée garde le jeu (track.nudge, track.feel) ; Grille : fenêtre Groove → Jeu des musiciens ;
 * Claude : StepSeq.jeuMusiciens (une étape Ctrl+Z).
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
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const SHOT = process.env.SHOTS || process.argv[2];
(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`); await page.waitForTimeout(1500);
  await page.click('#appMenuBtn');
  await page.click('#newProject');
  await page.waitForTimeout(600);
  await page.click('#brgSkip').catch(() => {});

  // ---- Assistant : étape Batterie ----
  await page.evaluate(() => window.StepSeq.assistantStyle({ style: 'pop' }));
  await page.waitForTimeout(400);
  for (let i = 0; i < 14 && !(await page.locator('#bwdFeel').count()); i++) { await page.dispatchEvent('#bwNext', 'click'); await page.waitForTimeout(250); }
  ok(await page.locator('#bwdFeel').count() === 1, 'étape Batterie : bouton « Jeu » à la place du curseur Humanisation');
  ok(/Groupe live/.test(await page.textContent('#bwdFeel')), 'pop : jeu par défaut « Groupe live »');
  await page.click('#bwdFeel'); await page.waitForTimeout(400);
  ok(await page.locator('dialog.pf-dialog[open]').count() === 1, 'fenêtre « Jeu des musiciens » ouverte');
  const rows = await page.locator('.pf-row .pf-who b').allTextContents();
  ok(rows[0] === 'Batterie' && rows.length >= 3, 'une ligne par musicien : ' + rows.join(', '));
  ok(await page.locator('.pf-feel.on[data-feel="live"]').count() === 1, 'Groupe live choisi');
  await page.click('.pf-feel[data-feel="pose"]'); await page.waitForTimeout(200);
  let st = await page.evaluate(() => ({ feel: SS.band._state.wiz.groove.feel, nudge: SS.band._listen().tracks.filter((t) => t.type === 'drum').map((t) => t.nudge || 0) }));
  ok(st.feel === 'pose' && Math.max(...st.nudge) === 12, `Posé : batterie derrière le temps (${st.nudge.join(', ')} ms)`);
  // un musicien réglé à la main : Perso
  const sl = page.locator('.pf-row').nth(1).locator('input[type=range]').nth(1);
  await sl.evaluate((e) => { e.value = 90; e.dispatchEvent(new Event('input')); });
  st = await page.evaluate(() => SS.band._state.wiz.groove);
  ok(st.feel === 'perso' && Object.values(st.play || {}).some((v) => v[1] === 90), 'souplesse réglée : Perso, gardé dans le brouillon');
  ok(await page.locator('.pf-feel.perso.on').count() === 1, 'carte Perso allumée');
  // Machine | Humain
  await page.click('.pf-ab button:text-is("Machine")');
  ok(await page.evaluate(() => SS.humanize.bypass === true), 'Machine : comparaison sans le jeu');
  await page.click('.pf-ab button:text-is("Humain")');
  if (SHOT) await page.screenshot({ path: SHOT + '/jeu-assistant.png' });
  // Annuler : retour au jeu d'avant
  await page.click('.pf-foot button:text-is("Annuler")'); await page.waitForTimeout(300);
  st = await page.evaluate(() => SS.band._state.wiz.groove.feel || null);
  ok(st === null && /Groupe live/.test(await page.textContent('#bwdFeel')), 'Annuler : le jeu du style revient');
  await page.click('#bwdFeel'); await page.waitForTimeout(300);
  await page.click('.pf-feel[data-feel="presse"]');
  await page.click('.pf-foot button:text-is("OK")'); await page.waitForTimeout(300);
  ok(/Pressé/.test(await page.textContent('#bwdFeel')), 'OK : bouton « Jeu : Pressé »');
  // Claude dans l'Assistant : le jeu va dans le brouillon
  const ra = await page.evaluate(() => window.StepSeq.jeuMusiciens({ jeu: 'Posé' }));
  ok(ra.jeu === 'Posé' && (await page.evaluate(() => SS.band._state.wiz.groove.feel)) === 'pose', 'StepSeq.jeuMusiciens dans l’Assistant : Posé');
  await page.evaluate(() => window.StepSeq.jeuMusiciens({ jeu: 'presse' }));

  // ---- la chanson créée garde le jeu ----
  const cr = await page.evaluate(() => window.StepSeq.assistantCreer({}));
  await page.waitForTimeout(1500);
  await page.waitForTimeout(1500);
  const p = await page.evaluate(() => {
    const s = localStorage.getItem('stepseq.autosave');
    return s ? JSON.parse(s) : null;
  });
  const drum = p && p.tracks.find((t) => t.type === 'drum' && !/kick|grosse/i.test(t.name));
  ok(p && p.groove.feel === 'presse' && drum && drum.nudge === -8 && drum.feel && drum.feel.n === 75, `chanson créée : jeu Pressé (${p && p.groove.feel}, ${drum && drum.nudge} ms)`);

  // ---- Grille : fenêtre Groove → Jeu des musiciens ----
  await page.evaluate(() => SS.groove.open());
  await page.waitForTimeout(200);
  ok(/Pressé/.test(await page.textContent('#gvFeelName')), 'Groove : « Jeu des musiciens : Pressé »');
  await page.click('#gvFeel'); await page.waitForTimeout(300);
  ok(await page.locator('dialog.pf-dialog[open]').count() === 1 && await page.locator('#grooveDialog[open]').count() === 0, 'Grille : la fenêtre du jeu remplace celle du Groove');
  await page.click('.pf-feel[data-feel="studio"]');
  await page.click('.pf-foot button:text-is("OK")'); await page.waitForTimeout(300);
  ok(/Studio serré/.test((await page.evaluate(() => window.StepSeq.jeuMusiciens({}))).jeu), 'Grille : jeu Studio serré');

  // ---- Claude ----
  const r = await page.evaluate(() => window.StepSeq.jeuMusiciens({ musicien: 'Batterie', placement: 10, souplesse: 50, nuances: 60 }));
  ok(r.jeu === 'Perso' && r.musiciens[0].nom === 'Batterie' && r.musiciens[0].placement === 10, 'StepSeq.jeuMusiciens : batterie réglée (Perso)');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  const back = await page.evaluate(() => window.StepSeq.jeuMusiciens({}));
  ok(back.musiciens[0].placement === 0, 'Ctrl+Z : le réglage de Claude est annulé (' + back.jeu + ')');
  ok(!errs.length, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})();
