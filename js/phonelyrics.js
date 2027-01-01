/*
 * Paroles d'une chanson du téléphone, scène par scène (fonctions pures ; syllabes et rimes : js/lyrics.js).
 *
 * recipe.lyrics = { [scène]: { lines: [vers], sung?, by?, every?, seed? } }
 *   sung  e muets chantés ; by : la piste qui joue la mélodie, une note par syllabe (sinon le premier soliste)
 *   every pas par vers d'une mélodie créée sur ces vers (notes écrites de la piste, recipe.edits) ; seed : son tirage
 *
 * Expose SS.phoneLyrics :
 *   clean(paroles, scèneConnue, pisteConnue)      champs relus d'un fichier, ou null
 *   get(r, sc), set(r, sc, { lines, sung, by })   les paroles d'une scène ; sans vers, rien n'est gardé
 *   singers(r), singer(r, sc)                     pistes qui peuvent chanter (Soliste, soliste des Cuivres) ; celle de la scène
 *   rows(r, sc, chanson)                          { rows: [{ text, letter, count, notes }], phrases, events, made, write }
 *   sing(r, sc, { again })                        crée la mélodie sur les vers ; rend '' ou le message d'erreur
 *   fit(r, sc, i, chanson)                        « Caler » : la phrase i prend une note par syllabe
 *   attach(chanson, r)                            pose les vers dans les scènes et les syllabes sous les notes (ev.lyric)
 *   read(scène, pistes)                           paroles d'une scène de l'ordinateur → recette
 *   at(rows, pas), cuts(vers, syllabes)           vers et syllabe chantés à ce pas ; où chaque syllabe s'écrit dans le vers
 *   rhymeWith(vers[], i), putRhyme(vers, mot)     mots avec lesquels le vers i peut rimer ; le vers avec sa rime
 * Utilisé par js/phonesong.js, js/phonepc.js et js/phonelyricsui.js. Test : tests/phonelyrics.test.js.
 */
window.SS = window.SS || {};

