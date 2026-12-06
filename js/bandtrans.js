/*
 * Assistant « Nouvelle chanson », étape Effets et transitions : les transitions automatiques (« ✦ Générer les transitions »),
 * les réglages Batterie et Liaison d'une transition, « ↻ Autre idée » et l'écoute de toutes les transitions à la suite.
 * Les choix musicaux sont dans js/transitions.js (pur) ; ce fichier écrit l'état de l'assistant :
 *  - S.wiz.fx.junctions : les réglages des jonctions (comme à la main) ;
 *  - S.wiz.parts[section].drums : fill de la dernière mesure (fill, fillType) et crash du premier temps ;
 *  - une liaison est une section de plus (S.wiz.secs[id] = { from, to, link, name }, voir specEff dans js/band.js) insérée
 *    dans l'arrangement (S.wiz.form) entre les deux scènes, à chaque passage de l'une à l'autre ;
 *  - S.wiz.fx.gen[« a>b »] = { v, sig } : l'idée générée pour le passage et l'empreinte de ses réglages. Tant que l'empreinte
 *    est la même, le passage est « généré » ; un passage retouché (ou réglé avant toute génération) est « à la main » et la
 *    génération suivante n'y touche pas. S.wiz.fx.genOpt = { intensity, links } : les derniers choix de la barre.
 * SS.bandTrans(ctx) reçoit au premier usage les outils de band.js et rend les fonctions appelées par l'étape (renderFx, fxJunctionPanel).
 */
