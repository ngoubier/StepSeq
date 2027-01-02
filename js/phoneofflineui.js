/*
 * Téléphone : ouvrir StepSeq sans réseau, l'écran (accueil, feuille « Sans réseau », ce qui attend le réseau).
 *   SS.phoneOfflineUi(ctx) → { home, styles, open, get, free, on, away, blocked, panel, closed }
 *     ctx : l'état et les fonctions de js/phone.js (S, $, view, render, closeSheet, toast, projectOf)
 *   home()      après l'écriture de l'accueil : « ✓ Prêt sans réseau » en bas ; sans réseau, la pastille en haut, Drive
 *               et les chansons dont des sons manquent grisés. Avec du réseau, les sons des chansons arrivent tout seuls.
 *   styles()    après l'écran Style : ceux dont les sons manquent
 *   open()      la feuille ; get('pack' | 'songs') : télécharger ; free() : libérer la place ; on() : tout remettre
 *   away(id, tok), blocked(id, tok)   ce son attend-il le réseau ? (panneau des sons ; blocked le dit aussi à l'écran)
 *   panel(id, r, liste, redessiner)   cherche, pour un musicien, les sons qui manquent
 *   closed()    la feuille est fermée (un téléchargement continue)
 * La copie et les listes de sons : js/phoneoffline.js. Utilisé par js/phone.js et js/phoneactions.js.
 * Test : node tests/e2e/phone-sans-reseau.js.
 */
window.SS = window.SS || {};

