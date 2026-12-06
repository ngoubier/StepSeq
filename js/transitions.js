/*
 * Transitions automatiques entre les scènes (étape Effets et transitions de l'assistant) : fonctions pures, sans DOM.
 * Expose SS.transitions :
 *  - RECIPES : les recettes de transition (Aucune, Douce, Montée…), table unique lue aussi par js/band.js ;
 *  - LINKS : les liaisons, courtes scènes ajoutées entre deux scènes (Break, Silence, Montée, Pont) ;
 *  - levelOf, category : l'énergie d'une scène d'après son type, la catégorie d'un passage (montée vers un refrain…) ;
 *  - IDEAS, idea : les idées par catégorie et par intensité (Discrètes, Normales, Spectaculaires) ;
 *  - junctionOf : les réglages de jonction (format S.wiz.fx.junctions, voir junctionDefaults dans js/bandsong.js) d'une idée ;
 *  - linkSection : la section d'une liaison (plan de chanson) ; linkPlays : qui joue dans une liaison (js/bandsong.js).
 * Utilisé par js/bandtrans.js (interface et état de l'assistant), js/band.js (recettes) et js/bandsong.js (sec.link).
 */
window.SS = window.SS || {};

SS.transitions = (() => {
  /** Recettes : [id, nom, sous-titre, effets allumés]. Une recette allume ou éteint les six sons ajoutés d'une jonction. */
  const RECIPES = [
    ['none', 'Aucune', 'On enchaîne', {}],
    ['soft', 'Douce', 'Cymbale inversée', { rev: 1 }],
    ['rise', 'Montée', 'Bruit + filtre', { riser: 1, hp: 1 }],
    ['risecut', 'Montée + coupure', 'Bruit, filtre, silence, impact', { riser: 1, hp: 1, gap: 1, impact: 1 }],
    ['cut', 'Coupure sèche', 'Silence + impact', { gap: 1, impact: 1 }],
    ['boom', 'Explosion', 'Tout, avec descente', { riser: 1, hp: 1, rev: 1, gap: 1, impact: 1, down: 1 }],
  ];
  const SOUNDS = ['riser', 'hp', 'rev', 'gap', 'impact', 'down'];
  const WRITES = ['retrait', 'frag', 'pedal', 'widen', 'susp'];
  const INTENSITIES = [['soft', 'Discrètes'], ['normal', 'Normales'], ['big', 'Spectaculaires']];
  /**
   * Liaisons : une vraie petite scène de l'arrangement. kind : type de section (sa couleur, son id), energy : sa nuance.
   *  - break : batterie en break et basse ; silence : une mesure vide (seuls les effets sonnent) ;
   *  - rise : roulement qui monte (batterie en « build ») et montée de bruit ; bridge : quatre mesures d'accords qui préparent la suite.
   */
  const LINKS = [
    { id: 'break', name: 'Break', bars: 1, kind: 'break', energy: 0.8 },
    { id: 'silence', name: 'Silence', bars: 1, kind: 'break', energy: 0.5 },
    { id: 'rise', name: 'Montée', bars: 2, kind: 'build', energy: 0.9 },
    { id: 'bridge', name: 'Pont', bars: 4, kind: 'bridge', energy: 0.8 },
  ];
  const linkOf = (id) => LINKS.find((l) => l.id === id) || null;
  /** Types de musicien qui jouent dans une liaison (type d'instrument de js/bandsong.js, « fx » : la piste Effets). */
  const LINK_PLAYS = { break: ['drums', 'bass'], silence: ['fx'], rise: ['drums', 'fx'], bridge: ['drums', 'bass', 'chords', 'guitar', 'keys', 'arp', 'fx'] };
  const linkPlays = (type, kind) => (LINK_PLAYS[type] || []).includes(kind);

  /** Énergie d'une scène d'après son type (id ou « as » de la section, sans le chiffre final) et le jeu de sa batterie. */
  /** @type {[RegExp, number][]} */
  const LEVELS = [
    [/^(chorus|drop|peak|post|refrain)/, 3],
    [/^(pre|build|montée)/, 2.5],
    [/^(verse|groove|theme|riff|solo|instr|couplet)/, 2],
    [/^(bridge|break|pont)/, 1.5],
    [/^intro/, 1],
    [/^(outro|fin)/, 0.8],
  ];
  function levelOf(kind, drums) {
    const k = String(kind || '').replace(/\d+$/, '');
    const hit = LEVELS.find(([re]) => re.test(k));
    let v = hit ? hit[1] : 2;
    if (drums === 'off') v -= 0.5;
    if (drums === 'full' || drums === 'drop') v += 0.25;
    return v;
  }
  const isTop = (kind) => /^(chorus|drop|peak|post|refrain)/.test(String(kind || ''));
  /**
   * Catégorie d'un passage de la scène a à la scène b ({ kind, drums }) : up (vers un refrain ou un drop), upsmall (d'un sommet
   * à un autre), down (on redescend nettement), bridge (vers un pont ou un break), end (vers l'outro), flat (le reste).
   */
  function category(a, b) {
    if (/^(outro|fin)/.test(b.kind)) return 'end';
    if (/^(bridge|break|pont)/.test(b.kind)) return 'bridge';
    if (isTop(b.kind)) return isTop(a.kind) ? 'upsmall' : 'up';
    const d = levelOf(b.kind, b.drums) - levelOf(a.kind, a.drums);
    if (d <= -0.5) return 'down';
    return 'flat';
  }
  /**
   * Idées par catégorie, puis par intensité (0 : Discrètes, 1 : Normales, 2 : Spectaculaires) ; ↻ passe à la suivante.
   * recipe : recette (RECIPES) ; fill : fill de batterie de la dernière mesure (SS.DRUM_FILLS, off : aucun) ; crash : crash sur
   * le premier temps de la scène d'après ; procs : procédés d'écriture (T01–T05) ; link : liaison (LINKS).
   */
  const IDEAS = {
    up: [
      [{ fill: 'roll', crash: 1 }, { recipe: 'soft', fill: 'clap4', crash: 1, procs: ['susp'] }],
      [{ recipe: 'rise', fill: 'roll', crash: 1, procs: ['pedal'] }, { recipe: 'risecut', fill: 'cut', crash: 1, procs: ['susp'] }, { recipe: 'rise', fill: 'kick', crash: 1, procs: ['widen'] }],
      [{ recipe: 'boom', fill: 'roll', crash: 1, procs: ['pedal', 'widen'], link: 'rise' }, { recipe: 'risecut', fill: 'roll', crash: 1, procs: ['pedal', 'frag'] }, { recipe: 'boom', fill: 'kick', crash: 1, procs: ['widen', 'susp'], link: 'silence' }],
    ],
    upsmall: [
      [{ fill: 'toms', crash: 1 }, { fill: 'roll', crash: 1 }],
      [{ recipe: 'soft', fill: 'roll', crash: 1, procs: ['pedal'] }, { recipe: 'cut', fill: 'cut', crash: 1 }],
      [{ recipe: 'risecut', fill: 'roll', crash: 1, procs: ['pedal', 'widen'], link: 'rise' }, { recipe: 'boom', fill: 'toms', crash: 1, procs: ['widen'] }],
    ],
    down: [
      [{ fill: 'open' }, { fill: 'toms' }],
      [{ recipe: 'soft', fill: 'open', procs: ['retrait'] }, { fill: 'toms', procs: ['retrait'] }],
      [{ recipe: 'cut', fill: 'toms', link: 'break' }, { recipe: 'soft', procs: ['retrait'], link: 'silence' }],
    ],
    bridge: [
      [{ fill: 'toms' }, { fill: 'open' }],
      [{ recipe: 'soft', fill: 'toms', procs: ['frag'], link: 'break' }, { fill: 'cut', procs: ['frag', 'retrait'] }],
      [{ recipe: 'cut', fill: 'toms', procs: ['frag'], link: 'break' }, { recipe: 'soft', procs: ['frag', 'retrait'], link: 'bridge' }],
    ],
    end: [
      [{ fill: 'open' }, { fill: 'toms' }],
      [{ recipe: 'soft', fill: 'toms', crash: 1, procs: ['retrait'] }, { fill: 'roll', crash: 1 }],
      [{ recipe: 'cut', fill: 'toms', crash: 1, procs: ['retrait'] }, { recipe: 'boom', fill: 'roll', crash: 1, link: 'silence' }],
    ],
    flat: [
      [{ fill: 'open' }, { fill: 'toms', crash: 1 }],
      [{ fill: 'toms', crash: 1 }, { recipe: 'soft', fill: 'clap4', crash: 1 }, { fill: 'roll', crash: 1, procs: ['widen'] }],
      [{ recipe: 'rise', fill: 'roll', crash: 1, procs: ['widen'] }, { recipe: 'soft', fill: 'toms', crash: 1, procs: ['pedal'] }],
    ],
  };
  /**
   * L'idée n° v pour un passage (catégorie, intensité 0–2), complétée : { recipe, fill, crash, procs, link }.
   * Options : links (faux : jamais de liaison), prevLink (le passage d'avant a déjà une liaison : pas deux de suite),
   * fromKind (le type de la scène d'avant : pas de liaison Montée après une montée), withFx (sans musicien Effets, pas de
   * liaison Silence ni Montée : elles reposent sur ses sons).
   */
  function idea(cat, intensity, v, { links = true, prevLink = false, fromKind = '', withFx = true } = {}) {
    const list = (IDEAS[cat] || IDEAS.flat)[Math.max(0, Math.min(2, intensity | 0))];
    const n = ((v % list.length) + list.length) % list.length;
    const o = list[n];
    let link = o.link || 'none';
    if (!links || prevLink) link = 'none';
    if (link === 'rise' && /^(pre|build)/.test(fromKind)) link = 'none';
    if (!withFx && (link === 'silence' || link === 'rise')) link = 'none';
    return { recipe: o.recipe || 'none', fill: o.fill || 'off', crash: !!o.crash, procs: [...(o.procs || [])], link, n };
  }
  const OUT_PROCS = ['retrait', 'frag', 'pedal', 'widen'];
  /**
   * Réglages de jonction d'une idée (format S.wiz.fx.junctions : tous les champs, rien n'est laissé au plan).
   * prevBars : longueur de la scène d'avant ; beat, spb : pas par temps et par mesure ; big : intensité Spectaculaires.
   * Sans liaison : { out } (la jonction a>b). Avec liaison de n mesures : out = jonction a>liaison (procédés de fin de la scène
   * d'avant), inn = jonction liaison>b (les sons de la recette sur la liaison, la suspension au début de b).
   */
  function junctionOf(id, { prevBars = 8, beat = 4, spb = 16, big = false } = {}) {
    const on = (RECIPES.find((r) => r[0] === id.recipe) || RECIPES[0])[3];
    const L = linkOf(id.link);
    const has = (k) => id.procs.includes(k);
    const sounds = (bars) => ({
      riser: { on: !!on.riser, len: Math.max(1, Math.min(bars, big ? 8 : 4)), filter: 'lp' },
      hp: { on: !!on.hp },
      rev: { on: !!on.rev, len: beat },
      gap: { len: on.gap ? beat : 0 },
      impact: { on: !!on.impact, type: 'both', level: 0.95 },
      down: { on: !!on.down, len: 2 },
    });
    const writes = (bars, keys) => ({
      retrait: { on: keys.includes('retrait') && has('retrait'), len: 1 },
      frag: { on: keys.includes('frag') && has('frag') && bars >= 2 },
      pedal: { on: keys.includes('pedal') && has('pedal') && bars >= 2, len: 2, note: 'dom' },
      widen: { on: keys.includes('widen') && has('widen') && bars >= 2, len: 2 },
      susp: { on: keys.includes('susp') && has('susp'), len: beat },
    });
    if (!L) return { out: { ...sounds(prevBars), ...writes(prevBars, WRITES) } };
    const quiet = { riser: { on: false }, hp: { on: false }, rev: { on: false }, gap: { len: 0 }, impact: { on: false }, down: { on: false } };
    const inn = { ...sounds(L.bars), ...writes(L.bars, ['susp']) };
    if (L.id === 'silence') inn.rev = { on: true, len: Math.min(spb, beat * 2) }; // la mesure vide aspire vers la scène d'après
    if (L.id === 'rise') inn.riser = { on: true, len: L.bars, filter: 'lp' };
    inn.gap = { len: 0 }; // la liaison est déjà une respiration
    return { out: { ...quiet, ...writes(prevBars, OUT_PROCS), susp: { on: false, len: beat } }, inn };
  }
  /** Grille d'une liaison en degrés (une mesure par degré), qui prépare la scène d'après. */
  function linkChords(type, minor) {
    if (type === 'bridge') return minor ? 'iv | VI | VII | V' : 'IV | V | vi | V';
    if (type === 'break') return minor ? 'i' : 'I';
    return 'V';
  }
  /**
   * Section d'une liaison (plan de chanson) : `src` est la section de la scène d'après (sa tonalité, son groove, ses
   * instruments d'accords pour un Pont), `minor` dit si sa tonalité est mineure. Les rôles absents ne jouent pas (et le
   * moteur coupe en plus tout ce qui n'est pas dans LINK_PLAYS, musiciens ajoutés compris).
   */
  function linkSection(src, type, { minor = false, name = null } = {}) {
    const L = linkOf(type) || LINKS[0];
    const s = { bars: L.bars, name: name || L.name, link: L.id, chords: linkChords(L.id, minor), fill: false, energy: L.energy };
    if (src && src.key) s.key = src.key;
    if (src && src.groove) s.groove = src.groove;
    if (L.id === 'break') Object.assign(s, { drums: 'break', bass: (src && src.bass) || 'whole' });
    if (L.id === 'silence') s.drums = 'off';
    if (L.id === 'rise') Object.assign(s, { drums: 'build', fx: 'riser' });
    if (L.id === 'bridge') {
      s.drums = 'light';
      s.bass = 'whole';
      ['pad', 'strings', 'keys', 'guitar', 'brass', 'arp'].forEach((r) => src && src[r] && (s[r] = src[r]));
      if (!s.pad && !s.strings && !s.keys) s.pad = 'sustain';
    }
    return s;
  }
  return { RECIPES, SOUNDS, WRITES, INTENSITIES, LINKS, linkOf, linkPlays, LINK_PLAYS, levelOf, category, IDEAS, idea, junctionOf, linkChords, linkSection };
})();
