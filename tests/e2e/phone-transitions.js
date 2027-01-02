/*
 * Téléphone : les transitions entre les scènes (js/phonetrans.js, js/phonetransui.js) :
 *   node tests/e2e/phone-transitions.js [dossier-captures]
 *  1. onglet Song : un niveau règle toute la chanson, chaque pastille dit sa transition ; une seule changée à la main,
 *     plus aucun niveau allumé ; ↶ revient ; une scène glissée garde sa transition ;
 *  2. la feuille : ▶ joue le passage en boucle, une autre transition prend le relais sans couper ; Terminé l'arrête ;
 *  3. ligne ▶ : une scène ×3 dont la fin porte une transition garde un seul bloc, et on part de la bonne scène ;
 *  4. la chanson enregistrée a ses transitions, et rouverte elle les montre ;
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
  const pills = (p) => p.$$eval('.ph-trj', (l) => l.map((x) => x.getAttribute('aria-label').split(' : ')[1]).join(', '));
  const lit = (p) => p.$$eval('.ph-trlv .on', (l) => l.map((x) => x.textContent).join());
  const big = (p, q) => p.$$eval(q, (l) => l.every((x) => x.getBoundingClientRect().height >= 43 && x.scrollWidth <= x.clientWidth + 1));

  const song = async () => {
    const p = await open(390, 844);
    ok((await pills(p)) === 'Aucune, Aucune, Aucune, Aucune, Aucune' && (await lit(p)) === 'Aucune', 'au départ : aucune transition');
    await shot(p, '1-aucune');
    await act(p, 'trlv', '[data-lv="2"]');
    ok((await pills(p)) === 'Douce, Montée, Douce, Montée, Douce' && (await lit(p)) === 'Normales', 'Normales : montée vers le refrain, douce ailleurs');
    await shot(p, '2-normales');
    await act(p, 'tr', '[data-i="1"]');
    await act(p, 'trset', '[data-k="boom"]');
    await act(p, 'sheetno');
    ok((await pills(p)) === 'Douce, Explosion, Douce, Montée, Douce' && (await lit(p)) === '', 'un seul passage changé : les autres restent, plus de niveau allumé');
    // le Refrain glissé en dernier : son Explosion le suit
    const grip = await (await p.$('[data-grip="2"]')).boundingBox();
    const last = await (await p.$('.ph-sc[data-i="5"]')).boundingBox();
    await p.mouse.move(grip.x + 10, grip.y + 10);
    await p.mouse.down();
    await p.mouse.move(grip.x + 10, grip.y + 80, { steps: 4 });
    const left = await p.$$eval('.ph-trj', (l) => l.length);
    await p.mouse.move(grip.x + 10, last.y + last.height + 20, { steps: 6 });
    await p.mouse.up();
    await p.waitForSelector('.ph-trj');
    const moved = await pills(p);
    ok(left === 0 && moved.endsWith('Explosion'), `scène glissée : sa transition la suit (${moved})`);
    await act(p, 'undo');
    await p.waitForTimeout(450);
    await act(p, 'undo');
    ok((await pills(p)) === 'Douce, Montée, Douce, Montée, Douce', '↶ rend la transition d’avant');
    await p.waitForTimeout(1500);
    const saved = await p.evaluate(async () => {
      const list = await SS.store.list();
      const d = JSON.parse(await SS.store.get(list[0].id));
      return { trans: d.phone.trans, names: d.scenes.map((x) => x.name), fx: d.tracks.map((t) => t.name).includes('Effets') };
    });
    ok(saved.trans && saved.trans.lv === 2 && saved.fx && saved.names.join() === 'Intro (douce),Couplet (montée),Refrain (douce),Fin', `enregistrée avec la chanson : ${saved.names.join(', ')}`);
    await p.goto(p.url().split('#')[0]);
    await p.waitForSelector('.ph-song');
    await p.click('.ph-song');
    await act(p, 'edit');
    await act(p, 'step', '[data-v="scenes"]');
    ok((await lit(p)) === 'Normales', 'rouverte : le niveau est toujours là');
    await p.context().close();
  };

  const sheet = async () => {
    const p = await open(390, 844);
    await act(p, 'trlv', '[data-lv="2"]');
    await act(p, 'tr', '[data-i="1"]');
    ok((await p.textContent('.ph-trsheet h3')).startsWith('Couplet → Refrain') && (await p.$eval('.ph-trg .on', (x) => x.dataset.k)) === 'rise', 'la feuille du passage, sa transition cochée');
    await p.evaluate(() => {
      const go = SS.preListen.render;
      window.__passes = [];
      SS.preListen.render = (proj, mode, ...a) => {
        window.__passes.push([mode, proj.scenes.length, proj.bars]);
        return go(proj, mode, ...a);
      };
    });
    await act(p, 'trplay');
    await p.waitForFunction(() => !document.querySelector('.ph-trbar i').hidden && parseFloat(document.querySelector('.ph-trbar i').style.left) > 3);
    ok(JSON.stringify(await p.evaluate(() => window.__passes)) === '[["scene",1,6]]', '▶ : 4 mesures de Couplet et 2 de Refrain, en boucle');
    await act(p, 'trset', '[data-k="risecut"]');
    const mid = await p.evaluate(() => ({ off: document.querySelector('.ph-trbar i').hidden, msg: document.querySelector('.ph-trbar small').textContent }));
    ok(!mid.off && /arrive/.test(mid.msg), `une autre transition : la musique continue (« ${mid.msg} »)`);
    await p.waitForFunction(() => document.querySelector('.ph-trbar small').textContent === '');
    const after = await p.evaluate(() => ({ n: window.__passes.length, off: document.querySelector('.ph-trbar i').hidden }));
    ok(after.n === 2 && !after.off, `… puis le nouveau son prend le relais (${JSON.stringify(after)})`);
    await shot(p, '3-passage');
    await act(p, 'sheetno');
    ok((await p.$('.ph-veil')) === null && (await p.getAttribute('[data-act="draft"]', 'aria-label')) === 'Écouter la chanson', 'Terminé : la feuille se ferme, l’écoute s’arrête');
    ok((await pills(p)).split(', ')[1] === 'Montée + coupure', 'le choix est gardé');
    await shot(p, '4-garde');
    await p.context().close();
  };

  const line = async () => {
    const p = await open(390, 844);
    await act(p, 'trlv', '[data-lv="3"]');
    await act(p, 'scsel', '[data-i="1"]');
    await act(p, 'rep', '[data-d="1"]');
    await act(p, 'rep', '[data-d="1"]');
    await act(p, 'scsel', '[data-i="1"]');
    await p.waitForSelector('.ph-pl');
    ok((await p.$$('.ph-pl [data-act="from"]')).length === 6, 'ligne ▶ : toujours un bloc par scène');
    await act(p, 'from', '[data-i="2"]');
    await p.waitForFunction(() => document.querySelector('.ph-pl [data-act="from"].on') && !document.querySelector('.ph-head').hidden);
    const on = await p.$$eval('.ph-pl [data-act="from"]', (l) => l.findIndex((x) => x.classList.contains('on')));
    ok(on === 2, 'partir du Refrain : c’est lui qui joue, même après un Couplet ×3');
    await p.context().close();
  };

  const small = async () => {
    const p = await open(360, 640);
    await act(p, 'trlv', '[data-lv="3"]');
    ok(await big(p, '.ph-trlv button'), '360 × 640 : les niveaux tiennent, 44 px');
    await act(p, 'tr', '[data-i="1"]');
    const s = await p.$eval('.ph-sheet', (x) => ({ fit: x.scrollHeight <= x.clientHeight + 1, top: x.getBoundingClientRect().top }));
    ok(s.fit && s.top >= 0 && (await big(p, '.ph-trsheet button:not(.help-tip)')), '360 × 640 : la feuille tient, boutons de 44 px');
    await shot(p, '5-petit-ecran');
    await p.context().close();
  };

  await Promise.all([song(), sheet(), line(), small()]);
  ok(!errs.length, 'aucune erreur JavaScript ' + errs.join(' | '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
