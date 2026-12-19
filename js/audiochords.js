/*
 * Écoute d'un enregistrement pour une reprise (porte « Reprendre » de l'Assistant) : tempo, temps, tonalité, accords
 * mesure par mesure et parties qui reviennent. Tout est calculé dans le navigateur, sans réseau ni IA, sur le signal
 * mono décodé à 22 050 Hz (decode). Utilisé par js/coveraudio.js (ordinateur) et js/phone.js (téléphone, js/phonereprise.js).
 *
 *   await SS.audioChords.decode(octets) -> { x, sr, duration }
 *   await SS.audioChords.analyze(x, sr, { onStep, stop }) -> { bpm, beats, bars, key, parts, order, labels, duration }
 *     onStep(étape, fraction, infos) : infos = { bpm } à la fin du tempo, { key, bars } quand les accords sont trouvés
 *   SS.audioChords.coverOf(résultat, titre) -> { title, tempo, key, parts: [{ name, chords }], order } (formulaire de reprise)
 *
 * Méthode, étape par étape (fonctions pures, testées sous Node : tests/audiochords.test.js) :
 *   onsetEnvelope  flux spectral (attaques) ;  tempoOf  autocorrélation pondérée autour de 120 BPM ;
 *   beatTrack      programmation dynamique d'Ellis (temps réguliers posés sur les attaques) ;
 *   chromagram     pics du spectre rangés par note (aigus et basse à part), accordage estimé ;
 *   beatChroma     moyenne par temps ;  barPhase  premier temps de la mesure = là où les accords changent ;
 *   chordsOfBars   24 accords majeurs et mineurs par demi-mesure, lissés (Viterbi), basse imposée, accords douteux ;
 *   keyOf          profil Krumhansl-Kessler (SS.harmony.PROFILE) affiné par les accords ;
 *   sections       blocs de 4 mesures regroupés quand ils se ressemblent, puis parties nommées (Intro, Couplet…).
 * Limites : mesure à 4 temps, accords majeurs et mineurs (avec basse), tempo fixe.
 */
