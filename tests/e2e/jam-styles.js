/*
 * Session jam (jam.html, téléphone) : styles Rock, Ballade piano, Soul & Jazz, Funk & Disco, Reggae, Synthwave,
 * Reggaeton, Techno mélodique, Drum & bass, Hip-hop lo-fi, Orchestre. La feuille
 * Style en tuiles (⚙ Paramètres › Style), le style choisi donne son tempo, sa tonalité, ses musiciens allumés et ses sons
 * (sous le nom de chaque musicien) ; ▶ d'une tuile fait entendre deux mesures puis revient ; ★ des grilles du style ;
 * chaque nouveau style sonne, sans saturer l'entrée du Master. Captures : node tests/e2e/jam-styles.js <dossier>
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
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
const OUT = process.argv[2] || process.env.SHOTS || null;

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seed')) return;
      sessionStorage.setItem('seed', '1');
      localStorage.removeItem('stepseq.jam');
    });
    await page.goto(`http://localhost:${server.address().port}/jam.html`);
    await page.waitForSelector('.jm-dialog[open]');
    const S = () => page.evaluate(() => SS.jamPanel.state());
    // ⚙ Paramètres › Style : la feuille de tuiles
    await page.click('#jmGear');
    await page.click('#jmStyle');
    await page.waitForSelector('#jmSSheet:not([hidden]) .jm-tile');
    const tiles = await page.$$eval('#jmSSheet .jm-tile-b b', (l) => l.map((b) => b.textContent.trim()));
    ok(tiles.length === 15 && ['Rock', 'Ballade piano', 'Soul & Jazz', 'Funk & Disco', 'Reggae', 'Synthwave', 'Reggaeton', 'Techno mélodique', 'Drum & bass', 'Hip-hop lo-fi', 'Orchestre'].every((n) => tiles.some((t) => t.endsWith(n))), `feuille Style : ${tiles.length} tuiles`);
    if (OUT) await page.screenshot({ path: path.join(OUT, 'feuille-style.png') });
    await page.click('#jmSSheet [data-s="reggae"]');
    let s = await S();
    ok(s.style === 'reggae' && s.tempo === 76 && s.tonalite.tonic === 'G' && s.tonalite.mode === 'minor' && s.musiciens.guitar && !s.musiciens.keys2, `Reggae : 76, ${s.tonalite.tonic} ${s.tonalite.mode}, Guitariste allumé, Arpège coupé`);
    const subs = await page.$$eval('#jmBand .jm-chip small', (l) => l.map((x) => x.textContent));
    ok(subs.some((x) => /Orgue/.test(x)) && subs.some((x) => /Piano/.test(x)), `sous les musiciens : ${subs.join(' · ')}`);
    await page.click('#jmSheetX');
    // ★ des grilles du style (la grille reggae est écrite en majeur)
    await page.evaluate(() => SS.jamPanel.set({ tonalite: { tonic: 'G', mode: 'major' } }));
    await page.click('#jmGrids');
    const star = await page.$$eval('#jmGSheet .jm-prog.star', (l) => l.map((b) => b.textContent));
    ok(star.length >= 1 && star.every((t) => /Reggae/.test(t)), `Grilles ▾ : ★ ${star.length} grille(s) reggae`);
    await page.evaluate(() => (document.querySelector('#jmGSheet').hidden = true));
    // ▶ d'une tuile : deux mesures de Funk, puis Reggae revient
    await page.evaluate(() => SS.jamPanel.preview('funk'));
    await page.waitForTimeout(300);
    s = await S();
    ok(s.joue && s.style === 'funk', 'écoute du Funk : le groupe joue');
    await page.waitForFunction(() => !SS.jamPanel.state().joue, null, { timeout: 8000 });
    s = await S();
    ok(s.style === 'reggae' && s.tonalite.tonic === 'G', 'après deux mesures : retour au Reggae');
    // téléphone : tampon audio de 40 ms (10 ms décrochent, 0,1 s retarde le Soliste)
    const lat = await page.evaluate(() => ({ ...SS.audio.latency(), base: SS.audio.probe().baseLatency }));
    ok(lat.active === 0.04 && lat.base < 0.06, `téléphone : latence ${lat.active} s (tampon ${Math.round(lat.base * 1000)} ms)`);
    // chaque nouveau style sonne
    for (const id of ['rock', 'ballade', 'soul', 'funk', 'reggae', 'synthwave', 'reggaeton', 'techno', 'dnb', 'hiphop', 'orchestre']) {
      await page.evaluate((id) => SS.jamPanel.set({ style: id }), id);
      await page.evaluate(() => SS.jamPanel.set({ energie: '2' }));
      await page.evaluate(() => SS.jamPanel.pickPad(12));
      let pk = 0;
      for (let k = 0; k < 25; k++) {
        await page.waitForTimeout(100);
        pk = Math.max(pk, await page.evaluate(() => (SS.audio.probe() || { masterIn: {} }).masterIn.peak || 0));
      }
      const st = await S();
      ok(pk > 0.05, `${id} : ${st.tempo} BPM, le groupe sonne (crête ${pk.toFixed(2)})`);
      // le volume de mixage des pistes est gardé : le groupe n'arrive pas saturé au Master (crêtes de 1,2 à 2,7 avant)
      ok(pk < 0.9, `${id} : pas de saturation à l'entrée du Master (crête ${pk.toFixed(2)} < 0,9)`);
      if (OUT && id === 'reggae') await page.screenshot({ path: path.join(OUT, 'reggae-joue.png') });
      await page.evaluate(() => SS.jamPanel.stop());
      await page.waitForTimeout(200);
    }
    ok(!errors.length, `aucune erreur${errors.length ? ' : ' + errors[0] : ''}`);
  } finally {
    await browser.close();
    server.close();
  }
})();
