/*
 * Google Drive dans l'interface (le moteur est js/gdrive.js) :
 *  - menu principal ▸ « Enregistrer sur Drive » : le fichier StepSeq de la chanson, et son audio (.wav) si on le veut
 *    (réglage Jamais | Demander | Toujours ; « Demander » ouvre une petite fenêtre avec la case « Avec l'audio »,
 *    décochée au départ) ;
 *  - menu principal ▸ « Ouvrir depuis Drive… » : la liste des chansons du dossier StepSeq ;
 *  - la première fois, une fenêtre « Se connecter avec Google » (le clic ouvre la fenêtre officielle de Google) ;
 *  - Options ▸ onglet Google Drive : compte, dossier, audio, « Aussi sur Drive à chaque Ctrl+S » (éteint au départ).
 * « Mes chansons » montre un nuage (js/mysongs.js) : vert à jour sur Drive, orange modifiée depuis l'envoi.
 */
window.SS = window.SS || {};

SS.drivePanel = (() => {
  const $ = (q, root = document) => root.querySelector(q);
  const D = () => SS.gdrive;
  let app = null; // { project, loadSong, flush, stop }
  let busy = false;
  let files = []; // chansons du dossier (fenêtre Ouvrir)
  let pick = null; // id du fichier choisi

  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c != null && e.append(c.nodeType ? c : document.createTextNode(String(c))));
    return e;
  }
  const toast = (msg, ms, action) => SS.ui.toast(msg, ms, action);

  /** Pastille du compte : initiale (ou photo) et prénom. */
  function accountChip(acc) {
    if (!acc) return null;
    const name = acc.name || acc.email || 'Compte Google';
    const av = acc.photo ? h('img', { class: 'gd-av', src: acc.photo, alt: '', referrerpolicy: 'no-referrer' }) : h('span', { class: 'gd-av' }, name.trim().charAt(0).toUpperCase());
    return h('span', { class: 'gd-chip', title: acc.email || null }, av, name.split(' ')[0]);
  }

  /** « Avant de continuer » : connecté, ou on se connecte. false si annulé. */
  async function connect() {
    if (!D().configured()) {
      toast('Google Drive n’est pas encore configuré dans StepSeq (ID client manquant).', 5000);
      return false;
    }
    if (D().signedIn()) return true;
    if (D().prefs().connected) {
      try {
        await D().signIn();
        return true;
      } catch (e) {
        if (e.name !== 'AbortError') toast(e.message, 5000);
        // fenêtre bloquée ou fermée : on repasse par le bouton « Se connecter », qui est un vrai clic
      }
    }
    return askConnect();
  }

  /** Fenêtre « Se connecter avec Google » : true une fois connecté, false si on la ferme. */
  function askConnect() {
    const dlg = $('#gdConnectDialog');
    const btn = $('#gdSignIn');
    return new Promise((resolve) => {
      let ok = false;
      const go = async () => {
        btn.disabled = true;
        try {
          await D().signIn();
          ok = true;
          renderOptions();
          dlg.close('ok');
        } catch (e) {
          if (e.name !== 'AbortError' || /refus|accord/.test(e.message)) toast(e.message, 5000);
        } finally {
          btn.disabled = false;
        }
      };
      btn.onclick = go;
      dlg.addEventListener('close', () => resolve(ok), { once: true });
      dlg.showModal();
      btn.focus();
    });
  }

  /** Fenêtre « Enregistrer sur Drive » (réglage Demander) : true / false pour l'audio, null si annulé. */
  function askSend(title, audio, snd) {
    const dlg = $('#gdSendDialog');
    $('#gdSendTitle').textContent = `Enregistrer « ${title} » sur Drive`;
    $('#gdSendAudio').checked = audio;
    // sons de « Mes sons » utilisés par la chanson : les joindre (js/songsounds.js), décoché d'office
    $('#gdSendSoundsRow').hidden = !snd;
    $('#gdSendSounds').checked = false;
    if (snd) $('#gdSendSoundsInfo').textContent = `${snd.count} son${snd.count > 1 ? 's' : ''} · ${SS.songSounds.mb(snd.bytes)}`;
    return new Promise((resolve) => {
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'send' ? { audio: $('#gdSendAudio').checked, sounds: !!snd && $('#gdSendSounds').checked } : null), { once: true });
      dlg.returnValue = '';
      dlg.showModal();
    });
  }

  /**
   * Enregistre la chanson en cours sur Drive.
   * opts.audio : true / false impose le choix (outil Claude) ; opts.fromSave : appelé après Ctrl+S (sans question).
   * Renvoie { file, audio, folderLink } ou null.
   */
  async function save(opts = {}) {
    if (busy) {
      toast('Envoi sur Drive déjà en cours…');
      return null;
    }
    const p = app.project();
    const title = p.title || 'Sans titre';
    const pref = D().prefs().audio;
    let withAudio = typeof opts.audio === 'boolean' ? opts.audio : pref === 'always';
    let withSounds = opts.sounds === true;
    const snd = typeof opts.sounds !== 'boolean' && !opts.fromSave && SS.songSounds && SS.songSounds.soundsOf(p).length ? await SS.songSounds.summary(p) : null;
    if (typeof opts.audio !== 'boolean' && !opts.fromSave && (pref === 'ask' || (snd && snd.count)) && D().configured()) {
      const r = await askSend(title, withAudio, snd && snd.count ? snd : null);
      if (r === null) return null;
      withAudio = r.audio;
      withSounds = r.sounds;
    }
    if (!(await connect())) return null;
    busy = true;
    try {
      await app.flush(); // « Mes chansons » à jour avant l'envoi (nuage vert juste après)
      const json = SS.serialize(p);
      let wav = null;
      if (withAudio) {
        app.stop(); // le calcul a besoin de tout le processeur
        let last = -1;
        toast(`Envoi sur Drive… calcul de l’audio`, 600000);
        const res = await SS.render.exportAudio(p, { range: 'song', loops: 1, master: true, stems: 'none', bits: 16, sampleRate: 44100 }, {
          onProgress: (f) => {
            const pc = Math.floor(f * 20) * 5;
            if (pc !== last) toast(`Envoi sur Drive… calcul de l’audio ${(last = pc)} %`, 600000);
          },
        });
        wav = res.files[0].data;
      }
      toast(withAudio ? 'Envoi sur Drive… chanson et audio' : 'Envoi sur Drive…', 600000);
      const sounds = withSounds ? await SS.songSounds.packSounds(p) : null;
      let out;
      try {
        out = await D().saveSong(p, { json, wav, sounds });
      } catch (e) {
        if (e.code !== 'auth') throw e;
        if (!(await connect())) throw Object.assign(new Error('Connexion à Google annulée.'), { name: 'AbortError' });
        out = await D().saveSong(p, { json, wav, sounds });
      }
      toast(`✓ Enregistré sur Drive · StepSeq / ${title}${wav && sounds ? ' (avec l’audio et tes sons)' : wav ? ' (avec l’audio)' : sounds ? ' (avec tes sons)' : ''}`, 6000, { label: 'Voir ↗', run: () => window.open(out.folderLink, '_blank', 'noopener') });
      renderOptions();
      return out;
    } catch (e) {
      console.error(e);
      toast(e.name === 'AbortError' ? 'Envoi sur Drive annulé.' : `Envoi sur Drive impossible : ${e.message}`, 6000);
      return null;
    } finally {
      busy = false;
    }
  }

  /** Après Ctrl+S (ou menu Enregistrer) : aussi sur Drive si le réglage est allumé et qu'on s'est déjà connecté. */
  function afterSave() {
    const p = D().prefs();
    if (p.withSave && p.connected && D().configured()) save({ fromSave: true });
  }

  /* ---------- Ouvrir depuis Drive ---------- */

  function when(t) {
    const d = new Date(t);
    const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return `aujourd’hui à ${hm}`;
    if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return `hier à ${hm}`;
    return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })} à ${hm}`;
  }

  function renderList(msg) {
    const list = $('#gdOpenList');
    $('#gdOpenGo').disabled = !pick;
    if (msg) return list.replaceChildren(h('p', { class: 'dlg-hint gd-empty' }, msg));
    const q = $('#gdOpenFilter').value.trim().toLowerCase();
    const shown = files.filter((f) => !q || f.title.toLowerCase().includes(q));
    if (!shown.length) return list.replaceChildren(h('p', { class: 'dlg-hint gd-empty' }, files.length ? 'Aucune chanson ne correspond.' : 'Aucune chanson sur Drive pour l’instant.'));
    list.replaceChildren(
      ...shown.map((f) =>
        h('div', {
          class: 'gd-row' + (f.id === pick ? ' selected' : ''),
          role: 'option',
          tabindex: '0',
          'aria-selected': f.id === pick ? 'true' : 'false',
          onclick: () => {
            pick = f.id;
            renderList();
          },
          ondblclick: () => openFile(f.id),
          onkeydown: (e) => {
            if (e.key === 'Enter') openFile(f.id);
          },
        },
        h('span', { class: 'gd-info' }, h('span', { class: 'gd-title' }, f.title), h('span', { class: 'song-meta' }, when(f.modified))),
        f.audioId ? h('span', { class: 'gd-tag', title: 'L’audio (.wav) est rangé à côté' }, '♪ audio') : null)
      )
    );
  }

  async function open() {
    if (!(await connect())) return;
    const dlg = $('#gdOpenDialog');
    files = [];
    pick = null;
    $('#gdOpenFilter').value = '';
    $('#gdOpenAccount').replaceChildren(accountChip(D().prefs().account) || '');
    $('#gdOpenFolder').href = D().folderLink();
    renderList('Chargement…');
    dlg.showModal();
    try {
      files = await D().list();
      $('#gdOpenFolder').href = D().folderLink();
      pick = files[0] ? files[0].id : null;
      renderList();
    } catch (e) {
      if (e.code === 'auth' && (await connect())) return open();
      renderList(`Impossible de lire le dossier : ${e.message}`);
    }
  }

  async function openFile(id) {
    const f = files.find((x) => x.id === id);
    if (!f) return;
    $('#gdOpenGo').disabled = true;
    try {
      await app.flush();
      const p = await D().load(id);
      if (f.soundsId) await D().loadSounds(f.soundsId).catch((e) => console.warn('sons joints', e)); // avant la chanson : elle les trouve
      await loadProject(p, f.title);
      $('#gdOpenDialog').close();
    } catch (e) {
      console.error(e);
      $('#gdOpenGo').disabled = false;
      toast(`Ouverture impossible : ${e.message}`, 6000);
    }
  }

  /** Charge un projet lu sur Drive : l'état actuel de la même chanson reste dans ses versions. */
  async function loadProject(p, title) {
    if (SS.band && SS.band.active()) SS.band.close();
    if (SS.autosave.libraryAvailable()) await SS.store.keepVersion(p.id).catch(() => {});
    await app.loadSong(p, { changed: true, origin: { kind: 'ouverte depuis Google Drive', detail: { titre: p.title } } });
    await app.flush();
    D().markSent(p.id, null);
    if (!p.newer) toast(`« ${p.title || title} » ouverte depuis Drive.`);
  }

  /** Ouvre une chanson du dossier par son nom ou son id (outil Claude). */
  async function openByName(name) {
    if (!(await connect())) throw new Error('pas connecté à Google Drive');
    files = await D().list();
    const n = String(name || '').trim().toLowerCase();
    const f = files.find((x) => x.id === name) || files.find((x) => x.title.toLowerCase() === n) || files.find((x) => x.title.toLowerCase().includes(n));
    if (!f) throw new Error(`aucune chanson « ${name} » dans le dossier StepSeq de Drive`);
    await app.flush();
    const p = await D().load(f.id);
    if (f.soundsId) await D().loadSounds(f.soundsId).catch((e) => console.warn('sons joints', e));
    await loadProject(p, f.title);
    return { titre: f.title, id: f.id };
  }

  /* ---------- Options ▸ Google Drive ---------- */

  function renderOptions() {
    const box = $('#gdAccount');
    if (!box) return;
    const p = D().prefs();
    if (!D().configured()) box.replaceChildren(h('span', { class: 'gd-off' }, 'ID client manquant'));
    else if (p.connected) {
      box.replaceChildren(
        accountChip(p.account) || '',
        h('button', { type: 'button', class: 'btn btn-small', onclick: () => {
          D().signOut();
          renderOptions();
          toast('Déconnecté de Google Drive.');
        } }, 'Se déconnecter')
      );
    } else box.replaceChildren(h('button', { type: 'button', class: 'btn btn-small btn-accent', onclick: () => askConnect() }, 'Se connecter'));
    $('#gdFolderRow').hidden = !p.connected;
    $('#gdFolderLink').href = D().folderLink();
    $('#gdAudio').querySelectorAll('button').forEach((b) => {
      const on = b.dataset.v === p.audio;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    });
    $('#gdWithSave').checked = !!p.withSave;
  }

  function init(api) {
    app = api;
    if (!$('#driveSave')) return;
    $('#driveSave').addEventListener('click', () => save());
    $('#driveOpen').addEventListener('click', () => open());
    $('#appMenuBtn').addEventListener('click', () => D().preload()); // la fenêtre Google s'ouvrira sans attendre
    if (D().prefs().connected) D().preload();
    $('#gdAudio').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      D().setPrefs({ audio: b.dataset.v });
      renderOptions();
    });
    $('#gdWithSave').addEventListener('change', (e) => {
      D().setPrefs({ withSave: e.target.checked });
    });
    $('#optionsBtn').addEventListener('click', renderOptions);
    $('#optTabDrive').addEventListener('click', renderOptions);
    renderOptions();
    $('#gdOpenFilter').addEventListener('input', () => renderList());
    $('#gdOpenGo').addEventListener('click', () => pick && openFile(pick));
    $('#gdOpenCancel').addEventListener('click', () => $('#gdOpenDialog').close());
    $('#gdOpenClose').addEventListener('click', () => $('#gdOpenDialog').close());
    // pas de raccourcis du séquenceur derrière ces fenêtres
    ['#gdOpenDialog', '#gdSendDialog', '#gdConnectDialog'].forEach((q) => $(q).addEventListener('keydown', (e) => e.stopPropagation()));
  }

  return { init, save, open, afterSave, openByName, renderOptions };
})();
