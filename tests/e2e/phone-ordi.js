/*
 * Aller-retour téléphone ↔ ordinateur (js/phonepc.js, js/phonepcui.js), avec les deux vraies pages :
 *   node tests/e2e/phone-ordi.js [dossier-captures]
 *  1. chanson du téléphone ouverte et renommée sur l'ordinateur : au retour, elle est encore « du téléphone » ;
 *  2. basse et cordes écrites sur l'ordinateur : icône d'écran, Modifier sans avertissement, « De l'ordinateur » ;
 *  3. un motif changé au téléphone : le reste (notes de l'ordinateur, cordes) ne bouge pas, et l'ordinateur la relit ;
 *  4. page rechargée juste après un geste : la chanson de l'ordinateur est retrouvée et enregistrée ;
 *  5. modèle de l'assistant à plus de six musiciens : tous là, le tableau défile, rien ne change sans geste ;
 *  6. « Plus » : cette chanson part dans le Looper ou la Session jam.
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const URL = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const errs = [];
  let page = null;
  const open = async (name) => {
    if (page) await page.close();
    page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.goto(URL + name);
  };
  const phone = async () => {
    await open('telephone.html');
    await page.waitForSelector('[data-act="new"]');
    await wait(700);
  };
  const stored = (id) => page.evaluate(async (i) => JSON.parse(await SS.store.get(i)), id);
  /** La chanson ouverte sur l'ordinateur, fn(StepSeq) joué, puis enregistrée par la page elle-même. */
  const onPc = async (id, fn) => {
    const json = JSON.stringify(await stored(id));
    await page.evaluate((s) => localStorage.setItem('stepseq.autosave', s), json);
    await open('index.html?full=1');
    await page.setViewportSize({ width: 1400, height: 860 });
    await wait(1800);
    const out = await page.evaluate(fn);
    await wait(2200);
    await page.setViewportSize({ width: 390, height: 760 });
    return out;
  };
  const shot = async (n) => SHOTS && (await wait(250), page.screenshot({ path: path.join(SHOTS, `${n}.png`) }));
  const c = (act, more = '') => page.click(`[data-act="${act}"]${more}`);
  const saved = () => page.waitForSelector('.ph-saved.ok');
  const has = async (q) => !!(await page.$(q));
  const text = async (q) => ((await page.$(q)) ? (await page.textContent(q)).replace(/\s+/g, ' ').trim() : '');
  const sel = async (id) => {
    await page.click(`.ph-song[data-id="${id}"]`);
    await wait(500); // pas un double toucher
  };
  const goTo = async (step) => {
    for (let i = 0; i < 6 && (await page.evaluate(() => location.hash)) !== '#' + step; i++) {
      await c('next');
      await wait(120);
    }
  };
  /** Ce que jouent les pistes d'un nom donné, scène par scène. */
  const notes = (d, name) => JSON.stringify(d.tracks.filter((t) => t.name === name).map((t) => d.scenes.map((s) => [s.name, (s.data || {})[t.id]])));

  const music = (x) => JSON.stringify([x.tempo, x.song, x.tracks.map((t) => [t.name, t.instrument, t.volume, t.mix, t.fx]), x.scenes.map((sc) => [sc.name, sc.bars, sc.mute, sc.data])]);

  // 1. du téléphone à l'ordinateur et retour, sans rien y changer
  await phone();
  await c('new');
  await c('style');
  await c('tempo', '[data-d="1"]');
  await goTo('parties');
  await saved();
  const id = await page.evaluate(async () => (await SS.store.list())[0].id);
  const before = await stored(id);
  ok(before.phoneHere && before.phoneSig && !before.phoneSrc, 'enregistrée par le téléphone avec son empreinte');
  await onPc(id, () => {
    const t = /** @type {HTMLInputElement} */ (document.querySelector('#title'));
    t.value = 'Aller-retour';
    t.dispatchEvent(new Event('input'));
  });
  let d = await stored(id);
  ok(d.title === 'Aller-retour' && !d.phoneHere && !!d.phone, 'ouverte et renommée sur l’ordinateur : la recette la suit');
  await phone();
  ok(!(await has('.ph-song .ph-pc')), 'au retour, rien n’a changé : pas d’icône d’écran');

  // 2. l'ordinateur écrit une basse et ajoute des cordes
  const pc = await onPc(id, () => {
    const st = window.StepSeq.etat();
    const bass = st.pistes.find((t) => /basse/i.test(t.nom));
    const sc = (st.scenes.find((s) => /couplet/i.test(s.nom)) || st.scenes[0]).nom;
    const a = window.StepSeq.ecrireNotes({ piste: bass.id, scene: sc, notes: [0, 3, 6, 10, 16, 19, 22, 26].map((pas, i) => ({ pas, note: i % 3 ? 'E2' : 'A2', dur: 3, vel: 0.8 })) });
    const s = window.StepSeq.ajouterPiste({ role: 'cordes', nom: 'Cordes' });
    const v = window.StepSeq.ecrireNotes({ piste: s.id, scene: sc, notes: [{ pas: 0, note: ['A3', 'C4', 'E4'], dur: 16 }, { pas: 16, note: ['F3', 'A3', 'C4'], dur: 16 }] });
    return { sc, bass: bass.nom, ok: a.ok && s.ok && v.ok, msg: [a, s, v].map((x) => x.message || x.erreur).join(' | ') };
  });
  ok(pc.ok, `sur l’ordinateur : ${pc.msg}`);
  d = await stored(id);
  await phone();
  ok((await page.getAttribute('.ph-song .ph-pc', 'aria-label')) === 'Retouchée sur l’ordinateur', 'icône d’écran dans Mes chansons');
  await sel(id);
  await shot('1-mes-chansons');
  await c('edit');
  await page.waitForFunction(() => location.hash === '#tempo');
  ok(!(await has('.ph-veil')), 'Modifier ouvre la chanson, sans avertissement');
  await goTo('musiciens');
  const mus = await page.$$eval('.ph-mus .t', (l) => l.map((x) => x.textContent));
  ok(mus.includes('Cordes'), `les musiciens : ${mus.join(', ')}`);
  await shot('2-musiciens');
  await goTo('parties');
  const cells = await page.$$eval('.ph-mxc.pc', (l) => l.map((x) => x.getAttribute('aria-label')));
  ok(cells.length >= 2 && cells.some((x) => /^Basse/.test(x)) && cells.some((x) => /^Cordes/.test(x)), `cases de l’ordinateur : ${cells.join(' · ')}`);
  await shot('3-qui-joue-quoi');

  // 3. les écrans du musicien ; un motif changé, le reste gardé
  await page.click('.ph-mxc.pc[aria-label^="Cordes"]');
  ok((await text('.ph-pcmo.on')) === 'De l’ordinateur' && /Modèle.*Varier.*Ne joue pas/.test(await text('.ph-trio')), 'Cordes : une Nappe, « De l’ordinateur » en tête de ses motifs');
  await shot('4-cordes');
  await page.goBack();
  await page.click('.ph-mxc.pc[aria-label^="Basse"]');
  ok(await has('.ph-pcmo.on'), 'Basse : la carte est choisie');
  await shot('5-basse');
  await c('tab', '[data-tab="pas"]');
  ok((await page.$$('#phBody .ph-map button, #phBody [data-pst], #phBody [data-act="kpst"]')).length > 0, 'Pas s’ouvre sur ses notes');
  await c('tab', '[data-tab="motifs"]');
  await page.click('.ph-mo:not(.ph-pcmo)[data-act="motif"]');
  ok((await has('.ph-pcmo')) && !(await has('.ph-pcmo.on')), 'un autre motif : la carte reste en tête');
  await saved();
  let n = await stored(id);
  ok(notes(n, 'Cordes') === notes(d, 'Cordes') && notes(n, pc.bass) !== notes(d, pc.bass), 'seule la basse a changé, les cordes sont intactes');
  ok(n.phoneHere && !!n.phoneSrc && !!n.phone.pc, 'la chanson de l’ordinateur voyage avec la recette');
  await c('motif', '.ph-pcmo');
  await wait(1000);
  await saved();
  n = await stored(id);
  ok(notes(n, pc.bass) === notes(d, pc.bass), 'toucher la carte remet la partie de l’ordinateur');
  // le musicien ouvert passe en direct (js/phonelive.js) : le moteur ne joue que lui
  await page.waitForFunction(() => SS.audio.heardPos(), null, { timeout: 25000, polling: 200 }).catch(() => {});
  ok(await page.evaluate(() => !!document.querySelector('[data-act="stop"]') && !!SS.audio.heardPos()), 'la scène tourne en boucle, la basse de l’ordinateur en direct');
  await c('stop');

  // 4. rechargée juste après un geste
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await page.waitForFunction(() => location.hash === '#tempo');
  await c('tempo', '[data-d="1"]');
  await phone();
  await wait(900);
  n = await stored(id);
  ok(n.tempo === d.tempo + 1 && notes(n, 'Cordes') === notes(d, 'Cordes'), `page rechargée aussitôt : tempo ${n.tempo} gardé, cordes aussi`);
  // ♪ Sons d'une chanson de l'ordinateur, depuis Mes chansons ; arrêtée pendant que la feuille s'ouvre : rien
  await sel(id);
  await c('play');
  await page.waitForSelector('[data-act="songsnd"]');
  await page.evaluate(() => {
    const q = (a) => /** @type {HTMLElement} */ (document.querySelector(`#phFoot [data-act="${a}"]`));
    q('songsnd').click();
    q('play').click();
  });
  await wait(800);
  ok(!(await has('.ph-sndsheet')), 'chanson arrêtée pendant l’ouverture de ♪ Sons : pas de feuille');
  await c('play');
  await c('songsnd');
  await page.waitForSelector('.ph-livesnd');
  await page.click('.ph-sndmu:has-text("Basse")');
  await page.click('.ph-livesnd .sp-pk[data-tok="syn_sub"]');
  await c('sndclose');
  await page.waitForFunction(async (i) => JSON.parse(await SS.store.get(i)).tracks.some((t) => t.instrument === 'syn_sub'), id, { timeout: 15000, polling: 300 });
  const s2 = await stored(id);
  ok(notes(s2, 'Cordes') === notes(d, 'Cordes') && notes(s2, pc.bass) === notes(d, pc.bass), '♪ Sons : la basse change de son, les notes de l’ordinateur restent');
  const again = await onPc(id, () => window.StepSeq.etat());
  ok(again.pistes.some((t) => t.nom === 'Cordes') && again.tempo === d.tempo + 1, 'l’ordinateur la rouvre avec ses cordes');

  // 5. un modèle de l'assistant à plus de six musiciens
  await phone();
  const big = await page.evaluate(async () => {
    const B = SS.Band;
    const all = B.STYLES.flatMap((st) => st.presets.map((p) => ({ ...p, style: st.id }))).filter((p) => SS.BandSongs[p.id] && p.musicians);
    const p = all.find((x) => x.musicians.filter((m) => !m.injected).length >= 8 && (!x.timeSig || x.timeSig[0] === 4));
    if (!p) return null;
    const proj = SS.newProject();
    Object.assign(proj, { id: 'modele01', title: p.name || p.id, tempo: p.tempo });
    const add = (m, o, key) => proj.tracks.push({ ...SS.newTrack({ ...o, name: key }, proj), band: { style: p.style, preset: p.id, musician: m.id, key } });
    p.musicians.filter((m) => !m.injected).forEach((m) => {
      const cat = m.cat || B.ROLES[m.role].cat || 'mono';
      if (m.kits) return m.pieces.forEach((pc) => add(m, B.pieceOpts(m.kits[0], pc).opts, `${m.role}:${pc.split('@')[0]}`));
      if (m.horns) return SS.horns.players(m.form).forEach((x) => add(m, { ...B.choiceOpts(x.tok, 'mono'), category: 'mono' }, 'horns:' + x.key));
      add(m, { ...B.choiceOpts((m.pick || []).find((x) => !x.startsWith('j:')) || 'piano', cat), category: cat }, m.role);
    });
    const res = SS.bandSong.build(SS.BandSongs[p.id], p.id, proj.tracks);
    proj.scenes = res.scenes.map((sc) => ({ ...sc, spans: undefined }));
    proj.song = res.song;
    SS.loadScene(proj, proj.scenes[0].id, { commit: false });
    await SS.store.put(proj, SS.serialize(proj));
    return p.id;
  });
  ok(!!big, `modèle : ${big}`);
  if (big) {
    const src = await stored('modele01');
    await phone();
    await sel('modele01');
    await shot('6-modele-mes-chansons');
    await c('edit');
    await page.waitForFunction(() => location.hash === '#tempo');
    await goTo('musiciens');
    await shot('7-modele-musiciens');
    // le son de l'ordinateur, un autre, puis ↶
    const snd = () => page.$eval('.ph-snd[data-id="bass"]', (x) => ({ name: x.querySelector('span').textContent, pc: !!x.querySelector('.ph-pc') }));
    const was = await snd();
    await c('snd', '[data-id="bass"]');
    const first = await page.$eval('.sp-row.on', (x) => x.textContent);
    await page.click('.sp-row:not(.on) .sp-pk');
    const now = await snd();
    ok(was.pc && first.includes(was.name) && first.includes('De l’ordinateur') && !now.pc && now.name !== was.name, `Basse : « ${was.name} » (ordinateur) puis « ${now.name} »`);
    await c('undo');
    ok(JSON.stringify(await snd()) === JSON.stringify(was), '↶ : le son de l’ordinateur revient');
    await goTo('parties');
    const wide = await page.evaluate(() => {
      const g = document.querySelector('.ph-mx');
      const box = g.getBoundingClientRect();
      g.scrollLeft = 200;
      const s = document.querySelector('.ph-mxs').getBoundingClientRect();
      return { more: g.scrollWidth > g.clientWidth, stays: Math.abs(s.left - box.left) < 2, page: document.documentElement.scrollWidth <= innerWidth, n: document.querySelectorAll('.ph-mxh').length };
    });
    ok(wide.n > 6 && wide.more && wide.stays && wide.page, `${wide.n} musiciens : le tableau défile, les noms des scènes restent (${JSON.stringify(wide)})`);
    await page.evaluate(() => (document.querySelector('.ph-mx').scrollLeft = 0));
    await shot('8-modele-qui-joue-quoi');
    const name = await page.$eval('.ph-mxh:last-child, .ph-mxh:nth-of-type(7)', (x) => x.textContent.trim());
    await page.click(`.ph-mxc.pc[aria-label^="${name}"]`);
    ok(await page.evaluate(() => document.querySelector('.ph-pcmo.on') && document.querySelector('.ph-trio').textContent === 'Ne joue pas' && document.querySelectorAll('.ph-tabs button:disabled').length === 2 && !document.querySelector('.ph-sndbar')), `${name}, inconnu du téléphone : De l’ordinateur, ou Ne joue pas`);
    await shot('9-modele-inconnu');
    await page.goBack();
    await goTo('mix');
    await shot('10-modele-mixeur');
    ok(await page.evaluate(() => [...document.querySelectorAll('.ph-strip')].every((x) => x.scrollWidth <= x.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth), 'Mixeur : les tranches ne se chevauchent pas');
    for (let i = 0; i < 5; i++) await page.goBack();
    await wait(600);
    ok(music(await stored('modele01')) === music(src), 'un son changé puis ↶ : la chanson rangée est la même');
  }
  // 6. « Plus » : la chanson de l'ordinateur part dans le Looper ou la Session jam
  if (big) {
    await sel('modele01');
    await c('songmore');
    await c('songloop');
    await page.waitForSelector('.ph-pickrow');
    const rows = await page.$$eval('.ph-pickrow small', (l) => l.map((x) => x.textContent));
    ok(rows.length > 4 && rows.every((x) => / · /.test(x)), `Looper : les scènes avec leurs accords (${rows[0]})`);
    await page.reload();
    await wait(900);
    await sel('modele01');
    await c('songmore');
    await c('songjam');
    await page.waitForURL(/jam\.html/);
    await page.waitForFunction((t) => window.SS && SS.jamPanel && SS.jamPanel.state().tempo === t, (await stored('modele01')).tempo);
    await wait(500);
    const jam = await page.evaluate(() => SS.jamPanel.state().parties.filter((p) => p.grille).map((p) => `${p.nom || p.id} : ${p.grille.slice(0, 4).join(' ')}`));
    ok(jam.length >= 2, `Session jam : ${jam.join(' · ')}`);
  }
  ok(!errs.length, `aucune erreur${errs.length ? ' : ' + errs.join(' | ') : ''}`);
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
