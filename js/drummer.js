/*
 * Batteur virtuel (maquette « musiciens virtuels » validée le 2026-12-08) : un personnage (nom, style, kit enregistré,
 * habitudes) que l'on place, scène par scène, sur un pavé simple ↔ complexe (x, 0..1) / doux ↔ fort (y, 0..1).
 * Le batteur choisit lui-même un motif de js/drum-patterns.js dans ses styles, puis le joue à sa façon : charleston plus
 * ou moins serré, notes fantômes, grosse caisse qui relance, nuances, charleston ouvert, percussions, fills et crash.
 *
 * Le résultat est une partie de batterie ordinaire de l'Assistant (grille edits de 2 mesures, fill, fillType, crash :
 * format décrit dans js/bandsong.js), avec player = { x, y } pour la retrouver. Rien d'autre à lire au moteur.
 *
 *   DRUMMERS                   les batteurs : { id, name, style, kit, libs, only?, avoid?, ghost, push, fills, perc, look }
 *   byId(id)                   un batteur (le premier par défaut)
 *   forStyle(styleId)          le batteur conseillé pour un style de l'Assistant
 *   follow(kind)               position conseillée { x, y } d'après le type de scène (« ✦ Suivre la chanson »)
 *   candidates(d, lib, meter)  motifs que ce batteur joue (bibliothèque SS.DRUM_PATTERNS, ou motifs de la mesure)
 *   play(o)                    la partie de la scène (voir plus bas)
 *   describe(x, y)             { c, f, how } : « simple », « doux », ce qu'il joue
 *
 * Fonctions pures, sans DOM : tests/drummer.test.js. Interface : js/banddrummer.js (étape Batterie de l'Assistant).
 */
window.SS = window.SS || {};

