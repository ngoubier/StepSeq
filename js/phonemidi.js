/*
 * Téléphone (telephone.html) : démarrer une chanson depuis un fichier MIDI. Fonctions pures, sans DOM.
 * Le fichier est lu par SS.midi.importFile (pistes, parties qui se répètent, tempo, tonalité) ; ici on en tire une
 * recette du téléphone (js/phonesong.js) : une scène par partie (Couplet, Refrain…), ses accords lus dans les notes, et,
 * avec les « notes du fichier », la partie de chaque musicien écrite comme dans les écrans Pas et Jouer (recipe.edits).
 *
 *   SS.phoneMidi.read(octets, nom du fichier)     → analyse : { name, tempo, key, meter, bars, rows, … }
 *     rows : une par piste du fichier (toute la batterie en une) : { id, name, info, drum, notes, guess }
 *   SS.phoneMidi.assign(rows, roles)              → { [piste]: musicien du téléphone (« keys2 ») ou null }
 *   SS.phoneMidi.recipeOf(analyse, style, o)      → { recipe, cut } ; o = { roles: { [piste]: type | null }, notes: true }
 *     notes : false = « Jeu StepSeq » (tempo, tonalité, accords et parties seulement) ; cut : scènes laissées de côté
 *   SS.phoneMidi.summary(analyse)                 « 120 BPM · La mineur · 40 mesures »
 *
 * L'écran (tuile « Importer un MIDI », feuille « Qui joue quoi ») est dans js/phone.js.
 */
