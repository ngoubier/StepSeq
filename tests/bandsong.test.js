/*
 * Band, « Créer toute la chanson » (js/band-songs.js, js/bandsong.js) : les 40 plans de chanson.
 *   node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['dirt.js', 'dirt-tuning.js', 'sounds.js', 'harmony.js', 'project.js', 'band-presets.js', 'band-songs.js', 'melody.js', 'horns-motifs.js', 'horns.js', 'bandsong.js'].forEach((f) => require('../js/' + f));
const H = globalThis.SS.harmony;
const SS = globalThis.SS;

const PRESETS = SS.Band.STYLES.flatMap((st) => st.presets.map((p) => ({ ...p, style: st.id })));
/** Une piste par musicien (et par pièce de batterie), comme les crée Band. */
const tracksOf = (p) =>
  p.musicians.filter((m) => !m.injected).flatMap((m) =>
    m.kits
      ? m.pieces.map((pc) => ({ id: m.role + ':' + pc, type: 'drum', sound: pc, band: { key: m.role + ':' + pc } }))
      : m.horns // section de cuivres : une piste par musicien de la formation
      ? SS.horns.players(m.form).map((x) => ({ id: 'horns:' + x.key, type: 'instrument', category: 'mono', band: { key: 'horns:' + x.key, musician: m.role } }))
      : [{ id: m.role, type: 'instrument', category: m.role === 'bass' || m.role === 'lead' ? 'mono' : 'chord', band: { key: m.role } }]
  );
const plays = (d) => (d.steps ? d.steps.some((v) => v > 0) : d.events.length > 0);

test('chaque inspiration a un plan de chanson, et toutes les chansons se construisent', () => {
  assert.equal(PRESETS.length, 70);
  for (const p of PRESETS) {
    assert.ok(SS.BandSongs[p.id], `plan manquant : ${p.id}`);
    const s = SS.bandSong.build(SS.BandSongs[p.id], p.id, tracksOf(p));
    assert.ok(s.scenes.length >= 5, `${p.id} : au moins 5 scènes`);
    assert.ok(H.valid(s.key), `${p.id} : tonalité valide`);
    const bars = s.song.reduce((a, b) => a + s.scenes.find((x) => x.id === b.scene).bars * b.repeat, 0);
    const sec = (bars * 4 * 60) / p.tempo;
    assert.ok(sec > 120 && sec < 480, `${p.id} : durée raisonnable (${Math.round(sec)} s)`);
  }
});

test('chaque musicien joue au moins une fois dans la chanson', () => {
  for (const p of PRESETS) {
    const tr = tracksOf(p);
    const s = SS.bandSong.build(SS.BandSongs[p.id], p.id, tr);
    for (const t of tr) if (t.id !== 'ambient') assert.ok(s.scenes.some((sc) => plays(sc.data[t.id])), `${p.id} : ${t.id} ne joue jamais`); // Ambient : le moteur génératif joue seul
  }
});

test('les accords joués sont complets et reconnus (renversements compris)', () => {
  for (const p of PRESETS) {
    const spec = SS.BandSongs[p.id];
    const tr = ['pad', 'keys', 'strings', 'guitar'].map((r) => ({ id: r, type: 'instrument', category: 'chord', band: { key: r } }));
    const s = SS.bandSong.build(spec, p.id, tr);
    s.scenes.forEach((sc) => {
      for (const t of tr)
        for (const e of sc.data[t.id].events) {
          if (e.notes.length < 2 || new Set(e.notes.map((n) => n % 12)).size < 2) continue; // une note seule, ou en octaves (ligne de montuno)
          assert.ok(H.identify(e.notes), `${p.id} / ${sc.name} : accord non reconnu ${e.notes}`);
        }
    });
  }
});

test('une grille est fidèle : i VI III VII de Do♯ mineur → C♯m, A, E, B', () => {
  const key = { tonic: 'C♯', mode: 'minor' };
  const names = SS.bandSong.spansOf({ chords: 'i | VI | III | VII' }, key, 4).map((sp) => H.chordName(key, { ...sp.chord, bassPc: sp.chord.rootPc }));
  assert.deepEqual(names, ['C♯m', 'A', 'E', 'B']);
  const c = SS.bandSong.parseChord('V7', { tonic: 'A', mode: 'minor' });
  assert.deepEqual([c.rootPc, c.type], [4, '7']); // E7 : dominante majeure en mineur
});

test('EDM : la montée se coupe au dernier temps, le drop part sur une cymbale', () => {
  for (const p of PRESETS.filter((x) => x.style === 'edm')) {
    const spec = SS.BandSongs[p.id];
    const tr = tracksOf(p);
    const s = SS.bandSong.build(spec, p.id, tr);
    const build = s.scenes.find((sc) => /Montée/.test(sc.name));
    const drop = s.scenes.find((sc) => /Drop/.test(sc.name));
    if (!build || !drop) continue; // Innerbloom : deep house sans drop
    const cut = build.bars * 16 - 4;
    for (const t of tr) {
      const d = build.data[t.id];
      if (d.steps) assert.ok(d.steps.slice(cut).every((v) => !v), `${p.id} : ${t.id} sonne pendant le silence`);
      else assert.ok(d.events.every((e) => e.step + e.len <= cut), `${p.id} : ${t.id} déborde sur le silence`);
    }
    const crash = tr.find((t) => t.sound === 'cr');
    if (crash) assert.ok(drop.data[crash.id].steps[0] > 0, `${p.id} : cymbale au début du drop`);
    // la montée accélère : plus de coups de caisse claire / clap à la fin qu'au début
    const sn = tr.find((t) => t.sound === 'cp' || t.sound === 'sd');
    const hits = (from, to) => build.data[sn.id].steps.slice(from, to).filter(Boolean).length;
    assert.ok(hits(cut - 16, cut) > hits(0, 16), `${p.id} : la montée accélère`);
  }
});

