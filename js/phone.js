/*
 * StepSeq sur téléphone (telephone.html) : l'écran.
 *
 *   Accueil     « Nouvelle chanson » et « Mes chansons » : toucher une chanson la sélectionne ; la barre du bas agit sur
 *               elle : Écouter (▶ / ■), Modifier (✎ : une chanson du téléphone, ou de l'assistant que le téléphone sait
 *               refaire, après un avertissement : son mix est refait ; Reprendre pour une chanson « À finir »), Exporter (⇪ : audio .wav, MIDI ou
 *               fichier .stepseq.json pour l'ordinateur ; Où : Téléphone (partage, sinon téléchargement) | Drive
 *               (dossier StepSeq de Google Drive, js/gdrive.js)), Plus (Renommer, Versions, Supprimer) ; « Ouvrir depuis
 *               Drive » range une chanson du Drive dans « Mes chansons » ; un nuage dit ce qui est à jour sur Drive ;
 *               « Looper » ouvre le Looper (js/phonelooper.js), et Modifier rouvre là une chanson faite au Looper
 *               « Session jam » ouvre la page jam.html (js/jampage.js)
 *   #tempo      tempo (− / ＋, curseur, « Taper ») et tonalité (12 notes, Majeur | Mineur)
 *   #musiciens  Pistes : Batterie, Basse, Clavier… (ajouter, retirer, renommer) et leur son
 *   #scenes     onglet Song : les scènes dans l'ordre (ajouter, monter, retirer)
 *   #parties    onglet Scènes : un tableau types de scène × musiciens
 *   #mix        Mixeur, et « Terminé » pour une chanson à finir
 *               Ces cinq écrans sont des onglets, en bas, sous la ligne ▶ (js/phonetabs.js)
 *   #partie     la partie d'un musicien dans un type de scène, en trois onglets :
 *               Motifs  Ne joue pas, celle du modèle, ★ et tous les motifs ; toucher un motif le choisit et fait entendre
 *                       la scène en boucle
 *               Pas     la partie en une mesure de 16 pas (deux pages de 8) : batterie par instrument, basse par note de
 *                       l'accord, clavier main droite / main gauche ; toucher un pas le pose ou l'enlève
 *               Jouer   de grands pads qui sonnent au doigt ; ● enregistre ce qu'on joue pendant la boucle de la scène
 *
 * Ce que fait chaque bouton (data-act) est dans js/phoneactions.js, rangé par écran.
 * La recette et la chanson viennent de js/phonesong.js ; la chanson s'enregistre toute seule après chaque geste
 * (js/phonesave.js) dans « Mes chansons » (js/store.js), comme un projet ordinaire. L'écoute est toujours pré-calculée (js/prelisten.js), à fréquence réduite (RATE : moitié
 * moins de calcul), et jouée par le lecteur léger (js/phoneplayer.js) : le moteur complet (js/audio.js) ne sert qu'aux
 * pads, et se met en veille quand on quitte Jouer (un moteur endormi met du temps à repartir au premier pad).
 * Le bouton Retour du téléphone : des onglets à l'accueil, de l'écran d'une piste ou d'Accords à son onglet (voir go).
 * Sections de ce fichier et leurs lignes : node tools/sommaire.js js/phone.js [mot].
 */
