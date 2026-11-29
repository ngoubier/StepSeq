/*
 * Google Drive (js/gdrive.js, js/drivepanel.js), avec un faux Google (connexion et API Drive simulées dans la page) :
 *   node tests/e2e/gdrive.js [dossier-captures]
 * Enregistrer sur Drive (fenêtre « Demander », connexion la première fois, remplacement au 2e envoi, audio .wav),
 * onglet Options ▸ Google Drive, nuage de « Mes chansons », Ouvrir depuis Drive, outils Claude.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.argv[2];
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

/* ---------- faux Drive ---------- */
const drive = { files: [], n: 0, calls: [] };
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
const valueOf = (q, key) => (q.match(new RegExp(`key='${key}' and value='([^']*)'`)) || [])[1];
function parseMultipart(buf, type) {
  const boundary = type.match(/boundary=(.+)$/)[1];
  const text = buf.toString('latin1');
  const parts = text.split(`--${boundary}`).slice(1, -1).map((p) => p.replace(/^\r\n/, '').replace(/\r\n$/, ''));
  const body = (p) => p.slice(p.indexOf('\r\n\r\n') + 4);
  return { meta: JSON.parse(Buffer.from(body(parts[0]), 'latin1').toString('utf8')), data: Buffer.from(body(parts[1]), 'latin1') };
}
async function fakeDrive(route) {
  const req = route.request();
  const url = new URL(req.url());
  const method = req.method();
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
  drive.calls.push(`${method} ${url.pathname}`);
  if (url.pathname === '/drive/v3/about') return json(route, { user: { displayName: 'Nicolas Test', emailAddress: 'test@example.com' } });
  const m = url.pathname.match(/^\/(upload\/)?drive\/v3\/files(?:\/([^/]+))?$/);
  if (!m) return json(route, { error: { message: 'inconnu' } }, 404);
  const [, upload, id] = m;
  const view = (f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: f.modifiedTime, size: String(f.data ? f.data.length : 0), appProperties: f.appProperties, webViewLink: `https://drive.google.com/file/d/${f.id}` });
  if (method === 'GET' && id) {
    const f = drive.files.find((x) => x.id === id);
    if (!f) return json(route, { error: { message: 'absent' } }, 404);
    return route.fulfill({ status: 200, contentType: f.mimeType, headers: { 'Access-Control-Allow-Origin': '*' }, body: f.data });
  }
  if (method === 'GET') {
    const q = url.searchParams.get('q');
    let list = drive.files;
    if (q.includes("mimeType = 'application/vnd.google-apps.folder'")) list = list.filter((f) => f.mimeType === 'application/vnd.google-apps.folder');
    else {
      const parent = q.match(/^'([^']+)' in parents/)[1];
      list = list.filter((f) => (f.parents || []).includes(parent));
      const sid = valueOf(q, 'stepseqId');
      const kind = valueOf(q, 'kind');
      if (sid) list = list.filter((f) => f.appProperties && f.appProperties.stepseqId === sid && f.appProperties.kind === kind);
    }
    return json(route, { files: list.map(view) });
  }
  const now = new Date(Date.now() + drive.n * 1000).toISOString();
  if (!upload && method === 'POST') {
    const f = { id: `d${++drive.n}`, modifiedTime: now, ...JSON.parse(req.postData()) };
    drive.files.push(f);
    return json(route, view(f));
  }
  const { meta, data } = parseMultipart(req.postDataBuffer(), req.headers()['content-type']);
  if (method === 'POST') {
    const f = { id: `d${++drive.n}`, modifiedTime: now, ...meta, data };
    drive.files.push(f);
    return json(route, view(f));
  }
  const f = drive.files.find((x) => x.id === id);
  Object.assign(f, meta, { data, modifiedTime: now });
  return json(route, view(f));
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.route('https://www.googleapis.com/**', fakeDrive);
  await page.addInitScript(() => {
    localStorage.setItem('stepseq.driveClientId', 'test-client.apps.googleusercontent.com');
    window.__gisCalls = [];
    window.google = {
      accounts: {
        oauth2: {
          initTokenClient: (cfg) => ({
            requestAccessToken: (o) => {
              window.__gisCalls.push(o.prompt);
              setTimeout(() => cfg.callback({ access_token: 'jeton', expires_in: 3600 }), 50);
            },
          }),
          hasGrantedAllScopes: () => true,
          revoke: (t, cb) => cb && cb(),
        },
      },
    };
  });
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForTimeout(1000);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name) });

  // menu principal
  await page.click('#appMenuBtn');
  ok(await page.isVisible('#driveSave') && await page.isVisible('#driveOpen'), 'le menu principal a « Enregistrer sur Drive » et « Ouvrir depuis Drive… »');
  await shot('1-menu.png');
  await page.click('#driveSave');
  // réglage par défaut « Demander » : la fenêtre, case audio décochée
  await page.waitForSelector('#gdSendDialog[open]');
  ok(!(await page.isChecked('#gdSendAudio')), 'fenêtre Enregistrer sur Drive : « Avec l’audio » décoché au départ');
  await shot('2-demander.png');
  await page.click('#gdSendDialog button[value=send]');
  // première fois : se connecter
  await page.waitForSelector('#gdConnectDialog[open]');
  ok(true, 'la première fois : la fenêtre « Se connecter avec Google »');
  await shot('3-connexion.png');
  await page.click('#gdSignIn');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('Enregistré sur Drive'), null, { timeout: 10000 });
  await shot('4-envoye.png');
  const title = await page.inputValue('#title');
  const songs1 = drive.files.filter((f) => f.appProperties && f.appProperties.kind === 'song');
  ok(drive.files.some((f) => f.name === 'StepSeq' && f.mimeType === 'application/vnd.google-apps.folder'), 'le dossier StepSeq est créé');
  ok(songs1.length === 1 && songs1[0].name.endsWith('.stepseq.json') && songs1[0].parents[0] === drive.files[0].id, `la chanson est dans le dossier (${songs1[0] && songs1[0].name})`);
  ok(JSON.parse(songs1[0].data.toString('utf8')).id === (await ev(() => SS.claudeTools._project().id)), 'le fichier envoyé est bien la chanson en cours');
  ok(!drive.files.some((f) => f.appProperties && f.appProperties.kind === 'audio'), 'pas d’audio sans la case');

  // 2e envoi : même fichier remplacé, sans reconnexion ni question si « Jamais »
  await ev(() => SS.gdrive.setPrefs({ audio: 'never' }));
  await ev(() => SS.drivePanel.save());
  ok(drive.files.filter((f) => f.appProperties && f.appProperties.kind === 'song').length === 1 && drive.calls.some((c) => c.startsWith('PATCH /upload')), '2e envoi : le même fichier est remplacé');
  ok((await ev(() => window.__gisCalls)).length === 1, 'pas de nouvelle connexion au 2e envoi');

  // audio (outil Claude)
  const r = await ev(() => StepSeq.driveEnregistrer({ audio: true }));
  const wav = drive.files.find((f) => f.appProperties && f.appProperties.kind === 'audio');
  ok(r.ok && wav && wav.name.endsWith('.wav') && wav.data.slice(0, 4).toString() === 'RIFF', `driveEnregistrer({ audio: true }) : un .wav à côté (${wav ? Math.round(wav.data.length / 1024) + ' Ko' : 'absent'})`);

  // Options ▸ Google Drive
  await page.click('#appMenuBtn');
  await page.click('#optionsBtn');
  await page.click('#optTabDrive');
  ok((await page.textContent('#gdAccount')).includes('Nicolas'), 'Options ▸ Google Drive : le compte connecté');
  ok(await ev(() => document.querySelector('#gdAudio .active').dataset.v === 'never'), 'Options : le réglage audio');
  await ev(() => SS.gdrive.setPrefs({ audio: 'ask' }));
  await page.click('#optTabDisplay');
  await page.click('#optTabDrive');
  await shot('5-options.png');
  await page.click('#optionsDialog .dlg-footer button[type=submit]');

  // Mes chansons : nuage vert
  await page.click('#appMenuBtn');
  await page.click('#songsBtn');
  await page.waitForSelector('#songsDialog[open]');
  ok(await page.isVisible('.song-row.current .song-cloud.ok'), 'Mes chansons : nuage vert sur la chanson envoyée');
  await shot('6-mes-chansons.png');
  await page.click('#songsClose');

  // Ouvrir depuis Drive : une autre chanson posée dans le dossier
  await ev(async () => {
    const p = SS.newProject();
    p.title = 'Chanson du Drive';
    window.__other = { id: p.id, json: SS.serialize(p) };
  });
  const other = await ev(() => window.__other);
  drive.files.push({ id: 'autre', name: 'Chanson du Drive.stepseq.json', mimeType: 'application/json', parents: [drive.files[0].id], modifiedTime: new Date(Date.now() + 99e6).toISOString(), appProperties: { stepseqId: other.id, kind: 'song' }, data: Buffer.from(other.json) });
  await page.click('#appMenuBtn');
  await page.click('#driveOpen');
  await page.waitForSelector('#gdOpenDialog[open] .gd-row');
  const rows = await page.$$eval('#gdOpenList .gd-row', (rs) => rs.map((r) => r.textContent));
  ok(rows.length === 2 && rows[0].includes('Chanson du Drive') && rows[1].includes('♪ audio'), `Ouvrir depuis Drive : la liste (${rows.length} chansons, la plus récente en haut, ♪ audio)`);
  await shot('7-ouvrir.png');
  await page.click('#gdOpenGo');
  await page.waitForFunction(() => document.getElementById('title').value === 'Chanson du Drive', null, { timeout: 5000 });
  ok(true, 'la chanson choisie est ouverte');
  ok(await page.waitForFunction(() => SS.gdrive.status(SS.claudeTools._project().id, Date.now() - 1000) === 'ok', null, { timeout: 5000 }).then(() => true, () => false), 'la chanson ouverte depuis Drive a son nuage vert');

  // outils Claude
  const st = await ev(() => StepSeq.drive());
  ok(st.ok && st.connecte && st.chansons.length === 2, 'StepSeq.drive() : état et liste');
  const o = await ev((t) => StepSeq.driveOuvrir({ nom: t }), title);
  ok(o.ok && (await page.inputValue('#title')) === title, 'StepSeq.driveOuvrir : rouvre la première chanson');

  // déconnexion
  await ev(() => SS.gdrive.signOut());
  ok(!(await ev(() => SS.gdrive.prefs().connected)), 'Se déconnecter');
  ok(!errs.length, `pas d’erreur JavaScript${errs.length ? ' : ' + errs.join(' | ') : ''}`);
  await b.close();
  server.close();
})();
