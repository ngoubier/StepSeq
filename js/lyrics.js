/*
 * Paroles d'une scène (étape Paroles de l'assistant, js/bandlyrics.js) : fonctions pures, sans DOM, testées sous Node.
 *
 * Expose SS.lyrics :
 *   rimeOf(mot)               son de la rime { key, before, known } (dictionnaire SS.RIMES de js/rimes.js, sinon l'orthographe)
 *   rhymes(mot, { max })      mots qui riment, les rimes riches d'abord : [{ word, riche }]
 *   scan(vers, { sung })      syllabes chantées du vers (moteur de l'étape Mélodie : SS.melody.scanLine)
 *   scheme(vers[])            lettres de rime par vers (« A », « B »…, « · » pour un vers qui ne rime avec aucun autre)
 *   phrases(events, { spb, every })  la mélodie d'une scène découpée en phrases (une phrase = un vers) ; every : pas par vers,
 *                             pour une mélodie créée sur les vers (js/phonelyrics.js)
 *   analyse(vers[], events, opts)  par vers : syllabes, nombre de notes de sa phrase, lettre de rime
 *   fit(events, i, n, opts)   la phrase i adaptée à n syllabes (une note longue coupée en deux, une note de passage fondue)
 *   apply(events, vers[], opts)    les notes avec leur syllabe (ev.lyric), une syllabe par note, phrase par phrase
 *
 * Utilisé par js/bandlyrics.js (écran), js/bandsong.js (paroles posées sous les notes de la mélodie) et js/claude-tools.js.
 */