test('mélodies : dans la tessiture et presque toutes dans la gamme', () => {
  for (const p of PRESETS) {
    const tr = [{ id: 'lead', type: 'instrument', category: 'mono', band: { key: 'lead' } }, { id: 'vox', type: 'instrument', category: 'mono', band: { key: 'vox' } }, { id: 'sax', type: 'instrument', category: 'mono', band: { key: 'sax' } }];
    const spec = SS.BandSongs[p.id];
    const s = SS.bandSong.build(spec, p.id, tr);
    const order = [...new Set(spec.form.split(/\s+/).map((x) => x.split('*')[0]))];
    let n = 0;
    let inScale = 0;
    s.scenes.forEach((sc, i) => {
      const pcs = new Set(H.scale(sc.key).map((d) => d.pc));
      const spans = SS.bandSong.spansOf(spec.sections[order[i]], sc.key, sc.bars);
      tr.forEach((t) =>
        sc.data[t.id].events.forEach((e) => {
          n++;
          assert.ok(e.notes[0] >= 50 && e.notes[0] <= 90, `${p.id} : note hors tessiture ${e.notes[0]}`);
          // dans la gamme, ou note de l'accord du moment (emprunt : IV dorien, ♭vi mineur, napolitain…)
          const sp = spans.find((x) => e.step >= x.step && e.step < x.step + x.len);
          const pc = ((e.notes[0] % 12) + 12) % 12;
          if (pcs.has(pc) || SS.chordNotes(60 + sp.chord.rootPc, sp.chord.type).some((c) => c % 12 === pc)) inScale++;
        })
      );
    });
    if (n) assert.ok(inScale / n > 0.85, `${p.id} : ${Math.round((100 * inScale) / n)} % des notes dans la gamme`);
  }
});

test('même inspiration, même chanson (déterministe) ; deux chansons différentes ne se ressemblent pas', () => {
  const p = PRESETS.find((x) => x.id === 'levels');
  const a = SS.bandSong.build(SS.BandSongs.levels, 'levels', tracksOf(p));
  const b = SS.bandSong.build(SS.BandSongs.levels, 'levels', tracksOf(p));
  const strip = (s) => JSON.stringify(s.scenes.map((sc) => sc.data));
  assert.equal(strip(a), strip(b));
  // grilles : pas toutes identiques d'une chanson à l'autre
  const grids = new Set(PRESETS.map((x) => Object.values(SS.BandSongs[x.id].sections).map((sec) => sec.chords).join(';')));
  assert.equal(grids.size, 70);
});

/* ---------- Tonalité : toutes les pistes instrumentales sont dans la bonne tonalité ---------- */
const pcOf = (n) => ((n % 12) + 12) % 12;
const MELODIC = ['bass', 'pad', 'arp', 'lead', 'keys', 'guitar', 'strings', 'sax', 'vox'];
/** Toutes les notes de toutes les pistes, avec l'accord qui sonne à ce moment. */
function eachNote(p, fn) {
  const spec = SS.BandSongs[p.id];
  const tr = MELODIC.map((r) => ({ id: r, type: 'instrument', category: 'mono', band: { key: r } }));
  const s = SS.bandSong.build(spec, p.id, tr);
  const order = [...new Set(spec.form.split(/\s+/).map((x) => x.split('*')[0]))];
  s.scenes.forEach((sc, i) => {
    const spans = SS.bandSong.spansOf(spec.sections[order[i]], sc.key, sc.bars);
    const keyPcs = H.scale(sc.key).map((d) => d.pc);
    tr.forEach((t) =>
      sc.data[t.id].events.forEach((e) => {
        const sp = spans.find((x) => e.step >= x.step && e.step < x.step + x.len);
        // note anticipée (montuno, tumbao de salsa) : elle appartient à l'accord qui arrive un ou deux pas plus loin
        const nx = spans.find((x) => x.step > e.step && x.step <= e.step + 2) || sp;
        const ct = SS.chordNotes(60 + sp.chord.rootPc, sp.chord.type).map(pcOf);
        const ctn = SS.chordNotes(60 + nx.chord.rootPc, nx.chord.type).map(pcOf);
        // couleurs admises : la basse imposée (« i>11 » = La m/Sol♯) et la neuvième de l'accord
        const color = [pcOf(sp.chord.rootPc + 2), ...(sp.chord.bassPc != null ? [sp.chord.bassPc] : [])];
        e.notes.forEach((n) => fn({ role: t.id, note: n, e, ct, ctn, keyPcs, sc, color }));
      })
    );
  });
}

test('tonalité : chaque note est dans la tonalité ou dans l\'accord du moment (emprunts compris), aucune note étrangère', () => {
  for (const p of PRESETS)
    eachNote(p, ({ role, note, ct, ctn, keyPcs, sc, color }) =>
      assert.ok(keyPcs.includes(pcOf(note)) || ct.includes(pcOf(note)) || ctn.includes(pcOf(note)) || color.includes(pcOf(note)), `${p.id} / ${sc.name} / ${role} : ${note} hors tonalité et hors accord`)
    );
});

test('tonalité : les mélodies ne frottent jamais (demi-ton) contre une note de l\'accord', () => {
  for (const p of PRESETS)
    eachNote(p, ({ role, note, ct, sc, e, color }) => {
      // la neuvième (Si sur La m) est une couleur voulue, pas un frottement
      if (!['lead', 'vox', 'sax'].includes(role) || ct.includes(pcOf(note)) || pcOf(note) === color[0]) return;
      const clash = ct.some((c) => pcOf(note - c) === 1 || pcOf(c - note) === 1);
      assert.ok(!clash, `${p.id} / ${sc.name} / ${role} : ${note} à un demi-ton de l'accord (pas ${e.step})`);
    });
});

test('tonalité : les chiffres romains se lisent sur le majeur ou le mineur naturel, même dans un mode', () => {
  const dor = { tonic: 'C', mode: 'dorian' };
  assert.equal(SS.bandSong.parseChord('VI', dor).rootPc, 8); // La♭, pas La
  assert.equal(SS.bandSong.parseChord('IV', dor).type, 'maj'); // Fa majeur : la couleur dorienne
  assert.equal(SS.bandSong.parseChord('bVII', { tonic: 'A', mode: 'major' }).rootPc, 7); // Sol
});

