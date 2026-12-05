/*
 * Pads de batterie du téléphone (telephone.html, Batterie → Jouer) :
 *   node tests/e2e/phone-pads.js [dossier-captures]
 * 16 pads (pointillé : hors du kit), force selon la hauteur du toucher, Répéter (roulement), Sons (un kit par pad),
 * ● pose un pad hors du kit (il entre dans le kit, ligne dans Pas), Effacer tenu + pad n'efface que lui.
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
  const url = `http://localhost:${server.address().port}/telephone.html`;
  const open = async () => {
    const page = await b.newPage({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    page.errs = [];
    page.on('pageerror', (e) => page.errs.push(e.message));
    await page.addInitScript(() => delete Navigator.prototype.requestMIDIAccess);
    await page.goto(url);
    await page.waitForSelector('[data-act="new"]');
    // nouvelle chanson jusqu'à « Qui joue quoi »
    await page.click('[data-act="new"]');
    await page.click('[data-act="style"]');
    for (let i = 0; i < 3; i++) await page.click('#phFoot [data-act="next"]');
    await page.waitForSelector('[data-act="cell"]');
    return page;
  };
  const shot = (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });
  const cell = async (page, mu) => {
    await page.click(`[data-act="cell"][data-mu="${mu}"]`);
    await page.click('[data-act="tab"][data-tab="jouer"]');
  };

  const page = await open();
  await cell(page, 'drums');
  ok((await page.$$('.ph-drum16 [data-pad]')).length === 16, 'Jouer : 16 pads');
  ok((await page.$$('.ph-drum16 .ph-pad.miss')).length > 0, 'les pièces hors du kit sont en pointillé');
  ok((await page.textContent('[data-pad="K"]')).includes('Grosse caisse'), 'noms en français');
  await page.evaluate(() => {
    window.__on = [];
    const f = SS.audio.liveNoteOn;
    SS.audio.liveNoteOn = (t, n, v) => (window.__on.push([t.sound, v]), f(t, n, v));
  });
  const tap = async (k, f, ms = 40) => {
    const r = await (await page.$(`[data-pad="${k}"]`)).boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + r.height * (1 - f));
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  };
  await tap('S', 0.95);
  await tap('S', 0.05);
  const [hi, lo] = (await page.evaluate(() => window.__on)).map((x) => x[1]);
  ok(hi > 0.8 && lo < 0.45, `force au doigt : haut ${hi && hi.toFixed(2)}, bas ${lo && lo.toFixed(2)}`);
  await tap('cb', 0.5);
  ok((await page.evaluate(() => (window.__on.at(-1) || [])[0])) === 'cb', 'un pad hors du kit sonne (Cloche)');

  // Répéter 1/16 : le pad tenu se répète
  await page.click('[data-act="padmenu"][data-k="rep"]');
  await page.click('[data-act="padset"][data-k="1"]');
  ok((await page.textContent('[data-act="padmenu"][data-k="rep"]')).includes('1/16'), 'Répéter : 1/16');
  await page.evaluate(() => (window.__on = []));
  await tap('H', 0.5, 700);
  const n = await page.evaluate(() => window.__on.length);
  ok(n >= 4 && n <= 8, `pad tenu 0,7 s : ${n} coups`);
  await page.click('[data-act="padmenu"][data-k="rep"]');
  await page.click('[data-act="padset"][data-k="0"]');

  // Sons : un autre kit pour la caisse claire
  await page.click('[data-act="padsons"]');
  await tap('S', 0.5);
  await page.waitForSelector('.ph-padveil .ph-sndrow');
  const rows = await page.$$('.ph-padveil [data-act="padkit"]');
  ok(rows.length > 5, `Son du pad Caisse claire : ${rows.length} kits`);
  await rows[3].click();
  ok(await page.isVisible('.ph-padveil .ph-sndrow.on:nth-child(4)'), 'le kit choisi est coché');
  await shot(page, 'sons.png');
  await page.click('.ph-padveil [data-act="sheetno"]');
  ok((await page.textContent('[data-pad="S"] .ph-padsnd')) !== 'Kit', 'le pad montre son kit');
  await page.click('[data-act="padsons"]');

  // ● : la Cloche est posée, elle entre dans le kit
  await page.click('#phRec');
  await page.waitForFunction(() => document.querySelector('#phRec').classList.contains('on') && !document.querySelector('#phRec').classList.contains('cnt'), null, { timeout: 15000 });
  await page.waitForTimeout(300);
  await tap('cb', 0.95);
  await page.waitForTimeout(200);
  await page.click('#phRec');
  ok(!(await page.isVisible('[data-pad="cb"].miss')), 'Cloche posée avec ● : plus en pointillé');
  await shot(page, 'jouer.png');
  await page.click('[data-act="tab"][data-tab="pas"]');
  ok((await page.textContent('#phBody')).includes('Cloche'), 'Pas : une ligne Cloche');
  const on = (k) => page.evaluate((x) => document.querySelectorAll(`#phBody [data-row="${x}"][class*="on"]`).length, k);
  const others = async () => (await Promise.all(['K', 'S', 'H', 'O'].map(on))).reduce((x, y) => x + y, 0);
  const before = await others();
  ok((await on('cb')) > 0 && before > 0, `Pas : Cloche posée (${await on('cb')}), autres coups ${before}`);

  // Effacer tenu + pad : seule la Cloche est effacée
  await page.click('[data-act="tab"][data-tab="jouer"]');
  await page.dispatchEvent('#phClear', 'pointerdown');
  await tap('cb', 0.5);
  await page.dispatchEvent('#phClear', 'pointerup');
  await page.dispatchEvent('#phClear', 'click'); // le doigt se lève d'Effacer : rien d'autre n'est effacé
  await page.click('[data-act="tab"][data-tab="pas"]');
  ok((await on('cb')) === 0 && (await others()) === before, `Effacer tenu + Cloche : la Cloche est vide, les autres restent (${await others()})`);
  ok(page.errs.length === 0, 'aucune erreur : ' + page.errs.join(' | '));
  await b.close();
  server.close();
})();
