/*
 * Jeu des musiciens (humanisation, maquette validée le 2026-12-06) : chaque musicien garde ses notes mais les joue
 * comme un musicien. Rien n'est écrit dans les notes : le jeu s'ajoute à la lecture, au rendu et à l'export MIDI.
 *
 * Par piste : track.nudge (Placement, ms, + = derrière le temps, déjà réglable au mixeur) et track.feel = { s, n }
 * (Souplesse et Nuances, 0..100). Toutes les pistes d'un musicien partagent les mêmes réglages (la batterie = un
 * musicien). project.groove.feel : le jeu choisi (FEELS, ou 'perso').
 *
 *   FEELS                       jeux tout prêts : { id, name, sub, v: { drums, bass, other: [placement, souplesse, nuances] } }
 *   feelForStyle(style)         le jeu par défaut d'un style de l'Assistant
 *   groupOf(t) / roleOf(t)      musicien d'une piste (clé de regroupement) et son rôle (drums, bass, other)
 *   groups(p)                   les musiciens du projet : [{ key, name, role, tracks, v: [p, s, n] }]
 *   setGroup(p, key, v)         règle un musicien ; applyFeel(p, id, play) : un jeu pour tous (+ réglages perso par clé)
 *   play(p, t, pos, pass, k)    { dt (s, sans le placement), vk (multiplicateur de force) } d'une note
 *   earliest(p)                 avance maximale (s) d'une note sur la grille (début du rendu)
 *
 * Hasard « à graine » : les mêmes écarts à chaque écoute et dans l'export. Souplesse = dérive lente (le musicien pousse
 * puis se retient pendant quelques temps) + petit grain, le premier temps de la mesure reste serré. Nuances = temps forts
 * appuyés, contretemps plus légers, charleston main droite / main gauche, petite variation de frappe.
 *
 * Fonctions pures, sans DOM : tests/humanize.test.js. La fenêtre est dans js/playfeel.js ; le moteur l'appelle dans
 * js/audio.js (lecture et rendu), js/midi.js (export).
 */
window.SS = window.SS || {};

