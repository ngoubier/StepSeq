/*
 * Band : catalogue des groupes virtuels (styles, inspirations, musiciens, kits de batterie).
 *
 * Chaque style propose des « inspirations » (10 pour les quatre premiers, une chanson de démo pour ceux de nov. 2026) ; chaque
 * inspiration réunit des musiciens. Un musicien a un rôle (batteur, bassiste, clavier nappe…) et :
 *  - pour un instrumentiste : 6 choix, le premier est l'instrument phare, les 5 suivants les conseillés ;
 *  - pour le batteur / percussionniste : une liste d'éléments (kick, snare…) et 6 kits (le premier = phare).
 *
 * Notation d'un choix d'instrument :
 *  - « j:A48 »          : synthé analogique Roland Juno-106, patch d'usine A48 (piste Synthé) ;
 *  - « syn_moogbass »   : un instrument du catalogue (js/sounds.js), sa famille est retrouvée automatiquement.
 * Notation d'un élément de batterie : un type de SS.DRUM_TYPES (« bd », « sd », « hh »…),
 * éventuellement suivi de « @Machine » pour imposer une boîte à rythmes (« cp@RolandTR909 »).
 *
 * Ce fichier ne touche pas au DOM : il est testé sous Node (tests/band.test.js).
 */
window.SS = window.SS || {};
(() => {
  /* ---------- Rôles ---------- */
  const ROLES = {
    drums: { label: 'Batteur', short: 'Batterie', kind: 'kit', color: '#e3179c', icon: 'drums' },
    perc: { label: 'Percussionniste', short: 'Percu', kind: 'kit', color: '#f08a00', icon: 'perc' },
    bass: { label: 'Bassiste', short: 'Basse', cat: 'mono', color: '#3fcf3f', icon: 'bass', families: ['bass'] },
    pad: { label: 'Clavier nappe', short: 'Nappe', cat: 'chord', color: '#4f6bff', icon: 'pad', families: ['pads', 'strings', 'voices'] },
    arp: { label: 'Clavier arpège', short: 'Arpège', cat: 'arp', color: '#13c2a3', icon: 'arp', families: ['synth', 'mallets', 'keys'] },
    lead: { label: 'Clavier lead', short: 'Lead', cat: 'mono', color: '#9b5cff', icon: 'lead', families: ['synth', 'winds', 'brass'] },
    keys: { label: 'Pianiste', short: 'Piano', cat: 'chord', color: '#f5c400', icon: 'keys', families: ['keys', 'organ'] },
    guitar: { label: 'Guitariste', short: 'Guitare', cat: 'chord', color: '#ff4d6d', icon: 'guitar', families: ['guitar'] },
    strings: { label: 'Cordes', short: 'Cordes', cat: 'chord', color: '#1ea7ff', icon: 'strings', families: ['strings'] },
    sax: { label: 'Saxophoniste', short: 'Sax', cat: 'mono', color: '#c9a227', icon: 'sax', families: ['winds'] },
    // section de cuivres (salsa, soul, funk) : deux trompettes et un trombone en accords serrés, jeu choisi par scène
    brass: { label: 'Cuivres', short: 'Cuivres', cat: 'chord', color: '#e8b04a', icon: 'brass', families: ['brass'] },
    vox: { label: 'Voix / vocoder', short: 'Voix', cat: 'mono', color: '#c0c0c0', icon: 'vox', families: ['voices', 'synth'] },
    orch: { label: 'Orchestre', short: 'Orchestre', cat: 'mono', color: '#ff8a3d', icon: 'strings', families: ['strings', 'winds', 'brass'] },
    // section de cuivres (js/horns.js) : une formation par style, une piste par musicien, jeu choisi par scène
    horns: { label: 'Section de cuivres', short: 'Cuivres', cat: 'mono', color: '#e8b23a', icon: 'brass', families: ['brass', 'winds'] },
    fx: { label: 'Effets (montées, impacts)', short: 'Effets', cat: 'mono', color: '#7a8a99', icon: 'fx', families: ['fx', 'pads'] },
    // musicien génératif (js/ambient.js) : une piste générative, un module (Jardin, Paysage, Fresque)
    ambient: { label: 'Ambient', short: 'Ambient', cat: 'mono', color: '#6fe3c8', icon: 'ambient', families: ['ambient'] },
    // musicien Sampler (js/samplerband.js) : une piste Échantillonneur qui joue une boucle, son jeu choisi par scène
    sampler: { label: 'Sampler', short: 'Sampler', cat: 'mono', color: '#f5a524', icon: 'sampler', families: ['sampler'] },
  };

  /* Ordre de placement sur la scène : fond (rythmique), milieu (claviers), devant (solistes). */
  const STAGE_ROWS = [
    ['perc', 'drums', 'fx'],
    ['pad', 'keys', 'strings', 'orch', 'ambient', 'sampler', 'arp'],
    ['bass', 'lead', 'vox', 'sax', 'brass', 'horns', 'guitar'],
  ];

  /* ---------- Kits de batterie ----------
   * Boîtes à rythmes de tidal-drum-machines (sons disponibles relevés dans la bibliothèque),
   * ou kits composés de banques Dirt-Samples / VCSL. */
  const KITS = {
    RolandTR808: { label: 'Roland TR-808', year: 1980, sounds: 'bd cb cp cr hh ht lt mt oh perc rim sd sh' },
    RolandTR909: { label: 'Roland TR-909', year: 1983, sounds: 'bd cp cr hh ht lt mt oh rd rim sd' },
    RolandTR707: { label: 'Roland TR-707', year: 1985, sounds: 'bd cb cp cr hh ht lt mt oh rim sd tb' },
    RolandTR606: { label: 'Roland TR-606', year: 1981, sounds: 'bd cr hh ht lt oh sd' },
    RolandCompurhythm78: { label: 'Roland CR-78', year: 1978, sounds: 'bd cb hh misc oh perc sd tb' },
    LinnDrum: { label: 'LinnDrum', year: 1982, sounds: 'bd cb cp cr hh ht lt mt oh perc rd rim sd sh tb' },
    LinnLM1: { label: 'Linn LM-1', year: 1980, sounds: 'bd cb cp hh ht lt oh perc rim sd sh tb' },
    Linn9000: { label: 'Linn 9000', year: 1984, sounds: 'bd cb cr hh ht lt mt oh perc rd rim sd tb' },
    OberheimDMX: { label: 'Oberheim DMX', year: 1981, sounds: 'bd cp cr hh ht lt mt oh rd rim sd sh tb' },
    EmuDrumulator: { label: 'E-mu Drumulator', year: 1983, sounds: 'bd cb cp cr hh ht lt mt oh perc rim sd' },
    EmuSP12: { label: 'E-mu SP-12', year: 1985, sounds: 'bd cb cp cr hh ht lt misc mt oh perc rd rim sd' },
    SimmonsSDS5: { label: 'Simmons SDS-5', year: 1981, sounds: 'bd hh ht lt mt oh rim sd' },
    KorgMinipops: { label: 'Korg Mini Pops', year: 1966, sounds: 'bd hh misc oh sd' },
    AkaiMPC60: { label: 'Akai MPC60', year: 1988, sounds: 'bd cp cr hh ht lt misc mt oh perc rd rim sd' },
    RolandR8: { label: 'Roland R-8', year: 1989, sounds: 'bd cb cp cr hh ht lt mt oh perc rd rim sd sh tb' },
    KorgM1: { label: 'Korg M1', year: 1988, sounds: 'bd cb cp cr hh ht misc mt oh perc rd rim sd sh tb' },
    RolandMC303: { label: 'Roland MC-303', year: 1996, sounds: 'bd cb cp fx hh ht lt misc mt oh perc rd rim sd sh tb' },
    dirt808: {
      label: 'Dirt-Samples · 808',
      source: 'dirt',
      map: { bd: '808bd', sd: '808sd', hh: '808hc', oh: '808oh', cr: '808cy', lt: '808lt', mt: '808mt', ht: '808ht', cp: 'realclaps', cb: 'cb', rim: 'rs' },
    },
    dirtclub: {
      label: 'Dirt-Samples · club',
      source: 'dirt',
      map: { bd: 'clubkick', sd: 'sn', cp: 'realclaps', hh: 'hh', oh: 'ho', cr: 'cr', lt: 'lt', mt: 'mt', ht: 'ht', cb: 'cb', perc: 'perc', rim: 'rs', fx: 'noise' },
    },
    // « banque#n » : l'échantillon n de la banque (charleston fermé / ouvert, coups de cymbale…) ; sans #, le premier
    vcsl: {
      label: 'Percussions acoustiques (VCSL)',
      source: 'vcsl',
      map: {
        bd: 'bassdrum1', sd: 'snare_modern#14', rim: 'snare_rim#0', hh: 'hihat#6', oh: 'hihat#13', cp: 'clap',
        cr: 'sus_cymbal#12', rd: 'sus_cymbal#15', lt: 'tom2_stick', mt: 'tom_mallet', ht: 'tom_stick',
        tb: 'tambourine', sh: 'cabasa', cb: 'cowbell', perc: 'conga', misc: 'bongo',
      },
    },
    // batteries enregistrées (bibliothèque « live », samples/live, tools/live-drums.py) : banque « <kit>_<élément> », rangée
    // par niveaux de frappe joués selon la vélocité (SS.LAYERED_DRUM_LIBS). Kits à deux toms : tom aigu = tom médium accordé
    // plus haut ; un élément absent du kit d'origine est pris au kit pop (banque pop_…).
    livePop: { label: 'Batterie pop · Pearl (enregistrée)', source: 'live', map: { bd: 'pop_bd', sd: 'pop_sd', rim: 'pop_rim', cp: 'pop_cp', hh: 'pop_hh', oh: 'pop_oh', lt: 'pop_lt', mt: 'pop_mt', ht: 'pop_ht', cr: 'pop_cr', rd: 'pop_rd', cb: 'pop_cb', tb: 'pop_tb', sh: 'pop_sh', perc: 'pop_perc', misc: 'pop_misc' } },
    liveRock: { label: 'Batterie rock · Ludwig (enregistrée)', source: 'live', map: { bd: 'rock_bd', sd: 'rock_sd', rim: 'rock_rim', cp: 'rock_cp', hh: 'rock_hh', oh: 'rock_oh', lt: 'rock_lt', mt: 'rock_mt', ht: 'rock_ht', cr: 'rock_cr', rd: 'rock_rd', cb: 'rock_cb', tb: 'rock_tb', sh: 'rock_sh', perc: 'rock_perc', misc: 'rock_misc' } },
    liveBallade: { label: 'Batterie ballade · Tama jazz (enregistrée)', source: 'live', map: { bd: 'ballade_bd', sd: 'ballade_sd', rim: 'ballade_rim', cp: 'ballade_cp', hh: 'ballade_hh', oh: 'ballade_oh', lt: 'ballade_lt', mt: 'ballade_mt', ht: 'ballade_ht', cr: 'ballade_cr', rd: 'ballade_rd', cb: 'ballade_cb', tb: 'ballade_tb', sh: 'ballade_sh', perc: 'ballade_perc', misc: 'ballade_misc' } },
    liveRods: { label: 'Ballade feutrée · fagots (enregistrée)', source: 'live', map: { bd: 'rods_bd', sd: 'rods_sd', rim: 'rods_rim', cp: 'rods_cp', hh: 'rods_hh', oh: 'rods_oh', lt: 'rods_lt', mt: 'rods_mt', ht: 'rods_ht', cr: 'rods_cr', rd: 'rods_rd', cb: 'rods_cb', tb: 'rods_tb', sh: 'rods_sh', perc: 'rods_perc', misc: 'rods_misc' } },
    liveReggae: { label: 'Batterie reggae roots · accordée haut (enregistrée)', source: 'live', labels: { perc: 'Rimshot (bord de caisse)' }, map: { bd: 'reggae_bd', sd: 'reggae_sd', rim: 'reggae_rim', cp: 'reggae_cp', hh: 'reggae_hh', oh: 'reggae_oh', lt: 'reggae_lt', mt: 'reggae_mt', ht: 'reggae_ht', cr: 'reggae_cr', rd: 'reggae_rd', cb: 'reggae_cb', tb: 'reggae_tb', sh: 'reggae_sh', perc: 'reggae_perc', misc: 'reggae_misc' } },
    liveCajon: { label: 'Cajón et percussions (enregistrés)', source: 'live', map: { bd: 'cajon_bd', sd: 'cajon_sd', rim: 'cajon_rim', cp: 'cajon_cp', hh: 'cajon_hh', oh: 'cajon_oh', lt: 'cajon_lt', mt: 'cajon_mt', ht: 'cajon_ht', cr: 'cajon_cr', rd: 'cajon_rd', cb: 'cajon_cb', tb: 'cajon_tb', sh: 'cajon_sh', perc: 'cajon_perc', misc: 'cajon_misc' } },
    liveTama: { label: 'Batterie studio · Tama stéréo (enregistrée)', source: 'live', map: { bd: 'tama_bd', sd: 'tama_sd', rim: 'tama_rim', cp: 'pop_cp', hh: 'tama_hh', oh: 'tama_oh', lt: 'tama_lt', mt: 'tama_mt', ht: 'tama_ht', cr: 'tama_cr', rd: 'tama_rd', cb: 'tama_cb', tb: 'tama_tb', sh: 'pop_sh', perc: 'tama_perc', misc: 'tama_misc' } },
    liveChristmas: { label: 'Kit Christmas · Big Rusty Drums, grelots, claps, timbales (enregistrés)', source: 'live', labels: { sh: 'Grelots', cp: 'Claps', perc: 'Timbales', tb: 'Tambourin', cb: 'Cloche de ride', misc: 'Crash inversée' }, map: { bd: 'christmas_bd', sd: 'christmas_sd', rim: 'christmas_rim', cp: 'christmas_cp', hh: 'christmas_hh', oh: 'christmas_oh', lt: 'christmas_lt', mt: 'christmas_mt', ht: 'christmas_ht', cr: 'christmas_cr', rd: 'christmas_rd', cb: 'christmas_cb', tb: 'christmas_tb', sh: 'christmas_sh', perc: 'christmas_perc', misc: 'christmas_misc' } },
    livePacific: { label: 'Batterie Pacific (enregistrée)', source: 'live', map: { bd: 'pacific_bd', sd: 'pacific_sd', rim: 'pop_rim', cp: 'pop_cp', hh: 'pacific_hh', oh: 'pacific_oh', lt: 'pacific_lt', mt: 'pacific_mt', ht: 'pacific_ht', cr: 'pacific_cr', rd: 'pacific_rd', cb: 'pop_cb', tb: 'pop_tb', sh: 'pop_sh', perc: 'pacific_perc', misc: 'pacific_misc' } },
    // salsa : percussions latines enregistrées (VCSL) et timbales (General MIDI FluidR3) ; congas, bongos, campana et güiro
    // changent de manière de jouer avec la frappe (léger : talon-pointe / martillo étouffé / col de la cloche / coup de
    // güiro ; moyen : slap / bongo ouvert ; fort : conga ouverte / bongo grave / bouche de la cloche / long grattage)
    liveSalsa: {
      label: 'Percussions salsa · congas, bongos, timbales, clave, güiro (enregistrées)', source: 'live',
      labels: { bd: 'Tumba (bombo)', sd: 'Timbales', rim: 'Cáscara (coque)', cp: 'Clave', hh: 'Güiro (coup)', oh: 'Campana', cb: 'Cloche du bongo', perc: 'Congas', misc: 'Bongos', lt: 'Tumba', mt: 'Conga', ht: 'Quinto', sh: 'Güiro', tb: 'Maracas' },
      map: { bd: 'salsa_bd', sd: 'salsa_sd', rim: 'salsa_rim', cp: 'salsa_cp', hh: 'salsa_hh', oh: 'salsa_oh', lt: 'salsa_lt', mt: 'salsa_mt', ht: 'salsa_ht', cr: 'salsa_cr', rd: 'salsa_rd', cb: 'salsa_cb', tb: 'salsa_tb', sh: 'salsa_sh', perc: 'salsa_perc', misc: 'salsa_misc' },
    },
    // percussions d'orchestre (VCSL) de l'assistant « Musique de film » (js/film.js) : frappées sur les repères
    orchperc: {
      label: 'Percussions d’orchestre (VCSL)',
      source: 'vcsl',
      labels: { lt: 'Timbale', mt: 'Timbale (roulement)', bd: 'Grosse caisse', sd: 'Caisse claire', cr: 'Cymbale suspendue', oh: 'Cymbale (crescendo)', ht: 'Cymbales frappées', rd: 'Triangle', misc: 'Tam-tam' },
      map: { lt: 'timpani', mt: 'timpani_roll', bd: 'bassdrum1', sd: 'snare_hi', cr: 'sus_cymbal#12', oh: 'sus_cymbal#6', ht: 'clash', rd: 'triangles#4', misc: 'gong' },
    },
    // percussions de Noël (VCSL) du modèle « Clichés » de pop de Noël : grelots, claps, timbales, tambourin
    noel: {
      label: 'Percussions de Noël (VCSL)',
      source: 'vcsl',
      labels: { sh: 'Grelots', cp: 'Claps', perc: 'Timbales', tb: 'Tambourin', misc: 'Woodblock' },
      map: { sh: 'sleighbells#0', cp: 'clap', perc: 'timpani#4', tb: 'tambourine', misc: 'woodblock', cb: 'cowbell', rim: 'snare_rim#0' },
    },
    // kit composé de boîtes à rythmes : « Machine#n » = l'échantillon n de cette machine ; `fx` : effets posés sur la piste
    // de l'élément. Reverb gated (fx.gated) : calculée une fois dans l'échantillon, rien de plus à la lecture.
    LinnGated: {
      label: 'LinnDrum gated (années 80)',
      year: 1982,
      source: 'tdm',
      map: {
        bd: 'LinnDrum', sd: 'LinnDrum#1', cp: 'LinnDrum', rim: 'LinnDrum', hh: 'LinnDrum#1', oh: 'LinnDrum',
        lt: 'LinnDrum', mt: 'LinnDrum', ht: 'LinnDrum', cr: 'LinnDrum', rd: 'LinnDrum', cb: 'LinnDrum', tb: 'LinnDrum', sh: 'LinnDrum', perc: 'LinnDrum',
      },
      fx: { sd: { gated: 0.7 }, cp: { gated: 0.55 }, lt: { gated: 0.5 }, mt: { gated: 0.5 }, ht: { gated: 0.5 } },
    },
    // kits French touch / électro saturée : boîtes à rythmes avec distorsion et pièce par élément (`fx`)
    ElectroPunch: {
      label: 'Électro qui tape (909 saturée)',
      year: 2007,
      source: 'tdm',
      map: {
        bd: 'RolandTR909', sd: 'RolandTR909', cp: 'RolandTR909', rim: 'RolandTR909', hh: 'RolandTR909', oh: 'RolandTR909',
        lt: 'RolandTR909', mt: 'RolandTR909', ht: 'RolandTR909', cr: 'RolandTR909', rd: 'RolandTR909', cb: 'RolandTR808', tb: 'RolandTR707', sh: 'RolandTR808', perc: 'RolandTR808',
      },
      fx: {
        bd: { dist: 0.8, distMode: 'soft', distDrive: 0.65, distTone: 9000 },
        sd: { dist: 0.6, distMode: 'hard', distDrive: 0.45, distTone: 8000 },
        cp: { dist: 0.5, distMode: 'hard', distDrive: 0.4, distTone: 9000, room: 0.15, roomSize: 0.5 },
        hh: { dist: 0.4, distMode: 'bits', distDrive: 0.3, distTone: 14000 },
      },
    },
    HouseComp: {
      label: 'House compressé (909 + pièce)',
      year: 1997,
      source: 'tdm',
      map: {
        bd: 'RolandTR909', sd: 'RolandTR909', cp: 'RolandTR909', rim: 'RolandTR909', hh: 'RolandTR909', oh: 'RolandTR909',
        lt: 'RolandTR909', mt: 'RolandTR909', ht: 'RolandTR909', cr: 'RolandTR909', rd: 'RolandTR909', cb: 'RolandTR808', tb: 'RolandTR707', sh: 'RolandTR808', perc: 'RolandTR808',
      },
      fx: {
        bd: { dist: 0.4, distMode: 'soft', distDrive: 0.35, distTone: 12000 },
        cp: { room: 0.25, roomSize: 0.6, roomLp: 7000 },
      },
    },
    // techno mélodique : caisse claire sèche qui claque comme un coup de feu (attaque nette, pas de reverb) : 909 claquante
    // un peu saturée, ou R-8 très mordante ; le clap reste en touches (groove « afterlife »)
    TechFat: {
      label: 'Techno, caisse claire sèche (909 qui claque)',
      year: 2016,
      source: 'tdm',
      map: {
        bd: 'RolandTR909', sd: 'RolandTR909#2', cp: 'RolandTR909', rim: 'RolandTR909', hh: 'RolandTR909', oh: 'RolandTR909',
        lt: 'RolandTR909', mt: 'RolandTR909', ht: 'RolandTR909', cr: 'RolandTR909', rd: 'RolandTR909', cb: 'RolandTR808', tb: 'RolandTR707', sh: 'RolandTR808', perc: 'RolandTR808',
      },
      fx: {
        sd: { dist: 0.3, distMode: 'hard', distDrive: 0.3, distTone: 11000 },
        cp: { room: 0.12, roomSize: 0.4, roomLp: 7000 },
      },
    },
    TechGated: {
      label: 'Techno, caisse claire sèche (R-8 mordante)',
      year: 2016,
      source: 'tdm',
      map: {
        bd: 'RolandTR909', sd: 'RolandR8#10', cp: 'RolandTR909', rim: 'RolandTR909', hh: 'RolandTR909', oh: 'RolandTR909',
        lt: 'RolandTR909', mt: 'RolandTR909', ht: 'RolandTR909', cr: 'RolandTR909', rd: 'RolandTR909', cb: 'RolandTR808', tb: 'RolandTR707', sh: 'RolandTR808', perc: 'RolandTR808',
      },
      fx: { sd: { dist: 0.2, distMode: 'hard', distDrive: 0.25, distTone: 12000 } },
    },
    // batterie General MIDI (bibliothèque « gm ») : seul kit proposé en mode General MIDI
    gm: {
      label: 'Batterie General MIDI',
      source: 'gm',
      map: { bd: '36', sd: '38', cp: '39', rim: '37', hh: '42', oh: '46', lt: '41', mt: '45', ht: '48', cr: '49', rd: '51', cb: '56', sh: '70', tb: '54', perc: '63', misc: '60', fx: '71' },
    },
  };
  // un élément absent d'un kit est emprunté au premier de ces kits qui l'a
  const FALLBACK_KITS = ['RolandTR808', 'LinnDrum', 'RolandMC303'];

  /* Éléments de batterie proposés en plus de ceux du preset (décochés) */
  const EXTRA_PIECES = {
    drums: ['bd', 'sd', 'cp', 'rim', 'hh', 'oh', 'lt', 'mt', 'ht', 'cr', 'rd', 'cb', 'tb', 'sh'],
    perc: ['tb', 'sh', 'cb', 'perc', 'misc', 'rim'],
  };

  /* ---------- Raccourcis de saisie ---------- */
  const m = (role, pick, extra = {}) => ({ role, pick: pick.split(/\s+/), ...extra });
  const kit = (role, pieces, kits, extra = {}) => ({ role, pieces: pieces.split(/\s+/), kits: kits.split(/\s+/), ...extra });
  const opt = { optional: true };

  /* Kits types */
  const K80 = 'LinnDrum RolandTR707 OberheimDMX RolandTR808 EmuDrumulator dirt808';
  const KEDM = 'RolandTR909 dirtclub RolandTR808 AkaiMPC60 EmuSP12 KorgM1';
  const KPERC = 'vcsl LinnDrum RolandTR707 RolandTR808 RolandR8 dirtclub';
  const KSALSA = 'liveSalsa vcsl LinnDrum RolandR8 RolandTR707 dirtclub';
  const KAMB = 'vcsl RolandCompurhythm78 RolandTR606 KorgMinipops LinnDrum dirt808';
  const KTECH = 'RolandTR909 dirtclub RolandTR808 KorgM1 AkaiMPC60 EmuSP12';
  const KFAT = 'TechFat TechGated RolandTR909 dirtclub EmuSP12 AkaiMPC60';
  const KGATED = 'TechGated TechFat RolandTR909 dirtclub EmuSP12 AkaiMPC60';
  /* Effets : bruit blanc filtré (montées), vent, cymbale inversée, ambiances */
  const FX = 'syn_noiseriser syn_wind gm_reverse_cymbal gm_fx_atmosphere gm_fx_sci_fi gm_fx_echoes';

  /* ---------- Styles et inspirations ---------- */
  const STYLES = [
    {
      id: 'synthwave',
      label: 'Synthwave',
      desc: 'Synthés analogiques des années 80, boîtes à rythmes vintage, nappes et arpèges nocturnes.',
      presets: [
        {
          id: 'smalltown',
          song: 'Smalltown Boy',
          artist: 'Bronski Beat',
          year: 1984,
          tempo: 132,
          desc: 'Hi-NRG mélancolique : basse en octaves qui pulse, cordes synthétiques, petite mélodie de cloches.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', K80),
            kit('perc', 'tb sh', KPERC, opt),
            m('bass', 'j:A48 syn_sqbass syn_moogbass dirt_moog j:B38 gm_synth_bass_1', { note: 'Basse en octaves à la croche' }),
            m('pad', 'j:A36 j:A15 gm_synth_strings_1 syn_softpad j:B11 gm_string_ensemble_1', { note: 'Cordes synthétiques en accords tenus' }),
            m('arp', 'j:B48 j:B77 gm_glockenspiel gm_celesta dirt_arpy syn_pluck', { label: 'Clavier ostinato', note: 'Les petites cloches répétées' }),
            m('lead', 'j:A14 gm_lead_3_calliope j:B16 gm_flute syn_triangle j:A51', { note: 'Mélodie aiguë, façon flûte synthétique' }),
          ],
        },
        {
          id: 'nightcall',
          song: 'Nightcall',
          artist: 'Kavinsky',
          year: 2010,
          tempo: 91,
          desc: 'Darksynth nocturne : basse saturée et lente, voix robotique vocodée, nappes sombres.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', 'LinnDrum RolandTR808 OberheimDMX RolandTR707 EmuSP12 dirt808'),
            m('bass', 'syn_moogbass j:B68 syn_reese syn_sawbass dirt_moog j:A55', { note: 'Grosse basse ladder, notes longues' }),
            m('pad', 'j:B43 j:B81 syn_superpad gm_pad_warm gm_synth_strings_2 j:B56', { note: 'Ensemble sombre, accords mineurs' }),
            m('vox', 'syn_vocoder gm_lead_6_voice gm_synth_choir j:A17 gm_pad_choir gm_voice_oohs', { label: 'Voix robot (vocoder)' }),
            m('lead', 'j:A53 syn_guitsynth gm_lead_2_sawtooth syn_saw j:A51 gm_lead_8_bass_lead', { note: 'Le thème en dent de scie' }),
            m('arp', 'j:A46 syn_pluck j:B24 dirt_arpy gm_lead_1_square j:B17', opt),
          ],
        },
        {
          id: 'blinding',
          song: 'Blinding Lights',
          artist: 'The Weeknd',
          year: 2019,
          tempo: 171,
          desc: 'Synth-pop rétro et rapide : riff de synthé brillant, basse sautillante, batterie LinnDrum.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', 'LinnGated LinnDrum OberheimDMX RolandTR707 EmuSP12 RolandTR808'),
            kit('perc', 'tb sh', 'LinnGated LinnDrum vcsl RolandTR707 RolandTR808 RolandR8', opt),
            m('bass', 'syn_blbass syn_sqbass j:A48 syn_moogbass gm_synth_bass_2 syn_sawbass', { note: 'Basse en croches rebondissantes' }),
            m('lead', 'syn_bllead syn_supersaw j:A52 gm_lead_2_sawtooth syn_saw gm_synth_brass_1', { label: 'Clavier lead (riff)', note: 'Le riff principal' }),
            m('pad', 'syn_blpad j:A15 syn_superpad syn_blstab gm_pad_poly gm_synth_strings_1'),
            m('arp', 'syn_blarp syn_pluck j:B24 dirt_arpy gm_lead_1_square syn_blpluck'),
          ],
        },
        {
          id: 'sweetdreams',
          song: 'Sweet Dreams',
          artist: 'Eurythmics',
          year: 1983,
          tempo: 126,
          desc: 'Synth-pop froide : riff de basse séquencé hypnotique, cordes synthétiques, contre-chant de flûte.',
          musicians: [
            kit('drums', 'bd sd hh oh cr', 'OberheimDMX LinnDrum LinnLM1 RolandTR808 EmuDrumulator RolandTR707'),
            m('bass', 'syn_moogbass dirt_moog j:A55 syn_sawbass j:B68 gm_synth_bass_1', { label: 'Bassiste (riff séquencé)' }),
            m('pad', 'gm_synth_strings_1 j:A36 j:A15 gm_string_ensemble_2 syn_softpad j:B11'),
            m('lead', 'j:A14 gm_flute gm_pan_flute gm_ocarina gm_recorder syn_triangle', { note: 'La petite ligne de flûte' }),
            m('strings', 'libre_cello j:B83 gm_viola gm_string_ensemble_1 gm_tremolo_strings j:B12', { cat: 'mono', label: 'Cordes (contre-chant)', optional: true }),
          ],
        },
        {
          id: 'takeonme',
          song: 'Take On Me',
          artist: 'a-ha',
          year: 1985,
          tempo: 169,
          desc: 'Synth-pop lumineuse : riff de synthé bondissant, basse rebondie, cuivres synthétiques et guitare claire.',
          musicians: [
            kit('drums', 'bd sd hh oh cr tb', 'LinnDrum RolandTR707 OberheimDMX RolandTR808 RolandTR909 EmuDrumulator'),
            m('bass', 'gm_synth_bass_2 j:A48 syn_sqbass gm_electric_bass_finger dirt_jvbass syn_sawbass'),
            m('lead', 'j:A51 gm_lead_1_square syn_square gm_lead_3_calliope j:B71 syn_chip', { label: 'Clavier lead (riff)' }),
            m('pad', 'j:A11 j:A16 gm_synth_brass_1 syn_softpad gm_pad_warm j:B55', { label: 'Clavier nappe (cuivres)' }),
            m('keys', 'j:A27 gm_epiano1 piano j:B61 gm_epiano2 vcsl_fmpiano', { label: 'Clavier accords' }),
            m('guitar', 'libre_guitar_clean gm_electric_guitar_muted gm_electric_guitar_jazz dirt_gtr libre_guitar_folk j:A44', opt),
          ],
        },
        {
          id: 'taintedlove',
          song: 'Tainted Love',
          artist: 'Soft Cell',
          year: 1981,
          tempo: 144,
          desc: 'Synth-pop minimaliste : boîte à rythmes vintage, basse synthé, les deux notes « bink-bink ».',
          musicians: [
            kit('drums', 'bd sd hh oh', 'RolandCompurhythm78 KorgMinipops RolandTR808 RolandTR606 LinnLM1 dirt808'),
            m('bass', 'syn_sqbass j:A55 syn_sawbass gm_synth_bass_1 dirt_moog syn_moogbass'),
            m('keys', 'j:A21 gm_drawbar_organ j:A23 syn_square gm_synth_brass_2 j:A11', { label: 'Clavier accords' }),
            m('lead', 'syn_chip j:B77 gm_lead_1_square j:A31 gm_glockenspiel syn_pluck', { label: 'Clavier « bink-bink »' }),
            m('pad', 'gm_synth_strings_2 j:B11 syn_softpad gm_pad_warm j:A36 gm_string_ensemble_1', opt),
          ],
        },
        {
          id: 'enjoysilence',
          song: 'Enjoy the Silence',
          artist: 'Depeche Mode',
          year: 1990,
          tempo: 113,
          desc: 'Synth-pop sombre : nappes de chœurs, riff de guitare claire, basse synthé ronde.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', 'EmuSP12 AkaiMPC60 LinnDrum OberheimDMX RolandTR909 Linn9000'),
            kit('perc', 'tb sh', KPERC, opt),
            m('bass', 'syn_moogbass j:B68 syn_sawbass gm_synth_bass_2 dirt_moog j:A48'),
            m('pad', 'gm_pad_choir j:A17 gm_synth_choir j:B23 syn_superpad gm_choir_aahs', { label: 'Clavier nappe (chœurs)' }),
            m('guitar', 'libre_guitar_clean gm_electric_guitar_jazz dirt_gtr gm_electric_guitar_muted libre_guitar_folk j:B22', { cat: 'mono', note: 'Le riff en notes simples' }),
            m('lead', 'j:A52 gm_lead_8_bass_lead gm_synth_brass_1 syn_saw j:A53 gm_lead_2_sawtooth'),
          ],
        },
        {
          id: 'runninghill',
          song: 'Running Up That Hill',
          artist: 'Kate Bush',
          year: 1985,
          tempo: 108,
          desc: 'Art-pop épique : toms LinnDrum martelés, riff de violoncelle synthétique, nappes de cordes.',
          musicians: [
            kit('drums', 'bd sd hh lt mt ht', 'LinnDrum OberheimDMX SimmonsSDS5 EmuDrumulator LinnLM1 RolandTR707', { note: 'Les toms sont au cœur du morceau' }),
            m('bass', 'syn_sub j:A55 syn_moogbass gm_synth_bass_1 gm_fretless_bass dirt_moog'),
            m('strings', 'j:B83 libre_cello gm_synth_strings_2 gm_string_ensemble_1 j:B12 gm_viola', { cat: 'mono', label: 'Cordes (riff de violoncelle)' }),
            m('pad', 'j:B81 j:B43 gm_synth_strings_1 syn_superpad gm_pad_bowed j:A36'),
            m('lead', 'j:A14 gm_pan_flute j:B16 gm_shakuhachi syn_triangle gm_ocarina', opt),
          ],
        },
        {
          id: 'midnightcity',
          song: 'Midnight City',
          artist: 'M83',
          year: 2011,
          tempo: 105,
          desc: 'Électro-pop rêveuse : riff de synthé façon voix, batterie massive, solo de saxophone final.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', 'LinnDrum RolandTR909 OberheimDMX RolandTR808 EmuSP12 dirtclub'),
            m('bass', 'syn_sawbass syn_moogbass j:A48 gm_synth_bass_2 syn_reese dirt_moog'),
            m('lead', 'gm_lead_6_voice gm_synth_choir j:A53 syn_supersaw gm_lead_2_sawtooth j:A17', { label: 'Clavier lead (riff vocal)' }),
            m('pad', 'syn_superpad j:B56 gm_pad_halo j:A15 gm_pad_warm syn_glasspad'),
            m('sax', 'gm_alto_sax vcsl_sax gm_tenor_sax dirt_sax gm_soprano_sax j:B37', { note: 'Le solo final' }),
            m('arp', 'j:B24 syn_pluck j:A46 dirt_arpy gm_lead_1_square j:B48', opt),
          ],
        },
        {
          id: 'realhero',
          song: 'A Real Hero',
          artist: 'College & Electric Youth',
          year: 2010,
          tempo: 96,
          desc: 'Dreamwave douce : nappes chaleureuses, arpèges scintillants, basse ronde, mélodie éthérée.',
          musicians: [
            kit('drums', 'bd sd cp hh oh', 'LinnDrum RolandTR707 RolandTR808 OberheimDMX RolandTR606 dirt808'),
            m('bass', 'j:A55 syn_sub syn_moogbass gm_synth_bass_1 j:B38 dirt_moog'),
            m('pad', 'j:A15 syn_softpad gm_pad_warm j:B56 gm_pad_new_age syn_glasspad'),
            m('arp', 'j:B48 j:B24 syn_pluck gm_celesta dirt_arpy gm_music_box'),
            m('lead', 'j:A14 j:A51 gm_lead_3_calliope syn_triangle gm_pan_flute gm_lead_6_voice'),
          ],
        },
        {
          id: 'neons',
          song: 'Néons en fuite',
          artist: 'Giorgio Moroder, électro-disco 1978 (esprit)',
          year: '',
          tempo: 124,
          desc: 'Électro-disco de poursuite nocturne : basse séquencée en croches piquées sur deux accords, pédale tenue avec un phaser lent, thème en appel et réponse ; le son bouge plus que les notes (filtre, résonance, écho). Titre, basse et thème originaux.',
          musicians: [
            kit('drums', 'bd sd hh oh cr', 'LinnDrum RolandTR808 OberheimDMX RolandTR707 EmuSP12 dirt808'),
            m('bass', 'syn_moogbass j:A48 syn_sqbass dirt_moog syn_sawbass gm_synth_bass_1', { label: 'Basse séquence', note: 'Croches piquées, le filtre fait la musique' }),
            m('pad', 'syn_superpad j:A36 syn_softpad gm_pad_warm gm_synth_strings_1 j:B43', { label: 'Drone', note: 'La tenu, voix Fa → Mi, phaser lent' }),
            m('lead', 'syn_luckyman syn_monolead syn_chariotslead syn_square gm_lead_1_square j:A51', { label: 'Thème (Minimoog)', note: 'L’appel, par phrases de quatre mesures' }),
            m('vox', 'syn_oxygene4 syn_strings80 gm_lead_6_voice syn_triangle gm_synth_choir gm_pan_flute', { label: 'Réponse (douce)', note: 'Monte quand le thème se tait' }),
            m('fx', FX, { note: 'Montée de bruit avant le pont' }),
          ],
        },
        /* Synthwave de nuit : cinq morceaux originaux dans l'esprit de Kavinsky et de Justice (plans dans js/band-songs.js) */
        {
          id: 'autoroute',
          song: 'Autoroute de minuit',
          artist: 'Kavinsky, outrun (esprit)',
          year: '',
          tempo: 118,
          desc: 'Outrun de nuit : couplet sur une pédale de Mi, basse qui roule en doubles croches, arpège en écho ; au refrain la tonique passe en majeur et le thème chante. Titre, grille, basse et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr lt ht', 'LinnGated LinnDrum OberheimDMX RolandTR707 EmuSP12 RolandTR808', { note: 'Caisse claire gated, toms en fin de phrase' }),
            kit('perc', 'tb sh', 'LinnGated LinnDrum RolandTR707 vcsl RolandTR808 RolandR8'),
            m('bass', 'syn_crockett syn_moog16 syn_sh101 syn_minimoog syn_octbass j:A48', { label: 'Basse roulante', note: 'Doubles croches, octave et quinte' }),
            m('arp', 'syn_outrunarp syn_arp80 syn_swpluck syn_blarp j:B24 syn_pluck', { label: 'Arpège Outrun', note: 'Doubles croches dans l’écho' }),
            m('pad', 'syn_realhero syn_bladerunner syn_strings80 syn_blpad j:A15 gm_synth_strings_1'),
            m('lead', 'syn_nightlead syn_swlead syn_bllead syn_guitsynth syn_chariotslead j:A53', { label: 'Lead (thème)', note: 'Le thème du refrain, glissé' }),
            m('fx', FX),
          ],
        },
        {
          id: 'lamedenuit',
          song: 'Lame de nuit',
          artist: 'Kavinsky, darksynth lent (esprit)',
          year: '',
          tempo: 92,
          desc: 'Darksynth lent : basse Moog qui respire, Do mineur qui bascule sur Mi majeur (médiante chromatique), thème long au glissé, chœur robot au refrain, caisse claire gated. Titre, grille et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr lt ht', 'LinnGated LinnDrum OberheimDMX RolandTR808 EmuSP12 RolandTR707'),
            kit('perc', 'tb sh', 'LinnGated LinnDrum RolandTR707 vcsl RolandTR808 RolandR8'),
            m('bass', 'syn_moogronde syn_minimoog syn_moogbass syn_moogsat syn_reese j:B68', { label: 'Basse Moog lente', note: 'Longues notes, octave en appel' }),
            m('pad', 'syn_bladerunner syn_darkpad syn_superpad j:B43 gm_pad_warm gm_synth_strings_2', { note: 'Ensemble sombre' }),
            m('vox', 'syn_vocoder gm_synth_choir syn_synchoir gm_lead_6_voice gm_pad_choir j:A17', { label: 'Chœur robot', note: 'Accords tenus au refrain' }),
            m('lead', 'syn_nightlead syn_guitsynth syn_swlead syn_chariotslead j:A53 gm_lead_2_sawtooth', { label: 'Lead (thème)', note: 'Notes longues, glissé' }),
            m('arp', 'syn_arp80 syn_blarp syn_outrunarp syn_pluck j:B24 dirt_arpy', opt),
            m('fx', FX),
          ],
        },
        {
          id: 'couronne',
          song: 'Couronne d’acier',
          artist: 'Justice, électro baroque (esprit)',
          year: '',
          tempo: 112,
          mix: 'electrobaroque',
          desc: 'Électro baroque saturée : orgue en toccata sur le cycle des quintes, puis riff de stabs distordus, basse à la fuzz en octaves, thème héroïque de guitare synthé ; chœur à la coupure. Titre, riff et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr lt ht', 'ElectroPunch HouseComp RolandTR909 TechFat RolandTR808 AkaiMPC60', { note: 'Kick saturé, caisse claire et clap ensemble' }),
            kit('perc', 'tb cb sh', 'ElectroPunch RolandTR909 RolandTR808 RolandTR707 vcsl RolandR8'),
            m('bass', 'syn_chainsaw syn_octfuzz syn_moogsat syn_dafunk syn_minimoog gm_synth_bass_1', { label: 'Basse saturée', note: 'Octaves en croches, fuzz' }),
            m('brass', 'syn_satstab syn_housebrass syn_jump syn_brass80 syn_discobrass gm_synth_brass_1', { label: 'Stabs saturés', note: 'Le riff syncopé' }),
            m('keys', 'gm_church_organ syn_synorgan gm_drawbar_organ gm_reed_organ gm_harpsichord syn_synharpsi', { label: 'Orgue baroque', note: 'Toccata en doubles croches' }),
            m('lead', 'syn_crushlead syn_guitsynth syn_screamer syn_robotlead gm_overdriven_guitar gm_lead_2_sawtooth', { label: 'Lead saturé (thème)' }),
            m('vox', 'gm_choir_aahs gm_synth_choir syn_vocoder syn_synchoir gm_voice_oohs j:A17', { label: 'Chœur' }),
            m('fx', 'syn_riser syn_noiseriser syn_wind gm_reverse_cymbal gm_fx_atmosphere gm_fx_sci_fi'),
          ],
        },
        {
          id: 'ressac',
          song: 'Ressac de minuit',
          artist: 'Synthwave en 12/8 (modèle original)',
          year: '',
          tempo: 126, // noires : 84 à la noire pointée (le temps du 12/8)
          meter: '12/8',
          desc: 'Synthwave de nuit à quatre temps ternaires, peu rythmée : basse en triolets réguliers (1 2 3, 1 2 3…), arpège en croches de triolet, batterie 707 toute simple (kick sur 1 et 3, caisse claire sur 2 et 4) ; Fa♯ mineur dont la basse descend, napolitain avant le retour. Titre, grille et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd', 'RolandTR707 LinnDrum OberheimDMX RolandTR808 TechFat RolandTR909', { note: 'Kick sur 1 et 3, caisse claire sur 2 et 4, rien d’autre' }),
            m('bass', 'syn_moogsat syn_minimoog syn_moogpound syn_rollsh syn_crockett syn_prophetbite', { label: 'Basse Moog qui roule', note: 'Triolets réguliers : 1 2 3, 1 2 3 ; Moog saturée, grasse et mordante' }),
            m('arp', 'syn_outrunarp syn_arp80 syn_swpluck syn_blarp j:B24 syn_pluck', { label: 'Arpège', note: 'Croches de triolet' }),
            m('pad', 'syn_realhero syn_bladerunner syn_strings80 syn_blpad j:A15 gm_synth_strings_1'),
            m('lead', 'syn_nightlead syn_swlead syn_bllead syn_guitsynth syn_chariotslead j:A53', { label: 'Lead (thème)', note: 'Le thème du refrain, clairsemé' }),
            m('fx', FX, { note: 'Montée de bruit douce' }),
          ],
        },
        {
          id: 'feuxarriere',
          song: 'Feux arrière',
          artist: 'Kavinsky en 12/8 (esprit, modèle original)',
          year: '',
          tempo: 156, // noires : 104 à la noire pointée (le temps du 12/8)
          meter: '12/8',
          desc: 'Outrun de nuit en 12/8, plus rapide : même basse Moog en triolets et même batterie 707 que « Ressac de minuit » ; Si mineur au couplet, refrain en Si MAJEUR qui glisse sur Ré majeur, thème qui chante. Titre, grille et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd', 'RolandTR707 LinnDrum OberheimDMX RolandTR808 TechFat RolandTR909', { note: 'Kick sur 1 et 3, caisse claire sur 2 et 4, rien d’autre' }),
            m('bass', 'syn_moogsat syn_minimoog syn_moogpound syn_rollsh syn_crockett syn_prophetbite', { label: 'Basse Moog qui roule', note: 'Triolets réguliers : 1 2 3, 1 2 3 ; Moog saturée, grasse et mordante' }),
            m('arp', 'syn_outrunarp syn_arp80 syn_swpluck syn_blarp j:B24 syn_pluck', { label: 'Arpège', note: 'Croches de triolet' }),
            m('pad', 'syn_realhero syn_bladerunner syn_strings80 syn_blpad j:A15 gm_synth_strings_1'),
            m('lead', 'syn_nightlead syn_swlead syn_bllead syn_guitsynth syn_chariotslead j:A53', { label: 'Lead (thème)', note: 'Le thème du refrain, clairsemé' }),
            m('fx', FX, { note: 'Montée de bruit douce' }),
          ],
        },
        {
          id: 'vitesse',
          song: 'Vitesse lumière',
          artist: 'Kavinsky, dreamwave (esprit)',
          year: '',
          tempo: 104,
          desc: 'Dreamwave lumineuse : Ré majeur qui s’assombrit un instant (Sol mineur emprunté), basse qui rebondit, arpège cristallin, voix « ooh » ; au refrain le thème garde sa note pendant que l’accord change dessous. Titre, grille et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr lt ht', 'LinnGated LinnDrum RolandTR707 OberheimDMX EmuSP12 RolandTR808'),
            kit('perc', 'tb sh', 'LinnGated LinnDrum RolandTR707 vcsl RolandTR808 RolandR8'),
            m('bass', 'syn_rubber syn_blbass syn_sweetdreams syn_crockett syn_junobass j:A48', { label: 'Basse qui rebondit', note: 'Noire pointée, octave, quinte' }),
            m('arp', 'syn_arp80 syn_arpcrystal syn_outrunarp syn_swpluck j:B48 gm_celesta', { label: 'Arpège cristallin' }),
            m('pad', 'syn_realhero syn_warmpad syn_strings80 j:A15 gm_pad_warm syn_softpad'),
            m('vox', 'gm_voice_oohs syn_synchoir gm_synth_choir gm_choir_aahs gm_lead_6_voice j:A17', { label: 'Voix « ooh »', note: 'Une note par mesure au couplet' }),
            m('lead', 'syn_nightlead syn_oxygene4 syn_swlead syn_pwmafter syn_bllead j:A14', { label: 'Lead (thème)' }),
            m('fx', FX),
          ],
        },
        {
          id: 'cendres',
          song: 'Danse des cendres',
          artist: 'Justice, électro disco (esprit)',
          year: '',
          tempo: 118,
          mix: 'frenchtouch',
          desc: 'Électro disco : Si dorien (Si m9 – Mi 9), basse synthé en doubles croches qui saute d’octave, stabs à contretemps, cordes disco, lead robot qui descend en séquence ; chœur vocodé à la coupure. Titre, riff et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', 'ElectroPunch HouseComp RolandTR909 LinnDrum RolandTR808 AkaiMPC60'),
            kit('perc', 'tb cb sh', 'ElectroPunch RolandTR909 RolandTR808 RolandTR707 vcsl RolandR8'),
            m('bass', 'syn_slapsyn syn_housebass syn_octfuzz syn_chainsaw syn_moog16 gm_synth_bass_2', { label: 'Basse disco', note: 'Doubles croches en octaves, notes fantômes' }),
            m('keys', 'syn_housebrass syn_satstab syn_housekeys syn_discobrass gm_clavinet syn_synclav', { label: 'Stabs', note: 'Contretemps, filtre qui s’ouvre' }),
            m('strings', 'syn_discostrings vsco_violins gm_string_ensemble_1 gm_synth_strings_1 gm_string_ensemble_2 gm_tremolo_strings', { label: 'Cordes disco' }),
            m('lead', 'syn_robotlead syn_crushlead syn_talkbox syn_guitsynth syn_luckyman gm_lead_1_square', { label: 'Lead robot', note: 'Séquence qui descend' }),
            m('vox', 'syn_vocoder syn_talkbox gm_synth_choir gm_lead_6_voice gm_choir_aahs j:A17', { label: 'Chœur vocodé' }),
            m('fx', 'syn_riser syn_noiseriser syn_wind gm_reverse_cymbal gm_fx_atmosphere gm_fx_sci_fi'),
          ],
        },
      ],
    },
    {
      id: 'edm',
      label: 'EDM mélodique',
      desc: 'House progressive et mélodique : kick à chaque temps, supersaws, plucks, pianos et grandes nappes.',
      presets: [
        {
          id: 'levels',
          song: 'Levels',
          artist: 'Avicii',
          year: 2011,
          tempo: 126,
          desc: 'Progressive house euphorique : riff de synthé lumineux, piano house, basse qui pompe.',
          musicians: [
            kit('drums', 'bd cp hh oh cr', KEDM),
            m('bass', 'syn_reese syn_sawbass gm_synth_bass_2 syn_sub syn_moogbass j:A55', { note: 'En sidechain sur le kick' }),
            m('lead', 'syn_supersaw j:A53 gm_lead_2_sawtooth syn_pluck j:A52 gm_lead_7_fifths', { label: 'Clavier lead (riff)' }),
            m('keys', 'piano gm_piano vcsl_piano1 gm_epiano1 j:A18 j:A61', { label: 'Piano house' }),
            m('pad', 'syn_superpad gm_pad_warm j:B23 syn_softpad gm_synth_strings_1 j:A15'),
          ],
        },
        {
          id: 'dywc',
          song: 'Don’t You Worry Child',
          artist: 'Swedish House Mafia',
          year: 2012,
          tempo: 129,
          desc: 'Progressive house épique : piano émouvant, lead supersaw au drop, grande montée.',
          musicians: [
            kit('drums', 'bd cp sd hh oh cr', KEDM),
            m('bass', 'syn_sawbass syn_reese syn_sub gm_synth_bass_2 syn_moogbass j:A48'),
            m('keys', 'piano gm_piano vcsl_piano1 j:A18 gm_epiano1 gm_epiano2'),
            m('lead', 'syn_supersaw gm_lead_2_sawtooth j:A53 gm_lead_7_fifths syn_saw gm_synth_brass_1', { label: 'Clavier lead (drop)' }),
            m('pad', 'syn_superpad gm_synth_strings_1 gm_pad_poly j:B23 gm_string_ensemble_1 syn_softpad'),
            m('strings', 'gm_string_ensemble_1 gm_string_ensemble_2 gm_synth_strings_2 j:A36 gm_tremolo_strings gm_violin', opt),
          ],
        },
        {
          id: 'wakemeup',
          song: 'Wake Me Up',
          artist: 'Avicii',
          year: 2013,
          tempo: 124,
          desc: 'Folk-house : guitare acoustique au premier plan, piano, lead synthé au refrain.',
          musicians: [
            kit('drums', 'bd cp hh oh cr', KEDM),
            m('guitar', 'libre_guitar_folk libre_guitar_nylon vcsl_strumstick dirt_gtr libre_banjo libre_guitar_clean', { note: 'Accords grattés' }),
            m('keys', 'piano gm_piano vcsl_piano1 gm_epiano1 j:A18 gm_drawbar_organ'),
            m('bass', 'syn_sub syn_sawbass gm_synth_bass_1 syn_moogbass gm_electric_bass_finger j:A55'),
            m('lead', 'syn_supersaw j:A52 gm_lead_2_sawtooth syn_pluck gm_lead_7_fifths j:A53'),
            m('pad', 'syn_softpad gm_pad_warm j:A15 gm_synth_strings_1 syn_superpad gm_string_ensemble_1', opt),
          ],
        },
        {
          id: 'firestone',
          song: 'Firestone',
          artist: 'Kygo',
          year: 2014,
          tempo: 113,
          desc: 'Tropical house : flûte de pan / marimba, piano doux, kick rond et claps feutrés.',
          musicians: [
            kit('drums', 'bd cp hh oh', 'RolandTR808 dirt808 RolandTR909 AkaiMPC60 LinnDrum KorgM1'),
            kit('perc', 'sh tb perc', KPERC, opt),
            m('lead', 'gm_pan_flute gm_marimba gm_celesta gm_steel_drums gm_kalimba syn_pluck', { label: 'Clavier lead (flûte / marimba)' }),
            m('keys', 'piano gm_epiano1 vcsl_piano1 gm_piano j:A27 gm_epiano2'),
            m('bass', 'syn_sub gm_synth_bass_1 syn_moogbass gm_fretless_bass syn_sawbass j:A55'),
            m('pad', 'syn_softpad gm_pad_warm gm_pad_new_age syn_glasspad j:B56 gm_voice_oohs'),
          ],
        },
        {
          id: 'clarity',
          song: 'Clarity',
          artist: 'Zedd',
          year: 2012,
          tempo: 128,
          desc: 'Électro-house mélodique : piano puissant, lead supersaw, basse saturée.',
          musicians: [
            kit('drums', 'bd cp sd hh oh cr', KEDM),
            m('keys', 'piano gm_piano vcsl_piano1 j:A18 gm_epiano1 j:A61'),
            m('lead', 'syn_supersaw gm_lead_2_sawtooth gm_lead_7_fifths syn_saw j:A53 gm_synth_brass_2', { label: 'Clavier lead (drop)' }),
            m('bass', 'syn_reese syn_acidladder syn_sawbass syn_moogbass gm_synth_bass_2 dirt_moog'),
            m('pad', 'syn_superpad gm_pad_poly j:B23 gm_synth_strings_1 syn_softpad j:A15'),
            m('arp', 'syn_pluck j:B24 dirt_arpy gm_lead_1_square j:A46 syn_saw', opt),
          ],
        },
        {
          id: 'summer',
          song: 'Summer',
          artist: 'Calvin Harris',
          year: 2014,
          tempo: 128,
          desc: 'EDM pop solaire : riff de lead pluck, guitare funky étouffée, basse ronde.',
          musicians: [
            kit('drums', 'bd cp hh oh cr', KEDM),
            kit('perc', 'sh tb', KPERC, opt),
            m('lead', 'syn_pluck syn_supersaw j:B24 gm_lead_2_sawtooth j:A53 j:A52', { label: 'Clavier lead (riff)' }),
            m('guitar', 'gm_electric_guitar_muted libre_guitar_clean dirt_gtr gm_electric_guitar_jazz j:A44 libre_guitar_folk', { cat: 'mono', note: 'Petites notes étouffées funky' }),
            m('bass', 'syn_moogbass syn_sub gm_synth_bass_2 syn_sawbass libre_bass_pick j:A48'),
            m('pad', 'syn_superpad gm_pad_warm j:A15 syn_softpad gm_synth_strings_1 j:B47'),
          ],
        },
        {
          id: 'strobe',
          song: 'Strobe',
          artist: 'deadmau5',
          year: 2009,
          tempo: 128,
          desc: 'Progressive house hypnotique : arpèges pluck qui évoluent lentement, nappes très longues.',
          musicians: [
            kit('drums', 'bd cp hh oh rd', KEDM),
            m('arp', 'syn_pluck j:B24 dirt_arpy j:A46 gm_lead_1_square syn_saw', { note: 'Le motif principal' }),
            m('pad', 'syn_superpad gm_pad_halo j:B56 gm_pad_sweep syn_glasspad gm_synth_strings_2'),
            m('bass', 'syn_sub syn_moogbass syn_sawbass gm_synth_bass_1 syn_reese j:A55'),
            m('lead', 'syn_saw gm_lead_2_sawtooth j:A53 syn_supersaw gm_lead_8_bass_lead j:A51', opt),
          ],
        },
        {
          id: 'opus',
          song: 'Opus',
          artist: 'Eric Prydz',
          year: 2015,
          tempo: 126,
          desc: 'Progressive épique : un seul arpège qui grandit et s’ouvre pendant de longues minutes.',
          musicians: [
            kit('drums', 'bd cp hh oh cr rd', KEDM),
            m('arp', 'syn_supersaw syn_pluck j:B24 gm_lead_2_sawtooth dirt_arpy syn_saw', { note: 'L’arpège qui monte en puissance' }),
            m('bass', 'syn_reese syn_sub syn_sawbass syn_moogbass gm_synth_bass_2 j:B68'),
            m('pad', 'syn_superpad gm_synth_strings_1 gm_pad_bowed j:B23 syn_softpad gm_string_ensemble_2'),
            m('lead', 'syn_supersaw gm_lead_7_fifths gm_synth_brass_1 j:A53 syn_saw gm_lead_2_sawtooth', opt),
          ],
        },
        {
          id: 'faded',
          song: 'Faded',
          artist: 'Alan Walker',
          year: 2015,
          tempo: 90,
          desc: 'EDM mélancolique : piano, lead pluck aérien, basse sub, nappes vaporeuses.',
          musicians: [
            kit('drums', 'bd cp sd hh oh', 'RolandTR808 dirt808 RolandTR909 AkaiMPC60 KorgM1 dirtclub'),
            m('keys', 'piano gm_piano vcsl_piano1 gm_epiano1 j:A18 gm_epiano2'),
            m('lead', 'syn_pluck j:B24 gm_lead_2_sawtooth syn_supersaw gm_kalimba j:B48', { label: 'Clavier lead (pluck)' }),
            m('bass', 'syn_sub syn_sawbass syn_reese gm_synth_bass_1 syn_moogbass j:A55'),
            m('pad', 'syn_softpad gm_pad_halo syn_superpad gm_pad_choir j:B56 gm_synth_strings_2'),
          ],
        },
        {
          id: 'innerbloom',
          song: 'Innerbloom',
          artist: 'RÜFÜS DU SOL',
          year: 2015,
          tempo: 122,
          desc: 'Melodic house atmosphérique : nappes profondes, guitare réverbérée, arpèges discrets.',
          musicians: [
            kit('drums', 'bd cp hh oh rim', 'RolandTR909 RolandTR808 dirtclub AkaiMPC60 LinnDrum KorgM1'),
            kit('perc', 'sh perc', KPERC, opt),
            m('pad', 'syn_superpad j:B56 gm_pad_warm j:B43 syn_glasspad gm_pad_sweep'),
            m('guitar', 'libre_guitar_clean gm_electric_guitar_jazz dirt_gtr gm_guitar_harmonics libre_guitar_nylon j:B22', { cat: 'mono' }),
            m('arp', 'syn_pluck j:A46 dirt_arpy j:B17 gm_celesta syn_triangle'),
            m('bass', 'syn_sub syn_moogbass syn_sawbass gm_synth_bass_1 j:A55 syn_reese'),
          ],
        },
      ],
    },
    {
      id: 'ambient',
      label: 'Ambient',
      desc: 'Nappes lentes et sans hâte, cloches et pianos clairsemés, basses profondes, percussions à peine effleurées.',
      presets: [
        {
          id: 'airports',
          song: 'Music for Airports (1/1)',
          artist: 'Brian Eno',
          year: 1978,
          tempo: 64,
          desc: 'Ambient fondateur : piano épars, nappes qui se chevauchent, aucune pulsation, le temps s’étire.',
          musicians: [
            kit('drums', 'bd hh sh rim', KAMB, opt),
            m('pad', 'gm_pad_new_age gm_pad_warm syn_softpad gm_choir_aahs syn_breathpad syn_superpad', { note: 'Nappes lentes qui se superposent' }),
            m('keys', 'piano vcsl_piano1 gm_piano gm_epiano2 gm_music_box vcsl_fmpiano', { label: 'Piano épars', note: 'Quelques notes seules, très espacées' }),
            m('arp', 'gm_celesta gm_music_box vcsl_glockenspiel gm_glockenspiel vcsl_handchimes gm_kalimba', { note: 'Petites notes de cloche dans le silence' }),
            m('bass', 'syn_sub gm_fretless_bass syn_techsub gm_acoustic_bass syn_acidsub gm_synth_bass_1', { note: 'Fondamentale tenue', optional: true }),
            m('ambient', 'jardin', { amb: true, label: 'Jardin' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'pearl',
          song: 'The Pearl',
          artist: 'Harold Budd & Brian Eno',
          year: 1984,
          tempo: 66,
          desc: 'Piano de velours dans un halo de réverbération : accords doux, nappe qui respire, mélodie rare.',
          musicians: [
            kit('perc', 'sh', KAMB, opt),
            kit('drums', 'hh', KAMB, opt),
            m('keys', 'piano gm_piano vcsl_piano1 gm_epiano1 vcsl_fmpiano gm_epiano2', { label: 'Piano', note: 'Accords doux, longues résonances' }),
            m('pad', 'gm_pad_warm gm_pad_halo syn_glasspad gm_string_ensemble_2 syn_softpad gm_pad_bowed'),
            m('lead', 'gm_flute syn_sine gm_ocarina gm_pan_flute syn_triangle gm_whistle', { note: 'Une phrase lointaine, comme un souffle' }),
            m('bass', 'syn_sub gm_acoustic_bass syn_techsub gm_fretless_bass syn_acidsub gm_synth_bass_1', { optional: true }),
            m('ambient', 'paysage', { amb: true, label: 'Paysage' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'roygbiv',
          song: 'Roygbiv',
          artist: 'Boards of Canada',
          year: 1998,
          tempo: 84,
          desc: 'Downtempo nostalgique : beat poussiéreux, basse chaude, claviers désaccordés comme sur une vieille cassette.',
          musicians: [
            kit('drums', 'bd hh sh rim', 'EmuSP12 AkaiMPC60 RolandCompurhythm78 LinnDrum RolandTR606 dirt808'),
            m('bass', 'syn_sub gm_fretless_bass dirt_bass syn_acidsub gm_electric_bass_finger syn_moogbass', { note: 'Ronde et chaude' }),
            m('pad', 'gm_pad_poly gm_pad_warm syn_softpad gm_synth_strings_2 syn_pwmpad gm_string_ensemble_2', { note: 'Claviers vieillis, légèrement flottants' }),
            m('arp', 'gm_music_box gm_kalimba vcsl_vibraphone_soft gm_celesta gm_glockenspiel dirt_arpy', { note: 'Petit motif de boîte à musique' }),
            m('lead', 'gm_ocarina gm_flute syn_triangle gm_recorder gm_whistle syn_sine', { note: 'Mélodie naïve, un peu voilée' }),
            m('ambient', 'fresque', { amb: true, label: 'Fresque' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'awalk',
          song: 'A Walk',
          artist: 'Tycho',
          year: 2011,
          tempo: 90,
          desc: 'Chillwave lumineux : arpège doux qui avance, basse ronde, batterie légère, nappes d’aube.',
          musicians: [
            kit('drums', 'bd sd hh sh rim', 'RolandTR707 AkaiMPC60 LinnDrum EmuSP12 RolandTR808 dirt808'),
            m('bass', 'syn_sub gm_fretless_bass gm_electric_bass_finger syn_moogbass dirt_bass syn_techsub', { note: 'Notes longues et rondes' }),
            m('pad', 'syn_glasspad gm_pad_halo gm_pad_warm syn_softpad gm_synth_strings_1 gm_pad_poly'),
            m('arp', 'vcsl_vibraphone_soft syn_pluck vcsl_vibraphone gm_celesta dirt_arpy gm_marimba', { note: 'Arpège doux, comme un pas régulier' }),
            m('lead', 'gm_electric_guitar_clean syn_triangle gm_flute gm_lead_3_calliope gm_ocarina syn_sine', { note: 'Ligne claire, reverb longue' }),
            m('guitar', 'libre_guitar_clean libre_guitar_nylon gm_guitar_harmonics gm_electric_guitar_jazz dirt_gtr libre_guitar_folk', { cat: 'mono', optional: true }),
            m('ambient', 'paysage', { amb: true, label: 'Paysage' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'rhubarb',
          song: 'Rhubarb',
          artist: 'Aphex Twin',
          year: 1994,
          tempo: 70,
          desc: 'Ambient brumeux : accords aqueux, cloches étouffées, grande douceur et léger vertige.',
          musicians: [
            kit('perc', 'sh', KAMB, opt),
            kit('drums', 'bd hh', KAMB, opt),
            m('pad', 'gm_pad_bowed syn_glasspad gm_pad_new_age syn_pwmpad gm_pad_metallic gm_synth_choir', { note: 'Accords flous, très larges' }),
            m('keys', 'gm_epiano2 gm_epiano1 vcsl_fmpiano vcsl_clavisynth gm_piano piano', { label: 'Clavier électrique', note: 'Accords égrenés' }),
            m('arp', 'vcsl_tubularbells vcsl_wineglass gm_tubular_bells gm_celesta vcsl_handchimes gm_glockenspiel', { note: 'Cloches lointaines' }),
            m('bass', 'syn_sub syn_techsub gm_synth_bass_1 gm_fretless_bass syn_acidsub gm_acoustic_bass', { optional: true }),
            m('ambient', 'fresque', { amb: true, label: 'Fresque' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'abandon',
          song: 'Abandon Window',
          artist: 'Jon Hopkins',
          year: 2013,
          tempo: 70,
          desc: 'Ambient électronique doux : piano grave et nappes sombres, pulsation à peine suggérée.',
          musicians: [
            kit('drums', 'hh rim sh', 'RolandTR909 RolandTR808 dirtclub AkaiMPC60 KorgM1 EmuSP12', opt),
            m('keys', 'piano vcsl_piano1 gm_piano gm_epiano1 vcsl_fmpiano gm_epiano2', { label: 'Piano', note: 'Accords graves, résonants' }),
            m('pad', 'syn_pwmpad gm_pad_warm gm_pad_bowed syn_softpad gm_synth_strings_2 syn_glasspad'),
            m('arp', 'syn_pluck gm_music_box vcsl_vibraphone_soft gm_celesta dirt_arpy gm_kalimba', { note: 'Notes cristallines espacées' }),
            m('bass', 'syn_sub syn_techsub syn_reese gm_synth_bass_1 syn_acidsub syn_pwmbass', { note: 'Sub profond' }),
            m('ambient', 'jardin', { amb: true, label: 'Jardin' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'nearlight',
          song: 'Near Light',
          artist: 'Ólafur Arnalds',
          year: 2010,
          tempo: 72,
          desc: 'Néoclassique ambient : cordes tenues, piano intime, cloches de verre, lente montée qui s’éteint.',
          musicians: [
            kit('drums', 'bd hh', KAMB, opt),
            kit('perc', 'sh', KAMB, opt),
            m('strings', 'vsco_violins gm_string_ensemble_1 vsco_cellos gm_violin vsco_violins_trem gm_string_ensemble_2', { note: 'Cordes tenues, archet doux' }),
            m('keys', 'piano gm_piano vcsl_piano1 gm_epiano1 gm_music_box vcsl_fmpiano', { label: 'Piano intime' }),
            m('pad', 'gm_pad_warm gm_pad_halo syn_softpad gm_choir_aahs gm_pad_new_age syn_glasspad'),
            m('arp', 'gm_celesta vcsl_glockenspiel gm_music_box vcsl_handchimes gm_glockenspiel gm_kalimba'),
            m('bass', 'vsco_contrabass gm_contrabass vsco_cellos syn_sub gm_acoustic_bass syn_techsub', { optional: true }),
            m('ambient', 'paysage', { amb: true, label: 'Paysage' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'porcelain',
          song: 'Porcelain',
          artist: 'Moby',
          year: 1999,
          tempo: 95,
          desc: 'Trip-hop tendre : piano mélancolique, nappe de cordes, beat sourd et basse enveloppante.',
          musicians: [
            kit('drums', 'bd sd hh sh', 'AkaiMPC60 EmuSP12 LinnDrum RolandTR707 RolandTR808 dirt808'),
            m('bass', 'syn_sub gm_fretless_bass dirt_bass gm_electric_bass_finger syn_moogbass gm_acoustic_bass', { note: 'Ronde, discrète' }),
            m('keys', 'piano gm_piano vcsl_piano1 gm_epiano1 vcsl_fmpiano gm_epiano2', { label: 'Piano', note: 'Accords simples, légèrement mélancoliques' }),
            m('pad', 'gm_string_ensemble_2 gm_synth_strings_1 gm_pad_warm syn_softpad gm_pad_choir syn_glasspad', { note: 'Cordes planantes' }),
            m('lead', 'gm_flute syn_triangle gm_ocarina gm_oboe gm_pan_flute syn_sine', { note: 'Une plainte douce' }),
            m('arp', 'gm_celesta gm_music_box gm_glockenspiel vcsl_vibraphone_soft gm_kalimba dirt_arpy', { optional: true }),
            m('ambient', 'jardin', { amb: true, label: 'Jardin' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'sotl',
          song: 'Don’t Bother They’re Here',
          artist: 'Stars of the Lid',
          year: 2007,
          tempo: 60,
          desc: 'Drone orchestral : cordes et nappes qui respirent presque sans mouvement, très longues tenues.',
          musicians: [
            kit('perc', 'sh', KAMB, opt),
            kit('drums', 'bd hh', KAMB, opt),
            m('pad', 'gm_pad_bowed gm_pad_halo syn_breathpad gm_choir_aahs syn_drone syn_superpad', { note: 'Drone large, évolue à peine' }),
            m('strings', 'vsco_violins gm_string_ensemble_2 vsco_cellos gm_string_ensemble_1 vsco_violas gm_tremolo_strings', { note: 'Longues tenues d’archet' }),
            m('bass', 'syn_sub syn_techsub gm_contrabass gm_synth_bass_1 gm_fretless_bass syn_acidsub', { note: 'Pédale grave' }),
            m('lead', 'vsco_horn gm_french_horn vsco_oboe vsco_flute gm_english_horn syn_sine', { note: 'Appel lointain, rare', optional: true }),
            m('ambient', 'fresque', { amb: true, label: 'Fresque' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
        {
          id: 'anending',
          song: 'An Ending (Ascent)',
          artist: 'Brian Eno',
          year: 1983,
          tempo: 62,
          desc: 'Élévation lente : nappes de cordes très larges, notes de vibraphone isolées, apaisement final.',
          musicians: [
            kit('drums', 'bd hh sh rim', KAMB, opt),
            m('pad', 'gm_pad_new_age gm_string_ensemble_2 gm_synth_strings_2 gm_pad_halo syn_softpad gm_synth_choir', { note: 'Montée lente, sans à-coup' }),
            m('strings', 'vsco_violins gm_string_ensemble_1 vsco_cellos gm_violin vsco_violins_trem gm_string_ensemble_2', { optional: true }),
            m('arp', 'vcsl_vibraphone_soft vcsl_vibraphone gm_celesta vcsl_handchimes gm_glockenspiel gm_music_box', { note: 'Quelques notes de vibraphone' }),
            m('lead', 'gm_flute gm_whistle syn_sine gm_ocarina syn_triangle gm_pan_flute', { note: 'Ligne qui s’élève doucement' }),
            m('bass', 'syn_sub gm_acoustic_bass syn_techsub gm_fretless_bass syn_acidsub gm_synth_bass_1', { optional: true }),
            m('ambient', 'paysage', { amb: true, label: 'Paysage' }), // musicien Ambient : piste générative (js/ambient.js)
          ],
        },
      ],
    },
    {
      id: 'techno',
      label: 'Techno mélodique',
      desc: 'Intros planantes, arpèges hypnotiques, longues montées et drops puissants : kick 909, basse sidechainée, nappes larges.',
      presets: [
        {
          id: 'powersoften',
          song: 'Powers of Ten',
          artist: 'Stephan Bodzin',
          year: 2015,
          tempo: 123,
          desc: 'Techno mélodique cosmique : arpège analogique obsédant, basse Moog qui ronronne, nappes qui s’ouvrent lentement.',
          musicians: [
            kit('drums', 'bd cp hh oh cr rim', KTECH),
            kit('perc', 'sh perc', KPERC, opt),
            m('bass', 'syn_moogbass dirt_moog syn_sawbass syn_reese syn_sub j:B68', { note: 'Deux doubles-croches après chaque kick' }),
            m('arp', 'syn_saw j:A46 syn_pluck syn_supersaw dirt_arpy gm_lead_2_sawtooth', { label: 'Clavier arpège (séquence)', note: 'La séquence qui tourne sans fin' }),
            m('pad', 'syn_superpad gm_pad_halo j:B43 gm_synth_strings_2 syn_glasspad gm_pad_sweep'),
            m('lead', 'syn_saw syn_supersaw gm_lead_2_sawtooth j:A53 gm_lead_8_bass_lead syn_square', { note: 'Thème du drop' }),
            m('fx', FX, { note: 'Montées de bruit blanc et impacts' }),
          ],
        },
        {
          id: 'eternity',
          song: 'Eternity',
          artist: 'Anyma & Chris Avantgarde',
          year: 2023,
          tempo: 125,
          desc: 'Melodic techno cinématique : chœur éthéré, lead supersaw immense, basse roulante, drops de festival.',
          musicians: [
            kit('drums', 'bd cp hh oh cr rd', KTECH),
            m('bass', 'syn_reese syn_sub syn_sawbass syn_moogbass gm_synth_bass_2 j:B68'),
            m('pad', 'syn_superpad gm_synth_strings_1 gm_pad_bowed j:B23 gm_string_ensemble_1 syn_softpad'),
            m('lead', 'syn_supersaw gm_lead_7_fifths gm_lead_2_sawtooth j:A53 syn_saw gm_synth_brass_1', { label: 'Clavier lead (drop)' }),
            m('vox', 'gm_synth_choir gm_pad_choir gm_voice_oohs gm_lead_6_voice j:A17 syn_square', { label: 'Voix (chœur)' }),
            m('arp', 'syn_pluck j:B24 syn_supersaw dirt_arpy gm_lead_1_square syn_triangle'),
            m('fx', FX),
          ],
        },
        {
          id: 'upperground',
          song: 'Upperground',
          artist: 'ARTBAT',
          year: 2019,
          tempo: 123,
          desc: 'Techno mélodique sombre : riff de lead hypnotique en doubles-croches, kick sec, longues nappes.',
          musicians: [
            kit('drums', 'bd cp hh oh cr rd', KTECH),
            kit('perc', 'sh tb', KPERC, opt),
            m('bass', 'syn_sub syn_reese syn_moogbass syn_sawbass gm_synth_bass_1 dirt_moog'),
            m('lead', 'syn_saw gm_lead_2_sawtooth syn_square j:A53 gm_lead_8_bass_lead syn_supersaw', { label: 'Clavier lead (riff)', note: 'Le riff hypnotique' }),
            m('pad', 'syn_superpad gm_pad_halo j:B56 gm_pad_sweep syn_glasspad gm_synth_strings_2'),
            m('arp', 'syn_pluck j:A46 dirt_arpy syn_saw gm_lead_1_square j:B17'),
            m('fx', FX),
          ],
        },
        {
          id: 'returntooz',
          song: 'Return to Oz (ARTBAT Remix)',
          artist: 'Monolink',
          year: 2019,
          tempo: 124,
          desc: 'Melodic techno mélancolique : voix grave, guitare réverbérée, drop sombre au lead saturé.',
          musicians: [
            kit('drums', 'bd cp hh oh cr', KTECH),
            kit('perc', 'sh perc', KPERC, opt),
            m('bass', 'syn_reese syn_sub syn_moogbass syn_sawbass gm_synth_bass_2 j:B68'),
            m('vox', 'gm_voice_oohs gm_synth_choir gm_lead_6_voice gm_pad_choir j:A17 syn_square', { label: 'Voix grave' }),
            m('guitar', 'libre_guitar_clean gm_electric_guitar_jazz dirt_gtr libre_guitar_nylon libre_guitar_folk j:A44', { note: 'Arpège de guitare dans la reverb' }),
            m('pad', 'syn_superpad j:B43 gm_pad_warm syn_softpad gm_synth_strings_2 j:B56'),
            m('lead', 'syn_supersaw syn_saw gm_lead_2_sawtooth j:A53 gm_lead_8_bass_lead gm_synth_brass_1', { label: 'Clavier lead (drop)' }),
            m('fx', FX),
          ],
        },
        {
          id: 'allthatmatters',
          song: 'All That Matters',
          artist: 'Kölsch feat. Troels Abrahamsen',
          year: 2012,
          tempo: 122,
          desc: 'Chanson techno tendre : piano, voix au premier plan, refrain qui s’envole au drop.',
          musicians: [
            kit('drums', 'bd cp hh oh cr', KTECH),
            m('keys', 'piano gm_piano vcsl_piano1 gm_epiano1 j:A18 gm_epiano2'),
            m('vox', 'gm_voice_oohs gm_lead_6_voice gm_synth_choir gm_pad_choir j:A17 syn_square', { label: 'Voix (mélodie)' }),
            m('bass', 'syn_sub syn_moogbass syn_sawbass gm_synth_bass_1 j:A55 syn_reese'),
            m('pad', 'syn_softpad gm_pad_warm syn_superpad gm_synth_strings_1 j:A15 gm_pad_halo'),
            m('arp', 'syn_pluck j:B24 gm_celesta dirt_arpy syn_triangle gm_music_box'),
            m('fx', FX),
          ],
        },
        {
          id: 'gravity',
          song: 'Gravity',
          artist: 'Boris Brejcha',
          year: 2018,
          tempo: 126,
          desc: 'High-tech minimal : lead ludique et précis, voix douce, groove sec qui ne lâche jamais.',
          musicians: [
            kit('drums', 'bd cp hh oh cr rim', 'RolandTR909 KorgM1 dirtclub RolandTR808 EmuSP12 AkaiMPC60'),
            m('bass', 'syn_sqbass syn_sub syn_moogbass syn_sawbass gm_synth_bass_2 dirt_jvbass'),
            m('lead', 'syn_square syn_pluck gm_lead_1_square syn_chip j:A51 gm_lead_2_sawtooth', { label: 'Clavier lead (riff)' }),
            m('vox', 'gm_voice_oohs gm_synth_choir gm_pad_choir gm_lead_6_voice j:A17 syn_square', { label: 'Voix douce' }),
            m('pad', 'syn_glasspad syn_softpad gm_pad_halo j:B56 gm_pad_warm syn_superpad'),
            m('fx', FX),
          ],
        },
        {
          id: 'skyandsand',
          song: 'Sky and Sand',
          artist: 'Paul & Fritz Kalkbrenner',
          year: 2008,
          tempo: 127,
          desc: 'Hymne techno berlinois : voix chaleureuse, synthé qui monte, nappe lumineuse au majeur relatif.',
          musicians: [
            kit('drums', 'bd cp hh oh cr', 'RolandTR909 RolandTR808 dirtclub KorgM1 AkaiMPC60 EmuSP12'),
            m('bass', 'syn_moogbass syn_sub syn_sawbass gm_synth_bass_1 dirt_moog j:A55'),
            m('vox', 'gm_lead_6_voice gm_voice_oohs gm_synth_choir gm_pad_choir j:A17 syn_square', { label: 'Voix (chant)' }),
            m('lead', 'syn_saw gm_lead_2_sawtooth syn_supersaw j:A53 syn_square gm_synth_brass_1', { label: 'Clavier lead (le synthé qui monte)' }),
            m('pad', 'syn_superpad gm_pad_warm j:A15 syn_softpad gm_synth_strings_1 gm_pad_halo'),
            m('arp', 'syn_pluck dirt_arpy j:B24 syn_triangle gm_celesta j:A46'),
            m('fx', FX),
          ],
        },
        {
          id: 'yourmind',
          song: 'Your Mind',
          artist: 'Adam Beyer & Bart Skils',
          year: 2018,
          tempo: 126,
          desc: 'Techno de festival : phrase vocale répétée en écho, longue montée, drop massif au lead saturé.',
          musicians: [
            kit('drums', 'bd cp hh oh cr rd', KTECH),
            kit('perc', 'sh tb', KPERC, opt),
            m('bass', 'syn_reese syn_sawbass syn_sub syn_moogbass gm_synth_bass_2 j:B68'),
            m('vox', 'gm_lead_6_voice gm_synth_choir gm_voice_oohs gm_pad_choir j:A17 syn_square', { label: 'Voix (phrase en écho)' }),
            m('lead', 'syn_supersaw gm_lead_2_sawtooth syn_saw gm_lead_7_fifths j:A53 gm_synth_brass_2', { label: 'Clavier lead (drop)' }),
            m('pad', 'syn_superpad gm_pad_sweep j:B43 gm_synth_strings_2 syn_softpad gm_pad_halo'),
            m('fx', FX),
          ],
        },
        {
          id: 'rej',
          song: 'Rej',
          artist: 'Âme',
          year: 2005,
          tempo: 125,
          desc: 'Deep techno hypnotique : riff de basse obstiné, accords mineurs à sept, couleur dorienne, percussions qui roulent.',
          musicians: [
            kit('drums', 'bd cp hh oh rim cr', 'RolandTR909 RolandTR808 dirtclub AkaiMPC60 KorgM1 EmuSP12'),
            kit('perc', 'sh perc', KPERC, opt),
            m('bass', 'syn_moogbass dirt_moog syn_sub syn_sawbass gm_synth_bass_1 j:A55', { note: 'Le riff obstiné' }),
            m('pad', 'j:B43 syn_superpad gm_pad_warm gm_synth_strings_2 syn_softpad j:B56', { note: 'Accords piqués' }),
            m('arp', 'syn_pluck j:A46 dirt_arpy syn_saw j:B17 gm_lead_1_square'),
            m('lead', 'syn_saw gm_lead_2_sawtooth j:A53 syn_square gm_lead_8_bass_lead syn_supersaw', opt),
            m('fx', FX),
          ],
        },
        {
          id: 'blurred',
          song: 'Blurred',
          artist: 'Kiasmos',
          year: 2014,
          tempo: 122,
          desc: 'Néo-classique électronique : piano intime, cordes, beat minimal qui s’ouvre peu à peu.',
          musicians: [
            kit('drums', 'bd cp hh oh rim cr', 'RolandTR909 RolandTR808 dirtclub KorgM1 AkaiMPC60 EmuSP12'),
            m('keys', 'piano vcsl_piano1 gm_piano gm_epiano1 j:A18 gm_epiano2'),
            m('strings', 'gm_string_ensemble_1 gm_string_ensemble_2 gm_synth_strings_2 gm_tremolo_strings gm_violin j:A36'),
            m('pad', 'syn_glasspad syn_softpad gm_pad_halo gm_pad_warm j:B56 syn_superpad'),
            m('bass', 'syn_sub syn_moogbass syn_sawbass gm_synth_bass_1 j:A55 syn_reese'),
            m('arp', 'syn_pluck gm_celesta dirt_arpy syn_triangle j:B24 gm_music_box'),
            m('fx', FX),
          ],
        },
        /* Afterlife : cinq morceaux originaux dans l'esprit de Tale of Us (plans dans js/band-songs.js) */
        {
          id: 'monolithe',
          song: 'Monolithe',
          artist: 'Tale of Us, Afterlife (esprit)',
          year: '',
          tempo: 121,
          desc: 'Techno mélodique cinématique : un piano en croches qui roule sans fin, cordes graves, basse ronde ; le drop reste retenu et la mélodie arrive tard. Titre, ostinato et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr rim', KFAT),
            kit('perc', 'sh perc', KPERC, opt),
            m('keys', 'piano vcsl_kawai vcsl_piano1 gm_piano gm_epiano1 j:A18', { label: 'Piano (ostinato)', note: 'Les croches qui roulent, neuvième en haut' }),
            m('bass', 'syn_moogbass syn_minimoog syn_sub dirt_moog syn_sawbass j:B68', { note: 'Ronde, sidechainée' }),
            m('strings', 'vsco_cellos gm_string_ensemble_1 vsco_violas gm_synth_strings_2 vsco_violins gm_string_ensemble_2', { label: 'Cordes graves' }),
            m('pad', 'syn_superpad gm_pad_bowed j:B43 syn_softpad gm_synth_strings_2 gm_pad_halo'),
            m('arp', 'syn_arp80 syn_blarp syn_swpluck syn_pluck dirt_arpy j:B24', { label: 'Arpège synthwave', note: 'Doubles croches dans l’écho' }),
            m('lead', 'syn_afterlead syn_pwmafter syn_glasslead syn_breathlead syn_minimoog gm_lead_2_sawtooth', { label: 'Clavier lead (drop)', note: 'Arrive tard, longues notes' }),
            m('fx', FX),
          ],
        },
        {
          id: 'orbite',
          song: 'Orbite basse',
          artist: 'Tale of Us, Afterlife (esprit)',
          year: '',
          tempo: 122,
          desc: 'Techno mélodique hypnotique : séquence Moog en doubles, trois notes contre quatre temps sur une pédale de Fa, chœur lointain, couleur phrygienne au drop. Titre, séquence et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd hh oh cr rd', KGATED),
            kit('perc', 'sh perc', KPERC, opt),
            m('arp', 'syn_minimoog syn_saw j:A46 syn_pluck dirt_arpy gm_lead_2_sawtooth', { label: 'Séquence Moog', note: 'Trois contre quatre, le filtre s’ouvre' }),
            m('bass', 'syn_reese syn_moogbass syn_sub syn_sawbass gm_synth_bass_2 j:B68', { note: 'Roulante' }),
            m('pad', 'syn_superpad gm_pad_halo j:B56 syn_glasspad gm_pad_sweep gm_synth_strings_2'),
            m('vox', 'gm_synth_choir gm_choir_aahs gm_pad_choir gm_voice_oohs j:A17 syn_square', { label: 'Chœur lointain' }),
            m('lead', 'syn_pwmafter syn_afterlead syn_glasslead syn_breathlead syn_minimoog gm_lead_2_sawtooth', { label: 'Clavier lead' }),
            m('fx', FX),
          ],
        },
        {
          id: 'requiem',
          song: 'Requiem des astres',
          artist: 'Tale of Us, Afterlife (esprit)',
          year: '',
          tempo: 119,
          desc: 'Techno de film : violoncelles en croches à la manière d’un western spaghetti, mineur harmonique (V majeur), chœur, longue montée vers un drop épique. Titre, ostinato et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', KGATED),
            kit('perc', 'sh tb', KPERC, opt),
            m('strings', 'vsco_cellos libre_cello gm_string_ensemble_1 vsco_violas gm_synth_strings_1 gm_cello', { label: 'Violoncelles (ostinato)', note: 'Croches graves qui avancent' }),
            m('bass', 'syn_sub syn_moogbass syn_reese syn_sawbass gm_synth_bass_1 j:A55'),
            m('pad', 'syn_superpad gm_synth_strings_1 gm_pad_bowed j:B23 gm_string_ensemble_2 syn_softpad'),
            m('vox', 'gm_choir_aahs gm_synth_choir gm_pad_choir gm_voice_oohs j:A17 syn_square', { label: 'Chœur' }),
            m('arp', 'syn_blarp syn_arp80 syn_swpluck syn_pluck j:B24 dirt_arpy', { label: 'Arpège synthwave' }),
            m('lead', 'syn_breathlead syn_afterlead syn_pwmafter syn_glasslead gm_synth_brass_1 gm_lead_2_sawtooth', { label: 'Clavier lead (thème)' }),
            m('fx', FX),
          ],
        },
        {
          id: 'heurespales',
          song: 'Les heures pâles',
          artist: 'Tale of Us, Afterlife (esprit)',
          year: '',
          tempo: 123,
          desc: 'Techno mélodique sombre : riff en doubles syncopées autour de la seconde mineure (phrygien), voix en écho, percussions qui roulent, longue intro DJ. Titre, riff et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr rim', KFAT),
            kit('perc', 'sh perc', KPERC, opt),
            m('bass', 'syn_moogbass syn_sub dirt_moog syn_reese syn_sawbass j:B68'),
            m('arp', 'syn_pluck syn_saw j:A46 syn_minimoog dirt_arpy gm_lead_1_square', { label: 'Riff (doubles)', note: 'Autour du La♭' }),
            m('pad', 'syn_superpad gm_pad_sweep j:B43 syn_glasspad gm_synth_strings_2 gm_pad_halo'),
            m('vox', 'gm_voice_oohs gm_lead_6_voice gm_synth_choir gm_pad_choir j:A17 syn_square', { label: 'Voix (en écho)' }),
            m('lead', 'syn_pwmafter syn_afterlead syn_breathlead syn_glasslead syn_minimoog gm_lead_2_sawtooth', { label: 'Clavier lead (drop)' }),
            m('fx', FX),
          ],
        },
        {
          id: 'rivesansfin',
          song: 'Rive sans fin',
          artist: 'Tale of Us, Afterlife (esprit)',
          year: '',
          tempo: 120,
          desc: 'Néo-classique et techno : piano en accords brisés sur deux octaves, cordes, beat minimal qui s’ouvre peu à peu, drop doux et lumineux. Titre, piano et mélodie originaux.',
          musicians: [
            kit('drums', 'bd cp hh oh rim cr', KTECH),
            kit('perc', 'sh perc', KPERC, opt),
            m('keys', 'vcsl_kawai piano vcsl_piano1 gm_piano gm_epiano1 j:A18', { label: 'Piano (accords brisés)' }),
            m('strings', 'vsco_violins gm_string_ensemble_1 vsco_cellos gm_synth_strings_2 gm_string_ensemble_2 vsco_violas'),
            m('pad', 'syn_glasspad syn_softpad gm_pad_halo gm_pad_warm j:B56 syn_superpad'),
            m('bass', 'syn_sub syn_moogbass syn_sawbass gm_synth_bass_1 j:A55 syn_reese'),
            m('arp', 'syn_swpluck syn_arp80 syn_blarp syn_pluck gm_celesta gm_music_box', { label: 'Arpège synthwave' }),
            m('lead', 'syn_glasslead syn_afterlead syn_pwmafter syn_breathlead gm_lead_2_sawtooth syn_square', { label: 'Clavier lead' }),
            m('fx', FX),
          ],
        },
      ],
    },
    /* ---------- Styles de nov. 2026 : une chanson de démo chacun ; `swing` : swing des doubles par défaut (0–100, étape Batterie) ---------- */
    {
      id: 'pop',
      label: 'Pop-rock',
      desc: 'Batterie acoustique, guitares en croches, basse qui pousse, refrains qui s’ouvrent.',
      swing: 0,
      presets: [
        {
          id: 'brightside',
          song: 'Mr. Brightside',
          artist: 'The Killers',
          year: 2003,
          tempo: 148,
          desc: 'Rock nerveux : guitare en croches qui ne s’arrête jamais, basse rock, refrain qui monte d’un cran.',
          musicians: [
            kit('drums', 'bd sd hh oh cr lt ht', 'liveRock liveTama livePop livePacific RolandR8 LinnDrum'),
            m('bass', 'libre_bass_pick gm_electric_bass_finger dirt_bass1 gm_fretless_bass syn_sqbass gm_synth_bass_1', { note: 'Croches rock, octave en fin de mesure' }),
            m('guitar', 'gm_overdriven_guitar gm_distortion_guitar libre_guitar_clean gm_electric_guitar_muted dirt_gtr libre_guitar_folk', { note: 'Les croches du riff' }),
            m('pad', 'syn_softpad gm_pad_warm gm_synth_strings_1 j:A15 gm_string_ensemble_1 syn_superpad', opt),
            m('lead', 'gm_lead_5_charang syn_saw gm_lead_2_sawtooth j:A53 gm_lead_8_bass_lead gm_synth_brass_1', { label: 'Mélodie (voix)' }),
          ],
        },
        {
          id: 'lampions',
          song: 'La valse des lampions',
          artist: 'Valse pop en 3/4 (modèle original)',
          year: '',
          tempo: 150,
          meter: '3/4',
          desc: 'Valse pop à trois temps : basse sur le 1, piano « oum-pa-pa » puis arpège de valse, cordes qui s’ouvrent au refrain, mélodie qui chante. Grille et mélodie originales.',
          musicians: [
            kit('drums', 'bd sd hh oh rd cr', 'livePop liveBallade liveRods liveTama RolandR8 LinnDrum', { note: 'Grosse caisse sur le 1, balais ou charleston sur le 2 et le 3' }),
            m('bass', 'gm_acoustic_bass gm_electric_bass_finger gm_fretless_bass libre_bass_finger dirt_bass1 syn_moogbass', { note: 'Le 1 de chaque mesure, la quinte en passant' }),
            m('keys', 'vcsl_steinway vcsl_piano1 vcsl_kawai piano gm_piano gm_epiano1', { label: 'Piano', note: '« Oum-pa-pa » au couplet, arpège de valse au refrain' }),
            m('strings', 'vsco_violins vsco_violas gm_string_ensemble_1 syn_strings80 gm_synth_strings_1 j:A15', { label: 'Cordes', optional: true }),
            m('lead', 'gm_accordion vsco_flute gm_flute vcsl_harmonica gm_clarinet gm_oboe', { label: 'Mélodie (accordéon)' }),
          ],
        },
        // ballades et mid-tempo (nov. 2026) : modèles originaux, pour qu'une chanson triste ou mélancolique ne parte plus d'un rock
        // nerveux (tuile « D'après une émotion ») ; sons réalistes d'abord (VCSL, VSCO, batteries enregistrées)
        {
          id: 'lettre',
          song: 'Lettre jamais envoyée',
          artist: 'Ballade piano (modèle original, dans l’esprit d’Adele, Lewis Capaldi)',
          year: '',
          tempo: 70,
          desc: 'Ballade triste : piano seul au début, cordes et balais au pré-refrain, refrain plaqué, fin sur l’accord mineur emprunté (IV–iv–I). Grille et mélodie originales.',
          musicians: [
            kit('drums', 'bd sd rim hh', 'liveRods liveBallade livePop RolandR8 LinnDrum Linn9000', { note: 'Balais feutrés, seulement à partir du pré-refrain' }),
            m('bass', 'libre_bass_finger gm_acoustic_bass gm_fretless_bass gm_electric_bass_finger syn_moogbass gm_synth_bass_1', { note: 'Rondes : une note par mesure' }),
            m('keys', 'vcsl_steinway vcsl_kawai vcsl_piano1 piano gm_piano gm_epiano1', { label: 'Piano', note: 'Accords arpégés, plaqués au refrain' }),
            m('strings', 'vsco_violins vsco_violas vsco_cellos gm_string_ensemble_1 syn_strings80 gm_synth_strings_1', { label: 'Cordes', note: 'Gonflent au pré-refrain, tiennent au refrain' }),
            m('lead', 'vsco_violin_solo vsco_flute vcsl_sax_vib vsco_oboe gm_violin gm_flute', { label: 'Mélodie (voix)' }),
          ],
        },
        {
          id: 'phares',
          song: 'Les phares s’allument',
          artist: 'Ballade qui monte (modèle original, dans l’esprit de Coldplay)',
          year: '',
          tempo: 72,
          desc: 'Crescendo plein d’espoir : orgue doux et piano, guitare claire arpégée au refrain, montée où la batterie se lance, dernier refrain tout ouvert. Grille et mélodie originales.',
          musicians: [
            kit('drums', 'bd sd hh oh rd cr lt ht', 'livePop liveBallade livePacific liveTama RolandR8 LinnDrum', { note: 'Légère au refrain, pleine au refrain final' }),
            m('bass', 'gm_electric_bass_finger libre_bass_finger libre_bass_pick gm_fretless_bass dirt_bass1 syn_moogbass', { note: 'Rondes, puis croches au refrain final' }),
            m('pad', 'vcsl_pipeorgan_quiet vcsl_organ_8inch gm_church_organ gm_pad_warm syn_softpad gm_string_ensemble_1', { label: 'Orgue' }),
            m('keys', 'vcsl_kawai vcsl_steinway vcsl_piano1 piano gm_piano gm_epiano1', { label: 'Piano' }),
            m('guitar', 'libre_guitar_clean libre_guitar_jazz libre_guitar_folk gm_electric_guitar_jazz libre_guitar_nylon dirt_gtr', { note: 'Arpège au refrain, grattage dans la montée' }),
            m('strings', 'vsco_violins vsco_violas vsco_cellos gm_string_ensemble_1 syn_strings80 gm_synth_strings_1', { label: 'Cordes' }),
            m('lead', 'vsco_flute vsco_violin_solo vsco_horn vcsl_sax_vib gm_flute gm_oboe', { label: 'Mélodie (voix)' }),
          ],
        },
        {
          id: 'pluie',
          song: 'Pluie sur la rocade',
          artist: 'Mid-tempo mélancolique (modèle original, dans l’esprit d’Oasis, R.E.M.)',
          year: '',
          tempo: 88,
          desc: 'Mélancolie lumineuse en mi dorien : guitare acoustique grattée du début à la fin, batterie posée, violoncelles au refrain, harmonica pour la mélodie. Grille et mélodie originales.',
          musicians: [
            kit('drums', 'bd sd hh oh rd cr lt ht', 'livePop liveTama livePacific liveRock RolandR8 LinnDrum'),
            m('bass', 'gm_electric_bass_finger libre_bass_pick libre_bass_finger gm_fretless_bass dirt_bass1 syn_moogbass', { note: 'Croches, montée vers le refrain' }),
            m('guitar', 'libre_guitar_folk libre_guitar_nylon libre_guitar_jazz libre_guitar_clean dirt_gtr gm_electric_guitar_jazz', { label: 'Guitare acoustique', note: 'Grattage pop du début à la fin' }),
            m('strings', 'vsco_cellos vsco_violas vsco_violins gm_string_ensemble_1 syn_strings80 gm_synth_strings_1', { label: 'Violoncelles' }),
            m('lead', 'vcsl_harmonica vcsl_harmonica_vib vsco_flute vsco_violin_solo gm_harmonica gm_flute', { label: 'Mélodie (harmonica)' }),
          ],
        },
      ],
    },
    {
      id: 'funk',
      label: 'Funk & Disco',
      desc: 'Charleston ouvert sur le contretemps, basse octaviée, guitare rythmique en doubles, cordes disco.',
      swing: 15,
      presets: [
        {
          id: 'getlucky',
          song: 'Get Lucky',
          artist: 'Daft Punk',
          year: 2013,
          tempo: 116,
          desc: 'Disco-funk : boucle de quatre accords en dorien, guitare funk hachée, basse qui danse, voix robot.',
          musicians: [
            kit('drums', 'bd sd hh oh cr', 'LinnDrum livePop liveTama RolandR8 EmuSP12 AkaiMPC60'),
            kit('perc', 'tb sh perc', KPERC, opt),
            m('bass', 'gm_electric_bass_finger gm_slap_bass_1 gm_fretless_bass dirt_jvbass syn_moogbass gm_synth_bass_2', { note: 'Disco syncopée' }),
            m('guitar', 'gm_electric_guitar_muted libre_guitar_clean gm_electric_guitar_jazz dirt_gtr libre_guitar_folk libre_guitar_nylon', { note: 'Accords hachés en doubles' }),
            m('keys', 'gm_epiano1 gm_clavinet syn_housekeys gm_epiano2 piano vcsl_fmpiano', { label: 'Clavier (Rhodes, clavinet)' }),
            m('strings', 'gm_string_ensemble_1 syn_discostrings gm_synth_strings_1 gm_string_ensemble_2 gm_tremolo_strings gm_violin', opt),
            m('vox', 'syn_talkbox syn_vocoder gm_lead_6_voice gm_synth_choir gm_voice_oohs j:A17', { label: 'Voix robot (talkbox, vocoder)' }),
          ],
        },
        {
          id: 'disque',
          song: 'Disque rayé',
          artist: 'Filter house française, fin des années 90 (esprit)',
          year: '',
          tempo: 123,
          mix: 'frenchtouch',
          loop: ['strings', 'brass', 'guitar'], // « La boucle du disque » : ces musiciens, ou « Ta boucle » (musicien Sampler)
          desc: 'Filter house : une boucle disco de deux mesures (cordes, cuivres et guitare enregistrés) qui tourne derrière un filtre DJ, s’ouvre, se referme, et pompe sur la grosse caisse ; talkbox au refrain. Titre, boucle et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', 'HouseComp ElectroPunch RolandTR909 RolandTR808 LinnDrum AkaiMPC60'),
            m('bass', 'syn_housebass syn_slapsyn syn_octfuzz syn_chainsaw syn_moogbass gm_synth_bass_1', { label: 'Basse filter house', note: 'Octaves en croches, filtre qui claque' }),
            m('strings', 'vsco_violins syn_discostrings gm_string_ensemble_1 gm_synth_strings_1 vsco_violas gm_string_ensemble_2', { label: 'Boucle : cordes', note: 'Enregistrées, derrière le filtre DJ' }),
            m('brass', 'vsco_trumpet syn_housebrass syn_discobrass vsco_horn gm_brass_section gm_synth_brass_1', { label: 'Boucle : cuivres', note: 'Stabs courts sur les contretemps' }),
            m('guitar', 'libre_guitar_jazz gm_electric_guitar_muted libre_guitar_clean dirt_gtr gm_electric_guitar_jazz libre_guitar_folk', { label: 'Boucle : guitare', note: 'Accords hachés en doubles' }),
            m('keys', 'syn_housekeys gm_epiano1 gm_epiano2 piano vcsl_fmpiano gm_clavinet', { label: 'Piano house', note: 'Contretemps, phaser lent', optional: true }),
            m('vox', 'syn_talkbox syn_vocoder syn_robotlead gm_lead_6_voice gm_synth_choir j:A17', { label: 'Talkbox', note: 'Le refrain qui chante' }),
            m('fx', 'syn_riser syn_noiseriser syn_wind gm_reverse_cymbal gm_fx_atmosphere gm_fx_sci_fi', { note: 'Montée saturée avant la reprise' }),
          ],
        },
        {
          id: 'court',
          song: 'Court-circuit',
          artist: 'Électro saturée française, années 2000 (esprit)',
          year: '',
          tempo: 120,
          mix: 'electrosat',
          desc: 'Électro saturée : riff de stabs passés à la distorsion en doubles décalées, basse hachée à la fuzz qui pompe, lead de guitare synthé ; coupure aux cordes disco et au chœur robot avant la reprise. Titre, riff et mélodie originaux.',
          musicians: [
            kit('drums', 'bd sd cp hh oh cr', 'ElectroPunch HouseComp RolandTR909 RolandTR808 LinnDrum AkaiMPC60'),
            m('bass', 'syn_chainsaw syn_octfuzz syn_moogsat syn_housebass syn_moogbass gm_synth_bass_1', { label: 'Basse saturée', note: 'Hachée, fuzz, sidechain' }),
            m('keys', 'syn_satstab syn_housebrass syn_discobrass syn_supersaw gm_synth_brass_1 gm_lead_2_sawtooth', { label: 'Stabs saturés', note: 'Le riff en doubles décalées' }),
            m('lead', 'syn_guitsynth syn_robotlead syn_luckyman gm_lead_2_sawtooth gm_overdriven_guitar gm_lead_1_square', { label: 'Lead guitare synthé', note: 'La phrase du drop' }),
            m('strings', 'syn_discostrings vsco_violins gm_string_ensemble_1 gm_synth_strings_1 gm_string_ensemble_2 gm_tremolo_strings', { label: 'Cordes disco', note: 'Coupure et reprise' }),
            m('vox', 'syn_vocoder gm_choir_aahs gm_synth_choir syn_talkbox gm_voice_oohs j:A17', { label: 'Chœur robot', note: 'Accords tenus à la coupure' }),
            m('fx', 'syn_riser syn_noiseriser syn_wind gm_reverse_cymbal gm_fx_atmosphere gm_fx_sci_fi', { note: 'Montée saturée' }),
          ],
        },
      ],
    },
    {
      id: 'hiphop',
      label: 'Hip-hop & Lo-fi',
      desc: 'Boom bap swingué, beats lo-fi feutrés, accords à 7e et 9e, flûte et Rhodes.',
      swing: 35,
      presets: [
        {
          id: 'feather',
          song: 'Feather',
          artist: 'Nujabes',
          year: 2005,
          tempo: 84,
          desc: 'Jazz-hop : piano et flûte en boucle, batterie swinguée et feutrée, contrebasse qui marche au refrain.',
          musicians: [
            kit('drums', 'bd sd hh oh rim', 'AkaiMPC60 EmuSP12 RolandTR808 LinnDrum RolandR8 dirt808'),
            m('bass', 'gm_acoustic_bass gm_fretless_bass gm_electric_bass_finger syn_sub dirt_bass1 gm_synth_bass_1', { note: 'Boom bap, walking au refrain' }),
            m('keys', 'gm_epiano1 piano vcsl_piano1 gm_epiano2 vcsl_fmpiano gm_piano', { label: 'Piano / Rhodes' }),
            m('lead', 'gm_flute gm_recorder gm_pan_flute gm_shakuhachi gm_ocarina syn_triangle', { note: 'La flûte' }),
            m('pad', 'gm_pad_warm syn_softpad gm_pad_new_age gm_choir_aahs syn_glasspad gm_pad_halo', opt),
          ],
        },
      ],
    },
    {
      id: 'dnb',
      label: 'Drum & bass',
      desc: 'Breakbeats rapides, basse reese ou roulante, nappes et pianos liquides.',
      swing: 0,
      presets: [
        {
          id: 'lk',
          song: 'LK',
          artist: 'DJ Marky & XRS',
          year: 2002,
          tempo: 172,
          desc: 'Liquid : voix douce, nappes chaudes, Rhodes, break léger, basse ronde qui roule au drop.',
          musicians: [
            kit('drums', 'bd sd hh oh rd cr', 'AkaiMPC60 EmuSP12 RolandTR909 dirtclub LinnDrum RolandR8'),
            kit('perc', 'sh tb', KPERC, opt),
            m('bass', 'syn_sub syn_reese gm_acoustic_bass syn_pwmreese gm_synth_bass_2 gm_fretless_bass', { note: 'Reese, roller au drop' }),
            m('pad', 'gm_pad_warm syn_superpad gm_pad_halo syn_softpad j:B56 gm_string_ensemble_1'),
            m('keys', 'gm_epiano1 piano gm_epiano2 vcsl_fmpiano j:A27 vcsl_piano1', { label: 'Rhodes' }),
            m('vox', 'gm_voice_oohs gm_choir_aahs gm_synth_choir gm_lead_6_voice gm_pad_choir j:A17', { label: 'Voix samplée' }),
          ],
        },
      ],
    },
    {
      id: 'latin',
      label: 'Latin, Afro & Reggae',
      desc: 'Dembow, afrobeats, bossa, clave et reggae roots : percussions, guitare skank ou nylon, basse ronde.',
      swing: 8,
      presets: [
        {
          id: 'despacito',
          song: 'Despacito',
          artist: 'Luis Fonsi',
          year: 2017,
          tempo: 89,
          desc: 'Reggaeton pop : dembow, guitare pincée, quatre accords mineurs en boucle, refrain qui s’embrase.',
          musicians: [
            kit('drums', 'bd sd hh oh rim cr', 'RolandTR808 AkaiMPC60 RolandR8 dirt808 EmuSP12 LinnDrum'),
            kit('perc', 'sh perc misc tb', KPERC),
            m('bass', 'syn_sub gm_synth_bass_1 gm_electric_bass_finger dirt_bass1 syn_moogbass gm_fretless_bass', { note: 'Dembow' }),
            m('guitar', 'libre_guitar_nylon libre_guitar_folk vcsl_strumstick libre_guitar_clean dirt_gtr libre_banjo', { note: 'Guitare pincée, puis grattée au refrain' }),
            m('pad', 'syn_softpad gm_pad_warm gm_string_ensemble_1 syn_glasspad gm_pad_poly j:A15', opt),
            m('lead', 'gm_lead_6_voice gm_voice_oohs gm_trumpet gm_flute syn_triangle gm_pan_flute', { label: 'Mélodie (voix)' }),
          ],
        },
        {
          id: 'calle',
          song: 'Calle de la Luna',
          artist: 'Salsa dura new-yorkaise des années 70 (esprit)',
          year: '',
          tempo: 95,
          swing: 0,
          desc: 'Salsa en clave de son 2-3 (une mesure = un cycle de clave) : piano en montuno, tumbao à la basse, congas, bongos, güiro, cáscara puis campana, clave ; instrumental, mélodie à la trompette, section de cuivres (moña, mambo, cierre).',
          musicians: [
            kit('drums', 'bd sd cp rim oh', KSALSA, { label: 'Timbalero', note: 'Cáscara au couplet, campana au montuno, clave, bombo' }),
            kit('perc', 'perc misc sh cb', KSALSA, { label: 'Congas, bongos, güiro', note: 'Tumbao, martillo, güiro ; cloche du bongo au montuno' }),
            m('bass', 'vsco_contrabass_pizz gm_acoustic_bass gm_electric_bass_finger gm_fretless_bass syn_sub dirt_jvbass', { label: 'Basse (tumbao)', note: 'Le « et » du 2 et le 4 annoncent l’accord qui arrive' }),
            m('keys', 'vcsl_steinway vcsl_piano1 vcsl_kawai piano gm_piano gm_epiano1', { label: 'Piano montuno', note: 'Octaves anticipées sur la clave 2-3, main gauche qui double' }),
            m('lead', 'vsco_trumpet gm_trumpet vcsl_sax gm_muted_trumpet gm_alto_sax vsco_flute', { label: 'Mélodie (trompette)' }),
            m('horns', 'vsco_trumpet', { label: 'Cuivres', horns: true, cat: 'mono', form: 'salsa', note: 'Formation Salsa (deux trompettes, deux trombones) : unisson, tenues, coups sur la clave, mambo' }),
          ],
        },
        {
          id: 'kingston',
          song: 'Soleil de Kingston',
          artist: 'Bob Marley, Toots & the Maytals (esprit)',
          year: '',
          tempo: 76,
          swing: 30,
          desc: 'Reggae roots ensoleillé, façon Wailers ou Maytals : one drop au cross-stick, conga nyabinghi, basse ronde et grave qui chante, skank de guitare et de piano sur 2 et 4, orgue bubble ; instrumental, mélodie à l’harmonica en option.',
          musicians: [
            kit('drums', 'bd sd rim hh oh', 'liveReggae vcsl RolandR8 LinnDrum AkaiMPC60 EmuSP12'),
            kit('perc', 'perc sh tb', KPERC, { note: 'Conga nyabinghi, cabasa, tambourin' }),
            m('bass', 'syn_dubbass gm_electric_bass_finger gm_fretless_bass syn_sub gm_acoustic_bass dirt_jvbass', { note: 'Ronde et grave, sans aigu, notes courtes' }),
            m('guitar', 'libre_guitar_clean dirt_gtr gm_electric_guitar_jazz gm_electric_guitar_muted libre_guitar_folk vcsl_strumstick', { label: 'Guitare skank', note: 'Coups courts sur 2 et 4' }),
            m('pad', 'vcsl_steinway vcsl_piano1 vcsl_kawai piano gm_epiano1 gm_piano', { label: 'Piano skank', note: 'Double la guitare sur 2 et 4' }),
            m('keys', 'vcsl_organ_full vcsl_organ_8inch gm_drawbar_organ vcsl_organ_4inch gm_percussive_organ j:A21', { label: 'Orgue bubble' }),
            m('lead', 'vcsl_harmonica vcsl_sax vcsl_harmonica_vib vcsl_saxello gm_trumpet gm_alto_sax', { label: 'Mélodie (harmonica)', optional: true }),
          ],
        },
      ],
    },
    {
      id: 'soul',
      label: 'Soul & Jazz',
      desc: 'Soul, Motown, neo-soul et swing : accords à 7e, Rhodes, basse qui marche, batterie qui balance.',
      swing: 30,
      presets: [
        {
          id: 'lovely',
          song: 'Isn’t She Lovely',
          artist: 'Stevie Wonder',
          year: 1976,
          tempo: 119,
          desc: 'Soul joyeuse : boucle de quatre accords à 7e, Rhodes haché, basse Motown, harmonica en solo.',
          musicians: [
            kit('drums', 'bd sd hh oh rd cr', 'liveBallade liveRods livePop RolandR8 LinnDrum Linn9000'),
            kit('perc', 'tb sh', KPERC, opt),
            m('bass', 'gm_electric_bass_finger gm_fretless_bass gm_acoustic_bass gm_slap_bass_1 dirt_jvbass syn_moogbass', { note: 'Motown, walking au refrain' }),
            m('keys', 'gm_epiano1 gm_epiano2 piano vcsl_fmpiano gm_clavinet j:A27', { label: 'Rhodes' }),
            m('lead', 'gm_harmonica vcsl_harmonica vcsl_harmonica_vib gm_alto_sax gm_flute gm_trumpet', { label: 'Harmonica (mélodie, solo)' }),
          ],
        },
        {
          id: 'samedisoir',
          song: 'Slow du samedi soir',
          artist: 'Slow doo-wop en 12/8 (modèle original)',
          year: '',
          tempo: 90, // noires : 60 à la noire pointée (le temps du 12/8)
          meter: '12/8',
          desc: 'Slow doo-wop des années 50–60 à quatre temps ternaires : piano en triolets plaqués, basse qui balance, cycle I–vi–IV–V, saxophone ténor qui chante. Grille et mélodie originales.',
          musicians: [
            kit('drums', 'bd sd hh oh rd cr', 'liveBallade liveRods livePop liveTama RolandR8 LinnDrum', { note: 'Caisse claire sur 2 et 4, charleston en triolets' }),
            m('bass', 'gm_acoustic_bass gm_electric_bass_finger gm_fretless_bass libre_bass_finger dirt_jvbass syn_moogbass', { note: 'Fondamentale, quinte et octave sur chaque temps' }),
            m('keys', 'vcsl_steinway vcsl_piano1 piano gm_piano gm_epiano1 gm_epiano2', { label: 'Piano', note: 'Triolets plaqués du doo-wop' }),
            m('pad', 'gm_drawbar_organ gm_rock_organ gm_percussive_organ gm_string_ensemble_1 syn_softpad gm_pad_warm', { label: 'Orgue', optional: true }),
            m('lead', 'vcsl_sax gm_tenor_sax gm_alto_sax vcsl_saxello gm_trumpet gm_harmonica', { label: 'Saxophone (mélodie)' }),
          ],
        },
      ],
    },
    /* « Clichés » : les procédés typiques d'un tube connu (forme, grille d'accords, instruments, groove), réunis dans une
     * chanson ORIGINALE : on reprend la recette, jamais la mélodie ni les paroles. Titres de modèles originaux. */
    {
      id: 'cliches',
      label: 'Clichés',
      desc: 'Les recettes des grands tubes : la forme, la grille, les instruments et le groove qui font qu’on les reconnaît, dans une chanson originale.',
      swing: 0,
      patterns: 'soul', // motifs de batterie de l'étape Batterie : Soul & Jazz (shuffle, balais, Motown)
      presets: [
        {
          id: 'noel',
          song: 'Grelots de minuit',
          artist: 'Pop de Noël, façon Mariah Carey (esprit)',
          year: '',
          tempo: 150,
          swing: 66,
          swingRes: 8, // shuffle : croches en triolet
          desc: 'Le tube pop de Noël : intro lente à la boîte à musique, puis shuffle à 150 avec piano en croches répétées, grelots, claps et timbales, cordes, cloches tubulaires ; grille I–vi–IV–V, IV qui passe en mineur (basse mi–mi♭–ré), B7 vers Em, E7–Am7–D7. Instrumental, mélodie au glockenspiel (ou au célesta).',
          musicians: [
            kit('drums', 'bd sd hh oh cr lt mt ht', 'liveChristmas livePop liveBallade liveRock liveTama RolandR8', { note: 'Shuffle, caisse claire sur 2 et 4, roulements aux transitions' }),
            kit('perc', 'sh cp perc', 'liveChristmas noel vcsl orchperc LinnDrum RolandR8', { label: 'Grelots, claps, timbales', note: 'Grelots continus, claps sur 2 et 4, timbales aux appuis' }),
            m('bass', 'syn_moogbass syn_boogie gm_synth_bass_1 libre_bass_finger gm_acoustic_bass syn_sub', { label: 'Basse synthé', note: 'Rebondit en croches, descend mi–mi♭–ré' }),
            m('keys', 'vcsl_steinway vcsl_piano1 vcsl_kawai piano gm_piano gm_epiano1', { label: 'Piano', note: 'Accords répétés en croches ternaires' }),
            m('strings', 'vsco_violins vsco_violas gm_string_ensemble_1 syn_strings80 gm_synth_strings_1 j:A15', { label: 'Nappe de cordes' }),
            m('lead', 'vsco_glockenspiel libre_celesta vcsl_vibraphone_soft gm_music_box vcsl_handchimes gm_glockenspiel', { label: 'Glockenspiel (mélodie)', note: 'Boîte à musique en intro, puis la mélodie ; célesta en 2e choix' }),
            m('arp', 'vcsl_tubularbells gm_tubular_bells vcsl_handchimes vsco_glockenspiel vcsl_glockenspiel libre_celesta', { label: 'Cloches tubulaires', note: 'Une volée au début des phrases' }),
          ],
        },
      ],
    },
    /* « Créer de zéro » : pas d'inspiration. Un point de départ neutre (batterie, basse, piano ; Do majeur, 100 BPM,
     * quatre accords, une structure courte) que l'on remplace étape par étape : instruments, tempo, tonalité, scènes,
     * accords. La tuile est affichée en premier ; le style reste le dernier de la liste (le premier style ordinaire
     * reste celui par défaut). */
    {
      id: 'zero',
      label: 'Créer de zéro',
      blank: true,
      desc: 'Aucune inspiration : un groupe de base et une structure courte, et tu choisis tout toi-même.',
      swing: 0,
      presets: [
        {
          id: 'zero',
          song: 'Ma chanson',
          artist: 'De zéro',
          year: '',
          tempo: 100,
          desc: 'Un départ neutre : batterie, basse et piano sur quatre accords. Ajoute ou retire des musiciens, change le tempo, la tonalité, les scènes et les accords.',
          musicians: [
            kit('drums', 'bd sd hh oh cr', 'RolandR8 livePop liveRock liveBallade liveCajon RolandTR808'),
            m('bass', 'gm_electric_bass_finger gm_acoustic_bass syn_sqbass gm_synth_bass_1 j:A48 dirt_jvbass'),
            m('keys', 'piano gm_epiano1 gm_epiano2 vcsl_fmpiano j:A27 gm_drawbar_organ', { label: 'Piano' }),
            m('pad', 'syn_softpad gm_pad_warm gm_string_ensemble_1 j:A15 gm_synth_strings_1 syn_superpad', opt),
            m('lead', 'gm_lead_2_sawtooth gm_flute syn_saw gm_alto_sax gm_trumpet j:A53', { label: 'Mélodie', optional: true }),
          ],
        },
      ],
    },
  ];

  // Effets et Percussionniste : facultatifs dans toutes les inspirations (l'étape « Effets et transitions » de l'assistant
  // peut les ajouter au groupe) ; jamais dans le groupe par défaut, donc sans effet sur les chansons existantes.
  // Identifiants des musiciens : rôle (+ numéro si le rôle revient).
  function prep(p) {
    if (!p.musicians.some((x) => x.role === 'fx')) p.musicians.push(m('fx', FX, { optional: true, injected: true, note: 'Montées, impacts et descentes entre les scènes' }));
    if (!p.musicians.some((x) => x.role === 'perc')) p.musicians.push(kit('perc', 'sh perc misc', KPERC, { optional: true, injected: true }));
    const seen = {};
    p.musicians.forEach((mu) => {
      seen[mu.role] = (seen[mu.role] || 0) + 1;
      mu.id = mu.role + (seen[mu.role] > 1 ? seen[mu.role] : '');
    });
  }
  STYLES.forEach((st) => st.presets.forEach(prep));
  /** Ajoute un style défini ailleurs (« Musique de film », js/film.js) : mêmes musiciens facultatifs, mêmes identifiants. */
  function addStyle(st) {
    if (STYLES.some((x) => x.id === st.id)) return;
    st.presets.forEach(prep);
    STYLES.push(st);
  }

  /* ---------- Résolution ---------- */
  const drumLabel = (sound) => (SS.DRUM_TYPES.find((t) => t.id === sound) || { label: sound }).label;
  const kitHas = (kitId, sound) => {
    const k = KITS[kitId];
    if (!k) return false;
    return k.source ? !!k.map[sound] : k.sounds.split(' ').includes(sound);
  };

  /**
   * Options de piste (SS.newTrack) pour un élément de batterie joué sur un kit.
   * `piece` : « bd » ou « cp@RolandTR909 ». Un élément absent du kit est emprunté à un kit de secours.
   */
  function pieceOpts(kitId, piece) {
    const [sound, forced] = piece.split('@');
    let k = forced || kitId;
    let borrowed = false;
    if (!kitHas(k, sound)) {
      borrowed = true;
      k = FALLBACK_KITS.find((f) => kitHas(f, sound)) || 'RolandTR808';
    }
    const kitDef = KITS[k];
    const base = { type: 'drum', sound, variant: 0 };
    let opts;
    if (kitDef.source === 'tdm') {
      const [machine, n] = kitDef.map[sound].split('#');
      opts = { ...base, source: 'tdm', machine, bank: null, variant: +n || 0 };
    } else if (kitDef.source) {
      const [bank, n] = kitDef.map[sound].split('#');
      opts = { ...base, source: kitDef.source, bank, variant: +n || 0, machine: SS.DEFAULT_MACHINE };
    } else opts = { ...base, source: 'tdm', machine: k, bank: null };
    if (kitDef.fx && kitDef.fx[sound]) opts.fx = { ...kitDef.fx[sound] };
    return { opts, kit: k, borrowed: borrowed || (!!forced && forced !== kitId), label: (kitDef.labels && kitDef.labels[sound]) || drumLabel(sound) };
  }

  /**
   * Kit d'une piste Drum. Une piste d'échantillons (VCSL, General MIDI, Dirt-Samples) garde `machine` = TR-808 par défaut :
   * le kit se lit dans sa bibliothèque et sa banque, jamais dans `machine`.
   */
  function kitOfTrack(t) {
    if (!t || !t.source || t.source === 'tdm') return KITS[t && t.machine] ? t.machine : null;
    const hit = Object.keys(KITS).find((id) => KITS[id].source === t.source && Object.values(KITS[id].map).some((v) => v.split('#')[0] === String(t.bank)));
    return hit || Object.keys(KITS).find((id) => KITS[id].source === t.source && (t.source === 'gm' || t.source === 'vcsl')) || null;
  }
  /** Nom du kit (ou de la bibliothèque) d'une piste Drum : « Batterie General MIDI », « Roland TR-909 », « jazz »… */
  function kitLabelOf(t) {
    const k = kitOfTrack(t);
    if (k) return KITS[k].label;
    const lib = (SS.DRUM_LIBS || []).find((l) => l.id === t.source);
    if (t.source === 'user') return `échantillon ${t.sampleName || ''}`.trim(); // batterie d'un projet Ableton (js/usersamples.js)
    return t.source && t.source !== 'tdm' ? `${lib ? lib.label + ' · ' : ''}${t.bank}` : t.machine || '';
  }

  /** Options de piste pour un choix d'instrument (« j:A48 » ou un id du catalogue). */
  function choiceOpts(token, cat) {
    if (token.startsWith('j:')) {
      const patch = token.slice(2);
      return { type: 'synth', category: cat, analog: 'juno106', patch, family: 'bass', instrument: null, sfv: 0 };
    }
    const { family, inst } = SS.locateInstrument(null, token);
    return { type: 'instrument', category: cat, family: family.id, instrument: inst.id, sfv: 0 };
  }

  /** Description lisible d'un choix (pour les cartes) : { name, kind, detail } */
  function describe(opts) {
    const cat = (SS.CATEGORIES.find((c) => c.id === opts.category) || { label: '' }).label;
    if (opts.type === 'drum') {
      if (opts.source === 'gm') {
        const d = SS.findGmDrum(opts.bank);
        return { name: d ? d.label : drumLabel(opts.sound), kind: 'Drum', detail: `General MIDI · note ${opts.bank}` };
      }
      const src = opts.source && opts.source !== 'tdm' ? opts.bank : (KITS[opts.machine] || { label: opts.machine }).label;
      return { name: drumLabel(opts.sound), kind: 'Drum', detail: src };
    }
    if (opts.type === 'synth') {
      const synth = (SS.ANALOG_SYNTHS || []).find((s) => s.id === opts.analog) || { label: 'Synthé' };
      const p = (SS.JUNO_PATCHES || []).find((x) => x.id === opts.patch);
      return { name: p ? `${p.id} – ${p.name}` : opts.patch, kind: 'Synthé', detail: `${cat} · ${synth.label}` };
    }
    const { family, inst } = SS.locateInstrument(opts.family, opts.instrument);
    const gm = SS.trackMidi({ type: 'instrument', family: opts.family, instrument: opts.instrument, sfv: opts.sfv });
    if (gm) return { name: SS.GM_PROGRAMS[gm.program], kind: `GM ${gm.program + 1}`, detail: `${cat} · ${inst.label}` };
    return { name: inst.label, kind: 'Instrument', detail: `${cat} · ${family.label}` };
  }

  SS.Band = { ROLES, STAGE_ROWS, KITS, FALLBACK_KITS, EXTRA_PIECES, STYLES, addStyle, mu: m, kit, pieceOpts, choiceOpts, describe, kitHas, drumLabel, kitOfTrack, kitLabelOf };
})();
