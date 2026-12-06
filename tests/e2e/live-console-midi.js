/*
 * Console Live au contrôleur MIDI (js/livemidi.js, js/liveconsolepanel.js), avec un faux Launch Control XL (faux Web MIDI) :
 *   node tests/e2e/live-console-midi.js [dossier-captures]
 * Bouton du contrôleur (accord au clic, nom), une colonne par piste d'office, étiquettes A1/F1 sur les boutons,
 * rattrapage (trait bleu), potard qui joue le cutoff, prise enregistrée, Apprendre (clic + potard), colonne changée,
 * liens gardés après rechargement, CC non relié laissé au clavier.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2] || process.env.SHOTS;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf' };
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
const FAKE = () => {
  const input = { name: 'Launch Control XL', state: 'connected', onmidimessage: null };
  const access = { inputs: new Map([['1', input]]), outputs: new Map(), onstatechange: null };
  navigator.requestMIDIAccess = () => Promise.resolve(access);
  // potard : CC sur le canal 9 (modèle d'usine 1 du Launch Control XL)
  window.__cc = (cc, val) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array([0xb8, cc, val]), timeStamp: performance.now() });
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(FAKE);
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.evaluate(() => {
    localStorage.removeItem('stepseq.liveMidi');
    const p = SS.newProject();
    p.bars = 2;
    const bass = SS.newTrack({ type: 'instrument', category: 'mono', family: 'bass', instrument: 'syn_pwmbass', name: 'Basse', color: '#2b8cff' }, p);
    bass.events = Array.from({ length: 16 }, (_, i) => ({ step: i * 2, len: 1, notes: [38], vel: 0.8 }));
    const drone = SS.newTrack({ type: 'instrument', category: 'poly', family: 'pad', instrument: 'syn_softpad', name: 'Drone', color: '#a479ff' }, p);
    drone.events = [{ step: 0, len: 32, notes: [57, 69], vel: 0.6 }];
    p.tracks.push(bass, drone, SS.newTrack({ type: 'drum', name: 'Batterie', color: '#3fcf8e' }, p));
    localStorage.setItem('stepseq.autosave', JSON.stringify(p));
  });
  await page.reload();
  await page.waitForTimeout(600);
  await page.click('#liveBtn');
  const midi = page.locator('.lv-midi');
  ok(await midi.isVisible(), 'bouton du contrôleur dans la console');
  ok((await midi.textContent()).includes('Contrôleur MIDI'), 'avant l’accord : « Contrôleur MIDI »');
  await midi.click();
  await page.waitForTimeout(200);
  ok((await midi.textContent()).includes('Launch Control XL') && (await midi.evaluate((e) => e.classList.contains('ok'))), 'accord donné : nom du contrôleur, voyant vert');
  const knob = (s, i) => page.locator('.lv-strip').nth(s).locator('.lv-knob').nth(i);
  const tag = (s, i) => knob(s, i).locator('.lv-tag').textContent();
  ok((await tag(0, 0)) === 'A1' && (await tag(0, 1)) === 'B1' && (await tag(1, 0)) === 'A2' && (await tag(2, 3)) === 'F3', 'Launch Control XL : une colonne par piste d’office (A1 cutoff, B1 résonance, A2, F3)');

  // lecture + prise ; le cutoff est au neutre (0,5) : le potard part de 0 et monte
  await page.mouse.click(5, 300);
  await page.evaluate(() => window.StepSeq.jouer({ chanson: false }));
  await page.waitForTimeout(800);
  await page.click('.lv-rec');
  await page.evaluate(() => window.__cc(13, 5));
  await page.waitForTimeout(50);
  ok(await knob(0, 0).evaluate((el) => el.querySelector('.lv-ghost').getAttribute('visibility') === 'visible'), 'potard loin de la valeur : trait bleu, pas de saut');
  ok(await page.evaluate(() => SS.beatAuto.live.size === 0), '… et le son ne bouge pas');
  for (let v = 20; v <= 110; v += 10) {
    await page.evaluate((x) => window.__cc(13, x), v);
    await page.waitForTimeout(70);
  }
  ok(await page.evaluate(() => SS.beatAuto.live.size === 1), 'il croise la valeur : il prend la main');
  ok(await knob(0, 0).evaluate((el) => el.classList.contains('midi') && el.classList.contains('writing')), 'le bouton suit, cerclé de bleu, et s’écrit');
  if (SHOTS) await page.locator('#liveDock').screenshot({ path: path.join(SHOTS, 'console-midi-prise.png') });
  await page.waitForTimeout(900);
  ok(await page.evaluate(() => SS.beatAuto.live.size === 0), 'potard immobile une demi-seconde : lâché, la courbe reprend');
  await page.click('.lv-rec');
  const wrote = await page.evaluate(() => SS.liveConsole.lastTake());
  ok(!!wrote && wrote.beats > 0, `prise enregistrée (${wrote && wrote.beats} temps)`);

  // Apprendre : Decay de la basse sur un potard hors colonne
  await page.click('.lv-learn');
  ok(await page.locator('.lv-links').isVisible(), 'Apprendre : la liste des liens s’ouvre');
  await knob(0, 3).click();
  ok(await knob(0, 3).evaluate((el) => el.classList.contains('wait')), 'le bouton choisi attend un potard');
  await page.evaluate(() => window.__cc(40, 64));
  await page.waitForTimeout(100);
  ok((await tag(0, 3)) === 'CC 40', 'potard tourné : lien fait (CC 40)');
  // colonne de la batterie : 5
  await page.locator('.lv-strip').nth(2).locator('.lv-col').selectOption('5');
  await page.waitForTimeout(100);
  ok((await tag(2, 0)) === 'A5' && (await tag(2, 3)) === 'F5', 'colonne 5 pour la batterie : A5 et F5');
  if (SHOTS) await page.locator('#liveDock').screenshot({ path: path.join(SHOTS, 'console-midi-apprendre.png') });
  await page.click('.lv-learn');
  ok(await page.locator('.lv-links').isHidden(), 'fin d’Apprendre');

  // CC sans lien : il passe au receveur habituel (clavier du mode Jouer…)
  const passed = await page.evaluate(() => {
    let got = null;
    const prev = SS.midiIn.handler();
    SS.midiIn.start((m) => (got = m));
    window.__cc(100, 10);
    window.__cc(13, 64);
    SS.midiIn.start(prev);
    return got && got.cc;
  });
  ok(passed === 100, 'un CC non relié passe au clavier, un CC relié non');

  // liens gardés après rechargement
  await page.evaluate(() => window.StepSeq.stop && window.StepSeq.stop());
  await page.reload();
  await page.waitForTimeout(600);
  await page.click('#liveBtn');
  await page.waitForTimeout(400);
  ok((await tag(0, 3)) === 'CC 40' && (await tag(2, 0)) === 'A5', 'liens gardés pour ce contrôleur après rechargement');
  ok(!errs.length, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
