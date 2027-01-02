/*
 * Google Drive : ranger les chansons dans un dossier « StepSeq » du Drive de l'utilisateur, et les rouvrir.
 *
 * Connexion : Google Identity Services (un jeton OAuth obtenu dans le navigateur, sans serveur), droit « drive.file » :
 * StepSeq ne voit et ne modifie que les fichiers qu'il a créés lui-même, rien d'autre du Drive.
 * Fichiers : l'API Drive v3 appelée en fetch. Chaque chanson = un fichier StepSeq (.stepseq.json) et, si on le
 * demande, son audio (.wav, ou .mp3 depuis le téléphone) ou son MIDI (.mid, téléphone), reconnus par leurs propriétés stepseqId (project.id) et kind
 * (song | audio | midi).
 *
 * Les fonctions pures (requêtes, liste du dossier, nuage de « Mes chansons ») sont en tête et testées sous Node ;
 * le réseau suit. L'interface est dans js/drivepanel.js (ordinateur) et js/phone.js (téléphone).
 */
window.SS = window.SS || {};

SS.gdrive = (() => {
  /*
   * ID client OAuth de StepSeq (Google Cloud ▸ API et services ▸ Identifiants ▸ ID client OAuth « Application Web »,
   * origine autorisée https://ngoubier.github.io). Pour un essai ailleurs : localStorage « stepseq.driveClientId ».
   */
  const CLIENT_ID = '860115004142-m4g2m3adk9e7mtkdlcgc0jf4nqqpglsm.apps.googleusercontent.com';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER_NAME = 'StepSeq';
  const FOLDER_MIME = 'application/vnd.google-apps.folder';
  const API = 'https://www.googleapis.com/drive/v3';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  const GIS = 'https://accounts.google.com/gsi/client';
  const PREF = 'stepseq.drive'; // localStorage : réglages, compte, chansons envoyées
  const TOKEN = 'stepseq.driveToken'; // sessionStorage : le jeton (une heure), pour ne pas se reconnecter à chaque rechargement
  const SMALL = 5 * 1024 * 1024; // au-delà : envoi en plusieurs temps (« resumable »)
  const FILE_FIELDS = 'id,name,modifiedTime,size,appProperties,webViewLink';

  /* ---------- Fonctions pures ---------- */

  /** Une chaîne entre apostrophes pour les requêtes de recherche de Drive. */
  const quote = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const folderQuery = () => `name = ${quote(FOLDER_NAME)} and mimeType = ${quote(FOLDER_MIME)} and trashed = false`;
  const inFolderQuery = (folderId) => `${quote(folderId)} in parents and trashed = false`;
  /** Le fichier d'une chanson (kind 'song') ou son audio (kind 'audio'), dans le dossier. */
  const songQuery = (folderId, songId, kind) =>
    `${inFolderQuery(folderId)} and appProperties has { key='stepseqId' and value=${quote(songId)} } and appProperties has { key='kind' and value=${quote(kind)} }`;

  /** « Néons en fuite.stepseq.json » → « Néons en fuite ». */
  const titleOf = (name) => String(name || '').replace(/\.stepseq\.json$/i, '').replace(/\.(json|wav)$/i, '');
  const audioName = (title) => `${(title || 'chanson').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'chanson'}.wav`;

  /** Liste du dossier → les chansons (avec l'audio rangé à côté s'il existe), la plus récente en premier. */
  function songsOf(files) {
    const props = (f) => f.appProperties || {};
    const audio = new Map();
    const sounds = new Map(); // les sons joints (js/songsounds.js), rangés à côté
    (files || []).forEach((f) => props(f).kind === 'audio' && props(f).stepseqId && audio.set(props(f).stepseqId, f));
    (files || []).forEach((f) => props(f).kind === 'sounds' && props(f).stepseqId && sounds.set(props(f).stepseqId, f));
    return (files || [])
      .filter((f) => props(f).kind === 'song')
      .map((f) => {
        const songId = props(f).stepseqId || null;
        const a = songId ? audio.get(songId) : null;
        const so = songId ? sounds.get(songId) : null;
        return { id: f.id, songId, title: titleOf(f.name), modified: Date.parse(f.modifiedTime) || 0, size: Number(f.size) || 0, audioId: a ? a.id : null, soundsId: so ? so.id : null, link: f.webViewLink || null };
      })
      .sort((a, b) => b.modified - a.modified);
  }

  /** Nuage de « Mes chansons » : 'ok' (Drive à jour), 'changed' (modifiée depuis l'envoi), null (jamais envoyée). */
  function cloudStatus(sent, updated) {
    if (!sent || !sent.at) return null;
    return updated > sent.at + 2000 ? 'changed' : 'ok';
  }

  /** Corps d'un envoi « multipart » : les métadonnées (JSON) puis le contenu. Renvoie les morceaux d'un Blob. */
  function multipartParts(meta, body, type, boundary) {
    return [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${type}\r\n\r\n`,
      body,
      `\r\n--${boundary}--`,
    ];
  }

  /** Métadonnées d'un fichier : à la création (dossier, propriétés), ou à la mise à jour (le nom seulement). */
  function fileMeta({ name, folderId, songId, kind, mime, update }) {
    if (update) return kind === 'audio' ? { name, mimeType: mime } : { name }; // l'audio peut passer de .wav à .mp3
    return { name, mimeType: mime, parents: [folderId], appProperties: { stepseqId: songId, kind } };
  }

  /* ---------- Réglages (localStorage) ---------- */

  const DEFAULTS = { audio: 'ask', withSave: false, connected: false, account: null, folderId: null, sent: {} };
  function prefs() {
    try {
      const p = JSON.parse(globalThis.localStorage?.getItem(PREF) || '{}');
      return { ...DEFAULTS, ...p, sent: { ...(p.sent || {}) } };
    } catch (e) {
      return { ...DEFAULTS, sent: {} };
    }
  }
  function setPrefs(patch) {
    const p = { ...prefs(), ...patch };
    try {
      globalThis.localStorage?.setItem(PREF, JSON.stringify(p));
    } catch (e) {
      /* stockage indisponible */
    }
    return p;
  }
  /** Note l'envoi (ou l'ouverture) d'une chanson : son nuage passe au vert. */
  function markSent(songId, fileId) {
    const p = prefs();
    p.sent[songId] = { fileId, at: Date.now() };
    setPrefs({ sent: p.sent });
  }
  const status = (songId, updated) => (configured() && prefs().connected ? cloudStatus(prefs().sent[songId], updated) : null);

  function clientId() {
    try {
      return globalThis.localStorage?.getItem('stepseq.driveClientId') || CLIENT_ID;
    } catch (e) {
      return CLIENT_ID;
    }
  }
  const configured = () => !!clientId();

  /* ---------- Connexion (Google Identity Services) ---------- */

  let token = null; // { access, exp }
  try {
    const t = JSON.parse(globalThis.sessionStorage?.getItem(TOKEN) || 'null');
    if (t && t.exp > Date.now() + 60e3) token = t;
  } catch (e) {
    /* pas de jeton gardé */
  }
  const signedIn = () => !!token && token.exp > Date.now() + 60e3;
  function setToken(t) {
    token = t;
    try {
      if (t) globalThis.sessionStorage?.setItem(TOKEN, JSON.stringify(t));
      else globalThis.sessionStorage?.removeItem(TOKEN);
    } catch (e) {
      /* stockage indisponible */
    }
  }

  let gisP = null;
  /** Charge le script de Google (une fois). Le charger à l'avance garde la fenêtre Google ouverte au clic. */
  function loadGis() {
    if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
    if (!gisP) {
      gisP = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = GIS;
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => {
          gisP = null;
          reject(new Error('Google est injoignable : vérifie la connexion internet.'));
        };
        document.head.append(s);
      });
    }
    return gisP;
  }
  const preload = () => (configured() ? loadGis().catch(() => {}) : Promise.resolve());

  const abort = (msg) => Object.assign(new Error(msg), { name: 'AbortError' });

  /**
   * Demande un jeton à Google. La première fois, la fenêtre Google demande le compte et l'accord ;
   * ensuite elle s'ouvre et se referme presque aussitôt. À appeler depuis un clic ou une touche.
   */
  async function signIn() {
    if (!configured()) throw new Error('Google Drive n’est pas encore configuré dans StepSeq (ID client manquant).');
    await loadGis();
    const p = prefs();
    const t = await new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId(),
        scope: SCOPE,
        callback: (r) => {
          if (r.error) return reject(r.error === 'access_denied' ? abort('Accès refusé à Google Drive.') : new Error(r.error_description || r.error));
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(abort('Accès à Google Drive non accordé.'));
          resolve({ access: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 });
        },
        error_callback: (e) => reject(e && e.type === 'popup_failed_to_open' ? new Error('La fenêtre Google a été bloquée par le navigateur.') : abort('Connexion à Google annulée.')),
      });
      client.requestAccessToken({ prompt: p.connected ? '' : 'consent', login_hint: (p.account && p.account.email) || undefined });
    });
    setToken(t);
    let account = p.account;
    try {
      const about = await api(`${API}/about?fields=user(displayName,emailAddress,photoLink)`).then((r) => r.json());
      account = { name: about.user.displayName || '', email: about.user.emailAddress || '', photo: about.user.photoLink || '' };
    } catch (e) {
      /* le compte s'affichera plus tard */
    }
    setPrefs({ connected: true, account });
    return t;
  }

  function signOut() {
    const t = token;
    setToken(null);
    folderId = null;
    setPrefs({ connected: false, account: null, folderId: null });
    try {
      if (t && globalThis.google?.accounts?.oauth2) google.accounts.oauth2.revoke(t.access, () => {});
    } catch (e) {
      /* déjà déconnecté */
    }
  }

  /* ---------- API Drive ---------- */

  /** Appel authentifié ; une erreur en français, et « auth » quand le jeton n'est plus bon. */
  async function api(url, opts = {}) {
    if (!signedIn()) throw Object.assign(new Error('Connexion à Google Drive expirée.'), { code: 'auth' });
    let r;
    try {
      r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token.access}` } });
    } catch (e) {
      throw new Error('Google Drive est injoignable : vérifie la connexion internet.');
    }
    if (r.status === 401) {
      setToken(null);
      throw Object.assign(new Error('Connexion à Google Drive expirée.'), { code: 'auth' });
    }
    if (!r.ok) {
      let msg = `erreur ${r.status}`;
      try {
        msg = (await r.json()).error.message || msg;
      } catch (e) {
        /* réponse sans détail */
      }
      if (r.status === 403 && /quota|storage/i.test(msg)) msg = 'ton Drive est plein';
      throw new Error(`Google Drive : ${msg}`);
    }
    return r;
  }
  const getJson = (url) => api(url).then((r) => r.json());
  const search = (q, extra = '') => getJson(`${API}/files?q=${encodeURIComponent(q)}&spaces=drive&fields=files(${FILE_FIELDS})&pageSize=1000${extra}`).then((r) => r.files || []);

  let folderId = null;
  /** Le dossier « StepSeq » (créé la première fois). */
  async function folder() {
    if (folderId) return folderId;
    const found = await search(folderQuery(), '&orderBy=createdTime');
    if (found.length) folderId = found[0].id;
    else {
      const r = await api(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }) });
      folderId = (await r.json()).id;
    }
    setPrefs({ folderId });
    return folderId;
  }
  const folderLink = (id = folderId || prefs().folderId) => (id ? `https://drive.google.com/drive/folders/${id}` : 'https://drive.google.com/drive/my-drive');

  /** Crée ou remplace un fichier (multipart s'il est petit, en plusieurs temps sinon). */
  async function upload({ id, meta, body, type }) {
    const size = typeof body === 'string' ? new Blob([body]).size : body.byteLength ?? body.size;
    const base = `${UPLOAD}/files${id ? '/' + id : ''}`;
    const method = id ? 'PATCH' : 'POST';
    if (size <= SMALL) {
      const boundary = 'stepseq' + Math.random().toString(36).slice(2);
      const r = await api(`${base}?uploadType=multipart&fields=${FILE_FIELDS}`, { method, headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: new Blob(multipartParts(meta, body, type, boundary)) });
      return r.json();
    }
    const start = await api(`${base}?uploadType=resumable&fields=${FILE_FIELDS}`, { method, headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(size) }, body: JSON.stringify(meta) });
    const where = start.headers.get('Location');
    if (!where) throw new Error('Google Drive : envoi refusé');
    let r;
    try {
      r = await fetch(where, { method: 'PUT', headers: { 'Content-Type': type }, body });
    } catch (e) {
      throw new Error('Google Drive est injoignable : vérifie la connexion internet.');
    }
    if (!r.ok) throw new Error(`Google Drive : erreur ${r.status} pendant l’envoi`);
    return r.json();
  }

  /** Envoie un fichier de la chanson : remplace celui qui est déjà dans le dossier, sinon le crée. */
  async function put(songId, kind, name, body, mime) {
    const fid = await folder();
    const [old] = await search(songQuery(fid, songId, kind));
    return upload({ id: old && old.id, meta: fileMeta({ name, folderId: fid, songId, kind, mime, update: !!old }), body, type: mime });
  }

  /**
   * Enregistre la chanson (et son audio, octets d'un .wav ou d'un .mp3, ou son MIDI, octets d'un .mid) dans le dossier StepSeq.
   * Renvoie { file, audio, midi, folderLink }.
   */
  async function saveSong(project, { json, wav, mp3, mid, sounds } = {}) {
    const file = await put(project.id, 'song', SS.fileName(project), json || SS.serialize(project), 'application/json');
    // sons joints : un zip à côté (« Titre - sons.zip »), relu à l'ouverture (loadSounds)
    if (sounds) await put(project.id, 'sounds', audioName(project.title).replace(/\.wav$/, ' - sons.zip'), sounds, 'application/zip');
    const audio = mp3
      ? await put(project.id, 'audio', audioName(project.title).replace(/\.wav$/, '.mp3'), mp3, 'audio/mpeg')
      : wav ? await put(project.id, 'audio', audioName(project.title), wav, 'audio/wav') : null;
    const midi = mid ? await put(project.id, 'midi', audioName(project.title).replace(/\.wav$/, '.mid'), mid, 'audio/midi') : null;
    markSent(project.id, file.id);
    return { file, audio, midi, folderLink: folderLink() };
  }

  /** Les chansons du dossier StepSeq. */
  async function list() {
    const fid = await folder();
    return songsOf(await search(inFolderQuery(fid), '&orderBy=modifiedTime desc'));
  }

  /** Les sons joints d'une chanson (id du zip) : rangés dans « Mes sons » -> { sounds, added }. */
  async function loadSounds(fileId) {
    const ab = await api(`${API}/files/${encodeURIComponent(fileId)}?alt=media`).then((r) => r.arrayBuffer());
    return SS.songSounds.installBytes(new Uint8Array(ab));
  }
  /** Le projet d'un fichier du dossier (texte JSON lu et vérifié). */
  async function load(fileId) {
    const text = await api(`${API}/files/${encodeURIComponent(fileId)}?alt=media`).then((r) => r.text());
    try {
      return SS.normalizeProject(JSON.parse(text));
    } catch (e) {
      throw new Error('ce fichier n’est pas une chanson StepSeq valide');
    }
  }

  return {
    loadSounds,
    configured,
    signedIn,
    signIn,
    signOut,
    preload,
    prefs,
    setPrefs,
    status,
    markSent,
    folderLink,
    saveSong,
    list,
    load,
    // pour les tests
    _quote: quote,
    _songQuery: songQuery,
    _songsOf: songsOf,
    _cloudStatus: cloudStatus,
    _multipartParts: multipartParts,
    _fileMeta: fileMeta,
    _titleOf: titleOf,
    _audioName: audioName,
  };
})();