window.SS = window.SS || {};
SS.lyrics = (() => {
  /* ---------- rimes ---------- */
  let IDX = null;
  /** mot → { key, before, rank } d'après SS.RIMES (construit au premier usage). */
  function index() {
    if (IDX) return IDX;
    IDX = new Map();
    Object.entries(SS.RIMES || {}).forEach(([key, list]) =>
      list.split(' ').forEach((tok, rank) => {
        const w = tok.slice(1);
        if (w && !IDX.has(w)) IDX.set(w, { key, before: tok[0] === '.' ? '' : tok[0], rank });
      })
    );
    return IDX;
  }
  const clean = (w) => String(w || '').toLowerCase().replace(/[’`]/g, "'").replace(/[^a-zà-ÿœæ'-]/g, '');
  /** Dernier mot d'un vers (« jusqu'au bout de la nuit. » → « nuit »). */
  function lastWord(line) {
    const w = String(line || '').trim().split(/\s+/).map(clean).filter((x) => /[a-zà-ÿœæ]/.test(x));
    return w.length ? w[w.length - 1].replace(/^-+|-+$/g, '') : '';
  }
  /*
   * Mot absent du dictionnaire : son de rime deviné d'après l'orthographe (fin de mot la plus longue), en notation
   * Lexique comme SS.RIMES (voyelles proches confondues : é/è → e, o ouvert/fermé → o, eu → 2, in/un → 5).
   */
  const SPELL = [
    ['oire', 'aR'], ['oirs', 'aR'], ['oir', 'aR'], ['oies', 'a'], ['oie', 'a'], ['oit', 'a'], ['ois', 'a'], ['oix', 'a'], ['oi', 'a'],
    ['iens', '5'], ['ient', '5'], ['ien', '5'], ['oins', '5'], ['oin', '5'], ['aint', '5'], ['eint', '5'], ['ains', '5'], ['ain', '5'], ['ein', '5'], ['ins', '5'], ['int', '5'], ['in', '5'], ['un', '5'], ['um', '5'],
    ['emps', '@'], ['ance', '@s'], ['ence', '@s'], ['ants', '@'], ['ant', '@'], ['ents', '@'], ['ent', '@'], ['ans', '@'], ['and', '@'], ['ang', '@'], ['end', '@'], ['an', '@'], ['en', '@'],
    ['ombre', '§bR'], ['onde', '§d'], ['ons', '§'], ['ont', '§'], ['ond', '§'], ['on', '§'],
    ['oure', 'uR'], ['ours', 'uR'], ['our', 'uR'], ['oute', 'ut'], ['ouche', 'uS'], ['oues', 'u'], ['oue', 'u'], ['out', 'u'], ['ous', 'u'], ['oux', 'u'], ['ou', 'u'],
    ['œur', '2R'], ['eure', '2R'], ['eurs', '2R'], ['eur', '2R'], ['euse', '2z'], ['eux', '2'], ['eut', '2'], ['eu', '2'],
    ['ière', 'eR'], ['aire', 'eR'], ['ère', 'eR'], ['erre', 'eR'], ['erts', 'eR'], ['ert', 'eR'], ['air', 'eR'],
    ['arre', 'aR'], ['ards', 'aR'], ['ard', 'aR'], ['art', 'aR'], ['are', 'aR'], ['ars', 'aR'], ['ar', 'aR'],
    ['orps', 'oR'], ['ore', 'oR'], ['orts', 'oR'], ['ort', 'oR'], ['ord', 'oR'], ['ors', 'oR'], ['or', 'oR'],
    ['ire', 'iR'], ['irs', 'iR'], ['ir', 'iR'], ['ure', 'yR'], ['urs', 'yR'], ['ur', 'yR'],
    ['aille', 'aj'], ['eille', 'ej'], ['ville', 'il'], ['mille', 'il'], ['ille', 'ij'], ['elle', 'el'], ['èle', 'el'], ['el', 'el'],
    ['ette', 'et'], ['ète', 'et'], ['aine', 'en'], ['eine', 'en'], ['enne', 'en'], ['ème', 'em'], ['âme', 'am'], ['ame', 'am'],
    ['onne', 'on'], ['one', 'on'], ['ome', 'om'], ['une', 'yn'], ['ise', 'iz'], ['ages', 'aZ'], ['age', 'aZ'], ['iste', 'ist'], ['ide', 'id'], ['ive', 'iv'], ['ile', 'il'], ['ouve', 'uv'],
    ['ées', 'e'], ['ée', 'e'], ['és', 'e'], ['er', 'e'], ['ez', 'e'], ['é', 'e'],
    ['aient', 'e'], ['ais', 'e'], ['ait', 'e'], ['aix', 'e'], ['aie', 'e'], ['ai', 'e'], ['êt', 'e'], ['ets', 'e'], ['et', 'e'], ['ès', 'e'],
    ['uies', 'i'], ['uie', 'i'], ['uits', 'i'], ['uit', 'i'], ['ui', 'i'], ['ies', 'i'], ['ie', 'i'], ['its', 'i'], ['it', 'i'], ['is', 'i'], ['id', 'i'], ['ît', 'i'], ['ix', 'i'], ['i', 'i'], ['y', 'i'],
    ['ues', 'y'], ['ue', 'y'], ['ût', 'y'], ['us', 'y'], ['ut', 'y'], ['u', 'y'],
    ['eaux', 'o'], ['eau', 'o'], ['aux', 'o'], ['aud', 'o'], ['aut', 'o'], ['au', 'o'], ['ots', 'o'], ['ot', 'o'], ['os', 'o'], ['ô', 'o'], ['o', 'o'],
    ['ât', 'a'], ['ats', 'a'], ['at', 'a'], ['as', 'a'], ['à', 'a'], ['a', 'a'],
  ];
  /** Son de la rime d'un mot : { key, before (son d'appui, '' inconnu), known (trouvé dans le dictionnaire) }. */
  function rimeOf(word) {
    let w = clean(word).replace(/^-+|-+$/g, '');
    if (!w) return null;
    const I = index();
    const tries = [w, w.split(/['-]/).pop()];
    for (const t of tries) {
      if (I.has(t)) return { key: I.get(t).key, before: I.get(t).before, known: true };
    }
    w = tries[1];
    if (w.length > 3 && /[sx]$/.test(w) && I.has(w.slice(0, -1))) return { key: I.get(w.slice(0, -1)).key, before: I.get(w.slice(0, -1)).before, known: true };
    for (const [s, k] of SPELL) if (w.endsWith(s)) return { key: k, before: '', known: false };
    return { key: w.slice(-2), before: '', known: false };
  }
  /** Les mots qui riment avec `word`, les plus courants d'abord, les rimes riches (même son d'appui) en tête. */
  function rhymes(word, { max = 80 } = {}) {
    const r = rimeOf(word);
    if (!r || !SS.RIMES || !SS.RIMES[r.key]) return [];
    const self = clean(word);
    const all = SS.RIMES[r.key]
      .split(' ')
      .map((tok) => ({ word: tok.slice(1), riche: !!r.before && tok[0] === r.before }))
      .filter((x) => x.word !== self && x.word !== self + 's' && x.word + 's' !== self);
    // un pluriel (amis, nuits) ne répète pas son singulier, déjà proposé
    const seen = new Set();
    const stem = (w) => w.replace(/[sx]$/, '');
    const uniq = (l) => l.filter((x) => !seen.has(stem(x.word)) && seen.add(stem(x.word)));
    return [...uniq(all.filter((x) => x.riche)), ...uniq(all.filter((x) => !x.riche))].slice(0, max);
  }

  /* ---------- syllabes ---------- */
  /** Syllabes chantées d'un vers : e muets parlés (chanson) ou chantés (sung). { count, syllables: [{ text, accent }] }. */
  function scan(line, { sung = false } = {}) {
    const t = String(line || '').trim();
    if (!t || !SS.melody) return { count: 0, syllables: [] };
    const r = SS.melody.scanLine(t, { eMode: sung ? 'classique' : 'chanson', sungFinalE: !!sung });
    return { count: r.count, syllables: r.syllables };
  }
  /** Lettre de rime de chaque vers : « A », « B »… ; « · » s'il ne rime avec aucun autre ; '' pour un vers vide. */
  function scheme(lines) {
    const keys = lines.map((l) => {
      const w = lastWord(l);
      const r = w && rimeOf(w);
      return r ? r.key : '';
    });
    const n = {};
    keys.forEach((k) => k && (n[k] = (n[k] || 0) + 1));
    const letter = {};
    let next = 0;
    return keys.map((k) => {
      if (!k) return '';
      if (n[k] < 2) return '·';
      if (!(k in letter)) letter[k] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[next++ % 26];
      return letter[k];
    });
  }

  /* ---------- mélodie : phrases ---------- */
  const sorted = (events) => (events || []).filter((e) => e && Array.isArray(e.notes) && e.notes.length).slice().sort((a, b) => a.step - b.step);
  /**
   * Phrases de la mélodie : une nouvelle phrase commence après un silence d'au moins une croche, si la phrase en cours
   * dure déjà une mesure ; une fin de moins de 3 notes (levée vers la scène suivante) reste dans la dernière phrase ;
   * une phrase de plus de 12 notes est coupée en deux (split).
   * Rend des listes d'indices dans les notes triées par pas.
   */
  function phrases(events, { spb = 16, every = 0 } = {}) {
    const ev = sorted(events);
    const out = [];
    if (every > 0) {
      // un vers tous les `every` pas ; null : aucune note pour ce vers
      ev.forEach((e, i) => {
        const k = Math.floor(e.step / every);
        while (out.length <= k) out.push(null);
        (out[k] = out[k] || []).push(i);
      });
      return out;
    }
    let cur = [];
    ev.forEach((e, i) => {
      const prev = ev[i - 1];
      if (prev && cur.length && e.step - (prev.step + prev.len) >= 2 && prev.step + prev.len - ev[cur[0]].step >= spb) {
        out.push(cur);
        cur = [];
      }
      cur.push(i);
    });
    if (cur.length) {
      if (cur.length < 3 && out.length) out[out.length - 1].push(...cur);
      else out.push(cur);
    }
    return out.flatMap((p) => split(ev, p));
  }
  /**
   * Une phrase de plus de LONG notes (un vers trop long à chanter d'un souffle) se coupe en deux après la note la plus
   * marquée de son milieu (la plus longue, silence compris) ; chaque moitié peut encore se couper.
   */
  const LONG = 12;
  function split(ev, p) {
    if (p.length <= LONG) return [p];
    let best = -1;
    let bestW = -1;
    for (let j = Math.floor(p.length * 0.3); j <= Math.ceil(p.length * 0.7) && j < p.length - 1; j++) {
      const e = ev[p[j]];
      const w = ev[p[j + 1]].step - e.step; // durée de la note et du silence qui la suit
      if (w > bestW || (w === bestW && Math.abs(j + 1 - p.length / 2) < Math.abs(best + 1 - p.length / 2))) {
        best = j;
        bestW = w;
      }
    }
    if (best < 0) return [p];
    return [...split(ev, p.slice(0, best + 1)), ...split(ev, p.slice(best + 1))];
  }

  /** Par vers : texte, syllabes, nombre de notes de sa phrase (null sans phrase), lettre de rime. */
  function analyse(lines, events, opts = {}) {
    const ph = phrases(events, opts);
    const letters = scheme(lines);
    return {
      phrases: ph,
      lines: lines.map((text, i) => {
        const s = scan(text, opts);
        const w = lastWord(text);
        const r = w ? rimeOf(w) : null;
        return { text, count: s.count, syllables: s.syllables, notes: ph[i] ? ph[i].length : null, word: w, key: r ? r.key : '', letter: letters[i] };
      }),
    };
  }

  /**
   * La phrase i de la mélodie avec n notes, une par syllabe, même contour : pour ajouter une note, la plus longue
   * (hors dernière, qui porte l'accent) est coupée en deux notes de même hauteur ; pour en retirer, la plus courte
   * des notes intérieures (de préférence hors temps) se fond dans la précédente. Rend { events, ok } (toutes les notes,
   * triées) ; ok : la phrase a bien n notes (impossible d'en ajouter quand plus aucune note ne dure deux pas).
   */
  function fit(events, i, n, opts = {}) {
    const ev = sorted(events).map((e) => ({ ...e, notes: e.notes.slice() }));
    const ph = phrases(ev, opts)[i];
    if (!ph || !(n > 0)) return { events: ev, ok: false };
    const beat = opts.beat || 4;
    const notes = ph.map((k) => ev[k]);
    while (notes.length < n) {
      // la plus longue des notes avant la dernière ; la dernière seulement s'il n'y en a pas d'autre
      let best = -1;
      notes.forEach((x, k) => k < notes.length - 1 && x.len >= 2 && (best < 0 || x.len > notes[best].len) && (best = k));
      if (best < 0 && notes[notes.length - 1].len >= 2) best = notes.length - 1;
      if (best < 0) break;
      const a = notes[best];
      const first = Math.ceil(a.len / 2);
      const b = { ...a, notes: a.notes.slice(), step: a.step + first, len: a.len - first };
      delete b.lyric;
      a.len = first;
      notes.splice(best + 1, 0, b);
    }
    while (notes.length > n && notes.length > 1) {
      let k = -1;
      for (let j = 1; j < notes.length - 1; j++) {
        const x = notes[j];
        const score = x.len * 10 + (x.step % beat === 0 ? 5 : 0) - j * 0.01;
        if (k < 0 || score < notes[k].len * 10 + (notes[k].step % beat === 0 ? 5 : 0) - k * 0.01) k = j;
      }
      if (k < 0) {
        // deux notes : la première s'allonge jusqu'à la fin de la seconde, qui porte l'accent
        const [a, b] = notes;
        b.len = b.step + b.len - a.step;
        b.step = a.step;
        notes.splice(0, 1);
        continue;
      }
      const prev = notes[k - 1];
      prev.len = notes[k].step + notes[k].len - prev.step;
      notes.splice(k, 1);
    }
    const keep = ev.filter((_, k) => !ph.includes(k));
    return { events: [...keep, ...notes].sort((a, b) => a.step - b.step), ok: notes.length === n };
  }

  /** Les notes de la mélodie avec leur syllabe (ev.lyric), vers par vers sur les phrases ; les autres notes sans parole. */
  function apply(events, lines, opts = {}) {
    const ev = sorted(events).map((e) => {
      const c = { ...e };
      delete c.lyric;
      return c;
    });
    const ph = phrases(ev, opts);
    (lines || []).forEach((line, i) => {
      if (!ph[i]) return;
      const syl = scan(line, opts).syllables;
      ph[i].forEach((k, j) => syl[j] && (ev[k].lyric = syl[j].text));
    });
    return ev;
  }

  return { rimeOf, rhymes, lastWord, scan, scheme, phrases, analyse, fit, apply };
})();
