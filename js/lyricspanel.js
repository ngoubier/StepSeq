/*
 * Tiroir « Paroles » de la Grille (bouton Paroles de la barre du haut) : le carnet de paroles de la scène en cours
 * (js/lyricsview.js, le même que l'étape Paroles de l'Assistant), à droite de l'écran. Il suit la scène jouée ; la
 * liste des scènes en change. « Chantée par » choisit la piste dont les notes portent les syllabes.
 * Les vers vivent dans la scène (sc.lyrics : { lines, sung?, track? }, SS.cleanSceneLyrics) ; chaque frappe pose aussi
 * les syllabes sous les notes de la piste (ev.lyric) ; « Caler » retouche ses notes. Tout passe par app.changed()
 * (une étape Ctrl+Z, regroupée pendant la frappe).
 *
 * Expose SS.lyricsPanel = { init(app), open(), close(), toggle(), isOpen(), melodyTrack(p, sc), read(), write(), fit() }.
 * app : { project, changed, switchScene } (js/main.js).
 */
window.SS = window.SS || {};

SS.lyricsPanel = (() => {
  let app = null;
  let drawer, btn, box, sceneSel, trackSel;
  let view = null;
  let timer = null;
  let sig = '';

  const h = (tag, attrs = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    children.flat().forEach((c) => c != null && el.append(c));
    return el;
  };
  const P = () => app.project();
  const scene = () => SS.currentScene(P());
  const hasNotes = (t) => t && t.type === 'instrument' && Array.isArray(t.events) && t.events.some((e) => e && e.notes && e.notes.length);
  const singers = (p) => p.tracks.filter((t) => t.type === 'instrument' && !SS.isSampler(t));
  const SINGER = /m[ée]lodie|lead|chant|voix|vox|th[èe]me|soliste|sax|trompette|fl[ûu]te|violon/i;
  /** La piste qui chante les paroles de la scène : celle choisie, sinon celle qui porte déjà des syllabes, sinon la plus probable. */
  function melodyTrack(p, sc) {
    const list = singers(p);
    const id = sc && sc.lyrics && sc.lyrics.track;
    const chosen = id && list.find((t) => t.id === id);
    if (chosen) return chosen;
    return (
      list.find((t) => (t.events || []).some((e) => e.lyric)) ||
      list.find((t) => SINGER.test(t.name || '') && hasNotes(t)) ||
      list.find((t) => hasNotes(t) && (t.events || []).every((e) => e.notes.length === 1)) ||
      null
    );
  }
  const opts = () => {
    const p = P();
    const sl = scene().lyrics;
    const spb = SS.stepsPerBar(p);
    const beat = SS.stepsPerBeat(p) * (p.timeSig[1] === 8 && p.timeSig[0] % 3 === 0 ? 3 : 1);
    return { sung: !!(sl && sl.sung), spb, beat };
  };
  /** Pose les syllabes des vers sous les notes de la piste (mêmes objets : la sélection de la Grille reste valable). */
  function writeSyllables(t, lines) {
    if (!t) return;
    const src = (t.events || []).filter((e) => e && Array.isArray(e.notes) && e.notes.length).slice().sort((a, b) => a.step - b.step);
    const out = SS.lyrics.apply(t.events, lines || [], opts());
    src.forEach((e, k) => {
      if (out[k] && out[k].lyric) e.lyric = out[k].lyric;
      else delete e.lyric;
    });
  }
  const clearSyllables = (t) => t && (t.events || []).forEach((e) => delete e.lyric);

  function setLines(lines, patch = {}) {
    const p = P();
    const sc = scene();
    const t = melodyTrack(p, sc);
    const cur = sc.lyrics || {};
    const ly = SS.cleanSceneLyrics({ lines, sung: 'sung' in patch ? patch.sung : cur.sung, track: t ? t.id : cur.track });
    if (ly) sc.lyrics = ly;
    else delete sc.lyrics;
    writeSyllables(t, ly ? ly.lines : []);
    app.changed();
    sig = signature();
  }
  function setTrack(id) {
    const p = P();
    const sc = scene();
    const old = melodyTrack(p, sc);
    const t = p.tracks.find((x) => x.id === id) || null;
    if (old && old !== t) clearSyllables(old);
    sc.lyrics = { ...(sc.lyrics || { lines: [] }), track: id };
    if (!sc.lyrics.lines.length) sc.lyrics.lines = [''];
    writeSyllables(t, sc.lyrics.lines);
    app.changed();
    render();
  }

  /** Ce que le tiroir montre : s'il change (autre scène, Annuler, notes retouchées), on le redessine. */
  function signature() {
    const p = P();
    if (!p) return '';
    const sc = scene();
    const t = melodyTrack(p, sc);
    const ev = t ? t.events || [] : [];
    return [p.id, p.current, p.scenes.map((x) => x.id + x.name).join(), p.tracks.length, t ? t.id : '', ev.length, ev.reduce((s, e) => s + e.step * 7 + e.len + (e.notes[0] || 0), 0), JSON.stringify(sc.lyrics || null)].join('|');
  }

  function renderHead() {
    const p = P();
    const sc = scene();
    sceneSel.replaceChildren(...p.scenes.map((x) => h('option', { value: x.id, selected: x.id === sc.id }, x.name)));
    const t = melodyTrack(p, sc);
    const list = singers(p);
    trackSel.replaceChildren(...(t ? [] : [h('option', { value: '', selected: true }, '—')]), ...list.map((x) => h('option', { value: x.id, selected: t && x.id === t.id }, x.name)));
    trackSel.disabled = !list.length;
  }
  function render() {
    if (!isOpen()) return;
    renderHead();
    view.render();
    sig = signature();
  }

  function open() {
    if (!drawer) return;
    drawer.hidden = false;
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
    document.body.classList.add('lyrics-open');
    place();
    view.reset();
    render();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!isOpen()) return;
      const s = signature();
      if (s === sig) return;
      const typing = drawer.contains(document.activeElement) && document.activeElement.classList.contains('ly-in');
      const p = P();
      if (typing && sig.split('|').slice(0, 2).join('|') === [p.id, p.current].join('|')) return; // la frappe en cours a la main
      view.stopHear();
      render();
    }, 400);
  }
  function close() {
    if (!drawer) return;
    drawer.hidden = true;
    btn.classList.remove('active');
    btn.setAttribute('aria-pressed', 'false');
    document.body.classList.remove('lyrics-open');
    clearInterval(timer);
    timer = null;
    if (view) view.stopHear();
  }
  const isOpen = () => !!drawer && !drawer.hidden;
  const toggle = () => (isOpen() ? close() : open());
  /** Le tiroir commence sous la barre du haut. */
  function place() {
    const bar = document.querySelector('.topbar');
    drawer.style.top = (bar ? Math.round(bar.getBoundingClientRect().bottom) : 48) + 'px';
  }

  function init(a) {
    app = a;
    btn = document.getElementById('lyricsBtn');
    if (!btn || !SS.lyrics || !SS.lyricsView) return;
    sceneSel = h('select', { class: 'lyd-scene', 'aria-label': 'Scène', onchange: () => {
      view.stopHear();
      view.reset();
      app.switchScene(sceneSel.value);
      render();
    } });
    trackSel = h('select', { class: 'lyd-track', 'aria-label': 'Piste qui chante', onchange: () => trackSel.value && setTrack(trackSel.value) });
    box = h('div', { class: 'lyd-box' });
    drawer = h('aside', { id: 'lyricsDrawer', class: 'lyd', hidden: true, 'aria-label': 'Paroles' },
      h('div', { class: 'lyd-bar' },
        h('b', { class: 'lyd-title' }, 'Paroles'), sceneSel,
        h('span', { class: 'lyd-lbl' }, 'Chantée par'), trackSel,
        h('span', { class: 'ly-sp' }),
        h('button', { type: 'button', class: 'btn btn-small lyd-close', title: 'Fermer', 'aria-label': 'Fermer', onclick: close }, '✕')),
      box);
    document.body.append(drawer);
    view = SS.lyricsView({
      idp: 'lyg',
      narrow: true,
      box: () => box,
      get: () => scene().lyrics || { lines: [] },
      set: (lines, patch) => setLines(lines, patch),
      events: () => {
        const t = melodyTrack(P(), scene());
        return t ? t.events || [] : [];
      },
      canFit: () => !!melodyTrack(P(), scene()),
      putEvents: (ev) => {
        const t = melodyTrack(P(), scene());
        if (!t) return;
        t.events = ev.map((e) => ({ ...e, notes: e.notes.slice() }));
        writeSyllables(t, (scene().lyrics || { lines: [] }).lines);
        if (SS.ui && SS.ui.renderTrack) SS.ui.renderTrack(t);
        app.changed();
      },
      afterFit: () => render(),
      hearTrack: () => melodyTrack(P(), scene()),
      tempo: () => SS.tempoOf(P()),
      spb: () => opts().spb,
      beat: () => opts().beat,
    });
    btn.addEventListener('click', toggle);
    window.addEventListener('resize', () => isOpen() && place());
  }

  /* ---------- pour Claude (js/claude-tools.js, outil paroles) : la scène en cours ---------- */
  function read() {
    const p = P();
    const sc = scene();
    const t = melodyTrack(p, sc);
    const { A } = view.analyse();
    return {
      scene: sc.name,
      piste: t ? t.name : null,
      chantes: !!(sc.lyrics && sc.lyrics.sung),
      vers: A.lines.map((l) => ({ texte: l.text, syllabes: l.count, notes: l.notes, rime: l.letter === '·' ? '' : l.letter })),
    };
  }
  /** Écrit les vers (lines), les e muets (sung) ou la piste qui chante (track) de la scène en cours. */
  function write({ lines, sung, track } = {}) {
    if (track) setTrack(track);
    if (lines !== undefined || sung !== undefined) setLines(lines !== undefined ? lines : (scene().lyrics || { lines: [] }).lines, sung === undefined ? {} : { sung: !!sung });
    render();
  }
  /** « Caler » : un vers (numéro à partir de 0) ou tous (null). */
  const fit = (i = null) => (i == null ? view.fitAll() : view.fitLine(i));

  return { init, open, close, toggle, isOpen, melodyTrack, render, read, write, fit };
})();
