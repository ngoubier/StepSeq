/*
 * Téléphone : exporter une chanson (audio, MIDI, fichier StepSeq), sur le téléphone ou sur Drive.
 *   SS.phoneExport(ctx) → { sheet, run, format, dest, send, keep, listen, closed, shareFile }
 *     ctx : l'état et les fonctions de js/phone.js (S, $, closeSheet, toast, hasDrive, driveSignIn, stopPlay, loadSongs,
 *     finition : le nom de la finition d'une chanson)
 *   sheet(s)     la feuille Exporter : où, quoi (le dernier choix est retenu), taille de l'audio
 *   run(id)      exporte ; l'audio se calcule d'abord (barre, Annuler), puis s'ouvre dans « Audio prêt »
 *   send, keep, listen   les boutons de « Audio prêt » : Envoyer…, Garder sur le téléphone, ▶
 *   closed()     la feuille se ferme : le calcul s'arrête, l'écoute aussi
 *   SS.phoneExport.sizeOf(octets) → « 4 Mo » (fonction pure)
 * Audio : Léger = .mp3 192 kbit/s (js/mp3.js), Studio = .wav 16 bits 44,1 kHz. « Audio prêt » existe parce que le
 * téléphone n'accepte d'ouvrir le partage que juste après un toucher : après un calcul, il le refuse.
 * Utilisé par js/phone.js et js/phoneactions.js. Tests : tests/mp3.test.js, node tests/e2e/phone-export.js.
 */
window.SS = window.SS || {};

