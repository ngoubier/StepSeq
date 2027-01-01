/*
 * Sampler du téléphone, 16 pads et mode Instrument : node tests/e2e/phone-sampler-instrument.js [dossier-captures]
 * Tranches toujours en 16 pads ; Instrument : clavier de pads (le son joué à la hauteur de la touche, relâché avec le
 * doigt), Note du son, Jeu, notes posées dans Pas (accords), clavier MIDI simulé, pas de jeux de boucle dans Motifs.
 *
 * (en-tête repris de tests/e2e/phone-sampler.js)
 * Ajouter le Sampler (un seul), sa boucle ★ transposée, Mes sons et le micro (faux micro de Chromium, 1 mesure au
 * tempo), les jeux par scène, Jouer (pads d'effets joués en direct sur l'écoute sans le Sampler, tranches), Pas par
 * pad, Rattraper (Sampler et Batterie).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg' };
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Faux Web MIDI (comme tests/e2e/phone-midi.js) : window.__midi(octets) envoie un message. */
const FAKE = () => {
  const input = { name: 'Arturia MiniFreak', state: 'connected', onmidimessage: null };
  const access = { inputs: new Map([['1', input]]), outputs: new Map(), onstatechange: null };
  navigator.requestMIDIAccess = () => Promise.resolve(access);
  window.__midi = (bytes) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(bytes) });
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript(FAKE);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const shot = (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  await page.click('[data-act="new"]');
  await page.click('[data-act="style"][data-id="dance"]');
  await page.click('[data-act="step"][data-v="musiciens"]');
  await page.click('[data-act="madd"]');
  await page.click('[data-act="maddk"][data-k="sampler"]');
  await page.click('[data-act="step"][data-v="parties"]');
  await page.click('[data-act="cell"][data-mu="sampler"][data-sc="chorus"]');
  await page.click('[data-act="tab"][data-tab="jouer"]');

  // 1. Tranches : 16 pads
  await page.click('[data-act="smpmode"][data-m="tranches"]');
  ok((await page.$$('.ph-smppads .ph-pad')).length === 16, 'Tranches : 16 pads');
  await shot('i1-tranches-16.png');

  // 2. Instrument : clavier de pads, Note du son, Jeu
  await page.click('[data-act="smpmode"][data-m="instrument"]');
  ok((await page.$$('.ph-kbwrap.jouer .ph-kp')).length === 16, 'Instrument : clavier de 16 pads dans Jouer');
  ok(!(await page.$('.ph-smppads')), 'plus de pads de tranches');
  const root0 = await page.textContent('.ph-smproot b');
  await page.click('[data-act="smproot"][data-d="1"]');
  const root1 = await page.textContent('.ph-smproot b');
  ok(root0 !== root1, `Note du son : ${root0} → ${root1}`);
  await page.evaluate(() => {
    window.__live = [];
    const on = SS.sampler.play;
    const off = SS.sampler.release;
    SS.sampler.play = (...a) => (window.__live.push(['on', a[2]]), on(...a));
    SS.sampler.release = (...a) => (window.__live.push(['off']), off(...a));
  });
  await page.waitForTimeout(1500); // le son se charge
  const key = page.locator('.ph-kbwrap.jouer .ph-kp').nth(8);
  const n = +(await key.getAttribute('data-kn'));
  const box = await key.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(200);
  await page.mouse.up();
  const live = await page.evaluate(() => window.__live);
  ok(live.length === 2 && live[0][1] === n && live[1][0] === 'off', 'un pad joue le son à sa hauteur et le relâche : ' + JSON.stringify(live));
  await page.click('.ph-set[data-k="jeu"]');
  await page.click('[data-act="smpjeu"][data-k="entier"]');
  ok((await page.textContent('.ph-set[data-k="jeu"] b')) === 'En entier', 'Jeu : En entier');
  await shot('i2-instrument-jouer.png');

  // 3. clavier MIDI : une touche joue le son à sa hauteur, la relâcher l'arrête (Jeu Tenu)
  await page.click('.ph-set[data-k="jeu"]');
  await page.click('[data-act="smpjeu"][data-k="tenu"]');
  await page.click('[data-act="midi"]');
  await page.waitForSelector('.ph-midibtn.on');
  await page.evaluate(() => (window.__live = []));
  await page.evaluate(() => window.__midi([0x90, 64, 100]));
  await page.waitForTimeout(100);
  await page.evaluate(() => window.__midi([0x80, 64, 0]));
  const midiLive = await page.evaluate(() => window.__live);
  ok(midiLive.length === 2 && midiLive[0][1] === 64 && midiLive[1][0] === 'off', 'clavier MIDI : Mi4 joué puis relâché : ' + JSON.stringify(midiLive));
  // en Tranches, Do2 (36) joue le pad 1
  await page.click('[data-act="smpmode"][data-m="tranches"]');
  await page.evaluate(() => {
    window.__hits = [];
    const f = SS.sampler.note;
    SS.sampler.note = (...a) => (window.__hits.push(a[5]), f(...a));
  });
  await page.evaluate(() => window.__midi([0x90, 37, 100]));
  ok((await page.evaluate(() => window.__hits)).includes(37), 'clavier MIDI en Tranches : Do♯2 joue le pad 2');
  await page.evaluate(() => window.__midi([0x80, 37, 0]));
  await page.click('[data-act="smpmode"][data-m="instrument"]');

  // 4. Pas : un accord sur le premier pas
  await page.click('[data-act="tab"][data-tab="pas"]');
  await page.click('[data-act="pst"][data-i="0"]');
  await page.click('.ph-kp >> nth=8');
  await page.click('.ph-kp >> nth=10');
  const step = await page.textContent('[data-act="pst"][data-i="0"]');
  ok((step.match(/\d/g) || []).length >= 3, 'Pas : deux notes sur le pas 1 : ' + step);
  await shot('i3-instrument-pas.png');

  // 5. Motifs : pas de jeux de boucle
  await page.click('[data-act="tab"][data-tab="motifs"]');
  const mot = await page.textContent('#phBody');
  ok(!/Entière|Filtrée/.test(mot), 'Motifs : pas de jeux de boucle en Instrument');

  ok(!errs.length, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})();
