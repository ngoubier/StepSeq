/*
 * Sons proposés aux musiciens du téléphone (feuille « Son de … » de l'écran Musiciens, js/phone.js), rangés par
 * familles. Tous viennent de ce que l'ordinateur a déjà : instruments du catalogue (js/catalog.js, js/sounds.js) et kits
 * de batterie de l'assistant (SS.Band.KITS). Dans chaque famille, les vrais instruments enregistrés (VCSL, VSCO 2,
 * FreePats, batteries enregistrées) d'abord, General MIDI à la fin. Le Juno-106 reste de côté : trop lourd à calculer
 * sur un téléphone.
 *
 * Les listes de js/phonesong.js (sounds) commencent par les sons du style, dans leur ordre d'origine, puis ajoutent ceux
 * des familles : une chanson enregistrée avant garde son son.
 *
 * Fonctions pures, sans DOM.
 */
window.SS = window.SS || {};
(() => {
  const w = (s) => s.split(/\s+/).filter(Boolean);
  /* Familles de chaque musicien : [id, libellé, jetons]. Batterie : identifiants de kits ; autres : instruments. */
  const FAMS = {
    drums: [
      ['live', 'Enregistrées', w('livePop liveRock liveTama liveBallade liveRods liveReggae liveCajon liveSalsa livePacific liveChristmas vcsl orchperc noel')],
      ['machines', 'Boîtes à rythmes', w('RolandTR808 RolandTR909 RolandTR707 RolandTR606 RolandCompurhythm78 LinnDrum LinnGated LinnLM1 Linn9000 OberheimDMX EmuDrumulator EmuSP12 SimmonsSDS5 KorgMinipops AkaiMPC60 RolandR8 KorgM1 RolandMC303')],
      ['electro', 'Électro', w('dirt808 dirtclub')],
      ['gm', 'General MIDI', w('gm')],
    ],
    bass: [
      ['elec', 'Électriques', w('libre_bass_finger gm_electric_bass_finger gm_electric_bass_pick gm_fretless_bass gm_slap_bass_1 gm_slap_bass_2')],
      ['contre', 'Contrebasse', w('vsco_contrabass_pizz vsco_contrabass gm_acoustic_bass')],
      ['syn', 'Synthé', w(`syn_sawbass syn_sqbass syn_sub syn_moogbass syn_reese syn_acid syn_acidladder syn_acidsub syn_techsub syn_pwmbass
        syn_evolbass syn_wobble syn_pwmreese syn_rubber syn_octbass syn_junobass syn_organbass syn_sub808 syn_growl syn_funkbass syn_dubbass
        syn_blbass syn_bluemonday syn_ifeellove syn_sweetdreams syn_acidtracks syn_dafunk syn_boogie syn_minimoog syn_moogronde syn_moogsat syn_sh101 syn_sh101court syn_sh101pulse syn_moog16 syn_moogclac syn_wecloseeyes syn_voodooray syn_thewalk syn_decompression syn_flashlight syn_onenation syn_cars syn_babybemine syn_crockett syn_nightsweep syn_rollsh syn_prophetbite syn_moogpound syn_grainfm syn_darkres syn_darkclip syn_noirfm syn_grainsub syn_discostereo syn_arpmassue syn_arpsync syn_arpfm syn_arppulse syn_arpoctaves syn_arpdark syn_brbass gm_synth_bass_1 gm_synth_bass_2`)],
      ['dirt', 'Dirt-Samples', w('dirt_jvbass dirt_moog dirt_pluck dirt_bass dirt_bass0 dirt_bass1 dirt_bass2 dirt_bass3 dirt_bassdm dirt_bassfoo dirt_jungbass')],
    ],
    keys: [
      ['piano', 'Pianos', w('vcsl_steinway vcsl_kawai vcsl_piano1 piano vcsl_clavisynth gm_piano')],
      ['epiano', 'Électriques', w('syn_riders syn_synep vcsl_fmpiano gm_epiano1 gm_epiano2')],
      ['orgue', 'Orgues', w(`vcsl_organ_full vcsl_organ_8inch vcsl_organ_4inch vcsl_pipeorgan_quiet vcsl_pipeorgan_loud syn_lightmyfire syn_baba
        syn_synorgan gm_drawbar_organ gm_percussive_organ gm_rock_organ gm_church_organ gm_reed_organ gm_accordion gm_bandoneon`)],
      ['clavecin', 'Clavecins', w('syn_superstition syn_synclav gm_clavinet syn_goldenbrown syn_synharpsi gm_harpsichord')],
      ['mallets', 'Mallets', w(`vcsl_vibraphone vcsl_vibraphone_soft vsco_marimba vcsl_marimba vsco_xylophone vsco_glockenspiel libre_celesta
        vcsl_balafon vcsl_kalimba vcsl_kalimba2 vcsl_kalimba3 vcsl_tubularbells vcsl_handchimes gm_music_box gm_celesta gm_marimba`)],
      ['harpe', 'Harpes', w('vsco_harp vcsl_harp vcsl_folkharp gm_orchestral_harp')],
    ],
    pad: [
      ['cordes', 'Cordes', w('vsco_violins vsco_violas vsco_cellos vsco_contrabass vsco_violins_trem gm_string_ensemble_1 gm_string_ensemble_2 gm_tremolo_strings')],
      ['choeur', 'Chœurs', w('libre_choir_pad gm_choir_aahs gm_voice_oohs gm_synth_choir syn_synchoir gm_pad_choir')],
      ['syn', 'Synthé', w(`syn_softpad syn_warmpad syn_superpad syn_glasspad syn_darkpad syn_sweeppad syn_airpad syn_strings80 syn_pwmpad
        syn_breathpad syn_drone gm_synth_strings_1 gm_synth_strings_2 dirt_pad dirt_padlong`)],
      ['star', '★ Célèbres', w('syn_blpad syn_bladerunner syn_oxygene syn_realhero syn_weightless syn_halcyon')],
      ['gm', 'General MIDI', w('gm_pad_new_age gm_pad_warm gm_pad_poly gm_pad_bowed gm_pad_metallic gm_pad_halo gm_pad_sweep')],
    ],
    guitar: [
      ['acou', 'Acoustiques', w('gm_acoustic_guitar_steel gm_acoustic_guitar_nylon')],
      ['elec', 'Électriques', w('libre_guitar_clean libre_guitar_jazz gm_electric_guitar_clean gm_electric_guitar_jazz gm_electric_guitar_muted gm_overdriven_guitar gm_distortion_guitar')],
      ['pince', 'Cordes pincées', w('vsco_harp vcsl_strumstick vcsl_dantranh vcsl_psaltery_pluck gm_banjo gm_sitar gm_koto')],
    ],
    // Soliste : la mélodie du moteur (js/melody.js), une note à la fois
    solo: [
      ['bois', 'Bois', w(`vsco_flute vsco_piccolo vsco_oboe vsco_clarinet vsco_bassoon vcsl_recorder_soprano_sus vcsl_recorder_alto_sus
        vcsl_recorder_alto_vib vcsl_recorder_tenor_sus vcsl_ocarina vcsl_ocarina_vib gm_pan_flute gm_shakuhachi gm_english_horn gm_whistle`)],
      ['sax', 'Saxos', w('libre_sax_alto libre_sax_tenor libre_sax_bari vcsl_sax_vib vcsl_saxello_vib gm_soprano_sax')],
      ['cordes', 'Cordes', w('vsco_violin_solo gm_violin gm_cello gm_fiddle')],
      ['harmonica', 'Harmonica', w('vcsl_harmonica vcsl_harmonica_vib vcsl_super64 vcsl_super64_vib gm_accordion')],
      ['syn', 'Synthé', w(`syn_swlead syn_sqlead syn_monolead syn_trancelead syn_whistle syn_acidlead syn_screamer syn_sine syn_triangle
        syn_bllead syn_axelf syn_luckyman syn_popcorn syn_oxygene4 syn_sandstorm syn_chariotslead gm_lead_1_square gm_lead_2_sawtooth
        gm_lead_3_calliope gm_lead_6_voice`)],
    ],
  };
  /** Sons de l'Arpège, par famille : [id, famille, [[jeton, nom], …]] (synthés intégrés et échantillons, pas de Juno-106 : trop lourd en direct) ; aussi ceux de la Session jam (js/jam.js). */
  const ARP_SOUNDS = /** @type {[string, string, string[][]][]} */ ([
    ['syn', 'Synthés d’arpège', [['syn_arp80', 'Arpège années 80'], ['syn_blarp', 'Arpège nocturne'], ['syn_outrunarp', 'Arpège Outrun'], ['syn_arptrance', 'Arpège trance'], ['syn_arpcrystal', 'Arpège cristal'], ['syn_arpacid', 'Arpège acide'], ['syn_arpberlin', 'Séquence berlinoise'], ['syn_chase', 'Séquence disco pulsée']]],
    ['pluck', 'Plucks', [['syn_pluck', 'Pluck'], ['syn_swpluck', 'Pluck synthwave'], ['syn_blpluck', 'Pluck en contre-chant'], ['syn_faded', 'Pluck doux pop'], ['syn_firestone', 'Pluck tropical']]],
    ['mallets', 'Cloches et mallets', [['vcsl_vibraphone_soft', 'Vibraphone doux'], ['vsco_glockenspiel', 'Glockenspiel'], ['libre_celesta', 'Célesta'], ['vsco_marimba', 'Marimba'], ['vcsl_handchimes', 'Cloches à main']]],
    ['pince', 'Cordes pincées', [['vsco_harp', 'Harpe de concert'], ['syn_synharp', 'Harpe synthé']]],
  ]);
  /** Son de l'Arpège au départ, selon le style. */
  const ARP_FIRST = { pop: 'syn_arp80', dance: 'syn_arptrance', latin: 'syn_firestone', ambient: 'libre_celesta', rock: 'syn_pluck', ballade: 'vsco_harp', soul: 'vcsl_vibraphone_soft', funk: 'syn_swpluck', reggae: 'vsco_marimba', synthwave: 'syn_outrunarp', reggaeton: 'syn_pluck', techno: 'syn_arptrance', dnb: 'syn_pluck', hiphop: 'vcsl_vibraphone_soft', orchestre: 'vsco_glockenspiel' };
  FAMS.arp = ARP_SOUNDS.map(([id, label, list]) => [id, label, list.map(([tok]) => tok)]);
  const ARP_NAMES = Object.fromEntries(ARP_SOUNDS.flatMap(([, , list]) => list));
  /*
   * Registre d'un instrument du Soliste (demi-tons ajoutés à la mélodie, écrite dans le registre de la trompette) :
   * une octave plus haut pour le piccolo, plus bas pour les graves (basson, sax ténor et baryton, violoncelle).
   */
  const SOLO_REG = { vsco_piccolo: 12, vsco_bassoon: -12, libre_sax_tenor: -12, libre_sax_bari: -12, gm_cello: -12 };
  const soloReg = (tok) => SOLO_REG[tok] || 0;
  /** Jetons des familles d'un musicien, dans l'ordre des familles, sans doublon. */
  const allOf = (kind) => [...new Set((FAMS[kind] || []).flatMap((f) => f[2]))];

  /* Fiche d'un instrument du catalogue : { name, detail, src } par jeton (calculée une fois). */
  let CAT = null;
  const ROLES = ['bass', 'keys', 'organ', 'guitar', 'strings', 'brass', 'winds', 'voices', 'pads', 'synth', 'mallets', 'perc', 'world'];
  function catalog() {
    if (CAT) return CAT;
    CAT = {};
    if (!SS.catalog) return CAT;
    ROLES.forEach((role) => SS.catalog.soundsOf(role).forEach((e) => {
      if (!e.v.startsWith('i:')) return;
      const tok = e.v.split(':').slice(2).join(':');
      if (!CAT[tok]) CAT[tok] = e;
    }));
    return CAT;
  }
  /** Bibliothèque d'un échantillon d'après son libellé d'origine (« Violons (section, VSCO) »). */
  function libOf(tok) {
    try {
      const { inst } = SS.locateInstrument(null, tok);
      const l = (inst && inst.label) || '';
      if (/VSCO/.test(l)) return 'VSCO 2';
      if (/VCSL/.test(l)) return 'VCSL';
      if (/FreePats/.test(l)) return 'FreePats';
    } catch (e) {
      /* son inconnu */
    }
    return '';
  }
  /** Libellé, détail et pastille d'un kit de batterie : « Batterie pop · Pearl (enregistrée) » → Batterie pop / Pearl. */
  function kitInfo(id) {
    const K = (SS.Band && SS.Band.KITS[id]) || { label: id };
    const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(K.label);
    const head = m ? m[1] : K.label;
    const par = m ? m[2].split(',').map((x) => x.trim()).filter((x) => !/^enregistrée?s?$/.test(x)) : [];
    const [name, ...rest] = head.split(' · ');
    const rec = /^live/.test(id) || ['vcsl', 'orchperc', 'noel'].includes(id);
    return { label: name, detail: [...rest, ...par].join(', '), tag: id === 'gm' ? 'gm' : rec ? 'rec' : '' };
  }
  /** Libellé, détail (bibliothèque, ★ morceau) et pastille d'un son : tag = 'rec' (enregistré) | 'syn' | 'gm' | ''. */
  function info(tok, kind) {
    if (kind === 'drums') return kitInfo(tok);
    const e = catalog()[tok];
    const arp = kind === 'arp' && ARP_NAMES[tok];
    if (!e) return { label: arp || tok, detail: '', tag: '' };
    const lib = e.src === 'gm' ? 'General MIDI' : e.src === 'dirt' ? 'Dirt-Samples' : libOf(tok);
    const own = e.src === 'gm' ? '' : e.detail || '';
    const detail = [own, lib].filter(Boolean).join(' · ');
    return { label: arp || e.name, detail, tag: e.src === 'syn' ? 'syn' : e.src === 'gm' ? 'gm' : e.src === 'smp' ? 'rec' : '' };
  }

  SS.phoneSounds = { FAMS, ARP_SOUNDS, ARP_FIRST, allOf, info, kitInfo, soloReg };
})();
