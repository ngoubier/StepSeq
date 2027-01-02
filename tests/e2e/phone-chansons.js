/*
 * Téléphone : « Mes chansons » (js/phonelist.js) :
 *   node tests/e2e/phone-chansons.js [dossier-captures]
 *  1. date, durée et tonalité de chaque chanson, groupes par date, rien ne dépasse ;
 *  2. Récentes ▾ → A – Z, retenu après un rechargement ; toucher à côté ferme le menu ;
 *  3. Chercher : titre sans accent ou tonalité, lettres en ambre, nombre ; la barre du bas suit la chanson trouvée ;
 *     écouter puis modifier depuis la recherche, et y revenir ; ✕ et le bouton Retour du téléphone la ferment ;
 *  4. une seule chanson : ni tri ni loupe.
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

const DAY = 86400000;
(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  /** L'accueil avec ces chansons : [titre, jours, tempo, tonique, mode, à finir]. */
  const open = async (songs) => {
    const p = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errs.push(e.message));
    await p.clock.setFixedTime(new Date(2026, 11, 22, 22, 30)); // un mardi
    await p.goto(`http://localhost:${server.address().port}/telephone.html`);
    await p.waitForSelector('[data-act="new"]');
    await p.evaluate(async ([l, day]) => {
      const P = SS.phoneSong;
      const real = Date.now;
      const t0 = real();
      for (const [title, days, tempo, tonic, mode, todo] of [...l].reverse()) {
        const r = P.fresh();
        Object.assign(r, { tempo, tonic, mode });
        const proj = P.pack(r, { id: SS.uid(), title });
        if (todo) proj.phoneTodo = todo;
        Date.now = () => t0 - days * day;
        await SS.store.put(proj, SS.serialize(proj));
      }
      Date.now = real;
    }, [songs, DAY]);
    await p.reload();
    await p.waitForSelector('.ph-song');
    return p;
  };
  const shot = async (p, n) => SHOTS && (await p.waitForTimeout(250), p.screenshot({ path: path.join(SHOTS, `${n}.png`) }));
  const titles = (p) => p.$$eval('#phBody .ph-song .t', (l) => l.map((x) => x.textContent));
  const text = (p, q) => p.$eval(q, (x) => x.textContent);

  const liste = async () => {
    const p = await open([
      ['Lune pâle', 0.01, 124, 9, 'minor'], ['Rive vibrante', 0.2, 100, 0, 'major', 'scenes'], ['Nuit de verre', 1, 118, 2, 'minor'],
      ['Ciel d’ambre au-dessus de la très longue route du nord', 3, 92, 5, 'major'], ['Route claire', 8, 128, 4, 'minor'], ['Lune rousse', 12, 105, 7, 'major'],
      ['Été', 40, 84, 10, 'major'], ['Clair de lune', 420, 90, 1, 'minor'],
    ]);
    const g = await p.$$eval('.ph-grp', (l) => l.map((x) => x.textContent));
    ok(g.join() === 'Aujourd’hui,Cette semaine,En décembre,En novembre,En octobre 2025', `groupes : ${g.join(', ')}`);
    const w = await p.$$eval('.ph-when', (l) => l.map((x) => [x.firstChild.textContent, x.querySelector('i').textContent]));
    ok(w[0][0] === '22:15' && w[2][0] === 'hier' && w[3][0] === 'samedi' && w[4][0] === '14 déc.' && w[7][0] === 'oct. 2025', `dates : ${w.map((x) => x[0]).join(', ')}`);
    const sec = await p.evaluate(() => SS.phoneSong.seconds({ ...SS.phoneSong.fresh(), tempo: 124 }));
    const [m, s] = w[0][1].split(':').map(Number);
    ok(Math.abs(m * 60 + s - sec) <= 1, `durée : ${w[0][1]} (${sec} s)`);
    ok((await text(p, '.ph-song .m')) === '124 BPM · La mineur' && (await text(p, '.ph-songhd small')) === '8', 'tempo, tonalité, nombre de chansons');
    const over = await p.evaluate(() => [...document.querySelectorAll('.ph-song')].filter((x) => x.scrollWidth > x.clientWidth || x.lastElementChild.getBoundingClientRect().right > x.getBoundingClientRect().right).length + (document.documentElement.scrollWidth > innerWidth ? 1 : 0));
    ok(over === 0 && (await p.isVisible('.ph-todo')), 'rien ne dépasse, même un long titre ou « À finir »');
    await p.$eval('#phBody', (x) => (x.scrollTop = 280));
    await shot(p, '1-mes-chansons');

    await p.click('[data-act="sortmenu"]');
    await shot(p, '2-tri');
    ok(await p.isVisible('.ph-sortmenu'), 'Récentes ▾ ouvre le choix');
    await p.click('.ph-songhd b');
    ok(!(await p.isVisible('.ph-sortmenu')), '… toucher à côté le ferme');
    await p.click('[data-act="sortmenu"]');
    await p.click('[data-act="sortby"][data-k="az"]');
    await p.reload();
    await p.waitForSelector('.ph-song');
    const az = await titles(p);
    ok(az.slice(0, 5).map((t) => t.slice(0, 9)).join() === 'Ciel d’am,Clair de ,Été,Lune pâle,Lune rous', `A – Z, retenu : ${az.map((t) => t.slice(0, 9)).join(', ')}`);
    ok(!(await p.$('.ph-grp')), '… sans groupes par date');

    await p.click('[data-act="find"]');
    ok(await p.evaluate(() => document.activeElement.id === 'phFind'), 'Chercher : le champ est prêt, le clavier s’ouvre');
    await p.fill('#phFind', 'LUNE');
    ok((await titles(p)).join() === 'Lune pâle,Lune rousse,Clair de lune' && (await text(p, '#phFindN')) === '3 chansons sur 8', `« LUNE » : ${await text(p, '#phFindN')}`);
    ok((await p.$$eval('mark', (l) => l.map((x) => x.textContent))).join() === 'Lune,Lune,lune', 'les lettres trouvées sont en ambre');
    await shot(p, '3-chercher');
    await p.fill('#phFind', 'fa maj');
    const fa = await p.evaluate(() => document.querySelector('#phFoot [data-act="play"]').dataset.id === document.querySelector('.ph-song.on').dataset.id);
    ok((await titles(p)).length === 1 && (await text(p, '.m mark')) === 'Fa maj' && fa, 'une tonalité ; la barre du bas agit sur la chanson trouvée');
    await p.fill('#phFind', 'zzz');
    ok((await text(p, '#phFindN')) === 'Aucune chanson sur 8' && !(await p.$('#phFoot [data-act="play"]')), 'rien : « Aucune chanson sur 8 », pas de barre du bas');
    await p.fill('#phFind', 'ete');
    await p.click('#phFoot [data-act="edit"]');
    await p.waitForFunction(() => location.hash === '#parties');
    await p.goBack();
    await p.waitForSelector('#phFind');
    ok((await p.inputValue('#phFind')) === 'ete' && (await titles(p)).join() === 'Été', 'Modifier puis ‹ : la recherche est encore là');
    await p.goBack();
    await p.waitForSelector('.ph-new');
    ok((await text(p, '.ph-song.on .t')) === 'Été' && (await titles(p)).length === 8, 'Retour du téléphone : l’accueil, la chanson trouvée reste choisie');
    await p.click('[data-act="find"]');
    await p.click('[data-act="findno"]');
    await p.waitForSelector('.ph-new');
    ok(!(await p.$('#phFind')), '✕ ferme la recherche');
  };
  const seule = async () => {
    const p = await open([['Seule', 0, 100, 0, 'major']]);
    ok(!(await p.$('[data-act="find"]')) && !(await p.$('[data-act="sortmenu"]')), 'une seule chanson : ni tri ni loupe');
  };
  await Promise.all([liste(), seule()]);
  ok(!errs.length, 'aucune erreur de page' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
