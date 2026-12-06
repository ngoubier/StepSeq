/*
 * Assistant « Nouvelle chanson » : relire la Grille (bascule Grille → Assistant : pistes et musiciens, fenêtre de
 * relecture, pistes verrouillées dans l'écoute) et ouvrir l'assistant sur une chanson vide.
 * Sorti de js/band.js sans changement de comportement : SS.bandGridRead(ctx) reçoit au premier usage les outils et l'état
 * de l'assistant (app est lu à chaque appel : app() ) et rend les fonctions que band.js appelle.
 */
window.SS = window.SS || {};
SS.bandGridRead = (ctx) => {
  const { clone, spec, BS, parseForm, S, TEMPO_MAX, TEMPO_MIN, tempoKey, film, SEC_STATE, FORM_MAX, specEff, fillGrid, SPB, repeatFit, musicians, app, dropListen, refresh, renderWiz, saveDraft, songKey, tempo, secName, grooveVals, HM, h, hideConfirm, createWizSong, group, musState, gridInstruments, BG, wizCols, noteWizard, soundOf, isSmp, LID, muById, wizSong, leave, resetAdd, show, draftStart, $ } = ctx;

  /* ---------- Relire la grille (bascule Grille → Assistant) ----------
   * En revenant dans l'assistant, si la grille a changé depuis son dernier passage (empreinte gridSig, js/gridsync.js
   * projectSig), la fenêtre « Reprendre la grille dans l'assistant » propose de reprendre tempo, tonalités, accords,
   * émotions, scènes et arrangement, swing (cases à cocher), et, piste par piste, de laisser l'assistant la jouer ou de la
   * verrouiller 🔒 : une piste verrouillée garde ses notes telles quelles (transposées si la tonalité change), s'entend dans
   * l'écoute de l'assistant et reste dans la grille à la création ; le musicien qui la jouait se tait.
   * Ce qui est repris est gardé (S.wiz.gridRead) et réappliqué si l'on change d'inspiration (les sections changent).
   * S.wiz.locks : { idPiste: { key: suit la tonalité } } (pistes de la grille). */
  const SEC_GUESS = [[/intro/i, 'intro'], [/pr[ée].?refrain|pre.?chorus/i, 'pre'], [/refrain|chorus|hook/i, 'chorus'], [/couplet|verse/i, 'verse'], [/pont|bridge/i, 'bridge'], [/break/i, 'break'], [/mont[ée]e|build/i, 'build'], [/drop/i, 'drop'], [/solo/i, 'solo'], [/outro|fin\b/i, 'outro']];
  const READ_ITEMS = ['tempo', 'key', 'chords', 'emo', 'struct', 'groove'];
  /** Ce que la grille dit de la chanson (sans les pistes). */
  function readGrid(p) {
    const scenes = (p.scenes || []).map((sc) => ({
      id: sc.id,
      name: sc.name,
      bars: sc.bars,
      key: sc.key ? { tonic: sc.key.tonic, mode: sc.key.mode } : null,
      emotion: sc.emotion || null,
      chords: sc.grid && sc.grid.initialized !== false && sc.grid.chords && sc.grid.chords.length ? clone(sc.grid.chords) : null,
      pedals: sc.grid && sc.grid.pedals && sc.grid.pedals.length ? clone(sc.grid.pedals) : null,
      sec: sc.sec || null,
    }));
    const song = (p.song || []).map((b) => ({ i: scenes.findIndex((x) => x.id === b.scene), repeat: b.repeat || 1 })).filter((b) => b.i >= 0);
    const g = p.groove || {};
    const swing = g.res ? Math.round(Math.max(0, Math.min(100, (((g.swing ?? 0.5) - 0.5) / 0.25) * 100))) : 0;
    return { tempo: p.tempo, sig: (p.timeSig || [4, 4]).join('/'), scenes, song, groove: { swing, human: Math.round(Math.max(0, Math.min(100, (g.human ?? 0) * 100))) } };
  }
  /** Section de l'inspiration (ou nouvelle section) de chaque scène de la grille : [{ id, from?, isNew? }]. */
  function mapSections(R) {
    const sp = spec();
    const ids = Object.keys(sp.sections);
    const used = new Set();
    const nameOf = (id) => sp.sections[id].name || BS().NAMES[id] || id;
    const out = R.scenes.map((sc) => {
      const id = (sc.sec && sp.sections[sc.sec] && !used.has(sc.sec) && sc.sec) || ids.find((x) => !used.has(x) && nameOf(x) === sc.name);
      if (id) {
        used.add(id);
        return { id };
      }
      const g = SEC_GUESS.find(([re]) => re.test(sc.name || ''));
      const from = (g && (ids.find((x) => x === g[1]) || ids.find((x) => x.startsWith(g[1])))) || parseForm(sp.form)[0].id || ids[0];
      return { id: null, from, isNew: true };
    });
    const taken = (x) => x in sp.sections || out.some((o) => o.id === x);
    out.forEach((o) => {
      if (o.id) return;
      let k = 0;
      do o.id = `${o.from}_g${++k}`;
      while (taken(o.id) && k < 99);
    });
    return out;
  }
  /** Reprend dans l'assistant ce qui est coché (on : { tempo, key, chords, emo, struct, groove }). */
  function applyGridRead(R, on) {
    const w = S.wiz;
    const sp = spec();
    if (!w || !sp) return;
    const map = mapSections(R);
    if (on.tempo && R.tempo) {
      w.tempo = Math.round(Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, R.tempo)));
      w.tempoFor = tempoKey();
    }
    if (on.groove) w.groove = { ...R.groove };
    // mesure de la grille (3/4, 6/8, 12/8) : ses accords y sont écrits, l'assistant la reprend
    if (BS().METERS[R.sig] && !film()) {
      w.meter = R.sig;
      BS().setMeter(R.sig);
    }
    if (on.struct && R.song.length) {
      w.secs = {};
      map.forEach((m, i) => {
        const sc = R.scenes[i];
        const bars = Math.max(1, Math.min(64, sc.bars));
        if (m.isNew) return void (w.secs[m.id] = { from: m.from, bars, name: String(sc.name || 'Scène').slice(0, 40) });
        const base = sp.sections[m.id];
        const o = {};
        if (base.bars !== bars) o.bars = bars;
        if ((base.name || BS().NAMES[m.id] || m.id) !== sc.name && sc.name) o.name = sc.name;
        if (Object.keys(o).length) w.secs[m.id] = o;
      });
      Object.keys(sp.sections).forEach((id) => {
        if (map.some((m) => m.id === id)) return;
        w.secs[id] = { del: true };
        SEC_STATE.forEach((k) => delete w[k][id]);
      });
      w.form = R.song.slice(0, FORM_MAX).map((b) => ({ id: map[b.i].id, repeat: Math.max(1, Math.min(16, b.repeat)) }));
    }
    const eff = specEff();
    map.forEach((m, i) => {
      const sc = R.scenes[i];
      const sec = eff.sections[m.id];
      if (!sec || (m.isNew && !on.struct)) return;
      if (on.key && sc.key) w.keys[m.id] = { ...sc.key };
      if (on.chords && sc.chords) {
        w.grids[m.id] = sc.bars === sec.bars ? fillGrid(clone(sc.chords), sec.bars * SPB()) : repeatFit(sc.chords, sc.bars, sec.bars);
        if (sc.pedals) w.peds[m.id] = clone(sc.pedals).filter((x) => x.step < sec.bars * SPB());
        else delete w.peds[m.id];
      }
      if (on.emo && sc.emotion) w.emos[m.id] = sc.emotion;
    });
    if (on.key) {
      const first = R.scenes[(R.song[0] || { i: 0 }).i];
      if (first && first.key) w.skey = { ...first.key };
    }
    w.gsel = null;
    w.gridRead = { R, on };
  }
  /** Autre inspiration : ses sections ne sont plus les mêmes, ce qui a été repris de la grille est réappliqué. */
  function reapplyGridRead() {
    const gr = S.wiz && S.wiz.gridRead;
    if (gr && gr.R && gr.on) applyGridRead(gr.R, gr.on);
  }

  /* ----- pistes de la grille et musiciens ----- */
  /** Les pistes de la grille que joue un musicien : celles qu'il a créées (band.musician) ou les instruments repris. */
  function gridTracksOf(p, mu) {
    const ids = new Set((S.gridInst || []).filter((i) => i.mu === mu.id).flatMap((i) => i.ids || []));
    return p.tracks.filter((t) => ids.has(t.id) || (t.band && !t.band.part && t.band.musician === mu.id && t.band.preset === S.presetId));
  }
  /** Pistes de la grille qu'aucun musicien du groupe ne joue (ajoutées à la main, ou d'une autre inspiration). */
  function orphanTracks(p) {
    const mine = new Set(musicians().flatMap((mu) => gridTracksOf(p, mu).map((t) => t.id)));
    return p.tracks.filter((t) => !mine.has(t.id) && (t.type === 'drum' || t.type === 'instrument'));
  }
  const locks = () => (S.wiz && S.wiz.locks) || {};
  /** Un musicien est verrouillé quand toutes ses pistes de la grille le sont. */
  function muLocked(mu) {
    if (!S.wiz || !Object.keys(locks()).length) return false;
    const tr = gridTracksOf(app().project(), mu);
    return tr.length > 0 && tr.every((t) => locks()[t.id]);
  }
  /** Les pistes verrouillées qui existent encore dans la grille. */
  const lockedTracks = () => app().project().tracks.filter((t) => locks()[t.id]);
  function setLock(ids, on) {
    const l = { ...locks() };
    ids.forEach((id) => (on ? (l[id] = { key: true }) : delete l[id]));
    S.wiz.locks = l;
    dropListen();
    refresh();
    renderWiz();
  }
  const hasNotes = (t) => app().hasNotes(t);
  /** Comment une piste de la grille a été retouchée : 'hand' (ajoutée à la main), 'notes', 'sound' ou ''. */
  function retouchOf(p, t) {
    if (!t.band || t.band.preset !== S.presetId || !SS.gridSync.managed(t)) return hasNotes(t) ? 'hand' : '';
    const r = SS.gridSync.retouch(p, t);
    return r.notes ? 'notes' : r.sound ? 'sound' : '';
  }

  /* ----- la fenêtre ----- */
  /** La grille a-t-elle changé depuis le dernier passage de l'assistant (ou n'a-t-il jamais lu ses pistes) ? */
  function gridChanged() {
    const p = app().project();
    if (!S.wiz || !SS.gridSync || !(p.tracks || []).some((t) => t.type === 'drum' || t.type === 'instrument')) return false;
    return SS.gridSync.projectSig(p) !== S.wiz.gridSig;
  }
  function maybeReadGrid() {
    if (gridChanged()) showGridRead();
  }
  /** La grille vue par l'assistant : ce passage-ci est fait (on ne redemande pas tant qu'elle ne change pas). */
  function gridSeen() {
    S.wiz.gridSig = SS.gridSync.projectSig(app().project());
    saveDraft();
  }
  /** Lignes « Repris » : ce qui diffère de l'assistant (cases cochées par défaut). */
  function readItems(R) {
    const eff = specEff();
    const out = [];
    const sk = songKey();
    const first = R.scenes[(R.song[0] || { i: 0 }).i];
    if (R.tempo && R.tempo !== tempo()) out.push({ k: 'tempo', label: `Tempo ${R.tempo}`, note: `l’assistant avait ${tempo()}` });
    if (first && first.key && (first.key.tonic !== sk.tonic || first.key.mode !== sk.mode)) out.push({ k: 'key', label: `Tonalité ${keyLabel(first.key)}`, note: `l’assistant avait ${keyLabel(sk)}` });
    else if (R.scenes.some((x) => x.key)) out.push({ k: 'key', label: 'Tonalité de chaque scène', note: keyLabel(first && first.key ? first.key : sk) });
    const ch = R.scenes.filter((x) => x.chords);
    if (ch.length) out.push({ k: 'chords', label: `Accords de ${ch.length > 1 ? `${ch.length} scènes` : `la scène « ${ch[0].name} »`}`, note: ch.length === 1 ? chordNames(ch[0]) : ch.map((x) => x.name).slice(0, 4).join(' · ') + (ch.length > 4 ? '…' : '') });
    if (R.scenes.some((x) => x.emotion)) out.push({ k: 'emo', label: 'Émotion de chaque scène' });
    const form = R.song.map((b) => R.scenes[b.i].name + (b.repeat > 1 ? ` ×${b.repeat}` : '')).join(' · ');
    const names = new Set(Object.keys(eff.sections).map(secName));
    const added = R.scenes.filter((x) => !names.has(x.name));
    out.push({ k: 'struct', label: `${R.scenes.length} scène${R.scenes.length > 1 ? 's' : ''} et l’arrangement`, note: (added.length ? `nouvelle${added.length > 1 ? 's' : ''} : ${added.map((x) => x.name).join(', ')} · ` : '') + form });
    if (R.groove.swing !== grooveVals().swing) out.push({ k: 'groove', label: `Swing ${R.groove.swing} %`, note: `l’assistant avait ${grooveVals().swing} %` });
    return out;
  }
  const FR_TONIC = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
  const keyLabel = (k) => `${(FR_TONIC[k.tonic[0]] || k.tonic[0]) + k.tonic.slice(1)} ${k.mode === 'minor' ? 'mineur' : k.mode === 'major' ? 'majeur' : ((HM().MODES.find((m) => m.id === k.mode) || {}).label || k.mode).replace(/ \(mode\)$/, '').toLowerCase()}`;
  function chordNames(sc) {
    try {
      return sc.chords.map((c) => HM().gridChord(sc.key || songKey(), c.degree, c.type, c.acc || 0, c.bass || 0).name).slice(0, 6).join(' · ');
    } catch (e) {
      return '';
    }
  }
  /**
   * Lignes « Pistes » : une par musicien qui a des pistes dans la grille, puis une par piste que personne ne joue (elle aura
   * son musicien, avec son son), puis une par musicien de l'assistant absent de la grille (muet par défaut). Un musicien
   * supprimé dans la grille depuis la création n'a pas de ligne : il est retiré du groupe (forgetGone).
   */
  function readRows(p) {
    const rows = [];
    const built = new Set(S.wiz.builtMus || []);
    const absent = [];
    const orph = orphanTracks(p);
    // pistes de batterie que personne ne joue : elles vont au batteur du groupe s'il y en a un (pas un 2e batteur)
    const host = orph.some((t) => t.type === 'drum') ? drumHost() : null;
    musicians().forEach((mu) => {
      const tr = gridTracksOf(p, mu);
      if (!tr.length) return void (!built.has(mu.id) && (!host || mu.id !== host.id) && absent.push({ mu, tracks: [], absent: true, mute: true }));
      const how = tr.map((t) => retouchOf(p, t));
      const kind = how.includes('hand') ? 'hand' : how.includes('notes') ? 'notes' : how.includes('sound') ? 'sound' : '';
      const fromGrid = (S.gridInst || []).some((i) => i.mu === mu.id);
      rows.push({ mu, tracks: tr, kind, fromGrid, lock: muLocked(mu) || ((kind === 'hand' || kind === 'notes') && tr.some(hasNotes)) });
    });
    orph.forEach((t) =>
      host && t.type === 'drum'
        ? rows.push({ orphan: true, host, tracks: [t], kind: hasNotes(t) ? 'hand' : '', lock: !!locks()[t.id] })
        : rows.push({ orphan: true, tracks: [t], kind: hasNotes(t) ? 'hand' : '', lock: !!locks()[t.id] || hasNotes(t) })
    );
    return [...rows, ...absent];
  }
  /** Le batteur du groupe qui reçoit les pistes de batterie de la grille que personne ne joue (pas verrouillé). */
  function drumHost() {
    const kits = musicians().filter((mu) => mu.kits && !muLocked(mu));
    return kits.find((mu) => mu.role === 'drums') || kits[0] || null;
  }
  const WHY = {
    hand: 'Tes notes, écrites dans la grille',
    notes: 'Notes retouchées dans la grille',
    sound: 'Son changé dans la grille : repris, notes de l’assistant',
    '': 'Pas retouchée',
  };
  function showGridRead() {
    const p = app().project();
    const R = readGrid(p);
    const items = readItems(R);
    const on = Object.fromEntries(READ_ITEMS.map((k) => [k, items.some((x) => x.k === k)]));
    const rows = readRows(p);
    const box = $('#bandConfirm');
    const seg = (r) => {
      const field = r.absent ? 'mute' : 'lock';
      const opts = r.absent ? [[true, 'Muet'], [false, 'Il joue']] : [[false, 'L’assistant la joue'], [true, '🔒 Verrouiller']];
      return h(
        'span',
        { class: 'segmented bgu-seg' + (r.absent ? ' brg-mute' : ''), role: 'radiogroup', 'aria-label': `Piste ${r.orphan ? r.tracks[0].name : r.mu.name}` },
        ...opts.map(([v, label]) =>
          h('button', { type: 'button', role: 'radio', 'data-v': String(v), class: r[field] === v ? 'active' : '', 'aria-checked': String(r[field] === v), onclick: (e) => {
            r[field] = v;
            e.currentTarget.closest('.bgu-row').classList.toggle(r.absent ? 'muted' : 'locked', v);
            e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => {
              const a = b.dataset.v === String(v);
              b.classList.toggle('active', a);
              b.setAttribute('aria-checked', String(a));
            });
          } }, label)
        )
      );
    };
    const badge = (r) =>
      r.absent ? h('span', { class: 'trk-badge absent' }, 'pas dans la grille') : r.kind === 'hand' || r.orphan ? h('span', { class: 'trk-badge hand' }, r.fromGrid ? 'de la grille' : 'ajoutée à la main') : r.kind === 'notes' ? h('span', { class: 'trk-badge retouch' }, '✎ notes retouchées') : r.kind === 'sound' ? h('span', { class: 'trk-badge retouch' }, '✎ son changé') : h('span', { class: 'trk-badge wiz' }, 'assistant');
    const row = (r) =>
      h(
        'div',
        { class: 'bgu-row brg-row' + (r.lock ? ' locked' : '') + (r.absent ? ' brg-absent' + (r.mute ? ' muted' : '') : ''), 'data-mu': r.mu ? r.mu.id : '', 'data-id': r.tracks.length ? r.tracks[0].id : '' },
        h('span', { class: 'bgu-name' }, h('b', {}, r.orphan ? r.tracks[0].name : r.mu.name), badge(r), r.absent ? null : h('small', {}, r.tracks.length > 1 ? `${r.tracks.length} pistes · ` : '', r.host ? `Avec ${r.host.name}` : r.orphan ? 'Un musicien de plus, avec ce son' : WHY[r.kind === 'hand' && !r.fromGrid ? 'hand' : r.kind] || WHY[''])),
        seg(r)
      );
    const check = (it) =>
      h('label', { class: 'brg-item' }, h('input', { type: 'checkbox', checked: true, 'data-k': it.k, onchange: (e) => (on[it.k] = e.target.checked) }), h('span', {}, it.label, it.note ? h('small', {}, ' ', it.note) : null));
    box.replaceChildren(
      h(
        'div',
        { class: 'bcf-card bgu-card brg-card', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'brgTitle' },
        h('h3', { id: 'brgTitle' }, 'Reprendre la grille dans l’assistant'),
        h('p', {}, S.wiz.gridSig ? 'La grille a changé depuis ton dernier passage. ' : '', 'L’assistant reprend tout ce qu’il peut ; pour chaque piste, choisis s’il la joue ou s’il la garde verrouillée.'),
        R.sig !== '4/4' ? h('p', { class: 'bcf-warn' }, `⚠ La grille est en ${R.sig} : l’assistant écrit en 4/4. Verrouille les pistes à garder telles quelles.`) : null,
        h('h4', {}, 'Repris'),
        h('div', { class: 'brg-items' }, ...items.map(check)),
        rows.length ? h('h4', {}, 'Pistes') : null,
        h('div', { class: 'bgu-list' }, ...rows.map(row)),
        h('p', { class: 'bgu-note' }, 'Une piste verrouillée garde ses notes, transposées si la tonalité change ; tu peux la déverrouiller à l’étape Instruments.'),
        h(
          'div',
          { class: 'bcf-actions' },
          h('button', { type: 'button', class: 'btn', id: 'brgSkip', onclick: () => doneRead(null) }, 'Ouvrir sans reprendre'),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-accent', id: 'brgGo', onclick: () => doneRead({ R, on, rows }) }, 'Reprendre et ouvrir l’assistant')
        )
      )
    );
    box.hidden = false;
    requestAnimationFrame(() => $('#brgGo') && $('#brgGo').focus());
  }
  /** Fin de la fenêtre : rien (null) ou reprendre. Puis la création demandée entre-temps (bandeau de la grille). */
  function doneRead(x) {
    hideConfirm();
    if (x) takeGrid(x);
    gridSeen();
    const after = S.afterRead;
    S.afterRead = null;
    if (after === 'create') createWizSong();
  }
  /** Reprend la grille : ce qui est coché, les verrous, les sons changés, les pistes confiées à un nouveau musicien. */
  function takeGrid({ R, on, rows }) {
    const p = app().project();
    applyGridRead(R, on);
    const l = { ...locks() };
    const g = group();
    const mute = [];
    rows.forEach((r) => {
      // musicien de l'assistant absent de la grille : muet (ses colonnes, après la reprise : les musiciens ajoutés changent les colonnes)
      if (r.absent) return void (r.mute && mute.push(r.mu.id));
      r.tracks.forEach((t) => (r.lock ? (l[t.id] = l[t.id] || { key: true }) : delete l[t.id]));
      if (r.orphan || r.lock) return;
      // son changé dans la grille : il devient celui du musicien
      if (r.kind === 'sound' && !r.fromGrid) takeSound(r.mu, r.tracks);
    });
    // les pistes que personne ne joue : un musicien de plus pour chaque instrument (les pistes de batterie d'un même kit
    // ensemble), avec son son, s'il reste de la place ; verrouillé ou non, il joue la piste de la grille
    // batterie : les pistes jouées par l'assistant rejoignent le kit du batteur (verrouillées, elles restent telles quelles 🔒)
    const host = rows.find((r) => r.host);
    const toHost = rows.filter((r) => r.host && !r.lock).flatMap((r) => r.tracks);
    if (host && toHost.length) {
      const ms = musState()[host.host.id];
      gridInstruments({ ...p, tracks: toHost }).forEach((inst) => {
        inst.pieces.forEach((pc) => ms.pieces.push({ piece: pc.piece, on: true, custom: JSON.parse(JSON.stringify(pc.opts)) }));
        inst.mu = host.host.id;
        S.gridInst = [...(S.gridInst || []), inst];
      });
    }
    const orph = rows.filter((r) => r.orphan && !r.host).flatMap((r) => r.tracks);
    gridInstruments({ ...p, tracks: orph }).forEach((inst) => {
      const rec = BG().canAdd(g) && BG().add(g, inst.type, { name: String(inst.name || '').slice(0, 24), ms: BG().msFromGrid(inst, null, S.styleId, S.presetId) });
      if (!rec) return void inst.ids.forEach((id) => (l[id] = l[id] || { key: true })); // groupe complet : la piste reste telle quelle 🔒
      inst.mu = rec.id;
      S.gridInst = [...(S.gridInst || []), inst];
    });
    S.wiz.locks = l;
    forgetGone(p);
    if (mute.length) wizCols().forEach((c) => mute.includes(c.musician) && S.wiz.mute.add(c.id));
    dropListen();
    refresh();
    renderWiz();
    noteWizard(`grille reprise : ${Object.entries(on).filter(([, v]) => v).map(([k]) => k).join(', ') || 'rien'} · ${Object.keys(l).length} piste(s) verrouillée(s)${mute.length ? ` · muets (pas dans la grille) : ${mute.join(', ')}` : ''}`);
  }
  /**
   * Piste générative de la grille : sa courbe de présence est « dessinée » si elle n'est pas celle que l'assistant avait posée
   * (band.pres, js/main.js) ; son envoi Cosmos.
   */
  function ambGrid(t) {
    const pr = t.ambient && Array.isArray(t.ambient.presence) ? t.ambient.presence : null;
    const o = { drawn: !!pr && (!t.band || t.band.pres !== pr.join(',')) };
    if (t.fx && typeof t.fx.sendSpace === 'number') o.space = t.fx.sendSpace;
    return o;
  }
  /** Le son (et ses réglages) des pistes d'un musicien, retouché dans la grille, devient le sien. */
  function takeSound(mu, tracks) {
    const ms = musState()[mu.id];
    if (!ms) return;
    if (mu.kits) {
      tracks.forEach((t) => {
        const piece = ((t.band && t.band.key) || '').split(':')[1];
        const pc = ms.pieces.find((x) => x.piece === piece || x.piece.split('@')[0] === piece);
        if (pc && SS.gridSync.retouch(app().project(), t).sound) pc.custom = soundOf(t);
      });
    } else if (mu.amb) {
      // musicien Ambient : module, réglages, envoi Cosmos et courbe dessinée de la piste générative
      const t = tracks[0];
      const g = ambGrid(t);
      ms.mod = BG().ambMod(t.instrument);
      ms.amb = BG().ambOwn(t.ambient);
      if (typeof g.space === 'number') ms.space = g.space;
      if (g.drawn) ms.drawn = t.ambient.presence.slice();
      else delete ms.drawn;
    } else if (isSmp(mu)) {
      ms.smp = SS.sampler.clean(tracks[0].sampler); // musicien Sampler : le son et les réglages de sa piste Échantillonneur
    } else if (!mu.orch && !mu.horns) {
      ms.custom = soundOf(tracks[0]);
      ms.picked = true;
    }
  }
  /** Ce qui a été supprimé dans la grille depuis la création : musicien retiré du groupe, élément de kit éteint. */
  function forgetGone(p) {
    const built = new Set(S.wiz.builtMus || []);
    if (!built.size) return;
    musicians().forEach((mu) => {
      if (!built.has(mu.id)) return;
      const tr = gridTracksOf(p, mu);
      if (!tr.length) {
        if (BG().canRemove(group())) {
          BG().remove(group(), mu.id);
          BG().purge(S.wiz, [mu.id, ...wizCols().filter((c) => c.musician === mu.id).map((c) => c.id)]);
        }
        return;
      }
      if (mu.kits) {
        const ms = musState()[mu.id];
        const have = new Set(tr.map((t) => ((t.band && t.band.key) || '').split(':')[1]));
        ms.pieces.forEach((pc) => pc.on && !have.has(pc.piece) && !have.has(pc.piece.split('@')[0]) && (pc.on = false));
      }
    });
  }

  /* ----- les pistes verrouillées dans l'écoute ----- */
  /** Ajoute au projet d'écoute les pistes verrouillées (notes des scènes appariées par nom, sinon par position). */
  function listenLocked(proj) {
    const p = app().project();
    const tr = lockedTracks();
    if (!tr.length) return;
    try {
      SS.commitScene(p);
    } catch (e) {
      /* ignore */
    }
    const match = SS.gridSync.matchScenes(p.scenes, proj.scenes);
    tr.forEach((t0) => {
      const t = JSON.parse(JSON.stringify(t0));
      delete t.band;
      t.id = LID('lock:' + t0.id);
      t.col = 'lock:' + t0.id;
      t.locked = true;
      proj.scenes.forEach((sc) => {
        const os = match.get(sc.id);
        const d = os && os.data && os.data[t0.id];
        const free = (locks()[t0.id].free || []).includes(sc.sec); // déverrouillée pour cette scène : l'assistant la joue
        sc.data[t.id] = d && !free ? (locks()[t0.id].key ? SS.gridSync.transposeData(d, os.key, sc.key) : JSON.parse(JSON.stringify(d))) : t0.type === 'drum' ? { steps: new Array(sc.bars * SPB()).fill(0) } : { events: [] };
      });
      proj.tracks.push(t);
    });
  }
  /** Notes d'une scène vidées (même forme : pas à zéro, aucun événement). */
  const emptyData = (d, bars) => ({ ...(Array.isArray(d.steps) ? { steps: new Array(bars * SPB()).fill(0) } : {}), ...(Array.isArray(d.events) ? { events: [] } : {}) });
  /** Sections où un musicien verrouillé est déverrouillé (l'assistant y joue). */
  function muFree(id) {
    const mu = id && muById(id);
    const tr = mu ? gridTracksOf(app().project(), mu) : [];
    return tr.length && locks()[tr[0].id] ? locks()[tr[0].id].free || [] : [];
  }
  /** Change le verrou de pistes : free (sections déverrouillées) ou ok (alerte « Laisser ainsi ») += secs. */
  function lockAdd(ids, field, secs) {
    const l = { ...locks() };
    ids.forEach((id) => l[id] && (l[id] = { ...l[id], [field]: [...new Set([...(l[id][field] || []), ...secs])] }));
    S.wiz.locks = l;
    dropListen();
    refresh();
    renderWiz();
  }
  /**
   * Alertes : scènes où les accords de l'assistant ne sont plus ceux sur lesquels une piste verrouillée a été écrite
   * (scène de la grille appariée par nom, sinon par position ; degrés si la piste suit la tonalité, sinon noms d'accords).
   * [{ name, ids, secs: [{ sec, name }] }] : une par musicien verrouillé (ou piste que personne ne joue).
   */
  function lockAlerts() {
    const tr = S.wiz ? lockedTracks() : [];
    if (!tr.length) return [];
    let res = null;
    try {
      res = wizSong().res;
    } catch (e) {
      return [];
    }
    if (!res) return [];
    const p = app().project();
    const match = SS.gridSync.matchScenes(p.scenes, res.scenes);
    const sigOf = (chords, key, rel) =>
      (chords || [])
        .map((c) => (rel ? `${c.step}:${c.degree}:${c.type}:${c.acc || 0}:${c.bass || 0}` : `${c.step}:${HM().gridChord(key, c.degree, c.type, c.acc || 0, c.bass || 0).name}`))
        .join(' ');
    const groups = [];
    musicians().forEach((mu) => muLocked(mu) && groups.push({ name: mu.name, ids: gridTracksOf(p, mu).map((t) => t.id) }));
    const inGroup = new Set(groups.flatMap((g) => g.ids));
    tr.filter((t) => !inGroup.has(t.id)).forEach((t) => groups.push({ name: t.name, ids: [t.id] }));
    return groups
      .map((g) => {
        const l = locks()[g.ids[0]];
        const secs = res.scenes
          .filter((sc) => {
            const os = match.get(sc.id);
            if (!os || !os.grid || !os.grid.chords || !os.grid.chords.length || !os.key || !sc.key) return false;
            if ((l.free || []).includes(sc.sec) || (l.ok || []).includes(sc.sec)) return false;
            if (!g.ids.some((id) => os.data && os.data[id] && hasNotesIn(os.data[id]))) return false;
            const rel = !!l.key;
            return sigOf(os.grid.chords, os.key, rel) !== sigOf(sc.grid ? sc.grid.chords : [], sc.key, rel);
          })
          .map((sc) => ({ sec: sc.sec, name: sc.name }));
        return { ...g, secs };
      })
      .filter((g) => g.secs.length);
  }
  const hasNotesIn = (d) => (Array.isArray(d.steps) && d.steps.some((v) => v > 0)) || (Array.isArray(d.events) && d.events.length > 0);
  /** Bandeau d'alerte (étapes Instruments et Accords). */
  function lockWarn() {
    const al = lockAlerts();
    if (!al.length) return null;
    return h(
      'div',
      { class: 'bw-lockwarn', id: 'bwLockWarn', role: 'status' },
      ...al.map((a) => {
        const sn = a.secs.map((x) => x.name).join(', ');
        const one = a.secs.length === 1;
        return h(
          'div',
          { class: 'bw-lockwarn-row', 'data-ids': a.ids.join(',') },
          h('span', { class: 'bw-lockwarn-ic', 'aria-hidden': 'true' }, '⚠'),
          h('span', { class: 'bw-lockwarn-txt' }, 'Tu as changé les accords ', one ? 'de la scène ' : 'des scènes ', h('b', {}, sn), ' : ', h('b', {}, a.name), ' 🔒 y joue encore les anciens.'),
          h('button', { type: 'button', class: 'btn btn-small bw-lockfree', onclick: () => lockAdd(a.ids, 'free', a.secs.map((x) => x.sec)) }, one ? `La déverrouiller pour ${sn}` : 'La déverrouiller pour ces scènes'),
          h('button', { type: 'button', class: 'btn btn-small bw-lockok', onclick: () => lockAdd(a.ids, 'ok', a.secs.map((x) => x.sec)) }, 'Laisser ainsi')
        );
      })
    );
  }

  /** « brouillon du 17/11 à 14:32 » ou « chanson créée le … » */
  function draftWhen(d) {
    const t = new Date(d.createdAt || d.savedAt || 0);
    const fmt = `${t.toLocaleDateString('fr-FR')} à ${t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    return d.createdAt ? `chanson créée le ${fmt}` : `brouillon du ${fmt}`;
  }
  /** « Nouvelle chanson… » (menu de l'application) : l'assistant sur une chanson vide. */
  function openWizard({ fresh = true, grid = null } = {}) {
    if (S.wiz) leave(); // déjà ouvert : on repart de zéro
    S.group = null; // le groupe repart de celui de l'inspiration
    S.gridInst = grid && grid.length ? grid : null; // ou des instruments de la grille (open)
    // les sons choisis pour la chanson précédente (ou repris de sa grille) ne passent pas à celle-ci :
    // sinon une Basse « Saw Bass » reprise d'une grille remplaçait la contrebasse de Calle de la Luna
    S.cache = {};
    resetAdd();
    // keys / grids / emos : étape Accords (tonalité, grille, émotion par section) ; parts : réglages par scène (batterie,
    // basse, nappes, arpèges) ; form / secs / skey : arrangement, scènes et tonalité retouchés (specEff) ; chars : caractère et notes par phrase par section (réglages du moteur, sans écran) ; melPanel : état du panneau Mélodie par section ; snap : aimant de la grille ; gsel : accord sélectionné ; insp : fenêtre d'inspiration
    S.wiz = {
      step: 1, seen: new Set([1]), seed: 0, off: new Set(), mute: new Set(), solo: new Set(), sig: null, res: null, fresh, mel: S.mel, vol: new Map(), mix: null, mixScope: 'song', mixOpen: null, mixTab: 'eq', hscene: null, hsec: null, tempo: null, tempoFor: null,
      plans: {}, pseeds: {}, keys: {}, grids: {}, peds: {}, emos: {}, chars: {}, parts: {}, kinds: {}, melPanel: {}, melSec: null, form: null, secs: {}, skey: null, snap: 'beat', gsel: null, insp: null, fx: {}, lyrics: {},
    };
    show();
    draftStart();
    if (fresh) noteWizard(`ouvert sur une chanson vide « ${app().project().title} » [${app().project().id}]`);
  }


  return { reapplyGridRead, gridTracksOf, orphanTracks, locks, muLocked, lockedTracks, setLock, maybeReadGrid, ambGrid, listenLocked, emptyData, muFree, lockWarn, draftWhen, openWizard };
};