window.SS = window.SS || {};
SS.bandTrans = (ctx) => {
  const { S, h, renderWiz, specEff, formOf, fxState, fxChanged, putPart, hasRole, SPB, BEAT, kindOf, secName, clone, FORM_MAX } = ctx;
  const T = () => SS.transitions;
  const W = () => S.wiz;

  const linkType = (id) => (W().secs[id] && W().secs[id].link) || null;
  /** Passages entre deux vraies scènes (les liaisons sont sautées), un par couple : [{ a, b, link, key }]. */
  function pairs() {
    const out = [];
    const seen = new Set();
    let prev = null;
    let link = null;
    formOf().forEach((bl) => {
      if (linkType(bl.id)) return void (link = bl.id);
      const key = prev && `${prev}>${bl.id}`;
      if (prev && !seen.has(key)) {
        seen.add(key);
        out.push({ a: prev, b: bl.id, link, key });
      }
      prev = bl.id;
      link = null;
    });
    return out;
  }
  /** Le passage d'une jonction de la frise ({ from, to } : scènes de wizSong) : celui qui la contient, liaison comprise. */
  function pairOf(j) {
    const ps = pairs();
    const lf = linkType(j.from.sec) ? j.from.sec : null;
    const lt = linkType(j.to.sec) ? j.to.sec : null;
    return ps.find((p) => (lf ? p.link === lf : lt ? p.link === lt : p.a === j.from.sec && p.b === j.to.sec && !p.link)) || null;
  }
  const junctions = () => (S.wiz.fx && S.wiz.fx.junctions) || {};
  const keysOf = (p) => (p.link ? [`${p.a}>${p.link}`, `${p.link}>${p.b}`] : [p.key]);
  const drumsOf = (sec) => (W().parts[sec] && W().parts[sec].drums) || {};
  /** Empreinte des réglages d'un passage : liaison, jonctions, fill de la scène d'avant, crash de celle d'après. */
  function sigOf(p) {
    const J = junctions();
    const d = drumsOf(p.a);
    return JSON.stringify([linkType(p.link), keysOf(p).map((k) => J[k] || null), d.fill || null, d.fillType || null, !!drumsOf(p.b).crash]);
  }
  /** auto (généré, intact), hand (retouché ou réglé à la main) ou plan (rien de réglé). */
  function status(p) {
    const g = S.wiz.fx && S.wiz.fx.gen && S.wiz.fx.gen[p.key];
    if (g && g.sig === sigOf(p)) return 'auto';
    if (g || p.link || keysOf(p).some((k) => junctions()[k]) || drumsOf(p.a).fill !== undefined) return 'hand';
    return 'plan';
  }
  const minorOf = (sec) => {
    const k = W().keys[sec] || (specEff().sections[sec] && specEff().sections[sec].key ? ctx.parseKeyStr(specEff().sections[sec].key) : ctx.songKey());
    return !ctx.FAM_MAJOR(k.mode);
  };

  /* ---------- liaisons ---------- */
  /** Enlève la liaison d'un passage : ses blocs, sa section, ses jonctions ; les réglages de la jonction d'arrivée reviennent au passage. */
  function dropLink(p, keepJ = true) {
    if (!p.link) return;
    const w = W();
    const J = (fxState().junctions = fxState().junctions || {});
    const inn = J[`${p.link}>${p.b}`];
    Object.keys(J).forEach((k) => k.split('>').includes(p.link) && delete J[k]);
    if (keepJ && inn) J[p.key] = inn;
    w.form = formOf().filter((bl) => bl.id !== p.link);
    delete w.secs[p.link];
    ['keys', 'parts'].forEach((k) => delete w[k][p.link]);
    p.link = null;
  }
  /** Ajoute une liaison au passage (dans chaque enchaînement a → b de l'arrangement) ; rend son id, null si pas de place. */
  function addLink(p, type) {
    const L = T().linkOf(type);
    if (!L) return null;
    const w = W();
    const f = formOf();
    const at = [];
    f.forEach((bl, i) => i + 1 < f.length && bl.id === p.a && f[i + 1].id === p.b && at.push(i + 1));
    if (!at.length || f.length + at.length > FORM_MAX) return null;
    const taken = (x) => x in specEff().sections || x in w.secs;
    let n = 1;
    while (taken(`${L.kind}_lk${n}`)) n++;
    const id = `${L.kind}_lk${n}`;
    w.secs[id] = { from: (w.secs[p.b] && w.secs[p.b].from) || p.b, to: p.b, link: type, name: L.name, minor: minorOf(p.b) };
    if (w.keys[p.b]) w.keys[id] = clone(w.keys[p.b]);
    at.reverse().forEach((i) => f.splice(i, 0, { id, repeat: 1 }));
    w.form = f;
    p.link = id;
    return id;
  }
  /** Liaison choisie à la main (none : aucune). Les réglages de la jonction passent sur l'arrivée de la liaison. */
  function setLink(p, type) {
    const before = autoKeys();
    before.delete(p.key); // ce passage-ci devient « à la main »
    const J = (fxState().junctions = fxState().junctions || {});
    const cur = p.link ? J[`${p.link}>${p.b}`] : J[p.key];
    dropLink(p, false);
    delete J[p.key];
    const id = type !== 'none' ? addLink(p, type) : null;
    if (cur) J[id ? `${id}>${p.b}` : p.key] = cur;
    resign(before);
    fxChanged();
  }

  /* ---------- génération ---------- */
  const autoKeys = () => new Set(pairs().filter((p) => status(p) === 'auto').map((p) => p.key));
  /** Les passages générés et intacts avant un changement gardent leur statut (un fill partagé a pu changer avec eux). */
  function resign(keys, also = []) {
    const g = fxState().gen || {};
    pairs().forEach((p) => (keys.has(p.key) || also.includes(p.key)) && g[p.key] && (g[p.key].sig = sigOf(p)));
  }
  const catOf = (p) => {
    const sp = specEff().sections;
    return T().category({ kind: kindOf(p.a), drums: sp[p.a] && sp[p.a].drums }, { kind: kindOf(p.b), drums: sp[p.b] && sp[p.b].drums });
  };
  const opt = () => ({ intensity: 1, links: true, ...((S.wiz.fx && S.wiz.fx.genOpt) || {}) });
  /** Écrit une idée sur un passage : liaison, jonctions, fill de la scène d'avant (le crash est posé à part). */
  function apply(p, id, big) {
    const J = (fxState().junctions = fxState().junctions || {});
    dropLink(p, false);
    delete J[p.key];
    const lid = id.link !== 'none' ? addLink(p, id.link) : null;
    const jo = T().junctionOf({ ...id, link: lid ? id.link : 'none' }, { prevBars: specEff().sections[p.a].bars, beat: BEAT(), spb: SPB(), big });
    if (lid) {
      J[`${p.a}>${lid}`] = jo.out;
      J[`${lid}>${p.b}`] = jo.inn;
    } else J[p.key] = jo.out;
    if (id.fill != null) putPart(p.a, 'drums', { fill: id.fill === 'off' ? 'off' : 'end', fillType: id.fill === 'off' ? undefined : id.fill });
  }
  const pick = () => Math.floor(Math.random() * 6);
  /** ✦ Générer : tous les passages qui ne sont pas réglés à la main. Rend { made, kept, links }. */
  function generateAll(o = opt()) {
    fxState().genOpt = { intensity: o.intensity, links: o.links };
    const gen = (fxState().gen = fxState().gen || {});
    const withFx = hasRole('fx');
    const before = autoKeys();
    const ps = pairs();
    const st0 = ps.map(status); // statuts d'avant : un fill posé pendant la génération ne rend pas un passage « à la main »
    const fills = new Map();
    const crash = new Map();
    const made = [];
    let kept = 0;
    let prevLink = false;
    ps.forEach((p, i) => {
      if (st0[i] === 'hand') {
        kept++;
        fills.set(p.a, null);
        prevLink = !!p.link;
        return;
      }
      let id = T().idea(catOf(p), o.intensity, o.v ?? pick(), { links: o.links, prevLink, fromKind: kindOf(p.a), withFx });
      if (fills.has(p.a)) id = { ...id, fill: fills.get(p.a) }; // une scène n'a qu'un fill (null : celui d'un passage réglé à la main)
      else fills.set(p.a, id.fill);
      apply(p, id, o.intensity === 2);
      crash.set(p.b, crash.get(p.b) || id.crash);
      gen[p.key] = { v: id.n };
      prevLink = id.link !== 'none';
      made.push(p.key);
    });
    crash.forEach((c, b) => putPart(b, 'drums', { crash: c || undefined }));
    resign(before, made);
    fxChanged();
    return { made: made.length, kept, links: pairs().filter((p) => p.link).length };
  }
  /** ↻ Autre idée pour un passage (l'idée suivante de sa catégorie ; un passage réglé à la main repart de la première). */
  function reroll(p) {
    const o = opt();
    const gen = (fxState().gen = fxState().gen || {});
    const before = autoKeys();
    const g = gen[p.key];
    const v = status(p) === 'auto' && g ? g.v + 1 : 0;
    const ps = pairs();
    const i = ps.findIndex((x) => x.key === p.key);
    const prevLink = i > 0 && !!ps[i - 1].link;
    const id = T().idea(catOf(p), o.intensity, v, { links: o.links, prevLink, fromKind: kindOf(p.a), withFx: hasRole('fx') });
    apply(p, id, o.intensity === 2);
    putPart(p.b, 'drums', { crash: id.crash || undefined });
    gen[p.key] = { v: id.n };
    resign(before, [p.key]);
    fxChanged();
  }

  /* ---------- interface ---------- */
  const seg = (id, items, active, onpick, label) =>
    h('span', { class: 'segmented fx-seg', id, role: 'group', 'aria-label': label }, ...items.map(([v, t, dis]) => h('button', { type: 'button', 'data-v': String(v), 'aria-pressed': String(active === v), disabled: dis || null, onclick: () => onpick(v) }, t)));
  /** Barre « Transitions automatiques », au-dessus de la frise. */
  function genBar() {
    const o = opt();
    const ps = pairs();
    const st = ps.map(status);
    const n = st.filter((x) => x === 'auto').length;
    const hand = st.filter((x) => x === 'hand').length;
    const links = ps.filter((p) => p.link).length;
    const info = [n ? `${n} générée${n > 1 ? 's' : ''}` : null, links ? `${links} liaison${links > 1 ? 's' : ''}` : null, hand && n ? `${hand} à la main` : null].filter(Boolean).join(' · ');
    const set = (patch) => {
      fxState().genOpt = { ...o, ...patch };
      fxChanged();
    };
    const playing = ctx.L.junc === 'all' && ctx.L.mode;
    return h('div', { class: 'fx-gen', id: 'fxGen' },
      h('span', { class: 'bw-lbl' }, 'Transitions automatiques'),
      SS.helpTip('Pour chaque passage d’une scène à l’autre, l’appli choisit d’après l’énergie des deux scènes : fill de batterie, crash, montée, coupure, impact, et ce que changent les musiciens. « Discrètes » met surtout des fills ; « Spectaculaires » ajoute coupures, impacts et liaisons. Une transition réglée à la main n’est jamais remplacée.', 'Transitions automatiques'),
      seg('fxGenInt', T().INTENSITIES.map(([, t], i) => [i, t]), o.intensity, (v) => set({ intensity: v }), 'Intensité'),
      h('span', { class: 'fx-gen-sw' },
        h('button', { type: 'button', class: 'fx-sw' + (o.links ? ' on' : ''), id: 'fxGenLinks', role: 'switch', 'aria-checked': String(!!o.links), 'aria-label': 'Liaisons', onclick: () => set({ links: !o.links }) }, ''),
        'Liaisons',
        SS.helpTip('Ajoute, là où ça aide, une courte scène entre deux scènes : un break d’une mesure, une mesure de silence, une montée de deux mesures ou un pont de quatre mesures. Elle apparaît dans l’arrangement et dans la Grille comme une vraie scène.', 'Liaisons')),
      h('button', { type: 'button', class: 'btn btn-small btn-primary', id: 'fxGenAll', disabled: ps.length ? null : true, onclick: () => generateAll() }, '✦ Générer les transitions'),
      h('button', { type: 'button', class: 'btn btn-small', id: 'fxGenListen', disabled: ps.length ? null : true, onclick: () => (playing ? ctx.stopListen() : listenAll(), ctx.renderWiz()) }, playing ? '■ Arrêter' : '▶ Écouter toutes les transitions'),
      info ? h('span', { class: 'fx-gen-info', id: 'fxGenInfo' }, info) : null);
  }
  /** Statut d'une jonction de la frise (pour la pastille) : auto, hand, plan ; link : elle touche une liaison. */
  function junctionStatus(j) {
    const p = pairOf(j);
    return p ? status(p) : 'plan';
  }
  /** Étiquette, ↻ et rangées Batterie et Liaison du panneau d'une transition. */
  function junctionExtras(j) {
    const p = pairOf(j);
    if (!p) return { tag: null, reroll: null, rows: [] };
    const st = status(p);
    const tag = st === 'auto' ? h('span', { class: 'fx-tag auto', id: 'fxTag' }, '✦ générée') : st === 'hand' && S.wiz.fx && S.wiz.fx.gen ? h('span', { class: 'fx-tag hand', id: 'fxTag' }, 'à la main') : null;
    const again = h('button', { type: 'button', class: 'btn btn-small', id: 'fxReroll', title: 'Une autre idée pour cette transition', onclick: () => reroll(p) }, st === 'auto' ? '↻ Autre idée' : '✦ Proposer');
    const d = drumsOf(p.a);
    const fill = d.fill === undefined ? 'plan' : d.fill === 'off' ? 'off' : d.fillType || 'roll';
    const setFill = (v) => {
      const before = autoKeys();
      putPart(p.a, 'drums', v === 'plan' ? { fill: undefined, fillType: undefined } : v === 'off' ? { fill: 'off', fillType: undefined } : { fill: 'end', fillType: v });
      before.delete(p.key);
      resign(before);
      fxChanged();
    };
    const setCrash = (on) => {
      const before = autoKeys();
      putPart(p.b, 'drums', { crash: on || undefined });
      before.delete(p.key);
      resign(before);
      fxChanged();
    };
    const fills = [['plan', 'Plan'], ['off', 'Aucun'], ...Object.entries(SS.DRUM_FILLS || {}).map(([k, f]) => [k, f.name])];
    const lt = linkType(p.link) || 'none';
    const lbl = (t, tip) => h('div', { class: 'fx-rlbl' }, h('span', { class: 'bw-lbl' }, t), SS.helpTip(tip, t));
    const rows = [
      h('div', { class: 'fx-xrow', id: 'fxDrums' },
        lbl('Batterie', `Le fill de la dernière mesure de « ${secName(p.a)} » (à chaque fois qu’elle joue) et le crash sur le premier temps de « ${secName(p.b)} ». « Plan » : le roulement automatique de l’inspiration.`),
        seg('fxFill', fills, fill, setFill, 'Fill de batterie'),
        h('span', { class: 'fx-gen-sw' },
          h('button', { type: 'button', class: 'fx-sw' + (drumsOf(p.b).crash ? ' on' : ''), id: 'fxCrash', role: 'switch', 'aria-checked': String(!!drumsOf(p.b).crash), 'aria-label': 'Crash à l’arrivée', onclick: () => setCrash(!drumsOf(p.b).crash) }, ''),
          'Crash à l’arrivée')),
      h('div', { class: 'fx-xrow', id: 'fxLink' },
        lbl('Liaison', 'Une courte scène ajoutée entre les deux : Break (batterie et basse), Silence (une mesure vide qui aspire), Montée (roulement qui monte), Pont (quatre mesures d’accords qui préparent la suite).'),
        seg('fxLinkSeg', [['none', 'Aucune'], ...T().LINKS.map((l) => [l.id, `${l.name} · ${l.bars} mes.`])], lt, (v) => setLink(p, v), 'Liaison')),
    ];
    return { tag, reroll: again, rows };
  }

  /* ---------- écoute de toutes les transitions ---------- */
  function listenAll() {
    const { res } = ctx.wizSong();
    if (!res) return;
    const bySec = (sec) => res.scenes.find((x) => x.sec === sec);
    const parts = [];
    pairs().forEach((p) => {
      const a = bySec(p.a);
      const b = bySec(p.b);
      if (!a || !b) return;
      parts.push([a, a.bars - Math.min(a.bars, 2), Math.min(a.bars, 2)]);
      const l = p.link && bySec(p.link);
      if (l) parts.push([l, 0, l.bars]);
      parts.push([b, 0, Math.min(b.bars, 2)]);
    });
    if (parts.length) ctx.listenSlices(parts, 'all', 'toutes les transitions', false);
  }

  return { pairs, pairOf, status, generateAll, reroll, setLink, genBar, junctionStatus, junctionExtras, linkType, listenAll };
};
