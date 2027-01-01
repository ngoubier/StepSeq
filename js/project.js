/*
 * Modèle de projet + enregistrement / ouverture de fichiers.
 *
 * Format de fichier (.stepseq.json) :
 * {
 *   format: "stepseq", version: 3,   // 2 : octave des instruments VCSL corrigée (SS.migrateOctaves) ; 3 : bruit mélangé au VCO (SS.migrateNoise)
 *   title, tempo, timeSig: [num, den], bars,
 *   groove: { res: 0|16|8, swing: 0.5..0.75, human: 0..1, feel? },  (feel : jeu des musiciens, js/humanize.js)
 *   (tonalité et émotion : propres à chaque scène, voir project.scenes plus bas ; les anciens fichiers
 *    avec key / emotion au niveau du projet sont convertis à l'ouverture)
 *   master: { volume, mix },   // console : tranche Master (voir SS.MASTER_DEFAULTS)
 *   tracks: [   // chaque piste peut avoir mix: { pan, eq, comp, lim } (console de mixage), length (longueur de sa boucle, en pas ; absente = celle du projet)
 *               // et fx: { chorus, chorusRate, chorusDepth, delay, delayTime,
 *               //   delayFeedback, room, roomSize, roomLp } (effets, voir SS.FX_DEFAULTS)
 *     { id, type: "drum", name, color, volume, mute, solo,
 *       source: "tdm"|"dirt"|"vcsl"|"mrid",                // bibliothèque
 *       sound: "bd", machine: "RolandTR808",              // si source = tdm
 *       bank: "jazz",                                     // sinon : banque de la bibliothèque
 *       variant: 0,
 *       steps: [0..1, ...],                          // vélocité, 0 = éteint
 *       rat?: { pas: 2..4 },                          // ratchet : le pas est rejoué 2 à 4 fois dans sa durée
 *       cond?: { pas: "p50"|"1:4"|"first"|… } }       // condition de déclenchement (SS.TRIG_CONDS)
 *     { id, type: "instrument", name, color, volume, mute, solo,
 *       family, instrument, sfv (variante soundfont ou échantillon Dirt-Samples),
 *       arpOn?: true (les notes passent par l'arpégiateur), follow?: { play, notes, oct, voicing, near, tie }
 *       (la piste joue la piste Accords de la scène, voir js/chords.js) — remplacent l'ancienne catégorie mono/arp/chord,
 *       chord: "min", arp: { mode, rate, octaves, gate, motion, evolve, seed, rhythm, lanes, … } (ARP ONE, voir js/arp.js), octave,
 *       sd: { wave, voices, detune, pw, sub, subOct, subWave, osc, osc2, osc2Wave, osc2Oct, osc2Tune, osc2Pw, fm, fmEnv,
 *             sync, syncEnv, noise, noiseColor, filter, ftype, fdrive, cutoff, q, env,  // sound design (optionnel,
 *             attack, decay, sustain, release, glide, glideMode,       //  sinon preset de l'instrument)
 *             pan, drive, gain, lfo1Dest, lfo1Shape, lfo1Rate, lfo1Hz, lfo1Mode, lfo1Amt, lfo1Fade, lfo2… }
 *       events: [{ step, len, notes: [midi...], vel, shift?, rat?, cond?, acc?, lyric? }] }  // acc : note accentuée   // shift : micro-décalage, en fraction de pas (−0,5..0,5)
 *                                                    // rat : ratchet, la note est rejouée 2 à 4 fois dans son premier pas
 *                                                    // cond : condition de déclenchement (SS.TRIG_CONDS)
 *     toutes les pistes : auto?: { filter|res|volume|reverb|echo: { pas: valeur } }  // automation de la scène (SS.AUTO_PARAMS)
 *     piste « Synthé » : comme une piste instrument, avec family: "analog", instrument: "juno106",
 *       junoPatch: "A11" (patch chargé), juno: { lfoRate, dcoLfo, pwm, …, chorus } (réglages du panneau)
 *   ]
 * }
 */
window.SS = window.SS || {};

SS.FILE_EXT = '.stepseq.json';

SS.stepsPerBar = (p) => Math.round(p.timeSig[0] * (16 / p.timeSig[1]));
SS.stepsPerBeat = (p) => Math.max(1, Math.round(16 / p.timeSig[1]));
SS.totalSteps = (p) => SS.stepsPerBar(p) * p.bars;

/** Micro-décalage d'une note (ev.shift, fraction de pas, −0,5 = en avance d'un demi-pas) : borné, absent si nul. */
SS.SHIFT_MAX = 0.5;
/*
 * Accent (ev.acc) : la note est marquée — plus forte, filtre plus ouvert et plus résonant, effet qui s'accumule
 * sur des accents rapprochés (js/audio.js, SS.accentParams). Absent si la note n'est pas accentuée.
 */
SS.cleanAccent = (ev) => {
  if (ev.acc) ev.acc = true;
  else delete ev.acc;
  // accAmt : jusqu'où le filtre s'ouvre sur cette note (0..1), remplace le réglage « accent » du son (accents de basse de l'assistant)
  const a = Number(ev.accAmt);
  if (ev.acc && Number.isFinite(a)) ev.accAmt = Math.round(Math.max(0, Math.min(1, a)) * 100) / 100;
  else delete ev.accAmt;
  return ev;
};
/** Vélocité exportée (MIDI) d'une note accentuée. */
SS.accentVel = (vel) => Math.min(1, vel * 1.25 + 0.12);
/**
 * Réglages d'une note accentuée. `amount` : force de l'accent (0..1, réglage du sound design) ; `charge` : mémoire
 * des accents précédents (0..1, monte quand ils se suivent de près). Renvoie { p, vel } (copie).
 */
SS.accentParams = (p, vel, amount, charge = 0) => {
  const A = Math.max(0, Math.min(1, amount));
  if (!A) return { p, vel };
  const q = { ...p };
  const env0 = q.env || 0;
  q.env = env0 + A * (1.2 + 1.8 * charge); // ouverture du filtre (octaves), plus forte si les accents se suivent
  q.fattack = Math.min(q.fattack ?? 0.005, 0.004);
  q.fdecay = Math.min(q.fdecay ?? q.decay ?? 0.2, 0.16 + 0.2 * (1 - A));
  q.fsustain = env0 > 0 ? Math.min(q.fsustain ?? 0.5, 0.35) : 0; // le filtre retombe après le « coup »
  q.q = Math.min(30, (q.q || 0) + A * (4 + 6 * charge));
  q.gain = (q.gain ?? 1) * (1 + 0.35 * A);
  return { p: q, vel: Math.min(1, vel + 0.25 * A) };
};

/*
 * Quantize (préférence de l'utilisateur, activée par défaut) : les notes jouées au clavier et celles d'un fichier MIDI
 * importé arrivent alignées sur la grille, sans micro-décalage. Les notes posées à la souris le sont toujours.
 */
const QUANTIZE_KEY = 'stepseq.quantize';
let quantizePref = null;
SS.quantizeOn = () => {
  if (quantizePref === null) {
    try {
      quantizePref = globalThis.localStorage?.getItem(QUANTIZE_KEY) !== '0';
    } catch (e) {
      quantizePref = true;
    }
  }
  return quantizePref;
};
SS.setQuantize = (on) => {
  quantizePref = !!on;
  try {
    globalThis.localStorage?.setItem(QUANTIZE_KEY, on ? '1' : '0');
  } catch (e) {
    /* stockage indisponible */
  }
};
/** Aligne des notes sur leur pas (retire le micro-décalage) ; renvoie le nombre de notes qui étaient décalées. */
SS.quantizeEvents = (evs) => {
  let n = 0;
  evs.forEach((ev) => {
    if (ev && ev.shift) {
      delete ev.shift;
      n++;
    }
  });
  return n;
};

/** Syllabe chantée sur la note (ev.lyric, étape Paroles ou atelier Mélodie) : un texte court, absent sinon. */
SS.cleanLyric = (ev) => {
  if (typeof ev.lyric === 'string' && ev.lyric.trim()) ev.lyric = ev.lyric.slice(0, 40);
  else delete ev.lyric;
  return ev;
};

SS.cleanShift = (ev) => {
  const v = Math.round(Math.max(-SS.SHIFT_MAX, Math.min(SS.SHIFT_MAX, Number(ev.shift) || 0)) * 100) / 100;
  if (v) ev.shift = v;
  else delete ev.shift;
  return ev;
};

/*
 * Ratchet : la note (ev.rat) ou le pas de batterie (track.rat[pas]) est rejoué 2 à 4 fois, à intervalles égaux,
 * dans la durée d'un pas ; les répétitions sont un peu moins fortes. Absent = joué une fois.
 */
SS.RATCHET_MAX = 4;
const ratchetOf = (v) => Math.min(SS.RATCHET_MAX, Math.round(Number(v) || 1));
SS.cleanRatchet = (ev) => {
  const r = ratchetOf(ev.rat);
  if (r >= 2) ev.rat = r;
  else delete ev.rat;
  return ev;
};
/** Ratchets d'une piste de batterie : seulement sur des pas allumés de la piste ; `rat` absent s'il n'y en a aucun. */
SS.cleanDrumRatchets = (t) => {
  const out = {};
  if (t.rat && typeof t.rat === 'object') {
    for (const [k, v] of Object.entries(t.rat)) {
      const s = +k, r = ratchetOf(v);
      if (Number.isInteger(s) && s >= 0 && t.steps[s] > 0 && r >= 2) out[s] = r;
    }
  }
  if (Object.keys(out).length) t.rat = out;
  else delete t.rat;
  return t;
};
/** Nombre de coups d'un pas de batterie (1 sans ratchet). */
SS.drumRatchet = (t, s) => (t.steps[s] > 0 && t.rat && t.rat[s]) || 1;
/** Pose (ou enlève, r = 1) le ratchet d'un pas de batterie. */
SS.setDrumRatchet = (t, s, r) => {
  r = ratchetOf(r);
  if (r >= 2) (t.rat = t.rat || {})[s] = r;
  else if (t.rat) delete t.rat[s];
  if (t.rat && !Object.keys(t.rat).length) delete t.rat;
};

/*
 * Conditions de déclenchement (inspirées des « trig conditions » des machines Elektron) : la note (ev.cond)
 * ou le pas de batterie (track.cond[pas]) ne joue que si sa condition est remplie à ce passage de la boucle.
 *   « 50 % »  : probabilité. Le tirage est déterministe (piste, pas, bloc, passage) : la même lecture rejoue les
 *               mêmes coups et l'export MIDI les reproduit ; d'un passage à l'autre, le résultat change.
 *   « 1:4 »   : joué au 1er passage sur 4 (A:B = au passage A de chaque groupe de B passages).
 *   « 1er »   : seulement au premier passage ; « Pas 1er » : à tous les passages sauf le premier.
 * Un passage = un tour de la boucle de la piste depuis le début de la lecture (ou du bloc, en mode chanson).
 * Absent = joué à chaque passage.
 */
