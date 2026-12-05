/*
 * Test de bout en bout : le musicien Sampler de l'assistant « Nouvelle chanson » (js/samplerband.js, js/samplerbandui.js) :
 *   node tests/e2e/sampler-musician.js [dossier-captures]
 * Disque rayé, « La boucle du disque » → Ta boucle : un musicien Sampler remplace cordes, cuivres et guitare. On ajoute un
 * 2e Sampler (type, puis une boucle ★), on choisit un jeu dans une scène, on transpose une boucle qui n'est pas dans la
 * tonalité, puis on crée la chanson : des pistes Échantillonneur avec leur son, le Silence et le Filtre DJ des scènes.
 * De retour dans l'assistant, les pistes redeviennent des musiciens Sampler. Outils Claude : assistantSons, assistantJeu.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf', '.mp3': 'audio/mpeg' };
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
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  page.setDefaultTimeout(8000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(800);
  await page.evaluate(() => localStorage.setItem('stepseq.autosave', SS.serialize(SS.newProject())));
  await page.reload();
  await page.waitForTimeout(1200);
  await page.click('#viewWiz');
  await page.waitForTimeout(400);
  if (await page.isVisible('#brgSkip')) await page.click('#brgSkip');
  await page.evaluate(() => StepSeq.assistantStyle({ style: 'funk', inspiration: 'disque' }));
  await page.waitForTimeout(300);

  // « La boucle du disque » : Ta boucle
  ok(await page.isVisible('#bsLoopMine'), 'Disque rayé : choix « La boucle du disque »');
  await page.click('#bsLoopMine');
  await page.waitForTimeout(300);
  const g1 = await page.evaluate(() => SS.band._state.group.list.map((r) => r.type || r.base));
  ok(g1.includes('sampler') && !g1.some((x) => /strings|brass|guitar/.test(x)), 'Ta boucle : un Sampler à la place des cordes, cuivres et guitare : ' + g1.join(', '));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sampler-disque.png') });

  // ajouter un 2e Sampler : type, puis une boucle ★
  await page.evaluate(() => StepSeq.assistantEtape({ etape: 'instruments' }));
  await page.waitForTimeout(300);
  await page.click('text=Ajouter un musicien');
  ok(await page.isVisible('.bg-tyc[data-type="sampler"]'), 'type « Sampler » dans Nouveau musicien');
  await page.click('.bg-tyc[data-type="sampler"]');
  await page.waitForTimeout(200);
  ok(await page.isVisible('.smpb-loop[data-src="ch_funk"]'), 'boucles ★ du style');
  await page.click('.smpb-loop[data-src="ch_funk"]');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sampler-ajout.png') });
  await page.click('#bgValidate');
  await page.waitForTimeout(300);
  const added = await page.evaluate(() => SS.band._state.group.list.filter((r) => r.type === 'sampler').map((r) => ({ id: r.id, name: r.name, src: r.ms.smp.src.id })));
  ok(added.length === 2 && added[1].src === 'ch_funk' && added[1].name === 'Sampler 2', '2e Sampler ajouté (Funk) : ' + JSON.stringify(added));

  // son étape : les 7 jeux, ★ de la scène, choisir « Ne joue pas » dans la Coupure
  await page.evaluate(() => StepSeq.assistantEtape({ instrument: 'Sampler' }));
  await page.waitForTimeout(500);
  ok((await page.$$('#bwSmpJeux .smpb-jeu')).length === 7, 'étape du musicien : 7 jeux');
  ok((await page.$$('#bwSmpJeux .smpb-star')).length === 1, 'un jeu ★ dans la scène');
  const m = await page.evaluate(() => StepSeq.assistantMotifs({ musicien: 'Sampler' }));
  ok(m.ok && m.motifs.length === 7 && m.scenes.length >= 5, 'assistantMotifs : les jeux et ce qu’il joue par scène : ' + JSON.stringify(m.scenes));
  const j = await page.evaluate(() => StepSeq.assistantJeu({ musicien: 'Sampler', scene: 'break', motif: 'non' }));
  ok(j.ok, 'assistantJeu : Ne joue pas dans la Coupure');
  await page.click('#bwSmpJeux [data-jeu="hachee"]');
  await page.waitForTimeout(300);
  const part = await page.evaluate(() => {
    const S = SS.band._state;
    return Object.fromEntries(Object.keys(S.wiz.parts).filter((k) => S.wiz.parts[k].inst && S.wiz.parts[k].inst['x1:sampler']).map((k) => [k, S.wiz.parts[k].inst['x1:sampler'].smp]));
  });
  ok(part.break && part.break.jeu === 'non' && Object.values(part).some((x) => x && x.jeu === 'hachee'), 'jeux réglés par scène : ' + JSON.stringify(part));

  // tonalité : Swing sax (Si♭) ne va pas avec La dorien → Transposer de −3 (Sol)
  await page.evaluate(() => StepSeq.assistantMusicien({ musicien: 'Sampler 2', son: 'ch_swing_sax' }));
  await page.evaluate(() => StepSeq.assistantEtape({ instrument: 'Sampler 2' }));
  await page.waitForTimeout(400);
  ok(await page.isVisible('#bwSmpTranspose'), 'boucle hors tonalité : bouton Transposer');
  await page.click('#bwSmpTranspose');
  await page.waitForTimeout(300);
  const pitch = await page.evaluate(() => SS.band._state.group.list.find((r) => r.name === 'Sampler 2').ms.smp.pitch);
  ok(pitch === -3, 'Si♭ → Sol, transposée de −3 (La dorien = notes de Sol majeur) : ' + pitch);
  ok(await page.isVisible('#bwSmpUntranspose'), 'transposée : ↺ pour revenir');
  await page.click('#bwSmpMode [data-v="tranches"]');
  await page.waitForTimeout(300);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sampler-etape.png') });

  // créer la chanson
  await page.evaluate(() => StepSeq.assistantCreer({}));
  await page.waitForTimeout(1500);
  const g = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.autosave')));
  const smp = g.tracks.filter((x) => x.family === 'sampler');
  ok(smp.length === 2, 'chanson créée : 2 pistes Échantillonneur');
  const s1 = smp.find((x) => x.sampler.src.id === 'ch_disco');
  const s2 = smp.find((x) => x.sampler.src.id === 'ch_swing_sax');
  ok(!!s1 && !g.tracks.some((x) => /^Boucle : /.test(x.name)), 'Ta boucle : le disco, sans cordes, cuivres ni guitare');
  ok(!!s2 && s2.sampler.pitch === -3 && s2.sampler.mode === 'tranches', 'Sampler 2 : transposé, en Tranches');
  const scOf = (sec) => g.scenes.find((sc) => sc.name === sec);
  const brk = scOf('Coupure');
  ok(brk && brk.data[s1.id].events.length === 1 && brk.data[s1.id].events[0].notes[0] === 7, 'Coupure : effet Silence sur la boucle');
  const intro = scOf('Intro');
  const ouv = scOf('Ouverture');
  ok(ouv && ouv.data[s1.id].auto && ouv.data[s1.id].auto.filter && ouv.data[s1.id].auto.filter[0] === -0.55, 'Ouverture : Filtre DJ du modèle sur la boucle');
  ok(intro && intro.data[s1.id].events.some((e) => e.notes[0] < 8), 'Intro hachée : des pads d’effets');
  ok(intro && intro.data[s2.id].events.length > 8 && intro.data[s2.id].events.every((e) => e.notes[0] >= 36), 'Tranches : les notes des pads');

  // de retour dans l'assistant : les pistes redeviennent des musiciens Sampler
  await page.click('#viewGrid');
  await page.waitForTimeout(1000);
  await page.click('#viewWiz');
  await page.waitForTimeout(600);
  if (await page.isVisible('#brgGo')) await page.click('#brgGo');
  await page.waitForTimeout(500);
  const back = await page.evaluate(() => SS.band._state.group.list.filter((r) => (r.type || '') === 'sampler' || (r.ms && r.ms.smp)).map((r) => r.ms && r.ms.smp && r.ms.smp.src.id));
  ok(back.includes('ch_disco') && back.includes('ch_swing_sax'), 'Grille → Assistant : les deux Sampler reviennent : ' + JSON.stringify(back));
  const sons = await page.evaluate(() => StepSeq.assistantSons({ type: 'sampler' }));
  ok(sons.ok && sons.sons[0].son === 'ch_disco' && sons.sons[0].conseille, 'assistantSons(sampler) : ★ du style d’abord');
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})();
