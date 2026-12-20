/*
 * Test de bout en bout : Session jam (js/jam.js, js/jampanel.js). ⏱ lecture en temps réel (≈ 40 s).
 *   node tests/e2e/session-jam.js [dossier des captures]
 * 1. Menu principal → Session jam… : fenêtre ouverte, six musiciens (Batterie, Basse, Nappe allumés ; Clavier, Guitariste,
 *    Arpège coupés), pas de clavier dessiné, style, tempo, tonalité et réglages fins dans ⚙ Paramètres.
 * 2. Tonalité La mineur : 16 pavés comme le Looper ; pavé Am : le groupe démarre ; la basse et la nappe le jouent.
 * 3. Un accord au clavier MIDI (faux Web MIDI) : le groupe passe à Fa au temps suivant.
 * 4. Une note de mélodie jouée sur l'accord tenu ne change pas l'accord ; Roulement change la batterie.
 * 5. ● Enregistrer, Am F C G deux fois aux touches W S C D (pavés du Looper), Finir : le groupe s'arrête, la prise donne « Couplet ×2 ».
 * 6. Créer la chanson : nouvelle chanson dans la Grille, deux scènes La mineur (pas de piste « Mon jeu » : que des pavés).
 * 7. Outil de Claude sessionJam : ouvrir, jouer « Dm7 », tonalité « Ré majeur » et pavé 9 (A), Guitariste et Arpège allumés, énergie Énergique, état ;
 *    20 sons de l'Arpège (Arpège années 80 en Pop rock), sonArpege « Célesta » ; style Ambient en Calme : pas de batterie.
 * 8. Page à part jam.html : la fenêtre s'ouvre seule, en plein écran, et le groupe suit un pavé.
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
const FAKE = () => {
  const input = { name: 'Arturia MiniFreak', state: 'connected', onmidimessage: null };
  const access = { inputs: new Map([['1', input]]), outputs: new Map(), onstatechange: null };
  navigator.requestMIDIAccess = () => Promise.resolve(access);
  if (navigator.permissions) {
    const q = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (d) => (d && d.name === 'midi' ? Promise.resolve({ state: 'prompt' }) : q(d));
  }
  window.__midi = (bytes) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(bytes), timeStamp: performance.now() });
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 960 }, deviceScaleFactor: OUT ? 2 : 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(FAKE);
    const demo = JSON.parse(fs.readFileSync(path.join(ROOT, 'demos', 'train-de-nuit.stepseq.json'), 'utf8'));
    await page.addInitScript((p) => {
      if (sessionStorage.getItem('seed')) return;
      sessionStorage.setItem('seed', '1');
      localStorage.setItem('stepseq.autosave', JSON.stringify(p));
      localStorage.setItem('ss.diagMode', '0');
      localStorage.removeItem('stepseq.jam');
    }, demo);
    await page.goto(`http://localhost:${server.address().port}/index.html`);
    await page.waitForFunction(() => window.SS && SS.jamPanel);
    const st = () => page.evaluate(() => SS.jamPanel.state());
    const keys = async (codes, ms = 0) => {
      for (const c of codes) await page.keyboard.down(c);
      await page.waitForTimeout(60);
      for (const c of codes) await page.keyboard.up(c);
      if (ms) await page.waitForTimeout(ms);
    };
    const bar = () => page.evaluate(() => (60 / SS.jamPanel.state().tempo) * 4000);
    const track = (s, name) => s._pistes.find((t) => t.nom === name);

    // 1. ouvrir
    await page.click('#appMenuBtn');
    await page.click('#jamBtn');
    await page.waitForSelector('.jm-dialog[open]');
    const cards = await page.$$eval('.jm-chip', (els) => els.map((e) => e.firstChild.nextSibling.firstChild.textContent + (e.classList.contains('on') ? '' : ' (coupé)')));
    ok(cards.join(', ') === 'Batterie, Basse, Nappe, Clavier (coupé), Guitariste (coupé), Arpège (coupé)', 'six musiciens : ' + cards.join(', '));
    const subs = await page.$$eval('.jm-chip small', (els) => els.map((e) => e.textContent));
    ok(subs.length === 6 && subs.every(Boolean), 'le son de chacun sous son nom : ' + subs.join(', '));
    ok(!(await page.$('.jm-kb')) && (await page.isHidden('#jmSheet')) && (await page.isHidden('#jmQuant')), 'pas de clavier dessiné, réglages cachés');
    await page.click('#jmGear');
    ok((await page.isVisible('#jmQuant')) && (await page.isVisible('#jmStyle')) && (await page.$$('.jm-mus select')).length === 12, '⚙ Paramètres : style, changement, sons et jeux des six musiciens');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'session-jam-reglages.png') });
    await page.selectOption('#jmTonic', 'A');
    await page.click('#jmMode [data-v="minor"]');
    await page.click('#jmSheetX');
    const midiBefore = await page.$eval('#jmMidi', (b) => b.classList.contains('none'));

    // 2. premier accord au clavier : le groupe démarre
    const pads = await page.$$eval('.jm-cpad b', (els) => els.map((e) => e.textContent).join(' '));
    ok(pads === 'Em7 Fmaj7 G7 Am7 Am7 Bm7♭5 Cmaj7 Dm7 Em F G Am Am B° C Dm', 'pavés de La mineur (comme le Looper) : ' + pads);
    await page.click('.jm-cpad[data-i="12"]');
    await page.waitForTimeout(500);
    let s = await st();
    const shown = await page.$eval('#jmName', (e) => e.textContent);
    ok(!s.joue && shown === 'Am', `à l'arrêt, un toucher choisit Am sans lancer (${shown}, joue ${s.joue})`);
    await page.click('.jm-cpad[data-i="12"]');
    await page.click('.jm-cpad[data-i="12"]');
    await page.waitForTimeout(400);
    ok(!(await st()).joue, 'à l’arrêt, deux touchers rapides ne lancent pas non plus');
    await page.click('#jmPlay');
    await page.waitForTimeout(1500);
    s = await st();
    ok(s.joue && s.accord === 'Am', '▶ : le groupe démarre sur Am ' + JSON.stringify([s.joue, s.accord]));
    ok(/(^|\s)0:(33|45)\b/.test(track(s, 'Basse').evenements) && /57|60|64|69|72|76/.test(track(s, 'Nappe').evenements), 'basse sur La, nappe sur l’accord : ' + track(s, 'Basse').evenements.slice(0, 30));
    if (OUT) await page.screenshot({ path: path.join(OUT, 'session-jam.png') });

    // 3. clavier MIDI : Fa majeur
    await page.click('#jmGear');
    await page.click('#jmMidi');
    await page.waitForFunction(() => SS.midiIn.granted());
    const midiName = await page.textContent('#jmMidiName');
    ok(midiBefore && midiName === 'Arturia MiniFreak', 'bouton Clavier MIDI : ' + midiName);
    await page.click('#jmSheetX');
    await page.evaluate(() => [53, 57, 60].forEach((n) => window.__midi([0x90, n, 100])));
    await page.waitForTimeout(80);
    s = await st();
    ok(s.enAttente === 'F' || s.accord === 'F', 'accord MIDI F en attente du temps : ' + JSON.stringify([s.enAttente, s.accord]));
    await page.waitForTimeout(900);
    s = await st();
    ok(s.accord === 'F' && /\b(29|41)\b/.test(track(s, 'Basse').evenements), 'au temps, la basse passe sur Fa : ' + track(s, 'Basse').evenements.slice(0, 30));

    // 4. mélodie sur l'accord tenu, roulement
    await page.evaluate(() => window.__midi([0x90, 76, 90]));
    await page.waitForTimeout(400);
    ok((await st()).accord === 'F', 'une note de mélodie sur l’accord tenu ne change pas l’accord');
    await page.evaluate(() => [53, 57, 60, 76].forEach((n) => window.__midi([0x80, n, 0])));
    const snare = (x) => track(x, 'Snare') || x._pistes.find((t) => /Snare|Clap/.test(t.nom));
    const before = snare(await st()).evenements;
    await page.click('#jmFill');
    await page.waitForTimeout(300);
    ok(snare(await st()).evenements !== before || (await page.$eval('#jmFill', (b) => b.classList.contains('armed'))), 'Roulement : la caisse claire change ' + before + ' → ' + snare(await st()).evenements);

    // 5. prise : Am F C G deux fois, puis Finir. Changement « À la mesure » : chaque accord est
    // frappé au milieu de la mesure d'avant, le groupe le prend au temps 1 suivant.
    await page.evaluate(() => StepSeq.sessionJam({ changement: 'bar' }));
    // double toucher d'un pavé : l'accord part tout de suite, sans attendre la mesure
    await page.waitForFunction(() => { const h = SS.audio.stepAt(SS.audio.heardTime()); return h != null && h % 16 > 3 && h % 16 < 6; }, null, { timeout: 8000 });
    await page.evaluate(() => SS.jamPanel.pickPad(14));
    const one = await st();
    await page.evaluate(() => SS.jamPanel.pickPad(14));
    await page.waitForTimeout(250);
    const two = await st();
    ok(one.enAttente === 'C' && one.accord !== 'C' && two.accord === 'C', 'À la mesure : un toucher attend, deux touchers changent tout de suite ' + JSON.stringify([one.accord, one.enAttente, two.accord]));
    const prog = [['KeyZ'], ['KeyS'], ['KeyC'], ['KeyD']]; // Am F C G (pavés 13, 10, 15, 11)
    await keys(prog[0]);
    await page.waitForFunction(() => SS.jamPanel.state().accord === 'Am', null, { timeout: 8000 });
    await page.click('#jmRec');
    const B = await bar();
    await page.waitForFunction(() => SS.jamPanel.state().enregistre && document.querySelector('#jmTakeInfo').textContent.includes('mesure'), null, { timeout: 8000 });
    await page.waitForTimeout(B / 2);
    for (let i = 1; i < 8; i++) {
      await keys(prog[i % 4]);
      await page.waitForTimeout(B - 60);
    }
    await page.click('#jmEnd');
    await page.waitForFunction(() => !SS.jamPanel.state().joue, null, { timeout: 8000 });
    s = await st();
    ok(s.prise && /^Couplet ×2 \(Am F C G\)/.test(s.prise.scenes[0]), 'Finir : le groupe s’arrête, prise ' + JSON.stringify(s.prise));
    const playBtn = await page.$eval('#play', (b) => b.className);
    ok(!/playing/.test(playBtn), 'le bouton Lecture de la barre du haut est revenu à l’arrêt : ' + playBtn);
    if (OUT) await page.screenshot({ path: path.join(OUT, 'session-jam-prise.png') });

    // 6. créer la chanson
    await page.click('.jm-result [data-a="keep"]');
    await page.waitForFunction(() => !SS.jamPanel.isOpen());
    await page.waitForTimeout(500);
    const song = await page.evaluate(() => {
      const p = SS.claudeTools._project();
      const mine = p.tracks.find((t) => t.name === 'Mon jeu');
      SS.commitScene(p);
      return { title: p.title, scenes: p.scenes.map((sc) => `${sc.name}:${sc.key && sc.key.tonic}${sc.key && sc.key.mode}`), song: p.song.length, notes: mine ? p.scenes.reduce((a, sc) => a + ((sc.data[mine.id] || {}).events || []).length, 0) : -1, tracks: p.tracks.map((t) => t.name) };
    });
    ok(/^Jam du/.test(song.title) && song.scenes.length >= 2 && /Couplet:Aminor/.test(song.scenes[0]) && /Couplet 2/.test(song.scenes[1]), 'chanson créée : ' + JSON.stringify(song.scenes));
    ok(song.notes === -1 && song.tracks.includes('Basse'), `pas de piste « Mon jeu » (que des pavés), pistes ${song.tracks.join(', ')}`);

    // 7. outil de Claude
    const tool = await page.evaluate(() => StepSeq.sessionJam({ ouvrir: true, accord: 'Dm7' }));
    await page.waitForTimeout(800);
    s = await st();
    ok(tool.ouvert && s.accord === 'Dm7' && s.joue, 'sessionJam({ accord: "Dm7" }) : ' + JSON.stringify([s.accord, s.joue]));
    const t2 = await page.evaluate(() => StepSeq.sessionJam({ tonalite: 'Ré majeur', pave: 9, energie: 'énergique', musiciens: { guitar: true, arp: true } }));
    ok(t2.tonalite.tonic === 'D' && t2.paves[8] === 'A' && (t2.accord === 'A' || t2.enAttente === 'A') && t2.energie === '2', 'tonalite Ré majeur, pave 9, énergique : ' + JSON.stringify([t2.tonalite, t2.accord, t2.enAttente, t2.energie]));
    await page.waitForTimeout(1500);
    s = await st();
    const gtr = s._pistes.find((t) => /Guitare/.test(t.nom));
    const arp = s._pistes.find((t) => t.nom === 'Arpège');
    ok(gtr && !gtr.muette && gtr.evenements && arp && !arp.muette && arp.evenements, 'Guitariste et Arpège jouent : ' + JSON.stringify([gtr, arp]));
    ok((await page.$eval('#jmEnergy [data-v="2"]', (b) => b.classList.contains('on'))), 'bouton Énergique allumé');
    ok(s.sonArpege === 'syn_arp80', 'Arpège : son du style Pop rock au départ (' + s.sonArpege + ')');
    const groups = await page.$$eval('#jmCards [data-mu="keys2"] select[data-k="snd"] optgroup', (gs) => gs.map((g) => g.children.length));
    ok(groups.reduce((a, n) => a + n, 0) === 20, 'Arpège : 20 sons dans 4 familles (' + groups.join('+') + ')');
    await page.evaluate(() => StepSeq.sessionJam({ sonArpege: 'Célesta' }));
    await page.waitForTimeout(2500);
    const cel = await page.evaluate(() => SS.jamPanel.state().sonArpege + '|' + SS.jamPanel.state()._pistes.map((t) => t.nom).join(','));
    ok(cel.startsWith('libre_celesta|'), 'sonArpege Célesta : ' + cel);
    const amb = await page.evaluate(() => StepSeq.sessionJam({ style: 'Ambient', energie: 'calme', pave: 13 }));
    await page.waitForTimeout(8500); // le Calme vient à la mesure suivante (3,75 s à 64 BPM)
    s = await st();
    ok(amb.style === 'ambient' && s.tempo === 64 && s._pistes.filter((t) => /Kick|Shaker|Hi-Hat/.test(t.nom)).every((t) => !t.evenements), 'Ambient, Calme : 64 BPM, pas de batterie ' + JSON.stringify(s._pistes.map((t) => [t.nom, t.evenements ? 1 : 0])));
    if (OUT) await page.screenshot({ path: path.join(OUT, 'session-jam-six.png') });
    await page.evaluate(() => StepSeq.sessionJam({ arreter: true, ouvrir: false }));
    ok(!(await st()).ouvert && !(await page.evaluate(() => SS.audio.isPlaying())), 'fermer : plus de son');
    ok(!errors.length, 'aucune erreur de page ' + errors.join(' | '));

    // 8. page à part
    const jp = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const jerr = [];
    jp.on('pageerror', (e) => jerr.push(e.message));
    await jp.goto(`http://localhost:${server.address().port}/jam.html`);
    await jp.waitForSelector('.jm-dialog[open]');
    const full = await jp.$eval('.jm-dialog', (d) => d.getBoundingClientRect().width);
    await jp.click('.jm-cpad[data-i="12"]');
    await jp.click('#jmPlay'); // ▶ lance le groupe sur l'accord choisi
    await jp.waitForFunction(() => SS.jamPanel.state().joue, null, { timeout: 8000 });
    const js = await jp.evaluate(() => SS.jamPanel.state());
    ok(full >= 389 && js.accord && !jerr.length, `jam.html : plein écran (${full} px), le groupe joue ${js.accord} ` + jerr.join(' | '));
    if (OUT) await jp.screenshot({ path: path.join(OUT, 'jam-page.png') });
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
