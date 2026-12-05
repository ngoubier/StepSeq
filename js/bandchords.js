/* Assistant « Nouvelle chanson », étape Accords : écran de l'étape (grille de la scène, palette Simple | Avancé, outils) et sous-onglet « Harmoniser la mélodie ».
 * Sorti de js/band.js sans changement de comportement : SS.bandChords(ctx) reçoit au premier usage les outils
 * de band.js (état S, rendu, parties des scènes…) et rend les fonctions que band.js appelle. Modèle : js/bandfilm.js.
 * Utilisé par : js/band.js. */
'use strict';

SS.bandChords = (ctx) => {
  const { $, SPB, BEAT, insSteps, mutedIn, S, renderWiz, L, playScene, HM, h, specGrid, chordOf, abBar, wizSong, curScene, gridOf, setSceneKey, SNAPS, progSelect, editGrid, openKc, openInsp, pedsOf, pedPc, setChordLen, hearChord, editPeds, GFAMS, checksBox, modeGuide, splitView, sceneNav, trackbar, snapUnit, el, gridPut } = ctx;
  let gridAdv = false; // palette : Simple ou Avancé (7, 9, sus…)
  /* ---------- Harmoniser la mélodie (sous-onglet de l'étape Accords) ----------
   * Trois grilles contrastées pour la mélodie de la scène (SS.harmony.harmonize), chacune expliquée, à écouter en essai A/B.
   * Pendant l'essai, la mélodie est figée (partsEff) ; « Garder B » écrit la grille et garde cette mélodie pour la scène. */
  const HZ_SLOTS = [[16, '1 par mesure'], [8, '2 par mesure'], [32, '1 toutes les 2 mesures']];
  /** Créneaux d'accords dans la mesure de la chanson (« 2 par mesure » seulement si la mesure se coupe en deux temps égaux). */
  const hzSlots = () => HZ_SLOTS.map(([v, l]) => [v === 16 ? SPB() : v === 32 ? 2 * SPB() : (SPB() / BEAT()) % 2 ? null : SPB() / 2, l]).filter(([v]) => v);
  const HZ_ROLES = { chord: 'note de l’accord', pass: 'passage', tension: 'tension (9e, quarte, 7e…)', clash: 'frottement à vérifier' };
  /** Instruments Mélodie qui chantent dans la scène, avec leurs notes ({ step, len, midi : la plus haute }). */
  function harmMelodies(sc) {
    return insSteps()
      .filter((T) => T.kind === 'melody' && !mutedIn(sc.sec, T))
      .map((T) => {
        const evs = (((sc.data[T.col.id] || {}).events) || []).filter((e) => e.notes && e.notes.length);
        return { T, evs, notes: evs.map((e) => ({ step: e.step, len: e.len, midi: Math.max(...e.notes) })) };
      })
      .filter((m) => m.notes.length >= 2);
  }
  /** Lance l'essai A/B d'une proposition : la mélodie est figée telle qu'elle joue maintenant. */
  function startHarm(sc, m, p, i) {
    const prev = S.wiz.ab && S.wiz.ab.sec === sc.sec && S.wiz.ab.lead;
    const lead = prev || { key: m.T.key, events: m.evs.map(({ step, len, notes, vel }) => ({ step, len, notes: [...notes], vel })), notes: m.notes };
    S.wiz.ab = { sec: sc.sec, id: 'harm', label: `${i + 1} · ${p.title}`, grid: p.grid.map((x) => ({ ...x })), peds: null, on: true, pi: i, lead };
    S.wiz.hz.view = i;
    S.wiz.gsel = null;
    S.wiz.psel = null;
    renderWiz();
    const now = S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === sc.sec);
    if (now && !(L.mode === 'scene' && L.sec === sc.sec && !L.paused)) playScene(now.id);
  }
  function harmTab(sc) {
    const H = HM();
    const k = sc.key;
    const total = sc.bars * SPB();
    const pct = (x) => `${((100 * x) / total).toFixed(3)}%`;
    const mels = harmMelodies(sc);
    const ab = S.wiz.ab && S.wiz.ab.sec === sc.sec && S.wiz.ab.lead ? S.wiz.ab : null;
    if (!mels.length && !ab)
      return h(
        'div',
        { class: 'bwhz-empty', id: 'bwHarm' },
        h('b', {}, 'Pas de mélodie dans cette scène.'),
        h('span', {}, 'Choisis une scène où la mélodie chante, ou écris-la dans l’onglet de l’instrument Mélodie : l’assistant proposera ensuite des accords pour elle.')
      );
    if (!S.wiz.hz || S.wiz.hz.sec !== sc.sec) S.wiz.hz = { sec: sc.sec, key: null, slot: SPB(), loop: true, view: 0 };
    const st = S.wiz.hz;
    const m = mels.find((x) => x.T.key === (ab ? ab.lead.key : st.key)) || mels[0];
    st.key = m ? m.T.key : ab.lead.key;
    const notes = ab ? ab.lead.notes : m.notes; // pendant l'essai : la mélodie figée
    const base = S.wiz.grids[sc.sec] || specGrid(sc);
    const sig = JSON.stringify([k, total, st.slot, st.loop, notes, base]);
    if (!st.memo || st.memo.sig !== sig) st.memo = { sig, props: H.harmonize(k, notes, total, { slot: st.slot, current: base, loop: st.loop ? 4 : 0, bar: SPB() }) || [] };
    const props = st.memo.props;
    if (ab) st.view = ab.pi;
    const view = props[st.view] ? st.view : -1;
    // la mélodie sur la grille regardée (A : les accords de la scène ; 1, 2, 3 : une proposition)
    const vg = view >= 0 ? props[view].grid : base;
    const roles = H.noteRoles(k, vg, notes);
    const lo = Math.min(...notes.map((x) => x.midi)) - 1;
    const hi = Math.max(...notes.map((x) => x.midi)) + 1;
    const noteName = (midi) => H.french(H.spell(k, midi % 12)) + (Math.floor(midi / 12) - 1);
    const roll = h(
      'div',
      { class: 'bwhz-roll', id: 'bwHzRoll', 'data-phroll': '', 'data-scene': sc.id, 'data-bars': sc.bars },
      ...vg.map((x) => h('div', { class: 'bwhz-band role-' + chordOf(k, x).role.id, style: `left:${pct(x.step)};width:${pct(x.len)}` }, chordOf(k, x).name)),
      ...Array.from({ length: sc.bars - 1 }, (_, b) => h('i', { class: 'bwhz-bl', style: `left:${pct((b + 1) * SPB())}` })),
      ...notes.map((x, i) =>
        h('span', {
          class: 'bwhz-n ' + roles[i],
          'data-s': x.step,
          'data-e': x.step + x.len,
          style: `left:${pct(x.step)};width:calc(${pct(x.len)} - 2px);top:${(26 + ((hi - x.midi) / Math.max(1, hi - lo)) * 96).toFixed(1)}px`,
          title: `${noteName(x.midi)} · ${HZ_ROLES[roles[i]]}`,
        })
      ),
      h('i', { class: 'bwhz-ph', hidden: true, 'aria-hidden': 'true' })
    );
    const seg = (items, cur, set, label) =>
      h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': label }, ...items.map(([v, l]) => h('button', { type: 'button', role: 'radio', class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), onclick: () => set(v) }, l)));
    const head = h(
      'div',
      { class: 'bwhz-head' },
      h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Mélodie'),
        mels.length > 1 && !ab ? seg(mels.map((x) => [x.T.key, x.T.name]), st.key, (v) => ((st.key = v), renderWiz()), 'Mélodie à harmoniser') : h('b', {}, (m || mels[0] || { T: { name: 'mélodie figée' } }).T.name)),
      h('span', { class: 'spacer' }),
      sc.bars >= 8 ? h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Forme'), seg([[true, 'Boucle de 4 mesures'], [false, 'Toute la scène']], st.loop, (v) => ((st.loop = v), renderWiz()), 'Forme de la grille')) : null,
      h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Accords'), seg(hzSlots(), st.slot, (v) => ((st.slot = v), renderWiz()), 'Rythme des accords'))
    );
    const viewSeg = seg([[-1, 'Accords actuels'], ...props.map((p, i) => [i, `${i + 1} · ${p.title}`])], view, (v) => ((st.view = v), renderWiz()), 'Grille regardée');
    const legend = h('div', { class: 'bwhz-legend' }, ...Object.entries(HZ_ROLES).map(([id, l]) => h('span', {}, h('i', { class: 'bwhz-sw ' + id }), l)));
    const same = (a, b) => a.step === b.step && a.degree === b.degree && a.type === b.type && (a.acc || 0) === (b.acc || 0);
    const meter = (label, v) => h('span', { class: 'bwhz-meter' }, label, h('i', { style: `--v:${Math.round(v * 100)}%` }));
    const cards = props.map((p, i) => {
      const trying = ab && ab.pi === i;
      return h(
        'div',
        { class: 'bwhz-card' + (view === i ? ' on' : '') + (trying ? ' trying' : ''), 'data-hz': p.id, onclick: (e) => !e.target.closest('button') && !ab && ((st.view = i), renderWiz()) },
        h('header', {}, h('b', {}, `${i + 1} · ${p.title}`), h('small', {}, p.numerals)),
        h('div', { class: 'bwhz-chords' }, ...p.cycle.map((x) => {
          const c = chordOf(k, x);
          const chg = !base.some((y) => same(x, y));
          return h('span', { class: `bwhz-ch role-${c.role.id}${chg ? ' chg' : ''}`, title: `${c.name} · ${c.numeral} · ${c.role.label}${chg ? ' · nouveau' : ''}` }, c.name, h('small', {}, c.numeral));
        }), p.reps > 1 ? h('span', { class: 'bwhz-reps', title: 'La boucle est jouée sur toute la scène' }, `× ${p.reps}`) : null),
        h('ul', { class: 'bwhz-why' }, ...p.why.map((t) => h('li', {}, t))),
        h('div', { class: 'bwhz-foot' }, meter('Tension', p.tension), meter('Couleur', p.color), h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-small' + (trying ? ' btn-accent' : ''), 'data-hzab': i, onclick: () => startHarm(sc, m || { T: { key: ab.lead.key }, evs: ab.lead.events, notes }, p, i) }, trying ? '▶ À l’essai' : '▶ Essai A/B'))
      );
    });
    return h(
      'div',
      { class: 'bwhz', id: 'bwHarm' },
      head,
      h('div', { class: 'bwhz-mel' }, h('div', { class: 'bwhz-mhead' }, h('b', {}, `Mélodie · ${sc.name}`), SS.helpTip('Chaque note est colorée selon son rôle dans l’accord.', 'Mélodie'), h('span', { class: 'spacer' }), viewSeg), roll, legend),
      props.length ? h('div', { class: 'bwhz-cards' }, ...cards) : h('p', { class: 'dlg-hint' }, 'Pas assez de notes pour proposer des accords.'),
      ab ? abBar(sc) : h('p', { class: 'dlg-hint', id: 'bwHzHint', 'data-helpify': true }, 'Lance l’essai d’une proposition : la scène tourne en boucle, tu passes de A (tes accords) à B (la proposition), puis tu gardes celle que tu préfères. La mélodie ne change pas.')
    );
  }

  function renderChords() {
    const { res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const sc = curScene(res);
    if (S.wiz.ab && S.wiz.ab.sec !== sc.sec) S.wiz.ab = null; // un essai A/B ne suit pas d'une scène à l'autre
    const k = sc.key;
    const total = sc.bars * SPB();
    const g = gridOf(sc);
    const own = !!S.wiz.grids[sc.sec] || !!S.wiz.peds[sc.sec] || !!S.wiz.keys[sc.sec] || !!S.wiz.emos[sc.sec];
    const pct = (x) => `${((100 * x) / total).toFixed(3)}%`;
    const H = HM();
    // en-tête de la grille : tonalité, aimant, effacer, revenir à l'inspiration, trouver l'inspiration
    const tonic = h('select', { id: 'bwTonic', 'aria-label': 'Tonique', onchange: (e) => setSceneKey(sc, { tonic: e.target.value, mode: k.mode }) }, ...H.TONICS.map((t) => h('option', { value: t, selected: t === k.tonic }, H.french(t))));
    const mode = h('select', { id: 'bwMode', 'aria-label': 'Mode', onchange: (e) => setSceneKey(sc, { tonic: k.tonic, mode: e.target.value }) }, ...H.MODES.map((m) => h('option', { value: m.id, selected: m.id === k.mode }, m.label)));
    const snap = h('select', { id: 'bwSnap', onchange: (e) => ((S.wiz.snap = e.target.value), renderWiz()) }, ...SNAPS.map(([v, l]) => h('option', { value: v, selected: S.wiz.snap === v }, l)));
    const emo = S.wiz.emos[sc.sec] && SS.findEmotion(S.wiz.emos[sc.sec]);
    const head = h(
      'div',
      { class: 'bw-top gr-head bwc-head' },
      h('h3', {}, sc.name),
      h('span', { class: 'bh-info' }, `${sc.bars} mesures en 4/4` + (emo ? ` · ${emo.label}` : '')),
      h('span', { class: 'spacer' }),
      h('label', { class: 'field' }, h('span', {}, 'Tonalité'), tonic, mode),
      h('label', { class: 'field' }, h('span', {}, 'Aimanter'), snap),
      progSelect(sc, k),
      h('button', { type: 'button', class: 'btn btn-small', id: 'bwGridClear', title: 'Un seul accord, la tonique, sur toute la scène', onclick: () => (delete S.wiz.peds[sc.sec], editGrid(sc, (gg) => void gg.splice(0, gg.length, { step: 0, len: total, degree: 0, type: H.gridPalette(k).simple[0].type, acc: 0 }))) }, 'Effacer'),
      own
        ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwGridBack', title: 'Revenir aux accords et à la tonalité de l’inspiration', onclick: () => (delete S.wiz.grids[sc.sec], delete S.wiz.peds[sc.sec], delete S.wiz.keys[sc.sec], delete S.wiz.emos[sc.sec], (S.wiz.gsel = null), (S.wiz.psel = null), renderWiz()) }, '↺ Inspiration')
        : null,
      h('button', { type: 'button', class: 'btn', id: 'bwKcBtn', title: 'Changer de tonalité ou de mode par rapport à la scène d’avant : monter d’un demi-ton, relatif, mode dorien…', onclick: () => openKc(sc) }, '⇅ Changement…'),
      h('button', { type: 'button', class: 'btn btn-accent', id: 'bwInspBtn', title: 'Choisir un mode et une émotion, écouter des propositions d’accords', onclick: () => openInsp(sc) }, '✦ Trouver l’inspiration')
    );
    // la grille : règle (mesures, temps), accords en blocs
    const ruler = [];
    const lines = [];
    for (let b = 0; b < sc.bars; b++) {
      ruler.push(h('span', { class: 'gr-bar', style: `left:${pct(b * SPB())};width:${pct(SPB())}` }, String(b + 1)));
      for (let q = BEAT(); q < SPB(); q += BEAT()) ruler.push(h('i', { style: `left:${pct(b * SPB() + q)}` }));
      if (b) lines.push(h('div', { class: 'gr-bl', style: `left:${pct(b * SPB())}` }));
      for (let q = BEAT(); q < SPB(); q += BEAT()) lines.push(h('div', { class: 'gr-bt', style: `left:${pct(b * SPB() + q)}` }));
    }
    const blocks = g.map((gc, i) => {
      const c = chordOf(k, gc);
      const beats = gc.len / 4;
      return h(
        'div',
        {
          class: `gr-blk role-${c.role.id}${c.borrowed ? ' borrowed' : ''}${gc.len / total < 0.07 ? ' narrow' : ''}${S.wiz.gsel === i ? ' sel' : ''}`,
          'data-gi': i, tabindex: 0, style: `left:calc(${pct(gc.step)} + 2px);width:calc(${pct(gc.len)} - 4px)`,
          title: `${c.name} · ${c.numeral} · ${beats} temps — clic : écouter et choisir · glisser : déplacer · bord droit : allonger · Suppr : enlever`,
        },
        h('b', {}, c.name),
        h('small', {}, `${c.numeral} · ${beats % 1 ? beats.toFixed(1) : beats} t.`),
        h('span', { class: 'gr-rz', title: 'Allonger ou raccourcir' })
      );
    });
    const lane = h('div', { class: 'gr-lane', id: 'bwLane' }, ...lines, ...blocks);
    // pédales : une note tenue à la basse sous plusieurs accords (comme sur la piste Accords du projet)
    const peds = pedsOf(sc.sec);
    const pedName = (x) => H.french(H.spell(k, pedPc(k, x)));
    const pedRow = peds.length
      ? h(
          'div',
          { class: 'bwc-peds', id: 'bwPeds' },
          ...peds.map((x, i) =>
            h('button', { type: 'button', class: 'bwc-ped' + (S.wiz.psel === i ? ' sel' : ''), 'data-pi': i, style: `left:calc(${pct(x.step)} + 2px);width:calc(${pct(x.len)} - 4px)`, title: `Pédale de ${pedName(x)} — clic : régler`, onclick: () => ((S.wiz.psel = i), (S.wiz.gsel = null), renderWiz()) }, `Pédale ${pedName(x)}`)
          )
        )
      : null;
    const tl = h('div', { class: 'gr-tl bw-gtl', 'data-scene': sc.id, 'data-bars': sc.bars, style: `min-width:${sc.bars * 56}px` }, h('div', { class: 'gr-ruler' }, ...ruler), lane, pedRow, h('div', { class: 'gr-ph', id: 'bwGridPh', hidden: true }));
    // accord sélectionné : durée en temps, écouter, enlever
    const sel = g[S.wiz.gsel];
    let selBar = h('p', { class: 'dlg-hint bwc-hint', 'data-helpify': true }, 'Clic sur un accord : l’écouter et régler sa durée · glisser : le déplacer · tirer son bord droit : l’allonger (aimanté) · glisser un accord de la palette sur la grille pour le poser.');
    if (sel) {
      const c = chordOf(k, sel);
      const nb = SPB() / BEAT(); // temps par mesure
      const durs = [...Array.from({ length: nb }, (_, i) => [(i + 1) * BEAT(), i === 0 ? '1 temps' : i === nb - 1 ? `${nb} temps` : String(i + 1)]), [2 * SPB(), '2 mesures']];
      selBar = h(
        'div',
        { class: 'bwc-sel role-' + c.role.id, id: 'bwChordSel' },
        h('span', { class: 'bh-lbl' }, 'Accord'),
        h('b', {}, c.name),
        h('span', { class: 'bwc-role' }, `${c.numeral} · ${c.role.label}`),
        h('span', { class: 'bh-info' }, `mes. ${Math.floor(sel.step / SPB()) + 1}, temps ${Math.floor((sel.step % SPB()) / BEAT()) + 1}`),
        h('span', { class: 'bt-sep', 'aria-hidden': 'true' }),
        h('span', { class: 'bh-lbl' }, 'Durée'),
        h(
          'span',
          { class: 'segmented bwc-dur', role: 'radiogroup', 'aria-label': 'Durée de l’accord' },
          ...durs.map(([len, label]) =>
            h('button', { type: 'button', role: 'radio', 'data-len': len, class: sel.len === len ? 'active' : '', 'aria-checked': String(sel.len === len), disabled: sel.step + len > total, onclick: () => setChordLen(sc, S.wiz.gsel, len) }, label)
          )
        ),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-small', onclick: () => hearChord(c) }, '▶ Écouter'),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwPedAdd', title: 'Tenir la tonique à la basse sous cet accord (réglable ensuite : note, durée)', onclick: () => editPeds(sc, (l) => HM().gridPut(l, { step: sel.step, len: sel.len, semi: 0 })) }, 'Pédale'),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwChordDel', disabled: g.length < 2, onclick: () => editGrid(sc, (gg) => void gg.splice(S.wiz.gsel, 1)) }, 'Enlever')
      );
    }
    const ped = sel ? null : peds[S.wiz.psel];
    if (ped) {
      const tonicPc = pedPc(k, { semi: 0 });
      const under = g.filter((x) => x.step >= ped.step && x.step < ped.step + ped.len).map((x) => chordOf(k, x).name);
      const lens = [[SPB(), '1 mesure'], [2 * SPB(), '2'], [4 * SPB(), '4'], [8 * SPB(), '8 mesures'], [total - ped.step, 'jusqu’à la fin']];
      const set = (patch) => editPeds(sc, (l) => HM().gridPut(l, Object.assign(l[S.wiz.psel], patch)));
      selBar = h(
        'div',
        { class: 'bwc-sel bwc-pedsel', id: 'bwPedSel' },
        h('span', { class: 'bh-lbl' }, 'Pédale'),
        h('b', {}, pedName(ped)),
        h('span', { class: 'bh-info' }, under.length ? `sous ${under.join(' – ')}` : 'aucun accord dessous'),
        h('span', { class: 'bt-sep', 'aria-hidden': 'true' }),
        h('label', { class: 'field' }, h('span', {}, 'Note'), h('select', { id: 'bwPedNote', onchange: (e) => set({ semi: (+e.target.value - tonicPc + 12) % 12 }) }, ...Array.from({ length: 12 }, (_, i) => (tonicPc + i) % 12).map((x) => h('option', { value: x, selected: x === pedPc(k, ped) }, H.french(H.spell(k, x)))))),
        h('span', { class: 'bh-lbl' }, 'Durée'),
        h(
          'span',
          { class: 'segmented bwc-dur', role: 'radiogroup', 'aria-label': 'Durée de la pédale' },
          ...lens.filter(([len], i, a) => len > 0 && a.findIndex(([l2]) => l2 === len) === i).map(([len, label]) => h('button', { type: 'button', role: 'radio', class: ped.len === len ? 'active' : '', 'aria-checked': String(ped.len === len), disabled: ped.step + len > total, onclick: () => set({ len }) }, label))
        ),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwPedDel', onclick: () => editPeds(sc, (l) => void l.splice(S.wiz.psel, 1)) }, 'Retirer la pédale')
      );
    }
    // palette : accords de la tonalité (Simple : par rôle ; Avancé : 7, 9, sus…)
    const P = H.gridPalette(k);
    const tok = (c, small) =>
      h('span', { class: `gr-tok role-${c.role.id}${c.borrowed ? ' borrowed' : ''}${small ? ' small' : ''}`, 'data-gd': c.degree, 'data-gt': c.type, 'data-ga': c.acc || 0, title: `${c.name} · ${c.numeral} · ${c.notes.join(' ')} — clic : écouter, glisser : poser` }, h('b', {}, c.numeral), small ? null : h('span', {}, c.name));
    let pal;
    if (!gridAdv) {
      pal = h(
        'div',
        { class: 'gr-fams' },
        ...GFAMS.map((f) => ({ ...f, list: P.simple.filter((c) => c.role.id === f.id) }))
          .filter((f) => f.list.length)
          .map((f) => h('div', { class: 'gr-fam role-' + f.id, style: `flex:${Math.max(2, f.list.length)}` }, h('h5', {}, f.title, h('small', {}, f.sub)), h('div', { class: 'gr-toks' }, ...f.list.map((c) => tok(c)))))
      );
    } else {
      let sep = false;
      pal = h(
        'div',
        { class: 'gr-adv', style: `grid-template-columns:minmax(120px,1.3fr) repeat(${P.cols.length},1fr)` },
        h('div', { class: 'gr-adv-h' }, 'Degré'),
        ...P.cols.map((c) => h('div', { class: 'gr-adv-h' }, c.label)),
        ...P.rows.flatMap((r) => [
          r.borrowed && !sep ? ((sep = true), h('div', { class: 'gr-adv-sep' }, 'Emprunts au mineur harmonique (sensible) : la vraie dominante, qui appelle la tonique')) : null,
          h('div', { class: 'gr-adv-deg' }, tok(r.chord, true), h('strong', {}, r.chord.name), r.borrowed ? h('em', {}, 'emprunt') : null),
          ...r.cells.map((c) => (c ? h('span', { class: `gr-chip role-${c.role.id}${c.borrowed ? ' borrowed' : ''}`, 'data-gd': c.degree, 'data-gt': c.type, 'data-ga': c.acc || 0, title: `${c.name} · ${c.numeral} — clic : écouter, glisser : poser` }, c.name) : h('span', { class: 'gr-no' }, '·'))),
        ])
      );
    }
    const palette = h(
      'section',
      { class: 'bwc-pal' },
      h(
        'div',
        { class: 'gr-head' },
        h('div', { class: 'hm-lbl' }, `Accords de ${H.label(k)}`, SS.helpTip('Clic : écouter · glisser : poser sur la grille.', `Accords de ${H.label(k)}`)),
        h(
          'span',
          { class: 'segmented gr-mode', role: 'radiogroup', 'aria-label': 'Palette' },
          h('button', { type: 'button', id: 'bwPalSimple', class: gridAdv ? '' : 'active', 'aria-pressed': String(!gridAdv), onclick: () => ((gridAdv = false), renderWiz()) }, 'Simple'),
          h('button', { type: 'button', id: 'bwPalAdv', class: gridAdv ? 'active' : '', 'aria-pressed': String(gridAdv), onclick: () => ((gridAdv = true), renderWiz()) }, 'Avancé · 7, 9, sus…')
        )
      ),
      pal
    );
    // sous-onglets : la grille, l'harmonisation de la mélodie, la vérification
    const tab = S.wiz.ctab || 'grid';
    const CT = [['grid', 'Grille'], ['harm', 'Harmoniser la mélodie'], ['check', 'Vérifier']];
    const tabs = h('div', { class: 'bwc-tabs', role: 'tablist', 'aria-label': 'Étape Accords' }, ...CT.map(([id, label]) => h('button', { type: 'button', role: 'tab', id: 'bwTab-' + id, class: tab === id ? 'on' : '', 'aria-selected': String(tab === id), onclick: () => ((S.wiz.ctab = id), renderWiz()) }, label)));
    const body = tab === 'harm' ? [harmTab(sc)] : tab === 'check' ? [checksBox(sc, g, true)] : [head, modeGuide(k), abBar(sc), h('div', { class: 'gr-scroll' }, tl), selBar, palette];
    const content = h('div', { class: 'bwc', id: 'bwChords' }, tabs, ...body);
    content.addEventListener('pointerdown', (e) => gridDown(e, sc));
    content.addEventListener('keydown', (e) => {
      const blk = e.target.closest && e.target.closest('.gr-blk');
      if (!blk || !['Delete', 'Backspace'].includes(e.key) || gridOf(sc).length < 2) return;
      e.preventDefault();
      editGrid(sc, (gg) => void gg.splice(+blk.dataset.gi, 1));
    });
    const keep = $('.bwc', box);
    const top = keep ? keep.scrollTop : 0;
    splitView(sceneNav(res, sc, (x) => (S.wiz.emos[x.sec] ? SS.findEmotion(S.wiz.emos[x.sec]).label : S.wiz.grids[x.sec] ? 'accords modifiés' : null)), trackbar('chords'), content);
    content.scrollTop = top;
  }

  /** Gestes sur la grille : clic (écouter, choisir), glisser (déplacer, poser depuis la palette), bord droit (durée). */
  function gridDown(e, sc) {
    if (e.button !== 0) return;
    const rz = e.target.closest('.gr-rz');
    const blk = e.target.closest('.gr-blk');
    const src = !blk && e.target.closest('[data-gd]');
    if (!rz && !blk && !src) return;
    e.preventDefault();
    const k = sc.key;
    const g = gridOf(sc);
    const total = sc.bars * SPB();
    const unit = snapUnit();
    const lane = $('#bwLane');
    const stepAt = (x) => {
      const r = lane.getBoundingClientRect();
      return Math.max(0, Math.min(total - 1, Math.floor(((x - r.left) / r.width) * total)));
    };
    if (rz) {
      const i = +blk.dataset.gi;
      const gc = g[i];
      let len = gc.len;
      const move = (ev) => {
        const end = Math.min(total, Math.max(gc.step + unit, Math.round((stepAt(ev.clientX) + 1) / unit) * unit));
        len = end - gc.step;
        blk.style.width = `calc(${(len / total) * 100}% - 4px)`;
      };
      const up = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        S.wiz.gsel = i;
        if (len !== gc.len) setChordLen(sc, i, len);
        else renderWiz();
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      return;
    }
    const mi = blk ? +blk.dataset.gi : -1;
    const moving = blk ? g[mi] : null;
    const chord = moving ? { degree: moving.degree, type: moving.type, acc: moving.acc || 0, ...(moving.bass ? { bass: moving.bass } : {}) } : { degree: +src.dataset.gd, type: src.dataset.gt, acc: +src.dataset.ga };
    const len = moving ? moving.len : unit;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const elx = blk || src;
    let started = false;
    let target = null;
    const fly = h('div', { class: 'gr-fly' }, chordOf(k, chord).name);
    const ghost = h('div', { class: 'gr-ghost' });
    const inside = (x, y) => {
      const r = $('.bw-gtl').getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top - 24 && y <= r.bottom + 24;
    };
    const move = (ev) => {
      if (!started) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
        started = true;
        el.append(fly);
        elx.classList.add('dragging');
      }
      fly.style.left = ev.clientX + 'px';
      fly.style.top = ev.clientY + 'px';
      if (inside(ev.clientX, ev.clientY)) {
        target = Math.floor(stepAt(ev.clientX) / unit) * unit;
        ghost.style.left = `calc(${(target / total) * 100}% + 2px)`;
        ghost.style.width = `calc(${(Math.min(len, total - target) / total) * 100}% - 4px)`;
        if (!ghost.parentNode) lane.append(ghost);
      } else {
        target = null;
        ghost.remove();
      }
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      fly.remove();
      ghost.remove();
      elx.classList.remove('dragging');
      if (!started) {
        hearChord(chordOf(k, chord), elx);
        if (blk) {
          S.wiz.gsel = mi;
          S.wiz.psel = null;
          renderWiz();
          const b = $(`#bwLane .gr-blk[data-gi="${mi}"]`);
          if (b) b.focus();
        }
        return;
      }
      if (target === null) return;
      editGrid(sc, (gg) => {
        if (moving) gg.splice(mi, 1);
        return gridPut(gg, { step: target, len: Math.min(len, total - target), ...chord });
      });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  }
  return { renderChords };
};
