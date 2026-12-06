/*
 * Carnet de paroles d'une scène : l'écran commun à l'étape Paroles de l'Assistant (js/bandlyrics.js) et au tiroir
 * 📝 Paroles de la Grille (js/lyricspanel.js). Un vers par phrase de la mélodie ; pour chaque vers : sa lettre de rime,
 * ses syllabes face aux notes, ▶ (le vers joué par l'instrument de la mélodie), « Caler » (la phrase adaptée au
 * nombre de syllabes) ; à côté, les mots qui riment avec le vers choisi. Les calculs sont dans js/lyrics.js.
 *
 * SS.lyricsView(a) rend { render, renderBody, stopHear, fitLine, fitAll, keepFocus, analyse, reset } ; `a` dit où et
 * sur quoi travailler :
 *   box()            élément qui reçoit le carnet
 *   get()            { lines, sung } de la scène
 *   set(lines, patch) range les vers (patch : { sung })
 *   events()         notes de la mélodie de la scène ([] sans mélodie)
 *   canFit()         la mélodie peut être retouchée (« Caler »)
 *   putEvents(ev)    écrit la mélodie calée ; afterFit() optionnel : redessine après (sinon le carnet seul)
 *   hearTrack()      piste qui joue ▶ (SS.audio.preview), beforeHear() avant l'écoute
 *   tempo(), spb(), beat()
 *   compose          optionnel : « ♪ Mélodie sur ces paroles »
 *   changed()        optionnel : après un changement de vers (ligne de la scène…)
 *   idp              préfixe des id (« ly » dans l'Assistant)
 */
