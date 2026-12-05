/*
 * Sampler sur le téléphone (telephone.html, js/phone.js) : node tests/e2e/phone-sampler.js [dossier-captures]
 * Ajouter le Sampler (un seul), sa boucle ★ transposée, Mes sons et le micro (faux micro de Chromium, 1 mesure au
 * tempo), les jeux par scène, Jouer (pads d'effets joués en direct sur l'écoute sans le Sampler, tranches), Pas par
 * pad, Rattraper (Sampler et Batterie).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg' };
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

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, permissions: ['microphone'] });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const shot = (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });
  const steps = () => page.evaluate(() => window.__steps || 0);
  /** Un doigt posé puis levé sur un pad (pointerdown / pointerup). */
  const tap = async (sel, ms = 60) => {
    const box = await page.locator(sel).first().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await wait(ms);
    await page.mouse.up();
  };
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  await page.evaluate(() => {
    window.__steps = 0;
    const f = SS.sampler.step;
    SS.sampler.step = (o) => (window.__steps++, f(o));
  });
  await page.click('[data-act="new"]');
  await page.click('[data-act="style"][data-id="dance"]');
  await page.click('#phFoot [data-act="next"]'); // tempo → musiciens

  // 1. Ajouter le Sampler
  await page.click('[data-act="madd"]');
  ok(await page.isVisible('[data-act="maddk"][data-k="sampler"]'), 'la tuile Sampler est proposée');
  await shot('s1-ajouter.png');
  await page.click('[data-act="maddk"][data-k="sampler"]');
  const row = await page.textContent('.ph-mus:last-of-type');
  ok(/Sampler/.test(row) && /piano house/.test(row), 'Sampler ajouté, boucle ★ du style : ' + row.replace(/\s+/g, ' ').trim());
  await page.click('[data-act="madd"]');
  ok(await page.isDisabled('[data-act="maddk"][data-k="sampler"]'), 'un seul Sampler');
  await page.click('[data-act="sheetno"]');

  // 2. Feuille des sons, Mes sons, micro (1 mesure au tempo)
  await page.click('[data-act="snd"][data-id="sampler"]');
  const chips = await page.$$eval('.ph-sndsheet .ph-chip', (l) => l.map((x) => x.textContent));
  ok(/★ Style/.test(chips[0]) && /Mes sons/.test(chips[1]), `familles : ★ Style, Mes sons, … (${chips.length})`);
  await shot('s2-son.png');
  await page.click('.ph-sndsheet .ph-chip:nth-child(2)');
  ok(await page.isVisible('[data-act="mic"]'), 'Mes sons : Enregistrer au micro…');
  await page.click('[data-act="mic"]');
  await page.click('[data-act="micbars"][data-n="1"]');
  await page.click('[data-act="micgo"]');
  await wait(2600);
  await shot('s6-micro.png');
  await page.waitForSelector('[data-act="micok"]:not([disabled])', { timeout: 15000 }).catch(() => {});
  const st = await page.textContent('#phMicSt');
  ok(/Pris : 1 mesure/.test(st), 'micro : ' + st);
  // réécouter la prise avant de la garder : ▶, forme d'onde, en boucle d'office, le curseur avance
  ok(await page.isVisible('.ph-mictake [data-act="micplay"]') && (await page.getAttribute('[data-act="micloop"]', 'aria-pressed')) === 'true', 'prise : ▶ et 🔁 allumé');
  await page.click('[data-act="micplay"]');
  await page.waitForSelector('.ph-mictake.go', { timeout: 5000 }).catch(() => {});
  await wait(2500); // plus d'une mesure à 126 BPM : la boucle a repris
  const hd = await page.$eval('.ph-michead', (e) => e.style.display === 'block' && parseFloat(e.style.left));
  const wave = await page.$eval('.ph-micwave canvas', (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0));
  ok((await page.textContent('[data-act="micplay"]')) === '■' && hd !== false && wave, `écoute en boucle, curseur à ${hd && hd.toFixed(0)} %, forme d'onde dessinée`);
  await shot('s7-micro-ecoute.png');
  await page.click('[data-act="micplay"]');
  ok((await page.textContent('[data-act="micplay"]')) === '▶' && !(await page.$('.ph-mictake.go')), '■ arrête l’écoute');
  await page.click('[data-act="micok"]').catch(() => {});
  const mine = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq-mes-sons') || '[]')[0]);
  ok(!!mine && mine.bars === 1 && Math.abs(mine.dur - (4 * 60) / 126) < 0.02, `Mes sons : 1 mesure de 126 BPM (${mine && mine.dur} s)`);
  ok(/Micro/.test(await page.textContent('.ph-mus:last-of-type')), 'le son pris au micro joue dans le Sampler');
  // retour à la boucle du style
  await page.click('[data-act="snd"][data-id="sampler"]');
  await page.click('.ph-sndsheet .ph-chip:nth-child(1)');
  await page.click('.ph-sndsheet [data-act="sndpick"]');

  // 3. Qui joue quoi et Motifs
  await page.click('#phFoot [data-act="next"]');
  await page.click('#phFoot [data-act="next"]');
  await page.waitForSelector('[data-act="cell"][data-mu="sampler"]');
  const intro = await page.textContent('[data-act="cell"][data-mu="sampler"][data-sc="intro"]');
  ok(/Filtrée/.test(intro), 'Qui joue quoi : Intro « Filtrée »');
  await shot('s0-qui-joue-quoi.png');
  await page.click('[data-act="cell"][data-mu="sampler"][data-sc="chorus"]');
  ok(/Transposée −3/.test(await page.textContent('.ph-smpkey')), 'tonalité : ' + (await page.textContent('.ph-smpkey')));
  const jeux = await page.$$eval('.ph-mo .t', (l) => l.map((x) => x.textContent));
  ok(jeux.includes('Entière'), 'jeux : ' + jeux.join(', '));
  await shot('s3-motifs.png');

  // 4. Jouer : pads d'effets en direct sur l'écoute (la scène tourne sans le Sampler)
  await page.click('[data-act="tab"][data-tab="jouer"]');
  ok((await page.$$('.ph-smppads.fx [data-smp]')).length === 8, 'Jouer en Boucle : 8 pads d’effets');
  await tap('[data-smp="1"]', 200); // un effet tenu lance la scène
  await page.waitForFunction(() => window.__steps > 16, null, { timeout: 90000 }).catch(() => {});
  ok((await steps()) > 16, `la boucle joue en direct sur l’écoute (${await steps()} pas)`);
  const box = await page.locator('[data-smp="1"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await wait(500);
  const held = await page.evaluate(() => {
    const t = [...SS.phoneSong.build ? [] : []];
    void t;
    return document.querySelectorAll('[data-smp].hit').length;
  });
  ok(held === 1, 'pad tenu : allumé');
  await shot('s4-jouer-effets.png');
  await page.mouse.up();
  await wait(300);
  ok(!(await page.isDisabled('#phCatch')), 'Rattraper s’allume après un effet joué sans ●');
  await page.click('#phCatch');
  await wait(200);
  ok(/Rattrapé/.test((await page.textContent('.ph-toast').catch(() => '')) || ''), 'effet rattrapé');

  // 5. Tranches + Rattraper
  await page.click('[data-act="smpmode"][data-m="tranches"]');
  ok((await page.$$('.ph-smppads.tr [data-smp]')).length === 16, 'Tranches : 16 pads');
  await page.waitForFunction(() => document.querySelector('#phFoot') && /■/.test(document.querySelector('#phFoot').textContent), null, { timeout: 60000 }).catch(() => {});
  await wait(3000);
  for (const n of [36, 38, 40, 41]) {
    await tap(`[data-smp="${n}"]`);
    await wait(250);
  }
  ok(!(await page.isDisabled('#phCatch')), 'Rattraper allumé après 4 tranches');
  await page.click('#phCatch');
  await wait(200);
  const toast = (await page.textContent('.ph-toast').catch(() => '')) || '';
  ok(/Rattrapé : 4 notes/.test(toast), 'Tranches : ' + toast.trim());
  await shot('s5-tranches-rattraper.png');

  // 6. Pas : un pad, un pas
  await page.click('[data-act="tab"][data-tab="pas"]');
  await page.click('[data-act="smppad"][data-n="37"]');
  await page.click('[data-act="smppas"][data-i="2"]');
  ok(await page.isVisible('[data-act="smppas"][data-i="2"].on'), 'Pas : tranche 2 posée sur le pas 3');
  await shot('s7-pas.png');

  // 7. Rattraper à la Batterie
  await page.goBack();
  await page.click('[data-act="cell"][data-mu="drums"][data-sc="verse"]');
  await page.click('[data-act="tab"][data-tab="jouer"]');
  await page.click('[data-act="loop"]').catch(() => {});
  await page.waitForFunction(() => document.querySelector('#phFoot') && /■/.test(document.querySelector('#phFoot').textContent), null, { timeout: 60000 }).catch(() => {});
  await wait(3000);
  for (let i = 0; i < 3; i++) {
    await tap('.ph-pads [data-pad="K"]');
    await wait(300);
  }
  const lit = !(await page.isDisabled('#phCatch'));
  ok(lit, 'Batterie : Rattraper allumé');
  if (lit) await page.click('#phCatch');
  ok(errs.length === 0, 'pas d’erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
