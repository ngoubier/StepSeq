/*
 * Band : plans de chansons complètes, un par inspiration (js/band-presets.js).
 * Chaque plan est une chanson ORIGINALE « dans l'esprit » du morceau cité : tonalité, tempo, forme,
 * montée d'énergie et rôle des instruments s'en inspirent (analyses publiées : Hooktheory, Wikipedia,
 * MusicRadar, Reverb Machine…), mais les grilles d'accords et les mélodies sont nouvelles et varient
 * d'une chanson à l'autre. Les notes sont écrites par js/bandsong.js.
 *
 * Format :
 *   key : « C minor » ; groove : batterie (js/bandsong.js, G) ; emotion : js/emotions.js ; sc : sidechain basse/nappe sur le kick ; bassShift : basse transposée (12 = une octave plus haut)
 *   sections : { id: { bars, chords, drums, perc?, bass?, pad?, strings?, keys?, guitar?, brass?, arp?, lead?, vox?, sax?, gap?, groove?, name? } }
 *     chords : degrés, une mesure par accord (« i/VII » = deux accords dans la mesure), répétés jusqu'à la fin de la section ;
 *       chiffres romains lus sur le majeur ou le mineur naturel de la tonique (« VI » en mineur = 6e degré abaissé),
 *       altérations explicites pour les emprunts (« bVII » en majeur)
 *     drums : off | hats | light | main | full | drop | break | build ; gap : silence au dernier temps (avant un drop)
 *     bass : whole | 8 | pulse8 | oct | gallop | offbeat | roll | sync | walk
 *     pad, strings, keys, guitar : sustain | swell | pulse8 | block4 | stabs | house | strum | chop | ballad | pluck (ou un arpège)
 *     brass (rôle Cuivres plaqués) : un motif de nappe : brass-tenues | brass-clave | brass-mona | brass-mambo | brass-cierre
 *     horns (musicien Cuivres, section de js/horns.js) : le jeu de la scène : un des 13 jeux de SS.horns.JEUX (sig, rep, uni, contre, coups, temps, antic, ten, swell, pad,
 *       montee, fin, break) ; absent : le premier jeu conseillé (★) pour le nom de la scène
 *   eighths : true si la grille est écrite en croches (une mesure = deux mesures jouées, comme la salsa à 95 = 190) ;
 *     la section de cuivres lit alors ses jeux en croches
 *     arp : up16 | updown16 | up8 | bells | strobe | pluck16 | rise
 *     lead, vox, sax : verse | hook | long | solo | drop | riff | answer | rise
 *     fx (musicien « Effets ») : riser | swell | down
 *     bass aussi : off16 (deux doubles-croches après chaque kick) | drone ; arp aussi : ost16 | dotted ; pad aussi : float
 *     float : intro (ou break) planante — le filtre des nappes s'ouvre lentement (automation)
 *   lu : décalage de niveau par rôle en dB, ajouté à celui du style au mix (ex. { fx: -12 } : effets plus discrets)
 *   tech : techno mélodique — automation des sections (intro planante, montée au passe-haut, drop qui s'ouvre,
 *     outro qui se referme), ratchets et conditions de déclenchement sur la batterie (js/bandsong.js)
 *   form : ordre des sections, « chorus*2 » = deux fois de suite
 *   sections[id].notes : parties écrites { rôle: [{ step, len, notes, vel }] } (pédale, thème, ostinato) ; elles suivent la
 *     tonalité si l'assistant la change (transposées de l'écart de tonique) ; sections[id].auto : courbes de son de la scène
 */
window.SS = window.SS || {};