window.SS = window.SS || {};
SS.phoneMidi = (() => {
  const P = () => SS.phoneSong;
  const pc = (n) => ((n % 12) + 12) % 12;
  /** Tailles de scène essayées, de la plus grande à la plus petite (celles du téléphone). */
  const sizes = () => [...P().BARS].sort((a, b) => b - a);
  const SCENES_MAX = 24;

  /** Famille General MIDI (programme 0–127) → musicien, ou null si le programme ne dit rien (piano par défaut). */
  function byProgram(p) {
    if (p >= 32 && p <= 39) return 'bass';
    if (p >= 24 && p <= 31) return 'guitar';
    if ((p >= 40 && p <= 55) || (p >= 88 && p <= 95)) return 'pad';
    if (p >= 56 && p <= 63) return 'horns';
    if ((p >= 64 && p <= 87) || (p >= 104 && p <= 111)) return 'solo';
    if (p >= 1 && p <= 23) return 'keys';
    return null;
  }
  const NAMES = [
    [/bass|basse/i, 'bass'],
    [/lead|melod|mélod|voix|vocal|voice|solo|chant/i, 'solo'],
    [/pad|nappe|string|cordes|choir|chœur/i, 'pad'],
    [/brass|cuivre|horn/i, 'horns'],
    [/guit/i, 'guitar'],
    [/piano|keys|clavier|organ|orgue|rhodes/i, 'keys'],
  ];

  /** Musicien deviné d'une piste instrument : son nom, puis son programme, puis ses notes. */
  function guessRole(row) {
    const named = NAMES.find(([re]) => re.test(row.name));
    if (named) return named[1];
    const prog = byProgram(row.program);
    if (prog) return prog;
    if (row.mono && row.median < 52) return 'bass';
    return row.mono ? 'solo' : 'keys';
  }

  /** Résumé d'une piste pour la feuille « Qui joue quoi ». */
  const infoOf = (row) => `${row.drum ? 'batterie' : row.median < 52 ? 'notes graves' : row.mono ? 'mélodie' : 'accords'} · ${row.notes} note${row.notes > 1 ? 's' : ''}`;

  function read(buf, file) {
    const name = SS.phoneReprise.titleOf(file);
    // LinnDrum : chaque piste de batterie garde son élément (bd, sd…) ; similar : des parties qui diffèrent restent à part
    const opts = { title: name, machine: 'LinnDrum', similar: 0.999 };
    let { project, report } = SS.midi.importFile(buf, opts);
    let meter = report.timeSig.join('/');
    let odd = null; // mesure que le téléphone ne joue pas (5/4, 7/8…) : les notes sont posées en 4/4, au même endroit
    if (!P().METERS.includes(meter)) {
      odd = meter;
      ({ project, report } = SS.midi.importFile(buf, { ...opts, sig: [4, 4] }));
      meter = '4/4';
    }
    const evs = (t) => project.scenes.flatMap((sc) => (sc.data[t.id] && sc.data[t.id].events) || []);
    const rows = [];
    const drums = [];
    project.tracks.forEach((t, i) => {
      const rep = report.tracks[i];
      if (t.type === 'drum') return drums.push({ t, notes: rep.notes });
      const list = evs(t);
      const pitches = list.flatMap((e) => e.notes).sort((a, b) => a - b);
      const chords = list.filter((e, k) => e.notes.length > 1 || (k && list[k - 1].step === e.step)).length;
      const m = /\(GM (\d+)\)$/.exec(rep.sound || '');
      const row = { id: t.id, tracks: [t.id], drum: false, name: t.name, notes: rep.notes, program: m ? +m[1] - 1 : 0, mono: chords < list.length * 0.1, median: pitches[Math.floor(pitches.length / 2)] || 60 };
      row.guess = guessRole(row);
      row.info = infoOf(row);
      rows.push(row);
    });
    if (drums.length) {
      const row = { id: 'drums', tracks: drums.map((d) => d.t.id), drum: true, name: 'Batterie', notes: drums.reduce((a, d) => a + d.notes, 0), guess: 'drums' };
      row.info = infoOf(row);
      rows.unshift(row);
    }
    // au plus 6 musiciens : les pistes en trop (les moins fournies) sont ignorées au départ
    const fits = assign(rows, Object.fromEntries(rows.map((r) => [r.id, r.guess])));
    rows.forEach((r) => !fits[r.id] && (r.guess = null));
    return { name, project, tempo: report.tempo, key: keyOf(report.key, buf), meter, odd, bars: report.covered, rows };
  }

  /**
   * Tonalité : celle estimée sur les notes ; si l'armure du fichier annonce le mineur relatif (Do majeur trouvé, La
   * mineur écrit : mêmes notes), c'est elle qui tranche. Une armure « majeur » est souvent écrite par défaut : ignorée.
   */
  function keyOf(key, buf) {
    const k = key || { tonic: 'C', mode: 'major' };
    const acc = k.tonic.slice(1);
    const tonic = pc(SS.LETTER_PC[k.tonic[0]] + (/[#♯]/.test(acc) ? 1 : /[b♭]/.test(acc) ? -1 : 0));
    if (k.mode !== 'major') return { pc: tonic, mode: 'minor' };
    const sig = SS.midiFile.parse(buf).tracks.flat().find((e) => e.type === 'meta' && e.meta === 0x59);
    const relative = pc(tonic + 9);
    return sig && sig.mi === 1 && pc(sig.sf * 7 + 9) === relative ? { pc: relative, mode: 'minor' } : { pc: tonic, mode: 'major' };
  }

  /**
   * Musicien du téléphone de chaque piste : deux du même type au plus (une batterie), 6 en tout ; une troisième piste
   * d'un type rejoint la deuxième (leurs notes sont réunies). Les plus fournies sont servies d'abord.
   */
  function assign(rows, roles) {
    const p = P();
    const out = {};
    const used = [];
    const order = [...rows].sort((a, b) => b.drum - a.drum || b.notes - a.notes);
    order.forEach((row) => {
      const kind = roles[row.id];
      out[row.id] = null;
      if (!kind) return;
      const slots = kind === 'drums' ? ['drums'] : [kind, kind + '2'];
      const free = slots.find((id) => !used.includes(id));
      if (free && used.length < p.MAX_PLAYERS) {
        used.push(free);
        out[row.id] = free;
      } else out[row.id] = [...slots].reverse().find((id) => used.includes(id)) || null;
    });
    return out;
  }

  /* ---------- Accords lus dans les notes ---------- */
  const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  /** Accord majeur ou mineur qui colle le mieux aux poids des 12 notes (w) avec la basse `bass` ; null sans notes. */
  function bestChord(w, bass) {
    const total = w.reduce((a, x) => a + x, 0);
    if (!total) return null;
    let best = null;
    for (let root = 0; root < 12; root++)
      for (const minor of [false, true]) {
        const notes = [root, pc(root + (minor ? 3 : 4)), pc(root + 7)];
        const inside = notes.reduce((a, n) => a + w[n], 0);
        const score = inside - 0.5 * (total - inside) + (bass === root ? 0.25 * total : 0) + 0.01 * w[root];
        if (!best || score > best.score) best = { sym: ROOTS[root] + (minor ? 'm' : ''), score };
      }
    return best.sym;
  }

  /** Accords d'une mesure (une ou deux demi-mesures) d'après des notes [{ step, len, n }]. */
  function barChords(notes, spb, halves) {
    const over = (from, to) => {
      const w = new Array(12).fill(0);
      let low = null;
      notes.forEach((x) => {
        const d = Math.min(to, x.step + x.len) - Math.max(from, x.step);
        if (d <= 0) return;
        w[pc(x.n)] += d;
        if (low == null || x.n < low) low = x.n;
      });
      return bestChord(w, low == null ? null : pc(low));
    };
    const whole = over(0, spb);
    if (!halves) return whole ? [whole] : [];
    const a = over(0, spb / 2);
    const b = over(spb / 2, spb);
    return a && b && a !== b ? [a, b] : whole ? [whole] : [];
  }

  /** Notes (hors batterie) d'un morceau de scène, en pas depuis son début. */
  function pitched(an, scene, from, to) {
    const out = [];
    an.project.tracks.forEach((t) => {
      if (t.type === 'drum') return;
      ((scene.data[t.id] && scene.data[t.id].events) || []).forEach((e) => {
        if (e.step >= to || e.step + e.len <= from) return;
        e.notes.forEach((n) => out.push({ step: e.step - from, len: e.len, n }));
      });
    });
    return out;
  }

  /** Grille d'accords d'un morceau de scène en chiffres romains : { toks, lens } (8 cases au plus). */
  function gridOfChunk(an, chunk, spb) {
    const halves = an.meter !== '3/4';
    let prev = an.key.mode === 'minor' ? 'i' : 'I';
    const bars = Array.from({ length: chunk.bars }, (_, b) => {
      const from = (chunk.from + b) * spb;
      const syms = barChords(pitched(an, chunk.scene, from, from + spb), spb, halves);
      const toks = syms.map((s) => SS.phoneReprise.romanOf(s, an.key) || prev);
      if (toks.length) prev = toks[toks.length - 1];
      return (toks.length ? toks : [prev]).map((tok) => ({ tok, doubt: false, alts: [tok] }));
    });
    return SS.phoneReprise.gridOf(bars, P().CHORDS_MAX);
  }

  /**
   * Les scènes du fichier découpées aux longueurs du téléphone (16 mesures au plus ; 8 si les accords n'y tiennent pas) :
   * [{ scene, from, bars, name, key }] dans l'ordre du morceau.
   */
  function chunksOf(an, spb) {
    const byId = new Map(an.project.scenes.map((s) => [s.id, s]));
    const cut = (scene) => {
      const out = [];
      for (let from = 0; from < scene.bars; ) {
        let bars = sizes().find((s) => s <= scene.bars - from);
        if (bars > 8) {
          const g = gridOfChunk(an, { scene, from, bars }, spb);
          if (g.toks.length > P().CHORDS_MAX || g.lens.reduce((a, l) => a + l, 0) > bars) bars = 8;
        }
        out.push({ scene, from, bars, key: `${scene.id}:${from}`, name: scene.name });
        from += bars;
      }
      return out;
    };
    const cuts = new Map(an.project.scenes.map((s) => [s.id, cut(s)]));
    const seq = [];
    an.project.song.forEach((b) => {
      const list = cuts.get(byId.get(b.scene).id);
      if (list.length === 1) seq.push({ chunk: list[0], n: b.repeat });
      else for (let i = 0; i < b.repeat; i++) list.forEach((chunk) => seq.push({ chunk, n: 1 }));
    });
    return seq;
  }

  /** Partie écrite de la batterie pour un morceau de scène : { K, S, C, H, O, …, len } ou null si elle se tait. */
  function drumEdit(an, row, chunk, spb) {
    const p = P();
    const W = chunk.bars * spb;
    const lanes = Object.fromEntries(['K', 'S', 'C', 'H', 'O'].map((k) => [k, new Array(W).fill(0)]));
    let any = false;
    row.tracks.forEach((tid) => {
      const t = an.project.tracks.find((x) => x.id === tid);
      const lane = p.laneOfSnd(t.sound) || 'perc';
      const steps = (chunk.scene.data[tid] && chunk.scene.data[tid].steps) || [];
      for (let i = 0; i < W; i++) {
        const v = steps[chunk.from * spb + i] || 0;
        if (v <= 0) continue;
        lanes[lane] = lanes[lane] || new Array(W).fill(0);
        lanes[lane][i] = Math.max(lanes[lane][i], v);
        any = true;
      }
    });
    if (!any) return null;
    return { ...Object.fromEntries(Object.entries(lanes).map(([k, v]) => [k, v.map((x) => (x > 0 ? p.padLevel(x) : '-')).join('')])), len: chunk.bars };
  }

  /** Notes écrites d'un musicien pour un morceau de scène : [[pas, durée, note, force]], vide s'il se tait. */
  function absEdit(an, rows, kind, chunk, spb) {
    const from = chunk.from * spb;
    const W = chunk.bars * spb;
    const at = new Map(); // pas → { note: [pas, durée, note, force] }
    rows.forEach((row) => row.tracks.forEach((tid) => {
      ((chunk.scene.data[tid] && chunk.scene.data[tid].events) || []).forEach((e) => {
        // une note tenue par-dessus une coupure continue dans le morceau suivant
        const start = Math.max(e.step, from);
        const end = Math.min(e.step + e.len, from + W);
        if (start >= end) return;
        const st = start - from;
        const list = at.get(st) || {};
        e.notes.forEach((n) => (list[n] = [st, end - start, n, e.vel]));
        at.set(st, list);
      });
    }));
    const max = P().ABS_MAX[kind];
    const out = [];
    at.forEach((list) => {
      const notes = Object.values(list).sort((a, b) => a[2] - b[2]);
      // une voix : la plus grave pour la basse, la plus aiguë pour une mélodie
      out.push(...(max === 1 ? [notes[kind === 'bass' ? 0 : notes.length - 1]] : notes.slice(0, max)));
    });
    return P().cleanAbs(out, kind, chunk.bars).abs;
  }

  /** Le musicien joue-t-il quelque chose dans ce morceau de scène ? */
  function plays(an, rows, chunk, spb) {
    const from = chunk.from * spb;
    const to = from + chunk.bars * spb;
    return rows.some((row) => row.tracks.some((tid) => {
      const d = chunk.scene.data[tid] || {};
      return (d.steps || []).slice(from, to).some((v) => v > 0) || (d.events || []).some((e) => e.step < to && e.step + e.len > from);
    }));
  }

  /** Cuivres : le soliste pour une piste à une voix (ses notes sont gardées), sinon la section (elle suit les accords). */
  function hornPick(r, id, rows) {
    if (!rows.every((row) => row.mono)) return;
    const list = P().sounds(id, r);
    for (let i = 0; i < list.length; i++) {
      P().setPick(r, id, i);
      if (P().hornOf(id, r).solo) return;
    }
    P().setPick(r, id, 0);
  }

  function recipeOf(an, styleId, o = {}) {
    const p = P();
    const keep = o.notes !== false;
    const r = p.fresh(styleId);
    if (an.meter !== '4/4') r.meter = an.meter;
    p.useMeter(r);
    const spb = p.STEPS;
    r.tempo = Math.round(Math.min(p.TEMPO_MAX, Math.max(p.TEMPO_MIN, an.tempo)));
    r.tonic = an.key.pc;
    r.mode = an.key.mode;
    const roles = o.roles || Object.fromEntries(an.rows.map((row) => [row.id, row.guess]));
    const who = assign(an.rows, roles);
    const rowsOf = {};
    an.rows.forEach((row) => who[row.id] && (rowsOf[who[row.id]] = rowsOf[who[row.id]] || []).push(row));
    p.PLAYERS.forEach((id) => (r.mus[id] = { on: !!rowsOf[id], pick: 0 }));
    Object.keys(rowsOf).forEach((id) => p.kindOf(id) === 'horns' && hornPick(r, id, rowsOf[id]));

    // les scènes : un type du téléphone par morceau (Couplet, Couplet 2…), dans l'ordre, 24 au plus
    const seq = chunksOf(an, spb);
    const ids = new Map(); // morceau → type de scène
    const used = new Set();
    const reps = [];
    r.scenes = [];
    let left = 0;
    seq.forEach(({ chunk, n }) => {
      let id = ids.get(chunk.key);
      if (!id) {
        const base = SS.phoneReprise.baseOfName(chunk.name);
        id = base;
        for (let k = 2; used.has(id) && k <= SCENES_MAX; k++) id = base + k;
        if (used.has(id)) return void left++;
        used.add(id);
        ids.set(chunk.key, id);
        chunk.id = id;
      }
      for (let k = n; k > 0; k -= p.REPS_MAX) {
        if (r.scenes.length >= SCENES_MAX) return void left++;
        r.scenes.push(id);
        reps.push(Math.min(p.REPS_MAX, k));
      }
    });
    if (!r.scenes.length) return null;
    if (reps.some((n) => n > 1)) r.reps = reps;

    r.parts = {};
    r.edits = {};
    let colors = 0;
    const done = new Set();
    seq.forEach(({ chunk }) => {
      const sc = ids.get(chunk.key);
      if (!sc || done.has(sc) || !r.scenes.includes(sc)) return;
      done.add(sc);
      if (sc !== p.baseOf(sc)) (r.types = r.types || {})[sc] = { color: p.COPY_COLORS[colors++ % p.COPY_COLORS.length] };
      const part = chunk.name.replace(/ [a-z]$/, ''); // « Couplet b » → « Couplet 2 » (le nom de la scène dupliquée)
      if (!/^(outro|scène)/i.test(part)) p.renameScene(r, sc, part); // refusé si le nom est déjà pris
      p.setBars(r, sc, chunk.bars);
      const g = gridOfChunk(an, chunk, spb);
      p.setChords(r, sc, g.toks, g.lens);
      Object.entries(rowsOf).forEach(([id, rows]) => {
        const kind = p.kindOf(id);
        if (!plays(an, rows, chunk, spb)) return p.setPart(r, id, sc, 'off');
        if (!keep || kind === 'pad' || (kind === 'horns' && !p.hornOf(id, r).solo)) return;
        if (kind === 'drums') {
          const e = drumEdit(an, rows[0], chunk, spb);
          if (!e) return;
          Object.keys(e).forEach((k) => k !== 'len' && e[k].includes('x') + e[k].includes('o') + e[k].includes('.') && p.addPiece(r, id, p.sndOfLane(k)));
          p.setEdit(r, id, sc, e);
        } else p.setEdit(r, id, sc, { abs: absEdit(an, rows, kind, chunk, spb), len: chunk.bars, top: chunk.bars });
      });
      // le fichier joue là où le plan du style se tait (une nappe en intro) : un motif du style pour la scène
      Object.entries(rowsOf).forEach(([id, rows]) => {
        if (!plays(an, rows, chunk, spb) || p.partLabel(r, id, sc).plays) return;
        const m = p.stars(id, sc, r)[0] || p.motifs(id, r)[0];
        if (m) p.setPart(r, id, sc, m);
      });
    });
    r.cover = { name: an.name, spans: {} };
    return { recipe: p.clean(r), cut: left };
  }

  const summary = (an) => `${Math.round(an.tempo)} BPM · ${P().keyLabel({ tonic: an.key.pc, mode: an.key.mode })}${an.meter === '4/4' ? '' : ' · ' + an.meter} · ${an.bars} mesure${an.bars > 1 ? 's' : ''}${an.odd ? ` de 4/4 (fichier en ${an.odd})` : ''}`;

  return { read, assign, recipeOf, summary, bestChord, barChords };
})();
