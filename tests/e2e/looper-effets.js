/*
 * Effets au doigt du Looper (écran « ✦ Effets », js/perffx.js), sur le téléphone. ⏱ lecture en temps réel (≈ 25 s).
 *   node tests/e2e/looper-effets.js [dossier-captures]
 * 1. Boucle d'une mesure de batterie qui tourne ; ✦ Effets : la surface remplace les pads, le module est branché sur tout.
 * 2. Doigt en haut à gauche : filtre qui garde le grave + écho ; levé : tout revient.
 * 3. Répéter tenu : le bout de temps rejoue à la place du son ; Ralenti ; Coupures en rythme.
 * 4. Choisir la couche en haut : les effets n'agissent que sur elle ; 🔒 Tenir garde Écho jusqu'au toucher suivant.
 * 5. Le son sort toujours (vumètre) ; ▦ Pads : pads revenus, module débranché ; SS.looperPanel.effects (outil de Claude looper({ effets }), page ordinateur).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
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
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 820 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => {
      delete Navigator.prototype.requestMIDIAccess;
      localStorage.setItem('stepseq.looper', JSON.stringify({ len: 1, count: false, click: false, quant: true }));
    });
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.waitForSelector('[data-act="looper"]');
    await page.click('[data-act="looper"]');
    await page.waitForSelector('.lp-dialog[open]');
    const st = () => page.evaluate(() => SS.looperPanel.state());
    const nodes = () => page.evaluate(() => {
      const n = SS.perfFx._nodes();
      return n && { lp: n.lp.frequency.value, hp: n.hp.frequency.value, echo: n.echoSend.gain.value, dry: n.dry.gain.value, rep: n.repWet.gain.value, brake: n.brakeWet.gain.value, gate: n.gate.gain.value };
    });

    // 1. une mesure de batterie qui tourne, puis ✦ Effets
    await page.tap('#lpBig');
    await page.waitForFunction(() => SS.looperPanel.state().mode === 'rec' && SS.audio.stepAt(SS.audio.heardTime()) >= 0, null, { timeout: 5000 }).catch(() => {});
    for (const i of [12, 8, 13, 8, 12, 8, 13, 9]) {
      await page.tap(`.lp-pad >> nth=${i}`);
      await page.waitForTimeout(220);
    }
    await page.waitForFunction(() => SS.looperPanel.state().mode === 'play', null, { timeout: 6000 }).catch(() => {});
    await page.tap('#lpViews [data-view="fx"]');
    const ui = await page.evaluate(() => ({ xy: !!document.querySelector('#lpXY'), keys: document.querySelectorAll('.lp-fxk').length, pads: document.querySelectorAll('.lp-pad').length, sel: document.querySelector('#lpSound').hidden, bar: !document.querySelector('#lpFxBar').hidden }));
    let s = await st();
    ok(s.mode === 'play' && ui.xy && ui.keys === 7 && ui.pads === 0 && ui.sel && ui.bar && s.effets && s.effets.cible === 'tout', `✦ : surface + 7 boutons à la place des pads, effets sur tout (${JSON.stringify(ui)})`);

    // 2. doigt en haut à gauche sur la surface
    const box = await page.locator('#lpXY').boundingBox();
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.15);
    await page.mouse.down();
    await page.waitForTimeout(250);
    let n = await nodes();
    ok(n.lp < 1000 && n.echo > 0.5, `doigt en haut à gauche : passe-bas ${Math.round(n.lp)} Hz, écho ${n.echo.toFixed(2)}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'surface-filtre-echo.png') });
    await page.mouse.up();
    await page.waitForTimeout(250);
    n = await nodes();
    ok(n.lp > 15000 && n.echo < 0.05, `doigt levé : plus de filtre ni d'écho (${Math.round(n.lp)} Hz)`);

    // ◠ Filtre : le pad règle le cut off et la résonance
    await page.tap('.lp-fxk[data-mode="filtre"]');
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2);
    await page.mouse.down();
    await page.waitForTimeout(250);
    n = await nodes();
    const val = await page.textContent('#lpXYV');
    ok(n.lp > 900 && n.lp < 1800 && n.echo < 0.05 && /^Cut off .+ · Réso (79|80) %$/.test(val), `Filtre : cut off au milieu, sans écho (${Math.round(n.lp)} Hz, « ${val} »)`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pad-filtre.png') });
    await page.mouse.up();
    await page.waitForTimeout(250);
    n = await nodes();
    ok(n.lp > 15000, `doigt levé : filtre rouvert (${Math.round(n.lp)} Hz)`);
    await page.tap('.lp-fxk[data-mode="filtre"]');
    s = await st();
    ok(!s.effets.filtre && s.effets.x === 0, 'un 2e toucher sur Filtre : retour au pad DJ');

    // ◍ Phaser, ≋ Flanger : le pad règle la vitesse et la profondeur ; l'étage n'est branché que pendant ce temps
    for (const [mode, nom] of [['phaser', 'Phaser'], ['flanger', 'Flanger']]) {
      await page.tap(`.lp-fxk[data-mode="${mode}"]`);
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2);
      await page.mouse.down();
      await page.waitForTimeout(250);
      const sw = await page.evaluate(() => {
        const x = window.SS.perfFx._sweep();
        return x && { type: x.type, wet: x.wet.gain.value, rate: x.lfo.frequency.value };
      });
      const txt = await page.textContent('#lpXYV');
      ok(sw && sw.type === mode && sw.wet > 0.7 && sw.rate > 0.4 && sw.rate < 0.8 && /^Vitesse 0,5\d Hz · Profondeur (79|80) %$/.test(txt), `${nom} : balayage branché (${sw && sw.wet.toFixed(2)}, « ${txt} »)`);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `pad-${mode}.png`) });
      await page.mouse.up();
      await page.waitForTimeout(250);
      const wet = await page.evaluate(() => window.SS.perfFx._sweep().wet.gain.value);
      ok(wet < 0.05, `doigt levé : plus de ${nom}`);
    }
    await page.tap('.lp-fxk[data-mode="flanger"]');
    ok(await page.evaluate(() => window.SS.perfFx._sweep() === null), 'mode éteint : étage débranché, retour au pad DJ');

    // 3. Répéter, Ralenti, Coupures
    const hold = async (fx, ms, fn) => {
      const bb = await page.locator(`.lp-fxk[data-fx="${fx}"]`).boundingBox();
      await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.3);
      await page.mouse.down();
      await page.waitForTimeout(ms);
      const r = await fn();
      await page.mouse.up();
      await page.waitForTimeout(150);
      return r;
    };
    n = await hold('repeat', 700, nodes);
    const afterRep = await nodes();
    ok(n.rep > 0.9 && n.dry < 0.1 && afterRep.dry > 0.9 && afterRep.rep < 0.1, `Répéter tenu : la boucle d'un ⅛ de temps remplace le son (wet ${n.rep.toFixed(2)}), lâché : le son revient`);
    n = await hold('brake', 600, nodes);
    const afterBrake = await nodes();
    ok(n.dry < 0.1 && n.brake > 0.9 && afterBrake.dry > 0.9 && afterBrake.brake < 0.1, 'Ralenti tenu : le son passe par le retard qui freine ; lâché : il revient');
    const gates = await hold('gate', 50, async () => {
      const v = [];
      for (let i = 0; i < 12; i++) {
        v.push((await nodes()).gate);
        await page.waitForTimeout(30);
      }
      return v;
    });
    ok(gates.some((v) => v < 0.1) && gates.some((v) => v > 0.9), `Coupures : le son coupé en rythme (${gates.map((v) => v.toFixed(1)).join(' ')})`);

    // 4. une couche seulement ; 🔒 Tenir
    await page.tap('#lpFxTgt [data-t="0"]');
    s = await st();
    const fxRow = await page.evaluate(() => document.querySelector('.lp-layer.fx') && document.querySelector('#lpFxTgt .btn.on').textContent);
    ok(s.effets.cible === s.couches[0].nom && fxRow === s.couches[0].nom, `choisir la couche : effets sur « ${s.effets.cible} » seulement`);
    await page.tap('#lpFxLock');
    await hold('echo', 200, async () => 0);
    s = await st();
    ok(s.effets.tenir && s.effets.gardes.includes('echo'), '🔒 Tenir : Écho reste après le doigt levé');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'couche-echo-tenu.png') });
    await page.tap('.lp-fxk[data-fx="echo"]');
    s = await st();
    ok(!s.effets.gardes.includes('echo'), 'un toucher sur Écho le relâche');
    await page.tap('#lpFxLock');

    // 5. le son sort ; outil de Claude ; ✦ referme
    await page.tap('#lpFxTgt [data-t="all"]');
    const lvl = await page.evaluate(async () => {
      let m = 0;
      for (let i = 0; i < 20; i++) {
        m = Math.max(m, SS.audio.probe().out.peak || 0);
        await new Promise((r) => setTimeout(r, 50));
      }
      return m;
    });
    ok(lvl > 0.01, `le son sort toujours par le module (crête ${lvl.toFixed(3)})`);
    const t = await page.evaluate(() => SS.looperPanel.effects({ x: 0.8, y: 0.2, effet: 'repeat', repetition: '1/16' }));
    await page.waitForTimeout(200);
    n = await nodes();
    ok(t && t.tenus.includes('repeat') && t.repetition === '1/16' && n.hp > 1000, `SS.looperPanel.effects (outil looper({ effets })) : Répéter 1/16 et filtre aigu (${Math.round(n.hp)} Hz)`);
    await page.evaluate(() => SS.looperPanel.effects({ effet: 'repeat', on: false, lacher: true }));
    await page.tap('#lpViews [data-view="pads"]');
    const back = await page.evaluate(() => ({ pads: document.querySelectorAll('.lp-pad').length, att: SS.perfFx.attached(), sel: document.querySelector('#lpSound').hidden }));
    ok(back.pads === 16 && !back.att && !back.sel, `▦ Pads : 16 pads revenus, module débranché (${JSON.stringify(back)})`);
    ok(!errs.length, 'aucune erreur ' + errs.join(' | '));
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await b.close();
    server.close();
  }
})();
