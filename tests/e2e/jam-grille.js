/*
 * Test de bout en bout : Session jam au téléphone, grille qui tourne seule et mode Soliste (js/jam.js, js/jampanel.js).
 * ⏱ lecture en temps réel (≈ 30 s).
 *   node tests/e2e/jam-grille.js [dossier des captures]
 * 1. jam.html (390 × 844), La mineur, 160 BPM : quatre pavés Am F C G, un par mesure ; la Grille garde les 4 mesures.
 *    Accords conseillés : après Am, F G Dm entourés ; après Am F C, étoile sur G et « G ? » dans la Grille.
 * 2. ⟳ Faire tourner : le groupe rejoue Am F C G tout seul.
 * 3. Un pavé (Dm) touché pendant que la grille tourne : joué une seule mesure, puis la grille reprend.
 * 4. Grilles ▾ : liste des grilles de la tonalité ; une grille toute faite remplace la grille.
 * 5. Soliste : 16 pavés = la gamme complète de La mineur (7 notes), grave en bas, notes de l'accord entourées.
 * 6. ● Enregistrer, notes du Soliste, Finir, Créer la chanson : la chanson a une piste « Solo ».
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
    const waitBar = (n) => page.waitForFunction((n) => SS.jamPanel.state().mesure >= n, n, { timeout: 15000 });

    // 1. Am F C G, un par mesure
    for (const [i, c] of ['Am', 'F', 'C', 'G'].entries()) {
      const p = await padOf(c);
      await page.evaluate((p) => SS.jamPanel.pickPad(p), p);
      await waitBar(i + 1);
      if (i === 0) {
        const a = (await S()).conseils;
        ok(a.mode === 'soft' && ['F', 'G', 'Dm'].every((x) => a.forts.includes(x)) && a.possibles.includes('C'), `accords conseillés après Am : ${a.forts.join(' ')} (possibles ${a.possibles.join(' ')})`);
      }
      if (i === 2) {
        await page.waitForTimeout(200);
        const a = (await S()).conseils;
        const ui = await page.evaluate(() => ({ star: [...document.querySelectorAll('.jm-cpad.star b')].map((b) => b.textContent), ghost: (document.querySelector('.jm-gbar.ghost') || {}).textContent || '' }));
        ok(a.ensuite === 'G' && a.grilleConnue === 'Am F C G' && ui.star.includes('G') && /G/.test(ui.ghost), `grille connue Am F C G : étoile sur ${ui.star.join(' ')}, case « ${ui.ghost} »`);
        if (OUT) await page.screenshot({ path: path.join(OUT, 'conseils-grille-connue.png') });
      }
    }
    await waitBar(5);
    let s = await S();
    ok(s.grille.mesures.slice(-4).join(' ') === 'Am F C G', `la Grille garde les dernières mesures : ${s.grille.mesures.join(' ')}`);
    const loopBtn = await page.$eval('#jmLoop', (b) => b.textContent);
    ok(/Faire tourner/.test(loopBtn), `bouton « ${loopBtn} »`);

    // 2. la grille tourne seule
    await page.click('#jmLoop');
    s = await S();
    ok(s.grille.tourne && s.grille.mesures.join(' ') === 'Am F C G', `⟳ : grille ${s.grille.mesures.join(' ')}`);
    const heard = [];
    const b0 = s.mesure;
    for (let k = 1; k <= 5; k++) {
      await waitBar(b0 + k);
      await page.waitForTimeout(150);
      heard.push((await S()).accord);
    }
    const seq = 'Am F C G Am F C G Am';
    ok(seq.includes(heard.join(' ')), `le groupe suit la grille seul : ${heard.join(' ')}`);
    if (OUT) await page.screenshot({ path: path.join(OUT, 'grille-tourne.png') });

    // 3. un pavé joué une fois (touché au milieu d'une mesure : pour la mesure suivante)
    await page.waitForFunction(() => SS.audio.stepAt(SS.audio.heardTime()) % 16 >= 6, null, { timeout: 5000 });
    const now = (await S()).mesure;
    const dm = await padOf('Dm');
    await page.evaluate((p) => SS.jamPanel.pickPad(p), dm);
    await waitBar(now + 1);
    await page.waitForTimeout(150);
    const once = (await S()).accord;
    await waitBar(now + 2);
    await page.waitForTimeout(150);
    s = await S();
    ok(once === 'Dm' && s.accord !== 'Dm' && s.grille.tourne && s.grille.mesures.join(' ') === 'Am F C G', `pavé Dm joué une fois (${once}), puis la grille reprend (${s.accord}), grille inchangée`);

    // 3 bis. remplacer une case : toucher la case 3 (orange), puis le pavé Dm → Am F Dm G pour de bon ; ↶ remet C
    await page.click('#jmGBars .jm-gbar[data-g="2"]');
    const sel = await page.evaluate(() => ({ sel: !!document.querySelector('#jmGBars .jm-gbar[data-g="2"].sel'), pick: document.querySelector('#jmPads').classList.contains('pick') }));
    await page.click(`#jmPads .jm-cpad[data-i="${dm}"]`);
    s = await S();
    const undoShown = await page.isVisible('#jmGUndo');
    ok(sel.sel && sel.pick && s.grille.mesures.join(' ') === 'Am F Dm G' && undoShown, `case 3 choisie (${JSON.stringify(sel)}), pavé Dm : grille ${s.grille.mesures.join(' ')}, ↶ ${undoShown}`);
    if (OUT) await page.screenshot({ path: path.join(OUT, 'case-remplacee.png') });
    await page.waitForFunction(() => SS.jamPanel.state().grille.enCours !== 3, null, { timeout: 15000 });
    await page.waitForFunction(() => SS.jamPanel.state().grille.enCours === 3, null, { timeout: 15000 });
    await page.waitForTimeout(150);
    ok((await S()).accord === 'Dm', 'la grille joue Dm sur la case 3');
    await page.click('#jmGUndo');
    s = await S();
    ok(s.grille.mesures.join(' ') === 'Am F C G' && (await page.isHidden('#jmGUndo')), `↶ : grille ${s.grille.mesures.join(' ')}`);

    // 4. Grilles ▾
    await page.click('#jmGrids');
    const progs = await page.$$eval('#jmGSheet .jm-prog', (l) => l.map((b) => b.querySelector('b').textContent));
    ok(progs.length >= 3, `Grilles ▾ : ${progs.length} grilles (${progs.slice(0, 3).join(' | ')})`);
    if (OUT) await page.screenshot({ path: path.join(OUT, 'grilles-toutes-faites.png') });
    await page.click('#jmGSheet .jm-prog[data-g="0"]');
    s = await S();
    ok(s.grille.tourne && s.grille.mesures.join(' ') === progs[0], `grille toute faite : ${s.grille.mesures.join(' ')}`);

    // 5. Soliste : gamme complète
    await page.click('#jmPlayMode button[data-v="solo"]');
    s = await S();
    const pcs = new Set(s.notesSoliste.map((m) => m % 12));
    const scale = [9, 11, 0, 2, 4, 5, 7];
    const rows = [];
    for (let r = 0; r < 4; r++) rows.push(s.notesSoliste.slice(r * 4, r * 4 + 4));
    ok(
      s.pavesMode === 'solo' && s.notesSoliste.length === 16 && pcs.size === 7 && scale.every((p) => pcs.has(p)) && rows[3][0] < rows[0][0],
      `Soliste : 16 notes, gamme complète (${pcs.size} notes), grave en bas (${rows[3][0]} < ${rows[0][0]})`,
    );
    const ui = await page.evaluate(() => ({ notes: document.querySelectorAll('.jm-cpad.jm-note').length, ct: document.querySelectorAll('.jm-cpad.jm-note.ct').length, bar: !document.querySelector('#jmSoloBar').hidden, opts: document.querySelectorAll('#jmSoloSnd option').length }));
    ok(ui.notes === 16 && ui.ct >= 4 && ui.bar && ui.opts > 3, `pavés du Soliste : ${ui.notes}, ${ui.ct} notes de l'accord entourées, ${ui.opts} sons`);
    if (OUT) {
      await page.evaluate(() => SS.jamPanel.note(5, true));
      await page.screenshot({ path: path.join(OUT, 'soliste.png') });
      await page.evaluate(() => SS.jamPanel.note(5, false));
    }

    // 6. prise avec solo → piste « Solo »
    await page.evaluate(() => SS.jamPanel.record());
    const r0 = (await S()).mesure;
    await waitBar(r0 + 1);
    for (const i of [12, 13, 14, 9, 10, 5]) {
      await page.evaluate((i) => SS.jamPanel.note(i, true), i);
      await page.waitForTimeout(160);
      await page.evaluate((i) => SS.jamPanel.note(i, false), i);
    }
    await waitBar(r0 + 4);
    await page.evaluate(() => SS.jamPanel.finish());
    await page.waitForFunction(() => SS.jamPanel.state().prise, null, { timeout: 15000 });
    await page.evaluate(() => SS.jamPanel.createSong());
    await page.waitForURL(/index\.html/, { timeout: 15000 });
    const song = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave') || 'null'));
    const solo = song && song.tracks.find((t) => t.name === 'Solo');
    const n = solo ? (song.scenes || []).reduce((a, sc) => a + ((sc.tracks || {})[solo.id] || {}).events?.length || 0, 0) + (solo.events || []).length : 0;
    ok(!!solo && n > 0, `chanson créée avec une piste « Solo » (${n} notes)`);
    ok(!errors.length, 'aucune erreur ' + errors.join(' | '));
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
