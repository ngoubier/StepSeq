/*
 * Téléphone : envoyer une chanson vers le Looper ou la Session jam (js/phonesend.js, js/songsend.js) :
 *   node tests/e2e/phone-envoyer.js [dossier-captures]
 *  1. Plus › Ouvrir dans le Looper : au-delà de 4 scènes on choisit ; chaque scène devient une boucle, ♫ Jam ;
 *  2. ♫ Jam : les boucles deviennent des parties, les couches jouent, les musiciens doublés sont éteints ;
 *  3. Plus › Jouer en Session jam : tempo, tonalité et grille de la chanson ; la chanson n'est pas modifiée.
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const errs = [];
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errs.push(e.message));
  const base = `http://localhost:${server.address().port}`;
  await page.goto(`${base}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  await page.evaluate(async () => {
    const P = SS.phoneSong;
    const r = P.fresh();
    r.scenes = ['intro', 'verse', 'chorus', 'bridge', 'outro'];
    r.tempo = 112;
    const p = P.build(P.clean(r), { id: 'abcd1234', title: 'Nuit claire' });
    await SS.store.put(p, SS.serialize(p));
  });
  await page.reload();
  await page.waitForSelector('.ph-song');
  const shot = (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${n}.png`) });
  const stored = () => page.evaluate(async () => Promise.all((await SS.store.list()).map(async (s) => ({ id: s.id, title: s.title, data: await SS.store.get(s.id) }))));
  const original = (await stored())[0].data;

  // 1. vers le Looper
  await page.click('[data-act="songmore"]');
  await shot('1-plus');
  await page.click('[data-act="songloop"]');
  await page.waitForSelector('.ph-pickrow');
  ok((await page.$$('.ph-pickrow')).length === 5 && (await page.$$('.ph-pickrow.on')).length === 4, '5 scènes : on choisit, 4 cochées');
  await page.click('.ph-pickrow.on >> nth=0'); // décoche l'intro
  await shot('2-choix');
  await page.click('[data-act="loopok"]');
  await page.waitForSelector('.lp-dialog[open] .lp-loop');
  await wait(800);
  ok((await page.$$('.lp-loop:not(.add)')).length === 3, '3 boucles ouvertes');
  ok((await page.$$('#lpLayers > *')).length >= 3, 'une couche par musicien');
  await shot('3-looper');

  // 2. du Looper à la jam
  await page.click('#lpToJam');
  await page.waitForURL(/jam\.html/);
  await page.waitForSelector('#jmLayers:not([hidden])');
  await wait(1500);
  const st = () => page.evaluate(() => SS.jamPanel.state());
  let s = await st();
  ok(s.tempo === 112, `tempo repris (${s.tempo})`);
  ok(s.musiciens.drums === false && s.musiciens.bass === false, 'musiciens doublés éteints');
  await shot('4-jam-couches');
  await page.click('#jmPlay');
  await wait(4500);
  s = await st();
  const layerNotes = s._pistes.filter((t) => / · [A-D]$/.test(t.nom) && !t.muette && t.evenements);
  ok(s.joue && layerNotes.length > 0 && s.grille.tourne, `le groupe joue, la grille tourne (${(s.grille.mesures || []).join(' ')}), ${layerNotes.length} couches`);
  await page.click('#jmLayers');
  s = await st();
  ok(s._pistes.filter((t) => / · [A-D]$/.test(t.nom)).every((t) => t.muette), '« Mes couches » les fait taire');
  await page.click('#jmPlay');

  // 3. la chanson directement en jam
  await page.click('#jmClose');
  await page.waitForURL(/telephone\.html/);
  await page.waitForSelector('.ph-song');
  await page.click('.ph-song:has-text("Nuit claire"):not(:has-text("Looper"))');
  await wait(300);
  await page.click('[data-act="songmore"]');
  await page.click('[data-act="songjam"]');
  await page.waitForURL(/jam\.html/);
  await page.waitForFunction(() => window.SS && SS.jamPanel && SS.jamPanel.state().tempo === 112);
  await wait(800);
  s = await st();
  ok(s.parties.filter((p) => p.grille).length === 4 && (await page.isHidden('#jmLayers')), `4 parties avec leur grille, sans couches (${(s.parties[0].grille || []).join(' ')})`);
  await shot('5-jam-chanson');
  ok((await stored()).find((x) => x.id === 'abcd1234').data === original, 'la chanson d’origine n’a pas changé');
  ok(!errs.length, 'aucune erreur ' + errs.join(' | '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