SS.drummer = (() => {
  /* look : couleurs du visage (variables de css/palette.css) ; fond, peau, cheveux, coupe (0 court, 1 long, 2 chignon, 3 bonnet) */
  const DRUMMERS = [
    { id: 'leo', name: 'Léo', style: 'Pop rock', kit: 'livePop', libs: ['pop', 'soul'], avoid: ['punk', 'shuffle'], ghost: 0.4, push: 0, fills: ['roll', 'toms'], perc: 'tb', look: ['pink', 'orange-soft', 'amber-deep', 0] },
    { id: 'margaux', name: 'Margaux', style: 'Rock qui cogne', kit: 'liveRock', libs: ['pop'], ghost: 0.15, push: 0.15, fills: ['toms', 'toms'], perc: 'tb', look: ['red', 'orange-soft', 'red-deep', 1] },
    { id: 'jules', name: 'Jules', style: 'Funk serré', kit: 'liveTama', libs: ['funk', 'soul'], ghost: 0.85, push: 0.05, fills: ['roll', 'roll'], perc: 'tb', look: ['amber', 'orange-deep', 'bg-deep', 3] },
    { id: 'ines', name: 'Inès', style: 'Ballade feutrée', kit: 'liveRods', libs: ['soul', 'pop'], avoid: ['punk', 'disco-rock', 'rock-doubles', 'hymne'], ghost: 0.5, push: -0.15, fills: ['open', 'roll'], perc: 'sh', look: ['blue-soft', 'amber-soft', 'amber-deep', 1] },
    { id: 'bastien', name: 'Bastien', style: 'Reggae one drop', kit: 'liveReggae', libs: ['latin'], only: ['one-drop', 'one-drop-ghost', 'rocksteady', 'steppers', 'rockers', 'ska', 'nyabinghi', 'dancehall'], ghost: 0.5, push: 0, fills: ['roll', 'toms'], perc: 'perc', look: ['green', 'orange-deep', 'bg-deep', 3] },
    { id: 'camille', name: 'Camille', style: 'Cajón et percussions', kit: 'liveCajon', libs: ['latin', 'pop'], ghost: 0.45, push: -0.05, fills: ['roll', 'toms'], perc: 'sh', look: ['orange', 'orange-soft', 'yellow-soft', 2] },
    { id: 'sami', name: 'Sami', style: 'Hip-hop posé', kit: 'AkaiMPC60', libs: ['hiphop'], ghost: 0.3, push: -0.05, fills: ['cut', 'kick'], perc: 'sh', look: ['violet', 'amber-deep', 'bg-deep', 3] },
    { id: 'nora', name: 'Nora', style: 'Électro', kit: 'RolandTR909', libs: ['edm', 'techno', 'synthwave'], ghost: 0.1, push: 0.05, fills: ['clap4', 'kick'], perc: 'sh', look: ['cyan', 'orange-soft', 'violet-deep', 0] },
  ];
  const byId = (id) => DRUMMERS.find((d) => d.id === id) || DRUMMERS[0];
  /** Batteur conseillé pour un style de l'Assistant (sinon Léo). */
  const STYLE_DRUMMER = { pop: 'leo', rock: 'margaux', funk: 'jules', soul: 'jules', disco: 'jules', ballad: 'ines', ambient: 'ines', reggae: 'bastien', latin: 'camille', salsa: 'camille', hiphop: 'sami', lofi: 'sami', edm: 'nora', techno: 'nora', synthwave: 'nora', frenchtouch: 'nora', zero: 'leo' };
  const forStyle = (styleId) => byId(STYLE_DRUMMER[styleId] || 'leo');

  /** Position conseillée d'après le type de scène : intro douce, couplet moyen, refrain fort, pont plus simple. */
  /** @type {[RegExp, number, number][]} */
  const FOLLOW = [
    [/^intro/, 0.2, 0.25],
    [/^(verse|couplet)/, 0.4, 0.45],
    [/^pre/, 0.5, 0.6],
    [/^(chorus|refrain)/, 0.6, 0.8],
    [/^(drop|peak)/, 0.75, 0.95],
    [/^bridge/, 0.3, 0.4],
    [/^break/, 0.15, 0.2],
    [/^outro/, 0.25, 0.3],
  ];
  function follow(kind) {
    const f = FOLLOW.find(([re]) => re.test(String(kind || '')));
    return f ? { x: f[1], y: f[2] } : { x: 0.45, y: 0.5 };
  }

  const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(+v) ? +v : 0.5));
  const hits = (s) => /[xo.r]/.test(s || '');
  /** Motifs que ce batteur joue : ceux de la mesure (3/4, 5/4, 6/8, 12/8), sinon ceux de ses styles. */
  function candidates(d, lib = SS.DRUM_PATTERNS || {}, meter = null) {
    if (meter && meter.length) return meter.slice();
    let list = d.libs.flatMap((st) => (lib[st] || []).map((p) => ({ ...p, st })));
    if (d.only) list = list.filter((p) => d.only.includes(p.id));
    if (d.avoid) list = list.filter((p) => !d.avoid.includes(p.id));
    // un jeu de batteur : une caisse claire (ou clap, rimshot) et un charleston ou une ride qui tiennent le temps
    return list.filter((p) => (hits(p.lanes.S) || hits(p.lanes.C) || hits(p.lanes.R)) && (hits(p.lanes.H) || hits(p.lanes.O)));
  }
  /** Complexité d'un motif (avant classement) : grosse caisse à contretemps, caisse claire hors des temps, densité du charleston, pièces en plus. */
  function busy(p, spb) {
    const L = p.lanes;
    const beat = spb === 16 || spb === 20 ? 4 : spb / 4;
    let c = 0;
    [...(L.K || '')].forEach((ch, s) => hits(ch) && (c += s % beat ? 1.5 : 0.5));
    [...(L.S || '')].forEach((ch, s) => hits(ch) && (c += s % (beat * 2) ? 1 : 0.3));
    c += ([...(L.H || '')].filter(hits).length / spb) * 5;
    ['R', 'T', 'P'].forEach((k) => hits(L[k]) && (c += 1));
    return c;
  }
  /** Le motif qui correspond le mieux au point du pavé (complexité classée parmi ses motifs, nuance du motif). */
  function pick(list, x, y, spb) {
    if (!list.length) return null;
    const sorted = list.map((p) => ({ p, b: busy(p, spb) })).sort((a, b) => a.b - b.b);
    /** @type {{ p: any, score: number } | null} */
    let best = null;
    sorted.forEach(({ p }, i) => {
      const rc = sorted.length > 1 ? i / (sorted.length - 1) : 0.5;
      const re = ((p.energy || 2) - 1) / 2;
      const score = (rc - x) ** 2 + 0.8 * (re - y) ** 2;
      if (!best || score < best.score - 1e-9) best = { p, score };
    });
    return best ? best.p : null;
  }

  /* nuances : un cran plus doux, un cran plus fort (les notes fantômes « . » restent légères) */
  const SOFT = { x: 'o', o: '.', '.': '.', r: 'o' };
  const HARD = { o: 'x', r: 'r' };
  const soft = (s) => [...s].map((c) => SOFT[c] || c).join('');
  const hard = (s) => [...s].map((c) => HARD[c] || c).join('');
  const pad = (s, n) => String(s || '').padEnd(n, '-').slice(0, n);
  const setAt = (s, i, c) => (i < 0 || i >= s.length ? s : s.slice(0, i) + c + s.slice(i + 1));
  function rng(seed) {
    let t = 0;
    for (const ch of String(seed)) t = (Math.imul(t, 31) + ch.charCodeAt(0)) | 0;
    return () => {
      t = (t + 0x6d2b79f5) | 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * La partie d'une scène. o = { drummer (id), x, y, fills (0..1), perc (bool), kit: [{ key, snd }] (lignes du kit du batteur,
   * clé de la grille et son), spb (pas par mesure), lib (SS.DRUM_PATTERNS), meter (motifs de la mesure, ou null), seed }.
   * Rend { player: { x, y }, edits: { bars: 2, <clé>: texte }, fill, fillType, crash, base } (base : nom du motif de départ).
   */
  function play(o) {
    const d = byId(o.drummer);
    const x = clamp01(o.x);
    const y = clamp01(Math.max(0, Math.min(1, clamp01(o.y) + d.push)));
    const spb = o.spb || 16;
    const n = spb * 2;
    const beat = spb === 16 || spb === 20 ? 4 : spb / 4;
    const r = rng(`${d.id}/${o.seed || ''}/${Math.round(x * 20)}/${Math.round(y * 20)}`);
    const base = pick(candidates(d, o.lib, o.meter), x, y, spb);
    const L = (base && base.lanes) || {};
    const one = (k) => pad(L[k], spb);
    let K = one('K');
    let S = hits(L.S) ? one('S') : '';
    let C = one('C');
    let H = one('H');
    let O = one('O');
    const R = one('R');
    const T = one('T');
    let P = one('P');
    // kit sans clap (ou sans rimshot) : la caisse claire joue le temps fort du motif
    const has = new Set((o.kit || []).map((k) => (['K', 'S', 'C', 'H', 'O'].includes(k.key) ? k.key : String(k.snd || k.key).split('@')[0])));
    if (o.kit && !hits(S) && hits(C) && !has.has('C')) S = C;
    if (o.kit && !hits(S) && hits(R) && !has.has('rim')) S = soft(R);
    const onBeat = (s) => s % beat === 0;
    const back = (s) => (spb === 20 ? s % 20 === 8 || s % 20 === 16 : s % (beat * 2) === beat); // temps 2 et 4 (3 et 5 en 5/4)
    // charleston : en croches quand c'est simple, en doubles croches quand c'est chargé
    if (spb === 16 && hits(H)) {
      const dense = [...H].filter(hits).length;
      if (x < 0.3 && dense > 8) H = [...H].map((c, s) => (s % 2 ? '-' : c)).join('');
      if (x > 0.68 && dense <= 8) H = [...H].map((c, s) => (s % 2 && c === '-' ? '.' : c)).join('');
    }
    // notes fantômes de caisse claire (le batteur en fait plus ou moins selon son style)
    if (S) {
      const want = Math.round(x * x * 4 * (0.35 + d.ghost));
      const spots = Array.from({ length: spb }, (_, s) => s).filter((s) => !onBeat(s) && S[s] === '-' && S[s - 1] !== 'x' && S[(s + 1) % spb] !== 'x');
      for (let i = 0; i < want && spots.length; i++) S = setAt(S, spots.splice(Math.floor(r() * spots.length), 1)[0], '.');
    }
    // grosse caisse qui relance quand c'est complexe
    if (hits(K) && x > 0.62) {
      const spots = Array.from({ length: spb }, (_, s) => s).filter((s) => !onBeat(s) && s % 2 === 0 && K[s] === '-' && !back(s) && S[s] !== 'x');
      if (spots.length) K = setAt(K, spots[Math.floor(r() * spots.length)], 'o');
    }
    // nuances : doux = un cran plus léger (sauf la grosse caisse sur les temps), fort = caisse claire et grosse caisse appuyées
    if (y < 0.35) {
      H = soft(H);
      O = soft(O);
      S = soft(S);
      if (y < 0.18) K = [...K].map((c, s) => (onBeat(s) ? c : SOFT[c] || c)).join('');
      C = soft(C);
    } else if (y > 0.7) {
      K = hard(K);
      S = [...S].map((c, s) => (back(s) ? HARD[c] || c : c)).join('');
      C = hard(C);
    }
    // très doux : pas de charleston ouvert ; fort : charleston ouvert en fin de mesure
    if (y < 0.15) O = '-'.repeat(spb);
    else if (y > 0.72 && !hits(O) && hits(H) && spb === 16) O = setAt(O, 14, 'o');
    // percussions : tambourin sur 2 et 4, shaker en croches, congas en rebonds
    if (o.perc && !hits(P)) {
      const PERC = { tb: (s) => (back(s) ? 'x' : x > 0.6 && s % 2 === 0 && !onBeat(s) ? '.' : '-'), sh: (s) => (s % 2 === 0 ? (onBeat(s) ? 'o' : '.') : x > 0.55 ? '.' : '-'), perc: (s) => ((s % beat === 3 || s % (beat * 2) === beat + 2) ? 'o' : '-') };
      P = Array.from({ length: spb }, (_, s) => (PERC[d.perc] || PERC.sh)(s)).join('');
      if (y < 0.35) P = soft(P);
    }
    // 2e mesure : une petite variation (grosse caisse ou charleston) dès que le jeu n'est plus tout simple
    const two = (s, vary) => s + (vary ? vary(s) : s);
    const varyK = (s) => {
      if (x < 0.35 || !hits(s) || spb !== 16) return s;
      const free = [14, 10, 7].find((i) => s[i] === '-');
      return free != null ? setAt(s, free, x > 0.7 ? 'o' : '.') : s;
    };
    const varyH = (s) => (x > 0.5 && spb === 16 && hits(s) && y > 0.4 ? setAt(s, 14, '-') : s);
    const varyO = (s) => (x > 0.5 && spb === 16 && hits(H) && y > 0.4 ? setAt(s, 14, 'o') : s);
    const lanes = { K: two(K, varyK), S: two(S || '-'.repeat(spb)), C: two(C), H: two(H, varyH), O: two(O, O === '-'.repeat(spb) && y < 0.15 ? null : varyO), R: two(R), T: two(T), P: two(P) };
    // la grille de l'Assistant : une ligne par pièce du kit (les autres pièces ne jouent rien, les toms jouent les fills)
    const edits = { bars: 2 };
    const PERC_SND = ['sh', 'tb', 'perc', 'cb', 'misc'];
    let percDone = false;
    (o.kit || []).forEach(({ key, snd }) => {
      const s0 = String(snd || key).split('@')[0];
      let str = '';
      if (['K', 'S', 'C', 'H', 'O'].includes(key)) str = lanes[key];
      else if (s0 === 'rim') str = lanes.R;
      else if (s0 === 'rd') str = lanes.O; // la ride joue la ligne O du motif (charleston ouvert ou ride), comme sans batteur
      else if (PERC_SND.includes(s0) && !percDone && hits(lanes.P)) ((str = lanes.P), (percDone = true));
      else if (['ht', 'mt', 'lt'].includes(s0) && hits(L.T)) {
        const ti = { ht: 0, mt: 1, lt: 2 }[s0];
        str = [...lanes.T].map((c, i) => ((i % spb) * (16 / spb) < 6 ? 0 : (i % spb) * (16 / spb) < 11 ? 1 : 2) === ti ? c : '-').join('');
      }
      edits[key] = pad(str, n); // texte de 2 mesures (vide : la pièce se tait, ou ne joue que les fills)
    });
    // fills : rares → jamais, puis fin de scène, une fois sur 8, une fois sur 4 ; le roulement est plus riche quand c'est complexe
    const f = clamp01(o.fills ?? 0.4);
    const fill = f < 0.12 ? 'off' : f < 0.45 ? 'end' : f < 0.75 ? '8' : '4';
    const fillType = x < 0.4 ? d.fills[0] : d.fills[1];
    return { player: { x: Math.round(x * 100) / 100, y: Math.round(clamp01(o.y) * 100) / 100 }, edits, fill, fillType, crash: y > 0.6 || undefined, base: base ? base.name : null };
  }

  function describe(x0, y0) {
    const x = clamp01(x0);
    const y = clamp01(y0);
    const c = x < 0.25 ? 'très simple' : x < 0.5 ? 'simple' : x < 0.75 ? 'riche' : 'très chargé';
    const f = y < 0.25 ? 'très doux' : y < 0.5 ? 'doux' : y < 0.75 ? 'appuyé' : 'à fond';
    const how = x < 0.3 ? 'croches au charleston' : x < 0.65 ? 'quelques notes fantômes' : 'doubles croches, relances, fantômes';
    return { c, f, how };
  }

  return { DRUMMERS, byId, forStyle, follow, candidates, busy, pick, play, describe };
})();
