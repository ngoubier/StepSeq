/*
 * Session jam au téléphone (jam.html), mode Soliste : le pavé sonne tout de suite pendant que le groupe joue. ≈ 25 s.
 *   node tests/e2e/jam-soliste.js
 * - le Soliste a son propre moteur (SS.newAudioEngine) : fréquence de la carte son, tampon le plus court ; celui du
 *   groupe garde 24 kHz et 40 ms (il grésille en dessous) ;
 * - du toucher au premier échantillon : moins de 20 ms de traitement (31 ms et plus quand il passait par le groupe) ;
 * - groupe + Soliste (trois notes tenues) : la somme des deux sorties reste sous la saturation ;
 * - la note s'arrête quand on lâche ; en mode Accords, le groupe reprend son plein niveau.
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

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // le dernier nœud de chaque moteur, dans l'ordre de création : [groupe, Soliste]
    await page.addInitScript(() => {
      window.__outs = [];
      const orig = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (t, ...r) {
        if (t instanceof AudioDestinationNode && t.context instanceof AudioContext && !window.__outs.some((o) => o.context === t.context)) window.__outs.push(this);
        return orig.call(this, t, ...r);
      };
    });
    await page.goto(`http://localhost:${server.address().port}/jam.html`);
    await page.waitForSelector('.jm-dialog[open]');
    await page.click('#jmPlayMode button[data-v="solo"]');
    await page.evaluate(() => SS.jamPanel.pickPad(12)); // le groupe joue
    await page.waitForTimeout(2000);

    const s = await page.evaluate(() => ({ solo: SS.jamPanel.state().moteurSoliste, group: SS.audio.probe(), n: window.__outs.length }));
    ok(s.n === 2 && s.solo && s.solo.etat === 'running', `le Soliste a son propre moteur (${s.n} sorties)`);
    ok(s.solo.tamponMs <= 25 && s.solo.frequence >= 44100, `Soliste : tampon ${s.solo.tamponMs} ms, ${s.solo.frequence} Hz`);
    ok(s.group.sampleRate === 24000 && s.group.baseLatency > 0.03, `groupe : tampon ${Math.round(s.group.baseLatency * 1000)} ms, ${s.group.sampleRate} Hz (inchangé)`);

    // relevé sur la sortie du Soliste : du pointerdown au premier échantillon
    await page.evaluate(async () => {
      const out = window.__outs[1];
      const ctx = out.context;
      const code = `registerProcessor('releve', class extends AudioWorkletProcessor {
        constructor() { super(); this.arm = -1; this.port.onmessage = (e) => (this.arm = e.data); }
        process(i) {
          const c = i[0] && i[0][0];
          if (this.arm >= 0 && c) for (let k = 0; k < c.length; k++) if (Math.abs(c[k]) > 0.01) { this.port.postMessage((currentFrame + k) / sampleRate - this.arm); this.arm = -1; break; }
          return true;
        }
      });`;
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      const probe = new AudioWorkletNode(ctx, 'releve');
      out.connect(probe);
      window.__wait = () => new Promise((res) => {
        probe.port.onmessage = (e) => res(e.data * 1000);
        setTimeout(() => res(null), 2000);
      });
      window.addEventListener('pointerdown', () => probe.port.postMessage(ctx.currentTime), true);
    });
    await page.waitForTimeout(300);
    const cdp = await page.context().newCDPSession(page);
    const times = [];
    for (const i of [4, 9, 6]) {
      const [x, y] = await page.$eval(`.jm-cpad[data-i="${i}"]`, (e) => {
        const b = e.getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2];
      });
      const got = page.evaluate(() => window.__wait());
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.waitForTimeout(150);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      times.push(await got);
      await page.waitForTimeout(2200); // l'écho de la note s'éteint
    }
    const mid = [...times].sort((a, b) => a - b)[1];
    ok(times.every((t) => t != null) && mid < 20, `du toucher au son, le groupe jouant : ${times.map((t) => t && t.toFixed(0)).join(', ')} ms`);

    // crêtes des deux sorties, trois notes tenues
    const peaks = (ms) => page.evaluate(async (ms) => {
      const an = window.__outs.map((o) => {
        const a = o.context.createAnalyser();
        a.fftSize = 8192;
        o.connect(a);
        return a;
      });
      const buf = new Float32Array(8192);
      const pk = [0, 0];
      for (let t = 0; t < ms; t += 100) {
        await new Promise((r) => setTimeout(r, 100));
        an.forEach((a, i) => {
          a.getFloatTimeDomainData(buf);
          pk[i] = buf.reduce((m, v) => Math.max(m, Math.abs(v)), pk[i]);
        });
      }
      an.forEach((a, i) => window.__outs[i].disconnect(a));
      return pk;
    }, ms);
    await page.evaluate(() => [4, 6, 9].forEach((i) => SS.jamPanel.note(i, true)));
    const pk = await peaks(2500);
    ok(pk[1] > 0.15 && pk[0] > 0.1 && pk[0] + pk[1] <= 1.05, `groupe ${pk[0].toFixed(2)} + Soliste ${pk[1].toFixed(2)} : pas de saturation`);
    await page.evaluate(() => [4, 6, 9].forEach((i) => SS.jamPanel.note(i, false)));
    await page.waitForTimeout(3500);
    const off = await peaks(400);
    ok(off[1] < 0.02, `touches lâchées : le Soliste se tait (${off[1].toFixed(3)})`);

    const trim = async () => {
      await page.waitForTimeout(500);
      return page.evaluate(() => window.__outs[0].gain.value);
    };
    const low = await trim();
    await page.click('#jmPlayMode button[data-v="chords"]');
    const full = await trim();
    ok(low < 0.7 && full > 0.98, `le groupe laisse la place au Soliste (×${low.toFixed(2)}), puis revient (×${full.toFixed(2)})`);
    ok(!errors.length, `aucune erreur${errors.length ? ' : ' + errors[0] : ''}`);
  } finally {
    await browser.close();
    server.close();
  }
})();
