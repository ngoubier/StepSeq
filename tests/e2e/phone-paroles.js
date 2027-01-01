/*
 * Téléphone : les paroles d'une scène (js/phonelyrics.js, js/phonelyricsui.js) :
 *   node tests/e2e/phone-paroles.js [dossier-captures]
 *  1. Song ▸ Paroles : écrire, syllabes, rimes au-dessus du clavier, plusieurs lignes collées, ligne effacée ;
 *  2. Créer la mélodie : le Soliste ajouté, une note par syllabe, les mots allumés à l'écoute ; Caler ; ↶ ;
 *  3. Dupliquer = ses propres paroles ; rechargement ; boutons de 44 px en 360 × 640.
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
  const page = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(8000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  const shot = async (n) => SHOTS && (await wait(250), page.screenshot({ path: path.join(SHOTS, `${n}.png`) }));
  const c = (act, more = '') => page.click(`[data-act="${act}"]${more}`);
  const text = async (q) => ((await page.$(q)) ? (await page.textContent(q)).replace(/\s+/g, ' ').trim() : '');
  const title = () => page.evaluate(() => document.body.innerText.slice(0, 200));
  const counts = () => page.$$eval('.ph-ly', (l) => l.map((x) => `${x.querySelector('i').textContent}${x.querySelector('b').textContent}`).join(' '));
  const lines = () => page.$$eval('textarea[data-ly]', (l) => l.map((x) => x.value));
  const blur = async () => (await page.evaluate(() => document.activeElement.blur()), wait(400));
  /** Choisit la scène n de Song et ouvre ses Paroles. */
  const open = async (n) => {
    if (!(await page.$('[data-act="lyrics"]')) || (await page.getAttribute(`[data-act="scsel"][data-i="${n}"]`, 'aria-pressed')) !== 'true') await c('scsel', `[data-i="${n}"]`);
    await c('lyrics');
  };
  /** La scène telle qu'elle est enregistrée : syllabes sous les notes. */
  const saved = async () => (await wait(900), page.evaluate(async () => {
    const p = JSON.parse(await SS.store.get((await SS.store.list())[0].id));
    const s = p.scenes.find((x) => x.sec === 'verse');
    const ev = s.lyrics && s.lyrics.track ? s.data[s.lyrics.track].events : [];
    return { lines: s.lyrics && s.lyrics.lines.length, syl: ev.filter((e) => e.lyric).length, n: ev.length };
  }));

  // 1. écrire
  await c('new');
  await c('style');
  await c('step', '[data-v="scenes"]');
  await c('scsel', '[data-i="1"]');
  await shot('1-song');
  await c('lyrics');
  ok(/Couplet · Paroles/.test(await title()) && (await page.$eval('.ph-lygo', (x) => x.disabled)), 'Couplet · Paroles, rien à chanter encore');
  await page.click('textarea[data-ly="0"]');
  await page.keyboard.type('La ville dort sous la lumière');
  await page.keyboard.press('Enter');
  await page.keyboard.type('On roule encore jusqu’au matin');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Tes yeux dessinent la ');
  await page.waitForSelector('#phRhy [data-act="lyrime"]');
  ok(/lumière/.test(await text('.ph-rhyw')) && (await page.$$('#phRhy [data-act="lyrime"]')).length > 5, `${await text('.ph-rhyw')} ${(await page.$$('#phRhy [data-act="lyrime"]')).length} mots`);
  await shot('2-ecrire');
  await c('lywith');
  ok(/matin/.test(await text('.ph-rhyw')), 'toucher « Rime avec » passe à un autre vers');
  while (!/lumière/.test(await text('.ph-rhyw'))) await c('lywith');
  await c('lyrime', '[data-w="première"]');
  ok((await lines())[2] === 'Tes yeux dessinent la première' && (await page.evaluate(() => document.activeElement.matches('textarea'))), 'le mot entre dans le vers, le clavier reste ouvert');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Et moi je garde le chemin');
  ok((await counts()) === 'A7 B8 A7 B7', `rimes et syllabes : ${await counts()}`);
  // coller deux lignes, puis les effacer
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('Un vers collé\nUn autre');
  ok((await lines()).slice(4).join('|') === 'Un vers collé|Un autre', `deux lignes collées, deux vers : ${(await lines()).slice(4).join('|')}`);
  for (let k = 0; k < 9 + 14; k++) await page.keyboard.press('Backspace');
  ok((await lines()).length === 4, `retour arrière dans une ligne vide : elle s’en va (${(await lines()).length} vers)`);
  await blur();
  ok(!(await page.$('#phRhy')), 'clavier fermé : la barre de rimes s’en va');
  await shot('3-vers');

  // 2. la mélodie
  await c('lysing');
  await page.waitForSelector('.ph-ly.sung .now', { timeout: 40000 });
  ok(/Soliste/.test(await text('.ph-lywho')) && (await counts()) === 'A7/7 B8/8 A7/7 B7/7', `une note par syllabe : ${await counts()}`);
  const first = await text('.ph-ly.sung .now');
  await page.waitForFunction((was) => {
    const e = document.querySelector('.ph-ly.sung .now');
    return e && e.textContent.trim() !== was;
  }, first);
  ok(true, 'les mots s’allument un à un');
  await wait(900);
  await shot('4-ecoute');
  const a = await saved();
  ok(a.lines === 4 && a.syl === 29 && a.n === 29, `enregistré : ${JSON.stringify(a)}`);
  await page.click('textarea[data-ly="3"]');
  await page.keyboard.press('End');
  await page.keyboard.type(' du jardin');
  ok(/10\/7/.test(await counts()) && (await page.$$('.ph-lyfit')).length === 1, `un vers plus long : ${await counts()}`);
  await blur();
  await shot('5-caler');
  await c('lyfit');
  ok((await counts()) === 'A7/7 B8/8 A7/7 B10/10', `Caler : ${await counts()}`);
  await c('undo');
  ok(/10\/7/.test(await counts()), `↶ : les notes d’avant (${await counts()})`);
  await c('lywho');
  await shot('6-chante-par');
  ok((await page.$$('[data-act="lyby"]')).length >= 1 && (await page.$$('[data-act="snd"]')).length >= 1, 'Chanté par : la piste et son instrument');
  await c('sheetno');

  // 3. dupliquer, recharger, petit écran
  await page.goBack();
  ok(/La ville dort/.test(await text('[data-act="scsel"][data-i="1"]')), 'le premier vers sur la carte de la scène');
  await shot('7-carte');
  await c('scdup');
  await open(2);
  ok(/Couplet 2/.test(await title()) && (await lines()).length === 4, 'Couplet 2 : les mêmes vers au départ');
  await page.click('textarea[data-ly="0"]');
  await page.keyboard.type(' oh');
  await blur();
  await wait(900);
  await page.reload();
  await c('sel');
  await c('edit');
  await c('step', '[data-v="scenes"]');
  await open(1);
  ok((await lines())[0] === 'La ville dort sous la lumière' && /10\/7/.test(await counts()), 'après rechargement : vers et notes gardés, le Couplet 2 n’a pas touché le premier');
  await page.setViewportSize({ width: 360, height: 640 });
  const z = await page.evaluate(() => {
    const l = [...document.querySelectorAll('#phBody .ph-seg button, .ph-ly, .ph-lyfit, .ph-lyadd, .ph-lywho, .ph-lygo')];
    return { h: Math.min(...l.map((x) => x.getBoundingClientRect().height)), wide: document.documentElement.scrollWidth <= innerWidth };
  });
  ok(z.h >= 44 && z.wide, `360 × 640 : ${JSON.stringify(z)}`);
  await page.goBack();
  const y = await page.$$eval('.ph-scacts3 button', (l) => l.map((x) => ({ w: x.getBoundingClientRect().width, h: x.getBoundingClientRect().height, cut: x.scrollWidth > x.clientWidth })));
  ok(y.length === 5 && y.every((x) => x.w >= 44 && x.h >= 44 && !x.cut), `Song, cinq boutons : ${JSON.stringify(y)}`);
  await shot('0-petit-ecran');

  ok(!errs.length, 'aucune erreur ' + errs.join(' / '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
