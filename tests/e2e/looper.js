/*
 * Test de bout en bout : Looper (js/looper.js, js/looperpanel.js).
 *   node tests/e2e/looper.js [dossier des captures]
 * 1. Menu principal → Looper… : fenêtre ouverte, nouvelle scène « Looper 1 » où la piste de la chanson se tait.
 * 2. Gros bouton (Espace), longueur 1 mesure sans décompte : les touches Q S F jouent les pads de la batterie ; la
 *    boucle se ferme seule au bout d'une mesure : couche « Batterie 1 » (une piste par élément frappé, notes écrites).
 * 3. Basse : ＋ Ajouter, quelques notes, garder : couche « Basse 1 ». ↶ la retire, ↷ la remet, M la coupe.
 * 4. → Chanson : la scène entre dans l'arrangement ; fermer puis rouvrir depuis cette scène retrouve les couches.
 * 4 bis. Éditeur de la couche de basse : ✏ glisser pose des notes, toucher une note la garde, ⌫ (touche E) l'efface,
 *    clic droit efface.
 * 5. Micro (micro factice de Chromium) : ▶ puis ＋ Ajouter enregistre une boucle entière au micro : couche « Micro 1 »
 *    = une piste Échantillonneur (une seule tranche jouée au début de la boucle, seulement dans cette scène).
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
const OUT = process.argv[2] || process.env.SHOTS || null;

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: OUT ? 2 : 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const origin = `http://localhost:${server.address().port}`;
    const song = {
      format: 'stepseq', version: 1, title: 'Looper', tempo: 120, bars: 2,
      tracks: [{ id: 'lead', type: 'instrument', name: 'Lead', family: 'lead', instrument: 'syn_sub', volume: 0.7, events: [{ step: 0, len: 4, notes: [60], vel: 0.8 }] }],
      scenes: [], song: [],
    };
    await page.addInitScript((p) => {
      if (sessionStorage.getItem('seed')) return;
      sessionStorage.setItem('seed', '1');
      localStorage.setItem('stepseq.autosave', JSON.stringify(p));
      localStorage.setItem('ss.diagMode', '0');
      localStorage.setItem('stepseq.looper', JSON.stringify({ len: 1, count: false, click: true, quant: true }));
    }, song);
    await page.goto(origin + '/index.html');
    await page.waitForFunction(() => window.SS && SS.looperPanel);
    const proj = (fn) => page.evaluate(fn);

    // 1. ouvrir
    await page.click('#appMenuBtn');
    await page.click('#looperBtn');
    await page.waitForSelector('.lp-dialog[open]');
    const s1 = await proj(() => {
      const p = SS.claudeTools._project();
      const sc = SS.currentScene(p);
      return { name: sc.name, scenes: p.scenes.length, mute: !!(sc.mute && sc.mute.lead), big: document.querySelector('#lpBigT').textContent };
    });
    ok(s1.name === 'Looper 1' && s1.scenes === 2 && s1.mute, `scène « Looper 1 » créée, la piste de la chanson s'y tait (${JSON.stringify(s1)})`);
    ok(/Enregistrer/.test(s1.big), 'gros bouton : ● Enregistrer');

    // 2. 1re prise : 1 mesure à 120 = 2 s
    await page.keyboard.press('Space');
    await page.waitForFunction(() => SS.audio.isPlaying() && SS.audio.stepAt(SS.audio.heardTime()) > 0.5, null, { timeout: 10000 });
    for (const k of ['KeyA', 'KeyF', 'KeyS', 'KeyF', 'KeyA', 'KeyF', 'KeyS', 'KeyF']) {
      await page.keyboard.down(k);
      await page.waitForTimeout(60);
      await page.keyboard.up(k);
      await page.waitForTimeout(150);
    }
    await page.waitForFunction(() => SS.looperPanel.state().mode === 'play', null, { timeout: 5000 });
    const s2 = await proj(() => {
      const st = SS.looperPanel.state();
      const p = SS.claudeTools._project();
      const t = p.tracks.filter((x) => x.name.startsWith('Batterie 1'));
      return { st, bars: p.bars, tracks: t.map((x) => x.name), hits: t.reduce((a, x) => a + x.steps.filter((v) => v > 0).length, 0) };
    });
    ok(s2.st.couches.length === 1 && s2.st.couches[0].nom === 'Batterie 1', `la boucle se ferme seule : couche « Batterie 1 » (${JSON.stringify(s2.st.couches)})`);
    ok(s2.bars === 1 && s2.tracks.length === 3 && s2.hits >= 5, `1 mesure, une piste par élément frappé (${s2.tracks.join(', ')}), ${s2.hits} coups écrits`);

    // 3. couche de basse par-dessus
    await page.click('#lpTabs [data-s="bass"]');
    await page.click('#lpBig');
    ok((await proj(() => SS.looperPanel.state().mode)) === 'dub', '＋ Ajouter : une couche s’enregistre par-dessus');
    for (const k of ['KeyZ', 'KeyX', 'KeyC']) {
      await page.keyboard.down(k);
      await page.waitForTimeout(200);
      await page.keyboard.up(k);
      await page.waitForTimeout(150);
    }
    if (OUT) await page.screenshot({ path: path.join(OUT, 'looper-ajoute.png') });
    await page.click('#lpBig');
    const s3 = await proj(() => {
      const p = SS.claudeTools._project();
      const b = p.tracks.find((x) => x.name === 'Basse 1');
      return { st: SS.looperPanel.state(), notes: b ? b.events.length : 0 };
    });
    ok(s3.st.mode === 'play' && s3.st.couches.length === 2 && s3.notes >= 2, `couche « Basse 1 » gardée (${s3.notes} notes), la boucle continue`);
    await page.click('#lpUndo');
    ok((await proj(() => SS.looperPanel.state().couches.length)) === 1, '↶ retire la dernière couche');
    await page.click('#lpRedo');
    ok((await proj(() => SS.looperPanel.state().couches.map((c) => c.nom).join())) === 'Batterie 1,Basse 1', '↷ la remet');
    await page.click('.lp-layer[data-i="1"] [data-a="m"]');
    ok(await proj(() => SS.looperPanel.state().couches[1].muette), 'M coupe la couche');
    await page.waitForTimeout(600);
    if (OUT) await page.screenshot({ path: path.join(OUT, 'looper.png') });

    // 4. → Chanson, fermer, rouvrir
    await page.click('#lpToSong');
    await page.waitForFunction(() => !SS.audio.isPlaying(), null, { timeout: 3000 }).catch(() => {});
    const s4 = await proj(() => {
      const p = SS.claudeTools._project();
      return { open: SS.looperPanel.isOpen(), inSong: p.song.some((b) => b.scene === p.current), playing: SS.audio.isPlaying() };
    });
    ok(!s4.open && s4.inSong && !s4.playing, `→ Chanson : la scène est dans l'arrangement, fenêtre fermée, lecture arrêtée (${JSON.stringify(s4)})`);
    await page.click('#appMenuBtn');
    await page.click('#looperBtn');
    const s5 = await proj(() => SS.looperPanel.state());
    ok(s5.scene === 'Looper 1' && s5.couches.length === 2 && /Lecture/.test(await page.textContent('#lpBigT')), 'rouvert depuis sa scène : mêmes couches, ▶ Lecture');

    // 4 bis. éditeur de la couche de basse : ✏ glisser pose des notes, toucher une note la garde ; ⌫ (touche E) l'efface ; clic droit efface
    await proj(() => SS.looperPanel.edit('Basse 1'));
    await page.waitForSelector('.le-ed');
    // on compte les notes, pas les événements : une note effacée d'un accord laisse son événement
    const notes = () => proj(() => SS.looperPanel.tracksOf('Basse 1')[0].events.reduce((a, e) => a + e.notes.length, 0));
    const n0 = await notes();
    const row = page.locator('.le-row:not(:has(.le-note)) >> nth=0 >> .le-cells');
    const box = await row.boundingBox();
    const x = (i) => box.x + (box.width * (i + 0.5)) / 16;
    await page.mouse.move(x(0), box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 0; i < 16; i++) await page.mouse.move(x(i), box.y + box.height / 2, { steps: 2 });
    await page.mouse.up();
    const n1 = await notes();
    await page.click('.le-note >> nth=0');
    const n2 = await notes();
    await page.keyboard.press('e');
    const er = await proj(() => SS.looperPanel.state().crayon);
    await page.click('.le-note >> nth=0');
    const n3 = await notes();
    await page.keyboard.press('e');
    await page.click('.le-note >> nth=0', { button: 'right' });
    const n4 = await notes();
    if (OUT) await page.screenshot({ path: path.join(OUT, 'looper-editer-basse.png') });
    ok(n1 > n0 && n2 === n1 && er === 'effacer' && n3 === n1 - 1 && n4 === n3 - 1, `éditeur ✏ ⌫ (basse) : glisser pose ${n0}→${n1}, toucher garde, ⌫ efface ${n3}, clic droit ${n4}`);
    const pitches = () => proj(() => SS.looperPanel.tracksOf('Basse 1')[0].events.flatMap((e) => e.notes).join());
    const before = await pitches();
    await page.click('.le-trans [data-tr="1"]');
    await page.click('.le-trans [data-tr="1"]');
    const up = await pitches();
    const shown = await page.textContent('.le-moved');
    await page.click('.le-head [data-a="undo"]');
    await page.click('.le-head [data-a="undo"]');
    const back = await pitches();
    const plus = before.split(',').map((m) => +m + 2).join();
    ok(up === plus && shown === '+2' && back === before && (await page.textContent('.le-moved')) === '0', `Transposer : ＋ ½ ton deux fois (${before} → ${up}, ${shown}), ↶ revient`);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    await page.click('.le-ok');

    // 5. couche au micro
    await page.click('#lpTabs [data-s="mic"]');
    ok(await page.isVisible('.lp-vu'), 'onglet Micro : vumètre à la place des pads');
    await page.click('#lpBig'); // ▶
    await page.waitForTimeout(300);
    await page.click('#lpBig'); // ＋ Ajouter : une boucle entière au micro
    await page.waitForFunction(() => {
      const p = SS.claudeTools._project();
      return p.tracks.some((t) => SS.isSampler(t) && t.name === 'Micro 1');
    }, null, { timeout: 15000 }).catch(() => {});
    const s6 = await proj(() => {
      const p = SS.claudeTools._project();
      const t = p.tracks.find((x) => SS.isSampler(x) && x.name === 'Micro 1');
      const sc = SS.currentScene(p);
      const others = p.scenes.filter((x) => x !== sc).every((x) => !t || (x.mute && x.mute[t.id]) || !(x.tracks || {})[t.id]);
      return { st: SS.looperPanel.state(), t: t && { mode: t.sampler.mode, slices: t.sampler.slices, ev: t.events.length, lib: t.sampler.src.lib }, others };
    });
    ok(s6.t && s6.t.mode === 'tranches' && s6.t.ev === 1 && s6.t.lib === 'user' && s6.st.couches.length === 3 && s6.st.couches[2].source === 'mic', `couche « Micro 1 » : piste Échantillonneur (${JSON.stringify(s6.t)})`);
    if (OUT) await page.screenshot({ path: path.join(OUT, 'looper-micro.png') });
    ok(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  } finally {
    await browser.close();
    server.close();
  }
})();
