/*
 * StepSeq sur téléphone : ce que fait chaque bouton (attribut data-act), rangé par écran.
 *   SS.phoneActions(ctx) → run(act, bouton) : lance l'action ; false si aucune ne porte ce nom
 *     ctx : l'état et les fonctions de js/phone.js, et ses variables qui changent (ctx.play, ctx.hist, ctx.relTimer,
 *           ctx.glowPat)
 * Une ligne par action : « nom » ou « nom autre-nom » (même geste, variante), puis la fonction (bouton, nom).
 * Un nouveau bouton : poser data-act="nom" dans l'écran (js/phone.js) et ajouter sa ligne ici.
 * Utilisé par js/phone.js (écouteur de clic, section « Gestes »).
 */
window.SS = window.SS || {};
SS.phoneActions = (ctx) => {
  const P = SS.phoneSong;
  const U = SS.phoneUnsaved;
  const H = SS.phoneHist;
  const {
    $, DRAFT, LS, PAD_KEY, REP_KEY, S, STEPS, VELS, absNow, addMusSheet, breakSheet, catchDo, cellEdit, closeSheet,
    closeSnd, copyDo, copySheet, copyToggle, copyUndo, cut, cutClose, cutDraw, cutKeep, cutSheet, delLater,
    delUndo, doRedo, doUndo, driveGet, driveSheet, dropUnsaved, editSong, finish, go, hideToast, trans, passage, sceneKey, off,
    histApply, histReset, saver, kbOf, lensWith, live, mySongs, loopN, loopSc, mic, micClose, micGo, micKeep, micListen,
    micListenStop, micRender, micSheet, midiSwitch, midiTap, mixerChanged, nearBars, openDirect, openLooper, openWheel, padSheet,
    padTracks, pickSnd, playDraft, playPassage, previewBend, previewNote, quietLater,
    removeMus, renameMusSheet, renameSheet, renameSong, renameSongSheet, render, renderChords, renderFoot,
    renderHome, renderMixer, renderMus, renderPart, renderPlayer, renderScenes, renderTempo, resumeUnsaved, setKey,
    rpAltSheet, saveAbs, saveChords, saveEdit, setLen, setMeter, setTempo, share, smpHit, smpImport, smpTapPas,
    sdToggle, sender, songSnd, sndBack, sndStep,
    sndPreview, sndSheet, soloTrack, startPlay, stepsBack, stopPlay, store, tap, tapPas, tiltReset, tiltToggle,
    trim, trimClose, trimKeep, trimListen, trimSet, trimSheet, trimShow, vary, velIdx, view, words,
  } = ctx;

  /* ---------- Accueil et « Mes chansons » ---------- */
  const ACCUEIL = {
    full: () => {
      try {
        sessionStorage.setItem('ss.full', '1'); // la version complète, pour cette session
      } catch (err) {
        /* stockage indisponible : index.html renverra ici */
      }
    },
    new: () => {
      S.recipe = P.fresh();
      S.scSel = null;
      S.mix = { mute: [], solo: [] };
      saver.open();
      histReset();
      go('style');
    },
    looper: () => openLooper(null),
    wheel: () => openWheel(null),
    jam: () => (location.href = 'jam.html'), // page à part (js/jampage.js) ; ✕ ramène ici par index.html
    edit: (b) => {
      const s = S.songs.find((x) => x.id === b.dataset.id);
      closeSheet();
      if (s && s.looper) return openLooper(s.id);
      if (s && s.wheel) return openWheel(s.id);
      if (s && s.edit) editSong(s.id);
    },
    createboth: () => saver.finish('both'),
    createreplace: () => saver.finish('replace'),
    savefix: () => saver.fix(),
    songmore: (b) => {
      const s = S.songs.find((x) => x.id === b.dataset.id);
      if (s) saver.moreSheet(s);
    },
    versions: (b) => saver.versionsSheet(b.dataset.id),
    verplay: (b) => saver.playVersion(b.dataset.id, b.dataset.v),
    verback: (b) => saver.restore(b.dataset.id, b.dataset.v),
    putback: () => saver.putBack(),
    unfree: () => {
      closeSheet();
      history.go(-stepsBack());
    },
    unfile: () => {
      const pj = S.failProj;
      return void (pj && share.shareFile(new Blob([SS.serialize(pj)], { type: 'application/json' }), SS.fileName(pj), pj.title));
    },
    unresume: (b) => resumeUnsaved(b.dataset.id),
    undrop: (b) => dropUnsaved(b.dataset.id),
    undropundo: () => {
      if (S.dropped) U.keep(S.dropped);
      S.dropped = null;
      hideToast();
      renderHome();
    },
    find: () => mySongs.open(),
    findno: () => mySongs.close(),
    sortmenu: () => mySongs.sortMenu(),
    sortby: (b) => mySongs.sort(b.dataset.k),
    sel: (b) => {
      // double toucher sur une chanson : on la modifie (comme le bouton Modifier, grisé si elle n'est pas compatible)
      const twice = S.sel === b.dataset.id && Date.now() - (S.selAt || 0) < 400;
      S.selAt = twice ? 0 : Date.now();
      S.sel = b.dataset.id;
      renderHome();
      renderFoot();
      const ed = twice && $('#phFoot [data-act="edit"]');
      if (ed && !ed.disabled) ed.click();
    },
    del: (b) => {
      if (view() !== 'home') return;
      closeSheet();
      const s = S.songs.find((x) => x.id === b.dataset.id);
      if (s) delLater(s);
    },
    delundo: () => delUndo(),
    songsnd: (b) => songSnd(b.dataset.id),
    play: (b) => (ctx.play && ctx.play.id === b.dataset.id ? stopPlay() : startPlay(b.dataset.id)),
    stop: () => stopPlay(),
    songloop: (b) => sender.looper(b.dataset.id),
    songjam: (b) => sender.jam(b.dataset.id),
    loopsc: (b) => sender.toggle(b.dataset.id),
    loopok: () => sender.looperOk(),
    songren: (b) => {
      const s = S.songs.find((x) => x.id === b.dataset.id);
      return s && renameSongSheet(s);
    },
    songrenok: (b) => {
      const inp = $('#phName');
      return void (inp && renameSong(b.dataset.id, inp.value));
    },
  };

  /* ---------- Exporter et Google Drive ---------- */
  const PARTAGE = {
    send: (b) => {
      const s = S.songs.find((x) => x.id === b.dataset.id);
      return s && share.sheet(s);
    },
    fmt: (b) => share.format(b.dataset.f),
    dest: (b) => share.dest(b.dataset.d),
    dropen: () => driveSheet(),
    offopen: () => off.open(), // « Prêt sans réseau » (js/phoneofflineui.js)
    offget: (b) => off.get(b.dataset.k),
    offfree: () => off.free(),
    offon: () => off.on(),
    drget: (b) => driveGet(b.dataset.id),
    expok: (b) => share.run(b.dataset.id),
    expno: () => closeSheet(),
    explisten: () => share.listen(),
    expsend: () => share.send(),
    expkeep: () => share.keep(),
    // Finir le son (js/phonefinishui.js) : depuis le Mixeur, ou depuis Exporter avec une chanson de la liste
    fin: (b) => finish.open(b.dataset.id ? S.songs.find((x) => x.id === b.dataset.id) : null),
    finplay: () => finish.play(),
    finab: (b) => finish.side(b.dataset.k),
    finca: (b) => finish.choose(b.dataset.k),
    finok: () => void finish.keep(),
    finno: () => finish.cancel(),
  };

  /* ---------- Tous les écrans : retour, onglets, ligne ▶, fermer, Annuler ---------- */
  const PARTOUT = {
    // un onglet : ‹ ramène à « Mes chansons » ; l'écran d'une piste ou Accords : à son onglet
    back: () => (S.sd.open ? sdToggle() : STEPS.includes(view()) ? history.go(-stepsBack()) : history.back()),
    step: (b) => {
      if (b.dataset.v === view()) S.scSel = S.muSel = S.mxSel = null; // l'onglet ouvert, touché encore : plus de sélection
      go(b.dataset.v);
    },
    sheetno: () => closeSheet(),
    nameidea: (b) => {
      const inp = $('#phName');
      if (inp) (inp.value = b.dataset.v), inp.dispatchEvent(new Event('input')), inp.focus();
    },
    undo: () => doUndo(),
    redo: () => doRedo(),
    histgo: (b) => {
      closeSheet();
      histApply(H.jump(ctx.hist, +b.dataset.n), +b.dataset.n > 0 ? 'undo' : 'redo');
    },
    draft: () => (ctx.play && ctx.play.id === DRAFT ? stopPlay() : playDraft(null)),
    from: (b) => playDraft(null, { from: +b.dataset.i }), // la ligne ▶ : à partir de ce bloc
    loop: () => playDraft(loopSc()),
  };

  /* ---------- Style, tempo et tonalité ---------- */
  const TEMPO = {
    empty: () => {
      S.recipe = P.empty(); // aucun musicien : on les ajoute à l'écran Musiciens
      S.scSel = null;
      S.mix = { mute: [], solo: [] };
      go('tempo');
    },
    style: (b) => {
      S.recipe = P.fresh(b.dataset.id); // un autre style : la chanson repart de son modèle
      S.scSel = null;
      S.mix = { mute: [], solo: [] };
      go('tempo');
    },
    tempo: (b) => setTempo(S.recipe.tempo + +b.dataset.d),
    tap: () => tap(),
    tonic: (b) => setKey({ tonic: +b.dataset.pc }),
    mode: (b) => setKey({ mode: b.dataset.m }),
    meter: (b) => setMeter(b.dataset.m),
    meterok: (b) => setMeter(b.dataset.m, true),
  };

  /* ---------- Musiciens et leurs sons ---------- */
  const MUSICIENS = {
    madd: () => addMusSheet(),
    maddk: (b) => {
      closeSheet();
      P.addPlayer(S.recipe, b.dataset.k);
      renderMus();
      renderFoot();
    },
    musel: (b) => {
      S.muSel = S.muSel === b.dataset.id ? null : b.dataset.id;
      renderMus();
      renderFoot();
    },
    muren: () => S.muSel && renameMusSheet(S.muSel),
    'mrem mremok': (b, act) => removeMus(b.dataset.id, act === 'mremok'),
    snd: (b) => sndSheet(b.dataset.id),
    sndmu: (b) => S.snd && sndSheet(b.dataset.id),
    sndstep: (b) => sndStep(+b.dataset.d),
    sndback: () => sndBack(),
    sdopen: () => sdToggle(),
    sndfam: (b) => S.snd && sndSheet(S.snd.id, b.dataset.f),
    sndplay: (b) => sndPreview(+b.dataset.i),
    sndpick: (b) => pickSnd(+b.dataset.i),
    sndclose: () => closeSnd(),
    'screnok murenok': (b, act) => {
      const inp = $('#phName');
      if (!inp || !(act === 'screnok' ? P.renameScene : P.renamePlayer)(S.recipe, b.dataset.id, inp.value)) return;
      closeSheet();
      render();
    },
  };

  /* ---------- Onglet Scènes, Direct ---------- */
  const TABLEAU = {
    cell: (b) => {
      S.cell = { mu: b.dataset.mu, sc: b.dataset.sc };
      Object.assign(S, { allOpen: false, tab: 'motifs', page: 0, rec: false, padProj: null, pst: 0, follow: true });
      go('partie');
    },
    mxsel: (b) => {
      // onglet Scènes : le nom d'une scène la choisit (ses boutons en bas) ; encore : plus de choix
      S.mxSel = S.mxSel === b.dataset.sc ? null : b.dataset.sc;
      if (S.mxSel && ctx.play && ctx.play.id === DRAFT && ctx.play.scene && ctx.play.sec !== S.mxSel) return playDraft(S.mxSel); // la boucle passe à la scène choisie
      render();
    },
    mxplay: (b) => {
      // la scène choisie en boucle, ou l'arrêt
      if (ctx.play && ctx.play.id === DRAFT && ctx.play.sec === b.dataset.sc) return stopPlay();
      playDraft(b.dataset.sc);
    },
    mxen: (b) => {
      // l'énergie de la scène choisie : Calme, Normal, Énergique, entendue aussitôt
      P.setEnergy(S.recipe, b.dataset.sc, +b.dataset.e);
      S.padProj = null;
      playDraft(b.dataset.sc);
    },
    chords: (b) => {
      Object.assign(S, { chSc: b.dataset.id, slot: 0, gridsOpen: false });
      go('accords');
    },
    direct: () => openDirect(),
  };

  /* ---------- La partie d’un musicien : onglets, motifs, transitions ---------- */
  const PARTIE = {
    tab: (b) => {
      S.tab = b.dataset.tab;
      if (S.tab === 'jouer') {
        padTracks(); // les sons des pads se chargent tout de suite
        SS.audio.ensureCtx(); // et le moteur se réveille dans ce geste : le premier pad sonne sans attendre
        quietLater();
      }
      renderPart();
    },
    more: () => {
      S.allOpen = true;
      renderPart();
    },
    motif: (b) => {
      P.setPart(S.recipe, S.cell.mu, S.cell.sc, b.dataset.id || null);
      renderPart();
      playDraft(S.cell.sc); // la scène en boucle avec ce motif
    },
    ms: (b) => {
      const list = S.mix[b.dataset.kind];
      const i = list.indexOf(S.cell.mu);
      if (i >= 0) list.splice(i, 1);
      else list.push(S.cell.mu);
      renderPart();
      return ctx.play && ctx.play.id === DRAFT ? playDraft(ctx.play.scene ? S.cell.sc : null) : renderPlayer();
    },
    'vary varyok': (b, act) => {
      closeSheet();
      vary(act === 'varyok');
    },
    brk: () => breakSheet(),
    'brkset crash': (b, act) => {
      const { sc } = S.cell;
      P.setBreak(S.recipe, sc, act === 'crash' ? { crash: !P.breakOf(S.recipe, sc).crash } : { t: b.dataset.t });
      closeSheet();
      renderPart();
      return ctx.play && ctx.play.id === DRAFT && ctx.play.passage ? playPassage(sc) : playDraft(sc);
    },
    passage: () => (ctx.play && ctx.play.id === DRAFT && ctx.play.passage ? (stopPlay(), renderPlayer()) : playPassage(S.cell.sc)),
    copy: () => copySheet(),
    copysc: (b) => copyToggle(b),
    copyok: () => copyDo(),
    copyundo: () => copyUndo(),
    'flanger flangerk': (b, act) => {
      const { mu, sc } = S.cell;
      P.setFlanger(S.recipe, mu, sc, act === 'flangerk' ? b.dataset.k : P.flangerOf(S.recipe, mu, sc) ? null : 'mid');
      renderPart();
      playDraft(sc); // la scène en boucle, avec ou sans flanger
    },
    'arprate arpoct': (b, act) => {
      const { mu, sc } = S.cell;
      P.setArp(S.recipe, mu, sc, act === 'arprate' ? { rate: +b.dataset.v } : { oct: +b.dataset.v });
      renderPart();
      playDraft(sc);
    },
    bends: () => {
      P.setBends(S.recipe, S.cell.mu, !P.bendsOn(S.recipe, S.cell.mu));
      renderPart();
      playDraft(S.cell.sc); // la scène en boucle, avec ou sans bends
    },
    'clear reset': (b, act) => {
      const mu = P.kindOf(S.cell.mu);
      if (act === 'clear' && S.clrUsed) {
        S.clrUsed = false; // Effacer tenu pour effacer des pads un par un : le reste est gardé
        return;
      }
      ctx.glowPat = null;
      const ed = mu === 'drums' ? cellEdit() : null;
      if (act === 'reset') saveEdit(null);
      else saveEdit(mu === 'drums' ? { ...Object.fromEntries(P.DRUM_LANES.filter(([k], i) => i < 5 || typeof ed[k] === 'string').map(([k]) => [k, '-'.repeat(LS())])), len: loopN() } : { abs: [], len: loopN() }); // la longueur reste
      renderPart();
    },
  };

  /* ---------- Pas : la grille et le clavier de pads ---------- */
  const PAS = {
    page: (b) => {
      S.page = +b.dataset.p;
      S.follow = false; // une page touchée : l'écran ne suit plus la lecture
      renderPart();
    },
    len: (b) => {
      setLen(+b.dataset.n);
      S.setOpen = null;
      renderPart();
    },
    follow: () => {
      S.follow = true;
      renderPart();
    },
    pas: (b) => {
      tapPas(b.dataset.row, +b.dataset.i);
      renderPart();
    },
    pst: (b) => {
      S.pst = +b.dataset.i;
      const at = absNow().filter((x) => x[0] === S.pst).map((x) => x[2]);
      if (at.length) previewNote(at, 0.45);
      renderPart();
    },
    'kpbend kpbk': (b, act) => {
      // bend des notes du pas choisi (toutes celles du pas)
      const list = absNow();
      const cur = (list.find((x) => x[0] === S.pst && x[4]) || [])[4] || null;
      const a = act === 'kpbend' ? +b.dataset.a : cur ? cur.amt : 1;
      const bend = a ? { amt: a, kind: act === 'kpbk' ? b.dataset.k : cur ? cur.kind : 'hold' } : null;
      const out = list.map((x) => (x[0] === S.pst ? [x[0], x[1], x[2], x[3], ...(bend ? [bend] : [])] : x));
      saveAbs(out);
      previewBend(out.filter((x) => x[0] === S.pst));
      renderPart();
    },
    'kpoct kpdel kplen kpvel': (b, act) => {
      const kind = P.kindOf(S.cell.mu);
      if (act === 'kpoct') {
        const k = kbOf(kind);
        S.kb.oct[k.key] = Math.max(0, Math.min(7, k.oct + +b.dataset.d));
      } else {
        let list = absNow();
        const i = S.pst;
        if (act === 'kpdel') list = list.filter((x) => x[0] !== i);
        else if (act === 'kplen') {
          const next = kind === 'bass' || kind === 'horns' || kind === 'solo' ? list.filter((x) => x[0] > i).reduce((a, x) => Math.min(a, x[0]), LS()) : LS();
          list = list.map((x) => (x[0] === i ? [i, Math.max(1, Math.min(next - i, x[1] + +b.dataset.d)), x[2], x[3], ...x.slice(4)] : x));
        } else {
          const at = list.filter((x) => x[0] === i);
          const v = VELS[Math.max(0, Math.min(2, velIdx(Math.max(...at.map((x) => x[3]))) + +b.dataset.d))][0];
          list = list.map((x) => (x[0] === i ? [x[0], x[1], x[2], v, ...x.slice(4)] : x));
        }
        saveAbs(list);
      }
      renderPart();
    },
  };

  /* ---------- Jouer : pads, enregistrement, réglages de jeu ---------- */
  const JOUER = {
    rec: () => {
      if (S.counting) {
        stopPlay(); // ● pendant le décompte : on s'arrête là, rien n'est posé
        return renderPart();
      }
      if (S.rec) {
        S.rec = false;
        if (S.recDirty) playDraft(S.cell.sc); // la boucle reprend avec ce qui a été joué
        return renderPart();
      }
      playDraft(S.cell.sc, { count: true }); // la scène repart de son début après une mesure de décompte
      S.catch = [];
      S.rec = !!ctx.play;
      S.counting = !!ctx.play;
      S.recDirty = false;
      renderPart();
    },
    clic: () => {
      S.clic = !S.clic;
      try {
        localStorage.setItem('ss.phone.clic', S.clic ? '1' : '0');
      } catch (err) {
        /* stockage indisponible : le Clic vaut pour cette visite */
      }
      renderPart();
    },
    catch: () => catchDo(),
    tiltk: (b) => {
      if (!b.dataset.k) {
        S.setOpen = null;
        return tiltToggle(false); // Non : Pencher s'éteint
      }
      tiltReset(); // l'autre effet repart de zéro
      P.setTilt(S.recipe, S.cell.mu, b.dataset.k);
      tiltToggle(true);
    },
    midi: () => midiTap(),
    midion: () => midiSwitch(),
    tenue: (b) => {
      S.setOpen = null;
      P.setTenue(S.recipe, S.cell.mu, b.dataset.k);
      const v = P.tenueOf(S.recipe, S.cell.mu);
      // les pistes déjà construites (pads, écoute en cours) l'entendent tout de suite ; la boucle la reprend un peu plus tard
      [S.padProj, ctx.play && ctx.play.id === DRAFT && ctx.play.proj].forEach((proj) => proj && proj.tracks.forEach((t) => P.playerOfTrack(t) === S.cell.mu && P.tenueTrack(t, v)));
      clearTimeout(ctx.relTimer);
      if (ctx.play && ctx.play.id === DRAFT && !ctx.play.live) ctx.relTimer = setTimeout(() => view() === 'partie' && !S.rec && playDraft(S.cell.sc), 900);
      renderPart();
    },
    // la tuile touchée ouvre ses choix ; Pencher s'allume du même geste (l'iPhone demande alors la permission)
    setopen: (b) => {
      const k = b.dataset.k;
      S.setOpen = S.setOpen === k ? null : k;
      if (S.setOpen === 'tilt') tiltToggle(true);
      renderPart();
    },
    padset: (b) => {
      store(S.setOpen === 'force' ? PAD_KEY : REP_KEY, b.dataset.k);
      S.setOpen = null;
      renderPart();
    },
    padsons: () => {
      S.padSons = !S.padSons;
      S.setOpen = null;
      renderPart();
    },
    padkitpv: (b) => {
      SS.audio.ensureCtx();
      SS.audio.preview(soloTrack(b.dataset.s, b.dataset.k), null).catch(() => {});
    },
    padkit: (b) => {
      P.setPadKit(S.recipe, S.cell.mu, b.dataset.s, b.dataset.k);
      S.padProj = null;
      SS.audio.ensureCtx();
      SS.audio.preview(soloTrack(b.dataset.s, b.dataset.k), null).catch(() => {});
      padSheet(b.dataset.s);
      if (ctx.play && ctx.play.id === DRAFT && !S.rec) playDraft(S.cell.sc); // la boucle reprend avec le nouveau son
      renderPart();
    },
  };

  /* ---------- Sampler : boucle, tranches, rogner ---------- */
  const SAMPLER = {
    'smpmode smporig': (b, act) => {
      if (act === 'smpmode') P.setSmpMode(S.recipe, b.dataset.m);
      else P.setSmpOrig(S.recipe, !(S.recipe.mus.sampler && S.recipe.mus.sampler.orig));
      S.padProj = null;
      S.warm = null;
      live.prep = null;
      S.catch = [];
      renderPart();
      return ctx.play && ctx.play.id === DRAFT ? playDraft(S.cell.sc) : null;
    },
    smproot: (b) => {
      P.setSmpRoot(S.recipe, P.smpRoot(S.recipe) + +b.dataset.d);
      S.padProj = null;
      S.warm = null;
      renderPart();
      previewNote(60, 0.5); // la touche Do4 : elle doit sonner Do
      return ctx.play && ctx.play.id === DRAFT ? playDraft(S.cell.sc) : null;
    },
    smpjeu: (b) => {
      S.setOpen = null;
      P.setSmpJeu(S.recipe, b.dataset.k);
      S.padProj = null;
      S.warm = null;
      renderPart();
      return ctx.play && ctx.play.id === DRAFT ? playDraft(S.cell.sc) : null;
    },
    smppad: (b) => {
      S.smpPad = +b.dataset.n;
      if (S.smpPad >= 36) smpHit(S.smpPad);
      renderPart();
    },
    smppas: (b) => {
      smpTapPas(+b.dataset.i);
      renderPart();
    },
    smpcut: () => cutSheet(),
    smpimport: () => smpImport(),
    cutundo: () => {
      if (cut.hist.length) cut.sl = cut.hist.pop();
      cutDraw();
    },
    cutok: () => cutKeep(),
    cutclose: () => cutClose(),
    trim: () => trimSheet(),
    mictrim: () => trimSheet(true),
    trimclose: () => trimClose(),
    trimmag: (b) => {
      trim.mag = b.dataset.m;
      trimSet('a', trim.a);
      trimSet('b', trim.b);
    },
    trimnud: (b) => {
      trimSet(trim.sel, trim[trim.sel] + +b.dataset.d * 0.01);
      if (trim.play) trimListen(true);
    },
    trimplay: () => trimListen(),
    trimloop: () => {
      trim.loop = !trim.loop;
      if (trim.play) return void trimListen(true);
      trimShow();
    },
    trimauto: () => {
      const buf = trim.buf;
      const ch = buf.getChannelData(0);
      Object.assign(trim, SS.sampler.silenceBounds(ch, buf.sampleRate));
      trimSet('b', trim.b);
      return void (trim.play && trimListen(true));
    },
    trimreset: () => {
      Object.assign(trim, { a: 0, b: trim.buf.duration });
      trimShow();
      return void (trim.play && trimListen(true));
    },
    trimok: () => trimKeep(),
  };

  /* ---------- Micro ---------- */
  const MICRO = {
    mic: () => micSheet(),
    micbars: (b) => {
      mic.bars = +b.dataset.n;
      micRender();
    },
    'micgo micagain': () => micGo(),
    micplay: () => micListen(),
    micloop: () => {
      mic.loop = !mic.loop;
      if (mic.raf) return micListenStop(), void micListen(); // reprend avec le nouveau réglage
      micRender();
    },
    micok: () => micKeep(),
    micclose: () => micClose(),
  };

  /* ---------- Mixeur ---------- */
  const MIXEUR = {
    mxms: (b) => {
      const list = S.mix[b.dataset.kind];
      const i = list.indexOf(b.dataset.id);
      if (i >= 0) list.splice(i, 1);
      else list.push(b.dataset.id);
      renderMixer();
      return ctx.play && ctx.play.id === DRAFT ? playDraft(null) : null;
    },
    mxauto: () => {
      delete S.recipe.mixer;
      renderMixer();
      mixerChanged();
    },
  };

  /* ---------- Accords d'une scène ---------- */
  const chords = () => {
    const grid = P.chordGrid(S.recipe, S.chSc);
    return { list: grid.map((c) => c.tok), lens: grid.map((c) => c.len) };
  };
  const ACCORDS = {
    slot: (b) => {
      S.slot = +b.dataset.i;
      renderChords();
      if (SS.phoneReprise && SS.phoneReprise.doubts(S.recipe, S.chSc)[S.slot]) rpAltSheet(S.slot);
    },
    grids: () => {
      S.gridsOpen = true;
      renderChords();
    },
    pick: (b) => {
      const { list, lens } = chords();
      list[S.slot] = b.dataset.tok;
      if (S.slot < list.length - 1) S.slot++; // la case suivante, pour enchaîner les accords
      saveChords(list, lens);
    },
    chn: (b) => {
      const { list, lens } = chords();
      if (+b.dataset.d > 0) {
        list.push(list[list.length - 1]);
        lens.push(1);
      } else {
        list.pop();
        lens.pop();
        if (lens[lens.length - 1] === 0.5 && lens[lens.length - 2] !== 0.5) lens[lens.length - 1] = 1; // demi-mesure restée seule
      }
      S.slot = +b.dataset.d > 0 ? list.length - 1 : Math.min(S.slot, list.length - 1);
      saveChords(list, lens);
    },
    chlen: (b) => {
      const { list, lens } = chords();
      saveChords(list, lensWith(lens, S.slot, +b.dataset.l));
    },
    grid: (b) => {
      const g = P.readyGrids(S.recipe).find((x) => x.id === b.dataset.id); // une mesure par accord
      S.slot = 0;
      if (g) saveChords(g.toks);
    },
    chreset: () => {
      S.slot = 0;
      saveChords(null);
    },
  };

  /* ---------- Scènes : après chacune de ces actions, la liste et le bas d'écran sont redessinés ---------- */
  const SCENES = {
    add: (b) => {
      P.addScene(S.recipe, b.dataset.id);
      S.scSel = S.recipe.scenes.length - 1; // la scène ajoutée est sélectionnée
    },
    scsel: (b) => {
      if (Date.now() - (S.noClick || 0) < 400) return false; // fin d'un glisser-déposer
      const i = +b.dataset.i;
      S.scSel = S.scSel === i ? null : i;
    },
    trlv: (b) => trans.level(+b.dataset.lv), // transitions : toute la chanson
    tr: (b) => trans.open(+b.dataset.i), // une pastille entre deux scènes
    trplay: () => passage.play(),
    trset: (b) => trans.choose(b.dataset.k),
    kopen: (b) => sceneKey.open(+b.dataset.i), // la tonalité de la scène choisie (js/phonemodui.js)
    kset: (b) => sceneKey.choose(b.dataset.k),
    knote: (b) => sceneKey.note(+b.dataset.pc),
    kmode: (b) => sceneKey.mode(b.dataset.m),
    kback: () => sceneKey.back(),
    kprep: () => sceneKey.prep(),
    kscope: (b) => sceneKey.scope(b.dataset.s),
    rep: (b) => P.setRep(S.recipe, S.scSel, P.repOf(S.recipe, S.scSel) + +b.dataset.d),
    scbars: (b) => {
      const id = S.recipe.scenes[S.scSel];
      const n = nearBars(P.barsOf(id, S.recipe), +b.dataset.d);
      if (n) P.setBars(S.recipe, id, n); // tous les Couplets (ou Refrains…) ensemble
    },
    scdup: () => {
      S.scSel = Math.max(S.scSel, P.duplicateScene(S.recipe, S.scSel)); // une nouvelle scène indépendante (« Couplet 2 »)
    },
    scdel: () => {
      P.removeScene(S.recipe, S.scSel);
      S.scSel = S.recipe.scenes.length ? Math.min(S.scSel, S.recipe.scenes.length - 1) : null; // la voisine est sélectionnée
    },
  };
  const SCENES_FEUILLES = {
    scren: () => renameSheet(S.recipe.scenes[S.scSel]),
    create: () => saver.finish(),
    lyrics: (b) => words.open(b.dataset.id), // écran Paroles : js/phonelyricsui.js, avec ses propres actions (ly…)
  };

  /* ---------- Table ---------- */
  const table = new Map();
  const put = (screen, wrap = (fn) => fn) => {
    for (const [names, fn] of Object.entries(screen)) {
      for (const name of names.split(' ')) {
        if (table.has(name)) throw new Error('action en double : ' + name);
        table.set(name, wrap(fn));
      }
    }
  };
  [ACCUEIL, PARTAGE, PARTOUT, TEMPO, MUSICIENS, TABLEAU, PARTIE, PAS, JOUER, SAMPLER, MICRO, MIXEUR, SCENES_FEUILLES].forEach((screen) => put(screen));
  put(ACCORDS, (fn) => (b, act) => view() === 'accords' && fn(b, act));
  put(SCENES, (fn) => (b, act) => {
    if (fn(b, act) === false) return;
    renderScenes();
    renderFoot();
  });

  const run = (act, b) => {
    const fn = table.get(act);
    if (!fn) return false;
    fn(b, act);
    return true;
  };
  run.names = () => [...table.keys()];
  return run;
};
