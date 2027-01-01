/*
 * Téléphone : la chanson en cours s'enregistre toute seule (js/phonesave.js) :
 *   node tests/e2e/phone-brouillon.js [dossier-captures]
 *  1. le style seul ne laisse pas de chanson ; dès un autre onglet ou un changement, elle est dans Mes chansons ;
 *  2. page rechargée juste après un geste : rien n'est perdu, « À finir · Song », Reprendre rouvre Song ;
 *  3. Terminé : plus « à finir » ; Modifier puis ‹ : « Changements gardés », Annuler revient ;
 *  4. Plus › Versions : écouter, revenir à une version, Annuler ; Renommer garde « à finir » ;
 *  5. modifiée par un autre onglet, ‹ : gardée à part, sans question ;
 *  6. un MIDI importé juste après un geste : la chanson d'avant garde ce geste.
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
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const errs = [];
  const open = async () => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://localhost:${server.address().port}/telephone.html`);
    await p.waitForSelector('[data-act="new"]');
    await wait(500);
    return p;
  };
  const page = await open();
  const shot = (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${n}.png`) });
  const c = (act, more = '') => page.click(`[data-act="${act}"]${more}`);
  const songs = () =>
    page.evaluate(async () =>
      Promise.all(
        (await SS.store.list()).map(async (s) => {
          const p = JSON.parse(await SS.store.get(s.id));
          return { id: s.id, title: s.title, tempo: p.tempo, todo: p.phoneTodo || null, scenes: p.phone.scenes.length };
        })
      )
    );
  const hash = () => page.evaluate(() => location.hash);
  const saved = () => page.waitForSelector('.ph-saved.ok');
  const text = async (q) => ((await page.$(q)) ? (await page.textContent(q)).replace(/\s+/g, ' ').trim() : '');
  const count = (id) => page.evaluate(async (i) => (await SS.store.versions(i)).length, id);

  // 1. le style seul, puis un vrai choix
  await c('new');
  await c('style');
  await wait(900);
  await page.goBack();
  await wait(400);
  ok((await songs()).length === 0 && !(await text('.ph-song')), 'un style touché puis ‹ : pas de brouillon vide');
  await c('new');
  await c('style');
  ok(!(await text('.ph-saved')), 'rien à dire avant le premier choix');
  await c('tempo', '[data-d="1"]');
  await saved();
  let l = await songs();
  ok(l.length === 1 && l[0].todo === 'tempo', `un changement : enregistrée (« ${l[0].title} », ${l[0].tempo} BPM, à finir)`);
  const id = l[0].id;
  const tempo = l[0].tempo;
  await c('step', '[data-v="scenes"]');
  await saved();
  const n = (await songs())[0].scenes;
  await c('add', '[data-id="bridge"]');

  // 2. rechargée aussitôt, avant l'écriture
  await page.reload();
  await wait(900);
  l = await songs();
  ok(l.length === 1 && l[0].scenes === n + 1 && l[0].todo === 'scenes', 'rechargée aussitôt après un geste : la scène ajoutée est là');
  ok((await text('.ph-todo')) === 'À finir · Song' && (await text('.ph-act[data-act="edit"]')).endsWith('Reprendre'), 'accueil : « À finir · Song », Reprendre');
  ok(!(await page.$('.ph-unsaved')), '… sans bandeau « Pas enregistrée »');
  await shot('2-a-finir');
  await c('songmore');
  await shot('5-plus');
  await c('songren');
  await page.fill('#phName', 'Mon brouillon');
  await page.click('.ph-sheet .ph-next');
  await wait(400);
  ok((await songs())[0].title === 'Mon brouillon' && !!(await text('.ph-todo')), 'Plus › Renommer : toujours à finir');
  await c('edit');
  await wait(200);
  ok((await hash()) === '#scenes' && (await page.$$('.ph-sc')).length === n + 1, 'Reprendre rouvre Song');
  await c('add', '[data-id="outro"]');
  await saved();
  await shot('1-enregistre');
  await c('undo');
  await saved();
  ok((await songs())[0].scenes === n + 1, '↶ est enregistré aussi');
  await c('step', '[data-v="mix"]');
  ok((await text('#phFoot [data-act="create"]')) === 'Terminé', 'Mixeur : Terminé');
  await saved();
  await shot('6-termine');

  // 3. terminé, modifié, annulé
  await c('create');
  await wait(900);
  l = await songs();
  ok((await hash()) === '' && l.length === 1 && l[0].id === id && !l[0].todo && l[0].title === 'Mon brouillon' && !(await text('.ph-todo')), 'Terminé : la même chanson, plus « à finir »');
  await c('play');
  const nv = await count(id);
  await c('edit');
  await wait(300);
  await page.goBack();
  await wait(500);
  ok(!(await page.$('.ph-toast')) && nv === (await count(id)), 'ouverte et refermée sans rien changer : rien n’est écrit');
  await c('edit');
  await c('step', '[data-v="tempo"]');
  for (let i = 0; i < 5; i++) await c('tempo', '[data-d="1"]');
  await page.goBack();
  await page.waitForSelector('.ph-toast [data-act="putback"]');
  ok((await songs())[0].tempo === tempo + 5 && /Changements gardés/.test(await text('.ph-toast')), `Modifier puis ‹ : ${await text('.ph-toast')}`);
  ok((await text('.ph-song .m')).includes(`${tempo + 5} BPM`), '… l’accueil montre le nouveau tempo');
  await shot('3-gardes');
  await c('putback');
  await wait(500);
  ok((await songs())[0].tempo === tempo, 'Annuler : l’ancien tempo');

  // 4. versions
  await c('songmore');
  await c('versions');
  await page.waitForFunction((t) => [...document.querySelectorAll('.ph-ver small')].some((x) => x.textContent.startsWith(`${t} BPM`)), tempo + 5);
  await shot('4-versions');
  await c('verplay', '[data-v="now"]');
  await wait(200);
  ok((await text('.ph-ver.now [data-act="verplay"]')) === '■', 'Versions : ▶ devient ■');
  await c('verplay', '[data-v="now"]');
  ok((await text('.ph-ver.now [data-act="verplay"]')) === '▶' && !!(await page.$('.ph-ver')), '… et s’arrête, la feuille reste');
  const rows = await page.$$('.ph-vers .ph-ver');
  for (const r of rows) {
    if (!(await r.textContent()).includes(`${tempo + 5} BPM`)) continue;
    await (await r.$('[data-act="verback"]')).click();
    break;
  }
  await wait(500);
  ok((await songs())[0].tempo === tempo + 5 && /Version reprise/.test(await text('.ph-toast')), 'Revenir : la version choisie');
  await c('putback');
  await wait(500);
  ok((await songs())[0].tempo === tempo, '… Annuler');

  // 5. un autre onglet l'a modifiée entre-temps
  const other = await open();
  await c('edit');
  await page.waitForFunction(() => location.hash === '#parties');
  await c('step', '[data-v="tempo"]');
  await other.evaluate(async (i) => {
    const p = JSON.parse(await SS.store.get(i));
    p.tempo = 61;
    p.phone.tempo = 61;
    await SS.store.put(p, SS.serialize(p));
  }, id);
  await c('tempo', '[data-d="1"]');
  await page.waitForSelector('.ph-saved.bad');
  ok((await text('.ph-saved')).includes('Modifiée ailleurs'), 'autre onglet : « Modifiée ailleurs » en haut');
  await page.goBack();
  await page.waitForSelector('.ph-toast');
  await wait(300);
  l = await songs();
  ok(l.length === 2 && l.some((s) => s.id === id && s.tempo === 61) && l.some((s) => s.title === 'Mon brouillon (2)' && s.tempo === tempo + 1), `‹ : les deux sont là (${await text('.ph-toast')})`);
  await c('songmore');
  await c('del');
  ok((await page.$$('.ph-song')).length === 1 && /supprimée/.test(await text('.ph-toast')) && !(await page.$('.ph-veil')), 'Plus › Supprimer');

  // 6. un MIDI importé depuis Style juste après un geste : la chanson d'avant garde ce geste
  await page.evaluate(() => {
    const st = window.setTimeout; // l'écriture différée n'aura jamais lieu d'elle-même
    window.setTimeout = (f, d, ...x) => st(f, d === 700 ? 6e5 : d, ...x);
  });
  const midi = await page.evaluate(() => Array.from(SS.midi.exportProject(SS.phoneSong.build(SS.phoneSong.fresh('pop'))).bytes));
  const before = (await songs()).map((s) => s.id);
  await c('new');
  await c('style');
  await c('tempo', '[data-d="1"]');
  await page.goBack();
  await c('new');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), c('mdopen')]);
  await fc.setFiles({ name: 'train-de-nuit.mid', mimeType: 'audio/midi', buffer: Buffer.from(midi) });
  await page.waitForSelector('text=Train de nuit');
  await page.waitForSelector('text=Chanson créée'); // le titre s'affiche avant la fin de l'enregistrement
  const added = (await songs()).filter((s) => !before.includes(s.id));
  ok(added.length === 2 && added.some((s) => s.tempo === 101 && s.todo), `importer un MIDI : la chanson commencée est gardée (${added.map((s) => s.title).join(', ')})`);

  ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