SS.humanize = (() => {
  const FEELS = [
    { id: 'machine', name: 'Machine', sub: 'tout pile, même force', v: { drums: [0, 0, 0], bass: [0, 0, 0], other: [0, 0, 0] } },
    { id: 'studio', name: 'Studio serré', sub: 'propre, mais vivant', v: { drums: [0, 15, 40], bass: [2, 12, 30], other: [0, 15, 35] } },
    { id: 'live', name: 'Groupe live', sub: 'ça respire, ça bouge', v: { drums: [0, 40, 65], bass: [4, 35, 50], other: [-3, 40, 55] } },
    { id: 'pose', name: 'Posé', sub: 'soul, hip-hop : en arrière', v: { drums: [12, 30, 60], bass: [9, 30, 45], other: [6, 35, 50] } },
    { id: 'presse', name: 'Pressé', sub: 'rock, punk : en avant', v: { drums: [-8, 35, 75], bass: [-6, 30, 55], other: [-4, 30, 50] } },
  ];
  const FEEL_IDS = FEELS.map((f) => f.id).concat('perso');
  const P_MAX = 30; // placement : comme le réglage du mixeur (track.nudge)
  const DRIFT_MS = 9; // dérive lente, à 100 % de souplesse
  const GRAIN_MS = 4; // petit écart note à note

  /** Jeu par défaut selon le style de l'Assistant (électro : serré ; soul, hip-hop, reggae : posé ; rock : pressé). */
  function feelForStyle(style) {
    const s = String(style || '').toLowerCase();
    if (/synth|edm|techno|dnb|house|trance|electro|french|ambient/.test(s)) return 'studio';
    if (/soul|hip|rnb|reggae|jazz|gospel/.test(s)) return 'pose';
    if (/rock|punk|metal|grunge/.test(s)) return 'presse';
    return 'live';
  }

  const bandKey = (t) => (t && t.band && typeof t.band.key === 'string' ? t.band.key : '');
  const drumEl = (t) => {
    const [r, el] = bandKey(t).split(':');
    if (r === 'drums' && el) return el;
    const n = String((t && t.name) || '').toLowerCase();
    if (/kick|grosse|\bbd\b/.test(n)) return 'bd';
    if (/hat|charl|\bhh\b/.test(n)) return 'hh';
    return '';
  };
  const isKick = (t) => drumEl(t) === 'bd';
  const isHat = (t) => ['hh', 'oh'].includes(drumEl(t));

  /** Clé du musicien d'une piste : toute la batterie ensemble, sinon le musicien de l'Assistant, sinon la piste. */
  function groupOf(t) {
    if (t.type === 'drum') return 'drums';
    if (t.band && t.band.col != null) return 'col:' + t.band.col;
    return 'trk:' + t.id;
  }
  function roleOf(t) {
    if (t.type === 'drum') return 'drums';
    const r = bandKey(t).split(':')[0];
    if (r === 'bass' || /bass|basse/i.test(String(t.name || '')) || t.family === 'bass') return 'bass';
    return 'other';
  }
  /** Pistes qui ne jouent pas de notes à la grille (modules Ambient, boucles audio) : pas de jeu. */
  const playable = (t) => !(SS.isAmbient && SS.isAmbient(t)) && !(SS.isSampler && SS.isSampler(t) && SS.sampler && SS.sampler.modeOf(t) === 'boucle');

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /** Réglages [placement, souplesse, nuances] d'une piste (la grosse caisse : celle d'une autre piste de la batterie). */
  const valsOf = (t) => [t.nudge || 0, (t.feel && t.feel.s) || 0, (t.feel && t.feel.n) || 0];

  function groups(p) {
    const out = new Map();
    (p.tracks || []).forEach((t) => {
      if (!playable(t)) return;
      const key = groupOf(t);
      if (!out.has(key)) out.set(key, { key, name: key === 'drums' ? 'Batterie' : t.name, role: roleOf(t), tracks: [] });
      out.get(key).tracks.push(t);
    });
    return [...out.values()].map((g) => {
      const ref = g.tracks.find((t) => !isKick(t)) || g.tracks[0];
      const v = valsOf(ref);
      if (isKick(ref)) v[0] *= 2;
      return { ...g, v };
    });
  }

  /** Écrit les réglages d'une piste : la grosse caisse reste à mi-chemin du temps (elle tient le groupe). */
  /** @param {any} t @param {number[]} v */
  function setTrack(t, v) {
    let [pl, s, n] = v;
    const nudge = Math.round(clamp(isKick(t) ? pl / 2 : pl, -P_MAX, P_MAX));
    if (nudge) t.nudge = nudge;
    else delete t.nudge;
    s = Math.round(clamp(+s || 0, 0, 100));
    n = Math.round(clamp(+n || 0, 0, 100));
    if (s || n) t.feel = { s, n };
    else delete t.feel;
  }
  function setGroup(p, key, v) {
    (p.tracks || []).forEach((t) => playable(t) && groupOf(t) === key && setTrack(t, v));
    p.groove = { ...(p.groove || { res: 0, swing: 0.5 }), feel: 'perso', human: 0 };
  }
  /** Un jeu tout prêt pour tous les musiciens ; play : réglages perso par clé de musicien (ils l'emportent). */
  function applyFeel(p, id, play) {
    const f = FEELS.find((x) => x.id === id) || null;
    (p.tracks || []).forEach((t) => {
      if (!playable(t)) return;
      const own = play && play[groupOf(t)];
      if (Array.isArray(own)) setTrack(t, own);
      else if (f) setTrack(t, f.v[roleOf(t)]);
    });
    const perso = !f || (play && Object.keys(play).length);
    p.groove = { ...(p.groove || { res: 0, swing: 0.5 }), feel: perso ? 'perso' : f.id, human: 0 };
  }

  // hasard à graine : un nombre de 0 à 1 qui ne dépend que de ses arguments
  function rnd(a, b, c) {
    const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return x - Math.floor(x);
  }
  const hashCache = new Map();
  function hash(s) {
    let h = hashCache.get(s);
    if (h === undefined) {
      h = 7;
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
      hashCache.set(s, h);
    }
    return h;
  }
  const smooth = (g, pass, x) => {
    const i = Math.floor(x);
    const f = x - i;
    const a = rnd(g, pass, i) * 2 - 1;
    const b = rnd(g, pass, i + 1) * 2 - 1;
    return a + (b - a) * (1 - Math.cos(f * Math.PI)) * 0.5;
  };
  /** Place dans la mesure : 1 sur le premier temps, puis les temps (le milieu de la mesure plus fort), les croches, 0 ailleurs. */
  function metric(pos, spb, bar) {
    const s = ((Math.round(pos) % bar) + bar) % bar;
    if (s === 0) return 1;
    if (s % spb === 0) return s * 2 === bar ? 0.8 : 0.55;
    if (spb % 2 === 0 && s % (spb / 2) === 0) return 0.25;
    return 0;
  }

  /**
   * Jeu d'une note : pos = pas dans la scène (peut être fractionnaire), pass = passage (répétition, bloc), k = numéro
   * de la note dans le pas (accords). dt en secondes, sans le placement (track.nudge, déjà ajouté par le moteur).
   */
  function play(p, t, pos, pass, k) {
    if (SS.humanize.bypass || !t.feel) return null;
    const S = (t.feel.s || 0) / 100;
    const N = (t.feel.n || 0) / 100;
    if (!S && !N) return null;
    const spb = SS.stepsPerBeat ? SS.stepsPerBeat(p) : 4;
    const bar = SS.stepsPerBar ? SS.stepsPerBar(p) : 16;
    const g = hash(groupOf(t));
    const m = metric(pos, spb, bar);
    let dt = 0;
    if (S) {
      const drift = clamp(smooth(g, pass, pos / spb) * 0.7 + smooth(g + 17, pass, pos / bar) * 0.5, -1, 1);
      const grain = rnd(g + hash(t.id || ''), pass * 7 + (k || 0), pos) * 2 - 1;
      dt = ((drift * DRIFT_MS + grain * GRAIN_MS) * S * (m === 1 ? 0.4 : 1)) / 1000;
    }
    let vk = 1;
    if (N) {
      vk = 1 + N * 0.4 * (m - 0.35);
      if (isHat(t) && m < 0.55) vk *= 1 - 0.2 * N; // charleston : main gauche plus légère
      vk *= 1 + (rnd(g + 3, pass * 7 + (k || 0), pos) * 2 - 1) * 0.12 * N;
    }
    return { dt, vk };
  }

  /** Avance maximale d'une note sur la grille (s) : placement en avance + souplesse + ancienne humanisation. */
  function earliest(p) {
    let ms = ((p.groove && p.groove.human) || 0) * 15;
    (p.tracks || []).forEach((t) => {
      const s = (t.feel && t.feel.s) || 0;
      ms = Math.max(ms, Math.max(0, -(t.nudge || 0)) + ((DRIFT_MS + GRAIN_MS) * s) / 100);
    });
    return ms / 1000;
  }

  /** Nettoyage (SS.normalizeProject) : track.feel = { s, n } entiers de 0 à 100. */
  function cleanFeel(f) {
    if (!f || typeof f !== 'object') return null;
    const s = Math.round(clamp(Number(f.s) || 0, 0, 100));
    const n = Math.round(clamp(Number(f.n) || 0, 0, 100));
    return s || n ? { s, n } : null;
  }

  return { FEELS, FEEL_IDS, P_MAX, feelForStyle, groupOf, roleOf, groups, setGroup, applyFeel, play, earliest, metric, cleanFeel, bypass: false };
})();
