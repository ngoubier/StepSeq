/*
 * Mode tutoriel « Musique de film » (js/tutorial.js) : le coach, la scène d'exercice, les leçons 1 à 9, le projet guidé et l'examen.
 *   node tests/e2e/tutorial.js [dossier-captures]
 * 🎓 Tutoriel sur la carte de scène → parcours ; la scène d'exercice ; une question fausse puis juste ; les gestes dans
 * l'assistant (émotion, entrée, fin, repère à 42 s, synchro, tempo 80 ; thème, sixte, mode opposé ; pédale ;
 * repère à 26 s placé avant un autre, tension et énergie ; couleur Intime, Dialogue, Mono et Faible volume) réussissent
 * les étapes ; rôles par pupitre, cases de livraison, réglage de l'export ; projet guidé (modèle, 5 couches,
 * Générer et écouter) ; examen « Ta scène » (fiche remplie depuis l'assistant, Montrer) ; progression gardée ; Échap.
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
const SHOTS = process.argv[2] || null;
const shot = async (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: process.env.SCALE ? +process.env.SCALE : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1200);
  await page.click('#appMenuBtn');
  await page.click('#newProject');
  await page.waitForTimeout(600);
  await page.locator('#bandStyles .bsty[data-v="film"]').click();
  await page.waitForTimeout(400);

  const fb = () => page.textContent('#tutCoach .tut-fb');
  const fbOk = async () => (await page.getAttribute('#tutCoach .tut-fb', 'class')).includes('ok');
  const next = async () => {
    await page.waitForTimeout(700); // vérification périodique du coach
    await page.click('#tutCoach .tut-next');
    await page.waitForTimeout(150);
  };
  const film = () => page.evaluate(() => SS.band.claude.film());

  await page.click('#bfmTuto');
  ok(await page.isVisible('#tutCoach'), 'le coach s’ouvre à droite de l’assistant');
  ok((await page.locator('#tutCoach .tut-les').count()) === 11, 'parcours : neuf leçons, le projet guidé et l’examen');
  await shot(page, 'tuto-parcours.png');
  await page.click('#tutCoach .tut-go');
  ok(await page.isVisible('#tutCoach .tut-open-ex'), 'la scène d’exercice est proposée avant la première leçon');
  await page.click('#tutCoach .tut-open-ex');
  await page.waitForTimeout(300);
  ok((await film()).titre === 'Exercice : le couloir', 'scène d’exercice ouverte');

  // Leçon 1 : lecture, deux questions, écoute A/B, l'émotion du premier passage
  ok(await page.$eval('#bandSong .bs-desc', (e) => e.classList.contains('tut-spot')), 'projecteur sur le récit de la scène');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=0');
  ok(/Trop vague/.test(await fb()), 'réponse fausse expliquée');
  ok(await page.isDisabled('#tutCoach .tut-next'), 'Suivant attend la bonne réponse');
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  ok(await fbOk(), 'bonne réponse acceptée');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=0');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=0');
  await next();
  await page.selectOption('.bfm-cues tbody tr:first-child .bfm-emo', 'nostalgie');
  await page.waitForTimeout(800);
  ok(await fbOk(), 'émotion Nostalgie choisie dans l’assistant : étape réussie');
  await shot(page, 'tuto-lecon1.png');
  await next();

  // Leçon 2 : la scène sans musique, entrée, fin, repère à 42 s, synchro, arrivée
  ok(/Repérer/.test(await page.textContent('#tutCoach .tut-title')), 'leçon 2 enchaînée');
  await page.click('#tutCoach .tut-play');
  await page.waitForTimeout(300);
  await page.click('#tutCoach .tut-play'); // arrêt
  await next();
  await page.fill('#bfmStart', '6');
  await page.dispatchEvent('#bfmStart', 'change');
  await next();
  await page.fill('#bfmEnd', '54');
  await page.dispatchEvent('#bfmEnd', 'change');
  await next();
  await page.click('#bfmAdd');
  await page.waitForTimeout(200);
  await page.fill('.bfm-cues tbody tr:last-child .bfm-time', '42');
  await page.dispatchEvent('.bfm-cues tbody tr:last-child .bfm-time', 'change');
  await next();
  await page.check('.bfm-cues tbody tr:last-child input[name="bfmSync"]');
  await page.waitForTimeout(800);
  ok(await fbOk(), 'synchro posée sur le relais à 00:42');
  await shot(page, 'tuto-lecon2.png');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  await next();

  // Leçon 3 : le calcul, les métronomes, le tempo calé
  await page.fill('#tutCoach .tut-num', '48');
  await next();
  await page.fill('#tutCoach .tut-num', '79');
  ok(/2 880/.test(await fb()), 'calcul faux : un indice');
  await page.fill('#tutCoach .tut-num', '80');
  await next();
  for (const k of [0, 1]) {
    await page.click(`#tutCoach .tut-play >> nth=${k}`);
    await page.waitForTimeout(200);
  }
  await page.click('#tutCoach .tut-play >> nth=1');
  await next();
  if (await page.$('.bfm-opts [data-bpm="80"]')) await page.click('.bfm-opts [data-bpm="80"]');
  await page.waitForTimeout(800);
  const f = await film();
  ok(f.bpm === 80 && f.reperes.find((r) => r.synchro).mesure === 13, `80 BPM, synchro mesure 13 (${f.bpm} BPM)`);
  ok(await fbOk(), 'tempo calé : étape réussie');
  await shot(page, 'tuto-lecon3.png');
  await next();

  // Leçon 4 : inventer le thème, la sixte, la transformation à l'oreille, le mode opposé sur la synchro
  ok(/motif/.test(await page.textContent('#tutCoach .tut-title')), 'leçon 4 enchaînée');
  ok(await page.$eval('#bfmThemeNew', (e) => e.classList.contains('tut-spot')), 'projecteur sur « Inventer un thème »');
  await page.click('#bfmThemeNew');
  await page.waitForTimeout(800);
  ok(/La4 – Fa4 – Mi4/.test(await fb()), 'la nostalgie donne La – Fa – Mi : ' + (await fb()));
  await next();
  await page.click('#bfmIntv [data-v="s6"], #bfmIntv button:has-text("Sixte")');
  await page.waitForTimeout(800);
  ok((await film()).motif.intervalle === 's6' && (await fbOk()), 'intervalle-clé en sixte');
  await next();
  await page.click('#tutCoach .tut-play >> nth=1');
  await page.waitForTimeout(200);
  await page.click('#tutCoach .tut-play >> nth=1');
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  ok(/deux fois plus lent/.test(await fb()), 'mauvaise transformation expliquée');
  await page.click('#tutCoach .tut-quiz .chip >> nth=2');
  await next();
  const si = (await film()).reperes.find((r) => r.synchro).index;
  const treat = `.bfm-leit tbody tr:nth-child(${si + 1}) .bfm-treat`;
  ok(await page.$eval(treat, (e) => e.classList.contains('tut-spot')), 'projecteur sur le thème du passage de la synchro');
  await page.selectOption(treat, 'mode');
  await page.waitForTimeout(800);
  ok((await film()).reperes[si].theme === 'mode' && (await fbOk()), 'thème en mode opposé sur la synchro');
  await shot(page, 'tuto-lecon4.png');
  await next();

  // Leçon 5 : trois procédés écoutés, le mystère, la pédale, l'accord de la synchro
  ok(/harmonie/.test(await page.textContent('#tutCoach .tut-title')), 'leçon 5 enchaînée');
  for (const k of [0, 1, 2]) {
    await page.click(`#tutCoach .tut-play >> nth=${k}`);
    // l'écoute ne compte qu'une fois partie (sons du piano chargés) : un clic plus tôt l'annule
    await page.waitForFunction((i) => document.querySelectorAll('#tutCoach .tut-play')[i].classList.contains('on'), k, { timeout: 15000 }).catch(() => {});
  }
  await page.click('#tutCoach .tut-play >> nth=2');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  await next();
  await page.click('.bfm-harmt tbody tr:first-child [data-harm="pedal"]');
  await page.waitForTimeout(800);
  ok((await film()).reperes[0].harmonie === 'pedal' && (await fbOk()), 'pédale sur le couloir');
  await next();
  ok(await page.isVisible('#tutCoach .tut-screen'), 'l’écran de la scène pour l’accord de la synchro');
  await page.click('#tutCoach .tut-quiz .chip >> nth=0');
  ok(/Ré mineur/.test(await fb()), 'Rém : on reste en mineur');
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  await shot(page, 'tuto-lecon5.png');
  await next();

  // Leçon 6 : la réplique ajoutée APRÈS le repère de 42 s puis placée à 26 s (les lignes suivent l'ordre des temps)
  ok(/Tension/.test(await page.textContent('#tutCoach .tut-title')), 'leçon 6 enchaînée');
  await page.click('#bfmAdd');
  await page.waitForTimeout(200);
  await page.fill('.bfm-cues tbody tr:last-child .bfm-time', '26');
  await page.press('.bfm-cues tbody tr:last-child .bfm-time', 'Tab'); // un seul « change », comme au clavier
  await page.waitForTimeout(800);
  ok(await fbOk(), 'repère de la réplique à 00:26');
  await next();
  await page.selectOption('.bfm-cues tbody tr:nth-child(2) select[aria-label^="Tension"]', '4');
  await page.selectOption('.bfm-cues tbody tr:nth-child(2) select[aria-label^="Énergie"]', '1');
  await page.waitForTimeout(800);
  let r = (await film()).reperes;
  ok(r[1].temps === 26 && r[1].tension === 4 && r[1].energie === 1 && r[2].tension === 3, `la 2e ligne règle bien la réplique (${r.map((x) => x.temps + ':' + x.tension + '/' + x.energie).join(' ')})`);
  ok(await fbOk(), 'réplique tendue et calme');
  await next();
  await page.selectOption('.bfm-cues tbody tr.sync select[aria-label^="Tension"]', '1');
  await page.selectOption('.bfm-cues tbody tr.sync select[aria-label^="Énergie"]', '5');
  await page.waitForTimeout(800);
  ok(await fbOk(), 'les courbes se croisent sur la synchro');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=2');
  await shot(page, 'tuto-lecon6.png');
  await next();

  // Leçon 7 : trois perspectives (cordes et cor VSCO), un rôle par pupitre, la couleur Intime, les cuivres réservés
  ok(/Orchestrer/.test(await page.textContent('#tutCoach .tut-title')), 'leçon 7 enchaînée');
  for (const k of [0, 1, 2]) {
    await page.click(`#tutCoach .tut-play >> nth=${k}`);
    await page.waitForTimeout(400);
  }
  await page.click('#tutCoach .tut-play >> nth=2');
  await next();
  const roles = { 'Thème': 'Violons', 'Basse': 'Altos', 'Voix intérieures': 'Violoncelles', 'Soutien': 'Cor' };
  for (const [r, v] of Object.entries(roles)) await page.selectOption(`#tutCoach .tut-roles select[aria-label="${r}"]`, v);
  await page.waitForTimeout(300);
  ok(/grave/.test(await fb()), 'basse aux altos : corrigée');
  await page.selectOption('#tutCoach .tut-roles select[aria-label="Basse"]', 'Violoncelles');
  await page.selectOption('#tutCoach .tut-roles select[aria-label="Voix intérieures"]', 'Altos');
  await page.waitForTimeout(300);
  ok(await fbOk(), 'un rôle par pupitre');
  await next();
  ok(await page.$eval('#bfmEns [data-ens="intime"]', (e) => e.classList.contains('tut-spot')), 'projecteur sur la couleur Intime');
  await page.click('#bfmEns [data-ens="intime"]');
  await page.waitForTimeout(800);
  ok((await film()).orchestre === 'intime' && (await fbOk()), 'orchestre Intime');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  await shot(page, 'tuto-lecon7.png');
  await next();

  // Leçon 8 : la réplique, la case Dialogue, les écoutes de contrôle, le vide avant l'impact
  ok(/Mixer/.test(await page.textContent('#tutCoach .tut-title')), 'leçon 8 enchaînée');
  await page.click('#tutCoach .tut-quiz .chip >> nth=0');
  ok(/attente/.test(await fb()), 'baisser tout : expliqué');
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  await next();
  await page.check('.bfm-cues tbody tr:nth-child(2) .bfm-dlg');
  await page.waitForTimeout(800);
  ok((await film()).reperes[1].dialogue && (await fbOk()), 'Dialogue sur la réplique');
  await next();
  await page.click('.bfm-mon [data-mon="mono"]');
  await page.click('.bfm-mon [data-mon="low"]');
  await page.waitForTimeout(800);
  ok(/Coupe/.test(await fb()), 'écoutes de contrôle : il faut les couper ensuite');
  await page.click('.bfm-mon [data-mon="mono"]');
  await page.click('.bfm-mon [data-mon="low"]');
  await page.waitForTimeout(800);
  ok(await fbOk(), 'Mono et Faible volume essayés puis coupés');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  await shot(page, 'tuto-lecon8.png');
  await next();

  // Leçon 9 : les cases de la livraison, la vérification, l'export réglé
  ok(/Livrer/.test(await page.textContent('#tutCoach .tut-title')), 'leçon 9 enchaînée');
  for (const k of [0, 1, 2]) await page.click(`#tutCoach .tut-multi .chip >> nth=${k}`);
  await page.click('#tutCoach .tut-check');
  await page.waitForTimeout(200);
  ok(/doubleraient/.test(await fb()), 'réverbe dans chaque stem : refusée');
  await page.click('#tutCoach .tut-multi .chip >> nth=2');
  await page.click('#tutCoach .tut-multi .chip >> nth=3');
  await page.click('#tutCoach .tut-check');
  await page.waitForTimeout(200);
  ok(await fbOk(), 'livraison juste');
  await next();
  await page.click('#tutCoach .tut-quiz .chip >> nth=1');
  await next();
  await page.click('#tutCoach .tut-act');
  await page.waitForTimeout(300);
  const ex = await page.evaluate(() => SS.audioExport.prefs());
  ok(ex.stems === 'family' && ex.sampleRate === 48000 && ex.bits === 24 && (await fbOk()), 'export réglé : stems par famille, 48 kHz, 24 bits');
  await shot(page, 'tuto-lecon9.png');
  await next();

  // Projet guidé : le modèle « La lumière revient », cinq couches écoutées avec l'image, puis Générer et écouter
  ok(/Projet guidé/.test(await page.textContent('#tutCoach .tut-cap')), 'projet guidé enchaîné');
  await page.click('#tutCoach .tut-act');
  await page.waitForTimeout(1000);
  ok((await film()).modele === 'lumiere' && (await fbOk()), 'modèle « La lumière revient » ouvert');
  await next();
  for (const id of ['piano', 'cordes', 'violons', 'cor', 'synchro']) {
    await page.click('#tutCoach .tut-add');
    await page.waitForTimeout(150);
    await page.click(`#tutCoach .tut-layer[data-layer="${id}"] .tut-play`);
    await page.waitForTimeout(id === 'synchro' ? 1500 : 300);
    ok(await fbOk(), `couche « ${id} » ajoutée et écoutée`);
    if (id === 'synchro') await shot(page, 'tuto-projet.png');
    await page.click(`#tutCoach .tut-layer[data-layer="${id}"] .tut-play`);
    await next();
  }
  ok(await page.$eval('#bwGo', (e) => e.classList.contains('tut-spot')), 'projecteur sur « Générer et écouter »');
  await page.click('#bwGo');
  await page.waitForTimeout(800);
  ok(await fbOk(), 'l’étude jouée par l’assistant');
  await page.click('#bwGo').catch(() => {}); // arrêt
  await next();

  // Examen « Ta scène » : une scène vierge, la fiche qui se remplit, « Montrer », puis tout au vert
  ok(/Examen/.test(await page.textContent('#tutCoach .tut-cap')), 'examen enchaîné');
  await page.click('#tutCoach .tut-open-own');
  await page.waitForTimeout(500);
  const row = (k) => page.getAttribute(`#tutCoach .tut-sheet tr[data-k="${k}"]`, 'class');
  ok((await row('cues')) === 'no' && (await row('deliv')) === 'ok', 'fiche : pas de synchro, export déjà réglé (leçon 9)');
  await page.evaluate(() => {
    const W = SS.band.claude;
    W.repere({ ajouter: 20 });
    W.repere({ ajouter: 33 });
    W.repere({ index: 0, emotion: 'suspense', nom: 'La ronde', tension: 3, energie: 2 });
    W.repere({ index: 1, emotion: 'peur', nom: 'Le bruit', tension: 5, energie: 2, dialogue: true });
    W.repere({ index: 2, emotion: 'heroisme', nom: 'Il ouvre la porte', tension: 1, energie: 5, synchro: true });
  });
  await page.waitForTimeout(800);
  const f2 = await film();
  if (Math.abs(f2.reperes[2].ecart) >= 0.05) {
    await page.click('#tutCoach .tut-sheet tr[data-k="tempo"] .tut-fix');
    await page.waitForTimeout(300);
    ok(await page.$eval('.bfm-opts', (e) => e.classList.contains('tut-spot')), '« Montrer » éclaire le tempo calé');
  }
  if (await page.$('.bfm-opts [aria-checked="false"]')) {
    const opts = await page.$$eval('.bfm-opts [data-bpm]', (bs) => bs.map((b) => [b.dataset.bpm, b.title]));
    const pile = opts.find(([, t]) => /pile/.test(t)) || opts[0];
    await page.click(`.bfm-opts [data-bpm="${pile[0]}"]`);
  }
  await page.click('#bfmThemeNew');
  await page.fill('#tutCoach .tut-intent', 'Le gardien a peur, puis ose ouvrir la porte');
  await page.press('#tutCoach .tut-intent', 'Tab');
  await page.waitForTimeout(900);
  const todo = await page.$$eval('#tutCoach .tut-sheet tr.no', (rs) => rs.map((r) => r.dataset.k + ' : ' + r.textContent));
  ok(!todo.length && (await fbOk()), 'fiche complète : ' + (todo.join(' | ') || 'tout est vert'));
  await shot(page, 'tuto-ta-scene.png');
  await page.click('#tutCoach .tut-exos summary');
  await page.check('#tutCoach .tut-exos input >> nth=0');
  ok(/1\/5/.test(await page.textContent('#tutCoach .tut-exos summary')), 'exercice du guide coché');
  await next();
  ok((await page.locator('#tutCoach .tut-les.done').count()) === 11, 'tout le parcours est coché');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stepseq.tutorial.film')).done);
  ok(['intent', 'spot', 'tempo', 'motif', 'harm', 'curves', 'orch', 'mix', 'deliv', 'proj', 'exam'].every((k) => saved[k]), 'progression gardée dans le navigateur');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  ok(!(await page.isVisible('#tutCoach')), 'Échap ferme le coach');
  ok(await page.evaluate(() => document.body.classList.contains('wizard-mode')), '… et l’assistant reste ouvert');
  ok((await page.locator('.tut-spot').count()) === 0, 'plus de projecteur, coach fermé');
  ok(!errs.length, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})();
