/*
 * Looper du téléphone (telephone.html, bouton « Looper » de l'accueil ; js/phonelooper.js) :
 *   node tests/e2e/phone-looper.js [dossier-captures]
 * 1. Accueil → Looper : la fenêtre du Looper prend tout l'écran, scène « Looper 1 ».
 * 2. Gros bouton, 1 mesure sans décompte, pads touchés au doigt : la boucle se ferme seule, couche « Batterie 1 ».
 * 2 bis. Page bloquée 3 s (retour d'une autre application) : les pas manqués sont sautés, pas joués en paquet.
 * 2 ter. Page cachée 1 s puis revenue : sortie audio rouverte et moteur réparé, la boucle continue.
 * 3. ✓ Garder : la chanson « Looper 1 » est dans Mes chansons (avec sa scène et ses pistes).
 * 4. Modifier sur cette chanson rouvre le Looper avec sa couche ; double toucher = éditeur (✏ toucher un coup le garde,
 *    glisser le long d’une ligne pose, ⌫ glisser efface, un seul ↶) ; le bouton Retour du téléphone le ferme.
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
      localStorage.setItem('stepseq.looper', JSON.stringify({ len: 1, count: false, click: true, quant: true }));
    });
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.waitForSelector('[data-act="looper"]');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'telephone-accueil.png') });
    const jam = await page.evaluate(() => {
      const a = document.querySelector('[data-act="looper"]').getBoundingClientRect();
      const b = document.querySelector('[data-act="jam"]');
      const r = b && b.getBoundingClientRect();
      return { has: !!b, same: !!r && Math.abs(r.top - a.top) < 2 && r.left > a.right };
    });
    ok(jam.has && jam.same, `bouton « Session jam » à côté de « Looper » sur l'accueil : ${JSON.stringify(jam)}`);

    // 1. ouvrir
    await page.click('[data-act="looper"]');
    await page.waitForSelector('.lp-dialog[open]');
    const s1 = await page.evaluate(() => ({ st: SS.looperPanel.state(), w: document.querySelector('.lp-dialog').getBoundingClientRect().width, label: document.querySelector('#lpToSong').textContent }));
    ok(s1.st.scene === 'Looper 1' && s1.w >= 380 && /Garder/.test(s1.label), `Looper ouvert en plein écran, scène « Looper 1 », bouton ${s1.label}`);

    // 2. première couche aux pads
    await page.tap('#lpBig');
    await page.waitForFunction(() => SS.looperPanel.state().mode === 'rec', null, { timeout: 5000 }).catch(() => {});
    await page.waitForFunction(() => SS.audio.stepAt(SS.audio.heardTime()) >= 0, null, { timeout: 5000 }).catch(() => {});
    for (const i of [0, 3, 1, 3]) {
      await page.tap(`.lp-pad >> nth=${i}`);
      await page.waitForTimeout(250);
    }
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'telephone-looper.png') });
    await page.waitForFunction(() => SS.looperPanel.state().couches.length === 1, null, { timeout: 6000 }).catch(() => {});
    const s2 = await page.evaluate(() => SS.looperPanel.state());
    ok(s2.couches.length === 1 && s2.couches[0].nom === 'Batterie 1' && s2.couches[0].pistes.length >= 2, `la boucle se ferme seule : ${JSON.stringify(s2.couches)}`);

    // 2 bis. Retour d'une autre application (page bloquée 3 s) : les pas manqués sont sautés, pas joués d'un coup
    const s2b = await page.evaluate(async () => {
      const before = SS.audio.probe().scheduling;
      const t = performance.now();
      while (performance.now() - t < 3000) {} // fil bloqué : comme un téléphone qui a endormi la page
      await new Promise((r) => setTimeout(r, 100));
      const after = SS.audio.probe().scheduling;
      return { skipped: after.skipped - before.skipped, late: after.lateSteps - before.lateSteps, playing: SS.audio.isPlaying() };
    });
    ok(s2b.skipped >= 10 && s2b.late <= 4 && s2b.playing, `au retour, les pas manqués sont sautés au lieu de partir en paquet (${JSON.stringify(s2b)})`);

    // 2 ter. Autre onglet ou autre application pendant 1 s : au retour, moteur remis à neuf, la boucle continue
    const s2t = await page.evaluate(async () => {
      const set = (v) => {
        Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      const w0 = SS.audio.probe().scheduling.wakes;
      set('hidden');
      await new Promise((r) => setTimeout(r, 1000));
      set('visible');
      await new Promise((r) => setTimeout(r, 800));
      const p = SS.audio.probe();
      delete document.visibilityState;
      return { wakes: p.scheduling.wakes - w0, state: p.state, playing: p.playing, out: p.out.peak > 0.001 };
    });
    ok(s2t.wakes === 1 && s2t.state === 'running' && s2t.playing && s2t.out, `retour d'un autre onglet : sortie rouverte, la boucle joue (${JSON.stringify(s2t)})`);

    // 3. Garder → Mes chansons
    await page.tap('#lpToSong');
    await page.waitForFunction(() => !SS.looperPanel.isOpen(), null, { timeout: 3000 }).catch(() => {});
    await page.waitForSelector('.ph-song .t:text("Looper 1")', { timeout: 5000 }).catch(() => {});
    const s3 = await page.evaluate(async () => {
      const list = await SS.store.list();
      const s = list.find((x) => x.title === 'Looper 1');
      const p = s && JSON.parse(await SS.store.get(s.id));
      return { found: !!s, home: location.hash === '', tracks: p ? p.tracks.length : 0, song: p ? p.song.length : 0, playing: SS.audio.isPlaying(), edit: !document.querySelector('#phFoot [data-act="edit"]').disabled };
    });
    ok(s3.found && s3.home && s3.tracks >= 2 && s3.song === 1 && !s3.playing && s3.edit, `✓ Garder : « Looper 1 » dans Mes chansons (${JSON.stringify(s3)})`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'telephone-mes-chansons.png') });

    // 4. Modifier rouvre le Looper ; Retour le ferme
    await page.tap('#phFoot [data-act="edit"]');
    await page.waitForSelector('.lp-dialog[open]');
    const s4 = await page.evaluate(() => SS.looperPanel.state());
    ok(s4.scene === 'Looper 1' && s4.couches.length === 1, 'Modifier rouvre le Looper avec sa couche ' + JSON.stringify(s4));

    // 4 bis. Double toucher sur la couche (à l'arrêt) : son éditeur ; un coup ajouté, ↶ le retire, ✓ OK revient
    await page.tap('#lpViews [data-view="mix"]');
    const lname = page.locator('.lp-layer >> nth=0 >> .lp-lname');
    await lname.tap();
    await page.waitForTimeout(120);
    await lname.tap();
    await page.waitForSelector('.le-ed', { timeout: 3000 });
    const hits = () => page.evaluate(() => document.querySelectorAll('.le-cell.x, .le-cell.o, .le-cell.d').length);
    const h0 = await hits();
    const free = await page.evaluate(() => [...document.querySelectorAll('.le-row .le-cell')].findIndex((c) => !/ (x|o|d)\b/.test(c.className)));
    await page.tap(`.le-row .le-cell >> nth=${free}`);
    const h1 = await hits();
    await page.tap('.le-head [data-a="undo"]');
    const h2 = await hits();
    ok(h0 > 0 && h1 === h0 + 1 && h2 === h0, `éditeur de couche : ${h0} coups, +1 au toucher, ↶ le retire (${h0}/${h1}/${h2})`);

    // 4 ter. ✏ Écrire / ⌫ Effacer : toucher un coup en ✏ le garde, glisser le long d'une ligne pose ou efface, un seul ↶ par geste
    const firstHit = await page.evaluate(() => [...document.querySelectorAll('.le-row .le-cell')].findIndex((c) => / (x|o|d)\b/.test(c.className)));
    await page.tap(`.le-row .le-cell >> nth=${firstHit}`);
    ok((await hits()) === h0, '✏ : toucher un coup existant ne l’efface plus');
    const swipe = async (row, from, to) => {
      const box = await page.locator(`.le-row >> nth=${row} >> .le-cells`).boundingBox();
      const x = (i) => box.x + (box.width * (i + 0.5)) / 16;
      const y = box.y + box.height / 2;
      await page.mouse.move(x(from), y);
      await page.mouse.down();
      for (let i = from; i <= to; i++) await page.mouse.move(x(i), y, { steps: 2 });
      await page.mouse.up();
    };
    const rows = await page.evaluate(() => document.querySelectorAll('.le-row').length);
    await swipe(rows - 1, 0, 15);
    const h3 = await hits();
    await page.tap('.le-bars [data-a="erase"]');
    const erasing = await page.evaluate(() => SS.looperPanel.state().crayon === 'effacer' && document.querySelector('.le-ed').classList.contains('erase'));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-effacer.png') });
    await swipe(rows - 1, 0, 15);
    const h4 = await hits();
    await page.tap('.le-head [data-a="undo"]');
    const h5 = await hits();
    ok(h3 > h0 && erasing && h4 < h3 && h5 === h3, `glisser : ✏ pose (${h0}→${h3}), ⌫ efface (${h4}), un seul ↶ (${h5})`);
    await page.tap('.le-bars [data-a="write"]');
    // 4 quater. ＋ Instrument : les 16 pads ajoutent ou retirent une piste, ↶ ↷ remettent tout
    const lanes = () => page.evaluate(() => [...document.querySelectorAll('.le-cells')].map((c) => `${c.dataset.k}:${c.querySelectorAll('.x, .o, .d').length}`).join(' '));
    const l0 = await lanes();
    ok(!(await page.evaluate(() => !!document.querySelector('.le-sheet:not([hidden])'))), 'le double toucher d’ouverture n’ouvre pas les pads tout seul');
    await page.tap('.le-add');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-instruments.png') });
    const off = await page.evaluate(() => document.querySelector('.le-pad:not(.on)').dataset.inst);
    await page.tap(`[data-inst="${off}"]`);
    const l1 = await lanes();
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-instrument-ajoute.png') });
    const gone = await page.evaluate((keep) => [...document.querySelectorAll('.le-pad.on')].find((p) => p.dataset.inst !== keep && p.querySelector('small')).dataset.inst, off);
    await page.tap(`[data-inst="${gone}"]`);
    const l2 = await lanes();
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'looper-instrument-retire.png') });
    await page.tap('.le-note-msg [data-a="undo"]');
    const l3 = await lanes();
    await page.tap('.le-head [data-a="redo"]');
    const l4 = await lanes();
    await page.tap('.le-head [data-a="undo"]');
    await page.tap('.le-head [data-a="undo"]');
    const l5 = await lanes();
    ok(l1.includes(`${off}:0`) && !l0.includes(`${off}:`) && !l2.includes(`${gone}:`) && l3 === l1 && l4 === l2 && l5 === l0, `instruments : +${off}, −${gone}, ↶ ↷ (${l0} → ${l1} → ${l2} → ${l5})`);
    // un instrument ajouté sans coup reste après ✓ OK
    await page.tap(`[data-inst="${off}"]`);
    await page.tap('.le-sheet [data-a="done"]');
    await page.tap('.le-ok');
    const kept = await page.evaluate(() => SS.looperPanel.tracksOf(SS.looperPanel.state().couches[0].nom).map((t) => t.sound));
    ok(kept.includes(off), `✓ OK garde l'instrument ajouté (${kept})`);
    await lname.tap();
    await page.waitForTimeout(120);
    await lname.tap();
    await page.waitForSelector('.le-ed', { timeout: 3000 });
    await page.tap('.le-ok');
    ok(!(await page.evaluate(() => !!document.querySelector('.le-ed'))) && (await page.evaluate(() => SS.looperPanel.isOpen())), '✓ OK revient au Looper');
    await page.goBack();
    await page.waitForFunction(() => !SS.looperPanel.isOpen(), null, { timeout: 3000 }).catch(() => {});
    ok(!(await page.evaluate(() => SS.looperPanel.isOpen())), 'le bouton Retour ferme le Looper');
    ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  } finally {
    await b.close();
    server.close();
  }
})();
