/*
 * Rhythm Wheel du téléphone (telephone.html, tuile de l'accueil ; js/phonewheel.js) :
 *   node tests/e2e/phone-wheel.js [dossier-captures]
 * 1. Accueil : trois tuiles sur une ligne ; la roue s'ouvre en plein écran avec le premier modèle.
 * 2. Toucher un point pose un coup, puis un coup fort, puis l'enlève ; ↶ ; Temps, Coups, aiguille ajoutée.
 * 3. « 5 contre 7 » : les coups partent à intervalles égaux, 7 et 5 par mesure, dans le son programmé.
 * 3 bis. Années 80 : 8 roues, tour de 2 mesures.
 * 4. « Même pas » en pleine lecture : la lecture continue sur le même temps, chaque roue sur sa longueur.
 * 5. Quitter sans garder : la roue est retrouvée ; Envoyer › Garder le rythme seul : chanson dans Mes chansons ; Modifier la rouvre ; Retour
 *    enregistre ses changements.
 * 6. Envoyer : une nouvelle chanson, une scène d'une chanson, le Looper puis la jam, la jam directement.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg' };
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
    const page = await b.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const shot = (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n + '.png') });
    const state = () => page.evaluate(() => SS.phoneWheel.state());
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => {
      window.__hits = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (t, ...a) {
        if (this.buffer) window.__hits.push([t, this.buffer.duration]);
        return start.call(this, t, ...a);
      };
    });
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.waitForSelector('[data-act="wheel"]');

    // 1. accueil et ouverture
    const tiles = await page.evaluate(() => ['looper', 'jam', 'wheel'].map((a) => document.querySelector(`[data-act="${a}"]`)).map((e) => ({ top: e.getBoundingClientRect().top, fits: e.scrollWidth <= e.clientWidth })));
    ok(tiles.every((t) => t.top === tiles[0].top && t.fits), 'Looper, Session jam et Rhythm Wheel sur une ligne');
    await shot('accueil');
    await page.tap('[data-act="wheel"]');
    await page.waitForSelector('.rw');
    const s1 = await state();
    ok(s1.wheels.map((w) => w.n).join() === '16,8,3' && s1.tracks === 4 && s1.same, `premier modèle : roues 16, 8 et 3, 4 aiguilles`);

    // 2. toucher un point (temps 2 de la grande roue), ↶, commandes
    const box = await page.locator('.rw canvas').boundingBox();
    const R = box.width / 2 - 17;
    const at = (n, k) => [box.x + box.width / 2 + R * Math.sin((k / n) * 2 * Math.PI), box.y + box.height / 2 - R * Math.cos((k / n) * 2 * Math.PI)];
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await page.touchscreen.tap(...at(16, 1));
      seen.push((await state()).wheels[0].on[1]);
    }
    ok(seen.join() === '1,2,0', `toucher un point : coup, coup fort, vide (${seen})`);
    await page.tap('[data-rw="undo"]');
    ok((await state()).wheels[0].on[1] === 2, '↶ revient au coup fort');
    await page.tap('[data-rw="undo"]');
    await page.tap('[data-rw="undo"]');
    await page.tap('[data-rw="wheel"][data-i="2"]');
    await page.tap('[data-rw="n"][data-d="1"]');
    await page.tap('[data-rw="hits"][data-d="-1"]');
    await page.tap('[data-rw="addhand"]');
    await page.tap('[data-rw="ins"][data-id="tronc1"]');
    const top = await page.evaluate(() => document.querySelector('.rw-scroll').scrollTop);
    await page.tap('[data-rw="ins"][data-id="guiro"]');
    const sheet = await page.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      return { fams: document.querySelectorAll('.rw-scroll h4').length, volume: r('.rw-vol').bottom <= innerHeight, seen: r('.rw-grid .on').top < r('.rw-scroll').bottom, top: document.querySelector('.rw-scroll').scrollTop };
    });
    ok(sheet.fams === 9 && sheet.volume && sheet.seen && sheet.top >= top, `percussions en 9 familles, la choisie reste visible, volume à l'écran (${JSON.stringify(sheet)})`);
    await page.tap('[data-rw="off"][data-d="1"]');
    await shot('aiguille');
    await page.tap('[data-rw="close"]');
    const s2 = await state();
    ok(s2.wheels[2].n === 4 && s2.wheels[2].on.filter(Boolean).length === 2 && s2.wheels[2].hands[1].ins === 'guiro' && s2.wheels[2].hands[1].off === 3 && s2.tracks === 5, `Temps, Coups, ＋ Aiguille (${JSON.stringify(s2.wheels[2])})`);

    // 3. 5 contre 7 : intervalles égaux dans le son programmé
    await page.tap('[data-rw="models"]');
    await shot('modeles');
    await page.tap('[data-rw="fam"][data-id="jeux"]');
    await page.tap('[data-id="5c7"]');
    await page.waitForFunction(() => SS.audio.heardPos(), null, { timeout: 15000 });
    await page.evaluate(() => (window.__hits = []));
    await page.waitForTimeout(6300);
    const gaps = await page.evaluate(() => {
      const by = {};
      window.__hits.forEach(([t, d]) => (by[d.toFixed(4)] = by[d.toFixed(4)] || []).push(t));
      return Object.values(by).map((l) => l.slice(1).map((t, i) => t - l[i])).map((g) => ({ n: g.length, min: Math.min(...g), max: Math.max(...g) }));
    });
    const near = (x) => gaps.some((g) => g.n >= 6 && Math.abs(g.min - x) < 0.004 && Math.abs(g.max - x) < 0.004);
    // roue de 7 : le 1 (coup fort) a le même enregistrement que les autres ; tour = 3 s à 80 BPM
    ok(gaps.length === 2 && near(3 / 7) && near(3 / 5), `5 contre 7 : coups à ${(3 / 7).toFixed(3)} s et ${(3 / 5).toFixed(3)} s (${JSON.stringify(gaps)})`);

    // 3 bis. années 80 : tour de 2 mesures, 8 roues ; un tour de Sexual Healing dure 8 temps
    await page.tap('[data-rw="models"]');
    await page.tap('[data-rw="fam"][data-id="annees80"]');
    await shot('annees-80');
    await page.tap('[data-id="healing"]');
    await page.waitForTimeout(4000);
    const eighties = await page.evaluate(() => ({ n: document.querySelectorAll('[data-rw="wheel"]').length, fits: document.querySelector('.rw-tabs').scrollWidth <= document.querySelector('.rw-tabs').clientWidth, add: !!document.querySelector('[data-rw="addwheel"]'), two: document.querySelector('[data-rw="same"][data-v="2"]').getAttribute('aria-pressed'), len: SS.audio.playingProject().tracks.map((x) => x.length) }));
    ok(eighties.n === 8 && eighties.fits && !eighties.add && eighties.two === 'true' && eighties.len.every((x) => x === 32), `Sexual Healing : 8 roues à l'écran, 2 mesures (${JSON.stringify(eighties)})`);
    await shot('sexual-healing');
    await page.tap('[data-rw="undo"]');
    await page.waitForTimeout(400);

    // 4. Même pas en lecture
    const s4 = await page.evaluate(async () => {
      const pos = () => SS.audio.tickAt(SS.audio.heardTime());
      const a = pos();
      const t = SS.audio.heardTime();
      document.querySelector('[data-rw="same"][data-v="0"]').click();
      await new Promise((r) => setTimeout(r, 700));
      const d = pos() - a - (SS.audio.heardTime() - t) / (15 / 80);
      return { drift: ((d % 16) + 16) % 16, len: SS.audio.playingProject().tracks.map((x) => x.length), playing: SS.audio.isPlaying() };
    });
    ok((s4.drift < 0.1 || s4.drift > 15.9) && s4.len.join() === '7,5' && s4.playing, `Même pas en lecture : même temps, pistes de 7 et 5 pas (${JSON.stringify(s4)})`);

    // 5. brouillon, Garder, Modifier
    await page.goBack();
    await page.waitForFunction(() => !SS.phoneWheel.isOpen());
    ok(!(await page.evaluate(() => SS.audio.isPlaying())) && (await page.evaluate(() => SS.store.list())).length === 0, 'Retour arrête la lecture ; rien dans Mes chansons');
    await page.tap('[data-act="wheel"]');
    const s5 = await state();
    ok(s5.wheels.map((w) => w.n).join() === '7,5' && !s5.same && s5.tempo === 80, 'rouverte : la roue laissée est retrouvée');
    await page.tap('[data-rw="send"]');
    await shot('envoyer');
    await page.tap('[data-rw="sendto"][data-id="keep"]');
    await page.waitForSelector('.ph-toast:has-text("Mes chansons")');
    await shot('garder');
    await page.tap('[data-rw="back"]');
    await page.waitForSelector('.ph-song .t:text("Rhythm Wheel 1")');
    const s6 = await page.evaluate(async () => {
      const [x] = await SS.store.list();
      const p = JSON.parse(await SS.store.get(x.id));
      return { bars: p.bars, tracks: p.tracks.length, edit: !document.querySelector('#phFoot [data-act="edit"]').disabled };
    });
    ok(s6.bars === 8 && s6.tracks === 2 && s6.edit, `Garder le rythme seul : 8 mesures, 2 pistes, Modifier possible (${JSON.stringify(s6)})`);
    await page.tap('#phFoot [data-act="edit"]');
    await page.waitForSelector('.rw');
    await page.tap('[data-rw="same"][data-v="1"]');
    await page.tap('[data-rw="back"]');
    await page.waitForFunction(async () => {
      const l = await SS.store.list();
      return l.length === 1 && JSON.parse(await SS.store.get(l[0].id)).scenes[0].wheel.same;
    }, null, { timeout: 5000 });
    ok(true, 'Modifier puis Retour : le changement est enregistré dans la même chanson');
    // écoute depuis l'accueil (lecteur pré-calculé du téléphone)
    await page.tap('#phFoot [data-act="play"]');
    await page.waitForSelector('.ph-player', { timeout: 15000 });
    ok(true, 'Écouter depuis Mes chansons');
    if (SHOTS) {
      await page.tap('#phFoot [data-act="play"]');
      await page.tap('[data-act="wheel"]');
      await page.tap('[data-rw="play"]');
      await page.waitForTimeout(4100);
      await shot('roue');
    }
    // 6. envoyer le rythme : une chanson, le Looper, la jam
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.waitForSelector('[data-act="wheel"]');
    const send = async (to) => {
      await page.tap('[data-act="wheel"]');
      await page.waitForSelector('.rw');
      await page.tap('[data-rw="send"]');
      await page.tap(`[data-rw="sendto"][data-id="${to}"]`);
    };
    await send('song');
    await page.waitForSelector('.ph-wsong');
    await shot('scene');
    await page.tap('.ph-wsong [data-ok]');
    await page.waitForSelector('.ph-toast:has-text("Mes chansons")');
    const made = await page.evaluate(async () => {
      for (const x of await SS.store.list()) {
        const p = JSON.parse(await SS.store.get(x.id));
        if (p.phone) return { scenes: p.scenes.length, wheel: Object.keys(p.phone.wheels || {}).join(), tracks: p.tracks.filter((t) => t.band.key === 'drums:wheel').length };
      }
    });
    ok(made && made.scenes === 1 && made.wheel === 'verse' && made.tracks > 0, `Chanson : nouvelle chanson d'une scène (${JSON.stringify(made)})`);
    await page.tap('[data-rw="back"]');
    await send('song');
    await page.waitForSelector('.ph-songsel');
    await page.tap('.ph-wsong [data-sc="verse"]');
    await shot('scene-chanson');
    await page.tap('.ph-wsong [data-ok]');
    await page.waitForSelector('.ph-toast:has-text("Rythme mis dans")');
    ok(true, 'Chanson : rythme mis dans une scène existante');
    await page.tap('[data-rw="back"]');
    await send('looper');
    await page.waitForSelector('.lp-dialog');
    await page.waitForTimeout(600);
    await shot('looper');
    const layers = await page.locator('.lp-dialog').innerText();
    ok((await page.evaluate(() => location.hash)) === '#looper' && /Rythme/.test(layers), 'Looper : le rythme arrive en boucle A');
    await page.tap('#lpToJam');
    await page.waitForURL(/jam\.html/);
    await page.waitForSelector('#jmLayers:not([hidden])');
    ok(true, 'Looper puis ♫ Jam : les couches suivent');
    await page.goto(`http://localhost:${server.address().port}/telephone.html`);
    await page.waitForSelector('[data-act="wheel"]');
    await send('jam');
    await page.waitForURL(/jam\.html/);
    await page.waitForSelector('#jmLayers:not([hidden])');
    const jam = await page.evaluate(() => ({ label: document.querySelector('#jmLayers span').textContent, drums: document.querySelector('[data-mu="drums"]').textContent, on: document.querySelector('[data-mu="drums"]').getAttribute('aria-pressed') }));
    ok(/Mon rythme/.test(jam.label) && /ton rythme joue/.test(jam.drums) && jam.on === 'false', `Session jam : Mon rythme, Batterie du groupe coupée (${JSON.stringify(jam)})`);
    await page.tap('#jmPads button >> nth=8');
    await page.tap('#jmPlay').catch(() => {});
    await page.waitForTimeout(3000);
    const heard = await page.evaluate(() => {
      const p = SS.audio.playingProject();
      return p ? p.tracks.filter((t) => t.looperId && t.steps.some((v) => v > 0)).length : 0;
    });
    ok(heard > 0, `Session jam : le rythme joue (${heard} pistes)`);
    await shot('jam');
    // prise sans solo : la chanson créée garde le rythme
    await page.tap('#jmRec');
    await page.waitForTimeout(5500);
    await page.tap('#jmRec');
    await page.waitForSelector('.jm-keep', { timeout: 10000 });
    await page.tap('.jm-keep');
    await page.waitForURL(/index\.html/);
    const kept = await page.evaluate(async () => {
      for (const x of await SS.store.list()) {
        const p = JSON.parse(await SS.store.get(x.id));
        if (/^Jam du/.test(p.title)) return p.tracks.filter((t) => t.type === 'drum' && !t.band && p.scenes[0].data[t.id].steps.some((v) => v > 0)).length;
      }
      return -1;
    });
    ok(kept > 0, `Créer la chanson : le rythme y est (${kept} pistes)`);
    ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  } finally {
    await b.close();
    server.close();
  }
})();
