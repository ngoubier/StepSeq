/*
 * Looper : Nappe et Guitare jouent des accords de la tonalité (telephone.html, bouton « Looper » de l'accueil) :
 *   node tests/e2e/looper-accords.js [dossier-captures]
 * 1. Onglet Guitare : 16 pads d'accords de La mineur (Am B° C Dm en bas), hauteur « La2 ».
 * 2. ⚙ : la fenêtre des réglages ; Accords du haut sus4, Étouffé, Croches ; − / ＋ change la hauteur.
 * 3. Une couche de Guitare au doigt (rythme en croches) : un événement par croche, toutes les notes de l'accord,
 *    notes étouffées ; strum (sd.expr) sur la piste.
 * 4. Nappe en « Jusqu'au suivant » : l'accord tient après le doigt levé, le pad suivant le remplace.
 * 5. Changer la tonalité (à l'arrêt) transpose la couche de Guitare.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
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
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => {
      delete Navigator.prototype.requestMIDIAccess;
      localStorage.setItem('stepseq.looper', JSON.stringify({ len: 1, count: false, click: false, quant: true }));
    });
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.waitForSelector('[data-act="looper"]');
    await page.click('[data-act="looper"]');
    await page.waitForSelector('.lp-dialog[open]');

    // 1. onglet Guitare
    await page.tap('#lpTabs button[data-s="guitar"]');
    const s1 = await page.evaluate(() => ({
      tabs: [...document.querySelectorAll('#lpTabs button')].map((x) => x.textContent.trim()),
      pads: [...document.querySelectorAll('.lp-pad')].map((x) => x.firstChild.textContent),
      low: document.querySelector('#lpLow').textContent,
      ch: !document.querySelector('#lpCh').hidden,
      kb: !document.querySelector('#lpKb').hidden,
    }));
    ok(s1.tabs.join(',') === 'Batterie,Basse,Clavier,Nappe,Guitare,Micro', `6 instruments : ${s1.tabs.join(', ')}`);
    ok(s1.pads.length === 16 && s1.pads.slice(12).join(' ') === 'Am B° C Dm' && s1.pads[4] === 'Am7', `pads d'accords : ${s1.pads.join(' ')}`);
    ok(s1.ch && !s1.kb && s1.low === 'La2', `réglages des accords sous les onglets, hauteur ${s1.low}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-guitare.png') });

    // 2. ⚙
    await page.tap('#lpChSet');
    await page.waitForSelector('#lpChPop:not([hidden])');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-guitare-reglages.png') });
    await page.tap('#lpChPop button[data-c="color"][data-v="sus4"]');
    await page.tap('#lpChPop button[data-c="mute"][data-v="1"]');
    await page.tap('#lpChPop button[data-c="rate"][data-v="2"]');
    await page.tap('#lpChPop button[data-c="inv"][data-v="1"]');
    const s2 = await page.evaluate(() => ({ a: SS.looperPanel.state().accords, low: document.querySelector('#lpLow').textContent, p4: document.querySelectorAll('.lp-pad')[4].firstChild.textContent }));
    ok(s2.a.color === 'sus4' && s2.a.mute && s2.a.rate === 2 && s2.a.inv === 1 && s2.low === 'Do3' && s2.p4 === 'Asus4', `réglages : ${JSON.stringify({ ...s2.a, pads: undefined })}, hauteur ${s2.low}, ${s2.p4}`);
    await page.tap('#lpChPop button[data-c="inv"][data-v="-1"]');
    await page.tap('.lp-top h2'); // toucher ailleurs ferme la fenêtre
    ok(await page.evaluate(() => document.querySelector('#lpChPop').hidden), 'toucher ailleurs ferme les réglages');

    // 3. une couche de Guitare au doigt, rythme en croches : le pad tenu 1 temps et demi
    await page.tap('#lpBig');
    await page.waitForFunction(() => SS.looperPanel.state().mode === 'rec', null, { timeout: 5000 }).catch(() => {});
    await page.waitForFunction(() => SS.audio.stepAt(SS.audio.heardTime()) >= 0.2, null, { timeout: 5000 }).catch(() => {});
    const pad = await page.$('.lp-pad[data-i="12"]');
    const r = await pad.boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
    await page.waitForFunction(() => SS.audio.stepAt(SS.audio.heardTime()) >= 7.5, null, { timeout: 5000 }).catch(() => {});
    await page.mouse.up();
    await page.waitForFunction(() => SS.looperPanel.state().couches.length === 1, null, { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(300);
    const s3 = await page.evaluate(() => {
      const st = SS.looperPanel.state();
      const t = SS.looperPanel.tracksOf('Guitare 1')[0];
      return { st, evs: t ? t.events.map((e) => ({ step: e.step, len: e.len, notes: e.notes, art: e.art })) : null, sd: t ? t.sd : null, vol: t ? t.volume : null };
    });
    ok(s3.st.couches.length === 1 && s3.st.couches[0].nom === 'Guitare 1', `couche « Guitare 1 » : ${JSON.stringify(s3.st.couches)}`);
    if (s3.evs) {
      const steps = s3.evs.map((e) => e.step);
      ok(s3.evs.length >= 3 && steps.every((x) => x % 2 === 0), `regratté en croches : pas ${steps.join(', ')}`);
      ok(s3.evs.every((e) => e.notes.join(',') === '45,57,60,64' && e.art === 'mute'), `accord de La m complet, étouffé : ${JSON.stringify(s3.evs[0])}`);
      ok(s3.sd && s3.sd.expr === 'natural' && s3.vol === 0.8, `piste grattée (sd ${JSON.stringify(s3.sd)}), volume ${s3.vol}`);
    } else ok(false, 'piste « Guitare 1 » introuvable');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-guitare-couche.png') });
    await page.tap('#lpStop');

    // 4. Nappe « Jusqu'au suivant »
    await page.tap('#lpTabs button[data-s="pad"]');
    await page.evaluate(() => SS.looperPanel.setChords({ latch: true }));
    const held = () => page.evaluate(() => [...document.querySelectorAll('.lp-pad.hit')].map((x) => x.dataset.i));
    await page.tap('.lp-pad[data-i="12"]');
    await page.waitForTimeout(250);
    const h1 = await held();
    await page.tap('.lp-pad[data-i="15"]');
    await page.waitForTimeout(250);
    const h2 = await held();
    await page.tap('.lp-pad[data-i="15"]');
    await page.waitForTimeout(250);
    const h3 = await held();
    ok(h1.join() === '12' && h2.join() === '15' && h3.length === 0, `tenue jusqu'au suivant : ${h1} puis ${h2}, le même pad l'arrête (${h3.length})`);
    if (SHOTS) {
      await page.tap('.lp-pad[data-i="5"]');
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(SHOTS, 'looper-pads.png') });
      await page.tap('.lp-pad[data-i="5"]');
    }

    // 5. tonalité : la couche de Guitare suit
    await page.evaluate(() => SS.looperPanel.setKey({ tonic: 'C', mode: 'major' }));
    const s5 = await page.evaluate(() => {
      const t = SS.looperPanel.tracksOf('Guitare 1')[0];
      return { notes: t ? t.events[0].notes : null, pads: [...document.querySelectorAll('.lp-pad')].slice(12).map((x) => x.firstChild.textContent) };
    });
    ok(s5.pads.join(' ') === 'C Dm Em F', `pads en Do majeur : ${s5.pads.join(' ')}`);
    if (s5.notes) ok(s5.notes.join(',') === '48,60,64,67', `couche transposée : ${s5.notes}`);
    ok(errs.length === 0, `aucune erreur de page ${errs.join(' | ')}`);
  } finally {
    await b.close();
    server.close();
  }
})();