SS.TRIG_CONDS = [
  ...[75, 50, 25, 10].map((n) => ({ id: 'p' + n, label: n + ' %', mark: n + '%', group: 'Probabilité', title: `Joué ${n} % du temps (tirage différent à chaque passage)` })),
  ...[[1, 2], [2, 2], [1, 4], [2, 4], [3, 4], [4, 4], [1, 8], [8, 8]].map(([a, b]) => ({
    id: `${a}:${b}`,
    label: `${a}:${b}`,
    group: 'Passages',
    title: `Joué au ${a === 1 ? '1er' : a + 'e'} passage de chaque groupe de ${b}`,
  })),
  { id: 'first', label: '1er', group: 'Passages', title: 'Seulement au premier passage' },
  { id: '!first', label: 'Pas 1er', mark: '≠1', group: 'Passages', title: 'À chaque passage sauf le premier' },
];
const condOf = (c) => (typeof c === 'string' && SS.TRIG_CONDS.some((x) => x.id === c) ? c : null);
SS.condLabel = (c) => (SS.TRIG_CONDS.find((x) => x.id === c) || {}).label || '';
/** Étiquette courte, pour une case de la grille. */
SS.condMark = (c) => {
  const x = SS.TRIG_CONDS.find((y) => y.id === c) || {};
  return x.mark || x.label || '';
};
SS.condTitle = (c) => (SS.TRIG_CONDS.find((x) => x.id === c) || {}).title || '';
SS.cleanCond = (ev) => {
  const c = condOf(ev.cond);
  if (c) ev.cond = c;
  else delete ev.cond;
  return ev;
};
/** Conditions d'une piste de batterie : seulement sur des pas allumés ; `cond` absent s'il n'y en a aucune. */
SS.cleanDrumConds = (t) => {
  const out = {};
  if (t.cond && typeof t.cond === 'object') {
    for (const [k, v] of Object.entries(t.cond)) {
      const s = +k, c = condOf(v);
      if (Number.isInteger(s) && s >= 0 && t.steps[s] > 0 && c) out[s] = c;
    }
  }
  if (Object.keys(out).length) t.cond = out;
  else delete t.cond;
  // micro-décalages des pas (track.shf[pas], fraction de pas, comme ev.shift) : seulement sur un pas joué
  const sh = {};
  if (t.shf && typeof t.shf === 'object') {
    for (const [k, v] of Object.entries(t.shf)) {
      const s = +k, x = Math.round(Math.max(-SS.SHIFT_MAX, Math.min(SS.SHIFT_MAX, +v)) * 100) / 100;
      if (Number.isInteger(s) && s >= 0 && t.steps[s] > 0 && x) sh[s] = x;
    }
  }
  if (Object.keys(sh).length) t.shf = sh;
  else delete t.shf;
  return t;
};
/** Micro-décalage d'un pas de batterie (fraction de pas, 0 = sur la grille) : batterie importée d'un MIDI swingué. */
SS.drumShift = (t, s) => (t.steps[s] > 0 && t.shf && t.shf[s]) || 0;
/** Condition d'un pas de batterie (null = toujours). */
SS.drumCond = (t, s) => (t.steps[s] > 0 && t.cond && t.cond[s]) || null;
/** Pose (ou enlève, c = null) la condition d'un pas de batterie. */
SS.setDrumCond = (t, s, c) => {
  c = condOf(c);
  if (c) (t.cond = t.cond || {})[s] = c;
  else if (t.cond) delete t.cond[s];
  if (t.cond && !Object.keys(t.cond).length) delete t.cond;
};
/** Nombre pseudo-aléatoire reproductible dans [0, 1) (FNV-1a + mélange). */
const hash01 = (key) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
};
/**
 * La condition `c` est-elle remplie ? at = { id (piste), step (pas de départ), pass (passage, 0 = premier),
 * block (index du bloc de l'arrangement, 0 en boucle) }.
 */
SS.trigOk = (c, at) => {
  if (!c) return true;
  const pass = at.pass || 0;
  if (c === 'first') return pass === 0;
  if (c === '!first') return pass > 0;
  if (c[0] === 'p') return hash01(`${at.id}|${at.step}|${at.block || 0}|${pass}`) < +c.slice(1) / 100;
  const m = /^(\d+):(\d+)$/.exec(c);
  return m ? pass % +m[2] === +m[1] - 1 : true;
};
/**
 * Passage de la boucle d'une piste de longueur `len`. Lecture en boucle : `tick` compte les pas depuis Lecture.
 * Mode chanson : `rep` = répétition du bloc (le compteur de pas repart à 0 à chaque répétition), `total` = pas
 * de la scène.
 */
SS.trigPass = (tick, len, rep = 0, total = 0) => (rep ? rep * Math.ceil(total / len) : 0) + Math.floor(tick / len);

/*
 * Automation (comme les courbes d'automation d'Ableton Live ou de Bitwig, et les réglages par pas des Elektron) :
 * track.auto = { filtre: { pas: valeur }, … } — des points posés sur les pas, propres à chaque scène ; ils bouclent
 * sur track.autoLen pas (propre à la scène aussi), ou à défaut sur la boucle de la piste (SS.autoLen). Entre deux
 * points, la valeur suit une droite ; avant le premier point et après le dernier, elle reste à celle du point.
 * Les réglages agissent sur la tranche de la piste (js/audio.js), quel que soit l'instrument :
 *   filtre   : filtre DJ, −1 = passe-bas fermé … 0 = ouvert … +1 = passe-haut fermé ;
 *   res      : résonance du filtre ; volume : multiplie le volume de la piste ;
 *   reverb / echo : envoi supplémentaire vers la reverb « hall » et l'écho partagés.
 * Réglages « voice » : ils agissent sur le son lui-même (synthé intégré et instruments échantillonnés), lus au
 * début de chaque note (comme les verrous de paramètres par pas des Elektron) :
 *   vcf    : cutoff du VCF, −1 … +1 = −4 … +4 octaves autour du réglage du sound design ;
 *   pw     : largeur d'impulsion de l'onde Pulse (remplace celle du sound design) ;
 *   fdecay : decay de l'enveloppe du filtre, −1 … +1 = ÷4 … ×4 ;
 *   lfoamt : quantité des LFO 1 et 2, ×0 … ×2.
 */
SS.AUTO_PARAMS = [
  { id: 'filter', label: 'Filtre', min: -1, max: 1, def: 0, cc: 74 },
  { id: 'res', label: 'Résonance', min: 0, max: 1, def: 0, cc: 71 },
  { id: 'volume', label: 'Volume', min: 0, max: 1, def: 1, cc: 11 },
  { id: 'reverb', label: 'Reverb', min: 0, max: 1, def: 0, cc: 91 },
  { id: 'echo', label: 'Écho', min: 0, max: 1, def: 0 },
  { id: 'space', label: 'Cosmos (reverb longue)', min: 0, max: 1, def: 0 },
  { id: 'vcf', label: 'Cutoff du son', min: -1, max: 1, def: 0, voice: true },
  { id: 'pw', label: 'Largeur (PWM)', min: 0.05, max: 0.95, def: 0.5, voice: true, pulse: true },
  { id: 'fdecay', label: 'Decay du filtre', min: -1, max: 1, def: 0, voice: true },
  { id: 'lfoamt', label: 'Quantité des LFO', min: 0, max: 2, def: 1, voice: true },
  // contrôleurs MIDI (pistes instrument) : la pédale de sustain s'entend aussi dans StepSeq (les notes relâchées
  // pédale enfoncée tiennent jusqu'à ce qu'elle se relève) ; la modulation et le pitch bend sont pour un synthé
  // externe (export MIDI) ; `toggle` : deux valeurs, enfoncée ou relâchée, sans rampe entre les points
  { id: 'sustain', label: 'Pédale de sustain', min: 0, max: 1, def: 0, cc: 64, midi: true, toggle: true },
  { id: 'mod', label: 'Modulation (synthé externe)', min: 0, max: 1, def: 0, cc: 1, midi: true },
  { id: 'bend', label: 'Pitch bend (synthé externe)', min: -1, max: 1, def: 0, bend: true, midi: true },
];
/** Étendue du pitch bend exporté, en demi-tons (réglage par défaut des synthés). */
SS.BEND_RANGE = 2;
/** Réglages d'automation proposés pour une piste (les réglages du son : instruments non analogiques seulement). */
SS.autoParamsFor = (track) => {
  if (!track || track.type !== 'instrument') return SS.AUTO_PARAMS.filter((P) => !P.voice && !P.midi);
  const inst = SS.findInstrument ? SS.findInstrument(track.family, track.instrument) : null;
  if (inst && inst.kind === 'analog') return SS.AUTO_PARAMS.filter((P) => !P.voice);
  const sampled = inst && inst.kind !== 'synth';
  return SS.AUTO_PARAMS.filter((P) => !(P.pulse && sampled));
};
/**
 * Verrous du son au pas `s` (fractionnaire possible) : { vcf, pw, fdecay, lfoamt } pour les courbes présentes,
 * null si aucune. Lu par js/audio.js au déclenchement de chaque note.
 */
SS.voiceLocks = (track, s, len) => {
  const lanes = track && track.auto;
  if (!lanes) return null;
  let out = null;
  for (const P of SS.AUTO_PARAMS) {
    if (!P.voice || !lanes[P.id]) continue;
    const v = SS.autoValue(lanes[P.id], s, len);
    if (v === null) continue;
    (out = out || {})[P.id] = v;
  }
  return out;
};
/** Applique des verrous à des réglages de son (copie modifiée). */
SS.applyVoiceLocks = (p, locks) => {
  if (!locks) return p;
  const q = { ...p };
  if (locks.vcf) q.cutoff = Math.max(20, Math.min(20000, q.cutoff * Math.pow(2, 4 * locks.vcf)));
  if (locks.pw != null) q.pw = locks.pw;
  if (locks.fdecay) q.fdecay = Math.max(0.005, Math.min(20, (q.fdecay ?? q.decay) * Math.pow(4, locks.fdecay)));
  if (locks.lfoamt != null && SS.LFO_COUNT) for (let i = 1; i <= SS.LFO_COUNT; i++) if (q[`lfo${i}Amt`] != null) q[`lfo${i}Amt`] = Math.max(-1, Math.min(1, q[`lfo${i}Amt`] * locks.lfoamt));
  return q;
};
SS.autoParam = (id) => SS.AUTO_PARAMS.find((x) => x.id === id);
/** Fréquences du filtre DJ pour une valeur −1 … +1 : { lp, hp } en Hz (20000 / 10 = ouvert). */
SS.autoFilterHz = (v) => ({
  lp: v < 0 ? Math.max(30, 20000 * Math.pow(2, 9.4 * v)) : 20000,
  hp: v > 0 ? Math.min(16000, 20 * Math.pow(2, 9.6 * v)) : 10,
});
const fmtHz = (f) => (f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 0 : 1).replace('.', ',') + ' kHz' : Math.round(f) + ' Hz');
/** Valeur lisible : « Passe-bas 1,2 kHz », « 70 % »… */
SS.autoFormat = (id, v) => {
  if (id === 'filter') {
    if (Math.abs(v) < 0.005) return 'Ouvert';
    const f = SS.autoFilterHz(v);
    return v < 0 ? `Passe-bas ${fmtHz(f.lp)}` : `Passe-haut ${fmtHz(f.hp)}`;
  }
  if (id === 'vcf' || id === 'fdecay') {
    if (Math.abs(v) < 0.005) return 'Réglage du son';
    if (id === 'fdecay') return '×' + Math.pow(4, v).toFixed(2).replace('.', ',');
    return (v > 0 ? '+' : '−') + Math.abs(v * 4).toFixed(1).replace('.', ',') + ' oct';
  }
  if (id === 'lfoamt') return '×' + v.toFixed(2).replace('.', ',');
  if (id === 'sustain') return v >= 0.5 ? 'Enfoncée' : 'Relâchée';
  if (id === 'bend') {
    if (Math.abs(v) < 0.005) return 'Au centre';
    const st = v * SS.BEND_RANGE;
    return (st > 0 ? '+' : '−') + Math.abs(st).toFixed(1).replace('.', ',') + ' demi-ton' + (Math.abs(st) >= 1.95 ? 's' : '');
  }
  return Math.round(v * 100) + ' %';
};
const autoNum = (P, v) => (P.toggle ? (Number(v) >= 0.5 ? 1 : 0) : Math.round(Math.max(P.min, Math.min(P.max, Number(v))) * 100) / 100);
/** Nettoie track.auto (ou les données d'une scène) : paramètres connus, pas entiers < n, valeurs bornées. */
SS.cleanAuto = (t, n = Infinity) => {
  const out = {};
  if (t.auto && typeof t.auto === 'object') {
    for (const P of SS.AUTO_PARAMS) {
      const lane = t.auto[P.id];
      if (!lane || typeof lane !== 'object') continue;
      const l = {};
      for (const [k, v] of Object.entries(lane)) {
        const s = +k;
        if (Number.isInteger(s) && s >= 0 && s < n && Number.isFinite(Number(v))) l[s] = autoNum(P, v);
      }
      if (Object.keys(l).length) out[P.id] = l;
    }
  }
  if (Object.keys(out).length) t.auto = out;
  else delete t.auto;
  // longueur de l'automation (en pas) : absente = celle de la boucle de la piste
  const al = Number(t.autoLen);
  if (Number.isInteger(al) && al > 0) t.autoLen = Math.min(al, 64 * 32);
  else delete t.autoLen;
  return t;
};
/**
 * Longueur (en pas) de la boucle de l'automation d'une piste : track.autoLen si elle est choisie (propre à la
 * scène, bornée par la scène), sinon la boucle de la piste. Les courbes bouclent sur cette longueur,
 * indépendamment des notes (une montée de filtre sur 4 mesures sous une boucle d'une mesure, par exemple).
 */