test('accordage : les échantillons Dirt proposés par Band ont une hauteur mesurée', () => {
  const ids = new Set(SS.Band.STYLES.flatMap((st) => st.presets.flatMap((p) => p.musicians.flatMap((m) => m.pick || []))));
  const dirt = SS.FAMILIES.flatMap((f) => f.instruments).filter((i) => i.kind === 'dirt' && ids.has(i.id));
  assert.ok(dirt.length > 0);
  for (const inst of dirt) assert.ok(SS.DIRT_TUNING[inst.files[0]] != null, `${inst.id} : hauteur inconnue (${inst.files[0]})`);
  assert.ok(Math.abs(SS.dirtRoot('arpy/arpy01.wav') - 60) < 0.1); // arpy : Do4, et non Do2
  assert.ok(Math.abs(SS.dirtRoot('jvbass/000_01.wav') - 30) < 0.1); // jvbass : Fa♯1
  assert.equal(SS.dirtRoot('inconnu.wav'), SS.DIRT_ROOT);
});

/* ---------- Nuances : vélocités vivantes ---------- */
test('nuances : refrain / drop plus forts que l\'intro, accents et ghost notes', () => {
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  for (const p of PRESETS) {
    const tr = tracksOf(p);
    const s = SS.bandSong.build(SS.BandSongs[p.id], p.id, tr);
    const vels = (sc) => tr.flatMap((t) => (sc.data[t.id].steps ? sc.data[t.id].steps.filter((v) => v > 0) : sc.data[t.id].events.map((e) => e.vel)));
    const intro = s.scenes.find((sc) => sc.name === 'Intro');
    const peak = s.scenes.find((sc) => ['Refrain', 'Drop', 'Sommet', 'Montuno'].includes(sc.name)) || s.scenes.find((sc) => sc.name === 'Thème');
    assert.ok(avg(vels(peak)) > avg(vels(intro)) + 0.02, `${p.id} : le ${peak.name} n'est pas plus fort que l'intro`);
    // une partie n'est jamais jouée à vélocité constante : au moins 6 niveaux différents
    for (const t of tr) {
      const all = s.scenes.flatMap((sc) => (sc.data[t.id].steps ? sc.data[t.id].steps.filter((v) => v > 0) : sc.data[t.id].events.map((e) => e.vel)));
      if (all.length > 30) assert.ok(new Set(all).size >= 6, `${p.id} : ${t.id} trop mécanique (${new Set(all).size} vélocités)`);
    }
    const sd = tr.find((t) => t.sound === 'sd');
    // groove « plain » (batterie réduite au motif, ex. « Ressac de minuit ») : pas de ghost notes, exprès
    const plain = (SS.bandSong.TGS[SS.BandSongs[p.id].meter] || {})[SS.BandSongs[p.id].groove];
    if (sd && !(plain && plain.plain)) assert.ok(s.scenes.some((sc) => sc.data[sd.id].steps.some((v) => v > 0 && v < 0.35)), `${p.id} : pas de ghost note de caisse claire`);
  }
});

/* ---------- Techno mélodique : intro planante, montées, drops ---------- */
test('techno mélodique : intro planante (filtre qui s\'ouvre, pas de batterie, une mélodie), montée au passe-haut et drop puissant', () => {
  const list = PRESETS.filter((x) => x.style === 'techno');
  assert.equal(list.length, 15);
  for (const p of list) {
    const spec = SS.BandSongs[p.id];
    assert.ok(spec.tech, `${p.id} : plan techno`);
    const tr = tracksOf(p);
    const s = SS.bandSong.build(spec, p.id, tr);
    const intro = s.scenes.find((sc) => sc.name === 'Intro');
    const builds = s.scenes.filter((sc) => /Montée/.test(sc.name));
    const drops = s.scenes.filter((sc) => /Drop/.test(sc.name));
    assert.ok(builds.length && drops.length, `${p.id} : montée et drop`);
    // intro : pas de batterie, une nappe dont le passe-bas s'ouvre, au moins une partie mélodique
    // (intro DJ possible : kick + charleston en mode 'light' ou 'hats', sans clap)
    const djIntro = ['light', 'hats'].includes(spec.sections.intro.drums);
    for (const t of tr.filter((x) => x.type === 'drum')) {
      if (djIntro && !['cp', 'sd', 'tom'].includes(t.sound)) continue;
      assert.ok(!plays(intro.data[t.id]), `${p.id} : ${t.id} joue dans l'intro`);
    }
    const pad = intro.data.pad;
    assert.ok(pad && pad.auto && pad.auto.filter, `${p.id} : la nappe de l'intro n'a pas d'automation de filtre`);
    const pts = Object.entries(pad.auto.filter).sort((a, b) => a[0] - b[0]);
    assert.ok(pts[0][1] < -0.5 && pts[pts.length - 1][1] > pts[0][1] + 0.4, `${p.id} : le filtre de l'intro doit s'ouvrir`);
    assert.ok(['lead', 'vox', 'keys', 'guitar'].some((r) => intro.data[r] && intro.data[r].events.length), `${p.id} : intro sans mélodie`);
    // montée : passe-haut qui grimpe sur la nappe, bruit blanc dont le filtre s'ouvre, roulement en ratchets
    for (const b of builds) {
      const hp = ['pad', 'keys', 'strings', 'arp', 'lead'].filter((r) => b.data[r] && b.data[r].events.length && b.data[r].auto && b.data[r].auto.filter);
      assert.ok(hp.length && hp.every((r) => Math.max(...Object.values(b.data[r].auto.filter)) > 0.4), `${p.id} : pas de passe-haut dans la montée`);
      assert.ok(b.data.fx.events.length && b.data.fx.auto.filter, `${p.id} : pas de montée de bruit`);
      const sn = tr.find((t) => t.sound === 'cp' || t.sound === 'sd');
      assert.ok(b.data[sn.id].rat && Object.values(b.data[sn.id].rat).some((r) => r >= 3), `${p.id} : roulement sans ratchet`);
    }
    // drop : impact, cymbale et kick sur le premier temps, basse sidechainée qui joue, filtres rouverts
    for (const d of drops) {
      assert.ok(d.data.fx.events.some((e) => e.step === 0), `${p.id} : pas d'impact au début du drop`);
      const kick = tr.find((t) => t.sound === 'bd');
      assert.ok(d.data[kick.id].steps[0] > 0.8, `${p.id} : kick faible au début du drop`);
      const crash = tr.find((t) => t.sound === 'cr');
      if (crash) assert.ok(d.data[crash.id].steps[0] > 0, `${p.id} : pas de cymbale au drop`);
      assert.ok(d.data.bass.events.length >= d.bars * 4, `${p.id} : basse trop clairsemée au drop`);
      if (d.data.pad.auto) assert.ok(!d.data.pad.auto.filter || Math.min(...Object.values(d.data.pad.auto.filter)) >= -0.4, `${p.id} : nappe filtrée au drop`);
    }
  }
});

