/*
 * Téléphone : boutons assez grands pour le doigt et petites présentations :
 *   node tests/e2e/phone-doigt.js [dossier-captures]
 *  1. Mixeur : M au-dessus de S, 44 px, six pistes en 360 × 640 sans défiler ; ils coupent et isolent toujours ;
 *  2. Song : − et ＋ de la scène choisie en 44 px, ↶ aussi ; ils changent toujours les répétitions ;
 *  3. Exporter : les « ? » ronds, à droite, et le format reste choisi quand on les touche ;
 *  4. Looper : la batterie porte les mêmes noms que dans Jouer, aucun coupé ;
 *  5. Pas de la Batterie : des cases d'un doigt (44 px de haut, presque collées), à 390 comme à 360 px ;
 *  6. Session jam : pas de touches de clavier sur les pads au doigt ; elles restent à la souris.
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
const SHOTS = process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  const open = async (url, phone = true) => {
    const p = await b.newPage(phone ? { viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true } : { viewport: { width: 1300, height: 900 } });
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(base + url);
    return p;
  };
  const shot = async (p, n) => SHOTS && (await p.waitForTimeout(300), p.screenshot({ path: path.join(SHOTS, `${n}.png`) }));
  const size = (p, q) => p.$$eval(q, (l) => (l.length ? l.map((x) => x.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height)]) : [[0, 0]]));
  const min = (l) => Math.min(...l.flat());

  const chanson = async () => {
    const p = await open('telephone.html');
    const c = (act, more = '') => p.click(`[data-act="${act}"]${more}`);
    const tab = (v) => c('step', `[data-v="${v}"]`);
    await c('new');
    await c('style');
    await tab('musiciens');
    for (const k of ['pad', 'horns', 'guitar']) {
      await c('madd');
      await c('maddk', `[data-k="${k}"]`);
    }
    // 1. Mixeur
    await tab('mix');
    await shot(p, '1-mixeur');
    await p.setViewportSize({ width: 360, height: 640 });
    const mix = await p.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      const body = document.querySelector('#phBody');
      return { under: r('.ph-ms.solo').top >= r('.ph-ms.mute').bottom, scroll: body.scrollHeight - body.clientHeight, side: document.querySelector('.ph-mixer').scrollWidth - document.querySelector('.ph-mixer').clientWidth, fader: Math.round(r('.ph-fd').height) };
    });
    const ms = await size(p, '.ph-ms');
    ok(ms.length === 12 && Math.min(...ms.map((x) => x[1])) >= 44 && min(ms) >= 40 && mix.under, `Mixeur, six pistes en 360 × 640 : M et S ${ms[0].join(' × ')}`);
    ok(mix.scroll <= 0 && mix.fader >= 150, `… et rien à faire défiler : ${JSON.stringify(mix)}`);
    await p.setViewportSize({ width: 390, height: 760 });
    await p.click('.ph-ms.mute >> nth=0');
    await p.click('.ph-ms.solo >> nth=1');
    ok((await p.$$eval('.ph-ms.on', (l) => l.map((x) => x.textContent).join(''))) === 'MS', 'M et S s’allument');
    // 2. Song
    await tab('scenes');
    await p.click('#phBody [data-act="scsel"]');
    await shot(p, '2-song');
    await p.setViewportSize({ width: 360, height: 640 });
    const rep = await size(p, '.ph-repb button');
    ok(rep.length === 4 && min(rep) >= 44 && min(await size(p, '.ph-urb')) >= 44, `Song : − et ＋ ${rep[0].join(' × ')}, ↶ ${(await size(p, '.ph-urb'))[0].join(' × ')}`);
    ok(await p.$$eval('.ph-repb', (l) => l.every((x) => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().right <= x.closest('.ph-act').getBoundingClientRect().right)), '… sans dépasser en 360 px');
    await p.setViewportSize({ width: 390, height: 760 });
    await c('rep', '[data-d="1"]');
    ok(/×2/.test(await p.textContent('.ph-repb b')), '＋ : jouée 2 fois');
    // 3. Exporter
    await p.waitForTimeout(900);
    await p.goto(base + 'telephone.html');
    await p.waitForSelector('[data-act="new"]');
    if (!(await p.$('[data-act="send"]'))) await p.click('#phBody [data-id]');
    await c('send');
    await shot(p, '3-exporter');
    const tips = await p.$$eval('.ph-fmt', (l) => l.map((x) => [x, x.querySelector('.help-tip')].map((y) => y.getBoundingClientRect())).map(([r, t]) => [t.width, t.height, r.right - t.right]));
    // celui d'Audio est à côté de son nom (Léger et Studio prennent la largeur), les autres à droite
    ok(tips.length === 3 && tips.every(([w, h]) => w === h && w <= 24) && tips.slice(1).every(([, , d]) => d <= 16), `Exporter : « ? » ronds, à droite ${JSON.stringify(tips)}`);
    const fmt = () => p.$eval('.ph-fmt.on', (x) => x.dataset.f);
    const before = await fmt();
    await p.click('.ph-fmt:not(.on) .help-tip');
    ok((await fmt()) === before, '… les toucher ne change pas le format');
  };

  // 4. Looper
  const looper = async () => {
    const p = await open('telephone.html');
    await p.click('[data-act="looper"]');
    await p.waitForSelector('.lp-pad');
    await shot(p, '4-looper');
    const pads = await p.$$eval('#lpPads .lp-pad', (l) => l.map((x) => ({ t: x.firstChild.textContent, cut: x.scrollWidth > x.clientWidth || x.scrollHeight > x.clientHeight })));
    const jouer = await p.evaluate(() => SS.phoneSong.PAD_GRID.map((k) => SS.phoneSong.DRUM_LANES.find((l) => l[0] === k)[2]));
    ok(pads.map((x) => x.t).join() === jouer.join() && pads[12].t === 'Grosse caisse', `Looper : les noms de Jouer (${pads.slice(12).map((x) => x.t).join(', ')})`);
    await p.setViewportSize({ width: 360, height: 640 });
    ok((await p.$$eval('#lpPads .lp-pad', (l) => l.filter((x) => x.scrollWidth > x.clientWidth || x.scrollHeight > x.clientHeight).length)) === 0 && !pads.some((x) => x.cut), '… aucun nom coupé, aussi en 360 × 640');
  };

  // 5. Pas de la Batterie
  const pas = async () => {
    const p = await open('telephone.html');
    for (const q of ['[data-act="new"]', '[data-act="style"]', '[data-act="step"][data-v="parties"]', '[data-act="cell"][data-sc="verse"][data-mu="drums"]', '[data-act="tab"][data-tab="pas"]']) await p.click(q);
    await p.waitForSelector('[data-act="pas"]');
    await shot(p, '5-pas');
    for (const [width, height] of [[390, 760], [360, 640]]) {
      await p.setViewportSize({ width, height });
      const l = await size(p, '[data-act="pas"]');
      ok(Math.min(...l.map((x) => x[1])) >= 44 && Math.min(...l.map((x) => x[0])) >= 26, `Pas de la Batterie en ${width} px : cases ${l[0].join(' × ')}`);
    }
  };

  // 6. Session jam
  const jam = async () => {
    const [p, pc] = await Promise.all([open('jam.html'), open('jam.html', false)]);
    const seen = (x) => x.$$eval('.jm-cpad kbd', (l) => l.filter((k) => k.getClientRects().length).length);
    await Promise.all([p, pc].map((x) => x.waitForSelector('.jm-cpad')));
    await shot(p, '6-jam');
    ok((await seen(p)) === 0 && min(await size(p, '.jm-cpad')) >= 44, `Session jam au doigt : pas de touches de clavier, pads ${(await size(p, '.jm-cpad'))[0].join(' × ')}`);
    ok((await seen(pc)) === 16, '… elles restent sur l’ordinateur');
  };

  await Promise.all([chanson(), looper(), pas(), jam()]);
  ok(!errs.length, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
