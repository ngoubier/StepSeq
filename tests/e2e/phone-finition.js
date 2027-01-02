/*
 * Téléphone : « Finir le son » (js/phonefinish.js, js/phonefinishui.js) :
 *   node tests/e2e/phone-finition.js [dossier-captures]
 *  1. Mixeur : le bouton, le calcul, puis Avant | Après et trois finitions de volumes différents, qui s'échangent
 *     sans couper la musique ; tout tient en 390 × 760 et en 360 × 640 ;
 *  2. Garder : « Son fini », gardé avec la chanson ; rouvrir ne recalcule pas ; ↶ l'enlève ; Avant puis Garder aussi ;
 *  3. Exporter : la ligne Finition change celle d'une chanson de la liste ; le fichier a le volume visé, même après des
 *     faders bougés (recalé à l'export) ;
 *  4. Annuler pendant le calcul : il s'arrête, rien ne change.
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
  const open = async ({ h = 760, w = 390, finish = null } = {}) => {
    const cx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const p = await cx.newPage();
    p.setDefaultTimeout(50000);
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://localhost:${server.address().port}/telephone.html`);
    await p.waitForSelector('[data-act="new"]');
    // une chanson courte, faders baissés
    await p.evaluate(async (f) => {
      const P = SS.phoneSong;
      const r = P.fresh('pop');
      r.tempo = 140;
      r.scenes = ['verse', 'chorus'];
      delete r.reps;
      r.scenes.forEach((sc) => P.setBars(r, sc, 2));
      P.players(r).forEach((m) => P.setMixer(r, m.id, { db: -8 }));
      if (f) r.finish = f;
      const proj = P.pack(r, { id: 'chanson', title: 'Rive vibrante' });
      await SS.store.put(proj, SS.serialize(proj));
    }, finish);
    await p.reload();
    await p.waitForSelector('.ph-song');
    return p;
  };
  const shot = async (p, n) => SHOTS && (await p.waitForTimeout(250), p.screenshot({ path: path.join(SHOTS, `${n}.png`) }));
  const act = (p, a, more = '') => p.click(`[data-act="${a}"]${more}`);
  const mixer = async (p) => {
    await act(p, 'edit');
    await act(p, 'step', '[data-v="mix"]');
    await p.waitForSelector('.ph-fin');
  };
  const fits = (p) => p.evaluate(() => {
    const s = document.querySelector('.ph-sheet');
    return s.scrollHeight <= s.clientHeight + 1 && s.getBoundingClientRect().top >= 0 && [...s.querySelectorAll('button:not(.help-tip)')].every((x) => x.getBoundingClientRect().height >= 43 && x.scrollWidth <= x.clientWidth + 1);
  });
  const stored = (p) => p.evaluate(async () => JSON.parse(await SS.store.get('chanson')));
  /** Volume d'un export Studio de la chanson (LUFS, l'extrait mesuré est toute la chanson). */
  const exported = async (p) => {
    await act(p, 'fmt', '[data-f="wav"]');
    await p.evaluate(() => {
      window.__msgs = [];
      new MutationObserver(() => window.__msgs.push(document.querySelector('#phExpMsg').textContent)).observe(document.querySelector('#phExpMsg'), { childList: true, characterData: true, subtree: true });
      const go = SS.render.exportAudio;
      SS.render.exportAudio = async (...a) => {
        const r = await go(...a);
        window.__lufs = r.report.master.integrated;
        return r;
      };
    });
    await act(p, 'expok');
    await p.waitForSelector('.ph-ready');
    return p.evaluate(() => ({ lufs: Math.round(window.__lufs * 10) / 10, retuned: window.__msgs.some((m) => m.startsWith('Finition du son')) }));
  };

  const mix = async () => {
    const p = await open();
    await mixer(p);
    ok((await p.textContent('.ph-fin')).includes('Finir le son'), 'Mixeur : le bouton Finir le son');
    await shot(p, '1-mixeur');
    // le son de la feuille : combien de sources, lesquelles s'entendent
    await p.evaluate(() => {
      window.__starts = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) {
        if (this.context instanceof AudioContext) window.__starts++;
        return start.apply(this, a);
      };
      window.__renders = 0;
      const once = SS.render.renderOnce;
      SS.render.renderOnce = (...a) => (window.__renders++, once(...a));
    });
    await act(p, 'fin');
    await p.waitForFunction(() => parseInt(document.getElementById('phFinBar').style.width, 10) >= 20);
    await shot(p, '2-calcul');
    await p.waitForSelector('.ph-finab');
    ok(await fits(p), 'la feuille tient dans l’écran, boutons de 44 px');
    const heights = async () => p.$$eval('.ph-finpl .w i', (l) => l.reduce((a, x) => a + parseFloat(x.style.height), 0) / l.length);
    const h = { equilibre: await heights() };
    await act(p, 'finplay');
    await p.waitForFunction(() => document.querySelectorAll('.ph-finpl .w i.p').length > 3);
    for (const k of ['doux', 'puissant']) {
      await act(p, 'finca', `[data-k="${k}"]`);
      h[k] = await heights();
    }
    await act(p, 'finab', '[data-k="avant"]');
    h.avant = await heights();
    ok(h.avant < h.equilibre - 3 && h.doux < h.equilibre && h.equilibre < h.puissant, `des volumes différents (faders baissés : Avant est sous Équilibré) : ${Object.entries(h).map(([k, v]) => k + ' ' + Math.round(v)).join(', ')}`);
    ok((await p.evaluate(() => window.__starts)) === 4 && (await p.getAttribute('[data-act="finplay"]', 'aria-label')) === 'Arrêter', 'on passe de l’un à l’autre sans couper la musique');
    await act(p, 'finca', '[data-k="equilibre"]');
    ok(await p.$eval('.ph-finab .on', (x) => x.dataset.k === 'apres'), 'toucher une finition revient à Après');
    await shot(p, '3-finitions');
    await act(p, 'finok');
    ok(/Son fini\s*Équilibré/.test(await p.textContent('.ph-fin.ok')), 'Garder : Son fini, Équilibré');
    await shot(p, '4-garde');
    await p.waitForSelector('.ph-saved.ok');
    await p.waitForTimeout(900);
    const d = await stored(p);
    ok(d.phone.finish.k === 'equilibre' && d.master.mastering.drive === d.phone.finish.drive, `gardé avec la chanson : ${JSON.stringify(d.phone.finish)}`);
    await act(p, 'fin');
    await p.waitForSelector('.ph-finab');
    ok((await p.evaluate(() => window.__renders)) === 1, 'rouvrir la feuille ne recalcule pas');
    await act(p, 'finab', '[data-k="avant"]');
    await act(p, 'finok');
    ok(!(await p.$('.ph-fin.ok')), 'Avant puis Garder : plus de finition');
    await p.click('.ph-ur [data-act="undo"], [data-act="undo"]');
    ok(!!(await p.$('.ph-fin.ok')), '↶ la remet');
    await p.context().close();
  };
  const list = async () => {
    const p = await open();
    await act(p, 'send');
    ok(/Aucune/.test(await p.textContent('.ph-finrow')), 'Exporter : Finition, Aucune');
    await act(p, 'fin');
    await p.waitForSelector('.ph-finab');
    await act(p, 'finca', '[data-k="puissant"]');
    await act(p, 'finok');
    await p.waitForSelector('.ph-finrow');
    ok(/Puissant/.test(await p.textContent('.ph-finrow')) && (await stored(p)).phone.finish.k === 'puissant', 'Garder : retour à Exporter, Finition Puissant, chanson enregistrée');
    await shot(p, '5-exporter');
    const x = await exported(p);
    ok(Math.abs(x.lufs + 10) < 0.8 && !x.retuned, `le fichier a le volume visé : ${x.lufs} LUFS pour −10`);
    await p.context().close();
  };
  const moved = async () => {
    // une finition d'avant que les faders soient baissés : le gain gardé ne convient plus
    const p = await open({ finish: { k: 'equilibre', drive: 10, key: 'avant' } });
    await act(p, 'send');
    const x = await exported(p);
    ok(Math.abs(x.lufs + 12.5) < 0.8 && x.retuned, `faders bougés ensuite : recalé à l’export, ${x.lufs} LUFS pour −12,5`);
    await p.context().close();
  };
  const small = async () => {
    const p = await open({ w: 360, h: 640 });
    await mixer(p);
    await act(p, 'fin');
    await p.waitForTimeout(700);
    await act(p, 'finno');
    await p.waitForTimeout(300);
    ok(!(await p.$('.ph-veil')) && !(await p.$('iframe[title="Rendu audio"]')) && !(await p.$('.ph-fin.ok')), 'Annuler arrête le calcul, rien ne change');
    await act(p, 'fin');
    await p.waitForSelector('.ph-finab');
    ok(await fits(p), '360 × 640 : la feuille tient dans l’écran');
    await p.context().close();
  };
  await Promise.all([mix(), list(), moved(), small()]);
  ok(!errs.length, 'aucune erreur JavaScript ' + errs.join(' | '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