test('techno mélodique : conditions de déclenchement et trilles sur la batterie, valeurs valides', () => {
  const ids = new Set(SS.TRIG_CONDS.map((c) => c.id));
  for (const p of PRESETS.filter((x) => x.style === 'techno')) {
    const tr = tracksOf(p);
    const s = SS.bandSong.build(SS.BandSongs[p.id], p.id, tr);
    let conds = 0;
    s.scenes.forEach((sc) =>
      tr.filter((t) => t.type === 'drum').forEach((t) => {
        const d = sc.data[t.id];
        for (const [k, c] of Object.entries(d.cond || {})) {
          conds++;
          assert.ok(ids.has(c), `${p.id} : condition inconnue ${c}`);
          assert.ok(d.steps[+k] > 0, `${p.id} : condition sur un pas éteint`);
        }
        for (const [k, r] of Object.entries(d.rat || {})) assert.ok(r >= 2 && r <= SS.RATCHET_MAX && d.steps[+k] > 0, `${p.id} : ratchet invalide`);
      })
    );
    assert.ok(conds > 20, `${p.id} : la batterie ne varie pas d'un passage à l'autre`);
  }
});

/** Modèle dont le plan écrit ses propres courbes de son (sec.auto, « Néons en fuite ») : automation permise hors EDM et techno. */
const writesAuto = (p) => Object.values(SS.BandSongs[p.id].sections).some((x) => x.auto);

test('EDM et techno : automation valide (bornes, pas dans la scène) et absente de la synthwave et de l\'ambient', () => {
  for (const p of PRESETS) {
    const tr = tracksOf(p);
    const s = SS.bandSong.build(SS.BandSongs[p.id], p.id, tr);
    const spb = SS.bandSong.meter().spb; // pas par mesure de la chanson (24 en 12/8)
    s.scenes.forEach((sc) =>
      tr.forEach((t) => {
        const a = sc.data[t.id].auto;
        if (!a) return;
        assert.ok(['edm', 'techno'].includes(p.style) || writesAuto(p), `${p.id} : automation hors EDM et techno`);
        for (const [id, lane] of Object.entries(a)) {
          const P = SS.autoParam(id);
          assert.ok(P, `${p.id} : réglage inconnu ${id}`);
          for (const [k, v] of Object.entries(lane)) {
            assert.ok(+k >= 0 && +k < sc.bars * spb, `${p.id} / ${sc.name} : point hors de la scène`);
            assert.ok(v >= P.min && v <= P.max, `${p.id} / ${sc.name} : ${id} = ${v}`);
          }
        }
        // copie fidèle par SS.cleanAuto (format du projet)
        const copy = { auto: JSON.parse(JSON.stringify(a)) };
        SS.cleanAuto(copy, sc.bars * spb);
        assert.deepEqual(copy.auto, a, `${p.id} / ${sc.name} / ${t.id} : automation modifiée au nettoyage`);
      })
    );
  }
});

test('assistant « Nouvelle chanson » : une autre graine change la mélodie, et seulement la mélodie', () => {
  const strip = (s) => JSON.stringify(s.scenes.map((sc) => ({ ...sc, id: 0 })).map((sc) => sc.data));
  for (const p of PRESETS) {
    const tr = tracksOf(p);
    const spec = SS.BandSongs[p.id];
    const a = SS.bandSong.build(spec, p.id, tr);
    assert.equal(strip(SS.bandSong.build(spec, p.id, tr, { melodySeed: 0 })), strip(a), `${p.id} : graine 0 = chanson d'origine`);
    const b = SS.bandSong.build(spec, p.id, tr, { melodySeed: 3 });
    const singers = tr.filter((t) => SS.bandSong.SINGERS.includes(t.band.key));
    a.scenes.forEach((sc, i) => {
      for (const t of tr) {
        const same = JSON.stringify(sc.data[t.id]) === JSON.stringify(b.scenes[i].data[t.id]);
        if (!singers.includes(t)) assert.ok(same, `${p.id} / ${sc.name} : ${t.id} ne doit pas changer`);
      }
    });
    if (singers.length) {
      const changed = a.scenes.some((sc, i) => singers.some((t) => JSON.stringify(sc.data[t.id]) !== JSON.stringify(b.scenes[i].data[t.id])));
      assert.ok(changed, `${p.id} : la mélodie change`);
    }
  }
});

