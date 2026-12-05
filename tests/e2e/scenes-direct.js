/*
 * Test de bout en bout : lancer les scènes en direct (mode Direct de la Grille, js/scenelive.js, js/scenelivepanel.js).
 *   node tests/e2e/scenes-direct.js [dossier des captures]
 * 1. Bouton Direct de la frise : bandeau ouvert, un gros bouton par scène.
 * 2. Touche 1 : la lecture démarre sur la 1re scène. Touche 2 : la 2e scène clignote puis part à la mesure suivante.
 * 3. ■ Arrêt : la lecture s'arrête à la fin de la mesure.
 * 4. « Garder comme arrangement » : l'ordre joué remplace l'arrangement ; Ctrl+Z le remet.
 * 5. Outil Claude scenesDirect.
 * 6. Assistant : Direct à côté de Chanson | Scène, touches 1 et 2, Garder = ordre des scènes, Espace arrête.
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
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: OUT ? 2 : 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const origin = `http://localhost:${server.address().port}`;
    const ev = (n) => [{ step: 0, len: 4, notes: [n], vel: 0.8 }];
    // 240 BPM : une mesure = 1 s
    const song = {
      format: 'stepseq', version: 3, title: 'Direct', tempo: 240, timeSig: [4, 4], bars: 1,
      tracks: [{ id: 'lead', type: 'instrument', name: 'Lead', family: 'lead', instrument: 'syn_sub', volume: 0.7, events: ev(60) }],
      scenes: [
        { id: 'sa', name: 'Intro', bars: 1, data: { lead: { events: ev(60) } } },
        { id: 'sb', name: 'Couplet', bars: 2, data: { lead: { events: ev(64) } } },
        { id: 'sc', name: 'Refrain', bars: 1, data: { lead: { events: ev(67) } } },
      ],
      current: 'sa',
      song: [{ scene: 'sa', repeat: 1 }, { scene: 'sc', repeat: 1 }],
    };
    await page.addInitScript((p) => {
      if (sessionStorage.getItem('seed')) return;
      sessionStorage.setItem('seed', '1');
      localStorage.setItem('stepseq.autosave', JSON.stringify(p));
      localStorage.setItem('ss.diagMode', '0');
    }, song);
    await page.goto(origin + '/index.html');
    await page.waitForFunction(() => window.SS && SS.sceneLivePanel && SS.claudeTools);
    const P = () => page.evaluate(() => {
      const p = SS.claudeTools._project();
      return { current: p.current, song: p.song.map((b) => b.scene + '×' + b.repeat).join(' '), playing: SS.audio.isPlaying() };
    });

    // 1. ouvrir
    await page.click('#songMode button[data-mode="live"]');
    const pads = await page.$$eval('#sceneLiveDock:not([hidden]) .sl-pad b', (l) => l.map((b) => b.textContent));
    ok(pads.join(',') === 'Intro,Couplet,Refrain', `bandeau Direct : ${pads.join(', ')}`);

    // 2. touche 1 puis touche 2
    await page.keyboard.press('1');
    await page.waitForFunction(() => SS.audio.isPlaying() && document.querySelector('.sl-pad.playing'), null, { timeout: 8000 });
    ok((await P()).current === 'sa', 'touche 1 : la lecture démarre sur Intro');
    // marquer l'heure du passage de scène (côté programmation) et l'heure de la mesure
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const p = SS.claudeTools._project();
      window.__t0 = performance.now();
      window.__switch = null;
      const iv = setInterval(() => {
        if (p.current === 'sb' && window.__switch == null) window.__switch = performance.now() - window.__t0;
      }, 5);
      setTimeout(() => clearInterval(iv), 4000);
    });
    await page.keyboard.press('2');
    const queued = await page.$eval('.sl-pad[data-id="sb"]', (b) => b.classList.contains('queued'));
    ok(queued, 'touche 2 : Couplet en file (clignote)');
    await page.waitForFunction(() => window.__switch != null, null, { timeout: 4000 });
    const sw = await page.evaluate(() => window.__switch);
    ok(sw > 50 && sw < 1100, `Couplet chargé avant la mesure suivante, pas tout de suite (${Math.round(sw)} ms)`);
    await page.waitForFunction(() => document.querySelector('.sl-pad.playing[data-id="sb"]'), null, { timeout: 3000 });
    ok(true, 'Couplet joue (bouton allumé quand on l’entend)');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'direct-grille.png') });

    // 3. arrêt à la fin de la mesure
    await page.click('#sceneLiveDock .sl-stop');
    const t = Date.now();
    await page.waitForFunction(() => !SS.audio.isPlaying(), null, { timeout: 4000 });
    ok(Date.now() - t < 1600, `■ Arrêt : lecture arrêtée à la fin de la mesure (${Date.now() - t} ms)`);

    // 4. garder
    const before = (await P()).song;
    await page.click('#sceneLiveDock .btn-accent');
    const after = (await P()).song;
    ok(after.startsWith('sa×') && after.includes('sb×'), `Garder : arrangement = ${after}`);
    await page.keyboard.press('Control+z');
    ok((await P()).song === before, `Ctrl+Z : arrangement d'avant (${before})`);

    // 5. outil Claude
    const r = await page.evaluate(() => StepSeq.scenesDirect({ depart: 'end', lancer: 'Refrain' }));
    await page.waitForFunction(() => SS.claudeTools._project().current === 'sc', null, { timeout: 8000 });
    ok(r.ok && r.depart === 'en fin de scène', 'outil scenesDirect : départ en fin de scène, Refrain lancé');
    await page.evaluate(() => StepSeq.scenesDirect({ arreter: true, depart: '1' }));
    await page.waitForFunction(() => !SS.audio.isPlaying(), null, { timeout: 4000 });
    await page.click('#songMode button[data-mode="song"]');
    ok(await page.$eval('#sceneLiveDock', (d) => d.hidden), 'Chanson : bandeau Direct fermé');

    // 6. Assistant : Direct à côté de Chanson | Scène, même bandeau, l'ordre gardé devient celui des scènes
    await page.click('#appMenuBtn');
    await page.click('#newProject');
    await page.waitForTimeout(500);
    await page.click('#bandStyles [data-v="synthwave"]');
    await page.click('#bandPresets .band-preset >> nth=0');
    for (let i = 0; i < 4; i++) await page.dispatchEvent('#bwNext', 'click'); // jusqu'à Accords
    await page.waitForSelector('#bwPlayMode [data-v="live"]');
    await page.click('#bwPlayMode [data-v="live"]');
    const wpads = await page.$$eval('#sceneLiveDock:not([hidden]) .sl-pad b', (l) => l.map((b) => b.textContent));
    ok(wpads.length >= 3 && (await page.isVisible('#sceneLiveDock')), `Assistant : bandeau Direct (${wpads.join(', ')})`);
    await page.keyboard.press('1');
    await page.waitForFunction(() => document.querySelector('#sceneLiveDock .sl-pad.playing'), null, { timeout: 8000 });
    const w0 = await page.evaluate(() => SS.band._listen().current);
    await page.keyboard.press('2');
    await page.waitForFunction((a) => SS.band._listen().current !== a, w0, { timeout: 8000 });
    ok(true, 'Assistant : touche 1 puis 2, la 2e scène part à la mesure');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'direct-assistant.png') });
    await page.click('#sceneLiveDock .btn-accent');
    const form = await page.evaluate(() => (SS.band._state.wiz.form || []).map((b) => b.id).join(' '));
    ok(/^intro verse/.test(form), `Assistant : Garder = ordre des scènes (${form})`);
    await page.click('#play');
    await page.waitForFunction(() => SS.audio.isPlaying(), null, { timeout: 8000 });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => !SS.audio.isPlaying(), null, { timeout: 3000 });
    ok(true, 'Assistant : Lecture puis Espace (arrêt) en mode Direct');
    await page.click('#bwPlayMode [data-v="song"]');
    ok(!(await page.isVisible('#sceneLiveDock')), 'Assistant : Chanson ferme le bandeau');
    ok(!errors.length, `pas d'erreur (${errors.join(' | ')})`);
  } finally {
    await browser.close();
    server.close();
  }
})();
