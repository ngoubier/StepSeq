/*
 * « Écouter » de la fenêtre des instruments : une phrase d'essai adaptée au rôle du son (js/previewphrase.js).
 *   node tests/e2e/preview-phrase.js
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
const PROJECT = { format: 'stepseq', version: 1, title: 'Essai', tempo: 120, bars: 1, tracks: [], scenes: [{ id: 's1', name: 'A', bars: 1, data: {} }], current: 's1', song: [{ scene: 's1', repeat: 1 }] };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let ok = 0, ko = 0;
  const check = (c, msg) => (c ? (ok++, console.log('OK  ', msg)) : (ko++, console.log('FAIL', msg)));
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript((p) => {
      localStorage.setItem('stepseq.autosave', JSON.stringify(p));
      localStorage.setItem('ss.diagMode', '0');
    }, PROJECT);
    page.setDefaultTimeout(15000);
    await page.goto(`http://localhost:${server.address().port}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.SS && SS.ui && SS.catalog && SS.previewPhrase);
    // on note ce que l'écoute joue (nombre de notes par appel)
    await page.evaluate(() => {
      const orig = SS.audio.preview;
      window.__calls = [];
      SS.audio.preview = (t, m, d, o) => (window.__calls.push(Array.isArray(m) ? m.length : 1), orig(t, m, d, o));
    });
    const listen = async (role, v) => {
      await page.click(`#dlgRoles button[data-v="${role}"]`);
      await page.click(`#dlgSndList .pl-item[data-v="${v}"]`);
      await page.evaluate(() => (window.__calls = []));
      await page.click('#dlgPreview');
      await page.waitForTimeout(1800);
      return page.evaluate(() => window.__calls);
    };
    await page.click('#emptyAdd');
    const bass = await listen('bass', 'i:bass:syn_minimoog');
    check(bass.length >= 6 && bass.every((n) => n === 1), 'basse : un riff, une note à la fois (' + bass.join(',') + ')');
    const pad = await listen('pads', 'i:pads:syn_warmpad');
    check(pad.length >= 1 && pad.length <= 2 && pad.every((n) => n === 3), 'nappe : des accords tenus (' + pad.join(',') + ')');
    const lead = await listen('synth', 'i:synth:syn_swlead');
    check(lead.length >= 4 && lead.every((n) => n === 1), 'lead : une mélodie (' + lead.join(',') + ')');
    // un nouveau clic arrête la phrase en cours
    await page.click('#dlgPreview');
    await page.waitForTimeout(200);
    await page.click(`#dlgRoles button[data-v="pads"]`);
    await page.click(`#dlgSndList .pl-item[data-v="i:pads:syn_warmpad"]`);
    await page.evaluate(() => (window.__calls = []));
    await page.click('#dlgPreview');
    await page.waitForTimeout(1800);
    const after = await page.evaluate(() => window.__calls);
    check(after.every((n) => n === 3), 'la mélodie précédente s’arrête au clic suivant (' + after.join(',') + ')');
    check(!errs.length, 'aucune erreur de page ' + errs.join(' | '));
  } catch (e) {
    ko++;
    console.log('FAIL', e.message);
  } finally {
    await browser.close();
    server.close();
    console.log(`${ok} OK, ${ko} échec(s)`);
    process.exit(ko ? 1 : 0);
  }
})();
