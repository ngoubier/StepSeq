/*
 * Écoute du micro en direct (fonctions pures, sans DOM ni Web Audio : testées sous Node, tests/micpitch.test.js) :
 * la note chantée ou jouée (hauteur, justesse en cents), l'accord gratté, et la tonalité entendue.
 * Utilisé par js/micin.js (capture), js/live.js (mode Jouer, source « Micro ») et js/jampanel.js (Session jam).
 *
 *   SS.micPitch.yin(trame, sr, { fmin, fmax, seuil }) -> { hz, clarity } | null   hauteur d'une trame (YIN, de Cheveigné
 *                                                     et Kawahara 2002) ; clarity 0..1 (1 = son parfaitement périodique)
 *   SS.micPitch.noteOf(hz) -> { midi, cents }        note la plus proche et écart en cents (−50..+50)
 *   SS.micPitch.tracker(opts) -> { push(trame), reset() } suit les trames : push(t) -> { on: { midi, vel } } quand
 *                                                     une note se pose (deux trames d'accord), { off: true } quand elle
 *                                                     s'arrête, et toujours { midi, cents, level } pour l'affichage
 *   SS.micPitch.chroma(mag, sr, n) -> Float64Array(12) notes d'un spectre d'amplitude (n/2 + 1 cases) : pics rangés par note
 *   SS.micPitch.chordOf(chroma, bass) -> { rootPc, type, bassPc, sym, score } | null   accord majeur, mineur, 7, m7, maj7
 *   SS.micPitch.keys(notes) -> [{ key, pct, why }]    trois tonalités (SS.harmony.suggestKeys) d'après les notes
 *                                                     entendues [{ midi, len }]
 */
