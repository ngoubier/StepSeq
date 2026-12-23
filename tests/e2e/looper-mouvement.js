/*
 * 📱 Filtre au mouvement du Looper (js/loopermove.js), sur le téléphone, avec des relevés d'inclinaison factices.
 *   node tests/e2e/looper-mouvement.js [dossier-captures]
 * 1. Boucle de basse ; 📱 : bandeau, zéro au premier relevé, filtre sur le son des pads.
 * 2. Vers soi + à droite : passe-bas fermé et résonance ; au loin : passe-haut.
 * 3. Toucher la couche : elle seule est filtrée ; 🔒 fige ; Tout ; avec ✦ ouvert aussi.
 * 4. Éteindre, ou fermer le Looper : tous les filtres sont débranchés.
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
    const page = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => {
      delete Navigator.prototype.requestMIDIAccess;
      // Chromium sans écran refuse le capteur : autorisé d’office, les relevés sont factices
      if (window.DeviceOrientationEvent) window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted');
      localStorage.setItem('stepseq.looper', JSON.stringify({ len: 1, count: false, click: false, quant: true }));
    });
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.click('[data-act="looper"]');
    await page.waitForSelector('.lp-dialog[open]');
    // espionne les réglages envoyés au moteur
    await page.evaluate(() => {
      window.mv = new Map();
      const real = SS.audio.liveMove;
      SS.audio.liveMove = (t, f) => (f ? window.mv.set(t.id, f) : window.mv.delete(t.id), real(t, f));
    });
    const tilt = async (beta, gamma) => {
      await page.evaluate(([beta, gamma]) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma })), [beta, gamma]);
      await page.waitForTimeout(220);
    };
    const state = () => page.evaluate(() => SS.looperPanel.state());
    const filters = () => page.evaluate(() => [...window.mv.values()]);

    await page.tap('#lpTabs >> text=Basse');
    await page.tap('#lpBig');
    await page.waitForTimeout(400);
    for (const i of [0, 0, 2, 4, 0, 3]) {
      await page.tap(`.lp-pad >> nth=${i}`);
      await page.waitForTimeout(250);
    }
    await page.waitForFunction(() => SS.looperPanel.state().mode === 'play', null, { timeout: 9000 }).catch(() => {});

    ok(await page.isVisible('#lpMove'), 'bouton 📱 visible sur téléphone');
    await page.tap('#lpMove');
    await tilt(40, 0);
    let s = await state();
    ok(s.mouvement && s.mouvement.cible === 'ce son' && s.mouvement.filtre === 0 && s.mouvement.pistes > 0 && (await page.isVisible('.lp-mvpad')), `allumé : bandeau, son normal au zéro (${JSON.stringify(s.mouvement)})`);

    await tilt(70, 30); // vers soi, à droite
    let f = await filters();
    ok(f.length && f.every((x) => x.lp < 500 && x.q > 14 && x.hp === 20), `vers soi + à droite : étouffé et résonant (${JSON.stringify(f[0])})`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'mouvement.png') });
    await tilt(10, -30); // au loin, à gauche
    f = await filters();
    ok(f.length && f.every((x) => x.hp > 2000 && x.lp === 20000 && x.q < 0.5), `au loin + à gauche : passe-haut sans résonance (${JSON.stringify(f[0])})`);

    await page.tap('.lp-layer .lp-lname');
    await tilt(70, 0);
    s = await state();
    const n = await page.evaluate(() => SS.looperPanel.tracksOf('Basse 1').length);
    ok(s.mouvement.cible === 'Basse 1' && s.mouvement.pistes === n && (await filters()).length === n, `couche touchée : elle seule (${s.mouvement.pistes} piste)`);
    await page.tap('.lp-mvlock');
    await tilt(10, 0);
    s = await state();
    ok(s.mouvement.fige && s.mouvement.filtre < -0.9, '🔒 : le réglage reste quand le téléphone bouge');
    await page.tap('.lp-mvlock');
    await page.tap('.lp-mvtgt [data-t="all"]');
    await page.tap('#lpFx');
    await tilt(60, 10);
    s = await state();
    ok(s.mouvement.cible === 'tout' && s.effets && s.mouvement.filtre < 0, 'Tout, avec ✦ ouvert : le filtre suit le téléphone');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'mouvement-effets.png') });
    await page.tap('#lpFx');

    await page.tap('#lpMove');
    s = await state();
    ok(!s.mouvement && (await filters()).length === 0 && !(await page.isVisible('.lp-mvpad')), 'éteint : filtres débranchés, bandeau fermé');
    await page.tap('#lpMove');
    await tilt(40, 0);
    await tilt(70, 0);
    ok((await filters()).length > 0, 'rallumé');
    await page.tap('#lpClose');
    await page.waitForFunction(() => !SS.looperPanel.isOpen() && !window.mv.size, null, { timeout: 3000 }).catch(() => {});
    ok((await filters()).length === 0, 'Looper fermé : filtres débranchés');
    ok(!errs.length, 'pas d’erreur de page ' + errs.join(' | '));
  } finally {
    await b.close();
    server.close();
  }
})();
