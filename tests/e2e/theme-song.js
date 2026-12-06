/*
 * « Nouvelle chanson » › « ♪ D'après un thème » : la tuile ouvre la fenêtre ; un thème joué au clavier d'ordinateur
 * (décompte, clic) ou écrit à la souris ; tonalités et trois harmonisations ; scènes (↻, ♪) ; « Créer cette chanson »
 * règle l'assistant (tempo, tonalité, scènes, arrangement, accords, musicien Mélodie « Thème » avec les notes).
 *   node tests/e2e/theme-song.js            (CAPTURES=dossier pour enregistrer des captures)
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
const SHOTS = process.env.CAPTURES;

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 1500, height: 940 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1200);
  await page.click('#appMenuBtn');
  await page.click('#newProject');
  await page.waitForTimeout(600);

  const tile = page.locator('#bandStyles .bsty-theme');
  ok((await tile.count()) === 1, 'la tuile « D’après un thème » est dans l’étape Style');
  await tile.click();
  await page.waitForTimeout(300);
  ok((await page.locator('dialog.ts-dialog[open]').count()) === 1, 'la fenêtre s’ouvre');
  ok((await page.locator('#tsCreate').isDisabled()), 'sans thème, « Créer cette chanson » attend');

  // jouer : tempo rapide, décompte d'une mesure, quatre notes au clavier d'ordinateur (W X C V = do ré mi fa en AZERTY)
  await page.fill('.ts-tempo', '200');
  await page.locator('.ts-tempo').dispatchEvent('change');
  await page.click('#tsRec');
  await page.waitForTimeout(250);
  ok(await page.locator('#tsCount').isVisible(), 'décompte affiché');
  await page.waitForTimeout(1300); // une mesure à 200 BPM = 1,2 s
  for (const k of ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyZ']) {
    await page.keyboard.down(k);
    await page.waitForTimeout(220);
    await page.keyboard.up(k);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(4200); // fin des 4 mesures
  const rec = await page.evaluate(() => SS.themeSongPanel._state.notes.map((n) => n.midi));
  ok(rec.length === 5 && rec[0] === 60 && rec[3] === 65, `notes jouées enregistrées : ${rec.join(' ')}`);
  ok((await page.locator('.ts-chip').count()) >= 2, 'tonalités proposées');
  ok((await page.locator('.ts-hz').count()) === 3, 'trois harmonisations');

  // écrire : un clic pose une note, un autre clic la retire
  await page.click('.ts-dialog .ts-seg button:has-text("Écrire")');
  const n0 = rec.length;
  const box = await page.locator('#tsRoll').boundingBox();
  await page.mouse.click(box.x + box.width * 0.8, box.y + 20);
  await page.waitForTimeout(100);
  const n1 = await page.evaluate(() => SS.themeSongPanel._state.notes.length);
  ok(n1 === n0 + 1, 'Écrire : un clic pose une note');
  await page.mouse.click(box.x + box.width * 0.8, box.y + 20);
  await page.waitForTimeout(100);
  ok((await page.evaluate(() => SS.themeSongPanel._state.notes.length)) === n0, 'un clic sur la note la retire');

  // exemple Pop, thème au couplet, ↻ sur le pont, style Synthwave
  await page.selectOption('.ts-dialog select[aria-label="Exemple"]', 'pop');
  await page.waitForTimeout(150);
  await page.click('.ts-dialog .ts-seg button:has-text("Couplet")');
  const pont = () => page.locator('.ts-sc[data-sid="pont"] .ts-sc-c b').textContent();
  const p0 = await pont();
  await page.click('.ts-sc[data-sid="pont"] button[title="Autres accords"]');
  ok((await pont()) !== p0, `↻ change les accords du pont (${p0} → ${await pont()})`);
  ok((await page.locator('.ts-sc[data-sid="couplet"] .ts-mel.theme').count()) === 1, 'le thème est au couplet');
  await page.selectOption('.ts-dialog select[aria-label="Style"]', 'synthwave');
  await page.click('.ts-hz >> nth=1');
  await page.waitForTimeout(150);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'theme-fenetre.png') });
  const want = await page.evaluate(() => {
    const st = SS.themeSongPanel._state;
    return { tempo: st.tempo, key: st.keys[st.key].key, preset: st.preset, hz: st.harms[st.harm].names };
  });

  await page.click('#tsCreate');
  await page.waitForTimeout(1000);
  ok((await page.locator('dialog.ts-dialog[open]').count()) === 0, 'la fenêtre se ferme');
  const e = await page.evaluate(() => SS.band.claude.etat());
  ok(e.inspiration && e.inspiration.id === want.preset, `inspiration ${want.preset}`);
  ok(e.tempo === want.tempo, `tempo ${e.tempo}`);
  ok(e.tonalite.tonic === want.key.tonic && e.tonalite.mode === want.key.mode, `tonalité ${e.tonalite.tonic} ${e.tonalite.mode}`);
  ok(JSON.stringify(e.scenes.map((s) => s.nom)) === JSON.stringify(['Intro', 'Couplet', 'Refrain', 'Pont', 'Outro']), `scènes ${e.scenes.map((s) => s.nom).join(', ')}`);
  ok(e.structure.reduce((a, x) => a + x.fois, 0) === 8, 'arrangement de huit passages');
  const couplet = e.scenes.find((s) => s.nom === 'Couplet');
  ok(couplet.grille.slice(0, 4).map((g) => g.accord).join(' ') === want.hz.join(' '), `le couplet a l’harmonisation choisie (${want.hz.join(' ')})`);
  // colonne de gauche : l'étape Accords résume la grille posée par la fenêtre, pas celle de l'inspiration
  const sums = await page.locator('#bandWizSteps .bw-ss').allTextContents();
  const grids = e.scenes.map((s) => s.grille.slice(0, 4).map((g) => g.accord).join(' '));
  ok(sums.some((t) => grids.includes(t.trim())), `étape Accords à gauche = accords de la fenêtre (${sums.join(' / ')})`);
  const theme = e.musiciens.find((m) => m.nom === 'Thème');
  ok(theme && theme.type === 'melody', 'musicien Mélodie « Thème » ajouté');
  const lead = await page.evaluate((id) => {
    const W = SS.band._state.wiz;
    const out = {};
    Object.entries(W.parts).forEach(([sec, pp]) => {
      const ie = pp && pp.inst && Object.entries(pp.inst).find(([k]) => k.startsWith(id));
      if (ie && ie[1].lead) out[sec] = ie[1].lead.events.length;
    });
    return out;
  }, theme.id);
  ok(lead[couplet.id] === 44, `le couplet porte le thème deux fois (${lead[couplet.id]} notes)`);
  ok(Object.keys(lead).length === 2, `thème et variante seulement : ${Object.keys(lead).join(', ')}`);
  ok(/Thème/.test(e.etape || '') || /instrument/.test(e.etape || ''), `étape ouverte : ${e.etape}`);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'theme-assistant.png') });

  ok(!errs.length, 'aucune erreur de page' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
