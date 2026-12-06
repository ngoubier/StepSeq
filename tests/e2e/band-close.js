/*
 * Fermer l'assistant « Nouvelle chanson » sans rien créer (js/band.js) : croix, Échap, Fermer laissent le projet
 * intact ; « Créer la chanson » demande confirmation avant de remplacer le projet, Échap ferme d'abord la confirmation.
 *   node tests/e2e/band-close.js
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

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));


  const demo=JSON.parse(fs.readFileSync(path.join(ROOT,'demos','train-de-nuit.stepseq.json'),'utf8'));
  demo.tracks=demo.tracks.slice(0,2);
  await page.addInitScript((p)=>{if(!sessionStorage.seed){localStorage.setItem('stepseq.autosave',JSON.stringify(p));sessionStorage.seed='1';}},demo);
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1200);
  // fermer garde un brouillon (project.wizard) : les pistes, elles, ne bougent pas (la version du format monte au premier enregistrement : ignorée) ; « Remplacer le brouillon ? » : OK
  page.on('dialog',(d)=>d.accept());
  // grille faite à la main : l'assistant demande d'abord s'il la reprend (js/bandgridread.js) ; ici, « Ouvrir sans reprendre »
  const ouvrir=async()=>{await page.click('#viewWiz');await page.waitForTimeout(150);if(await page.isVisible('#brgSkip'))await page.click('#brgSkip');};
  const P=()=>page.evaluate(()=>{const p=JSON.parse(localStorage.getItem('stepseq.autosave'));delete p.wizard;delete p.version;return JSON.stringify(p);});
  // le premier enregistrement normalise le projet du départ (identifiant, clés…) : on prend la référence après un premier aller-retour
  await ouvrir(); await page.click('#bandStyles [data-v="edm"]');await page.click('#bandClose');
  await page.waitForTimeout(900);
  const original=await P();
  for(let i=0;i<3;i++){
    await ouvrir(); 
    if(i){await page.click('#bandStyles [data-v="edm"]');await page.locator('#bandPresets .band-preset').nth(i).click();}
    await page.click('#bandClose');
    await page.waitForTimeout(600);
    ok(!(await page.isVisible('#bandDialog')) && await P()===original, `fermeture ${i+1} par la croix : projet intact`);
  }
  await ouvrir(); await page.keyboard.press('Escape');
  ok(!(await page.isVisible('#bandDialog')) && await P()===original,'Échap ferme sans créer de piste');
  await ouvrir(); await page.click('#bandClose');
  ok(!(await page.isVisible('#bandDialog')) && await P()===original,'Fermer conserve le projet');
  await ouvrir(); for (let i = 0; i < 40 && !(await page.isVisible('#bwCreate')); i++) await page.dispatchEvent('#bwNext', 'click'); await page.click('#bwCreate');
  ok(await page.isVisible('#bandConfirm'),'création de la chanson : confirmation avant de remplacer le projet');
  await page.keyboard.press('Escape');
  ok(await page.isVisible('#bandDialog') && !(await page.isVisible('#bandConfirm')),'Échap ferme d’abord la confirmation');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  ok(!(await page.isVisible('#bandDialog')) && await P()===original,'annuler la création de chanson conserve le projet');
  await ouvrir(); for (let i = 0; i < 40 && !(await page.isVisible('#bwCreate')); i++) await page.dispatchEvent('#bwNext', 'click'); await page.click('#bwCreate');await page.click('#bcfSong');
  await page.waitForTimeout(1200);
  const p=JSON.parse(await P());
  ok(p.tracks.length>2 && p.tracks.every((t)=>t.band) && p.playMode==='song','confirmer : la chanson remplace le projet');
  ok(!errs.length,'aucune erreur JavaScript : '+errs.join(' | '));
  await b.close();server.close();
})();