window.SS = window.SS || {};
SS.lyricsView = (a) => {
  const LY = () => SS.lyrics;
  const $in = (sel) => {
    const b = a.box();
    return b ? b.querySelector(sel) : null;
  };
  const $$in = (sel) => {
    const b = a.box();
    return b ? [...b.querySelectorAll(sel)] : [];
  };
  const id = (x) => (a.idp || 'ly') + x;
  const h = (tag, attrs = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    children.flat().forEach((c) => c != null && c !== false && el.append(c));
    return el;
  };
  let focus = 0; // vers choisi
  let hear = null; // { timers, line } pendant l'écoute d'un vers

  const opts = () => ({ sung: !!a.get().sung, spb: a.spb(), beat: a.beat() });
  /** Vers, phrases, nombre de lignes à montrer (une par phrase, au moins une de plus que les vers écrits). */
  function analyse() {
    const events = a.events() || [];
    const lines = (a.get().lines || []).slice();
    const ph = LY().phrases(events, opts());
    const rows = Math.max(ph.length, lines.length + (ph.length > lines.length ? 0 : 1), 1);
    while (lines.length < rows) lines.push('');
    return { events, ph, lines, A: LY().analyse(lines, events, opts()) };
  }
  function setLines(lines, patch) {
    a.set(lines, patch || {});
    if (a.changed) a.changed();
  }

  /* ---------- écoute d'un vers ---------- */
  function stopHear() {
    if (!hear) return;
    hear.timers.forEach(clearTimeout);
    hear = null;
    $$in('.now').forEach((e) => e.classList.remove('now'));
    $$in('.ly-play.on').forEach((e) => e.classList.remove('on'));
  }
  /** Le vers i joué par l'instrument de la mélodie (sans le reste du groupe), syllabe par syllabe. */
  function hearLine(i) {
    const was = hear && hear.line === i;
    stopHear();
    if (was) return;
    if (a.beforeHear) a.beforeHear();
    const { events, A } = analyse();
    const ph = A.phrases[i];
    const tr = a.hearTrack();
    if (!ph || !tr) return;
    const ev = events.slice().sort((x, y) => x.step - y.step);
    const sps = 60 / a.tempo() / 4;
    const t0 = ev[ph[0]].step;
    const timers = [];
    ph.forEach((k, j) => {
      const e = ev[k];
      timers.push(setTimeout(() => {
        SS.audio.preview(tr, e.notes.length > 1 ? e.notes : e.notes[0], Math.max(0.08, e.len * sps * 0.95), { velocity: e.vel || 0.8 });
        $$in('.now').forEach((x) => x.classList.remove('now'));
        $$in(`[data-k="${j}"]`).forEach((x) => x.classList.add('now'));
      }, (e.step - t0) * sps * 1000 + 30));
    });
    const last = ev[ph[ph.length - 1]];
    timers.push(setTimeout(stopHear, (last.step + last.len - t0) * sps * 1000 + 250));
    hear = { timers, line: i };
    const b = $in(`.ly-line[data-i="${i}"] .ly-play`);
    if (b) b.classList.add('on');
  }

  /* ---------- caler la mélodie sur les paroles ---------- */
  function fitLine(i) {
    const { events, A } = analyse();
    const L1 = A.lines[i];
    if (!a.canFit() || !L1 || !L1.count || L1.notes == null) return;
    const r = LY().fit(events, i, L1.count, opts());
    a.putEvents(r.events);
    if (!r.ok && SS.ui && SS.ui.toast) SS.ui.toast('La phrase n’a plus de note assez longue pour être coupée.');
    redraw();
    keepFocus(i, true);
  }
  function fitAll() {
    const { events, A } = analyse();
    if (!a.canFit()) return;
    let ev = events;
    A.lines.forEach((l, i) => {
      if (l.text.trim() && l.notes != null && l.count && l.count !== l.notes) ev = LY().fit(ev, i, l.count, opts()).events;
    });
    a.putEvents(ev);
    redraw();
  }
  const redraw = () => (a.afterFit ? a.afterFit() : render());

  /* ---------- écran ---------- */
  const shown = (t) => String(t || '').replace(/\(e\)‿/g, '’').replace(/\(.*?\)/g, '').replace(/‿/g, ' ');
  /** Notes de la phrase en haut, syllabes dessous (une par note) ; syllabes de trop en rouge après la phrase. */
  function roll(L1, ev, ph) {
    const box = h('div', { class: 'ly-roll' });
    if (!ph) return box;
    const SPB = a.spb();
    const BEAT = a.beat();
    const notes = ph.map((k) => ev[k]);
    const t0 = notes[0].step;
    const end = notes[notes.length - 1].step + notes[notes.length - 1].len;
    const pitches = notes.flatMap((e) => e.notes);
    const lo = Math.min(...pitches) - 1;
    const hi = Math.max(...pitches) + 1;
    const PX = Math.max(a.narrow ? 10 : 14, Math.min(26, Math.round((a.narrow ? 380 : 560) / Math.max(1, end - t0))));
    const extra = Math.max(0, L1.count - notes.length);
    const W = (end - t0) * PX + extra * 3 * PX;
    const nl = h('div', { class: 'ly-notes', style: `width:${W}px` });
    const sl = h('div', { class: 'ly-syls', style: `width:${W}px` });
    notes.forEach((e, j) => {
      const y = ((hi - Math.max(...e.notes)) / Math.max(1, hi - lo)) * 46;
      const strong = (e.step % SPB) % BEAT === 0;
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

  function rhymePanel(A) {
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
      const n = Math.min(3, Math.max(1, LY().scan(x.word, opts()).count));
      if (!groups.has(n)) groups.set(n, []);
      groups.get(n).push(x);
    });
    [1, 2, 3].forEach((n) => {
      const g = groups.get(n);
      if (!g) return;
      box.append(
        h('div', { class: 'ly-grp' },
          h('div', { class: 'bh-label' }, n === 3 ? '3 syllabes et plus' : `${n} syllabe${n > 1 ? 's' : ''}`),
          h('div', { class: 'ly-words' }, ...g.slice(0, 30).map((x) => h('button', { type: 'button', class: 'ly-word' + (x.riche ? ' riche' : '') + (used.has(x.word) ? ' used' : ''), title: x.riche ? 'Rime riche' : 'Rime', onclick: () => replaceLast(focus, w, x.word) }, x.word))))
      );
    });
    return box;
  }
  function replaceLast(i, from, to) {
    const lines = analyse().lines;
    const t = lines[i];
    const at = t.toLowerCase().lastIndexOf(from);
    if (at < 0) return;
    lines[i] = t.slice(0, at) + to + t.slice(at + from.length);
    setLines(lines);
    renderBody();
    keepFocus(i, true);
  }

  /** La page de la scène. */
  function body() {
    const { events, A, lines } = analyse();
    const ev = events.slice().sort((x, y) => x.step - y.step);
    if (focus >= lines.length) focus = 0;
    const sung = !!a.get().sung;
    const fits = a.canFit();
    const letters = A.lines.map((l) => l.letter).filter((x) => x && x !== '·');
    const bad = A.lines.filter((l) => l.text.trim() && l.notes != null && l.count && l.count !== l.notes).length;
    const head = h('div', { class: 'ly-head' },
      letters.length ? h('span', { class: 'ly-scheme', title: 'Les vers qui riment ont la même lettre' }, 'Rimes ', h('b', {}, A.lines.map((l) => (l.letter === '·' ? '–' : l.letter)).filter(Boolean).join(''))) : null,
      h('span', { class: 'ly-sp' }),
      h('span', { class: 'ly-lbl' }, 'e muets'),
      h('div', { class: 'mel-segs ly-segs', role: 'radiogroup', 'aria-label': 'e muets' },
        h('button', { type: 'button', role: 'radio', id: id('Spoken'), class: 'mel-seg' + (sung ? '' : ' on'), 'aria-checked': String(!sung), onclick: () => (setLines(lines, { sung: false }), renderBody()) }, 'Parlés'),
        h('button', { type: 'button', role: 'radio', id: id('Sung'), class: 'mel-seg' + (sung ? ' on' : ''), 'aria-checked': String(sung), onclick: () => (setLines(lines, { sung: true }), renderBody()) }, 'Chantés')),
      SS.helpTip('Parlés : on ne compte pas les e muets, comme dans la chanson d’aujourd’hui (« Comme un pha(re) au fond »). Chantés : on les chante (« Com-me un pha-re »), comme en poésie classique.', 'e muets'),
      a.compose && fits ? h('button', { type: 'button', class: 'btn btn-small', id: id('Compose'), disabled: !lines.some((l) => l.trim()), title: 'Ouvre l’étape Mélodie avec ces paroles : « Générer » compose une note par syllabe', onclick: () => a.compose() }, '♪ Mélodie sur ces paroles') : null,
      bad && fits ? h('button', { type: 'button', class: 'btn btn-small', id: id('FitAll'), onclick: () => fitAll() }, `Caler la mélodie (${bad} vers)`) : null);
    const list = h('div', { class: 'ly-lines' });
    A.lines.forEach((L1, i) => {
      const input = h('input', { type: 'text', class: 'ly-in', 'data-i': i, value: L1.text, spellcheck: 'true', placeholder: L1.notes != null ? `${L1.notes} syllabe${L1.notes > 1 ? 's' : ''}` : 'vers', 'aria-label': `Vers ${i + 1}` });
      input.addEventListener('focus', () => {
        if (focus === i) return;
        focus = i;
        renderBody();
      });
      input.addEventListener('input', () => {
        const l = analyse().lines;
        l[i] = input.value;
        setLines(l);
        renderBody();
      });
      input.addEventListener('keydown', (ev2) => {
        const go = (j) => {
          if (j < 0 || !$in(`.ly-in[data-i="${j}"]`)) return;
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
        L1.notes != null ? h('button', { type: 'button', class: 'ly-play' + (hear && hear.line === i ? ' on' : ''), title: 'Écouter ce vers sur la mélodie', 'aria-label': `Écouter le vers ${i + 1}`, onclick: () => hearLine(i) }, '▶') : null,
        L1.notes != null && fits && L1.text.trim() && L1.count && L1.count !== L1.notes ? h('button', { type: 'button', class: 'ly-fit', title: 'Adapter la phrase de la mélodie au nombre de syllabes', onclick: () => fitLine(i) }, 'Caler') : null);
      const line = h('div', { class: 'ly-line' + (i === focus ? ' focus' : ''), 'data-i': i }, row);
      if (i === focus && L1.notes != null) line.append(roll(L1, ev, A.phrases[i]));
      list.append(line);
    });
    if (!events.length) list.prepend(h('p', { class: 'dlg-hint ly-nomel', id: id('NoMel') }, 'Pas de mélodie dans cette scène : les vers ne sont pas calés sur des notes.'));
    return h('div', { class: 'ly-page' + (a.narrow ? ' narrow' : '') }, h('div', { class: 'ly-main' }, head, list), rhymePanel(A));
  }
  /** Tout le carnet, redessiné (le vers en cours garde le curseur). */
  function render() {
    const box = a.box();
    if (!box) return;
    const act = document.activeElement;
    const was = act && box.contains(act) && act.classList.contains('ly-in') ? [+act.dataset.i, act.selectionStart] : null;
    box.replaceChildren(body());
    if (was) keepFocus(was[0], was[1]);
  }
  /**
   * Redessine la page. Les champs des vers restent les mêmes éléments (le curseur, la saisie en cours et le
   * correcteur ne sont pas dérangés) : seul ce qui les entoure est remplacé ; un nombre de vers différent redessine tout.
   */
  function renderBody() {
    const box = a.box();
    if (!box) return;
    const next = body();
    const old = box.firstElementChild;
    const oldLines = old ? [...old.querySelectorAll('.ly-line')] : [];
    const newLines = [...next.querySelectorAll('.ly-line')];
    if (!old || oldLines.length !== newLines.length) return render();
    old.className = next.className;
    old.querySelector('.ly-head').replaceWith(next.querySelector('.ly-head'));
    old.querySelector('.ly-rhymes').replaceWith(next.querySelector('.ly-rhymes'));
    const hint = old.querySelector('.ly-nomel');
    if (hint) hint.remove();
    const nh = next.querySelector('.ly-nomel');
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
  /** Remet le curseur dans le vers i : à la fin (end = true) ou à la position donnée. */
  function keepFocus(i, end = true) {
    const inp = $in(`.ly-in[data-i="${i}"]`);
    if (!inp) return;
    const pos = end === true || end == null ? inp.value.length : Math.min(end, inp.value.length);
    inp.focus();
    inp.setSelectionRange(pos, pos);
  }
  const reset = () => (focus = 0);

  return { render, renderBody, stopHear, fitLine, fitAll, keepFocus, analyse, reset };
};