SS.autoLen = (p, t) => (t && t.autoLen > 0 ? Math.min(t.autoLen, SS.totalSteps(p)) : SS.trackLen(p, t));
/** Copie profonde des courbes (ou undefined). */
SS.copyAuto = (a) => (a ? Object.fromEntries(Object.entries(a).map(([k, l]) => [k, { ...l }])) : undefined);
/**
 * Valeur d'une courbe au pas `s` (peut être fractionnaire) dans une boucle de `len` pas ; null si la courbe
 * n'a aucun point dans la boucle. `hold` (pédale de sustain) : la valeur du dernier point tient jusqu'au suivant,
 * sans rampe ; avant le premier point, c'est celle du dernier point de la boucle (la pédale boucle avec elle).
 */
SS.autoValue = (lane, s, len = Infinity, hold = false) => {
  if (!lane) return null;
  let a = null, b = null, last = null; // points juste avant (ou sur) s et juste après ; dernier point de la boucle
  for (const k in lane) {
    const p = +k;
    if (p >= len) continue;
    if (p <= s && (a === null || p > a)) a = p;
    if (p > s && (b === null || p < b)) b = p;
    if (last === null || p > last) last = p;
  }
  if (a === null && b === null) return null;
  if (hold) return lane[a === null ? last : a];
  if (a === null) return lane[b];
  if (b === null) return lane[a];
  return lane[a] + ((lane[b] - lane[a]) * (s - a)) / (b - a);
};
/**
 * Durée d'une note avec la pédale de sustain (track.auto.sustain), en pas : une note relâchée pédale enfoncée tient
 * jusqu'au pas où la pédale se relève (au plus une boucle d'automation de plus). `start` : position de la note dans
 * la boucle d'automation (pas, fractionnaire possible), `len` : sa durée écrite, `alen` : longueur de la boucle.
 */
SS.pedalLen = (track, start, len, alen) => {
  const lane = track && track.auto && track.auto.sustain;
  if (!lane || !(alen > 0)) return len;
  const down = (x) => SS.autoValue(lane, ((x % alen) + alen) % alen, alen, true) >= 0.5;
  const end = start + len;
  if (!down(end)) return len;
  for (let s = Math.floor(end) + 1; s <= end + alen; s++) if (!down(s)) return s - start;
  return len + alen; // pédale jamais relevée : la note tient une boucle de plus
};
/** Pose (ou enlève, v = null) un point. */
SS.setAutoPoint = (t, id, s, v) => {
  const P = SS.autoParam(id);
  if (!P) return;
  if (v === null || v === undefined) {
    if (t.auto && t.auto[id]) delete t.auto[id][s];
  } else ((t.auto = t.auto || {})[id] = (t.auto && t.auto[id]) || {})[s] = autoNum(P, v);
  if (t.auto && t.auto[id] && !Object.keys(t.auto[id]).length) delete t.auto[id];
  if (t.auto && !Object.keys(t.auto).length) delete t.auto;
};
/**
 * Formes toutes prêtes, par paramètre : des points sur toute la boucle (n pas, `beat` pas par temps).
 * Rampes : de `a` à `b`, en commençant à la fraction `from` de la boucle.
 */
const ramp = (a, b, from = 0) => (n) => {
  const s0 = Math.min(n - 1, Math.round(n * from));
  return { 0: a, [s0]: a, [n - 1]: b };
};
SS.AUTO_SHAPES = {
  filter: [
    { id: 'lp-open', label: 'Ouvrir le passe-bas (montée)', points: ramp(-0.85, 0) },
    { id: 'lp-close', label: 'Fermer le passe-bas', points: ramp(0, -0.85) },
    { id: 'hp-rise', label: 'Monter le passe-haut (avant le drop)', points: ramp(0, 0.65) },
    { id: 'hp-rise-half', label: 'Passe-haut sur la 2e moitié', points: ramp(0, 0.65, 0.5) },
    { id: 'hp-fall', label: 'Redescendre le passe-haut', points: ramp(0.65, 0) },
  ],
  res: [
    { id: 'up', label: 'Monter la résonance', points: ramp(0.1, 0.75) },
    { id: 'down', label: 'Baisser la résonance', points: ramp(0.75, 0.1) },
  ],
  volume: [
    { id: 'in', label: 'Fondu entrant', points: ramp(0, 1) },
    { id: 'out', label: 'Fondu sortant', points: ramp(1, 0) },
    {
      id: 'pump',
      label: 'Pompe à chaque temps (effet sidechain)',
      points: (n, beat) => {
        const pts = {};
        for (let s = 0; s < n; s += beat) {
          pts[s] = 0.2;
          pts[Math.min(n - 1, s + Math.max(1, beat - 1))] = 1;
        }
        return pts;
      },
    },
  ],
  reverb: [
    { id: 'up', label: 'Monter la reverb', points: ramp(0, 0.8) },
    { id: 'throw', label: 'Lâcher la reverb sur la dernière mesure', points: ramp(0, 1, 0.75) },
  ],
  vcf: [
    { id: 'open', label: 'Ouvrir le son (montée)', points: ramp(-0.5, 0.3) },
    { id: 'close', label: 'Refermer le son', points: ramp(0.3, -0.5) },
    {
      id: 'acid',
      label: 'Accents : ouvert sur chaque temps',
      points: (n, beat) => {
        const pts = {};
        for (let s = 0; s < n; s++) pts[s] = s % beat === 0 ? 0.35 : -0.25;
        return pts;
      },
    },
  ],
  pw: [
    { id: 'sweep', label: 'Balayage étroit → large', points: ramp(0.1, 0.9) },
    { id: 'thin', label: 'S’amincir sur la boucle', points: ramp(0.5, 0.08) },
  ],
  fdecay: [
    { id: 'longer', label: 'Notes de plus en plus longues', points: ramp(-0.6, 0.6) },
    { id: 'shorter', label: 'Notes de plus en plus courtes', points: ramp(0.6, -0.6) },
  ],
  lfoamt: [
    { id: 'in', label: 'Faire entrer les LFO', points: ramp(0, 1.3) },
    { id: 'out', label: 'Calmer les LFO', points: ramp(1.3, 0) },
  ],
  space: [
    { id: 'up', label: 'Monter le Cosmos', points: ramp(0, 0.8) },
    { id: 'throw', label: 'Lâcher dans le Cosmos sur la dernière mesure', points: ramp(0, 1, 0.75) },
  ],
  sustain: [
    {
      id: 'bar',
      label: 'Relevée à chaque mesure (changement d’accord)',
      points: (n, beat, bar = beat * 4) => {
        const pts = {};
        for (let s = 0; s < n; s += bar) {
          pts[s] = 0;
          if (s + 1 < n) pts[s + 1] = 1;
        }
        return pts;
      },
    },
    {
      id: 'half',
      label: 'Relevée à chaque demi-mesure',
      points: (n, beat, bar = beat * 4) => {
        const pts = {};
        const half = Math.max(2, Math.round(bar / 2));
        for (let s = 0; s < n; s += half) {
          pts[s] = 0;
          if (s + 1 < n) pts[s + 1] = 1;
        }
        return pts;
      },
    },
    { id: 'hold', label: 'Enfoncée tout du long', points: () => ({ 0: 1 }) },
  ],
  mod: [
    { id: 'up', label: 'Monter la modulation', points: ramp(0, 0.8) },
    { id: 'end', label: 'Vibrato sur la fin', points: ramp(0, 0.7, 0.5) },
  ],
  bend: [
    { id: 'rise', label: 'Monter d’un ton sur la dernière mesure', points: ramp(0, 1, 0.75) },
    { id: 'dive', label: 'Descendre d’un ton sur la dernière mesure', points: ramp(0, -1, 0.75) },
  ],
  echo: [
    { id: 'up', label: 'Monter l’écho', points: ramp(0, 0.7) },
    { id: 'throw', label: 'Lâcher l’écho sur la dernière mesure', points: ramp(0, 1, 0.75) },
  ],
};
/** Remplace la courbe `id` de la piste par une forme toute prête. */
SS.applyAutoShape = (t, id, shapeId, n, beat = 4, bar = beat * 4) => {
  const sh = (SS.AUTO_SHAPES[id] || []).find((x) => x.id === shapeId);
  if (!sh || n < 2) return;
  if (t.auto) delete t.auto[id];
  for (const [s, v] of Object.entries(sh.points(n, beat, bar))) SS.setAutoPoint(t, id, +s, v);
};

SS.uid = () => Math.random().toString(36).slice(2, 10);

SS.newProject = () => SS.withScenes({
  id: SS.uid(), // identifiant de la chanson (bibliothèque « Mes chansons », js/store.js)
  format: 'stepseq',
  version: SS.FORMAT_VERSION,
  title: 'Nouveau projet',
  tempo: 120,
  timeSig: [4, 4],
  bars: 1,
  groove: { res: 0, swing: 0.5, human: 0 }, // res : 0 = droit, 16 = swing des doubles-croches, 8 = des croches
  tracks: [],
});
SS.withScenes = (p) => {
  SS.normalizeScenes(p);
  return p;
};

