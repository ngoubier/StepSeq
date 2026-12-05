/*
 * Interface : rendu des pistes, grille de pas, piano roll, dialogue d'ajout de piste.
 * Sections de ce fichier et leurs lignes : node tools/sommaire.js js/ui.js [mot].
 */
window.SS = window.SS || {};

SS.ui = (() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const h = (tag, attrs = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    children.flat().forEach((c) => c != null && el.append(c));
    return el;
  };

  const ICONS = {
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" class="fill"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    synth: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 8v5M10 8v5M14 8v5M18 8v5"/><path d="M5 11h2M9 9h2M13 12h2M17 10h2" class="fill"/></svg>',
    sliders: '<svg viewBox="0 0 24 24"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
    grip: '<svg viewBox="0 0 10 20"><circle cx="3" cy="5" r="1.4" class="fill"/><circle cx="7" cy="5" r="1.4" class="fill"/><circle cx="3" cy="10" r="1.4" class="fill"/><circle cx="7" cy="10" r="1.4" class="fill"/><circle cx="3" cy="15" r="1.4" class="fill"/><circle cx="7" cy="15" r="1.4" class="fill"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chevron: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    auto: '<svg viewBox="0 0 24 24"><path d="M3 18c4 0 5-12 9-12s4 8 9 8"/><circle cx="3" cy="18" r="1.6" class="fill"/><circle cx="12" cy="6" r="1.6" class="fill"/><circle cx="21" cy="14" r="1.6" class="fill"/></svg>',
    drum: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="8" rx="8" ry="3"/><path d="M4 8v8c0 1.7 3.6 3 8 3s8-1.3 8-3V8"/><path d="M4 12l4 5M20 12l-4 5M12 11v8"/></svg>',
    keys: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M12 5v14M16 5v14"/><path d="M6.5 5h3v8h-3zM14.5 5h3v8h-3z" class="fill"/></svg>',
    arp: '<svg viewBox="0 0 24 24"><path d="M4 19h4v-4h4v-4h4V7h4"/></svg>',
    chord: '<svg viewBox="0 0 24 24"><circle cx="8" cy="17" r="2.5" class="fill"/><circle cx="8" cy="11" r="2.5" class="fill"/><circle cx="8" cy="5" r="2.5" class="fill"/><path d="M10.5 17V3"/></svg>',
  };

  const CHORD_SUFFIX = {
    maj: '', min: 'm', 7: '7', maj7: 'maj7', m7: 'm7', sus2: 'sus2', sus4: 'sus4', dim: '°', aug: '+', add9: 'add9', m9: 'm9', 5: '5',
    m7b5: 'm7♭5', dim7: '°7', maj9: 'maj9', 9: '9', '7b9': '7♭9', madd9: 'm(add9)', 6: '6', m6: 'm6', '7sus4': '7sus4',
    '7no3': '7(no3)', '5add9': '5(add9)', add4: 'add4', madd4: 'm(add4)',
    mmaj7: 'm(maj7)', madd11: 'm(add11)', maj7s11: 'maj7(♯11)', '6sus2': '6sus2',
  };

  let app; // { project(), changed(), state }
  const refs = new Map(); // trackId -> { el, cells: [], roll: Map<midi, cells[]> }
  let nowStep = -1;

  /* ------------------------------------------------------------------ */
  /* Utilitaires                                                         */
  /* ------------------------------------------------------------------ */

  function cellClass(project, s, base) {
    const beat = SS.stepsPerBeat(project);
    const bar = SS.stepsPerBar(project);
    let c = base;
    if (s > 0 && s % bar === 0) c += ' bar';
    else if (s > 0 && s % beat === 0) c += ' beat';
    if (Math.floor((s % bar) / beat) % 2 === 1) c += ' alt';
    if (s % 2 === 0) c += ' even';
    if (bar % 2 === 0 && s % (bar / 2) === 0) c += ' half';
    return c;
  }

  function eventLabel(track, ev) {
    // mélodie écrite par l’atelier Mélodie : la syllabe chantée suit le nom de la note
    if (ev.name) return ev.name; // accord de la piste Accords (piste qui suit les accords)
    if (ev.notes.length === 1) return SS.noteNameFr(ev.notes[0]) + (ev.lyric ? ' ' + ev.lyric.replace(/\(.*?\)/g, '').replace('‿', '') : '');
    // accord renversé (la basse n'est pas la fondamentale) ou tonalité choisie : nom calculé d'après les notes
    const key = SS.sceneKey(app.project());
    const plain = ev.chord && SS.chordNotes(ev.notes[0], ev.chord).join() === ev.notes.join();
    if (SS.harmony && (!plain || SS.harmony.valid(key))) {
      // accord posé tel quel : son type fait foi (C6 et pas Am7/C)
      const id = plain ? { rootPc: ev.notes[0] % 12, type: ev.chord, bassPc: ev.notes[0] % 12 } : SS.harmony.identify(ev.notes);
      if (id) return SS.harmony.chordName(key, id);
    }
    const root = SS.NOTE_NAMES[ev.notes[0] % 12];
    return root + (CHORD_SUFFIX[ev.chord] ?? '');
  }

  /* ---------- Palette d'accords de la tonalité (piano roll des pistes instrument) ---------- */

  /** Pose l'accord `c` (voir SS.harmony.chords) au dernier endroit cliqué, jusqu'à la fin de la mesure. */
  function placeChord(track, c) {
    const p = app.project();
    const n = SS.trackLen(p, track);
    const spb = SS.stepsPerBar(p);
    let pos = cursor && cursor.trackId === track.id ? cursor.step : 0;
    if (pos >= n) pos = 0;
    const len = Math.min(spb - (pos % spb), n - pos);
    const prev = [...track.events].filter((e) => e.step < pos).sort((a, b) => b.step - a.step)[0];
    const center = (track.octave + 1) * 12 + 6;
    const near = prev ? prev.notes[0] : track.lastRoot ?? center;
    const notes = SS.harmony.voice(c, near, center);
    track.events = track.events.filter((e) => e.step < pos || e.step >= pos + len);
    track.events.forEach((e) => {
      if (e.step < pos && e.step + e.len > pos) e.len = pos - e.step;
    });
    const ev = { step: pos, len, notes, vel: 0.8, chord: c.type };
    track.events.push(ev);
    track.events.sort((a, b) => a.step - b.step);
    track.lastRoot = notes[0];
    cursor = { trackId: track.id, step: pos + len >= n ? 0 : pos + len };
    paint(track);
    select(track, ev);
    if (!SS.audio.isPlaying()) SS.audio.preview(track, notes);
    app.changed();
  }

  function buildPalette(track) {
    const key = SS.sceneKey(app.project());
    if (SS.followsGhost(track) || !SS.harmony || !SS.harmony.valid(key)) return null;
    const { diatonic, extra } = SS.harmony.chords(key);
    const chip = (c) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chip pal-chip role-' + c.role.id + (c.borrowed ? ' borrowed' : ''),
          title: `${c.name} = ${c.notes.join('–')} (${c.quality}) · ${c.role.text} — pose l'accord au dernier endroit cliqué, jusqu'à la fin de la mesure`,
          onclick: () => placeChord(track, c),
        },
        h('b', {}, c.numeral),
        ' ' + c.name
      );
    return h(
      'div',
      { class: 'roll-palette' },
      h('span', { class: 'pal-label', title: 'Changer la tonalité : bouton « Tonalité » en haut' }, SS.harmony.label(key)),
      diatonic.map(chip),
      h('span', { class: 'pal-sep' }),
      extra.map(chip)
    );
  }

  /** « 2 mes. », « 12 pas »… ou '' si la piste suit la longueur du projet. */
  function lenLabel(track) {
    const p = app.project();
    if (!track.length || track.length >= SS.totalSteps(p)) return '';
    const len = SS.trackLen(p, track);
    const spb = SS.stepsPerBar(p);
    return len % spb === 0 ? `${len / spb} mes.` : `${len} pas`;
  }

  /**
   * Badge General MIDI d'une piste (liste des pistes) :
   *  - bleu « GM 39 » : instrument General MIDI, rose « GM 36 » : son de la batterie General MIDI, exportés tels quels ;
   *  - en mode General MIDI du projet, orange « ≈ GM 39 » pour un autre son : remplacé à l'export par ce programme ;
   *    un clic convertit la piste.
   */
  function gmBadge(track) {
    const m = SS.trackMidi(track);
    if (m) {
      const drum = m.note != null;
      const n = drum ? m.note : m.program + 1;
      const what = drum ? `${(SS.findGmDrum(m.note) || {}).label || 'Batterie'} (note ${m.note})` : `programme ${n} · ${SS.GM_PROGRAMS[m.program]}`;
      return h('span', { class: 'th-gm' + (drum ? ' drum' : ''), title: `General MIDI : ${what}. Exporté tel quel en MIDI.` }, `GM ${n}`);
    }
    if (!app.project().gm || !SS.midi) return null;
    const eq = gmEquivalentOf(track);
    const em = eq && SS.trackMidi({ ...eq, type: eq.type });
    if (!em) return null;
    const n = em.note != null ? em.note : em.program + 1;
    const what = em.note != null ? `${(SS.findGmDrum(em.note) || {}).label} (note ${em.note})` : `${SS.GM_PROGRAMS[em.program]} (programme ${n})`;
    return h(
      'button',
      {
        type: 'button',
        class: 'th-gm no',
        title: `Ce son n'est pas General MIDI : à l'export MIDI, il sera remplacé par ${what}. Clic : convertir la piste en ce son.`,
        onclick: (e) => {
          e.stopPropagation();
          convertToGm(track);
        },
      },
      `≈ GM ${n}`
    );
  }

  /** Équivalent General MIDI du son d'une piste (options de piste). */
  function gmEquivalentOf(track) {
    if (track.type === 'drum') return SS.midi.gmEquivalent({ type: 'drum', source: track.source, sound: track.sound, bank: track.bank, machine: track.machine });
    if (SS.isAnalog(track)) return SS.midi.gmEquivalent({ type: 'synth', analog: track.instrument, patch: track.junoPatch });
    return SS.midi.gmEquivalent({ type: 'instrument', family: track.family, instrument: track.instrument, sfv: track.sfv });
  }

  /** Remplace le son d'une piste par son équivalent General MIDI (notes, volume, effets gardés ; annulable). */
  function convertToGm(track) {
    const eq = gmEquivalentOf(track);
    if (!eq) return;
    const before = trackSubtitleBase(track);
    if (track.type === 'drum') Object.assign(track, { source: 'gm', bank: eq.bank, variant: 0 });
    else {
      delete track.juno;
      delete track.junoPatch;
      delete track.sd; // le sound design était réglé pour l'ancien son
      Object.assign(track, { family: eq.family, instrument: eq.instrument, sfv: eq.sfv || 0 });
    }
    renderTrack(track);
    SS.audio.prepareTrack(track);
    app.changed();
    toast(`« ${track.name} » : ${before} → ${trackSubtitleBase(track)}. Ctrl+Z pour annuler.`, 5000);
  }

  function trackSubtitle(track) {
    const l = app && lenLabel(track);
    return (l ? `⟲ ${l} · ` : '') + trackSubtitleBase(track);
  }

  function trackSubtitleBase(track) {
    if (track.type === 'drum') {
      if (track.source === 'gm') {
        const d = SS.findGmDrum(track.bank);
        return `General MIDI · ${d ? d.label : track.bank} (${track.bank}) ${(track.variant || 0) + 1}`;
      }
      if (track.source === 'user') return `Échantillon · ${(track.sampleName || '').replace(/\.(wav|aiff?|mp3|flac|ogg)$/i, '') || 'importé'}`;
      if (track.source && track.source !== 'tdm') {
        const lib = SS.DRUM_LIBS.find((l) => l.id === track.source);
        return `${lib ? lib.label : track.source} · ${track.bank} ${(track.variant || 0) + 1}`;
      }
      const t = SS.DRUM_TYPES.find((d) => d.id === track.sound);
      return `${track.machine} · ${t ? t.label : track.sound} ${(track.variant || 0) + 1}`;
    }
    if (SS.isSampler(track)) return SS.samplerLane.subtitle(track); // piste Boucle : le son et sa longueur
    const mode = modeLabel(track);
    const cat = mode ? { label: mode } : null;
    const sep = cat ? ' · ' : '';
    if (SS.isAnalog(track)) {
      const patch = SS.findJunoPatch(track.junoPatch);
      const edited = track.juno && Object.keys(track.juno).length ? '*' : '';
      return `${cat ? cat.label : ''}${sep}${SS.findAnalog(track.instrument).label.replace(/^Roland /, '')} · ${patch ? patch.id + ' ' + patch.name : ''}${edited}`;
    }
    const inst = SS.findInstrument(track.family, track.instrument);
    const variant = inst.files && inst.files.length > 1 ? ` (${SS.variantLabel(inst, SS.sfFile(inst, track))})` : '';
    return `${cat ? cat.label : ''}${sep}${inst.label}${variant}`;
  }

  /** Mode de jeu affiché dans le sous-titre : « Arpège », « Accords », « Arpège des accords » ou rien. */
  function modeLabel(track) {
    if (track.type !== 'instrument') return '';
    if (SS.playsMotif(track)) return 'Motif ' + SS.bassMotifs.name(SS.bassMotifOf(track, SS.currentScene(app.project())));
    if (SS.arpOn(track)) return SS.follows(track) ? 'Arpège des accords' : 'Arpège';
    if (SS.follows(track)) return track.follow.play === 'steps' ? 'Accords rythmés' : 'Accords tenus';
    return '';
  }

  function trackIcon(track) {
    if (track.type === 'drum') return ICONS.drum;
    if (SS.isAnalog(track)) return ICONS.synth;
    if (SS.arpOn(track)) return ICONS.arp;
    if (SS.follows(track)) return ICONS.chord;
    return ICONS.keys;
  }

  const findEventAt = (track, s, midi = null) => track.events.find((e) => s >= e.step && s < e.step + e.len && (midi == null || e.notes.includes(midi)));
  const sharesVoice = (track, a, b) => a.notes.some((m) => b.notes.includes(m));

  /** Message temporaire, avec un bouton d'action optionnel { label, run }. */
  function toast(msg, ms = 2600, action) {
    const t = $('#toast');
    t.replaceChildren(h('span', {}, msg));
    if (action) {
      t.append(
        h('button', {
          type: 'button',
          class: 'toast-action',
          onclick: () => {
            t.classList.remove('show');
            action.run();
          },
        }, action.label)
      );
    }
    t.classList.toggle('has-action', !!action);
    // couche supérieure (popover) : le message passe au-dessus d'une fenêtre ouverte (Band, Song…)
    if (t.showPopover) {
      try {
        if (t.matches(':popover-open')) t.hidePopover();
        t.showPopover();
      } catch (e) {
        /* navigateur sans popover : le message reste sous les fenêtres */
      }
    }
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), ms);
  }

  /* ------------------------------------------------------------------ */
  /* Rendu                                                               */
  /* ------------------------------------------------------------------ */

  function renderRuler() {
    const p = app.project();
    const n = SS.totalSteps(p);
    const spb = SS.stepsPerBar(p);
    const beat = SS.stepsPerBeat(p);
    const grid = h('div', { class: 'grid' });
    for (let s = 0; s < n; s++) {
      let label = '';
      let cls = cellClass(p, s, '');
      if (s % spb === 0) label = String(s / spb + 1);
      else if (s % beat === 0) label = `.${Math.floor((s % spb) / beat) + 1}`;
      if (s % spb === 0) cls += ' bar';
      grid.append(h('div', { class: cls, 'data-step': s }, label));
    }
    const ruler = $('#ruler');
    ruler.replaceChildren(h('div', { class: 'head-spacer' }), grid);
  }

  function renderAll() {
    const p = app.project();
    document.documentElement.style.setProperty('--steps', SS.totalSteps(p));
    applyZoomVars();
    renderRuler();
    renderChordLane();
    const container = $('#tracks');
    container.replaceChildren();
    refs.clear();
    p.tracks.forEach((t) => container.append(buildTrack(t)));
    $('#empty').classList.toggle('none', p.tracks.length === 0);
    $('#ruler').style.display = p.tracks.length ? '' : 'none';
    playheadAfterBuild();
    if (SS.mixer && SS.mixer.isOpen()) SS.mixer.render();
    renderedShape = shape();
  }

  function renderTrack(track) {
    const old = refs.get(track.id);
    const el = buildTrack(track);
    if (old) old.el.replaceWith(el);
    else $('#tracks').append(el);
    playheadAfterBuild();
    renderedShape = shape();
  }

  /*
   * Ce qui fixe la construction de la page : nombre de pas, pistes, piano rolls ouverts. Deux scènes de même
   * forme ne diffèrent que par leurs notes et leur tonalité : on repeint les cases et la gamme du piano roll.
   */
  let renderedShape = '';
  function shape() {
    const p = app.project();
    return JSON.stringify([SS.totalSteps(p), SS.stepsPerBar(p), p.tracks.map((t) => t.id), [...app.state.openRolls].sort()]);
  }
  /** Après un changement de scène : repeint les notes si la page a la même forme, sinon la reconstruit. */
  function refreshScene() {
    if (shape() !== renderedShape) return renderAll();
    renderChordLane();
    app.project().tracks.forEach((t) => {
      if (SS.freeze && SS.freeze.isOn(t)) return renderTrack(t); // forme d'onde de la nouvelle scène
      paint(t);
      applyRollKey(t, refs.get(t.id) || {});
    });
    playheadAfterBuild();
    if (SS.mixer && SS.mixer.isOpen()) SS.mixer.render();
  }

  /* ---------- Interrupteurs ARP / ACCORDS d'une piste instrument ---------- */

  /**
   * Allume / éteint l'arpégiateur de la piste. MOTIF et ARP s'excluent : allumer l'arpège éteint le motif de basse
   * (ses réglages sont gardés dans lastFollow, comme « Ne plus suivre »).
   */
  function setArp(track, on, quiet) {
    if (frozenGuard(track)) return;
    const hadMotif = on && SS.playsMotif(track);
    if (hadMotif) {
      track.lastFollow = track.follow;
      delete track.follow;
    }
    if (on) track.arpOn = true;
    else delete track.arpOn;
    if (on && track.octave < 3) track.octave = 3;
    renderTrack(track);
    app.changed();
    if (hadMotif) toast(`« ${track.name} » : motif de basse éteint, la piste joue l’arpégiateur (MOTIF et ARP ne vont pas ensemble).`, 4500);
    else if (!quiet) toast(on ? `« ${track.name} » : arpégiateur allumé${SS.follows(track) ? ' sur les accords de la scène' : ' sur les notes de la piste'}.` : `« ${track.name} » : arpégiateur éteint.`, 3500);
  }

  /** Bouton ARP : ouvre Arp One (l'arpège s'allume s'il était éteint ; « Annuler » dans Arp One le rééteint). */
  function openArp(track) {
    if (frozenGuard(track)) return;
    const armed = !SS.arpOn(track);
    if (armed) setArp(track, true, true);
    if (SS.arpOn(track)) SS.arpPanel.open(track, { armed });
  }

  /** La piste joue (ou non) la piste Accords de la scène. */
  function setTrackFollow(track, on) {
    if (frozenGuard(track)) return;
    const p = app.project();
    if (on) {
      track.follow = SS.FOLLOW.clean(track.follow || track.lastFollow || true);
      delete track.lastFollow;
    } else {
      track.lastFollow = track.follow; // réglages gardés si on rallume
      delete track.follow;
    }
    renderTrack(track);
    app.changed();
    if (!on) return toast(`« ${track.name} » joue de nouveau ses propres notes.`);
    const sc = SS.currentScene(p);
    if (!SS.sceneGridChords(p).length)
      toast(`Pas d'accords dans la scène « ${sc.name} » : la piste se tait. Cliquez dans la piste Accords pour en poser.`, 5000);
    else toast(`« ${track.name} » joue la piste Accords. Clic droit sur ACCORDS : réglages.`, 3500);
  }

  /** Clic sur une piste qui suit les accords : ses notes ne s'éditent pas, on propose de les convertir. */
  /** Piste figée (js/freeze.js) : ses notes et son son ne se modifient pas ; la fenêtre Dégeler s'ouvre. */
  const frozenGuard = (track) => !!(SS.freeze && SS.freeze.guard(track));

  function followLocked(track) {
    toast(`« ${track.name} » joue la piste Accords : modifiez les accords en haut, ou convertissez en notes pour les éditer.`, 5000, {
      label: 'Convertir en notes',
      run: () => freezeFollow(track),
    });
  }

  function freezeFollow(track) {
    if (!SS.freezeFollow(app.project(), track)) return;
    renderTrack(track);
    app.changed();
    toast(`« ${track.name} » : accords convertis en notes (scène en cours). Ctrl+Z pour annuler.`, 4000);
  }

  /** Piste Ambient (js/ambient.js) : son module, à la place des interrupteurs ARP / ACCORDS ; clic : ses réglages. */
  function ambientChip(track) {
    const m = SS.ambient.MODULES[SS.ambient.moduleOf(track)];
    return h(
      'span',
      { class: 'th-modes' },
      h('button', { type: 'button', class: 'th-mode on', title: `Module génératif « ${m.label} » : clic pour ouvrir ses réglages`, onclick: (e) => { e.stopPropagation(); if (!frozenGuard(track)) SS.ambientPanel.open(track); } }, `${m.icon} ${m.label.toUpperCase()}`)
    );
  }

  /** Piste Boucle (js/sampler.js) : à la place des interrupteurs ARP / ACCORDS ; clic : sa fenêtre. */
  function samplerChip(track) {
    return h(
      'span',
      { class: 'th-modes' },
      h('button', { type: 'button', class: 'th-mode on', title: 'Échantillonneur : clic pour choisir le son, sa découpe et ses pads', onclick: (e) => { e.stopPropagation(); if (!frozenGuard(track)) SS.samplerPanel.open(track); } }, { tranches: '▦ TRANCHES', instrument: '♪ INSTRUMENT' }[SS.sampler.modeOf(track)] || '◉ BOUCLE')
    );
  }

  function modeToggles(track) {
    const arp = SS.arpOn(track);
    const fol = SS.follows(track);
    const bass = !!SS.bassMotifs && SS.bassMotifs.isBass(track);
    return h(
      'span',
      { class: 'th-modes' },
      bass
        ? h(
            'button',
            {
              type: 'button',
              class: 'th-mode th-mot' + (SS.playsMotif(track) ? ' on' : ''),
              'aria-pressed': String(SS.playsMotif(track)),
              title: SS.playsMotif(track) ? 'Motif de basse : clic pour en choisir un autre · clic droit : éteindre' : 'Jouer un motif de basse sur la piste Accords',
              onclick: (e) => {
                e.stopPropagation();
                const r = e.currentTarget.getBoundingClientRect();
                openMotifMenu(track, r.left, r.bottom + 4);
              },
              oncontextmenu: (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (SS.playsMotif(track)) setTrackFollow(track, false);
              },
            },
            'MOTIF'
          )
        : null,
      h(
        'button',
        {
          type: 'button',
          class: 'th-mode th-arp' + (arp ? ' on' : ''),
          'aria-pressed': String(arp),
          title: arp
            ? 'Arpégiateur allumé : clic pour ouvrir Arp One · clic droit : l’éteindre'
            : SS.playsMotif(track)
            ? 'Arpégiateur : clic pour ouvrir Arp One (le motif de basse s’éteint)'
            : 'Arpégiateur : clic pour ouvrir Arp One et arpéger les notes (ou les accords) de la piste',
          onclick: (e) => {
            e.stopPropagation();
            openArp(track);
          },
          oncontextmenu: (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (arp) setArp(track, false);
          },
        },
        'ARP'
      ),
      bass ? null : h(
        'button',
        {
          type: 'button',
          class: 'th-mode th-chd' + (fol ? ' on' : ''),
          'aria-pressed': String(fol),
          title: fol
            ? 'Joue la piste Accords de la scène : clic pour revenir aux notes de la piste · clic droit : réglages'
            : 'Jouer la piste Accords de la scène (accords tenus, ou base de l’arpège) · clic droit : réglages',
          onclick: (e) => {
            e.stopPropagation();
            setTrackFollow(track, !fol);
          },
          oncontextmenu: (e) => {
            e.preventDefault();
            e.stopPropagation();
            openFollowMenu(track, e.clientX, e.clientY);
          },
        },
        'ACCORDS'
      )
    );
  }

  /**
   * Motif de basse (bouton MOTIF des pistes de basse) : la piste joue un motif de Nouvelle chanson sur la piste
   * Accords. Clic sur un motif = écoute + motif posé ; « Cette scène » : motif propre à la scène en cours.
   */
  let motifGroup = 'all';
  let motifFam = 'all';
  let motifTimers = [];
  // écoutes en cours (motif, phrase d'essai) : minuteries, ou { abort } pour les notes déjà parties
  const stopMotifTimers = () => motifTimers.forEach((t) => (t && t.abort ? t.abort() : clearTimeout(t)));
  function openMotifMenu(track, x, y) {
    closeChordMenu();
    if (frozenGuard(track)) return;
    const M = SS.bassMotifs;
    const p = app.project();
    const sc = SS.currentScene(p);
    let scope = track.follow && track.follow.motifs && track.follow.motifs[sc.id] ? 'one' : 'all';
    const cur = () => SS.FOLLOW.clean(track.follow && track.follow.play === 'motif' ? track.follow : track.lastFollow && track.lastFollow.play === 'motif' ? track.lastFollow : { play: 'motif' });
    const commit = (f) => {
      track.follow = SS.FOLLOW.clean(f);
      delete track.lastFollow;
      // MOTIF et ARP s'excluent : le motif éteint l'arpégiateur
      if (track.arpOn) {
        delete track.arpOn;
        toast(`« ${track.name} » : arpégiateur éteint, la basse joue le motif (MOTIF et ARP ne vont pas ensemble).`, 4500);
      }
      renderTrack(track);
      app.changed();
      render();
      if (!SS.sceneGridChords(p).length) toast(`Pas d'accords dans la scène « ${sc.name} » : la basse se tait. Cliquez dans la piste Accords pour en poser.`, 5000);
    };
    // écoute : les deux premières mesures du motif, au tempo de la scène (coupée par une nouvelle écoute)
    const preview = () => {
      stopMotifTimers();
      motifTimers = [];
      if (SS.audio.isPlaying()) return;
      const sd = 60 / SS.tempoOf(p) / 4;
      SS.playEvents(p, track)
        .filter((e) => e.step < 2 * SS.stepsPerBar(p))
        .forEach((e) => motifTimers.push(setTimeout(() => SS.audio.preview(track, e.notes[0], Math.max(0.08, e.len * sd * 0.9), { velocity: e.vel }), e.step * sd * 1000)));
    };
    const pick = (id) => {
      const f = cur();
      if (SS.myBass && SS.myBass.isMine(id)) SS.myBass.toProject(p, id); // motif écrit : il voyage avec le fichier
      if (scope === 'one') f.motifs = { ...(f.motifs || {}), [sc.id]: id };
      else {
        f.motif = id;
        if (f.motifs) delete f.motifs[sc.id];
      }
      commit(f);
      preview();
    };
    const setScope = (v) => {
      scope = v;
      const f = cur();
      const id = SS.bassMotifOf({ follow: f }, sc);
      if (v === 'one') f.motifs = { ...(f.motifs || {}), [sc.id]: id };
      else if (f.motifs) {
        delete f.motifs[sc.id];
        f.motif = id;
      }
      if (SS.playsMotif(track)) commit(f);
      else render();
    };
    const seg = (label, list, val, set, help) =>
      h(
        'div',
        { class: 'ctx-param fol-row' },
        h('span', { class: 'ctx-param-label' }, label, help ? SS.helpTip(help, label) : null),
        h('div', { class: 'segmented fol-seg', role: 'radiogroup', 'aria-label': label }, list.map(([id, l]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(val === id), class: val === id ? 'active' : null, onclick: () => set(id) }, l)))
      );
    menuEl = h('div', { class: 'ctx-menu fol-menu mot-menu mot-modal mot-pick', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Motif de basse' });
    function render() {
      SS.motifPicker.keepScroll(menuEl, draw); // un clic en bas de la liste ne la remonte pas
    }
    function draw() {
      const on = SS.playsMotif(track);
      const f = cur();
      const now = SS.bassMotifOf({ follow: f }, sc);
      menuEl.replaceChildren(
        h('div', { class: 'ctx-head' }, h('b', { class: 'ctx-current' }, 'Motif · ' + track.name), h('span', { class: 'ctx-desc mot-now' }, on ? M.name(now) : 'éteint'), SS.helpTip('Cliquez un motif : il s’entend et la basse le joue sur les accords de la piste Accords, scène par scène. Les notes suivent les accords quand vous les changez.', 'Motif de basse'), h('button', { type: 'button', class: 'mot-x', 'aria-label': 'Fermer', title: 'Fermer', onclick: () => closeChordMenu(), html: ICONS.close })),
        ...(() => {
          // mesure du morceau : en 3/4 et 6/8 (12 pas) ou 12/8 (24 pas), seuls les motifs qui y vont
          const spb = SS.stepsPerBar(app.project());
          const beat = SS.bandSong.beatOf(app.project().timeSig);
          if (spb !== 16 && !['all', 'ternary'].includes(motifGroup)) motifGroup = 'ternary';
          if (spb === 16 && motifGroup === 'ternary') motifGroup = 'all';
          const ts = app.project().timeSig || [4, 4];
          const sig = `${ts[0]}/${ts[1]}`;
          const keep = spb === 16 || !SS.bandSong.meterOK ? null : (id) => SS.bandSong.meterOK('bass', id, sig); // 3/4 et 6/8 : même nombre de pas, motifs différents
          return M.picker({ group: motifGroup, cur: on ? now : null, spb, beat, keep, onGroup: (g) => ((motifGroup = g), render()), fam: motifFam, onFam: (x) => ((motifFam = x), render()), onPick: pick });
        })(),
        seg('Scènes', [['one', 'Cette scène'], ['all', 'Toutes']], scope, setScope, '« Cette scène » : seule la scène en cours prend le motif choisi ; les autres gardent le leur.'),
        seg('Hauteur', SS.FOLLOW.MOTIF_OCTAVES.map((o) => [o, 'C' + o]), f.oct, (o) => (on ? (commit({ ...f, oct: o }), preview()) : ((track.lastFollow = SS.FOLLOW.clean({ ...f, oct: o })), render()))),
        h(
          'div',
          { class: 'ctx-foot' },
          on ? h('button', { type: 'button', onclick: () => (closeChordMenu(), freezeFollow(track)), title: 'La piste reprend en notes ce qu’elle joue dans cette scène, pour les retoucher à la main' }, 'Convertir en notes') : null,
          on ? h('button', { type: 'button', class: 'danger', onclick: () => (closeChordMenu(), setTrackFollow(track, false)) }, 'Ne plus suivre') : null,
          h('button', { type: 'button', class: 'ctx-close', onclick: () => closeChordMenu() }, 'Fermer')
        )
      );
    }
    render();
    placeMenuCenter(); // fenêtre centrée, comme Arp One
    menuEl.querySelector('.mot-card.on')?.scrollIntoView({ block: 'nearest' });
  }

  /** Réglages « suivre les accords » : jeu, notes, hauteur, voicing, enchaînement. */
  function openFollowMenu(track, x, y) {
    closeChordMenu();
    const F = SS.FOLLOW;
    const f = SS.FOLLOW.clean(track.follow || track.lastFollow || true);
    const apply = (patch) => {
      Object.assign(f, patch);
      if (SS.follows(track)) track.follow = SS.FOLLOW.clean(f);
      else track.lastFollow = SS.FOLLOW.clean(f);
      renderTrack(track);
      app.changed();
      render();
      if (!SS.audio.isPlaying() && SS.follows(track)) SS.audio.preview(track, previewNotes(track));
    };
    const seg = (label, list, key) =>
      h(
        'div',
        { class: 'ctx-param fol-row' },
        h('span', { class: 'ctx-param-label' }, label),
        h(
          'div',
          { class: 'segmented fol-seg', role: 'radiogroup', 'aria-label': label },
          list.map((o) =>
            h('button', { type: 'button', role: 'radio', 'aria-checked': String(f[key] === o.id), class: f[key] === o.id ? 'active' : null, title: o.hint || '', onclick: () => apply({ [key]: o.id }) }, o.label)
          )
        )
      );
    const check = (label, key) =>
      h('label', { class: 'fol-check' }, h('input', { type: 'checkbox', checked: f[key], onchange: (e) => apply({ [key]: e.target.checked }) }), label);
    menuEl = h('div', { class: 'ctx-menu fol-menu', role: 'dialog', 'aria-label': 'Réglages : jouer la piste Accords' });
    function render() {
      const on = SS.follows(track);
      const arp = SS.arpOn(track);
      menuEl.replaceChildren(
        h('div', { class: 'ctx-head' }, h('b', { class: 'ctx-current' }, 'Accords · ' + track.name), h('span', { class: 'ctx-desc' }, on ? (arp ? 'base de l’arpège' : 'joue la piste Accords') : 'éteint')),
        arp ? h('p', { class: 'fol-note', 'data-helpify': true }, 'En mode ARP, Arp One arpège les accords de la scène ; son module Accord règle la hauteur et les renversements.') : seg('Jeu', F.PLAYS, 'play'),
        arp ? null : seg('Notes', F.NOTES, 'notes'),
        seg('Hauteur', F.OCTAVES.map((o) => ({ id: o, label: 'C' + o })), 'oct'),
        seg('Voicing', F.VOICINGS, 'voicing'),
        h('div', { class: 'fol-checks' }, check('Enchaîner au plus proche', 'near'), arp ? null : check('Notes communes liées', 'tie')),
        h(
          'div',
          { class: 'ctx-foot' },
          on ? h('button', { type: 'button', onclick: () => (closeChordMenu(), freezeFollow(track)), title: 'La piste reprend en notes ce qu’elle joue dans cette scène, et ne suit plus les accords' }, 'Convertir en notes') : null,
          h('button', { type: 'button', class: on ? 'danger' : 'ctx-acc on', onclick: () => (closeChordMenu(), setTrackFollow(track, !on)) }, on ? 'Ne plus suivre' : 'Suivre les accords'),
          h('button', { type: 'button', class: 'ctx-close', onclick: () => closeChordMenu() }, 'Fermer')
        )
      );
    }
    render();
    placeMenu(x, y);
  }

  /* ------------------------------------------------------------------ */
  /* Piste Accords de la scène (scene.grid.chords, voir js/chords.js)    */
  /* ------------------------------------------------------------------ */

  const durLabel = (len) => {
    const p = app.project();
    const spb = SS.stepsPerBar(p);
    const beat = SS.stepsPerBeat(p);
    if (len % spb === 0) return `${len / spb} mes.`;
    if (len % beat === 0) return `${len / beat} temps`;
    return `${len} pas`;
  };

  /** Accord de grille → informations d'affichage (nom, chiffrage, rôle). */
  const chordInfo = (key, c) => SS.chordInfoAt(key, SS.currentScene(app.project()).grid, c); // pédale comprise

  function renderChordLane() {
    const box = $('#chordLane');
    if (!box) return;
    const p = app.project();
    box.hidden = !p.tracks.length;
    const sc = SS.currentScene(p);
    const n = SS.totalSteps(p);
    const key = SS.sceneKey(p);
    if (auto && auto.sc !== sc) cancelAuto(false); // autre scène (ou Annuler) pendant une proposition : on la retire
    const g = sc.grid;
    const proposing = !!(auto && auto.stage === 'chords');
    const head = h(
      'div',
      { class: 'track-head cl-head' },
      h('span', { class: 'th-icon', html: ICONS.chord }),
      h(
        'div',
        { class: 'th-name' },
        h('b', {}, 'Accords'),
        h('small', {}, key ? `${sc.name} · ${SS.harmony.label(key)}` : `${sc.name} · sans tonalité`)
      ),
      h(
        'div',
        { class: 'cl-tools' },
        h('button', { type: 'button', class: 'th-mode cl-add', title: 'Ajouter un accord après le dernier (1 mesure)', onclick: () => addChordAt(nextFreeStep()) }, '+ ACCORD'),
        h('button', { type: 'button', class: 'th-mode cl-auto' + (auto ? ' on' : ''), title: 'Proposer la tonalité puis des accords d’après la basse et la mélodie de la scène', onclick: () => (auto ? cancelAuto() : startAuto()) }, '✦ PROPOSER'),
        h('button', { type: 'button', class: 'th-mode cl-key', title: 'Tonalité de la scène (proposée d’après les notes)', onclick: () => openKeyPicker() }, 'TONALITÉ ›')
      )
    );
    const grid = h('div', { class: 'grid cl-grid', title: key ? 'Clic : poser un accord · glisser un accord : le déplacer (Alt : le dupliquer) · bord droit : sa durée · clic sur un accord : le régler' : 'Clic : choisir la tonalité de la scène, puis poser un accord' });
    for (let s = 0; s < n; s++) grid.append(h('div', { class: cellClass(p, s, 'clcell'), 'data-step': s, style: `grid-column:${s + 1}` }));
    if (key && g)
      g.chords.forEach((c, i) => {
        if (c.step >= n) return;
        const info = chordInfo(key, c);
        const len = Math.min(c.len, n - c.step);
        const blk = h(
          'div',
          {
            class: `cl-blk role-${info.role.id}${info.borrowed ? ' borrowed' : ''}${lanePick === c ? ' sel' : ''}${proposing ? ' prop' : ''}`,
            style: `grid-column:${c.step + 1} / span ${len}`,
            'data-ci': i,
            tabindex: 0,
            title: `${info.name} · ${info.numeral} · ${info.notes.join(' ')} · ${durLabel(len)} — clic : régler · glisser : déplacer · bord droit : durée · Suppr : enlever`,
          },
          h('b', {}, info.name),
          h('small', {}, `${info.numeral} · ${durLabel(len)}`),
          h('span', { class: 'cl-rz', title: 'Glisser : durée de l’accord' })
        );
        blk.addEventListener('pointerdown', (e) => chordPointer(c, blk, e));
        blk.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          openChordEditor(c, blk);
        });
        blk.addEventListener('keydown', (e) => {
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            e.stopPropagation();
            removeChord(c);
          } else if (e.key === 'Enter') openChordEditor(c, blk);
        });
        grid.append(blk);
      });
    // pédales : une bande sous les accords qu'elles couvrent
    const peds = key && g && g.pedals ? g.pedals : [];
    peds.forEach((ped) => {
      if (ped.step >= n) return;
      const nm = SS.harmony.spell(key, SS.pedalPc(key, ped));
      const band = h(
        'button',
        { type: 'button', class: 'cl-ped', style: `grid-column:${ped.step + 1} / span ${Math.min(ped.len, n - ped.step)}`, title: `Pédale de ${nm} · ${durLabel(ped.len)} — clic : régler` },
        h('span', {}, `Pédale ${nm}`)
      );
      band.addEventListener('pointerdown', (e) => e.stopPropagation());
      band.addEventListener('click', () => openPedalEditor(ped, band));
      grid.append(band);
    });
    grid.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest('.clcell');
      if (!cell || e.button !== 0) return;
      e.preventDefault();
      addChordAt(+cell.dataset.step);
    });
    box.replaceChildren(h('div', { class: 'track-row cl-row' + (peds.length ? ' has-ped' : '') }, head, grid), ...(auto ? [autoBar()] : [])); // replaceChildren(…, null) écrirait « null »
    box.querySelectorAll('.clcell.now').forEach((c) => c.classList.remove('now'));
  }

  let lanePick = null; // accord réglé dans le panneau (surligné)

  /* ---- « ✦ Proposer » : la tonalité, puis des accords d'après la basse et la mélodie (maquette-accords-auto.html) ---- */
  // auto : { sc, saved: { key, chords }, notes, keys, ki, stage: 'key' | 'chords', props, gi }. Pendant la proposition, les
  // accords sont posés pour de vrai dans la scène (on les entend, les pistes qui suivent les jouent) mais sans étape
  // d'historique : « Garder » en fait une (Ctrl+Z revient à avant), « Annuler » remet la piste comme avant.
  let auto = null;

  /** Notes de la scène en cours qui servent à deviner : pistes Instrument / Synthé qui ne suivent pas déjà les accords. */
  function autoNotes(p) {
    const out = [];
    for (const t of p.tracks) {
      if (t.type !== 'instrument' || SS.follows(t) || !(t.events || []).length) continue;
      const all = t.events.flatMap((e) => e.notes);
      const isBass = all.reduce((a, m) => a + m, 0) / all.length < 50; // registre grave : la piste de basse
      for (const e of t.events) {
        const low = Math.min(...e.notes);
        for (const midi of e.notes) out.push({ step: e.step, len: e.len, midi, bass: isBass && midi === low });
      }
    }
    return out;
  }

  /** Une petite ligne d'émotion : mode, tempo, sens de la mélodie (des repères, pas une certitude). */
  function autoMood(key, notes) {
    const tune = notes.filter((n) => !n.bass).sort((a, b) => a.step - b.step);
    const half = Math.floor(tune.length / 2);
    const avg = (l) => (l.length ? l.reduce((a, n) => a + n.midi, 0) / l.length : 0);
    const down = half >= 2 && avg(tune.slice(half)) < avg(tune.slice(0, half)) - 1;
    const slow = (app.project().tempo || 120) < 100;
    if (key.mode === 'minor') return slow ? (down ? 'plutôt triste' : 'plutôt nostalgique') : 'sombre et énergique';
    return slow ? 'doux, apaisé' : down ? 'lumineux, un peu nostalgique' : 'lumineux, joyeux';
  }

  function startAuto() {
    const p = app.project();
    const notes = autoNotes(p);
    if (notes.length < 2) return toast('Écrivez d’abord une basse ou une mélodie dans la scène : StepSeq en déduit la tonalité et les accords.');
    const sc = SS.currentScene(p);
    const keys = SS.harmony.suggestKeys(notes);
    if (!keys.length) return;
    const g = SS.sceneGrid(sc);
    auto = { sc, saved: { key: sc.key ? { ...sc.key } : null, chords: g.chords.map((c) => ({ ...c })) }, notes, keys, ki: 0, stage: 'key', props: null, gi: 0 };
    renderChordLane();
  }

  /** Calcule les grilles dans la tonalité choisie et pose la grille n° gi. */
  function autoPropose(gi = 0) {
    const p = app.project();
    const key = auto.keys[auto.ki].key;
    if (!auto.props || auto.props.key !== key) {
      const props = SS.harmony.harmonize(key, auto.notes, SS.totalSteps(p), { slot: SS.stepsPerBar(p), loop: 4 });
      if (!props || !props.length) return toast('Pas assez de notes pour proposer des accords.');
      auto.props = { key, list: props };
    }
    auto.stage = 'chords';
    auto.gi = gi % auto.props.list.length;
    auto.sc.key = { ...key };
    const g = SS.sceneGrid(auto.sc);
    g.chords.splice(0, g.chords.length, ...auto.props.list[auto.gi].grid.map((c) => ({ step: c.step, len: c.len, degree: c.degree, type: c.type, acc: c.acc || 0 })));
    lanePick = null;
    autoRepaint();
  }

  function autoRepaint() {
    renderChordLane();
    app.project().tracks.forEach((t) => SS.follows(t) && paint(t));
    updateKeyButton();
  }

  /** Annuler : la piste Accords et la tonalité reviennent comme avant. */
  function cancelAuto(repaint = true) {
    if (!auto) return;
    const { sc, saved } = auto;
    auto = null;
    if (saved.key) sc.key = saved.key;
    else delete sc.key;
    const g = SS.sceneGrid(sc);
    g.chords.splice(0, g.chords.length, ...saved.chords);
    if (repaint) autoRepaint();
  }

  /** Garder : les accords proposés deviennent des accords normaux (une étape d'historique). */
  function keepAuto() {
    auto = null;
    updateKeyButton();
    chordsChanged();
    toast('Accords posés dans la piste Accords (Ctrl+Z pour revenir).', 2200);
  }

  function autoBar() {
    const H = SS.harmony;
    const cur = auto.keys[auto.ki];
    const chip = (k, i) =>
      h('button', { type: 'button', class: 'cl-auto-key' + (i === auto.ki ? ' on' : ''), title: k.why, onclick: () => ((auto.ki = i), auto.stage === 'chords' ? autoPropose(0) : renderChordLane()) }, H.label(k.key), h('small', {}, ` ${k.pct} %`));
    const mood = autoMood(cur.key, auto.notes);
    if (auto.stage === 'key')
      return h(
        'div',
        { class: 'cl-auto-bar' },
        h('b', {}, 'Tonalité :'),
        auto.keys.map(chip),
        h('span', { class: 'cl-auto-why' }, `${cur.why} · ${mood}`),
        h('span', { class: 'cl-auto-sp' }),
        h('button', { type: 'button', class: 'cl-auto-btn', onclick: () => cancelAuto() }, 'Annuler'),
        h('button', { type: 'button', class: 'cl-auto-btn main', onclick: () => autoPropose(0) }, 'Proposer les accords ›')
      );
    const pr = auto.props.list[auto.gi];
    return h(
      'div',
      { class: 'cl-auto-bar' },
      h('b', {}, H.label(cur.key)),
      auto.keys.map((k, i) => (i === auto.ki ? null : chip(k, i))),
      h('span', { class: 'cl-auto-why', title: pr.why.join('\n') }, `${pr.title.toLowerCase()} · ${pr.numerals} · ${mood}`),
      h('span', { class: 'cl-auto-sp' }),
      h('button', { type: 'button', class: 'cl-auto-btn', title: 'Une autre grille dans la même tonalité', onclick: () => autoPropose(auto.gi + 1) }, '↻ Autre grille'),
      h('button', { type: 'button', class: 'cl-auto-btn', onclick: () => cancelAuto() }, 'Annuler'),
      h('button', { type: 'button', class: 'cl-auto-btn main', onclick: () => keepAuto() }, 'Garder')
    );
  }

  function nextFreeStep() {
    const p = app.project();
    const g = SS.currentScene(p).grid;
    const end = g && g.chords.length ? Math.max(...g.chords.map((c) => c.step + c.len)) : 0;
    return Math.min(end, SS.totalSteps(p) - 1);
  }

  /** Après un changement de la grille : piste Accords et pistes qui la suivent. */
  function chordsChanged() {
    renderChordLane();
    app.project().tracks.forEach((t) => SS.follows(t) && paint(t));
    app.changed();
  }

  /** Piste qui sert à écouter un accord : une piste qui suit les accords, sinon la première piste instrument. */
  function listenTrack() {
    const ts = app.project().tracks.filter((t) => t.type === 'instrument');
    return ts.find((t) => SS.follows(t) && !SS.arpOn(t)) || ts.find((t) => !SS.arpOn(t)) || ts[0] || null;
  }
  function listenChord(info) {
    const t = listenTrack();
    if (!t) return toast('Ajoutez une piste Instrument ou Synthé pour écouter les accords.');
    SS.audio.preview(t, SS.harmony.voice(info, 60), 0.9);
  }

  /** Clic dans une case vide : un accord de tonique (1 mesure, ou jusqu'à l'accord suivant). */
  function addChordAt(s) {
    const p = app.project();
    const sc = SS.currentScene(p);
    const key = SS.sceneKey(p);
    if (!key) return openKeyPicker(() => addChordAt(s));
    const n = SS.totalSteps(p);
    const beat = SS.stepsPerBeat(p);
    const spb = SS.stepsPerBar(p);
    const g = SS.sceneGrid(sc);
    const start = Math.max(0, s - (s % beat));
    if (g.chords.some((c) => start >= c.step && start < c.step + c.len)) return;
    const next = g.chords.filter((c) => c.step > start).sort((a, b) => a.step - b.step)[0];
    const len = Math.max(1, Math.min(spb - (start % spb) || spb, (next ? next.step : n) - start, n - start));
    const tonic = SS.harmony.gridPalette(key).simple[0];
    const c = SS.gridPut(g, { step: start, len, degree: tonic.degree, type: tonic.type, acc: tonic.acc || 0 });
    lanePick = c;
    chordsChanged();
    if (!SS.audio.isPlaying()) listenChord(chordInfo(key, c));
    const blk = $('#chordLane').querySelector(`.cl-blk[data-ci="${g.chords.indexOf(c)}"]`);
    if (blk) openChordEditor(c, blk);
  }

  function removeChord(c) {
    const g = SS.currentScene(app.project()).grid;
    if (!g) return;
    g.chords = g.chords.filter((x) => x !== c);
    if (lanePick === c) lanePick = null;
    closeChordMenu();
    chordsChanged();
  }

  /** Glisser un accord (déplacer, Alt : dupliquer) ou son bord droit (durée) ; un simple clic ouvre ses réglages. */
  function chordPointer(c, blk, e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const p = app.project();
    const n = SS.totalSteps(p);
    const beat = SS.stepsPerBeat(p);
    const g = SS.currentScene(p).grid;
    const cells = [...$('#chordLane').querySelectorAll('.clcell')];
    const rects = cells.map((x) => x.getBoundingClientRect());
    const stepAt = (x) => {
      for (let i = 0; i < rects.length; i++) if (x < rects[i].right) return i;
      return rects.length - 1;
    };
    const resize = !!e.target.closest('.cl-rz');
    const x0 = e.clientX;
    const s0 = stepAt(x0);
    const orig = { step: c.step, len: c.len };
    let moved = false;
    let copy = null;
    const onMove = (ev) => {
      if (!moved && Math.abs(ev.clientX - x0) < 4) return;
      if (!moved && e.altKey && !resize) {
        copy = { ...c };
        g.chords.push(copy); // le double reste en place, l'original part
      }
      moved = true;
      closeChordMenu();
      if (resize) {
        // fin calée sur le temps le plus proche ; au moins un temps (ou un pas si l'accord est plus court)
        const at = stepAt(ev.clientX) + 1;
        const end = Math.max(c.step + Math.min(beat, orig.len), Math.round(at / beat) * beat);
        c.len = Math.max(1, Math.min(end, n) - c.step);
      } else {
        const d = Math.round((stepAt(ev.clientX) - s0) / beat) * beat;
        c.step = Math.max(0, Math.min(n - c.len, orig.step + d));
      }
      blk.style.gridColumn = `${c.step + 1} / span ${Math.min(c.len, n - c.step)}`;
      blk.querySelector('small').textContent = blk.querySelector('small').textContent.replace(/·.*$/, '· ' + durLabel(c.len));
    };
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      if (!moved) return openChordEditor(c, blk);
      SS.gridPut(g, c); // l'accord déplacé ou allongé remplace ce qu'il recouvre
      lanePick = c;
      chordsChanged();
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  }

  /** Panneau d'un accord : degré (accords de la tonalité), type, durée, écouter, dupliquer, supprimer. */
  function openChordEditor(c, blk) {
    const p = app.project();
    const key = SS.sceneKey(p);
    if (!key) return;
    closeChordMenu();
    lanePick = c;
    $('#chordLane').querySelectorAll('.cl-blk.sel').forEach((b) => b.classList.remove('sel'));
    blk.classList.add('sel');
    const n = SS.totalSteps(p);
    const spb = SS.stepsPerBar(p);
    const beat = SS.stepsPerBeat(p);
    const g = SS.currentScene(p).grid;
    const pal = SS.harmony.gridPalette(key).simple;
    const set = (patch) => {
      Object.assign(c, patch);
      if (patch.len != null) SS.gridPut(g, c);
      chordsChanged();
      render();
      if (!SS.audio.isPlaying() && (patch.degree != null || patch.type != null)) listenChord(chordInfo(key, c));
    };
    const durs = [
      { len: beat, label: '1 temps' },
      { len: 2 * beat, label: '2 temps' },
      { len: spb, label: '1 mesure' },
      { len: 2 * spb, label: '2 mesures' },
      { len: 4 * spb, label: '4 mesures' },
      { len: 8 * spb, label: '8 mesures' },
    ].filter((d, i, a) => a.findIndex((x) => x.len === d.len) === i);
    menuEl = h('div', { class: 'ctx-menu cl-menu', role: 'dialog', 'aria-label': 'Régler l’accord' });
    /** Basse : fondamentale ou n'importe quelle note (C/E, Dm/A, C/B♭…) ; sous une pédale, c'est la pédale. */
    function bassRow() {
      const ped = SS.pedalAt(g, c.step);
      const root = SS.harmony.gridChord(key, c.degree, c.type, c.acc, 0).rootPc;
      const opts = [{ v: 0, label: 'Fondamentale' }, ...Array.from({ length: 11 }, (_, i) => ({ v: i + 1, label: SS.harmony.spell(key, (root + i + 1) % 12) }))];
      return h(
        'label',
        { class: 'cl-type' },
        'Basse ',
        h(
          'select',
          { disabled: !!ped, title: ped ? 'Sous une pédale, la basse est la note de la pédale' : 'Note jouée à la basse (accord renversé ou sur une autre basse)', onchange: (e) => set({ bass: +e.target.value || undefined }) },
          ped ? h('option', {}, SS.harmony.spell(key, SS.pedalPc(key, ped))) : opts.map((o) => h('option', { value: o.v, selected: o.v === (c.bass || 0) }, o.label))
        ),
        ped ? h('small', { class: 'cl-note' }, 'imposée par la pédale') : null
      );
    }
    /** Pédale : une note de basse tenue sous plusieurs accords. */
    function pedalRow() {
      const ped = SS.pedalAt(g, c.step);
      if (ped) {
        const nm = SS.harmony.spell(key, SS.pedalPc(key, ped));
        const b0 = Math.floor(ped.step / spb) + 1;
        const b1 = Math.floor((ped.step + ped.len - 1) / spb) + 1;
        return h('div', { class: 'cl-pedrow' }, h('span', {}, `Pédale de ${nm} · ${b0 === b1 ? 'mesure ' + b0 : `mesures ${b0} à ${b1}`}`), h('button', { type: 'button', class: 'chip', onclick: () => openPedalEditor(ped, blk) }, 'Régler la pédale ›'));
      }
      const info = chordInfo(key, c);
      const pc = info.bassPc != null ? info.bassPc : info.rootPc;
      const lens = [
        { len: c.len, label: 'cet accord' },
        { len: 2 * spb, label: '2 mesures' },
        { len: 4 * spb, label: '4 mesures' },
        { len: 8 * spb, label: '8 mesures' },
        { len: n - c.step, label: 'jusqu’à la fin' },
      ].filter((d, i, a) => d.len > 0 && c.step + d.len <= n && a.findIndex((x) => x.len === d.len) === i);
      return h(
        'div',
        { class: 'cl-pedrow' },
        h('span', { title: 'La basse de cet accord reste tenue sous les accords suivants' }, `Pédale de ${SS.harmony.spell(key, pc)} sur`),
        lens.map((d) => h('button', { type: 'button', class: 'chip', onclick: () => { putPedal(g, { step: c.step, len: d.len, semi: (pc - SS.pedalPc(key, { semi: 0 }) + 12) % 12 }); chordsChanged(); render(); } }, d.label))
      );
    }
    function render() {
      const info = chordInfo(key, c);
      const bar = Math.floor(c.step / spb) + 1;
      const bt = Math.floor((c.step % spb) / beat) + 1;
      const same = (x) => x.degree === c.degree && x.type === c.type && (x.acc || 0) === (c.acc || 0);
      menuEl.replaceChildren(
        h('div', { class: 'ctx-head' }, h('b', { class: 'ctx-current' }, `${info.name} · ${info.numeral}`), h('span', { class: 'ctx-desc' }, `mesure ${bar}, temps ${bt} · ${SS.harmony.label(key)}`)),
        h('div', { class: 'cl-sec' }, 'Accord'),
        h(
          'div',
          { class: 'cl-degs' },
          pal.map((x) =>
            h(
              'button',
              { type: 'button', class: `cl-deg role-${x.role.id}${x.borrowed ? ' borrowed' : ''}${same(x) ? ' current' : ''}`, title: `${x.name} · ${x.role.text}`, onclick: () => set({ degree: x.degree, type: x.type, acc: x.acc || 0 }) },
              h('b', {}, x.numeral),
              h('span', {}, x.name)
            )
          )
        ),
        h(
          'label',
          { class: 'cl-type' },
          'Type ',
          h(
            'select',
            { onchange: (e) => set({ type: e.target.value }) },
            SS.CHORDS.map((t) => h('option', { value: t.id, selected: t.id === c.type }, t.label))
          )
        ),
        bassRow(),
        pedalRow(),
        h('div', { class: 'cl-sec' }, 'Durée'),
        h(
          'div',
          { class: 'cl-durs' },
          durs.map((d) => h('button', { type: 'button', class: 'chip' + (c.len === d.len ? ' active' : ''), disabled: c.step + d.len > n, title: c.step + d.len > n ? 'Dépasse la fin de la scène' : '', onclick: () => set({ len: d.len }) }, d.label)),
          h('button', { type: 'button', class: 'chip' + (c.step + c.len === n ? ' active' : ''), onclick: () => set({ len: n - c.step }) }, 'Jusqu’à la fin')
        ),
        h(
          'div',
          { class: 'ctx-foot' },
          h('button', { type: 'button', onclick: () => listenChord(info) }, '▶ Écouter'),
          h(
            'button',
            {
              type: 'button',
              disabled: c.step + c.len >= n,
              title: 'Le même accord juste après',
              onclick: () => {
                const d = SS.gridPut(g, { ...c, step: c.step + c.len, len: Math.min(c.len, n - c.step - c.len) });
                closeChordMenu();
                lanePick = d;
                chordsChanged();
              },
            },
            'Dupliquer'
          ),
          h('button', { type: 'button', class: 'danger', onclick: () => removeChord(c) }, 'Supprimer'),
          h('button', { type: 'button', class: 'ctx-close', onclick: () => closeChordMenu() }, 'Fermer')
        )
      );
    }
    render();
    const r = blk.getBoundingClientRect();
    placeMenu(r.left, r.bottom + 6);
  }

  /** Pose une pédale : elle remplace les pédales qu'elle recouvre (une pédale coupée garde ses bouts). */
  function putPedal(g, ped) {
    const end = ped.step + ped.len;
    const rest = (g.pedals || []).flatMap((x) => {
      if (x === ped) return [];
      const xe = x.step + x.len;
      if (xe <= ped.step || x.step >= end) return [x];
      const out = [];
      if (x.step < ped.step) out.push({ ...x, len: ped.step - x.step });
      if (xe > end) out.push({ ...x, step: end, len: xe - end });
      return out;
    });
    g.pedals = [...rest, ped].sort((a, b) => a.step - b.step);
    return ped;
  }

  /** Panneau d'une pédale : note, durée, écouter, retirer. */
  function openPedalEditor(ped, anchor) {
    const p = app.project();
    const key = SS.sceneKey(p);
    const g = SS.currentScene(p).grid;
    if (!key || !g) return;
    closeChordMenu();
    const n = SS.totalSteps(p);
    const spb = SS.stepsPerBar(p);
    const tonic = SS.pedalPc(key, { semi: 0 });
    menuEl = h('div', { class: 'ctx-menu cl-menu', role: 'dialog', 'aria-label': 'Régler la pédale' });
    const set = (patch) => {
      Object.assign(ped, patch);
      if (patch.len != null || patch.step != null) putPedal(g, ped);
      chordsChanged();
      render();
    };
    function render() {
      const pc = SS.pedalPc(key, ped);
      const nm = SS.harmony.spell(key, pc);
      const covered = g.chords.filter((c) => c.step >= ped.step && c.step < ped.step + ped.len).sort((a, b) => a.step - b.step);
      const lens = [1, 2, 4, 8].map((k) => ({ len: k * spb, label: `${k} mesure${k > 1 ? 's' : ''}` }));
      menuEl.replaceChildren(
        h('div', { class: 'ctx-head' }, h('b', { class: 'ctx-current' }, `Pédale de ${nm}`), h('span', { class: 'ctx-desc' }, `à partir de la mesure ${Math.floor(ped.step / spb) + 1} · ${durLabel(ped.len)}`)),
        h('p', { class: 'cl-note' }, covered.length ? `Accords : ${covered.map((c) => chordInfo(key, c).name).join(' – ')}` : 'Aucun accord sous la pédale.'),
        h(
          'label',
          { class: 'cl-type' },
          'Note ',
          h('select', { onchange: (e) => set({ semi: (+e.target.value - tonic + 12) % 12 }) }, Array.from({ length: 12 }, (_, i) => (tonic + i) % 12).map((x) => h('option', { value: x, selected: x === pc }, SS.harmony.spell(key, x))))
        ),
        h('div', { class: 'cl-sec' }, 'Durée'),
        h(
          'div',
          { class: 'cl-durs' },
          lens.map((d) => h('button', { type: 'button', class: 'chip' + (ped.len === d.len ? ' active' : ''), disabled: ped.step + d.len > n, onclick: () => set({ len: d.len }) }, d.label)),
          h('button', { type: 'button', class: 'chip' + (ped.step + ped.len === n ? ' active' : ''), onclick: () => set({ len: n - ped.step }) }, 'Jusqu’à la fin')
        ),
        h(
          'div',
          { class: 'ctx-foot' },
          h('button', { type: 'button', class: 'danger', onclick: () => { g.pedals = (g.pedals || []).filter((x) => x !== ped); if (!g.pedals.length) delete g.pedals; closeChordMenu(); chordsChanged(); } }, 'Retirer la pédale'),
          h('button', { type: 'button', class: 'ctx-close', onclick: () => closeChordMenu() }, 'Fermer')
        )
      );
    }
    render();
    const r = anchor.getBoundingClientRect();
    placeMenu(r.left, r.bottom + 6);
  }

  /** Bouton « Tonalité » de la barre du haut : la tonalité de la scène affichée. */
  function updateKeyButton() {
    const btn = $('#keyBtn');
    if (!btn) return;
    const p = app.project();
    const k = SS.sceneKey(p);
    $('#keyLabel').textContent = k ? SS.harmony.label(k) : 'Pas de tonalité';
    btn.classList.toggle('on', !!k);
    btn.title = `Tonalité de la scène « ${SS.currentScene(p).name} »`;
  }

  /**
   * Choisir la tonalité de la scène (avant le premier accord, ou depuis le bouton « Tonalité ») :
   * la tonalité en cours, sinon celle proposée d'après les notes. `anchor` : élément sous lequel ouvrir le menu.
   */
  function openKeyPicker(then, anchor) {
    const p = app.project();
    const sc = SS.currentScene(p);
    const H = SS.harmony;
    const cur = H.valid(sc.key) ? sc.key : null;
    const guess = (!cur && H.detect && H.detect(p, sc.id)) || null;
    const k = cur ? { ...cur } : guess ? { ...guess.key } : { tonic: 'C', mode: 'major' };
    closeChordMenu();
    const tonic = h('select', { 'aria-label': 'Tonique' }, H.TONICS.map((t) => h('option', { value: t, selected: t === k.tonic }, H.french ? H.french(t) : t)));
    const mode = h('select', { 'aria-label': 'Mode' }, H.MODES.map((m) => h('option', { value: m.id, selected: m.id === k.mode }, m.label)));
    menuEl = h(
      'div',
      { class: 'ctx-menu cl-menu', role: 'dialog', 'aria-label': 'Tonalité de la scène' },
      h('div', { class: 'ctx-head' }, h('b', { class: 'ctx-current' }, `Tonalité de « ${sc.name} »`)),
      h('p', { class: 'fol-note', 'data-helpify': true }, 'Les accords sont rangés par degré dans la tonalité de la scène.'),
      guess ? h('p', { class: 'fol-note' }, 'Proposée d’après les notes de la scène :') : null,
      h('div', { class: 'cl-keyrow' }, tonic, mode),
      h(
        'div',
        { class: 'ctx-foot' },
        h(
          'button',
          {
            type: 'button',
            class: 'ctx-acc on',
            onclick: () => {
              const key = { tonic: tonic.value, mode: mode.value };
              if (!H.valid(key)) return;
              sc.key = key;
              closeChordMenu();
              updateKeyButton();
              renderAll(); // le piano roll met en évidence les notes de la nouvelle gamme
              app.changed();
              then && then();
            },
          },
          'Choisir'
        ),
        h('button', { type: 'button', class: 'ctx-close', onclick: () => closeChordMenu() }, 'Annuler')
      )
    );
    const r = (anchor || $('#chordLane')).getBoundingClientRect();
    placeMenu(r.left + (anchor ? 0 : 40), r.bottom + 6);
  }

  function buildTrack(track) {
    const p = app.project();
    const n = SS.totalSteps(p);
    const ref = { el: null, cells: [], roll: new Map() };
    refs.set(track.id, ref);

    const loop = SS.isSampler(track) && SS.sampler.modeOf(track) === 'boucle'; // piste Boucle : la forme d'onde du son à la place des cases (js/samplerui.js)
    const amb = SS.isAmbient(track) || loop; // piste générative : pas de notes à écrire, une bande de présence (js/ambientlane.js)
    const isOpen = !amb && app.state.openRolls.has(track.id);
    const autoOpen = openAutos().has(track.id);
    const instr = track.type === 'instrument';
    const head = h(
      'div',
      { class: 'track-head' },
      h('span', {
        class: 'th-grip',
        role: 'button',
        tabindex: 0,
        title: 'Glisser pour déplacer la piste (ou flèches haut / bas)',
        'aria-label': `Déplacer la piste ${track.name}`,
        html: ICONS.grip,
        onpointerdown: (e) => dragTrack(track, e),
        onkeydown: (e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          e.stopPropagation();
          const tracks = app.project().tracks;
          const from = tracks.indexOf(track);
          moveTrack(from, from + (e.key === 'ArrowUp' ? -1 : 1));
          const grip = document.querySelector(`.track[data-id="${track.id}"] .th-grip`);
          if (grip) grip.focus();
        },
      }),
      h('button', {
        type: 'button',
        class: 'th-icon',
        title: 'Sélectionner toutes les notes de la piste (Ctrl+A)',
        'aria-label': `Sélectionner toutes les notes de la piste ${track.name}`,
        html: trackIcon(track),
        onclick: () => selectAll(track),
      }),
      h(
        'div',
        { class: 'th-name', title: 'Double-clic pour renommer', ondblclick: (e) => rename(track, e.currentTarget) },
        h('b', {}, track.name),
        h('small', {}, gmBadge(track), trackSubtitle(track)),
        SS.isAmbient(track) ? ambientChip(track) : SS.isSampler(track) ? samplerChip(track) : instr ? modeToggles(track) : null
      ),
      h(
        'div',
        { class: 'th-ctrls' },
        h('button', { class: 'th-btn th-play', title: 'Écouter', html: ICONS.play, onclick: () => SS.audio.preview(track, previewNotes(track)) }),
        // mode Jouer (js/live.js) : la piste armée reçoit le jeu au clavier et l'enregistrement
        h('button', {
          type: 'button',
          class: 'th-btn box arm' + (SS.live && SS.live.armedId() === track.id ? ' on' : ''),
          title: 'Armer : le clavier joue et enregistre sur cette piste',
          'aria-label': `Armer la piste ${track.name}`,
          'aria-pressed': String(!!(SS.live && SS.live.armedId() === track.id)),
          onclick: () => SS.live.arm(track.id),
        }, '●'),
        h('button', {
          class: 'th-btn box mute' + (track.mute ? ' on' : ''),
          title: 'Muet',
          onclick: (e) => {
            track.mute = !track.mute;
            e.currentTarget.classList.toggle('on', track.mute);
            SS.audio.applyMutes(app.project());
            app.changed();
          },
        }, 'M'),
        h('button', {
          class: 'th-btn box solo' + (track.solo ? ' on' : ''),
          title: 'Solo',
          onclick: (e) => {
            track.solo = !track.solo;
            e.currentTarget.classList.toggle('on', track.solo);
            SS.audio.applyMutes(app.project());
            app.changed();
          },
        }, 'S'),
        h('input', {
          class: 'th-vol',
          type: 'range',
          min: 0,
          max: 1,
          step: 0.01,
          value: track.volume,
          title: 'Volume',
          oninput: (e) => {
            track.volume = parseFloat(e.target.value);
            SS.audio.setTrackGain(track, track.volume);
            app.changed();
          },
        }),
        amb
          ? h('button', { class: 'th-btn th-roll th-void', disabled: true, 'aria-hidden': 'true', tabindex: -1, html: ICONS.keys })
          : instr
          ? h('button', {
              class: 'th-btn th-roll' + (isOpen ? ' open' : ''),
              title: 'Afficher / masquer le piano roll',
              html: ICONS.keys,
              onclick: () => {
                if (isOpen) app.state.openRolls.delete(track.id);
                else app.state.openRolls.add(track.id);
                renderTrack(track);
              },
            })
          : h('button', { class: 'th-btn th-roll', disabled: true, title: 'Piano roll : pas sur une piste de batterie (les pas se règlent dans la grille)', html: ICONS.keys }),
        instr
          ? h('button', {
              class: 'th-btn th-sd',
              title: SS.isAnalog(track) ? `Sound design : façade du ${SS.findAnalog(track.instrument).label}` : 'Sound design',
              html: ICONS.sliders,
              onclick: () => frozenGuard(track) || (SS.isAnalog(track) ? SS.junoPanel.open(track) : SS.isAmbient(track) ? SS.ambientPanel.open(track) : SS.isSampler(track) ? SS.samplerPanel.open(track) : SS.soundDesign.open(track)),
            })
          : h('button', { class: 'th-btn th-sd', disabled: true, title: 'Sound design : pas sur une piste de batterie (le son se choisit avec ⚙)', html: ICONS.sliders }),
        h('button', {
          type: 'button',
          class: 'th-btn th-auto' + (autoOpen || SS.beatAutoUI.shown(p, track).length ? ' open' : '') + (track.auto || SS.beatAutoUI.isOn(p, track) ? ' on' : ''),
          title: 'Automation : cutoff, résonance, vélocité par temps sur toute la chanson ; filtre DJ, volume, envois… pas à pas (propre à la scène)',
          'aria-label': `Automation de la piste ${track.name}`,
          'aria-haspopup': 'menu',
          html: ICONS.auto,
          onclick: (e) =>
            SS.beatAutoUI.openMenu(track, e.currentTarget, app, {
              stepOpen: autoOpen,
              toggleStep: () => {
                if (openAutos().has(track.id)) openAutos().delete(track.id);
                else openAutos().add(track.id);
                renderTrack(track);
              },
              rerender: () => renderTrack(track),
            }),
        }),
        h('button', {
          class: 'th-btn fx-btn' + (SS.fxActive(track) ? ' on' : ''),
          title: 'Effets : chorus, delay, reverb, sidechain, bus partagés',
          onclick: () => SS.fx.open(track),
        }, 'FX'),
        // ❄ figer la piste en audio (js/freeze.js) : l'instrument ne calcule plus rien
        instr && SS.freeze ? SS.freeze.button(track) : null,
        h('button', { class: 'th-btn th-edit', title: 'Modifier la piste', html: ICONS.gear, onclick: () => frozenGuard(track) || app.editTrack(track) }),
        h('button', { class: 'th-btn th-del', title: 'Supprimer la piste', html: ICONS.close, onclick: () => app.deleteTrack(track) })
      )
    );

    // Mode compact : les commandes de la piste (mêmes éléments, mêmes actions) passent dans un menu déroulant.
    const controls = head.querySelector('.th-ctrls');
    const options = h('div', { class: 'th-options', popover: 'auto', role: 'menu', 'aria-label': `Options de la piste ${track.name}` });
    const labels = { 'th-play': 'Écouter', 'th-roll': 'Piano roll', 'th-sd': 'Sound design', 'th-auto': 'Automation', 'fx-btn': 'Effets', 'th-frz': 'Figer en audio', 'th-edit': 'Modifier la piste', 'th-del': 'Supprimer la piste' };
    const groups = [['th-play'], ['th-roll', 'th-sd', 'th-auto', 'fx-btn', 'th-frz'], ['th-edit'], ['th-del']];
    const byClass = {};
    let vol = null;
    for (const control of [...controls.children]) {
      if (control.matches('.mute, .solo')) continue;
      if (control.matches('input')) {
        vol = control;
        continue;
      }
      const name = Object.keys(labels).find((k) => control.classList.contains(k));
      if (!name) continue;
      if (control.classList.contains('fx-btn')) control.replaceChildren(h('span', { class: 'th-option-ico th-option-fx' }, 'FX'));
      else control.innerHTML = `<span class="th-option-ico">${control.innerHTML}</span>`;
      control.append(h('span', { class: 'th-option-label' }, labels[name]));
      control.setAttribute('role', 'menuitem');
      if (name === 'th-del') control.classList.add('danger');
      byClass[name] = control;
    }
    options.append(h('div', { class: 'th-option-title' }, h('span', { class: 'th-option-dot' }), track.name));
    const volRow = () => {
      if (!vol) return [];
      const pct = h('output', { class: 'th-option-pct' }, Math.round(track.volume * 100) + ' %');
      vol.addEventListener('input', () => (pct.textContent = Math.round(vol.value * 100) + ' %'));
      return [h('label', { class: 'th-option-volume' }, h('span', { class: 'th-option-label' }, 'Volume'), vol, pct)];
    };
    // ordre du DOM = celui de la grille du mode normal (Écouter puis Volume) ; le menu remonte le volume (CSS order)
    groups.forEach((g, i) => {
      const items = g.map((k) => byClass[k]).filter(Boolean);
      if (items.length) options.append(h('hr', { class: 'th-option-sep' }), ...items);
      if (i === 0) options.append(...volRow());
      // mode compact : les interrupteurs ARP / ACCORDS passent aussi dans le menu
      if (i === 1 && instr)
        options.append(
          h('button', { type: 'button', role: 'menuitem', class: 'th-btn th-opt-mode', onclick: () => (options.hidePopover(), openArp(track)) },
            h('span', { class: 'th-option-ico th-option-fx' }, 'ARP'), h('span', { class: 'th-option-label' }, 'Arp One…')),
          // append() écrirait « null » : rien quand l'arpège est éteint
          ...(SS.arpOn(track)
            ? [h('button', { type: 'button', role: 'menuitem', class: 'th-btn th-opt-mode', onclick: () => setArp(track, false) },
                h('span', { class: 'th-option-ico th-option-fx' }, 'ARP'), h('span', { class: 'th-option-label' }, 'Éteindre l’arpégiateur'))]
            : []),
          h('button', { type: 'button', role: 'menuitemcheckbox', 'aria-checked': String(SS.follows(track)), class: 'th-btn th-opt-mode', onclick: () => setTrackFollow(track, !SS.follows(track)) },
            h('span', { class: 'th-option-ico th-option-fx' }, 'ACC'), h('span', { class: 'th-option-label' }, SS.follows(track) ? 'Ne plus suivre les accords' : 'Jouer la piste Accords'))
        );
    });
    const more = h('button', {
      type: 'button', class: 'th-btn th-more', title: 'Commandes de la piste',
      'aria-label': `Commandes de la piste ${track.name}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false',
      html: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" class="fill"/><circle cx="12" cy="12" r="1.8" class="fill"/><circle cx="19" cy="12" r="1.8" class="fill"/></svg>',
    });
    more.addEventListener('click', () => {
      if (options.matches(':popover-open')) return options.hidePopover();
      options.showPopover();
      const anchor = more.getBoundingClientRect();
      const menu = options.getBoundingClientRect();
      const left = Math.max(8, Math.min(anchor.left, window.innerWidth - menu.width - 8));
      const below = anchor.bottom + 4;
      const top = below + menu.height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - menu.height - 4);
      options.style.left = `${left}px`;
      options.style.top = `${top}px`;
    });
    options.addEventListener('click', (event) => {
      if (event.target.closest('button:not(:disabled)') && options.matches(':popover-open')) options.hidePopover();
    });
    options.addEventListener('toggle', (event) => more.setAttribute('aria-expanded', String(event.newState === 'open')));
    controls.append(more, options);

    const grid = h('div', { class: 'grid track-grid' + (track.type === 'instrument' ? ' inst-grid' : '') + (n > LONG_GRID * SS.stepsPerBar(p) ? ' long' : '') });
    // cases regroupées par paquets de CHUNK_BARS mesures (voir chunkCols) : dans une longue scène, le navigateur
    // saute les paquets hors de l'écran (content-visibility), au lieu de redessiner des milliers de cases à chaque pas
    const spb = SS.stepsPerBar(p);
    let chunk = null;
    for (let s = 0; s < n; s++) {
      if (s % (CHUNK_BARS * spb) === 0) {
        const bars = Math.min(CHUNK_BARS, Math.ceil((n - s) / spb));
        chunk = h('div', { class: 'cell-chunk', style: chunkCols(s === 0, bars) });
        grid.append(chunk);
      }
      const c = h('div', { class: cellClass(p, s, 'cell'), 'data-step': s }, h('div', { class: 'fill' }));
      ref.cells.push(c);
      chunk.append(c);
    }
    grid._cells = ref.cells;
    // poignée de fin de boucle : on la glisse pour changer la longueur de la piste
    ref.lenHandle = h('div', {
      class: 'len-handle',
      title: 'Glisser pour changer la longueur de la piste',
      onpointerdown: (e) => dragLength(track, e),
    });
    grid.append(ref.lenHandle);
    grid.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest('.cell');
      if (!cell || e.button !== 0) return; // le clic droit est réservé au menu d'accord
      e.preventDefault();
      const s = +cell.dataset.step;
      if (s >= SS.trackLen(app.project(), track)) return; // au-delà de la boucle de la piste
      if (frozenGuard(track)) return;
      if (SS.followsGhost(track)) return followLocked(track);
      cursor = { trackId: track.id, step: s };
      if (e.shiftKey || e.ctrlKey || e.metaKey) return marquee(track, 'line', cell, e);
      const edge = noteEdgeAt(track, cell, e.clientX);
      if (edge) return resizeNote(track, edge, e);
      const top = velEdgeAt(track, cell, e.clientY);
      if (top) return dragVelocity(track, cell, top, e);
      if (grabSelected(track, cell, e)) return;
      if (selectMode) return marquee(track, 'line', cell, e);
      if (track.type === 'drum') return drumGesture(track, s, e);
      noteGesture(track, s, null, e);
    });
    hoverResize(track, grid, '.cell');

    grid.addEventListener('contextmenu', (e) => {
      const cell = e.target.closest('.cell');
      if (cell) chordMenuFromEvent(track, +cell.dataset.step, e);
    });

    const selected = sel && sel.track === track;
    const armed = SS.live && SS.live.armedId() === track.id;
    const el = h('div', { class: 'track' + (selected ? ' selected' : '') + (armed ? ' armed' : '') + (SS.sceneMuted && SS.sceneMuted(p, track) ? ' scene-muted' : ''), style: `--c:${track.color}`, 'data-id': track.id }, h('div', { class: 'track-row' }, head, grid));
    if (autoOpen) el.append(buildAutoLane(track, ref));
    if (track.type === 'instrument' && isOpen) el.append(buildRoll(track, ref));
    // automation par temps (js/beatautoui.js) : sous les notes, seulement si elle est active
    const ba = SS.beatAutoUI.panel(track, app, () => renderTrack(track));
    if (ba) el.append(ba);
    ref.el = el;
    if (SS.freeze && instr) {
      SS.freeze.decorate(el, track); // piste figée : bouton ❄ et forme d'onde de la scène
      SS.freeze.wave(track, grid);
    }
    // piste générative : la présence dans la scène, les accords suivis et les notes jouées, à la place des cases
    if (amb && !(SS.freeze && SS.freeze.isOn(track))) (loop ? SS.samplerLane : SS.ambientLane).build(track, grid, app);
    SS.audio.setTrackGain(track, track.volume);
    paint(track);
    return el;
  }

  /* ---------- Automation (track.auto) : une ligne sous la piste ---------- */

  const openAutos = () => (app.state.openAutos = app.state.openAutos || new Set());
  const autoParams = new Map(); // piste -> réglage affiché dans sa ligne d'automation
  const AUTO_LANE_H = 100;

  function buildAutoLane(track, ref) {
    const p = app.project();
    const n = SS.totalSteps(p);
    // réglage affiché : le dernier choisi, sinon le premier qui a une courbe, sinon le filtre
    const offered = () => SS.autoParamsFor(track);
    if (!autoParams.has(track.id) || !offered().some((x) => x.id === autoParams.get(track.id)))
      autoParams.set(track.id, (offered().find((x) => track.auto && track.auto[x.id]) || SS.AUTO_PARAMS[0]).id);
    const P = () => SS.autoParam(autoParams.get(track.id));
    const lane = () => track.auto && track.auto[P().id];

    const param = h('select', { class: 'auto-param', 'aria-label': 'Réglage automatisé' });
    const opt = (x) => h('option', { value: x.id }, x.label + (track.auto && track.auto[x.id] ? ' ●' : ''));
    // trois groupes : la tranche de la piste (tout instrument), le son lui-même (lu au début de chaque note) et
    // les contrôleurs MIDI (pédale de sustain, modulation, pitch bend : pistes instrument)
    const fillParams = () => {
      const list = offered();
      const groups = [
        ['Tranche de la piste', list.filter((x) => !x.voice && !x.midi)],
        ['Son, à chaque note', list.filter((x) => x.voice)],
        ['Contrôleurs MIDI', list.filter((x) => x.midi)],
      ].filter(([, xs]) => xs.length);
      if (groups.length < 2) return param.replaceChildren(...list.map(opt));
      const og = (label, xs) => {
        const g = document.createElement('optgroup');
        g.label = label;
        g.append(...xs.map(opt));
        return g;
      };
      param.replaceChildren(...groups.map(([label, xs]) => og(label, xs)));
    };
    const shapes = h('select', { class: 'auto-shape', 'aria-label': 'Forme toute prête', title: 'Remplace la courbe par une forme sur toute la longueur de l\'automation' });
    const fillShapes = () =>
      shapes.replaceChildren(h('option', { value: '' }, 'Forme…'), ...(SS.AUTO_SHAPES[P().id] || []).map((x) => h('option', { value: x.id }, x.label)));
    const readout = h('output', { class: 'auto-val' });
    // longueur de l'automation : la boucle de la piste, ou une longueur à elle (temps, mesures), propre à la scène
    const lenSel = h('select', { class: 'auto-len', 'aria-label': 'Longueur de l\'automation', title: 'Longueur de l\'automation : les courbes bouclent sur cette durée, indépendamment des notes (propre à la scène)' });
    const fillLens = () => {
      const pp = app.project();
      const n = SS.totalSteps(pp), bar = SS.stepsPerBar(pp), beat = SS.stepsPerBeat(pp);
      const choices = [];
      const add = (v, label) => v >= 1 && v <= n && !choices.some((c) => c[0] === v) && choices.push([v, label]);
      add(beat, '1 temps');
      add(beat * 2, '2 temps');
      for (let b = 1; b * bar <= n; b *= 2) add(b * bar, b === 1 ? '1 mesure' : `${b} mesures`);
      add(n, `${n / bar} mesures`.replace(/^1 mesures$/, '1 mesure'));
      if (track.autoLen && !choices.some((c) => c[0] === track.autoLen) && track.autoLen <= n) add(track.autoLen, `${track.autoLen} pas`);
      choices.sort((a, b) => a[0] - b[0]);
      lenSel.replaceChildren(
        h('option', { value: '' }, `Comme la piste (${SS.trackLen(pp, track)} pas)`),
        ...choices.map(([v, label]) => h('option', { value: String(v) }, `${label} (${v} pas)`))
      );
      lenSel.value = track.autoLen ? String(Math.min(track.autoLen, n)) : '';
    };
    const clear = h('button', { type: 'button', class: 'auto-clear', title: 'Effacer la courbe de ce réglage dans la scène' }, 'Effacer');
    const clearAll = h('button', { type: 'button', class: 'auto-clear-all', title: 'Supprimer toutes les courbes d\'automation de cette piste dans la scène (Ctrl+Z pour revenir)' }, 'Tout effacer');
    const head = h(
      'div',
      { class: 'auto-head' },
      h('div', { class: 'auto-line' }, h('span', { class: 'auto-title', html: ICONS.auto }), param, shapes,
        h('button', { type: 'button', class: 'auto-x', title: 'Masquer cette ligne (les courbes sont gardées et continuent de jouer)', 'aria-label': `Masquer l'automation par pas de ${track.name}`, onclick: () => {
          openAutos().delete(track.id);
          renderTrack(track);
        } }, '×')),
      h('div', { class: 'auto-line' }, h('span', { class: 'auto-len-label' }, 'Longueur'), lenSel),
      h('div', { class: 'auto-line' }, readout, clear, clearAll)
    );
    const grid = h('div', { class: 'grid auto-grid', title: 'Glisser pour dessiner la courbe · clic droit (ou Alt) : effacer des points' });
    ref.autoCells = [];
    for (let s = 0; s < n; s++) {
      const c = h('div', { class: cellClass(p, s, 'acell'), 'data-step': s }, h('div', { class: 'abar' }));
      ref.autoCells.push(c);
      grid.append(c);
    }

    const show = (v) => (readout.textContent = v === null ? `${P().label} : ${SS.autoFormat(P().id, P().def)} (sans courbe)` : `${P().label} : ${SS.autoFormat(P().id, v)}`);
    function paintAuto() {
      const x = P();
      const l = lane();
      const len = SS.autoLen(app.project(), track);
      const span = x.max - x.min;
      const zero = (0 - x.min) / span; // ligne de base (0 en bas, ou au milieu pour le filtre)
      ref.autoCells.forEach((c, s) => {
        const v = s < len ? SS.autoValue(l, s, len, !!x.toggle) : null;
        const bar = c.firstChild;
        c.classList.toggle('beyond', s >= len);
        c.classList.toggle('pt', !!(l && l[s] !== undefined && s < len));
        c.classList.toggle('empty', v === null);
        const u = ((v ?? x.def) - x.min) / span;
        const lo = Math.min(u, zero), hi = Math.max(u, zero);
        bar.style.bottom = lo * 100 + '%';
        bar.style.height = Math.max(hi - lo, 0.02) * 100 + '%';
        bar.classList.toggle('neg', (v ?? x.def) < 0);
        c.title = s < len ? `Pas ${s + 1} · ${SS.autoFormat(x.id, v ?? x.def)}` + (v === null ? ' (sans courbe)' : '') : '';
      });
      grid.style.setProperty('--zero', zero * 100 + '%');
      grid.classList.toggle('bipolar', x.min < 0);
      clear.disabled = !l;
      clearAll.disabled = !track.auto || !Object.keys(track.auto).length;
      show(SS.autoValue(l, 0, len, !!x.toggle));
    }
    const changedAuto = () => {
      fillParams();
      param.value = P().id;
      ref.el.querySelector('.th-auto')?.classList.toggle('on', !!track.auto);
      paintAuto();
    };

    param.addEventListener('change', () => {
      autoParams.set(track.id, param.value);
      fillShapes();
      paintAuto();
    });
    shapes.addEventListener('change', () => {
      if (!shapes.value) return;
      SS.applyAutoShape(track, P().id, shapes.value, SS.autoLen(app.project(), track), SS.stepsPerBeat(app.project()), SS.stepsPerBar(app.project()));
      shapes.value = '';
      changedAuto();
      app.changed();
    });
    clear.addEventListener('click', () => {
      if (track.auto) delete track.auto[P().id];
      SS.cleanAuto(track);
      changedAuto();
      app.changed();
    });
    lenSel.addEventListener('change', () => {
      if (lenSel.value) track.autoLen = +lenSel.value;
      else delete track.autoLen;
      paintAuto();
      app.changed();
    });
    clearAll.addEventListener('click', () => {
      delete track.auto;
      changedAuto();
      app.changed();
    });

    // dessin : la hauteur dans la case donne la valeur ; un geste rapide remplit les pas sautés
    const valueAt = (cell, y) => {
      const r = cell.getBoundingClientRect();
      const u = Math.max(0, Math.min(1, 1 - (y - r.top) / r.height));
      const x = P();
      let v = x.min + u * (x.max - x.min);
      if (x.min < 0 && Math.abs(v) < 0.04) v = 0; // le filtre s'accroche sur « ouvert »
      return v;
    };
    const cellAt = (cx) => {
      const gr = grid.getBoundingClientRect();
      const el = document.elementFromPoint(cx, gr.top + gr.height / 2);
      return el && el.closest('.acell');
    };
    grid.addEventListener('contextmenu', (e) => e.preventDefault());
    grid.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest('.acell');
      if (!cell) return;
      e.preventDefault();
      const erase = e.button === 2 || e.altKey;
      if (e.button !== 0 && !erase) return;
      const len = SS.autoLen(app.project(), track);
      let last = null;
      const apply = (c, y) => {
        if (!c) return;
        const s = +c.dataset.step;
        if (s >= len) return;
        const v = erase ? null : valueAt(c, y);
        if (last === null || last.s === s) SS.setAutoPoint(track, P().id, s, v);
        else {
          // pas sautés entre le point précédent et celui-ci : droite entre les deux
          const dir = Math.sign(s - last.s);
          for (let k = last.s + dir; k !== s + dir; k += dir)
            SS.setAutoPoint(track, P().id, k, erase ? null : last.v + ((v - last.v) * (k - last.s)) / (s - last.s));
        }
        last = { s, v };
        paintAuto();
        if (v !== null) show(v);
      };
      apply(cell, e.clientY);
      grid.setPointerCapture(e.pointerId);
      const move = (ev) => apply(cellAt(ev.clientX), ev.clientY);
      const up = () => {
        grid.removeEventListener('pointermove', move);
        grid.removeEventListener('pointerup', up);
        grid.removeEventListener('pointercancel', up);
        changedAuto();
        app.changed();
      };
      grid.addEventListener('pointermove', move);
      grid.addEventListener('pointerup', up);
      grid.addEventListener('pointercancel', up);
    });
    grid.addEventListener('pointermove', (e) => {
      if (e.buttons) return;
      const c = e.target.closest('.acell');
      if (c && !c.classList.contains('beyond')) show(SS.autoValue(lane(), +c.dataset.step, SS.autoLen(app.project(), track), !!P().toggle));
    });

    fillParams();
    param.value = P().id;
    fillShapes();
    fillLens();
    paintAuto();
    return h('div', { class: 'auto-lane', style: `--auto-h:${AUTO_LANE_H}px` }, head, grid);
  }

  function previewNotes(track) {
    if (track.type === 'drum') return null;
    const root = track.lastRoot ?? (track.octave + 1) * 12;
    if (SS.follows(track)) {
      const b = SS.followBlocks(app.project(), track)[0];
      if (b) return b.notes;
    }
    return SS.arpOn(track) ? SS.chordNotes(root, track.chord) : root;
  }

  function rename(track, box) {
    const input = h('input', { type: 'text', value: track.name });
    box.replaceChildren(input);
    input.focus();
    input.select();
    const done = (commit) => {
      if (commit && input.value.trim()) {
        track.name = input.value.trim();
        app.changed();
      }
      renderTrack(track);
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') done(true);
      if (e.key === 'Escape') done(false);
    });
    input.addEventListener('blur', () => done(true), { once: true });
  }

  /* ---------- Piano roll ---------- */

  function buildRoll(track, ref) {
    const p = app.project();
    const n = SS.totalSteps(p);
    // toute la tessiture est construite ; on en voit ROLL_VIEW lignes, avec défilement vertical
    const low = ROLL_LOW;
    const high = ROLL_HIGH;
    const rangeLabel = h('b', { class: 'roll-range' });
    const zoomLabel = h('b', { class: 'roll-vzoom-l' });

    const sel = (options, value, onchange) =>
      h(
        'select',
        { onchange: (e) => onchange(e.target.value) },
        options.map((o) => h('option', { value: o.id, selected: String(o.id) === String(value) }, o.label))
      );

    const tools = h(
      'div',
      { class: 'roll-tools' },
      // petite croix, à gauche du bandeau : ferme le piano roll
      h(
        'button',
        {
          type: 'button',
          class: 'roll-close',
          title: 'Fermer le piano roll (le bouton clavier de la piste le rouvre)',
          'aria-label': 'Fermer le piano roll',
          onclick: () => {
            app.state.openRolls.delete(track.id);
            renderTrack(track);
          },
        },
        h('span', { html: ICONS.close })
      ),
      h(
        'label',
        {},
        'Octave',
        h('button', { type: 'button', onclick: () => scroller.octave(-1), title: 'Une octave plus bas' }, '−'),
        rangeLabel,
        h('button', { type: 'button', onclick: () => scroller.octave(1), title: 'Une octave plus haut' }, '+')
      ),
      h(
        'span',
        { class: 'roll-grid', title: 'Grille : longueur d’une note posée et calage, selon le zoom horizontal. Zoome pour une grille plus fine.' },
        'Grille ',
        h('b', { class: 'roll-grid-l' }, gridLabel(gridUnit()))
      ),
      h(
        'label',
        { class: 'roll-vzoom', title: 'Hauteur des notes · Alt+molette sur le piano roll' },
        'Hauteur',
        h('button', { type: 'button', class: 'roll-vzoom-out', onclick: () => scroller.zoom(-1), title: 'Notes moins hautes (plus de notes visibles)' }, '−'),
        zoomLabel,
        h('button', { type: 'button', class: 'roll-vzoom-in', onclick: () => scroller.zoom(1), title: 'Notes plus hautes' }, '+')
      ),
      SS.arpOn(track)
        ? [
            // même catalogue de motifs que la fenêtre de l'arpégiateur (mêmes noms, mêmes catégories)
            (() => {
              const cur = SS.motifOf(track.arp);
              return h(
                'label',
                {},
                'Motif',
                h(
                  'select',
                  {
                    onchange: (e) => {
                      const m = SS.MOTIFS.find((x) => x.id === e.target.value);
                      if (!m) return;
                      track.arp = SS.Arp.normalize({ ...track.arp, ...SS.motifPatch(track.arp, m) });
                      app.changed();
                    },
                  },
                  cur ? null : h('option', { value: '', selected: true, disabled: true }, 'Motif personnalisé'),
                  SS.MOTIF_CATS.map((c) =>
                    h('optgroup', { label: c.label }, SS.MOTIFS.filter((m) => m.cat === c.id).map((m) => h('option', { value: m.id, selected: !!cur && cur.id === m.id }, m.name)))
                  )
                )
              );
            })(),
            h('label', {}, 'Vitesse', sel(SS.Arp.RATES, SS.Arp.RATES.find((r) => Math.abs(r.id - track.arp.rate) < 1e-6)?.id ?? track.arp.rate, (v) => ((track.arp = SS.Arp.normalize({ ...track.arp, rate: parseFloat(v), preset: '' })), app.changed()))),
            h(
              'label',
              {},
              'Octaves',
              sel([1, 2, 3, 4].map((o) => ({ id: o, label: String(o) })), track.arp.octaves, (v) => ((track.arp = SS.Arp.normalize({ ...track.arp, octaves: +v, preset: '' })), app.changed()))
            ),
          ]
        : null,
      (() => {
        const hint = SS.followsGhost(track)
          ? 'Cette piste joue la piste Accords de la scène (bouton ACCORDS) : ses notes ne se dessinent pas ici. Clic droit sur ACCORDS : réglages, ou « Convertir en notes ».'
          : SS.follows(track)
          ? 'Accords rythmés : les notes posées ici donnent le rythme, la piste Accords donne les hauteurs.'
          : 'Cliquer pour poser une note (plusieurs notes au même pas font un accord), glisser vers la droite pour l’allonger. Maj+glisser : sélectionner.';
        // l'aide est dans le « ? » ; une piste qui joue les Accords le dit aussi en clair
        return h('span', { class: 'roll-hint' }, SS.followsGhost(track) ? 'Joue la piste Accords' : null, SS.helpTip(hint, 'Notes'));
      })(),
      h(
        'button',
        {
          type: 'button',
          title: 'Effacer toutes les notes',
          onclick: () => {
            if (!track.events.length || confirm('Effacer toutes les notes de cette piste ?')) {
              track.events = [];
              paint(track);
              app.changed();
            }
          },
        },
        'Effacer'
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'roll-sd',
          title: SS.isAnalog(track) ? `Sound design : façade du ${SS.findAnalog(track.instrument).label}` : 'Sound design : oscillateur, filtre, enveloppe',
          onclick: () => (SS.isAnalog(track) ? SS.junoPanel.open(track) : SS.isAmbient(track) ? SS.ambientPanel.open(track) : SS.isSampler(track) ? SS.samplerPanel.open(track) : SS.soundDesign.open(track)),
        },
        h('span', { html: ICONS.sliders }),
        'Sound design'
      )
    );

    const inner = h('div', { class: 'roll-inner' });
    const thumb = h('div', { class: 'roll-vthumb', title: 'Glisser pour faire défiler les notes' });
    const bar = h('div', { class: 'roll-vbar', style: `height:${ROLL_VIEW_PX}px` }, thumb);
    const view = h(
      'div',
      { class: 'roll-view', style: `height:${ROLL_VIEW_PX}px` },
      h('div', { class: 'roll-side' }, bar),
      inner,
      (ref.rollHead = h('div', { class: 'roll-playhead', style: 'display:none', 'aria-hidden': 'true' }))
    );
    // bande des mesures : clic = sélectionner la mesure, glisser = plusieurs mesures
    const spb = SS.stepsPerBar(p);
    const barGrid = h('div', { class: 'grid' });
    ref.bars = [];
    for (let s = 0; s < n; s++) {
      const c = h('div', { class: cellClass(p, s, 'bcell'), 'data-step': s }, s % spb === 0 ? String(s / spb + 1) : '');
      ref.bars.push(c);
      barGrid.append(c);
    }
    let hoverBar = -1;
    const markBar = (b) => {
      if (b === hoverBar) return;
      hoverBar = b;
      ref.bars.forEach((c, s) => c.classList.toggle('hover', Math.floor(s / spb) === b));
    };
    barGrid.addEventListener('pointermove', (e) => {
      const c = e.target.closest('.bcell');
      markBar(c ? Math.floor(+c.dataset.step / spb) : -1);
    });
    barGrid.addEventListener('pointerleave', () => markBar(-1));
    barGrid.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.bcell');
      if (!c || e.button !== 0) return;
      e.preventDefault();
      barGesture(track, c, e);
    });
    const barRow = h(
      'div',
      { class: 'roll-row roll-bars', title: 'Cliquer : sélectionner la mesure · glisser : plusieurs mesures · Maj+clic : jusqu’à cette mesure · Ctrl+clic : ajouter' },
      h('div', { class: 'roll-key' }, h('small', {}, 'Mesures')),
      barGrid
    );
    // palette d'accords et gamme : elles suivent la tonalité de la scène (applyRollKey, sans reconstruire)
    ref.paletteBox = h('div', { class: 'roll-palette-box' });
    ref.rollRows = new Map();
    const roll = h('div', { class: 'roll' }, tools, ref.paletteBox, barRow, view);
    const scroller = makeRollScroller(track, view, inner, bar, thumb, rangeLabel, zoomLabel);
    // touche du clavier en face du pointeur : elle s'allume pour repérer la note survolée
    const keySpans = {};
    let litKey = null;
    const lightKey = (span) => {
      if (span === litKey) return;
      if (litKey) litKey.classList.remove('lit');
      litKey = span;
      if (span) span.classList.add('lit');
    };
    view.addEventListener('pointermove', (e) => {
      const c = e.target.closest('[data-midi]');
      lightKey(c ? keySpans[+c.dataset.midi] : null);
    });
    view.addEventListener('pointerleave', () => lightKey(null));
    for (let midi = high; midi >= low; midi--) {
      const black = SS.isBlackKey(midi);
      const isC = midi % 12 === 0;
      const cells = [];
      const grid = h('div', { class: 'grid' });
      for (let s = 0; s < n; s++) {
        const c = h('div', { class: cellClass(p, s, 'rcell'), 'data-step': s, 'data-midi': midi });
        cells.push(c);
        grid.append(c);
      }
      ref.roll.set(midi, cells);
      grid.addEventListener('contextmenu', (e) => {
        const cell = e.target.closest('.rcell');
        if (cell) chordMenuFromEvent(track, +cell.dataset.step, e);
      });
      grid.addEventListener('pointerdown', (e) => {
        const cell = e.target.closest('.rcell');
        if (!cell || e.button !== 0) return;
        e.preventDefault();
        if (+cell.dataset.step >= SS.trackLen(app.project(), track)) return;
        if (frozenGuard(track)) return;
        if (SS.followsGhost(track)) return followLocked(track);
        cursor = { trackId: track.id, step: +cell.dataset.step };
        if (e.shiftKey || e.ctrlKey || e.metaKey) return marquee(track, 'roll', cell, e);
        const edge = noteEdgeAt(track, cell, e.clientX);
        if (edge) return resizeNote(track, edge, e);
        const top = velEdgeAt(track, cell, e.clientY);
        if (top) return dragVelocity(track, cell, top, e);
        if (grabSelected(track, cell, e)) return;
        if (selectMode) return marquee(track, 'roll', cell, e);
        noteGesture(track, +cell.dataset.step, +cell.dataset.midi, e);
      });
      hoverResize(track, grid, '.rcell');
      const row = h(
        'div',
        { class: 'roll-row' + (black ? ' black' : '') + (isC ? ' c' : '') },
        h(
          'div',
          { class: 'roll-key' },
          (keySpans[midi] = h(
            'span',
            {
              'data-key': midi,
              // .edge : touche blanche dont la voisine du dessous est blanche aussi (si/do, mi/fa)
              class: (black ? 'black' : '') + (isC ? ' c' : '') + (midi % 12 === 0 || midi % 12 === 5 ? ' edge' : ''),
              // clic : écouter la note ; glisser : faire défiler le piano roll
              onpointerdown: (e) =>
                scroller.dragFrom(e, () => SS.audio.preview(track, midi)),
            },
            isC || !black ? SS.noteNameFr(midi) : ''
          ))
        ),
        grid
      );
      ref.rollRows.set(midi, row);
      inner.append(row);
    }
    applyRollKey(track, ref);
    scroller.init();
    return roll;
  }

  /** Tonalité de la scène dans le piano roll : notes de la gamme mises en évidence, tonique marquée, palette d'accords. */
  function applyRollKey(track, ref) {
    if (!ref.rollRows) return;
    const key = SS.sceneKey(app.project());
    const scalePcs = key ? SS.harmony.scale(key).map((d) => d.pc) : null;
    ref.rollRows.forEach((row, midi) => {
      const pc = midi % 12;
      const inKey = !!scalePcs && scalePcs.includes(pc);
      row.classList.toggle('in-key', inKey);
      row.classList.toggle('out-key', !!scalePcs && !inKey);
      row.classList.toggle('tonic', !!scalePcs && pc === scalePcs[0]);
      if (inKey) row.title = `${SS.harmony.spell(key, midi)} : degré ${scalePcs.indexOf(pc) + 1} de ${SS.harmony.label(key)}`;
      else row.removeAttribute('title');
    });
    const pal = buildPalette(track);
    ref.paletteBox.replaceChildren(...(pal ? [pal] : []));
  }

  /* ---------- Longueur de boucle propre à chaque piste ---------- */

  function applyLen(track, ref) {
    const p = app.project();
    const len = SS.trackLen(p, track);
    const total = SS.totalSteps(p);
    ref.cells.forEach((c, s) => c.classList.toggle('beyond', s >= len));
    ref.roll.forEach((cells) => cells.forEach((c, s) => c.classList.toggle('beyond', s >= len)));
    if (ref.lenHandle) {
      const last = ref.cells[len - 1];
      ref.lenHandle.classList.toggle('custom', len < total);
      // positionnée juste après la dernière case de la boucle (une fois la grille dans la page)
      requestAnimationFrame(() => {
        // position lue à l'écran : les cases sont dans des paquets (cell-chunk), pas directement dans la grille
        if (last && last.isConnected) ref.lenHandle.style.left = last.getBoundingClientRect().right - ref.lenHandle.parentElement.getBoundingClientRect().left + 1 + 'px';
      });
    }
  }

  function setTrackLength(track, len) {
    const total = SS.totalSteps(app.project());
    if (len >= total) delete track.length;
    else track.length = Math.max(1, len);
  }

  /** Glisser la poignée de fin de boucle d'une piste. */
  function dragLength(track, e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const ref = refs.get(track.id);
    ref.lenHandle.classList.add('drag');
    const move = (ev) => {
      // la case sous le pointeur devient la dernière de la boucle
      const cell = ref.cells.reduce((best, c) => {
        const r = c.getBoundingClientRect();
        const d = Math.abs(ev.clientX - (r.left + r.width / 2));
        return !best || d < best.d ? { c, d, right: ev.clientX > r.left + r.width / 2 } : best;
      }, null);
      if (!cell) return;
      const s = +cell.c.dataset.step;
      setTrackLength(track, s + 1);
      applyLen(track, ref);
      ref.lenHandle.dataset.len = lenLabel(track) || 'projet';
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      ref.lenHandle.classList.remove('drag');
      renderTrack(track);
      app.changed();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  }

  /* ---------- Réorganiser les pistes (poignée à gauche) ---------- */

  function moveTrack(from, to) {
    const tracks = app.project().tracks;
    if (to < 0 || to >= tracks.length || to === from) return;
    const [t] = tracks.splice(from, 1);
    tracks.splice(to, 0, t);
    renderAll();
    app.changed();
  }

  /** Glisser une piste par sa poignée : la piste suit la souris, un trait indique où elle sera déposée. */
  function dragTrack(track, e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const container = $('#tracks');
    const workspace = $('#workspace');
    const els = [...container.querySelectorAll(':scope > .track')];
    const el = els.find((x) => x.dataset.id === track.id);
    const from = els.indexOf(el);
    if (!el || els.length < 2) return;
    const others = els.filter((x) => x !== el);
    const marker = h('div', { class: 'track-drop' });
    container.append(marker);
    el.classList.add('dragging');
    const y0 = e.clientY;
    const scroll0 = workspace.scrollTop;
    let to = from;
    let lastY = e.clientY;
    let autoScroll = 0;

    const update = () => {
      const dy = lastY - y0 + (workspace.scrollTop - scroll0);
      el.style.transform = `translateY(${dy}px)`;
      // position d'insertion : nombre d'autres pistes dont le milieu est au-dessus du pointeur
      to = others.filter((o) => {
        const r = o.getBoundingClientRect();
        return r.top + r.height / 2 < lastY;
      }).length;
      const cRect = container.getBoundingClientRect();
      const y = to < others.length ? others[to].getBoundingClientRect().top : others[others.length - 1].getBoundingClientRect().bottom;
      marker.style.top = y - cRect.top - 2 + 'px';
      marker.classList.toggle('same', to === from);
    };
    // défilement automatique près des bords
    const tick = () => {
      if (!autoScroll) return;
      workspace.scrollTop += autoScroll;
      update();
      requestAnimationFrame(tick);
    };
    const move = (ev) => {
      lastY = ev.clientY;
      const r = workspace.getBoundingClientRect();
      const was = autoScroll;
      autoScroll = ev.clientY < r.top + 40 ? -8 : ev.clientY > r.bottom - 40 ? 8 : 0;
      if (autoScroll && !was) requestAnimationFrame(tick);
      update();
    };
    const up = () => {
      autoScroll = 0;
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      marker.remove();
      el.classList.remove('dragging');
      el.style.transform = '';
      if (to !== from) moveTrack(from, to);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    update();
  }

  /* ---------- Défilement vertical du piano roll ---------- */
  const ROLL_LOW = 24; // C1
  const ROLL_HIGH = 108; // C8
  const ROLL_VIEW = 25; // lignes visibles à la hauteur par défaut (2 octaves)
  const ROLL_ROW_DEF = 16; // = --roll-h par défaut
  const ROLL_VIEW_PX = ROLL_VIEW * ROLL_ROW_DEF; // hauteur fixe de la zone de notes
  // zoom vertical : hauteur d'une ligne de note, bornée (en dessous de 8 px, on ne vise plus)
  const ROLL_ROW_STEPS = [8, 10, 12, 14, 16, 20, 24, 28, 32];
  let rollRowH = ROLL_ROW_DEF;
  try {
    const v = parseInt(localStorage.getItem('stepseq.rollRowH'), 10);
    if (ROLL_ROW_STEPS.includes(v)) rollRowH = v;
  } catch {
    /* stockage indisponible : hauteur par défaut */
  }
  const rollRows = () => Math.floor(ROLL_VIEW_PX / rollRowH); // lignes entièrement visibles

  /**
   * Le piano roll ne peut pas être un conteneur défilant natif : il casserait l'alignement
   * horizontal (en-têtes collants) avec le reste des pistes. On décale donc son contenu
   * (translateY) et on dessine notre propre barre de défilement, pilotée par la molette,
   * par le glisser du clavier, le bouton du milieu ou la barre elle-même.
   */
  function makeRollScroller(track, view, inner, bar, thumb, rangeLabel, zoomLabel) {
    const viewH = ROLL_VIEW_PX;
    let rowH, total, maxOff, thumbH;
    let off = 0;

    function metrics() {
      rowH = rollRowH;
      total = (ROLL_HIGH - ROLL_LOW + 1) * rowH;
      maxOff = Math.max(0, total - viewH);
      thumbH = Math.max(28, Math.round((viewH / total) * viewH));
      thumb.style.height = thumbH + 'px';
      view.style.setProperty('--roll-h', rowH + 'px');
      // lignes serrées : seuls les do gardent leur nom
      view.classList.toggle('tight', rowH < 12);
      if (zoomLabel) zoomLabel.textContent = Math.round((rowH / ROLL_ROW_DEF) * 100) + ' %';
    }
    metrics();

    function set(v) {
      off = Math.max(0, Math.min(maxOff, v));
      inner.style.transform = `translateY(${-off}px)`;
      thumb.style.top = (maxOff ? Math.round((off / maxOff) * (viewH - thumbH)) : 0) + 'px';
      const top = ROLL_HIGH - Math.round(off / rowH);
      const bottom = Math.max(ROLL_LOW, top - rollRows() + 1);
      rangeLabel.textContent = `${SS.noteNameFr(bottom)} – ${SS.noteNameFr(top)}`;
      track.rollTop = top;
      // l'octave « de travail » (note posée par défaut sur la ligne compacte) suit la vue
      track.octave = Math.max(0, Math.min(7, Math.ceil(bottom / 12) - 1));
    }

    /** Place la note `top` en haut de la vue. */
    const setTop = (top) => set((ROLL_HIGH - Math.min(ROLL_HIGH, top)) * rowH);

    function init() {
      const rows = rollRows();
      let top = track.rollTop ?? (track.octave + 1) * 12 + 24;
      // première ouverture, ou aucune note dans la vue (octave de la piste loin de ses notes) : on centre la vue sur les notes
      const notes = track.events.flatMap((ev) => ev.notes);
      const inView = (m) => m <= top && m > top - rows;
      if (notes.length && (track.rollTop == null ? !notes.every(inView) : !notes.some(inView))) {
        const lo = Math.min(...notes);
        const hi = Math.max(...notes);
        top = hi - lo < rows - 2 ? Math.round((lo + hi) / 2) + (rows >> 1) : hi + 1;
      }
      setTop(top);
    }

    /** Zoom vertical : change la hauteur des lignes en gardant la note du milieu de la vue au milieu. */
    function zoom(dir) {
      const i = ROLL_ROW_STEPS.indexOf(rollRowH);
      const next = ROLL_ROW_STEPS[Math.max(0, Math.min(ROLL_ROW_STEPS.length - 1, (i < 0 ? 4 : i) + dir))];
      if (next === rollRowH) return;
      const mid = (off + viewH / 2) / rowH; // ligne (fractionnaire) au milieu de la vue
      rollRowH = next;
      try {
        localStorage.setItem('stepseq.rollRowH', String(next));
      } catch {
        /* stockage indisponible */
      }
      metrics();
      set(mid * rowH - viewH / 2);
    }

    // molette (ou pavé tactile) : défile les notes ; aux butées, on laisse défiler la page
    view.addEventListener(
      'wheel',
      (e) => {
        if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // défilement horizontal : la page
        if (e.ctrlKey || e.metaKey) return; // Ctrl+molette : zoom horizontal (espace de travail)
        if (e.altKey) {
          // Alt+molette : zoom vertical (hauteur des notes)
          e.preventDefault();
          if (e.deltaY) zoom(e.deltaY < 0 ? 1 : -1);
          return;
        }
        const d = e.deltaY * (e.deltaMode === 1 ? rowH : e.deltaMode === 2 ? viewH : 1);
        if ((off <= 0 && d < 0) || (off >= maxOff && d > 0)) return;
        e.preventDefault();
        set(off + d);
      },
      { passive: false }
    );

    // glisser le pouce de la barre
    thumb.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      thumb.setPointerCapture(e.pointerId);
      thumb.classList.add('drag');
      const y0 = e.clientY;
      const o0 = off;
      const ratio = maxOff / (viewH - thumbH);
      const move = (ev) => set(o0 + (ev.clientY - y0) * ratio);
      const up = () => {
        thumb.classList.remove('drag');
        thumb.removeEventListener('pointermove', move);
        thumb.removeEventListener('pointerup', up);
        thumb.removeEventListener('pointercancel', up);
      };
      thumb.addEventListener('pointermove', move);
      thumb.addEventListener('pointerup', up);
      thumb.addEventListener('pointercancel', up);
    });
    // clic dans la barre : saute d'une page
    bar.addEventListener('pointerdown', (e) => {
      if (e.target !== bar) return;
      const thumbTop = thumb.getBoundingClientRect().top;
      set(off + (e.clientY < thumbTop ? -1 : 1) * (viewH - 2 * rowH));
    });

    /** Glisser pour faire défiler (clavier, ou bouton du milieu partout). Un simple clic appelle onClick. */
    function dragFrom(e, onClick) {
      e.preventDefault();
      const y0 = e.clientY;
      const o0 = off;
      let dragging = false;
      const move = (ev) => {
        if (!dragging && Math.abs(ev.clientY - y0) > 4) {
          dragging = true;
          view.classList.add('grabbing');
        }
        if (dragging) set(o0 - (ev.clientY - y0)); // le contenu suit la main
      };
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        view.classList.remove('grabbing');
        if (!dragging && onClick) onClick();
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    }
    // bouton du milieu : saisir le fond n'importe où
    view.addEventListener('pointerdown', (e) => {
      if (e.button === 1) dragFrom(e, null);
    });

    return { init, by: (d) => set(off + d), octave: (n) => set(off - n * 12 * rowH), zoom, dragFrom };
  }

  /* ---------- Peinture des cases ---------- */

  /**
   * Note décalée hors de la grille : elle est dessinée là où elle sonne vraiment (toutes ses cases glissent du décalage),
   * et un contour pointillé garde sa case d'origine visible (sur la case de départ).
   */
  function shiftCell(cell, ev) {
    if (!ev.shift) return;
    cell.classList.add('shifted');
    cell.style.setProperty('--shift', ev.shift);
  }
  function markShift(cell, ev) {
    if (!ev.shift) return;
    shiftCell(cell, ev);
    cell.append(h('span', { class: 'shift-home', 'aria-hidden': 'true' }));
  }
  /** Ratchet : r petits traits en bas de la case (un par coup). */
  /** Accent : liseré doré en haut de la note. */
  function markAccent(cell, ev) {
    if (ev.acc) cell.append(h('span', { class: 'acc-mark', 'aria-hidden': 'true' }));
    markArt(cell, ev);
  }
  /** Articulation (js/expression.js) : son signe en bas à gauche de la note (⌒ legato, • staccato…). */
  function markArt(cell, ev) {
    const a = ev.art && SS.ARTS && SS.ARTS.find((x) => x.id === ev.art);
    if (a) cell.append(h('span', { class: 'art-mark art-' + a.id, 'aria-hidden': 'true' }, a.mark));
  }
  const artTitle = (ev) => {
    const a = ev.art && SS.ARTS && SS.ARTS.find((x) => x.id === ev.art);
    return a ? ' · ' + a.label.toLowerCase() : '';
  };
  function markRatchet(cell, r) {
    if (!(r > 1)) return;
    cell.append(h('span', { class: 'rat-mark', style: `--r:${r}`, 'aria-hidden': 'true' }));
  }
  /**
   * Condition de déclenchement : étiquette courte en haut à droite d'un pas de batterie (« 50% », « 1:4 »),
   * coin coloré sur une note (son nom occupe déjà la case) ; le détail est dans l'infobulle.
   */
  function markCond(cell, c, corner = false) {
    if (!c) return;
    cell.append(h('span', { class: 'cond-mark' + (corner ? ' corner' : ''), 'aria-hidden': 'true' }, corner ? '' : SS.condMark(c)));
  }
  const condTitle = (c) => (c ? ` · condition ${SS.condLabel(c)} (${SS.condTitle(c).toLowerCase()})` : '');
  const shiftTitle = (ev) => (ev.shift ? ` · ${ev.shift > 0 ? 'en retard' : 'en avance'} de ${Math.round(Math.abs(ev.shift) * 100)} % de pas` : '');

  function paint(track) {
    const ref = refs.get(track.id);
    if (!ref) return;
    applyLen(track, ref);
    if (SS.isAmbient(track)) SS.ambientLane.refresh(track);
    if (SS.isSampler(track)) SS.samplerLane.refresh(track);
    if (track.type === 'drum') {
      ref.cells.forEach((c, s) => {
        const v = track.steps[s] || 0;
        c.classList.toggle('on', v > 0);
        c.style.setProperty('--v', v);
        const r = SS.drumRatchet(track, s);
        const cond = SS.drumCond(track, s);
        c.title = v > 0 ? `Vélocité ${Math.round(v * 127)}` + (r > 1 ? ` · ratchet ×${r}` : '') + condTitle(cond) : '';
        c.querySelectorAll('.rat-mark, .cond-mark').forEach((m) => m.remove());
        markRatchet(c, r);
        markCond(c, cond);
      });
      paintSelection(track, ref);
      return;
    }
    ref.cells.forEach((c) => {
      c.classList.remove('on', 'start', 'hold', 'end', 'held', 'sel', 'sel-hold', 'shifted');
      c.querySelector('.lbl')?.remove();
      c.title = '';
    });
    ref.roll.forEach((cells) => cells.forEach((c) => c.classList.remove('on', 'start', 'root', 'sel', 'sel-hold', 'shifted')));
    ref.el?.querySelectorAll('.shift-home, .rat-mark, .cond-mark, .acc-mark, .art-mark').forEach((m) => m.remove());

    // piste qui suit la piste Accords : on montre les accords joués (en pointillés), pas ses notes
    const ghost = SS.followsGhost(track);
    ref.el?.classList.toggle('follow-ghost', ghost);
    const shownEvents = ghost ? SS.followBlocks(app.project(), track).map((b) => ({ ...b, vel: 0.7 })) : track.events;
    shownEvents.forEach((ev) => {
      const label = eventLabel(track, ev);
      for (let s = ev.step; s < ev.step + ev.len && s < ref.cells.length; s++) {
        const c = ref.cells[s];
        c.style.setProperty('--v', ev.vel);
        if (s === ev.step) {
          c.classList.add('on', 'start');
          if (ev.len > 1) c.classList.add('held');
          // piste mono : pas de nom de note sur la case (il reste dans l'infobulle) ; seule la syllabe chantée
          // d'une mélodie de l'atelier Mélodie s'affiche
          const shown = ev.name || (ev.notes.length === 1 ? (ev.lyric ? ev.lyric.replace(/\(.*?\)/g, '').replace('‿', '') : '') : label);
          if (shown) c.append(h('span', { class: 'lbl' }, shown));
          c.title = `${label} · vélocité ${Math.round(ev.vel * 127)}` + (ev.acc ? ' · accent' : '') + artTitle(ev) + shiftTitle(ev) + (ev.rat ? ` · ratchet ×${ev.rat}` : '') + condTitle(ev.cond);
          markAccent(c, ev);
          markShift(c, ev);
          markRatchet(c, ev.rat);
          markCond(c, ev.cond, true);
        } else {
          c.classList.add('hold');
          if (s === ev.step + ev.len - 1) c.classList.add('end');
          shiftCell(c, ev);
        }
        ev.notes.forEach((m, i) => {
          const rc = ref.roll.get(m);
          if (!rc) return;
          const cell = rc[s];
          cell.classList.add('on');
          cell.style.setProperty('--v', ev.vel);
          if (s === ev.step) {
            cell.classList.add('start');
            if (i === 0) cell.classList.add('root');
            markAccent(cell, ev);
            markShift(cell, ev);
            markRatchet(cell, ev.rat);
            if (i === 0) markCond(cell, ev.cond, true);
          } else shiftCell(cell, ev);
        });
      }
    });

    paintSelection(track, ref);
  }

  /** Notes sélectionnées (contour blanc) et plage de temps choisie (liseré sous les cases, bande des mesures). */
  function paintSelection(track, ref) {
    ref.cells.forEach((c) => c.classList.remove('sel', 'sel-hold', 'rng'));
    if (ref.bars) ref.bars.forEach((c) => c.classList.remove('rng'));
    const s = sel && sel.track === track ? sel : null;
    if (!s) return;
    for (const it of [...s.items]) if (!itemValid(track, it)) s.items.delete(it);
    if (!s.items.size && !s.range) {
      sel = null;
      updateSelBar();
      return;
    }
    if (s.range) {
      for (let i = s.range[0]; i < s.range[1]; i++) {
        if (ref.cells[i]) ref.cells[i].classList.add('rng');
        if (ref.bars && ref.bars[i]) ref.bars[i].classList.add('rng');
      }
    }
    s.items.forEach((it) => {
      if (isDrum(track)) return ref.cells[it] && ref.cells[it].classList.add('sel');
      for (let st = it.step; st < it.step + it.len && st < ref.cells.length; st++) {
        const k = st === it.step ? 'sel' : 'sel-hold';
        ref.cells[st].classList.add(k);
        it.notes.forEach((m) => {
          const rc = ref.roll.get(m);
          if (rc && rc[st]) rc[st].classList.add(k);
        });
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Sélection : la note / l'accord en cours                             */
  /* ------------------------------------------------------------------ */

  /*
   * La sélection appartient à une seule piste :
   *  - items : les pas allumés (n° de pas, piste Drum) ou les événements note / accord (piste instrument) ;
   *  - range : la plage de temps choisie [début, fin[ (rectangle, mesures, toute la piste), ou null.
   *    Une plage sans note est permise : elle désigne l'endroit où coller.
   */
  let sel = null; // { track, items: Set, range: [from, to] | null }
  let clip = null; // presse-papiers : { kind: 'drum' | 'notes', span, items, trackId, from }
  let cursor = null; // { trackId, step } : dernier endroit cliqué (pour coller sans survol)
  let selectMode = false; // outil « Sélection » : glisser = rectangle, sans poser de note
  const pointer = { x: -1, y: -1 };

  const isDrum = (track) => track.type === 'drum';
  const trackById = (id) => app.project().tracks.find((t) => t.id === id);
  const itemValid = (track, it) => (isDrum(track) ? track.steps[it] > 0 : track.events.includes(it));
  const itemSpan = (track, it) => (isDrum(track) ? [it, it + 1] : [it.step, it.step + it.len]);
  const isSelected = (track, it) => !!sel && sel.track === track && sel.items.has(it);

  function validSelection() {
    if (!sel) return null;
    if (!app.project().tracks.includes(sel.track)) sel = null;
    else for (const it of [...sel.items]) if (!itemValid(sel.track, it)) sel.items.delete(it);
    if (sel && !sel.items.size && !sel.range) sel = null;
    return sel;
  }

  /** Remplace la sélection (track = null : tout désélectionner). */
  function setSelection(track, items = [], range = null) {
    const prev = sel && sel.track;
    const set = new Set(items);
    sel = track && (set.size || range) ? { track, items: set, range } : null;
    if (prev && prev !== track && app.project().tracks.includes(prev)) paint(prev);
    if (track) paint(track);
    updateSelBar();
  }

  function select(track, ev) {
    setSelection(track, ev ? [ev] : []);
  }

  function toggleItem(track, it) {
    const items = new Set(sel && sel.track === track ? sel.items : []);
    if (items.has(it)) items.delete(it);
    else items.add(it);
    setSelection(track, items);
  }

  function unselectIfRemoved(track) {
    if (sel && sel.track === track) {
      validSelection();
      updateSelBar();
    }
  }

  /** Début et fin (exclue) de la sélection : la plage choisie, élargie aux notes qui en sortent par la gauche. */
  function selBounds() {
    const spans = [...sel.items].map((it) => itemSpan(sel.track, it));
    if (!sel.range) return [Math.min(...spans.map((s) => s[0])), Math.max(...spans.map((s) => s[1]))];
    return [Math.min(sel.range[0], ...spans.map((s) => s[0])), Math.max(sel.range[1], ...spans.map((s) => s[0] + 1))];
  }

  /**
   * Notes / pas d'une piste dans les pas [a, b] (inclus).
   * lo / hi : tessiture (piano roll) ; startOnly : seulement les notes qui commencent dans la plage (mesures).
   */
  function itemsInRange(track, a, b, { lo = null, hi = null, startOnly = false } = {}) {
    const n = SS.trackLen(app.project(), track);
    b = Math.min(b, n - 1);
    if (isDrum(track)) {
      const out = [];
      for (let s = Math.max(0, a); s <= b; s++) if (track.steps[s] > 0) out.push(s);
      return out;
    }
    return track.events.filter((ev) => {
      const inTime = startOnly ? ev.step >= a && ev.step <= b : ev.step <= b && ev.step + ev.len - 1 >= a;
      return inTime && (lo == null || ev.notes.some((m) => m >= lo && m <= hi));
    });
  }

  /** La note (ou le pas) sous une case, sinon null. */
  function itemAtCell(track, cell) {
    const s = +cell.dataset.step;
    if (isDrum(track)) return track.steps[s] > 0 ? s : null;
    const ev = findEventAt(track, s, cell.dataset.midi ? +cell.dataset.midi : null);
    if (!ev) return null;
    if (cell.dataset.midi && !ev.notes.includes(+cell.dataset.midi)) return null;
    return ev;
  }

  function selectAll(track) {
    if (!track) return toast('Cliquez d’abord dans une piste.');
    const n = SS.trackLen(app.project(), track);
    setSelection(track, itemsInRange(track, 0, n - 1), [0, n]);
    if (!sel.items.size) toast(`La piste « ${track.name} » est vide.`, 1600);
  }

  /** La case de piste sous le pointeur de la souris (pour coller à cet endroit), sinon null. */
  function hovered() {
    const el = pointer.x >= 0 && document.elementFromPoint(pointer.x, pointer.y);
    const c = el && el.closest('#tracks .cell, #tracks .rcell, #tracks .bcell');
    const t = c && trackById(c.closest('.track').dataset.id);
    return t ? { track: t, step: +c.dataset.step } : null;
  }

  /** La piste « active » : celle de la sélection, sinon celle sous la souris, sinon la dernière cliquée. */
  function activeTrack() {
    if (validSelection()) return sel.track;
    const hv = hovered();
    if (hv) return hv.track;
    return cursor ? trackById(cursor.trackId) : null;
  }

  const unitLabel = (track, k) =>
    isDrum(track) ? `${k} pas` : `${k} note${k > 1 ? 's' : ''}`;

  function rangeLabel(range) {
    const spb = SS.stepsPerBar(app.project());
    if (range[0] % spb || range[1] % spb) return '';
    const a = range[0] / spb + 1;
    const b = range[1] / spb;
    return a === b ? `mesure ${a}` : `mesures ${a}–${b}`;
  }

  /** Barre du bas : nombre d'éléments sélectionnés et boutons Copier / Couper / Coller… */
  function updateSelBar() {
    const s = sel;
    const has = !!(s && s.items.size);
    ['#selCopy', '#selCut', '#selDup', '#selDel'].forEach((id) => $(id) && ($(id).disabled = !has));
    if ($('#selPaste')) $('#selPaste').disabled = !clip;
    if ($('#selQuant')) $('#selQuant').disabled = !has || isDrum(s.track);
    fillXform(has ? s.track : null);
    if ($('#selClear')) $('#selClear').disabled = !s;
    const info = $('#selInfo');
    if (info) {
      if (!s) info.textContent = clip ? `Presse-papiers : ${clip.items.length} élément${clip.items.length > 1 ? 's' : ''}` : 'Aucune sélection';
      else {
        const r = s.range ? rangeLabel(s.range) : '';
        info.textContent = `${s.track.name} · ${has ? unitLabel(s.track, s.items.size) : 'zone vide'}${r ? ' · ' + r : ''}`;
      }
      info.classList.toggle('on', !!s);
    }
    document.querySelectorAll('#tracks .track').forEach((el) => el.classList.toggle('selected', !!s && el.dataset.id === s.track.id));
  }

  /* ---------- Transformer la sélection (js/transform.js) ---------- */

  /** Menu « Transformer… » : inversion, rétrograde, durées, autre mode (selon la tonalité de la scène). */
  function fillXform(track) {
    const box = $('#selXform');
    if (!box) return;
    const ok = !!track && !isDrum(track);
    box.disabled = !ok;
    const opts = [h('option', { value: '' }, 'Transformer…')];
    if (ok) {
      const key = SS.sceneKey(app.project());
      const g = (label, items) => {
        const og = document.createElement('optgroup');
        og.label = label;
        og.append(...items.map(([v, t]) => h('option', { value: v }, t)));
        return og;
      };
      opts.push(
        g('Hauteurs', [['invert', key ? 'Inverser (miroir dans la gamme)' : 'Inverser (miroir)']]),
        g('Temps', [
          ['retrograde', 'Rétrograde (à l’envers)'],
          ['x2', 'Durées ×2 (deux fois plus lent)'],
          ['x05', 'Durées ×½ (deux fois plus vite)'],
        ])
      );
      if (key) {
        const name = SS.harmony.label ? SS.harmony.label(key) : key.tonic;
        const modes = SS.harmony.MODES.filter((m) => m.id !== key.mode).map((m) => ['mode:' + m.id, `${SS.harmony.french(key.tonic)} ${m.label.replace(' (mode)', '').toLowerCase()}`]);
        opts.push(g(`Autre mode (scène : ${name})`, modes));
      }
    }
    box.replaceChildren(...opts);
    box.value = '';
  }

  /** Quantifier : les notes sélectionnées reviennent pile sur leur pas (micro-décalage retiré). */
  function quantizeSelection() {
    if (!validSelection() || !sel.items.size || isDrum(sel.track)) return;
    const t = sel.track;
    const evs = [...sel.items];
    const n = SS.quantizeEvents(evs);
    if (!n) return toast('Ces notes sont déjà alignées sur la grille.');
    app.changed();
    setSelection(t, evs);
    toast(`Quantifié : ${unitLabel(t, n)} alignée${n > 1 ? 's' : ''} sur la grille`, 2200);
  }

  /** Bouton Quantize (préférence globale, activée par défaut). */
  function syncQuantizeBtn() {
    const b = $('#quantizeBtn');
    if (!b) return;
    const on = SS.quantizeOn();
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  }

  function transformSelection(code) {
    if (!validSelection() || !sel.items.size || isDrum(sel.track)) return;
    const t = sel.track;
    const p = app.project();
    const key = SS.sceneKey(p);
    const op =
      code === 'invert' ? { kind: 'invert' }
      : code === 'retrograde' ? { kind: 'retrograde' }
      : code === 'x2' ? { kind: 'stretch', factor: 2 }
      : code === 'x05' ? { kind: 'stretch', factor: 0.5 }
      : code.startsWith('mode:') ? { kind: 'mode', mode: code.slice(5) }
      : null;
    if (!op) return;
    const res = SS.transform.run(t, [...sel.items], op, { key, n: SS.trackLen(p, t) });
    if (!res) return toast('Ce changement de mode demande une tonalité pour la scène (bouton Tonalité en haut).');
    t.events = res.events;
    setSelection(t, res.changed);
    app.changed();
    if (!SS.audio.isPlaying() && res.changed[0]) SS.audio.preview(t, res.changed[0].notes.length === 1 ? res.changed[0].notes[0] : res.changed[0].notes, 0.4);
    const label = { invert: 'Inversé', retrograde: 'Rétrograde', x2: 'Durées ×2', x05: 'Durées ×½' }[code] || 'Mode changé';
    toast(`${label} : ${unitLabel(t, res.changed.length)}${res.dropped ? ` · ${res.dropped} hors de la boucle ou superposée${res.dropped > 1 ? 's' : ''}, retirée${res.dropped > 1 ? 's' : ''}` : ''}`, 2200);
  }

  /* ---------- Copier / Couper / Coller ---------- */

  function copySelection({ cut = false, quiet = false } = {}) {
    if (!validSelection() || !sel.items.size) {
      if (!quiet) toast('Rien à copier : sélectionnez d’abord des notes.');
      return false;
    }
    const t = sel.track;
    const [from, to] = selBounds();
    const items = [...sel.items].sort((a, b) => itemSpan(t, a)[0] - itemSpan(t, b)[0]);
    clip = isDrum(t)
      ? { kind: 'drum', items: items.map((s) => ({ off: s - from, vel: t.steps[s], rat: SS.drumRatchet(t, s), cond: SS.drumCond(t, s) })) }
      : {
          kind: 'notes',
          items: items.map((ev) => ({ off: ev.step - from, len: ev.len, notes: [...ev.notes], vel: ev.vel, chord: ev.chord, shift: ev.shift, rat: ev.rat, cond: ev.cond, acc: ev.acc, art: ev.art, slide: ev.slide, slideFrom: ev.slideFrom })),
        };
    Object.assign(clip, { span: to - from, trackId: t.id, from });
    const what = unitLabel(t, items.length);
    if (cut) {
      if (isDrum(t)) items.forEach((s) => (t.steps[s] = 0));
      else t.events = t.events.filter((ev) => !sel.items.has(ev));
      cursor = { trackId: t.id, step: from };
      setSelection(t, [], [from, to]); // la zone vidée reste choisie : Ctrl+V y remet les notes
      app.changed();
      if (!quiet) toast(`Coupé : ${what}`, 1600);
    } else {
      updateSelBar();
      if (!quiet) toast(`Copié : ${what}`, 1600);
    }
    return true;
  }

  /**
   * Colle le presse-papiers. Destination, dans l'ordre :
   *  la case sous la souris → une zone vide choisie (son début) → juste après la sélection →
   *  le dernier endroit cliqué → l'endroit d'origine.
   * Les notes collées remplacent celles qu'elles chevauchent, puis deviennent la sélection
   * (Ctrl+V à nouveau colle donc à la suite).
   */
  function paste({ after = false } = {}) {
    if (!clip) return toast('Le presse-papiers est vide : copiez d’abord des notes (Ctrl+C).');
    const p = app.project();
    let track = null;
    let pos = null;
    const hv = !after && hovered();
    if (hv) ({ track, step: pos } = hv);
    else if (validSelection()) {
      track = sel.track;
      pos = sel.items.size ? selBounds()[1] : sel.range[0];
    } else if (cursor && trackById(cursor.trackId)) {
      track = trackById(cursor.trackId);
      pos = cursor.step;
    } else {
      track = trackById(clip.trackId);
      pos = clip.from;
    }
    if (!track) return toast('Choisissez une piste où coller (survolez-la ou cliquez dedans).');
    if ((clip.kind === 'drum') !== isDrum(track)) {
      return toast(clip.kind === 'drum' ? 'Des pas de batterie ne se collent que dans une piste Drum.' : 'Des notes ne se collent que dans une piste instrument ou synthé.');
    }
    const n = SS.trackLen(p, track);
    const pasted = [];
    let dropped = 0;
    clip.items.forEach((it) => {
      const s = pos + it.off;
      if (s < 0 || s >= n) return dropped++;
      if (isDrum(track)) {
        track.steps[s] = it.vel;
        SS.setDrumRatchet(track, s, it.rat || 1);
        SS.setDrumCond(track, s, it.cond);
        return pasted.push(s);
      }
      const len = Math.min(it.len, n - s);
      const ev = { step: s, len, notes: [...it.notes], vel: it.vel };
      track.events = track.events.filter((e) => !(sharesVoice(track, ev, e) && e.step >= s && e.step < s + len));
      track.events.forEach((e) => {
        if (sharesVoice(track, ev, e) && e.step < s && e.step + e.len > s) e.len = s - e.step;
      });
      if (it.chord && it.notes.length > 1) ev.chord = it.chord;
      if (it.shift) ev.shift = it.shift;
      if (it.slide) ev.slide = true;
      if (it.slideFrom) ev.slideFrom = true;
      if (it.rat) ev.rat = it.rat;
      if (it.cond) ev.cond = it.cond;
      if (it.acc) ev.acc = true;
      if (it.art) ev.art = it.art;
      track.events.push(ev);
      pasted.push(ev);
    });
    if (!isDrum(track)) track.events.sort((a, b) => a.step - b.step);
    const end = Math.min(n, pos + clip.span);
    cursor = { trackId: track.id, step: end };
    setSelection(track, pasted, pasted.length ? [pos, Math.max(end, pos + 1)] : null);
    app.changed();
    const spb = SS.stepsPerBar(p);
    const where = `mesure ${Math.floor(pos / spb) + 1}${pos % spb ? `, pas ${(pos % spb) + 1}` : ''}`;
    if (!pasted.length) toast('Rien n’a été collé : la destination est au-delà de la boucle de la piste.');
    else toast(`Collé dans « ${track.name} », ${where}${dropped ? ` · ${dropped} hors de la boucle, ignoré${dropped > 1 ? 's' : ''}` : ''}`, 2000);
  }

  function deleteSelection() {
    if (!validSelection() || !sel.items.size) return;
    const t = sel.track;
    if (isDrum(t)) sel.items.forEach((s) => (t.steps[s] = 0));
    else t.events = t.events.filter((ev) => !sel.items.has(ev));
    const range = sel.range;
    setSelection(t, [], range);
    app.changed();
  }

  /** Dupliquer : copie puis colle juste après la sélection. */
  function duplicateSelection() {
    const keep = clip;
    if (!copySelection({ quiet: true })) return toast('Rien à dupliquer : sélectionnez d’abord des notes.');
    paste({ after: true });
    clip = keep || clip; // dupliquer ne remplace pas le presse-papiers
    updateSelBar();
  }

  function setSelectMode(on) {
    selectMode = on;
    document.body.classList.toggle('select-mode', on);
    const b = $('#selMode');
    if (b) {
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  /** Met ou enlève l'accent sur des notes (s'il manque à l'une d'elles, toutes le reçoivent). */
  function toggleAccent(track, evs) {
    const on = !evs.every((ev) => ev.acc);
    evs.forEach((ev) => SS.cleanAccent(Object.assign(ev, { acc: on })));
    paint(track);
    app.changed();
    toast(on ? `Accent sur ${unitLabel(track, evs.length)}` : `Accent retiré (${unitLabel(track, evs.length)})`);
  }

  /** Raccourcis de la sélection ; renvoie true si la touche a été prise en charge. */
  function handleKey(e) {
    const tag = e.target.tagName;
    const textField = (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(e.target.type)) || tag === 'TEXTAREA' || tag === 'SELECT';
    if (textField || document.querySelector('dialog[open]') || document.body.classList.contains('mixer-open') || menuEl) return false;
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    const key = e.key.toLowerCase();
    const run = (fn) => {
      e.preventDefault();
      fn();
      return true;
    };
    if (mod && key === 'c') return run(() => copySelection());
    if (mod && key === 'x') return run(() => copySelection({ cut: true }));
    if (mod && key === 'v') return run(() => paste());
    if (mod && key === 'd') return run(duplicateSelection);
    if (mod && key === 'a') return run(() => selectAll(activeTrack()));
    if (!mod && (e.key === 'Delete' || e.key === 'Backspace') && validSelection()) return run(deleteSelection);
    // A : accent sur les notes sélectionnées (toutes accentuées -> on l'enlève)
    if (!mod && !e.altKey && key === 'a' && validSelection() && sel.items.size && !isDrum(sel.track)) return run(() => toggleAccent(sel.track, [...sel.items]));
    if (!mod && e.key.startsWith('Arrow') && e.target.type !== 'range' && validSelection() && sel.items.size) {
      const horiz = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
      if (!horiz && isDrum(sel.track)) return false; // une batterie n'a pas de hauteur
      const sign = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
      return run(() => nudge(horiz ? sign * (e.shiftKey ? SS.stepsPerBar(app.project()) : 1) : 0, horiz ? 0 : sign * (e.shiftKey ? 12 : 1)));
    }
    // zoom horizontal : - et + (= sur clavier français sans Maj), 0 : tout voir
    if (!mod && !e.altKey && e.target.type !== 'range') {
      if (e.key === '-') return run(() => setZoom(zoom / ZOOM_STEP));
      if (e.key === '+' || e.key === '=') return run(() => setZoom(zoom * ZOOM_STEP));
      if (e.key === '0') return run(fitZoom);
    }
    if (!mod && e.key === 'Escape' && (sel || selectMode)) return run(() => (sel ? setSelection(null) : setSelectMode(false)));
    return false;
  }

  /* ---------- Sélection à la souris ---------- */

  /**
   * Sélection rectangle sur la ligne compacte (kind = 'line', seulement le temps)
   * ou dans le piano roll (kind = 'roll', temps × hauteur).
   *  - glisser : remplace la sélection (Ctrl / Cmd : l'agrandit) ;
   *  - simple clic sur une note : Maj / Ctrl l'ajoute ou la retire, en mode Sélection elle devient la sélection ;
   *  - simple clic sur une case vide en mode Sélection : tout désélectionner.
   */
  function marquee(track, kind, startCell, e) {
    const ref = refs.get(track.id);
    const add = e.ctrlKey || e.metaKey;
    const modifier = add || e.shiftKey;
    const base = add && sel && sel.track === track ? [...sel.items] : [];
    const s0 = +startCell.dataset.step;
    const m0 = kind === 'roll' ? +startCell.dataset.midi : null;
    const r0 = startCell.getBoundingClientRect();
    const lineY = r0.top + r0.height / 2;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let cur = startCell;
    let moved = false;
    let box = null;

    const update = () => {
      const s1 = +cur.dataset.step;
      const a = Math.min(s0, s1);
      const b = Math.max(s0, s1);
      let lo = null;
      let hi = null;
      if (kind === 'roll') {
        lo = Math.min(m0, +cur.dataset.midi);
        hi = Math.max(m0, +cur.dataset.midi);
      }
      const r1 = cur.getBoundingClientRect();
      const top = kind === 'roll' ? Math.min(r0.top, r1.top) : r0.top;
      const bottom = kind === 'roll' ? Math.max(r0.bottom, r1.bottom) : r0.bottom;
      Object.assign(box.style, {
        left: Math.min(r0.left, r1.left) + 'px',
        top: top + 'px',
        width: Math.max(r0.right, r1.right) - Math.min(r0.left, r1.left) + 'px',
        height: bottom - top + 'px',
      });
      const found = itemsInRange(track, a, b, { lo, hi });
      setSelection(track, base.concat(found), add ? null : [a, b + 1]);
    };

    gesture(
      (pe) => {
        if (!moved && Math.hypot(pe.clientX - x0, pe.clientY - y0) < 4) return;
        if (!moved) {
          moved = true;
          box = h('div', { class: 'marquee' });
          document.body.append(box);
          document.body.classList.add('marquee-on');
        }
        const el = document.elementFromPoint(pe.clientX, kind === 'line' ? lineY : pe.clientY);
        const c = el && el.closest(kind === 'line' ? '.cell' : '.rcell');
        if (c && ref.el.contains(c)) cur = c;
        update();
      },
      () => {
        if (box) box.remove();
        document.body.classList.remove('marquee-on');
        if (moved) return;
        const it = itemAtCell(track, startCell);
        if (it == null) {
          if (!modifier) setSelection(null);
          return;
        }
        if (modifier) toggleItem(track, it);
        else setSelection(track, [it]);
        if (!SS.audio.isPlaying() && isSelected(track, it)) {
          SS.audio.preview(track, isDrum(track) ? undefined : it.notes.length === 1 ? it.notes[0] : it.notes);
        }
      }
    );
  }

  /* ---------- Déplacer la sélection ---------- */

  /**
   * Prépare le déplacement des éléments sélectionnés (copy : on déplace une copie, les originaux restent).
   * apply(dt, dp) les place à dt pas / dp demi-tons de leur position de départ (écarts bornés pour rester
   * dans la boucle et la tessiture) ; ils remplacent ce qu'ils chevauchent, sans rien détruire tant que
   * le geste n'est pas fini : chaque appel repart de l'état initial. commit() valide.
   */
  function beginMove(track, { copy = false } = {}) {
    const n = SS.trackLen(app.project(), track);
    const items = [...sel.items];
    const range0 = sel.range;
    let last = { dt: 0, dp: 0 };
    const setSel = (list, dt) => {
      const range = range0 && [clamp(range0[0] + dt, 0, n), clamp(range0[1] + dt, 0, n)];
      sel = { track, items: new Set(list), range: range && range[1] > range[0] ? range : null };
    };
    let place;
    if (isDrum(track)) {
      const moved = items.map((st) => ({ st, vel: track.steps[st], rat: SS.drumRatchet(track, st), cond: SS.drumCond(track, st) }));
      const base = track.steps.slice();
      const baseRat = { ...(track.rat || {}) };
      const baseCond = { ...(track.cond || {}) };
      if (!copy) items.forEach((st) => ((base[st] = 0), delete baseRat[st], delete baseCond[st]));
      const minS = Math.min(...items);
      const maxS = Math.max(...items);
      place = (dt) => {
        dt = clamp(dt, -minS, n - 1 - maxS);
        base.forEach((v, i) => (track.steps[i] = v));
        track.rat = { ...baseRat };
        track.cond = { ...baseCond };
        moved.forEach((m) => {
          track.steps[m.st + dt] = m.vel;
          SS.setDrumRatchet(track, m.st + dt, m.rat);
          SS.setDrumCond(track, m.st + dt, m.cond);
        });
        setSel(moved.map((m) => m.st + dt), dt);
        return { dt, dp: 0 };
      };
    } else {
      const moving = copy ? items.map((ev) => ({ ...ev, notes: [...ev.notes] })) : items;
      const orig = moving.map((ev) => ({ ev, step: ev.step, len: ev.len, notes: [...ev.notes] }));
      const base = track.events.filter((ev) => copy || !sel.items.has(ev)).map((ev) => ({ ev, len: ev.len }));
      const minS = Math.min(...orig.map((o) => o.step));
      const maxS = Math.max(...orig.map((o) => o.step));
      const lo = Math.min(...orig.flatMap((o) => o.notes));
      const hi = Math.max(...orig.flatMap((o) => o.notes));
      place = (dt, dp) => {
        dt = clamp(dt, -minS, n - 1 - maxS);
        dp = clamp(dp, ROLL_LOW - lo, ROLL_HIGH - hi);
        base.forEach((b) => (b.ev.len = b.len));
        let evs = base.map((b) => b.ev);
        orig.forEach((o) => {
          o.ev.step = o.step + dt;
          o.ev.len = Math.min(o.len, n - o.ev.step);
          o.ev.notes = o.notes.map((m) => m + dp);
          const a = o.ev.step;
          const b = a + o.ev.len;
          evs = evs.filter((x) => !(sharesVoice(track, o.ev, x) && x.step >= a && x.step < b));
          evs.forEach((x) => {
            if (sharesVoice(track, o.ev, x) && x.step < a && x.step + x.len > a) x.len = a - x.step;
          });
        });
        track.events = evs.concat(moving).sort((x, y) => x.step - y.step);
        setSel(moving, dt);
        return { dt, dp };
      };
    }
    return {
      apply(dt, dp = 0) {
        last = place(dt, dp);
        paint(track);
        return last;
      },
      commit() {
        updateSelBar();
        if (last.dt || last.dp || copy) app.changed();
        return last;
      },
    };
  }

  const fmtMove = ({ dt, dp }) =>
    [dt ? `${dt > 0 ? '+' : ''}${dt} pas` : '', dp ? `${dp > 0 ? '+' : ''}${dp} demi-ton${Math.abs(dp) > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') || 'Sans déplacement';

  function previewMoved(track) {
    if (SS.audio.isPlaying() || isDrum(track) || !sel) return;
    const ev = [...sel.items].sort((a, b) => a.step - b.step)[0];
    if (ev) SS.audio.preview(track, ev.notes.length === 1 ? ev.notes[0] : ev.notes);
  }

  /** Flèches : ← → d'un pas (Maj : d'une mesure), ↑ ↓ d'un demi-ton (Maj : d'une octave). */
  function nudge(dt, dp) {
    const t = sel.track;
    const mv = beginMove(t);
    const r = mv.apply(dt, dp);
    mv.commit();
    if (!r.dt && !r.dp) toast(dp ? 'Impossible de transposer plus loin.' : 'Impossible d’aller plus loin : bord de la boucle.', 1400);
    else if (r.dp) previewMoved(t);
  }

  /**
   * Appui sur une note d'une piste instrument (ligne ou piano roll), ou sur n'importe quel pas en mode Sélection :
   * glisser déplace toute la sélection (Alt : une copie). Sans mouvement, le clic sélectionne la note et affiche ses
   * poignées (Suppr l'efface) ; sur la batterie hors mode Sélection, il garde son effet habituel (éteindre le pas).
   * Renvoie true si le geste est pris en charge.
   */
  function grabSelected(track, cell, e) {
    const it = itemAtCell(track, cell);
    const line = !isDrum(track); // note d'une piste instrument : ligne ou piano roll
    if (it == null || (!isSelected(track, it) && !selectMode && !line)) return false;
    const wasSelected = isSelected(track, it);
    if (!wasSelected) setSelection(track, [it]);
    const s0 = +cell.dataset.step;
    const m0 = cell.dataset.midi ? +cell.dataset.midi : null;
    const roll = cell.closest('.roll');
    const x0 = e.clientX;
    const y0 = e.clientY;
    const copy = e.altKey;
    let mv = null;
    let last = { dt: 0, dp: 0 };
    let badge = null;
    // tactile, sur la ligne : un appui long ouvre le menu de type d'accord (comme avant)
    let held = false;
    const hold =
      line && e.pointerType && e.pointerType !== 'mouse'
        ? setTimeout(() => {
            if (mv) return;
            held = true;
            if (navigator.vibrate) navigator.vibrate(12);
            openChordMenu(track, it, x0, y0);
          }, LONG_PRESS_MS)
        : null;
    gesture(
      (pe) => {
        if (held) return;
        if (!mv) {
          if (Math.hypot(pe.clientX - x0, pe.clientY - y0) < 4) return;
          clearTimeout(hold);
          mv = beginMove(track, { copy });
          badge = h('div', { class: 'vel-badge', role: 'status' });
          document.body.append(badge);
          document.body.classList.add(copy ? 'copying-notes' : 'moving-notes');
        }
        const s1 = stepFromPoint(pe.clientX, pe.clientY);
        let dp = last.dp;
        if (m0 != null) {
          const el = document.elementFromPoint(pe.clientX, pe.clientY);
          const c = el && el.closest('[data-midi]');
          if (c && roll.contains(c)) dp = +c.dataset.midi - m0;
        }
        const r = mv.apply(s1 == null ? last.dt : s1 - s0, dp);
        if (r.dp !== last.dp) previewMoved(track);
        last = r;
        badge.textContent = (copy ? 'Copie · ' : '') + fmtMove(r);
        badge.style.left = pe.clientX + 'px';
        badge.style.top = Math.max(4, pe.clientY - 36) + 'px';
      },
      () => {
        clearTimeout(hold);
        if (held) return;
        if (badge) badge.remove();
        document.body.classList.remove('moving-notes', 'copying-notes');
        if (mv) return mv.commit();
        // simple clic : en mode Sélection ou sur une note, elle devient la seule sélectionnée (poignées) ;
        // batterie : effet habituel (éteindre le pas). Suppr efface la sélection.
        if (selectMode || line) {
          setSelection(track, [it]);
          if (!wasSelected && !SS.audio.isPlaying()) SS.audio.preview(track, isDrum(track) ? undefined : it.notes.length === 1 ? it.notes[0] : it.notes);
        } else if (isDrum(track)) {
          track.steps[s0] = 0;
          paint(track);
          app.changed();
        } else noteGesture(track, s0, m0, { clientX: x0, clientY: y0, deferred: true });
      }
    );
    return true;
  }

  /** Bande des mesures du piano roll : clic = la mesure, glisser = plusieurs, Maj+clic = jusqu'à, Ctrl+clic = ajouter. */
  let barAnchor = null; // { trackId, bar }
  function barGesture(track, cell, e) {
    const strip = cell.parentElement;
    const p = app.project();
    const spb = SS.stepsPerBar(p);
    const n = SS.trackLen(p, track);
    const add = e.ctrlKey || e.metaKey;
    const base = add && sel && sel.track === track ? [...sel.items] : [];
    const b0 = Math.floor(+cell.dataset.step / spb);
    const anchor = e.shiftKey && barAnchor && barAnchor.trackId === track.id ? barAnchor.bar : b0;
    if (!e.shiftKey) barAnchor = { trackId: track.id, bar: b0 };
    let last = -1;
    const apply = (b1) => {
      if (b1 === last) return;
      last = b1;
      const from = Math.min(anchor, b1) * spb;
      const to = Math.min(n, (Math.max(anchor, b1) + 1) * spb);
      if (from >= n) return;
      setSelection(track, base.concat(itemsInRange(track, from, to - 1, { startOnly: true })), add ? null : [from, to]);
    };
    apply(b0);
    cursor = { trackId: track.id, step: b0 * spb };
    gesture((pe) => {
      const el = document.elementFromPoint(pe.clientX, pe.clientY);
      const c = el && el.closest('.bcell');
      if (c && c.parentElement === strip) apply(Math.floor(+c.dataset.step / spb));
    });
  }

  /* ------------------------------------------------------------------ */
  /* Gestes souris / tactile                                             */
  /* ------------------------------------------------------------------ */

  function stepFromPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    const c = el && el.closest('[data-step]');
    return c ? +c.dataset.step : null;
  }

  /** Suit un glisser jusqu'au relâchement ; track_gesture signale en plus une modification du projet. */
  function track_gesture(onMove, onEnd) {
    gesture(onMove, onEnd, true);
  }

  function gesture(onMove, onEnd, changes = false) {
    const move = (e) => onMove(e);
    const up = (e) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      onEnd && onEnd(e);
      if (changes) app.changed();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function drumGesture(track, s, e) {
    const value = track.steps[s] > 0 ? 0 : 0.8;
    track.steps[s] = value;
    SS.setDrumRatchet(track, s, 1);
    SS.setDrumCond(track, s, null);
    if (value && !SS.audio.isPlaying()) SS.audio.preview(track);
    paint(track);
    const ref = refs.get(track.id);
    track_gesture((ev) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const c = el && el.closest('.cell');
      if (!c || !ref.cells.includes(c)) return;
      const s2 = +c.dataset.step;
      if (s2 >= SS.trackLen(app.project(), track)) return;
      if ((track.steps[s2] > 0) !== (value > 0)) {
        track.steps[s2] = value;
        SS.setDrumRatchet(track, s2, 1);
        SS.setDrumCond(track, s2, null);
        paint(track);
      }
    });
  }

  /* ---------- Allonger / raccourcir une note par son bord droit ---------- */
  const EDGE_PX = 7; // largeur de la zone de saisie sur le bord droit d'une note

  /** La note dont le bord droit est sous le pointeur (mode On/Off seulement), sinon null. */
  function noteEdgeAt(track, cell, clientX) {
    if (track.type !== 'instrument' || !cell) return null;
    const s = +cell.dataset.step;
    const ev = findEventAt(track, s, cell.dataset.midi ? +cell.dataset.midi : null);
    if (!ev) return null;
    if (cell.dataset.midi && !ev.notes.includes(+cell.dataset.midi)) return null; // piano roll : sur une ligne de la note
    // la zone se mesure sur la note entière, pas sur sa dernière case (étroite en zoom arrière)
    const cells = cell.parentElement.children;
    const endCell = cells[ev.step + ev.len - 1];
    const startCell = cells[ev.step];
    if (!endCell || !startCell) return null;
    const r = endCell.getBoundingClientRect();
    const w = r.right - startCell.getBoundingClientRect().left;
    // au moins 5 px, sans couvrir plus du tiers d'une note courte
    const band = Math.max(Math.min(5, w * 0.5), Math.min(EDGE_PX, w * 0.35));
    return clientX >= r.right - band && clientX <= r.right + 3 ? ev : null;
  }

  /** Dernière case d'une note dans une grille (pour dessiner la poignée). */
  const endCellOf = (grid, ev) => (grid._cells || grid.children)[ev.step + ev.len - 1] || null;

  /** Curseur « poignée » au survol du bord droit d'une note. */
  function hoverResize(track, grid, sel) {
    grid.addEventListener('pointermove', (e) => {
      if (e.buttons) return;
      const cell = e.target.closest(sel);
      const edgeEv = noteEdgeAt(track, cell, e.clientX);
      const right = !!edgeEv;
      grid.classList.toggle('edge-hover', right);
      // poignée visible : trait clair sur le bord droit de la note
      const endCell = right ? endCellOf(grid, edgeEv) : null;
      const prevEdge = grid.querySelector('.edge-target');
      if (prevEdge && prevEdge !== endCell) prevEdge.classList.remove('edge-target');
      if (endCell) endCell.classList.add('edge-target');
      // poignée de vélocité : haut du remplissage (ligne compacte) ou haut de la note (piano roll)
      const vel = !right && !!velEdgeAt(track, cell, e.clientY);
      grid.classList.toggle('vel-hover', vel);
      const prev = grid.querySelector('.vel-target');
      if (prev && (prev !== cell || !vel)) prev.classList.remove('vel-target');
      if (vel) cell.classList.add('vel-target');
    });
    grid.addEventListener('pointerleave', () => {
      grid.classList.remove('edge-hover', 'vel-hover');
      const prevEdge = grid.querySelector('.edge-target');
      if (prevEdge) prevEdge.classList.remove('edge-target');
      const prev = grid.querySelector('.vel-target');
      if (prev) prev.classList.remove('vel-target');
    });
  }

  /* ---------- Poignée de vélocité : le haut d'un pas ou d'une note ---------- */
  const VEL_EDGE_PX = 5;
  const ROLL_VEL_PX = 4; // bande de prise en haut d'une note du piano roll

  /** Vélocité d'une case de la ligne compacte : { get, set, label } ou null si la case est vide. */
  function velTarget(track, s, midi = null) {
    if (track.type === 'drum') {
      if (!(track.steps[s] > 0)) return null;
      return { step: s, get: () => track.steps[s], set: (v) => (track.steps[s] = v) };
    }
    const ev = findEventAt(track, s, midi);
    if (!ev) return null;
    return { ev, get: () => ev.vel, set: (v) => (ev.vel = v) };
  }

  /** Le pointeur est-il sur le haut du remplissage (mode On/Off) ? */
  function velEdgeAt(track, cell, clientY) {
    if (!cell) return null;
    if (cell.classList.contains('rcell')) {
      // piano roll : bande du haut d'une case de note (la vélocité y est montrée par l'opacité)
      if (!cell.classList.contains('on')) return null;
      const t = velTarget(track, +cell.dataset.step, +cell.dataset.midi);
      if (!t || !t.ev.notes.includes(+cell.dataset.midi)) return null;
      const r = cell.getBoundingClientRect();
      // bande réduite quand les lignes sont basses, pour qu'on puisse encore saisir la note
      return clientY >= r.top - 1 && clientY <= r.top + Math.min(ROLL_VEL_PX, Math.round(r.height / 4)) ? t : null;
    }
    if (!cell.classList.contains('cell')) return null;
    const t = velTarget(track, +cell.dataset.step);
    if (!t) return null;
    const r = cell.getBoundingClientRect();
    const top = r.bottom - Math.max(0.12, t.get()) * r.height; // même hauteur que l'affichage
    return Math.abs(clientY - top) <= VEL_EDGE_PX ? t : null;
  }

  /** Glisser le haut : la hauteur suit le pointeur, la valeur (0-127) s'affiche près de la note. */
  function dragVelocity(track, cell, target, e) {
    e.preventDefault();
    // sur une note d'une sélection multiple : toutes les notes sélectionnées suivent (même écart)
    const key = target.ev || target.step;
    const others = isSelected(track, key) && sel.items.size > 1 ? [...sel.items].filter((it) => it !== key) : [];
    const getVel = (it) => (isDrum(track) ? track.steps[it] : it.vel);
    const setVel = (it, v) => (isDrum(track) ? (track.steps[it] = v) : (it.vel = v));
    const starts = others.map(getVel);
    if (target.ev && !others.length) select(track, target.ev);
    const r = cell.getBoundingClientRect();
    // piano roll : case trop fine pour y lire une hauteur → glissé relatif (vers le haut = plus fort)
    const relative = cell.classList.contains('rcell');
    const startV = target.get();
    const startY = e.clientY;
    const badge = h('div', { class: 'vel-badge', role: 'status' });
    document.body.append(badge);
    document.body.classList.add('dragging-vel');
    const show = () => {
      const v = target.get();
      badge.textContent = `Vélocité ${Math.round(v * 127)}${others.length ? ` · ${others.length + 1} notes` : ''}`;
      const top = relative ? r.top : r.bottom - v * r.height;
      badge.style.left = r.left + r.width / 2 + 'px';
      badge.style.top = Math.max(4, top - 30) + 'px';
    };
    show();
    track_gesture(
      (pe) => {
        const v = relative ? clamp(startV + (startY - pe.clientY) / 150, 0.05, 1) : clamp((r.bottom - pe.clientY) / r.height, 0.05, 1);
        target.set(Math.round(v * 127) / 127);
        others.forEach((it, i) => setVel(it, Math.round(clamp(starts[i] + v - startV, 0.05, 1) * 127) / 127));
        paint(track);
        show();
      },
      () => {
        badge.remove();
        document.body.classList.remove('dragging-vel');
      }
    );
  }

  /** Glisser le bord droit : la case sous le pointeur devient la dernière de la note. */
  function resizeNote(track, ev, e) {
    e.preventDefault();
    const n = SS.trackLen(app.project(), track);
    // sur une note d'une sélection multiple : toutes s'allongent / se raccourcissent d'autant
    const group = isSelected(track, ev) && sel.items.size > 1 ? [...sel.items] : [ev];
    if (group.length === 1) select(track, ev);
    const limits = group.map((x) => {
      const next = track.events.find((y) => y !== x && y.step > x.step && sharesVoice(track, x, y));
      return { x, len0: x.len, max: (next ? next.step : n) - x.step };
    });
    const maxLen = limits.find((l) => l.x === ev).max;
    const len0 = ev.len;
    document.body.classList.add('resizing-note');
    track_gesture(
      (pe) => {
        const s2 = stepFromPoint(pe.clientX, pe.clientY);
        if (s2 == null) return;
        const len = clamp(snapEnd(s2) - ev.step, 1, maxLen);
        if (len !== ev.len) {
          limits.forEach((l) => (l.x.len = clamp(l.len0 + len - len0, 1, l.max)));
          paint(track);
        }
      },
      () => {
        document.body.classList.remove('resizing-note');
      }
    );
  }

  /** Geste sur une piste instrument : ligne compacte (midi = null) ou piano roll. */
  const LONG_PRESS_MS = 500;

  /** Appui long (tactile / stylet) : onHold après 500 ms immobile, onTap si relâché avant. */
  function longPress(e, onHold, onTap) {
    const x0 = e.clientX;
    const y0 = e.clientY;
    const cleanup = () => {
      clearTimeout(timer);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', cancel, true);
      document.removeEventListener('contextmenu', ctx, true);
    };
    const hold = () => {
      cleanup();
      if (navigator.vibrate) navigator.vibrate(12);
      onHold();
    };
    const timer = setTimeout(hold, LONG_PRESS_MS);
    const move = (ev) => {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) cleanup(); // le doigt a bougé : on annule
    };
    const up = () => {
      cleanup();
      onTap();
    };
    // Le système peut annuler le pointeur pendant un appui long : le minuteur continue et ouvre le menu.
    const cancel = () => {
      document.removeEventListener('pointerup', up, true);
    };
    // Android déclenche son propre « contextmenu » sur un appui long : on ouvre notre menu à la place.
    const ctx = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      hold();
    };
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', cancel, true);
    document.addEventListener('contextmenu', ctx, true);
  }

  function noteGesture(track, s, midi, e) {
    const n = SS.trackLen(app.project(), track);
    if (frozenGuard(track)) return;
    if (SS.followsGhost(track)) return followLocked(track);
    const existing = findEventAt(track, s, midi);


    // Tactile : un appui long sur un accord ouvre le menu de type d'accord ;
    // un appui court garde le comportement normal (supprimer / remplacer), exécuté au relâchement.
    if (existing && e.pointerType && e.pointerType !== 'mouse' && !e.deferred) {
      const x = e.clientX;
      const y = e.clientY;
      longPress(
        e,
        () => openChordMenu(track, existing, x, y),
        () => noteGesture(track, s, midi, { clientX: x, clientY: y, pointerType: e.pointerType, deferred: true })
      );
      return;
    }

    // une note d'un accord empilé : seule cette note s'en va
    if (existing && midi != null && existing.notes.length > 1 && existing.notes.includes(midi)) {
      existing.notes = existing.notes.filter((m) => m !== midi);
      delete existing.chord;
      paint(track);
      app.changed();
      return;
    }
    if (existing && (midi == null || existing.notes.includes(midi) || midi === existing.notes[0])) {
      track.events = track.events.filter((x) => x !== existing);
      unselectIfRemoved(track);
      paint(track);
      app.changed();
      return;
    }

    if (existing) track.events = track.events.filter((x) => x !== existing); // remplace l'accord/note à cet endroit
    const root = midi ?? track.lastRoot ?? (track.octave + 1) * 12;
    track.lastRoot = root;
    // grille adaptée au zoom : début calé sur la case de grille, longueur d'une case
    const u = gridUnit();
    const voice = midi;
    let s0 = s - (s % u);
    if (s0 !== s && findEventAt(track, s0, voice)) s0 = s; // ne pas empiéter sur la note précédente
    const nextOf = (e0) => track.events.find((x) => x !== e0 && x.step > s0 && sharesVoice(track, e0, x));
    s = s0;
    const ev = {
      step: s,
      len: 1,
      notes: [root],
      vel: 0.8,
    };
    {
      const next = nextOf(ev);
      ev.len = clamp(u, 1, (next ? next.step : n) - s);
    }
    track.events.push(ev);
    track.events.sort((a, b) => a.step - b.step);
    if (!SS.audio.isPlaying()) SS.audio.preview(track, ev.notes.length === 1 ? ev.notes[0] : ev.notes);
    select(track, ev); // la note posée devient la note en cours
    if (e.deferred) {
      app.changed(); // appui court déjà relâché : pas d'allongement
      return;
    }

    track_gesture((pe) => {
      const s2 = stepFromPoint(pe.clientX, pe.clientY);
      if (s2 == null) return;
      const next = track.events.find((x) => x !== ev && x.step > ev.step && sharesVoice(track, ev, x));
      const maxLen = (next ? next.step : n) - ev.step;
      const len = clamp(snapEnd(s2) - ev.step, 1, maxLen);
      if (len !== ev.len) {
        ev.len = len;
        paint(track);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Menu clic droit : changer le type d'un accord                       */
  /* ------------------------------------------------------------------ */

  let menuEl = null;

  function closeChordMenu() {
    if (!menuEl) return;
    menuEl.remove();
    menuEl = null;
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onMenuKey, true);
    window.removeEventListener('resize', closeChordMenu);
    document.getElementById('workspace').removeEventListener('scroll', closeChordMenu);
  }
  function onOutside(e) {
    if (menuEl && !menuEl.contains(e.target)) closeChordMenu();
  }
  function onMenuKey(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeChordMenu();
    }
  }

  function chordMenuFromEvent(track, s, e) {
    if (track.type === 'drum') {
      if (!(track.steps[s] > 0)) return; // pas éteint : menu normal du navigateur
      e.preventDefault();
      return openDrumMenu(track, s, e.clientX, e.clientY);
    }
    if (track.type !== 'instrument') return; // menu normal du navigateur
    e.preventDefault();
    const cell = e.target.closest('.rcell');
    const ev = findEventAt(track, s, cell ? +cell.dataset.midi : null);
    if (!ev) return;
    openChordMenu(track, ev, e.clientX, e.clientY);
  }

  // ordre des notes dans le menu (de La à Sol#, comme demandé)
  const MENU_NOTES = [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8];

  /**
   * Menu du clic droit / appui long sur une note ou un accord.
   *  - piste Mono : une colonne de notes (A, A#, B…) + octave
   *  - piste Accord / Arpège : deux colonnes, la fondamentale à gauche et le type d'accord à droite
   * Chaque choix s'applique et s'entend tout de suite ; le menu reste ouvert pour enchaîner
   * (note puis type), et se ferme avec Échap, un clic ailleurs ou « Fermer ».
   */
  function openChordMenu(track, ev, x, y) {
    closeChordMenu();
    select(track, ev);
    const mono = ev.notes.length === 1;

    const commit = () => {
      paint(track);
      app.changed();
      if (!SS.audio.isPlaying()) SS.audio.preview(track, ev.notes.length === 1 ? ev.notes[0] : ev.notes);
      render();
    };
    // nouvelle fondamentale : même classe de note, au plus près de l'ancienne (±6 demi-tons)
    const setRoot = (pc) => {
      const old = ev.notes[0];
      let root = old - (((old % 12) + 12) % 12) + pc;
      if (root - old > 6) root -= 12;
      if (old - root > 6) root += 12;
      root = Math.max(12, Math.min(119, root));
      // accord sans type connu (notes empilées à la main) : transposé tel quel
      ev.notes = mono ? [root] : ev.chord ? SS.chordNotes(root, ev.chord) : ev.notes.map((m) => m + root - old);
      track.lastRoot = root;
      commit();
    };
    const setType = (id) => {
      ev.chord = id;
      ev.notes = SS.chordNotes(ev.notes[0], id);
      commit();
    };
    const shiftOct = (d) => {
      const root = Math.max(12, Math.min(119, ev.notes[0] + 12 * d));
      ev.notes = ev.notes.map((m) => Math.max(12, Math.min(119, m + 12 * d)));
      track.lastRoot = root;
      commit();
    };

    menuEl = h('div', {
      class: 'ctx-menu ctx-picker' + (mono ? ' mono' : ''),
      role: 'dialog',
      'aria-label': mono ? 'Changer la note' : 'Changer l’accord',
    });

    /* Longueur et vélocité dans la même fenêtre : curseurs + boutons −/+ ; la grille suit en direct. */
    const n = SS.trackLen(app.project(), track);
    const next = track.events.find((o) => o !== ev && o.step > ev.step && sharesVoice(track, ev, o));
    const maxLen = Math.max(1, (next ? next.step : n) - ev.step);
    let saveT = null;
    const saveSoon = () => {
      clearTimeout(saveT);
      saveT = setTimeout(() => {
        app.changed();
      }, 250);
    };
    function paramRow(label, get, set, min, max, fmt, title, def = 1) {
      const out = h('output', {}, fmt(get()));
      const range = h('input', { type: 'range', min, max, step: 1, value: get(), 'aria-label': label, title });
      const apply = (v) => {
        v = clamp(Math.round(v), min, max);
        set(v);
        range.value = v;
        out.textContent = fmt(v);
        paint(track);
        saveSoon();
      };
      range.addEventListener('input', () => apply(+range.value));
      range.addEventListener('change', () => {
        if (!SS.audio.isPlaying()) SS.audio.preview(track, ev.notes.length === 1 ? ev.notes[0] : ev.notes);
      });
      range.addEventListener('dblclick', () => apply(def));
      return h(
        'div',
        { class: 'ctx-param' },
        h('span', { class: 'ctx-param-label' }, label),
        h('button', { type: 'button', title: label + ' −', 'aria-label': label + ' moins', onclick: () => apply(get() - 1) }, '−'),
        range,
        h('button', { type: 'button', title: label + ' +', 'aria-label': label + ' plus', onclick: () => apply(get() + 1) }, '+'),
        out
      );
    }
    // accent : un bouton marche / arrêt (raccourci A sur une sélection)
    function accentRow() {
      const b = h('button', { type: 'button', class: 'ctx-acc', title: 'Note accentuée : plus forte, filtre plus ouvert et plus résonant (raccourci A sur une sélection)' });
      const show = () => {
        b.textContent = ev.acc ? 'Accentuée' : 'Non';
        b.classList.toggle('on', !!ev.acc);
        b.setAttribute('aria-pressed', String(!!ev.acc));
      };
      b.addEventListener('click', () => {
        SS.cleanAccent(Object.assign(ev, { acc: !ev.acc }));
        show();
        paint(track);
        saveSoon();
        if (!SS.audio.isPlaying()) SS.audio.preview(track, ev.notes.length === 1 ? ev.notes[0] : ev.notes, 0.45, { acc: !!ev.acc });
      });
      show();
      return h('div', { class: 'ctx-param' }, h('span', { class: 'ctx-param-label' }, 'Accent'), b);
    }
    // articulation (js/expression.js) : Auto (le phrasé de la piste décide) ou une articulation écrite
    function artRow() {
      const box = h('div', { class: 'ctx-arts', role: 'radiogroup', 'aria-label': 'Articulation' });
      const opts = [{ id: '', label: 'Auto', mark: '', desc: 'Pas d’articulation écrite : le phrasé automatique de la piste décide (onglet Jeu du Sound design).' }, ...SS.ARTS];
      const show = () =>
        box.querySelectorAll('button').forEach((b) => {
          const on = b.dataset.v === (ev.art || '');
          b.classList.toggle('on', on);
          b.setAttribute('aria-checked', String(on));
        });
      opts.forEach((a) =>
        box.append(
          h(
            'button',
            {
              type: 'button',
              role: 'radio',
              'data-v': a.id,
              title: `${a.label} : ${a.desc}`,
              onclick: () => {
                if (a.id) ev.art = a.id;
                else delete ev.art;
                show();
                paint(track);
                saveSoon();
              },
            },
            a.mark ? h('b', { 'aria-hidden': 'true' }, a.mark) : null,
            a.label
          )
        )
      );
      show();
      return h('div', { class: 'ctx-param ctx-param-art' }, h('span', { class: 'ctx-param-label' }, 'Jeu'), box);
    }
    const spb = SS.stepsPerBar(app.project());
    const fmtShift = (v) => (v ? `${v > 0 ? 'retard' : 'avance'} ${Math.abs(v)} %` : '0 %');
    const fmtLen = (v) => `${v} pas` + (v % spb === 0 ? ` · ${v / spb} mes.` : v % 4 === 0 ? ` · ${v / 4} t.` : '');
    const paramsBox = () =>
      h(
        'div',
        { class: 'ctx-params' },
        paramRow('Longueur', () => ev.len, (v) => (ev.len = v), 1, maxLen, fmtLen, `De 1 à ${maxLen} pas (jusqu'à la note suivante)`),
        paramRow('Vélocité', () => Math.round(ev.vel * 127), (v) => (ev.vel = v / 127), 1, 127, (v) => String(v), 'Force de la note, de 1 à 127', 102),
        accentRow(),
        SS.arpOn(track) || !SS.ARTS ? null : artRow(),
        // micro-décalage : pas pour l'arpégiateur, qui a sa propre grille rythmique
        SS.arpOn(track)
          ? null
          : paramRow(
              'Décalage',
              () => Math.round((ev.shift || 0) * 100),
              (v) => SS.cleanShift(Object.assign(ev, { shift: v / 100 })),
              -SS.SHIFT_MAX * 100,
              SS.SHIFT_MAX * 100,
              fmtShift,
              'Micro-décalage : jouer la note un peu avant (−) ou après (+) le temps, en % d’un pas. Double-clic : sur le temps',
              0
            ),
        SS.arpOn(track)
          ? null
          : h(
              'div',
              { class: 'ctx-param' },
              h('span', { class: 'ctx-param-label' }, 'Ratchet'),
              ratchetButtons(
                () => ev.rat || 1,
                (r) => {
                  SS.cleanRatchet(Object.assign(ev, { rat: r }));
                  paint(track);
                  saveSoon();
                  if (!SS.audio.isPlaying()) SS.audio.preview(track, ev.notes.length === 1 ? ev.notes[0] : ev.notes);
                }
              )
            ),
        h(
          'div',
          { class: 'ctx-param' },
          h('span', { class: 'ctx-param-label' }, 'Condition'),
          condSelect(
            () => ev.cond,
            (c) => {
              SS.cleanCond(Object.assign(ev, { cond: c }));
              paint(track);
              saveSoon();
            }
          )
        )
      );

    function render() {
      const root = ev.notes[0];
      const pc = ((root % 12) + 12) % 12;
      const label = mono ? SS.noteNameFr(root) : SS.NOTE_NAMES[pc] + (CHORD_SUFFIX[ev.chord] ?? '');
      const noteCol = h(
        'div',
        { class: 'ctx-col', role: 'radiogroup', 'aria-label': mono ? 'Note' : 'Fondamentale' },
        h('div', { class: 'ctx-col-title' }, mono ? 'Note' : 'Note'),
        MENU_NOTES.map((n) =>
          h(
            'button',
            {
              type: 'button',
              role: 'radio',
              'aria-checked': String(n === pc),
              class: (n === pc ? 'current' : '') + (SS.isBlackKey(n) ? ' sharp' : ''),
              onclick: () => setRoot(n),
            },
            SS.NOTE_NAMES[n]
          )
        )
      );
      const typeCol = mono
        ? null
        : h(
            'div',
            { class: 'ctx-col', role: 'radiogroup', 'aria-label': 'Type d’accord' },
            h('div', { class: 'ctx-col-title' }, 'Accord'),
            SS.CHORDS.map((c) =>
              h(
                'button',
                {
                  type: 'button',
                  role: 'radio',
                  'aria-checked': String(c.id === ev.chord),
                  class: c.id === ev.chord ? 'current' : null,
                  onclick: () => setType(c.id),
                },
                h('span', { class: 'ctx-name' }, c.label),
                h('span', { class: 'ctx-desc' }, SS.NOTE_NAMES[pc] + (CHORD_SUFFIX[c.id] ?? ''))
              )
            )
          );
      menuEl.replaceChildren(
        h(
          'div',
          { class: 'ctx-head' },
          h('b', { class: 'ctx-current' }, label),
          h('span', { class: 'ctx-desc' }, mono ? '' : ev.notes.map(SS.noteName).join(' · ')),
          h(
            'span',
            { class: 'ctx-oct' },
            h('button', { type: 'button', title: 'Une octave plus bas', onclick: () => shiftOct(-1) }, '−8ve'),
            h('button', { type: 'button', title: 'Une octave plus haut', onclick: () => shiftOct(1) }, '+8ve')
          )
        ),
        h('div', { class: 'ctx-cols' }, noteCol, typeCol),
        paramsBox(),
        h(
          'div',
          { class: 'ctx-foot' },
          h(
            'button',
            {
              type: 'button',
              class: 'danger',
              onclick: () => {
                track.events = track.events.filter((o) => o !== ev);
                unselectIfRemoved(track);
                paint(track);
                app.changed();
                closeChordMenu();
              },
            },
            'Supprimer'
          ),
          h('button', { type: 'button', class: 'ctx-close', onclick: () => closeChordMenu() }, 'Fermer')
        )
      );
    }
    render();
    placeMenu(x, y);
  }

  /** Affiche menuEl près du pointeur, sans dépasser de la fenêtre ; Échap, un clic ailleurs ou un défilement le ferment. */
  /** Menu affiché comme une fenêtre centrée (panneau des motifs de basse). */
  function placeMenuCenter() {
    document.body.append(menuEl);
    const r = menuEl.getBoundingClientRect();
    placeMenu((window.innerWidth - r.width) / 2, (window.innerHeight - r.height) / 2);
  }

  function placeMenu(x, y) {
    document.body.append(menuEl);
    const r = menuEl.getBoundingClientRect();
    const vw = Math.min(window.innerWidth, document.documentElement.clientWidth, window.visualViewport ? window.visualViewport.width : Infinity);
    const vh = Math.min(window.innerHeight, window.visualViewport ? window.visualViewport.height : Infinity);
    menuEl.style.left = Math.max(8, Math.min(x, vw - r.width - 8)) + 'px';
    menuEl.style.top = Math.max(8, Math.min(y, vh - r.height - 8)) + 'px';
    (menuEl.querySelector('.ctx-cols .current, .ctx-rat .current') || menuEl.querySelector('button')).focus();
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onMenuKey, true);
    window.addEventListener('resize', closeChordMenu);
    document.getElementById('workspace').addEventListener('scroll', closeChordMenu);
  }

  /** Boutons ×1 … ×4 du ratchet (note ou pas de batterie). */
  function ratchetButtons(get, set) {
    const row = h('div', { class: 'ctx-rat', role: 'radiogroup', 'aria-label': 'Ratchet' });
    const draw = () =>
      row.replaceChildren(
        ...Array.from({ length: SS.RATCHET_MAX }, (_, i) => i + 1).map((r) =>
          h(
            'button',
            {
              type: 'button',
              role: 'radio',
              'aria-checked': String(r === get()),
              class: r === get() ? 'current' : null,
              title: r === 1 ? 'Joué une fois' : `Rejoué ${r} fois dans la durée d’un pas`,
              onclick: () => {
                set(r);
                draw();
                row.querySelector('.current')?.focus();
              },
            },
            '×' + r
          )
        )
      );
    draw();
    return row;
  }

  /** Menu des conditions de déclenchement (SS.TRIG_CONDS), « Toujours » en tête. */
  function condSelect(get, set) {
    const sel = h('select', { class: 'ctx-cond', 'aria-label': 'Condition de déclenchement', title: 'Quand jouer : à chaque passage, au hasard, ou seulement à certains passages de la boucle' });
    sel.append(h('option', { value: '' }, 'Toujours'));
    const groups = new Map();
    SS.TRIG_CONDS.forEach((c) => {
      if (!groups.has(c.group)) sel.append(groups.set(c.group, h('optgroup', { label: c.group })).get(c.group));
      groups.get(c.group).append(h('option', { value: c.id, title: c.title }, c.label + (c.group === 'Passages' && c.id.includes(':') ? ` — ${c.title.replace('Joué ', '')}` : '')));
    });
    sel.value = get() || '';
    sel.addEventListener('change', () => set(sel.value || null));
    return sel;
  }

  /** Clic droit sur un pas de batterie allumé : ratchet, condition, vélocité, effacer. */
  function openDrumMenu(track, s, x, y) {
    closeChordMenu();
    setSelection(track, [s]);
    const changed = () => {
      paint(track);
      app.changed();
    };
    const listen = () => !SS.audio.isPlaying() && SS.audio.preview(track);
    const vel = h('output', {}, String(Math.round(track.steps[s] * 127)));
    const range = h('input', { type: 'range', min: 1, max: 127, step: 1, value: Math.round(track.steps[s] * 127), 'aria-label': 'Vélocité' });
    range.addEventListener('input', () => {
      track.steps[s] = +range.value / 127;
      vel.textContent = range.value;
      changed();
    });
    menuEl = h(
      'div',
      { class: 'ctx-menu ctx-picker ctx-drum', role: 'dialog', 'aria-label': 'Réglages du pas' },
      h('div', { class: 'ctx-head' }, h('b', { class: 'ctx-current' }, `Pas ${s + 1}`), h('span', { class: 'ctx-desc' }, track.name || '')),
      h(
        'div',
        { class: 'ctx-params' },
        h('div', { class: 'ctx-param' }, h('span', { class: 'ctx-param-label' }, 'Ratchet'),
          ratchetButtons(() => SS.drumRatchet(track, s), (r) => (SS.setDrumRatchet(track, s, r), changed(), listen()))),
        h('div', { class: 'ctx-param' }, h('span', { class: 'ctx-param-label' }, 'Condition'),
          condSelect(() => SS.drumCond(track, s), (c) => (SS.setDrumCond(track, s, c), changed()))),
        h('div', { class: 'ctx-param wide' }, h('span', { class: 'ctx-param-label' }, 'Vélocité'), range, vel)
      ),
      h(
        'div',
        { class: 'ctx-foot' },
        h('button', { type: 'button', class: 'danger', onclick: () => {
          track.steps[s] = 0;
          SS.setDrumRatchet(track, s, 1);
          SS.setDrumCond(track, s, null);
          unselectIfRemoved(track);
          changed();
          closeChordMenu();
        } }, 'Effacer'),
        h('button', { type: 'button', class: 'ctx-close', onclick: () => closeChordMenu() }, 'Fermer')
      )
    );
    placeMenu(x, y);
  }

  /* ------------------------------------------------------------------ */
  /* Tête de lecture                                                     */
  /* ------------------------------------------------------------------ */

  /*
   * Tête de lecture. Elle avance à chaque pas pendant la lecture : elle doit rester très légère, car le même
   * fil d'exécution programme les notes. On ne touche donc qu'aux quelques cases allumées au pas précédent
   * (pas de recherche dans toute la page), et dans le piano roll une seule barre se déplace au lieu d'allumer
   * une colonne entière de cases (des milliers de cases à recalculer à chaque pas).
   */
  let litCells = [];
  /*
   * Après une reconstruction de la page pendant la lecture : la tête de lecture est posée sans rien lire de la
   * mise en page (défilement, barre du piano roll). Lire la mise en page juste après la reconstruction forcerait
   * à la recalculer en entier dans la même tâche que la reconstruction, et le séquenceur ne pourrait pas
   * programmer de notes entre les deux ; le pas suivant fait ces lectures, une fois la page affichée.
   */
  const playheadAfterBuild = () => setPlayhead(nowStep, SS.audio.isPlaying());
  function setPlayhead(step, noLayout = false) {
    nowStep = step;
    const p = app.project();
    SS.ambientLane.at(step);
    SS.samplerLane.at(step);
    if (step < 0) {
      litCells.forEach((el) => el.classList.remove('now'));
      litCells = [];
      refs.forEach((ref) => ref.rollHead && (ref.rollHead.style.display = 'none'));
      $('#position').textContent = '1 . 1 . 1';
      return;
    }
    // chaque piste a sa propre position dans sa boucle
    const total = SS.totalSteps(p);
    const g = step % total;
    const spb = SS.stepsPerBar(p);
    // d'abord les lectures de mise en page (défilement, position des barres du piano roll), puis les
    // modifications : les mélanger forcerait le navigateur à recalculer la page plusieurs fois par pas
    if (follow.on && SS.audio.isPlaying() && !noLayout) followPlayhead(g, spb);
    const heads = [];
    if (!noLayout) p.tracks.forEach((t) => {
      const ref = refs.get(t.id);
      if (ref && ref.rollHead) heads.push([ref.rollHead, rollHeadAt(ref, step % SS.trackLen(p, t))]);
    });
    litCells.forEach((el) => el.classList.remove('now'));
    litCells = [];
    const light = (el) => el && (el.classList.add('now'), litCells.push(el));
    $('#ruler').querySelectorAll(`[data-step="${g}"]`).forEach(light);
    light($('#chordLane') && $('#chordLane').querySelector(`.clcell[data-step="${g}"]`));
    p.tracks.forEach((t) => {
      const ref = refs.get(t.id);
      if (!ref) return;
      const s = step % SS.trackLen(p, t);
      light(ref.cells[s]);
      light(ref.autoCells && ref.autoCells[step % SS.autoLen(p, t)]); // ligne d'automation : sa propre boucle
    });
    heads.forEach(([head, at]) => {
      head.style.display = at ? '' : 'none';
      if (!at) return;
      head.style.width = at.w + 'px';
      head.style.transform = `translateX(${at.x}px)`;
    });
    const beat = SS.stepsPerBeat(p);
    $('#position').textContent = `${Math.floor(g / spb) + 1} . ${Math.floor((g % spb) / beat) + 1} . ${(g % beat) + 1}`;
  }

  /** Barre de lecture du piano roll : position { x, w } de la colonne du pas `s`, ou null (absente ou sous le clavier). */
  function rollHeadAt(ref, s) {
    const head = ref.rollHead;
    const first = ref.roll.values().next().value;
    const cell = first && first[s];
    if (!cell || !head.parentElement) return null;
    const view = head.parentElement.getBoundingClientRect();
    const r = cell.getBoundingClientRect();
    const key = head.parentElement.querySelector('.roll-key'); // clavier collé à gauche : la barre ne passe pas dessous
    const keys = key ? key.getBoundingClientRect().right - view.left : 0;
    const x = r.left - view.left;
    return x + r.width <= keys ? null : { x, w: r.width };
  }

  /* ---------- Zoom horizontal : voir plus (ou moins) de mesures ---------- */
  // Le zoom ne change que la largeur des colonnes (variables CSS) : rien n'est reconstruit.
  const ZOOM_MIN = 0.1;
  const ZOOM_MAX = 2;
  const ZOOM_STEP = 1.25;
  const BASE_COL = { step: 30, beat: 34, bar: 40 }; // largeur d'une colonne à 100 % (case + marges)
  let zoom = 1;
  try {
    zoom = clamp(parseFloat(localStorage.getItem('stepseq.zoom')) || 1, ZOOM_MIN, ZOOM_MAX);
  } catch (e) {
    /* stockage indisponible : 100 % */
  }

  /**
   * Grille adaptée au zoom : plus on dézoome, plus la case de grille est grande (1 pas, 2 pas,
   * 1 temps, 1/2 mesure, 1 mesure), pour qu'elle garde au moins GRID_MIN_PX à l'écran.
   * Elle règle la longueur d'une note posée, le calage de son début et de sa fin, et les lignes affichées.
   */
  const GRID_MIN_PX = 12;
  function gridUnits() {
    const p = app.project();
    const beat = SS.stepsPerBeat(p);
    const bar = SS.stepsPerBar(p);
    // 1 pas, 2 pas (si le temps est pair), 1 temps, 1/2 mesure (si elle tombe sur un temps), 1 mesure
    const out = [1];
    if (beat % 2 === 0 && beat > 2) out.push(2);
    out.push(beat);
    if (bar % 2 === 0 && (bar / 2) % beat === 0 && bar / 2 > beat) out.push(bar / 2);
    out.push(bar);
    return [...new Set(out)].sort((x, y) => x - y);
  }
  function gridUnit() {
    const units = gridUnits();
    return units.find((u) => u * BASE_COL.step * zoom >= GRID_MIN_PX) ?? units[units.length - 1];
  }
  /** Fin de note (exclue) quand le pointeur est sur le pas s : fin de la case de grille. */
  function snapEnd(s) {
    const u = gridUnit();
    return s - (s % u) + u;
  }
  function gridLabel(u) {
    const p = app.project();
    const bar = SS.stepsPerBar(p);
    if (u === bar) return '1 mesure';
    if (u * 2 === bar) return '1/2 mesure';
    if (u === SS.stepsPerBeat(p)) return '1 temps';
    return u === 1 ? '1 pas' : `${u} pas`;
  }

  /*
   * Paquets de cases d'une piste (cell-chunk) : CHUNK_BARS mesures chacun, avec les mêmes colonnes que la règle
   * (--bar-cols-first pour la 1re mesure de la scène, --bar-cols pour les suivantes : la 1re case d'une mesure a la
   * marge de mesure). Au-delà de LONG_GRID mesures, les paquets hors de l'écran ne sont ni mis en page ni dessinés :
   * une scène de 64 mesures et 30 pistes compte 30 000 cases, et les redessiner toutes à chaque pas bloquait la page
   * pendant la lecture (notes en retard).
   */
  const CHUNK_BARS = 4;
  const LONG_GRID = 8;
  function chunkCols(first, bars) {
    const cols = first ? ['var(--bar-cols-first)'] : [];
    const rest = bars - cols.length;
    if (rest > 0) cols.push(`repeat(${rest}, var(--bar-cols))`);
    return `grid-template-columns:${cols.join(' ')};--bars:${bars}`;
  }

  function baseCols() {
    const p = app.project();
    const beat = SS.stepsPerBeat(p);
    const bar = SS.stepsPerBar(p);
    const cols = [];
    for (let i = 0; i < SS.totalSteps(p); i++) cols.push(i > 0 && i % bar === 0 ? BASE_COL.bar : i > 0 && i % beat === 0 ? BASE_COL.beat : BASE_COL.step);
    return cols;
  }

  const headWidth = () => ($('#ruler .head-spacer') || { offsetWidth: 0 }).offsetWidth;

  /** Largeur des colonnes selon le zoom, styles compacts, état des commandes. */
  function applyZoomVars() {
    const root = document.documentElement.style;
    root.setProperty('--grid-cols', baseCols().map((w) => +(w * zoom).toFixed(2) + 'px').join(' '));
    // colonnes d'une mesure, pour les paquets de cases des pistes (chunkCols)
    {
      const p = app.project();
      const bar = SS.stepsPerBar(p);
      const beat = SS.stepsPerBeat(p);
      const col = (i, first) => (i === 0 ? (first ? BASE_COL.step : BASE_COL.bar) : i % beat === 0 ? BASE_COL.beat : BASE_COL.step) * zoom;
      const one = (first) => Array.from({ length: bar }, (_, i) => +col(i, first).toFixed(2));
      root.setProperty('--bar-cols-first', one(true).map((w) => w + 'px').join(' '));
      root.setProperty('--bar-cols', one(false).map((w) => w + 'px').join(' '));
      root.setProperty('--bar-w', one(false).reduce((a, w) => a + w, 0).toFixed(2) + 'px');
    }
    root.setProperty('--zx', zoom);
    document.body.classList.toggle('zoom-compact', zoom < 0.65);
    document.body.classList.toggle('zoom-tiny', zoom < 0.4);
    // grille adaptative : lignes du piano roll et longueur des notes posées
    const u = gridUnit();
    const p0 = app.project();
    document.body.dataset.grid = u === 1 ? '1' : u === SS.stepsPerBar(p0) ? 'bar' : u * 2 === SS.stepsPerBar(p0) ? 'half' : u === SS.stepsPerBeat(p0) ? 'beat' : '2';
    document.querySelectorAll('.roll-grid-l').forEach((el) => (el.textContent = gridLabel(u)));
    const range = $('#zoomRange');
    if (range) range.value = Math.round((Math.log(zoom / ZOOM_MIN) / Math.log(ZOOM_MAX / ZOOM_MIN)) * 1000);
    const label = $('#zoomLabel');
    // l'info-bulle (mesures visibles) lit la mise en page : elle est calculée au survol (zoomTitle), pas ici,
    // car applyZoomVars précède la reconstruction de la page et forcerait un calcul de mise en page inutile
    if (label) label.textContent = `${Math.round(zoom * 100)} %`;
    if ($('#zoomOut')) $('#zoomOut').disabled = zoom <= ZOOM_MIN + 1e-6;
    if ($('#zoomIn')) $('#zoomIn').disabled = zoom >= ZOOM_MAX - 1e-6;
  }

  /**
   * Change le zoom en gardant immobile le pas sous anchorX (pointeur pour Ctrl+molette ;
   * par défaut, le milieu de la zone visible).
   */
  function setZoom(z, anchorX = null) {
    z = clamp(z, ZOOM_MIN, ZOOM_MAX);
    if (Math.abs(z - zoom) < 1e-4) return;
    const ws = $('#workspace');
    const r = ws.getBoundingClientRect();
    const head = headWidth();
    const ax = (anchorX ?? r.left + head + (ws.clientWidth - head) / 2) - r.left;
    const origin = head + 8; // début de la grille (après l'en-tête et la marge gauche)
    const gridX = Math.max(0, ws.scrollLeft + ax - origin);
    const ratio = z / zoom;
    zoom = z;
    applyZoomVars();
    ws.scrollLeft = Math.max(0, origin + gridX * ratio - ax);
    app.project().tracks.forEach((t) => refs.has(t.id) && applyLen(t, refs.get(t.id))); // poignées de fin de boucle
    try {
      localStorage.setItem('stepseq.zoom', String(zoom));
    } catch (e) {
      /* ignore */
    }
  }

  /** « Tout voir » : toutes les mesures du projet dans la largeur de l'écran. */
  function fitZoom() {
    const ws = $('#workspace');
    const total = baseCols().reduce((a, b) => a + b, 0);
    const avail = ws.clientWidth - headWidth() - 8 - 12 - 6;
    setZoom(avail / total);
    ws.scrollLeft = 0;
  }

  function initZoom() {
    const ws = $('#workspace');
    // Ctrl / Cmd + molette (ou pincement sur un pavé tactile) : zoom autour du pointeur
    ws.addEventListener(
      'wheel',
      (e) => {
        if (!(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
        setZoom(zoom * Math.exp(-d * 0.0025), e.clientX);
      },
      { passive: false }
    );
    const on = (id, ev, fn) => $(id) && $(id).addEventListener(ev, fn);
    on('#zoomOut', 'click', () => setZoom(zoom / ZOOM_STEP));
    on('#zoomIn', 'click', () => setZoom(zoom * ZOOM_STEP));
    on('#zoomFit', 'click', fitZoom);
    on('#zoomRange', 'input', (e) => setZoom(ZOOM_MIN * Math.pow(ZOOM_MAX / ZOOM_MIN, e.target.value / 1000)));
    on('#zoomRange', 'dblclick', () => setZoom(1));
    on('#zoomLabel', 'click', () => setZoom(1));
    on('#zoomLabel', 'pointerenter', zoomTitle);
    window.addEventListener('resize', () => applyZoomVars());
  }

  /* ---------- Suivre la lecture : défilement horizontal automatique ---------- */
  const follow = { on: true };
  try {
    follow.on = localStorage.getItem('stepseq.follow') !== '0';
  } catch (e) {
    /* stockage indisponible : on garde la valeur par défaut */
  }

  /** Info-bulle du zoom : nombre de mesures visibles (lu au moment du survol). */
  function zoomTitle() {
    const label = $('#zoomLabel');
    const ws = $('#workspace');
    if (!label || !ws) return;
    const p = app.project();
    const barW = (BASE_COL.step * (SS.stepsPerBar(p) - 1) + BASE_COL.bar) * zoom;
    const visible = Math.max(0, (ws.clientWidth - headWidth() - 20) / barW);
    label.title = `Environ ${visible < 10 ? visible.toFixed(1).replace('.', ',') : Math.floor(visible)} mesure(s) visible(s)`;
  }

  /**
   * Si la case jouée sort de la zone visible (à droite, ou à gauche quand la boucle repart au début),
   * on fait défiler pour que sa mesure commence juste après les en-têtes de piste.
   */
  function followPlayhead(g, spb) {
    const ws = $('#workspace');
    const cell = $('#ruler').querySelector(`[data-step="${g}"]`);
    if (!cell) return;
    const head = $('#ruler .head-spacer').offsetWidth;
    const left = ws.scrollLeft + head;
    const right = ws.scrollLeft + ws.clientWidth;
    const x = cell.offsetLeft;
    if (x >= left && x + cell.offsetWidth <= right - 16) return; // déjà visible
    const barStart = $('#ruler').querySelector(`[data-step="${g - (g % spb)}"]`) || cell;
    const target = Math.max(0, barStart.offsetLeft - head - 8);
    if (Math.abs(target - ws.scrollLeft) < 2) return;
    // saut direct, comme une page qu'on tourne : un défilement animé redessine toute la page (piano roll compris)
    // à chaque image pendant la lecture, et retarde la programmation des notes sur une machine lente
    ws.scrollTo({ left: target, behavior: 'auto' });
  }

  function setFollow(on) {
    follow.on = on;
    try {
      localStorage.setItem('stepseq.follow', on ? '1' : '0');
    } catch (e) {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------------ */
  /* Dialogue d'ajout / modification de piste                            */
  /* ------------------------------------------------------------------ */

  const dlg = {};

  /* --- Listes de choix (remplacent les listes déroulantes) ------------- */
  // Une liste = div.pick-list[role=listbox] ; ↑ ↓ Début Fin Pg↑ Pg↓ : choisir (et écouter),
  // ← → : colonne voisine, lettres : aller au premier nom qui commence par…, Espace : écouter, Entrée : valider.
  let listUid = 0;
  function setupList(el, onPick) {
    el.setAttribute('role', 'listbox');
    el.tabIndex = 0;
    el._onPick = onPick;
    let buf = '';
    let bufT = null;
    el.addEventListener('click', (e) => {
      const it = e.target.closest('.pl-item');
      if (!it) return;
      el.focus({ preventScroll: true });
      chooseItem(el, it, true);
    });
    el.addEventListener('dblclick', (e) => {
      if (e.target.closest('.pl-item')) dlg.form.requestSubmit();
    });
    el.addEventListener('keydown', (e) => {
      const items = [...el.querySelectorAll('.pl-item')];
      const i = items.findIndex((x) => x.classList.contains('sel'));
      const go = (j) => {
        e.preventDefault();
        if (items.length) chooseItem(el, items[clamp(j, 0, items.length - 1)], true);
      };
      switch (e.key) {
        case 'ArrowDown': return go(i + 1);
        case 'ArrowUp':
          if (i <= 0) {
            e.preventDefault();
            const search = el.parentElement.querySelector('.br-search');
            if (search) search.focus();
            else focusPills(el, -1, true);
            return;
          }
          return go(i - 1);
        case 'Home': return go(0);
        case 'End': return go(items.length - 1);
        case 'PageDown': return go(i + 8);
        case 'PageUp': return go(i - 8);
        case 'ArrowRight':
        case 'ArrowLeft': {
          e.preventDefault();
          const cols = [...el.closest('.browser').querySelectorAll('.pick-list')].filter((x) => x.offsetParent);
          const next = cols[cols.indexOf(el) + (e.key === 'ArrowRight' ? 1 : -1)];
          if (next) next.focus();
          else if (e.key === 'ArrowLeft') {
            // première liste → la colonne des rôles
            focusPills($('#dlgRoles'), 0);
          }
          return;
        }
        case 'Enter':
          e.preventDefault();
          dlg.form.requestSubmit();
          return;
        case ' ':
          e.preventDefault();
          previewDialog();
          return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && items.length) {
        clearTimeout(bufT);
        buf += e.key.toLowerCase();
        bufT = setTimeout(() => (buf = ''), 800);
        const from = buf.length === 1 ? i + 1 : Math.max(0, i);
        for (let k = 0; k < items.length; k++) {
          const it = items[(from + k) % items.length];
          if (it.dataset.key.startsWith(buf)) {
            e.preventDefault();
            chooseItem(el, it, true);
            break;
          }
        }
      }
    });
  }

  function chooseItem(el, it, user) {
    el.querySelectorAll('.pl-item.sel').forEach((x) => {
      x.classList.remove('sel');
      x.setAttribute('aria-selected', 'false');
    });
    it.classList.add('sel');
    it.setAttribute('aria-selected', 'true');
    el.setAttribute('aria-activedescendant', it.id);
    it.scrollIntoView({ block: 'nearest' });
    if (user) el._onPick(it.dataset.v);
  }

  /** Remplit une liste. entries : { v, label, meta?, tag?: { label, color }, title? } ou { group: 'Titre' } ; empty : texte si vide. */
  function fillList(el, entries, selected, empty = 'Aucun résultat') {
    const nodes = entries.map((en) => {
      if (en.group) return h('div', { class: 'pl-group', role: 'presentation' }, en.group);
      return h('div', {
        class: 'pl-item' + (String(en.v) === String(selected) ? ' sel' : ''),
        role: 'option',
        id: 'pl' + ++listUid,
        'data-v': en.v,
        'data-key': en.label.toLowerCase(),
        'aria-selected': String(String(en.v) === String(selected)),
        title: en.title || null,
      }, h('span', { class: 'pl-label' }, en.label), en.meta ? h('small', { class: 'pl-meta' }, en.meta) : null, en.tag ? h('span', { class: 'pl-tag', style: `--sc:${en.tag.color}` }, en.tag.label) : null);
    });
    el.replaceChildren(...(nodes.length ? nodes : [h('div', { class: 'pl-empty' }, empty)]));
    const sel = el.querySelector('.pl-item.sel');
    if (sel) {
      el.setAttribute('aria-activedescendant', sel.id);
      requestAnimationFrame(() => sel.scrollIntoView({ block: 'nearest' }));
    } else el.removeAttribute('aria-activedescendant');
  }

  /* --- Pastilles : une seule pastille dans l'ordre de tabulation, ← → pour changer, ↓ vers la liste.
     Groupes verticaux (.pills-vert, colonne de gauche) : ↑ ↓ pour changer, ← → vers l'arrêt voisin. */
  function setupPills(group) {
    const vert = group.classList.contains('pills-vert');
    group.addEventListener('keydown', (e) => {
      const btns = [...group.querySelectorAll('button')].filter((b) => !b.disabled && !b.hidden);
      const i = btns.indexOf(document.activeElement);
      if (i < 0) return;
      const step = (vert ? { ArrowDown: 1, ArrowUp: -1 } : { ArrowRight: 1, ArrowLeft: -1 })[e.key];
      if (step) {
        e.preventDefault();
        const b = btns[(i + step + btns.length) % btns.length];
        b.focus();
        b.click();
        return;
      }
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        const b = btns[e.key === 'Home' ? 0 : btns.length - 1];
        b.focus();
        b.click();
        return;
      }
      const out = vert ? { ArrowRight: 1, ArrowLeft: -1 }[e.key] : { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (out) {
        e.preventDefault();
        // source (colonne de gauche) → droit vers la liste des sons
        const part = vert && out > 0 && group.closest('.nt-part');
        const list = part && part.querySelector('.nt-center .pick-list');
        if (list) list.focus();
        else focusPills(group, out);
      }
    });
  }

  /** Va à l'arrêt clavier suivant / précédent visible (pastilles, recherche, liste) ; onlyPills : saute aux pastilles. */
  function focusPills(from, dir, onlyPills) {
    const stops = [...dlg.form.querySelectorAll('.pills-nav, .br-search, .pick-list')].filter((x) => x.offsetParent);
    let j = stops.indexOf(from) + dir;
    while (stops[j] && onlyPills && !stops[j].classList.contains('pills-nav')) j += dir;
    const target = stops[j];
    if (!target) return;
    if (target.classList.contains('pills-nav')) {
      const b = target.querySelector('button.active:not(:disabled):not([hidden])') || target.querySelector('button:not(:disabled):not([hidden])');
      if (b) b.focus();
    } else target.focus();
  }

  function rovePills(group) {
    const btns = [...group.querySelectorAll('button')];
    const act = btns.find((b) => b.classList.contains('active') && !b.disabled && !b.hidden) || btns.find((b) => !b.disabled && !b.hidden);
    btns.forEach((b) => {
      b.tabIndex = b === act ? 0 : -1;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(b.classList.contains('active')));
    });
  }

  let previewT = null;
  function previewSoon() {
    clearTimeout(previewT);
    previewT = setTimeout(previewDialog, 120);
  }

  function initDialog() {
    dlg.el = $('#trackDialog');
    dlg.form = $('#trackForm');

    // Couleurs
    const colors = $('#dlgColors');
    SS.COLORS.forEach((c) =>
      colors.append(h('button', { type: 'button', class: 'swatch', style: `background:${c}`, 'data-c': c, title: c, 'aria-label': 'Couleur ' + c, onclick: () => setColor(c) }))
    );
    dlg.colorInput = h('input', { type: 'color', title: 'Couleur personnalisée', oninput: (e) => setColor(e.target.value) });
    colors.append(dlg.colorInput);

    // Rôles (colonne de gauche) : la batterie, puis les sons rangés par rôle musical (js/catalog.js)
    SS.catalog.ROLES.forEach((r) =>
      $('#dlgRoles').append(
        h('button', { type: 'button', 'data-v': r.id, style: `--rc:${r.color}`, onclick: () => setRole(r.id) }, h('i', { class: 'nt-dot', 'aria-hidden': 'true' }), h('span', { class: 'nt-src-l' }, r.label), h('small', { class: 'nt-role-n' }))
      )
    );
    // Batterie : caractère (Tous / Acoustique / Électronique) et source en liste déroulante ; l'élément est dans la 2e colonne
    $('#dlgDrumChar').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || dlg.drumChar === b.dataset.v) return;
      dlg.drumChar = b.dataset.v;
      fillSubs();
      fillDrumList(true);
      syncDialog();
    });
    $('#dlgDrumSrc').addEventListener('change', (e) => {
      dlg.drumSrc = e.target.value;
      fillSubs();
      fillDrumList(true);
    });
    $('#dlgSrc').addEventListener('change', (e) => {
      dlg.src = e.target.value;
      fillSubs();
      fillSounds();
      syncDialog();
    });
    setupList($('#dlgDrumList'), (v) => pickDrum(v, true));
    setupList($('#dlgVariantList'), (v) => {
      dlg.s.variant = +v;
      previewSoon();
    });
    setupList($('#dlgSndList'), (v) => pickSound(v));
    setupList($('#dlgSfvList'), (v) => {
      dlg.s.sfv = +v;
      fillFiche();
      previewSoon();
    });
    // recherche : la batterie filtre ses machines, les autres rôles cherchent dans tous les sons ; ↓ ou Entrée descend dans la liste
    $('#dlgSearch').addEventListener('input', () => {
      if (dlg.s.type === 'drum') fillDrumList(true);
      else fillSounds();
      syncDialog();
    });
    $('#dlgSearch').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault();
        const l = $(dlg.s.type === 'drum' ? '#dlgDrumList' : '#dlgSndList');
        l.focus();
        if (!l.querySelector('.pl-item.sel')) {
          const first = l.querySelector('.pl-item');
          if (first) chooseItem(l, first, true);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusPills(e.target, -1);
      }
    });
    $('#dlgLen').addEventListener('change', (e) => {
      if (e.target.value === '') return;
      dlg.s.length = +e.target.value;
      syncLen();
    });
    $('#dlgLenSteps').addEventListener('input', (e) => {
      const total = SS.totalSteps(app.project());
      const v = parseInt(e.target.value, 10);
      if (!Number.isFinite(v)) return;
      dlg.s.length = v >= total ? 0 : Math.max(1, v);
      syncLen(true);
    });
    // Jeu : arpégiateur, jouer la piste Accords (les mêmes interrupteurs que dans l'en-tête de la piste)
    $('#dlgArp').addEventListener('change', (e) => {
      dlg.s.arpOn = e.target.checked;
      syncDialog();
    });
    $('#dlgFollow').addEventListener('change', (e) => {
      dlg.s.follow = e.target.checked;
      syncDialog();
    });
    // motif de basse d'une nouvelle piste de basse (js/bassmotifs.js) : « À la main » ou un motif sur la piste Accords
    $('#dlgMotifAll').addEventListener('change', (e) => setDlgMotif(e.target.value || null));
    $('#dlgGm').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      setGmMode(b.dataset.v === 'gm');
    });

    dlg.form.querySelectorAll('.pills-nav').forEach(setupPills);
    $('#dlgName').addEventListener('input', (e) => {
      dlg.s.name = e.target.value;
      dlg.s.nameEdited = true;
    });
    $('#dlgPreview').addEventListener('click', previewDialog);
    $('#dlgCancel').addEventListener('click', () => dlg.el.close('cancel'));
    dlg.form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!dlg.s.name.trim()) dlg.s.name = defaultName();
      dlg.el.close('ok');
    });
    dlg.el.addEventListener('close', () => {
      saveDialogSize();
      const ok = dlg.el.returnValue === 'ok';
      const res = ok ? { ...dlg.s, name: dlg.s.name.trim() } : null;
      if (res && res.motif && !res.editingId && dlg.role === 'bass' && res.type !== 'drum') res.follow = { play: 'motif', motif: res.motif };
      if (res) delete res.motif;
      stopMotifTimers();
      dlg.resolve && dlg.resolve(res);
      dlg.resolve = null;
    });
    // dernière taille de la fenêtre ouverte (la poignée de redimensionnement), gardée à la fermeture
    if (window.ResizeObserver)
      new ResizeObserver(() => {
        if (dlg.el.open && dlg.el.offsetWidth) dlg.lastSize = { w: dlg.el.offsetWidth, h: dlg.el.offsetHeight };
      }).observe(dlg.el);
    // Empêche la barre d'espace de lancer la lecture quand le dialogue est ouvert
    dlg.el.addEventListener('keydown', (e) => e.stopPropagation());
  }

  /* Taille de la fenêtre : retaillable à la souris (coin en bas à droite), gardée d'une ouverture à l'autre. */
  const DLG_SIZE_KEY = 'stepseq.trackDialogSize';
  function restoreDialogSize() {
    let v = null;
    try {
      v = JSON.parse(localStorage.getItem(DLG_SIZE_KEY) || 'null');
    } catch (e) {
      v = null;
    }
    const el = dlg.el;
    if (v && v.w > 0 && v.h > 0 && window.innerWidth > 760) {
      el.style.width = Math.min(v.w, window.innerWidth - 24) + 'px';
      el.style.height = Math.min(v.h, window.innerHeight - 24) + 'px';
    } else {
      el.style.width = '';
      el.style.height = '';
    }
  }
  function saveDialogSize() {
    const o = dlg.openSize;
    const l = dlg.lastSize;
    if (!o || !l || (Math.abs(l.w - o.w) < 4 && Math.abs(l.h - o.h) < 4)) return; // pas retaillée
    try {
      localStorage.setItem(DLG_SIZE_KEY, JSON.stringify({ w: Math.round(l.w), h: Math.round(l.h) }));
    } catch (e) {
      /* stockage indisponible : la taille n'est pas gardée */
    }
  }

  function setColor(c) {
    dlg.s.color = c;
    syncDialog();
  }

  function defaultName() {
    const s = dlg.s;
    if (s.type === 'drum') {
      // « Snare Pop », « Kick TR-808 » ; un numéro si le nom est déjà pris
      const t = SS.DRUM_TYPES.find((d) => d.id === s.sound);
      const base = `${t ? t.label : 'Drum'} ${SS.catalog.drumSourceName(s)}`.trim();
      const names = new Set(app.project().tracks.filter((x) => x.id !== s.editingId).map((x) => x.name));
      if (!names.has(base)) return base;
      let n = 2;
      while (names.has(`${base} ${n}`)) n++;
      return `${base} ${n}`;
    }
    if (s.type === 'synth') {
      const pt = (SS.JUNO_PATCHES || []).find((x) => x.id === s.patch);
      return pt ? pt.name : SS.findAnalog(s.analog).label.replace(/^Roland /, '');
    }
    const gm = gmOn() && SS.trackMidi({ type: 'instrument', family: s.family, instrument: s.instrument, sfv: s.sfv });
    if (gm) return SS.GM_PROGRAMS[gm.program];
    return SS.findInstrument(s.family, s.instrument).label.replace(/\s*\(.*\)$/, '');
  }

  /** La fiche (colonne de droite) du son choisi : nom, source, détail ; variantes d'un instrument, ou la fiche du Juno-106. */
  function fillFiche() {
    const s = dlg.s;
    if (s.type === 'drum') return;
    const { v } = SS.catalog.valueOf(s, { gm: gmOn() });
    const e = SS.catalog.entryOf(v);
    const src = e && SS.catalog.SOURCES[e.src];
    // replaceChildren écrirait « null » : les blocs absents sont retirés
    $('#dlgFiche').replaceChildren(...[
      h('b', { class: 'nt-fiche-name' }, e ? e.name : ''),
      h('div', { class: 'nt-fiche-meta' }, src ? h('span', { class: 'pl-tag', style: `--sc:${src.color}` }, src.label) : null, e && e.detail && !e.song ? h('span', {}, e.detail) : null),
      e && e.song ? h('div', { class: 'nt-fiche-song' }, '★ Dans l’esprit de ', h('i', {}, e.song), h('small', {}, ` · ${e.artist}`)) : null,
      e && e.desc ? h('p', { class: 'nt-fiche-desc' }, e.desc) : null,
      h('small', { class: 'dlg-hint' }, [(SS.catalog.ROLE[dlg.role] || {}).label, e && e.sub && ((SS.catalog.SUBS[dlg.role] || []).find((g) => g.id === e.sub) || {}).label, e && e.styles].filter(Boolean).join(' › '))
    ].filter((x) => x != null));
    const synth = s.type === 'synth';
    $('#dlgSfvHead').hidden = synth;
    $('#dlgSfvList').hidden = synth;
    $('#dlgSynthCard').hidden = !synth;
    if (synth) {
      const syn = SS.findAnalog(s.analog);
      $('#dlgSynthCard').replaceChildren(
        h('div', { class: 'synth-card-head' }, h('b', {}, syn.label, SS.helpTip('Après validation, le bouton « Sound design » de la piste ouvre la façade du synthé : tous ses réglages sont modifiables.', syn.label)), h('small', {}, `${syn.maker} · ${syn.year}`)),
        h('dl', {}, ...syn.specs.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))
      );
    } else fillSfv();
  }

  function autoName() {
    if (dlg.s.nameEdited) return;
    dlg.s.name = defaultName();
    $('#dlgName').value = dlg.s.name;
  }

  /* ---------- Batterie : élément (2e colonne) puis sons de toutes les bibliothèques (js/catalog.js drumEntries) ---------- */
  const DRUM_SRC_LABEL = { live: 'Batteries enregistrées', vcsl: 'Percussions acoustiques', gm: 'General MIDI', tdm: 'Boîtes à rythmes', mrid: 'Mridangam', dirt: 'Dirt-Samples' };
  const DRUM_CHAR = { ac: ['Acoustique', 'var(--c-green)'], el: ['Électronique', 'var(--c-violet)'], mx: ['Mixte', 'var(--c-amber)'] };
  let drumLibsP = null;
  /** Charge une fois les bibliothèques de batterie : banques de chacune, et boîtes à rythmes par élément. */
  function loadDrumLibs() {
    if (!drumLibsP) {
      const banks = (lib) => SS.audio.drumBanks(lib).catch(() => []);
      drumLibsP = Promise.all([
        Promise.all(SS.DRUM_TYPES.map((t) => SS.audio.drumMachines(t.id).catch(() => []))),
        banks('live'), banks('vcsl'), banks('dirt'), banks('mrid'),
      ]).then(([tdm, live, vcsl, dirt, mrid]) => {
        if (!tdm.some((x) => x.length) && !live.length) toast('Impossible de charger les bibliothèques de batterie (connexion internet requise).');
        return { tdmByEl: Object.fromEntries(SS.DRUM_TYPES.map((t, i) => [t.id, tdm[i]])), live, vcsl, dirt, mrid };
      });
      drumLibsP.then((L) => (L.tdmByEl.bd.length ? null : (drumLibsP = null))); // échec réseau : on réessaiera
    }
    return drumLibsP;
  }
  /** Sons d'un élément, filtrés par caractère et source (sans la recherche). */
  function drumList(el) {
    const L = dlg.drumLibs;
    if (!L) return [];
    const all = SS.catalog.drumEntries(el, { ...L, tdm: L.tdmByEl[el] || [] }, { gm: gmOn() });
    return all.filter((e) => (dlg.drumChar === 'all' || e.char === dlg.drumChar) && (dlg.drumSrc === 'all' || e.src === dlg.drumSrc));
  }
  const drumValue = (s) => `${s.source || 'tdm'}|${(s.source || 'tdm') === 'tdm' ? s.machine : s.bank}`;

  /** Batterie : (re)charge les bibliothèques puis remplit l'élément et la liste des sons. */
  async function refreshDrum(preview) {
    if (!dlg.drumLibs) {
      fillList($('#dlgDrumList'), [], null, 'Chargement…');
      dlg.drumLibs = await loadDrumLibs();
    }
    if (dlg.s.type !== 'drum') return;
    fillSubs();
    fillDrumList(false);
    await refreshVariants(preview);
  }

  /** Choisit un élément (kick, snare…) : on garde la même source et le même kit quand ils l'ont. */
  async function setDrumElement(el) {
    const s = dlg.s;
    const prev = { src: s.source || 'tdm', machine: s.machine, kit: String(s.bank || '').replace(/_[^_]+$/, '') };
    s.sound = el;
    const list = drumList(el);
    const same = (e) => e.src === prev.src && (prev.src === 'tdm' ? e.id === prev.machine : prev.src === 'live' ? e.id === `${prev.kit}_${el}` : false);
    const pick = list.find(same) || list.find((e) => e.src === prev.src) || list[0];
    if (pick) pickDrum(pick.v, false);
    fillSubs();
    fillDrumList(false);
    syncDialog();
    await refreshVariants(true);
  }

  /** Règle la piste sur un son de batterie « source|id ». */
  function pickDrum(v, user) {
    const i = v.indexOf('|');
    const src = v.slice(0, i);
    const id = v.slice(i + 1);
    const s = dlg.s;
    s.source = src;
    if (src === 'tdm') s.machine = id;
    else s.bank = id;
    s.variant = 0;
    autoName();
    fillDrumFiche();
    if (user) refreshVariants(true);
  }

  /** Liste des sons de l'élément : regroupés par bibliothèque, avec le caractère de chaque son. */
  function fillDrumList(keepSel) {
    const s = dlg.s;
    const el = s.sound || 'bd';
    const q = $('#dlgSearch').value.trim().toLowerCase();
    const all = drumList(el);
    const list = all.filter((e) => !q || `${e.name} ${e.detail} ${e.id} ${DRUM_SRC_LABEL[e.src]}`.toLowerCase().includes(q));
    let cur = drumValue(s);
    // le son en cours n'est pas dans la liste (filtre, autre élément) : le premier de la liste est pris
    if (keepSel && list.length && !list.some((e) => e.v === cur)) {
      pickDrum(list[0].v, false);
      cur = list[0].v;
      refreshVariants(true);
    }
    const entries = [];
    let last = null;
    list.forEach((e) => {
      if (e.src !== last) {
        // le caractère de la bibliothèque dans son titre (Dirt-Samples le dit son par son)
        const ch = e.src === 'dirt' || dlg.drumChar !== 'all' ? '' : ` · ${DRUM_CHAR[e.char][0]}`;
        entries.push({ group: `${DRUM_SRC_LABEL[e.src]} · ${list.filter((x) => x.src === e.src).length}${ch}` });
        last = e.src;
      }
      entries.push({ v: e.v, label: e.name, meta: e.detail || null, tag: dlg.drumChar === 'all' && e.src === 'dirt' ? { label: DRUM_CHAR[e.char][0], color: DRUM_CHAR[e.char][1] } : null });
    });
    $('#dlgDrumCount').textContent = list.length ? `${list.length} son${list.length > 1 ? 's' : ''}` : '';
    fillList($('#dlgDrumList'), entries, cur, dlg.drumLibs ? 'Aucun son pour cet élément' : 'Chargement…');
    fillDrumFiche();
  }

  /** Fiche du son de batterie choisi : élément, nom, bibliothèque, caractère. */
  function fillDrumFiche() {
    const s = dlg.s;
    const el = SS.DRUM_TYPES.find((t) => t.id === s.sound) || SS.DRUM_TYPES[0];
    const L = dlg.drumLibs;
    const e = L && SS.catalog.drumEntries(el.id, { ...L, tdm: L.tdmByEl[el.id] || [] }).find((x) => x.v === drumValue(s));
    const ch = e && DRUM_CHAR[e.char];
    $('#dlgDrumFiche').replaceChildren(
      ...[
        h('b', { class: 'nt-fiche-name' }, `${el.label} · ${e ? e.name : drumValue(s).split('|')[1]}`),
        h('div', { class: 'nt-fiche-meta' }, ch ? h('span', { class: 'pl-tag', style: `--sc:${ch[1]}` }, ch[0]) : null, h('span', {}, DRUM_SRC_LABEL[s.source || 'tdm'] || '')),
        e && e.detail ? h('small', { class: 'dlg-hint' }, e.detail) : null,
      ].filter((x) => x != null)
    );
  }

  /** 2e colonne : les éléments de la batterie, ou les familles du rôle (Pianos électriques, Clavecins…). */
  function fillSubs() {
    const box = $('#dlgSubs');
    const isDrum = dlg.s.type === 'drum';
    $('#dlgSubLbl').textContent = isDrum ? 'Élément' : 'Famille';
    let items;
    let cur;
    if (isDrum) {
      cur = dlg.s.sound || 'bd';
      items = SS.DRUM_TYPES.map((t) => ({ id: t.id, label: t.label, n: dlg.drumLibs ? drumList(t.id).length : '', pick: () => dlg.s.sound !== t.id && setDrumElement(t.id) }));
    } else {
      const gm = gmOn();
      const all = SS.catalog.soundsOf(dlg.role, { gm }).filter((e) => dlg.src === 'all' || e.src === dlg.src);
      const fams = SS.catalog.familiesOf(dlg.role, all);
      const nFam = all.filter((e) => e.song).length;
      if (dlg.fam === 'famous' ? !nFam : dlg.fam && !fams.some((f) => f.id === dlg.fam)) dlg.fam = null;
      cur = dlg.fam || 'all';
      const set = (id) => () => {
        dlg.fam = id === 'all' ? null : id;
        fillSubs();
        fillSounds();
        syncDialog();
      };
      items = [{ id: 'all', label: 'Tout', n: all.length }, ...fams, ...(nFam ? [{ id: 'famous', label: '★ Sons célèbres', n: nFam }] : [])].map((f) => ({ ...f, pick: set(f.id) }));
    }
    box.replaceChildren(
      ...items.map((it) =>
        h('button', { type: 'button', 'data-v': it.id, class: (it.id === cur ? 'active' : '') + (it.n === 0 ? ' nt-empty' : ''), onclick: it.pick }, h('span', { class: 'nt-src-l' }, it.label), h('small', { class: 'nt-role-n' }, String(it.n)))
      )
    );
    rovePills(box);
  }

  async function refreshVariants(preview) {
    const s = dlg.s;
    let list = [];
    if ((s.source || 'tdm') === 'tdm') list = s.machine ? await SS.audio.drumVariants(s.machine, s.sound).catch(() => []) : [];
    else list = s.bank ? await SS.audio.bankVariants(s.source, s.bank).catch(() => []) : [];
    if (dlg.s.variant >= list.length) dlg.s.variant = 0;
    fillList(
      $('#dlgVariantList'),
      list.map((url, i) => ({ v: i, label: String(i + 1), meta: SS.LAYERED_DRUM_LIBS && SS.LAYERED_DRUM_LIBS.has(s.source) && list.length === 5 ? ['pp', 'p', 'mf', 'f', 'ff'][i] : s.source === 'gm' ? SS.gmDrumKitLabel(url.split('/').pop()) : decodeURIComponent(url.split('/').pop()).replace(/\.(wav|mp3|ogg|flac|aiff?)$/i, '') })),
      dlg.s.variant,
      'Aucun son'
    );
    $('#dlgVariantCount').textContent = list.length ? String(list.length) : '';
    // batteries enregistrées : chaque coup joue le niveau de frappe de sa vélocité
    const layered = SS.LAYERED_DRUM_LIBS && SS.LAYERED_DRUM_LIBS.has(s.source);
    $('#dlgVariantLabel').replaceChildren(layered ? 'Frappe' : 'Variante', layered ? SS.helpTip('Le niveau de frappe suit la vélocité de chaque note : doux en haut de la liste, fort en bas.', 'Frappe') : '');
    if (preview) previewSoon();
  }

  /** Sons du rôle choisi (filtrés par source), ou résultats de la recherche dans tous les rôles. */
  function fillSounds() {
    const q = $('#dlgSearch').value.trim().toLowerCase();
    const gm = gmOn();
    const ent = (e) => ({ v: e.v, label: e.name, meta: e.detail || null, tag: SS.catalog.SOURCES[e.src], title: e.orig && e.orig !== e.name ? `${e.orig}${e.title ? ' · ' + e.title : ''}` : e.title });
    const { v: cur } = SS.catalog.valueOf(dlg.s, { gm });
    const sel = $('#dlgSrc');
    let entries;
    if (q) {
      entries = [];
      let n = 0;
      SS.catalog.search(q, { gm }).forEach((g) => {
        entries.push({ group: g.role.label }, ...g.entries.map(ent));
        n += g.entries.length;
      });
      $('#dlgSndLabel').textContent = 'Recherche';
      $('#dlgSndCount').textContent = `${n} trouvé${n > 1 ? 's' : ''}`;
      sel.hidden = true;
    } else {
      const all = SS.catalog.soundsOf(dlg.role, { gm });
      const srcs = SS.catalog.SOURCE_ORDER.filter((k) => all.some((e) => e.src === k));
      if (dlg.src !== 'all' && !srcs.includes(dlg.src)) dlg.src = 'all';
      const bySrc = all.filter((e) => dlg.src === 'all' || e.src === dlg.src);
      // famille choisie dans la 2e colonne (ou les sons célèbres du synthé intégré)
      const famOf = (e) => SS.catalog.familyOf(dlg.role, e);
      const list = bySrc.filter((e) => !dlg.fam || (dlg.fam === 'famous' ? e.song : famOf(e) === dlg.fam));
      // « Tout » : regroupés par famille, dans l'ordre de la colonne
      const fams = dlg.fam ? [] : SS.catalog.familiesOf(dlg.role, bySrc);
      entries = fams.length ? fams.flatMap((f) => [{ group: f.label }, ...list.filter((e) => famOf(e) === f.id).map(ent)]) : list.map(ent);
      const famLabel = dlg.fam === 'famous' ? '★ Sons célèbres' : dlg.fam && (SS.catalog.familiesOf(dlg.role, bySrc).find((f) => f.id === dlg.fam) || {}).label;
      $('#dlgSndLabel').textContent = famLabel || (SS.catalog.ROLE[dlg.role] || {}).label || 'Sons';
      $('#dlgSndCount').textContent = `${list.length} son${list.length > 1 ? 's' : ''}`;
      sel.hidden = srcs.length < 2;
      sel.replaceChildren(
        h('option', { value: 'all' }, `Toutes les sources (${all.length})`),
        ...srcs.map((k) => h('option', { value: k }, `${SS.catalog.SOURCES[k].label} (${all.filter((e) => e.src === k).length})`))
      );
      sel.value = dlg.src;
    }
    fillList($('#dlgSndList'), entries, cur, 'Aucun son trouvé');
  }

  /** Choisit un rôle : la batterie, ou un rôle de sons (le son en cours reste choisi s'il en fait partie, sinon le premier du rôle). */
  function setRole(id) {
    const b = $(`#dlgRoles button[data-v="${id}"]`);
    if (!b || b.disabled) return;
    $('#dlgSearch').value = '';
    dlg.role = id;
    dlg.src = 'all';
    dlg.fam = null;
    if (id === 'drums') {
      dlg.s.type = 'drum';
      if (gmOn()) toGmState();
      autoName();
      syncDialog();
      refreshDrum(true);
      return;
    }
    const gm = gmOn();
    const list = SS.catalog.soundsOf(id, { gm });
    const { v, role } = SS.catalog.valueOf(dlg.s, { gm });
    if (dlg.s.type === 'drum' || role !== id || !list.some((e) => e.v === v)) {
      if (list.length) applySound(list[0].v);
    }
    autoName();
    fillSubs();
    fillSounds();
    fillFiche();
    syncDialog();
  }

  /** Règle la piste sur le son d'une valeur du catalogue (« i:… », « j:… », « p… »). */
  function applySound(v) {
    const st = SS.catalog.stateOf(v);
    if (st.type === 'synth') Object.assign(dlg.s, { type: 'synth', analog: st.analog, patch: st.patch });
    else {
      Object.assign(dlg.s, st, { type: 'instrument' });
      if (!/^p\d+$/.test(v)) dlg.s.sfv = 0;
    }
  }
  /** Clic ou flèches dans la liste des sons : le son est choisi et joué ; une recherche peut changer de rôle. */
  function pickSound(v) {
    applySound(v);
    const { role } = SS.catalog.valueOf(dlg.s, { gm: gmOn() });
    if (role !== dlg.role && !$('#dlgSearch').value.trim()) fillSounds();
    if (role !== dlg.role) {
      dlg.role = role;
      dlg.fam = null;
      fillSubs();
    }
    fillFiche();
    autoName();
    syncDialog();
    previewSoon();
  }

  /** Longueurs proposées (en mesures, selon le projet) en liste déroulante + saisie libre en pas. */
  function fillLen() {
    const p = app.project();
    const spb = SS.stepsPerBar(p);
    const total = SS.totalSteps(p);
    const opts = [{ v: 0, label: `Comme le projet (${p.bars} mes.)` }];
    const half = spb / 2;
    if (Number.isInteger(half)) opts.push({ v: half, label: '½ mesure' });
    [1, 2, 4, 8, 16, 32].filter((b) => b * spb < total).forEach((b) => opts.push({ v: b * spb, label: `${b} mes.` }));
    $('#dlgLen').replaceChildren(
      ...opts.map((o) => h('option', { value: String(o.v) }, o.label)),
      h('option', { value: '', disabled: true }, 'Autre (en pas)')
    );
    $('#dlgLenSteps').max = total;
    syncLen();
  }

  function syncLen(fromInput) {
    const total = SS.totalSteps(app.project());
    const len = dlg.s.length || 0;
    const sel = $('#dlgLen');
    sel.value = [...sel.options].some((o) => o.value === String(len)) ? String(len) : '';
    if (!fromInput) $('#dlgLenSteps').value = len || total;
  }

  /** Variantes : soundfont (les gm_* de strudel existent en plusieurs banques) ou échantillon Dirt-Samples. */
  function fillSfv() {
    const inst = SS.findInstrument(dlg.s.family, dlg.s.instrument);
    const files = inst.files || [];
    if (dlg.s.sfv >= files.length) dlg.s.sfv = 0;
    // mode General MIDI : seulement les variantes qui jouent le programme choisi (gm_piano en regroupe quatre)
    const prog = gmOn() && inst.midi != null ? SS.gmProgramOfFile(files[dlg.s.sfv]) : null;
    fillList(
      $('#dlgSfvList'),
      files.map((f, i) => ({ f, i })).filter((x) => prog == null || SS.gmProgramOfFile(x.f) === prog).map(({ f, i }) => {
        // gm_piano regroupe les programmes GM 1 à 4 : on indique celui de chaque variante
        const prog = inst.midi != null ? SS.gmProgramOfFile(f) : null;
        const gm = prog != null && prog !== inst.midi ? `GM ${prog + 1}` : '';
        return { v: i, label: `${i + 1} — ${SS.variantLabel(inst, f)}`, meta: [i === 0 ? 'par défaut' : '', gm].filter(Boolean).join(' · ') };
      }),
      dlg.s.sfv,
      'Une seule variante'
    );
  }

  /** Rôle permis : en modification, une piste de batterie reste batterie (et inversement) ; le sélecteur de Band limite les types. */
  function roleAllowed(id) {
    const s = dlg.s;
    const drum = id === 'drums';
    if (s.editingId && drum !== (s.type === 'drum')) return false;
    if (dlg.types && (drum ? !dlg.types.includes('drum') : !dlg.types.some((t) => t === 'instrument' || t === 'synth'))) return false;
    return true;
  }

  function setDlgMotif(id) {
    dlg.s.motif = id;
    syncMotifRow();
    if (id && !SS.audio.isPlaying()) {
      // écoute du motif sur un accord de La mineur, au tempo du projet
      const fake = dialogFake();
      const sd = 60 / SS.tempoOf(app.project()) / 4;
      const bl = SS.stepsPerBar(app.project()); // pas par mesure du morceau (12 en 3/4 et 6/8)
      const sp = [{ step: 0, len: bl, bar: 0, chord: { rootPc: 9, type: 'min', tok: 'Am' } }, { step: bl, len: bl, bar: 1, chord: { rootPc: 5, type: 'maj', tok: 'F' } }];
      stopMotifTimers();
      motifTimers = SS.bandSong.bassEvents(sp, id, () => 0.5, [9, 11, 0, 2, 4, 5, 7], { spb: bl, beat: SS.bandSong.beatOf(app.project().timeSig) }).map((e) => setTimeout(() => SS.audio.preview(fake, e.notes[0], Math.max(0.08, e.len * sd * 0.9), { velocity: e.vel }), (e.step + (e.shift || 0)) * sd * 1000));
    }
  }
  /** Ligne « Motif » de la fenêtre : nouvelle piste de basse seulement. */
  function syncMotifRow() {
    const M = SS.bassMotifs;
    const show = !!M && !dlg.s.editingId && dlg.s.type !== 'drum' && dlg.role === 'bass';
    $('#dlgMotifRow').hidden = !show;
    if (!show) return;
    const cur = dlg.s.motif || null;
    const ts = app.project().timeSig || [4, 4];
    const sig = `${ts[0]}/${ts[1]}`; // 3/4 et 6/8 ont tous deux 12 pas : la mesure choisit les motifs
    const PICK = { '4/4': M.PICKS, '3/4': ['valse', 'valsepop', 'valsejazz'], '6/8': ['ballade68', 'galop68', 'tarentelle'], '12/8': ['slow128', 'shuffle128', 'boogie128'] };
    const meterOK = (id) => !SS.bandSong || !SS.bandSong.meterOK || sig === '4/4' || SS.bandSong.meterOK('bass', id, sig);
    $('#dlgMotifs').replaceChildren(
      ...[null, ...(PICK[sig] || ['whole', 'quarter', '8'])].map((id) =>
        h('button', { type: 'button', role: 'radio', 'aria-checked': String(cur === id), class: 'nt-motif-card' + (cur === id ? ' on' : ''), 'data-id': id || '', onclick: () => setDlgMotif(id) }, h('span', { class: 'mot-name' }, id ? M.name(id) : 'À la main'), id ? h('span', { class: 'mot-draw', html: M.svg(id) }) : null)
      ),
      SS.helpTip('La basse joue ce motif sur les accords de la piste Accords, scène par scène (bouton MOTIF de la piste pour en changer). « À la main » : vous écrivez les notes.', 'Motif')
    );
    const sel = $('#dlgMotifAll');
    const meter = String(SS.stepsPerBar(app.project()));
    if (!sel.options.length || sel.dataset.spb !== sig) {
      sel.dataset.spb = sig; // liste refaite quand la mesure du morceau change
      sel.replaceChildren();
      sel.append(
        h('option', { value: '' }, 'Tous les motifs…'),
        ...M.GROUPS.filter((g) => (g[0] === 'ternary') === (meter !== '16'))
          .map((g) => [g, M.inGroup(g[0]).filter((id) => M.fits(id, +meter) && meterOK(id))])
          .filter(([, ids]) => ids.length)
          .map(([g, ids]) => h('optgroup', { label: g[1] }, ids.map((id) => h('option', { value: id }, M.name(id)))))
      );
    }
    sel.value = cur && !(PICK[sig] || M.PICKS).includes(cur) ? cur : '';
  }

  function syncDialog() {
    const s = dlg.s;
    const isDrum = s.type === 'drum';
    const gm = gmOn();
    const searching = !!$('#dlgSearch').value.trim();
    $('#dlgRoles').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.v === dlg.role && !(searching && !isDrum));
      b.disabled = !roleAllowed(b.dataset.v);
      const n = b.dataset.v === 'drums' ? '' : SS.catalog.soundsOf(b.dataset.v, { gm }).length;
      b.querySelector('.nt-role-n').textContent = n ? String(n) : '';
    });
    $('#dlgGm').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === (gm ? 'gm' : 'all')));
    $('#dlgGmHint').hidden = !gm;
    $('#dlgSearch').placeholder = isDrum
      ? '🔍 Filtrer les sons de l’élément (pop, 808, linn, conga…)'
      : gm ? '🔍 Chercher un programme General MIDI (nom ou numéro : piano, 81…)' : '🔍 Chercher un son dans tous les rôles (cordes, rhodes, sax, A36…)';
    $('#dlgDrum').hidden = !isDrum;
    $('#dlgSnd').hidden = isDrum;
    $('#dlgCatRow').classList.toggle('off', isDrum);
    $('#dlgCatRow').hidden = isDrum; // une piste de batterie joue des coups : ni arpège ni accords
    $('#dlgArp').checked = !!s.arpOn;
    $('#dlgFollow').checked = !!s.follow;
    $('#dlgDrumChar').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === dlg.drumChar));
    const dsel = $('#dlgDrumSrc');
    if (!dsel.options.length) dsel.append(h('option', { value: 'all' }, 'Toutes les sources'), ...SS.catalog.DRUM_SRC_ORDER.map((k) => h('option', { value: k }, DRUM_SRC_LABEL[k])));
    if (gm) dlg.drumSrc = 'all';
    dsel.value = dlg.drumSrc;
    dsel.disabled = gm;
    $('#dlgDrumChar').hidden = gm;
    $('#dlgColors').querySelectorAll('.swatch').forEach((b) => b.classList.toggle('active', b.dataset.c === s.color));
    dlg.colorInput.value = s.color;
    dlg.form.querySelectorAll('.pills-nav').forEach(rovePills);
    syncMotifRow();
  }

  /** Piste fictive du son choisi dans la fenêtre, pour les écoutes. */
  function dialogFake() {
    const s = dlg.s;
    const synth = s.type === 'synth';
    const family = synth ? 'analog' : s.family;
    return synth
      ? { ...s, type: 'instrument', id: null, family, instrument: s.analog, junoPatch: s.patch, octave: SS.findFamily(family).octave, chord: 'min' }
      : { ...s, id: null, octave: SS.findFamily(s.family).octave, chord: 'min' };
  }

  function previewDialog() {
    const s = dlg.s;
    const synth = s.type === 'synth';
    const family = synth ? 'analog' : s.family;
    const fake = dialogFake();
    if (s.type === 'drum') return SS.audio.preview(fake);
    if (s.arpOn) {
      // l'arpégiateur joue l'accord : on lui donne l'accord
      const root = (SS.findFamily(family).octave + 1) * 12;
      return SS.audio.preview(fake, SS.chordNotes(root, 'min'));
    }
    if (dlg.role === 'bass' && s.motif && SS.bassMotifs) return setDlgMotif(s.motif); // le motif choisi
    playDialogPhrase(fake);
  }

  /**
   * Phrase d'essai adaptée au rôle du son (js/previewphrase.js) : riff de basse, accords, grattage, nappe tenue,
   * mélodie, arpège… au tempo du projet. Chaque clic arrête la phrase précédente.
   */
  function playDialogPhrase(fake) {
    const P = SS.previewPhrase;
    const role = dlg.role || 'synth';
    const inst = dlg.s.type === 'instrument' && SS.findInstrument(dlg.s.family, dlg.s.instrument);
    const kind = P.kindOf(role, inst && inst.sub);
    const fam = (SS.catalog.ROLE[role] || {}).families || [];
    const octave = SS.findFamily(fam[0] || fake.family).octave;
    const sd = 60 / SS.tempoOf(app.project()) / 4;
    const notes = P.notes(kind, (octave + 1) * 12, sd);
    stopMotifTimers();
    const ctl = new AbortController();
    motifTimers = [{ abort: () => ctl.abort() }];
    // les notes d'un même instant partent ensemble (accord : une voix par note, le glide relie les rangs)
    const groups = new Map();
    notes.forEach((n) => (groups.get(n.at) || groups.set(n.at, []).get(n.at)).push(n));
    SS.audio.preparePreview(fake, [...new Set(notes.map((n) => n.midi))]).then(() => {
      if (ctl.signal.aborted) return;
      groups.forEach((g, at) =>
        motifTimers.push(setTimeout(() => SS.audio.preview(fake, g.map((n) => n.midi), g[0].dur, { velocity: g[0].vel, signal: ctl.signal }), at * 1000))
      );
    });
  }

  /* ---------- Mode General MIDI (project.gm) ---------- */
  const gmOn = () => !!(app && app.project().gm);

  /** Remplace le son choisi par son équivalent General MIDI (instrument, synthé ou drum). */
  function toGmState() {
    const s = dlg.s;
    if (s.type === 'synth') {
      Object.assign(s, SS.midi.gmEquivalent({ type: 'synth', analog: s.analog, patch: s.patch }), { type: 'instrument' });
    } else if (s.type === 'instrument') {
      Object.assign(s, SS.midi.gmEquivalent({ type: 'instrument', family: s.family, instrument: s.instrument, sfv: s.sfv }));
    } else if (s.source !== 'gm') {
      const g = SS.midi.gmEquivalent({ type: 'drum', source: s.source || 'tdm', sound: s.sound, bank: s.bank, machine: s.machine });
      Object.assign(s, { source: 'gm', bank: g.bank, variant: 0 });
    }
  }

  /** Active ou coupe le mode General MIDI du projet (réglage partagé avec Band). */
  function setGmMode(on) {
    if (gmOn() === on) return;
    const p = app.project();
    if (on) p.gm = true;
    else delete p.gm;
    app.changed();
    renderAll(); // badges GM de la liste des pistes
    if (on) toGmState();
    if (dlg.s.type !== 'drum') dlg.role = SS.catalog.valueOf(dlg.s, { gm: on }).role;
    dlg.src = 'all';
    dlg.fam = null;
    $('#dlgSearch').value = '';
    autoName();
    fillSubs();
    fillSounds();
    fillFiche();
    syncDialog();
    if (dlg.s.type === 'drum') refreshDrum(false);
  }

  /**
   * Ouvre le dialogue. `track` = piste existante à modifier (ou undefined). Résout avec les options ou null.
   * `init` (sélecteur, utilisé par la fenêtre Band) : { state: réglages de départ, types: types permis,
   * title, okLabel }. Le dialogue sert alors à choisir un son sans créer de piste.
   */
  function openTrackDialog(track, init) {
    SS.audio.ensureCtx();
    const p = app.project();
    const usedColors = p.tracks.map((t) => t.color);
    const freeColor = SS.COLORS.find((c) => !usedColors.includes(c)) || SS.COLORS[p.tracks.length % SS.COLORS.length];
    dlg.s = track
      ? {
          editingId: track.id,
          type: SS.isAnalog(track) ? 'synth' : track.type,
          name: track.name,
          nameEdited: true,
          color: track.color,
          source: track.source || 'tdm',
          sound: track.sound || 'bd',
          machine: track.machine || SS.DEFAULT_MACHINE,
          bank: track.bank,
          variant: track.variant || 0,
          arpOn: SS.arpOn(track),
          follow: SS.follows(track),
          family: SS.isAnalog(track) ? 'bass' : track.family || 'bass',
          instrument: SS.isAnalog(track) ? SS.findFamily('bass').instruments[0].id : track.instrument || SS.findFamily('bass').instruments[0].id,
          analog: SS.isAnalog(track) ? track.instrument : SS.ANALOG_SYNTHS[0].id,
          patch: track.junoPatch || SS.JUNO_PATCHES[0].id,
          sfv: track.sfv || 0,
          length: track.length && track.length < SS.totalSteps(p) ? track.length : 0,
        }
      : {
          editingId: null,
          type: 'drum',
          name: '',
          nameEdited: false,
          color: freeColor,
          source: 'tdm',
          sound: 'bd',
          machine: SS.DEFAULT_MACHINE,
          bank: null,
          variant: 0,
          arpOn: false,
          follow: false,
          family: 'bass',
          instrument: SS.findFamily('bass').instruments[0].id,
          analog: SS.ANALOG_SYNTHS[0].id,
          patch: SS.JUNO_PATCHES[0].id,
          sfv: 0,
          length: 0,
        };
    dlg.types = (init && init.types) || null;
    dlg.form.classList.toggle('dlg-picker', !!init);
    if (init && init.state) {
      const st = { ...init.state };
      Object.keys(st).forEach((k) => st[k] == null && delete st[k]);
      Object.assign(dlg.s, st);
      if (st.category === 'arp' && st.arpOn == null) dlg.s.arpOn = true; // ancienne catégorie Arpège
      if (st.instrument && !st.family) dlg.s.family = SS.locateInstrument(null, st.instrument).family.id;
      if (dlg.s.type === 'synth' && !st.instrument) dlg.s.instrument = SS.findFamily(dlg.s.family).instruments[0].id;
      if (st.name) dlg.s.nameEdited = true;
    }
    if (gmOn() && !track) toGmState();
    if (dlg.s.type === 'drum') dlg.s.sound = SS.catalog.drumElementOf(dlg.s);
    dlg.role = SS.catalog.valueOf(dlg.s, { gm: gmOn() }).role;
    dlg.src = 'all';
    dlg.fam = null;
    dlg.drumChar = 'all';
    dlg.drumSrc = 'all';
    restoreDialogSize();
    $('#dlgTitle').textContent = (init && init.title) || (track ? 'Modifier la piste' : 'Nouvelle piste');
    $('#dlgOk').textContent = (init && init.okLabel) || (track ? 'Appliquer' : 'Valider');
    $('#dlgName').value = dlg.s.name;
    $('#dlgSearch').value = '';
    autoName();
    fillSubs();
    fillSounds();
    fillFiche();
    fillLen();
    syncDialog();
    refreshDrum(false);
    dlg.el.returnValue = '';
    dlg.el.showModal();
    dlg.openSize = { w: dlg.el.offsetWidth, h: dlg.el.offsetHeight };
    dlg.lastSize = dlg.openSize;
    // le clavier part de la liste principale (le nom reste à un Maj+Tab)
    requestAnimationFrame(() => $(dlg.s.type === 'drum' ? '#dlgDrumList' : '#dlgSndList').focus());
    return new Promise((resolve) => (dlg.resolve = resolve));
  }

  /* ------------------------------------------------------------------ */

  function init(appApi) {
    app = appApi;
    const fp = $('#followPlay');
    if (fp) {
      fp.checked = follow.on;
      fp.addEventListener('change', (e) => setFollow(e.target.checked));
    }
    initDialog();
    initSelection();
    initZoom();
  }

  function initSelection() {
    document.addEventListener(
      'pointermove',
      (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
      },
      { passive: true }
    );
    // clic dans le vide (fond, en-têtes, règle) : tout désélectionner
    // (sauf sur les barres de défilement de l'espace de travail, qui servent à naviguer)
    const ws = $('#workspace');
    ws.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !sel) return;
      if (e.target.closest('button, input, select, label, a, .grid, .roll, .th-name, .th-grip, .len-handle')) return;
      if (e.target === ws) {
        const r = ws.getBoundingClientRect();
        // barre classique : hors de la zone utile ; barre superposée (macOS) : bande de 18 px le long des bords
        const x = e.clientX - r.left - ws.clientLeft;
        const y = e.clientY - r.top - ws.clientTop;
        const onScrollbar = x >= ws.clientWidth - 18 || y >= ws.clientHeight - 18;
        if (onScrollbar) return;
      }
      setSelection(null);
    });
    const on = (id, fn) => $(id) && $(id).addEventListener('click', fn);
    on('#selMode', () => setSelectMode(!selectMode));
    on('#selCopy', () => copySelection());
    on('#selCut', () => copySelection({ cut: true }));
    on('#selPaste', () => paste());
    on('#selDup', duplicateSelection);
    on('#selQuant', quantizeSelection);
    on('#quantizeBtn', () => {
      SS.setQuantize(!SS.quantizeOn());
      syncQuantizeBtn();
      SS.live?.syncUi?.();
      toast(SS.quantizeOn() ? 'Quantize activé : les notes jouées ou importées arrivent alignées sur la grille' : 'Quantize coupé : le petit décalage du jeu est gardé', 2400);
    });
    syncQuantizeBtn();
    on('#selDel', deleteSelection);
    if ($('#selXform'))
      $('#selXform').addEventListener('change', (e) => {
        const v = e.target.value;
        e.target.value = '';
        if (v) transformSelection(v);
        e.target.blur();
      });
    on('#selClear', () => setSelection(null));
    updateSelBar();
  }

  return {
    init,
    renderAll,
    renderTrack,
    renderChordLane,
    updateKeyButton,
    openKeyPicker,
    refreshScene,
    paint,
    setPlayhead,
    toast,
    openTrackDialog,
    trackSubtitle,
    handleKey,
    clearSelection: () => setSelection(null),
    activeTrack,
  };
})();