test('mélodie par phrases : caractère, notes par phrase, tessiture, phrases tenues ou muettes ; le reste ne change pas', () => {
  require('../js/melody.js');
  const B = SS.bandSong;
  const isSinger = (id) => B.SINGERS.includes(id.split(':')[0]);
  const strip = (s) => JSON.stringify(s.scenes.map((sc) => Object.fromEntries(Object.entries(sc.data).filter(([id]) => !isSinger(id)))));
  for (const p of PRESETS) {
    const tr = tracksOf(p);
    const singers = tr.filter((t) => isSinger(t.band.key));
    if (!singers.length) continue;
    const spec = SS.BandSongs[p.id];
    const a = B.build(spec, p.id, tr);
    for (const character of Object.keys(B.CHARACTERS)) {
      const o = { character, notes: 5, range: 'voix', complexity: 'simple' };
      const b = B.build(spec, p.id, tr, { melody: o });
      assert.equal(strip(b), strip(a), `${p.id}/${character} : les autres musiciens ne changent pas`);
      b.scenes.forEach((sc) => {
        const sec = spec.sections[sc.sec];
        singers.forEach((t) => {
          const mode = sec[t.band.key.split(':')[0]];
          if (!mode || mode === 'rise') return;
          const ev = sc.data[t.id].events;
          const plan = B.defaultPlan(sc.bars, character);
          assert.equal(plan.reduce((x, q) => x + q.bars, 0), sc.bars, `${p.id}/${sc.sec} : le plan couvre la scène`);
          // section « gap » : le dernier temps est coupé (silence avant le drop)
          const want = plan.length * 5;
          if (sec.gap) assert.ok(ev.length >= want - 1 && ev.length <= want, `${p.id}/${sc.sec}/${character} : ${plan.length} phrases de 5 notes`);
          else assert.equal(ev.length, want, `${p.id}/${sc.sec}/${character} : ${plan.length} phrases de 5 notes`);
          assert.ok(ev.every((e) => e.notes[0] >= 60 && e.notes[0] <= 72), `${p.id}/${sc.sec} : tessiture voix`);
          ev.forEach((e, i) => i && assert.ok(Math.abs(e.notes[0] - ev[i - 1].notes[0]) <= 12, `${p.id}/${sc.sec} : pas de saut de plus d'une octave`));
        });
      });
      // même réglage, même graine : même mélodie ; autre graine : une autre
      assert.equal(JSON.stringify(B.build(spec, p.id, tr, { melody: o }).scenes.map((s) => s.data)), JSON.stringify(b.scenes.map((s) => s.data)));
      const c = B.build(spec, p.id, tr, { melody: o, melodySeed: 2 });
      assert.notEqual(JSON.stringify(c.scenes.map((s) => s.data)), JSON.stringify(b.scenes.map((s) => s.data)), `${p.id} : autre graine`);
    }
    // plan modifié dans une scène : une phrase tenue, puis un silence (mélodie plus courte que la scène)
    const sc0 = a.scenes.find((sc) => singers.some((t) => spec.sections[sc.sec][t.band.key] && spec.sections[sc.sec][t.band.key] !== 'rise') && sc.bars >= 4);
    if (!sc0) continue;
    const plans = { [sc0.sec]: [{ bars: 2, mode: 'hold', letter: 'A' }, { bars: sc0.bars - 2, mode: 'off', letter: 'B' }] };
    const d = B.build(spec, p.id, tr, { melody: { character: 'chant', plans } });
    const sc = d.scenes.find((x) => x.sec === sc0.sec);
    singers.forEach((t) => {
      const ev = sc.data[t.id].events;
      if (!spec.sections[sc.sec][t.band.key]) return;
      assert.ok(ev.length > 0 && ev.every((e) => e.step + e.len <= 2 * SS.bandSong.meter().spb), `${p.id}/${sc.sec} : rien après la phrase tenue`);
      const last = ev[ev.length - 1];
      const bar = SS.bandSong.meter().spb; // 16 en 4/4, 12 en 3/4 (inspirations écrites dans une autre mesure)
      assert.ok(last.step + last.len === 2 * bar && last.len >= bar, `${p.id}/${sc.sec} : la dernière note tient jusqu'au bout de la phrase`);
    });
  }
});

test('assistant, étape Accords : grille, tonalité et émotion par section ; caractère et notes par scène', () => {
  const B = SS.bandSong;
  const p = PRESETS.find((x) => SS.BandSongs[x.id].sections.chorus);
  const spec = SS.BandSongs[p.id];
  const tr = tracksOf(p);
  const a = B.build(spec, p.id, tr);
  const ch = a.scenes.find((sc) => sc.sec === 'chorus');
  assert.ok(ch.spans && ch.spans.length, 'chaque scène donne ses accords (spans)');
  const total = ch.bars * 16;
  // ii (2 temps), V (2 temps), I… avec un trou : l'accord d'avant le tient
  const grid = [
    { step: 0, len: 8, degree: 1, type: 'min', acc: 0 },
    { step: 8, len: 8, degree: 4, type: 'maj', acc: 0 },
    { step: 32, len: 16, degree: 0, type: 'maj', acc: 0 },
  ];
  const key = { tonic: 'D', mode: 'major' };
  const b = B.build(spec, p.id, tr, { harmony: { keys: { chorus: key }, chords: { chorus: grid }, emotions: { chorus: 'joie' } } });
  const c2 = b.scenes.find((sc) => sc.sec === 'chorus');
  assert.deepEqual(c2.key, key, 'tonalité de la section');
  assert.equal(c2.emotion, 'joie', 'émotion de la section');
  assert.deepEqual(c2.spans.map((x) => [x.step, x.len, x.chord.rootPc]), [[0, 8, 4], [8, 24, 9], [32, total - 32, 2]], 'Em (2 temps), A (jusqu’au I), D jusqu’au bout');
  // les autres sections ne changent pas
  b.scenes.filter((sc) => sc.sec !== 'chorus').forEach((sc) => assert.deepEqual(sc.spans.map((x) => [x.step, x.len, x.chord.rootPc]), a.scenes.find((x) => x.sec === sc.sec).spans.map((x) => [x.step, x.len, x.chord.rootPc]), `${sc.sec} : mêmes accords`));
  // caractère et notes par phrase propres à la scène
  const singer = tr.find((t) => B.SINGERS.includes(t.band.key) && spec.sections.chorus[t.band.key] && spec.sections.chorus[t.band.key] !== 'rise');
  if (!singer) return;
  const m = B.build(spec, p.id, tr, { melody: { character: 'inspiration', scenes: { chorus: { character: 'chant', notes: 4 } } } });
  const mc = m.scenes.find((sc) => sc.sec === 'chorus');
  assert.equal(mc.data[singer.id].events.length, B.defaultPlan(mc.bars, 'chant').length * 4, 'refrain : 4 notes par phrase, phrases de « Chantante »');
  m.scenes.filter((sc) => sc.sec !== 'chorus').forEach((sc) => assert.deepEqual(sc.data[singer.id], a.scenes.find((x) => x.sec === sc.sec).data[singer.id], `${sc.sec} : même mélodie`));
});

