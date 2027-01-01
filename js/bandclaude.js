/*
 * Assistant « Nouvelle chanson », pont pour Claude : SS.band.claude, les actions que js/claude-tools.js appelle
 * (StepSeq.assistant…). Mêmes actions que les clics de l'assistant, sur des identifiants internes (sections,
 * musiciens, jetons de son) ; la lecture des noms (« Refrain », « Am », « Fa mineur ») est faite par
 * js/claude-tools.js. Tout reste un brouillon de l'assistant (enregistré tout seul) : rien ne touche la grille avant
 * creer(). Une erreur est levée en clair.
 * Sorti de js/band.js sans changement de comportement : SS.bandClaude(ctx) reçoit au premier usage les outils et
 * l'état de band.js et rend l'objet du pont. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js (SS.band.claude, lu par js/claude-tools.js).
 */
'use strict';

SS.bandClaude = (ctx) => {
  const { TR, S, lyricsApi, tplStyle, preset, spec, renderWiz, draftSoon, specEff, wizSong, curScene, secName, parseKeyStr, songKey, musicians, labelOf, stepRef, hasDraft, style, musState, kindNow, soundName, tempo, gridOf, chordOf, formOf, B, BG, recFor, SMU, resume, open, stepNum, canGo, goStep, setStyle, setPreset, ambInfo, group, baseNameOf, isSmp, picksOf, setPick, catOf, muById, groupChanged, removeMember, wizCols, setKind, KIND_LABEL, setSongKey, delScene, dupScene, setSecBars, renameSec, FORM_MAX, setForm, setSceneKey, SPB, editGrid, openKc, VR, closeKc, kcBuild, kcPlays, applyKc, createWizSong, film, filmOf, FM, filmTpl, ensOf, filmUnlock, filmChanged, BEAT, hasRole, fxJoins, fxEff, fxRecipeOf, FX_RECIPES, fxCount, fxPercModel, keptMoves, arrMoves, AR, fxState, fxApplyRecipe, fxChanged, fxAddMember, putPart, mixSync, dropListen, arrState, syncMoves, insSteps, sceneStarsOf, meterLib, drumStyle, BS, padModes, gtrFits, smpReport, hformOf, kbFits, gtFits, gtName, instSub, sigOf, KB, AM, putOff, partOf, arpOne, A1, planMode, pruneAccents, HM, noteName, wizSnapshot, L, stopListen, wizRestore, fxOf, WFX, AU, ownAuto, setAuto, modelAuto, setModelState, autoOf, setTempo, togglePlay, leave, setMode, coverFromAudio, grooveVals, grooveOf, listenProject, drummerOf } = ctx;
  const err = (m) => {
    throw new Error(m);
  };
  const fold = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const need = () => S.wiz || err('l’assistant n’est pas ouvert : StepSeq.assistantOuvrir()');
  const needPlan = () => {
    need();
    if (tplStyle()) err('un style de modèles est choisi : choisis un style ordinaire avec assistantStyle({ style })');
    if (!preset() || !spec()) err('choisis d’abord un style : StepSeq.assistantStyle({ style })');
  };
  /** Après une action : le brouillon s'enregistre et l'étape se redessine. */
  const touched = () => {
    if (S.wiz) {
      renderWiz();
      draftSoon();
    }
  };
  function secId(ref) {
    const sp = specEff();
    const ids = Object.keys(sp.sections);
    if (ref == null || ref === '') {
      const res = wizSong().res;
      return res ? curScene(res).sec : ids[0];
    }
    const id = ids.find((x) => x === ref) || ids.find((x) => fold(secName(x)) === fold(ref)) || ids.find((x) => fold(secName(x)).startsWith(fold(ref)));
    return id || err(`scène inconnue : « ${ref} ». Scènes : ${ids.map((x) => `${secName(x)} (${x})`).join(', ')}`);
  }
  /** La scène telle que l'étape Accords la voit : { id, sec, bars, key } (même hors de l'arrangement). */
  function sceneOf(id) {
    const res = wizSong().res;
    const s = res && res.scenes.find((x) => x.sec === id);
    if (s) return s;
    const sec = specEff().sections[id];
    return { id, sec: id, bars: sec.bars, key: S.wiz.keys[id] || (sec.key ? parseKeyStr(sec.key) : songKey()) };
  }
  function muId(ref) {
    const list = musicians();
    const mu = list.find((m) => m.id === ref) || list.find((m) => fold(labelOf(m)) === fold(ref)) || list.find((m) => fold(labelOf(m)).startsWith(fold(ref)));
    return mu || err(`musicien inconnu : « ${ref} ». Musiciens : ${list.map((m) => `${labelOf(m)} (${m.id})`).join(', ')}`);
  }
  const stepKey = () => {
    const r = stepRef(S.wiz.step);
    return r && r.inst ? `instrument ${r.inst}` : r;
  };
  function etat() {
    if (!S.wiz) return { ouvert: false, brouillon: hasDraft() };
    const st = style();
    const p = preset();
    const out = { ouvert: true, etape: stepKey(), style: st ? st.id : null, inspiration: p ? { id: p.id, chanson: p.song, artiste: p.artist } : null };
    if (!p || !spec() || tplStyle()) return out;
    const ms = musState();
    out.musiciens = musicians().map((m) => ({ id: m.id, nom: labelOf(m), type: kindNow(m) || 'effets', son: soundName(m, ms[m.id]) }));
    out.tempo = tempo();
    out.tonalite = songKey();
    const sp = specEff();
    out.scenes = Object.keys(sp.sections).map((id) => {
      const sc = sceneOf(id);
      return { id, nom: secName(id), mesures: sc.bars, tonalite: sc.key, grille: gridOf(sc).map((c) => ({ pas: c.step, duree: c.len, accord: chordOf(sc.key, c).name })), jeu: jeuScene(id) };
    });
    out.structure = formOf().map((b) => ({ scene: b.id, fois: b.repeat }));
    return out;
  }
  const styles = () =>
    B().STYLES.map((s) => ({ style: s.id, nom: s.label, inspirations: s.presets.map((p) => ({ id: p.id, chanson: p.song, artiste: p.artist, annee: p.year, tempo: p.tempo })) }));
  function sons(type) {
    needPlan();
    if (!BG().TYPES.includes(type)) err(`type inconnu : « ${type} » (${BG().TYPES.join(', ')})`);
    const rc = recFor(type);
    if (type === 'drums') return rc.kits.map((k) => ({ son: k, nom: (B().KITS[k] || { label: k }).label }));
    if (type === 'orch') return SS.orchestra.ENSEMBLES.map((e) => ({ son: e.id, nom: e.label }));
    if (type === 'horns') return SS.horns.FORMS.map((f) => ({ son: f.id, nom: `${f.label} (${SS.horns.players(f.id).map((x) => x.label).join(', ')})` }));
    if (type === 'ambient') return BG().AMB_MODS.map((id) => ({ son: id, nom: `${SS.ambient.MODULES[id].label} (${SS.ambient.MODULES[id].sub})` }));
    if (type === 'sampler') {
      // boucles ★ du style, puis Mes sons (« user:clé »), puis toute la bibliothèque de départ
      const star = new Set(rc.pick);
      const row = (son, src) => ({ son, nom: SMU().about(src).nom, info: SMU().about(src).meta, ...(star.has(son) ? { conseille: true } : {}) });
      return [...rc.pick.map((id) => row(id, { lib: 'depart', id })), ...SS.sampler.userList().filter((x) => !x.coup).map((x) => row('user:' + x.key, { lib: 'user', key: x.key, name: x.name })), ...SS.samplerBand.departLoops().flatMap((g) => g.sons).filter((x) => !star.has(x.id)).map((x) => row(x.id, { lib: 'depart', id: x.id }))];
    }
    return rc.pick.map((tok) => ({ son: tok, nom: B().describe(B().choiceOpts(tok, rc.cat)).name }));
  }
  function ouvrir() {
    if (S.wiz) return 'déjà ouvert';
    if (hasDraft() && resume()) return 'brouillon repris';
    open();
    return S.wiz ? 'ouvert' : err('l’assistant ne s’est pas ouvert');
  }
  function etape(ref) {
    need();
    const n = typeof ref === 'object' ? stepNum(ref) : stepNum(ref);
    if (!n) err(`étape inconnue : « ${typeof ref === 'object' ? JSON.stringify(ref) : ref} »`);
    if (!canGo(n)) err('choisis d’abord un style et une inspiration');
    goStep(n);
    draftSoon();
    return stepKey();
  }
  function setStyleOf(id, pid) {
    need();
    const st = B().STYLES.find((s) => s.id === id);
    if (!st) err(`style inconnu : « ${id} » (${B().STYLES.map((s) => s.id).join(', ')})`);
    setStyle(id);
    if (pid) {
      const p = st.presets.find((x) => x.id === pid);
      if (!p) err(`inspiration inconnue pour ${st.label} : « ${pid} » (${st.presets.map((x) => x.id).join(', ')})`);
      if (S.presetId !== pid) setPreset(pid);
    }
    touched();
  }
  function setSound(mu, tok) {
    const ms = musState()[mu.id];
    if (mu.kits) {
      if (!B().KITS[tok]) err(`kit inconnu : « ${tok} » (${Object.keys(B().KITS).join(', ')})`);
      ms.kit = tok;
    } else if (mu.horns) {
      if (!SS.horns.FORM[tok]) err(`formation inconnue : « ${tok} » (${SS.horns.FORMS.map((f) => f.id).join(', ')})`);
      ms.form = tok;
      delete ms.add;
    } else if (mu.orch) {
      if (!SS.orchestra.ENS[tok]) err(`effectif inconnu : « ${tok} » (${SS.orchestra.ENSEMBLES.map((e) => e.id).join(', ')})`);
      ms.ens = tok;
    } else if (mu.amb) {
      if (!BG().AMB_MODS.includes(tok)) err(`module inconnu : « ${tok} » (${BG().AMB_MODS.join(', ')})`);
      const prev = ambInfo(ms).label;
      ms.mod = tok;
      if (BG().stripNum(mu.name) === prev) BG().rename(group(), mu.id, BG().freeName(group().list, ambInfo(ms).label, mu.id), baseNameOf(mu)); // il porte le nom de son module
    } else if (isSmp(mu)) {
      // musicien Sampler : un son de départ (id) ou de Mes sons (« user:clé »)
      const u = /^user:/.test(tok) ? SS.sampler.userList().find((x) => x.key === tok.slice(5)) : null;
      const src = u ? { lib: 'user', key: u.key, name: u.name } : { lib: 'depart', id: tok };
      if (!SS.sampler.findSound(src)) err(`son inconnu : « ${tok} » (assistantSons('sampler'))`);
      const mode = ms.smp && ms.smp.mode;
      ms.smp = SS.sampler.settingsFor(src, { tempo: tempo() });
      if (mode === 'tranches') Object.assign(ms.smp, { mode, chop: SMU().chopFor(ms.smp) });
    } else {
      const i = picksOf(mu).indexOf(tok);
      if (i >= 0) setPick(mu, ms, i);
      else {
        ms.custom = B().choiceOpts(tok, catOf(mu));
        ms.picked = true;
      }
    }
  }
  function addMu(type, tok, name) {
    needPlan();
    if (!BG().TYPES.includes(type)) err(`type inconnu : « ${type} » (${BG().TYPES.join(', ')})`);
    if (!BG().canAdd(group())) err('le groupe est complet (10 musiciens)');
    // musicien Ambient : il porte le nom de son module (Jardin par défaut)
    const amb = type === 'ambient' && !name ? SS.ambient.MODULES[BG().ambMod(tok)].label : null;
    const rec = BG().add(group(), type, { name: name || (amb && BG().freeName(group().list, amb)) });
    if (tok) {
      try {
        setSound(muById(rec.id), tok);
      } catch (e) {
        BG().remove(group(), rec.id);
        throw e;
      }
    }
    groupChanged();
    touched();
    return muById(rec.id);
  }
  function editMu(ref, { son, type, nom, retirer }) {
    needPlan();
    const mu = muId(ref);
    if (retirer) {
      if (!BG().canRemove(group())) err('le groupe garde au moins 2 musiciens');
      removeMember(mu.id);
      touched();
      return null;
    }
    if (type) {
      if (!BG().TYPES.includes(type)) err(`type inconnu : « ${type} » (${BG().TYPES.join(', ')})`);
      const cols = wizCols().filter((c) => c.musician === mu.id);
      if (!cols.length || !cols.every((c) => setKind(c.id, type))) err(`${labelOf(mu)} ne peut pas devenir ${KIND_LABEL[type]} (un kit reste une batterie)`);
    }
    if (son) setSound(muById(mu.id), son);
    if (nom != null) BG().rename(group(), mu.id, nom, baseNameOf(mu));
    groupChanged();
    touched();
    return muById(mu.id);
  }
  function setKey(k) {
    needPlan();
    setSongKey(k);
    draftSoon();
  }
  function scene(ref, { mesures, nom, dupliquer, supprimer }) {
    needPlan();
    const id = secId(ref);
    if (supprimer) {
      if (Object.keys(specEff().sections).length < 2) err('la dernière scène ne peut pas être supprimée');
      delScene(id);
      touched();
      return null;
    }
    let target = id;
    if (dupliquer) {
      const before = new Set(Object.keys(specEff().sections));
      dupScene(id);
      target = Object.keys(specEff().sections).find((x) => !before.has(x)) || err('copie impossible (trop de scènes ou de blocs)');
    }
    if (mesures != null) {
      const b = Math.round(Number(mesures));
      if (!(b >= 1 && b <= 64)) err('mesures : de 1 à 64');
      setSecBars(target, b);
    }
    if (nom != null) renameSec(target, nom);
    touched();
    return target;
  }
  function structure(blocs) {
    needPlan();
    const f = blocs.map((b) => ({ id: secId(b.scene), repeat: Math.max(1, Math.min(16, Math.round(b.fois || 1))) }));
    if (!f.length) err('la structure garde au moins un bloc');
    if (f.length > FORM_MAX) err(`au plus ${FORM_MAX} blocs`);
    setForm(f);
    draftSoon();
  }
  /** bars : [[{ degree, type, acc, bass? }, …], …] une liste d'accords par mesure, répétée pour couvrir la scène. */
  function accords(ref, bars, key) {
    needPlan();
    const id = secId(ref);
    if (key) setSceneKey(sceneOf(id), key);
    const sc = sceneOf(id);
    if (!bars) return sc;
    const out = [];
    for (let b = 0; b < sc.bars; b++) {
      const list = bars[b % bars.length];
      const at = [...SS.bandSong.splitBar(list.length).map(Math.floor), SPB()]; // parts égales ; 3 + 2 temps en 5/4
      list.forEach((c, i) => out.push({ step: b * SPB() + at[i], len: at[i + 1] - at[i], degree: c.degree, type: c.type, acc: c.acc || 0, ...(c.bass ? { bass: c.bass } : {}) }));
    }
    delete S.wiz.peds[id];
    S.wiz.psel = null;
    editGrid(sc, (g) => void g.splice(0, g.length, ...out));
    draftSoon();
    return sceneOf(id);
  }
  /**
   * Changement de tonalité ou de mode d'une scène par rapport à celle d'avant (fenêtre « Changement »). Sans geste :
   * la liste des gestes possibles. o : { geste, passage: 'direct' | 'prepare', accords: 'miens' | 'geste', suivent }.
   */
  function changement(ref, o = {}) {
    needPlan();
    const res = wizSong().res;
    const sec = secId(ref);
    const sc = res && res.scenes.find((x) => x.sec === sec);
    if (!sc || !res.song.some((b) => b.scene === sc.id)) err(`« ${secName(sec)} » ne joue pas dans l’arrangement`);
    openKc(sc);
    const w = S.wiz.kc;
    if (o.ou === 'dernier' && !w.multi) {
      closeKc();
      err(`« ${secName(sec)} » ne joue qu’une fois : ou: "dernier" ne s’applique pas`);
    }
    w.where = o.ou === 'dernier' ? 'last' : 'all';
    w.pass = o.passage === 'prepare';
    kcBuild(w);
    const list = SS.keyChange.gestures(w.ctx.from);
    const info = (g) => ({ geste: g.id, nom: g.label, vers: SS.harmony.label(g.to), prepare: !!g.prep, grille: !!g.grid });
    if (!o.geste) {
      const out = { depuis: { scene: w.ctx.prev ? w.ctx.prev.name : null, tonalite: SS.harmony.label(w.ctx.from) }, joue: kcPlays(res, sc.id), gestes: list.map(info) };
      closeKc();
      return out;
    }
    const g = list.find((x) => x.id === o.geste);
    if (!g) {
      closeKc();
      err(`geste inconnu : « ${o.geste} » (${list.map((x) => x.id).join(', ')})`);
    }
    w.g = g.id;
    w.pass = !!g.iv && (o.passage ? o.passage === 'prepare' : !!g.prep);
    w.own = o.accords ? o.accords !== 'geste' || !g.grid : !g.grid;
    w.follow = !!o.suivent;
    kcBuild(w);
    if (!w.ctx.prev) w.pass = false;
    if (!w.ctx.after.length) w.follow = false;
    const c = w.ctx;
    const r = { scene: c.name, depuis: SS.harmony.label(c.from), vers: SS.harmony.label(g.to), passage: w.pass ? 'préparé' : 'direct', accords: w.own ? 'les siens' : 'ceux du geste', suivent: w.follow ? c.after.map((x) => x.name) : [] };
    applyKc();
    draftSoon();
    return r;
  }
  function creer() {
    needPlan();
    createWizSong();
    return S.wiz ? 'confirmation' : 'creee';
  }
  /* ---------- Musique de film : repères, courbes, harmonie, articulations ---------- */
  const needFilm = () => {
    need();
    if (!film()) err('le style n’est pas « Musique de film » : StepSeq.assistantStyle({ style: "film" })');
  };
  function filmEtat() {
    needFilm();
    const f = filmOf();
    const tm = FM().timing(f);
    const sp = spec();
    const last = tm.sections.length - 1;
    const orchMu = musicians().find((m) => m.orch);
    return {
      modele: filmTpl() ? preset().id : null,
      titre: f.title || '',
      entree: f.start || 0,
      fin: f.end,
      bpm: tm.bpm,
      mesures: tm.bars,
      reperes: tm.marks.map((m, i) => {
        const s = tm.sections[i];
        const sec = sp && s && sp.sections[s.id];
        const auto = s ? FM().autoHarm(s, i === last, parseKeyStr(f.key || 'D minor').mode) : null;
        return {
          index: i, temps: m.t, mesure: m.bar + 1, emotion: FM().emoOf(m.emo).k, nom: m.name || '', tension: m.ten, energie: m.ene, tempo: m.own ? m.bpm : null,
          synchro: !!m.sync, ecart: Math.round((m.drift || 0) * 1000) / 1000, dialogue: !!m.dlg, pointDOrgue: !!m.hold,
          harmonie: m.harm && FM().HARM[m.harm] ? m.harm : auto, harmonieAuto: auto,
          theme: f.motif && s ? FM().treatOf(f, s) : null,
          accords: sec && sec.grid ? sec.grid.map((g) => chordOf(sec.key ? parseKeyStr(sec.key) : parseKeyStr(f.key || 'D minor'), g).name) : [],
          nuance: sec ? sec.dyn || null : null,
          articulations: sec && sec.art ? Object.keys(sec.art).filter((k) => sec.art[k]) : [],
        };
      }),
      motif: f.motif
        ? { contour: f.motif.cont, intervalle: f.motif.intv, rythme: f.motif.rhy, notes: f.motif.n, choix: f.motif.pick || 0, phrase: f.motif.ph || 'qr', hauteurs: FM().motifOf(f).map((n) => SS.noteName(n.m)), midi: FM().motifOf(f).map((n) => n.m) }
        : null,
      orchestre: orchMu ? ensOf(musState()[orchMu.id]).id : null,
      emotions: FM().EMOS.map((x) => x.k),
      traitements: Object.keys(FM().TREATMENTS),
      harmonies: FM().HARMONY.map((x) => x.k),
      articulations: ['trem', 'pizz', 'glock', 'marimba', 'bells'],
    };
  }
  /** Change un repère (le modèle devient une scène libre au premier changement), en ajoute ou en retire un. */
  function filmRepere({ index, ajouter, supprimer, temps, emotion, nom, tension, energie, tempo, synchro, dialogue, pointDOrgue, harmonie, articulations } = {}) {
    needFilm();
    if (filmTpl()) filmUnlock();
    const f = S.film;
    const n = f.cues.length;
    const num = (v, lo, hi, what) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : err(`${what} : un nombre de ${lo} à ${hi}`));
    if (ajouter != null) {
      if (n >= 12) err('12 repères au plus');
      const t = +ajouter;
      if (!Number.isFinite(t) || t <= (f.start || 0) || t >= f.end) err(`ajouter : un temps en secondes entre ${f.start || 0} et ${f.end}`);
      f.cues.push({ t, emo: 'suspense', name: '', ten: 3, ene: 3 });
      f.cues.sort((a, b) => a.t - b.t);
      index = f.cues.findIndex((c) => c.t === t);
    }
    const i = index == null ? err('index : le n° du repère (voir assistantFilm())') : num(index, 0, f.cues.length - 1, 'index');
    if (supprimer) {
      if (f.cues.length <= 1) err('il faut garder au moins un repère');
      f.cues.splice(i, 1);
      filmChanged();
      return filmEtat();
    }
    const c = f.cues[i];
    if (temps != null) {
      if (i === 0) err('le premier repère est l’entrée de la musique : change-la avec la scène');
      c.t = Math.max((f.start || 0) + 0.1, Math.min(f.end - 0.1, +temps || 0));
      f.cues.sort((a, b) => a.t - b.t);
    }
    if (emotion != null) {
      const e = FM().EMOS.find((x) => fold(x.k) === fold(emotion) || fold(x.label) === fold(emotion));
      c.emo = e ? e.k : err(`émotion inconnue : « ${emotion} » (${FM().EMOS.map((x) => x.k).join(', ')})`);
    }
    if (nom != null) c.name = String(nom);
    if (tension != null) c.ten = num(tension, 1, 5, 'tension');
    if (energie != null) c.ene = num(energie, 1, 5, 'energie');
    if (synchro != null) f.cues.forEach((x) => (x.sync = synchro ? x === c : x === c ? false : x.sync));
    if (dialogue != null) c.dlg = !!dialogue;
    if (pointDOrgue != null) c.hold = !!pointDOrgue;
    if (harmonie != null) {
      if (harmonie === '' || fold(harmonie) === 'auto') delete c.harm;
      else c.harm = FM().HARM[harmonie] ? harmonie : err(`harmonie inconnue : « ${harmonie} » (${FM().HARMONY.map((x) => x.k).join(', ')}, auto)`);
    }
    if (tempo != null) {
      const c = f.cues[i];
      if (!+tempo) delete c.bpm; // 0 : le tempo de la scène
      else c.bpm = num(tempo, FM().TEMPO_MIN, FM().TEMPO_MAX, 'tempo');
    }
    if (articulations != null) {
      if (typeof articulations !== 'object') err('articulations : { trem, pizz, glock, marimba, bells } (true / false)');
      c.art = { ...(c.art || {}), ...articulations };
    }
    filmChanged();
    return filmEtat();
  }

  /** Remplace la scène libre par une scène donnée (scène d'exercice du tutoriel, js/tutorial.js). */
  function filmScene(f) {
    needFilm();
    S.film = FM().editable(f);
    setPreset('scene');
    filmChanged();
    return filmEtat();
  }

  /* ---------- Effets et transitions, mouvements de son ----------
   * Mêmes réglages que l'étape Effets et transitions (S.wiz.fx, parts[section].fx) et que la carte Mouvements de son de
   * l'étape Arrangement (S.wiz.arr.moves). Noms français ↔ clés du moteur (junctionDefaults dans js/bandsong.js). */
  const needRes = () => {
    needPlan();
    return wizSong().res || err('cette inspiration n’a pas de plan de chanson');
  };
  const ROLE_FR = { ambiance: 'swell', swell: 'swell', montee: 'riser', riser: 'riser', descente: 'down', down: 'down', rien: 'none', none: 'none' };
  const ROLE_OUT = { swell: 'ambiance', riser: 'montee', down: 'descente', none: 'rien' };
  const FILT_FR = { passebas: 'lp', lp: 'lp', passehaut: 'hp', hp: 'hp', aucun: 'none', sans: 'none', none: 'none' };
  const FILT_OUT = { lp: 'passeBas', hp: 'passeHaut', none: 'aucun' };
  const IMPACT_FR = { 'grave+crash': 'both', both: 'both', crash: 'crash', grave: 'impact', impact: 'impact' };
  const IMPACT_OUT = { both: 'grave+crash', crash: 'crash', impact: 'grave' };
  const LOOP_FR = { shaker: 'sh', sh: 'sh', conga: 'cg', cg: 'cg', tom: 'tom' };
  const keyOf = (o, map, what) => {
    const v = map[fold(o).replace(/[\s_-]/g, '')];
    return v || err(`${what} : « ${o} » inconnu (${[...new Set(Object.keys(map))].join(', ')})`);
  };
  const num = (v, lo, hi, what) => {
    const n = Number(v);
    if (!(n >= lo && n <= hi)) err(`${what} : entre ${lo} et ${hi}`);
    return n;
  };
  /** Réglages d'une jonction en noms français : false si l'effet est éteint. */
  function fxOut(e, withFx) {
    const b = BEAT();
    const o = {
      montee: e.riser.on && { mesures: e.riser.len, filtre: FILT_OUT[e.riser.filter] || e.riser.filter },
      filtre: e.hp.on && { hz: e.hp.freq },
      cymbaleInversee: e.rev.on && { temps: e.rev.len / b },
      silence: e.gap.len > 0 && { temps: e.gap.len / b },
      impact: e.impact.on && { type: IMPACT_OUT[e.impact.type] || e.impact.type, niveau: e.impact.level },
      descente: e.down.on && { mesures: e.down.len },
      retraitBatterie: e.retrait.on && { mesures: e.retrait.len },
      fragmentation: !!e.frag.on,
      pedale: e.pedal.on && { mesures: e.pedal.len, note: e.pedal.note === 'tonic' ? 'tonique' : 'dominante' },
      elargissement: e.widen.on && { mesures: e.widen.len },
      suspension: e.susp.on && { temps: e.susp.len / b },
    };
    if (!withFx) ['montee', 'cymbaleInversee', 'impact', 'descente'].forEach((k) => o[k] && (o[k] = { ...o[k], muet: 'pas de musicien Effets' }));
    return o;
  }
  function effets() {
    const res = needRes();
    const { cols } = wizSong();
    const withFx = hasRole('fx');
    const withPerc = hasRole('perc');
    const transitions = fxJoins(res).map((j) => {
      const e = fxEff(j);
      const r = fxRecipeOf(e, withFx);
      return { n: j.i + 1, de: j.from.name, vers: j.to.name, mesure: j.at + 1, statut: { auto: 'générée', hand: 'à la main', plan: 'plan' }[TR().junctionStatus(j)], recette: r ? FX_RECIPES.find((x) => x[0] === r)[1] : fxCount(e, withFx) ? 'Sur mesure' : 'Aucune', retouchee: !!(S.wiz.fx && S.wiz.fx.junctions && S.wiz.fx.junctions[j.key]), effets: fxOut(e, withFx) };
    });
    const Pm = fxPercModel(cols);
    const seen = new Set();
    const scenes = res.scenes.filter((sc) => !seen.has(sc.sec) && seen.add(sc.sec)).map((sc) => {
      const plan = (specEff().sections[sc.sec] || {}).fx || 'none';
      const own = (S.wiz.parts[sc.sec] && S.wiz.parts[sc.sec].fx) || {};
      const mode = own.mode || plan;
      const fx = { role: ROLE_OUT[mode], plan: ROLE_OUT[plan], niveau: own.level == null ? 1 : own.level };
      if (mode === 'swell') Object.assign(fx, { rythme: Math.min(own.every || 4, sc.bars), couleur: own.color === 'bright' ? 'claire' : 'sombre' });
      if (mode === 'riser') Object.assign(fx, { longueur: Math.min(own.len || sc.bars, sc.bars), filtre: FILT_OUT[own.filter || 'lp'] });
      if (mode === 'down') fx.dureeDescente = own.dlen || 2;
      const out = { scene: sc.sec, nom: sc.name, mesures: sc.bars, ...(withFx ? { musicienEffets: fx } : {}) };
      if (withPerc) out.percussions = Object.fromEntries(SS.bandSong.PERC_LOOPS.map((lp) => [lp.name.toLowerCase(), Pm.has(lp) ? Pm.on(sc, lp) : 'pas dans le kit']));
      return out;
    });
    const kept = new Set(keptMoves());
    const list = arrMoves(res);
    const mouvements = AR().MOVES.map((d) => {
      const x = list.find((m) => m.id === d.id);
      return x ? { id: x.id, nom: x.label, pourquoi: x.why, garde: kept.has(x.id) } : { id: d.id, nom: d.label, propose: false };
    });
    return {
      musicienEffets: withFx, percussionniste: withPerc,
      ...(withPerc ? { stylePercussions: ((S.wiz.fx && S.wiz.fx.perc) || {}).style || 'techno' } : {}),
      transitions, scenes, mouvements,
    };
  }
  /** La jonction visée : n° (1 = entre le 1er et le 2e bloc), « Couplet > Refrain », ou le nom de la scène d'arrivée. */
  function joinOf(res, ref) {
    const joins = fxJoins(res);
    if (!joins.length) err('la chanson n’a qu’un bloc : aucune transition');
    if (typeof ref === 'number' || /^\d+$/.test(String(ref))) return joins[Number(ref) - 1] || err(`transition : de 1 à ${joins.length}`);
    const parts = String(ref).split(/\s*(?:>|→|->)\s*/);
    if (parts.length === 2) {
      const [a, b] = parts.map((x) => secId(x));
      return joins.find((j) => j.from.sec === a && j.to.sec === b) || err(`pas de transition ${secName(a)} → ${secName(b)} dans l’arrangement`);
    }
    const b = secId(ref);
    return joins.find((j) => j.to.sec === b) || err(`aucune transition n’entre dans « ${secName(b)} »`);
  }
  function transition(ref, { recette, effets: fx, reset } = {}) {
    const res = needRes();
    if (ref == null) err('transition : son n° (voir assistantEffets()), « Couplet > Refrain » ou la scène d’arrivée');
    const j = joinOf(res, ref);
    const withFx = hasRole('fx');
    if (reset) delete fxState().junctions?.[j.key];
    if (recette != null) {
      const r = FX_RECIPES.find((x) => x[0] === recette || fold(x[1]) === fold(recette)) || err(`recette inconnue : « ${recette} » (${FX_RECIPES.map((x) => x[1]).join(', ')})`);
      fxApplyRecipe(j.key, fxEff(j), r[0], j.from.bars);
    }
    if (fx != null) {
      if (typeof fx !== 'object') err('effets : un objet { montee, filtre, cymbaleInversee, silence, impact, descente, retraitBatterie, fragmentation, pedale, elargissement, suspension }');
      const b = BEAT();
      const bars = j.from.bars;
      const on = (v) => v !== false && v != null;
      const o = (v) => (v && typeof v === 'object' ? v : {});
      const SET = {
        montee: (v) => ['riser', { on: on(v), ...(o(v).mesures != null ? { len: Math.round(num(o(v).mesures, 1, bars, 'montee.mesures')) } : {}), ...(o(v).filtre != null ? { filter: keyOf(o(v).filtre, FILT_FR, 'montee.filtre') } : {}) }],
        filtre: (v) => ['hp', { on: on(v), ...(o(v).hz != null ? { freq: Math.round(num(o(v).hz, 200, 4000, 'filtre.hz')) } : {}) }],
        cymbaleInversee: (v) => ['rev', { on: on(v), ...(o(v).temps != null ? { len: Math.round(num(o(v).temps, 1, 2 * SPB() / b, 'cymbaleInversee.temps')) * b } : {}) }],
        silence: (v) => ['gap', { len: !on(v) ? 0 : Math.round(num(o(v).temps ?? 1, 1, SPB() / b, 'silence.temps')) * b }],
        impact: (v) => ['impact', { on: on(v), ...(o(v).type != null ? { type: keyOf(o(v).type, IMPACT_FR, 'impact.type') } : {}), ...(o(v).niveau != null ? { level: num(o(v).niveau, 0.2, 1, 'impact.niveau') } : {}) }],
        descente: (v) => ['down', { on: on(v), ...(o(v).mesures != null ? { len: num(o(v).mesures, 2, 4, 'descente.mesures') >= 3 ? 4 : 2 } : {}) }],
        retraitBatterie: (v) => ['retrait', { on: on(v), ...(o(v).mesures != null ? { len: Math.min(bars, num(o(v).mesures, 1, 2, 'retraitBatterie.mesures') >= 1.5 ? 2 : 1) } : {}) }],
        fragmentation: (v) => ['frag', { on: on(v) }],
        pedale: (v) => ['pedal', { on: on(v), ...(o(v).mesures != null ? { len: num(o(v).mesures, 2, 4, 'pedale.mesures') >= 3 ? 4 : 2 } : {}), ...(o(v).note != null ? { note: /^t/.test(fold(o(v).note)) ? 'tonic' : 'dom' } : {}) }],
        elargissement: (v) => ['widen', { on: on(v), ...(o(v).mesures != null ? { len: num(o(v).mesures, 2, 4, 'elargissement.mesures') >= 3 ? 4 : 2 } : {}) }],
        suspension: (v) => ['susp', { on: on(v), ...(o(v).temps != null ? { len: (num(o(v).temps, 1, 2, 'suspension.temps') >= 1.5 ? 2 : 1) * b } : {}) }],
      };
      const f = fxState();
      const J = (f.junctions = f.junctions || {});
      const cur = (J[j.key] = J[j.key] || {});
      for (const [k, v] of Object.entries(fx)) {
        if (v === undefined) continue;
        const set = SET[k] || err(`effet inconnu : « ${k} » (${Object.keys(SET).join(', ')})`);
        const [ik, patch] = set(v);
        cur[ik] = { ...(cur[ik] || {}), ...patch };
      }
      fxChanged();
    } else if (reset && recette == null) fxChanged();
    const e = fxEff(j);
    const r = fxRecipeOf(e, withFx);
    const same = fxJoins(res).filter((x) => x.key === j.key).length;
    return {
      n: j.i + 1, de: j.from.name, vers: j.to.name,
      recette: r ? FX_RECIPES.find((x) => x[0] === r)[1] : fxCount(e, withFx) ? 'Sur mesure' : 'Aucune',
      effets: fxOut(e, withFx),
      ...(same > 1 ? { aussi: `même réglage pour les ${same} transitions ${j.from.name} → ${j.to.name}` } : {}),
      ...(!withFx && fx && ['montee', 'cymbaleInversee', 'impact', 'descente'].some((k) => fx[k]) ? { attention: 'pas de musicien Effets : montée, cymbale, impact et descente restent muets (assistantEffetsScene({ ajouter: "effets" }))' } : {}),
    };
  }
  function effetsScene(ref, { role, niveau, rythme, couleur, longueur, filtre, dureeDescente, percussions, stylePercussions, ajouter } = {}) {
    const res = needRes();
    if (ajouter != null) {
      const r = /^perc/.test(fold(ajouter)) ? 'perc' : /^(effet|fx)/.test(fold(ajouter)) ? 'fx' : err('ajouter : "effets" ou "percussionniste"');
      if (!hasRole(r)) {
        if (!BG().canAdd(group())) err('le groupe est complet (10 musiciens)');
        if (!preset().musicians.some((x) => x.role === r)) err('cette inspiration n’a pas ce musicien');
        fxAddMember(r);
      }
    }
    const sec = ref == null && ajouter != null && role == null && percussions == null && stylePercussions == null ? null : secId(ref);
    if (sec) {
      const sc = res.scenes.find((x) => x.sec === sec) || err(`« ${secName(sec)} » n’est pas dans l’arrangement`);
      const plan = (specEff().sections[sec] || {}).fx || 'none';
      const patch = {};
      if (role != null) {
        const m = keyOf(role, ROLE_FR, 'role');
        patch.mode = m === plan ? undefined : m;
      }
      if (niveau != null) {
        const v = num(niveau, 0.2, 1.5, 'niveau');
        patch.level = v === 1 ? undefined : v;
      }
      if (rythme != null) {
        const v = fold(rythme) === 'tenue' ? sc.bars : Math.round(num(rythme, 1, sc.bars, 'rythme (mesures entre deux souffles)'));
        patch.every = v === 4 ? undefined : v;
      }
      if (couleur != null) patch.color = /^cl|^bright/.test(fold(couleur)) ? 'bright' : undefined;
      if (longueur != null) {
        const v = Math.round(num(longueur, 1, sc.bars, 'longueur (mesures)'));
        patch.len = v >= sc.bars ? undefined : v;
      }
      if (filtre != null) {
        const v = keyOf(filtre, FILT_FR, 'filtre');
        patch.filter = v === 'lp' ? undefined : v;
      }
      if (dureeDescente != null) {
        const v = num(dureeDescente, 1, 4, 'dureeDescente');
        patch.dlen = v >= 3 ? 4 : v >= 1.5 ? undefined : 1;
      }
      if (Object.keys(patch).length) {
        if (!hasRole('fx')) err('pas de musicien Effets : assistantEffetsScene({ ajouter: "effets" })');
        putPart(sec, 'fx', patch);
      }
      if (percussions != null) {
        if (!hasRole('perc')) err('pas de Percussionniste : assistantEffetsScene({ ajouter: "percussionniste" })');
        if (typeof percussions !== 'object') err('percussions : { shaker, conga, tom } : true / false');
        const { cols } = wizSong();
        const Pm = fxPercModel(cols);
        const f = fxState();
        const Lp = ((f.perc = f.perc || {}).loops = f.perc.loops || {});
        for (const [k, v] of Object.entries(percussions)) {
          const lp = SS.bandSong.PERC_LOOPS.find((x) => x.id === keyOf(k, LOOP_FR, 'percussions'));
          if (v && !Pm.has(lp)) {
            // la pièce manque au kit du Percussionniste : on l'ajoute, comme le bouton « + Shaker »
            const mu = musicians().find((m) => m.role === 'perc');
            const pc = musState()[mu.id].pieces.find((q) => q.piece.split('@')[0] === lp.piece);
            if (pc) pc.on = true;
            else musState()[mu.id].pieces.push({ piece: lp.piece, on: true });
            if (S.wiz.mix) mixSync();
            dropListen();
          }
          (Lp[sec] = Lp[sec] || {})[lp.id] = !!v;
        }
      }
    }
    if (stylePercussions != null) {
      if (!hasRole('perc')) err('pas de Percussionniste : assistantEffetsScene({ ajouter: "percussionniste" })');
      const s = SS.bandSong.PERC_STYLES.find((x) => x.id === fold(stylePercussions) || fold(x.name).startsWith(fold(stylePercussions))) || err(`stylePercussions : ${SS.bandSong.PERC_STYLES.map((x) => x.id).join(', ')}`);
      (fxState().perc = fxState().perc || {}).style = s.id;
    }
    fxChanged();
    return effets().scenes.find((x) => x.scene === sec) || effets();
  }
  function mouvements({ garder = [], retirer = [] } = {}) {
    const res = needRes();
    const list = arrMoves(res);
    const idOf = (r) => {
      const x = list.find((m) => m.id === r || fold(m.label) === fold(r) || fold(m.label).startsWith(fold(r)));
      return x ? x.id : err(`mouvement inconnu ou pas proposé pour cette chanson : « ${r} » (${list.map((m) => `${m.id} : ${m.label}`).join(', ') || 'aucun proposé'})`);
    };
    const g = [].concat(garder).map(idOf);
    const r = new Set([].concat(retirer).map(idOf));
    arrState().moves = [...new Set([...keptMoves(), ...g])].filter((id) => !r.has(id));
    S.wiz.arrMove = null;
    syncMoves();
    touched();
    return effets().mouvements;
  }

  /* ---------- Jeu par scène, mélodie écrite, versions A/B (chanson guidée par Claude) ---------- */
  /** L'instrument d'un musicien (sa cible de réglages par scène, voir insSteps). */
  function insOf(ref) {
    const mu = muId(ref);
    return insSteps().find((t) => t.musician === mu.id) || err(`« ${labelOf(mu)} » n’a pas de réglages par scène (musicien Effets : assistantEffetsScene)`);
  }
  /** La scène jouée (vue des étapes instrument) : celle de l'arrangement, sinon la section seule. */
  const sceneRef = (sec) => ((wizSong().res || { scenes: [] }).scenes.find((x) => x.sec === sec) || sceneOf(sec));
  const kindFr = { drums: 'batterie', bass: 'basse', keys: 'clavier', chords: 'nappe', arp: 'arpège', guitar: 'guitariste', melody: 'mélodie', orch: 'orchestre', horns: 'cuivres', ambient: 'ambient', sampler: 'sampler' };
  /** Motifs d'un instrument : [{ id, nom, … }] dans la mesure de la chanson. */
  function motifList(T, tous) {
    // ★ de la scène affichée (Basse, Nappe, Guitariste : js/scenestars.js)
    const shown = S.wiz.hscene ? S.wiz.res.scenes.find((x) => x.id === S.wiz.hscene) : null;
    const starIds = (kind, jeu) => (shown ? sceneStarsOf(shown, { kind }, jeu) : []);
    if (T.kind === 'drums') {
      const lib = meterLib() || (tous ? Object.keys(SS.DRUM_PATTERNS) : [drumStyle()]).flatMap((st) => SS.DRUM_PATTERNS[st].map((p) => ({ ...p, st })));
      return lib.filter((p) => BS().fitLanes(p.lanes)).map((p) => ({ id: p.id, nom: p.name, style: p.st, energie: p.energy || null }));
    }
    if (T.kind === 'bass') {
      const M = SS.bassMotifs;
      return M.all().filter((id) => SPB() === 16 || BS().meterOK('bass', id)).map((id) => ({ id, nom: M.name(id), description: M.desc(id), groupe: (M.GROUPS.find((g) => g[2].includes(id)) || [null, null])[1], famille: (M.FAMS.find((f) => f[0] === M.familyOf(id)) || [])[1], conseille: starIds('bass').includes(id) }));
    }
    if (T.kind === 'chords') return padModes(T).filter(([id]) => (/^g:/.test(id) ? gtrFits(id) : BS().meterOK('chords', id))).map(([id, nom, description]) => ({ id, nom, description, ...(/^g:/.test(id) ? {} : { famille: (SS.padMotifs.FAMS.find((f) => f[0] === SS.padMotifs.familyOf(id)) || [])[1], conseille: starIds('chords').includes(id) }) }));
    if (T.kind === 'sampler') {
      // musicien Sampler : les 7 jeux de la boucle, ★ = le jeu conseillé dans la scène affichée
      const r = shown ? smpReport(shown, T) : null;
      return SS.samplerBand.JEUX.map((j) => ({ id: j.id, nom: j.label, description: j.sub, conseille: !!r && r.star === j.id }));
    }
    if (T.kind === 'arp') return SS.MOTIFS.map((m) => ({ id: m.id, nom: m.name, categorie: ((SS.MOTIF_CATS.find((c) => c.id === m.cat) || {}).label || m.cat) }));
    if (T.kind === 'horns') {
      const stars = SS.horns.sceneStars(S.wiz.hscene ? (S.wiz.res.scenes.find((x) => x.id === S.wiz.hscene) || {}).sec : '', hformOf(musState()[T.musician]).id);
      const FAM = Object.fromEntries(SS.horns.FAMS);
      return SS.horns.jeux(hformOf(musState()[T.musician]).id).map((j) => ({ id: j.id, nom: j.label, description: j.text, famille: FAM[j.fam], conseille: stars.includes(j.id), ...(j.n ? { fichier: j.n } : {}) }));
    }
    if (T.kind === 'orch') {
      // orchestre : les jeux de cordes (js/orchjeux.js), ★ = conseillés pour la scène affichée et l'effectif
      const ens = ensOf(musState()[T.musician]).id;
      const stars = SS.orchJeux.stars(S.wiz.hscene ? (S.wiz.res.scenes.find((x) => x.id === S.wiz.hscene) || {}).sec : '', ens);
      const FAM = Object.fromEntries(SS.orchJeux.FAMS);
      return SS.orchJeux.JEUX.map((j) => ({ id: j.id, nom: j.label, description: j.text, famille: FAM[j.fam], jeux: j.arts.map((a) => SS.orchJeux.ART_LABEL[a]), conseille: stars.includes(j.id) }));
    }
    if (T.kind === 'keys') {
      const K = SS.keyboardist;
      const fam = Object.fromEntries(Object.values(K.FAMILIES).flat());
      return ['acc', 'arp'].flatMap((j) => K.modesOf(j).filter(kbFits).map((id) => ({ id, nom: K.name(id), jeu: j === 'arp' ? 'arpèges' : 'accords', famille: fam[K.familyOf(id)], styles: K.stylesOf(id) })));
    }
    if (T.kind === 'guitar') {
      const G = SS.guitarist;
      const fam = Object.fromEntries(Object.values(G.FAMILIES).flat());
      return ['arp', 'acc', 'riff'].flatMap((j) => G.modesOf(j).filter(gtFits).map((id) => ({ id, nom: gtName(id), jeu: { arp: 'arpèges', acc: 'accords', riff: 'riffs' }[j], famille: fam[G.familyOf(id)], styles: G.stylesOf(id), conseille: starIds('guitar', j).includes(id) })));
    }
    return [];
  }
  function findIn(list, ref, what) {
    const f = fold(ref);
    return list.find((x) => x.id === ref) || list.find((x) => fold(x.nom) === f) || list.find((x) => fold(x.nom).startsWith(f)) || err(`${what} inconnu : « ${ref} » (assistantMotifs pour la liste)`);
  }
  /** Ce que joue chaque musicien dans une scène : { nom du musicien: « Croches » | « muette »… }. */
  function jeuScene(sec) {
    const sc = sceneRef(sec);
    return Object.fromEntries(insSteps().map((T) => [T.title, String(instSub(T, sc))]));
  }
  function motifs(ref, tous) {
    needPlan();
    const T = insOf(ref);
    const out = { musicien: T.title, type: kindFr[T.kind] || T.kind, mesure: sigOf(), motifs: motifList(T, tous) };
    if (T.kind === 'melody') out.conseil = 'pas de motifs : assistantEcrireMelodie({ scene, notes }) ou assistantMelodie() (🎲)';
    if (T.kind === 'orch') out.conseil = 'le jeu des cordes par scène : assistantJeu({ motif: id du jeu }) ; « orch » = orchestration sans jeu ; joue: false pour qu’il se taise';
    if (T.kind === 'ambient') out.conseil = 'pas de motifs : par scène, assistantJeu({ presence, mouvement, hasard, joue })';
    out.scenes = Object.keys(specEff().sections).map((sec) => ({ scene: secName(sec), joue: String(instSub(T, sceneRef(sec))) }));
    return out;
  }
  function jeu(ref, scenes, { motif, joue, presence, mouvement, hasard, mainGauche, clavier } = {}) {
    needPlan();
    const T = insOf(ref);
    const secs = (scenes === '*' || fold(scenes) === 'toutes' ? Object.keys(specEff().sections) : [].concat(scenes == null ? [null] : scenes)).map(secId);
    // musicien Ambient : présence, mouvement et hasard de la scène (parts[sec].inst[id].amb)
    const ambArgs = presence != null || mouvement != null || hasard != null;
    if (ambArgs && T.kind !== 'ambient') err(`« ${T.title} » n’est pas un musicien Ambient : presence, mouvement et hasard sont pour lui`);
    let lh = null;
    if (mainGauche != null) {
      if (T.kind !== 'keys') err(`« ${T.title} » n’est pas un Clavier : mainGauche est pour lui`);
      lh = { basse: 'basse', octave: 'oct', octaves: 'oct', oct: 'oct', aucune: 'aucune', rien: 'aucune' }[fold(mainGauche)] || err('mainGauche : basse, octaves ou aucune');
    }
    // réglages du Clavier (boutons et fenêtre Avancé) : { voicing, energie, pedale, mainHumaine, registre, accent, septieme, neuvieme, sus4, etalement, swing, equilibre, octaves, pas }
    let kset = null;
    if (clavier != null) {
      if (T.kind !== 'keys') err(`« ${T.title} » n’est pas un Clavier : clavier est pour lui`);
      if (typeof clavier !== 'object') err('clavier : un objet { voicing, energie, pedale, … }');
      const MAP = { voicing: 'voice', energie: 'energy', pedale: 'pedal', mainhumaine: 'human', registre: 'reg', accent: 'accent', septieme: 'col7', neuvieme: 'col9', sus4: 'sus', etalement: 'roll', swing: 'swing', equilibre: 'bal', octaves: 'oct', pas: 'pat' };
      kset = {};
      Object.entries(clavier).forEach(([k, v]) => {
        const key = MAP[fold(k).replace(/[^a-z0-9]/g, '')] || err(`clavier : ${k} inconnu (${Object.keys(MAP).join(', ')})`);
        if (key === 'pat' && v != null && !KB().parsePat(String(v))) err('clavier.pas : 16 pas séparés par des espaces (« . » = rien), jetons B b O F L1 L5 L8 C C9 c k T M1 M3 M5 M8 1 3 5 7 8 9 10 12 15, plusieurs par pas avec +');
        kset[key] = v == null ? undefined : key === 'pat' ? String(v) : v;
      });
    }
    if (motif == null && joue == null && !ambArgs && !lh && !kset) err(T.kind === 'ambient' ? 'donne presence, mouvement, hasard, ou joue: true / false' : 'donne un motif, ou joue: true / false');
    let amb = null;
    if (ambArgs) {
      const pick = (v, list, what) => (v == null ? undefined : (list.find((x) => fold(x[0]) === fold(v) || fold(x[1]) === fold(v)) || err(`${what} : ${list.map((x) => fold(x[1])).join(', ')}`))[0]);
      const h0 = hasard == null ? undefined : Number(hasard);
      if (h0 !== undefined && !(h0 >= 0 && h0 <= 1)) err('hasard : de 0 à 1');
      amb = { p: pick(presence, AM().AMB_P, 'presence'), mv: pick(mouvement, AM().AMB_MV, 'mouvement'), r: h0 };
    }
    let m = null;
    if (motif != null && joue !== false) {
      if (T.kind === 'melody' || T.kind === 'ambient') err(`« ${T.title} » (${kindFr[T.kind]}) n’a pas de motifs : seulement joue: true / false`);
      m = findIn(motifList(T, true), String(motif), 'motif');
    }
    secs.forEach((sec) => {
      const sc = sceneRef(sec);
      if (joue === false) return void putOff(sec, T, true);
      putOff(sec, T, false);
      if (lh || kset) {
        const K = KB();
        const k = { ...K.normalize((partOf(sec, T) || {}).keys), ...(lh ? { lh } : {}), ...(kset || {}) };
        const n = K.normalize(Object.fromEntries(Object.entries(k).filter(([, v]) => v !== undefined)));
        const keep = Object.fromEntries(Object.keys(K.DEF).filter((key) => n[key] !== K.DEF[key]).map((key) => [key, n[key]]));
        putPart(sec, T, { keys: Object.keys(keep).length ? keep : undefined });
        if (!m) return;
      }
      if (amb) {
        const cur = { ...((partOf(sec, T) || {}).amb || {}) };
        Object.entries(amb).forEach(([k, v]) => v !== undefined && (cur[k] = v));
        if (cur.p === 'mid') delete cur.p;
        if (cur.mv === 'stable') delete cur.mv;
        putPart(sec, T, { amb: Object.keys(cur).length ? cur : undefined });
      } else if (m && T.kind === 'sampler') putPart(sec, T, { smp: { jeu: m.id } });
      else if (m && T.kind === 'horns') putPart(sec, T, { horns: { ...((partOf(sec, T) || {}).horns || {}), jeu: m.id } });
      else if (m && T.kind === 'orch') putPart(sec, T, { orch: { ...((partOf(sec, T) || {}).orch || {}), jeu: m.id } });
      else if (m && T.kind === 'drums') putPart(sec, T, { style: m.style, pattern: m.id, edits: undefined });
      else if (m && T.kind === 'arp') {
        const cur = arpOne(sc, T);
        putPart(sec, T, { one: A1().normalize({ ...cur, ...SS.motifPatch(cur, SS.MOTIFS.find((x) => x.id === m.id)) }), mode: undefined });
      } else if (m) {
        putPart(sec, T, { mode: m.id === planMode(sc, T) ? undefined : m.id });
        if (T.kind === 'bass') pruneAccents(sc, T);
      } else {
        const o = partOf(sec, T) || {};
        if (!(o.mode || o.one || o.lead || o.pattern || o.edits || planMode(sc, T)) && SS.bandSong.DEFAULT_MODE[T.kind]) putPart(sec, T, { mode: SS.bandSong.DEFAULT_MODE[T.kind] });
      }
    });
    touched();
    return { musicien: T.title, scenes: secs.map((sec) => ({ scene: secName(sec), joue: String(instSub(T, sceneRef(sec))) })) };
  }
  /** Mélodie imposée d'une scène (notes MIDI absolues, pas depuis le début de la scène). */
  /**
   * « Mon motif de basse » écrit par Claude (comme la fenêtre Avancé… de l'étape Basse) : notes au format du moteur ;
   * le motif va dans la chanson (S.wiz.myBass) et, si garder, dans « Mes motifs » ; renvoie son id pour jeu().
   */
  function ecrireBasse(nom, notes, { garder = true, id = null } = {}) {
    needPlan();
    const MB = SS.myBass;
    const m = MB.clean({ id: id && MB.isMine(id) ? id : MB.newId(), name: nom || 'Mon motif', meter: MB.meterOf(SPB(), BEAT()), notes });
    if (!m.notes.length) err('notes : au moins une note');
    MB.register([m]);
    S.wiz.myBass = { ...(S.wiz.myBass || {}), [m.id]: m };
    if (garder) MB.keep(m);
    S.wiz.sig = null;
    return m;
  }
  function ecrireMelodie(ref, scene, notes, how) {
    needPlan();
    const T = ref != null ? insOf(ref) : insSteps().find((t) => t.kind === 'melody') || err('aucun musicien Mélodie : assistantMusicien({ ajouter: "melodie" })');
    if (T.kind !== 'melody') err(`« ${T.title} » est de type ${kindFr[T.kind]} : la mélodie va à un musicien de type mélodie`);
    const sec = secId(scene);
    const sc = sceneRef(sec);
    const max = sc.bars * SPB();
    if (notes == null || (Array.isArray(notes) && !notes.length)) {
      putPart(sec, T, { lead: undefined });
      touched();
      return { musicien: T.title, scene: secName(sec), notes: 0, message: 'mélodie de l’inspiration rétablie' };
    }
    const events = notes.map((n, i) => {
      if (!(n.pas >= 0 && n.pas < max)) err(`note ${i + 1} : pas ${n.pas} hors de la scène (0 à ${max - 1})`);
      return { step: Math.round(n.pas), len: Math.max(1, Math.min(Math.round(n.dur || 1), max - Math.round(n.pas))), notes: [n.midi], vel: n.vel };
    });
    putOff(sec, T, false);
    putPart(sec, T, { lead: { events, how: how || 'écrite par Claude' } });
    touched();
    return { musicien: T.title, scene: secName(sec), notes: events.length, mesures: sc.bars, frottements: rubs(sc, events) };
  }
  /** Notes qui frottent avec l'accord joué : hors de la gamme, ou hors de l'accord et tenues sur un temps fort. */
  function rubs(sc, events) {
    const grid = gridOf(sc);
    if (!grid.length) return [];
    const glen = Math.max(1, ...grid.map((c) => c.step + c.len));
    const inKey = new Set(HM().scale(sc.key).map((d) => d.pc));
    const out = [];
    events.forEach((e, i) => {
      const pos = e.step % glen;
      const c = grid.find((g) => pos >= g.step && pos < g.step + g.len);
      if (!c) return;
      const ch = chordOf(sc.key, c);
      const iv = (SS.CHORDS.find((x) => x.id === ch.type) || SS.CHORDS[0]).iv;
      const pc = ((e.notes[0] % 12) + 12) % 12;
      if (iv.some((v) => (ch.rootPc + v) % 12 === pc)) return;
      const where = `note ${i + 1} (${noteName(e.notes[0])}, pas ${e.step}) sur ${ch.name}`;
      if (!inKey.has(pc)) out.push(`${where} : hors de la gamme`);
      else if (e.step % BEAT() === 0 && e.len >= BEAT()) out.push(`${where} : hors de l’accord, tenue sur un temps`);
    });
    return out;
  }
  /** Versions A/B : photos du brouillon (gardées pendant la séance), pour comparer deux idées. */
  const shots = new Map();
  function versions({ garder, essayer, oublier } = {}) {
    if (garder != null) {
      needPlan();
      const k = String(garder).trim() || err('nom de version vide');
      shots.set(k, { snap: wizSnapshot(), step: stepRef(S.wiz.step), at: Date.now() });
    }
    if (essayer != null) {
      const v = shots.get(String(essayer).trim()) || err(`version inconnue : « ${essayer} » (${[...shots.keys()].join(', ') || 'aucune'})`);
      const was = L.mode;
      if (was) stopListen();
      if (!wizRestore(v.snap)) err('cette version ne peut plus être rouverte');
      const n = stepNum(v.step);
      if (n && canGo(n)) goStep(n);
      draftSoon();
    }
    if (oublier != null) shots.delete(String(oublier).trim());
    return [...shots.entries()].map(([nom, v]) => ({ nom, heure: new Date(v.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }));
  }

  /**
   * Effets et courbes d'un instrument (pastilles sous le son, carte Automation) : effets = { phaser, phaserSync… } retouchés
   * (null : effacer la clé), revenirEffets = true : ceux du modèle ; dans `scene` : retirer / revenir = réglages (courbes
   * du modèle retirées, ou retouches effacées). Renvoie les pastilles et, par scène, les courbes et leur origine.
   */
  function sonInstrument(ref, { effets, revenirEffets, scene, retirer, revenir } = {}) {
    needPlan();
    const T = insOf(ref);
    const { ms } = fxOf(T);
    let wrote = false;
    if (effets || revenirEffets) {
      const keys = Object.values(WFX().KEYS).flat();
      const o = revenirEffets ? {} : { ...(ms.fxo || {}) };
      Object.entries(effets || {}).forEach(([k, v]) => {
        if (!keys.includes(k)) err(`effet inconnu : ${k} (${keys.join(', ')})`);
        if (v == null) delete o[k];
        else o[k] = +v;
      });
      ms.fxo = Object.keys(o).length ? o : undefined;
      wrote = true;
    }
    if (retirer || revenir) {
      const sc = sceneOf(secId(scene));
      const params = AU().SCENE_AUTO.map((p) => p.id);
      const ids = (l) => [].concat(l || []).map((x) => (params.includes(x) ? x : err(`réglage inconnu : ${x} (${params.join(', ')})`)));
      ids(retirer).forEach((id) => {
        const own = { ...ownAuto(sc.sec, T) };
        delete own[id];
        setAuto(sc, T, own);
        if (modelAuto(sc.sec, T)[id]) setModelState(sc, T, id, 'off');
      });
      ids(revenir).forEach((id) => {
        const own = { ...ownAuto(sc.sec, T) };
        delete own[id];
        setAuto(sc, T, own);
        setModelState(sc, T, id, null);
      });
      wrote = true;
    }
    if (wrote) {
      renderWiz();
      draftSoon();
    }
    const { base, own, eff } = fxOf(T);
    const courbes = {};
    Object.keys(specEff().sections).forEach((sec) => {
      const a = Object.entries(autoOf(sec, T)).map(([k, s]) => ({ reglage: k, origine: s.model ? 'modèle' : s.mine ? 'à moi (remplace le modèle)' : 'à moi' }));
      if (a.length) courbes[sec] = a;
    });
    return { musicien: T.title, effets: WFX().chips(eff, base, own).map((c) => ({ effet: c.id, pastille: c.label, origine: c.model ? 'modèle' : c.mine ? 'à moi' : '' })), reglages: eff, courbes };
  }

  /**
   * Transitions automatiques (barre de l'étape Effets et transitions, js/bandtrans.js) : intensite 1–3 (Discrètes,
   * Normales, Spectaculaires), liaisons vrai / faux. Les transitions réglées à la main sont gardées.
   */
  function transitionsAuto({ intensite, liaisons } = {}) {
    needRes();
    const cur = (S.wiz.fx && S.wiz.fx.genOpt) || {};
    const i = intensite == null ? cur.intensity ?? 1 : Math.round(Number(intensite)) - 1;
    if (!(i >= 0 && i <= 2)) err('intensite : 1 (discrètes), 2 (normales) ou 3 (spectaculaires)');
    const r = TR().generateAll({ intensity: i, links: liaisons == null ? cur.links ?? true : !!liaisons });
    return { generees: r.made, gardees: r.kept, liaisons: r.links };
  }
  const LINK_FR = { aucune: 'none', none: 'none', break: 'break', silence: 'silence', montee: 'rise', rise: 'rise', pont: 'bridge', bridge: 'bridge' };
  /** Liaison d'un passage (« Couplet > Refrain », n° ou scène d'arrivée) : aucune, break, silence, montee, pont. */
  function liaison(ref, type) {
    const res = needRes();
    const k = LINK_FR[fold(type)];
    if (!k) err('liaison : aucune, break, silence, montee ou pont');
    const p = TR().pairOf(joinOf(res, ref));
    if (!p) err('passage introuvable');
    TR().setLink(p, k);
    return { de: secName(p.a), vers: secName(p.b), liaison: p.link ? secName(p.link) : 'aucune' };
  }
  /**
   * Fenêtre « ✦ Varier » (js/bandvary.js) : A et trois variantes d'une scène. o : { ecouter: 'A'…'D', garder: 'B'…'D',
   * ou: 'tous' | 'suivants', autres: true (trois autres) }. Sans rien : ouvre la fenêtre et décrit les variantes.
   */
  function varier(ref, o = {}) {
    needPlan();
    const sec = secId(ref);
    const res = wizSong().res;
    if (!res || !res.scenes.some((x) => x.sec === sec)) err(`scène inconnue : « ${ref} »`);
    const LET = 'ABCD';
    let w = VR().state();
    if (!w || w.sec !== sec) {
      if (!VR().open(sec)) err(`« ${secName(sec)} » ne peut pas varier`);
      w = VR().state();
    } else if (o.autres) VR().reroll();
    const idx = (x, what) => {
      const i = LET.indexOf(String(x).trim().toUpperCase());
      if (i < 0 || !w.list[i]) err(`${what} : une lettre parmi ${LET.slice(0, w.list.length).split('').join(', ')}`);
      return i;
    };
    if (o.ecouter) VR().listen(idx(o.ecouter, 'ecouter'));
    if (o.garder) {
      const i = idx(o.garder, 'garder');
      if (!i) err('garder : B, C ou D (A est la scène telle qu’elle est)');
      const r = VR().apply(i, o.ou === 'suivants' ? 'later' : 'all');
      draftSoon();
      return { gardee: LET[i], intention: r.label, scene: r.name };
    }
    const nameOf = (key) => (w.ins.find((x) => x.key === key) || {}).name || key;
    return {
      scene: secName(sec),
      passages: res.song.reduce((a, b) => a + ((res.scenes.find((x) => x.id === b.scene) || {}).sec === sec ? b.repeat : 0), 0),
      peutChanger: w.ins.map((x) => ({ musicien: x.name, joue: x.curName, libre: !!w.free[x.key] })),
      variantes: w.list.map((v, i) => ({
        lettre: LET[i],
        intention: v.label,
        changements: v.changes.map((c) => `${nameOf(c.key)} : ${c.to !== c.from ? c.name : 'même motif'}${c.voicing ? `, voicing ${c.voicing === 'open' ? 'ouvert' : 'serré'}` : ''}`),
      })),
    };
  }

  /**
   * Batteur virtuel (js/drummer.js, carte « Batteur » de l'étape Batterie) : choisir le batteur (id ou nom), ses fills (0 à 1)
   * et ses percussions, le placer sur le pavé dans des scènes (x : 0 simple → 1 complexe, y : 0 doux → 1 fort), ou
   * « suivre la chanson » (chaque scène d'après son type).
   */
  function batteur({ musicien, batteur: who, scenes, x, y, fills, percussions, suivre } = {}) {
    needPlan();
    const T = musicien != null ? insOf(musicien) : insSteps().find((t) => t.kind === 'drums' && t.kit) || err('pas de batteur avec un kit dans le groupe');
    if (T.kind !== 'drums' || !T.kit) err(`« ${T.title} » n’est pas une batterie`);
    const api = drummerOf();
    const patch = {};
    if (who != null) {
      const list = SS.drummer.DRUMMERS;
      const d = list.find((b) => b.id === fold(who) || fold(b.name) === fold(who)) || err(`batteur inconnu : « ${who} » (${list.map((b) => `${b.name} : ${b.style}`).join(', ')})`);
      patch.id = d.id;
    }
    if (fills != null) {
      const f = Number(fills);
      if (!(f >= 0 && f <= 1)) err('fills : de 0 (jamais) à 1 (une mesure sur 4)');
      patch.fills = f;
    }
    if (percussions != null) patch.perc = !!percussions;
    if (Object.keys(patch).length) api.choose(T, patch);
    if (suivre) api.follow(T);
    if (x != null || y != null) {
      const c = (v, what) => {
        const n = Number(v);
        if (!(n >= 0 && n <= 1)) err(`${what} : de 0 à 1`);
        return n;
      };
      const secs = (scenes === '*' || fold(scenes) === 'toutes' ? Object.keys(specEff().sections) : [].concat(scenes == null ? [null] : scenes)).map(secId);
      secs.forEach((sec) => {
        const cur = (partOf(sec, T) || {}).player || SS.drummer.follow(sec);
        api.place(sec, T, x == null ? cur.x : c(x, 'x'), y == null ? cur.y : c(y, 'y'));
      });
    }
    touched();
    return api.state(T);
  }
  /**
   * Jeu des musiciens (js/humanize.js) : un jeu tout prêt (feel) et/ou les réglages d'un musicien (placement en ms,
   * souplesse et nuances de 0 à 100). Gardé dans le brouillon (S.wiz.groove), appliqué au projet d'écoute.
   */
  function jeuHumain({ feel, musicien, placement, souplesse, nuances } = {}) {
    needPlan();
    const H = SS.humanize;
    let proj = listenProject();
    if (feel) {
      S.wiz.groove = { ...grooveVals(), feel, play: null };
      if (proj) H.applyFeel(proj, feel);
    }
    if (musicien != null) {
      if (!proj) err('la chanson n’a pas encore de musiciens à régler');
      const gs = H.groups(proj);
      const g = gs.find((x) => x.key === musicien || fold(x.name) === fold(musicien)) || err(`musicien inconnu : ${musicien} (${gs.map((x) => x.name).join(', ')})`);
      const v = [placement ?? g.v[0], souplesse ?? g.v[1], nuances ?? g.v[2]].map(Number);
      H.setGroup(proj, g.key, v);
      const gv = grooveVals();
      S.wiz.groove = { ...gv, feel: 'perso', play: { ...(gv.play || {}), [g.key]: v } };
    }
    touched();
    proj = listenProject();
    return { jeu: grooveOf().feel, musiciens: proj ? H.groups(proj).map((g) => ({ nom: g.name, placement: g.v[0], souplesse: g.v[1], nuances: g.v[2] })) : [] };
  }

  return {
    transitionsAuto, liaison, jeuHumain, batteur,
    effets, transition, effetsScene, mouvements,
    varier, sonInstrument, etapeInstrument: (ref) => (needPlan(), etape({ inst: insOf(ref).id })),
    film: filmEtat, repere: filmRepere, filmScene,
    etat, styles, sons, ouvrir, etape, sceneId: secId, sceneOf, chordName: (key, c) => chordOf(key, c).name,
    style: setStyleOf, ajouter: addMu, musicien: editMu, tonalite: setKey, scene, structure, accords, changement, creer,
    tempo: (v) => (needPlan(), setTempo(v), draftSoon(), tempo()),
    melodie: () => (needPlan(), S.wiz.seed++, touched(), S.wiz.seed),
    ecouter: () => (needPlan(), L.mode && !L.paused ? null : togglePlay()),
    stop: () => (need(), stopListen()),
    fermer: () => leave(),
    label: labelOf, soundOf: (mu) => soundName(mu),
    motifs, jeu, jeuScene, ecrireMelodie, ecrireBasse, versions,
    // porte « Créer » ou « Reprendre » ; émotion d'une scène (comme la fiche Scène) : « D'après une émotion » (js/emotionsongpanel.js)
    porte: (m) => (need(), setMode(m === 'cover' ? 'cover' : 'create')),
    // reprise trouvée dans un fichier audio (js/coveraudio.js) : porte « Reprendre », formulaire rempli
    repriseAudio: (cv) => (need(), setMode('cover'), coverFromAudio(cv), touched(), S.cover),
    // étape Paroles : vers de la scène (une liste remplace tous les vers), e muets chantés, « Caler » (un vers ou tous)
    paroles: (ref, { vers, chantes, caler } = {}) => {
      needPlan();
      const sec = secId(ref);
      if (vers !== undefined || chantes !== undefined) {
        const cur = (lyricsApi.read(sec) || { vers: [] }).vers.map((v) => v.texte);
        lyricsApi.set(sec, Array.isArray(vers) ? vers.map(String) : cur, chantes);
      }
      if (caler !== undefined && caler !== false) lyricsApi.fit(sec, caler === true || caler === 'tous' ? null : +caler - 1);
      touched();
      return { scene: secName(sec), ...lyricsApi.read(sec) };
    },
    emotion: (ref, id) => {
      needPlan();
      const sec = secId(ref);
      if (id && !SS.findEmotion(id)) err(`émotion inconnue : « ${id} »`);
      if (id) S.wiz.emos[sec] = id;
      else delete S.wiz.emos[sec];
      touched();
    },
  };
};
