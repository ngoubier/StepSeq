/*
 * Téléphone : aller-retour avec l'ordinateur. Une chanson faite (ou retouchée) sur l'ordinateur s'ouvre sur le téléphone ;
 * le téléphone ne refait que ce qu'on y touche, tout le reste est gardé tel quel.
 *   SS.phonePc.importer(projet, recette?, empreinte?)  → recette : chaque case reprend « De l'ordinateur » ; avec l'ancienne
 *                                  recette du téléphone, les cases et les sons que l'ordinateur n'a pas touchés la gardent
 *   SS.phonePc.forEngine(recette)          → la même sans les parties de l'ordinateur (pour le moteur)
 *   SS.phonePc.merge(construite, recette)  → la chanson d'origine, avec ce que le téléphone a changé
 *   SS.phonePc.sig(projet), same(a, b)     → empreinte (pistes, sons, mixage, scènes) ; deux empreintes pareilles ?
 *   SS.phonePc.load(clé, projet), get(clé), keyOf(projet) → chansons d'origine gardées en mémoire (recipe.pc.src est une clé)
 *   SS.phonePc.isPc(partie), isOrd(mu), cellOf(r, mu, sc), points(r, mu, sc), soundOf(r, mu), pieces(r, mu), tracksOf(r, mu)
 *   SS.phonePc.clean(pc), cleanMus(x)      → champs relus d'un fichier
 *
 * recipe.pc = {
 *   src     clé de la chanson d'origine (rangée à côté de la recette : project.phoneSrc)
 *   tempo, tonic, mode, form   ce que la recette disait à l'ouverture : pareil = on garde l'original (ordre, ×n, tempo…)
 *   tr      { piste: musicien }    sc { type de scène: scène d'origine }    dup { type: scène dont elle est la copie }
 *   nm      { type: nom à l'ouverture }   mn { musicien: nom à l'ouverture }
 *   base    { musicien: [son, réglages] }  sons du téléphone que l'ordinateur n'a pas changés
 *   ly      vrai : les paroles des scènes ont été lues (des vers absents de la recette ont été effacés au téléphone)
 *   ch      { type: [accords, un par mesure] }  accords entendus dans la scène : ceux du « modèle » à l'écran Accords
 * }
 * Partie d'une case : « pc:<scène d'origine> » = la partie faite sur l'ordinateur. mus[id].son = 'pc' : le son de
 * l'ordinateur. Musicien que le téléphone ne sait pas écrire (Cordes, Arpège…) : « ordA », « ordB »… (son 'pc', role).
 * Utilisé par js/phonesong.js (build, fromProject) et js/phone.js. Tests : tests/phonepc.test.js, tests/e2e/phone-ordi.js.
 */