/* ---------- Transitions : option fx (étape « Effets et transitions » de l'assistant) ---------- */
test('transitions : sans option fx (ou vide) la chanson est celle du plan ; un réglage égal au plan donne les mêmes notes', () => {
  const p = PRESETS.find((x) => x.id === 'powersoften');
  const tr = tracksOf(p);
  const spec = SS.BandSongs[p.id];
  const strip = (r) => JSON.stringify(r.scenes.map((s) => ({ ...s, id: 0 })));
  const base = strip(SS.bandSong.build(spec, p.id, tr));
  assert.equal(strip(SS.bandSong.build(spec, p.id, tr, { fx: null })), base);
  assert.equal(strip(SS.bandSong.build(spec, p.id, tr, { fx: {} })), base);
  // réglage explicite égal à celui du plan (junctionDefaults) : mêmes notes, pour toutes les jonctions de toutes les chansons
  // (montées de 8 ou 16 mesures, montée non suivie d'un drop, drop > drop2, scènes « break », sections répétées)
  const D = SS.bandSong.junctionDefaults;
  for (const q of PRESETS) {
    const sp = SS.BandSongs[q.id];
    const t2 = tracksOf(q);
    const ref = strip(SS.bandSong.build(sp, q.id, t2));
    const ids = sp.form.split(/\s+/).map((x) => x.split('*')[0]);
    const all = {};
    for (let i = 0; i < ids.length - 1; i++) {
      const key = `${ids[i]}>${ids[i + 1]}`;
      all[key] = D(sp, ids[i], ids[i + 1]);
      assert.equal(strip(SS.bandSong.build(sp, q.id, t2, { fx: { junctions: { [key]: all[key] } } })), ref, `${q.id} ${key} : réglages du plan = plan`);
    }
    assert.equal(strip(SS.bandSong.build(sp, q.id, t2, { fx: { junctions: all } })), ref, `${q.id} : toutes les jonctions au réglage du plan`);
  }
});

test('transitions : montée plus courte, coupure d\'une mesure, cymbale inversée, descente, passe-haut', () => {
  const p = PRESETS.find((x) => x.id === 'powersoften');
  const tr = tracksOf(p);
  const spec = SS.BandSongs[p.id];
  const SPB = 16;
  const nB = spec.sections.build.bars * SPB; // longueur de la montée en pas (selon le plan)
  const fxOf = (r, n) => r.scenes.find((s) => s.name === n).data.fx;
  const mk = (junction) => SS.bandSong.build(spec, p.id, tr, { fx: { junctions: { 'build>drop': junction } } });
  const r = mk({ riser: { len: 4 }, gap: { len: 16 }, rev: { on: true, len: 16 }, down: { on: true, len: 4 } });
  const riser = fxOf(r, 'Montée').events;
  assert.equal(riser[0].step, nB - 4 * SPB, 'montée de 4 mesures sur les 4 dernières');
  assert.ok(riser.some((e) => e.step === nB - SPB && e.len === 16), 'cymbale inversée sur la dernière mesure, malgré la coupure');
  const build = r.scenes.find((s) => s.name === 'Montée');
  for (const [id, d] of Object.entries(build.data)) {
    if (id === 'fx') continue;
    assert.ok(d.steps ? d.steps.slice(nB - SPB).every((v) => v === 0) : d.events.every((e) => e.step < nB - SPB), `${id} se tait sur la dernière mesure`);
  }
  assert.ok(fxOf(r, 'Drop').events.some((e) => e.step === 4 && e.len === 64), 'descente de 4 mesures après l\'impact');
  // longueurs de montée 4 / 8 / 16 mesures, plafonnées par la scène d'avant
  for (const len of [4, 8, 16, 32]) {
    const ev = fxOf(mk({ riser: { len }, gap: { len: 0 } }), 'Montée').events[0];
    const L = Math.min(len, spec.sections.build.bars) * SPB;
    assert.equal(ev.step, nB - L, `montée de ${len} mesures : début`);
    assert.equal(ev.len, L, `montée de ${len} mesures : longueur (plafonnée à la scène)`);
  }
  // la coupure d'un temps par défaut (« gap » du plan) s'applique à la montée qui précède le drop
  const base = SS.bandSong.build(spec, p.id, tr).scenes.find((s) => s.name === 'Montée');
  assert.ok(spec.sections.build.gap);
  for (const [id, d] of Object.entries(base.data)) {
    if (id === 'fx') continue;
    assert.ok(d.steps ? d.steps.slice(nB - 4).every((v) => v === 0) : d.events.every((e) => e.step + 0 < nB - 4), `${id} : silence d'un temps avant le drop`);
  }
  // passe-haut : l'ouverture finale suit la fréquence
  const hp = (hz) => mk({ hp: { on: true, freq: hz } }).scenes.find((s) => s.name === 'Montée').data.pad.auto.filter;
  const last = (f) => f[Math.max(...Object.keys(f).map(Number))];
  assert.ok(last(hp(2000)) > last(hp(777)) + 0.1);
  assert.equal(last(hp(777)), 0.55);
});

