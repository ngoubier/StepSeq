/*
 * Test de bout en bout : Session jam au téléphone, parties Couplet / Refrain et 📱 pencher (js/jam.js, js/jampanel.js).
 * ⏱ lecture en temps réel (≈ 40 s).
 *   node tests/e2e/jam-parties.js [dossier des captures]
 * 1. jam.html (390 × 844), La mineur, 160 BPM : Couplet Am F C G, ⟳ : la grille du Couplet tourne ; ● Enregistrer.
 * 2. Refrain touché en milieu de mesure : roulement, passage à la mesure suivante, en Énergique, Grille vide ; F G C Am.
 * 3. Couplet : sa grille tourne de nouveau, en Normal ; Refrain a gardé F G C Am, qui tourne seul au retour.
 * 4. Finir, Créer la chanson : scènes Couplet, Refrain, Couplet 2, Refrain 2.
 * 5. Pencher : Énergie (vers soi = Calme, vers l'avant = Énergique) ; Filtre (vers soi = son étouffé) ; 📱 éteint = module débranché.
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
    await page.evaluate(() => SS.jamPanel.set({ tonalite: { tonic: 'A', mode: 'minor' }, tempo: 160, changement: 'bar' }));
    const S = () => page.evaluate(() => SS.jamPanel.state());
    const padOf = async (name) => (await S()).paves.indexOf(name);
    const waitBar = (n) => page.waitForFunction((n) => SS.jamPanel.state().mesure >= n, n, { timeout: 20000 });
    const midBar = () => page.waitForFunction(() => SS.audio.stepAt(SS.audio.heardTime()) % 16 >= 4 && SS.audio.stepAt(SS.audio.heardTime()) % 16 < 8, null, { timeout: 5000 });
    const play = async (names) => {
      for (const c of names) {
        await midBar();
        const m = (await S()).mesure;
        await page.evaluate((p) => SS.jamPanel.pickPad(p), await padOf(c));
        await waitBar(m + 1);
      }
    };
    const heard = async (n) => {
      const out = [];
      for (let k = 0; k < n; k++) {
        const m = (await S()).mesure;
        await waitBar(m + 1);
        await page.waitForTimeout(150);
        out.push((await S()).accord);
      }
      return out;
    };

    // 1. Couplet Am F C G qui tourne, prise armée
    await page.evaluate((p) => SS.jamPanel.pickPad(p), await padOf('Am'));
    await waitBar(1);
    await play(['F', 'C', 'G']);
    await page.click('#jmLoop');
    await page.evaluate(() => SS.jamPanel.record());
    let s = await S();
    ok(s.parties.length === 2 && s.parties[0].enCours && s.parties[0].grille.join(' ') === 'Am F C G', `Couplet : grille ${s.parties[0].grille}`);
    await heard(2);

    // 2. Refrain touché en milieu de mesure
    await midBar();
    await page.click('#jmParts [data-p="1"]');
    s = await S();
    const fill = await page.evaluate(() => document.querySelector('#jmFill').classList.contains('armed'));
    ok(s.parties[1].ensuite && fill, 'Refrain en attente (clignote), roulement armé');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'refrain-ensuite.png') });
    const m0 = s.mesure;
    await waitBar(m0 + 1);
    s = await S();
    ok(s.parties[1].enCours && s.energie === '2' && !s.grille.tourne, `au temps 1 : Refrain, Énergique, grille vide (${s.energie})`);
    await play(['F', 'G', 'C', 'Am']);

    // 3. retour au Couplet : sa grille tourne, Normal ; le Refrain garde la sienne
    await midBar();
    await page.evaluate(() => SS.jamPanel.part('verse'));
    await waitBar((await S()).mesure + 1);
    s = await S();
    const h1 = await heard(3);
    ok(s.parties[0].enCours && s.energie === '1' && s.parties[1].grille && s.parties[1].grille.join(' ') === 'F G C Am', `Couplet en Normal ; Refrain a gardé ${s.parties[1].grille}`);
    ok('Am F C G Am F C G'.includes(h1.join(' ')), `la grille du Couplet tourne de nouveau : ${h1.join(' ')}`);
    await midBar();
    await page.evaluate(() => SS.jamPanel.part('chorus'));
    await waitBar((await S()).mesure + 1);
    const h2 = [(await S()).accord, ...(await heard(3))];
    ok(h2.join(' ') === 'F G C Am', `Refrain : sa grille tourne seule (${h2.join(' ')})`);
    if (OUT) await page.screenshot({ path: path.join(OUT, 'refrain-tourne.png') });

    // 4. prise → scènes nommées
    await page.evaluate(() => SS.jamPanel.finish());
    await page.waitForFunction(() => SS.jamPanel.state().prise, null, { timeout: 15000 });
    s = await S();
    ok(s.prise.scenes.some((x) => /^Couplet/.test(x)) && s.prise.scenes.some((x) => /^Refrain/.test(x)), `prise : ${s.prise.scenes.join(' | ')}`);

    // 5. pencher
    await page.evaluate(() => SS.jamPanel._tilt(-0.8, 'energy'));
    const e0 = (await S()).energie;
    await page.evaluate(() => SS.jamPanel._tilt(0.7));
    const e2 = (await S()).energie;
    await page.evaluate(() => SS.jamPanel._tilt(0));
    const e1 = (await S()).energie;
    ok(e0 === '0' && e2 === '2' && e1 === '1', `pencher (Énergie) : vers soi ${e0}, vers l'avant ${e2}, à plat ${e1}`);
    await page.evaluate(() => SS.jamPanel._tilt(-0.9, 'filter'));
    const f = await page.evaluate(() => ({ att: SS.perfFx.attached(), lp: SS.perfFx._nodes() && SS.perfFx._nodes().lp.frequency.value }));
    await page.waitForTimeout(200);
    const lp = await page.evaluate(() => SS.perfFx._nodes().lp.frequency.value);
    await page.evaluate(() => SS.jamPanel.tiltOff());
    const off = await page.evaluate(() => SS.perfFx.attached());
    ok(f.att && lp < 2000 && !off, `pencher (Filtre) : son étouffé (${Math.round(lp)} Hz), 📱 éteint = module débranché`);

    await page.evaluate(() => SS.jamPanel.createSong());
    await page.waitForURL(/index\.html/, { timeout: 15000 });
    const song = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave') || 'null'));
    const names = song ? song.scenes.map((x) => x.name) : [];
    ok(names.includes('Couplet') && names.includes('Refrain') && names.some((n) => /^Couplet \d/.test(n)), `chanson créée : ${names.join(', ')}`);
    ok(!errors.length, 'aucune erreur ' + errors.join(' | '));
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
