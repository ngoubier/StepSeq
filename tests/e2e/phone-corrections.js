/*
 * Téléphone : petites corrections (écran Style, Nappe, barre du Looper, bulles d'aide, mode silencieux) :
 *   node tests/e2e/phone-corrections.js [dossier-captures]
 * En 390 × 760 et en 360 × 640 :
 *  1. Style : deux colonnes, noms entiers ; en 390 × 760 tout tient sans défiler ;
 *  2. Nappe : pas d'onglets Motifs | Pas | Jouer ; Basse : les trois ;
 *  3. Looper : chaque réglage du haut porte son nom, entier, sur une ligne dans l'écran ; menus sous la barre ; les deux « ? »
 *     au bout des onglets et de la ligne du son ;
 *  4. bulles d'aide : « tu », jamais « vous » ;
 *  5. la page se dit « joue de la musique » (Audio Session), et « joue et enregistre » le temps du Micro.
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
const SHOTS = process.argv[2];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const errs = [];
  const run = async (w, h) => {
    const at = (m) => `${w} × ${h} : ${m}`;
    const shot = async (p, n) => SHOTS && (await p.screenshot({ path: path.join(SHOTS, `${n}-${w}.png`) }));
    const act = (p, a, more = '') => p.click(`[data-act="${a}"]${more}`);
    const open = async () => {
      const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
      p.setDefaultTimeout(10000);
      p.on('pageerror', (e) => errs.push(e.message));
      // un iPhone : la session audio, et ce qu'elle a été
      await p.addInitScript(() => {
        window.__types = [];
        Object.defineProperty(navigator, 'audioSession', { value: { set type(v) { window.__types.push(v); }, get type() { return window.__types.at(-1) || 'auto'; } } });
      });
      await p.goto(`http://localhost:${server.address().port}/telephone.html`);
      await p.waitForSelector('[data-act="new"]');
      return p;
    };
    const song = async () => {
      const p = await open();
      await act(p, 'new');
      const st = await p.evaluate(() => {
        const body = document.querySelector('#phBody');
        const all = [...document.querySelectorAll('.ph-style')];
        return { n: all.length, cols: new Set(all.map((x) => Math.round(x.getBoundingClientRect().left))).size, over: body.scrollHeight - body.clientHeight, cut: all.filter((x) => x.scrollWidth > x.clientWidth || x.scrollHeight > x.clientHeight).length, low: Math.min(...all.map((x) => x.getBoundingClientRect().height)) };
      });
      ok(st.n === 18 && st.cols === 2 && !st.cut && st.low >= 48, at(`Style en deux colonnes, rien de coupé ${JSON.stringify(st)}`));
      if (h >= 760) ok(st.over <= 0, at('Style : tout tient sans défiler'));
      await shot(p, '1-style');
      await act(p, 'style');
      await act(p, 'step', '[data-v="musiciens"]');
      await act(p, 'madd');
      await act(p, 'maddk', '[data-k="pad"]');
      await act(p, 'step', '[data-v="parties"]');
      await act(p, 'cell', '[data-sc="verse"][data-mu="bass"]');
      ok((await p.$$('.ph-tabs button')).length === 3, at('Basse : Motifs | Pas | Jouer'));
      const tip = await p.evaluate(() => {
        document.querySelector('.ph-tabs button:last-child').click();
        document.querySelector('#phTip .help-tip').click();
        return document.querySelector('.help-dialog[open] .help-dialog-text, .help-bubble').textContent;
      });
      ok(/\btu\b|Touche |Glisse |Tiens /.test(tip) && !/\bvous\b|\bvo(tre|s)\b|[a-zé]{2}ez\b/i.test(tip), at('bulle de Jouer : « tu »'));
      await p.keyboard.press('Escape');
      await act(p, 'back');
      await act(p, 'cell', '[data-sc="verse"][data-mu="pad"]');
      ok(!(await p.$('.ph-tabs')) && !!(await p.$('.ph-trio')), at('Nappe : pas d’onglets, les motifs directement'));
      await shot(p, '2-nappe');
      await p.close();
    };
    const looper = async () => {
      const p = await open();
      ok((await p.evaluate(() => navigator.audioSession.type)) === 'playback', at('mode silencieux : la page joue de la musique'));
      await act(p, 'looper');
      await p.waitForSelector('.lp-pad');
      const top = await p.evaluate(() => {
        const vis = [...document.querySelectorAll('.lp-top > *')].filter((x) => x.getBoundingClientRect().width);
        const r = vis.map((x) => x.getBoundingClientRect());
        return {
          names: vis.map((x) => (x.querySelector('.lp-long, .lp-nm') || { textContent: '' }).textContent.trim()).filter(Boolean),
          cut: vis.filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.id || x.className),
          right: Math.max(...r.map((x) => x.right)),
          tops: new Set(r.map((x) => Math.round(x.top))).size,
        };
      });
      ok(top.names.join() === 'Tonalité,Tempo,Longueur,Clic,Décompte,Calé' && !top.cut.length && top.right <= w && top.tops === 1, at(`Looper, haut ${JSON.stringify(top)}`));
      await shot(p, '3-looper');
      const under = async (btn, pop) => {
        await p.click(btn);
        return p.evaluate((s) => document.querySelector(s).getBoundingClientRect().top >= document.querySelector('.lp-top').getBoundingClientRect().bottom - 2, pop);
      };
      ok((await under('#lpKey', '#lpKeyPop')) && (await under('#lpTempo', '#lpTempoPop')), at('Tonalité et Tempo s’ouvrent sous la barre'));
      await p.click('#lpTempo');
      await p.selectOption('#lpLen', '4');
      ok((await p.$eval('#lpLen', (x) => x.value)) === '4', at('Longueur se choisit'));
      const tips = await p.evaluate(() => {
        const mid = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.top + r.height / 2; };
        return [Math.abs(mid('#lpViews .help-tip') - mid('#lpViews .btn')), Math.abs(mid('#lpHelpSrc .help-tip') - mid('#lpSound'))];
      });
      ok(tips.every((d) => d < 6), at(`les deux « ? » au bout de leur ligne ${tips.map(Math.round)}`));
      await p.locator('#lpTabs button', { hasText: 'Micro' }).click();
      const type = (t) => p.waitForFunction((v) => navigator.audioSession.type === v, t).then(() => true, () => false);
      ok(await type('play-and-record'), at('Micro : la page joue et enregistre'));
      await p.locator('#lpTabs button', { hasText: 'Batterie' }).click();
      ok(await type('playback'), at('Micro quitté : la page joue de nouveau'));
      await p.setViewportSize({ width: 844, height: 390 });
      const wide = await p.evaluate(() => document.querySelector('.lp-top').getBoundingClientRect().height);
      ok(wide < 60, at(`téléphone couché : le haut du Looper sur une ligne (${wide})`));
      await p.close();
    };
    await Promise.all([song(), looper()]);
  };
  await Promise.all([run(390, 760), run(360, 640)]);
  ok(!errs.length, 'aucune erreur JavaScript ' + errs.join(' | '));
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
