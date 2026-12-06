/*
 * Test de bout en bout de l'étape Paroles de l'assistant « Nouvelle chanson » (js/bandlyrics.js, calculs js/lyrics.js) :
 *   node tests/e2e/wizard-lyrics.js [dossier des captures]
 * Un vers par phrase de la mélodie : syllabes face aux notes, lettres de rime, rimes proposées (clic = dernier mot
 * remplacé), « Caler » (la phrase prend une note par syllabe, S.wiz.parts), e muets parlés ou chantés, paroles gardées
 * dans le brouillon, puis posées sous les notes de la mélodie dans la Grille (ev.lyric) à la création de la chanson.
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
  const page = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1200);
  const shot = async (n) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), await page.screenshot({ path: path.join(SHOTS, n + '.png') }));

  await page.click('#appMenuBtn');
  await page.click('#newProject');
  await page.waitForTimeout(600);
  await page.click('#bandStyles [data-v="synthwave"]');
  await page.click('#bandPresets .band-preset >> nth=0');
  await page.dispatchEvent('#bwNext', 'click');
  await page.waitForTimeout(300);
  await page.click('#bandWizSteps li button:has-text("Paroles")');
  await page.waitForTimeout(400);
  ok(/Paroles/.test(await page.textContent('#bwStepHead')), 'étape « Paroles » après les instruments');
  const steps = await page.$$eval('#bandWizSteps li', (xs) => xs.map((x) => x.textContent.trim()));
  const iP = steps.findIndex((t) => /Paroles/.test(t));
  ok(iP > 0 && /Arrangement/.test(steps[iP + 1]), 'Paroles juste avant Arrangement');

  // la scène Couplet : un vers par phrase de la mélodie
  await page.click('.bh-scene:has(.bh-sname b:text-is("Couplet"))');
  await page.waitForTimeout(300);
  const rows = await page.locator('#lyBox .ly-in').count();
  ok(rows >= 4, `une ligne par phrase (${rows})`);
  const ph = await page.getAttribute('#lyBox .ly-in >> nth=0', 'placeholder');
  ok(/\d+ syllabes?/.test(ph), `le vers attend un nombre de syllabes (« ${ph} »)`);
  const want = +ph.match(/\d+/)[0];

  const VERS = ['Je marche seul dans la ville endormie', 'Les néons pleurent sur le trottoir', 'Ton visage revient sans un bruit', 'Comme un phare au fond du soir'];
  for (let i = 0; i < 4; i++) {
    await page.click(`#lyBox .ly-in[data-i="${i}"]`);
    await page.keyboard.type(VERS[i], { delay: 2 });
  }
  await page.waitForTimeout(200);
  const typed = await page.$$eval('#lyBox .ly-in', (xs) => xs.slice(0, 4).map((x) => x.value));
  ok(JSON.stringify(typed) === JSON.stringify(VERS), 'les vers tapés restent (la page se redessine à chaque frappe)');
  const letters = await page.$$eval('#lyBox .ly-letter', (xs) => xs.slice(0, 4).map((x) => x.textContent).join(''));
  ok(letters === 'ABAB', `lettres de rime ABAB (${letters})`);
  const cnt0 = await page.textContent('#lyBox .ly-line[data-i="0"] .ly-cnt');
  ok(new RegExp(`^9 / ${want}$`).test(cnt0.trim()), `vers 1 : 9 syllabes face à ${want} notes (${cnt0})`);
  const st = await page.evaluate(() => JSON.parse(JSON.stringify(SS.band._state.wiz.lyrics)));
  const sec = await page.evaluate(() => SS.band._state.wiz.hsec);
  ok(st[sec] && st[sec].lines.length === 4, 'S.wiz.lyrics garde les vers de la scène');
  ok(/vers calés/.test(await page.textContent(`.bh-scene[data-sec="${sec}"] .bh-ssub`)), 'colonne des scènes : vers calés');

  // rimes du vers choisi (le 4e) : clic = dernier mot remplacé
  ok(/soir/.test(await page.textContent('.ly-rhymes h3')), 'rimes avec « soir »');
  const words = await page.$$eval('.ly-rhymes .ly-word', (xs) => xs.map((x) => x.textContent));
  ok(words.includes('espoir') && words.includes('miroir'), 'espoir, miroir proposés');
  await shot('paroles-1-couplet');
  await page.click('.ly-rhymes .ly-word:text-is("miroir")');
  await page.waitForTimeout(150);
  ok((await page.inputValue('#lyBox .ly-in[data-i="3"]')) === 'Comme un phare au fond du miroir', 'le dernier mot devient « miroir »');

  // e muets chantés : un vers compte une syllabe de plus
  const c2 = async () => (await page.textContent('#lyBox .ly-line[data-i="2"] .ly-cnt')).trim().split(' ')[0];
  const spoken = +(await c2());
  await page.click('#lySung');
  await page.waitForTimeout(150);
  ok(+(await c2()) === spoken + 1, `e muets chantés : « vi-sa-ge » (${spoken} → ${await c2()})`);
  await page.click('#lySpoken');
  await page.waitForTimeout(150);

  // Caler : la phrase du vers 1 prend 9 notes
  await page.click('#lyBox .ly-in[data-i="0"]');
  await page.waitForTimeout(150);
  ok((await page.locator('#lyBox .ly-line[data-i="0"] .ly-sy.over').count()) >= 1, 'syllabe de trop en rouge sous la phrase');
  await page.click('#lyBox .ly-line[data-i="0"] .ly-fit');
  await page.waitForTimeout(500);
  const after = (await page.textContent('#lyBox .ly-line[data-i="0"] .ly-cnt')).trim();
  ok(after === '9 / 9', `Caler : 9 / 9 (${after})`);
  const lead = await page.evaluate((s) => Object.values((SS.band._state.wiz.parts[s] || {}).inst || {}).some((x) => x.lead), sec);
  ok(lead, 'la mélodie calée est celle de la scène (parts[section].inst[id].lead)');
  ok((await page.inputValue('#lyBox .ly-in[data-i="0"]')) === VERS[0], 'les paroles restent après Caler');
  await page.click('#lyBox .ly-in[data-i="0"]');
  await page.waitForTimeout(150);
  await shot('paroles-2-cale');

  // création : les syllabes sous les notes de la mélodie, dans la Grille
  await page.click('#bandWizSteps li button:has-text("Intégration")');
  await page.waitForTimeout(400);
  await page.click('#bwCreate');
  await page.waitForTimeout(800);
  const confirm = await page.$('#bandConfirmOk, .dlg [data-act="ok"]');
  if (confirm) await confirm.click().catch(() => {});
  await page.waitForTimeout(800);
  const syl = await page.evaluate(() => {
    const p = window.StepSeq ? null : null;
    const proj = JSON.parse(localStorage.getItem('stepseq.autosave') || 'null') || {};
    const scenes = proj.scenes || [];
    const out = [];
    scenes.forEach((sc) => Object.values(sc.data || {}).forEach((d) => (d.events || []).forEach((e) => e.lyric && out.push(e.lyric))));
    (proj.tracks || []).forEach((t) => (t.events || []).forEach((e) => e.lyric && out.push(e.lyric)));
    return out;
  });
  ok(syl.includes('Je') && syl.some((x) => /mar/.test(x)), `syllabes sous les notes dans la chanson créée (${syl.slice(0, 6).join(' ')}…)`);
  ok(!errs.length, 'aucune erreur de page' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