SS.newTrack = (opts, project) => {
  const n = SS.totalSteps(project);
  const base = {
    id: SS.uid(),
    name: opts.name,
    color: opts.color,
    volume: 0.8,
    mute: false,
    solo: false,
    type: opts.type,
  };
  if (opts.length > 0) base.length = opts.length; // longueur propre de la piste (en pas), sinon celle du projet
  // keep : réglages de son d'une piste reprise (instruments de la grille repris par l'assistant, js/band.js gridInstruments)
  const keep = (t) => (opts.keep && typeof opts.keep === 'object' ? Object.assign(t, JSON.parse(JSON.stringify(opts.keep))) : t);
  if (opts.type === 'drum') {
    return keep({
      ...base,
      source: opts.source || 'tdm',
      sound: opts.sound,
      machine: opts.machine,
      bank: opts.bank,
      variant: opts.variant || 0,
      steps: new Array(n).fill(0),
      ...(opts.fx ? { fx: { ...opts.fx } } : {}), // effets proposés par le kit (reverb gated des années 80…)
    });
  }
  if (opts.type === 'synth') {
    // piste Synthé : une piste instrument jouée par un synthé analogique émulé (js/juno.js)
    base.type = 'instrument';
    opts = { ...opts, family: 'analog', instrument: opts.analog || 'juno106' };
  }
  const fam = SS.findFamily(opts.family);
  const extra = opts.family === 'analog' ? { junoPatch: opts.patch || SS.JUNO_PATCHES[0].id } : {};
  /** @type {StepSeqTrack} */
  const track = {
    ...base,
    ...extra,
    family: opts.family,
    instrument: opts.instrument,
    sfv: opts.sfv || 0, // variante de soundfont (gm_*)
    chord: 'min',
    arp: SS.Arp.normalize({ mode: 'up', rate: 0.5, steps: 8, octaves: 1 }), // 1/8, motif de 8 pas
    octave: fam.octave,
    events: [],
  };
  // interrupteurs ARP / ACCORDS (opts.arpOn, opts.follow ; l'ancienne opts.category 'arp' allume ARP)
  SS.migrateCategory(track, opts);
  // une piste qui arpège ou joue des accords part d'un registre médium
  if (track.arpOn || track.follow || opts.category === 'chord') track.octave = Math.max(3, fam.octave);
  // cordes, cuivres, bois, voix : jouées avec une expression naturelle (js/expression.js, onglet Jeu du Sound design)
  if (SS.applyExprDefault && !track.arpOn && !track.follow) SS.applyExprDefault(track);
  return keep(track);
};

/* ================================================================== */
/* Modes de jeu d'une piste instrument : arpégiateur, suivre les accords */
/* ================================================================== */
// voir js/chords.js pour la lecture des accords de la scène
(() => {
  const FOLLOW_DEFAULTS = { play: 'hold', notes: 'chord', oct: 3, voicing: 'close', near: true, tie: true };
  const PLAYS = [
    { id: 'hold', label: 'Tenu', hint: 'Une note par note de l’accord, sur toute sa durée. Pour les nappes, cordes, orgues.' },
    { id: 'steps', label: 'Sur mes pas', hint: 'Les notes de la piste donnent le rythme, l’accord donne les hauteurs. Pour les accords piqués et le comping.' },
  ];
  const NOTES = [
    { id: 'chord', label: 'Accord' },
    { id: 'root', label: 'Fondamentale' },
    { id: 'noroot', label: 'Sans fond.' },
    { id: 'bass', label: 'Basse + accord' },
  ];
  const VOICINGS = [
    { id: 'close', label: 'Serré' },
    { id: 'open', label: 'Ouvert' },
    { id: 'drop2', label: 'Drop 2' },
  ];
  const OCTAVES = [1, 2, 3, 4, 5];
  // motif de basse : hauteur C1 / C2 (celle de Nouvelle chanson) / C3
  const MOTIF_OCTAVES = [1, 2, 3];
  const MOTIF_DEFAULT = '8';

  /** Réglages « suivre les accords » bornés, ou null (la piste joue ses notes). */
  function cleanFollow(f) {
    if (!f) return null;
    if (f === true) return { ...FOLLOW_DEFAULTS };
    if (typeof f !== 'object') return null;
    const pick = (list, v, def) => (list.some((x) => x.id === v) ? v : def);
    // motif de basse (js/chords.js, motifEvents) : la piste joue un motif de Nouvelle chanson sur la piste Accords
    if (f.play === 'motif') {
      const id = (v) => typeof v === 'string' && /^[\w-]{1,24}$/.test(v);
      const scenes = {};
      if (f.motifs && typeof f.motifs === 'object') Object.entries(f.motifs).forEach(([k, v]) => id(v) && (scenes[k] = v));
      return { play: 'motif', motif: id(f.motif) ? f.motif : MOTIF_DEFAULT, ...(Object.keys(scenes).length ? { motifs: scenes } : {}), oct: MOTIF_OCTAVES.includes(f.oct) ? f.oct : 2 };
    }
    return {
      play: pick(PLAYS, f.play, FOLLOW_DEFAULTS.play),
      notes: pick(NOTES, f.notes, FOLLOW_DEFAULTS.notes),
      oct: OCTAVES.includes(f.oct) ? f.oct : FOLLOW_DEFAULTS.oct,
      voicing: pick(VOICINGS, f.voicing, FOLLOW_DEFAULTS.voicing),
      near: f.near !== false,
      tie: f.tie !== false,
    };
  }

  const isInst = (t) => !!t && t.type === 'instrument';
  SS.arpOn = (t) => isInst(t) && !!t.arpOn;
  SS.follows = (t) => isInst(t) && !!t.follow;
  /** La piste montre les accords de la scène à la place de ses notes (lecture seule dans la grille). */
  SS.followsGhost = (t) => SS.follows(t) && (SS.arpOn(t) || t.follow.play === 'hold' || t.follow.play === 'motif');
  /** La piste joue un motif de basse sur la piste Accords. */
  SS.playsMotif = (t) => SS.follows(t) && t.follow.play === 'motif';
  /** Piste qui joue des accords : arpège, accords suivis, ou au moins une note empilée sur une autre. */
  SS.chordTrack = (t) => isInst(t) && (!!t.arpOn || !!t.follow || (t.events || []).some((e) => e.notes.length > 1));

  /**
   * Anciennes pistes : catégorie Mono / Arpège / Accord → interrupteurs. Une piste Arpège garde ses notes et
   * allume l'arpégiateur ; une piste Accord devient une piste normale (ses accords restent des notes empilées).
   */
  SS.migrateCategory = (t, opts = t) => {
    if (!isInst(t)) return t;
    const cat = opts.category;
    if (opts.arpOn != null) t.arpOn = !!opts.arpOn;
    else if (cat === 'arp') t.arpOn = true;
    if (!t.arpOn) delete t.arpOn;
    const f = cleanFollow(opts.follow);
    if (f) t.follow = f;
    else delete t.follow;
    const last = cleanFollow(opts.lastFollow); // réglages gardés quand on éteint ACCORDS
    if (last && !f) t.lastFollow = last;
    else delete t.lastFollow;
    delete t.category;
    return t;
  };

  SS.FOLLOW = { DEFAULTS: FOLLOW_DEFAULTS, PLAYS, NOTES, VOICINGS, OCTAVES, MOTIF_OCTAVES, MOTIF_DEFAULT, clean: cleanFollow };
})();

/** Ajuste la longueur des pistes après un changement de mesure / nombre de mesures. */
SS.resizeProject = (p) => {
  const n = SS.totalSteps(p);
  p.tracks.forEach((t) => {
    if (t.type === 'drum') {
      if (t.steps.length < n) t.steps = t.steps.concat(new Array(n - t.steps.length).fill(0));
      else t.steps.length = n;
      SS.cleanDrumConds(SS.cleanDrumRatchets(t));
    } else {
      t.events = t.events.filter((e) => e.step < n);
      t.events.forEach((e) => (e.len = Math.min(e.len, n - e.step)));
    }
    SS.cleanAuto(t, n);
  });
};

/* ---------- Notes lues dans un fichier : ce qui est abîmé est retiré, le reste ne bouge pas ---------- */
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const unit = (v, def) => (isNum(v) ? Math.min(1, Math.max(0, v)) : def);
/** Pas d'une batterie : des vélocités de 0 à 1 (illisible : éteint). */
const cleanSteps = (steps) => (Array.isArray(steps) ? Array.from(steps, (v) => unit(Number(v), 0)) : []);
/** Notes d'une piste instrument : pas, durée et hauteurs lisibles, champs facultatifs bornés. */
function cleanEvents(events) {
  if (!Array.isArray(events)) return [];
  const out = [];
  for (const e of events) {
    if (!e || typeof e !== 'object' || !isNum(e.step) || e.step < 0 || !Array.isArray(e.notes)) continue;
    const notes = e.notes.every(isNum) ? e.notes : e.notes.filter(isNum);
    if (!notes.length && e.notes.length) continue;
    e.notes = notes;
    e.len = isNum(e.len) && e.len > 0 ? e.len : 1;
    e.vel = unit(e.vel, 0.8);
    out.push(SS.cleanLyric(SS.cleanAccent(SS.cleanCond(SS.cleanRatchet(SS.cleanShift(SS.cleanArt ? SS.cleanArt(e) : e))))));
  }
  return out;
}
/** Contenu d'une piste dans une scène (sc.data[idPiste]) : mêmes règles que la scène en cours. */
function cleanSceneData(d, type) {
  const o = { ...d };
  if (type === 'drum') {
    if ('steps' in o) o.steps = cleanSteps(o.steps);
    const t = { steps: o.steps || [], rat: o.rat, cond: o.cond, shf: o.shf };
    SS.cleanDrumConds(SS.cleanDrumRatchets(t));
    ['rat', 'cond', 'shf'].forEach((k) => (t[k] ? (o[k] = t[k]) : delete o[k]));
  } else if ('events' in o) o.events = cleanEvents(o.events);
  return SS.cleanAuto(o);
}

/** Version du format écrite par cette application (SS.newProject). */
SS.FORMAT_VERSION = 3;
/** Le fichier vient-il d'une version plus récente de StepSeq ? Ses réglages inconnus ne sont pas gardés : on prévient. */
SS.isNewerFormat = (data) => !!data && Number(data.version) > SS.FORMAT_VERSION;
SS.NEWER_MESSAGE = 'Chanson faite avec une version plus récente de StepSeq : des réglages peuvent manquer. Recharge la page pour mettre StepSeq à jour.';

/**
 * Valide / normalise un projet chargé depuis un fichier. Fichier d'une version plus récente : le projet rendu porte
 * `newer: true` (propriété non énumérable, jamais enregistrée).
 * @param {any} data
 * @returns {StepSeqProject}
 */
