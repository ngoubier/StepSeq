/*
 * Téléphone : les transitions entre les scènes (onglet Song), sans l'écran.
 *   SS.phoneTrans.KINDS              les six transitions : [{ id, label, sub }] (Aucune, Douce, Montée…)
 *   SS.phoneTrans.LEVELS             les niveaux pour toute la chanson : Aucune, Discrètes, Normales, Spectaculaires
 *   SS.phoneTrans.clean(t, n)        recipe.trans nettoyé pour n scènes, ou null
 *   SS.phoneTrans.at(r, i)           la transition du passage i (de la scène n° i à la suivante)
 *   SS.phoneTrans.level(r)           le niveau affiché, ou null si une transition a été changée à la main
 *   SS.phoneTrans.setLevel(r, lv)    règle toute la chanson ; setAt(r, i, id) : un seul passage
 *   SS.phoneTrans.move(r, fn)        l'ordre des scènes change : fn modifie la liste des choix faits à la main
 *   SS.phoneTrans.apply(proj, r)     pose les transitions sur la chanson construite (js/phonesong.js)
 *   SS.phoneTrans.rowOf(proj, b)     la scène de la liste que joue le bloc b ; blockOf(proj, i) : son premier bloc
 *   SS.phoneTrans.tidy(proj)         retire les scènes que la chanson ne joue plus (avant d'enregistrer)
 *   SS.phoneTrans.passage(proj, i, avant, après)  une chanson d'une scène : la fin de la scène n° i et le début de la suivante (mesures)
 * recipe.trans = { lv, own } : le niveau (0 à 3) et les choix faits à la main, rangés par scène d'arrivée (own[i] : ce qui
 * mène à la scène n° i), pour qu'une scène déplacée garde la sienne.
 * Une scène jouée plusieurs fois peut avoir une transition à une seule de ses fins : ce passage joue une copie de la
 * scène (« Couplet (montée) », même sec, identifiant « …~… »), les autres gardent la scène telle quelle. Les sons : une
 * piste Effets (souffle, montée de bruit) et une piste Impact, ajoutées seulement si elles servent.
 * La fin d'une scène qui prépare une autre tonalité (js/phonemod.js) passe par la même copie.
 * Utilisé par js/phonesong.js, js/phonetransui.js, js/phonepassage.js, js/phone.js, js/phonetabs.js. S'appuie sur js/transitions.js (recettes,
 * catégories de passage) et js/bandsong.js. Tests : tests/phonetrans.test.js, node tests/e2e/phone-transitions.js.
 */
window.SS = window.SS || {};