window.SS = window.SS || {};
SS.phonePc = (() => {
  const P = () => SS.phoneSong;
  const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const mod = (n, m) => ((n % m) + m) % m;
  const PC = /^pc:(.+)$/;
  const isPc = (v) => typeof v === 'string' && PC.test(v);
  const isOrd = (id) => /^ord[A-Z]{1,2}$/.test(String(id || ''));

  /* ---------- Chansons d'origine ---------- */
  const SRC = new Map();
  const load = (key, proj) => void (key && proj && SRC.set(key, proj));
  const get = (key) => SRC.get(key) || null;
  function hash(txt) {
    let h = 2166136261;
    for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }
  /** Texte d'une valeur, les champs toujours dans le même ordre (un champ absent ou vide ne compte pas). */
  function text(x) {
    if (x === undefined || x === null || x === false) return '';
    if (typeof x === 'number') return String(Math.round(x * 1e4) / 1e4);
    if (Array.isArray(x)) return '[' + x.map(text).join(',') + ']';
    if (typeof x !== 'object') return JSON.stringify(x);
    return '{' + Object.keys(x).sort().map((k) => [k, text(x[k])]).filter(([, v]) => v && v !== '{}').map(([k, v]) => k + ':' + v).join(',') + '}';
  }
  const PHONE = ['phone', 'phoneSig', 'phoneSrc', 'phoneHere', 'phoneTodo'];
  const bare = (d) => Object.fromEntries(Object.entries(d).filter(([k]) => !PHONE.includes(k)));
  /** Clé d'une chanson : la même pour le même contenu (une chanson en attente la retrouve après un rechargement). */
  const keyOf = (d) => 's' + hash(text(bare(d)));

  /* ---------- Empreinte ---------- */
  const SOUND = ['type', 'family', 'instrument', 'sfv', 'junoPatch', 'juno', 'sd', 'source', 'sound', 'machine', 'bank', 'variant', 'tune', 'sampler', 'sampleName', 'ambient'];
  const MIX = ['volume', 'mix', 'fx', 'arp', 'arpOn', 'follow', 'length', 'nudge', 'feel', 'mute', 'solo'];
  const pick = (t, keys) => Object.fromEntries(keys.map((k) => [k, t[k]]));
  const soundSig = (t) => hash(text(pick(t, SOUND)));
  /** Ce qu'une piste joue dans une scène (notes, courbes, muette ou non), en empreinte. */
  function cellSig(t, sc) {
    const d = (sc.data || {})[t.id] || {};
    const steps = (d.steps || []).some(Boolean) ? d.steps.map((v) => v || 0) : undefined;
    return hash(text({ bars: sc.bars, steps, events: d.events && d.events.length ? d.events.map((e) => ({ ...e, lyric: undefined })) : undefined, auto: d.auto, autoLen: d.autoLen, rat: d.rat, cond: d.cond, shf: d.shf, mute: (sc.mute || {})[t.id] }));
  }
  /** Empreinte d'une chanson normalisée : ce que l'ordinateur pourrait changer, piste par piste et scène par scène. */
  function sig(p) {
    const t = {};
    p.tracks.forEach((x) => (t[x.id] = [P().playerOfTrack(x) || '', soundSig(x), hash(text(pick(x, MIX)))]));
    const c = {};
    p.scenes.forEach((sc) => (c[sc.id] = Object.fromEntries(p.tracks.map((x) => [x.id, cellSig(x, sc)]))));
    return { t, c, g: hash(text([p.tempo, p.timeSig, p.song, p.scenes.map((sc) => ({ ...sc, data: undefined, mute: undefined })), p.master, p.returns, p.groove])) };
  }
  const same = (a, b) => !!a && !!b && text(a) === text(b);

  /* ---------- Ce qu'une piste joue ---------- */
  /** La piste joue-t-elle dans cette scène ? Une piste qui suit les accords ou un module joue sans notes écrites. */
  function plays(t, sc) {
    const d = (sc.data || {})[t.id] || {};
    if ((d.events && d.events.length) || (d.steps && d.steps.some((v) => v > 0))) return true;
    return t.family === 'ambient' || !!(t.follow && sc.grid && sc.grid.chords.length);
  }
  const muted = (t, sc) => !!(sc.mute && sc.mute[t.id]);
  const setMute = (sc, id) => ((sc.mute = sc.mute || {})[id] = true);
  function unmute(sc, id) {
    if (!sc.mute || !sc.mute[id]) return;
    delete sc.mute[id];
    if (!Object.keys(sc.mute).length) delete sc.mute;
  }
  /** Le contenu d'une piste à une autre longueur (en pas) : coupé, ou rejoué depuis le début. */
  function fit(d, from, to) {
    if (!d || from === to || !from) return d;
    const o = { ...d };
    if (Array.isArray(d.steps)) o.steps = Array.from({ length: to }, (_, i) => d.steps[i % from] || 0);
    ['rat', 'cond', 'shf'].forEach((k) => {
      if (!d[k]) return;
      o[k] = {};
      for (let at = 0; at < to; at += from) Object.entries(d[k]).forEach(([s, v]) => +s < from && +s + at < to && (o[k][+s + at] = clone(v)));
    });
    if (Array.isArray(d.events)) {
      o.events = [];
      for (let at = 0; at < to; at += from) d.events.forEach((e) => e.step + at < to && o.events.push({ ...clone(e), step: e.step + at, len: Math.min(e.len, to - e.step - at) }));
    }
    if (d.auto && to > from && !d.autoLen) o.autoLen = from; // les courbes se rejouent avec les notes
    return o;
  }

  /* ---------- Ouvrir une chanson de l'ordinateur ---------- */
  const roleOf = (t) => (t.band && typeof t.band.key === 'string' ? t.band.key.split(':')[0] : null);
  /** Rôle de l'assistant → type de musicien du téléphone (les autres : De l'ordinateur ou Ne joue pas). */
  const KIND = { drums: 'drums', bass: 'bass', keys: 'keys', pad: 'pad', guitar: 'guitar', horns: 'horns', lead: 'solo', sax: 'solo', arp: 'arp' };
  const FAMILY = { bass: 'bass', keys: 'keys', organ: 'keys', pads: 'pad', strings: 'pad', guitar: 'guitar' };
  const nameOf = (x) => P().cleanName(x);
  const roleName = (x) => String(x || '').replace(/[^a-z]/g, '').slice(0, 12);
  const ordId = (n) => 'ord' + (n >= 26 ? String.fromCharCode(64 + Math.floor(n / 26)) : '') + String.fromCharCode(65 + (n % 26));

  /** Les musiciens d'une chanson : [{ kind (null : inconnu du téléphone), tracks, name, role, mu (celui de l'ancienne recette) }]. */
  function groupsOf(p, r0, sig0) {
    const out = [];
    const by = new Map();
    const add = (key, o, t) => {
      if (!by.has(key)) {
        by.set(key, { ...o, tracks: [] });
        out.push(by.get(key));
      }
      by.get(key).tracks.push(t);
    };
    const old = (t) => {
      if (!r0) return null;
      const mu = (r0.pc && r0.pc.tr[t.id]) || t.tel || (sig0 && sig0.t[t.id] && sig0.t[t.id][0]) || null;
      return mu && r0.mus[mu] && r0.mus[mu].on ? mu : null;
    };
    p.tracks.forEach((t) => {
      const mu = old(t);
      if (mu) return add('=' + mu, { mu, kind: isOrd(mu) ? null : P().kindOf(mu), role: r0.mus[mu].role, name: r0.mus[mu].name }, t);
      const role = roleOf(t);
      if (role) {
        const R = (SS.Band && SS.Band.ROLES && SS.Band.ROLES[role]) || {};
        const kind = (role === 'drums') === (t.type === 'drum') ? KIND[role] || null : null;
        return add(`${t.band.musician || role}|${kind || role}`, { kind, role, name: kind ? null : R.short || t.name }, t);
      }
      if (t.type === 'drum') return add('drums', { kind: 'drums', role: 'drums', name: null }, t);
      add('#' + t.id, { kind: FAMILY[t.family] || null, role: t.family, name: t.name }, t);
    });
    // les pistes de batterie ajoutées à la main rejoignent la batterie de l'assistant
    const loose = by.get('drums');
    const kit = out.find((g) => g.kind === 'drums' && g !== loose);
    if (kit && loose) {
      kit.tracks.push(...loose.tracks);
      out.splice(out.indexOf(loose), 1);
    }
    return out;
  }

  /** Son de la liste du musicien que jouent ces pistes (indice), -1 s'il n'y est pas. */
  function indexOf(mu, tracks, r) {
    const list = P().sounds(mu, r);
    if (P().kindOf(mu) === 'guitar') return list.findIndex((s) => s.tok === P().gtrNow(tracks[0].instrument));
    if (P().kindOf(mu) !== 'drums') return list.findIndex((s) => s.tok === tracks[0].instrument);
    const t = tracks.find((x) => x.sound === 'bd') || tracks[0];
    return list.findIndex((s) => {
      try {
        const o = SS.Band.pieceOpts(s.tok, t.sound).opts;
        return o.source === t.source && o.machine === t.machine && (o.bank || null) === (t.bank || null);
      } catch (e) {
        return false; // pièce absente de ce kit
      }
    });
  }
  /** Son du téléphone le plus proche : il sert aux parties choisies au téléphone (formation des Cuivres, guitare électrique ou non). */
  function pickOf(mu, tracks, r) {
    if (P().kindOf(mu) !== 'horns') return Math.max(0, indexOf(mu, tracks, r));
    const keys = tracks.map((t) => t.band && t.band.key);
    let best = 0;
    let i = 0;
    P().sounds(mu, r).forEach((_, n) => {
      const h = P().hornOf(mu, { ...r, mus: { ...r.mus, [mu]: { on: true, pick: n } } });
      if (h.solo) return;
      const form = SS.horns.players(h.form);
      const score = form.filter((x) => keys.includes('horns:' + x.key)).length - Math.abs(form.length - keys.length) / 100;
      if (score > best) [best, i] = [score, n];
    });
    return i;
  }

  /** Types des scènes : celui de l'assistant ou du téléphone s'il est libre, sinon d'après le nom, avec un numéro. */
  function typesOf(p, used) {
    const ids = {};
    const taken = new Set();
    const list = used.map((id) => p.scenes.find((sc) => sc.id === id));
    list.forEach((sc) => P().sceneType(sc.sec) && !taken.has(sc.sec) && taken.add((ids[sc.id] = sc.sec)));
    list.filter((sc) => !ids[sc.id]).forEach((sc) => {
      const b = P().baseOf(sc.sec) || (SS.phoneReprise ? SS.phoneReprise.baseOfName(sc.name) : 'bridge');
      for (const base of [b, 'verse', 'bridge', 'chorus', 'intro', 'outro']) {
        let id = base;
        for (let n = 2; taken.has(id) && n <= 24; n++) id = base + n;
        if (!taken.has(id)) return void taken.add((ids[sc.id] = id));
      }
    });
    return ids;
  }

  /** Accords entendus dans une scène, mesure par mesure : [[accord] ou [accord, accord]] en chiffres romains. */
  function chordsIn(p, sc, key) {
    if (!SS.phoneMidi || !SS.phoneReprise) return null;
    const spb = SS.stepsPerBar(p);
    const notes = [];
    p.tracks.forEach((t) => {
      if (t.type === 'drum' || ['sampler', 'ambient', 'fx'].includes(t.family) || muted(t, sc)) return;
      (((sc.data || {})[t.id] || {}).events || []).forEach((e) => e.notes.forEach((n) => notes.push({ step: e.step, len: e.len, n })));
    });
    if (!notes.length) return null;
    let prev = key.mode === 'minor' ? 'i' : 'I';
    return Array.from({ length: sc.bars }, (_, b) => {
      const from = b * spb;
      const bar = notes.filter((x) => x.step < from + spb && x.step + x.len > from).map((x) => ({ ...x, step: x.step - from }));
      const toks = SS.phoneMidi.barChords(bar, spb, p.timeSig.join('/') !== '3/4').map((s) => SS.phoneReprise.romanOf(s, key)).filter(Boolean);
      if (toks.length) prev = toks[toks.length - 1];
      return toks.length ? toks : [prev];
    });
  }
  /** Range les accords entendus d'une scène (pc.ch) ; une grille qui se répète n'y est qu'une fois. */
  function setGrid(r, type, bars) {
    const txt = bars.map((b) => b.join('/'));
    const loop = [1, 2, 4, 8].find((n) => n < txt.length && txt.length % n === 0 && txt.every((x, i) => x === txt[i % n]));
    r.pc.ch[type] = txt.slice(0, loop);
  }

  const formOf = (r) => text([r.scenes, r.scenes.map((_, i) => P().repOf(r, i))]);
  /** Le son choisi d'un musicien, et ses réglages (réglages du son, tenue), en texte. */
  const sndOf = (m) => text({ ...m, on: 0, name: 0, shape: 0, tenue: 0, tilt: 0 });
  const adjOf = (m) => text({ shape: m.shape, tenue: m.tenue });
  const K = () => SS.phoneKey;

  /**
   * Recette d'une chanson de l'ordinateur, ou null (mesure que le téléphone n'a pas, chanson sans piste). r0, sig0 : la
   * recette et l'empreinte qu'elle avait en quittant le téléphone.
   */
  function importer(d, r0 = null, sig0 = null) {
    if (!d || !Array.isArray(d.tracks) || !d.tracks.length) return null;
    const p = SS.normalizeProject(clone(bare(d)));
    PHONE.forEach((k) => delete p[k]);
    const meter = p.timeSig.join('/');
    if (!P().METERS.includes(meter)) return null;
    const pc = { src: keyOf(d), ly: true, tr: {}, sc: {}, dup: {}, nm: {}, mn: {}, base: {}, ch: {} };
    // style : celui du modèle de l'assistant
    const tb = (p.tracks.find((t) => t.band && t.band.style) || { band: null }).band;
    const st = tb && (P().STYLES.find((x) => x.band === tb.style && x.preset === tb.preset) || P().STYLES.find((x) => x.band === tb.style));
    const r = P().fresh(r0 ? r0.style : st ? st.id : undefined);
    Object.keys(r.mus).forEach((id) => (r.mus[id] = { on: false, pick: 0 }));
    Object.assign(r, { scenes: [], parts: {}, edits: {}, pc });
    if (meter !== '4/4') r.meter = meter;
    P().useMeter(r);
    r.tempo = Math.min(P().TEMPO_MAX, Math.max(P().TEMPO_MIN, Math.round(p.tempo)));

    // scènes, dans l'ordre joué
    const used = [...new Set(p.song.map((b) => b.scene))];
    const types = typesOf(p, used);
    const blocks = p.song.filter((b) => types[b.scene]).slice(0, 200);
    r.scenes = blocks.map((b) => types[b.scene]);
    const reps = blocks.map((b) => Math.min(P().REPS_MAX, b.repeat));
    if (reps.some((n) => n > 1)) r.reps = reps;
    const sceneOf = (id) => p.scenes.find((sc) => sc.id === id);
    // tonalité : celle de la première scène, sinon celle que l'on entend
    const key = sceneOf(blocks[0].scene).key || (SS.harmony.detect(p) || {}).key || { tonic: 'C', mode: 'major' };
    r.tonic = P().tonicPc(key.tonic) || 0;
    r.mode = K().modeOf(key.mode);

    // musiciens
    const groups = groupsOf(p, r0, sig0);
    const free = (kind) => [kind, kind + '2'].find((id) => id in r.mus && !r.mus[id].on && !groups.some((g) => g.mu === id));
    const names = new Set();
    let n = 0;
    groups.forEach((g) => {
      const known = g.mu && !isOrd(g.mu) ? g.mu : null;
      const kept = !!known && !!sig0 && !r0.mus[known].son && g.tracks.every((t) => sig0.t[t.id] && sig0.t[t.id][1] === soundSig(t));
      let mu = g.kind === 'sampler' ? (kept ? known : null) : known || (g.kind && free(g.kind));
      if (kept) {
        r.mus[mu] = clone(r0.mus[mu]);
        pc.base[mu] = ['', '']; // rempli à la fin
      } else if (mu) {
        r.mus[mu] = { on: true, pick: pickOf(mu, g.tracks, r), son: 'pc', ...(g.name ? { name: nameOf(g.name) } : {}) };
      } else {
        mu = ordId(n++);
        r.mus[mu] = { on: true, son: 'pc', role: roleName(g.role), name: nameOf(g.name) || 'Musicien' };
      }
      g.mu = mu;
      if (r0 && r0.mus[mu] && r0.mus[mu].tilt) r.mus[mu].tilt = r0.mus[mu].tilt;
      // deux musiciens du même nom : « Cordes 2 »
      const lab = P().playerInfo(mu, r).label;
      let name = lab;
      for (let i = 2; names.has(name.toLowerCase()); i++) name = nameOf(`${lab.slice(0, P().NAME_MAX - 3)} ${i}`);
      if (name !== lab) r.mus[mu].name = name;
      names.add(name.toLowerCase());
      pc.mn[mu] = name;
      g.tracks.forEach((t) => (pc.tr[t.id] = mu));
    });

    // cases
    used.forEach((id) => {
      const type = types[id];
      if (!type) return;
      const sc = sceneOf(id);
      const put = (k, v) => v && ((r[k] = r[k] || {})[type] = v);
      pc.sc[type] = id;
      const nm = nameOf(sc.name);
      const color = r0 && r0.types && r0.types[type] && r0.types[type].color;
      const own = { ...(nm && nm !== P().sceneType(type).label ? { name: nm } : {}), ...(color ? { color } : {}) };
      if (Object.keys(own).length) put('types', own);
      pc.nm[type] = P().sceneType(type, r).label;
      if (SS.phoneLyrics) put('lyrics', SS.phoneLyrics.read(sc, pc.tr));
      if (sc.bars !== P().barsOf(type)) put('bars', sc.bars);
      const c0 = (sig0 && sig0.c[id]) || null;
      const untouched = (g) => !!r0 && !!c0 && g.tracks.every((t) => c0[t.id] === cellSig(t, sc)) && !Object.keys(c0).some((tid) => sig0.t[tid] && sig0.t[tid][0] === g.mu && !p.tracks.some((t) => t.id === tid));
      let kept = false; // une partie du téléphone est gardée : ses accords aussi
      groups.forEach((g) => {
        const row = (k) => r0 && r0[k] && r0[k][type] && r0[k][type][g.mu];
        const put2 = (k, v) => v && (((r[k] = r[k] || {})[type] = r[k][type] || {})[g.mu] = clone(v));
        const safe = pc.base[g.mu] || ['drums', 'bass', 'keys', 'pad', 'solo', 'arp'].includes(g.kind); // la partie ne dépend pas du son
        if (!isOrd(g.mu) && safe && untouched(g) && !isPc(row('parts')) && r0.scenes.includes(type)) {
          ['parts', 'edits', 'flanger', 'arp'].forEach((k) => put2(k, row(k)));
          if (r0.energy && r0.energy[type]) put('energy', r0.energy[type]);
          if (g.mu === 'drums') ['breaks', 'wheels'].forEach((k) => r0[k] && r0[k][type] && put(k, clone(r0[k][type])));
          if (g.kind !== 'drums') kept = true;
          return;
        }
        put2('parts', g.tracks.some((t) => plays(t, sc) && !muted(t, sc)) ? 'pc:' + id : 'off');
      });
      if (kept) {
        ['chords', 'chordLen'].forEach((k) => r0[k] && put(k, clone(r0[k][type])));
        if (r0.chords && r0.chords[type]) {
          const m = (r0.chordMode && r0.chordMode[type]) || r0.mode;
          if (m !== r.mode) put('chordMode', m);
        }
        if (r0.pc && r0.pc.ch[type]) pc.ch[type] = r0.pc.ch[type].map((t) => K().convertGrid(t, r0.pc.mode, r.mode));
      } else {
        const bars = chordsIn(p, sc, { pc: r.tonic, mode: K().famOf(r.mode) });
        if (bars) setGrid(r, type, bars);
      }
    });
    const out = P().clean(r);
    Object.assign(out.pc, { tempo: out.tempo, tonic: out.tonic, mode: out.mode, form: formOf(out) });
    Object.keys(pc.base).forEach((mu) => (out.pc.base[mu] = [sndOf(out.mus[mu]), adjOf(out.mus[mu])]));
    load(pc.src, p);
    return out;
  }

  /* ---------- Construire : l'original et ce que le téléphone a changé ---------- */
  /** La recette à donner au moteur : les parties de l'ordinateur s'y taisent, les musiciens inconnus n'y sont pas. */
  function forEngine(r) {
    const q = clone(r);
    q.pc = { ch: r.pc.ch };
    Object.entries(q.mus).forEach(([id, m]) => (isOrd(id) ? delete q.mus[id] : delete m.son));
    Object.entries(q.parts || {}).forEach(([sc, row]) => Object.entries(row).forEach(([mu, v]) => {
      if (isOrd(mu)) delete row[mu];
      else if (isPc(v) && q.edits && q.edits[sc] && q.edits[sc][mu]) delete row[mu]; // retouchée au téléphone
      else if (isPc(v)) row[mu] = 'off';
    }));
    return q;
  }
  const VEL = { x: 1, o: 0.72, '.': 0.4, r: 0.72 };
  const isWheel = (t) => !!t.band && t.band.key === 'drums:wheel'; // rythme de la Rhythm Wheel : une piste par aiguille, avec son propre son
  const isFl = (t) => /fl\d$/.test(t.id); // seconde piste d'une Nappe avec Flanger (js/phonesong.js)

  function merge(q, r) {
    const pc = r.pc;
    const src = get(pc.src);
    if (!src) throw new Error('Chanson d’origine introuvable');
    const p = P();
    const proj = clone(src);
    const spb = SS.stepsPerBar(proj);
    proj.id = q.id;
    proj.title = q.title;
    const band = p.players(r);
    const touched = new Set(); // pistes dont le son ou les notes changent : plus figées en audio
    const own = new Set(); // pistes ajoutées par le téléphone (déjà réglées et mixées)

    // musiciens retirés
    const gone = proj.tracks.filter((t) => pc.tr[t.id] && !band.some((m) => m.id === pc.tr[t.id])).map((t) => t.id);
    proj.tracks = proj.tracks.filter((t) => !gone.includes(t.id));
    proj.scenes.forEach((sc) => gone.forEach((id) => (delete sc.data[id], unmute(sc, id))));
    proj.tracks.forEach((t) => (t.tel = pc.tr[t.id]));

    // tempo et tonalité
    if (r.tempo !== pc.tempo) {
      const k = r.tempo / src.tempo;
      proj.tempo = r.tempo;
      proj.scenes.forEach((sc) => sc.tempo && (sc.tempo = Math.min(300, Math.max(20, Math.round(sc.tempo * k)))));
    }
    const up = K().normUp(r.tonic - pc.tonic);
    if (up || r.mode !== pc.mode) {
      proj.scenes.forEach((sc) => {
        // le mode change dans les scènes qui étaient dans celui de la chanson : chaque note garde sa place dans la gamme
        const was = sc.key ? sc.key.mode : pc.mode;
        const turn = r.mode !== pc.mode && [K().modeOf(was), K().famOf(was)].includes(pc.mode);
        const tonic = sc.key ? p.tonicPc(sc.key.tonic) || 0 : pc.tonic;
        if (up || turn) proj.tracks.filter((t) => t.type !== 'drum' && !['sampler', 'ambient'].includes(t.family)).forEach((t) => {
          touched.add(t.id);
          ((sc.data[t.id] || {}).events || []).forEach((e) => (e.notes = [...new Set(e.notes.map((m) => (turn ? K().mapNote(m, tonic, was, r.mode) : m) + up))]));
        });
        if (!sc.key) return;
        const mode = turn ? r.mode : was;
        sc.key = { tonic: SS.TONIC_NAMES[K().famOf(mode)][mod((p.tonicPc(sc.key.tonic) || 0) + up, 12)], mode };
      });
    }
    const from = clone(proj.scenes); // les scènes d'origine, à la bonne hauteur

    // scènes de la recette ; celles que l'ordinateur n'a pas mises dans l'ordre joué restent telles quelles
    const kinds = [...new Set(r.scenes)];
    proj.scenes = proj.scenes.filter((sc) => !Object.entries(pc.sc).some(([type, id]) => id === sc.id && !kinds.includes(type)));
    const at = {}; // type → scène
    const made = {}; // type → scène construite par le moteur
    kinds.forEach((type) => {
      made[type] = q.scenes.find((sc) => sc.sec === type);
      at[type] = (pc.sc[type] && proj.scenes.find((sc) => sc.id === pc.sc[type])) || null;
      if (!at[type]) {
        const like = pc.dup[type] && from.find((sc) => sc.id === pc.dup[type]); // copie d'une scène de l'ordinateur : ses accords, ses paroles…
        at[type] = { ...clone(like || made[type]), id: made[type].id, sec: type, name: made[type].name, data: {} };
        proj.scenes.push(at[type]);
      }
      const sc = at[type];
      const bars = p.barsOf(type, r);
      if (sc.bars !== bars) {
        proj.tracks.filter((t) => sc.data[t.id]).forEach((t) => {
          touched.add(t.id);
          sc.data[t.id] = fit(sc.data[t.id], sc.bars * spb, bars * spb);
        });
        sc.bars = bars;
      }
      const label = p.sceneType(type, r).label;
      if (pc.nm[type] && pc.nm[type] !== label) sc.name = label;
    });

    // pistes du moteur → pistes de la chanson
    const mine = (mu) => proj.tracks.filter((t) => t.tel === mu);
    const qs = (mu) => q.tracks.filter((t) => p.playerOfTrack(t) === mu);
    const partOf = (type, mu) => (r.parts && r.parts[type] && r.parts[type][mu]) || null;
    const remade = (type, mu) => !isOrd(mu) && partOf(type, mu) !== 'off' && (!isPc(partOf(type, mu)) || !!p.editOf(r, mu, type));
    const to = new Map(); // piste du moteur → identifiant dans la chanson
    const added = [];
    band.filter((m) => !isOrd(m.id)).forEach(({ id: mu, kind }) => {
      const have = mine(mu);
      const cand = have.filter((t) => !t.arpOn && !t.follow && !t.length); // une piste qui arpège, suit les accords ou boucle jouerait autre chose
      const left = new Set(cand);
      const take = (qt, t) => t && (to.set(qt.id, t.id), left.delete(t));
      const list = qs(mu).filter((t) => !isFl(t));
      const like = (t, qt) => t.band && qt.band && t.band.key === qt.band.key && (!isWheel(qt) || soundSig(t) === soundSig(qt));
      list.forEach((qt) => take(qt, [...left].find((t) => like(t, qt))));
      if (kind === 'drums') list.forEach((qt) => !to.has(qt.id) && !isWheel(qt) && take(qt, [...left].find((t) => !isWheel(t) && t.sound === qt.sound)));
      else if (kind !== 'horns') list.forEach((qt) => !to.has(qt.id) && take(qt, [...left][0] || cand[0]));
      const heard = (qt) => !have.length || q.scenes.some((sc) => remade(sc.sec, mu) && plays(qt, sc));
      const add = (qt, t) => {
        added.push(t);
        to.set(qt.id, t.id);
      };
      list.filter((qt) => !to.has(qt.id) && heard(qt)).forEach((qt) => {
        add(qt, { ...clone(qt), tel: mu });
        own.add(qt.id);
      });
      // Flanger de la Nappe : une seconde piste, avec le son de la première
      qs(mu).filter((qt) => isFl(qt) && heard(qt)).forEach((qt) => {
        const base = proj.tracks.find((t) => t.id === to.get(qt.id.replace(/fl\d$/, '')));
        if (!base) return own.add(qt.id), add(qt, { ...clone(qt), tel: mu });
        const fl = Object.fromEntries(Object.entries(qt.fx || {}).filter(([k]) => /^flanger/.test(k)));
        add(qt, { ...clone(base), id: base.id + qt.id.slice(-3), name: `${base.name} · Flanger`, fx: { ...(base.fx || {}), ...fl } });
      });
    });
    added.forEach((t) => {
      if (t.fx && t.fx.scSource && own.has(t.id)) {
        t.fx.scSource = to.get(t.fx.scSource);
        if (!t.fx.scSource) delete t.fx.scSource;
      }
      proj.tracks.push(t);
    });

    // cases
    kinds.forEach((type) => {
      const sc = at[type];
      const len = sc.bars * spb;
      band.forEach(({ id: mu }) => {
        const part = partOf(type, mu);
        const tracks = mine(mu);
        if (!remade(type, mu)) {
          const id = isPc(part) ? PC.exec(part)[1] : null;
          const o = id && from.find((x) => x.id === id);
          if (!o) return tracks.forEach((t) => plays(t, sc) && setMute(sc, t.id)); // Ne joue pas : les notes restent, elles se taisent
          const all = tracks.filter((t) => plays(t, o)).every((t) => muted(t, o)); // coupé sur l'ordinateur, remis au téléphone
          tracks.forEach((t) => {
            if (pc.sc[type] !== id) {
              if (o.data[t.id]) sc.data[t.id] = clone(fit(o.data[t.id], o.bars * spb, len));
              else delete sc.data[t.id];
              touched.add(t.id);
            }
            if (muted(t, o) && !all) setMute(sc, t.id);
            else unmute(sc, t.id);
          });
          return;
        }
        const edit = p.kindOf(mu) === 'drums' ? p.editOf(r, mu, type) : null;
        tracks.forEach((t) => {
          const got = qs(mu).filter((qt) => to.get(qt.id) === t.id).map((qt) => made[type].data[qt.id]).filter(Boolean);
          const lane = edit && t.type === 'drum' && edit[p.laneOfSnd(t.sound)];
          const old = sc.data[t.id] || {};
          const keep = { ...(old.auto ? { auto: old.auto } : {}), ...(old.autoLen ? { autoLen: old.autoLen } : {}) };
          if (got.length) sc.data[t.id] = { ...keep, ...clone(got.find((d) => (d.events || d.steps || []).some(Boolean)) || got[0]) };
          else if (typeof lane === 'string') {
            const L = p.loopOf(r, mu, type) * spb; // pièce écrite que le kit du téléphone n'a pas
            sc.data[t.id] = { ...keep, steps: Array.from({ length: len }, (_, i) => VEL[lane[i % L]] || 0) };
          } else return void (plays(t, sc) && setMute(sc, t.id)); // pièce que la nouvelle partie ne joue pas
          touched.add(t.id);
          unmute(sc, t.id);
        });
      });
    });

    // sons et mixage
    const plain = [];
    band.forEach(({ id: mu, label }) => {
      const m = r.mus[mu];
      const tracks = mine(mu).filter((t) => !own.has(t.id));
      const list = qs(mu).filter((t) => !isFl(t));
      const base = pc.base[mu];
      const sameSnd = m.son === 'pc' || (!!base && base[0] === sndOf(m));
      const keep = m.son === 'pc' || (sameSnd && base[1] === adjOf(m));
      const mixed = []; // pistes qui gardent leur mixage : la tranche du téléphone s'ajoute
      tracks.forEach((t) => {
        const qt = keep || isWheel(t) ? null : q.tracks.find((x) => to.get(x.id) === t.id) || list.find((x) => t.type === 'drum' && x.sound === t.sound) || (t.type === 'drum' ? null : list[0]);
        if (qt) {
          touched.add(t.id);
          [...SOUND, ...(sameSnd ? [] : ['volume', 'mix'])].forEach((k) => (qt[k] === undefined ? delete t[k] : (t[k] = clone(qt[k]))));
          const kick = t.fx && t.fx.scSource;
          t.fx = clone(qt.fx || {});
          if (kick) t.fx.scSource = kick;
          else delete t.fx.scSource;
        }
        if (!qt || sameSnd) mixed.push(t);
      });
      p.applyMixer({ tracks: mixed }, r);
      if (m.son === 'pc') plain.push(...tracks);
      if (m.son === 'pc' && (m.shape || m.tenue)) tracks.forEach((t) => touched.add(t.id));
      if (pc.mn[mu] && pc.mn[mu] !== label) tracks.forEach((t) => (t.name = tracks.length > 1 ? `${label} · ${t.name.split(' · ').pop()}` : label));
    });
    if (SS.phoneSd) SS.phoneSd.apply({ tracks: plain }, r);
    p.applyTenue({ tracks: plain.filter((t) => r.mus[t.tel].tenue) }, r);

    // ordre des scènes
    if (formOf(r) !== pc.form) {
      const old = [...proj.song];
      proj.song = r.scenes.map((type, i) => {
        const n = p.repOf(r, i);
        const j = old.findIndex((b) => b.scene === at[type].id && Math.min(p.REPS_MAX, b.repeat) === n);
        return j >= 0 ? old.splice(j, 1)[0] : { scene: at[type].id, repeat: n }; // un bloc inchangé garde ses courbes
      });
    }
    proj.tracks.forEach((t) => touched.has(t.id) && delete t.freeze);
    if (q.bassMotifs) proj.bassMotifs = { ...(proj.bassMotifs || {}), ...q.bassMotifs };
    proj.playMode = 'song';
    SS.loadScene(proj, (proj.scenes.find((sc) => sc.id === src.current) || proj.scenes[0]).id, { commit: false });
    return proj;
  }

  /* ---------- À l'écran ---------- */
  const srcOf = (r) => (r && r.pc && get(r.pc.src)) || null;
  const tracksOf = (r, mu) => (srcOf(r) ? srcOf(r).tracks.filter((t) => r.pc.tr[t.id] === mu) : []);
  /** La partie de l'ordinateur proposée dans une case (« pc:… »), ou null : la scène n'en a pas pour ce musicien. */
  function cellOf(r, mu, type) {
    const now = r.parts && r.parts[type] && r.parts[type][mu];
    if (isPc(now)) return now;
    const src = srcOf(r);
    const id = src && (r.pc.sc[type] || r.pc.dup[type]);
    const sc = id && src.scenes.find((x) => x.id === id);
    return sc && tracksOf(r, mu).some((t) => plays(t, sc)) ? 'pc:' + id : null;
  }
  /** Le petit dessin d'une partie de l'ordinateur : [[x, largeur, y]] de 0 à 1 (y = 0 : aigu), 160 au plus. */
  function points(r, mu, type, max = 160) {
    const m = PC.exec(cellOf(r, mu, type) || '');
    const src = m && srcOf(r);
    const sc = src && src.scenes.find((x) => x.id === m[1]);
    if (!sc) return [];
    const len = sc.bars * SS.stepsPerBar(src);
    const list = tracksOf(r, mu).filter((t) => plays(t, sc));
    const out = [];
    const drums = list.filter((t) => t.type === 'drum');
    drums.forEach((t, i) => ((sc.data[t.id] || {}).steps || []).forEach((v, s) => v > 0 && s < len && out.push([s / len, 0.6 / len, (i + 0.5) / drums.length])));
    const ev = list.filter((t) => t.type !== 'drum').flatMap((t) => ((sc.data[t.id] || {}).events || []).flatMap((e) => e.notes.map((n) => [e.step, e.len, n])));
    const hi = Math.max(...ev.map((e) => e[2]));
    const lo = Math.min(...ev.map((e) => e[2]));
    ev.forEach(([s, l, n]) => s < len && out.push([s / len, Math.min(l, len - s) / len, hi === lo ? 0.5 : 0.1 + (0.8 * (hi - n)) / (hi - lo)]));
    if (!out.length) return [[0, 1, 0.5]]; // module ou accords suivis : pas de notes écrites
    return out.slice(0, max).map((x) => x.map((v) => Math.round(v * 1000) / 1000));
  }
  /** Nom du son d'un musicien réglé sur l'ordinateur. */
  function soundOf(r, mu) {
    const tracks = tracksOf(r, mu);
    const t = tracks[0];
    if (!t) return '';
    if (t.type === 'drum') {
      const i = isOrd(mu) ? -1 : indexOf(mu, tracks, r);
      return i >= 0 ? P().sounds(mu, r)[i].label : String(t.bank || t.machine || 'Batterie');
    }
    const { family, inst } = SS.locateInstrument(t.family, t.instrument);
    return (inst && inst.label) || (family && family.label) || String(t.instrument);
  }
  /** Piste coupée (M) sur l'ordinateur : elle le reste à l'écoute. */
  const mutedAt = (r, trackId) => !!(srcOf(r) && srcOf(r).tracks.some((t) => t.id === trackId && t.mute));
  /** Pièces d'une batterie de l'ordinateur (bd, sd…). */
  const pieces = (r, mu) => new Set(tracksOf(r, mu).filter((t) => t.type === 'drum').map((t) => t.sound));

  /* ---------- Relire ---------- */
  const str = (v, n = 80) => (typeof v === 'string' && v.length <= n ? v : null);
  function mapOf(o, okKey, val) {
    const out = {};
    Object.entries(o && typeof o === 'object' ? o : {}).forEach(([k, v]) => {
      const x = k !== '__proto__' && okKey(k) ? val(v) : null;
      if (x != null) out[k] = x;
    });
    return out;
  }
  function clean(pc) {
    if (!pc || typeof pc !== 'object' || !str(pc.src)) return null;
    const type = (k) => !!P().sceneType(k);
    const mu = (k) => isOrd(k) || P().PLAYERS.includes(k);
    return {
      src: pc.src,
      ...(pc.ly === true ? { ly: true } : {}),
      tempo: +pc.tempo || 120,
      tonic: mod(Math.round(+pc.tonic || 0), 12),
      mode: K().modeOf(pc.mode),
      form: str(pc.form, 20000) || '',
      tr: mapOf(pc.tr, (k) => k.length <= 80, (v) => (mu(v) ? v : null)),
      sc: mapOf(pc.sc, type, (v) => str(v)),
      dup: mapOf(pc.dup, type, (v) => str(v)),
      nm: mapOf(pc.nm, type, (v) => str(v)),
      mn: mapOf(pc.mn, mu, (v) => str(v)),
      base: mapOf(pc.base, mu, (v) => (Array.isArray(v) && str(v[0], 4000) != null && str(v[1], 4000) != null ? [v[0], v[1]] : null)),
      ch: mapOf(pc.ch, type, (v) => (Array.isArray(v) && v.length <= 64 && v.every((x) => typeof x === 'string' && x.split('/').every((y) => P().validRoman(y))) ? [...v] : null)),
    };
  }
  /** Musicien inconnu du téléphone, relu d'une recette. */
  function cleanMus(x) {
    const m = { on: x.on !== false, son: 'pc', role: roleName(x.role), name: nameOf(x.name) || 'Musicien' };
    if (['dry', 'long', 'vlong'].includes(x.tenue)) m.tenue = x.tenue;
    const shape = SS.phoneSd ? SS.phoneSd.clean(x.shape) : null;
    if (shape) m.shape = shape;
    return m;
  }

  return { hash: (x) => hash(text(x)), importer, forEngine, merge, sig, same, load, get, keyOf, isPc, isOrd, cellOf, points, soundOf, pieces, tracksOf, mutedAt, clean, cleanMus };
})();
