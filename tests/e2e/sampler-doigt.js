/*
 * Découper au doigt (mode Tranches, js/samplerpads.js et téléphone js/phone.js) : sur l'ordinateur, « Au doigt »
 * garde les tranches d'avant, ● Taper fait tourner la boucle et chaque Espace pose un trait ; double-clic ajoute,
 * clic droit enlève, un trait se glisse. Sur le téléphone : ✂ Au doigt dans Motifs (Tranches), Garder.
 *   node tests/e2e/sampler-doigt.js [dossier-captures]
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0, ko = 0;
const check = (c, msg) => (c ? (ok++, console.log('OK  ', msg)) : (ko++, console.log('FAIL', msg)));

const scene = (id, name) => ({ id, name, bars: 2, data: {} });
const PROJECT = { format: 'stepseq', version: 1, title: 'Doigt', tempo: 120, bars: 2, tracks: [], scenes: [scene('s1', 'Couplet')], current: 's1', song: [{ scene: 's1', repeat: 1 }], playMode: 'song' };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    /* ---------- ordinateur ---------- */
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
    await page.waitForFunction(() => window.StepSeq && SS.sampler && SS.DEPART);
    // la piste se retrouve par les réglages que la fenêtre lit (SS.sampler.settings)
    await page.evaluate(() => {
      const f = SS.sampler.settings;
      SS.sampler.settings = (t) => (t && t.name === 'Funk' && (window.__T = t), f(t));
    });
    await page.evaluate(() => StepSeq.boucle({ son: 'bt_funk', nom: 'Funk', mode: 'tranches', decoupe: 'egales', parts: 8 }));
    await page.evaluate(() => SS.samplerPanel.open((window.__W = window.__T)));
    await page.waitForSelector('dialog.smp-dialog[open] .smp-pad');
    const sl = () => page.evaluate(() => window.__W.sampler.slices.slice());
    await page.click('.smp-chop button[data-c="doigt"]');
    let s = await sl();
    check(s.length === 8, `Au doigt garde les 8 tranches d’avant (${s.length})`);
    await page.click('.smp-tap');
    await wait(150);
    check((await sl()).length === 1 && (await page.textContent('.smp-tap')).includes('Échap'), 'Taper : la boucle tourne, on repart d’un trait');
    for (const ms of [250, 300, 350, 300]) {
      await wait(ms);
      await page.keyboard.press('Space');
    }
    await page.keyboard.press('Escape');
    check(await page.isVisible('dialog.smp-dialog[open]'), 'Échap arrête la prise sans fermer la fenêtre');
    s = await sl();
    check(s.length === 5 && s.every((x, i) => !i || x > s[i - 1]), `4 Espace : 5 tranches (${s.join(', ')})`);
    const padsOn = await page.$$eval('.smp-pad:not(.empty)', (l) => l.length);
    check(padsOn === 5, `pads : ${padsOn}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'doigt-ordinateur.png') });
    // forme d'onde : double-clic ajoute, clic droit enlève, glisser déplace
    const box = await page.locator('#smpWave').boundingBox();
    const dur = await page.evaluate(() => SS.sampler.bufferFor(SS.audio.ensureCtx(), SS.sampler.settings(window.__W)).duration);
    const xOf = (t) => box.x + (t / dur) * box.width;
    const freeT = [0.05, 0.15, 0.35, 0.55, 0.75, 0.95].map((f) => f * dur).find((t) => s.every((x) => Math.abs(x - t) > dur * 0.04));
    await page.mouse.dblclick(xOf(freeT), box.y + box.height / 2);
    check((await sl()).length === 6, 'double-clic : un trait de plus');
    s = await sl();
    await page.mouse.click(xOf(s[1]), box.y + box.height / 2, { button: 'right' });
    check((await sl()).length === 5, 'clic droit sur un trait : enlevé');
    s = await sl();
    const from = s[1];
    await page.mouse.move(xOf(from), box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(xOf(from) + 30, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    const moved = (await sl())[1];
    check(moved > from + dur * 0.01, `trait glissé : ${from.toFixed(3)} → ${moved.toFixed(3)} s`);
    await page.click('.smp-chop button[data-c="egales"]');
    await page.mouse.move(xOf((await sl())[2]), box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(xOf((await sl())[2]) + 20, box.y + box.height / 2, { steps: 3 });
    await page.mouse.up();
    check((await page.evaluate(() => window.__W.sampler.chop.how)) === 'doigt', 'trait glissé en Parts égales : la découpe passe Au doigt');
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
    await ph.click('#phFoot [data-act="next"]');
    await ph.click('#phFoot [data-act="next"]');
    await ph.click('[data-act="cell"][data-mu="sampler"][data-sc="chorus"]');
    await ph.click('[data-act="smpmode"][data-m="tranches"]');
    await ph.click('[data-act="smpcut"]');
    await ph.waitForSelector('#phCutTap');
    const tapBtn = async () => {
      const b = await ph.locator('#phCutTap').boundingBox();
      await ph.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await ph.mouse.down();
      await ph.mouse.up();
    };
    await tapBtn();
    for (let k = 0; k < 5; k++) {
      await wait(310);
      await tapBtn();
    }
    const txt = await ph.textContent('#phCutTap');
    check(/[56] tranches/.test(txt), 'téléphone : 5 touches → ' + txt.replace(/\s+/g, ' '));
    if (SHOTS) await ph.screenshot({ path: path.join(SHOTS, 'doigt-telephone.png') });
    await ph.click('[data-act="cutundo"]');
    await ph.click('[data-act="cutok"]');
    const cut = await ph.textContent('.ph-smpcut');
    check(/5 tranches au doigt/.test(cut), 'Garder : ' + cut.replace(/\s+/g, ' '));
    await ph.click('[data-act="tab"][data-tab="jouer"]');
    // 16 pads toujours (PR #367) : les tranches, puis des pads éteints
    const [n, all] = await ph.$$eval('.ph-smppads.tr [data-smp]', (l) => [l.filter((x) => !x.classList.contains('off')).length, l.length]);
    check(n === 5 && all === 16, `Jouer : ${n} pads de tranches sur ${all}`);
    check(!perrs.length, 'téléphone sans erreur ' + perrs.join(' | '));
  } finally {
    await browser.close();
    server.close();
    console.log(`${ok} OK, ${ko} échec(s)`);
    process.exitCode = ko ? 1 : 0;
  }
})();