test('transitions : boucles de percussion par scène (vrai joue la boucle du style, faux coupe)', () => {
  const p = PRESETS.find((x) => x.id === 'powersoften');
  const tr = [...tracksOf(p), ...['sh', 'perc', 'misc'].map((pc) => ({ id: 'perc:' + pc, type: 'drum', sound: pc, band: { key: 'perc:' + pc } }))].filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i);
  const spec = SS.BandSongs[p.id];
  const loops = { intro: { sh: true, cg: false, tom: false }, groove: { sh: false, cg: true, tom: true } };
  const r = SS.bandSong.build(spec, p.id, tr, { fx: { perc: { style: 'latin', loops } } });
  const on = (n, id) => r.scenes.find((s) => s.name === n).data[id].steps.some((v) => v > 0);
  assert.ok(on('Intro', 'perc:sh') && !on('Intro', 'perc:perc') && !on('Intro', 'perc:misc'));
  assert.ok(!on('Groove', 'perc:sh') && on('Groove', 'perc:perc') && on('Groove', 'perc:misc'));
  const a = SS.bandSong.build(spec, p.id, tr, { fx: { perc: { style: 'minimal', loops } } });
  assert.notEqual(JSON.stringify(a.scenes[0].data['perc:sh']), JSON.stringify(r.scenes[0].data['perc:sh']), 'le style change la boucle');
  assert.deepEqual(r.scenes.find((s) => s.name === 'Drop').data['perc:sh'], SS.bandSong.build(spec, p.id, tr).scenes.find((s) => s.name === 'Drop').data['perc:sh'], 'une scène non réglée garde le plan');
});

test('EDM et techno : le groove est retenu, la montée avance, le dernier drop est le sommet, l\'outro se retire', () => {
  const vol = (d) => (d && d.auto && d.auto.volume ? d.auto.volume : null);
  const first = (l) => l[Math.min(...Object.keys(l).map(Number))];
  const last = (l) => l[Math.max(...Object.keys(l).map(Number))];
  for (const p of PRESETS.filter((x) => ['edm', 'techno'].includes(x.style))) {
    const spec = SS.BandSongs[p.id];
    if (!Object.values(spec.sections).some((x) => x.drums === 'drop')) continue; // deep house sans drop : rien ne change
    const tr = tracksOf(p);
    const s = SS.bandSong.build(spec, p.id, tr);
    const mels = tr.filter((t) => ['pad', 'arp', 'lead', 'keys', 'strings'].includes(t.band.key));
    const bySec = (id) => s.scenes.find((sc) => sc.sec === id);
    for (const sc of s.scenes) {
      const sec = spec.sections[sc.sec];
      if (sec.drums === 'main' && sc.sec !== 'outro') {
        // groove : nappes, arpège, lead plus bas ; basse filtrée et plus basse ; le drop n'a pas ces courbes de retenue
        mels.forEach((t) => plays(sc.data[t.id]) && assert.ok(vol(sc.data[t.id]) && first(vol(sc.data[t.id])) < 0.8, `${p.id} / ${sc.sec} : ${t.id} pas retenu`));
        if (sc.data.bass && plays(sc.data.bass)) assert.ok(first(vol(sc.data.bass)) < 0.7 && sc.data.bass.auto.filter[0] < 0, `${p.id} / ${sc.sec} : basse non retenue`);
      }
      if (sec.drums === 'build') {
        mels.forEach((t) => plays(sc.data[t.id]) && assert.ok(first(vol(sc.data[t.id])) < 0.5 && last(vol(sc.data[t.id])) === 1, `${p.id} : ${t.id} ne monte pas dans la montée`));
        const kick = tr.find((t) => t.sound === 'bd');
        if (kick && plays(sc.data[kick.id])) assert.ok(first(vol(sc.data[kick.id])) < 0.5, `${p.id} : le kick revient dans la montée`);
      }
      if (sec.drums === 'drop' && spec.sections[sc.sec] && sc.sec === Object.keys(spec.sections).filter((k) => spec.sections[k].drums === 'drop').pop()) {
        // dernier drop : pleine force (aucune retenue sur les nappes ni l'arpège)
        mels.forEach((t) => assert.ok(!vol(sc.data[t.id]), `${p.id} : ${t.id} retenu dans le dernier drop`));
      }
    }
    const outro = bySec('outro');
    if (outro && ['main', 'full', 'light'].includes(spec.sections.outro.drums)) {
      mels.forEach((t) => plays(outro.data[t.id]) && assert.ok(first(vol(outro.data[t.id])) <= 0.5, `${p.id} : ${t.id} de l'outro pas baissé`));
      const kick = tr.find((t) => t.sound === 'bd');
      assert.ok(plays(outro.data[kick.id]) && first(vol(outro.data[kick.id])) >= 0.7, `${p.id} : le kick de l'outro reste`);
    }
  }
  // synthwave et ambient : aucune courbe de volume ajoutée
  for (const p of PRESETS.filter((x) => ['synthwave', 'ambient'].includes(x.style) && !writesAuto(x))) {
    const s = SS.bandSong.build(SS.BandSongs[p.id], p.id, tracksOf(p));
    s.scenes.forEach((sc) => Object.values(sc.data).forEach((d) => assert.ok(!d.auto, `${p.id} : automation inattendue`)));
  }
});

test('EDM et techno : l\'automation choisie par l\'utilisateur remplace celle de la dynamique', () => {
  const p = PRESETS.find((x) => x.id === 'opus');
  const tr = tracksOf(p);
  const spec = SS.BandSongs.opus;
  const mine = { volume: { shape: 'flat', a: 1, b: 1 } };
  const s = SS.bandSong.build(spec, p.id, tr, { parts: { groove: { inst: { pad: { auto: mine } } } } });
  const g = s.scenes.find((sc) => sc.sec === 'groove');
  assert.ok(Object.values(g.data.pad.auto.volume).every((v) => v === 1), 'volume du groove : celui de l\'utilisateur');
  // progression de montée réglée dans l'assistant : le kick ne reçoit pas la courbe de la dynamique
  const sb = SS.bandSong.build(spec, p.id, tr, { parts: { build: { drums: { build: { preset: 'fast' } } } } }).scenes.find((sc) => sc.sec === 'build');
  const kick = tr.find((t) => t.sound === 'bd');
  assert.ok(!sb.data[kick.id].auto, 'le kick de la montée réglée dans l\'assistant garde son jeu');
  assert.ok(SS.bandSong.build(spec, p.id, tr).scenes.find((sc) => sc.sec === 'build').data[kick.id].auto.volume, 'le plan, lui, a la courbe de la dynamique');
});