SS.phoneOfflineUi = (ctx) => {
  const O = SS.phoneOffline;
  const P = SS.phoneSong;
  const { S, $, view, render, closeSheet, toast, projectOf } = ctx;
  const PACK_MB = 53; // mesuré par node tests/e2e/phone-sans-reseau.js --taille ; à l'écran tant que rien n'est téléchargé
  const PACK_KEY = 'ss.sansreseau.styles'; // la version pour laquelle tout est là : la liste n'est refaite qu'à la suivante
  const TIP = 'StepSeq se garde sur le téléphone avec les sons de tes chansons : sans réseau, son icône l’ouvre comme d’habitude. Avec du réseau, c’est toujours la version en ligne qui s’ouvre. « Les 15 styles » ajoute de quoi créer partout : leurs sons, ceux des pistes qu’on y ajoute, la Rhythm Wheel et le Looper. « Libérer la place » efface la copie et les sons, jamais tes chansons.';
  const mb = (n) => `${Math.max(1, Math.round(n / 1e6))} Mo`;
  /** Téléchargement en cours : { kind, p, ctrl } ; la feuille ouverte. */
  let job = null;
  let sheet = null;
  let synced = ''; // chansons déjà vérifiées
  const version = () => String(window.SS_VERSION || '1');

  /* ---------- Accueil ---------- */
  const line = () => {
    const st = O.state();
    if (st === 'absent' || !O.online()) return '';
    const text = job ? `Téléchargement… ${Math.round(job.p * 100)} %` : st === 'pret' ? '<b>✓ Prêt sans réseau</b>' : st === 'arret' ? 'Garder sans réseau' : 'Copie sur le téléphone…';
    return `<button class="ph-offline" data-act="offopen">${text}<span aria-hidden="true">›</span></button>`;
  };
  function home() {
    const v = $('.ph-version');
    if (v) v.insertAdjacentHTML('beforebegin', line());
    if (O.online()) return void sync();
    const full = $('.ph-full');
    if (full) {
      const b = document.createElement('button');
      b.className = 'ph-offbadge';
      b.dataset.act = 'offopen';
      b.textContent = 'Sans réseau';
      full.replaceWith(b);
    }
    const drive = /** @type {HTMLButtonElement} */ ($('.ph-drive'));
    if (drive) {
      drive.disabled = true;
      drive.insertAdjacentHTML('beforeend', '<small>avec réseau</small>');
    }
    markSongs();
  }
  async function markSongs() {
    await O.refresh();
    for (const s of S.songs) {
      const lack = O.missing(await O.songFiles(s, projectOf)).length > 0;
      const row = [...document.querySelectorAll('#phBody .ph-song')].find((x) => /** @type {HTMLElement} */ (x).dataset.id === s.id);
      if (!row || O.online()) return;
      if (!lack) continue;
      row.classList.add('away');
      row.querySelector('.m').textContent = 'Sons à télécharger, avec réseau';
    }
  }
  /** Avec du réseau : les sons des chansons pas encore là (reçue de Drive ou de l'ordinateur, jamais écoutée). */
  async function sync() {
    const sig = S.songs.map((s) => s.id + s.updated).join();
    const styles = localStorage.getItem(PACK_KEY);
    const old = !!styles && styles !== version(); // les styles ont pu changer avec la version
    if (O.state() !== 'pret' || job || (sig === synced && !old)) return;
    const c = /** @type {any} */ (navigator).connection;
    if (c && (c.saveData || c.type === 'cellular')) return; // à demander, sur la feuille
    synced = sig;
    if (sig) await get('songs', true);
    if (old) await get('pack', true);
  }
  async function songUrls() {
    const out = [];
    for (const s of [...S.songs]) out.push(...(await O.songFiles(s, projectOf)));
    return [...new Set(out)];
  }

  /* ---------- Télécharger ---------- */
  async function get(kind, quiet = false) {
    if (job) return;
    job = { kind, p: 0, ctrl: new AbortController(), quiet };
    const mine = job;
    paint();
    const urls = kind === 'pack' ? await O.packFiles() : await songUrls();
    await O.refresh();
    const nothing = !O.missing(urls).length;
    if (!quiet) SS.store.persist();
    const ok = nothing || (await O.download(urls, { signal: mine.ctrl.signal, onProgress: (p) => {
      mine.p = p;
      paint();
    } }));
    if (job !== mine) return; // place libérée entre-temps
    job = null;
    if (ok && kind === 'pack') localStorage.setItem(PACK_KEY, version());
    if (!ok) {
      synced = '';
      O.check();
    }
    if (!ok && !quiet) toast('Réseau coupé : touche Télécharger pour reprendre');
    if (!(nothing && quiet)) paint(true);
  }
  async function free() {
    if (job) job.ctrl.abort();
    job = null;
    synced = '';
    localStorage.removeItem(PACK_KEY);
    const n = await O.free();
    toast(`${mb(n)} libérés`);
    paint(true);
  }
  async function on() {
    const wait = O.on();
    paint(true);
    await wait;
    paint(true);
  }

  /* ---------- La feuille ---------- */
  function open() {
    closeSheet();
    sheet = document.createElement('div');
    sheet.className = 'ph-veil';
    sheet.innerHTML = '<div class="ph-sheet ph-offsheet" role="dialog" aria-label="Sans réseau"><h3>Sans réseau</h3><div class="ph-offrows"></div><button class="ph-next" data-act="sheetno">Terminé</button><button class="ph-offfree" data-act="offfree">Libérer la place</button></div>';
    sheet.querySelector('h3').appendChild(SS.helpTip(TIP, 'Sans réseau'));
    sheet.addEventListener('click', (e) => e.target === sheet && closeSheet());
    document.body.appendChild(sheet);
    paint(true);
  }
  const row = (name, sub, side) => `<div class="ph-offrow"><span><b>${name}</b><small>${sub}</small></span>${side}</div>`;
  const TICK = '<i class="ph-offtick" role="img" aria-label="Sur le téléphone">✓</i>';
  const bar = () => `<span class="ph-offbar" role="progressbar" aria-valuenow="${Math.round(job.p * 100)}"><em>${Math.round(job.p * 100)} %</em><u><s style="width:${(job.p * 100).toFixed(1)}%"></s></u></span>`;
  const side = (kind, done) => (job && job.kind === kind ? bar() : done ? TICK : !O.online() ? '<small class="ph-offwhy">avec réseau</small>' : `<button class="ph-offget" data-act="offget" data-k="${kind}"${job ? ' disabled' : ''}>Télécharger</button>`);
  let sums = null; // dernières tailles lues : la barre avance sans tout relire
  async function paint(read = false) {
    if (view() === 'home' && O.online()) {
      const old = $('.ph-offline');
      const now = line();
      if (old && now) old.outerHTML = now;
      else if (old) old.remove();
      else if (now && $('.ph-version')) $('.ph-version').insertAdjacentHTML('beforebegin', now);
    }
    if (!sheet) return;
    const mine = sheet;
    const st = O.state();
    if (read || !sums) {
      await O.refresh();
      const lack = st === 'pret' ? O.missing(await songUrls()).length : 0;
      sums = { ...(await O.sizes()), lack };
    }
    if (sheet !== mine) return;
    const box = mine.querySelector('.ph-offrows');
    /** @type {HTMLElement} */ (mine.querySelector('[data-act="offfree"]')).hidden = st !== 'pret';
    if (st !== 'pret') {
      box.innerHTML = st === 'arret' ? row('L’application', 'et les sons de tes chansons', '<button class="ph-offget" data-act="offon">Garder</button>') : row('L’application', 'copie sur le téléphone…', '');
      return;
    }
    const n = S.songs.length;
    const pack = !!localStorage.getItem(PACK_KEY);
    box.innerHTML = row('L’application', mb(sums.app), TICK)
      + (n ? row(n > 1 ? `Tes ${n} chansons` : 'Ta chanson', sums.lack ? 'des sons manquent encore' : `${n > 1 ? 'leurs' : 'ses'} sons${pack ? '' : `, ${mb(sums.sons)}`}`, side('songs', !sums.lack)) : '')
      + row(`Les ${P.STYLES.length} styles`, `pour créer partout, ${pack ? mb(sums.sons) : `${PACK_MB} Mo`}`, side('pack', pack));
  }
  function closed() {
    sheet = null;
    sums = null;
  }

  /* ---------- Style et sons ---------- */
  async function styles() {
    if (O.online() || O.state() === 'absent') return;
    await O.refresh();
    for (const b of [...document.querySelectorAll('.ph-style[data-act="style"]')]) {
      const el = /** @type {HTMLElement} */ (b);
      if (!O.missing(await O.styleFiles(el.dataset.id)).length) continue;
      el.classList.add('away');
      el.querySelector('.t').nextElementSibling.textContent = 'sons : avec réseau';
    }
  }
  let lacks = new Set();
  const away = (id, tok) => !O.online() && lacks.has(id + '|' + tok);
  function blocked(id, tok) {
    if (!away(id, tok)) return false;
    toast('Ce son attend le réseau');
    return true;
  }
  async function panel(id, r, list, redraw) {
    lacks = new Set();
    if (O.online() || O.state() === 'absent') return;
    await O.refresh();
    const found = await Promise.all(list.map(async (o, i) => (O.missing(await O.soundFiles(r, id, i)).length ? id + '|' + o.tok : null)));
    lacks = new Set(found.filter(Boolean));
    if (lacks.size) redraw();
  }

  let was = O.online();
  O.start(() => {
    const now = O.online();
    if (!now && job) job.ctrl.abort();
    if (now !== was && view() === 'home' && S.find == null) render(); // la pastille, ce qui est grisé
    else if (now) sync();
    was = now;
    paint(true);
  });
  return { home, styles, open, get, free, on, away, blocked, panel, closed };
};