(() => {
  const P = SS.phoneSong;
  const U = SS.phoneUnsaved;
  const X = SS.phonePc; // chansons de l'ordinateur
  const pcUi = SS.phonePcUi;
  // Le moteur complet ne sert qu'au jeu en direct : il garde la fréquence de la carte son (sortie rapide d'Android)
  if (SS.audio && SS.audio.setTouchRate) SS.audio.setTouchRate(null);
  const $ = (q) => document.querySelector(q);
  const esc = SS.esc;
  const STEPS = ['style', 'tempo', 'musiciens', 'scenes', 'parties', 'mix'];
  const COVERS = ['var(--c-violet)', 'var(--c-cyan)', 'var(--c-amber)', 'var(--c-green)', 'var(--c-pink)', 'var(--c-orange)', 'var(--c-blue)', 'var(--c-teal)'];

  const S = {
    recipe: null, // chanson en cours de création ou de retouche
    song: null, // où en est l'enregistrement de cette chanson (js/phonesave.js)
    sel: null, // chanson sélectionnée dans « Mes chansons » (id)
    songs: [], // résumés de « Mes chansons » + recette du téléphone (phone) ou chanson de l'assistant compatible (edit)
    taps: [],
    cell: null, // { mu, sc } : la case du tableau ouverte (#partie)
    allOpen: false, // « Tous les motifs » déplié
    tab: 'motifs', // onglet de #partie : motifs | pas | jouer
    sd: { open: false, orig: false, tab: 'filter' }, // « Réglages » du son du musicien ouvert (#partie)
    page: 0, // page de l'écran Pas : 0 (pas 1–8), 1 (pas 9–16)… (6 pas par page hors 4/4)
    rec: false, // ● Jouer : enregistrement en cours
    recDirty: false, // des notes ont été enregistrées depuis le début de la boucle
    counting: false, // ● touché : la mesure de décompte passe, la prise n'a pas commencé
    clic: clicSaved(), // Clic (métronome) de Jouer : retenu sur ce téléphone, pas dans la chanson
    padProj: null, // chanson qui donne le son des pads quand rien ne joue
    chSc: null, // type de scène ouvert à l'écran Accords (#accords)
    lySc: null, // et à l'écran Paroles (#paroles)
    slot: 0, // case d'accord choisie à l'écran Accords
    gridsOpen: false, // « Grilles toutes prêtes » dépliées
    mxSel: null, // onglet Scènes : le type de scène choisi, ses boutons en bas
    mix: { mute: [], solo: [] }, // M et S : écoute seulement, pas enregistrés dans la chanson
    smpPad: null, // Sampler, écran Pas : le pad choisi (effet 0–7 ou tranche 36…)
    catch: [], // Rattraper : ce qui a été joué sans ● ({ k: case, st: pas, at: heure, fn: écriture })
  };
  // lecture : { id, title, proj, block, calc (pourcent ou null), ctrl, live }
  let play = null;

  // enregistrement automatique, reprise, Versions (js/phonesave.js)
  const saver = SS.phoneSave({
    $, S, STEPS, closeSheet, copyTitle, delNow, elsewhereSheet, failSheet, hideToast, loadSongs, pcSource, render, startPlay, stepsBack: () => stepsBack(), stopPlay, toast,
    view: () => view(),
    sendRows: (s, row) => sender.rows(s, row),
    get play() { return play; },
  });
  // les onglets du bas et la ligne ▶ (js/phonetabs.js)
  const tabs = SS.phoneTabs({ S, DRAFT: '__draft', view: () => view(), player: () => player(), get play() { return play; } });
  // l'onglet Scènes : tableau, dessins, scène choisie (js/phonetable.js)
  const table = SS.phoneTable({ S, DRAFT: '__draft', $, icon: (m) => icon(m), player: () => player(), get play() { return play; } });
  // l'écran Paroles d'une scène (js/phonelyricsui.js)
  const words = SS.phoneLyricsUi({
    S, DRAFT: '__draft', $, closeSheet, playDraft, toast, go: (v) => go(v), top: (t) => top(t), view: () => view(), player: () => player(),
    sheet: (html) => openSheet(html),
    saveSoon: () => (clearTimeout(lyTimer), (lyTimer = setTimeout(() => S.recipe && checkpoint('lytype'), 500))),
    get play() { return play; },
  });
  let lyTimer = null;
  // « Plus » : envoyer la chanson dans le Looper ou la Session jam (js/phonesend.js)
  const sender = SS.phoneSend({ S, closeSheet, openLooper: (...a) => openLooper(...a), stopPlay: () => stopPlay(), toast: (msg) => toast(msg), loadSongs: () => loadSongs() });

  /* ---------- Écrans ---------- */
  const view = () => {
    const h = location.hash.slice(1);
    if (h === 'partie') return S.recipe && S.cell ? h : 'home';
    if (h === 'accords') return S.recipe && S.chSc ? h : 'home';
    if (h === 'paroles') return S.recipe && S.lySc ? h : 'home';
    return STEPS.includes(h) && S.recipe ? h : 'home';
  };
  /*
   * Historique du téléphone : accueil, puis une seule entrée pour les onglets (en changer la remplace), puis l'écran
   * d'une piste ou Accords par-dessus. state.d : combien d'entrées séparent l'écran de l'accueil.
   */
  const depth = () => (view() === 'home' ? 0 : (history.state && history.state.d) || 1);
  function go(v) {
    const was = view();
    if (v === was) return render();
    const d = depth();
    if (STEPS.includes(v) && STEPS.includes(was)) history.replaceState({ d }, '', '#' + v);
    else history.pushState({ d: d + 1 }, '', '#' + v);
    if (tabs.is(v)) S.scSel = S.muSel = S.mxSel = null;
    render();
    if (tabs.is(v)) $('#phBody').scrollTop = 0;
  }
  window.addEventListener('popstate', render);

  /** Clic allumé ou éteint, d'une fois sur l'autre (allumé la première fois). */
  function clicSaved() {
    try {
      return localStorage.getItem('ss.phone.clic') !== '0';
    } catch (e) {
      return true;
    }
  }
  function render() {
    const v = view();
    if (S.recipe) P.useMeter(S.recipe); // la mesure de la chanson en cours (pas par mesure de l'écran Pas, motifs)
    if (play && play.id === DRAFT && (v === 'home' || v === 'style')) stopPlay(); // écoute de la chanson en cours : on la quitte
    if (v !== 'accords' && S.origOn) rpStop();
    if (v !== 'partie') sdShut(); // les réglages du son se ferment avec l'écran du musicien
    if (v !== 'partie') {
      S.rec = false;
      S.counting = false;
      pedalUp(true);
      tiltOff();
    }
    if (v === 'home') {
      saver.leave(); // tout est gardé, sans question
      renderHome();
    } else if (v === 'style') renderStyle();
    else if (v === 'tempo') renderTempo();
    else if (v === 'musiciens') renderMus();
    else if (v === 'scenes') renderScenes();
    else if (v === 'parties') renderParts();
    else if (v === 'mix') renderMixer();
    else if (v === 'accords') renderChords();
    else if (v === 'paroles') words.render();
    else renderPart();
    renderFoot();
    tabs.paint(v);
    liveSync();
    saver.paint();
  }

  /** Haut de l'écran. Sans titre (les onglets) : le nom de la chanson, que js/phonesave.js tient à jour. */
  function top(title = null) {
    $('#phTop').innerHTML = `<button class="ph-back" data-act="back" aria-label="Retour">‹</button><span class="ph-title"${title == null ? ' data-song' : ''}>${esc(title == null ? saver.title() : title)}</span><span class="ph-savebox">${saver.statusHtml()}</span><span class="ph-ur">${urHtml()}</span>`;
    queueMicrotask(saver.paint); // une fois tous les boutons du haut posés
  }

  /* ---------- Accueil ---------- */
  function renderHome() {
    $('#phTop').innerHTML = '<span class="ph-logo">Step<b>Seq</b></span><span class="ph-sp"></span><a class="ph-full" href="index.html" data-act="full">Version complète</a>';
    $('#phTop').appendChild(SS.helpTip('Sur téléphone, StepSeq garde l’écoute et la création d’une chanson pas à pas. Tout le reste (Grille, Arrangement, Mix…) est dans la version complète, sur l’ordinateur.', 'StepSeq sur téléphone'));
    if (!S.songs.some((s) => s.id === S.sel)) S.sel = S.songs.length ? S.songs[0].id : null;
    const list = S.songs.length
      ? S.songs.map((s, i) => {
        const meta = s.phone ? `${s.phone.tempo} BPM · ${P.keyLabel(s.phone)}${P.meterOf(s.phone) !== '4/4' ? ' · ' + P.meterOf(s.phone) : ''}` : `${s.tempo} BPM · ${s.tracks} piste${s.tracks > 1 ? 's' : ''}`;
        const playing = play && play.id === s.id;
        return `<button class="ph-song${s.id === S.sel ? ' on' : ''}" data-act="sel" data-id="${esc(s.id)}" aria-pressed="${s.id === S.sel}"><span class="ph-cov" style="background:${COVERS[i % COVERS.length]}"></span><span class="ph-sx"><span class="t">${esc(s.title)}</span><span class="m">${playing ? '♪ ' : ''}${esc(meta)}</span></span>${s.todo ? `<span class="ph-todo">À finir · ${tabs.NAMES[s.todo]}</span>` : ''}${s.pc ? pcUi.icon(s.pc) : ''}${cloud(s)}</button>`;
      }).join('')
      : '<div class="ph-empty">Aucune chanson</div>';
    const drive = hasDrive() ? `<button class="ph-drive" data-act="dropen">${DRIVE_ICON}<span>Ouvrir depuis Drive</span></button>` : '';
    $('#phBody').innerHTML = `<button class="ph-new" data-act="new"><span>＋</span>Nouvelle chanson</button><div class="ph-three"><button class="ph-loop" data-act="looper"><span>⟲</span>Looper</button><button class="ph-loop ph-jam" data-act="jam"><span>♫</span>Session jam</button><button class="ph-loop ph-wheel" data-act="wheel"><svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="11.5"/><path d="M15 15V7M15 15l6 4"/></svg>Rhythm Wheel</button></div>${drive}<div class="ph-lbl">Mes chansons</div>${list}${unsavedHtml()}<div class="ph-version selectable">${esc(SS.appVersion ? SS.appVersion.label() : '')}</div>`;
  }

  /* ---------- Google Drive (js/gdrive.js) ---------- */
  const hasDrive = () => !!(SS.gdrive && SS.gdrive.configured());
  const DRIVE_ICON = '<svg class="ph-gd" viewBox="0 0 87.3 78" aria-hidden="true"><path class="gd-c1" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"/><path class="gd-c2" d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"/><path class="gd-c3" d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"/><path class="gd-c2" d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"/><path class="gd-c1" d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"/><path class="gd-c4" d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"/></svg>';
  /** Nuage d'une chanson de l'accueil : vert à jour sur Drive, orange modifiée depuis l'envoi, rien si jamais envoyée. */
  function cloud(s) {
    const st = hasDrive() && SS.gdrive.status(s.id, s.updated);
    if (!st) return '';
    const label = st === 'ok' ? 'À jour sur Google Drive' : 'Modifiée depuis l’envoi sur Google Drive';
    return `<span class="ph-cloud ${st}" role="img" aria-label="${label}"><svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.3 4.4 4.4 0 0 0 7 18z"/>${st === 'ok' ? '<path d="m9.5 13.5 2 2 3.5-4"/>' : '<circle cx="12" cy="13.5" r="1.6"/>'}</svg></span>`;
  }
  /** Connexion à Google, à faire depuis un toucher (la fenêtre Google s'ouvre). */
  async function driveSignIn() {
    if (!SS.gdrive.signedIn()) await SS.gdrive.signIn();
  }
  /** Feuille « Ouvrir depuis Drive » : les chansons du dossier StepSeq ; en toucher une la range dans « Mes chansons ». */
  async function driveSheet() {
    closeSheet();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Ouvrir depuis Drive"><h3>Ouvrir depuis Drive</h3>
      <div class="ph-drlist" id="phDrList"><div class="ph-meta">Connexion à Google Drive…</div></div>
      <button class="ph-more" data-act="sheetno">Annuler</button></div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
    const box = $('#phDrList');
    try {
      await driveSignIn();
      if (box) box.innerHTML = '<div class="ph-meta">Chargement…</div>';
      S.drive = await SS.gdrive.list();
    } catch (e) {
      if (box && box.isConnected) box.innerHTML = `<div class="ph-meta">${esc(e.name === 'AbortError' ? 'Connexion à Google annulée.' : e.message)}</div>`;
      return;
    }
    if (!box || !box.isConnected) return;
    const day = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    box.innerHTML = S.drive.length
      ? S.drive.map((f, i) => `<button class="ph-song" data-act="drget" data-id="${esc(f.id)}"><span class="ph-cov" style="background:${COVERS[i % COVERS.length]}"></span><span class="ph-sx"><span class="t">${esc(f.title)}</span><span class="m">${day(f.modified)}${f.audioId ? ' · ♪ audio' : ''}${f.soundsId ? ' · ◉ sons' : ''}</span></span></button>`).join('')
      : '<div class="ph-empty">Aucune chanson sur Drive</div>';
  }
  /** Range une chanson du Drive dans « Mes chansons » (elle remplace la même chanson si elle y est déjà). */
  async function driveGet(id) {
    const box = $('#phDrList');
    if (box) box.innerHTML = '<div class="ph-meta">Ouverture…</div>';
    try {
      const p = await SS.gdrive.load(id);
      const f = (S.drive || []).find((x) => x.id === id);
      if (f && f.soundsId) await SS.gdrive.loadSounds(f.soundsId).catch((e) => console.warn('sons joints', e)); // les sons joints rejoignent Mes sons
      await SS.store.keepVersion(p.id).catch(() => {});
      await SS.store.put(p, SS.serialize(p));
      SS.gdrive.markSent(p.id, id);
      closeSheet();
      S.sel = p.id;
      await loadSongs();
      if (p.newer) toast('Version plus récente de StepSeq : recharge la page');
    } catch (e) {
      if (box && box.isConnected) box.innerHTML = `<div class="ph-meta">Ouverture impossible : ${esc(e.message)}</div>`;
    }
  }

  /* ---------- Style ---------- */
  function renderStyle() {
    top('Style');
    const cur = S.recipe.style;
    const mp3 = SS.phoneReprise ? `<button class="ph-style ph-mp3" style="--st:var(--c-amber)" data-act="reprise"><span class="e">♪</span><span class="ph-sx"><span class="t">Reprendre un MP3</span><span class="m">ou une vidéo (enregistrement d’écran)</span></span></button>` : '';
    const mid = SS.phoneMidi ? `<button class="ph-style ph-mp3 ph-mid" style="--st:var(--c-cyan)" data-act="mdopen"><span class="e">♫</span><span class="ph-sx"><span class="t">Importer un MIDI</span><span class="m">un fichier .mid du téléphone</span></span></button>` : '';
    $('#phBody').innerHTML = mp3 + mid + P.STYLES.map((st) => `<button class="ph-style${st.id === cur ? ' on' : ''}" style="--st:${st.color}" data-act="style" data-id="${st.id}"><span class="e">${st.icon}</span><span class="ph-sx"><span class="t">${esc(st.label)}</span><span class="m">${st.tempo} BPM · ${esc(st.info)}</span></span></button>`).join('') + `<button class="ph-style ph-blank" style="--st:var(--c-muted)" data-act="empty"><span class="e">▢</span><span class="ph-sx"><span class="t">Chanson vide</span><span class="m">ni musicien, ni piste</span></span></button>`;
  }

  /* ---------- Tempo et tonalité ---------- */
  function renderTempo() {
    const r = S.recipe;
    top();
    const st = P.styleOf(r);
    $('#phBody').innerHTML = `<span class="ph-stchip" style="--st:${st.color}">${st.icon} ${esc(st.label)}</span>
      <div class="ph-card"><div class="ph-lbl" id="phTempoLbl">Tempo<button class="ph-tap" data-act="tap">Taper</button></div>
        <div class="ph-tempo"><button data-act="tempo" data-d="-1" aria-label="Moins vite">−</button><output id="phBpm">${r.tempo}</output><button data-act="tempo" data-d="1" aria-label="Plus vite">＋</button></div>
        <input class="ph-range" id="phTempo" type="range" min="${P.TEMPO_MIN}" max="${P.TEMPO_MAX}" value="${r.tempo}" aria-label="Tempo"></div>
      <div class="ph-card"><div class="ph-lbl" id="phMeterLbl">Mesure</div>
        <div class="ph-seg ph-seg5">${P.METERS.map((m) => `<button data-act="meter" data-m="${m}" class="${m === P.meterOf(r) ? 'on' : ''}" aria-pressed="${m === P.meterOf(r)}"${r.pc && m !== P.meterOf(r) ? ' disabled' : ''}>${m}</button>`).join('')}</div></div>
      <div class="ph-card ph-key"><div class="ph-lbl" id="phKeyLbl">Tonalité<b class="ph-keyn">${esc(P.keyLabel(r))}${r.up ? `<small aria-label="${Math.abs(r.up)} demi-ton${Math.abs(r.up) > 1 ? 's' : ''} ${r.up > 0 ? 'au-dessus' : 'au-dessous'} du départ">${r.up > 0 ? '+' : '−'}${Math.abs(r.up)}</small>` : ''}</b></div>
        <div class="ph-notes">${Array.from({ length: 12 }, (_, pc) => `<button data-act="tonic" data-pc="${pc}" class="${pc === r.tonic ? 'on' : ''}">${P.tonicLabel(pc)}</button>`).join('')}</div>
        <div class="ph-seg ph-modes">${SS.phoneKey.MODES.map(([m, l]) => `<button data-act="mode" data-m="${m}" class="${r.mode === m ? 'on' : ''}" aria-pressed="${r.mode === m}">${l}</button>`).join('')}</div>
        ${keyChords(r)}</div>`;
    $('#phTempo').addEventListener('input', (e) => setTempo(+e.target.value, true));
    $('.ph-tap').before(SS.helpTip('« Taper » : touche le bouton en rythme, quatre fois ou plus, pour donner le tempo au doigt.', 'Tempo'));
    $('#phMeterLbl').appendChild(SS.helpTip('3/4 : la valse, trois temps. 5/4 : cinq temps, trois puis deux. 6/8 et 12/8 : chaque temps se divise en trois (ballade, slow, shuffle). Le tempo se compte toujours à la noire, comme dans l’Assistant. Une chanson venue de l’ordinateur garde sa mesure.', 'Mesure'));
    $('.ph-keyn').before(SS.helpTip('Toucher une note transpose toute la chanson : les accords, les motifs et les notes écrites dans Pas et Jouer ; « +2 » compte les demi-tons depuis le départ. Dorien : un mineur plus lumineux ; Mixolydien : un majeur plus rock. En ambre, l’accord qui donne au mode sa couleur. Les accords choisis dans Song sont adaptés au mode, et reviennent avec lui.', 'Tonalité'));
  }
  /** Sous la tonalité : les accords du Couplet et du Refrain (sinon des deux premières scènes), la couleur du mode en ambre. */
  function keyChords(r) {
    const all = P.sceneTypes(r);
    const main = ['verse', 'chorus'].filter((id) => all.includes(id));
    const list = [...main, ...all.filter((id) => !main.includes(id))].slice(0, 2);
    return `<div class="ph-keych">${list.map((id) => `<span>${esc(P.sceneType(id, r).label)}</span><b>${P.chordLine(r, id).map((c) => (c.color ? `<u>${esc(c.name)}</u>` : esc(c.name))).join(' · ')}</b>`).join('')}</div>`;
  }
  /** Transpose la chanson ou change son mode ; les notes écrites dans Pas et Jouer suivent. */
  function setKey(to) {
    const n = SS.phoneKey.setKey(S.recipe, to);
    S.padProj = null;
    renderTempo();
    if (n) toast(`${n} partie${n > 1 ? 's' : ''} écrite${n > 1 ? 's' : ''} ${to.mode ? 'adaptée' : 'transposée'}${n > 1 ? 's' : ''}`);
  }
  /** Change la mesure ; des parties écrites (Pas, Jouer) seraient effacées : on demande d'abord. */
  function setMeter(m, sure = false) {
    const r = S.recipe;
    if (m === P.meterOf(r)) return;
    const n = P.editCount(r);
    if (!sure && n) {
      closeSheet();
      const el = document.createElement('div');
      el.className = 'ph-veil';
      el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Changer de mesure"><h3>Passer en ${esc(m)} ?</h3>
        <div class="ph-meta">${n} partie${n > 1 ? 's' : ''} écrite${n > 1 ? 's' : ''} dans Pas ou Jouer ${n > 1 ? 'seront effacées' : 'sera effacée'}.</div>
        <button class="ph-next ph-danger" data-act="meterok" data-m="${esc(m)}">Passer en ${esc(m)}</button><button class="ph-more" data-act="sheetno">Annuler</button></div>`;
      el.addEventListener('click', (e) => e.target === el && closeSheet());
      document.body.appendChild(el);
      return;
    }
    closeSheet();
    P.setMeter(r, m);
    renderTempo();
  }
  function setTempo(v, fromRange) {
    const t = Math.round(Math.min(P.TEMPO_MAX, Math.max(P.TEMPO_MIN, v)));
    S.recipe.tempo = t;
    $('#phBpm').textContent = t;
    if (!fromRange) $('#phTempo').value = t;
  }
  function tap() {
    const now = performance.now();
    S.taps = S.taps.filter((t) => now - t < 2500);
    S.taps.push(now);
    if (S.taps.length > 1) setTempo((60000 * (S.taps.length - 1)) / (now - S.taps[0]));
  }

  /* ---------- Musiciens ---------- */
  /** Icônes des musiciens, dessinées au trait blanc (les emojis ne changent pas de couleur). */
  const ICONS = {
    drums: '<ellipse cx="16" cy="12" rx="11" ry="4"/><path d="M5 12v9c0 2.2 4.9 4 11 4s11-1.8 11-4v-9M9 15.5l3 9M23 15.5l-3 9M16 16v9M11 3l5 7M23 2l-5 8"/>',
    bass: '<path d="M19 13l9-9M26 2l4 4M14.5 12.5c-2-1.5-4.5-1-5.5 1L7.5 16c-2 .2-4.5 1.5-4.5 4.5 0 4 4.5 8.5 8.5 8.5 3 0 4.3-2.5 4.5-4.5l2.5-1.5c2-1 2.5-3.5 1-5.5zM11 21l4-4"/>',
    keys: '<rect x="3" y="8" width="26" height="17" rx="2"/><path d="M11.7 8v17M20.3 8v17M9.5 8v9h4.4V8M18.1 8v9h4.4V8"/>',
    pad: '<path d="M3 12c4-5 8-5 13 0s9 5 13 0M3 20c4-5 8-5 13 0s9 5 13 0"/>',
    horns: '<path d="M2 14.5h3M5 13v3M5 14.5h15M5 17.5h15M20 13l9-5v16l-9-5zM9 14.5V10M13 14.5V10M17 14.5V10M8 9.5h2M12 9.5h2M16 9.5h2M8 17.5c0 4.5 9 4.5 9 0"/>',
    guitar: '<path d="M19.5 12.5L25 7M23.5 5.5l3-3 3 3-3 3zM24 2l1 1M27 1l1 1M29 5l1 1M28 8l1 1M13 13c-1.6-1.4-4.2-1-5.3.9L6.6 16c-2.4.2-4.6 2-4.6 4.8C2 25 7 30 11.2 30c2.8 0 4.6-2.2 4.8-4.6l2.1-1.1c1.9-1.1 2.3-3.7.9-5.3zM9 23l-2-2M14.5 17.5l-3 3"/><circle cx="12" cy="20" r="1.6"/>',
    // flûte traversière : le tube, l'embouchure, les clés
    solo: '<path d="M3 24L25 6l3 3L6 27zM8.5 20.5l1.5 1.5M12 17.5l1.5 1.5M15.5 14.5l1.5 1.5M19 11.5l1.5 1.5"/><circle cx="22.5" cy="10" r="1.3"/>',
    // arpège : des notes qui montent
    arp: '<path d="M3 26h5M10 20h5M17 14h5M24 8h5"/>',
    // Sampler : quatre pads d'une MPC
    sampler: '<rect x="4" y="4" width="24" height="24" rx="3"/><rect x="8" y="8" width="6" height="6" rx="1"/><rect x="18" y="8" width="6" height="6" rx="1"/><rect x="8" y="18" width="6" height="6" rx="1"/><rect x="18" y="18" width="6" height="6" rx="1"/>',
  };
  const icon = (m) => `<svg class="ph-ico" viewBox="0 0 32 32" aria-hidden="true">${m.kind === 'ord' ? pcUi.ICONS[(S.recipe && S.recipe.mus[m.id] || {}).role] || pcUi.ICONS.other : ICONS[m.kind || m.id] || ''}</svg>`;

  function renderMus() {
    const r = S.recipe;
    top();
    const list = P.players(r);
    if (!list.some((m) => m.id === S.muSel)) S.muSel = null;
    const rows = list.map((m) => {
      const st = r.mus[m.id];
      const lb = esc(m.label);
      const sel = S.muSel === m.id;
      const snd = curSnd(m.id);
      const name = `<span>${esc(snd.label)}</span>${snd.tok === 'pc' ? pcUi.icon('Son réglé sur l’ordinateur') : tagHtml(snd.tag)}`;
      // un musicien que le téléphone ne connaît pas garde son son
      const sndRow = m.kind === 'ord' ? `<div class="ph-snd fix">${name}</div>` : `<button class="ph-snd" data-act="snd" data-id="${m.id}" aria-label="Son : ${lb}, ${esc(snd.label)}">${name}<i>›</i></button>`;
      // toucher la ligne sélectionne le musicien (Renommer, Retirer en bas) ; le bouton du son ouvre la feuille des sons
      return `<div class="ph-mus on${sel ? ' sel' : ''}" style="--mc:${m.vivid}" data-act="musel" data-id="${m.id}" role="button" aria-pressed="${sel}">${icon(m)}<div><div class="t">${lb}</div>${sndRow}</div></div>`;
    }).join('');
    const full = list.length >= P.MAX_PLAYERS;
    $('#phBody').innerHTML = `${rows}<button class="ph-addmu" data-act="madd"${full ? ' disabled' : ''}>＋ Ajouter une piste</button>`;
  }
  /** Son choisi d'un musicien : indice dans sa liste (le Sampler : par son nom, la liste change avec Mes sons). */
  function curIdx(id, list = P.sounds(id, S.recipe), r = S.recipe) {
    if (P.kindOf(id) === 'sampler') return list.findIndex((o) => o.tok === P.smpTok(r));
    return r.mus[id].pick;
  }
  const curSnd = (id) => {
    if (S.recipe.mus[id].son === 'pc') return pcSnd(id, S.recipe);
    const list = P.sounds(id, S.recipe);
    return list[curIdx(id, list)] || list[0] || { label: '' };
  };
  /** Le son réglé sur l'ordinateur, tel que la liste des sons le montre. */
  const pcSnd = (id, r) => ({ tok: 'pc', label: X.soundOf(r, id), detail: 'De l’ordinateur', tag: '' });
  /** Les sons d'un musicien ; celui de l'ordinateur, s'il y en a un, est le dernier (les autres gardent leur numéro). */
  function sndList(id, r) {
    const list = P.sounds(id, r);
    return r.pc && !X.isOrd(id) && X.soundOf(r, id) ? [...list, pcSnd(id, r)] : list;
  }
  /** Donne le son n° i de sndList au musicien. Cuivres, Guitariste : les parties qui ne vont plus sont oubliées. */
  function setSnd(r, id, i) {
    if ((sndList(id, r)[i] || {}).tok === 'pc') r.mus[id].son = 'pc';
    else P.setPick(r, id, i);
  }
  /* ---------- Feuille « Son de … » : les sons d'un musicien par familles, ▶ pour écouter ---------- */
  const TAGS = { rec: 'enregistré', syn: 'synthé', gm: 'GM' };
  const tagHtml = (tag) => (TAGS[tag] ? `<em class="ph-tag ${tag}">${TAGS[tag]}</em>` : '');
  const OF = { drums: 'de la ', bass: 'de la ', keys: 'du ', pad: 'de la ', horns: 'des ', guitar: 'du ', solo: 'du ', arp: 'de l’', sampler: 'du ' };
  /** Ouvre (ou redessine) la feuille des sons du musicien id, sur la famille fam (sinon celle du son choisi). */
  function sndSheet(id, fam) {
    if (P.kindOf(id) !== 'sampler') return sndPanel(id); // recherche, catégories, favoris (js/soundpanel.js)
    const r = S.recipe;
    const m = P.playerInfo(id, r);
    if (!m || !r.mus[id]) return;
    const list = P.sounds(id, r);
    const fams = P.soundFamilies(id, r);
    const cur = curIdx(id, list);
    const smp = P.kindOf(id) === 'sampler';
    const f = fams.find((x) => x.id === fam) || fams.find((x) => x.idx.includes(cur)) || fams[0];
    const open = document.querySelector('.ph-sndveil');
    if (!open) closeSheet();
    S.snd = { id, fam: f.id };
    const own = m.label !== P.playerLabel(id);
    const title = `Son ${own ? 'de ' : OF[P.kindOf(id)] || 'de '}${m.label}`;
    const chips = fams.map((x) => `<button class="ph-chip${x.id === f.id ? ' on' : ''}" data-act="sndfam" data-f="${x.id}" aria-pressed="${x.id === f.id}">${esc(x.label)}<b>${x.idx.length}</b></button>`).join('');
    const mic = smp && f.id === 'mine' ? `<button class="ph-sndmic" data-act="mic">● Enregistrer au micro…</button><button class="ph-sndmic" data-act="smpimport">＋ Importer un son, une vidéo ou un kit…</button>${f.idx.length ? '' : '<div class="ph-meta">Aucun son pour l’instant.</div>'}` : '';
    const rows = mic + f.idx.map((i) => {
      const o = list[i];
      const on = i === cur;
      const pl = sndPrev && sndPrev.i === i;
      return `<div class="ph-sndrow${on ? ' on' : ''}"><button class="ph-sndpl${pl ? ' go' : ''}" data-act="sndplay" data-i="${i}" aria-label="Écouter ${esc(o.label)}">${pl ? '■' : '▶'}</button><button class="ph-sndpk" data-act="sndpick" data-i="${i}" aria-pressed="${on}"><span class="t">${esc(o.label)}</span>${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</button>${tagHtml(o.tag)}${on ? '<b class="ok">✓</b>' : ''}</div>`;
    }).join('');
    const html = `<div class="ph-sheet ph-sndsheet" role="dialog" aria-label="${esc(title)}"><div class="ph-sndhd"><h3>${esc(title)}</h3><span class="ph-sndq"></span><button class="ph-sndx" data-act="sndclose" aria-label="Fermer">✕</button></div>
      <div class="ph-chips">${chips}</div><div class="ph-cnt">${f.idx.length} sur ${list.length} sons</div><div class="ph-snds">${rows}</div></div>`;
    let el = open;
    if (!el) {
      el = document.createElement('div');
      el.className = 'ph-veil ph-sndveil';
      el.addEventListener('click', (e) => e.target === el && closeSnd());
      document.body.appendChild(el);
    }
    const left = el.querySelector('.ph-chips') ? el.querySelector('.ph-chips').scrollLeft : 0;
    el.innerHTML = html;
    el.querySelector('.ph-sndq').appendChild(SS.helpTip(smp ? '▶ fait entendre la boucle telle qu’elle a été enregistrée ; toucher son nom la choisit. Dans la chanson, elle est calée au tempo et transposée dans la tonalité. « ★ Style » : les boucles conseillées pour le style ; « Mes sons » : tes sons (importés sur l’ordinateur ou pris au micro), rangés dans ce navigateur : pour les retrouver sur un autre appareil, coche « Joindre mes sons » en exportant. Pour sampler une vidéo (YouTube…) : enregistre l’écran avec l’enregistreur d’Android (Réglages rapides, son « Sons multimédias »), arrête, puis « Importer » la vidéo : seul son son est gardé, et Rogner s’ouvre pour choisir le passage.' : '▶ fait entendre le son dans la tonalité de la chanson ; toucher son nom le choisit. « enregistré » : un vrai instrument enregistré (VCSL, VSCO 2, FreePats, batteries enregistrées) ; « synthé » : le synthé intégré ; « GM » : General MIDI, plus léger. « ★ Style » : les sons du style de la chanson.', 'Sons'));
    const chipsEl = el.querySelector('.ph-chips');
    chipsEl.scrollLeft = left;
    const onChip = chipsEl.querySelector('.on');
    if (onChip && fam == null) onChip.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    if (fam != null) el.querySelector('.ph-snds').scrollTop = 0;
  }
  function closeSnd() {
    stopSndPreview();
    closeSheet();
    S.snd = null;
    liveSync();
  }

  /*
   * La feuille des sons d'un musicien (sauf le Sampler) : le panneau de recherche (js/soundpanel.js). À l'arrêt, ▶ fait
   * entendre un son et toucher son nom le choisit. Pendant l'écoute (scène en boucle, chanson, « Mes chansons »), la
   * feuille reste ouverte, la musique continue et chaque son touché est joué par elle.
   * S.snd = { id, live, before: { musicien: son à l'ouverture }, home?: { id, title, r, saved, dirty } (chanson enregistrée) }
   */
  const sndR = () => (S.snd && S.snd.home ? S.snd.home.r : S.recipe);
  const sndMus = () => P.players(sndR()).filter((m) => m.kind !== 'sampler' && m.kind !== 'ord');
  /** Les sons d'un musicien pour le panneau, avec « Du style » et leurs familles (les basses ont leurs catégories). */
  function sndItems(id, r) {
    const list = sndList(id, r);
    const fams = P.soundFamilies(id, r);
    const style = new Set((fams.find((f) => f.id === 'style') || { idx: [] }).idx);
    const cats = P.kindOf(id) === 'bass' ? null : fams.filter((f) => f.id !== 'style').map((f) => ({ id: f.id, label: f.label, toks: f.idx.map((i) => list[i].tok) }));
    return { list, cats, items: list.map((o, i) => ({ tok: o.tok, label: o.label, detail: o.detail || '', tag: o.tag || '', style: style.has(i) || o.tok === 'pc' })).sort((a, b) => (b.tok === 'pc' ? 1 : 0) - (a.tok === 'pc' ? 1 : 0)) };
  }
  const sndTitle = (id, r) => {
    const m = P.playerInfo(id, r);
    return `Son ${m.label !== P.playerLabel(id) ? 'de ' : OF[P.kindOf(id)] || 'de '}${m.label}`;
  };
  function sndPanel(id, home = S.snd && S.snd.home) {
    const r = home ? home.r : S.recipe;
    if (!r || !r.mus[id]) return;
    let el = document.querySelector('.ph-sndveil');
    if (el && !el.querySelector('.sp')) el = null; // feuille du Sampler : refaite
    if (!el) {
      closeSheet();
      const live = !!play && play.id === (home ? home.id : DRAFT);
      S.snd = { id, live, before: {}, home: home || null };
      el = document.createElement('div');
      el.className = 'ph-veil ph-sndveil';
      el.innerHTML = `<div class="ph-sheet ph-sndsheet ph-livesnd${live ? ' live' : ''}" role="dialog"><div class="ph-sndhd"><h3></h3><span class="ph-sndq"></span><button class="ph-sndx${live ? ' ok' : ''}" data-act="sndclose" aria-label="Fermer">${live ? '✓ OK' : '✕'}</button></div>
        <div class="ph-sndmus"></div><div class="ph-sndstate" aria-live="polite"></div><div class="ph-sndbody"></div><button class="ph-more ph-sndback" data-act="sndback" hidden></button></div>`;
      el.addEventListener('click', (e) => e.target === el && closeSnd());
      document.body.appendChild(el);
      el.querySelector('.ph-sndq').appendChild(SS.helpTip(live ? 'Pendant le choix, la piste joue seule : touchez un son, il s’entend tout de suite ; le groupe revient à la fermeture. ☆ met un son dans vos favoris (★), retrouvés aussi dans le Looper. ↶ revient au son d’avant.' : '▶ fait entendre le son dans la tonalité de la chanson ; toucher son nom le choisit. « enregistré » : un vrai instrument enregistré ; « GM » : General MIDI, plus léger. « Du style » : les sons conseillés pour le style de la chanson. ☆ met un son dans vos favoris (★).', 'Sons'));
      S.snd.panel = SS.soundPanel.create(el.querySelector('.ph-sndbody'), {
        kind: () => P.kindOf(S.snd.id),
        items: () => sndItems(S.snd.id, sndR()).items,
        cats: () => sndItems(S.snd.id, sndR()).cats,
        current: () => sndTok(S.snd.id, sndR()),
        onPick: (tok) => sndChoose(S.snd.id, tok),
        onPlay: S.snd.live ? null : (tok) => sndPreview(sndList(S.snd.id, sndR()).findIndex((o) => o.tok === tok)),
        playing: (tok) => !!sndPrev && (sndList(S.snd.id, sndR())[sndPrev.i] || {}).tok === tok,
      });
    }
    S.snd.id = id;
    if (!S.snd.before[id]) S.snd.before[id] = sndTok(id, r);
    el.querySelector('.ph-sheet').setAttribute('aria-label', sndTitle(id, r));
    el.querySelector('h3').textContent = sndTitle(id, r);
    el.querySelector('.ph-sndmus').innerHTML = S.snd.live ? sndMus().map((m) => `<button class="ph-sndmu${m.id === id ? ' on' : ''}" style="--mc:${m.vivid}" data-act="sndmu" data-id="${m.id}" aria-pressed="${m.id === id}">${esc(m.label)}</button>`).join('') : '';
    stopSndPreview();
    S.snd.panel.reset();
    liveSync();
    sndStatus();
  }
  const sndTok = (id, r) => {
    if (r.mus[id].son === 'pc') return 'pc';
    const list = P.sounds(id, r);
    return (list[curIdx(id, list, r)] || list[0] || { tok: '' }).tok;
  };
  /** Ligne d'état de la feuille et de la barre : le son en préparation ; « ↶ Revenir » quand le son a changé. */
  function sndStatus() {
    const wait = !!(play && play.next);
    document.querySelectorAll('.ph-sndwait').forEach((x) => (x.textContent = wait ? 'Nouveau son en préparation…' : ''));
    const el = document.querySelector('.ph-livesnd');
    if (!el || !S.snd) return;
    el.querySelector('.ph-sndstate').textContent = S.snd.live && wait ? 'Nouveau son en préparation, la musique continue…' : '';
    const r = sndR();
    const was = S.snd.before[S.snd.id];
    const back = /** @type {HTMLButtonElement} */ (el.querySelector('.ph-sndback'));
    const o = was !== sndTok(S.snd.id, r) && sndList(S.snd.id, r).find((x) => x.tok === was);
    back.hidden = !o;
    if (o) back.textContent = `↶ Revenir à « ${o.label} »`;
  }
  /** Son touché dans la feuille : à l'arrêt elle se ferme (chanson en création), pendant l'écoute elle reste. */
  function sndChoose(id, tok) {
    const i = sndList(id, sndR()).findIndex((o) => o.tok === tok);
    if (i < 0) return;
    const { live, home } = S.snd;
    if (!live && !home) return pickSnd(i);
    sndApply(id, i, home);
    if (!live) return closeSnd(); // chanson enregistrée, à l'arrêt : le son est gardé avec elle
    sndStatus();
  }
  /** Donne le son i au musicien ; ce qui joue passe sur lui sans s'arrêter. */
  function sndApply(id, i, home) {
    const r = home ? home.r : S.recipe;
    setSnd(r, id, i);
    S.padProj = null;
    S.warm = null;
    if (home) {
      home.dirty = true;
      if (!play || play.id !== home.id) return;
      P.useMeter(r);
      const proj = P.build(r, { id: home.id, title: home.title });
      if (proj) startPlay(home.id, proj, null, { swap: true });
      return;
    }
    checkpoint('');
    if (play && play.id === DRAFT) playDraft(play.scene ? play.sec : null, { swap: true });
    if (view() === 'partie') renderPart();
    renderFoot();
    if (view() === 'parties') renderParts();
    if (view() === 'mix') renderMixer();
  }
  /** ‹ › de la barre d'un musicien : le son d'avant ou d'après dans l'ordre du panneau. */
  function sndStep(d) {
    const id = S.cell.mu;
    const { list, cats, items } = sndItems(id, S.recipe);
    const tok = SS.soundPanel.neighbour(P.kindOf(id), items, sndTok(id, S.recipe), d, cats);
    sndApply(id, list.findIndex((o) => o.tok === tok), null);
  }
  /** « ♪ Sons » d'une chanson de « Mes chansons » en cours d'écoute (chansons du téléphone, import MIDI compris). */
  async function songSnd(songId) {
    const s = S.songs.find((x) => x.id === songId);
    if (!s || !s.phone || !(await pcSource(s.phone, s.id))) return;
    if (view() !== 'home' || !play || play.id !== s.id) return; // arrêtée, ou une autre, pendant la lecture du fichier
    const home = { id: s.id, title: s.title, r: JSON.parse(JSON.stringify(s.phone)), saved: s.saved || s.updated, dirty: false };
    const first = P.players(home.r).find((m) => m.kind !== 'sampler' && m.kind !== 'ord');
    if (first) sndPanel(first.id, home);
  }
  /** La feuille d'une chanson enregistrée se ferme : les sons choisis sont gardés avec elle (ancienne version gardée). */
  async function sndSave(home) {
    P.useMeter(home.r);
    const proj = P.pack(home.r, { id: home.id, title: home.title });
    if (!proj) return;
    const was = S.songs.find((x) => x.id === home.id);
    if (was && was.todo) proj.phoneTodo = was.todo;
    try {
      await SS.store.keepVersion(home.id);
      SS.store.adopt(home.id, home.saved);
      await SS.store.put(proj, SS.serialize(proj), { guard: true });
    } catch (e) {
      console.warn('enregistrement des sons', e);
      toast(e && e.elsewhere ? 'Chanson modifiée ailleurs : les sons n’ont pas été gardés' : 'Les sons n’ont pas pu être gardés');
    }
    await loadSongs();
  }
  /** « ↶ Revenir » : le son du musicien à l'ouverture de la feuille. */
  function sndBack() {
    const was = S.snd && S.snd.before[S.snd.id];
    if (!was) return;
    sndChoose(S.snd.id, was);
    if (S.snd && S.snd.panel) S.snd.panel.render();
  }
  /** Choisit le son i du musicien de la feuille : la feuille se ferme. */
  function pickSnd(i) {
    const id = S.snd && S.snd.id;
    if (!id) return;
    closeSnd();
    setSnd(S.recipe, id, i);
    S.padProj = null;
    S.warm = null;
    if (view() !== 'musiciens') return render();
    renderMus();
    renderFoot();
  }
  /*
   * Écoute d'un son de la feuille, sans calculer la chanson : une mesure au tempo de la chanson, dans sa tonalité.
   * Batterie : un groove ; Basse : quelques notes ; Clavier, Nappe : des accords ; Guitariste : un arpège puis un accord ;
   * Cuivres : deux coups de la section, ou une phrase du soliste. Les pistes d'écoute n'ont pas de tranche (sortie directe).
   */
  let sndPrev = null; // { i, timers }
  function stopSndPreview() {
    if (SS.sampler) SS.sampler.stopListen();
    if (!sndPrev) return;
    sndPrev.timers.forEach(clearTimeout);
    sndPrev = null;
    document.querySelectorAll('.ph-sndpl.go, .ph-sndpl.wait, .sp-pl.go, .sp-pl.wait').forEach((b) => {
      b.classList.remove('go', 'wait');
      b.textContent = '▶';
    });
  }
  async function sndPreview(i) {
    const id = S.snd && S.snd.id;
    const again = sndPrev && sndPrev.i === i;
    stopSndPreview();
    if (!id || again) return;
    const r = sndR();
    const kind = P.kindOf(id);
    if (kind === 'sampler') return smpListen(id, i);
    const tok = sndList(id, r)[i].tok;
    const tracks = (tok === 'pc' ? X.tracksOf(r, id) : P.soundTrackOpts(r, id, i)).map((o) => {
      const t = tok === 'pc' ? JSON.parse(JSON.stringify(o)) : SS.newTrack(o, { timeSig: [4, 4], bars: 1 });
      delete t.id; // pas de tranche de console pour une écoute
      return t;
    });
    if (!tracks.length) return;
    const me = { i, timers: [] };
    sndPrev = me;
    const btn = () => document.querySelector(`.ph-sndpl[data-i="${i}"], .sp-pl[data-play="${tok}"]`);
    if (btn()) {
      btn().classList.add('wait');
      btn().textContent = '…';
    }
    SS.audio.ensureCtx();
    const plan = sndPlan(kind, r, tracks, tok);
    try {
      await Promise.all(tracks.map((t) => SS.audio.preparePreview(t, t.type === 'drum' ? undefined : plan.notesOf(t)).catch(() => {})));
    } catch (e) {
      /* un son qui ne se charge pas : on joue ce qui est prêt */
    }
    if (sndPrev !== me) return;
    if (btn()) {
      btn().classList.remove('wait');
      btn().classList.add('go');
      btn().textContent = '■';
    }
    const step = 60 / (r.tempo * 4); // un pas : une double croche
    plan.hits.forEach(([t, at, notes, len]) => me.timers.push(setTimeout(() => SS.audio.preview(t, notes, len * step).catch(() => {}), at * step * 1000)));
    me.timers.push(setTimeout(() => sndPrev === me && stopSndPreview(), (plan.steps * step + 0.6) * 1000));
    quietLater();
  }
  /** Sampler : la boucle telle qu'elle a été enregistrée (12 s au plus). */
  async function smpListen(id, i) {
    const me = { i, timers: [] };
    sndPrev = me;
    const btn = () => document.querySelector(`.ph-sndpl[data-i="${i}"]`);
    const show = (cls, txt) => btn() && (btn().classList.remove('go', 'wait'), btn().classList.add(cls), (btn().textContent = txt));
    show('wait', '…');
    const ok = await SS.sampler.listen(P.smpSrc(P.sounds(id, S.recipe)[i].tok), { onEnd: () => sndPrev === me && stopSndPreview() });
    if (sndPrev !== me) return SS.sampler.stopListen();
    if (!ok) return stopSndPreview();
    show('go', '■');
    me.timers.push(setTimeout(() => sndPrev === me && stopSndPreview(), 12000));
  }
  /** Ce que joue l'écoute : { hits: [[piste, pas, notes, durée en pas]], steps, notesOf(piste) }. */
  function sndPlan(kind, r, tracks, tok) {
    const t = r.tonic;
    const third = SS.phoneKey.famOf(r.mode) === 'minor' ? 3 : 4;
    const triad = (root) => [root, root + third, root + 7];
    const hits = [];
    const add = (tr, at, notes, len) => tr && hits.push([tr, at, notes, len]);
    if (kind === 'drums') {
      const by = (k) => tracks.find((x) => x.band && x.band.key === 'drums:' + k);
      const bd = by('bd') || tracks[0];
      const sd = by('sd') || by('cp') || tracks[1];
      const hh = by('hh') || by('rim') || tracks[2];
      [0, 8, 10].forEach((s) => add(bd, s, undefined, 1));
      [4, 12].forEach((s) => add(sd, s, undefined, 1));
      for (let s = 0; s < 16; s += 2) add(hh, s, undefined, 1);
      return { hits, steps: 16, notesOf: () => undefined };
    }
    if (kind === 'bass') {
      const root = 12 * ((t >= 9 ? 1 : 2) + 1) + t;
      [[0, root, 3], [4, root, 2], [6, root + 12, 2], [8, root + 7, 3], [12, root, 4]].forEach(([s, n, l]) => add(tracks[0], s, [n], l));
      return { hits, steps: 16, notesOf: () => [root, root + 7, root + 12] };
    }
    const mid = 60 + t - (t >= 7 ? 12 : 0);
    if (kind === 'guitar') {
      const g = tracks[0];
      const ch = triad(mid - 12);
      [ch[0], ch[1], ch[2], ch[0] + 12, ch[2], ch[1]].forEach((n, k) => add(g, k * 2, [n], 3));
      add(g, 12, [...ch, ch[0] + 12], 6);
      return { hits, steps: 18, notesOf: () => [...ch, ch[0] + 12] };
    }
    if (kind === 'horns' || kind === 'solo') {
      if (kind === 'solo' || tok.startsWith('s:')) {
        const root = mid + (kind === 'solo' ? SS.phoneSounds.soloReg(tok) : P.soloShift(tok.slice(2)));
        const ph = [[0, root + 7, 2], [2, root + 12, 2], [4, root + third + 12, 4], [10, root + 7, 2], [12, root + 12, 6]];
        ph.forEach(([s, n, l]) => add(tracks[0], s, [n], l));
        return { hits, steps: 18, notesOf: () => ph.map((x) => x[1]) };
      }
      // section : le premier musicien en haut, les suivants en dessous, accord du ton
      const ch = triad(mid);
      const noteOf = (k) => [ch[2], ch[1], ch[0], ch[2] - 12, ch[0] - 12, ch[0] - 24][k % 6];
      tracks.forEach((tr, k) => [0, 6].forEach((s) => add(tr, s, [noteOf(k)], s ? 8 : 3)));
      const map = new Map(tracks.map((tr, k) => [tr, [noteOf(k)]]));
      return { hits, steps: 16, notesOf: (tr) => map.get(tr) };
    }
    const ch = triad(mid);
    if (kind === 'pad') {
      add(tracks[0], 0, ch, 14);
      return { hits, steps: 16, notesOf: () => ch };
    }
    if (kind === 'arp') {
      const up = [...ch, ...ch.map((n) => n + 12)];
      [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0].forEach((k, i) => add(tracks[0], i * 1.5, [up[k]], i === 10 ? 4 : 1.5));
      return { hits, steps: 19, notesOf: () => up };
    }
    add(tracks[0], 0, ch, 6);
    add(tracks[0], 8, [ch[1], ch[2], ch[0] + 12], 6);
    return { hits, steps: 16, notesOf: () => [...ch, ch[0] + 12] };
  }
  /** Barre du bas de l'écran Musiciens quand un musicien est sélectionné : Renommer, Retirer. */
  function musBar() {
    const n = P.players(S.recipe).length;
    return `<div class="ph-acts ph-muacts"><button class="ph-act" data-act="muren"><b>✎</b>Renommer</button><button class="ph-act del" data-act="mrem" data-id="${S.muSel}"${n > 1 ? '' : ' disabled'}><b>🗑</b>Retirer</button></div>`;
  }
  /** Feuille « Ajouter un musicien » : les quatre types (une seule Batterie, deux des autres, 6 musiciens au plus). */
  function addMusSheet() {
    closeSheet();
    const r = S.recipe;
    const el = document.createElement('div');
    el.className = 'ph-veil';
    const tiles = P.MUSICIANS.map((m) => {
      const ok = P.canAdd(r, m.id);
      const why = ok ? '' : (m.id === 'drums' || m.id === 'sampler') && r.mus[m.id].on ? 'déjà là' : r.mus[m.id].on && r.mus[m.id + '2'] && r.mus[m.id + '2'].on ? 'déjà deux' : '';
      return `<button class="ph-kind" style="--mc:${m.vivid}" data-act="maddk" data-k="${m.id}"${ok ? '' : ' disabled'}>${icon(m)}${m.label}${why ? `<small>${why}</small>` : ''}</button>`;
    }).join('');
    el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Ajouter une piste"><h3>Ajouter une piste</h3><div class="ph-kinds">${tiles}</div><button class="ph-more" data-act="sheetno">Annuler</button></div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
  }
  /** Une feuille du bas, fermée en touchant à côté. */
  function openSheet(html) {
    closeSheet();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet" role="dialog">${html}</div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
  }
  /** Retire un musicien ; avec des parties retouchées (Pas, Jouer), on demande d'abord (pas de Ctrl+Z sur le téléphone). */
  function removeMus(id, sure = false) {
    const r = S.recipe;
    const m = P.playerInfo(id, r);
    if (!m || P.players(r).length <= 1) return;
    if (!sure && P.hasEdits(r, id)) {
      closeSheet();
      const el = document.createElement('div');
      el.className = 'ph-veil';
      el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Retirer"><h3>Retirer ${esc(m.label)} ?</h3>
        <div class="ph-meta">Ses parties retouchées (Pas, Jouer) seront oubliées.</div>
        <button class="ph-next ph-danger" data-act="mremok" data-id="${esc(id)}">Retirer</button><button class="ph-more" data-act="sheetno">Annuler</button></div>`;
      el.addEventListener('click', (e) => e.target === el && closeSheet());
      document.body.appendChild(el);
      return;
    }
    closeSheet();
    P.removePlayer(r, id);
    if (S.muSel === id) S.muSel = null;
    ['mute', 'solo'].forEach((k) => (S.mix[k] = S.mix[k].filter((x) => x !== id)));
    renderMus();
    renderFoot();
  }

  /* ---------- Onglet Song : l'ordre des scènes ---------- */
  function renderScenes() {
    const r = S.recipe;
    top();
    if (S.scSel != null && S.scSel >= r.scenes.length) S.scSel = null;
    const rows = r.scenes.map((id, i) => {
      const t = P.sceneType(id, r);
      const n = P.repOf(r, i);
      const sel = S.scSel === i;
      return `<div class="ph-sc${sel ? ' sel' : ''}" style="--sc:${t.color}" data-act="scsel" data-i="${i}" role="button" aria-pressed="${sel}"><div><div class="t">${esc(t.label)}</div><div class="m">${P.barsOf(id, r)} mesure${P.barsOf(id, r) > 1 ? 's' : ''} · <span class="ch">${chordsHtml(r, id)}${P.chordsEdited(r, id) && !(r.cover && (!r.cover.src || r.cover.spans[id])) ? ' ✎' : ''}</span></div>${r.lyrics && r.lyrics[id] ? `<div class="ly">« ${esc(r.lyrics[id].lines.find((l) => l.trim()))} »</div>` : ''}</div>${n > 1 ? `<span class="ph-scx">×${n}</span>` : ''}<span class="ph-grip" data-grip="${i}" aria-label="Glisser pour déplacer">⋮⋮</span></div>`;
    }).join('');
    const sec = P.seconds(r);
    $('#phBody').innerHTML = `<div class="ph-sclist">${rows || '<div class="ph-empty">Aucune scène</div>'}</div>
      <div class="ph-adds">${[...P.SCENES.map((s) => s.id), ...P.sceneTypes(r).filter((id) => id !== P.baseOf(id))].map((id) => `<button data-act="add" data-id="${id}">＋ ${esc(P.sceneType(id, r).label)}</button>`).join('')}</div>
      ${r.scenes.length ? `<div class="ph-sum">${Math.floor(sec / 60)} min ${String(sec % 60).padStart(2, '0')}</div>` : ''}`;
  }
  /** La longueur de scène d'avant (d = -1) ou d'après ; une scène de l'ordinateur peut en avoir une hors de la liste. */
  const nearBars = (n, d) => (d < 0 ? [...P.BARS].reverse().find((x) => x < n) : P.BARS.find((x) => x > n)) || null;
  /** Barre du bas de l'écran Scènes quand une scène est sélectionnée : Répéter, Mesures, Accords, Paroles, Dupliquer, Renommer, Supprimer. */
  function sceneBar() {
    const r = S.recipe;
    const i = S.scSel;
    const n = P.repOf(r, i);
    const label = esc(P.sceneType(r.scenes[i], r).label);
    const bars = P.barsOf(r.scenes[i], r);
    return `<div class="ph-acts ph-scacts2"><div class="ph-act ph-screp"><span class="ph-repb"><button data-act="rep" data-d="-1" aria-label="${label} : une fois de moins"${n > 1 ? '' : ' disabled'}>−</button><b aria-label="${label} : jouée ${n} fois">×${n}</b><button data-act="rep" data-d="1" aria-label="${label} : une fois de plus"${n < P.REPS_MAX ? '' : ' disabled'}>＋</button></span>Répéter</div><div class="ph-act ph-screp"><span class="ph-repb"><button data-act="scbars" data-d="-1" aria-label="${label} : moins de mesures"${nearBars(bars, -1) ? '' : ' disabled'}>−</button><b aria-label="${label} : ${bars} mesures">${bars}</b><button data-act="scbars" data-d="1" aria-label="${label} : plus de mesures"${nearBars(bars, 1) ? '' : ' disabled'}>＋</button></span>Mesures</div></div><div class="ph-acts ph-scacts3"><button class="ph-act" data-act="chords" data-id="${r.scenes[i]}"><b>♫</b>Accords</button><button class="ph-act" data-act="lyrics" data-id="${r.scenes[i]}"><b>❝</b>Paroles</button><button class="ph-act" data-act="scdup"${r.scenes.length < 24 ? '' : ' disabled'}><b>⧉</b>Dupliquer</button><button class="ph-act" data-act="scren"><b>✎</b>Renommer</button><button class="ph-act del" data-act="scdel"><b>🗑</b>Supprimer</button></div>`;
  }
  const sceneChanged = () => {
    renderScenes();
    renderFoot();
  };

  /* Glisser-déposer des scènes : par ⋮⋮ tout de suite, ou en restant appuyé sur la scène. */
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    const row = view() === 'scenes' && e.target.closest('.ph-sc[data-i]');
    if (!row || drag) return;
    const grip = !!e.target.closest('[data-grip]');
    drag = { row, from: +row.dataset.i, y0: e.clientY, id: e.pointerId, on: false, timer: null };
    if (grip) startDrag(e.clientY);
    else drag.timer = setTimeout(() => drag && startDrag(drag.y0), 450);
  });
  function startDrag(y) {
    const d = drag;
    d.on = true;
    d.grab = y - d.row.getBoundingClientRect().top;
    d.row.classList.add('drag');
    if (navigator.vibrate) navigator.vibrate(15);
  }
  document.addEventListener('pointermove', (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.on) {
      if (Math.abs(e.clientY - d.y0) > 8) endDrag(false); // on fait défiler : pas de glisser
      return;
    }
    e.preventDefault();
    const list = d.row.parentNode;
    const others = [...list.querySelectorAll('.ph-sc')].filter((x) => x !== d.row);
    const before = others.find((x) => {
      const b = x.getBoundingClientRect();
      return e.clientY < b.top + b.height / 2;
    });
    if (before) {
      if (d.row.nextElementSibling !== before) list.insertBefore(d.row, before);
    } else if (list.lastElementChild !== d.row) list.appendChild(d.row);
    d.row.style.transform = '';
    const top = d.row.getBoundingClientRect().top;
    d.row.style.transform = `translateY(${e.clientY - d.grab - top}px)`;
  }, { passive: false });
  // le glisser commencé, la page ne défile plus (Android, iOS)
  document.addEventListener('touchmove', (e) => drag && drag.on && e.cancelable && e.preventDefault(), { passive: false });
  function endDrag(apply) {
    const d = drag;
    drag = null;
    if (!d) return;
    clearTimeout(d.timer);
    if (!d.on) return;
    d.row.classList.remove('drag');
    d.row.style.transform = '';
    S.noClick = Date.now(); // le clic qui suit le lâcher ne sélectionne rien
    if (!apply) return sceneChanged();
    const to = [...d.row.parentNode.querySelectorAll('.ph-sc')].indexOf(d.row);
    const sel = S.scSel;
    P.moveScene(S.recipe, d.from, to);
    if (sel === d.from) S.scSel = to; // la scène sélectionnée la suit
    else if (sel != null) S.scSel = sel + (d.from < sel && to >= sel ? -1 : d.from > sel && to <= sel ? 1 : 0);
    sceneChanged();
  }
  document.addEventListener('pointerup', (e) => drag && e.pointerId === drag.id && endDrag(true));
  document.addEventListener('pointercancel', (e) => drag && e.pointerId === drag.id && endDrag(false));

  /* ---------- Accords d'une scène ---------- */
  function renderChords() {
    const r = S.recipe;
    const id = S.chSc;
    top(`${P.sceneType(id, r).label} · Accords`);
    const grid = P.chordGrid(r, id);
    const list = grid.map((c) => c.tok);
    const lens = grid.map((c) => c.len);
    S.slot = Math.min(S.slot, list.length - 1);
    const scBars = P.barsOf(id, r);
    const max = Math.min(P.CHORDS_MAX, scBars); // la grille ne dépasse pas la scène (8 mesures au plus)
    const tot = P.gridBars(lens);
    // une colonne par demi-mesure : chaque case prend la largeur de son accord
    const dbt = SS.phoneReprise ? SS.phoneReprise.doubts(r, id) : {};
    const slots = grid.map((c, i) => `<button class="ph-slot${i === S.slot ? ' sel' : ''}${dbt[i] ? ' doubt' : ''}" style="grid-column:span ${c.len * 2}" data-act="slot" data-i="${i}" data-slot="${i}" aria-pressed="${i === S.slot}"><b>${esc(P.chordName(r, c.tok))}</b><i>${esc(c.tok.replace(/^b/, '♭').replace(/^#/, '♯'))}</i></button>`).join('');
    const ruler = Array.from({ length: Math.ceil(tot) }, (_, k) => `<span>${k + 1}</span>`).join('');
    const curLen = lens[S.slot];
    const lenOk = (l) => list.length > 1 || l !== 0.5 ? P.gridBars(lensWith(lens, S.slot, l)) <= max : false;
    const lenRow = P.LENS.map((l) => `<button class="${l === curLen ? 'on' : ''}" data-act="chlen" data-l="${l}"${l === curLen || lenOk(l) ? '' : ' disabled'}>${l === 0.5 ? '½' : l}</button>`).join('');
    const cur = list[S.slot];
    const pal = P.palette(r).map((c) => `<button class="ph-chd${c.tok === cur ? ' on' : ''}${c.borrowed ? ' bor' : ''}" data-act="pick" data-tok="${esc(c.tok)}">${esc(c.name)}<i>${esc(c.numeral)}</i></button>`).join('');
    const grids = P.readyGrids(r);
    const same = (g) => g.toks.length === list.length && g.toks.every((t, i) => t === list[i]);
    const gridRows = S.gridsOpen
      ? `<div class="ph-lbl">Grilles toutes prêtes</div>${grids.map((g) => `<button class="ph-mo${same(g) ? ' on' : ''}" data-act="grid" data-id="${esc(g.id)}"><span class="ph-sx"><span class="t">${esc(g.names.join(' · '))}</span><span class="m">${esc(g.style)}</span></span></button>`).join('')}`
      : `<button class="ph-more" data-act="grids">Grilles toutes prêtes (${grids.length})</button>`;
    const cols = `grid-template-columns:repeat(${Math.ceil(tot) * 2},minmax(0,1fr))`;
    const span = SS.phoneReprise && SS.phoneReprise.spanOf(r, id);
    if (!span) S.orig = false;
    const orig = span ? `<div class="ph-seg ph-rpseg"><button class="${S.orig ? 'on' : ''}" data-act="rporig" data-v="1">♪ Original</button><button class="${S.orig ? '' : 'on'}" data-act="rporig" data-v="0">Musiciens</button></div><div class="ph-rpwave"><canvas id="phRpWave" width="600" height="96"></canvas><i id="phRpHead"></i></div>` : '';
    $('#phBody').innerHTML = `${orig}<div class="ph-cnt">Accords<button data-act="chn" data-d="-1" aria-label="Un accord de moins"${list.length > 1 ? '' : ' disabled'}>−</button><b>${list.length}</b><button data-act="chn" data-d="1" aria-label="Un accord de plus"${tot + 1 <= max ? '' : ' disabled'}>＋</button></div>
      <div class="ph-lbl ph-chhead"><span id="phChLbl">Grille</span><span>${tot} mesure${tot > 1 ? 's' : ''}${scBars > tot ? ` · se répète sur ${scBars}` : ''}</span></div>
      <div class="ph-ruler" style="${cols}">${ruler}</div>
      <div class="ph-slots" style="${cols}">${slots}</div>
      <div class="ph-cnt ph-lens">Longueur${lenRow}</div>
      <div class="ph-lbl">${esc(P.keyLabel(r))}</div>
      <div class="ph-pal">${pal}</div>
      ${gridRows}
      ${P.chordsEdited(r, id) ? '<button class="ph-more" data-act="chreset">Revenir aux accords du modèle</button>' : ''}`;
    if (span) rpWave(span);
    $('#phChLbl').appendChild(SS.helpTip('Touchez une case, puis un accord ; « Longueur » règle sa durée (½, 1, 2 ou 4 mesures ; une demi-mesure partage sa mesure avec la suivante). Une scène plus longue répète la grille. Tous les couplets (ou refrains…) partagent les mêmes accords. En pointillé : des accords empruntés, hors de la tonalité.', 'Accords'));
    nowLoop();
  }
  /** Longueurs après avoir donné la longueur l à la case i (les demi-mesures vont par deux). */
  function lensWith(lens0, i, l) {
    const lens = [...lens0];
    if (lens[i] === 0.5) {
      const j = halfMate(lens, i); // quitter la demi-mesure : la voisine redevient une mesure entière
      if (j != null) lens[j] = 1;
    }
    lens[i] = l;
    if (l === 0.5 && lens.length > 1) {
      const j = i + 1 < lens.length ? i + 1 : i - 1; // elle partage sa mesure avec la suivante (la précédente en fin)
      if (lens[j] === 0.5) {
        const k = halfMate(lens0, j);
        if (k != null && k !== i) lens[k] = 1;
      }
      lens[j] = 0.5;
    }
    return lens;
  }
  /** Case qui partage sa mesure avec la demi-mesure i (les demi-mesures vont par paires, dans l'ordre), ou null. */
  function halfMate(lens, i) {
    let k = 0;
    while (k < lens.length) {
      if (lens[k] === 0.5 && lens[k + 1] === 0.5) {
        if (k === i) return k + 1;
        if (k + 1 === i) return k;
        k += 2;
      } else k++;
    }
    return null;
  }
  /** Range les accords de la scène ouverte ; la boucle reprend avec eux (plusieurs touches d'affilée : un seul calcul). */
  let chTimer = null;
  function saveChords(list, lens) {
    P.setChords(S.recipe, S.chSc, list, lens);
    S.padProj = null;
    renderChords();
    clearTimeout(chTimer);
    chTimer = setTimeout(() => view() === 'accords' && !S.orig && playDraft(S.chSc), play ? 600 : 0);
  }

  /* ---------- Onglet Scènes : qui joue quoi ---------- */
  function renderParts() {
    top();
    table.render(); // js/phonetable.js
  }

  /** Petit dessin d'un motif de batterie : grosse caisse, caisse claire (ou clap), charleston sur une mesure. */
  function drumSvg(id) {
    const m = P.meterOf(S.recipe);
    const p = m === '4/4' ? (SS.DRUM_PATTERNS[P.styleOf(S.recipe).drums] || []).find((x) => x.id === id) : SS.drumPattern(m, id);
    if (!p) return '';
    const L = p.lanes;
    const rows = [[L.H || L.O || '', 3], [L.S || L.C || '', 13], [L.K || '', 23]];
    const rects = rows.flatMap(([lane, y]) => [...lane].map((c, i) => (c === '-' ? '' : `<rect x="${i * 10 + 1}" y="${y}" width="8" height="7" rx="1.5" fill="currentColor" opacity="${c === 'x' ? 1 : c === 'o' ? 0.7 : 0.4}"/>`))).join('');
    return `<svg viewBox="0 0 ${P.STEPS * 10} 34" preserveAspectRatio="none" aria-hidden="true">${rects}</svg>`;
  }
  /** Petits dessins des jeux du Sampler : le filtre (haut = ouvert), les coupures, le bégaiement. */
  const SMP_SVG = { entiere: 'M2 5h56', filtree: 'M2 15h56', ouvre: 'M2 17C30 17 40 4 58 4', ferme: 'M2 4C20 4 30 17 58 17', hachee: 'M2 10h8v6h6V4h8v12h8v-6h8V4h8v12h8', begaie: 'M2 10h38M42 6v8M46 6v8M50 6v8M54 6v8M58 6v8' };
  function motifSvg(mu0, id) {
    const mu = P.kindOf(mu0);
    try {
      if (mu === 'drums') return drumSvg(id);
      if (mu === 'bass') return SS.bassMotifs.svg(id, P.STEPS);
      if (mu === 'pad') return SS.padMotifs.svg(id);
      if (mu === 'horns' || mu === 'guitar' || mu === 'solo') return '';
      if (mu === 'sampler') return SMP_SVG[id] ? `<svg viewBox="0 0 60 20" preserveAspectRatio="none" aria-hidden="true"><path d="${SMP_SVG[id]}" fill="none" stroke="currentColor" stroke-width="2"/></svg>` : '';
      return SS.keyboardist.svg(id);
    } catch (e) {
      return '';
    }
  }
  function renderPart() {
    const { mu, sc } = S.cell;
    if (S.tab !== 'jouer' || (pedal.mu && pedal.mu !== mu)) pedalUp(true);
    if (tilt.on && (S.tab !== 'jouer' || tilt.mu !== mu)) tiltOff(); // Pencher s'éteint quand on quitte Jouer
    const m = P.playerInfo(mu, S.recipe);
    top(`${m.label} · ${P.sceneType(sc, S.recipe).label}`);
    const scBars = P.barsOf(sc, S.recipe);
    const copyBtn = P.sceneTypes(S.recipe).length > 1 ? '<button class="ph-copy" data-act="copy" aria-label="Copier vers une autre scène">⧉</button>' : '';
    $('#phTop .ph-title').insertAdjacentHTML('afterend', `<span class="ph-scbars">${scBars} mes.</span>${copyBtn}`);
    $('#phBody').classList.toggle('sd', S.sd.open);
    if (S.sd.open) return sdUi.mount($('#phBody'), mu);
    S.page = Math.min(S.page, PPB() * loopN() - 1);
    const solo = m.kind === 'solo' || (m.kind === 'horns' && P.hornOf(mu, S.recipe).solo); // Soliste, Cuivres soliste : une note à la fois, au clavier de pads
    const motifsOnly = m.kind === 'ord' || m.kind === 'pad' || (m.kind === 'horns' && !solo); // la Nappe et la section de Cuivres : leurs motifs seulement (pas de Pas ni de Jouer)
    if (motifsOnly) S.tab = 'motifs';
    const tabs = [['motifs', 'Motifs'], ['pas', 'Pas'], ['jouer', 'Jouer']].map(([id, l]) => `<button data-act="tab" data-tab="${id}" class="${S.tab === id ? 'on' : ''}"${motifsOnly && id !== 'motifs' ? ' disabled' : ''}>${l}</button>`).join('');
    const inst = smpInst(mu); // Sampler en Instrument : des notes, comme le Clavier
    const abs = m.kind === 'bass' || m.kind === 'keys' || m.kind === 'guitar' || m.kind === 'arp' || solo || inst; // notes au clavier de pads (Pas, Jouer)
    const smp = m.kind === 'sampler' && !inst; // Sampler : pads d'effets ou tranches (js/sampler.js)
    const body = inst ? smpHeadHtml() + (S.tab === 'pas' ? pasAbsHtml(m) : S.tab === 'jouer' ? jouerAbsHtml(m) : motifsHtml()) : smp ? (S.tab === 'pas' ? smpPasHtml(m) : S.tab === 'jouer' ? smpJouerHtml(m) : smpHeadHtml() + motifsHtml()) : S.tab === 'pas' ? (abs ? pasAbsHtml(m) : pasHtml(m)) : S.tab === 'jouer' ? (abs ? jouerAbsHtml(m) : jouerHtml(m)) : motifsHtml();
    $('#phBody').innerHTML = `<div class="ph-tabrow"><div class="ph-seg ph-tabs">${tabs}</div><span id="phTip"></span></div>${body}`;
    if (abs && S.tab !== 'motifs') {
      const wk = `${mu}|${S.tab}|${kbOf(m.kind).oct}`;
      if (S.warm !== wk) {
        S.warm = wk;
        warmPads(m.kind);
      }
    }
    const tip = inst && S.tab !== 'motifs'
      ? (S.tab === 'pas' ? `Chaque mesure a ${P.STEPS} pas ; la piste se répète sur toute la scène. Choisissez un pas, puis touchez des notes : le son du Sampler y joue à leur hauteur (plusieurs notes : un accord). Sans notes écrites, le Sampler se tait dans la scène.` : 'Le son du Sampler devient un instrument : chaque pad le joue à sa hauteur, comme une touche de piano ; un clavier MIDI branché le joue aussi. Avec ● (après une mesure de décompte), ce que vous jouez est posé sur le pas le plus proche. Sans ●, Rattraper pose ce que vous venez de jouer pendant le dernier tour de la scène.')
      : smp && S.tab !== 'motifs'
      ? (S.tab === 'pas' ? `Chaque mesure a ${P.STEPS} pas ; la piste se répète sur toute la scène. Choisissez un pad, puis touchez les pas : en Boucle, l’effet joue jusqu’à la note suivante (un temps au plus) ; en Tranches, la tranche part sur le pas. Ce qui est écrit remplace le jeu de la scène.` : P.smpMode(S.recipe) === 'tranches' ? 'Chaque pad joue une tranche de la boucle. Avec ● (après une mesure de décompte), ce que vous jouez est posé sur le pas le plus proche et remplace le jeu de la scène. Sans ●, Rattraper pose ce que vous venez de jouer pendant le dernier tour de la scène.' : 'La scène tourne ; tenez un pad : la boucle bégaie, part à l’envers, est scratchée, coupée, filtrée, s’arrête ou se tait tant que le doigt reste posé. Avec ● (après une mesure de décompte), les effets sont posés dans la scène. Sans ●, Rattraper pose ce que vous venez de jouer pendant le dernier tour de la scène.')
      : S.tab === 'pas'
      ? (solo ? `Chaque mesure a ${P.STEPS} pas ; la piste se répète sur toute la scène. Choisissez un pas, puis touchez une note : elle tient jusqu’à la suivante. Les notes restent celles que vous tapez.` : m.kind === 'bass' ? `Chaque mesure a ${P.STEPS} pas ; la piste se répète sur toute la scène. Les lignes suivent l’accord en cours : « Fondamentale » joue la note de l’accord, « Quinte » sa quinte… Une note tient jusqu’à la suivante.`   : m.kind === 'guitar' ? `Chaque mesure a ${P.STEPS} pas ; la piste se répète sur toute la scène. Choisissez un pas, puis touchez des notes : une seule pour une ligne ou un solo, plusieurs pour un accord (6 au plus). Les notes restent celles que vous tapez, même là où le motif était un solo.` : m.kind === 'keys' ? `Chaque mesure a ${P.STEPS} pas ; la piste se répète sur toute la scène. « Accord » : la main droite joue l’accord en cours ; « Basse » : la main gauche joue sa fondamentale. Un accord tient jusqu’au suivant.` : `Chaque mesure a ${P.STEPS} pas ; la piste se répète sur toute la scène. Touchez un pas pour poser ou enlever un coup.`)
      : S.tab === 'jouer' && m.kind === 'drums' ? 'Touchez les pads pour jouer : en haut du pad, le coup est fort ; en bas, il est doux (Force : Fort, Moyen ou Doux pour une force fixe). Répéter : un pad tenu se répète au tempo choisi, pour un roulement ; glissez le doigt vers le haut pour qu’il monte. Avec ● (après une mesure de décompte), ce que vous jouez est posé sur le pas le plus proche, en accent, normal ou ghost note. Les pads s’éclairent quand la boucle les joue. En pointillé : une pièce absente du kit, qui y entre quand ● la pose. Tenez Effacer et touchez un pad pour n’effacer que lui. Sons, puis un pad : choisir le son de ce pad seul. Rattraper : sans avoir touché ●, pose ce que vous venez de jouer pendant le dernier tour de la scène.'
      : S.tab === 'jouer' ? 'Touchez les pads pour jouer. Avec ● une mesure de décompte passe (« 1, 2, 3, 4 »), puis la scène tourne en boucle depuis son début et ce que vous jouez est posé sur le pas le plus proche ; touchez ● encore pour arrêter et entendre le résultat (pendant le décompte, ● l’annule). Le bouton métronome allume ou éteint le clic pendant que la scène tourne ; il ne s’entend que sur le téléphone. Rattraper : sans avoir touché ●, pose ce que vous venez de jouer pendant le dernier tour de la scène.' : '';
    if (tip) $('#phTip').appendChild(SS.helpTip(tip, S.tab === 'pas' ? 'Pas' : 'Jouer'));
    if ($('#phLenLbl')) $('#phLenLbl').appendChild(SS.helpTip('Le nombre de mesures de la piste, parmi ceux qui tombent juste dans la scène : la piste se répète jusqu’à la fin de la scène. Rallonger recopie ce qui est écrit ; raccourcir garde les mesures en trop, qui reviennent si on rallonge. En dessous, une case par mesure, coupée en pages (pas 1–8 et 9–16 en 4/4, un temps de 6 pas en 6/8 et 12/8) : touchez-en une pour l’ouvrir.', 'Longueur'));
    if ($('#phBendLbl')) $('#phBendLbl').appendChild(SS.helpTip('La corde poussée pendant que la note sonne : elle monte d’un demi-ton à trois tons après l’attaque. « Monte et revient » la fait redescendre sur la fin ; « Vibrato » la fait onduler. La note écrite est celle de départ.', 'Bend'));
    if ($('#phTenueLbl')) $('#phTenueLbl').appendChild(SS.helpTip('Ce que fait la note quand on lève le doigt : Sèche la coupe net, Normale garde le son tel quel, Longue et Très longue la laissent s’éteindre doucement (environ 1 s et 3 s). Retenue pour ce musicien dans la chanson, elle s’entend aussi à la lecture. Pédale : tant que le pouce reste dessus, tout continue de sonner ; un toucher rapide l’accroche, un autre la lâche.', 'Tenue'));
    if ($('#phTiltTip')) $('#phTiltTip').appendChild(SS.helpTip('Allumé, le téléphone penché fait bouger le son pendant que vous jouez ; la position du moment sert de départ. Filtre : penché au loin, le son s’ouvre (plus brillant) ; vers vous, il se ferme (plus sourd). Vibrato : penché à gauche ou à droite, la note tenue ondule, d’autant plus qu’on penche. Un effet par musicien, retenu dans la chanson. Le geste s’entend mais n’est pas enregistré avec ●.', 'Pencher'));
    if ($('#phBendG')) $('#phBendG').appendChild(SS.helpTip('Glissez le doigt vers le haut sur le pad tenu : la note monte (trois tons au plus) ; redescendez, elle revient. Avec ●, le bend est posé avec la note.', 'Bend'));
    if ($('#phBrkLbl')) $('#phBrkLbl').appendChild(SS.helpTip('Ce que fait la batterie sur la dernière mesure de la scène, juste avant la suivante : un roulement, un kick qui accélère, une coupure… Auto garde le jeu du modèle ; Aucun laisse le motif continuer. Crash : une cymbale au début de la scène. ▶ fait entendre la fin de la scène et le début de la suivante.', 'Break de fin'));
    if ($('#phArpRate')) $('#phArpRate').appendChild(SS.helpTip('1/8 : deux notes par temps, calme ; 1/16 : quatre, l’arpège classique ; Triolet : six ; 1/32 : huit, très serré. Octaves : la hauteur que parcourt l’arpège. Réglés pour cette scène ; les notes suivent ses accords.', 'Vitesse et octaves'));
    if ($('#phFlangerLbl')) $('#phFlangerLbl').appendChild(SS.helpTip('Le son de la Nappe tourne et chuinte, comme un avion qui passe. Léger : un mouvement discret ; Fort : bien audible. Réglé pour cette scène ; on le retrouve sur l’ordinateur, sur une piste « Flanger » de la Nappe.', 'Flanger'));
    if ($('#phSmpRoot')) $('#phSmpRoot').appendChild(SS.helpTip('La note que l’on entend dans le son, devinée d’après sa fiche (Do4 sinon). Si le clavier sonne faux, montez ou descendez-la d’un demi-ton jusqu’à ce que la touche Do joue un Do.', 'Note du son'));
    if ($('#phSmpJeu')) $('#phSmpJeu').appendChild(SS.helpTip('Tenu : le son joue tant que le doigt reste posé, comme une touche de piano. En entier : un toucher suffit, le son va jusqu’au bout. Retenu dans la chanson, il s’entend aussi à la lecture.', 'Jeu'));
    if ($('#phSmpKey')) $('#phSmpKey').appendChild(SS.helpTip('La boucle est transposée pour aller avec la tonalité de la chanson (sa vitesse ne change pas). « Garder l’original » la joue dans sa tonalité d’enregistrement.', 'Tonalité'));
    if ($('#phBendsLbl')) $('#phBendsLbl').appendChild(SS.helpTip('Dans les solos et les thèmes joués par le moteur, une note longue sur deux est poussée depuis le ton du dessous, et la fin d’une phrase prend un vibrato.', 'Bends dans les solos'));
    nowLoop();
    smpSync();
    catchShow();
    liveSync();
  }
  /** Bouton M ou S du musicien ouvert. */
  function msBtn(kind, label, aria) {
    const on = S.mix[kind].includes(S.cell.mu);
    return `<button class="ph-ms ${kind}${on ? ' on' : ''}" data-act="ms" data-kind="${kind}" aria-pressed="${on}" aria-label="${aria}">${label}</button>`;
  }
  /** Rappel des M et S en cours, dans la barre d'écoute (« Solo : Basse »). */
  function mixTag() {
    const names = (ids) => ids.map((id) => (P.playerInfo(id, S.recipe) || { label: id }).label).join(', ');
    if (S.mix.solo.length) return `<span class="ph-mixtag solo">Solo : ${esc(names(S.mix.solo))}</span>`;
    if (S.mix.mute.length) return `<span class="ph-mixtag mute">Coupé : ${esc(names(S.mix.mute))}</span>`;
    return '';
  }
  function motifsHtml() {
    const r = S.recipe;
    const { mu, sc } = S.cell;
    const pcCard = r.pc ? pcUi.card(r, mu, sc) : ''; // la partie faite sur l'ordinateur reste en tête, choisie ou non
    if (X.isOrd(mu)) return `${pcCard}<div class="ph-trio one"><button class="${P.partLabel(r, mu, sc).plays ? '' : 'on'}" data-act="motif" data-id="off">Ne joue pas</button></div>`;
    const pc = P.partLabel(r, mu, sc).pc;
    const edited = !!P.editOf(r, mu, sc) && P.partLabel(r, mu, sc).plays;
    const cur = edited ? '__edit' : P.partLabel(r, mu, sc).id; // motif, 'off' ou null (le modèle)
    const stars = P.stars(mu, sc, r);
    const plan = P.planPart(mu, sc, r);
    const row = (id, name, { star = false, svg = '' } = {}) =>
      `<button class="ph-mo${cur === id ? ' on' : ''}" data-act="motif" data-id="${id === null ? '' : esc(id)}">${svg ? `<span class="ph-mosvg">${svg}</span>` : ''}<span class="t">${esc(name)}${id && id !== 'off' && P.motifSub(mu, id) ? `<small>${esc(P.motifSub(mu, id))}</small>` : ''}</span>${star ? '<span class="ph-star">★</span>' : ''}</button>`;
    const all = P.motifs(mu, r).filter((id) => !stars.includes(id));
    const arp = P.kindOf(mu) === 'arp' ? SS.phoneArpUi : null; // Arpège : ses motifs en tuiles dessinées
    return [
      pcCard,
      edited ? `<button class="ph-mo on" data-act="tab" data-tab="pas"><span class="t">✎ Ma version (${esc(P.partLabel(r, mu, sc).name)} retouché)</span></button>` : '',
      // une ligne : le modèle, Varier (un motif au hasard), Ne joue pas (↶ en haut revient en arrière)
      `<div class="ph-trio"><button class="${cur === null ? 'on' : ''}" data-act="motif" data-id=""${plan.id ? '' : ' disabled'}>Modèle<small>${esc(plan.id ? plan.name : '—')}</small></button><button class="ph-vary" data-act="vary"${P.motifs(mu, r).length > 1 ? '' : ' disabled'}>🎲 Varier</button><button class="${cur === 'off' ? 'on' : ''}" data-act="motif" data-id="off">Ne joue pas</button></div>`,
      P.kindOf(mu) === 'drums' && cur !== 'off' && !pc ? breakHtml(r, sc) : '',
      arp && cur !== 'off' && !edited && !pc ? arp.set(r, mu, sc) : '',
      stars.length ? '<div class="ph-lbl">★ Pour cette scène</div>' : '',
      ...(arp ? [arp.tiles(stars, cur)] : []),
      ...(arp ? [] : stars).map((id) => row(id, P.motifName(mu, id, r), { star: true, svg: motifSvg(mu, id) })),
      S.allOpen ? (arp ? arp.all(r, cur) : `<div class="ph-lbl">Tous les motifs (${all.length})</div>`) : `<button class="ph-more" data-act="more">Tous les motifs (${arp ? P.motifs(mu, r).length : all.length})</button>`,
      ...(S.allOpen && !arp ? all.map((id) => row(id, P.motifName(mu, id, r), { svg: motifSvg(mu, id) })) : []),
      P.kindOf(mu) === 'pad' && !pc ? flangerHtml(r, mu, sc) : '',
      P.canBend(r, mu) && !pc ? `<button class="ph-mo ph-bendsw" data-act="bends" aria-pressed="${P.bendsOn(r, mu)}"><span class="t" id="phBendsLbl">Bends dans les solos</span><span class="ph-tg${P.bendsOn(r, mu) ? ' on' : ''}"></span></button>` : '',
    ].join('');
  }

  /** Clé des retours en arrière de Varier (musicien, type de scène). */
  /** Batterie : la ligne du break de fin (choix dans une feuille), Crash, ▶ le passage vers la scène suivante. */
  function breakHtml(r, sc) {
    const b = P.breakOf(r, sc);
    const lb = (P.BREAKS.find(([k]) => k === b.t) || P.BREAKS[0])[1];
    const next = nextScene(sc);
    const pass = !!(play && play.id === DRAFT && play.passage === sc);
    return `<div class="ph-brk"><span class="ph-brkl" id="phBrkLbl">Break</span><button class="ph-brkv" data-act="brk">${esc(lb)} ▾</button>${P.canCrash(r) ? `<button class="ph-brkc${b.crash ? ' on' : ''}" data-act="crash" aria-pressed="${b.crash}">Crash</button>` : ''}<button class="ph-brkp${pass ? ' on' : ''}" data-act="passage" aria-label="${pass ? 'Arrêter' : 'Écouter le passage vers la scène suivante'}"${next ? '' : ' disabled'}>${pass ? '■' : '▶'}</button></div>`;
  }
  /** Le type de scène qui suit la première scène de ce type dans la chanson (null : c'est la dernière). */
  function nextScene(sc) {
    const list = S.recipe.scenes;
    const i = list.indexOf(sc);
    return i >= 0 && i + 1 < list.length ? list[i + 1] : null;
  }
  /** Feuille des breaks de fin de la scène. */
  function breakSheet() {
    const r = S.recipe;
    const { sc } = S.cell;
    const cur = P.breakOf(r, sc).t;
    closeSheet();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    const tiles = P.breakChoices(r).map(([k, l, sub]) => `<button class="ph-bchip${k === cur ? ' on' : ''}" data-act="brkset" data-t="${k}">${breakSvg(k)}<span>${esc(l)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`).join('');
    el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Break de fin"><h3>Break de fin · ${esc(P.sceneType(sc, r).label)}</h3><div class="ph-bchips">${tiles}</div><button class="ph-more" data-act="sheetno">Annuler</button></div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
  }
  /** Petit dessin d'un break : les 16 pas de la dernière mesure, le break en couleur. */
  function breakSvg(k) {
    const F = SS.DRUM_FILLS && SS.DRUM_FILLS[k];
    if (!F) return '';
    const on = new Set(F.ev.map((e) => e[0]));
    const rects = Array.from({ length: 16 }, (_, i) => `<rect x="${i * 10 + 1}" y="1" width="8" height="8" rx="1.5" fill="currentColor" opacity="${on.has(i) ? 1 : i >= F.from ? 0.12 : 0.25}"/>`).join('');
    return `<svg viewBox="0 0 160 10" preserveAspectRatio="none" aria-hidden="true">${rects}</svg>`;
  }
  /** Varier : un autre motif au hasard ; une partie retouchée demande d'abord (sure). */
  function vary(sure = false) {
    const r = S.recipe;
    const { mu, sc } = S.cell;
    if (!sure && P.editOf(r, mu, sc) && P.partLabel(r, mu, sc).plays) {
      closeSheet();
      const el = document.createElement('div');
      el.className = 'ph-veil';
      el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Varier"><h3>Remplacer ma version ?</h3>
        <div class="ph-meta">${esc(P.playerInfo(mu, r).label)} prendra un motif au hasard. ↶ en haut ramène votre version.</div>
        <button class="ph-next" data-act="varyok">🎲 Varier</button><button class="ph-more" data-act="sheetno">Annuler</button></div>`;
      el.addEventListener('click', (e) => e.target === el && closeSheet());
      document.body.appendChild(el);
      return;
    }
    const id = P.varyPick(r, mu, sc);
    if (!id) return;
    P.setPart(r, mu, sc, id);
    if (!P.stars(mu, sc, r).includes(id)) S.allOpen = true; // le motif tiré se voit dans la liste
    renderPart();
    playDraft(sc); // la scène en boucle avec ce motif
  }
  /** Nappe : interrupteur Flanger de la scène et sa profondeur (Léger, Moyen, Fort). */
  function flangerHtml(r, mu, sc) {
    const lvl = P.flangerOf(r, mu, sc);
    const seg = lvl ? `<div class="ph-seg ph-seg3 ph-flseg">${P.FLANGER_LEVELS.map(([k, l]) => `<button data-act="flangerk" data-k="${k}" class="${lvl === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : '';
    return `<button class="ph-mo ph-bendsw ph-flsw" data-act="flanger" aria-pressed="${!!lvl}"><span class="t" id="phFlangerLbl">Flanger</span><span class="ph-tg${lvl ? ' on' : ''}"></span></button>${seg}`;
  }

  /* ---------- Pas : la partie en 16 pas ---------- */
  /** Partie à retoucher : celle déjà retouchée, sinon ce que joue le motif choisi (une mesure). */
  const cellEdit = () => P.startEdit(S.recipe, S.cell.mu, S.cell.sc);
  /** Lignes de l'écran Pas : { id, name, on(pas) → '' | 'on' | 'hold' | 'soft', txt(pas) }. */
  function pasRows(mu, e) {
    if (mu === 'drums') {
      return P.drumLanes(S.recipe, S.cell.mu, e).map(([k, , name]) => ({ id: k, name, cls: (i) => { const c = (e[k] || '')[i] || '-'; return c === '-' ? '' : c === 'x' ? 'on' : 'on soft'; }, txt: () => '' }));
    }
    if (mu === 'bass') {
      const rows = [...P.BASS_ROWS];
      e.forEach((n) => !rows.includes(n[2]) && rows.push(n[2])); // une ligne du motif d'origine (approche, sixte…) reste visible
      return rows.map((v) => ({
        id: String(v),
        name: P.rowName(v),
        cls: (i) => {
          const n = e.find((x) => i >= x[0] && i < x[0] + x[1]);
          return !n || n[2] !== v ? '' : n[0] === i ? 'on' : 'hold';
        },
        txt: () => '',
      }));
    }
    const hand = (lh) => (i) => (e[i] ? e[i].split('+').filter((t) => P.isLH(t) === lh).join('+') : '');
    return [['rh', 'Accord', false], ['lh', 'Basse', true]].map(([id, name, lh]) => ({ id, name, cls: (i) => (hand(lh)(i) ? 'on' : ''), txt: hand(lh) }));
  }
  /** Mesures de la piste du musicien ouvert (1 sans retouche), et ses pas. */
  const loopN = () => P.loopOf(S.recipe, S.cell.mu, S.cell.sc);
  const LS = () => loopN() * P.STEPS;
  /** Pas d'une page de l'écran Pas (8 en 4/4 et 5/4, 6 ailleurs) et pages par mesure (2 ; 3 en 5/4 : 8 + 8 + 4 pas ; 4 en 12/8). */
  const PG = () => P.pageOf(S.recipe);
  const PPB = () => Math.ceil(P.STEPS / PG());
  /** Page k : son premier pas et son nombre de pas ; pgOf(i) : la page du pas i. */
  const pgFrom = (k) => Math.floor(k / PPB()) * P.STEPS + (k % PPB()) * PG();
  const pgLen = (k) => Math.min(PG(), P.STEPS - (k % PPB()) * PG());
  /** Cases vides d'une page courte (5e temps du 5/4) : les lignes de la grille restent alignées. */
  const pgPad = () => '<span></span>'.repeat(PG() - pgLen(S.page));
  const pgOf = (i) => Math.floor(i / P.STEPS) * PPB() + Math.floor((i % P.STEPS) / PG());
  /** Repère au-dessus d'un pas (temps, ou croche en 6/8 et 12/8) et classe du pas qui ouvre un temps. */
  const markOf = (i) => P.stepMark(S.recipe, i);
  const beatCls = (i) => (markOf(i).beat ? ' beat' : '');
  /** Longueur et mesures écrites de la partie retouchée, gardées quand on réécrit ses notes. */
  function loopMeta() {
    const e = P.editOf(S.recipe, S.cell.mu, S.cell.sc);
    if (!e && loopN() > 1) return { len: loopN(), top: loopN() }; // partie de l'ordinateur, longue : on la garde entière
    return e && P.isAbs(e) ? { ...(e.len ? { len: e.len } : {}), ...(e.top ? { top: e.top } : {}) } : {};
  }
  /** Ligne Longueur : les longueurs qui tombent juste dans la scène (8 → 1, 2, 4, 8). */
  function lenHtml() {
    const bars = P.barsOf(S.cell.sc, S.recipe);
    const n = loopN();
    const btns = P.loopChoices(bars).map((k) => `<button data-act="len" data-n="${k}" class="${k === n ? 'on' : ''}" aria-pressed="${k === n}" aria-label="Piste de ${k} mesure${k > 1 ? 's' : ''}">${k}</button>`).join('');
    return `<div class="ph-plen"><span id="phLenLbl">Longueur</span><div class="ph-seg">${btns}</div><small>${n > 1 ? 'mesures' : 'mesure'} ×${bars / n}</small></div>`;
  }
  /** Plan de la piste : une case par mesure, coupée en pages (2, 3 en 5/4, 4 en 12/8 ; touchées : la page ouverte dans Pas). has(k) : la page k a des notes. */
  function mapHtml(has, { pick = true } = {}) {
    const n = loopN();
    const pp = PPB();
    const half = (k) => (pick
      ? `<button data-act="page" data-p="${k}" data-half="${k}" class="${has(k) ? 'has' : ''}${S.page === k ? ' on' : ''}" aria-label="Mesure ${Math.floor(k / pp) + 1}, pas ${(pgFrom(k) % P.STEPS) + 1} à ${(pgFrom(k) % P.STEPS) + pgLen(k)}"></button>`
      : `<i data-half="${k}" class="${has(k) ? 'has' : ''}"></i>`);
    const cols = Array.from({ length: pp }, (_, j) => `minmax(0,${pgLen(j)}fr)`).join(' ');
    const bars = Array.from({ length: n }, (_, b) => `<span class="ph-mbar" style="--pp:${cols}"><b>${b + 1}</b>${Array.from({ length: pp }, (_, j) => half(pp * b + j)).join('')}</span>`).join('');
    const follow = pick && play && play.id === DRAFT && !S.follow ? '<button class="ph-follow" data-act="follow">● Suivre</button>' : '';
    return `<div class="ph-maprow"><div class="ph-map" style="--n:${Math.min(n, 8)}">${bars}</div>${follow}</div>`;
  }
  /** Pages qui ont des notes : notes au clavier, ou pistes de batterie. */
  const absHas = (list) => (k) => list.some((x) => x[0] >= pgFrom(k) && x[0] < pgFrom(k) + pgLen(k));
  const drumHas = (e) => (k) => P.DRUM_LANES.some(([l]) => /[^-]/.test((e[l] || '').slice(pgFrom(k), pgFrom(k) + pgLen(k))));
  /** Change la longueur de la piste (rallonger recopie, raccourcir garde les mesures en trop). */
  function setLen(n) {
    const r = S.recipe;
    const { mu, sc } = S.cell;
    if (P.partLabel(r, mu, sc).id === 'off') P.setPart(r, mu, sc, null); // une partie muette : le musicien rejoue
    if (!P.setLoop(r, mu, sc, n)) return;
    S.page = Math.min(S.page, PPB() * n - 1);
    S.pst = Math.min(S.pst || 0, n * P.STEPS - 1);
    clearTimeout(relTimer);
    relTimer = setTimeout(() => play && play.id === DRAFT && !S.rec && playDraft(S.cell.sc), 600);
  }
  function pasHtml(m) {
    const e = cellEdit();
    const from = pgFrom(S.page);
    const cols = Array.from({ length: pgLen(S.page) }, (_, k) => from + k);
    const head = cols.map((i) => `<span class="ph-pash${beatCls(i)}" data-col="${i}">${markOf(i).lab || '·'}</span>`).join('');
    const gap = pgPad();
    const rows = pasRows(m.kind, e).map((row) => `<span class="ph-pasl">${esc(row.name)}</span>` + cols.map((i) => {
      const c = row.cls(i);
      return `<button class="ph-pc ${c}${beatCls(i)}" data-act="pas" data-row="${esc(row.id)}" data-i="${i}" data-col="${i}" aria-label="${esc(row.name)}, pas ${i + 1}${c.startsWith('on') ? ' (posé)' : ''}">${esc(row.txt(i))}</button>`;
    }).join('') + gap).join('');
    const edited = !!P.editOf(S.recipe, m.id, S.cell.sc);
    return `${lenHtml()}${mapHtml(drumHas(e))}
      <div class="ph-pas" style="--mc:${m.color};--pg:${PG()}"><span></span>${head}${gap}${rows}</div>
      <div class="ph-row"><button class="ph-more" data-act="clear">Effacer</button>${edited ? '<button class="ph-more" data-act="reset">Revenir au motif</button>' : ''}</div>`;
  }
  /** Range la partie retouchée ; la boucle reprend avec elle un peu plus tard (plusieurs pas posés d'affilée : un seul calcul). */
  let relTimer = null;
  function saveEdit(v, { relaunch = true } = {}) {
    const r = S.recipe;
    const { mu, sc } = S.cell;
    if (P.partLabel(r, mu, sc).id === 'off') P.setPart(r, mu, sc, null); // retoucher une partie muette : le musicien rejoue
    P.setEdit(r, mu, sc, v);
    if (!P.isAbs(v)) S.padProj = null; // des notes écrites au clavier ne changent pas les sons des pads
    if (!relaunch) return;
    clearTimeout(relTimer);
    relTimer = setTimeout(() => play && play.id === DRAFT && !S.rec && playDraft(S.cell.sc), 900);
  }
  function tapPas(rowId, i) {
    const mu = P.kindOf(S.cell.mu);
    const e = cellEdit();
    if (mu === 'drums') {
      const lane = e[rowId] || '-'.repeat(LS());
      e[rowId] = lane.slice(0, i) + (lane[i] === '-' ? 'x' : '-') + lane.slice(i + 1);
      saveEdit(e);
      previewPad(rowId);
    } else if (mu === 'bass') {
      const row = /^-?\d+$/.test(rowId) ? +rowId : rowId;
      const was = e.find((n) => n[0] === i && n[2] === row);
      saveEdit(P.toggleBass(e, i, row));
      if (!was) previewPad(row, i);
    } else {
      saveEdit(P.keysPat(P.toggleKeys(e, i, rowId)));
      if (!(e[i] || '').split('+').some((t) => t && P.isLH(t) === (rowId === 'lh'))) previewPad(rowId === 'lh' ? 'B' : 'C', i);
    }
  }

  /* ---------- Basse et Clavier : les notes au clavier de pads (façon Novation Circuit Tracks) ---------- */
  const VELS = [[0.45, 'Douce'], [0.75, 'Normale'], [0.95, 'Forte']];
  const velIdx = (v) => (v < 0.6 ? 0 : v < 0.85 ? 1 : 2);
  let absCache = null;
  /** Notes de la mesure du musicien ouvert : celles écrites, sinon celles de sa partie (calculées une fois). */
  function absNow() {
    const { mu, sc } = S.cell;
    const key = `${mu}|${sc}|${JSON.stringify(S.recipe)}`;
    if (!absCache || absCache.key !== key) absCache = { key, list: P.startAbs(S.recipe, mu, sc) };
    return absCache.list.map((x) => [...x]);
  }
  const saveAbs = (list, opts) => saveEdit({ abs: list, ...loopMeta() }, opts);
  /** Clavier de pads (mode Gamme) : l'octave de départ dépend du musicien et de la tonalité. */
  function kbOf(kind) {
    S.kb = S.kb || { oct: {} };
    const inst = kind === 'horns' ? P.hornOf(S.cell.mu, S.recipe).inst : null;
    const lead = kind === 'solo' || !!inst;
    const key = inst ? 'horns:' + inst : kind === 'solo' ? `solo:${S.cell.mu}:${P.leadShift(S.cell.mu, S.recipe)}` : kind;
    if (S.kb.oct[key] == null) {
      const t = S.recipe.tonic;
      // guitare : autour du Do3 ; soliste des Cuivres : l'octave de la trompette décalée du registre de son instrument
      S.kb.oct[key] = kind === 'bass' ? (t >= 9 ? 1 : 2) : kind === 'guitar' ? (t >= 7 ? 2 : 3) : (t >= 7 ? 3 : 4) + (lead ? Math.round(P.leadShift(S.cell.mu, S.recipe) / 12) : 0);
    }
    return { oct: S.kb.oct[key], key };
  }
  /** Les 16 pads (2 rangées de 8, celle du haut d'abord) : deux octaves de la gamme, la tonique en violet. */
  function padsOf(kind) {
    const r = S.recipe;
    const { oct } = kbOf(kind);
    const iv = P.scalePcs(r).map((pc) => (pc - r.tonic + 12) % 12);
    const base = 12 * (oct + 1) + r.tonic;
    const at = (d) => base + 12 * Math.floor(d / 7) + iv[d % 7];
    const pad = (d) => ({ n: at(d), root: d % 7 === 0 });
    return { label: SS.noteNameFr(base), top: [7, 8, 9, 10, 11, 12, 13, 14].map(pad), bottom: [0, 1, 2, 3, 4, 5, 6, 7].map(pad) };
  }
  /** Le clavier de pads : octave, effacer (Pas), puis les deux rangées. on : notes allumées. */
  function kbHtml(kind, on = [], { del = true } = {}) {
    const P2 = padsOf(kind);
    const cell = (p) => `<button class="ph-kp${p.root ? ' root' : ''}${on.includes(p.n) ? ' on' : ''}" data-kn="${p.n}">${esc(SS.noteNameFr(p.n))}</button>`;
    return `<div class="ph-kb"><div class="ph-kbrow"><button data-act="kpoct" data-d="-1" aria-label="Une octave plus bas">‹</button><b>${esc(P2.label)}</b><button data-act="kpoct" data-d="1" aria-label="Une octave plus haut">›</button>${del ? '<button class="ph-kbdel" data-act="kpdel" aria-label="Effacer le pas">⌫</button>' : ''}</div>
      <div class="ph-kps">${P2.top.map(cell).join('')}${P2.bottom.map(cell).join('')}</div></div>`;
  }
  function pasAbsHtml(m) {
    const r = S.recipe;
    const list = absNow();
    const from = pgFrom(S.page);
    const cols = Array.from({ length: pgLen(S.page) }, (_, k) => from + k);
    S.pst = Math.min(LS() - 1, Math.max(0, S.pst || 0));
    // accords au-dessus des pas (une case par accord)
    const chords = [];
    cols.forEach((i) => {
      const c = P.chordAt(r, S.cell.sc, i);
      const name = c ? c.name : '';
      if (chords.length && chords[chords.length - 1].name === name) chords[chords.length - 1].n++;
      else chords.push({ name, n: 1 });
    });
    const steps = cols.map((i) => {
      const here = list.filter((x) => x[0] === i).sort((a, b) => b[2] - a[2]);
      const hold = !here.length && list.some((x) => x[0] < i && x[0] + x[1] > i);
      return `<button class="ph-ast${beatCls(i)}${hold ? ' hold' : ''}${S.pst === i ? ' sel' : ''}" data-act="pst" data-i="${i}" data-col="${i}" aria-label="Pas ${i + 1}${here.length ? ' : ' + here.map((x) => SS.noteNameFr(x[2])).join(', ') : ''}">${markOf(i).lab ? `<small>${markOf(i).lab}</small>` : ''}${here.map((x) => `<i${x[4] ? ' class="bend"' : ''}>${x[4] ? BEND_MARK[x[4].kind] : ''}${esc(SS.noteNameFr(x[2]))}</i>`).join('')}</button>`;
    }).join('');
    const sel = list.filter((x) => x[0] === S.pst);
    const len = sel.length ? Math.max(...sel.map((x) => x[1])) : null;
    const vel = sel.length ? velIdx(Math.max(...sel.map((x) => x[3]))) : null;
    const edited = !!P.editOf(r, S.cell.mu, S.cell.sc);
    return `${lenHtml()}${mapHtml(absHas(list))}
      <div class="ph-achs" style="--pg:${PG()}">${chords.map((c) => `<b style="grid-column:span ${c.n}">${esc(c.name)}</b>`).join('')}</div>
      <div class="ph-asteps" style="--mc:${m.color};--pg:${PG()}">${steps}</div>
      <div class="ph-aedit"><div>Durée<button data-act="kplen" data-d="-1"${len > 1 ? '' : ' disabled'} aria-label="Plus courte">−</button><b>${len ? `${len} pas` : '—'}</b><button data-act="kplen" data-d="1"${len && len < LS() - S.pst ? '' : ' disabled'} aria-label="Plus longue">＋</button></div><div>Force<button data-act="kpvel" data-d="-1"${vel > 0 ? '' : ' disabled'} aria-label="Moins fort">−</button><b>${vel == null ? '—' : VELS[vel][1]}</b><button data-act="kpvel" data-d="1"${vel != null && vel < 2 ? '' : ' disabled'} aria-label="Plus fort">＋</button></div></div>
      ${P.canBend(r, S.cell.mu) && sel.length ? bendHtml(sel) : ''}
      ${edited ? '<div class="ph-row"><button class="ph-more" data-act="clear">Effacer</button><button class="ph-more" data-act="reset">Revenir au motif</button></div>' : ''}
      <div class="ph-kbwrap" style="--mc:${m.color}">${kbHtml(m.kind, sel.map((x) => x[2]))}</div>`;
  }
  /** Bend des notes du pas choisi (guitare électrique) : hauteur (Aucun, ½, 1, 1 ½, 2 ou 3 tons) et façon (tient, revient, vibrato). */
  const BEND_MARK = { hold: '↗', back: '↗↘', vib: '〰' };
  function bendHtml(sel) {
    const b = (sel.find((x) => x[4]) || [])[4] || null;
    const amts = [[0, 'Aucun'], [0.5, '½ ton'], [1, '1 ton'], [1.5, '1 ½'], [2, '2 tons'], [3, '3 tons']].map(([a, l]) => `<button data-act="kpbend" data-a="${a}" class="${(b ? b.amt : 0) === a ? 'on' : ''}">${l}</button>`).join('');
    const kinds = P.BEND_KINDS.map(([k, l]) => `<button data-act="kpbk" data-k="${k}" class="${b && b.kind === k ? 'on' : ''}"${b ? '' : ' disabled'}>${l}</button>`).join('');
    return `<div class="ph-bend"><div class="ph-lbl" id="phBendLbl">Bend</div><div class="ph-seg ph-seg3">${amts}</div><div class="ph-seg ph-seg3">${kinds}</div></div>`;
  }
  const noteTrack = () => padTracks().find((x) => x.band && P.playerOfTrack(x) === S.cell.mu && x.type !== 'drum');
  /** Charge d'avance les échantillons des 16 pads affichés : le premier toucher d'une note n'attend pas son fichier. */
  function warmPads(kind) {
    const t = noteTrack();
    if (!t) return;
    const { top, bottom } = padsOf(kind);
    // clavier MIDI : toutes ses touches peuvent jouer, pas seulement les 16 pads (un son pas encore chargé reste muet)
    const all = midiLive() ? Array.from({ length: 61 }, (_, i) => 36 + i) : [];
    SS.audio.preparePreview(t, [...new Set([...top, ...bottom].map((p) => p.n).concat(all))]).catch(() => {});
  }
  /** Fait entendre les notes d'un pas avec leur bend (au moins une demi-seconde). */
  function previewBend(notes) {
    const t = noteTrack();
    if (!t || !notes.length) return;
    SS.audio.ensureCtx();
    quietLater();
    const dur = Math.max(0.6, (notes[0][1] * 60) / (S.recipe.tempo * 4));
    notes.forEach((x) => {
      const h = SS.audio.liveNoteOn(t, x[2], x[3]);
      if (!h) return;
      const bend = x[4];
      const t0 = performance.now();
      const tick = () => {
        const s = (performance.now() - t0) / 1000;
        if (s >= dur) return SS.audio.liveNoteOff(t, h);
        if (bend) SS.audio.liveBend(h, bendAt(bend, s, dur));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  /** Hauteur du bend (demi-tons) au temps s d'une note de durée dur : la courbe du moteur audio. */
  function bendAt(bend, s, dur) {
    const c = SS.audio.bendCurve(bend, dur);
    return c[Math.min(c.length - 1, Math.round((s / dur) * (c.length - 1)))] / 100;
  }
  /** Joue une note (ou un accord) avec le son du musicien ouvert. */
  function previewNote(n, dur = 0.5) {
    const t = noteTrack();
    SS.audio.ensureCtx();
    quietLater();
    if (t) SS.audio.preview(t, n, dur);
  }
  /** Pose la note n au pas i : Basse, une note par pas (la note d'avant s'arrête là) ; Clavier et Guitariste, ajoute ou retire (6 au plus). */
  function putNote(list, i, n, { toggle = true, vel = null } = {}) {
    const kind = P.kindOf(S.cell.mu);
    const at = list.filter((x) => x[0] === i);
    const len0 = at.length ? at[0][1] : kind === 'bass' || kind === 'horns' || kind === 'solo' || kind === 'arp' ? 2 : 4;
    const vel0 = vel != null ? vel : at.length ? at[0][3] : 0.75; // clavier MIDI : la force de la touche
    if (kind === 'keys' || kind === 'guitar' || kind === 'arp' || kind === 'sampler') {
      if (at.some((x) => x[2] === n)) return toggle ? list.filter((x) => !(x[0] === i && x[2] === n)) : list;
      if (at.length >= P.ABS_MAX[kind]) return list;
      return [...list, [i, Math.min(len0, LS() - i), n, vel0]];
    }
    const next = list.filter((x) => x[0] > i).reduce((a, x) => Math.min(a, x[0]), LS());
    const out = list.filter((x) => x[0] !== i).map((x) => (x[0] < i && x[0] + x[1] > i ? [x[0], i - x[0], x[2], x[3]] : x));
    return [...out, [i, Math.max(1, Math.min(len0, next - i)), n, vel0]];
  }
  /** Pad touché dans l'écran Pas : la note se pose sur le pas choisi ; à la Basse, le pas suivant est choisi. */
  function tapKey(n, vel = null) {
    const kind = P.kindOf(S.cell.mu);
    previewNote(n, 0.45);
    saveAbs(putNote(absNow(), S.pst, n, { vel }));
    if ((kind === 'bass' || kind === 'horns' || kind === 'solo') && S.pst < LS() - 1) {
      S.pst++;
      S.page = pgOf(S.pst);
      S.follow = false;
    }
    renderPart();
  }
  function jouerAbsHtml(m) {
    const chord = curChord();
    const gauge = P.canBend(S.recipe, S.cell.mu) ? '<div class="ph-bendg"><span id="phBendG">Bend</span><div class="bar"><i id="phBendNow"></i></div></div>' : '';
    const inst = smpInst();
    const ten = P.tenueOf(S.recipe, S.cell.mu);
    const jeu = inst ? P.smpJeu(S.recipe) : null;
    const tenue = inst
      ? `<div class="ph-tenue"><div class="ph-lbl" id="phSmpJeu">Jeu</div><div class="ph-seg">${[['tenu', 'Tenu'], ['entier', 'En entier']].map(([k, l]) => `<button data-act="smpjeu" data-k="${k}" class="${jeu === k ? 'on' : ''}" aria-pressed="${jeu === k}">${l}</button>`).join('')}</div></div>`
      : `<div class="ph-tenue"><div class="ph-lbl" id="phTenueLbl">Tenue</div><div class="ph-seg">${P.TENUES.map(([k, l]) => `<button data-act="tenue" data-k="${k}" class="${ten === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
    return `${lenHtml()}${mapHtml(absHas(absNow()), { pick: false })}<div class="ph-chordrow"><div class="ph-chord">Accord : <b id="phChord">${esc(chord ? chord.name : '')}</b></div>${inst ? '' : tiltBtnHtml()}${midiBtnHtml()}</div>${inst ? '' : tiltHtml()}${tenue}${gauge}
      <div class="ph-kbwrap jouer" style="--mc:${m.color}">${kbHtml(m.kind, [], { del: false })}${countHtml()}</div>
      <div class="ph-row">${recBtns()}<button class="ph-pedal${pedal.down || pedal.latch ? ' on' : ''}" data-pedal aria-pressed="${pedal.down || pedal.latch}">Pédale${pedal.latch ? ' ▼' : ''}</button><button class="ph-more ph-clear" data-act="clear">Effacer</button></div>`;
  }
  /*
   * ● et Clic de Jouer. Pendant le décompte, ● montre le chiffre du temps (et l'arrête si on le touche) ; le Clic
   * s'éclaire à chaque tic (js/phoneclick.js).
   */
  const CLIC_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8l-2.5-17h-3z"/><path d="M12 15l5-8"/></svg>';
  function recBtns() {
    const lab = S.counting ? 'Arrêter le décompte' : S.rec ? 'Arrêter l’enregistrement' : 'Enregistrer';
    return `<button class="ph-rec${S.rec && !S.counting ? ' on' : ''}${S.counting ? ' cnt' : ''}" data-act="rec" aria-label="${lab}" id="phRec">${S.counting ? countNow() : '●'}</button><button class="ph-clic${S.clic ? ' on' : ''}" data-act="clic" id="phClic" aria-pressed="${S.clic}" aria-label="Clic">${CLIC_ICON}</button><button class="ph-catch" data-act="catch" id="phCatch" aria-label="Rattraper ce qui vient d’être joué" disabled>⟲<span>Rattraper</span></button>`;
  }
  /** Surimpression du décompte sur les pads. */
  const countHtml = () => `<div class="ph-count" id="phCount"${S.counting ? '' : ' hidden'}><b id="phCountN">${S.counting ? countNow() : ''}</b></div>`;
  /*
   * Pencher le téléphone (Jouer) : un effet par musicien (P.tiltOf), Filtre en penchant vers soi ou au loin, Vibrato
   * à gauche ou à droite (js/phonetilt.js). Le geste s'entend pendant qu'on joue, il n'est pas enregistré.
   */
  const tilt = { on: false, mu: null, x: 0, none: false, tracks: new Map(), timer: null, loop: null };
  const TILT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2" transform="rotate(-18 12 12)"/><path d="M3 18c1.5 1.8 3.5 3 6 3.3M21 6c-1.5-1.8-3.5-3-6-3.3"/></svg>';
  function tiltBtnHtml() {
    if (tilt.none || !SS.phoneTilt || !SS.phoneTilt.supported()) return '';
    return `<button class="ph-tiltbtn${tilt.on ? ' on' : ''}" data-act="tilt" aria-pressed="${tilt.on}">${TILT_ICON}Pencher</button>`;
  }
  function tiltHtml() {
    if (!tilt.on) return '';
    const k = P.tiltOf(S.recipe, S.cell.mu);
    return `<div class="ph-tilt"><div class="ph-seg">${P.TILTS.map(([id, l]) => `<button data-act="tiltk" data-k="${id}" class="${k === id ? 'on' : ''}">${l}</button>`).join('')}</div><div class="bar"><i id="phTiltNow"></i></div><span id="phTiltTip"></span></div>`;
  }
  /** Pistes du musicien ouvert qui sonnent : les pads et la scène en boucle. */
  const musTracks = () => [S.padProj, play && play.id === DRAFT && play.proj].flatMap((proj) => (proj ? proj.tracks.filter((t) => t.type !== 'drum' && P.playerOfTrack(t) === S.cell.mu) : []));
  /** Remet le son tel quel : filtre débranché, vibrato arrêté. */
  function tiltReset() {
    if (!SS.audio) return;
    tilt.tracks.forEach((t) => SS.audio.liveTone(t, null));
    tilt.tracks.clear();
    liveKeys.forEach((held) => SS.audio.liveVibrato(held.h, 0));
    pedal.notes.forEach((held) => SS.audio.liveVibrato(held.h, 0));
    const ctl = tilt.loop && tilt.loop.ctl;
    if (ctl) {
      ctl.tone(0);
      ctl.vib(0);
    }
    tilt.x = 0;
    tiltGauge();
  }
  function tiltOff() {
    clearTimeout(tilt.timer);
    if (!tilt.on) return;
    tilt.on = false;
    if (SS.phoneTilt) SS.phoneTilt.stop();
    tiltReset();
  }
  function tiltGauge() {
    const g = $('#phTiltNow');
    if (!g) return;
    g.style.left = `${tilt.x < 0 ? 50 + 50 * tilt.x : 50}%`;
    g.style.width = `${50 * Math.abs(tilt.x)}%`;
  }
  /**
   * La scène en boucle est un seul son déjà mixé (js/prelisten.js) : pour que le geste agisse aussi sur ce que le
   * musicien y joue (ses notes du Pas, son motif), on calcule à part le reste du groupe et le musicien seul, puis la
   * boucle passe sur ces deux sons, sans s'arrêter (SS.phonePlayer : layers). Renvoie le réglage, ou null en attendant.
   */
  function tiltLoop() {
    const pp = play;
    const mu = S.cell.mu;
    if (!pp || pp.id !== DRAFT || pp.live || !pp.scene || pp.calc != null || !pp.sec) return null;
    if (tilt.loop && tilt.loop.play === pp && tilt.loop.mu === mu) return tilt.loop.ctl && tilt.loop.ctl.alive() ? tilt.loop.ctl : null;
    const { mute, solo } = S.mix;
    if (mute.includes(mu) || (solo.length && !solo.includes(mu))) return null; // le musicien ne s'entend pas
    const me = (tilt.loop = { play: pp, mu, ctl: null });
    const others = solo.filter((x) => x !== mu);
    const backMix = solo.length && !others.length ? { mute: P.players(S.recipe).map((m) => m.id), solo: [] } : { mute: [...mute, mu], solo: others };
    const part = (mix) => {
      const proj = P.listenMix(P.build(S.recipe, { id: 'telephone', title: 'Écoute' }), mix);
      const sc = proj && P.sceneIn(proj, pp.sec);
      if (!sc) return Promise.resolve(null);
      proj.playMode = 'song';
      SS.loadScene(proj, sc.id, { commit: false });
      return SS.preListen.render(proj, 'scene', 0, { signal: pp.ctrl.signal, ctx: player().ctx, fed: () => {}, sampleRate: RATE });
    };
    const alive = () => play === pp && tilt.loop === me && !pp.ctrl.signal.aborted;
    part(backMix)
      .then((back) => (alive() ? part({ mute: [], solo: [mu] }).then((stem) => [back, stem]) : null))
      .then((r) => {
        if (!r || !alive()) return;
        me.ctl = player().layers(r[0], r[1]);
        if (me.ctl && tilt.on) onTilt.last && onTilt(onTilt.last);
      })
      .catch((e) => {
        if (!pp.ctrl.signal.aborted) console.warn('pencher : boucle à part', e);
      });
    return null;
  }
  /** Relevé de l'inclinaison : le son du musicien suit (pads, notes tenues et scène en boucle). */
  function onTilt({ fb, lr }) {
    onTilt.last = { fb, lr };
    if (!tilt.on || view() !== 'partie' || S.tab !== 'jouer' || S.cell.mu !== tilt.mu) return;
    const vib = P.tiltOf(S.recipe, S.cell.mu) === 'vib';
    tilt.x = vib ? lr : fb;
    tiltGauge();
    const ctl = tiltLoop();
    if (ctl) {
      ctl.tone(vib ? 0 : tilt.x);
      ctl.vib(vib ? Math.abs(tilt.x) : 0);
    }
    if (vib) {
      const a = Math.abs(tilt.x);
      liveKeys.forEach((held) => SS.audio.liveVibrato(held.h, a));
      pedal.notes.forEach((held) => SS.audio.liveVibrato(held.h, a));
      return;
    }
    musTracks().forEach((t) => {
      tilt.tracks.set(t.id, t);
      SS.audio.liveTone(t, tilt.x);
    });
  }
  function tiltToggle() {
    if (tilt.on) {
      tiltOff();
      return renderPart();
    }
    SS.audio.ensureCtx();
    tilt.mu = S.cell.mu;
    SS.phoneTilt.start(onTilt).then((ok) => {
      if (!ok || view() !== 'partie' || S.tab !== 'jouer' || S.cell.mu !== tilt.mu) return SS.phoneTilt.stop();
      tilt.on = true;
      clearTimeout(tilt.timer);
      // aucun relevé : le téléphone n'a pas de capteur, le bouton disparaît
      tilt.timer = setTimeout(() => {
        if (!tilt.on || SS.phoneTilt.seen()) return;
        tilt.none = true;
        tiltOff();
        if (view() === 'partie') renderPart();
      }, 2000);
      renderPart();
    });
  }
  // pads du clavier : Pas (pose sur le pas choisi) ou Jouer (sonne, et avec ● se pose sur le pas entendu)
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-kn]');
    if (!b || view() !== 'partie') return;
    e.preventDefault();
    const n = +b.dataset.kn;
    if (S.tab === 'pas') return tapKey(n);
    if (P.canBend(S.recipe, S.cell.mu)) b.setPointerCapture && b.setPointerCapture(e.pointerId); // guitare électrique : le doigt qui monte pousse la corde
    keyDown(e.pointerId, n, { b, y0: e.clientY });
  });
  /**
   * Jouer : la note part tout de suite et tient tant que le doigt (ou la touche du clavier MIDI) reste posé (jeu en
   * direct du moteur) ; avec ●, elle se pose sur le pas entendu. key : le doigt (pointerId) ou « midi:note ».
   * vel : force de la touche MIDI (null au doigt : 0,8 entendu, force du pas gardée).
   */
  function keyDown(key, n, { b = null, y0 = 0, vel = null } = {}) {
    if (b) b.classList.add('hit');
    const t = noteTrack();
    SS.audio.ensureCtx();
    quietLater();
    const held = { b, t, n, h: t ? SS.audio.liveNoteOn(t, n, vel == null ? 0.8 : vel) : null, st: null, y0, bend: 0, top: 0 };
    liveKeys.set(key, held);
    const st = heardStep();
    if (st == null) return held;
    if (!S.rec) {
      // sans ● : la note est gardée pour Rattraper quand le doigt se lève (sa durée est connue)
      held.cst = Math.round(st) % LS();
      held.vel = vel;
      return held;
    }
    held.st = Math.round(st) % LS();
    saveAbs(putNote(absNow(), held.st, n, { toggle: false, vel }), { relaunch: false });
    S.recDirty = true;
    return held;
  }
  /** Guitare électrique, Jouer : le doigt qui monte sur le pad tenu pousse la corde (40 px = 1 ton, 3 tons au plus). */
  document.addEventListener('pointermove', (e) => {
    const held = liveKeys.get(e.pointerId);
    if (!held || !held.h || !P.canBend(S.recipe, S.cell.mu)) return;
    const semis = Math.max(0, Math.min(6, ((held.y0 - e.clientY) / 40) * 2));
    held.bend = semis;
    held.top = Math.max(held.top, semis);
    SS.audio.liveBend(held.h, semis);
    const g = $('#phBendNow');
    if (g) g.style.width = `${(semis / 6) * 100}%`;
  });
  /*
   * Pédale (Jouer) : comme celle d'un piano. Pouce posé : les notes lâchées continuent de sonner ; pouce levé, elles
   * s'éteignent selon la Tenue. Un toucher rapide (moins d'un quart de seconde) l'accroche, un autre la lâche.
   */
  const pedal = { down: false, latch: false, at: 0, id: null, mu: null, notes: [] };
  function pedalShow() {
    const b = document.querySelector('[data-pedal]');
    if (!b) return;
    const on = pedal.down || pedal.latch;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.textContent = 'Pédale' + (pedal.latch ? ' ▼' : '');
  }
  /** Pédale lâchée : les notes qu'elle tenait s'éteignent (all : décroche aussi la pédale accrochée). */
  function pedalUp(all = false) {
    if (all) pedal.latch = false;
    pedal.down = false;
    pedal.id = null;
    if (!pedal.latch) {
      pedal.notes.forEach((x) => SS.audio.liveNoteOff(x.t, x.h));
      pedal.notes = [];
    }
    pedalShow();
  }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-pedal]');
    if (!b || view() !== 'partie') return;
    e.preventDefault();
    b.setPointerCapture && b.setPointerCapture(e.pointerId);
    pedal.down = true;
    pedal.id = e.pointerId;
    pedal.at = Date.now();
    pedal.mu = S.cell.mu;
    pedalShow();
  });
  function pedalLift(e) {
    if (pedal.id == null || e.pointerId !== pedal.id) return;
    const tap = Date.now() - pedal.at < 250;
    if (tap) pedal.latch = !pedal.latch; // toucher rapide : accroche ou décroche
    pedalUp();
  }
  document.addEventListener('pointerup', pedalLift);
  document.addEventListener('pointercancel', pedalLift);
  /*
   * Passage à une autre application : le doigt n'est jamais levé (pas de pointerup), la note tiendrait pour toujours.
   * On lâche donc toutes les touches et la pédale tenue (la pédale accrochée reste) quand la page est cachée.
   */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    [...liveKeys.keys()].forEach(liftHeld);
    if (pedal.down) pedalUp();
  });
  /** Doigt levé : la note s'arrête ; en enregistrement, sa durée devient le temps tenu (en pas). */
  const liveKeys = new Map(); // doigt (pointerId) → note tenue
  const liftKey = (e) => liftHeld(e.pointerId);
  function liftHeld(key) {
    const held = liveKeys.get(key);
    if (!held) return;
    liveKeys.delete(key);
    if (held.b && ![...liveKeys.values()].some((x) => x.b === held.b)) held.b.classList.remove('hit'); // le pad reste éclairé tant qu'une touche le tient
    if ($('#phBendNow')) $('#phBendNow').style.width = '0';
    if (held.t && held.h) {
      if (pedal.down || pedal.latch) pedal.notes.push(held); // pédale enfoncée : la note sonne jusqu'à ce qu'on la lâche
      else SS.audio.liveNoteOff(held.t, held.h);
    }
    if (held.cst != null && !S.rec) return catchNote(held);
    if (held.st == null || !S.rec) return;
    const now = heardStep();
    if (now == null) return;
    const W = LS();
    const len = Math.max(1, Math.min(W - held.st, Math.round((((now - held.st) % W) + W) % W)));
    const list = absNow();
    const x = list.find((y) => y[0] === held.st && y[2] === held.n);
    if (!x) return;
    // bend joué : arrondi à la hauteur la plus proche (½ à 3 tons) ; revenu en bas avant de lever le doigt = « monte et revient »
    const amt = held.top < 0.5 ? 0 : P.BEND_AMTS.reduce((a, v) => (Math.abs(v * 2 - held.top) < Math.abs(a * 2 - held.top) ? v : a));
    const bend = amt && P.canBend(S.recipe, S.cell.mu) ? { amt, kind: held.bend < held.top / 3 ? 'back' : 'hold' } : null;
    if (x[1] === len && !bend) return;
    x[1] = len;
    if (bend) x[4] = bend;
    saveAbs(list, { relaunch: false });
  }
  document.addEventListener('pointerup', liftKey);
  document.addEventListener('pointercancel', liftKey);
  /** Note du clavier de pads jouée sans ● : gardée pour Rattraper, avec sa durée et son bend. */
  function catchNote(held) {
    const now = heardStep();
    const W = LS();
    const len = now == null ? 2 : Math.max(1, Math.min(W - held.cst, Math.round((((now - held.cst) % W) + W) % W)));
    const amt = held.top < 0.5 ? 0 : P.BEND_AMTS.reduce((a, v) => (Math.abs(v * 2 - held.top) < Math.abs(a * 2 - held.top) ? v : a));
    const bend = amt && P.canBend(S.recipe, S.cell.mu) ? { amt, kind: held.bend < held.top / 3 ? 'back' : 'hold' } : null;
    catchPush(held.cst, (st) => {
      const list = putNote(absNow(), st, held.n, { toggle: false, vel: held.vel });
      const x = list.find((y) => y[0] === st && y[2] === held.n);
      if (x) {
        x[1] = Math.max(1, Math.min(len, W - st));
        if (bend) x[4] = bend;
      }
      saveAbs(list, { relaunch: false });
    });
  }

  /*
   * Clavier MIDI branché (Jouer et Pas ; js/midiin.js, Chrome sur Android). Les touches jouent le musicien ouvert comme
   * les doigts sur les pads, avec leur force ; la pédale de sustain (CC 64) tient le bouton Pédale ; pitch = bend
   * (±1 ton, jusqu'à 3 tons vers le haut sur la guitare électrique), mod (CC 1) = vibrato : entendus, pas enregistrés
   * (sauf le bend de la guitare électrique, comme au doigt). Batterie : carte General MIDI. Ailleurs, le clavier se tait.
   * Allumé ou éteint d'une fois sur l'autre sur ce téléphone (localStorage), pas dans la chanson.
   */
  const MIDI_KEY = 'ss.phone.midi';
  const MIDI_LAST = 'ss.phone.midi.last';
  const MIDI_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="7" width="19" height="11" rx="2"/><path d="M7 7v6M11 7v6M15 7v6M19 7v6M6 13h2M10 13h2M14 13h2"/></svg>';
  const GM_KEY = { bd: 36, sd: 38, cp: 39, hh: 42, oh: 46 }; // la touche montrée sur chaque pad de batterie
  const midi = { mod: 0, bend: 0, pedal: false, lag: [] }; // lag : attente des dernières notes avant d'être jouées (ms)
  const store = (k, v) => {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) {
      /* stockage refusé : le réglage ne dure que le temps de la page */
    }
    return null;
  };
  const midiWanted = () => store(MIDI_KEY) !== '0';
  /** Le clavier joue : accord donné, allumé, au moins un clavier branché. */
  const midiLive = () => !!SS.midiIn && SS.midiIn.granted() && midiWanted() && SS.midiIn.inputs().length > 0;
  /** Bouton MIDI de Jouer : absent sans Web MIDI (iPhone), éclairé avec le nom du clavier, en pointillé sans clavier. */
  function midiBtnHtml() {
    if (!SS.midiIn || !SS.midiIn.supported()) return '';
    const names = SS.midiIn.inputs();
    if (midiLive()) return `<button class="ph-midibtn on" data-act="midi" aria-label="Clavier MIDI : ${esc(names[0])}"><i class="led"></i><span>${esc(shortMidi(names[0]))}</span></button>`;
    const none = SS.midiIn.granted() && midiWanted();
    return `<button class="ph-midibtn${none ? ' none' : ''}" data-act="midi" aria-label="Clavier MIDI">${MIDI_ICON}MIDI</button>`;
  }
  /** Nom court d'un clavier (« Arturia MiniFreak » → « MiniFreak »). */
  const shortMidi = (n) => String(n).replace(/^(Arturia|Novation|Akai|Roland|Korg|Yamaha|M-Audio|Native Instruments)\s+/i, '').replace(/\s+MIDI(\s+\d+)?$/i, '') || 'MIDI';
  /** Le dernier clavier vu, pour la feuille quand il est débranché. */
  function midiRemember() {
    const names = SS.midiIn ? SS.midiIn.inputs() : [];
    if (names.length) store(MIDI_LAST, names[0]);
  }
  function midiShow() {
    if (SS.midiIn && !SS.midiIn.inputs().length) midiAllOff(); // clavier débranché : ses notes tenues s'arrêtent
    if (keysMode() === 'drums' && S.tab === 'jouer' && !document.querySelector('.ph-veil')) renderPart(); // la touche sur les pads
    else document.querySelectorAll('[data-act="midi"]').forEach((b) => (b.outerHTML = midiBtnHtml()));
    midiRemember();
    if (document.querySelector('.ph-midisheet')) midiSheet();
  }
  /** Premier toucher : Chrome demande l'accord ; ensuite, la feuille d'état. */
  function midiTap() {
    if (SS.midiIn.granted()) return midiSheet();
    SS.midiIn.start(onMidi).then((ok) => {
      if (!ok) return;
      store(MIDI_KEY, '1');
      midiRemember();
      if (view() === 'partie') renderPart();
    });
  }
  function midiSwitch() {
    store(MIDI_KEY, midiWanted() ? '0' : '1');
    midiAllOff();
    if (view() === 'partie') renderPart();
    midiSheet();
  }
  /**
   * Délai mesuré (état, pour savoir d'où vient un retard) : la sortie du son du téléphone, et l'attente des notes du
   * clavier avant que la page ne les joue (médiane des dernières).
   */
  function midiDelayRow() {
    const c = SS.audio.ensureCtx();
    const out = Math.round(((c.baseLatency || 0) + (c.outputLatency || 0)) * 1000);
    const lag = [...midi.lag].sort((x, y) => x - y)[midi.lag.length >> 1];
    return `<div class="ph-midirow dim">Délai : son ${out} ms${lag == null ? '' : ` · clavier ${Math.max(0, Math.round(lag))} ms`}</div>`;
  }
  function midiSheet() {
    closeSheet();
    const names = SS.midiIn.inputs();
    const last = store(MIDI_LAST);
    const rows = names.length ? names.map((n) => `<div class="ph-midirow">${esc(n)}</div>`).join('') + midiDelayRow() : `<div class="ph-midirow">Aucun clavier branché</div>${last ? `<div class="ph-midirow dim">Dernier clavier : ${esc(shortMidi(last))}</div>` : ''}`;
    const on = midiWanted();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet ph-midisheet" role="dialog" aria-label="Clavier MIDI"><h3>Clavier MIDI</h3>${rows}
      <button class="ph-midirow ph-midisw" data-act="midion" role="switch" aria-checked="${on}">Jouer avec le clavier<i class="${on ? 'on' : ''}"></i></button>
      <div class="ph-btns2"><button class="ph-next" data-act="sheetno">OK</button></div></div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    el.querySelector('h3').appendChild(SS.helpTip('Branchez un clavier MIDI en USB (Chrome sur Android). Ses touches jouent le musicien ouvert dans Jouer, avec leur force, et s’enregistrent avec ● ; dans Pas, elles posent la note sur le pas choisi. Pédale de sustain : comme le bouton Pédale. Pitch : la note monte ou descend ; mod : vibrato (entendus, pas enregistrés, sauf le bend de la guitare électrique). Batterie : la touche est écrite sur chaque pad. Le clavier joue aussi son propre son : baissez son volume ou passez-le en « Local Off ».', 'Clavier MIDI'));
    document.body.appendChild(el);
  }
  /** Ce que fait le clavier de pads du musicien ouvert : notes (abs), batterie, ou rien (Nappe, section de Cuivres). */
  function keysMode() {
    const mu = S.cell && S.cell.mu;
    if (!mu || view() !== 'partie' || S.tab === 'motifs') return null;
    const kind = P.kindOf(mu);
    if (kind === 'drums') return 'drums';
    const solo = kind === 'solo' || (kind === 'horns' && P.hornOf(mu, S.recipe).solo);
    if (kind === 'sampler') return smpInst(mu) ? 'abs' : P.smpMode(S.recipe) === 'tranches' ? 'smp' : null;
    return kind === 'bass' || kind === 'keys' || kind === 'guitar' || kind === 'arp' || solo ? 'abs' : null;
  }
  /** Hauteur du pitch du clavier en demi-tons : ±2, la guitare électrique monte jusqu'à 3 tons (et ne descend pas). */
  const midiSemis = () => (P.canBend(S.recipe, S.cell.mu) ? Math.max(0, midi.bend) * 6 : midi.bend * 2);
  const midiHeld = () => [...liveKeys].filter(([k]) => typeof k === 'string').map(([, h]) => h);
  /** Pitch et mod du moment sur une note qui vient de partir (sa voix arrive juste après). */
  function midiExpress(held) {
    if (!held || !held.h || (!midi.bend && !midi.mod)) return;
    setTimeout(() => {
      if (midi.bend) SS.audio.liveBend(held.h, midiSemis());
      if (midi.mod) SS.audio.liveVibrato(held.h, midi.mod);
    }, 40);
  }
  function midiAllOff() {
    [...liveKeys.keys()].filter((k) => typeof k === 'string').forEach(liftHeld);
    if (midi.pedal) {
      midi.pedal = false;
      pedalUp();
    }
  }
  /** Un message du clavier (SS.midiIn.parse). */
  function onMidi(m) {
    if (!midiWanted()) return;
    if (m.type === 'off') return midiOff(m);
    const mode = keysMode();
    if (m.type === 'on') {
      const lag = performance.now() - m.at;
      if (m.at > 0 && lag >= 0 && lag < 10000) midi.lag = [...midi.lag, lag].slice(-8);
      if (!mode) return;
      const vel = 0.2 + 0.8 * (m.vel / 127);
      if (mode === 'drums') {
        const lane = (S.tab === 'jouer' ? P.DRUM_LANES : P.drumLanes(S.recipe, S.cell.mu, cellEdit())).find(([, snd]) => snd === SS.midiIn.GM_DRUMS[m.note]);
        if (!lane) return;
        if (S.tab === 'jouer') hitPad(lane[0], document.querySelector(`[data-pad="${lane[0]}"]`), vel);
        else previewPad(lane[0], null, vel); // Pas : la batterie s'écrit au doigt sur sa grille
        return midiMark();
      }
      if (mode === 'smp') {
        const pad = smpPads().find(([n, , off]) => n === m.note && !off);
        if (!pad) return;
        if (S.tab === 'pas') {
          S.smpPad = m.note;
          smpHit(m.note);
          return renderPart();
        }
        smpUp(midiId(m));
        smpDown(m.note, document.querySelector(`[data-smp="${m.note}"]`), midiId(m));
        return midiMark();
      }
      if (S.tab === 'pas') {
        tapKey(m.note, vel);
        return midiMark();
      }
      midiOff(m); // la même touche encore tenue (message perdu) : on la relâche d'abord
      midiExpress(keyDown(midiId(m), m.note, { b: document.querySelector(`.ph-kbwrap.jouer [data-kn="${m.note}"]`), vel }));
      return midiMark();
    }
    if (m.type === 'cc' && m.cc === 64) {
      const down = m.val >= 64;
      if (down === midi.pedal) return;
      midi.pedal = down;
      if (down) {
        if (mode !== 'abs' || S.tab !== 'jouer') return void (midi.pedal = false);
        pedal.down = true;
        pedal.mu = S.cell.mu;
        return pedalShow();
      }
      if (pedal.id == null) pedalUp(); // le pouce n'est pas sur le bouton Pédale de l'écran
      return;
    }
    if (m.type === 'cc' && m.cc === 1) {
      midi.mod = m.val / 127;
      return [...midiHeld(), ...pedal.notes].forEach((h) => SS.audio.liveVibrato(h.h, midi.mod));
    }
    if (m.type === 'cc' && (m.cc === 123 || m.cc === 120)) return midiAllOff(); // toutes les notes coupées
    if (m.type === 'bend') {
      midi.bend = m.bend;
      if (mode !== 'abs') return;
      const semis = midiSemis();
      midiHeld().forEach((held) => {
        SS.audio.liveBend(held.h, semis);
        if (P.canBend(S.recipe, S.cell.mu)) {
          held.bend = semis;
          held.top = Math.max(held.top, semis);
        }
      });
      const g = $('#phBendNow');
      if (g && P.canBend(S.recipe, S.cell.mu)) g.style.width = `${(Math.max(0, semis) / 6) * 100}%`;
    }
  }
  /** Touche tenue : son canal et sa note (deux claviers, ou deux canaux, peuvent tenir la même note). */
  const midiId = (m) => `midi:${m.ch}:${m.note}`;
  function midiOff(m) {
    if (liveKeys.has(midiId(m))) liftHeld(midiId(m));
    smpUp(midiId(m));
  }
  /** Après une note du clavier : point d'arrêt de l'historique (comme après un toucher). */
  function midiMark() {
    setTimeout(() => checkpoint(''), 0);
  }
  if (SS.midiIn) {
    SS.midiIn.onChange(midiShow);
    // accord déjà donné une autre fois : le clavier se rebranche sans rien demander
    if (store(MIDI_KEY) === '1') SS.midiIn.wasGranted().then((ok) => ok && SS.midiIn.start(onMidi).then(midiShow));
  }

  /* ---------- Jouer : des pads au doigt ---------- */
  const PADS = {
    bass: P.BASS_ROWS.map((v) => [String(v), P.rowName(v)]),
    keys: [['C', 'Accord'], ['c', 'Accord court'], ['B', 'Basse'], ['O', 'Octave']],
  };
  function jouerHtml(m) {
    const chord = curChord();
    const mb = m.kind === 'drums' ? midiBtnHtml() : '';
    const head = m.kind === 'drums' ? (mb ? `<div class="ph-chordrow"><div class="ph-chord"></div>${mb}</div>` : '') : `<div class="ph-chord">Accord : <b id="phChord">${esc(chord ? chord.name : '')}</b></div>`;
    const key = (snd) => (midiLive() && GM_KEY[snd] != null ? `<small class="ph-padkey">${esc(SS.noteNameFr(GM_KEY[snd]))}</small>` : ''); // touche du clavier MIDI
    if (m.kind === 'drums') return drumJouerHtml(m, head, key);
    return `${head}<div class="ph-pads ${m.kind}" style="--mc:${m.color}">${PADS[m.kind].map(([id, name, snd]) => `<button class="ph-pad" data-pad="${esc(id)}">${esc(name)}${key(snd)}</button>`).join('')}${countHtml()}</div>
      <div class="ph-row">${recBtns()}<button class="ph-more" data-act="clear">Effacer</button></div>`;
  }
  /* ---------- Batterie : 16 pads façon Circuit / MPC ----------
   * Force au doigt (hauteur du toucher sur le pad) ou fixe ; Répéter : un pad tenu se répète au tempo (roulements) ;
   * les pads s'éclairent quand la boucle les joue ; tenir Effacer puis toucher un pad efface cette pièce ; Sons : un kit
   * par pad (P.setPadKit). Un pad absent du kit (pointillé) sonne quand même, et entre dans le kit quand ● le pose. */
  const PAD_KEY = 'ss.phone.padforce';
  const REP_KEY = 'ss.phone.padrep';
  const padForce = () => (P.PAD_FORCES.some(([k]) => k === store(PAD_KEY)) ? store(PAD_KEY) : 'doigt');
  const padRep = () => {
    const v = +store(REP_KEY);
    return P.PAD_REPS.some(([k]) => k && Math.abs(k - v) < 1e-6) ? v : 0;
  };
  const LANE_NAME = Object.fromEntries(P.DRUM_LANES.map(([k, , n]) => [k, n]));
  function drumJouerHtml(m, head, key) {
    const r = S.recipe;
    const have = P.kitSounds(r, S.cell.mu);
    const pk = (r.mus[S.cell.mu] && r.mus[S.cell.mu].padKit) || {};
    const force = P.PAD_FORCES.find(([k]) => k === padForce());
    const rep = P.PAD_REPS.find(([k]) => Math.abs(k - padRep()) < 1e-6);
    const menu = S.padMenu === 'force' ? P.PAD_FORCES : S.padMenu === 'rep' ? P.PAD_REPS : null;
    const cur = S.padMenu === 'force' ? force[0] : rep[0];
    const seg = menu ? `<div class="ph-seg ph-padseg">${menu.map(([k, l]) => `<button data-act="padset" data-k="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>` : '';
    const tools = `<div class="ph-padtools"><button class="ph-padtool${force[0] !== 'doigt' ? ' set' : ''}${S.padMenu === 'force' ? ' open' : ''}" data-act="padmenu" data-k="force">Force <b>${force[1]}</b></button><button class="ph-padtool${rep[0] ? ' set' : ''}${S.padMenu === 'rep' ? ' open' : ''}" data-act="padmenu" data-k="rep">Répéter <b>${rep[1]}</b></button><button class="ph-padtool${S.padSons ? ' set open' : ''}" data-act="padsons" aria-pressed="${!!S.padSons}">Sons</button></div>`;
    const pads = P.PAD_GRID.map((k) => {
      const snd = P.sndOfLane(k);
      const kit = pk[snd] && SS.Band.KITS[pk[snd]];
      const sub = S.padSons ? `<small class="ph-padsnd">${esc(kit ? kit.label : 'Kit')}</small>` : '';
      return `<button class="ph-pad${have.has(snd) ? '' : ' miss'}${S.padSons ? ' pick' : ''}" data-pad="${k}"><i class="ph-glow"></i><i class="ph-lvl"></i><span class="t">${esc(LANE_NAME[k])}${sub}</span>${key(snd)}</button>`;
    }).join('');
    return `${lenHtml()}${mapHtml(drumHas(cellEdit()), { pick: false })}${head}${tools}${seg}<div class="ph-pads drums ph-drum16" style="--mc:${m.color}">${pads}${countHtml()}</div>
      <div class="ph-row">${recBtns()}<button class="ph-more" data-act="clear" id="phClear">Effacer</button></div>`;
  }
  /** Coups écrits de la partie (pour éclairer les pads avec la boucle), gardés jusqu'au prochain changement. */
  let glowPat = null;
  const glowOf = () => (glowPat = glowPat || cellEdit());
  function glowStep(i) {
    const e = glowOf();
    document.querySelectorAll('#phBody .ph-drum16 [data-pad]').forEach((b) => {
      const c = (e[b.dataset.pad] || '')[i % LS()];
      if (c && c !== '-') padFlash(b, c === 'x' ? 1 : c === 'o' ? 0.68 : 0.4, 0.45);
    });
  }
  /** Le pad s'éclaire, plus ou moins selon la force (k : part de la lumière, plus faible pour la boucle). */
  function padFlash(b, v, k = 1) {
    const g = b && b.querySelector('.ph-glow');
    if (!g) return;
    g.style.transition = 'none';
    g.style.opacity = String((0.25 + 0.75 * v) * k);
    requestAnimationFrame(() => {
      g.style.transition = '';
      g.style.opacity = '0';
    });
  }
  /** Piste d'un pad hors du kit (ou avant que la chanson ne le joue) : la pièce seule, sur la sortie générale. */
  const soloTracks = new Map();
  function soloTrack(snd, kit) {
    const key = `${snd}@${kit}`;
    if (!soloTracks.has(key)) {
      const proj = (play && play.proj) || S.padProj || P.build({ ...S.recipe, scenes: [S.cell.sc] });
      const t = SS.newTrack({ ...SS.Band.pieceOpts(kit, snd).opts, name: snd }, proj);
      delete t.id; // pas de tranche de console : le son passe par la sortie générale
      SS.audio.prepareTrack(t).catch(() => {});
      soloTracks.set(key, t);
    }
    return soloTracks.get(key);
  }
  /** Doigts posés sur les pads de batterie : { k, b, v, rep } par pointeur. */
  const held = new Map();
  function padTouch(e, b) {
    const k = b.dataset.pad;
    if (S.clrHeld) {
      // Effacer tenu : cette pièce seulement
      const ed = cellEdit();
      ed[k] = '-'.repeat(LS());
      saveEdit(ed);
      glowPat = null;
      S.clrUsed = true;
      b.classList.add('clr');
      setTimeout(() => b.classList.remove('clr'), 300);
      return;
    }
    if (S.padSons) return padSheet(P.sndOfLane(k));
    const rc = b.getBoundingClientRect();
    const v = P.padVel(padForce(), 1 - (e.clientY - rc.top) / Math.max(1, rc.height));
    const h = { k, b, v, rep: padRep() };
    held.set(e.pointerId, h);
    try {
      b.setPointerCapture(e.pointerId);
    } catch (err) {}
    hitPad(k, b, v); // le son avant l'éclairage du pad tenu
    b.classList.add('held');
    b.querySelector('.ph-lvl').style.height = `${Math.round(v * 100)}%`;
    if (h.rep) repStart(h);
  }
  /** Répéter : le pad tenu rejoue à chaque division du tempo, calée sur la scène qu'on entend (sinon sur le premier toucher). */
  function repStart(h) {
    const stepSec = 15 / S.recipe.tempo;
    const t0 = performance.now();
    const pos = () => {
      const st = heardStep();
      return st != null ? st : (performance.now() - t0) / 1000 / stepSec;
    };
    h.last = Math.floor(pos() / h.rep + 0.5); // le premier toucher compte pour la division la plus proche
    const tick = () => {
      if (h.stop) return;
      const n = Math.floor(pos() / h.rep + 1e-6);
      if (n !== h.last && pos() - n * h.rep < h.rep * 0.5) {
        h.last = n;
        hitPad(h.k, h.b, h.v);
      }
      h.timer = setTimeout(tick, 6);
    };
    tick();
  }
  function padMove(e) {
    const h = held.get(e.pointerId);
    if (!h || padForce() !== 'doigt') return;
    const rc = h.b.getBoundingClientRect();
    h.v = P.padVel('doigt', 1 - (e.clientY - rc.top) / Math.max(1, rc.height)); // glisser vers le haut : plus fort (roulement qui monte)
    h.b.querySelector('.ph-lvl').style.height = `${Math.round(h.v * 100)}%`;
  }
  function padUp(e) {
    const h = held.get(e.pointerId);
    if (!h) return;
    h.stop = true;
    clearTimeout(h.timer);
    h.b.classList.remove('held');
    held.delete(e.pointerId);
  }
  document.addEventListener('pointermove', padMove);
  document.addEventListener('pointerup', padUp);
  document.addEventListener('pointercancel', padUp);
  /** Feuille « Son du pad » : les kits qui ont cette pièce, ▶ pour écouter, toucher un nom le choisit pour ce pad seul. */
  function padSheet(snd) {
    const r = S.recipe;
    const mu = S.cell.mu;
    const name = LANE_NAME[P.laneOfSnd(snd)];
    const cur = P.padKitOf(r, mu, snd);
    const rows = P.padKits(r, mu, snd).map((o) => `<div class="ph-sndrow${o.kit === cur ? ' on' : ''}"><button class="ph-sndpl" data-act="padkitpv" data-s="${snd}" data-k="${esc(o.kit)}" aria-label="Écouter ${esc(o.label)}">▶</button><button class="ph-sndpk" data-act="padkit" data-s="${snd}" data-k="${esc(o.kit)}" aria-pressed="${o.kit === cur}"><span class="t">${esc(o.label)}</span>${o.mine ? '<small>Kit de la Batterie</small>' : ''}</button>${o.kit === cur ? '<b class="ok">✓</b>' : ''}</div>`).join('');
    let el = document.querySelector('.ph-padveil');
    if (!el) {
      closeSheet();
      el = document.createElement('div');
      el.className = 'ph-veil ph-padveil';
      el.addEventListener('click', (e) => e.target === el && closeSheet());
      document.body.appendChild(el);
    }
    const top = el.querySelector('.ph-snds') ? el.querySelector('.ph-snds').scrollTop : 0;
    el.innerHTML = `<div class="ph-sheet ph-sndsheet" role="dialog" aria-label="Son du pad ${esc(name)}"><div class="ph-sndhd"><h3>Son du pad ${esc(name)}</h3><button class="ph-sndx" data-act="sheetno" aria-label="Fermer">✕</button></div><div class="ph-snds">${rows}</div></div>`;
    el.querySelector('.ph-snds').scrollTop = top;
  }
  /** Pas de la scène qu'on entend (depuis son début, en boucle), ou null si rien ne joue. */
  function heardStep() {
    if (!play || play.id !== DRAFT || play.calc != null) return null;
    const ps = play.live ? null : player().pos();
    const st = play.live ? (SS.audio.isPlaying() ? SS.audio.stepAt(SS.audio.heardTime()) : null) : ps && ps.step;
    if (st == null && !play.live && play.scene) return beforeOne() <= 0.5 ? 0 : null; // juste avant le 1 du décompte : posé sur le 1
    if (st == null || !play.proj) return null;
    const sc = play.proj.scenes.find((x) => x.id === play.scene);
    const len = (sc ? sc.bars : 4) * P.STEPS;
    return ((st % len) + len) % len;
  }
  /** Pas qui restent avant d'entendre le pas 0 de la scène (décompte), Infinity si rien n'est prévu. */
  function beforeOne() {
    const c = play && play.id === DRAFT && !play.live ? player().clock() : null;
    if (!c || !(c.step > 0)) return Infinity;
    const left = (c.when - (player().ctx.currentTime - c.lat)) / c.step;
    return left > 0 ? left : Infinity;
  }
  /** Chiffre du décompte entendu (1, 2, 3, 4 ; en ternaire, le temps de la croche), « · » pendant le calcul. */
  function countNow() {
    const left = beforeOne();
    if (left === Infinity) return '·';
    const pt = SS.phoneClick.pattern(P.meterOf(S.recipe));
    const k = pt.ticks - Math.ceil(left / pt.every); // tic entendu : 0 … ticks-1
    return k < 0 ? '·' : SS.phoneClick.countLabel(P.meterOf(S.recipe), k);
  }
  /** Décompte : chiffre sur les pads et dans ●, Clic éclairé à chaque tic ; au 1, la prise commence. */
  let clicFlash = -1;
  function countTick() {
    const btn = $('#phClic');
    const c = play && play.id === DRAFT && !play.live && play.scene ? player().clock() : null;
    if (btn && c && c.step > 0) {
      const pt = SS.phoneClick.pattern(P.meterOf(S.recipe));
      const pos = (player().ctx.currentTime - c.lat - c.when) / (c.step * pt.every); // tics depuis le 1
      const k = Math.floor(pos);
      const lit = pos - k < 0.35 && (S.counting ? pos >= -pt.ticks && pos < 0 : S.clic && S.tab === 'jouer');
      if (lit !== btn.classList.contains('beat') || (lit && k !== clicFlash)) {
        btn.classList.toggle('beat', lit);
        btn.classList.toggle('one', lit && ((k % pt.ticks) + pt.ticks) % pt.ticks === 0);
        clicFlash = k;
      }
    }
    if (!S.counting) return;
    if (c && beforeOne() === Infinity) {
      S.counting = false; // le 1 : la prise commence
      renderPlayer();
      return renderPart();
    }
    const n = countNow();
    if ($('#phCountN') && $('#phCountN').textContent !== n) $('#phCountN').textContent = n;
    if ($('#phRec') && $('#phRec').textContent !== n) $('#phRec').textContent = n;
  }
  /** Accord en cours : celui qu'on entend, sinon le premier de la scène. */
  function curChord() {
    const st = heardStep();
    return P.chordAt(S.recipe, S.cell.sc, st == null ? 0 : Math.floor(st));
  }
  /** Chanson qui donne le son des pads : celle qu'on écoute, sinon une construite pour l'occasion (sons préchargés). */
  function padTracks() {
    let proj = play && play.id === DRAFT && play.proj;
    if (!proj) {
      if (!S.padProj) {
        S.padProj = P.build({ ...S.recipe, scenes: [S.cell.sc] });
        // sons chargés, tranches créées et coups de batterie directs calculés d'avance : rien à construire sous le doigt
        if (S.padProj) S.padProj.tracks.forEach((t) => SS.audio.prepareTrack(t).then(() => SS.audio.warmDirect(t)).catch(() => {}));
        quietLater();
      }
      proj = S.padProj;
    }
    return proj ? proj.tracks : [];
  }
  const DRUM_SND = Object.fromEntries(P.DRUM_LANES.map(([k, snd]) => [k, snd]));
  /** Fait entendre un pad : un coup de batterie, une note de basse ou un accord du clavier sur l'accord du pas. */
  function previewPad(id, step = null, vel = null) {
    const { sc } = S.cell;
    const mu = P.kindOf(S.cell.mu);
    const tracks = padTracks();
    SS.audio.ensureCtx(); // réveille le moteur s'il était en veille
    quietLater();
    if (mu === 'drums') {
      const snd = DRUM_SND[id];
      const kit = P.padKitOf(S.recipe, S.cell.mu, snd);
      // la piste de la chanson, si elle joue déjà ce son ; sinon la pièce seule (pad hors du kit, son de pad tout juste changé)
      const own = S.recipe.mus[S.cell.mu].son === 'pc' && tracks.find((x) => x.type === 'drum' && x.sound === snd); // batterie de l'ordinateur
      const t = own || tracks.find((x) => x.type === 'drum' && x.band && x.band.key === 'drums:' + snd && SS.Band.pieceOpts(kit, snd).opts.bank === x.bank && SS.Band.pieceOpts(kit, snd).opts.machine === x.machine) || soloTrack(snd, kit);
      return SS.audio.liveNoteOn(t, null, vel == null ? 0.9 : vel); // la force du doigt ou de la touche MIDI
    }
    const chord = step == null ? curChord() : P.chordAt(S.recipe, sc, step);
    if (!chord) return;
    const t = tracks.find((x) => x.band && x.band.key === mu && P.playerOfTrack(x) === S.cell.mu) || tracks.find((x) => x.type !== 'drum' && P.playerOfTrack(x) === S.cell.mu); // Clavier 2 : sa propre piste
    if (!t) return;
    if (mu === 'bass') return SS.audio.preview(t, 36 + chord.rootPc + P.rowSemis(typeof id === 'string' && /^-?\d+$/.test(id) ? +id : id, chord), 0.4, { now: true });
    const third = P.rowSemis('t', chord);
    const root = chord.rootPc;
    const notes = id === 'B' ? [48 + root] : id === 'O' ? [36 + root, 48 + root] : [60 + root, 60 + root + third, 60 + root + 7].map((n) => (n > 72 ? n - 12 : n));
    return SS.audio.preview(t, notes, id === 'c' ? 0.18 : 0.7, { now: true });
  }
  /**
   * Le moteur complet (pads) se met en veille 4 s après le dernier pad, hors de Jouer : il ne calcule plus rien pendant
   * l'écoute. Dans Jouer (ou clavier MIDI branché), il reste éveillé : réveillé par une touche, il ne rend le son
   * qu'après avoir rouvert la sortie du téléphone (jusqu'à une seconde sur Android).
   */
  let quietTimer = null;
  function quietLater() {
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => {
      if (play && play.live) return; // lecture en direct : c'est lui qui joue
      if (SS.phoneWheel && SS.phoneWheel.isOpen()) return; // Rhythm Wheel : lecture en direct
      if (SS.phoneLooper && SS.phoneLooper.isOpen()) return; // Looper : on y joue en direct, le moteur reste éveillé
      if (liveKeys.size || (view() === 'partie' && (S.tab === 'jouer' || midiLive()))) return quietLater(); // on joue : le moteur reste éveillé
      const c = SS.audio.ensureCtx();
      if (c.state === 'running') c.suspend();
    }, 4000);
  }
  /** Pad touché : il sonne, et avec ● il est posé sur le pas le plus proche de ce qu'on entend. */
  function hitPad(id, el, vel = null) {
    const drums = P.kindOf(S.cell.mu) === 'drums';
    previewPad(id, null, vel); // le son d'abord, l'éclairage du pad ensuite
    if (el && drums && el.querySelector('.ph-glow')) padFlash(el, vel == null ? 0.9 : vel);
    else if (el) {
      el.classList.add('hit');
      setTimeout(() => el.classList.remove('hit'), 120);
    }
    const st = heardStep();
    if (st == null) return;
    const i = Math.round(st) % (drums ? LS() : P.STEPS);
    if (!S.rec) return catchPush(i, (k) => padWrite(id, k, vel)); // sans ● : gardé pour Rattraper
    padWrite(id, i, vel);
    S.recDirty = true;
  }
  /** Écrit le coup du pad id au pas i (Batterie, Basse, Clavier). */
  function padWrite(id, i, vel = null) {
    const mu = P.kindOf(S.cell.mu);
    const e = cellEdit();
    if (mu === 'drums') {
      const lane = e[id] || '-'.repeat(LS());
      const c = vel == null ? 'x' : P.padLevel(vel);
      const was = lane[i];
      e[id] = lane.slice(0, i) + (was && was !== '-' && '.ox'.indexOf(was) > '.ox'.indexOf(c) ? was : c) + lane.slice(i + 1); // deux coups sur le même pas : le plus fort reste
      if (P.addPiece(S.recipe, S.cell.mu, DRUM_SND[id])) document.querySelectorAll(`[data-pad="${id}"].miss`).forEach((b) => b.classList.remove('miss')); // le pad entre dans le kit
      glowPat = null;
    }
    const v = mu === 'drums' ? e : mu === 'bass' ? P.toggleBass(e, i, /^-?\d+$/.test(id) ? +id : id, { keep: true }) : P.keysPat(P.toggleKeys(e, i, P.isLH(id) ? 'lh' : 'rh', { tok: id, keep: true }));
    saveEdit(v, { relaunch: false });
  }
  document.addEventListener('pointerdown', (e) => {
    const clr = e.target.closest('#phClear');
    if (clr && $('#phBody .ph-drum16')) {
      S.clrHeld = true; // Effacer tenu : toucher un pad n'efface que lui
      S.clrUsed = false;
      clr.classList.add('held');
      return;
    }
    const b = e.target.closest('[data-pad]');
    if (!b || view() !== 'partie') return;
    e.preventDefault();
    if (b.closest('.ph-drum16')) return padTouch(e, b);
    hitPad(b.dataset.pad, b);
  });
  const clrUp = (e) => {
    if (!S.clrHeld || (e.target.closest && e.target.closest('[data-pad]'))) return;
    S.clrHeld = false;
    document.querySelectorAll('#phClear.held').forEach((x) => x.classList.remove('held'));
  };
  document.addEventListener('pointerup', clrUp);
  document.addEventListener('pointercancel', clrUp);

  /** Le pas qu'on entend s'éclaire (écran Pas) ; l'accord en cours s'affiche (écran Jouer). */
  let nowRaf = 0;
  function nowLoop() {
    cancelAnimationFrame(nowRaf);
    const on = () => (view() === 'partie' && S.tab !== 'motifs') || view() === 'accords';
    if (!on()) return;
    let last = -1;
    let lastChord = '';
    let lastChordStep = -2;
    const tick = () => {
      if (!on()) return;
      countTick();
      const st = heardStep();
      if (view() === 'accords') {
        const lens = P.chordGrid(S.recipe, S.chSc).map((c) => c.len);
        let k = -1;
        if (st != null) {
          // accord entendu : la grille se répète, chaque case dure sa longueur
          const pos = (st / P.STEPS) % P.gridBars(lens);
          let acc = 0;
          k = lens.findIndex((l) => (acc += l) > pos);
        }
        if (k !== last) {
          document.querySelectorAll('#phBody [data-slot].now').forEach((x) => x.classList.remove('now'));
          if (k >= 0) document.querySelectorAll(`#phBody [data-slot="${k}"]`).forEach((x) => x.classList.add('now'));
          last = k;
        }
        nowRaf = requestAnimationFrame(tick);
        return;
      }
      const i = st == null ? -1 : Math.floor(st) % LS();
      if (i >= 0 && S.follow && S.tab === 'pas' && pgOf(i) !== S.page) {
        S.page = pgOf(i); // l'écran suit la lecture, de moitié en moitié et de mesure en mesure
        return renderPart();
      }
      if (i !== last && i >= 0 && S.tab === 'jouer' && $('#phBody .ph-drum16')) glowStep(i);
      if (i !== last) {
        document.querySelectorAll('#phBody [data-col].now, #phBody [data-half].play').forEach((x) => x.classList.remove('now', 'play'));
        if (i >= 0) document.querySelectorAll(`#phBody [data-col="${i}"]`).forEach((x) => x.classList.add('now'));
        if (i >= 0) document.querySelectorAll(`#phBody [data-half="${pgOf(i)}"]`).forEach((x) => x.classList.add('play'));
        last = i;
      }
      const ch = i !== lastChordStep && $('#phChord'); // l'accord ne change qu'avec le pas : pas de calcul à chaque image
      lastChordStep = i;
      if (ch) {
        const c = curChord();
        const n = c ? c.name : '';
        if (n !== lastChord) ch.textContent = lastChord = n;
      }
      nowRaf = requestAnimationFrame(tick);
    };
    nowRaf = requestAnimationFrame(tick);
  }

  /* ---------- Sampler : Boucle | Tranches, pads d'effets ou de tranches, Pas, jeu en direct ----------
   * Dans Jouer, la scène qui tourne est calculée sans le Sampler (play.noSmp) : sa boucle est jouée en direct par
   * js/sampler.js dans le contexte du lecteur, au pas près de l'horloge de l'écoute, pour que les pads d'effets la
   * changent tant qu'on les tient. Notes écrites : effets 0–7 (Boucle) ou tranches 36… (Tranches), une par pas. */
  const smpJouer = () => view() === 'partie' && S.tab === 'jouer' && !!S.cell && P.kindOf(S.cell.mu) === 'sampler' && P.smpMode(S.recipe) !== 'instrument';
  /** Sampler en Instrument : joué en notes au clavier de pads (Pas, Jouer, clavier MIDI), comme le Clavier. */
  const smpInst = (mu = S.cell && S.cell.mu) => !!mu && P.kindOf(mu) === 'sampler' && P.smpMode(S.recipe) === 'instrument';
  const SMP_PADS = 16; // Tranches : toujours une banque de 16 pads
  /** Pads du Sampler : [note, nom] (les 8 effets, ou une tranche par pad). */
  function smpPads() {
    if (P.smpMode(S.recipe) === 'tranches') {
      const st = P.smpSettings(S.recipe);
      const S1 = { ...st, info: SS.sampler.findSound(st.src) };
      const n = P.smpSlices(S.recipe);
      return Array.from({ length: Math.max(SMP_PADS, n) }, (_, i) => [36 + i, (i < n && SS.samplerKit && SS.samplerKit.padName(S1, i)) || String(i + 1), i >= n]);
    }
    return SS.sampler.FX.map((f, i) => [i, f.label]);
  }
  /** Boucle | Tranches | Instrument, et la tonalité de la boucle face à la chanson (transposée ou d'origine) ou, en Instrument, la note du son. */
  function smpHeadHtml() {
    const r = S.recipe;
    const mode = P.smpMode(r);
    const seg = `<div class="ph-seg ph-smpmode">${[['boucle', 'Boucle'], ['tranches', 'Tranches'], ['instrument', 'Instrument']].map(([id, l]) => `<button data-act="smpmode" data-m="${id}" class="${mode === id ? 'on' : ''}" aria-pressed="${mode === id}">${l}</button>`).join('')}</div>`;
    if (mode === 'instrument') {
      const root = P.smpRoot(r);
      return `${seg}${trimRowHtml()}<div class="ph-smpkey ph-smproot"><span id="phSmpRoot">Note du son</span><span class="ph-smpstep"><button data-act="smproot" data-d="-1" aria-label="Un demi-ton plus bas"${root > SS.sampler.ROOT_MIN ? '' : ' disabled'}>‹</button><b>${esc(SS.noteNameFr(root))}</b><button data-act="smproot" data-d="1" aria-label="Un demi-ton plus haut"${root < SS.sampler.ROOT_MAX ? '' : ' disabled'}>›</button></span></div>`;
    }
    const k = P.smpKey(r);
    const orig = !!(r.mus.sampler && r.mus.sampler.orig);
    const sign = (n) => (n > 0 ? `+${n}` : `−${-n}`);
    const key = k.known && !k.ok ? `<div class="ph-smpkey"><span id="phSmpKey">${orig ? `Tonalité d’origine : <b>${esc(k.tonalite)}</b>` : `Transposée ${sign(k.played)} : <b>${esc(k.now)}</b>`}</span><button data-act="smporig" aria-pressed="${orig}">${orig ? 'Transposer' : 'Garder l’original'}</button></div>` : '';
    const cutB = mode === 'tranches' ? `<div class="ph-smpcut"><button data-act="smpcut">✂ Au doigt</button><span>${P.smpSlices(r)} tranches${r.mus.sampler && r.mus.sampler.cut ? ' au doigt' : ''}</span></div>` : '';
    return seg + trimRowHtml() + key + cutB;
  }
  function smpJouerHtml(m) {
    const tr = P.smpMode(S.recipe) === 'tranches';
    const pads = smpPads().map(([n, l, off]) => `<button class="ph-pad${off ? ' off' : ''}" data-smp="${n}" aria-label="${tr ? `Tranche ${esc(l)}` : esc(l)}"${off ? ' disabled' : ''}>${esc(l)}</button>`).join('');
    return `${smpHeadHtml()}${lenHtml()}${mapHtml(absHas(absNow()), { pick: false })}<div class="ph-pads ph-smppads ${tr ? 'tr' : 'fx'}" style="--mc:${m.color}">${pads}${countHtml()}</div>
      <div class="ph-row">${recBtns()}<button class="ph-more ph-clear" data-act="clear">Effacer</button></div>`;
  }
  /** Nom court d'une note du Sampler (effet ou tranche). */
  const smpName = (n) => (n < 8 ? SS.sampler.FX[n].label : `T${n - 35}`);
  function smpPasHtml(m) {
    const pads = smpPads();
    if (!pads.some(([n, , off]) => n === S.smpPad && !off)) S.smpPad = pads[0][0];
    const list = absNow();
    const from = pgFrom(S.page);
    const cols = Array.from({ length: pgLen(S.page) }, (_, k) => from + k);
    const head = cols.map((i) => `<span class="ph-pash${beatCls(i)}" data-col="${i}">${markOf(i).lab || '·'}</span>`).join('');
    const sel = pads.map(([n, l, off]) => `<button class="ph-smpsel${n === S.smpPad ? ' on' : ''}" data-act="smppad" data-n="${n}" aria-pressed="${n === S.smpPad}"${off ? ' disabled' : ''}>${esc(l)}</button>`).join('');
    const cells = cols.map((i) => {
      const x = list.find((y) => i >= y[0] && i < y[0] + y[1]);
      const mine = !!x && x[2] === S.smpPad;
      const c = !x ? '' : (x[0] === i ? 'on' : 'hold') + (mine ? '' : ' other');
      const txt = x && x[0] === i && !mine ? smpName(x[2]) : '';
      return `<button class="ph-pc ${c}${beatCls(i)}" data-act="smppas" data-i="${i}" data-col="${i}" aria-label="Pas ${i + 1}${x ? ` : ${esc(smpName(x[2]))}` : ''}">${esc(txt)}</button>`;
    }).join('');
    const edited = !!P.editOf(S.recipe, m.id, S.cell.sc);
    return `${smpHeadHtml()}${lenHtml()}${mapHtml(absHas(list))}<div class="ph-smpsels ${P.smpMode(S.recipe) === 'tranches' ? 'tr' : 'fx'}">${sel}</div>
      <div class="ph-pas" style="--mc:${m.color};--pg:${PG()}"><span></span>${head}${pgPad()}<span class="ph-pasl">${esc(smpName(S.smpPad))}</span>${cells}</div>
      <div class="ph-row"><button class="ph-more" data-act="clear">Effacer</button>${edited ? '<button class="ph-more" data-act="reset">Revenir au jeu</button>' : ''}</div>`;
  }
  /** Pose la note n au pas st pour len pas : ce qui commence dedans s'en va, la note d'avant s'arrête là. */
  function smpPut(list, st, len, n) {
    const W = LS();
    const L = Math.max(1, Math.min(len, W - st));
    const out = list.filter((x) => x[0] < st || x[0] >= st + L).map((x) => (x[0] < st && x[0] + x[1] > st ? [x[0], st - x[0], x[2], x[3]] : x));
    return [...out, [st, L, n, 0.9]].sort((a, b) => a[0] - b[0]);
  }
  /** Écran Pas : le pad choisi est posé (ou retiré) sur le pas touché ; un effet dure jusqu'à la note suivante, un temps au plus. */
  function smpTapPas(i) {
    const list = absNow();
    const at = list.find((y) => y[0] === i);
    if (at && at[2] === S.smpPad) return saveAbs(list.filter((y) => y !== at));
    const next = list.filter((y) => y[0] > i).reduce((a, y) => Math.min(a, y[0]), LS());
    const len = S.smpPad < 8 ? Math.min(Math.max(1, PG() / 2), next - i) : 1;
    saveAbs(smpPut(list, i, len, S.smpPad));
    if (S.smpPad >= 36) smpHit(S.smpPad);
  }
  /** Sortie du jeu en direct dans le contexte du lecteur : volume de la piste, Filtre DJ de la scène. */
  const live = { k: null, when: null, proj: null, g: null, lp: null, hp: null, ctx: null, fx: null };
  function smpOut(ctx, t) {
    if (live.ctx !== ctx) {
      live.ctx = ctx;
      live.g = ctx.createGain();
      live.lp = ctx.createBiquadFilter();
      live.hp = ctx.createBiquadFilter();
      live.lp.type = 'lowpass';
      live.hp.type = 'highpass';
      live.lp.frequency.value = 20000;
      live.hp.frequency.value = 10;
      live.g.connect(live.lp).connect(live.hp).connect(ctx.destination);
    }
    const id = P.playerOfTrack(t);
    const off = !!id && (S.mix.mute.includes(id) || (S.mix.solo.length > 0 && !S.mix.solo.includes(id)));
    live.g.gain.value = off ? 0 : Math.min(1.5, t.volume ?? 0.8) * P.dbGain(P.mixerOf(S.recipe, 'sampler').db);
    return live.g;
  }
  /** Piste du Sampler qui sonne : celle de la scène en boucle, sinon celle des pads (sons chargés dans le lecteur). */
  function smpTrack() {
    const proj = play && play.id === DRAFT && play.proj ? play.proj : null;
    const t = (proj ? proj.tracks : padTracks()).find((x) => x.family === 'sampler');
    if (t && live.prep !== t) {
      live.prep = t;
      SS.sampler.prepare(player().ctx, t);
    }
    return t || null;
  }
  /** Un pad de tranche tout de suite. */
  function smpHit(n) {
    const t = smpTrack();
    if (!t) return;
    const ctx = player().ctx;
    player().resume();
    SS.sampler.note(ctx, t, ctx.currentTime, 0.5, smpOut(ctx, t), n, 0.9);
  }
  let smpTimer = null;
  /** Jouer du Sampler ouvert ou fermé : la scène en boucle est recalculée avec ou sans lui, le jeu en direct suit. */
  function smpSync() {
    const want = smpJouer();
    if (want && !smpTimer) smpTimer = setInterval(smpTick, 25);
    if (!want && smpTimer) {
      clearInterval(smpTimer);
      smpTimer = null;
      live.k = null;
      SS.sampler.stopAll();
    }
    if (want) smpTrack(); // la boucle se charge dans le lecteur
    if (play && play.id === DRAFT && play.scene && !play.passage && !play.live && !!play.noSmp !== want && !S.counting) playDraft(play.sec);
  }
  /** Programme les pas du Sampler à venir (150 ms d'avance) sur l'horloge de l'écoute. */
  function smpTick() {
    if (!smpJouer()) return smpSync();
    const c = play && play.id === DRAFT && !play.live && play.scene && play.noSmp && play.proj ? player().clock() : null;
    if (!c || !(c.step > 0)) {
      if (live.k != null) (live.k = null), SS.sampler.stopAll();
      return;
    }
    const ctx = player().ctx;
    const proj = play.proj;
    const t = proj.tracks.find((x) => x.family === 'sampler');
    const sc = proj.scenes.find((x) => x.id === play.scene);
    if (!t || !sc) return;
    smpTrack();
    if (live.proj !== proj || live.when !== c.when || live.k == null) {
      live.proj = proj;
      live.when = c.when;
      live.k = Math.max(0, Math.ceil((ctx.currentTime - c.when) / c.step));
    }
    const d = sc.data[t.id] || {};
    t.events = d.events || [];
    const len = Math.max(1, (sc.bars || 1) * P.STEPS);
    const tr = SS.sampler.modeOf(t) === 'tranches';
    const out = smpOut(ctx, t);
    if (SS.sampler.fxHeld(t.id) !== live.fx) SS.sampler.fxHold(t.id, live.fx);
    for (let time = c.when + live.k * c.step; time < ctx.currentTime + 0.15; time = c.when + ++live.k * c.step) {
      if (time < ctx.currentTime - 0.005) continue;
      const pos = live.k % len;
      const v = d.auto && d.auto.filter ? SS.autoValue(d.auto.filter, pos, len) || 0 : 0;
      const f = SS.autoFilterHz(v);
      live.lp.frequency.setValueAtTime(Math.min(ctx.sampleRate / 2 - 100, f.lp), time);
      live.hp.frequency.setValueAtTime(f.hp, time);
      if (tr) t.events.filter((e) => e.step === pos).forEach((e) => SS.sampler.note(ctx, t, time, e.len * c.step, out, e.notes[0], e.vel ?? 0.9));
      else SS.sampler.step({ ctx, project: proj, track: t, pos, time, sd: c.step, dest: out, at: pos, rec: false });
    }
  }
  /** Pads du Sampler : un effet tenu tant que le doigt reste posé (la scène se lance s'il le faut), une tranche tout de suite. */
  const smpHeld = new Map(); // doigt → { n, el, st }
  function smpDown(n, el, key) {
    if (el) el.classList.add('hit');
    const st0 = heardStep();
    const st = st0 == null ? null : Math.round(st0) % LS();
    smpHeld.set(key, { n, el, st });
    if (n < 8) {
      live.fx = SS.sampler.FX[n].id;
      const t = smpTrack();
      if (t) SS.sampler.fxHold(t.id, live.fx);
      if (!(play && play.id === DRAFT && play.scene)) playDraft(S.cell.sc);
      return;
    }
    smpHit(n);
    if (st != null) smpWrite(st, 1, n);
  }
  function smpUp(key) {
    const h = smpHeld.get(key);
    if (!h) return;
    smpHeld.delete(key);
    if (h.el) h.el.classList.remove('hit');
    if (h.n >= 8) return;
    const other = [...smpHeld.values()].reverse().find((x) => x.n < 8);
    live.fx = other ? SS.sampler.FX[other.n].id : null;
    const t = smpTrack();
    if (t) SS.sampler.fxHold(t.id, live.fx);
    const now = heardStep();
    if (h.st == null || now == null) return;
    const W = LS();
    smpWrite(h.st, Math.max(1, Math.round((((now - h.st) % W) + W) % W)), h.n);
  }
  /** Note jouée au doigt : posée tout de suite avec ●, gardée pour Rattraper sinon. */
  function smpWrite(st, len, n) {
    const fn = (s) => saveAbs(smpPut(absNow(), s, len, n), { relaunch: false });
    if (S.rec) {
      fn(st);
      S.recDirty = true;
    } else catchPush(st, fn);
  }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-smp]');
    if (!b || view() !== 'partie') return;
    e.preventDefault();
    try {
      b.setPointerCapture(e.pointerId);
    } catch (err) {
      /* pas de capture */
    }
    smpDown(+b.dataset.smp, b, e.pointerId);
  });
  document.addEventListener('pointerup', (e) => smpUp(e.pointerId));
  document.addEventListener('pointercancel', (e) => smpUp(e.pointerId));

  /* ---------- Rattraper : ce qu'on vient de jouer sans ● ----------
   * Dans Jouer, pendant que la scène tourne, chaque note jouée est retenue (25 s au plus) avec le pas où elle tombe.
   * Rattraper pose celles du dernier tour (une longueur de piste avant la dernière note), comme si ● avait été touché. */
  const CATCH_MS = 25000;
  const catchKey = () => (S.cell ? `${S.cell.mu}|${S.cell.sc}` : '');
  function catchPush(st, fn) {
    if (!(play && play.id === DRAFT && play.scene && !S.counting)) return;
    const k = catchKey();
    const now = Date.now();
    S.catch = S.catch.filter((x) => x.k === k && now - x.at < CATCH_MS);
    S.catch.push({ k, st, at: now, fn });
    catchShow();
  }
  /** Notes du dernier tour : une longueur de piste avant la dernière note jouée. */
  function catchList() {
    const k = catchKey();
    const list = S.catch.filter((x) => x.k === k && Date.now() - x.at < CATCH_MS);
    if (!list.length) return [];
    const c = play && play.id === DRAFT ? player().clock() : null;
    const stepMs = (c && c.step > 0 ? c.step : 15 / S.recipe.tempo) * 1000;
    const end = list[list.length - 1].at;
    return list.filter((x) => x.at > end - LS() * stepMs + stepMs / 2);
  }
  function catchShow() {
    const b = $('#phCatch');
    if (!b) return;
    const on = !S.rec && catchList().length > 0;
    b.disabled = !on;
    b.classList.toggle('on', on);
  }
  function catchDo() {
    const list = catchList();
    if (!list.length) return;
    S.catch = [];
    list.forEach((x) => x.fn(x.st));
    toast(`Rattrapé : ${list.length} note${list.length > 1 ? 's' : ''} posée${list.length > 1 ? 's' : ''}`, 'undo');
    renderPart();
    if (play && play.id === DRAFT) playDraft(S.cell.sc); // la boucle reprend avec ce qui a été rattrapé
  }

  /* ---------- Micro : un son pris au micro, rangé dans Mes sons (Sampler) ----------
   * Libre : jusqu'à ■. En mesures : une mesure de décompte au clic, puis 1, 2 ou 4 mesures au tempo de la chanson,
   * coupées au temps près ; le son garde ses mesures et son tempo (la boucle tombe juste). */
  const MIC_BARS = [[0, 'Libre'], [1, '1 mes.'], [2, '2 mes.'], [4, '4 mes.']];
  const mic = { bars: 2, h: null, phase: 'idle', res: null, timer: null, msg: '', loop: true, raf: 0 };
  function micSheet() {
    stopSndPreview();
    closeSheet();
    S.snd = null;
    mic.phase = 'idle';
    mic.res = null;
    mic.msg = '';
    const el = document.createElement('div');
    el.className = 'ph-veil ph-micveil';
    el.addEventListener('click', (e) => e.target === el && micClose());
    document.body.appendChild(el);
    micRender();
  }
  function micRender() {
    const el = document.querySelector('.ph-micveil');
    if (!el) return;
    const busy = mic.phase === 'count' || mic.phase === 'rec' || mic.phase === 'save';
    const chips = MIC_BARS.map(([n, l]) => `<button class="ph-chip${mic.bars === n ? ' on' : ''}" data-act="micbars" data-n="${n}"${busy ? ' disabled' : ''}>${l}</button>`).join('');
    const big = mic.phase === 'idle' || mic.phase === 'done' ? '●' : mic.phase === 'save' ? '…' : '■';
    const on = !!mic.raf;
    const take = mic.phase === 'done' && mic.res
      ? `<div class="ph-mictake${on ? ' go' : ''}"><button class="ph-micpl" data-act="micplay" aria-label="${on ? 'Arrêter l’écoute' : 'Écouter la prise'}">${on ? '■' : '▶'}</button><div class="ph-micwave"><canvas></canvas><span class="ph-michead"></span></div><button class="ph-micloop${mic.loop ? ' on' : ''}" data-act="micloop" aria-pressed="${mic.loop}" aria-label="En boucle">🔁</button><button class="ph-micloop ph-mictrim" data-act="mictrim" aria-label="Rogner">✂</button></div>`
      : '';
    el.innerHTML = `<div class="ph-sheet ph-micsheet" role="dialog" aria-label="Enregistrer au micro"><div class="ph-sndhd"><h3>Enregistrer au micro</h3><span class="ph-micq"></span><button class="ph-sndx" data-act="micclose" aria-label="Fermer">✕</button></div>
      <div class="ph-chips">${chips}</div>
      <button class="ph-micbtn${busy ? ' on' : ''}" data-act="micgo" aria-label="${busy ? 'Arrêter' : 'Enregistrer'}"${mic.phase === 'save' ? ' disabled' : ''}>${big}</button>
      <div class="ph-micst" id="phMicSt">${esc(mic.msg)}</div>
      ${take}<div class="ph-row"><button class="ph-more" data-act="micagain"${mic.phase === 'done' ? '' : ' disabled'}>Recommencer</button><button class="ph-next" data-act="micok"${mic.phase === 'done' ? '' : ' disabled'}>Garder</button></div></div>`;
    el.querySelector('.ph-micq').appendChild(SS.helpTip('En mesures : une mesure de clic pour se préparer, puis le téléphone enregistre le nombre de mesures choisi au tempo de la chanson, et coupe juste. Libre : jusqu’à ce qu’on touche ■. ▶ réécoute la prise avant de la garder (🔁 : en boucle, pour entendre si elle tombe juste). « Garder » le range dans Mes sons et le donne au Sampler. Le son reste dans ce navigateur : pour l’envoyer avec la chanson, coche « Joindre mes sons » en exportant.', 'Micro'));
    if (take) micWave(el.querySelector('.ph-micwave'));
  }
  /** Forme d'onde de la prise, avec un trait fin à chaque mesure. */
  async function micWave(box) {
    const res = mic.res;
    const ctx = SS.audio.ensureCtx();
    if (!(await SS.sampler.loadRaw(ctx, res.src)) || mic.res !== res || !box.isConnected) return;
    const cv = box.querySelector('canvas');
    const w = box.clientWidth, h = box.clientHeight, dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    const n = Math.max(16, Math.floor(w / 3));
    const pk = SS.sampler.peaks(ctx, { src: res.src }, n);
    if (!pk) return;
    const g = cv.getContext('2d');
    const css = getComputedStyle(box);
    g.scale(dpr, dpr);
    g.fillStyle = css.getPropertyValue('--c-line').trim() || 'gray';
    for (let b = 1; b < (mic.resBars || 0); b++) g.fillRect(Math.round((b * w) / mic.resBars), 0, 1, h);
    g.fillStyle = css.getPropertyValue('--c-text-2').trim() || 'silver';
    const top = Math.max(1e-3, ...pk);
    pk.forEach((v, i) => {
      const y = Math.max(1, (v / top) * (h - 4));
      g.fillRect((i * w) / n, (h - y) / 2, Math.max(1, w / n - 1), y);
    });
  }
  /** ▶ / ■ de la prise : en boucle si 🔁, le curseur suit. */
  async function micListen() {
    if (mic.raf) return micListenStop();
    const res = mic.res;
    if (!res) return;
    stopSndPreview();
    const me = {};
    mic.play = me;
    mic.raf = -1; // en cours (le son se charge)
    micRender();
    const ok = await SS.sampler.listen(res.src, { loop: mic.loop, onEnd: () => mic.play === me && micListenStop() });
    if (mic.play !== me) return void (ok && SS.sampler.stopListen());
    if (!ok) return micListenStop();
    const tick = () => {
      const at = SS.sampler.listenAt();
      const hd = document.querySelector('.ph-michead');
      if (at == null || mic.play !== me) return;
      if (hd) (hd.style.left = `${at * 100}%`), (hd.style.display = 'block');
      mic.raf = requestAnimationFrame(tick);
    };
    mic.raf = requestAnimationFrame(tick);
  }
  function micListenStop() {
    const was = mic.raf;
    if (was > 0) cancelAnimationFrame(was);
    mic.raf = 0;
    mic.play = null;
    SS.sampler.stopListen();
    if (was) micRender();
  }
  const micSay = (txt) => {
    mic.msg = txt;
    if ($('#phMicSt')) $('#phMicSt').textContent = txt;
  };
  /** Un tic du décompte (sortie directe du lecteur). */
  function micTick(ctx, at, accent) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = accent ? 1760 : 1175;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(accent ? 0.35 : 0.22, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    o.connect(g).connect(ctx.destination);
    o.start(at);
    o.stop(at + 0.06);
    o.onended = () => g.disconnect();
  }
  async function micGo() {
    micListenStop();
    if (mic.phase === 'count' || mic.phase === 'rec') return micStop();
    if (mic.res) SS.sampler.forget(mic.res.src.key); // une prise pas gardée s'en va
    mic.res = null;
    stopPlay();
    const ctx = player().ctx;
    player().resume();
    try {
      mic.h = await SS.sampler.micStart({ clock: () => ctx.currentTime });
    } catch (e) {
      mic.phase = 'idle';
      micRender();
      return micSay('Micro refusé ou absent : autorisez-le dans les réglages du navigateur.');
    }
    const n = mic.bars;
    if (!n) {
      mic.phase = 'rec';
      micRender();
      return micSay('Enregistrement… touchez ■ pour arrêter.');
    }
    const pt = SS.phoneClick.pattern(P.meterOf(S.recipe));
    const stepSec = 15 / S.recipe.tempo;
    const tickSec = pt.every * stepSec;
    const bar = P.STEPS * stepSec;
    const t1 = ctx.currentTime + 0.3;
    const down = t1 + bar;
    for (let k = 0; k < pt.ticks * (n + 1); k++) micTick(ctx, t1 + k * tickSec, k % pt.ticks === 0);
    mic.phase = 'count';
    mic.down = down;
    mic.secs = n * bar;
    micRender();
    clearInterval(mic.timer);
    mic.timer = setInterval(() => {
      const now = ctx.currentTime;
      if (now < down) return micSay(`Décompte : ${pt.ticks - Math.floor((down - now) / tickSec)}`);
      if (mic.phase === 'count') (mic.phase = 'rec'), micRender();
      if (now < down + mic.secs + 0.15) return micSay(`Mesure ${Math.min(n, Math.floor((now - down) / bar) + 1)} / ${n}`);
      micStop();
    }, 60);
  }
  async function micStop() {
    clearInterval(mic.timer);
    const h = mic.h;
    mic.h = null;
    if (!h) return;
    const ctx = player().ctx;
    const n = mic.bars;
    if (mic.phase === 'count' || (n && ctx.currentTime < mic.down + mic.secs)) {
      // arrêté avant la fin des mesures : rien n'est gardé
      h.cancel();
      mic.phase = 'idle';
      micRender();
      return micSay('Arrêté.');
    }
    mic.phase = 'save';
    micRender();
    micSay('Rangement…');
    try {
      // le clic sort avec la latence de la carte son : la mesure enregistrée commence d'autant plus tard
      const late = (ctx.outputLatency || ctx.baseLatency || 0) + 0.02;
      mic.res = await h.stop(n ? { from: mic.down + late, secs: mic.secs, bars: n, bpm: S.recipe.tempo } : {});
      mic.phase = 'done';
      mic.resBars = n;
      mic.loop = n > 0; // en mesures : en boucle d'office
      mic.msg = `Pris : ${n ? `${n} mesure${n > 1 ? 's' : ''}` : `${mic.res.dur.toFixed(1).replace('.', ',')} s`}`;
      micRender();
    } catch (e) {
      console.warn('micro', e);
      mic.phase = 'idle';
      micRender();
      micSay('Le son n’a pas pu être rangé.');
    }
  }
  function micClose(keep = false) {
    micListenStop();
    clearInterval(mic.timer);
    if (mic.h) mic.h.cancel();
    mic.h = null;
    if (!keep && mic.res) SS.sampler.forget(mic.res.src.key);
    mic.res = null;
    mic.phase = 'idle';
    closeSheet();
  }
  function micKeep() {
    const res = mic.res;
    if (!res) return;
    micClose(true);
    const tok = 'user:' + res.src.key;
    const i = P.sounds('sampler', S.recipe).findIndex((o) => o.tok === tok);
    P.setPick(S.recipe, 'sampler', i);
    S.padProj = null;
    live.prep = null;
    toast('Son gardé : il joue dans le Sampler');
    render();
  }

  /* ---------- Sampler : importer un son, ou un kit (.zip : un son par pad, rangés par type) ---------- */
  function smpImport() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'audio/*,.wav,.mp3,.m4a,.ogg,.flac,.aif,.aiff,video/*,.mp4,.mov,.zip';
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      try {
        let src, kit = null, video = false, cut = false;
        if (/\.zip$/i.test(f.name)) {
          const k = await SS.samplerKit.read(new Uint8Array(await f.arrayBuffer()), f.name);
          if (!k) return toast('Pas de sons dans ce zip');
          const slots = SS.samplerKit.compact(SS.samplerKit.layout(k.items, 'type')); // rangés par type, sans trou
          ({ src, kit } = await SS.samplerKit.save(k, slots));
        } else if (SS.sampler.isAudioFile(f)) ({ src, video, cut } = await SS.sampler.importFile(f));
        else return toast('Ce fichier n’est pas un son');
        smpKeep('user:' + src.key, kit, video);
        if (video) {
          if (cut) toast(`Son de la vidéo : les ${SS.sampler.VIDEO_MAX / 60} premières minutes`);
          await trimSheet(); // une vidéo : on choisit tout de suite le passage à garder
        }
      } catch (e) {
        console.warn(e);
        toast(/^video\//.test(inp.files[0].type || '') ? 'Son de cette vidéo illisible sur ce téléphone' : 'Son illisible sur ce téléphone');
      }
    };
    inp.click();
  }
  /** Le Sampler joue ce son de Mes sons ; un kit passe en Tranches (un son par pad). */
  function smpKeep(tok, kit, video = false) {
    const r = S.recipe;
    const i = P.sounds('sampler', r).findIndex((o) => o.tok === tok);
    P.setPick(r, 'sampler', i);
    if (kit && P.smpMode(r) !== 'tranches') P.setSmpMode(r, 'tranches');
    S.padProj = null;
    live.prep = null;
    if (!video) toast(kit ? `Kit de ${kit.names.filter(Boolean).length} sons : un son par pad` : 'Son importé : il joue dans le Sampler');
    closeSnd();
    render();
    checkpoint('smpimport');
  }

  /* ---------- Sampler : découper au doigt (mode Tranches) ---------- */
  const cut = { S: null, sl: null, hist: [], tap: null };
  async function cutSheet() {
    stopSndPreview();
    stopPlay();
    closeSheet();
    const ctx = SS.audio.ensureCtx();
    const st = P.smpSettings(S.recipe);
    if (!st.src || !(await SS.sampler.loadRaw(ctx, st.src))) return toast('Son absent : choisis un son du Sampler');
    cut.S = st;
    cut.sl = (SS.sampler.slicesOf(ctx, st) || [0]).slice(0, SS.sampler.TAP_MAX);
    cut.hist = [];
    const el = document.createElement('div');
    el.className = 'ph-veil ph-cutveil';
    el.addEventListener('click', (e) => e.target === el && cutClose());
    document.body.appendChild(el);
    el.innerHTML = `<div class="ph-sheet ph-cutsheet" role="dialog" aria-label="Découper au doigt"><div class="ph-sndhd"><h3>Découper au doigt</h3><span class="ph-cutq"></span><button class="ph-sndx" data-act="cutclose" aria-label="Fermer">✕</button></div>
      <canvas class="ph-cutwave"></canvas>
      <button class="ph-cutbtn" id="phCutTap"></button>
      <div class="ph-row"><button class="ph-more" data-act="cutundo">↶ Dernière</button><button class="ph-next" data-act="cutok">Garder</button></div></div>`;
    el.querySelector('.ph-cutq').appendChild(SS.helpTip('Touche le gros bouton : la boucle joue. Touche-le ensuite à chaque coup où une tranche doit commencer (16 au plus) ; la tranche se cale sur l’attaque la plus proche. « Garder » : les pads de Jouer et du Pas suivent tes tranches.', 'Au doigt'));
    el.querySelector('#phCutTap').addEventListener('pointerdown', (e) => (e.preventDefault(), cutHit()));
    cutDraw();
  }
  function cutDraw() {
    const el = document.querySelector('.ph-cutveil');
    if (!el) return;
    const b = el.querySelector('#phCutTap');
    b.classList.toggle('on', !!cut.tap);
    b.innerHTML = cut.tap ? `Tape !<small>${cut.sl.length} tranche${cut.sl.length > 1 ? 's' : ''}</small>` : `✂ Taper<small>${cut.sl.length} tranches</small>`;
    el.querySelector('[data-act="cutundo"]').disabled = !cut.hist.length;
    const cv = el.querySelector('.ph-cutwave');
    const ctx = SS.audio.ensureCtx();
    const buf = SS.sampler.bufferFor(ctx, cut.S);
    const pk = SS.sampler.peaks(ctx, cut.S, 400);
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) (cv.width = W), (cv.height = H);
    const g = cv.getContext('2d');
    const css = getComputedStyle(document.body);
    g.clearRect(0, 0, W, H);
    g.fillStyle = css.getPropertyValue('--c-amber').trim() || '#f5a524';
    if (pk) for (let x = 0; x < W; x++) {
      const v = pk[Math.min(pk.length - 1, Math.floor((x / W) * pk.length))] || 0;
      const h = Math.max(1, v * (H / 2 - 2));
      g.fillRect(x, H / 2 - h, 1, h * 2);
    }
    g.fillStyle = css.getPropertyValue('--c-text').trim() || '#fff';
    g.font = `${10 * dpr}px system-ui, sans-serif`;
    if (buf) cut.sl.forEach((t, i) => {
      const x = Math.round((t / buf.duration) * W);
      g.fillRect(x, 0, Math.max(1, dpr), H);
      g.fillText(String(i + 1), x + 3 * dpr, 11 * dpr);
    });
    if (cut.tap && buf) {
      g.fillStyle = css.getPropertyValue('--c-red').trim() || '#e5484d';
      g.fillRect(Math.round((cutPos() / buf.duration) * W), 0, Math.max(1, 2 * dpr), H);
    }
  }
  /** Ce qu'on entend (s) dans la boucle qui tourne, latence de sortie déduite. */
  function cutPos() {
    const ctx = SS.audio.ensureCtx();
    const t = ctx.currentTime - (ctx.outputLatency || 0) - cut.tap.t0;
    return ((t % cut.tap.dur) + cut.tap.dur) % cut.tap.dur;
  }
  function cutHit() {
    const ctx = SS.audio.ensureCtx();
    const buf = SS.sampler.bufferFor(ctx, cut.S);
    if (!buf) return;
    if (!cut.tap) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0.8;
      src.connect(g).connect(ctx.destination);
      const t0 = ctx.currentTime + 0.05;
      src.start(t0);
      cut.tap = { src, g, t0, dur: buf.duration, onsets: SS.sampler.detectOnsets(buf.getChannelData(0), buf.sampleRate, 0.15, 64) };
      cut.hist.push(cut.sl);
      cut.sl = [0];
      const anim = () => {
        if (!cut.tap) return;
        cutDraw();
        cut.tap.raf = requestAnimationFrame(anim);
      };
      return anim();
    }
    const sl = SS.sampler.tapSlice(cut.sl, cutPos(), { dur: cut.tap.dur, onsets: cut.tap.onsets });
    if (sl.length !== cut.sl.length) (cut.hist.push(cut.sl), (cut.sl = sl));
    if (navigator.vibrate) navigator.vibrate(8);
  }
  function cutStop() {
    const t = cut.tap;
    if (!t) return;
    cut.tap = null;
    cancelAnimationFrame(t.raf);
    try {
      t.src.stop();
    } catch (e) {
      /* déjà arrêtée */
    }
    t.g.disconnect();
  }
  function cutClose() {
    cutStop();
    closeSheet();
  }
  function cutKeep() {
    const sl = cut.sl;
    cutClose();
    P.setSmpCut(S.recipe, sl);
    S.padProj = null;
    live.prep = null;
    S.catch = [];
    toast(`${sl.length} tranches au doigt`);
    renderPart();
  }

  /* ---------- Sampler : rogner un son de Mes sons (début, fin) ----------
   * Deux poignées [ ] sur la forme d'onde (loupe ×8 pendant qu'on glisse, ‹ › de 10 ms), Aimant Non | Attaques | Temps,
   * « Enlever les blancs », ▶ / 🔁 du morceau gardé. Garder : un nouveau son « … (rogné) » de Mes sons, que le Sampler joue
   * (l'original reste ; ↶ revient en arrière). Depuis une prise au micro (pas encore gardée) : la prise rognée est gardée. */
  const TRIM_MAG = [['off', 'Non'], ['att', 'Attaques'], ['tps', 'Temps']];
  const trim = { src: null, buf: null, a: 0, b: 0, sel: 'a', mag: 'off', loop: true, mic: false, onsets: null, raf: 0, play: null, name: '', busy: false };
  const trimBeat = () => 60 / S.recipe.tempo;
  const trimSecs = (t) => `${t.toFixed(2).replace('.', ',')} s`;
  /** Le son de Mes sons que joue le Sampler (null : un son de départ, un kit, ou absent). */
  function trimUser() {
    const tok = P.smpTok(S.recipe);
    if (!/^user:/.test(tok)) return null;
    const u = SS.sampler.userList().find((x) => x.key === tok.slice(5));
    return u && !u.kit ? u : null;
  }
  function trimRowHtml() {
    const u = trimUser();
    if (!u) return '';
    return `<div class="ph-smpcut ph-smptrim"><button data-act="trim">✂ Rogner</button><span>${esc(String(u.name).replace(/\.[a-z0-9]{2,5}$/i, ''))}${u.dur ? ` · ${esc(trimSecs(u.dur))}` : ''}</span></div>`;
  }
  async function trimSheet(fromMic = false) {
    let src, name;
    if (fromMic) {
      if (!mic.res) return;
      micListenStop();
      src = mic.res.src;
      name = String(src.name || 'Micro');
    } else {
      const u = trimUser();
      if (!u) return;
      stopSndPreview();
      stopPlay();
      src = { lib: 'user', key: u.key, name: u.name };
      name = u.name;
    }
    const ctx = SS.audio.ensureCtx();
    const buf = await SS.sampler.loadRaw(ctx, src);
    if (!buf) return toast('Son absent sur ce téléphone');
    if (fromMic) document.querySelectorAll('.ph-micveil').forEach((x) => (x.style.display = 'none'));
    else closeSheet();
    Object.assign(trim, { src, buf, a: 0, b: buf.duration, sel: 'a', mic: fromMic, onsets: null, name: name.replace(/\.[a-z0-9]{2,5}$/i, ''), busy: false });
    const el = document.createElement('div');
    el.className = 'ph-veil ph-trimveil';
    el.addEventListener('click', (e) => e.target === el && trimClose());
    document.body.appendChild(el);
    el.innerHTML = `<div class="ph-sheet ph-trimsheet" role="dialog" aria-label="Rogner"><div class="ph-sndhd"><h3>Rogner · ${esc(trim.name)}</h3><span class="ph-trimq"></span><button class="ph-sndx" data-act="trimclose" aria-label="Fermer">✕</button></div>
      <div class="ph-chips ph-trimmag"><span class="ph-trimlab">Aimant</span>${TRIM_MAG.map(([id, l]) => `<button class="ph-chip" data-act="trimmag" data-m="${id}">${l}</button>`).join('')}</div>
      <div class="ph-trimbox" id="phTrimBox"><canvas class="ph-trimcv"></canvas><span class="ph-trimsh l"></span><span class="ph-trimsh r"></span><span class="ph-michead"></span>
        <span class="ph-trimh" data-h="a"><i>[</i></span><span class="ph-trimh" data-h="b"><i>]</i></span>
        <div class="ph-trimloupe"><canvas></canvas><b></b><span>×8</span></div></div>
      <div class="ph-trimread"><span>Début <b id="phTrimA"></b></span><span class="ph-trimnud"><button data-act="trimnud" data-d="-1" aria-label="10 ms plus tôt">‹</button><button data-act="trimnud" data-d="1" aria-label="10 ms plus tard">›</button></span><span>Durée <b id="phTrimD"></b></span></div>
      <div class="ph-trimplay"><button class="ph-micpl" data-act="trimplay" aria-label="Écouter">▶</button><button class="ph-micloop" data-act="trimloop" aria-label="En boucle">🔁</button><button class="ph-more" data-act="trimauto">Enlever les blancs</button></div>
      <div class="ph-row"><button class="ph-more" data-act="trimreset">Tout remettre</button><button class="ph-next" data-act="trimok">Garder</button></div></div>`;
    el.querySelector('.ph-trimq').appendChild(SS.helpTip('Glisse les deux poignées : tout ce qui est grisé disparaît. Pendant que tu glisses, la loupe montre le son de près ; ‹ › déplacent la poignée choisie de 10 ms. Aimant « Attaques » : le début se cale sur le coup le plus proche ; « Temps » : la durée tombe sur un nombre de temps de la chanson, pour une boucle juste. « Enlever les blancs » coupe le silence au début et à la fin. « Garder » range un nouveau son « (rogné) » dans Mes sons et le Sampler le joue ; l’original reste dans Mes sons.', 'Rogner'));
    trimBind(el.querySelector('#phTrimBox'));
    trimWave();
    trimShow();
  }
  /** Pics d'un morceau t0..t1 (s) du son, n colonnes. */
  function trimPeaks(t0, t1, n) {
    const buf = trim.buf, sr = buf.sampleRate;
    const chs = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, Math.floor((t0 + ((t1 - t0) * i) / n) * sr)), b = Math.min(buf.length, Math.floor((t0 + ((t1 - t0) * (i + 1)) / n) * sr));
      let m = 0;
      for (let j = a; j < b; j += 2) for (const d of chs) m = Math.max(m, Math.abs(d[j]));
      out[i] = m;
    }
    return out;
  }
  function trimPaint(cv, t0, t1, color) {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const n = Math.max(16, Math.floor(r.width / 2));
    const pk = trimPeaks(t0, t1, n);
    if (!trim.top) trim.top = Math.max(1e-3, ...trimPeaks(0, trim.buf.duration, 256));
    g.fillStyle = color;
    pk.forEach((v, i) => {
      const y = Math.max(1, Math.min(1, v / trim.top) * (r.height - 6));
      g.fillRect((i * r.width) / n, (r.height - y) / 2, Math.max(1, r.width / n - 0.6), y);
    });
  }
  const trimCss = (v, d) => getComputedStyle(document.body).getPropertyValue(v).trim() || d;
  function trimWave() {
    const cv = document.querySelector('.ph-trimcv');
    trim.top = 0;
    if (cv) trimPaint(cv, 0, trim.buf.duration, trimCss('--c-text-2', 'silver'));
  }
  /** Poignées, zones grisées, lectures et boutons à jour. */
  function trimShow() {
    const el = document.querySelector('.ph-trimveil');
    if (!el) return;
    const dur = trim.buf.duration;
    const pc = (t) => `${(t / dur) * 100}%`;
    el.querySelector('[data-h="a"]').style.left = pc(trim.a);
    el.querySelector('[data-h="b"]').style.left = pc(trim.b);
    el.querySelectorAll('.ph-trimh').forEach((h) => h.classList.toggle('sel', h.dataset.h === trim.sel));
    el.querySelector('.ph-trimsh.l').style.width = pc(trim.a);
    el.querySelector('.ph-trimsh.r').style.width = pc(dur - trim.b);
    el.querySelector('#phTrimA').textContent = trimSecs(trim.a);
    const n = SS.sampler.trimBeats(trim.a, trim.b, trimBeat());
    el.querySelector('#phTrimD').textContent = trimSecs(trim.b - trim.a) + (n ? ` · ${n} temps` : '');
    el.querySelectorAll('[data-act="trimmag"]').forEach((c) => {
      c.classList.toggle('on', c.dataset.m === trim.mag);
      c.setAttribute('aria-pressed', c.dataset.m === trim.mag);
    });
    const pl = el.querySelector('[data-act="trimplay"]');
    pl.textContent = trim.play ? '■' : '▶';
    pl.setAttribute('aria-label', trim.play ? 'Arrêter l’écoute' : 'Écouter');
    const lp = el.querySelector('[data-act="trimloop"]');
    lp.classList.toggle('on', trim.loop);
    lp.setAttribute('aria-pressed', trim.loop);
    el.querySelector('[data-act="trimok"]').disabled = trim.busy;
  }
  /** Déplace une poignée (aimant compris). */
  function trimSet(which, t) {
    const dur = trim.buf.duration;
    if (trim.mag === 'att' && !trim.onsets) trim.onsets = SS.sampler.detectOnsets(trim.buf.getChannelData(0), trim.buf.sampleRate, 0.15, 64);
    const span = { a: trim.a, b: trim.b };
    span[which] = t;
    Object.assign(trim, SS.sampler.trimFit(span, { dur, moved: which, mag: trim.mag, onsets: trim.onsets || [], beat: trimBeat() }));
    trimShow();
  }
  function trimLoupe(on) {
    const lp = document.querySelector('.ph-trimloupe');
    if (!lp) return;
    lp.style.display = on ? 'block' : 'none';
    if (!on) return;
    const t = trim[trim.sel], half = trim.buf.duration / 16;
    trimPaint(lp.querySelector('canvas'), t - half, t + half, trimCss('--c-text', 'white'));
  }
  /** Le doigt sur la forme d'onde : la poignée la plus proche suit (sans sauter si on la tient). */
  function trimBind(box) {
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const r = box.getBoundingClientRect();
      const dur = trim.buf.duration;
      const t = ((e.clientX - r.left) / r.width) * dur;
      const px = (x) => (x / dur) * r.width;
      const da = Math.abs(px(trim.a) - (e.clientX - r.left)), db = Math.abs(px(trim.b) - (e.clientX - r.left));
      const which = da < db || (da === db && t < trim.a) ? 'a' : 'b';
      trim.sel = which;
      const held = Math.min(da, db) < 30; // poignée tenue : elle suit le doigt sans sauter
      const x0 = e.clientX, t0 = held ? trim[which] : t;
      if (!held) trimSet(which, t);
      trimShow();
      trimLoupe(true);
      box.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        trimSet(which, t0 + ((ev.clientX - x0) / r.width) * dur);
        trimLoupe(true);
      };
      const up = () => {
        box.removeEventListener('pointermove', mv);
        box.removeEventListener('pointerup', up);
        box.removeEventListener('pointercancel', up);
        trimLoupe(false);
        if (trim.play) trimListen(true);
      };
      box.addEventListener('pointermove', mv);
      box.addEventListener('pointerup', up);
      box.addEventListener('pointercancel', up);
    });
  }
  /** ▶ / ■ : seulement le morceau gardé, en boucle si 🔁 ; again : reprend (poignée bougée). */
  async function trimListen(again = false) {
    if (trim.play && !again) return trimListenStop();
    trimListenStop();
    const me = {};
    trim.play = me;
    trimShow();
    const ok = await SS.sampler.listen(trim.src, { loop: trim.loop, from: trim.a, to: trim.b, onEnd: () => trim.play === me && trimListenStop() });
    if (trim.play !== me) return void (ok && SS.sampler.stopListen());
    if (!ok) return trimListenStop();
    const tick = () => {
      const at = SS.sampler.listenAt();
      const hd = document.querySelector('.ph-trimbox .ph-michead');
      if (at == null || trim.play !== me) return;
      if (hd) (hd.style.left = `${at * 100}%`), (hd.style.display = 'block');
      trim.raf = requestAnimationFrame(tick);
    };
    trim.raf = requestAnimationFrame(tick);
  }
  function trimListenStop() {
    cancelAnimationFrame(trim.raf);
    trim.raf = 0;
    const was = trim.play;
    trim.play = null;
    SS.sampler.stopListen();
    const hd = document.querySelector('.ph-trimbox .ph-michead');
    if (hd) hd.style.display = 'none';
    if (was) trimShow();
  }
  function trimClose() {
    trimListenStop();
    document.querySelectorAll('.ph-trimveil').forEach((x) => x.remove());
    if (trim.mic) {
      document.querySelectorAll('.ph-micveil').forEach((x) => (x.style.display = ''));
      micRender();
    }
    trim.buf = null;
  }
  /** Garder : le morceau devient un son de Mes sons, joué par le Sampler. */
  async function trimKeep() {
    if (trim.busy || !trim.buf) return;
    const dur = trim.buf.duration;
    if (trim.a < 0.0005 && trim.b > dur - 0.0005) return trimClose(); // rien de rogné
    trimListenStop();
    trim.busy = true;
    trimShow();
    const n = SS.sampler.trimBeats(trim.a, trim.b, trimBeat());
    const per = Math.max(1, Math.round(P.STEPS / 4)); // temps par mesure
    const old = SS.sampler.userList().find((x) => x.key === trim.src.key);
    const o = { name: trim.name, ...(n && n % per === 0 ? { bars: n / per, bpm: S.recipe.tempo } : {}), coup: !!(old && old.coup) };
    let res;
    try {
      res = await SS.sampler.trimSound(trim.src, trim.a, trim.b, o);
    } catch (e) {
      console.warn('rogner', e);
    }
    if (!res) {
      trim.busy = false;
      trimShow();
      return toast('Le son n’a pas pu être rogné');
    }
    const a = trim.a, mic0 = trim.mic;
    if (mic0) {
      SS.sampler.forget(trim.src.key); // la prise entière n'avait pas été gardée
      mic.res = res;
      trimClose();
      micKeep();
      return checkpoint('micok');
    }
    trimClose();
    const r = S.recipe;
    const cutOld = r.mus.sampler && r.mus.sampler.cut;
    const i = P.sounds('sampler', r).findIndex((x) => x.tok === 'user:' + res.src.key);
    P.setPick(r, 'sampler', i);
    if (cutOld) P.setSmpCut(r, [0, ...cutOld.map((t) => t - a).filter((t) => t > 0.01 && t < res.dur - 0.01)]); // la découpe au doigt suit le rognage
    S.padProj = null;
    live.prep = null;
    S.catch = [];
    render();
    checkpoint('trimok');
    toast(`Son rogné : ${trimSecs(res.dur)}, il joue dans le Sampler`);
  }

  /* ---------- Mixeur : une tranche par musicien ---------- */
  const panLabel = (v) => (!v ? 'C' : v < 0 ? `G ${-v}` : `D ${v}`);
  const dbLabel = (db) => (db <= P.DB_MIN ? '−∞' : db > 0 ? `+${db}` : db < 0 ? `−${-db}` : '0');
  function renderMixer() {
    const r = S.recipe;
    top();
    const auto = document.createElement('button');
    auto.className = 'ph-mxauto';
    auto.dataset.act = 'mxauto';
    auto.textContent = 'Mix auto';
    auto.disabled = !r.mixer;
    $('#phTop').insertBefore(auto, $('#phTop .ph-ur'));
    const strips = P.players(r).map((m) => {
      const x = P.mixerOf(r, m.id);
      const ms = (kind, l, aria) => `<button class="ph-ms ${kind}${S.mix[kind].includes(m.id) ? ' on' : ''}" data-act="mxms" data-kind="${kind}" data-id="${m.id}" aria-pressed="${S.mix[kind].includes(m.id)}" aria-label="${aria} : ${esc(m.label)}">${l}</button>`;
      return `<div class="ph-strip${heardOff(m.id) ? ' quiet' : ''}" style="--mc:${m.color}" data-strip="${m.id}">
        <span class="ic">${icon(m)}</span><span class="nm">${esc(m.label)}</span>
        <span class="ph-knob" style="--a:${x.pan * 1.35}deg"><input type="range" min="-100" max="100" step="5" value="${x.pan}" data-mx="pan" data-id="${m.id}" aria-label="Panoramique : ${esc(m.label)}"></span><span class="pv" data-pv="${m.id}">${panLabel(x.pan)}</span>
        <span class="ph-fd"><span class="ph-vu"><i data-vu="${m.id}"></i></span><input type="range" min="${P.DB_MIN}" max="${P.DB_MAX}" step="1" value="${x.db}" data-mx="db" data-id="${m.id}" aria-label="Volume : ${esc(m.label)}"></span>
        <b class="db" data-db="${m.id}">${dbLabel(x.db)}</b>
        <span class="ph-msrow">${ms('mute', 'M', 'Couper')}${ms('solo', 'S', 'N’entendre que')}</span></div>`;
    }).join('');
    $('#phBody').innerHTML = `<div class="ph-mixer">${strips}</div>`;
    $('#phTop .ph-title').appendChild(SS.helpTip('Chaque tranche règle une piste par-dessus le mix automatique : le fader le monte (jusqu’à +6 dB) ou le baisse (tout en bas : coupé), le bouton rond le place à gauche ou à droite. Double toucher : retour au départ. M et S servent à l’écoute seulement.', 'Mixeur'));
  }
  /** Ce musicien est-il muet à l'écoute (M, ou S d'un autre) ? */
  const heardOff = (id) => S.mix.mute.includes(id) || (S.mix.solo.length > 0 && !S.mix.solo.includes(id));
  let mxTimer = null;
  /** Un réglage bougé : l'écoute reprend avec lui un peu plus tard (plusieurs gestes d'affilée : un seul calcul). */
  function mixerChanged() {
    clearTimeout(mxTimer);
    if (play && play.id === DRAFT) mxTimer = setTimeout(() => view() === 'mix' && replay(), 700);
  }
  function setStrip(id, field, v, { save = false } = {}) {
    P.setMixer(S.recipe, id, { [field]: v });
    const x = P.mixerOf(S.recipe, id);
    const strip = document.querySelector(`[data-strip="${id}"]`);
    if (strip) {
      strip.querySelector('.ph-knob').style.setProperty('--a', `${x.pan * 1.35}deg`);
      strip.querySelector('[data-pv]').textContent = panLabel(x.pan);
      strip.querySelector('[data-db]').textContent = dbLabel(x.db);
      strip.querySelector(`[data-mx="${field}"]`).value = x[field];
    }
    const auto = $('#phTop .ph-mxauto');
    if (auto) auto.disabled = !S.recipe.mixer;
    if (save) mixerChanged();
  }
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-mx]');
    if (el && view() === 'mix') setStrip(el.dataset.id, el.dataset.mx, +el.value);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-mx]');
    if (el && view() === 'mix') setStrip(el.dataset.id, el.dataset.mx, +el.value, { save: true });
  });
  // double toucher sur un fader ou un bouton rond : retour au départ (0)
  let lastTap = null;
  document.addEventListener('pointerdown', (e) => {
    const el = view() === 'mix' && e.target.closest('[data-mx]');
    if (!el) return;
    const now = Date.now();
    if (lastTap && lastTap.el === el && now - lastTap.t < 320) {
      lastTap = null;
      e.preventDefault();
      setStrip(el.dataset.id, el.dataset.mx, 0, { save: true });
      return;
    }
    lastTap = { el, t: now };
  });

  /** Vumètres : ce que joue chaque musicien au pas entendu (vélocité × fader), qui retombe doucement. */
  let vuRaf = 0;
  function vuLoop() {
    cancelAnimationFrame(vuRaf);
    if (view() !== 'mix') return;
    const lv = {};
    const tick = () => {
      if (view() !== 'mix') return;
      const proj = play && play.id === DRAFT && play.proj;
      const ps = proj && play.calc == null && !play.live ? player().pos() : null;
      const now = {};
      if (ps) {
        const blk = proj.song[ps.block];
        const sc = blk && proj.scenes.find((x) => x.id === blk.scene);
        if (sc) {
          const i = Math.floor(ps.step) % Math.max(1, sc.bars * P.STEPS);
          proj.tracks.forEach((t) => {
            const id = P.playerOfTrack(t);
            const d = id && sc.data[t.id];
            if (!d) return;
            let v = 0;
            if (Array.isArray(d.steps)) v = +d.steps[i] || 0;
            else (d.events || []).forEach((ev) => i >= ev.step && i < ev.step + Math.max(1, ev.len) && (v = Math.max(v, (ev.vel ?? 0.8) * (ev.step === i ? 1 : 0.6))));
            now[id] = Math.max(now[id] || 0, v * P.dbGain(P.mixerOf(S.recipe, id).db)); // vélocité × fader de la tranche
          });
        }
      }
      document.querySelectorAll('#phBody [data-vu]').forEach((el) => {
        const id = el.dataset.vu;
        const target = heardOff(id) ? 0 : Math.min(1, (now[id] || 0) / 1.6);
        lv[id] = Math.max(target, (lv[id] || 0) * 0.9);
        el.style.height = `${Math.round(lv[id] * 100)}%`;
      });
      vuRaf = requestAnimationFrame(tick);
    };
    vuRaf = requestAnimationFrame(tick);
  }

  /* ---------- Bas d'écran ---------- */
  function renderFoot() {
    const v = view();
    if (v === 'style') $('#phFoot').innerHTML = ''; // toucher une tuile passe à l'étape suivante
    else if (v === 'musiciens' && S.muSel && S.recipe.mus[S.muSel] && S.recipe.mus[S.muSel].on) $('#phFoot').innerHTML = musBar();
    else if (v === 'scenes' && S.scSel != null && S.scSel < S.recipe.scenes.length) $('#phFoot').innerHTML = sceneBar();
    else if (v === 'parties' && table.bar()) $('#phFoot').innerHTML = table.bar();
    else if (tabs.is(v)) {
      const on = play && play.id === DRAFT;
      // « Terminé » : au Mixeur d'une chanson à finir ; sans piste (Chanson vide), dès Pistes : elle s'enregistre telle quelle
      const end = S.song && S.song.todo && S.recipe.scenes.length && (v === 'mix' || (v === 'musiciens' && !P.players(S.recipe).length));
      const more = end ? '<button class="ph-plb go" data-act="create">Terminé</button>' : on ? sndBtnHtml() : v === 'scenes' ? `<button class="ph-plb" data-act="direct"${S.recipe.scenes.length ? '' : ' disabled'}>Direct</button>` : '';
      $('#phFoot').innerHTML = tabs.line(more);
      if (v === 'mix') vuLoop();
    } else renderPlayer();
  }
  /** « ♪ » à côté de ▶ pendant l'écoute de la chanson : les sons des musiciens. */
  function sndBtnHtml() {
    const m = P.players(S.recipe).find((x) => x.kind !== 'sampler' && x.kind !== 'ord');
    return m ? `<button class="ph-plb" data-act="snd" data-id="${m.id}">♪ Sons</button>` : '';
  }
  /** Écran d'un musicien, scène en boucle : ‹ son › pour en changer sans arrêter. */
  function sndBarHtml() {
    if (view() !== 'partie') return '';
    const mu = S.cell.mu;
    // à l'arrêt, la barre ne prend de la place que sur Motifs (ou les réglages ouverts) et s'il y a de quoi régler
    if ((!play || play.id !== DRAFT) && !S.sd.open && (S.tab !== 'motifs' || !sdTrack(mu))) return '';
    if (!S.recipe.mus[mu] || P.kindOf(mu) === 'sampler' || X.isOrd(mu)) return '';
    const snd = curSnd(mu);
    return sndBarOf(mu, snd);
  }
  function sndBarOf(mu, snd) {
    const shape = !!sdTrack(mu);
    const fx = shape ? `<button class="ph-sdbtn${S.sd.open ? ' on' : ''}" data-act="sdopen" aria-expanded="${S.sd.open}">${!S.sd.open && SS.phoneSd.changed(S.recipe, mu) ? '● ' : ''}Réglages ${S.sd.open ? '▾' : '▴'}</button>` : '';
    return `<div class="ph-sndbar${shape ? ' shape' : ''}"><button data-act="sndstep" data-d="-1" aria-label="Son précédent">‹</button><button class="name" data-act="snd" data-id="${mu}" aria-label="Son : ${esc(snd.label)}">${snd.tok === 'pc' ? pcUi.icon('Son réglé sur l’ordinateur') : ''}<span>${esc(snd.label)}</span><i>▴</i></button><button data-act="sndstep" data-d="1" aria-label="Son suivant">›</button>${fx}</div><div class="ph-meta ph-sndwait">${play && play.next ? 'Nouveau son en préparation…' : ''}</div>`;
  }
  /* ---------- Réglages du son du musicien ouvert (js/phonesd.js, js/phonesdui.js) ---------- */
  /** Sa piste aux réglages d'origine (null : Batterie, Sampler… rien à régler). Refaite quand la chanson change. */
  let sdBase = null;
  function sdTrack(id) {
    if (!SS.phoneSd || !S.recipe.mus[id] || P.kindOf(id) === 'drums' || P.kindOf(id) === 'sampler' || X.isOrd(id)) return null;
    const mus = Object.fromEntries(Object.entries(S.recipe.mus).map(([k, v]) => [k, { ...v, shape: undefined, tenue: undefined }]));
    const r = { ...S.recipe, mus };
    const key = JSON.stringify(r);
    if (!sdBase || sdBase.key !== key) sdBase = { key, proj: P.build(r, { id: 'telephone', title: 'Réglages' }) };
    P.useMeter(S.recipe);
    return (sdBase.proj && sdBase.proj.tracks.find((t) => P.playerOfTrack(t) === id && SS.phoneSd.canShape(t))) || null;
  }
  function sdShut() {
    S.sd.open = false;
    S.sd.orig = false;
  }
  /** Après un réglage : la scène qui tourne passe sur le nouveau son sans s'arrêter. */
  function sdCommit() {
    S.padProj = null;
    S.warm = null;
    if (play && play.id === DRAFT) playDraft(play.scene ? play.sec : null, { swap: true });
    else renderPlayer();
  }
  const sdUi = SS.phoneSdUi({
    recipe: () => S.recipe,
    track: sdTrack,
    commit: sdCommit,
    orig: () => S.sd.orig,
    setOrig: (v) => (S.sd.orig = v),
    tab: () => S.sd.tab,
    setTab: (t) => (S.sd.tab = t),
  });
  function sdToggle() {
    const orig = S.sd.orig; // on écoutait l'origine : la scène reprend le son réglé
    if (S.sd.open) sdShut();
    else {
      S.sd.open = true;
      S.rec = false;
      S.counting = false;
      pedalUp(true);
      tiltOff();
    }
    render();
    if (orig && play && play.id === DRAFT) playDraft(play.scene ? play.sec : null, { swap: true });
  }
  /** Type de scène écouté en boucle depuis l'écran ouvert (partie d'un musicien, Accords ou Paroles). */
  const loopSc = () => (view() === 'accords' ? S.chSc : view() === 'paroles' ? S.lySc : S.cell.sc);
  /** Écoute de la chanson en cours de création (pas encore enregistrée). */
  const DRAFT = '__draft';
  function renderPlayer() {
    const v = view();
    if (v === 'parties') table.sync();
    if (v === 'paroles') words.sync();
    if (tabs.is(v)) return tabs.sync(); // la ligne ▶ suit la lecture (js/phonetabs.js)
    if (v === 'accords' && S.orig) {
      const on = !!S.origOn;
      $('#phFoot').innerHTML = `<div class="ph-player"><button class="ph-ic play${on ? ' on' : ''}" data-act="${on ? 'rpstop' : 'rploop'}" aria-label="${on ? 'Arrêter' : 'Écouter l’original'}">${on ? '■' : '▶'}</button><div><div class="t">${esc(P.sceneType(S.chSc, S.recipe).label)} en boucle · original</div></div></div>`;
      return;
    }
    if (v === 'partie' || v === 'accords' || v === 'paroles') {
      const on = !!play;
      $('#phFoot').innerHTML = `${sndBarHtml()}<div class="ph-player"><button class="ph-ic play${on ? ' on' : ''}" data-act="${on ? 'stop' : 'loop'}" aria-label="${on ? 'Arrêter' : 'Écouter la scène'}">${on ? '■' : '▶'}</button><div><div class="t">${esc(P.sceneType(loopSc(), S.recipe).label)} en boucle</div>${on && play.calc != null ? `<div class="ph-meta">Calcul de l’écoute… ${play.calc} %</div>` : S.counting ? '<div class="ph-meta">Décompte…</div>' : ''}</div>${mixTag()}${v === 'partie' ? msBtn('mute', 'M', 'Couper cette piste à l’écoute') + msBtn('solo', 'S', 'N’entendre que cette piste') : ''}</div>`;
      return;
    }
    if (v === 'style') return;
    $('#phFoot').innerHTML = (play ? playerLine() : '') + actionBar();
  }
  /** Chanson en cours d'écoute : titre, scène (ou calcul), frise des blocs. */
  function playerLine() {
    const proj = play.proj;
    const blk = proj && proj.song[play.block];
    const sc = blk && proj.scenes.find((x) => x.id === blk.scene);
    const meta = play.calc != null ? `Calcul de l’écoute… ${play.calc} %` : play.live && !play.solo ? 'Lecture en direct' : sc ? sc.name : '';
    const frise = proj ? proj.song.map((b, i) => `<i style="flex:${(proj.scenes.find((x) => x.id === b.scene) || { bars: 1 }).bars * b.repeat}" class="${i === play.block ? 'on' : i < play.block ? 'done' : ''}"></i>`).join('') : '';
    return `<div class="ph-player ph-now"><div><div class="t">${esc(play.title)}</div><div class="m">${esc(meta)}</div><div class="ph-frise">${frise}</div></div></div>`;
  }
  /** Barre du bas de l'accueil : les actions sur la chanson sélectionnée (« Plus » : js/phonesave.js). */
  function actionBar() {
    const s = S.songs.find((x) => x.id === S.sel);
    if (!s) return '';
    const on = play && play.id === s.id;
    const b = (act, ic, label, { cls = '', off = false } = {}) => `<button class="ph-act ${cls}" data-act="${act}" data-id="${esc(s.id)}"${off ? ' disabled' : ''}><b>${ic}</b>${label}</button>`;
    const snd = on && s.phone ? b('songsnd', '♪', 'Sons') : ''; // pendant l'écoute : changer les sons
    const edit = s.todo ? b('edit', '✎', 'Reprendre', { cls: 'todo' }) : b('edit', '✎', 'Modifier', { off: !s.edit && !s.looper && !s.wheel });
    return `<div class="ph-acts ph-songacts${snd ? ' five' : ''}">${b('play', on ? '■' : '▶', on ? 'Arrêter' : 'Écouter', { cls: 'play' })}${snd}${edit}${b('send', '⇪', 'Exporter')}${b('songmore', '⋯', 'Plus')}</div>`;
  }

  /* ---------- Mes chansons ---------- */
  async function loadSongs() {
    try {
      const list = await SS.store.list();
      S.songs = await Promise.all(list.filter((s) => !S.delPending || s.id !== S.delPending.id).map(async (s) => {
        const proj = await projectOf(s.id);
        const looper = !!(proj && SS.phoneLooper && SS.phoneLooper.isLooper(proj)); // chanson du Looper : Modifier la rouvre là
        const wheel = !!(proj && SS.phoneWheel && SS.phoneWheel.isWheel(proj)); // chanson de la Rhythm Wheel : idem
        const from = proj && !looper && !wheel ? P.originOf(proj) : null; // null : mesure que le téléphone n'a pas
        // les sons et l'étape atteinte : chansons que le téléphone a enregistrées le dernier
        const phone = from && proj.phone && (from === 'phone' || proj.phoneHere || unchanged(proj)) ? P.clean(proj.phone) : null;
        const todo = phone && tabs.NAMES[proj.phoneTodo] ? proj.phoneTodo : null; // pas terminée
        const pc = from && (!phone || phone.pc) ? (proj.phone ? 'Retouchée sur l’ordinateur' : 'Faite sur l’ordinateur') : '';
        return { ...s, edit: !!from, looper, wheel, todo, phone, pc };
      }));
    } catch (e) {
      S.songs = [];
    }
    if (view() === 'home') {
      renderHome();
      renderFoot();
    }
  }
  /** Chanson du téléphone passée par l'ordinateur, qui n'y a rien changé. */
  function unchanged(d) {
    try {
      return !!d.phoneSig && !d.phone.pc && X.same(d.phoneSig, X.sig(SS.normalizeProject(JSON.parse(JSON.stringify(d)))));
    } catch (e) {
      return false;
    }
  }
  /** Une chanson de « Mes chansons », telle qu'elle est rangée. */
  async function projectOf(id) {
    try {
      return JSON.parse(await SS.store.get(id));
    } catch (e) {
      return null;
    }
  }
  /** Modifier : la recette de la chanson ; faite sur l'ordinateur, tout ce qu'il a fait est gardé (js/phonepc.js). */
  async function editSong(id) {
    let info = null;
    let got = null;
    try {
      info = await SS.store.peek(id); // contenu et date ensemble : un autre onglet peut l'avoir changée depuis
      got = info && P.fromProject(JSON.parse(info.data));
    } catch (e) {
      console.warn('ouvrir pour modifier', e);
    }
    if (view() !== 'home') return;
    if (!got) return toast('Cette chanson ne peut pas être modifiée sur le téléphone');
    const s = S.songs.find((x) => x.id === id) || { id, title: info.title };
    stopPlay();
    S.recipe = got.recipe;
    S.scSel = null;
    S.muSel = null;
    S.mix = { mute: [], solo: [] };
    saver.resume(s);
    SS.store.adopt(id, info.saved); // la recette vient de cet enregistrement
    histReset();
    go(s.todo || (P.players(S.recipe).length ? 'parties' : 'musiciens'));
  }
  /**
   * La chanson d'origine d'une recette venue de l'ordinateur, remise en mémoire si la page a été rechargée : rangée avec la
   * chanson (phoneSrc), ou la chanson elle-même si le téléphone n'a encore rien écrit. false : introuvable.
   */
  async function pcSource(r, id) {
    const key = r && r.pc && r.pc.src;
    if (!key || X.get(key)) return true;
    const found = (d) => {
      if (!d) return false;
      if (d.phoneSrc && d.phone && d.phone.pc && d.phone.pc.src === key) X.load(key, d.phoneSrc);
      else if (X.keyOf(d) === key) X.load(key, SS.normalizeProject(JSON.parse(JSON.stringify(d))));
      return !!X.get(key);
    };
    if (found(await projectOf(id))) return true;
    for (const v of await SS.store.versions(id).catch(() => [])) if (found(JSON.parse((await SS.store.getVersion(v.vid)) || 'null'))) return true;
    for (const x of await SS.store.list().catch(() => [])) if (found(await projectOf(x.id))) return true; // « Garder les deux » : la copie a un autre identifiant
    return false;
  }

  /** Idées de noms en un toucher : scènes, puis musiciens par type. */
  const NAME_IDEAS = ['Pré-refrain', 'Solo', 'Break', 'Refrain final', 'Couplet calme', 'Montée'];
  const MU_IDEAS = {
    drums: ['Batterie jazz', 'Percussions', 'Boîte à rythmes'],
    bass: ['Contrebasse', 'Basse synthé', 'Basse fretless'],
    keys: ['Piano', 'Orgue', 'Rhodes', 'Synthé'],
    pad: ['Cordes', 'Nappe chaude', 'Chœurs'],
    horns: ['Section', 'Trompette', 'Saxophone'],
    guitar: ['Guitare folk', 'Guitare rythmique', 'Guitare solo'],
  };
  /**
   * Feuille Renommer (scène ou musicien) : le nom, quelques idées en un toucher, OK (grisé si le nom est vide ou déjà
   * pris). o = { what : « la scène » | « le musicien », cur, ideas, taken(nom), act : action du OK, id }.
   */
  function nameSheet(o) {
    closeSheet();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    const ideas = o.ideas.filter((x) => x !== o.cur && !o.taken(x)).slice(0, 5);
    el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Renommer ${o.what}"><h3>Renommer ${o.what}</h3>
      <input class="ph-name" id="phName" type="text" maxlength="${P.NAME_MAX}" value="${esc(o.cur)}" aria-label="Nom" autocomplete="off" enterkeyhint="done">
      <div class="ph-ideas">${ideas.map((x) => `<button data-act="nameidea" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div class="ph-btns2"><button class="ph-more" data-act="sheetno">Annuler</button><button class="ph-next" data-act="${o.act}" data-id="${esc(o.id)}">OK</button></div></div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
    const inp = el.querySelector('#phName');
    const ok = el.querySelector(`[data-act="${o.act}"]`);
    const check = () => (ok.disabled = !P.cleanName(inp.value) || o.taken(inp.value));
    inp.addEventListener('input', check);
    inp.addEventListener('keydown', (e) => e.key === 'Enter' && !ok.disabled && ok.click());
    check();
    inp.focus();
    inp.select();
  }
  const renameSheet = (id) => nameSheet({ what: 'la scène', cur: P.sceneType(id, S.recipe).label, ideas: NAME_IDEAS, taken: (x) => P.nameTaken(S.recipe, id, x), act: 'screnok', id });
  const renameMusSheet = (id) => nameSheet({ what: 'le musicien', cur: P.playerInfo(id, S.recipe).label, ideas: MU_IDEAS[P.kindOf(id)] || [], taken: (x) => P.playerNameTaken(S.recipe, id, x), act: 'murenok', id });
  /* ---------- Copier la partie du musicien ouvert vers d'autres scènes (⧉) ---------- */
  /** Ce que joue un musicien dans une scène, en quelques mots (Ma version, longueur de piste). */
  function partWords(mu, sc) {
    const r = S.recipe;
    const p = P.partLabel(r, mu, sc);
    if (!p.plays) return p.name;
    const n = P.loopOf(r, mu, sc);
    return P.editOf(r, mu, sc) ? `Ma version (${p.name} retouché)${n > 1 ? `, ${n} mesures en boucle` : ''}` : p.id ? p.name : `Modèle : ${p.name}`;
  }
  function copySheet() {
    closeSheet();
    const r = S.recipe;
    const { mu, sc } = S.cell;
    S.copySel = [];
    const n = P.loopOf(r, mu, sc);
    const rows = P.sceneTypes(r).map((t) => {
      const lb = esc(P.sceneType(t, r).label);
      const col = P.sceneType(t, r).color;
      if (t === sc) return `<div class="ph-cpsc me" style="--sc:${col}"><span>${lb}<small>la partie copiée</small></span></div>`;
      const short = P.partLabel(r, mu, sc).plays && P.fitLoop(n, P.barsOf(t, r)) < n;
      const lost = P.editOf(r, mu, t) && P.partLabel(r, mu, t).plays;
      const sub = lost ? '<small class="warn">Ma version, sera remplacée</small>' : `<small>${esc(partWords(mu, t))}${short ? ' · piste raccourcie' : ''}</small>`;
      return `<button class="ph-cpsc" style="--sc:${col}" data-act="copysc" data-sc="${esc(t)}" aria-pressed="false"><span>${lb}${sub}</span><i class="ck"></i></button>`;
    }).join('');
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet ph-cpsheet" role="dialog" aria-label="Copier vers une autre scène"><h3>Copier ${esc(P.playerInfo(mu, r).label)} · ${esc(P.sceneType(sc, r).label)} vers…</h3>
      <div class="ph-meta">${esc(partWords(mu, sc))}</div><div class="ph-cplist">${rows}</div>
      <button class="ph-next" data-act="copyok" disabled>Copier</button><button class="ph-more" data-act="sheetno">Annuler</button></div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
  }
  function copyToggle(b) {
    const t = b.dataset.sc;
    S.copySel = S.copySel.includes(t) ? S.copySel.filter((x) => x !== t) : [...S.copySel, t];
    b.classList.toggle('on', S.copySel.includes(t));
    b.setAttribute('aria-pressed', S.copySel.includes(t));
    const ok = $('[data-act="copyok"]');
    const k = S.copySel.length;
    ok.disabled = !k;
    ok.textContent = !k ? 'Copier' : k === 1 ? `Copier vers ${P.sceneType(S.copySel[0], S.recipe).label}` : `Copier vers ${k} scènes`;
  }
  /** Copie, puis ouvre la scène visée s'il n'y en a qu'une ; un bandeau propose d'annuler. */
  function copyDo() {
    const r = S.recipe;
    const { mu, sc } = S.cell;
    const to = S.copySel || [];
    if (!to.length) return;
    P.copyPart(r, mu, sc, to);
    closeSheet();
    S.padProj = null;
    if (to.length === 1) {
      S.cell = { ...S.cell, sc: to[0] };
      S.page = 0;
    }
    render();
    if (play && play.id === DRAFT) playDraft(S.cell.sc);
    S.copyFrom = { mu, sc }; // pour l'historique : ↶ ramène sur la scène copiée
    copyToast(to.length === 1 ? `Copiée depuis ${P.sceneType(sc, r).label}` : `Copiée vers ${to.length} scènes`);
  }
  function copyToast(txt) {
    document.querySelectorAll('.ph-toast').forEach((x) => x.remove());
    clearTimeout(S.toastT);
    const el = document.createElement('div');
    el.className = 'ph-toast';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span>${esc(txt)}</span><button data-act="copyundo">Annuler</button>`;
    document.body.appendChild(el);
    S.toastT = setTimeout(() => el.remove(), 6000);
  }
  function copyUndo() {
    document.querySelectorAll('.ph-toast').forEach((x) => x.remove());
    const top = hist.undo[hist.undo.length - 1];
    if (top && top.kind === 'copy') doUndo(); // sinon, autre chose a été fait depuis : ↶ reste là pour ça
  }
  /*
   * Annuler / Rétablir (js/phonehist.js) : ↶ dans la barre du haut de tous les écrans de la chanson en cours, ↷ seulement
   * après un ↶. Après chaque geste (toucher, fin de glissé, curseur lâché), un point d'arrêt garde l'état d'avant si la
   * recette a changé. Doigt tenu sur ↶ : l'historique. Il repart à zéro à chaque chanson ouverte.
   */
  const H = SS.phoneHist;
  const HIST_NAMES = {
    mu: (id, r) => (P.playerInfo(id, r) || { label: id }).label,
    sc: (id, r) => (P.sceneType(id, r) || { label: id }).label,
    key: (r) => P.keyLabel(r),
  };
  let hist = H.create(null, HIST_NAMES);
  function histReset() {
    hist = H.create(S.recipe, HIST_NAMES);
    S.recTook = false;
    hideToast();
    updateUR();
  }
  function urHtml() {
    const u = hist.undo.length;
    return `<button class="ph-urb" data-act="undo" aria-label="Annuler"${u ? '' : ' disabled'}>↶</button>${hist.redo.length ? '<button class="ph-urb" data-act="redo" aria-label="Rétablir">↷</button>' : ''}`;
  }
  function updateUR() {
    const el = $('#phTop .ph-ur');
    const html = urHtml();
    if (!el || el.childElementCount === (html.match(/<button/g) || []).length && el.querySelector('button').disabled === html.includes('disabled')) return;
    el.innerHTML = html;
    saver.paint();
  }
  /** Ce que le geste a fait, pour l'historique (le libellé par défaut vient de ce qui a changé dans la recette). */
  function histInfo(act) {
    const v = view();
    const r = S.recipe;
    if (S.recTook) return { label: 'Prise enregistrée (●)' };
    if (act === 'clear') return { label: 'Effacer' };
    if (act === 'catch') return { label: 'Rattraper' };
    if (act === 'smpmode') return { label: 'Boucle | Tranches | Instrument' };
    if (act === 'smproot') return { label: 'Note du son' };
    if (act === 'smpjeu') return { label: 'Jeu du Sampler' };
    if (act === 'smporig') return { label: 'Tonalité de la boucle' };
    if (act === 'micok') return { label: 'Son du Sampler' };
    if (act === 'cutok') return { label: 'Tranches au doigt' };
    if (act === 'smpimport') return { label: 'Son du Sampler' };
    if (act === 'rpalt' || act === 'rpkeep') return { label: 'Accord vérifié' };
    if (act === 'rpgo') return { label: 'Reprise' };
    if (act === 'trimok') return { label: 'Son rogné' };
    if (act === 'reset') return { label: 'Revenir au motif' };
    if (act === 'len') return { label: 'Longueur de la piste' };
    if (act === 'motif' && S.cell) {
      const pl = P.partLabel(r, S.cell.mu, S.cell.sc);
      return { label: pl.id === 'off' ? 'Ne joue pas' : `Motif : ${pl.name}` };
    }
    if ((act === 'vary' || act === 'varyok') && S.cell) return { label: `🎲 Varier : ${P.partLabel(r, S.cell.mu, S.cell.sc).name}` };
    if (act === 'mxen') return { label: `${P.sceneType(S.mxSel, r).label} : ${P.ENERGIES.find(([n]) => n === P.levelOf(r, S.mxSel))[1]}` };
    if (act === 'brkset') return { label: 'Break' };
    if (act === 'crash') return { label: 'Crash' };
    if (act === 'copyok') return { label: 'Copie vers une autre scène', kind: 'copy', cell: S.copyFrom };
    if (act === 'tempo' || act === 'tap' || act === 'slider') return { merge: 'tempo' };
    if (act === 'rep') return { merge: 'rep', label: 'Répétitions' };
    if (act === 'scbars') return { merge: 'bars', label: 'Mesures de la scène' };
    if (act === 'dkeep') return { label: 'Ordre joué en Direct' };
    if (act === 'lytype' || (v === 'paroles' && !/^ly/.test(act))) return { label: 'Paroles', merge: 'lyrics' };
    if (act === 'lysing') return { label: 'Mélodie des paroles' };
    if (act === 'lyfit') return { label: 'Mélodie calée' };
    if (act === 'chlen') return { label: 'Longueur des accords' };
    if (act === 'tenue') return { label: 'Tenue' };
    if (act === 'padkit') return { label: 'Son du pad' };
    if (act === 'arprate' || act === 'arpoct') return { label: 'Vitesse et octaves' };
    if (act === 'flanger' || act === 'flangerk') return { label: 'Flanger' };
    if (v === 'partie' && S.tab === 'pas') return { label: 'Pas', group: 'pas' };
    if (v === 'partie' && S.tab === 'jouer') return { label: 'Jouer' };
    return {};
  }
  /** Point d'arrêt après un geste ; rien pendant une prise ● (elle compte pour une étape, quand elle s'arrête). */
  function checkpoint(act) {
    if (!S.recipe) {
      if (hist.cur !== null) hist = H.create(null, HIST_NAMES);
      return;
    }
    if (S.rec) {
      S.recTook = S.recTook || hist.cur !== JSON.stringify(S.recipe);
      return;
    }
    const info = histInfo(act);
    S.recTook = false;
    S.copyFrom = null;
    const changed = H.mark(hist, S.recipe, info);
    if (changed) {
      const top = hist.undo[hist.undo.length - 1];
      if (top && info.kind) top.kind = info.kind;
    }
    updateUR();
    saver.touch(act);
    if (changed) editHeard(act);
  }
  /** Tempo, Pistes, Scènes : un changement pendant l'écoute ; elle reprend avec lui là où elle en est. */
  let edTimer = null;
  function editHeard(act) {
    if (!play || play.id !== DRAFT || !['tempo', 'musiciens', 'scenes'].includes(view()) || /^snd/.test(act)) return; // un son : sndApply s'en charge
    clearTimeout(edTimer);
    edTimer = setTimeout(() => tabs.is(view()) && replay(), 500);
  }
  /** Remet la recette d'une étape : l'écran ouvert reste, sauf s'il montre ce qui n'existe plus. */
  function histApply(res, way) {
    if (!res) return;
    S.recipe = res.recipe;
    P.useMeter(S.recipe);
    S.padProj = null;
    S.warm = null;
    clearTimeout(relTimer);
    const r = S.recipe;
    const v = view();
    if (v === 'partie' && way === 'undo' && res.entry.cell) S.cell = { ...res.entry.cell }; // copie annulée : retour sur la scène copiée
    const has = (mu, sc) => P.players(r).some((m) => m.id === mu) && r.scenes.includes(sc);
    if (v === 'partie' && !has(S.cell.mu, S.cell.sc)) history.replaceState(history.state, '', '#parties');
    if (v === 'paroles' && !r.scenes.includes(S.lySc)) history.replaceState(history.state, '', '#scenes');
    if (v === 'accords' && !r.scenes.includes(S.chSc)) history.replaceState(history.state, '', '#scenes');
    saver.touch('undo');
    if (S.scSel != null && S.scSel >= r.scenes.length) S.scSel = null;
    if (S.muSel && !(r.mus[S.muSel] && r.mus[S.muSel].on)) S.muSel = null;
    render();
    const e = res.entry;
    toast(`${way === 'undo' ? '↶' : '↷'} ${e.label} ${way === 'undo' ? 'annulé' : 'rétabli'}`, null, e.sub);
    if (play && play.id === DRAFT) {
      const vv = view();
      if (vv === 'partie' || vv === 'accords' || vv === 'paroles') playDraft(loopSc());
      else replay();
    }
  }
  const doUndo = () => histApply(H.undo(hist), 'undo');
  const doRedo = () => histApply(H.redo(hist), 'redo');
  /** Bulle en bas : un texte, un détail (Musicien · Scène) et, si act, un bouton « Annuler ». */
  function toast(txt, act, sub = '') {
    hideToast();
    const el = document.createElement('div');
    el.className = 'ph-toast';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span class="ph-toastt">${esc(txt)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}${act ? `<button data-act="${act}">Annuler</button>` : ''}`;
    document.body.appendChild(el);
    S.toastT = setTimeout(() => el.remove(), act ? DEL_MS : 2500);
  }
  function hideToast() {
    clearTimeout(S.toastT);
    document.querySelectorAll('.ph-toast').forEach((x) => x.remove());
  }
  /** Doigt tenu sur ↶ : l'historique ; toucher une ligne y revient (les lignes grisées peuvent être rétablies). */
  function histSheet() {
    closeSheet();
    const rows = H.rows(hist);
    if (!rows.length) return;
    const ago = (t) => {
      const m = Math.round((Date.now() - t) / 60000);
      return m < 1 ? 'à l’instant' : `${m} min`;
    };
    const color = (mu) => (mu && P.playerInfo(mu, S.recipe) ? P.playerInfo(mu, S.recipe).color : 'var(--c-muted)');
    const line = (x) => {
      const label = x.group && x.n > 1 ? `${x.n} pas changés` : x.label;
      const n = x.state === 'now' ? null : x.steps;
      return `<button class="ph-hi ${x.state}"${n == null ? ' disabled' : ` data-act="histgo" data-n="${n}"`} style="--mc:${color(x.mu)}"><i></i><span class="t">${esc(label)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span><span class="w">${ago(x.at)}</span></button>`;
    };
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet ph-hist" role="dialog" aria-label="Historique"><h3>Historique</h3><div class="ph-hilist">${rows.map(line).join('')}
      <button class="ph-hi origin" data-act="histgo" data-n="${hist.undo.length}"${hist.undo.length ? '' : ' disabled'}><span class="t">Ouverture de la chanson</span></button></div></div>`;
    el.addEventListener('click', (e) => e.target === el && closeSheet());
    document.body.appendChild(el);
  }
  let urHold = null;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.ph-urb[data-act="undo"]');
    if (!b) return;
    clearTimeout(urHold);
    urHold = setTimeout(() => {
      urHold = 'held';
      histSheet();
    }, 500);
  });
  const urLift = () => urHold !== 'held' && clearTimeout(urHold);
  document.addEventListener('pointerup', urLift);
  document.addEventListener('pointercancel', urLift);
  document.addEventListener('contextmenu', (e) => e.target.closest('.ph-urb') && e.preventDefault());
  // le toucher qui a ouvert l'historique ne compte pas comme ↶
  document.addEventListener('click', (e) => {
    if (urHold === 'held' && e.target.closest('.ph-urb')) {
      urHold = null;
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }, true);

  /*
   * Supprimer une chanson : elle quitte la liste tout de suite, et une bulle propose « Annuler » pendant 6 s.
   * Elle n'est vraiment effacée (avec ses versions) qu'à la fin de ce délai, ou quand on quitte la page.
   */
  const DEL_MS = 6000;
  function delLater(s) {
    delNow(); // une suppression précédente encore en attente part tout de suite
    if (play && play.id === s.id) stopPlay();
    const i = S.songs.findIndex((x) => x.id === s.id);
    S.delPending = { id: s.id, sel: S.sel, timer: setTimeout(delNow, DEL_MS) };
    if (S.sel === s.id) S.sel = (S.songs[i + 1] || S.songs[i - 1] || {}).id || null; // la voisine est sélectionnée
    S.songs = S.songs.filter((x) => x.id !== s.id);
    renderHome();
    renderFoot();
    toast(`« ${s.title} » supprimée`, 'delundo');
  }
  async function delNow() {
    const d = S.delPending;
    if (!d) return;
    clearTimeout(d.timer);
    S.delPending = null;
    await SS.store.remove(d.id).catch((e) => console.warn('suppression', e));
  }
  function delUndo() {
    const d = S.delPending;
    hideToast();
    if (!d) return;
    clearTimeout(d.timer);
    S.delPending = null;
    S.sel = d.id;
    loadSongs();
  }
  window.addEventListener('pagehide', delNow);
  window.addEventListener('pagehide', () => {
    S.rec = false; // une prise en cours compte
    saver.touch();
  });
  window.addEventListener('pagehide', () => S.snd && S.snd.home && closeSheet());
  function closeSheet() {
    if (S.exp) S.exp.abort(); // un calcul d'audio en cours s'arrête avec sa feuille
    S.exp = null;
    document.querySelectorAll('.ph-veil').forEach((x) => x.remove());
    if (play && play.id === saver.VER) stopPlay(); // écoute d'une version
    if (S.snd && S.snd.home) {
      const { home } = S.snd;
      S.snd = null;
      if (home.dirty) sndSave(home);
    }
  }

  /* ---------- Chanson pas enregistrée (js/phoneunsaved.js) ---------- */
  /** Entrées de l'historique à remonter jusqu'à l'accueil. */
  const stepsBack = () => depth();
  /** L'enregistrement a échoué : on reste sur l'écran, avec la chanson. */
  function failSheet(proj, e) {
    closeSheet();
    S.failProj = proj;
    const full = SS.store.isFull(e);
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet ph-failsheet" role="alertdialog" aria-label="Chanson pas enregistrée"><h3>Chanson pas enregistrée</h3><div class="ph-meta">${esc(U.why(e))}.</div>
      ${full ? '<button class="ph-next" data-act="unfree">Libérer de la place</button>' : ''}<button class="ph-more" data-act="unfile">Enregistrer un fichier</button><button class="ph-more" data-act="create">Réessayer</button></div>`;
    el.addEventListener('click', (ev) => ev.target === el && closeSheet());
    document.body.appendChild(el);
  }
  /** « Titre (2) », ou le premier numéro libre. */
  function copyTitle(s) {
    const base = (s.title || 'Chanson').replace(/ \(\d+\)$/, '');
    let n = 2;
    const taken = [...S.songs, ...U.list()].map((x) => x.title); // et les chansons en attente
    while (taken.includes(`${base} (${n})`)) n++;
    return `${base} (${n})`;
  }
  /** La chanson modifiée ici a aussi été enregistrée par une autre page (ordinateur) depuis qu'on l'a ouverte. */
  function elsewhereSheet(title) {
    closeSheet();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet ph-elsesheet" role="alertdialog" aria-label="Chanson modifiée ailleurs"><h3>Chanson modifiée ailleurs</h3><div class="ph-meta">« ${esc(title)} » a changé dans un autre onglet.</div>
      <button class="ph-next" data-act="createboth">Garder les deux</button><button class="ph-more" data-act="createreplace">Remplacer</button></div>`;
    el.addEventListener('click', (ev) => ev.target === el && closeSheet());
    document.body.appendChild(el);
  }
  /** Bandeaux de l'accueil : une chanson en attente chacun. */
  function unsavedHtml() {
    const l = U.list().filter((x) => !x.pend); // pend : en cours d'enregistrement
    if (!l.length) return '';
    return `<div class="ph-unsaved">${l.map((x) => `<div role="status"><span><b>${esc(x.title)}</b><small>Pas enregistrée</small></span><button data-act="unresume" data-id="${esc(x.id)}">Reprendre</button><button class="x" data-act="undrop" data-id="${esc(x.id)}" aria-label="Abandonner « ${esc(x.title)} »">✕</button></div>`).join('')}</div>`;
  }
  /** Rouvre une chanson en attente, à l'écran où l'enregistrement a échoué. */
  async function resumeUnsaved(id) {
    const it = U.get(id);
    if (!it) return renderHome();
    await delNow();
    hideToast();
    if (it.looper) return SS.phoneWheel && SS.phoneWheel.isWheel(it.looper) ? openWheel(null, it.looper) : openLooper(null, it.looper);
    if (!(await pcSource(it.recipe, it.id))) return toast('La chanson de l’ordinateur est introuvable');
    stopPlay();
    S.recipe = JSON.parse(JSON.stringify(it.recipe));
    S.scSel = null;
    S.muSel = null;
    S.mix = it.mix || { mute: [], solo: [] };
    saver.resume(S.songs.find((s) => s.id === it.id), it);
    histReset();
    go(tabs.is(it.view) ? it.view : 'mix');
  }
  function dropUnsaved(id) {
    S.dropped = U.drop(id);
    renderHome();
    if (S.dropped) toast(`« ${S.dropped.title} » abandonnée`, 'undropundo');
  }

  /**
   * Partage un fichier par les moyens habituels du téléphone (mail, Drive, Bluetooth…) ; sans partage de fichier, il est
   * téléchargé (comme « Enregistrer » sur l'ordinateur, js/project.js).
   */
  async function shareFile(blob, name, title) {
    const file = new File([blob], name, { type: blob.type });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], title });
    } catch (e) {
      if (e.name === 'AbortError') return; // partage annulé
      console.warn('partage indisponible, téléchargement', e);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** Formats d'export d'une chanson : audio (WAV), MIDI, ou le fichier du projet que l'ordinateur ouvre. */
  const FORMATS = [
    { id: 'wav', ic: '🎧', label: 'Audio', ext: '.wav', tip: 'Toute la chanson mixée, en WAV 16 bits 44,1 kHz : à écouter partout, ou à envoyer. Calculée sur le téléphone, quelques secondes à une minute.' },
    { id: 'mid', ic: '🎹', label: 'MIDI', ext: '.mid', tip: 'Les notes de chaque musicien, une piste par musicien, pour un autre logiciel de musique.' },
    { id: 'ss', ic: '💻', label: 'Fichier StepSeq', ext: SS.FILE_EXT, tip: 'La chanson complète, à ouvrir sur l’ordinateur par « Ouvrir un fichier… ».' },
  ];
  const FMT_KEY = 'stepseq.phone.exportFormat';
  const DEST_KEY = 'stepseq.phone.exportDest'; // Où : phone | drive
  function lastDest() {
    try {
      return hasDrive() && localStorage.getItem(DEST_KEY) === 'drive' ? 'drive' : 'phone';
    } catch (e) {
      return 'phone';
    }
  }
  function pickDest(d) {
    S.dest = d;
    try {
      localStorage.setItem(DEST_KEY, d);
    } catch (e) {}
    document.querySelectorAll('.ph-dest button').forEach((x) => {
      x.classList.toggle('on', x.dataset.d === d);
      x.setAttribute('aria-pressed', x.dataset.d === d);
    });
    const go = $('[data-act="expok"]');
    if (go) go.textContent = d === 'drive' ? 'Envoyer sur Drive' : 'Exporter';
    if (d === 'drive') SS.gdrive.preload(); // la fenêtre Google s'ouvrira tout de suite au toucher
  }
  function lastFormat() {
    try {
      const f = localStorage.getItem(FMT_KEY);
      return FORMATS.some((x) => x.id === f) ? f : 'wav';
    } catch (e) {
      return 'wav';
    }
  }
  /** Feuille Exporter : le format (le dernier choisi est retenu), puis Exporter. */
  function exportSheet(s) {
    closeSheet();
    S.fmt = lastFormat();
    S.dest = lastDest();
    if (S.dest === 'drive') SS.gdrive.preload();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet" role="dialog" aria-label="Exporter"><h3>Exporter « ${esc(s.title)} »</h3>
      ${hasDrive() ? `<div class="ph-destbox"><div class="ph-lbl">Où</div><div class="ph-seg ph-dest">${[['phone', 'Téléphone'], ['drive', '☁ Drive']].map(([d, l]) => `<button data-act="dest" data-d="${d}" class="${d === S.dest ? 'on' : ''}" aria-pressed="${d === S.dest}">${l}</button>`).join('')}</div><div class="ph-lbl">Quoi</div></div>` : ''}
      <div class="ph-fmts">${FORMATS.map((f) => `<div class="ph-fmt${f.id === S.fmt ? ' on' : ''}" data-f="${f.id}"><button data-act="fmt" data-f="${f.id}" aria-pressed="${f.id === S.fmt}"><span class="ic">${f.ic}</span><span><b>${f.label}</b><i>${esc(f.ext)}</i></span></button></div>`).join('')}</div>
      <label class="ph-sndjoin" hidden><input type="checkbox" id="phSndJoin"><span><b>Joindre mes sons</b><small id="phSndJoinInfo"></small></span></label>
      <div class="ph-expwait" hidden><div class="ph-meta" id="phExpMsg"></div><div class="ph-prog"><i id="phExpBar"></i></div></div>
      <button class="ph-next" data-act="expok" data-id="${esc(s.id)}">${S.dest === 'drive' ? 'Envoyer sur Drive' : 'Exporter'}</button><button class="ph-more" data-act="expno">Annuler</button></div>`;
    el.querySelectorAll('.ph-fmt').forEach((row) => row.appendChild(SS.helpTip(FORMATS.find((f) => f.id === row.dataset.f).tip, row.dataset.f)));
    el.addEventListener('click', (e) => e.target === el && !S.exp && closeSheet());
    document.body.appendChild(el);
    el.querySelector('.ph-sndjoin span').appendChild(SS.helpTip('Les sons de « Mes sons » que la chanson utilise (micro, kits, sons importés) vont avec le fichier StepSeq (.stepseq.zip), ou à côté sur Drive : la chanson les retrouve sur l’ordinateur ou un autre téléphone. Ne joins que des sons que tu as le droit de partager.', 'Joindre mes sons'));
    sndJoinCheck(s.id);
  }
  /** La case « Joindre mes sons » : seulement pour le fichier StepSeq d'une chanson qui utilise des sons de Mes sons. */
  async function sndJoinCheck(id) {
    S.sndJoin = null;
    try {
      const proj = SS.normalizeProject(JSON.parse(await SS.store.get(id)));
      const sum = SS.songSounds.soundsOf(proj).length ? await SS.songSounds.summary(proj) : null;
      S.sndJoin = sum && sum.count ? sum : null;
    } catch (e) {
      S.sndJoin = null;
    }
    const row = $('.ph-sndjoin');
    if (!row) return;
    if (S.sndJoin) $('#phSndJoinInfo').textContent = `${S.sndJoin.count} son${S.sndJoin.count > 1 ? 's' : ''} · ${SS.songSounds.mb(S.sndJoin.bytes)}`;
    row.hidden = !(S.sndJoin && S.fmt === 'ss');
  }
  function pickFormat(f) {
    S.fmt = f;
    try {
      localStorage.setItem(FMT_KEY, f);
    } catch (e) {}
    document.querySelectorAll('.ph-fmt').forEach((row) => {
      row.classList.toggle('on', row.dataset.f === f);
      row.querySelector('button').setAttribute('aria-pressed', row.dataset.f === f);
    });
    const join = $('.ph-sndjoin');
    if (join) join.hidden = !(S.sndJoin && f === 'ss');
  }
  /** Exporte la chanson au format choisi, puis la partage. L'audio se calcule d'abord (barre, Annuler). */
  async function exportSong(id) {
    const s = S.songs.find((x) => x.id === id);
    const drive = S.dest === 'drive' && hasDrive();
    const wait = $('.ph-expwait');
    const msg = $('#phExpMsg');
    const bar = $('#phExpBar');
    const busy = (m) => {
      if (wait) wait.hidden = false;
      document.querySelectorAll('.ph-fmts, .ph-destbox, .ph-sndjoin, [data-act="expok"]').forEach((x) => (x.hidden = true));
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
    const fmt = S.fmt || 'wav';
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
    if (play) stopPlay();
    const show = (p) => {
      if (msg) msg.textContent = `Calcul de l’audio… ${Math.round(p * 100)} %`;
      if (bar) bar.style.width = `${Math.round(p * 100)}%`;
    };
    busy('');
    show(0);
    const ctrl = (S.exp = new AbortController());
    let res;
    try {
      res = await SS.render.exportAudio(proj, { range: 'song', bits: 16, sampleRate: 44100 }, { onProgress: show, signal: ctrl.signal });
    } catch (e) {
      if (e.name !== 'AbortError') console.warn('export audio', e);
      if (S.exp === ctrl) S.exp = null;
      if (e.name !== 'AbortError' && msg) msg.textContent = e.unsupported ? `Pas d’audio : ${e.message}` : 'L’audio n’a pas pu être calculé.';
      return;
    }
    if (S.exp !== ctrl) return;
    S.exp = null;
    const f = res.files[0];
    if (drive) return toDrive(proj, text, { wav: f.data });
    closeSheet();
    return shareFile(new Blob([f.data], { type: 'audio/wav' }), `${f.name.replace(/ - master\.wav$/, '')}.wav`, s.title);
  }

  /** Feuille Renommer pour une chanson : seul le titre change, la chanson garde sa place dans la liste. */
  function renameSongSheet(s) {
    const taken = (x) => S.songs.some((o) => o.id !== s.id && o.title.toLowerCase() === P.cleanName(x).toLowerCase());
    const others = S.songs.map((o) => o.title);
    const ideas = [];
    for (let k = 0; k < 12 && ideas.length < 3; k++) {
      const n = SS.songName.invent(others.concat(ideas));
      if (n.length <= P.NAME_MAX && !ideas.includes(n)) ideas.push(n);
    }
    nameSheet({ what: 'la chanson', cur: s.title, ideas, taken, act: 'songrenok', id: s.id });
  }
  async function renameSong(id, name) {
    const s = S.songs.find((x) => x.id === id);
    const title = P.cleanName(name);
    if (!s || !title) return;
    closeSheet();
    if (title === s.title) return;
    try {
      const data = JSON.parse(await SS.store.get(id));
      data.title = title;
      const json = JSON.stringify(data, null, 1); // même forme que SS.serialize
      await SS.store.keepVersion(id);
      await SS.store.put(data, json, { touch: false }); // la chanson garde sa place dans la liste
    } catch (e) {
      console.warn('renommer', e);
      return toast(`Pas renommée : ${U.why(e).toLowerCase()}`);
    }
    if (play && play.id === id) play.title = title;
    await loadSongs();
    renderFoot();
  }

  /* ---------- Écoute ---------- */
  const RATE = 24000; // fréquence du rendu de l'écoute : moitié moins de calcul qu'à 48 kHz (aigus jusqu'à 12 kHz)
  let pl = null;
  const player = () => pl || (pl = SS.phonePlayer.create());
  /* ---------- Direct (js/phonedirect.js) ---------- */
  /** Lancer les scènes en direct : chaque type de scène est calculé d'avance en boucle, avec la recette de l'ouverture. */
  function openDirect() {
    const r = S.recipe;
    if (!r || !r.scenes.length) return;
    stopPlay();
    const snap = JSON.parse(JSON.stringify(r));
    const mix = JSON.parse(JSON.stringify(S.mix));
    const first = P.build(snap, { id: 'telephone', title: 'Écoute' });
    const beats = first ? Math.max(1, Math.round(SS.stepsPerBar(first) / SS.stepsPerBeat(first))) : 4;
    history.pushState(null, '', '#direct');
    SS.phoneDirect.open({
      ctx: player().ctx,
      beats,
      scenes: [...new Set(snap.scenes)].map((id) => ({ key: id, label: P.sceneType(id, snap).label, color: P.sceneType(id, snap).color, bars: P.barsOf(id, snap) })),
      render: (key, signal, onPc) => {
        const proj = P.listenMix(P.build(snap, { id: 'telephone', title: 'Écoute' }), mix);
        const sc = proj && P.sceneIn(proj, key);
        if (!sc) return Promise.resolve(null);
        proj.playMode = 'song';
        SS.loadScene(proj, sc.id, { commit: false });
        return SS.preListen.render(proj, 'scene', 0, { signal, ctx: player().ctx, fed: () => {}, sampleRate: RATE, onProgress: onPc });
      },
      onKeep: (order) => {
        if (!P.setOrder(S.recipe, order)) return;
        S.scSel = null;
        sceneChanged();
        toast('Ordre des scènes remplacé par ce que tu as joué', 'undo', '↶ pour revenir');
      },
      onClose: (user) => user && location.hash === '#direct' && history.back(),
    });
  }
  window.addEventListener('popstate', () => {
    if (SS.phoneDirect.isOpen() && location.hash !== '#direct') SS.phoneDirect.close();
  });
  /* ---------- Looper (js/phonelooper.js) ---------- */
  /** Ouvre le Looper : une nouvelle chanson (id null) ou une chanson du Looper de « Mes chansons ». */
  async function openLooper(id, unsaved = null) {
    stopPlay();
    clearTimeout(quietTimer); // pas de mise en veille du moteur pendant qu'on joue au Looper
    let project = unsaved; // pas enregistrée la dernière fois (js/phoneunsaved.js)
    if (id) {
      project = await projectOf(id);
      if (!project) return toast('Chanson introuvable');
    }
    const used = new Set(S.songs.map((x) => x.title));
    let n = 1;
    while (used.has('Looper ' + n)) n++;
    history.pushState(null, '', '#looper');
    SS.phoneLooper.open({
      project,
      title: 'Looper ' + n,
      onClose: (saved) => {
        if (location.hash === '#looper') history.back();
        if (saved) S.sel = saved;
        loadSongs();
      },
    });
  }
  // bulles du Looper : dans sa fenêtre (une fenêtre modale passe au-dessus du reste de la page)
  if (SS.phoneLooper) {
    SS.phoneLooper.toast = (msg) => {
      toast(msg);
      const dlg = document.querySelector('.lp-dialog[open]');
      const el = document.querySelector('.ph-toast');
      if (dlg && el) dlg.append(el);
    };
  }
  // Retour du téléphone : ferme le Looper
  window.addEventListener('popstate', () => {
    if (SS.phoneLooper && SS.phoneLooper.isOpen() && location.hash !== '#looper') SS.phoneLooper.close();
  });

  /* ---------- Rhythm Wheel (js/phonewheel.js) ---------- */
  /** Ouvre la Rhythm Wheel : une nouvelle (id null) ou une chanson de « Mes chansons ». */
  async function openWheel(id, unsaved = null) {
    stopPlay();
    clearTimeout(quietTimer);
    let project = unsaved;
    if (id) {
      project = await projectOf(id);
      if (!project) return toast('Chanson introuvable');
      const s = S.songs.find((x) => x.id === id);
      if (s) SS.store.adopt(id, s.saved || s.updated);
    }
    const used = new Set(S.songs.map((x) => x.title));
    let n = 1;
    while (used.has('Rhythm Wheel ' + n)) n++;
    history.pushState(null, '', '#wheel');
    SS.phoneWheel.open({
      project,
      title: 'Rhythm Wheel ' + n,
      send: sender,
      onClose: (saved, then) => {
        if (saved) S.sel = saved;
        // un envoi (Looper) ouvre son écran : seulement une fois revenu à l'accueil
        if (then) window.addEventListener('popstate', () => loadSongs().then(then), { once: true });
        if (location.hash === '#wheel') history.back();
        if (!then) loadSongs();
      },
    });
  }
  if (SS.phoneWheel) SS.phoneWheel.toast = (msg) => toast(msg);
  window.addEventListener('popstate', () => {
    if (SS.phoneWheel && SS.phoneWheel.isOpen() && location.hash !== '#wheel') SS.phoneWheel.close();
  });

  function stopPlay() {
    S.rec = false;
    S.counting = false;
    if (metro) metro.stop();
    if (!play) return;
    if (play.ctrl) play.ctrl.abort();
    if (play.next) play.next.abort();
    player().stop();
    if (soloLive) soloLive.drop();
    if (play.live) SS.audio.stop();
    play = null;
    if (SS.phoneWake) SS.phoneWake.hold(false);
    render();
  }
  /*
   * Clic (js/phoneclick.js) : il suit la scène en boucle de Jouer. Les tics d'avant le 1 (k < 0) sont ceux du décompte ;
   * ensuite il sonne si le Clic est allumé et qu'on est dans Jouer.
   */
  let metro = null;
  function startClic(me) {
    metro = metro || SS.phoneClick.create(player().ctx);
    const pt = () => SS.phoneClick.pattern(P.meterOf(S.recipe));
    metro.run(
      () => (play === me ? player().clock() : null),
      (k) => (k < 0 ? me.count && k >= -pt().ticks : S.clic && view() === 'partie' && S.tab === 'jouer'),
      () => P.meterOf(S.recipe)
    );
  }
  /*
   * Sound design : tant que la feuille des sons ou les Réglages d'un musicien sont ouverts, il joue seul, en direct
   * (js/phonelive.js) ; à la fermeture, le groupe revient.
   */
  const soloLive = SS.phoneLive && SS.phoneLive.create({ play: () => play, player: () => player(), swapStart: (p, sc) => swapStart(p, sc), rate: RATE, changed: (proj) => {
    if (proj && play) startPlay(play.id, proj, play.scene, { swap: true }); // feuille refermée avant le direct
    renderPlayer();
    sndStatus();
  } });
  function liveSync() {
    if (!soloLive || !play) return;
    const here = view() === 'partie' && S.sd.open && S.tab !== 'jouer' && S.tab !== 'pas' ? S.cell.mu : null;
    const want = S.snd && S.snd.live ? S.snd.id : here;
    if (want && P.kindOf(want) !== 'sampler') soloLive.on(want);
    else soloLive.off();
  }
  /*
   * Où commencer le calcul d'un son changé : un peu devant ce qu'on entend (le temps que le calcul démarre sur ce
   * téléphone), calé sur un temps. Tout recalculer depuis le début de la partie faisait attendre longtemps.
   */
  let sndLead = 2.5; // secondes, ajusté après chaque changement
  function swapStart(proj, scene) {
    const spb = SS.stepsPerBar(proj);
    let from = scene ? 0 : play.block;
    const sc = proj.scenes.find((x) => x.id === (scene || proj.song[from].scene));
    const total = Math.max(1, sc.bars * spb);
    const h = play.live ? SS.audio.heardPos() : null;
    const ps = play.live ? h && { step: h.step + (h.song ? h.song.rep * total : 0) } : player().pos();
    const ahead = (sndLead * SS.tempoOf(proj, sc)) / 15; // en pas
    let step = Math.ceil(((ps ? ps.step : 0) + ahead) / 4) * 4;
    if (scene) return { from, at: { step: step % total } };
    const len = total * proj.song[from].repeat;
    if (step >= len) {
      if (from + 1 < proj.song.length) (from += 1), (step = 0);
      else step = Math.max(0, len - total);
    }
    const t = Math.max(1, proj.scenes.find((x) => x.id === proj.song[from].scene).bars * spb);
    return { from, at: { rep: Math.floor(step / t), step: step % t } };
  }
  /*
   * Un son changé pendant l'écoute : la musique continue avec l'ancien calcul, et le nouveau prend le relais au même
   * endroit dès qu'il a assez d'avance (SS.phonePlayer : swap). Seule la suite est recalculée (swapStart).
   */
  function swapPlay(proj, scene) {
    const me = play;
    if (me.next) me.next.abort();
    const ctrl = (me.next = new AbortController());
    me.nextProj = proj;
    proj.playMode = 'song';
    const { from, at } = swapStart(proj, scene);
    SS.loadScene(proj, scene || proj.song[from].scene, { commit: false });
    let done = false;
    let last = null; // le calcul en cours : réessayé tant que la lecture n'est pas arrivée à son début
    const asked = performance.now();
    const retry = setInterval(() => (done || play !== me || me.next !== ctrl ? clearInterval(retry) : last && go(last)), 150);
    const go = (backing) => {
      if (done) return void player().fed();
      if (!last) sndLead = Math.max(1, Math.min(8, (performance.now() - asked) / 1000 + 1)); // délai de ce téléphone
      last = backing;
      if (play !== me || me.next !== ctrl || !player().swap(backing)) return;
      done = true;
      clearInterval(retry);
      me.ctrl.abort(); // l'ancien calcul ne sert plus
      me.ctrl = ctrl;
      me.next = null;
      me.proj = proj;
      me.scene = scene;
      tilt.loop = null; // Pencher : la boucle à part est à refaire
      renderPlayer();
      sndStatus();
    };
    SS.preListen.render(proj, scene ? 'scene' : 'song', from, { at, signal: ctrl.signal, ctx: player().ctx, fed: go, ready: go, sampleRate: RATE, trust: 0.75, margin: 3 }).then(go, (e) => {
      if (ctrl.signal.aborted) return;
      console.warn('nouveau son', e);
      me.next = null;
      sndStatus();
      toast('Le nouveau son n’a pas pu être calculé');
    });
    sndStatus();
  }
  async function startPlay(id, built = null, scene = null, { count = false, noSmp = false, swap = false, from = 0 } = {}) {
    if (swap && built && play && play.solo && play.id === id && !scene === !play.scene && soloLive.update(built)) return;
    if (swap && built && play && play.id === id && play.proj && play.calc == null && !play.live && !scene === !play.scene) {
      if (soloLive) soloLive.drop();
      return swapPlay(built, scene);
    }
    stopPlay();
    const s = S.songs.find((x) => x.id === id);
    const sec = built && scene ? P.typeIn(built, scene) : null; // type de la scène en boucle
    const me = (play = { id, title: s ? s.title : (built && built.title) || '', proj: null, block: scene ? 0 : from, scene, sec, calc: 0, ctrl: new AbortController(), live: false, count, noSmp: noSmp && !!scene });
    player().resume(); // dans le geste de l'utilisateur (politique autoplay)
    if (SS.phoneWake) SS.phoneWake.hold(true); // écran allumé pendant l'écoute
    render();
    let proj = built;
    if (!proj) {
      try {
        proj = SS.normalizeProject(JSON.parse(await SS.store.get(id)));
      } catch (e) {
        console.warn('lecture', e);
      }
    }
    if (play !== me) return;
    if (!proj || !proj.song || !proj.song.length) return stopPlay();
    me.block = from = scene ? 0 : Math.min(from, proj.song.length - 1); // écoute à partir d'une scène (ligne ▶)
    proj.playMode = 'song';
    SS.loadScene(proj, scene || proj.song[from].scene, { commit: false });
    me.proj = proj;
    renderPlayer();
    const onBlock = (i) => {
      if (play !== me) return;
      me.block = i;
      renderPlayer();
    };
    const onEnd = () => play === me && (S.snd && S.snd.live ? startPlay(id, me.proj, scene) : stopPlay());
    me.onEnd = onEnd;
    let started = false;
    const begin = (backing) => {
      if (started || play !== me || me.ctrl.signal.aborted) return;
      started = true;
      me.calc = null;
      const stepSec = backing.timeOf(0, 0, 1) - backing.timeOf(0, 0, 0);
      player().play(backing, { blocks: scene ? 0 : proj.song.length, block: from, onBlock, onEnd, lead: count && scene ? stepSec * P.STEPS : 0 }); // décompte : une mesure de silence (et de tics)
      if (scene) startClic(me);
      renderPlayer();
      liveSync();
    };
    // calcul impossible : lecture en direct par le moteur complet (comme avant)
    const live = () => {
      started = true;
      me.calc = null;
      me.live = true;
      if (S.counting) {
        S.counting = false; // lecture en direct : pas de décompte, la prise commence tout de suite
        if (view() === 'partie') renderPart();
      }
      const opts = scene ? {} : { song: { index: from, onBlock: (i) => proj.song[i] && proj.song[i].scene !== proj.current && SS.loadScene(proj, proj.song[i].scene, { commit: false }), onBlockVisible: onBlock, onEnd } };
      SS.audio.start(() => proj, () => {}, opts);
      renderPlayer();
    };
    SS.preListen.render(proj, scene ? 'scene' : 'song', from, {
      signal: me.ctrl.signal,
      ready: begin,
      onProgress: (pc) => {
        if (play !== me || started) return;
        me.calc = pc;
        renderPlayer();
      },
      ctx: player().ctx,
      fed: () => play === me && started && !me.live && player().fed(),
      sampleRate: RATE,
      trust: 0.75, // un téléphone ralentit quand l'écoute démarre : départ plus prudent que sur l'ordinateur
      margin: 3,
    }).then(begin, (e) => {
      if (me.ctrl.signal.aborted || play !== me || started) return;
      console.warn('écoute pré-calculée', e);
      live();
    });
  }

  /** Écoute la chanson en cours de création, en entier ou une scène en boucle (sceneType : type de scène). */
  /** Le passage d'une scène à la suivante : la scène (avec son break de fin), puis la suivante, une fois. */
  function playPassage(sc) {
    const next = nextScene(sc);
    if (!next) return playDraft(sc);
    const proj = P.listenMix(P.build(S.recipe, { id: 'telephone', title: 'Écoute' }), S.mix);
    if (!proj) return;
    const i = proj.song.findIndex((blk, k) => {
      return P.typeIn(proj, blk.scene) === sc && !!proj.song[k + 1] && P.typeIn(proj, proj.song[k + 1].scene) === next;
    });
    if (i < 0) return playDraft(sc);
    proj.song = proj.song.slice(i, i + 2).map((blk) => ({ ...blk, repeat: 1 }));
    startPlay(DRAFT, proj, null);
    if (!play) return;
    play.passage = sc;
    if (view() === 'partie') renderPart();
  }
  function playDraft(sceneType, opts) {
    // Jouer du Sampler : la scène tourne sans lui, il joue en direct par-dessus (pads d'effets)
    const cut = !!sceneType && smpJouer();
    const solo = S.mix.solo.filter((x) => x !== 'sampler');
    const mix = cut ? { mute: S.mix.solo.includes('sampler') && !solo.length ? P.players(S.recipe).map((m) => m.id) : [...S.mix.mute, 'sampler'], solo } : S.mix;
    // « Écouter l'origine » : la même chanson sans les réglages du musicien ouvert
    const r = S.sd.open && S.sd.orig ? { ...S.recipe, mus: { ...S.recipe.mus, [S.cell.mu]: { ...S.recipe.mus[S.cell.mu], shape: undefined } } } : S.recipe;
    const proj = P.listenMix(P.build(r, { id: 'telephone', title: 'Écoute' }), mix);
    if (!proj) return;
    const sc = sceneType ? P.sceneIn(proj, sceneType) : null;
    startPlay(DRAFT, proj, sc ? sc.id : null, { ...(opts || {}), noSmp: cut });
  }
  /** L'écoute en cours reprend avec la chanson telle qu'elle est : la même scène en boucle, ou le même bloc. */
  function replay() {
    if (!play || play.id !== DRAFT) return;
    if (!S.recipe.scenes.length || !P.players(S.recipe).length) return stopPlay();
    const sc = play.scene && S.recipe.scenes.includes(play.sec) ? play.sec : null;
    playDraft(sc, { from: play.scene ? 0 : play.block });
  }

  /* ---------- Reprendre un MP3 (tuile de l'écran Style, js/phonereprise.js) ----------
   * Le fichier est écouté sur le téléphone (SS.audioChords) ; une feuille montre l'avancée, puis « Qui la joue ? »
   * (le style) et « Créer la reprise » : la recette est remplie (tempo, tonalité, scènes, accords), le MP3 rangé dans
   * « Mes sons » pour « ♪ Original » de l'écran Accords (le passage de la scène en boucle). Une case douteuse (en
   * pointillé) ouvre ses autres lectures.
   */
  const RP = () => SS.phoneReprise;
  function repriseOpen() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'audio/*,.wav,.mp3,.m4a,.ogg,.flac,.aif,.aiff,video/*,.mp4,.mov';
    inp.onchange = () => inp.files[0] && repriseRun(inp.files[0]);
    inp.click();
  }
  /** Feuille de la reprise : l'écoute (jauge et lignes), puis le choix du style. */
  function rpSheet(html, label) {
    closeSheet();
    const el = document.createElement('div');
    el.className = 'ph-veil';
    el.innerHTML = `<div class="ph-sheet ph-rpsheet" role="dialog" aria-label="${esc(label)}">${html}</div>`;
    document.body.appendChild(el);
    return el;
  }
  async function repriseRun(file) {
    if (!SS.sampler.isAudioFile(file)) return toast('Ce fichier n’est pas un son');
    const me = (S.rp = { file, an: null, style: S.recipe ? S.recipe.style : 'pop', cancel: false });
    const line = (k, lab) => `<div><b>${lab}</b><span id="phRp_${k}" class="wait">…</span></div>`;
    rpSheet(`<h3 class="ph-rpname">${esc(file.name)}</h3><div class="ph-rpprog"><i id="phRpBar"></i></div><div class="ph-rpfound">${line('tempo', 'Tempo')}${line('key', 'Tonalité')}${line('chords', 'Accords')}${line('parts', 'Scènes')}</div><button class="ph-more" data-act="rpno">Annuler</button>`, 'Écoute du morceau');
    const set = (k, txt) => {
      const el = document.getElementById('phRp_' + k);
      if (el) (el.textContent = txt), el.classList.remove('wait');
    };
    try {
      const dec = await SS.audioChords.decode(await file.arrayBuffer());
      if (me.cancel) return;
      const an = await SS.audioChords.analyze(dec.x, dec.sr, {
        stop: () => me.cancel,
        onStep: (id, f, info) => {
          const bar = document.getElementById('phRpBar');
          if (bar) bar.style.width = Math.round(f * 100) + '%';
          if (info && info.bpm) set('tempo', `${Math.round(info.bpm)} BPM`);
          if (info && info.key) {
            set('key', P.keyLabel({ tonic: info.key.pc, mode: info.key.mode }));
            set('chords', `${info.bars} mesures`);
          }
        },
      });
      if (me.cancel || S.rp !== me) return;
      if (!an.parts.length || !an.bars.length) {
        closeSheet();
        return toast('Pas d’accords trouvés dans ce son');
      }
      me.an = an;
      rpChoose();
    } catch (e) {
      if (me.cancel) return;
      console.warn(e);
      closeSheet();
      toast('Son illisible sur ce téléphone');
    }
  }
  /** « Qui la joue ? » : le style, puis « Créer la reprise ». */
  function rpChoose() {
    const me = S.rp;
    const opts = P.STYLES.map((st) => `<button class="ph-mo${st.id === me.style ? ' on' : ''}" data-act="rpstyle" data-id="${st.id}"><span class="e">${st.icon}</span><span class="ph-sx"><span class="t">${esc(st.label)}</span><span class="m">${esc(st.info)}</span></span></button>`).join('');
    const el = rpSheet(`<h3><span>${esc(RP().titleOf(me.file.name))}</span></h3><div class="ph-meta">${esc(RP().summary(me.an))}</div>${opts}<button class="ph-next" data-act="rpgo">Créer la reprise</button><button class="ph-more" data-act="rpno">Annuler</button>`, 'Qui la joue ?');
    el.querySelector('h3').appendChild(SS.helpTip('Le tempo, la tonalité, les scènes et leurs accords viennent du morceau ; le style choisit les musiciens et leur jeu. Un accord souligné en pointillé est à vérifier : sur l’écran Accords, « ♪ Original » fait entendre le passage du morceau, et toucher l’accord propose ses autres lectures.', 'Reprise'));
  }
  async function rpGo() {
    const me = S.rp;
    if (!me || !me.an) return;
    let src = null;
    try {
      ({ src } = await SS.sampler.importFile(me.file)); // le morceau dans « Mes sons » : « ♪ Original »
    } catch (e) {
      console.warn(e); // la reprise se fait quand même, sans l'original
    }
    const r = RP().recipeOf(me.an, me.style, { name: me.file.name, src });
    S.rp = null;
    closeSheet();
    if (!r) return toast('Pas de scène trouvée');
    startFrom(r);
    toast(`Reprise prête · ${r.scenes.length} scènes`);
  }
  /** Recette tirée d'un fichier (MP3 ou MIDI) : elle remplace la chanson en cours, on arrive sur l'écran Scènes. */
  function startFrom(r) {
    S.recipe = r;
    saver.open({ started: true });
    S.scSel = null;
    S.orig = false;
    S.mix = { mute: [], solo: [] };
    histReset();
    go('scenes');
  }

  /* ---------- Importer un MIDI (tuile de l'écran Style, js/phonemidi.js) ----------
   * Choisir le fichier crée la chanson : ses notes, un musicien par piste (deviné), enregistrée et jouée depuis
   * l'accueil comme après « Terminé ». Les musiciens et les sons se changent ensuite avec « Modifier ».
   */
  function mdOpen() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.mid,.midi,audio/midi,audio/x-midi';
    inp.onchange = () => inp.files[0] && mdImport(inp.files[0]);
    inp.click();
  }
  async function mdImport(file) {
    let res = null;
    let odd = null;
    try {
      const an = SS.phoneMidi.read(await file.arrayBuffer(), file.name);
      odd = an.odd;
      res = SS.phoneMidi.recipeOf(an, 'pop');
    } catch (e) {
      console.warn(e);
      return toast(/aucune note/.test(e.message) ? e.message : 'Ce fichier MIDI est illisible');
    }
    if (!res) return toast('Impossible de créer la chanson avec ce fichier');
    startFrom(res.recipe);
    await saver.finish();
    if (S.recipe) return; // pas enregistrée : la feuille d'échec est ouverte
    toast(res.cut ? 'Fichier trop long : les 24 premières scènes sont gardées' : odd ? `Chanson créée · ${odd} posé en 4/4` : 'Chanson créée');
  }

  /** Accords d'une scène pour l'écran Scènes, les douteux soulignés en pointillé. */
  function chordsHtml(r, id) {
    const names = P.chordsOf(r, id).split(' · ');
    const d = SS.phoneReprise ? SS.phoneReprise.doubts(r, id) : {};
    return names.map((n, i) => (d[i] ? `<u class="ph-doubt">${esc(n)}</u>` : esc(n))).join(' · ');
  }
  /** Forme d'onde du passage repris par la scène, et la tête de lecture de l'original. */
  async function rpWave(span) {
    const buf = await SS.sampler.loadRaw(SS.audio.ensureCtx(), span.src);
    const cv = document.getElementById('phRpWave');
    if (!cv) return;
    if (!buf) {
      cv.parentNode.classList.add('none');
      return;
    }
    const pk = RP().peaksOf(buf.getChannelData(0), buf.sampleRate, span.t0, span.t1, 150);
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--c-amber').trim() || 'orange';
    const w = cv.width / pk.length;
    pk.forEach((v, i) => {
      const h = Math.max(2, v * (cv.height - 8));
      g.fillRect(i * w + 0.5, (cv.height - h) / 2, Math.max(1, w - 1.5), h);
    });
  }
  function rpHead(span) {
    cancelAnimationFrame(S.rpRaf);
    const tick = () => {
      const h = document.getElementById('phRpHead');
      const at = SS.sampler.listenAt();
      if (!S.origOn) return h && (h.style.display = 'none');
      if (h && at != null && span.dur) {
        h.style.display = 'block';
        h.style.left = `${Math.max(0, Math.min(100, ((at * span.dur - span.t0) / (span.t1 - span.t0)) * 100))}%`;
      }
      S.rpRaf = requestAnimationFrame(tick);
    };
    tick();
  }
  /** Le passage du MP3 de la scène ouverte, en boucle. */
  async function rpPlay() {
    const span = RP().spanOf(S.recipe, S.chSc);
    if (!span) return;
    stopPlay();
    const me = (S.origOn = {});
    const ok = await SS.sampler.listen(span.src, { loop: true, from: span.t0, to: span.t1 });
    if (S.origOn !== me) return SS.sampler.stopListen();
    if (!ok) {
      S.origOn = null;
      renderPlayer();
      return toast('Le morceau n’est plus dans Mes sons');
    }
    const buf = SS.sampler.loaded(SS.audio.ensureCtx(), span.src);
    rpHead({ ...span, dur: buf ? buf.duration : 0 });
    renderPlayer();
    const b = document.querySelector('[data-act="rpaltplay"]');
    if (b) b.textContent = '■ Original';
  }
  function rpStop() {
    S.origOn = null;
    SS.sampler.stopListen();
    cancelAnimationFrame(S.rpRaf);
    const h = document.getElementById('phRpHead');
    if (h) h.style.display = 'none';
    const b = document.querySelector('[data-act="rpaltplay"]');
    if (b) b.textContent = '▶ Original';
    if (view() === 'accords') renderPlayer();
  }
  /** Feuille d'une case douteuse : ses lectures (toucher = la mettre), ▶ Original, Garder. */
  function rpAltSheet(i) {
    const r = S.recipe;
    const alts = RP().doubts(r, S.chSc)[i];
    if (!alts) return;
    const lens = P.chordGrid(r, S.chSc).map((c) => c.len);
    const bar = Math.floor(lens.slice(0, i).reduce((a, l) => a + l, 0)) + 1;
    const cur = P.chordGrid(r, S.chSc)[i].tok;
    const btns = alts.map((t, k) => `<button class="ph-rpalt${t === cur ? ' on' : ''}" data-act="rpalt" data-tok="${esc(t)}"><b>${esc(P.chordName(r, t))}</b><small>${k ? 'proche' : 'entendu'}</small></button>`).join('');
    const el = rpSheet(`<h3>Mesure ${bar} · autres lectures</h3><div class="ph-rpalts">${btns}</div><div class="ph-row">${RP().spanOf(r, S.chSc) ? `<button class="ph-more" data-act="rpaltplay">${S.origOn ? '■' : '▶'} Original</button>` : ''}<button class="ph-next" data-act="rpkeep">Garder</button></div>`, 'Autres lectures');
    el.addEventListener('click', (e) => e.target === el && closeSheet());
  }
  /** Gestes de la reprise ; false : pas pour elle. */
  function repriseAct(act, b) {
    if (act === 'reprise') return repriseOpen();
    if (act === 'rpno') {
      if (S.rp) S.rp.cancel = true;
      S.rp = null;
      return closeSheet();
    }
    if (act === 'rpstyle') {
      S.rp.style = b.dataset.id;
      return rpChoose();
    }
    if (act === 'rpgo') return void rpGo();
    if (act === 'rporig') {
      S.orig = b.dataset.v === '1';
      if (S.orig) rpPlay();
      else {
        rpStop();
        playDraft(S.chSc);
      }
      return renderChords();
    }
    if (act === 'rploop') return void rpPlay();
    if (act === 'rpstop') return rpStop();
    if (act === 'rpaltplay') return S.origOn ? rpStop() : void rpPlay();
    if (act === 'rpalt' || act === 'rpkeep') {
      const grid = P.chordGrid(S.recipe, S.chSc);
      if (act === 'rpalt') {
        const list = grid.map((c) => c.tok);
        list[S.slot] = b.dataset.tok;
        saveChords(list, grid.map((c) => c.len));
        return rpAltSheet(S.slot);
      }
      RP().settle(S.recipe, S.chSc, S.slot);
      closeSheet();
      return renderChords();
    }
    return false;
  }

  /* ---------- Gestes ---------- */
  // ce que fait chaque bouton (data-act) est dans js/phoneactions.js, rangé par écran
  const runAct = SS.phoneActions({
    $, DRAFT, LS, PAD_KEY, REP_KEY, S, STEPS, VELS, absNow, addMusSheet, breakSheet, catchDo, cellEdit, closeSheet,
    closeSnd, copyDo, copySheet, copyToggle, copyUndo, cut, cutClose, cutDraw, cutKeep, cutSheet, delLater,
    delUndo, doRedo, doUndo, driveGet, driveSheet, dropUnsaved, editSong, exportSheet, exportSong, go, hideToast,
    histApply, histReset, saver, kbOf, lensWith, live, loopN, loopSc, mic, micClose, micGo, micKeep, micListen,
    micListenStop, micRender, micSheet, midiSwitch, midiTap, mixerChanged, nearBars, openDirect, openLooper, openWheel, padSheet,
    padTracks, pickDest, pickFormat, pickSnd, playDraft, playPassage, previewBend, previewNote, quietLater,
    removeMus, renameMusSheet, renameSheet, renameSong, renameSongSheet, render, renderChords, renderFoot,
    renderHome, renderMixer, renderMus, renderPart, renderPlayer, renderScenes, renderTempo, resumeUnsaved, setKey,
    rpAltSheet, saveAbs, saveChords, saveEdit, setLen, setMeter, setTempo, shareFile, smpHit, smpImport, smpTapPas,
    sdToggle, sender, songSnd, sndBack, sndPreview, sndSheet, sndStep, soloTrack, startPlay, stepsBack, stopPlay, store, tap, tapPas, tiltReset, tiltToggle,
    trim, trimClose, trimKeep, trimListen, trimSet, trimSheet, trimShow, vary, velIdx, view, words,
    get play() { return play; },
    get hist() { return hist; },
    get relTimer() { return relTimer; },
    set relTimer(v) { relTimer = v; },
    get glowPat() { return glowPat; },
    set glowPat(v) { glowPat = v; },
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b && view() === 'scenes' && S.scSel != null && e.target.closest('#phBody') && Date.now() - (S.noClick || 0) > 400) {
      S.scSel = null; // toucher ailleurs : plus de sélection
      return sceneChanged();
    }
    if (!b && view() === 'parties' && S.mxSel && e.target.closest('#phBody')) {
      S.mxSel = null; // toucher ailleurs : plus de sélection
      return render();
    }
    if (!b && view() === 'musiciens' && S.muSel && e.target.closest('#phBody')) {
      S.muSel = null; // toucher ailleurs : plus de sélection
      renderMus();
      return renderFoot();
    }
    if (!b || e.target.closest('select')) return;
    const act = b.dataset.act;
    if (act === 'mdopen') return void mdOpen();
    if ((act.startsWith('rp') || act === 'reprise') && repriseAct(act, b) !== false) return;
    if (words.act(act, b)) return;
    runAct(act, b); // toutes les actions : js/phoneactions.js
  });

  // points d'arrêt de l'historique, après les gestes (ces écouteurs passent après ceux des boutons)
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    const act = b ? b.dataset.act : '';
    if (['undo', 'redo', 'histgo', 'copyundo', 'delundo', 'undropundo'].includes(act)) return;
    checkpoint(act);
  });
  document.addEventListener('change', (e) => checkpoint(e.target.id === 'phTempo' ? 'slider' : ''));
  document.addEventListener('pointerup', () => setTimeout(() => checkpoint(''), 0));

  // un écran de création ouvert sans chanson en cours (rechargement de la page) : retour à l'accueil
  if (location.hash && view() === 'home') history.replaceState(null, '', location.pathname);
  render();
  saver.recover().then(loadSongs);
})();
