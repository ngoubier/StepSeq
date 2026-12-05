/*
 * Band : assistant de création d'une chanson avec un groupe de musiciens virtuels.
 * Ouvert par le bouton « Nouvelle » de l'en-tête (open, sur le projet en cours) ou par « Nouvelle chanson… » du menu (openWizard,
 * sur une chanson vide). Étapes (en trois groupes) :
 *  Fondations
 *  1. Style : deux portes, Créer ou Reprendre (une reprise tapée : titre, tempo, tonalité, parties et accords,
 *     ordre des parties — voir coverModel) ; style musical (tempo conseillé, description) et inspiration (type de chanson) ;
 *  2. Instruments : le groupe, une liste éditable de 2 à 10 musiciens (js/bandgroup.js, S.group ; musicians() en donne la forme d'un
 *     musicien d'inspiration). Par défaut : les musiciens non facultatifs de l'inspiration (sans retouche, chanson identique). Compteur
 *     « N musiciens · 2 à 10 », tuile « + Ajouter un musicien » (type, puis son : les conseillés réels du type, tuile fantôme, Annuler) ;
 *     un clic sur un musicien ouvre son panneau : nom éditable (l'onglet suit), Type, instrument phare, conseillés, toute la bibliothèque,
 *     ordre ‹ › ou glisser-déposer, Dupliquer, Retirer du groupe (confirmation, réglages et tranche de mix effacés). Un musicien ajouté a
 *     l'id « x1 »… et le rôle de son type (il joue avec le générateur de son type) ; le batteur (et tout kit, y compris un 2e Drums) choisit
 *     un kit et ses éléments (une piste par élément). Changer d'inspiration : même style, les musiciens ajoutés sont gardés ; autre
 *     style, le groupe du nouveau style. Brouillon v2 : state.group ; un brouillon v1 est migré (musiciens « dans le groupe ») ;
 *     sous la scène, l'étiquette colorée du type de chaque instrument (Drums, Basse, Accords, Arpèges, Mélodie ; un kit : Drums)
 *     qui se déplie pour le changer ; interrupteur General MIDI ;
 *  3. Tempo et tonalité : tempo (grand afficheur, − / +, curseur, Tap) et tonalité de la chanson (tonique, mode, gamme à
 *     écouter) ; changer la tonalité transpose toutes les scènes ;
 *  4. Scènes : vue session (scènes × pistes) et arrangement : ordre des blocs (glisser-déposer, ‹ ›), répétitions,
 *     longueur, nom, duplication et suppression des scènes ; écoute de la chanson dans l'ordre choisi ;
 *  5. Accords : la grille de chaque scène et la fenêtre « Trouver l'inspiration » ;
 *  Instruments, scène par scène : une étape par instrument du groupe (6 à 5 + n ; le kit de batterie, toutes ses pièces, est
 *     un seul onglet ; « fx » n'en a pas). Tête « 07 Synth Bass », le type en lecture seule (le select de l’étape 2 appelle setKind), la barre de piste
 *     (Mix : Muet, Seule ; le son et le kit se choisissent à l'étape Instruments) et la colonne des scènes, puis l'éditeur du type — batterie (20 motifs, grille 5 pistes × 16 pas, fills,
 *     crash ; pour un instrument qui n'est pas un kit : motifs et « les deux / grosse caisse / caisse claire »), basse (mode de
 *     jeu, pédale, registre, approche), accords (mode de jeu, voicing), arpèges (Arp One), mélodie (l'onglet Mélodie
 *     de js/melodypanel.js : intention, motif, structure, Générer / Une autre / Variante B). Les réglages sont ceux de
 *     l'instrument et de la scène : parts[section].inst[id] (instPartOf, putInstPart) ;
 *  Finaliser
 *  n+6. Effets et transitions : la frise des scènes et, à chaque jonction, montée de bruit, passe-haut global, cymbale inversée,
 *     coupure, impact, descente ; boucles de percussion par scène (S.wiz.fx, option fx de SS.bandSong.build ; voir renderFx) ;
 *  n+7. Mix : la console de la chanson (une tranche par instrument, effets, Master), pour toute la chanson ou pour une
 *     scène seulement (js/wizmix.js) ;
 *  n+8. Intégration : les pistes à importer.
 * Numéros : ST.style 1, ST.inst 2, ST.tempo 3, ST.scenes 4, ST.chords 5 ; ST.fx, ST.mix et ST.pick suivent le nombre d'instruments (n).
 * Un brouillon d'avant l'étape Effets (version < 3) est renuméroté à sa réouverture (wizRestore).
 * Une étape se désigne aussi par stepRef(n) / stepNum(ref) : « chords », « mix »… ou { inst: id }.
 * Des étapes 3 à la fin, un bandeau de commande : lecture / pause, stop, position, tempo (réglable), tonalité ;
 * aux étapes Accords, instruments et Mix, il est à droite de la colonne des scènes et joue la scène choisie en boucle.
 * Les transitions et percussions (S.wiz.fx) vont à l'option fx de SS.bandSong.build.
 * Les réglages par scène (S.wiz.parts, parts[section].inst[id] et .lead) vont à l'option parts de SS.bandSong.build, le type de chaque
 * instrument (S.wiz.kinds) à son option kinds ; sans réglage, c'est le jeu de l'inspiration.
 * Les étapes 3 et 4 écrivent des retouches du plan (S.wiz.skey, form, secs : voir specEff) ; sans retouche, c'est le plan de l'inspiration.
 * Seul « Créer la chanson » modifie le projet (après confirmation s'il a déjà des pistes) ; fermer ne change rien.
 *
 * Catalogue : js/band-presets.js (SS.Band).
 */
window.SS = window.SS || {};
SS.band = (() => {
  const B = () => SS.Band;
  let app = null;
  let el = null;
  // mel : réglages de la mélodie (étape Mélodie), gardés d'une ouverture à l'autre — voir melodyOpts()
  // hide : étape Mélodie, colonnes masquées (menu « Pistes ») ; la mélodie reste toujours affichée
  const MEL_DEFAULT = { character: 'inspiration', form: 'auto', rhythm: 'auto', complexity: 'balanced', range: 'auto', ending: 'auto', notes: 0, fine: false, profile: 'on' };
  const S = {
    kindPick: null, styleId: null, presetId: null, sel: null, cache: {}, group: null, addMode: null, add: null, confirmRm: null, allKits: false, fresh: null, wiz: null, hide: new Set(), mode: 'create', cover: null,
    mel: { ...MEL_DEFAULT },
  };

  /* ---------- Petits outils DOM ---------- */
  const $ = (q, root = document) => root.querySelector(q);
  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'class') e.className = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c != null && e.append(c.nodeType ? c : document.createTextNode(String(c))));
    return e;
  }

  /* Icônes des rôles (traits simples, 24×24) */
  const ICON = {
    drums: '<ellipse cx="12" cy="13" rx="7" ry="2.5"/><path d="M5 13v5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-5"/><path d="M3 6.5h6M6 6.5v4"/><path d="M15 3l4 5M19 3l-4 5"/>',
    perc: '<path d="M7 5h4l1 15H6z"/><path d="M14 8h4l1 12h-6z"/><path d="M6.5 9h5M13.6 12h5"/>',
    bass: '<path d="M20 3l-8.5 8.5"/><path d="M11 10.5c-2-1-4.5-.3-5.5 1.6-.6 1.2-2.8 1.3-2.8 3.5 0 2.6 3 5.4 5.6 5.4 2.2 0 2.3-2.2 3.5-2.8 1.9-1 2.6-3.5 1.6-5.5z"/><path d="M8 14l2 2"/><path d="M18.5 2l3 3"/>',
    guitar: '<path d="M20 3l-7.5 7.5"/><path d="M12 9.5c-2.2-1.2-5-.4-6 1.8-.5 1-2.6 1.4-2.6 3.6 0 2.8 2.9 5.7 5.7 5.7 2.2 0 2.6-2.1 3.6-2.6 2.2-1 3-3.8 1.8-6z"/><circle cx="8.6" cy="15.4" r="1.3"/><path d="M18 2.5l3.5 3.5"/>',
    keys: '<rect x="2" y="7" width="20" height="11" rx="1.5"/><path d="M6 7v7M10 7v7M14 7v7M18 7v7"/>',
    pad: '<rect x="2" y="11" width="20" height="9" rx="1.5"/><path d="M6 11v5M10 11v5M14 11v5M18 11v5"/><path d="M3 6c3-3 6 3 9 0s6 3 9 0"/>',
    arp: '<rect x="2" y="12" width="20" height="8" rx="1.5"/><path d="M6 12v4M10 12v4M14 12v4M18 12v4"/><path d="M4 9h3V7h3V5h3V3"/>',
    lead: '<rect x="2" y="12" width="20" height="8" rx="1.5"/><path d="M6 12v4M10 12v4M14 12v4M18 12v4"/><path d="M15 9V3l4 1.5"/><circle cx="13.5" cy="9" r="1.5"/>',
    strings: '<path d="M12 2v6"/><path d="M9 8h6c0 2-1.5 2.5-1.5 4s2.5 2 2.5 4.5S14 21 12 21s-4-1.5-4-4.5S10.5 13.5 10.5 12 9 10 9 8z"/><path d="M4 21L20 5"/>',
    brass: '<path d="M3 10v4"/><path d="M3 12h9l6-5v10l-6-5"/><path d="M7 12v4h3"/><path d="M8 8h2"/>',
    sax: '<path d="M14 3h4M16 3v11a5 5 0 0 1-10 0v-1"/><path d="M4 13h4"/><circle cx="16" cy="7" r=".6"/><circle cx="16" cy="10" r=".6"/>',
    vox: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>',
    fx: '<path d="M3 19c3 0 4-2 5-5s2-8 4-8 3 5 4 8 2 5 5 5"/><path d="M17 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>',
    ambient: '<circle cx="12" cy="12" r="2.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    sampler: '<path d="M2 12h2l1.5-4 2 9 2-12 2 14 2-10 2 6 1.5-3H22"/>',
  };
  const icon = (role) => `<svg viewBox="0 0 24 24">${ICON[(B().ROLES[role] || {}).icon] || ICON.keys}</svg>`;
  const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" class="fill"/></svg>';
  const STOP = '<svg viewBox="0 0 24 24" class="stop"><rect x="6" y="6" width="12" height="12" rx="1.5" class="fill"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" class="fill"/><rect x="14" y="5" width="4" height="14" rx="1" class="fill"/></svg>';

  /* ---------- Modèle ---------- */
  const style = () => B().STYLES.find((s) => s.id === S.styleId);
  /* Styles de modèles (js/band-templates.js) : leurs chansons sont des morceaux complets, ouverts tels quels (S.tplStyle,
   * S.tplId). Le style et l'inspiration « générés » (S.styleId, S.presetId) restent en place derrière : l'assistant les
   * retrouve si l'on revient à un style ordinaire. */
  const TPL = () => SS.BandTemplates || [];
  const tplStyle = () => (S.tplStyle && !cover() ? TPL().find((s) => s.id === S.tplStyle) || null : null);
  const tpl = () => (tplStyle() ? tplStyle().templates.find((t) => t.id === S.tplId) || tplStyle().templates[0] : null);
  const preset = () => (style() || { presets: [] }).presets.find((p) => p.id === S.presetId);
  /** Départ « Créer de zéro » (style blank de js/band-presets.js) : pas d'inspiration à montrer. */
  const blank = () => !cover() && !tplStyle() && !!(style() && style().blank);
  /* Musique de film (style film, js/film.js) : la chanson part des repères de l'image. Le modèle « La lumière revient »
   * est figé (accords et thème écrits) ; la scène libre (S.film) se modifie repère par repère. */
  const film = () => !cover() && !tplStyle() && !!(style() && style().film);
  const FM = () => SS.film;
  const filmTpl = () => !!preset() && !!FM().TEMPLATES[preset().id];
  /** La scène de film de l'inspiration en cours : le modèle, ou la scène libre (créée au premier besoin). */
  const filmOf = () => (filmTpl() ? FM().TEMPLATES[preset().id] : (S.film = S.film || FM().blankScene()));
  let filmMemo = { sig: null, val: null };
  /** Plan de la scène libre (js/band-songs.js), recalculé quand un repère change. */
  function filmSpec() {
    const sig = JSON.stringify(filmOf());
    if (filmMemo.sig !== sig) filmMemo = { sig, val: FM().spec(filmOf()) };
    return filmMemo.val;
  }
  const BG = () => SS.bandGroup;
  const roleOf = (mu) => B().ROLES[mu.role];
  const labelOf = (mu) => mu.name || mu.label || roleOf(mu).label;
  const colorOf = (mu) => roleOf(mu).color;

  /* ---------- Le groupe : une liste éditable de musiciens (2 à 10, js/bandgroup.js) ----------
   * S.group = { style, nextId, list: [{ id, base, name, custom?, type?, ms? }] }. Le groupe par défaut est celui de l'inspiration
   * (ses musiciens non facultatifs) ; un musicien ajouté (id « x1 »…) porte son type et son choix de son (ms). musicians() en donne
   * la forme que le reste de l'assistant connaît (celle d'un musicien de l'inspiration : id, role, pick, kits, pieces…), dans
   * l'ordre du groupe, qui est celui des onglets d'instrument. Changer de style repart du groupe du nouveau style ; changer
   * d'inspiration dans le même style repart du groupe de la nouvelle inspiration en gardant les musiciens ajoutés (à la fin). */
  function group() {
    const p = preset();
    if (!S.group || S.group.style !== S.styleId) {
      if (S.gridInst && p) {
        // instruments repris de la grille : ils remplacent les musiciens de l'inspiration (même type), leur son est gardé
        const r = BG().fromGrid(p, S.gridInst, S.styleId);
        S.gridInst.forEach((inst, i) => (inst.mu = r.map[i])); // le musicien qui joue chaque instrument de la grille
        S.cache[p.id] = { ...(S.cache[p.id] || {}), ...r.cache };
        S.group = { ...r.group, style: S.styleId };
      } else S.group = { ...BG().defaultGroup(p || { musicians: [] }), style: S.styleId };
    }
    return S.group;
  }
  const recMemo = new Map();
  /** Conseillés d'un type pour l'inspiration en cours (mis en mémoire : le catalogue ne change pas). */
  function recFor(kind) {
    const k = `${kind}|${S.styleId}|${S.presetId}`;
    if (!recMemo.has(k)) recMemo.set(k, BG().recommended(kind, S.styleId, S.presetId));
    return recMemo.get(k);
  }
  /** Le musicien d'un enregistrement du groupe, sous la forme d'un musicien d'inspiration. */
  function resolveMu(rec) {
    if (rec.base) {
      const base = preset().musicians.find((m) => m.id === rec.base);
      return base ? { ...base, name: rec.name, custom: !!rec.custom } : null;
    }
    const rc = recFor(rec.type);
    const mu = { id: rec.id, role: rc.role, added: true, type: rec.type, name: rec.name, custom: true, label: rec.name };
    if (rec.type === 'drums') Object.assign(mu, { kits: rc.kits, pieces: rc.pieces });
    else if (rec.type === 'orch') Object.assign(mu, { orch: true, pick: rc.pick, cat: rc.cat });
    else if (rec.type === 'horns') Object.assign(mu, { horns: true, pick: rc.pick, cat: rc.cat, form: rc.form });
    else if (rec.type === 'ambient') Object.assign(mu, { amb: true, pick: rc.pick, cat: rc.cat });
    else if (rec.type === 'sampler') Object.assign(mu, { pick: rc.pick, cat: rc.cat });
    else Object.assign(mu, { pick: rc.pick, cat: rc.cat });
    return mu;
  }
  /** Les musiciens du groupe, dans l'ordre du groupe. */
  function musicians() {
    if (!preset()) return [];
    return group().list.map(resolveMu).filter(Boolean);
  }
  const muById = (id) => musicians().find((m) => m.id === id) || null;
  const nameOf0 = (mu) => (mu.added || mu.custom ? mu.name : null);
  /** Type d'un musicien : celui qu'on a choisi (S.wiz.kinds), sinon celui de son rôle ; null pour « fx ». */
  function kindNow(mu) {
    if (mu.kits) return 'drums';
    if (mu.orch) return 'orch';
    if (mu.horns) return 'horns';
    if (mu.amb) return 'ambient';
    if (isSmp(mu)) return 'sampler';
    const def = BG().typeOfRole(mu.role);
    const k = S.wiz && S.wiz.kinds && S.wiz.kinds[`${mu.id}:${mu.role}`];
    return def && k && BG().TYPES.includes(k) ? k : def;
  }
  const kindChanged = (mu) => !mu.kits && !!kindNow(mu) && kindNow(mu) !== BG().typeOfRole(mu.role);
  /** Choix d'instrument d'un musicien (le premier est le phare) : ceux de son rôle, ou les conseillés du type choisi s'il a changé. */
  const picksOf = (mu) => (kindChanged(mu) ? recFor(kindNow(mu)).pick : mu.pick);
  const catOf = (mu) => (kindChanged(mu) ? BG().CAT_OF_TYPE[kindNow(mu)] : mu.cat || roleOf(mu).cat || 'mono');

  /** Choix de départ d'un musicien (kit : le premier kit et ses éléments ; sinon le premier choix). */
  function newMs(mu) {
    if (mu.kits) {
      const extra = B().EXTRA_PIECES[mu.role === 'perc' ? 'perc' : 'drums'].filter((x) => !mu.pieces.some((pc) => pc.split('@')[0] === x));
      return { on: true, kit: mu.kits[0], pieces: [...mu.pieces.map((pc) => ({ piece: pc, on: true })), ...extra.map((pc) => ({ piece: pc, on: false }))] };
    }
    if (mu.orch) return { on: true, ens: (mu.ens && mu.ens[0]) || 'chamber' }; // effectif de départ : le premier proposé par l'inspiration
    if (mu.amb) return { on: true, mod: BG().ambMod(mu.pick && mu.pick[0]), amb: {} }; // module de départ : Jardin
    if (mu.horns) return { on: true, form: mu.form || SS.horns.formFor(S.styleId) }; // formation de départ : celle du style
    if (isSmp(mu)) return { on: true, smp: SS.sampler.settingsFor(mu.smp || SS.samplerBand.defaultSrc(S.styleId), { tempo: S.wiz ? tempo() : 110 }) }; // boucle de départ : la ★ du style
    return { on: true, pick: 0, custom: null, ...(mu.added ? { tok: mu.pick[0] } : {}) };
  }
  /** Choix de son de chaque musicien du groupe, par id (état gardé par inspiration ; celui d'un musicien ajouté vit dans le groupe). */
  function musState() {
    const p = preset();
    if (!p) return {};
    if (!S.cache[p.id]) S.cache[p.id] = {};
    const st = S.cache[p.id];
    const out = {};
    const g = group();
    musicians().forEach((mu) => {
      if (mu.added) {
        const rec = g.list.find((r) => r.id === mu.id);
        out[mu.id] = rec.ms || (rec.ms = newMs(mu));
      } else out[mu.id] = st[mu.id] || (st[mu.id] = newMs(mu));
    });
    return out;
  }
  /** Choisit le choix n° i d'un musicien : le son choisi à l'étape Instruments (les autres étapes le retrouvent). */
  function setPick(mu, ms, i) {
    ms.pick = i;
    ms.picked = true;
    ms.custom = null;
    if (mu.added) ms.tok = picksOf(mu)[i];
  }

  /* Mode General MIDI du projet (project.gm, même réglage que la fenêtre de piste) :
     chaque choix est remplacé par son équivalent GM, le batteur joue la batterie General MIDI. */
  const gm = () => !!(app && app.project().gm);
  const toGm = (opts) => (gm() ? SS.midi.gmEquivalent(opts) : opts);
  const kitOf = (ms) => (gm() ? 'gm' : ms.kit);
  /** Choix n° i d'un musicien (avant le choix libre). */
  const choiceAt = (mu, i) => toGm(B().choiceOpts(picksOf(mu)[i], catOf(mu)));
  /** Ordre des conseillés : en mode GM, les sons déjà General MIDI (gm_*) d'abord, ils sont plus fidèles qu'une conversion. */
  const pickOrder = (mu) => {
    const pk = picksOf(mu);
    const idx = pk.map((_, i) => i);
    return gm() ? [...idx.filter((i) => pk[i].startsWith('gm_')), ...idx.filter((i) => !pk[i].startsWith('gm_'))] : idx;
  };
  /** Choix retenu : celui de l'utilisateur, sinon le premier de la liste (en mode GM, le premier son GM). */
  const effPick = (mu, ms) => (ms.picked || !gm() ? ms.pick : pickOrder(mu)[0]);

  /** Options de piste de l'instrument retenu pour un musicien (hors batterie). */
  function instOpts(mu, st = musState()[mu.id]) {
    return st.custom ? toGm(st.custom) : choiceAt(mu, effPick(mu, st));
  }
  /** Deux choix donnent le même son (en mode GM, deux conseillés peuvent se rejoindre). */
  const sameOpts = (a, b) => a.type === b.type && a.instrument === b.instrument && (a.sfv || 0) === (b.sfv || 0) && a.analog === b.analog && a.patch === b.patch;
  /** Clé de niveau (js/band-levels.js) d'un instrument : celle du son réellement joué en mode GM. */
  function instLevelKey(mu, ms) {
    if (ms.custom) return null;
    const tok = gm() ? instOpts(mu).instrument : picksOf(mu)[effPick(mu, ms)];
    return `${kindChanged(mu) ? BG().ROLE_OF_TYPE[kindNow(mu)] : mu.role}|${tok}|${catOf(mu)}`;
  }
  /** Élément de batterie résolu : { opts, label, borrowed, custom } */
  function pieceInfo(mu, pc) {
    const st = musState()[mu.id];
    if (pc.custom) {
      const o = toGm(pc.custom);
      const d = o.source === 'gm' && SS.findGmDrum(o.bank);
      return { opts: o, label: d ? d.label : B().drumLabel(o.sound), borrowed: false, custom: true };
    }
    const info = B().pieceOpts(kitOf(st), gm() ? pc.piece.split('@')[0] : pc.piece); // « cp@RolandTR909 » : en GM, le son GM du type
    if (info.opts.source === 'gm') info.label = (SS.findGmDrum(info.opts.bank) || {}).label || info.label;
    return info;
  }

  /** Module d'un musicien Ambient (js/ambient.js) : { id, label, icon, color, sub }. */
  const ambMod = (ms) => BG().ambMod(ms && ms.mod);
  const ambInfo = (ms) => SS.ambient.MODULES[ambMod(ms)];
  /** Musicien Sampler (js/samplerband.js) : une piste Échantillonneur qui joue une boucle. */
  const isSmp = (mu) => !!mu && mu.role === 'sampler';
  const SMU = () => SS.samplerBandUI;
  const smpKey = () => {
    const k = S.wiz && spec() ? songKey() : null;
    return k ? `${k.tonic} ${k.mode}` : null;
  };
  /** Choix de la boucle d'un musicien Sampler (panneau du musicien, ajout au groupe). */
  const smpCards = (ms, changed) => SMU().loopCards(ms, { h, sndCard, nowCard, detBlock }, { styleId: S.styleId, styleLabel: (style() || {}).label, songKey: smpKey(), tempo: S.wiz ? tempo() : 110, changed });
  const AMB_SPACE = 0.5; // envoi Cosmos de départ (celui des pistes génératives de la grille)
  /** Effectif d'un orchestre (js/orchestra.js). */
  const ensOf = (ms) => SS.orchestra.ENS[(ms && ms.ens) || 'chamber'] || SS.orchestra.ENSEMBLES[0];
  /** Formation d'une section de cuivres (js/horns.js) et ses musiciens (avec ceux ajoutés). */
  const hformOf = (ms) => SS.horns.formOf(ms && ms.form);
  const hplayersOf = (ms) => SS.horns.players(hformOf(ms).id, (ms && ms.add) || []);
  /** Marque d'une piste créée par Band (gardée dans le projet) : sert à la retrouver pour la remplacer. */
  // fxo : effets retouchés depuis l'étape de l'instrument (pastilles sous le son, js/wizfx.js), appliqués après ceux du modèle (js/bandmix.js)
  const tag = (p, mu, sound, ms) => ({ style: S.styleId, preset: p.id, musician: mu.id, key: mu.role + (sound ? ':' + sound : ''), ...(mu.added ? { label: mu.name } : {}), ...(ms && ms.fxo && Object.keys(ms.fxo).length ? { fxo: { ...ms.fxo } } : {}) });

  /** Pistes à créer : [{ opts, name, color, band }] */
  function plannedTracks() {
    const p = preset();
    if (!p) return [];
    const st = musState();
    const out = [];
    musicians().forEach((mu) => {
      const ms = st[mu.id];
      const color = colorOf(mu);
      if (mu.kits) {
        ms.pieces.filter((pc) => pc.on).forEach((pc) => {
          const info = pieceInfo(mu, pc);
          const name = mu.added ? `${mu.name} · ${info.label}` : mu.role === 'perc' ? `Percu · ${info.label}` : info.label;
          // levelKey : clé de la mesure de niveau (js/band-levels.js) qui sert au mixage automatique (js/bandmix.js)
          out.push({ ...info.opts, name, color, band: tag(p, mu, info.opts.sound, ms), levelKey: pc.custom ? null : `${kitOf(ms)}|${pc.piece}` });
        });
      } else if (mu.amb) {
        // musicien Ambient : une piste générative (js/ambient.js), son module et ses réglages ; la présence vient des scènes
        // (SS.bandSong.build, res.ambient), sauf une courbe dessinée à la main (ms.drawn)
        const ambient = { ...BG().clone(ms.amb || {}), ...(ms.drawn ? { presence: ms.drawn.slice() } : {}) };
        const space = typeof ms.space === 'number' ? ms.space : AMB_SPACE;
        out.push({ type: 'instrument', family: 'ambient', instrument: ambMod(ms), category: 'mono', name: nameOf0(mu) || roleOf(mu).short, color, band: tag(p, mu, null, ms), levelKey: null, keep: { ambient, fx: { sendSpace: space } } });
      } else if (isSmp(mu)) {
        // musicien Sampler (js/samplerband.js) : une piste Échantillonneur, son son et ses réglages ; son jeu vient des scènes
        out.push({ type: 'instrument', family: 'sampler', instrument: 'boucle', category: 'mono', name: nameOf0(mu) || roleOf(mu).short, color, band: tag(p, mu, null, ms), levelKey: null, keep: { sampler: BG().clone(ms.smp) } });
      } else if (mu.horns) {
        // section de cuivres : une piste par musicien de la formation (js/horns.js), clé « formation-musicien »
        hplayersOf(ms).forEach((x) => out.push({ ...toGm(B().choiceOpts(x.tok, 'mono')), category: 'mono', name: `${mu.name} · ${x.label}`, color, band: tag(p, mu, x.key, ms), levelKey: `horns|${x.tok}|mono` }));
      } else if (mu.orch) {
        // orchestre : une piste par pupitre de l'effectif choisi (js/orchestra.js)
        ensOf(ms).parts.forEach((id) => {
          const part = SS.orchestra.PART[id];
          out.push({ ...toGm(B().choiceOpts(part.tok, 'mono')), category: 'mono', name: `${mu.name} · ${part.label}`, color, band: tag(p, mu, id, ms), levelKey: null });
        });
      } else {
        const o = instOpts(mu);
        // arpOn: false : les notes sont déjà jouées par le moteur (Arp One, guitare : js/bandsong.js) ;
        // un 2e passage dans l'arpégiateur de la piste les rejouait au 1/8 (guitare : toujours la note la plus grave)
        out.push({ ...o, category: o.category || catOf(mu), arpOn: false, name: nameOf0(mu) || roleOf(mu).short, color, band: tag(p, mu, null, ms), levelKey: instLevelKey(mu, ms) });
      }
    });
    return out;
  }

  /* ---------- Écoute ---------- */
  function preview(opts) {
    try {
      SS.audio.ensureCtx();
      if (opts.type === 'drum') return SS.audio.preview({ ...opts, id: null });
      const synth = opts.type === 'synth';
      const family = synth ? 'analog' : opts.family;
      const oct = SS.findFamily(family).octave;
      const fake = synth
        ? { ...opts, type: 'instrument', id: null, family, instrument: opts.analog, junoPatch: opts.patch, octave: oct, chord: 'min' }
        : { ...opts, id: null, octave: oct, chord: 'min' };
      const root = (oct + 1) * 12;
      SS.audio.preview(fake, opts.category === 'mono' ? root : SS.chordNotes(root, 'min'));
    } catch (e) {
      console.warn(e);
    }
  }

  /* ---------- Rendu ---------- */
  /** Tempo conseillé d'un style : de la plus lente à la plus rapide de ses inspirations. */
  const styleTempo = (st) => {
    const t = st.presets.map((p) => p.tempo);
    return [Math.min(...t), Math.max(...t)];
  };
  /** Tonalités les plus fréquentes des inspirations d'un style (« Do mineur, La mineur »). */
  function styleKeys(st) {
    const n = new Map();
    st.presets.forEach((p) => {
      const sp = SS.BandSongs && SS.BandSongs[p.id];
      if (!sp) return;
      const k = SS.harmony.label(parseKeyStr(sp.key));
      n.set(k, (n.get(k) || 0) + 1);
    });
    return [...n.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map((x) => x[0]).join(', ');
  }
  /** Structure type d'un style : l'ordre des scènes de sa première inspiration (« Intro · Couplet · Refrain… »). */
  function styleForm(st) {
    const sp = SS.BandSongs && SS.BandSongs[st.presets[0].id];
    if (!sp) return '';
    return parseForm(sp.form).map((b) => (SS.bandSong.NAMES[b.id] || b.id) + (b.repeat > 1 ? ` ×${b.repeat}` : '')).join(' · ');
  }
  /** Boîtes à rythmes proposées au batteur du style. */
  function styleDrums(st) {
    const mu = st.presets[0].musicians.find((m) => m.role === 'drums');
    return mu ? mu.kits.slice(0, 3).map((k) => (B().KITS[k] || { label: k }).label).join(', ') : '';
  }

  /* Image d'un style : dessinée en canvas à la résolution de l'écran (devicePixelRatio), repère de 220 px de haut. */
  const ART_H = 220;
  const ART = {
    synthwave(g, w, h) {
      // soleil couchant rayé et grille en perspective, violet et rose
      const hy = h * 0.55;
      g.fillStyle = '#ff8a3d';
      g.beginPath();
      g.arc(w / 2, hy, 60, Math.PI, 0);
      g.fill();
      g.fillStyle = '#3a0d4a';
      for (let i = 0; i < 5; i++) g.fillRect(w / 2 - 62, hy - 10 - i * 11, 124, 3 + i * 0.6);
      g.strokeStyle = '#ff3d8b';
      g.lineWidth = 2;
      g.globalAlpha = 0.6;
      for (let i = 0; i < 9; i++) {
        const y = hy + Math.pow(i / 8, 2) * (h - hy);
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      for (let i = -10; i <= 10; i++) {
        g.beginPath();
        g.moveTo(w / 2 + i * 12, hy);
        g.lineTo(w / 2 + i * 80, h);
        g.stroke();
      }
    },
    edm(g, w, h) {
      // barres d'égaliseur, bleu cyan
      for (let i = 0; i < 40; i++) {
        const v = Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.23)) * h * 0.7 + 10;
        g.fillStyle = i % 4 === 0 ? '#fff' : '#2bd1ff';
        g.globalAlpha = 0.8;
        g.fillRect(i * (w / 40) + 4, h - v, w / 40 - 5, v);
      }
    },
    ambient(g, w, h) {
      // ondes superposées, vert d'eau
      g.strokeStyle = '#9fe8d0';
      g.lineWidth = 2;
      for (let k = 0; k < 6; k++) {
        g.globalAlpha = 0.15 + k * 0.1;
        g.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const y = h * 0.5 + Math.sin(x / 80 + k) * (20 + k * 6) + k * 8 - 20;
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
    },
    techno(g, w, h) {
      // cercles concentriques et stroboscope, gris acier et rouge
      const cx = w / 2;
      const cy = h * 0.52;
      g.strokeStyle = '#a4afbd';
      g.lineWidth = 1;
      for (let i = -Math.ceil(w / 16); i <= Math.ceil(w / 16); i++) {
        // faisceaux verticaux du stroboscope : un sur deux, d'intensité variable
        g.globalAlpha = 0.05 + 0.14 * Math.abs(Math.sin(i * 1.9));
        g.beginPath();
        g.moveTo(cx + i * 16, 0);
        g.lineTo(cx + i * 16, h);
        g.stroke();
      }
      for (let k = 1; k <= 11; k++) {
        const red = k % 4 === 0;
        g.strokeStyle = red ? '#ff3b2a' : '#8e99a8';
        g.lineWidth = red ? 2.5 : 1.5;
        g.globalAlpha = red ? 0.9 : 0.55 - k * 0.025;
        g.beginPath();
        g.arc(cx, cy, k * 15, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#ff3b2a';
      g.beginPath();
      g.arc(cx, cy, 11, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ff3b2a';
      g.lineWidth = 2;
      g.globalAlpha = 0.75;
      for (let i = 0; i < 5; i++) {
        const y = h * 0.12 + i * 9;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w * (0.18 - i * 0.025), y);
        g.moveTo(w, h - y);
        g.lineTo(w * (0.82 + i * 0.025), h - y);
        g.stroke();
      }
    },
    zero(g, w, h) {
      // une grille de pas encore vide, et un « + » au centre : tout reste à écrire
      const cols = 16;
      const cell = Math.min(26, (w - 40) / cols);
      const x0 = (w - cell * cols) / 2;
      g.strokeStyle = 'rgba(160, 175, 200, 0.16)';
      g.lineWidth = 1;
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < cols; c++) {
          g.globalAlpha = c % 4 === 0 ? 1 : 0.6;
          g.strokeRect(x0 + c * cell + 3, 38 + r * 40, cell - 6, 28);
        }
      g.globalAlpha = 1;
      g.fillStyle = '#101216';
      g.beginPath();
      g.arc(w / 2, h / 2, 46, 0, Math.PI * 2);
      g.fill();
      g.setLineDash([7, 6]);
      g.strokeStyle = '#8fa3c0';
      g.lineWidth = 2.5;
      g.stroke();
      g.setLineDash([]);
      g.lineCap = 'round';
      g.lineWidth = 5;
      g.strokeStyle = '#dbe4f3';
      g.beginPath();
      g.moveTo(w / 2 - 18, h / 2);
      g.lineTo(w / 2 + 18, h / 2);
      g.moveTo(w / 2, h / 2 - 18);
      g.lineTo(w / 2, h / 2 + 18);
      g.stroke();
    },
  };
  // styles de nov. 2026 : dessins simples, une idée par style
  Object.assign(ART, {
    pop(g, w, h) {
      // ampli et ondes de guitare, rouge corail
      g.strokeStyle = '#ff6b5a';
      g.lineWidth = 3;
      for (let k = 0; k < 4; k++) {
        g.globalAlpha = 0.9 - k * 0.2;
        g.beginPath();
        g.arc(w * 0.3, h * 0.55, 30 + k * 26, -Math.PI / 3, Math.PI / 3);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#2a1414';
      g.fillRect(w * 0.12, h * 0.3, w * 0.16, h * 0.5);
      g.fillStyle = '#ff6b5a';
      g.beginPath();
      g.arc(w * 0.2, h * 0.55, h * 0.13, 0, Math.PI * 2);
      g.fill();
    },
    funk(g, w, h) {
      // boule à facettes et rayons dorés
      const cx = w / 2;
      const cy = h * 0.42;
      g.strokeStyle = '#ffb000';
      for (let i = 0; i < 18; i++) {
        g.globalAlpha = 0.15 + (i % 3) * 0.12;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(i / 2.86) * w, cy + Math.sin(i / 2.86) * w);
        g.stroke();
      }
      g.globalAlpha = 1;
      for (let x = -4; x <= 4; x++)
        for (let y = -4; y <= 4; y++) {
          if (x * x + y * y > 17) continue;
          g.fillStyle = (x + y) % 2 ? '#fff3c4' : '#c9a227';
          g.fillRect(cx + x * 9 - 4, cy + y * 9 - 4, 8, 8);
        }
    },
    hiphop(g, w, h) {
      // vinyle vert anis
      const cx = w / 2;
      const cy = h * 0.5;
      g.fillStyle = '#111';
      g.beginPath();
      g.arc(cx, cy, 82, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#3a3a3a';
      g.lineWidth = 1;
      for (let r = 34; r < 80; r += 5) {
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = '#a3d65c';
      g.beginPath();
      g.arc(cx, cy, 28, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#111';
      g.beginPath();
      g.arc(cx, cy, 4, 0, Math.PI * 2);
      g.fill();
    },
    dnb(g, w, h) {
      // forme d'onde rapide, rose
      g.strokeStyle = '#ff4fa3';
      g.lineWidth = 2;
      g.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const y = h * 0.5 + Math.sin(x / 5) * Math.sin(x / 47) * 60 * Math.abs(Math.sin(x / 130));
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      g.globalAlpha = 0.35;
      g.fillStyle = '#ff4fa3';
      for (let i = 0; i < 12; i++) g.fillRect(i * (w / 12), h * 0.86, w / 24, 6);
    },
    latin(g, w, h) {
      // soleil et palmes, orangé
      g.fillStyle = '#ff8a3d';
      g.beginPath();
      g.arc(w * 0.68, h * 0.42, 44, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffd08a';
      g.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(w * 0.22, h * 0.95);
        g.quadraticCurveTo(w * 0.22 + (i - 2.5) * 22, h * 0.25, w * 0.22 + (i - 2.5) * 46, h * (0.32 + Math.abs(i - 2.5) * 0.08));
        g.stroke();
      }
    },
    soul(g, w, h) {
      // touches de piano et notes, cuivré
      const kw = w / 18;
      for (let i = 0; i < 18; i++) {
        g.fillStyle = '#efe3d0';
        g.fillRect(i * kw + 1, h * 0.55, kw - 2, h * 0.4);
        if ([0, 1, 3, 4, 5].includes(i % 7) && i < 17) {
          g.fillStyle = '#2a1d14';
          g.fillRect(i * kw + kw * 0.65, h * 0.55, kw * 0.7, h * 0.24);
        }
      }
      g.fillStyle = '#c98a5a';
      [[0.25, 0.3], [0.45, 0.2], [0.65, 0.32], [0.8, 0.18]].forEach(([x, y]) => {
        g.beginPath();
        g.ellipse(w * x, h * y + 20, 9, 6, -0.4, 0, Math.PI * 2);
        g.fill();
        g.fillRect(w * x + 7, h * y - 12, 2, 32);
      });
    },
  });
  /** Clichés : une étiquette « recette » et trois petites étoiles, comme un tube qu'on reconnaît à ses ingrédients. */
  ART.cliches = (g, w, h) => {
    g.fillStyle = '#f2d27a';
    g.globalAlpha = 0.9;
    const star = (cx, cy, r) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.45 : r;
        g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      g.closePath();
      g.fill();
    };
    star(w * 0.22, h * 0.3, 20);
    star(w * 0.5, h * 0.2, 28);
    star(w * 0.78, h * 0.3, 20);
    g.globalAlpha = 1;
    g.strokeStyle = '#f2d27a';
    g.lineWidth = 2;
    g.strokeRect(w * 0.2, h * 0.52, w * 0.6, h * 0.3);
    g.fillStyle = 'rgba(242, 210, 122, 0.35)';
    [0.6, 0.67, 0.74].forEach((y, i) => g.fillRect(w * 0.26, h * y, w * (0.48 - i * 0.1), 4));
  };
  const ART_BG = {
    synthwave: ['#1b0b2e', '#3a0d4a'], edm: ['#06121f', '#0a2a4a'], ambient: ['#0d1a1a', '#173a3a'], techno: ['#0b0c0f', '#232830'],
    zero: ['#101216', '#1a1e26'], pop: ['#1c0d0d', '#3a1717'], funk: ['#1d1406', '#3a2a08'], hiphop: ['#0f140a', '#232f16'], dnb: ['#170812', '#2e0f24'], latin: ['#1f1006', '#3d2010'], soul: ['#170f0a', '#33221a'],
  };
  ART_BG.film = ['#0b0b10', '#1f1a12'];
  ART_BG.cliches = ['#1a0b0e', '#3a1219'];
  /** Tuile 🎬 : une pellicule (perforations), des repères sur une frise et la courbe de tension qui monte vers la synchro. */
  ART.film = (g, w, h) => {
    g.fillStyle = 'rgba(0, 0, 0, 0.55)';
    g.fillRect(0, 18, w, 22);
    g.fillRect(0, h - 40, w, 22);
    g.fillStyle = 'rgba(255, 236, 200, 0.22)';
    for (let x = 6; x < w; x += 22) {
      g.fillRect(x, 24, 11, 10);
      g.fillRect(x, h - 34, 11, 10);
    }
    const y0 = h / 2 + 34;
    g.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(16, y0);
    g.lineTo(w - 16, y0);
    g.stroke();
    const cues = [0.08, 0.3, 0.52, 0.72, 0.88];
    cues.forEach((c, i) => {
      g.strokeStyle = i === 3 ? '#ffd75e' : 'rgba(255, 255, 255, 0.35)';
      g.lineWidth = i === 3 ? 3 : 1.5;
      g.beginPath();
      g.moveTo(w * c, y0 - 70);
      g.lineTo(w * c, y0 + 6);
      g.stroke();
    });
    g.strokeStyle = '#ff7a59';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.08, y0 - 18);
    g.bezierCurveTo(w * 0.4, y0 - 24, w * 0.6, y0 - 66, w * 0.72, y0 - 70);
    g.lineTo(w * 0.74, y0 - 12);
    g.lineTo(w * 0.95, y0 - 8);
    g.stroke();
  };
  function drawArt(cv) {
    const id = cv.dataset.art;
    const cw = cv.clientWidth;
    const ch = cv.clientHeight;
    if (!cw || !ch || !ART[id]) return;
    const dpr = window.devicePixelRatio || 1;
    const px = [Math.round(cw * dpr), Math.round(ch * dpr)];
    if (cv.width !== px[0] || cv.height !== px[1]) [cv.width, cv.height] = px;
    const g = cv.getContext('2d');
    const k = px[1] / ART_H; // un repère logique de 220 px de haut, quelle que soit la largeur de la carte
    g.setTransform(k, 0, 0, k, 0, 0);
    const w = px[0] / k;
    const bg = ART_BG[id];
    const grd = g.createLinearGradient(0, 0, 0, ART_H);
    grd.addColorStop(0, bg[0]);
    grd.addColorStop(1, bg[1]);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, ART_H);
    g.save();
    ART[id](g, w, ART_H);
    g.restore();
    g.globalAlpha = 1;
  }
  let artObserver = null;
  /** Les images se redessinent quand leur carte change de taille (fenêtre ouverte, redimensionnée, écran tactile tourné). */
  function watchArt(cv) {
    if (typeof ResizeObserver === 'undefined') return drawArt(cv);
    if (!artObserver) artObserver = new ResizeObserver((es) => es.forEach((e) => drawArt(e.target)));
    artObserver.observe(cv);
  }

  function renderStyles() {
    const box = $('#bandStyles');
    if (artObserver) artObserver.disconnect();
    // « Créer de zéro » en premier : c'est une porte d'entrée, pas un style parmi d'autres
    // puis la tuile 🎬 « Musique de film », qui n'existe qu'en « Créer » (une reprise part d'une grille, pas d'une image)
    const styles = [...B().STYLES.filter((s) => s.blank), ...(cover() ? [] : B().STYLES.filter((s) => s.film)), ...B().STYLES.filter((s) => !s.blank && !s.film)];
    box.replaceChildren(
      ...styles.map((s) => {
        if (s.blank) return blankCard(s);
        if (s.film) return filmCard(s);
        const [lo, hi] = styleTempo(s);
        const on = s.id === S.styleId && !tplStyle();
        const cv = h('canvas', { class: 'bsty-art', 'data-art': s.id, 'aria-hidden': 'true' });
        watchArt(cv);
        return h(
          'button',
          { type: 'button', class: 'bsty' + (on ? ' active' : ''), role: 'radio', 'aria-checked': String(on), 'data-v': s.id, title: `${s.label} : ${lo}–${hi} BPM`, onclick: () => setStyle(s.id) },
          cv,
          h(
            'span',
            { class: 'bsty-body' },
            h('span', { class: 'bsty-name' }, s.label),
            h('span', { class: 'bsty-desc' }, s.desc || ''),
            h(
              'dl',
              { class: 'bsty-list' },
              h('dt', {}, 'Tempo'), h('dd', {}, `${lo}–${hi} BPM`),
              h('dt', {}, 'Tonalités'), h('dd', {}, styleKeys(s)),
              h('dt', {}, 'Structure'), h('dd', { class: 'clamp' }, styleForm(s)),
              h('dt', {}, 'Batterie'), h('dd', {}, styleDrums(s))
            )
          )
        );
      }),
      ...(cover() ? [] : TPL().filter((t) => !t.parent).map(tplStyleCard)), // un style de modèles rangé dans un autre (parent) n'a pas de tuile
      ...(cover() || !SS.emotionSongPanel ? [] : [SS.emotionSongPanel.card()]) // « ✦ D'après une émotion » : ouvre sa fenêtre (js/emotionsongpanel.js)
    );
    const st = (tplStyle() && !tplStyle().parent && tplStyle()) || style();
    $('#bandStyleDesc').textContent = (st || {}).desc || '';
    el.classList.toggle('tpl', !!tplStyle());
    el.classList.toggle('blank', blank());
    el.classList.toggle('film', film());
    if (!cover()) $('#bandPresetsLabel').textContent = blank() || film() || (tplStyle() && tplStyle().parent) ? 'Départ' : 'Type de chanson';
    renderStyleCard();
  }
  /** Tuile « Créer de zéro » : pas d'inspiration, un départ neutre que l'on remplace étape par étape. */
  function blankCard(s) {
    const on = s.id === S.styleId && !tplStyle();
    const p = s.presets[0];
    const cv = h('canvas', { class: 'bsty-art', 'data-art': s.id, 'aria-hidden': 'true' });
    watchArt(cv);
    return h(
      'button',
      { type: 'button', class: 'bsty bsty-blank' + (on ? ' active' : ''), role: 'radio', 'aria-checked': String(on), 'data-v': s.id, title: 'Sans inspiration : tu choisis les instruments, le tempo, la tonalité, les scènes et les accords', onclick: () => setStyle(s.id) },
      cv,
      h(
        'span',
        { class: 'bsty-body' },
        h('span', { class: 'bsty-name' }, s.label),
        h('span', { class: 'bsty-desc' }, s.desc),
        h(
          'dl',
          { class: 'bsty-list' },
          h('dt', {}, 'Départ'), h('dd', {}, `${p.tempo} BPM · ${styleKeys(s)}`),
          h('dt', {}, 'Groupe'), h('dd', {}, p.musicians.filter((m) => !m.optional).map(labelOf).join(', ')),
          h('dt', {}, 'Structure'), h('dd', { class: 'clamp' }, styleForm(s)),
          h('dt', {}, 'Ensuite'), h('dd', {}, 'Tout se change à chaque étape')
        )
      )
    );
  }
  /** Tuile 🎬 « Musique de film » : la musique part des repères de l'image (js/film.js). */
  function filmCard(s) {
    const on = s.id === S.styleId && (!tplStyle() || tplStyle().parent === s.id);
    const cv = h('canvas', { class: 'bsty-art', 'data-art': 'film', 'aria-hidden': 'true' });
    watchArt(cv);
    return h(
      'button',
      { type: 'button', class: 'bsty bsty-film' + (on ? ' active' : ''), role: 'radio', 'aria-checked': String(on), 'data-v': s.id, title: 'Repères de l’image, émotions, tempo calé sur la synchro forte', onclick: () => setStyle(s.id) },
      cv,
      h(
        'span',
        { class: 'bsty-body' },
        h('span', { class: 'bsty-name' }, s.label),
        h('span', { class: 'bsty-desc' }, s.desc),
        h(
          'dl',
          { class: 'bsty-list' },
          h('dt', {}, 'Départ'), h('dd', {}, 'Repères (spotting) et émotions'),
          h('dt', {}, 'Tempo'), h('dd', {}, 'Calé sur la synchro forte'),
          h('dt', {}, 'Groupe'), h('dd', {}, 'Thème, orchestre, percussions'),
          h('dt', {}, 'Exemples'), h('dd', {}, '« La lumière revient », « La poursuite », « Reconstitution cinématique »')
        )
      )
    );
  }
  /** Durée et nombre de pistes d'un modèle. */
  function tplInfo(t) {
    const pr = t.project;
    const bars = (pr.song || []).reduce((a, b) => a + ((pr.scenes.find((x) => x.id === b.scene) || {}).bars || 0) * (b.repeat || 1), 0);
    return { bars, seconds: (bars * 4 * 60) / pr.tempo, tracks: pr.tracks.length, scenes: pr.scenes.length };
  }
  /** Carte d'un style de modèles : mêmes rubriques que les autres styles. */
  function tplStyleCard(s) {
    const on = !!tplStyle() && s.id === S.tplStyle;
    const tempos = s.templates.map((t) => Math.round(t.tempo));
    const lo = Math.min(...tempos);
    const hi = Math.max(...tempos);
    const cv = h('canvas', { class: 'bsty-art', 'data-art': s.id, 'aria-hidden': 'true' });
    watchArt(cv);
    return h(
      'button',
      { type: 'button', class: 'bsty bsty-tpl' + (on ? ' active' : ''), role: 'radio', 'aria-checked': String(on), 'data-v': s.id, title: `${s.label} : morceaux complets, prêts à jouer`, onclick: () => setTplStyle(s.id) },
      cv,
      h(
        'span',
        { class: 'bsty-body' },
        h('span', { class: 'bsty-name' }, s.label),
        h('span', { class: 'bsty-desc' }, s.desc || ''),
        h(
          'dl',
          { class: 'bsty-list' },
          h('dt', {}, 'Tempo'), h('dd', {}, lo === hi ? `${lo} BPM` : `${lo}–${hi} BPM`),
          h('dt', {}, 'Tonalités'), h('dd', {}, [...new Set(s.templates.map((t) => t.key))].join(', ')),
          h('dt', {}, 'Structure'), h('dd', { class: 'clamp' }, 'Morceaux complets : scènes, arrangement, mix et master'),
          h('dt', {}, 'Chansons'), h('dd', {}, `${s.templates.length} modèle${s.templates.length > 1 ? 's' : ''}`)
        )
      )
    );
  }
  /** Sous le choix du style : le tempo conseillé sur l'échelle des tempos, un trait par inspiration. */
  function renderStyleCard() {
    const ts = tplStyle();
    if (ts && ts.parent && $('#bandStyleCard')) return $('#bandStyleCard').replaceChildren(h('span', { class: 'bsc-lbl' }, 'Un morceau complet, prêt à jouer · il s’ouvre tel quel'));
    if (ts && $('#bandStyleCard')) {
      const n = ts.templates.length;
      $('#bandStyleCard').replaceChildren(h('span', { class: 'bsc-lbl' }, `${n} chanson${n > 1 ? 's' : ''} ${ts.label} · morceau${n > 1 ? 'x' : ''} complet${n > 1 ? 's' : ''}, prêt${n > 1 ? 's' : ''} à jouer`));
      return;
    }
    const st = style();
    const box = $('#bandStyleCard');
    if (!st || !box) return;
    if (blank()) return box.replaceChildren(h('span', { class: 'bsc-lbl' }, 'Sans inspiration · un départ neutre, à changer étape par étape'));
    if (film()) return box.replaceChildren(h('span', { class: 'bsc-lbl' }, 'Un modèle à écouter, ou ta scène · le tempo se cale sur l’image'));
    const [lo, hi] = styleTempo(st);
    const pos = (t) => `${(100 * (t - TEMPO_MIN)) / (TEMPO_MAX - TEMPO_MIN)}%`;
    box.replaceChildren(
      h('span', { class: 'bsc-lbl' }, `${st.presets.length} inspirations ${st.label} · tempo conseillé`),
      h('b', {}, `${lo}–${hi} BPM`),
      h(
        'span',
        { class: 'bsc-scale', 'aria-hidden': 'true' },
        h('i', { class: 'bsc-reco', style: `left:${pos(lo)};width:calc(${pos(hi)} - ${pos(lo)})` }),
        ...st.presets.map((p) => h('i', { class: 'bsc-tick', style: `left:${pos(p.tempo)}`, title: `${p.song} : ${p.tempo} BPM` }))
      )
    );
  }

  /** Les morceaux complets d'un style de modèles rangé dans le style `id` (Cinematic music → Musique de film). */
  const childTpls = (id) => TPL().filter((t) => t.parent === id);
  function tplCards(ts) {
    const cur = tpl();
    return ts.templates.map((t) => {
      const on = !!cur && t.id === cur.id;
      const i = tplInfo(t);
      return h(
        'button',
        { type: 'button', class: 'band-preset' + (on ? ' active' : ''), role: 'radio', 'aria-checked': String(on), 'data-tpl': t.id, onclick: () => (S.tplStyle === ts.id ? setTpl(t.id) : (setTplStyle(ts.id), setTpl(t.id))) },
        h('span', { class: 'bp-song' }, t.song),
        h('span', { class: 'bp-artist' }, `Morceau complet · ${t.key}`),
        h('span', { class: 'bp-meta' }, `${Math.round(t.tempo)} BPM · ${i.tracks} pistes · ${mmss(i.seconds)}`)
      );
    });
  }
  function renderPresets() {
    const ts = tplStyle();
    if (ts && ts.parent) {
      // modèle rangé dans un style (Musique de film) : les départs du style, puis ses morceaux complets
      const st = B().STYLES.find((x) => x.id === ts.parent);
      $('#bandPresets').replaceChildren(...st.presets.map((p) => presetCard(st, p, false)), ...childTpls(st.id).flatMap(tplCards));
      return;
    }
    if (ts) {
      $('#bandPresets').replaceChildren(
        ...ts.templates.map((t) => {
          const on = t.id === tpl().id;
          const i = tplInfo(t);
          return h(
            'button',
            { type: 'button', class: 'band-preset' + (on ? ' active' : ''), role: 'radio', 'aria-checked': String(on), 'data-tpl': t.id, onclick: () => setTpl(t.id) },
            h('span', { class: 'bp-song' }, t.song),
            h('span', { class: 'bp-artist' }, `Modèle · ${t.key}`),
            h('span', { class: 'bp-meta' }, `${Math.round(t.tempo)} BPM · ${i.tracks} pistes · ${mmss(i.seconds)}`)
          );
        })
      );
      return;
    }
    const st = style();
    $('#bandPresets').replaceChildren(...st.presets.map((p) => presetCard(st, p, p.id === S.presetId)), ...(cover() ? [] : childTpls(st.id).flatMap(tplCards)));
  }
  function presetCard(st, p, on) {
    return h(
      'button',
      { type: 'button', class: 'band-preset' + (on ? ' active' : ''), role: 'radio', 'aria-checked': String(on), onclick: () => setPreset(p.id) },
      h('span', { class: 'bp-song' }, p.song),
      h('span', { class: 'bp-artist' }, p.year ? `${p.artist} · ${p.year}` : p.artist),
      h('span', { class: 'bp-meta' }, st.film ? filmMeta(p) : `${p.tempo} BPM · ${p.musicians.filter((m) => !m.optional).length} musiciens`)
    );
  }

  /** Détail de l'inspiration choisie : titre, artiste, description et musiciens du groupe. */
  function renderSong() {
    const t = tpl();
    if (t) {
      const i = tplInfo(t);
      const pr = t.project;
      $('#bandSong').replaceChildren(
        h('div', { class: 'bs-kind' }, 'Modèle'),
        h('div', { class: 'bs-title' }, h('b', {}, t.song)),
        h('div', { class: 'bs-artist' }, `${t.key} · ${Math.round(t.tempo)} BPM · ${i.bars} mesures · ${mmss(i.seconds)} · ${i.scenes} scènes`),
        h('div', { class: 'bs-desc' }, t.desc),
        h(
          'div',
          { class: 'bs-tpl-actions' },
          h('button', { type: 'button', class: 'btn btn-accent', id: 'bsTplOpen', title: 'Ouvre une copie du morceau complet (scènes, arrangement, mix et master), prête à jouer et à modifier', onclick: () => openTemplate() }, 'Ouvrir cette chanson'),
          h('small', { class: 'dlg-hint', 'data-helpify': true }, 'Une copie : le modèle reste intact.')
        ),
        h('ul', { class: 'bs-mus' }, ...pr.tracks.map((tr) => h('li', { style: `--c:${tr.color || '#888'}` }, h('i', { 'aria-hidden': 'true' }), h('span', {}, String(tr.name).replace(/^\d+\s+/, '')))))
      );
      return;
    }
    const p = preset();
    if (film()) return renderFilm();
    if (blank()) {
      $('#bandSong').replaceChildren(
        h('div', { class: 'bs-kind' }, 'Créer de zéro'),
        h('div', { class: 'bs-title' }, h('b', {}, 'Ta chanson, sans modèle')),
        h('div', { class: 'bs-artist' }, `${p.tempo} BPM · ${styleKeys(style())} · ${styleForm(style())}`),
        h('div', { class: 'bs-desc' }, p.desc),
        h(
          'ol',
          { class: 'bs-zero' },
          h('li', {}, h('b', {}, 'Instruments'), ' : ajoute, retire ou change les musiciens (2 à 10).'),
          h('li', {}, h('b', {}, 'Tempo et tonalité'), ' : règle-les à ton goût.'),
          h('li', {}, h('b', {}, 'Scènes et accords'), ' : écris ta structure et ta grille, scène par scène.'),
          h('li', {}, h('b', {}, 'Instruments, scène par scène'), ' : choisis comment chacun joue.')
        )
      );
      return;
    }
    $('#bandSong').replaceChildren(
      h('div', { class: 'bs-kind' }, 'Inspiration'),
      h('div', { class: 'bs-title' }, h('b', {}, p.song)),
      h('div', { class: 'bs-artist' }, `${p.artist} · ${p.year} · ${p.tempo} BPM`),
      h('div', { class: 'bs-desc' }, p.desc),
      h(
        'ul',
        { class: 'bs-mus' },
        ...p.musicians.map((mu) =>
          h('li', { style: `--c:${colorOf(mu)}`, title: mu.note || '' }, h('i', { 'aria-hidden': 'true' }), h('span', {}, labelOf(mu)), mu.optional ? h('small', {}, 'facultatif') : null)
        )
      ),
      p.loop ? loopChoice(p) : null
    );
  }
  /* « La boucle du disque » d'un modèle (preset.loop : les rôles qui jouent sa boucle, « Disque rayé ») : jouée par ces
   * musiciens, ou par un musicien Sampler (js/samplerband.js) qui suit le filtre écrit dans le plan (sec.auto.sampler). */
  const loopRole = (p, r) => !!r.base && p.loop.includes((p.musicians.find((m) => m.id === r.base) || {}).role);
  const loopMine = (p) => group().list.some((r) => r.type === 'sampler') && !group().list.some((r) => loopRole(p, r));
  function setLoopMine(p, mine) {
    const g = group();
    const drop = g.list.filter((r) => (mine ? loopRole(p, r) : r.type === 'sampler'));
    if (mine && !g.list.some((r) => r.type === 'sampler')) {
      const rec = BG().add(g, 'sampler');
      if (rec) rec.ms = newMs(resolveMu(rec));
    }
    if (!mine) p.musicians.filter((m) => p.loop.includes(m.role) && !m.optional && !g.list.some((r) => r.id === m.id)).forEach((m) => g.list.length < BG().MAX && g.list.push({ id: m.id, base: m.id, name: BG().freeName(g.list, labelOf(m)) }));
    drop.forEach((r) => {
      const ids = new Set([r.id]);
      if (S.wiz) wizCols().filter((c) => c.musician === r.id).forEach((c) => ids.add(c.id));
      BG().remove(g, r.id);
      if (S.wiz) BG().purge(S.wiz, [...ids]);
    });
    groupChanged();
  }
  function loopChoice(p) {
    const mine = loopMine(p);
    const rec = group().list.find((r) => r.type === 'sampler');
    const opt = (v, title, sub) =>
      h('label', { class: 'bs-loopopt' + (v === mine ? ' on' : '') }, h('input', { type: 'radio', name: 'bsLoop', id: v ? 'bsLoopMine' : 'bsLoopBand', checked: v === mine, onchange: () => setLoopMine(p, v) }), h('span', {}, h('b', {}, title), h('small', {}, sub)));
    return h(
      'div',
      { class: 'bs-loop', role: 'radiogroup', 'aria-label': 'La boucle du disque' },
      h('div', { class: 'bs-loop-h' }, 'La boucle du disque', SS.helpTip('Dans ce modèle, la boucle filtrée est jouée par des musiciens (sons enregistrés libres). Tu peux la remplacer par une boucle : le musicien Sampler la joue, avec le même filtre qui s’ouvre et se ferme. Son son se choisit à l’étape Instruments (bibliothèque ou Mes sons, qui restent dans ton navigateur).', 'La boucle du disque')),
      opt(false, 'Jouée par les musiciens', p.musicians.filter((m) => p.loop.includes(m.role)).map(labelOf).map((x) => x.replace(/^Boucle : /, '')).join(', ')),
      opt(true, 'Ta boucle', mine && rec ? `Sampler : ${SMU().about(musState()[rec.id].smp.src).nom}` : 'Un musicien Sampler, calé sur le tempo')
    );
  }

  /* ---------- Musique de film : repères, tempo calé, émotions et courbes (étape 1, style film) ----------
   * Le modèle « La lumière revient » se lit (ses repères sont figés : ses accords et son thème sont écrits pour eux) ;
   * « Modifier les repères » en fait une scène libre. Dans la scène libre, chaque repère ouvre un passage (une scène de
   * la chanson) : temps, émoticône, nom, tension et énergie (1 à 5), synchro forte. Le tempo se cale sur la synchro. */
  /** Résumé d'un départ de musique de film (liste des départs). */
  function filmMeta(p) {
    const f = FM().TEMPLATES[p.id] || S.film || FM().blankScene();
    const tm = FM().timing(f);
    return `${tm.bpm} BPM · ${tm.bars} mesures · ${f.cues.length} repères`;
  }
  /** Un repère de la scène libre a changé : les réglages par scène repartent du nouveau plan, le tempo suit la synchro. */
  function filmChanged() {
    dropEdits(true);
    if (S.wiz) S.wiz.tempo = null;
    renderSong();
    renderPresets();
    refresh();
  }
  function filmEdit(fn) {
    if (filmTpl()) return;
    fn(S.film);
    // les lignes du tableau suivent les repères triés (FM().timing) : l'ordre de S.film.cues doit être le même
    S.film.cues.sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
    filmChanged();
  }
  /** Le modèle devient une scène libre (mêmes repères, accords et thème gardés là où les passages ne changent pas de longueur). */
  function filmUnlock() {
    S.film = FM().editable(filmOf());
    setPreset('scene');
    filmChanged();
  }
  const TEN_C = '#d8d8e6'; // tension : blanc cassé, en pointillé
  const ENE_C = '#e5382f'; // énergie : rouge
  const emoC = (k) => FM().emoOf(k).color;
  /** Encre lisible (noire ou blanche) pour un numéro posé sur une couleur rendue à l'opacité a sur le fond du panneau. */
  function stripInk(hex, a) {
    const c = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!c) return '#fff';
    const bg = [0x23, 0x23, 0x29]; // --bw-panel2
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const ch = [0, 2, 4].map((k, j) => a * parseInt(c[1].slice(k, k + 2), 16) + (1 - a) * bg[j]);
    const L = 0.2126 * lin(ch[0]) + 0.7152 * lin(ch[1]) + 0.0722 * lin(ch[2]);
    return L > 0.18 ? '#0d0d12' : '#fff'; // contraste le plus fort des deux
  }
  /** Frise de la scène : passages, repères (émoticônes), synchro forte, mesures. */
  function filmStrip(tm) {
    const W = 640;
    const x = (t) => 8 + ((t - tm.start) / Math.max(1, tm.end - tm.start)) * (W - 16);
    let svg = `<rect x="8" y="30" width="${W - 16}" height="26" rx="4" fill="var(--bw-panel2)"/>`;
    // chaque passage à son tempo (repère avec un tempo propre) : ses mesures ont leur propre longueur
    const barTimes = [];
    tm.sections.forEach((s, i) => {
      const x0 = x(s.cue.land);
      const x1 = x(s.cue.land + s.bars * s.cue.barLen);
      for (let b = 0; b < s.bars; b++) barTimes.push(s.cue.land + b * s.cue.barLen);
      const a = 0.35 + 0.12 * s.ene; // plus d'énergie, couleur plus franche
      svg += `<rect x="${x0.toFixed(1)}" y="30" width="${Math.max(1, x1 - x0 - 1).toFixed(1)}" height="26" rx="3" fill="${s.color}" opacity="${a.toFixed(2)}"/>`;
      svg += `<text x="${(x0 + 5).toFixed(1)}" y="47" font-size="12" font-weight="700" fill="${stripInk(s.color, a)}">${i + 1}</text>`;
    });
    barTimes.push(tm.start + tm.seconds);
    for (let b = 0; b < barTimes.length; b++) {
      const xb = x(barTimes[b]);
      if (xb > W - 8) break;
      svg += `<line x1="${xb.toFixed(1)}" x2="${xb.toFixed(1)}" y1="56" y2="${b % 4 === 0 ? 64 : 60}" stroke="var(--bw-dim)"/>`;
    }
    tm.marks.forEach((m) => {
      const xm = x(m.t);
      svg += `<line x1="${xm.toFixed(1)}" x2="${xm.toFixed(1)}" y1="22" y2="58" stroke="${m.sync ? '#ffd75e' : 'var(--bw-muted)'}" stroke-width="${m.sync ? 2.5 : 1}"/>`;
      svg += `<circle cx="${xm.toFixed(1)}" cy="13" r="7" fill="${emoC(m.emo)}" stroke="${m.sync ? '#ffd75e' : '#0d0d12'}" stroke-width="2"/>`;
    });
    svg += `<text x="8" y="78" font-size="11" fill="var(--bw-text)">${FM().fmt(tm.start)}</text><text x="${W - 8}" y="78" font-size="11" text-anchor="end" fill="var(--bw-text)">${FM().fmt(tm.end)}</text>`;
    return h('div', { class: 'bfm-strip', html: `<svg viewBox="0 0 ${W} 82" role="img" aria-label="Frise des repères">${svg}</svg>` });
  }
  /** Courbes de tension et d'énergie, passage par passage (elles ne vont pas toujours ensemble). */
  function filmCurves(tm) {
    const W = 640;
    const H = 96;
    const xb = (b) => 8 + (b / tm.bars) * (W - 16);
    const y = (v) => 8 + ((5 - v) / 4) * (H - 24);
    const path = (k) => tm.sections.map((s, i) => `${i ? 'L' : 'M'}${xb(s.startBar).toFixed(1)},${y(s[k]).toFixed(1)} L${xb(s.startBar + s.bars).toFixed(1)},${y(s[k]).toFixed(1)}`).join(' ');
    let svg = '';
    [1, 3, 5].forEach((v) => (svg += `<line x1="8" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="var(--bw-line)"/>`));
    // bande des émotions, sous les courbes
    tm.sections.forEach((s) => (svg += `<rect x="${(xb(s.startBar) + 1).toFixed(1)}" y="${H - 10}" width="${Math.max(1, xb(s.startBar + s.bars) - xb(s.startBar) - 2).toFixed(1)}" height="8" rx="2" fill="${s.color}"/>`));
    svg += `<path d="${path('ene')}" fill="none" stroke="${ENE_C}" stroke-width="2.5"/><path d="${path('ten')}" fill="none" stroke="${TEN_C}" stroke-width="2" stroke-dasharray="6 4"/>`;
    return h('div', { class: 'bfm-curves', html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbes de tension et d’énergie">${svg}</svg>` });
  }
  const lvlSel = (v, label, on) => h('select', { 'aria-label': label, onchange: (e) => on(+e.target.value), disabled: filmTpl() }, ...[1, 2, 3, 4, 5].map((n) => h('option', { value: n, selected: n === v }, String(n))));
  /* ---------- 04 Thème et mélodie (musique de film) ----------
   * Le motif (contour, intervalle-clé, rythme, 3 à 5 notes, 3 propositions), ses transformations, la phrase qui l'énonce
   * et ce qu'il devient dans chaque passage (leitmotiv). Le thème écrit est joué par le musicien « Thème » ; tout s'écoute
   * au son de ce musicien. Choisir un thème sur le modèle en fait une scène libre (ses accords restent). */
  const FT = { tr: 'id' }; // transformation affichée (aperçu, non enregistrée)
  /** Le son du musicien qui porte le thème (sinon un piano), pour les écoutes du bloc Thème. */
  function themeTrack() {
    const mu = musicians().find((m) => m.role === 'lead');
    const o = mu ? instOpts(mu) : { type: 'instrument', family: 'keys', instrument: 'piano', category: 'mono' };
    const fam = o.type === 'synth' ? 'analog' : o.family;
    return o.type === 'synth' ? { ...o, type: 'instrument', id: null, family: fam, instrument: o.analog, junoPatch: o.patch, octave: SS.findFamily(fam).octave } : { ...o, id: null, octave: SS.findFamily(fam).octave };
  }
  /** Joue des notes [{ t, d, m }] (temps en noires) au tempo de la scène, avec les accords en dessous si chords(b) est donné. */
  function playTheme(ns, chords) {
    try {
      SS.audio.ensureCtx();
      const sec = 60 / tempo();
      const out = ns.map((n) => ({ midi: n.m, at: n.t * sec, dur: Math.max(0.12, n.d * sec * 0.95), vel: 0.8 }));
      if (chords) {
        const bars = Math.ceil(Math.max(...ns.map((n) => n.t + n.d)) / 4);
        for (let b = 0; b < bars; b++) (chords(b) || []).forEach((p, i) => out.push({ midi: 48 + ((p - 48) % 12 + 12) % 12 + (i ? 0 : -12), at: b * 4 * sec, dur: 4 * sec * 0.98, vel: i ? 0.32 : 0.4 }));
      }
      SS.audio.playPhrase(themeTrack(), out);
    } catch (e) {
      console.warn(e);
    }
  }
  /** Petit rouleau de notes (SVG). */
  function themeRoll(ns, beats, cls = 'bfm-roll') {
    const W = 360;
    const H = 70;
    if (!ns.length) return h('div', { class: cls + ' empty' }, 'Silence');
    const ms = ns.map((n) => n.m);
    const lo = Math.min(...ms) - 2;
    const hi = Math.max(...ms) + 2;
    const x = (b) => 4 + (b / beats) * (W - 8);
    const y = (m) => 4 + ((hi - m) / Math.max(1, hi - lo)) * (H - 14);
    let svg = '';
    for (let b = 0; b <= beats; b += 4) svg += `<line x1="${x(b).toFixed(1)}" x2="${x(b).toFixed(1)}" y1="2" y2="${H - 2}" stroke="var(--bw-line)"/>`;
    ns.forEach((n) => (svg += `<rect x="${(x(n.t) + 0.5).toFixed(1)}" y="${(y(n.m) - 3).toFixed(1)}" width="${Math.max(3, x(n.t + n.d) - x(n.t) - 1.5).toFixed(1)}" height="6" rx="2" fill="#ffd75e"/>`));
    return h('div', { class: cls, html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${svg}</svg>` });
  }
  const noteName = (m) => SS.noteNameFr(m);
  /** Change le thème : sur le modèle, la scène devient libre d'abord (mêmes repères, mêmes accords). */
  function themeEdit(fn) {
    if (filmTpl()) {
      S.film = FM().editable(filmOf());
      setPreset('scene');
    }
    fn(S.film);
    filmChanged();
  }
  function filmThemeBlock(f, tm) {
    const key = FM().parseKey(f.key);
    const head = h('div', { class: 'bfm-h' }, h('b', {}, '04'), ' Thème et mélodie');
    const firstEmo = tm.sections[0].emo;
    if (!f.motif) {
      return [
        head,
        h('p', { class: 'bfm-why' }, filmTpl() || f.theme ? 'Le thème du modèle est écrit : ' + (f.themeNote || 'une mélodie par passage.') : 'Pas encore de thème : l’assistant écrit une mélodie pour chaque scène.'),
        h('div', { class: 'bfm-row' }, h('button', { type: 'button', class: 'btn btn-small', id: 'bfmThemeNew', title: 'Un motif de 3 à 5 notes, réglé d’après l’émotion du premier passage', onclick: () => themeEdit((x) => (x.motif = FM().motifFor(firstEmo))) }, 'Inventer un thème')),
      ];
    }
    const p = f.motif;
    const set = (k, v) => themeEdit((x) => Object.assign(x.motif, { [k]: k === 'n' ? +v : v, ...(k !== 'pick' && k !== 'ph' ? { pick: 0 } : {}) }));
    const chips = (id, label, table, cur, k) =>
      h('div', { class: 'bfm-row' }, h('span', { class: 'bh-lbl' }, label), h('span', { class: 'bfm-chips', id, role: 'radiogroup', 'aria-label': label }, ...Object.entries(table).map(([v, o]) =>
        h('button', { type: 'button', class: 'chip' + (v === cur ? ' active' : ''), role: 'radio', 'aria-checked': String(v === cur), 'data-v': v, title: o.why || '', onclick: () => set(k, v) }, o.label))));
    const M = FM().genMotif(p, key);
    const props = FM().proposals(p, key);
    const s0 = tm.sections[0];
    const spec0 = filmSpec().sections[s0.id];
    const k0 = FM().parseKey(spec0.key || f.key);
    const chords0 = (b) => FM().chordAt(spec0.grid, k0, b % s0.bars);
    const tr = FM().TRANSFORMS[FT.tr] || FM().TRANSFORMS.id;
    const trNs = tr.f(M, key);
    const trBeats = Math.max(4, Math.ceil(Math.max(...trNs.map((n) => n.t + n.d)) / 4) * 4);
    const ph = FM().phrase(M, p.ph, key, chords0, 8);
    const eff = filmSpec();
    const leitRows = tm.sections.map((s) => {
      const cur = FM().treatOf(f, s);
      const ev = (eff.sections[s.id].theme || []).map((e) => ({ t: e.step / 4, d: e.len / 4, m: e.notes[0] }));
      const spS = eff.sections[s.id];
      const kS = FM().parseKey(spS.key || f.key);
      return h(
        'tr',
        { 'data-sec': s.id },
        h('td', { class: 'bfm-emotd', style: `--c:${s.color}` }, h('i', { class: 'bfm-dot', 'aria-hidden': 'true' }), `${s.name}`, h('small', {}, s.bars > 1 ? ` m. ${s.startBar + 1}–${s.startBar + s.bars}` : ` m. ${s.startBar + 1}`)),
        h('td', {}, h('select', { class: 'bfm-treat', 'aria-label': `Le thème dans « ${s.name} »`, onchange: (e) => themeEdit((x) => (x.leit = { ...(x.leit || {}), [s.id]: e.target.value })) },
          ...Object.entries(FM().TREATMENTS).map(([v, o]) => h('option', { value: v, selected: v === cur, title: o.why }, o.label + (v === FM().EMO_TREAT[s.emo] ? ' (émotion)' : ''))))),
        h('td', { class: 'bfm-rollcell' }, themeRoll(ev, s.bars * 4, 'bfm-roll wide')),
        h('td', {}, ev.length ? h('button', { type: 'button', class: 'btn btn-small btn-icon', title: 'Écouter le thème dans ce passage, avec ses accords', 'aria-label': `Écouter « ${s.name} »`, onclick: () => playTheme(ev, (b) => FM().chordAt(spS.grid, kS, b)) }, '▶') : null)
      );
    });
    return [
      head,
      h('div', { class: 'bfm-theme' },
        h('div', { class: 'bfm-tcol' },
          h('div', { class: 'bfm-sub' }, '1 · Le motif (3 à 5 notes)'),
          chips('bfmCont', 'Contour', FM().CONT, p.cont, 'cont'),
          chips('bfmIntv', 'Intervalle-clé', FM().INTV, p.intv, 'intv'),
          chips('bfmRhy', 'Rythme', FM().RHY, p.rhy, 'rhy'),
          chips('bfmN', 'Notes', { 3: { label: '3' }, 4: { label: '4' }, 5: { label: '5' } }, String(p.n), 'n'),
          h('p', { class: 'bfm-why' }, `${FM().CONT[p.cont].label} (${FM().CONT[p.cont].why}), ${FM().INTV[p.intv].label.toLowerCase()} (${FM().INTV[p.intv].why}), rythme ${FM().RHY[p.rhy].why}.`),
          h('div', { class: 'bfm-row' },
            h('button', { type: 'button', class: 'btn btn-small', title: 'Les réglages proposés pour l’émotion du premier passage', onclick: () => themeEdit((x) => (x.motif = { ...FM().motifFor(firstEmo), ph: x.motif.ph })) }, '↺ Selon l’émotion'),
            h('button', { type: 'button', class: 'btn btn-small', id: 'bfmThemeOff', title: 'Revenir à la mélodie écrite par l’assistant (ou au thème du modèle)', onclick: () => themeEdit((x) => (delete x.motif, delete x.leit)) }, 'Retirer le thème'))
        ),
        h('div', { class: 'bfm-tcol' },
          h('div', { class: 'bfm-sub' }, '3 propositions'),
          ...props.map((pm, i) => h(
            'div',
            { class: 'bfm-prop' + (i === (p.pick || 0) ? ' on' : ''), 'data-pick': i },
            h('button', { type: 'button', class: 'btn btn-small btn-icon', 'aria-label': `Écouter la proposition ${i + 1}`, onclick: () => playTheme(pm) }, '▶'),
            themeRoll(pm, 4),
            h('span', { class: 'bfm-notes' }, pm.map((n) => noteName(n.m)).join(' – ')),
            h('button', { type: 'button', class: 'btn btn-small' + (i === (p.pick || 0) ? ' btn-accent' : ''), 'aria-pressed': String(i === (p.pick || 0)), onclick: () => set('pick', i) }, i === (p.pick || 0) ? 'Choisi' : 'Choisir')
          ))
        )
      ),
      h('div', { class: 'bfm-theme' },
        h('div', { class: 'bfm-tcol' },
          h('div', { class: 'bfm-sub' }, '2 · Le transformer (un seul changement à la fois)'),
          h('span', { class: 'bfm-chips', id: 'bfmTr' }, ...Object.entries(FM().TRANSFORMS).map(([v, o]) =>
            h('button', { type: 'button', class: 'chip' + (v === FT.tr ? ' active' : ''), 'aria-pressed': String(v === FT.tr), title: o.why, onclick: () => ((FT.tr = v), renderSong(), playTheme(tr === o ? trNs : o.f(M, key))) }, o.label))),
          themeRoll(trNs, trBeats, 'bfm-roll wide'),
          h('p', { class: 'bfm-why' }, tr.why)
        ),
        h('div', { class: 'bfm-tcol' },
          h('div', { class: 'bfm-sub' }, '3 · La phrase (8 mesures sur les accords)'),
          chips('bfmPh', 'Structure', FM().PHRASES, p.ph || 'qr', 'ph'),
          themeRoll(ph, 32, 'bfm-roll wide'),
          h('p', { class: 'bfm-why' }, (FM().PHRASES[p.ph] || FM().PHRASES.qr).why + ' Elle énonce le thème dans les passages « Énoncé ».'),
          h('div', { class: 'bfm-row' }, h('button', { type: 'button', class: 'btn btn-small', onclick: () => playTheme(ph, chords0) }, '▶ La phrase avec les accords'))
        )
      ),
      h('div', { class: 'bfm-sub' }, '4 · Le thème dans chaque passage (leitmotiv)'),
      h('table', { class: 'bfm-leit' }, h('tbody', {}, ...leitRows)),
      h('p', { class: 'bfm-why' }, 'Le motif revient dans chaque scène, transformé selon l’émotion du passage (ou ton choix). « Générer et écouter » joue le tout avec l’orchestre.'),
    ];
  }

  /* ---------- 05 Orchestre (musique de film) : l'effectif par couleur, qui porte le thème, les percussions sur les repères ---------- */
  const PERC_FR = { lt: 'timbale', mt: 'roulement de timbale', bd: 'grosse caisse', sd: 'caisse claire', cr: 'cymbale', oh: 'cymbale en crescendo', ht: 'cymbales frappées', rd: 'triangle', misc: 'tam-tam' };
  /** Résumé des percussions d'un passage : « impact : grosse caisse, cymbale, timbale · timbale sur les temps forts ». */
  function percText(hits) {
    if (!hits) return '';
    const at0 = Object.entries(hits).filter(([, l]) => l.some(([st]) => st === 0)).map(([k]) => PERC_FR[k]);
    const out = [];
    if (hits.bd.some(([st]) => st === 0)) out.push('impact : ' + at0.join(', '));
    else if (at0.length) out.push(at0.join(', ') + ' à l’entrée');
    if (hits.mt.length) out.push('roulement avant la synchro');
    if (hits.oh && hits.oh.length) out.push('cymbale qui culmine sur la synchro');
    if (hits.bd.some(([st]) => st % 16 === 6)) out.push('coups 3+3+2');
    const sd = hits.sd || [];
    if (sd.length > 12) out.push('roulement de caisse claire');
    else if (sd.length) out.push('l’horloge à la caisse claire');
    const lt = hits.lt.filter(([st]) => st > 0);
    if (lt.length) out.push(lt.some(([st]) => st % 16 === 3) ? 'battement de cœur à la timbale' : 'timbale sur les temps forts');
    return out.join(' · ') || '—';
  }
  function filmOrchBlock(tm) {
    const mu = musicians().find((m) => m.orch);
    const head = h('div', { class: 'bfm-h' }, h('b', {}, '05'), ' Orchestre');
    if (!mu) return [head, h('p', { class: 'bfm-why' }, 'Pas d’orchestre dans le groupe : ajoute-le à l’étape Instruments.')];
    const ms = musState()[mu.id];
    const cur = ensOf(ms);
    const pick = (id) => {
      ms.ens = id;
      renderSong();
      refresh();
    };
    const res = S.wiz ? wizSong().res : null;
    const sp = spec();
    const percMu = musicians().find((m) => m.kits && m.role === 'perc' && kitOf(musState()[m.id]) === 'orchperc');
    const LV = { light: 'Léger', mid: 'Moyen', full: 'Tout l’effectif' };
    const rows = tm.sections.map((s) => {
      const sc = res && res.scenes.find((x) => x.sec === s.id);
      const o = sc && sc.orch && sc.orch[mu.id];
      const carriers = o ? Object.entries(o.lines).filter(([, L]) => L.role === 'melody').map(([id]) => SS.orchestra.PART[id].label) : [];
      const sec = sp.sections[s.id] || {};
      const leadMu = musicians().find((m) => m.role === 'lead');
      const theme = ((sec.theme && sec.theme.length) || sec.lead) && leadMu ? [leadMu.label || 'Thème', ...carriers] : carriers;
      return h(
        'tr',
        { 'data-sec': s.id },
        h('td', { class: 'bfm-emotd', style: `--c:${s.color}` }, h('i', { class: 'bfm-dot', 'aria-hidden': 'true' }), s.name),
        h('td', {}, (o ? LV[o.level] : LV[SS.orchestra.levelOf(FM().energyOf(s.ene))]) + (sec.dyn ? ` · ${sec.dyn}` : '') + (sec.ramps && sec.ramps.some((r) => r.to > r.from) ? ' crescendo' : '') + (sec.motor ? ' · ostinato 3+3+2' : '') + (sec.stabs ? ' · accents cuivres' : '')),
        h('td', {}, theme.length ? theme.join(' + ') : 'personne (le thème se tait)'),
        h('td', { class: 'bfm-perc' }, percMu ? percText(sec.hits) : '—')
      );
    });
    return [
      head,
      h('div', { class: 'bfm-row' }, h('span', { class: 'bh-lbl' }, 'Couleur'), h('span', { class: 'bfm-chips', id: 'bfmEns', role: 'radiogroup', 'aria-label': 'Effectif de l’orchestre' },
        ...SS.orchestra.ENSEMBLES.filter((e) => e.film || e.id === 'chamber').map((e) =>
          h('button', { type: 'button', class: 'chip' + (e.id === cur.id ? ' active' : ''), role: 'radio', 'aria-checked': String(e.id === cur.id), 'data-ens': e.id, title: e.parts.map((id) => SS.orchestra.PART[id].label).join(', '), onclick: () => pick(e.id) }, e.id === 'chamber' ? 'Étude' : e.label)))),
      h('p', { class: 'bfm-why' }, `${cur.text} Pupitres : ${cur.parts.map((id) => SS.orchestra.PART[id].label.toLowerCase()).join(', ')}. La densité suit l’énergie de chaque passage ; les cuivres (sauf le cor) attendent les scènes fortes.`),
      h('table', { class: 'bfm-orch' },
        h('thead', {}, h('tr', {}, ...['Passage', 'Densité', 'Le thème', 'Percussions d’orchestre'].map((t) => h('th', {}, t)))),
        h('tbody', {}, ...rows)),
      h('p', { class: 'bfm-why' }, 'L’étape Orchestration règle chaque scène en détail (densité, pupitres coupés) ; l’étape Instruments change les sons.'),
    ];
  }

  /* ---------- Écoutes de contrôle (mix à l'image) ----------
   * Mono et faible volume : elles ne changent que ce qu'on entend, jamais le projet ni les exports. */
  const monitorOn = (k) => (SS.audio.monitorState ? SS.audio.monitorState()[k] : false);
  function filmMonitorBlock() {
    const mon = (k, label, title) => {
      const on = monitorOn(k);
      return h('button', { type: 'button', class: 'chip' + (on ? ' active' : ''), 'aria-pressed': String(on), 'data-mon': k, title, onclick: () => {
        SS.audio.setMonitor({ [k]: !monitorOn(k) });
        renderSong();
      } }, label);
    };
    return h('div', { class: 'bfm-row bfm-mon' }, h('span', { class: 'bh-lbl' }, 'Écoutes de contrôle'),
      mon('mono', 'Mono', 'La sortie mélange gauche et droite : on vérifie que rien ne disparaît (télévision, téléphone)'),
      mon('low', 'Faible volume', '−20 dB : ce qu’on entend encore sous les dialogues'),
      h('span', { class: 'bfm-why' }, 'Coche « Dialogue » sur les passages où l’on parle : la musique s’efface sous les mots.'));
  }

  /* Harmonie de chaque passage (scène libre) : une technique de film, choisie d'après l'émotion, la tension et la place
   * du passage (✓ = choix automatique), que l'on change d'un clic. Les modèles gardent leurs accords écrits. */
  function filmHarmBlock(f, tm, tpl) {
    const head = h('div', { class: 'bfm-h' }, 'Harmonie de chaque passage');
    const sp = spec();
    const key = parseKeyStr(f.key || 'D minor');
    const names = (sec) => (sec && sec.grid ? sec.grid.map((g) => SS.harmony.gridChord(sec.key ? parseKeyStr(sec.key) : key, g.degree, g.type, g.acc || 0, g.bass || 0).name) : []);
    const rows = tm.sections.map((s, i) => {
      const last = i === tm.sections.length - 1;
      // un passage aux accords écrits (repris d'un modèle) : « Accords du modèle » est le choix par défaut
      const written = !!(s.cue.grid && s.cue.gridBars === s.bars);
      const auto = written ? 'written' : FM().autoHarm(s, last, key.mode);
      const cur = s.cue.harm && FM().HARM[s.cue.harm] ? s.cue.harm : auto;
      const opts = written ? [{ k: 'written', label: 'Accords du modèle', rule: 'les accords écrits pour ce passage', effect: 'tels que dans le modèle' }, ...FM().HARMONY] : FM().HARMONY;
      const sec = sp && sp.sections[s.id];
      const T = FM().HARM[cur] || (written && cur === 'written' ? opts[0] : null);
      const res = S.wiz ? wizSong().res : null;
      const sc = res && res.scenes.find((x) => x.sec === s.id);
      return h(
        'tr',
        { 'data-sec': s.id },
        h('td', { class: 'bfm-emotd', style: `--c:${s.color}` }, h('i', { class: 'bfm-dot', 'aria-hidden': 'true' }), s.name, !tpl && T ? h('span', { class: 'bfm-why' }, `${T.label} : ${T.rule} (${T.effect}).`) : null),
        h('td', {}, tpl
          ? null
          : h('span', { class: 'bfm-chips bfm-harm', role: 'radiogroup', 'aria-label': `Harmonie du passage ${s.name}` }, ...opts.map((x) =>
              h('button', { type: 'button', class: 'chip' + (x.k === cur ? ' active' : '') + (x.k === auto ? ' auto' : ''), role: 'radio', 'aria-checked': String(x.k === cur), 'data-harm': x.k, title: `${x.rule} : ${x.effect}${x.k === auto ? ' (choix automatique)' : ''}`, onclick: () => filmEdit((y) => (y.cues[i].harm = x.k === auto ? undefined : x.k)) }, x.label + (x.k === auto ? ' ✓' : ''))))),
        h('td', { class: 'bfm-chords' }, names(sec).join(' · ')),
        h('td', {}, sc ? h('button', { type: 'button', class: 'btn btn-small btn-icon', title: 'Écouter ce passage en boucle', 'aria-label': `Écouter ${s.name}`, onclick: () => listenScene(sc.id) }, L.mode === 'scene' && L.scene === sc.id ? '■' : '▶') : null)
      );
    });
    return [
      head,
      h('p', { class: 'bfm-why' }, tpl ? 'Les accords du modèle sont écrits pour ses repères. « Modifier les repères » ouvre ta scène, où chaque passage reçoit une technique de film.' : 'Une technique de film par passage, choisie d’après l’émotion, la tension et sa place dans la scène (✓). Clique pour en changer.'),
      h('table', { class: 'bfm-harmt' }, h('tbody', {}, ...rows)),
    ];
  }

  /**
   * Pas de texte explicatif à l'écran : chaque explication (.bfm-why) devient un « ? » qui ouvre une bulle d'aide
   * (js/help.js). Un paragraphe sous un titre de bloc rejoint le « ? » de ce titre ; une explication dans une ligne
   * est remplacée par son « ? » sur place.
   */
  function filmHelpTips(box) {
    const help = new Map();
    box.querySelectorAll('.bfm-why').forEach((el) => {
      const text = el.textContent.trim();
      if (!text) return el.remove();
      // un paragraphe sous un titre de bloc (.bfm-h) ou de sous-partie (.bfm-sub) rejoint le « ? » de ce titre
      let head = null;
      if (el.tagName === 'P') {
        const cls = el.parentElement === box ? 'bfm-h' : 'bfm-sub';
        for (let x = el.previousElementSibling; x; x = x.previousElementSibling) if (x.classList.contains(cls)) { head = x; break; }
      }
      if (head) {
        help.set(head, [...(help.get(head) || []), text]);
        el.remove();
      } else el.replaceWith(SS.helpTip(text, ''));
    });
    help.forEach((texts, head) => head.append(SS.helpTip(texts.join(' '), head.textContent.replace(/^\d+\s*(·\s*)?/, '').trim())));
  }

  function renderFilm() {
    const f = filmOf();
    const tpl = filmTpl();
    const tm = FM().timing(f);
    const key = SS.harmony.label(parseKeyStr(f.key || 'D minor'));
    const sync = tm.marks.find((m) => m.sync);
    const rows = tm.marks.map((m, i) => {
      const set = (k) => (v) => filmEdit((x) => (x.cues[i][k] = v));
      const drift = Math.abs(m.drift) >= 0.05 ? ` (${m.drift > 0 ? '+' : '−'}${Math.abs(m.drift).toFixed(2).replace('.', ',')} s)` : '';
      return h(
        'tr',
        { class: m.sync ? 'sync' : '' },
        h('td', {}, i === 0 ? h('span', { class: 'bfm-t' }, FM().fmt(m.t)) : h('input', { type: 'number', class: 'bfm-time', min: tm.start, max: tm.end, step: 0.1, value: m.t, disabled: tpl, 'aria-label': `Temps du repère ${i + 1} (secondes)`, onchange: (e) => set('t')(Math.max(tm.start, Math.min(tm.end - 0.1, +e.target.value || 0))) })),
        h('td', { class: 'bfm-emotd', style: `--c:${emoC(m.emo)}` }, h('i', { class: 'bfm-dot', 'aria-hidden': 'true' }), h('select', { class: 'bfm-emo', disabled: tpl, 'aria-label': `Émotion du repère ${i + 1}`, onchange: (e) => set('emo')(e.target.value) }, ...FM().EMOS.map((x) => h('option', { value: x.k, selected: x.k === FM().emoOf(m.emo).k }, x.label)))),
        h('td', {}, h('input', { type: 'text', class: 'bfm-name', value: m.name || '', disabled: tpl, maxlength: 40, 'aria-label': `Nom du passage ${i + 1}`, onchange: (e) => set('name')(e.target.value.trim()) })),
        h('td', {}, lvlSel(tm.sections[i].ten, `Tension du passage ${i + 1}`, set('ten'))),
        h('td', {}, lvlSel(tm.sections[i].ene, `Énergie du passage ${i + 1}`, set('ene'))),
        h('td', {}, h('input', {
          type: 'number', class: 'bfm-bpm' + (m.own ? ' own' : ''), min: FM().TEMPO_MIN, max: FM().TEMPO_MAX, step: 1, value: m.own ? m.bpm : '', placeholder: String(tm.bpm), disabled: tpl,
          title: 'Tempo propre au passage (vide : celui de la scène)', 'aria-label': `Tempo du passage ${i + 1}`,
          onchange: (e) => filmEdit((x) => {
            const v = Math.round(+e.target.value);
            if (v >= FM().TEMPO_MIN && v <= FM().TEMPO_MAX && v !== tm.bpm) x.cues[i].bpm = v;
            else delete x.cues[i].bpm;
          }),
        })),
        h('td', { class: 'bfm-c' }, h('input', { type: 'checkbox', class: 'bfm-hold', checked: !!m.hold, disabled: tpl, title: 'Point d’orgue : la dernière mesure du passage tient l’accord, la musique suspend son souffle (la synchro reste calée)', 'aria-label': `Point d’orgue à la fin du passage ${i + 1}`, onchange: (e) => set('hold')(e.target.checked) })),
        h('td', { class: 'bfm-c' }, h('input', { type: 'checkbox', class: 'bfm-dlg', checked: !!m.dlg, disabled: tpl, title: 'On parle dans ce passage : la musique s’efface sous les mots (un cran d’énergie en moins, sans harpe ni percussions, piano tenu)', 'aria-label': `Dialogue dans le passage ${i + 1}`, onchange: (e) => set('dlg')(e.target.checked) })),
        h('td', { class: 'bfm-c' }, h('input', { type: 'radio', name: 'bfmSync', checked: !!m.sync, disabled: tpl || i === 0, 'aria-label': `Synchro forte sur le repère ${i + 1}`, onchange: () => filmEdit((x) => x.cues.forEach((c, j) => (c.sync = j === i))) })),
        h('td', { class: 'bfm-bar' }, `m. ${m.bar + 1}${drift}`),
        h('td', {}, tpl || tm.marks.length <= 1 ? null : h('button', { type: 'button', class: 'btn btn-small btn-icon', title: 'Retirer ce repère', 'aria-label': `Retirer le repère ${i + 1}`, onclick: () => filmEdit((x) => x.cues.splice(i, 1)) }, '✕'))
      );
    });
    const addCue = () =>
      filmEdit((x) => {
        const last = tm.marks[tm.marks.length - 1];
        const t = Math.min(tm.end - 1, Math.round((last.t + (tm.end - last.t) / 2) * 10) / 10);
        if (t > last.t) x.cues.push({ t, emo: 'suspense', name: '', ten: 3, ene: 3 });
      });
    const head = (n, t) => h('div', { class: 'bfm-h' }, h('b', {}, n), ' ', t);
    const syncLine = sync
      ? h('p', { class: 'bfm-why' }, `Entre l’entrée (${FM().fmt(tm.start)}) et la synchro forte (${FM().fmt(sync.t)}) : ${String(+(sync.t - tm.start).toFixed(1)).replace('.', ',')} s. BPM = 60 × noires ÷ secondes = 60 × (${sync.bar} mesures × ${tm.beats}) ÷ ${String(+(sync.t - tm.start).toFixed(1)).replace('.', ',')} = `, h('b', {}, `${(FM().tempoOf(sync.bar, sync.t - tm.start, tm.beats)).toFixed(1).replace('.', ',').replace(',0', '')} BPM`), '.')
      : h('p', { class: 'bfm-why' }, `Pas de synchro forte : le tempo moyen des émotions (${Math.round(tm.target)} BPM). Marque un repère « synchro » pour caler la musique sur l’image.`);
    const opts = !tpl && tm.options.length
      ? h('div', { class: 'bfm-opts', role: 'radiogroup', 'aria-label': 'Tempo calé' }, ...tm.options.map((o) =>
          h('button', { type: 'button', class: 'chip' + (o.bpm === tm.bpm ? ' active' : ''), role: 'radio', 'aria-checked': String(o.bpm === tm.bpm), 'data-bpm': o.bpm, title: Math.abs(o.drift) < 0.005 ? 'La synchro tombe pile' : `La synchro tombe ${Math.abs(o.drift * 1000).toFixed(0)} ms ${o.drift > 0 ? 'après' : 'avant'} l’image`, onclick: () => filmEdit((x) => (x.bpm = o.bpm)) }, `${o.bars} mesures · ${o.bpm} BPM`)))
      : null;
    const kids = [
      h('div', { class: 'bs-kind' }, tpl ? 'Modèle de musique de film' : 'Ta scène'),
      h('div', { class: 'bs-title' }, h('b', {}, f.title || preset().song),
        // mode tutoriel (js/tutorial.js) : un coach à droite apprend à composer une musique de film
        SS.tutorial ? h('button', { type: 'button', class: 'btn btn-small bfm-tuto', id: 'bfmTuto', 'aria-pressed': String(SS.tutorial.isOn()), title: 'Apprendre à composer une musique de film, pas à pas', onclick: () => SS.tutorial.toggle() }, '🎓 Tutoriel') : null),
      h('div', { class: 'bs-artist' }, `${key} · ${tm.bpm} BPM · ${tm.bars} mesures · ${FM().fmt(tm.seconds)}`),
      h('div', { class: 'bs-desc' }, f.story || preset().desc),
      head('01', 'Scène et repères'),
      filmStrip(tm),
      h('div', { class: 'bfm-io' },
        h('label', {}, 'Entrée ', h('input', { type: 'number', id: 'bfmStart', min: 0, step: 0.1, value: tm.start, disabled: tpl, onchange: (e) => filmEdit((x) => { const v = Math.max(0, +e.target.value || 0); x.start = Math.min(v, (x.end || 30) - 1); }) }), ' s'),
        h('label', {}, 'Fin ', h('input', { type: 'number', id: 'bfmEnd', min: 1, step: 0.1, value: tm.end, disabled: tpl, onchange: (e) => filmEdit((x) => (x.end = Math.max((x.start || 0) + 1, +e.target.value || 30))) }), ' s'),
        tpl
          ? h('button', { type: 'button', class: 'btn btn-small', id: 'bfmUnlock', title: 'Copie les repères du modèle dans « Ma scène », pour les déplacer et en ajouter', onclick: filmUnlock }, 'Modifier les repères')
          : h('button', { type: 'button', class: 'btn btn-small', id: 'bfmAdd', disabled: tm.marks.length >= 12, onclick: addCue }, '+ Repère')
      ),
      filmMonitorBlock(),
      h('table', { class: 'bfm-cues' },
        h('thead', {}, h('tr', {}, ...['Temps', 'Émotion', 'Passage', 'Tension', 'Énergie', 'Tempo', 'Tenue', 'Dialogue', 'Synchro', 'Mesure', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, ...rows)
      ),
      head('02', 'Tempo calé'),
      syncLine,
      opts,
      head('03', 'Émotions et courbes'),
      filmCurves(tm),
      h('p', { class: 'bfm-legend' }, h('i', { style: `background:${ENE_C}` }), ' Énergie sonore ', h('i', { class: 'dash', style: `color:${TEN_C}` }), ' Tension'),
      h('p', { class: 'bfm-why' }, 'La bande de couleur : l’émotion de chaque passage, qui devient une scène ; l’énergie règle la densité de l’orchestre.'),
      h('p', { class: 'bfm-palette' }, ...FM().EMOS.map((x) => h('span', { style: `--c:${x.color}` }, h('i', { 'aria-hidden': 'true' }), x.label))),
      ...filmHarmBlock(f, tm, tpl),
      ...filmThemeBlock(f, tm),
      ...filmOrchBlock(tm)
    ];
    $('#bandSong').replaceChildren(...kids.filter(Boolean));
    filmHelpTips($('#bandSong'));
  }

  /* ---------- Porte « Créer » ou « Reprendre » ---------- */
  function renderMode() {
    const cv = cover();
    document.querySelectorAll('#bandMode [data-mode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === S.mode)));
    el.classList.toggle('cover', cv);
    $('#bandPresetsLabel').textContent = cv ? 'Le groupe joue à la façon de…' : 'Type de chanson';
    const gs = $('.band-main > .band-step b');
    if (gs) gs.textContent = cv ? '4' : '3';
    $('#bandSong').hidden = cv;
    $('#bandCover').hidden = !cv;
    if (cv) renderCover();
  }
  function setMode(m) {
    if (S.mode === m) return;
    S.mode = m;
    if (m === 'cover' && !S.cover) S.cover = COVER_DEFAULT();
    coverChanged();
    // les modèles n'existent qu'en « Créer » : leurs cartes disparaissent (ou reviennent) avec la porte
    renderStyles();
    renderPresets();
    if (!cover()) renderSong();
    dropListen();
    renderMode();
    refresh();
    renderWiz();
  }

  /** Formulaire de la reprise : titre, tempo, tonalité, une ligne par partie, ordre des parties. */
  function renderCover() {
    const c = S.cover;
    const edit = (fn, full = false) => (e) => {
      fn(e.target.value);
      coverChanged();
      if (full) renderCover();
      else coverInfo();
      if (S.wiz) wizFoot();
    };
    const keyOpts = [h('option', { value: 'auto', selected: c.key === 'auto' }, 'Auto (1er accord)')];
    [['major', MAJOR_TONICS, 'majeur'], ['minor', MINOR_TONICS, 'mineur']].forEach(([mode, list, label]) =>
      list.forEach((t) => {
        const v = `${t} ${mode}`;
        keyOpts.push(h('option', { value: v, selected: c.key === v }, `${SS.harmony.french ? SS.harmony.french(t) : t} ${label}`));
      })
    );
    const rows = c.parts.map((pt, i) =>
      h(
        'div',
        { class: 'bcv-row' },
        h('input', { type: 'text', class: 'bcv-name', value: pt.name, 'aria-label': `Nom de la partie ${i + 1}`, placeholder: 'Couplet', oninput: edit((v) => (pt.name = v)) }),
        h('input', {
          type: 'text', class: 'bcv-chords', value: pt.chords, spellcheck: 'false', autocomplete: 'off',
          'aria-label': `Accords de la partie ${i + 1}`, placeholder: 'Am | F | C | G', oninput: edit((v) => (pt.chords = v)),
        }),
        h('button', {
          type: 'button', class: 'btn btn-icon bcv-del', title: 'Enlever cette partie', 'aria-label': `Enlever la partie ${i + 1}`, disabled: c.parts.length < 2,
          onclick: edit(() => c.parts.splice(i, 1), true), html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        }),
        h('div', { class: 'bcv-info', 'data-part': i })
      )
    );
    const field = (label, input, cls = '') => h('label', { class: 'bcv-field ' + cls }, h('span', {}, label), input);
    $('#bandCover').replaceChildren(
      h('div', { class: 'band-step' }, h('b', {}, '3'), ' La reprise'),
      h(
        'div',
        { class: 'bcv-top' },
        field('Titre', h('input', { type: 'text', id: 'bcvTitle', value: c.title, placeholder: 'Titre de la reprise', oninput: edit((v) => (c.title = v)) }), 'grow'),
        field('Tempo', h('input', { type: 'number', id: 'bcvTempo', min: TEMPO_MIN, max: TEMPO_MAX, value: c.tempo, onchange: edit((v) => {
          c.tempo = Math.round(Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, Number(v) || 110)));
          if (S.wiz) S.wiz.tempo = null;
        }, true) })),
        h('button', { type: 'button', class: 'btn bcv-tap', title: 'Tape en rythme (4 fois ou plus) pour trouver le tempo', onclick: tapTempo }, 'Tap'),
        field('Tonalité', h('select', { id: 'bcvKey', onchange: edit((v) => (c.key = v)) }, ...keyOpts))
      ),
      h(
        'div',
        { class: 'bcv-head' },
        h('b', {}, 'Parties et accords'),
        h('small', { class: 'dlg-hint', 'data-helpify': true }, '« | » sépare les mesures · « Am F » partage une mesure · « . » prolonge · « % » répète la mesure · Do, Ré… et C/E acceptés')
      ),
      h('div', { class: 'bcv-rows' }, ...rows),
      h(
        'div',
        { class: 'bcv-actions' },
        h('button', { type: 'button', class: 'btn btn-small', onclick: edit(() => c.parts.push({ name: '', chords: '' }), true) }, '+ Partie'),
        h('button', { type: 'button', class: 'btn btn-small', title: 'Revenir à l’exemple', onclick: edit(() => (S.cover = COVER_DEFAULT()), true) }, '↺ Exemple')
      ),
      field(
        'Ordre des parties',
        h('input', { type: 'text', id: 'bcvOrder', value: c.order, spellcheck: 'false', placeholder: 'Intro Couplet Refrain Couplet Refrain ×2 Outro (vide : chaque partie une fois)', oninput: edit((v) => (c.order = v)) }),
        'wide'
      ),
      h('p', { class: 'bcv-sum', id: 'bcvSum', 'aria-live': 'polite' })
    );
    coverInfo();
  }
  /** Sous chaque partie : ses accords lus (nom et degré) ou ses erreurs ; en bas, le résumé de la reprise. */
  function coverInfo() {
    const m = coverModel();
    const H = SS.harmony;
    m.parts.forEach((pt, i) => {
      const box = document.querySelector(`#bandCover [data-part="${i}"]`);
      if (!box) return;
      if (pt.errors.length) return box.replaceChildren(h('span', { class: 'bcv-err' }, '⚠ ' + pt.errors.join(' · ')));
      const chips = pt.spans.map((sp) => {
        let g = null;
        try {
          g = H.toGridChord(m.key, { rootPc: sp.chord.rootPc, type: coverType(sp.chord.ivs) });
          const bass = (((sp.chord.bassPc - sp.chord.rootPc) % 12) + 12) % 12;
          g = g && H.gridChord(m.key, g.degree, g.type, g.acc, bass);
        } catch (e) {
          g = null;
        }
        return h('span', { class: `bcv-chip role-${g ? g.role.id : 'color'}` }, sp.chord.sym, g ? h('small', {}, g.numeral) : null);
      });
      box.replaceChildren(
        ...chips,
        h('span', { class: 'bcv-meta' }, `${pt.bars} mesure${pt.bars > 1 ? 's' : ''} · jeu : ${(SS.bandSong.NAMES[pt.as] || pt.as || '').toLowerCase()} de « ${(preset() || {}).song} »${m.used.has(i) ? '' : ' · pas dans l’ordre'}`)
      );
    });
    const sum = $('#bcvSum');
    if (!sum) return;
    sum.classList.toggle('bad', !m.spec);
    if (!m.spec) return (sum.textContent = m.errors.length ? '⚠ ' + m.errors.join(' · ') : '⚠ Ajoute au moins une partie.');
    const t = tempo();
    const sec = Math.round((m.bars * 4 * 60) / t);
    const kn = H.french ? H.french(m.key.tonic) : m.key.tonic;
    sum.textContent = `${m.spec.form.split(' ').reduce((n, f) => n + (+f.split('*')[1] || 1), 0)} blocs · ${m.bars} mesures · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} à ${t} BPM · ${kn} ${m.key.mode === 'minor' ? 'mineur' : 'majeur'}${S.cover.key === 'auto' ? ' (déduite)' : ''}`;
  }
  /** Tap tempo : la moyenne des derniers intervalles (on recommence après 2 s sans tape) ; null tant qu'il y a moins de 3 tapes. */
  let taps = [];
  function tapBpm() {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now);
    taps = taps.slice(-8);
    if (taps.length < 3) return null;
    const avg = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
    return Math.round(Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, 60000 / avg)));
  }
  /** Tap du formulaire de la reprise. */
  function tapTempo() {
    const bpm = tapBpm();
    if (!bpm) return;
    S.cover.tempo = bpm;
    if (S.wiz) S.wiz.tempo = null;
    const inp = $('#bcvTempo');
    if (inp) inp.value = S.cover.tempo;
    coverInfo();
  }

  function stageLine(mu) {
    const ms = musState()[mu.id];
    if (mu.kits) {
      const n = ms.pieces.filter((pc) => pc.on).length;
      return `${(B().KITS[kitOf(ms)] || {}).label} · ${n} piste${n > 1 ? 's' : ''}`;
    }
    if (mu.orch) return `${ensOf(ms).label} · ${ensOf(ms).parts.length} pistes`;
    if (mu.horns) return `${hformOf(ms).label} · ${hplayersOf(ms).length} pistes`;
    if (mu.amb) return `${ambInfo(ms).icon} ${ambInfo(ms).label}`;
    if (isSmp(mu)) return `◉ ${SMU().about(ms.smp.src).nom}`;
    return B().describe(instOpts(mu)).name;
  }

  /** Scène : les musiciens du groupe, placés par rôle (fond, milieu, devant), puis la tuile « + Ajouter un musicien ». */
  function renderStage() {
    const st = musState();
    const list = musicians();
    const rows = B().STAGE_ROWS.map(() => []);
    list.forEach((mu, i) => {
      let r = B().STAGE_ROWS.findIndex((row) => row.includes(mu.role));
      if (r < 0) r = rows.length - 1;
      rows[r].push({ mu, i });
    });
    const order = (row, r) => row.slice().sort((a, b) => B().STAGE_ROWS[r].indexOf(a.mu.role) - B().STAGE_ROWS[r].indexOf(b.mu.role) || a.i - b.i);
    const full = list.length >= BG().MAX;
    const adding = !!S.addMode;
    let drag = null;
    const tile = ({ mu, i }) => {
      const ms = st[mu.id];
      const sel = S.sel === mu.id && !adding;
      const kd = kindNow(mu);
      return h(
        'button',
        {
          type: 'button',
          class: 'band-mus' + (sel ? ' sel' : '') + (S.fresh === mu.id ? ' fresh' : '') + (muLocked(mu) ? ' locked' : ''),
          style: `--c:${colorOf(mu)}`,
          'data-mu': mu.id,
          draggable: 'true',
          'aria-pressed': sel ? 'true' : 'false',
          'aria-label': `${mu.name}, ${kd ? KIND_LABEL[kd] : 'Effets'}, position ${i + 1}`,
          title: `${mu.name} · position ${i + 1} dans le groupe (glisser pour changer l’ordre)`,
          onclick: () => select(sel ? null : mu.id),
          ondragstart: (e) => {
            drag = mu.id;
            e.currentTarget.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', mu.id);
          },
          ondragend: (e) => {
            e.currentTarget.classList.remove('dragging');
            el.querySelectorAll('.band-mus.over').forEach((x) => x.classList.remove('over'));
          },
          ondragover: (e) => {
            e.preventDefault();
            e.currentTarget.classList.add('over');
          },
          ondragleave: (e) => e.currentTarget.classList.remove('over'),
          ondrop: (e) => {
            e.preventDefault();
            moveMember(drag || e.dataTransfer.getData('text/plain'), mu.id);
          },
        },
        h('span', { class: 'bm-ord', 'aria-hidden': 'true' }, String(i + 1)),
        h('span', { class: 'bm-avatar', html: icon(mu.role) }),
        h('span', { class: 'bm-role' }, mu.name),
        h('span', { class: 'bm-inst' }, muLocked(mu) ? `🔒 ${gridTracksOf(app.project(), mu).length > 1 ? 'tes pistes' : 'ta piste'}, telle${gridTracksOf(app.project(), mu).length > 1 ? 's' : ''} quelle${gridTracksOf(app.project(), mu).length > 1 ? 's' : ''}` : stageLine(mu)),
        mu.kits && !muLocked(mu) ? h('span', { class: 'bm-badge' }, String(ms.pieces.filter((pc) => pc.on).length)) : null,
        muLocked(mu) ? h('span', { class: 'bm-lock', 'aria-label': 'verrouillé' }, '🔒') : null
      );
    };
    const left = BG().MAX - list.length;
    const ghost = adding && S.add ? { type: S.add.type, color: KIND_COLOR[S.add.type], name: S.add.name } : null;
    const addTile = adding
      ? h(
          'div',
          { class: 'band-mus pending', id: 'bgGhost', style: `--c:${ghost ? ghost.color : 'var(--accent)'}` },
          h('span', { class: 'bm-avatar', html: ghost ? `<svg viewBox="0 0 30 30">${KIND_ICON[ghost.type]}</svg>` : '<span class="bg-q">?</span>' }),
          h('span', { class: 'bm-role' }, ghost ? ghost.name : 'Nouveau musicien'),
          h('span', { class: 'bm-inst' }, ghost ? 'en cours d’ajout…' : 'choisis un type')
        )
      : h(
          'button',
          { type: 'button', class: 'band-mus band-add', id: 'bgAdd', disabled: full ? true : null, title: full ? '10 musiciens au maximum' : 'Ajouter un musicien au groupe', onclick: startAdd },
          h('span', { class: 'bm-avatar bm-plus', 'aria-hidden': 'true' }, '+'),
          h('span', { class: 'bm-role' }, 'Ajouter un musicien'),
          h('span', { class: 'bm-inst' }, full ? '10 musiciens au maximum' : `${left} place${left > 1 ? 's' : ''} restante${left > 1 ? 's' : ''}`)
        );
    $('#bandStage').replaceChildren(
      h('div', { class: 'stage-back', 'aria-hidden': 'true' }),
      ...rows.map((row, r) => (row.length ? h('div', { class: 'stage-row stage-row-' + r }, ...order(row, r).map(tile)) : null)).filter(Boolean),
      h('div', { class: 'stage-row stage-row-add' }, addTile)
    );
    S.fresh = null;
  }

  /**
   * Étape 2, panneau de droite, sous le titre : le type de l'instrument du musicien (liste « Type »). Un kit de batterie ne joue
   * que Drums (liste désactivée, avec une explication). Un musicien à plusieurs instruments a une liste par instrument.
   */
  function kindSelect(mu) {
    const list = S.wiz && preset() ? insSteps().filter((T) => T.musician === mu.id) : [];
    if (!list.length) return null;
    return h(
      'div',
      { class: 'bpn-kind', id: 'bpnKind' },
      ...list.map((T) =>
        h(
          'div',
          { class: 'bpn-krow', style: `--c:${KIND_COLOR[T.kind]}`, 'data-ins': T.id },
          h('i', { class: 'bw-dot' }),
          h('label', { for: 'bpnKindSel-' + T.id.replace(/\W/g, '_') }, list.length > 1 ? `Type · ${T.name}` : 'Type'),
          h(
            'select',
            { id: 'bpnKindSel-' + T.id.replace(/\W/g, '_'), class: 'bpn-ksel', 'data-ins': T.id, disabled: T.kit ? true : null, 'aria-label': `Type de ${T.name}`, onchange: (e) => changeKind(T, e.target.value, refresh) },
            ...SS.bandSong.KINDS.map((k) => h('option', { value: k, selected: k === T.kind ? true : null, disabled: T.kit && k !== 'drums' ? true : null }, KIND_LABEL[k]))
          ),
          T.kit ? h('small', { class: 'bpn-kdesc', 'data-helpify': true }, 'Un kit de batterie ne joue que des motifs de batterie.') : null
        )
      )
    );
  }

  /* ---------- Cartes de son (étape Instruments) ----------
   * Une seule carte pour un instrument, un kit ou un effectif d'orchestre : nom du son, étiquette de source, détail, ▶.
   * Les cartes se rangent en grille de deux colonnes (.bpn-grid) ; le son retenu est rappelé en grand au-dessus (.bpn-now). */
  const SRC_TAG = {
    juno: ['Juno-106', '#13c2a3'],
    syn: ['Synthé intégré', '#9b5cff'],
    gm: ['General MIDI', '#6fa8c9'],
    smp: ['Échantillons', '#e8b04a'],
    dirt: ['Dirt-Samples', '#b08a5a'],
    tdm: ['Boîte à rythmes', '#e3179c'],
    ens: ['Orchestre', '#ff8a3d'],
    cuivres: ['Section de cuivres', '#e8b23a'],
    amb: ['Génératif', '#6fe3c8'],
  };
  /** Source et détail d'un son d'instrument : { src, detail }. */
  function soundInfo(opts) {
    if (opts.type === 'synth') {
      const syn = (SS.ANALOG_SYNTHS || []).find((x) => x.id === opts.analog);
      return { src: 'juno', detail: syn ? `Synthé analogique · ${syn.year}` : 'Synthé analogique' };
    }
    const { family, inst } = SS.locateInstrument(opts.family, opts.instrument);
    const gmInfo = SS.trackMidi({ type: 'instrument', family: opts.family, instrument: opts.instrument, sfv: opts.sfv });
    if (gmInfo) return { src: 'gm', detail: `${family.label} · programme ${gmInfo.program + 1}` };
    // « Moog Bass (synthé, ladder + glide) » : le détail entre parenthèses, sans le nom de la source
    const m = /\(([^)]*)\)\s*$/.exec(inst.label || '');
    const extra = m ? m[1].split(',').map((x) => x.trim()).filter((x) => x && !/^(synthé|VCSL|Dirt-Samples|strudel)$/i.test(x)).join(', ') : '';
    const src = inst.kind === 'synth' ? 'syn' : inst.bank === 'dirt' || inst.kind === 'dirt' ? 'dirt' : 'smp';
    return { src, detail: [family.label, extra].filter(Boolean).join(' · ') };
  }
  const srcTag = (k) => h('span', { class: 'bc-src', style: `--sc:${SRC_TAG[k][1]}` }, SRC_TAG[k][0]);
  const PLAY_BTN = (label, onclick, cls = 'bc-play') => h('button', { type: 'button', class: cls, title: 'Écouter', 'aria-label': 'Écouter ' + label, html: PLAY, onclick });
  /**
   * Carte de son : { name, src, detail, active, star, onPick, onPlay, extraClass, mainAttrs }.
   * Le nom (.bc-name) est celui de describe() : les autres étapes l'affichent pareil.
   */
  function sndCard({ name, src, detail, active, star, onPick, onPlay, extraClass = '', mainAttrs = {} }) {
    return h(
      'div',
      { class: 'band-choice snd-card' + (active ? ' active' : '') + extraClass },
      h(
        'button',
        { type: 'button', class: 'bc-main', role: 'radio', 'aria-checked': active ? 'true' : 'false', onclick: onPick, ...mainAttrs },
        h('span', { class: 'bc-top' }, star ? h('span', { class: 'bc-star', title: 'Instrument phare de l’inspiration' }, '★') : null, src ? srcTag(src) : null),
        h('span', { class: 'bc-name' }, name),
        detail ? h('span', { class: 'bc-detail' }, detail) : null
      ),
      onPlay ? PLAY_BTN(name, onPlay) : null
    );
  }
  function choiceCard(opts, { active, star, onPick, extraClass = '' }) {
    const d = B().describe(opts);
    const inf = soundInfo(opts);
    return sndCard({ name: d.name, src: inf.src, detail: inf.detail, active, star, onPick, onPlay: () => preview(opts), extraClass });
  }
  /** Le son retenu, en grand : nom, source, détail et ▶. */
  function nowCard({ name, src, detail, onPlay, custom }) {
    return h(
      'div',
      { class: 'bpn-now' + (custom ? ' custom' : ''), id: 'bpnNow' },
      onPlay ? PLAY_BTN(name, onPlay, 'bc-play bpn-now-play') : null,
      h('div', { class: 'bpn-now-tx' }, h('b', {}, name), h('span', {}, src ? srcTag(src) : null, detail ? ' ' + detail : '', custom ? h('em', {}, ' · ton choix') : null))
    );
  }
  /** Bloc repliable des réglages propres au type (éléments du kit, jeu, effectif) ; son état ouvert / fermé est retenu. */
  function detBlock(key, summary, defOpen, ...kids) {
    S.detOpen = S.detOpen || {};
    const open = key in S.detOpen ? S.detOpen[key] : defOpen;
    const d = h('details', { class: 'bpn-det', open: open ? true : null }, h('summary', {}, summary), ...kids);
    d.addEventListener('toggle', () => (S.detOpen[key] = d.open));
    return d;
  }
  const exploreBtn = (label, onclick, id) =>
    h('button', { type: 'button', class: 'btn bpn-browse', id, onclick }, h('span', { html: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' }), label);

  /** Nom par défaut d'un musicien (celui du rôle ou du type) : celui qu'on retrouve en vidant le nom. */
  const baseNameOf = (mu) => (mu.added ? BG().BASE_NAME[mu.type] : (preset().musicians.find((m) => m.id === mu.id) || mu).label || roleOf(mu).label);
  const soundName = (mu, ms = musState()[mu.id]) => (mu.kits ? (B().KITS[kitOf(ms)] || {}).label || '' : mu.orch ? ensOf(ms).label : mu.horns ? hformOf(ms).label : mu.amb ? ambInfo(ms).label : isSmp(mu) ? SMU().about(ms.smp.src).nom : B().describe(instOpts(mu, ms)).name);
  const kindName = (mu) => (kindNow(mu) ? KIND_LABEL[kindNow(mu)] : 'Effets');

  /** Renommer : le musicien, sa tuile et son onglet suivent (sans refaire le panneau, pour garder la saisie). */
  function renameMu(mu, value, final) {
    if (!final && !String(value).trim()) return;
    BG().rename(group(), mu.id, value, baseNameOf(mu));
    renderStage();
    if (S.wiz) wizFoot();
  }

  function panelHead(mu, ms) {
    const ic = h('span', { class: 'bm-avatar', html: icon(mu.role) });
    const inp = h('input', {
      type: 'text', class: 'bpn-name', id: 'bpnName', value: mu.name, maxlength: '24', 'aria-label': 'Nom du musicien', spellcheck: 'false',
      oninput: () => renameMu(mu, inp.value, false),
      onblur: () => {
        renameMu(mu, inp.value, true);
        inp.value = (muById(mu.id) || mu).name;
      },
      onkeydown: (e) => e.key === 'Enter' && inp.blur(),
    });
    return h(
      'div',
      { class: 'bpn-head', style: `--c:${colorOf(mu)}` },
      ic,
      h('div', { class: 'bpn-title' }, inp, h('small', { id: 'bpnSub' }, `${kindName(mu)} · ${soundName(mu)}`)),
      h('button', { type: 'button', class: 'btn btn-icon', id: 'bpnClose', title: 'Fermer le panneau', 'aria-label': 'Fermer le panneau', html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', onclick: () => select(null) }),
      mu.note ? h('p', { class: 'bpn-note' }, mu.note) : null
    );
  }

  /** Bas du panneau d'un musicien : place dans le groupe (‹ ›), Dupliquer, Retirer du groupe (confirmation en ligne). */
  function groupActions(mu) {
    const g = group();
    const i = g.list.findIndex((r) => r.id === mu.id);
    const n = g.list.length;
    const canRm = BG().canRemove(g);
    const canDup = BG().canAdd(g) && !!kindNow(mu);
    if (S.confirmRm === mu.id) {
      return h(
        'div',
        { class: 'bg-confirm', id: 'bgConfirm', role: 'alertdialog', 'aria-label': 'Retirer du groupe' },
        h('p', {}, 'Retirer ', h('b', {}, mu.name), ' du groupe ? Ses réglages de scène seront perdus.'),
        h('div', {}, h('button', { type: 'button', class: 'btn', id: 'bgRmNo', onclick: () => ((S.confirmRm = null), refresh()) }, 'Annuler'), h('button', { type: 'button', class: 'btn bg-hot', id: 'bgRmYes', onclick: () => removeMember(mu.id) }, 'Retirer'))
      );
    }
    const gtr = S.wiz ? gridTracksOf(app.project(), mu) : [];
    const lk = gtr.length ? muLocked(mu) : false;
    return h(
      'div',
      { class: 'bg-edit' },
      gtr.length
        ? h(
            'div',
            { class: 'bg-lockbox' + (lk ? ' on' : '') },
            h('span', {}, lk ? `🔒 Verrouillé : ${gtr.length > 1 ? `ses ${gtr.length} pistes de la grille sont jouées telles quelles` : 'sa piste de la grille est jouée telle quelle'}, sans être réécrite${lk && locks()[gtr[0].id].key ? ' (transposée si la tonalité change)' : ''}.` : `Joue ${gtr.length > 1 ? `ses ${gtr.length} pistes` : 'sa piste'} de la grille : l’assistant réécrit les notes.`),
            h('button', { type: 'button', class: 'btn btn-small', id: 'bgLock', onclick: () => setLock(gtr.map((t) => t.id), !lk) }, lk ? 'Déverrouiller' : '🔒 Verrouiller ses notes'),
            lk && (locks()[gtr[0].id].free || []).length
              ? h('span', { class: 'bg-lockfree' }, `L’assistant joue : ${locks()[gtr[0].id].free.map((sec) => (specEff().sections[sec] ? secName(sec) : sec)).join(', ')} `, h('button', { type: 'button', class: 'btn btn-small', id: 'bgRelock', onclick: () => {
                  const l = { ...locks() };
                  gtr.forEach((t) => (l[t.id] = { ...l[t.id], free: [] }));
                  S.wiz.locks = l;
                  dropListen();
                  refresh();
                } }, 'Tout reverrouiller'))
              : null,
            lk
              ? h('label', { class: 'bg-lockkey' }, h('input', { type: 'checkbox', id: 'bgLockKey', checked: !!locks()[gtr[0].id].key, onchange: (e) => {
                  const l = { ...locks() };
                  gtr.forEach((t) => (l[t.id] = { key: e.target.checked }));
                  S.wiz.locks = l;
                  dropListen();
                } }), ' Suivre la tonalité')
              : null
          )
        : null,
      h(
        'div',
        { class: 'bg-order' },
        h('span', { id: 'bgOrder' }, `Ordre ${i + 1} / ${n}`),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bgLeft', 'aria-label': 'Déplacer avant', title: 'Déplacer avant', disabled: i === 0 ? true : null, onclick: () => moveMember(mu.id, -1) }, '‹'),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bgRight', 'aria-label': 'Déplacer après', title: 'Déplacer après', disabled: i === n - 1 ? true : null, onclick: () => moveMember(mu.id, 1) }, '›')
      ),
      h(
        'div',
        { class: 'bg-actions' },
        h('button', { type: 'button', class: 'btn', id: 'bgDup', disabled: canDup ? null : true, title: !kindNow(mu) ? 'Les effets ne se dupliquent pas' : canDup ? 'Ajoute une copie de ce musicien (même son)' : '10 musiciens au maximum', onclick: () => dupMember(mu.id) }, '⧉ Dupliquer'),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn bg-danger', id: 'bgRemove', disabled: canRm ? null : true, onclick: () => ((S.confirmRm = mu.id), refresh(), $('#bgRmNo') && $('#bgRmNo').focus()) }, 'Retirer du groupe')
      ),
      !canRm ? h('p', { class: 'dlg-hint bg-limit' }, '2 musiciens au minimum') : null,
      !BG().canAdd(g) ? h('p', { class: 'dlg-hint bg-limit' }, '10 musiciens au maximum : impossible de dupliquer.') : null
    );
  }

  /** Modules d'un musicien Ambient (étape Instruments) : le module retenu, puis les trois cartes. after(nomAvant) : un module est choisi. */
  function modCards(ms, after) {
    const cur = ambInfo(ms);
    return [
      nowCard({ name: `${cur.icon} ${cur.label}`, src: 'amb', detail: cur.sub }),
      h('div', { class: 'bpn-sec' }, 'Modules'),
      h(
        'div',
        { class: 'bpn-grid bg-mods', role: 'radiogroup', 'aria-label': 'Module du musicien Ambient' },
        ...BG().AMB_MODS.map((id) => {
          const m = SS.ambient.MODULES[id];
          return sndCard({
            name: `${m.icon} ${m.label}`,
            src: null,
            detail: m.sub,
            active: cur.id === id,
            onPick: () => {
              const prev = cur.label;
              ms.mod = id;
              after(prev);
            },
            mainAttrs: { class: 'bc-main bg-modc', 'data-mod': id, title: m.desc },
          });
        })
      ),
      detBlock('amb', 'Comment joue le musicien Ambient', false, h('p', { class: 'dlg-hint', 'data-helpify': true }, `${cur.desc} Un module par musicien : pour en entendre deux, ajoute un 2e musicien Ambient. Son étape règle sa présence scène par scène.`)),
    ];
  }
  /** Module changé dans le panneau d'un musicien du groupe : s'il portait le nom de l'ancien module, il prend celui du nouveau. */
  function ambRenamed(mu, prev) {
    const ms = musState()[mu.id];
    if (BG().stripNum(mu.name) === prev) BG().rename(group(), mu.id, BG().freeName(group().list, ambInfo(ms).label, mu.id), baseNameOf(mu));
    groupChanged();
  }
  /** Effectifs d'un orchestre (étape Instruments) : le même panneau que les autres types (effectif retenu, cartes, détails). */
  function ensCards(ms, after) {
    const cur = ensOf(ms);
    return [
      nowCard({ name: cur.label, src: 'ens', detail: `${cur.parts.length} pupitres` }),
      h('div', { class: 'bpn-sec' }, 'Effectifs'),
      h(
        'div',
        { class: 'bpn-grid bg-ens', role: 'radiogroup', 'aria-label': 'Effectif de l’orchestre' },
        ...SS.orchestra.ENSEMBLES.map((e) =>
          sndCard({
            name: e.label,
            src: null,
            detail: e.parts.map((id) => SS.orchestra.PART[id].label).join(', '),
            active: cur.id === e.id,
            onPick: () => ((ms.ens = e.id), after()),
            mainAttrs: { class: 'bc-main bg-ensc', 'data-ens': e.id, title: e.parts.map((id) => SS.orchestra.PART[id].label).join(', ') },
          })
        )
      ),
      detBlock('orch', 'Comment joue l’orchestre', false, h('p', { class: 'dlg-hint', 'data-helpify': true }, `${cur.text} Une piste par pupitre ; l’étape Orchestration répartit la mélodie, les accords et la basse de chaque scène.`)),
    ];
  }
  /** Formations d'une section de cuivres (étape Instruments) : la formation retenue, puis une carte par style (★ : celle du style). */
  function hornCards(ms, after) {
    const cur = hformOf(ms);
    const star = SS.horns.formFor(S.styleId);
    return [
      nowCard({ name: cur.label, src: 'cuivres', detail: `${hplayersOf(ms).length} musiciens` }),
      h('div', { class: 'bpn-sec' }, 'Formations'),
      h(
        'div',
        { class: 'bpn-grid bg-ens', role: 'radiogroup', 'aria-label': 'Formation de la section' },
        ...SS.horns.FORMS.map((f) =>
          sndCard({
            name: f.label + (f.id === star ? ' ★' : ''),
            src: null,
            detail: SS.horns.players(f.id).map((x) => x.label).join(', '),
            active: cur.id === f.id,
            onPick: () => ((ms.form = f.id), delete ms.add, after()),
            mainAttrs: { class: 'bc-main bg-ensc', 'data-form': f.id, title: SS.horns.players(f.id).map((x) => x.label).join(', ') },
          })
        )
      ),
      detBlock('horns', 'Comment joue la section', false, h('p', { class: 'dlg-hint', 'data-helpify': true }, 'Une piste par musicien. L’étape Cuivres choisit le jeu de la section scène par scène (le jeu du style, Unisson, Coups, Tenues) ; chaque musicien suit les accords dans son registre.')),
    ];
  }
  /** Cartes des conseillés d'un musicien (en mode GM, deux choix peuvent donner le même son : on ne garde que le premier). */
  function instCards(mu, ms, onPick) {
    const cur = instOpts(mu, ms);
    const seen = [];
    const labels = new Set();
    return pickOrder(mu)
      .map((i, k) => {
        const o = choiceAt(mu, i);
        // deux réglages différents peuvent s'afficher pareil (« Instrument · Synth Lead ») : un seul
        const d = B().describe(o);
        const label = [d.kind, d.name, d.detail].join('|');
        if (seen.some((x) => sameOpts(x, o)) || labels.has(label)) return null;
        seen.push(o);
        labels.add(label);
        return choiceCard(o, { active: !ms.custom && sameOpts(o, cur), star: k === 0, onPick: () => onPick(i) });
      })
      .filter(Boolean);
  }
  /** Le son retenu d'un instrumentiste, en grand. */
  function instNow(mu, ms) {
    const o = instOpts(mu, ms);
    const inf = soundInfo(o);
    return nowCard({ name: B().describe(o).name, src: inf.src, detail: inf.detail, onPlay: () => preview(o), custom: !!ms.custom });
  }
  function renderInstPanel(mu, ms) {
    const panel = $('#bandPanel');
    const cat = catOf(mu);
    const cards = instCards(mu, ms, (i) => {
      setPick(mu, ms, i);
      refresh();
      preview(instOpts(mu));
    });
    const catLabel = (SS.CATEGORIES.find((c) => c.id === cat) || {}).label;
    // replaceChildren écrirait « null » en texte : on retire les absents
    panel.replaceChildren(
      ...[
        panelHead(mu, ms),
        kindSelect(mu),
        instNow(mu, ms),
        h('div', { class: 'bpn-sec' }, `Conseillés${(style() || {}).label ? ' · ' + style().label : ''}`),
        h('div', { class: 'bpn-grid', role: 'radiogroup', 'aria-label': 'Sons conseillés' }, ...cards),
        exploreBtn(gm() ? 'Tous les programmes General MIDI…' : 'Tous les instruments…', () => browseInstrument(mu, ms), 'bpnAllSounds'),
        detBlock('inst', 'Jeu', false, h('p', { class: 'dlg-hint', 'data-helpify': true }, gm()
          ? `Jeu : ${catLabel}. Mode General MIDI : les sons conseillés sont remplacés par le programme GM le plus proche ; « Tous les programmes… » propose les 128 programmes.`
          : `Jeu : ${catLabel}. ★ : l’instrument phare de l’inspiration. « Tous les instruments… » donne accès à toute la bibliothèque (instruments et synthés).`)),
        groupActions(mu)
      ].filter(Boolean)
    );
  }

  /** Cartes de kit (étape Instruments) : les kits conseillés, puis (« Tous les kits… ») tous les autres. ▶ : le kick et la caisse claire. */
  function kitCards(mu, ms, onPick) {
    const all = gm() ? ['gm'] : S.allKits ? [...mu.kits, ...Object.keys(B().KITS).filter((k) => k !== 'gm' && !mu.kits.includes(k))] : mu.kits;
    return all.map((k, i) => {
      const def = B().KITS[k];
      const on = kitOf(ms) === k;
      return sndCard({
        name: def.label,
        src: kitSrc(def),
        detail: def.source ? ({ vcsl: 'Percussions acoustiques', live: 'Vraie batterie, la frappe suit la vélocité', gm: 'Les 47 sons de la norme, canal 10' }[def.source] || 'Échantillons') : `${def.year}`,
        active: on,
        star: i === 0 && !gm(),
        onPick: () => onPick(k),
        onPlay: () => kitPreview(k),
        mainAttrs: { 'data-kit': k },
      });
    });
  }
  const kitSrc = (def) => (def.source === 'gm' ? 'gm' : def.source === 'dirt' ? 'dirt' : def.source ? 'smp' : 'tdm');
  /** Écoute d'un kit : kick, caisse claire, charleston. */
  function kitPreview(k) {
    ['bd', 'sd', 'hh'].forEach((pc, i) => setTimeout(() => {
      try {
        preview(B().pieceOpts(k, pc).opts);
      } catch (e) {
        /* élément absent */
      }
    }, i * 220));
  }
  const allKitsBtn = (mu) =>
    gm()
      ? null
      : (() => {
          const b = exploreBtn(S.allKits ? 'Kits conseillés seulement' : 'Tous les kits…', () => ((S.allKits = !S.allKits), refresh()), 'bgAllKits');
          b.setAttribute('aria-pressed', String(!!S.allKits));
          return b;
        })();

  function renderKitPanel(mu, ms) {
    const panel = $('#bandPanel');
    const cards = kitCards(mu, ms, (k) => {
      ms.kit = k;
      refresh();
    });
    const rows = ms.pieces.map((pc) => {
      const info = pieceInfo(mu, pc);
      const d = B().describe(info.opts);
      return h(
        'div',
        { class: 'band-piece' + (pc.on ? ' on' : '') },
        h(
          'label',
          { class: 'bpc-check' },
          h('input', {
            type: 'checkbox',
            checked: pc.on,
            onchange: (e) => {
              pc.on = e.target.checked;
              refresh();
            },
          }),
          h('span', { class: 'bpc-name' }, info.label)
        ),
        h(
          'span',
          { class: 'bpc-src', title: info.borrowed ? 'Absent de ce kit : emprunté à une autre machine' : '' },
          d.detail,
          info.borrowed ? h('em', {}, ' (emprunté)') : null,
          info.custom ? h('em', {}, ' (ton choix)') : null
        ),
        h('button', { type: 'button', class: 'bc-play', title: 'Écouter', 'aria-label': 'Écouter ' + info.label, html: PLAY, onclick: () => preview(info.opts) }),
        info.custom
          ? h('button', { type: 'button', class: 'bpc-btn', title: 'Revenir au son du kit', onclick: () => ((pc.custom = null), refresh()) }, '↺')
          : null,
        h('button', { type: 'button', class: 'bpc-btn', title: 'Choisir un autre son', onclick: () => browsePiece(mu, ms, pc) }, 'Changer…')
      );
    });
    const n = ms.pieces.filter((pc) => pc.on).length;
    const def = B().KITS[kitOf(ms)] || { label: kitOf(ms) };
    panel.replaceChildren(
      ...[
        panelHead(mu, ms),
        kindSelect(mu),
        nowCard({ name: def.label, src: kitSrc(def), detail: `${n} élément${n > 1 ? 's' : ''}`, onPlay: () => kitPreview(kitOf(ms)) }),
        h('div', { class: 'bpn-sec' }, gm() ? 'Kit (mode General MIDI)' : `Conseillés${(style() || {}).label ? ' · ' + style().label : ''}`),
        h('div', { class: 'bpn-grid band-kits', role: 'radiogroup', 'aria-label': 'Kit' }, ...cards),
        allKitsBtn(mu),
        detBlock(
          'kit',
          `Éléments du kit — une piste par élément coché (${n})`,
          true,
          h('div', { class: 'band-pieces' }, ...rows),
          h(
            'button',
            { type: 'button', class: 'btn bpn-browse', onclick: () => addPiece(mu, ms) },
            h('span', { html: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>' }),
            'Ajouter un élément…'
          ),
          h('p', { class: 'dlg-hint', 'data-helpify': true }, gm()
            ? `Mode General MIDI : chaque élément est un son de la batterie General MIDI. « Ajouter un élément… » propose les 47 sons (bongos, congas, claves, triangles…).`
            : `Un kit n’a accès qu’aux drums et échantillons : boîtes à rythmes, Dirt-Samples, percussions acoustiques. Les éléments peuvent venir de kits différents.`)
        ),
        groupActions(mu)
      ].filter(Boolean)
    );
  }

  /* ---------- Ajouter un musicien : le type, puis le son (panneau de droite, en deux temps) ---------- */
  const TYPE_DESC = {
    drums: 'Le rythme : un kit de batterie ou de percussions, motifs et fills.',
    bass: 'La fondation grave : suit la fondamentale de chaque accord.',
    chords: 'Joue la grille en nappe, plaqué ou en stabs.',
    arp: 'Égrène les notes des accords en motif répété.',
    keys: 'Un pianiste ou un claviériste (piano, piano électrique, orgue, synthé) : accords à deux mains, rythmes, arpèges.',
    guitar: 'Une guitare : arpèges aux doigts ou au médiator, accords grattés ou étouffés, avec de vraies formes d’accord.',
    melody: 'La ligne chantante par-dessus : thème et motifs.',
    orch: 'Un effectif (cordes, cor, bois) qui se partage mélodie, accords et basse : une piste par pupitre.',
    horns: 'Une section (trompettes, trombones, saxes…) qui joue ensemble, chacun sa partie : une piste par musicien.',
    ambient: 'Un module génératif qui joue seul, sur les accords de chaque scène : Jardin, Paysage ou Fresque.',
    sampler: 'Une boucle enregistrée (bibliothèque ou tes sons), calée sur le tempo : entière, filtrée, hachée… scène par scène.',
  };
  const kindIcon = (k) => `<svg viewBox="0 0 30 30" aria-hidden="true">${KIND_ICON[k]}</svg>`;
  function startAdd() {
    if (!BG().canAdd(group())) return;
    S.addMode = 'type';
    S.add = null;
    S.sel = null;
    S.confirmRm = null;
    refresh();
  }
  function cancelAdd() {
    S.addMode = null;
    S.add = null;
    S.allKits = false;
    refresh();
  }
  /** Le musicien en cours d'ajout, sous la forme d'un musicien du groupe (son choix : S.add.ms). */
  function addMu() {
    const a = S.add;
    return resolveMu({ id: 'x0', base: null, type: a.type, name: a.name });
  }
  function renderAddType(panel) {
    const cnt = (k) => musicians().filter((m) => kindNow(m) === k).length;
    panel.style.setProperty('--c', 'var(--accent)');
    panel.replaceChildren(
      h('div', { class: 'bg-crumb' }, h('h2', {}, 'Nouveau musicien'), h('span', { class: 'bg-n' }, '1 / 2 · Type'), h('button', { type: 'button', class: 'btn btn-small', id: 'bgCancel', onclick: cancelAdd }, 'Annuler')),
      
      h(
        'div',
        { class: 'bg-tycards', role: 'group', 'aria-label': 'Type du musicien' },
        ...BG().TYPES.map((k) => {
          const c = cnt(k);
          return h(
            'button',
            {
              type: 'button', class: 'bg-tyc', 'data-type': k, style: `--tc:${KIND_COLOR[k]}`,
              onclick: () => {
                const g = group();
                S.add = { type: k, name: BG().freeName(g.list, BG().BASE_NAME[k]), custom: false };
                S.add.ms = newMs(resolveMu({ id: 'x0', base: null, type: k, name: S.add.name }));
                if (k === 'ambient') S.add.name = BG().freeName(g.list, ambInfo(S.add.ms).label); // il porte le nom de son module
                S.addMode = 'son';
                refresh();
                const i = $('#bgAddName');
                i && i.focus();
              },
            },
            h('span', { class: 'bm-avatar', html: kindIcon(k) }),
            h('b', {}, KIND_LABEL[k]),
            h('span', { class: 'bg-has' }, c ? `${c} dans le groupe` : ''),
            h('small', {}, TYPE_DESC[k] + (k === 'drums' && c ? ' Un kit de plus est possible.' : ''))
          );
        })
      )
    );
  }
  function renderAddSound(panel) {
    const a = S.add;
    const mu = addMu();
    const ms = a.ms;
    panel.style.setProperty('--c', KIND_COLOR[a.type]);
    const inp = h('input', {
      type: 'text', class: 'bpn-name', id: 'bgAddName', value: a.name, maxlength: '24', 'aria-label': 'Nom du musicien', spellcheck: 'false',
      oninput: () => {
        a.name = inp.value || a.name;
        a.custom = true;
        renderStage();
      },
      onblur: () => {
        if (!inp.value.trim()) {
          a.name = BG().freeName(group().list, BG().BASE_NAME[a.type]);
          a.custom = false;
          inp.value = a.name;
          renderStage();
        }
      },
      onkeydown: (e) => e.key === 'Enter' && $('#bgValidate').click(),
    });
    let body;
    if (mu.orch) body = ensCards(ms, refresh);
    else if (mu.horns) body = hornCards(ms, refresh);
    else if (isSmp(mu)) body = smpCards(ms, refresh);
    else if (mu.amb)
      body = modCards(ms, (prev) => {
        // tant qu'on ne l'a pas renommé, il porte le nom de son module
        if (!a.custom || a.name === prev) a.name = BG().freeName(group().list, ambInfo(ms).label);
        refresh();
      });
    else if (mu.kits) {
      const def = B().KITS[kitOf(ms)] || { label: kitOf(ms) };
      body = [
        nowCard({ name: def.label, src: kitSrc(def), detail: def.year ? String(def.year) : '', onPlay: () => kitPreview(kitOf(ms)) }),
        h('div', { class: 'bpn-sec' }, `Conseillés · ${KIND_LABEL[a.type]}`),
        h('div', { class: 'bpn-grid band-kits', role: 'radiogroup', 'aria-label': 'Kit' }, ...kitCards(mu, ms, (k) => ((ms.kit = k), refresh()))),
        allKitsBtn(mu),
        h('p', { class: 'dlg-hint', 'data-helpify': true }, 'Ses éléments (une piste chacun) se règlent ensuite dans son panneau.')
      ].filter(Boolean);
    } else {
      const cards = instCards(mu, ms, (i) => (setPick(mu, ms, i), refresh(), preview(instOpts(mu, ms))));
      body = [
        instNow(mu, ms),
        h('div', { class: 'bpn-sec' }, `Conseillés · ${KIND_LABEL[a.type]} · ${(style() || {}).label || ''}`),
        h('div', { class: 'bpn-grid bg-snds', role: 'radiogroup', 'aria-label': 'Sons conseillés' }, ...cards),
        exploreBtn('Tous les instruments…', () => browseInstrument(mu, ms), 'bgAllSounds')
      ];
    }
    panel.replaceChildren(
      h('div', { class: 'bg-crumb' }, h('button', { type: 'button', class: 'btn btn-small', id: 'bgBack', 'aria-label': 'Retour au choix du type', onclick: () => ((S.addMode = 'type'), refresh()) }, '‹ Type'), h('h2', {}, 'Nouveau musicien'), h('span', { class: 'bg-n' }, '2 / 2 · Son')),
      h('div', { class: 'bpn-head', style: `--c:${KIND_COLOR[a.type]}` }, h('span', { class: 'bm-avatar', html: kindIcon(a.type) }), h('div', { class: 'bpn-title' }, inp, h('small', {}, `${KIND_LABEL[a.type]} · ${soundName(mu, ms)}`))),
      ...body,
      h('div', { class: 'bg-actions' }, h('button', { type: 'button', class: 'btn', id: 'bgCancel', onclick: cancelAdd }, 'Annuler'), h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn btn-accent', id: 'bgValidate', style: `--c:${KIND_COLOR[a.type]}`, onclick: validateAdd }, 'Ajouter au groupe'))
    );
  }
  function validateAdd() {
    const a = S.add;
    if (!a) return;
    const ms = a.ms;
    const rec = BG().add(group(), a.type, { name: a.custom || a.type === 'ambient' ? a.name : undefined, ms }); // Ambient : le nom de son module
    if (!rec) return cancelAdd();
    S.addMode = null;
    S.add = null;
    S.allKits = false;
    S.sel = rec.id;
    S.fresh = rec.id;
    groupChanged();
  }

  function renderPanel() {
    const panel = $('#bandPanel');
    if (S.addMode) {
      panel.hidden = false;
      el.classList.add('with-panel');
      return S.addMode === 'type' || !S.add ? renderAddType(panel) : renderAddSound(panel);
    }
    panel.style.removeProperty('--c');
    const mu = S.sel ? muById(S.sel) : null;
    panel.hidden = !mu;
    el.classList.toggle('with-panel', !!mu);
    if (!mu) return;
    const ms = musState()[mu.id];
    if (mu.kits) renderKitPanel(mu, ms);
    else if (mu.orch) $('#bandPanel').replaceChildren(panelHead(mu, ms), ...ensCards(ms, () => groupChanged()), groupActions(mu));
    else if (mu.horns) $('#bandPanel').replaceChildren(panelHead(mu, ms), ...hornCards(ms, () => groupChanged()), groupActions(mu));
    else if (mu.amb) $('#bandPanel').replaceChildren(panelHead(mu, ms), ...modCards(ms, (prev) => ambRenamed(mu, prev)), groupActions(mu));
    else if (isSmp(mu)) $('#bandPanel').replaceChildren(panelHead(mu, ms), ...smpCards(ms, () => groupChanged()), groupActions(mu));
    else renderInstPanel(mu, ms);
  }

  function syncGm() {
    const b = $('#bandGm');
    if (!b) return;
    b.classList.toggle('active', gm());
    b.setAttribute('aria-pressed', gm() ? 'true' : 'false');
  }
  function setGm(on) {
    const p = app.project();
    if (!!p.gm === on) return;
    if (on) p.gm = true;
    else delete p.gm;
    app.changed && app.changed();
    SS.ui.renderAll(); // badges GM de la liste des pistes
    refresh();
  }

  function refresh() {
    syncGm();
    renderStage();
    renderPanel();
    if (S.wiz) {
      wizFoot();
      updateTransport(); // la barre du haut suit tout de suite le style, l'inspiration, le tempo et la tonalité choisis
    }
  }

  /* ---------- Actions ---------- */
  /** Choisit un style de modèles (js/band-templates.js) : sa première chanson. */
  function setTplStyle(id) {
    if (S.tplStyle === id && tplStyle()) return;
    if (S.wiz) dropListen();
    S.tplStyle = id;
    S.tplId = (TPL().find((s) => s.id === id) || { templates: [{}] }).templates[0].id;
    renderStyles();
    renderPresets();
    renderSong();
    refresh();
    if (S.wiz) renderWiz(); // « Générer et écouter » et les étapes disparaissent
  }
  function setTpl(id) {
    S.tplId = id;
    renderPresets();
    renderSong();
  }
  /**
   * Ouvre une copie du modèle choisi à la place du projet (même chemin qu'Ouvrir : nouvelle chanson dans « Mes chansons »).
   * Projet déjà commencé : on demande d'abord.
   */
  function openTemplate(confirmed) {
    const t = tpl();
    if (!t) return;
    const pr = app.project();
    if (confirmed !== true && pr.tracks.length) return showTplConfirm(t);
    const p = SS.normalizeProject(JSON.parse(JSON.stringify(t.project)));
    p.id = SS.uid();
    p.title = t.song;
    S.tplStyle = null; // à la prochaine ouverture, l'assistant repart d'un style ordinaire
    leave({ keep: false });
    app.loadSong(p, { changed: true, origin: { kind: `modèle de l'assistant « ${t.song} »` } });
    app.toast(`« ${t.song} » ouverte : ${p.tracks.length} pistes, ${p.scenes.length} scènes. Lecture pour l'écouter.`);
  }
  function showTplConfirm(t) {
    const pr = app.project();
    const notes = pr.tracks.filter((x) => app.hasNotes(x)).length;
    const box = $('#bandConfirm');
    box.replaceChildren(
      h(
        'div',
        { class: 'bcf-card', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'bcfTitle', 'aria-describedby': 'bcfText' },
        h('h3', { id: 'bcfTitle' }, 'Ouvrir le modèle ?'),
        h('p', { id: 'bcfText' }, `« ${t.song} » s'ouvre comme une nouvelle chanson, à la place du projet en cours « ${pr.title} ».`),
        notes ? h('p', { class: 'bcf-warn' }, `Le projet en cours reste dans « Mes chansons ».`) : null,
        h(
          'div',
          { class: 'bcf-actions' },
          h('button', { type: 'button', class: 'btn', id: 'bcfBack', onclick: hideConfirm }, 'Retour'),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-accent', id: 'bcfSong', onclick: () => openTemplate(true) }, 'Ouvrir le modèle')
        )
      )
    );
    box.hidden = false;
    requestAnimationFrame(() => $('#bcfSong').focus());
  }
  function setStyle(id) {
    const wasTpl = !!tplStyle();
    if (wasTpl) {
      S.tplStyle = null;
      if (S.styleId === id) {
        renderStyles();
        renderPresets();
        renderSong();
        refresh();
        if (S.wiz) renderWiz();
        return;
      }
    }
    if (S.styleId === id) return;
    S.styleId = id;
    S.presetId = style().presets[0].id;
    S.sel = null;
    resetAdd();
    S.group = null; // autre style : le groupe repart de celui du nouveau style
    dropEdits(); // les réglages par scène, la tonalité et l'arrangement étaient ceux de l'autre inspiration
    reapplyGridRead();
    renderStyles();
    renderPresets();
    renderSong();
    if (cover()) coverChanged(), coverInfo();
    refresh();
    if (S.wiz && wasTpl) renderWiz();
  }
  function setPreset(id) {
    // un morceau complet était choisi (modèle rangé dans ce style) : on revient aux départs du style
    const wasTpl = !!tplStyle();
    if (wasTpl) {
      if (S.wiz) dropListen();
      S.tplStyle = null;
      renderStyles();
    }
    S.presetId = id;
    S.sel = null;
    resetAdd();
    // instruments de la grille : le groupe se refait sur la nouvelle inspiration ; sinon (même style) le groupe de la nouvelle
    // inspiration, avec les musiciens ajoutés
    S.group = S.gridInst ? null : { ...BG().rebase(group(), preset(), true), style: S.styleId };
    rebaseAdded();
    dropEdits(true);
    reapplyGridRead();
    renderPresets();
    renderSong();
    if (cover()) coverChanged(), coverInfo();
    refresh();
    if (S.wiz && wasTpl) renderWiz();
  }
  function select(id) {
    S.sel = id;
    S.addMode = null;
    S.add = null;
    S.confirmRm = null;
    refresh();
  }
  const resetAdd = () => Object.assign(S, { addMode: null, add: null, confirmRm: null, allKits: false });
  /** Autre inspiration, même style : le choix de son d'un musicien ajouté suit ses conseillés (son retrouvé par son nom, sinon gardé tel quel). */
  function rebaseAdded() {
    group().list.forEach((r) => {
      const ms = r.ms;
      if (r.base || !ms || ms.pick === undefined) return;
      const pk = recFor(r.type).pick;
      const i = ms.tok ? pk.indexOf(ms.tok) : 0;
      if (i >= 0) ms.pick = i;
      else {
        ms.custom = ms.custom || B().choiceOpts(ms.tok, BG().CAT_OF_TYPE[r.type]);
        ms.pick = 0;
      }
    });
  }

  /** Le groupe a changé (ajout, retrait, copie, ordre) : le mix, l'écoute et les onglets suivent. */
  function groupChanged() {
    if (S.wiz) {
      if (S.wiz.mix) mixSync();
      dropListen();
    }
    refresh();
  }
  /** Retire un musicien : ses réglages (par scène, type, tranches du mix, muet / solo / volume) disparaissent avec lui. */
  function removeMember(id) {
    const g = group();
    const i = g.list.findIndex((r) => r.id === id);
    if (i < 0 || !BG().canRemove(g)) return;
    const ids = new Set([id]);
    if (S.wiz) wizCols().filter((c) => c.musician === id).forEach((c) => ids.add(c.id));
    BG().remove(g, id);
    if (S.wiz) BG().purge(S.wiz, [...ids]);
    S.confirmRm = null;
    S.sel = (g.list[Math.min(i, g.list.length - 1)] || {}).id || null;
    groupChanged();
  }
  /** Copie : même type, même son, nom libre (« Bassiste 2 »), juste après l'original. */
  function dupMember(id) {
    const g = group();
    const mu = muById(id);
    const kind = mu && kindNow(mu);
    if (!mu || !kind || !BG().canAdd(g)) return;
    const src = musState()[id];
    let ms;
    if (mu.kits || mu.orch || mu.horns || mu.amb || isSmp(mu)) ms = { ...BG().clone(src), on: true };
    else {
      const rc = recFor(kind);
      const tok = picksOf(mu)[effPick(mu, src)];
      const i = rc.pick.indexOf(tok);
      ms = { on: true, pick: Math.max(0, i), custom: src.custom ? BG().clone(src.custom) : i < 0 ? B().choiceOpts(tok, catOf(mu)) : null, tok: i < 0 ? rc.pick[0] : tok, picked: true };
    }
    const rec = BG().insertAfter(g, id, { id: BG().newId(g), base: null, name: BG().copyName(g, mu.name), custom: true, type: kind, ms });
    S.sel = rec.id;
    S.fresh = rec.id;
    S.confirmRm = null;
    groupChanged();
  }
  /** Ordre : delta (‹ -1, › +1) ou une tuile qui en prend une autre (glisser-déposer). Les onglets suivent. */
  function moveMember(id, to) {
    const g = group();
    const ok = typeof to === 'number' ? BG().move(g, id, to) : BG().moveTo(g, id, to);
    if (!ok) return;
    S.sel = id;
    S.addMode = null;
    groupChanged();
  }

  async function browseInstrument(mu, ms) {
    const cur = instOpts(mu, ms);
    const res = await app.openTrackDialog(null, {
      state: { ...cur, name: labelOf(mu) },
      types: ['instrument', 'synth'],
      title: `Choisir l’instrument — ${labelOf(mu)}`,
      okLabel: 'Choisir',
    });
    if (!res) return;
    ms.custom = pickOpts(res);
    ms.on = true;
    refresh();
  }
  async function browsePiece(mu, ms, pc) {
    const cur = pieceInfo(mu, pc).opts;
    const res = await app.openTrackDialog(null, {
      state: { ...cur, name: B().drumLabel(cur.sound) },
      types: ['drum'],
      title: `Choisir le son — ${labelOf(mu)}`,
      okLabel: 'Choisir',
    });
    if (!res) return;
    pc.custom = pickOpts(res);
    pc.on = true;
    refresh();
  }
  async function addPiece(mu, ms) {
    const res = await app.openTrackDialog(null, {
      state: gm()
        ? { type: 'drum', sound: 'perc', source: 'gm', bank: '63', machine: SS.DEFAULT_MACHINE, name: 'Élément' }
        : B().KITS[ms.kit].source // kit d'échantillons (VCSL…) : la fenêtre s'ouvre dans sa bibliothèque, pas sur la TR-808
          ? { ...B().pieceOpts(ms.kit, 'perc').opts, name: 'Élément' }
          : { type: 'drum', sound: 'perc', source: 'tdm', machine: ms.kit, name: 'Élément' },
      types: ['drum'],
      title: `Ajouter un élément — ${labelOf(mu)}`,
      okLabel: 'Ajouter',
    });
    if (!res) return;
    ms.pieces.push({ piece: res.sound || 'perc', on: true, custom: pickOpts(res) });
    refresh();
  }
  /** Garde seulement ce qui décrit le son (pas le nom, la couleur ni la longueur du dialogue). */
  function pickOpts(r) {
    const keys = ['type', 'category', 'arpOn', 'family', 'instrument', 'analog', 'patch', 'sfv', 'source', 'sound', 'machine', 'bank', 'variant'];
    const o = {};
    keys.forEach((k) => r[k] !== undefined && (o[k] = r[k]));
    return o;
  }

  /* ---------- Assistant « Nouvelle chanson » ----------
   * Ouvert par le menu de l'application, sur une chanson vide :
   *  1. Style : le style et l'inspiration (ou la reprise tapée) ;
   *  2. Instruments : les musiciens du groupe et leurs instruments (l'écran habituel de Band), avec le type de chacun ;
   *  3. Tempo et tonalité : tempo, tonalité de la chanson (transpose toutes les scènes), gamme à écouter ;
   *  4. Scènes : toute la chanson en vue « session » — une ligne par scène, une colonne par piste — et l'arrangement
   *     (ordre des blocs, répétitions, longueur, nom, duplication, suppression) ;
   *  5. Accords : la grille de chaque scène (tonalité, accords au temps, palette Simple / Avancé) ;
   *     « Trouver l'inspiration » ouvre une fenêtre mode → émotion → propositions, à écouter avant de « Choisir » ;
   *  6… : un onglet par instrument (voir l'en-tête du fichier) : son type, puis les réglages de ce type pour chaque scène ;
   *  Mix : volume, pan, effets et Master de chaque instrument, pour toute la chanson ou une scène (S.wiz.mix, js/wizmix.js) ;
   *  Intégration : on coche les pistes à importer (batterie, basse, nappes, arpèges, lead…).
   * Étapes Accords, instruments et Mix : les scènes en colonne à gauche, sous le titre ; la lecture joue la scène choisie, en boucle.
   * Rien n'est écrit dans le projet avant « Créer la chanson » ; fermer laisse la chanson vide.
   */
  /* Étapes : Fondations (1 à 5), une étape par instrument du groupe (nombre variable), puis Mix et Intégration.
   * Une étape est adressée par son numéro (S.wiz.step) ; ST donne les numéros fixes (style, inst, tempo, scenes, chords) et calculés
   * (mix, pick : ils suivent le nombre d'instruments). Une étape instrument est { inst: id } (stepRef, stepNum, insAt). */
  const FOUND = [
    { key: 'style', label: 'Style', hint: 'Choisis le style et l’inspiration (ou tape une reprise)', line: 'Choisis un style, puis une inspiration pour partir d’une vraie chanson.' },
    { key: 'inst', label: 'Instruments', hint: 'Compose le groupe : ajoute, renomme, ordonne les musiciens et choisis leurs instruments', line: 'Ajoute des musiciens, renomme-les, change leur type ou leur son (2 à 10).' },
    { key: 'tempo', label: 'Tempo et tonalité', hint: 'Le tempo et la tonalité de la chanson ; changer la tonalité transpose toutes les scènes', line: 'Règle la vitesse et la tonalité ; toutes les scènes suivent.' },
    { key: 'scenes', label: 'Scènes', hint: 'Toute la chanson : les scènes, leur longueur et leur ordre dans l’arrangement', line: 'Dessine la forme : les scènes, leur longueur et leur ordre dans la chanson.' },
    { key: 'chords', label: 'Accords', hint: 'Les accords de chaque scène : tonalité, grille au temps, inspiration par émotion', line: 'Les accords de chaque scène : une grille au temps, dans la tonalité.' },
  ];
  const FINAL = [
    { key: 'arr', label: 'Arrangement', hint: 'L’énergie de la chanson, scène par scène : où elle monte, où elle respire', line: 'Compare l’énergie voulue et celle qu’on entend, puis varie les scènes.' },
    { key: 'fx', label: 'Effets et transitions', hint: 'Les montées, impacts et silences entre les scènes, et des percussions d’ambiance', line: 'Habille les passages entre scènes : montées, impacts, silences, percussions.' },
    { key: 'mix', label: 'Mix', hint: 'Le volume, la place et les effets de chaque instrument, pour toute la chanson ou une scène', line: 'Volume, place et effets de chaque instrument, pour la chanson ou une scène.' },
    { key: 'pick', label: 'Intégration', hint: 'Coche les pistes à importer dans la chanson', line: 'Coche les pistes à importer, puis crée la chanson.' },
  ];
  const FX_COLOR = '#7a8a99'; // rôle Effets (gris), Percussionniste : orange #f08a00
  const ARR_COLOR = '#13c2a3'; // étape Arrangement
  const ST = {
    style: 1, inst: 2, tempo: 3, scenes: 4, chords: 5,
    get arr() { return 6 + insSteps().length; },
    get fx() { return 7 + insSteps().length; },
    get mix() { return 8 + insSteps().length; },
    get pick() { return 9 + insSteps().length; },
  };
  /** Types d'instrument : nom, résumé du fil des étapes, couleur de rôle (batterie rose, basse verte, nappe bleue, arpège turquoise, mélodie violette). */
  const KIND_LABEL = { drums: 'Drums', bass: 'Basse', keys: 'Clavier', chords: 'Accords', arp: 'Arpèges', guitar: 'Guitariste', melody: 'Mélodie', orch: 'Orchestre', horns: 'Cuivres', ambient: 'Ambient', sampler: 'Sampler' };
  const KIND_SUM = { drums: 'Drums', bass: 'Basse', keys: 'Clavier', chords: 'Nappe', arp: 'Arpège', guitar: 'Guitare', melody: 'Mélodie', orch: 'Orchestre', horns: 'Cuivres', ambient: 'Ambient', sampler: 'Sampler' };
  /** Étiquette du type dans la tête d'étape instrument : « Nappe » et non « Accords », qui est l'étape 5. */
  const KIND_STEP = { ...KIND_LABEL, chords: 'Nappe', orch: 'Orchestration' };
  const KIND_COLOR = { drums: '#e3179c', bass: '#3fcf3f', keys: '#f5c400', chords: '#4f6bff', arp: '#13c2a3', guitar: '#ff4d6d', melody: '#9b5cff', orch: '#ff8a3d', horns: '#e8b23a', ambient: '#6fe3c8', sampler: '#f5a524' };
  const KIND_DESC = { drums: 'Motifs rythmiques et fills', bass: 'Mode de jeu sur la fondamentale', keys: 'Accords à deux mains et arpèges de piano', chords: 'Joue la grille en nappe ou plaqué', arp: 'Arpège les accords (Arp One)', guitar: 'Arpèges et accords de guitare (Arp One Guitare)', melody: 'Ligne mélodique générée', orch: 'Répartit mélodie, accords et basse entre les pupitres', horns: 'Le jeu de la section, scène par scène', ambient: 'Présence du module génératif, scène par scène', sampler: 'Le jeu de la boucle, scène par scène' };
  const KIND_SLOT = { drums: 'drums', bass: 'bass', keys: 'keys', chords: 'pad', arp: 'arp', guitar: 'gtr', melody: 'lead', orch: 'orch', horns: 'horns', ambient: 'amb', sampler: 'smp' }; // suffixe des identifiants de test (#bwp-on-bass…)
  const KIND_ICON = {
    drums: '<ellipse cx="15" cy="17" rx="9" ry="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 17v5c0 2 4 4 9 4s9-2 9-4v-5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 4l7 9M23 4l-7 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    bass: '<path d="M3 15h4l3-9 4 18 3-12 2 3h8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>',
    chords: '<rect x="4" y="5" width="22" height="5" rx="2" fill="currentColor" opacity=".5"/><rect x="4" y="12.5" width="22" height="5" rx="2" fill="currentColor" opacity=".75"/><rect x="4" y="20" width="22" height="5" rx="2" fill="currentColor"/>',
    arp: '<path d="M3 24h5v-5h5v-5h5v-5h5V4h4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="7" cy="14" r="1.6" fill="currentColor"/><circle cx="17" cy="22" r="1.6" fill="currentColor"/>',
    keys: '<rect x="3" y="6" width="24" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 6v18M15 6v18M21 6v18" stroke="currentColor" stroke-width="1.6"/><rect x="7.6" y="6" width="2.8" height="10" fill="currentColor"/><rect x="19.6" y="6" width="2.8" height="10" fill="currentColor"/>',
    guitar: '<path d="M19 3l8 8M23 7l-7.5 7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15.5 14.5c-2-2-5.5-1.5-6.5.5-.7 1.4-2.3 1.6-3.5 2.6-2.6 2.2-1.8 6.4 1 8.6 2.4 1.9 6 1.6 7.6-1 .8-1.3 1-2.8 2.4-3.6 2.2-1.2 1.4-4.9-1-7.1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="11.5" cy="19.5" r="1.8" fill="currentColor"/>',
    melody: '<path d="M3 20c4-12 7-12 10-3s6 8 9-4c1-4 3-5 5-4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="25" cy="9" r="2" fill="currentColor"/>',
    orch: '<path d="M15 3v7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M11 10h8c0 2.5-2 3-2 5s3 2.5 3 5.5S18 26 15 26s-5-2-5-5.5 3-3.5 3-5.5-2-2.5-2-5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M5 27L25 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    horns: '<path d="M4 11v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 15h12l9-7v14l-9-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 15v6h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 10h3M14 10h0" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    sampler: '<path d="M2 15h3l2-6 3 13 3-17 3 19 3-14 3 8 2-3h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
    ambient: '<circle cx="15" cy="15" r="3.5" fill="currentColor"/><path d="M15 3v5M15 22v5M3 15h5M22 15h5M6.5 6.5l3.5 3.5M20 20l3.5 3.5M6.5 23.5l3.5-3.5M20 10l3.5-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  };
  /**
   * Instruments du groupe, un par étape : [{ id, key, kit, col, cols, role, musician, kind, def, name, sound }].
   * id : celui de la colonne (musicien:clé[#n]) ; un kit de batterie (toutes ses pièces) est un seul instrument, d'id le musicien,
   * qui est aussi la clé de ses réglages (parts[section].inst[id]). « fx » n'a pas de type : pas d'étape.
   */
  const kitOfAll = () => (preset() ? musicians().filter((m) => m.kits).map((m) => kitOf(musState()[m.id])) : []);
  let insMemo = { sig: null, val: [] };
  function insSteps() {
    if (!S.wiz || !preset()) return [];
    const cols = wizCols();
    const sig = JSON.stringify([cols.map((c) => [c.id, c.o]), S.wiz.kinds, gm(), kitOfAll(), musicians().map((m) => [m.id, m.name, m.custom])]);
    if (insMemo.sig === sig && insMemo.wiz === S.wiz) return insMemo.val;
    const out = [];
    cols.forEach((c) => {
      const kit = c.o.type === 'drum';
      const orch = c.role === 'orch' || c.role === 'horns'; // un orchestre (tous ses pupitres), une section de cuivres : un seul instrument, comme un kit
      const id = kit || orch ? c.musician : c.id;
      const t = out.find((x) => x.id === id);
      if (t) return void t.cols.push(c);
      if (!defaultKind(c)) return;
      const mu = muById(c.musician);
      out.push({
        id, key: id, kit, orch, col: c, cols: [c], role: c.role, musician: c.musician, kind: instKind(c), def: defaultKind(c),
        title: nameOf0(mu) || roleOf(mu).short, name: nameOf0(mu) || (kit ? roleOf(mu).short : B().describe(c.o).name.replace(/^[A-Z]\d+\s*[–-]\s*/, '')), sound: kit ? (B().KITS[kitOf(musState()[mu.id])] || {}).label || labelOf(mu) : c.role === 'ambient' ? ambInfo(musState()[mu.id]).label : c.role === 'sampler' ? SMU().about(musState()[mu.id].smp.src).nom : c.role === 'horns' ? hformOf(musState()[mu.id]).label : orch ? ensOf(musState()[mu.id]).label : B().describe(c.o).name,
      });
    });
    insMemo = { sig, wiz: S.wiz, val: out };
    return out;
  }
  const insAt = (n = S.wiz && S.wiz.step) => (n > ST.chords && n < ST.arr ? insSteps()[n - ST.chords - 1] || null : null);
  /** Définition d'une étape fixe (Fondations ou Finaliser : FOUND, FINAL), null pour une étape instrument. */
  const defAt = (n) => (n <= ST.chords ? FOUND[n - 1] : n >= ST.arr ? FINAL[n - ST.arr] : null) || null;
  /** Adresse stable d'une étape : { inst: id } pour un instrument, sinon sa clé (« style », « chords », « mix »…). */
  function stepRef(n) {
    const t = insAt(n);
    if (t) return { inst: t.id };
    return (defAt(n) || {}).key || null;
  }
  /** Numéro de l'étape d'une adresse (voir stepRef), 0 si elle n'existe pas. */
  function stepNum(ref) {
    if (ref && ref.inst) {
      const i = insSteps().findIndex((t) => t.id === ref.inst);
      return i < 0 ? 0 : ST.chords + 1 + i;
    }
    return ST[ref] || 0;
  }
  /** Description d'une étape : { label, hint, line, color, ins, group }. */
  function stepInfo(n) {
    const t = insAt(n);
    if (t) {
      return { label: t.title, sub: t.sound, hint: `${KIND_STEP[t.kind]} : ce que joue cet instrument, scène par scène`, line: 'Règle ce que joue cet instrument, scène par scène.', color: KIND_COLOR[t.kind], ins: t, group: n === ST.chords + 1 ? 'Instruments, scène par scène' : null };
    }
    const d = defAt(n);
    return { ...d, color: d.key === 'chords' ? '#c9a227' : d.key === 'mix' ? '#d0d0da' : d.key === 'fx' ? FX_COLOR : d.key === 'arr' ? ARR_COLOR : null, ins: null, group: n === 1 ? 'Fondations' : n === ST.arr ? 'Finaliser' : null };
  }
  /** Étapes où l'on travaille une scène (colonne des scènes, lecture de la scène en boucle). */
  const sceneStep = (n = S.wiz && S.wiz.step) => n === ST.chords || !!insAt(n);
  /** L'étape en cours est celle d'un instrument de type Mélodie. */
  const melStep = () => !!S.wiz && (insAt() || {}).kind === 'melody';
  const cover = () => S.mode === 'cover';
  /** Plan de la chanson : celui de l'inspiration, ou la reprise tapée (porte « Reprendre »), jouée à la façon de l'inspiration. */
  const spec = () => (cover() ? coverModel().spec : film() && !filmTpl() ? filmSpec() : preset() && SS.BandSongs && SS.BandSongs[preset().id]);

  /* ---------- Plan retouché : tonalité de la chanson, arrangement, scènes (étapes Tempo et tonalité, Scènes) ----------
   * Les retouches sont gardées à part, dans S.wiz, et le plan de l'inspiration n'est jamais modifié :
   *  - skey { tonic, mode } : tonalité de la chanson (sinon celle du plan) ; la changer transpose chaque scène
   *    (S.wiz.keys, voir setSongKey). Les grilles sont des degrés dans la tonalité : elles suivent toutes seules ;
   *  - form [{ id, repeat }] : l'arrangement (sinon celui du plan) ;
   *  - secs { id: { bars, name, from, del } } : longueur et nom d'une scène ; from : scène copiée (une scène dupliquée
   *    est une section de plus, sans lien avec sa source) ; del : scène supprimée.
   * specEff() est le plan tel qu'il sera joué : il sert à tout ce qui construit ou lit les scènes.
   */
  const FORM_MAX = 32; // blocs de l'arrangement
  const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
  const parseKeyStr = (k) => {
    const [tonic, mode] = String(k).split(' ');
    return { tonic, mode: mode || 'major' };
  };
  const parseForm = (f) => f.split(/\s+/).filter(Boolean).map((t) => ({ id: t.split('*')[0], repeat: +t.split('*')[1] || 1 }));
  const formStr = (f) => f.map((b) => b.id + (b.repeat > 1 ? `*${b.repeat}` : '')).join(' ');
  const retouched = () => !!S.wiz && (!!S.wiz.form || !!S.wiz.skey || Object.keys(S.wiz.secs).length > 0);
  /** Arrangement : celui qu'on a modifié, sinon celui du plan. */
  const formOf = () => (S.wiz.form ? S.wiz.form.map((b) => ({ ...b })) : parseForm(spec().form));
  /** Répète une grille d'accords (pas, durée) sur une scène plus longue, ou la coupe si elle est plus courte. */
  function repeatFit(grid, from, to) {
    const old = from * SPB();
    const total = to * SPB();
    const out = [];
    for (let k = 0; k * old < total; k++) grid.forEach((c) => c.step + k * old < total && out.push({ ...c, step: c.step + k * old, len: Math.min(c.len, total - (c.step + k * old)) }));
    return fillGrid(out, total);
  }
  /** Pédales d'une scène dont la longueur change : coupées à la fin de la scène. */
  function pedFit(id, bars) {
    const total = bars * SPB();
    const out = (S.wiz.peds[id] || []).filter((x) => x.step < total).map((x) => ({ ...x, len: Math.min(x.len, total - x.step) }));
    if (out.length) S.wiz.peds[id] = out;
    else delete S.wiz.peds[id];
  }
  let effMemo = { sig: null, val: null };
  function specEff() {
    const base = spec();
    if (!base || !retouched()) return base;
    const w = S.wiz;
    const sig = JSON.stringify([cover() ? S.cover : preset().id, w.form, w.secs, w.skey]);
    if (effMemo.sig === sig && effMemo.base === base) return effMemo.val;
    const out = clone(base);
    Object.entries(w.secs).forEach(([id, o]) => {
      if (o.from && base.sections[o.from]) {
        out.sections[id] = clone(base.sections[o.from]);
        out.sections[id].as = base.sections[o.from].as || o.from;
        if (o.same) out.sections[id].mel = base.sections[o.from].mel || o.from; // même mélodie que la scène d'origine (refrain final transposé)
      }
      const sec = out.sections[id];
      if (!sec) return;
      if (o.del) return void delete out.sections[id];
      if (o.bars && o.bars !== sec.bars) {
        if (sec.grid) sec.grid = repeatFit(sec.grid, sec.bars, o.bars);
        sec.bars = o.bars;
      }
      if (o.name) sec.name = o.name;
    });
    if (w.form) out.form = formStr(w.form);
    if (w.skey) out.key = `${w.skey.tonic} ${w.skey.mode}`;
    effMemo = { sig, base, val: out };
    return out;
  }

  /** Tonalité de la chanson : la retouchée, sinon celle du plan. */
  const songKey = () => (S.wiz && S.wiz.skey) || parseKeyStr(spec().key);
  const NATURAL_PC = SS.LETTER_PC;
  const tonicPc = (t) => (NATURAL_PC[t[0]] + [...t.slice(1)].reduce((a, c) => a + (c === '♯' || c === '#' ? 1 : c === '♭' || c === 'b' ? -1 : 0), 0) + 12) % 12;
  const FAM_MAJOR = (mode) => (SS.harmony.MODES.find((m) => m.id === mode) || {}).fam === 'major';
  // noms des 12 toniques (tous valides dans SS.harmony.TONICS) ; en mineur on préfère les dièses usuels
  const TONIC_MAJ = SS.TONIC_NAMES.major;
  const TONIC_MIN = SS.CHORD_ROOTS;
  const tonicName = (pc, mode) => (FAM_MAJOR(mode) ? TONIC_MAJ : TONIC_MIN)[((pc % 12) + 12) % 12];
  /**
   * Change la tonalité de la chanson : chaque scène est transposée de l'intervalle entre l'ancienne et la nouvelle
   * tonique (S.wiz.keys). Si le mode change, les scènes qui étaient dans le mode de la chanson prennent le nouveau ;
   * les autres (un pont en majeur dans une chanson mineure) gardent le leur.
   */
  function setSongKey(nk) {
    const w = S.wiz;
    const old = songKey();
    const iv = tonicPc(nk.tonic) - tonicPc(old.tonic);
    if (!iv && nk.mode === old.mode) return;
    const sp = specEff();
    Object.entries(sp.sections).forEach(([id, sec]) => {
      const cur = w.keys[id] || (sec.key ? parseKeyStr(sec.key) : old);
      const mode = cur.mode === old.mode ? nk.mode : cur.mode;
      w.keys[id] = { tonic: tonicName(tonicPc(cur.tonic) + iv, mode), mode };
    });
    const orig = parseKeyStr(spec().key);
    if (tonicPc(nk.tonic) === tonicPc(orig.tonic) && nk.mode === orig.mode) delete w.skey;
    else w.skey = { tonic: nk.tonic, mode: nk.mode };
    // une scène qui retombe sur la tonalité qu'elle aurait sans retouche n'a plus besoin de la sienne
    const nsk = w.skey || orig;
    Object.entries(spec().sections).forEach(([id, sec]) => {
      const dflt = sec.key ? parseKeyStr(sec.key) : nsk;
      const k = w.keys[id];
      if (k && tonicPc(k.tonic) === tonicPc(dflt.tonic) && k.mode === dflt.mode) delete w.keys[id];
    });
    Object.keys(w.keys).forEach((id) => !sp.sections[id] && delete w.keys[id]);
    renderWiz();
  }

  /* Scènes et arrangement : chaque fonction retouche S.wiz puis redessine (la chanson se recalcule à partir de specEff). */
  const SEC_STATE = ['grids', 'peds', 'keys', 'emos', 'parts', 'plans', 'pseeds', 'chars'];
  const secBars = (id) => specEff().sections[id].bars;
  const secName = (id) => {
    const sec = specEff().sections[id];
    return sec.name || BS().NAMES[id] || id;
  };
  function setForm(f) {
    S.wiz.form = f.map((b) => ({ id: b.id, repeat: b.repeat }));
    renderWiz();
  }
  function moveBlock(i, to) {
    const f = formOf();
    if (to < 0 || to >= f.length || i === to) return;
    f.splice(to, 0, f.splice(i, 1)[0]);
    setForm(f);
  }
  function removeBlock(i) {
    const f = formOf();
    if (f.length < 2) return; // une chanson garde au moins un bloc
    f.splice(i, 1);
    setForm(f);
  }
  function repeatBlock(i, d) {
    const f = formOf();
    f[i].repeat = Math.max(1, Math.min(16, f[i].repeat + d));
    setForm(f);
  }
  function addBlock(id) {
    const f = formOf();
    if (f.length >= FORM_MAX) return;
    f.push({ id, repeat: 1 });
    setForm(f);
  }
  /** Longueur d'une scène en mesures ; sa grille d'accords modifiée est répétée ou coupée pour couvrir la scène. */
  function setSecBars(id, bars) {
    const old = secBars(id);
    if (bars === old) return;
    if (S.wiz.grids[id]) S.wiz.grids[id] = repeatFit(S.wiz.grids[id], old, bars);
    if (S.wiz.peds[id]) pedFit(id, bars);
    S.wiz.gsel = null;
    S.wiz.secs[id] = { ...(S.wiz.secs[id] || {}), bars };
    renderWiz();
  }
  function renameSec(id, name) {
    const o = { ...(S.wiz.secs[id] || {}) };
    const n = String(name || '').trim();
    if (n) o.name = n;
    else delete o.name;
    if (Object.keys(o).length) S.wiz.secs[id] = o;
    else delete S.wiz.secs[id];
    renderWiz();
  }
  /** Copie d'une scène : une section de plus (« chorus_b », « Refrain 2 »), indépendante, avec les mêmes réglages au départ. */
  /**
   * Copie d'une section (sans toucher à l'arrangement) : son id (null si plus de place). `name` : sinon « Refrain 2 » ;
   * `extra` : drapeaux de la copie (same : même mélodie que la scène d'origine, voir specEff).
   */
  function copySec(id, name, extra = {}) {
    const sp = specEff();
    const src = sp.sections[id];
    if (!src) return null;
    const w = S.wiz;
    const root = (w.secs[id] && w.secs[id].from) || id;
    const taken = (x) => x in sp.sections || x in w.secs;
    let nid;
    for (let k = 98; k < 98 + 26 && (!nid || taken(nid)); k++) nid = `${root}_${String.fromCharCode(k)}`;
    if (taken(nid)) return null;
    const stem = secName(id).replace(/\s+(\d+|final)$/, '');
    const names = new Set(Object.keys(sp.sections).map(secName));
    let n = 2;
    while (names.has(`${stem} ${n}`)) n++;
    w.secs[nid] = { from: root, bars: src.bars, name: name ? name(stem) : `${stem} ${n}`, ...extra };
    SEC_STATE.forEach((k) => w[k][id] !== undefined && (w[k][nid] = clone(w[k][id])));
    return nid;
  }
  function dupScene(id) {
    const nid = copySec(id);
    if (!nid) return;
    // son bloc suit le dernier bloc de la scène copiée
    const f = formOf();
    let at = f.length - 1;
    f.forEach((b, i) => b.id === id && (at = i));
    f.splice(at + 1, 0, { id: nid, repeat: 1 });
    setForm(f);
  }
  /** Supprime une scène et ses blocs (sauf la dernière). */
  function delScene(id) {
    const sp = specEff();
    const ids = Object.keys(sp.sections);
    if (ids.length < 2 || !sp.sections[id]) return;
    const w = S.wiz;
    let f = formOf().filter((b) => b.id !== id);
    if (!f.length) f = [{ id: ids.find((x) => x !== id), repeat: 1 }];
    if (w.secs[id] && w.secs[id].from) delete w.secs[id];
    else w.secs[id] = { ...(w.secs[id] || {}), del: true };
    SEC_STATE.forEach((k) => delete w[k][id]);
    w.gsel = null;
    setForm(f);
  }
  /** Revient au plan de l'inspiration : arrangement, longueurs, noms, copies et suppressions (pas la tonalité). */
  function resetStructure() {
    const w = S.wiz;
    const base = spec().sections;
    Object.entries(w.secs).forEach(([id, o]) => {
      if (o.from) SEC_STATE.forEach((k) => delete w[k][id]);
      else if (o.bars && base[id]) {
        if (w.grids[id]) w.grids[id] = repeatFit(w.grids[id], o.bars, base[id].bars);
        if (w.peds[id]) pedFit(id, base[id].bars);
      }
    });
    w.form = null;
    w.secs = {};
    w.gsel = null;
    renderWiz();
  }
  /** Efface toutes les retouches du plan (autre style ou autre inspiration, autre reprise). */
  function dropEdits(sameStyle = false) {
    if (!S.wiz) return;
    Object.assign(S.wiz, { form: null, secs: {}, skey: null, keys: {}, grids: {}, peds: {}, emos: {}, parts: keptParts(sameStyle), kinds: keptKinds(), melPanel: {}, fx: {}, meter: null }); // mesure : celle de la nouvelle inspiration
  }
  /**
   * Réglages par scène gardés quand on change d'inspiration : ceux des sections que la nouvelle inspiration a aussi
   * (couplet, refrain…). La mélodie générée suivait les accords de l'autre inspiration : elle est oubliée ; les motifs
   * de batterie appartiennent à leur style : gardés seulement dans le même style.
   */
  function keptParts(sameStyle) {
    const sp = spec();
    const out = {};
    if (!sp || !S.wiz.parts) return out;
    const cols = new Map(wizCols().map((c) => [c.id, c]));
    for (const [sec, part] of Object.entries(S.wiz.parts)) {
      if (!sp.sections[sec]) continue;
      const p = { ...part };
      delete p.lead;
      if (!sameStyle) delete p.drums;
      if (p.inst) {
        // réglages par instrument : gardés pour les instruments qui existent encore ; ni mélodie imposée, ni motif d'un autre style
        const inst = {};
        for (const [id, o] of Object.entries(p.inst)) {
          const c = cols.get(id);
          const kit = !c && wizCols().some((x) => x.musician === id && x.o.type === 'drum'); // clé d'un kit : id du musicien
          if (!c && !kit) continue;
          const q = { ...o };
          delete q.lead;
          if (!sameStyle && (kit || c.o.type === 'drum')) ['style', 'pattern', 'edits'].forEach((f) => delete q[f]);
          if (Object.keys(q).length) inst[id] = q;
        }
        if (Object.keys(inst).length) p.inst = inst;
        else delete p.inst;
      }
      if (Object.keys(p).length) out[sec] = p;
    }
    return out;
  }

  /* ---------- Porte « Reprendre » : une reprise tapée au clavier ----------
   * Titre, tempo, tonalité (déduite du premier accord, ou choisie), parties (« Couplet : Am | F | C | G ») et ordre
   * des parties. Chaque partie reprend le jeu de la section du modèle qui lui correspond (couplet → verse, refrain →
   * chorus ou drop…) : batterie, basse, nappes, arpège, lead de l'inspiration choisie, sur les accords tapés.
   */
  const COVER_SECTIONS = [
    [/^intro/, ['intro']],
    [/^(pre|montee|build)/, ['pre', 'build', 'verse']],
    [/^(couplet|verse|strophe|theme)/, ['verse', 'groove', 'theme']],
    [/^(refrain|chorus|drop|hook)/, ['chorus', 'drop', 'peak']],
    [/^post/, ['post', 'chorus', 'drop']],
    [/^(pont|bridge|break)/, ['bridge', 'break']],
    [/^(solo|instru|riff)/, ['solo', 'instr', 'riff', 'chorus']],
    [/^(outro|fin|coda)/, ['outro']],
  ];
  const normName = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const MAJOR_TONICS = SS.TONIC_NAMES.major;
  const MINOR_TONICS = SS.TONIC_NAMES.minor;
  const COVER_DEFAULT = () => ({
    title: '',
    tempo: 110,
    key: 'auto',
    parts: [
      { name: 'Intro', chords: 'Am | F | C | G' },
      { name: 'Couplet', chords: 'Am | F | C | G' },
      { name: 'Refrain', chords: 'F | G | Am | Am' },
      { name: 'Outro', chords: 'Am | F | C | G' },
    ],
    order: 'Intro Couplet Refrain Couplet Refrain Refrain Outro',
  });
  /** Section du modèle dont une partie reprend le jeu (d'après son nom). */
  function coverTemplate(base, name) {
    const n = normName(name);
    const hit = COVER_SECTIONS.find(([re]) => re.test(n));
    const ids = [...(hit ? hit[1] : []), 'verse', 'chorus', 'groove', 'drop'];
    return ids.find((id) => base.sections[id]) || Object.keys(base.sections)[0];
  }
  /** Type d'accord de l'application (SS.CHORDS) pour les intervalles d'un accord tapé. */
  function coverType(ivs) {
    const key = (a) => [...new Set(a.map((i) => ((i % 12) + 12) % 12))].sort((x, y) => x - y).join(',');
    const k = key(ivs);
    const hit = SS.CHORDS.find((c) => key(c.iv) === k);
    if (hit) return hit.id;
    const has = (i) => ivs.some((x) => ((x % 12) + 12) % 12 === i);
    if (has(3) && has(6) && !has(7)) return has(10) ? 'm7b5' : 'dim';
    if (has(3) && !has(4)) return has(10) ? 'm7' : 'min';
    if (has(4)) return has(10) ? '7' : has(11) ? 'maj7' : 'maj';
    if (has(5)) return has(10) ? '7sus4' : 'sus4';
    if (has(2)) return 'sus2';
    return '5';
  }
  /** Accords d'une partie tapée : { spans, bars, errors } (grille d’accords : « | » sépare les mesures, « . » prolonge, « % » répète). */
  function coverParse(text) {
    if (!String(text || '').trim()) return { spans: [], bars: 0, errors: ['pas d’accords'] };
    try {
      return SS.melody.parseGrid(text, { spb: SPB() });
    } catch (e) {
      return { spans: [], bars: 0, errors: [e.message] };
    }
  }
  /** Tonalité de la reprise : choisie, sinon déduite du premier accord (Am → La mineur, F → Fa majeur). */
  function coverKey(parsed) {
    const c = S.cover;
    if (c.key && c.key !== 'auto') {
      const [tonic, mode] = c.key.split(' ');
      return { tonic, mode: mode || 'major' };
    }
    const first = parsed.map((x) => x.spans[0]).find(Boolean);
    if (!first) return { tonic: 'A', mode: 'minor' };
    const iv = first.chord.ivs.map((i) => ((i % 12) + 12) % 12);
    const minor = iv.includes(3) && !iv.includes(4);
    return { tonic: (minor ? MINOR_TONICS : MAJOR_TONICS)[first.chord.rootPc], mode: minor ? 'minor' : 'major' };
  }
  /**
   * Ordre des parties (« Intro Couplet Refrain ×2 Outro », virgules permises) → [{ i, repeat }].
   * Le nom le plus long qui convient est pris (« Couplet 2 » avant « Couplet »). Vide : chaque partie une fois.
   */
  function coverOrder(names, text) {
    const errors = [];
    if (!String(text || '').trim()) return { seq: names.map((_, i) => i), errors };
    const ns = names.map(normName);
    let rest = normName(text);
    const seq = [];
    const SEP = /^[\s,;→>|]+/;
    while ((rest = rest.replace(SEP, ''))) {
      const rep = /^(?:[x×*])\s*(\d+)/.exec(rest);
      if (rep && seq.length) {
        for (let n = 1; n < +rep[1]; n++) seq.push(seq[seq.length - 1]);
        rest = rest.slice(rep[0].length);
        continue;
      }
      let best = -1;
      ns.forEach((n, i) => {
        if (n && rest.startsWith(n) && (rest.length === n.length || /[\s,;→>|x×*]/.test(rest[n.length])) && (best < 0 || n.length > ns[best].length)) best = i;
      });
      if (best < 0) {
        const tok = rest.split(/[\s,;→>|]/)[0];
        errors.push(`ordre : « ${tok} » n’est pas une partie`);
        rest = rest.slice(tok.length);
        continue;
      }
      seq.push(best);
      rest = rest.slice(ns[best].length);
    }
    if (!seq.length && !errors.length) errors.push('ordre : aucune partie');
    return { seq, errors };
  }
  let coverMemo = { sig: null, val: null };
  /**
   * La reprise → { spec, key, parts: [{ name, bars, spans, errors, id, as }], errors, bars } ; spec est null s'il y a
   * une erreur. Le plan suit le format de js/band-songs.js, avec une grille par section (sec.grid, degrés dans la
   * tonalité) et `as` (section du modèle reprise : nuance et automation).
   */
  function coverModel() {
    const p = preset();
    const sig = JSON.stringify([S.cover, p && p.id]);
    if (coverMemo.sig === sig) return coverMemo.val;
    const base = p && SS.BandSongs && SS.BandSongs[p.id];
    const c = S.cover;
    const parsed = c.parts.map((pt) => coverParse(pt.chords));
    const key = coverKey(parsed);
    const errors = [];
    const seen = new Set();
    const parts = c.parts.map((pt, i) => {
      const r = parsed[i];
      const name = String(pt.name || '').trim();
      const errs = [...r.errors];
      if (!name) errs.unshift('sans nom');
      else if (seen.has(normName(name))) errs.unshift('nom déjà pris');
      seen.add(normName(name));
      errs.forEach((e) => errors.push(`${name || `Partie ${i + 1}`} : ${e}`));
      const as = base ? coverTemplate(base, name) : null;
      return { name, bars: r.bars, spans: r.spans, errors: errs, as, id: `${as}_${i + 1}` };
    });
    const order = coverOrder(parts.map((x) => x.name), c.order);
    errors.push(...order.errors);
    let spec = null;
    let bars = 0;
    if (base && !errors.length && parts.length) {
      const sections = {};
      parts.forEach((pt) => {
        const t = { ...base.sections[pt.as] };
        delete t.key;
        delete t.emotion;
        const grid = pt.spans.map((sp) => {
          const g = SS.harmony.toGridChord(key, { rootPc: sp.chord.rootPc, type: coverType(sp.chord.ivs) });
          const bass = (((sp.chord.bassPc - sp.chord.rootPc) % 12) + 12) % 12;
          return g && { step: sp.step, len: sp.len, ...g, ...(bass ? { bass } : {}) };
        });
        sections[pt.id] = { ...t, as: pt.as, name: pt.name, bars: Math.max(1, pt.bars), grid: grid.filter(Boolean) };
      });
      const form = [];
      order.seq.forEach((i) => {
        const last = form[form.length - 1];
        if (last && last.i === i) last.n++;
        else form.push({ i, n: 1 });
        bars += Math.max(1, parts[i].bars);
      });
      spec = {
        ...base,
        emotion: undefined,
        key: `${key.tonic} ${key.mode}`,
        sections,
        form: form.map((f) => parts[f.i].id + (f.n > 1 ? `*${f.n}` : '')).join(' '),
      };
    }
    coverMemo = { sig, val: { spec, key, parts, errors, bars, used: new Set(order.seq) } };
    return coverMemo.val;
  }
  /** La reprise a changé : les retouches des étapes suivantes (grilles, phrases…) repartent des accords tapés. */
  function coverChanged() {
    if (S.wiz) Object.assign(S.wiz, { plans: {}, pseeds: {}, keys: {}, grids: {}, peds: {}, emos: {}, chars: {}, parts: {}, melPanel: {}, form: null, secs: {}, skey: null, gsel: null, insp: null });
  }
  const singer = (role) => SS.bandSong.SINGERS.includes(role);

  /* ---------- Type d'instrument (S.wiz.kinds) ----------
   * Chaque instrument du groupe (colonne de wizCols, id « musicien:clé[#n] ») a un type : drums, bass, chords, arp ou
   * melody (SS.bandSong.KINDS). S.wiz.kinds = { [id]: type } ne garde que les types choisis ; sans entrée, c'est le type de
   * son rôle (SS.bandSong.DEFAULT_KIND : drums → drums, bass → bass, pad / strings / keys / guitar → chords, arp → arp,
   * lead / vox / sax → melody ; fx n'a pas de type). Un kit de batterie reste drums. Les réglages par scène d'un instrument
   * sont dans S.wiz.parts[section].inst[id], avec repli sur ceux de son rôle (parts[section][rôle]).
   */
  const defaultKind = (c) => (c.o.type === 'drum' ? 'drums' : SS.bandSong.kindOfRole(c.role));
  /** Type d'un instrument (colonne de wizCols) : celui qu'on a choisi, sinon celui de son rôle (null pour fx). */
  function instKind(c) {
    const k = S.wiz && S.wiz.kinds && S.wiz.kinds[c.id];
    return k && SS.bandSong.checkKind({ type: c.o.type }, k) && defaultKind(c) ? k : defaultKind(c);
  }
  /** Change le type d'un instrument ; refusé (false) pour un kit de batterie hors drums ou pour fx. Le type du rôle efface le choix. */
  function setKind(id, kind) {
    const c = wizCols().find((x) => x.id === id);
    if (!c || !defaultKind(c) || !SS.bandSong.checkKind({ type: c.o.type }, kind)) return false;
    if (kind === instKind(c)) return true;
    if (kind === defaultKind(c)) delete S.wiz.kinds[id];
    else S.wiz.kinds[id] = kind;
    // le son devient le phare du nouveau type (ses conseillés sont ceux de ce type)
    const mu = muById(c.musician);
    const ms = mu && !mu.kits ? musState()[mu.id] : null;
    if (ms) {
      Object.assign(ms, { pick: 0, picked: false, custom: null });
      if (mu.added) ms.tok = picksOf(mu)[0];
    }
    return true;
  }
  /** Types gardés quand le groupe change : ceux des instruments qui existent encore. */
  function keptKinds() {
    const ids = new Set(wizCols().map((c) => c.id));
    return Object.fromEntries(Object.entries((S.wiz && S.wiz.kinds) || {}).filter(([id]) => ids.has(id)));
  }
  /** Réglage d'un instrument dans une scène : le sien (parts[sec].inst[id]), sinon celui de son rôle. */
  function instPartOf(sec, c) {
    const pp = S.wiz.parts[sec];
    const own = pp && pp.inst && (pp.inst[c.id] || (c.o.type === 'drum' && pp.inst[c.musician]));
    return own ? { ...((pp && pp[c.role]) || {}), ...own } : (pp && pp[c.role]) || null;
  }
  /** Fusionne `patch` dans le réglage d'un instrument pour une scène (undefined = enlevé) ; un réglage vide disparaît. */
  function putInstPart(sec, id, patch) {
    const p = { ...(S.wiz.parts[sec] || {}) };
    const inst = { ...(p.inst || {}) };
    const o = { ...(inst[id] || {}), ...patch };
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    if (Object.keys(o).length) inst[id] = o;
    else delete inst[id];
    if (Object.keys(inst).length) p.inst = inst;
    else delete p.inst;
    S.wiz.parts[sec] = p;
    tidy(sec);
  }

  /** Colonnes de la vue session : une par piste prévue, avec un identifiant stable (musicien + son). */
  function wizCols() {
    const seen = new Map();
    return plannedTracks().map((o) => {
      const base = `${o.band.musician}:${o.band.key}`;
      const n = seen.get(base) || 0;
      seen.set(base, n + 1);
      return { id: n ? `${base}#${n}` : base, o, role: o.band.key.split(':')[0], musician: o.band.musician };
    });
  }

  /** La chanson calculée pour la vue session (même calcul que « Créer la chanson », sur des pistes fictives). */
  function wizSong() {
    const p = preset();
    const cols = wizCols();
    const harmony = harmonyOpts(true);
    const parts = partsEff();
    if (SS.myBass && S.wiz.myBass) SS.myBass.register(S.wiz.myBass); // motifs de basse écrits de la chanson (brouillon rouvert)
    const sig = JSON.stringify([sigOf(), SS.myBass ? SS.myBass.version() : 0, p.id, cover() && S.cover, film() && !filmTpl() && S.film, S.wiz.seed, melodyOpts(), harmony, JSON.stringify(parts, (k, v) => (k === 'hidden' ? undefined : v)), S.wiz.kinds, S.wiz.form, S.wiz.secs, S.wiz.skey, cols.map((c) => [c.id, c.o]), S.wiz.fx]);
    if (S.wiz.sig !== sig) {
      const sp = specEff();
      const fake = cols.map((c) => ({ id: c.id, type: c.o.type, sound: c.o.sound, band: c.o.band, ...(c.o.keep && c.o.keep.sampler ? { sampler: c.o.keep.sampler } : {}) }));
      S.wiz.res = sp ? SS.bandSong.build(sp, p.id, fake, { melodySeed: S.wiz.seed, melody: melodyOpts(), harmony, parts, kinds: S.wiz.kinds, fx: fxOpts(), sig: sigOf() }) : null;
      S.wiz.sig = sig;
    }
    return { cols, res: S.wiz.res };
  }

  /**
   * Réglages par scène pour l'écoute : ceux de l'assistant, plus, pendant un essai d'harmonisation (version B à l'écoute),
   * la mélodie de la scène figée telle qu'elle est (sinon le moteur la récrirait sur les nouveaux accords).
   */
  function partsEff() {
    const dv = S.wiz.devAb;
    if (dv && dv.on && melStep() && insAt().key === dv.key) {
      const p = { ...(S.wiz.parts[dv.sec] || {}) };
      const inst = { ...(p.inst || {}) };
      inst[dv.key] = { ...(inst[dv.key] || {}), lead: { events: dv.events } };
      delete inst[dv.key].off;
      const role = insAt().role;
      if (p.off && !typeChanged(insAt())) p.off = p.off.filter((r) => r !== role); // B chante même là où le rôle est coupé
      return { ...S.wiz.parts, [dv.sec]: { ...p, inst } };
    }
    const t = S.wiz.arrAb;
    if (t && t.on && S.wiz.step === ST.arr) {
      const out = { ...S.wiz.parts };
      if (t.part) out[t.sec] = t.part;
      else delete out[t.sec];
      return out;
    }
    const ab = S.wiz.ab;
    if (!ab || !ab.lead || !ab.on || S.wiz.step !== ST.chords) return S.wiz.parts;
    const p = { ...(S.wiz.parts[ab.sec] || {}) };
    const inst = { ...(p.inst || {}) };
    inst[ab.lead.key] = { ...(inst[ab.lead.key] || {}), lead: { events: ab.lead.events } };
    return { ...S.wiz.parts, [ab.sec]: { ...p, inst } };
  }

  /** Accords d'une scène, par leur nom (« Cm | B♭ | A♭ | B♭ »). */
  function sceneChords(sc) {
    const sec = specEff().sections[sc.sec];
    if (!sec || !sec.chords) return '';
    return sec.chords
      .split('|')
      .map((bar) => bar.trim().split(/\s+/).map((tok) => tok.split('/').map((t) => {
        try {
          const c = SS.bandSong.parseChord(t, sc.key);
          return SS.harmony.chordName(sc.key, { ...c, bassPc: c.rootPc });
        } catch (e) {
          return t;
        }
      }).join(' ')).join(' '))
      .join(' | ');
  }

  /** Petit clip dessiné (comme une case de la vue session d'un DAW) : pas de batterie ou notes. */
  function clipSvg(d, bars, range) {
    const W = bars * SPB();
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} 20`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('bw-clip-svg');
    const rect = (x, y, w, hh) => {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x);
      r.setAttribute('y', y);
      r.setAttribute('width', w);
      r.setAttribute('height', hh);
      svg.append(r);
    };
    for (let b = 4; b < bars; b += 4) {
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', b * SPB());
      l.setAttribute('x2', b * SPB());
      l.setAttribute('y1', 0);
      l.setAttribute('y2', 20);
      l.setAttribute('class', 'bw-bar');
      svg.append(l);
    }
    if (d.steps) d.steps.forEach((v, i) => v > 0 && rect(i + 0.15, 20 - 3 - 15 * v, 0.7, 3 + 15 * v));
    else {
      const [lo, hi] = range;
      const span = Math.max(12, hi - lo);
      (d.events || []).forEach((e) => e.notes.forEach((n) => rect(e.step, 17 - (15 * (n - lo)) / span - 1.5, Math.max(0.6, e.len - 0.15), 3)));
    }
    return svg;
  }
  const hasData = (d) => !!d && (d.steps ? d.steps.some((v) => v > 0) : (d.events || []).length > 0);

  /** Réglages passés à SS.bandSong.build (caractère, réglages fins, plan de phrases de chaque section). */
  function melodyOpts() {
    const m = S.mel;
    return {
      character: m.character, form: m.form === 'auto' ? null : m.form, rhythm: m.rhythm, complexity: m.complexity, range: m.range, ending: m.ending, notes: m.notes,
      useProfile: m.profile !== 'off',
      plans: S.wiz.plans, seeds: S.wiz.pseeds, scenes: S.wiz.chars,
    };
  }
  /**
   * Accords de l'étape Accords, par section : tonalité, grille, émotion. `preview` : la proposition choisie dans la
   * fenêtre « Trouver l'inspiration » remplace la scène le temps de l'écouter.
   */
  function harmonyOpts(preview = false) {
    const w = S.wiz;
    const out = { keys: { ...w.keys }, chords: { ...w.grids }, emotions: { ...w.emos }, pedals: { ...(w.peds || {}) } };
    const ab = preview && w.ab && w.ab.on && w.step === ST.chords ? w.ab : null; // essai A/B : la version B à l'écoute
    if (ab) {
      out.chords[ab.sec] = ab.grid;
      if (ab.peds) out.pedals[ab.sec] = ab.peds;
      else if (ab.lead) delete out.pedals[ab.sec]; // harmonisation : pas de pédale sous les accords proposés
    }
    const kp = preview && w.kc && w.kc.preview; // fenêtre « Changement » : le geste choisi, le temps de l'écouter
    if (kp) {
      Object.assign(out.keys, kp.keys);
      Object.assign(out.chords, kp.chords);
    }
    const pv = preview && w.insp && w.insp.preview;
    if (pv) {
      out.keys[pv.sec] = pv.key;
      out.chords[pv.sec] = pv.grid;
      out.emotions[pv.sec] = pv.emo;
    }
    return out;
  }
  const BS = () => SS.bandSong;
  /** Mesure de la chanson : pas par mesure (16 en 4/4, 12 en 3/4 et 6/8, 24 en 12/8) et par temps (4, ou 6 en 6/8 et 12/8). */
  const SPB = () => SS.bandSong.meter().spb;
  const BEAT = () => SS.bandSong.meter().beat;
  /** Mesure choisie à l'étape Tempo ('4/4' par défaut ; la musique de film reste en 4/4). */
  /** Mesure écrite dans le plan de l'inspiration (une valse, un slow 12/8…), sinon 4/4. */
  const planSig = () => { const sp = !film() && SS.BandSongs && preset() && !cover() ? SS.BandSongs[preset().id] : null; return (sp && sp.meter) || '4/4'; };
  /** Mesure de la chanson : celle choisie (S.wiz.meter), sinon celle du plan. */
  const sigOf = () => (!S.wiz || film() ? '4/4' : S.wiz.meter || planSig());

  /* Tête d'étape : une phrase courte et concrète par étape (78 caractères au plus) : voir stepInfo(n).line. */

  /** Résumé d'une ligne d'une étape (style, tempo, motif de la scène…) ; vide si on ne peut pas encore le dire. */
  function stepSummary(n) {
    try {
      const p = preset();
      if (tplStyle()) return n === ST.style ? (tplStyle().parent ? `${style().label} · morceau complet` : `${tplStyle().label} · modèle`) : ''; // un modèle s'ouvre tel quel : pas d'étapes
      if (n === ST.style) return cover() ? 'Reprise' : (style() || {}).label || '';
      if (n === ST.inst) {
        const k = musicians().length;
        return `${k} musicien${k > 1 ? 's' : ''}`;
      }
      if (!spec()) return '';
      if (n === ST.tempo) return `${tempo()} BPM · ${SS.harmony.label(songKey())}`;
      const { cols, res } = wizSong();
      if (!res) return '';
      if (n === ST.scenes) {
        const bars = res.song.reduce((a, b) => a + res.scenes.find((sc) => sc.id === b.scene).bars * b.repeat, 0);
        return `${res.scenes.length} scènes · ${bars} mesures`;
      }
      if (n === ST.arr) return arrSummary(res);
      if (n === ST.fx) return fxSummary(res);
      if (n === ST.mix) {
        const m = S.wiz.mix;
        const k = m ? res.scenes.filter((x) => SS.wizMix.ownCount(m, x.sec) > 0).length : 0;
        if (k) return `${k} scène${k > 1 ? 's' : ''} retouchée${k > 1 ? 's' : ''}`;
        return m && JSON.stringify([m.tracks, m.master]) !== JSON.stringify([m.base.tracks, m.base.master]) ? 'Chanson retouchée' : 'Mixage automatique';
      }
      if (n === ST.pick) {
        const k = cols.filter((c) => !S.wiz.off.has(c.id)).length;
        return k ? `${k} piste${k > 1 ? 's' : ''}` : 'aucune piste';
      }
      // étapes par scène : le réglage de la scène qu'on regarde (sans changer de scène)
      const sc = res.scenes.find((x) => x.id === S.wiz.hscene) || res.scenes.find((x) => x.sec === S.wiz.hsec) || res.scenes[0];
      if (n === ST.chords) return sceneChords(sc).split(' | ').slice(0, 4).join(' ');
      const t = insAt(n);
      if (t) return `${t.sound.replace(/\s*\(.*$/, '')} · ${instSub(t, sc)}${autoCount(sc.sec, t) ? ' · auto' : ''}`;
    } catch (e) {
      return '';
    }
    return '';
  }

  function renderWizSteps() {
    const box = $('#bandWizSteps');
    const w = S.wiz;
    w.seen.add(w.step);
    const total = ST.pick;
    box.replaceChildren(
      ...Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const info = stepInfo(n);
        const cur = n === w.step;
        const seen = w.seen.has(n) && !cur;
        const sum = stepSummary(n);
        return h(
          'li',
          {
            class: (cur ? 'cur' : '') + (seen ? ' done' : '') + (info.ins ? ' bw-ins' : ''), 'aria-current': cur ? 'step' : null, 'data-group': info.group || null, 'data-step': n, 'data-kind': info.ins ? info.ins.kind : null,
            style: info.color ? `--c:${info.color}` : null,
          },
          h(
            'button',
            { type: 'button', disabled: n > w.step && !canGo(n), title: info.hint, onclick: () => goStep(n) },
            h('b', { class: 'bw-pill' }, seen ? '✓' : String(n)),
            h('span', { class: 'bw-sn' }, info.ins ? [h('i', { class: 'bw-dot' }), info.label] : info.label),
            sum ? h('small', { class: 'bw-ss' }, sum) : null
          )
        );
      })
    );
    const cur = box.querySelector('li.cur');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' }); // la bande étroite défile jusqu'à l'étape en cours
    renderStepHead();
  }

  /** Étape Instruments : « N musiciens · 2 à 10 » près du titre. */
  function countBadge() {
    const n = group().list.length;
    return h('span', { class: 'bg-count' + (n >= BG().MAX ? ' max' : ''), id: 'bgCount', 'aria-live': 'polite' }, `${n} musicien${n > 1 ? 's' : ''} · ${BG().MIN} à ${BG().MAX}`);
  }

  /** Étape Instruments : le groupe vient des pistes de la grille ; un clic repart des musiciens de l'inspiration. */
  function gridBadge() {
    const orph = S.wiz ? lockedTracks().filter((t) => orphanTracks(app.project()).includes(t)) : [];
    if (orph.length && !S.gridInst)
      return h('span', { class: 'bg-count bg-grid', id: 'bgLockedOrphans', title: 'Pistes de la grille jouées telles quelles dans la chanson (aucun musicien ne les joue)' }, `🔒 ${orph.map((t) => t.name).join(', ')}`);
    if (!S.gridInst) return null;
    return h(
      'button',
      {
        type: 'button',
        class: 'bg-count bg-grid',
        id: 'bgFromGrid',
        title: 'Les instruments et leurs sons viennent des pistes de la grille. Clique pour prendre plutôt les musiciens de l’inspiration.',
        onclick: () => {
          S.gridInst = null;
          S.group = null;
          S.sel = null;
          groupChanged();
          renderWiz();
        },
      },
      '▦ Repris de la grille · ↺ inspiration'
    );
  }
  /** Tête d'étape : le numéro en gris, le nom en grand, puis une phrase. */
  function renderStepHead() {
    const n = S.wiz.step;
    const box = $('#bwStepHead');
    const info = stepInfo(n);
    box.hidden = false;
    box.classList.toggle('bw-insHead', !!info.ins);
    box.replaceChildren(
      h('div', { class: 'bw-htitle' }, h('h1', {}, h('em', {}, String(n).padStart(2, '0')), info.label, n === ST.fx || info.ins || !info.line ? null : SS.helpTip(info.line, info.label), n === ST.inst ? countBadge() : null, n === ST.inst ? gridBadge() : null), h('div', { class: 'bw-hmix', id: 'bwHeadMix' }, ...(headBar ? [headBar] : []))),
      ...(info.sub ? [info.ins ? insSubLine(info.ins, info.sub) : h('div', { class: 'bw-hsub', id: 'bwSound' }, info.sub)] : []),
      // pas de phrase sous le titre : elle est dans le « ? » du titre (instruments et effets : ni phrase ni « ? ») ; le type reste en data-kind
      ...(n === ST.inst || n === ST.chords || info.ins ? [lockWarn()].filter(Boolean) : [])
    );
    if (info.ins) box.dataset.kind = info.ins.kind;
    else delete box.dataset.kind;
  }

  /** On peut aller à l'étape n si la chanson se calcule (inspiration avec un plan, au moins une piste). */
  function canGo(n) {
    if (n <= 1) return true;
    if (tplStyle()) return false; // un modèle s'ouvre tel quel : pas d'étapes
    return !!spec() && plannedTracks().length > 0;
  }

  /** Va à l'étape n ; `sc` (scène) : l'ouvrir sur cette scène plutôt que sur celle qu'on entend. */
  function goStep(n, sc = null) {
    if (n === S.wiz.step || !canGo(n)) return;
    S.wiz.step = n;
    S.sel = null;
    S.wiz.insp = null;
    S.wiz.kc = null;
    S.wiz.gsel = null;
    if (sc && sceneStep(n)) {
      S.wiz.hscene = sc.id;
      S.wiz.hsec = sc.sec;
      if (L.mode === 'scene' && L.scene !== sc.id) playScene(sc.id); // la lecture suit la scène ouverte
    } else if (sceneStep(n) && L.mode && L.scene) {
      S.wiz.hscene = L.scene; // Accords, Mélodie : la scène qu'on entend
      S.wiz.follow = true;
    }
    if (n <= ST.inst) dropListen(); // style et instruments changent toute la chanson
    else if (L.junc && n !== ST.fx) dropListen(); // la transition ne s'écoute que dans son étape
    renderWiz();
    if (sceneStep(n) && L.mode === 'song' && !L.paused && playMode() === 'scene') playScene(S.wiz.hscene); // ici, on écoute une scène
  }

  function toggleCols(ids, on) {
    ids.forEach((id) => (on ? S.wiz.off.delete(id) : S.wiz.off.add(id)));
    renderWiz();
  }

  /* ---------- Étape Tempo et tonalité ----------
   * Tempo : grand afficheur, − / +, curseur (la zone dorée : le tempo conseillé du style), Tap, tempo de l'inspiration.
   * Tonalité de la chanson : 12 toniques, modes, gamme à écouter au piano ; la changer transpose toutes les scènes (setSongKey).
   */
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const mmss = (secs) => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`;
  let scaleTimers = [];
  /** Fait entendre la gamme (huit notes, au piano) ; chaque note allume sa case. */
  function hearScale(key) {
    scaleTimers.forEach(clearTimeout);
    scaleTimers = [];
    const m = SS.harmony.MODES.find((x) => x.id === key.mode);
    if (!m) return;
    stopListen();
    SS.audio.ensureCtx();
    const base = 57 + ((tonicPc(key.tonic) + 3) % 12);
    const fake = { id: null, type: 'instrument', family: 'keys', instrument: 'piano', octave: 4, chord: 'min', sfv: 0, volume: 0.9, name: 'Piano', events: [] };
    [...m.iv, 12].forEach((iv, i) => {
      scaleTimers.push(
        setTimeout(() => {
          try {
            Promise.resolve(SS.audio.preview(fake, base + iv, 0.55)).catch(() => {});
          } catch (e) {
            console.warn(e);
          }
          document.querySelectorAll('#bandWiz .bwt-note').forEach((n, k) => n.classList.toggle('sounding', k === i % 7 && i < 8));
        }, i * 330)
      );
    });
    scaleTimers.push(setTimeout(() => document.querySelectorAll('#bandWiz .bwt-note').forEach((n) => n.classList.remove('sounding')), 8 * 330 + 200));
  }

  function renderTempo() {
    const box = $('#bandWiz');
    const { res } = wizSong();
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const H = SS.harmony;
    const t = tempo();
    const st = style();
    const [lo, hi] = st ? styleTempo(st) : [TEMPO_MIN, TEMPO_MAX];
    const pos = (v) => `${(100 * (v - TEMPO_MIN)) / (TEMPO_MAX - TEMPO_MIN)}%`;
    const orig = origTempo();
    const len = res.song.reduce((a, b) => a + res.scenes.find((sc) => sc.id === b.scene).bars * b.repeat, 0);
    const key = songKey();
    const fam = FAM_MAJOR(key.mode);
    const modes = H.MODES;

    const bpmCard = h(
      'section',
      { class: 'bwt-card bw-card', 'aria-labelledby': 'bwtTempoTitle' },
      h('h3', { id: 'bwtTempoTitle' }, 'Tempo'),
      h(
        'div',
        { class: 'bwt-bpm' },
        h('div', { class: 'bwt-lcd', id: 'bwtLcd', 'aria-live': 'polite', 'aria-label': 'Tempo en BPM' }, String(t)),
        h('span', { class: 'bwt-unit' }, 'BPM'),
        h('button', { type: 'button', class: 'btn bwt-step', id: 'bwtMinus', 'aria-label': 'Ralentir de 1 BPM', title: 'Ralentir (−1 BPM)', onclick: () => setTempo(tempo() - 1) }, '−'),
        h('button', { type: 'button', class: 'btn bwt-step', id: 'bwtPlus', 'aria-label': 'Accélérer de 1 BPM', title: 'Accélérer (+1 BPM)', onclick: () => setTempo(tempo() + 1) }, '+'),
        h(
          'div',
          { class: 'bwt-range' },
          st ? h('i', { class: 'bwt-reco', title: `Tempo conseillé pour ${st.label} : ${lo}–${hi} BPM`, style: `left:${pos(lo)};width:calc(${pos(hi)} - ${pos(lo)})` }) : null,
          h('input', {
            type: 'range', id: 'bwtRange', min: TEMPO_MIN, max: TEMPO_MAX, step: 1, value: t, 'aria-label': 'Tempo',
            oninput: (e) => setTempo(e.target.value, true),
            onchange: (e) => setTempo(e.target.value),
          })
        ),
        h('button', { type: 'button', class: 'btn', id: 'bwtTap', title: 'Tape en rythme (3 fois ou plus) pour trouver le tempo', onclick: () => { const b = tapBpm(); if (b) setTempo(b); } }, 'Tap')
      ),
      h(
        'div',
        { class: 'bwt-meta' },
        st ? h('span', {}, `Conseillé pour ${st.label} : `, h('b', {}, `${lo}–${hi} BPM`), ' (zone dorée)') : null,
        h('span', { id: 'bwtDur' }, `${len} mesures · ${mmss((len * (SPB() / 4) * 60) / t)}`),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwtOrig', hidden: t === orig, title: 'Revenir au tempo de l’inspiration', onclick: () => setTempo(orig) }, `↺ Tempo de l’inspiration : ${orig}`)
      )
    );

    const keyCard = h(
      'section',
      { class: 'bwt-card bw-card', 'aria-labelledby': 'bwtKeyTitle' },
      h('h3', { id: 'bwtKeyTitle' }, 'Tonalité de la chanson'),
      h('p', { class: 'dlg-hint', 'data-helpify': true }, 'Changer la tonalité transpose toutes les scènes : les accords gardent leurs degrés. Une scène qui jouait dans un autre mode (un pont en majeur dans une chanson mineure) garde son mode.'),
      h(
        'div',
        { class: 'bwt-row', role: 'group', 'aria-label': 'Tonique' },
        h('span', { class: 'bwt-lbl' }, 'Tonique'),
        h(
          'div',
          { class: 'bwt-tonics' },
          ...Array.from({ length: 12 }, (_, pc) => {
            const name = tonicName(pc, key.mode);
            const on = pc === tonicPc(key.tonic);
            return h('button', { type: 'button', class: 'bwt-tonic' + (on ? ' active' : '') + (name.length > 1 ? ' blk' : ''), 'data-pc': pc, 'aria-pressed': String(on), onclick: () => setSongKey({ tonic: name, mode: key.mode }) }, H.french(name));
          })
        )
      ),
      h(
        'div',
        { class: 'bwt-row', role: 'group', 'aria-label': 'Mode' },
        h('span', { class: 'bwt-lbl' }, 'Mode'),
        h(
          'div',
          { class: 'bwt-modes segmented' },
          ...modes.map((m) => h('button', { type: 'button', class: 'bwt-mode' + (m.id === key.mode ? ' active' : ''), 'data-skmode': m.id, 'aria-pressed': String(m.id === key.mode), title: m.colorText ? `Note caractéristique : ${m.colorText}` : m.fam === 'major' ? 'Tierce majeure' : 'Tierce mineure', onclick: () => setSongKey({ tonic: key.tonic, mode: m.id }) }, m.label.replace(' (mode)', '')))
        )
      ),
      h(
        'div',
        { class: 'bwt-row' },
        h('span', { class: 'bwt-lbl' }, `Gamme de ${H.label(key)}`),
        h('button', { type: 'button', class: 'btn', id: 'bwtScale', title: 'Fait entendre la gamme au piano', onclick: () => hearScale(key) }, '▶ Écouter la gamme'),
        S.wiz.skey ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwtKeyBack', title: 'Revenir à la tonalité de l’inspiration, scène par scène', onclick: () => setSongKey(parseKeyStr(spec().key)) }, `↺ Tonalité de l’inspiration : ${H.label(parseKeyStr(spec().key))}`) : null
      ),
      h(
        'ol',
        { class: 'bwt-notes', 'aria-label': 'Notes de la gamme' },
        ...H.scale(key).map((d, i) => {
          const mm = modes.find((x) => x.id === key.mode);
          return h('li', { class: 'bwt-note' + (i === 0 ? ' tonic' : '') + (mm && mm.color === i ? ' color' : ''), title: mm && mm.color === i ? mm.colorText : null }, h('small', {}, `${i + 1} · ${ROMAN[i]}`), h('b', {}, H.french(d.name)));
        })
      ),
      h('p', { class: 'dlg-hint' }, `${fam ? 'Mode à tierce majeure' : 'Mode à tierce mineure'} · ${keyInfo(key)}`)
    );
    box.replaceChildren(h('div', { class: 'bwt' }, bpmCard, film() ? null : meterCard(t), keyCard));
  }

  /* ---------- Mesure de la chanson (étape Tempo) ----------
   * 4/4, 3/4, 6/8 ou 12/8 (S.wiz.meter). Le moteur (js/bandsong.js setMeter) compte alors 16, 12 ou 24 doubles-croches par
   * mesure ; les motifs de batterie, basse, nappe et arpège qui ne vont pas dans la mesure sont remplacés par ceux écrits pour
   * elle. Les accords, pédales et mélodies imposées gardent leur place dans la mesure (ramenés au temps le plus proche).
   */
  const METER_CHOICES = [['4/4', 'Binaire'], ['3/4', 'Valse'], ['6/8', 'Bercé'], ['12/8', 'Blues lent']];
  /** Points de la pulsation : un gros point par temps, un petit par croche ; le premier temps en couleur. */
  function meterPulse(sig) {
    const [spb, beat] = BS().METERS[sig];
    return h('span', { class: 'bwt-pulse', 'aria-hidden': 'true' }, ...Array.from({ length: spb / beat }, (_, q) => h('span', {}, ...Array.from({ length: beat / 2 }, (_, i) => h('i', { class: (i ? '' : 'b') + (q || i ? '' : ' one') })))));
  }
  function meterCard(t) {
    const cur = sigOf();
    const [spb, beat] = BS().METERS[cur];
    return h(
      'section',
      { class: 'bwt-card bw-card', 'aria-labelledby': 'bwtMeterTitle' },
      h('h3', { id: 'bwtMeterTitle' }, 'Mesure', SS.helpTip('Le nombre de temps par mesure et leur découpage. En 6/8 et 12/8, chaque temps vaut trois croches (noire pointée). Batterie, basse, nappe et arpèges passent à des motifs écrits pour la mesure ; les accords restent à leur place.', 'Mesure')),
      h(
        'div',
        { class: 'bwt-meters', role: 'radiogroup', 'aria-label': 'Mesure de la chanson' },
        ...METER_CHOICES.map(([sig, name]) =>
          h('button', { type: 'button', role: 'radio', class: 'bwt-meter' + (sig === cur ? ' active' : ''), 'data-sig': sig, 'aria-checked': String(sig === cur), onclick: () => setMeter(sig) }, h('b', {}, sig), h('small', {}, name), meterPulse(sig))
        )
      ),
      h('div', { class: 'bwt-meta' }, beat === 6 ? h('span', {}, 'Pulsation : ', h('b', {}, `♩. = ${Math.round((t * 2) / 3)}`), ` · ${spb / beat} temps par mesure`) : h('span', {}, `${spb / beat} temps par mesure`))
    );
  }
  /** Place d'un pas dans la nouvelle mesure : même mesure, même position relative, au temps (ou à la croche) le plus proche. */
  function restep(st, o, n, snap) {
    const bar = Math.floor(st / o);
    const x = ((st - bar * o) * n) / o;
    return bar * n + Math.min(n - snap, Math.round(x / snap) * snap);
  }
  /** Change la mesure de la chanson : accords, pédales et mélodies imposées suivent, puis la chanson est refaite. */
  function setMeter(sig) {
    if (!S.wiz || !BS().METERS[sig] || sig === sigOf()) return;
    const o = SPB();
    const n = BS().METERS[sig][0];
    const nb = BS().METERS[sig][1];
    const eff = specEff();
    const barsOf = (id) => ((eff && eff.sections[id]) || {}).bars || 4;
    Object.keys(S.wiz.grids).forEach((id) => {
      const seen = new Set();
      const g = S.wiz.grids[id].map((c) => ({ ...c, step: restep(c.step, o, n, nb) })).filter((c) => !seen.has(c.step) && seen.add(c.step));
      S.wiz.grids[id] = HM().gridFill(g, barsOf(id) * n);
    });
    Object.keys(S.wiz.peds).forEach((id) => {
      S.wiz.peds[id] = S.wiz.peds[id].map((x) => {
        const a = restep(x.step, o, n, nb);
        return { ...x, step: a, len: Math.max(nb, restep(x.step + x.len, o, n, nb) - a) };
      });
    });
    const moveLead = (ld) => {
      if (!ld || !Array.isArray(ld.events)) return;
      ld.events = ld.events.map((e) => {
        const a = restep(e.step, o, n, 1);
        return { ...e, step: a, len: Math.max(1, restep(e.step + e.len, o, n, 1) - a) };
      }).filter((e, i, a) => !i || e.step > a[i - 1].step || e.step !== a[i - 1].step);
    };
    Object.values(S.wiz.parts).forEach((pp) => {
      if (!pp) return;
      moveLead(pp.lead);
      Object.values(pp.inst || {}).forEach((ie) => ie && moveLead(ie.lead));
    });
    S.wiz.meter = sig === planSig() ? null : sig; // la mesure du plan reste implicite (brouillons inchangés)
    BS().setMeter(sigOf());
    S.wiz.dsel = null;
    noteWizard(`mesure ${sig}`);
    markListen();
    renderWiz();
    draftSoon();
  }

  /* ---------- Étape Scènes : arrangement et scènes ----------
   * L'arrangement est une bande de blocs (largeur = mesures × répétitions, couleur = type de scène) : glisser-déposer
   * ou ‹ › pour l'ordre, − / + pour les répétitions, × pour retirer. Dessous, une ligne par scène : nom, longueur,
   * « + Ajouter à la fin », « Dupliquer », suppression. Tout passe par specEff : la chanson écoutée est celle-là.
   */
  const secColor = (id) => SS.wizPlayBar.colorOf(kindOf(id));
  const BAR_CHOICES = [4, 8, 16, 32];
  let dragFrom = -1;
  const ctl = (cls, label, text, onclick, disabled = false) => h('button', { type: 'button', class: 'bw-bc ' + cls, 'aria-label': label, title: label, disabled, onclick }, text);

  /** La bande des blocs de l'arrangement, éditable. */
  function arrangement(res, len, time) {
    const w = S.wiz;
    const edited = !!w.form || Object.keys(w.secs).length > 0;
    const n = res.song.length;
    return h(
      'div',
      { class: 'bw-arr', role: 'group', 'aria-label': 'Arrangement de la chanson' },
      h(
        'div',
        { class: 'bw-arr-head' },
        h('b', {}, 'Arrangement'),
        h('span', { class: 'bw-seed', id: 'bwArrInfo' }, `${n} bloc${n > 1 ? 's' : ''} · ${len} mesures · ${time}`),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwArrReset', hidden: !edited, title: 'Revenir à l’ordre, aux longueurs et aux scènes de l’inspiration', onclick: resetStructure }, '↺ Structure de l’inspiration')
      ),
      h(
        'ol',
        { class: 'bw-blocks bw-arr-blocks' },
        ...res.song.map((b, i) => {
          const sc = res.scenes.find((x) => x.id === b.scene);
          const bars = sc.bars * b.repeat;
          const li = h(
            'li',
            { draggable: 'true', 'data-i': i, style: `flex:${bars} 1 172px;--c:${secColor(sc.sec)}` },
            h(
              'button',
              { type: 'button', class: 'bw-block', 'data-sec': sc.sec, title: `Écouter à partir de « ${sc.name} » (${bars} mesures)`, onclick: () => listenSong(i) },
              h('span', { class: 'bw-bn' }, sc.name),
              h('small', { class: 'bw-bm' }, `${bars} mesures`)
            ),
            h(
              'div',
              { class: 'bw-bctls' },
              ctl('bw-bl', `Avancer « ${sc.name} » (vers le début)`, '‹', () => moveBlock(i, i - 1), i === 0),
              ctl('bw-brl', 'Une répétition de moins', '−', () => repeatBlock(i, -1), b.repeat < 2),
              h('span', { class: 'bw-brn', title: `Joué ${b.repeat} fois de suite` }, `×${b.repeat}`),
              ctl('bw-brm', 'Une répétition de plus', '+', () => repeatBlock(i, 1), b.repeat > 15),
              ctl('bw-br', `Reculer « ${sc.name} » (vers la fin)`, '›', () => moveBlock(i, i + 1), i === n - 1),
              ctl('bw-bx', `Retirer ce bloc « ${sc.name} »`, '×', () => removeBlock(i), n < 2)
            )
          );
          li.addEventListener('dragstart', (e) => {
            dragFrom = i;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(i));
            li.classList.add('dragging');
          });
          li.addEventListener('dragend', () => {
            dragFrom = -1;
            li.parentNode.querySelectorAll('li').forEach((x) => x.classList.remove('dragging', 'over'));
          });
          li.addEventListener('dragover', (e) => {
            if (dragFrom < 0) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            li.classList.add('over');
          });
          li.addEventListener('dragleave', () => li.classList.remove('over'));
          li.addEventListener('drop', (e) => {
            e.preventDefault();
            const from = dragFrom;
            dragFrom = -1;
            if (from >= 0) moveBlock(from, i);
          });
          return li;
        })
      ),
      h('p', { class: 'dlg-hint', 'data-helpify': true }, 'Glisse un bloc pour le déplacer (ou ‹ ›), − / + pour le répéter, × pour le retirer ; clique son nom pour écouter à partir de là.')
    );
  }

  /** Une ligne par scène du plan retouché (même celles que l'arrangement ne joue pas) : nom, longueur, ajouter, dupliquer, supprimer. */
  function sceneEditor() {
    const sp = specEff();
    const f = formOf();
    const plays = new Map();
    f.forEach((b) => plays.set(b.id, (plays.get(b.id) || 0) + b.repeat));
    const ids = [...new Set([...f.map((b) => b.id), ...Object.keys(sp.sections)])].filter((id) => sp.sections[id]);
    const full = f.length >= FORM_MAX;
    return h(
      'div',
      { class: 'bw-sc-list', role: 'list', 'aria-label': 'Scènes de la chanson' },
      ...ids.map((id) => {
        const sec = sp.sections[id];
        const name = secName(id);
        const bars = BAR_CHOICES.includes(sec.bars) ? BAR_CHOICES : [...BAR_CHOICES, sec.bars].sort((a, b) => a - b);
        const n = plays.get(id) || 0;
        return h(
          'div',
          { class: 'bw-sc' + (n ? '' : ' unused'), role: 'listitem', 'data-sec': id, style: `--c:${secColor(id)}` },
          h('span', { class: 'bw-sc-bar', 'aria-hidden': 'true' }),
          h(
            'div',
            { class: 'bw-sc-id' },
            h('input', {
              type: 'text', class: 'bw-sc-name', value: name, maxlength: 40, 'aria-label': `Nom de la scène « ${name} »`, spellcheck: 'false',
              onchange: (e) => renameSec(id, e.target.value),
              onkeydown: (e) => e.key === 'Enter' && e.target.blur(),
            }),
            h('small', {}, `${BS().NAMES[kindOf(id)] || kindOf(id)} · ${sec.bars} mesures · ` + (n ? `jouée ${n} fois` : 'pas dans l’arrangement'))
          ),
          h(
            'span',
            { class: 'segmented bw-bars', role: 'radiogroup', 'aria-label': `Longueur de « ${name} »` },
            ...bars.map((b) => h('button', { type: 'button', role: 'radio', class: b === sec.bars ? 'active' : '', 'aria-checked': String(b === sec.bars), 'data-bars': b, title: `${b} mesures`, onclick: () => setSecBars(id, b) }, String(b)))
          ),
          h('button', { type: 'button', class: 'btn btn-icon bw-sc-add', disabled: full, 'aria-label': `Ajouter « ${name} » à la fin de la chanson`, title: 'Ajouter à la fin : joue cette scène une fois de plus, à la fin de la chanson', onclick: () => addBlock(id), html: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>' }),
          h('button', { type: 'button', class: 'btn btn-icon bw-sc-dup', disabled: full || ids.length >= 26, 'aria-label': `Dupliquer la scène « ${name} »`, title: 'Dupliquer : copie indépendante de la scène (nouveau nom, mêmes accords et mêmes réglages au départ)', onclick: () => dupScene(id), html: '<svg viewBox="0 0 24 24"><path d="M9 9h10v10H9z"/><path d="M5 15V5h10"/></svg>' }),
          h('button', { type: 'button', class: 'btn btn-icon bw-sc-del', disabled: ids.length < 2, 'aria-label': `Supprimer la scène « ${name} »`, title: ids.length < 2 ? 'La dernière scène ne peut pas être supprimée' : 'Supprime la scène et ses blocs', onclick: () => delScene(id), html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' })
        );
      })
    );
  }

  function renderWizGrid() {
    const p = preset();
    const { cols, res } = wizSong();
    const step = S.wiz.step;
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    // scènes : une ligne chacune, dans l'ordre d'arrivée ; combien de fois elle est jouée dans l'arrangement
    const plays = new Map();
    res.song.forEach((b) => plays.set(b.scene, (plays.get(b.scene) || 0) + b.repeat));
    // tessiture de chaque colonne (même échelle dans toutes les scènes)
    const range = new Map(cols.map((c) => {
      const ns = res.scenes.flatMap((sc) => ((sc.data[c.id] || {}).events || []).flatMap((e) => e.notes));
      return [c.id, ns.length ? [Math.min(...ns), Math.max(...ns)] : [48, 72]];
    }));
    // groupes de colonnes : un par musicien (la batterie a une colonne par élément)
    const groups = [];
    cols.forEach((c) => {
      const g = groups[groups.length - 1];
      if (g && g.musician === c.musician) g.cols.push(c);
      else groups.push({ musician: c.musician, mu: muById(c.musician), cols: [c] });
    });
    const pick = step === ST.pick;
    // étape Chanson : les colonnes coupées à l'étape Mélodie (Muet / Solo) sont grisées
    const muted = (c) => !pick && silenced(c.id);
    const isOff = (c) => pick && S.wiz.off.has(c.id);
    const check = (ids, label) => {
      const on = ids.filter((id) => !S.wiz.off.has(id)).length;
      const cb = h('input', { type: 'checkbox', 'aria-label': `Importer ${label}`, onchange: (e) => toggleCols(ids, e.target.checked) });
      cb.checked = on > 0;
      cb.indeterminate = on > 0 && on < ids.length;
      return cb;
    };
    const len = res.song.reduce((a, b) => a + res.scenes.find((sc) => sc.id === b.scene).bars * b.repeat, 0);
    const secs = (len * (SPB() / 4) * 60) / tempo();
    const time = `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`;
    const kept = cols.filter((c) => !S.wiz.off.has(c.id)).length;

    const scenesStep = step === ST.scenes;
    const order = scenesStep ? arrangement(res, len, time) : h(
      'div',
      { class: 'bw-order', role: 'group', 'aria-label': 'Ordre des scènes dans la chanson' },
      h(
        'ol',
        { class: 'bw-blocks' },
        ...res.song.map((b, i) => {
          const sc = res.scenes.find((x) => x.id === b.scene);
          const bars = sc.bars * b.repeat;
          return h(
            'li',
            { style: `flex:${bars} 1 0` },
            h(
              'button',
              { type: 'button', class: 'bw-block', 'data-sec': sc.sec, title: `Écouter à partir de « ${sc.name} » (${bars} mesures)`, onclick: () => listenSong(i) },
              h('span', {}, sc.name),
              b.repeat > 1 ? h('small', {}, `×${b.repeat}`) : null
            )
          );
        })
      ),
      h('span', { class: 'bw-seed bw-dur' }, time)
    );
    const top = h(
      'div',
      { class: 'bw-top' },
      h(
        'div',
        { class: 'bw-info' },
        h('b', {}, `« ${p.song} »`),
        h('span', {}, ` ${p.artist} · ${SS.harmony.label(res.key)} · ${tempo()} BPM · ${res.scenes.length} scènes · ${len} mesures · ${time}`)
      ),
      scenesStep ? null : h('p', { class: 'bw-hint', 'data-helpify': true }, 'Clique une scène pour l’écouter en boucle.'),
      order,
      step === ST.pick
        ? h(
            'div',
            { class: 'bw-actions' },
            h('button', { type: 'button', class: 'btn btn-small', onclick: () => toggleCols(cols.map((c) => c.id), true) }, 'Tout'),
            h('button', { type: 'button', class: 'btn btn-small', onclick: () => toggleCols(cols.map((c) => c.id), false) }, 'Rien'),
            h('span', { class: 'bw-seed' }, `${kept} piste${kept > 1 ? 's' : ''} sur ${cols.length}`)
          )
        : null
    );

    const head1 = h(
      'tr',
      { class: 'bw-groups' },
      h('th', { class: 'bw-corner', rowspan: 2, scope: 'col' }, 'Scènes'),
      ...groups.map((g) => {
        const label = labelOf(g.mu);
        const ids = g.cols.map((c) => c.id);
        const off = pick && ids.every((id) => S.wiz.off.has(id));
        return h(
          'th',
          {
            colspan: g.cols.length,
            scope: 'colgroup',
            class: 'bw-group' + (off ? ' off' : ''),
            style: `--c:${colorOf(g.mu)}`,
          },
          h('label', { class: 'bw-glabel' }, pick ? check(ids, label) : null, h('span', { class: 'bw-ico', html: icon(g.mu.role) }), h('span', {}, label))
        );
      })
    );
    const head2 = h(
      'tr',
      { class: 'bw-tracks' },
      ...cols.map((c) => {
        const multi = groups.find((g) => g.musician === c.musician).cols.length > 1;
        return h(
          'th',
          { scope: 'col', class: 'bw-track' + (isOff(c) ? ' off' : '') + (muted(c) ? ' muted' : ''), style: `--c:${c.o.color}`, title: B().describe(c.o).name },
          h('label', {}, pick && multi ? check([c.id], c.o.name) : null, h('span', {}, c.o.name))
        );
      })
    );
    const body = res.scenes.map((sc) =>
      h(
        'tr',
        { 'data-scene': sc.id, 'data-bars': sc.bars },
        h(
          'th',
          { scope: 'row', class: 'bw-scene', title: sceneChords(sc) },
          h(
            'button',
            { type: 'button', class: 'bw-splay', 'aria-pressed': 'false', title: `Écouter « ${sc.name} » en boucle (re-clic : arrêt)`, onclick: () => ((S.wiz.playMode = 'scene'), listenScene(sc.id)) },
            h('span', { class: 'bw-pico', html: PLAY + STOP }),
            h('span', { class: 'bw-sname' }, sc.name),
            h('small', {}, `${sc.bars} mes.` + (plays.get(sc.id) > 1 ? ` · ×${plays.get(sc.id)}` : '')),
            h('small', { class: 'bw-chords' }, sceneChords(sc))
          )
        ),
        ...cols.map((c) => {
          const d = sc.data[c.id];
          const on = hasData(d);
          const n = on ? (d.steps ? d.steps.filter((v) => v > 0).length : d.events.length) : 0;
          // double-clic : ouvre l'étape de cet instrument (Effets : l'étape Effets et transitions) sur cette scène
          const t = insSteps().find((x) => x.cols.some((y) => y.id === c.id));
          const dest = t ? stepNum({ inst: t.id }) : (muById(c.musician) || {}).role === 'fx' ? ST.fx : 0;
          const tip = dest && !pick ? ` · double-clic : ouvrir ${t ? `« ${t.title} »` : 'les effets'} sur cette scène` : '';
          return h(
            'td',
            {
              class: 'bw-cell' + (isOff(c) ? ' off' : '') + (muted(c) ? ' muted' : '') + (dest && !pick ? ' bw-open' : ''),
              ondblclick: dest && !pick ? () => goStep(dest, sc) : null,
            },
            on
              ? h('div', { class: 'bw-clip', style: `--c:${c.o.color}`, title: `${sc.name} · ${c.o.name} : ${n} ${d.steps ? 'coup' : 'note'}${n > 1 ? 's' : ''}${tip}` }, clipSvg(d, sc.bars, range.get(c.id)))
              : h('div', { class: 'bw-slot', title: `${sc.name} · ${c.o.name} : silence${tip}` })
          );
        })
      )
    );
    const table = h('table', { class: 'bw-grid', style: `--cols:${cols.length}` }, h('thead', {}, head1, head2), h('tbody', {}, ...body));
    box.replaceChildren(top, h('div', { class: 'bw-scroll' }, scenesStep ? sceneEditor() : null, table));
  }

  /* ---------- Étape Mélodie (accords, phrases de la mélodie, instruments) ----------
   * À gauche les scènes (dans l'ordre d'arrivée, avec leurs accords en résumé) ; à droite la scène choisie : la
   * piste d'accords en haut (degré, nom, rôle : repos / préparation / tension), puis les
   * instruments. Une note pleine appartient à l'accord du moment ; en creux, c'est une note de passage.
   * La batterie, sans hauteur de note, est masquée par défaut (interrupteur « Batterie »).
   */
  const NO_ROLE = { id: 'color', label: 'emprunt', text: 'accord pris hors de la tonalité' };
  /** Nom, degré, rôle et notes (classes de hauteur) d'un accord de la chanson dans la tonalité de sa scène. */
  function chordInfo(key, c) {
    const H = SS.harmony;
    const id = { rootPc: c.rootPc, type: c.type, bassPc: c.rootPc };
    const deg = H.scale(key).findIndex((d) => d.pc === c.rootPc);
    return {
      name: H.chordName(key, id),
      numeral: H.analyzeChord(key, id).numeral,
      role: deg >= 0 ? H.role(key, deg, c.type) : NO_ROLE,
      pcs: SS.chordNotes(60 + c.rootPc, c.type).map((n) => ((n % 12) + 12) % 12),
    };
  }
  /** Accords d'une scène, pas par pas : [{ step, len, bar, info }]. */
  function sceneSpans(sc) {
    if (sc.spans) return sc.spans.map((x) => ({ step: x.step, len: x.len, bar: x.bar, info: chordInfo(sc.key, x.chord) }));
    const sec = spec() && specEff().sections[sc.sec];
    if (!sec || !sec.chords) return [];
    try {
      return SS.bandSong.spansOf(sec, sc.key, sc.bars).map((x) => ({ step: x.step, len: x.len, bar: x.bar, info: chordInfo(sc.key, x.chord) }));
    } catch (e) {
      return [];
    }
  }

  /** Scène choisie aux étapes Accords et Mélodie (la même section après un nouveau calcul de la chanson). */
  function curScene(res) {
    if (!res.scenes.some((x) => x.id === S.wiz.hscene)) S.wiz.hscene = (res.scenes.find((x) => x.sec === S.wiz.hsec) || res.scenes[0]).id;
    const sc = res.scenes.find((x) => x.id === S.wiz.hscene);
    S.wiz.hsec = sc.sec;
    return sc;
  }
  function pickScene(x) {
    if (x.id === S.wiz.hscene) return;
    S.wiz.hscene = x.id;
    S.wiz.hsec = x.sec;
    S.wiz.gsel = null;
    if (L.mode === 'song') S.wiz.follow = x.id === L.scene; // on regarde une autre scène : la vue ne suit plus la lecture
    renderWiz();
    if (L.mode === 'scene') playScene(x.id); // la lecture suit la scène choisie
  }

  /**
   * Colonne des scènes (étapes Accords et Mélodie), sous le titre : nom, longueur, accords distincts, puis une
   * ligne propre à l'étape (`sub` : émotion choisie, caractère de la mélodie…).
   */
  function sceneNav(res, sc, sub, legend = false) {
    const plays = new Map();
    res.song.forEach((b) => plays.set(b.scene, (plays.get(b.scene) || 0) + b.repeat));
    return h(
      'nav',
      { class: 'bh-scenes', 'aria-label': 'Scènes, dans l’ordre' },
      h('div', { class: 'bh-label' }, 'Scènes, dans l’ordre'),
      ...res.scenes.map((x) => {
        const seen = new Map();
        sceneSpans(x).forEach((sp) => !seen.has(sp.info.name) && seen.set(sp.info.name, sp.info));
        const on = x.id === sc.id;
        const line = sub && sub(x);
        return h(
          'button',
          { type: 'button', class: 'bh-scene' + (on ? ' on' : ''), style: `--c:${secColor(x.sec)}`, 'data-scene': x.id, 'data-sec': x.sec, 'data-bars': x.bars, 'aria-pressed': String(on), title: `Travailler « ${x.name} » (double-clic : sa fiche)`, onclick: (e) => (e.detail === 2 ? openWizSheet(x.id) : pickScene(x)) },
          sheetBtn(x),
          h('span', { class: 'bh-sname' }, h('b', {}, x.name), h('small', {}, `${x.bars} mes.` + (plays.get(x.id) > 1 ? ` · ×${plays.get(x.id)}` : ''))),
          kcBadge(res, x) ? h('span', { class: 'bh-kchg', title: `Tonalité : ${SS.harmony.label(x.key)}` }, `${SS.harmony.label(x.key)} · ${kcBadge(res, x)}`) : null,
          h('span', { class: 'bh-mini' }, ...[...seen.values()].map((c) => h('span', { class: 'bh-mchip role-' + c.role.id, title: `${c.numeral} · ${c.role.label}` }, c.name))),
          line ? h('small', { class: 'bh-ssub' }, line) : null
        );
      }),
      legend ? h('div', { class: 'bh-legend' }, h('span', {}, h('i', { class: 'bh-lg-in' }), 'Note de l’accord'), h('span', {}, h('i', { class: 'bh-lg-out' }), 'Note de passage')) : null,
      playModeSeg()
    );
  }
  /*
   * Lecture des étapes à scènes (Accords, instruments, Mélodie) : Play joue toute la chanson ou la scène affichée en boucle.
   * Le choix est retenu (S.wiz.playMode) ; en mode Chanson la vue suit la scène qu'on entend (S.wiz.follow), sauf si l'on
   * en choisit une autre pendant la lecture (bouton « Suivre la lecture » pour revenir).
   */
  const playMode = () => (S.wiz && S.wiz.playMode === 'song' ? 'song' : 'scene');
  const SONG_ICO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12M2 8h12M2 13h8" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';
  const LOOP_ICO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 5.5A5 5 0 1 0 13 9.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M13.5 2.5v3.5H10" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function playModeSeg() {
    const cur = playMode();
    return h(
      'div',
      { class: 'segmented bh-playmode', id: 'bwPlayMode', role: 'radiogroup', 'aria-label': 'Lecture' },
      ...[['song', 'Chanson', 'Écouter toute la chanson (Espace)', SONG_ICO], ['scene', 'Scène', 'Écouter la scène affichée en boucle (Espace)', LOOP_ICO]].map(([v, t, tip, ico]) =>
        h('button', { type: 'button', role: 'radio', 'data-v': v, class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), title: tip, onclick: () => setPlayMode(v) }, h('i', { html: ico }), t)
      )
    );
  }
  /** Premier bloc de l'arrangement qui joue la scène `id` (0 si aucun). */
  function blockOf(id) {
    const res = S.wiz && S.wiz.res;
    const i = res ? res.song.findIndex((b) => b.scene === id) : -1;
    return i < 0 ? 0 : i;
  }
  /** Change le mode de lecture ; pendant l'écoute, la musique passe tout de suite dans le nouveau mode. */
  function setPlayMode(v) {
    if (!S.wiz) return;
    S.wiz.playMode = v;
    S.wiz.follow = true;
    if (L.mode && !L.junc && sceneStep()) {
      if (L.paused) stopListen();
      else if (v === 'song' && L.mode === 'scene') listenSong(blockOf(L.scene));
      else if (v === 'scene' && L.mode === 'song') playScene(S.wiz.hscene);
    }
    markListen();
  }
  /** « Suivre la lecture » : la vue revient sur la scène qu'on entend. */
  function followNow() {
    if (!S.wiz) return;
    S.wiz.follow = true;
    if (L.mode === 'song' && L.scene && L.scene !== S.wiz.hscene) {
      S.wiz.hscene = L.scene;
      renderWiz();
    }
    markListen();
  }
  const followBtn = () =>
    h('button', { type: 'button', class: 'btn btn-small bh-follow', id: 'bwFollow', hidden: L.mode !== 'song', title: 'La vue suit la scène qu’on entend', onclick: followNow }, h('i', { html: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v9M4 7.5 8 11.5 12 7.5M3 14h10" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' }), h('span', {}, 'Suit la lecture'));
  /*
   * Fiche « Scène » dans l'assistant : le même tiroir à droite que dans la Grille (classes .scene-sheet / .ssh-*), mais il lit
   * et modifie le brouillon de l'assistant, pas la grille. Ouverte par un double-clic (ou ☰) sur une carte de la colonne
   * « Scènes, dans l'ordre », ou par un double-clic sur un bloc de l'étape Arrangement. ‹ › changent aussi la scène affichée.
   * Émotion → S.wiz.emos[section] ; Joue / Muet → putOff (même réglage que « Joue dans cette scène ») ; le reste mène aux étapes.
   */
  const WSH_HELP = {
    tempo: 'Le tempo de la chanson (étape Tempo et tonalité). Un tempo propre à la scène se règle dans la Grille. Mesures : la longueur de la scène, comme à l’étape Scènes ; sa grille d’accords est répétée ou coupée.',
    emo: 'Ce que la scène doit faire ressentir : elle guide la mélodie. Énergie : celle qu’on entend (cases pleines) et celle que veut la courbe de l’étape Arrangement (case en pointillé).',
    chords: 'Une case par mesure. Clic : l’étape Accords sur cette scène.',
    inst: 'Joue / Muet : la case « Joue dans cette scène » de chaque instrument. Clic sur un nom : l’étape de cet instrument.',
    move: 'Automations des instruments dans cette scène, mouvements de son gardés à l’étape Arrangement, transitions de l’étape Effets.',
    trans: 'Les scènes qui viennent avant et après celle-ci dans l’arrangement.',
  };
  const WSH_CLOSED = 'stepseq.wizSheet.closed'; // rubriques repliées
  let wshId = null; // scène ouverte dans la fiche (id d'une scène de S.wiz.res)
  let wshEmo = false; // liste des émotions ouverte
  function wshClosed() {
    try {
      return new Set(JSON.parse(localStorage.getItem(WSH_CLOSED) || '[]'));
    } catch (e) {
      return new Set();
    }
  }
  function wshSection(id, title, sum, ...body) {
    const det = h('details', { class: 'ssh-sec', 'data-sec': id, open: !wshClosed().has(id) },
      h('summary', {}, h('span', { class: 'ssh-st' }, title), SS.helpTip ? SS.helpTip(WSH_HELP[id], title) : null, h('span', { class: 'ssh-sum' }, sum)),
      h('div', { class: 'ssh-body' }, ...body));
    det.addEventListener('toggle', () => {
      const s = wshClosed();
      if (det.open) s.delete(id);
      else s.add(id);
      try {
        localStorage.setItem(WSH_CLOSED, JSON.stringify([...s]));
      } catch (e) {
        /* ignore */
      }
    });
    return det;
  }
  const wshLink = (label, n, sc) => h('button', { type: 'button', class: 'ssh-btn ssh-small wsh-go', onclick: () => wshGo(n, sc) }, `→ ${label}`);
  /** Va à une étape, sur la scène de la fiche (la fiche reste ouverte). */
  function wshGo(n, sc) {
    if (!n) return;
    if (n === S.wiz.step) {
      if (sceneStep(n) && sc) pickScene(sc);
      return;
    }
    goStep(n, sc);
  }
  function openWizSheet(id) {
    if (!S.wiz || !S.wiz.res || !S.wiz.res.scenes.some((x) => x.id === id)) return;
    if (SS.sceneSheet && SS.sceneSheet.isOpen()) SS.sceneSheet.close();
    let root = document.getElementById('wizSceneSheet');
    if (!root) {
      root = h('aside', { id: 'wizSceneSheet', class: 'scene-sheet wiz-sheet', 'aria-label': 'Fiche Scène' });
      root.addEventListener('click', () => wshEmo && ((wshEmo = false), renderWizSheet()));
      document.body.append(root);
    }
    wshId = id;
    wshEmo = false;
    root.hidden = false;
    document.body.classList.add('wiz-sheet-open');
    renderWizSheet();
  }
  function closeWizSheet() {
    wshId = null;
    wshEmo = false;
    const root = document.getElementById('wizSceneSheet');
    if (root) root.hidden = true;
    document.body.classList.remove('wiz-sheet-open');
  }
  /** Bouton ☰ d'une carte de scène (au survol) : ouvre la fiche sans changer de scène. */
  const sheetBtn = (x) =>
    h('span', { class: 'bh-sheet', role: 'button', tabindex: '0', title: 'Fiche de la scène (double-clic)', 'aria-label': `Fiche de « ${x.name} »`, 'data-sheet': x.id,
      onclick: (e) => (e.stopPropagation(), openWizSheet(x.id)),
      onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.stopPropagation(), openWizSheet(x.id)) }, '☰');
  function renderWizSheet() {
    const root = document.getElementById('wizSceneSheet');
    if (!root || !wshId) return;
    const res = S.wiz && S.wiz.res;
    if (!res) return closeWizSheet();
    let sc = res.scenes.find((x) => x.id === wshId);
    if (!sc) {
      // la chanson a été recalculée : même section, nouvel id
      const sec = root.dataset.sec;
      sc = res.scenes.find((x) => x.sec === sec);
      if (!sc) return closeWizSheet();
      wshId = sc.id;
    }
    const idx = res.scenes.indexOf(sc);
    const bpm = sc.tempo || tempo();
    const times = res.song.filter((b) => b.scene === sc.id).reduce((a, b) => a + b.repeat, 0);
    const secs = (sc.bars * (SPB() / 4) * 60) / bpm;
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    const go = (d) => {
      const next = res.scenes[(idx + d + res.scenes.length) % res.scenes.length];
      wshId = next.id;
      if (sceneStep()) pickScene(next); // la vue suit (renderWiz redessine la fiche)
      renderWizSheet();
    };
    const head = h('header', { class: 'ssh-head' },
      h('b', { class: 'ssh-letter', style: `color:${secColor(sc.sec)}` }, String.fromCharCode(65 + (idx % 26))),
      h('b', { class: 'wsh-name' }, sc.name),
      h('span', { class: 'ssh-meta' }, `${sc.bars} mes. · ${fmt(secs)}${times ? ` · ×${times}` : ''}`),
      h('span', { class: 'spacer' }),
      res.scenes.length > 1 ? h('button', { type: 'button', class: 'ssh-nav', id: 'wshPrev', title: 'Scène précédente', 'aria-label': 'Scène précédente', onclick: () => go(-1) }, '‹') : null,
      res.scenes.length > 1 ? h('button', { type: 'button', class: 'ssh-nav', id: 'wshNext', title: 'Scène suivante', 'aria-label': 'Scène suivante', onclick: () => go(1) }, '›') : null,
      h('button', { type: 'button', class: 'ssh-nav', id: 'wshClose', title: 'Fermer (Échap)', 'aria-label': 'Fermer la fiche', onclick: closeWizSheet }, '✕'));

    // --- tempo (lecture seule)
    // durée : mêmes choix que l'étape Scènes ; une scène jouée plusieurs fois change partout
    const barChoices = BAR_CHOICES.includes(sc.bars) ? BAR_CHOICES : [...BAR_CHOICES, sc.bars].sort((a, b) => a - b);
    const tempoSec = wshSection('tempo', 'Tempo et durée', `${sc.tempo ? 'propre' : '= chanson'} · ${bpm} · ${sc.bars} mes.`,
      h('div', { class: 'ssh-row' }, h('b', { class: 'wsh-bpm' }, String(bpm)), h('span', { class: 'ssh-muted' }, 'BPM'), h('span', { class: 'spacer' }), wshLink('Tempo', ST.tempo)),
      h('div', { class: 'ssh-row ssh-bars' },
        h('span', { class: 'ssh-muted ssh-lbl' }, 'Mesures'),
        h('span', { class: 'ssh-seg', role: 'radiogroup', 'aria-label': 'Nombre de mesures de la scène' },
          ...barChoices.map((n) => h('button', { type: 'button', role: 'radio', class: n === sc.bars ? 'on' : '', 'aria-checked': String(n === sc.bars), 'data-bars': n, onclick: () => n !== sc.bars && (setSecBars(sc.sec, n), renderWizSheet()) }, String(n)))),
        h('span', { class: 'ssh-tag' }, fmt(secs))));

    // --- émotion et énergie
    const film = !!sc.film;
    const curId = S.wiz.emos[sc.sec] || sc.emotion || null;
    const cur = curId && SS.findEmotion(curId);
    const colorOf = (id) => SS.emotionColor(id);
    const pick = (id) => {
      wshEmo = false;
      if (id) S.wiz.emos[sc.sec] = id;
      else delete S.wiz.emos[sc.sec];
      renderWiz(); // la chanson se recalcule (profil de la mélodie) ; la fiche suit
      renderWizSheet();
    };
    const emoBox = film
      ? h('div', { class: 'ssh-row' }, cur ? h('i', { class: 'ssh-dot', style: `--c:${colorOf(cur.id)}` }) : null, h('span', {}, cur ? cur.label : 'sans émotion'))
      : h('div', { class: 'ssh-combo' },
          h('button', {
            type: 'button', class: 'ssh-combo-btn' + (cur ? '' : ' none'), id: 'wshEmo', 'aria-haspopup': 'listbox', 'aria-expanded': String(wshEmo), style: cur ? `--c:${colorOf(cur.id)}` : null,
            onclick: (e) => (e.stopPropagation(), (wshEmo = !wshEmo), renderWizSheet()),
          }, cur ? h('i') : null, h('span', {}, cur ? cur.label : 'Choisir une émotion'), h('b', { 'aria-hidden': 'true' }, '▾')),
          wshEmo
            ? h('div', { class: 'ssh-emo-panel', role: 'listbox', 'aria-label': 'Émotions', onclick: (e) => e.stopPropagation() },
                SS.EMOTIONS.map((e) => h('button', { type: 'button', role: 'option', class: 'ssh-emo' + (curId === e.id ? ' on' : ''), style: `--c:${colorOf(e.id)}`, 'aria-selected': String(curId === e.id), 'data-emo': e.id, onclick: () => pick(e.id) }, h('i'), e.label)),
                S.wiz.emos[sc.sec] ? h('button', { type: 'button', role: 'option', class: 'ssh-emo ssh-emo-none', onclick: () => pick(null) }, 'Celle de l’inspiration') : null)
            : null);
    let heard = null;
    let want = null;
    try {
      const m = arrModel(res);
      const x = m.scenes.find((s) => s.sec === sc.sec);
      if (x) heard = Math.round((1 + 4 * x.e) * 10) / 10;
      const b = m.bl.list.find((s) => s.sec === sc.sec);
      if (b && m.bl.bars) want = Math.round(1 + 4 * AR().target(arrCurve(), (b.start + b.bars / 2) / m.bl.bars));
    } catch (e) {
      /* pas de mesure */
    }
    const lvl = (n, val, mark, color) => h('span', { class: 'ssh-lvl wsh-lvl', style: `--c:${color}` },
      Array.from({ length: n }, (_, i) => h('i', { class: (val && i < Math.round(val) ? 'on' : '') + (mark === i + 1 ? ' meas' : '') })));
    const f1 = (x) => String(x).replace('.', ',');
    const feel = wshSection('emo', 'Émotion et énergie', h('span', {}, cur ? h('i', { class: 'ssh-dot', style: `--c:${colorOf(cur.id)}` }) : null, `${cur ? cur.label : 'sans émotion'}${heard ? ` · ${f1(heard)}/5` : ''}`),
      emoBox,
      heard ? h('div', { class: 'ssh-kv' }, h('span', {}, 'Énergie'),
        h('span', { class: 'ssh-row' }, lvl(5, heard, want, '#e5382f'), h('small', { class: 'ssh-muted', 'data-energy': heard }, `entendue ${f1(heard)}${want ? ` · voulue ${want}` : ''}`))) : null,
      h('div', { class: 'ssh-row' }, wshLink('Arrangement', ST.arr)));

    // --- accords
    const spans = sceneSpans(sc);
    const bars = Array.from({ length: sc.bars }, () => []);
    spans.forEach((sp) => {
      const b = Math.max(0, Math.min(sc.bars - 1, sp.bar != null ? sp.bar : Math.floor(sp.step / SPB())));
      if (!bars[b].includes(sp.info.name)) bars[b].push(sp.info.name);
    });
    let last = null;
    const cells = bars.map((names, i) => {
      const held = !names.length && last;
      if (names.length) last = names[names.length - 1];
      return h('button', { type: 'button', class: 'ssh-chord' + (held ? ' held' : ''), title: 'Étape Accords', onclick: () => wshGo(ST.chords, sc) }, h('small', {}, String(i + 1)), names.length ? names.join(' ') : held || '·');
    });
    const chords = wshSection('chords', 'Accords', sc.key ? SS.harmony.label(sc.key) : '', h('div', { class: 'ssh-chords' }, cells));

    // --- instruments
    let counts = {};
    try {
      counts = (arrModel(res).scenes.find((s) => s.sec === sc.sec) || {}).counts || {};
    } catch (e) {
      /* rien */
    }
    const ins = insSteps();
    let nPlay = 0;
    const rows = ins.map((T) => {
      const muted = mutedIn(sc.sec, T);
      const n = counts[T.id] || 0;
      if (!muted && n) nPlay++;
      const color = KIND_COLOR[T.kind];
      const setOff = (off) => {
        putOff(sc.sec, T, off);
        partChanged(); // la chanson se recalcule ; on l'entend dans la scène
        renderWizSheet();
      };
      return h('div', { class: 'ssh-tr' + (muted ? ' mute' : '') + (!muted && !n ? ' empty' : ''), style: `--c:${color}`, 'data-inst': T.id },
        h('span', { class: 'ssh-cl' }),
        h('button', { type: 'button', class: 'ssh-tn wsh-tn', title: `Étape ${T.name}`, onclick: () => wshGo(stepNum({ inst: T.id }), sc) },
          h('span', { class: 'ssh-tname' }, T.name), h('small', { class: 'ssh-muted ssh-small' }, muted ? 'muet dans cette scène' : n ? `${n} notes ou coups` : 'ne joue pas ici')),
        h('span', { class: 'ssh-st3' },
          h('button', { type: 'button', class: muted ? '' : 'on play', 'aria-pressed': String(!muted), onclick: () => muted && setOff(false) }, 'Joue'),
          h('button', { type: 'button', class: muted ? 'on mute' : '', 'aria-pressed': String(muted), onclick: () => !muted && setOff(true) }, 'Muet')));
    });
    const inst = wshSection('inst', 'Instruments', `${nPlay}/${ins.length} jouent`, rows);

    // --- mouvement : automations par scène, mouvements de son gardés, transitions
    const moves = [];
    ins.forEach((T) => Object.keys(autoOf(sc.sec, T)).forEach((k) => !mutedIn(sc.sec, T) && moves.push(`${T.name} · ${(((SS.AUTO_PARAMS || []).find((x) => x.id === k)) || { label: k }).label.toLowerCase()}`)));
    try {
      const kept = new Set(keptMoves());
      (arrMoves(res) || []).filter((mv) => kept.has(mv.id) && (mv.plan || []).some((x) => (res.song[x.block] || {}).scene === sc.id)).forEach((mv) => moves.push(mv.label));
    } catch (e) {
      /* pas de mouvement */
    }
    let joins = [];
    try {
      const withFx = hasRole('fx');
      joins = fxJoins(res).filter((j) => (j.from.sec === sc.sec || j.to.sec === sc.sec) && fxCount(fxEff(j), withFx) > 0);
    } catch (e) {
      /* pas d'effet */
    }
    const seenJ = new Set();
    joins.forEach((j) => !seenJ.has(j.key) && (seenJ.add(j.key), moves.push(`transition ${j.from.name} → ${j.to.name}`)));
    const move = wshSection('move', 'Mouvement', moves.length ? `${moves.length} mouvement${moves.length > 1 ? 's' : ''}` : 'aucun',
      moves.length ? h('div', { class: 'ssh-emos' }, moves.map((m) => h('span', { class: 'ssh-tag' }, m))) : h('span', { class: 'ssh-muted' }, 'Rien ne bouge dans cette scène.'),
      h('div', { class: 'ssh-row' }, wshLink('Effets et transitions', ST.fx)));

    // --- entrée et sortie
    const nameAt = (i) => {
      const b = res.song[i];
      const s = b && res.scenes.find((x) => x.id === b.scene);
      return s ? s.name : null;
    };
    const at = res.song.map((b, i) => (b.scene === sc.id ? i : -1)).filter((i) => i >= 0);
    const froms = [...new Set(at.map((i) => nameAt(i - 1) || 'début'))];
    const tos = [...new Set(at.map((i) => nameAt(i + 1) || 'fin'))];
    const trans = wshSection('trans', 'Entrée et sortie', at.length ? `${froms[0]} → ${tos[0]}` : 'pas dans l’arrangement',
      at.length
        ? h('div', { class: 'ssh-kv' }, h('span', {}, 'Depuis'), h('span', { class: 'ssh-emos' }, froms.map((x) => h('span', { class: 'ssh-tag' }, x))),
            h('span', {}, 'Vers'), h('span', { class: 'ssh-emos' }, tos.map((x) => h('span', { class: 'ssh-tag' }, x))))
        : h('span', { class: 'ssh-muted' }, 'Cette scène n’est pas dans l’arrangement.'),
      h('div', { class: 'ssh-row' }, wshLink('Scènes', ST.scenes)));

    const scroll = root.scrollTop;
    root.replaceChildren(head, tempoSec, feel, chords, inst, move, trans);
    root.scrollTop = scroll;
    root.dataset.scene = sc.id;
    root.dataset.sec = sc.sec;
  }
  /** Mise en page des étapes Accords et Mélodie : colonne des scènes à gauche, bandeau de lecture et contenu à droite. */
  function splitView(nav, ...content) {
    const box = $('#bandWiz');
    box.classList.add('bw-split');
    // la barre « Mix » (#bwTrackbar) monte dans la tête d'étape, à droite du titre
    placeBar(content.find((x) => x && x.id === 'bwTrackbar') || null);
    box.replaceChildren(h('div', { class: 'bh-wrap' }, nav, h('div', { class: 'bh-right' }, h('div', { class: 'bh-content' }, ...content.filter((x) => !x || x.id !== 'bwTrackbar')))));
  }
  /** Barre « Mix » de l'étape en cours, posée à droite du titre (renderStepHead la reprend à chaque rendu). */
  let headBar = null;
  function placeBar(bar) {
    headBar = bar;
    const slot = $('#bwHeadMix');
    if (slot) slot.replaceChildren(...(bar ? [bar] : []));
  }

  /**
   * Étape Mélodie, pour la scène choisie : titre, grille en lecture seule (accords et mélodie qui joue), puis l'onglet
   * Mélodie (js/melodypanel.js) ; l'accompagnement (Muet / Solo / volume, menu « Pistes ») est dessous.
   * Renvoie les morceaux de la page : ils sont redessinés sans toucher au panneau (refreshMelFrame).
   */
  function melScene(cols, res, sc, T) {
    const total = sc.bars * SPB();
    const pct = (x) => `${((100 * x) / total).toFixed(3)}%`;
    const spans = sceneSpans(sc);
    const spanAt = (step) => spans.find((x) => step >= x.step && step < x.step + x.len);
    const head = (cls, ...kids) => h('div', { class: 'bh-head ' + cls }, ...kids);
    const row = (cls, headEl, ...kids) => h('div', { class: 'bh-row ' + cls }, headEl, h('div', { class: 'bh-track' }, ...kids));
    // bandes des accords (repères de lecture dans toutes les lignes)
    const bands = () => spans.map((x, i) => h('i', { class: 'bh-band' + (i % 2 ? '' : ' alt'), style: `left:${pct(x.step)};width:${pct(x.len)}` }));

    const ruler = row(
      'bh-ruler',
      head('', ''),
      ...Array.from({ length: sc.bars }, (_, b) => h('span', { class: 'bh-num', style: `left:${pct(b * SPB())}` }, String(b + 1)))
    );
    const chords = row(
      'bh-chords',
      head('bh-chead', h('b', {}, 'Accords'), h('small', {}, 'degré · nom · rôle')),
      ...spans.map((x) => {
        const c = x.info;
        const narrow = x.len / total < 0.07;
        return h(
          'div',
          { class: `bh-chord role-${c.role.id}${narrow ? ' narrow' : ''}`, style: `left:${pct(x.step)};--w:${pct(x.len)}`, title: `${c.name} · ${c.numeral} — ${c.role.text}` },
          h('small', {}, c.numeral),
          h('b', {}, c.name),
          narrow ? null : h('span', { class: 'bh-role' }, c.role.label)
        );
      }),
      spans.length ? null : h('span', { class: 'bh-empty' }, 'Pas de grille d’accords pour cette scène')
    );

    // tête d'une ligne : couleur, nom, Muet / Solo et volume (une seule commande pour toute la batterie)
    const laneHead = (ids, name, sub, color) =>
      head(
        'bh-ihead',
        h('i', { class: 'bh-swatch', style: `--c:${color}` }),
        h(
          'span',
          { class: 'bh-name' },
          h('b', { title: name }, name),
          sub ? h('small', { title: sub }, sub) : null,
          h('span', { class: 'bh-ctl' }, volCtl(ids, name))
        )
      );
    const melIds = new Set([T.col.id]);
    const shown = (c) => melIds.has(c.id) || !S.hide.has(c.id);

    // batterie : une ligne par élément (coups, sans hauteur)
    const drumCols = cols.filter((c) => c.o.type === 'drum');
    const drumIds = drumCols.map((c) => c.id);
    const drums = drumCols.length && drumCols.some(shown)
      ? row(
          'bh-drums' + (drumIds.every(silenced) ? ' muted' : ''),
          laneHead(drumIds, 'Batterie', drumCols.map((c) => c.o.name).join(' · '), drumCols[0].o.color),
          ...bands(),
          ...drumCols.flatMap((c, i) => {
            const d = sc.data[c.id];
            const steps = (d && d.steps) || [];
            const y = ((i + 0.5) / drumCols.length) * 100;
            return steps.map((v, k) => (v > 0 && k < total ? h('i', { class: 'bh-hit', style: `left:${pct(k)};top:${y.toFixed(1)}%;--c:${c.o.color};opacity:${(0.45 + 0.55 * v).toFixed(2)}` }) : null)).filter(Boolean);
          })
        )
      : null;
    if (drums) drums.style.setProperty('--rows', drumCols.length);

    // instruments : notes pleines (dans l'accord) ou en creux (notes de passage)
    const lanes = cols
      .filter((c) => c.o.type !== 'drum' && shown(c))
      .map((c) => {
        const d = sc.data[c.id];
        const events = (d && d.events) || [];
        const all = events.flatMap((e) => e.notes);
        let inCount = 0;
        const notes = [];
        if (all.length) {
          const lo = Math.min(...all);
          const hi = Math.max(...all);
          const span = Math.max(1, hi - lo);
          events.forEach((e) => {
            const chord = spanAt(e.step);
            e.notes.forEach((n) => {
              const inside = !chord || chord.info.pcs.includes(((n % 12) + 12) % 12);
              if (inside) inCount++;
              notes.push(
                h('i', {
                  class: 'bh-note' + (inside ? '' : ' out'),
                  style: `left:${pct(e.step)};width:max(2px, calc(${pct(Math.min(e.len, total - e.step))} - 1px));top:calc(6px + (100% - 12px - var(--nh)) * ${((hi - n) / span).toFixed(3)})`,
                })
              );
            });
          });
        }
        const fit = all.length ? `${Math.round((100 * inCount) / all.length)} % dans l’accord` : 'ne joue pas ici';
        const el = row(
          'bh-lane' + (all.length ? '' : ' empty') + (melIds.has(c.id) ? ' mel' : '') + (silenced(c.id) ? ' muted' : ''),
          laneHead([c.id], c.o.name, fit, c.o.color),
          ...bands(),
          ...notes
        );
        el.style.setProperty('--c', c.o.color);
        el.dataset.col = c.id;
        // hauteur d'une note : plus fine quand la tessiture est large
        const range = all.length ? Math.max(...all) - Math.min(...all) + 1 : 1;
        el.style.setProperty('--nh', `${Math.max(3, Math.min(9, Math.floor(76 / range)))}px`);
        return el;
      });

    const loop = h(
      'button',
      { type: 'button', class: 'btn btn-small bh-loop', 'aria-pressed': 'false', title: `Écouter « ${sc.name} » en boucle (re-clic : arrêt)`, onclick: () => ((S.wiz.playMode = 'scene'), listenScene(sc.id)) },
      h('span', { class: 'bw-pico', html: PLAY + STOP }),
      h('span', {}, 'Écouter la scène')
    );
    const plays = res.song.reduce((a, b) => a + (b.scene === sc.id ? b.repeat : 0), 0);
    // accompagnement : replié sur une ligne (les pistes cochées dans le menu « Pistes » s'affichent dépliées)
    const accLanes = [drums, ...lanes.filter((x) => !x.classList.contains('mel'))].filter(Boolean);
    const accN = cols.filter((c) => !melIds.has(c.id) && c.o.type !== 'drum').length + (drumCols.length ? 1 : 0);
    const acc = accN
      ? h(
          'div',
          { class: 'bh-row bh-acc' },
          h(
            'button',
            { type: 'button', class: 'bh-acc-btn', id: 'bwAcc', 'aria-expanded': String(!!S.accOpen), onclick: () => ((S.accOpen = !S.accOpen), refreshMelFrame()) },
            `${S.accOpen ? '▾' : '▸'} Accompagnement · ${accN} piste${accN > 1 ? 's' : ''}`,
            h('small', {}, [drumCols.length ? 'batterie' : null, ...cols.filter((c) => !melIds.has(c.id) && c.o.type !== 'drum').map((c) => c.o.name.toLowerCase())].filter(Boolean).join(', '))
          ),
          S.accOpen ? tracksMenu(cols, melIds) : null
        )
      : null;
    const at = { 'data-scene': sc.id, 'data-bars': sc.bars, style: `--bars:${sc.bars}` };
    const board = h('div', { class: 'bh-board', ...at }, ruler, chords, ...lanes.filter((x) => x.classList.contains('mel')), h('i', { class: 'bh-ph', 'aria-hidden': 'true' }));
    const accBoard = accN || accLanes.length ? h('div', { class: 'bh-board bh-accboard', ...at }, acc, ...(S.accOpen || !melIds.size ? accLanes : []), h('i', { class: 'bh-ph', 'aria-hidden': 'true' })) : null;
    const own = !!(partOf(sc.sec, T) || {}).lead;
    return {
      sc,
      melIds,
      nav: sceneNav(res, sc, (x) => withAutoBadge(melSub(x, T), x, T), true),
      bar: trackbar(T),
      top: h('div', { class: 'bh-top', id: 'bwMelHead' }, h('h3', {}, sc.name), h('span', { class: 'bh-info' }, `${sc.bars} mesures` + (plays > 1 ? ` · jouée ${plays} fois` : '') + ` · ${SS.harmony.label(sc.key)}`), followBtn(), h('span', { class: 'spacer' }), melIds.size ? autoButton(sc, T) : null, loop),
      auto: h('div', { id: 'bwAuto', class: 'bwau-box' }, melIds.size ? autoCard(sc, T, { fit: true, copy: true, grid: true }) : null),
      board: h('div', { class: 'bh-scroll', id: 'bwMelBoard' }, board),
      src: melIds.size
        ? h(
            'div',
            { class: 'bw-melsrc' + (own ? ' own' : ''), id: 'bwMelSrc', 'data-own': String(own) },
            h('b', {}, own ? 'Mélodie générée' : 'Mélodie de l’inspiration'),
            own ? h('small', {}, `profil : ${melSub(sc, T)} · remplace celle de l’inspiration dans « ${sc.name} »`) : SS.helpTip('« Générer une mélodie » la remplace pour cette scène.', 'Mélodie'),
            playBox(sc, T, 'verse'),
            own ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwMelBack', title: 'Revenir à la mélodie de l’inspiration pour cette scène', onclick: () => backToInspiration(sc.sec) }, '↺ Inspiration') : null
          )
        : h('p', { class: 'dlg-hint', id: 'bwMelSrc' }, 'Pas de mélodie à générer.'),
      acc: accBoard ? h('div', { class: 'bh-scroll bw-melacc', id: 'bwMelAcc' }, accBoard) : null,
    };
  }

  /** Ligne de la colonne des scènes : le profil de la mélodie générée, ou « inspiration ». */
  const melKey = (T, sec) => `${T.id}|${sec}`;
  function melSub(x, T = insAt()) {
    if (mutedIn(x.sec, T)) return 'muette';
    if (!(partOf(x.sec, T) || {}).lead) return typeChanged(T) ? 'mélodie du moteur' : 'inspiration';
    if (partOf(x.sec, T).lead.how) return partOf(x.sec, T).lead.how;
    const k = melKey(T, x.sec);
    const st = k === S.wiz.melSec ? SS.melodyPanel.getState() : S.wiz.melPanel[k];
    const r = st && st.res && st.res.ok ? st.res : null;
    return r && r.profile ? r.profile.name : 'sans profil';
  }

  /** Grille d'une scène pour le panneau : des accords bout à bout sur toute sa durée (un trou est tenu par l'accord d'avant). */
  function melGrid(sc) {
    const total = sc.bars * SPB();
    const out = [];
    sceneSpans(sc)
      .filter((x) => x.step < total)
      .sort((a, b) => a.step - b.step)
      .forEach((x) => {
        const last = out[out.length - 1];
        const end = last ? last.step + last.len : 0;
        if (x.step < end) return;
        if (last) last.len += x.step - end;
        out.push({ step: last ? x.step : 0, len: last ? x.len : x.step + x.len, symbol: x.info.name });
      });
    if (out.length) out[out.length - 1].len = total - out[out.length - 1].step;
    return { spans: out, bars: sc.bars };
  }

  /** Un état du panneau par scène : on garde celui de la scène qu'on quitte, on rend celui de la scène choisie. */
  function syncMelState(sc, T) {
    const w = S.wiz;
    const k = melKey(T, sc.sec);
    if (w.melSec === k) return;
    if (w.melSec) w.melPanel[w.melSec] = SS.melodyPanel.getState();
    SS.melodyPanel.setState(w.melPanel[k] || null);
    w.melSec = k;
  }
  /** On quitte l'étape (ou l'assistant) : l'état du panneau Mélodie est rangé, le panneau repart à neuf. */
  function leaveMel() {
    const w = S.wiz;
    if (!w || w.melSec == null) return;
    w.melPanel[w.melSec] = SS.melodyPanel.getState();
    w.melSec = null;
    SS.melodyPanel.setState(null);
    SS.melodyPanel.stop();
  }

  /** Le panneau a composé (ou effacé) une mélodie : elle devient celle de la scène dans la chanson, et on l'entend. */
  function melResult(sec, res, T) {
    if (!S.wiz || (res && !res.ok)) return;
    putPart(sec, T, { lead: res ? { events: SS.melody.toEvents(res).map(({ step, len, notes, vel }) => ({ step, len, notes, vel })) } : undefined });
    if (S.wiz.melMount) return void (S.wiz.melDirty = true); // pendant l'affichage : la page est redessinée ensuite
    afterLead(sec);
  }
  function afterLead(sec, listen = true) {
    wizSong();
    if (!melStep()) return;
    refreshMelFrame();
    if (!listen) return;
    const sc = S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === sec);
    if (L.mode) relisten();
    else if (sc) playScene(sc.id);
    markListen();
  }
  /** « ↺ Inspiration » : la scène rejoue la mélodie de l'inspiration ; le panneau garde ses réglages, sans proposition. */
  function backToInspiration(sec) {
    const T = insAt();
    putPart(sec, T, { lead: undefined });
    SS.melodyPanel.setState({ ...SS.melodyPanel.getState(), res: null, resultSource: null, variant: null, variantN: 0 });
    S.wiz.melPanel[melKey(T, sec)] = SS.melodyPanel.getState();
    renderHarmony(T);
    relisten();
    if (!L.mode) playScene(S.wiz.hscene);
    markListen();
  }

  /** Redessine ce qui entoure le panneau (nav, grille, source, accompagnement) sans le remonter. */
  function refreshMelFrame() {
    const { cols, res } = wizSong();
    const box = $('#bandWiz');
    if (!res || !$('#bwMelBoard', box) || (S.wiz.mtab || 'mel') !== 'mel') return renderHarmony(insAt());
    const f = melScene(cols, res, curScene(res), insAt());
    $('.bh-scenes', box).replaceWith(f.nav);
    placeBar(f.bar);
    ['top:#bwMelHead', 'board:#bwMelBoard', 'auto:#bwAuto', 'src:#bwMelSrc', 'acc:#bwMelAcc'].forEach((x) => {
      const [k, q] = x.split(':');
      const old = $(q, box);
      if (old && f[k]) old.replaceWith(f[k]);
      else if (old) old.remove();
    });
    melGoLabel(f.sc.sec);
    syncMelScroll();
    markListen();
  }
  const melGoLabel = (sec) => {
    const go = $('#bwMelGo');
    if (go) go.textContent = (partOf(sec, insAt()) || {}).lead ? '🎲 Une autre' : 'Générer une mélodie';
  };

  /* ---------- Développer le motif / Section qui contraste (sous-onglets de l'étape Mélodie) ----------
   * SS.develop écrit, à partir d'un motif de 2 mesures de la mélodie de la scène, quatre suites pour finir la phrase,
   * ou trois mélodies pour une autre scène. Essai A/B (S.wiz.devAb = { tab, from, sec, key, label, why, how, events, on }) :
   * partsEff fait entendre B, « Garder B » écrit la mélodie de la scène (parts[sec].inst[T].lead). */
  const DV = () => SS.develop;
  const DV_PART = { motif: 'ton motif', suite: 'suite', contraste: 'contraste' };
  function sceneChordAt(sc) {
    const H = HM();
    const gch = gridOf(sc).map((x) => ({ step: x.step, len: x.len, c: chordOf(sc.key, x) }));
    return (st) => {
      const x = gch.find((y) => st >= y.step && st < y.step + y.len);
      return x ? H.voice(x.c, 60).map(H.pcOf) : null;
    };
  }
  const scalePcs = (k) => HM().scale(k).map((d) => d.pc);
  /** Notes de la mélodie T dans la scène (une par attaque, la plus haute), telles qu'elles jouent sans l'essai. */
  function devNotes(sc, T) {
    const dv = S.wiz.devAb;
    if (dv && dv.on && dv.sec === sc.sec && dv.base) return dv.base;
    return (((sc.data[T.col.id] || {}).events) || []).filter((e) => e.notes && e.notes.length).map((e) => ({ step: e.step, len: e.len, midi: Math.max(...e.notes), vel: e.vel ?? 0.8 }));
  }
  /** Petit rouleau : bandes d'accords, mesures, notes (classe par note). */
  function devRoll(sc, notes, { cls = () => '', mark = null, id = null, mini = false } = {}) {
    const total = sc.bars * SPB();
    const pct = (x) => `${((100 * x) / total).toFixed(3)}%`;
    const ms = notes.map((x) => x.midi);
    const lo = Math.min(...ms, 60) - 1;
    const hi = Math.max(...ms, 72) + 1;
    const H = mini ? 44 : 96;
    const top = mini ? 4 : 26;
    return h(
      'div',
      { class: 'bwhz-roll bwdv-roll' + (mini ? ' mini' : ''), id },
      mark ? h('i', { class: 'bwdv-mark', style: `left:${pct(mark[0])};width:${pct(mark[1] - mark[0])}` }) : null,
      ...(mini ? [] : gridOf(sc).map((x) => h('div', { class: 'bwhz-band role-' + chordOf(sc.key, x).role.id, style: `left:${pct(x.step)};width:${pct(x.len)}` }, chordOf(sc.key, x).name))),
      ...Array.from({ length: sc.bars - 1 }, (_, b) => h('i', { class: 'bwhz-bl' + ((b + 1) % 2 ? ' odd' : ''), style: `left:${pct((b + 1) * SPB())}` })),
      ...notes.map((x, i) => h('span', { class: 'bwhz-n bwdv-n ' + cls(x, i), style: `left:${pct(x.step)};width:calc(${pct(x.len)} - 1px);top:${(top + ((hi - x.midi) / Math.max(1, hi - lo)) * H).toFixed(1)}px` }))
    );
  }
  function startDev(tab, from, target, T, p, base) {
    S.wiz.devAb = { tab, from: from.sec, sec: target.sec, key: T.key, label: p.title, why: p.why, how: tab === 'dev' ? `motif développé · ${p.title.toLowerCase()}` : `contraste · ${p.title.toLowerCase()}`, events: p.events, base, id: p.id, on: true };
    wizSong();
    renderWiz();
    const now = S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === target.sec);
    if (now && !(L.mode === 'scene' && L.sec === target.sec && !L.paused)) playScene(now.id);
  }
  function devAbBar(hint) {
    const t = S.wiz.devAb;
    if (!t) return h('p', { class: 'dlg-hint', id: 'bwDevHint', 'data-helpify': true }, hint);
    const T = insSteps().find((x) => x.key === t.key);
    const flip = (on) => ((t.on = on), wizSong(), relisten(), renderWiz());
    const name = (S.wiz.res.scenes.find((x) => x.sec === t.sec) || {}).name || t.sec;
    return h(
      'div',
      { class: 'bwc-ab on', id: 'bwDevAb' },
      h('span', { class: 'bh-lbl' }, 'Essai'),
      h('b', {}, `${name} · ${t.label}`),
      h(
        'span',
        { class: 'segmented', role: 'radiogroup', 'aria-label': 'Version à l’écoute' },
        h('button', { type: 'button', role: 'radio', id: 'bwDevA', class: t.on ? '' : 'active', 'aria-checked': String(!t.on), onclick: () => flip(false) }, 'A · avant'),
        h('button', { type: 'button', role: 'radio', id: 'bwDevB', class: t.on ? 'active' : '', 'aria-checked': String(t.on), onclick: () => flip(true) }, 'B · essai')
      ),
      h('span', { class: 'dlg-hint' }, `La scène « ${name} » tourne en boucle.`),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn btn-small', id: 'bwDevCancel', onclick: () => ((S.wiz.devAb = null), wizSong(), relisten(), renderWiz()) }, 'Garder A'),
      h(
        'button',
        {
          type: 'button', class: 'btn btn-small btn-accent', id: 'bwDevKeep',
          onclick: () => {
            S.wiz.devAb = null;
            if (T) {
              putOff(t.sec, T, false);
              putPart(t.sec, T, { lead: { events: t.events.map((e) => ({ ...e, notes: [...e.notes] })), how: t.how } });
            }
            wizSong();
            relisten();
            renderWiz();
          },
        },
        'Garder B'
      )
    );
  }
  function devTab(sc, T, tab) {
    const notes = devNotes(sc, T);
    const pairs = DV().motifBars(notes, sc.bars);
    if (!pairs.length)
      return h('div', { class: 'bwhz-empty', id: 'bwDev' }, h('b', {}, 'Pas de motif dans cette scène.'), h('span', {}, 'Il faut au moins deux notes sur deux mesures : choisis une scène où la mélodie chante, ou génère-la dans l’onglet Mélodie.'));
    if (!S.wiz.dev || S.wiz.dev.sec !== sc.sec) S.wiz.dev = { sec: sc.sec, bar: pairs[0], form: 'aaba', target: null };
    const st = S.wiz.dev;
    if (!pairs.includes(st.bar)) st.bar = pairs[0];
    const t = S.wiz.devAb;
    const seg = (items, cur, set, label, id) =>
      h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': label, id }, ...items.map(([v, l]) => h('button', { type: 'button', role: 'radio', 'data-v': String(v), class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), disabled: t ? true : null, onclick: () => set(v) }, l)));
    const motifPick = h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Motif'), seg(pairs.map((b) => [b, `mesures ${b + 1}-${b + 2}`]), st.bar, (v) => ((st.bar = v), renderWiz()), 'Motif choisi', 'bwDevBar'));
    const mark = [st.bar * SPB(), st.bar * SPB() + 2 * SPB()];
    const inMotif = (x) => x.step >= mark[0] && x.step < mark[1];
    const pcs = scalePcs(sc.key);
    if (tab === 'dev') {
      const props = DV().continuations(notes, { pcs, chordAt: sceneChordAt(sc), bars: sc.bars, bar: st.bar, form: st.form });
      const viewP = t ? props.find((p) => p.id === t.id) : null;
      const shown = viewP && t.on ? viewP.events.map((e) => ({ step: e.step, len: e.len, midi: e.notes[0] })) : notes;
      const phraseBars = sc.bars >= 8 ? 8 : Math.floor(sc.bars / 2) * 2;
      const head = h(
        'div',
        { class: 'bwhz-head' },
        motifPick,
        h('span', { class: 'spacer' }),
        sc.bars >= 8 ? h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Phrase'), seg(DV().FORMS.map((f) => [f.id, f.label]), st.form, (v) => ((st.form = v), renderWiz()), 'Forme de la phrase', 'bwDevForm')) : null
      );
      const form = DV().FORMS.find((f) => f.id === st.form);
      const mel = h(
        'div',
        { class: 'bwhz-mel' },
        h('div', { class: 'bwhz-mhead' }, h('b', {}, `Ta phrase · ${sc.name}`), h('span', { class: 'bh-info' }, viewP && t.on ? `B : ${viewP.title.toLowerCase()} · motif en mesures 1-2` : `motif choisi : mesures ${st.bar + 1} et ${st.bar + 2} · l’assistant écrit la suite de la phrase de ${phraseBars} mesures` + (sc.bars > phraseBars ? `, répétée sur les ${sc.bars}` : ''))),
        devRoll(sc, shown, { id: 'bwDevRoll', mark: viewP && t.on ? [0, 2 * SPB()] : mark, cls: (x) => (viewP && t.on ? (x.step < 2 * SPB() ? 'mot' : 'new') : inMotif(x) ? 'mot' : '') }),
        h('div', { class: 'bwhz-legend' }, h('span', {}, h('i', { class: 'bwhz-sw bwdv-sw mot' }), 'ton motif'), h('span', {}, h('i', { class: 'bwhz-sw bwdv-sw new' }), 'suite proposée (B)'), h('span', {}, h('i', { class: 'bwhz-sw' }), 'mélodie actuelle'), sc.bars >= 8 ? h('span', { class: 'bh-info' }, `forme : ${form.text}`) : null)
      );
      const cards = props.map((p) => {
        const trying = t && t.id === p.id;
        const ns = p.events.filter((e) => e.step < phraseBars * SPB()).map((e) => ({ step: e.step, len: e.len, midi: e.notes[0] }));
        return h(
          'div',
          { class: 'bwhz-card bwdv-card' + (trying ? ' trying on' : ''), 'data-dev': p.id },
          h('header', {}, h('b', {}, p.title), p.form ? h('small', {}, p.parts.map((x) => DV_PART[x]).join(' · ')) : null),
          devRoll({ ...sc, bars: phraseBars }, ns, { mini: true, cls: (x) => (x.step < 2 * SPB() ? 'mot' : 'new') }),
          h('p', { class: 'bwdv-why' }, p.why),
          h('div', { class: 'bwhz-foot' }, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn btn-small' + (trying ? ' btn-accent' : ''), 'data-devab': p.id, onclick: () => startDev('dev', sc, sc, T, p, notes) }, trying ? '▶ À l’essai' : '▶ Essai A/B'))
        );
      });
      return h('div', { class: 'bwhz bwdv', id: 'bwDev' }, head, mel, h('div', { class: 'bwhz-cards bwdv-cards' }, ...cards), devAbBar('Lance l’essai d’une suite : la scène tourne en boucle, tu passes de A (la mélodie actuelle) à B (le motif développé), puis tu gardes celle que tu préfères.'));
    }
    // Section qui contraste : une autre scène, écrite à partir du motif de celle-ci
    const others = S.wiz.res.scenes.filter((x) => x.sec !== sc.sec && x.bars >= 2);
    if (!others.length) return h('div', { class: 'bwhz-empty', id: 'bwDev' }, h('b', {}, 'Une seule scène dans la chanson.'), h('span', {}, 'Ajoute une scène à l’étape Scènes pour lui écrire une mélodie qui contraste.'));
    const target = others.find((x) => x.sec === st.target) || others.find((x) => /chorus|refrain/i.test(x.sec + x.name)) || others[0];
    st.target = target.sec;
    const props = DV().contrast(notes, { pcs, toPcs: scalePcs(target.key), chordAt: sceneChordAt(target), bars: target.bars, bar: st.bar });
    const viewP = t ? props.find((p) => p.id === t.id) : null;
    const tNotes = viewP && t.on ? viewP.events.map((e) => ({ step: e.step, len: e.len, midi: e.notes[0] })) : devNotes(target, T);
    const muted = mutedIn(target.sec, T);
    const head = h(
      'div',
      { class: 'bwhz-head' },
      motifPick,
      h('span', { class: 'spacer' }),
      h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Scène à écrire'), seg(others.map((x) => [x.sec, x.name]), target.sec, (v) => ((st.target = v), renderWiz()), 'Scène à écrire', 'bwDevTarget'))
    );
    const src = h('div', { class: 'bwhz-mel' }, h('div', { class: 'bwhz-mhead' }, h('b', {}, `Ton motif · ${sc.name}`), h('span', { class: 'bh-info' }, `mesures ${st.bar + 1} et ${st.bar + 2}`)), devRoll(sc, notes, { mark, cls: (x) => (inMotif(x) ? 'mot' : '') }));
    const dst = h(
      'div',
      { class: 'bwhz-mel' },
      h('div', { class: 'bwhz-mhead' }, h('b', {}, `${target.name}`), h('span', { class: 'bh-info' }, viewP && t.on ? `B : ${viewP.title.toLowerCase()}` : muted ? 'la mélodie est muette dans cette scène : « Garder B » la fera chanter' : 'mélodie actuelle')),
      devRoll(target, tNotes, { id: 'bwDevRoll', cls: () => (viewP && t.on ? 'new' : '') })
    );
    const cards = props.map((p) => {
      const trying = t && t.id === p.id;
      return h(
        'div',
        { class: 'bwhz-card bwdv-card' + (trying ? ' trying on' : ''), 'data-dev': p.id },
        h('header', {}, h('b', {}, p.title)),
        devRoll(target, p.events.map((e) => ({ step: e.step, len: e.len, midi: e.notes[0] })), { mini: true, cls: () => 'new' }),
        h('p', { class: 'bwdv-why' }, p.why),
        h('div', { class: 'bwhz-foot' }, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn btn-small' + (trying ? ' btn-accent' : ''), 'data-devab': p.id, onclick: () => startDev('con', sc, target, T, p, null) }, trying ? '▶ À l’essai' : '▶ Essai A/B'))
      );
    });
    return h('div', { class: 'bwhz bwdv', id: 'bwDev' }, head, src, dst, h('div', { class: 'bwhz-cards bwdv-cards' }, ...cards), devAbBar(`Lance l’essai d’une mélodie : « ${target.name} » tourne en boucle, tu passes de A (sa mélodie actuelle) à B (la proposition), puis tu gardes celle que tu préfères.`));
  }

  function renderHarmony(T = insAt()) {
    const { cols, res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const sc = curScene(res);
    const mtab = S.wiz.mtab || 'mel';
    if (S.wiz.devAb && (S.wiz.devAb.key !== T.key || S.wiz.devAb.tab !== mtab || S.wiz.devAb.from !== sc.sec)) {
      S.wiz.devAb = null; // un essai ne suit pas d'une scène ou d'un onglet à l'autre
      wizSong();
      relisten();
      return renderHarmony(T);
    }
    const MT = [['mel', 'Mélodie'], ['dev', 'Développer le motif'], ['con', 'Section qui contraste']];
    const tabs = h('div', { class: 'bwc-tabs', role: 'tablist', 'aria-label': 'Étape Mélodie' }, ...MT.map(([id, label]) => h('button', { type: 'button', role: 'tab', id: 'bwMTab-' + id, class: mtab === id ? 'on' : '', 'aria-selected': String(mtab === id), onclick: () => ((S.wiz.mtab = id), (S.wiz.devAb = null), wizSong(), renderWiz()) }, label)));
    if (mtab !== 'mel') {
      leaveMel();
      const f = melScene(cols, res, sc, T);
      splitView(f.nav, f.bar, h('main', { class: 'bh-main bw-mel' }, tabs, f.top, devTab(sc, T, mtab)));
      return;
    }
    syncMelState(sc, T);
    const f = melScene(cols, res, sc, T);
    const panel = h('div', { class: 'bw-melpanel', id: 'bwMelPanel' });
    splitView(f.nav, f.bar, h('main', { class: 'bh-main bw-mel' }, tabs, f.top, f.board, f.auto, f.src, f.melIds.size ? panel : null, f.acc));
    syncMelScroll();
    if (!f.melIds.size) return;
    const sec = sc.sec;
    const fresh = () => (S.wiz && S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === sec)) || sc;
    const go = h('button', { type: 'button', class: 'btn btn-accent', id: 'bwMelGo', onclick: () => SS.melodyPanel.compose(true) }, 'Générer une mélodie');
    const varB = h('button', { type: 'button', class: 'btn', id: 'bwMelVarB', disabled: true, onclick: () => SS.melodyPanel.variantB() }, 'Variante B');
    S.wiz.melMount = true;
    SS.melodyPanel.show({
      box: panel, leadOpts: melodyTrackOpts, preferSceneKey: true, sharedGrid: true, hideTrack: true, noListen: true, noScroll: true, timeSig: [4, 4],
      sceneKey: () => fresh().key,
      sceneEmotion: () => fresh().emotion || null,
      gridData: () => melGrid(fresh()),
      actions: h('div', { class: 'bw-melbtns' }, go, varB),
      buttons: { variant: varB },
      onResult: (r) => melResult(sec, r, T),
    });
    S.wiz.melMount = false;
    melGoLabel(sec);
    if (S.wiz.melDirty) {
      S.wiz.melDirty = false;
      afterLead(sec, false);
    }
  }

  /* ---------- Étape Accords : la grille de chaque scène ----------
   * La grille ({ step, len, degree, type, acc }, en pas de double-croche, degrés dans la tonalité
   * de la scène) : changer de tonalité garde les degrés. Tant qu'on n'y touche pas, c'est celle de l'inspiration.
   * Elle couvre toute la scène : un trou est tenu par l'accord d'avant (comme à l'écoute).
   */
  const HM = () => SS.harmony;
  const SNAPS = [['bar', 'à la mesure', 16], ['half', 'à la demi-mesure', 8], ['beat', 'au temps', 4]];
  /** Pas de l'aimant dans la mesure de la chanson (demi-mesure : la moitié des temps, sinon la mesure). */
  const snapLen = (id) => (id === 'bar' ? SPB() : id === 'half' ? ((SPB() / BEAT()) % 2 ? SPB() : SPB() / 2) : BEAT());
  const snapUnit = () => snapLen((SNAPS.find((x) => x[0] === S.wiz.snap) || SNAPS[2])[0]);
  const GFAMS = [
    { id: 'repos', title: 'Repos', sub: 'on s’y pose' },
    { id: 'prep', title: 'Préparation', sub: 'on s’éloigne' },
    { id: 'color', title: 'Couleur du mode', sub: 'sa note caractéristique' },
    { id: 'tension', title: 'Tension', sub: 'appelle le retour' },
  ];
  let gridAdv = false; // palette : Simple ou Avancé (7, 9, sus…)

  /** Grille de l'inspiration pour une scène (accords du plan, lus dans la tonalité de la scène). */
  function specGrid(sc) {
    const sec = spec() && specEff().sections[sc.sec];
    if (!sec || (!sec.grid && !sec.chords)) return [];
    try {
      // reprise : les accords tapés ; sinon les degrés du plan (js/bandsong.js, sceneGrid : la grille que reçoit la scène créée)
      return BS().sceneGrid(sec.grid, sec.grid ? null : BS().spansOf(sec, sc.key, sc.bars), sc.key, sc.bars);
    } catch (e) {
      return [];
    }
  }
  function gridOf(sc) {
    const pv = S.wiz.insp && S.wiz.insp.preview;
    if (pv && pv.sec === sc.sec) return pv.grid; // la proposition qu'on écoute (fenêtre d'inspiration)
    const ab = abOn(sc.sec);
    if (ab) return ab.grid; // essai A/B : la version B à l'écoute
    return S.wiz.grids[sc.sec] || specGrid(sc);
  }
  /** Essai A/B en cours sur cette scène, version B à l'écoute (sinon null). */
  const abOn = (sec) => (S.wiz.ab && S.wiz.ab.sec === sec && S.wiz.ab.on && S.wiz.step === ST.chords ? S.wiz.ab : null);
  /** Pédales affichées : celles de l'essai B s'il est à l'écoute, sinon celles de la scène. */
  const pedsOf = (sec) => {
    const a = abOn(sec);
    return (a && (a.peds || (a.lead ? [] : null))) || S.wiz.peds[sec] || [];
  };
  const fillGrid = (list, total) => HM().gridFill(list, total); // js/harmony.js : commun avec la piste Accords et bandsong
  /** Modifie la grille de la scène (copie de celle de l'inspiration au premier changement). */
  function editGrid(sc, fn) {
    if (S.wiz.ab && S.wiz.ab.sec === sc.sec) S.wiz.ab = null; // on retouche la version A : l'essai s'arrête
    const g = gridOf(sc).map((c) => ({ ...c }));
    const keep = fn(g);
    const out = fillGrid(g, sc.bars * SPB());
    S.wiz.grids[sc.sec] = out;
    if (keep) S.wiz.gsel = out.indexOf(out.find((c) => c.step === keep.step)) ;
    else if (S.wiz.gsel != null && !out[S.wiz.gsel]) S.wiz.gsel = null;
    renderWiz();
  }
  const gridPut = (g, chord) => HM().gridPut(g, chord);
  /** Durée d'un accord : plus long, il prend sur les suivants ; plus court, le suivant commence plus tôt. */
  function setChordLen(sc, i, len) {
    editGrid(sc, (g) => HM().gridSetLen(g, i, len, sc.bars * SPB()));
  }
  const chordOf = (key, c) => HM().gridChord(key, c.degree, c.type, c.acc || 0, c.bass || 0);
  /** Classe de hauteur d'une pédale ({ semi } : demi-tons au-dessus de la tonique de la scène, comme scene.grid.pedals). */
  const pedPc = (key, ped) => (HM().scale(key)[0].pc + ped.semi) % 12;
  /** Modifie les pédales de la scène ; fn rend la pédale à garder sélectionnée (ou rien). */
  function editPeds(sc, fn) {
    const l = (S.wiz.peds[sc.sec] || []).map((x) => ({ ...x }));
    const keep = fn(l);
    l.sort((a, b) => a.step - b.step);
    if (l.length) S.wiz.peds[sc.sec] = l;
    else delete S.wiz.peds[sc.sec];
    S.wiz.psel = keep && l.includes(keep) ? l.indexOf(keep) : null;
    S.wiz.gsel = null;
    renderWiz();
  }
  /** Fait entendre un accord sur la nappe (ou le clavier) du groupe. */
  function hearChord(c, elx) {
    const proj = listenProject();
    const pref = ['pad', 'keys', 'strings', 'guitar', 'arpchord'];
    const t = proj && (pref.map((r) => proj.tracks.find((x) => x.band && x.band.key.split(':')[0] === r)).find(Boolean) || proj.tracks.find((x) => x.type !== 'drum'));
    if (!t) return;
    SS.audio.preview(t, HM().voice(c, 60), 0.9);
    if (elx) {
      elx.classList.add('sounding');
      setTimeout(() => elx.classList.remove('sounding'), 450);
    }
  }
  /** Tonalité d'une scène : la nouvelle garde les degrés de la grille. */
  function setSceneKey(sc, k) {
    if (!S.wiz.grids[sc.sec]) S.wiz.grids[sc.sec] = specGrid(sc); // les accords gardent leurs degrés
    S.wiz.keys[sc.sec] = k;
    renderWiz();
  }

  /* ---------- Guide du mode, grilles de la tonalité, essais A/B ---------- */
  const AB_IDS = ['seventh', 'sus2', 'mode', 'avoid', 'pedal', 'borrow', 'secdom'];
  /** Une ligne : la note caractéristique du mode, ce qu'il faut faire entendre et une boucle d'essai (guide MusicEmotion). */
  function modeGuide(k) {
    const H = HM();
    const md = H.MODES.find((m) => m.id === k.mode) || {};
    const g = SS.MODE_GUIDE && SS.MODE_GUIDE[k.mode];
    const loop = g && SS.modeLoop(k.mode, k.tonic);
    const parts = [];
    if (md.color != null && md.colorText) parts.push(h('span', {}, 'Note caractéristique : ', h('b', {}, md.colorText)));
    else if (k.mode === 'major') parts.push(h('span', {}, 'La dominante attire vers la tonique.'));
    else if (k.mode === 'harmonic') parts.push(h('span', {}, 'La sensible tire vers la tonique : tension, drame.'));
    if (g) parts.push(h('span', {}, `À faire entendre : ${g.hear}.`), h('span', {}, g.tip));
    if (!parts.length) return null;
    return h(
      'div',
      { class: 'bwc-guide', id: 'bwGuide' },
      h('span', { class: 'bh-lbl' }, H.label(k)),
      ...parts,
      loop && loop.grid.length
        ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwModeLoop', title: 'Poser la boucle d’essai du mode sur la scène (↺ Inspiration pour revenir)', onclick: () => setGridFrom(curSceneOf(), loop.grid) }, `Boucle d’essai : ${loop.chords.map((c) => c.name).join(' – ')}`)
        : null
    );
  }
  const curSceneOf = () => curScene(wizSong().res);
  /** Remplace la grille de la scène par une suite d'accords répétée ({ degree, type, acc, bars? }), sans pédale. */
  function setGridFrom(sc, seq) {
    delete S.wiz.peds[sc.sec];
    S.wiz.psel = null;
    const g = fitProposal({ grid: seq }, sc.bars);
    editGrid(sc, (gg) => void gg.splice(0, gg.length, ...g));
  }
  /** Grilles de la tonalité (catalogue js/harmony.js PROGRESSIONS) : un accord par mesure. */
  function progSelect(sc, k) {
    const list = HM().progressions(k);
    if (!list.length) return null;
    return h(
      'select',
      {
        id: 'bwProg', class: 'bwc-prog', 'aria-label': 'Grilles de la tonalité', style: 'width:240px;flex:0 1 240px',
        onchange: (e) => {
          const pr = list[+e.target.value];
          if (pr) setGridFrom(sc, pr.seq.map(([degree, type, acc]) => ({ degree, type, acc: acc || 0 })));
        },
      },
      h('option', { value: '', selected: true }, 'Grilles de la tonalité…'),
      ...list.map((pr, i) => h('option', { value: i }, `${pr.chords.map((c) => c.name).join(' – ')} · ${pr.label}${pr.style ? ' · ' + pr.style : ''}`))
    );
  }
  /** Essai A/B : la même scène avec un seul changement (septièmes, sus2…), à comparer en boucle avant de le garder. */
  function startAb(sc, id) {
    const k = sc.key;
    const base = S.wiz.grids[sc.sec] || specGrid(sc);
    const r = HM().transformGrid(id, base, k, sc.bars * SPB());
    const tr = HM().TRANSFORMS.find((x) => x.id === id);
    if (!r.changed) return app.toast(`« ${tr.label} » ne change rien ici (aucun accord concerné).`);
    S.wiz.ab = { sec: sc.sec, id, grid: r.grid, peds: r.pedals || null, on: true };
    S.wiz.gsel = null;
    S.wiz.psel = null;
    renderWiz();
    const now = S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === sc.sec);
    if (now && !(L.mode === 'scene' && L.sec === sc.sec && !L.paused)) playScene(now.id);
  }
  function abBar(sc) {
    const ab = S.wiz.ab && S.wiz.ab.sec === sc.sec && S.wiz.ab;
    const H = HM();
    if (!ab)
      return h(
        'div',
        { class: 'bwc-ab', id: 'bwAb' },
        h('span', { class: 'bh-lbl' }, 'Essai A/B'),
        ...AB_IDS.map((id) => {
          const tr = H.TRANSFORMS.find((x) => x.id === id);
          return h('button', { type: 'button', class: 'chip', 'data-ab': id, title: tr.text, onclick: () => startAb(sc, id) }, tr.label);
        })
      );
    const tr = H.TRANSFORMS.find((x) => x.id === ab.id) || {};
    const flip = (on) => ((ab.on = on), renderWiz());
    return h(
      'div',
      { class: 'bwc-ab on', id: 'bwAb' },
      h('span', { class: 'bh-lbl' }, 'Essai'),
      h('b', {}, ab.label || tr.label),
      h(
        'span',
        { class: 'segmented', role: 'radiogroup', 'aria-label': 'Version à l’écoute' },
        h('button', { type: 'button', role: 'radio', id: 'bwAbA', class: ab.on ? '' : 'active', 'aria-checked': String(!ab.on), onclick: () => flip(false) }, 'A · avant'),
        h('button', { type: 'button', role: 'radio', id: 'bwAbB', class: ab.on ? 'active' : '', 'aria-checked': String(ab.on), onclick: () => flip(true) }, 'B · essai')
      ),
      h('span', { class: 'dlg-hint' }, 'La scène tourne en boucle : passe de A à B pendant l’écoute.'),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn btn-small', id: 'bwAbCancel', onclick: () => ((S.wiz.ab = null), renderWiz()) }, 'Garder A'),
      h(
        'button',
        {
          type: 'button', class: 'btn btn-small btn-accent', id: 'bwAbKeep',
          onclick: () => {
            S.wiz.grids[sc.sec] = ab.grid;
            if (ab.peds) S.wiz.peds[sc.sec] = ab.peds;
            else if (ab.lead) delete S.wiz.peds[sc.sec]; // harmonisation : la nouvelle grille n'a pas de pédale
            // harmonisation : la mélodie reste celle qu'on a harmonisée (elle devient la mélodie imposée de la scène)
            const T = ab.lead && insSteps().find((x) => x.key === ab.lead.key);
            if (T && !(partOf(sc.sec, T) || {}).lead) putPart(sc.sec, T, { lead: { events: ab.lead.events } });
            S.wiz.ab = null;
            renderWiz();
          },
        },
        'Garder B'
      )
    );
  }

  /**
   * Vérifier : la grille de la scène (centre, cadences, fin, emprunts) et la mélodie de chaque
   * instrument mélodique sur cette grille (notes exposées, tessiture, fin… : SS.melody.checkMelody).
   */
  const CK_ICON = { ok: '✓', warn: '!', tip: '•', info: 'i' };
  function checksBox(sc, g, forceOpen = false) {
    const H = HM();
    const k = sc.key;
    const gch = g.map((x) => ({ step: x.step, len: x.len, c: chordOf(k, x) }));
    const chordAt = (st) => {
      const x = gch.find((y) => st >= y.step && st < y.step + y.len);
      return x ? { pcs: H.voice(x.c, 60).map(H.pcOf), name: x.c.name } : null;
    };
    const list = (items) => h('ul', { class: 'hm-checks2' }, ...items.map((r) => h('li', { class: 'k-' + r.kind }, h('span', { class: 'ck' }, CK_ICON[r.kind] || '•'), h('div', {}, r.text, r.hint ? h('small', {}, r.hint) : null))));
    const mels = insSteps()
      .filter((T) => T.kind === 'melody' && !mutedIn(sc.sec, T))
      .map((T) => ({ T, r: SS.melody.checkMelody({ events: ((sc.data[T.col.id] || {}).events) || [], chordAt, key: k, spb: SPB(), beat: BEAT() }) }));
    const gridItems = H.gridChecks(k, gch);
    // la scène change de tonalité par rapport à celle d'avant : le changement est-il confirmé ? (js/keychange.js)
    const pv = S.wiz.res && kcPrev(S.wiz.res, sc);
    const keyItems = pv ? SS.keyChange.confirmChecks({ prevKey: pv.sc.key, key: k, grid: g, prevGrid: gridOf(pv.sc) }) : [];
    const warns = gridItems.concat(...mels.map((m) => m.r.items)).filter((i) => i.kind === 'warn').length;
    const open = forceOpen || !!S.wiz.ckOpen;
    return h(
      'details',
      { class: 'bwc-checks', id: 'bwChecks', open: open || null, ontoggle: (e) => (S.wiz.ckOpen = e.target.open) },
      h('summary', {}, h('b', {}, 'Vérifier la scène'), h('span', { class: 'hm-pill ' + (warns ? 'warn' : 'ok') }, warns ? `${warns} à vérifier` : 'rien à signaler')),
      h('div', { class: 'bwc-ck-cols' },
        h('div', { class: 'hm-vsec' }, h('h5', {}, 'Accords'), gridItems.length ? list(gridItems) : h('p', { class: 'hm-muted' }, 'Pas d’accords dans cette scène.')),
        keyItems.length ? h('div', { class: 'hm-vsec', id: 'bwCkKey' }, h('h5', {}, 'Changement de tonalité'), list(keyItems)) : null,
        ...(mels.length
          ? mels.map(({ T, r }) => h('div', { class: 'hm-vsec' }, h('h5', {}, `Mélodie · ${T.name}`, r.stats ? h('small', {}, ` ${r.stats.notes} notes`) : null), r.items.length ? list(r.items) : h('p', { class: 'hm-muted' }, 'Trop peu de notes pour juger.')))
          : [h('div', { class: 'hm-vsec' }, h('h5', {}, 'Mélodie'), h('p', { class: 'hm-muted' }, 'Pas de mélodie dans cette scène.'))])
      )
    );
  }

  /* ---------- Harmoniser la mélodie (sous-onglet de l'étape Accords) ----------
   * Trois grilles contrastées pour la mélodie de la scène (SS.harmony.harmonize), chacune expliquée, à écouter en essai A/B.
   * Pendant l'essai, la mélodie est figée (partsEff) ; « Garder B » écrit la grille et garde cette mélodie pour la scène. */
  const HZ_SLOTS = [[16, '1 par mesure'], [8, '2 par mesure'], [32, '1 toutes les 2 mesures']];
  /** Créneaux d'accords dans la mesure de la chanson (« 2 par mesure » seulement si la mesure se coupe en deux temps égaux). */
  const hzSlots = () => HZ_SLOTS.map(([v, l]) => [v === 16 ? SPB() : v === 32 ? 2 * SPB() : (SPB() / BEAT()) % 2 ? null : SPB() / 2, l]).filter(([v]) => v);
  const HZ_ROLES = { chord: 'note de l’accord', pass: 'passage', tension: 'tension (9e, quarte, 7e…)', clash: 'frottement à vérifier' };
  /** Instruments Mélodie qui chantent dans la scène, avec leurs notes ({ step, len, midi : la plus haute }). */
  function harmMelodies(sc) {
    return insSteps()
      .filter((T) => T.kind === 'melody' && !mutedIn(sc.sec, T))
      .map((T) => {
        const evs = (((sc.data[T.col.id] || {}).events) || []).filter((e) => e.notes && e.notes.length);
        return { T, evs, notes: evs.map((e) => ({ step: e.step, len: e.len, midi: Math.max(...e.notes) })) };
      })
      .filter((m) => m.notes.length >= 2);
  }
  /** Lance l'essai A/B d'une proposition : la mélodie est figée telle qu'elle joue maintenant. */
  function startHarm(sc, m, p, i) {
    const prev = S.wiz.ab && S.wiz.ab.sec === sc.sec && S.wiz.ab.lead;
    const lead = prev || { key: m.T.key, events: m.evs.map(({ step, len, notes, vel }) => ({ step, len, notes: [...notes], vel })), notes: m.notes };
    S.wiz.ab = { sec: sc.sec, id: 'harm', label: `${i + 1} · ${p.title}`, grid: p.grid.map((x) => ({ ...x })), peds: null, on: true, pi: i, lead };
    S.wiz.hz.view = i;
    S.wiz.gsel = null;
    S.wiz.psel = null;
    renderWiz();
    const now = S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === sc.sec);
    if (now && !(L.mode === 'scene' && L.sec === sc.sec && !L.paused)) playScene(now.id);
  }
  function harmTab(sc) {
    const H = HM();
    const k = sc.key;
    const total = sc.bars * SPB();
    const pct = (x) => `${((100 * x) / total).toFixed(3)}%`;
    const mels = harmMelodies(sc);
    const ab = S.wiz.ab && S.wiz.ab.sec === sc.sec && S.wiz.ab.lead ? S.wiz.ab : null;
    if (!mels.length && !ab)
      return h(
        'div',
        { class: 'bwhz-empty', id: 'bwHarm' },
        h('b', {}, 'Pas de mélodie dans cette scène.'),
        h('span', {}, 'Choisis une scène où la mélodie chante, ou écris-la dans l’onglet de l’instrument Mélodie : l’assistant proposera ensuite des accords pour elle.')
      );
    if (!S.wiz.hz || S.wiz.hz.sec !== sc.sec) S.wiz.hz = { sec: sc.sec, key: null, slot: SPB(), loop: true, view: 0 };
    const st = S.wiz.hz;
    const m = mels.find((x) => x.T.key === (ab ? ab.lead.key : st.key)) || mels[0];
    st.key = m ? m.T.key : ab.lead.key;
    const notes = ab ? ab.lead.notes : m.notes; // pendant l'essai : la mélodie figée
    const base = S.wiz.grids[sc.sec] || specGrid(sc);
    const sig = JSON.stringify([k, total, st.slot, st.loop, notes, base]);
    if (!st.memo || st.memo.sig !== sig) st.memo = { sig, props: H.harmonize(k, notes, total, { slot: st.slot, current: base, loop: st.loop ? 4 : 0, bar: SPB() }) || [] };
    const props = st.memo.props;
    if (ab) st.view = ab.pi;
    const view = props[st.view] ? st.view : -1;
    // la mélodie sur la grille regardée (A : les accords de la scène ; 1, 2, 3 : une proposition)
    const vg = view >= 0 ? props[view].grid : base;
    const roles = H.noteRoles(k, vg, notes);
    const lo = Math.min(...notes.map((x) => x.midi)) - 1;
    const hi = Math.max(...notes.map((x) => x.midi)) + 1;
    const noteName = (midi) => H.french(H.spell(k, midi % 12)) + (Math.floor(midi / 12) - 1);
    const roll = h(
      'div',
      { class: 'bwhz-roll', id: 'bwHzRoll', 'data-phroll': '', 'data-scene': sc.id, 'data-bars': sc.bars },
      ...vg.map((x) => h('div', { class: 'bwhz-band role-' + chordOf(k, x).role.id, style: `left:${pct(x.step)};width:${pct(x.len)}` }, chordOf(k, x).name)),
      ...Array.from({ length: sc.bars - 1 }, (_, b) => h('i', { class: 'bwhz-bl', style: `left:${pct((b + 1) * SPB())}` })),
      ...notes.map((x, i) =>
        h('span', {
          class: 'bwhz-n ' + roles[i],
          'data-s': x.step,
          'data-e': x.step + x.len,
          style: `left:${pct(x.step)};width:calc(${pct(x.len)} - 2px);top:${(26 + ((hi - x.midi) / Math.max(1, hi - lo)) * 96).toFixed(1)}px`,
          title: `${noteName(x.midi)} · ${HZ_ROLES[roles[i]]}`,
        })
      ),
      h('i', { class: 'bwhz-ph', hidden: true, 'aria-hidden': 'true' })
    );
    const seg = (items, cur, set, label) =>
      h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': label }, ...items.map(([v, l]) => h('button', { type: 'button', role: 'radio', class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), onclick: () => set(v) }, l)));
    const head = h(
      'div',
      { class: 'bwhz-head' },
      h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Mélodie'),
        mels.length > 1 && !ab ? seg(mels.map((x) => [x.T.key, x.T.name]), st.key, (v) => ((st.key = v), renderWiz()), 'Mélodie à harmoniser') : h('b', {}, (m || mels[0] || { T: { name: 'mélodie figée' } }).T.name)),
      h('span', { class: 'spacer' }),
      sc.bars >= 8 ? h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Forme'), seg([[true, 'Boucle de 4 mesures'], [false, 'Toute la scène']], st.loop, (v) => ((st.loop = v), renderWiz()), 'Forme de la grille')) : null,
      h('span', { class: 'bwhz-grp' }, h('span', { class: 'bh-lbl' }, 'Accords'), seg(hzSlots(), st.slot, (v) => ((st.slot = v), renderWiz()), 'Rythme des accords'))
    );
    const viewSeg = seg([[-1, 'Accords actuels'], ...props.map((p, i) => [i, `${i + 1} · ${p.title}`])], view, (v) => ((st.view = v), renderWiz()), 'Grille regardée');
    const legend = h('div', { class: 'bwhz-legend' }, ...Object.entries(HZ_ROLES).map(([id, l]) => h('span', {}, h('i', { class: 'bwhz-sw ' + id }), l)));
    const same = (a, b) => a.step === b.step && a.degree === b.degree && a.type === b.type && (a.acc || 0) === (b.acc || 0);
    const meter = (label, v) => h('span', { class: 'bwhz-meter' }, label, h('i', { style: `--v:${Math.round(v * 100)}%` }));
    const cards = props.map((p, i) => {
      const trying = ab && ab.pi === i;
      return h(
        'div',
        { class: 'bwhz-card' + (view === i ? ' on' : '') + (trying ? ' trying' : ''), 'data-hz': p.id, onclick: (e) => !e.target.closest('button') && !ab && ((st.view = i), renderWiz()) },
        h('header', {}, h('b', {}, `${i + 1} · ${p.title}`), h('small', {}, p.numerals)),
        h('div', { class: 'bwhz-chords' }, ...p.cycle.map((x) => {
          const c = chordOf(k, x);
          const chg = !base.some((y) => same(x, y));
          return h('span', { class: `bwhz-ch role-${c.role.id}${chg ? ' chg' : ''}`, title: `${c.name} · ${c.numeral} · ${c.role.label}${chg ? ' · nouveau' : ''}` }, c.name, h('small', {}, c.numeral));
        }), p.reps > 1 ? h('span', { class: 'bwhz-reps', title: 'La boucle est jouée sur toute la scène' }, `× ${p.reps}`) : null),
        h('ul', { class: 'bwhz-why' }, ...p.why.map((t) => h('li', {}, t))),
        h('div', { class: 'bwhz-foot' }, meter('Tension', p.tension), meter('Couleur', p.color), h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-small' + (trying ? ' btn-accent' : ''), 'data-hzab': i, onclick: () => startHarm(sc, m || { T: { key: ab.lead.key }, evs: ab.lead.events, notes }, p, i) }, trying ? '▶ À l’essai' : '▶ Essai A/B'))
      );
    });
    return h(
      'div',
      { class: 'bwhz', id: 'bwHarm' },
      head,
      h('div', { class: 'bwhz-mel' }, h('div', { class: 'bwhz-mhead' }, h('b', {}, `Mélodie · ${sc.name}`), SS.helpTip('Chaque note est colorée selon son rôle dans l’accord.', 'Mélodie'), h('span', { class: 'spacer' }), viewSeg), roll, legend),
      props.length ? h('div', { class: 'bwhz-cards' }, ...cards) : h('p', { class: 'dlg-hint' }, 'Pas assez de notes pour proposer des accords.'),
      ab ? abBar(sc) : h('p', { class: 'dlg-hint', id: 'bwHzHint', 'data-helpify': true }, 'Lance l’essai d’une proposition : la scène tourne en boucle, tu passes de A (tes accords) à B (la proposition), puis tu gardes celle que tu préfères. La mélodie ne change pas.')
    );
  }

  function renderChords() {
    const { res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const sc = curScene(res);
    if (S.wiz.ab && S.wiz.ab.sec !== sc.sec) S.wiz.ab = null; // un essai A/B ne suit pas d'une scène à l'autre
    const k = sc.key;
    const total = sc.bars * SPB();
    const g = gridOf(sc);
    const own = !!S.wiz.grids[sc.sec] || !!S.wiz.peds[sc.sec] || !!S.wiz.keys[sc.sec] || !!S.wiz.emos[sc.sec];
    const pct = (x) => `${((100 * x) / total).toFixed(3)}%`;
    const H = HM();
    // en-tête de la grille : tonalité, aimant, effacer, revenir à l'inspiration, trouver l'inspiration
    const tonic = h('select', { id: 'bwTonic', 'aria-label': 'Tonique', onchange: (e) => setSceneKey(sc, { tonic: e.target.value, mode: k.mode }) }, ...H.TONICS.map((t) => h('option', { value: t, selected: t === k.tonic }, H.french(t))));
    const mode = h('select', { id: 'bwMode', 'aria-label': 'Mode', onchange: (e) => setSceneKey(sc, { tonic: k.tonic, mode: e.target.value }) }, ...H.MODES.map((m) => h('option', { value: m.id, selected: m.id === k.mode }, m.label)));
    const snap = h('select', { id: 'bwSnap', onchange: (e) => ((S.wiz.snap = e.target.value), renderWiz()) }, ...SNAPS.map(([v, l]) => h('option', { value: v, selected: S.wiz.snap === v }, l)));
    const emo = S.wiz.emos[sc.sec] && SS.findEmotion(S.wiz.emos[sc.sec]);
    const head = h(
      'div',
      { class: 'bw-top gr-head bwc-head' },
      h('h3', {}, sc.name),
      h('span', { class: 'bh-info' }, `${sc.bars} mesures en 4/4` + (emo ? ` · ${emo.label}` : '')),
      h('span', { class: 'spacer' }),
      h('label', { class: 'field' }, h('span', {}, 'Tonalité'), tonic, mode),
      h('label', { class: 'field' }, h('span', {}, 'Aimanter'), snap),
      progSelect(sc, k),
      h('button', { type: 'button', class: 'btn btn-small', id: 'bwGridClear', title: 'Un seul accord, la tonique, sur toute la scène', onclick: () => (delete S.wiz.peds[sc.sec], editGrid(sc, (gg) => void gg.splice(0, gg.length, { step: 0, len: total, degree: 0, type: H.gridPalette(k).simple[0].type, acc: 0 }))) }, 'Effacer'),
      own
        ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwGridBack', title: 'Revenir aux accords et à la tonalité de l’inspiration', onclick: () => (delete S.wiz.grids[sc.sec], delete S.wiz.peds[sc.sec], delete S.wiz.keys[sc.sec], delete S.wiz.emos[sc.sec], (S.wiz.gsel = null), (S.wiz.psel = null), renderWiz()) }, '↺ Inspiration')
        : null,
      h('button', { type: 'button', class: 'btn', id: 'bwKcBtn', title: 'Changer de tonalité ou de mode par rapport à la scène d’avant : monter d’un demi-ton, relatif, mode dorien…', onclick: () => openKc(sc) }, '⇅ Changement…'),
      h('button', { type: 'button', class: 'btn btn-accent', id: 'bwInspBtn', title: 'Choisir un mode et une émotion, écouter des propositions d’accords', onclick: () => openInsp(sc) }, '✦ Trouver l’inspiration')
    );
    // la grille : règle (mesures, temps), accords en blocs
    const ruler = [];
    const lines = [];
    for (let b = 0; b < sc.bars; b++) {
      ruler.push(h('span', { class: 'gr-bar', style: `left:${pct(b * SPB())};width:${pct(SPB())}` }, String(b + 1)));
      for (let q = BEAT(); q < SPB(); q += BEAT()) ruler.push(h('i', { style: `left:${pct(b * SPB() + q)}` }));
      if (b) lines.push(h('div', { class: 'gr-bl', style: `left:${pct(b * SPB())}` }));
      for (let q = BEAT(); q < SPB(); q += BEAT()) lines.push(h('div', { class: 'gr-bt', style: `left:${pct(b * SPB() + q)}` }));
    }
    const blocks = g.map((gc, i) => {
      const c = chordOf(k, gc);
      const beats = gc.len / 4;
      return h(
        'div',
        {
          class: `gr-blk role-${c.role.id}${c.borrowed ? ' borrowed' : ''}${gc.len / total < 0.07 ? ' narrow' : ''}${S.wiz.gsel === i ? ' sel' : ''}`,
          'data-gi': i, tabindex: 0, style: `left:calc(${pct(gc.step)} + 2px);width:calc(${pct(gc.len)} - 4px)`,
          title: `${c.name} · ${c.numeral} · ${beats} temps — clic : écouter et choisir · glisser : déplacer · bord droit : allonger · Suppr : enlever`,
        },
        h('b', {}, c.name),
        h('small', {}, `${c.numeral} · ${beats % 1 ? beats.toFixed(1) : beats} t.`),
        h('span', { class: 'gr-rz', title: 'Allonger ou raccourcir' })
      );
    });
    const lane = h('div', { class: 'gr-lane', id: 'bwLane' }, ...lines, ...blocks);
    // pédales : une note tenue à la basse sous plusieurs accords (comme sur la piste Accords du projet)
    const peds = pedsOf(sc.sec);
    const pedName = (x) => H.french(H.spell(k, pedPc(k, x)));
    const pedRow = peds.length
      ? h(
          'div',
          { class: 'bwc-peds', id: 'bwPeds' },
          ...peds.map((x, i) =>
            h('button', { type: 'button', class: 'bwc-ped' + (S.wiz.psel === i ? ' sel' : ''), 'data-pi': i, style: `left:calc(${pct(x.step)} + 2px);width:calc(${pct(x.len)} - 4px)`, title: `Pédale de ${pedName(x)} — clic : régler`, onclick: () => ((S.wiz.psel = i), (S.wiz.gsel = null), renderWiz()) }, `Pédale ${pedName(x)}`)
          )
        )
      : null;
    const tl = h('div', { class: 'gr-tl bw-gtl', 'data-scene': sc.id, 'data-bars': sc.bars, style: `min-width:${sc.bars * 56}px` }, h('div', { class: 'gr-ruler' }, ...ruler), lane, pedRow, h('div', { class: 'gr-ph', id: 'bwGridPh', hidden: true }));
    // accord sélectionné : durée en temps, écouter, enlever
    const sel = g[S.wiz.gsel];
    let selBar = h('p', { class: 'dlg-hint bwc-hint', 'data-helpify': true }, 'Clic sur un accord : l’écouter et régler sa durée · glisser : le déplacer · tirer son bord droit : l’allonger (aimanté) · glisser un accord de la palette sur la grille pour le poser.');
    if (sel) {
      const c = chordOf(k, sel);
      const nb = SPB() / BEAT(); // temps par mesure
      const durs = [...Array.from({ length: nb }, (_, i) => [(i + 1) * BEAT(), i === 0 ? '1 temps' : i === nb - 1 ? `${nb} temps` : String(i + 1)]), [2 * SPB(), '2 mesures']];
      selBar = h(
        'div',
        { class: 'bwc-sel role-' + c.role.id, id: 'bwChordSel' },
        h('span', { class: 'bh-lbl' }, 'Accord'),
        h('b', {}, c.name),
        h('span', { class: 'bwc-role' }, `${c.numeral} · ${c.role.label}`),
        h('span', { class: 'bh-info' }, `mes. ${Math.floor(sel.step / SPB()) + 1}, temps ${Math.floor((sel.step % SPB()) / BEAT()) + 1}`),
        h('span', { class: 'bt-sep', 'aria-hidden': 'true' }),
        h('span', { class: 'bh-lbl' }, 'Durée'),
        h(
          'span',
          { class: 'segmented bwc-dur', role: 'radiogroup', 'aria-label': 'Durée de l’accord' },
          ...durs.map(([len, label]) =>
            h('button', { type: 'button', role: 'radio', 'data-len': len, class: sel.len === len ? 'active' : '', 'aria-checked': String(sel.len === len), disabled: sel.step + len > total, onclick: () => setChordLen(sc, S.wiz.gsel, len) }, label)
          )
        ),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-small', onclick: () => hearChord(c) }, '▶ Écouter'),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwPedAdd', title: 'Tenir la tonique à la basse sous cet accord (réglable ensuite : note, durée)', onclick: () => editPeds(sc, (l) => HM().gridPut(l, { step: sel.step, len: sel.len, semi: 0 })) }, 'Pédale'),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwChordDel', disabled: g.length < 2, onclick: () => editGrid(sc, (gg) => void gg.splice(S.wiz.gsel, 1)) }, 'Enlever')
      );
    }
    const ped = sel ? null : peds[S.wiz.psel];
    if (ped) {
      const tonicPc = pedPc(k, { semi: 0 });
      const under = g.filter((x) => x.step >= ped.step && x.step < ped.step + ped.len).map((x) => chordOf(k, x).name);
      const lens = [[SPB(), '1 mesure'], [2 * SPB(), '2'], [4 * SPB(), '4'], [8 * SPB(), '8 mesures'], [total - ped.step, 'jusqu’à la fin']];
      const set = (patch) => editPeds(sc, (l) => HM().gridPut(l, Object.assign(l[S.wiz.psel], patch)));
      selBar = h(
        'div',
        { class: 'bwc-sel bwc-pedsel', id: 'bwPedSel' },
        h('span', { class: 'bh-lbl' }, 'Pédale'),
        h('b', {}, pedName(ped)),
        h('span', { class: 'bh-info' }, under.length ? `sous ${under.join(' – ')}` : 'aucun accord dessous'),
        h('span', { class: 'bt-sep', 'aria-hidden': 'true' }),
        h('label', { class: 'field' }, h('span', {}, 'Note'), h('select', { id: 'bwPedNote', onchange: (e) => set({ semi: (+e.target.value - tonicPc + 12) % 12 }) }, ...Array.from({ length: 12 }, (_, i) => (tonicPc + i) % 12).map((x) => h('option', { value: x, selected: x === pedPc(k, ped) }, H.french(H.spell(k, x)))))),
        h('span', { class: 'bh-lbl' }, 'Durée'),
        h(
          'span',
          { class: 'segmented bwc-dur', role: 'radiogroup', 'aria-label': 'Durée de la pédale' },
          ...lens.filter(([len], i, a) => len > 0 && a.findIndex(([l2]) => l2 === len) === i).map(([len, label]) => h('button', { type: 'button', role: 'radio', class: ped.len === len ? 'active' : '', 'aria-checked': String(ped.len === len), disabled: ped.step + len > total, onclick: () => set({ len }) }, label))
        ),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwPedDel', onclick: () => editPeds(sc, (l) => void l.splice(S.wiz.psel, 1)) }, 'Retirer la pédale')
      );
    }
    // palette : accords de la tonalité (Simple : par rôle ; Avancé : 7, 9, sus…)
    const P = H.gridPalette(k);
    const tok = (c, small) =>
      h('span', { class: `gr-tok role-${c.role.id}${c.borrowed ? ' borrowed' : ''}${small ? ' small' : ''}`, 'data-gd': c.degree, 'data-gt': c.type, 'data-ga': c.acc || 0, title: `${c.name} · ${c.numeral} · ${c.notes.join(' ')} — clic : écouter, glisser : poser` }, h('b', {}, c.numeral), small ? null : h('span', {}, c.name));
    let pal;
    if (!gridAdv) {
      pal = h(
        'div',
        { class: 'gr-fams' },
        ...GFAMS.map((f) => ({ ...f, list: P.simple.filter((c) => c.role.id === f.id) }))
          .filter((f) => f.list.length)
          .map((f) => h('div', { class: 'gr-fam role-' + f.id, style: `flex:${Math.max(2, f.list.length)}` }, h('h5', {}, f.title, h('small', {}, f.sub)), h('div', { class: 'gr-toks' }, ...f.list.map((c) => tok(c)))))
      );
    } else {
      let sep = false;
      pal = h(
        'div',
        { class: 'gr-adv', style: `grid-template-columns:minmax(120px,1.3fr) repeat(${P.cols.length},1fr)` },
        h('div', { class: 'gr-adv-h' }, 'Degré'),
        ...P.cols.map((c) => h('div', { class: 'gr-adv-h' }, c.label)),
        ...P.rows.flatMap((r) => [
          r.borrowed && !sep ? ((sep = true), h('div', { class: 'gr-adv-sep' }, 'Emprunts au mineur harmonique (sensible) : la vraie dominante, qui appelle la tonique')) : null,
          h('div', { class: 'gr-adv-deg' }, tok(r.chord, true), h('strong', {}, r.chord.name), r.borrowed ? h('em', {}, 'emprunt') : null),
          ...r.cells.map((c) => (c ? h('span', { class: `gr-chip role-${c.role.id}${c.borrowed ? ' borrowed' : ''}`, 'data-gd': c.degree, 'data-gt': c.type, 'data-ga': c.acc || 0, title: `${c.name} · ${c.numeral} — clic : écouter, glisser : poser` }, c.name) : h('span', { class: 'gr-no' }, '·'))),
        ])
      );
    }
    const palette = h(
      'section',
      { class: 'bwc-pal' },
      h(
        'div',
        { class: 'gr-head' },
        h('div', { class: 'hm-lbl' }, `Accords de ${H.label(k)}`, SS.helpTip('Clic : écouter · glisser : poser sur la grille.', `Accords de ${H.label(k)}`)),
        h(
          'span',
          { class: 'segmented gr-mode', role: 'radiogroup', 'aria-label': 'Palette' },
          h('button', { type: 'button', id: 'bwPalSimple', class: gridAdv ? '' : 'active', 'aria-pressed': String(!gridAdv), onclick: () => ((gridAdv = false), renderWiz()) }, 'Simple'),
          h('button', { type: 'button', id: 'bwPalAdv', class: gridAdv ? 'active' : '', 'aria-pressed': String(gridAdv), onclick: () => ((gridAdv = true), renderWiz()) }, 'Avancé · 7, 9, sus…')
        )
      ),
      pal
    );
    // sous-onglets : la grille, l'harmonisation de la mélodie, la vérification
    const tab = S.wiz.ctab || 'grid';
    const CT = [['grid', 'Grille'], ['harm', 'Harmoniser la mélodie'], ['check', 'Vérifier']];
    const tabs = h('div', { class: 'bwc-tabs', role: 'tablist', 'aria-label': 'Étape Accords' }, ...CT.map(([id, label]) => h('button', { type: 'button', role: 'tab', id: 'bwTab-' + id, class: tab === id ? 'on' : '', 'aria-selected': String(tab === id), onclick: () => ((S.wiz.ctab = id), renderWiz()) }, label)));
    const body = tab === 'harm' ? [harmTab(sc)] : tab === 'check' ? [checksBox(sc, g, true)] : [head, modeGuide(k), abBar(sc), h('div', { class: 'gr-scroll' }, tl), selBar, palette];
    const content = h('div', { class: 'bwc', id: 'bwChords' }, tabs, ...body);
    content.addEventListener('pointerdown', (e) => gridDown(e, sc));
    content.addEventListener('keydown', (e) => {
      const blk = e.target.closest && e.target.closest('.gr-blk');
      if (!blk || !['Delete', 'Backspace'].includes(e.key) || gridOf(sc).length < 2) return;
      e.preventDefault();
      editGrid(sc, (gg) => void gg.splice(+blk.dataset.gi, 1));
    });
    const keep = $('.bwc', box);
    const top = keep ? keep.scrollTop : 0;
    splitView(sceneNav(res, sc, (x) => (S.wiz.emos[x.sec] ? SS.findEmotion(S.wiz.emos[x.sec]).label : S.wiz.grids[x.sec] ? 'accords modifiés' : null)), trackbar('chords'), content);
    content.scrollTop = top;
  }

  /** Gestes sur la grille : clic (écouter, choisir), glisser (déplacer, poser depuis la palette), bord droit (durée). */
  function gridDown(e, sc) {
    if (e.button !== 0) return;
    const rz = e.target.closest('.gr-rz');
    const blk = e.target.closest('.gr-blk');
    const src = !blk && e.target.closest('[data-gd]');
    if (!rz && !blk && !src) return;
    e.preventDefault();
    const k = sc.key;
    const g = gridOf(sc);
    const total = sc.bars * SPB();
    const unit = snapUnit();
    const lane = $('#bwLane');
    const stepAt = (x) => {
      const r = lane.getBoundingClientRect();
      return Math.max(0, Math.min(total - 1, Math.floor(((x - r.left) / r.width) * total)));
    };
    if (rz) {
      const i = +blk.dataset.gi;
      const gc = g[i];
      let len = gc.len;
      const move = (ev) => {
        const end = Math.min(total, Math.max(gc.step + unit, Math.round((stepAt(ev.clientX) + 1) / unit) * unit));
        len = end - gc.step;
        blk.style.width = `calc(${(len / total) * 100}% - 4px)`;
      };
      const up = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        S.wiz.gsel = i;
        if (len !== gc.len) setChordLen(sc, i, len);
        else renderWiz();
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      return;
    }
    const mi = blk ? +blk.dataset.gi : -1;
    const moving = blk ? g[mi] : null;
    const chord = moving ? { degree: moving.degree, type: moving.type, acc: moving.acc || 0, ...(moving.bass ? { bass: moving.bass } : {}) } : { degree: +src.dataset.gd, type: src.dataset.gt, acc: +src.dataset.ga };
    const len = moving ? moving.len : unit;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const elx = blk || src;
    let started = false;
    let target = null;
    const fly = h('div', { class: 'gr-fly' }, chordOf(k, chord).name);
    const ghost = h('div', { class: 'gr-ghost' });
    const inside = (x, y) => {
      const r = $('.bw-gtl').getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top - 24 && y <= r.bottom + 24;
    };
    const move = (ev) => {
      if (!started) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
        started = true;
        el.append(fly);
        elx.classList.add('dragging');
      }
      fly.style.left = ev.clientX + 'px';
      fly.style.top = ev.clientY + 'px';
      if (inside(ev.clientX, ev.clientY)) {
        target = Math.floor(stepAt(ev.clientX) / unit) * unit;
        ghost.style.left = `calc(${(target / total) * 100}% + 2px)`;
        ghost.style.width = `calc(${(Math.min(len, total - target) / total) * 100}% - 4px)`;
        if (!ghost.parentNode) lane.append(ghost);
      } else {
        target = null;
        ghost.remove();
      }
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      fly.remove();
      ghost.remove();
      elx.classList.remove('dragging');
      if (!started) {
        hearChord(chordOf(k, chord), elx);
        if (blk) {
          S.wiz.gsel = mi;
          S.wiz.psel = null;
          renderWiz();
          const b = $(`#bwLane .gr-blk[data-gi="${mi}"]`);
          if (b) b.focus();
        }
        return;
      }
      if (target === null) return;
      editGrid(sc, (gg) => {
        if (moving) gg.splice(mi, 1);
        return gridPut(gg, { step: target, len: Math.min(len, total - target), ...chord });
      });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  }

  /* ---------- Fenêtre « Trouver l'inspiration » ----------
   * Mode → émotion → propositions (les trois pistes de l'émotion, puis ses grilles de référence), transposées sur
   * la tonique de la scène. Une proposition choisie remplace la scène à l'écoute (lecture en boucle, au tempo du
   * bandeau) ; « Choisir » la pose dans la grille, avec sa tonalité et l'émotion ; Annuler laisse la scène intacte.
   */
  function openInsp(sc) {
    const md = SS.MODE_MOODS.find((m) => m.mode === sc.key.mode) || SS.MODE_MOODS.find((m) => m.mode === (HM().MODES.find((x) => x.id === sc.key.mode) || {}).fam) || SS.MODE_MOODS[4];
    const cur = S.wiz.emos[sc.sec] || sc.emotion;
    const emo = cur && md.emotions.includes(cur) ? cur : SS.emotionMode(cur) ? cur : md.emotions[0];
    S.wiz.insp = { sec: sc.sec, mode: (SS.emotionMode(emo) || md).mode, emo, refs: false, pick: -1, preview: null, tonic: sc.key.tonic, bars: sc.bars, keepTempo: false };
    renderWiz();
  }
  function closeInsp() {
    S.wiz.insp = null;
    renderWiz();
  }
  /** Propositions d'une émotion sur la tonique `tonic` : { kind, key, chords, grid (1 accord par mesure, ou les mesures de la grille), why, tempo }. */
  function inspOptions(emoId, tonic) {
    const H = HM();
    const emo = SS.findEmotion(emoId);
    const props = emo.proposals.map((pr) => {
      const k = { tonic, mode: pr.mode };
      const chords = pr.seq.map(([d, t, a]) => H.makeChord(k, d, t, a || 0));
      const grid = chords.map((c) => H.toGridChord(k, c, c.degree)).filter(Boolean);
      return { kind: pr.kind, label: SS.EMOTION_KINDS[pr.kind], key: k, chords, grid, tempo: pr.tempo || null, why: SS.fillEmotionText(pr.why, chords, k.tonic, H.french) };
    });
    const refs = SS.libraryFor(emoId).map((e) => {
      const { key: k, grid, chords } = SS.libraryGrid(e, tonic);
      const src = SS.EMOTION_SOURCES && SS.EMOTION_SOURCES[e.src];
      const why = src ? `Source : ${src.name}${e.n ? `, fiche ${e.n}` : ''}${e.mood ? ` · ${e.stated ? 'émotion annoncée' : 'interprétation'} : ${e.mood}` : ''}` : '';
      return { kind: 'ref', label: e.label, key: k, chords, grid, tempo: e.tempo || null, why };
    });
    return { props, refs };
  }
  /** Une proposition répétée sur toute la scène (un accord par mesure, ou les mesures de la grille de référence). */
  function fitProposal(pr, bars) {
    const total = bars * SPB();
    const out = [];
    for (let at = 0, i = 0; at < total && pr.grid.length; i++) {
      const { bars: b = 1, ...c } = pr.grid[i % pr.grid.length];
      const len = Math.max(BEAT(), Math.round(b * SPB()));
      out.push({ step: at, len: Math.min(len, total - at), degree: c.degree, type: c.type, acc: c.acc || 0, ...(c.bass ? { bass: c.bass } : {}) });
      at += len;
    }
    return out;
  }
  function inspList() {
    const w = S.wiz.insp;
    const o = inspOptions(w.emo, w.tonic);
    return w.refs ? o.refs : o.props;
  }
  function pickInsp(i) {
    const w = S.wiz.insp;
    const pr = inspList()[i];
    if (!pr) return;
    w.pick = i;
    w.preview = { sec: w.sec, key: pr.key, grid: fitProposal(pr, w.bars), emo: w.emo };
    w.tempo = pr.tempo;
    renderWiz();
    const sc = S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === w.sec);
    if (sc && !(L.mode === 'scene' && L.sec === w.sec && !L.paused)) playScene(sc.id);
  }
  function chooseInsp() {
    const w = S.wiz.insp;
    if (!w || !w.preview) return;
    const pv = w.preview;
    S.wiz.grids[pv.sec] = pv.grid;
    delete S.wiz.peds[pv.sec]; // les pédales allaient avec les anciens accords
    S.wiz.keys[pv.sec] = pv.key;
    S.wiz.emos[pv.sec] = pv.emo;
    S.wiz.gsel = null;
    S.wiz.insp = null;
    if (w.keepTempo && w.tempo) setTempo(w.tempo);
    else renderWiz();
  }

  function renderInsp() {
    let box = $('#bwInsp');
    const w = S.wiz && S.wiz.step === ST.chords && S.wiz.insp;
    if (!w) {
      if (box) box.remove();
      return;
    }
    if (!box) {
      box = h('div', { class: 'bw-insp', id: 'bwInsp' });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeInsp();
        }
      });
      el.querySelector('.band-shell').append(box);
    }
    const res = S.wiz.res;
    const sc = res && res.scenes.find((x) => x.sec === w.sec);
    if (!sc) return closeInsp();
    const H = HM();
    const m = SS.MODE_MOODS.find((x) => x.mode === w.mode) || SS.MODE_MOODS[0];
    const o = inspOptions(w.emo, w.tonic);
    const list = w.refs ? o.refs : o.props;
    const pr = list[w.pick];
    const playing = L.mode === 'scene' && L.sec === w.sec && !L.paused;
    const card = (x, i) =>
      h(
        'div',
        {
          class: 'hm-ex pick' + (x.kind === 'ref' ? ' ref' : '') + (i === w.pick ? ' on' : ''), role: 'radio', tabindex: 0, 'aria-checked': String(i === w.pick), 'data-pick': i,
          onclick: () => pickInsp(i),
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pickInsp(i)),
        },
        h(
          'div',
          { class: 'hm-ex-top' },
          h('span', { class: `emo-kind k-${x.kind}` }, x.kind === 'ref' ? 'Référence' : x.label),
          x.kind === 'ref' ? h('b', { class: 'hm-ref-l' }, x.label) : null,
          h('span', { class: 'hm-ex-meta' }, H.label(x.key) + (x.tempo ? ` · ${x.tempo} BPM` : '')),
          h('span', { class: 'hm-ex-btns' }, h('span', { class: 'bwi-state' }, i === w.pick ? (playing ? '♪ en écoute' : 'choisie') : '▶ écouter'))
        ),
        h('div', { class: 'hm-progchords' }, ...x.chords.map((c) => h('span', { class: `hm-step role-${c.role.id}${c.borrowed ? ' borrowed' : ''}`, title: c.notes.join('–') }, h('b', {}, c.numeral), c.name))),
        x.why ? h('p', { class: 'hm-why' }, x.why) : null
      );
    const card0 = h(
      'div',
      { class: 'bwi-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bwiTitle' },
      h(
        'header',
        { class: 'bwi-head' },
        h('h3', { id: 'bwiTitle' }, '✦ Trouver l’inspiration'),
        h('span', { class: 'bh-info' }, `pour « ${sc.name} » · ${sc.bars} mesures`),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-icon', id: 'bwiClose', 'aria-label': 'Fermer sans rien changer', title: 'Fermer sans rien changer', onclick: closeInsp, html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' })
      ),
      h(
        'div',
        { class: 'bwi-bar' },
        h('button', { type: 'button', class: 'btn bt-btn bt-play' + (playing ? ' on' : ''), id: 'bwiPlay', title: playing ? 'Pause' : 'Écouter la scène en boucle', 'aria-label': playing ? 'Pause' : 'Écouter la scène en boucle', html: playing ? PAUSE : PLAY, onclick: () => {
            const here = L.mode === 'scene' && L.sec === w.sec;
            if (here && !L.paused) {
              SS.audio.pause();
              L.paused = true;
            } else if (here && L.paused) {
              L.paused = false;
              SS.audio.resume();
            } else playScene(sc.id);
            renderWiz();
          } }),
        h('button', { type: 'button', class: 'btn bt-btn bt-stop', id: 'bwiStop', title: 'Stop', 'aria-label': 'Stop', html: STOP, disabled: !L.mode, onclick: () => (stopListen(), renderWiz()) }),
        pr ? h('span', { class: 'bh-info' }, `Écoute : ${pr.chords.map((c) => c.name).join(' – ')}`) : SS.helpTip('Choisis une proposition pour l’écouter dans la scène.', 'Propositions'),
        h('span', { class: 'bt-sep', 'aria-hidden': 'true' }),
        h(
          'div',
          { class: 'bt-field' },
          h('span', { class: 'bt-label' }, 'Tempo'),
          h(
            'span',
            { class: 'bt-tempo' },
            h('button', { type: 'button', 'aria-label': 'Ralentir', onclick: () => setTempo(tempo() - 1) }, '−'),
            h('input', { type: 'number', id: 'bwiTempo', min: TEMPO_MIN, max: TEMPO_MAX, value: tempo(), 'aria-label': 'Tempo en BPM', onchange: (e) => setTempo(e.target.value) }),
            h('button', { type: 'button', 'aria-label': 'Accélérer', onclick: () => setTempo(tempo() + 1) }, '+')
          ),
          h('span', { class: 'bt-unit' }, 'BPM')
        ),
        pr && pr.tempo && pr.tempo !== tempo() ? h('button', { type: 'button', class: 'bt-orig', id: 'bwiTempoAdv', title: 'Prendre le tempo conseillé pour cette émotion', onclick: () => setTempo(pr.tempo) }, `conseillé ${pr.tempo}`) : null
      ),
      h(
        'div',
        { class: 'bwi-body' },
        h(
          'div',
          { class: 'bwi-row' },
          h('span', { class: 'bh-lbl' }, 'Mode'),
          ...SS.MODE_MOODS.map((x) =>
            h('button', { type: 'button', class: 'chip' + (x.mode === w.mode ? ' active' : ''), 'data-mode': x.mode, 'aria-pressed': String(x.mode === w.mode), title: x.mood, onclick: () => ((w.mode = x.mode), (w.emo = x.emotions[0]), (w.pick = -1), (w.preview = null), renderWiz()) }, x.name.replace(/ \(.*\)/, ''), h('small', {}, x.mood))
          )
        ),
        h(
          'div',
          { class: 'bwi-row' },
          h('span', { class: 'bh-lbl' }, 'Émotion'),
          ...m.emotions.map((id) =>
            h('button', { type: 'button', class: 'chip emo-chip' + (id === w.emo ? ' active' : ''), 'data-emo': id, 'aria-pressed': String(id === w.emo), onclick: () => ((w.emo = id), (w.pick = -1), (w.preview = null), renderWiz()) }, SS.findEmotion(id).label, h('small', {}, String(SS.libraryFor(id).length + 3)))
          )
        ),
        h(
          'div',
          { class: 'bwi-row' },
          h('span', { class: 'bh-lbl' }, 'Propositions'),
          h(
            'span',
            { class: 'segmented', role: 'radiogroup', 'aria-label': 'Propositions' },
            h('button', { type: 'button', id: 'bwiProps', class: w.refs ? '' : 'active', onclick: () => ((w.refs = false), (w.pick = -1), (w.preview = null), renderWiz()) }, '3 pistes'),
            h('button', { type: 'button', id: 'bwiRefs', class: w.refs ? 'active' : '', disabled: !o.refs.length, onclick: () => ((w.refs = true), (w.pick = -1), (w.preview = null), renderWiz()) }, `Grilles de référence · ${o.refs.length}`)
          ),
          h('span', { class: 'dlg-hint', 'data-helpify': true }, 'Clic sur une proposition : elle remplace la scène à l’écoute.')
        ),
        h('div', { class: 'bwi-props', role: 'radiogroup', 'aria-label': 'Propositions d’accords' }, ...list.map(card))
      ),
      h(
        'footer',
        { class: 'bwi-foot' },
        h('label', { class: 'emo-opt' }, h('input', { type: 'checkbox', id: 'bwiKeep', checked: w.keepTempo, onchange: (e) => (w.keepTempo = e.target.checked) }), ' Garder le tempo conseillé'),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn', id: 'bwiCancel', onclick: closeInsp }, 'Annuler'),
        h('button', { type: 'button', class: 'btn btn-accent', id: 'bwiChoose', disabled: !pr, onclick: chooseInsp }, pr ? `Choisir : ${pr.chords.map((c) => c.name).join(' – ')}` : 'Choisir')
      )
    );
    const scroll = $('.bwi-body', box);
    const top = scroll ? scroll.scrollTop : 0;
    const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id || document.activeElement.dataset.pick : null;
    box.replaceChildren(card0);
    $('.bwi-body', box).scrollTop = top;
    const f = focus && ($('#' + CSS.escape(focus), box) || $(`[data-pick="${focus}"]`, box));
    (f || $('#bwiClose', box)).focus();
  }

  /* ---------- Fenêtre « Changement » : changer de tonalité ou de mode d'une scène à l'autre (js/keychange.js) ----------
   * Elle part de la scène jouée juste avant dans l'arrangement (sinon de la tonalité de la chanson) et propose les gestes
   * qui ont un sens depuis son mode. Clic sur un geste : la chanson s'écoute à partir de la scène d'avant, avec le
   * changement (S.wiz.kc.preview, lu par harmonyOpts). « Appliquer » écrit la tonalité et les accords dans le brouillon.
   */
  /** Scène jouée juste avant la première fois que `sc` joue : { sc, block } (null si elle ouvre la chanson ou ne joue pas). */
  function kcPrev(res, sc) {
    const i = res.song.findIndex((b) => b.scene === sc.id);
    for (let j = i - 1; j >= 0; j--) {
      const p = res.scenes.find((x) => x.id === res.song[j].scene);
      if (p && p.sec !== sc.sec) return { sc: p, block: j };
    }
    return null;
  }
  /** Pastille d'une scène qui change de tonalité par rapport à celle d'avant (« ↗ ½ ton », « relatif »), sinon null. */
  function kcBadge(res, sc) {
    const p = kcPrev(res, sc);
    return p ? SS.keyChange.describe(p.sc.key, sc.key) : null;
  }
  /** Nombre de fois qu'une scène joue dans l'arrangement. */
  const kcPlays = (res, id) => res.song.reduce((a, b) => a + (b.scene === id ? b.repeat : 0), 0);
  function openKc(sc) {
    const res = S.wiz.res;
    if (!res) return;
    S.wiz.ab = null; // un essai A/B en cours ne se mélange pas au changement
    S.wiz.kc = {
      sec: sc.sec,
      multi: kcPlays(res, sc.id) > 1,
      // l'arrangement avant la fenêtre : « Seulement la dernière fois » le découpe le temps de l'écoute, Annuler le remet
      snap: { form: clone(S.wiz.form || null), secs: clone(S.wiz.secs) },
      snapGrids: clone(S.wiz.grids),
      made: [],
      g: null, pass: false, own: true, follow: false, where: 'all', fam: 'all', preview: null, ctx: null,
    };
    S.wiz.kc.ctx = kcCtx(S.wiz.kc);
    renderWiz();
  }
  /**
   * Ce que le changement touche, d'après l'arrangement en cours (sans l'aperçu) : la scène (`sec` : la copie
   * « … final » si l'on ne change que la dernière fois), la scène d'avant, la tonalité de départ, les scènes d'après.
   */
  function kcCtx(w, sec = w.made[0] || w.sec) {
    w.preview = null;
    const res = wizSong().res;
    const sc = res.scenes.find((x) => x.sec === sec);
    const at = (id) => res.song.map((b, i) => (b.scene === id ? i : -1)).filter((i) => i >= 0);
    const first = at(sc.id)[0] ?? -1;
    const prev = kcPrev(res, sc);
    // « Les scènes d'après suivent » : celles qui ne jouent qu'après, dans la même tonalité que la scène
    const after = first < 0 ? [] : res.scenes.filter((x) => x.sec !== sc.sec && at(x.id).length && at(x.id).every((i) => i > first) && SS.keyChange.same(x.key, sc.key));
    return {
      sec: sc.sec,
      name: sc.name,
      from: prev ? prev.sc.key : songKey(),
      prev: prev ? { sec: prev.sc.sec, name: prev.sc.name, bars: prev.sc.bars, grid: gridOf(prev.sc).map((c) => ({ ...c })), block: prev.block } : null,
      base: { key: sc.key, bars: sc.bars, grid: gridOf(sc).map((c) => ({ ...c })) },
      after: after.map((x) => ({ sec: x.sec, name: x.name, key: x.key, grid: gridOf(x).map((c) => ({ ...c })) })),
      block: prev ? prev.block : Math.max(0, first),
    };
  }
  /** Remet l'arrangement d'avant la fenêtre (copies faites pour « Seulement la dernière fois » retirées). */
  function kcRestore(w) {
    S.wiz.form = clone(w.snap.form);
    S.wiz.secs = clone(w.snap.secs);
    w.made.forEach((id) => SEC_STATE.forEach((k) => delete S.wiz[k][id]));
    w.made = [];
  }
  /**
   * « Seulement la dernière fois » : la dernière reprise de la scène devient une copie « … final » (même mélodie) ; avec
   * un passage préparé dont la scène d'avant est la même scène (Refrain ×4), la reprise d'avant devient aussi une copie,
   * qui portera la dominante sans toucher aux autres refrains. → [copie finale, copie d'avant ?]
   */
  function kcSplit(sec, prepToo) {
    const flat = [];
    formOf().forEach((b, i) => { for (let r = 0; r < b.repeat; r++) flat.push({ id: b.id, blk: i }); });
    const last = flat.map((x) => x.id).lastIndexOf(sec);
    if (last < 0) return [];
    const made = [];
    const fin = copySec(sec, (stem) => `${stem} final`, { same: true });
    if (!fin) return [];
    flat[last] = { id: fin, blk: -1 };
    made.push(fin);
    if (prepToo && last > 0 && flat[last - 1].id === sec) {
      const pre = copySec(sec, null, { same: true });
      if (pre) {
        flat[last - 1] = { id: pre, blk: -2 };
        made.push(pre);
      }
    }
    // l'arrangement, bloc par bloc (les reprises qui se suivent dans un même bloc restent groupées)
    const f = [];
    flat.forEach((x) => {
      const b = f[f.length - 1];
      if (b && b.id === x.id && b.blk === x.blk) b.repeat++;
      else f.push({ id: x.id, repeat: 1, blk: x.blk });
    });
    S.wiz.form = f.map((b) => ({ id: b.id, repeat: b.repeat }));
    return made;
  }
  /** Tonalités et grilles que le geste choisi écrit : { keys, chords, to, g } (null sans geste). */
  function kcPatch(w) {
    const K = SS.keyChange;
    const c = w.ctx;
    const g = w.g && K.find(c.from, w.g);
    if (!g) return null;
    const to = g.to;
    const keys = { [c.sec]: to };
    const chords = { [c.sec]: !w.own && g.grid ? K.fitGrid(g.grid, c.base.bars, SPB()) : K.adaptGrid(c.base.grid, c.base.key, to) };
    if (w.pass && c.prev && g.iv) chords[c.prev.sec] = K.withPrep(c.prev.grid, c.from, to, c.prev.bars * SPB(), BEAT());
    if (w.follow) {
      const iv = K.tonicPc(to.tonic) - K.tonicPc(c.base.key.tonic);
      c.after.forEach((x) => {
        const mode = x.key.mode === c.base.key.mode ? to.mode : x.key.mode;
        const nk = K.target(x.key, { iv: (iv + 12) % 12, mode });
        keys[x.sec] = nk;
        if (mode !== x.key.mode) chords[x.sec] = K.adaptGrid(x.grid, x.key, nk);
      });
    }
    return { keys, chords, to, g };
  }
  /** Refait l'arrangement (découpe éventuelle) et le contexte du changement, sans l'aperçu. */
  function kcBuild(w) {
    kcRestore(w);
    if (w.where === 'last' && w.multi) w.made = kcSplit(w.sec, w.pass);
    w.ctx = kcCtx(w);
  }
  /** Le réglage a changé : l'écoute (si elle tourne, ou si `play`) repart de la scène d'avant avec le changement. */
  function kcHear(play) {
    const w = S.wiz.kc;
    const was = !!L.mode && !L.paused;
    kcBuild(w);
    const p = kcPatch(w);
    w.preview = p ? { keys: p.keys, chords: p.chords } : null;
    const go = p && (play || was);
    renderWiz();
    if (go) listenSong(Math.min(w.ctx.block, (S.wiz.res.song.length || 1) - 1));
  }
  function kcPick(id) {
    const w = S.wiz.kc;
    const g = SS.keyChange.find(w.ctx.from, id);
    if (!g) return;
    w.g = id;
    w.pass = !!g.prep;
    w.own = !g.grid; // un geste qui a sa grille la propose (pivot, modes…) ; sinon la scène garde ses accords
    kcHear(true);
  }
  function kcSet(k, v) {
    S.wiz.kc[k] = v;
    kcHear(false);
  }
  function closeKc() {
    const w = S.wiz.kc;
    if (!w) return;
    const heard = !!w.preview;
    kcRestore(w);
    S.wiz.kc = null;
    if (heard && L.mode) stopListen();
    renderWiz();
  }
  function applyKc() {
    const w = S.wiz.kc;
    if (!w) return;
    kcBuild(w); // l'arrangement tel qu'à l'écoute (copies comprises)
    const p = kcPatch(w);
    if (!p) return;
    Object.assign(S.wiz.keys, p.keys);
    Object.assign(S.wiz.grids, p.chords);
    if (!w.own && p.g.grid) delete S.wiz.peds[w.ctx.sec]; // les pédales allaient avec les anciens accords
    // une mélodie écrite à la main (étape Mélodie) suit la copie finale : transposée comme la scène
    const fin = w.made[0] && S.wiz.parts[w.made[0]];
    if (fin && fin.inst && p.to.mode === w.ctx.base.key.mode) {
      const K = SS.keyChange;
      const sh = ((K.tonicPc(p.to.tonic) - K.tonicPc(w.ctx.base.key.tonic) + 18) % 12) - 6;
      Object.values(fin.inst).forEach((o) => o.lead && Array.isArray(o.lead.events) && (o.lead.events = o.lead.events.map((e) => ({ ...e, notes: (e.notes || []).map((n) => n + sh) }))));
    }
    // la copie finale garde de quoi revenir en arrière (raccourci « Dernier refrain » de l'étape Arrangement)
    const prepSec = w.pass && w.ctx.prev && p.g.iv ? w.ctx.prev.sec : null;
    if (w.made.length && S.wiz.secs[w.made[0]]) S.wiz.secs[w.made[0]].kc = { g: p.g.id, pre: w.made[1] || null, prep: prepSec && !w.made.includes(prepSec) ? { sec: prepSec, grid: w.snapGrids[prepSec] ?? null } : null };
    S.wiz.gsel = null;
    if (L.mode) stopListen();
    S.wiz.kc = null;
    S.wiz.hscene = S.wiz.hsec = w.ctx.sec; // on regarde la scène changée (la copie finale), même si l'écoute était ailleurs
    S.wiz.follow = true;
    renderWiz();
  }

  /*
   * Raccourci « Dernier refrain » de l'étape Arrangement : le refrain qui joue plusieurs fois, sa dernière reprise
   * montée d'un demi-ton ou d'un ton préparé (même chemin que la fenêtre « Changement », Seulement la dernière fois).
   */
  function lastChorus(res) {
    const fin = Object.entries(S.wiz.secs).find(([id, o]) => o.kc && o.same && res.scenes.some((x) => x.sec === id));
    if (fin) return { root: fin[1].from, fin: fin[0], g: fin[1].kc.g };
    const isChorus = (sec) => /^chorus/.test(sec) || /^refrain/i.test(secName(sec));
    const lastAt = (x) => res.song.map((b) => b.scene).lastIndexOf(x.id);
    const sc = res.scenes.filter((x) => isChorus(x.sec) && kcPlays(res, x.id) > 1).sort((a, b) => lastAt(b) - lastAt(a))[0];
    return sc ? { root: sc.sec, fin: null, g: null } : null;
  }
  /** Retire une copie finale (et la copie d'avant) : ses reprises redeviennent la scène d'origine, la préparation est enlevée. */
  function undoFinal(fin) {
    const o = S.wiz.secs[fin];
    if (!o) return;
    const ids = [fin, o.kc && o.kc.pre].filter(Boolean);
    S.wiz.form = formOf().map((b) => (ids.includes(b.id) ? { ...b, id: o.from } : b));
    ids.forEach((id) => {
      delete S.wiz.secs[id];
      SEC_STATE.forEach((k) => delete S.wiz[k][id]);
    });
    const pr = o.kc && o.kc.prep;
    if (pr) {
      if (pr.grid) S.wiz.grids[pr.sec] = pr.grid;
      else delete S.wiz.grids[pr.sec];
    }
  }
  /** v : 0 (même tonalité), 'demi' ou 'ton'. */
  function setLastChorus(v) {
    const lc = lastChorus(wizSong().res);
    if (!lc) return;
    if (lc.fin) undoFinal(lc.fin);
    if (!v) return renderWiz();
    const sc = wizSong().res.scenes.find((x) => x.sec === lc.root);
    openKc(sc);
    const w = S.wiz.kc;
    w.where = 'last';
    w.pass = v === 'ton';
    kcBuild(w);
    if (!SS.keyChange.find(w.ctx.from, v)) return closeKc();
    w.g = v;
    w.own = true;
    if (!w.ctx.prev) w.pass = false;
    const step = S.wiz.step;
    applyKc();
    S.wiz.step = step;
  }
  function lastChorusSeg(res) {
    const lc = lastChorus(res);
    if (!lc) return null;
    const cur = lc.fin ? lc.g : 0;
    return h(
      'span',
      { class: 'bwar-lastk' },
      h('span', { class: 'bh-lbl' }, `Dernier ${secName(lc.root).toLowerCase()}`),
      h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Dernier refrain', id: 'bwArrLast' }, ...[[0, 'Même tonalité'], ['demi', '+½ ton'], ['ton', '+1 ton préparé']].map(([v, t]) => h('button', { type: 'button', role: 'radio', 'data-v': String(v), class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), onclick: () => setLastChorus(v) }, t))),
      SS.helpTip(`La dernière reprise de « ${secName(lc.root)} » monte d’un demi-ton, ou d’un ton préparé par la dominante de la nouvelle tonalité : elle devient une scène « ${secName(lc.root)} final », même mélodie, transposée. D’autres changements : étape Accords, bouton ⇅ Changement…`, 'Dernier refrain')
    );
  }

  function renderKc() {
    let box = $('#bwKc');
    const w = S.wiz && S.wiz.step === ST.chords && S.wiz.kc;
    if (!w) {
      if (box) box.remove();
      return;
    }
    if (!box) {
      box = h('div', { class: 'bw-insp bw-kc', id: 'bwKc' });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeKc();
        }
      });
      el.querySelector('.band-shell').append(box);
    }
    const K = SS.keyChange;
    const H = HM();
    const all = K.gestures(w.ctx.from);
    const fams = K.FAMS.filter((f) => all.some((g) => g.fam === f.id));
    const list = all.filter((g) => w.fam === 'all' || g.fam === w.fam);
    const p = kcPatch(w);
    const playing = !!w.preview && !!L.mode && !L.paused;
    const chip = (key, c) => {
      const x = H.gridChord(key, c.degree, c.type, c.acc || 0, c.bass || 0);
      return h('span', { class: `hm-step role-${x.role.id}${x.borrowed ? ' borrowed' : ''}`, title: x.notes.join('–') }, h('b', {}, x.numeral), x.name);
    };
    // accords d'une carte : la grille du geste (4 mesures), sinon ceux de la scène dans la nouvelle tonalité
    const cardChords = (g) => {
      const grid = g.grid ? K.fitGrid(g.grid, g.grid.length, SPB()) : K.adaptGrid(w.ctx.base.grid, w.ctx.base.key, g.to);
      const seen = [];
      grid.forEach((c) => (seen.length < 6 && !(seen.length && JSON.stringify(seen[seen.length - 1]) === JSON.stringify([c.degree, c.type, c.acc || 0, c.bass || 0])) ? seen.push([c.degree, c.type, c.acc || 0, c.bass || 0]) : null));
      return seen.map(([degree, type, acc, bass]) => chip(g.to, { degree, type, acc, bass }));
    };
    const card = (g) =>
      h(
        'div',
        {
          class: 'hm-ex pick bwk-card' + (g.id === w.g ? ' on' : ''), role: 'radio', tabindex: 0, 'aria-checked': String(g.id === w.g), 'data-g': g.id,
          onclick: () => kcPick(g.id),
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), kcPick(g.id)),
        },
        h(
          'div',
          { class: 'hm-ex-top' },
          h('b', { class: 'hm-ref-l' }, g.label),
          SS.helpTip(g.tip, g.label),
          h('span', { class: 'spacer' }),
          h('span', { class: 'bwi-state' }, g.id === w.g ? (playing ? '♪ en écoute' : 'choisi') : '▶ écouter')
        ),
        h('div', { class: 'bwk-to' }, 'vers ', h('b', {}, H.label(g.to))),
        h('div', { class: 'hm-progchords' }, ...cardChords(g)),
        h('div', { class: 'bwk-tags' }, ...g.tags.map((t) => h('span', { class: 'bwk-tag', style: `--tc:var(--c-${K.TAGS[t].color})` }, K.TAGS[t].label)))
      );
    const seg = (id, label, cur, opts, tip) =>
      h(
        'div',
        { class: 'bwi-row' },
        h('span', { class: 'bh-lbl' }, label),
        h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': label, id }, ...opts.map(([v, t, dis]) => h('button', { type: 'button', role: 'radio', 'data-v': String(v), class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), disabled: dis ? true : null, onclick: () => kcSet(id.slice(3).toLowerCase(), v) }, t))),
        tip ? SS.helpTip(tip, label) : null
      );
    const g = p && p.g;
    const card0 = h(
      'div',
      { class: 'bwi-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bwkTitle' },
      h(
        'header',
        { class: 'bwi-head' },
        h('h3', { id: 'bwkTitle' }, '⇅ Changement de tonalité'),
        SS.helpTip('Une modulation change le point de repos de la musique ; un changement de mode garde la même tonique et change la couleur. Choisis un geste : la chanson s’écoute à partir de la scène d’avant, avec le changement. Rien ne change tant que tu n’appliques pas.', 'Changement de tonalité'),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-icon', id: 'bwkClose', 'aria-label': 'Fermer sans rien changer', title: 'Fermer sans rien changer', onclick: closeKc, html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' })
      ),
      h(
        'div',
        { class: 'bwi-bar bwk-fromto' },
        h('button', { type: 'button', class: 'btn bt-btn bt-play' + (playing ? ' on' : ''), id: 'bwkPlay', disabled: !p, title: playing ? 'Pause' : 'Écouter à partir de la scène d’avant', 'aria-label': playing ? 'Pause' : 'Écouter', html: playing ? PAUSE : PLAY, onclick: () => {
            if (playing) {
              SS.audio.pause();
              L.paused = true;
            } else if (L.mode && L.paused) {
              L.paused = false;
              SS.audio.resume();
            } else kcHear(true);
            renderWiz();
          } }),
        h('button', { type: 'button', class: 'btn bt-btn bt-stop', id: 'bwkStop', title: 'Stop', 'aria-label': 'Stop', html: STOP, disabled: !L.mode, onclick: () => (stopListen(), renderWiz()) }),
        h('span', { class: 'bh-info' }, w.ctx.prev ? w.ctx.prev.name : 'Tonalité de la chanson'),
        h('span', { class: 'bwk-key' }, H.label(w.ctx.from)),
        h('span', { 'aria-hidden': 'true' }, '→'),
        h('span', { class: 'bh-info' }, w.ctx.name),
        h('span', { class: 'bwk-key to', id: 'bwkTo' }, g ? H.label(g.to) : '?')
      ),
      h(
        'div',
        { class: 'bwi-body' },
        h(
          'div',
          { class: 'bwi-row' },
          ...[{ id: 'all', label: 'Tous' }, ...fams].map((f) => h('button', { type: 'button', class: 'chip' + (f.id === w.fam ? ' active' : ''), 'data-fam': f.id, 'aria-pressed': String(f.id === w.fam), onclick: () => ((w.fam = f.id), renderWiz()) }, f.label))
        ),
        h('div', { class: 'bwi-props bwk-cards', role: 'radiogroup', 'aria-label': 'Gestes' }, ...list.map(card)),
        seg('bwkPass', 'Passage', w.pass, [[false, 'Direct'], [true, 'Préparé', !w.ctx.prev || !g || !g.iv]], 'Direct : la nouvelle tonalité arrive au premier temps, plus surprenant. Préparé : le dernier temps de la scène d’avant devient l’accord de dominante de la nouvelle tonalité (La7 avant Ré) ; plus d’attraction, puis un soulagement à l’arrivée.'),
        seg('bwkOwn', 'Accords', w.own, [[true, 'Les miens'], [false, 'Ceux du geste', !g || !g.grid]], 'Les miens : la scène garde ses accords, sur les mêmes degrés de la nouvelle tonalité (dans un autre mode, ils en prennent la couleur). Ceux du geste : la grille de la carte, répétée sur toute la scène.'),
        w.multi ? seg('bwkWhere', 'Où', w.where, [['all', `Chaque fois que ${secName(w.sec)} joue`], ['last', `Seulement la dernière fois`]], `Seulement la dernière fois : la dernière reprise de « ${secName(w.sec)} » devient une scène « ${secName(w.sec)} final », avec les mêmes réglages et la même mélodie, transposée. Avec un passage préparé, la reprise d’avant devient aussi une copie, qui porte l’accord de préparation sans toucher aux autres.`) : null,
        w.ctx.after.length ? seg('bwkFollow', 'Scènes d’après', w.follow, [[false, 'Gardent leur tonalité'], [true, 'Suivent']], `Scènes qui ne jouent qu’après « ${w.ctx.name} » : ${w.ctx.after.map((x) => x.name).join(', ')}. Suivent : elles passent dans la nouvelle tonalité elles aussi.`) : null
      ),
      h(
        'footer',
        { class: 'bwi-foot' },
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn', id: 'bwkCancel', onclick: closeKc }, 'Annuler'),
        h('button', { type: 'button', class: 'btn btn-accent', id: 'bwkApply', disabled: !p, onclick: applyKc }, g ? `Appliquer : ${g.label}` : 'Appliquer')
      )
    );
    const scroll = $('.bwi-body', box);
    const top = scroll ? scroll.scrollTop : 0;
    const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id || document.activeElement.dataset.g : null;
    box.replaceChildren(card0);
    $('.bwi-body', box).scrollTop = top;
    const f = focus && ($('#' + CSS.escape(focus), box) || $(`[data-g="${focus}"]`, box));
    (f || $('#bwkClose', box)).focus();
  }

  /** Menu « Pistes » : une case par piste (la batterie en une seule) ; la mélodie reste affichée. */
  function tracksMenu(cols, melIds) {
    const entries = [];
    const drums = cols.filter((c) => c.o.type === 'drum');
    cols.forEach((c) => {
      if (c.o.type === 'drum') {
        if (c === drums[0]) entries.push({ ids: drums.map((d) => d.id), name: 'Batterie', color: c.o.color });
      } else entries.push({ ids: [c.id], name: c.o.name, color: c.o.color, mel: melIds.has(c.id) });
    });
    const shownN = entries.filter((e) => e.mel || !e.ids.every((id) => S.hide.has(id))).length;
    const redraw = () => {
      S.tracksOpen = true;
      refreshMelFrame();
    };
    const box = h(
      'details',
      { class: 'bh-tracks', id: 'bwTracks' },
      h('summary', { class: 'btn btn-small', title: 'Choisir les pistes d’accompagnement affichées (la mélodie reste affichée)' }, `Pistes · ${shownN} / ${entries.length}`),
      h(
        'div',
        { class: 'bh-tpop', id: 'bwTracksPop' },
        ...entries.map((e) => {
          const cb = h('input', { type: 'checkbox', 'data-ids': e.ids.join(' '), disabled: !!e.mel });
          cb.checked = e.mel || !e.ids.every((id) => S.hide.has(id));
          cb.addEventListener('change', () => {
            e.ids.forEach((id) => (cb.checked ? S.hide.delete(id) : S.hide.add(id)));
            redraw();
          });
          return h('label', { class: e.mel ? 'mel' : '' }, cb, h('i', { style: `--c:${e.color}` }), h('span', {}, e.name), e.mel ? h('small', {}, 'mélodie') : null);
        }),
        h(
          'div',
          { class: 'bh-tbtns' },
          h('button', { type: 'button', class: 'btn btn-small', id: 'bwTracksAll', onclick: () => (S.hide.clear(), redraw()) }, 'Tout'),
          h('button', { type: 'button', class: 'btn btn-small', id: 'bwTracksMel', onclick: () => (cols.forEach((c) => !melIds.has(c.id) && S.hide.add(c.id)), redraw()) }, 'Aucune')
        )
      )
    );
    box.open = !!S.tracksOpen;
    box.addEventListener('toggle', () => (S.tracksOpen = box.open));
    return box;
  }

  /* ---------- Barre de piste (étapes Batterie à Mélodie) ----------
   * Le son et le kit se choisissent à l'étape Instruments (pas de menu « Piste » ici) ;
   * « Mix » : une pastille par instrument (Muet), et « Seule » (Solo de l'instrument de l'étape). Même S.wiz.mute / S.wiz.solo
   * que l'écoute : la boucle se tait vraiment, et le réglage vaut pour toutes les étapes.
   */
  /** Seule : le musicien de l'étape en solo ; re-clic : plus de solo. */
  function soloOnly(ids) {
    const same = S.wiz.solo.size === ids.length && ids.every((id) => S.wiz.solo.has(id));
    S.wiz.solo.clear();
    if (!same) ids.forEach((id) => S.wiz.solo.add(id));
    afterMS();
  }
  /** La barre « Mix » : une pastille par instrument, nommée par son type (comme dans la colonne des étapes), et Seule. `T` : l'instrument, ou « chords ». */
  function trackbar(T) {
    const chips = insSteps().map((t) => {
      const ids = t.cols.map((c) => c.id);
      const heard = ids.some((id) => !silenced(id));
      const label = t.title;
      return h(
        'button',
        {
          type: 'button',
          class: 'tb-chip' + (heard ? ' on' : '') + (isT(T) && t.id === T.id ? ' cur' : ''),
          style: `--c:${KIND_COLOR[t.kind]}`,
          'data-ins': t.id,
          'data-mu': t.musician,
          'aria-pressed': String(heard),
          title: heard ? `${label} s’entend : clic pour le couper` : `${label} est coupé : clic pour le réentendre`,
          // en solo, la pastille ajoute ou retire l'instrument du solo ; sinon elle coupe (Muet)
          onclick: () => toggleMS(S.wiz.solo.size ? S.wiz.solo : S.wiz.mute, ids),
        },
        h('i', {}),
        label
      );
    });
    const ids = isT(T) ? T.cols.map((c) => c.id) : [];
    const solo = ids.length > 0 && S.wiz.solo.size === ids.length && ids.every((id) => S.wiz.solo.has(id));
    return h(
      'div',
      { class: 'bw-trackbar', id: 'bwTrackbar', style: `--c:${isT(T) ? KIND_COLOR[T.kind] : 'var(--accent-2)'}` },
      h(
        'div',
        { class: 'tb-grp tb-listen' },
        h('span', { class: 'tb-lbl' }, 'Mix'),
        ...chips,
        ids.length
          ? h('button', { type: 'button', class: 'btn btn-small tb-solo' + (solo ? ' on' : ''), id: 'bwTbSolo', 'aria-pressed': String(solo), title: solo ? 'Revenir à tout le groupe' : `N’écouter que ${T.name}`, onclick: () => soloOnly(ids) }, 'Seule')
          : null
      )
    );
  }

  /* ---------- Aperçu en rouleau (Basse, Nappes, Arpèges) ----------
   * Les notes de la scène choisie, telles que la chanson les joue (wizSong().res), sous la bande des accords (couleur = fonction),
   * avec les barres de mesure ; la tête de lecture suit la boucle (markListen). Dessiné au rendu seulement.
   */
  const BLACK_PC = [1, 3, 6, 8, 10];
  function rollBox(sc, T) {
    const kind = T.kind;
    const mine = [T.col];
    const total = sc.bars * SPB();
    const spans = sceneSpans(sc);
    const events = mine.flatMap((c) => ((sc.data[c.id] || {}).events || []).map((e) => ({ ...e, col: c })));
    const all = events.flatMap((e) => e.notes);
    const color = KIND_COLOR[kind];
    const NS = 'http://www.w3.org/2000/svg';
    const el = (name, attrs, parent) => {
      const n = document.createElementNS(NS, name);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (parent) parent.append(n);
      return n;
    };
    const lo = (all.length ? Math.min(...all) : 60) - 1;
    const hi = Math.max(all.length ? Math.max(...all) : 71, lo + 11) + 1;
    const rows = hi - lo + 1;
    const svg = el('svg', { viewBox: `0 0 ${total} ${rows}`, preserveAspectRatio: 'none', class: 'bw-roll-svg', 'aria-hidden': 'true' });
    const tonic = sc.key ? tonicPc(sc.key.tonic) : -1;
    for (let m = lo; m <= hi; m++) {
      const pc = ((m % 12) + 12) % 12;
      if (pc === tonic || BLACK_PC.includes(pc)) el('rect', { x: 0, y: hi - m, width: total, height: 1, class: pc === tonic ? 'bw-rt' : 'bw-rb' }, svg);
    }
    for (let s = 0; s < total; s += BEAT()) el('line', { x1: s, x2: s, y1: 0, y2: rows, class: s % SPB() === 0 ? 'bw-rbar' : 'bw-rbeat' }, svg);
    // note d'approche (basse) : dernière attaque d'un accord, hors de l'accord, juste avant le suivant
    const spanAt = (step) => spans.find((x) => step >= x.step && step < x.step + x.len);
    const isAppr = (e) => {
      if (kind !== 'bass') return false;
      const sp = spanAt(e.step);
      if (!sp || e.step + e.len < sp.step + sp.len - 1) return false;
      return e.notes.every((n) => !sp.info.pcs.includes(((n % 12) + 12) % 12)) && spans.some((x) => x.step === sp.step + sp.len);
    };
    // basse : les notes se cliquent (accent) ; la ligne « Accents » est dans son panneau (accPanel)
    const acc = kind === 'bass' ? accOf(sc.sec, T) : null;
    const per = acc ? BS().accentPeriod(acc.repeat, sc.bars) : 0;
    const isAcc = (e) => !!acc && acc.steps.includes(e.step % per);
    events.forEach((e) => {
      const appr = isAppr(e);
      e.notes.forEach((n) => el('rect', { 'data-s': e.step, 'data-e': e.step + e.len, x: e.step + 0.08, y: hi - n + 0.1, width: Math.max(0.5, Math.min(e.len, total - e.step) - 0.16), height: 0.8, class: 'bw-rn' + (appr ? ' appr' : '') + (isAcc(e) ? ' ac' : '') }, svg));
    });
    const pct = (x) => `${((100 * x) / total).toFixed(3)}%`;
    const chords = h(
      'div',
      { class: 'bw-rchords' },
      ...spans.map((x) => h('span', { class: `bw-rc role-${x.info.role.id}`, style: `left:${pct(x.step)};width:${pct(x.len)}`, title: `${x.info.name} · ${x.info.numeral} — ${x.info.role.text}` }, x.info.name))
    );
    const empty = all.length ? null : h('p', { class: 'bw-rempty' }, 'Pas de notes dans cette scène.');
    if (!acc) return h('div', { class: 'bw-roll', id: 'bwRoll', 'data-scene': sc.id, 'data-bars': sc.bars, style: `--c:${color}`, role: 'img', 'aria-label': `Notes de la scène ${sc.name}` }, chords, h('div', { class: 'bw-rbody' }, svg, h('i', { class: 'bw-roll-ph', hidden: true })), empty);
    const names = SS.NOTE_NAMES_FR;
    const nb = events.map((e) => {
      const on = isAcc(e);
      const n = e.notes[0];
      return h('button', {
        type: 'button', class: 'bw-rnb' + (on ? ' ac' : ''), 'data-s': e.step, 'data-e': e.step + e.len, 'aria-pressed': String(on),
        style: `left:${pct(e.step)};width:${pct(Math.min(e.len, total - e.step))};top:${((100 * (hi - n)) / rows).toFixed(3)}%;height:${(100 / rows).toFixed(3)}%`,
        'aria-label': `${names[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}, pas ${e.step + 1}${on ? ', accentuée' : ''}`,
        title: on ? 'Note accentuée : clic pour la retirer' : 'Clic : accentuer cette note',
        onclick: () => toggleAccent(sc, T, e.step, `#bwRoll .bw-rnb[data-s="${e.step}"]`),
      });
    });
    return h(
      'div',
      { class: 'bw-roll bw-roll-acc', id: 'bwRoll', 'data-scene': sc.id, 'data-bars': sc.bars, style: `--c:${color}`, role: 'group', 'aria-label': `Notes de la scène ${sc.name}` },
      h(
        'div',
        { class: 'bw-rscr' },
        h(
          'div',
          { class: 'bw-rin', style: `--n:${total}` },
          chords,
          h('div', { class: 'bw-rbody' }, svg, ...nb, h('i', { class: 'bw-roll-ph', hidden: true }))
        )
      ),
      empty
    );
  }

  /* ---------- Accents de la basse (parts[section].inst[id].accents, js/bandsong.js) ----------
   * Un accent est posé sur un pas d'une période (16 pas : chaque mesure, 32 : chaque 2 mesures, ou toute la scène) : toutes les notes
   * qui commencent à ce pas, modulo la période, sont plus fortes (vélocité) et, si « Ouvre le filtre » est allumé, ouvrent le filtre.
   */
  /** Accents de la scène pour cet instrument (jamais null : réglages par défaut, sans pas). */
  const accOf = (sec, T) => BS().normalizeAccents((partOf(sec, T) || {}).accents) || { ...BS().ACC_DEFAULT, steps: [] };
  const noteSteps = (sc, T) => (((sc.data[T.col.id] || {}).events) || []).map((e) => e.step);
  /** Nombre d'accents du motif qui tombent sur une note de la scène. */
  function accCount(sc, T) {
    const A = accOf(sc.sec, T);
    if (!A.steps.length) return 0;
    const per = BS().accentPeriod(A.repeat, sc.bars);
    const has = new Set(noteSteps(sc, T).map((s) => s % per));
    return A.steps.filter((s) => has.has(s)).length;
  }
  /** Écrit les accents (sans redessiner) ; des accents sans pas et aux réglages par défaut disparaissent. */
  function writeAcc(sc, T, patch) {
    const next = BS().normalizeAccents({ ...accOf(sc.sec, T), ...patch });
    const d = BS().ACC_DEFAULT;
    const blank = !next.steps.length && next.repeat === 1 && next.force === d.force && !next.filter && next.bright === d.bright;
    putPart(sc.sec, T, { accents: blank ? undefined : next });
  }
  function putAcc(sc, T, patch, focus) {
    writeAcc(sc, T, patch);
    partChanged(focus);
  }
  function toggleAccent(sc, T, step, focus) {
    const A = accOf(sc.sec, T);
    const s = step % BS().accentPeriod(A.repeat, sc.bars);
    putAcc(sc, T, { steps: A.steps.includes(s) ? A.steps.filter((x) => x !== s) : [...A.steps, s] }, focus);
  }
  /* Panneau « Accents » : affichage seulement (pas dans la chanson créée), par instrument et par scène, gardé dans le brouillon
   * (S.wiz.accView) comme l'état replié des courbes : absent = fermé (par défaut), 'open' = ouvert, 'fold' = replié sur sa tête.
   * Fermer ne touche pas aux accents. */
  const accKey = (sc, T) => `${T.id}|${sc.sec}`;
  const accView = (sc, T) => (S.wiz.accView || (S.wiz.accView = {}))[accKey(sc, T)] || null;
  function setAccView(sc, T, v, focus) {
    const m = S.wiz.accView || (S.wiz.accView = {});
    if (v) m[accKey(sc, T)] = v;
    else delete m[accKey(sc, T)];
    renderWiz(); // l'affichage seul change : la lecture continue
    const f = focus && $(focus);
    if (f) f.focus();
  }
  /** Panneau « Accents » (basse) : tête comme une courbe (chevron, ×), ligne de points, répétition, puis la carte des motifs. */
  function accPanel(sc, T) {
    const view = accView(sc, T);
    if (!view) return null;
    const fold = view === 'fold';
    const A = accOf(sc.sec, T);
    const per = BS().accentPeriod(A.repeat, sc.bars);
    const events = ((sc.data[T.col.id] || {}).events || []);
    const on = (e) => A.steps.includes(e.step % per);
    const k = events.filter(on).length;
    const pct = (x) => `${((100 * x) / (sc.bars * SPB())).toFixed(3)}%`;
    const head = h(
      'div',
      { class: 'bwau-lh' },
      h('button', { type: 'button', class: 'bwau-xb bwau-fold', id: 'bwAccFold', 'aria-expanded': String(!fold), 'aria-label': `${fold ? 'Afficher' : 'Masquer'} le panneau Accents`, title: fold ? 'Afficher' : 'Masquer (les accents continuent de jouer)', onclick: () => setAccView(sc, T, fold ? 'open' : 'fold', '#bwAccFold') }, fold ? '▸' : '▾'),
      h('i', { class: 'bwau-sq' }),
      h('b', {}, 'Accents'),
      h('span', { class: 'bwau-rd', id: 'bwAccCount' }, `${k} sur ${events.length} notes`),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'bwau-xb', id: 'bwAccClose', 'aria-label': 'Fermer le panneau Accents', title: 'Fermer le panneau (les accents sont gardés)', onclick: () => setAccView(sc, T, null, '#bwAutoBtn') }, '×')
    );
    const body = [];
    if (!fold) {
      const dots = events.map((e) =>
        h('button', {
          type: 'button', class: 'bw-acell' + (on(e) ? ' ac' : '') + (e.step >= per ? ' echo' : ''), 'data-s': e.step, 'aria-pressed': String(on(e)),
          style: `left:${pct(e.step)};width:${pct(1)}`,
          'aria-label': `Accent, pas ${e.step + 1}${on(e) ? ', accentué' : ''}`,
          onclick: () => toggleAccent(sc, T, e.step, `#bwAccPanel .bw-acell[data-s="${e.step}"]`),
        }, h('i'))
      );
      const reps = [[1, 'Répéter chaque mesure'], [2, 'chaque 2 mesures'], ['scene', 'toute la scène']];
      const hint = { 1: 'Le motif d’une mesure se répète sur chacune des mesures de la scène (les points hachurés en reprennent le motif).', 2: 'Un motif de 2 mesures, repris toutes les 2 mesures.', scene: 'Les accents sont posés une seule fois pour toute la scène.' }[A.repeat];
      body.push(
        h('div', { class: 'bwau-xs', 'data-xs': '' }, h('div', { class: 'bwau-in' }, h('div', { class: 'bw-acells', role: 'group', 'aria-label': 'Accents, un point par note' }, ...dots))),
        h('div', { class: 'bwp-row' }, partSeg('Le motif d’accents', 'bwAccRep', reps, A.repeat, (v) => setAccRepeat(sc, T, v))),
        h('p', { class: 'dlg-hint', id: 'bwAccHint', 'data-helpify': true }, hint),
        accentsCard(sc, T)
      );
    }
    return h('section', { class: 'bwp-card bw-card bwau bwac' + (fold ? ' fold' : ''), id: 'bwAccPanel', style: `--n:${sc.bars * SPB()};--c:${KIND_COLOR.bass}`, 'aria-label': `Accents de « ${sc.name} »` }, head, ...body);
  }
  /** Change la répétition : en grandissant le motif est recopié (même rendu), en rétrécissant on garde le début. */
  function setAccRepeat(sc, T, repeat) {
    const A = accOf(sc.sec, T);
    const from = BS().accentPeriod(A.repeat, sc.bars);
    const to = BS().accentPeriod(repeat, sc.bars);
    const steps = to > from ? Array.from({ length: Math.ceil(to / from) }, (_, k) => A.steps.map((s) => s + k * from)).flat().filter((s) => s < to) : A.steps.filter((s) => s < to);
    putAcc(sc, T, { repeat, steps }, `#bwAccRep [data-v="${repeat}"]`);
  }
  /** Après un changement de jeu (mode, pédale, registre) : on garde les accents qui tombent encore sur une note. */
  function pruneAccents(sc, T) {
    const A = accOf(sc.sec, T);
    if (!A.steps.length) return;
    const { res } = wizSong();
    const x = res && res.scenes.find((s) => s.sec === sc.sec);
    if (!x) return;
    const per = BS().accentPeriod(A.repeat, x.bars);
    const has = new Set(noteSteps(x, T).map((s) => s % per));
    const keep = A.steps.filter((s) => has.has(s));
    if (keep.length !== A.steps.length) writeAcc(sc, T, { steps: keep });
  }
  let accLast = null; // dernier motif posé { clé, id, pas } : « Aléatoire léger » n'est pas recalculable
  function applyAccPreset(sc, T, id) {
    const A = accOf(sc.sec, T);
    const p = BS().ACC_PRESETS.find((x) => x[0] === id);
    const repeat = p[3] === 2 && A.repeat === 1 ? 2 : A.repeat;
    const per = BS().accentPeriod(repeat, sc.bars);
    const steps = BS().accentPreset(id, noteSteps(sc, T), per, id === 'rand' ? Date.now() % 100000 : 0);
    writeAcc(sc, T, { steps, repeat });
    // motif repéré tel que rangé (normalisé), avant le nouveau rendu
    accLast = { key: sc.sec + '/' + T.id, id, steps: JSON.stringify(accOf(sc.sec, T).steps) };
    partChanged(`.bwa-pat[data-id="${id}"]`);
  }
  /** Motif prêt qui correspond aux accents de la scène ('custom' : à la main, 'none' : aucun). */
  function accPatOf(sc, T) {
    const A = accOf(sc.sec, T);
    if (!A.steps.length) return 'none';
    const per = BS().accentPeriod(A.repeat, sc.bars);
    const j = JSON.stringify(A.steps);
    if (accLast && accLast.key === sc.sec + '/' + T.id && accLast.steps === j) return accLast.id;
    const f = BS().ACC_PRESETS.find((p) => p[0] !== 'rand' && p[0] !== 'none' && JSON.stringify(BS().accentPreset(p[0], noteSteps(sc, T), per)) === j);
    return f ? f[0] : 'custom';
  }
  const accForce = (v) => `+${(v * 0.06).toFixed(1).replace('.0', '')} dB / vélocité ${Math.round(100 + v * 0.27)}`;
  /** Petit dessin d'un motif prêt : une mesure de 16 pas, les accents en vert vif. */
  function accPatSvg(id) {
    const on = id === 'rand' ? [0, 6, 9] : BS().accentPreset(id, Array.from({ length: 16 }, (_, i) => i), 16);
    return `<svg viewBox="0 0 96 16" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: 16 }, (_, s) => `<rect x="${s * 6 + 1}" y="${on.includes(s) ? 1 : 9}" width="4" height="${on.includes(s) ? 14 : 6}" rx="1" fill="${on.includes(s) ? '#9dff8f' : 'currentColor'}" opacity="${on.includes(s) ? 1 : 0.35}"/>`).join('')}</svg>`;
  }
  /**
   * Potentiomètre rond (rendu des potentiomètres d'Arp One) : glisser, molette, flèches ; `live(v)` à chaque geste (texte), `commit(v)` au lâcher.
   * Rend l'élément ; `text` (facultatif) est tenu à jour par l'appelant dans live.
   */
  function dialKnob(id, label, value, { live, commit, small }) {
    let v = value;
    const num = h('b', {}, String(v));
    const ring = h('div', { class: 'arp-knob-ring' }, h('div', { class: 'arp-knob-cap' }, num));
    const dial = h('div', { class: 'arp-knob-dial bwa-dial' + (small ? ' s' : ''), id, role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(v) }, ring);
    const paint = () => {
      ring.style.setProperty('--p', v + '%');
      num.textContent = String(v);
      dial.setAttribute('aria-valuenow', String(v));
      live(v);
    };
    const set = (x) => ((v = Math.max(0, Math.min(100, Math.round(x)))), paint());
    let drag = null;
    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dial.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, v, moved: false };
    });
    dial.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.moved = true;
      set(drag.v + (drag.y - e.clientY) * 0.6);
    });
    const end = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) commit(v);
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointercancel', end);
    let wt = 0;
    dial.addEventListener('wheel', (e) => {
      e.preventDefault();
      set(v + (e.deltaY < 0 ? 2 : -2));
      clearTimeout(wt);
      wt = setTimeout(() => commit(v), 350);
    }, { passive: false });
    dial.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20 }[e.key];
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : d != null ? v + d : null;
      if (to == null) return;
      e.preventDefault();
      set(to);
      commit(v);
    });
    paint();
    return dial;
  }
  /** Carte « Accents » de l'onglet Basse : motifs prêts, force, ouverture du filtre. */
  function accentsCard(sc, T) {
    const A = accOf(sc.sec, T);
    const pat = accPatOf(sc, T);
    const fl = h('small', { id: 'bwAccForceText' }, accForce(A.force));
    const fv = h('span', { id: 'bwAccForceNum' }, String(A.force));
    const force = dialKnob('bwAccForce', 'Force de l’accent', A.force, { live: (v) => ((fl.textContent = accForce(v)), (fv.textContent = String(v))), commit: (v) => putAcc(sc, T, { force: v }, '#bwAccForce') });
    const bv = h('span', { id: 'bwAccBrightNum' }, String(A.bright));
    const bright = dialKnob('bwAccBright', 'Brillance', A.bright, { small: true, live: (v) => (bv.textContent = String(v)), commit: (v) => putAcc(sc, T, { bright: v }, '#bwAccBright') });
    const hint = pat === 'custom' ? 'Motif personnalisé : tu as touché des notes à la main.' : A.steps.length && !accCount(sc, T) ? 'Aucune note du mode de jeu ne tombe sur ces accents.' : 'Choisir un motif remplit la ligne de points ci-dessus.';
    return h(
      'div',
      { class: 'bwa-card', id: 'bwAcc' },
      h('div', { class: 'bwp-ch' }, h('b', {}, 'Motifs'), SS.helpTip('Des notes plus fortes, pour faire respirer la basse.', 'Motifs'), h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwAccClear', disabled: !A.steps.length, onclick: () => putAcc(sc, T, { steps: [] }, '#bwAccClear') }, 'Effacer')),
      h(
        'div',
        { class: 'bwa-accgrid' },
        h(
          'div',
          { class: 'bwa-side' },
          h('div', { class: 'bh-lbl' }, 'Motifs prêts'),
          h('div', { class: 'bwa-pats', role: 'radiogroup', 'aria-label': 'Motifs d’accents' },
            ...BS().ACC_PRESETS.map(([id, name, tip]) => h('button', { type: 'button', role: 'radio', class: 'bwa-pat' + (pat === id ? ' on' : ''), 'data-id': id, 'aria-checked': String(pat === id), onclick: () => applyAccPreset(sc, T, id) }, h('b', {}, name), h('span', { html: accPatSvg(id) }), h('small', {}, tip || ' ')))),
          h('p', { class: 'dlg-hint', id: 'bwAccPatHint', 'data-helpify': pat !== 'custom' && !(A.steps.length && !accCount(sc, T)) || null }, hint)
        ),
        h(
          'div',
          { class: 'bwa-side' },
          h('div', { class: 'bwa-ctl' }, force, h('div', { class: 'bwa-txt' }, h('b', {}, 'Force ', fv), fl)),
          h(
            'div',
            { class: 'bwa-filt' },
            h('div', { class: 'bwa-ctl' },
              h('button', { type: 'button', class: 'bwa-sw', id: 'bwAccFilter', role: 'switch', 'aria-checked': String(A.filter), 'aria-label': 'Ouvre le filtre', onclick: () => putAcc(sc, T, { filter: !A.filter }, '#bwAccFilter') }),
              h('div', { class: 'bwa-txt' }, h('b', {}, 'Ouvre le filtre'), h('small', {}, 'L’accent ouvre le filtre : la basse acide.'))),
            A.filter ? h('div', { class: 'bwa-ctl bwa-sub' }, bright, h('div', { class: 'bwa-txt' }, h('b', {}, 'Brillance ', bv), h('small', {}, 'Jusqu’où le filtre s’ouvre.'))) : null
          )
        )
      )
    );
  }

  /* ---------- Automation par scène (parts[section].inst[id].auto, js/bandsong.js) ----------
   * Rien n'est affiché tant qu'on n'ajoute pas de courbe : le bouton « Automation » de la tête de scène ouvre le menu des réglages.
   * Chaque courbe a son panneau sous le piano-roll (ou sous la tête, sans piano-roll), aligné sur les mesures : formes prêtes,
   * deux réglages, retouche au dessin (glisser un point, double-clic pour en ajouter, clic droit ou Alt+clic pour l'enlever :
   * la forme devient « Dessinée »). Un panneau se replie en une ligne ; une courbe repliée joue quand même.
   */
  const AU = () => SS.bandSong;
  const AU_H = 72; // hauteur d'une courbe (px)
  const AU_PAD = 8;
  const AU_SHAPES = [['flat', 'Plate'], ['rise', 'Montée'], ['fall', 'Descente'], ['open', 'Ouvre puis ferme'], ['close', 'Ferme puis ouvre'], ['lfo', 'LFO lent'], ['steps', 'Marches'], ['final', 'Montée finale'], ['breath', 'Respiration']];
  const AU_LABELS = { flat: ['Niveau'], rise: ['Début', 'Fin'], fall: ['Début', 'Fin'], open: ['Bords', 'Sommet'], close: ['Bords', 'Creux'], lfo: ['Profondeur', 'Centre'], steps: ['Début', 'Fin'], final: ['Niveau', 'Sommet'], breath: ['Bas', 'Haut'] };
  let autoOpen = null; // « instrument|scène » dont le menu est ouvert
  let autoBound = false;
  let autoProj = null;
  const autoKey = (sc, T) => `${T.id}|${sc.sec}`;
  /** Courbes posées dans l'assistant pour cet instrument dans la scène ({} si aucune). */
  const ownAuto = (sec, T) => AU().normalizeAuto((partOf(sec, T) || {}).auto) || {};
  /** Réglages des courbes du modèle pour cet instrument dans la scène : { réglage: 'off' (retirée) | 'hide' (repliée) }. */
  const modelState = (sec, T) => (partOf(sec, T) || {}).autoModel || {};
  /** Courbes écrites dans le plan du modèle (sec.auto[rôle], ex. « Néons en fuite ») : { réglage: courbe dessinée }. */
  function modelAuto(sec, T) {
    const s = spec() && !cover() && specEff().sections[sec];
    return s && s.auto ? AU().planCurves(s, T.role, s.bars) : {};
  }
  /**
   * Courbes de la scène pour cet instrument ({} si aucune) : celles du modèle (model: true, tant qu'on ne les a ni retouchées ni
   * retirées), puis les siennes. Une courbe retouchée remplace celle du modèle (mine: true si le modèle en avait une).
   */
  function autoOf(sec, T) {
    const own = ownAuto(sec, T);
    const ms = modelState(sec, T);
    const out = {};
    Object.entries(modelAuto(sec, T)).forEach(([k, c]) => {
      if (own[k]) out[k] = { ...own[k], mine: true };
      else if (ms[k] !== 'off') out[k] = { ...c, model: true, ...(ms[k] === 'hide' ? { hidden: true } : {}) };
    });
    return { ...own, ...out };
  }
  const autoCount = (sec, T) => (mutedIn(sec, T) ? 0 : Object.keys(autoOf(sec, T)).length);
  /** Écrit les courbes de la scène (sans redessiner) ; aucune courbe : le champ disparaît. Les courbes du modèle restent à part. */
  function setAuto(sc, T, next) {
    const own = {};
    Object.entries(next).forEach(([k, v]) => {
      if (v.model) return;
      const { mine, ...o } = v;
      own[k] = o;
    });
    putPart(sc.sec, T, { auto: Object.keys(own).length ? own : undefined });
  }
  /** Change l'état d'une courbe du modèle (null : comme dans le modèle). */
  function setModelState(sc, T, id, v) {
    const m = { ...modelState(sc.sec, T) };
    if (v) m[id] = v;
    else delete m[id];
    putPart(sc.sec, T, { autoModel: Object.keys(m).length ? m : undefined });
  }
  /** Après un changement : la chanson est refaite et on l'entend (la mélodie : sans remonter son panneau). */
  function autoChanged(sc, T, focus) {
    if (T.kind !== 'melody') return partChanged(focus);
    afterLead(sc.sec);
    const f = focus && $(focus);
    if (f) f.focus();
  }
  /** Ce réglage est-il proposé pour cet instrument (réglages du son : synthés seulement, comme SS.autoParamsFor) ? */
  function autoAllowed(T, id) {
    if (id === 'vel') return true;
    autoProj = autoProj || SS.newProject();
    try {
      return SS.autoParamsFor(SS.newTrack(T.col.o, autoProj)).some((P) => P.id === id);
    } catch (e) {
      return !AU().SCENE_AUTO.find((x) => x.id === id).voice;
    }
  }
  const autoFmt = (id, n) => {
    const v = AU().autoReal(id, n);
    const num = (x, d = 2) => Math.abs(x).toFixed(d).replace('.', ',');
    if (id === 'filter') return (v < 0 ? '−' : '+') + num(v);
    if (id === 'vel') return 'vél. ' + Math.round(v);
    if (id === 'vcf' || id === 'fdecay' || id === 'lfoamt') return SS.autoFormat(id, v);
    return Math.round(v * 100) + ' %';
  };
  const autoPct = (n) => Math.round(n * 100) + ' %';
  /** « Montée +0,20 → +0,70 », « Respiration vél. 80 ↔ vél. 112 »… */
  function autoReadout(id, spec, len) {
    const ys = AU().autoPoints(spec, len).map((p) => p[1]);
    if (spec.shape === 'flat') return autoFmt(id, ys[0]);
    if (['open', 'close', 'lfo', 'breath'].includes(spec.shape)) return `${autoFmt(id, Math.min(...ys))} ↔ ${autoFmt(id, Math.max(...ys))}`;
    return `${autoFmt(id, ys[0])} → ${autoFmt(id, ys[ys.length - 1])}`;
  }
  const autoSummary = (id, spec, len) => (spec.shape === 'drawn' ? 'Dessinée' : nameOf(AU_SHAPES, spec.shape)) + ' ' + autoReadout(id, spec, len);
  const AU_CURVE_IC = '<svg viewBox="0 0 12 9" aria-hidden="true"><path d="M1 7.5C3 7.5 3.5 1.5 6 1.5S9 7.5 11 7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  /** Pastille « auto » de la colonne des scènes, ajoutée à la ligne de la scène (texte ou élément .bwa-ssub). */
  function withAutoBadge(line, x, T) {
    const n = autoCount(x.sec, T);
    if (!n) return line;
    const ps = AU().SCENE_AUTO.filter((p) => autoOf(x.sec, T)[p.id]);
    const badge = h('em', { class: 'bwau-badge', title: `${n} courbe${n > 1 ? 's' : ''} d’automation : ${ps.map((p) => p.name).join(', ')}` }, h('i', { html: AU_CURVE_IC }), 'auto',
      h('span', { class: 'bwau-dots' }, ...ps.map((p) => h('i', { style: `background:${p.color}` }))));
    if (line && line.nodeType) return line.append(badge), line;
    return h('span', { class: 'bwa-ssub' }, h('span', {}, line || ''), badge);
  }

  /* --- dessin d'une courbe --- */
  const yOfN = (n, hh = AU_H, pad = AU_PAD) => pad + (1 - n) * (hh - 2 * pad);
  /** SVG d'une courbe sur `len` pas (largeur = la scène, étirée) ; les points sont des éléments HTML par-dessus. */
  function autoSvg(pts, len, color, hh, pad, mini) {
    const bars = Math.max(1, Math.round(len / SPB()));
    let grid = '';
    for (let b = 0; b <= bars; b++) grid += `M${b * SPB()} 0V${hh}`;
    let beats = '';
    for (let b = 1; b < bars * 4; b++) if (b % 4) beats += `M${b * 4} 0V${hh}`;
    const xy = pts.map(([x, y]) => `${x} ${yOfN(y, hh, pad).toFixed(1)}`);
    const first = pts[0] || [0, 0.5];
    const last = pts[pts.length - 1] || [0, 0.5];
    const path = `M0 ${yOfN(first[1], hh, pad).toFixed(1)}` + xy.map((p) => `L${p}`).join('') + `L${len} ${yOfN(last[1], hh, pad).toFixed(1)}`;
    const vec = 'vector-effect="non-scaling-stroke"';
    return `<svg viewBox="0 0 ${len} ${hh}" preserveAspectRatio="none" width="100%" height="${hh}" aria-hidden="true"><path d="${beats}" stroke="rgba(255,255,255,.05)" stroke-width="1" fill="none" ${vec}/><path d="${grid}" stroke="#4a4a58" stroke-width="1" fill="none" ${vec}/>${mini ? '' : `<path d="M0 ${yOfN(0.5, hh, pad)}H${len}" stroke="rgba(255,255,255,.12)" stroke-width="1" stroke-dasharray="3 5" fill="none" ${vec}/>`}<path d="${path}L${len} ${hh}L0 ${hh}Z" fill="${color}" stroke="none" opacity=".16"/><path d="${path}" fill="none" stroke="${color}" stroke-width="${mini ? 1.8 : 2.4}" stroke-linejoin="round" ${vec}/></svg>`;
  }
  /** Petit dessin d'une forme prête (pour ses puces). */
  const autoMini = (spec, len) => {
    const pts = AU().autoPoints(spec, len);
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${((100 * x) / Math.max(1, len - 1)).toFixed(1)} ${(14 - y * 12).toFixed(1)}`).join('');
    return `<svg viewBox="0 0 100 15" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  };

  /* --- menu et bouton de la tête de scène --- */
  function closeAutoMenu(focusBtn) {
    if (!autoOpen) return;
    autoOpen = null;
    const w = $('.bwau-add');
    if (!w) return;
    const m = $('.bwau-menu', w);
    if (m) m.remove();
    const b = $('.bwau-btn', w);
    if (b) {
      b.setAttribute('aria-expanded', 'false');
      if (focusBtn) b.focus();
    }
  }
  function bindAutoMenu() {
    if (autoBound) return;
    autoBound = true;
    document.addEventListener('pointerdown', (e) => {
      if (autoOpen && !(e.target.closest && e.target.closest('.bwau-add'))) closeAutoMenu(false);
    });
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || !autoOpen) return;
        e.preventDefault();
        e.stopPropagation();
        closeAutoMenu(true);
      },
      true
    );
  }
  /** Basse : section « Accents » du menu (hors paramètres d'automation) ; l'entrée ouvre ou ferme le panneau. */
  function accMenuItems(sc, T) {
    const shown = !!accView(sc, T);
    const n = accCount(sc, T);
    return [
      h('div', { class: 'bwau-mh bwau-msep' }, 'Accents'),
      h(
        'button',
        { type: 'button', role: 'menuitemcheckbox', class: 'bwau-item', id: 'bwauAcc', 'aria-checked': String(shown), style: `--pc:${KIND_COLOR.bass}`, onclick: () => setAccView(sc, T, shown ? null : 'open', '#bwauAcc') },
        h('i'),
        h('span', {}, (shown ? '✓ ' : '') + 'Accents' + (n ? ` · ${n}` : '')),
        h('small', {}, shown ? 'ouvert' : 'des notes plus fortes')
      ),
    ];
  }
  function autoMenuEl(sc, T) {
    const specs = autoOf(sc.sec, T);
    const n = Object.keys(specs).length;
    const vis = Object.values(specs).filter((s) => !s.hidden).length;
    const items = AU().SCENE_AUTO.map((p) => {
      const added = !!specs[p.id];
      const off = !autoAllowed(T, p.id);
      return h(
        'button',
        {
          type: 'button', role: 'menuitemcheckbox', class: 'bwau-item', 'aria-checked': String(added), 'data-param': p.id, style: `--pc:${p.color}`, disabled: added || off,
          onclick: () => {
            setAuto(sc, T, { ...autoOf(sc.sec, T), [p.id]: AU().newAutoSpec(p.id) });
            autoChanged(sc, T, '.bwau-item:not(:disabled)');
          },
        },
        h('i'),
        h('span', {}, (added ? '✓ ' : '') + (p.menu || p.name), p.sub ? h('small', {}, ` · ${p.sub}`) : null),
        h('small', {}, added ? (specs[p.id].model ? 'modèle' : 'ajouté') : off ? 'synthés seulement' : p.voice ? 'synthé' : '')
      );
    });
    const all = (hidden) => () => {
      const cur = autoOf(sc.sec, T);
      setAuto(sc, T, Object.fromEntries(Object.entries(cur).map(([k, s]) => [k, { ...s, hidden: hidden || undefined }])));
      Object.entries(cur).forEach(([k, s]) => s.model && setModelState(sc, T, k, hidden ? 'hide' : null));
      renderWiz(); // l'affichage seul change : la lecture continue
      const f = $('.bwau-menu .bwau-item');
      if (f) f.focus();
    };
    const menu = h(
      'div',
      { class: 'bwau-menu', role: 'menu', 'aria-label': `Ajouter une automation à « ${sc.name} »` },
      h('div', { class: 'bwau-mh' }, `Ajouter une automation à « ${sc.name} »`),
      ...items,
      h('div', { class: 'bwau-mh' }, 'Panneaux'),
      h('div', { class: 'bwau-mrow' },
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwauHideAll', disabled: !vis, onclick: all(true) }, 'Tout masquer'),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwauShowAll', disabled: !n || vis === n, onclick: all(false) }, 'Tout afficher')),
      ...(T.kind === 'bass' ? accMenuItems(sc, T) : [])
    );
    menu.addEventListener('keydown', (e) => {
      const list = [...menu.querySelectorAll('button:not(:disabled)')];
      const i = list.indexOf(document.activeElement);
      const to = e.key === 'ArrowDown' ? list[(i + 1) % list.length] : e.key === 'ArrowUp' ? list[(i - 1 + list.length) % list.length] : e.key === 'Home' ? list[0] : e.key === 'End' ? list[list.length - 1] : null;
      if (!to) return;
      e.preventDefault();
      to.focus();
    });
    return menu;
  }
  /** Bouton « Automation · n ▾ » et son menu (dans la tête de la scène). */
  function autoButton(sc, T) {
    bindAutoMenu();
    if (autoOpen && autoOpen !== autoKey(sc, T)) autoOpen = null; // on a changé de scène ou d'instrument
    const n = Object.keys(autoOf(sc.sec, T)).length;
    const open = autoOpen === autoKey(sc, T);
    const btn = h('button', { type: 'button', class: 'btn btn-small bwau-btn' + (n ? ' has' : ''), id: 'bwAutoBtn', 'aria-haspopup': 'menu', 'aria-expanded': String(open), title: 'Ajouter une courbe d’automation (filtre, volume, vélocité…) à cette scène' }, `Automation${n ? ` · ${n}` : ''} ▾`);
    const w = h('span', { class: 'bwau-add' }, btn, open ? autoMenuEl(sc, T) : null);
    btn.addEventListener('click', () => {
      if (autoOpen === autoKey(sc, T)) return closeAutoMenu(true);
      autoOpen = autoKey(sc, T);
      const m = autoMenuEl(sc, T);
      w.append(m);
      btn.setAttribute('aria-expanded', 'true');
      const f = m.querySelector('button:not(:disabled)');
      if (f) f.focus();
    });
    return w;
  }

  /* --- panneaux des courbes --- */
  /** Réglages (curseurs, période) d'une courbe prête, ou « Revenir à la forme ». */
  function autoControls(sc, T, p, spec, live) {
    const id = p.id;
    if (spec.mine) return h('div', { class: 'bwau-lcn' }, h('button', { type: 'button', class: 'bwau-rev', onclick: () => revertModel(sc, T, id) }, '↺ Revenir au modèle'));
    if (spec.model) return null;
    if (spec.shape === 'drawn') {
      const from = spec.from;
      return h('div', { class: 'bwau-lcn' }, h('button', { type: 'button', class: 'bwau-rev', onclick: () => revertAuto(sc, T, id) }, from ? `↺ Revenir à la forme « ${nameOf(AU_SHAPES, from)} »` : '↺ Revenir à une courbe plate'));
    }
    const labels = AU_LABELS[spec.shape];
    const sl = (which, i) => {
      const val = h('b', {}, spec.shape === 'lfo' && which === 'a' ? autoPct(spec[which]) : autoFmt(id, spec[which]));
      const inp = h('input', { type: 'range', min: '0', max: '100', step: '1', value: String(Math.round(spec[which] * 100)), id: `bwau-${id}-${which}`, 'aria-label': `${p.name} : ${labels[i]}` });
      inp.addEventListener('input', () => {
        spec[which] = inp.value / 100;
        val.textContent = spec.shape === 'lfo' && which === 'a' ? autoPct(spec[which]) : autoFmt(id, spec[which]);
        live();
      });
      inp.addEventListener('change', () => commitAuto(sc, T, id, spec, `#bwau-${id}-${which}`));
      return h('div', { class: 'bwau-k' }, h('label', { for: inp.id }, labels[i], val), inp);
    };
    return h(
      'div',
      { class: 'bwau-lcn', 'data-ctl': '' },
      sl('a', 0),
      labels[1] ? sl('b', 1) : null,
      spec.shape === 'lfo'
        ? h('div', { class: 'bwau-per' }, h('span', { class: 'bh-lbl' }, 'Période'),
            h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Période du LFO' },
              ...[1, 2, 4].map((n) => h('button', { type: 'button', role: 'radio', class: (spec.period || 2) === n ? 'active' : '', 'aria-checked': String((spec.period || 2) === n), 'data-per': n, onclick: () => commitAuto(sc, T, id, { ...spec, period: n }, `.bwau-ln[data-param="${id}"] [data-per="${n}"]`) }, `${n} mes.`))))
        : null
    );
  }
  function commitAuto(sc, T, id, spec, focus) {
    const { model, ...own } = spec; // une courbe du modèle retouchée devient la sienne (« À moi »)
    if (model && modelState(sc.sec, T)[id]) setModelState(sc, T, id, null);
    setAuto(sc, T, { ...autoOf(sc.sec, T), [id]: own });
    autoChanged(sc, T, focus);
  }
  function revertAuto(sc, T, id) {
    const s = autoOf(sc.sec, T)[id];
    const back = s.from ? { shape: s.from, a: s.a, b: s.b, ...(s.period ? { period: s.period } : {}) } : AU().newAutoSpec(id);
    if (s.hidden) back.hidden = true;
    commitAuto(sc, T, id, back, `.bwau-ln[data-param="${id}"] .bwau-xb`);
  }
  /** Courbe retouchée : on reprend celle du modèle (repliée si la retouche l'était). */
  function revertModel(sc, T, id) {
    const s = autoOf(sc.sec, T)[id];
    const next = { ...ownAuto(sc.sec, T) };
    delete next[id];
    setAuto(sc, T, next);
    setModelState(sc, T, id, s && s.hidden ? 'hide' : null);
    autoChanged(sc, T, `.bwau-ln[data-param="${id}"] .bwau-del`);
  }
  /** Supprime la courbe ; celle du modèle (retouchée ou non) est retirée aussi : le réglage ne bouge plus dans la scène. */
  function delAuto(sc, T, id) {
    const next = { ...ownAuto(sc.sec, T) };
    delete next[id];
    setAuto(sc, T, next);
    if (modelAuto(sc.sec, T)[id]) setModelState(sc, T, id, 'off');
    autoChanged(sc, T, '#bwAutoBtn');
  }
  function foldAuto(sc, T, id) {
    const s = autoOf(sc.sec, T)[id];
    if (s.model) setModelState(sc, T, id, s.hidden ? null : 'hide');
    else setAuto(sc, T, { ...autoOf(sc.sec, T), [id]: { ...s, hidden: s.hidden ? undefined : true } });
    renderWiz(); // seul l'affichage change : la lecture continue
    const f = $(`.bwau-ln[data-param="${id}"] .bwau-fold`);
    if (f) f.focus();
  }

  /** Une courbe : tête (nom, valeur, réglages, ×), formes prêtes, courbe éditable ; repliée : une ligne et une mini-courbe. */
  function autoLine(sc, T, p, spec, fit) {
    const len = sc.bars * SPB();
    const fold = !!spec.hidden;
    const lane = h('div', { class: 'bwau-cv' + (fold ? ' mini' : ''), style: `height:${fold ? 30 : AU_H}px` });
    const pts = () => AU().autoPoints(spec, len);
    const rd = h('span', { class: 'bwau-rd', 'data-rd': '' }, fold ? autoSummary(p.id, spec, len) : autoReadout(p.id, spec, len));
    const handles = [];
    const paint = () => {
      const q = pts();
      lane.querySelector('svg')?.remove();
      lane.insertAdjacentHTML('afterbegin', autoSvg(q, len, p.color, fold ? 30 : AU_H, fold ? 5 : AU_PAD, fold));
      if (fold) return;
      while (handles.length > q.length) handles.pop().remove();
      q.forEach(([x, y], i) => {
        if (!handles[i]) {
          const d = h('div', { class: 'bwau-pt', role: 'slider', tabindex: '0', 'data-i': i, title: 'Glisser : déplacer · double-clic sur la courbe : ajouter un point · clic droit ou Alt+clic : enlever' });
          handles[i] = d;
          lane.append(d);
        }
        const d = handles[i];
        d.dataset.i = i;
        d.style.left = `${(100 * x) / len}%`;
        d.style.top = `${yOfN(y)}px`;
        d.setAttribute('aria-label', `${p.name}, point ${i + 1} sur ${q.length}, pas ${x + 1}`);
        d.setAttribute('aria-valuemin', '0');
        d.setAttribute('aria-valuemax', '100');
        d.setAttribute('aria-valuenow', String(Math.round(y * 100)));
        d.setAttribute('aria-valuetext', autoFmt(p.id, y));
      });
      rd.textContent = autoReadout(p.id, spec, len);
    };
    paint();
    const head = h(
      'div',
      { class: 'bwau-lh' },
      h('button', { type: 'button', class: 'bwau-xb bwau-fold', 'aria-expanded': String(!fold), 'aria-label': `${fold ? 'Afficher' : 'Masquer'} la courbe ${p.name}`, title: fold ? 'Afficher' : 'Masquer (elle continue de jouer)', onclick: () => foldAuto(sc, T, p.id) }, fold ? '▸' : '▾'),
      h('i', { class: 'bwau-sq' }),
      h('b', {}, p.name),
      !fold && p.sub ? h('span', { class: 'bwau-sub' }, p.sub) : null,
      spec.model || spec.mine ? h('span', { class: 'bwau-own ' + (spec.model ? 'model' : 'mine'), title: spec.model ? 'Courbe du modèle : la retoucher la rend tienne' : 'Courbe retouchée : elle remplace celle du modèle' }, spec.model ? 'Modèle' : 'À moi') : null,
      rd,
      h('span', { class: 'spacer' }),
      fold ? null : autoControls(sc, T, p, spec, () => paint()),
      h('button', { type: 'button', class: 'bwau-xb bwau-del', 'aria-label': `Supprimer la courbe ${p.name}`, title: 'Supprimer la courbe', onclick: () => delAuto(sc, T, p.id) }, '×')
    );
    const chips = fold
      ? null
      : h('div', { class: 'bwau-shapes', role: 'group', 'aria-label': 'Formes prêtes' },
          ...AU_SHAPES.map(([sid, name]) => {
            const on = spec.shape === sid;
            const base = { ...AU().AUTO_DEF[sid], shape: sid };
            if (sid === 'flat') base.a = base.b = AU().newAutoSpec(p.id).a;
            return h('button', { type: 'button', class: 'bwau-shp' + (on ? ' on' : ''), 'data-shape': sid, 'aria-pressed': String(on), style: `--pc:${p.color}`, onclick: () => commitAuto(sc, T, p.id, { ...base, ...(spec.period && sid === 'lfo' ? { period: spec.period } : {}), ...(spec.hidden ? { hidden: true } : {}) }, `.bwau-ln[data-param="${p.id}"] [data-shape="${sid}"]`) }, h('span', { html: autoMini(base, len) }), h('span', {}, name));
          }),
          spec.shape === 'drawn' ? h('button', { type: 'button', class: 'bwau-shp on drawn', 'aria-pressed': 'true', tabindex: '-1', style: `--pc:${p.color}` }, h('span', { html: autoMini(spec, len) }), h('span', {}, 'Dessinée')) : null);
    // retouche au dessin
    const toDrawn = () => {
      if (spec.shape === 'drawn') return;
      const from = spec.shape;
      const q = pts();
      Object.assign(spec, { shape: 'drawn', from, points: q });
    };
    const posOf = (e) => {
      const r = lane.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * len, 1 - (e.clientY - r.top - AU_PAD) / (AU_H - 2 * AU_PAD)];
    };
    const cl01 = (v) => Math.max(0, Math.min(1, v));
    let drag = null;
    lane.addEventListener('pointerdown', (e) => {
      const g = e.target.closest('.bwau-pt');
      if (!g || (e.button !== undefined && e.button !== 0)) return;
      e.preventDefault();
      const i = +g.dataset.i;
      if (e.altKey) return delPoint(i);
      g.setPointerCapture(e.pointerId);
      drag = { i, moved: false };
    });
    lane.addEventListener('pointermove', (e) => {
      if (!drag) return;
      toDrawn();
      const q = spec.points || pts();
      const [fx, fy] = posOf(e);
      const { i } = drag;
      let x = q[i][0];
      if (i > 0 && i < q.length - 1) x = Math.min(q[i + 1][0] - 1, Math.max(q[i - 1][0] + 1, Math.round(fx / 2) * 2));
      const y = Math.round(cl01(fy) * 100) / 100;
      if (x === q[i][0] && y === q[i][1]) return;
      q[i] = [x, y];
      spec.points = q;
      drag.moved = true;
      paint();
    });
    const end = () => {
      if (!drag) return;
      const m = drag.moved;
      const i = drag.i;
      drag = null;
      if (m) commitAuto(sc, T, p.id, spec, `.bwau-ln[data-param="${p.id}"] .bwau-pt[data-i="${i}"]`);
    };
    lane.addEventListener('pointerup', end);
    lane.addEventListener('pointercancel', end);
    const delPoint = (i) => {
      const q = pts();
      if (i <= 0 || i >= q.length - 1 || q.length <= 2) return;
      toDrawn();
      spec.points = q.filter((_, k) => k !== i);
      commitAuto(sc, T, p.id, spec, `.bwau-ln[data-param="${p.id}"] .bwau-pt[data-i="${Math.max(0, i - 1)}"]`);
    };
    lane.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const g = e.target.closest('.bwau-pt');
      if (g) delPoint(+g.dataset.i);
    });
    lane.addEventListener('dblclick', (e) => {
      if (fold || e.target.closest('.bwau-pt')) return;
      const [fx, fy] = posOf(e);
      const x = Math.max(1, Math.min(len - 2, Math.round(fx)));
      const q = pts();
      if (q.some((a) => a[0] === x)) return;
      toDrawn();
      spec.points = [...q, [x, Math.round(cl01(fy) * 100) / 100]].sort((a, b) => a[0] - b[0]);
      commitAuto(sc, T, p.id, spec, `.bwau-ln[data-param="${p.id}"] .bwau-pt[data-i="${spec.points.findIndex((a) => a[0] === x)}"]`);
    });
    lane.addEventListener('keydown', (e) => {
      const g = e.target.closest('.bwau-pt');
      if (!g) return;
      const i = +g.dataset.i;
      const q = pts();
      const big = e.shiftKey ? 0.1 : 0.02;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        return delPoint(i);
      }
      const dy = { ArrowUp: big, ArrowDown: -big }[e.key];
      const dx = { ArrowRight: 2, ArrowLeft: -2 }[e.key];
      if (dy === undefined && dx === undefined) return;
      e.preventDefault();
      toDrawn();
      const [x, y] = q[i];
      const nx = dx !== undefined && i > 0 && i < q.length - 1 ? Math.min(q[i + 1][0] - 1, Math.max(q[i - 1][0] + 1, x + dx)) : x;
      q[i] = [nx, Math.round(cl01(y + (dy || 0)) * 100) / 100];
      spec.points = q;
      commitAuto(sc, T, p.id, spec, `.bwau-ln[data-param="${p.id}"] .bwau-pt[data-i="${i}"]`);
    });
    const xs = h('div', { class: 'bwau-xs', 'data-xs': '' }, h('div', { class: 'bwau-in' }, lane));
    return h('section', { class: 'bwau-ln' + (fold ? ' fold' : ''), 'data-param': p.id, style: `--pc:${p.color}` }, head, chips, xs);
  }
  /** Carte « Automation » de la scène (null : aucune courbe, rien n'est affiché). `fit` : sans défilement (largeur de la carte). */
  function autoCard(sc, T, { fit = false, copy = false, grid = false } = {}) {
    const specs = autoOf(sc.sec, T);
    const params = AU().SCENE_AUTO.filter((p) => specs[p.id]);
    if (!params.length) return null;
    const bars = sc.bars;
    const ruler = h('div', { class: 'bwau-xs bwau-ruler', 'data-xs': '' }, h('div', { class: 'bwau-in' }, ...Array.from({ length: bars }, (_, b) => h('span', { style: `left:${((100 * b) / bars).toFixed(3)}%;width:${(100 / bars).toFixed(3)}%` }, String(b + 1)))));
    return h(
      'section',
      { class: 'bwp-card bw-card bwau' + (fit ? ' fit' : '') + (grid ? ' grid' : ''), id: 'bwAuto', style: `--n:${sc.bars * SPB()};--bars:${sc.bars}` },
      h('div', { class: 'bwp-ch' }, h('b', {}, `Automation de « ${sc.name} »`), h('span', { class: 'bh-info' }, `${bars} mesure${bars > 1 ? 's' : ''} · réglée pour cette scène seulement`),
        copy ? h('span', { class: 'spacer' }) : null,
        copy ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwauCopy', title: 'Même automation pour les autres scènes du même type (couplet et couplet 2…)', onclick: () => copyAuto(sc, T) }, 'Copier l’automation vers les scènes du même type') : null),
      ruler,
      ...params.map((p) => autoLine(sc, T, p, JSON.parse(JSON.stringify(specs[p.id])), fit)),
      h('p', { class: 'dlg-hint', 'data-helpify': true }, 'Retouche : glisse un point (haut/bas et gauche/droite) · double-clic pour en ajouter · clic droit ou Alt+clic sur un point pour l’enlever.')
    );
  }
  /* ---------- Effets et mouvements de son vus depuis l'étape d'un instrument (js/wizfx.js) ----------
   * Sous le nom du son : les pastilles d'effet (celles du modèle, plan.fx[rôle], et les retouches, ms.fxo) et le bouton
   * « ∿ Toute la chanson » qui ouvre l'aperçu des courbes de tous les instruments. Une seule bulle ouverte à la fois.
   */
  let fxOpen = null; // { ins: id de l'instrument, id: 'phaser' | 'flanger' | 'echo' } : réglages d'un effet ouverts
  let ovOpen = false; // aperçu « Toute la chanson » ouvert
  let fxBound = false;
  const WFX = () => SS.wizFx;
  /** Effets du modèle pour cet instrument (même source que js/bandmix.js), ses retouches, et ce qui est joué. */
  function fxOf(T) {
    const p = preset();
    const sp = p && SS.BandSongs && SS.BandSongs[p.id];
    const base = (sp && sp.fx && sp.fx[T.role]) || {};
    const ms = musState()[T.musician] || {};
    const own = ms.fxo || {};
    return { base, own, eff: { ...base, ...own }, ms };
  }
  function bindFxPops() {
    if (fxBound) return;
    fxBound = true;
    const close = () => {
      if (!fxOpen && !ovOpen) return;
      fxOpen = null;
      ovOpen = false;
      document.querySelectorAll('.wfx-pop, .wfx-ov').forEach((e) => e.remove());
      document.querySelectorAll('.wfx-chip[aria-expanded="true"], #bwOvBtn[aria-expanded="true"]').forEach((e) => e.setAttribute('aria-expanded', 'false'));
    };
    document.addEventListener('pointerdown', (e) => {
      if (e.target.closest && e.target.closest('.wfx-pop, .wfx-ov, .wfx-chip, #bwOvBtn')) return;
      close();
    });
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || !(fxOpen || ovOpen)) return;
        e.preventDefault();
        e.stopPropagation();
        close();
      },
      true
    );
  }
  /** Retouche d'un effet : ms.fxo du musicien (sans les clés `drop`) ; la chanson est refaite et on l'entend. */
  function setFx(T, patch, drop) {
    const { ms } = fxOf(T);
    const o = Object.fromEntries(Object.entries({ ...(ms.fxo || {}), ...(patch || {}) }).filter(([k]) => !(drop || []).includes(k)));
    ms.fxo = Object.keys(o).length ? o : undefined;
    partChanged(fxOpen ? '.wfx-pop [data-k]' : null);
  }
  /** Ligne sous le titre d'un instrument : le son, ses effets, l'aperçu de la chanson. */
  function insSubLine(T, sub) {
    bindFxPops();
    const { base, own, eff } = fxOf(T);
    const list = WFX() ? WFX().chips(eff, base, own) : [];
    if (fxOpen && (fxOpen.ins !== T.id || !list.some((c) => c.id === fxOpen.id))) fxOpen = null;
    const line = h('div', { class: 'bw-hsub wfx-sub', id: 'bwSound' }, h('span', {}, sub));
    list.forEach((c) => {
      const open = !!fxOpen && fxOpen.id === c.id;
      line.append(
        h('button', {
          type: 'button', class: `wfx-chip ${c.id}` + (c.mine ? ' mine' : ''), 'data-fx': c.id, 'aria-expanded': String(open), title: c.model ? 'Effet du modèle : clic pour le régler' : 'Clic pour régler l’effet',
          onclick: () => {
            fxOpen = open ? null : { ins: T.id, id: c.id };
            ovOpen = false;
            renderStepHead();
            const f = $('.wfx-pop [data-k]');
            if (f) f.focus();
          },
        }, c.label)
      );
    });
    const res = S.wiz.res;
    if (res && res.scenes.length)
      line.append(
        h('button', {
          type: 'button', class: 'btn btn-small wfx-ovbtn', id: 'bwOvBtn', 'aria-expanded': String(ovOpen), title: 'Mouvements de son de toute la chanson',
          onclick: () => {
            ovOpen = !ovOpen;
            fxOpen = null;
            renderStepHead();
          },
        }, '∿ Toute la chanson ▾')
      );
    const wrap = h('div', { class: 'wfx-wrap' }, line);
    if (fxOpen && WFX()) {
      const c = list.find((x) => x.id === fxOpen.id);
      wrap.append(
        WFX().panel({
          id: c.id, name: T.title, fx: eff, mine: c.mine, model: c.model,
          onSet: (patch) => setFx(T, patch),
          onRevert: () => setFx(T, null, WFX().KEYS[c.id]),
          onClose: () => ((fxOpen = null), renderStepHead()),
        })
      );
    }
    if (ovOpen && WFX() && res) wrap.append(overviewEl(T, res));
    return wrap;
  }
  /** Aperçu « Toute la chanson » : une ligne par instrument, les courbes de chaque scène. */
  function overviewEl(T, res) {
    const sc = res.scenes.find((x) => x.id === S.wiz.hscene) || res.scenes[0];
    const rows = insSteps().map((I) => {
      const { base, own, eff } = fxOf(I);
      const curves = {};
      res.scenes.forEach((x) => {
        if (mutedIn(x.sec, I)) return;
        curves[x.sec] = Object.entries(autoOf(x.sec, I)).map(([k, spec]) => ({ param: k, color: AU().SCENE_AUTO.find((q) => q.id === k).color, points: AU().autoPoints(spec, x.bars * SPB()), mine: !spec.model }));
      });
      const fx = WFX().chips(eff, base, own).filter((c) => c.id !== 'echo').map((c) => c.id).join(', ');
      return { id: I.id, name: I.title, color: KIND_COLOR[I.kind] || 'var(--c-muted)', fx, curves };
    });
    return WFX().overview({
      scenes: res.scenes.map((x) => ({ sec: x.sec, name: x.name, bars: x.bars })), rows, spb: SPB(),
      cur: { sec: sc && sc.sec, id: T.id },
      params: AU().SCENE_AUTO.map((q) => ({ name: q.name, color: q.color })),
      onScene: (sec) => {
        const x = res.scenes.find((y) => y.sec === sec);
        ovOpen = false;
        if (x && x.id !== S.wiz.hscene) pickScene(x);
        else renderWiz();
      },
      onRow: (id) => {
        ovOpen = false;
        const n = stepNum({ inst: id });
        if (n && n !== S.wiz.step) goStep(n, sc);
        else renderWiz();
      },
      onClose: () => ((ovOpen = false), renderStepHead()),
    });
  }

  /** Copie les courbes de la scène vers les scènes du même type (onglet Mélodie, sans bouton de copie général). */
  function copyAuto(sc, T) {
    const { auto: a, autoModel: am } = partOf(sc.sec, T) || {};
    const to = S.wiz.res.scenes.filter((x) => x.sec !== sc.sec && kindOf(x.sec) === kindOf(sc.sec));
    to.forEach((x) => putPart(x.sec, T, { auto: a ? JSON.parse(JSON.stringify(a)) : undefined, autoModel: am ? { ...am } : undefined }));
    S.wiz.pmsg = to.length ? `Automation copiée vers ${to.map((x) => x.name).join(', ')}` : 'Aucune autre scène de ce type';
    renderWiz();
  }
  /** Onglet Mélodie : la grille des notes (#bwMelBoard) et les cadres de l'automation défilent ensemble (un seul écouteur, en capture). */
  function syncMelScroll() {
    const box = $('#bandWiz');
    if (!box) return;
    const xs = () => [...box.querySelectorAll('#bwAuto [data-xs]')];
    const board = $('#bwMelBoard', box);
    if (board) xs().forEach((e) => (e.scrollLeft = board.scrollLeft));
    if (box._melSync) return;
    box._melSync = true;
    let lock = false;
    box.addEventListener(
      'scroll',
      (ev) => {
        const t = ev.target;
        if (lock || !t || !t.matches || !(t.id === 'bwMelBoard' || (t.matches('[data-xs]') && t.closest('#bwAuto')))) return;
        lock = true;
        [$('#bwMelBoard', box), ...xs()].forEach((o) => o && o !== t && (o.scrollLeft = t.scrollLeft));
        lock = false;
      },
      true
    );
  }
  /** Défilement horizontal commun : le piano-roll, la règle et les courbes d'une scène bougent ensemble. */
  function syncAutoScroll(root) {
    const els = [...root.querySelectorAll('[data-xs], .bw-rscr')];
    if (els.length < 2) return;
    let lock = false;
    els.forEach((e) =>
      e.addEventListener('scroll', () => {
        if (lock) return;
        lock = true;
        els.forEach((o) => o !== e && (o.scrollLeft = e.scrollLeft));
        lock = false;
      })
    );
  }

  /* ---------- Muet / Solo (barre de piste) et volume (étape Mélodie) ---------- */
  /** La colonne ne s'entend pas : coupée, ou une autre est en solo. */
  function silenced(id) {
    return S.wiz.mute.has(id) || (S.wiz.solo.size > 0 && !S.wiz.solo.has(id));
  }
  const VOL_MIN = -30;
  const VOL_MAX = 6;
  const volDb = (id) => S.wiz.vol.get(id) || 0;
  const volText = (db) => (db <= VOL_MIN ? 'silence' : `${db > 0 ? '+' : ''}${db} dB`);
  /** Volume d'un instrument (ou de toute la batterie) en dB autour du mixage automatique ; double-clic : 0 dB. */
  function volCtl(ids, label) {
    const db = volDb(ids[0]);
    const inp = h('input', { type: 'range', class: 'bh-vol', min: VOL_MIN, max: VOL_MAX, step: 1, value: db, 'aria-label': `Volume ${label}`, title: `Volume ${label} : ${volText(db)} (double-clic : 0 dB)` });
    const set = (v) => {
      const x = Math.round(Number(v));
      ids.forEach((id) => (x ? S.wiz.vol.set(id, x) : S.wiz.vol.delete(id)));
      inp.value = x;
      inp.title = `Volume ${label} : ${volText(x)} (double-clic : 0 dB)`;
      inp.setAttribute('aria-valuetext', volText(x));
      applyListenMutes();
    };
    inp.setAttribute('aria-valuetext', volText(db));
    inp.addEventListener('input', () => set(inp.value));
    inp.addEventListener('dblclick', () => set(0));
    return inp;
  }
  /** Gain d'une colonne (multiplie le niveau du mixage automatique). */
  function volGain(id) {
    const db = volDb(id);
    return db <= VOL_MIN ? 0 : Math.pow(10, db / 20);
  }

  /* ---------- Étapes Batterie, Basse, Nappes, Arpèges : réglages par scène (S.wiz.parts) ----------
   * Même mise en page que l'étape Accords : les scènes en colonne à gauche, la scène choisie jouée en boucle.
   * Chaque choix écrit parts[section][rôle] (voir l'en-tête de js/bandsong.js). Tant qu'un rôle n'a rien, c'est le jeu de
   * l'inspiration : une première visite ne change rien. Toute modification refait la chanson (sig) et l'écoute repart.
   */
  /* Une « cible » de réglage est un instrument (voir insSteps) : parts[section].inst[id], avec repli sur le rôle tant que le type
   * est celui du rôle. Une chaîne est un rôle (parts[section][rôle]). */
  const isT = (r) => !!r && typeof r === 'object';
  const typeChanged = (T) => T.kind !== T.def;
  const ownPart = (sec, T) => {
    const pp = S.wiz.parts[sec];
    return (pp && pp.inst && pp.inst[T.key]) || null;
  };
  function partOf(sec, r) {
    if (isT(r)) {
      const pp = S.wiz.parts[sec];
      const own = ownPart(sec, r);
      const base = !typeChanged(r) && pp && pp[r.role];
      return own || base ? { ...(base || {}), ...(own || {}) } : null;
    }
    return (S.wiz.parts[sec] && S.wiz.parts[sec][r]) || null;
  }
  function mutedIn(sec, r) {
    const pp = S.wiz.parts[sec];
    if (isT(r)) return !!(ownPart(sec, r) || {}).off || (!typeChanged(r) && !!pp && (pp.off || []).includes(r.role));
    return !!(pp && (pp.off || []).includes(r));
  }
  const secOf = (sc) => (spec() && specEff().sections[sc.sec]) || {};
  /**
   * Mode de jeu du plan de l'inspiration pour cet instrument dans la scène (null : il ne joue pas). Un instrument dont le type a
   * changé prend le mode du plan pour son nouveau type, sinon le mode par défaut (comme SS.bandSong.build).
   */
  function planMode(sc, r) {
    const sec = secOf(sc);
    if (!isT(r)) return sec[r] || null;
    const star = extraStar(sc, r);
    if (star) return star;
    if (r.kind === 'guitar' && (typeChanged(r) || BG().isExtraId(r.musician))) {
      // Guitariste ajouté (ou musicien devenu Guitariste) : le jeu de guitare du plan, sinon « g:pop » (js/bandsong.js)
      if (!BG().isExtraId(r.musician) && !sec[r.role]) return null;
      return BS().fitMode('guitar', SS.guitarist.modesOf('arp').concat(SS.guitarist.modesOf('acc')).includes(sec.guitar) ? sec.guitar : SS.bandSong.DEFAULT_MODE.guitar);
    }
    if (r.kind === 'keys' && (typeChanged(r) || BG().isExtraId(r.musician))) {
      // Clavier ajouté (ou musicien devenu Clavier) : le motif ★ de la scène, sinon le jeu du pianiste du plan, sinon « block4 » (js/bandsong.js)
      if (!BG().isExtraId(r.musician) && !sec[r.role]) return null;
      const star = KB().sceneDefault(sc.sec, sec.keys, S.presetId, (m) => BS().meterOK('keys', m));
      return BS().fitMode('keys', star || sec.keys || SS.bandSong.DEFAULT_MODE.keys);
    }
    if (!typeChanged(r)) return (r.role === 'perc' ? sec.perc ?? sec.drums : sec[r.role]) || null;
    if (!sec[r.role]) return null;
    const valid = { bass: BASS_MODES, chords: PAD_MODES, arp: ARP_MODES }[r.kind];
    const ids = valid ? valid.map((x) => x[0]) : [];
    const plan = { bass: [sec.bass], chords: [sec.pad, sec.strings, sec.keys, sec.brass], arp: [sec.arp, sec.arpchord] }[r.kind] || [];
    return plan.find((m) => m && ids.includes(m)) || SS.bandSong.DEFAULT_MODE[r.kind] || null;
  }
  /**
   * Motif joué d'office par un musicien ajouté (Basse, Nappe, Guitariste, Arpège) : le premier ★ de la scène dans le
   * style de la chanson (js/scenestars.js), comme SS.bandSong.build ; null pour les autres.
   */
  function extraStar(sc, r) {
    const k = r.kind;
    if (!SS.sceneStars || !['bass', 'chords', 'guitar', 'arp'].includes(k) || !BG().isExtraId(r.musician)) return null;
    const sec = secOf(sc);
    const jeu = k === 'guitar' && sec.guitar && SS.guitarist ? SS.guitarist.jeuOf(sec.guitar) || 'acc' : 'acc';
    return SS.sceneStars.sceneDefault(k, sc.sec, SS.sceneStars.styleOfPreset(S.presetId), { ok: (m) => BS().MODES()[k].includes(m) && BS().meterOK(k, m), spb: SPB(), jeu });
  }
  /** ★ d'une scène pour la carte Motif (Basse, Nappe, Guitariste, Arpège), dans le style de la chanson. */
  const sceneStarsOf = (sc, r, jeu) =>
    SS.sceneStars ? SS.sceneStars.sceneStars(r.kind, sc.sec, SS.sceneStars.styleOfPreset(S.presetId), { ok: (m) => BS().MODES()[r.kind].includes(m) && BS().meterOK(r.kind, m), spb: SPB(), jeu: jeu || 'acc' }) : [];
  /** Genre d'une section (verse2 → verse) ; une reprise suit la section du modèle dont elle reprend le jeu. */
  const kindOf = (sec) => String(((specEff().sections[sec] || {}).as) || sec).replace(/\d+$/, '');
  const tidy = (sec) => !Object.keys(S.wiz.parts[sec]).length && delete S.wiz.parts[sec];
  /** Fusionne `patch` dans le réglage de la cible (undefined = enlevé) ; un réglage vide disparaît. */
  function putPart(sec, r, patch) {
    if (isT(r)) return putInstPart(sec, r.key, patch);
    const p = { ...(S.wiz.parts[sec] || {}) };
    const o = { ...(p[r] || {}), ...patch };
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    if (Object.keys(o).length) p[r] = o;
    else delete p[r];
    S.wiz.parts[sec] = p;
    tidy(sec);
  }
  /** Cible muette (ou non) dans la scène. */
  function putOff(sec, r, off) {
    if (isT(r)) {
      if (!off && mutedIn(sec, r) && !(ownPart(sec, r) || {}).off) return putOff(sec, r.role, false); // coupé par le rôle
      return putInstPart(sec, r.key, { off: off ? true : undefined });
    }
    const p = { ...(S.wiz.parts[sec] || {}) };
    const l = (p.off || []).filter((x) => x !== r).concat(off ? [r] : []);
    if (l.length) p.off = l;
    else delete p.off;
    S.wiz.parts[sec] = p;
    tidy(sec);
  }
  /** Un choix est fait : on refait la chanson, et on l'entend tout de suite dans la scène (en boucle). */
  function partChanged(focus) {
    renderWiz();
    if (!L.mode) playScene(S.wiz.hscene);
    const f = focus && $(focus);
    if (f) f.focus();
  }
  /** Copie le réglage d'un instrument (et son état muet) vers les scènes du même type, ou vers toutes. */
  function copyPart(sc, T, all) {
    const src = ownPart(sc.sec, T);
    const to = S.wiz.res.scenes.filter((x) => x.sec !== sc.sec && (all || kindOf(x.sec) === kindOf(sc.sec)));
    to.forEach((x) => {
      const p = { ...(S.wiz.parts[x.sec] || {}) };
      const inst = { ...(p.inst || {}) };
      if (src) inst[T.key] = JSON.parse(JSON.stringify(src));
      else delete inst[T.key];
      if (Object.keys(inst).length) p.inst = inst;
      else delete p.inst;
      S.wiz.parts[x.sec] = p;
      tidy(x.sec);
    });
    S.wiz.pmsg = to.length ? `Copié vers ${to.map((x) => x.name).join(', ')}` : 'Aucune autre scène de ce type';
    renderWiz();
  }
  function resetPart(sc, T) {
    putPart(sc.sec, T, Object.fromEntries(Object.keys(ownPart(sc.sec, T) || {}).map((k) => [k, undefined])));
    putOff(sc.sec, T, false);
    partChanged();
  }

  /** Rythme d'une mesure en petit dessin (notes : [pas, durée, hauteur 0 grave, 1 quinte, 2 octave]). */
  function rhythmSvg(notes, soft) {
    const bars = [1, 2, 3].map((b) => `<rect x="${b * 40}" y="0" width=".6" height="22" fill="currentColor" opacity=".25"/>`).join('');
    const rects = notes.map(([s, l, v]) => `<rect x="${s * 10 + 0.5}" y="${[14, 8, 2][v]}" width="${Math.max(3, l * 10 - 1.5)}" height="6" rx="1.5" fill="currentColor"${soft ? ' opacity=".5"' : ''}/>`).join('');
    return `<svg viewBox="0 0 160 22" preserveAspectRatio="none" aria-hidden="true">${bars}${rects}</svg>`;
  }
  /** Modes de la basse : le catalogue de js/bassmotifs.js (chargé avant ce fichier). */
  const BASS_MODES = SS.bassMotifs.MODES;
  /** Modes de la nappe (js/bandsong.js, chordEvents) : [id, nom, description], catalogue js/padmotifs.js. */
  const PAD_MODES = (SS.padMotifs ? SS.padMotifs.MODES : [['sustain', 'Tenue', 'L’accord tenu']]).map(([id, n, d]) => [id, n, d]);
  /**
   * Modes du Guitariste : les motifs du mode Guitare d'Arp One (js/guitar-arp.js), « g:<motif> ». Dessin : une
   * mesure sur un accord de La mineur (bas = basse, milieu, haut = cordes aiguës).
   */
  const GUITAR_MODES = (() => {
    const GA = SS.GuitarArp;
    if (!GA) return [];
    return GA.MOTIFS.map((m) => {
      const pv = GA.preview({ guitar: { motif: m.id } }, [57, 60, 64]);
      const seen = new Set();
      const notes = [];
      const bar = m.meter && SS.bandSong.METERS[m.meter] ? SS.bandSong.METERS[m.meter][0] : 16; // dessin : une mesure du motif, ramenée à 16 cases
      for (let rep = 0; rep * pv.len < bar; rep++)
        pv.attacks.forEach((a) => {
          const st = rep * pv.len + a.step16;
          const lv = a.bass ? 0 : a.str >= 4 ? 2 : 1;
          if (st >= bar || seen.has(st + ':' + lv) || (a.strum && a.label === '')) return;
          seen.add(st + ':' + lv);
          notes.push([(st * 16) / bar, Math.max(0.6, ((4 / m.div) * 0.8 * 16) / bar), m.hand === 'gratte' ? 1 : lv]);
        });
      const hand = GA.HANDS.find((x) => x.id === m.hand);
      return ['g:' + m.id, m.name, `${hand ? hand.label.replace(/ \(.*/, '') : ''} · ${m.desc}`, notes];
    });
  })();
  /** Instrument joué comme une guitare : le Guitariste de l'inspiration, ou tout musicien (ajouté compris) qui a un son de guitare. */
  const isGuitarist = (T) => isT(T) && (T.role === 'guitar' || (T.cols || [T.col]).some((c) => c && c.o && c.o.family === 'guitar'));
  /** Motif de guitare proposé dans la mesure de la chanson : en 4/4 ceux de 4/4, sinon ceux qui vont dans la mesure. */
  const gtrFits = (id) => {
    const m = SS.GuitarArp && SS.GuitarArp.MOTIFS.find((x) => 'g:' + x.id === id);
    return !!m && (SPB() === 16 && sigOf() === '4/4' ? (m.meter || '4/4') === '4/4' : BS().meterOK('chords', id));
  };
  const padModes = (T) => (isGuitarist(T) ? [...PAD_MODES, ...GUITAR_MODES] : PAD_MODES);
  /** Modes de l'arpège (js/bandsong.js, arpEvents). « rise » ne vient que de l'inspiration. */
  const ARP_MODES = [
    ['up16', 'Montée', 'Doubles-croches, en montant'],
    ['updown16', 'Aller-retour', 'Doubles-croches, monte et descend'],
    ['up8', 'Montée en croches', 'Plus lent, plus ouvert'],
    ['bells', 'Cloches', 'Croches aiguës qui tintent'],
    ['strobe', 'Stroboscope', 'Doubles qui oscillent autour de l’accord'],
    ['pluck16', 'Pincé', 'Doubles syncopées, très piquées'],
    ['ost16', 'Ostinato', 'Motif de huit doubles qui revient'],
    ['dotted', 'Pointé', 'Une note tous les trois pas'],
    ['toll', 'Volée de cloche', 'Une note longue au début de chaque phrase de deux mesures'],
    ['rise', 'Montée de section', 'Monte vers l’aigu pendant la section'],
    ['alb3', 'Valse Alberti', 'Basse puis accord brisé en croches (3/4)'],
    ['wave6', 'Montée-descente 6', 'Six croches qui montent et redescendent (6/8)'],
    ['tri8', 'Triolets', 'Trois croches par temps (12/8)'],
  ];
  const nameOf = (list, id) => (list.find((x) => x[0] === id) || [id, id])[1];

  /** « Écouter la scène » : la scène choisie en boucle (re-clic : arrêt). */
  const loopBtn = (sc) =>
    h(
      'button',
      { type: 'button', class: 'btn btn-small bh-loop', id: 'bwpLoop', 'aria-pressed': 'false', title: `Écouter « ${sc.name} » en boucle (re-clic : arrêt)`, onclick: () => ((S.wiz.playMode = 'scene'), listenScene(sc.id)) },
      h('span', { class: 'bw-pico', html: PLAY + STOP }),
      h('span', {}, 'Écouter la scène')
    );
  /** En-tête commun : titre de la scène, retour à l'inspiration, boutons de copie. */
  function partHead(sc, role, what, all) {
    const msg = S.wiz.pmsg;
    S.wiz.pmsg = null;
    const own = !!partOf(sc.sec, role) || mutedIn(sc.sec, role);
    return h(
      'div',
      { class: 'bw-top gr-head bwc-head' },
      h('h3', {}, sc.name),
      h('span', { class: 'bh-info' }, `${sc.bars} mesures · ${what}`),
      followBtn(),
      h('span', { class: 'spacer' }),
      msg ? h('span', { class: 'bh-info bwp-msg', role: 'status' }, msg) : null,
      isT(role) ? autoButton(sc, role) : null,
      isT(role) ? loopBtn(sc) : null,
      own ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwpBack', title: 'Revenir au jeu de l’inspiration dans cette scène', onclick: () => resetPart(sc, role) }, '↺ Inspiration') : null,
      h('button', { type: 'button', class: 'btn btn-small', id: 'bwpSame', title: 'Même réglage pour les autres scènes du même type (couplet et couplet 2…)', onclick: () => copyPart(sc, role, false) }, 'Copier vers les scènes du même type'),
      all ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwpAll', onclick: () => copyPart(sc, role, true) }, 'Copier vers toutes les scènes') : null
    );
  }
  /** Contrôle à choix unique : [valeur, texte, info][]. */
  function partSeg(label, id, opts, cur, pick) {
    return h(
      'div',
      { class: 'bwp-field' },
      h('span', { class: 'bh-lbl' }, label),
      h(
        'span',
        { class: 'segmented', role: 'radiogroup', 'aria-label': label, id },
        ...opts.map(([v, t, tip]) => h('button', { type: 'button', role: 'radio', class: v === cur ? 'active' : '', 'aria-checked': String(v === cur), 'data-v': v, title: tip, onclick: () => pick(v) }, t))
      )
    );
  }
  const partCheck = (id, label, on, change, disabled) => h('label', { class: 'bwp-check' }, h('input', { type: 'checkbox', id, checked: on, disabled, onchange: (e) => change(e.target.checked) }), label);
  /** « Joue dans cette scène » (rôle muet via `off`) ; allumer un rôle absent du plan lui donne le mode `def`. */
  const slotOf = (r) => (isT(r) ? KIND_SLOT[r.kind] : r);
  function playBox(sc, role, def) {
    const has = !!((partOf(sc.sec, role) || {}).mode || (partOf(sc.sec, role) || {}).one || (partOf(sc.sec, role) || {}).lead || planMode(sc, role));
    return partCheck(`bwp-on-${slotOf(role)}`, 'Joue dans cette scène', has && !mutedIn(sc.sec, role), (on) => {
      putOff(sc.sec, role, !on);
      if (on && !has) putPart(sc.sec, role, { mode: def });
      partChanged();
    });
  }
  /** Cartes de modes (basse, nappes) : celui de l'inspiration est choisi tant qu'on n'a rien réglé. */
  function modeCards(sc, role, list, color, after, compact) {
    const insp = planMode(sc, role);
    const cur = (partOf(sc.sec, role) || {}).mode || insp;
    return h(
      'div',
      { class: 'bwp-modes' + (compact ? ' compact' : ''), role: 'radiogroup', 'aria-label': 'Mode de jeu', style: `--c:${color}` },
      ...list.map(([id, name, desc, notes, soft]) => {
        const on = id === cur && !mutedIn(sc.sec, role);
        const pick = () => (putOff(sc.sec, role, false), putPart(sc.sec, role, { mode: id === insp ? undefined : id }), after && after(), partChanged(`.bwp-mode[data-v="${id}"]`));
        return h(
          'button',
          { type: 'button', role: 'radio', class: 'bwp-mode' + (on ? ' on' : ''), 'data-v': id, 'aria-checked': String(on), title: desc, onclick: pick },
          h('b', {}, name, id === insp ? h('em', {}, 'Inspiration') : null),
          h('span', { class: 'bwp-rhy', html: rhythmSvg(notes, soft) }),
          compact ? null : h('small', {}, desc)
        );
      })
    );
  }
  /** Change le type d'un instrument : ses réglages par scène propres à l'ancien type sont oubliés (l'arrêt « muet » et la mélodie générée restent). */
  function changeKind(T, kind, after) {
    if (kind === T.kind || !setKind(T.id, kind)) return;
    Object.keys(S.wiz.parts).forEach((sec) => {
      const own = ownPart(sec, T);
      if (own) putInstPart(sec, T.key, Object.fromEntries(Object.keys(own).filter((k) => k !== 'off' && k !== 'lead' && k !== 'auto').map((k) => [k, undefined])));
    });
    if (T.kind === 'melody') leaveMel();
    after ? after() : partChanged();
  }
  /** Réglage d'un instrument dans une scène, en une ligne pour la colonne des scènes et le fil des étapes. */
  function instSub(T, x) {
    if (mutedIn(x.sec, T)) return 'muette';
    const k = T.kind === 'drums' ? (T.kit ? drumsSub : drumsLiteSub) : { bass: bassSub, chords: padSub, keys: keysSub, arp: arpSub, guitar: gtrSub, melody: melSub, orch: orchSub, horns: hornsSub, ambient: ambSub, sampler: smpSub }[T.kind];
    return k(x, T);
  }
  /** Menus « Style » des cartes Motif : le style choisi vaut pour la scène ; dans une autre scène, celui de la chanson revient. */
  const MOTIF_STYLE_KEYS = ['motGroup', 'motGroupT', 'padGroup', 'padGroupT', 'dStyle', 'gtStyle', 'kbStyle'];
  function motifStyleScene(sec) {
    if (S.wiz.motStyleSec === sec) return;
    S.wiz.motStyleSec = sec;
    MOTIF_STYLE_KEYS.forEach((k) => delete S.wiz[k]);
  }
  /** Étape d'un instrument : types, barre de piste, scènes à gauche, éditeur du type choisi (réglages de cet instrument). */
  function renderIns(T) {
    if (T.kind === 'melody') return renderHarmony(T);
    const { res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const sc = curScene(res);
    motifStyleScene(sc.sec);
    const body = { drums: () => (T.kit ? drumsBody(sc, T) : drumsLiteBody(sc, T)), bass: () => bassBody(sc, T), chords: () => padBody(sc, T), arp: () => arpBody(sc, T), keys: () => keysBody(sc, T), guitar: () => guitarBody(sc, T), orch: () => orchBody(sc, T), horns: () => hornsBody(sc, T), ambient: () => ambBody(sc, T), sampler: () => smpBody(sc, T) }[T.kind]();
    const prev = $('#bwParts');
    const top = prev && prev.dataset.ins === T.id && prev.dataset.kind === T.kind ? prev.scrollTop : 0; // un clic bas dans la liste ne la remonte pas
    const content = h('div', { class: 'bwc bwp', id: 'bwParts', 'data-kind': T.kind, 'data-ins': T.id, style: `--c:${KIND_COLOR[T.kind]}` }, ...body);
    // un clic en bas d'une liste de motifs ne la remonte pas (même musicien, même liste affichée)
    const same = prev && prev.dataset.ins === T.id && prev.dataset.kind === T.kind;
    SS.motifPicker.keepScroll(() => (same ? $('#bwParts') : null), () => splitView(sceneNav(res, sc, (x) => withAutoBadge(T.kind === 'bass' ? bassSceneSub(x, T) : instSub(T, x), x, T)), trackbar(T), content));
    content.scrollTop = top;
    syncAutoScroll(content);
  }

  /* --- Musicien Ambient (piste générative, js/ambient.js) : présence, mouvement et hasard par scène, courbe sur toute la chanson ---
   * Réglages de la scène : parts[sec].inst[id].amb = { p, mv, r } (voir js/bandsong.js, ambientCurves) ; off : il se tait.
   * Réglages du module pour toute la chanson : dans le groupe (ms.mod, ms.amb, ms.space ; ms.drawn : courbe de présence dessinée). */
  const AMB_P = [['far', 'Lointain', 'Un fond à peine audible'], ['soft', 'Discret', 'Derrière les autres'], ['mid', 'Présent', 'Bien là, à sa place'], ['front', 'Premier plan', 'Il porte la scène']];
  const AMB_MV = [
    ['stable', 'Stable', 'M1 6H25', 'La même présence toute la scène'],
    ['up', 'Monte', 'M1 11L25 1', 'Entre en fondu'],
    ['down', 'Descend', 'M1 1L25 11', 'Sort en fondu'],
    ['breathe', 'Respire', 'M1 11Q13 -5 25 11', 'Gonfle puis se retire lentement'],
  ];
  const ambSet = (sc, T) => (partOf(sc.sec, T) || {}).amb || {};
  function ambSub(x, T) {
    if (mutedIn(x.sec, T)) return 'se tait';
    const a = SS.bandSong.ambientOf(S.wiz.parts, x.sec, T.key);
    return `${nameOf(AMB_P, a.p)} · ${nameOf(AMB_MV, a.mv).toLowerCase()}`;
  }
  function ambEdit(sc, T, patch, focus) {
    const o = { ...ambSet(sc, T), ...patch };
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    putPart(sc.sec, T, { amb: Object.keys(o).length ? o : undefined });
    partChanged(focus);
  }
  /** Le module d'un musicien Ambient a changé (son, réglages, courbe dessinée) : la chanson est refaite. */
  function ambChanged(focus) {
    if (S.wiz) S.wiz.sig = null;
    partChanged(focus);
  }
  /** Frise « Présence sur toute la chanson » : les blocs de l'arrangement, la courbe (celle des scènes, ou dessinée à la souris). */
  function ambFrise(sc, T, ms) {
    const { res } = wizSong();
    const NS = 'http://www.w3.org/2000/svg';
    const W = 1000;
    const HT = 100;
    const TOP = 0;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${HT}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('class', 'bwam-frise');
    svg.id = 'bwAmbFrise';
    const blocks = [];
    res.song.forEach((b) => {
      const x = res.scenes.find((y) => y.id === b.scene);
      if (x) for (let i = 0; i < Math.max(1, b.repeat || 1); i++) blocks.push(x);
    });
    const total = blocks.reduce((a, b) => a + b.bars, 0) || 1;
    let x0 = 0;
    const add = (name, attrs, text) => {
      const n = document.createElementNS(NS, name);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (text) n.textContent = text;
      svg.append(n);
      return n;
    };
    // les blocs de l'arrangement (en HTML : le texte ne s'étire pas avec la frise)
    const row = h('div', { class: 'bwam-blocks' }, ...blocks.map((b) => h('span', { class: 'bwam-blk' + (b.sec === sc.sec ? ' on' : ''), style: `flex:${b.bars};--bc:${secColor(b.sec)}`, title: `${b.name} · ${b.bars} mesures` }, b.name)));
    blocks.forEach((b) => {
      const w = (b.bars / total) * W;
      if (b.sec === sc.sec) add('rect', { x: x0, y: TOP, width: w, height: HT - TOP, class: 'bwam-cur' });
      x0 += w;
    });
    const PN = SS.ambient.PN;
    const auto = (res.ambient && res.ambient[T.col.id] && res.ambient[T.col.id].presence) || new Array(PN).fill(0.8);
    let cur = (ms.drawn || auto).slice();
    const yOf = (v) => HT - 2 - v * (HT - TOP - 6);
    const pts = () => cur.map((v, i) => `${(i / (PN - 1)) * W},${yOf(v)}`).join(' ');
    const area = add('polygon', { class: 'bwam-area', points: `0,${HT} ${pts()} ${W},${HT}` });
    const line = add('polyline', { class: 'bwam-line' + (ms.drawn ? ' drawn' : ''), points: pts() });
    let down = false;
    const at = (e) => {
      const r = svg.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const y = Math.max(0, Math.min(1, (HT - 2 - ((e.clientY - r.top) / r.height) * HT) / (HT - TOP - 6)));
      const i = Math.round(x * (PN - 1));
      for (let k = -1; k <= 1; k++) if (cur[i + k] !== undefined) cur[i + k] = Math.round(y * 1000) / 1000;
      area.setAttribute('points', `0,${HT} ${pts()} ${W},${HT}`);
      line.setAttribute('points', pts());
      line.classList.add('drawn');
    };
    svg.addEventListener('pointerdown', (e) => {
      down = true;
      svg.setPointerCapture(e.pointerId);
      at(e);
    });
    svg.addEventListener('pointermove', (e) => down && at(e));
    svg.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      ms.drawn = cur.slice();
      ambChanged();
    });
    return h('div', { class: 'bwam-fr' }, row, svg);
  }
  /** Fenêtre « Changer de module » (le musicien garde les réglages de chaque module). */
  function ambModDialog(T, ms) {
    const dlg = h('dialog', { class: 'dlg bwam-dlg', id: 'bwAmbModDlg' });
    const close = () => (dlg.close(), dlg.remove());
    dlg.append(
      h('h3', {}, 'Changer de module', SS.helpTip('Changer de module garde les réglages de l’autre : tu peux revenir en arrière sans rien perdre.', 'Changer de module')),
      h(
        'div',
        { class: 'bwam-mods', role: 'radiogroup', 'aria-label': 'Module' },
        ...BG().AMB_MODS.map((id) => {
          const m = SS.ambient.MODULES[id];
          const on = ambMod(ms) === id;
          return h(
            'button',
            {
              type: 'button', role: 'radio', class: 'bwam-mod' + (on ? ' on' : ''), 'aria-checked': String(on), 'data-mod': id, style: `--mc:var(${m.color})`, title: m.desc,
              onclick: () => {
                const mu = muById(T.musician);
                const prev = ambInfo(ms).label;
                ms.mod = id;
                close();
                if (mu && BG().stripNum(mu.name) === prev) BG().rename(group(), mu.id, BG().freeName(group().list, ambInfo(ms).label, mu.id), baseNameOf(mu));
                ambChanged();
              },
            },
            h('span', { class: 'bwam-ico' }, m.icon),
            h('b', {}, m.label),
            h('small', {}, m.sub)
          );
        })
      ),
      h('div', { class: 'dlg-footer' }, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn', id: 'bwAmbModClose', onclick: close }, 'Fermer'))
    );
    document.body.append(dlg);
    dlg.addEventListener('cancel', () => dlg.remove());
    dlg.showModal();
  }
  /** « Réglages du module… » : la fenêtre de la grille, sur la piste d'écoute (tout s'entend aussitôt) ; à la fermeture, le musicien garde les réglages. */
  function ambSettings(T, ms) {
    const proj = listenProject();
    const t = proj && proj.tracks.find((x) => x.col === T.col.id);
    if (!t) return;
    SS.ambientPanel.open(t, {
      project: () => proj,
      changed: () => {},
      wizard: true,
      onClose: (ok) => {
        if (!ok) return;
        ms.amb = BG().ambOwn(t.ambient);
        ambChanged();
      },
    });
  }
  function ambBody(sc, T) {
    const ms = musState()[T.musician];
    const M = ambInfo(ms);
    const muted = mutedIn(sc.sec, T);
    const a = SS.bandSong.ambientOf(S.wiz.parts, sc.sec, T.key);
    const own = ambSet(sc, T);
    const head = partHead(sc, T, `ambient · ${M.label.toLowerCase()}`, true);
    const friseCard = h(
      'section',
      { class: 'bw-card bwam-card' },
      h(
        'h4',
        { class: 'bwam-h' },
        'Présence sur toute la chanson',
        SS.helpTip('La courbe suit la présence et le mouvement choisis scène par scène. Tu peux aussi la dessiner à la souris : elle devient « retouchée », et ↺ revient à celle des scènes. Dans la grille, c’est la courbe de présence de la piste générative.', 'Présence'),
        ms.drawn
          ? h('span', { class: 'bwam-drawn' }, 'retouchée', h('button', { type: 'button', class: 'btn btn-small', id: 'bwAmbUndraw', title: 'Revenir à la courbe des scènes', onclick: () => (delete ms.drawn, ambChanged()) }, '↺'))
          : null
      ),
      ambFrise(sc, T, ms)
    );
    const play = partCheck('bwp-on-amb', 'Joue dans cette scène', !muted, (on) => (putOff(sc.sec, T, !on), partChanged()));
    const sceneRows = muted
      ? [h('p', { class: 'dlg-hint', id: 'bwAmbMuted' }, `${T.title} se tait dans cette scène.`)]
      : [
          h('div', { class: 'bwp-row' }, partSeg('Présence', 'bwAmbPres', AMB_P, a.p, (v) => ambEdit(sc, T, { p: v === 'mid' ? undefined : v }, `#bwAmbPres [data-v="${v}"]`)), SS.helpTip('Le volume du module dans la scène : Lointain, un fond à peine audible ; Premier plan, il porte la scène.', 'Présence')),
          h(
            'div',
            { class: 'bwp-row' },
            h(
              'div',
              { class: 'bwp-field' },
              h('span', { class: 'bh-lbl' }, 'Mouvement'),
              h(
                'span',
                { class: 'segmented bwam-mv', role: 'radiogroup', 'aria-label': 'Mouvement', id: 'bwAmbMove' },
                ...AMB_MV.map(([v, t, d, tip]) =>
                  h('button', { type: 'button', role: 'radio', class: v === a.mv ? 'active' : '', 'aria-checked': String(v === a.mv), 'data-v': v, title: tip, onclick: () => ambEdit(sc, T, { mv: v === 'stable' ? undefined : v }, `#bwAmbMove [data-v="${v}"]`) }, h('span', { html: `<svg viewBox="0 0 26 12" aria-hidden="true"><path d="${d}"/></svg>` }), t)
                )
              )
            ),
            SS.helpTip('Comment la présence évolue pendant la scène : Monte et Descend font des entrées et sorties en fondu ; Respire gonfle et se retire lentement.', 'Mouvement')
          ),
          h(
            'div',
            { class: 'bwp-row' },
            h(
              'label',
              { class: 'bwp-field bwam-range' },
              h('span', { class: 'bh-lbl' }, 'Hasard'),
              h('input', { type: 'range', id: 'bwAmbRand', min: 0, max: 100, value: Math.round((a.r ?? (ms.amb && typeof ms.amb.rand === 'number' ? ms.amb.rand : 0.5)) * 100), oninput: (e) => (e.target.nextSibling.textContent = `${e.target.value} %`), onchange: (e) => ambEdit(sc, T, { r: +e.target.value / 100 }, '#bwAmbRand') }),
              h('output', {}, `${Math.round((a.r ?? (ms.amb && typeof ms.amb.rand === 'number' ? ms.amb.rand : 0.5)) * 100)} %`)
            ),
            own.r !== undefined ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwAmbRandBack', title: 'Revenir au hasard du module', onclick: () => ambEdit(sc, T, { r: undefined }) }, '↺') : null,
            SS.helpTip('Peu : le module répète ses figures. Beaucoup : il improvise davantage (notes, moments, variations). Réglable par scène : calme dans l’intro, plus libre au sommet.', 'Hasard')
          ),
        ];
    const sceneCard = h('section', { class: 'bw-card bwam-card' }, h('h4', { class: 'bwam-h' }, `Dans « ${sc.name} »`), h('div', { class: 'bwp-row' }, play), ...sceneRows);
    const follow = !ms.amb || ms.amb.follow !== false;
    const space = typeof ms.space === 'number' ? ms.space : AMB_SPACE;
    const modCard = h(
      'section',
      { class: 'bw-card bwam-card' },
      h('h4', { class: 'bwam-h' }, 'Le module, pour toute la chanson', SS.helpTip('Un musicien Ambient = un module, comme une piste générative de la grille. Pour en entendre deux, ajoute un 2e musicien Ambient à l’étape Instruments.', 'Module')),
      h(
        'div',
        { class: 'bwam-modhead', style: `--mc:var(${M.color})` },
        h('span', { class: 'bwam-ico' }, M.icon),
        h('div', {}, h('b', {}, M.label), h('small', {}, M.sub)),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwAmbSettings', onclick: () => ambSettings(T, ms) }, `Réglages du ${M.label}…`),
        h('button', { type: 'button', class: 'btn btn-small', id: 'bwAmbChange', onclick: () => ambModDialog(T, ms) }, 'Changer de module…')
      ),
      h(
        'div',
        { class: 'bwp-row' },
        partCheck('bwAmbFollow', 'Suit les accords', follow, (on) => {
          ms.amb = { ...(ms.amb || {}) };
          if (on) delete ms.amb.follow;
          else ms.amb.follow = false;
          ambChanged('#bwAmbFollow');
        }),
        SS.helpTip('Coché : il joue les notes de l’accord de chaque scène (étape Accords). Décoché : toutes les notes de la gamme, plus flottant.', 'Suit les accords'),
        h(
          'label',
          { class: 'bwp-field bwam-range' },
          h('span', { class: 'bh-lbl' }, 'Cosmos'),
          h('input', { type: 'range', id: 'bwAmbSpace', min: 0, max: 100, value: Math.round(space * 100), oninput: (e) => (e.target.nextSibling.textContent = `${e.target.value} %`), onchange: (e) => ((ms.space = +e.target.value / 100), ambChanged('#bwAmbSpace')) }),
          h('output', {}, `${Math.round(space * 100)} %`)
        ),
        SS.helpTip('L’envoi vers la grande réverbe Cosmos, commune à toute la chanson (shimmer, gel). Réglable aussi à l’étape Mix.', 'Cosmos')
      )
    );
    return [head, friseCard, sceneCard, modCard];
  }

  /* --- Musicien Sampler (js/samplerband.js, interface js/samplerbandui.js) : le jeu de la boucle scène par scène ---
   * Réglage de la scène : parts[sec].inst[id].smp = { jeu } ; sans réglage, le jeu ★ (SS.bandSong.build le rapporte dans sc.smp). */
  const smpReport = (x, T) => (x.smp && x.smp[T.key]) || null;
  const smpSub = (x, T) => SMU().sub(smpReport(x, T));
  function smpBody(sc, T) {
    const ms = musState()[T.musician];
    return SMU().stepBody({ h }, {
      sc,
      ms,
      report: smpReport(sc, T),
      songKey: smpKey(),
      head: partHead(sc, T, `sampler · ${SMU().about(ms.smp.src).nom}`, true),
      setJeu: (j) => {
        if (mutedIn(sc.sec, T)) putOff(sc.sec, T, false);
        const r = smpReport(sc, T);
        putPart(sc.sec, T, { smp: r && j === r.star ? undefined : { jeu: j } });
        partChanged(`#bwSmpJeux [data-jeu="${j}"]`);
      },
      changed: (focus) => ambChanged(focus),
    });
  }

  /* --- Orchestre (étape Orchestration) : densité par scène, puis une ligne par pupitre (joue / coupé, rôle, registre, pourquoi, Muet / Solo) ---
   * SS.bandSong.build écrit chaque pupitre avec SS.orchestra.orchestrate et laisse son rapport dans sc.orch[musicien] ;
   * réglages de la scène : parts[sec].inst[musicien].orch = { level: light | mid | full, off: [pupitres coupés] }. */
  const OR = () => SS.orchestra;
  const ORCH_ROLE_C = { melody: '#9b5cff', counter: '#13c2a3', harmony: '#4f6bff', bass: '#3fcf3f', pad: '#c9a227', arp: '#ff8fc8', motor: '#ff6a3d', stabs: '#ffb020', accent: '#e8d36a', tacet: '#55555f', tenue: 'var(--c-blue)', offbeat: 'var(--c-teal)', hits: 'var(--c-teal)', riff: 'var(--c-amber)', rise: 'var(--c-amber)', run: 'var(--c-amber)', trem: 'var(--c-pink)' };
  const orchSet = (sc, T) => (partOf(sc.sec, T) || {}).orch || {};
  function orchSub(x, T) {
    if (mutedIn(x.sec, T)) return 'muet';
    const r = x.orch && x.orch[T.musician];
    if (!r) return '';
    const L = OR().LEVELS.find((l) => l.id === r.level);
    if (r.view && SS.orchJeux.JEU[r.jeu]) return `${L ? L.label : r.level} · ${SS.orchJeux.JEU[r.jeu].label}`;
    const n = Object.values(r.lines).filter((l) => l.role !== 'tacet').length;
    return `${L ? L.label : r.level} · ${n} pupitre${n > 1 ? 's' : ''}`;
  }
  function orchEdit(sc, T, patch, focus) {
    const o = { ...orchSet(sc, T), ...patch };
    Object.keys(o).forEach((k) => (o[k] === undefined || (Array.isArray(o[k]) && !o[k].length)) && delete o[k]);
    putPart(sc.sec, T, { orch: Object.keys(o).length ? o : undefined });
    partChanged(focus);
  }
  function orchBody(sc, T) {
    const r = sc.orch && sc.orch[T.musician];
    const muted = mutedIn(sc.sec, T);
    const own = orchSet(sc, T);
    const ens = ensOf(musState()[T.musician]);
    const head = partHead(sc, T, `orchestre · ${ens.label.toLowerCase()}`, true);
    const play = partCheck('bwp-on-orch', 'Joue dans cette scène', !muted, (on) => (putOff(sc.sec, T, !on), partChanged()));
    if (muted || !r) return [head, SS.orchJeux ? orchMotifCard(sc, T, r, ens, play, []) : h('div', { class: 'bwp-row' }, play), h('p', { class: 'dlg-hint', id: 'bwOrchMuted' }, 'L’orchestre se tait dans cette scène.')];
    const lvl = partSeg('Densité', 'bwOrchLevel', [['auto', `Auto · ${OR().LEVELS.find((l) => l.id === r.level).label}`, 'D’après l’énergie de la scène'], ...OR().LEVELS.map((l) => [l.id, l.label, l.text])], own.level || 'auto', (v) => orchEdit(sc, T, { level: v === 'auto' ? undefined : v }, `#bwOrchLevel [data-v="${v}"]`));
    const off = own.off || [];
    const lvlHelp0 = SS.helpTip('Auto suit l’énergie de la scène. La densité dit combien l’orchestre pèse : légère, sans contrebasses ; pleine, contrebasses doublées à l’octave grave. Le motif dit comment les cordes jouent.', 'Densité');
    if (r.view) return [head, SS.orchJeux ? orchMotifCard(sc, T, r, ens, play, [h('span', { class: 'spacer' }), lvl, lvlHelp0]) : h('div', { class: 'bwp-row bwor-ctl' }, play, lvl, lvlHelp0), orchJeuTable(sc, T, r, ens, off)];
    const L0 = OR().LEVELS.find((l) => l.id === r.level);
    const lvlHelp = SS.helpTip(`Auto suit l’énergie de la scène. ${L0.label} : ${L0.text}. Les cuivres (sauf le cor) attendent les scènes fortes.`, 'Densité');
    // À voir : un badge (clic : les pupitres concernés s'allument) ; chaque ligne concernée porte son ⚠
    const warns = r.items.filter((i) => i.kind === 'warn');
    const warnOf = (id) => warns.filter((i) => (i.parts || []).includes(id));
    const items = h(
      'button',
      { type: 'button', class: 'bwor-badge' + (warns.length ? ' warn' : ' ok'), id: 'bwOrchItems', title: r.items.map((i) => i.text).join('\n'), 'aria-pressed': 'false', onclick: (e) => {
        const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
        e.currentTarget.setAttribute('aria-pressed', String(on));
        $('#bwOrchTable')?.classList.toggle('flash', on);
      } },
      warns.length ? `⚠ À voir · ${warns.length}` : '✓ Rien à voir'
    );
    // une ligne par pupitre, rangés par famille : interrupteur (enregistré), rôle, registre, pourquoi, ⚠, Muet / Solo (écoute)
    const LO = 26;
    const HI = 100;
    const cl = (m) => Math.max(LO, Math.min(HI, m));
    const x = (m) => `${(((cl(m) - LO) / (HI - LO)) * 100).toFixed(2)}%`;
    const w = (a, b) => `${(((cl(b) - cl(a)) / (HI - LO)) * 100).toFixed(2)}%`;
    const colOf = (id) => T.cols.find((c) => ((c.o.band && c.o.band.key) || '').split(':')[1] === id);
    const FAMS = [['bois', 'Bois'], ['cuivres', 'Cuivres'], ['cordes', 'Cordes'], ['synthé', 'Synthé'], ['cordes pincées', 'Harpe et claviers'], ['claviers', 'Harpe et claviers']];
    const famLabel = (id) => (FAMS.find(([f]) => f === OR().PART[id].fam) || [0, 'Autres'])[1];
    const order = [...new Set(FAMS.map((f) => f[1])), 'Autres'];
    const groups = order.map((g) => [g, ens.parts.filter((id) => famLabel(id) === g)]).filter(([, ids]) => ids.length);
    const row = (id) => {
      const p = OR().PART[id];
      const L = r.lines[id];
      const on = !off.includes(id);
      const c = colOf(id);
      const ws = warnOf(id);
      const role = on ? OR().ROLE_LABEL[L.role] : 'Coupé';
      const color = on ? ORCH_ROLE_C[L.role] : ORCH_ROLE_C.tacet;
      let wi = null;
      if (ws.length) {
        wi = SS.helpTip(ws.map((i) => `${i.text} ${i.hint || ''}`.trim()).join(' '), `À voir : ${p.label}`);
        wi.classList.add('bwor-wi');
        wi.textContent = '⚠';
      }
      const ms = (set, cls, label, tip) => h('button', { type: 'button', class: 'bwor-ms ' + cls + (c && set.has(c.id) ? ' on' : ''), 'aria-pressed': String(!!(c && set.has(c.id))), title: tip, disabled: !c || !on, onclick: () => c && toggleMS(set, [c.id]) }, label);
      return h(
        'div',
        { class: 'bwor-row' + (on ? '' : ' off') + (L.role === 'tacet' ? ' tacet' : '') + (ws.length ? ' warn' : '') + (c && silenced(c.id) ? ' quiet' : ''), 'data-part': id },
        h('button', { type: 'button', class: 'bwor-sw' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': `${p.label} joue dans la scène`, title: on ? 'Couper ce pupitre dans la scène' : 'Faire jouer ce pupitre', onclick: () => orchEdit(sc, T, { off: on ? [...off, id] : off.filter((y) => y !== id) }, `#bwOrchTable [data-part="${id}"] .bwor-sw`) }),
        h('span', { class: 'bwor-name' }, p.label),
        h('span', { class: 'bwor-role', style: `color:${color}` }, role),
        h(
          'span',
          { class: 'bwor-reg' },
          h(
            'span',
            { class: 'bwor-lane' },
            h('i', { class: 'bwor-tess', style: `left:${x(p.lo)};width:${w(p.lo, p.hi)}` }),
            h('i', { class: 'bwor-comf', style: `left:${x(p.clo)};width:${w(p.clo, p.chi)}` }),
            on && L.lo !== null ? h('i', { class: 'bwor-part', style: `left:${x(L.lo)};width:max(4px, ${w(L.lo, L.hi)});background:${ORCH_ROLE_C[L.role]}` }) : null
          ),
          h('span', { class: 'bwor-rng' }, on && L.lo !== null ? (L.lo === L.hi ? OR().midiName(L.lo) : `${OR().midiName(L.lo)} – ${OR().midiName(L.hi)}`) : '—')
        ),
        h('span', { class: 'bwor-why' }, on ? L.why : ''),
        h('span', { class: 'bwor-wcell' }, wi),
        h('span', { class: 'bwor-mss' }, ms(S.wiz.mute, 'm', 'M', 'Muet : écouter sans ce pupitre'), ms(S.wiz.solo, 's', 'S', 'Solo : écouter ce pupitre seul'))
      );
    };
    const axis = h('span', { class: 'bwor-axis' }, ...[36, 48, 60, 72, 84, 96].map((m) => h('span', { style: `left:${x(m)}` }, OR().midiName(m))));
    const table = h(
      'div',
      { class: 'bwar-card bwor-table', id: 'bwOrchTable' },
      h(
        'div',
        { class: 'bwor-row bwor-thead' },
        h('span', {}, SS.helpTip('L’interrupteur fait jouer ou coupe le pupitre dans cette scène. C’est enregistré : l’orchestration se réécrit et les autres pupitres reprennent son rôle.', 'Joue dans la scène')),
        h('span', {}, 'Pupitre'),
        h('span', {}, 'Rôle'),
        h('span', { class: 'bwor-reg-h' }, h('span', {}, 'Registre', SS.helpTip('Gris foncé : tessiture de l’instrument. Gris clair : zone confortable, où il sonne sans forcer. En couleur : les notes qu’il joue dans cette scène.', 'Registre')), axis),
        h('span', {}, 'Pourquoi'),
        h('span', {}),
        h('span', { class: 'bwor-mss' }, SS.helpTip('M (muet) et S (solo) servent seulement à écouter : rien n’est réécrit, les autres pupitres jouent pareil.', 'Muet et Solo'))
      ),
      ...groups.flatMap(([g, ids]) => [h('div', { class: 'bwor-fam' }, g), ...ids.map(row)]),
      h('div', { class: 'bwhz-legend' }, ...[...new Set(Object.values(r.lines).map((l) => l.role))].filter((k) => k !== 'tacet').map((k) => h('span', {}, h('i', { class: 'bwhz-sw', style: `background:${ORCH_ROLE_C[k]}` }), OR().ROLE_LABEL[k])))
    );
    return [head, SS.orchJeux ? orchMotifCard(sc, T, r, ens, play, [h('span', { class: 'spacer' }), items, lvl, lvlHelp]) : h('div', { class: 'bwp-row bwor-ctl' }, play, lvl, lvlHelp, h('span', { class: 'spacer' }), items), table];
  }
  /**
   * Carte Motif commune des Cuivres et de l'Orchestre (js/motifpicker.js, sans ligne de styles : la formation ou
   * l'effectif se choisit à l'étape Instruments) : en-tête « Cuivres de « Scène » » et motif joué, « Joue dans cette
   * scène » à droite, ligne fixe (formation, réglages), familles avec « ★ Pour cette scène », cartes au dessin des
   * attaques, pied « Scènes ». o = { k: 'hn' | 'or' (S.wiz.hnFam / orFam), ids: { card, fam, cards }, title, cur, muted,
   *   play, fixed: [éléments de la ligne fixe], all: [{ id, fam, label, text, n? }], fams, stars, auto, svg(id), onPick(id), help }
   */
  function sectionMotifCard(sc, o) {
    const MP = SS.motifPicker;
    const J = Object.fromEntries(o.all.map((j) => [j.id, j]));
    const curJ = !o.muted && J[o.cur];
    const ch = h('div', { class: 'bwp-ch' }, h('b', {}, `${o.title} de « ${sc.name} »`), h('span', { class: 'mot-now' }, curJ ? curJ.label : 'ne joue pas'), o.help, h('span', { class: 'spacer' }), o.play);
    if (o.muted) return h('section', { class: 'bwp-card bw-card bwp-mot mot-pick mot-sec', id: o.ids.card }, ch);
    const ids = o.all.map((j) => j.id);
    let fam = S.wiz[o.k + 'Fam'];
    if (fam && fam !== 'star' && fam !== 'all' && !o.fams.some((f) => f[0] === fam)) fam = undefined;
    const familyOf = (id) => J[id] && J[id].fam;
    const stars = o.stars.filter((id) => J[id]);
    const [fm, cards] = MP.render({
      styles: null,
      fams: o.fams,
      fam,
      onFam: (f) => ((S.wiz[o.k + 'Fam'] = f), renderWiz(), $(`#${o.ids.fam} [data-f="${f}"]`) && $(`#${o.ids.fam} [data-f="${f}"]`).focus()),
      familyOf,
      stars,
      ids,
      cur: o.cur,
      auto: o.auto,
      name: (id) => J[id].label,
      desc: (id) => J[id].text + (J[id].n ? ` · motif ${J[id].n} du fichier` : ''),
      svg: o.svg,
      onPick: o.onPick,
      label: 'Motifs',
      surprise: () => {
        const pool = MP.visible(ids, { fam, stars, familyOf }).filter((id) => id !== o.cur);
        if (pool.length) o.onPick(pool[Math.floor(Math.random() * pool.length)]);
      },
    });
    fm.id = o.ids.fam;
    cards.id = o.ids.cards;
    const sb = fm.querySelector('.mot-surprise');
    if (sb) sb.id = o.ids.fam + 'Surprise';
    return h(
      'section',
      { class: 'bwp-card bw-card bwp-mot mot-pick mot-sec', id: o.ids.card },
      ch,
      h('div', { class: 'bwp-row mot-fixed' }, ...o.fixed),
      fm,
      cards,
      h('div', { class: 'bwp-row mot-foot' }, motifScope())
    );
  }
  /** Vignette d'un motif : les attaques en croches (x : attaque, h : tenue ; p, s, t : pincé, sautillé, tremblé). */
  const hitsHtml = (cells) => `<span class="bwhn-hits" style="grid-template-columns:repeat(${cells.length}, 1fr)">${cells.map((x, i) => `<i class="${x}${i % 8 === 0 && i ? ' bar' : ''}"></i>`).join('')}</span>`;
  /** Cellules d'une vignette : events [{ step, len, art? }] en doubles-croches, n croches. */
  function hitCells(events, n) {
    const c = Array(n).fill('');
    const ART = { pizz: ' p', spic: ' s', trem: ' t' };
    events.forEach((e) => {
      const i = Math.floor(e.step / 2);
      if (i >= n) return;
      c[i] = 'x' + (ART[e.art] || '');
      for (let k = 1; k < Math.ceil(e.len / 2) && i + k < n; k++) if (!c[i + k]) c[i + k] = 'h' + (ART[e.art] || '');
    });
    return c;
  }
  // vignettes des motifs de cordes : chaque motif écrit sur Do | Lam | Fa | Sol (4 mesures), une fois pour toutes
  const ORCH_SVG = {};
  function orchSvg(id) {
    const OJ = SS.orchJeux;
    if (!(id in ORCH_SVG)) {
      const pcs = (r, q) => q.map((i) => (r + i) % 12);
      const spans = [[0, [0, 4, 7]], [9, [0, 3, 7]], [5, [0, 4, 7]], [7, [0, 4, 7]]].map(([r, q], i) => ({ step: i * 16, len: 16, rootPc: r, pcs: pcs(r, q) }));
      const W = OJ.writeStrings({ jeu: id === 'orch' ? 'tenues' : id, parts: OJ.STR, spans });
      ORCH_SVG[id] = hitsHtml(hitCells(Object.values(W).flatMap((L) => L.events), 32));
    }
    return ORCH_SVG[id];
  }
  /**
   * Motifs de cordes de l'orchestre (js/orchjeux.js) sur la carte Motif commune : familles (★ = conseillés pour la scène
   * et l'effectif), une carte par motif ; le motif de la scène est enregistré dans parts[sec].inst[musicien].orch.jeu.
   */
  function orchMotifCard(sc, T, r, ens, play, fixed) {
    const OJ = SS.orchJeux;
    const muted = mutedIn(sc.sec, T) || !r;
    const cur = (r && r.jeu) || 'orch';
    const pick = (id) => {
      const scenes = motifTargets(sc, T, (x) => !!(x.orch && x.orch[T.musician]));
      scenes.forEach((x) => {
        const rx = x.orch && x.orch[T.musician];
        const a = (rx && rx.autoJeu) || OJ.stars(x.sec, ens.id)[0];
        putOff(x.sec, T, false);
        const o = { ...orchSet(x, T), jeu: id === a ? undefined : id };
        Object.keys(o).forEach((k) => (o[k] === undefined || (Array.isArray(o[k]) && !o[k].length)) && delete o[k]);
        putPart(x.sec, T, { orch: Object.keys(o).length ? o : undefined });
      });
      partChanged(`#bwOrchJeu [data-id="${id}"]`);
    };
    return sectionMotifCard(sc, {
      k: 'or',
      ids: { card: 'bwOrchMot', fam: 'bwOrchFam', cards: 'bwOrchJeu' },
      title: 'Orchestre',
      cur,
      muted,
      play,
      fixed: [h('span', { class: 'bh-info mot-form' }, `Effectif : ${ens.label}`), ...fixed],
      all: OJ.JEUX,
      fams: OJ.FAMS,
      stars: OJ.stars(sc.sec, ens.id),
      auto: r && r.jeuAuto ? cur : null,
      svg: orchSvg,
      onPick: pick,
      help: SS.helpTip('Le motif des cordes dans cette scène. Les motifs marqués ★ conviennent à ce type de scène et à cet effectif ; le premier est joué d’office (auto). « Orchestration » : une note de l’accord par pupitre, sans motif. Bois, cuivres et harpe gardent leur rôle quel que soit le motif. L’effectif se change à l’étape Instruments. Survolez une carte pour sa description.', 'Motif des cordes'),
    });
  }
  /** Étape Orchestre avec un jeu : une ligne par pupitre (les pupitres d'articulation sont rangés sous le leur). */
  function orchJeuTable(sc, T, r, ens, off) {
    const OJ = SS.orchJeux;
    const spb = SPB();
    const total = sc.bars * spb;
    const colOf = (id) => T.cols.find((c) => ((c.o.band && c.o.band.key) || '').split(':')[1] === id);
    const chords = gridOf(sc).filter((c) => c.step < total).map((c) => {
      let name = '';
      try {
        name = chordOf(sc.key, c).name;
      } catch (e) {}
      return h('span', { style: `left:${((c.step / total) * 100).toFixed(2)}%;width:${((Math.min(c.len, total - c.step) / total) * 100).toFixed(2)}%` }, name);
    });
    const bars = Array.from({ length: sc.bars }, (_, b) => h('i', { class: 'bwhn-bar', style: `left:${((b / sc.bars) * 100).toFixed(2)}%` }));
    const row = (id) => {
      const p = OR().PART[id];
      const strg = OJ.STR.includes(id);
      const V = strg ? r.view[id] || { role: 'tacet', arts: [], events: [] } : { ...r.lines[id], arts: [] };
      const on = !off.includes(id);
      const role = on ? V.role : 'tacet';
      const color = ORCH_ROLE_C[role] || ORCH_ROLE_C.tacet;
      const ns = V.events.flatMap((e) => e.notes);
      const lo = Math.min(p.lo, ...ns) - 2;
      const hi = Math.max(p.hi, ...ns) + 2;
      const ids = [id, ...Object.values(OJ.ROUTE[id] || {})].map(colOf).filter(Boolean).map((c) => c.id);
      const cids = [...new Set(ids)];
      const has = (set) => cids.length > 0 && cids.every((x) => set.has(x));
      const ms = (set, cls, label, tip) => h('button', { type: 'button', class: 'bwor-ms ' + cls + (has(set) ? ' on' : ''), 'aria-pressed': String(has(set)), title: tip, disabled: !cids.length || !on, onclick: () => cids.length && toggleMS(set, cids) }, label);
      return h(
        'div',
        { class: 'bwhn-row' + (on ? '' : ' off') + (cids.length && cids.every((x) => silenced(x)) ? ' quiet' : ''), 'data-part': id },
        h('button', { type: 'button', class: 'bwor-sw' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': `${p.label} joue dans la scène`, title: on ? 'Couper ce pupitre dans la scène' : 'Faire jouer ce pupitre', onclick: () => orchEdit(sc, T, { off: on ? [...off, id] : off.filter((y) => y !== id) }, `#bwOrchJeuTable [data-part="${id}"] .bwor-sw`) }),
        h('span', { class: 'bwhn-name' }, p.label),
        h('span', { class: 'bwor-jrole' }, h('span', { class: 'bwhn-role', style: `color:${on ? color : 'var(--c-faint)'}` }, on ? OR().ROLE_LABEL[role] || role : 'Coupé'), on && V.arts.length ? h('span', { class: 'bwor-arts' }, ...V.arts.map((a) => h('span', { class: 'bwor-art' }, OJ.ART_LABEL[a]))) : null),
        h('span', { class: 'bwhn-lane' }, ...bars, h('i', { class: 'bwhn-ph', hidden: true }), ...(on ? V.events : []).map((e) => h('i', { class: 'bwhn-nt' + (e.art === 'trem' ? ' bwor-trem' : ''), 'data-s': e.step, 'data-e': e.step + e.len, style: `left:${((e.step / total) * 100).toFixed(2)}%;width:calc(${((e.len / total) * 100).toFixed(2)}% - 1px);top:${((1 - (e.notes[0] - lo) / (hi - lo)) * 28 + 2).toFixed(1)}px;background-color:${color}` }))),
        h('span', { class: 'bwhn-rng' }, on && ns.length ? (Math.min(...ns) === Math.max(...ns) ? OR().midiName(ns[0]) : `${OR().midiName(Math.min(...ns))} – ${OR().midiName(Math.max(...ns))}`) : '—'),
        h('span', { class: 'bwor-mss' }, ms(S.wiz.mute, 'm', 'M', 'Muet : écouter sans ce pupitre'), ms(S.wiz.solo, 's', 'S', 'Solo : écouter ce pupitre seul'))
      );
    };
    const shownIds = ens.parts.filter((id) => !OJ.ARTS.includes(id));
    const roles = [...new Set(shownIds.filter((id) => !off.includes(id)).map((id) => (OJ.STR.includes(id) ? (r.view[id] || {}).role : r.lines[id].role)).filter((k) => k && k !== 'tacet'))];
    return h(
      'div',
      { class: 'bwar-card bwhn-table', id: 'bwOrchJeuTable', 'data-scene': sc.id, 'data-bars': sc.bars },
      h(
        'div',
        { class: 'bwhn-row bwhn-thead' },
        h('span', {}, SS.helpTip('L’interrupteur fait jouer ou coupe le pupitre dans cette scène (c’est enregistré) ; les autres gardent leur partie.', 'Joue dans la scène')),
        h('span', {}, 'Pupitre'),
        h('span', {}, 'Rôle · jeu', SS.helpTip('Le jeu donne à chaque pupitre un rôle et une façon de jouer : archet, pizzicato (pincé), spiccato (archet sautillé, très court) ou trémolo (archet tremblé). Les notes pincées, sautillées ou tremblées partent sur les pistes « pizzicato », « spiccato » ou « trémolo » de l’effectif quand il les a.', 'Rôle et jeu')),
        h('span', { class: 'bwhn-chs' }, ...chords),
        h('span', {}, 'Registre'),
        h('span', { class: 'bwor-mss' }, SS.helpTip('M (muet) et S (solo) servent seulement à écouter : rien n’est réécrit.', 'Muet et Solo'))
      ),
      ...shownIds.map(row),
      h('div', { class: 'bwhz-legend' }, ...roles.map((k) => h('span', {}, h('i', { class: 'bwhz-sw', style: `background:${ORCH_ROLE_C[k]}` }), OR().ROLE_LABEL[k])))
    );
  }

  /* --- Section de cuivres (étape Cuivres) : le jeu de la section par scène, puis une ligne par musicien ---
   * SS.bandSong.build écrit chaque musicien avec SS.horns.write (js/horns.js) et laisse son rapport dans sc.horns[musicien] ;
   * réglages de la scène : parts[sec].inst[musicien].horns = { jeu, nu: p | mf | f, off: [musiciens coupés] }.
   * La formation et les musiciens ajoutés (doublures) valent pour toute la chanson : ms.form, ms.add (une piste chacun). */
  const HN = () => SS.horns;
  const HN_ROLE_C = { lead: 'var(--c-amber)', harm: 'var(--c-blue)', bass: 'var(--c-green)', dbl: 'var(--c-teal)' };
  const hornsSet = (sc, T) => (partOf(sc.sec, T) || {}).horns || {};
  function hornsSub(x, T) {
    if (mutedIn(x.sec, T)) return 'se tait';
    const r = x.horns && x.horns[T.musician];
    const j = r && HN().jeux(r.form).find((y) => y.id === r.jeu);
    return j ? j.label : '';
  }
  function hornsEdit(sc, T, patch, focus) {
    const o = { ...hornsSet(sc, T), ...patch };
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    putPart(sc.sec, T, { horns: Object.keys(o).length ? o : undefined });
    partChanged(focus);
  }
  /** Ajoute (instrument) ou retire (index) un musicien de la section : une piste de plus ou de moins, pour toute la chanson. */
  function hornsMember(T, inst, rm) {
    const ms = musState()[T.musician];
    const add = (ms.add || []).slice();
    if (inst && add.length < 4) add.push(inst);
    if (rm != null) add.splice(rm, 1);
    if (add.length) ms.add = add;
    else delete ms.add;
    groupChanged();
    if (S.wiz) renderWiz();
  }
  function hornsBody(sc, T) {
    const r = sc.horns && sc.horns[T.musician];
    const muted = mutedIn(sc.sec, T);
    const own = hornsSet(sc, T);
    const ms = musState()[T.musician];
    const F = hformOf(ms);
    const head = partHead(sc, T, `cuivres · ${F.label.toLowerCase()}`, true);
    const play = partCheck('bwp-on-horns', 'Joue dans cette scène', !muted, (on) => (putOff(sc.sec, T, !on), partChanged()));
    const motifCard = (fixed) =>
      sectionMotifCard(sc, {
        k: 'hn',
        ids: { card: 'bwHornsMot', fam: 'bwHornsFam', cards: 'bwHornsJeu' },
        title: 'Cuivres',
        cur: r && r.jeu,
        muted: muted || !r,
        play,
        fixed: [h('span', { class: 'bh-info mot-form' }, `Formation : ${F.label} (${hplayersOf(ms).map((p) => p.label.toLowerCase()).join(', ')})`), ...fixed],
        all: HN().jeux(F.id),
        fams: HN().FAMS,
        stars: HN().sceneStars(sc.sec, F.id),
        auto: r && r.auto ? r.jeu : null,
        svg: (id) => hornSvg(id),
        onPick: (id) => hornsPick(id),
        help: SS.helpTip('Le motif de la section dans cette scène. Les motifs marqués ★ conviennent à ce type de scène ; le premier est joué d’office (auto). Les Transitions et fins s’écrivent sur toute la scène : la dernière mesure change. Chaque motif est recalculé sur les accords de la scène, degré par degré : chaque musicien garde son registre. La formation se change à l’étape Instruments. Survolez une carte pour sa description.', 'Motif de la section'),
      });
    if (muted || !r) return [head, motifCard([]), h('p', { class: 'dlg-hint', id: 'bwHornsMuted' }, 'La section se tait dans cette scène.')];
    const spb = SPB();
    const total = sc.bars * spb;
    const players = hplayersOf(ms);
    const off = Array.isArray(own.off) ? own.off : HN().offByDefault(F.id);
    // motifs : la carte Motif commune, chaque carte montre les attaques de la section sur la scène (4 mesures au plus)
    const vb = Math.max(1, Math.min(4, sc.bars));
    const hornSvg = (jeu) => hitsHtml(hitCells(Object.values(HN().write({ form: F.id, add: ms.add || [], jeu, off, model: true, bars: vb, spb: 16, beat: 4 }).lines).flatMap((L) => L.events), vb * 8));
    const hornsPick = (id) => {
      const scenes = motifTargets(sc, T, (x) => !!(x.horns && x.horns[T.musician]));
      scenes.forEach((x) => {
        const rx = x.horns && x.horns[T.musician];
        const a = (rx && rx.autoJeu) || HN().sceneStars(x.sec, F.id)[0];
        putOff(x.sec, T, false);
        const o = { ...hornsSet(x, T), jeu: id === a ? undefined : id };
        Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
        putPart(x.sec, T, { horns: Object.keys(o).length ? o : undefined });
      });
      partChanged(`#bwHornsJeu [data-id="${id}"]`);
    };
    const nu = partSeg('Nuance', 'bwHornsNu', [['p', 'p', 'Doux'], ['mf', 'mf', 'Moyen'], ['f', 'f', 'Fort']], own.nu || 'mf', (v) => hornsEdit(sc, T, { nu: v === 'mf' ? undefined : v }, `#bwHornsNu [data-v="${v}"]`));
    // une ligne par musicien : interrupteur (enregistré), nom, rôle, partie de la scène (accords au-dessus), registre, Muet / Solo
    const colOf = (key) => T.cols.find((c) => ((c.o.band && c.o.band.key) || '').split(':')[1] === key);
    const chords = gridOf(sc).filter((c) => c.step < total).map((c) => {
      let name = '';
      try {
        name = chordOf(sc.key, c).name;
      } catch (e) {}
      return h('span', { style: `left:${((c.step / total) * 100).toFixed(2)}%;width:${((Math.min(c.len, total - c.step) / total) * 100).toFixed(2)}%` }, name);
    });
    const bars = Array.from({ length: sc.bars }, (_, b) => h('i', { class: 'bwhn-bar', style: `left:${((b / sc.bars) * 100).toFixed(2)}%` }));
    let dbl = -1;
    const row = (p) => {
      const L = r.lines[p.id] || { events: [], lo: null, hi: null };
      const on = !off.includes(p.id);
      const c = colOf(p.key);
      const di = p.role === 'dbl' ? ++dbl : -1;
      const color = HN_ROLE_C[p.role];
      const lo = p.lo - 2;
      const hi = p.hi + 2;
      const ms2 = (set, cls, label, tip) => h('button', { type: 'button', class: 'bwor-ms ' + cls + (c && set.has(c.id) ? ' on' : ''), 'aria-pressed': String(!!(c && set.has(c.id))), title: tip, disabled: !c || !on, onclick: () => c && toggleMS(set, [c.id]) }, label);
      return h(
        'div',
        { class: 'bwhn-row' + (on ? '' : ' off') + (c && silenced(c.id) ? ' quiet' : ''), 'data-player': p.id },
        h('button', { type: 'button', class: 'bwor-sw bwhn-sw' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': `${p.label} joue dans la scène`, title: on ? 'Couper ce musicien dans la scène' : 'Faire jouer ce musicien', onclick: () => hornsEdit(sc, T, { off: on ? [...off, p.id] : off.filter((y) => y !== p.id) }, `#bwHornsTable [data-player="${p.id}"] .bwor-sw`) }),
        h('span', { class: 'bwhn-name' }, p.label, di >= 0 ? h('button', { type: 'button', class: 'bwhn-x', title: 'Retirer ce musicien de la section', 'aria-label': `Retirer ${p.label}`, onclick: () => hornsMember(T, null, di) }, '✕') : null),
        h('span', { class: 'bwhn-role', style: `color:${on ? color : 'var(--c-faint)'}` }, on ? HN().ROLE_LABEL[p.role] : 'Coupé'),
        h('span', { class: 'bwhn-lane' }, ...bars, h('i', { class: 'bwhn-ph', hidden: true }), ...(on ? L.events : []).map((e) => h('i', { class: 'bwhn-nt', 'data-s': e.step + (e.shift || 0), 'data-e': e.step + (e.shift || 0) + e.len, style: `left:${(((e.step + (e.shift || 0)) / total) * 100).toFixed(2)}%;width:calc(${((e.len / total) * 100).toFixed(2)}% - 1px);top:${((1 - (e.notes[0] - lo) / (hi - lo)) * 28 + 2).toFixed(1)}px;background:${color}` }))),
        h('span', { class: 'bwhn-rng' }, on && L.lo !== null ? (L.lo === L.hi ? HN().midiName(L.lo) : `${HN().midiName(L.lo)} – ${HN().midiName(L.hi)}`) : '—'),
        h('span', { class: 'bwor-mss' }, ms2(S.wiz.mute, 'm', 'M', 'Muet : écouter sans ce musicien'), ms2(S.wiz.solo, 's', 'S', 'Solo : écouter ce musicien seul'))
      );
    };
    const addSel = h(
      'select',
      { class: 'bwhn-add', id: 'bwHornsAdd', 'aria-label': 'Ajouter un musicien à la section', onchange: (e) => e.target.value && hornsMember(T, e.target.value) },
      h('option', { value: '' }, '+ Musicien'),
      ...Object.entries(HN().INST).map(([k, x]) => h('option', { value: k }, x.label))
    );
    if ((ms.add || []).length >= 4) addSel.disabled = true;
    const table = h(
      'div',
      { class: 'bwar-card bwhn-table', id: 'bwHornsTable', 'data-scene': sc.id, 'data-bars': sc.bars },
      h(
        'div',
        { class: 'bwhn-row bwhn-thead' },
        h('span', {}, SS.helpTip('L’interrupteur fait jouer ou coupe le musicien dans cette scène (c’est enregistré) ; les autres gardent leur partie.', 'Joue dans la scène')),
        h('span', {}, F.label),
        h('span', {}, 'Rôle'),
        h('span', { class: 'bwhn-chs' }, ...chords),
        h('span', {}, 'Registre'),
        h('span', { class: 'bwor-mss' }, SS.helpTip('M (muet) et S (solo) servent seulement à écouter : rien n’est réécrit.', 'Muet et Solo'))
      ),
      ...players.map(row),
      h('div', { class: 'bwhz-legend' }, ...['lead', 'harm', 'bass', 'dbl'].filter((k) => players.some((p) => p.role === k)).map((k) => h('span', {}, h('i', { class: 'bwhz-sw', style: `background:${HN_ROLE_C[k]}` }), HN().ROLE_LABEL[k])))
    );
    return [
      head,
      motifCard([h('span', { class: 'spacer' }), nu, addSel, SS.helpTip('Ajoute un musicien à la section (4 au plus), pour toute la chanson : il double la voix la plus proche de son registre, sur sa propre piste. La formation se change à l’étape Instruments.', 'Ajouter un musicien')]),
      table,
    ];
  }

  /* --- Batterie : bibliothèque de motifs, grille des éléments du kit (1, 2 ou 4 mesures), fills, crash, montée --- */
  const LANES = [['K', 'Grosse caisse'], ['S', 'Caisse claire'], ['C', 'Clap'], ['H', 'Charleston'], ['O', 'Charl. ouvert']]; // pistes des motifs (miniatures)
  const E16 = '-'.repeat(16);
  const NEXT_VEL = { '-': 'x', x: 'o', o: '.', '.': '-' }; // case : éteinte → fort → moyen → léger → éteinte
  const velChar = (v) => (v >= 0.85 ? 'x' : v >= 0.6 ? 'o' : v > 0 ? '.' : '-');
  /** Style de la bibliothèque de motifs (celui du modèle, sinon synthwave). */
  const drumStyle = () => (SS.DRUM_PATTERNS[S.styleId] ? S.styleId : style() && style().patterns ? style().patterns : style() && style().blank ? 'pop' : 'synthwave');
  /** Noms des bibliothèques de motifs qui n'ont pas (encore) de style Band. */
  const DRUM_LIB_NAMES = { pop: 'Pop-rock', funk: 'Funk & Disco', hiphop: 'Hip-hop & Lo-fi', dnb: 'Drum & bass', latin: 'Latin, Afro & Reggae', soul: 'Soul & Jazz' };
  const drumLibName = (id) => (B().STYLES.find((s) => s.id === id) || {}).label || DRUM_LIB_NAMES[id] || id;
  /** Style commun de la carte Motif (S.wiz.dStyle, js/motifpicker.js) : celui de la chanson par défaut, ou « all ». */
  const drumStyleOf = (lib) => SS.motifPicker.styleOfSong(lib);
  const drumGroup = () => {
    const MP = SS.motifPicker;
    const g = S.wiz.dStyle;
    return g === 'all' || MP.STYLE_IDS.includes(g) ? g : drumStyleOf(drumStyle());
  };
  /** Bibliothèques d'un style commun (Électro : EDM et techno). */
  const drumLibsOf = (g) => Object.keys(SS.DRUM_PATTERNS).filter((st) => g === 'all' || drumStyleOf(st) === g);
  /** Motifs de la mesure de la chanson (3/4, 6/8, 12/8), chacun avec la mesure pour style ; null en 4/4. */
  const meterLib = () => (SPB() === 16 ? null : ((SS.DRUM_PATTERNS_METER || {})[sigOf()] || []).map((p) => ({ ...p, st: sigOf() })));
  /** Motifs d'un style commun, chacun avec sa bibliothèque (p.st) ; ceux de la bibliothèque de la chanson d'abord. */
  const drumLib = (g = drumGroup()) => {
    if (meterLib()) return meterLib();
    const libs = drumLibsOf(g).sort((x, y) => (y === drumStyle()) - (x === drumStyle()));
    return libs.flatMap((st) => SS.DRUM_PATTERNS[st].map((p) => ({ ...p, st })));
  };
  /** Familles de la Batterie : la nuance des motifs. */
  const DRUM_FAMS = [['1', 'Calme'], ['2', 'Moyen'], ['3', 'Intense']];
  /** Nuance de la scène : 1 calme (intro, outro, break), 3 intense (refrain, drop, sommet), 2 sinon. */
  const secEnergy = (sec) => {
    const k = kindOf(sec);
    return /^(intro|outro|break)/.test(k) ? 1 : /^(build|pre|bridge)/.test(k) ? 2 : /^(chorus|drop|peak)/.test(k) ? 3 : 2;
  };
  /** ★ de la scène : les quatre premiers motifs de sa nuance (intro calme, couplet moyen, refrain intense…). */
  const drumStars = (list, sec) => list.filter((p) => p.energy === secEnergy(sec)).slice(0, 4).map((p) => p.id);
  const patOf = (sec, T) => {
    const d = partOf(sec, T);
    const p = d && d.pattern ? SS.drumPattern(d.style || drumStyle(), d.pattern) : null;
    return p && BS().fitLanes(p.lanes) ? p : null; // motif d'une autre mesure : le plan joue
  };
  /** Pistes K S C H O de la première mesure, comme le plan de l'inspiration les joue (aucun motif choisi). */
  function inspLanes(sc, cols) {
    const snd = { K: ['bd'], S: ['sd'], C: ['cp'], H: ['hh'], O: ['oh', 'rd'] };
    const out = {};
    LANES.forEach(([k]) => {
      const cs = cols.filter((c) => snd[k].includes(c.o.band.key.split(':')[1]));
      out[k] = Array.from({ length: SPB() }, (_, s) => velChar(Math.max(0, ...cs.map((c) => ((sc.data[c.id] || {}).steps || [])[s] || 0)))).join('');
    });
    return out;
  }

  /* Grille : une ligne par élément coché du kit (T.cols). Chaque ligne est une piste de edits (K S C H O pour grosse caisse, caisse claire, clap,
   * charleston, charleston ouvert ; l'identifiant du son pour les autres : rd, rim, cr, toms, perc…) de 16, 32 ou 64 pas, avec ses ratchets
   * (edits.rat) et ses conditions (edits.cond). Tant qu'on n'a rien touché, la ligne montre ce qui joue (motif choisi, sinon plan de l'inspiration) ;
   * le premier geste écrit toutes les lignes dans edits (format décrit dans js/bandsong.js). */
  const LANE_COLOR = { K: '#ff5c93', S: '#ffb347', C: '#f2d64b', H: '#5ec4e8', O: '#7ee2a8', rd: '#4fd1c5', rim: '#c792ea', cr: '#ff8a65', ht: '#f48fb1', mt: '#f48fb1', lt: '#f48fb1', perc: '#f08a00' };
  const VEL_CLS = { x: 'v1', o: 'v2', '.': 'v3' };
  const VEL_NAME = { x: 'fort', o: 'moyen', '.': 'léger' };
  const COND_LIST = [['', '100 %'], ['p75', '75 %'], ['p50', '50 %'], ['p25', '25 %'], ['1:2', '1:2'], ['2:2', '2:2']];
  let dScroll = 0; // défilement horizontal de la grille, gardé d'un rendu à l'autre
  const norm = (str, n) => String(str || '').padEnd(n, '-').slice(0, n);
  /** Lignes de la grille : un élément du kit chacune (deux colonnes du même son ne font qu'une ligne). */
  function kitLanes(T) {
    const seen = new Set();
    return T.cols
      .map((c) => {
        const snd = c.o.band.key.split(':')[1] || c.o.sound;
        const key = SS.bandSong.laneKey(snd);
        return { id: c.id, snd, key, name: c.o.name || snd, color: LANE_COLOR[key] || '#9aa5b1' };
      })
      .filter((l) => !seen.has(l.key) && seen.add(l.key));
  }
  /** Piste d'un motif (ou d'anciennes edits) qui joue ce son, comme patternSteps ; null : le motif ne le pilote pas. */
  function patLane(L, snd) {
    if (snd === 'bd') return L.K || '';
    if (snd === 'sd') return L.S || '';
    if (snd === 'cp') return /[xo.r]/.test(L.C || '') ? L.C : L.S || '';
    if (snd === 'hh') return L.H || '';
    if (snd === 'oh' || snd === 'rd') return L.O || '';
    // lignes ajoutées : rimshot, toms (le tom dépend du pas), percussion (shaker, tambourin, congas…)
    if (snd === 'rim') return L.R ? L.R : null;
    if (['ht', 'mt', 'lt'].includes(snd)) {
      if (!L.T) return null;
      const ti = { ht: 0, mt: 1, lt: 2 }[snd];
      return [...norm(L.T, SPB())].map((c, s) => (SS.bandSong.tomOfStep(s) === ti ? c : '-')).join('');
    }
    if (['sh', 'tb', 'perc', 'misc', 'cb'].includes(snd)) return L.P ? L.P : null;
    return null;
  }
  /** La grille de la scène : { bars, lanes, rat, cond, kit } (édition en cours, sinon le motif choisi, sinon le jeu de l'inspiration). */
  function drumGridOf(sc, T) {
    const d = partOf(sc.sec, T) || {};
    // grille ou motif écrits pour une autre mesure que celle de la chanson : on repart du jeu de l'inspiration
    const ed = d.edits && typeof d.edits === 'object' ? BS().fitLanes(d.edits) : null;
    const grid = !!(ed && ed.bars);
    const bars = grid && [1, 2, 4].includes(ed.bars) ? ed.bars : 1;
    const B = SPB();
    const n = B * bars;
    const pat0 = patOf(sc.sec, T);
    const pat = pat0 && BS().fitLanes(pat0.lanes) ? pat0 : null;
    const kit = kitLanes(T);
    const lanes = {};
    const rat = {};
    const cond = {};
    kit.forEach((l) => {
      rat[l.key] = {};
      cond[l.key] = {};
      if (grid && typeof ed[l.key] === 'string') {
        lanes[l.key] = norm(ed[l.key], n);
        Object.assign(rat[l.key], (ed.rat || {})[l.key]);
        Object.assign(cond[l.key], (ed.cond || {})[l.key]);
        return;
      }
      const src = ed || (pat && pat.lanes);
      let str = src ? patLane(src, l.snd) : null;
      const r1 = {};
      const c1 = {};
      if (str == null) {
        const dd = sc.data[l.id] || {};
        str = Array.from({ length: B }, (_, s) => velChar((dd.steps || [])[s] || 0)).join('');
        for (let s = 0; s < B; s++) {
          if (dd.rat && dd.rat[s] > 1) r1[s] = dd.rat[s];
          if (dd.cond && dd.cond[s]) c1[s] = dd.cond[s];
        }
      }
      [...norm(str, B)].forEach((c, s) => c === 'r' && (r1[s] = 3));
      str = norm(str, B).replace(/r/g, 'o');
      lanes[l.key] = norm(str.repeat(bars), n);
      for (let q = 0; q < bars; q++) {
        Object.keys(r1).forEach((s) => (rat[l.key][q * B + +s] = r1[s]));
        Object.keys(c1).forEach((s) => (cond[l.key][q * B + +s] = c1[s]));
      }
    });
    return { bars, lanes, rat, cond, kit };
  }
  /** Écrit la grille dans parts[section].drums.edits (ratchets et conditions seulement sur les cases allumées). */
  function putDrumGrid(sc, T, g) {
    const n = SPB() * g.bars;
    const edits = { bars: g.bars };
    const rat = {};
    const cond = {};
    g.kit.forEach((l) => {
      edits[l.key] = norm(g.lanes[l.key], n);
      const keep = (m) => Object.fromEntries(Object.entries(m[l.key] || {}).filter(([s, v]) => v && +s < n && edits[l.key][s] !== '-'));
      const r = keep(g.rat);
      const c = keep(g.cond);
      if (Object.keys(r).length) rat[l.key] = r;
      if (Object.keys(c).length) cond[l.key] = c;
    });
    if (Object.keys(rat).length) edits.rat = rat;
    if (Object.keys(cond).length) edits.cond = cond;
    putPart(sc.sec, T, { edits });
  }
  /** Retouche la grille (fn reçoit la copie de travail), l'écrit, refait la chanson et l'entend. */
  function editDrumGrid(sc, T, fn, focus) {
    const g = drumGridOf(sc, T);
    fn(g);
    putDrumGrid(sc, T, g);
    keepScroll();
    partChanged(focus);
  }
  const keepScroll = () => {
    const sc = $('.bwd-scroll');
    if (sc) dScroll = sc.scrollLeft;
  };
  const setChar = (g, key, s, ch) => (g.lanes[key] = g.lanes[key].slice(0, s) + ch + g.lanes[key].slice(s + 1));
  /** Longueur du motif : 1, 2 ou 4 mesures ; plus long, la grille est répétée ; plus court, elle est coupée. */
  function setLength(sc, T, bars) {
    editDrumGrid(sc, T, (g) => {
      const n = SPB() * bars;
      const old = SPB() * g.bars;
      g.kit.forEach((l) => {
        const base = g.lanes[l.key].slice(0, old);
        g.lanes[l.key] = norm(base.repeat(Math.ceil(n / old)), n);
        ['rat', 'cond'].forEach((m) => {
          const src = g[m][l.key] || {};
          const out = {};
          for (let s = 0; s < n; s++) if (src[s % old] != null && (s < old || bars > g.bars)) out[s] = src[s % old];
          g[m][l.key] = out;
        });
      });
      g.bars = bars;
    });
  }
  /** Ouvre (ou ferme, avec null) la fenêtre d'options d'une case. */
  function openPop(sel) {
    S.wiz.dsel = sel;
    keepScroll();
    renderWiz();
    const f = sel ? $('.bwd-pop [data-v].active') || $('.bwd-pop button') : null;
    if (f) f.focus();
  }
  function closePop(refocus) {
    const sel = S.wiz.dsel;
    S.wiz.dsel = null;
    keepScroll();
    renderWiz();
    const c = refocus && sel && $(`.bwd-sc-${sel.scope} .bwp-cell[data-l="${sel.key}"][data-s="${sel.s}"]`);
    if (c) c.focus();
  }
  /**
   * Grille d'une ou plusieurs mesures : o = { lanes: [{ key, name, color }], data: { piste: texte }, rat, cond, bars, scope, sel,
   * cycle(key, s), pop(key, s), label(key) }. Les pas sont groupés par temps (4) et par mesure ; la ligne du haut numérote les temps.
   */
  function gridView(o) {
    const B = SPB();
    const Q = BEAT();
    const n = o.bars * B;
    const beats = Array.from({ length: B / Q }, (_, q) => q);
    const inBeat = Array.from({ length: Q }, (_, i) => i);
    const row = (cls, head, cell) =>
      h(
        'div',
        { class: 'bwd-row ' + cls },
        head,
        h('div', { class: 'bwd-cells' }, ...Array.from({ length: o.bars }, (_, b) => h('div', { class: 'bwd-bar' }, ...beats.map((q) => h('div', { class: 'bwd-beat' }, ...inBeat.map((i) => cell(b * B + q * Q + i, b, q, i)))))))
      );
    const barRow = h('div', { class: 'bwd-row bwd-barh', 'aria-hidden': 'true' }, h('span', { class: 'bwd-ln' }), h('div', { class: 'bwd-cells' }, ...Array.from({ length: o.bars }, (_, b) => h('div', { class: 'bwd-bar' }, o.barName ? o.barName(b) : `Mesure ${b + 1}`))));
    const beatRow = row('bwd-beatrow', h('span', { class: 'bwd-ln' }), (s, b, q, i) => h('span', { class: 'bwd-bt' + (i === 0 ? ' one' : '') }, i === 0 ? String(q + 1) : ''));
    const lanes = o.lanes.map((l) =>
      row('', h('div', { class: 'bwd-ln ' + l.key, style: `--lc:${l.color}`, title: l.name }, h('i'), h('span', {}, l.name)), (s, b, q, i) => {
        const c = (o.data[l.key] || '')[s] || '-';
        const rt = (o.rat[l.key] || {})[s];
        const cd = (o.cond[l.key] || {})[s];
        const sel = o.sel && o.sel.key === l.key && o.sel.s === s;
        const state = c === '-' ? 'vide' : VEL_NAME[c] + (rt > 1 ? `, répété ${rt} fois` : '') + (cd ? `, condition ${SS.condLabel(cd)}` : '');
        let press = null; // appui long (tactile) : ouvre les options, le clic qui suit ne fait rien
        const stop = () => press && (clearTimeout(press), (press = null));
        const btn = h(
          'button',
          {
            type: 'button',
            class: `bwp-cell bwd-c ${l.key}` + (c !== '-' ? ' ' + VEL_CLS[c] : '') + (sel ? ' csel' : ''),
            'data-l': l.key,
            'data-s': s,
            style: `--lc:${l.color}`,
            tabindex: s === 0 && l === o.lanes[0] ? '0' : '-1',
            'aria-label': `${l.name}, mesure ${b + 1}, temps ${q + 1}, pas ${i + 1} : ${state}`,
            'aria-pressed': String(c !== '-'),
            'aria-haspopup': 'dialog',
            title: 'Clic : fort, moyen, léger, éteint · clic droit ou appui long : options de la case',
            onclick: (e) => {
              if (btn._lp) return void (btn._lp = false);
              o.cycle(l.key, s);
            },
            oncontextmenu: (e) => (e.preventDefault(), o.pop(l.key, s)),
            onpointerdown: (e) => {
              if (e.pointerType === 'mouse') return;
              btn._lp = false;
              press = setTimeout(() => ((btn._lp = true), (press = null), o.pop(l.key, s)), 520);
            },
            onpointerup: stop,
            onpointerleave: stop,
            onpointercancel: stop,
            onfocus: () => {
              if (o.root) o.root.querySelectorAll('.bwp-cell[tabindex="0"]').forEach((x) => x !== btn && x.setAttribute('tabindex', '-1'));
              btn.setAttribute('tabindex', '0');
            },
            onkeydown: (e) => {
              if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) return e.preventDefault(), o.pop(l.key, s);
              if (e.key === 'Escape' && S.wiz.dsel) return e.preventDefault(), closePop(true);
              const di = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
              if (!di) return;
              e.preventDefault();
              const li = o.lanes.indexOf(l) + di[0];
              const nx = o.lanes[li] && $(`.bwd-sc-${o.scope} .bwp-cell[data-l="${o.lanes[li].key}"][data-s="${s + di[1]}"]`);
              if (nx) nx.focus();
            },
          },
          h('i', { class: 'f' }),
          rt > 1 ? h('span', { class: 'rt' }, '×' + rt) : null,
          cd ? h('span', { class: 'pr' }, SS.condMark(cd)) : null
        );
        return btn;
      })
    );
    const inner = h('div', { class: 'bwd-in', style: `--n:${n}` }, barRow, beatRow, ...lanes);
    const sc = h('div', { class: `bwd-scroll bwd-sc-${o.scope}`, role: 'group', 'aria-label': o.aria }, inner);
    o.root = sc;
    return sc;
  }
  /** Fenêtre d'options d'une case : vélocité, répétitions (ratchet), probabilité ou condition, effacer. */
  function drumPop(o) {
    const seg = (label, id, opts, cur, pick) =>
      h(
        'div',
        { class: 'f2' },
        h('span', { class: 'bh-lbl' }, label),
        h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': label, id }, ...opts.map(([v, t]) => h('button', { type: 'button', role: 'radio', class: String(v) === String(cur) ? 'active' : '', 'aria-checked': String(String(v) === String(cur)), 'data-v': v, onclick: () => pick(v) }, t)))
      );
    return h(
      'div',
      { class: 'bwd-pop', role: 'dialog', 'aria-label': `Options de la case : ${o.name}`, onkeydown: (e) => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), closePop(true)) },
      h('h4', {}, h('b', {}, o.name), h('span', {}, o.where)),
      seg('Vélocité', 'bwdVel', [['x', 'Fort'], ['o', 'Moyen'], ['.', 'Léger']], o.vel === '-' ? '' : o.vel, o.setVel),
      seg('Répétitions (ratchet)', 'bwdRat', [1, 2, 3, 4].map((v) => [v, '×' + v]), o.rat || 1, o.setRat),
      seg('Probabilité', 'bwdCond', COND_LIST, o.cond || '', o.setCond),
      h('div', { class: 'bwd-popbtns' }, h('button', { type: 'button', class: 'btn btn-small', id: 'bwdClear', onclick: o.clear }, 'Effacer la case'), h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn btn-small', id: 'bwdClose', onclick: () => closePop(true) }, 'Fermer'))
    );
  }
  /** Place la fenêtre d'options sous la case (dans la carte, sans être coupée par le défilement de la grille). */
  function placePop(wrap) {
    const pop = $('.bwd-pop', wrap);
    const sel = S.wiz.dsel;
    const cell = pop && sel && $(`.bwd-sc-${sel.scope} .bwp-cell[data-l="${sel.key}"][data-s="${sel.s}"]`, wrap);
    if (!cell) return;
    const w = wrap.getBoundingClientRect();
    const c = cell.getBoundingClientRect();
    const pw = pop.offsetWidth || 290;
    const left = Math.max(6, Math.min(w.width - pw - 6, c.left - w.left + c.width / 2 - pw / 2));
    pop.style.left = left + 'px';
    // sous la case ; au-dessus quand il n'y a pas la place en bas de l'écran
    let sp = wrap.parentElement; // le plus proche parent qui défile : sa bordure basse limite ce qu'on voit
    while (sp && sp !== document.body && sp.scrollHeight <= sp.clientHeight + 1) sp = sp.parentElement;
    const area = (sp || document.body).getBoundingClientRect();
    const up = c.bottom + pop.offsetHeight + 16 > area.bottom && c.top - pop.offsetHeight - 16 > area.top;
    pop.classList.toggle('up', up);
    pop.style.top = (up ? c.top - w.top - pop.offsetHeight - 8 : c.bottom - w.top + 8) + 'px';
    pop.scrollIntoView({ block: 'nearest' }); // ni dessus ni dessous sans défiler : on fait défiler jusqu'à elle
    pop.style.setProperty('--ax', Math.max(14, Math.min(pw - 14, c.left - w.left + c.width / 2 - left)) + 'px');
  }
  /** Réglage du groove de la chanson : swing des doubles-croches et humanisation (project.groove, valable pour toute la chanson). */
  // swing par défaut : celui du style (styles de nov. 2026 : hip-hop, soul, funk…), sinon droit
  const grooveVals = () => ({ swing: (preset() && preset().swing != null ? preset().swing : style() && style().swing) || 0, human: 15, ...((S.wiz && S.wiz.groove) || {}) });
  function grooveOf() {
    const g = grooveVals();
    // shuffle (preset.swingRes = 8) : les croches swinguées en triolet ; sinon les doubles-croches
    return { res: g.swing > 0 ? (preset() && preset().swingRes) || 16 : 0, swing: 0.5 + (0.25 * g.swing) / 100, human: g.human / 100 };
  }
  function grooveSliders() {
    const g = grooveVals();
    const one = (id, label, key, max) => {
      const out = h('output', { class: 'bwd-val', for: id }, `${g[key]} %`);
      const inp = h('input', {
        type: 'range', id, min: 0, max, step: 1, value: g[key], 'aria-label': `${label}, pour toute la chanson`,
        oninput: () => {
          S.wiz.groove = { ...grooveVals(), [key]: +inp.value };
          out.textContent = `${inp.value} %`;
          if (L.proj) L.proj.groove = { ...L.proj.groove, ...grooveOf() }; // s'entend tout de suite, sans refaire la chanson
        },
      });
      return h('label', { class: 'bwd-slider' }, h('span', {}, label), inp, out);
    };
    return h('div', { class: 'bwd-groove', title: 'Le swing et l’humanisation valent pour toute la chanson (project.groove), pas pour cette scène seule' }, one('bwdSwing', 'Swing', 'swing', 100), one('bwdHuman', 'Humanisation', 'human', 100), h('small', { class: 'bwd-hint' }, 'pour toute la chanson'));
  }
  const barWhere = (b, q, i) => `Mesure ${b + 1} · temps ${q + 1} · pas ${i + 1}`;

  function drumsSub(x, T) {
    const d = partOf(x.sec, T);
    const p = patOf(x.sec, T);
    return (p ? p.name : d && d.edits ? 'Motif perso' : 'Inspiration') + (d && d.edits && p ? ' · modifié' : '') + (d && d.edits && d.edits.bars > 1 ? ` · ${d.edits.bars} mes.` : '') + (d && d.build ? ' · montée réglée' : '') + (d && d.fill && d.fill !== 'off' ? ' · fill' : '');
  }
  /** Mesure avec fill : celui choisi, sinon le roulement de fin de section du plan (sans motif). */
  function fillBar(sc, b, T) {
    const d = partOf(sc.sec, T) || {};
    const sec = secOf(sc);
    const f = d.fill != null ? d.fill : d.pattern || d.edits ? 'off' : sec.fill !== false && sec.drums && sec.drums !== 'off' ? 'end' : 'off';
    return f === 'end' ? b === sc.bars - 1 : f === '4' ? b % 4 === 3 : f === '8' ? b % 8 === 7 : false;
  }
  // miniature : K S C H O toujours, R (rimshot), T (toms), P (percussion) seulement si le motif les joue ; « r » = roulement
  const MINI_EXTRA = ['R', 'T', 'P'];
  const miniLanes = (lanes) =>
    `<span class="bwp-mini" style="grid-template-columns:repeat(${SPB()},1fr)">${[...LANES.map(([k]) => k), ...MINI_EXTRA.filter((k) => /[xo.r]/.test(lanes[k] || ''))]
      .map((k) => Array.from({ length: SPB() }, (_, s) => { const c = (lanes[k] || E16)[s] || '-'; return `<i class="${k}${c !== '-' ? ' v' : ''}${c === 'r' ? ' r' : ''}"></i>`; }).join(''))
      .join('')}</span>`;
  function pickPattern(sc, T, p, scenes = [sc]) {
    scenes.forEach((x) => {
      putOff(x.sec, T, false);
      putPart(x.sec, T, p ? { style: p.st || drumStyle(), pattern: p.id, edits: undefined } : { style: undefined, pattern: undefined, edits: undefined });
    });
    partChanged(`#bwDrumMot .mot-card[data-id="${p ? p.id : ''}"]`);
  }
  /**
   * Carte Motif commune de la Batterie (et des Drums d'un instrument) : « Batterie de « Scène » » et le motif joué,
   * « Joue dans cette scène » à droite, styles communs (en 3/4, 6/8, 12/8 : la mesure), familles Calme | Moyen | Intense
   * avec « ★ Pour cette scène » (les motifs de la nuance de la scène), la carte de l'inspiration en tête, pied « Scènes ».
   */
  function drumMotifCard(sc, T, title, play = true) {
    const MP = SS.motifPicker;
    const d = partOf(sc.sec, T) || {};
    const pat = patOf(sc.sec, T);
    const muted = mutedIn(sc.sec, T);
    const meter = !!meterLib();
    const g = drumGroup();
    const list = drumLib(g);
    const P = Object.fromEntries(list.map((p) => [p.id, p]));
    const stars = drumStars(list, sc.sec);
    const cur = muted ? null : pat && P[pat.id] && (d.style || drumStyle()) === P[pat.id].st ? pat.id : null;
    const many = !meter && drumLibsOf(g).length > 1;
    let fam = S.wiz.dFam;
    if (fam && fam !== 'star' && fam !== 'all' && !DRUM_FAMS.some((f) => f[0] === fam)) fam = undefined;
    const familyOf = (id) => String(P[id].energy);
    const pick = (id) => pickPattern(sc, T, id ? P[id] : null, motifTargets(sc, T, () => true));
    const out = MP.render({
      styles: meter ? null : MP.STYLES,
      styleId: 'bwpStyle',
      group: g,
      mark: drumStyleOf(drumStyle()),
      onGroup: (v) => ((S.wiz.dStyle = v), renderWiz()),
      count: (v) => drumLib(v).length,
      fams: DRUM_FAMS,
      fam,
      onFam: (f) => ((S.wiz.dFam = f), renderWiz()),
      familyOf,
      stars,
      ids: list.map((p) => p.id),
      cur,
      name: (id) => P[id].name,
      desc: (id) => [P[id].desc, many ? drumLibName(P[id].st) : null].filter(Boolean).join(' · ') || null,
      svg: (id) => miniLanes(P[id].lanes),
      onPick: pick,
      label: 'Motifs de batterie',
      surprise: () => {
        const pool = MP.visible(list.map((p) => p.id), { fam, stars, familyOf }).filter((id) => id !== cur);
        if (pool.length) pick(pool[Math.floor(Math.random() * pool.length)]);
      },
      help: SS.helpTip('Le menu Style montre les motifs d’un style ; il part du style de la chanson à chaque scène. Calme, Moyen, Intense : la nuance du motif. ★ : la nuance de cette scène (intro calme, couplet moyen, refrain intense). Le dé choisit un motif au hasard. Survolez une carte pour sa description.', 'Style'),
    });
    const [fm, cards] = out;
    // les cartes gardent leur bibliothèque (data-st) ; la carte de l'inspiration vient en tête
    cards.querySelectorAll('.mot-card').forEach((c) => c.setAttribute('data-st', P[c.dataset.id].st));
    const inspOn = !muted && !d.pattern && !d.edits;
    cards.prepend(
      h(
        'button',
        { type: 'button', role: 'radio', class: 'mot-card has-badge' + (inspOn ? ' on' : ''), 'data-id': '', 'data-st': '', 'aria-checked': String(inspOn), title: 'Le jeu du plan de l’inspiration, sans rien changer', onclick: () => pick(null) },
        h('em', { class: 'mot-badge insp' }, 'Inspiration'),
        h('span', { class: 'mot-name' }, 'Motif de l’inspiration'),
        h('span', { class: 'mot-draw', html: miniLanes(inspLanes(sc, T.cols)) })
      )
    );
    fm.id = 'bwpFam';
    const sb = fm.querySelector('.mot-surprise');
    if (sb) sb.id = 'bwpSurprise';
    const now = muted ? 'ne joue pas' : pat ? pat.name + (d.edits ? ' · modifié' : '') : d.edits ? 'Motif perso' : 'inspiration';
    return h(
      'section',
      { class: 'bwp-card bw-card bwp-mot mot-pick mot-drum', id: 'bwDrumMot' },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, `${title} de « ${sc.name} »`),
        h('span', { class: 'mot-now' }, now),
        h('span', { class: 'spacer' }),
        play ? partCheck('bwp-on-drums', 'Joue dans cette scène', !muted, (on) => (putOff(sc.sec, T, !on), partChanged())) : null
      ),
      meter ? h('div', { class: 'bwp-row mot-fixed' }, h('span', { class: 'bh-info bwp-libmeter', id: 'bwpLib' }, `Mesure ${sigOf()}`)) : null,
      fm,
      cards,
      h('div', { class: 'bwp-row mot-foot' }, motifScope())
    );
  }
  /** Clic sur une case de la grille : fort, moyen, léger, éteint. */
  function cycleCell(sc, T, k, s) {
    editDrumGrid(sc, T, (g) => setChar(g, k, s, NEXT_VEL[g.lanes[k][s]] || 'x'), `.bwd-sc-main .bwp-cell[data-l="${k}"][data-s="${s}"]`);
  }
  /** Options d'une case de la grille de la scène. */
  function cellPop(sc, T, g, sel) {
    const l = g.kit.find((x) => x.key === sel.key);
    if (!l) return null;
    const s = sel.s;
    const ch = g.lanes[l.key][s] || '-';
    const act = (fn) => (v) => editDrumGrid(sc, T, (gg) => fn(gg, v), `.bwd-pop [data-v="${v}"]`);
    const alive = (gg) => gg.lanes[l.key][s] === '-' && setChar(gg, l.key, s, 'o'); // une option posée sur une case éteinte l'allume (moyen)
    return drumPop({
      name: l.name,
      where: barWhere(Math.floor(s / SPB()), Math.floor((s % SPB()) / BEAT()), s % BEAT()),
      vel: ch,
      rat: (g.rat[l.key] || {})[s],
      cond: (g.cond[l.key] || {})[s],
      setVel: act((gg, v) => setChar(gg, l.key, s, v)),
      setRat: act((gg, v) => (alive(gg), (gg.rat[l.key] = { ...gg.rat[l.key], [s]: +v > 1 ? +v : undefined }))),
      setCond: act((gg, v) => (alive(gg), (gg.cond[l.key] = { ...gg.cond[l.key], [s]: v || undefined }))),
      clear: () => editDrumGrid(sc, T, (gg) => setChar(gg, l.key, s, '-'), '#bwdClose'),
    });
  }

  /* --- Montée : progression du roulement, mesure par mesure --- */
  const BP = () => SS.bandSong;
  const isBuild = (sc) => secOf(sc).drums === 'build';
  /** Sons du kit (hors percussionniste) : le roulement est joué par la caisse claire, sinon le clap. */
  const kitSnds = (T) => new Set(kitLanes(T).map((l) => l.snd));
  /** Niveaux de roulement de la scène telle qu'elle joue aujourd'hui (sans progression réglée) : d'après les coups de la caisse claire. */
  function planLevels(sc, T) {
    const roller = BP().rollerOf(kitSnds(T));
    const col = T.cols.find((c) => c.o.band.key.split(':')[1] === roller);
    const dd = (col && sc.data[col.id]) || { steps: [] };
    return Array.from({ length: sc.bars }, (_, b) => {
      let k = 0;
      const B = SPB();
      for (let s = 0; s < B; s++) if ((dd.steps || [])[b * B + s] > 0) k += (dd.rat && dd.rat[b * B + s]) || 1;
      k = (k * 16) / B; // ramené à une mesure de 16 pas
      return k <= 6 ? 1 : k <= 12 ? 2 : k <= 20 ? 3 : 4;
    });
  }
  const buildOf = (sc, T) => (partOf(sc.sec, T) || {}).build || null;
  const levelsOf = (sc, T) => (buildOf(sc, T) ? BP().progLevels(buildOf(sc, T), sc.bars) : planLevels(sc, T));
  const curBar = (sc) => Math.max(0, Math.min(sc.bars - 1, S.wiz.bsel && S.wiz.bsel.sec === sc.sec ? S.wiz.bsel.b : Math.floor(sc.bars * 0.75)));
  /** Règle la progression (patch fusionné ; sans progression, on part du roulement actuel). */
  function putBuild(sc, T, patch, focus) {
    const cur = buildOf(sc, T) || { preset: 'custom', levels: planLevels(sc, T), cresc: 0.6 };
    const nb = { ...cur, ...patch };
    Object.keys(nb).forEach((k) => nb[k] === undefined && delete nb[k]);
    putPart(sc.sec, T, { build: nb });
    keepScroll();
    partChanged(focus);
  }
  /** Les quatre lignes de la mesure b : { lanes, rat, cond } (la progression, sinon ce que le plan joue). */
  function barOf(sc, T, b) {
    const bp = buildOf(sc, T);
    const snds = kitSnds(T);
    const kit = kitLanes(T);
    const roller = BP().rollerOf(snds);
    if (bp) return BP().rollBar(bp, sc.bars, b, roller, snds);
    const out = { lanes: {}, rat: {}, cond: {} };
    ['sd', 'cp', 'hh', 'cr'].forEach((snd) => {
      const l = kit.find((x) => x.snd === snd);
      if (!l) return;
      const dd = sc.data[l.id] || {};
      const B = SPB();
      out.lanes[snd] = Array.from({ length: B }, (_, s) => velChar((dd.steps || [])[b * B + s] || 0)).join('');
      out.rat[snd] = {};
      out.cond[snd] = {};
      for (let s = 0; s < B; s++) {
        if (dd.rat && dd.rat[b * B + s] > 1) out.rat[snd][s] = dd.rat[b * B + s];
        if (dd.cond && dd.cond[b * B + s]) out.cond[snd][s] = dd.cond[b * B + s];
      }
    });
    return out;
  }
  /** Retouche une case de la mesure b : la mesure est verrouillée avec ses quatre lignes (« Mesure libre »). */
  function editBar(sc, T, b, fn, focus) {
    const cur = buildOf(sc, T) || { preset: 'custom', levels: planLevels(sc, T), cresc: 0.6 };
    const bar = barOf(sc, T, b);
    const lanes = { ...bar.lanes };
    const rat = Object.fromEntries(Object.entries(bar.rat).map(([k, v]) => [k, { ...v }]));
    const cond = Object.fromEntries(Object.entries(bar.cond || {}).map(([k, v]) => [k, { ...v }]));
    fn(lanes, rat, cond);
    const clean = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([s, x]) => x && lanes[k][s] !== '-'))]).filter(([, v]) => Object.keys(v).length));
    putBuild(sc, T, { ...cur, lock: { ...(cur.lock || {}), [b]: { lanes, rat: clean(rat), cond: clean(cond) } } }, focus);
  }
  function unlockBar(sc, T, b) {
    const cur = buildOf(sc, T);
    if (!cur || !cur.lock) return;
    const lock = { ...cur.lock };
    delete lock[b];
    putBuild(sc, T, { lock: Object.keys(lock).length ? lock : undefined });
  }
  function barPop(sc, T, b, bar, kit, sel) {
    const l = kit.find((x) => x.key === sel.key);
    if (!l) return null;
    const s = sel.s;
    const ch = (bar.lanes[l.key] || '')[s] || '-';
    const act = (fn) => (v) => editBar(sc, T, b, (lanes, rat, cond) => fn(lanes, rat, cond, v), `.bwd-pop [data-v="${v}"]`);
    const setC = (lanes, v) => (lanes[l.key] = lanes[l.key].slice(0, s) + v + lanes[l.key].slice(s + 1));
    const alive = (lanes) => lanes[l.key][s] === '-' && setC(lanes, 'o');
    return drumPop({
      name: l.name,
      where: `Mesure ${b + 1} · temps ${Math.floor(s / 4) + 1} · pas ${(s % 4) + 1}`,
      vel: ch,
      rat: (bar.rat[l.key] || {})[s],
      cond: (bar.cond[l.key] || {})[s],
      setVel: act((lanes, rat, cond, v) => setC(lanes, v)),
      setRat: act((lanes, rat, cond, v) => (alive(lanes), (rat[l.key] = { ...rat[l.key], [s]: +v > 1 ? +v : undefined }))),
      setCond: act((lanes, rat, cond, v) => (alive(lanes), (cond[l.key] = { ...cond[l.key], [s]: v || undefined }))),
      clear: () => editBar(sc, T, b, (lanes) => setC(lanes, '-'), '#bwdClose'),
    });
  }
  /** Cartes « Progression de la montée » et « Mesure n » (scènes de montée). Retourne [cartes, fenêtre d'options] */
  function buildCards(sc, T) {
    const bp = buildOf(sc, T);
    const snds = kitSnds(T);
    const roller = BP().rollerOf(snds);
    const levels = levelsOf(sc, T);
    const b = curBar(sc);
    const LV = BP().BUILD_LEVELS;
    const preset = bp ? bp.preset : null;
    const rollerName = roller === 'sd' ? 'caisse claire' : roller === 'cp' ? 'clap' : null;
    const setLevel = (i, delta) => {
      const lv = levels.slice();
      lv[i] = delta > 0 ? (lv[i] % 4) + 1 : lv[i] === 1 ? 4 : lv[i] - 1;
      S.wiz.bsel = { sec: sc.sec, b: i };
      putBuild(sc, T, { preset: 'custom', levels: lv }, `.bwb-col[data-i="${i}"]`);
    };
    const cols = levels.map((lv, i) =>
      h(
        'button',
        {
          type: 'button',
          class: 'bwb-col' + (i === b ? ' cur' : ''),
          'data-i': i,
          'aria-label': `Mesure ${i + 1} : ${LV[lv - 1].name.toLowerCase()}, ${BP().levelPer(LV[lv - 1])} coups par mesure. Clic ou Entrée : plus dense ; Maj + clic ou flèche bas : moins dense`,
          title: `Mesure ${i + 1} : ${LV[lv - 1].name.toLowerCase()} (${BP().levelPer(LV[lv - 1])}/mesure) · clic : plus dense · Maj + clic : moins dense`,
          onclick: (e) => setLevel(i, e.shiftKey ? -1 : 1),
          oncontextmenu: (e) => (e.preventDefault(), setLevel(i, -1)),
          onkeydown: (e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') return e.preventDefault(), setLevel(i, e.key === 'ArrowUp' ? 1 : -1);
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              const nx = $(`.bwb-col[data-i="${i + (e.key === 'ArrowRight' ? 1 : -1)}"]`);
              if (nx) e.preventDefault(), nx.focus();
            }
          },
        },
        ...[4, 3, 2, 1].map((r) => h('span', { class: 'lv' + (lv >= r ? ' on' : '') })),
        h('span', { class: 'nm', onclick: (e) => (e.stopPropagation(), (S.wiz.bsel = { sec: sc.sec, b: i }), keepScroll(), renderWiz()) }, String(i + 1))
      )
    );
    const N = levels.length;
    const pts = levels.map((lv, i) => `${(((i + 0.5) / N) * 100).toFixed(2)},${(4 - lv) * 27 + 12}`).join(' ');
    const curve = h('div', { class: 'bwb-curve', style: `--n:${N}` }, ...cols, h('span', { class: 'bwb-line', 'aria-hidden': 'true', html: `<svg viewBox="0 0 100 105" preserveAspectRatio="none"><polyline points="${pts}" fill="none" vector-effect="non-scaling-stroke"/></svg>` }));
    const lvLabels = h('div', { class: 'bwb-lvl', 'aria-hidden': 'true' }, ...[4, 3, 2, 1].map((r) => h('div', {}, LV[r - 1].name.split(' ')[0], h('em', {}, ` ${BP().levelPer(LV[r - 1])}/m.`))));
    const cresc = Math.round(((bp && typeof bp.cresc === 'number' ? bp.cresc : 0.6)) * 100);
    const cout = h('output', { class: 'bwd-val', for: 'bwbCresc' }, `${cresc} %`);
    const cinp = h('input', { type: 'range', id: 'bwbCresc', min: 0, max: 100, step: 5, value: cresc, 'aria-label': 'Crescendo de volume du roulement', oninput: () => (cout.textContent = `${cinp.value} %`), onchange: () => putBuild(sc, T, { cresc: +cinp.value / 100 }, '#bwbCresc') });
    const presets = BP().BUILD_PRESETS;
    const lock = (bp && bp.lock) || {};
    const lockedBars = Object.keys(lock).filter((k) => lock[k] && lock[k].lanes).length;
    const card1 = h(
      'section',
      { class: 'bwp-card bw-card bwb-card' },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, 'Progression de la montée'),
        SS.helpTip('Densité du roulement, mesure par mesure. Clic sur une colonne : plus dense (Maj + clic : moins).', 'Progression de la montée'),
        h('span', { class: 'spacer' }),
        bp ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwbReset', title: 'Reprendre le roulement de l’inspiration', onclick: () => (putPart(sc.sec, T, { build: undefined }), partChanged()) }, '↺ Roulement de l’inspiration') : null
      ),
      !rollerName ? h('p', { class: 'dlg-hint' }, 'Le kit n’a ni caisse claire ni clap : cochez-en une à l’étape Instruments pour jouer le roulement.') : null,
      h(
        'div',
        { class: 'bwp-row bwb-top' },
        partSeg('Courbe', 'bwbPreset', Object.entries(presets), preset, (v) => putBuild(sc, T, v === 'custom' ? { preset: 'custom', levels } : { preset: v, levels: undefined }, `#bwbPreset [data-v="${v}"]`)),
        h('span', { class: 'spacer' }),
        h('label', { class: 'bwd-slider' }, h('span', {}, 'Crescendo de volume'), cinp, cout)
      ),
      h('div', { class: 'bwb-scroll' }, h('div', { class: 'bwb-prog', style: `--n:${N}` }, lvLabels, curve)),
      h(
        'p',
        { class: 'bwb-cap' },
        h('b', {}, `Mesure ${b + 1} sur ${sc.bars} : ${LV[levels[b] - 1].name}`),
        ` · ${BP().levelPer(LV[levels[b] - 1])} coups par mesure` + (rollerName ? ` · le roulement est joué par la ${rollerName}${roller === 'sd' && snds.has('cp') ? ' ; le clap marque les temps 2 et 4' : ''}${snds.has('hh') ? ', le charleston suit' : ''}` : ''),
        bp ? '' : ' · roulement de l’inspiration : un réglage le remplace',
        lockedBars ? ` · ${lockedBars} mesure${lockedBars > 1 ? 's' : ''} libre${lockedBars > 1 ? 's' : ''}` : ''
      )
    );
    // grille de la mesure choisie
    const bar = barOf(sc, T, b);
    const kit = kitLanes(T)
      .filter((l) => ['sd', 'cp', 'hh', 'cr'].includes(l.snd))
      .map((l) => ({ ...l, key: l.snd }));
    const sel = S.wiz.dsel && S.wiz.dsel.sec === sc.sec && S.wiz.dsel.scope === 'bar' ? S.wiz.dsel : null;
    const locked = !!(bp && bp.lock && bp.lock[b] && bp.lock[b].lanes);
    const view = gridView({
      scope: 'bar', bars: 1, lanes: kit, data: bar.lanes, rat: bar.rat, cond: bar.cond || {}, sel, aria: `Mesure ${b + 1} de la montée, ${SPB()} pas`,
      barName: () => `Mesure ${b + 1} / ${sc.bars}`,
      cycle: (k, s) => editBar(sc, T, b, (lanes) => (lanes[k] = lanes[k].slice(0, s) + (NEXT_VEL[lanes[k][s]] || 'x') + lanes[k].slice(s + 1)), `.bwd-sc-bar .bwp-cell[data-l="${k}"][data-s="${s}"]`),
      pop: (k, s) => openPop({ sec: sc.sec, scope: 'bar', key: k, s }),
    });
    const card2 = h(
      'section',
      { class: 'bwp-card bw-card bwd-wrap' },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, `Mesure ${b + 1} · ${LV[levels[b] - 1].name.toLowerCase()}`),
        h('span', { class: 'bh-info' }, locked ? 'Mesure libre : la courbe ne la change plus.' : 'Générée depuis la courbe. Modifier une case la verrouille.'),
        h('span', { class: 'spacer' }),
        locked ? h('button', { type: 'button', class: 'btn btn-small bwb-free', id: 'bwbFree', title: 'Rendre la mesure à la courbe', onclick: () => unlockBar(sc, T, b) }, '🔒 Mesure libre') : null
      ),
      view,
      sel ? barPop(sc, T, b, bar, kit, sel) : null
    );
    return [card1, card2];
  }

  /** Sons qui jouent chaque ligne d'un motif (comme patLane) ; le premier est celui qu'on propose d'ajouter. */
  const PAT_SNDS = { K: ['bd'], S: ['sd'], C: ['cp'], H: ['hh'], O: ['oh', 'rd'], R: ['rim'], P: ['sh', 'tb', 'cb', 'perc', 'misc'] };
  const baseSnd = (x) => String(x || '').split('@')[0];
  /** Éléments que le motif joue mais qui n'ont pas de ligne dans le kit du batteur (ces coups-là ne sonnent pas). */
  function missingPieces(pat, T) {
    if (!pat || !pat.lanes) return [];
    const L = pat.lanes;
    const have = new Set(kitLanes(T).map((l) => baseSnd(l.snd)));
    const hits = (str) => /[xo.r]/.test(str || '');
    const out = [];
    const need = (snd, lane) => !out.some((m) => m.snd === snd) && out.push({ snd, lane });
    ['K', 'C', 'H', 'O', 'R'].forEach((k) => hits(L[k]) && !PAT_SNDS[k].some((x) => have.has(x)) && need(PAT_SNDS[k][0], k));
    // la caisse claire : jouée par la caisse claire, ou par le clap quand le motif n'a pas de ligne de clap
    if (hits(L.S) && !have.has('sd') && !(have.has('cp') && !hits(L.C))) need('sd', 'S');
    // les toms : le tom joué dépend du pas
    if (L.T) ['ht', 'mt', 'lt'].forEach((t, ti) => [...norm(L.T, SPB())].some((c, s) => hits(c) && SS.bandSong.tomOfStep(s) === ti) && !have.has(t) && need(t, 'T'));
    // la percussion : le nom ou la description du motif dit laquelle ; sinon la première du kit, sinon le shaker
    if (hits(L.P) && !PAT_SNDS.P.some((x) => have.has(x))) {
      const txt = `${pat.name} ${pat.desc || ''}`.toLowerCase();
      const mu = musState()[T.musician];
      const kitP = PAT_SNDS.P.find((x) => mu && mu.pieces && mu.pieces.some((pc) => baseSnd(pc.piece) === x));
      need(/tambourin/.test(txt) ? 'tb' : /shaker/.test(txt) ? 'sh' : /cowbell|cloche/.test(txt) ? 'cb' : /conga|bongo|djemb|timbal|percu/.test(txt) ? 'perc' : kitP || 'sh', 'P');
    }
    return out;
  }
  /** Coche (ou ajoute) un élément dans le kit du batteur : il a sa ligne et joue le motif. */
  function addKitPiece(T, snd) {
    const mu = musState()[T.musician];
    if (!mu || !mu.pieces) return;
    const pc = mu.pieces.find((q) => baseSnd(q.piece) === snd);
    if (pc) pc.on = true;
    else mu.pieces.push({ piece: snd, on: true });
    if (S.wiz.mix) mixSync();
    dropListen();
    renderWiz();
    draftSoon();
  }
  /** Chips du kit sous la grille : une ligne par élément coché ; les autres éléments du kit sont en pointillés,
   *  allumés quand le motif choisi en joue (clic : l'ajouter au kit). */
  function kitChips(T, pat) {
    const mu = musState()[T.musician];
    const miss = missingPieces(pat, T);
    const isMiss = (pc) => miss.some((m) => m.snd === baseSnd(pc.piece));
    const off = mu && mu.pieces ? mu.pieces.filter((pc) => !pc.on && !isMiss(pc)) : [];
    const label = (snd) => (B().drumLabel ? B().drumLabel(snd) : snd);
    return h(
      'div',
      { class: 'bwd-kit' },
      h('span', { class: 'bh-lbl' }, 'Kit : une ligne par élément coché'),
      ...kitLanes(T).map((l) => h('span', { class: 'bwd-chip', style: `--lc:${l.color}` }, h('i'), l.name)),
      ...miss.map((m) =>
        h(
          'button',
          {
            type: 'button',
            class: 'bwd-chip miss',
            'data-snd': m.snd,
            style: `--lc:${LANE_COLOR[SS.bandSong.laneKey(m.snd)] || LANE_COLOR[m.lane] || LANE_COLOR.perc}`,
            title: `Le motif « ${pat.name} » en joue, mais le batteur ne l’a pas : ces coups ne sonnent pas. Clic : l’ajouter au kit`,
            onclick: () => addKitPiece(T, m.snd),
          },
          h('i'),
          label(m.snd),
          h('b', { class: 'bwd-add', 'aria-hidden': 'true' }, '+')
        )
      ),
      ...off.map((pc) => h('span', { class: 'bwd-chip off', title: 'Non coché dans l’étape Instruments : pas de ligne' }, label(baseSnd(pc.piece)))),
      h('button', { type: 'button', class: 'link-btn bwd-edit', id: 'bwdKit', onclick: () => goStep(ST.inst) }, 'Modifier le kit…')
    );
  }
  function drumsBody(sc, T) {
    const d = partOf(sc.sec, T) || {};
    const pat = patOf(sc.sec, T);
    const fill = d.fill != null ? d.fill : d.pattern || d.edits ? 'off' : fillBar(sc, sc.bars - 1, T) ? 'end' : 'off';
    const build = isBuild(sc);
    const g = drumGridOf(sc, T);
    const sel = S.wiz.dsel && S.wiz.dsel.sec === sc.sec && S.wiz.dsel.scope === 'main' ? S.wiz.dsel : null;
    const view = gridView({
      scope: 'main', bars: g.bars, lanes: g.kit, data: g.lanes, rat: g.rat, cond: g.cond, sel, aria: `Motif de la scène, ${g.bars} mesure${g.bars > 1 ? 's' : ''} de ${SPB()} pas`,
      cycle: (k, s) => cycleCell(sc, T, k, s),
      pop: (k, s) => openPop({ sec: sc.sec, scope: 'main', key: k, s }),
    });
    const bars = h('div', { class: 'bwp-bars', role: 'img', 'aria-label': 'La scène, mesure par mesure' }, ...Array.from({ length: sc.bars }, (_, b) => h('span', { class: fillBar(sc, b, T) ? 'fill' : '', title: fillBar(sc, b, T) ? 'Fill' : null }, String(b + 1))));
    const legend = h(
      'div',
      { class: 'bwd-legend' },
      h('span', {}, h('i', { class: 'sw v1' }), 'Fort'),
      h('span', {}, h('i', { class: 'sw v2' }), 'Moyen'),
      h('span', {}, h('i', { class: 'sw v3' }), 'Léger'),
      h('span', {}, h('b', { class: 'tag' }, '×2'), h('b', { class: 'tag' }, '×3'), 'répétitions dans le pas'),
      h('span', {}, h('b', { class: 'tag' }, '75%'), 'probabilité'),
      h('span', {}, h('b', { class: 'tag' }, '1:2'), 'un passage sur deux')
    );
    const card1 = h(
      'section',
      { class: 'bwp-card bw-card bwd-wrap' + (build ? ' bwd-sec' : ''), 'data-scene': sc.id, 'data-bars': sc.bars, 'data-gbars': g.bars },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, pat ? pat.name : d.edits ? 'Motif perso' : build ? 'Reste de la batterie' : 'Motif de la scène'),
        d.edits ? h('span', { class: 'bwp-mod' }, '· modifié') : null,
        d.edits ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwpUnedit', onclick: () => (putPart(sc.sec, T, { edits: undefined }), partChanged()) }, pat ? 'Revenir au motif' : 'Revenir à l’inspiration') : null,
        SS.helpTip('Clic : fort, moyen, léger, éteint · clic droit (appui long) : options de la case.', 'Motif')
      ),
      h(
        'div',
        { class: 'bwd-ctl' },
        partSeg('Longueur du motif', 'bwdLen', [[1, '1 mesure'], [2, '2 mesures'], [4, '4 mesures']], g.bars, (v) => setLength(sc, T, +v)),
        grooveSliders()
      ),
      view,
      legend,
      sel ? cellPop(sc, T, g, sel) : null,
      build ? null : h('div', { class: 'bh-lbl' }, 'La scène, mesure par mesure (fills en rose)'),
      build ? null : bars,
      build
        ? null
        : h(
            'div',
            { class: 'bwp-row' },
            partSeg('Fill automatique', 'bwpFill', Object.entries(SS.DRUM_FILL_EVERY), fill, (v) => (putPart(sc.sec, T, { fill: v }), partChanged())),
            h(
              'label',
              { class: 'bwp-field' },
              h('span', { class: 'bh-lbl' }, 'Type'),
              h('select', { id: 'bwpFillType', disabled: fill === 'off', onchange: (e) => (putPart(sc.sec, T, { fillType: e.target.value }), partChanged()) }, ...Object.entries(SS.DRUM_FILLS).map(([id, f]) => h('option', { value: id, selected: (d.fillType || 'roll') === id }, f.name)))
            ),
            partCheck('bwpCrash', 'Crash au début de la scène', !!d.crash, (on) => (putPart(sc.sec, T, { crash: on || undefined }), partChanged()))
          ),
      kitChips(T, pat)
    );
    const card2 = drumMotifCard(sc, T, 'Batterie');
    // la fenêtre d'options se place sous sa case une fois la carte dans la page ; le défilement de la grille est rendu
    setTimeout(() => {
      const wraps = document.querySelectorAll('.bwd-wrap');
      wraps.forEach((w) => {
        const sc2 = $('.bwd-scroll', w);
        if (sc2 && dScroll) sc2.scrollLeft = dScroll;
        placePop(w);
      });
    }, 0);
    return [partHead(sc, T, 'batterie', false), autoCard(sc, T), ...(build ? [...buildCards(sc, T)] : []), card1, card2];
  }

  /* --- Drums d'un instrument qui n'est pas un kit : notes courtes sur la fondamentale, jouées sur la grosse caisse et / ou la caisse claire du motif --- */
  const DRUM_MODES = [['both', 'Les deux', 'Sur la grosse caisse et la caisse claire du motif'], ['kick', 'Grosse caisse', 'Seulement sur les coups de grosse caisse'], ['snare', 'Caisse claire', 'Seulement sur les coups de caisse claire']];
  function drumsLiteSub(x, T) {
    const d = partOf(x.sec, T) || {};
    const p = patOf(x.sec, T);
    return (p ? p.name : d.edits ? 'Motif perso' : 'Motif du plan') + (d.mode && d.mode !== 'both' ? ` · ${nameOf(DRUM_MODES, d.mode).toLowerCase()}` : '');
  }
  function drumsLiteBody(sc, T) {
    const d = partOf(sc.sec, T) || {};
    return [
      partHead(sc, T, 'drums', true),
      autoCard(sc, T),
      h(
        'section',
        { class: 'bwp-card bw-card' },
        h('div', { class: 'bwp-ch' }, h('b', {}, `Drums de « ${sc.name} »`), h('span', { class: 'spacer' }), playBox(sc, T, 'both')),
        h('p', { class: 'dlg-hint', 'data-helpify': true }, 'Cet instrument joue la fondamentale de chaque accord, en notes courtes, sur les coups du motif de batterie.'),
        partSeg('Joue sur', 'bwpDrumMode', DRUM_MODES.map(([v, t, tip]) => [v, t, tip]), d.mode || 'both', (v) => (putPart(sc.sec, T, { mode: v === 'both' ? undefined : v }), partChanged()))
      ),
      drumMotifCard(sc, T, 'Motif', false),
    ];
  }

  /* --- Basse : mode de jeu, pédale, registre, note d'approche --- */
  function bassSub(x, T, noAcc) {
    const o = partOf(x.sec, T) || {};
    const m = o.mode || planMode(x, T);
    const n = noAcc || mutedIn(x.sec, T) ? 0 : accCount(x, T);
    return mutedIn(x.sec, T) ? 'muette' : (m ? SS.bassMotifs.name(m) : 'aucune') + (o.pedal ? ' + pédale' : '') + (o.mode ? '' : m && !typeChanged(T) ? ' · inspiration' : '') + (n ? ` · ${n} accent${n > 1 ? 's' : ''}` : '');
  }
  /** Colonne des scènes (basse) : le jeu de la scène, et à droite la pastille « n accents ». */
  function bassSceneSub(x, T) {
    const n = mutedIn(x.sec, T) ? 0 : accCount(x, T);
    return h('span', { class: 'bwa-ssub' }, h('span', {}, bassSub(x, T, true)), n ? h('em', { class: 'bwa-badge', title: `${n} accent${n > 1 ? 's' : ''}` }, h('i', { html: '<svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1.5 1l4 3-4 3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' }), `${n} accent${n > 1 ? 's' : ''}`) : null);
  }
  /**
   * Basse : le même écran que la fenêtre MOTIF de la Grille (SS.bassMotifs.picker : menu Style, familles, cartes),
   * puis Scènes (cette scène | toutes celles où la basse joue), Hauteur C1–C3 (register low | mid | high), pédale, note d'approche.
   */
  const REGISTERS = [['low', 'C1'], ['mid', 'C2'], ['high', 'C3']];
  /**
   * Scènes visées par un choix de motif (pied « Scènes » de la carte Motif commune, S.wiz.motScope) : la scène,
   * celles du même type (couplets, refrains…) où l'instrument joue, ou toutes celles où il joue.
   */
  function motifTargets(sc, T, has = (x) => !!((partOf(x.sec, T) || {}).mode || planMode(x, T))) {
    const scope = S.wiz.motScope || 'one';
    if (scope === 'one') return [sc];
    const plays = (x) => !mutedIn(x.sec, T) && has(x);
    return S.wiz.res.scenes.filter((x) => x.sec === sc.sec || (plays(x) && (scope === 'all' || kindOf(x.sec) === kindOf(sc.sec))));
  }
  const motifScope = () =>
    SS.motifPicker.scopeSeg('bwpMotScope', S.wiz.motScope || 'one', (v) => ((S.wiz.motScope = v), renderWiz()), SS.helpTip('« Cette scène » : seule la scène en cours prend le motif. « Même type » : aussi les autres scènes du même type (les autres couplets, les autres refrains…) où l’instrument joue. « Toutes » : toutes les scènes où il joue.', 'Scènes'));
  function bassBody(sc, T) {
    const M = SS.bassMotifs;
    const o = partOf(sc.sec, T) || {};
    const insp = planMode(sc, T);
    const muted = mutedIn(sc.sec, T);
    const cur = muted ? null : o.mode || insp;
    if (!S.wiz.motGroup) S.wiz.motGroup = M.groupOfStyle(S.styleId);
    const targets = () => motifTargets(sc, T);
    const pick = (id) => {
      targets().forEach((x) => {
        putOff(x.sec, T, false);
        putPart(x.sec, T, { mode: id === planMode(x, T) ? undefined : id });
        pruneAccents(x, T);
      });
      partChanged(`.bwp-mot .mot-card[data-id="${id}"]`);
    };
    const set = (patch) => (putPart(sc.sec, T, patch), pruneAccents(sc, T), partChanged());
    const setReg = (v) => {
      const seen = new Set();
      targets().forEach((x) => !seen.has(x.sec) && (seen.add(x.sec), putPart(x.sec, T, { register: v === 'low' ? undefined : v })));
      partChanged();
    };
    const extra = BG().isExtraId(T.musician);
    const picked = M.picker({
      group: SPB() === 16 ? S.wiz.motGroup : S.wiz.motGroupT || 'ternary', // hors 4/4 : les motifs de la mesure d'abord
      mark: M.groupOfStyle(S.styleId),
      cur,
      insp: extra ? null : insp,
      auto: extra && !o.mode ? cur : null, // basse ajoutée : le premier ★ de la scène, joué d'office
      stars: sceneStarsOf(sc, T),
      spb: SPB(),
      beat: BEAT(),
      keep: (id) => SPB() === 16 || BS().meterOK('bass', id),
      onGroup: (g) => (SPB() === 16 ? (S.wiz.motGroup = g) : (S.wiz.motGroupT = g), renderWiz()),
      fam: S.wiz.motFam,
      onFam: (f) => ((S.wiz.motFam = f), renderWiz()),
      onPick: pick,
      surprise: () => {
        const ids = [...document.querySelectorAll('#bwMotif .mot-card')].map((c) => c.dataset.id).filter((id) => id !== cur);
        if (ids.length) pick(ids[Math.floor(Math.random() * ids.length)]);
      },
      // « Avancé… » : écrire son motif (le motif joué s'il est à soi, sinon un nouveau qui part du motif joué)
      advanced: h('button', { type: 'button', class: 'btn btn-small mot-adv', id: 'bwBassAdv', title: 'Écrire son propre motif de basse', onclick: () => openBassAdvanced(sc, T, false) }, 'Avancé…'),
      addCard: h('button', { type: 'button', class: 'mot-card mot-new', id: 'bwBassNew', onclick: () => openBassAdvanced(sc, T, true) }, '＋ Nouveau motif…'),
    });
    return [
      partHead(sc, T, 'basse', false),
      rollBox(sc, T),
      autoCard(sc, T),
      accPanel(sc, T),
      h(
        'section',
        { class: 'bwp-card bw-card bwp-mot mot-pick', id: 'bwMotif' },
        h(
          'div',
          { class: 'bwp-ch' },
          h('b', {}, `Basse de « ${sc.name} »`),
          h('span', { class: 'mot-now' }, cur ? SS.bassMotifs.name(cur) : 'ne joue pas'),
          SS.helpTip('Cliquez un motif : il s’entend dans la scène et la basse le joue sur ses accords. Le menu Style part du style de la chanson à chaque scène ; le dé choisit un motif au hasard. Survolez une carte pour sa description.', 'Motif de basse'),
          h('span', { class: 'spacer' }),
          playBox(sc, T, '8')
        ),
        ...picked,
        h(
          'div',
          { class: 'bwp-row mot-foot' },
          motifScope(),
          partSeg('Hauteur', 'bwpRegister', REGISTERS, o.register || 'low', setReg),
          partSeg('Pédale', 'bwpPedal', [['none', 'Aucune'], ['tonic', 'Tonique'], ['fifth', 'Dominante']], o.pedal || 'none', (v) => set({ pedal: v === 'none' ? undefined : v })),
          partCheck('bwpApproach', 'Note d’approche', o.approach !== false && !o.pedal, (on) => set({ approach: on ? undefined : false }), !!o.pedal)
        )
      ),
    ];
  }

  /**
   * Fenêtre « Mon motif de basse » (js/bassedit.js) : écrire son motif, joué en direct dans la scène pendant l'écriture.
   * fresh : un nouveau motif (sinon le motif joué s'il est à soi). OK : le motif va dans S.wiz.myBass (il voyage avec la
   * chanson), dans la bibliothèque si « Garder » est coché, et aux scènes choisies au pied ; Annuler remet tout comme avant.
   */
  function openBassAdvanced(sc, T, fresh) {
    if (!SS.bassEdit || !SS.myBass) return;
    const MB = SS.myBass;
    const o = partOf(sc.sec, T) || {};
    const cur = mutedIn(sc.sec, T) ? null : o.mode || planMode(sc, T);
    const editing = !fresh && MB.isMine(cur) && MB.get(cur);
    const id = editing ? cur : MB.newId();
    const spb = SPB();
    const beat = BEAT();
    const saved = { parts: clone(S.wiz.parts), my: clone(S.wiz.myBass || {}), was: editing ? clone(MB.get(id)) : null, solo: [...S.wiz.solo], scope: S.wiz.motScope };
    const meter = MB.meterOf(spb, beat);
    let name = editing ? editing.name : `Mon motif ${MB.library().length + 1}`;
    const keepFor = (notes) => ({ id, name, meter, notes });
    const targets = (extra) => {
      const list = motifTargets(sc, T);
      if (extra && !list.some((x) => x.sec === extra.sec)) list.push(extra);
      return list;
    };
    let listenOn = sc.sec; // section de l'écoute (« Écouter sur ») : elle entend le motif même hors des scènes choisies
    // les scènes changent d'identifiant à chaque calcul de la chanson : on les désigne par leur section
    const sceneOfSec = (sec) => (wizSong().res || { scenes: [] }).scenes.find((x) => x.sec === sec);
    let timer = 0;
    // en direct : le motif est connu du moteur, joué par les scènes visées, et l'écoute repart (une fois le geste fini)
    const live = (notes) => {
      const m = keepFor(notes);
      MB.register([m]);
      S.wiz.parts = clone(saved.parts);
      targets(S.wiz.res.scenes.find((x) => x.sec === listenOn)).forEach((x) => {
        putOff(x.sec, T, false);
        putPart(x.sec, T, { mode: id });
      });
      S.wiz.sig = null;
      clearTimeout(timer);
      timer = setTimeout(() => L.mode && relisten(), 200);
    };
    const restore = () => {
      clearTimeout(timer);
      S.wiz.solo.clear();
      saved.solo.forEach((x) => S.wiz.solo.add(x));
      applyListenMutes();
    };
    const { res } = wizSong();
    const names = (x) => {
      const g = (x.grid && x.grid.chords) || [];
      return x.spans.map((sp) => {
        const c = g.find((y) => y.step === sp.step);
        let tok = sp.chord.tok;
        try {
          if (c) tok = HM().gridChord(x.key, c.degree, c.type, c.acc || 0, c.bass || 0).name;
        } catch (e) {
          /* nom du plan */
        }
        return { ...sp, chord: { ...sp.chord, tok } };
      });
    };
    const scenes = res.scenes.map((x) => ({ id: x.sec, name: x.name, spans: names(x), key: x.key, bars: x.bars }));
    const groups = SS.bassMotifs.GROUPS.filter((g) => g[0] !== 'ternary' || spb !== 16).map((g) => [g[1], g[2].filter((m) => SS.bassMotifs.fits(m, spb) && BS().MODES().bass.includes(m)).map((m) => [m, SS.bassMotifs.name(m)])]).filter((g) => g[1].length);
    const mine = BS().myBassIds().filter((m) => m !== id).map((m) => [m, MB.get(m).name]);
    stopListen();
    SS.bassEdit.open({
      name,
      notes: editing ? editing.notes : cur ? MB.fromMotif(cur, spb, beat) : [],
      spb,
      beat,
      shift: ({ mid: 12, high: 24 }[o.register] || 0) + (specEff().bassShift || 0),
      scenes,
      scene: sc.sec,
      from: [...(cur ? [['Motif joué', [[cur, SS.bassMotifs.name(cur)]]]] : []), ...(mine.length ? [['✎ Mes motifs', mine]] : []), ...groups],
      fromNotes: (m) => MB.fromMotif(m, spb, beat),
      scope: S.wiz.motScope || 'one',
      onScope: (v) => (S.wiz.motScope = v),
      keep: editing ? MB.inLibrary(id) : true,
      group: !(saved.solo.length === 1 && saved.solo[0] === T.col.id),
      setGroup: (on) => {
        S.wiz.solo.clear();
        if (!on) S.wiz.solo.add(T.col.id);
        else saved.solo.forEach((x) => x !== T.col.id && S.wiz.solo.add(x));
        applyListenMutes();
      },
      playing: () => L.mode === 'scene',
      play: (sec, keepOn) => {
        listenOn = sec;
        if (L.mode === 'scene' && L.sec === sec && !keepOn) return stopListen();
        live(SS.myBass.get(id) ? SS.myBass.get(id).notes : []);
        clearTimeout(timer);
        const x = sceneOfSec(sec);
        if (x) playScene(x.id);
      },
      pos: () => (L.mode === 'scene' ? { scene: L.sec, step: L.step } : null),
      audition: (midi, v) => {
        const proj = listenProject();
        const lt = proj && proj.tracks.find((t) => t.col === T.col.id);
        if (lt && !L.mode) Promise.resolve(SS.audio.preview(lt, midi, Math.max(0.12, (60 / (tempo() || 110)) * 0.45), { velocity: v })).catch(() => {});
      },
      onChange: (notes) => {
        name = (document.getElementById('bbeName') || {}).value || name;
        live(notes);
      },
      ok: (r) => {
        restore();
        const m = MB.clean({ id, name: r.name, meter, notes: r.notes });
        MB.register([m]);
        S.wiz.myBass = { ...(saved.my || {}), [id]: m };
        if (r.keep) MB.keep(m);
        else if (MB.inLibrary(id)) MB.forget(id);
        S.wiz.parts = clone(saved.parts);
        targets().forEach((x) => {
          putOff(x.sec, T, false);
          putPart(x.sec, T, { mode: id });
          pruneAccents(x, T);
        });
        S.wiz.motFam = 'mine';
        S.wiz.sig = null;
        partChanged('#bwBassAdv');
      },
      cancel: () => {
        restore();
        S.wiz.parts = saved.parts;
        S.wiz.motScope = saved.scope;
        if (saved.was) MB.register([saved.was]);
        else MB.unregister(id);
        S.wiz.sig = null;
        stopListen();
        renderWiz();
      },
    });
  }

  /* --- Guitare « Avancé » : l'arpégiateur Guitare d'Arp One (schéma, tablature, manche, jeu) sur le premier accord de la scène ---
   * g : réglages guitare (SS.GuitarArp.normalize) ; apply(patch) les enregistre. la fenêtre « Avancé… » (openGtDialog) le dessine. */
  function sceneChordNotes(sc) {
    const sec = specEff().sections[sc.sec];
    const tok = sec && sec.chords ? sec.chords.split('|')[0].trim().split(/\s+/)[0] : 'i';
    try {
      const [main, bass] = tok.split('/');
      const c = SS.bandSong.parseChord(main, sc.key);
      return { notes: SS.chordNotes(48 + c.rootPc, c.type), bass: bass ? SS.bandSong.parseChord(bass, sc.key).rootPc : undefined };
    } catch (e) {
      return { notes: [57, 60, 64] };
    }
  }
  /** Bouton « Avancé » : ouvre la fenêtre de l'arpégiateur Guitare d'Arp One (draw dessine son contenu). */
  const gtAdvBtn = (disabled, draw) =>
    h('button', { type: 'button', class: 'btn btn-small bwp-gtadv', id: 'bwGtAdv', disabled: disabled || null, 'aria-haspopup': 'dialog', title: 'L’arpégiateur Guitare d’Arp One : manche, capodastre, accordage, jeu, tablature', onclick: () => openGtDialog(draw) }, 'Avancé…');
  let gtRedraw = null;
  function openGtDialog(draw, brand = 'ARP ONE', title = 'Guitare') {
    let dlg = document.getElementById('bwGtDialog');
    if (dlg) dlg.remove();
    const body = h('div', { class: 'bwgt-body' });
    const done = () => {
      gtRedraw = null;
      dlg.close();
      dlg.remove();
    };
    dlg = h(
      'dialog',
      { id: 'bwGtDialog', class: 'sd-dialog bwgt-dlg' },
      h('div', { class: 'bwgt-dhead' }, h('span', { class: 'bwgt-brand' }, brand), h('b', {}, title), h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn', id: 'bwGtClose', onclick: done }, 'Fermer')),
      body
    );
    dlg.addEventListener('cancel', (e) => (e.preventDefault(), done()));
    document.body.append(dlg);
    gtRedraw = () => body.replaceChildren(draw());
    gtRedraw();
    dlg.showModal();
  }
  /** Après un réglage fait dans la fenêtre : l'étape se redessine (partChanged), puis la fenêtre. */
  const gtApplied = () => gtRedraw && gtRedraw();
  function guitarAdvanced(sc, g, apply, onMotif) {
    const GA = SS.GuitarArp;
    const tools = SS.arpPanel && SS.arpPanel.guitarTools;
    const ch = sceneChordNotes(sc);
    const pv = GA.preview({ guitar: g }, ch.notes, tempo() || 100, ch.bass);
    const sh = pv.shape;
    const m = pv.motif;
    const slider = (label, key, min, max, fmt, help) => {
      const val = key === 'spread' ? g.spread : Math.round(g[key] * 100);
      const out = h('span', {}, fmt(val));
      return h(
        'label',
        { class: 'bwgt-sl' },
        h('span', { class: 'bwgt-slh' }, h('b', {}, label), help ? SS.helpTip(help, label) : null, h('span', { class: 'spacer' }), out),
        h('input', { type: 'range', min, max, step: 1, value: val, id: 'bwGt-' + key, 'aria-label': label, oninput: (e) => (out.textContent = fmt(+e.target.value)), onchange: (e) => apply({ [key]: key === 'spread' ? +e.target.value : +e.target.value / 100 }, '#bwGt-' + key) })
      );
    };
    const pct = (v) => v + ' %';
    return h(
      'div',
      { class: 'bwgt', id: 'bwGtAdvanced' },
      h('div', { class: 'bwp-ch' }, h('b', {}, m.name), h('span', { class: 'bh-info' }, `sur ${sh.name} · premier accord de « ${sc.name} »`)),
      h(
        'div',
        { class: 'gt-main' },
        h('div', { class: 'gt-card gt-chord' }, h('div', { class: 'gt-chordname' }, sh.name), tools ? tools.diagram(sh) : null),
        h('div', { class: 'gt-card' }, tools ? tools.tab(pv) : null, h('div', { class: 'gt-legend' }, h('span', { class: 'thumb' }, 'pouce p'), h('span', { class: 'finger' }, 'doigts i m a'), h('span', { class: 'pick' }, 'médiator ↓ ↑'), h('span', { class: 'strum' }, 'grattage (× étouffé)')))
      ),
      h(
        'div',
        { class: 'bwgt-mods' },
        onMotif
          ? h(
              'div',
              { class: 'gt-card' },
              h('h3', {}, 'Motif guitare'),
              GA.HANDS.map((hd) => h('div', { class: 'gt-group' }, h('span', { class: 'dlg-label' }, hd.label), h('div', { class: 'gt-chips' }, GA.MOTIFS.filter((x) => x.hand === hd.id).map((x) => h('button', { type: 'button', class: 'gt-chip ' + hd.id + (x.id === g.motif ? ' on' : ''), 'data-m': x.id, title: x.desc, onclick: () => onMotif(x.id) }, x.name)))))
            )
          : null,
        h(
          'div',
          { class: 'gt-card' },
          h('h3', {}, 'Accord sur le manche'),
          g.tuning === 'standard' ? partSeg('Position', 'bwGtPos', GA.POSITIONS.map((x) => [x.id, x.label, x.hint]), g.pos, (v) => apply({ pos: v }, `#bwGtPos [data-v="${v}"]`)) : null,
          h('span', { class: 'dlg-label' }, 'Capodastre'),
          h('select', { id: 'bwGtCapo', 'aria-label': 'Capodastre', onchange: (e) => apply({ capo: +e.target.value, pos: 'open' }, '#bwGtCapo') }, GA.CAPOS.map((c) => h('option', { value: c, selected: g.capo === c || null }, c ? `Case ${c}` : 'Sans'))),
          h('span', { class: 'dlg-label' }, 'Accordage'),
          h('select', { id: 'bwGtTuning', 'aria-label': 'Accordage', onchange: (e) => apply({ tuning: e.target.value }, '#bwGtTuning') }, GA.TUNINGS.map((t) => h('option', { value: t.id, selected: g.tuning === t.id || null, title: t.hint }, `${t.label} (${t.hint.split(' :')[0]})`)))
        ),
        h(
          'div',
          { class: 'gt-card' },
          h('h3', {}, 'Jeu'),
          slider('Résonance', 'ring', 0, 100, pct, 'Une corde rejouée coupe sa note ; au changement d’accord, tout s’arrête.'),
          slider('Mélodie en avant', 'mel', 0, 100, pct, 'La note la plus aiguë du motif plus forte, les autres aigus plus légers.'),
          slider('Pouce accentué', 'thumb', 0, 100, pct, 'Les basses plus fortes que les doigts.'),
          slider('Main humaine', 'human', 0, 100, pct, 'Placement et force varient un peu ; les basses sur les temps ne bougent pas.'),
          m.hand === 'gratte' ? slider('Étalement du grattage', 'spread', 0, 40, (v) => v + ' ms', 'Temps entre deux cordes d’un même coup.') : null
        )
      )
    );
  }
  /** Réglages guitare d'une scène pour le type Accords (mode « g:<motif> ») : le motif du mode, le reste dans parts…gtr. */
  const GTR_KEYS = ['pos', 'capo', 'tuning', 'ring', 'mel', 'thumb', 'human', 'spread', 'pat'];
  function gtrEdit(sc, T, patch, focus) {
    const o = partOf(sc.sec, T) || {};
    const g = { ...SS.GuitarArp.normalize({ ...(o.gtr || {}) }), ...patch };
    const def = SS.GuitarArp.normalize({});
    const gtr = Object.fromEntries(GTR_KEYS.filter((k) => g[k] !== def[k]).map((k) => [k, g[k]]));
    putPart(sc.sec, T, { gtr: Object.keys(gtr).length ? gtr : undefined });
    partChanged(focus);
    gtApplied();
  }
  /* --- Guitare : les motifs du mode Guitare d'Arp One (doigts, médiator, grattage), une ligne par main, « Avancé… » en fenêtre --- */
  function guitarModes(sc, T) {
    const GA = SS.GuitarArp;
    const o = partOf(sc.sec, T) || {};
    const cur = o.mode || planMode(sc, T);
    const gmode = !mutedIn(sc.sec, T) && /^g:/.test(cur || '') ? cur.slice(2) : null;
    const draw = () => {
      const o2 = partOf(sc.sec, T) || {};
      const c2 = o2.mode || planMode(sc, T);
      const mo = /^g:/.test(c2 || '') ? c2.slice(2) : 'classA';
      return guitarAdvanced(sc, GA.normalize({ ...(o2.gtr || {}), on: true, motif: mo }), (p) => gtrEdit(sc, T, p), (id) => {
        putOff(sc.sec, T, false);
        putPart(sc.sec, T, { mode: 'g:' + id === planMode(sc, T) ? undefined : 'g:' + id });
        partChanged();
        gtApplied();
      });
    };
    return h(
      'div',
      { class: 'bwp-guitar' },
      ...GA.HANDS.map((hd) => {
        const list = GUITAR_MODES.filter(([id]) => (GA.MOTIFS.find((m) => 'g:' + m.id === id) || {}).hand === hd.id && gtrFits(id));
        return h('div', { class: 'bwp-grp' }, h('span', { class: 'bwp-glbl' }, hd.label.replace(/ \(.*/, '')), modeCards(sc, T, list, '#ff4d6d', null, true));
      }),
      h('div', { class: 'bwp-row' }, gtAdvBtn(!gmode, draw))
    );
  }
  function padSub(x, T) {
    const o = partOf(x.sec, T) || {};
    const m = o.mode || planMode(x, T);
    return mutedIn(x.sec, T) ? 'muette' : (m ? nameOf(padModes(T), m) : 'aucune') + (o.voicing === 'open' ? ' · ouvert' : '') + (o.mode ? '' : m && !typeChanged(T) ? ' · inspiration' : '');
  }
  /** Guitariste : jeu affiché, « guitare » (motifs g:) ou « plaques » (modes de nappe), d'après le mode de la scène. */
  const gtView = (sc, T) => (/^g:/.test((partOf(sc.sec, T) || {}).mode || planMode(sc, T) || '') ? 'guitare' : 'plaques');
  function gtViewSeg(sc, T) {
    return partSeg('Jeu', 'bwpGtView', [['guitare', 'Guitare', 'Arpèges aux doigts, médiator, grattage'], ['plaques', 'Accords plaqués', 'L’accord d’un bloc, tenu ou en rythme']], gtView(sc, T), (v) => {
      if (v === gtView(sc, T)) return;
      const insp = planMode(sc, T);
      const inspG = /^g:/.test(insp || '');
      putOff(sc.sec, T, false);
      // Guitare : le motif de l'inspiration s'il en est un, sinon l'arpège classique ; Accords plaqués : le mode de l'inspiration, sinon Tenue
      putPart(sc.sec, T, { mode: v === 'guitare' ? (inspG ? undefined : 'g:classA') : insp && !inspG ? undefined : 'sustain' });
      partChanged(`#bwpGtView [data-v="${v}"]`);
    });
  }
  function padBody(sc, T) {
    const o = partOf(sc.sec, T) || {};
    const gt = isGuitarist(T);
    return [
      partHead(sc, T, 'nappe', false),
      rollBox(sc, T),
      autoCard(sc, T, { fit: true }),
      // guitare : Jeu Guitare (ses motifs) | Accords plaqués (les motifs de nappe)
      gt ? h('section', { class: 'bwp-card bw-card' }, h('div', { class: 'bwp-ch' }, h('b', {}, `Guitare de « ${sc.name} »`), h('span', { class: 'spacer' }), gtViewSeg(sc, T), gtView(sc, T) === 'guitare' ? playBox(sc, T, 'sustain') : null), gtView(sc, T) === 'guitare' ? guitarModes(sc, T) : null) : null,
      gt && gtView(sc, T) === 'guitare' ? null : padMotifCard(sc, T, o),
    ];
  }
  /**
   * Nappe : la carte Motif commune (SS.bassMotifs.picker avec la bibliothèque SS.padMotifs) : menu Style (celui du
   * style de la chanson présélectionnée), familles Tenues | Rythmées | En mouvement, cartes ; puis Scènes et Voicing.
   */
  function padMotifCard(sc, T, o) {
    const P = SS.padMotifs;
    const insp = planMode(sc, T);
    const muted = mutedIn(sc.sec, T);
    const m = muted ? null : o.mode || insp;
    const cur = m && !/^g:/.test(m) ? m : null;
    if (!S.wiz.padGroup) S.wiz.padGroup = P.groupOfStyle(S.styleId);
    const targets = () => motifTargets(sc, T);
    const pick = (id) => {
      targets().forEach((x) => (putOff(x.sec, T, false), putPart(x.sec, T, { mode: id === planMode(x, T) ? undefined : id })));
      partChanged(`.bwp-mot .mot-card[data-id="${id}"]`);
    };
    const setVoicing = (v) => {
      targets().forEach((x) => putPart(x.sec, T, { voicing: v === 'close' ? undefined : v }));
      partChanged();
    };
    const extra = BG().isExtraId(T.musician) && T.kind === 'chords';
    const picked = SS.bassMotifs.picker({
      lib: P,
      group: SPB() === 16 ? S.wiz.padGroup : S.wiz.padGroupT || 'ternary', // hors 4/4 : les motifs de la mesure d'abord
      mark: P.groupOfStyle(S.styleId),
      cur,
      insp: extra ? null : insp,
      auto: extra && !o.mode ? cur : null, // nappe ajoutée : le premier ★ de la scène, joué d'office
      stars: sceneStarsOf(sc, { kind: 'chords' }),
      spb: SPB(),
      keep: (id) => BS().meterOK('chords', id),
      onGroup: (g) => (SPB() === 16 ? (S.wiz.padGroup = g) : (S.wiz.padGroupT = g), renderWiz()),
      fam: S.wiz.padFam,
      onFam: (f) => ((S.wiz.padFam = f), renderWiz()),
      onPick: pick,
      surprise: () => {
        const ids = [...document.querySelectorAll('#bwPadMotif .mot-card')].map((c) => c.dataset.id).filter((id) => id !== cur);
        if (ids.length) pick(ids[Math.floor(Math.random() * ids.length)]);
      },
    });
    return h(
      'section',
      { class: 'bwp-card bw-card bwp-mot mot-pick mot-pad', id: 'bwPadMotif' },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, `${isGuitarist(T) ? 'Guitare' : 'Nappe'} de « ${sc.name} »`),
        h('span', { class: 'mot-now' }, cur ? P.name(cur) : m ? nameOf(padModes(T), m) : 'ne joue pas'),
        SS.helpTip('Cliquez un motif : il s’entend dans la scène et la nappe le joue sur ses accords, avec le son de la piste. Le menu Style part du style de la chanson à chaque scène ; le dé choisit un motif au hasard. Survolez une carte pour sa description. Dans le dessin, chaque trait est une note de l’accord (grave en bas) ; la ligne claire montre le volume ou le filtre qui bouge.', 'Motif de nappe'),
        h('span', { class: 'spacer' }),
        playBox(sc, T, 'sustain')
      ),
      ...picked,
      h(
        'div',
        { class: 'bwp-row mot-foot' },
        motifScope(),
        partSeg('Voicing', 'bwpVoicing', [['close', 'Serré', 'Accord au plus proche du précédent'], ['open', 'Ouvert', 'La note grave descend d’une octave']], o.voicing || 'close', setVoicing)
      )
    );
  }

  /* --- Guitariste (type « guitar », js/guitarist.js) : Jeu Arpèges | Accords, puces de style, cartes par famille,
   * potentiomètres de la main droite, « Avancé… » = la fenêtre Guitare d'Arp One. Le jeu de la scène est un mode
   * « g:<motif> » (moteur de guitare) ou un accord plaqué (strum, pluck…) ; les réglages guitare vont dans parts…gtr. */
  const GT = () => SS.guitarist;
  const gtFits = (id) => (/^g:/.test(id) ? gtrFits(id) : BS().meterOK('chords', id));
  const gtName = (id) => (/^g:/.test(id || '') ? nameOf(GUITAR_MODES, id) : /^r:/.test(id || '') && SS.GuitarRiffs ? (SS.GuitarRiffs.byId(id.slice(2)) || { name: id }).name : SS.padMotifs ? SS.padMotifs.name(id) : id);
  /** Réglages faits dans la fenêtre Avancé (manche) : la pastille ✎ les signale. */
  const gtAdvSet = (o) => !!(o && ((o.gtr && ['pos', 'capo', 'tuning', 'pat'].some((k) => o.gtr[k] !== undefined)) || (o.riff && ['pat', 'fixed', 'oct'].some((k) => o.riff[k] !== undefined))));
  function gtrSub(x, T) {
    if (mutedIn(x.sec, T)) return 'muette';
    const o = partOf(x.sec, T) || {};
    const m = o.mode || planMode(x, T);
    return (m ? gtName(m) : 'aucune') + (gtAdvSet(o) ? ' ✎' : '') + (o.mode || !m || typeChanged(T) || BG().isExtraId(T.musician) ? '' : ' · inspiration');
  }
  /** Potentiomètre rotatif (rendu d'Arp One) : glisser, molette, flèches ; commit(v) au lâcher. */
  function dialKnob({ id, label, value, text, help, commit }) {
    let v = value;
    const num = h('b', {}, String(v));
    const ring = h('div', { class: 'arp-knob-ring' }, h('div', { class: 'arp-knob-cap' }, num));
    const now = h('span', { class: 'arp-knob-now' }, text(v));
    const dial = h('div', { class: 'arp-knob-dial', id, role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(v), 'aria-valuetext': now.textContent }, ring);
    const live = (x) => {
      v = Math.max(0, Math.min(100, Math.round(x)));
      ring.style.setProperty('--p', v + '%');
      num.textContent = String(v);
      now.textContent = text(v);
      dial.setAttribute('aria-valuenow', String(v));
      dial.setAttribute('aria-valuetext', now.textContent);
    };
    let drag = null;
    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dial.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, v, moved: false };
    });
    dial.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.moved = true;
      live(drag.v + (drag.y - e.clientY) * 0.6);
    });
    const end = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) commit(v);
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointercancel', end);
    let wt = 0;
    dial.addEventListener('wheel', (e) => {
      e.preventDefault();
      live(v + (e.deltaY < 0 ? 2 : -2));
      clearTimeout(wt);
      wt = setTimeout(() => commit(v), 350);
    }, { passive: false });
    dial.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20 }[e.key];
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : d != null ? v + d : null;
      if (to == null) return;
      e.preventDefault();
      live(to);
      commit(v);
    });
    live(v);
    return h('div', { class: 'arp-knob bwa-knob', 'data-k': id }, dial, h('b', { class: 'arp-knob-name' }, label, help ? SS.helpTip(help, label) : null), now);
  }
  /* --- Riffs du Guitariste (js/guitar-riffs.js) : réglages de la scène dans parts…riff --- */
  const RF = () => SS.GuitarRiffs;
  const RIFF_KEYS = ['mute', 'swing', 'energy', 'human', 'fixed', 'oct', 'pat'];
  function riffEdit(sc, T, patch, focus) {
    const o = partOf(sc.sec, T) || {};
    const r = { ...RF().normalize(o.riff), ...patch };
    const def = RF().DEFAULTS;
    const riff = Object.fromEntries(RIFF_KEYS.filter((k) => r[k] !== undefined && r[k] !== def[k]).map((k) => [k, r[k]]));
    putPart(sc.sec, T, { riff: Object.keys(riff).length ? riff : undefined });
    partChanged(focus);
    gtApplied();
  }
  /** Dessin d'un riff (une mesure) : fondamentale en bas, tierces à sixtes au milieu, septième et octave en haut. */
  const riffDraw = (steps) =>
    steps.flatMap((t, i) => {
      const p = RF().parts(t);
      if (!p.length) return [];
      const lv = p.includes('8') || p.includes('b7') ? 2 : p.some((d) => d !== 'R' && d !== 'x') ? 1 : 0;
      let n = 1;
      while (n < 4 && i + n < 16 && (!steps[i + n] || steps[i + n] === '.')) n++;
      return [[i, p[0] === 'x' || t.endsWith('_') ? 0.6 : n * 0.9, lv]];
    });
  /** Grille pas à pas : lignes [clé, nom], n pas ; on(clé, pas) → 'on' | 'soft' | null ; clic, clic droit. */
  function stepGrid(id, rows, n, on, click, ctx) {
    return h(
      'div',
      { class: 'bwg-ed', id, style: `grid-template-columns: 110px repeat(${n}, minmax(0, 1fr))` },
      ...rows.flatMap(([k, label]) => [
        h('span', { class: 'bwg-edl' }, label),
        ...Array.from({ length: n }, (_, i) => {
          const st = on(k, i);
          return h('button', {
            type: 'button', class: 'bwg-cell' + (i % (n % 3 === 0 ? 3 : 4) === 0 ? ' beat' : '') + (st ? ' ' + st : ''), 'data-k': k, 'data-s': i, 'aria-pressed': String(!!st), 'aria-label': `${label}, pas ${i + 1}`,
            onclick: () => click(k, i),
            oncontextmenu: ctx ? (e) => (e.preventDefault(), ctx(k, i)) : null,
          }, st && k === 'coup' ? st.split(' ')[1] : '');
        }),
      ])
    );
  }
  /** Éditeur pas à pas d'un motif de guitare (cordes ou coups), écrit dans parts…gtr.pat. */
  function gtMotifEditor(sc, T, g) {
    const GA = SS.GuitarArp;
    const m = GA.MOTIFS.find((x) => x.id === g.motif);
    const steps = (g.pat || m.pat).split(' ');
    const write = (st, focus) => gtrEdit(sc, T, { pat: st.join(' ') }, focus);
    let grid;
    if (m.hand === 'gratte') {
      const CYC = ['.', 'D', 'U', 'd', 'u', 'x', 'P', 'c'];
      grid = stepGrid('bwgEd', [['coup', 'Coups']], steps.length,
        (k, i) => (steps[i] === '.' ? null : ('du'.includes(steps[i]) ? 'soft ' : 'on ') + (GA.STROKES[steps[i]] || {}).label),
        (k, i) => { const st = steps.slice(); st[i] = CYC[(CYC.indexOf(st[i]) + 1) % CYC.length]; write(st, `#bwgEd [data-s="${i}"]`); },
        (k, i) => { const st = steps.slice(); st[i] = '.'; write(st); });
    } else {
      const ROWS = [['1', 'mi aigu (a)'], ['2', 'si (m)'], ['3', 'sol (i)'], ['4', 'ré'], ['A', 'basse alt. (p)'], ['B', 'basse (p)']];
      const has = (i) => (steps[i] === '.' ? [] : steps[i].split('+'));
      grid = stepGrid('bwgEd', ROWS, steps.length, (k, i) => (has(i).includes(k) ? (k === 'A' || k === 'B' ? 'on bass' : 'on') : null), (k, i) => {
        const a = has(i);
        const b = a.includes(k) ? a.filter((x) => x !== k) : [...a, k];
        const st = steps.slice();
        st[i] = b.length ? b.join('+') : '.';
        write(st, `#bwgEd [data-k="${k}"][data-s="${i}"]`);
      });
    }
    return h(
      'div',
      { class: 'gt-card bwg-edcard' },
      h('div', { class: 'bwp-ch' }, h('h3', {}, m.hand === 'gratte' ? 'Coups pas à pas' : 'Cordes pas à pas'), SS.helpTip(m.hand === 'gratte' ? 'Clic : coup suivant (↓ ↑, plus léger, × étouffé, P palm mute, ✂ coup court) ; clic droit : silence.' : 'Clic : la corde joue (ou se tait) sur ce pas. Basse et basse alternée suivent la forme de l’accord.', 'Éditeur'), h('span', { class: 'spacer' }), g.pat ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwgEdReset', onclick: () => gtrEdit(sc, T, { pat: undefined }) }, '↺ Motif d’origine') : null),
      grid
    );
  }
  /** Fenêtre Avancé d'un riff : éditeur des degrés, riffs, notes du riff. */
  function riffAdvanced(sc, T) {
    const o = partOf(sc.sec, T) || {};
    const mode = o.mode || planMode(sc, T);
    const id = /^r:/.test(mode || '') ? mode.slice(2) : 'power';
    const r = RF().normalize(o.riff);
    const steps = RF().stepsOf(id, r).slice();
    const write = (st, focus) => riffEdit(sc, T, { pat: st.join(' ') }, focus);
    const rows = [...RF().DEGREES, ['x', 'note morte ×']];
    const grid = stepGrid('bwgRiffEd', rows, 16, (k, i) => {
      const p = RF().parts(steps[i]);
      return p.includes(k) ? (steps[i].endsWith('_') ? 'soft' : 'on') : null;
    }, (k, i) => {
      const t = steps[i];
      let p = RF().parts(t).filter((x) => x !== 'x');
      const was = RF().parts(t).includes(k);
      if (k === 'x') p = was ? [] : ['x'];
      else if (was) p = p.filter((x) => x !== k);
      else p = p.length === 1 && ((p[0] === 'R' && ['5', '6', '8'].includes(k)) || (k === 'R' && ['5', '6', '8'].includes(p[0]))) ? ['R', p[0] === 'R' ? k : p[0]] : [k];
      steps[i] = p.length ? p.join('') + (t.endsWith('_') && p[0] !== 'x' ? '_' : '') : '.';
      write(steps, `#bwgRiffEd [data-k="${k}"][data-s="${i}"]`);
    }, (k, i) => {
      const t = steps[i];
      if (!t || t === '.' || t === 'x') return;
      steps[i] = t.endsWith('_') ? t.slice(0, -1) : t + '_';
      write(steps);
    });
    const rf = RF().byId(id);
    return h(
      'div',
      { class: 'bwgt', id: 'bwRiffAdvanced' },
      h('div', { class: 'bwp-ch' }, h('b', {}, (r.pat ? '✎ ' : '') + rf.name), h('span', { class: 'bh-info' }, `« ${sc.name} » · ${r.fixed ? 'notes fixes, sur le premier accord' : 'suit les accords'}`), h('span', { class: 'spacer' }), r.pat ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwgEdReset', onclick: () => riffEdit(sc, T, { pat: undefined }) }, '↺ Riff d’origine') : null),
      h('div', { class: 'gt-card bwg-edcard' }, h('div', { class: 'bwp-ch' }, h('h3', {}, 'Notes du riff, pas à pas'), SS.helpTip('Chaque ligne est un degré de l’accord : le riff suit les accords de la scène. Clic : la note joue ; R + 5 (ou 6, 8) = power chord. Clic droit : palm mute sur ce pas (case pâle).', 'Éditeur de riff')), grid),
      h(
        'div',
        { class: 'bwgt-mods' },
        h('div', { class: 'gt-card' }, h('h3', {}, 'Riff'), RF().FAMILIES.map(([f, label]) => h('div', { class: 'gt-group' }, h('span', { class: 'dlg-label' }, label), h('div', { class: 'gt-chips' }, RF().RIFFS.filter((x) => x.fam === f).map((x) => h('button', { type: 'button', class: 'gt-chip gratte' + (x.id === id && !r.pat ? ' on' : ''), 'data-m': x.id, title: x.desc, onclick: () => gtSetMode(sc, T, 'r:' + x.id) }, x.name)))))),
        h(
          'div',
          { class: 'gt-card' },
          h('h3', {}, 'Notes du riff'),
          partSeg('Sur les accords', 'bwgRiffFixed', [['follow', 'Suivent les accords', 'Le riff se transpose sur chaque accord'], ['fixed', 'Fixes 🔒', 'Les mêmes notes sur toute la scène (celles du premier accord)']], r.fixed ? 'fixed' : 'follow', (v) => riffEdit(sc, T, { fixed: v === 'fixed' }, `#bwgRiffFixed [data-v="${v}"]`)),
          partSeg('Hauteur', 'bwgRiffOct', [['0', 'Grave', 'Fondamentale entre Mi 2 et Ré♯ 3'], ['12', 'Octave au-dessus', 'Une octave plus haut']], String(r.oct), (v) => riffEdit(sc, T, { oct: +v }, `#bwgRiffOct [data-v="${v}"]`))
        )
      )
    );
  }
  /** Change le jeu de la scène : un autre motif oublie le motif réécrit (pat) de l'ancien. */
  function gtSetMode(sc, T, id, focus, scenes = [sc]) {
    scenes.forEach((x) => {
      const o = partOf(x.sec, T) || {};
      const insp = planMode(x, T);
      putOff(x.sec, T, false);
      const patch = { mode: id === insp ? undefined : id };
      if (o.gtr && o.gtr.pat && id !== (o.mode || insp)) {
        const { pat, ...rest } = o.gtr;
        patch.gtr = Object.keys(rest).length ? rest : undefined;
      }
      if (o.riff && o.riff.pat && id !== (o.mode || insp)) {
        const { pat, ...rest } = o.riff;
        patch.riff = Object.keys(rest).length ? rest : undefined;
      }
      putPart(x.sec, T, patch);
    });
    partChanged(focus);
    gtApplied();
  }
  /**
   * Carte Motif commune du Guitariste et du Clavier (js/motifpicker.js) : styles communs et puces propres (L.CHIPS), familles
   * du jeu (« ★ Pour cette scène » en tête quand la scène en a), cartes. L : SS.guitarist ou SS.keyboardist ; k : 'gt' ou
   * 'kb' (S.wiz.gtStyle / gtFam…). jeuStyle donne la puce de style affichée, jeuPicker rend [styles, familles, cartes].
   */
  function jeuStyle(L, k, all) {
    const MP = SS.motifPicker;
    let st = S.wiz[k + 'Style'];
    if (st !== undefined && st !== 'all' && !MP.STYLE_IDS.includes(st) && !L.CHIPS.some((c) => c[0] === st)) st = L.TAG_STYLE[st] || (MP.STYLE_IDS.includes(st) ? st : 'all'); // ancienne puce (Rock, Ballade…)
    if (st === undefined) st = MP.styleOfSong(S.styleId);
    return st !== 'all' && !all.some((id) => L.inStyle(id, st)) ? 'all' : st;
  }
  function jeuPicker(sc, T, { L, k, jeu, all, style, cur, muted, stars = [], name, desc, svg, onPick, surprise }) {
    const MP = SS.motifPicker;
    const o = partOf(sc.sec, T) || {};
    const own = typeChanged(T) || BG().isExtraId(T.musician);
    const ids = all.filter((id) => id === cur || L.inStyle(id, style));
    let fam = S.wiz[k + 'Fam'];
    if (fam && fam !== 'star' && fam !== 'all' && !L.FAMILIES[jeu].some((f) => f[0] === fam)) fam = undefined; // famille d'un autre jeu
    const [fm, cards] = MP.render({
      styles: [...MP.STYLES, ...L.CHIPS],
      styleId: k === 'gt' ? 'bwgStyle' : 'bwkStyle',
      group: style,
      mark: MP.styleOfSong(S.styleId),
      onGroup: (v) => ((S.wiz[k + 'Style'] = v), renderWiz()),
      count: (v) => all.filter((id) => L.inStyle(id, v)).length,
      fams: L.FAMILIES[jeu],
      fam,
      onFam: (f) => ((S.wiz[k + 'Fam'] = f), renderWiz()),
      familyOf: L.familyOf,
      stars: stars.filter((id) => ids.includes(id)),
      ids,
      cur: muted ? null : cur,
      insp: own ? null : planMode(sc, T),
      auto: own && !o.mode ? cur : null,
      name,
      desc,
      svg,
      onPick,
      label: 'Motifs',
      surprise,
      help: SS.helpTip('Le menu Style montre les motifs qui sonnent juste dans un style ; il part du style de la chanson à chaque scène. ★ : conseillé pour ce type de scène (intro, couplet, refrain…). Le dé choisit un motif au hasard. Survolez une carte pour sa description.', 'Style'),
    });
    fm.id = k === 'gt' ? 'bwgFam' : 'bwkFam';
    const sb = fm.querySelector('.mot-surprise');
    if (sb) (sb.id = k === 'gt' ? 'bwgSurprise' : 'bwkSurprise'), (sb.title = 'Surprends-moi : un motif du style au hasard, et des réglages de jeu au hasard');
    return [fm, cards];
  }
  function guitarBody(sc, T) {
    const G = GT();
    const GA = SS.GuitarArp;
    const o = partOf(sc.sec, T) || {};
    const insp = planMode(sc, T);
    const muted = mutedIn(sc.sec, T);
    const cur = o.mode || insp;
    const jeu = cur ? G.jeuOf(cur) : S.wiz.gtJeu || 'acc';
    const isG = /^g:/.test(cur || '') && !muted;
    const isR = /^r:/.test(cur || '') && !muted;
    const setMode = (id, focus) => gtSetMode(sc, T, id, focus);
    const pickJeu = (v) => {
      if (v === jeu) return;
      S.wiz.gtJeu = v;
      const id = G.firstOf(v, style, gtFits);
      if (id) setMode(id, `#bwgJeu [data-v="${v}"]`);
      else renderWiz();
    };
    const draw = () => {
      const o2 = partOf(sc.sec, T) || {};
      const c2 = o2.mode || planMode(sc, T);
      if (/^r:/.test(c2 || '')) return riffAdvanced(sc, T);
      const mo = /^g:/.test(c2 || '') ? c2.slice(2) : 'classA';
      const g2 = GA.normalize({ ...(o2.gtr || {}), on: true, motif: mo });
      return h('div', {}, guitarAdvanced(sc, g2, (p) => gtrEdit(sc, T, p), (id) => setMode('g:' + id)), gtMotifEditor(sc, T, g2));
    };
    const openAdv = () => (isR ? openGtDialog(draw, 'RIFF', 'Guitare · Riff') : openGtDialog(draw));
    const gtPic = (id) => {
      const gm = GUITAR_MODES.find((x) => x[0] === id);
      const rf = /^r:/.test(id) ? RF().byId(id.slice(2)) : null;
      return gm ? rhythmSvg(gm[3]) : rf ? rhythmSvg(riffDraw(rf.steps)) : SS.padMotifs ? SS.padMotifs.svg(id) : '';
    };
    const gtDesc = (id) => {
      const gm = GUITAR_MODES.find((x) => x[0] === id);
      const rf = /^r:/.test(id) ? RF().byId(id.slice(2)) : null;
      return gm ? gm[2] : rf ? rf.desc : SS.padMotifs ? SS.padMotifs.desc(id) : '';
    };
    const allIds = [...G.modesOf(jeu).filter(gtFits), ...(cur && !G.modesOf(jeu).includes(cur) && G.jeuOf(cur) === jeu ? [cur] : [])];
    const store = G.knobStore(jeu);
    const kv = store === 'riff' ? RF().normalize(o.riff) : GA.normalize({ ...(o.gtr || {}) });
    const knobEdit = (patch, focus) => (store === 'riff' ? riffEdit(sc, T, patch, focus) : gtrEdit(sc, T, patch, focus));
    const surprise = () => {
      const id = G.surprise(jeu, style, cur, Math.random(), gtFits);
      if (!id) return;
      gtSetMode(sc, T, id, null, motifTargets(sc, T));
      if (/^[gr]:/.test(id)) knobEdit(Object.assign({}, ...G.KNOBS[jeu].map(([k]) => G.knobPatch(k, 20 + Math.round(Math.random() * 60)))), '#bwgSurprise');
    };
    const adv = gtAdvSet(o);
    const style = jeuStyle(G, 'gt', allIds);
    const picked = jeuPicker(sc, T, {
      L: G, k: 'gt', jeu, all: allIds, style, cur, muted, stars: sceneStarsOf(sc, T, jeu),
      name: (id) => (id === cur && !muted && ((isG && o.gtr && o.gtr.pat) || (isR && o.riff && o.riff.pat)) ? '✎ ' : '') + gtName(id),
      desc: (id) => gtDesc(id) + ' · ' + G.stylesOf(id).map((s) => (G.STYLES.find((x) => x[0] === s) || [, s])[1]).join(', '),
      svg: gtPic,
      onPick: (id) => gtSetMode(sc, T, id, `#bwGuitarist .mot-card[data-id="${id}"]`, motifTargets(sc, T)),
      surprise,
    });
    return [
      partHead(sc, T, 'guitare', true),
      rollBox(sc, T),
      autoCard(sc, T, { fit: true }),
      h(
        'section',
        { class: 'bwp-card bw-card bwg bwp-mot mot-pick', id: 'bwGuitarist', 'data-jeu': jeu },
        h(
          'div',
          { class: 'bwp-ch' },
          h('b', {}, `Guitare de « ${sc.name} »`),
          partSeg('Jeu', 'bwgJeu', G.JEUX.filter(([v]) => v !== 'riff' || G.modesOf('riff').some(gtFits)), jeu, pickJeu),
          SS.helpTip('Arpèges : les cordes une à une, aux doigts ou au médiator. Accords : l’accord en entier, gratté, étouffé ou plaqué. Riffs : des notes écrites en degrés, qui suivent les accords (en 4/4). Le son de la guitare se choisit à l’étape Instruments ; « Avancé… » ouvre l’éditeur pas à pas, le manche et les réglages fins.', 'Jeu du guitariste'),
          h('span', { class: 'spacer' }),
          adv ? h('button', { type: 'button', class: 'bwa-advchip', id: 'bwgAdvChip', title: 'Réglages faits dans la fenêtre Avancé : clic pour la rouvrir', onclick: openAdv }, '✎ Réglages avancés') : null,
          h('button', { type: 'button', class: 'btn btn-small bwp-gtadv', id: 'bwGtAdv', disabled: isG || isR ? null : true, 'aria-haspopup': 'dialog', title: 'Éditeur pas à pas, manche, capodastre, accordage, tablature', onclick: openAdv }, 'Avancé…'),
          playBox(sc, T, SS.bandSong.DEFAULT_MODE.guitar)
        ),
        ...picked,
        isG || isR
          ? h(
              'div',
              { class: 'arp-knobs bwg-knobs' },
              ...G.KNOBS[jeu].map(([k, label, help, text]) => dialKnob({ id: 'bwgK-' + k, label, help, value: G.knobValue(kv, k), text, commit: (v) => knobEdit(G.knobPatch(k, v), '#bwgK-' + k) }))
            )
          : null,
        h('div', { class: 'bwp-row mot-foot' }, motifScope())
      ),
    ];
  }

  /* --- Clavier (type « keys », js/keyboardist.js) : Jeu Accords | Arpèges, puces de style, cartes par famille, main gauche,
   * quatre potentiomètres (maquette validée le 2026-11-24). Le jeu de la scène est un motif « k:<id> » du Clavier ou un mode
   * du moteur de nappe (block4, montuno23, ballad… : ceux des pianistes des inspirations) ; ses réglages vont dans parts…keys
   * et s'appliquent à tous les modes. Le son se choisit à l'étape Instruments. */
  const KB = () => SS.keyboardist;
  const kbFits = (id) => BS().meterOK('keys', id);
  function keysSub(x, T) {
    if (mutedIn(x.sec, T)) return 'muette';
    const o = partOf(x.sec, T) || {};
    const m = o.mode || planMode(x, T);
    return (m ? KB().name(m) : 'aucune') + (KB().touched(o.keys) ? ' ✎' : '') + (o.mode || !m || typeChanged(T) || BG().isExtraId(T.musician) ? '' : ' · inspiration');
  }
  /** Réglages du Clavier dans la scène (parts…keys) : seules les valeurs différentes du départ sont gardées. */
  function keysEdit(sc, T, patch, focus) {
    const o = partOf(sc.sec, T) || {};
    const k = { ...KB().normalize(o.keys), ...patch };
    const keep = Object.fromEntries(Object.keys(KB().DEF).filter((key) => k[key] !== KB().DEF[key]).map((key) => [key, k[key]]));
    putPart(sc.sec, T, { keys: Object.keys(keep).length ? keep : undefined });
    partChanged(focus);
    gtApplied();
  }
  /** Change le jeu de la scène : un autre motif oublie le motif réécrit (keys.pat) et l'arpège Arp One de l'ancien. */
  function keysSetMode(sc, T, id, focus, scenes = [sc]) {
    scenes.forEach((x) => {
      const o = partOf(x.sec, T) || {};
      putOff(x.sec, T, false);
      const patch = { mode: id === planMode(x, T) ? undefined : id };
      if (id !== (o.mode || planMode(x, T))) {
        if (o.keys && o.keys.pat) {
          const { pat, ...rest } = o.keys;
          patch.keys = Object.keys(rest).length ? rest : undefined;
        }
        if (o.one) (patch.one = undefined), (patch.adv = undefined);
      }
      putPart(x.sec, T, patch);
    });
    partChanged(focus);
    gtApplied();
  }
  /* --- Clavier « Avancé… » : éditeur pas à pas des deux mains, clavier, voicing, couleurs, jeu ; l'arpégiateur ouvre Arp One --- */
  const KB_ROWS = {
    acc: [
      [['C', 'Accord tenu'], ['c', 'Accord court'], ['k', 'Accord doux'], ['T', 'Note haute'], ['M', 'Octaves']],
      [['O', 'Octave'], ['F', 'Quinte'], ['B', 'Basse']],
    ],
    arp: [
      [['15', '15 · 2 octaves'], ['12', '12 · quinte +8'], ['10', '10 · tierce +8'], ['8', '8 · octave'], ['7', '7 · septième'], ['5', '5 · quinte'], ['3', '3 · tierce'], ['1', '1 · fondamentale']],
      [['L8', 'Octave'], ['L5', 'Quinte'], ['L1', 'Basse']],
    ],
  };
  const kbRowHit = (r, it) => (r === 'C' ? it === 'C' || it === 'C9' : r === 'B' ? it === 'B' || it === 'b' : r === 'M' ? /^M\d+$/.test(it) : it === r);
  /** Motif d'arpégiateur (famille Arpégiateur, ou arpège de synthé venu d'une inspiration) : « Avancé… » ouvre Arp One. */
  const kbArpOne = (mode) => !!mode && !/^kf:/.test(mode) && (KB().familyOf(mode) === 'arpeg' || !!ARP_START[mode]) && BS().meter().sig === '4/4';
  /** Pas du motif affiché dans l'éditeur : le motif réécrit, le motif « k: », sinon les jetons approchés du mode du moteur. */
  function keysSteps(mode, ks) {
    return KB().startSteps(mode, ks.pat);
  }
  let kbChord = null; // accord affiché sur le clavier de la fenêtre (nom)
  function keysAdvanced(sc, T) {
    const K = KB();
    const o = partOf(sc.sec, T) || {};
    const mode = o.mode || planMode(sc, T);
    const jeu = K.jeuOf(mode);
    const ks = K.normalize(o.keys);
    const steps = keysSteps(mode, ks);
    const set = (patch, focus) => keysEdit(sc, T, patch, focus);
    const write = (st, focus) => set({ pat: K.patText(st) }, focus);
    const cell = (r, i) => {
      const its = steps[i] ? steps[i].split('+') : [];
      const hit = its.find((x) => kbRowHit(r, x));
      return hit ? (hit === 'b' || hit === 'k' ? 'soft' : 'on') + (/^(O|F|B|b|L\d)$/.test(r) ? ' bass' : '') + (r === 'M' ? ' m' + hit.slice(1) : '') : null;
    };
    const click = (r, i) => {
      const st = steps.slice();
      let its = st[i] ? st[i].split('+') : [];
      const hit = its.find((x) => kbRowHit(r, x));
      if (r === 'M') {
        const ORD = ['M1', 'M3', 'M5', 'M8'];
        const n = ORD.indexOf(hit);
        its = its.filter((x) => !kbRowHit('M', x));
        if (n < ORD.length - 1) its.push(ORD[n + 1]);
      } else if (hit) its = its.filter((x) => x !== hit);
      else {
        if (['C', 'c', 'k'].includes(r)) its = its.filter((x) => !/^(C|C9|c|k)$/.test(x));
        if (['B', 'O', 'F'].includes(r)) its = its.filter((x) => !/^(B|b|O|F)$/.test(x));
        its.push(r);
      }
      st[i] = its.join('+');
      write(st, `.bwk-ed [data-k="${r}"][data-s="${i}"]`);
    };
    // clic droit : la note courte (basse brève, accord doux)
    const ctx = (r, i) => {
      if (!['B', 'C'].includes(r)) return;
      const st = steps.slice();
      const its = st[i] ? st[i].split('+') : [];
      const soft = r === 'B' ? 'b' : 'k';
      const rest = its.filter((x) => !kbRowHit(r, x) && x !== soft && !(r === 'C' && /^(c|k)$/.test(x)));
      st[i] = [...rest, its.includes(soft) ? r : soft].join('+');
      write(st);
    };
    const [rhRows, lhRows] = KB_ROWS[jeu];
    // clavier : les notes jouées sur un accord de la scène (main gauche, main droite)
    const spans = sceneSpans(sc);
    const names = [...new Set(spans.map((x) => x.info.name))];
    if (!names.includes(kbChord)) kbChord = names[0] || null;
    const sp = spans.find((x) => x.info.name === kbChord);
    const evs = ((sc.data[T.col.id] || {}).events || []).filter((e) => sp && e.step >= sp.step && e.step < sp.step + Math.min(sp.len, SPB()));
    const lit = new Map();
    evs.forEach((e) => e.notes.forEach((n) => lit.set(n, n < 55 ? 'lh' : 'rh')));
    const NS = 'http://www.w3.org/2000/svg';
    const el = (name, attrs, parent) => {
      const n = document.createElementNS(NS, name);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (parent) parent.append(n);
      return n;
    };
    const kb = el('svg', { viewBox: '0 0 980 74', preserveAspectRatio: 'none', class: 'bwk-kb', id: 'bwkKb', 'aria-hidden': 'true' });
    const whites = [];
    for (let m = 28; m <= 100; m++) if (!BLACK_PC.includes(m % 12)) whites.push(m);
    const W = 980 / whites.length;
    const fill = (m, black) => (lit.get(m) === 'lh' ? 'bwk-lh' : lit.get(m) === 'rh' ? 'bwk-rh' : black ? 'bwk-black' : 'bwk-white');
    whites.forEach((m, i) => {
      el('rect', { x: i * W + 0.5, y: 0, width: W - 1, height: 74, rx: 2, class: fill(m, false), 'data-n': m }, kb);
      if (m % 12 === 0) el('text', { x: i * W + 2, y: 70, 'font-size': 9, class: 'bwk-kbt' }, kb).textContent = SS.noteNameFr(m);
    });
    for (let m = 28; m <= 100; m++) if (BLACK_PC.includes(m % 12)) el('rect', { x: (whites.indexOf(m - 1) + 1) * W - W * 0.32, y: 0, width: W * 0.64, height: 44, rx: 2, class: fill(m, true), 'data-n': m }, kb);
    const seg = (label, id, opts, cur, pick) => partSeg(label, id, opts, cur, (v) => pick(v, `#${id} [data-v="${v}"]`));
    const togs = h('div', { class: 'gt-chips', id: 'bwkColors' }, ...[['col7', '7e', 'La septième de l’accord ajoutée'], ['col9', '9e', 'La neuvième ajoutée'], ['sus', 'sus4', 'La tierce remplacée par la quarte']].map(([k, t, tip]) => h('button', { type: 'button', class: 'gt-chip bwk-col' + (ks[k] ? ' on' : ''), 'data-v': k, 'aria-pressed': String(ks[k]), title: tip, onclick: () => set({ [k]: !ks[k] }, `#bwkColors [data-v="${k}"]`) }, t)));
    const slider = (label, key, max, val, fmt, toVal, help) => {
      const out = h('span', {}, fmt(val));
      return h(
        'label',
        { class: 'bwgt-sl' },
        h('span', { class: 'bwgt-slh' }, h('b', {}, label), help ? SS.helpTip(help, label) : null, h('span', { class: 'spacer' }), out),
        h('input', { type: 'range', min: 0, max, step: 1, value: val, id: 'bwkA-' + key, 'aria-label': label, oninput: (e) => (out.textContent = fmt(+e.target.value)), onchange: (e) => set({ [key]: toVal(+e.target.value) }, '#bwkA-' + key) })
      );
    };
    const pc = (v) => Math.round(v * 100);
    const PED = (v) => (v < 15 ? 'sec' : v < 60 ? 'pédale légère' : 'pédale tenue');
    const HUM = (v) => (v < 15 ? 'machine' : v < 60 ? 'naturel' : 'relâché');
    const own = K.OWN.filter((m) => m.jeu === jeu && m.fam !== 'arpeg');
    return h(
      'div',
      { class: 'bwgt bwk-adv', id: 'bwKeysAdvanced', 'data-jeu': jeu },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, (ks.pat ? '✎ ' : '') + (ks.pat ? 'Motif personnel' : K.name(mode))),
        h('span', { class: 'bh-info' }, `« ${sc.name} » · ${sc.bars} mesures`),
        SS.helpTip('Chaque ligne est une façon de jouer, chaque colonne un pas (double-croche). En haut la main droite, en bas la main gauche ; les notes suivent les accords de la scène. Clic : allumer ou éteindre ; ligne Octaves : chaque clic change de degré ; clic droit sur Basse ou Accord tenu : la version courte.', 'Éditeur deux mains'),
        h('span', { class: 'spacer' }),
        ks.pat ? h('button', { type: 'button', class: 'btn btn-small', id: 'bwkEdReset', onclick: () => set({ pat: undefined }) }, '↺ Motif d’origine') : null
      ),
      h(
        'div',
        { class: 'gt-card bwk-kbcard' },
        h('div', { class: 'gt-chips', id: 'bwkChords' }, ...names.map((n) => h('button', { type: 'button', class: 'gt-chip' + (n === kbChord ? ' on' : ''), 'data-v': n, onclick: () => ((kbChord = n), gtApplied()) }, n))),
        kb,
        h('div', { class: 'bwk-legend' }, h('span', { class: 'rh' }, 'main droite'), h('span', { class: 'lh' }, 'main gauche')),
        h('span', { class: 'dlg-label' }, 'Main droite'),
        h('div', { class: 'bwk-ed' }, stepGrid('bwkEdR', rhRows, SPB(), cell, click, ctx)),
        h('span', { class: 'dlg-label' }, 'Main gauche'),
        h('div', { class: 'bwk-ed' }, stepGrid('bwkEdL', lhRows, SPB(), cell, click, ctx))
      ),
      h(
        'div',
        { class: 'bwgt-mods' },
        h('div', { class: 'gt-card' }, h('h3', {}, 'Motif'), ...K.FAMILIES[jeu].filter(([f]) => own.some((m) => m.fam === f)).map(([f, label]) => h('div', { class: 'gt-group' }, h('span', { class: 'dlg-label' }, label), h('div', { class: 'gt-chips' }, ...own.filter((m) => m.fam === f).map((m) => h('button', { type: 'button', class: 'gt-chip bwk-mot' + ('k:' + m.id === mode && !ks.pat ? ' on' : ''), 'data-m': 'k:' + m.id, title: m.desc, onclick: () => keysSetMode(sc, T, 'k:' + m.id) }, m.name)))))),
        h(
          'div',
          { class: 'gt-card' },
          h('h3', {}, jeu === 'acc' ? 'Voicing' : 'Arpège'),
          jeu === 'acc'
            ? seg('Position', 'bwkPos', [['20', 'Serrée'], ['50', 'Drop 2'], ['85', 'Large']], ks.voice < 0.35 ? '20' : ks.voice < 0.7 ? '50' : '85', (v, f) => set({ voice: +v / 100 }, f))
            : seg('Octaves', 'bwkOct', [['1', '1'], ['2', '2'], ['3', '3']], String(ks.oct), (v, f) => set({ oct: +v }, f)),
          seg('Registre', 'bwkReg', [['15', 'Grave'], ['50', 'Médium'], ['85', 'Aigu']], ks.reg < 0.33 ? '15' : ks.reg < 0.67 ? '50' : '85', (v, f) => set({ reg: +v / 100 }, f)),
          h('span', { class: 'dlg-label' }, 'Couleurs'),
          togs
        ),
        h(
          'div',
          { class: 'gt-card' },
          h('h3', {}, 'Jeu'),
          jeu === 'acc' ? slider('Étalement', 'roll', 60, ks.roll, (v) => (v < 5 ? 'plaqué' : v < 30 ? v + ' ms · roulé léger' : v + ' ms · harpe'), (v) => v, 'Les notes de l’accord l’une après l’autre, de la plus grave à la plus aiguë.') : null,
          slider('Swing', 'swing', 100, pc(ks.swing), (v) => (v < 10 ? 'droit' : v < 45 ? 'léger' : 'shuffle'), (v) => v / 100),
          slider('Main gauche ↔ main droite', 'bal', 100, pc(ks.bal), (v) => (v < 40 ? 'gauche devant' : v > 60 ? 'droite devant' : 'équilibré'), (v) => v / 100),
          slider('Pédale', 'pedal', 100, pc(ks.pedal), PED, (v) => v / 100),
          slider('Main humaine', 'human', 100, pc(ks.human), HUM, (v) => v / 100)
        )
      )
    );
  }
  /** Arpégiateur du Clavier : la fenêtre Arp One de la scène, comme l'étape Arpège ; ses réglages vont dans parts…one. */
  function openKeysArpOne(sc, T, mode) {
    const proj = listenProject();
    const lt = proj && proj.tracks.find((t) => t.col === T.col.id);
    if (!lt || !SS.arpPanel) return;
    stopListen();
    const o = partOf(sc.sec, T) || {};
    const { bars, chords } = arpHostChords(sc);
    const id = /^k:/.test(mode) ? mode.slice(2) : mode;
    const start = o.one ? A1().normalize(o.one) : arpStart(id);
    const proxy = { ...lt, arp: JSON.parse(JSON.stringify(start)), arpOn: true, events: [] };
    delete proxy.follow;
    const plays = (x) => !mutedIn(x.sec, T) && kbArpOne((partOf(x.sec, T) || {}).mode || planMode(x, T));
    SS.arpPanel.open(proxy, {
      host: {
        project: () => proj,
        changed: () => {},
        title: `${lt.name} — ${sc.name}`,
        level: 'avance',
        bars,
        chords,
        apply: (arp, all) => {
          const to = all ? S.wiz.res.scenes.filter((x) => x.sec === sc.sec || plays(x)) : [sc];
          [...new Set(to.map((x) => x.sec))].forEach((sec) => {
            putOff(sec, T, false);
            putPart(sec, T, { one: arp, adv: true, ...(sec === sc.sec && !o.mode && mode !== planMode(sc, T) ? { mode } : {}) });
          });
          partChanged('#bwkAdv');
        },
      },
    });
  }
  const freshScene = (sc) => (S.wiz.res && S.wiz.res.scenes.find((x) => x.id === sc.id)) || sc;
  function openKeysAdvanced(sc, T) {
    const o = partOf(sc.sec, T) || {};
    const mode = o.mode || planMode(sc, T);
    if (!mode) return;
    if (kbArpOne(mode)) return openKeysArpOne(sc, T, mode);
    openGtDialog(() => keysAdvanced(freshScene(sc), T), 'CLAVIER', KB().jeuOf(mode) === 'acc' ? 'Accords · deux mains' : 'Arpèges · piano brisé');
  }
  function keysBody(sc, T) {
    const K = KB();
    const o = partOf(sc.sec, T) || {};
    const insp = planMode(sc, T);
    const muted = mutedIn(sc.sec, T);
    const cur = o.mode || insp;
    const jeu = cur ? K.jeuOf(cur) : S.wiz.kbJeu || 'acc';
    const ks = K.normalize(o.keys);
    const pickJeu = (v) => {
      if (v === jeu) return;
      S.wiz.kbJeu = v;
      const id = K.firstOf(v, style, kbFits);
      if (id) keysSetMode(sc, T, id, `#bwkJeu [data-v="${v}"]`);
      else renderWiz();
    };
    const all = K.modesOf(jeu);
    const extra = cur && !all.includes(cur) && K.jeuOf(cur) === jeu ? [cur] : []; // mode d'une inspiration hors du catalogue
    const allIds = [...all.filter(kbFits), ...extra];
    const style = jeuStyle(K, 'kb', allIds);
    const surprise = () => {
      const id = K.surprise(jeu, style, cur, Math.random(), kbFits);
      if (!id) return;
      putOff(sc.sec, T, false);
      putPart(sc.sec, T, { mode: id === insp ? undefined : id });
      keysEdit(sc, T, Object.assign({}, ...K.KNOBS[jeu].map(([k]) => K.knobPatch(k, 20 + Math.round(Math.random() * 60)))), '#bwkSurprise');
    };
    const picked = jeuPicker(sc, T, {
      L: K, k: 'kb', jeu, all: allIds, style, cur, muted,
      stars: K.stars(sc.sec, jeu, style, kbFits),
      name: (id) => {
        const f = K.fileOf(id);
        return (id === cur && !muted && ((o.keys && o.keys.pat) || o.one) ? '✎ ' : '') + K.name(id) + (f && (f.meter !== '4/4' || f.feel) ? ` · ${f.meter}${f.feel ? ' ' + f.feel : ''}` : '');
      },
      desc: (id) => K.desc(id) + ' · ' + K.stylesOf(id).map((s) => (K.STYLES.find((x) => x[0] === s) || [, s])[1]).join(', '),
      svg: (id) => (/^kf?:/.test(id) ? K.svg(id) : SS.padMotifs ? SS.padMotifs.svg(id) : ''),
      onPick: (id) => keysSetMode(sc, T, id, `#bwKeys .mot-card[data-id="${id}"]`, motifTargets(sc, T)),
      surprise,
    });
    return [
      partHead(sc, T, 'clavier', true),
      rollBox(sc, T),
      autoCard(sc, T, { fit: true }),
      h(
        'section',
        { class: 'bwp-card bw-card bwg bwk bwp-mot mot-pick', id: 'bwKeys', 'data-jeu': jeu },
        h(
          'div',
          { class: 'bwp-ch' },
          h('b', {}, `Clavier de « ${sc.name} »`),
          !muted && cur && (K.advanced(o.keys) || o.one) ? h('button', { type: 'button', class: 'bwa-advchip', id: 'bwkAdvChip', title: 'Réglages faits dans la fenêtre Avancé : clic pour la rouvrir', onclick: () => openKeysAdvanced(sc, T) }, '✎ Réglages avancés') : null,
          partSeg('Jeu', 'bwkJeu', K.JEUX, jeu, pickJeu),
          SS.helpTip('Accords : les deux mains jouent l’accord (blocs, ballade, stabs, montuno, skank…). Arpèges : les notes de l’accord une à une, au piano (brisés à deux mains) ou à l’arpégiateur. Le son du clavier se choisit à l’étape Instruments.', 'Jeu du clavier'),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-small bwp-gtadv', id: 'bwkAdv', disabled: muted || !cur ? true : null, 'aria-haspopup': 'dialog', title: cur && kbArpOne(cur) ? 'La fenêtre Arp One de l’arpégiateur' : 'Éditeur pas à pas des deux mains, voicing, couleurs, étalement, swing', onclick: () => openKeysAdvanced(sc, T) }, 'Avancé…'),
          playBox(sc, T, SS.bandSong.DEFAULT_MODE.keys)
        ),
        ...picked,
        muted || !cur
          ? null
          : h(
              'div',
              { class: 'bwk-hands' },
              partSeg('Main gauche', 'bwkLh', K.LH, ks.lh, (v) => keysEdit(sc, T, { lh: v }, `#bwkLh [data-v="${v}"]`)),
              SS.helpTip('Basse : la main gauche joue comme écrit dans le motif. Octaves : la basse doublée à l’octave, plus de poids. Aucune : la main droite seule, pour laisser la place au bassiste.', 'Main gauche')
            ),
        muted || !cur
          ? null
          : h('div', { class: 'arp-knobs bwg-knobs' }, ...K.KNOBS[jeu].map(([k, label, help, text]) => dialKnob({ id: 'bwkK-' + k, label, help, value: K.knobValue(ks, k), text, commit: (v) => keysEdit(sc, T, K.knobPatch(k, v), '#bwkK-' + k) }))),
        h('div', { class: 'bwp-row mot-foot' }, motifScope())
      ),
    ];
  }

  /* --- Arpèges : Arp One, mode Intuitif (js/arp.js, js/motifs.js) ; l'arpège peut être allumé dans une scène où l'inspiration n'en avait pas ---
   * Tant qu'on n'a rien touché, l'arpège de l'inspiration joue (parts[section].arp absent). Le premier réglage crée
   * parts[section].arp.one à partir du motif d'Arp One le plus proche du mode de l'inspiration (ARP_START).
   */
  const A1 = () => SS.Arp;
  /** Mode de l'inspiration → [motif d'Arp One, vitesse] (vitesse : 1 = doubles-croches, 0,5 = croches). */
  const ARP_START = {
    up16: ['up', 1], updown16: ['updown', 1], up8: ['up', 0.5], bells: ['pedalehaute', 0.5], strobe: ['pendule', 1],
    pluck16: ['alberti', 1], ost16: ['ostinato', 1], dotted: ['up', 1 / 3], rise: ['wave', 1],
    alb3: ['valsealb', 0.5], wave6: ['vague6', 0.5], tri8: ['trislow', 0.5],
  };
  const motifById = (id) => SS.MOTIFS.find((m) => m.id === id);
  /** Réglages Arp One qui jouent comme le mode donné (ou, sans mode, le motif « Midnight Drive »). */
  function arpStart(mode) {
    const [id, rate] = ARP_START[mode] || ['midnight', 1];
    const m = motifById(id);
    return A1().normalize({ ...SS.motifPatch({}, m), rate, octaves: m.arp.octaves || 2 });
  }
  /** Réglages Arp One affichés pour la scène : les siens, sinon le point de départ d'après l'inspiration. */
  const arpOne = (sc, T) => {
    const o = partOf(sc.sec, T) || {};
    return o.one ? A1().normalize(o.one) : arpStart(BS().fitMode('arp', o.mode || planMode(sc, T))); // hors 4/4 : l'arpège ternaire qui remplace celui du plan
  };
  const motifLabel = (one) => {
    const m = SS.motifOf(one);
    return m ? m.name : 'Motif perso';
  };
  function arpSub(x, T) {
    const o = partOf(x.sec, T) || {};
    if (mutedIn(x.sec, T)) return 'muet';
    if (o.one) return motifLabel(o.one);
    const m = BS().fitMode('arp', o.mode || planMode(x, T)); // hors 4/4 : l'arpège ternaire joué à la place
    return (m ? nameOf(ARP_MODES, m) : 'aucun') + (o.mode ? '' : m && !typeChanged(T) ? ' · inspiration' : '');
  }
  /** Change les réglages Arp One de la scène (f reçoit les réglages actuels et rend les nouveaux) ; l'arpège s'allume. */
  /**
   * Musicien Arpège au son de guitare : jouer l'arpège comme une guitare (mode Guitare d'Arp One, js/guitar-arp.js)
   * ou comme un clavier (motifs d'Arp One).
   */
  function arpGuitar(sc, T, one) {
    const GA = SS.GuitarArp;
    const g = GA.normalize(one.guitar);
    const on = !!(one.guitar && one.guitar.on);
    const card = ([id, name, desc, notes]) => {
      const mid = id.slice(2);
      const sel = on && g.motif === mid;
      return h(
        'button',
        { type: 'button', role: 'radio', class: 'bwp-mode' + (sel ? ' on' : ''), 'data-v': id, 'aria-checked': String(sel), title: desc, onclick: () => arpEdit(sc, T, (a) => ({ ...a, guitar: { ...GA.normalize(a.guitar), on: true, motif: mid } }), `.bwp-mode[data-v="${id}"]`) },
        h('b', {}, name),
        h('span', { class: 'bwp-rhy', html: rhythmSvg(notes) }),
        h('small', {}, desc)
      );
    };
    return h(
      'div',
      { class: 'bwp-guitar' },
      h(
        'div',
        { class: 'bwp-ch' },
        h('b', {}, 'Jouer comme une guitare'),
        h('span', { class: 'spacer' }),
        partSeg('Jeu', 'bwaGuitar', [['clavier', 'Clavier', 'Les motifs d’Arp One'], ['guitare', 'Guitare', 'Formes d’accord sur le manche, cordes qui résonnent']], on ? 'guitare' : 'clavier', (v) => arpEdit(sc, T, (a) => ({ ...a, guitar: { ...GA.normalize(a.guitar), on: v === 'guitare' } }), `#bwaGuitar [data-v="${v}"]`)),
        on ? gtAdvBtn(false, () => { const g2 = GA.normalize(arpOne(sc, T).guitar); return guitarAdvanced(sc, g2, (p) => (arpEdit(sc, T, (a) => ({ ...a, guitar: { ...GA.normalize(a.guitar), ...p } })), gtApplied()), (id) => (arpEdit(sc, T, (a) => ({ ...a, guitar: { ...GA.normalize(a.guitar), on: true, motif: id } })), gtApplied())); }) : null
      ),
      on
        ? GA.HANDS.map((hd) => [
            h('span', { class: 'dlg-label' }, hd.label),
            h('div', { class: 'bwp-modes', role: 'radiogroup', 'aria-label': hd.label, style: '--c:#ff4d6d' }, GUITAR_MODES.filter(([id]) => (GA.MOTIFS.find((m) => 'g:' + m.id === id) || {}).hand === hd.id && gtrFits(id)).map(card)),
          ]).flat()
        : h('p', { class: 'dlg-hint' }, 'Son de guitare : « Guitare » joue les arpèges aux doigts, au médiator ou en grattage, avec de vraies formes d’accord.')
    );
  }
  function arpEdit(sc, T, f, focus) {
    const next = A1().normalize(f(arpOne(sc, T)));
    putOff(sc.sec, T, false);
    putPart(sc.sec, T, { one: next, mode: undefined });
    partChanged(focus);
  }

  /** Potentiomètre rotatif d'un réglage Arp One (même rendu que le panneau Arp One) : glisser, molette, flèches ; appliqué au lâcher. */
  function arpKnob(sc, T, one, mc) {
    const A = A1();
    let v = A.macroValue(one, mc.id);
    const num = h('b', {}, String(v));
    const ring = h('div', { class: 'arp-knob-ring' }, h('div', { class: 'arp-knob-cap' }, num));
    const now = h('span', { class: 'arp-knob-now' }, A.macroText(one, mc.id));
    const dial = h('div', { class: 'arp-knob-dial', id: 'bwaK-' + mc.id, role: 'slider', tabindex: '0', 'aria-label': mc.label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(v), 'aria-valuetext': now.textContent }, ring);
    const paint = () => {
      ring.style.setProperty('--p', v + '%');
      num.textContent = String(v);
      dial.setAttribute('aria-valuenow', String(v));
    };
    const live = (x) => {
      v = Math.max(0, Math.min(100, Math.round(x)));
      const p = A.normalize({ ...one, ...A.macroPatch(one, mc.id, v), macros: { ...one.macros, [mc.id]: v } });
      now.textContent = A.macroText(p, mc.id);
      dial.setAttribute('aria-valuetext', now.textContent);
      paint();
    };
    const commit = () => arpEdit(sc, T, (a) => ({ ...a, ...A.macroPatch(a, mc.id, v), macros: { ...a.macros, [mc.id]: v }, preset: '' }), '#bwaK-' + mc.id);
    let drag = null;
    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dial.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, v, moved: false };
    });
    dial.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.moved = true;
      live(drag.v + (drag.y - e.clientY) * 0.6);
    });
    const end = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) commit();
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointercancel', end);
    let wt = 0;
    dial.addEventListener('wheel', (e) => {
      e.preventDefault();
      live(v + (e.deltaY < 0 ? 2 : -2));
      clearTimeout(wt);
      wt = setTimeout(commit, 350);
    }, { passive: false });
    dial.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20 }[e.key];
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : d != null ? v + d : null;
      if (to == null) return;
      e.preventDefault();
      live(to);
      commit();
    });
    paint();
    return h('div', { class: 'arp-knob bwa-knob', 'data-k': mc.id, title: mc.what }, dial, h('b', { class: 'arp-knob-name' }, mc.label), now);
  }

  /** Fenêtre de choix du motif (même présentation que celle d'Arp One) : on choisit une tuile, puis « Choisir ». */
  function openMotifPicker(cur, apply) {
    const tools = SS.arpPanel.motifTools;
    const pick = { id: cur ? cur.id : '', cat: (cur && cur.cat) || 'all', q: '' };
    let dlg = document.getElementById('bwaMotifDialog');
    if (dlg) dlg.remove();
    dlg = h('dialog', { id: 'bwaMotifDialog', class: 'sd-dialog motif-dialog' }, h('form', { method: 'dialog' }));
    document.body.append(dlg);
    const done = () => (dlg.close(), dlg.remove());
    dlg.addEventListener('cancel', (e) => (e.preventDefault(), done()));
    const draw = () => {
      const q = pick.q.trim().toLowerCase();
      const recents = tools.recents();
      const match = (m) => !q || (m.name + ' ' + (m.tags || '') + ' ' + tools.example(m)).toLowerCase().includes(q);
      const inCat = (m, c) => c === 'all' || (c === 'recent' ? recents.includes(m.id) : m.cat === c);
      const cats = [{ id: 'recent', label: '★ Récents' }, { id: 'all', label: 'Tous les motifs' }, ...SS.MOTIF_CATS];
      const list = SS.MOTIFS.filter((m) => match(m) && inCat(m, q ? 'all' : pick.cat));
      const groups = q || pick.cat === 'all'
        ? SS.MOTIF_CATS.map((c) => ({ c, items: list.filter((m) => m.cat === c.id) })).filter((g) => g.items.length)
        : [{ c: null, items: pick.cat === 'recent' ? recents.map((id) => list.find((m) => m.id === id)).filter(Boolean) : list }];
      const sel = motifById(pick.id);
      const tile = (m) => h('button', { type: 'button', class: 'arp-style' + (m.id === pick.id ? ' active' : ''), 'data-id': m.id, onclick: () => ((pick.id = m.id), draw()) },
        h('span', { html: tools.icon(m) }), h('span', { class: 'arp-style-name' }, m.name), h('small', { class: 'arp-style-ex' }, tools.example(m)));
      const search = h('input', { type: 'search', class: 'motif-search', placeholder: 'Rechercher : octave, basse, montée, synthwave…', value: pick.q });
      search.addEventListener('input', () => {
        pick.q = search.value;
        draw();
        const s2 = dlg.querySelector('.motif-search');
        s2.focus();
        s2.setSelectionRange(s2.value.length, s2.value.length);
      });
      dlg.querySelector('form').replaceChildren(
        h('div', { class: 'motif-head' }, h('h2', {}, 'Choisir un motif'), search),
        h('div', { class: 'motif-body' },
          h('nav', { class: 'motif-cats' }, cats.map((c) => h('button', { type: 'button', class: 'motif-cat' + (!q && pick.cat === c.id ? ' active' : ''), onclick: () => ((pick.cat = c.id), (pick.q = ''), draw()) },
            h('span', {}, c.label), h('small', {}, String(c.id === 'recent' ? recents.length : SS.MOTIFS.filter((m) => inCat(m, c.id)).length))))),
          h('div', { class: 'motif-list' },
            groups.length ? groups.map((g) => h('section', { class: 'motif-group' }, g.c ? h('h3', {}, g.c.label) : null, h('div', { class: 'arp-styles' }, g.items.map(tile)))) : h('p', { class: 'arp-help' }, 'Aucun motif ne correspond.'))
        ),
        h('div', { class: 'dlg-footer motif-foot' },
          h('span', { class: 'motif-now' }, sel ? [h('span', { html: tools.icon(sel) }), h('span', {}, h('b', {}, sel.name), h('small', {}, tools.example(sel)))] : null),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn', id: 'bwaMotifCancel', onclick: done }, 'Annuler'),
          h('button', { type: 'button', class: 'btn btn-accent', id: 'bwaMotifOk', disabled: !sel, onclick: () => { const m = motifById(pick.id); done(); if (m) { tools.remember(m.id); apply(m, '#bwaName'); } } }, 'Choisir'))
      );
    };
    draw();
    dlg.showModal();
  }
  /*
   * « Avancé… » : la fenêtre Arp One de la Grille (js/arppanel.js, tous les niveaux et modules) sur les réglages de la
   * scène. Elle joue avec la piste d'écoute du musicien, en boucle sur les accords de la scène ; OK (ou fermer) les
   * enregistre dans la scène, ou dans toutes celles où l'arpège joue ; la part garde adv (pastille « Réglages avancés »).
   */
  function arpHostChords(sc) {
    const sec = specEff().sections[sc.sec];
    if (!sec || !sec.chords) return { bars: 1, chords: [] };
    let spans = [];
    try {
      spans = SS.bandSong.spansOf(sec, sc.key, sc.bars);
    } catch (e) {
      return { bars: 1, chords: [] };
    }
    // la boucle : la plus courte grille qui se répète dans la scène (8 mesures au plus)
    const sig = (b) => spans.filter((x) => x.step >= b * SPB() && x.step < (b + 1) * SPB()).map((x) => `${x.step % SPB()}:${x.chord.rootPc}${x.chord.type}`).join(',');
    let bars = Math.min(sc.bars, 8);
    for (let p = 1; p <= Math.min(sc.bars, 8); p++) {
      if (sc.bars % p) continue;
      let same = true;
      for (let b = p; b < sc.bars && same; b++) same = sig(b) === sig(b % p);
      if (same) {
        bars = p;
        break;
      }
    }
    let prev = null;
    const chords = spans.filter((x) => x.step < bars * SPB()).map((x) => {
      const notes = SS.bandSong.voiceChord(x.chord, prev, 57, 76);
      prev = notes;
      return { step: x.step, len: Math.min(x.len, bars * SPB() - x.step), notes, bass: x.chord.bassPc != null && x.chord.bassPc !== x.chord.rootPc ? x.chord.bassPc : undefined, name: SS.harmony.chordName(sc.key, { ...x.chord, bassPc: x.chord.bassPc ?? x.chord.rootPc }) };
    });
    return { bars, chords };
  }
  function openArpAdvanced(sc, T) {
    const proj = listenProject();
    const lt = proj && proj.tracks.find((t) => t.col === T.col.id);
    if (!lt || !SS.arpPanel) return;
    stopListen();
    const { bars, chords } = arpHostChords(sc);
    const proxy = { ...lt, arp: JSON.parse(JSON.stringify(arpOne(sc, T))), arpOn: true, events: [] };
    delete proxy.follow;
    const plays = (x) => !mutedIn(x.sec, T) && !!((partOf(x.sec, T) || {}).one || (partOf(x.sec, T) || {}).mode || planMode(x, T));
    SS.arpPanel.open(proxy, {
      host: {
        project: () => proj,
        changed: () => {},
        title: `${lt.name} — ${sc.name}`,
        level: 'avance',
        bars,
        chords,
        apply: (arp, all) => {
          const to = all ? S.wiz.res.scenes.filter((x) => x.sec === sc.sec || plays(x)) : [sc];
          [...new Set(to.map((x) => x.sec))].forEach((sec) => {
            putOff(sec, T, false);
            putPart(sec, T, { one: arp, mode: undefined, adv: true });
          });
          partChanged('#bwaAdv');
        },
      },
    });
  }
  const ARP_RATES = [[0.5, '1/8'], [1, '1/16'], [1.5, '1/16 triolet'], [2, '1/32']];
  function arpBody(sc, T) {
    const A = A1();
    const o = partOf(sc.sec, T) || {};
    const insp = planMode(sc, T);
    const one = arpOne(sc, T);
    const muted = mutedIn(sc.sec, T);
    const cur = SS.motifOf(one);
    const cat = cur && SS.MOTIF_CATS.find((c) => c.id === cur.cat);
    // un motif d'Arp One va aux scènes choisies au pied (Scènes : Cette scène | Même type | Toutes) ; les boutons, à la scène
    const applyMotif = (m, focus) => {
      motifTargets(sc, T, (x) => !!((partOf(x.sec, T) || {}).one || (partOf(x.sec, T) || {}).mode || planMode(x, T))).forEach((x) => {
        const a = arpOne(x, T);
        putOff(x.sec, T, false);
        putPart(x.sec, T, { one: A.normalize({ ...a, ...SS.motifPatch(a, m) }), mode: undefined });
      });
      partChanged(focus);
    };
    const rateKey = (r) => String(ARP_RATES.find(([x]) => Math.abs(x - r) < 1e-6)?.[0] ?? r);
    const rates = ARP_RATES.map(([r, t]) => [String(r), t]);
    if (!ARP_RATES.some(([r]) => rateKey(one.rate) === String(r))) rates.push([String(one.rate), A.rateLabel(one.rate)]);
    const tools = SS.arpPanel.motifTools;
    const motifLine = h(
      'div',
      { class: 'bwa-motif' },
      h(
        'button',
        { type: 'button', class: 'bwa-name', id: 'bwaName', title: 'Choisir un autre motif', 'aria-haspopup': 'dialog', onclick: () => openMotifPicker(cur, applyMotif) },
        h('span', { class: 'bwa-icon', html: cur ? tools.icon(cur) : '' }),
        h('span', { class: 'bwa-nt' }, h('b', {}, cur ? cur.name : 'Motif perso'), h('small', {}, (cat ? cat.label : 'Réglages à toi') + (o.one ? '' : ' · départ d’après l’inspiration'))),
        h('span', { class: 'bwa-chev', 'aria-hidden': 'true' }, '›')
      ),
      h('button', { type: 'button', class: 'btn bwa-nav', id: 'bwaPrev', 'aria-label': 'Motif précédent', title: 'Motif précédent', onclick: () => applyMotif(SS.motifStep(one, -1), '#bwaPrev') }, '‹'),
      h('button', { type: 'button', class: 'btn bwa-nav', id: 'bwaNext', 'aria-label': 'Motif suivant', title: 'Motif suivant', onclick: () => applyMotif(SS.motifStep(one, 1), '#bwaNext') }, '›'),
      h('button', { type: 'button', class: 'btn bwa-surprise', id: 'bwaSurprise', title: 'Un nouvel arpège tiré au hasard', onclick: () => arpEdit(sc, T, (a) => A.normalize(SS.arpSurprise(a, {})), '#bwaSurprise') }, 'Surprends-moi'),
      partSeg('Vitesse', 'bwaRate', rates, rateKey(one.rate), (v) => arpEdit(sc, T, (a) => ({ ...a, rate: +v }), `#bwaRate [data-v="${v}"]`))
    );
    const knobs = h('div', { class: 'bwa-knobs' }, ...A.MACROS.map((mc) => arpKnob(sc, T, one, mc)));
    // ★ Pour cette scène : les arpèges conseillés pour ce type de scène (js/scenestars.js) ; un arpège ajouté joue le premier
    const extra = BG().isExtraId(T.musician);
    const playing = muted || o.one ? null : BS().fitMode('arp', o.mode || insp);
    const pickArp = (id) => {
      motifTargets(sc, T, (x) => !!((partOf(x.sec, T) || {}).one || (partOf(x.sec, T) || {}).mode || planMode(x, T))).forEach((x) => {
        putOff(x.sec, T, false);
        putPart(x.sec, T, { mode: id === planMode(x, T) ? undefined : id, one: undefined, adv: undefined });
      });
      partChanged(`#bwaStars [data-id="${id}"]`);
    };
    const stars = sceneStarsOf(sc, T);
    const starRow = stars.length
      ? h(
          'div',
          { class: 'mot-chips bwa-stars', id: 'bwaStars', role: 'radiogroup', 'aria-label': 'Arpèges conseillés pour cette scène' },
          h('span', { class: 'bh-lbl' }, '★ Pour cette scène'),
          ...stars.map((id) =>
            h(
              'button',
              { type: 'button', role: 'radio', class: 'mot-chip star' + (id === playing ? ' on' : ''), 'aria-checked': String(id === playing), 'data-id': id, title: nameOf(ARP_MODES, id) + ' : ' + (ARP_MODES.find((x) => x[0] === id) || [])[2], onclick: () => pickArp(id) },
              '★ ' + nameOf(ARP_MODES, id),
              extra && !o.mode && !o.one && id === playing ? h('em', { class: 'mot-n' }, 'auto') : null
            )
          ),
          SS.helpTip('Les arpèges qui conviennent à ce type de scène (intro, couplet, refrain…). Un arpège ajouté joue d’office le premier (auto). Un clic le pose sur la scène (ou sur les scènes choisies au pied) et remet ses réglages au départ ; ‹ › et Surprends-moi parcourent tous les motifs d’Arp One.', '★ Pour cette scène')
        )
      : null;
    return [
      partHead(sc, T, 'arpège', true),
      rollBox(sc, T),
      autoCard(sc, T, { fit: true }),
      h(
        'section',
        { class: 'bwp-card bwa mot-pick' },
        h(
          'div',
          { class: 'bwp-ch' },
          h('b', {}, `Arpège de « ${sc.name} »`),
          h('span', { class: 'bh-info' }, 'Arp One'),
          o.adv && o.one ? h('button', { type: 'button', class: 'bwa-advchip', id: 'bwaAdvChip', title: 'Réglages faits dans la fenêtre Arp One : clic pour la rouvrir', onclick: () => openArpAdvanced(sc, T) }, '✎ Réglages avancés') : null,
          h('span', { class: 'spacer' }),
          one.guitar && one.guitar.on ? null : h('button', { type: 'button', class: 'btn btn-small', id: 'bwaAdv', 'aria-haspopup': 'dialog', title: 'Arp One complet : grille des pas, lignes, modules (Geste, Écho, Ratchet, Évolution…)', onclick: () => openArpAdvanced(sc, T) }, 'Avancé…'),
          playBox(sc, T, 'up16')
        ),
        isGuitarist(T) ? arpGuitar(sc, T, one) : null,
        one.guitar && one.guitar.on ? null : starRow,
        one.guitar && one.guitar.on ? null : motifLine,
        one.guitar && one.guitar.on ? null : knobs,
        muted ? h('p', { class: 'dlg-hint' }, 'L’arpège est coupé dans cette scène : un réglage le rallume.') : null,
        !insp && !o.one && !o.mode ? h('p', { class: 'dlg-hint' }, 'L’inspiration ne joue pas d’arpège dans cette scène : un premier réglage (motif, bouton, vitesse) l’allume.') : null,
        one.guitar && one.guitar.on ? null : h('div', { class: 'bwp-row mot-foot' }, motifScope())
      ),
    ];
  }

  /** Affiche l'étape en cours de l'assistant. */
  function renderWiz() {
    const step = S.wiz.step;
    BS().setMeter(sigOf()); // toutes les étapes comptent dans la mesure de la chanson
    if (SS.syncMeta) SS.syncMeta(); // barre du haut : la mesure de l'assistant
    el.classList.add('wizard');
    el.querySelectorAll('.wiz-only').forEach((x) => (x.hidden = false));
    if (!melStep()) leaveMel();
    headBar = null; // l'étape qui se dessine remet sa barre « Mix » (splitView)
    // bandeau de lecture : dans l'en-tête (étapes 3 à 12), caché aux étapes 1 et 2
    // étapes 1 et 2 : l'écran Band (style et inspiration, puis musiciens) ; les autres blocs sont cachés par le CSS (bs-style, bs-inst)
    const body = el.querySelector('.band-body');
    $('#bandWiz').classList.remove('bw-split');
    const band = step === ST.style || step === ST.inst;
    el.classList.toggle('bs-style', step === ST.style);
    el.classList.toggle('bs-inst', step === ST.inst);
    body.hidden = !band;
    $('#bandWiz').hidden = band;
    $('#bandGm').hidden = step !== ST.inst; // General MIDI : en tête de l'étape Instruments
    $('#bwCreate').hidden = step !== ST.pick;
    $('#bwQuick').hidden = step !== ST.style || (cover() && !spec()) || !!tplStyle(); // étape 1 : « Générer et écouter »
    $('#bwPlayBar').hidden = band;
    if (band) {
      refresh();
      updateTransport(); // la barre du haut montre déjà tempo et tonalité aux étapes 1 et 2
    } else {
      if (step === ST.tempo) renderTempo();
      else if (step === ST.chords) renderChords();
      else if (insAt(step)) renderIns(insAt(step));
      else if (step === ST.arr) renderArr();
      else if (step === ST.fx) renderFx();
      else if (step === ST.mix) renderMix();
      else renderWizGrid();
      wizFoot();
      relisten();
      renderPlayBar();
      markListen();
    }
    if (SS.wizAutoMix) SS.wizAutoMix.place(!band);
    renderInsp();
    renderKc();
    if (wshId) renderWizSheet();
  }

  /** Frise de lecture sous la barre du haut (js/wizplaybar.js) : redessinée quand la chanson change. */
  let playBarSig = null;
  function renderPlayBar() {
    const bar = $('#bwPlayBar');
    const res = S.wiz && S.wiz.res;
    bar.hidden = !res || !res.song || !res.song.length;
    if (bar.hidden) return;
    const sig = `${S.wiz.sig}|${tempo()}|${SPB()}|${film()}`;
    if (sig === playBarSig && bar._pb) return;
    playBarSig = sig;
    const m = SS.wizPlayBar.model(res, { spb: SPB(), tempo: tempo() });
    const keyOf = (b) => (res.scenes.find((x) => x.id === b.sceneId) || {}).key;
    const badge = (b, i) => (i ? SS.keyChange.describe(keyOf(m.blocks[i - 1]), keyOf(b)) : null);
    const scOf = (id) => res.scenes.find((x) => x.id === id);
    // accords de la scène (piste Accords de l'assistant), pour l'accord en cours et la bulle
    const chords = (id) => {
      const sc = scOf(id);
      if (!sc || !sc.grid || !sc.grid.chords || !SS.harmony.valid(sc.key)) return [];
      return sc.grid.chords.map((c) => ({ bar: c.step / SPB(), name: (SS.chordInfoAt(sc.key, sc.grid, c) || {}).name })).filter((c) => c.name);
    };
    // bulle : tonalité, émotion, instruments qui jouent dans la scène
    const playsIn = (sc, colIds) => Object.entries(sc.data || {}).some(([k, d]) => colIds.includes(k) && d && ((d.steps || []).some((v) => v > 0) || (d.events || []).length));
    const info = (b) => {
      const sc = scOf(b.sceneId);
      if (!sc) return {};
      const emo = sc.emotion ? SS.EMOTIONS.find((e) => e.id === sc.emotion) : null;
      return {
        key: SS.harmony.valid(sc.key) ? SS.harmony.label(sc.key) : null,
        emotion: emo ? emo.label.toLowerCase() : null,
        tracks: insSteps().map((t) => ({ name: t.title, color: KIND_COLOR[t.kind], on: playsIn(sc, t.cols.map((c) => c.id)) })),
      };
    };
    SS.wizPlayBar.render(bar, m, { color: secColor, word: film() ? 'Passage' : 'Scène', onSeek: (i) => listenSong(i), badge, chords, info, hint: 'Clic : écouter la chanson à partir d’ici' });
  }
  /** Curseur de la frise : même position que la lecture (mode Chanson ou scène en boucle). */
  function markPlayBar() {
    const bar = $('#bwPlayBar');
    if (!bar || bar.hidden || !bar._pb) return;
    const block = L.mode === 'song' ? L.block : blockOf(L.scene);
    SS.wizPlayBar.update(bar, L.junc ? -1 : SS.wizPlayBar.at(bar._pb.m, { mode: L.mode, block, scene: L.scene, step: L.step, spb: SPB() }));
  }

  /** Boutons du pied de la fenêtre selon l'étape. */
  function wizFoot() {
    const step = S.wiz.step;
    $('#bwEmpty').hidden = step !== ST.style || !S.wiz.fresh;
    // #bwBack / #bwNext : cachés, ils servent aux tests et au clavier (Alt + flèches)
    $('#bwBack').disabled = step === 1;
    $('#bwNext').disabled = !canGo(step + 1);
    $('#bwNext').title = step < ST.pick ? (canGo(step + 1) ? `${stepInfo(step + 1).label} : ${stepInfo(step + 1).hint.toLowerCase()}` : cover() && !spec() ? 'Corrige la reprise (parties, accords, ordre)' : 'Choisis au moins un musicien') : '';
    const kept = step === ST.pick ? wizCols().filter((c) => !S.wiz.off.has(c.id)).length : 0;
    $('#bwCreate').disabled = step === ST.pick && !kept;
    $('#bwCount').hidden = step !== ST.pick;
    $('#bwCount').textContent = kept ? `${kept} piste${kept > 1 ? 's' : ''} à importer` : 'Aucune piste cochée';
    renderWizSteps();
  }

  /** Crée la chanson avec les pistes cochées (même calcul que la vue session, même mélodie). */
  function createWizSong(confirmed, keep, sound) {
    // la grille a changé depuis le dernier passage : on la relit d'abord (la création suit la fenêtre)
    if ($('#brgGo') && !$('#bandConfirm').hidden) return void (S.afterRead = 'create');
    // musiciens verrouillés : leurs pistes de la grille restent telles quelles, ils ne jouent pas
    const cols = wizCols().filter((c) => !S.wiz.off.has(c.id) && !(lockedMu(c.musician) && !muFree(c.musician).length));
    if (!cols.length) return;
    // projet déjà commencé (bouton Nouvelle de l'en-tête) : la chanson le remplace, on demande d'abord ; grille déjà
    // créée par l'assistant : mise à jour piste par piste (pistes retouchées gardées ou régénérées, js/gridsync.js)
    if (confirmed !== true && app.project().tracks.length) {
      const gp = SS.gridSync && SS.gridSync.plan(app.project());
      return gp ? showGridUpdate(gp) : showSongConfirm(cols.length);
    }
    const p = preset();
    const seed = S.wiz.seed;
    if (S.wiz.mix) mixSync(); // le mix suit les pistes du groupe, même si on a changé d'instruments depuis l'étape Mix
    hideConfirm();
    // volumes réglés à l'étape Mélodie : appliqués au mixage automatique de la chanson créée
    // plan : celui de l'inspiration ou de la reprise, avec les retouches des étapes Tempo et tonalité et Scènes
    const eff = specEff();
    const plan = cover() ? { ...p, spec: eff, cover: { title: S.cover.title.trim() || 'Reprise' } } : eff !== spec() || film() ? { ...p, spec: eff } : p; // scène de film : son plan vient des repères (js/film.js)
    // tout est lu avant de quitter l'assistant (leave efface S.wiz), puis la fenêtre principale reprend la place
    // « Garder le son, refaire les notes » (sound : col → piste de la grille) : le son, le volume, le mix et les effets de la piste
    const pr = app.project();
    const soundT = (c) => sound && sound[c.id] && pr.tracks.find((t) => t.id === sound[c.id]);
    const restore = cols.map((c, i) => {
      const t = soundT(c);
      return t ? { i, volume: t.volume, mix: clone(t.mix), fx: clone(t.fx) } : null;
    }).filter(Boolean);
    const lock = lockedTracks().map((t) => ({ id: t.id, key: !!locks()[t.id].key, free: locks()[t.id].free || [] }));
    // musicien verrouillé, déverrouillé pour certaines scènes : ses pistes ne jouent que celles-là
    const only = cols.filter((c) => lockedMu(c.musician)).map((c) => ({ col: c.id, secs: muFree(c.musician) }));
    // pistes ajoutées à la main que joue maintenant un musicien du groupe (instruments repris) : la chanson les remplace
    const drop = (S.gridInst || []).filter((i) => i.mu && muById(i.mu)).flatMap((i) => i.ids || []).filter((id) => !locks()[id]);
    const builtMus = musicians().map((mu) => mu.id);
    const args = [cols.map((c) => ({ ...c.o, ...(soundT(c) ? soundOf(soundT(c)) : {}), band: { ...c.o.band, col: c.id } })), plan, tempo(), { keep: keep || null, lock, only, drop, restore: restore.length ? restore : null, melodySeed: seed, melody: melodyOpts(), harmony: harmonyOpts(), parts: S.wiz.parts, kinds: S.wiz.kinds, gains: cols.map((c) => volGain(c.id)), mix: S.wiz.mix, groove: grooveOf(), fx: fxOpts(), sig: sigOf(), bauto: movePlan(wizSong().res, { trial: false }).map((e) => ({ ...e, col: cols.findIndex((c) => c.id === e.col) })) }];
    const draft = wizSnapshot(Date.now()); // le brouillon est gardé : rouvrir l'assistant permet de retoucher et de recréer
    draft.builtSig = SS.wizDraft.contentSig(draft.state); // la grille a maintenant cette chanson (bascule Assistant | Grille)
    leave({ keep: false });
    app.applySong(...args);
    draft.gridSig = SS.gridSync.projectSig(app.project()); // la grille que l'assistant vient d'écrire : pas à relire
    draft.builtMus = builtMus;
    app.setWizardDraft(draft);
  }
  /** Un musicien dont toutes les pistes de la grille sont verrouillées. */
  const lockedMu = (id) => {
    const mu = id && muById(id);
    return !!mu && muLocked(mu);
  };

  /* ---------- Commande de l'écoute : la barre du haut de l'application ----------
   * Dans l'assistant (body.wizard-mode), Lecture / Stop, tempo et position de la barre du haut pilotent l'écoute
   * (js/main.js route vers togglePlay, stopListen et setTempo) ; la tonalité s'affiche à la place des boutons Tonalité et Song.
   * Le tempo vaut pour l'écoute et pour « Créer la chanson » ; il revient à celui de l'inspiration si on en change.
   */
  const TEMPO_MIN = 40;
  const TEMPO_MAX = 240;
  /** Le tempo du bandeau vaut pour cette inspiration (ou pour la reprise). */
  const tempoKey = () => (cover() ? 'cover' : preset().id);
  /** Tempo de la chanson : celui choisi dans le bandeau, sinon celui de l'inspiration (ou de la reprise). */
  function tempo() {
    const p = preset();
    const base = cover() ? S.cover.tempo : film() ? FM().timing(filmOf()).bpm : p.tempo;
    return S.wiz && S.wiz.tempo && S.wiz.tempoFor === tempoKey() ? S.wiz.tempo : base;
  }
  /** Tempo de l'inspiration (ou de la reprise tapée) : celui où l'on revient. */
  const origTempo = () => (cover() ? S.cover.tempo : film() ? FM().timing(filmOf()).bpm : preset().tempo);
  /** soft : pendant qu'on glisse le curseur, on ne redessine pas l'étape (le curseur doit rester en main). */
  function setTempo(v, soft) {
    if (!S.wiz) return;
    const t = Math.round(Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, Number(v) || tempo())));
    S.wiz.tempo = t;
    S.wiz.tempoFor = tempoKey();
    if (L.proj) L.proj.tempo = t; // la lecture en cours prend le nouveau tempo au pas suivant
    const inp = $('#tempo'); // le champ de la barre du haut
    if (inp) inp.value = t; // valeur bornée, même pendant la saisie
    if (soft) {
      const lcd = $('#bwtLcd');
      if (lcd) lcd.textContent = t;
      markListen();
      return;
    }
    renderWiz();
  }

  /**
   * Étape 1, « Générer et écouter » : la chanson complète de l'inspiration choisie (la première du style, ou du premier style, si
   * aucune n'est choisie) est jouée comme à l'étape Scènes (listenSong, commandée par la barre du haut) ; re-clic : arrêt.
   */
  function quickGo() {
    if (!S.wiz || tplStyle()) return;
    if (L.mode) return stopListen();
    if (!S.styleId) S.styleId = B().STYLES[0].id;
    if (!preset()) S.presetId = style().presets[0].id;
    if (!spec()) return;
    renderStyles();
    renderPresets();
    renderSong();
    listenSong(0);
  }
  /** Le bouton de l'étape 1 montre l'état : « Générer et écouter », ou « Lecture · scène X » (re-clic : stop). */
  function syncQuick() {
    const b = $('#bwGo');
    if (!b || !S.wiz) return;
    const { res } = wizSong();
    const sc = res && L.scene ? res.scenes.find((x) => x.id === L.scene) : null;
    const on = !!L.mode;
    b.classList.toggle('busy', on);
    b.setAttribute('aria-pressed', String(on));
    $('.bw-go-ico', b).textContent = on ? '■' : '▶';
    $('#bwGoText').textContent = L.calc != null ? `Calcul de l’écoute… ${L.calc} %` : on ? `Lecture${sc ? ` · scène ${sc.name}` : ''}` : 'Générer et écouter';
    b.title = on ? 'Arrêter l’écoute' : 'Crée l’aperçu complet (tous les instruments, toutes les scènes) et le joue ; on affine ensuite étape par étape';
  }

  /** Lecture : reprend après une pause, sinon joue la chanson (depuis le début) ; en lecture : pause. */
  function togglePlay() {
    if (L.mode && !L.paused) {
      SS.audio.pause();
      L.paused = true;
    } else if (L.mode && L.paused) {
      L.paused = false;
      SS.audio.resume();
    } else if (mixStep()) mixPlay();
    else if (sceneStep() && playMode() === 'scene') playScene(S.wiz.hscene);
    else {
      if (S.wiz) S.wiz.follow = true;
      listenSong(0);
    }
    markListen();
  }

  /** Barre du haut : bouton Lecture, Stop, tempo, position et tonalité suivent l'écoute de l'assistant. */
  function updateTransport() {
    if (!S.wiz) return;
    const { res } = wizSong();
    const playing = !!L.mode && !L.paused;
    const play = $('#play');
    play.classList.toggle('playing', playing);
    play.classList.toggle('paused', !!L.mode && L.paused);
    play.setAttribute('aria-pressed', String(playing));
    play.title = playing ? 'Pause (Espace)' : L.paused ? 'Reprendre (Espace)' : (sceneStep() && playMode() === 'scene') || (mixStep() && mixScope() !== 'song') ? 'Écouter la scène en boucle (Espace)' : 'Écouter la chanson (Espace)';
    play.setAttribute('aria-label', playing ? 'Pause' : 'Lecture');
    $('#stop').disabled = !L.mode;
    syncQuick();
    const inp = $('#tempo');
    if (document.activeElement !== inp) inp.value = tempo();
    const sc = res && L.scene ? res.scenes.find((x) => x.id === L.scene) : null;
    let pos = '1 . 1 . 1';
    if (sc && L.step >= 0) {
      const st = L.step % (sc.bars * SPB());
      pos = `${Math.floor(st / SPB()) + 1} . ${Math.floor((st % SPB()) / BEAT()) + 1} . ${(st % BEAT()) + 1}`;
    }
    $('#position').textContent = pos;
    $('#lcdTitle').textContent = L.calc != null ? `Calcul de l’écoute… ${L.calc} %` : sc ? `${sc.name}${L.mode === 'scene' ? ' · en boucle' : ''}${L.paused ? ' · en pause' : ''}` : 'À l’arrêt';
    // tonalité : celle de la scène qu'on entend (ou qu'on regarde à l'étape Mélodie), sinon celle de la chanson
    const shown = sc || (res && sceneStep() ? res.scenes.find((x) => x.id === S.wiz.hscene) : null);
    const key = (shown && shown.key) || (res && res.key);
    $('#wizKeyName').textContent = key ? SS.harmony.label(key) : '—';
    $('#wizKeyInfo').textContent = key ? keyInfo(key) : '';
    $('#wizKey').title = key ? `Tonalité : ${SS.harmony.label(key)} · ${keyInfo(key)}` : 'Tonalité de la chanson';
  }

  /** « 3 ♭ · i = Cm » : armure (gamme de référence) et accord de tonique. */
  function keyInfo(key) {
    const H = SS.harmony;
    try {
      const m = H.MODES.find((x) => x.id === key.mode);
      const ref = H.scale({ tonic: key.tonic, mode: m && m.fam === 'major' ? 'major' : 'minor' });
      const fl = ref.filter((d) => d.name.includes('♭')).length;
      const sh = ref.filter((d) => d.name.includes('♯')).length;
      const sig = fl ? `${fl} ♭` : sh ? `${sh} ♯` : 'sans altération';
      const tonic = H.chords(key).diatonic[0];
      return `${sig} · ${tonic.numeral} = ${tonic.name}`;
    } catch (e) {
      return '';
    }
  }

  /* ---------- Étape Mix : la console de la chanson, pour toute la chanson ou une scène ----------
   * Le modèle et son application à la création sont dans js/wizmix.js (SS.wizMix, S.wiz.mix) ; ici, l'écran :
   *  - à gauche, la portée : « Toute la chanson » (réglage de base) puis une scène (réglages propres, clés = section) ;
   *  - une tranche par instrument (la batterie : une par élément, sous un cadre), puis le Master ;
   *  - le bouton FX ouvre le tiroir des effets de la tranche, qui écrit dans la portée choisie.
   * Dans une scène, seuls le volume, Muet, le filtre et les envois hall / écho / Cosmos s'automatisent (voir wizmix.js) : les autres
   * réglages sont grisés (« chanson seulement »). L'écoute joue la scène choisie en boucle (ou toute la chanson) avec le mix appliqué.
   */
  const mixStep = () => !!S.wiz && S.wiz.step === ST.mix;
  const mixScope = () => S.wiz.mixScope || 'song';
  const MIX_FX = [
    ['eq', 'EQ', 'Graves, médiums, aigus'], ['comp', 'Compresseur', 'Tient le niveau'], ['filter', 'Filtre', 'Passe-bas qui s’ouvre'],
    ['chorus', 'Chorus', 'Élargit, fait onduler'], ['delay', 'Delay', 'Écho calé sur le tempo'], ['reverb', 'Reverb', 'Espace propre à la piste'],
    ['sends', 'Envois', 'Bus du morceau : plate, hall, écho, Cosmos'], ['sidechain', 'Sidechain', 'Pompe sur le kick'],
  ];
  /** Réglages qu'une scène peut avoir en propre (le reste vaut pour toute la chanson). */
  const mixSceneOk = (path) => path === 'vol' || path === 'mute' || /^fx\.filter\./.test(path) || /^fx\.sends\.(hall|echo|cosmos)$/.test(path);
  const mixDb = (v) => `${v > 0 ? '+' : ''}${(+v).toFixed(1)} dB`;
  const mixPan = (p) => (Math.abs(p) < 0.03 ? 'C' : `${p < 0 ? 'G' : 'D'} ${Math.round(Math.abs(p) * 100)}`);

  /** Met le mix en phase avec les pistes de l'assistant (première visite : le réglage automatique du style). */
  function mixSync() {
    const tr = wizCols().map((c) => ({ type: c.o.type, sound: c.o.sound, band: c.o.band, levelKey: c.o.levelKey, instrument: c.o.instrument }));
    const style = (tr.find((t) => t.band) || { band: {} }).band.style || 'synthwave';
    S.wiz.mix = SS.wizMix.sync(S.wiz.mix, style, tr);
    return S.wiz.mix;
  }
  const mixSig = () => JSON.stringify(S.wiz.mix);
  /** Mix auto (js/wizautomix.js) : il lit et écrit le mix de l'assistant, l'écoute suit tout de suite. */
  const mixAuto = {
    mix: () => (S.wiz ? S.wiz.mix || mixSync() : null),
    setMix(m) {
      if (!S.wiz) return;
      S.wiz.mix = m;
      mixAuto.changed();
    },
    changed() {
      if (!S.wiz) return;
      if (mixStep()) renderWiz(); // la console de l'étape Mix montre les nouveaux faders
      if (L.proj && L.mode) liveMix();
    },
    project: () => L.proj,
    /** Noms des tranches : { id de mix: nom } (Kick, Basse…). */
    names: () => Object.fromEntries(SS.wizMix.strips(wizCols().map((c) => ({ band: c.o.band }))).map((x) => [x.id, x.name])),
    ready: () => !!(S.wiz && S.wiz.step > ST.inst && S.wiz.res),
    playing: () => !!L.mode && !L.paused && !L.junc,
    /** Scène entendue : { key (clé de mix par scène), name, color } ou null. */
    scene() {
      const x = S.wiz && S.wiz.res && L.mode && L.scene ? S.wiz.res.scenes.find((sc) => sc.id === L.scene) : null;
      return x ? { key: x.sec, name: x.name, color: secColor(x.sec) } : null;
    },
    /** Nom et couleur d'une clé de scène du mix. */
    sceneInfo(key) {
      const x = S.wiz && S.wiz.res ? S.wiz.res.scenes.find((sc) => sc.sec === key) : null;
      return x ? { key, name: x.name, color: secColor(x.sec) } : null;
    },
  };
  /** Un réglage a changé : l'écoute en cours le prend sans tout reconstruire. */
  let mixTimer = 0;
  function mixTouched() {
    if (!L.proj || !L.mode) return;
    // écoute pré-calculée (ou en calcul) : elle ne peut pas suivre un réglage ; on la reprend en direct, au même endroit
    if ((L.pre || L.calc != null) && !L.paused && !L.junc) {
      clearTimeout(mixTimer);
      if (L.mode === 'scene' && L.scene) playScene(L.scene);
      else if (L.mode === 'song') listenSong(Math.max(0, L.block));
      return;
    }
    clearTimeout(mixTimer);
    mixTimer = setTimeout(() => S.wiz && L.proj && liveMix(), 40);
  }
  function mixSet(id, path, value) {
    SS.wizMix.set(S.wiz.mix, mixScope(), id, path, value);
    mixTouched();
  }
  const mixEqSvg = (f) => {
    const W = 400, H = 90, y = (db) => H / 2 - db * 3.5;
    const pts = [];
    for (let x = 0; x <= W; x += 8) {
      const t = x / W;
      const db = f.on ? f.low * Math.exp(-((t - 0.1) ** 2) / 0.02) + f.mid * Math.exp(-((t - 0.5) ** 2) / 0.03) + f.high * Math.exp(-((t - 0.9) ** 2) / 0.02) : 0;
      pts.push(`${x},${y(db).toFixed(1)}`);
    }
    return h('div', { class: 'mx-eq', html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="currentColor" opacity=".25"/><polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>` });
  };

  /** Le bouton FX montre combien d'effets sont actifs ; la liste, lesquels. */
  function mixFxOn(f, master) {
    const out = [];
    MIX_FX.forEach(([k, name]) => {
      if (master && k !== 'eq' && k !== 'comp') return;
      const on = k === 'sends' ? ['plate', 'hall', 'echo', 'cosmos'].some((s) => f.sends[s] > 0) : f[k].on;
      if (on) out.push([k, name]);
    });
    return out;
  }

  function renderMix() {
    const { cols, res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const M = SS.wizMix;
    const mix = mixSync();
    if (mixScope() !== 'song' && !res.scenes.some((x) => x.sec === mixScope())) S.wiz.mixScope = 'song';
    const scope = mixScope();
    const scene = res.scenes.find((x) => x.sec === scope) || null;
    const keep = $('#bwMix');
    const scrollTop = keep ? keep.scrollTop : 0;
    const keepCons = keep && $('.mx-console', keep);
    const scrollLeft = keepCons ? keepCons.scrollLeft : 0;
    const focus = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.mx ? [document.activeElement.dataset.mx, document.activeElement.dataset.id] : null;
    const fxTab = document.activeElement && document.activeElement.closest && document.activeElement.closest('#mxFx') && document.activeElement.dataset.tab ? document.activeElement.dataset.tab : null;
    const fxPaneTop = $('#mxFx .mx-fxin') ? $('#mxFx .mx-fxin').scrollTop : 0;

    // couleur et instrument de chaque tranche : ceux de la première piste de l'assistant qui la porte
    const colOf = new Map();
    cols.forEach((c) => !colOf.has(M.idOf(c.o)) && colOf.set(M.idOf(c.o), c));
    const strips = M.strips(cols.map((c) => ({ band: c.o.band })));
    const drumCol = cols.find((c) => c.role === 'drums');
    const kit = drumCol ? (B().KITS[kitOf(musState()[drumCol.musician])] || {}).label || '' : '';
    const ownOf = (id) => (scene && mix.own[scope] && mix.own[scope][id]) || null;

    // ---- portée : toute la chanson, puis une scène (colonne de gauche)
    const nav = h(
      'nav',
      { class: 'bh-scenes mx-scenes', 'aria-label': 'Portée du mixage' },
      h('div', { class: 'bh-label' }, 'Mixer pour'),
      h(
        'button',
        { type: 'button', class: 'bh-scene mx-song' + (scope === 'song' ? ' on' : ''), id: 'mxSong', 'aria-pressed': String(scope === 'song'), onclick: () => mixPickScope('song') },
        h('span', { class: 'bh-sname' }, h('b', {}, 'Toute la chanson')),
        h('small', { class: 'bh-ssub' }, 'Réglage de base de chaque piste')
      ),
      h('div', { class: 'bh-label' }, 'ou une scène'),
      ...res.scenes.map((x) => {
        const n = M.ownCount(mix, x.sec);
        return h(
          'button',
          { type: 'button', class: 'bh-scene' + (x.sec === scope ? ' on' : ''), style: `--c:${secColor(x.sec)}`, 'data-scene': x.id, 'data-sec': x.sec, 'aria-pressed': String(x.sec === scope), onclick: () => mixPickScope(x.sec) },
          h('span', { class: 'bh-sname' }, h('b', {}, x.name), h('small', {}, `${x.bars} mes.`)),
          h('small', { class: 'bh-ssub mx-ownct' + (n ? ' own' : ''), 'data-n': n }, n ? `${n} réglage${n > 1 ? 's' : ''} propre${n > 1 ? 's' : ''}` : 'comme la chanson')
        );
      })
    );

    // ---- bandeau de portée
    const same = scene ? res.scenes.filter((x) => x.id !== scene.id && kindOf(x.sec) === kindOf(scene.sec)) : [];
    const nOwn = scene ? M.ownCount(mix, scope) : 0;
    const bar = h(
      'div',
      { class: 'mx-scope', style: `--c:${scene ? secColor(scene.sec) : 'var(--bw-text)'}` },
      h('div', { class: 'mx-who' }, h('i', {}), scene ? `${scene.name} seulement` : 'Toute la chanson'),
      h('p', { 'data-helpify': true }, scene
        ? `Ce que tu touches ici ne vaut que pour « ${scene.name} » ; le trait gris sur le fader montre le réglage de la chanson.`
        : 'Chaque réglage vaut pour toutes les scènes, sauf celles qui ont leur propre réglage (point doré).'),
      scene ? h('button', { type: 'button', class: 'btn', id: 'mxCopy', disabled: !nOwn || !same.length, title: same.length ? `Copie ces réglages vers : ${same.map((x) => x.name).join(', ')}` : 'Aucune autre scène du même type', onclick: () => { M.copyToSameType(mix, scope, same.map((x) => x.sec)); mixAfter(); } }, 'Copier vers les scènes du même type') : null,
      scene ? h('button', { type: 'button', class: 'btn', id: 'mxResetScene', disabled: !nOwn, onclick: () => { M.reset(mix, scope); mixAfter(); } }, `↺ Comme la chanson (${nOwn})`) : null
    );

    // ---- console
    const stripEl = (s) => {
      const id = s.id;
      const master = id === 'master';
      const e = M.eff(mix, scope, id);
      const o = ownOf(id);
      const isOwn = !!o && Object.keys(o).length > 0;
      const song = master ? mix.master : mix.tracks[id];
      const sec = !!s.section; // tranche Section des cuivres : volume, Muet et Solo de toute la section
      const c = colOf.get(sec ? strips.find((x) => x.group === s.group && !x.section)?.id : id);
      const color = master ? '#d0d0da' : c ? c.o.color : '#9c9ca8';
      const inst = master ? 'Mastering' : sec ? `${s.form || 'Cuivres'} · ${s.size} musicien${s.size > 1 ? 's' : ''}` : c ? B().describe(c.o).name : '';
      const lockedAll = !!scene && master; // le Master ne s'automatise pas
      const on = mixFxOn(e.fx, master);
      const ownFx = o && o.fx ? Object.keys(o.fx) : [];
      const pct = (v) => (Math.max(-40, Math.min(6, v)) + 40) / 46;
      const ctl = (path, attrs) => ({ 'data-mx': path, 'data-id': id, ...attrs });
      const only = (path) => !!scene && !mixSceneOk(path);
      const open = S.wiz.mixOpen === id;
      return h(
        'div',
        { class: 'mx-strip' + (s.group ? ' drum' : '') + (sec ? ' section' : '') + (master ? ' master' : '') + (open ? ' sel' : '') + (isOwn ? ' own' : ''), style: `--c:${color}`, 'data-id': id },
        h('div', { class: 'mx-name' }, s.name, h('small', {}, inst)),
        sec ? h('div', { class: 'mx-secnote' }, SS.helpTip('Monte ou baisse toute la section d’un coup : le volume de chaque musicien bouge d’autant, leur équilibre reste le même. M et S coupent ou isolent toute la section.', 'Tranche Section')) : null,
        sec ? null : h('button', { type: 'button', class: 'mx-fxb' + (open ? ' open' : ''), 'data-fx': id, 'aria-expanded': String(open), title: lockedAll ? 'Le Master se règle pour toute la chanson' : `Effets de ${s.name}`, disabled: lockedAll, onclick: () => mixFxToggle(id) }, 'FX ', h('span', { class: 'n' }, String(on.length))),
        sec ? null : h('div', { class: 'mx-fxlist' }, ...(on.length ? on.slice(0, 4).map(([k, name]) => h('span', { class: ownFx.includes(k) ? 'own' : '', 'data-k': k }, name)) : [h('span', {}, 'aucun effet')])),
        sec
          ? h('div', { class: 'mx-pan mx-nopan' })
          : master
          ? h('div', { class: 'mx-pan' }, h('div', {}, h('span', {}, 'Stéréo'), h('b', {}, '—')), h('input', { type: 'range', disabled: true, value: 60, 'aria-label': 'Largeur du Master' }), scene ? h('small', { class: 'mx-only' }, 'chanson seulement') : null)
          : h('div', { class: 'mx-pan' }, h('div', {}, h('span', {}, 'Pan'), h('b', {}, mixPan(e.pan))), h('input', { type: 'range', min: -1, max: 1, step: 0.05, value: e.pan, ...ctl('pan', { 'aria-label': `Panoramique ${s.name}`, disabled: only('pan'), title: only('pan') ? 'chanson seulement' : null }) }), only('pan') ? h('small', { class: 'mx-only' }, 'chanson seulement') : null),
        h('div', { class: 'mx-gr', title: 'Réduction de gain : compresseur (C) et limiteur (L)' }, h('span', {}, 'C', h('b', {}, h('i', { 'data-grc': id }))), h('span', {}, 'L', h('b', {}, h('i', { 'data-grl': id })))),
        h(
          'div',
          { class: 'mx-fader' },
          h('div', { class: 'mx-scale', 'aria-hidden': 'true' }, ...MX_SCALE.map((d) => h('span', { style: `bottom:${(mxPos(d) * 100).toFixed(1)}%` }, d > 0 ? '+' + d : String(d)))),
          h(
            'div',
            { class: 'mx-fwrap' },
            h('input', { type: 'range', min: -40, max: 6, step: 0.1, value: e.vol, ...ctl('vol', { 'aria-label': `Volume ${s.name}`, disabled: lockedAll, orient: 'vertical' }) }),
            scene && o && o.vol != null ? h('span', { class: 'mx-ghost', title: `Chanson : ${mixDb(song.vol)}`, style: `top:${((1 - pct(song.vol)) * 100).toFixed(1)}%` }) : null
          ),
          h('div', { class: 'mx-meter', 'data-meter': id, 'aria-hidden': 'true' }, h('i', { class: 'pk' }), h('i', { class: 'rms' }), h('b', { class: 'hold' }))
        ),
        h(
          'div',
          { class: 'mx-vals' },
          h('div', { class: 'mx-db' + (o && o.vol != null ? ' own' : '') }, mixDb(e.vol)),
          h('div', { class: 'mx-peak', 'data-peak': id, title: 'Crête (cliquer pour remettre à zéro)', onclick: () => mixMeterReset(id) }, mixPeakText(id))
        ),
        master
          ? h('div', { class: 'mx-ms' }, h('button', { type: 'button', disabled: true }, '—'), h('button', { type: 'button', disabled: true }, '—'))
          : h(
              'div',
              { class: 'mx-ms' },
              h('button', { type: 'button', class: 'm' + (e.mute ? ' on' : ''), 'data-mute': id, 'aria-pressed': String(!!e.mute), title: 'Muet', onclick: () => { mixSet(id, 'mute', !e.mute); mixAfter(); } }, 'M'),
              h('button', { type: 'button', class: 's' + (song.solo ? ' on' : ''), 'data-solo': id, 'aria-pressed': String(!!song.solo), disabled: !!scene, title: scene ? 'chanson seulement' : 'Solo', onclick: () => { mixSet(id, 'solo', !song.solo); mixAfter(); } }, 'S')
            ),
        isOwn ? h('button', { type: 'button', class: 'mx-back', 'data-back': id, title: 'Revient au réglage de la chanson pour cette tranche', onclick: () => { M.reset(mix, scope, id); mixAfter(); } }, '↺ chanson') : null
      );
    };
    const isHorn = (s) => /^horns/.test(s.group || '');
    const drums = strips.filter((s) => s.group && !isHorn(s));
    const rest = strips.filter((s) => !s.group);
    const dCol = '#e3179c';
    // section de cuivres : un groupe par musicien Cuivres, la tranche Section en tête
    const hornGroups = [...new Set(strips.filter(isHorn).map((s) => s.group))].map((g) => {
      const list = strips.filter((s) => s.group === g);
      const head = list.find((s) => s.section) || {};
      const first = colOf.get((list.find((s) => !s.section) || {}).id);
      const n = list.filter((s) => !s.section).length;
      return h('div', { class: 'mx-group mx-horns', style: `--c:${first ? first.o.color : 'var(--c-orange)'}`, 'data-group': g }, h('div', { class: 'mx-ghead' }, `${head.label || 'Cuivres'}${head.form ? ' · ' + head.form : ''}`, h('small', {}, `${n} musicien${n > 1 ? 's' : ''}`)), h('div', { class: 'mx-gstrips' }, ...list.map(stripEl)));
    });
    const consoleEl = h(
      'div',
      { class: 'mx-console' },
      drums.length ? h('div', { class: 'mx-group', style: `--c:${dCol}` }, h('div', { class: 'mx-ghead' }, `Batterie${kit ? ' · ' + kit : ''}`, h('small', {}, `${drums.length} élément${drums.length > 1 ? 's' : ''}`)), h('div', { class: 'mx-gstrips' }, ...drums.map(stripEl))) : null,
      ...hornGroups,
      ...rest.map(stripEl),
      stripEl({ id: 'master', name: 'Master', group: null })
    );

    const root = h('div', { class: 'bwc mx', id: 'bwMix' }, bar, consoleEl, mixDrawer(res, scene, strips, colOf));
    const onInput = (ev) => {
      const el = ev.target;
      const path = el.dataset && el.dataset.mx;
      if (!path || el.type === 'checkbox') return;
      const id = el.dataset.id;
      const v = +el.value;
      mixSet(id, path, v);
      const lab = el.previousElementSibling && el.previousElementSibling.querySelector && el.previousElementSibling.querySelector('b');
      if (lab) lab.textContent = /eq\.(low|mid|high)$/.test(path) ? mixDb(v) : path === 'pan' ? mixPan(v) : `${Math.round(v)} %`;
      if (path === 'vol') {
        const st = el.closest('.mx-strip');
        const db = $('.mx-db', st);
        db.textContent = mixDb(v);
        db.classList.toggle('own', !!scene);
      }
    };
    root.addEventListener('input', onInput);
    root.addEventListener('change', (ev) => {
      const el = ev.target;
      if (!el.dataset || !el.dataset.mx) return;
      if (el.type === 'checkbox') mixSet(el.dataset.id, el.dataset.mx, el.checked);
      mixAfter();
    });
    splitView(nav, root);
    root.scrollTop = scrollTop;
    const cons = $('.mx-console', root);
    if (cons) cons.scrollLeft = scrollLeft;
    if (focus) {
      const again = root.querySelector(`[data-mx="${focus[0]}"][data-id="${focus[1]}"]`);
      if (again && !again.disabled) again.focus({ preventScroll: true });
    }
    if (fxTab) $(`#mxFx [data-tab="${fxTab}"]`)?.focus({ preventScroll: true });
    mixFxPlace(false);
    const fxIn = $('#mxFx .mx-fxin');
    if (fxIn) fxIn.scrollTop = fxPaneTop;
    mixFxListen();
    mixMeterStart();
    renderWizSteps();
  }

  /* ---------- Vumètres de la console ----------
   * Chaque tranche lit la sortie de ses pistes d'écoute (après fader et sidechain, SS.audio.levels) : la plus forte si plusieurs
   * pistes portent la même tranche. Le Master lit la sortie finale. Barre claire = crête, barre pleine = RMS, trait = maintien
   * de crête (redescend après 0,8 s) ; sous le volume, la crête max depuis le début de l'écoute (rouge au-delà de 0 dB).
   * La boucle s'arrête d'elle-même quand la console n'est plus affichée.
   */
  const MX_LO = -40, MX_HI = 6; // même échelle que le fader : la graduation sert aux deux
  const MX_SCALE = [6, 0, -6, -12, -20, -30, -40];
  const mxPos = (db) => (db <= MX_LO ? 0 : Math.min(1, (db - MX_LO) / (MX_HI - MX_LO)));
  const mxMeters = new Map(); // id -> { hold, holdT, max }
  let mxRaf = 0;
  let mxLast = 0;
  const mixPeakText = (id) => {
    const m = mxMeters.get(id);
    return m && m.max > -100 ? `${m.max > 0 ? '+' : ''}${m.max.toFixed(1)}` : '−∞';
  };
  function mixMeterReset(id) {
    if (id) mxMeters.delete(id);
    else mxMeters.clear();
    const el = id ? $(`#bwMix [data-peak="${id}"]`) : null;
    if (el) {
      el.textContent = '−∞';
      el.classList.remove('clip');
    }
  }
  /** Niveau d'une tranche : { peak, rms } en linéaire (0 sans écoute). */
  function mixLevel(id) {
    const none = { peak: 0, rms: 0, comp: 0, lim: 0 };
    if (!L.proj || !SS.audio.levels) return none;
    const one = (l) => (l ? { peak: l.peak, rms: l.rms, comp: (l.gr && l.gr.comp) || 0, lim: (l.gr && l.gr.lim) || 0 } : none);
    if (id === 'master') return one(SS.audio.levels('__master'));
    const out = { ...none };
    L.proj.tracks.forEach((t) => {
      const tid = SS.wizMix.idOf(t);
      if (tid !== id && SS.wizMix.sectionOf(tid) !== id) return; // tranche Section des cuivres : tous ses musiciens
      const l = one(SS.audio.levels(t.id));
      out.peak = Math.max(out.peak, l.peak);
      out.rms = Math.max(out.rms, l.rms);
      out.comp = Math.min(out.comp, l.comp); // réductions en dB négatifs : la plus forte
      out.lim = Math.min(out.lim, l.lim);
    });
    return out;
  }
  function mixMeterStart() {
    if (mxRaf) return;
    mxLast = performance.now();
    const db = (g) => (g > 1e-5 ? 20 * Math.log10(g) : -Infinity);
    const tick = (now) => {
      const box = $('#bwMix');
      if (!box || !mixStep()) {
        mxRaf = 0;
        return;
      }
      const dt = Math.min(0.1, (now - mxLast) / 1000);
      mxLast = now;
      const live = !!L.proj && !!L.mode && !L.paused;
      box.querySelectorAll('.mx-meter').forEach((el) => {
        const id = el.dataset.meter;
        const lv = live ? mixLevel(id) : { peak: 0, rms: 0, comp: 0, lim: 0 };
        const gr = (sel, v) => {
          const g = box.querySelector(`[${sel}="${id}"]`);
          if (g) g.style.width = Math.max(0, Math.min(100, (-v / 20) * 100)).toFixed(1) + '%';
        };
        gr('data-grc', lv.comp);
        gr('data-grl', lv.lim);
        const pk = db(lv.peak);
        const m = mxMeters.get(id) || { hold: -Infinity, holdT: 0, max: -Infinity };
        if (pk >= m.hold) {
          m.hold = pk;
          m.holdT = 0.8;
        } else if ((m.holdT -= dt) <= 0) m.hold -= 20 * dt;
        if (pk > m.max) m.max = pk;
        mxMeters.set(id, m);
        el.style.setProperty('--pk', mxPos(pk).toFixed(3));
        el.style.setProperty('--rms', mxPos(db(lv.rms)).toFixed(3));
        el.style.setProperty('--hold', mxPos(m.hold).toFixed(3));
        el.classList.toggle('clip', m.hold >= 0);
        const pe = box.querySelector(`[data-peak="${id}"]`);
        if (pe) {
          pe.textContent = mixPeakText(id);
          pe.classList.toggle('clip', m.max >= 0);
        }
      });
      mxRaf = requestAnimationFrame(tick);
    };
    mxRaf = requestAnimationFrame(tick);
  }

  /* ---------- Popover des effets (#mxFx) ----------
   * Panneau flottant (position: fixed) ancré à la tranche ouverte : à droite s'il y a la place dans la zone visible de la
   * console, sinon à gauche ; haut aligné sur celui de la tranche, borné à la fenêtre (le contenu défile dedans). Il suit la
   * tranche quand la console ou la page défile ; si la tranche sort de la vue, il se ferme (un panneau resté en l'air, détaché
   * de sa tranche, serait trompeur). Sous 760 px : feuille du bas (CSS), aucune position calculée.
   */
  const phoneMq = window.matchMedia('(max-width: 760px)');
  function mixFxPlace(closeIfGone) {
    const pop = $('#mxFx');
    if (!pop || pop.hidden || !S.wiz || !S.wiz.mixOpen) return;
    const id = S.wiz.mixOpen;
    const strip = $(`#bwMix .mx-strip[data-id="${id}"]`);
    if (!strip) return;
    const set = (o) => ['left', 'top', 'maxHeight', 'width'].forEach((k) => (pop.style[k] = o ? o[k] : ''));
    if (phoneMq.matches) return set(null);
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const sr = strip.getBoundingClientRect();
    const cons = strip.closest('.mx-console');
    const cr = cons ? cons.getBoundingClientRect() : sr;
    const gone = sr.right < cr.left + 24 || sr.left > cr.right - 24 || sr.bottom < 24 || sr.top > vh - 24 || sr.right < 24 || sr.left > vw - 24;
    if (gone && closeIfGone) return mixFxClose(false);
    const gap = 12;
    const lo = Math.max(8, cr.left);
    const hi = Math.min(vw - 8, cr.right);
    const W = 560;
    const roomR = hi - sr.right - gap;
    const roomL = sr.left - gap - lo;
    const right = roomR >= W || roomR >= roomL;
    const w = Math.max(280, Math.min(W, right ? roomR : roomL, vw - 16));
    const left = right ? sr.right + gap : sr.left - gap - w;
    pop.style.width = w + 'px';
    pop.style.left = Math.max(8, Math.min(left, vw - 8 - w)) + 'px';
    pop.style.maxHeight = vh - 16 + 'px';
    const h = pop.offsetHeight;
    const top = Math.max(8, Math.min(sr.top, vh - 8 - h));
    pop.style.top = top + 'px';
    pop.classList.toggle('left', !right);
    const btn = $('.mx-fxb', strip);
    const br = (btn || strip).getBoundingClientRect();
    pop.style.setProperty('--arr', Math.max(14, Math.min(br.top + br.height / 2 - top, h - 14)) + 'px');
  }
  let fxRaf = 0;
  function mixFxListen() {
    if (mixFxListen.on) return;
    mixFxListen.on = true;
    const again = (ev) => {
      if (!$('#mxFx') || $('#mxFx').hidden || (ev && ev.target && ev.target.nodeType === 1 && ev.target.closest && ev.target.closest('#mxFx'))) return;
      cancelAnimationFrame(fxRaf);
      fxRaf = requestAnimationFrame(() => mixFxPlace(true));
    };
    window.addEventListener('scroll', again, true);
    window.addEventListener('resize', again);
    // clic en dehors (ni console ni popover) : ferme ; une cible déjà retirée du DOM (réaffichage) ne compte pas
    document.addEventListener('click', (ev) => {
      const pop = $('#mxFx');
      if (!pop || pop.hidden || !S.wiz || !ev.target.isConnected) return;
      if (ev.target.closest('#mxFx, .mx-console')) return;
      mixFxClose(false);
    });
  }
  function mixFxToggle(id) {
    if (S.wiz.mixOpen === id) return mixFxClose(true);
    S.wiz.mixOpen = id;
    renderMix();
    const t = $('#mxFx .mx-tabs [aria-selected="true"]') || $('#mxFx button');
    if (t) t.focus({ preventScroll: true });
  }
  /** Ferme le popover ; vrai s'il était ouvert. `focus` : le focus revient au bouton FX de la tranche. */
  function mixFxClose(focus) {
    const id = S.wiz && S.wiz.mixOpen;
    if (!id) return false;
    S.wiz.mixOpen = null;
    renderMix();
    if (focus) $(`#bwMix .mx-fxb[data-fx="${id}"]`)?.focus({ preventScroll: true });
    return true;
  }
  /** Un réglage vient d'être posé (relâché, case, bouton) : l'écran est redessiné, l'écoute suit. */
  function mixAfter() {
    mixTouched();
    renderMix();
  }
  /** Choix de la portée : la lecture en cours suit (la scène en boucle, ou toute la chanson). */
  function mixPickScope(scope) {
    if (scope === mixScope()) return;
    S.wiz.mixScope = scope;
    renderMix();
    updateTransport();
    if (!L.mode || L.paused) return;
    const sc = scope === 'song' ? null : S.wiz.res.scenes.find((x) => x.sec === scope);
    if (sc) playScene(sc.id);
    else if (L.mode === 'scene') listenSong(0);
  }
  /** Lecture dans l'étape Mix : la scène choisie en boucle, ou toute la chanson. */
  function mixPlay() {
    mixMeterReset();
    const { res } = wizSong();
    const sc = mixScope() === 'song' || !res ? null : res.scenes.find((x) => x.sec === mixScope());
    if (sc) playScene(sc.id);
    else listenSong(0);
  }

  /** Tiroir des effets de la tranche ouverte : onglets à gauche, réglages à droite ; écrit dans la portée choisie. */
  function mixDrawer(res, scene, strips, colOf) {
    const id = S.wiz.mixOpen;
    const M = SS.wizMix;
    const mix = S.wiz.mix;
    const st = id && (id === 'master' ? { id, name: 'Master' } : strips.find((s) => s.id === id));
    if (!st || (scene && id === 'master')) {
      if (st) S.wiz.mixOpen = null;
      return h('section', { class: 'mx-fx', hidden: true, id: 'mxFx' });
    }
    const master = id === 'master';
    const scope = mixScope();
    const e = M.eff(mix, scope, id);
    const f = e.fx;
    const o = (scene && mix.own[scope] && mix.own[scope][id]) || null;
    const ownFx = (o && o.fx) || {};
    const c = colOf.get(id);
    const color = master ? '#d0d0da' : c ? c.o.color : '#9c9ca8';
    const keys = MIX_FX.filter(([k]) => !master || k === 'eq' || k === 'comp');
    if (!keys.some(([k]) => k === S.wiz.mixTab)) S.wiz.mixTab = keys[0][0];
    const k = S.wiz.mixTab;
    const info = MIX_FX.find((x) => x[0] === k);
    const x = f[k];
    const pct = (v) => `${Math.round(v)} %`;
    const lock = (path) => !!scene && !mixSceneOk(path);
    const knob = (path, label, v, min, max, step, fmt) =>
      h('div', { class: 'mx-k' }, h('label', {}, label, h('b', {}, fmt(v))), h('input', { type: 'range', min, max, step, value: v, 'data-mx': path, 'data-id': id, 'aria-label': label, disabled: lock(path), title: lock(path) ? 'chanson seulement' : null }));
    const on = (path, val) => h('label', { class: 'sw' }, h('input', { type: 'checkbox', 'data-mx': path, 'data-id': id, checked: val, disabled: lock(path) }), val ? 'actif' : 'éteint');
    const onlyKeys = !scene || k === 'filter' || k === 'sends';
    const pane = [h('h4', {}, info[1], k === 'sends' ? null : on(`fx.${k}.on`, !!x.on), ownFx[k] ? h('span', { class: 'mx-tag' }, `propre à ${scene.name}`) : null)];
    pane.push(h('p', { class: 'hint' }, info[2] + (scene ? (onlyKeys ? ` · ce réglage ne vaudra que pour « ${scene.name} »` : ' · chanson seulement : le réglage de la chanson vaut dans toutes les scènes') : ' · pour toute la chanson') + '.'));
    if (k === 'eq') pane.push(mixEqSvg(x), h('div', { class: 'mx-knobs' }, knob('fx.eq.low', 'Graves (120 Hz)', x.low, -12, 12, 0.5, mixDb), knob('fx.eq.mid', 'Médiums (800 Hz)', x.mid, -12, 12, 0.5, mixDb), knob('fx.eq.high', 'Aigus (8 kHz)', x.high, -12, 12, 0.5, mixDb)));
    if (k === 'comp') pane.push(h('div', { class: 'mx-knobs' }, knob('fx.comp.amount', 'Quantité', x.amount, 0, 100, 1, pct)));
    if (k === 'filter') pane.push(h('div', { class: 'mx-knobs' }, knob('fx.filter.cut', 'Ouverture', x.cut, 0, 100, 1, pct)), h('p', { class: 'hint', 'data-helpify': true }, 'Astuce : filtre fermé dans l’intro, ouvert au refrain (réglage propre à la scène).'));
    if (k === 'chorus' || k === 'reverb') pane.push(h('div', { class: 'mx-knobs' }, knob(`fx.${k}.mix`, 'Dosage', x.mix, 0, 100, 1, pct)));
    if (k === 'delay') {
      pane.push(h('div', { class: 'mx-knobs' }, knob('fx.delay.mix', 'Dosage', x.mix, 0, 100, 1, pct), h('div', { class: 'mx-k' }, h('label', {}, 'Temps', h('b', {}, (SS.DELAY_TIMES.find((d) => d.id === x.time) || { label: x.time }).label)), h('div', { class: 'mx-chips' }, ...SS.DELAY_TIMES.map((d) => h('button', { type: 'button', class: 'chip' + (x.time === d.id ? ' active' : ''), 'data-dtime': d.id, disabled: lock('fx.delay.time'), onclick: () => { mixSet(id, 'fx.delay.time', d.id); mixAfter(); } }, d.label))))));
    }
    if (k === 'sends') pane.push(h('div', { class: 'mx-knobs' }, ...['plate', 'hall', 'echo', 'cosmos'].map((s) => knob(`fx.sends.${s}`, { plate: 'Plate', hall: 'Hall', echo: 'Écho à bande', cosmos: 'Cosmos' }[s] + (lock(`fx.sends.${s}`) ? ' · chanson seulement' : ''), x[s], 0, 100, 1, pct))), h('p', { class: 'hint', 'data-helpify': true }, 'Les bus sont partagés par toutes les pistes : leurs réglages (durée, couleur) sont dans la fenêtre FX de la piste, une fois la chanson créée.'));
    if (k === 'sidechain') pane.push(h('div', { class: 'mx-knobs' }, knob('fx.sidechain.amount', 'Profondeur', x.amount, 0, 100, 1, pct)), h('p', { class: 'hint', 'data-helpify': true }, 'La piste baisse à chaque coup de kick : la « pompe » de l’EDM et de la synthwave.'));
    const tab = ([key, name]) => {
      const t = f[key];
      const act = key === 'sends' ? ['plate', 'hall', 'echo', 'cosmos'].some((s) => t[s] > 0) : t.on;
      return h('button', { type: 'button', role: 'tab', class: key === k ? 'on' : '', 'data-tab': key, 'aria-selected': String(key === k), onclick: () => { S.wiz.mixTab = key; renderMix(); } }, name, h('i', { class: act ? 'act' : '' }, act ? (ownFx[key] ? 'scène' : 'on') : 'off'));
    };
    return h(
      'section',
      { class: 'mx-fx', id: 'mxFx', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'mxFxTitle', style: `--c:${color}` },
      h('span', { class: 'mx-fxarr', 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'mx-fxin' },
        h('div', { class: 'mx-fxh' }, h('b', { id: 'mxFxTitle' }, `Effets · ${st.name}`), h('span', { class: 'mx-tag' }, scene ? `${scene.name} seulement` : 'Toute la chanson'), h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn btn-small', id: 'mxFxClose', onclick: () => mixFxClose(true) }, 'Fermer')),
        h('div', { class: 'mx-tabs', role: 'tablist', 'aria-label': 'Effets' }, ...keys.map(tab)),
        h('div', { class: 'mx-pane' }, ...pane)
      )
    );
  }

  /* ---------- Étape Effets et transitions ----------
   * La frise montre les scènes dans l'ordre de l'arrangement ; entre deux blocs, une pastille ronde (nombre d'effets actifs) choisit la
   * jonction à régler. Les réglages d'une jonction sont gardés par couple de sections, « avant>après » : S.wiz.fx.junctions[clé] =
   * { riser, hp, rev, gap, impact, down } (partiels : ce qui n'est pas touché est ce que fait déjà le plan, voir junctionDefaults
   * dans js/bandsong.js, qui lit S.wiz.fx par l'option fx de SS.bandSong.build). Percussions : S.wiz.fx.perc = { style, loops: { section: { sh, cg, tom } } }.
   * Sans retouche, S.wiz.fx est vide et la chanson est celle du plan : l'étape montre ce que le plan fait déjà.
   * Sans musicien Effets (ou Percussionniste) dans le groupe, les réglages qui en dépendent sont remplacés par un message et un
   * bouton qui l'ajoute au groupe. « ▶ Écouter le passage » joue les dernières mesures de la scène d'avant puis les premières de
   * la suivante, en boucle (listenJunction).
   */
  const fxState = () => (S.wiz.fx = S.wiz.fx || {});
  /** Option fx de SS.bandSong.build : les retouches de l'étape, null tant qu'il n'y en a pas (la chanson est celle du plan). */
  function fxOpts() {
    const f = S.wiz && S.wiz.fx;
    if (!f) return null;
    return (f.junctions && Object.keys(f.junctions).length) || (f.perc && ((f.perc.loops && Object.keys(f.perc.loops).length) || f.perc.style)) ? f : null;
  }
  const FX_DROP = /^(drop|peak|chorus)/;
  const FX_DROPS = { drop: 'drops', peak: 'sommets', chorus: 'refrains' };
  const isDropSec = (sec) => FX_DROP.test(kindOf(sec));
  const hasRole = (role) => musicians().some((m) => m.role === role);
  /** Les jonctions de l'arrangement : [{ i, from, to (scènes), key, at (mesure où commence la scène d'après, 0 = début) }]. */
  function fxJoins(res) {
    let at = 0;
    return res.song.slice(1).map((b, i) => {
      const a = res.song[i];
      const from = res.scenes.find((x) => x.id === a.scene);
      const to = res.scenes.find((x) => x.id === b.scene);
      at += from.bars * a.repeat;
      return { i, from, to, key: `${from.sec}>${to.sec}`, at };
    });
  }
  /** Réglages en vigueur d'une jonction (le plan, puis les retouches). */
  const fxEff = (j) => SS.bandSong.junctionEff(SS.bandSong.withSceneFx(specEff(), S.wiz.parts), j.from.sec, j.to.sec, S.wiz.fx);
  /** Effets actifs d'une jonction ; sans musicien Effets, ceux de sa piste ne comptent pas. */
  function fxCount(e, withFx) {
    return [withFx && e.riser.on, e.hp.on, withFx && e.rev.on, e.gap.len > 0, withFx && e.impact.on, withFx && e.down.on, ...FX_WRITE.map((k) => e[k].on)].filter(Boolean).length;
  }
  function fxSummary(res) {
    const withFx = hasRole('fx');
    const keys = new Set(fxJoins(res).filter((j) => fxCount(fxEff(j), withFx) > 0).map((j) => j.key));
    const out = [];
    if (keys.size) out.push(`${keys.size} transition${keys.size > 1 ? 's' : ''}`);
    if (hasRole('perc')) out.push('percus');
    return out.join(' · ') || 'Aucun effet';
  }
  /** Jonction choisie : avant le premier drop, sinon la première. */
  function fxSel(joins) {
    if (S.wiz.fxSel == null || S.wiz.fxSel >= joins.length) {
      const d = joins.findIndex((j) => isDropSec(j.to.sec));
      S.wiz.fxSel = Math.max(0, d);
    }
    return joins[S.wiz.fxSel];
  }
  /** Modifie les réglages d'un effet de la jonction `key` (le reste de la jonction garde ce que fait le plan). */
  function fxSet(key, fxk, patch) {
    const f = fxState();
    const J = (f.junctions = f.junctions || {});
    const o = (J[key] = J[key] || {});
    o[fxk] = { ...(o[fxk] || {}), ...patch };
    fxChanged();
  }
  function fxChanged() {
    renderWiz();
    draftSoon();
  }
  /** Ajoute au groupe le musicien d'un rôle (Effets, Percussionniste) de l'inspiration : même liste qu'à l'étape Instruments. */
  function fxAddMember(role) {
    const g = group();
    const mu = preset().musicians.find((x) => x.role === role);
    if (!mu || g.list.some((r) => r.id === mu.id) || !BG().canAdd(g)) return;
    const was = ST.fx;
    g.list.push({ id: mu.id, base: mu.id, name: BG().freeName(g.list, role === 'fx' ? 'Effets' : 'Percussionniste') });
    if (S.wiz.mix) mixSync();
    dropListen();
    // le Percussionniste ajoute une étape instrument : l'étape Effets et les suivantes prennent un numéro de plus
    const d = ST.fx - was;
    S.wiz.seen = new Set([...S.wiz.seen].map((n) => (n >= was ? n + d : n)));
    S.wiz.step = ST.fx;
    renderWiz();
    draftSoon();
  }

  const FX_ROWS = [
    ['riser', 'Montée de bruit', 'Un souffle qui monte jusqu’à la scène'],
    ['hp', 'Filtre sur tout le mix', 'Un passe-haut allège tout le mix pendant la montée, puis tout revient sur la scène'],
    ['rev', 'Cymbale inversée', 'Aspire vers le premier temps de la scène'],
    ['gap', 'Silence juste avant', 'Coupure (T06) : tous les rôles se taisent ; reverb et écho continuent de sonner'],
    ['impact', 'Impact', 'Coup grave et/ou crash sur le premier temps de la scène'],
    ['down', 'Descente', 'Downlifter : une retombée après l’impact'],
    // procédés d'écriture T01–T05 de la formation (chap. 23, § 6) : ils réécrivent les parties, sans piste Effets
    ['retrait', 'La batterie se retire', 'Retrait (T01) : la batterie se retire avant le retour ; le charleston garde le compte'],
    ['frag', 'La mélodie se fragmente', 'Fragmentation (T02) : la mélodie des 2 dernières mesures, 1 mesure du motif, puis ½ mesure deux fois'],
    ['pedal', 'La basse tient une pédale', 'Pédale (T03) : la basse tient une note sous les accords qui changent ; écouter les frottements'],
    ['widen', 'Les accords s’élargissent', 'Élargissement (T04) : accords et arpèges s’ouvrent à l’octave, en haut puis en bas, avec une marge sous le sommet'],
    ['susp', 'Le premier accord se fait attendre', 'Suspension (T05) : le premier accord de la scène retarde sa tierce par la quarte, puis se résout'],
  ];
  /**
   * Recettes de transition : chacune allume ou éteint les six effets ajoutés d'un coup (les longueurs et réglages restent
   * ceux de la jonction ; les procédés d'écriture n'y sont pas). La recette en vigueur est celle dont les interrupteurs
   * correspondent ; sinon « Sur mesure ».
   */
  const FX_RECIPES = [
    ['none', 'Aucune', 'On enchaîne', {}],
    ['soft', 'Douce', 'Cymbale inversée', { rev: 1 }],
    ['rise', 'Montée', 'Bruit + filtre', { riser: 1, hp: 1 }],
    ['risecut', 'Montée + coupure', 'Bruit, filtre, silence, impact', { riser: 1, hp: 1, gap: 1, impact: 1 }],
    ['cut', 'Coupure sèche', 'Silence + impact', { gap: 1, impact: 1 }],
    ['boom', 'Explosion', 'Tout, avec descente', { riser: 1, hp: 1, rev: 1, gap: 1, impact: 1, down: 1 }],
  ];
  const FX_SOUND = ['riser', 'hp', 'rev', 'gap', 'impact', 'down'];
  const fxOnOf = (e, k) => (k === 'gap' ? e.gap.len > 0 : !!e[k].on);
  /** La recette qui correspond aux interrupteurs d'une jonction (sans musicien Effets, ses effets ne comptent pas), ou null. */
  function fxRecipeOf(e, withFx) {
    const live = FX_SOUND.filter((k) => fxOnOf(e, k) && (withFx || !FX_NEEDS[k]));
    const r = FX_RECIPES.find(([, , , on]) => {
      const want = FX_SOUND.filter((k) => on[k] && (withFx || !FX_NEEDS[k]));
      return want.length === live.length && want.every((k) => live.includes(k));
    });
    return r ? r[0] : null;
  }
  /** Applique une recette à la jonction `key` (e = ses réglages en vigueur). */
  function fxApplyRecipe(key, e, id, prevBars) {
    const on = (FX_RECIPES.find((r) => r[0] === id) || [])[3] || {};
    const f = fxState();
    const J = (f.junctions = f.junctions || {});
    const o = (J[key] = J[key] || {});
    FX_SOUND.forEach((k) => {
      if (k === 'gap') o.gap = { ...(o.gap || {}), len: on.gap ? e.gap.len || 4 : 0 };
      else o[k] = { ...(o[k] || {}), on: !!on[k] };
    });
    if (on.riser && !e.riser.on) o.riser.len = Math.min(e.riser.len || 8, prevBars);
    fxChanged();
  }
  const FX_WRITE = ['retrait', 'frag', 'pedal', 'widen', 'susp'];
  const FX_NEEDS = { riser: true, rev: true, impact: true, down: true }; // effets joués par la piste Effets
  const FX_FILTERS = [['lp', 'Passe-bas qui s’ouvre'], ['hp', 'Passe-haut qui s’ouvre'], ['none', 'Sans filtre']];
  const FX_IMPACTS = [['both', 'Impact grave + crash'], ['crash', 'Crash seul'], ['impact', 'Impact grave']];

  /** Aperçu de la jonction : de −8 à +2 mesures autour d'elle, une ligne par effet. */
  function fxPreview(e, prevBars, withFx, toName) {
    const x = (m) => `${((Math.max(-8, Math.min(2, m)) + 8) * 10).toFixed(2)}%`;
    const bar = (k, label, a, b, on, extra = '') =>
      h('div', { class: 'fx-pl' + (on ? '' : ' off'), 'data-k': k }, h('i', {}, label), h('div', { style: `left:${x(a)};width:calc(${x(b)} - ${x(a)});${extra}` }));
    const rl = Math.min(e.riser.len, prevBars);
    const axis = h('div', { class: 'fx-axis' }, ...Array.from({ length: 10 }, (_, i) => h('span', { class: i === 8 ? 'drop' : '' }, i === 8 ? toName : i === 9 ? '+1' : `−${8 - i}`)));
    return h(
      'div',
      { class: 'fx-pv', 'aria-hidden': 'true' },
      axis,
      bar('riser', 'Bruit', -rl, 0, withFx && e.riser.on, e.riser.filter === 'none' ? 'background:#9aa7b3' : 'background:linear-gradient(90deg,#3a4651,#cfd8e0)'),
      bar('hp', 'Passe-haut', -prevBars / 2, 0, e.hp.on, 'background:repeating-linear-gradient(90deg,var(--fx) 0 6px,transparent 6px 9px);height:3px;top:8px;bottom:auto'),
      bar('rev', 'Cymbale inversée', -e.rev.len / SPB(), 0, withFx && e.rev.on),
      bar('gap', 'Coupure', -e.gap.len / SPB(), 0, e.gap.len > 0, 'background:repeating-linear-gradient(45deg,#e0523a 0 3px,transparent 3px 6px);border:1px solid #e0523a'),
      bar('impact', 'Impact', 0, 0.2, withFx && e.impact.on, 'background:#fff'),
      bar('down', 'Descente', 0.25, 0.25 + e.down.len, withFx && e.down.on),
      e.retrait.on ? bar('retrait', 'Retrait', -e.retrait.len, 0, e.retrait.on, 'background:repeating-linear-gradient(90deg,#c9a24a 0 4px,transparent 4px 8px)') : null,
      e.frag.on ? bar('frag', 'Fragmentation', -2, 0, e.frag.on, 'background:linear-gradient(90deg,#b07ad6 50%,#b07ad6aa 50% 75%,#b07ad666 75%)') : null,
      e.pedal.on ? bar('pedal', 'Pédale', -e.pedal.len, 0, e.pedal.on, 'background:#3fcf3f') : null,
      e.widen.on ? bar('widen', 'Élargissement', -e.widen.len, 0, e.widen.on, 'background:linear-gradient(90deg,#1ea7ff33,#1ea7ff)') : null,
      e.susp.on ? bar('susp', 'Suspension', 0, e.susp.len / SPB(), e.susp.on, 'background:#1ea7ff') : null,
      h('div', { class: 'fx-dropline', style: `left:calc(120px + (100% - 130px) * .8)` })
    );
  }

  /* ---------- Étape Arrangement (Finaliser) : énergie voulue et mesurée, qui joue où, diagnostic et variations de scène ----------
   * Moteur : SS.arrange (js/arrange.js). La courbe voulue est S.wiz.arr.curve (brouillon). Une variation est un essai A/B sur les
   * réglages d'une scène (S.wiz.arrAb = { sec, label, part, on }) : partsEff le fait entendre, « Garder B » l'écrit dans S.wiz.parts. */
  const AR = () => SS.arrange;
  const arrState = () => S.wiz.arr || (S.wiz.arr = {});
  const arrCurve = () => (AR().CURVES.some((c) => c.id === arrState().curve) ? arrState().curve : 'rise');
  let arrMemo = { sig: null };
  /** Ce que la chanson calculée fait, scène par scène : instruments, énergies, passages, diagnostic. */
  function arrModel(res) {
    const sig = S.wiz.sig + '|' + arrCurve();
    if (arrMemo.sig === sig && arrMemo.res === res) return arrMemo;
    const ins = insSteps();
    const groups = ins.map((T) => ({ id: T.id, cols: T.cols.map((c) => c.id) }));
    const bl = AR().blocks(res);
    const order = [...new Set(bl.list.map((b) => b.sceneId))].map((id) => res.scenes.find((x) => x.id === id));
    const st = order.map((sc) => AR().stats(sc, groups));
    const en = AR().energies(st);
    const scenes = order.map((sc, i) => ({ sc, sec: sc.sec, name: sc.name, e: en[i], counts: st[i].counts }));
    const items = AR().diagnose(scenes, bl.list, arrCurve());
    arrMemo = { sig, res, ins, bl, scenes, items };
    return arrMemo;
  }
  function arrSummary(res) {
    const m = arrModel(res);
    const n = m.items.filter((x) => x.kind === 'warn').length;
    return `${AR().CURVES.find((c) => c.id === arrCurve()).label} · ${n ? `${n} à voir` : 'suit la courbe'}`;
  }
  /** Variations d'une scène pour aller dans le sens voulu (densifier ou alléger) : [{ label, why, part }] (2 au plus). */
  function arrVariants(scn, act) {
    const sc = scn.sc;
    const out = [];
    const plays = (T) => (scn.counts[T.id] || 0) > 0;
    const modeOf = (T) => (partOf(sc.sec, T) || {}).mode || planMode(sc, T);
    const tryPart = (label, why, fn) => {
      const saved = S.wiz.parts;
      S.wiz.parts = JSON.parse(JSON.stringify(saved));
      let part = null;
      try {
        fn();
        part = S.wiz.parts[sc.sec] ? JSON.parse(JSON.stringify(S.wiz.parts[sc.sec])) : null;
      } finally {
        S.wiz.parts = saved;
      }
      if (JSON.stringify(part) !== JSON.stringify(saved[sc.sec] || null)) out.push({ label, why, part });
    };
    const ins = insSteps().filter((T) => T.kind !== 'melody');
    const playing = insSteps().filter(plays).length;
    if (act === 'lighter') {
      for (const kind of ['arp', 'chords', 'drums']) {
        const T = ins.find((x) => x.kind === kind && plays(x));
        if (T && playing > 2) tryPart(`Sans ${T.name}`, `${T.name} se tait dans « ${sc.name} » : la scène respire, la suivante paraîtra plus forte.`, () => putOff(sc.sec, T, true));
      }
      const B = ins.find((x) => x.kind === 'bass' && plays(x));
      if (B && ['8', 'gallop', 'oct', 'roll', 'sync', 'off16', 'pulse8', 'offbeat'].includes(modeOf(B))) tryPart('Basse en blanches', 'La basse pose deux notes par mesure au lieu de courir : moins de pression.', () => putPart(sc.sec, B, { mode: 'half' }));
    } else {
      for (const T of ins.filter((x) => !plays(x))) {
        const where = AR() && arrMemo.scenes ? arrMemo.scenes.filter((x) => (x.counts[T.id] || 0) > 0).length : 0;
        if (!where) continue;
        tryPart(`Avec ${T.name}`, `${T.name} entre dans « ${sc.name} » : une couche de plus, la scène monte d’un cran.`, () => {
          if (mutedIn(sc.sec, T)) putOff(sc.sec, T, false);
          if (!planMode(sc, T) && !(partOf(sc.sec, T) || {}).mode) putPart(sc.sec, T, { mode: SS.bandSong.DEFAULT_MODE[T.kind] });
        });
      }
      const B = ins.find((x) => x.kind === 'bass' && plays(x));
      if (B && ['whole', 'half', 'drone', 'walk', 'quarter'].includes(modeOf(B))) tryPart('Basse en croches', 'Huit croches par mesure : le moteur rythmique accélère sans changer les notes.', () => putPart(sc.sec, B, { mode: '8' }));
      const P = ins.find((x) => x.kind === 'chords' && plays(x));
      if (P && ['sustain', 'swell', 'float'].includes(modeOf(P))) tryPart('Nappe en croches', 'L’accord tenu devient des croches : plus de mouvement, même harmonie.', () => putPart(sc.sec, P, { mode: 'pulse8' }));
    }
    return out.slice(0, 2);
  }
  /*
   * Mouvements de son (automation par temps, js/beatauto.js) : proposés par SS.arrange.moves d'après l'énergie. Gardés :
   * S.wiz.arr.moves (brouillon) ; essai A/B : S.wiz.arrMove = { id, label, why, on }. La chanson créée et le projet
   * d'écoute reçoivent le même plan (movePlan), posé sur les blocs de l'arrangement.
   */
  let movesMemo = { sig: null };
  function arrMoves(res) {
    if (movesMemo.sig === S.wiz.sig && movesMemo.res === res) return movesMemo.val;
    const m = arrModel(res);
    const ins = m.ins.map((T) => ({
      cols: T.cols.map((c) => c.id),
      kind: T.kind,
      name: T.name,
      filter: !T.kit && SS.beatAuto.paramsFor({ type: T.col.o.type, family: T.col.o.family, instrument: T.col.o.instrument }).some((x) => x.id === 'cut'),
    }));
    const val = AR().moves({ song: res.song, scenes: res.scenes, energy: new Map(m.scenes.map((x) => [x.sec, x.e])), beatsPerBar: 4, ins });
    movesMemo = { sig: S.wiz.sig, res, val };
    return val;
  }
  const keptMoves = () => (Array.isArray(arrState().moves) ? arrState().moves : []);
  /** Courbes entendues : les mouvements gardés, plus l'essai en cours (version B) à l'étape Arrangement. */
  function movePlan(res, { trial = true } = {}) {
    if (!res || !SS.beatAuto) return [];
    const ids = new Set(keptMoves());
    const t = S.wiz.arrMove;
    if (trial && t && t.on && S.wiz.step === ST.arr) ids.add(t.id);
    return arrMoves(res).filter((x) => ids.has(x.id)).flatMap((x) => x.plan);
  }
  const moveSig = () => JSON.stringify([keptMoves(), S.wiz.arrMove && S.wiz.step === ST.arr ? [S.wiz.arrMove.id, S.wiz.arrMove.on] : null]);
  /** Le projet d'écoute prend les courbes du moment, sur place (la lecture en cours les entend au pas suivant). */
  function syncMoves() {
    if (!L.proj || !S.wiz.res) return;
    L.proj.song.forEach((b) => delete b.bauto);
    SS.beatAuto.applyPlan(L.proj, movePlan(S.wiz.res), LID);
    L.moveSig = moveSig();
  }
  function startMove(x) {
    S.wiz.arrMove = { id: x.id, label: x.label, why: x.why, on: true };
    renderWiz();
    const proj = listenProject();
    syncMoves();
    const first = x.plan.reduce((a, e) => Math.min(a, e.block), Infinity);
    if (proj && Number.isFinite(first) && !(L.mode === 'song' && !L.paused)) listenSong(first);
  }
  function moveAbBar() {
    const t = S.wiz.arrMove;
    if (!t) return null;
    const flip = (on) => {
      t.on = on;
      syncMoves();
      renderWiz();
    };
    const done = (keep) => {
      if (keep) arrState().moves = [...new Set([...keptMoves(), t.id])];
      S.wiz.arrMove = null;
      syncMoves();
      renderWiz();
    };
    return h(
      'div',
      { class: 'bwc-ab on', id: 'bwMoveAb' },
      h('span', { class: 'bh-lbl' }, 'Essai'),
      h('b', {}, t.label),
      h(
        'span',
        { class: 'segmented', role: 'radiogroup', 'aria-label': 'Version à l’écoute' },
        h('button', { type: 'button', role: 'radio', id: 'bwMoveA', class: t.on ? '' : 'active', 'aria-checked': String(!t.on), onclick: () => flip(false) }, 'A · sans'),
        h('button', { type: 'button', role: 'radio', id: 'bwMoveB', class: t.on ? 'active' : '', 'aria-checked': String(t.on), onclick: () => flip(true) }, 'B · avec')
      ),
      h('span', { class: 'dlg-hint' }, t.why),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn btn-small', id: 'bwMoveCancel', onclick: () => done(false) }, 'Garder A'),
      h('button', { type: 'button', class: 'btn btn-small btn-accent', id: 'bwMoveKeep', onclick: () => done(true) }, 'Garder B')
    );
  }
  const MOVE_ICON = {
    open: '<svg viewBox="0 0 120 36" aria-hidden="true"><path d="M2 30 L50 30 C70 30 80 6 118 6" fill="none" stroke="#f5a623" stroke-width="3"/></svg>',
    qa: '<svg viewBox="0 0 120 36" aria-hidden="true"><path d="M2 10 L30 10 L30 26 L60 26 L60 10 L90 10 L90 26 L118 26" fill="none" stroke="#3fcf3f" stroke-width="3"/></svg>',
    acid: '<svg viewBox="0 0 120 36" aria-hidden="true"><path d="M2 30 C50 30 80 22 100 6 L100 30 L118 30" fill="none" stroke="#ff5c8a" stroke-width="3"/></svg>',
  };
  function movesCard(res) {
    const list = arrMoves(res);
    const kept = new Set(keptMoves());
    const t = S.wiz.arrMove;
    const rows = AR().MOVES.map((d) => {
      const x = list.find((m) => m.id === d.id);
      if (!x) return h('li', { class: 'bwar-move na', 'data-move': d.id }, h('span', { class: 'bwar-move-ic', html: MOVE_ICON[d.id] || '' }), h('div', {}, h('b', {}, d.label, SS.helpTip(d.need, d.label)), h('small', {}, 'Pas proposé pour cette chanson.')), h('span', {}));
      return h('li', { class: 'bwar-move' + (kept.has(x.id) ? ' kept' : ''), 'data-move': x.id },
        h('span', { class: 'bwar-move-ic', html: MOVE_ICON[x.id] || '' }),
        h('div', {}, h('b', {}, x.label, SS.helpTip(x.why, x.label))),
        kept.has(x.id)
          ? h('span', { class: 'bwar-acts' }, h('span', { class: 'bwar-kept' }, '✓ Gardé'), h('button', { type: 'button', class: 'btn btn-small', 'data-unmove': x.id, title: 'Retirer ces courbes de la chanson', onclick: () => {
              arrState().moves = keptMoves().filter((id) => id !== x.id);
              syncMoves();
              renderWiz();
            } }, 'Retirer'))
          : h('button', { type: 'button', class: 'btn btn-small', 'data-move-try': x.id, disabled: !!t, title: 'Écouter la chanson à partir de là, avec (B) et sans (A)', onclick: () => startMove(x) }, '▶ Essayer'));
    });
    return h('section', { class: 'bwar-card', id: 'bwArrMoves' },
      h('div', { class: 'bwar-head' }, h('b', {}, 'Mouvements de son'), SS.helpTip('Cutoff, vélocité, résonance par temps, retouchables ensuite sous les notes de chaque piste.', 'Mouvements de son')),
      moveAbBar(),
      h('ul', { class: 'bwar-moves' }, ...rows));
  }

  function startArr(scn, v) {
    S.wiz.arrAb = { sec: scn.sec, label: v.label, why: v.why, part: v.part, on: true };
    renderWiz();
    const now = S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === scn.sec);
    if (now && !(L.mode === 'scene' && L.sec === scn.sec && !L.paused)) playScene(now.id);
  }
  function arrAbBar() {
    const t = S.wiz.arrAb;
    if (!t) return h('p', { class: 'dlg-hint', id: 'bwArrHint', 'data-helpify': true, 'data-help-for': 'bwArrEnergyTitle' }, 'Essaie une variation : la scène tourne en boucle, tu passes de A (la scène) à B (la variation), puis tu gardes celle que tu préfères.');
    const flip = (on) => ((t.on = on), renderWiz());
    const name = (S.wiz.res.scenes.find((x) => x.sec === t.sec) || {}).name || t.sec;
    return h(
      'div',
      { class: 'bwc-ab on', id: 'bwArrAb' },
      h('span', { class: 'bh-lbl' }, 'Essai'),
      h('b', {}, `${name} · ${t.label}`),
      h(
        'span',
        { class: 'segmented', role: 'radiogroup', 'aria-label': 'Version à l’écoute' },
        h('button', { type: 'button', role: 'radio', id: 'bwArrA', class: t.on ? '' : 'active', 'aria-checked': String(!t.on), onclick: () => flip(false) }, 'A · avant'),
        h('button', { type: 'button', role: 'radio', id: 'bwArrB', class: t.on ? 'active' : '', 'aria-checked': String(t.on), onclick: () => flip(true) }, 'B · essai')
      ),
      h('span', { class: 'dlg-hint' }, t.why),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn btn-small', id: 'bwArrCancel', onclick: () => ((S.wiz.arrAb = null), renderWiz()) }, 'Garder A'),
      h(
        'button',
        {
          type: 'button', class: 'btn btn-small btn-accent', id: 'bwArrKeep',
          onclick: () => {
            if (t.part) S.wiz.parts[t.sec] = t.part;
            else delete S.wiz.parts[t.sec];
            S.wiz.arrAb = null;
            renderWiz();
          },
        },
        'Garder B'
      )
    );
  }
  function renderArr() {
    const { res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const m = arrModel(res);
    const curve = arrCurve();
    const t = S.wiz.arrAb;
    const total = m.bl.bars || 1;
    const bySec = new Map(m.scenes.map((x) => [x.sec, x]));
    const warnSecs = new Set(m.items.filter((x) => x.kind === 'warn' && x.sec).map((x) => x.sec));
    // ---- courbe : voulue (pointillés), mesurée (un palier par passage), scènes à voir en jaune
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 1000 140');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('class', 'bwar-svg');
    const y = (v) => (130 - v * 118).toFixed(1);
    const add = (tag, attrs) => {
      const e = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
      svg.append(e);
    };
    add('polyline', { class: 'bwar-want', points: Array.from({ length: 51 }, (_, i) => `${i * 20},${y(AR().target(curve, i / 50))}`).join(' ') });
    add('polyline', { class: 'bwar-got', points: m.bl.list.flatMap((b) => { const e = bySec.get(b.sec).e; return [`${((1000 * b.start) / total).toFixed(1)},${y(e)}`, `${((1000 * (b.start + b.bars)) / total).toFixed(1)},${y(e)}`]; }).join(' ') });
    const strip = h('div', { class: 'bwar-strip' }, ...m.bl.list.map((b) => h('button', { type: 'button', class: 'bwar-blk' + (warnSecs.has(b.sec) ? ' warn' : ''), 'data-sec': b.sec, 'data-start': b.start, 'data-bars': b.bars, style: `flex:${b.bars} 1 0;--c:${secColor(b.sec)}`, title: `${b.name} · ${b.bars} mesures — clic : écouter la scène en boucle · double-clic : sa fiche`, onclick: (e) => (e.detail === 2 ? openWizSheet(b.sceneId) : listenScene(b.sceneId)) }, h('b', {}, b.name), h('small', {}, String(b.bars)))));
    const seg = h('span', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Courbe voulue', id: 'bwArrCurve' }, ...AR().CURVES.map((c) => h('button', { type: 'button', role: 'radio', 'data-curve': c.id, title: c.text, class: c.id === curve ? 'active' : '', 'aria-checked': String(c.id === curve), onclick: () => ((arrState().curve = c.id), renderWiz()) }, c.label)));
    const energy = h('section', { class: 'bwar-card', id: 'bwArrEnergy' },
      h('div', { class: 'bwar-head' }, h('b', { id: 'bwArrEnergyTitle' }, 'Énergie'), h('span', { class: 'bh-info' }, t && t.on ? 'voulue (pointillés) · mesurée avec la version B à l’écoute' : 'voulue (pointillés) · mesurée (trait plein) · scènes à voir soulignées en jaune'), h('span', { class: 'spacer' }), lastChorusSeg(res), seg),
      h('div', { class: 'bwar-chart', id: 'bwArrChart', 'data-total': total }, svg, h('i', { class: 'bwar-ph', hidden: true })), strip);
    // ---- qui joue où
    const maxOf = (id) => Math.max(1, ...m.scenes.map((x) => x.counts[id] || 0));
    const grid = h('div', { class: 'bwar-grid', id: 'bwArrGrid', style: `grid-template-columns: minmax(96px, 140px) repeat(${m.scenes.length}, minmax(44px, 1fr))` },
      h('span', {}),
      ...m.scenes.map((x) => h('span', { class: 'bwar-gh', title: x.name }, x.name)),
      ...m.ins.flatMap((T) => [
        h('span', { class: 'bwar-rn', style: `--c:${KIND_COLOR[T.kind]}` }, h('i', {}), T.name),
        ...m.scenes.map((x) => {
          const n = x.counts[T.id] || 0;
          const lvl = n ? Math.min(3, Math.ceil((3 * n) / maxOf(T.id))) : 0;
          const off = mutedIn(x.sec, T);
          return h('span', { class: `bwar-cell l${lvl}${off ? ' off' : ''}`, style: `--c:${KIND_COLOR[T.kind]}`, title: `${T.name} · ${x.name} : ${off ? 'muet' : n ? `${n} notes ou coups` : 'ne joue pas'}` }, off ? '×' : '');
        }),
      ]));
    const who = h('section', { class: 'bwar-card' }, h('div', { class: 'bwar-head' }, h('b', {}, 'Qui joue où'), h('span', { class: 'bh-info' }, 'clair : léger · foncé : plein · × : muet')), grid);
    // ---- à travailler
    const list = h('ul', { class: 'hm-checks2 bwar-items', id: 'bwArrItems' }, ...m.items.map((it) => {
      const scn = it.sec && bySec.get(it.sec);
      const vs = it.act && scn && !t ? arrVariants(scn, it.act) : [];
      return h('li', { class: 'k-' + it.kind, 'data-sec': it.sec || '' }, h('span', { class: 'ck' }, CK_ICON[it.kind] || '•'),
        h('div', {}, it.text, it.hint ? h('small', {}, it.hint) : null,
          vs.length ? h('span', { class: 'bwar-acts' }, ...vs.map((v) => h('button', { type: 'button', class: 'btn btn-small', 'data-arrv': v.label, title: v.why, onclick: () => startArr(scn, v) }, `▶ ${v.label}`))) : null));
    }));
    const todo = h('section', { class: 'bwar-card' }, h('div', { class: 'bwar-head' }, h('b', {}, 'À travailler'), h('span', { class: 'bh-info' }, `${m.items.filter((x) => x.kind === 'warn').length} point(s)`)), list);
    const keep = $('#bwArr');
    const top = keep ? keep.scrollTop : 0;
    const content = h('div', { class: 'bwar', id: 'bwArr' }, energy, arrAbBar(), movesCard(res), h('div', { class: 'bwar-cols' }, who, todo));
    box.classList.remove('bw-split');
    box.replaceChildren(content);
    content.scrollTop = top;
  }

  /*
   * Mise en page : une frise à trois lignes (Scènes, Effets, Percussions), les ronds entre deux scènes = les transitions,
   * puis un seul panneau qui montre ce qu'on a cliqué : une transition (S.wiz.fxSel = indice de la jonction) ou une scène
   * (S.wiz.fxScn = sa section : le jeu du musicien Effets et les boucles du Percussionniste dans cette scène).
   */
  function renderFx() {
    const { cols, res } = wizSong();
    const box = $('#bandWiz');
    if (!res) return box.replaceChildren(h('p', { class: 'dlg-hint' }, 'Cette inspiration n’a pas de plan de chanson.'));
    const joins = fxJoins(res);
    const keep = $('#bwFx');
    const top = keep ? keep.scrollTop : 0;
    const fz = keep && $('.fx-frieze', keep);
    const left = fz ? fz.scrollLeft : 0;
    const withFx = hasRole('fx');
    const withPerc = hasRole('perc');
    if (S.wiz.fxScn && !res.scenes.some((x) => x.sec === S.wiz.fxScn)) S.wiz.fxScn = null;
    const scn = S.wiz.fxScn ? res.scenes.find((x) => x.sec === S.wiz.fxScn) : null;
    const sel = !scn && joins.length ? fxSel(joins) : null;
    const pickScene = (sec) => ((S.wiz.fxScn = sec), renderWiz());

    // ---- frise : trois lignes alignées, la même largeur par bloc
    const blocks = res.song.map((b) => ({ b, sc: res.scenes.find((x) => x.id === b.scene) }));
    const flex = (sc, b) => `flex:${sc.bars * b.repeat} 0 88px`;
    const lane = (cls, label, tip, cell) => {
      const row = h('div', { class: 'fx-lane ' + cls }, h('div', { class: 'fx-lh' }, h('b', {}, label), tip ? SS.helpTip(tip, label) : null));
      blocks.forEach(({ b, sc }, i) => {
        if (i) {
          if (cls === 'fx-l-scn') {
            const j = joins[i - 1];
            const e = fxEff(j);
            const n = fxCount(e, withFx);
            const r = n ? fxRecipeOf(e, withFx) : null;
            const name = r ? FX_RECIPES.find((x) => x[0] === r)[1] : n ? 'Sur mesure' : 'Aucune';
            const on = !!sel && sel.i === j.i;
            row.append(h('div', { class: 'fx-tm' }, h('button', { type: 'button', class: (n ? 'has' : '') + (on ? ' sel' : ''), 'data-j': j.i, 'aria-pressed': String(on), title: `${j.from.name} → ${j.to.name} : ${name}${n ? ` (${n} effet${n > 1 ? 's' : ''})` : ''}`, onclick: () => ((S.wiz.fxSel = j.i), (S.wiz.fxScn = null), renderWiz()) }, n ? String(n) : '+')));
          } else row.append(h('div', { class: 'fx-tm' }));
        }
        row.append(cell(sc, b, i));
      });
      return row;
    };
    const isScn = (sc) => !!scn && scn.sec === sc.sec;
    const sceneLane = lane('fx-l-scn', 'Scènes', null, (sc, b) =>
      h('button', { type: 'button', class: 'fx-block' + (isScn(sc) ? ' sel' : ''), 'data-sec': sc.sec, style: `--c:${secColor(sc.sec)};${flex(sc, b)}`, title: `Régler « ${sc.name} »`, onclick: () => pickScene(sc.sec) }, h('b', {}, sc.name), h('small', {}, `${sc.bars * b.repeat} mes.`)));
    const sp = withFx && SS.bandSong.withSceneFx(specEff(), S.wiz.parts);
    const fxLane = withFx
      ? lane('fx-l-fx', 'Effets', 'Le musicien Effets : ce qu’il joue dans chaque scène (ambiance, montée, descente ou rien). Clique une scène pour le régler.', (sc, b) => {
          const mode = (sp.sections[sc.sec] || {}).fx || 'none';
          const nm = FX_SCENE_ROLES.find((x) => x[0] === mode)[1];
          return h('button', { type: 'button', class: `fx-lc fx-m-${mode}` + (isScn(sc) ? ' sel' : ''), 'data-sec': sc.sec, style: flex(sc, b), title: `Effets dans « ${sc.name} » : ${nm}`, onclick: () => pickScene(sc.sec) }, mode === 'none' ? '—' : h('span', {}, nm));
        })
      : h('div', { class: 'fx-lane fx-l-fx' }, h('div', { class: 'fx-lh' }, h('b', {}, 'Effets')),
          h('div', { class: 'fx-lmiss', id: 'fxMissScn' }, h('span', {}, 'Pas de musicien Effets'), SS.helpTip('Il joue les ambiances, montées et descentes des scènes, et les montées, cymbales, impacts et descentes des transitions, sur sa propre piste.', 'Effets'),
            h('button', { type: 'button', class: 'btn btn-small', id: 'fxAddFx2', disabled: !BG().canAdd(group()) || null, onclick: () => fxAddMember('fx') }, '+ Ajouter un musicien Effets')));
    const P = fxPercModel(cols);
    const percLane = withPerc
      ? lane('fx-l-perc', 'Percussions', 'Le Percussionniste : des boucles d’ambiance (shaker, conga, tom) sur sa propre piste. Clique une scène pour choisir celles qui jouent.', (sc, b) => {
          const on = SS.bandSong.PERC_LOOPS.filter((lp) => P.has(lp) && P.on(sc, lp));
          return h('button', { type: 'button', class: 'fx-lc fx-lperc' + (on.length ? '' : ' none') + (isScn(sc) ? ' sel' : ''), 'data-sec': sc.sec, style: flex(sc, b), title: `Percussions dans « ${sc.name} »`, onclick: () => pickScene(sc.sec) }, ...(on.length ? on.map((lp) => h('span', {}, lp.name)) : ['—']));
        })
      : h('div', { class: 'fx-lane fx-l-perc' }, h('div', { class: 'fx-lh' }, h('b', {}, 'Percussions')),
          h('div', { class: 'fx-lmiss', id: 'fxMissPerc' }, h('span', {}, 'Pas de Percussionniste'), SS.helpTip('Ses boucles d’ambiance (shaker, conga, tom) sortent sur sa propre piste, dont le volume se règle dans Mix.', 'Percussionniste'),
            h('button', { type: 'button', class: 'btn btn-small', id: 'fxAddPerc', disabled: !BG().canAdd(group()) || null, onclick: () => fxAddMember('perc') }, '+ Ajouter un Percussionniste')));
    const frieze = h('div', { class: 'fx-frieze', role: 'group', 'aria-label': 'Frise de la chanson' }, sceneLane, fxLane, percLane);

    // ---- panneau du bas
    let panel;
    if (scn) panel = fxScenePanel(scn, res, withFx, withPerc, P);
    else if (sel) panel = fxJunctionPanel(sel, joins, withFx);
    else panel = h('section', { class: 'bw-card fx-card', id: 'fxTrans' }, h('p', { class: 'dlg-hint' }, 'Il faut au moins deux scènes dans l’arrangement pour régler une transition.'));
    const root = h('div', { class: 'bwc fx', id: 'bwFx' }, h('div', { class: 'bw-lbl' }, 'Frise de la chanson', SS.helpTip('Les scènes dans l’ordre, avec ce que jouent le musicien Effets et le Percussionniste. Clique une scène pour la régler, ou un rond entre deux scènes pour régler la transition.', 'Frise de la chanson')), frieze, panel);
    box.replaceChildren(root);
    root.scrollTop = top;
    frieze.scrollLeft = left;
    const sb = frieze.querySelector('.fx-tm .sel, .fx-block.sel');
    if (sb && !left) frieze.scrollLeft = Math.max(0, sb.offsetLeft - frieze.clientWidth / 2); // le choix au milieu de la frise (défilement horizontal seulement)
  }

  /** Panneau d'une transition : recettes, aperçu, les six effets ajoutés, les procédés d'écriture repliés. */
  function fxJunctionPanel(sel, joins, withFx) {
    const e = fxEff(sel);
    const prevBars = sel.from.bars;
    const J = (S.wiz.fx && S.wiz.fx.junctions) || {};
    const kind = kindOf(sel.to.sec);
    const dropWord = FX_DROPS[kind.match(FX_DROP) ? kind.match(FX_DROP)[1] : 'drop'] || 'drops';
    const targets = joins.filter((j) => j.key !== sel.key && isDropSec(j.to.sec));
    const same = new Set(targets.map((j) => j.key)).size;
    const seg = (id, items, active, onpick) =>
      h('span', { class: 'segmented fx-seg', id, role: 'group' }, ...items.map(([v, label, dis]) => h('button', { type: 'button', 'data-v': String(v), 'aria-pressed': String(active === v), disabled: dis || null, onclick: () => onpick(v) }, label)));
    const lbl = (t) => h('span', { class: 'bw-lbl' }, t);
    const switchBtn = (k, on, set) => h('button', { type: 'button', class: 'fx-sw' + (on ? ' on' : ''), id: `fxon-${k}`, role: 'switch', 'aria-checked': String(on), 'aria-label': FX_ROWS.find((r) => r[0] === k)[1], onclick: () => set(!on) }, '');
    const near = (list, v) => list.filter((n) => n <= v).pop() || list[0]; // la longueur proposée la plus proche, par défaut
    const rowOf = ([k, name, sub]) => {
      const e1 = e[k];
      if (FX_NEEDS[k] && !withFx) return null;
      const on = fxOnOf(e, k);
      let set = (v) => fxSet(sel.key, k, { on: v });
      let ctl = [];
      if (k === 'riser') {
        const lens = [4, 8, 16];
        ctl = [
          lbl('Longueur'),
          seg('fxlen-riser', lens.map((n) => [n, `${n} mes.`, n > prevBars]), near(lens.filter((n) => n <= prevBars), e1.len), (v) => fxSet(sel.key, 'riser', { on: true, len: v })),
          lbl('Filtre'),
          h('select', { id: 'fxfilter-riser', 'aria-label': 'Filtre de la montée de bruit', onchange: (ev) => fxSet(sel.key, 'riser', { filter: ev.target.value }) }, ...FX_FILTERS.map(([v, t]) => h('option', { value: v, selected: e1.filter === v }, t))),
        ];
      } else if (k === 'hp') {
        const val = Math.max(200, Math.min(4000, e1.freq));
        const out = h('b', { class: 'fx-num', id: 'fxhp-out' }, `${val} Hz`);
        ctl = [
          lbl('Jusqu’à'),
          h('input', { type: 'range', id: 'fxhp-freq', min: 200, max: 4000, step: 10, value: val, 'aria-label': 'Fréquence finale du passe-haut', oninput: (ev) => (out.textContent = `${ev.target.value} Hz`), onchange: (ev) => fxSet(sel.key, 'hp', { on: true, freq: +ev.target.value }) }),
          out,
        ];
      } else if (k === 'rev') {
        ctl = [lbl('Longueur'), seg('fxlen-rev', [[BEAT(), '1 temps'], [SPB(), '1 mesure'], [2 * SPB(), '2 mesures', prevBars < 2]], e1.len, (v) => fxSet(sel.key, 'rev', { on: true, len: v }))];
      } else if (k === 'gap') {
        set = (v) => fxSet(sel.key, 'gap', { len: v ? 4 : 0 });
        ctl = [seg('fxgap', [[0, 'Aucun'], [BEAT(), '1 temps'], ...(SPB() / BEAT() > 2 ? [[2 * BEAT(), '2 temps']] : []), [SPB(), '1 mesure']], e1.len, (v) => fxSet(sel.key, 'gap', { len: v }))];
      } else if (k === 'impact') {
        const out = h('b', { class: 'fx-num', id: 'fxlevel-out' }, `${Math.round(e1.level * 100)} %`);
        ctl = [
          h('select', { id: 'fxtype-impact', 'aria-label': 'Type d’impact', onchange: (ev) => fxSet(sel.key, 'impact', { on: true, type: ev.target.value }) }, ...FX_IMPACTS.map(([v, t]) => h('option', { value: v, selected: e1.type === v }, t))),
          lbl('Niveau'),
          h('input', { type: 'range', id: 'fxlevel-impact', min: 0.2, max: 1, step: 0.05, value: e1.level, 'aria-label': 'Niveau de l’impact', oninput: (ev) => (out.textContent = `${Math.round(ev.target.value * 100)} %`), onchange: (ev) => fxSet(sel.key, 'impact', { on: true, level: +ev.target.value }) }),
          out,
        ];
      } else if (k === 'down') {
        ctl = [lbl('Longueur'), seg('fxlen-down', [[2, '2 mes.'], [4, '4 mes.']], e1.len, (v) => fxSet(sel.key, 'down', { on: true, len: v }))];
      } else if (k === 'retrait') {
        ctl = [lbl('Longueur'), seg('fxlen-retrait', [[1, '1 mes.'], [2, '2 mes.', prevBars < 2]], e1.len, (v) => fxSet(sel.key, 'retrait', { on: true, len: v }))];
      } else if (k === 'frag') {
        ctl = prevBars < 2 ? [lbl('Il faut une scène d’au moins 2 mesures')] : [];
      } else if (k === 'pedal') {
        ctl = [
          lbl('Longueur'),
          seg('fxlen-pedal', [[2, '2 mes.', prevBars < 2], [4, '4 mes.', prevBars < 4]], e1.len, (v) => fxSet(sel.key, 'pedal', { on: true, len: v })),
          lbl('Note'),
          h('select', { id: 'fxnote-pedal', 'aria-label': 'Note de la pédale', onchange: (ev) => fxSet(sel.key, 'pedal', { on: true, note: ev.target.value }) }, ...[['dom', 'Dominante (Ve degré)'], ['tonic', 'Tonique']].map(([v, t]) => h('option', { value: v, selected: e1.note === v }, t))),
        ];
      } else if (k === 'widen') {
        ctl = [lbl('Longueur'), seg('fxlen-widen', [[2, '2 mes.', prevBars < 2], [4, '4 mes.', prevBars < 4]], e1.len, (v) => fxSet(sel.key, 'widen', { on: true, len: v }))];
      } else if (k === 'susp') {
        ctl = [lbl('Retard'), seg('fxlen-susp', [[BEAT(), '1 temps'], [2 * BEAT(), '2 temps']], e1.len, (v) => fxSet(sel.key, 'susp', { on: true, len: v }))];
      }
      return h('div', { class: 'fx-row' + (on ? '' : ' off'), id: `fxrow-${k}`, 'data-k': k },
        h('div', { class: 'fx-nm' }, switchBtn(k, on, set), h('b', {}, name), sub ? SS.helpTip(sub, name) : null),
        h('div', { class: 'fx-opt' }, ...ctl));
    };
    const sound = FX_ROWS.filter((r) => !FX_WRITE.includes(r[0])).map(rowOf).filter(Boolean);
    const write = FX_ROWS.filter((r) => FX_WRITE.includes(r[0])).map(rowOf);
    const nWrite = FX_WRITE.filter((k) => e[k].on).length;
    const miss = withFx
      ? null
      : h('div', { class: 'fx-miss', id: 'fxMissFx' },
          h('p', {}, h('b', {}, 'Pas de musicien Effets dans ce groupe.'), SS.helpTip('Sans lui, pas de montée de bruit, de cymbale inversée, d’impact ni de descente : il joue ces effets sur sa propre piste.', 'Effets')),
          h('button', { type: 'button', class: 'btn btn-small', id: 'fxAddFx', disabled: !BG().canAdd(group()) || null, title: BG().canAdd(group()) ? null : 'Le groupe est complet (10 musiciens)', onclick: () => fxAddMember('fx') }, '+ Ajouter un musicien Effets'));
    const details = h('details', { class: 'fx-write', open: S.wiz.fxWriteOpen || nWrite > 0 || null, ontoggle: (ev) => (S.wiz.fxWriteOpen = ev.target.open) },
      h('summary', { id: 'fxWriteHead' }, h('b', {}, 'Les musiciens changent leur jeu'), SS.helpTip('Procédés d’écriture (T01–T05) : au lieu d’ajouter un son, les parties elles-mêmes sont réécrites juste avant ou au début de la scène.', 'Les musiciens changent leur jeu'), h('small', {}, nWrite ? `${nWrite} actif${nWrite > 1 ? 's' : ''}` : 'aucun actif')),
      ...write);
    // recettes
    const cur = fxRecipeOf(e, withFx);
    const plan = fxRecipeOf(SS.bandSong.junctionEff(SS.bandSong.withSceneFx(specEff(), S.wiz.parts), sel.from.sec, sel.to.sec, null), withFx);
    const recipes = h('div', { class: 'fx-recipes', id: 'fxRecipes', role: 'group', 'aria-label': 'Recette de la transition' },
      ...FX_RECIPES.map(([id, name, sub, on]) => h('button', { type: 'button', class: 'fx-rc', 'data-r': id, 'aria-pressed': String(cur === id), disabled: (!withFx && id !== 'none' && Object.keys(on).every((k) => FX_NEEDS[k])) || null, title: withFx ? null : 'Il faut un musicien Effets pour certains de ces effets', onclick: () => fxApplyRecipe(sel.key, e, id, prevBars) },
        h('b', {}, name, plan === id ? h('span', { class: 'fx-plan', title: 'Ce que fait le plan de l’inspiration' }, 'plan') : null), h('small', {}, sub))),
      h('span', { class: 'fx-rc custom', 'data-r': 'custom', 'aria-pressed': String(!cur) }, h('b', {}, 'Sur mesure'), h('small', {}, 'Tes réglages')));
    const joinBtn = h('button', { type: 'button', class: 'btn btn-small', id: 'fxJListen', 'data-key': sel.key, onclick: () => (L.junc === sel.key && L.mode ? stopListen() : listenJunction(sel)) }, L.junc === sel.key && L.mode ? '■ Arrêter' : '▶ Écouter le passage');
    const copied = h('span', { class: 'fx-copied', id: 'fxCopied', 'aria-live': 'polite' }, '');
    return h('section', { class: 'bw-card fx-card', id: 'fxTrans', style: '--c:#7a8a99' },
      h('div', { class: 'fx-head' },
        h('h3', { class: 'bw-ctitle' }, h('b', {}, `${sel.from.name} → ${sel.to.name}`), h('small', {}, ` mesure ${sel.at + 1}`)),
        copied,
        J[sel.key] ? h('button', { type: 'button', class: 'btn btn-small', id: 'fxReset', title: 'Revient à ce que fait le plan pour cette transition', onclick: () => { delete fxState().junctions[sel.key]; fxChanged(); } }, '↺ Comme le plan') : null,
        h('button', { type: 'button', class: 'btn btn-small', id: 'fxCopy', disabled: !same || null, title: same ? `Copie ces réglages vers ${same} autre${same > 1 ? 's' : ''} transition${same > 1 ? 's' : ''} qui entre${same > 1 ? 'nt' : ''} dans un ${dropWord.replace(/s$/, '')}` : 'Aucune autre transition vers un drop', onclick: () => {
          const f = fxState();
          const Js = (f.junctions = f.junctions || {});
          const done = new Set();
          targets.forEach((t) => {
            if (done.has(t.key)) return;
            done.add(t.key);
            Js[t.key] = JSON.parse(JSON.stringify({ ...e, riser: { ...e.riser, len: Math.min(e.riser.len, t.from.bars) } }));
          });
          fxChanged();
          const c = $('#fxCopied');
          if (c) c.textContent = `Copié vers ${done.size} transition${done.size > 1 ? 's' : ''}`;
        } }, `Copier vers les autres ${dropWord}`),
        joinBtn),
      h('div', { class: 'fx-rlbl' }, h('span', { class: 'bw-lbl' }, 'Recette'), SS.helpTip('Une recette allume plusieurs effets d’un coup. Allume ou éteins ensuite chaque effet à la main : la recette devient « Sur mesure ».', 'Recette')),
      recipes,
      h('div', { class: 'fx-jcols' },
        h('div', { class: 'fx-jpv' }, fxPreview(e, prevBars, withFx, sel.to.name)),
        h('div', { class: 'fx-jlist' },
          h('div', { class: 'fx-rlbl' }, h('span', { class: 'bw-lbl' }, 'Sons ajoutés'), SS.helpTip('Joués par le musicien Effets sur sa piste ; le filtre et le silence agissent sur tout le mix.', 'Sons ajoutés')),
          miss, ...sound, details)));
  }

  /** Boucles du Percussionniste : pièces présentes dans son kit, boucle jouée dans une scène (réglage, sinon le plan). */
  function fxPercModel(cols) {
    const loops = ((S.wiz.fx && S.wiz.fx.perc) || {}).loops || {};
    const pcols = (lp) => cols.filter((c) => c.role === 'perc' && c.o.sound === lp.piece);
    const actual = (sc, lp) => pcols(lp).some((c) => ((sc.data[c.id] || {}).steps || []).some((v) => v > 0));
    return {
      has: (lp) => pcols(lp).length > 0,
      on: (sc, lp) => (loops[sc.sec] && typeof loops[sc.sec][lp.id] === 'boolean' ? loops[sc.sec][lp.id] : actual(sc, lp)),
    };
  }

  /* ---------- Panneau d'une scène : musicien Effets et Percussionniste ----------
   * Ce que joue la piste Effets dans la scène, hors transitions : parts[section].fx (voir withSceneFx dans js/bandsong.js).
   * Sans réglage, c'est le rôle du plan (sec.fx). Une montée de scène règle aussi la montée de bruit de la jonction qui en sort,
   * une descente l'impact de celle qui y entre : ce sont les mêmes notes, réglées à un seul endroit.
   * Percussions : S.wiz.fx.perc = { style (toute la chanson), loops: { section: { sh, cg, tom } } }.
   */
  const FX_SCENE_ROLES = [
    ['swell', 'Ambiance', 'Un souffle filtré, noyé de reverb, qui remplit l’espace'],
    ['riser', 'Montée', 'Un souffle qui monte et s’éclaircit jusqu’à la scène suivante'],
    ['down', 'Descente', 'Un souffle qui retombe juste après le premier temps'],
    ['none', 'Rien', 'Le musicien Effets se tait (les effets de transition jouent quand même)'],
  ];
  const FX_SCENE_COLOR = { swell: '#6fa8c9', riser: '#e8b04a', down: '#c77dff', none: '#5a5a66' };
  function fxSceneSet(sec, patch) {
    putPart(sec, 'fx', patch);
    fxChanged();
  }
  function fxScenePanel(sc, res, withFx, withPerc, P) {
    const lbl = (t) => h('span', { class: 'bw-lbl' }, t);
    const seg = (id, items, active, onpick) =>
      h('span', { class: 'segmented fx-seg', id, role: 'group' }, ...items.map(([v, label, dis]) => h('button', { type: 'button', 'data-v': String(v), 'aria-pressed': String(active === v), disabled: dis || null, onclick: () => onpick(v) }, label)));
    let at = 0;
    for (const b of res.song) {
      if (b.scene === sc.id) break;
      at += res.scenes.find((x) => x.id === b.scene).bars * b.repeat;
    }
    // musicien Effets
    let fxBlk;
    if (!withFx) {
      fxBlk = h('div', { class: 'fx-blk fx-miss', id: 'fxMissFx' }, h('p', {}, h('b', {}, 'Pas de musicien Effets dans ce groupe.')),
        h('button', { type: 'button', class: 'btn btn-small', id: 'fxAddFx', disabled: !BG().canAdd(group()) || null, onclick: () => fxAddMember('fx') }, '+ Ajouter un musicien Effets'));
    } else {
      const plan = (specEff().sections[sc.sec] || {}).fx || 'none';
      const own = (S.wiz.parts[sc.sec] && S.wiz.parts[sc.sec].fx) || {};
      const mode = own.mode || plan;
      const lv = own.level == null ? 1 : own.level;
      const touched = Object.keys(own).length > 0;
      const roles = h('span', { class: 'segmented fx-seg fx-roles', id: `fxscn-${sc.sec}`, role: 'group', 'aria-label': `Rôle du musicien Effets dans « ${sc.name} »` },
        ...FX_SCENE_ROLES.map(([v, label, tip]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(mode === v), title: tip, style: `--rc:${FX_SCENE_COLOR[v]}`, onclick: () => fxSceneSet(sc.sec, { mode: v === plan ? undefined : v }) }, label)));
      let opts = [];
      if (mode === 'swell') {
        const ev = [[1, 'Chaque mesure'], [2, 'Toutes les 2'], [4, 'Toutes les 4'], [sc.bars, 'Tenue']].filter(([v], i, a) => v <= sc.bars && a.findIndex((x) => x[0] === v) === i);
        opts = [h('div', { class: 'fx-sopt' }, lbl('Rythme'), seg(`fxscn-every-${sc.sec}`, ev, Math.min(own.every || 4, sc.bars), (v) => fxSceneSet(sc.sec, { every: v === 4 ? undefined : v }))),
          h('div', { class: 'fx-sopt' }, lbl('Couleur'), seg(`fxscn-color-${sc.sec}`, [['dark', 'Sombre'], ['bright', 'Claire']], own.color || 'dark', (v) => fxSceneSet(sc.sec, { color: v === 'dark' ? undefined : v })))];
      } else if (mode === 'riser') {
        const lens = [4, 8, 16, 32].filter((n) => n <= sc.bars);
        const cur = Math.min(own.len || sc.bars, sc.bars);
        opts = [h('div', { class: 'fx-sopt' }, lbl('Longueur'), seg(`fxscn-len-${sc.sec}`, [...lens.filter((n) => n < sc.bars).map((n) => [n, `${n} mes.`]), [sc.bars, 'Toute la scène']], cur, (v) => fxSceneSet(sc.sec, { len: v >= sc.bars ? undefined : v }))),
          h('div', { class: 'fx-sopt' }, lbl('Filtre'), seg(`fxscn-filter-${sc.sec}`, FX_FILTERS.map(([v, t]) => [v, t.replace(' qui s’ouvre', '')]), own.filter || 'lp', (v) => fxSceneSet(sc.sec, { filter: v === 'lp' ? undefined : v })))];
      } else if (mode === 'down') {
        opts = [h('div', { class: 'fx-sopt' }, lbl('Longueur'), seg(`fxscn-dlen-${sc.sec}`, [[1, '1 mes.'], [2, '2 mes.'], [4, '4 mes.', sc.bars < 4]], own.dlen || 2, (v) => fxSceneSet(sc.sec, { dlen: v === 2 ? undefined : v })))];
      }
      const out = h('b', { class: 'fx-num' }, `${Math.round(lv * 100)} %`);
      const level = mode === 'none' ? null : h('div', { class: 'fx-sopt fx-lv' }, lbl('Niveau'),
        h('input', { type: 'range', id: `fxscn-level-${sc.sec}`, min: 0.2, max: 1.5, step: 0.05, value: lv, 'aria-label': `Niveau du musicien Effets dans « ${sc.name} »`, oninput: (e) => (out.textContent = `${Math.round(e.target.value * 100)} %`), onchange: (e) => fxSceneSet(sc.sec, { level: +e.target.value === 1 ? undefined : +e.target.value }) }), out);
      const undo = touched
        ? h('span', { class: 'fx-chg' }, `retouché (plan : ${FX_SCENE_ROLES.find((x) => x[0] === plan)[1]}) `, h('button', { type: 'button', class: 'fx-undo', title: 'Revient au jeu du plan', onclick: () => { const p = { ...(S.wiz.parts[sc.sec] || {}) }; delete p.fx; S.wiz.parts[sc.sec] = p; tidy(sc.sec); fxChanged(); } }, '↺'))
        : h('small', {}, 'plan de l’inspiration');
      fxBlk = h('div', { class: 'fx-blk fx-srow' + (mode === 'none' ? ' off' : ''), id: 'fxScenes', 'data-sec': sc.sec },
        h('h4', {}, h('i', { style: 'background:#6fa8c9' }), h('b', {}, 'Musicien Effets'), SS.helpTip('Ce qu’il joue pendant la scène, en dehors des transitions : un souffle d’ambiance, une montée vers la scène suivante, une retombée après le premier temps, ou rien.', 'Musicien Effets'), h('span', { class: 'spacer' }), undo),
        roles, ...opts, level);
    }
    // Percussionniste
    let percBlk;
    if (!withPerc) {
      percBlk = h('div', { class: 'fx-blk fx-miss' }, h('p', {}, h('b', {}, 'Pas de Percussionniste dans ce groupe.')),
        h('button', { type: 'button', class: 'btn btn-small', id: 'fxAddPerc2', disabled: !BG().canAdd(group()) || null, onclick: () => fxAddMember('perc') }, '+ Ajouter un Percussionniste'));
    } else {
      const perc = (S.wiz.fx && S.wiz.fx.perc) || {};
      const addPiece = (lp) => {
        const mu = musicians().find((m) => m.role === 'perc');
        const pc = mu && musState()[mu.id].pieces.find((q) => q.piece.split('@')[0] === lp.piece);
        if (pc) pc.on = true;
        else if (mu) musState()[mu.id].pieces.push({ piece: lp.piece, on: true });
        if (S.wiz.mix) mixSync();
        dropListen();
        renderWiz();
        draftSoon();
      };
      const chips = SS.bandSong.PERC_LOOPS.map((lp) => {
        if (!P.has(lp)) return h('button', { type: 'button', class: 'fx-addp', 'data-loop': lp.id, title: 'Cette pièce n’est pas dans le kit du Percussionniste', onclick: () => addPiece(lp) }, `+ ${lp.name}`);
        const v = P.on(sc, lp);
        return h('button', { type: 'button', class: 'fx-cb' + (v ? ' on' : ''), 'data-loop': lp.id, 'data-sec': sc.sec, 'aria-pressed': String(v), title: lp.sub, onclick: () => {
          const f = fxState();
          const Pp = (f.perc = f.perc || {});
          const Lp = (Pp.loops = Pp.loops || {});
          (Lp[sc.sec] = Lp[sc.sec] || {})[lp.id] = !v;
          fxChanged();
        } }, lp.name);
      });
      percBlk = h('div', { class: 'fx-blk', id: 'fxPerc' },
        h('h4', {}, h('i', { style: 'background:var(--perc)' }), h('b', {}, 'Percussionniste'), SS.helpTip('Des boucles d’ambiance jouées par le Percussionniste sur sa propre piste. Allume celles qui jouent dans cette scène ; le style vaut pour toute la chanson, le volume se règle dans Mix.', 'Percussionniste')),
        h('div', { class: 'fx-chips' }, ...chips),
        h('div', { class: 'fx-sopt' }, lbl('Style (toute la chanson)'),
          h('select', { id: 'fxPercStyle', 'aria-label': 'Style des percussions', onchange: (ev) => { const Pp = (fxState().perc = fxState().perc || {}); Pp.style = ev.target.value; fxChanged(); } }, ...SS.bandSong.PERC_STYLES.map((s) => h('option', { value: s.id, selected: (perc.style || 'techno') === s.id }, s.name)))));
    }
    const playing = L.mode === 'scene' && L.scene === sc.id;
    return h('section', { class: 'bw-card fx-card fx-scn', id: 'fxScene', 'data-sec': sc.sec, style: `--c:${secColor(sc.sec)}` },
      h('div', { class: 'fx-head' },
        h('h3', { class: 'bw-ctitle' }, h('b', {}, sc.name), h('small', {}, ` ${sc.bars} mesures · à partir de la mesure ${at + 1}`)),
        h('button', { type: 'button', class: 'btn btn-small', id: 'fxSceneListen', 'data-scene': sc.id, onclick: () => (playing ? stopListen() : listenScene(sc.id)) }, playing ? '■ Arrêter' : '▶ Écouter la scène')),
      h('div', { class: 'fx-scols' }, fxBlk, percBlk));
  }

  /** Une partie de scène (données du projet d'écoute) réduite à `bars` mesures à partir de la mesure `from`. */
  function sliceListenScene(sc, from, bars, id) {
    const a = from * SPB();
    const b = (from + bars) * SPB();
    const data = {};
    Object.entries(sc.data).forEach(([tid, d]) => {
      const o = {};
      if (d.steps) {
        o.steps = d.steps.slice(a, b);
        while (o.steps.length < bars * SPB()) o.steps.push(0);
        ['rat', 'cond'].forEach((f) => d[f] && (o[f] = Object.fromEntries(Object.entries(d[f]).filter(([s]) => +s >= a && +s < b).map(([s, v]) => [+s - a, v]))));
      }
      if (d.events)
        o.events = d.events
          .filter((e) => e.step < b && e.step + e.len > a)
          .map((e) => ({ ...e, step: Math.max(0, e.step - a), len: Math.min(e.step + e.len, b) - Math.max(e.step, a) }));
      if (d.auto) {
        o.auto = {};
        Object.entries(d.auto).forEach(([param, lane]) => {
          const pts = Object.entries(lane).map(([s, v]) => [+s, v]).sort((p, q) => p[0] - q[0]);
          const out = { 0: SS.bandSong.autoAt(pts, a) };
          pts.forEach(([s, v]) => s > a && s < b - 1 && (out[s - a] = v));
          out[bars * SPB() - 1] = SS.bandSong.autoAt(pts, b - 1);
          o.auto[param] = out;
        });
      }
      data[tid] = o;
    });
    return { id, name: sc.name, bars, key: sc.key, data };
  }
  /** Écoute d'une jonction, en boucle : les dernières mesures de la scène d'avant, puis les premières de la suivante. */
  function listenJunction(j) {
    const { cols, res } = wizSong();
    if (!res || !j) return;
    stopListen();
    dropListen();
    const proj = buildListen(cols, res);
    L.proj = proj;
    L.sig = S.wiz.sig;
    L.mixSig = mixSig();
    applyListenMutes();
    const a = proj.scenes.find((x) => x.id === j.from.id);
    const b = proj.scenes.find((x) => x.id === j.to.id);
    const lead = Math.min(a.bars, 4);
    const tail = Math.min(b.bars, 4);
    const sa = sliceListenScene(a, a.bars - lead, lead, 'junc·a');
    const sb = sliceListenScene(b, 0, tail, 'junc·b');
    proj.scenes = [sa, sb];
    proj.song = [{ scene: sa.id, repeat: 1 }, { scene: sb.id, repeat: 1 }];
    proj.songLoop = true;
    SS.loadScene(proj, sa.id, { commit: false });
    L.junc = j.key;
    L.mode = 'song';
    L.block = 0;
    L.scene = sa.id;
    markListen();
    noteListen(proj, `jonction ${a.name || a.id} → ${b.name || b.id} en boucle`);
    SS.audio.start(() => proj, onListenStep, {
      song: {
        index: 0,
        onBlock: (i) => SS.loadScene(proj, proj.song[i].scene, { commit: false }),
        onBlockVisible: (i) => {
          L.block = i;
          L.scene = proj.song[i].scene;
          L.step = -1;
          markListen();
        },
        onEnd: stopListen,
      },
    });
  }

  /* ---------- Écoute dans l'assistant ----------
   * La chanson de la vue session est jouée telle qu'elle sera créée : pistes, scènes, mixage et mastering
   * automatiques, sur un projet temporaire (rien n'est écrit dans la chanson). Clic sur une scène : elle tourne
   * en boucle ; « Écouter la chanson » ou un bloc du bandeau : l'arrangement à partir de ce bloc.
   * Muet / Solo et volume (étape Mélodie) : par colonne, comme sur une console.
   */
  const L = { proj: null, sig: null, mixSig: null, junc: null, pre: false, mode: null, scene: null, sec: null, block: -1, step: -1, paused: false };
  const LID = (id) => 'bw·' + id; // identifiants des pistes d'écoute : jamais ceux de la chanson

  /** Journal de débogage (js/audiowatch.js) : d'où vient le projet d'écoute qui va jouer. */
  function noteListen(proj, lecture) {
    const W = SS.audioWatch;
    if (!W || !W.setOrigin || !proj) return;
    const ed = app.project();
    const p = preset();
    W.setOrigin(proj, {
      kind: 'écoute de l\'assistant « Nouvelle chanson » (projet temporaire, rien n\'est écrit dans la chanson)',
      detail: {
        lecture,
        démarche: S.mode === 'cover' ? `reprise « ${(S.cover && S.cover.title) || '?'} »` : 'création',
        style: S.styleId,
        inspiration: p ? `${p.id} (« ${p.song} »${p.artist ? ', ' + p.artist : ''})` : S.presetId,
        étape: S.wiz ? S.wiz.step : null,
        assistant: S.wiz && S.wiz.fresh ? 'ouvert sur une chanson vide' : 'ouvert sur la chanson en cours',
        chansonÉditeur: ed ? `« ${ed.title} » [${ed.id}], ${ed.tracks.length} piste(s)` : null,
        pistesÉcoute: proj.tracks.length,
        pistesMuettes: proj.tracks.filter((t) => t.mute).length || null,
      },
    });
  }
  /** Ligne « ASSIST » du journal de débogage : ouverture, reprise de l'assistant. */
  const noteWizard = (text) => SS.audioWatch && SS.audioWatch.log && SS.audioWatch.log('ASSIST', text);

  /** Projet d'écoute : construit comme « Créer la chanson » (main.js, addBandSong), recalculé si la chanson change. */
  function listenProject() {
    const { cols, res } = wizSong();
    if (!res) return null;
    if (L.junc) dropListen(); // le projet d'écoute était celui d'une jonction
    if (S.wiz.mix) mixSync(); // l'étape Mix a été visitée : son réglage s'entend aussi aux autres étapes
    if (L.proj && L.sig === S.wiz.sig) {
      if (L.mixSig !== mixSig()) liveMix();
      if (L.moveSig !== moveSig()) syncMoves();
      return L.proj;
    }
    dropListen();
    L.proj = buildListen(cols, res);
    L.sig = S.wiz.sig;
    L.moveSig = moveSig();
    L.mixSig = mixSig();
    applyListenMutes();
    return L.proj;
  }

  /** Construit le projet d'écoute (sans le déclarer) : les pistes, les scènes, le mixage automatique, puis le mix de l'étape Mix. */
  function buildListen(cols, res) {
    const p = preset();
    const proj = SS.newProject();
    // projet temporaire (jamais enregistré) : un titre qui le distingue de la chanson dans le rapport Diagnostic
    proj.title = `Écoute de l'assistant${p && p.song ? ` (dans l'esprit de ${p.song})` : ''}`;
    proj.tempo = tempo();
    proj.timeSig = sigOf().split('/').map(Number);
    const levelKeys = new Map();
    proj.tracks = cols.map((c) => {
      const t = SS.newTrack(c.o, proj);
      t.id = LID(c.id);
      t.col = c.id;
      if (c.o.band) t.band = { ...c.o.band };
      levelKeys.set(t.id, c.o.levelKey);
      if (res.ambient && res.ambient[c.id]) SS.bandSong.ambientApply(t, res.ambient[c.id]); // musicien Ambient : présence par scène
      return t;
    });
    proj.scenes = res.scenes.map((sc) => ({
      id: sc.id,
      name: sc.name,
      bars: sc.bars,
      key: sc.key,
      sec: sc.sec,
      data: Object.fromEntries(Object.entries(sc.data).map(([id, d]) => [LID(id), d])),
    }));
    proj.song = res.song.map((b) => ({ ...b }));
    if (SS.beatAuto) SS.beatAuto.applyPlan(proj, movePlan(res), LID); // mouvements de son de l'étape Arrangement
    proj.playMode = 'song';
    proj.songLoop = false;
    const st = (proj.tracks.find((t) => t.band) || { band: {} }).band.style || 'synthwave';
    SS.bandMix.mixTracks(proj.tracks, levelKeys, st);
    SS.bandMix.mixMaster(proj, st, SS.bandMix.driveFor(p.id, st));
    if (S.wiz.mix) SS.wizMix.apply(proj, S.wiz.mix, res.scenes); // même application que « Créer la chanson » (volumes, effets, courbes de scène)
    // pistes verrouillées : jouées telles quelles ; le musicien qui les jouait se tait
    // (déverrouillé pour certaines scènes : il ne joue que celles-là)
    proj.tracks.forEach((t) => {
      const id = t.band && t.band.musician;
      if (!lockedMu(id)) return;
      const free = muFree(id);
      if (!free.length) return void (t.lockMute = true);
      proj.scenes.forEach((sc) => !free.includes(sc.sec) && sc.data[t.id] && (sc.data[t.id] = emptyData(sc.data[t.id], sc.bars)));
    });
    listenLocked(proj);
    proj.tracks.forEach((t) => {
      t.mixMute = !!t.mute;
      t.mixSolo = !!t.solo;
      t.baseVol = typeof t.volume === 'number' ? t.volume : 0.8;
    });
    proj.groove = { ...(proj.groove || { res: 0, swing: 0.5 }), ...grooveOf() }; // swing et humanisation de l'étape Batterie (toute la chanson)
    SS.loadScene(proj, proj.scenes[0].id, { commit: false });
    return proj;
  }

  /** Le mix a changé : l'écoute en cours le prend sur place (volumes, pan, effets, Master, courbes de la scène), sans la reconstruire. */
  function liveMix() {
    const { cols, res } = wizSong();
    if (!L.proj || !res) return;
    const fresh = buildListen(cols, res);
    const cur = L.proj.current;
    L.proj.tracks.forEach((t, i) => {
      const f = fresh.tracks[i];
      if (!f) return;
      t.baseVol = f.baseVol;
      t.mixMute = f.mixMute;
      t.mixSolo = f.mixSolo;
      if (f.mix) t.mix = f.mix;
      else delete t.mix;
      if (f.fx) t.fx = f.fx;
      else delete t.fx;
      t.volume = f.baseVol * volGain(t.col);
      SS.audio.setTrackGain(t, t.volume);
    });
    L.proj.master = fresh.master;
    L.proj.scenes = fresh.scenes;
    SS.loadScene(L.proj, cur, { commit: false });
    L.mixSig = mixSig();
    applyListenMutes();
    SS.audio.applyAllFx(L.proj);
  }

  /** Muet / Solo et volume des colonnes sur les pistes d'écoute. */
  function applyListenMutes() {
    if (!L.proj) return;
    L.proj.tracks.forEach((t) => {
      t.mute = S.wiz.mute.has(t.col) || !!t.mixMute || !!t.lockMute; // Muet / Solo de l'étape Mélodie et ceux de l'étape Mix ; musicien verrouillé
      t.solo = S.wiz.solo.has(t.col) || !!t.mixSolo;
      if (t.baseVol == null) t.baseVol = typeof t.volume === 'number' ? t.volume : 0.8;
      const v = t.baseVol * volGain(t.col);
      if (v !== t.volume) {
        t.volume = v;
        SS.audio.setTrackGain(t, v);
      }
    });
    if (L.mode) SS.audio.applyMutes(L.proj);
  }

  function stopListen() {
    if (preJob) preJob.abort();
    preJob = null;
    L.calc = null;
    L.pre = false;
    if (L.mode) SS.audio.stop();
    L.junc = null; // écoute d'une jonction (étape Effets et transitions)
    L.paused = false;
    L.mode = null;
    L.scene = null;
    L.sec = null;
    L.block = -1;
    L.step = -1;
    markListen();
  }

  /** Arrête et libère les tranches audio des pistes d'écoute. */
  function dropListen() {
    stopListen();
    if (L.proj) L.proj.tracks.forEach((t) => SS.audio.removeTrack(t.id));
    L.proj = null;
    L.sig = null;
  }

  function onListenStep(step) {
    if (step < 0) {
      // arrêt par le moteur (autre lecture, fin)
      if (L.mode) {
        L.mode = null;
        L.scene = null;
        L.block = -1;
        L.paused = false;
      }
      L.step = -1;
    } else L.step = step;
    markListen();
  }

  /** Une scène en boucle (re-clic : arrêt). */
  function listenScene(id) {
    if (L.mode === 'scene' && L.scene === id) return stopListen();
    playScene(id);
  }
  /** Joue une scène en boucle (depuis son début). */
  function playScene(id) {
    const proj = listenProject();
    if (!proj || !proj.scenes.some((x) => x.id === id)) return;
    stopListen();
    SS.loadScene(proj, id, { commit: false });
    L.mode = 'scene';
    L.scene = id;
    L.sec = (S.wiz.res.scenes.find((x) => x.id === id) || {}).sec || null;
    markListen();
    const sc = proj.scenes.find((x) => x.id === id);
    noteListen(proj, `scène « ${(sc && sc.name) || id} » en boucle`);
    startListen(proj, {}, { range: 'scene' });
  }

  /** L'arrangement à partir du bloc `index` (re-clic sur « Écouter la chanson » : arrêt). */
  function listenSong(index = 0) {
    const proj = listenProject();
    if (!proj) return;
    stopListen();
    L.mode = 'song';
    L.block = index;
    L.scene = proj.song[index].scene;
    markListen();
    noteListen(proj, `chanson à partir du bloc ${index + 1} sur ${proj.song.length}`);
    startListen(proj, {
      song: {
        index,
        onBlock: (i) => {
          const b = proj.song[i];
          if (b && b.scene !== proj.current) SS.loadScene(proj, b.scene, { commit: false });
        },
        onBlockVisible: (i) => {
          L.block = i;
          L.scene = proj.song[i].scene;
          L.step = -1;
          // étapes à scènes : la vue suit la scène qu'on entend (sauf si l'on en regarde une autre)
          if (S.wiz && sceneStep() && S.wiz.follow !== false && S.wiz.hscene !== L.scene) {
            S.wiz.hscene = L.scene;
            if (melStep()) renderHarmony();
            else renderWiz();
          }
          markListen();
        },
        onEnd: stopListen,
      },
    }, { range: 'song', from: index });
  }

  /*
   * Écoute pré-calculée : sur un appareil trop lent pour calculer le son en direct (téléphone), l'écoute est
   * d'abord rendue hors temps réel (js/render.js), puis jouée telle quelle : plus aucune coupure, au prix d'une
   * attente (« Calcul de l'écoute… » dans l'afficheur). Le séquenceur tourne quand même, sans jouer de notes,
   * pour le curseur et les blocs. Réglage : Options › Son (ss.prerender : '1' oui, '0' non, absent = automatique,
   * activé la première fois que le son décroche pendant une écoute).
   */
  const PRE_KEY = 'ss.prerender';
  const prePref = () => {
    try {
      return localStorage.getItem(PRE_KEY);
    } catch (e) {
      return null;
    }
  };
  let preJob = null; // AbortController du calcul en cours
  /**
   * Écoute toujours en direct : dans l'étape Mix (chaque fader doit s'entendre tout de suite, l'écoute pré-calculée n'est
   * qu'un mélange figé) et quand le Mix auto est ouvert (il écoute chaque piste).
   */
  const liveOnly = () => mixStep() || !!(SS.wizAutoMix && SS.wizAutoMix.isOpen());
  function startListen(proj, opts, { range, from = 0 }) {
    L.pre = false;
    if (liveOnly() || prePref() !== '1' || !SS.render || !SS.render.renderOnce) return SS.audio.start(() => proj, onListenStep, opts);
    L.pre = true;
    const ctrl = new AbortController();
    preJob = ctrl;
    L.calc = 0;
    markListen();
    let started = false;
    const go = (backing) => {
      if (started || ctrl.signal.aborted || preJob !== ctrl) return;
      started = true;
      L.calc = null;
      SS.audio.start(() => proj, onListenStep, { ...opts, backing });
      markListen();
    };
    const onProgress = (pc) => {
      if (L.calc == null) return;
      L.calc = pc;
      markListen();
    };
    SS.preListen.render(proj, range, from, { signal: ctrl.signal, ready: go, onProgress })
      .then((backing) => {
        // go() d'abord : il vérifie que ce calcul est toujours le bon (preJob === ctrl). L'inverse bloquait la
        // lecture sur « Calcul de l'écoute… 0 % » quand le son venait du cache (aucun `ready` avant la fin).
        go(backing);
        if (preJob === ctrl) preJob = null;
      })
      .catch((e) => {
        if (ctrl.signal.aborted || preJob !== ctrl) return;
        preJob = null;
        L.calc = null;
        if (started) return console.warn('écoute pré-calculée', e); // déjà en lecture : la fin manquera
        if (SS.ui && SS.ui.toast) SS.ui.toast('Calcul de l’écoute impossible : lecture en direct', 5000);
        console.warn('écoute pré-calculée', e);
        SS.audio.start(() => proj, onListenStep, opts);
        markListen();
      });
  }

  /** Le son décroche pendant une écoute (js/audiowatch.js) : la prochaine écoute sera pré-calculée (sans relancer celle-ci). */
  function slowListen() {
    if (!L.mode || L.junc || L.calc != null || prePref() !== null || !(L.mode === 'scene' || L.mode === 'song') || liveOnly()) return false;
    try {
      localStorage.setItem(PRE_KEY, '1');
    } catch (e) {
      return false;
    }
    const cb = document.getElementById('optPrerender');
    if (cb) cb.checked = true;
    // pas de relance : l'écoute en cours continue (la relancer la ramenait au début du bloc, en plein morceau) ;
    // le calcul préalable vaut pour la prochaine lecture ; d'ici là, l'allègement habituel (js/audiowatch.js) prend
    // le relais : on renvoie false pour le laisser agir
    if (SS.ui && SS.ui.toast) SS.ui.toast('Le son décroche : sur cet appareil, la prochaine écoute sera calculée avant de jouer (Options › Son)', 9000);
    return false;
  }

  /** La chanson a changé (autre mélodie…) pendant l'écoute : on reprend au même endroit avec les nouvelles notes. */
  function relisten() {
    if (!L.mode || L.sig === S.wiz.sig) return;
    const { mode, sec, block, paused, junc } = L;
    if (junc) {
      // une transition en écoute : on la reprend avec les nouveaux réglages
      const j = S.wiz.res && fxJoins(S.wiz.res).find((x) => x.key === junc);
      dropListen();
      if (j && !paused) listenJunction(j);
      return;
    }
    dropListen();
    if (paused) return;
    // les scènes ont de nouveaux identifiants : on retrouve la même section
    if (mode === 'scene') {
      const sc = S.wiz.res && S.wiz.res.scenes.find((x) => x.sec === sec);
      if (sc) playScene(sc.id);
    } else listenSong(Math.max(0, block));
  }

  /** Muet / Solo d'une ou plusieurs colonnes (un groupe : toutes ses colonnes). */
  function toggleMS(set, ids) {
    const all = ids.every((id) => set.has(id));
    ids.forEach((id) => (all ? set.delete(id) : set.add(id)));
    afterMS();
  }
  /** Muet / Solo ont changé : l'écoute et l'écran suivent (à l'étape Mélodie, sans refaire le panneau). */
  function afterMS() {
    applyListenMutes();
    // écoute pré-calculée : l'enregistrement ne suit pas Muet / Solo, on la recalcule au même endroit
    if (L.mode && !L.junc && prePref() === '1') {
      const { mode, scene, block } = L;
      if (mode === 'scene') playScene(scene);
      else listenSong(Math.max(0, block));
    }
    if (melStep() && $('#bwMelBoard')) refreshMelFrame();
    else renderWiz();
  }

  /** Ce qui joue : bandeau, ligne de la scène et tête de lecture (sans reconstruire la grille). */
  function markListen() {
    const box = $('#bandWiz');
    if (!box || !S.wiz) return;
    updateTransport();
    markPlayBar();
    const jb = $('#fxJListen', box);
    if (jb) jb.textContent = L.junc === jb.dataset.key && L.mode ? '■ Arrêter' : '▶ Écouter le passage';
    const pb = $('#fxSceneListen', box);
    if (pb) pb.textContent = L.mode === 'scene' && L.scene === pb.dataset.scene ? '■ Arrêter' : '▶ Écouter la scène';
    box.querySelectorAll('.bh-board').forEach((b) => {
      const on = !!L.mode && L.scene === b.dataset.scene && L.step >= 0;
      b.classList.toggle('playing', on);
      if (on) b.style.setProperty('--ph', (L.step % (Number(b.dataset.bars) * SPB())) / (Number(b.dataset.bars) * SPB()));
    });
    const hb = $('.bh-board', box);
    if (hb) box.querySelectorAll('.bh-scene').forEach((b) => b.classList.toggle('playing', !!L.mode && b.dataset.scene === L.scene));
    const lp = $('.bh-loop', box);
    if (lp) {
      const loop = L.mode === 'scene' && L.scene === (hb ? hb.dataset.scene : S.wiz.hscene);
      lp.classList.toggle('on', loop);
      lp.setAttribute('aria-pressed', loop);
    }
    box.querySelectorAll('.bw-roll').forEach((r) => {
      const total = Number(r.dataset.bars) * SPB();
      const ph = $('.bw-roll-ph', r);
      const on = !!L.mode && L.scene === r.dataset.scene && L.step >= 0;
      const pos = on ? L.step % total : -1;
      ph.hidden = !on;
      if (on) ph.style.left = `${(pos / total) * 100}%`;
      // la note qui sonne s'allume
      r.querySelectorAll('.bw-rn.now, .bw-rnb.now').forEach((n) => n.classList.remove('now'));
      if (on) r.querySelectorAll('.bw-rn, .bw-rnb').forEach((n) => pos >= Number(n.dataset.s) && pos < Number(n.dataset.e) && n.classList.add('now'));
    });
    // batterie : la colonne du pas qui joue, la mesure en cours
    box.querySelectorAll('.bwd-wrap[data-gbars]').forEach((w) => {
      const on = !!L.mode && L.scene === w.dataset.scene && L.step >= 0;
      const bars = Number(w.dataset.bars);
      const pos = on ? L.step % (Number(w.dataset.gbars) * SPB()) : -1;
      w.querySelectorAll('.bwd-c.now').forEach((c) => c.classList.remove('now'));
      if (on) w.querySelectorAll(`.bwd-c[data-s="${pos}"]`).forEach((c) => c.classList.add('now'));
      const bar = on ? Math.floor(L.step / SPB()) % bars : -1;
      w.querySelectorAll('.bwp-bars span').forEach((sp, i) => {
        sp.classList.toggle('now', i === bar);
        if (i === bar) sp.style.setProperty('--bp', ((L.step % SPB()) + 1) / SPB());
      });
    });
    // arrangement : position dans toute la chanson
    const ach = $('#bwArrChart', box);
    if (ach) {
      const res = S.wiz.res;
      const total = Number(ach.dataset.total) || 1;
      let at = -1;
      if (res && L.mode && L.scene && L.step >= 0) {
        const sc = res.scenes.find((x) => x.id === L.scene);
        const bi = L.mode === 'song' ? L.block : blockOf(L.scene);
        if (sc && res.song[bi]) {
          const start = res.song.slice(0, bi).reduce((a, b) => a + ((res.scenes.find((x) => x.id === b.scene) || {}).bars || 0) * (b.repeat || 1), 0);
          at = start + (L.mode === 'song' ? L.step : L.step % (sc.bars * SPB())) / SPB();
        }
      }
      const ph = $('.bwar-ph', ach);
      ph.hidden = at < 0;
      if (at >= 0) ph.style.left = `${Math.min(100, (100 * at) / total)}%`;
      box.querySelectorAll('.bwar-blk').forEach((b) => {
        const s0 = Number(b.dataset.start);
        b.classList.toggle('playing', at >= s0 && at < s0 + Number(b.dataset.bars));
      });
    }
    // cuivres : curseur sur chaque ligne de musicien, note qui sonne allumée
    box.querySelectorAll('#bwHornsTable, #bwOrchJeuTable').forEach((hnt) => {
      const total = Number(hnt.dataset.bars) * SPB();
      const on = !!L.mode && L.scene === hnt.dataset.scene && L.step >= 0;
      const pos = on ? L.step % total : -1;
      hnt.querySelectorAll('.bwhn-ph').forEach((ph) => {
        ph.hidden = !on;
        if (on) ph.style.left = `${(pos / total) * 100}%`;
      });
      hnt.querySelectorAll('.bwhn-nt').forEach((n) => n.classList.toggle('now', on && pos >= Number(n.dataset.s) && pos < Number(n.dataset.e)));
    });
    // rouleaux de notes (Harmoniser la mélodie) : curseur de lecture et note qui sonne
    box.querySelectorAll('[data-phroll]').forEach((r) => {
      const total = Number(r.dataset.bars) * SPB();
      const ph = $('.bwhz-ph', r);
      const on = !!L.mode && L.scene === r.dataset.scene && L.step >= 0;
      const pos = on ? L.step % total : -1;
      if (ph) {
        ph.hidden = !on;
        if (on) ph.style.left = `${(pos / total) * 100}%`;
      }
      r.querySelectorAll('.bwhz-n').forEach((n) => n.classList.toggle('now', on && pos >= Number(n.dataset.s) && pos < Number(n.dataset.e)));
    });
    const gt = $('.bw-gtl', box);
    const gph = $('#bwGridPh', box);
    if (gt && gph) {
      const on = !!L.mode && L.scene === gt.dataset.scene && L.step >= 0;
      gph.hidden = !on;
      if (on) gph.style.left = `${((L.step % (Number(gt.dataset.bars) * SPB())) / (Number(gt.dataset.bars) * SPB())) * 100}%`;
    }
    box.querySelectorAll('.bh-scene').forEach((b) => {
      const on = !!L.mode && b.dataset.scene === L.scene;
      b.classList.toggle('playing', on);
      b.classList.toggle('looping', on && L.mode === 'scene');
      const bars = Number(b.dataset.bars);
      if (on && bars && L.step >= 0) b.style.setProperty('--pp', ((L.step % (bars * SPB())) + 1) / (bars * SPB()));
      else b.style.removeProperty('--pp');
    });
    const pm = $('#bwPlayMode', box);
    if (pm) pm.querySelectorAll('button').forEach((x) => {
      const on = x.dataset.v === playMode();
      x.classList.toggle('active', on);
      x.setAttribute('aria-checked', String(on));
    });
    const fw = $('#bwFollow', box);
    if (fw) {
      const following = S.wiz.follow !== false && L.scene === S.wiz.hscene;
      fw.hidden = L.mode !== 'song';
      fw.classList.toggle('on', following);
      $('span', fw).textContent = following ? 'Suit la lecture' : 'Suivre la lecture';
    }
    if (S.wiz && S.wiz.insp) {
      const pl = $('#bwiPlay');
      const on = L.mode === 'scene' && L.sec === S.wiz.insp.sec && !L.paused;
      if (pl && pl.dataset.on !== String(on)) {
        pl.dataset.on = String(on);
        pl.innerHTML = on ? PAUSE : PLAY;
      }
    }
    box.querySelectorAll('.bw-block').forEach((b, i) => b.classList.toggle('playing', L.mode === 'song' && i === L.block));
    box.querySelectorAll('.bw-grid tbody tr').forEach((tr) => {
      const on = !!L.mode && tr.dataset.scene === L.scene;
      tr.classList.toggle('playing', on);
      const b = $('.bw-splay', tr);
      if (b) b.setAttribute('aria-pressed', L.mode === 'scene' && on);
      if (on && L.step >= 0) tr.style.setProperty('--ph', L.step / (Number(tr.dataset.bars) * SPB()));
      else tr.style.removeProperty('--ph');
    });
  }

  /** Instrument d'une nouvelle piste « Mélodie » : la voix ou le lead du groupe choisi (ou le premier lead du catalogue). */
  function melodyTrackOpts() {
    const find = (p) => p && p.musicians.find((m) => m.role === 'vox') || (p && p.musicians.find((m) => m.role === 'lead'));
    let p = preset();
    let mu = find(p);
    if (!mu) {
      p = B().STYLES.flatMap((st) => st.presets).find((x) => find(x));
      mu = find(p);
    }
    const ms = S.cache[p.id] && S.cache[p.id][mu.id];
    const cat = mu.cat || roleOf(mu).cat || 'mono';
    const order = gm() ? [...mu.pick.keys()].sort((x, y) => mu.pick[y].startsWith('gm_') - mu.pick[x].startsWith('gm_')) : [...mu.pick.keys()];
    const pi = ms && (ms.picked || !gm()) ? ms.pick : order[0];
    const opts = ms && ms.custom ? toGm(ms.custom) : toGm(B().choiceOpts(mu.pick[pi], cat));
    const levelKey = ms && ms.custom ? null : `${mu.role}|${gm() ? opts.instrument : mu.pick[pi]}|${cat}`;
    return { ...opts, category: 'mono', name: 'Mélodie', color: colorOf(mu), levelKey, role: mu.role, style: S.styleId || 'synthwave' };
  }

  /* ---------- Ouverture / fermeture ---------- */
  /** Bouton Nouvelle de l'en-tête : l'assistant, sur le projet en cours (remplacé à la création, après confirmation). */
  function open() {
    // le projet garde son brouillon : en commencer un autre le remplace, on demande d'abord (Annuler : le bouton ✦ Assistant le rouvre)
    if (app.project().wizard && !S.wiz) {
      if (!confirm(`Remplacer le brouillon de l’assistant ?\n\nCe projet garde déjà le travail d’un assistant (${draftWhen(app.project().wizard)}). OK l’efface pour en commencer un autre ; Annuler le garde (bouton ✦ Assistant).`)) return;
      app.setWizardDraft(null);
    }
    const grid = gridInstruments(app.project());
    if (grid.length) startStyle(app.project());
    noteWizard(`ouvert sur la chanson en cours « ${app.project().title} » [${app.project().id}]${grid.length ? ` (${grid.length} instrument${grid.length > 1 ? 's' : ''} repris de la grille)` : ''}`);
    openWizard({ fresh: false, grid });
    maybeReadGrid();
  }
  /**
   * Style de départ d'un assistant ouvert sur une grille qui a des instruments : celui des pistes créées par l'assistant
   * (band.style / band.preset), sinon aucun style imposé, le départ neutre « Créer de zéro » (style blank) ; les musiciens
   * sont ensuite faits pour les instruments de la grille (group → BG.fromGrid).
   */
  function startStyle(p) {
    const t = (p.tracks || []).find((x) => x.band && x.band.style && B().STYLES.some((s) => s.id === x.band.style));
    const st = t ? B().STYLES.find((s) => s.id === t.band.style) : B().STYLES.find((s) => s.blank);
    if (!st) return;
    S.styleId = st.id;
    S.presetId = (t && st.presets.find((x) => x.id === t.band.preset) ? t.band.preset : st.presets[0].id);
    S.mode = 'create';
    S.cover = null;
    S.tplStyle = null;
    S.film = null;
    S.group = null;
  }
  /*
   * Instruments de la grille, pour un assistant qui part d'une chanson vide sur ce projet : une entrée par instrument
   * (une piste instrument, ou toutes les pistes de batterie d'un même kit), avec son son et ses réglages de son (keep :
   * sound design, synthé, expression…, pas les notes, le volume, le mix ni les effets, que l'assistant recalcule).
   * Le type vient de la marque de l'assistant (band.key) si la piste en a une, sinon il est deviné (piste Accords,
   * arpégiateur, nom, famille, registre et accords dans les notes).
   */
  const KEEP_SKIP = new Set(['id', 'name', 'color', 'volume', 'mute', 'solo', 'type', 'steps', 'events', 'band', 'mix', 'fx', 'rat', 'cond', 'auto', 'autoLen', 'length', 'arp', 'arpOn', 'follow', 'chord', 'octave', 'nudge', 'bautoStep', 'col', 'mixMute']);
  function soundOf(t) {
    const keep = {};
    Object.keys(t).forEach((k) => !KEEP_SKIP.has(k) && t[k] !== undefined && (keep[k] = JSON.parse(JSON.stringify(t[k]))));
    if (t.type === 'drum') return { type: 'drum', source: t.source, sound: t.sound, machine: t.machine, bank: t.bank, variant: t.variant || 0, keep };
    if (t.family === 'analog') return { type: 'synth', analog: t.instrument, patch: t.junoPatch, keep };
    return { type: 'instrument', family: t.family, instrument: t.instrument, sfv: t.sfv || 0, keep };
  }
  function gridType(p, t) {
    if (SS.isAmbient(t)) return 'ambient'; // piste générative (Jardin, Paysage, Fresque) : un musicien Ambient
    if (SS.isSampler && SS.isSampler(t)) return SS.sampler.modeOf(t) === 'instrument' ? null : 'sampler'; // piste Échantillonneur (Boucle, Tranches) : un musicien Sampler ; en Instrument, elle reste dans la Grille
    const role = t.band && typeof t.band.key === 'string' ? t.band.key.split(':')[0] : null;
    if (role && B().ROLES[role]) return role === 'fx' ? null : role === 'perc' || role === 'drums' ? 'drums' : BG().typeOfRole(role);
    if (t.type === 'drum') return 'drums';
    if (t.type !== 'instrument') return null;
    if (t.arpOn) return 'arp';
    if (t.follow) return 'chords';
    const txt = `${t.name || ''} ${t.instrument || ''}`;
    if (/bass|basse/i.test(txt) || t.family === 'bass') return 'bass';
    if (/arp/i.test(txt)) return 'arp';
    if (/guitar|guitare/i.test(txt) || t.family === 'guitar') return 'guitar';
    // les notes de toutes les scènes : accords (plusieurs notes à la fois) et registre
    const evs = [t.events || [], ...(p.scenes || []).filter((sc) => sc.id !== p.current).map((sc) => (sc.data && sc.data[t.id] && sc.data[t.id].events) || [])].flat();
    const notes = evs.flatMap((e) => e.notes || []);
    if (evs.length && evs.filter((e) => (e.notes || []).length > 1).length / evs.length > 0.3) return 'chords';
    if (notes.length && notes.reduce((a, n) => a + n, 0) / notes.length < 48) return 'bass';
    if (/pad|nappe|string|corde|chord|accord|piano|key|organ|orgue|guitar|guitare|choir|ch[oœ]ur/i.test(txt) || ['pads', 'strings', 'organ', 'piano', 'keys', 'guitar', 'voices'].includes(t.family)) return 'chords';
    return 'melody';
  }
  function gridInstruments(p) {
    const out = [];
    const kits = new Map();
    (p.tracks || []).forEach((t) => {
      const type = gridType(p, t);
      if (!type) return;
      if (type === 'drums') {
        // un kit = les pistes de batterie d'un même musicien de l'assistant (batterie, percussions), sinon toutes les autres
        const k = (t.band && t.band.musician) || '*';
        let inst = kits.get(k);
        if (!inst) {
          inst = { type: 'drums', name: t.band && t.band.label ? t.band.label : k === '*' || /^drums?$/.test(k) ? 'Batterie' : 'Percussions', kit: t.machine, pieces: [], ids: [] };
          kits.set(k, inst);
          out.push(inst);
        }
        inst.pieces.push({ piece: t.sound || 'perc', opts: soundOf(t) });
        inst.ids.push(t.id);
        return;
      }
      // orchestre de l'assistant : une piste par pupitre, un seul musicien
      // section de cuivres : une piste par musicien, un seul musicien de l'assistant (formation et doublures d'après les clés)
      const same = (type === 'orch' || type === 'horns') && t.band && t.band.musician && out.find((i) => i.bmu === t.band.musician);
      const hk = type === 'horns' && t.band ? SS.horns.fromKeys([String(t.band.key).split(':')[1] || '']) : null;
      if (same) {
        if (hk) same.add.push(...hk.add);
        return void same.ids.push(t.id);
      }
      out.push({ type, name: t.name, opts: soundOf(t), ids: [t.id], ...(t.band && t.band.musician ? { bmu: t.band.musician } : {}), ...(type === 'ambient' ? ambGrid(t) : {}), ...(hk ? { form: hk.form, add: hk.add.slice() } : {}) });
    });
    // les pistes de batterie faites à la main rejoignent le kit du batteur de l'assistant (un seul batteur, pas deux)
    const hand = kits.get('*');
    const host = hand && ([...kits.entries()].find(([k]) => /^drums?$/.test(k)) || [...kits.entries()].find(([k]) => k !== '*'));
    if (host) {
      host[1].pieces.push(...hand.pieces);
      host[1].ids.push(...hand.ids);
      out.splice(out.indexOf(hand), 1);
    }
    return out.slice(0, BG().MAX);
  }
  /* ---------- Relire la grille (bascule Grille → Assistant) ----------
   * En revenant dans l'assistant, si la grille a changé depuis son dernier passage (empreinte gridSig, js/gridsync.js
   * projectSig), la fenêtre « Reprendre la grille dans l'assistant » propose de reprendre tempo, tonalités, accords,
   * émotions, scènes et arrangement, swing (cases à cocher), et, piste par piste, de laisser l'assistant la jouer ou de la
   * verrouiller 🔒 : une piste verrouillée garde ses notes telles quelles (transposées si la tonalité change), s'entend dans
   * l'écoute de l'assistant et reste dans la grille à la création ; le musicien qui la jouait se tait.
   * Ce qui est repris est gardé (S.wiz.gridRead) et réappliqué si l'on change d'inspiration (les sections changent).
   * S.wiz.locks : { idPiste: { key: suit la tonalité } } (pistes de la grille). */
  const SEC_GUESS = [[/intro/i, 'intro'], [/pr[ée].?refrain|pre.?chorus/i, 'pre'], [/refrain|chorus|hook/i, 'chorus'], [/couplet|verse/i, 'verse'], [/pont|bridge/i, 'bridge'], [/break/i, 'break'], [/mont[ée]e|build/i, 'build'], [/drop/i, 'drop'], [/solo/i, 'solo'], [/outro|fin\b/i, 'outro']];
  const READ_ITEMS = ['tempo', 'key', 'chords', 'emo', 'struct', 'groove'];
  /** Ce que la grille dit de la chanson (sans les pistes). */
  function readGrid(p) {
    const scenes = (p.scenes || []).map((sc) => ({
      id: sc.id,
      name: sc.name,
      bars: sc.bars,
      key: sc.key ? { tonic: sc.key.tonic, mode: sc.key.mode } : null,
      emotion: sc.emotion || null,
      chords: sc.grid && sc.grid.initialized !== false && sc.grid.chords && sc.grid.chords.length ? clone(sc.grid.chords) : null,
      pedals: sc.grid && sc.grid.pedals && sc.grid.pedals.length ? clone(sc.grid.pedals) : null,
      sec: sc.sec || null,
    }));
    const song = (p.song || []).map((b) => ({ i: scenes.findIndex((x) => x.id === b.scene), repeat: b.repeat || 1 })).filter((b) => b.i >= 0);
    const g = p.groove || {};
    const swing = g.res ? Math.round(Math.max(0, Math.min(100, (((g.swing ?? 0.5) - 0.5) / 0.25) * 100))) : 0;
    return { tempo: p.tempo, sig: (p.timeSig || [4, 4]).join('/'), scenes, song, groove: { swing, human: Math.round(Math.max(0, Math.min(100, (g.human ?? 0) * 100))) } };
  }
  /** Section de l'inspiration (ou nouvelle section) de chaque scène de la grille : [{ id, from?, isNew? }]. */
  function mapSections(R) {
    const sp = spec();
    const ids = Object.keys(sp.sections);
    const used = new Set();
    const nameOf = (id) => sp.sections[id].name || BS().NAMES[id] || id;
    const out = R.scenes.map((sc) => {
      const id = (sc.sec && sp.sections[sc.sec] && !used.has(sc.sec) && sc.sec) || ids.find((x) => !used.has(x) && nameOf(x) === sc.name);
      if (id) {
        used.add(id);
        return { id };
      }
      const g = SEC_GUESS.find(([re]) => re.test(sc.name || ''));
      const from = (g && (ids.find((x) => x === g[1]) || ids.find((x) => x.startsWith(g[1])))) || parseForm(sp.form)[0].id || ids[0];
      return { id: null, from, isNew: true };
    });
    const taken = (x) => x in sp.sections || out.some((o) => o.id === x);
    out.forEach((o) => {
      if (o.id) return;
      let k = 0;
      do o.id = `${o.from}_g${++k}`;
      while (taken(o.id) && k < 99);
    });
    return out;
  }
  /** Reprend dans l'assistant ce qui est coché (on : { tempo, key, chords, emo, struct, groove }). */
  function applyGridRead(R, on) {
    const w = S.wiz;
    const sp = spec();
    if (!w || !sp) return;
    const map = mapSections(R);
    if (on.tempo && R.tempo) {
      w.tempo = Math.round(Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, R.tempo)));
      w.tempoFor = tempoKey();
    }
    if (on.groove) w.groove = { ...R.groove };
    // mesure de la grille (3/4, 6/8, 12/8) : ses accords y sont écrits, l'assistant la reprend
    if (BS().METERS[R.sig] && !film()) {
      w.meter = R.sig;
      BS().setMeter(R.sig);
    }
    if (on.struct && R.song.length) {
      w.secs = {};
      map.forEach((m, i) => {
        const sc = R.scenes[i];
        const bars = Math.max(1, Math.min(64, sc.bars));
        if (m.isNew) return void (w.secs[m.id] = { from: m.from, bars, name: String(sc.name || 'Scène').slice(0, 40) });
        const base = sp.sections[m.id];
        const o = {};
        if (base.bars !== bars) o.bars = bars;
        if ((base.name || BS().NAMES[m.id] || m.id) !== sc.name && sc.name) o.name = sc.name;
        if (Object.keys(o).length) w.secs[m.id] = o;
      });
      Object.keys(sp.sections).forEach((id) => {
        if (map.some((m) => m.id === id)) return;
        w.secs[id] = { del: true };
        SEC_STATE.forEach((k) => delete w[k][id]);
      });
      w.form = R.song.slice(0, FORM_MAX).map((b) => ({ id: map[b.i].id, repeat: Math.max(1, Math.min(16, b.repeat)) }));
    }
    const eff = specEff();
    map.forEach((m, i) => {
      const sc = R.scenes[i];
      const sec = eff.sections[m.id];
      if (!sec || (m.isNew && !on.struct)) return;
      if (on.key && sc.key) w.keys[m.id] = { ...sc.key };
      if (on.chords && sc.chords) {
        w.grids[m.id] = sc.bars === sec.bars ? fillGrid(clone(sc.chords), sec.bars * SPB()) : repeatFit(sc.chords, sc.bars, sec.bars);
        if (sc.pedals) w.peds[m.id] = clone(sc.pedals).filter((x) => x.step < sec.bars * SPB());
        else delete w.peds[m.id];
      }
      if (on.emo && sc.emotion) w.emos[m.id] = sc.emotion;
    });
    if (on.key) {
      const first = R.scenes[(R.song[0] || { i: 0 }).i];
      if (first && first.key) w.skey = { ...first.key };
    }
    w.gsel = null;
    w.gridRead = { R, on };
  }
  /** Autre inspiration : ses sections ne sont plus les mêmes, ce qui a été repris de la grille est réappliqué. */
  function reapplyGridRead() {
    const gr = S.wiz && S.wiz.gridRead;
    if (gr && gr.R && gr.on) applyGridRead(gr.R, gr.on);
  }

  /* ----- pistes de la grille et musiciens ----- */
  /** Les pistes de la grille que joue un musicien : celles qu'il a créées (band.musician) ou les instruments repris. */
  function gridTracksOf(p, mu) {
    const ids = new Set((S.gridInst || []).filter((i) => i.mu === mu.id).flatMap((i) => i.ids || []));
    return p.tracks.filter((t) => ids.has(t.id) || (t.band && !t.band.part && t.band.musician === mu.id && t.band.preset === S.presetId));
  }
  /** Pistes de la grille qu'aucun musicien du groupe ne joue (ajoutées à la main, ou d'une autre inspiration). */
  function orphanTracks(p) {
    const mine = new Set(musicians().flatMap((mu) => gridTracksOf(p, mu).map((t) => t.id)));
    return p.tracks.filter((t) => !mine.has(t.id) && (t.type === 'drum' || t.type === 'instrument'));
  }
  const locks = () => (S.wiz && S.wiz.locks) || {};
  /** Un musicien est verrouillé quand toutes ses pistes de la grille le sont. */
  function muLocked(mu) {
    if (!S.wiz || !Object.keys(locks()).length) return false;
    const tr = gridTracksOf(app.project(), mu);
    return tr.length > 0 && tr.every((t) => locks()[t.id]);
  }
  /** Les pistes verrouillées qui existent encore dans la grille. */
  const lockedTracks = () => app.project().tracks.filter((t) => locks()[t.id]);
  function setLock(ids, on) {
    const l = { ...locks() };
    ids.forEach((id) => (on ? (l[id] = { key: true }) : delete l[id]));
    S.wiz.locks = l;
    dropListen();
    refresh();
    renderWiz();
  }
  const hasNotes = (t) => app.hasNotes(t);
  /** Comment une piste de la grille a été retouchée : 'hand' (ajoutée à la main), 'notes', 'sound' ou ''. */
  function retouchOf(p, t) {
    if (!t.band || t.band.preset !== S.presetId || !SS.gridSync.managed(t)) return hasNotes(t) ? 'hand' : '';
    const r = SS.gridSync.retouch(p, t);
    return r.notes ? 'notes' : r.sound ? 'sound' : '';
  }

  /* ----- la fenêtre ----- */
  /** La grille a-t-elle changé depuis le dernier passage de l'assistant (ou n'a-t-il jamais lu ses pistes) ? */
  function gridChanged() {
    const p = app.project();
    if (!S.wiz || !SS.gridSync || !(p.tracks || []).some((t) => t.type === 'drum' || t.type === 'instrument')) return false;
    return SS.gridSync.projectSig(p) !== S.wiz.gridSig;
  }
  function maybeReadGrid() {
    if (gridChanged()) showGridRead();
  }
  /** La grille vue par l'assistant : ce passage-ci est fait (on ne redemande pas tant qu'elle ne change pas). */
  function gridSeen() {
    S.wiz.gridSig = SS.gridSync.projectSig(app.project());
    saveDraft();
  }
  /** Lignes « Repris » : ce qui diffère de l'assistant (cases cochées par défaut). */
  function readItems(R) {
    const eff = specEff();
    const out = [];
    const sk = songKey();
    const first = R.scenes[(R.song[0] || { i: 0 }).i];
    if (R.tempo && R.tempo !== tempo()) out.push({ k: 'tempo', label: `Tempo ${R.tempo}`, note: `l’assistant avait ${tempo()}` });
    if (first && first.key && (first.key.tonic !== sk.tonic || first.key.mode !== sk.mode)) out.push({ k: 'key', label: `Tonalité ${keyLabel(first.key)}`, note: `l’assistant avait ${keyLabel(sk)}` });
    else if (R.scenes.some((x) => x.key)) out.push({ k: 'key', label: 'Tonalité de chaque scène', note: keyLabel(first && first.key ? first.key : sk) });
    const ch = R.scenes.filter((x) => x.chords);
    if (ch.length) out.push({ k: 'chords', label: `Accords de ${ch.length > 1 ? `${ch.length} scènes` : `la scène « ${ch[0].name} »`}`, note: ch.length === 1 ? chordNames(ch[0]) : ch.map((x) => x.name).slice(0, 4).join(' · ') + (ch.length > 4 ? '…' : '') });
    if (R.scenes.some((x) => x.emotion)) out.push({ k: 'emo', label: 'Émotion de chaque scène' });
    const form = R.song.map((b) => R.scenes[b.i].name + (b.repeat > 1 ? ` ×${b.repeat}` : '')).join(' · ');
    const names = new Set(Object.keys(eff.sections).map(secName));
    const added = R.scenes.filter((x) => !names.has(x.name));
    out.push({ k: 'struct', label: `${R.scenes.length} scène${R.scenes.length > 1 ? 's' : ''} et l’arrangement`, note: (added.length ? `nouvelle${added.length > 1 ? 's' : ''} : ${added.map((x) => x.name).join(', ')} · ` : '') + form });
    if (R.groove.swing !== grooveVals().swing) out.push({ k: 'groove', label: `Swing ${R.groove.swing} %`, note: `l’assistant avait ${grooveVals().swing} %` });
    return out;
  }
  const FR_TONIC = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
  const keyLabel = (k) => `${(FR_TONIC[k.tonic[0]] || k.tonic[0]) + k.tonic.slice(1)} ${k.mode === 'minor' ? 'mineur' : k.mode === 'major' ? 'majeur' : ((HM().MODES.find((m) => m.id === k.mode) || {}).label || k.mode).replace(/ \(mode\)$/, '').toLowerCase()}`;
  function chordNames(sc) {
    try {
      return sc.chords.map((c) => HM().gridChord(sc.key || songKey(), c.degree, c.type, c.acc || 0, c.bass || 0).name).slice(0, 6).join(' · ');
    } catch (e) {
      return '';
    }
  }
  /**
   * Lignes « Pistes » : une par musicien qui a des pistes dans la grille, puis une par piste que personne ne joue (elle aura
   * son musicien, avec son son), puis une par musicien de l'assistant absent de la grille (muet par défaut). Un musicien
   * supprimé dans la grille depuis la création n'a pas de ligne : il est retiré du groupe (forgetGone).
   */
  function readRows(p) {
    const rows = [];
    const built = new Set(S.wiz.builtMus || []);
    const absent = [];
    const orph = orphanTracks(p);
    // pistes de batterie que personne ne joue : elles vont au batteur du groupe s'il y en a un (pas un 2e batteur)
    const host = orph.some((t) => t.type === 'drum') ? drumHost() : null;
    musicians().forEach((mu) => {
      const tr = gridTracksOf(p, mu);
      if (!tr.length) return void (!built.has(mu.id) && (!host || mu.id !== host.id) && absent.push({ mu, tracks: [], absent: true, mute: true }));
      const how = tr.map((t) => retouchOf(p, t));
      const kind = how.includes('hand') ? 'hand' : how.includes('notes') ? 'notes' : how.includes('sound') ? 'sound' : '';
      const fromGrid = (S.gridInst || []).some((i) => i.mu === mu.id);
      rows.push({ mu, tracks: tr, kind, fromGrid, lock: muLocked(mu) || ((kind === 'hand' || kind === 'notes') && tr.some(hasNotes)) });
    });
    orph.forEach((t) =>
      host && t.type === 'drum'
        ? rows.push({ orphan: true, host, tracks: [t], kind: hasNotes(t) ? 'hand' : '', lock: !!locks()[t.id] })
        : rows.push({ orphan: true, tracks: [t], kind: hasNotes(t) ? 'hand' : '', lock: !!locks()[t.id] || hasNotes(t) })
    );
    return [...rows, ...absent];
  }
  /** Le batteur du groupe qui reçoit les pistes de batterie de la grille que personne ne joue (pas verrouillé). */
  function drumHost() {
    const kits = musicians().filter((mu) => mu.kits && !muLocked(mu));
    return kits.find((mu) => mu.role === 'drums') || kits[0] || null;
  }
  const WHY = {
    hand: 'Tes notes, écrites dans la grille',
    notes: 'Notes retouchées dans la grille',
    sound: 'Son changé dans la grille : repris, notes de l’assistant',
    '': 'Pas retouchée',
  };
  function showGridRead() {
    const p = app.project();
    const R = readGrid(p);
    const items = readItems(R);
    const on = Object.fromEntries(READ_ITEMS.map((k) => [k, items.some((x) => x.k === k)]));
    const rows = readRows(p);
    const box = $('#bandConfirm');
    const seg = (r) => {
      const field = r.absent ? 'mute' : 'lock';
      const opts = r.absent ? [[true, 'Muet'], [false, 'Il joue']] : [[false, 'L’assistant la joue'], [true, '🔒 Verrouiller']];
      return h(
        'span',
        { class: 'segmented bgu-seg' + (r.absent ? ' brg-mute' : ''), role: 'radiogroup', 'aria-label': `Piste ${r.orphan ? r.tracks[0].name : r.mu.name}` },
        ...opts.map(([v, label]) =>
          h('button', { type: 'button', role: 'radio', 'data-v': String(v), class: r[field] === v ? 'active' : '', 'aria-checked': String(r[field] === v), onclick: (e) => {
            r[field] = v;
            e.currentTarget.closest('.bgu-row').classList.toggle(r.absent ? 'muted' : 'locked', v);
            e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => {
              const a = b.dataset.v === String(v);
              b.classList.toggle('active', a);
              b.setAttribute('aria-checked', String(a));
            });
          } }, label)
        )
      );
    };
    const badge = (r) =>
      r.absent ? h('span', { class: 'trk-badge absent' }, 'pas dans la grille') : r.kind === 'hand' || r.orphan ? h('span', { class: 'trk-badge hand' }, r.fromGrid ? 'de la grille' : 'ajoutée à la main') : r.kind === 'notes' ? h('span', { class: 'trk-badge retouch' }, '✎ notes retouchées') : r.kind === 'sound' ? h('span', { class: 'trk-badge retouch' }, '✎ son changé') : h('span', { class: 'trk-badge wiz' }, 'assistant');
    const row = (r) =>
      h(
        'div',
        { class: 'bgu-row brg-row' + (r.lock ? ' locked' : '') + (r.absent ? ' brg-absent' + (r.mute ? ' muted' : '') : ''), 'data-mu': r.mu ? r.mu.id : '', 'data-id': r.tracks.length ? r.tracks[0].id : '' },
        h('span', { class: 'bgu-name' }, h('b', {}, r.orphan ? r.tracks[0].name : r.mu.name), badge(r), r.absent ? null : h('small', {}, r.tracks.length > 1 ? `${r.tracks.length} pistes · ` : '', r.host ? `Avec ${r.host.name}` : r.orphan ? 'Un musicien de plus, avec ce son' : WHY[r.kind === 'hand' && !r.fromGrid ? 'hand' : r.kind] || WHY[''])),
        seg(r)
      );
    const check = (it) =>
      h('label', { class: 'brg-item' }, h('input', { type: 'checkbox', checked: true, 'data-k': it.k, onchange: (e) => (on[it.k] = e.target.checked) }), h('span', {}, it.label, it.note ? h('small', {}, ' ', it.note) : null));
    box.replaceChildren(
      h(
        'div',
        { class: 'bcf-card bgu-card brg-card', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'brgTitle' },
        h('h3', { id: 'brgTitle' }, 'Reprendre la grille dans l’assistant'),
        h('p', {}, S.wiz.gridSig ? 'La grille a changé depuis ton dernier passage. ' : '', 'L’assistant reprend tout ce qu’il peut ; pour chaque piste, choisis s’il la joue ou s’il la garde verrouillée.'),
        R.sig !== '4/4' ? h('p', { class: 'bcf-warn' }, `⚠ La grille est en ${R.sig} : l’assistant écrit en 4/4. Verrouille les pistes à garder telles quelles.`) : null,
        h('h4', {}, 'Repris'),
        h('div', { class: 'brg-items' }, ...items.map(check)),
        rows.length ? h('h4', {}, 'Pistes') : null,
        h('div', { class: 'bgu-list' }, ...rows.map(row)),
        h('p', { class: 'bgu-note' }, 'Une piste verrouillée garde ses notes, transposées si la tonalité change ; tu peux la déverrouiller à l’étape Instruments.'),
        h(
          'div',
          { class: 'bcf-actions' },
          h('button', { type: 'button', class: 'btn', id: 'brgSkip', onclick: () => doneRead(null) }, 'Ouvrir sans reprendre'),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-accent', id: 'brgGo', onclick: () => doneRead({ R, on, rows }) }, 'Reprendre et ouvrir l’assistant')
        )
      )
    );
    box.hidden = false;
    requestAnimationFrame(() => $('#brgGo') && $('#brgGo').focus());
  }
  /** Fin de la fenêtre : rien (null) ou reprendre. Puis la création demandée entre-temps (bandeau de la grille). */
  function doneRead(x) {
    hideConfirm();
    if (x) takeGrid(x);
    gridSeen();
    const after = S.afterRead;
    S.afterRead = null;
    if (after === 'create') createWizSong();
  }
  /** Reprend la grille : ce qui est coché, les verrous, les sons changés, les pistes confiées à un nouveau musicien. */
  function takeGrid({ R, on, rows }) {
    const p = app.project();
    applyGridRead(R, on);
    const l = { ...locks() };
    const g = group();
    const mute = [];
    rows.forEach((r) => {
      // musicien de l'assistant absent de la grille : muet (ses colonnes, après la reprise : les musiciens ajoutés changent les colonnes)
      if (r.absent) return void (r.mute && mute.push(r.mu.id));
      r.tracks.forEach((t) => (r.lock ? (l[t.id] = l[t.id] || { key: true }) : delete l[t.id]));
      if (r.orphan || r.lock) return;
      // son changé dans la grille : il devient celui du musicien
      if (r.kind === 'sound' && !r.fromGrid) takeSound(r.mu, r.tracks);
    });
    // les pistes que personne ne joue : un musicien de plus pour chaque instrument (les pistes de batterie d'un même kit
    // ensemble), avec son son, s'il reste de la place ; verrouillé ou non, il joue la piste de la grille
    // batterie : les pistes jouées par l'assistant rejoignent le kit du batteur (verrouillées, elles restent telles quelles 🔒)
    const host = rows.find((r) => r.host);
    const toHost = rows.filter((r) => r.host && !r.lock).flatMap((r) => r.tracks);
    if (host && toHost.length) {
      const ms = musState()[host.host.id];
      gridInstruments({ ...p, tracks: toHost }).forEach((inst) => {
        inst.pieces.forEach((pc) => ms.pieces.push({ piece: pc.piece, on: true, custom: JSON.parse(JSON.stringify(pc.opts)) }));
        inst.mu = host.host.id;
        S.gridInst = [...(S.gridInst || []), inst];
      });
    }
    const orph = rows.filter((r) => r.orphan && !r.host).flatMap((r) => r.tracks);
    gridInstruments({ ...p, tracks: orph }).forEach((inst) => {
      const rec = BG().canAdd(g) && BG().add(g, inst.type, { name: String(inst.name || '').slice(0, 24), ms: BG().msFromGrid(inst, null, S.styleId, S.presetId) });
      if (!rec) return void inst.ids.forEach((id) => (l[id] = l[id] || { key: true })); // groupe complet : la piste reste telle quelle 🔒
      inst.mu = rec.id;
      S.gridInst = [...(S.gridInst || []), inst];
    });
    S.wiz.locks = l;
    forgetGone(p);
    if (mute.length) wizCols().forEach((c) => mute.includes(c.musician) && S.wiz.mute.add(c.id));
    dropListen();
    refresh();
    renderWiz();
    noteWizard(`grille reprise : ${Object.entries(on).filter(([, v]) => v).map(([k]) => k).join(', ') || 'rien'} · ${Object.keys(l).length} piste(s) verrouillée(s)${mute.length ? ` · muets (pas dans la grille) : ${mute.join(', ')}` : ''}`);
  }
  /**
   * Piste générative de la grille : sa courbe de présence est « dessinée » si elle n'est pas celle que l'assistant avait posée
   * (band.pres, js/main.js) ; son envoi Cosmos.
   */
  function ambGrid(t) {
    const pr = t.ambient && Array.isArray(t.ambient.presence) ? t.ambient.presence : null;
    const o = { drawn: !!pr && (!t.band || t.band.pres !== pr.join(',')) };
    if (t.fx && typeof t.fx.sendSpace === 'number') o.space = t.fx.sendSpace;
    return o;
  }
  /** Le son (et ses réglages) des pistes d'un musicien, retouché dans la grille, devient le sien. */
  function takeSound(mu, tracks) {
    const ms = musState()[mu.id];
    if (!ms) return;
    if (mu.kits) {
      tracks.forEach((t) => {
        const piece = ((t.band && t.band.key) || '').split(':')[1];
        const pc = ms.pieces.find((x) => x.piece === piece || x.piece.split('@')[0] === piece);
        if (pc && SS.gridSync.retouch(app.project(), t).sound) pc.custom = soundOf(t);
      });
    } else if (mu.amb) {
      // musicien Ambient : module, réglages, envoi Cosmos et courbe dessinée de la piste générative
      const t = tracks[0];
      const g = ambGrid(t);
      ms.mod = BG().ambMod(t.instrument);
      ms.amb = BG().ambOwn(t.ambient);
      if (typeof g.space === 'number') ms.space = g.space;
      if (g.drawn) ms.drawn = t.ambient.presence.slice();
      else delete ms.drawn;
    } else if (isSmp(mu)) {
      ms.smp = SS.sampler.clean(tracks[0].sampler); // musicien Sampler : le son et les réglages de sa piste Échantillonneur
    } else if (!mu.orch && !mu.horns) {
      ms.custom = soundOf(tracks[0]);
      ms.picked = true;
    }
  }
  /** Ce qui a été supprimé dans la grille depuis la création : musicien retiré du groupe, élément de kit éteint. */
  function forgetGone(p) {
    const built = new Set(S.wiz.builtMus || []);
    if (!built.size) return;
    musicians().forEach((mu) => {
      if (!built.has(mu.id)) return;
      const tr = gridTracksOf(p, mu);
      if (!tr.length) {
        if (BG().canRemove(group())) {
          BG().remove(group(), mu.id);
          BG().purge(S.wiz, [mu.id, ...wizCols().filter((c) => c.musician === mu.id).map((c) => c.id)]);
        }
        return;
      }
      if (mu.kits) {
        const ms = musState()[mu.id];
        const have = new Set(tr.map((t) => ((t.band && t.band.key) || '').split(':')[1]));
        ms.pieces.forEach((pc) => pc.on && !have.has(pc.piece) && !have.has(pc.piece.split('@')[0]) && (pc.on = false));
      }
    });
  }

  /* ----- les pistes verrouillées dans l'écoute ----- */
  /** Ajoute au projet d'écoute les pistes verrouillées (notes des scènes appariées par nom, sinon par position). */
  function listenLocked(proj) {
    const p = app.project();
    const tr = lockedTracks();
    if (!tr.length) return;
    try {
      SS.commitScene(p);
    } catch (e) {
      /* ignore */
    }
    const match = SS.gridSync.matchScenes(p.scenes, proj.scenes);
    tr.forEach((t0) => {
      const t = JSON.parse(JSON.stringify(t0));
      delete t.band;
      t.id = LID('lock:' + t0.id);
      t.col = 'lock:' + t0.id;
      t.locked = true;
      proj.scenes.forEach((sc) => {
        const os = match.get(sc.id);
        const d = os && os.data && os.data[t0.id];
        const free = (locks()[t0.id].free || []).includes(sc.sec); // déverrouillée pour cette scène : l'assistant la joue
        sc.data[t.id] = d && !free ? (locks()[t0.id].key ? SS.gridSync.transposeData(d, os.key, sc.key) : JSON.parse(JSON.stringify(d))) : t0.type === 'drum' ? { steps: new Array(sc.bars * SPB()).fill(0) } : { events: [] };
      });
      proj.tracks.push(t);
    });
  }
  /** Notes d'une scène vidées (même forme : pas à zéro, aucun événement). */
  const emptyData = (d, bars) => ({ ...(Array.isArray(d.steps) ? { steps: new Array(bars * SPB()).fill(0) } : {}), ...(Array.isArray(d.events) ? { events: [] } : {}) });
  /** Sections où un musicien verrouillé est déverrouillé (l'assistant y joue). */
  function muFree(id) {
    const mu = id && muById(id);
    const tr = mu ? gridTracksOf(app.project(), mu) : [];
    return tr.length && locks()[tr[0].id] ? locks()[tr[0].id].free || [] : [];
  }
  /** Change le verrou de pistes : free (sections déverrouillées) ou ok (alerte « Laisser ainsi ») += secs. */
  function lockAdd(ids, field, secs) {
    const l = { ...locks() };
    ids.forEach((id) => l[id] && (l[id] = { ...l[id], [field]: [...new Set([...(l[id][field] || []), ...secs])] }));
    S.wiz.locks = l;
    dropListen();
    refresh();
    renderWiz();
  }
  /**
   * Alertes : scènes où les accords de l'assistant ne sont plus ceux sur lesquels une piste verrouillée a été écrite
   * (scène de la grille appariée par nom, sinon par position ; degrés si la piste suit la tonalité, sinon noms d'accords).
   * [{ name, ids, secs: [{ sec, name }] }] : une par musicien verrouillé (ou piste que personne ne joue).
   */
  function lockAlerts() {
    const tr = S.wiz ? lockedTracks() : [];
    if (!tr.length) return [];
    let res = null;
    try {
      res = wizSong().res;
    } catch (e) {
      return [];
    }
    if (!res) return [];
    const p = app.project();
    const match = SS.gridSync.matchScenes(p.scenes, res.scenes);
    const sigOf = (chords, key, rel) =>
      (chords || [])
        .map((c) => (rel ? `${c.step}:${c.degree}:${c.type}:${c.acc || 0}:${c.bass || 0}` : `${c.step}:${HM().gridChord(key, c.degree, c.type, c.acc || 0, c.bass || 0).name}`))
        .join(' ');
    const groups = [];
    musicians().forEach((mu) => muLocked(mu) && groups.push({ name: mu.name, ids: gridTracksOf(p, mu).map((t) => t.id) }));
    const inGroup = new Set(groups.flatMap((g) => g.ids));
    tr.filter((t) => !inGroup.has(t.id)).forEach((t) => groups.push({ name: t.name, ids: [t.id] }));
    return groups
      .map((g) => {
        const l = locks()[g.ids[0]];
        const secs = res.scenes
          .filter((sc) => {
            const os = match.get(sc.id);
            if (!os || !os.grid || !os.grid.chords || !os.grid.chords.length || !os.key || !sc.key) return false;
            if ((l.free || []).includes(sc.sec) || (l.ok || []).includes(sc.sec)) return false;
            if (!g.ids.some((id) => os.data && os.data[id] && hasNotesIn(os.data[id]))) return false;
            const rel = !!l.key;
            return sigOf(os.grid.chords, os.key, rel) !== sigOf(sc.grid ? sc.grid.chords : [], sc.key, rel);
          })
          .map((sc) => ({ sec: sc.sec, name: sc.name }));
        return { ...g, secs };
      })
      .filter((g) => g.secs.length);
  }
  const hasNotesIn = (d) => (Array.isArray(d.steps) && d.steps.some((v) => v > 0)) || (Array.isArray(d.events) && d.events.length > 0);
  /** Bandeau d'alerte (étapes Instruments et Accords). */
  function lockWarn() {
    const al = lockAlerts();
    if (!al.length) return null;
    return h(
      'div',
      { class: 'bw-lockwarn', id: 'bwLockWarn', role: 'status' },
      ...al.map((a) => {
        const sn = a.secs.map((x) => x.name).join(', ');
        const one = a.secs.length === 1;
        return h(
          'div',
          { class: 'bw-lockwarn-row', 'data-ids': a.ids.join(',') },
          h('span', { class: 'bw-lockwarn-ic', 'aria-hidden': 'true' }, '⚠'),
          h('span', { class: 'bw-lockwarn-txt' }, 'Tu as changé les accords ', one ? 'de la scène ' : 'des scènes ', h('b', {}, sn), ' : ', h('b', {}, a.name), ' 🔒 y joue encore les anciens.'),
          h('button', { type: 'button', class: 'btn btn-small bw-lockfree', onclick: () => lockAdd(a.ids, 'free', a.secs.map((x) => x.sec)) }, one ? `La déverrouiller pour ${sn}` : 'La déverrouiller pour ces scènes'),
          h('button', { type: 'button', class: 'btn btn-small bw-lockok', onclick: () => lockAdd(a.ids, 'ok', a.secs.map((x) => x.sec)) }, 'Laisser ainsi')
        );
      })
    );
  }

  /** « brouillon du 17/11 à 14:32 » ou « chanson créée le … » */
  function draftWhen(d) {
    const t = new Date(d.createdAt || d.savedAt || 0);
    const fmt = `${t.toLocaleDateString('fr-FR')} à ${t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    return d.createdAt ? `chanson créée le ${fmt}` : `brouillon du ${fmt}`;
  }
  /** « Nouvelle chanson… » (menu de l'application) : l'assistant sur une chanson vide. */
  function openWizard({ fresh = true, grid = null } = {}) {
    if (S.wiz) leave(); // déjà ouvert : on repart de zéro
    S.group = null; // le groupe repart de celui de l'inspiration
    S.gridInst = grid && grid.length ? grid : null; // ou des instruments de la grille (open)
    // les sons choisis pour la chanson précédente (ou repris de sa grille) ne passent pas à celle-ci :
    // sinon une Basse « Saw Bass » reprise d'une grille remplaçait la contrebasse de Calle de la Luna
    S.cache = {};
    resetAdd();
    // keys / grids / emos : étape Accords (tonalité, grille, émotion par section) ; parts : réglages par scène (batterie,
    // basse, nappes, arpèges) ; form / secs / skey : arrangement, scènes et tonalité retouchés (specEff) ; chars : caractère et notes par phrase par section (réglages du moteur, sans écran) ; melPanel : état du panneau Mélodie par section ; snap : aimant de la grille ; gsel : accord sélectionné ; insp : fenêtre d'inspiration
    S.wiz = {
      step: 1, seen: new Set([1]), seed: 0, off: new Set(), mute: new Set(), solo: new Set(), sig: null, res: null, fresh, mel: S.mel, vol: new Map(), mix: null, mixScope: 'song', mixOpen: null, mixTab: 'eq', hscene: null, hsec: null, tempo: null, tempoFor: null,
      plans: {}, pseeds: {}, keys: {}, grids: {}, peds: {}, emos: {}, chars: {}, parts: {}, kinds: {}, melPanel: {}, melSec: null, form: null, secs: {}, skey: null, snap: 'beat', gsel: null, insp: null, fx: {},
    };
    show();
    draftStart();
    if (fresh) noteWizard(`ouvert sur une chanson vide « ${app.project().title} » [${app.project().id}]`);
  }

  /* ---------- Brouillon : l'état de l'assistant, rangé dans le projet (project.wizard) ----------
   * Rien n'est créé : seulement un champ du projet, enregistré comme toute modification (js/main.js setWizardDraft).
   * L'assistant s'écrit tout seul (débouncé) dès que son état diffère de celui de l'ouverture ; fermer le garde. */
  /** L'état vivant, prêt pour SS.wizDraft.pack (le panneau Mélodie en cours est relu). */
  function draftSrc() {
    const w = { ...S.wiz };
    if (w.melSec != null) w.melPanel = { ...w.melPanel, [w.melSec]: SS.melodyPanel.getState() };
    return { mode: S.mode, styleId: S.styleId, presetId: S.presetId, cover: S.cover, film: S.film, group: group(), gridInst: S.gridInst, cache: S.cache, hide: S.hide, mel: S.mel, accOpen: S.accOpen, tracksOpen: S.tracksOpen, w };
  }
  /** Le brouillon (enveloppe v, savedAt, createdAt, state) de l'assistant ouvert. */
  function wizSnapshot(createdAt) {
    const d = { v: SS.wizDraft.VERSION, savedAt: Date.now(), state: SS.wizDraft.pack(draftSrc()) };
    const c = createdAt || S.wiz.createdAt;
    if (c) d.createdAt = c;
    if (S.wiz.builtSig) d.builtSig = S.wiz.builtSig; // ce qui est dans la grille (SS.wizDraft.pending)
    if (S.wiz.gridSig) d.gridSig = S.wiz.gridSig; // la grille lors du dernier passage de l'assistant (relue ou créée)
    if (S.wiz.builtMus) d.builtMus = S.wiz.builtMus;
    try {
      const lab = stepInfo(S.wiz.step).label;
      if (lab) d.stepLabel = String(lab); // affiché dans « Mes chansons » (badge Assistant)
    } catch (e) {
      /* étape inconnue : pas de nom */
    }
    return d;
  }
  /** Mélodie « Mix »… : les caches du catalogue (instruments choisis) ne gardent que ce qui existe encore. */
  function cleanCache(raw) {
    const out = {};
    B().STYLES.forEach((st) =>
      st.presets.forEach((p) => {
        const r = raw && raw[p.id];
        if (!r || typeof r !== 'object') return;
        const o = {};
        p.musicians.forEach((mu) => {
          const x = r[mu.id];
          if (!x || typeof x !== 'object') return;
          if (mu.kits) {
            const pieces = Array.isArray(x.pieces) ? x.pieces : [];
            o[mu.id] = {
              on: true,
              kit: mu.kits.includes(x.kit) ? x.kit : mu.kits[0],
              pieces: pieces.filter((q) => q && typeof q.piece === 'string').map((q) => ({ piece: q.piece, on: q.on !== false, ...(q.custom && typeof q.custom === 'object' ? { custom: q.custom } : {}) })),
            };
          } else {
            o[mu.id] = { on: true, pick: Number.isInteger(x.pick) && x.pick >= 0 && x.pick < mu.pick.length ? x.pick : 0, custom: x.custom && typeof x.custom === 'object' ? x.custom : null };
            if (x.picked) o[mu.id].picked = true;
          }
        });
        out[p.id] = o;
      })
    );
    return out;
  }
  /** Rouvre l'assistant dans l'état d'un brouillon. false : brouillon inutilisable (version inconnue, inspiration disparue…). */
  function wizRestore(snap) {
    const d = SS.wizDraft.clean(snap);
    const x = d && SS.wizDraft.unpack(d.state);
    const st = x && B().STYLES.find((s) => s.id === x.styleId);
    const pr = st && st.presets.find((p) => p.id === x.presetId);
    if (!pr) return false;
    if (S.wiz) leave();
    S.styleId = st.id;
    S.presetId = pr.id;
    S.mode = x.mode;
    S.cover = x.mode === 'cover' ? { ...COVER_DEFAULT(), ...(x.cover || {}) } : x.cover ? { ...COVER_DEFAULT(), ...x.cover } : null;
    S.film = x.film && Array.isArray(x.film.cues) && x.film.cues.length ? x.film : null;
    // groupe : celui du brouillon ; un brouillon v1 (musiciens « dans le groupe » ou non, sans liste) est migré
    const g = BG().clean(x.group, pr) || BG().fromV1(pr, x.cache && x.cache[pr.id]);
    S.group = { ...g, style: st.id };
    resetAdd();
    S.cache = cleanCache(x.cache);
    S.gridInst = x.gridInst;
    S.hide = x.hide;
    S.mel = { ...MEL_DEFAULT, ...(x.mel || {}) };
    S.accOpen = x.accOpen;
    S.tracksOpen = x.tracksOpen;
    S.wiz = {
      seed: 0, off: new Set(), mute: new Set(), solo: new Set(), sig: null, res: null, mel: S.mel, vol: new Map(), mix: null, mixScope: 'song', mixOpen: null, mixTab: 'eq', hscene: null, hsec: null, tempo: null, tempoFor: null,
      plans: {}, pseeds: {}, keys: {}, grids: {}, peds: {}, emos: {}, chars: {}, parts: {}, kinds: {}, melPanel: {}, form: null, secs: {}, skey: null, snap: 'beat', gsel: null, efilter: 0, fresh: false, fx: {},
      ...x.w, step: 1, melSec: null, insp: null, createdAt: d.createdAt, builtSig: d.builtSig, gridSig: d.gridSig, builtMus: d.builtMus,
    };
    // brouillon d'avant l'étape « Effets et transitions » (v < 3), puis d'avant l'étape « Arrangement » (v < 4) : les étapes
    // de Finaliser ont gagné un numéro à chaque fois (Mix était à ST.arr avant la v3)
    const shift = (from) => {
      const up = (m) => (typeof m === 'number' && m >= from ? m + 1 : m);
      x.w.step = up(x.w.step);
      x.w.seen = new Set([...x.w.seen].map(up));
    };
    if (d.v < 3) shift(ST.arr);
    if (d.v < 4) shift(ST.arr);
    S.wiz.seen = new Set(x.w.seen);
    const n = x.w.step;
    if (n > 1 && n <= ST.pick && canGo(n)) S.wiz.step = n;
    S.wiz.seen.add(S.wiz.step);
    show();
    draftStart();
    return true;
  }
  /** Bouton ✦ Assistant (projet qui garde un brouillon) : rouvre l'assistant du projet, à l'étape et à la scène où il en était. */
  function resume() {
    const d = app.project().wizard;
    if (!d) return false;
    if (wizRestore(d)) {
      noteWizard(`repris depuis le brouillon de « ${app.project().title} » [${app.project().id}] (${draftWhen(d)}, étape ${S.wiz ? S.wiz.step : '?'})`);
      maybeReadGrid();
      return true;
    }
    app.toast('Ce brouillon ne peut plus être rouvert (inspiration ou version inconnue).');
    return false;
  }
  const hasDraft = () => !!(app && app.project().wizard);

  let draftTimer = 0;
  let draftTick = 0;
  const draftSig = () => JSON.stringify(SS.wizDraft.pack(draftSrc()));
  /** L'état de l'ouverture sert de référence : un assistant ouvert puis fermé sans rien changer n'écrit rien. */
  function draftStart() {
    S.wiz.draftSig = draftSig();
    clearInterval(draftTick);
    draftTick = setInterval(saveDraft, 1500);
    draftInfo();
  }
  function draftSoon() {
    if (!S.wiz) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 450);
  }
  /** Écrit le brouillon dans le projet s'il a changé (createdAt : la chanson vient d'être créée). */
  function saveDraft(createdAt) {
    clearTimeout(draftTimer);
    if (!S.wiz || !app) return;
    const sig = draftSig();
    if (sig === S.wiz.draftSig && !createdAt) return;
    S.wiz.draftSig = sig;
    if (createdAt) S.wiz.createdAt = createdAt;
    app.setWizardDraft(wizSnapshot());
    draftInfo();
  }
  function draftInfo() {
    const e = $('#bandDraft');
    if (!e || !S.wiz) return;
    const t = app.project().wizard ? new Date(app.project().wizard.savedAt) : null;
    e.hidden = !t;
    e.textContent = t ? 'Brouillon enregistré' : '';
    e.title = t ? `Enregistré dans le projet à ${t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} : « Reprendre l’assistant » dans le menu le rouvre tel quel.` : '';
  }
  function show() {
    SS.audio.ensureCtx();
    if (!S.styleId) {
      S.styleId = B().STYLES[0].id;
      S.presetId = style().presets[0].id;
    }
    S.sel = null;
    renderStyles();
    renderPresets();
    renderSong();
    renderMode();
    refresh();
    renderWiz();
    // l'assistant prend la place de la zone des pistes ; la barre du haut reste (Lecture, tempo, position, tonalité)
    el.setAttribute('open', '');
    document.body.classList.add('wizard-mode');
    app.wizardMode(true);
    updateTransport();
    requestAnimationFrame(() => {
      const a = $('#bandPresets .band-preset.active');
      a && a.scrollIntoView({ block: 'nearest' });
    });
  }

  /* ---------- Confirmation : la chanson remplace le projet en cours ---------- */
  function showSongConfirm(n) {
    const pr = app.project();
    const p = preset();
    const notes = pr.tracks.filter((t) => app.hasNotes(t)).length;
    const box = $('#bandConfirm');
    box.replaceChildren(
      h(
        'div',
        { class: 'bcf-card', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'bcfTitle', 'aria-describedby': 'bcfText' },
        h('h3', { id: 'bcfTitle' }, 'Remplacer le projet par la chanson ?'),
        h(
          'p',
          { id: 'bcfText' },
          cover()
            ? `« Créer la chanson » écrit la reprise « ${S.cover.title.trim() || 'Reprise'} » : ${n} piste${n > 1 ? 's' : ''}, les scènes et l'arrangement. `
            : `« Créer la chanson » écrit une chanson dans l'esprit de « ${p.song} » : ${n} piste${n > 1 ? 's' : ''}, les scènes et l'arrangement. `,
          `Elle remplace ${pr.tracks.length > 1 ? `les ${pr.tracks.length} pistes` : 'la piste'}, ${pr.scenes.length > 1 ? `les ${pr.scenes.length} scènes` : 'la scène'} et l'arrangement actuels.`
        ),
        notes ? h('p', { class: 'bcf-warn' }, `⚠ ${notes} piste${notes > 1 ? 's' : ''} contien${notes > 1 ? 'nent' : 't'} des notes : Ctrl+Z pour revenir en arrière, et la chanson actuelle reste dans « Mes chansons » (ses versions).`) : null,
        h(
          'div',
          { class: 'bcf-actions' },
          h('button', { type: 'button', class: 'btn', id: 'bcfBack', onclick: hideConfirm }, 'Retour'),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-accent', id: 'bcfSong', onclick: () => createWizSong(true) }, 'Remplacer par la chanson')
        )
      )
    );
    box.hidden = false;
    requestAnimationFrame(() => $('#bcfSong').focus());
  }

  /* ---------- Mettre la grille à jour : la chanson est déjà dans la grille (bascule Assistant | Grille) ----------
   * Les pistes retouchées dans la grille sont gardées par défaut (on peut les régénérer), les pistes ajoutées à la main
   * restent toujours, les autres sont régénérées. */
  function showGridUpdate(gp) {
    const p = app.project();
    const lk = (t) => !!locks()[t.id];
    // choix par piste retouchée : tout garder, garder le son et refaire les notes, régénérer (notes retouchées : tout garder)
    const choice = new Map(gp.retouched.filter((t) => !lk(t)).map((t) => [t.id, SS.gridSync.retouch(p, t).notes ? 'keep' : 'sound']));
    const names = (list) => list.map((t) => t.name).join(', ');
    const locked = p.tracks.filter(lk);
    const box = $('#bandConfirm');
    const CH = [['keep', '🔒 Tout garder'], ['sound', 'Garder le son, refaire les notes'], ['redo', 'Régénérer']];
    const row = (t) => {
      const r = SS.gridSync.retouch(p, t);
      return h(
        'div',
        { class: 'bgu-row' + (choice.get(t.id) === 'keep' ? ' locked' : ''), 'data-id': t.id },
        h('span', { class: 'bgu-name' }, t.name, h('span', { class: 'trk-badge retouch' }, r.notes ? '✎ notes retouchées' : '✎ son changé')),
        h(
          'span',
          { class: 'segmented bgu-seg', role: 'radiogroup', 'aria-label': `Piste ${t.name}` },
          ...CH.map(([v, label]) =>
            h('button', { type: 'button', role: 'radio', 'data-v': v, class: choice.get(t.id) === v ? 'active' : '', 'aria-checked': String(choice.get(t.id) === v), onclick: (e) => {
              choice.set(t.id, v);
              e.currentTarget.closest('.bgu-row').classList.toggle('locked', v === 'keep');
              e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => {
                const on = b.dataset.v === v;
                b.classList.toggle('active', on);
                b.setAttribute('aria-checked', String(on));
              });
            } }, label)
          )
        )
      );
    };
    const go = () => {
      const keep = gp.retouched.filter((t) => choice.get(t.id) === 'keep').map((t) => t.band.col);
      const sound = Object.fromEntries(gp.retouched.filter((t) => choice.get(t.id) === 'sound').map((t) => [t.band.col, t.id]));
      createWizSong(true, keep, sound);
    };
    const choosable = gp.retouched.filter((t) => !lk(t));
    // musiciens ajoutés dans l'assistant depuis la dernière création : leurs pistes arrivent dans la grille
    const inGrid = new Set(p.tracks.filter((t) => t.band && t.band.col).map((t) => t.band.col));
    const added = [...new Set(wizCols().filter((c) => !S.wiz.off.has(c.id) && !inGrid.has(c.id)).map((c) => c.musician))].map(muById).filter((mu) => mu && !muLocked(mu));
    box.replaceChildren(
      h(
        'div',
        { class: 'bcf-card bgu-card', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'bguTitle' },
        h('h3', { id: 'bguTitle' }, 'Mettre la grille à jour ?'),
        h('p', {}, 'L’assistant réécrit ses pistes avec tes changements.', S.wiz.gridRead ? ' Tempo, tonalité, accords et scènes repris de la grille sont gardés.' : '', choosable.length ? ` ${choosable.length > 1 ? `${choosable.length} pistes ont été retouchées` : 'Une piste a été retouchée'} dans la grille :` : ''),
        h(
          'div',
          { class: 'bgu-list' },
          ...choosable.map(row),
          locked.length ? h('div', { class: 'bgu-row locked' }, h('span', { class: 'bgu-name' }, names(locked), h('span', { class: 'trk-badge lock' }, '🔒 verrouillée' + (locked.length > 1 ? 's' : ''))), h('small', {}, 'gardée' + (locked.length > 1 ? 's' : '') + ' telle' + (locked.length > 1 ? 's' : '') + ' quelle' + (locked.length > 1 ? 's' : ''))) : null,
          added.length ? h('div', { class: 'bgu-row' }, h('span', { class: 'bgu-name' }, names(added), h('span', { class: 'trk-badge wiz' }, added.length > 1 ? 'nouveaux' : 'nouveau')), h('small', {}, added.length > 1 ? 'ajoutés à la grille' : 'ajouté à la grille')) : null,
          gp.fresh.length ? h('div', { class: 'bgu-row' }, h('span', { class: 'bgu-name' }, names(gp.fresh)), h('small', {}, gp.fresh.length > 1 ? 'régénérées (pas retouchées)' : 'régénérée (pas retouchée)')) : null,
          gp.hand.filter((t) => !lk(t)).length ? h('div', { class: 'bgu-row' }, h('span', { class: 'bgu-name' }, names(gp.hand.filter((t) => !lk(t))), h('span', { class: 'trk-badge hand' }, 'ajoutée à la main')), h('small', {}, 'toujours gardée' + (gp.hand.length > 1 ? 's' : ''))) : null
        ),
        choosable.length ? h('p', { class: 'bgu-note' }, '« Garder le son, refaire les notes » : la piste garde son son, son volume, son mix et ses effets, et rejoue les accords de l’assistant. « Tout garder » : ses notes ne suivent plus l’assistant.') : null,
        h('p', { class: 'bgu-note' }, 'Ctrl+Z annule la mise à jour.'),
        h(
          'div',
          { class: 'bcf-actions' },
          // ouverte en passant à la Grille : « Plus tard » y va quand même, sans mettre à jour (le bandeau le rappelle)
          h('button', { type: 'button', class: 'btn', id: 'bcfBack', onclick: () => (S.toGrid ? leave() : hideConfirm()) }, 'Plus tard'),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-accent', id: 'bguGo', onclick: go }, 'Mettre à jour la grille')
        )
      )
    );
    box.hidden = false;
    requestAnimationFrame(() => $('#bguGo').focus());
  }

  /**
   * Bouton Grille (barre du haut) et « Voir la grille » : la chanson déjà créée dans la grille y est mise à jour avec les
   * changements de l'assistant (instrument ajouté, accords…), en une étape Ctrl+Z. Des pistes retouchées à la main : la
   * fenêtre « Mettre la grille à jour ? » demande d'abord. Chanson jamais créée : on regarde la grille sans rien écrire.
   */
  function toGrid() {
    if (!S.wiz) return;
    if (!$('#bandConfirm').hidden) return; // une fenêtre attend un choix
    const pr = app.project();
    const d = wizSnapshot();
    const gp = d.createdAt && SS.wizDraft.pending(d) && pr.tracks.length && SS.gridSync && SS.gridSync.plan(pr);
    if (!gp) return leave();
    S.toGrid = true;
    if (gp.retouched.some((t) => !locks()[t.id])) createWizSong(); // fenêtre de choix (Plus tard : grille sans mise à jour)
    else createWizSong(true);
    if (S.wiz && $('#bandConfirm').hidden) leave(); // rien à écrire (aucune piste cochée) : on va quand même à la grille
  }

  function hideConfirm() {
    const box = $('#bandConfirm');
    if (box) box.hidden = true;
  }

  /** Quitte le mode assistant sans rien écrire : l'écoute s'arrête, la barre du haut redevient celle du projet. */
  function leave({ keep = true } = {}) {
    S.toGrid = false;
    if (!S.wiz) return;
    closeWizSheet();
    if (SS.wizAutoMix) SS.wizAutoMix.close();
    if (keep) saveDraft(); // fermer garde le brouillon (rien d'autre n'est écrit)
    clearTimeout(draftTimer);
    clearInterval(draftTick);
    hideConfirm();
    dropListen();
    leaveMel();
    S.wiz = null;
    BS().setMeter('4/4');
    if (SS.syncMeta) SS.syncMeta(); // barre du haut : de nouveau la mesure du projet
    el.removeAttribute('open');
    document.body.classList.remove('wizard-mode');
    app.wizardMode(false);
  }
  const active = () => !!S.wiz;
  /** Mesure de la chanson de l'assistant ([3, 4]…), null hors assistant (barre du haut, js/main.js syncMeta). */
  const wizSig = () => (S.wiz ? sigOf().split('/').map(Number) : null);
  /** Pas précédent / suivant (boutons cachés #bwBack / #bwNext, Alt + flèches). */
  const stepBy = (d) => S.wiz && goStep(S.wiz.step + d);

  /* ---------- Pont pour Claude (js/claude-tools.js : StepSeq.assistant…) ----------
   * Mêmes actions que les clics de l'assistant, sur des identifiants internes (sections, musiciens, jetons de son) ;
   * la lecture des noms (« Refrain », « Am », « Fa mineur ») est faite par js/claude-tools.js. Tout reste un brouillon de
   * l'assistant (enregistré tout seul) : rien ne touche la grille avant creer(). Une erreur est levée en clair. */
  const claude = (() => {
    const err = (m) => {
      throw new Error(m);
    };
    const fold = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const need = () => S.wiz || err('l’assistant n’est pas ouvert : StepSeq.assistantOuvrir()');
    const needPlan = () => {
      need();
      if (tplStyle()) err('un style de modèles est choisi : choisis un style ordinaire avec assistantStyle({ style })');
      if (!preset() || !spec()) err('choisis d’abord un style : StepSeq.assistantStyle({ style })');
    };
    /** Après une action : le brouillon s'enregistre et l'étape se redessine. */
    const touched = () => {
      if (S.wiz) {
        renderWiz();
        draftSoon();
      }
    };
    function secId(ref) {
      const sp = specEff();
      const ids = Object.keys(sp.sections);
      if (ref == null || ref === '') {
        const res = wizSong().res;
        return res ? curScene(res).sec : ids[0];
      }
      const id = ids.find((x) => x === ref) || ids.find((x) => fold(secName(x)) === fold(ref)) || ids.find((x) => fold(secName(x)).startsWith(fold(ref)));
      return id || err(`scène inconnue : « ${ref} ». Scènes : ${ids.map((x) => `${secName(x)} (${x})`).join(', ')}`);
    }
    /** La scène telle que l'étape Accords la voit : { id, sec, bars, key } (même hors de l'arrangement). */
    function sceneOf(id) {
      const res = wizSong().res;
      const s = res && res.scenes.find((x) => x.sec === id);
      if (s) return s;
      const sec = specEff().sections[id];
      return { id, sec: id, bars: sec.bars, key: S.wiz.keys[id] || (sec.key ? parseKeyStr(sec.key) : songKey()) };
    }
    function muId(ref) {
      const list = musicians();
      const mu = list.find((m) => m.id === ref) || list.find((m) => fold(labelOf(m)) === fold(ref)) || list.find((m) => fold(labelOf(m)).startsWith(fold(ref)));
      return mu || err(`musicien inconnu : « ${ref} ». Musiciens : ${list.map((m) => `${labelOf(m)} (${m.id})`).join(', ')}`);
    }
    const stepKey = () => {
      const r = stepRef(S.wiz.step);
      return r && r.inst ? `instrument ${r.inst}` : r;
    };
    function etat() {
      if (!S.wiz) return { ouvert: false, brouillon: hasDraft() };
      const st = style();
      const p = preset();
      const out = { ouvert: true, etape: stepKey(), style: st ? st.id : null, inspiration: p ? { id: p.id, chanson: p.song, artiste: p.artist } : null };
      if (!p || !spec() || tplStyle()) return out;
      const ms = musState();
      out.musiciens = musicians().map((m) => ({ id: m.id, nom: labelOf(m), type: kindNow(m) || 'effets', son: soundName(m, ms[m.id]) }));
      out.tempo = tempo();
      out.tonalite = songKey();
      const sp = specEff();
      out.scenes = Object.keys(sp.sections).map((id) => {
        const sc = sceneOf(id);
        return { id, nom: secName(id), mesures: sc.bars, tonalite: sc.key, grille: gridOf(sc).map((c) => ({ pas: c.step, duree: c.len, accord: chordOf(sc.key, c).name })), jeu: jeuScene(id) };
      });
      out.structure = formOf().map((b) => ({ scene: b.id, fois: b.repeat }));
      return out;
    }
    const styles = () =>
      B().STYLES.map((s) => ({ style: s.id, nom: s.label, inspirations: s.presets.map((p) => ({ id: p.id, chanson: p.song, artiste: p.artist, annee: p.year, tempo: p.tempo })) }));
    function sons(type) {
      needPlan();
      if (!BG().TYPES.includes(type)) err(`type inconnu : « ${type} » (${BG().TYPES.join(', ')})`);
      const rc = recFor(type);
      if (type === 'drums') return rc.kits.map((k) => ({ son: k, nom: (B().KITS[k] || { label: k }).label }));
      if (type === 'orch') return SS.orchestra.ENSEMBLES.map((e) => ({ son: e.id, nom: e.label }));
      if (type === 'horns') return SS.horns.FORMS.map((f) => ({ son: f.id, nom: `${f.label} (${SS.horns.players(f.id).map((x) => x.label).join(', ')})` }));
      if (type === 'ambient') return BG().AMB_MODS.map((id) => ({ son: id, nom: `${SS.ambient.MODULES[id].label} (${SS.ambient.MODULES[id].sub})` }));
      if (type === 'sampler') {
        // boucles ★ du style, puis Mes sons (« user:clé »), puis toute la bibliothèque de départ
        const star = new Set(rc.pick);
        const row = (son, src) => ({ son, nom: SMU().about(src).nom, info: SMU().about(src).meta, ...(star.has(son) ? { conseille: true } : {}) });
        return [...rc.pick.map((id) => row(id, { lib: 'depart', id })), ...SS.sampler.userList().filter((x) => !x.coup).map((x) => row('user:' + x.key, { lib: 'user', key: x.key, name: x.name })), ...SS.samplerBand.departLoops().flatMap((g) => g.sons).filter((x) => !star.has(x.id)).map((x) => row(x.id, { lib: 'depart', id: x.id }))];
      }
      return rc.pick.map((tok) => ({ son: tok, nom: B().describe(B().choiceOpts(tok, rc.cat)).name }));
    }
    function ouvrir() {
      if (S.wiz) return 'déjà ouvert';
      if (hasDraft() && resume()) return 'brouillon repris';
      open();
      return S.wiz ? 'ouvert' : err('l’assistant ne s’est pas ouvert');
    }
    function etape(ref) {
      need();
      const n = typeof ref === 'object' ? stepNum(ref) : stepNum(ref);
      if (!n) err(`étape inconnue : « ${typeof ref === 'object' ? JSON.stringify(ref) : ref} »`);
      if (!canGo(n)) err('choisis d’abord un style et une inspiration');
      goStep(n);
      draftSoon();
      return stepKey();
    }
    function setStyleOf(id, pid) {
      need();
      const st = B().STYLES.find((s) => s.id === id);
      if (!st) err(`style inconnu : « ${id} » (${B().STYLES.map((s) => s.id).join(', ')})`);
      setStyle(id);
      if (pid) {
        const p = st.presets.find((x) => x.id === pid);
        if (!p) err(`inspiration inconnue pour ${st.label} : « ${pid} » (${st.presets.map((x) => x.id).join(', ')})`);
        if (S.presetId !== pid) setPreset(pid);
      }
      touched();
    }
    function setSound(mu, tok) {
      const ms = musState()[mu.id];
      if (mu.kits) {
        if (!B().KITS[tok]) err(`kit inconnu : « ${tok} » (${Object.keys(B().KITS).join(', ')})`);
        ms.kit = tok;
      } else if (mu.horns) {
        if (!SS.horns.FORM[tok]) err(`formation inconnue : « ${tok} » (${SS.horns.FORMS.map((f) => f.id).join(', ')})`);
        ms.form = tok;
        delete ms.add;
      } else if (mu.orch) {
        if (!SS.orchestra.ENS[tok]) err(`effectif inconnu : « ${tok} » (${SS.orchestra.ENSEMBLES.map((e) => e.id).join(', ')})`);
        ms.ens = tok;
      } else if (mu.amb) {
        if (!BG().AMB_MODS.includes(tok)) err(`module inconnu : « ${tok} » (${BG().AMB_MODS.join(', ')})`);
        const prev = ambInfo(ms).label;
        ms.mod = tok;
        if (BG().stripNum(mu.name) === prev) BG().rename(group(), mu.id, BG().freeName(group().list, ambInfo(ms).label, mu.id), baseNameOf(mu)); // il porte le nom de son module
      } else if (isSmp(mu)) {
        // musicien Sampler : un son de départ (id) ou de Mes sons (« user:clé »)
        const u = /^user:/.test(tok) ? SS.sampler.userList().find((x) => x.key === tok.slice(5)) : null;
        const src = u ? { lib: 'user', key: u.key, name: u.name } : { lib: 'depart', id: tok };
        if (!SS.sampler.findSound(src)) err(`son inconnu : « ${tok} » (assistantSons('sampler'))`);
        const mode = ms.smp && ms.smp.mode;
        ms.smp = SS.sampler.settingsFor(src, { tempo: tempo() });
        if (mode === 'tranches') Object.assign(ms.smp, { mode, chop: SMU().chopFor(ms.smp) });
      } else {
        const i = picksOf(mu).indexOf(tok);
        if (i >= 0) setPick(mu, ms, i);
        else {
          ms.custom = B().choiceOpts(tok, catOf(mu));
          ms.picked = true;
        }
      }
    }
    function addMu(type, tok, name) {
      needPlan();
      if (!BG().TYPES.includes(type)) err(`type inconnu : « ${type} » (${BG().TYPES.join(', ')})`);
      if (!BG().canAdd(group())) err('le groupe est complet (10 musiciens)');
      // musicien Ambient : il porte le nom de son module (Jardin par défaut)
      const amb = type === 'ambient' && !name ? SS.ambient.MODULES[BG().ambMod(tok)].label : null;
      const rec = BG().add(group(), type, { name: name || (amb && BG().freeName(group().list, amb)) });
      if (tok) {
        try {
          setSound(muById(rec.id), tok);
        } catch (e) {
          BG().remove(group(), rec.id);
          throw e;
        }
      }
      groupChanged();
      touched();
      return muById(rec.id);
    }
    function editMu(ref, { son, type, nom, retirer }) {
      needPlan();
      const mu = muId(ref);
      if (retirer) {
        if (!BG().canRemove(group())) err('le groupe garde au moins 2 musiciens');
        removeMember(mu.id);
        touched();
        return null;
      }
      if (type) {
        if (!BG().TYPES.includes(type)) err(`type inconnu : « ${type} » (${BG().TYPES.join(', ')})`);
        const cols = wizCols().filter((c) => c.musician === mu.id);
        if (!cols.length || !cols.every((c) => setKind(c.id, type))) err(`${labelOf(mu)} ne peut pas devenir ${KIND_LABEL[type]} (un kit reste une batterie)`);
      }
      if (son) setSound(muById(mu.id), son);
      if (nom != null) BG().rename(group(), mu.id, nom, baseNameOf(mu));
      groupChanged();
      touched();
      return muById(mu.id);
    }
    function setKey(k) {
      needPlan();
      setSongKey(k);
      draftSoon();
    }
    function scene(ref, { mesures, nom, dupliquer, supprimer }) {
      needPlan();
      const id = secId(ref);
      if (supprimer) {
        if (Object.keys(specEff().sections).length < 2) err('la dernière scène ne peut pas être supprimée');
        delScene(id);
        touched();
        return null;
      }
      let target = id;
      if (dupliquer) {
        const before = new Set(Object.keys(specEff().sections));
        dupScene(id);
        target = Object.keys(specEff().sections).find((x) => !before.has(x)) || err('copie impossible (trop de scènes ou de blocs)');
      }
      if (mesures != null) {
        const b = Math.round(Number(mesures));
        if (!(b >= 1 && b <= 64)) err('mesures : de 1 à 64');
        setSecBars(target, b);
      }
      if (nom != null) renameSec(target, nom);
      touched();
      return target;
    }
    function structure(blocs) {
      needPlan();
      const f = blocs.map((b) => ({ id: secId(b.scene), repeat: Math.max(1, Math.min(16, Math.round(b.fois || 1))) }));
      if (!f.length) err('la structure garde au moins un bloc');
      if (f.length > FORM_MAX) err(`au plus ${FORM_MAX} blocs`);
      setForm(f);
      draftSoon();
    }
    /** bars : [[{ degree, type, acc, bass? }, …], …] une liste d'accords par mesure, répétée pour couvrir la scène. */
    function accords(ref, bars, key) {
      needPlan();
      const id = secId(ref);
      if (key) setSceneKey(sceneOf(id), key);
      const sc = sceneOf(id);
      if (!bars) return sc;
      const out = [];
      for (let b = 0; b < sc.bars; b++) {
        const list = bars[b % bars.length];
        const len = Math.floor(SPB() / list.length);
        list.forEach((c, i) => out.push({ step: b * SPB() + i * len, len: i === list.length - 1 ? SPB() - i * len : len, degree: c.degree, type: c.type, acc: c.acc || 0, ...(c.bass ? { bass: c.bass } : {}) }));
      }
      delete S.wiz.peds[id];
      S.wiz.psel = null;
      editGrid(sc, (g) => void g.splice(0, g.length, ...out));
      draftSoon();
      return sceneOf(id);
    }
    /**
     * Changement de tonalité ou de mode d'une scène par rapport à celle d'avant (fenêtre « Changement »). Sans geste :
     * la liste des gestes possibles. o : { geste, passage: 'direct' | 'prepare', accords: 'miens' | 'geste', suivent }.
     */
    function changement(ref, o = {}) {
      needPlan();
      const res = wizSong().res;
      const sec = secId(ref);
      const sc = res && res.scenes.find((x) => x.sec === sec);
      if (!sc || !res.song.some((b) => b.scene === sc.id)) err(`« ${secName(sec)} » ne joue pas dans l’arrangement`);
      openKc(sc);
      const w = S.wiz.kc;
      if (o.ou === 'dernier' && !w.multi) {
        closeKc();
        err(`« ${secName(sec)} » ne joue qu’une fois : ou: "dernier" ne s’applique pas`);
      }
      w.where = o.ou === 'dernier' ? 'last' : 'all';
      w.pass = o.passage === 'prepare';
      kcBuild(w);
      const list = SS.keyChange.gestures(w.ctx.from);
      const info = (g) => ({ geste: g.id, nom: g.label, vers: SS.harmony.label(g.to), prepare: !!g.prep, grille: !!g.grid });
      if (!o.geste) {
        const out = { depuis: { scene: w.ctx.prev ? w.ctx.prev.name : null, tonalite: SS.harmony.label(w.ctx.from) }, joue: kcPlays(res, sc.id), gestes: list.map(info) };
        closeKc();
        return out;
      }
      const g = list.find((x) => x.id === o.geste);
      if (!g) {
        closeKc();
        err(`geste inconnu : « ${o.geste} » (${list.map((x) => x.id).join(', ')})`);
      }
      w.g = g.id;
      w.pass = !!g.iv && (o.passage ? o.passage === 'prepare' : !!g.prep);
      w.own = o.accords ? o.accords !== 'geste' || !g.grid : !g.grid;
      w.follow = !!o.suivent;
      kcBuild(w);
      if (!w.ctx.prev) w.pass = false;
      if (!w.ctx.after.length) w.follow = false;
      const c = w.ctx;
      const r = { scene: c.name, depuis: SS.harmony.label(c.from), vers: SS.harmony.label(g.to), passage: w.pass ? 'préparé' : 'direct', accords: w.own ? 'les siens' : 'ceux du geste', suivent: w.follow ? c.after.map((x) => x.name) : [] };
      applyKc();
      draftSoon();
      return r;
    }
    function creer() {
      needPlan();
      createWizSong();
      return S.wiz ? 'confirmation' : 'creee';
    }
    /* ---------- Musique de film : repères, courbes, harmonie, articulations ---------- */
    const needFilm = () => {
      need();
      if (!film()) err('le style n’est pas « Musique de film » : StepSeq.assistantStyle({ style: "film" })');
    };
    function filmEtat() {
      needFilm();
      const f = filmOf();
      const tm = FM().timing(f);
      const sp = spec();
      const last = tm.sections.length - 1;
      const orchMu = musicians().find((m) => m.orch);
      return {
        modele: filmTpl() ? preset().id : null,
        titre: f.title || '',
        entree: f.start || 0,
        fin: f.end,
        bpm: tm.bpm,
        mesures: tm.bars,
        reperes: tm.marks.map((m, i) => {
          const s = tm.sections[i];
          const sec = sp && s && sp.sections[s.id];
          const auto = s ? FM().autoHarm(s, i === last, parseKeyStr(f.key || 'D minor').mode) : null;
          return {
            index: i, temps: m.t, mesure: m.bar + 1, emotion: FM().emoOf(m.emo).k, nom: m.name || '', tension: m.ten, energie: m.ene, tempo: m.own ? m.bpm : null,
            synchro: !!m.sync, ecart: Math.round((m.drift || 0) * 1000) / 1000, dialogue: !!m.dlg, pointDOrgue: !!m.hold,
            harmonie: m.harm && FM().HARM[m.harm] ? m.harm : auto, harmonieAuto: auto,
            theme: f.motif && s ? FM().treatOf(f, s) : null,
            accords: sec && sec.grid ? sec.grid.map((g) => chordOf(sec.key ? parseKeyStr(sec.key) : parseKeyStr(f.key || 'D minor'), g).name) : [],
            nuance: sec ? sec.dyn || null : null,
            articulations: sec && sec.art ? Object.keys(sec.art).filter((k) => sec.art[k]) : [],
          };
        }),
        motif: f.motif
          ? { contour: f.motif.cont, intervalle: f.motif.intv, rythme: f.motif.rhy, notes: f.motif.n, choix: f.motif.pick || 0, phrase: f.motif.ph || 'qr', hauteurs: FM().motifOf(f).map((n) => SS.noteName(n.m)), midi: FM().motifOf(f).map((n) => n.m) }
          : null,
        orchestre: orchMu ? ensOf(musState()[orchMu.id]).id : null,
        emotions: FM().EMOS.map((x) => x.k),
        traitements: Object.keys(FM().TREATMENTS),
        harmonies: FM().HARMONY.map((x) => x.k),
        articulations: ['trem', 'pizz', 'glock', 'marimba', 'bells'],
      };
    }
    /** Change un repère (le modèle devient une scène libre au premier changement), en ajoute ou en retire un. */
    function filmRepere({ index, ajouter, supprimer, temps, emotion, nom, tension, energie, tempo, synchro, dialogue, pointDOrgue, harmonie, articulations } = {}) {
      needFilm();
      if (filmTpl()) filmUnlock();
      const f = S.film;
      const n = f.cues.length;
      const num = (v, lo, hi, what) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : err(`${what} : un nombre de ${lo} à ${hi}`));
      if (ajouter != null) {
        if (n >= 12) err('12 repères au plus');
        const t = +ajouter;
        if (!Number.isFinite(t) || t <= (f.start || 0) || t >= f.end) err(`ajouter : un temps en secondes entre ${f.start || 0} et ${f.end}`);
        f.cues.push({ t, emo: 'suspense', name: '', ten: 3, ene: 3 });
        f.cues.sort((a, b) => a.t - b.t);
        index = f.cues.findIndex((c) => c.t === t);
      }
      const i = index == null ? err('index : le n° du repère (voir assistantFilm())') : num(index, 0, f.cues.length - 1, 'index');
      if (supprimer) {
        if (f.cues.length <= 1) err('il faut garder au moins un repère');
        f.cues.splice(i, 1);
        filmChanged();
        return filmEtat();
      }
      const c = f.cues[i];
      if (temps != null) {
        if (i === 0) err('le premier repère est l’entrée de la musique : change-la avec la scène');
        c.t = Math.max((f.start || 0) + 0.1, Math.min(f.end - 0.1, +temps || 0));
        f.cues.sort((a, b) => a.t - b.t);
      }
      if (emotion != null) {
        const e = FM().EMOS.find((x) => fold(x.k) === fold(emotion) || fold(x.label) === fold(emotion));
        c.emo = e ? e.k : err(`émotion inconnue : « ${emotion} » (${FM().EMOS.map((x) => x.k).join(', ')})`);
      }
      if (nom != null) c.name = String(nom);
      if (tension != null) c.ten = num(tension, 1, 5, 'tension');
      if (energie != null) c.ene = num(energie, 1, 5, 'energie');
      if (synchro != null) f.cues.forEach((x) => (x.sync = synchro ? x === c : x === c ? false : x.sync));
      if (dialogue != null) c.dlg = !!dialogue;
      if (pointDOrgue != null) c.hold = !!pointDOrgue;
      if (harmonie != null) {
        if (harmonie === '' || fold(harmonie) === 'auto') delete c.harm;
        else c.harm = FM().HARM[harmonie] ? harmonie : err(`harmonie inconnue : « ${harmonie} » (${FM().HARMONY.map((x) => x.k).join(', ')}, auto)`);
      }
      if (tempo != null) {
        const c = f.cues[i];
        if (!+tempo) delete c.bpm; // 0 : le tempo de la scène
        else c.bpm = num(tempo, FM().TEMPO_MIN, FM().TEMPO_MAX, 'tempo');
      }
      if (articulations != null) {
        if (typeof articulations !== 'object') err('articulations : { trem, pizz, glock, marimba, bells } (true / false)');
        c.art = { ...(c.art || {}), ...articulations };
      }
      filmChanged();
      return filmEtat();
    }

    /** Remplace la scène libre par une scène donnée (scène d'exercice du tutoriel, js/tutorial.js). */
    function filmScene(f) {
      needFilm();
      S.film = FM().editable(f);
      setPreset('scene');
      filmChanged();
      return filmEtat();
    }

    /* ---------- Effets et transitions, mouvements de son ----------
     * Mêmes réglages que l'étape Effets et transitions (S.wiz.fx, parts[section].fx) et que la carte Mouvements de son de
     * l'étape Arrangement (S.wiz.arr.moves). Noms français ↔ clés du moteur (junctionDefaults dans js/bandsong.js). */
    const needRes = () => {
      needPlan();
      return wizSong().res || err('cette inspiration n’a pas de plan de chanson');
    };
    const ROLE_FR = { ambiance: 'swell', swell: 'swell', montee: 'riser', riser: 'riser', descente: 'down', down: 'down', rien: 'none', none: 'none' };
    const ROLE_OUT = { swell: 'ambiance', riser: 'montee', down: 'descente', none: 'rien' };
    const FILT_FR = { passebas: 'lp', lp: 'lp', passehaut: 'hp', hp: 'hp', aucun: 'none', sans: 'none', none: 'none' };
    const FILT_OUT = { lp: 'passeBas', hp: 'passeHaut', none: 'aucun' };
    const IMPACT_FR = { 'grave+crash': 'both', both: 'both', crash: 'crash', grave: 'impact', impact: 'impact' };
    const IMPACT_OUT = { both: 'grave+crash', crash: 'crash', impact: 'grave' };
    const LOOP_FR = { shaker: 'sh', sh: 'sh', conga: 'cg', cg: 'cg', tom: 'tom' };
    const keyOf = (o, map, what) => {
      const v = map[fold(o).replace(/[\s_-]/g, '')];
      return v || err(`${what} : « ${o} » inconnu (${[...new Set(Object.keys(map))].join(', ')})`);
    };
    const num = (v, lo, hi, what) => {
      const n = Number(v);
      if (!(n >= lo && n <= hi)) err(`${what} : entre ${lo} et ${hi}`);
      return n;
    };
    /** Réglages d'une jonction en noms français : false si l'effet est éteint. */
    function fxOut(e, withFx) {
      const b = BEAT();
      const o = {
        montee: e.riser.on && { mesures: e.riser.len, filtre: FILT_OUT[e.riser.filter] || e.riser.filter },
        filtre: e.hp.on && { hz: e.hp.freq },
        cymbaleInversee: e.rev.on && { temps: e.rev.len / b },
        silence: e.gap.len > 0 && { temps: e.gap.len / b },
        impact: e.impact.on && { type: IMPACT_OUT[e.impact.type] || e.impact.type, niveau: e.impact.level },
        descente: e.down.on && { mesures: e.down.len },
        retraitBatterie: e.retrait.on && { mesures: e.retrait.len },
        fragmentation: !!e.frag.on,
        pedale: e.pedal.on && { mesures: e.pedal.len, note: e.pedal.note === 'tonic' ? 'tonique' : 'dominante' },
        elargissement: e.widen.on && { mesures: e.widen.len },
        suspension: e.susp.on && { temps: e.susp.len / b },
      };
      if (!withFx) ['montee', 'cymbaleInversee', 'impact', 'descente'].forEach((k) => o[k] && (o[k] = { ...o[k], muet: 'pas de musicien Effets' }));
      return o;
    }
    function effets() {
      const res = needRes();
      const { cols } = wizSong();
      const withFx = hasRole('fx');
      const withPerc = hasRole('perc');
      const transitions = fxJoins(res).map((j) => {
        const e = fxEff(j);
        const r = fxRecipeOf(e, withFx);
        return { n: j.i + 1, de: j.from.name, vers: j.to.name, mesure: j.at + 1, recette: r ? FX_RECIPES.find((x) => x[0] === r)[1] : fxCount(e, withFx) ? 'Sur mesure' : 'Aucune', retouchee: !!(S.wiz.fx && S.wiz.fx.junctions && S.wiz.fx.junctions[j.key]), effets: fxOut(e, withFx) };
      });
      const Pm = fxPercModel(cols);
      const seen = new Set();
      const scenes = res.scenes.filter((sc) => !seen.has(sc.sec) && seen.add(sc.sec)).map((sc) => {
        const plan = (specEff().sections[sc.sec] || {}).fx || 'none';
        const own = (S.wiz.parts[sc.sec] && S.wiz.parts[sc.sec].fx) || {};
        const mode = own.mode || plan;
        const fx = { role: ROLE_OUT[mode], plan: ROLE_OUT[plan], niveau: own.level == null ? 1 : own.level };
        if (mode === 'swell') Object.assign(fx, { rythme: Math.min(own.every || 4, sc.bars), couleur: own.color === 'bright' ? 'claire' : 'sombre' });
        if (mode === 'riser') Object.assign(fx, { longueur: Math.min(own.len || sc.bars, sc.bars), filtre: FILT_OUT[own.filter || 'lp'] });
        if (mode === 'down') fx.dureeDescente = own.dlen || 2;
        const out = { scene: sc.sec, nom: sc.name, mesures: sc.bars, ...(withFx ? { musicienEffets: fx } : {}) };
        if (withPerc) out.percussions = Object.fromEntries(SS.bandSong.PERC_LOOPS.map((lp) => [lp.name.toLowerCase(), Pm.has(lp) ? Pm.on(sc, lp) : 'pas dans le kit']));
        return out;
      });
      const kept = new Set(keptMoves());
      const list = arrMoves(res);
      const mouvements = AR().MOVES.map((d) => {
        const x = list.find((m) => m.id === d.id);
        return x ? { id: x.id, nom: x.label, pourquoi: x.why, garde: kept.has(x.id) } : { id: d.id, nom: d.label, propose: false };
      });
      return {
        musicienEffets: withFx, percussionniste: withPerc,
        ...(withPerc ? { stylePercussions: ((S.wiz.fx && S.wiz.fx.perc) || {}).style || 'techno' } : {}),
        transitions, scenes, mouvements,
      };
    }
    /** La jonction visée : n° (1 = entre le 1er et le 2e bloc), « Couplet > Refrain », ou le nom de la scène d'arrivée. */
    function joinOf(res, ref) {
      const joins = fxJoins(res);
      if (!joins.length) err('la chanson n’a qu’un bloc : aucune transition');
      if (typeof ref === 'number' || /^\d+$/.test(String(ref))) return joins[Number(ref) - 1] || err(`transition : de 1 à ${joins.length}`);
      const parts = String(ref).split(/\s*(?:>|→|->)\s*/);
      if (parts.length === 2) {
        const [a, b] = parts.map((x) => secId(x));
        return joins.find((j) => j.from.sec === a && j.to.sec === b) || err(`pas de transition ${secName(a)} → ${secName(b)} dans l’arrangement`);
      }
      const b = secId(ref);
      return joins.find((j) => j.to.sec === b) || err(`aucune transition n’entre dans « ${secName(b)} »`);
    }
    function transition(ref, { recette, effets: fx, reset } = {}) {
      const res = needRes();
      if (ref == null) err('transition : son n° (voir assistantEffets()), « Couplet > Refrain » ou la scène d’arrivée');
      const j = joinOf(res, ref);
      const withFx = hasRole('fx');
      if (reset) delete fxState().junctions?.[j.key];
      if (recette != null) {
        const r = FX_RECIPES.find((x) => x[0] === recette || fold(x[1]) === fold(recette)) || err(`recette inconnue : « ${recette} » (${FX_RECIPES.map((x) => x[1]).join(', ')})`);
        fxApplyRecipe(j.key, fxEff(j), r[0], j.from.bars);
      }
      if (fx != null) {
        if (typeof fx !== 'object') err('effets : un objet { montee, filtre, cymbaleInversee, silence, impact, descente, retraitBatterie, fragmentation, pedale, elargissement, suspension }');
        const b = BEAT();
        const bars = j.from.bars;
        const on = (v) => v !== false && v != null;
        const o = (v) => (v && typeof v === 'object' ? v : {});
        const SET = {
          montee: (v) => ['riser', { on: on(v), ...(o(v).mesures != null ? { len: Math.round(num(o(v).mesures, 1, bars, 'montee.mesures')) } : {}), ...(o(v).filtre != null ? { filter: keyOf(o(v).filtre, FILT_FR, 'montee.filtre') } : {}) }],
          filtre: (v) => ['hp', { on: on(v), ...(o(v).hz != null ? { freq: Math.round(num(o(v).hz, 200, 4000, 'filtre.hz')) } : {}) }],
          cymbaleInversee: (v) => ['rev', { on: on(v), ...(o(v).temps != null ? { len: Math.round(num(o(v).temps, 1, 2 * SPB() / b, 'cymbaleInversee.temps')) * b } : {}) }],
          silence: (v) => ['gap', { len: !on(v) ? 0 : Math.round(num(o(v).temps ?? 1, 1, SPB() / b, 'silence.temps')) * b }],
          impact: (v) => ['impact', { on: on(v), ...(o(v).type != null ? { type: keyOf(o(v).type, IMPACT_FR, 'impact.type') } : {}), ...(o(v).niveau != null ? { level: num(o(v).niveau, 0.2, 1, 'impact.niveau') } : {}) }],
          descente: (v) => ['down', { on: on(v), ...(o(v).mesures != null ? { len: num(o(v).mesures, 2, 4, 'descente.mesures') >= 3 ? 4 : 2 } : {}) }],
          retraitBatterie: (v) => ['retrait', { on: on(v), ...(o(v).mesures != null ? { len: Math.min(bars, num(o(v).mesures, 1, 2, 'retraitBatterie.mesures') >= 1.5 ? 2 : 1) } : {}) }],
          fragmentation: (v) => ['frag', { on: on(v) }],
          pedale: (v) => ['pedal', { on: on(v), ...(o(v).mesures != null ? { len: num(o(v).mesures, 2, 4, 'pedale.mesures') >= 3 ? 4 : 2 } : {}), ...(o(v).note != null ? { note: /^t/.test(fold(o(v).note)) ? 'tonic' : 'dom' } : {}) }],
          elargissement: (v) => ['widen', { on: on(v), ...(o(v).mesures != null ? { len: num(o(v).mesures, 2, 4, 'elargissement.mesures') >= 3 ? 4 : 2 } : {}) }],
          suspension: (v) => ['susp', { on: on(v), ...(o(v).temps != null ? { len: (num(o(v).temps, 1, 2, 'suspension.temps') >= 1.5 ? 2 : 1) * b } : {}) }],
        };
        const f = fxState();
        const J = (f.junctions = f.junctions || {});
        const cur = (J[j.key] = J[j.key] || {});
        for (const [k, v] of Object.entries(fx)) {
          if (v === undefined) continue;
          const set = SET[k] || err(`effet inconnu : « ${k} » (${Object.keys(SET).join(', ')})`);
          const [ik, patch] = set(v);
          cur[ik] = { ...(cur[ik] || {}), ...patch };
        }
        fxChanged();
      } else if (reset && recette == null) fxChanged();
      const e = fxEff(j);
      const r = fxRecipeOf(e, withFx);
      const same = fxJoins(res).filter((x) => x.key === j.key).length;
      return {
        n: j.i + 1, de: j.from.name, vers: j.to.name,
        recette: r ? FX_RECIPES.find((x) => x[0] === r)[1] : fxCount(e, withFx) ? 'Sur mesure' : 'Aucune',
        effets: fxOut(e, withFx),
        ...(same > 1 ? { aussi: `même réglage pour les ${same} transitions ${j.from.name} → ${j.to.name}` } : {}),
        ...(!withFx && fx && ['montee', 'cymbaleInversee', 'impact', 'descente'].some((k) => fx[k]) ? { attention: 'pas de musicien Effets : montée, cymbale, impact et descente restent muets (assistantEffetsScene({ ajouter: "effets" }))' } : {}),
      };
    }
    function effetsScene(ref, { role, niveau, rythme, couleur, longueur, filtre, dureeDescente, percussions, stylePercussions, ajouter } = {}) {
      const res = needRes();
      if (ajouter != null) {
        const r = /^perc/.test(fold(ajouter)) ? 'perc' : /^(effet|fx)/.test(fold(ajouter)) ? 'fx' : err('ajouter : "effets" ou "percussionniste"');
        if (!hasRole(r)) {
          if (!BG().canAdd(group())) err('le groupe est complet (10 musiciens)');
          if (!preset().musicians.some((x) => x.role === r)) err('cette inspiration n’a pas ce musicien');
          fxAddMember(r);
        }
      }
      const sec = ref == null && ajouter != null && role == null && percussions == null && stylePercussions == null ? null : secId(ref);
      if (sec) {
        const sc = res.scenes.find((x) => x.sec === sec) || err(`« ${secName(sec)} » n’est pas dans l’arrangement`);
        const plan = (specEff().sections[sec] || {}).fx || 'none';
        const patch = {};
        if (role != null) {
          const m = keyOf(role, ROLE_FR, 'role');
          patch.mode = m === plan ? undefined : m;
        }
        if (niveau != null) {
          const v = num(niveau, 0.2, 1.5, 'niveau');
          patch.level = v === 1 ? undefined : v;
        }
        if (rythme != null) {
          const v = fold(rythme) === 'tenue' ? sc.bars : Math.round(num(rythme, 1, sc.bars, 'rythme (mesures entre deux souffles)'));
          patch.every = v === 4 ? undefined : v;
        }
        if (couleur != null) patch.color = /^cl|^bright/.test(fold(couleur)) ? 'bright' : undefined;
        if (longueur != null) {
          const v = Math.round(num(longueur, 1, sc.bars, 'longueur (mesures)'));
          patch.len = v >= sc.bars ? undefined : v;
        }
        if (filtre != null) {
          const v = keyOf(filtre, FILT_FR, 'filtre');
          patch.filter = v === 'lp' ? undefined : v;
        }
        if (dureeDescente != null) {
          const v = num(dureeDescente, 1, 4, 'dureeDescente');
          patch.dlen = v >= 3 ? 4 : v >= 1.5 ? undefined : 1;
        }
        if (Object.keys(patch).length) {
          if (!hasRole('fx')) err('pas de musicien Effets : assistantEffetsScene({ ajouter: "effets" })');
          putPart(sec, 'fx', patch);
        }
        if (percussions != null) {
          if (!hasRole('perc')) err('pas de Percussionniste : assistantEffetsScene({ ajouter: "percussionniste" })');
          if (typeof percussions !== 'object') err('percussions : { shaker, conga, tom } : true / false');
          const { cols } = wizSong();
          const Pm = fxPercModel(cols);
          const f = fxState();
          const Lp = ((f.perc = f.perc || {}).loops = f.perc.loops || {});
          for (const [k, v] of Object.entries(percussions)) {
            const lp = SS.bandSong.PERC_LOOPS.find((x) => x.id === keyOf(k, LOOP_FR, 'percussions'));
            if (v && !Pm.has(lp)) {
              // la pièce manque au kit du Percussionniste : on l'ajoute, comme le bouton « + Shaker »
              const mu = musicians().find((m) => m.role === 'perc');
              const pc = musState()[mu.id].pieces.find((q) => q.piece.split('@')[0] === lp.piece);
              if (pc) pc.on = true;
              else musState()[mu.id].pieces.push({ piece: lp.piece, on: true });
              if (S.wiz.mix) mixSync();
              dropListen();
            }
            (Lp[sec] = Lp[sec] || {})[lp.id] = !!v;
          }
        }
      }
      if (stylePercussions != null) {
        if (!hasRole('perc')) err('pas de Percussionniste : assistantEffetsScene({ ajouter: "percussionniste" })');
        const s = SS.bandSong.PERC_STYLES.find((x) => x.id === fold(stylePercussions) || fold(x.name).startsWith(fold(stylePercussions))) || err(`stylePercussions : ${SS.bandSong.PERC_STYLES.map((x) => x.id).join(', ')}`);
        (fxState().perc = fxState().perc || {}).style = s.id;
      }
      fxChanged();
      return effets().scenes.find((x) => x.scene === sec) || effets();
    }
    function mouvements({ garder = [], retirer = [] } = {}) {
      const res = needRes();
      const list = arrMoves(res);
      const idOf = (r) => {
        const x = list.find((m) => m.id === r || fold(m.label) === fold(r) || fold(m.label).startsWith(fold(r)));
        return x ? x.id : err(`mouvement inconnu ou pas proposé pour cette chanson : « ${r} » (${list.map((m) => `${m.id} : ${m.label}`).join(', ') || 'aucun proposé'})`);
      };
      const g = [].concat(garder).map(idOf);
      const r = new Set([].concat(retirer).map(idOf));
      arrState().moves = [...new Set([...keptMoves(), ...g])].filter((id) => !r.has(id));
      S.wiz.arrMove = null;
      syncMoves();
      touched();
      return effets().mouvements;
    }

    /* ---------- Jeu par scène, mélodie écrite, versions A/B (chanson guidée par Claude) ---------- */
    /** L'instrument d'un musicien (sa cible de réglages par scène, voir insSteps). */
    function insOf(ref) {
      const mu = muId(ref);
      return insSteps().find((t) => t.musician === mu.id) || err(`« ${labelOf(mu)} » n’a pas de réglages par scène (musicien Effets : assistantEffetsScene)`);
    }
    /** La scène jouée (vue des étapes instrument) : celle de l'arrangement, sinon la section seule. */
    const sceneRef = (sec) => ((wizSong().res || { scenes: [] }).scenes.find((x) => x.sec === sec) || sceneOf(sec));
    const kindFr = { drums: 'batterie', bass: 'basse', keys: 'clavier', chords: 'nappe', arp: 'arpège', guitar: 'guitariste', melody: 'mélodie', orch: 'orchestre', horns: 'cuivres', ambient: 'ambient', sampler: 'sampler' };
    /** Motifs d'un instrument : [{ id, nom, … }] dans la mesure de la chanson. */
    function motifList(T, tous) {
      // ★ de la scène affichée (Basse, Nappe, Guitariste : js/scenestars.js)
      const shown = S.wiz.hscene ? S.wiz.res.scenes.find((x) => x.id === S.wiz.hscene) : null;
      const starIds = (kind, jeu) => (shown ? sceneStarsOf(shown, { kind }, jeu) : []);
      if (T.kind === 'drums') {
        const lib = meterLib() || (tous ? Object.keys(SS.DRUM_PATTERNS) : [drumStyle()]).flatMap((st) => SS.DRUM_PATTERNS[st].map((p) => ({ ...p, st })));
        return lib.filter((p) => BS().fitLanes(p.lanes)).map((p) => ({ id: p.id, nom: p.name, style: p.st, energie: p.energy || null }));
      }
      if (T.kind === 'bass') {
        const M = SS.bassMotifs;
        return M.all().filter((id) => SPB() === 16 || BS().meterOK('bass', id)).map((id) => ({ id, nom: M.name(id), description: M.desc(id), groupe: (M.GROUPS.find((g) => g[2].includes(id)) || [null, null])[1], famille: (M.FAMS.find((f) => f[0] === M.familyOf(id)) || [])[1], conseille: starIds('bass').includes(id) }));
      }
      if (T.kind === 'chords') return padModes(T).filter(([id]) => (/^g:/.test(id) ? gtrFits(id) : BS().meterOK('chords', id))).map(([id, nom, description]) => ({ id, nom, description, ...(/^g:/.test(id) ? {} : { famille: (SS.padMotifs.FAMS.find((f) => f[0] === SS.padMotifs.familyOf(id)) || [])[1], conseille: starIds('chords').includes(id) }) }));
      if (T.kind === 'sampler') {
        // musicien Sampler : les 7 jeux de la boucle, ★ = le jeu conseillé dans la scène affichée
        const r = shown ? smpReport(shown, T) : null;
        return SS.samplerBand.JEUX.map((j) => ({ id: j.id, nom: j.label, description: j.sub, conseille: !!r && r.star === j.id }));
      }
      if (T.kind === 'arp') return SS.MOTIFS.map((m) => ({ id: m.id, nom: m.name, categorie: ((SS.MOTIF_CATS.find((c) => c.id === m.cat) || {}).label || m.cat) }));
      if (T.kind === 'horns') {
        const stars = SS.horns.sceneStars(S.wiz.hscene ? (S.wiz.res.scenes.find((x) => x.id === S.wiz.hscene) || {}).sec : '', hformOf(musState()[T.musician]).id);
        const FAM = Object.fromEntries(SS.horns.FAMS);
        return SS.horns.jeux(hformOf(musState()[T.musician]).id).map((j) => ({ id: j.id, nom: j.label, description: j.text, famille: FAM[j.fam], conseille: stars.includes(j.id), ...(j.n ? { fichier: j.n } : {}) }));
      }
      if (T.kind === 'orch') {
        // orchestre : les jeux de cordes (js/orchjeux.js), ★ = conseillés pour la scène affichée et l'effectif
        const ens = ensOf(musState()[T.musician]).id;
        const stars = SS.orchJeux.stars(S.wiz.hscene ? (S.wiz.res.scenes.find((x) => x.id === S.wiz.hscene) || {}).sec : '', ens);
        const FAM = Object.fromEntries(SS.orchJeux.FAMS);
        return SS.orchJeux.JEUX.map((j) => ({ id: j.id, nom: j.label, description: j.text, famille: FAM[j.fam], jeux: j.arts.map((a) => SS.orchJeux.ART_LABEL[a]), conseille: stars.includes(j.id) }));
      }
      if (T.kind === 'keys') {
        const K = SS.keyboardist;
        const fam = Object.fromEntries(Object.values(K.FAMILIES).flat());
        return ['acc', 'arp'].flatMap((j) => K.modesOf(j).filter(kbFits).map((id) => ({ id, nom: K.name(id), jeu: j === 'arp' ? 'arpèges' : 'accords', famille: fam[K.familyOf(id)], styles: K.stylesOf(id) })));
      }
      if (T.kind === 'guitar') {
        const G = SS.guitarist;
        const fam = Object.fromEntries(Object.values(G.FAMILIES).flat());
        return ['arp', 'acc', 'riff'].flatMap((j) => G.modesOf(j).filter(gtFits).map((id) => ({ id, nom: gtName(id), jeu: { arp: 'arpèges', acc: 'accords', riff: 'riffs' }[j], famille: fam[G.familyOf(id)], styles: G.stylesOf(id), conseille: starIds('guitar', j).includes(id) })));
      }
      return [];
    }
    function findIn(list, ref, what) {
      const f = fold(ref);
      return list.find((x) => x.id === ref) || list.find((x) => fold(x.nom) === f) || list.find((x) => fold(x.nom).startsWith(f)) || err(`${what} inconnu : « ${ref} » (assistantMotifs pour la liste)`);
    }
    /** Ce que joue chaque musicien dans une scène : { nom du musicien: « Croches » | « muette »… }. */
    function jeuScene(sec) {
      const sc = sceneRef(sec);
      return Object.fromEntries(insSteps().map((T) => [T.title, String(instSub(T, sc))]));
    }
    function motifs(ref, tous) {
      needPlan();
      const T = insOf(ref);
      const out = { musicien: T.title, type: kindFr[T.kind] || T.kind, mesure: sigOf(), motifs: motifList(T, tous) };
      if (T.kind === 'melody') out.conseil = 'pas de motifs : assistantEcrireMelodie({ scene, notes }) ou assistantMelodie() (🎲)';
      if (T.kind === 'orch') out.conseil = 'le jeu des cordes par scène : assistantJeu({ motif: id du jeu }) ; « orch » = orchestration sans jeu ; joue: false pour qu’il se taise';
      if (T.kind === 'ambient') out.conseil = 'pas de motifs : par scène, assistantJeu({ presence, mouvement, hasard, joue })';
      out.scenes = Object.keys(specEff().sections).map((sec) => ({ scene: secName(sec), joue: String(instSub(T, sceneRef(sec))) }));
      return out;
    }
    function jeu(ref, scenes, { motif, joue, presence, mouvement, hasard, mainGauche, clavier } = {}) {
      needPlan();
      const T = insOf(ref);
      const secs = (scenes === '*' || fold(scenes) === 'toutes' ? Object.keys(specEff().sections) : [].concat(scenes == null ? [null] : scenes)).map(secId);
      // musicien Ambient : présence, mouvement et hasard de la scène (parts[sec].inst[id].amb)
      const ambArgs = presence != null || mouvement != null || hasard != null;
      if (ambArgs && T.kind !== 'ambient') err(`« ${T.title} » n’est pas un musicien Ambient : presence, mouvement et hasard sont pour lui`);
      let lh = null;
      if (mainGauche != null) {
        if (T.kind !== 'keys') err(`« ${T.title} » n’est pas un Clavier : mainGauche est pour lui`);
        lh = { basse: 'basse', octave: 'oct', octaves: 'oct', oct: 'oct', aucune: 'aucune', rien: 'aucune' }[fold(mainGauche)] || err('mainGauche : basse, octaves ou aucune');
      }
      // réglages du Clavier (boutons et fenêtre Avancé) : { voicing, energie, pedale, mainHumaine, registre, accent, septieme, neuvieme, sus4, etalement, swing, equilibre, octaves, pas }
      let kset = null;
      if (clavier != null) {
        if (T.kind !== 'keys') err(`« ${T.title} » n’est pas un Clavier : clavier est pour lui`);
        if (typeof clavier !== 'object') err('clavier : un objet { voicing, energie, pedale, … }');
        const MAP = { voicing: 'voice', energie: 'energy', pedale: 'pedal', mainhumaine: 'human', registre: 'reg', accent: 'accent', septieme: 'col7', neuvieme: 'col9', sus4: 'sus', etalement: 'roll', swing: 'swing', equilibre: 'bal', octaves: 'oct', pas: 'pat' };
        kset = {};
        Object.entries(clavier).forEach(([k, v]) => {
          const key = MAP[fold(k).replace(/[^a-z0-9]/g, '')] || err(`clavier : ${k} inconnu (${Object.keys(MAP).join(', ')})`);
          if (key === 'pat' && v != null && !KB().parsePat(String(v))) err('clavier.pas : 16 pas séparés par des espaces (« . » = rien), jetons B b O F L1 L5 L8 C C9 c k T M1 M3 M5 M8 1 3 5 7 8 9 10 12 15, plusieurs par pas avec +');
          kset[key] = v == null ? undefined : key === 'pat' ? String(v) : v;
        });
      }
      if (motif == null && joue == null && !ambArgs && !lh && !kset) err(T.kind === 'ambient' ? 'donne presence, mouvement, hasard, ou joue: true / false' : 'donne un motif, ou joue: true / false');
      let amb = null;
      if (ambArgs) {
        const pick = (v, list, what) => (v == null ? undefined : (list.find((x) => fold(x[0]) === fold(v) || fold(x[1]) === fold(v)) || err(`${what} : ${list.map((x) => fold(x[1])).join(', ')}`))[0]);
        const h0 = hasard == null ? undefined : Number(hasard);
        if (h0 !== undefined && !(h0 >= 0 && h0 <= 1)) err('hasard : de 0 à 1');
        amb = { p: pick(presence, AMB_P, 'presence'), mv: pick(mouvement, AMB_MV, 'mouvement'), r: h0 };
      }
      let m = null;
      if (motif != null && joue !== false) {
        if (T.kind === 'melody' || T.kind === 'ambient') err(`« ${T.title} » (${kindFr[T.kind]}) n’a pas de motifs : seulement joue: true / false`);
        m = findIn(motifList(T, true), String(motif), 'motif');
      }
      secs.forEach((sec) => {
        const sc = sceneRef(sec);
        if (joue === false) return void putOff(sec, T, true);
        putOff(sec, T, false);
        if (lh || kset) {
          const K = KB();
          const k = { ...K.normalize((partOf(sec, T) || {}).keys), ...(lh ? { lh } : {}), ...(kset || {}) };
          const n = K.normalize(Object.fromEntries(Object.entries(k).filter(([, v]) => v !== undefined)));
          const keep = Object.fromEntries(Object.keys(K.DEF).filter((key) => n[key] !== K.DEF[key]).map((key) => [key, n[key]]));
          putPart(sec, T, { keys: Object.keys(keep).length ? keep : undefined });
          if (!m) return;
        }
        if (amb) {
          const cur = { ...((partOf(sec, T) || {}).amb || {}) };
          Object.entries(amb).forEach(([k, v]) => v !== undefined && (cur[k] = v));
          if (cur.p === 'mid') delete cur.p;
          if (cur.mv === 'stable') delete cur.mv;
          putPart(sec, T, { amb: Object.keys(cur).length ? cur : undefined });
        } else if (m && T.kind === 'sampler') putPart(sec, T, { smp: { jeu: m.id } });
        else if (m && T.kind === 'horns') putPart(sec, T, { horns: { ...((partOf(sec, T) || {}).horns || {}), jeu: m.id } });
        else if (m && T.kind === 'orch') putPart(sec, T, { orch: { ...((partOf(sec, T) || {}).orch || {}), jeu: m.id } });
        else if (m && T.kind === 'drums') putPart(sec, T, { style: m.style, pattern: m.id, edits: undefined });
        else if (m && T.kind === 'arp') {
          const cur = arpOne(sc, T);
          putPart(sec, T, { one: A1().normalize({ ...cur, ...SS.motifPatch(cur, SS.MOTIFS.find((x) => x.id === m.id)) }), mode: undefined });
        } else if (m) {
          putPart(sec, T, { mode: m.id === planMode(sc, T) ? undefined : m.id });
          if (T.kind === 'bass') pruneAccents(sc, T);
        } else {
          const o = partOf(sec, T) || {};
          if (!(o.mode || o.one || o.lead || o.pattern || o.edits || planMode(sc, T)) && SS.bandSong.DEFAULT_MODE[T.kind]) putPart(sec, T, { mode: SS.bandSong.DEFAULT_MODE[T.kind] });
        }
      });
      touched();
      return { musicien: T.title, scenes: secs.map((sec) => ({ scene: secName(sec), joue: String(instSub(T, sceneRef(sec))) })) };
    }
    /** Mélodie imposée d'une scène (notes MIDI absolues, pas depuis le début de la scène). */
    /**
     * « Mon motif de basse » écrit par Claude (comme la fenêtre Avancé… de l'étape Basse) : notes au format du moteur ;
     * le motif va dans la chanson (S.wiz.myBass) et, si garder, dans « Mes motifs » ; renvoie son id pour jeu().
     */
    function ecrireBasse(nom, notes, { garder = true, id = null } = {}) {
      needPlan();
      const MB = SS.myBass;
      const m = MB.clean({ id: id && MB.isMine(id) ? id : MB.newId(), name: nom || 'Mon motif', meter: MB.meterOf(SPB(), BEAT()), notes });
      if (!m.notes.length) err('notes : au moins une note');
      MB.register([m]);
      S.wiz.myBass = { ...(S.wiz.myBass || {}), [m.id]: m };
      if (garder) MB.keep(m);
      S.wiz.sig = null;
      return m;
    }
    function ecrireMelodie(ref, scene, notes, how) {
      needPlan();
      const T = ref != null ? insOf(ref) : insSteps().find((t) => t.kind === 'melody') || err('aucun musicien Mélodie : assistantMusicien({ ajouter: "melodie" })');
      if (T.kind !== 'melody') err(`« ${T.title} » est de type ${kindFr[T.kind]} : la mélodie va à un musicien de type mélodie`);
      const sec = secId(scene);
      const sc = sceneRef(sec);
      const max = sc.bars * SPB();
      if (notes == null || (Array.isArray(notes) && !notes.length)) {
        putPart(sec, T, { lead: undefined });
        touched();
        return { musicien: T.title, scene: secName(sec), notes: 0, message: 'mélodie de l’inspiration rétablie' };
      }
      const events = notes.map((n, i) => {
        if (!(n.pas >= 0 && n.pas < max)) err(`note ${i + 1} : pas ${n.pas} hors de la scène (0 à ${max - 1})`);
        return { step: Math.round(n.pas), len: Math.max(1, Math.min(Math.round(n.dur || 1), max - Math.round(n.pas))), notes: [n.midi], vel: n.vel };
      });
      putOff(sec, T, false);
      putPart(sec, T, { lead: { events, how: how || 'écrite par Claude' } });
      touched();
      return { musicien: T.title, scene: secName(sec), notes: events.length, mesures: sc.bars, frottements: rubs(sc, events) };
    }
    /** Notes qui frottent avec l'accord joué : hors de la gamme, ou hors de l'accord et tenues sur un temps fort. */
    function rubs(sc, events) {
      const grid = gridOf(sc);
      if (!grid.length) return [];
      const glen = Math.max(1, ...grid.map((c) => c.step + c.len));
      const inKey = new Set(HM().scale(sc.key).map((d) => d.pc));
      const out = [];
      events.forEach((e, i) => {
        const pos = e.step % glen;
        const c = grid.find((g) => pos >= g.step && pos < g.step + g.len);
        if (!c) return;
        const ch = chordOf(sc.key, c);
        const iv = (SS.CHORDS.find((x) => x.id === ch.type) || SS.CHORDS[0]).iv;
        const pc = ((e.notes[0] % 12) + 12) % 12;
        if (iv.some((v) => (ch.rootPc + v) % 12 === pc)) return;
        const where = `note ${i + 1} (${noteName(e.notes[0])}, pas ${e.step}) sur ${ch.name}`;
        if (!inKey.has(pc)) out.push(`${where} : hors de la gamme`);
        else if (e.step % BEAT() === 0 && e.len >= BEAT()) out.push(`${where} : hors de l’accord, tenue sur un temps`);
      });
      return out;
    }
    /** Versions A/B : photos du brouillon (gardées pendant la séance), pour comparer deux idées. */
    const shots = new Map();
    function versions({ garder, essayer, oublier } = {}) {
      if (garder != null) {
        needPlan();
        const k = String(garder).trim() || err('nom de version vide');
        shots.set(k, { snap: wizSnapshot(), step: stepRef(S.wiz.step), at: Date.now() });
      }
      if (essayer != null) {
        const v = shots.get(String(essayer).trim()) || err(`version inconnue : « ${essayer} » (${[...shots.keys()].join(', ') || 'aucune'})`);
        const was = L.mode;
        if (was) stopListen();
        if (!wizRestore(v.snap)) err('cette version ne peut plus être rouverte');
        const n = stepNum(v.step);
        if (n && canGo(n)) goStep(n);
        draftSoon();
      }
      if (oublier != null) shots.delete(String(oublier).trim());
      return [...shots.entries()].map(([nom, v]) => ({ nom, heure: new Date(v.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }));
    }

    /**
     * Effets et courbes d'un instrument (pastilles sous le son, carte Automation) : effets = { phaser, phaserSync… } retouchés
     * (null : effacer la clé), revenirEffets = true : ceux du modèle ; dans `scene` : retirer / revenir = réglages (courbes
     * du modèle retirées, ou retouches effacées). Renvoie les pastilles et, par scène, les courbes et leur origine.
     */
    function sonInstrument(ref, { effets, revenirEffets, scene, retirer, revenir } = {}) {
      needPlan();
      const T = insOf(ref);
      const { ms } = fxOf(T);
      let wrote = false;
      if (effets || revenirEffets) {
        const keys = Object.values(WFX().KEYS).flat();
        const o = revenirEffets ? {} : { ...(ms.fxo || {}) };
        Object.entries(effets || {}).forEach(([k, v]) => {
          if (!keys.includes(k)) err(`effet inconnu : ${k} (${keys.join(', ')})`);
          if (v == null) delete o[k];
          else o[k] = +v;
        });
        ms.fxo = Object.keys(o).length ? o : undefined;
        wrote = true;
      }
      if (retirer || revenir) {
        const sc = sceneOf(secId(scene));
        const params = AU().SCENE_AUTO.map((p) => p.id);
        const ids = (l) => [].concat(l || []).map((x) => (params.includes(x) ? x : err(`réglage inconnu : ${x} (${params.join(', ')})`)));
        ids(retirer).forEach((id) => {
          const own = { ...ownAuto(sc.sec, T) };
          delete own[id];
          setAuto(sc, T, own);
          if (modelAuto(sc.sec, T)[id]) setModelState(sc, T, id, 'off');
        });
        ids(revenir).forEach((id) => {
          const own = { ...ownAuto(sc.sec, T) };
          delete own[id];
          setAuto(sc, T, own);
          setModelState(sc, T, id, null);
        });
        wrote = true;
      }
      if (wrote) {
        renderWiz();
        draftSoon();
      }
      const { base, own, eff } = fxOf(T);
      const courbes = {};
      Object.keys(specEff().sections).forEach((sec) => {
        const a = Object.entries(autoOf(sec, T)).map(([k, s]) => ({ reglage: k, origine: s.model ? 'modèle' : s.mine ? 'à moi (remplace le modèle)' : 'à moi' }));
        if (a.length) courbes[sec] = a;
      });
      return { musicien: T.title, effets: WFX().chips(eff, base, own).map((c) => ({ effet: c.id, pastille: c.label, origine: c.model ? 'modèle' : c.mine ? 'à moi' : '' })), reglages: eff, courbes };
    }

    return {
      effets, transition, effetsScene, mouvements, sonInstrument, etapeInstrument: (ref) => (needPlan(), etape({ inst: insOf(ref).id })),
      film: filmEtat, repere: filmRepere, filmScene,
      etat, styles, sons, ouvrir, etape, sceneId: secId, sceneOf, chordName: (key, c) => chordOf(key, c).name,
      style: setStyleOf, ajouter: addMu, musicien: editMu, tonalite: setKey, scene, structure, accords, changement, creer,
      tempo: (v) => (needPlan(), setTempo(v), draftSoon(), tempo()),
      melodie: () => (needPlan(), S.wiz.seed++, touched(), S.wiz.seed),
      ecouter: () => (needPlan(), L.mode && !L.paused ? null : togglePlay()),
      stop: () => (need(), stopListen()),
      fermer: () => leave(),
      label: labelOf, soundOf: (mu) => soundName(mu),
      motifs, jeu, jeuScene, ecrireMelodie, ecrireBasse, versions,
      // porte « Créer » ou « Reprendre » ; émotion d'une scène (comme la fiche Scène) : « D'après une émotion » (js/emotionsongpanel.js)
      porte: (m) => (need(), setMode(m === 'cover' ? 'cover' : 'create')),
      emotion: (ref, id) => {
        needPlan();
        const sec = secId(ref);
        if (id && !SS.findEmotion(id)) err(`émotion inconnue : « ${id} »`);
        if (id) S.wiz.emos[sec] = id;
        else delete S.wiz.emos[sec];
        touched();
      },
    };
  })();

  function init(appApi) {
    app = appApi;
    el = $('#bandDialog');
    if (!el) return;
    $('#bandClose').addEventListener('click', toGrid);
    // fiche Scène : Échap la ferme (ou referme la liste des émotions) avant tout autre usage de la touche
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !wshId || document.querySelector('dialog[open]')) return;
      e.stopPropagation();
      if (wshEmo) {
        wshEmo = false;
        renderWizSheet();
      } else closeWizSheet();
    }, true);
    // double-clic sur une carte de scène ou un bloc de l'arrangement (le premier clic a pu redessiner la carte)
    el.addEventListener('dblclick', (e) => {
      const b = e.target.closest('.bh-scene[data-scene], .bwar-blk');
      if (!b || !S.wiz || !S.wiz.res) return;
      const id = b.dataset.scene || (S.wiz.res.scenes.find((x) => x.sec === b.dataset.sec) || {}).id;
      if (id) openWizSheet(id);
    });
    // chaque geste dans l'assistant (clic, saisie, choix, glissement) programme l'enregistrement du brouillon, débouncé
    ['click', 'input', 'change', 'keyup', 'pointerup'].forEach((t) => el.addEventListener(t, draftSoon));
    $('#bandGm').addEventListener('click', () => setGm(!gm()));
    $('#bwEmpty').addEventListener('click', () => leave());
    $('#bwBack').addEventListener('click', () => stepBy(-1));
    $('#bwNext').addEventListener('click', () => stepBy(1));
    $('#bwCreate').addEventListener('click', () => createWizSong());
    $('#bwGo').addEventListener('click', () => quickGo());
    document.querySelectorAll('#bandMode [data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
    SS.melodyPanel.init(app); // l'atelier Mélodie vit dans l'étape Mélodie de l'assistant
    // Échap = Fermer (rien n'est créé) : d'abord la confirmation, puis la fenêtre d'inspiration, puis l'assistant
    document.addEventListener('keydown', (e) => {
      if (!S.wiz || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        if (S.wiz.mixOpen && $('#mxFx') && !$('#mxFx').hidden && $('#bandConfirm').hidden) {
          e.preventDefault();
          mixFxClose(true);
        } else if (!$('#bandConfirm').hidden) hideConfirm();
        else if (S.wiz.dsel) closePop(true);
        else if (S.wiz.insp) closeInsp();
        else leave();
      } else if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        stepBy(e.key === 'ArrowRight' ? 1 : -1);
      }
    });
    // fenêtre d'options d'une case de batterie : un clic ailleurs la ferme
    document.addEventListener('pointerdown', (e) => {
      if (S.wiz && S.wiz.dsel && !e.target.closest('.bwd-pop, .bwp-cell')) {
        S.wiz.dsel = null;
        keepScroll();
        renderWiz();
      }
    });
    // les raccourcis de la fenêtre principale (Espace, Ctrl+Z…) ne jouent pas quand on tape dans l'assistant
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' && !e.altKey) e.stopPropagation();
    });
  }

  return { init, open, openWizard, resume, close: () => leave(), toGrid, create: () => S.wiz && createWizSong(), hasDraft, wizSnapshot, wizRestore, draftWhen, active, wizSig, togglePlay, stopListen, slowListen, setTempo, plannedTracks, instKind, setKind, insSteps, stepRef, stepNum, instPartOf, putInstPart, melodyTrackOpts, BASS_MODES, claude, _state: S, _listen: () => L.proj, _spec: () => spec(), mixAuto };
})();
