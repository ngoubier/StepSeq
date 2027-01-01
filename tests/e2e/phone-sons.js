/*
 * Changer de son pendant l'écoute, sur le téléphone (telephone.html, js/soundpanel.js) :
 *   node tests/e2e/phone-sons.js [dossier-captures]
 * 1. Scène en boucle sur l'écran de la Basse : ‹ son › change le son sans arrêter la lecture.
 * 2. Le nom du son ouvre le panneau : recherche, son touché, ↶ Revenir.
 * La basse passe alors en direct (js/phonelive.js) : les changements suivants s'entendent tout de suite, les Réglages
 * aussi ; l'onglet Jouer revient à l'écoute calculée.
 * 3. « Mes chansons », pendant l'écoute : ♪ Sons, un son choisi est gardé avec la chanson à la fermeture.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg' };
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
    const page = await b.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n + '.png') });
    const next = async () => {
      await page.click('[data-act="next"]');
      await page.waitForTimeout(200);
    };
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.click('[data-act="new"]');
    await page.click('.ph-style[data-act="style"]');
    await next();
    await next();
    await next();

    // 1. ‹ › pendant la boucle
    await page.locator('[data-act="cell"][data-mu="bass"]').nth(1).click(); // le Couplet (l'Intro n'a pas de basse)
    await page.click('[data-act="loop"]');
    await page.waitForSelector('.ph-sndbar', { timeout: 30000 });
    await page.waitForTimeout(2000);
    const name = () => page.textContent('.ph-sndbar .name span');
    const first = await name();
    await shot('sons-barre');
    await page.click('[data-act="sndstep"][data-d="1"]');
    ok((await name()) !== first && (await page.textContent('#phFoot .ph-player')).includes('en boucle'), '› : autre son');
    await page.waitForFunction(() => !document.querySelector('.ph-sndwait').textContent, null, { timeout: 60000 });
    const live = () => page.evaluate(() => {
      const p = SS.audio.playingProject();
      return p && { inst: p.tracks.filter((t) => SS.phoneSong.playerOfTrack(t) === 'bass').map((t) => t.instrument + JSON.stringify(t.sd || {})).join(), step: SS.audio.heardPos() && SS.audio.heardPos().step };
    });
    await page.waitForFunction(() => SS.audio.isPlaying() && SS.audio.heardPos(), null, { timeout: 60000 });
    ok((await page.getAttribute('#phFoot .ph-ic.play', 'data-act')) === 'stop', 'la basse passe en direct, la scène tourne toujours');
    await page.waitForTimeout(500);
    const a = await live();
    const t0 = Date.now();
    await page.click('[data-act="sndstep"][data-d="1"]');
    await page.waitForFunction((was) => SS.audio.playingProject().tracks.filter((t) => SS.phoneSong.playerOfTrack(t) === 'bass').map((t) => t.instrument + JSON.stringify(t.sd || {})).join() !== was, a.inst, { timeout: 10000, polling: 20 });
    const ms = Date.now() - t0;
    const b2 = await live();
    await page.waitForTimeout(400);
    ok(ms < 700 && (await live()).step !== b2.step, `son suivant pris au vol en ${ms} ms, la boucle avance`);
    await page.click('[data-act="sdopen"]');
    await page.waitForTimeout(300);
    const slider = await page.$('#phBody input[type="range"]');
    if (slider) {
      const was = (await live()).inst;
      const t1 = Date.now();
      await slider.evaluate((el) => {
        el.value = String((+el.min + +el.max) / 3);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await page.waitForTimeout(400);
      ok((await live()).inst !== was, `Réglages : pris au vol (${Date.now() - t1} ms)`);
      await shot('sons-reglages');
    } else ok(false, 'Réglages : aucun curseur trouvé');
    // résonance à fond : le direct s'ajoute au reste sans dépasser 0 dB (sinon ça grésille)
    const peak = await page.evaluate(async () => {
      const q = document.querySelector('#phBody input[data-k="q"]');
      if (q) (q.value = '1000'), q.dispatchEvent(new Event('input', { bubbles: true })), q.dispatchEvent(new Event('change', { bubbles: true }));
      const out = SS.audio._soloSum();
      if (!out) return -1;
      const an = SS.audio.ctx.createAnalyser();
      out.connect(an);
      const buf = new Float32Array(an.fftSize);
      let max = 0;
      for (let i = 0; i < 150; i++) {
        await new Promise((r) => setTimeout(r, 40));
        an.getFloatTimeDomainData(buf);
        buf.forEach((v) => (max = Math.max(max, Math.abs(v))));
      }
      return max;
    });
    ok(peak > 0.05 && peak <= 1, `résonance à fond : la somme ne sature pas (crête ${peak.toFixed(2)})`);
    await page.click('[data-act="sdopen"]');
    await page.click('[data-act="tab"][data-tab="jouer"]');
    await page.waitForFunction(() => !SS.audio.isPlaying(), null, { timeout: 60000 });
    ok((await page.getAttribute('#phFoot .ph-ic.play', 'data-act')) === 'stop', 'onglet Jouer : retour à l’écoute calculée');
    await page.click('[data-act="tab"][data-tab="motifs"]');

    // 2. le panneau
    await page.click('.ph-sndbar .name');
    await page.waitForSelector('.ph-livesnd');
    const before = await name();
    await page.fill('.ph-livesnd input', 'moog');
    const found = await page.$$eval('.ph-livesnd .sp-pk', (l) => l.length);
    ok(found > 5 && found < 30, `recherche « moog » : ${found} sons`);
    await page.click('.ph-livesnd .sp-pk[data-tok="syn_minimoog"]');
    ok((await name()) === 'Minimoog grasse' && (await page.isVisible('.ph-livesnd')), 'son touché : il joue, la feuille reste ouverte');
    await shot('sons-panneau');
    await page.waitForFunction(() => SS.audio.isPlaying() && SS.audio.heardPos(), null, { timeout: 60000 });
    await page.waitForTimeout(500);
    // le moteur ne sort que la basse (le reste du groupe va droit à la sortie)
    const level = await page.evaluate(async () => {
      const an = SS.audio.ctx.createAnalyser();
      SS.audio._out().connect(an);
      const buf = new Float32Array(an.fftSize);
      let max = 0;
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 50));
        an.getFloatTimeDomainData(buf);
        buf.forEach((v) => (max = Math.max(max, Math.abs(v))));
      }
      return max;
    });
    ok(level > 0.005, `la basse s’entend en direct (crête ${level.toFixed(3)})`);
    await page.click('[data-act="sndback"]');
    ok((await name()) === before, '↶ Revenir');
    await page.click('[data-act="sndclose"]');

    // 3. chanson enregistrée
    await page.click('[data-act="stop"]');
    await page.click('[data-act="back"]');
    await next();
    await page.click('[data-act="create"]');
    await page.waitForSelector('[data-act="songsnd"]', { timeout: 60000 });
    await page.waitForTimeout(2000);
    await shot('sons-accueil');
    await page.click('[data-act="songsnd"]');
    await page.click('.ph-sndmu[data-id="bass"]');
    await page.waitForFunction(() => SS.audio.isPlaying() && SS.audio.heardPos(), null, { timeout: 30000 });
    const t2 = Date.now();
    await page.click('.ph-livesnd .sp-pk[data-tok="syn_sub"]');
    await page.waitForFunction(() => SS.audio.isPlaying() && SS.audio.playingProject().tracks.some((t) => t.instrument === 'syn_sub'), null, { timeout: 10000, polling: 20 });
    const took = Date.now() - t2;
    ok(took < 700, `chanson entière : son pris au vol en ${took} ms`);
    await page.click('[data-act="sndclose"]');
    await page.waitForFunction(async () => {
      const [s] = await SS.store.list();
      return JSON.parse(await SS.store.get(s.id)).tracks.some((t) => t.instrument === 'syn_sub');
    }, null, { timeout: 15000, polling: 500 });
    ok(true, '♪ Sons : le son choisi est gardé avec la chanson');
    await page.waitForFunction(() => !SS.audio.isPlaying(), null, { timeout: 90000 });
    ok((await page.$('[data-act="songsnd"]')) !== null, 'feuille fermée : la chanson continue, revenue à l’écoute calculée');
    ok(!errs.length, 'aucune erreur ' + errs.join(' | '));
  } finally {
    await b.close();
    server.close();
  }
})();
