/*
 * Téléphone : la tonalité d'une scène (js/phonemod.js, js/phonemodui.js) :
 *   node tests/e2e/phone-tonalite-scene.js [dossier-captures]
 *  1. onglet Song : scène choisie › Tonalité ; 1 ton plus haut jusqu'à la fin : pastilles, vrais accords, A7 à la fin du
 *     Couplet ; la portée change (cette fois, chaque Refrain) ; ↶ revient ;
 *  2. Autre… : les douze notes et les quatre modes ; la première scène n'a rien à préparer ;
 *  3. ▶ joue le passage en boucle, un autre choix prend le relais sans couper ; Terminé l'arrête ;
 *  4. la chanson enregistrée a ses tonalités, et rouverte elle les montre ; la chanson entière part de la bonne scène ;
 *  5. tout tient en 360 × 640.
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
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  const act = (p, a, more = '') => p.click(`[data-act="${a}"]${more}`);
  const open = async (w, h) => {
    const cx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const p = await cx.newPage();
    p.setDefaultTimeout(40000);
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://localhost:${server.address().port}/telephone.html`);
    await p.waitForSelector('[data-act="new"]');
    await act(p, 'new');
    await act(p, 'style');
    await act(p, 'step', '[data-v="scenes"]');
    await p.waitForSelector('.ph-trlv');
    return p;
  };
  const shot = async (p, n) => {
    if (!SHOTS) return;
    await p.waitForTimeout(250);
    await p.screenshot({ path: path.join(SHOTS, `${n}.png`) });
  };
  const sheet = async (p, i) => {
    await act(p, 'scsel', `[data-i="${i}"]`);
    await act(p, 'kopen');
    await p.waitForSelector('.ph-ksheet');
  };
  const keys = (p) => p.$$eval('.ph-sc', (l) => l.map((x) => (x.querySelector('.ph-sckey') || { textContent: '·' }).textContent).join(' '));
  const chords = (p, i) => p.$eval(`.ph-sc[data-i="${i}"] .ch`, (x) => x.textContent);
  const lit = (p, q) => p.$$eval(`${q}.on`, (l) => l.map((x) => x.querySelector('b') ? x.querySelector('b').textContent : x.textContent).join());
  const big = (p, q) => p.$$eval(q, (l) => l.filter((x) => x.offsetParent).every((x) => x.getBoundingClientRect().height >= 43 && x.scrollWidth <= x.clientWidth + 1));

  const song = async () => {
    const p = await open(390, 844);
    await act(p, 'scsel', '[data-i="4"]');
    await shot(p, '1-bouton');
    await act(p, 'scsel', '[data-i="4"]');
    await sheet(p, 4);
    ok((await lit(p, '.ph-trg button')) === 'Comme la chanson' && (await lit(p, '[data-act="kscope"]')) === 'Jusqu’à la fin' && (await p.$eval('.ph-kprep', (x) => x.disabled)), 'au départ : comme la chanson, rien à préparer');
    await act(p, 'kset', '[data-k="ton"]');
    ok((await p.textContent('.ph-kprep small')) === 'A7 juste avant' && (await p.getAttribute('.ph-kprep', 'aria-checked')) === 'true', '1 ton plus haut : préparé par A7');
    ok((await p.$$eval('.ph-trbar b > small', (l) => l.map((x) => x.textContent).join())) === 'Do majeur,Ré majeur', 'la barre dit les deux tonalités');
    await act(p, 'sheetno');
    ok((await keys(p)) === '· · · · ↗ Ré majeur ↗ Ré majeur' && (await chords(p, 4)) === 'G · D · A · Bm' && (await chords(p, 3)) === 'C · G · Am · F · A7', `le dernier Refrain et la Fin montent (${await chords(p, 4)})`);
    await shot(p, '3-liste');
    ok(await p.$$eval('.ph-sc', (l) => l.every((x) => x.offsetHeight === l[0].offsetHeight)), 'la pastille tient dans la ligne : toutes les scènes ont la même hauteur');
    await sheet(p, 4);
    ok((await lit(p, '.ph-trg button')) === '1 ton plus haut' && (await lit(p, '[data-act="kscope"]')) === 'Jusqu’à la fin', 'rouverte : le choix et la portée sont cochés');
    await act(p, 'kprep');
    await act(p, 'kscope', '[data-s="all"]');
    await act(p, 'sheetno');
    ok((await keys(p)) === '· · ↗ Ré majeur · ↗ Ré majeur ·' && (await chords(p, 3)) === 'C · G · Am · F', 'chaque Refrain, sans préparer : la Fin revient');
    await p.waitForTimeout(1500);
    const saved = await p.evaluate(async () => {
      const list = await SS.store.list();
      const d = JSON.parse(await SS.store.get(list[0].id));
      return { keys: d.phone.keys, names: d.scenes.map((x) => x.name).join() };
    });
    ok(saved.keys && saved.keys.filter(Boolean).length === 2 && saved.names === 'Intro,Couplet,Refrain (Ré majeur),Fin', `enregistrée avec la chanson : ${saved.names}`);
    await act(p, 'undo');
    ok((await keys(p)) !== '· · ↗ Ré majeur · ↗ Ré majeur ·', '↶ revient en arrière');
    await act(p, 'redo').catch(() => {});
    await p.goto(p.url().split('#')[0]);
    await p.waitForSelector('.ph-song');
    await p.click('.ph-song');
    await act(p, 'edit');
    await act(p, 'step', '[data-v="scenes"]');
    ok(/Ré majeur/.test(await keys(p)), `rouverte : ${await keys(p)}`);
    await p.context().close();
  };

  const other = async () => {
    const p = await open(390, 844);
    await sheet(p, 2);
    ok((await lit(p, '[data-act="kscope"]')) === 'Cette fois', 'le premier Refrain : cette fois');
    await act(p, 'kset', '[data-k="other"]');
    await act(p, 'knote', '[data-pc="9"]');
    await act(p, 'kmode', '[data-m="dorian"]');
    ok((await p.textContent('.ph-kother .ph-keych b')) === 'D · Am · Em · D', `Autre… : La dorien (${await p.textContent('.ph-kother .ph-keych b')})`);
    await shot(p, '4-autre');
    await act(p, 'kback');
    ok((await p.textContent('.ph-trg .on small')) === 'La dorien', 'Choisir : la tuile Autre… dit La dorien');
    await act(p, 'kset', '[data-k="rel"]');
    await act(p, 'sheetno');
    ok((await keys(p)) === '· · La mineur · · ·' && (await chords(p, 2)) === 'Dm · Am · Em · F', 'Relatif : La mineur, les mêmes accords dans ce mode');
    await sheet(p, 0);
    await act(p, 'kset', '[data-k="demi"]');
    ok((await p.$eval('.ph-kprep', (x) => x.disabled)) && (await p.$$('.ph-trbar b')).length === 1, 'l’Intro : rien avant elle, rien à préparer');
    await act(p, 'sheetno');
    // une autre tonalité pour la chanson : les scènes suivent
    await act(p, 'step', '[data-v="tempo"]');
    await act(p, 'tonic', '[data-pc="2"]');
    await act(p, 'step', '[data-v="scenes"]');
    ok((await keys(p)) === '↗ Mi♭ majeur · Si mineur · · ·', `chanson transposée : ${await keys(p)}`);
    await p.context().close();
  };

  const listen = async () => {
    const p = await open(390, 844);
    await sheet(p, 4);
    await p.evaluate(() => {
      const go = SS.preListen.render;
      window.__passes = [];
      SS.preListen.render = (proj, mode, ...a) => {
        window.__passes.push([mode, proj.scenes.length, proj.bars]);
        return go(proj, mode, ...a);
      };
    });
    await act(p, 'kset', '[data-k="ton"]');
    await act(p, 'trplay');
    await p.waitForFunction(() => !document.querySelector('.ph-trbar > i').hidden && parseFloat(document.querySelector('.ph-trbar > i').style.left) > 3);
    ok(JSON.stringify(await p.evaluate(() => window.__passes)) === '[["scene",1,6]]', '▶ : 2 mesures de Couplet et 4 de Refrain, en boucle');
    await shot(p, '2-feuille');
    await act(p, 'kset', '[data-k="rel"]');
    const mid = await p.evaluate(() => ({ off: document.querySelector('.ph-trbar > i').hidden, msg: document.querySelector('.ph-trbar > small').textContent }));
    ok(!mid.off && /arrive/.test(mid.msg), `un autre choix : la musique continue (« ${mid.msg} »)`);
    await p.waitForFunction(() => document.querySelector('.ph-trbar > small').textContent === '');
    ok((await p.evaluate(() => window.__passes.length)) === 2, '… puis le nouveau son prend le relais');
    await act(p, 'sheetno');
    ok((await p.$('.ph-veil')) === null && (await p.getAttribute('[data-act="draft"]', 'aria-label')) === 'Écouter la chanson', 'Terminé : la feuille se ferme, l’écoute s’arrête');
    await act(p, 'from', '[data-i="4"]');
    await p.waitForFunction(() => document.querySelector('.ph-pl [data-act="from"].on') && !document.querySelector('.ph-head').hidden);
    ok((await p.$$eval('.ph-pl [data-act="from"]', (l) => l.findIndex((x) => x.classList.contains('on')))) === 4, 'la chanson part du dernier Refrain');
    await p.context().close();
  };

  const small = async () => {
    const p = await open(360, 640);
    await act(p, 'scsel', '[data-i="4"]');
    const over = await p.$$eval('.ph-scacts3 .ph-act', (l) => l.map((x) => {
      const r = document.createRange();
      r.selectNodeContents(x.lastChild);
      return [x.textContent, Math.round((x.getBoundingClientRect().width - r.getBoundingClientRect().width) * 10) / 10];
    }));
    ok(over.every(([, d]) => d >= 0) && (await big(p, '.ph-scacts3 .ph-act')), `360 × 640 : les six boutons tiennent (${over.map((x) => x[1]).join(', ')})`);
    await act(p, 'kopen');
    await act(p, 'kset', '[data-k="ton"]');
    const fit = () => p.$eval('.ph-sheet', (x) => ({ fit: x.scrollHeight <= x.clientHeight + 1, top: Math.round(x.getBoundingClientRect().top) }));
    const s = await fit();
    ok(s.fit && s.top >= 0 && (await big(p, '.ph-ksheet button:not(.help-tip)')), `360 × 640 : la feuille tient (${JSON.stringify(s)})`);
    await shot(p, '5-petit-ecran');
    await act(p, 'kset', '[data-k="other"]');
    ok((await fit()).fit && (await big(p, '.ph-ksheet button:not(.help-tip):not(.ph-notes button)')), '360 × 640 : Autre… tient');
    await p.context().close();
  };

  await Promise.all([song(), other(), listen(), small()]);
  ok(!errs.length, 'aucune erreur JavaScript ' + errs.join(' | '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
