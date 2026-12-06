/*
 * Variations d'une scène (« ✦ Varier », maquette validée le 2026-12-06) : trois autres façons de jouer la même scène,
 * sur les mêmes accords et la même mélodie. Chaque variante suit une intention (Plus de groove, Plus léger, Plus de
 * mouvement, Autre couleur) et change le motif de la Batterie, de la Basse, de la Nappe, du Clavier, du Guitariste ou
 * de l'Arpège (et le voicing de la Nappe), dans la bibliothèque du style de la chanson.
 *
 *   INTENTS                    les intentions, dans l'ordre où elles peuvent être tirées
 *   PREFS                      familles de motifs voulues par type de musicien et par intention (Arpège : ses modes)
 *   drumOk(intent, e, cur)     un motif de batterie d'énergie e (1 calme, 2 moyen, 3 intense) va-t-il dans l'intention ?
 *   propose(ins, o)            les variantes : [{ intent, label, changes: [{ key, kind, from, to, name, voicing? }] }]
 *
 * ins : un élément par musicien qui peut changer : { key, kind (drums | bass | chords | keys | guitar | arp), cur (motif
 * joué), energy (Batterie : celle du motif joué), voicing (Nappe : close | open), options: [{ id, name, fam, energy }] }.
 * o : { seed (même graine, mêmes variantes), count (3), intents (ids imposés, sinon tirés) }.
 *
 * Fonctions pures, sans DOM : tests/scenevary.test.js. L'interface est dans js/bandvary.js.
 */
window.SS = window.SS || {};

SS.sceneVary = (() => {
  const INTENTS = [
    { id: 'groove', label: 'Plus de groove' },
    { id: 'light', label: 'Plus léger' },
    { id: 'move', label: 'Plus de mouvement' },
    { id: 'color', label: 'Autre couleur' },
  ];
  /** Familles des motifs (js/bassmotifs.js, js/padmotifs.js, js/keyboardist.js, js/guitarist.js) ; Arpège : ses modes. */
  const PREFS = {
    bass: { groove: ['synco', 'regul'], light: ['tenue'], move: ['ligne', 'regul'], color: ['ligne', 'tenue', 'synco'] },
    chords: { groove: ['rythme'], light: ['tenue'], move: ['mouv'], color: ['mouv', 'tenue'] },
    keys: { groove: ['rythme', 'deux'], light: ['tenu'], move: ['brise', 'arpeg'], color: ['deux', 'tenu', 'brise'] },
    guitar: { groove: ['etouffe', 'gratte', 'mediator'], light: ['doigts', 'plaque'], move: ['doigts', 'lignes'], color: ['quintes', 'plaque', 'lignes'] },
    arp: { groove: ['ost16', 'strobe', 'pluck16', 'up16'], light: ['bells', 'toll', 'up8', 'dotted'], move: ['updown16', 'up16', 'rise', 'wave6'], color: ['dotted', 'up8', 'alb3', 'tri8', 'bells'] },
  };
  /** Batterie : plus de groove = plus intense (ou le plus intense) ; plus léger = plus calme ; mouvement = même énergie. */
  function drumOk(intent, e, cur) {
    const c = cur || 2;
    if (intent === 'groove') return e > c || e === 3;
    if (intent === 'light') return e < c || e === 1;
    if (intent === 'move') return e === c;
    return true;
  }
  /** Générateur pseudo-aléatoire (mulberry32) : la même graine donne les mêmes variantes. */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const famOf = (kind, o) => (kind === 'arp' ? o.id : o.fam);
  /** Motifs qui vont dans l'intention (jamais le motif joué) ; sans aucun, ceux d'« Autre couleur » pour « Autre couleur ». */
  function poolFor(m, intent) {
    const opts = (m.options || []).filter((o) => o.id !== m.cur);
    if (m.kind === 'drums') return opts.filter((o) => drumOk(intent, o.energy, m.energy));
    const want = (PREFS[m.kind] || {})[intent] || [];
    return opts.filter((o) => want.includes(famOf(m.kind, o)));
  }
  /** Voicing de la Nappe : ouvert pour alléger, l'autre pour changer de couleur, inchangé sinon. */
  function voicingFor(m, intent) {
    if (m.kind !== 'chords') return undefined;
    const cur = m.voicing === 'open' ? 'open' : 'close';
    if (intent === 'light') return cur === 'open' ? undefined : 'open';
    if (intent === 'color') return cur === 'open' ? 'close' : 'open';
    return undefined;
  }
  const sigOf = (v) => JSON.stringify(v.changes.map((c) => [c.key, c.to, c.voicing || '']));

  /** Une variante pour une intention : chaque musicien prend un motif de l'intention (s'il y en a un), de préférence un
   * motif qu'aucune autre variante ne lui a déjà donné (used : { [key]: Set }). */
  function make(ins, intent, r, used = {}) {
    const changes = [];
    ins.forEach((m) => {
      const all = poolFor(m, intent.id);
      const fresh = all.filter((o) => !(used[m.key] && used[m.key].has(o.id)));
      const pool = fresh.length ? fresh : all;
      const o = pool.length ? pool[Math.floor(r() * pool.length)] : null;
      const voicing = voicingFor(m, intent.id);
      if (!o && !voicing) return;
      changes.push({ key: m.key, kind: m.kind, from: m.cur, to: o ? o.id : m.cur, name: o ? o.name : null, ...(voicing ? { voicing } : {}) });
    });
    return { intent: intent.id, label: intent.label, changes };
  }

  /**
   * Les variantes de la scène, chacune différente de la scène et des autres (moins de `count` s'il n'y a pas de quoi).
   * @param {Array<Object>} ins
   * @param {{ seed?: number, count?: number, intents?: string[] }} [o]
   */
  function propose(ins, { seed = 1, count = 3, intents = undefined } = {}) {
    const r = rng(seed);
    const order = intents
      ? intents.map((id) => INTENTS.find((x) => x.id === id)).filter(Boolean)
      : INTENTS.map((x) => ({ k: r(), x })).sort((a, b) => a.k - b.k).map((o) => o.x);
    const out = [];
    const seen = new Set();
    const used = {};
    for (const it of order) {
      if (out.length >= count) break;
      for (let tries = 0; tries < 6; tries++) {
        const v = make(ins, it, r, used);
        const s = sigOf(v);
        if (!v.changes.length || seen.has(s)) continue;
        seen.add(s);
        v.changes.forEach((c) => (used[c.key] = used[c.key] || new Set()).add(c.to));
        out.push(v);
        break;
      }
    }
    return out;
  }

  return { INTENTS, PREFS, drumOk, poolFor, voicingFor, propose, _rng: rng };
})();
