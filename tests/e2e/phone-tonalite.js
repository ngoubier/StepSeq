/*
 * Téléphone : onglet Tempo, transposer et changer de mode (js/phonekey.js) :
 *   node tests/e2e/phone-tonalite.js [dossier-captures]
 *  1. quatre modes, 12 notes, accords du Couplet et du Refrain ; tout tient en 360 × 640 et se touche (44 px) ;
 *  2. Ré : « +2 », la basse écrite monte avec les accords ; ↶ et retour à Do la ramènent ;
 *  3. Dorien, Mixolydien : accord du mode en ambre, notes écrites adaptées ; Do majeur : tout revient ;
 *  4. Song et sa palette suivent le mode ; gardé après rechargement.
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
  const tab = (v) => c('step', `[data-v="${v}"]`);
  const text = async (q) => ((await page.$(q)) ? (await page.textContent(q)).replace(/\s+/g, ' ').trim() : '');
  const note = (pc) => c('tonic', `[data-pc="${pc}"]`);
  const mode = (m) => c('mode', `[data-m="${m}"]`);
  const chords = () => page.$$eval('.ph-keych b', (l) => l.map((x) => x.textContent).join(' | '));
  const amber = () => page.$$eval('.ph-keych u', (l) => [...new Set(l.map((x) => x.textContent))].join(' '));
  const saved = () => page.evaluate(async () => {
    const p = JSON.parse(await SS.store.get((await SS.store.list())[0].id));
    return { bass: p.phone.edits.verse.bass.abs.map((x) => x[2]), mode: p.phone.mode, tonic: p.phone.tonic, up: p.phone.up };
  });
  const bass = async () => (await wait(900), (await saved()).bass.join());

  // 1. l'écran
  await c('new');
  await c('style');
  await page.waitForSelector('.ph-key');
  ok((await page.$$eval('.ph-modes button', (l) => l.map((x) => x.textContent).join(' '))) === 'Majeur Mineur Dorien Mixolydien', 'quatre modes');
  ok((await text('.ph-keyn')) === 'Do majeur' && (await chords()) === 'C · G · Am · F | F · C · G · Am', `Do majeur : ${await chords()}`);
  await page.setViewportSize({ width: 360, height: 640 });
  const z = await page.evaluate(() => {
    const h = (q) => Math.min(...[...document.querySelectorAll(q)].map((x) => x.getBoundingClientRect().height));
    return { tap: h('.ph-tap'), mode: h('.ph-modes button'), note: h('[data-act="tonic"]'), wide: document.documentElement.scrollWidth <= innerWidth, cut: [...document.querySelectorAll('.ph-modes button, .ph-keych b')].filter((x) => x.scrollWidth > x.clientWidth + 1).length };
  });
  ok(z.tap >= 44 && z.mode >= 44 && z.note >= 40 && z.wide && !z.cut, `360 × 640 : ${JSON.stringify(z)}`);
  await shot('0-petit-ecran');
  await page.setViewportSize({ width: 390, height: 760 });

  // une basse écrite dans Pas : Do, Mi, Sol
  await tab('parties');
  await c('cell', '[data-sc="verse"][data-mu="bass"]');
  await c('tab', '[data-tab="pas"]');
  await page.waitForSelector('.ph-kp');
  for (const i of [0, 1]) await page.locator('.ph-kp').nth(i * 2).tap();
  await page.goBack();
  await tab('tempo');
  const start = await bass();
  ok(start.split(',').length >= 2, `basse écrite : ${start}`);

  // 2. transposer
  const moved = (d) => start.split(',').map((n) => +n + d).join();
  await note(2);
  ok((await text('.ph-keyn')) === 'Ré majeur+2' && (await chords()).startsWith('D · A · Bm · G'), `${await text('.ph-keyn')} : ${await chords()}`);
  ok(/1 partie écrite transposée/.test(await text('.ph-toast')), await text('.ph-toast'));
  const free = await page.evaluate(() => {
    const t = document.querySelector('.ph-toast').getBoundingClientRect();
    return ['.ph-keych', '.ph-modes', '.ph-notes'].every((q) => !document.querySelector(q) || document.querySelector(q).getBoundingClientRect().top >= t.bottom);
  });
  ok(free, 'le message ne cache ni les notes ni les accords');
  await shot('1-transposer');
  ok((await bass()) === moved(2), 'la basse écrite monte de 2');
  await c('undo');
  ok((await bass()) === start && (await text('.ph-keyn')) === 'Do majeur', '↶ : retour en Do, basse comprise');
  for (const pc of [4, 8, 0]) await note(pc);
  ok((await bass()) === start && !(await page.$('.ph-keyn small')), 'Mi, La♭, Do : la basse retrouve sa hauteur');

  // 3. les modes
  await note(2);
  await mode('dorian');
  ok((await text('.ph-keyn')) === 'Ré dorien+2' && (await chords()).startsWith('Dm · G · F · C') && (await amber()) === 'G', `Ré dorien : ${await chords()}, en ambre ${await amber()}`);
  ok(/partie écrite adaptée/.test(await text('.ph-toast')), await text('.ph-toast'));
  await shot('2-dorien');
  await mode('mixolydian');
  ok((await chords()).startsWith('D · C · Bm · G') && (await amber()) === 'C', `Ré mixolydien : ${await chords()}, en ambre ${await amber()}`);
  await shot('3-mixolydien');

  // 4. Song, et après rechargement
  await tab('scenes');
  ok((await text('#phBody')).includes('D · C · Bm · G'), 'Song : les accords du mode');
  await tab('tempo');
  await wait(900);
  await page.reload();
  await c('sel');
  await c('edit');
  await tab('tempo');
  ok((await text('.ph-keyn')) === 'Ré mixolydien+2', `après rechargement : ${await text('.ph-keyn')}`);
  await mode('major');
  await note(0);
  ok((await bass()) === start && (await chords()) === 'C · G · Am · F | F · C · G · Am', 'Do majeur : tout revient');

  ok(!errs.length, 'aucune erreur ' + errs.join(' / '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