test('3/4, 5/4, 6/8 et 12/8 : toutes les chansons se construisent à la bonne longueur, chaque musicien joue, le 4/4 revient ensuite', () => {
  for (const sig of ['3/4', '5/4', '6/8', '12/8']) {
    const spb = SS.bandSong.METERS[sig][0];
    for (const p of PRESETS) {
      const s = SS.bandSong.build(SS.BandSongs[p.id], p.id, tracksOf(p), { sig });
      for (const sc of s.scenes) {
        const n = sc.bars * spb;
        for (const [id, d] of Object.entries(sc.data)) {
          if (d.steps) assert.equal(d.steps.length, n, `${sig} ${p.id} ${sc.sec} ${id} : pas`);
          else for (const e of d.events) assert.ok(e.step >= 0 && e.step + e.len <= n + 0.01, `${sig} ${p.id} ${sc.sec} ${id} : note hors scène`);
        }
      }
      for (const t of tracksOf(p).filter((x) => x.id !== 'ambient')) assert.ok(s.scenes.some((sc) => sc.data[t.id] && plays(sc.data[t.id])), `${sig} ${p.id} : ${t.id} muet`);
    }
  }
  const s = SS.bandSong.build(SS.BandSongs[PRESETS[0].id], PRESETS[0].id, tracksOf(PRESETS[0]));
  assert.equal(SS.bandSong.meter().spb, 16);
  assert.ok(Object.values(s.scenes[0].data).every((d) => !d.steps || d.steps.length === s.scenes[0].bars * 16));
});

test('5/4 : appui sur le 1 et le 4 (3 + 2), deux accords dans une mesure = trois temps puis deux, motifs de 20 pas', () => {
  const B = SS.bandSong;
  B.setMeter('5/4');
  assert.deepEqual([B.meter().spb, B.halfBar(), B.backbeats(), B.splitBar(1), B.splitBar(2), B.splitBar(4)], [20, 12, [8, 16], [0], [0, 12], [0, 8, 12, 16]]);
  for (const id of ['ballade54', 'balance54', 'marche54', 'octaves54', 'pedale54']) assert.ok(B.motifBar(id) === 20 && B.meterOK('bass', id, '5/4') && !B.meterOK('bass', id, '4/4'), id);
  for (const id of ['accord54', 'basse54', 'synco54', 'arp54']) assert.ok(B.meterOK('chords', id, '5/4') && !B.meterOK('chords', id, '3/4'), id);
  const p = PRESETS.find((x) => x.id === 'lampions');
  const spec = { ...SS.BandSongs.lampions, sections: { ...SS.BandSongs.lampions.sections, verse: { bars: 2, chords: 'I IV | V', drums: 'full', bass: 'half' } } };
  const verse = B.build(spec, 'lampions', tracksOf(p), { sig: '5/4' }).scenes.find((s) => s.sec === 'verse');
  const bass = tracksOf(p).find((t) => t.band.key === 'bass');
  assert.deepEqual(verse.data[bass.id].events.map((e) => e.step), [0, 12, 20, 32]);
  B.setMeter('4/4');
  assert.deepEqual([B.splitBar(2), B.splitBar(4)], [[0, 8], [0, 4, 8, 12]]);
});

test('salsa écrite en croches (eighths) : la section de cuivres joue ses jeux à la bonne vitesse', () => {
  const p = PRESETS.find((x) => x.id === 'calle');
  assert.ok(SS.BandSongs.calle.eighths);
  const s = SS.bandSong.build(SS.BandSongs.calle, 'calle', tracksOf(p));
  const mambo = s.scenes.find((sc) => sc.sec === 'instr').data['horns:salsa-t1'].events;
  // Mambo 2-3 : 7 attaques sur deux mesures jouées, soit une mesure de la grille (16 croches)
  assert.equal(mambo.filter((e) => e.step < 16).length, 7);
});

/* ---------- Afterlife (esprit Tale of Us) : ostinatos écrits qui suivent les accords et la tonalité ---------- */
test('esprit Tale of Us : chaque morceau joue son ostinato écrit, dans la gamme, et le transpose avec la tonalité', () => {
  const ROLE = { monolithe: 'keys', orbite: 'arp', requiem: 'strings', heurespales: 'arp', rivesansfin: 'keys' };
  for (const [id, role] of Object.entries(ROLE)) {
    const p = PRESETS.find((x) => x.id === id);
    assert.ok(p && p.style === 'techno' && /Tale of Us/.test(p.artist), `${id} : modèle techno`);
    const spec = SS.BandSongs[id];
    const tr = tracksOf(p);
    const t = tr.find((x) => x.band.key === role);
    const a = SS.bandSong.build(spec, id, tr);
    const sc = a.scenes.find((s) => s.sec === 'drop');
    const ev = sc.data[t.id].events;
    assert.ok(ev.length >= sc.bars * 8, `${id} : ostinato trop clairsemé au drop`);
    // la partie écrite est celle du plan (rejouée), dans la gamme de la chanson ou de l'accord (V majeur, VII)
    const want = spec.sections.drop.notes[role];
    assert.deepEqual(ev.slice(0, 8).map((e) => e.notes[0]), want.slice(0, 8).map((e) => e.notes[0]), `${id} : ostinato du plan`);
    // tonalité changée dans l'assistant (un ton plus haut) : l'ostinato suit
    const up = SS.bandSong.build({ ...spec, key: spec.key.replace(/^\S+/, (k) => ({ A: 'B', F: 'G', D: 'E', G: 'A', E: 'F♯' })[k]) }, id, tr);
    const ev2 = up.scenes.find((s) => s.sec === 'drop').data[t.id].events;
    assert.deepEqual(ev2.slice(0, 8).map((e) => e.notes[0]), ev.slice(0, 8).map((e) => e.notes[0] + 2), `${id} : l'ostinato ne suit pas la tonalité`);
  }
});
