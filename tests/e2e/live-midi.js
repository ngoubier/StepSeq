/*
 * Clavier MIDI dans le mode Jouer de l'ordinateur (js/live.js + js/midiin.js), avec un faux Web MIDI (un « MiniFreak ») :
 *   node tests/e2e/live-midi.js [dossier-captures]
 * Bouton « Clavier MIDI » (accord demandé au clic, nom du clavier), note jouée avec sa force (touche allumée, dernière
 * note affichée), pédale de sustain (la note tient après le relâchement), enregistrement avec la vraie vélocité,
 * note hors du clavier affiché (flèche), clavier débranché (pointillé), navigateur sans Web MIDI (pas de bouton).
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
const FAKE = () => {
  const input = { name: 'Arturia MiniFreak', state: 'connected', onmidimessage: null };
  const inputs = new Map([['1', input]]);
  const access = { inputs, outputs: new Map(), onstatechange: null };
  navigator.requestMIDIAccess = () => Promise.resolve(access);
  window.__midi = (bytes) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(bytes), timeStamp: performance.now() });
  window.__unplug = () => {
    inputs.clear();
    access.onstatechange && access.onstatechange({ port: input });
  };
};
const SONG = {
  format: 'stepseq', version: 1, title: 'Clavier', tempo: 120, bars: 1,
  tracks: [{ id: 'lead', type: 'instrument', name: 'Lead', family: 'lead', instrument: 'syn_sub', category: 'lead', volume: 0.7, events: [] }],
  scenes: [], song: [],
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const origin = `http://localhost:${server.address().port}`;
  const open = async (fake) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    page.errs = [];
    page.on('pageerror', (e) => page.errs.push(e.message));
    if (fake) await page.addInitScript(FAKE);
    else await page.addInitScript(() => delete Navigator.prototype.requestMIDIAccess);
    await page.addInitScript((p) => {
      localStorage.setItem('stepseq.autosave', JSON.stringify(p));
      localStorage.setItem('ss.diagMode', '0');
      localStorage.removeItem('stepseq.live');
      localStorage.removeItem('stepseq.midi');
    }, SONG);
    await page.goto(origin + '/index.html');
    await page.waitForFunction(() => window.SS && SS.live);
    await page.keyboard.press('Backquote');
    return page;
  };
  const shot = (page, name) => SHOTS && page.locator('#kbDock').screenshot({ path: path.join(SHOTS, name) });
  try {
    const page = await open(true);
    const btn = () => page.evaluate(() => ({ text: document.querySelector('#kbMidiBtn').textContent, cls: document.querySelector('#kbMidiBtn').className, chips: !document.querySelector('#kbMidiChips').hidden, top: document.querySelector('#kbBtn').classList.contains('midi') }));
    let b = await btn();
    ok(/Clavier MIDI.*Brancher/.test(b.text) && !b.top, 'avant accord : bouton « Clavier MIDI · Brancher » ' + JSON.stringify(b));
    await page.click('#kbMidiBtn');
    await page.waitForFunction(() => SS.midiIn.granted());
    b = await btn();
    ok(b.text === 'Arturia MiniFreak' && /live/.test(b.cls) && b.chips && b.top, 'après accord : nom du clavier, pastilles, voyant sur ⌨ ' + JSON.stringify(b));

    // note tenue avec sa force + pédale de sustain
    const peak = () => page.evaluate(() => SS.audio.probe().out.peak);
    await page.evaluate(() => window.__midi([0x90, 64, 87]));
    await page.waitForTimeout(600);
    const lit = await page.evaluate(() => ({ down: [...document.querySelectorAll('.kb-key.down')].map((k) => +k.dataset.n), last: document.querySelector('#kbLast').textContent }));
    ok(JSON.stringify(lit.down) === '[16]' && lit.last === 'Mi4 · 87', 'Mi4 joué : touche allumée, « Mi4 · 87 » ' + JSON.stringify(lit));
    ok((await peak()) > 0.01, 'la note sonne');
    await page.evaluate(() => (window.__midi([0xb0, 64, 127]), window.__midi([0x80, 64, 0])));
    await page.waitForTimeout(800);
    const sus = await peak();
    const pedalChip = await page.evaluate(() => document.querySelector('.kb-chip[data-k="pedal"]').classList.contains('on'));
    ok(sus > 0.01 && pedalChip, `pédale enfoncée : la note relâchée tient (crête ${sus.toFixed(3)}), pastille Pédale allumée`);
    await shot(page, 'live-midi-joue.png');
    await page.evaluate(() => window.__midi([0xb0, 64, 0]));
    await page.waitForTimeout(1200);
    ok((await peak()) < sus / 10, 'pédale relâchée : la note s’éteint');

    // note hors du clavier affiché
    await page.evaluate(() => window.__midi([0x90, 96, 50]));
    ok(await page.evaluate(() => document.querySelector('#kbEdgeR').classList.contains('on')), 'Do7 hors de l’écran : flèche de droite allumée');
    await page.evaluate(() => window.__midi([0x80, 96, 0]));
    ok(await page.evaluate(() => !document.querySelector('#kbEdgeR').classList.contains('on')), 'relâchée : flèche éteinte');

    // enregistrement : vraie vélocité
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => SS.audio.isPlaying() && SS.audio.stepAt(SS.audio.heardTime()) > 1, null, { timeout: 8000 });
    for (const [n, v] of [[60, 40], [67, 120]]) {
      await page.evaluate(([n, v]) => window.__midi([0x90, n, v]), [n, v]);
      await page.waitForTimeout(240);
      await page.evaluate((n) => window.__midi([0x80, n, 0]), n);
      await page.waitForTimeout(260);
    }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave')).tracks[0].events);
    const vel = (n) => (saved.find((e) => e.notes.includes(n)) || {}).vel;
    ok(Math.abs(vel(60) - 40 / 127) < 0.01 && Math.abs(vel(67) - 120 / 127) < 0.01, 'enregistré avec la force du clavier : ' + JSON.stringify(saved));
    await page.click('#stop');

    // débranché
    await page.evaluate(() => window.__midi([0x90, 62, 90]));
    await page.evaluate(() => window.__unplug());
    await page.waitForTimeout(200);
    b = await btn();
    const still = await page.evaluate(() => document.querySelectorAll('.kb-key.down').length);
    ok(b.text === 'Aucun clavier MIDI' && /none/.test(b.cls) && !b.chips && !b.top && still === 0, 'débranché : pointillé, notes tenues arrêtées ' + JSON.stringify(b));
    await shot(page, 'live-midi-debranche.png');
    ok(!page.errs.length, 'aucune erreur JavaScript' + (page.errs.length ? ' : ' + page.errs.join(' | ') : ''));

    const safari = await open(false);
    ok(await safari.evaluate(() => !document.querySelector('#kbMidiBtn') && !!document.querySelector('#kbDock .kb-src')), 'sans Web MIDI : pas de bouton, le clavier de l’ordinateur reste');
    ok(!safari.errs.length, 'sans Web MIDI : aucune erreur');
  } finally {
    await browser.close();
    server.close();
  }
})();
