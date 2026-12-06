/*
 * Assistant « Nouvelle chanson », étape Paroles (après les instruments) : les paroles de chaque scène, un vers par
 * phrase de la mélodie. Pour chaque vers : sa lettre de rime, ses syllabes face aux notes de sa phrase, ▶ (le vers
 * chanté par l'instrument de la mélodie), « Caler » (la phrase adaptée au nombre de syllabes) ; à droite, les mots qui
 * riment avec le vers choisi. Les calculs sont dans js/lyrics.js ; les paroles vivent dans S.wiz.lyrics
 * ({ section: { lines, sung } }), passées à SS.bandSong.build à la création (ev.lyric sous les notes de la mélodie).
 *
 * SS.bandLyrics(ctx) reçoit au premier usage les outils de js/band.js (modèle js/bandfilm.js) et rend
 * { renderLyrics, stopHear, sceneLine, setLines }.
 */
window.SS = window.SS || {};
SS.bandLyrics = (ctx) => {
  const { S, h, $, wizSong, curScene, sceneNav, splitView, insSteps, putPart, renderWiz, stopListen, listenProject, L, goStep, stepNum, melKey, draftSoon, tempo, SPB, BEAT } = ctx;
  const LY = () => SS.lyrics;
  let focus = 0; // vers choisi
  let hear = null; // { timers, line } pendant l'écoute d'un vers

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

  /* ---------- écoute d'un vers ---------- */
  function stopHear() {
    if (!hear) return;
    hear.timers.forEach(clearTimeout);
    hear = null;
    document.querySelectorAll('#lyBox .now').forEach((e) => e.classList.remove('now'));
    document.querySelectorAll('#lyBox .ly-play.on').forEach((e) => e.classList.remove('on'));
  }
  /** Le vers i chanté par l'instrument de la mélodie (sans le reste du groupe), syllabe par syllabe. */
  function hearLine(sc, i) {
    const was = hear && hear.line === i;
    stopHear();
    if (was) return;
    if (L.mode) stopListen();
    const { m, A } = analyse(sc);
    const ph = A.phrases[i];
    const proj = listenProject();
    const tr = proj && proj.tracks.find((t) => t.col === m.id);
    if (!ph || !tr) return;
    const ev = m.events.slice().sort((a, b) => a.step - b.step);
    const sps = 60 / tempo() / 4;
    const t0 = ev[ph[0]].step;
    const timers = [];
    ph.forEach((k, j) => {
      const e = ev[k];
      timers.push(setTimeout(() => {
        SS.audio.preview(tr, e.notes.length > 1 ? e.notes : e.notes[0], Math.max(0.08, e.len * sps * 0.95), { velocity: e.vel || 0.8 });
        document.querySelectorAll('#lyBox .now').forEach((x) => x.classList.remove('now'));
        document.querySelectorAll(`#lyBox [data-k="${j}"]`).forEach((x) => x.classList.add('now'));
      }, (e.step - t0) * sps * 1000 + 30));
    });
    const last = ev[ph[ph.length - 1]];
    timers.push(setTimeout(stopHear, (last.step + last.len - t0) * sps * 1000 + 250));
    hear = { timers, line: i };
    const b = $(`#lyBox .ly-line[data-i="${i}"] .ly-play`);
    if (b) b.classList.add('on');
  }

  /* ---------- caler la mélodie sur les paroles ---------- */
  function fitLine(sc, i) {
    const { m, A } = analyse(sc);
    const L1 = A.lines[i];
    if (!m.T || !L1 || !L1.count || L1.notes == null) return;
    const r = LY().fit(m.events, i, L1.count, opts(sc.sec));
    putPart(sc.sec, m.T, { lead: { events: r.events.map(({ step, len, notes, vel }) => ({ step, len, notes: notes.slice(), vel })) } });
    if (!r.ok) SS.ui && SS.ui.toast && SS.ui.toast('La phrase n’a plus de note assez longue pour être coupée.');
    renderWiz();
    keepFocus(i, true);
  }
  function fitAll(sc) {
    const { m, A } = analyse(sc);
    if (!m.T) return;
    let ev = m.events;
    A.lines.forEach((l, i) => {
      if (l.text.trim() && l.notes != null && l.count && l.count !== l.notes) ev = LY().fit(ev, i, l.count, opts(sc.sec)).events;
    });
    putPart(sc.sec, m.T, { lead: { events: ev.map(({ step, len, notes, vel }) => ({ step, len, notes: notes.slice(), vel })) } });
    renderWiz();
  }
  /** « Mélodie sur ces paroles » : l'étape Mélodie s'ouvre sur cette scène, ses paroles écrites dans le panneau Mélodie. */
  function composeFrom(sc) {
    const { m } = analyse(sc);
    if (!m.T) return;
    const k = melKey(m.T, sc.sec);
    S.wiz.melPanel = { ...S.wiz.melPanel, [k]: { ...(S.wiz.melPanel[k] || {}), text: entry(sc.sec).lines.filter((l) => l.trim()).join('\n'), source: 'text', eMode: entry(sc.sec).sung ? 'classique' : 'chanson', sungFinalE: !!entry(sc.sec).sung } };
    goStep(stepNum({ inst: m.T.id }), sc);
  }

  /* ---------- écran ---------- */
  const shown = (t) => String(t || '').replace(/\(e\)‿/g, '’').replace(/\(.*?\)/g, '').replace(/‿/g, ' ');
  /** Notes de la phrase en haut, syllabes dessous (une par note) ; syllabes de trop en rouge après la phrase. */
  function roll(sc, L1, i, ev, ph) {
    const box = h('div', { class: 'ly-roll' });
    if (!ph) return box;
    const notes = ph.map((k) => ev[k]);
    const t0 = notes[0].step;
    const end = notes[notes.length - 1].step + notes[notes.length - 1].len;
    const pitches = notes.flatMap((e) => e.notes);
    const lo = Math.min(...pitches) - 1;
    const hi = Math.max(...pitches) + 1;
    const PX = Math.max(14, Math.min(26, Math.round(560 / Math.max(1, end - t0))));
    const extra = Math.max(0, L1.count - notes.length);
    const W = (end - t0) * PX + extra * 3 * PX;
    const nl = h('div', { class: 'ly-notes', style: `width:${W}px` });
    const sl = h('div', { class: 'ly-syls', style: `width:${W}px` });
    notes.forEach((e, j) => {
      const y = ((hi - Math.max(...e.notes)) / Math.max(1, hi - lo)) * 46;
      const strong = (e.step % SPB()) % BEAT() === 0;
      nl.append(h('i', { class: 'ly-nt' + (strong ? ' strong' : '') + (j < L1.count ? '' : ' empty'), 'data-k': j, style: `left:${(e.step - t0) * PX}px;top:${y.toFixed(1)}px;width:${Math.max(6, e.len * PX - 3)}px`, title: e.notes.map((n) => SS.noteNameFr(n)).join(' ') }));
    });
    L1.syllables.forEach((s, j) => {
      const over = j >= notes.length;
      const left = over ? (end - t0) * PX + (j - notes.length) * 3 * PX : (notes[j].step - t0) * PX;
      sl.append(h('span', { class: 'ly-sy' + (s.accent >= 2 ? ' acc' : '') + (over ? ' over' : ''), 'data-k': j, style: `left:${left}px` }, shown(s.text)));
    });
    box.append(h('div', { class: 'ly-rollin' }, nl, sl));
    return box;
  }

  function rhymePanel(sc, A) {
    const L1 = A.lines[focus];
    const w = L1 ? L1.word : '';
    const box = h('aside', { class: 'ly-rhymes', 'aria-label': 'Rimes' });
    if (!w) return box.appendChild(h('p', { class: 'dlg-hint' }, 'Rimes : écris un vers.')) && box;
    const list = LY().rhymes(w, { max: 90 });
    const used = new Set(A.lines.map((l) => l.word));
    box.append(h('h3', {}, 'Rimes avec « ', h('span', { class: 'ly-w' }, w), ' »', SS.helpTip('Les mots qui finissent par le même son, les plus courants d’abord ; en tête, les rimes riches (le son d’avant est le même aussi : soir, espoir). Clic sur un mot : il remplace le dernier mot du vers. Grisés : ils finissent déjà un vers de la scène. Dictionnaire Lexique 3, rangé dans l’application.', 'Rimes')));
    if (!list.length) return box.appendChild(h('p', { class: 'dlg-hint' }, 'Aucune rime trouvée.')) && box;
    const groups = new Map();
    list.forEach((x) => {
      const n = Math.min(3, Math.max(1, LY().scan(x.word, opts(sc.sec)).count));
      if (!groups.has(n)) groups.set(n, []);
      groups.get(n).push(x);
    });
    [1, 2, 3].forEach((n) => {
      const g = groups.get(n);
      if (!g) return;
      box.append(
        h('div', { class: 'ly-grp' },
          h('div', { class: 'bh-label' }, n === 3 ? '3 syllabes et plus' : `${n} syllabe${n > 1 ? 's' : ''}`),
          h('div', { class: 'ly-words' }, ...g.slice(0, 30).map((x) => h('button', { type: 'button', class: 'ly-word' + (x.riche ? ' riche' : '') + (used.has(x.word) ? ' used' : ''), title: x.riche ? 'Rime riche' : 'Rime', onclick: () => replaceLast(sc, focus, w, x.word) }, x.word))))
      );
    });
    return box;
  }
  function replaceLast(sc, i, from, to) {
    const lines = analyse(sc).lines;
    const t = lines[i];
    const at = t.toLowerCase().lastIndexOf(from);
    if (at < 0) return;
    lines[i] = t.slice(0, at) + to + t.slice(at + from.length);
    setLines(sc.sec, lines);
    renderBody(sc);
    keepFocus(i, true);
  }

  /** La page de la scène, redessinée à chaque frappe (la colonne des scènes ne bouge pas). */
  function body(sc) {
    const { m, A, lines } = analyse(sc);
    const ev = m.events.slice().sort((a, b) => a.step - b.step);
    if (focus >= lines.length) focus = 0;
    const e = entry(sc.sec);
    const letters = A.lines.map((l) => l.letter).filter((x) => x && x !== '·');
    const bad = A.lines.filter((l) => l.text.trim() && l.notes != null && l.count && l.count !== l.notes).length;
    const head = h('div', { class: 'ly-head' },
      letters.length ? h('span', { class: 'ly-scheme', title: 'Les vers qui riment ont la même lettre' }, 'Rimes ', h('b', {}, A.lines.map((l) => (l.letter === '·' ? '–' : l.letter)).filter(Boolean).join(''))) : null,
      h('span', { class: 'ly-sp' }),
      h('span', { class: 'ly-lbl' }, 'e muets'),
      h('div', { class: 'mel-segs ly-segs', role: 'radiogroup', 'aria-label': 'e muets' },
        h('button', { type: 'button', role: 'radio', id: 'lySpoken', class: 'mel-seg' + (e.sung ? '' : ' on'), 'aria-checked': String(!e.sung), onclick: () => (setLines(sc.sec, lines, { sung: false }), renderBody(sc)) }, 'Parlés'),
        h('button', { type: 'button', role: 'radio', id: 'lySung', class: 'mel-seg' + (e.sung ? ' on' : ''), 'aria-checked': String(!!e.sung), onclick: () => (setLines(sc.sec, lines, { sung: true }), renderBody(sc)) }, 'Chantés')),
      SS.helpTip('Parlés : on ne compte pas les e muets, comme dans la chanson d’aujourd’hui (« Comme un pha(re) au fond »). Chantés : on les chante (« Com-me un pha-re »), comme en poésie classique.', 'e muets'),
      m.T ? h('button', { type: 'button', class: 'btn btn-small', id: 'lyCompose', disabled: !lines.some((l) => l.trim()), title: 'Ouvre l’étape Mélodie avec ces paroles : « Générer » compose une note par syllabe', onclick: () => composeFrom(sc) }, '♪ Mélodie sur ces paroles') : null,
      bad && m.T ? h('button', { type: 'button', class: 'btn btn-small', id: 'lyFitAll', onclick: () => fitAll(sc) }, `Caler la mélodie (${bad} vers)`) : null);
    const list = h('div', { class: 'ly-lines' });
    A.lines.forEach((L1, i) => {
      const input = h('input', { type: 'text', class: 'ly-in', 'data-i': i, value: L1.text, spellcheck: 'true', placeholder: L1.notes != null ? `${L1.notes} syllabe${L1.notes > 1 ? 's' : ''}` : 'vers', 'aria-label': `Vers ${i + 1}` });
      input.addEventListener('focus', () => {
        if (focus === i) return;
        focus = i;
        renderBody(sc);
      });
      input.addEventListener('input', () => {
        const l = analyse(sc).lines;
        l[i] = input.value;
        setLines(sc.sec, l);
        renderBody(sc);
      });
      input.addEventListener('keydown', (ev2) => {
        const go = (j) => {
          if (j < 0 || !$(`#lyBox .ly-in[data-i="${j}"]`)) return;
          ev2.preventDefault();
          keepFocus(j, true);
        };
        if (ev2.key === 'Enter' || ev2.key === 'ArrowDown') go(i + 1);
        if (ev2.key === 'ArrowUp') go(i - 1);
      });
      const cnt = !L1.text.trim() ? null
        : L1.notes == null ? h('span', { class: 'ly-cnt free', title: `${L1.count} syllabes ; pas de phrase de mélodie pour ce vers` }, `${L1.count} syll.`)
          : h('span', { class: 'ly-cnt ' + (L1.count === L1.notes ? 'ok' : 'bad'), title: `${L1.count} syllabes pour ${L1.notes} notes` }, `${L1.count} / ${L1.notes}`);
      const row = h('div', { class: 'ly-row' },
        h('span', { class: 'ly-letter' + (L1.letter && L1.letter !== '·' ? ' l' + ((L1.letter.charCodeAt(0) - 65) % 6) : ' none') }, L1.letter && L1.letter !== '·' ? L1.letter : ''),
        input, cnt,
        L1.notes != null ? h('button', { type: 'button', class: 'ly-play' + (hear && hear.line === i ? ' on' : ''), title: 'Écouter ce vers sur la mélodie', 'aria-label': `Écouter le vers ${i + 1}`, onclick: () => hearLine(sc, i) }, '▶') : null,
        L1.notes != null && m.T && L1.text.trim() && L1.count && L1.count !== L1.notes ? h('button', { type: 'button', class: 'ly-fit', title: 'Adapter la phrase de la mélodie au nombre de syllabes', onclick: () => fitLine(sc, i) }, 'Caler') : null);
      const line = h('div', { class: 'ly-line' + (i === focus ? ' focus' : ''), 'data-i': i }, row);
      if (i === focus && L1.notes != null) line.append(roll(sc, L1, i, ev, A.phrases[i]));
      list.append(line);
    });
    if (!m.events.length) list.prepend(h('p', { class: 'dlg-hint', id: 'lyNoMel' }, 'Pas de mélodie dans cette scène : les vers ne sont pas calés sur des notes.'));
    return h('div', { class: 'ly-page' }, h('div', { class: 'ly-main' }, head, list), rhymePanel(sc, A));
  }
  /**
   * Redessine la page de la scène. Les champs des vers restent les mêmes éléments (le curseur, la saisie en cours et le
   * correcteur ne sont pas dérangés) : seul ce qui les entoure est remplacé ; un nombre de vers différent redessine tout.
   */
  function renderBody(sc) {
    const box = $('#lyBox');
    if (!box) return;
    const next = body(sc);
    const old = box.firstElementChild;
    const oldLines = old ? [...old.querySelectorAll('.ly-line')] : [];
    const newLines = [...next.querySelectorAll('.ly-line')];
    if (!old || oldLines.length !== newLines.length) {
      const a = document.activeElement;
      const was = a && a.classList.contains('ly-in') ? [+a.dataset.i, a.selectionStart] : null;
      box.replaceChildren(next);
      if (was) keepFocus(was[0], was[1]);
    } else {
      old.querySelector('.ly-head').replaceWith(next.querySelector('.ly-head'));
      old.querySelector('.ly-rhymes').replaceWith(next.querySelector('.ly-rhymes'));
      const hint = old.querySelector('#lyNoMel');
      if (hint) hint.remove();
      const nh = next.querySelector('#lyNoMel');
      if (nh) old.querySelector('.ly-lines').prepend(nh);
      oldLines.forEach((ol, k) => {
        const nl = newLines[k];
        ol.className = nl.className;
        const orow = ol.querySelector('.ly-row');
        const nrow = nl.querySelector('.ly-row');
        const oi = orow.querySelector('.ly-in');
        const ni = nrow.querySelector('.ly-in');
        if (oi.value !== ni.value && document.activeElement !== oi) oi.value = ni.value;
        oi.placeholder = ni.placeholder;
        [...orow.children].forEach((c) => c !== oi && c.remove());
        const kids = [...nrow.children];
        const at = kids.indexOf(ni);
        kids.slice(0, at).forEach((c) => orow.insertBefore(c, oi));
        kids.slice(at + 1).forEach((c) => orow.append(c));
        [...ol.children].forEach((c) => c !== orow && c.remove());
        [...nl.children].forEach((c) => c !== nrow && ol.append(c));
      });
    }
    const btn = $(`.bh-scene[data-scene="${sc.id}"]`);
    const line = sceneLine(sc);
    let sub = btn && btn.querySelector('.bh-ssub');
    if (btn && !sub && line) btn.append((sub = h('small', { class: 'bh-ssub' })));
    if (sub) sub.textContent = line || '';
  }
  /** Remet le curseur dans le vers i : à la fin (end = true) ou à la position donnée. */
  function keepFocus(i, end = true) {
    const inp = $(`#lyBox .ly-in[data-i="${i}"]`);
    if (!inp) return;
    const pos = end === true || end == null ? inp.value.length : Math.min(end, inp.value.length);
    inp.focus();
    inp.setSelectionRange(pos, pos);
  }

  function renderLyrics() {
    stopHear();
    const { res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const sc = curScene(res);
    if (renderLyrics.sec !== sc.sec) focus = 0;
    renderLyrics.sec = sc.sec;
    splitView(sceneNav(res, sc, (x) => sceneLine(x) || ''), h('div', { id: 'lyBox' }, body(sc)));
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
    if (i == null) fitAll(sc);
    else fitLine(sc, i);
  }

  return { renderLyrics, stopHear, sceneLine, setLines, read, fitSec };
};
