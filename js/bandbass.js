/* Assistant « Nouvelle chanson », étape Basse : mode de jeu, pédale, registre, note d'approche, motifs de la scène.
 * Sorti de js/band.js sans changement de comportement : SS.bandBass(ctx) reçoit au premier usage les outils
 * de band.js (état S, rendu, parties des scènes…) et rend les fonctions que band.js appelle. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js. */
'use strict';

SS.bandBass = (ctx) => {
  const { mp3Of, partOf, planMode, mutedIn, accCount, typeChanged, h, S, kindOf, renderWiz, putOff, putPart, pruneAccents, partChanged, BG, SPB, sceneStarsOf, BEAT, BS, partHead, rollBox, autoCard, accPanel, playBox, partSeg, partCheck, clone, wizSong, L, relisten, applyListenMutes, HM, stopListen, specEff, playScene, listenProject, tempo } = ctx;
  /* --- Basse : mode de jeu, pédale, registre, note d'approche --- */
  function bassSub(x, T, noAcc) {
    const o = partOf(x.sec, T) || {};
    const m = o.mode || planMode(x, T);
    const n = noAcc || mutedIn(x.sec, T) ? 0 : accCount(x, T);
    if (!mutedIn(x.sec, T) && !o.mode && mp3Bass(x)) return 'D’après le MP3' + (n ? ` · ${n} accent${n > 1 ? 's' : ''}` : '');
    return mutedIn(x.sec, T) ? 'muette' : (m ? SS.bassMotifs.name(m) : 'aucune') + (o.pedal ? ' + pédale' : '') + (o.mode ? '' : m && !typeChanged(T) ? ' · inspiration' : '') + (n ? ` · ${n} accent${n > 1 ? 's' : ''}` : '');
  }
  /** La scène a la basse trouvée dans le MP3 (reprise depuis un fichier audio) : jouée tant qu'aucun motif n'est choisi. */
  const mp3Bass = (x) => !!(mp3Of && (mp3Of(x.sec) || {}).bass);
  /** Colonne des scènes (basse) : le jeu de la scène, et à droite la pastille « n accents ». */
  function bassSceneSub(x, T) {
    const n = mutedIn(x.sec, T) ? 0 : accCount(x, T);
    return h('span', { class: 'bwa-ssub' }, h('span', {}, bassSub(x, T, true)), n ? h('em', { class: 'bwa-badge', title: `${n} accent${n > 1 ? 's' : ''}` }, h('i', { html: '<svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1.5 1l4 3-4 3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' }), `${n} accent${n > 1 ? 's' : ''}`) : null);
  }
  /**
   * Basse : le même écran que la fenêtre MOTIF de la Grille (SS.bassMotifs.picker : menu Style, familles, cartes),
   * puis Scènes (cette scène | toutes celles où la basse joue), Hauteur C1–C3 (register low | mid | high), pédale, note d'approche.
   */
  const REGISTERS = [['low', 'C1'], ['mid', 'C2'], ['high', 'C3']];
  /**
   * Scènes visées par un choix de motif (pied « Scènes » de la carte Motif commune, S.wiz.motScope) : la scène,
   * celles du même type (couplets, refrains…) où l'instrument joue, ou toutes celles où il joue.
   */
  function motifTargets(sc, T, has = (x) => !!((partOf(x.sec, T) || {}).mode || planMode(x, T))) {
    const scope = S.wiz.motScope || 'one';
    if (scope === 'one') return [sc];
    const plays = (x) => !mutedIn(x.sec, T) && has(x);
    return S.wiz.res.scenes.filter((x) => x.sec === sc.sec || (plays(x) && (scope === 'all' || kindOf(x.sec) === kindOf(sc.sec))));
  }
  const motifScope = () =>
    SS.motifPicker.scopeSeg('bwpMotScope', S.wiz.motScope || 'one', (v) => ((S.wiz.motScope = v), renderWiz()), SS.helpTip('« Cette scène » : seule la scène en cours prend le motif. « Même type » : aussi les autres scènes du même type (les autres couplets, les autres refrains…) où l’instrument joue. « Toutes » : toutes les scènes où il joue.', 'Scènes'));
  function bassBody(sc, T) {
    const M = SS.bassMotifs;
    const o = partOf(sc.sec, T) || {};
    const insp = planMode(sc, T);
    const muted = mutedIn(sc.sec, T);
    const fromMp3 = !muted && !o.mode && mp3Bass(sc);
    const cur = muted || fromMp3 ? null : o.mode || insp;
    if (!S.wiz.motGroup) S.wiz.motGroup = M.groupOfStyle(S.styleId);
    const targets = () => motifTargets(sc, T);
    const pick = (id) => {
      targets().forEach((x) => {
        putOff(x.sec, T, false);
        // le motif de l'inspiration : sans réglage, sauf là où la basse du MP3 jouerait à sa place
        putPart(x.sec, T, { mode: id === planMode(x, T) && !mp3Bass(x) ? undefined : id });
        pruneAccents(x, T);
      });
      partChanged(`.bwp-mot .mot-card[data-id="${id}"]`);
    };
    const pickMp3 = () => {
      targets().filter(mp3Bass).forEach((x) => {
        putOff(x.sec, T, false);
        putPart(x.sec, T, { mode: undefined });
        pruneAccents(x, T);
      });
      partChanged('#bwBassMp3');
    };
    const set = (patch) => (putPart(sc.sec, T, patch), pruneAccents(sc, T), partChanged());
    const setReg = (v) => {
      const seen = new Set();
      targets().forEach((x) => !seen.has(x.sec) && (seen.add(x.sec), putPart(x.sec, T, { register: v === 'low' ? undefined : v })));
      partChanged();
    };
    const extra = BG().isExtraId(T.musician);
    const picked = M.picker({
      group: SPB() === 16 ? S.wiz.motGroup : S.wiz.motGroupT || 'ternary', // hors 4/4 : les motifs de la mesure d'abord
      mark: M.groupOfStyle(S.styleId),
      cur,
      insp: extra ? null : insp,
      auto: extra && !o.mode ? cur : null, // basse ajoutée : le premier ★ de la scène, joué d'office
      stars: sceneStarsOf(sc, T),
      spb: SPB(),
      beat: BEAT(),
      keep: (id) => SPB() === 16 || BS().meterOK('bass', id),
      onGroup: (g) => (SPB() === 16 ? (S.wiz.motGroup = g) : (S.wiz.motGroupT = g), renderWiz()),
      fam: S.wiz.motFam,
      onFam: (f) => ((S.wiz.motFam = f), renderWiz()),
      onPick: pick,
      surprise: () => {
        const ids = [...document.querySelectorAll('#bwMotif .mot-card')].map((c) => c.dataset.id).filter((id) => id !== cur);
        if (ids.length) pick(ids[Math.floor(Math.random() * ids.length)]);
      },
      // « Avancé… » : écrire son motif (le motif joué s'il est à soi, sinon un nouveau qui part du motif joué)
      advanced: h('button', { type: 'button', class: 'btn btn-small mot-adv', id: 'bwBassAdv', title: 'Écrire son propre motif de basse', onclick: () => openBassAdvanced(sc, T, false) }, 'Avancé…'),
      addCard: h('button', { type: 'button', class: 'mot-card mot-new', id: 'bwBassNew', onclick: () => openBassAdvanced(sc, T, true) }, '＋ Nouveau motif…'),
    });
    return [
      partHead(sc, T, 'basse', false),
      rollBox(sc, T),
      autoCard(sc, T),
      accPanel(sc, T),
      h(
        'section',
        { class: 'bwp-card bw-card bwp-mot mot-pick', id: 'bwMotif' },
        h(
          'div',
          { class: 'bwp-ch' },
          h('b', {}, `Basse de « ${sc.name} »`),
          h('span', { class: 'mot-now' }, fromMp3 ? 'D’après le MP3' : cur ? SS.bassMotifs.name(cur) : 'ne joue pas'),
          SS.helpTip('Cliquez un motif : il s’entend dans la scène et la basse le joue sur ses accords. Le menu Style part du style de la chanson à chaque scène ; le dé choisit un motif au hasard. Survolez une carte pour sa description.', 'Motif de basse'),
          h('span', { class: 'spacer' }),
          playBox(sc, T, '8')
        ),
        mp3Bass(sc)
          ? h('div', { class: 'bwp-row bwb-mp3' }, h('button', { type: 'button', class: 'mot-card bwb-mp3card' + (fromMp3 ? ' on' : ''), id: 'bwBassMp3', 'aria-pressed': String(fromMp3), onclick: pickMp3 }, h('b', {}, '★ D’après le MP3'), h('small', {}, 'les notes de basse trouvées dans le fichier')))
          : null,
        ...picked,
        h(
          'div',
          { class: 'bwp-row mot-foot' },
          motifScope(),
          partSeg('Hauteur', 'bwpRegister', REGISTERS, o.register || 'low', setReg),
          partSeg('Pédale', 'bwpPedal', [['none', 'Aucune'], ['tonic', 'Tonique'], ['fifth', 'Dominante']], o.pedal || 'none', (v) => set({ pedal: v === 'none' ? undefined : v })),
          partCheck('bwpApproach', 'Note d’approche', o.approach !== false && !o.pedal, (on) => set({ approach: on ? undefined : false }), !!o.pedal)
        )
      ),
    ];
  }

  /**
   * Fenêtre « Mon motif de basse » (js/bassedit.js) : écrire son motif, joué en direct dans la scène pendant l'écriture.
   * fresh : un nouveau motif (sinon le motif joué s'il est à soi). OK : le motif va dans S.wiz.myBass (il voyage avec la
   * chanson), dans la bibliothèque si « Garder » est coché, et aux scènes choisies au pied ; Annuler remet tout comme avant.
   */
  function openBassAdvanced(sc, T, fresh) {
    if (!SS.bassEdit || !SS.myBass) return;
    const MB = SS.myBass;
    const o = partOf(sc.sec, T) || {};
    const cur = mutedIn(sc.sec, T) ? null : o.mode || planMode(sc, T);
    const editing = !fresh && MB.isMine(cur) && MB.get(cur);
    const id = editing ? cur : MB.newId();
    const spb = SPB();
    const beat = BEAT();
    const saved = { parts: clone(S.wiz.parts), my: clone(S.wiz.myBass || {}), was: editing ? clone(MB.get(id)) : null, solo: [...S.wiz.solo], scope: S.wiz.motScope };
    const meter = MB.meterOf(spb, beat);
    let name = editing ? editing.name : `Mon motif ${MB.library().length + 1}`;
    const keepFor = (notes) => ({ id, name, meter, notes });
    const targets = (extra) => {
      const list = motifTargets(sc, T);
      if (extra && !list.some((x) => x.sec === extra.sec)) list.push(extra);
      return list;
    };
    let listenOn = sc.sec; // section de l'écoute (« Écouter sur ») : elle entend le motif même hors des scènes choisies
    // les scènes changent d'identifiant à chaque calcul de la chanson : on les désigne par leur section
    const sceneOfSec = (sec) => (wizSong().res || { scenes: [] }).scenes.find((x) => x.sec === sec);
    let timer = 0;
    // en direct : le motif est connu du moteur, joué par les scènes visées, et l'écoute repart (une fois le geste fini)
    const live = (notes) => {
      const m = keepFor(notes);
      MB.register([m]);
      S.wiz.parts = clone(saved.parts);
      targets(S.wiz.res.scenes.find((x) => x.sec === listenOn)).forEach((x) => {
        putOff(x.sec, T, false);
        putPart(x.sec, T, { mode: id });
      });
      S.wiz.sig = null;
      clearTimeout(timer);
      timer = setTimeout(() => L.mode && relisten(), 200);
    };
    const restore = () => {
      clearTimeout(timer);
      S.wiz.solo.clear();
      saved.solo.forEach((x) => S.wiz.solo.add(x));
      applyListenMutes();
    };
    const { res } = wizSong();
    const names = (x) => {
      const g = (x.grid && x.grid.chords) || [];
      return x.spans.map((sp) => {
        const c = g.find((y) => y.step === sp.step);
        let tok = sp.chord.tok;
        try {
          if (c) tok = HM().gridChord(x.key, c.degree, c.type, c.acc || 0, c.bass || 0).name;
        } catch (e) {
          /* nom du plan */
        }
        return { ...sp, chord: { ...sp.chord, tok } };
      });
    };
    const scenes = res.scenes.map((x) => ({ id: x.sec, name: x.name, spans: names(x), key: x.key, bars: x.bars }));
    const groups = SS.bassMotifs.GROUPS.filter((g) => g[0] !== 'ternary' || spb !== 16).map((g) => [g[1], g[2].filter((m) => SS.bassMotifs.fits(m, spb) && BS().MODES().bass.includes(m)).map((m) => [m, SS.bassMotifs.name(m)])]).filter((g) => g[1].length);
    const mine = BS().myBassIds().filter((m) => m !== id).map((m) => [m, MB.get(m).name]);
    stopListen();
    SS.bassEdit.open({
      name,
      notes: editing ? editing.notes : cur ? MB.fromMotif(cur, spb, beat) : [],
      spb,
      beat,
      shift: ({ mid: 12, high: 24 }[o.register] || 0) + (specEff().bassShift || 0),
      scenes,
      scene: sc.sec,
      from: [...(cur ? [['Motif joué', [[cur, SS.bassMotifs.name(cur)]]]] : []), ...(mine.length ? [['✎ Mes motifs', mine]] : []), ...groups],
      fromNotes: (m) => MB.fromMotif(m, spb, beat),
      scope: S.wiz.motScope || 'one',
      onScope: (v) => (S.wiz.motScope = v),
      keep: editing ? MB.inLibrary(id) : true,
      group: !(saved.solo.length === 1 && saved.solo[0] === T.col.id),
      setGroup: (on) => {
        S.wiz.solo.clear();
        if (!on) S.wiz.solo.add(T.col.id);
        else saved.solo.forEach((x) => x !== T.col.id && S.wiz.solo.add(x));
        applyListenMutes();
      },
      playing: () => L.mode === 'scene',
      play: (sec, keepOn) => {
        listenOn = sec;
        if (L.mode === 'scene' && L.sec === sec && !keepOn) return stopListen();
        live(SS.myBass.get(id) ? SS.myBass.get(id).notes : []);
        clearTimeout(timer);
        const x = sceneOfSec(sec);
        if (x) playScene(x.id);
      },
      pos: () => (L.mode === 'scene' ? { scene: L.sec, step: L.step } : null),
      audition: (midi, v) => {
        const proj = listenProject();
        const lt = proj && proj.tracks.find((t) => t.col === T.col.id);
        if (lt && !L.mode) Promise.resolve(SS.audio.preview(lt, midi, Math.max(0.12, (60 / (tempo() || 110)) * 0.45), { velocity: v })).catch(() => {});
      },
      onChange: (notes) => {
        name = (document.getElementById('bbeName') || {}).value || name;
        live(notes);
      },
      ok: (r) => {
        restore();
        const m = MB.clean({ id, name: r.name, meter, notes: r.notes });
        MB.register([m]);
        S.wiz.myBass = { ...(saved.my || {}), [id]: m };
        if (r.keep) MB.keep(m);
        else if (MB.inLibrary(id)) MB.forget(id);
        S.wiz.parts = clone(saved.parts);
        targets().forEach((x) => {
          putOff(x.sec, T, false);
          putPart(x.sec, T, { mode: id });
          pruneAccents(x, T);
        });
        S.wiz.motFam = 'mine';
        S.wiz.sig = null;
        partChanged('#bwBassAdv');
      },
      cancel: () => {
        restore();
        S.wiz.parts = saved.parts;
        S.wiz.motScope = saved.scope;
        if (saved.was) MB.register([saved.was]);
        else MB.unregister(id);
        S.wiz.sig = null;
        stopListen();
        renderWiz();
      },
    });
  }
  return { bassSub, bassSceneSub, motifTargets, motifScope, bassBody };
};
