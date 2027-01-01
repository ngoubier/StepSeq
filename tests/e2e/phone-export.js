/*
 * Téléphone : exporter l'audio (js/phoneexport.js, js/mp3.js) :
 *   node tests/e2e/phone-export.js [dossier-captures]
 *  1. la feuille : Léger .mp3 par défaut, les tailles ; le choix est retenu, l'ancien « wav » devient Léger ;
 *  2. le .mp3 : « Audio prêt », taille proche de celle annoncée, décodable, même durée et même niveau que le .wav ;
 *     l'écran ne se fige pas pendant la mise en .mp3 ;
 *  3. ▶, Envoyer… (partage simulé : un vrai fichier .mp3, dans le toucher), Garder (téléchargement), Fermer ;
 *  4. Annuler pendant le calcul ; encodeur introuvable : le .wav est proposé ; sans partage : seulement Garder.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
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
const SHOTS = process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  /** L'accueil avec une chanson courte, la feuille Exporter ouverte. share : le téléphone sait partager un fichier. */
  const open = async ({ share = true, old = null, noLame = false } = {}) => {
    const cx = await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, acceptDownloads: true });
    const p = await cx.newPage();
    p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(e.message));
    if (noLame) await cx.route('**/lamejs.iife.js', (r) => r.abort());
    await p.addInitScript(([can, o]) => {
      if (o && !localStorage.getItem('vu')) localStorage.setItem('stepseq.phone.exportFormat', o);
      localStorage.setItem('vu', '1');
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => can });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => {
        window.__shared = { f: d.files[0], title: d.title, touch: navigator.userActivation.isActive };
      } });
    }, [share, old]);
    await p.goto(`http://localhost:${server.address().port}/telephone.html`);
    await p.waitForSelector('[data-act="new"]');
    await p.evaluate(async () => {
      const P = SS.phoneSong;
      const proj = P.build(P.fresh());
      proj.title = 'Rive vibrante';
      const sc = proj.song[0].scene;
      proj.song = [{ scene: sc, repeat: 1 }]; // une scène : calcul court
      await SS.store.put(proj, SS.serialize(proj));
    });
    await p.reload();
    await p.waitForSelector('.ph-song');
    await p.click('[data-act="send"]');
    await p.waitForFunction(() => /Mo/.test(document.querySelector('[data-size="wav"]').textContent));
    return p;
  };
  const shot = async (p, n) => SHOTS && (await p.waitForTimeout(250), p.screenshot({ path: path.join(SHOTS, `${n}.png`) }));
  const on = (p) => p.$$eval('.ph-aud button.on, .ph-fmt > button.on', (l) => l.map((x) => x.dataset.f).join());

  const principal = async () => {
    const p = await open({ old: 'wav' });
    const sizes = await p.$$eval('[data-size]', (l) => l.map((x) => x.textContent));
    ok((await on(p)) === 'mp3' && (await p.$eval('.ph-fmt.on', (x) => x.dataset.f)) === 'audio', `Léger par défaut, aussi après l'ancien « wav » (${sizes.join(' | ')})`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.ph-sheet').scrollHeight <= innerHeight), 'la feuille tient dans l’écran');
    await shot(p, '1-exporter');
    await p.click('[data-act="fmt"][data-f="wav"]');
    await p.click('[data-act="expno"]');
    await p.click('[data-act="send"]');
    ok((await on(p)) === 'wav', 'Studio est retenu');
    await p.click('[data-act="fmt"][data-f="ss"]');
    ok((await on(p)) === 'ss' && (await p.$$('.ph-fmt.on')).length === 1, 'un seul choix à la fois');
    await p.click('[data-act="fmt"][data-f="mp3"]');
    await p.evaluate(() => {
      window.__gap = 0;
      const enc = SS.mp3.encode;
      SS.mp3.encode = async (w, o) => {
        window.__wav = w;
        let t = performance.now();
        let run = true;
        const f = () => {
          const n = performance.now();
          window.__gap = Math.max(window.__gap, n - t);
          t = n;
          if (run) requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
        const t0 = performance.now();
        const r = await enc(w, o);
        window.__ms = performance.now() - t0;
        run = false;
        return r;
      };
    });
    await p.click('[data-act="expok"]');
    await p.waitForFunction(() => parseInt(document.getElementById('phExpBar').style.width, 10) >= 30);
    await shot(p, '2-calcul');
    await p.waitForSelector('.ph-ready');
    await p.waitForTimeout(150);
    const head = await p.textContent('.ph-rdok');
    ok(/^✓ Audio prêt · \.mp3 · [\d,]+ Mo$/.test(head) && sizes[0].endsWith(head.split(' · ')[2]), `${head} (annoncé ${sizes[0]})`);
    const t = await p.evaluate(() => ({ ms: Math.round(window.__ms), gap: Math.round(window.__gap) }));
    ok(t.gap < 250, `l’écran continue pendant la mise en .mp3 (${t.ms} ms, plus long arrêt ${t.gap} ms)`);
    await shot(p, '3-audio-pret');
    await p.click('[data-act="explisten"]');
    await p.waitForFunction(() => Number(document.getElementById('phRdSeek').value) > 0.3);
    ok((await p.getAttribute('[data-act="explisten"]', 'aria-label')) === 'Pause', '▶ joue, la barre avance');
    await p.click('[data-act="expsend"]');
    const s = await p.evaluate(async () => {
      const d = window.__shared;
      const ac = new OfflineAudioContext(2, 44100, 44100);
      const a = await ac.decodeAudioData(await d.f.arrayBuffer());
      const w = await ac.decodeAudioData(window.__wav.slice().buffer);
      const rms = (x) => {
        const c = x.getChannelData(0);
        return Math.sqrt(c.reduce((q, v) => q + v * v, 0) / c.length);
      };
      return { name: d.f.name, type: d.f.type, title: d.title, touch: d.touch, dur: a.duration, wav: w.duration, db: 20 * Math.log10(rms(a) / rms(w)) };
    });
    ok(s.name === 'Rive vibrante.mp3' && s.type === 'audio/mpeg' && s.title === 'Rive vibrante' && s.touch, `Envoyer… : ${s.name}, ${s.type}, dans le toucher`);
    ok(Math.abs(s.dur - s.wav) < 0.12 && Math.abs(s.db) < 0.5, `même musique que le .wav : ${s.dur.toFixed(2)} s / ${s.wav.toFixed(2)} s, niveau ${s.db.toFixed(2)} dB`);
    ok((await p.getAttribute('[data-act="explisten"]', 'aria-label')) === 'Écouter', 'Envoyer arrête l’écoute, « Audio prêt » reste ouvert');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="expkeep"]')]);
    ok(dl.suggestedFilename() === 'Rive vibrante.mp3', `Garder : ${dl.suggestedFilename()}`);
    await p.click('[data-act="expno"]');
    ok(!(await p.$('.ph-veil')), 'Fermer');
    // Annuler pendant le calcul
    await p.click('[data-act="send"]');
    await p.click('[data-act="expok"]');
    await p.waitForFunction(() => parseInt(document.getElementById('phExpBar').style.width, 10) > 0);
    await p.click('[data-act="expno"]');
    await p.waitForTimeout(1500);
    ok(!(await p.$('.ph-veil')), 'Annuler arrête le calcul, rien ne s’ouvre ensuite');
  };
  const secours = async () => {
    const p = await open({ share: false, noLame: true });
    await p.click('[data-act="expok"]');
    await p.waitForSelector('.ph-ready');
    ok(/\.wav/.test(await p.textContent('.ph-rdok')) && /voici le \.wav/.test(await p.textContent('.ph-ready')), 'encodeur introuvable : le .wav est proposé');
    ok(!(await p.$('[data-act="expsend"]')) && (await p.$('.ph-next[data-act="expkeep"]')), 'sans partage de fichiers : Garder seulement');
  };
  await Promise.all([principal(), secours()]);
  ok(!errs.length, 'aucune erreur de page' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