SS.normalizeProject = (data) => {
  if (!data || typeof data !== 'object' || !Array.isArray(data.tracks)) throw new Error('Fichier de projet invalide');
  SS.migrateOctaves(data);
  SS.migrateNoise(data);
  const p = SS.newProject();
  if (typeof data.id === 'string' && /^[a-z0-9]{4,24}$/i.test(data.id)) p.id = data.id;
  p.title = String(data.title || p.title);
  p.tempo = Math.min(300, Math.max(20, Number(data.tempo) || 120));
  if (SS.isNewerFormat(data)) Object.defineProperty(p, 'newer', { value: true, enumerable: false });
  if (Array.isArray(data.timeSig) && data.timeSig.length === 2) {
    const [n, d] = data.timeSig.map(Number);
    if (Number.isInteger(n) && n >= 1 && n <= 32 && [1, 2, 4, 8, 16].includes(d)) p.timeSig = [n, d]; // illisible : 4/4
  }
  p.bars = Math.min(64, Math.max(1, Math.round(Number(data.bars)) || 1));
  if (data.groove && typeof data.groove === 'object') {
    const g = data.groove;
    p.groove = {
      res: [0, 8, 16].includes(Number(g.res)) ? Number(g.res) : 0,
      swing: Math.min(0.75, Math.max(0.5, Number(g.swing) || 0.5)),
      human: Math.min(1, Math.max(0, Number(g.human) || 0)),
    };
    // jeu des musiciens choisi (js/humanize.js) : un jeu tout prêt ou « perso »
    if (['machine', 'studio', 'live', 'pose', 'presse', 'perso'].includes(g.feel)) p.groove.feel = g.feel;
  }
  p.tracks = data.tracks.filter((t) => t && typeof t === 'object').map((t) => {
    const track = { ...t, id: t.id || SS.uid() };
    // effets : on ne garde que les clés connues, de type attendu
    if (t.fx && typeof t.fx === 'object') {
      track.fx = {};
      for (const [k, def] of Object.entries(SS.FX_DEFAULTS)) {
        const v = t.fx[k];
        if (typeof def === 'number' && typeof v === 'number' && Number.isFinite(v)) track.fx[k] = v;
        if (k === 'delayTime' && SS.DELAY_TIMES.some((d) => d.id === v)) track.fx[k] = v;
        if (k === 'scSource' && typeof v === 'string' && v.length < 40) track.fx[k] = v;
        if (k === 'distMode' && SS.DIST_MODES.some((d) => d.id === v)) track.fx[k] = v;
      }
    } else delete track.fx;
    track.volume = isNum(t.volume) ? Math.min(4, Math.max(0, t.volume)) : 0.8;
    if (Number.isInteger(t.length) && t.length > 0) track.length = Math.min(t.length, 64 * 32);
    else delete track.length;
    // placement (ms) : décalage de la piste dans le temps
    if (Number.isFinite(t.nudge) && t.nudge) track.nudge = Math.max(-30, Math.min(30, Math.round(t.nudge)));
    else delete track.nudge;
    // jeu du musicien (js/humanize.js) : souplesse et nuances de 0 à 100
    const fs = t.feel && typeof t.feel === 'object' ? Math.round(Math.min(100, Math.max(0, Number(t.feel.s) || 0))) : 0;
    const fn = t.feel && typeof t.feel === 'object' ? Math.round(Math.min(100, Math.max(0, Number(t.feel.n) || 0))) : 0;
    if (fs || fn) track.feel = { s: fs, n: fn };
    else delete track.feel;
    if (t.mix && typeof t.mix === 'object') track.mix = SS.cleanMix(t.mix);
    else delete track.mix;
    delete track.mixProfile; // métadonnée obsolète : les réglages audio sont conservés
    // piste créée par la fenêtre Band (js/band.js) : on garde seulement la marque attendue
    if (typeof t.tel === 'string' && t.tel.length < 12) track.tel = t.tel; // son musicien sur le téléphone (js/phonepc.js)
    if (t.band && typeof t.band === 'object' && typeof t.band.key === 'string') {
      track.band = {};
      ['style', 'preset', 'musician', 'key'].forEach((k) => typeof t.band[k] === 'string' && t.band[k].length < 40 && (track.band[k] = t.band[k]));
      // colonne de l'assistant et empreinte du contenu créé : retouchée ou non (js/gridsync.js)
      ['col', 'sig', 'nsig', 'ssig', 'bsig'].forEach((k) => typeof t.band[k] === 'string' && t.band[k].length < 80 && (track.band[k] = t.band[k]));
      if (t.band.part === true) track.band.part = true; // ne joue que les scènes déverrouillées d'un musicien verrouillé
    } else delete track.band;
    track.mute = !!t.mute;
    track.solo = !!t.solo;
    // piste figée en audio (js/freeze.js) : { on: true }, ou { re: true } (dégelée pour une retouche)
    if (t.type !== 'drum' && t.freeze && (t.freeze.on === true || t.freeze.re === true)) track.freeze = t.freeze.on ? { on: true } : { re: true };
    else delete track.freeze;
    track.auto = t.auto;
    track.autoLen = t.autoLen;
    SS.cleanAuto(track);
    if (t.bautoStep === true) track.bautoStep = true; // automation par temps (js/beatauto.js) : lecture en paliers
    else delete track.bautoStep;
    if (t.type === 'drum') {
      track.steps = cleanSteps(t.steps);
      // hauteur d'un son de batterie (demi-tons)
      if (Number.isInteger(t.tune) && t.tune) track.tune = Math.max(-24, Math.min(24, t.tune));
      else delete track.tune;
      track.rat = t.rat;
      track.cond = t.cond;
      track.shf = t.shf;
      SS.cleanDrumConds(SS.cleanDrumRatchets(track));
      // 'user' : échantillon de l'utilisateur rangé dans le navigateur (batterie d'un projet Ableton importé)
      if (t.source === 'user' && typeof t.bank === 'string') {
        if (typeof t.sampleName === 'string') track.sampleName = t.sampleName.slice(0, 80);
      } else if (!SS.DRUM_LIBS.some((l) => l.id === t.source)) track.source = 'tdm';
      if (track.source !== 'user') delete track.sampleName;
    } else {
      SS.migrateInstrument(track);
      track.family = SS.locateInstrument(track.family, track.instrument).family.id;
      track.sfv = Number.isInteger(t.sfv) && t.sfv >= 0 ? t.sfv : track.sfv || 0;
      track.type = 'instrument';
      track.events = cleanEvents(t.events);
      track.arp = SS.Arp.normalize(t.arp); // ARP ONE (js/arp.js) : réglages bornés, anciens projets compris
      SS.migrateCategory(track, t); // catégorie Mono / Arpège / Accord des anciens projets → ARP / ACCORDS
      track.chord = t.chord || 'min';
      if (t.sd && typeof t.sd === 'object') {
        track.sd = {};
        for (const [k, v] of Object.entries(t.sd)) {
          if (typeof v === 'number' && Number.isFinite(v)) track.sd[k] = v;
          else if (typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v)) track.sd[k] = v;
        }
      } else delete track.sd;
      track.octave = Number.isFinite(t.octave) ? t.octave : 4;
      if (track.family === 'analog') {
        if (!SS.findJunoPatch(t.junoPatch)) track.junoPatch = SS.JUNO_PATCHES[0].id;
        const j = SS.cleanJuno(t.juno);
        if (Object.keys(j).length) track.juno = j;
        else delete track.juno;
      } else {
        delete track.juno;
        delete track.junoPatch;
      }
      // piste Boucle (js/sampler.js) : le son (clé ou id), ses mesures et son Warp ; jamais les octets du son
      if (track.family === 'sampler') track.sampler = SS.sampler ? SS.sampler.clean(t.sampler) : t.sampler || {};
      else delete track.sampler;
    }
    return track;
  });
  SS.resizeProject(p);
  SS.normalizeScenes(p, data);
  if (data.master && typeof data.master === 'object') {
    p.master = {
      volume: Number.isFinite(data.master.volume) ? Math.min(2, Math.max(0, data.master.volume)) : SS.MASTER_DEFAULTS.volume,
      mix: SS.cleanMix(data.master.mix, SS.MASTER_DEFAULTS.mix),
    };
    if (data.master.mastering && typeof data.master.mastering === 'object') p.master.mastering = SS.cleanMastering(data.master.mastering);
    if (data.master.effects && typeof data.master.effects === 'object') p.master.effects = SS.cleanMasterEffects(data.master.effects);
  }
  if (data.returns && typeof data.returns === 'object') p.returns = SS.cleanReturns(data.returns);
  // recette du téléphone (js/phonesong.js) et son empreinte : au retour sur le téléphone, on voit ce qui a changé ici
  if (data.phone && typeof data.phone === 'object' && data.phoneSig && typeof data.phoneSig === 'object') {
    p.phone = data.phone;
    p.phoneSig = data.phoneSig;
  }
  // motifs de basse écrits (js/mybass.js) joués par les pistes MOTIF : ils voyagent avec le projet
  const bm = SS.myBass ? SS.myBass.cleanMap(data.bassMotifs) : {};
  if (Object.keys(bm).length) {
    p.bassMotifs = bm;
    SS.myBass.register(bm);
  }
  // brouillon de l'assistant « Nouvelle chanson » (js/wizdraft.js) : il voyage avec le projet
  const wd = SS.wizDraft && SS.wizDraft.clean(data.wizard);
  if (wd) p.wizard = wd;
  return p;
};

/**
 * opts.wizard === false : sans le brouillon de l'assistant (l'historique Annuler / Rétablir ne le suit pas).
 * @param {StepSeqProject} p
 * @param {{ wizard?: boolean, [option: string]: any }} [opts]
 */
SS.serialize = (p, opts) => {
  SS.commitScene(p); // les notes en cours d'édition sont rangées dans leur scène avant l'enregistrement
  if (opts && opts.wizard === false && p.wizard) return JSON.stringify({ ...p, wizard: undefined }, null, 1);
  return JSON.stringify(p, null, 1);
};

