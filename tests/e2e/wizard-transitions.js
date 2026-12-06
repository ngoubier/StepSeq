/*
 * Transitions automatiques de l'étape « Effets et transitions » de l'assistant (js/bandtrans.js, js/transitions.js) :
 *   node tests/e2e/wizard-transitions.js [dossier de captures]
 * « ✦ Générer les transitions » règle chaque passage (pastilles « générées »), ajoute une liaison (une vraie scène de
 * l'arrangement) ; ↻ Autre idée ; un réglage à la main est gardé par la génération suivante ; Liaison retirée à la main ;
 * écoute de toutes les transitions ; la liaison passe dans la Grille ; outil Claude assistantTransitionsAuto.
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
const SHOTS = process.env.SHOTS || process.argv[2];
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const errs = [];
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1000);
  await page.click('#appMenuBtn');
  await page.click('#newProject');
  await page.waitForTimeout(500);
  await page.click('#bandStyles [data-v="pop"]');
  await page.click('#bandPresets .band-preset >> nth=0');
  await page.click(`#bandWizSteps li[data-step="${await page.evaluate(() => SS.band.stepNum('fx'))}"] button`);
  await page.waitForTimeout(400);
  const wiz = (e) => page.evaluate((x) => new Function('W', `return (${x})`)(SS.band._state.wiz), e);
  const names = () => page.$$eval('.fx-block b', (l) => l.map((x) => x.textContent).join(','));
  const before = await names();
  ok((await page.locator('#fxGen').count()) === 1 && (await page.locator('#fxGenInt [aria-pressed="true"]').getAttribute('data-v')) === '1', 'barre « Transitions automatiques » : intensité Normales par défaut');
  ok((await page.locator('.fx-tm button.st-auto').count()) === 0 && (await wiz('JSON.stringify(W.fx)')) === '{}', 'avant de générer : rien de généré, rien de retouché');

  // ---------- générer (Spectaculaires : des liaisons)
  await page.evaluate(() => {
    let i = 0;
    Math.random = () => [0.1, 0.5, 0.8, 0.3, 0.6, 0.2, 0.9][i++ % 7];
  });
  await page.click('#fxGenInt [data-v="2"]');
  await page.click('#fxGenAll');
  await page.waitForTimeout(800);
  const n = await page.locator('.fx-tm button').count();
  const auto = await page.locator('.fx-tm button.st-auto').count();
  ok(auto === n, `toutes les pastilles sont « générées » (${auto}/${n})`);
  const lia = await page.locator('.fx-block.lia').count();
  ok(lia >= 1 && (await names()) !== before, `liaison ajoutée à l’arrangement : ${await names()}`);
  ok(/générées/.test(await page.textContent('#fxGenInfo')), `résumé : ${await page.textContent('#fxGenInfo')}`);
  const secs = await wiz('JSON.stringify(Object.values(W.secs).filter((o) => o.link).map((o) => o.link))');
  ok(secs !== '[]', `liaison rangée dans S.wiz.secs : ${secs}`);
  const lsc = await wiz('W.res.scenes.find((s) => W.secs[s.sec] && W.secs[s.sec].link)');
  ok(lsc && lsc.bars >= 1 && lsc.bars <= 4, 'la liaison est une scène de la chanson (1 à 4 mesures)');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '1-generees.png') });

  // ---------- la transition qui entre dans la liaison : étiquette, Batterie, Liaison, ↻
  const li = await page.$$eval('.fx-block', (l) => l.findIndex((x) => x.classList.contains('lia')));
  await page.click(`.fx-tm button >> nth=${li - 1}`);
  await page.waitForTimeout(300);
  ok((await page.textContent('#fxTag')).includes('générée') && (await page.locator('#fxFill [aria-pressed="true"]').count()) === 1 && (await page.locator('#fxLinkSeg [aria-pressed="true"]').getAttribute('data-v')) !== 'none', 'panneau : « générée », fill choisi, liaison choisie');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '2-liaison.png') });
  await page.click('#fxLinkSeg [data-v="none"]');
  await page.waitForTimeout(300);
  ok((await page.locator('.fx-block.lia').count()) === lia - 1 && (await page.textContent('#fxTag')).includes('à la main'), 'Liaison « Aucune » : la scène de liaison est retirée, la transition passe « à la main »');
  const handKey = await page.evaluate(() => {
    const t = document.querySelector('#fxTrans h3 b').textContent;
    return t;
  });
  // une nouvelle génération garde la transition réglée à la main
  await page.click('#fxGenAll');
  await page.waitForTimeout(600);
  ok((await page.locator('.fx-tm button.st-hand').count()) >= 1, `nouvelle génération : la transition réglée à la main (${handKey}) est gardée`);
  // ↻ Autre idée
  await page.click('.fx-tm button.st-auto >> nth=0');
  await page.waitForTimeout(200);
  const sig0 = await wiz('JSON.stringify(W.fx.junctions)');
  await page.click('#fxReroll');
  await page.waitForTimeout(400);
  ok((await wiz('JSON.stringify(W.fx.junctions)')) !== sig0 || (await wiz('JSON.stringify(W.parts)')) !== '{}', '↻ Autre idée : la transition change');
  ok((await page.textContent('#fxTag')).includes('générée'), '↻ : la transition reste « générée »');
  // fill à la main
  await page.click('#fxFill [data-v="toms"]');
  await page.waitForTimeout(300);
  ok((await page.textContent('#fxTag')).includes('à la main'), 'un fill choisi à la main : « à la main »');

  // ---------- écoute de toutes les transitions
  await page.click('#fxGenListen');
  await page.waitForTimeout(1200);
  ok((await page.textContent('#fxGenListen')).includes('Arrêter') && (await page.evaluate(() => SS.audio.isPlaying && SS.audio.isPlaying())) !== false, '▶ Écouter toutes les transitions : la lecture démarre');
  await page.click('#fxGenListen');
  await page.waitForTimeout(300);
  ok((await page.textContent('#fxGenListen')).includes('Écouter'), '■ Arrêter');

  // ---------- outil Claude
  const r = await page.evaluate(() => StepSeq.assistantTransitionsAuto({ intensite: 1, liaisons: false }));
  ok(r && r.generees >= 1 && r.gardees >= 1, `StepSeq.assistantTransitionsAuto : ${r && r.message}`);
  const r2 = await page.evaluate(() => StepSeq.assistantLiaison({ transition: 'Refrain > Pont', liaison: 'break' }));
  ok(r2 && /Break/.test(r2.liaison), `StepSeq.assistantLiaison : ${r2 && r2.message}`);
  const st = await page.evaluate(() => StepSeq.assistantEffets().transitions.map((t) => t.statut));
  ok(st.includes('générée'), 'assistantEffets : statut de chaque transition');

  // ---------- la liaison passe dans la Grille
  await page.click('#viewGrid');
  await page.waitForTimeout(600);
  if (await page.isVisible('#bcfSong')) await page.click('#bcfSong');
  await page.waitForTimeout(1500);
  if (await page.isVisible('#wizBannerPut')) await page.click('#wizBannerPut');
  await page.waitForTimeout(400);
  if (await page.isVisible('#bcfSong')) await page.click('#bcfSong');
  await page.waitForTimeout(2500);
  const gridScenes = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave')).scenes.map((s) => s.name));
  ok(gridScenes.includes('Break'), `Grille : la scène de liaison existe (${gridScenes.join(', ')})`);

  ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
