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
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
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
    // 16 niveaux : le pad 2 copié sur une banque libre, du plus doux au plus fort
    await page.click('.smp-padsbox button[data-l="force"]');
    const lv = await page.evaluate(() => ({ bank: document.querySelector('.smp-padsbox button[data-b].on').textContent, pads: [...document.querySelectorAll('.smp-padsbox .smp-pad:not(.empty) .t')].map((e) => e.textContent) }));
    check(lv.bank === 'B' && lv.pads.length === 16 && lv.pads.every((t) => /^T2 · \d+ %$/.test(t)), `16 niveaux (Force) : banque ${lv.bank}, ${lv.pads[0]} … ${lv.pads[15]}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'seize-niveaux.png') });
    // répétition 1/16 : pad tenu 0,6 s à 120 BPM -> 5 coups environ (un toutes les 0,125 s)
    await page.click('.smp-padsbox button[data-r="4"]');
    const reps = await page.evaluate(async () => {
      let n = 0;
      const h = SS.sampler.hit;
      SS.sampler.hit = (...a) => (n++, h(...a));
      const pad = document.querySelector('.smp-padsbox .smp-pad:not(.empty)');
      pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
      await new Promise((r) => setTimeout(r, 600));
      pad.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
      await new Promise((r) => setTimeout(r, 300));
      SS.sampler.hit = h;
      return n;
    });
    check(reps >= 4 && reps <= 7, `répétition 1/16 : ${reps} coups en 0,6 s, puis arrêt`);
    await page.click('.smp-padsbox button[data-l=""]');
    await page.click('.smp-padsbox button[data-r="0"]');
    await page.click('dialog.smp-dialog button[value="ok"]');
    const head = await page.$eval('.track .th-name small', (e) => e.textContent);
    check(/^Tranches · Batterie rock · \d+ pads/.test(head), 'Grille : ' + head);
    // rendu du motif d'origine : les coups tombent sur la grille de la chanson (les tranches sont jouées par les notes)
    const tz = await renderWarp('sans');
    check(tz.n >= 8 && tz.aligned > 0.9, `Tranches, motif d’origine : attaques sur la grille (${Math.round(tz.aligned * 100)} %)`);
    await page.evaluate(() => StepSeq.boucle({ piste: 'Batterie rock', mode: 'boucle', warp: 'sans' }));
    await page.waitForTimeout(400);

    // mode Instrument : une note de guitare jouée à toutes les hauteurs par les notes de la piste
    const ins = await page.evaluate(async () => {
      const r = await StepSeq.boucle({ son: 'gt_note_folk', nom: 'Guitare note', mode: 'instrument' });
      StepSeq.ecrireNotes({ piste: 'Guitare note', notes: [{ pas: 0, note: 'E3', dur: 4 }, { pas: 8, note: 'E4', dur: 4 }] });
      await new Promise((r) => setTimeout(r, 400));
      const p = SS.normalizeProject(JSON.parse(localStorage.getItem('stepseq.autosave')));
      p.tracks.forEach((t) => (t.mute = t.name !== 'Guitare note'));
      const pm = SS.render.prepare(p, { loops: 1 });
      const sr = 44100;
      const R = await SS.render.renderOnce(pm.json, { seconds: 1.6, sampleRate: sr, seed: 1 });
      // hauteur fondamentale par autocorrélation (60–1000 Hz) dans la tenue de chaque note
      const f0 = (a) => {
        const s0 = Math.round(a * sr), n = 4096;
        let best = 0, lag = 0;
        for (let L = Math.round(sr / 1000); L < sr / 60; L++) {
          let c = 0;
          for (let i = 0; i < n; i++) c += R.left[s0 + i] * R.left[s0 + i + L];
          if (c > best) (best = c), (lag = L);
        }
        return sr / lag;
      };
      return { msg: r.message, low: Math.round(f0(0.15)), high: Math.round(f0(1.15)) };
    });
    check(/note d’origine E3/.test(ins.msg), 'Instrument : ' + ins.msg);
    check(Math.abs(ins.high / ins.low - 2) < 0.08, `Instrument : E4 sonne une octave au-dessus de E3 (${ins.low} → ${ins.high} Hz)`);
    await page.click('.th-mode:has-text("INSTRUMENT")');
    await page.waitForSelector('dialog.smp-dialog[open]');
    const ip = await page.evaluate(() => ({ title: document.querySelector('#smpTitle').textContent, p5: document.querySelector('.smp-pad[data-p="4"] .t').textContent, tr: getComputedStyle(document.querySelector('#smpTr')).display }));
    check(ip.title === '♪ Instrument' && ip.p5 === 'Mi3' && ip.tr === 'none', `fenêtre Instrument : ${ip.title}, pad 5 = ${ip.p5}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'instrument-fenetre.png') });
    await page.click('dialog.smp-dialog button[value="ok"]');
    await page.evaluate(() => StepSeq.supprimerPiste({ piste: 'Guitare note' }));
    await page.waitForTimeout(400);

    // pads d'effets : Silence posé sur la 2e moitié de la 1re mesure (pas 8 à 15), puis effacé
    const fxr = await page.evaluate(async () => {
      StepSeq.effet({ piste: 'Batterie rock', effet: 'silence', pas: 8, duree: 8 });
      await new Promise((r) => setTimeout(r, 400));
      const p = SS.normalizeProject(JSON.parse(localStorage.getItem('stepseq.autosave')));
      const pm = SS.render.prepare(p, { loops: 1 });
      const sr = 44100;
      const R = await SS.render.renderOnce(pm.json, { seconds: 2.2, sampleRate: sr, seed: 1 });
      const lead = SS.render.leadIn(p);
      const rms = (a, b) => {
        let e = 0;
        const i0 = Math.round((lead + a) * sr), i1 = Math.round((lead + b) * sr);
        for (let i = i0; i < i1; i++) e += R.left[i] * R.left[i];
        return Math.sqrt(e / (i1 - i0));
      };
      const out = { on: rms(0.05, 0.95), off: rms(1.06, 1.98), sub: document.querySelector('.track .th-name small').textContent };
      StepSeq.effet({ piste: 'Batterie rock', effacer: true });
      await new Promise((r) => setTimeout(r, 400));
      return out;
    });
    check(fxr.off < fxr.on * 0.05 && /1 effet/.test(fxr.sub), `effet Silence : ${fxr.on.toFixed(3)} → ${fxr.off.toFixed(4)} ; ${fxr.sub}`);
    // pads d'effets dans la fenêtre (mode Boucle) : 8 pads, un pad tenu pendant la lecture
    await page.click('.smp-lane');
    await page.waitForSelector('dialog.smp-dialog[open]');
    const fxp = await page.evaluate(() => ({ n: document.querySelectorAll('.smp-fxbox:not([hidden]) .smp-fx').length, pads: !!document.querySelector('.smp-padsbox:not([hidden])') }));
    check(fxp.n === 8 && !fxp.pads, `fenêtre Boucle : ${fxp.n} pads d’effets`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pads-effets.png') });
    // Rééchantillonner : la boucle, telle qu'on l'entend dans la scène, devient un son de 2 mesures dans Mes sons
    await page.click('#smpResample');
    await page.waitForFunction(() => document.querySelector('#smpResample').textContent === '● Rééchantillonner', null, { timeout: 30000 });
    const rs = await page.evaluate(() => StepSeq.mesSons({ cherche: 'rééch' }));
    check(rs[0] && rs[0].sons.length === 1 && rs[0].sons[0].mesures === 2 && rs[0].sons[0].bpm === 120, 'Rééchantillonner : ' + JSON.stringify(rs[0] && rs[0].sons[0]));
    await page.click('dialog.smp-dialog button[value="ok"]');
    // Tranches -> sons
    const ts = await page.evaluate(async () => {
      await StepSeq.boucle({ son: 'bt_funk', nom: 'Funk', mode: 'tranches' });
      const r = await StepSeq.tranchesEnSons({ piste: 'Funk' });
      StepSeq.supprimerPiste({ piste: 'Funk' });
      await new Promise((r) => setTimeout(r, 400));
      return { n: r.sons.length, coups: StepSeq.mesSons({ cherche: 'Funk' })[0].sons.filter((x) => x.boucle === false).length };
    });
    check(ts.n >= 4 && ts.coups === ts.n, `Tranches → sons : ${ts.n} coups dans Mes sons`);

    // relecture : la piste garde son son et son Warp
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave')).tracks.map((t) => t.sampler));
    check(saved.length === 1 && saved[0].src.id === 'bt_rock' && saved[0].warp === 'off' && !saved[0].mode && saved[0].slices.length >= 8, 'projet : ' + JSON.stringify(saved[0]));
    // micro (périphérique factice de Chromium) : ● puis ■, le son enregistré devient celui de la piste
    await page.click('.smp-lane');
    await page.waitForSelector('dialog.smp-dialog[open]');
    await page.click('#smpMic');
    await page.waitForTimeout(1500);
    await page.click('#smpMic');
    await page.waitForFunction(() => /^Micro /.test(document.querySelector('#smpName').textContent), null, { timeout: 10000 });
    const mic = await page.evaluate(() => ({ name: document.querySelector('#smpName').textContent, lib: StepSeq.mesSons({ cherche: 'Micro' })[0].sons.length }));
    check(mic.lib === 1, `micro : « ${mic.name} » dans Mes sons`);
    await page.click('#smpCancel');
    check(!errs.length, 'pas d’erreur : ' + errs.join(' | '));
  } catch (e) {
    ko++;
    console.log('FAIL', e.message, e.stack.split('\n').find((l) => l.includes('sampler.js')));
  } finally {
    await browser.close();
    server.close();
    console.log(`\n${ok} OK, ${ko} FAIL`);
    process.exit(ko ? 1 : 0);
  }
})();
