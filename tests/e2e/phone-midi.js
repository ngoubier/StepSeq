/*
 * Clavier MIDI sur le téléphone (telephone.html, js/midiin.js), avec un faux Web MIDI (un « MiniFreak ») :
 *   node tests/e2e/phone-midi.js [dossier-captures]
 * Bouton MIDI dans Jouer (accord demandé au toucher, nom du clavier), notes avec leur force et enregistrées avec ●,
 * pédale de sustain = bouton Pédale, écran Pas (la note se pose sur le pas choisi), batterie (carte General MIDI),
 * clavier débranché (bouton en pointillé, feuille d'état), navigateur sans Web MIDI (pas de bouton).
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
/** Faux Web MIDI : un clavier branché, window.__midi(octets) envoie un message, window.__unplug() le débranche. */
const FAKE = () => {
  const input = { name: 'Arturia MiniFreak', state: 'connected', onmidimessage: null };
  const inputs = new Map([['1', input]]);
  const access = { inputs, outputs: new Map(), onstatechange: null };
  window.__asked = 0;
  navigator.requestMIDIAccess = () => (window.__asked++, Promise.resolve(access));
  window.__midi = (bytes) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(bytes) });
  window.__unplug = () => {
    inputs.clear();
    access.onstatechange && access.onstatechange({ port: input });
  };
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const url = `http://localhost:${server.address().port}/telephone.html`;
  const open = async (fake) => {
    const page = await b.newPage({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    page.errs = [];
    page.on('pageerror', (e) => page.errs.push(e.message));
    if (fake) await page.addInitScript(FAKE);
    else await page.addInitScript(() => delete Navigator.prototype.requestMIDIAccess);
    await page.goto(url);
    await page.waitForSelector('[data-act="new"]');
    // nouvelle chanson jusqu'à « Qui joue quoi »
    await page.click('[data-act="new"]');
    await page.click('[data-act="style"]');
    for (let i = 0; i < 3; i++) await page.click('#phFoot [data-act="next"]');
    await page.waitForSelector('[data-act="cell"]');
    return page;
  };
  const shot = (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });
  const cell = async (page, mu) => {
    await page.click(`[data-act="cell"][data-mu="${mu}"]`);
    await page.click('[data-act="tab"][data-tab="jouer"]');
  };

  const page = await open(true);
  await cell(page, 'bass');
  ok(await page.isVisible('.ph-chordrow [data-act="midi"]'), 'Jouer : bouton MIDI à côté de l’accord');
  await page.click('[data-act="midi"]');
  await page.waitForSelector('.ph-midibtn.on');
  ok((await page.textContent('.ph-midibtn.on')).trim() === 'MiniFreak', 'après l’accord : « MiniFreak », voyant allumé');
  ok((await page.evaluate(() => window.__asked)) === 1, 'l’accord est demandé une fois');

  // jouer : la note sonne (liveNoteOn) avec sa force, le pad s'éclaire
  await page.evaluate(() => {
    window.__on = [];
    const f = SS.audio.liveNoteOn;
    SS.audio.liveNoteOn = (t, n, v) => (window.__on.push([n, v]), f(t, n, v));
  });
  const pad = await page.getAttribute('.ph-kbwrap.jouer [data-kn]', 'data-kn');
  await page.evaluate((n) => window.__midi([0x90, n, 127]), +pad);
  ok(await page.isVisible(`.ph-kbwrap.jouer [data-kn="${pad}"].hit`), 'la touche éclaire son pad');
  await page.evaluate(() => window.__midi([0xb0, 64, 127]));
  ok(await page.isVisible('[data-pedal].on'), 'pédale de sustain du clavier = Pédale allumée');
  await shot(page, '1-jouer-basse.png');
  await page.evaluate((n) => window.__midi([0x80, n, 0]), +pad);
  await page.evaluate(() => window.__midi([0xb0, 64, 0]));
  ok(!(await page.isVisible('[data-pedal].on')), 'pédale relâchée');
  const on = await page.evaluate(() => window.__on);
  ok(on.length === 1 && on[0][0] === +pad && on[0][1] === 1, 'note jouée avec la force de la touche (127 → 1)');
  await page.evaluate(() => window.__midi([0x90, 30, 40]));
  ok((await page.evaluate(() => window.__on))[1][1] < 0.5, 'touche douce : note douce (même hors des pads)');
  await page.evaluate(() => window.__midi([0x80, 30, 0]));
  // même note sur deux canaux : relâcher l'une ne coupe pas l'autre
  const held = () => page.evaluate(() => document.querySelectorAll('.ph-kbwrap.jouer [data-kn].hit').length);
  await page.evaluate((n) => (window.__midi([0x90, n, 90]), window.__midi([0x91, n, 90]), window.__midi([0x80, n, 0])), +pad);
  ok((await page.evaluate(() => window.__on.length)) === 4 && (await held()) === 1, 'même note sur deux canaux : la 2e tient encore');
  await page.evaluate((n) => window.__midi([0x81, n, 0]), +pad);
  ok((await held()) === 0, 'relâchée sur son canal');

  // Pas : la note se pose sur le pas choisi, avec sa force
  await page.click('[data-act="tab"][data-tab="pas"]');
  await page.click('[data-act="pst"][data-i="2"]');
  await page.evaluate(() => window.__midi([0x90, 43, 30]));
  await page.waitForTimeout(100);
  const label = await page.getAttribute('[data-act="pst"][data-i="2"]', 'aria-label');
  ok(/Sol2/.test(label), `Pas : la touche pose la note sur le pas choisi (${label})`);
  ok(await page.isVisible('#phUndo:not([disabled]), [data-act="undo"]:not([disabled])'), 'une étape à annuler');
  await page.evaluate(() => window.__midi([0x80, 43, 0]));

  // batterie : carte General MIDI, la touche sur chaque pad
  await page.goBack();
  await cell(page, 'drums');
  ok((await page.textContent('[data-pad="S"] .ph-padkey')) === 'Ré2', 'batterie : la touche écrite sur le pad (Caisse claire = Ré2)');
  await page.evaluate(() => {
    window.__drum = [];
    const f = SS.audio.liveNoteOn;
    SS.audio.liveNoteOn = (t, n, v) => (window.__drum.push(t.band && t.band.key), f(t, n, v));
  });
  await page.evaluate(() => window.__midi([0x99, 38, 100]));
  ok((await page.evaluate(() => window.__drum))[0] === 'drums:sd', 'Ré2 (note 38) joue la caisse claire');
  await shot(page, '2-batterie.png');

  // débranché : bouton en pointillé, feuille d'état ; une note tenue s'arrête
  await page.evaluate(() => {
    window.__offs = 0;
    const f = SS.audio.liveNoteOff;
    SS.audio.liveNoteOff = (t, h) => (window.__offs++, f(t, h));
  });
  await page.goBack();
  await cell(page, 'bass');
  await page.evaluate(() => window.__midi([0x90, 48, 100]));
  await page.evaluate(() => window.__unplug());
  ok((await page.evaluate(() => window.__offs)) === 1, 'débranché pendant une note tenue : la note s’arrête');
  await page.waitForSelector('.ph-midibtn.none');
  ok(true, 'clavier débranché : bouton en pointillé');
  await page.click('[data-act="midi"]');
  await page.waitForSelector('.ph-midisheet');
  const txt = await page.textContent('.ph-midisheet');
  ok(/Aucun clavier branché/.test(txt) && /Dernier clavier : MiniFreak/.test(txt), 'feuille : aucun clavier, dernier clavier MiniFreak');
  await shot(page, '3-debranche.png');
  ok(!page.errs.length, 'aucune erreur' + (page.errs.length ? ' : ' + page.errs.join(' | ') : ''));

  // iPhone (pas de Web MIDI) : pas de bouton
  const ios = await open(false);
  await cell(ios, 'bass');
  ok(!(await ios.isVisible('[data-act="midi"]')), 'sans Web MIDI : pas de bouton MIDI');
  ok(!ios.errs.length, 'aucune erreur sans Web MIDI');
  await b.close();
  server.close();
})();