window.SS = window.SS || {};
SS.micPitch = (() => {
  const pc = (n) => ((n % 12) + 12) % 12;

  /** Hauteur d'une trame (YIN) : différence cumulée normalisée, premier creux sous le seuil, affinage parabolique. */
  function yin(x, sr, { fmin = 60, fmax = 1400, seuil = 0.15 } = {}) {
    const tMin = Math.max(2, Math.floor(sr / fmax)), tMax = Math.min(Math.floor(x.length / 2), Math.ceil(sr / fmin));
    const W = x.length - tMax;
    if (W < 16) return null;
    const d = new Float64Array(tMax + 1);
    for (let t = 1; t <= tMax; t++) {
      let s = 0;
      for (let i = 0; i < W; i++) {
        const v = x[i] - x[i + t];
        s += v * v;
      }
      d[t] = s;
    }
    // différence normalisée cumulée
    const c = new Float64Array(tMax + 1);
    c[0] = 1;
    let run = 0;
    for (let t = 1; t <= tMax; t++) {
      run += d[t];
      c[t] = run > 0 ? (d[t] * t) / run : 1;
    }
    let tau = -1;
    for (let t = tMin; t <= tMax; t++)
      if (c[t] < seuil) {
        while (t + 1 <= tMax && c[t + 1] < c[t]) t++;
        tau = t;
        break;
      }
    if (tau < 0) {
      // pas de creux sous le seuil : le plus profond, s'il reste net
      let best = tMin;
      for (let t = tMin; t <= tMax; t++) if (c[t] < c[best]) best = t;
      if (c[best] > 0.35) return null;
      tau = best;
    }
    const a = c[tau - 1] ?? c[tau], b = c[tau], z = c[tau + 1] ?? c[tau];
    const den = a - 2 * b + z;
    const off = den > 0 ? (0.5 * (a - z)) / den : 0;
    return { hz: sr / (tau + off), clarity: Math.max(0, Math.min(1, 1 - b)) };
  }

  function noteOf(hz) {
    const m = 69 + 12 * Math.log2(hz / 440);
    const midi = Math.round(m);
    return { midi, cents: Math.round((m - midi) * 100) };
  }

  const rms = (x) => {
    let s = 0;
    for (let i = 0; i < x.length; i++) s += x[i] * x[i];
    return Math.sqrt(s / Math.max(1, x.length));
  };

  /**
   * Suivi de note : une note commence quand deux trames de suite donnent la même note, nette et assez forte ; elle
   * s'arrête au silence (deux trames) ou quand une autre note se pose. gate : volume minimal (sensibilité).
   */
  function tracker({ sr = 44100, gate = 0.01, fmin = 60, fmax = 1400, clarity = 0.8, low = 0, high = 127 } = {}) {
    let cur = null, cand = null, candN = 0, quiet = 0;
    const o = { gate };
    function push(x) {
      const level = rms(x);
      const p = level >= o.gate ? yin(x, sr, { fmin, fmax }) : null;
      const n = p && p.clarity >= clarity ? noteOf(p.hz) : null;
      const out = { level, midi: n ? n.midi : null, cents: n ? n.cents : 0 };
      if (!n || n.midi < low || n.midi > high) {
        cand = null;
        candN = 0;
        if (cur != null && ++quiet >= 2) {
          cur = null;
          out.off = true;
        }
        return out;
      }
      quiet = 0;
      if (n.midi === cur) {
        cand = null;
        candN = 0;
        return out;
      }
      if (n.midi === cand) candN++;
      else (cand = n.midi), (candN = 1);
      if (candN >= 2) {
        if (cur != null) out.off = true;
        cur = cand;
        cand = null;
        candN = 0;
        out.on = { midi: cur, vel: Math.max(0.35, Math.min(1, 0.3 + level * 6)) };
      }
      return out;
    }
    return {
      push,
      reset: () => ((cur = null), (cand = null), (candN = 0), (quiet = 0)),
      setGate: (g) => (o.gate = g),
      get note() {
        return cur;
      },
    };
  }

  /** Notes d'un spectre d'amplitude : pics entre 70 et 2000 Hz rangés par note ; bass = la note la plus grave qui sonne. */
  function chroma(mag, sr, n) {
    const out = new Float64Array(12);
    const bin = sr / n;
    const kLo = Math.max(2, Math.floor(70 / bin)), kHi = Math.min(mag.length - 2, Math.ceil(2000 / bin));
    let top = 0;
    for (let k = kLo; k <= kHi; k++) top = Math.max(top, mag[k]);
    if (!top) return { chroma: out, bass: null };
    let bass = null;
    for (let k = kLo; k <= kHi; k++) {
      const a = mag[k - 1], b = mag[k], c = mag[k + 1];
      if (!(b > a && b >= c) || b < top * 0.05) continue;
      const den = a - 2 * b + c;
      const off = den < 0 ? (0.5 * (a - c)) / den : 0;
      const hz = (k + off) * bin;
      const m = 69 + 12 * Math.log2(hz / 440);
      const w = Math.sqrt(b / top) * Math.cos(Math.PI * Math.abs(m - Math.round(m))) ** 2;
      out[pc(Math.round(m))] += w;
      if (hz < 330 && b > top * 0.25 && bass == null) bass = pc(Math.round(m));
    }
    return { chroma: out, bass };
  }

  const TYPES = [
    ['maj', [0, 4, 7], ''],
    ['min', [0, 3, 7], 'm'],
    ['7', [0, 4, 7, 10], '7'],
    ['m7', [0, 3, 7, 10], 'm7'],
    ['maj7', [0, 4, 7, 11], 'maj7'],
  ];
  /** Accord le plus proche d'un chroma : gabarits (une note de l'accord = 1, les autres = 0), basse qui aide. */
  function chordOf(ch, bass = null) {
    let tot = 0;
    for (const v of ch) tot += v * v;
    if (!tot) return null;
    const nrm = Math.sqrt(tot);
    let best = null;
    for (let r = 0; r < 12; r++)
      for (const [type, iv, suf] of TYPES) {
        const set = new Set(iv.map((i) => pc(r + i)));
        let s = 0;
        for (let k = 0; k < 12; k++) s += ch[k] * (set.has(k) ? 1 : -0.35);
        s /= nrm * Math.sqrt(iv.length);
        if (iv.length > 3) s -= 0.04; // une 7e doit vraiment s'entendre
        if (bass != null) s += bass === r ? 0.08 : set.has(bass) ? 0.02 : -0.05;
        if (!best || s > best.score) best = { rootPc: r, type, suf, score: s };
      }
    if (best.score < 0.35) return null;
    const names = SS.CHORD_ROOTS_ASCII || ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const bassPc = bass != null && bass !== best.rootPc ? bass : best.rootPc;
    return { rootPc: best.rootPc, type: best.type, bassPc, sym: names[best.rootPc] + best.suf, score: Math.round(best.score * 100) / 100 };
  }

  /** Trois tonalités d'après les notes entendues [{ midi, len }] (durées en secondes ou en pas, peu importe). */
  function keys(notes, max = 3) {
    const list = (notes || []).filter((n) => n && n.len > 0).map((n, i) => ({ step: i, len: n.len, midi: n.midi, bass: !!n.bass }));
    return list.length ? SS.harmony.suggestKeys(list, max) : [];
  }

  /**
   * Suivi d'accord trame par trame : chroma lissé, un accord n'est retenu qu'après `hold` trames identiques.
   * push(mag, sr, n, level) → { chord (celui de la trame, ou null), stable (true depuis `hold` trames),
   * changed (nouvel accord retenu) } ; getter shown = l'accord retenu.
   */
  function chordFollower({ gate = 0.012, hold = 4, keep = 0.75 } = {}) {
    let sm = new Float64Array(12);
    let shown = null, cand = null, n = 0;
    return {
      push(mag, sr, size, level) {
        const { chroma: ch, bass } = chroma(mag, sr, size);
        const on = level >= gate;
        for (let k = 0; k < 12; k++) sm[k] = keep * sm[k] + (1 - keep) * (on ? ch[k] : 0);
        const c = on ? chordOf(sm, bass) : null;
        const sym = c ? c.sym : null;
        if (sym === cand) n++;
        else (cand = sym), (n = 1);
        let changed = false;
        if (c && n >= hold && sym !== (shown && shown.sym)) {
          shown = c;
          changed = true;
        }
        return { chord: c, stable: n >= hold, steady: n, changed };
      },
      setGate(g) {
        gate = g;
      },
      reset() {
        sm = new Float64Array(12);
        shown = cand = null;
        n = 0;
      },
      get shown() {
        return shown;
      },
    };
  }

  return { yin, noteOf, tracker, chroma, chordOf, chordFollower, keys, rms };
})();
