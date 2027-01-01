/*
 * Téléphone : Pas et Jouer tiennent dans l'écran, droit et couché (js/phoneset.js) :
 *   node tests/e2e/phone-pas-jouer.js [dossier-captures]
 *  1. Jouer, 360 × 640 : 16 pads, réglages sur une ligne et ● sans défiler, aussi pendant l'écoute ;
 *  2. une tuile ouvre ses choix sous elle, choisir les ferme, toucher un pad les ferme et sonne quand même ;
 *  3. Basse : clavier, octave, Pédale et ● sans défiler ; Tenue se règle ; Sampler : ● reste visible ;
 *  4. Pas : des cases d'un doigt sur toute la largeur, pages « Temps 1 – 2 », une par demi-mesure ensuite ;
 *  5. couché : Pas montre la mesure entière, Jouer tous ses pads ; tourner garde la page regardée.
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
const DROIT = { width: 360, height: 640 };
const COUCHE = { width: 760, height: 360 };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  /** La case couplet d'une piste (ajoutée au besoin), ouverte sur un onglet. */
  const open = async (mu, tab, add = null) => {
    const p = await b.newPage({ viewport: DROIT, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://localhost:${server.address().port}/telephone.html`);
    await p.click('[data-act="new"]');
    await p.click('[data-act="style"]');
    if (add) for (const q of ['[data-act="step"][data-v="musiciens"]', '[data-act="madd"]', `[data-act="maddk"][data-k="${add}"]`]) await p.click(q);
    await p.click('[data-act="step"][data-v="parties"]');
    await p.click(`[data-act="cell"][data-sc="verse"][data-mu="${mu}"]`);
    await p.click(`[data-act="tab"][data-tab="${tab}"]`);
    return p;
  };
  const shot = async (p, n) => SHOTS && (await p.waitForTimeout(250), p.screenshot({ path: path.join(SHOTS, `${n}.png`) }));
  /** Ce qui dépasse de l'écran, et la plus petite cible parmi q. */
  const fits = (p, q) => p.evaluate((sel) => {
    const B = document.querySelector('#phBody');
    const box = B.getBoundingClientRect();
    const l = [...B.querySelectorAll(sel)].map((x) => x.getBoundingClientRect());
    return { n: l.length, w: Math.round(Math.min(...l.map((r) => r.width))), h: Math.round(Math.min(...l.map((r) => r.height))), scroll: B.scrollHeight - B.clientHeight, side: document.documentElement.scrollWidth - innerWidth, out: l.filter((r) => r.bottom > box.bottom + 1 || r.top < box.top - 1).length };
  }, q);
  const seen = (f) => f.scroll <= 0 && f.side <= 0 && f.out === 0;

  const batterie = async () => {
    const p = await open('drums', 'jouer');
    await shot(p, 'batterie-jouer');
    let f = await fits(p, '.ph-pad, .ph-rec, .ph-set');
    ok(f.n >= 21 && seen(f) && f.h >= 44, `Batterie, Jouer en 360 × 640 : tout visible ${JSON.stringify(f)}`);
    await p.click('.ph-set[data-k="len"]');
    await shot(p, 'batterie-longueur');
    ok((await p.$$('.ph-setopts [data-act="len"]')).length >= 3, 'Longueur : ses choix s’ouvrent');
    await p.click('.ph-setopts [data-act="len"][data-n="2"]');
    ok(!(await p.$('.ph-setpop')) && (await p.textContent('.ph-set[data-k="len"] b')) === '2', '… 2 mesures, et le panneau se ferme');
    await p.click('.ph-set[data-k="force"]');
    await p.evaluate(() => {
      window.__hits = 0;
      const f0 = SS.audio.preview;
      SS.audio.preview = (...a) => (window.__hits++, f0(...a));
      new MutationObserver(() => document.querySelector('[data-pad="K"].held, [data-pad="K"].hit') && window.__hits++).observe(document.querySelector('#phBody'), { subtree: true, attributes: true });
    });
    await p.click('[data-pad="K"]');
    ok(!(await p.$('.ph-setpop')) && (await p.evaluate(() => window.__hits)) > 0, 'toucher un pad ferme le panneau et sonne');
    await p.click('[data-act="loop"]');
    await p.waitForSelector('.ph-sndbar', { timeout: 20000 });
    f = await fits(p, '.ph-pad, .ph-rec, .ph-set');
    ok(seen(f) && f.h >= 44, `… encore tout visible pendant l’écoute ${JSON.stringify(f)}`);
    await shot(p, 'batterie-ecoute');
    await p.click('[data-act="stop"]');
    await p.setViewportSize(COUCHE);
    await shot(p, 'couche-batterie-jouer');
    f = await fits(p, '.ph-pad, .ph-rec, .ph-set');
    ok(seen(f) && f.h >= 44 && f.n >= 21, `Batterie, Jouer couché : tout visible ${JSON.stringify(f)}`);
  };

  const pas = async () => {
    const p = await open('drums', 'pas');
    await shot(p, 'batterie-pas');
    let f = await fits(p, '[data-act="pas"]');
    ok(seen(f) && f.h >= 44 && f.w >= 36, `Batterie, Pas en 360 px : cases ${f.w} × ${f.h}`);
    ok((await p.$$eval('.ph-pgs button', (l) => l.map((x) => x.textContent).join())) === 'Temps 1 – 2,Temps 3 – 4', 'pages : Temps 1 – 2, Temps 3 – 4');
    await p.click('.ph-pgs button >> nth=1');
    ok((await p.$eval('[data-act="pas"]', (x) => x.dataset.i)) === '8', '… la deuxième page part du pas 9');
    await p.setViewportSize(COUCHE);
    await p.waitForFunction(() => document.querySelectorAll('[data-act="pas"][data-row="K"]').length === 16);
    await shot(p, 'couche-batterie-pas');
    f = await fits(p, '[data-act="pas"]');
    ok(seen(f) && f.h >= 44 && f.w >= 32, `Batterie, Pas couché : la mesure entière, cases ${f.w} × ${f.h}`);
    await p.click('.ph-set[data-k="len"]');
    await p.click('.ph-setopts [data-act="len"][data-n="8"]');
    ok((await p.$$('[data-act="page"]')).length === 8, 'couché, 8 mesures : une page par mesure');
    await p.click('[data-act="page"][data-p="2"]');
    await p.setViewportSize(DROIT);
    await p.waitForFunction(() => document.querySelectorAll('[data-act="pas"][data-row="K"]').length === 8);
    ok((await p.$eval('[data-act="pas"]', (x) => x.dataset.i)) === '32' && (await p.$$('[data-act="page"]')).length === 16, 'redressé : toujours la mesure 3');
    await shot(p, 'batterie-pas-8-mesures');
  };

  const basse = async () => {
    const p = await open('bass', 'jouer');
    await shot(p, 'basse-jouer');
    let f = await fits(p, '.ph-kp, .ph-rec, .ph-pedal, .ph-set');
    ok(seen(f) && f.h >= 44 && f.n >= 21, `Basse, Jouer en 360 × 640 : tout visible ${JSON.stringify(f)}`);
    await p.click('.ph-set[data-k="tenue"]');
    await p.click('[data-act="tenue"][data-k="long"]');
    ok((await p.textContent('.ph-set[data-k="tenue"] b')) === 'Longue', 'Tenue : Longue');
    // Pencher : la tuile l'allume et ouvre ses choix ; Non l'éteint
    await p.evaluate(() => (DeviceOrientationEvent.requestPermission = async () => 'granted'));
    await p.evaluate(() => (window.__tilt = setInterval(() => window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 40, gamma: 5, alpha: 0 })), 50)));
    await p.click('.ph-set[data-k="tilt"]');
    await p.waitForSelector('.ph-set.lit[data-k="tilt"]');
    await p.click('[data-act="tiltk"][data-k="vib"]');
    await shot(p, 'basse-pencher');
    ok((await p.textContent('.ph-set.lit[data-k="tilt"] b')) === 'Vibrato', 'Pencher : allumé, Vibrato');
    await p.click('[data-act="tiltk"][data-k=""]');
    ok(!(await p.$('.ph-set.lit, .ph-setpop')), '… Non l’éteint');
    await p.setViewportSize(COUCHE);
    await shot(p, 'couche-basse-jouer');
    f = await fits(p, '.ph-kp, .ph-rec, .ph-pedal, .ph-set');
    ok(seen(f) && f.h >= 44, `Basse, Jouer couché : tout visible ${JSON.stringify(f)}`);
    await p.click('[data-act="tab"][data-tab="pas"]');
    await shot(p, 'couche-basse-pas');
    f = await fits(p, '.ph-kp, .ph-ast');
    ok(seen(f) && f.w >= 36, `Basse, Pas couché : la mesure et 16 pads ${JSON.stringify(f)}`);
    await p.click('[data-act="tab"][data-tab="motifs"]');
    await shot(p, 'couche-basse-motifs');
    ok(await p.isVisible('.ph-sndbar'), 'Motifs couché : le son se change toujours');
    await p.setViewportSize(DROIT);
    await p.click('[data-act="tab"][data-tab="pas"]');
    await shot(p, 'basse-pas');
  };

  const sampler = async () => {
    const p = await open('sampler', 'jouer', 'sampler');
    await shot(p, 'sampler-jouer');
    const at = await p.evaluate(() => [document.querySelector('.ph-rec').getBoundingClientRect().bottom, document.querySelector('#phFoot').getBoundingClientRect().top]);
    ok(at[0] <= at[1] + 1, `Sampler, Jouer : ● visible (${at.map(Math.round).join(' ≤ ')})`);
    await p.setViewportSize(COUCHE);
    await shot(p, 'couche-sampler-jouer');
    ok((await fits(p, '.ph-rec')).out === 0, '… couché aussi');
  };

  const guitare = async () => {
    const p = await open('guitar', 'motifs', 'guitar');
    await p.click('[data-act="tab"][data-tab="jouer"]');
    await p.setViewportSize(COUCHE);
    await shot(p, 'couche-guitare-jouer');
    const f = await fits(p, '.ph-kp, .ph-rec, .ph-set');
    ok(seen(f), `Guitariste, Jouer couché : tout visible ${JSON.stringify(f)}`);
  };

  await Promise.all([batterie(), pas(), basse(), guitare(), sampler()].map((x) => x.catch((e) => ok(false, e.message))));
  ok(!errs.length, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
