/*
 * Faux Google pour les tests e2e de Google Drive (tests/e2e/gdrive.js, tests/e2e/gdrive-phone.js) :
 * l'API Drive v3 simulée en mémoire (page.route) et Google Identity Services simulé dans la page.
 */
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


/** Branche le faux Google sur une page, avant son chargement. */
async function install(page) {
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
}

module.exports = { drive, install };
