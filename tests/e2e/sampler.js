/*
 * Échantillonneur, piste Boucle (js/sampler.js, js/samplerui.js) : « Nouvelle piste » › Échantillonneur crée une piste
 * Boucle et ouvre sa fenêtre ; on y choisit un son de départ, son Warp ; la Grille montre sa forme d'onde ; le rendu
 * (export audio) joue la boucle calée sur le tempo de la chanson (Étirer, Platine) ou à sa vitesse (Sans).
 *   node tests/e2e/sampler.js [dossier-captures]
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
const SHOTS = process.argv[2];

// deux scènes de 2 mesures à 120 BPM, la boucle « Batterie rock » est à 112 BPM
const scene = (id, name) => ({ id, name, bars: 2, data: {} });
const PROJECT = { format: 'stepseq', version: 1, title: 'Boucle', tempo: 120, bars: 2, tracks: [], scenes: [scene('s1', 'Couplet'), scene('s2', 'Refrain')], current: 's1', song: [{ scene: 's1', repeat: 1 }, { scene: 's2', repeat: 1 }], playMode: 'song' };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let ok = 0, ko = 0;
  const check = (c, msg) => (c ? (ok++, console.log('OK  ', msg)) : (ko++, console.log('FAIL', msg)));
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript((p) => {
      if (!sessionStorage.getItem('init')) localStorage.setItem('stepseq.autosave', JSON.stringify(p));
      sessionStorage.setItem('init', '1');
      localStorage.setItem('ss.diagMode', '0');
    }, PROJECT);
    page.setDefaultTimeout(15000);
    await page.goto(`http://localhost:${server.address().port}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.SS && SS.ui && SS.catalog && SS.sampler && SS.DEPART);

    // Nouvelle piste › Échantillonneur › Boucle : la fenêtre s'ouvre pour choisir le son
    await page.click('#emptyAdd');
    await page.click('#dlgRoles button[data-v="sampler"]');
    await page.click('#dlgSndList .pl-item:nth-child(1)');
    await page.click('#dlgOk');
    await page.waitForSelector('dialog.smp-dialog[open]');
    const groups = await page.$$eval('.smp-grp', (l) => l.map((x) => x.textContent));
    check(groups.length >= 9 && groups[0] === 'Batterie, boucles', 'Mes sons : ' + groups.join(' | '));
    await page.fill('#smpQ', 'rock');
    await page.click('.smp-item:has-text("Batterie rock")');
    await page.waitForFunction(() => document.querySelector('#smpBars').textContent === '2 mesures' && /112/.test(document.querySelector('#smpBpm').textContent));
    check(true, 'son choisi : 2 mesures, 112 BPM d’origine');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'boucle-fenetre.png') });
    await page.click('dialog.smp-dialog button[value="ok"]');
    await page.waitForSelector('.smp-lane');
    const sub = await page.$eval('.track .th-name small', (e) => e.textContent);
    check(/Batterie rock · 2 mesures · Rythmique/.test(sub), 'Grille (batterie : Rythmique d’office) : ' + sub);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'boucle-grille.png') });

    // rendu : début des coups calés sur la grille (double croche à 120 BPM = 0,125 s)
    const renderWarp = (warp) =>
      page.evaluate(async (warp) => {
        StepSeq.boucle({ piste: 'Batterie rock', warp });
        await new Promise((r) => setTimeout(r, 400));
        const p = SS.normalizeProject(JSON.parse(localStorage.getItem('stepseq.autosave')));
        const pm = SS.render.prepare(p, { loops: 1 });
        const sr = 44100;
        const R = await SS.render.renderOnce(pm.json, { seconds: pm.seconds, sampleRate: sr, seed: 1 });
        // énergie par fenêtre de 5 ms, attaques = hausse forte
        const win = Math.round(sr * 0.005);
        const env = [];
        for (let i = 0; i + win < R.left.length; i += win) {
          let e = 0;
          for (let j = i; j < i + win; j++) e += R.left[j] * R.left[j];
          env.push(Math.sqrt(e / win));
        }
        const max = Math.max(...env);
        const on = [];
        for (let k = 3; k < env.length; k++) if (env[k] > max * 0.3 && env[k] > 3 * (env[k - 3] + 1e-4) && (!on.length || (k * win) / sr - on[on.length - 1] > 0.08)) on.push((k * win) / sr);
        const t0 = on[0];
        const off = on.map((t) => {
          const q = (t - t0) / 0.125;
          return Math.abs(q - Math.round(q)) * 0.125;
        });
        return { n: on.length, max, aligned: off.filter((d) => d < 0.012).length / on.length };
      }, warp);
    const st = await renderWarp('rythmique');
    check(st.max > 0.05 && st.n >= 8, `Rythmique : la boucle sonne (${st.n} attaques)`);
    check(st.aligned > 0.9, `Rythmique : attaques sur la grille de la chanson (${Math.round(st.aligned * 100)} %)`);
    const ws = await renderWarp('etirer');
    check(ws.max > 0.05 && ws.aligned > 0.8, `Étirer (continu) : attaques sur la grille (${Math.round(ws.aligned * 100)} %)`);
    const pl = await renderWarp("platine");
    check(pl.aligned > 0.9, `Platine : attaques sur la grille (${Math.round(pl.aligned * 100)} %)`);
    const off = await renderWarp('sans');
    check(off.aligned < st.aligned, `Sans : vitesse d’origine, pas calée (${Math.round(off.aligned * 100)} %)`);

    // mode Tranches : la fenêtre découpe aux attaques et pose chaque tranche à sa place ; un pad au clavier
    await page.click('.smp-lane');
    await page.waitForSelector('dialog.smp-dialog[open]');
    await page.click('#smpMode button[data-m="tranches"]');
    await page.waitForSelector('.smp-pad');
    const tr = await page.evaluate(() => ({ pads: document.querySelectorAll('.smp-pad:not(.empty)').length, steps: document.querySelectorAll('.smp-step.full').length }));
    check(tr.pads >= 8 && tr.steps >= 8, `Tranches : ${tr.pads} pads, ${tr.steps} pas du motif d’origine`);
    await page.keyboard.press('x');
    check(await page.evaluate(() => document.querySelector('.smp-pad.sel .n').textContent === '2'), 'clavier : X joue le pad 2');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'tranches-fenetre.png') });
    await page.click('dialog.smp-dialog button[value="ok"]');
    const head = await page.$eval('.track .th-name small', (e) => e.textContent);
    check(/^Tranches · Batterie rock · \d+ pads/.test(head), 'Grille : ' + head);
    // rendu du motif d'origine : les coups tombent sur la grille de la chanson (les tranches sont jouées par les notes)
    const tz = await renderWarp('sans');
    check(tz.n >= 8 && tz.aligned > 0.9, `Tranches, motif d’origine : attaques sur la grille (${Math.round(tz.aligned * 100)} %)`);
    await page.evaluate(() => StepSeq.boucle({ piste: 'Batterie rock', mode: 'boucle', warp: 'sans' }));
    await page.waitForTimeout(400);

    // relecture : la piste garde son son et son Warp
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave')).tracks.map((t) => t.sampler));
    check(saved.length === 1 && saved[0].src.id === 'bt_rock' && saved[0].warp === 'off' && !saved[0].mode && saved[0].slices.length >= 8, 'projet : ' + JSON.stringify(saved[0]));
    check(!errs.length, 'pas d’erreur : ' + errs.join(' | '));
  } catch (e) {
    ko++;
    console.log('FAIL', e.message);
  } finally {
    await browser.close();
    server.close();
    console.log(`\n${ok} OK, ${ko} FAIL`);
    process.exit(ko ? 1 : 0);
  }
})();