SS.fileName = (p) => (p.title || 'projet').replace(/[\\/:*?"<>|]+/g, '_').trim() + SS.FILE_EXT;

/* ---------- Fichiers ---------- */
SS.files = (() => {
  let handle = null; // FileSystemFileHandle (Chrome / Edge) pour "Enregistrer" sans redemander
  const types = [{ description: 'Projet StepSeq', accept: { 'application/json': ['.json'] } }];

  const zipTypes = [{ description: 'Chanson StepSeq avec ses sons', accept: { 'application/zip': ['.zip'] } }];
  /** Enregistre la chanson ; opts.sounds : avec ses sons (.stepseq.zip, js/songsounds.js). Un fichier .zip déjà lié garde ses sons. */
  async function save(project, saveAs, opts = {}) {
    const withSounds = !!opts.sounds || (!saveAs && !!handle && /\.zip$/i.test(handle.name || ''));
    const text = withSounds ? await SS.songSounds.pack(project) : SS.serialize(project);
    const name = withSounds ? SS.songSounds.fileName(project) : SS.fileName(project);
    if (window.showSaveFilePicker) {
      try {
        if (!handle || saveAs || withSounds !== /\.zip$/i.test(handle.name || '')) handle = await window.showSaveFilePicker({ suggestedName: name, types: withSounds ? zipTypes : types });
        const w = await handle.createWritable();
        await w.write(text);
        await w.close();
        return handle.name;
      } catch (e) {
        if (e.name === 'AbortError') return null;
        console.warn('File System Access indisponible, téléchargement classique', e);
      }
    }
    const blob = withSounds ? text : new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return a.download;
  }

  // « Ouvrir un fichier… » : un projet, ou un fichier MIDI rendu tel quel ({ midi: { name, buf } }) pour la fenêtre d'import
  const isMidi = (file) => /\.(mid|midi|kar|als|zip)$/i.test(file.name); // un projet Ableton (.als, ou son dossier en .zip) passe par la même fenêtre d'import
  // une partition (image, PDF, MusicXML) : { score: File } pour la fenêtre « Lire une partition » (js/scorepanel.js)
  const isScore = (file) => /\.(pdf|png|jpe?g|gif|webp|bmp|musicxml|xml|mxl)$/i.test(file.name);
  // un son (WAV, MP3…) : { audio: File } pour une piste Boucle (js/sampler.js)
  const isAudio = (file) => /\.(wav|wave|mp3|m4a|aac|ogg|oga|opus|flac|aif|aiff)$/i.test(file.name);
  /** Une chanson avec ses sons (.stepseq.zip) : le projet, les sons rangés dans « Mes sons » ; sinon null. */
  async function songZip(file) {
    if (!/\.zip$/i.test(file.name) || !SS.songSounds) return null;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!SS.songSounds.looksLikeSong(bytes)) return null;
    const r = await SS.songSounds.unpack(bytes);
    if (!r || !r.project) return null;
    r.project.__sounds = { sounds: r.sounds, added: r.added }; // pour le message d'ouverture (retiré par main.js)
    return r.project;
  }
  const midiOf = async (file) => ({ midi: { name: file.name, buf: new Uint8Array(await file.arrayBuffer()) } });
  const openTypes = [{ description: 'Projet StepSeq, fichier MIDI, projet Ableton, partition ou son', accept: { 'application/json': ['.json'], 'audio/midi': ['.mid', '.midi', '.kar'], 'application/octet-stream': ['.als'], 'application/zip': ['.zip'], 'application/pdf': ['.pdf'], 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'], 'application/vnd.recordare.musicxml': ['.musicxml', '.xml', '.mxl'], 'audio/*': ['.wav', '.mp3', '.m4a', '.ogg', '.flac', '.aif', '.aiff'], 'video/*': ['.mp4', '.mov'] } }];
  async function open() {
    if (window.showOpenFilePicker) {
      try {
        const [h] = await window.showOpenFilePicker({ types: openTypes });
        const file = await h.getFile();
        const song = await songZip(file);
        if (song) return (handle = h), song;
        if (isMidi(file)) return midiOf(file);
        if (isScore(file)) return { score: file };
        if (isAudio(file)) return { audio: file };
        const project = SS.normalizeProject(JSON.parse(await file.text()));
        handle = h;
        return project;
      } catch (e) {
        if (e.name === 'AbortError') return null;
        if (e instanceof SyntaxError || e.message.includes('invalide')) throw e;
      }
    }
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json,.mid,.midi,.kar,audio/midi,audio/x-midi,.als,.zip,.pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.musicxml,.xml,.mxl,image/*,application/pdf,.wav,.mp3,.m4a,.ogg,.flac,.aif,.aiff,audio/*,.mp4,.mov,video/*';
      input.onchange = async () => {
        const file = input.files[0];
        if (!file) return resolve(null);
        try {
          const song = await songZip(file);
          if (song) return (handle = null), resolve(song);
          if (isMidi(file)) return resolve(await midiOf(file));
          if (isScore(file)) return resolve({ score: file });
          if (isAudio(file)) return resolve({ audio: file });
          handle = null;
          resolve(SS.normalizeProject(JSON.parse(await file.text())));
        } catch (e) {
          reject(e);
        }
      };
      input.click();
    });
  }

  // le fichier lié à la chanson en cours (js/store.js le retrouve d'une session à l'autre)
  return { save, open, reset: () => (handle = null), current: () => handle, setHandle: (h) => (handle = h) };
})();

/**
 * Groove : décalage (en secondes) d'un pas.
 * Le swing retarde la 2e double-croche (res 16) ou la 2e croche (res 8) de chaque paire.
 * swing = 0.5 : droit ; 0.667 : ternaire (shuffle) ; 0.75 : maximum.
 */
SS.grooveOffset = (p, step, stepDur) => {
  const g = p.groove;
  if (!g || !g.res || g.swing <= 0.5) return 0;
  const group = g.res === 8 ? 4 : 2; // pas par paire swinguée
  const pos = step % group;
  const u = pos / group;
  const swung = u < 0.5 ? u * 2 * g.swing : g.swing + (u - 0.5) * 2 * (1 - g.swing);
  return (swung - u) * group * stepDur;
};

/**
 * Après une augmentation du nombre de mesures : recopie le motif existant
 * (les `oldBars` premières mesures) en boucle dans les nouvelles mesures.
 */
SS.repeatBars = (p, oldBars) => {
  const spb = SS.stepsPerBar(p);
  const oldLen = spb * oldBars;
  const total = SS.totalSteps(p);
  if (oldLen <= 0 || total <= oldLen) return;
  p.tracks.forEach((t) => {
    if (t.type === 'drum') {
      for (let s = oldLen; s < total; s++) {
        t.steps[s] = t.steps[s % oldLen] || 0;
        if (t.shf) {
          // micro-décalage du pas recopié (js/humanize.js, décalage à la main)
          if (t.shf[s % oldLen]) t.shf[s] = t.shf[s % oldLen];
          else delete t.shf[s];
        }
        SS.setDrumRatchet(t, s, SS.drumRatchet(t, s % oldLen));
        SS.setDrumCond(t, s, SS.drumCond(t, s % oldLen));
      }
    } else {
      const src = t.events.filter((e) => e.step < oldLen);
      const copies = [];
      for (let off = oldLen; off < total; off += oldLen) {
        src.forEach((e) => {
          if (e.step + off >= total) return;
          copies.push({ ...e, notes: [...e.notes], step: e.step + off, len: Math.min(e.len, total - (e.step + off)) });
        });
      }
      t.events = src.concat(copies).sort((a, b) => a.step - b.step);
    }
    // automation : les courbes des premières mesures sont recopiées, comme les notes
    if (t.auto)
      for (const lane of Object.values(t.auto))
        for (const k of Object.keys(lane)) if (+k < oldLen) for (let off = oldLen; +k + off < total; off += oldLen) lane[+k + off] = lane[k];
  });
};

/** Vide tout ce qui se trouve après les `keepBars` premières mesures. */
SS.clearAfterBars = (p, keepBars) => {
  const from = SS.stepsPerBar(p) * keepBars;
  p.tracks.forEach((t) => {
    if (t.type === 'drum') {
      for (let s = from; s < t.steps.length; s++) t.steps[s] = 0;
      SS.cleanDrumConds(SS.cleanDrumRatchets(t));
    }
    else t.events = t.events.filter((e) => e.step < from);
    SS.cleanAuto(t, from);
  });
};

/** Longueur (en pas) de la boucle d'une piste : la sienne si elle est définie, sinon celle du projet. */
SS.trackLen = (p, t) => {
  const total = SS.totalSteps(p);
  return t && t.length > 0 ? Math.min(t.length, total) : total;
};

/* ================================================================== */
/* Mode chanson : scènes + arrangement                                 */
/* ================================================================== *
 *
 * project.scenes  : [{ id, name, bars, data: { trackId: { steps, rat?, cond?, auto? } | { events, auto? } }, key?, emotion? }]
 *                   key     : { tonic: "D", mode: "major"|"minor"|"harmonic"|"dorian"|"phrygian"|"lydian"|"mixolydian"|"phrygdom"|"locrian" }
 *                             tonalité ou mode de la scène (facultatif, js/harmony.js)
 *                   emotion : "nostalgie", intention choisie dans la fenêtre Harmo One (facultatif, js/emotions.js)
 *                   mute    : { trackId: true } pistes muettes dans cette scène seulement (notes gardées ; fiche Scène, js/scenesheet.js)
 *                   energy, tension : 1 à 5, voulues pour la scène (facultatif, fiche Scène)
 *                   film    : { emo, ene, ten, at, sync, dlg, hold, harm, dyn, art } passage de l'assistant Musique de film
 *                             dont vient la scène (js/film.js spec, montré dans la fiche Scène)
 *                   looper  : { layers: [{ name, src, tracks: [idPiste] }], set?, named? } couches enregistrées au Looper
 *                             (js/looper.js) ; set : groupe des boucles A, B, C, D ; named : boucle renommée
 *                   wheel   : { same, turn?, wheels: [{ n, on, mute?, hands: [{ ins, off, vol, track }] }] } roues et aiguilles de la
 *                             Rhythm Wheel (js/rhythmwheel.js), une piste par aiguille
 *                   tempo   : BPM propre à la scène (facultatif ; absent = tempo de la chanson, project.tempo). Le tempo
 *                             change net au début de la scène (SS.tempoOf, lu à chaque pas par js/audio.js)
 * project.current : id de la scène en cours d'édition (son contenu vit dans les pistes)
 * project.song    : [{ scene: id, repeat: n, bauto? }]  -- l'arrangement, joué dans l'ordre ;
 *                   bauto : automation par temps (cutoff, résonance, vélocité) de chaque répétition, voir js/beatauto.js
 * project.playMode: 'loop' (boucle la scène en cours) | 'song' (joue l'arrangement)
 * project.songLoop: true pour reboucler la chanson à la fin
 * project.gm      : true en mode General MIDI (seuls les sons GM sont proposés : fenêtre de piste, Band)
 *
 * Les réglages des pistes (son, volume, effets, sound design, longueur) sont communs
 * à toutes les scènes ; seules les notes / pas et le nombre de mesures changent.
 */

const SCENE_NAMES = ['Couplet', 'Refrain', 'Intro', 'Pont', 'Outro'];

/** Copie profonde du contenu musical des pistes (pas + notes). */
SS.snapshotTracks = (p) => {
  const data = {};
  p.tracks.forEach((t) => {
    if (t.type === 'drum') {
      SS.cleanDrumConds(SS.cleanDrumRatchets(t));
      data[t.id] = { steps: [...t.steps] };
      if (t.rat) data[t.id].rat = { ...t.rat };
      if (t.cond) data[t.id].cond = { ...t.cond };
      if (t.shf) data[t.id].shf = { ...t.shf };
    } else data[t.id] = { events: t.events.map((e) => ({ ...e, notes: [...e.notes] })) };
    SS.cleanAuto(t);
    if (t.auto) data[t.id].auto = SS.copyAuto(t.auto);
    if (t.autoLen) data[t.id].autoLen = t.autoLen;
  });
  return data;
};

/** @type {(p: StepSeqProject) => StepSeqScene} */
SS.currentScene = (p) => p.scenes.find((sc) => sc.id === p.current) || p.scenes[0];

const validKey = (k) => !!(k && SS.harmony && SS.harmony.valid(k));
const validEmotion = (e) => typeof e === 'string' && !!(SS.findEmotion && SS.findEmotion(e));

/** La piste `t` est-elle muette dans la scène `sc` (scène en cours par défaut) ? Ses notes restent, elle se tait. */
SS.sceneMuted = (p, t, sc) => {
  sc = sc || (p.scenes && p.scenes.length ? SS.currentScene(p) : null);
  return !!(sc && sc.mute && t && sc.mute[t.id]);
};
/** Tempo joué dans la scène `sc` (scène en cours par défaut) : le sien, sinon celui de la chanson. */
SS.tempoOf = (p, sc) => {
  sc = sc || (p.scenes && p.scenes.length ? SS.currentScene(p) : null);
  return sc && sc.tempo ? sc.tempo : p.tempo;
};
const validTempo = (v) => Number.isFinite(Number(v)) && Number(v) >= 20 && Number(v) <= 300;
/** Passage de film d'une scène (voir project.scenes) : champs connus seulement. */
const cleanFilm = (f) => {
  const lv = (v) => Math.max(1, Math.min(5, Math.round(Number(v)) || 3));
  const o = { emo: String(f.emo).slice(0, 20), ene: lv(f.ene), ten: lv(f.ten), at: Number.isFinite(Number(f.at)) ? Number(f.at) : 0 };
  ['sync', 'dlg', 'hold'].forEach((k) => f[k] && (o[k] = true));
  if (typeof f.harm === 'string') o.harm = f.harm.slice(0, 20);
  if (typeof f.dyn === 'string') o.dyn = f.dyn.slice(0, 4);
  if (Array.isArray(f.art)) o.art = f.art.filter((x) => typeof x === 'string').slice(0, 8);
  return o;
};
const level5 = (v) => (Number.isInteger(v) && v >= 1 && v <= 5 ? v : null);

/**
 * Paroles d'une scène (étape Paroles de l'Assistant, tiroir Paroles de la Grille, téléphone) : { lines: [vers], sung?, track?, every? }.
 * every : pas par vers, quand la mélodie a été créée sur ces vers (js/phonelyrics.js) ; absent : phrases cherchées dans les notes.
 * track : la piste qui les chante (ses notes portent les syllabes, ev.lyric). wiz : écrites par l'Assistant, pas retouchées
 * dans la Grille depuis (js/gridsync.js). Rien d'écrit : null.
 */
SS.cleanSceneLyrics = (ly, trackIds) => {
  if (!ly || typeof ly !== 'object' || !Array.isArray(ly.lines)) return null;
  const lines = ly.lines.slice(0, 64).map((l) => String(l == null ? '' : l).slice(0, 200));
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (!lines.length) return null;
  const o = { lines };
  if (ly.sung) o.sung = true;
  if (ly.wiz === true) o.wiz = true;
  if (Number.isInteger(ly.every) && ly.every >= 8 && ly.every <= 256) o.every = ly.every;
  if (typeof ly.track === 'string' && (!trackIds || trackIds.has(ly.track))) o.track = ly.track;
  return o;
};

/** Tonalité de la scène en cours (ou de la scène `sc`), ou null. */
SS.sceneKey = (p, sc) => {
  sc = sc || (p.scenes && p.scenes.length ? SS.currentScene(p) : null);
  return sc && validKey(sc.key) ? sc.key : null;
};

/**
 * Range le contenu actuel des pistes dans la scène en cours.
 * @param {StepSeqProject} p
 */
SS.commitScene = (p) => {
  if (!p.scenes || !p.scenes.length) return;
  const sc = SS.currentScene(p);
  sc.bars = p.bars;
  sc.data = SS.snapshotTracks(p);
};

/**
 * Passe à une autre scène : son contenu remplace celui des pistes.
 * @param {StepSeqProject} p
 * @param {string} id
 * @param {{ commit?: boolean }} [opts]
 */
SS.loadScene = (p, id, { commit = true } = {}) => {
  const target = p.scenes.find((sc) => sc.id === id);
  if (!target) return;
  if (commit) SS.commitScene(p);
  p.current = target.id;
  p.bars = target.bars || p.bars;
  const n = SS.stepsPerBar(p) * p.bars;
  p.tracks.forEach((t) => {
    const d = (target.data || {})[t.id];
    if (t.type === 'drum') {
      t.steps = d && d.steps ? [...d.steps] : new Array(n).fill(0);
      t.rat = d && d.rat ? { ...d.rat } : undefined;
      t.cond = d && d.cond ? { ...d.cond } : undefined;
      t.shf = d && d.shf ? { ...d.shf } : undefined;
      SS.cleanDrumConds(SS.cleanDrumRatchets(t));
    }
    else t.events = d && d.events ? d.events.map((e) => ({ ...e, notes: [...e.notes] })) : [];
    t.auto = d && d.auto ? SS.copyAuto(d.auto) : undefined;
    t.autoLen = d && d.autoLen ? d.autoLen : undefined;
    SS.cleanAuto(t);
  });
  SS.resizeProject(p);
};

/** Nouvelle scène, vide ou copie de la scène en cours ; retourne son id. */
SS.addScene = (p, { copy = true } = {}) => {
  SS.commitScene(p);
  const used = new Set(p.scenes.map((sc) => sc.name));
  let name = SCENE_NAMES.find((n) => !used.has(n));
  for (let i = p.scenes.length + 1; !name; i++) if (!used.has('Scène ' + i)) name = 'Scène ' + i;
  const sc = {
    id: SS.uid(),
    name,
    bars: p.bars,
    data: copy ? SS.snapshotTracks(p) : {},
  };
  // une copie garde l'harmonie de la scène d'origine ; une scène vide démarre sans (assistant de la fenêtre Harmo One)
  const cur = SS.currentScene(p);
  if (copy && validKey(cur.key)) sc.key = { ...cur.key };
  if (copy && validEmotion(cur.emotion)) sc.emotion = cur.emotion;
  if (copy && cur.grid) sc.grid = JSON.parse(JSON.stringify(cur.grid));
  if (copy && cur.mute) sc.mute = { ...cur.mute };
  if (copy && cur.energy) sc.energy = cur.energy;
  if (copy && cur.tempo) sc.tempo = cur.tempo;
  if (copy && cur.tension) sc.tension = cur.tension;
  if (copy && cur.lyrics) sc.lyrics = JSON.parse(JSON.stringify(cur.lyrics));
  const idx = p.scenes.findIndex((x) => x.id === p.current);
  p.scenes.splice(idx + 1, 0, sc);
  return sc.id;
};

SS.deleteScene = (p, id) => {
  if (p.scenes.length < 2) return false;
  const idx = p.scenes.findIndex((sc) => sc.id === id);
  if (idx < 0) return false;
  const wasCurrent = p.current === id;
  if (!wasCurrent) SS.commitScene(p);
  p.scenes.splice(idx, 1);
  p.song = p.song.filter((b) => b.scene !== id);
  if (!p.song.length) p.song = [{ scene: p.scenes[0].id, repeat: 1 }];
  if (wasCurrent) SS.loadScene(p, p.scenes[Math.max(0, idx - 1)].id, { commit: false });
  return true;
};

/** Durée de l'arrangement : { bars, seconds } */
SS.songLength = (p) => {
  const spb = SS.stepsPerBar(p);
  let bars = 0;
  let seconds = 0;
  p.song.forEach((b) => {
    const sc = p.scenes.find((x) => x.id === b.scene);
    if (!sc) return;
    const n = (sc.id === p.current ? p.bars : sc.bars) * b.repeat;
    bars += n;
    seconds += (n * spb * 60) / SS.tempoOf(p, sc) / 4; // chaque scène à son tempo
  });
  return { bars, seconds };
};

/**
 * Grille d'accords d'une scène (onglet Grille de Harmo One), ou null :
 *   { chords: [{ step, len, degree (0–6), type (SS.CHORDS), acc (−1 | 0 | 1) }],
 *     snap: 'bar'|'half'|'beat', auto: bool,
 *     layers: { bass: { on, gen, dst }, comp: { on, rhythm, dst }, arp: { on, dst } },
 *     sig: { trackId: empreinte des notes écrites par la grille } }  -- piste retouchée à la main → on demande avant d'écraser
 */
SS.normalizeGrid = (g) => {
  if (!g || typeof g !== 'object' || !Array.isArray(g.chords)) return null;
  const types = new Set(SS.CHORDS.map((c) => c.id));
  const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v)) || 0));
  const chords = g.chords
    .filter((c) => c && types.has(c.type))
    .map((c) => ({ step: int(c.step, 0, 4096), len: int(c.len, 1, 4096), degree: int(c.degree, 0, 6), type: c.type, acc: c.acc === 1 || c.acc === -1 ? c.acc : 0, ...(c.bass >= 1 && c.bass <= 11 ? { bass: int(c.bass, 1, 11) } : {}) }));
  const lay = g.layers && typeof g.layers === 'object' ? g.layers : {};
  const layer = (l, extra) => {
    l = l && typeof l === 'object' ? l : {};
    const out = { on: l.on !== false, dst: typeof l.dst === 'string' ? l.dst : '' };
    for (const k of extra) if (typeof l[k] === 'string') out[k] = l[k];
    return out;
  };
  // pédales : une note de basse tenue sous plusieurs accords ; `semi` = demi-tons au-dessus de la tonique de la scène
  const pedals = (Array.isArray(g.pedals) ? g.pedals : [])
    .filter((x) => x && Number.isFinite(Number(x.semi)))
    .map((x) => ({ step: int(x.step, 0, 4096), len: int(x.len, 1, 4096), semi: ((Math.round(Number(x.semi)) % 12) + 12) % 12 }))
    .sort((a, b) => a.step - b.step)
    .filter((x, i, a) => i === 0 || x.step >= a[i - 1].step + a[i - 1].len);
  const sig = {};
  if (g.sig && typeof g.sig === 'object') for (const [k, v] of Object.entries(g.sig)) if (typeof v === 'string') sig[k] = v;
  return {
    chords,
    ...(pedals.length ? { pedals } : {}),
    initialized: g.initialized === true,
    snap: ['bar', 'half', 'beat'].includes(g.snap) ? g.snap : 'bar',
    auto: !!g.auto,
    layers: { bass: layer(lay.bass, ['gen']), comp: layer(lay.comp, ['rhythm']), arp: layer(lay.arp, ['motif']) },
    sig,
  };
};

/** Crée / valide scènes et arrangement (projets anciens : une seule scène « A »). */
SS.normalizeScenes = (p, data = {}) => {
  // couches du Looper (js/looper.js) : seulement celles dont les pistes existent encore
  const trackIds = new Set((p.tracks || []).map((t) => t.id));
  const typeOf = new Map((p.tracks || []).map((t) => [t.id, t.type]));
  const dataOf = (data) =>
    Object.fromEntries(
      Object.entries(data)
        .filter(([, d]) => d && typeof d === 'object')
        .map(([id, d]) => [id, typeOf.has(id) ? cleanSceneData(d, typeOf.get(id)) : d]),
    );
  const looperOf = (lp) => {
    const o = SS.looper.normalize(lp, trackIds);
    return o && o.layers.length ? o : null;
  };
  const wheelOf = (w) => (SS.wheel ? SS.wheel.normalize(w, trackIds) : null); // roues de la Rhythm Wheel (js/rhythmwheel.js)
  const valid = Array.isArray(data.scenes) && data.scenes.length;
  if (valid) {
    p.scenes = data.scenes
      .filter((sc) => sc && typeof sc === 'object')
      .map((sc) => ({
        id: String(sc.id || SS.uid()),
        name: String(sc.name || 'Scène').slice(0, 40),
        bars: Math.min(64, Math.max(1, Math.round(Number(sc.bars)) || p.bars)),
        data: sc.data && typeof sc.data === 'object' ? dataOf(sc.data) : {},
        ...(validKey(sc.key) ? { key: { tonic: sc.key.tonic, mode: sc.key.mode } } : {}),
        ...(typeof sc.sec === 'string' && sc.sec.length < 40 ? { sec: sc.sec } : {}), // section de l'assistant dont vient la scène
        ...(validEmotion(sc.emotion) ? { emotion: sc.emotion } : {}),
        ...(sc.mute && typeof sc.mute === 'object' && Object.keys(sc.mute).some((k) => sc.mute[k] === true)
          ? { mute: Object.fromEntries(Object.keys(sc.mute).filter((k) => sc.mute[k] === true).map((k) => [k, true])) }
          : {}),
        ...(level5(sc.energy) ? { energy: sc.energy } : {}),
        ...(sc.film && typeof sc.film === 'object' && typeof sc.film.emo === 'string' ? { film: cleanFilm(sc.film) } : {}),
        ...(sc.tempo != null && validTempo(sc.tempo) ? { tempo: Math.round(Number(sc.tempo)) } : {}),
        ...(level5(sc.tension) ? { tension: sc.tension } : {}),
        ...(SS.normalizeGrid(sc.grid) ? { grid: SS.normalizeGrid(sc.grid) } : {}),
        ...(SS.looper && looperOf(sc.looper) ? { looper: looperOf(sc.looper) } : {}),
        ...(wheelOf(sc.wheel) ? { wheel: wheelOf(sc.wheel) } : {}),
        ...(SS.cleanSceneLyrics(sc.lyrics, trackIds) ? { lyrics: SS.cleanSceneLyrics(sc.lyrics, trackIds) } : {}),
      }));
  }
  if (!valid) {
    p.scenes = [{ id: SS.uid(), name: 'Couplet', bars: p.bars, data: SS.snapshotTracks(p) }];
    p.current = p.scenes[0].id;
  } else {
    p.current = p.scenes.some((sc) => sc.id === data.current) ? data.current : p.scenes[0].id;
    // les pistes contiennent déjà la scène en cours (enregistrée telle quelle)
    const cur = SS.currentScene(p);
    cur.bars = p.bars;
    cur.data = SS.snapshotTracks(p);
  }
  const ids = new Set(p.scenes.map((sc) => sc.id));
  p.song = Array.isArray(data.song)
    ? data.song
        .filter((b) => b && ids.has(b.scene))
        .map((b) => {
          const o = { scene: b.scene, repeat: Math.min(64, Math.max(1, Math.round(Number(b.repeat) || 1))) };
          // automation par temps (js/beatauto.js), par répétition du bloc
          if (b.bauto && SS.beatAuto) {
            o.bauto = b.bauto;
            SS.beatAuto.clean(o, new Set(p.tracks.map((t) => t.id)));
          }
          return o;
        })
    : [];
  if (!p.song.length) p.song = [{ scene: p.current, repeat: 1 }];
  // anciens fichiers : tonalité et émotion du projet entier → chaque scène qui n'a pas les siennes
  for (const sc of p.scenes) {
    if (!sc.key && validKey(data.key)) sc.key = { tonic: data.key.tonic, mode: data.key.mode };
    if (!sc.emotion && validEmotion(data.emotion)) sc.emotion = data.emotion;
  }
  delete p.key;
  delete p.emotion;
  p.playMode = data.playMode === 'song' ? 'song' : 'loop';
  if (data.gm) p.gm = true; // mode General MIDI : seuls les sons GM sont proposés (fenêtre de piste, Band)
  p.songLoop = !!data.songLoop;
};

/* ================================================================== */
/* Console de mixage : EQ, compresseur, limiteur, panoramique          */
/* ================================================================== */

SS.MIX_DEFAULTS = {
  pan: 0,
  eq: {
    on: false,
    hp: { on: false, f: 40 }, // passe-haut 12 dB/oct
    low: { f: 100, g: 0 }, // shelf grave
    lm: { f: 400, g: 0, q: 1 }, // cloche bas-médium
    hm: { f: 2500, g: 0, q: 1 }, // cloche haut-médium
    high: { f: 8000, g: 0 }, // shelf aigu
  },
  comp: { on: false, th: -18, ratio: 3, att: 0.01, rel: 0.15, knee: 6, makeup: 0 },
  lim: { on: false, ceil: -1, rel: 0.1 },
};
// le Master démarre avec le compresseur « glue » qu'utilisait déjà l'application, plus un limiteur de sécurité
SS.MASTER_DEFAULTS = {
  volume: 0.8,
  mix: {
    ...SS.MIX_DEFAULTS,
    comp: { on: true, th: -10, ratio: 4, att: 0.003, rel: 0.25, knee: 30, makeup: 0 },
    lim: { on: true, ceil: -0.3, rel: 0.08 },
    // filtre VCF du Master (entre l'EQ et le compresseur) : passe-haut + passe-bas résonants, ouverts par défaut
    vcf: { on: false, slope: 12, hp: { f: 20, res: 0 }, lp: { f: 20000, res: 0 } }, // res : pic de résonance en dB,
  },
  // mastering (js/master-dsp.js), après le fader : graves en mono sous `mono` Hz, largeur stéréo des aigus,
  // gain d'entrée `drive` (dB) dans un limiteur à anticipation plafonné à `ceiling` dBTP, relâchement `release` (s)
  mastering: { on: false, drive: 0, ceiling: -1, width: 1, mono: 100, release: 0.12, clip: 0 },
  effects: { on: false, saturation: { on: true, amount: 0.15 }, chorus: { on: true, mix: 0.08 }, reverb: { on: true, mix: 0.05 } },
};

/*
 * Bus d'effets partagés (retours) : chaque piste y envoie une part de son son (track.fx.sendPlate / sendHall /
 * sendEcho). Une seule reverb « plate » (batterie), une « hall » (instruments) et un écho synchronisé au tempo
 * pour tout le morceau : plus cohérent (même espace pour tous) et plus léger qu'une reverb par piste.
 *   size : durée (s) ; predelay : pré-délai (s) ; hp / lp : filtres du retour (Hz) ; level : niveau du retour.
 * Écho (délai à bande) : wow (pleurage / scintillement de la bande, 0..1), drive (saturation dans la boucle, 0..1).
 * « Cosmos » (js/space-dsp.js) : reverb algorithmique longue — decay (s, jusqu'à 60), size (0..1), damp (Hz),
 *   mod (0..1), shimmer (octave réinjectée, 0..1), freeze (la queue tient indéfiniment).
 */
SS.RETURN_DEFAULTS = {
  plate: { size: 1.4, predelay: 0.012, hp: 250, lp: 9000, level: 1 },
  hall: { size: 2.8, predelay: 0.03, hp: 300, lp: 6500, level: 1 },
  echo: { time: '3/16', feedback: 0.32, hp: 250, lp: 4500, level: 1, wow: 0, drive: 0 },
  space: { decay: 12, size: 0.8, predelay: 0.05, damp: 5000, mod: 0.35, shimmer: 0, freeze: false, hp: 180, lp: 9000, level: 1 },
};

const deepMerge = (base, over) => {
  if (!over || typeof over !== 'object') return JSON.parse(JSON.stringify(base));
  const out = Array.isArray(base) ? [] : {};
  for (const k of Object.keys(base)) {
    const b = base[k];
    const o = over[k];
    if (b && typeof b === 'object') out[k] = deepMerge(b, o);
    else out[k] = typeof o === typeof b ? o : b;
  }
  return out;
};

/** Réglages de mixage effectifs d'une piste (valeurs par défaut + ce qui a été changé). */
SS.mixParams = (track) => deepMerge(SS.MIX_DEFAULTS, track && track.mix);
SS.masterParams = (p) => deepMerge(SS.MASTER_DEFAULTS, p && p.master);
SS.returnParams = (p) => deepMerge(SS.RETURN_DEFAULTS, p && p.returns);
const numIn = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
SS.cleanMasterEffects = (value) => {
  const d = SS.MASTER_DEFAULTS.effects;
  const e = deepMerge(d, value);
  return { on: !!e.on,
    saturation: { on: !!e.saturation.on, amount: numIn(e.saturation.amount, 0, 1, d.saturation.amount) },
    chorus: { on: !!e.chorus.on, mix: numIn(e.chorus.mix, 0, 0.5, d.chorus.mix) },
    reverb: { on: !!e.reverb.on, mix: numIn(e.reverb.mix, 0, 0.3, d.reverb.mix) } };
};
SS.cleanMastering = (m) => {
  const d = SS.MASTER_DEFAULTS.mastering;
  const o = deepMerge(d, m);
  return {
    on: !!o.on,
    drive: numIn(o.drive, -24, 24, d.drive),
    ceiling: numIn(o.ceiling, -12, 0, d.ceiling),
    width: numIn(o.width, 0, 2, d.width),
    mono: numIn(o.mono, 0, 300, d.mono),
    release: numIn(o.release, 0.01, 1, d.release),
    clip: numIn(o.clip, 0, 1, d.clip),
  };
};
SS.cleanReturns = (r) => {
  const o = deepMerge(SS.RETURN_DEFAULTS, r);
  for (const [k, d] of Object.entries(SS.RETURN_DEFAULTS)) {
    const x = o[k];
    if (k === 'space') {
      x.decay = numIn(x.decay, 0.5, 60, d.decay);
      x.size = numIn(x.size, 0.1, 1, d.size);
      x.damp = numIn(x.damp, 500, 20000, d.damp);
      x.mod = numIn(x.mod, 0, 1, d.mod);
      x.shimmer = numIn(x.shimmer, 0, 1, d.shimmer);
      x.freeze = !!x.freeze;
    } else if ('size' in d) x.size = numIn(x.size, 0.2, 10, d.size);
    if ('predelay' in d) x.predelay = numIn(x.predelay, 0, k === 'space' ? 0.4 : 0.2, d.predelay);
    if ('feedback' in d) x.feedback = numIn(x.feedback, 0, 1, d.feedback);
    if ('wow' in d) x.wow = numIn(x.wow, 0, 1, d.wow);
    if ('drive' in d) x.drive = numIn(x.drive, 0, 1, d.drive);
    if ('time' in d && !SS.DELAY_TIMES.some((t) => t.id === x.time)) x.time = d.time;
    x.hp = numIn(x.hp, 20, 2000, d.hp);
    x.lp = numIn(x.lp, 500, 20000, d.lp);
    x.level = numIn(x.level, 0, 2, d.level);
  }
  return o;
};

/** Nettoie un bloc de mixage lu dans un fichier (nombres finis, bornes raisonnables). */
SS.cleanMix = (mix, defaults = SS.MIX_DEFAULTS) => {
  const m = deepMerge(defaults, mix);
  const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  m.pan = num(m.pan, -1, 1, 0);
  const e = m.eq;
  e.on = !!e.on;
  e.hp.on = !!e.hp.on;
  e.hp.f = num(e.hp.f, 20, 2000, 40);
  for (const b of ['low', 'lm', 'hm', 'high']) {
    e[b].f = num(e[b].f, 20, 20000, defaults.eq[b].f);
    e[b].g = num(e[b].g, -18, 18, 0);
    if ('q' in e[b]) e[b].q = num(e[b].q, 0.2, 12, 1);
  }
  if (m.vcf) {
    const v = m.vcf;
    v.on = !!v.on;
    v.slope = v.slope === 24 ? 24 : 12;
    v.hp.f = num(v.hp.f, 20, 20000, 20);
    v.lp.f = num(v.lp.f, 20, 20000, 20000);
    v.hp.res = num(v.hp.res, 0, 18, 0);
    v.lp.res = num(v.lp.res, 0, 18, 0);
  }
  const c = m.comp;
  c.on = !!c.on;
  c.th = num(c.th, -60, 0, -18);
  c.ratio = num(c.ratio, 1, 20, 3);
  c.att = num(c.att, 0.0005, 1, 0.01);
  c.rel = num(c.rel, 0.01, 1, 0.15);
  c.knee = num(c.knee, 0, 40, 6);
  c.makeup = num(c.makeup, -12, 24, 0);
  const l = m.lim;
  l.on = !!l.on;
  l.ceil = num(l.ceil, -24, 0, -1);
  l.rel = num(l.rel, 0.01, 1, 0.1);
  return m;
};

SS.dbToGain = (db) => Math.pow(10, db / 20);
SS.gainToDb = (g) => (g <= 0.00001 ? -Infinity : 20 * Math.log10(g));