SS.phoneTrans = (() => {
  const KINDS = [
    { id: 'none', label: 'Aucune', sub: 'on enchaîne' },
    { id: 'soft', label: 'Douce', sub: 'un souffle' },
    { id: 'rise', label: 'Montée', sub: 'le bruit monte' },
    { id: 'risecut', label: 'Montée + coupure', sub: 'puis un silence' },
    { id: 'cut', label: 'Coupure', sub: 'silence et coup' },
    { id: 'boom', label: 'Explosion', sub: 'tout, et ça retombe' },
  ];
  const LEVELS = ['Aucune', 'Discrètes', 'Normales', 'Spectaculaires'];
  // niveau 1, 2, 3 selon où l'on va (catégories de js/transitions.js)
  const PICK = { up: ['soft', 'rise', 'boom'], upsmall: ['soft', 'rise', 'boom'], flat: ['none', 'soft', 'rise'], down: ['none', 'soft', 'cut'], bridge: ['none', 'soft', 'cut'], end: ['none', 'soft', 'cut'] };
  const IN = { risecut: 'coup', cut: 'coup', boom: 'explosion' }; // ce que la transition joue au début de la scène d'après
  const FX = 'syn_noiseriser';
  const HIT = 'syn_impact';
  const P = () => SS.phoneSong;
  const isKind = (k) => KINDS.some((x) => x.id === k);
  const copy = (x) => JSON.parse(JSON.stringify(x));

  /* ---------- La recette ---------- */
  const ownList = (r) => (r.trans && Array.isArray(r.trans.own) ? r.scenes.map((_, i) => r.trans.own[i] || null) : r.scenes.map(() => null));
  const lvOf = (r) => (r.trans && LEVELS[r.trans.lv] ? r.trans.lv : 0);
  function store(r, lv, own) {
    if (lv || own.some(Boolean)) r.trans = { lv, ...(own.some(Boolean) ? { own } : {}) };
    else delete r.trans;
  }
  function clean(t, n) {
    if (!t || typeof t !== 'object') return null;
    const r = { scenes: Array.from({ length: n }), trans: { lv: t.lv, own: Array.isArray(t.own) ? t.own.map((k) => (isKind(k) ? k : null)) : undefined } };
    store(r, lvOf(r), ownList(r));
    return r.trans || null;
  }
  /** Ce que le niveau choisit entre deux scènes. */
  function auto(a, b, lv) {
    if (!lv) return 'none';
    const kind = (id) => ({ kind: P().baseOf(id) || String(id) });
    return PICK[SS.transitions.category(kind(a), kind(b))][lv - 1];
  }
  function at(r, i) {
    if (i < 0 || i + 1 >= r.scenes.length) return 'none';
    return ownList(r)[i + 1] || auto(r.scenes[i], r.scenes[i + 1], lvOf(r));
  }
  const level = (r) => (ownList(r).some((k, i) => i && k && k !== auto(r.scenes[i - 1], r.scenes[i], lvOf(r))) ? null : lvOf(r));
  const setLevel = (r, lv) => store(r, LEVELS[lv] ? lv : 0, r.scenes.map(() => null));
  function setAt(r, i, id) {
    if (!isKind(id) || i < 0 || i + 1 >= r.scenes.length) return;
    const own = ownList(r);
    own[i + 1] = id === auto(r.scenes[i], r.scenes[i + 1], lvOf(r)) ? null : id;
    store(r, lvOf(r), own);
  }
  /** fn(own) : à appeler avec la liste des scènes d'avant, juste avant de la changer ; rend ce qui range la nouvelle. */
  function move(r, fn) {
    if (!r.trans) return () => {};
    const own = ownList(r);
    return () => {
      fn(own);
      store(r, lvOf(r), r.scenes.map((_, i) => own[i] || null));
    };
  }

  /* ---------- Les sons ---------- */
  function track(proj, tok, key, name) {
    const style = P().styleOf(proj.phone);
    const t = SS.newTrack({ ...SS.Band.choiceOpts(tok, 'mono'), category: 'mono', arpOn: false, name, color: 'var(--c-muted)' }, proj);
    t.band = { style: style.band, preset: style.preset, musician: 'fx', key: 'fx' };
    SS.bandMix.mixTracks([t], new Map([[t.id, `fx|${FX}|mono`]]), style.band);
    t.band.key = key;
    if (tok === HIT) t.volume = Math.min(2, Math.round(t.volume * 3800) / 1000); // un coup bref : plus fort qu'un souffle tenu
    proj.tracks.push(t);
    proj.scenes.forEach((sc) => (sc.data[t.id] = { events: [] }));
    return t;
  }
  const isBass = (t) => t.category === 'bass' || /^bass/.test((t.band && t.band.key) || '') || ['bass', 'bass2'].includes(P().playerOfTrack(t));

  /** Pose sur une scène (une copie) ce qui la quitte (out : une transition) et ce qui y entre (inn : coup, explosion). */
  function dress(proj, sc, out, inn, { fx, hit }) {
    const B = SS.bandSong;
    const { spb, beat } = B.meter();
    const n = sc.bars * spb;
    const J = (recipe) => SS.transitions.junctionOf({ recipe, procs: [], link: 'none' }, { prevBars: sc.bars, beat, spb }).out;
    const o = J(out);
    const i = J(inn === 'explosion' ? 'boom' : inn ? 'cut' : 'none');
    i.impact.on = false; // l'impact a sa propre piste
    if (out === 'soft') o.rev.len = Math.min(n, spb); // le bruit met plus d'une seconde à naître : un temps ne s'entendrait pas
    if (out !== 'boom') o.rev.on = out === 'soft';
    const key = sc.key || { tonic: 'C', mode: 'major' };
    if (fx) {
      const x = B.fxSceneTrack({}, key, sc.bars, o, i, o.gap.len, true);
      x.events.forEach((e) => (out === 'soft' || (inn === 'explosion' && e.step < spb)) && (e.vel = 1)); // souffle et retombée : sous la musique sans cela
      sc.data[fx.id] = { events: x.events, ...(x.auto ? { auto: x.auto } : {}) };
    }
    if (hit && inn) {
      const pc = SS.harmony.scale(key)[0].pc;
      sc.data[hit.id] = { events: [{ step: 0, len: Math.min(n, spb), notes: [28 + ((pc + 8) % 12)], vel: inn === 'explosion' ? 1 : 0.85 }] };
    }
    proj.tracks.forEach((t) => {
      const d = sc.data[t.id];
      if (t === fx || t === hit || !d) return;
      if (t.type === 'drum') {
        const [role, snd] = ((t.band && t.band.key) || '').split(':');
        if (inn && role !== 'perc' && (snd || t.sound) === 'cr' && d.steps) d.steps[0] = 0.9;
      } else if (o.hp.on && d.events && d.events.length && !d.autoLen && !(d.auto && d.auto.filter)) d.auto = { ...d.auto, filter: B.hpLane(sc.bars, isBass(t)) };
    });
    if (!o.gap.len) return;
    B.gapEnd(sc.data, sc.bars, o.gap.len, new Set([fx, hit].filter(Boolean).map((t) => t.id)));
    const hush = SS.samplerBand && SS.samplerBand.silenceFrom(n - o.gap.len, n);
    if (hush) proj.tracks.forEach((t) => {
      const d = sc.data[t.id];
      if (P().playerOfTrack(t) === 'sampler' && d && d.events && d.events.length) d.events = [...d.events.filter((e) => e.step < hush.step), hush];
    });
  }

  /* ---------- Les blocs de la chanson ---------- */
  const rows = new WeakMap(); // chanson construite → pour chaque bloc, le numéro de la scène dans la liste
  const rowOf = (proj, b) => (rows.has(proj) ? rows.get(proj)[b] ?? b : b);
  const blockOf = (proj, i) => (rows.has(proj) ? Math.max(0, rows.get(proj).indexOf(i)) : i);
  /** Les courbes par temps d'un bloc vont avec ses répétitions (js/beatauto.js). */
  function part(blk, from, n) {
    const o = { ...blk, repeat: n };
    if (blk.bauto) o.bauto = Object.fromEntries(Object.entries(blk.bauto).map(([t, ps]) => [t, Object.fromEntries(Object.entries(ps).map(([k, list]) => [k, Array.isArray(list) ? list.slice(from, from + n) : list]))]));
    return o;
  }
  function apply(proj, r) {
    if (!proj || proj.song.length !== r.scenes.length) return proj;
    const kinds = r.scenes.map((_, i) => at(r, i));
    const preps = r.scenes.map((_, i) => (SS.phoneMod ? SS.phoneMod.prepares(r, i) : null)); // la fin prépare une autre tonalité
    if (kinds.every((k) => k === 'none') && !preps.some(Boolean)) {
      if (r.keys) rows.set(proj, proj.song.map((_, i) => i)); // des copies dans une autre tonalité : tidy fera le tri
      return proj;
    }
    P().useMeter(r);
    proj.phone = proj.phone || r;
    const made = new Map();
    const tr = {
      fx: kinds.some((k) => k !== 'none' && k !== 'cut') ? track(proj, FX, 'fx', 'Effets') : null,
      hit: kinds.some((k) => IN[k]) ? track(proj, HIT, 'fx:impact', 'Impact') : null,
    };
    const named = { coup: 'coup', explosion: 'explosion' };
    /** La copie d'une scène avec ce qui y entre et ce qui en sort. */
    const variant = (id, inn, out, prep) => {
      if (!inn && out === 'none' && !prep) return id;
      const vid = `${id}~${inn || ''}.${out}${prep ? `.${prep.tonic}${prep.mode}` : ''}`;
      if (!made.has(vid)) {
        const src = proj.scenes.find((sc) => sc.id === id);
        const tags = [inn && named[inn], out !== 'none' && KINDS.find((x) => x.id === out).label.toLowerCase(), prep && `vers ${P().keyLabel(prep)}`].filter(Boolean);
        const sc = { ...copy(src), id: vid, name: `${src.name.endsWith(')') ? `${src.name.slice(0, -1)}, ` : `${src.name} (`}${tags.join(', ')})`.slice(0, 40) };
        if (prep) SS.phoneMod.prepare(proj, sc, prep);
        dress(proj, sc, out, inn, tr);
        made.set(vid, sc);
        proj.scenes.splice(proj.scenes.findLastIndex((x) => x.id === id || x.id.startsWith(`${id}~`)) + 1, 0, sc);
      }
      return vid;
    };
    const song = [];
    const map = [];
    proj.song.forEach((blk, i) => {
      const inn = (i && IN[kinds[i - 1]]) || '';
      const out = kinds[i];
      const n = blk.repeat;
      const prep = preps[i];
      const add = (from, many, a, b, p) => many > 0 && (song.push({ ...part(blk, from, many), scene: variant(blk.scene, a, b, p) }), map.push(i));
      if (n === 1) return add(0, 1, inn, out, prep);
      const first = inn ? 1 : 0;
      const last = out === 'none' && !prep ? 0 : 1;
      add(0, first, inn, 'none');
      add(first, n - first - last, '', 'none');
      add(n - last, last, '', out, prep);
    });
    proj.song = song;
    rows.set(proj, map);
    return proj;
  }
  function tidy(proj) {
    if (!proj || !rows.has(proj)) return proj;
    const used = new Set(proj.song.map((b) => b.scene));
    const ids = proj.scenes.map((sc) => sc.id);
    proj.scenes = proj.scenes.filter((sc) => used.has(sc.id) || !ids.some((id) => id.startsWith(`${sc.id}~`)));
    if (!proj.scenes.some((sc) => sc.id === proj.current)) SS.loadScene(proj, proj.scenes[0].id, { commit: false });
    return proj;
  }

  /* ---------- Écouter un passage ---------- */
  /** Un morceau de scène, du pas a au pas z : les notes qui dépassent sont coupées, les courbes reprennent où elles en sont. */
  function slice(d, a, z, off) {
    const o = {};
    if (d.steps) o.steps = d.steps.slice(a, z);
    ['rat', 'cond', 'shf'].forEach((k) => d[k] && (o[k] = Object.fromEntries(Object.entries(d[k]).filter(([s]) => +s >= a && +s < z).map(([s, v]) => [+s - a + off, v]))));
    if (d.events) o.events = d.events.filter((e) => e.step < z && e.step + e.len > a).map((e) => ({ ...e, step: Math.max(e.step, a) - a + off, len: Math.min(e.step + e.len, z) - Math.max(e.step, a) }));
    if (d.auto && !d.autoLen) o.auto = Object.fromEntries(Object.entries(d.auto).map(([k, pts]) => [k, cutLane(pts, a, z, off)]));
    return o;
  }
  function cutLane(pts, a, z, off) {
    const keys = Object.keys(pts).map(Number).sort((x, y) => x - y);
    const val = (s) => {
      const lo = keys.filter((k) => k <= s).pop();
      const hi = keys.find((k) => k > s);
      if (lo == null) return pts[hi];
      return hi == null ? pts[lo] : pts[lo] + ((pts[hi] - pts[lo]) * (s - lo)) / (hi - lo);
    };
    if (!keys.length) return {};
    const out = { [off]: val(a), [off + z - a - 1]: val(z - 1) };
    keys.forEach((k) => k >= a && k < z && (out[k - a + off] = pts[k]));
    return out;
  }
  function passage(proj, i, before = 4, after = 2) {
    const map = rows.get(proj) || proj.song.map((_, k) => k);
    const A = proj.song[map.lastIndexOf(i)];
    const B = proj.song[map.indexOf(i + 1)];
    if (!A || !B) return null;
    const sc = (b) => proj.scenes.find((x) => x.id === b.scene);
    const [a, b] = [sc(A), sc(B)];
    const spb = SS.stepsPerBar(proj);
    const na = Math.min(before, a.bars); // 4 : la montée la plus longue
    const nb = Math.min(after, b.bars);
    const data = {};
    proj.tracks.forEach((t) => {
      const x = slice(a.data[t.id] || {}, (a.bars - na) * spb, a.bars * spb, 0);
      const y = slice(b.data[t.id] || {}, 0, nb * spb, na * spb);
      const d = {};
      if (t.type === 'drum') d.steps = [...(x.steps || new Array(na * spb).fill(0)), ...(y.steps || new Array(nb * spb).fill(0))];
      else d.events = [...(x.events || []), ...(y.events || [])];
      ['rat', 'cond', 'shf'].forEach((k) => (x[k] || y[k]) && (d[k] = { ...x[k], ...y[k] }));
      const lanes = [...new Set([...Object.keys(x.auto || {}), ...Object.keys(y.auto || {})])];
      if (lanes.length) d.auto = Object.fromEntries(lanes.map((k) => {
        const rest = (SS.autoParam(k) || { def: 0 }).def; // une courbe qui n'existe que d'un côté : au repos de l'autre
        return [k, { ...((x.auto && x.auto[k]) || { 0: rest, [na * spb - 1]: rest }), ...((y.auto && y.auto[k]) || { [na * spb]: rest, [(na + nb) * spb - 1]: rest }) }];
      }));
      data[t.id] = d;
    });
    const one = { id: 'passage', name: 'Passage', bars: na + nb, data, ...(a.key ? { key: a.key } : {}), ...(a.mute ? { mute: a.mute } : {}) };
    const q = { ...proj, scenes: [one], song: [{ scene: 'passage', repeat: 1 }], tracks: proj.tracks.map((t) => ({ ...t })) };
    SS.loadScene(q, 'passage', { commit: false });
    return { proj: q, before: na, after: nb };
  }

  return { KINDS, LEVELS, clean, at, level, setLevel, setAt, move, apply, rowOf, blockOf, tidy, passage };
})();