SS.BandSongs = {
  /* ================= Synthwave ================= */

  // Hi-NRG mélancolique : basse en octaves continue, cloches, voix aiguë et plaintive au refrain
  smalltown: {
    key: 'C minor', groove: 'hinrg', emotion: 'nostalgie',
    sections: {
      intro: { bars: 8, chords: 'i | VII | VI | VII', drums: 'hats', pad: 'swell', arp: 'bells' },
      verse: { bars: 16, chords: 'i | v | VI | iv | i | v | III | VII', drums: 'main', perc: 'main', bass: 'oct', pad: 'sustain', lead: 'verse' },
      chorus: { bars: 8, chords: 'VI | VII | III | i/v', drums: 'full', perc: 'full', bass: 'oct', pad: 'sustain', arp: 'bells', lead: 'hook' },
      bridge: { bars: 8, chords: 'iv | i | iv | V', drums: 'break', bass: 'whole', pad: 'swell', arp: 'bells', lead: 'long' },
      outro: { bars: 8, chords: 'i | VII | VI | VII', drums: 'light', bass: 'oct', pad: 'swell', arp: 'bells', fill: false },
    },
    form: 'intro verse chorus verse chorus bridge chorus*2 outro',
  },

  // Nocturne et menaçant : voix grave (vocodeur) aux couplets, voix claire au refrain, basse en croches
  nightcall: {
    key: 'A minor', groove: 'slow', emotion: 'mystere',
    sections: {
      intro: { bars: 8, chords: 'i | VI | VII | v', drums: 'off', bass: 'whole', pad: 'swell', arp: 'up8' },
      verse: { bars: 16, chords: 'i | VII | VI | VI | iv | v | i | VII', drums: 'main', bass: 'pulse8', pad: 'sustain', vox: 'verse' },
      chorus: { bars: 8, chords: 'VI | III | VII | i', drums: 'full', bass: '8', pad: 'sustain', arp: 'up16', lead: 'hook' },
      solo: { bars: 8, chords: 'iv | i | VI | v', drums: 'main', bass: 'pulse8', pad: 'sustain', lead: 'solo' },
      outro: { bars: 8, chords: 'i | VI | VII | v', drums: 'light', pad: 'swell', arp: 'up8', vox: 'long', fill: false },
    },
    form: 'intro verse chorus verse chorus solo chorus outro',
  },

  // Électro-disco nocturne (dans l'esprit des séquences de Giorgio Moroder, fin des années 70 ; titre, ligne de basse et thème
  // originaux) : basse séquencée en croches piquées sur deux accords (Dm | Am), pédale de La tenue tout le morceau avec une
  // voix qui glisse Fa → Mi, thème en appel (lead Minimoog) et réponse (lead doux) par phrases de quatre mesures, pont
  // B♭ C B♭ C Gm A7 ; le son bouge plus que les notes : filtre et résonance de la basse, écho qui s'ouvre, phaser lent sur le
  // drone (sec.auto : courbes de la scène ; fx : effets des pistes ; sec.notes : parties écrites, voir js/bandsong.js)
  neons: (() => {
    const B = 16;
    const SECTION = (bars, fn) => Array.from({ length: bars }, (_, b) => fn(b)).flat();
    // pédale La2 + La3 tenue toute la scène ; voix du dessus : une note par mesure (Fa4 sur Dm, Mi4 sur Am)
    const drone = (bars, voices) => [{ step: 0, len: bars * B, notes: [45, 57], vel: 0.62 }, ...SECTION(bars, (b) => [{ step: b * B, len: B, notes: [voices[b % voices.length]], vel: 0.5 }])];
    // thème par phrases de 4 mesures : appel (mesures 1-2) au thème, réponse (mesures 3-4) au lead doux
    const CALL = [[0, 2, 69], [2, 2, 72], [4, 4, 74], [8, 2, 72], [10, 2, 69], [12, 4, 65], [16, 12, 64]];
    const ANSWER = [[36, 2, 62], [38, 2, 65], [40, 2, 69], [42, 2, 74], [44, 12, 72], [60, 4, 69]];
    const phrases = (bars, list, oct = false, v = 0.82) =>
      SECTION(bars / 4, (q) => list.map(([st, len, n]) => ({ step: q * 64 + st, len, notes: oct ? [n, n + 12] : [n], vel: v })));
    const DM_AM = 'i | v';
    const PONT = 'VI | VII | VI | VII | iv | V7 | i | i';
    return {
      key: 'D minor', groove: 'hinrg', emotion: 'suspense',
      fx: {
        pad: { phaser: 0.5, phaserSync: 4, phaserDepth: 0.75, phaserCenter: 650, phaserFb: 0.45, phaserStages: 6 },
        bass: { sendEcho: 0.14 },
        lead: { sendEcho: 0.24 },
        vox: { sendEcho: 0.2 },
      },
      sections: {
        intro: { bars: 16, chords: DM_AM, drums: 'light', bass: 'sequence8', pad: 'sustain', fill: false, name: 'Intro',
          notes: { pad: drone(16, [65, 64]) },
          auto: { bass: { filter: [[0, -0.75], [1, -0.45]], res: [[0, 0.15], [1, 0.55]] }, pad: { volume: [[0, 0], [0.5, 0.75], [1, 1]] } } },
        rise: { bars: 16, chords: DM_AM, drums: 'main', bass: 'sequence8', pad: 'sustain', name: 'Montée',
          notes: { pad: drone(16, [65, 64]) },
          auto: { bass: { filter: [[0, -0.6], [0.375, -0.1], [0.5, -0.6], [0.875, -0.05], [1, -0.3]], res: [[0, 0.45]], echo: [[0, 0.05], [1, 0.4]] } } },
        theme: { bars: 16, chords: DM_AM, drums: 'full', bass: 'sequence8', pad: 'sustain', lead: 'hook', vox: 'answer', name: 'Thème',
          notes: { lead: phrases(16, CALL), pad: drone(16, [65, 64]), vox: phrases(16, ANSWER, false, 0.74) },
          auto: { bass: { filter: [[0, -0.3]], res: [[0, 0.35]] } } },
        breath: { bars: 8, chords: DM_AM, drums: 'break', bass: 'sequence8', pad: 'sustain', fx: 'riser', name: 'Respiration',
          notes: { pad: drone(8, [65, 64]) },
          auto: { bass: { filter: [[0, -0.45], [1, -0.2]], res: [[0, 0.65]], echo: [[0, 0.55]] }, pad: { reverb: [[0, 0.5]] } } },
        bridge: { bars: 8, chords: PONT, drums: 'main', bass: 'sequence8', pad: 'sustain', name: 'Pont',
          notes: { pad: drone(8, [65, 64, 65, 64, 62, 64, 65, 65]) },
          auto: { bass: { filter: [[0, -0.3]], res: [[0, 0.3]] } } },
        theme2: { bars: 16, chords: DM_AM, drums: 'full', bass: 'sequence8', pad: 'sustain', lead: 'hook', vox: 'answer', name: 'Thème 2',
          notes: { lead: phrases(16, CALL, true), pad: drone(16, [65, 64]), vox: phrases(16, ANSWER, false, 0.78) },
          auto: { bass: { filter: [[0, 0]], res: [[0, 0.25]] } } },
        outro: { bars: 16, chords: DM_AM, drums: 'light', bass: 'sequence8', pad: 'sustain', fill: false, name: 'Final',
          notes: { pad: drone(16, [65, 64]) },
          auto: { bass: { filter: [[0, -0.15], [1, -0.85]], volume: [[0, 1], [0.6, 1], [1, 0]] }, pad: { filter: [[0, 0], [1, -0.6]] } } },
      },
      form: 'intro rise theme breath bridge theme2 bridge outro',
    };
  })(),

  /* ---------- Synthwave de nuit : cinq morceaux dans l'esprit de Kavinsky et de Justice (titres, grilles, basses, arpèges et
   * thèmes originaux) ----------
   * Ce qui fait leur son : une basse écrite qui roule ou qui pompe (doubles croches en octaves, croches saturées, longues notes
   * Moog), un arpège écrit qui suit les accords, un thème de lead qui se chante (notes de couleur sur les temps forts, glissé),
   * des accords peu nombreux mais choisis : pédale de tonique sous des accords qui bougent, tonique majeure au refrain (I après
   * i), médiante chromatique (Do m → Mi majeur), cycle des quintes baroque, iv mineur emprunté dans le majeur, IV dorien.
   * Batterie : caisse claire gated et tambourin (grooves « outrun », « slow »), ou 909 saturée qui tape (« electro »).
   * seq(mesures, grille, voix, rythme) : rythme = [[pas, durée, indice de la note (ou '*' : tout l'accord), force]] sur une
   * mesure ; une mesure « a/b » partage la mesure en deux ; mel(mesures, phrase, période) : phrase = [[mesure, pas, durée,
   * note, force]], rejouée toutes les `période` pas.
   */
  ...(() => {
    const seq = (bars, chords, V, rhy) => {
      const toks = chords.split('|').map((c) => c.trim());
      const out = [];
      for (let b = 0; b < bars; b++) {
        const parts = toks[b % toks.length].split('/');
        const half = 16 / parts.length;
        rhy.forEach(([st, len, i, v]) => {
          const k = Math.min(parts.length - 1, Math.floor(st / half));
          const voice = V[parts[k]];
          out.push({ step: b * 16 + st, len: Math.min(len, (k + 1) * half - st), notes: i === '*' ? [...voice] : [voice[i]], vel: v });
        });
      }
      return out;
    };
    const mel = (bars, phrase, per) => {
      const out = [];
      for (let at = 0; at < bars * 16; at += per)
        phrase.forEach(([b, st, len, n, v]) => at + b * 16 + st < bars * 16 && out.push({ step: at + b * 16 + st, len, notes: Array.isArray(n) ? n : [n], vel: v || 0.8 }));
      return out;
    };
    const open = (a, b, q = 0.3) => ({ filter: [[0, a], [1, b]], res: [[0, q]] });
    const fadeOut = { volume: [[0, 1], [0.6, 1], [1, 0]] };
    // basses : [fondamentale, octave, quinte] ; rythmes sur une mesure
    // roulement « Miami » : fondamentale, fondamentale, octave, fondamentale… quinte en fin de mesure
    const ROLL16 = Array.from({ length: 16 }, (_, s) => [s, 1, s === 13 ? 2 : s % 4 === 2 ? 1 : 0, s % 4 === 0 ? 0.95 : s % 4 === 2 ? 0.76 : 0.5]);
    const PULSE8 = [[0, 2, 0, 0.92], [2, 2, 0, 0.6], [4, 2, 0, 0.8], [6, 2, 0, 0.6], [8, 2, 0, 0.88], [10, 2, 0, 0.6], [12, 2, 1, 0.76], [14, 2, 0, 0.62]];
    const HOLD = [[0, 16, 0, 0.72]];
    const HOLD_P = [[0, 16, 0, 0.45]]; // intro : la basse arrive à peine
    // Moog lente qui respire : longue note, rebond, octave en appel
    const SLOW = [[0, 6, 0, 0.95], [6, 2, 0, 0.55], [8, 4, 0, 0.8], [12, 2, 1, 0.68], [14, 2, 0, 0.62]];
    // électro : croches qui sautent d'octave, doubles fantômes
    const JT8 = [[0, 2, 0, 0.95], [2, 1, 1, 0.7], [3, 1, 0, 0.48], [4, 2, 0, 0.85], [6, 2, 1, 0.75], [8, 2, 0, 0.9], [10, 1, 1, 0.66], [11, 1, 0, 0.48], [12, 2, 1, 0.85], [14, 2, 0, 0.7]];
    // rebond des années 80 : noire pointée, octave, quinte en passant
    const BOUNCE = [[0, 3, 0, 0.95], [3, 1, 0, 0.5], [4, 2, 1, 0.76], [6, 2, 0, 0.6], [8, 3, 0, 0.9], [11, 1, 2, 0.52], [12, 2, 1, 0.76], [14, 2, 0, 0.6]];
    // disco en doubles : octaves, notes fantômes, quinte qui relance
    const DISCO16 = [[0, 1, 0, 0.95], [2, 1, 1, 0.8], [3, 1, 1, 0.4], [4, 1, 0, 0.7], [6, 1, 1, 0.85], [7, 1, 0, 0.4], [8, 1, 0, 0.9], [10, 1, 1, 0.8], [11, 1, 0, 0.42], [12, 1, 0, 0.7], [13, 1, 2, 0.55], [14, 1, 1, 0.85], [15, 1, 1, 0.4]];
    // arpèges : doubles croches sur cinq notes de l'accord
    const OUT16 = [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 2, 4, 3, 2].map((i, s) => [s, 1, i, s % 4 === 0 ? 0.8 : s % 2 === 0 ? 0.64 : 0.5]);
    const SPARK16 = [0, 2, 4, 2, 1, 3, 4, 3, 0, 2, 4, 2, 1, 3, 4, 3].map((i, s) => [s, 1, i, s % 4 === 0 ? 0.74 : s % 2 === 0 ? 0.58 : 0.46]);
    const UP8 = [0, 1, 2, 3, 4, 3, 2, 1].map((i, k) => [k * 2, 2, i, k % 2 ? 0.55 : 0.72]);
    // orgue baroque en doubles (accords brisés de toccata)
    const TOCCATA = [3, 2, 1, 2, 3, 2, 1, 2, 0, 1, 2, 3, 2, 1, 2, 3].map((i, s) => [s, 1, i, s % 4 === 0 ? 0.9 : 0.7]);
    // stabs syncopés (électro) et stabs disco à contretemps
    const STABS = [[0, 2, '*', 0.95], [3, 1, '*', 0.7], [6, 2, '*', 0.9], [8, 1, '*', 0.6], [10, 2, '*', 0.88], [13, 1, '*', 0.65], [14, 2, '*', 0.8]];
    const OFFSTAB = [[2, 1, '*', 0.8], [3, 1, '*', 0.55], [6, 2, '*', 0.9], [10, 1, '*', 0.8], [11, 1, '*', 0.5], [14, 2, '*', 0.85]];
    const WHOLE = [[0, 16, '*', 0.68]];
    const LEADFX = { sendHall: 0.32, sendEcho: 0.3 };

    // « Autoroute de minuit » (Mi mineur, 118) : couplet sur une pédale de Mi (Do/Mi, Ré/Mi, La m/Mi bougent au-dessus),
    // refrain en Mi MAJEUR (la tonique s'éclaire) qui passe par Do et Ré ; arpège en doubles, basse roulante
    const AU_ARP = { i: [59, 64, 67, 71, 76], 'VI>4': [60, 64, 67, 72, 76], 'VII>2': [62, 66, 69, 74, 78], 'iv>7': [60, 64, 69, 72, 76], V7sus4: [59, 64, 66, 69, 71], V: [59, 63, 66, 71, 75], VImaj7: [60, 64, 67, 71, 76], VII: [62, 66, 69, 74, 78], v7: [59, 62, 66, 69, 74], VI: [60, 64, 67, 72, 76], I: [59, 64, 68, 71, 76], iv: [57, 60, 64, 69, 72] };
    const AU_BASS = { i: [40, 52, 47], 'VI>4': [40, 52, 47], 'VII>2': [40, 52, 47], 'iv>7': [40, 52, 47], V7sus4: [35, 47, 42], V: [35, 47, 42], VImaj7: [36, 48, 43], VI: [36, 48, 43], VII: [38, 50, 45], v7: [35, 47, 42], I: [40, 52, 47], iv: [33, 45, 40] };
    const AU_V = 'i | VI>4 | VII>2 | i | i | VI>4 | iv>7 | V7sus4/V';
    const AU_P = 'VImaj7 | VImaj7 | VII | VII | v7 | v7 | VI | VII';
    const AU_C = 'I | VI | VII | I | I | VI | iv | V7sus4/V';
    const AU_B = 'VImaj7 | VImaj7 | VII | VII | iv | iv | V7sus4 | V';
    const AU_O = 'i | VI>4 | VII>2 | I';
    const AU_LEAD = [[0, 0, 6, 71], [0, 6, 2, 68, 0.7], [0, 8, 8, 71], [1, 0, 6, 72], [1, 6, 10, 76], [2, 0, 8, 78], [2, 8, 4, 76, 0.75], [2, 12, 4, 74, 0.75], [3, 0, 12, 76], [3, 12, 4, 71, 0.7],
      [4, 0, 6, 71], [4, 6, 2, 68, 0.7], [4, 8, 4, 71], [4, 12, 4, 76], [5, 0, 8, 79], [5, 8, 8, 76], [6, 0, 8, 84], [6, 8, 4, 83, 0.75], [6, 12, 4, 81, 0.75], [7, 0, 8, 76], [7, 8, 8, 75]];
    const AU_ECHO = [[0, 0, 12, 71], [2, 0, 8, 78], [2, 8, 8, 76, 0.7], [4, 0, 16, 72], [6, 0, 8, 76], [7, 0, 16, 75]];

    // « Lame de nuit » (Do mineur, 92) : Do m → MI MAJEUR (médiante chromatique : Sol monte à Sol♯, qui devient le La♭ de
    // Fa m) ; basse Moog lente, chœur robot au refrain, thème long en glissé
    const LA_BASS = { i: [36, 48, 43], i9: [36, 48, 43], '#III': [40, 52, 47], iv: [41, 53, 48], iv9: [41, 53, 48], VImaj7: [32, 44, 39], VII: [34, 46, 41], V7sus4: [31, 43, 38], V: [31, 43, 38] };
    const LA_VOX = { iv9: [60, 63, 68], VImaj7: [60, 63, 67], VII: [62, 65, 70], i9: [63, 67, 74], '#III': [64, 68, 71], V7sus4: [62, 65, 72], V: [62, 67, 71] };
    const LA_V = 'i | #III | iv | iv | i | #III | VImaj7 | V7sus4/V';
    const LA_C = 'VImaj7 | VII | i9 | i9 | VImaj7 | VII | #III | V7sus4/V';
    const LA_B = 'iv9 | iv9 | VImaj7 | VImaj7 | #III | #III | V7sus4 | V';
    const LA_THEME = [[0, 0, 4, 72], [0, 4, 4, 75], [0, 8, 8, 79], [1, 0, 12, 80], [1, 12, 4, 71, 0.7], [2, 0, 16, 80], [3, 0, 4, 79, 0.75], [3, 4, 4, 77, 0.75], [3, 8, 8, 72],
      [4, 0, 8, 79], [4, 8, 8, 75], [5, 0, 8, 76], [5, 8, 8, 80], [6, 0, 12, 79], [6, 12, 4, 75, 0.7], [7, 0, 8, 72], [7, 8, 8, 71]];
    const LA_ANSWER = [[0, 0, 8, 79], [1, 0, 12, 77], [2, 0, 16, 74], [4, 0, 8, 84], [4, 8, 8, 79, 0.7], [5, 0, 12, 82], [6, 0, 16, 80], [7, 0, 8, 77], [7, 8, 8, 74, 0.7]];

    // « Couronne d'acier » (Sol mineur, 112) : orgue baroque sur le cycle des quintes (Sol m, Do m, Fa, Si♭, Mi♭, La ø, Ré 7),
    // puis riff de stabs saturés Sol m – Mi♭ – Ré, basse à la fuzz en octaves, thème héroïque de guitare synthé
    const CO_ORG = { i: [55, 58, 62, 67], iv: [55, 60, 63, 67], VII: [53, 57, 60, 65], III: [53, 58, 62, 65], VI: [55, 58, 63, 67], 'iiø': [57, 60, 63, 67], V7: [54, 57, 60, 62], V: [54, 57, 62, 66], iv6: [57, 60, 63, 67] };
    // l'orgue joue l'accord tenu, la toccata une octave au-dessus et la pédale à l'octave grave
    const CO_PED = { i: [43], iv: [36], iv6: [36], VII: [41], III: [46], VI: [39], 'iiø': [45], V7: [38], V: [38] };
    const up12 = (M) => Object.fromEntries(Object.entries(M).map(([k, v]) => [k, v.map((n) => n + 12)]));
    const organ = (bars, chords) => [...seq(bars, chords, CO_ORG, [[0, 16, '*', 0.62]]), ...seq(bars, chords, up12(CO_ORG), TOCCATA), ...seq(bars, chords, CO_PED, [[0, 16, 0, 0.8]])];
    const CO_STAB = { i: [62, 67, 70], VI: [63, 67, 70], V: [62, 66, 69], iv6: [60, 63, 69] };
    const CO_BASS = { i: [31, 43, 38], VI: [39, 51, 46], V: [38, 50, 45], iv6: [36, 48, 43] };
    const CO_VOX = { i: [67, 70, 74], iv: [67, 72, 75], VII: [65, 69, 72], III: [65, 70, 74], VI: [67, 70, 75], 'iiø': [67, 72, 75], V7: [66, 69, 72] };
    const CO_CYCLE = 'i | iv | VII | III | VI | iiø | V7 | i';
    const CO_R = 'i | i | VI | V | i | i | iv6 | V';
    const CO_LEAD = [[0, 0, 4, 79], [0, 4, 4, 74], [0, 8, 4, 70], [0, 12, 4, 74], [1, 0, 8, 79], [1, 8, 4, 81, 0.75], [1, 12, 4, 82], [2, 0, 12, 79], [2, 12, 4, 75, 0.7], [3, 0, 8, 78], [3, 8, 8, 81],
      [4, 0, 4, 82], [4, 4, 4, 79], [4, 8, 4, 74], [4, 12, 4, 79], [5, 0, 12, 86], [5, 12, 4, 84, 0.7], [6, 0, 8, 84], [6, 8, 8, 81], [7, 0, 16, 78]];

    // « Vitesse lumière » (Ré majeur, 104) : Ré maj7 – Fa♯ m7 – Sol maj9 – SOL MINEUR 6 (le iv mineur emprunté, Si → Si♭),
    // refrain qui passe par La/Sol et Si♭ maj7 (le La du thème reste, l'accord change dessous) ; basse qui rebondit
    const VI_ARP = { Imaj7: [62, 66, 69, 73, 78], iii7: [61, 64, 66, 69, 73], IVmaj9: [62, 66, 67, 71, 74], iv6: [62, 64, 67, 70, 74], vi9: [61, 62, 66, 69, 73], ii7: [62, 64, 67, 71, 74], V7sus4: [62, 64, 67, 69, 74], V: [61, 64, 69, 73, 76], IVmaj7: [62, 66, 67, 71, 74], 'V>10': [61, 64, 69, 73, 76], bVImaj7: [62, 65, 69, 70, 74] };
    const VI_BASS = { Imaj7: [38, 50, 45], iii7: [42, 54, 49], IVmaj9: [43, 55, 50], iv6: [43, 55, 50], vi9: [35, 47, 42], ii7: [40, 52, 47], V7sus4: [33, 45, 40], V: [33, 45, 40], IVmaj7: [43, 55, 50], 'V>10': [43, 55, 45], bVImaj7: [34, 46, 41] };
    const VI_V = 'Imaj7 | iii7 | IVmaj9 | iv6 | Imaj7 | vi9 | ii7 | V7sus4/V';
    const VI_C = 'IVmaj7 | V>10 | iii7 | vi9 | IVmaj7 | V>10 | bVImaj7 | V7sus4/V';
    const VI_B = 'IVmaj7 | IVmaj7 | iv6 | iv6 | bVImaj7 | bVImaj7 | V7sus4 | V';
    const VI_LEAD = [[0, 0, 8, 78], [0, 8, 4, 76, 0.7], [0, 12, 4, 74], [1, 0, 12, 76], [1, 12, 4, 73, 0.7], [2, 0, 8, 73], [2, 8, 8, 76], [3, 0, 16, 73],
      [4, 0, 8, 78], [4, 8, 4, 79, 0.75], [4, 12, 4, 81], [5, 0, 12, 81], [5, 12, 4, 76, 0.7], [6, 0, 12, 81], [6, 12, 4, 77, 0.7], [7, 0, 8, 74], [7, 8, 8, 73]];
    // voix « ooh » du couplet : une note par mesure, le La qui monte au Si♭ sur le iv mineur
    const VI_OOH = [[0, 0, 16, 69], [1, 0, 16, 69], [2, 0, 16, 69], [3, 0, 16, 70], [4, 0, 16, 69], [5, 0, 16, 73], [6, 0, 16, 71], [7, 0, 8, 74], [7, 8, 8, 73]];
    // au dernier refrain, la voix tient la note commune pendant que l'accord change dessous
    const VI_OOH2 = [[0, 0, 16, 71], [1, 0, 16, 69], [2, 0, 16, 69], [3, 0, 16, 69], [4, 0, 16, 71], [5, 0, 16, 73], [6, 0, 16, 74], [7, 0, 8, 74], [7, 8, 8, 73]];
    const VI_ECHO = [[0, 0, 16, 78], [2, 0, 16, 74], [4, 0, 12, 81], [4, 12, 4, 77, 0.7], [6, 0, 8, 74], [7, 0, 16, 73]];

    // « Danse des cendres » (Si dorien, 118) : Si m9 – MI 9 (le IV majeur du dorien) – Sol maj7 – Fa♯ 7, refrain qui monte
    // Sol maj7 – La – Ré maj7 – Mi 9 ; basse disco en doubles, stabs à contretemps, lead robot qui descend en séquence
    const DA_BASS = { i9: [35, 47, 42], IV9: [40, 52, 47], VImaj7: [43, 55, 50], V7: [42, 54, 49], VII: [45, 57, 52], IIImaj7: [38, 50, 45], iv7: [40, 52, 47], V7sus4: [42, 54, 49] };
    const DA_STAB = { i9: [62, 66, 69, 73], IV9: [62, 66, 68, 71], VImaj7: [62, 66, 67, 71], V7: [61, 64, 66, 70], VII: [61, 64, 69, 73], IIImaj7: [61, 62, 66, 69], iv7: [62, 64, 67, 71], V7sus4: [61, 64, 66, 71] };
    const DA_VOX = Object.fromEntries(Object.entries(DA_STAB).map(([k, v]) => [k, v.map((n) => n + 12).slice(1)]));
    const DA_R = 'i9 | IV9 | VImaj7 | V7';
    const DA_H = 'VImaj7 | VII | IIImaj7 | IV9';
    const DA_B = 'iv7 | iv7 | VII | VII | VImaj7 | VImaj7 | V7sus4 | V7';
    const DA_HOOK = [[0, 0, 2, 78], [0, 2, 2, 78, 0.6], [0, 4, 2, 79], [0, 6, 4, 78], [0, 12, 4, 74], [1, 0, 2, 76], [1, 2, 2, 76, 0.6], [1, 4, 2, 78], [1, 6, 4, 76], [1, 12, 4, 73],
      [2, 0, 2, 73], [2, 2, 2, 73, 0.6], [2, 4, 2, 74], [2, 6, 4, 73], [2, 12, 4, 69], [3, 0, 4, 71], [3, 4, 4, 74], [3, 8, 8, 78]];

    return {
      autoroute: {
        key: 'E minor', groove: 'outrun', emotion: 'nostalgie', sc: true,
        fx: { arp: { sendEcho: 0.26 }, lead: LEADFX, bass: { sendEcho: 0.06 } },
        sections: {
          intro: { bars: 8, chords: AU_V, drums: 'off', pad: 'swell', arp: 'ost16', fx: 'swell', fill: false, name: 'Intro',
            notes: { arp: seq(8, AU_V, AU_ARP, OUT16) }, auto: { arp: open(-0.75, -0.1, 0.35) } },
          verse: { bars: 16, chords: AU_V, drums: 'main', perc: 'main', bass: 'roll', pad: 'sustain', arp: 'ost16', name: 'Couplet',
            notes: { arp: seq(16, AU_V, AU_ARP, OUT16), bass: seq(16, AU_V, AU_BASS, ROLL16) } },
          pre: { bars: 8, chords: AU_P, drums: 'main', perc: 'main', bass: '8', pad: 'sustain', arp: 'ost16', fx: 'riser', gap: true, name: 'Pré-refrain',
            notes: { arp: seq(8, AU_P, AU_ARP, OUT16), bass: seq(8, AU_P, AU_BASS, PULSE8) }, auto: { arp: open(-0.3, 0.1, 0.3) } },
          chorus: { bars: 16, chords: AU_C, drums: 'full', perc: 'full', bass: 'roll', pad: 'sustain', arp: 'ost16', lead: 'hook', name: 'Refrain',
            notes: { arp: seq(16, AU_C, AU_ARP, OUT16), bass: seq(16, AU_C, AU_BASS, ROLL16), lead: mel(16, AU_LEAD, 128) } },
          break: { bars: 8, chords: AU_B, drums: 'break', bass: 'drone', pad: 'float', lead: 'long', fx: 'swell', fill: false, name: 'Pont',
            notes: { bass: seq(8, AU_B, AU_BASS, HOLD), lead: mel(8, AU_ECHO, 128) } },
          chorus2: { bars: 16, chords: AU_C, drums: 'full', perc: 'full', bass: 'roll', pad: 'sustain', arp: 'ost16', lead: 'hook', name: 'Dernier refrain',
            notes: { arp: seq(16, AU_C, AU_ARP, OUT16), bass: seq(16, AU_C, AU_BASS, ROLL16), lead: mel(16, AU_LEAD, 128) } },
          outro: { bars: 8, chords: AU_O, drums: 'light', pad: 'swell', arp: 'ost16', fill: false, name: 'Fin',
            notes: { arp: seq(8, AU_O, AU_ARP, OUT16) }, auto: { arp: { ...open(0, -0.8, 0.35), ...fadeOut } } },
        },
        form: 'intro verse pre chorus break verse pre chorus2 outro',
      },

      lamedenuit: {
        key: 'C minor', groove: 'slow', emotion: 'mystere', sc: true,
        fx: { lead: { sendHall: 0.3, sendEcho: 0.34 }, vox: { sendEcho: 0.16 }, arp: { sendEcho: 0.24 } },
        sections: {
          intro: { bars: 8, chords: LA_V, drums: 'off', bass: 'whole', pad: 'swell', fx: 'swell', fill: false, name: 'Intro',
            notes: { bass: seq(8, LA_V, LA_BASS, HOLD_P) }, auto: { bass: { ...open(-0.8, -0.35, 0.3), volume: [[0, 0.4], [1, 0.85]] } } },
          verse: { bars: 16, chords: LA_V, drums: 'main', perc: 'main', bass: 'whole', pad: 'sustain', name: 'Couplet',
            notes: { bass: seq(16, LA_V, LA_BASS, SLOW) } },
          theme: { bars: 8, chords: LA_V, drums: 'main', perc: 'main', bass: 'whole', pad: 'sustain', lead: 'long', name: 'Thème',
            notes: { bass: seq(8, LA_V, LA_BASS, SLOW), lead: mel(8, LA_THEME, 128) } },
          chorus: { bars: 16, chords: LA_C, drums: 'full', perc: 'full', bass: '8', pad: 'sustain', vox: 'long', arp: 'up8', lead: 'answer', name: 'Refrain',
            notes: { bass: seq(16, LA_C, LA_BASS, PULSE8), vox: seq(16, LA_C, LA_VOX, WHOLE), lead: mel(16, LA_ANSWER, 128) } },
          bridge: { bars: 8, chords: LA_B, drums: 'break', bass: 'whole', pad: 'float', vox: 'long', fx: 'riser', fill: false, name: 'Pont',
            notes: { bass: seq(8, LA_B, LA_BASS, HOLD), vox: seq(8, LA_B, LA_VOX, WHOLE) } },
          theme2: { bars: 8, chords: LA_V, drums: 'full', perc: 'main', bass: 'whole', pad: 'sustain', lead: 'long', name: 'Thème 2',
            notes: { bass: seq(8, LA_V, LA_BASS, SLOW), lead: mel(8, LA_THEME, 128) } },
          outro: { bars: 8, chords: LA_V, drums: 'light', bass: 'whole', pad: 'swell', fill: false, name: 'Fin',
            notes: { bass: seq(8, LA_V, LA_BASS, HOLD), lead: mel(8, [...LA_THEME.slice(0, 6), [3, 0, 16, 72], [6, 0, 16, 79, 0.6], [7, 0, 16, 74, 0.5]], 128) }, auto: { bass: { filter: [[0, 0], [1, -0.7]], ...fadeOut }, lead: fadeOut } },
        },
        form: 'intro verse theme chorus bridge theme2 chorus outro',
      },

      couronne: {
        key: 'G minor', groove: 'electro', emotion: 'triomphe', sc: true,
        fx: { lead: { sendHall: 0.18, sendEcho: 0.2 }, keys: { sendHall: 0.4 }, vox: { sendHall: 0.3 } },
        sections: {
          intro: { bars: 8, chords: CO_CYCLE, drums: 'off', keys: 'ballad', fill: false, name: 'Intro',
            notes: { keys: organ(8, CO_CYCLE) } },
          riff: { bars: 16, chords: CO_R, drums: 'main', bass: 'jt_hache', brass: 'brass', fx: 'riser', name: 'Riff',
            notes: { bass: seq(16, CO_R, CO_BASS, JT8), brass: seq(16, CO_R, CO_STAB, STABS) }, auto: { brass: open(-0.6, 0, 0.4), bass: open(-0.4, 0, 0.3) } },
          drop: { bars: 16, chords: CO_R, drums: 'full', perc: 'full', bass: 'jt_hache', brass: 'brass', lead: 'hook', name: 'Thème',
            notes: { bass: seq(16, CO_R, CO_BASS, JT8), brass: seq(16, CO_R, CO_STAB, STABS), lead: mel(16, CO_LEAD, 128) } },
          break: { bars: 8, chords: CO_CYCLE, drums: 'break', keys: 'ballad', vox: 'long', fx: 'riser', fill: false, name: 'Coupure',
            notes: { keys: organ(8, CO_CYCLE), vox: seq(8, CO_CYCLE, CO_VOX, WHOLE) } },
          riff2: { bars: 8, chords: CO_R, drums: 'main', bass: 'jt_hache', brass: 'brass', keys: 'ballad', gap: true, name: 'Riff 2',
            notes: { bass: seq(8, CO_R, CO_BASS, JT8), brass: seq(8, CO_R, CO_STAB, STABS), keys: seq(8, CO_R, up12(CO_ORG), TOCCATA) } },
          drop2: { bars: 16, chords: CO_R, drums: 'full', perc: 'full', bass: 'jt_hache', brass: 'brass', lead: 'hook', vox: 'long', name: 'Thème 2',
            notes: { bass: seq(16, CO_R, CO_BASS, JT8), brass: seq(16, CO_R, CO_STAB, STABS), lead: mel(16, CO_LEAD, 128), vox: seq(16, CO_R, { ...CO_VOX, V: CO_VOX.V7, iv6: CO_VOX.iv }, WHOLE) } },
          outro: { bars: 8, chords: CO_R, drums: 'main', bass: 'jt_hache', brass: 'brass', fill: false, name: 'Fin',
            notes: { bass: seq(8, CO_R, CO_BASS, JT8), brass: seq(8, CO_R, CO_STAB, STABS) }, auto: { brass: open(0, -0.85, 0.5), bass: { filter: [[0, 0], [1, -0.7]], ...fadeOut } } },
        },
        form: 'intro riff drop break riff2 drop2 outro',
      },

      vitesse: {
        key: 'D major', groove: 'outrun', emotion: 'espoir', sc: true,
        fx: { arp: { sendEcho: 0.28 }, lead: LEADFX, vox: { sendHall: 0.35, sendEcho: 0.15 } },
        sections: {
          intro: { bars: 8, chords: VI_V, drums: 'off', pad: 'swell', arp: 'ost16', fx: 'swell', fill: false, name: 'Intro',
            notes: { arp: seq(8, VI_V, VI_ARP, SPARK16) }, auto: { arp: open(-0.45, 0.05, 0.3) } },
          verse: { bars: 16, chords: VI_V, drums: 'main', perc: 'main', bass: 'oct', pad: 'sustain', arp: 'ost16', vox: 'long', name: 'Couplet',
            notes: { arp: seq(16, VI_V, VI_ARP, SPARK16), bass: seq(16, VI_V, VI_BASS, BOUNCE), vox: mel(16, VI_OOH, 128) } },
          chorus: { bars: 16, chords: VI_C, drums: 'full', perc: 'full', bass: 'oct', pad: 'sustain', arp: 'ost16', lead: 'hook', name: 'Refrain',
            notes: { arp: seq(16, VI_C, VI_ARP, SPARK16), bass: seq(16, VI_C, VI_BASS, BOUNCE), lead: mel(16, VI_LEAD, 128) } },
          break: { bars: 8, chords: VI_B, drums: 'break', bass: 'drone', pad: 'float', arp: 'up8', lead: 'long', fx: 'riser', fill: false, name: 'Pont',
            notes: { bass: seq(8, VI_B, VI_BASS, HOLD), arp: seq(8, VI_B, VI_ARP, UP8), lead: mel(8, VI_ECHO, 128) } },
          chorus2: { bars: 16, chords: VI_C, drums: 'full', perc: 'full', bass: 'oct', pad: 'sustain', arp: 'ost16', lead: 'hook', vox: 'long', name: 'Dernier refrain',
            notes: { arp: seq(16, VI_C, VI_ARP, SPARK16), bass: seq(16, VI_C, VI_BASS, BOUNCE), lead: mel(16, VI_LEAD, 128), vox: mel(16, VI_OOH2, 128) } },
          outro: { bars: 8, chords: 'Imaj7 | iii7 | IVmaj9 | iv6 | Imaj7 | iii7 | IVmaj9 | Imaj7', drums: 'light', pad: 'swell', arp: 'ost16', fill: false, name: 'Fin',
            notes: { arp: seq(8, 'Imaj7 | iii7 | IVmaj9 | iv6 | Imaj7 | iii7 | IVmaj9 | Imaj7', VI_ARP, SPARK16) }, auto: { arp: { ...open(0, -0.75, 0.3), ...fadeOut } } },
        },
        form: 'intro verse chorus break verse chorus2 outro',
      },

      cendres: {
        key: 'B dorian', groove: 'electro', emotion: 'euphorie', sc: true,
        fx: { lead: { sendEcho: 0.2 }, vox: { sendEcho: 0.18 }, keys: { sendEcho: 0.12 } },
        sections: {
          intro: { bars: 8, chords: DA_R, drums: 'hats', bass: 'disco16', keys: 'stabs', fill: false, name: 'Intro',
            notes: { bass: seq(8, DA_R, DA_BASS, DISCO16), keys: seq(8, DA_R, DA_STAB, OFFSTAB) }, auto: { bass: open(-0.8, -0.3, 0.5), keys: open(-0.85, -0.4, 0.45) } },
          riff: { bars: 16, chords: DA_R, drums: 'main', perc: 'main', bass: 'disco16', keys: 'stabs', fx: 'riser', name: 'Riff',
            notes: { bass: seq(16, DA_R, DA_BASS, DISCO16), keys: seq(16, DA_R, DA_STAB, OFFSTAB) }, auto: { bass: open(-0.3, 0, 0.35), keys: open(-0.4, 0, 0.35) } },
          hook: { bars: 16, chords: DA_H, drums: 'full', perc: 'full', bass: 'disco16', keys: 'stabs', strings: 'sustain', lead: 'hook', name: 'Refrain',
            notes: { bass: seq(16, DA_H, DA_BASS, DISCO16), keys: seq(16, DA_H, DA_STAB, OFFSTAB), lead: mel(16, DA_HOOK, 64) } },
          break: { bars: 8, chords: DA_B, drums: 'break', strings: 'sustain', vox: 'long', fx: 'riser', fill: false, name: 'Coupure',
            notes: { vox: seq(8, DA_B, DA_VOX, WHOLE) }, auto: { strings: open(-0.5, 0, 0.2) } },
          riff2: { bars: 16, chords: DA_R, drums: 'full', perc: 'main', bass: 'disco16', keys: 'stabs', vox: 'long', name: 'Riff 2',
            notes: { bass: seq(16, DA_R, DA_BASS, DISCO16), keys: seq(16, DA_R, DA_STAB, OFFSTAB), vox: seq(16, DA_R, DA_VOX, [[0, 8, '*', 0.66], [8, 8, '*', 0.56]]) } },
          hook2: { bars: 16, chords: DA_H, drums: 'full', perc: 'full', bass: 'disco16', keys: 'stabs', strings: 'sustain', lead: 'hook', vox: 'long', name: 'Dernier refrain',
            notes: { bass: seq(16, DA_H, DA_BASS, DISCO16), keys: seq(16, DA_H, DA_STAB, OFFSTAB), lead: mel(16, DA_HOOK, 64), vox: seq(16, DA_H, DA_VOX, WHOLE) } },
          outro: { bars: 8, chords: DA_R, drums: 'main', bass: 'disco16', keys: 'stabs', fill: false, name: 'Fin',
            notes: { bass: seq(8, DA_R, DA_BASS, DISCO16), keys: seq(8, DA_R, DA_STAB, OFFSTAB) }, auto: { keys: open(0, -0.85, 0.5), bass: { filter: [[0, 0], [1, -0.7]], ...fadeOut } } },
        },
        form: 'intro riff hook break riff2 hook2 outro',
      },
    };
  })(),

  /* ---------- Synthwave en 12/8 : « Ressac de minuit » et « Feux arrière » (modèles originaux) ----------
   * Quatre temps de noire pointée (24 doubles croches par mesure, tempo à la noire : 126 = 84 à la noire pointée).
   * Fa♯ mineur : couplet sur Fa♯ m tenu dont la basse descend (Fa♯, Mi♯, Mi, Ré♯ : la voix qui bouge passe aussi dans
   * l'arpège), puis Ré maj7 et SI MAJEUR (le IV du dorien qui éclaire) ; refrain Ré maj7 – Mi – Fa♯ m9 avec le napolitain
   * Sol maj7 avant Do♯ 7sus4 → Do♯ ; pont sur la médiante chromatique (Fa♯ m ↔ Ré m). Peu rythmé : basse en croches de
   * triolet régulières (1 2 3, 1 2 3…), arpège en croches de triolet, batterie 707 réduite au kick sur 1 et 3 et à la caisse
   * claire sur 2 et 4, sans ghost notes ni roulements (groove « simple » du 12/8, js/bandsong.js), bruit de montée joué
   * doucement. Thème du refrain clairsemé :
   * la 7e majeure, la 9e, la note qui change sous l'accord (Fa♯ → Mi♯ sur Do♯ 7sus4 → Do♯).
   * seq / mel : comme le bloc Kavinsky, mais sur 24 pas par mesure.
   */
  ...(() => {
    const B = 24;
    const seq = (bars, chords, V, rhy) => {
      const toks = chords.split('|').map((c) => c.trim());
      const out = [];
      for (let b = 0; b < bars; b++) {
        const parts = toks[b % toks.length].split('/');
        const half = B / parts.length;
        rhy.forEach(([st, len, i, v]) => {
          const k = Math.min(parts.length - 1, Math.floor(st / half));
          const voice = V[parts[k]];
          out.push({ step: b * B + st, len: Math.min(len, (k + 1) * half - st), notes: i === '*' ? [...voice] : [voice[i]], vel: v });
        });
      }
      return out;
    };
    const mel = (bars, phrase, per) => {
      const out = [];
      for (let at = 0; at < bars * B; at += per)
        phrase.forEach(([b, st, len, n, v]) => at + b * B + st < bars * B && out.push({ step: at + b * B + st, len, notes: [n], vel: v || 0.8 }));
      return out;
    };
    const open = (a, b, q = 0.3) => ({ filter: [[0, a], [1, b]], res: [[0, q]] });
    const fadeOut = { volume: [[0, 1], [0.6, 1], [1, 0]] };
    // basse [fondamentale, octave, quinte] ; dans la descente, la basse suit la note imposée et garde la quinte de Fa♯ m (Do♯)
    const BASS = { i: [42, 54, 49], 'i>11': [41, 53, 49], 'i>10': [40, 52, 49], 'i>9': [39, 51, 49], i9: [42, 54, 49], VImaj7: [38, 50, 45], IV: [35, 47, 42], VII: [40, 52, 47], bIImaj7: [43, 55, 50], V7sus4: [37, 49, 44], V: [37, 49, 44], vi: [38, 50, 45] };
    // arpège : cinq notes par accord, La et Do♯ en commun en haut tant que possible
    const ARP = {
      i: [57, 61, 66, 69, 73], 'i>11': [57, 61, 65, 69, 73], 'i>10': [57, 61, 64, 69, 73], 'i>9': [57, 61, 63, 69, 73], i9: [57, 61, 64, 68, 73],
      VImaj7: [57, 61, 62, 66, 69], IV: [59, 63, 66, 71, 75], VII: [56, 59, 64, 68, 71], bIImaj7: [55, 59, 62, 66, 71],
      V7sus4: [56, 59, 61, 66, 68], V: [56, 61, 65, 68, 73], vi: [57, 62, 65, 69, 74],
    };
    // basse ternaire régulière : trois croches de triolet par temps (1 2 3, 1 2 3…), la fondamentale, appui sur le 1
    const ROLL = [0, 1, 2, 3].flatMap((t) => [[t * 6, 2, 0, t === 0 ? 0.95 : 0.86], [t * 6 + 2, 2, 0, 0.6], [t * 6 + 4, 2, 0, 0.62]]);
    // pont : la basse tient, une relance d'octave au 4e temps
    const HOLD = [[0, 18, 0, 0.78], [18, 6, 1, 0.6]];
    const HOLD_P = [[0, 24, 0, 0.5]];
    // arpège en croches de triolet (trois par temps, comme la basse) : monte, redescend
    const TRI8 = [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 2].map((i, k) => [k * 2, 2, i, k % 3 === 0 ? 0.72 : 0.52]);
    const V = 'i | i>11 | i>10 | i>9 | VImaj7 | VImaj7 | IV | V7sus4/V';
    const C = 'VImaj7 | VII | i9 | i9 | VImaj7 | VII | bIImaj7 | V7sus4/V';
    const P = 'i | vi | i | vi | IV | IV | V7sus4 | V';
    const IN = 'i | i>11 | i>10 | i>9';
    const OUT = 'VImaj7 | VII | i9 | i9';
    // thème du refrain (8 mesures) : la 7e majeure (Do♯ sur Ré), la 9e (Sol♯ sur Fa♯ m), Fa♯ sur Sol maj7, puis la 4e
    // suspendue qui descend d'un demi-ton quand l'accord se résout (Fa♯ → Mi♯) ; du vide entre les phrases pour l'écho
    const HOOK = [[0, 0, 12, 73], [0, 12, 4, 71, 0.7], [0, 16, 8, 69], [1, 0, 10, 71], [1, 10, 2, 73, 0.66], [1, 12, 12, 76],
      [2, 0, 18, 80], [2, 18, 6, 78, 0.7], [3, 0, 18, 76],
      [4, 0, 12, 73], [4, 12, 4, 71, 0.7], [4, 16, 8, 69], [5, 0, 12, 71], [5, 12, 12, 76],
      [6, 0, 18, 78], [6, 18, 6, 74, 0.7], [7, 0, 12, 78], [7, 12, 12, 77]];
    // pont : une note longue par accord, celle qui change quand l'accord bascule (Do♯ sur Fa♯ m, Ré sur Ré m, Ré♯ sur Si)
    const ECHO = [[0, 0, 24, 73], [1, 0, 24, 74, 0.7], [2, 0, 24, 73], [3, 0, 24, 74, 0.7], [4, 0, 36, 75], [6, 0, 24, 78], [7, 0, 24, 77]];

    const ressac = {
      key: 'F♯ minor', groove: 'simple', emotion: 'nostalgie', meter: '12/8', sc: true,
      fx: { arp: { sendEcho: 0.26 }, lead: { sendHall: 0.32, sendEcho: 0.3 }, bass: { sendEcho: 0.05 } },
      lu: { fx: -12 }, // bruit de montée et d'ambiance 12 dB plus bas que le niveau du style
      sections: {
        intro: { bars: 8, chords: IN, drums: 'off', bass: 'drone', pad: 'swell', arp: 'tri8', fx: 'swell', fill: false, name: 'Intro',
          notes: { arp: seq(8, IN, ARP, TRI8), bass: seq(8, IN, BASS, HOLD_P) }, auto: { arp: open(-0.75, -0.1, 0.35), bass: { volume: [[0, 0.3], [1, 0.8]] } } },
        verse: { bars: 16, chords: V, drums: 'main', bass: 'oct16', pad: 'sustain', arp: 'tri8', name: 'Couplet',
          notes: { arp: seq(16, V, ARP, TRI8), bass: seq(16, V, BASS, ROLL) } },
        chorus: { bars: 16, chords: C, drums: 'full', bass: 'oct16', pad: 'sustain', arp: 'tri8', lead: 'hook', name: 'Refrain',
          notes: { arp: seq(16, C, ARP, TRI8), bass: seq(16, C, BASS, ROLL), lead: mel(16, HOOK, 8 * B) } },
        bridge: { bars: 8, chords: P, drums: 'break', bass: 'drone', pad: 'float', arp: 'tri8', lead: 'long', fx: 'riser', fill: false, name: 'Pont',
          notes: { bass: seq(8, P, BASS, HOLD), arp: seq(8, P, ARP, TRI8), lead: mel(8, ECHO, 8 * B) } },
        chorus2: { bars: 16, chords: C, drums: 'full', bass: 'oct16', pad: 'sustain', arp: 'tri8', lead: 'hook', name: 'Dernier refrain',
          notes: { arp: seq(16, C, ARP, TRI8), bass: seq(16, C, BASS, ROLL), lead: mel(16, HOOK, 8 * B) } },
        outro: { bars: 8, chords: OUT, drums: 'main', bass: 'oct16', pad: 'swell', arp: 'tri8', fill: false, name: 'Fin',
          notes: { arp: seq(8, OUT, ARP, TRI8), bass: seq(8, OUT, BASS, ROLL) }, auto: { arp: { ...open(0, -0.8, 0.35), ...fadeOut }, bass: { filter: [[0, 0], [1, -0.7]], ...fadeOut } } },
      },
      form: 'intro verse chorus bridge verse chorus2 outro',
    };
    // « Feux arrière » (Si mineur, 156 à la noire = 104 à la noire pointée) : même basse Moog en triolets et même batterie 707
    // que « Ressac de minuit », plus vite, dans l'esprit de Kavinsky : couplet Si m – Sol maj7 – Mi m – Fa♯ 7sus4 → Fa♯ ;
    // refrain où la tonique passe en SI MAJEUR puis glisse sur RÉ MAJEUR (médiante chromatique : Ré♯ descend à Ré),
    // Sol, La, Mi m6 ; pont sur Mi m9 et Sol maj7 (le Fa♯ tenu change de couleur sous les accords) ; thème qui chante
    const FE_BASS = { i: [35, 47, 42], I: [35, 47, 42], VImaj7: [43, 55, 50], VI: [43, 55, 50], iv: [40, 52, 47], iv6: [40, 52, 47], iv9: [40, 52, 47], V7sus4: [42, 54, 49], V: [42, 54, 49], III: [38, 50, 45], VII: [45, 57, 52] };
    const FE_ARP = {
      i: [59, 62, 66, 71, 74], I: [59, 63, 66, 71, 75], VImaj7: [59, 62, 66, 67, 71], VI: [59, 62, 67, 71, 74], iv: [59, 64, 67, 71, 76],
      iv6: [61, 64, 67, 71, 76], iv9: [59, 64, 66, 67, 71], V7sus4: [61, 64, 66, 71, 73], V: [61, 66, 70, 73, 78], III: [62, 66, 69, 74, 78], VII: [61, 64, 69, 73, 76],
    };
    // arpège en croches de triolet qui part du haut à chaque temps (l'élan de la route), sauf au dernier temps
    const FE_TRI = [4, 2, 0, 3, 1, 2, 4, 2, 0, 1, 2, 3].map((i, k) => [k * 2, 2, i, k % 3 === 0 ? 0.74 : 0.54]);
    const FE_V = 'i | i | VImaj7 | VImaj7 | iv | iv | V7sus4 | V';
    const FE_C = 'I | III | VI | VII | I | III | iv6 | V7sus4/V';
    const FE_P = 'iv9 | iv9 | VImaj7 | VImaj7 | III | III | V7sus4 | V';
    const FE_IN = 'i | VImaj7 | iv | V7sus4/V';
    const FE_OUT = 'i | VImaj7 | iv | I';
    // thème du refrain : Ré♯ (tierce majeure de Si) qui retombe sur Ré quand l'accord passe en Ré majeur, La sur Ré, Sol sur
    // Mi m6, puis la quarte suspendue Si → La♯ sur Fa♯ 7sus4 → Fa♯
    const FE_HOOK = [[0, 0, 12, 75], [0, 12, 6, 73, 0.7], [0, 18, 6, 71], [1, 0, 18, 74], [1, 18, 6, 69, 0.66],
      [2, 0, 12, 71], [2, 12, 12, 74], [3, 0, 18, 76], [3, 18, 6, 73, 0.7],
      [4, 0, 12, 75], [4, 12, 12, 78], [5, 0, 18, 81], [5, 18, 6, 78, 0.7], [6, 0, 12, 79], [6, 12, 12, 76], [7, 0, 12, 71], [7, 12, 12, 70]];
    const FE_ECHO = [[0, 0, 48, 78], [2, 0, 48, 78, 0.72], [4, 0, 36, 81], [6, 0, 24, 76], [7, 0, 24, 73]];

    const feuxarriere = {
      key: 'B minor', groove: 'simple', emotion: 'euphorie', meter: '12/8', sc: true,
      fx: { arp: { sendEcho: 0.24 }, lead: { sendHall: 0.3, sendEcho: 0.28 }, bass: { sendEcho: 0.04 } },
      lu: { fx: -12, arp: 5 }, // arpège 5 dB au-dessus du niveau du style (demande de Nicolas)
      sections: {
        intro: { bars: 8, chords: FE_IN, drums: 'off', bass: 'drone', pad: 'swell', arp: 'tri8', fx: 'swell', fill: false, name: 'Intro',
          notes: { arp: seq(8, FE_IN, FE_ARP, FE_TRI), bass: seq(8, FE_IN, FE_BASS, HOLD_P) }, auto: { arp: open(-0.7, 0, 0.35), bass: { volume: [[0, 0.3], [1, 0.8]] } } },
        verse: { bars: 16, chords: FE_V, drums: 'main', bass: 'oct16', pad: 'sustain', arp: 'tri8', name: 'Couplet',
          notes: { arp: seq(16, FE_V, FE_ARP, FE_TRI), bass: seq(16, FE_V, FE_BASS, ROLL) } },
        chorus: { bars: 16, chords: FE_C, drums: 'full', bass: 'oct16', pad: 'sustain', arp: 'tri8', lead: 'hook', name: 'Refrain',
          notes: { arp: seq(16, FE_C, FE_ARP, FE_TRI), bass: seq(16, FE_C, FE_BASS, ROLL), lead: mel(16, FE_HOOK, 8 * B) } },
        bridge: { bars: 8, chords: FE_P, drums: 'break', bass: 'drone', pad: 'float', arp: 'tri8', lead: 'long', fx: 'riser', fill: false, name: 'Pont',
          notes: { bass: seq(8, FE_P, FE_BASS, HOLD), arp: seq(8, FE_P, FE_ARP, TRI8), lead: mel(8, FE_ECHO, 8 * B) } },
        chorus2: { bars: 16, chords: FE_C, drums: 'full', bass: 'oct16', pad: 'sustain', arp: 'tri8', lead: 'hook', name: 'Dernier refrain',
          notes: { arp: seq(16, FE_C, FE_ARP, FE_TRI), bass: seq(16, FE_C, FE_BASS, ROLL), lead: mel(16, FE_HOOK, 8 * B) } },
        outro: { bars: 8, chords: FE_OUT, drums: 'main', bass: 'oct16', pad: 'swell', arp: 'tri8', fill: false, name: 'Fin',
          notes: { arp: seq(8, FE_OUT, FE_ARP, FE_TRI), bass: seq(8, FE_OUT, FE_BASS, ROLL) }, auto: { arp: { ...open(0, -0.8, 0.35), ...fadeOut }, bass: { filter: [[0, 0], [1, -0.7]], ...fadeOut } } },
      },
      form: 'intro verse chorus bridge verse chorus2 outro',
    };

    return { ressac, feuxarriere };
  })(),

  // Course de nuit à 171 BPM : riff de synthé, refrain euphorique, élan permanent
  blinding: {
    key: 'C minor', groove: 'drive', emotion: 'euphorie',
    sections: {
      intro: { bars: 8, chords: 'i | VI | III | VII', drums: 'light', pad: 'sustain', arp: 'up16', lead: 'riff' },
      verse: { bars: 16, chords: 'iv | i | VI | VII', drums: 'main', perc: 'main', bass: '8', pad: 'pulse8', lead: 'verse' },
      pre: { bars: 8, chords: 'VI | VII | iv | V', drums: 'main', bass: 'whole', pad: 'sustain', lead: 'verse' },
      chorus: { bars: 16, chords: 'VI | III | VII | iv', drums: 'full', perc: 'full', bass: 'oct', pad: 'sustain', arp: 'up16', lead: 'hook' },
      instr: { bars: 8, chords: 'i | VI | III | VII', drums: 'full', bass: 'oct', pad: 'sustain', arp: 'up16', lead: 'riff' },
      outro: { bars: 8, chords: 'i | VI | III | VII', drums: 'off', pad: 'swell', arp: 'up16', fill: false },
    },
    form: 'intro verse pre chorus instr verse pre chorus*2 outro',
  },

  // Froid et hypnotique : riff de basse syncopé, IV majeur emprunté au dorien, pont sur deux accords
  sweetdreams: {
    key: 'C minor', groove: 'synthpop', emotion: 'ambivalence',
    sections: {
      intro: { bars: 8, chords: 'i | VII/VI | i | VII/VI', drums: 'main', bass: 'sync' },
      verse: { bars: 16, chords: 'i | VII/VI | i | v/VI', drums: 'main', bass: 'sync', pad: 'stabs', lead: 'verse' },
      chorus: { bars: 8, chords: 'IV | i | VI | V', drums: 'full', bass: 'sync', pad: 'sustain', strings: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'i | IV7 | i | IV7', drums: 'break', bass: 'whole', strings: 'sustain', lead: 'long' },
      outro: { bars: 8, chords: 'i | VII/VI | i | VII/VI', drums: 'main', bass: 'sync', pad: 'stabs', fill: false },
    },
    form: 'intro verse chorus verse chorus bridge verse chorus outro',
  },

  // Pop lumineuse et rapide : riff de synthé en doubles-croches, refrain qui monte haut
  takeonme: {
    key: 'A major', groove: 'drive', emotion: 'joie',
    sections: {
      intro: { bars: 8, chords: 'vi | IV | I | V', drums: 'main', bass: '8', keys: 'block4', lead: 'riff' },
      verse: { bars: 16, chords: 'ii7 | V | Imaj7 | IVmaj7 | ii7 | V | iii | vi', drums: 'main', bass: '8', keys: 'block4', lead: 'verse' },
      chorus: { bars: 8, chords: 'I | iii | IV | V', drums: 'full', bass: 'oct', pad: 'sustain', keys: 'block4', guitar: 'strum', lead: 'hook' },
      instr: { bars: 8, chords: 'vi | IV | I | V', drums: 'full', bass: '8', keys: 'block4', lead: 'riff' },
      bridge: { bars: 8, chords: 'iii | bVII | iii | bVII | ii | ii | Vsus4 | V', drums: 'break', bass: 'whole', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'vi | IV | I | V', drums: 'light', keys: 'block4', lead: 'riff', fill: false },
    },
    form: 'intro verse chorus instr verse chorus bridge chorus*2 outro',
  },

  // Tension sensuelle : accords piqués à deux notes, dominante majeure qui retient le retour
  taintedlove: {
    key: 'G minor', groove: 'hinrg', emotion: 'suspense',
    sections: {
      intro: { bars: 4, chords: 'i | III | VI | V', drums: 'light', keys: 'stabs' },
      verse: { bars: 16, chords: 'i | III | VI | iv', drums: 'main', bass: 'pulse8', keys: 'stabs', lead: 'verse' },
      chorus: { bars: 8, chords: 'VI | VII | i | V', drums: 'full', bass: '8', keys: 'stabs', pad: 'sustain', lead: 'hook' },
      break: { bars: 8, chords: 'i | i | iv | V', drums: 'break', keys: 'stabs', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'i | III | VI | V', drums: 'main', bass: 'pulse8', keys: 'stabs', fill: false },
    },
    form: 'intro verse chorus verse chorus break chorus*2 outro',
  },

  // Mélancolie dansante : guitare en arpège, accord mineur emprunté sur le 3e degré
  enjoysilence: {
    key: 'C minor', groove: 'hinrg', emotion: 'nostalgie',
    sections: {
      intro: { bars: 8, chords: 'i | VI | iii | VII', drums: 'light', pad: 'swell', guitar: 'pluck' },
      verse: { bars: 16, chords: 'i | iii | VI | VII | i | iii | iv | v', drums: 'main', perc: 'main', bass: '8', pad: 'sustain', lead: 'verse' },
      chorus: { bars: 8, chords: 'VI | VII | i | iv', drums: 'full', perc: 'full', bass: '8', pad: 'sustain', guitar: 'pluck', lead: 'hook' },
      instr: { bars: 8, chords: 'i | iii | VI | VI', drums: 'main', bass: '8', pad: 'sustain', guitar: 'pluck' },
      outro: { bars: 8, chords: 'i | VI | iii | VII', drums: 'break', pad: 'swell', guitar: 'pluck', lead: 'long', fill: false },
    },
    form: 'intro verse chorus instr verse chorus instr outro',
  },

  // Élan obstiné : batterie à toms, cordes piquées, ascension vers le refrain
  runninghill: {
    key: 'C minor', groove: 'tom', emotion: 'espoir',
    sections: {
      intro: { bars: 8, chords: 'VI | VII | i | v', drums: 'main', bass: 'whole', pad: 'sustain' },
      verse: { bars: 16, chords: 'i | VI | VII | i | iv | VI | VII | VII', drums: 'main', bass: 'whole', pad: 'sustain', lead: 'verse' },
      chorus: { bars: 8, chords: 'VI | VII | i | III/VII', drums: 'full', bass: '8', strings: 'pulse8', pad: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'iv | v | VI | VII', drums: 'break', strings: 'swell', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'VI | VII | i | i', drums: 'main', bass: 'whole', pad: 'sustain', strings: 'pulse8', fill: false },
    },
    form: 'intro verse chorus verse chorus bridge chorus*2 outro',
  },

  // Rêve urbain : gros snare, lead « voix » de synthé, sortie en solo de saxophone
  midnightcity: {
    key: 'B minor', groove: 'big', emotion: 'euphorie',
    sections: {
      intro: { bars: 8, chords: 'III | VII | i | VI', drums: 'main', pad: 'sustain', lead: 'hook' },
      verse: { bars: 16, chords: 'i | VI | III | VII | iv | VI | III | V', drums: 'main', bass: 'gallop', pad: 'sustain', lead: 'verse' },
      chorus: { bars: 8, chords: 'VI | III | VII | i', drums: 'full', bass: 'gallop', pad: 'sustain', arp: 'up16', lead: 'hook' },
      break: { bars: 8, chords: 'VI | VII | i | i', drums: 'break', pad: 'swell', lead: 'long' },
      solo: { bars: 16, chords: 'i | VI | III | VII', drums: 'full', bass: 'gallop', pad: 'sustain', arp: 'up16', sax: 'solo' },
    },
    form: 'intro verse chorus verse chorus break chorus solo',
  },

  // Douceur héroïque : arpège continu, voix tendre, harmonie majeure qui s'ouvre
  realhero: {
    key: 'F major', groove: 'softpop', emotion: 'tendresse',
    sections: {
      intro: { bars: 8, chords: 'I | iii | vi | IV', drums: 'off', pad: 'swell', arp: 'up16' },
      verse: { bars: 16, chords: 'I | iii | vi | IV | ii | IV | V | V', drums: 'light', bass: 'whole', pad: 'sustain', arp: 'up16', lead: 'verse' },
      chorus: { bars: 8, chords: 'IV | V | vi | Iadd9', drums: 'full', bass: '8', pad: 'sustain', arp: 'up16', lead: 'hook' },
      bridge: { bars: 8, chords: 'vi | IV | I | Vsus4', drums: 'break', pad: 'swell', arp: 'up8', lead: 'long' },
      outro: { bars: 8, chords: 'I | iii | vi | IV', drums: 'off', pad: 'swell', arp: 'up16', fill: false },
    },
    form: 'intro verse chorus verse chorus bridge chorus outro',
  },

  /* ================= EDM mélodique ================= */

  // Piano house euphorique : montée en caisse claire, silence, drop au lead
  levels: {
    key: 'C♯ minor', groove: 'four', emotion: 'euphorie', sc: true,
    sections: {
      intro: { bars: 8, chords: 'i | VI | III | VII', drums: 'light', keys: 'house' },
      break: { bars: 8, chords: 'VI | VII | i | III', drums: 'off', pad: 'swell', keys: 'sustain', lead: 'long' },
      build: { bars: 8, chords: 'VI | VII | i | III', drums: 'build', keys: 'house', lead: 'rise', gap: true },
      drop: { bars: 16, chords: 'i | VI | III | VII', drums: 'drop', bass: 'offbeat', keys: 'house', pad: 'stabs', lead: 'drop' },
      break2: { bars: 8, chords: 'iv | VI | III | VII', drums: 'break', pad: 'swell', keys: 'sustain', lead: 'long' },
      outro: { bars: 8, chords: 'i | VI | III | VII', drums: 'main', bass: 'offbeat', keys: 'house', fill: false },
    },
    form: 'intro break build drop break2 build drop outro',
  },

  // Hymne de festival : couplet au piano, montée, drop lumineux, cordes au dernier tour
  dywc: {
    key: 'D major', groove: 'four', emotion: 'espoir', sc: true,
    sections: {
      intro: { bars: 8, chords: 'vi | IV | I | V', drums: 'off', keys: 'ballad' },
      verse: { bars: 16, chords: 'vi | IV | I | V | ii | IV | vi | V', drums: 'hats', keys: 'ballad', pad: 'swell', lead: 'verse' },
      build: { bars: 8, chords: 'IV | V | vi | vi', drums: 'build', keys: 'block4', pad: 'sustain', lead: 'rise', gap: true },
      drop: { bars: 16, chords: 'vi | IV | I | V', drums: 'drop', bass: 'offbeat', keys: 'stabs', pad: 'sustain', strings: 'sustain', lead: 'drop' },
      break: { bars: 8, chords: 'IV | I | V | vi', drums: 'off', keys: 'ballad', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'vi | IV | I | V', drums: 'main', bass: 'offbeat', keys: 'stabs', fill: false },
    },
    form: 'intro verse build drop break build drop outro',
  },

  // Folk et house : guitare acoustique au couplet, montée, drop au lead « country »
  wakemeup: {
    key: 'B minor', groove: 'four', emotion: 'espoir', sc: true,
    sections: {
      intro: { bars: 8, chords: 'i | III | VII | VI', drums: 'off', guitar: 'strum' },
      verse: { bars: 16, chords: 'i | III | VII | VI | i | III | VII | VII', drums: 'hats', guitar: 'strum', lead: 'verse' },
      build: { bars: 8, chords: 'VI | VII | i | III', drums: 'build', guitar: 'strum', keys: 'house', lead: 'rise', gap: true },
      drop: { bars: 16, chords: 'i | VI | III | VII', drums: 'drop', bass: 'offbeat', guitar: 'strum', keys: 'house', pad: 'sustain', lead: 'drop' },
      break: { bars: 8, chords: 'VI | III | VII | i', drums: 'off', guitar: 'pluck', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'i | III | VII | VI', drums: 'main', guitar: 'strum', fill: false },
    },
    form: 'intro verse build drop break verse build drop outro',
  },

  // Tropical house : tempo posé, marimba / flûte au drop, tout en douceur
  firestone: {
    key: 'D major', groove: 'tropical', emotion: 'tendresse', sc: true,
    sections: {
      intro: { bars: 8, chords: 'vi | V | IV | V', drums: 'off', keys: 'ballad' },
      verse: { bars: 16, chords: 'vi | V | IV | I | ii | IV | V | V', drums: 'light', perc: 'main', keys: 'ballad', lead: 'verse' },
      build: { bars: 8, chords: 'IV | V | vi | V', drums: 'build', keys: 'block4', pad: 'swell', gap: true },
      drop: { bars: 16, chords: 'vi | V | IV | V', drums: 'drop', perc: 'full', bass: 'walk', keys: 'chop', pad: 'swell', lead: 'drop' },
      break: { bars: 8, chords: 'IV | I | V | vi', drums: 'hats', keys: 'ballad', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'vi | V | IV | V', drums: 'light', perc: 'main', keys: 'chop', fill: false },
    },
    form: 'intro verse build drop break build drop outro',
  },

  // Électro-pop triomphante : septièmes au piano, refrain, montée et drop « big room »
  clarity: {
    key: 'A♭ major', groove: 'four', emotion: 'triomphe', sc: true,
    sections: {
      intro: { bars: 8, chords: 'ii7 | IV | vi7 | V', drums: 'off', keys: 'ballad' },
      verse: { bars: 16, chords: 'ii7 | IV | vi7 | V | ii7 | IV | iii7 | V', drums: 'hats', bass: 'whole', keys: 'ballad', lead: 'verse' },
      chorus: { bars: 8, chords: 'IV | V | vi | iii7', drums: 'main', bass: '8', keys: 'block4', pad: 'sustain', lead: 'hook' },
      build: { bars: 8, chords: 'IV | V | vi | V', drums: 'build', keys: 'block4', arp: 'rise', gap: true },
      drop: { bars: 16, chords: 'ii7 | IV | vi | V', drums: 'drop', bass: 'offbeat', keys: 'stabs', pad: 'sustain', lead: 'drop', arp: 'up16' },
      break: { bars: 8, chords: 'IV | I | V | vi', drums: 'off', keys: 'ballad', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'ii7 | IV | vi7 | V', drums: 'main', bass: 'offbeat', keys: 'block4', fill: false },
    },
    form: 'intro verse chorus build drop break chorus build drop outro',
  },

  // Disco-house d'été : guitare funky en contretemps, drop solaire
  summer: {
    key: 'G major', groove: 'four', emotion: 'joie', sc: true,
    sections: {
      intro: { bars: 8, chords: 'IV | vi | V | ii', drums: 'light', perc: 'main', guitar: 'chop' },
      verse: { bars: 16, chords: 'IV | vi | V | ii | IV | iii | ii | V', drums: 'main', perc: 'main', bass: '8', guitar: 'chop', lead: 'verse' },
      build: { bars: 8, chords: 'IV | V | iii | vi', drums: 'build', guitar: 'chop', pad: 'swell', lead: 'rise', gap: true },
      drop: { bars: 16, chords: 'IV | V | iii | vi', drums: 'drop', perc: 'full', bass: 'offbeat', guitar: 'chop', pad: 'stabs', lead: 'drop' },
      break: { bars: 8, chords: 'ii | IV | I | V', drums: 'break', pad: 'swell', guitar: 'strum', lead: 'long' },
      outro: { bars: 8, chords: 'IV | vi | V | ii', drums: 'main', perc: 'main', guitar: 'chop', fill: false },
    },
    form: 'intro verse build drop verse break build drop outro',
  },

  // Progressive house : très longue montée, arpège qui clignote, drop tardif
  strobe: {
    key: 'A major', groove: 'four', emotion: 'serenite', sc: true,
    sections: {
      intro: { bars: 16, chords: 'vi | IV | I | V | vi | IV | ii | V', drums: 'off', pad: 'swell' },
      theme: { bars: 16, chords: 'vi | IV | I | V | vi | IV | ii | V', drums: 'hats', pad: 'sustain', arp: 'strobe' },
      groove: { bars: 16, chords: 'vi | IV | I | V', drums: 'main', bass: 'offbeat', pad: 'sustain', arp: 'strobe' },
      break: { bars: 16, chords: 'IV | V | iii | vi | IV | V | I | I', drums: 'off', pad: 'swell', arp: 'strobe', lead: 'long' },
      build: { bars: 8, chords: 'IV | V | vi | vi', drums: 'build', pad: 'sustain', arp: 'rise', gap: true },
      drop: { bars: 16, chords: 'vi | IV | I | V', drums: 'drop', bass: 'offbeat', pad: 'sustain', arp: 'strobe', lead: 'hook' },
      outro: { bars: 16, chords: 'vi | IV | I | V', drums: 'light', pad: 'swell', arp: 'strobe', fill: false },
    },
    form: 'intro theme groove break build drop outro',
  },

  // Une seule idée qui grandit : arpège seul, puis nappe, batterie, longue montée, drop final
  opus: {
    key: 'F♯ minor', groove: 'four', emotion: 'triomphe', sc: true,
    sections: {
      intro: { bars: 16, chords: 'i | VI | III | VII | iv | VI | VII | VII', drums: 'off', arp: 'updown16' },
      theme: { bars: 16, chords: 'i | VI | III | VII | iv | VI | VII | VII', drums: 'hats', pad: 'swell', arp: 'updown16' },
      groove: { bars: 16, chords: 'i | VI | III | VII | iv | VI | VII | VII', drums: 'main', bass: 'offbeat', pad: 'sustain', arp: 'updown16' },
      build: { bars: 16, chords: 'iv | VI | VII | VII', drums: 'build', pad: 'sustain', arp: 'rise', gap: true },
      drop: { bars: 32, chords: 'i | VI | III | VII | iv | VI | VII | VII', drums: 'drop', bass: 'roll', pad: 'sustain', arp: 'updown16', lead: 'hook' },
      outro: { bars: 16, chords: 'i | VI | III | VII', drums: 'off', pad: 'swell', arp: 'updown16', fill: false },
    },
    form: 'intro theme groove build drop outro',
  },

  // Mélancolie électronique : piano d'introduction, drop en demi-temps au lead pincé
  faded: {
    key: 'E♭ minor', groove: 'half', emotion: 'tristesse', sc: true,
    sections: {
      intro: { bars: 8, chords: 'i | VI | III | VII', drums: 'off', keys: 'ballad' },
      verse: { bars: 16, chords: 'i | VI | VII | v | i | VI | III | VII', drums: 'off', keys: 'ballad', pad: 'swell', lead: 'verse' },
      build: { bars: 8, chords: 'VI | VII | i | i', drums: 'build', keys: 'block4', pad: 'sustain', lead: 'rise', gap: true },
      drop: { bars: 16, chords: 'VI | VII | i | III', drums: 'drop', bass: 'whole', pad: 'stabs', lead: 'drop' },
      break: { bars: 8, chords: 'iv | VI | VII | i', drums: 'off', keys: 'ballad', lead: 'long' },
      outro: { bars: 8, chords: 'i | VI | III | VII', drums: 'off', keys: 'ballad', pad: 'swell', fill: false },
    },
    form: 'intro verse build drop break build drop outro',
  },

  // Deep house hypnotique : longue respiration, guitare en écho, arpège qui s'épanouit
  innerbloom: {
    key: 'E♭ major', groove: 'deep', emotion: 'serenite', sc: true,
    sections: {
      intro: { bars: 16, chords: 'vi | IV | I | V', drums: 'off', pad: 'swell' },
      groove: { bars: 16, chords: 'vi | IV | I | V', drums: 'light', perc: 'main', bass: 'whole', pad: 'sustain' },
      theme: { bars: 16, chords: 'vi | IV | Imaj7 | Vsus4', drums: 'main', perc: 'main', bass: 'walk', pad: 'sustain', guitar: 'pluck' },
      peak: { bars: 16, chords: 'IV | V | vi | iii', drums: 'full', perc: 'full', bass: 'walk', pad: 'sustain', guitar: 'pluck', arp: 'up16' },
      break: { bars: 16, chords: 'IV | I | V | vi', drums: 'off', pad: 'swell', arp: 'up8' },
      outro: { bars: 16, chords: 'vi | IV | I | V', drums: 'light', perc: 'main', pad: 'swell', guitar: 'pluck', fill: false },
    },
    form: 'intro groove theme peak break theme peak outro',
  },

  /* ================= Ambient ================= */

  // Aéroport sans horloge : nappes qui se chevauchent, piano rare, cloches dans le silence, aucune pulsation
  airports: {
    key: 'C major', groove: 'slow', emotion: 'serenite',
    sections: {
      intro: { bars: 8, chords: 'I | I | vi | vi', drums: 'off', pad: 'swell', arp: 'bells' },
      theme: { bars: 16, chords: 'I | I | IV | IV | vi | vi | V | I', drums: 'off', bass: 'drone', pad: 'sustain', keys: 'ballad', arp: 'bells' },
      bridge: { bars: 8, chords: 'IV | IV | ii | V', drums: 'off', bass: 'whole', pad: 'float', keys: 'pluck', arp: 'dotted' },
      peak: { bars: 16, chords: 'I | vi | IV | I | I | vi | ii | V', drums: 'light', bass: 'drone', pad: 'sustain', keys: 'ballad', arp: 'up8' },
      outro: { bars: 8, chords: 'I | I | IV | I', drums: 'off', pad: 'swell', arp: 'bells', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Piano de velours dans la réverbération : accords doux, une phrase de flûte rare
  pearl: {
    key: 'F major', groove: 'softpop', emotion: 'tendresse',
    sections: {
      intro: { bars: 8, chords: 'I | I | iii | vi', drums: 'off', keys: 'ballad', pad: 'swell' },
      theme: { bars: 16, chords: 'I | iii | vi | IV | I | iii | IV | V', drums: 'hats', perc: 'hats', bass: 'drone', keys: 'ballad', pad: 'sustain', lead: 'long' },
      bridge: { bars: 8, chords: 'vi | vi | IV | IV', drums: 'break', bass: 'whole', keys: 'pluck', pad: 'float', lead: 'long' },
      peak: { bars: 16, chords: 'I | V | vi | iii | IV | I | ii | V', drums: 'light', perc: 'hats', bass: 'whole', keys: 'ballad', pad: 'sustain', lead: 'verse' },
      outro: { bars: 8, chords: 'I | iii | IV | I', drums: 'off', keys: 'ballad', pad: 'swell', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Cassette poussiéreuse : beat tranquille, basse chaude, petit motif de boîte à musique
  roygbiv: {
    key: 'G major', groove: 'half', emotion: 'nostalgie',
    sections: {
      intro: { bars: 8, chords: 'I | I | vi | vi', drums: 'hats', pad: 'swell', arp: 'bells' },
      theme: { bars: 16, chords: 'I | vi | IV | IV | I | vi | ii | V', drums: 'light', bass: 'whole', pad: 'sustain', arp: 'bells', lead: 'long' },
      bridge: { bars: 8, chords: 'IV | IV | vi | vi', drums: 'break', bass: 'drone', pad: 'float', arp: 'dotted' },
      peak: { bars: 16, chords: 'I | vi | IV | V | I | vi | IV | I', drums: 'main', bass: 'whole', pad: 'sustain', arp: 'up8', lead: 'verse' },
      outro: { bars: 8, chords: 'I | vi | IV | I', drums: 'hats', bass: 'drone', pad: 'swell', arp: 'bells', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Chillwave d'aube : arpège doux comme un pas régulier, basse ronde, guitare claire qui rêve
  awalk: {
    key: 'A major', groove: 'half', emotion: 'nostalgie',
    sections: {
      intro: { bars: 8, chords: 'I | I | V | V', drums: 'hats', pad: 'swell', arp: 'up8' },
      theme: { bars: 16, chords: 'I | V | vi | IV | I | V | IV | IV', drums: 'light', bass: 'whole', pad: 'sustain', arp: 'up8', lead: 'long' },
      bridge: { bars: 8, chords: 'vi | vi | IV | V', drums: 'break', bass: 'drone', pad: 'float', arp: 'dotted', lead: 'long' },
      peak: { bars: 16, chords: 'I | V | vi | IV | I | V | vi | V', drums: 'main', bass: 'whole', pad: 'sustain', arp: 'up8', lead: 'verse', guitar: 'pluck' },
      outro: { bars: 8, chords: 'I | V | IV | IV', drums: 'light', bass: 'drone', pad: 'swell', arp: 'bells', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Brume aqueuse : accords égrenés, cloches de verre, grande douceur
  rhubarb: {
    key: 'E♭ major', groove: 'slow', emotion: 'serenite',
    sections: {
      intro: { bars: 8, chords: 'I | I | IV | IV', drums: 'off', pad: 'swell', arp: 'bells' },
      theme: { bars: 16, chords: 'I | iii | IV | IV | vi | vi | V | I', drums: 'hats', perc: 'hats', bass: 'drone', pad: 'sustain', keys: 'ballad', arp: 'bells' },
      bridge: { bars: 8, chords: 'vi | vi | ii | ii', drums: 'off', bass: 'whole', pad: 'float', keys: 'pluck', arp: 'dotted' },
      peak: { bars: 16, chords: 'I | IV | iii | vi | IV | V | I | I', drums: 'light', perc: 'hats', bass: 'whole', pad: 'sustain', keys: 'ballad', arp: 'up8' },
      outro: { bars: 8, chords: 'I | I | IV | I', drums: 'off', pad: 'swell', arp: 'bells', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Piano grave et sub profond : pulsation à peine suggérée, mélancolie lumineuse
  abandon: {
    key: 'E minor', groove: 'deep', emotion: 'tristesse',
    sections: {
      intro: { bars: 8, chords: 'i | i | VI | VI', drums: 'off', keys: 'ballad', pad: 'swell', arp: 'bells' },
      theme: { bars: 16, chords: 'i | VI | III | VII | i | VI | iv | v', drums: 'hats', bass: 'drone', keys: 'ballad', pad: 'sustain', arp: 'bells' },
      bridge: { bars: 8, chords: 'iv | iv | VI | VII', drums: 'break', bass: 'whole', keys: 'pluck', pad: 'float', arp: 'dotted' },
      peak: { bars: 16, chords: 'i | VI | III | VII | iv | VI | VII | VII', drums: 'main', bass: 'whole', keys: 'ballad', pad: 'sustain', arp: 'up8' },
      outro: { bars: 8, chords: 'i | VI | VII | i', drums: 'hats', bass: 'drone', keys: 'ballad', pad: 'swell', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Cordes tenues et piano intime : la lumière monte puis s'éteint
  nearlight: {
    key: 'C♯ minor', groove: 'slow', emotion: 'tristesse',
    sections: {
      intro: { bars: 8, chords: 'i | i | VI | VI', drums: 'off', keys: 'ballad', strings: 'swell', arp: 'bells' },
      theme: { bars: 16, chords: 'i | III | VI | VII | i | III | iv | v', drums: 'off', perc: 'hats', bass: 'drone', keys: 'ballad', strings: 'sustain', pad: 'swell', arp: 'bells' },
      bridge: { bars: 8, chords: 'iv | iv | VI | VII', drums: 'off', bass: 'whole', keys: 'pluck', strings: 'swell', pad: 'float', arp: 'dotted' },
      peak: { bars: 16, chords: 'VI | VII | i | i | iv | VI | VII | VII', drums: 'light', perc: 'hats', bass: 'whole', keys: 'ballad', strings: 'sustain', pad: 'sustain', arp: 'up8' },
      outro: { bars: 8, chords: 'i | VI | VII | i', drums: 'off', keys: 'ballad', strings: 'swell', arp: 'bells', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Trip-hop tendre : piano mélancolique, cordes planantes, beat sourd
  porcelain: {
    key: 'A minor', groove: 'half', emotion: 'nostalgie',
    sections: {
      intro: { bars: 8, chords: 'i | i | VI | VI', drums: 'hats', keys: 'ballad', pad: 'swell' },
      theme: { bars: 16, chords: 'i | VI | III | VII | i | VI | iv | v', drums: 'light', bass: 'whole', keys: 'ballad', pad: 'sustain', lead: 'long' },
      bridge: { bars: 8, chords: 'iv | iv | VI | VII', drums: 'break', bass: 'drone', keys: 'pluck', pad: 'float', arp: 'bells' },
      peak: { bars: 16, chords: 'VI | VII | i | i | VI | VII | III | v', drums: 'main', bass: 'whole', keys: 'ballad', pad: 'sustain', lead: 'verse', arp: 'bells' },
      outro: { bars: 8, chords: 'i | VI | VII | i', drums: 'hats', bass: 'drone', keys: 'ballad', pad: 'swell', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Drone orchestral : très longues tenues, presque sans mouvement, appel lointain
  sotl: {
    key: 'D dorian', groove: 'slow', emotion: 'mystere',
    sections: {
      intro: { bars: 8, chords: 'i | i | IV | IV', drums: 'off', pad: 'float', strings: 'swell', float: true },
      theme: { bars: 16, chords: 'i | i | IV | IV | VII | VII | i | i', drums: 'off', perc: 'hats', bass: 'drone', pad: 'sustain', strings: 'sustain', lead: 'long' },
      bridge: { bars: 8, chords: 'VII | VII | VI | VI', drums: 'off', bass: 'drone', pad: 'float', strings: 'swell', lead: 'long' },
      peak: { bars: 16, chords: 'i | IV | VII | i | i | IV | VI | VII', drums: 'light', perc: 'hats', bass: 'drone', pad: 'sustain', strings: 'sustain', lead: 'long' },
      outro: { bars: 8, chords: 'i | i | IV | i', drums: 'off', pad: 'swell', strings: 'swell', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  // Élévation lente : cordes qui s'ouvrent, vibraphone isolé, puis apaisement
  anending: {
    key: 'D major', groove: 'slow', emotion: 'serenite',
    sections: {
      intro: { bars: 8, chords: 'I | I | IV | IV', drums: 'off', pad: 'swell', arp: 'bells' },
      theme: { bars: 16, chords: 'I | V | vi | IV | I | V | IV | IV', drums: 'off', bass: 'drone', pad: 'sustain', strings: 'swell', arp: 'bells', lead: 'long' },
      bridge: { bars: 8, chords: 'vi | vi | IV | V', drums: 'off', bass: 'whole', pad: 'float', strings: 'swell', arp: 'dotted' },
      peak: { bars: 16, chords: 'I | V | vi | iii | IV | I | V | V', drums: 'light', bass: 'drone', pad: 'sustain', strings: 'sustain', arp: 'up8', lead: 'long' },
      outro: { bars: 8, chords: 'I | IV | I | I', drums: 'off', pad: 'swell', strings: 'swell', arp: 'bells', fill: false },
    },
    form: 'intro theme bridge peak theme outro',
  },

  /* ================= Techno mélodique =================
   * Points communs : filtre qui s'ouvre, montées de 8 ou 16 mesures (passe-haut, bruit blanc, roulement en ratchets,
   * un temps de silence), drops puissants (impact, cymbale, kick 909 plein, basse « et-a » sidechainée, lead et nappe
   * en accords piqués). Chaque morceau a sa forme (intro planante ou intro DJ kick + charleston, drops de 16 à 32
   * mesures, un ou deux breaks, durée de 4 à 6,5 minutes) et sa harmonie (pédale de tonique, phrygien, dorien, vamp à
   * deux accords…). Le dernier drop est toujours le sommet : percussions pleines, arpège ou lead en plus, voix en refrain.
   */

  // Bodzin, ~6 min 30 : intro DJ kick + charleston, harmonie quasi immobile (pédale de tonique), arpège Moog obsédant ; le drop 2 ajoute le lead et le iv
  powersoften: {
    key: 'C♯ minor', groove: 'rolling', emotion: 'mystere', sc: true, tech: true,
    sections: {
      intro: { bars: 32, chords: 'i | i | i | i | i | i | i | VI', drums: 'light', bass: 'drone', pad: 'float', arp: 'dotted', lead: 'long', fx: 'swell', float: true, fill: false },
      groove: { bars: 32, chords: 'i | i | i | VI | i | i | i | VII', drums: 'main', perc: 'main', bass: 'off16', pad: 'sustain', arp: 'ost16', lead: 'long' },
      build: { bars: 16, chords: 'i | i | VI | VI | i | i | iv | VII', drums: 'build', pad: 'sustain', arp: 'ost16', lead: 'rise', fx: 'riser', gap: true },
      drop: { bars: 32, chords: 'i | i | i | VI | i | i | i | VII', drums: 'drop', perc: 'main', bass: 'off16', pad: 'stabs', arp: 'ost16', fx: 'down' },
      break: { bars: 16, chords: 'VI | VI | VII | VII | i | i | i | i', drums: 'off', pad: 'float', arp: 'dotted', lead: 'long', fx: 'swell', float: true, fill: false },
      build2: { bars: 8, chords: 'iv | VI | VII | VII', drums: 'build', pad: 'sustain', arp: 'ost16', lead: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 32, chords: 'i | i | i | VI | i | i | iv | VII', drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', arp: 'ost16', lead: 'drop', fx: 'down' },
      outro: { bars: 32, chords: 'i | i | i | VI | i | i | i | VII', drums: 'light', perc: 'main', bass: 'off16', pad: 'swell', arp: 'ost16', fill: false },
    },
    form: 'intro groove build drop break build2 drop2 outro',
  },

  // Épopée cinématique, ~4 min : chœur, supersaw immense, seconde montée de 16 mesures, drop 2 de 32 mesures avec refrain de voix
  eternity: {
    key: 'C minor', groove: 'rolling', emotion: 'triomphe', sc: true, tech: true,
    sections: {
      intro: { bars: 16, chords: 'i | i | VI | VI | III | III | VII | VII', drums: 'off', pad: 'float', vox: 'long', fx: 'swell', float: true, fill: false },
      theme: { bars: 16, chords: 'i | VI | III | VII', drums: 'hats', bass: 'drone', pad: 'sustain', arp: 'up16', lead: 'long' },
      build: { bars: 8, chords: 'VI | VII | iv | V', drums: 'build', pad: 'sustain', arp: 'rise', lead: 'rise', fx: 'riser', gap: true },
      drop: { bars: 16, chords: 'i | VI | III | VII', drums: 'drop', bass: 'roll', pad: 'stabs', arp: 'up16', lead: 'drop', vox: 'long', fx: 'down' },
      break: { bars: 16, chords: 'VI | III | VII | i | iv | VI | VII | VII', drums: 'off', pad: 'float', vox: 'verse', lead: 'long', fx: 'swell', float: true, fill: false },
      build2: { bars: 16, chords: 'iv | iv | VI | VI | VII | VII | iv | V', drums: 'build', pad: 'sustain', arp: 'rise', lead: 'rise', vox: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 32, chords: 'i | VI | III | VII | i | VI | III | VII | VI | VII | i | i | iv | VI | VII | V', drums: 'drop', perc: 'full', bass: 'roll', pad: 'stabs', arp: 'up16', lead: 'drop', vox: 'hook', fx: 'down' },
      outro: { bars: 8, chords: 'i | VI | III | VII', drums: 'light', bass: 'drone', pad: 'swell', arp: 'up16', fill: false },
    },
    form: 'intro theme build drop break build2 drop2 outro',
  },

  // ARTBAT, ~6 min : intro DJ kick + charleston, couleur phrygienne (♭II) sombre, deux breaks différents (court avec batterie, puis long sans), drop 2 de 32 mesures avec arpège
  upperground: {
    key: 'E minor', groove: 'techno', emotion: 'suspense', sc: true, tech: true,
    sections: {
      intro: { bars: 32, chords: 'i | i | bII | bII | i | i | VII | VII', drums: 'light', pad: 'float', lead: 'long', fx: 'swell', float: true, fill: false },
      groove: { bars: 16, chords: 'i | bII | i | VII', drums: 'main', perc: 'main', bass: 'off16', pad: 'stabs', lead: 'riff' },
      build: { bars: 8, chords: 'iv | iv | bII | VII', drums: 'build', pad: 'sustain', lead: 'riff', fx: 'riser', gap: true },
      drop: { bars: 32, chords: 'i | bII | i | VII | i | bII | VII | VII', drums: 'drop', perc: 'main', bass: 'off16', pad: 'sustain', lead: 'riff', fx: 'down' },
      break: { bars: 8, chords: 'bII | bII | i | i', drums: 'break', pad: 'float', lead: 'riff', fx: 'swell', float: true, fill: false },
      groove2: { bars: 16, chords: 'i | bII | VII | VII', drums: 'main', perc: 'main', bass: 'off16', pad: 'stabs', arp: 'ost16' },
      break2: { bars: 16, chords: 'VI | VII | bII | i', drums: 'off', pad: 'float', lead: 'long', arp: 'dotted', fx: 'swell', float: true, fill: false },
      build2: { bars: 8, chords: 'iv | bII | VII | V', drums: 'build', pad: 'sustain', arp: 'rise', lead: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 32, chords: 'i | bII | i | VII | i | bII | VII | VII | iv | bII | VII | V | i | bII | VII | VII', drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', arp: 'ost16', lead: 'drop', fx: 'down' },
      outro: { bars: 16, chords: 'i | bII | i | VII', drums: 'light', perc: 'main', bass: 'off16', lead: 'riff', fill: false },
    },
    form: 'intro groove build drop break groove2 break2 build2 drop2 outro',
  },

  // Monolink, ~4 min 20 : voix grave et guitare réverbérée, vamp dorien i–IV, drop 2 plus dense (guitare, refrain de voix, percussions pleines)
  returntooz: {
    key: 'D dorian', groove: 'rolling', emotion: 'melancolie', sc: true, tech: true,
    sections: {
      intro: { bars: 16, chords: 'i | i | IV | IV | i | i | IV | IV', drums: 'off', pad: 'float', guitar: 'pluck', vox: 'long', fx: 'swell', float: true, fill: false },
      verse: { bars: 16, chords: 'i | IV | i | IV', drums: 'main', perc: 'main', bass: 'off16', pad: 'sustain', guitar: 'pluck', vox: 'verse' },
      build: { bars: 8, chords: 'VII | VII | i | i', drums: 'build', pad: 'sustain', lead: 'rise', fx: 'riser', gap: true },
      drop: { bars: 16, chords: 'i | IV | VII | IV', drums: 'drop', perc: 'main', bass: 'roll', pad: 'stabs', lead: 'drop', fx: 'down' },
      break: { bars: 24, chords: 'IV | i | IV | VII | IV | i | VI | VII', drums: 'off', pad: 'float', guitar: 'pluck', vox: 'long', fx: 'swell', float: true, fill: false },
      build2: { bars: 16, chords: 'i | i | IV | IV | VII | VII | VI | V', drums: 'build', pad: 'sustain', lead: 'rise', vox: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 24, chords: 'i | IV | VII | IV | i | IV | VI | VII | IV | i | VII | v', drums: 'drop', perc: 'full', bass: 'roll', pad: 'stabs', guitar: 'pluck', lead: 'drop', vox: 'hook', fx: 'down' },
      outro: { bars: 16, chords: 'i | IV | i | IV', drums: 'light', pad: 'swell', guitar: 'pluck', vox: 'long', fill: false },
    },
    form: 'intro verse build drop break build2 drop2 outro',
  },

  // Chanson tendre posée sur la techno, ~4 min : piano, voix, harmonie i–iv–i–v puis refrain qui s'envole ; seconde montée de 16 mesures, drop 2 de 32 mesures
  allthatmatters: {
    key: 'A minor', groove: 'rolling', emotion: 'tendresse', sc: true, tech: true,
    sections: {
      intro: { bars: 16, chords: 'i | i | iv | iv | i | i | v | v', drums: 'off', pad: 'float', keys: 'ballad', fx: 'swell', float: true, fill: false },
      verse: { bars: 16, chords: 'i | iv | i | v | i | iv | i | v', drums: 'main', bass: 'offbeat', pad: 'sustain', keys: 'block4', vox: 'verse' },
      build: { bars: 8, chords: 'VI | VII | III | III', drums: 'build', pad: 'sustain', keys: 'block4', vox: 'rise', fx: 'riser', gap: true },
      drop: { bars: 16, chords: 'VI | III | VII | i', drums: 'drop', bass: 'off16', pad: 'stabs', keys: 'block4', arp: 'up16', vox: 'hook', fx: 'down' },
      break: { bars: 8, chords: 'iv | i | VI | VII', drums: 'off', pad: 'float', keys: 'ballad', vox: 'long', fx: 'swell', float: true, fill: false },
      build2: { bars: 16, chords: 'iv | iv | i | i | VI | VI | VII | VII', drums: 'build', pad: 'sustain', keys: 'block4', vox: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 32, chords: 'VI | III | VII | i | VI | III | VII | i | iv | VI | VII | VII | VI | III | VII | i', drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', keys: 'block4', arp: 'up16', lead: 'drop', vox: 'hook', fx: 'down' },
      outro: { bars: 8, chords: 'i | VI | III | VII', drums: 'light', pad: 'swell', keys: 'ballad', fill: false },
    },
    form: 'intro verse build drop break build2 drop2 outro',
  },

  // Brejcha, ~4 min 50 : high-tech minimal, vamp à deux accords i–VI, UN seul grand break long puis UN grand drop en deux temps (lead, puis voix et percussions pleines)
  gravity: {
    key: 'E minor', groove: 'minimal', emotion: 'serenite', sc: true, tech: true,
    sections: {
      intro: { bars: 16, chords: 'i | VI | i | VI', drums: 'hats', pad: 'float', vox: 'long', fx: 'swell', float: true, fill: false },
      groove: { bars: 32, chords: 'i | VI | i | VI', drums: 'main', bass: 'off16', pad: 'stabs', lead: 'riff' },
      break: { bars: 24, chords: 'VI | VII | III | i | VI | VII | III | III', drums: 'off', pad: 'float', vox: 'verse', fx: 'swell', float: true, fill: false },
      build: { bars: 16, chords: 'iv | iv | VI | VI | iv | VI | VII | VII', drums: 'build', pad: 'sustain', lead: 'rise', fx: 'riser', gap: true },
      drop: { bars: 32, chords: 'i | VI | i | VII', drums: 'drop', bass: 'off16', pad: 'sustain', lead: 'riff', fx: 'down' },
      drop2: { bars: 16, chords: 'i | VI | III | VII', drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', lead: 'drop', vox: 'answer', fx: 'down' },
      outro: { bars: 16, chords: 'i | VI | i | VI', drums: 'light', bass: 'off16', lead: 'riff', fill: false },
    },
    form: 'intro groove break build drop drop2 outro',
  },

  // Hymne berlinois, ~4 min 30 : voix chaleureuse, synthé qui monte, nappe lumineuse ; couplet de 32 mesures, drop 2 avec percussions pleines et iv/v en fin de boucle
  skyandsand: {
    key: 'F minor', groove: 'minimal', emotion: 'nostalgie', sc: true, tech: true,
    sections: {
      intro: { bars: 16, chords: 'VI | VI | III | III | VII | VII | i | i', drums: 'off', pad: 'float', arp: 'dotted', lead: 'long', fx: 'swell', float: true, fill: false },
      verse: { bars: 32, chords: 'VI | III | VII | i | VI | III | VII | i | VI | III | iv | v | VI | III | VII | i', drums: 'main', bass: 'off16', pad: 'sustain', arp: 'up8', vox: 'verse' },
      build: { bars: 8, chords: 'iv | VI | VII | VII', drums: 'build', pad: 'sustain', arp: 'rise', lead: 'rise', fx: 'riser', gap: true },
      drop: { bars: 16, chords: 'VI | III | VII | i', drums: 'drop', bass: 'off16', pad: 'stabs', arp: 'up16', lead: 'drop', vox: 'hook', fx: 'down' },
      break: { bars: 16, chords: 'iv | iv | i | i | VI | VI | VII | VII', drums: 'off', pad: 'float', arp: 'dotted', vox: 'long', fx: 'swell', float: true, fill: false },
      build2: { bars: 16, chords: 'iv | VI | iv | VII | iv | VI | VII | V', drums: 'build', pad: 'sustain', arp: 'rise', lead: 'rise', vox: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 24, chords: 'VI | III | VII | i | VI | III | VII | i | iv | VI | VII | v', drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', arp: 'up16', lead: 'drop', vox: 'hook', fx: 'down' },
      outro: { bars: 16, chords: 'VI | III | VII | i', drums: 'light', bass: 'off16', pad: 'swell', arp: 'up8', fill: false },
    },
    form: 'intro verse build drop break build2 drop2 outro',
  },

  // Beyer & Skils, ~6 min : techno de festival, intro DJ kick + charleston, pédale de tonique en i, longues montées ; le drop 2 apporte le lead, le refrain de voix et un iv
  yourmind: {
    key: 'B minor', groove: 'techno', emotion: 'suspense', sc: true, tech: true,
    sections: {
      intro: { bars: 32, chords: 'i | i | i | i | i | i | VI | VI', drums: 'light', pad: 'float', vox: 'long', fx: 'swell', float: true, fill: false },
      groove: { bars: 32, chords: 'i | i | i | VI | i | i | i | VII', drums: 'full', perc: 'main', bass: 'off16', pad: 'stabs', vox: 'answer' },
      build: { bars: 8, chords: 'iv | iv | VI | VII', drums: 'build', pad: 'sustain', lead: 'rise', vox: 'answer', fx: 'riser', gap: true },
      drop: { bars: 32, chords: 'i | i | i | VII | i | i | i | VI', drums: 'drop', perc: 'main', bass: 'roll', pad: 'stabs', lead: 'riff', vox: 'answer', fx: 'down' },
      break: { bars: 16, chords: 'VI | VII | i | i', drums: 'off', pad: 'float', lead: 'long', fx: 'swell', float: true, fill: false },
      build2: { bars: 16, chords: 'iv | iv | VI | VI | iv | VI | VII | V', drums: 'build', pad: 'sustain', lead: 'rise', vox: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 32, chords: 'i | VI | i | VII | i | VI | iv | VII', drums: 'drop', perc: 'full', bass: 'roll', pad: 'stabs', arp: 'ost16', lead: 'drop', vox: 'hook', fx: 'down' },
      outro: { bars: 24, chords: 'i | i | i | VI', drums: 'light', perc: 'main', bass: 'off16', fill: false },
    },
    form: 'intro groove build drop break build2 drop2 outro',
  },

  // Âme, ~6 min 30 : deep techno, dorien (i7 et IV majeur), riff de basse hypnotique, intro DJ kick + charleston ; le drop 2 (nouveau) ajoute le lead, le VII et les percussions pleines
  rej: {
    key: 'C♯ dorian', groove: 'deep', emotion: 'mystere', sc: true, tech: true,
    sections: {
      intro: { bars: 32, chords: 'i7 | i7 | IV | IV | i7 | i7 | VII | VII', drums: 'light', pad: 'float', arp: 'dotted', lead: 'long', fx: 'swell', float: true, fill: false },
      groove: { bars: 32, chords: 'i7 | IV | i7 | IV', drums: 'main', perc: 'main', bass: 'off16', pad: 'stabs' },
      theme: { bars: 16, chords: 'i7 | IV | VII | i7 | iv | IV | VII | VII', drums: 'full', perc: 'full', bass: 'off16', pad: 'stabs', arp: 'ost16', lead: 'verse' },
      build: { bars: 8, chords: 'iv | v | VI | VII', drums: 'build', pad: 'sustain', arp: 'ost16', fx: 'riser', gap: true },
      drop: { bars: 32, chords: 'i7 | IV | i7 | IV', drums: 'drop', perc: 'main', bass: 'off16', pad: 'stabs', arp: 'ost16', fx: 'down' },
      break: { bars: 16, chords: 'VI | VII | i7 | IV', drums: 'off', pad: 'float', arp: 'dotted', lead: 'long', fx: 'swell', float: true, fill: false },
      build2: { bars: 16, chords: 'IV | IV | VII | VII | iv | IV | VII | v', drums: 'build', pad: 'sustain', arp: 'ost16', lead: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 32, chords: 'i7 | IV | i7 | IV | i7 | IV | VII | IV', drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', arp: 'ost16', lead: 'drop', fx: 'down' },
      outro: { bars: 16, chords: 'i7 | IV | i7 | IV', drums: 'light', perc: 'main', bass: 'off16', pad: 'stabs', fill: false },
    },
    form: 'intro groove theme build drop break build2 drop2 outro',
  },

  // Piano néo-classique et cordes sur un beat minimal, ~4 min 40 : lumineux, retenu ; drop 2 (24 mesures) où tout s'ouvre : accords piqués au piano, percussions pleines, lead
  blurred: {
    key: 'E major', groove: 'minimal', emotion: 'espoir', sc: true, tech: true,
    sections: {
      intro: { bars: 16, chords: 'vi | vi | IV | IV | I | I | V | V', drums: 'off', pad: 'float', keys: 'ballad', strings: 'swell', fx: 'swell', float: true, fill: false },
      theme: { bars: 16, chords: 'vi | IV | I | V', drums: 'hats', bass: 'drone', pad: 'sustain', keys: 'ballad', arp: 'up8' },
      groove: { bars: 16, chords: 'vi | IV | I | iii', drums: 'main', bass: 'off16', pad: 'sustain', keys: 'pluck', arp: 'up16' },
      build: { bars: 8, chords: 'IV | V | vi | vi', drums: 'build', keys: 'block4', strings: 'sustain', arp: 'rise', fx: 'riser', gap: true },
      drop: { bars: 16, chords: 'vi | IV | I | V', drums: 'drop', bass: 'off16', pad: 'stabs', keys: 'pluck', strings: 'sustain', arp: 'up16', fx: 'down' },
      break: { bars: 16, chords: 'IV | I | V | vi | IV | I | ii | V', drums: 'off', keys: 'ballad', strings: 'swell', pad: 'float', fx: 'swell', float: true, fill: false },
      build2: { bars: 16, chords: 'IV | IV | I | I | ii | ii | V | V', drums: 'build', keys: 'block4', strings: 'sustain', arp: 'rise', lead: 'rise', fx: 'riser', gap: true },
      drop2: { bars: 24, chords: 'vi | IV | I | V | vi | IV | I | V | IV | I | ii | V', drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', keys: 'block4', strings: 'sustain', arp: 'up16', lead: 'drop', fx: 'down' },
      outro: { bars: 16, chords: 'vi | IV | I | V', drums: 'light', pad: 'swell', keys: 'ballad', strings: 'swell', fill: false },
    },
    form: 'intro theme groove build drop break build2 drop2 outro',
  },

  /* ---------- Afterlife : cinq morceaux dans l'esprit de Tale of Us (titres, grilles, ostinatos et mélodies originaux) ----------
   * Ce qui fait leur son : un tempo retenu (119-123), peu d'accords mais colorés (basse qui descend sous un accord tenu,
   * médiante chromatique, napolitain, maj7 / add9 / sus4 qui se résolvent), un ostinato écrit qui tourne sans fin (piano,
   * séquence Moog, violoncelles) et suit les accords, et un lead écrit à la main, clairsemé : trois ou quatre notes longues
   * puis du vide que l'écho remplit, sur un son doux (attaque lente, filtre rond, vibrato tardif : syn_afterlead…).
   * Batterie : caisse claire grasse (909 + SP-12, ou Linn gated façon synthwave) sur 2 et 4, clap seulement en relance
   * (groove « afterlife ») ; arpèges synthwave en doubles dans certains drops.
   * ost(mesures, grille, voix, rythme) : rythme = [[pas, durée, indice de la note, force]] sur une mesure, une voix par accord ;
   * mel(mesures, phrase, période) : phrase = [[mesure, pas, durée, note, force]], rejouée toutes les `période` pas.
   */
  ...(() => {
    const ost = (bars, chords, V, rhy) => {
      const deg = chords.split('|').map((c) => c.trim());
      return Array.from({ length: bars }, (_, b) => rhy.map(([st, len, i, v]) => ({ step: b * 16 + st, len, notes: [V[deg[b % deg.length]][i]], vel: v }))).flat();
    };
    const mel = (bars, phrase, per) => {
      const out = [];
      for (let at = 0; at < bars * 16; at += per)
        phrase.forEach(([b, st, len, n, v]) => at + b * 16 + st < bars * 16 && out.push({ step: at + b * 16 + st, len, notes: [n], vel: v || 0.8 }));
      return out;
    };
    // piano en croches qui roule ; séquence 3 contre 4 en doubles ; violoncelles en croches ; riff phrygien ; accords brisés
    const ROLL8 = [[0, 2, 0, 0.82], [2, 2, 2, 0.6], [4, 2, 3, 0.7], [6, 2, 2, 0.56], [8, 2, 1, 0.72], [10, 2, 2, 0.56], [12, 2, 3, 0.68], [14, 2, 2, 0.54]];
    const THREE16 = Array.from({ length: 16 }, (_, s) => [s, 1, s % 3, s === 0 ? 0.86 : s % 3 === 0 ? 0.72 : 0.55]);
    const CELLO8 = [[0, 2, 0, 0.85], [2, 2, 0, 0.6], [4, 2, 1, 0.7], [6, 2, 0, 0.6], [8, 2, 2, 0.75], [10, 2, 1, 0.6], [12, 2, 0, 0.7], [14, 2, 1, 0.58]];
    const PHRY16 = [[0, 1, 0, 0.86], [2, 1, 1, 0.6], [3, 1, 2, 0.66], [6, 1, 0, 0.7], [8, 1, 3, 0.62], [10, 1, 1, 0.6], [11, 1, 2, 0.66], [14, 1, 0, 0.64]];
    const BROKEN8 = [[0, 2, 0, 0.78], [2, 2, 1, 0.56], [4, 2, 2, 0.64], [6, 2, 3, 0.58], [8, 2, 4, 0.7], [10, 2, 3, 0.56], [12, 2, 2, 0.62], [14, 2, 1, 0.54]];
    const LEADFX = { sendHall: 0.42, sendEcho: 0.34 }; // le lead vit dans le hall et l'écho

    // « Monolithe » (La mineur) : cliché descendant sous La m (La, Sol♯, Sol, Fa♯ à la basse), Fa maj7, Ré m6, Mi 7sus4 → Mi
    const MONO = { i: [57, 60, 64, 71], 'i>11': [56, 60, 64, 71], 'i>10': [55, 60, 64, 71], 'i>9': [54, 60, 64, 69], VImaj7: [53, 57, 60, 64], iv6: [57, 62, 65, 71], 'V7sus4/V': [52, 59, 62, 64], V7sus4: [57, 59, 62, 64], V: [56, 59, 64, 68] };
    const MA = 'i | i>11 | i>10 | i>9 | VImaj7 | VImaj7 | iv6 | V7sus4/V';
    const MB = 'iv6 | iv6 | VImaj7 | VImaj7 | iv6 | iv6 | V7sus4 | V';
    const MBRK = 'VImaj7 | VImaj7 | i>10 | i>9 | iv6 | iv6 | V7sus4 | V';
    const MLEAD = [[0, 0, 6, 76], [0, 6, 2, 74, 0.7], [0, 8, 8, 72], [1, 0, 12, 71], [2, 4, 4, 72, 0.7], [2, 8, 8, 74], [3, 12, 4, 76, 0.7], [4, 0, 8, 76], [4, 8, 8, 72], [5, 8, 8, 69, 0.7], [6, 0, 8, 71], [6, 8, 8, 74], [7, 0, 8, 69], [7, 8, 8, 68]];
    // « Orbite basse » (Fa mineur) : Fa m → Ré♭ MINEUR (médiante chromatique, le Mi bécarre) → Fa m → Si♭ majeur (lumière dorienne)
    const ORB = { i: [53, 60, 68], vi: [49, 56, 64], IV: [53, 58, 62], bII: [54, 61, 70], V: [55, 60, 64], iv: [53, 58, 61] };
    const OA = 'i | vi | i | IV';
    const O8 = 'i | i | vi | vi | i | i | IV | IV';
    const OB = 'iv | iv | bII | bII | vi | vi | V | V';
    const O2 = 'i | vi | i | IV | i | vi | bII | V';
    const OLEAD = [[0, 0, 12, 72], [0, 12, 4, 68, 0.7], [1, 0, 16, 76], [2, 0, 4, 75, 0.7], [2, 4, 12, 72], [3, 0, 16, 74]];
    const OLEAD2 = [...OLEAD, [4, 0, 8, 72], [4, 8, 8, 68, 0.7], [5, 0, 16, 76], [6, 0, 8, 73], [6, 8, 8, 70, 0.7], [7, 0, 12, 76], [7, 12, 4, 72, 0.7]];
    // « Requiem des astres » (Ré mineur harmonique) : Ré m – Si♭ – Mi♭ (napolitain) – La ; puis Sol m – Ré m – Mi♭ – La
    const REQ = { i: [50, 57, 53], VI: [46, 53, 50], bII: [51, 58, 55], V: [45, 52, 49], iv: [55, 62, 58] };
    const RA = 'i | VI | bII | V | iv | i | bII | V';
    const R4 = 'i | VI | bII | V';
    const RLEAD = [[0, 0, 8, 69], [0, 8, 8, 74], [1, 0, 12, 77], [1, 12, 4, 74, 0.7], [2, 0, 8, 79], [2, 8, 8, 75], [3, 0, 12, 73], [3, 12, 4, 76, 0.7], [4, 0, 8, 74], [4, 8, 8, 70], [5, 0, 16, 69], [6, 0, 8, 67], [6, 8, 8, 70], [7, 0, 16, 73]];
    // « Les heures pâles » (Sol phrygien) : Sol m – La♭ maj7 – Sol m – Mi♭ maj9 (le ♭VI rêveur), riff autour du La♭
    const PAL = { i: [55, 56, 58, 62], bIImaj7: [56, 60, 63, 67], VImaj9: [55, 58, 62, 65], iv: [55, 60, 63, 65] };
    const PA = 'i | bIImaj7 | i | VImaj9';
    const P8 = 'i | i | bIImaj7 | bIImaj7 | i | i | VImaj9 | VImaj9';
    const P2 = 'i | bIImaj7 | i | VImaj9 | iv | bIImaj7 | VImaj9 | i';
    const PLEAD = [[0, 0, 6, 74], [1, 0, 4, 72, 0.7], [1, 4, 4, 75, 0.7], [1, 8, 8, 79], [2, 0, 8, 77], [2, 8, 8, 74], [3, 0, 16, 77]];
    const PLEAD2 = [...PLEAD, [4, 0, 8, 75], [4, 8, 8, 72, 0.7], [5, 0, 16, 79], [6, 0, 8, 77], [6, 8, 8, 74, 0.7], [7, 0, 16, 74]];
    // « Rive sans fin » (Mi mineur) : Mi m(add9) – Do maj7 – LA MAJEUR (éclaircie dorienne) – Mi m – Do maj7 – La maj7 – Si sus4 → Si ;
    // dernier accord de la chanson en Mi majeur
    const RIV = { iadd9: [40, 47, 54, 55, 59], VImaj7: [36, 43, 52, 55, 59], IV: [45, 52, 57, 61, 64], IVmaj7: [45, 52, 56, 61, 64], 'V7sus4/V': [47, 54, 57, 61, 66], V7sus4: [47, 54, 57, 61, 64], V: [47, 54, 59, 63, 66], I: [40, 47, 56, 59, 64] };
    const VA = 'iadd9 | VImaj7 | IV | IV | iadd9 | VImaj7 | IVmaj7 | V7sus4/V';
    const VB = 'IVmaj7 | IVmaj7 | VImaj7 | VImaj7 | IV | IV | V7sus4 | V';
    const VBRK = 'VImaj7 | VImaj7 | IV | IV | iadd9 | iadd9 | V7sus4 | V';
    const VEND = 'iadd9 | VImaj7 | IV | IV | iadd9 | VImaj7 | IV | I';
    const VLEAD = [[0, 0, 8, 78], [0, 8, 8, 71], [1, 0, 12, 76], [1, 12, 4, 74, 0.7], [2, 0, 16, 73], [3, 0, 8, 76], [4, 0, 8, 79], [4, 8, 8, 78], [5, 0, 16, 76], [6, 0, 8, 76], [6, 8, 8, 73], [7, 0, 8, 76], [7, 8, 8, 73]];

    return {
      monolithe: {
        key: 'A minor', groove: 'afterlife', emotion: 'melancolie', sc: true, tech: true,
        fx: { keys: { sendEcho: 0.16 }, lead: LEADFX, arp: { sendEcho: 0.22 } },
        sections: {
          intro: { bars: 16, chords: MA, drums: 'off', pad: 'float', keys: 'ballad', strings: 'swell', fx: 'swell', float: true, fill: false, notes: { keys: ost(16, MA, MONO, ROLL8) } },
          groove: { bars: 32, chords: MA, drums: 'main', perc: 'main', bass: 'off16', pad: 'sustain', keys: 'ballad', notes: { keys: ost(32, MA, MONO, ROLL8) } },
          build: { bars: 8, chords: MB, drums: 'build', pad: 'sustain', keys: 'ballad', strings: 'sustain', fx: 'riser', gap: true, notes: { keys: ost(8, MB, MONO, ROLL8) } },
          drop: { bars: 32, chords: MA, drums: 'drop', perc: 'main', bass: 'off16', pad: 'stabs', keys: 'ballad', strings: 'sustain', lead: 'long', fx: 'down', notes: { keys: ost(32, MA, MONO, ROLL8), lead: mel(32, MLEAD, 128) } },
          break: { bars: 16, chords: MBRK, drums: 'off', pad: 'float', keys: 'ballad', strings: 'swell', fx: 'swell', float: true, fill: false, notes: { keys: ost(16, MBRK, MONO, ROLL8) } },
          build2: { bars: 16, chords: MB, drums: 'build', pad: 'sustain', keys: 'ballad', strings: 'sustain', arp: 'up16', lead: 'rise', fx: 'riser', gap: true, notes: { keys: ost(16, MB, MONO, ROLL8) } },
          drop2: { bars: 32, chords: MA, drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', keys: 'ballad', strings: 'sustain', arp: 'updown16', lead: 'long', fx: 'down', notes: { keys: ost(32, MA, MONO, ROLL8), lead: mel(32, MLEAD, 128) } },
          outro: { bars: 16, chords: MA, drums: 'light', perc: 'main', bass: 'off16', pad: 'swell', keys: 'ballad', fill: false, notes: { keys: ost(16, MA, MONO, ROLL8) } },
        },
        form: 'intro groove build drop break build2 drop2 outro',
      },

      orbite: {
        key: 'F minor', groove: 'rolling', emotion: 'mystere', sc: true, tech: true,
        fx: { arp: { sendEcho: 0.2 }, vox: { sendEcho: 0.18 }, lead: LEADFX },
        sections: {
          intro: { bars: 32, chords: O8, drums: 'light', pad: 'float', arp: 'ost16', vox: 'long', fx: 'swell', float: true, fill: false, notes: { arp: ost(32, O8, ORB, THREE16) } },
          groove: { bars: 32, chords: O8, drums: 'main', perc: 'main', bass: 'roll', pad: 'sustain', arp: 'ost16', notes: { arp: ost(32, O8, ORB, THREE16) } },
          build: { bars: 16, chords: OB, drums: 'build', pad: 'sustain', arp: 'ost16', vox: 'rise', fx: 'riser', gap: true, notes: { arp: ost(16, OB, ORB, THREE16) } },
          drop: { bars: 32, chords: OA, drums: 'drop', perc: 'main', bass: 'roll', pad: 'stabs', arp: 'ost16', lead: 'long', vox: 'long', fx: 'down', notes: { arp: ost(32, OA, ORB, THREE16), lead: mel(32, OLEAD, 64) } },
          break: { bars: 16, chords: 'vi | vi | IV | IV | i | i | bII | bII', drums: 'off', pad: 'float', vox: 'verse', fx: 'swell', float: true, fill: false },
          build2: { bars: 16, chords: OB, drums: 'build', pad: 'sustain', arp: 'ost16', lead: 'rise', fx: 'riser', gap: true, notes: { arp: ost(16, OB, ORB, THREE16) } },
          drop2: { bars: 32, chords: O2, drums: 'drop', perc: 'full', bass: 'roll', pad: 'stabs', arp: 'ost16', lead: 'long', vox: 'hook', fx: 'down', notes: { arp: ost(32, O2, ORB, THREE16), lead: mel(32, OLEAD2, 128) } },
          outro: { bars: 24, chords: O8, drums: 'light', perc: 'main', bass: 'off16', arp: 'ost16', fill: false, notes: { arp: ost(24, O8, ORB, THREE16) } },
        },
        form: 'intro groove build drop break build2 drop2 outro',
      },

      requiem: {
        key: 'D harmonic', groove: 'afterlife', emotion: 'triomphe', sc: true, tech: true,
        fx: { lead: LEADFX, arp: { sendEcho: 0.24 } },
        sections: {
          intro: { bars: 16, chords: R4, drums: 'off', pad: 'float', strings: 'sustain', vox: 'long', fx: 'swell', float: true, fill: false, notes: { strings: ost(16, R4, REQ, CELLO8) } },
          theme: { bars: 16, chords: RA, drums: 'hats', bass: 'drone', pad: 'sustain', strings: 'sustain', lead: 'long', notes: { strings: ost(16, RA, REQ, CELLO8), lead: mel(16, RLEAD, 128) } },
          groove: { bars: 16, chords: R4, drums: 'main', perc: 'main', bass: 'off16', pad: 'sustain', strings: 'sustain', arp: 'up8', notes: { strings: ost(16, R4, REQ, CELLO8) } },
          build: { bars: 8, chords: 'iv | iv | bII | V', drums: 'build', pad: 'sustain', strings: 'sustain', vox: 'rise', fx: 'riser', gap: true, notes: { strings: ost(8, 'iv | iv | bII | V', REQ, CELLO8) } },
          drop: { bars: 16, chords: RA, drums: 'drop', perc: 'main', bass: 'off16', pad: 'stabs', strings: 'sustain', arp: 'up16', lead: 'long', vox: 'long', fx: 'down', notes: { strings: ost(16, RA, REQ, CELLO8), lead: mel(16, RLEAD, 128) } },
          break: { bars: 16, chords: 'VI | VI | bII | bII | iv | iv | V | V', drums: 'off', pad: 'float', strings: 'swell', vox: 'verse', fx: 'swell', float: true, fill: false },
          build2: { bars: 16, chords: 'iv | iv | VI | VI | bII | bII | V | V', drums: 'build', pad: 'sustain', strings: 'sustain', lead: 'rise', vox: 'rise', fx: 'riser', gap: true, notes: { strings: ost(16, 'iv | iv | VI | VI | bII | bII | V | V', REQ, CELLO8) } },
          drop2: { bars: 32, chords: RA, drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', strings: 'sustain', arp: 'updown16', lead: 'long', vox: 'hook', fx: 'down', notes: { strings: ost(32, RA, REQ, CELLO8), lead: mel(32, RLEAD, 128) } },
          outro: { bars: 8, chords: R4, drums: 'light', pad: 'swell', strings: 'sustain', fill: false, notes: { strings: ost(8, R4, REQ, CELLO8) } },
        },
        form: 'intro theme groove build drop break build2 drop2 outro',
      },

      heurespales: {
        key: 'G phrygian', groove: 'afterlife', emotion: 'suspense', sc: true, tech: true,
        fx: { arp: { sendEcho: 0.22 }, vox: { sendEcho: 0.26 }, lead: LEADFX },
        sections: {
          intro: { bars: 32, chords: P8, drums: 'light', pad: 'float', vox: 'long', fx: 'swell', float: true, fill: false },
          groove: { bars: 32, chords: P8, drums: 'main', perc: 'main', bass: 'off16', pad: 'stabs', arp: 'ost16', vox: 'answer', notes: { arp: ost(32, P8, PAL, PHRY16) } },
          build: { bars: 8, chords: 'iv | iv | bIImaj7 | bIImaj7', drums: 'build', pad: 'sustain', arp: 'ost16', vox: 'rise', fx: 'riser', gap: true, notes: { arp: ost(8, 'iv | iv | bIImaj7 | bIImaj7', PAL, PHRY16) } },
          drop: { bars: 32, chords: PA, drums: 'drop', perc: 'main', bass: 'off16', pad: 'sustain', arp: 'ost16', lead: 'long', fx: 'down', notes: { arp: ost(32, PA, PAL, PHRY16), lead: mel(32, PLEAD, 64) } },
          break: { bars: 16, chords: 'bIImaj7 | bIImaj7 | VImaj9 | VImaj9 | iv | iv | bIImaj7 | bIImaj7', drums: 'off', pad: 'float', vox: 'verse', fx: 'swell', float: true, fill: false },
          build2: { bars: 16, chords: 'iv | iv | bIImaj7 | bIImaj7 | iv | bIImaj7 | VImaj9 | VImaj9', drums: 'build', pad: 'sustain', arp: 'ost16', lead: 'rise', vox: 'rise', fx: 'riser', gap: true, notes: { arp: ost(16, 'iv | iv | bIImaj7 | bIImaj7 | iv | bIImaj7 | VImaj9 | VImaj9', PAL, PHRY16) } },
          drop2: { bars: 32, chords: P2, drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', arp: 'ost16', lead: 'long', vox: 'hook', fx: 'down', notes: { arp: ost(32, P2, PAL, PHRY16), lead: mel(32, PLEAD2, 128) } },
          outro: { bars: 16, chords: P8, drums: 'light', perc: 'main', bass: 'off16', arp: 'ost16', vox: 'answer', fill: false, notes: { arp: ost(16, P8, PAL, PHRY16) } },
        },
        form: 'intro groove build drop break build2 drop2 outro',
      },

      rivesansfin: {
        key: 'E minor', groove: 'minimal', emotion: 'nostalgie', sc: true, tech: true,
        fx: { keys: { sendEcho: 0.12 }, lead: LEADFX, arp: { sendEcho: 0.24 } },
        sections: {
          intro: { bars: 16, chords: VA, drums: 'off', pad: 'float', keys: 'ballad', strings: 'swell', fx: 'swell', float: true, fill: false, notes: { keys: ost(16, VA, RIV, BROKEN8) } },
          theme: { bars: 16, chords: VA, drums: 'hats', bass: 'drone', pad: 'sustain', keys: 'ballad', strings: 'swell', lead: 'long', notes: { keys: ost(16, VA, RIV, BROKEN8), lead: mel(16, VLEAD, 128) } },
          groove: { bars: 16, chords: VA, drums: 'main', bass: 'off16', pad: 'sustain', keys: 'ballad', arp: 'bells', notes: { keys: ost(16, VA, RIV, BROKEN8) } },
          build: { bars: 8, chords: VB, drums: 'build', keys: 'ballad', strings: 'sustain', arp: 'rise', fx: 'riser', gap: true, notes: { keys: ost(8, VB, RIV, BROKEN8) } },
          drop: { bars: 16, chords: VA, drums: 'drop', bass: 'off16', pad: 'stabs', keys: 'ballad', strings: 'sustain', arp: 'up16', lead: 'long', fx: 'down', notes: { keys: ost(16, VA, RIV, BROKEN8), lead: mel(16, VLEAD, 128) } },
          break: { bars: 16, chords: VBRK, drums: 'off', pad: 'float', keys: 'ballad', strings: 'swell', fx: 'swell', float: true, fill: false, notes: { keys: ost(16, VBRK, RIV, BROKEN8) } },
          build2: { bars: 16, chords: VB, drums: 'build', keys: 'ballad', strings: 'sustain', arp: 'rise', lead: 'rise', fx: 'riser', gap: true, notes: { keys: ost(16, VB, RIV, BROKEN8) } },
          drop2: { bars: 24, chords: VA, drums: 'drop', perc: 'full', bass: 'off16', pad: 'stabs', keys: 'ballad', strings: 'sustain', arp: 'updown16', lead: 'long', fx: 'down', notes: { keys: ost(24, VA, RIV, BROKEN8), lead: mel(24, VLEAD, 128) } },
          outro: { bars: 16, chords: VEND, drums: 'light', pad: 'swell', keys: 'ballad', strings: 'swell', fill: false, notes: { keys: ost(16, VEND, RIV, BROKEN8) } },
        },
        form: 'intro theme groove build drop break build2 drop2 outro',
      },
    };
  })(),

  /* ================= Styles de nov. 2026 : une chanson de démo chacun ================= */

  // « Créer de zéro » : un départ neutre, quatre accords en Do majeur, sans effet ni couleur de style
  zero: {
    key: 'C major', groove: 'softpop', emotion: 'joie',
    sections: {
      intro: { bars: 4, chords: 'I | V | vi | IV', drums: 'hats', keys: 'sustain' },
      verse: { bars: 8, chords: 'I | V | vi | IV', drums: 'main', bass: '8', keys: 'block4', lead: 'verse' },
      chorus: { bars: 8, chords: 'IV | I | V | vi', drums: 'full', bass: '8', keys: 'pulse8', pad: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'vi | IV | I | V', drums: 'break', bass: 'whole', keys: 'sustain', pad: 'swell', lead: 'long' },
      outro: { bars: 4, chords: 'I | V | IV | I', drums: 'light', bass: 'whole', keys: 'sustain', fill: false },
    },
    form: 'intro verse chorus verse chorus bridge chorus outro',
  },

  // Pop-rock nerveux : guitare en croches du début à la fin, pré-refrain qui monte, refrain sur le IV
  brightside: {
    key: 'D♭ major', groove: 'rock', emotion: 'euphorie',
    sections: {
      intro: { bars: 8, chords: 'I | iii | IV | IV', drums: 'hats', guitar: 'pulse8' },
      verse: { bars: 16, chords: 'I | iii | IV | IV', drums: 'main', bass: 'rock8', guitar: 'pulse8', lead: 'verse' },
      pre: { bars: 8, chords: 'vi | IV | I | V', drums: 'main', bass: '8', guitar: 'pulse8', pad: 'swell', lead: 'verse' },
      chorus: { bars: 16, chords: 'IV | I | V | vi', drums: 'full', bass: 'rock8', guitar: 'strum', pad: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'vi | V | IV | IV', drums: 'break', bass: 'whole', guitar: 'pluck', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'I | iii | IV | IV', drums: 'light', bass: 'whole', guitar: 'pulse8', fill: false },
    },
    form: 'intro verse pre chorus verse pre chorus bridge chorus*2 outro',
  },

  // Ballade piano triste (modèle original) : piano seul, cordes et balais au pré-refrain, refrain plaqué, pont sans batterie,
  // fin sur l'accord mineur emprunté (IV–iv–I)
  lettre: {
    key: 'A major', groove: 'softpop', emotion: 'tristesse',
    sections: {
      intro: { bars: 4, chords: 'I | iii | vi | IV', drums: 'off', keys: 'ballad' },
      verse: { bars: 16, chords: 'I | iii | vi | IV | I | iii | ii | V', drums: 'off', keys: 'ballad', lead: 'verse' },
      pre: { bars: 8, chords: 'ii | IV | vi | V', drums: 'light', bass: 'whole', keys: 'ballad', strings: 'swell', lead: 'verse' },
      chorus: { bars: 8, chords: 'IV | V | vi | I | IV | V | iii | vi', drums: 'main', bass: 'whole', keys: 'block4', strings: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'vi | IV | I | V', drums: 'off', bass: 'whole', keys: 'ballad', strings: 'swell', lead: 'long' },
      outro: { bars: 4, chords: 'IV | iv | I | I', drums: 'off', keys: 'ballad', fill: false },
    },
    form: 'intro verse pre chorus verse pre chorus bridge chorus*2 outro',
  },

  // Ballade qui monte (modèle original) : orgue et piano, guitare claire arpégée au refrain, montée où la batterie se lance,
  // refrain final tout ouvert
  phares: {
    key: 'E♭ major', groove: 'slow', emotion: 'espoir',
    sections: {
      intro: { bars: 8, chords: 'I | iii | vi | V', drums: 'off', pad: 'swell' },
      verse: { bars: 16, chords: 'I | iii | vi | V | IV | I | ii | V', drums: 'off', pad: 'sustain', keys: 'ballad', lead: 'verse' },
      chorus: { bars: 8, chords: 'IV | I | V | vi | IV | I | V | V', drums: 'light', bass: 'whole', pad: 'sustain', keys: 'block4', guitar: 'g:classA', strings: 'swell', lead: 'hook' },
      build: { bars: 8, chords: 'vi | V | IV | I | vi | V | IV | V', drums: 'build', bass: '8', pad: 'sustain', keys: 'block4', guitar: 'g:pop', strings: 'sustain', lead: 'long', name: 'Montée' },
      chorus2: { bars: 8, chords: 'IV | I | V | vi | IV | I | V | V', drums: 'full', bass: 'rock8', pad: 'sustain', keys: 'block4', guitar: 'g:pop', strings: 'sustain', lead: 'hook', name: 'Refrain final' },
      outro: { bars: 8, chords: 'I | iii | IV | I', drums: 'off', pad: 'swell', keys: 'ballad', fill: false },
    },
    form: 'intro verse chorus verse chorus build chorus2*2 outro',
  },

  // Mid-tempo mélancolique en dorien (modèle original) : guitare acoustique grattée du début à la fin, IV majeur qui garde
  // une lumière, violoncelles au refrain, harmonica
  pluie: {
    key: 'E dorian', groove: 'rock', emotion: 'melancolie',
    sections: {
      intro: { bars: 4, chords: 'i | III | VII | IV', drums: 'off', guitar: 'g:pop' },
      verse: { bars: 16, chords: 'i | III | VII | IV', drums: 'main', bass: '8', guitar: 'g:pop', lead: 'verse' },
      pre: { bars: 8, chords: 'ii | III | IV | IV', drums: 'main', bass: 'walkup', guitar: 'g:pop', strings: 'swell', lead: 'verse' },
      chorus: { bars: 8, chords: 'III | VII | i | IV | III | VII | IV | IV', drums: 'full', bass: 'rock8', guitar: 'g:pop', strings: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'v | ii | III | IV', drums: 'break', bass: 'whole', guitar: 'g:ballade', strings: 'swell', lead: 'long' },
      outro: { bars: 4, chords: 'i | III | VII | IV', drums: 'light', bass: 'whole', guitar: 'g:pop', fill: false },
    },
    form: 'intro verse pre chorus verse pre chorus bridge chorus*2 outro',
  },

  // Filter house (modèle original « Disque rayé ») : une boucle de deux mesures jouée comme un échantillon (cordes, cuivres,
  // guitare : mêmes notes à chaque tour), cachée puis révélée par le filtre DJ ; tout pompe sur la grosse caisse
  disque: (() => {
    const LOOP = 2 * 16;
    const loop = (bars, part) => Array.from({ length: bars / 2 }, (_, k) => part.map(([st, len, notes, vel]) => ({ step: k * LOOP + st, len, notes, vel }))).flat();
    // La dorien : Am7 puis D9 (sans fondamentale), voicings serrés comme sur un disque
    const AM = [69, 72, 76], D9 = [66, 69, 74];
    const STR = [[0, 12, AM, 0.72], [12, 4, [72, 76, 79], 0.6], [16, 14, D9, 0.72], [30, 2, [67, 71, 76], 0.58]];
    const BRS = [[6, 2, [64, 67, 72], 0.85], [10, 1, [64, 67, 72], 0.7], [22, 2, [62, 66, 69], 0.85], [26, 1, [62, 66, 69], 0.7], [28, 2, [64, 67, 72], 0.8]];
    const GTR = [2, 6, 10, 14].map((st) => [st, 1, [57, 64, 67, 72], 0.66]).concat([18, 22, 26, 30].map((st) => [st, 1, [54, 62, 66, 69], 0.66]));
    const KEY = [2, 6, 10, 13].map((st) => [st, 2, [57, 60, 64, 67], 0.6]).concat([18, 22, 26, 29].map((st) => [st, 2, [54, 57, 60, 64], 0.6]));
    // talkbox : phrase de quatre mesures, notes liées (glissé)
    const HOOK = [[0, 4, [76]], [4, 2, [79]], [6, 8, [81]], [16, 2, [81]], [18, 2, [78]], [20, 10, [74]], [32, 3, [76]], [36, 2, [79]], [38, 2, [81]], [40, 6, [79]], [48, 14, [74]]];
    const hook = (bars) => Array.from({ length: bars / 4 }, (_, k) => HOOK.map(([st, len, notes]) => ({ step: k * 64 + st, len, notes, vel: 0.8 }))).flat();
    const parts = (bars, withKeys) => ({ strings: loop(bars, STR), brass: loop(bars, BRS), guitar: loop(bars, GTR), ...(withKeys ? { keys: loop(bars, KEY) } : {}) });
    const LOOPED = { strings: 'sustain', brass: 'brass', guitar: 'chop' };
    const shut = (a, b, q = 0.35) => ({ filter: [[0, a], [1, b]], res: [[0, q]] });
    const each = (o) => ({ strings: o, brass: o, guitar: o, keys: o, sampler: o }); // sampler : « Ta boucle » (js/samplerband.js)
    return {
      key: 'A dorian', groove: 'disco', emotion: 'euphorie',
      sections: {
        intro: { bars: 16, chords: 'i7 | IV7', drums: 'hats', ...LOOPED, fill: false, name: 'Intro',
          notes: parts(16), auto: { ...each(shut(-0.85, -0.55, 0.45)) } },
        build: { bars: 16, chords: 'i7 | IV7', drums: 'main', bass: 'disco16', ...LOOPED, name: 'Ouverture',
          notes: parts(16), auto: { ...each(shut(-0.55, -0.05, 0.4)), bass: shut(-0.5, 0, 0.3) } },
        drop: { bars: 16, chords: 'i7 | IV7', drums: 'full', bass: 'disco16', ...LOOPED, vox: 'hook', name: 'Drop',
          notes: { ...parts(16), vox: hook(16) } },
        break: { bars: 8, chords: 'i7 | IV7', drums: 'break', ...LOOPED, keys: 'stabs', fx: 'riser', name: 'Coupure',
          notes: parts(8, true), auto: { ...each(shut(0, -0.75, 0.6)) } },
        drop2: { bars: 16, chords: 'i7 | IV7', drums: 'full', bass: 'disco16', ...LOOPED, keys: 'stabs', vox: 'hook', name: 'Reprise',
          notes: { ...parts(16, true), vox: hook(16) }, auto: { ...each(shut(-0.6, 0, 0.3)) } },
        outro: { bars: 16, chords: 'i7 | IV7', drums: 'main', bass: 'disco16', ...LOOPED, fill: false, name: 'Fin',
          notes: parts(16), auto: { ...each(shut(0, -0.9, 0.45)), bass: { filter: [[0, 0], [1, -0.7]], volume: [[0, 1], [0.7, 1], [1, 0]] } } },
      },
      form: 'intro build drop break drop2 outro',
    };
  })(),

  // Électro saturée (modèle original « Court-circuit », esprit électro française des années 2000) : en Fa♯ mineur, un riff de
  // stabs saturés en doubles décalées sur quatre accords, basse hachée passée à la fuzz, lead de guitare synthé au drop ;
  // la coupure laisse la place aux cordes disco et à un chœur robot, avant la reprise
  court: (() => {
    const CYC = 4 * 16;
    const cycle = (bars, part) => Array.from({ length: Math.ceil(bars / 4) }, (_, k) => part.map(([st, len, notes, vel]) => ({ step: k * CYC + st, len, notes, vel })))
      .flat().filter((e) => e.step < bars * 16);
    // Fa♯m (Do♯ Fa♯ La), Ré (Ré Fa♯ La), Mi (Mi Sol♯ Si) : voicings serrés qui bougent peu
    const FM = [61, 66, 69], D = [62, 66, 69], E = [64, 68, 71];
    const RIFF_R = [[0, 2, 0.95], [3, 1, 0.66], [6, 1, 0.86], [8, 2, 0.92], [11, 1, 0.58], [12, 1, 0.8], [14, 2, 0.9]];
    const RIFF = [FM, FM, D, E].flatMap((ch, b) => RIFF_R.map(([st, len, vel]) => [b * 16 + st, len, ch, vel]));
    // lead : phrase calme de quatre mesures, notes longues de l'accord, qui descend doucement
    const HOOK = [[0, 8, [73]], [8, 8, [69]], [16, 12, [66]], [28, 4, [69]], [32, 12, [74]], [44, 4, [69]], [48, 8, [71]], [56, 8, [68]]].map(([st, len, n]) => [st, len, n, 0.72]);
    // coupure : Ré | Mi | Fa♯m | Fa♯m, cordes tenues et chœur une octave au-dessus
    const STR = [[0, 16, [62, 66, 69], 0.7], [16, 16, [64, 68, 71], 0.74], [32, 32, [61, 66, 69], 0.78]];
    const CHOIR = [[0, 16, [69, 74, 78], 0.62], [16, 16, [68, 71, 76], 0.66], [32, 32, [69, 73, 78], 0.72]];
    const open = (a, b, q = 0.3) => ({ filter: [[0, a], [1, b]], res: [[0, q]] });
    return {
      key: 'F♯ minor', groove: 'four', emotion: 'suspense',
      sections: {
        intro: { bars: 16, chords: 'i | i | VI | VII', drums: 'hats', bass: 'jt_arret', fill: false, name: 'Intro',
          auto: { bass: open(-0.8, -0.35, 0.5) } },
        build: { bars: 16, chords: 'i | i | VI | VII', drums: 'main', bass: 'jt_arret', keys: 'stabs', fx: 'riser', name: 'Montée',
          notes: { keys: cycle(16, RIFF) }, auto: { keys: open(-0.7, 0, 0.45), bass: open(-0.35, 0, 0.35) } },
        drop: { bars: 16, chords: 'i | i | VI | VII', drums: 'full', bass: 'jt_disco', keys: 'stabs', lead: 'hook', name: 'Drop',
          notes: { keys: cycle(16, RIFF), lead: cycle(16, HOOK) } },
        break: { bars: 8, chords: 'VI | VII | i | i', drums: 'break', strings: 'sustain', vox: 'long', fx: 'riser', name: 'Coupure',
          notes: { strings: cycle(8, STR), vox: cycle(8, CHOIR) }, auto: { strings: open(-0.5, 0, 0.2) } },
        drop2: { bars: 16, chords: 'i | i | VI | VII', drums: 'full', bass: 'jt_disco', keys: 'stabs', lead: 'hook', strings: 'sustain', name: 'Reprise',
          notes: { keys: cycle(16, RIFF), lead: cycle(16, HOOK), strings: cycle(16, [[0, 32, [61, 66, 69], 0.6], [32, 16, [62, 66, 69], 0.6], [48, 16, [64, 68, 71], 0.62]]) } },
        outro: { bars: 8, chords: 'i | i | VI | VII', drums: 'main', bass: 'jt_arret', keys: 'stabs', fill: false, name: 'Fin',
          notes: { keys: cycle(8, RIFF) }, auto: { keys: open(0, -0.85, 0.5), bass: { filter: [[0, 0], [1, -0.7]], volume: [[0, 1], [0.7, 1], [1, 0]] } } },
      },
      form: 'intro build drop break drop2 outro',
    };
  })(),

  // Disco-funk en dorien : une seule boucle de quatre accords, l'énergie vient de l'arrangement
  getlucky: {
    key: 'B dorian', groove: 'disco', emotion: 'joie',
    sections: {
      intro: { bars: 8, chords: 'i | III | v | IV', drums: 'hats', guitar: 'chop' },
      verse: { bars: 16, chords: 'i | III | v | IV', drums: 'main', perc: 'main', bass: 'disco16', guitar: 'chop', keys: 'stabs', vox: 'verse' },
      chorus: { bars: 16, chords: 'i | III | v | IV', drums: 'full', perc: 'full', bass: 'disco16', guitar: 'chop', keys: 'block4', strings: 'sustain', vox: 'hook' },
      break: { bars: 8, chords: 'i | III | v | IV', drums: 'break', bass: 'whole', keys: 'pluck', strings: 'swell', vox: 'long' },
      solo: { bars: 8, chords: 'i | III | v | IV', drums: 'full', bass: 'slap', guitar: 'chop', keys: 'stabs', vox: 'answer' },
      outro: { bars: 8, chords: 'i | III | v | IV', drums: 'main', bass: 'disco16', guitar: 'chop', fill: false },
    },
    form: 'intro verse chorus verse chorus break solo chorus*2 outro',
  },

  // Jazz-hop : accords à 7e, flûte en boucle, contrebasse qui marche au refrain
  feather: {
    key: 'F major', groove: 'boombap', emotion: 'serenite',
    sections: {
      intro: { bars: 8, chords: 'IVmaj7 | iii7 | ii7 | Imaj7', drums: 'off', keys: 'ballad' },
      verse: { bars: 16, chords: 'ii7 | V7 | Imaj7 | vi7', drums: 'main', bass: 'boombap', keys: 'chop', lead: 'verse' },
      chorus: { bars: 16, chords: 'IVmaj7 | iii7 | ii7 | V7', drums: 'full', bass: 'walking', keys: 'block4', pad: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'vi7 | ii7 | V7 | Imaj7', drums: 'light', bass: 'whole', keys: 'ballad', pad: 'swell', lead: 'solo' },
      outro: { bars: 8, chords: 'IVmaj7 | iii7 | ii7 | Imaj7', drums: 'light', keys: 'ballad', fill: false },
    },
    form: 'intro verse chorus verse chorus bridge chorus outro',
  },

  // Liquid : nappes et Rhodes, voix douce, montée courte, drop où la basse roule
  lk: {
    key: 'F minor', groove: 'dnb', emotion: 'nostalgie',
    sections: {
      intro: { bars: 16, chords: 'i7 | VImaj7 | iv7 | v7', drums: 'hats', pad: 'float', keys: 'ballad' },
      verse: { bars: 32, chords: 'i7 | VImaj7 | iv7 | v7', drums: 'main', perc: 'main', bass: 'reese', pad: 'sustain', keys: 'pluck', vox: 'verse' },
      build: { bars: 8, chords: 'iv7 | v7 | VI | VII', drums: 'build', bass: 'whole', pad: 'swell', vox: 'rise' },
      drop: { bars: 32, chords: 'i7 | VImaj7 | iv7 | v7', drums: 'drop', perc: 'full', bass: 'dnbroll', pad: 'sustain', keys: 'block4', vox: 'hook' },
      break: { bars: 16, chords: 'VImaj7 | v7 | iv7 | i7', drums: 'break', pad: 'float', keys: 'ballad', vox: 'long' },
      outro: { bars: 16, chords: 'i7 | VImaj7 | iv7 | v7', drums: 'light', pad: 'swell', keys: 'ballad', fill: false },
    },
    form: 'intro verse build drop break build drop outro',
  },

  // Reggaeton pop : dembow, guitare pincée puis grattée, quatre accords mineurs en boucle
  despacito: {
    key: 'B minor', groove: 'dembow', emotion: 'joie',
    sections: {
      intro: { bars: 8, chords: 'i | VI | III | VII', drums: 'off', guitar: 'pluck' },
      verse: { bars: 16, chords: 'i | VI | III | VII', drums: 'main', perc: 'main', bass: 'dembow', guitar: 'pluck', lead: 'verse' },
      pre: { bars: 8, chords: 'VI | III | VII | i', drums: 'light', bass: 'whole', guitar: 'strum', pad: 'swell', lead: 'verse' },
      chorus: { bars: 16, chords: 'i | VI | III | VII', drums: 'full', perc: 'full', bass: 'dembow', guitar: 'strum', pad: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'VI | VII | i | i', drums: 'break', guitar: 'pluck', pad: 'swell', lead: 'long' },
      outro: { bars: 8, chords: 'i | VI | III | VII', drums: 'light', guitar: 'pluck', fill: false },
    },
    form: 'intro verse pre chorus verse pre chorus bridge chorus outro',
  },

  // Salsa dura (dans l'esprit de la salsa new-yorkaise des années 70 ; titre, grille et mélodies originaux) en clave de son
  // 2-3 : une mesure = un cycle de clave en croches (95 = 190 à la noire), deux accords par mesure de partition au montuno
  // (i–iv–V7–iv, anticipés par le piano et la basse) ; couplet à la cáscara et aux bongos, montuno à la campana, mambo
  // plus serré ; grooves salsa23 / salsa23m / salsa23x de js/bandsong.js (kit « Percussions salsa »)
  calle: {
    key: 'A minor', groove: 'salsa23', emotion: 'joie', eighths: true,
    sections: {
      intro: { bars: 4, chords: 'i/iv/V7/iv', drums: 'main', perc: 'main', bass: 'tumbao23', keys: 'montuno23', horns: 'uni' },
      verse: { bars: 8, chords: 'i/iv | VII7/III | i/iv | V7', drums: 'main', perc: 'main', bass: 'tumbao23', keys: 'montuno23', lead: 'verse', horns: 'ten' },
      chorus: { bars: 8, chords: 'i/iv/V7/iv', groove: 'salsa23m', drums: 'full', perc: 'full', bass: 'tumbao23', keys: 'montuno23', lead: 'hook', horns: 'coups', name: 'Montuno' },
      // mambo : la section de cuivres prend la parole (jeu « Mambo 2-3 » de la formation Salsa), la mélodie se tait
      instr: { bars: 8, chords: 'i/iv/V7/iv', groove: 'salsa23x', drums: 'full', perc: 'full', bass: 'tumbao23', keys: 'mambo23', horns: 'sig', name: 'Mambo' },
      outro: { bars: 2, chords: 'i/iv/V7/iv | i', groove: 'salsa23m', drums: 'full', perc: 'full', bass: 'tumbao23', keys: 'montuno23', horns: 'fin', name: 'Coda', fill: false },
    },
    form: 'intro verse chorus verse chorus instr chorus outro',
  },

  // Reggae roots ensoleillé (dans l'esprit de Marley, Toots & the Maytals ; grille et mélodies originales) : one drop,
  // nyabinghi, skank de guitare et de piano sur 2 et 4, orgue bubble, basse ronde qui chante ; instrumental (mélodie en option),
  // passage dub où il ne reste que basse, batterie et orgue
  kingston: {
    key: 'A major', groove: 'onedrop', emotion: 'joie', bassShift: 12, // basse une octave plus haut (La2–Sol♯3) : ronde mais présente
    sections: {
      intro: { bars: 8, chords: 'I | IVmaj7 | I | IVmaj7', drums: 'light', perc: 'hats', bass: 'whole', guitar: 'g:reggae', pad: 'skank', keys: 'bubble' },
      verse: { bars: 16, chords: 'I | iii | IV | IV | I | iii | ii7 | V', drums: 'main', perc: 'main', bass: 'roots', guitar: 'g:reggae', pad: 'skank', keys: 'bubble', lead: 'verse' },
      chorus: { bars: 16, chords: 'IV | I | V | vi | IV | I | ii7 | V', drums: 'full', perc: 'full', bass: 'roots', guitar: 'g:roots', pad: 'skank', keys: 'bubble', lead: 'hook' },
      dub: { bars: 8, chords: 'I | IVmaj7 | I | IVmaj7', drums: 'main', perc: 'hats', bass: 'roots', keys: 'chop', energy: 0.8, name: 'Dub' },
      bridge: { bars: 8, chords: 'vi | iii | IV | I | vi | iii | IV | V', drums: 'main', perc: 'main', bass: 'onedrop', guitar: 'g:reggae', pad: 'skank', keys: 'sustain', lead: 'long' },
      outro: { bars: 8, chords: 'I | IVmaj7 | I | IVmaj7', drums: 'light', perc: 'main', bass: 'roots', guitar: 'g:reggae', pad: 'skank', keys: 'bubble', fill: false },
    },
    form: 'intro verse chorus verse chorus dub bridge chorus*2 outro',
  },

  /* ================= Clichés ================= */

  // Pop de Noël (procédés d'un tube de Noël des années 90 ; grille, mélodie et titre originaux) : ouverture lente à la boîte
  // à musique, mise en marche en shuffle, piano en croches répétées, grelots, claps, timbales, cordes et cloches ; IV qui
  // passe en mineur sur sa tierce (« iv6>3 » : Do m6/Mi♭, basse mi–mi♭–ré avec « I>7 »), dominantes secondaires B7 → Em
  // (III7 → vi) et E7 → Am7 → D7 (VI7 → ii7 → V7), cycle doo-wop I–vi–IV–V
  noel: {
    key: 'G major', groove: 'shuffle', emotion: 'joie',
    sections: {
      intro: { bars: 8, tempo: 60, chords: 'I | I>4 | IV | iv6>3 | I>7 | III7 | vi | V7', drums: 'off', keys: 'sustain', lead: 'long', fill: false },
      launch: { bars: 4, chords: 'I | vi | IV | V7', drums: 'build', perc: 'main', bass: 'shuffle', keys: 'xmas', name: 'Mise en marche' },
      verse: { bars: 16, chords: 'I | I | IV | iv6>3 | I | vi | ii7 | V7', drums: 'main', perc: 'main', bass: 'shuffle', keys: 'xmas', strings: 'sustain', lead: 'verse' },
      pre: { bars: 8, chords: 'I | III7 | vi | iv6>3 | I>7 | VI7 | ii7 | V7', drums: 'main', perc: 'main', bass: 'shuffle', keys: 'xmas', strings: 'sustain', lead: 'long' },
      chorus: { bars: 8, chords: 'I | vi | IV | V7 | I | vi | ii7/V7 | I', drums: 'full', perc: 'full', bass: 'shuffle', keys: 'xmas', strings: 'sustain', arp: 'toll', lead: 'hook' },
      bridge: { bars: 8, chords: 'III7 | vi | III7 | vi | iv6>3 | I>7 | VI7/ii7 | V7', drums: 'main', perc: 'main', bass: 'shuffle', keys: 'xmas', strings: 'sustain', lead: 'long', name: 'Pont' },
      outro: { bars: 8, chords: 'I | vi | ii7 | V7', drums: 'full', perc: 'full', bass: 'shuffle', keys: 'xmas', strings: 'sustain', arp: 'toll', lead: 'answer', name: 'Coda', fill: false },
    },
    form: 'intro launch verse pre chorus verse pre chorus bridge verse chorus*2 outro',
  },

  // Soul joyeuse : boucle à 7e, Rhodes haché, basse Motown, walking au refrain, solo d'harmonica
  lovely: {
    key: 'C♯ minor', groove: 'soul', emotion: 'joie',
    sections: {
      intro: { bars: 8, chords: 'i7 | IV7 | VIImaj7 | VImaj7', drums: 'light', keys: 'ballad' },
      verse: { bars: 16, chords: 'i7 | IV7 | VIImaj7 | VImaj7', drums: 'main', perc: 'main', bass: 'motown', keys: 'chop', lead: 'verse' },
      chorus: { bars: 16, chords: 'VImaj7 | VII7 | i7 | i7', drums: 'full', perc: 'full', bass: 'walking', keys: 'block4', lead: 'hook' },
      solo: { bars: 16, chords: 'i7 | IV7 | VIImaj7 | VImaj7', drums: 'full', bass: 'motown', keys: 'chop', lead: 'solo' },
      outro: { bars: 8, chords: 'i7 | IV7 | VIImaj7 | VImaj7', drums: 'light', bass: 'whole', keys: 'ballad', lead: 'long', fill: false },
    },
    form: 'intro verse chorus verse chorus solo chorus*2 outro',
  },

  /* ================= Mesures ternaires ================= */

  // Valse pop (modèle original) : « oum-pa-pa » du piano, basse sur le 1, refrain où l'arpège de valse et les cordes s'ouvrent ;
  // meter : mesure de la chanson (l'assistant s'ouvre dans cette mesure)
  lampions: {
    key: 'F major', groove: 'softpop', emotion: 'nostalgie', meter: '3/4',
    sections: {
      intro: { bars: 8, chords: 'I | vi | ii7 | V7', drums: 'off', keys: 'arpvalse', lead: 'long' },
      verse: { bars: 16, chords: 'I | I | vi | vi | ii7 | V7 | I | V7', drums: 'main', bass: 'valsepop', keys: 'valse3', lead: 'verse' },
      chorus: { bars: 16, chords: 'IV | V7 | iii | vi | ii7 | V7 | I | I', drums: 'full', bass: 'valsepop', keys: 'arpvalse', strings: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'vi | III7 | vi | II7 | ii7 | V7 | I | V7', drums: 'light', bass: 'valse', keys: 'valse3', strings: 'swell', lead: 'long', name: 'Pont' },
      outro: { bars: 8, chords: 'I | vi | ii7 | V7 | I | IV | I | I', drums: 'off', bass: 'whole', keys: 'arpvalse', strings: 'sustain', lead: 'answer', fill: false },
    },
    form: 'intro verse chorus verse chorus bridge chorus outro',
  },

  // Slow doo-wop 12/8 (modèle original) : cycle I–vi–IV–V, piano en triolets plaqués, basse qui balance, sax ténor
  samedisoir: {
    key: 'E♭ major', groove: 'soul', emotion: 'tendresse', meter: '12/8',
    sections: {
      intro: { bars: 4, chords: 'I | vi | IV | V7', drums: 'light', keys: 'triolets128', lead: 'long' },
      verse: { bars: 8, chords: 'I | vi | IV | V7', drums: 'main', bass: 'slow128', keys: 'triolets128', pad: 'sustain', lead: 'verse' },
      chorus: { bars: 8, chords: 'IV | iv | I | I7 | ii7 | V7 | I | V7', drums: 'full', bass: 'shuffle128', keys: 'triolets128', pad: 'sustain', lead: 'hook' },
      bridge: { bars: 8, chords: 'III7 | III7 | vi | vi | II7 | II7 | ii7 | V7', drums: 'main', bass: 'slow128', keys: 'berce128', pad: 'swell', lead: 'solo', name: 'Pont' },
      outro: { bars: 4, chords: 'I | vi | IV | I', drums: 'light', bass: 'whole', keys: 'arp128', pad: 'sustain', lead: 'answer', fill: false },
    },
    form: 'intro verse verse chorus verse chorus bridge chorus outro',
  },
};
