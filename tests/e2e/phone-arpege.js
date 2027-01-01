/*
 * Téléphone : la piste Arpège (js/phonearp.js, js/phonearpui.js) :
 *   node tests/e2e/phone-arpege.js [dossier-captures]
 *  1. « Ajouter une piste » en trois colonnes, sa ligne et son son ; les dessins de l'onglet Scènes ;
 *  2. motif, Vitesse et Octaves changent les notes de cette scène seulement ; ↶ les rend ; boutons de 44 px en 360 × 640 ;
 *  3. tous les motifs par famille ; Pas écrit ses notes ; tout est gardé après rechargement.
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
  const cell = (sc) => c('cell', `[data-sc="${sc}"][data-mu="arp"]`);
  const on = (act) => text(`[data-act="${act}"].on`);
  /** La piste telle qu'elle est enregistrée : notes par scène. */
  const saved = async () => (await wait(900), page.evaluate(async () => {
    const p = JSON.parse(await SS.store.get((await SS.store.list())[0].id));
    const t = p.tracks.find((x) => x.band && x.band.key === 'arp');
    const of = (sec) => p.scenes.find((s) => s.sec === sec).data[t.id].events.flatMap((e) => e.notes);
    const v = of('verse');
    return { n: v.length, span: Math.max(...v) - Math.min(...v), chorus: of('chorus').join(), arp: JSON.stringify(p.phone.arp || null) };
  }));

  // 1. ajouter la piste
  await c('new');
  await c('style', '[data-id="synthwave"]');
  await tab('musiciens');
  await c('madd');
  ok((await page.$$eval('.ph-kinds > *', (l) => new Set(l.map((x) => Math.round(x.getBoundingClientRect().left))).size)) === 3, 'neuf pistes sur trois colonnes');
  await shot('1-ajouter-une-piste');
  await c('maddk', '[data-k="arp"]');
  ok(/Arpège.*Arpège Outrun/.test(await text('#phBody')), 'la piste et son son');
  await shot('2-pistes');
  await c('snd', '[data-id="arp"]');
  await page.waitForSelector('.ph-sndsheet');
  ok((await page.$$('.ph-sndsheet .sp-pl')).length >= 10, `des sons d'arpège : ${(await page.$$('.ph-sndsheet .sp-pl')).length}`);
  await shot('3-sons');
  await page.locator('.ph-sndsheet .sp-pl').nth(1).tap();
  await c('sndclose');
  await tab('parties');
  ok((await page.$$('[data-act="cell"][data-mu="arp"] svg')).length === 4, 'un dessin par scène');
  await shot('4-scenes');

  // 2. motif, vitesse, octaves
  await cell('verse');
  ok((await page.$$('.ph-arpt svg')).length === 4 && (await on('arprate')) === '1/8' && (await on('arpoct')) === '1', 'quatre ★ dessinées, 1/8, 1 octave');
  await shot('5-motifs');
  await page.setViewportSize({ width: 360, height: 640 });
  const z = await page.evaluate(() => {
    const l = [...document.querySelectorAll('.ph-arpset .ph-seg button, .ph-arpt')];
    return { h: Math.min(...l.map((x) => x.getBoundingClientRect().height)), wide: document.documentElement.scrollWidth <= innerWidth, cut: [...document.querySelectorAll('.ph-arpset .ph-seg button, .ph-arpt span')].filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent).join() };
  });
  ok(z.h >= 44 && z.wide && !z.cut, `360 × 640 : ${JSON.stringify(z)}`);
  await shot('0-petit-ecran');
  await page.setViewportSize({ width: 390, height: 760 });
  const a = await saved();
  await c('arprate', '[data-v="1"]');
  await c('arpoct', '[data-v="3"]');
  const d = await saved();
  ok((await on('arprate')) === '1/16' && (await on('arpoct')) === '3' && d.n === a.n * 2 && d.span > a.span && d.chorus === a.chorus, `1/16, 3 octaves : ${a.n} → ${d.n} notes, étendue ${a.span} → ${d.span}, refrain inchangé`);
  await c('undo');
  await c('undo');
  ok((await on('arprate')) === '1/8' && (await on('arpoct')) === '1', '↶ : 1/8, 1 octave');
  await c('arprate', '[data-v="1.5"]');
  await c('motif', '[data-id="pulse"]');
  ok((await page.$eval('.ph-arpt.on', (x) => x.dataset.id)) === 'pulse' && (await on('arprate')) === 'Triolet', 'Pulse 1984 choisi, le Triolet reste');

  // 3. tous les motifs, Pas, rechargement
  await c('more');
  ok((await page.$$('.ph-arpt')).length === 70 && (await page.$$('.ph-lbl')).length > 5, `tous les motifs par famille : ${(await page.$$('.ph-arpt')).length} tuiles`);
  await page.evaluate(() => document.querySelectorAll('.ph-lbl')[2].scrollIntoView());
  await shot('6-tous-les-motifs');
  await c('tab', '[data-tab="motifs"]');
  await page.goBack();
  await cell('chorus');
  await c('tab', '[data-tab="pas"]');
  await page.waitForSelector('.ph-kp');
  const before = (await saved()).chorus;
  await page.locator('.ph-kp').nth(1).tap();
  const s = await saved();
  ok(s.chorus !== before, 'Pas : une note écrite au refrain');
  await shot('7-pas');
  await page.reload();
  await c('sel');
  await c('edit');
  await cell('verse');
  ok((await page.$eval('.ph-arpt.on', (x) => x.dataset.id)) === 'pulse' && (await on('arprate')) === 'Triolet' && s.arp === '{"verse":{"arp":{"rate":1.5}}}', `après rechargement : ${s.arp}`);

  ok(!errs.length, 'aucune erreur ' + errs.join(' / '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
