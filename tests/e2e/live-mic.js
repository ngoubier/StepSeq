/*
 * Micro en direct (js/livemic.js, js/micin.js, js/micpitch.js) dans le mode Jouer et la Session jam, avec un faux
 * micro : getUserMedia rend le son d'oscillateurs que le test règle (window.__tone([notes MIDI])).
 *   node tests/e2e/live-mic.js [dossier-captures]
 * Notes : bouton « 🎤 Micro · Écouter », note entendue (nom, aiguille), touche allumée, enregistrement des notes
 * chantées ; tonalité entendue (un clic la donne à la scène). Accords : accord en grand, posé dans la piste Accords
 * pendant l'enregistrement. Session jam : le groupe suit l'accord entendu.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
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
// faux micro : des oscillateurs triangle (une note ou un accord) dans un MediaStream
const FAKE = () => {
  let ac = null, dest = null, oscs = [];
  window.__tone = (notes) => {
    oscs.forEach((o) => o.stop());
    oscs = (notes || []).map((m) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = 440 * 2 ** ((m - 69) / 12);
      g.gain.value = 0.25 / Math.max(1, notes.length);
      o.connect(g).connect(dest);
      o.start();
      return o;
    });
  };
  navigator.mediaDevices.getUserMedia = async () => {
    ac = ac || new AudioContext();
    dest = ac.createMediaStreamDestination(); // un flux neuf : la fermeture du micro arrête les pistes du précédent
    await ac.resume();
    return dest.stream;
  };
};
const SONG = {
  format: 'stepseq', version: 1, title: 'Micro', tempo: 120, bars: 2,
  tracks: [{ id: 'lead', type: 'instrument', name: 'Lead', family: 'lead', instrument: 'syn_sub', category: 'lead', volume: 0.7, events: [] }],
  scenes: [], song: [],
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const origin = `http://localhost:${server.address().port}`;
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errs.push(m.text()));
  await page.addInitScript(FAKE);
  await page.addInitScript((p) => {
    localStorage.setItem('stepseq.autosave', JSON.stringify(p));
    localStorage.setItem('ss.diagMode', '0');
    localStorage.removeItem('stepseq.live');
    localStorage.removeItem('stepseq.livemic');
  }, SONG);
  const shot = (name, sel = '#kbDock') => SHOTS && page.locator(sel).screenshot({ path: path.join(SHOTS, name) });
  const wait = (ms) => page.waitForTimeout(ms);
  try {
    await page.goto(origin + '/index.html');
    await page.waitForFunction(() => window.SS && SS.live);
    await page.keyboard.press('Backquote');
    const btn = await page.evaluate(() => document.querySelector('#kbMicBtn') && document.querySelector('#kbMicBtn').textContent);
    ok(/Micro.*Écouter/.test(btn || ''), 'mode Jouer : ligne « 🎤 Micro · Écouter » ' + btn);
    await page.click('#kbMicBtn');
    await page.waitForFunction(() => SS.live.mic().state().on);
    ok(await page.evaluate(() => !document.querySelector('#kbMicBar').hidden && !document.querySelector('#kbMicOpts').hidden), 'micro ouvert : bandeau et réglages visibles');

    // Notes : La4 juste
    await page.evaluate(() => window.__tone([69]));
    await page.waitForFunction(() => SS.live.mic().state().note === 69, null, { timeout: 3000 }).catch(() => {});
    const read = await page.evaluate(() => ({ nm: document.querySelector('#kbMicRead .nm').textContent, ok: document.querySelector('#kbMicRead').classList.contains('ok'), down: [...document.querySelectorAll('.kb-key.down')].map((k) => +k.dataset.n) }));
    ok(read.nm === 'La4' && read.ok && read.down.length === 1, 'La4 chanté : « La4 », aiguille au centre, une touche allumée ' + JSON.stringify(read));

    // enregistrement : une petite phrase en La mineur
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => SS.audio.isPlaying() && SS.audio.stepAt(SS.audio.heardTime()) > 1, null, { timeout: 8000 });
    for (const m of [69, 72, 76, 74, 72, 71, 69, 64]) {
      await page.evaluate((m) => window.__tone([m]), m);
      await wait(260);
      await page.evaluate(() => window.__tone([]));
      await wait(90);
    }
    await page.keyboard.press('Enter');
    await wait(600);
    const ev = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave')).tracks[0].events.flatMap((e) => e.notes));
    ok([72, 76, 74, 71].every((n) => ev.includes(n)), 'notes chantées enregistrées sur la piste : ' + JSON.stringify(ev));
    await page.waitForFunction(() => document.querySelectorAll('#kbMicKeys .kb-mic-key').length === 3, null, { timeout: 3000 }).catch(() => {});
    const keys = await page.evaluate(() => [...document.querySelectorAll('#kbMicKeys .kb-mic-key')].map((b) => b.textContent));
    ok(keys.length === 3 && keys.slice(0, 2).some((k) => /^(La mineur|Do majeur)/.test(k)), 'tonalité entendue : 3 propositions ' + JSON.stringify(keys));
    await shot('live-mic-notes.png');
    await page.click('#kbMicKeys .kb-mic-key');
    const key = await page.evaluate(() => SS.sceneKey(SS.claudeTools._project()));
    ok(!!key && key.tonic, 'un clic donne la tonalité à la scène ' + JSON.stringify(key));
    await page.click('#stop').catch(() => {});

    // Accords : Am puis F, enregistrés par mesure
    await page.click('#kbMicMode [data-v="chords"]');
    await page.evaluate(() => window.__tone([45, 57, 60, 64]));
    await page.waitForFunction(() => SS.live.mic().state().chord === 'Am', null, { timeout: 3000 }).catch(() => {});
    const big = await page.evaluate(() => ({ b: document.querySelector('#kbMicChord > b').textContent, vis: getComputedStyle(document.querySelector('#kbMicChord')).display !== 'none' }));
    ok(big.b === 'Am' && big.vis, 'Accords : « Am » en grand ' + JSON.stringify(big));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => SS.audio.isPlaying() && SS.audio.stepAt(SS.audio.heardTime()) > 1, null, { timeout: 8000 });
    await page.waitForFunction(() => SS.audio.stepAt(SS.audio.heardTime()) % 32 >= 16, null, { timeout: 6000 });
    await page.evaluate(() => window.__tone([41, 53, 57, 60]));
    await page.waitForFunction(() => SS.audio.stepAt(SS.audio.heardTime()) % 32 < 16, null, { timeout: 6000 });
    await wait(300);
    await shot('live-mic-accords.png');
    await page.keyboard.press('Enter');
    await wait(500);
    const lane = await page.evaluate(() => {
      return StepSeq.accords().accords.map((c) => `${c.pas}:${c.accord}`);
    });
    ok(lane.some((c) => /:Am$/.test(c)) && lane.some((c) => /:F$/.test(c)), 'Am et F posés dans la piste Accords : ' + JSON.stringify(lane));
    const tool = await page.evaluate(() => StepSeq.micro());
    ok(tool.ecoute && tool.mode === 'accords' && tool.accord === 'F', 'outil Claude micro() : ' + JSON.stringify(tool));
    await page.click('#kbMicBtn');
    await page.evaluate(() => window.__tone([]));
    ok(await page.evaluate(() => !SS.live.mic().state().on && !SS.micIn.active()), 'Couper : micro fermé');

    // Session jam : le groupe suit l'accord entendu
    await page.keyboard.press('Backquote');
    await page.evaluate(() => SS.jamPanel.open());
    await page.waitForFunction(() => SS.jamPanel.isOpen());
    await page.click('#jmGear'); // le Micro est dans les Paramètres
    await page.click('#jmMic');
    await page.waitForFunction(() => SS.micIn.active());
    await page.evaluate(() => window.__tone([48, 55, 60, 64, 67]));
    await page.waitForFunction(() => SS.jamPanel.state().accord, null, { timeout: 4000 }).catch(() => {});
    const jam = await page.evaluate(() => ({ ...SS.jamPanel.state(), lit: document.querySelector('#jmMic').getAttribute('aria-pressed') === 'true' && !document.querySelector('#jmMic').classList.contains('none') }));
    ok(/^C|^Do/.test(jam.accord || '') && jam.joue && jam.lit, 'Session jam : bouton Micro allumé, Do entendu, le groupe joue ' + JSON.stringify({ accord: jam.accord, joue: jam.joue, lit: jam.lit }));
    await shot('jam-micro.png', '.jm-dialog');
    await page.evaluate(() => (window.__tone([]), SS.jamPanel.close()));
    await wait(200);
    ok(await page.evaluate(() => !SS.micIn.active()), 'jam fermée : micro fermé');
    ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  } finally {
    await browser.close();
    server.close();
  }
})();
