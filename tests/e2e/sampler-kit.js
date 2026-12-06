/*
 * Un .zip de sons = un kit (js/samplerkit.js, js/samplerkitui.js, téléphone js/phone.js) : sur l'ordinateur, un zip
 * glissé sur la Grille ouvre « Un kit de N sons » (pads par type, un son long décoché, échange de pads, Par nom) et
 * crée une piste Tranches, un son par pad, qui joue au rendu ; sur le téléphone, Mes sons ▸ Importer un .zip.
 *   node tests/e2e/sampler-kit.js [dossier-captures]
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
const SHOTS = process.argv[2];
let ok = 0, ko = 0;
const check = (c, msg) => (c ? (ok++, console.log('OK  ', msg)) : (ko++, console.log('FAIL', msg)));

const scene = (id, name) => ({ id, name, bars: 1, data: {} });
const PROJECT = { format: 'stepseq', version: 1, title: 'Kit', tempo: 120, bars: 1, tracks: [], scenes: [scene('s1', 'Couplet')], current: 's1', song: [{ scene: 's1', repeat: 1 }], playMode: 'song' };
const NAMES = ['BB90_Kick_Dusty.wav', 'BB90_Snare_Crack.wav', 'BB90_HH_Closed.wav', 'BB90_HH_Open.wav', 'BB90_Clap_Vinyl.wav', 'BB90_Perc_Shaker.wav', 'BB90_Loop_Break_92bpm.wav'];

/** Un zip de sons (dans la page) : un coup amorti par fichier, le dernier long de 6 s. */
const makeZip = (names) => {
  const sr = 22050;
  const files = names.map((name, k) => {
    const secs = /Loop/.test(name) ? 6 : 0.25;
    const n = Math.round(secs * sr);
    const l = new Float32Array(n);
    for (let i = 0; i < n; i++) l[i] = Math.sin((i / sr) * 2 * Math.PI * (60 + k * 90)) * Math.exp(-i / (sr * 0.08)) * 0.8;
    return { name: 'Kit Boom Bap 90/' + name, data: SS.render.encodeWav(l, l, sr, 16) };
  });
  return SS.render.zip(files);
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript((p) => {
      if (!sessionStorage.getItem('init')) localStorage.setItem('stepseq.autosave', JSON.stringify(p));
      sessionStorage.setItem('init', '1');
      localStorage.setItem('ss.diagMode', '0');
    }, PROJECT);
    page.setDefaultTimeout(15000);
    await page.goto(`http://localhost:${server.address().port}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.StepSeq && SS.samplerKitUi && SS.render);
    // le zip glissé sur la Grille
    await page.evaluate(async ({ names, mk }) => {
      const parts = new Function('names', 'SS', `return (${mk})(names)`)(names, SS);
      const file = new File(parts, 'Kit Boom Bap 90.zip', { type: 'application/zip' });
      const dt = new DataTransfer();
      dt.items.add(file);
      document.querySelector('#workspace').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, { names: NAMES, mk: makeZip.toString() });
    await page.waitForSelector('dialog.smpkit-dialog[open]');
    const d = await page.evaluate(() => ({
      title: document.querySelector('#skTitle').textContent,
      off: [...document.querySelectorAll('.smpkit-file.off .nm')].map((e) => e.textContent),
      pads: [...document.querySelectorAll('#skPads .smp-pad')].map((b) => [b.querySelector('.n').textContent, b.querySelector('.t').textContent]).filter((x) => x[1]),
      ok: document.querySelector('#skOk').textContent,
    }));
    check(d.title === 'Un kit de 7 sons', d.title);
    check(d.off.length === 1 && /Loop/.test(d.off[0]), 'boucle de 6 s décochée : ' + d.off.join(', '));
    const at = (n) => (d.pads.find((x) => x[0] === String(n)) || [])[1];
    check(at(1) === 'Kick Dusty' && at(2) === 'Snare Crack' && at(3) === 'HH Closed' && at(4) === 'Clap Vinyl' && at(7) === 'HH Open', 'par type : ' + d.pads.map((x) => x.join(' ')).join(' | '));
    check(d.ok === 'Créer la piste (6 pads)', d.ok);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'kit-fenetre.png') });
    await page.click('#skBy button[data-by="nom"]');
    const first = await page.$eval('#skPads .smp-pad[data-p="0"] .t', (e) => e.textContent);
    check(first === 'Clap Vinyl', 'Par nom : pad 1 = ' + first);
    await page.click('#skBy button[data-by="type"]');
    await page.dragAndDrop('#skPads .smp-pad[data-p="0"]', '#skPads .smp-pad[data-p="1"]');
    const sw = await page.evaluate(() => [0, 1].map((p) => document.querySelector(`#skPads .smp-pad[data-p="${p}"] .t`).textContent));
    check(sw[0] === 'Snare Crack' && sw[1] === 'Kick Dusty', 'pads échangés : ' + sw.join(', '));
    await page.check('#skKeep');
    await page.click('#skOk');
    await page.waitForFunction(() => !document.querySelector('dialog.smpkit-dialog[open]'));
    await page.waitForFunction(() => StepSeq.etat().pistes && StepSeq.etat().pistes.length === 1, null, { timeout: 10000 }).catch(() => {});
    const lib = await page.evaluate(() => SS.sampler.library('').flatMap((g) => g.sons).filter((x) => x.src.lib === 'user').map((x) => `${x.nom} (${x.meta})`));
    check(lib.some((x) => x === 'Kit Boom Bap 90 (kit · 8 pads)') && lib.length === 7, 'Mes sons : ' + lib.join(', '));
    // la piste : Tranches, un son par pad, nommés ; un motif d'un coup par pad joue au rendu
    const r = await page.evaluate(async () => {
      const list = JSON.parse(localStorage.getItem('stepseq-mes-sons'));
      const kit = list.find((x) => x.kit);
      return { starts: kit.kit.starts, names: kit.kit.names };
    });
    check(r.starts.length === 8 && r.names[0] === 'Snare Crack' && r.names[3] === 'Clap Vinyl' && r.names[4] === '' && r.names[6] === 'HH Open', `kit : ${r.names.join(', ')}`);
    await page.evaluate(() => {
      const f = SS.sampler.settings;
      SS.sampler.settings = (t) => (t && t.family === 'sampler' && !window.__W && (window.__W = t), f(t));
    });
    await page.click('text=Régler').catch(() => {});
    await page.waitForSelector('dialog.smp-dialog[open] .smp-pad', { timeout: 5000 }).catch(() => {});
    if (!(await page.isVisible('dialog.smp-dialog[open]'))) await page.evaluate(() => SS.samplerPanel.open(window.__W));
    await page.waitForSelector('dialog.smp-dialog[open] .smp-pad');
    const win = await page.evaluate(() => ({
      mode: document.querySelector('#smpMode button.on').textContent,
      chop: document.querySelector('.smp-chop .smp-seg button.on').textContent,
      pad1: [...document.querySelectorAll('.smp-padsbox .smp-pad')].find((b) => b.querySelector('.n').textContent === '1').querySelector('.t').textContent,
    }));
    check(win.mode === 'Tranches' && win.chop === 'Au doigt' && win.pad1 === 'Snare Crack', `fenêtre : ${win.mode}, ${win.chop}, pad 1 « ${win.pad1} »`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'kit-piste.png') });
    await page.click('dialog.smp-dialog button[value="ok"]');
    check(!errs.length, 'ordinateur sans erreur ' + errs.join(' | '));

    /* ---------- téléphone ---------- */
    const pctx = await browser.newContext({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const ph = await pctx.newPage();
    const perrs = [];
    ph.on('pageerror', (e) => perrs.push(e.message));
    await ph.goto(`http://localhost:${server.address().port}/telephone.html`);
    await ph.waitForSelector('[data-act="new"]');
    await ph.click('[data-act="new"]');
    await ph.click('[data-act="style"][data-id="dance"]');
    await ph.click('#phFoot [data-act="next"]');
    await ph.click('[data-act="madd"]');
    await ph.click('[data-act="maddk"][data-k="sampler"]');
    await ph.click('[data-act="snd"][data-id="sampler"]');
    await ph.click('.ph-sndsheet .ph-chip:nth-child(2)');
    const buf = await ph.evaluate(async ({ names, mk }) => {
      const parts = new Function('names', 'SS', `return (${mk})(names)`)(names, SS);
      return Array.from(new Uint8Array(await new Blob(parts).arrayBuffer()));
    }, { names: NAMES.slice(0, 4), mk: makeZip.toString() });
    const [chooser] = await Promise.all([ph.waitForEvent('filechooser'), ph.click('[data-act="smpimport"]')]);
    await chooser.setFiles({ name: 'Mon kit.zip', mimeType: 'application/zip', buffer: Buffer.from(buf) });
    await ph.waitForFunction(() => /un son par pad/.test((document.querySelector('.ph-toast') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
    check(/Kit de 4 sons/.test((await ph.textContent('.ph-toast').catch(() => '')) || ''), 'téléphone : kit importé');
    await ph.click('#phFoot [data-act="next"]');
    await ph.click('#phFoot [data-act="next"]');
    await ph.click('[data-act="cell"][data-mu="sampler"][data-sc="chorus"]');
    await ph.click('[data-act="tab"][data-tab="jouer"]');
    // 16 pads toujours (PR #367) : un son du kit par pad, les autres éteints
    const pads = await ph.$$eval('.ph-smppads.tr [data-smp]:not(.off)', (l) => l.map((x) => x.textContent));
    check(pads.length === 4 && pads[0] === 'Kick Dusty', 'Jouer : ' + pads.join(', '));
    if (SHOTS) await ph.screenshot({ path: path.join(SHOTS, 'kit-telephone.png') });
    check(!perrs.length, 'téléphone sans erreur ' + perrs.join(' | '));
  } finally {
    await browser.close();
    server.close();
    console.log(`${ok} OK, ${ko} échec(s)`);
    process.exitCode = ko ? 1 : 0;
  }
})();
