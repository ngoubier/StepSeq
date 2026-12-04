/*
 * Phrases d'essai des sons (bouton « Écouter » de la fenêtre des instruments, « ▶ Écouter une phrase » du sound design) :
 * deux mesures de 4/4 sur La mineur puis Fa, jouées comme l'instrument jouerait dans une chanson.
 *
 *   SS.previewPhrase.kindOf(role, sub)   genre de phrase d'un rôle du catalogue (js/catalog.js) et du sous-groupe du son ;
 *   SS.previewPhrase.events(kind, root)  événements { step, len, notes, vel, tie?, art? } en doubles croches ; `root` = Do
 *                                        du registre de l'instrument (octave de sa famille), les notes tombent autour.
 *
 * Fonctions pures, sans DOM ni audio.
 */
window.SS = window.SS || {};
SS.previewPhrase = (() => {
  // genre de phrase par rôle du catalogue
  const ROLE_KIND = {
    bass: 'bass',
    keys: 'chords',
    organ: 'chords',
    guitar: 'strum',
    strings: 'held',
    pads: 'held',
    voices: 'held',
    brass: 'melody',
    winds: 'melody',
    synth: 'melody',
    world: 'melody',
    mallets: 'arp',
    perc: 'arp',
    fx: 'long',
  };
  // sous-groupe du son (meta `sub` des presets du synthé intégré) qui change la phrase
  const SUB_KIND = { arp: 'arp', pluck: 'arp', bass: 'bass' };

  const kindOf = (role, sub) => SUB_KIND[sub] || ROLE_KIND[role] || 'melody';

  // les deux accords, en demi-tons au-dessus du Do du registre : La mineur (un peu sous le Do), puis Fa majeur
  const CHORDS = [
    { root: -3, third: 3 }, // Am
    { root: -7, third: 4 }, // F
  ];
  const triad = (c, base) => [base + c.root, base + c.root + c.third, base + c.root + 7];

  const BUILD = {
    /** Basse : riff en croches (fondamentale, octave, quinte), deux notes liées pour entendre le glide. */
    bass(root) {
      const bars = [
        [[0, 3, 0], [3, 1, 0], [4, 2, 12], [6, 2, 7], [8, 2, 0], [10, 2, 7], [12, 2, 10, 1], [14, 2, 12]],
        [[0, 3, 0], [3, 1, 0], [4, 2, 7], [6, 2, 12], [8, 2, 0], [10, 2, 7], [12, 2, 5, 1], [14, 2, 7]],
      ];
      return bars.flatMap((bar, b) =>
        bar.map(([st, len, iv, tie]) => ({ step: b * 16 + st, len, notes: [root + CHORDS[b].root + iv], vel: st % 4 === 0 ? 0.9 : 0.75, ...(tie ? { tie: true } : {}) }))
      );
    },
    /** Piano, claviers, orgues : accords aux temps 1 et 3, petite mélodie en noires au-dessus. */
    chords(root) {
      const tune = [[9, 12, 16, 14], [12, 9, 12, 17]]; // la, do, mi, ré | do, la, do, fa (au-dessus du Do du registre)
      return CHORDS.flatMap((c, b) => [
        { step: b * 16, len: 8, notes: triad(c, root), vel: 0.7 },
        { step: b * 16 + 8, len: 8, notes: triad(c, root), vel: 0.6 },
        ...tune[b].map((iv, i) => ({ step: b * 16 + i * 4, len: 4, notes: [root + iv], vel: 0.8 })),
      ]);
    },
    /** Guitares : rythmique grattée (bas, haut), étouffée à la fin de la deuxième mesure. */
    strum(root) {
      const rhythm = [[0, 3], [3, 3], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]];
      const shape = (c) => [0, 7, 12, 12 + c.third, 19].map((x) => root - 12 + c.root + x);
      return CHORDS.flatMap((c, b) => rhythm.map(([st, len], i) => ({ step: b * 16 + st, len, notes: shape(c), vel: i % 2 ? 0.7 : 0.82, ...(b && i >= 4 ? { art: 'mute' } : {}) })));
    },
    /** Cordes, nappes, chœurs : accord tenu une mesure entière, enchaîné au suivant. */
    held(root) {
      return CHORDS.map((c, b) => ({ step: b * 16, len: 16, notes: triad(c, root), vel: 0.7, tie: true }));
    },
    /** Cuivres, bois, leads : courte mélodie en La mineur (montée, note longue, notes répétées, retour). */
    melody(root) {
      const a = root - 3;
      const line = [[0, 2, 0], [2, 2, 2], [4, 2, 3], [6, 2, 5], [8, 8, 7], [16, 2, 8], [18, 2, 7], [20, 2, 5], [22, 1, 3], [24, 1, 3], [26, 6, 0]];
      return line.map(([step, len, iv]) => ({ step, len, notes: [a + 12 + iv], vel: step % 8 === 0 ? 0.85 : 0.75 }));
    },
    /** Arpèges, plucks, mallets : doubles croches sur les notes de l'accord. */
    arp(root) {
      const order = [0, 1, 2, 3, 2, 1, 2, 3];
      return CHORDS.flatMap((c, b) => {
        const t = triad(c, root + 12);
        const n = [...t, t[0] + 12];
        return Array.from({ length: 16 }, (_, i) => ({ step: b * 16 + i, len: 1, notes: [n[order[i % 8]]], vel: i % 4 === 0 ? 0.85 : 0.65 }));
      });
    },
    /** Effets et ambiances : une note longue. */
    long(root) {
      return [{ step: 0, len: 32, notes: [root - 3], vel: 0.8 }];
    },
  };

  /** Événements de la phrase `kind` (voir BUILD) autour du Do `root`. */
  const events = (kind, root) => (BUILD[kind] || BUILD.melody)(root);

  /**
   * Notes à jouer : { midi, at (s), dur (s), vel }. `sd` : durée d'une double croche. Les notes liées (tie) touchent
   * la suivante (glide legato, nappes enchaînées) ; les autres sont un peu détachées.
   */
  function notes(kind, root, sd) {
    const out = [];
    events(kind, root).forEach((ev) => {
      const dur = ev.len * sd * (ev.tie ? 1.02 : ev.art === 'mute' ? 0.3 : 0.85);
      ev.notes.forEach((m) => out.push({ midi: m, at: ev.step * sd, dur, vel: ev.vel * (ev.notes.length > 1 ? 0.8 : 1) }));
    });
    return out.sort((a, b) => a.at - b.at);
  }

  return { ROLE_KIND, kindOf, events, notes };
})();