window.SS = window.SS || {};
SS.audioChords = (() => {
  const ROOTS = SS.CHORD_ROOTS_ASCII;
  const pc = (n) => ((n % 12) + 12) % 12;
  const pow2 = (n) => 2 ** Math.round(Math.log2(n));

  /* ---------- FFT (radix 2, sur place) ---------- */
  const twiddles = new Map();
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    let tw = twiddles.get(n);
    if (!tw) {
      tw = { c: new Float64Array(n / 2), s: new Float64Array(n / 2) };
      for (let i = 0; i < n / 2; i++) {
        tw.c[i] = Math.cos((-2 * Math.PI * i) / n);
        tw.s[i] = Math.sin((-2 * Math.PI * i) / n);
      }
      twiddles.set(n, tw);
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const step = n / len;
      for (let i = 0; i < n; i += len)
        for (let k = 0; k < half; k++) {
          const wr = tw.c[k * step], wi = tw.s[k * step];
          const a = i + k, b = a + half;
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
        }
    }
  }
  const hann = new Map();
  function windowOf(n) {
    let w = hann.get(n);
    if (!w) {
      w = new Float64Array(n);
      for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      hann.set(n, w);
    }
    return w;
  }
  /** Spectre d'amplitude d'une trame (n/2 + 1 valeurs) commençant à l'échantillon `at`. */
  function magAt(x, at, n, re, im, out) {
    const w = windowOf(n);
    for (let i = 0; i < n; i++) {
      const v = x[at + i];
      re[i] = v === undefined ? 0 : v * w[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k <= n / 2; k++) out[k] = Math.hypot(re[k], im[k]);
    return out;
  }
  const pause = () => new Promise((r) => setTimeout(r, 0));

  /* ---------- Attaques et tempo ---------- */
  /** Enveloppe des attaques (flux spectral en log, moyenne locale retirée) → { env, fps, n, hop }. */
  async function onsetEnvelope(x, sr, tick = null) {
    const n = pow2(sr * 0.046);
    const hop = n / 4;
    const frames = Math.max(0, Math.floor((x.length - n) / hop) + 1);
    const re = new Float64Array(n), im = new Float64Array(n);
    let prev = new Float64Array(n / 2 + 1), cur = new Float64Array(n / 2 + 1);
    const raw = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      magAt(x, f * hop, n, re, im, cur);
      let s = 0;
      for (let k = 1; k <= n / 2; k++) {
        const v = Math.log1p(100 * cur[k]);
        if (f && v > prev[k]) s += v - prev[k];
        prev[k] = v;
      }
      raw[f] = s;
      if (tick && f % 400 === 399) await tick(f / frames);
    }
    const fps = sr / hop;
    const half = Math.round(fps * 0.25);
    const env = new Float32Array(frames);
    let acc = 0;
    for (let i = 0; i < Math.min(frames, half); i++) acc += raw[i];
    for (let i = 0; i < frames; i++) {
      const a = i + half, b = i - half - 1;
      if (a < frames && a >= half) acc += raw[a];
      if (b >= 0) acc -= raw[b];
      const cnt = Math.min(frames - 1, i + half) - Math.max(0, i - half) + 1;
      env[i] = Math.max(0, raw[i] - acc / cnt);
    }
    let sd = 0;
    for (let i = 0; i < frames; i++) sd += env[i] * env[i];
    sd = Math.sqrt(sd / Math.max(1, frames)) || 1;
    for (let i = 0; i < frames; i++) env[i] /= sd;
    return { env, fps, n, hop };
  }

  /** Tempo (BPM, entre 70 et 180) : autocorrélation des attaques, pondérée autour de 120 BPM. */
  function tempoOf(env, fps) {
    const lo = Math.floor((60 * fps) / 220), hi = Math.ceil((60 * fps) / 50);
    const n = env.length;
    const ac = new Float64Array(hi * 2 + 2);
    for (let l = lo; l <= Math.min(hi * 2 + 1, n - 1); l++) {
      let s = 0;
      for (let i = 0; i + l < n; i++) s += env[i] * env[i + l];
      ac[l] = s / (n - l);
    }
    let best = lo, bestV = -Infinity;
    const score = (l) => {
      const bpm = (60 * fps) / l;
      const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
      return (ac[l] + 0.5 * (ac[2 * l] || 0) + 0.25 * (ac[Math.round(l / 2)] || 0)) * prior;
    };
    for (let l = lo; l <= hi; l++) {
      const v = score(l);
      if (v > bestV) [best, bestV] = [l, v];
    }
    // affinage entre deux décalages (parabole)
    const a = ac[best - 1] || 0, b = ac[best], c = ac[best + 1] || 0;
    const d = a - 2 * b + c;
    const lag = best + (d < 0 ? (0.5 * (a - c)) / d : 0);
    let bpm = (60 * fps) / lag;
    while (bpm < 70) bpm *= 2;
    while (bpm > 180) bpm /= 2;
    return bpm;
  }

  /** Temps (indices de trames) posés sur les attaques à intervalle à peu près régulier (Ellis, 2007). */
  function beatTrack(env, fps, bpm, tight = 100) {
    const P = (60 * fps) / bpm;
    const n = env.length;
    const score = new Float64Array(n), back = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      let bv = 0, bj = -1;
      const j0 = Math.max(0, Math.round(i - 2 * P)), j1 = Math.round(i - P / 2);
      for (let j = j0; j <= j1; j++) {
        const v = score[j] - tight * Math.log((i - j) / P) ** 2;
        if (bj < 0 || v > bv) [bv, bj] = [v, j];
      }
      score[i] = env[i] + (bj >= 0 ? Math.max(0, bv) : 0);
      back[i] = bj >= 0 && bv > 0 ? bj : -1;
    }
    // dernier temps : le meilleur score dans la dernière période
    let last = n - 1;
    for (let i = Math.max(0, n - Math.round(P)); i < n; i++) if (score[i] > score[last]) last = i;
    const beats = [];
    for (let i = last; i >= 0; i = back[i]) {
      beats.push(i);
      if (back[i] < 0) break;
    }
    beats.reverse();
    // temps manquants au début : on remonte à la période
    while (beats.length && beats[0] - P >= 0) beats.unshift(Math.round(beats[0] - P));
    return beats;
  }

  /* ---------- Notes : chromagramme ---------- */
  /** Pics du spectre (fréquence, amplitude) trame par trame, accordage estimé, puis chroma aigu et basse. */
  async function chromagram(x, sr, tick = null) {
    const n = pow2(sr * 0.186);
    const hop = n / 2;
    const frames = Math.max(0, Math.floor((x.length - n) / hop) + 1);
    const re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2 + 1);
    const bin = sr / n;
    const kLo = Math.max(2, Math.floor(30 / bin)), kHi = Math.min(n / 2 - 1, Math.ceil(2200 / bin));
    const peaks = [];
    let tc = 0, ts = 0;
    for (let f = 0; f < frames; f++) {
      magAt(x, f * hop, n, re, im, mag);
      const list = [];
      for (let k = kLo; k <= kHi; k++) {
        const a = mag[k - 1], b = mag[k], c = mag[k + 1];
        if (b > a && b >= c && b > 1e-4) {
          const d = a - 2 * b + c;
          const off = d < 0 ? (0.5 * (a - c)) / d : 0;
          list.push([(k + off) * bin, b]);
        }
      }
      list.sort((p, q) => q[1] - p[1]);
      const top = list.slice(0, 30);
      for (const [fq, a] of top) {
        if (fq < 80) continue;
        const m = 69 + 12 * Math.log2(fq / 440);
        const ang = 2 * Math.PI * (m - Math.round(m));
        tc += a * Math.cos(ang);
        ts += a * Math.sin(ang);
      }
      peaks.push(top);
      if (tick && f % 100 === 99) await tick(f / frames);
    }
    const tuning = Math.atan2(ts, tc) / (2 * Math.PI); // en demi-tons, entre −0,5 et 0,5
    const treble = [], bass = [];
    for (const top of peaks) {
      const t = new Float64Array(12), b = new Float64Array(12);
      const pcOfHz = (fq) => pc(Math.round(69 + 12 * Math.log2(fq / 440) - tuning));
      let low = null, lowMax = 0;
      for (const [fq, a] of top) {
        if (fq >= 60 && fq <= 2200) t[pcOfHz(fq)] += Math.sqrt(a);
        if (fq >= 32 && fq <= 260) lowMax = Math.max(lowMax, a);
      }
      // basse : la note la plus grave qui sonne vraiment (pas toutes les notes graves d'un accord de guitare)
      for (const [fq, a] of top) if (fq >= 32 && fq <= 260 && a >= 0.3 * lowMax && (!low || fq < low[0])) low = [fq, a];
      if (low) b[pcOfHz(low[0])] += Math.sqrt(low[1]);
      treble.push(t);
      bass.push(b);
    }
    return { treble, bass, times: treble.map((_, f) => (f * hop + n / 2) / sr), tuning };
  }

  /** Moyennes par temps : aigus, basse, et volume (RMS) de chaque temps. */
  function beatChroma(chroma, beatTimes, x, sr) {
    const nb = beatTimes.length - 1;
    const out = { treble: [], bass: [], energy: [] };
    let f = 0;
    for (let i = 0; i < nb; i++) {
      const t0 = beatTimes[i], t1 = beatTimes[i + 1];
      const t = new Float64Array(12), b = new Float64Array(12);
      while (f < chroma.times.length && chroma.times[f] < t0) f++;
      let g = f, cnt = 0;
      for (; g < chroma.times.length && chroma.times[g] < t1; g++, cnt++)
        for (let k = 0; k < 12; k++) {
          t[k] += chroma.treble[g][k];
          b[k] += chroma.bass[g][k];
        }
      if (!cnt && chroma.times.length) {
        // temps plus court qu'une trame : la trame la plus proche
        const near = Math.min(chroma.times.length - 1, f);
        for (let k = 0; k < 12; k++) {
          t[k] = chroma.treble[near][k];
          b[k] = chroma.bass[near][k];
        }
      }
      out.treble.push(t);
      out.bass.push(b);
      let s = 0;
      const a = Math.floor(t0 * sr), z = Math.min(x.length, Math.floor(t1 * sr));
      for (let j = a; j < z; j += 4) s += x[j] * x[j];
      out.energy.push(Math.sqrt(s / Math.max(1, (z - a) / 4)));
    }
    return out;
  }

  const norm = (v) => {
    let s = 0;
    for (const x of v) s += x * x;
    s = Math.sqrt(s) || 1;
    return Array.from(v, (x) => x / s);
  };
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

  /** Premier temps de la mesure (0 à 3) : celui où les accords changent le plus souvent. */
  function barPhase(treble) {
    const nv = treble.map((c, i) => (i ? 1 - dot(norm(c), norm(treble[i - 1])) : 0));
    let best = 0, bestV = -Infinity;
    for (let ph = 0; ph < 4; ph++) {
      let s = 0, n = 0;
      for (let i = ph; i < nv.length; i += 4) {
        s += nv[i];
        n++;
      }
      const v = n ? s / n : 0;
      if (v > bestV + 1e-9) [best, bestV] = [ph, v];
    }
    return best;
  }

  /* ---------- Accords ---------- */
  const CHORDS = [];
  for (let r = 0; r < 12; r++) {
    CHORDS.push({ root: r, minor: false, tones: [r, pc(r + 4), pc(r + 7)] });
    CHORDS.push({ root: r, minor: true, tones: [r, pc(r + 3), pc(r + 7)] });
  }
  const TEMPL = CHORDS.map((c) => norm(Array.from({ length: 12 }, (_, i) => (i === c.root ? 1.15 : c.tones.includes(i) ? 1 : 0))));
  /** Nom d'un accord ({ root, minor, bass }) ; avec une tonalité, ses notes sont écrites comme dans la gamme (D♭ en Fa mineur). */
  function symOf(c, key = null) {
    const name = (n) => {
      if (!key || ROOTS[n].length === 1) return ROOTS[n]; // une note naturelle reste naturelle (jamais B# pour C)
      const sp = SS.harmony.spell({ tonic: SS.TONIC_NAMES[key.mode][key.pc], mode: key.mode }, n).replace('♯', '#').replace('♭', 'b');
      return sp.length === 2 ? sp : ROOTS[n];
    };
    return name(c.root) + (c.minor ? 'm' : '') + (c.bass !== undefined && c.bass !== null && c.bass !== c.root ? '/' + name(c.bass) : '');
  }
  /** Écrit les noms des accords (sym, alts, texte des mesures) dans la tonalité trouvée. */
  function spellBars(bars, key) {
    bars.forEach((b) => {
      b.chords.forEach((c) => {
        c.sym = symOf(c, key);
        c.alts = c.altc.map((a) => symOf(a, key));
      });
      b.text = b.chords.map((c) => c.sym).join(' ');
    });
    return bars;
  }

  /** Note de basse imposée (D/F#) : la basse joue nettement la tierce ou la quinte de l'accord. */
  function slashBass(c, bass) {
    let b = 0;
    for (let i = 1; i < 12; i++) if (bass[i] > bass[b]) b = i;
    const tot = bass.reduce((s, v) => s + v, 0);
    if (!tot || b === c.root || !c.tones.includes(b)) return null;
    return bass[b] > 2.5 * bass[c.root] && bass[b] / tot > 0.5 ? b : null;
  }

  /**
   * Accords par demi-mesure (2 temps), lissés : chaque accord tient au moins deux temps, un changement coûte un peu.
   * → [{ t0, t1, chords: [{ sym, doubt, alts }], text, energy }], une entrée par mesure.
   */
  function chordsOfBars(bc, beatTimes, phase) {
    const units = [];
    for (let i = phase; i + 1 < bc.treble.length; i += 2) {
      const t = new Float64Array(12), b = new Float64Array(12);
      let e = 0;
      for (const j of [i, i + 1]) {
        for (let k = 0; k < 12; k++) {
          t[k] += bc.treble[j][k];
          b[k] += bc.bass[j][k];
        }
        e += bc.energy[j] / 2;
      }
      units.push({ t, b, e, t0: beatTimes[i], t1: beatTimes[i + 2] });
    }
    const es = units.map((u) => u.e).sort((a, z) => a - z);
    const quiet = (es[Math.floor(es.length / 2)] || 0) * 0.08;
    const S = units.map((u) => {
      const tn = norm(u.t);
      const bmax = Math.max(...u.b) || 1;
      return CHORDS.map((c, ci) => dot(tn, TEMPL[ci]) + (0.25 * u.b[c.root] + 0.12 * Math.max(u.b[c.tones[1]], u.b[c.tones[2]])) / bmax);
    });
    // Viterbi : 24 accords + « rien » (silence)
    const NS = CHORDS.length + 1, STAY = 0.12;
    const em = (i, s) => (s === CHORDS.length ? (units[i].e < quiet ? 2 : 0.25) : units[i].e < quiet ? 0 : S[i][s]);
    let prev = Array.from({ length: NS }, (_, s) => em(0, s));
    const back = [];
    for (let i = 1; i < units.length; i++) {
      let bs = 0;
      for (let s = 1; s < NS; s++) if (prev[s] > prev[bs]) bs = s;
      const cur = new Array(NS), bk = new Array(NS);
      for (let s = 0; s < NS; s++) {
        const stay = prev[s] + STAY;
        if (stay >= prev[bs]) [cur[s], bk[s]] = [stay + em(i, s), s];
        else [cur[s], bk[s]] = [prev[bs] + em(i, s), bs];
      }
      back.push(bk);
      prev = cur;
    }
    let s = 0;
    for (let k = 1; k < NS; k++) if (prev[k] > prev[s]) s = k;
    const path = new Array(units.length);
    for (let i = units.length - 1; i >= 0; i--) {
      path[i] = s;
      if (i) s = back[i - 1][s];
    }
    // accord par unité, avec doute et autres lectures
    const named = units.map((u, i) => {
      const st = path[i];
      if (st === CHORDS.length) return null;
      const c = CHORDS[st];
      const order = S[i].map((v, k) => [v, k]).sort((a, z) => z[0] - a[0]);
      const best = order[0][0];
      const second = order.find(([, k]) => k !== st);
      const doubt = S[i][st] < best - 0.02 || best - (second ? second[0] : 0) < 0.035;
      const me = { root: c.root, minor: c.minor, bass: slashBass(c, u.b) };
      const altc = [me, ...order.filter(([, k]) => k !== st).slice(0, 2).map(([, k]) => ({ root: CHORDS[k].root, minor: CHORDS[k].minor, bass: null }))];
      return { ...me, sym: symOf(me), doubt, altc };
    });
    // « rien » : l'accord d'avant continue (ou le suivant au tout début)
    for (let i = 0; i < named.length; i++) if (!named[i]) named[i] = named[i - 1] || null;
    for (let i = named.length - 1; i >= 0; i--) if (!named[i]) named[i] = named[i + 1] || null;
    const bars = [];
    for (let i = 0; i + 1 < units.length; i += 2) {
      const a = named[i], z = named[i + 1];
      if (!a || !z) continue;
      const chords = a.sym === z.sym ? [{ ...a, doubt: a.doubt && z.doubt }] : [a, z];
      bars.push({ t0: units[i].t0, t1: units[i + 1].t1, chords, text: chords.map((c) => c.sym).join(' '), energy: (units[i].e + units[i + 1].e) / 2, quiet: units[i].e < quiet && units[i + 1].e < quiet });
    }
    // mesures muettes au début et à la fin : coupées
    while (bars.length && bars[0].quiet) bars.shift();
    while (bars.length && bars[bars.length - 1].quiet) bars.pop();
    return bars;
  }

  /* ---------- Tonalité ---------- */
  /** Tonalité : profil des notes de toute la chanson, plus les accords qui lui appartiennent → { pc, mode, score }. */
  function keyOf(total, bars) {
    const PROFILE = SS.harmony.PROFILE;
    const corr = (a, b) => {
      const ma = a.reduce((x, y) => x + y, 0) / 12, mb = b.reduce((x, y) => x + y, 0) / 12;
      let n = 0, da = 0, db = 0;
      for (let i = 0; i < 12; i++) {
        n += (a[i] - ma) * (b[i] - mb);
        da += (a[i] - ma) ** 2;
        db += (b[i] - mb) ** 2;
      }
      return da && db ? n / Math.sqrt(da * db) : 0;
    };
    const chords = bars.flatMap((b) => b.chords);
    const parse = (c) => c;
    const cands = [];
    for (let t = 0; t < 12; t++)
      for (const mode of ['major', 'minor']) {
        const prof = PROFILE[mode].map((_, i) => PROFILE[mode][pc(i - t)]);
        let score = corr(Array.from(total), prof);
        if (chords.length) {
          const steps = mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
          const inKey = new Set(steps.map((x) => pc(t + x)));
          const diat = chords.filter((c) => {
            return c.root >= 0 && [0, c.minor ? 3 : 4, 7].every((i) => inKey.has(pc(c.root + i)));
          }).length / chords.length;
          score += 0.35 * diat;
          const first = parse(chords[0]), last = parse(chords[chords.length - 1]);
          const isTonic = (c) => c.root === t && c.minor === (mode === 'minor');
          if (isTonic(first)) score += 0.12;
          if (isTonic(last)) score += 0.1;
          const n = chords.filter((s) => isTonic(parse(s))).length / chords.length;
          score += 0.2 * n;
        }
        cands.push({ pc: t, mode, score });
      }
    cands.sort((a, z) => z.score - a.score);
    return cands[0];
  }

  /* ---------- Parties ---------- */
  /** Deux suites de mesures se ressemblent : même longueur, au moins 3 mesures sur 4 identiques. */
  function alike(a, b, all = false) {
    if (a.length !== b.length) return false;
    // une mesure vaut l'autre si elles commencent par le même accord (« Eb Fm » ≈ « Eb » : changement anticipé)
    const head = (t) => String(t).split(' ')[0];
    const same = a.filter((x, i) => x === b[i] || head(x) === head(b[i])).length;
    return same >= (all ? a.length : Math.max(1, Math.ceil(a.length * 0.75)));
  }
  /** Texte d'une partie : pour chaque mesure, l'accord le plus fréquent parmi ses passages (une erreur isolée s'efface). */
  function majority(txt, spans) {
    const n = spans[0][1] - spans[0][0];
    return Array.from({ length: n }, (_, k) => {
      const cnt = new Map();
      spans.forEach(([a]) => cnt.set(txt[a + k], (cnt.get(txt[a + k]) || 0) + 1));
      return [...cnt].reduce((m, z) => (z[1] > m[1] ? z : m))[0];
    });
  }

  /**
   * Parties d'une chanson d'après ses mesures (texte des accords et volume) :
   * blocs de 4 mesures (décalage choisi pour que les blocs se répètent le plus), étiquetés quand ils sont identiques,
   * paires toujours enchaînées fusionnées (8 mesures au plus), parties presque identiques réunies (3 mesures sur 4),
   * répétitions comptées (×2), puis noms.
   * → { parts: [{ name, bars: [début, fin), text }], order: [{ part, n }], labels: [partie de chaque mesure] }
   */
  function sections(bars) {
    const txt = bars.map((b) => b.text);
    const N = txt.length;
    if (!N) return { parts: [], order: [], labels: [] };
    const exact = (spans) => {
      const seen = new Map();
      return spans.map(([a, z]) => {
        const k = txt.slice(a, z).join('|');
        if (!seen.has(k)) seen.set(k, seen.size);
        return seen.get(k);
      });
    };
    // blocs de 4 mesures ; la grille repart à chaque tronçon de temps réguliers (bars[i].seg) et prend, dans chaque
    // tronçon, le décalage où ses blocs se retrouvent le plus ailleurs dans la chanson
    const win = (i) => txt.slice(i, i + 4);
    const found = (i) => {
      if (i + 4 > N) return 0;
      const head = (t) => String(t).split(' ')[0];
      const key = (k) => win(k).map(head).join('|');
      for (let j = 0; j + 4 <= N; j++) if (Math.abs(j - i) >= 4 && key(i) === key(j)) return 1;
      return 0;
    };
    const F = Array.from({ length: N }, (_, i) => found(i));
    const segs = [];
    bars.forEach((b, i) => {
      if (!i || (b.seg || 0) !== (bars[i - 1].seg || 0)) segs.push([i, i + 1]);
      else segs[segs.length - 1][1] = i + 1;
    });
    let spans = [];
    segs.forEach(([s0, s1]) => {
      let bestOff = 0, bestScore = -1;
      for (let off = 0; off < Math.min(4, s1 - s0); off++) {
        let sc = -(off ? 0.5 : 0);
        for (let i = s0 + off; i + 4 <= s1; i += 4) sc += F[i];
        if (sc > bestScore) [bestOff, bestScore] = [off, sc];
      }
      if (bestOff) spans.push([s0, s0 + bestOff]);
      for (let i = s0 + bestOff; i < s1; i += 4) spans.push([i, Math.min(s1, i + 4)]);
    });
    let lab = exact(spans);
    const spansOf = (l) => spans.filter((_, i) => lab[i] === l);
    const textOf = (l) => majority(txt, spansOf(l));
    // fusion des paires qui vont toujours ensemble (couplet en deux moitiés…)
    function pairs() {
      for (let guard = 0; guard < 20; guard++) {
        const count = new Map(), pair = new Map();
        lab.forEach((l) => count.set(l, (count.get(l) || 0) + 1));
        for (let i = 0; i + 1 < lab.length; i++) {
          if (lab[i] === lab[i + 1]) continue;
          const k = lab[i] + ',' + lab[i + 1];
          pair.set(k, (pair.get(k) || 0) + 1);
        }
        let hit = null;
        for (const [k, n] of pair) {
          const [a, z] = k.split(',').map(Number);
          const la = spansOf(a)[0], lz = spansOf(z)[0];
          if (n >= 2 && n >= 0.6 * count.get(a) && n >= 0.6 * count.get(z) && la[1] - la[0] + lz[1] - lz[0] <= 8) {
            hit = [a, z];
            break;
          }
        }
        if (!hit) return;
        const nl = Math.max(...lab) + 1;
        const ns = [], nlab = [];
        for (let i = 0; i < lab.length; i++) {
          if (lab[i] === hit[0] && lab[i + 1] === hit[1]) {
            ns.push([spans[i][0], spans[i + 1][1]]);
            nlab.push(nl);
            i++;
          } else {
            ns.push(spans[i]);
            nlab.push(lab[i]);
          }
        }
        spans = ns;
        lab = nlab;
      }
    }
    // parties presque identiques : une seule (la plus fréquente garde son étiquette)
    function fuzzy(all = false) {
      let changed = false;
      const ids = [...new Set(lab)].sort((a, z) => spansOf(z).length - spansOf(a).length);
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) {
          if (!lab.includes(ids[j]) || !lab.includes(ids[i])) continue;
          if (alike(textOf(ids[i]), textOf(ids[j]), all)) {
            lab = lab.map((l) => (l === ids[j] ? ids[i] : l));
            changed = true;
          }
        }
      return changed;
    }
    fuzzy(true);
    pairs();
    for (let k = 0; k < 4 && fuzzy(); k++) pairs();
    // parties : une par étiquette, dans l'ordre d'apparition
    const ids = [...new Set(lab)];
    const parts = ids.map((l) => {
      const k = lab.indexOf(l);
      const sp = spansOf(l);
      const energy = sp.reduce((s, [a, z]) => s + bars.slice(a, z).reduce((t, b) => t + b.energy, 0) / (z - a), 0) / sp.length;
      return { label: l, first: k, count: sp.length, energy, bars: spans[k], text: textOf(l).join(' | ') };
    });
    const order = [];
    lab.forEach((l) => {
      const p = ids.indexOf(l);
      const last = order[order.length - 1];
      if (last && last.part === p) last.n++;
      else order.push({ part: p, n: 1 });
    });
    nameParts(parts, order);
    const labels = new Array(N);
    lab.forEach((l, i) => {
      for (let b = spans[i][0]; b < spans[i][1]; b++) labels[b] = ids.indexOf(l);
    });
    return { parts: parts.map((p) => ({ name: p.name, bars: p.bars, text: p.text })), order, labels };
  }

  /** Noms des parties : Intro, Outro, Refrain (la plus forte des parties qui reviennent), Couplet, Pré-refrain, Pont, Solo. */
  function nameParts(parts, order) {
    const names = new Map();
    const firstP = order[0].part, lastP = order[order.length - 1].part;
    if (parts.length === 1) {
      parts[0].name = 'Couplet';
      return;
    }
    if (parts[firstP].count === 1 && order.length > 2) names.set(firstP, 'Intro');
    if (parts[lastP].count === 1 && order.length > 2 && !names.has(lastP)) names.set(lastP, 'Outro');
    const back = parts.map((_, i) => i).filter((i) => !names.has(i) && parts[i].count >= 2);
    if (back.length) {
      const chorus = back.reduce((a, z) => (parts[z].energy > parts[a].energy ? z : a), back[0]);
      names.set(chorus, 'Refrain');
      const before = (i) => order.every((o, k) => o.part !== i || (order[k + 1] && order[k + 1].part === chorus));
      let verses = 0, pres = 0, chs = 1;
      back.filter((i) => i !== chorus).forEach((i) => {
        if (before(i) && verses) names.set(i, ++pres > 1 ? `Pré-refrain ${pres}` : 'Pré-refrain');
        else if (parts[i].energy > parts[chorus].energy * 0.97) names.set(i, `Refrain ${++chs}`);
        else names.set(i, ++verses > 1 ? `Couplet ${verses}` : 'Couplet');
      });
    }
    const once = ['Pont', 'Solo'];
    let k = 0;
    parts.forEach((_, i) => {
      if (!names.has(i)) names.set(i, once[k] || `Pont ${k}`), k++;
    });
    parts.forEach((p, i) => (p.name = names.get(i)));
  }

  /* ---------- Tout enchaîné ---------- */
  const STEPS = [
    { id: 'tempo', label: 'Tempo' },
    { id: 'notes', label: 'Notes' },
    { id: 'tonalite', label: 'Tonalité' },
    { id: 'accords', label: 'Accords' },
    { id: 'parties', label: 'Parties' },
  ];
  /**
   * Analyse complète. onStep(id, fraction 0..1) suit l'avancée ; stop() → true interrompt (erreur « annulé »).
   */
  async function analyze(x, sr, { onStep = () => {}, stop = () => false } = {}) {
    const weights = { tempo: [0, 0.25], notes: [0.25, 0.85], tonalite: [0.85, 0.88], accords: [0.88, 0.95], parties: [0.95, 1] };
    let last = 0;
    const tick = (id) => async (f) => {
      if (stop()) throw new Error('annulé');
      const [a, z] = weights[id];
      onStep(id, a + (z - a) * f);
      const now = Date.now();
      if (now - last > 30) {
        last = now;
        await pause();
      }
    };
    await tick('tempo')(0);
    const on = await onsetEnvelope(x, sr, tick('tempo'));
    const bpm = tempoOf(on.env, on.fps);
    onStep('tempo', 0.25, { bpm });
    const bf = beatTrack(on.env, on.fps, bpm);
    const delay = on.n / 2 / sr;
    const beats = bf.map((f) => f / on.fps + delay);
    // un temps de plus à la fin, s'il tombe dans le fichier : la dernière mesure est complète
    const per = 60 / bpm;
    const dur = x.length / sr;
    while (beats.length && beats[beats.length - 1] + per <= dur + per * 0.25) beats.push(beats[beats.length - 1] + per);
    const ch = await chromagram(x, sr, tick('notes'));
    await tick('tonalite')(0);
    const bc = beatChroma(ch, beats, x, sr);
    await tick('accords')(0);
    // temps irréguliers (le suivi a sauté ou ajouté un temps) : chaque tronçon régulier a son premier temps de mesure
    const cuts = [0];
    for (let i = 1; i < beats.length - 1; i++) if (Math.abs(beats[i + 1] - beats[i] - per) > per * 0.2 && i - cuts[cuts.length - 1] >= 8) cuts.push(i + 1);
    cuts.push(beats.length - 1);
    const bars = [];
    let phase = 0;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const a = cuts[k], z = cuts[k + 1];
      if (z - a < 4) continue;
      const part = { treble: bc.treble.slice(a, z), bass: bc.bass.slice(a, z), energy: bc.energy.slice(a, z) };
      const ph = barPhase(part.treble);
      if (!k) phase = ph;
      bars.push(...chordsOfBars(part, beats.slice(a, z + 1), ph).map((b) => ({ ...b, seg: k })));
    }
    const total = new Float64Array(12);
    bc.treble.forEach((c) => c.forEach((v, k) => (total[k] += v)));
    const key = keyOf(total, bars);
    spellBars(bars, key);
    onStep('accords', 0.95, { key, bars: bars.length });
    await tick('parties')(0);
    const sec = sections(bars);
    onStep('fin', 1);
    // tempo final : celui des temps trouvés (plus juste que l'autocorrélation)
    const span = beats.length > 8 ? (beats[beats.length - 1] - beats[0]) / (beats.length - 1) : 60 / bpm;
    return { bpm: 60 / span, beats, phase, bars, key, parts: sec.parts, order: sec.order, labels: sec.labels, tuning: ch.tuning, duration: x.length / sr };
  }

  /** Décode des octets audio en mono 22 050 Hz (le navigateur rééchantillonne) : { x, sr, duration }. */
  async function decode(bytes, sr = 22050) {
    const ctx = new OfflineAudioContext(1, 1, sr);
    const buf = await ctx.decodeAudioData(bytes.slice(0));
    const n = buf.length;
    const x = new Float32Array(n);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) x[i] += d[i] / buf.numberOfChannels;
    }
    return { x, sr: buf.sampleRate, duration: n / buf.sampleRate };
  }

  /** Le résultat d'analyse en formulaire de reprise (js/band.js, S.cover). */
  function coverOf(r, title = '') {
    const tonic = SS.TONIC_NAMES[r.key.mode][r.key.pc];
    return {
      title,
      tempo: Math.round(Math.min(240, Math.max(40, r.bpm))),
      key: `${tonic} ${r.key.mode}`,
      parts: r.parts.map((p) => ({ name: p.name, chords: p.text })),
      order: r.order.map((o) => r.parts[o.part].name + (o.n > 1 ? ` ×${o.n}` : '')).join(' '),
    };
  }

  return { decode, STEPS, spellBars, fft, magAt, onsetEnvelope, tempoOf, beatTrack, chromagram, beatChroma, barPhase, chordsOfBars, keyOf, sections, analyze, coverOf, symOf, CHORDS };
})();
