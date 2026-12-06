/*
 * Assistant « Nouvelle chanson », étape Paroles (après les instruments) : les paroles de chaque scène, un vers par
 * phrase de la mélodie. Pour chaque vers : sa lettre de rime, ses syllabes face aux notes de sa phrase, ▶ (le vers
 * chanté par l'instrument de la mélodie), « Caler » (la phrase adaptée au nombre de syllabes) ; à droite, les mots qui
 * riment avec le vers choisi. L'écran du carnet est js/lyricsview.js (commun avec le tiroir Paroles de la Grille),
 * les calculs sont dans js/lyrics.js ; les paroles vivent dans S.wiz.lyrics
 * ({ section: { lines, sung } }), passées à SS.bandSong.build à la création (ev.lyric sous les notes de la mélodie).
 *
 * SS.bandLyrics(ctx) reçoit au premier usage les outils de js/band.js (modèle js/bandfilm.js) et rend
 * { renderLyrics, stopHear, sceneLine, setLines }.
 */
window.SS = window.SS || {};
SS.bandLyrics = (ctx) => {
  const { S, h, $, wizSong, curScene, sceneNav, splitView, insSteps, putPart, renderWiz, stopListen, listenProject, L, goStep, stepNum, melKey, draftSoon, tempo, SPB, BEAT } = ctx;
  const LY = () => SS.lyrics;

  /* ---------- état ---------- */
  const store = () => S.wiz.lyrics || (S.wiz.lyrics = {});
  const entry = (sec) => store()[sec] || { lines: [] };
  /** Range les vers d'une scène (les lignes vides de la fin sont ôtées ; plus rien : la scène n'a plus de paroles). */
  function setLines(sec, lines, patch = {}) {
    const cur = entry(sec);
    const l = lines.map((x) => String(x || '').slice(0, 200));
    while (l.length && !l[l.length - 1].trim()) l.pop();
    const sung = 'sung' in patch ? !!patch.sung : !!cur.sung;
    const next = { ...store() };
    if (l.length || sung) next[sec] = { lines: l, ...(sung ? { sung: true } : {}) };
    else delete next[sec];
    S.wiz.lyrics = next;
    draftSoon();
  }
  const opts = (sec) => ({ sung: !!entry(sec).sung, spb: SPB(), beat: BEAT() });

  /** La mélodie qui chante les paroles dans la scène : { T (instrument de l'assistant), id (colonne), events }. */
  function melodyOf(sc) {
    const id = sc.lyricTrack;
    if (!id) return { T: null, id: null, events: [] };
    const T = insSteps().find((t) => t.kind === 'melody' && t.cols.some((c) => c.id === id)) || null;
    return { T, id, events: (sc.data[id] && sc.data[id].events) || [] };
  }
  /** Analyse de la scène : vers, phrases, nombre de lignes à montrer (une par phrase, au moins une de plus que les vers écrits). */
  function analyse(sc) {
    const m = melodyOf(sc);
    const lines = entry(sc.sec).lines.slice();
    const ph = LY().phrases(m.events, opts(sc.sec));
    const rows = Math.max(ph.length, lines.length + (ph.length > lines.length ? 0 : 1), 1);
    while (lines.length < rows) lines.push('');
    return { m, ph, lines, A: LY().analyse(lines, m.events, opts(sc.sec)) };
  }
  /** Ligne de la scène dans la colonne de gauche : vers calés sur la mélodie. */
  function sceneLine(x) {
    const e = entry(x.sec);
    const written = e.lines.filter((l) => l.trim()).length;
    if (!written) return null;
    const { A } = analyse(x);
    const sung = A.lines.filter((l) => l.text.trim() && l.notes != null);
    const ok = sung.filter((l) => l.count === l.notes).length;
    return sung.length ? `${ok}/${sung.length} vers calés` : `${written} vers`;
  }

  /* ---------- le carnet (js/lyricsview.js) sur la scène affichée ---------- */
  let cur = null; // scène de l'assistant affichée
  const view = SS.lyricsView({
    idp: 'ly',
    box: () => $('#lyBox'),
    get: () => entry(cur.sec),
    set: (lines, patch) => setLines(cur.sec, lines, patch),
    events: () => melodyOf(cur).events,
    canFit: () => !!melodyOf(cur).T,
    putEvents: (ev) => putPart(cur.sec, melodyOf(cur).T, { lead: { events: ev.map(({ step, len, notes, vel }) => ({ step, len, notes: notes.slice(), vel })) } }),
    hearTrack: () => {
      const proj = listenProject();
      const id = melodyOf(cur).id;
      return (proj && id && proj.tracks.find((t) => t.col === id)) || null;
    },
    beforeHear: () => L.mode && stopListen(),
    tempo, spb: SPB, beat: BEAT,
    compose: () => composeFrom(cur),
    afterFit: () => renderWiz(),
    changed: () => {
      const btn = $(`.bh-scene[data-scene="${cur.id}"]`);
      const line = sceneLine(cur);
      let sub = btn && btn.querySelector('.bh-ssub');
      if (btn && !sub && line) btn.append((sub = h('small', { class: 'bh-ssub' })));
      if (sub) sub.textContent = line || '';
    },
  });
  const stopHear = () => view.stopHear();
  /** « Mélodie sur ces paroles » : l'étape Mélodie s'ouvre sur cette scène, ses paroles écrites dans le panneau Mélodie. */
  function composeFrom(sc) {
    const { T } = melodyOf(sc);
    if (!T) return;
    const k = melKey(T, sc.sec);
    S.wiz.melPanel = { ...S.wiz.melPanel, [k]: { ...(S.wiz.melPanel[k] || {}), text: entry(sc.sec).lines.filter((l) => l.trim()).join('\n'), source: 'text', eMode: entry(sc.sec).sung ? 'classique' : 'chanson', sungFinalE: !!entry(sc.sec).sung } };
    goStep(stepNum({ inst: T.id }), sc);
  }

  function renderLyrics() {
    stopHear();
    const { res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const sc = curScene(res);
    if (renderLyrics.sec !== sc.sec) view.reset();
    renderLyrics.sec = sc.sec;
    cur = sc;
    splitView(sceneNav(res, sc, (x) => sceneLine(x) || ''), h('div', { id: 'lyBox' }));
    view.render();
  }

  /* ---------- pour Claude (js/bandclaude.js) ---------- */
  const sceneOfSec = (sec) => {
    const { res } = wizSong();
    return (res && res.scenes.find((x) => x.sec === sec)) || null;
  };
  /** Les paroles d'une scène, vers par vers, face à la mélodie. */
  function read(sec) {
    const sc = sceneOfSec(sec);
    if (!sc) return null;
    const { A, m } = analyse(sc);
    return {
      chantes: !!entry(sec).sung,
      melodie: !!m.events.length,
      vers: A.lines.map((l) => ({ texte: l.text, syllabes: l.count, notes: l.notes, rime: l.letter === '·' ? '' : l.letter })),
    };
  }
  /** « Caler » : un vers (numéro à partir de 0), ou tous. */
  function fitSec(sec, i = null) {
    const sc = sceneOfSec(sec);
    if (!sc) return;
    cur = sc;
    if (i == null) view.fitAll();
    else view.fitLine(i);
  }

  return { renderLyrics, stopHear, sceneLine, setLines, read, fitSec };
};