SS.phoneLyrics = (() => {
  const P = () => SS.phoneSong;
  const L = () => SS.lyrics;
  const LINES_MAX = 64;
  const MAX_LEN = 200;

  /* ---------- Recette ---------- */
  function cleanOne(x, known = (id) => !!id) {
    if (!x || typeof x !== 'object' || !Array.isArray(x.lines)) return null;
    const lines = x.lines.slice(0, LINES_MAX).map((l) => String(l == null ? '' : l).replace(/\s+/g, ' ').slice(0, MAX_LEN));
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (!lines.length) return null;
    const out = { lines };
    if (x.sung) out.sung = true;
    if (typeof x.by === 'string' && known(x.by)) out.by = x.by;
    if (Number.isInteger(x.every) && x.every >= 8 && x.every <= 256) out.every = x.every;
    if (Number.isInteger(x.seed) && x.seed > 0 && x.seed < 1e6) out.seed = x.seed;
    return out;
  }
  function clean(all, scene, known) {
    const out = {};
    Object.entries((all && typeof all === 'object' && all) || {}).forEach(([sc, x]) => {
      const c = scene(sc) ? cleanOne(x, known) : null;
      if (c) out[sc] = c;
    });
    return Object.keys(out).length ? out : null;
  }
  const get = (r, sc) => (r.lyrics && r.lyrics[sc]) || { lines: [] };
  function set(r, sc, patch) {
    const c = cleanOne({ ...get(r, sc), ...patch });
    const all = { ...(r.lyrics || {}) };
    if (c) all[sc] = c;
    else delete all[sc];
    if (Object.keys(all).length) r.lyrics = all;
    else delete r.lyrics;
  }

  /* ---------- La piste qui chante ---------- */
  const canWrite = (r, id) => !P().isOrd(id) && (P().kindOf(id) === 'solo' || (P().kindOf(id) === 'horns' && !!P().hornOf(id, r).solo));
  const singers = (r) => P().players(r).filter((m) => canWrite(r, m.id)).sort((a, b) => +(P().kindOf(b.id) === 'solo') - +(P().kindOf(a.id) === 'solo'));
  function singer(r, sc) {
    const by = get(r, sc).by;
    if (by && P().players(r).some((m) => m.id === by)) return by;
    return (singers(r)[0] || { id: null }).id;
  }
  /** Pas par vers, tant que la piste joue bien des notes écrites (un autre motif : ses phrases sont cherchées à l'oreille). */
  function everyOf(r, sc) {
    const e = get(r, sc).every;
    const by = singer(r, sc);
    if (!e || !by || e % P().spbOf(r)) return 0;
    const part = r.parts && r.parts[sc] && r.parts[sc][by];
    if (part === 'off') return 0;
    return P().isAbs(P().editOf(r, by, sc)) || (!!SS.phonePc && SS.phonePc.isPc(part)) ? e : 0;
  }
  const opts = (r, sc) => {
    const every = everyOf(r, sc);
    return { sung: !!get(r, sc).sung, spb: P().spbOf(r), beat: ['6/8', '12/8'].includes(P().meterOf(r)) ? 6 : 4, ...(every ? { every } : {}) };
  };
  /** Les notes que la piste `by` joue dans la scène : sa piste qui a des notes, et ses événements triés. */
  function sungBy(proj, sc, by) {
    const scene = proj && by ? P().sceneIn(proj, sc) : null;
    if (!scene) return { track: null, events: [] };
    const of = (t) => ((scene.data[t.id] || {}).events || []).filter((e) => e.notes && e.notes.length);
    const list = proj.tracks.filter((t) => t.type !== 'drum' && P().playerOfTrack(t) === by);
    const track = list.find((t) => of(t).length && !(scene.mute && scene.mute[t.id])) || null;
    return { track, events: track ? of(track).slice().sort((a, b) => a.step - b.step) : [] };
  }

  /** Les vers d'une scène face à la mélodie : lettre de rime, syllabes, notes de la phrase (null : pas de mélodie). */
  function rows(r, sc, proj) {
    const by = singer(r, sc);
    const { events } = sungBy(proj, sc, by);
    const o = opts(r, sc);
    const A = L().analyse(get(r, sc).lines, events, o);
    return { rows: A.lines, phrases: A.phrases, events, made: !!o.every && !!events.length, write: !!by && canWrite(r, by) };
  }

  /* ---------- Mélodie ---------- */
  /** Les accords de la scène, mesure par mesure, dans l'écriture de l'atelier Mélodie (« C | G Am »). */
  function gridText(r, sc) {
    const bars = [];
    let half = null;
    P().chordGrid(r, sc).forEach(({ tok, len }) => {
      const name = P().chordName(r, tok).replace('♭', 'b').replace('♯', '#');
      if (len < 1) {
        if (half) bars.push(`${half} ${name}`);
        half = half ? null : name;
      } else for (let i = 0; i < len; i++) bars.push(name);
    });
    if (half) bars.push(half);
    return bars.join(' | ');
  }
  function sing(r, sc, { again = false } = {}) {
    P().useMeter(r);
    const x = get(r, sc);
    const lines = x.lines.filter((l) => l.trim() && L().scan(l, { sung: x.sung }).count);
    if (!lines.length) return 'Écris d’abord un vers';
    const by = singer(r, sc);
    if (!by || !canWrite(r, by)) return 'Ajoute un Soliste pour chanter ces vers';
    const bars = P().barsOf(sc, r);
    if (lines.length > bars) return `${bars} vers au plus pour ${bars} mesure${bars > 1 ? 's' : ''}`;
    const spb = P().spbOf(r);
    const long = Math.max(...lines.map((l) => L().scan(l, { sung: x.sung }).count));
    const per = [4, 2, 1].find((n) => n * lines.length <= bars && (n < 4 || long > 14)) || 1;
    const seed = again ? (x.seed || 1) + 1 : x.seed || 1;
    const shift = P().leadShift(by, r);
    const res = SS.melody.compose({
      grid: gridText(r, sc), source: 'text', text: lines.join('\n'), barsPerLine: per, seed, range: { lo: 60, hi: 76 },
      key: { tonic: SS.TONIC_NAMES[SS.phoneKey.famOf(r.mode)][r.tonic], mode: SS.phoneKey.modeOf(r.mode) },
      eMode: x.sung ? 'classique' : 'chanson', sungFinalE: !!x.sung, timeSig: P().meterOf(r).split('/').map(Number),
    });
    if (!res.ok || res.lines.length !== lines.length) return long > 12 * per ? 'Un vers est trop long pour cette scène' : 'Pas de mélodie pour ces vers';
    const abs = res.notes.map((n) => [n.step, n.len, n.midi + shift, Math.round((n.vel / 127) * 100) / 100]);
    if (r.parts && r.parts[sc]) delete r.parts[sc][by]; // « Ne joue pas » ou un motif choisi : la mélodie le remplace
    P().setEdit(r, by, sc, { abs, len: bars, top: bars });
    set(r, sc, { lines, by, every: per * spb, seed });
    return '';
  }
  function fit(r, sc, i, proj) {
    const R = rows(r, sc, proj);
    const row = R.rows[i];
    if (!R.write || !row || !row.count || !row.notes) return false;
    const by = singer(r, sc);
    const done = L().fit(R.events, i, row.count, opts(r, sc));
    const bars = P().barsOf(sc, r);
    const { every } = get(r, sc);
    const made = !!everyOf(r, sc);
    P().setEdit(r, by, sc, { abs: done.events.flatMap((e) => e.notes.map((n) => [e.step, e.len, n, e.vel ?? 0.75])), len: bars, top: bars });
    set(r, sc, { by, every: made ? every : undefined });
    return done.ok;
  }

  /* ---------- La chanson construite ---------- */
  const strip = (sc) => Object.values(sc.data || {}).forEach((d) => (d.events || []).forEach((e) => delete e.lyric));
  const alike = (a, b) => JSON.stringify([a.lines, !!a.sung]) === JSON.stringify([b.lines, !!b.sung]);
  function attach(proj, r) {
    if (!L()) return proj; // page sans js/lyrics.js (Session jam) : les vers restent dans la recette
    P().sceneTypes(r).forEach((type) => {
      const sc = P().sceneIn(proj, type);
      if (!sc) return;
      const x = r.lyrics && r.lyrics[type];
      if (!x) {
        // vers effacés au téléphone (pc.ly : ils avaient été lus à l'ouverture de la chanson de l'ordinateur)
        if (sc.lyrics && r.pc && r.pc.ly) {
          delete sc.lyrics;
          strip(sc);
        }
        return;
      }
      const by = singer(r, type);
      const was = sc.lyrics && proj.tracks.find((t) => t.id === sc.lyrics.track);
      // paroles de l'ordinateur, intactes : gardées telles quelles
      if (sc.lyrics && alike(sc.lyrics, x) && (!was || P().playerOfTrack(was) === by) && !(by && P().editOf(r, by, type))) return;
      const { track } = sungBy(proj, type, by);
      const o = opts(r, type);
      sc.lyrics = SS.cleanSceneLyrics({ lines: x.lines, sung: x.sung, every: o.every, track: track ? track.id : undefined });
      strip(sc);
      if (track) sc.data[track.id] = { ...sc.data[track.id], events: L().apply(sc.data[track.id].events, x.lines, o) };
    });
    return proj;
  }
  const read = (sc, tr) => (sc.lyrics ? cleanOne({ ...sc.lyrics, by: tr[sc.lyrics.track] }) : null);

  /* ---------- Pendant l'écoute ---------- */
  /** Vers et syllabe chantés au pas `step` : { line, syl } ; null dans un silence d'avant le premier vers. */
  function at(R, step) {
    /** @type {any} */
    let hit = null;
    R.phrases.forEach((ph, line) => ph && R.rows[line] && ph.forEach((k, syl) => R.events[k].step <= step && (hit = { line, syl, end: R.events[k].step + R.events[k].len })));
    return hit && R.rows[hit.line].count ? hit : null;
  }
  const letter = (c) => /\p{L}/u.test(c); // un nombre en chiffres n’est pas compté (js/melody.js)
  /** Fin de chaque syllabe dans le vers tel qu'il est écrit (« l(e)‿en » → « le en ») ; null si l'une ne s'y retrouve pas. */
  function cuts(line, syllables) {
    const out = [];
    let p = 0;
    for (const s of syllables) {
      for (const c of [...String(s.text)].filter(letter)) {
        while (p < line.length && !letter(line[p])) p++;
        if (p >= line.length || line[p].toLowerCase() !== c.toLowerCase()) return null;
        p++;
      }
      out.push(p);
    }
    return out;
  }

  /* ---------- Rimes ---------- */
  /** Derniers mots avec lesquels le vers i peut rimer, le plus probable d'abord (rimes croisées : deux vers plus haut). */
  function rhymeWith(lines, i) {
    const order = [...(i % 4 > 1 ? [i - 2, i - 1] : [i - 1, i - 2]), i - 3, i - 4, i + 1, i + 2];
    const words = order.filter((k) => k >= 0 && k < lines.length).map((k) => L().lastWord(lines[k]));
    const own = L().lastWord(lines[i] || '');
    return [...new Set([...words, own].filter((w) => w.length > 1))];
  }
  /** Le vers terminé par `word` : il remplace un mot commencé (« lumi ») ou une rime déjà posée, sinon il s'ajoute. */
  function putRhyme(line, word) {
    const text = String(line || '').replace(/\s+$/, '');
    const last = /[\p{L}-]+$/u.exec(text);
    if (last && text === line) {
      const w = last[0].toLowerCase();
      const a = L().rimeOf(w);
      const b = L().rimeOf(word);
      if ((w.length > 2 && word.startsWith(w)) || (w.length > 2 && a && b && a.known && a.key === b.key)) return text.slice(0, last.index) + word;
    }
    return /['’]$/.test(text) || !text ? text + word : `${text} ${word}`;
  }

  return { LINES_MAX, clean, cleanOne, get, set, canWrite, singers, singer, everyOf, rows, sing, fit, attach, read, at, cuts, rhymeWith, putRhyme };
})();
