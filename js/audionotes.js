/*
 * Notes d'un enregistrement (porte « Reprendre » de l'Assistant) : la mélodie (voix ou instrument principal) et la
 * basse, note par note, en plus des accords trouvés par SS.audioChords. Tout est calculé dans le navigateur, sans réseau
 * ni IA, sur le signal mono décodé (SS.audioChords.decode). Utilisé par js/coveraudio.js et l'outil Claude repriseAudio.
 *
 *   await SS.audioNotes.find(x, sr, analyse, { onStep, stop }) -> { melody: [note], bass: [note] }
 *     analyse = le résultat de SS.audioChords.analyze (temps, mesures, accords, tonalité, accordage) ;
 *     note = { t0, t1, midi, vel, doubt } en secondes ; onStep('basse' | 'melodie', fraction 0..1) (la basse d'abord).
 *   SS.audioNotes.toSteps(notes, bars, a, z) -> [{ step, len, midi, vel, doubt }] : les notes des mesures [a, z) en pas
 *     de double croche (16 par mesure) comptés depuis la mesure a.
 *   SS.audioNotes.cover(reprise, analyse, keep) -> la reprise (coverOf) dont chaque partie a ses notes mel et bass,
 *     prises dans le passage de la partie le mieux entendu (le plus de notes sûres).
 *
 * Méthode (fonctions pures, testées sous Node : tests/audionotes.test.js) :
 *   salience   pics du spectre de chaque trame ; chaque pic vote pour les fondamentales dont il peut être un harmonique
 *              (poids qui décroît avec le rang, comme Melodia de Salamon et Gómez) ; une case par demi-ton, accordage
 *              compris ; pour la mélodie, une hauteur dont la fondamentale ne sonne pas compte moins ;
 *   slots      poids moyen par double croche, calée sur les temps trouvés par SS.audioChords ;
 *   bias       la basse préfère les notes de l'accord trouvé à cet instant (sa basse d'abord), la mélodie celles de
 *              la gamme ; la mélodie laisse à la basse sa note et ses octaves (basse cherchée d'abord) ;
 *   path       Viterbi sur les hauteurs plus un état « silence » : un saut coûte, d'autant plus qu'il est grand ;
 *   notes      doubles croches de même hauteur réunies, coupées quand la note est rejouée (son poids remonte après
 *              un creux) et quand elle s'éteint ; douteuse si faible ou presque à égalité avec une autre hauteur.
 * Mesuré sur les MP3 de demos/ (notes écrites connues) : basse juste à l'octave près 84 à 99 %, mélodie 48 à 89 %.
 * Limites : une seule mélodie (la plus présente), notes à un demi-ton près, pas de glissés ; une voix noyée dans le mix
 * donne des notes douteuses.
 */