SS.phoneExport = (ctx) => {
  const esc = SS.esc;
  const { S, $, closeSheet, toast, hasDrive, driveSignIn, stopPlay, loadSongs, finition } = ctx;
  const sizeOf = SS.phoneExport.sizeOf;
  /** Les deux audios : extension, type, octets par seconde. */
  const AUDIO = {
    mp3: { label: 'Léger', ext: '.mp3', mime: 'audio/mpeg', bytes: (sec) => SS.mp3.bytes(sec) },
    wav: { label: 'Studio', ext: '.wav', mime: 'audio/wav', bytes: (sec) => 44 + sec * 44100 * 4 },
  };
  const AUDIO_TIP = 'Toute la chanson mixée, calculée sur le téléphone. Léger : un .mp3 à 192 kbit/s, à envoyer par message ou par mail. Studio : un .wav 16 bits 44,1 kHz, sans perte, pour un autre logiciel de musique ; environ sept fois plus lourd.';
  const FILES = [
    { id: 'mid', ic: '🎹', label: 'MIDI', ext: '.mid', tip: 'Les notes de chaque musicien, une piste par musicien, pour un autre logiciel de musique.' },
    { id: 'ss', ic: '💻', label: 'Fichier StepSeq', ext: SS.FILE_EXT, tip: 'La chanson complète, à ouvrir sur l’ordinateur par « Ouvrir un fichier… ».' },
  ];
  const FMT_KEY = 'stepseq.phone.exportAs'; // mp3 | wav | mid | ss
  const OLD_KEY = 'stepseq.phone.exportFormat'; // avant le .mp3 : « wav » y voulait dire audio
  const DEST_KEY = 'stepseq.phone.exportDest'; // Où : phone | drive
  const read = (k) => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {
      /* stockage indisponible : le choix vaut pour cette fois */
    }
  };
  const known = (f) => !!AUDIO[f] || FILES.some((x) => x.id === f);
  function lastFormat() {
    const f = read(FMT_KEY);
    if (known(f)) return f;
    const old = read(OLD_KEY);
    return old !== 'wav' && known(old) ? old : 'mp3';
  }
  const lastDest = () => (hasDrive() && read(DEST_KEY) === 'drive' ? 'drive' : 'phone');

  /* ---------- Partager, télécharger ---------- */
  const canShare = (file) => !!(navigator.canShare && navigator.canShare({ files: [file] }));
  /** Le fichier va dans les téléchargements (comme « Enregistrer » sur l'ordinateur, js/project.js). */
  function download(file) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  /** Partage un fichier par les moyens habituels du téléphone (mail, Drive, Bluetooth…) ; sinon il est téléchargé. */
  async function shareFile(blob, name, title) {
    const file = new File([blob], name, { type: blob.type });
    try {
      if (canShare(file)) return await navigator.share({ files: [file], title });
    } catch (e) {
      if (e.name === 'AbortError') return; // partage annulé
      console.warn('partage indisponible, téléchargement', e);
    }
    download(file);
  }

  /* ---------- La feuille Exporter ---------- */
  function dest(d) {
    S.dest = d;
    write(DEST_KEY, d);
    document.querySelectorAll('.ph-dest button').forEach((/** @type {HTMLElement} */ x) => {
      x.classList.toggle('on', x.dataset.d === d);
      x.setAttribute('aria-pressed', String(x.dataset.d === d));
    });
    const go = $('[data-act="expok"]');
    if (go) go.textContent = d === 'drive' ? 'Envoyer sur Drive' : 'Exporter';
    if (d === 'drive') SS.gdrive.preload(); // la fenêtre Google s'ouvrira tout de suite au toucher
  }
  /** f : un format, ou « audio » (le haut de la carte Audio) : l'audio déjà choisi, sinon Léger. */
  function format(f) {
    S.fmt = f === 'audio' ? (AUDIO[S.fmt] ? S.fmt : 'mp3') : f;
    write(FMT_KEY, S.fmt);
    paint();
  }
  /** Le choix en cours sur les cartes, sans redessiner la feuille. */
  function paint() {
    const card = AUDIO[S.fmt] ? 'audio' : S.fmt;
    document.querySelectorAll('.ph-fmt').forEach((/** @type {HTMLElement} */ row) => row.classList.toggle('on', row.dataset.f === card));
    document.querySelectorAll('.ph-fmt button[data-act="fmt"]').forEach((/** @type {HTMLElement} */ b) => {
      const on = b.dataset.f === (b.parentElement.classList.contains('ph-aud') ? S.fmt : card);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const join = $('.ph-sndjoin');
    if (join) join.hidden = !(S.sndJoin && S.fmt === 'ss');
  }
  function sheet(s) {
    closeSheet();
    S.fmt = lastFormat();
    S.dest = lastDest();
    if (S.dest === 'drive') SS.gdrive.preload();
    const where = [['phone', 'Téléphone'], ['drive', '☁ Drive']].map(([d, l]) => `<button data-act="dest" data-d="${d}" class="${d === S.dest ? 'on' : ''}" aria-pressed="${d === S.dest}">${l}</button>`).join('');
    const audio = `<div class="ph-fmt ph-fmtaud" data-f="audio"><div class="hd"><button data-act="fmt" data-f="audio"><span class="ic">🎧</span><b>Audio</b></button></div>
      <div class="ph-aud">${Object.entries(AUDIO).map(([k, a]) => `<button data-act="fmt" data-f="${k}"><b>${a.label}</b><i data-size="${k}">${a.ext}</i></button>`).join('')}</div>${s.phone ? `<button class="ph-finrow" data-act="fin" data-id="${esc(s.id)}">Finition<b>${finition(s)} ›</b></button>` : ''}</div>`;
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Exporter"><h3>Exporter « ${esc(s.title)} »</h3>
      ${hasDrive() ? `<div class="ph-destbox"><div class="ph-lbl">Où</div><div class="ph-seg ph-dest">${where}</div><div class="ph-lbl">Quoi</div></div>` : ''}
      <div class="ph-fmts">${audio}${FILES.map((f) => `<div class="ph-fmt" data-f="${f.id}"><button data-act="fmt" data-f="${f.id}"><span class="ic">${f.ic}</span><span><b>${f.label}</b><i>${esc(f.ext)}</i></span></button></div>`).join('')}</div>
      <label class="ph-sndjoin" hidden><input type="checkbox" id="phSndJoin"><span><b>Joindre mes sons</b><small id="phSndJoinInfo"></small></span></label>
      <div class="ph-expwait" hidden><div class="ph-meta" id="phExpMsg"></div><div class="ph-prog"><i id="phExpBar"></i></div></div>
      <button class="ph-next" data-act="expok" data-id="${esc(s.id)}">${S.dest === 'drive' ? 'Envoyer sur Drive' : 'Exporter'}</button><button class="ph-more" data-act="expno">Annuler</button></div>`;
    el.querySelector('.ph-fmtaud .hd').appendChild(SS.helpTip(AUDIO_TIP, 'Audio'));
    FILES.forEach((f) => el.querySelector(`.ph-fmt[data-f="${f.id}"]`).appendChild(SS.helpTip(f.tip, f.label)));
    el.addEventListener('click', (e) => e.target === el && !S.exp && closeSheet());
    document.body.appendChild(el);
    el.querySelector('.ph-sndjoin span').appendChild(SS.helpTip('Les sons de « Mes sons » que la chanson utilise (micro, kits, sons importés) vont avec le fichier StepSeq (.stepseq.zip), ou à côté sur Drive : la chanson les retrouve sur l’ordinateur ou un autre téléphone. Ne joins que des sons que tu as le droit de partager.', 'Joindre mes sons'));
    S.sndJoin = null;
    paint();
    about(s.id);
  }
  /** Ce qu'il faut lire dans la chanson : la taille de l'audio ; « Joindre mes sons » si elle a des sons de Mes sons. */
  async function about(id) {
    try {
      const proj = SS.normalizeProject(JSON.parse(await SS.store.get(id)));
      const sec = SS.render.songPlan(proj).seconds + 1.5; // et la fin qui s'éteint
      document.querySelectorAll('[data-size]').forEach((/** @type {HTMLElement} */ x) => {
        const a = AUDIO[x.dataset.size];
        x.textContent = `${a.ext} · ${sizeOf(a.bytes(sec))}`;
      });
      const sum = SS.songSounds.soundsOf(proj).length ? await SS.songSounds.summary(proj) : null;
      S.sndJoin = sum && sum.count ? sum : null;
    } catch (e) {
      S.sndJoin = null;
    }
    if (!$('.ph-sndjoin')) return;
    if (S.sndJoin) $('#phSndJoinInfo').textContent = `${S.sndJoin.count} son${S.sndJoin.count > 1 ? 's' : ''} · ${SS.songSounds.mb(S.sndJoin.bytes)}`;
    paint();
  }

  /* ---------- Exporter ---------- */
  async function run(id) {
    const s = S.songs.find((x) => x.id === id);
    const drive = S.dest === 'drive' && hasDrive();
    const wait = $('.ph-expwait');
    const msg = $('#phExpMsg');
    const bar = $('#phExpBar');
    const busy = (m) => {
      if (wait) wait.hidden = false;
      document.querySelectorAll('.ph-fmts, .ph-destbox, .ph-sndjoin, [data-act="expok"]').forEach((/** @type {HTMLElement} */ x) => (x.hidden = true));
      if (msg) msg.textContent = m;
    };
    if (drive) {
      // d'abord la connexion, tant que le toucher est tout frais (la fenêtre Google n'est pas bloquée)
      busy('Connexion à Google Drive…');
      try {
        await driveSignIn();
      } catch (e) {
        if (msg) msg.textContent = e.name === 'AbortError' ? 'Connexion à Google annulée.' : e.message;
        return;
      }
    }
    /** Envoie sur Drive : le fichier StepSeq, plus l'audio ou le MIDI. */
    const toDrive = async (proj, text, extra) => {
      busy('Envoi sur Drive…');
      if (bar) bar.style.width = '100%';
      try {
        await SS.gdrive.saveSong(proj, { json: text, ...extra });
      } catch (e) {
        if (msg) msg.textContent = `Envoi impossible : ${e.message}`;
        return;
      }
      if (msg) msg.textContent = `✓ Enregistré sur Drive · StepSeq / ${s.title}`;
      setTimeout(() => $('#phExpMsg') && closeSheet(), 1500);
      loadSongs();
    };
    let text = null;
    try {
      text = await SS.store.get(id);
    } catch (e) {
      console.warn('export', e);
    }
    if (!s || !text) return closeSheet();
    const fmt = known(S.fmt) ? S.fmt : 'mp3';
    const proj = SS.normalizeProject(JSON.parse(text));
    if (fmt === 'ss') {
      const join = !!S.sndJoin && !!($('#phSndJoin') && $('#phSndJoin').checked); // avec les sons de Mes sons
      if (drive) return toDrive(proj, text, join ? { sounds: await SS.songSounds.packSounds(proj) } : {});
      closeSheet();
      if (join) return shareFile(await SS.songSounds.pack(proj), SS.songSounds.fileName({ title: s.title }), s.title);
      return shareFile(new Blob([text], { type: 'application/json' }), SS.fileName({ title: s.title }), s.title);
    }
    if (fmt === 'mid') {
      const res = SS.midi.exportProject(proj, { range: 'song' });
      if (drive) return toDrive(proj, text, { mid: res.bytes });
      closeSheet();
      return shareFile(new Blob([res.bytes], { type: 'audio/midi' }), SS.midiFileName(proj), s.title);
    }
    // audio : la lecture s'arrête (un seul calcul à la fois), barre de progression, Annuler arrête le calcul
    stopPlay();
    const show = (p) => {
      if (msg) msg.textContent = `Calcul de l’audio… ${Math.round(p * 100)} %`;
      if (bar) bar.style.width = `${Math.round(p * 100)}%`;
    };
    busy('');
    show(0);
    const ctrl = (S.exp = new AbortController());
    const part = fmt === 'mp3' ? 0.85 : 1; // le calcul du son, puis sa mise en .mp3
    let res;
    try {
      // la chanson a changé depuis « Finir le son » : son volume est remesuré sur un extrait
      const raw = JSON.parse(text);
      if (raw.phoneHere && raw.phone && raw.phone.finish) {
        const r = SS.phoneSong.clean(raw.phone);
        await SS.phoneFinish.retune(proj, r, { signal: ctrl.signal, onProgress: (p) => msg && (msg.textContent = `Finition du son… ${Math.round(p * 100)} %`) });
        show(0);
      }
      res = await SS.render.exportAudio(proj, { range: 'song', bits: 16, sampleRate: 44100 }, { onProgress: (p) => show(p * part), signal: ctrl.signal });
    } catch (e) {
      if (e.name !== 'AbortError') console.warn('export audio', e);
      if (S.exp === ctrl) S.exp = null;
      if (e.name !== 'AbortError' && msg) msg.textContent = e.unsupported ? `Pas d’audio : ${e.message}` : 'L’audio n’a pas pu être calculé.';
      return;
    }
    let kind = 'wav';
    let data = res.files[0].data;
    if (fmt === 'mp3') {
      try {
        data = await SS.mp3.encode(data, { onProgress: (p) => show(part + p * (1 - part)), signal: ctrl.signal });
        kind = 'mp3';
      } catch (e) {
        if (e.name === 'AbortError') return;
        console.warn('mp3', e); // l'encodeur n'a pas pu se charger (réseau) : le son calculé n'est pas perdu
      }
    }
    if (S.exp !== ctrl) return;
    S.exp = null;
    if (drive) return toDrive(proj, text, { [kind]: data });
    const name = res.files[0].name.replace(/ - master\.wav$/, '') + AUDIO[kind].ext;
    ready(s, new File([data], name, { type: AUDIO[kind].mime }), res.report.seconds, kind, kind !== fmt);
  }

  /* ---------- « Audio prêt » : écouter, envoyer, garder ---------- */
  const clock = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  /** @type {{ file: File, title: string, url: string, audio: HTMLAudioElement } | null} */
  let R = null;
  function ready(s, file, seconds, kind, fallback) {
    closeSheet();
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    R = { file, title: s.title, url, audio };
    const share = canShare(file);
    const el = document.createElement('div');
    el.className = 'ph-veil'; // toucher à côté ne ferme pas : l'audio calculé serait perdu
    el.innerHTML = `<div class="ph-sheet ph-ready" role="dialog" aria-label="Audio prêt"><h3>« ${esc(s.title)} »</h3>
      <div class="ph-rdok" role="status">✓ Audio prêt · ${AUDIO[kind].ext} · ${sizeOf(file.size)}</div>
      ${fallback ? '<div class="ph-meta">Le .mp3 n’a pas pu être fait : voici le .wav.</div>' : ''}
      <div class="ph-rdplay"><button data-act="explisten" aria-label="Écouter">${PLAY}</button>
        <div><input class="ph-range" id="phRdSeek" type="range" min="0" max="${seconds.toFixed(2)}" step="0.01" value="0" aria-label="Position"><div class="tm"><span id="phRdNow">0:00</span><span>${clock(seconds)}</span></div></div></div>
      ${share ? '<button class="ph-next" data-act="expsend">Envoyer…</button>' : ''}
      <button class="${share ? 'ph-rdkeep' : 'ph-next'}" data-act="expkeep">Garder sur le téléphone</button><button class="ph-more" data-act="expno">Fermer</button></div>`;
    document.body.appendChild(el);
    const seek = /** @type {HTMLInputElement} */ (el.querySelector('#phRdSeek'));
    const btn = /** @type {HTMLElement} */ (el.querySelector('[data-act="explisten"]'));
    const now = () => {
      seek.value = String(audio.currentTime);
      el.querySelector('#phRdNow').textContent = clock(audio.currentTime);
    };
    const state = () => {
      btn.innerHTML = audio.paused ? PLAY : PAUSE;
      btn.setAttribute('aria-label', audio.paused ? 'Écouter' : 'Pause');
    };
    audio.addEventListener('timeupdate', now);
    ['play', 'pause', 'ended'].forEach((t) => audio.addEventListener(t, state));
    seek.addEventListener('input', () => {
      audio.currentTime = Number(seek.value);
      now();
    });
  }
  function listen() {
    if (!R) return;
    if (R.audio.paused) R.audio.play().catch((e) => e.name !== 'AbortError' && toast('L’écoute n’a pas démarré.'));
    else R.audio.pause();
  }
  async function send() {
    if (!R) return;
    R.audio.pause();
    try {
      await navigator.share({ files: [R.file], title: R.title });
    } catch (e) {
      if (e.name === 'AbortError') return; // partage annulé
      console.warn('partage', e);
      toast('Le partage ne s’est pas ouvert : essaie « Garder sur le téléphone ».');
    }
  }
  function keep() {
    if (!R) return;
    download(R.file);
    toast('Dans les téléchargements du téléphone.');
  }
  function closed() {
    if (S.exp) S.exp.abort(); // un calcul d'audio en cours s'arrête avec sa feuille
    S.exp = null;
    if (!R) return;
    R.audio.pause();
    URL.revokeObjectURL(R.url);
    R = null;
  }

  return { sheet, run, format, dest, send, keep, listen, closed, shareFile };
};

/** Taille d'un fichier à l'écran : « 0,6 Mo », puis « 4 Mo ». */
SS.phoneExport.sizeOf = (bytes) => {
  const mb = bytes / 1048576;
  return mb < 1 ? `${Math.max(0.1, mb).toFixed(1).replace('.', ',')} Mo` : `${Math.round(mb)} Mo`;
};
