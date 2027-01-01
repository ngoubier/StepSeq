/*
 * Arpège du téléphone : ses motifs (ceux de l'arpégiateur Arp One, js/motifs.js), leur vitesse et leurs octaves (fonctions pures).
 *
 * Expose SS.phoneArp :
 *   RATES, OCTS                 vitesses [valeur d'Arp One, nom] et octaves proposées ; ratesOf(mesure) : sans triolet en 6/8 et 12/8
 *   cats(mesure)                motifs qui tombent juste dans la mesure, par famille : [{ id, label, ids }] ; all(mesure) : tous
 *   stars(style, scène, mesure) motifs conseillés (★) pour un type de scène ; le premier est celui du modèle
 *   name(motif), svg(motif)     son nom, son petit dessin
 *   startOf(motif, énergie)     vitesse et octaves de départ : { rate, oct }
 *   one(motif, { rate, oct })   réglages d'Arp One pour le moteur (js/bandsong.js, parts[scène].inst[…].one)
 *   clean(réglage)              { rate?, oct? } choisis par scène, valeurs connues seulement, ou null
 *
 * L'arpège suit les accords de la scène. recipe.arp[scène][piste] = { rate, oct } : seulement ce que l'on a choisi.
 * Utilisé par js/phonesong.js et js/phonearpui.js ; sons : js/phonesounds.js.
 */
window.SS = window.SS || {};

SS.phoneArp = (() => {
  const RATES = [[0.5, '1/8'], [1, '1/16'], [1.5, 'Triolet'], [2, '1/32']];
  const OCTS = [1, 2, 3];
  const TERNARY = ['6/8', '12/8'];
  const ratesOf = (meter) => RATES.filter(([v]) => v !== 1.5 || !TERNARY.includes(meter));
  const byId = (id) => SS.MOTIFS.find((m) => m.id === id);

  /** Le motif tombe-t-il juste dans la mesure ? Ceux des autres mesures portent son nom dans leurs mots-clés. */
  function fits(m, meter) {
    if (m.cat === 'ternary') return m.tags.split(' ')[0] === meter;
    if (m.id === 'bembe') return meter === '12/8';
    return meter === '4/4' || (!m.arp.lanes && m.arp.mode !== 'pattern'); // hors 4/4 : pas de cycle de 8 ou 16 pas
  }
  const memo = {};
  function cats(meter = '4/4') {
    if (!memo[meter]) {
      const list = SS.MOTIF_CATS.map((c) => ({ id: c.id, label: c.id === 'ternary' ? `En ${meter}` : c.label, ids: SS.MOTIFS.filter((m) => m.cat === c.id && fits(m, meter)).map((m) => m.id) })).filter((c) => c.ids.length);
      memo[meter] = [...list.filter((c) => c.id === 'ternary'), ...list.filter((c) => c.id !== 'ternary')];
    }
    return memo[meter];
  }
  const all = (meter) => cats(meter).flatMap((c) => c.ids);

  /* ★ par type de scène : calme au début et à la fin, le plus large au refrain. */
  const STARS = {
    synth: {
      intro: ['pedalehaute', 'up', 'berlin', 'wave'], verse: ['midnight', 'pulse', 'up2', 'pedalehaute'], chorus: ['updown', 'italo', 'octaves', 'midnight'],
      bridge: ['ostinato', 'converge', 'berlin', 'retour'], outro: ['retour', 'pedalehaute', 'up', 'updown'],
    },
    danse: {
      intro: ['pedalehaute', 'up', 'retour', 'wave'], verse: ['tresillo', 'cinquillo', 'alberti', 'updown'], chorus: ['clave', 'italo', 'updown', 'octaves'],
      bridge: ['bossa', 'converge', 'retour', 'wave'], outro: ['tresillo', 'pedalehaute', 'up', 'retour'],
    },
    doux: {
      intro: ['ouvert', 'up', 'alberti', 'wave'], verse: ['alberti', 'thirds', 'updown', 'basseaccord'], chorus: ['updown', 'up2', 'wave', 'quinte'],
      bridge: ['ostinato', 'pedalehaute', 'converge', 'balance'], outro: ['down', 'ouvert', 'alberti', 'retour'],
    },
  };
  const FAMILY = { synthwave: 'synth', techno: 'synth', dance: 'synth', dnb: 'synth', funk: 'synth', latin: 'danse', reggaeton: 'danse', reggae: 'danse' };
  function stars(style, sc, meter = '4/4') {
    const own = cats(meter).find((c) => c.id === 'ternary');
    const row = STARS[FAMILY[style] || 'doux'];
    const list = (row[sc] || row.verse).filter((id) => fits(byId(id), meter));
    if (!own) return list;
    // hors 4/4 : les motifs écrits pour la mesure d'abord, le calme en premier sauf au refrain
    const first = sc === 'chorus' ? [...own.ids].reverse() : own.ids;
    return [...new Set([...first, ...list])].slice(0, 4);
  }

  const name = (id) => (byId(id) || { name: id }).name;
  const svg = (id) => (byId(id) ? SS.motifIcon(byId(id)) : '');

  function startOf(id, energy) {
    const def = byId(id) || { arp: {} };
    const m = def.arp;
    return { rate: m.rate || (energy >= 3 || m.rhythm ? 1 : 0.5), oct: m.octaves || (written(def) ? 1 : 2) }; // un rythme écrit pas à pas se lit en doubles-croches
  }
  /* Motif écrit note par note (Arp One n'y ajoute pas d'octaves) : 2 octaves, il monte toutes les 4 notes ; 3, toutes les 2. */
  const CLIMB = { 2: [4, [0, 1]], 3: [2, [0, 1, 2, 1]] };
  // motifs d'Arp One où les octaves ne s'entendent pas, écrits en notes de l'accord
  const WRITTEN = { alberti: '0 2 1 2', bossa: '0 1 0 2', norgard: '0 1 2- 2 1 0 1- 0+ 2- 2 0 1 2 2- 0- 1+' };
  const written = (m) => (m.arp.mode === 'pattern' ? m.arp.pattern : WRITTEN[m.id]);
  function climb(pattern, oct) {
    const t = pattern.trim().split(/\s+/);
    if (!CLIMB[oct]) return t.join(' ');
    const [n, steps] = CLIMB[oct];
    let len = t.length; // le motif répété jusqu'à retomber sur la montée (64 notes au plus)
    while (len % (n * steps.length) && len + t.length <= 64) len += t.length;
    return Array.from({ length: len }, (_, i) => {
      const x = t[i % t.length];
      return /^d?\d/.test(x) ? x + '+'.repeat(steps[Math.floor(i / n) % steps.length]) : x;
    }).join(' ');
  }
  function one(id, { rate, oct }) {
    const A = SS.Arp;
    const m = byId(id) || byId('up');
    const w = written(m);
    return A.normalize({ ...SS.motifPatch(A.normalize({}), m), ...(w ? { mode: 'pattern', pattern: climb(w, oct), octaves: 1 } : { octaves: oct }), rate });
  }
  function clean(x) {
    if (!x || typeof x !== 'object') return null;
    const out = {};
    if (RATES.some(([v]) => v === x.rate)) out.rate = x.rate;
    if (OCTS.includes(x.oct)) out.oct = x.oct;
    return Object.keys(out).length ? out : null;
  }

  return { RATES, OCTS, ratesOf, cats, all, stars, name, svg, startOf, one, clean };
})();