window.SS = window.SS || {};
SS.audioNotes = (() => {
  const pc = (n) => ((n % 12) + 12) % 12;
  const A = () => SS.audioChords;
  const pause = () => new Promise((r) => setTimeout(r, 0));

  /** Réglages des deux voix : registre (MIDI), fenêtre d'analyse, harmoniques écoutés, seuil de silence, durée mini. */
  const VOICES = {
    melody: { lo: 55, hi: 88, n: 2048, hop: 256, fLo: 150, fHi: 4200, harm: 8, fund: 0.3, rest: 0.45, jump: 0.15, step: 0.02, again: 5, off: 0.35 },
    bass: { lo: 24, hi: 60, n: 4096, hop: 256, fLo: 28, fHi: 600, harm: 8, fund: 1, rest: 0.35, jump: 0.15, step: 0.02, again: 1.5, off: 0.35 },
  };

  /**
   * Poids de chaque hauteur, trame par trame : Float32Array(trames × hauteurs), plus les temps des trames.
   * tuning : décalage d'accordage en demi-tons (SS.audioChords.chromagram).
   */
  async function salience(x, sr, v, tuning = 0, tick = null) {
    const { n, hop, lo, hi, fLo, fHi, harm } = v;
    const frames = Math.max(0, Math.floor((x.length - n) / hop) + 1);
    const H = hi - lo + 1;
    const out = new Float32Array(frames * H);
    const fund = new Float32Array(frames * H); // la part du pic à la fondamentale elle-même
    const re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2 + 1);
    const bin = sr / n;
    const kLo = Math.max(2, Math.floor(fLo / bin)), kHi = Math.min(n / 2 - 1, Math.ceil(fHi / bin));
    const W = Array.from({ length: harm }, (_, h) => 0.8 ** h);
    const peaks = [];
    for (let f = 0; f < frames; f++) {
      A().magAt(x, f * hop, n, re, im, mag);
      peaks.length = 0;
      let top = 0;
      for (let k = kLo; k <= kHi; k++) {
        const a = mag[k - 1], b = mag[k], c = mag[k + 1];
        if (b > a && b >= c) {
          const d = a - 2 * b + c;
          const off = d < 0 ? (0.5 * (a - c)) / d : 0;
          peaks.push((k + off) * bin, b);
          if (b > top) top = b;
        }
      }
      const row = f * H;
      // pics à plus de 40 dB sous le plus fort : du bruit
      const floor = top * 0.01;
      for (let p = 0; p < peaks.length; p += 2) {
        const a = peaks[p + 1];
        if (a < floor) continue;
        const amp = Math.sqrt(a);
        const m0 = 69 + 12 * Math.log2(peaks[p] / 440) - tuning;
        for (let h = 0; h < harm; h++) {
          const c = m0 - 12 * Math.log2(h + 1);
          const r = Math.round(c);
          if (r < lo || r > hi) continue;
          const d = Math.abs(c - r); // 0 à 0,5 demi-ton
          const w = W[h] * amp * Math.cos(Math.PI * d) ** 2;
          out[row + r - lo] += w;
          if (!h) fund[row + r - lo] += w;
        }
      }
      if (tick && f % 300 === 299) await tick(f / frames);
    }
    // une hauteur dont la fondamentale ne sonne pas est surtout l'écho des harmoniques d'une autre note (une octave
    // plus bas, ou les harmoniques de la basse dans le registre de la mélodie) : son poids baisse, jusqu'à v.fund
    for (let i = 0; i < out.length; i++) if (out[i] > 0) out[i] *= Math.min(1, Math.max(v.fund, fund[i] / (0.25 * out[i])));
    const times = Float64Array.from({ length: frames }, (_, f) => (f * hop + n / 2) / sr);
    return { sal: out, frames, H, times };
  }

  /** Accord sonnant à l'instant t (mesures de SS.audioChords : t0, t1, un ou deux accords par mesure). */
  function chordAt(bars, t) {
    let lo = 0, hi = bars.length - 1;
    if (!bars.length || t < bars[0].t0 || t >= bars[hi].t1) return null;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (bars[mid].t0 <= t) lo = mid;
      else hi = mid - 1;
    }
    const b = bars[lo];
    const half = b.chords.length > 1 && t >= (b.t0 + b.t1) / 2 ? 1 : 0;
    return b.chords[half] || b.chords[0];
  }

  /**
   * Viterbi : une hauteur (ou le silence) par trame. em(f, s) : poids normalisé (s = H pour le silence).
   * Garder la même hauteur ne coûte rien ; changer coûte jump + step par demi-ton (plafonné à l'octave) ;
   * entrer ou sortir du silence coûte jump.
   */
  function path(frames, H, em, jump, step) {
    const NS = H + 1;
    let prev = new Float64Array(NS), cur = new Float64Array(NS);
    for (let s = 0; s < NS; s++) prev[s] = em(0, s);
    const back = new Uint8Array(frames * NS);
    const pen = new Float64Array(H * H);
    for (let a = 0; a < H; a++) for (let b = 0; b < H; b++) pen[a * H + b] = a === b ? 0 : jump + step * Math.min(12, Math.abs(a - b));
    for (let f = 1; f < frames; f++) {
      const row = f * NS;
      for (let s = 0; s < NS; s++) {
        let best = -Infinity, bk = 0;
        if (s === H) {
          for (let q = 0; q < NS; q++) {
            const v = prev[q] - (q === H ? 0 : jump);
            if (v > best) (best = v), (bk = q);
          }
        } else {
          const ps = s * H;
          for (let q = 0; q < H; q++) {
            const v = prev[q] - pen[ps + q];
            if (v > best) (best = v), (bk = q);
          }
          const v = prev[H] - jump;
          if (v > best) (best = v), (bk = H);
        }
        cur[s] = best + em(f, s);
        back[row + s] = bk;
      }
      [prev, cur] = [cur, prev];
    }
    let s = 0;
    for (let q = 1; q < NS; q++) if (prev[q] > prev[s]) s = q;
    const out = new Int16Array(frames);
    for (let f = frames - 1; f >= 0; f--) {
      out[f] = s === H ? -1 : s;
      if (f) s = back[f * NS + s];
    }
    return out;
  }

  /** Bornes des pas de double croche : chaque temps trouvé (r.beats) coupé en quatre. */
  function slotsOf(beats) {
    const out = [];
    for (let i = 0; i + 1 < beats.length; i++) for (let k = 0; k < 4; k++) out.push(beats[i] + ((beats[i + 1] - beats[i]) * k) / 4);
    if (beats.length > 1) out.push(beats[beats.length - 1]);
    return out;
  }

  /**
   * Une voix (melody | bass) : notes { t0, t1, midi, vel, doubt }, calées sur les doubles croches des temps trouvés.
   * under : notes déjà trouvées (la basse) que la mélodie laisse de côté.
   */
  async function voice(x, sr, r, kind, tick = null, under = null) {
    const v = VOICES[kind];
    const S = await salience(x, sr, v, r.tuning || 0, tick);
    const { sal, frames, H, times } = S;
    const edges = slotsOf(r.beats || []);
    const NS = edges.length - 1;
    if (!frames || NS < 1) return [];
    // poids moyen de chaque hauteur sur chaque double croche (la trame la plus proche si la double croche est plus courte)
    const slot = new Float32Array(NS * H);
    const fr = new Int32Array(NS * 2); // trames de chaque double croche [début, fin)
    let f = 0;
    for (let i = 0; i < NS; i++) {
      const t0 = edges[i], t1 = edges[i + 1];
      while (f < frames && times[f] < t0) f++;
      let g = f, cnt = 0;
      for (; g < frames && times[g] < t1; g++, cnt++) for (let s = 0; s < H; s++) slot[i * H + s] += sal[g * H + s];
      if (cnt) for (let s = 0; s < H; s++) slot[i * H + s] /= cnt;
      else if (f < frames) for (let s = 0; s < H; s++) slot[i * H + s] = sal[Math.min(frames - 1, f) * H + s];
      fr[2 * i] = Math.min(frames - 1, f);
      fr[2 * i + 1] = Math.max(fr[2 * i] + 1, Math.min(frames, g));
    }
    // la note s est rejouée au début de la double croche j : son poids y remonte nettement après un creux
    const again = (j, s) => {
      let low = Infinity, head = 0;
      for (let q = fr[2 * (j - 1)]; q < fr[2 * j - 1]; q++) low = Math.min(low, sal[q * H + s]);
      const a = fr[2 * j], z = Math.max(a + 1, Math.ceil((fr[2 * j] + fr[2 * j + 1]) / 2));
      for (let q = a; q < z; q++) head = Math.max(head, sal[q * H + s]);
      return head > v.again * low && head > 0.3 * ref;
    };
    // la mélodie laisse à la basse sa note (et l'octave au-dessus, son premier harmonique)
    if (under && under.length) {
      let k = 0;
      for (let i = 0; i < NS; i++) {
        const t = (edges[i] + edges[i + 1]) / 2;
        while (k < under.length && under[k].t1 < t) k++;
        const b = under[k];
        if (!b || b.t0 > t) continue;
        for (const m of [b.midi, b.midi + 12, b.midi + 24]) if (m >= v.lo && m <= v.hi) slot[i * H + m - v.lo] *= 0.25;
      }
    }
    const maxes = new Float64Array(NS);
    for (let i = 0; i < NS; i++) for (let s = 0; s < H; s++) maxes[i] = Math.max(maxes[i], slot[i * H + s]);
    const ref = Float64Array.from(maxes).sort()[Math.floor(NS * 0.85)] || 1;
    // préférences : notes de l'accord pour la basse, de la gamme pour la mélodie
    const scale = new Set((r.key && r.key.mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((d) => pc(d + ((r.key && r.key.pc) || 0))));
    const em = new Float32Array(NS * (H + 1));
    for (let i = 0; i < NS; i++) {
      const c = kind === 'bass' ? chordAt(r.bars || [], (edges[i] + edges[i + 1]) / 2) : null;
      const tones = c ? [c.root, pc(c.root + (c.minor ? 3 : 4)), pc(c.root + 7)] : [];
      for (let s = 0; s < H; s++) {
        const p = pc(v.lo + s);
        const w = slot[i * H + s];
        let b = 0;
        if (c) b = p === (c.bass ?? c.root) ? 0.14 : tones.includes(p) ? 0.06 : 0;
        else if (kind === 'melody') b = scale.has(p) ? 0.04 : 0;
        // moitié par rapport à la plus forte hauteur de la double croche, moitié par rapport à toute la chanson
        em[i * (H + 1) + s] = 0.5 * (w / (maxes[i] || 1)) + 0.5 * Math.min(1.5, w / ref) + (maxes[i] > ref * 0.1 ? b : 0);
      }
      em[i * (H + 1) + H] = v.rest + (maxes[i] < ref * 0.15 ? 1 : 0);
    }
    const p = path(NS, H, (i, s) => em[i * (H + 1) + s], v.jump, v.step);
    // notes : doubles croches de même hauteur, coupées quand la note est rejouée (son poids remonte nettement)
    const notes = [];
    for (let i = 0; i < NS; ) {
      const s = p[i];
      if (s < 0) {
        i++;
        continue;
      }
      let j = i + 1;
      while (j < NS && p[j] === s && !again(j, s)) j++;
      // la note s'éteint (fin de la note, reste de réverbération) : coupée quand son poids tombe sous v.off de son début
      const top = Math.max(slot[i * H + s], i + 1 < j ? slot[(i + 1) * H + s] : 0);
      let end = i + 1;
      while (end < j && slot[end * H + s] >= v.off * top) end++;
      let sum = 0, rival = 0;
      for (let q = i; q < end; q++) {
        sum += slot[q * H + s];
        let o = 0;
        // la hauteur concurrente la plus forte, hors octaves de la note (c'est la même note pour l'oreille)
        for (let t = 0; t < H; t++) if (t !== s && (t - s) % 12) o = Math.max(o, slot[q * H + t]);
        rival += o;
      }
      const w = sum / (end - i) / ref;
      notes.push({
        t0: edges[i],
        t1: edges[end],
        midi: v.lo + s,
        vel: Math.round(Math.min(0.95, Math.max(0.45, 0.4 + 0.45 * Math.min(1, w))) * 100) / 100,
        doubt: w < 0.35 || rival / Math.max(1e-9, sum) > 0.9,
      });
      i = j;
    }
    return notes;
  }

  const STEPS = [
    { id: 'basse', label: 'Notes de la basse' },
    { id: 'melodie', label: 'Notes de la mélodie' },
  ];
  /** Les deux voix ; onStep(id, fraction), stop() → true interrompt (erreur « annulé »). */
  async function find(x, sr, r, { onStep = () => {}, stop = () => false } = {}) {
    let last = 0;
    const tick = (id) => async (f) => {
      if (stop()) throw new Error('annulé');
      onStep(id, f);
      const now = Date.now();
      if (now - last > 30) {
        last = now;
        await pause();
      }
    };
    // la basse d'abord : la mélodie lui laisse ses notes
    await tick('basse')(0);
    const bass = await voice(x, sr, r, 'bass', tick('basse'));
    await tick('melodie')(0);
    const melody = await voice(x, sr, r, 'melody', tick('melodie'), bass);
    onStep('melodie', 1);
    return { melody, bass };
  }

  /** Position (en pas de double croche, 16 par mesure) d'un instant, d'après les mesures trouvées. */
  function stepAt(bars, t, a) {
    let i = a;
    while (i + 1 < bars.length && bars[i + 1].t0 <= t) i++;
    const b = bars[i];
    return (i - a) * 16 + ((t - b.t0) / (b.t1 - b.t0)) * 16;
  }
  /**
   * Notes des mesures [a, z) en pas depuis la mesure a : une note par pas au plus (la mélodie est à une voix),
   * coupée à la note suivante et à la fin du passage.
   */
  function toSteps(notes, bars, a, z) {
    if (!bars[a] || z <= a) return [];
    const T0 = bars[a].t0, T1 = bars[Math.min(z, bars.length) - 1].t1;
    const total = (Math.min(z, bars.length) - a) * 16;
    const out = [];
    notes
      .filter((n) => n.t1 > T0 && n.t0 < T1)
      .forEach((n) => {
        const st = Math.max(0, Math.round(stepAt(bars, Math.max(T0, n.t0), a)));
        const en = Math.min(total, Math.round(stepAt(bars, Math.min(T1 - 1e-6, n.t1), a)));
        if (st >= total) return;
        const len = Math.max(1, en - st);
        const prev = out[out.length - 1];
        if (prev && prev.step === st) {
          // deux notes sur le même pas : la plus longue reste
          if (len > prev.len) Object.assign(prev, { len, midi: n.midi, vel: n.vel, doubt: n.doubt });
          return;
        }
        if (prev && prev.step + prev.len > st) prev.len = Math.max(1, st - prev.step);
        out.push({ step: st, len: Math.min(len, total - st), midi: n.midi, vel: n.vel, doubt: !!n.doubt });
      });
    return out;
  }

  /**
   * Ajoute les notes au formulaire de reprise (SS.audioChords.coverOf) : chaque partie reçoit mel et bass
   * ([{ step, len, midi, vel }], depuis le premier passage de la partie) ; keep = { mel, bass } : ce qu'on garde.
   */
  function cover(cv, r, keep = { mel: true, bass: true }) {
    if (!r.notes) return cv;
    const strip = (ev) => ev.map(({ step, len, midi, vel }) => ({ step, len, midi, vel }));
    return {
      ...cv,
      keep: { mel: !!keep.mel, bass: !!keep.bass },
      parts: cv.parts.map((p, i) => {
        const occ = passages(r, i);
        return occ.length ? { ...p, mel: strip(best(r.notes.melody, r.bars, occ)), bass: strip(best(r.notes.bass, r.bars, occ)) } : p;
      }),
    };
  }
  /** Passages d'une partie dans la chanson : [début, fin) en mesures, de la longueur de la partie (r.labels, r.parts). */
  function passages(r, i) {
    const pt = r.parts[i];
    if (!pt || !pt.bars) return [];
    const n = pt.bars[1] - pt.bars[0];
    const out = [];
    const L = r.labels || [];
    for (let b = 0; b < L.length; ) {
      if (L[b] !== i) {
        b++;
        continue;
      }
      let e = b;
      while (e < L.length && L[e] === i) e++;
      for (let a = b; a + n <= e; a += n) out.push([a, a + n]);
      b = e;
    }
    return out.length ? out : [pt.bars];
  }
  /** Le passage le mieux entendu : le plus de notes sûres (la partie jouée par-dessus une intro calme compte moins). */
  function best(list, bars, occ) {
    let top = null, score = -1;
    occ.forEach(([a, z]) => {
      const ev = toSteps(list, bars, a, z);
      const sc = ev.reduce((s, e) => s + (e.doubt ? 0.3 : 1) * Math.min(4, e.len), 0);
      if (sc > score + 1e-9) [top, score] = [ev, sc];
    });
    return top || [];
  }

  return { VOICES, STEPS, salience, chordAt, path, voice, find, toSteps, cover };
})();
