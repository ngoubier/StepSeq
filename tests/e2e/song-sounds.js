/*
 * Une chanson avec ses sons (js/songsounds.js, js/songsoundsui.js) : Ctrl+Maj+S propose « Joindre mes sons » quand la
 * chanson utilise un son de Mes sons ; coché, le fichier est un .stepseq.zip. Dans un autre navigateur (sans ce son),
 * l'ouvrir range le son dans Mes sons ; ouvrir la chanson seule (.json) dit « Son absent » et Retrouver… rebranche.
 * Téléphone : Exporter ▸ Fichier StepSeq ▸ Joindre mes sons.
 *   node tests/e2e/song-sounds.js [dossier-captures]
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const os = require('os');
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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-sons-'));
let ok = 0, ko = 0;
const check = (c, msg) => (c ? (ok++, console.log('OK  ', msg)) : (ko++, console.log('FAIL', msg)));
const scene = (id, name) => ({ id, name, bars: 2, data: {} });
const PROJECT = { format: 'stepseq', version: 1, title: 'Nuit funk', tempo: 120, bars: 2, tracks: [], scenes: [scene('s1', 'Couplet')], current: 's1', song: [{ scene: 's1', repeat: 1 }], playMode: 'song' };

/** Un navigateur « neuf » (sans sons) : une page de l'application, sans sélecteur de fichiers du système. */
async function fresh(browser, project) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => (console.log('     (dialogue : ' + d.message() + ')'), d.accept()));
  await page.addInitScript((p) => {
    delete window.showSaveFilePicker;
    delete window.showOpenFilePicker;
    if (!sessionStorage.getItem('init')) localStorage.setItem('stepseq.autosave', JSON.stringify(p));
    sessionStorage.setItem('init', '1');
    localStorage.setItem('ss.diagMode', '0');
  }, project);
  page.setDefaultTimeout(15000);
  await page.goto(`http://localhost:${server.address().port}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.StepSeq && SS.songSounds && SS.songSoundsUi);
  return { ctx, page, errs };
}
/** Un fichier d'un zip « stocké » (sans compression, SS.render.zip). */
function storedEntry(b, want) {
  for (let p = 0; p + 30 < b.length && b.readUInt32LE(p) === 0x04034b50; ) {
    const size = b.readUInt32LE(p + 18), nl = b.readUInt16LE(p + 26), xl = b.readUInt16LE(p + 28);
    const name = b.toString('utf8', p + 30, p + 30 + nl);
    const at = p + 30 + nl + xl;
    if (name === want) return b.subarray(at, at + size);
    p = at + size;
  }
  return null;
}
const openFile = async (page, file) => {
  const [ch] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.evaluate(() => document.querySelector('#openProject').click())]);
  await ch.setFiles(file);
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    /* ---------- ordinateur A : un son importé, Enregistrer sous avec ses sons ---------- */
    const A = await fresh(browser, PROJECT);
    const key = await A.page.evaluate(async () => {
      const sr = 22050, n = sr * 2;
      const l = new Float32Array(n);
      for (let i = 0; i < n; i++) l[i] = Math.sin(i / 8) * Math.exp(-(i % (sr / 2)) / 2000) * 0.7;
      const f = new File([SS.render.encodeWav(l, l, sr, 16)], 'Ma boucle funk.wav', { type: 'audio/wav' });
      const r = await SS.sampler.importFile(f);
      await StepSeq.boucle({ son: r.src.key, nom: 'Boucle funk' });
      return r.src.key;
    });
    await A.page.keyboard.press('Control+Shift+S');
    await A.page.waitForSelector('dialog.sndsave-dialog[open]');
    const sub = await A.page.textContent('#sndSaveSub');
    check(/utilise 1 de tes sons/.test(sub), sub);
    check((await A.page.textContent('#sndSaveName')) === 'Nuit funk.stepseq.json', 'décoché d’office : .stepseq.json');
    await A.page.check('#sndSaveJoin');
    check((await A.page.textContent('#sndSaveName')) === 'Nuit funk.stepseq.zip', 'coché : .stepseq.zip');
    if (SHOTS) await A.page.screenshot({ path: path.join(SHOTS, 'enregistrer-avec-sons.png') });
    const [dl] = await Promise.all([A.page.waitForEvent('download'), A.page.click('dialog.sndsave-dialog button[value="ok"]')]);
    const zip = path.join(TMP, dl.suggestedFilename());
    await dl.saveAs(zip);
    check(dl.suggestedFilename() === 'Nuit funk.stepseq.zip' && fs.statSync(zip).size > 80000, `fichier : ${dl.suggestedFilename()} (${Math.round(fs.statSync(zip).size / 1024)} Ko)`);
    // la chanson seule, pour l'essai « Son absent »
    const json = path.join(TMP, 'Nuit funk.stepseq.json');
    fs.writeFileSync(json, storedEntry(fs.readFileSync(zip), 'chanson.stepseq.json'));
    const wav = path.join(TMP, 'Ma boucle funk.wav');
    fs.writeFileSync(wav, Buffer.from(await A.page.evaluate(async (k) => Array.from(new Uint8Array(await SS.userSamples.get(k))), key)));
    check(!A.errs.length, 'A sans erreur ' + A.errs.join(' | '));
    await A.ctx.close();

    /* ---------- ordinateur B : ouvrir le .stepseq.zip ---------- */
    const B = await fresh(browser, { ...PROJECT, title: 'Vide' });
    await openFile(B.page, zip);
    await B.page.waitForFunction(() => /ouvert avec ses 1 son/.test((document.querySelector('.toast, #toast') || document.body).textContent), null, { timeout: 10000 }).catch(() => {});
    const b = await B.page.evaluate(async (k) => ({ mine: SS.sampler.userList().map((x) => x.name), has: !!(await SS.userSamples.get(k)), title: document.title }), key);
    check(b.has && b.mine.includes('Ma boucle funk.wav'), 'B : le son rejoint Mes sons (' + b.mine.join(', ') + ')');
    check(!(await B.page.evaluate(() => [...document.querySelectorAll('*')].some((e) => /Son absent/.test(e.textContent) && e.offsetParent && e.children.length === 0))), 'B : aucun « Son absent »');
    check(!B.errs.length, 'B sans erreur ' + B.errs.join(' | '));
    await B.ctx.close();

    /* ---------- ordinateur C : la chanson seule -> Son absent, Retrouver… ---------- */
    const C = await fresh(browser, { ...PROJECT, title: 'Vide' });
    await openFile(C.page, json);
    await C.page.waitForSelector('text=Retrouver…', { timeout: 10000 }).catch(() => {});
    const toast = await C.page.evaluate(() => [...document.querySelectorAll('*')].map((e) => (e.children.length === 0 ? e.textContent : '')).find((t) => /Son absent/.test(t)) || '');
    check(/Son absent : Ma boucle funk/.test(toast), 'C : ' + toast);
    await C.page.evaluate(() => SS.samplerPanel.open(SS.claudeTools._project().tracks.find((t) => t.name === 'Boucle funk')));
    await C.page.waitForSelector('#smpMiss:not([hidden])');
    check(/Ma boucle funk\.wav · piste « Boucle funk »/.test(await C.page.textContent('#smpMissName')), 'fenêtre du Sampler : Son absent');
    if (SHOTS) await C.page.screenshot({ path: path.join(SHOTS, 'son-absent.png') });
    const [ch] = await Promise.all([C.page.waitForEvent('filechooser'), C.page.click('#smpFind')]);
    await ch.setFiles(wav);
    await C.page.waitForSelector('#smpMiss[hidden]', { state: 'attached', timeout: 10000 }).catch(() => {});
    check(await C.page.evaluate(() => document.querySelector('#smpMiss').hidden && /Ma boucle funk/.test(document.querySelector('#smpName').textContent)), 'Retrouver… : le son est rebranché');
    check(!C.errs.length, 'C sans erreur ' + C.errs.join(' | '));
    await C.ctx.close();

    /* ---------- téléphone : Exporter ▸ Fichier StepSeq ▸ Joindre mes sons ---------- */
    const pctx = await browser.newContext({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, acceptDownloads: true });
    const ph = await pctx.newPage();
    const perrs = [];
    ph.on('pageerror', (e) => perrs.push(e.message));
    await ph.addInitScript(() => {
      if (navigator.share) navigator.share = undefined;
      navigator.canShare = () => false;
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) window.__dl = this.download;
        return click.call(this);
      };
    });
    await ph.goto(`http://localhost:${server.address().port}/telephone.html`);
    await ph.waitForSelector('[data-act="new"]');
    // une chanson dont le Sampler joue un son de Mes sons
    await ph.evaluate(async () => {
      const sr = 22050, n = sr;
      const l = new Float32Array(n);
      for (let i = 0; i < n; i++) l[i] = Math.sin(i / 5) * 0.5;
      await SS.sampler.importFile(new File([SS.render.encodeWav(l, l, sr, 16)], 'Micro 07h12.wav', { type: 'audio/wav' }));
    });
    await ph.click('[data-act="new"]');
    await ph.click('[data-act="style"][data-id="dance"]');
    await ph.click('#phFoot [data-act="next"]');
    await ph.click('[data-act="madd"]');
    await ph.click('[data-act="maddk"][data-k="sampler"]');
    await ph.click('[data-act="snd"][data-id="sampler"]');
    await ph.click('.ph-sndsheet .ph-chip:nth-child(2)');
    await ph.click('.ph-sndsheet [data-act="sndpick"]');
    for (let k = 0; k < 4 && !(await ph.isVisible('#phFoot [data-act="create"]')); k++) await ph.click('#phFoot [data-act="next"]', { timeout: 3000 }).catch(() => {});
    await ph.click('#phFoot [data-act="create"]');
    await ph.click('[data-act="send"]');
    await ph.click('[data-act="fmt"][data-f="ss"]');
    await ph.waitForSelector('.ph-sndjoin:not([hidden])', { timeout: 5000 }).catch(() => {});
    const info = await ph.textContent('#phSndJoinInfo').catch(() => '');
    check(/1 son/.test(info), 'téléphone : Joindre mes sons · ' + info);
    await ph.check('#phSndJoin').catch(() => {});
    if (SHOTS) await ph.screenshot({ path: path.join(SHOTS, 'telephone-joindre.png') });
    const [pdl] = await Promise.all([ph.waitForEvent('download', { timeout: 10000 }).catch(() => null), ph.click('[data-act="expok"]')]);
    const dlName = await ph.waitForFunction(() => window.__dl, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => null);
    check(/\.stepseq\.zip$/.test(dlName || ''), 'téléphone : ' + dlName);
    check(!perrs.length, 'téléphone sans erreur ' + perrs.join(' | '));
  } finally {
    await browser.close();
    server.close();
    console.log(`${ok} OK, ${ko} échec(s)`);
    process.exitCode = ko ? 1 : 0;
  }
})();
