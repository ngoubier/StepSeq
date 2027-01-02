/*
 * Téléphone : la tonalité d'une scène (onglet Song), sans l'écran : un refrain un ton plus haut, un pont au relatif…
 *   SS.phoneMod.choices(r)           les choix de la feuille : [{ id, label, up, mode }] (Comme la chanson, ½ ton plus haut…)
 *   SS.phoneMod.clean(list, r)       recipe.keys nettoyé pour les scènes de r, ou null
 *   SS.phoneMod.at(r, i)             la tonalité de la scène n° i : { up, mode, tonic, moved, prep }
 *   SS.phoneMod.view(r, i)           la recette vue de cette scène (ses accords et sa tonalité à l'écran)
 *   SS.phoneMod.prepares(r, i)       la tonalité que la fin de la scène n° i prépare ({ tonic, mode }), ou null
 *   SS.phoneMod.scopeOf(r, i)        « one » (cette fois), « end » (jusqu'à la fin) ou « all » (toutes celles du même type)
 *   SS.phoneMod.scopes(r, i)         les portées utiles pour cette scène ; without(r, i) : les réglages sans ceux de sa portée
 *   SS.phoneMod.set(r, rest, i, scope, { up, mode, prep })   pose une tonalité sur la portée, à partir de ces réglages
 *   SS.phoneMod.move(r, fn)          l'ordre des scènes change (comme SS.phoneTrans.move) ; grow(r, id) : pour une scène ajoutée
 *   SS.phoneMod.byType(r)            la tonalité des types dont toutes les scènes ont la même
 *   SS.phoneMod.apply(proj, r)       pose les tonalités sur la chanson construite (js/phonesong.js)
 *   SS.phoneMod.prepare(proj, sc, to)   l'accord de dominante de `to` au dernier temps d'une scène
 * recipe.keys[i] = { up, mode?, prep? } pour la scène n° i de la liste, null : celle de la chanson. up : demi-tons depuis la
 * tonique de la chanson (−5 à +6), donc transposer la chanson emmène tout ; mode : absent, celui de la chanson.
 * La scène qui change joue une copie (« Refrain (Ré majeur) », même sec, identifiant « …~k… ») : même mode, toutes ses notes
 * montent d'autant, notes écrites et mélodie comprises ; autre mode, elle est réécrite par le moteur avec les mêmes accords
 * dans ce mode (chanson de l'ordinateur : chaque note garde sa place dans la gamme). Les écrans Pas et Jouer restent dans la
 * tonalité de la chanson. L'accord qui prépare est posé par js/phonetrans.js, sur la copie de la scène d'avant.
 * Utilisé par js/phonesong.js, js/phonetrans.js, js/phonemodui.js, js/phone.js. S'appuie sur js/phonekey.js et js/harmony.js.
 * Tests : tests/phonemod.test.js, node tests/e2e/phone-tonalite-scene.js.
 */
window.SS = window.SS || {};

SS.phoneMod = (() => {
  const P = () => SS.phoneSong;
  const K = () => SS.phoneKey;
  const mod = (n, m) => ((n % m) + m) % m;
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

  /* ---------- Les choix ---------- */
  // le relatif : mêmes notes, autre point de repos (Do majeur et La mineur, Ré dorien et Do majeur)
  const RELATIVE = { major: [-3, 'minor'], minor: [3, 'major'], dorian: [-2, 'major'], mixolydian: [2, 'minor'] };
  function choices(r) {
    const other = K().famOf(r.mode) === 'minor' ? 'major' : 'minor';
    const [up, mode] = RELATIVE[K().modeOf(r.mode)];
    return [
      { id: 'base', label: 'Comme la chanson', up: 0, mode: r.mode },
      { id: 'demi', label: '½ ton plus haut', up: 1, mode: r.mode },
      { id: 'ton', label: '1 ton plus haut', up: 2, mode: r.mode },
      { id: 'rel', label: 'Relatif', up, mode },
      { id: 'par', label: other === 'minor' ? 'En mineur' : 'En majeur', up: 0, mode: other },
    ];
  }

  /* ---------- La recette ---------- */
  /** Un réglage rangé au plus court ; null : la tonalité de la chanson. */
  function entry(x, r) {
    if (!x || typeof x !== 'object') return null;
    const up = Number.isFinite(x.up) ? K().normUp(Math.round(x.up)) : 0;
    const mode = K().MODES.some(([id]) => id === x.mode) && x.mode !== r.mode ? x.mode : null;
    return up || mode ? { up, ...(mode ? { mode } : {}), ...(x.prep === true ? { prep: true } : {}) } : null;
  }
  const list = (r) => r.scenes.map((_, i) => entry(Array.isArray(r.keys) ? r.keys[i] : null, r));
  function store(r, l) {
    if (l.some(Boolean)) r.keys = l;
    else delete r.keys;
  }
  function clean(l, r) {
    const q = { scenes: r.scenes, mode: r.mode, keys: l };
    store(q, list(q));
    return q.keys || null;
  }
  function at(r, i) {
    const e = entry(Array.isArray(r.keys) ? r.keys[i] : null, r);
    return { up: e ? e.up : 0, mode: (e && e.mode) || r.mode, tonic: mod(r.tonic + (e ? e.up : 0), 12), moved: !!e, prep: !!(e && e.prep) };
  }
  /** Les accords choisis gardent le mode où ils l'ont été : la conversion part du bon. */
  const chordModes = (r) => Object.fromEntries(Object.keys(r.chords || {}).map((sc) => [sc, (r.chordMode && r.chordMode[sc]) || r.mode]));
  function view(r, i) {
    const k = at(r, i);
    return k.moved ? { ...r, tonic: k.tonic, mode: k.mode, modFrom: r.mode, chordMode: chordModes(r), keys: undefined } : r;
  }
  function prepares(r, i) {
    if (i < 0 || i + 1 >= r.scenes.length) return null;
    const a = at(r, i);
    const b = at(r, i + 1);
    return b.prep && (a.tonic !== b.tonic || a.mode !== b.mode) ? { tonic: b.tonic, mode: b.mode } : null;
  }

  /* ---------- La portée : cette fois, jusqu'à la fin, toutes celles du même type ---------- */
  const sameType = (r, i) => r.scenes.map((id, k) => (id === r.scenes[i] ? k : -1)).filter((k) => k >= 0);
  function scopes(r, i) {
    return ['one', ...(i < r.scenes.length - 1 ? ['end'] : []), ...(sameType(r, i).length > 1 ? ['all'] : [])];
  }
  const members = (r, i, scope) => (scope === 'all' ? sameType(r, i) : scope === 'end' ? r.scenes.map((_, k) => k).slice(i) : [i]);
  function scopeOf(r, i) {
    const l = list(r);
    const can = scopes(r, i);
    const last = sameType(r, i).pop() === i;
    if (!l[i]) return last && sameType(r, i).length > 1 && can.includes('end') ? 'end' : 'one'; // le dernier Refrain : il monte, et la fin avec lui
    return ['end', 'all'].find((s) => can.includes(s) && members(r, i, s).every((k) => same(l[k], l[i]))) || 'one';
  }
  function without(r, i) {
    const l = list(r);
    if (l[i]) members(r, i, scopeOf(r, i)).forEach((k) => (l[k] = null));
    return l;
  }
  function set(r, rest, i, scope, x) {
    const l = rest.slice();
    const e = entry(x, r);
    members(r, i, scope).forEach((k) => (l[k] = e && { ...e }));
    store(r, l);
  }
  function move(r, fn) {
    if (!r.keys) return () => {};
    const l = list(r);
    return () => {
      fn(l);
      store(r, r.scenes.map((_, i) => l[i] || null));
    };
  }
  /** { type: réglage } pour les types dont toutes les scènes ont la même tonalité (autre que celle de la chanson). */
  function byType(r) {
    const l = list(r);
    return Object.fromEntries(r.scenes.map((id, i) => [id, l[i]]).filter(([id, e]) => e && r.scenes.every((x, k) => x !== id || same(l[k], e))));
  }
  /** Une scène de ce type est ajoutée à la fin : la tonalité des autres du même type, sinon celle où la chanson finit. */
  function grow(r, id) {
    if (!r.keys) return () => {};
    const l = list(r);
    const n = r.scenes.length - 1;
    const stays = l[n] && !(sameType(r, n).length > 1 && sameType(r, n).every((k) => same(l[k], l[n]))); // pas « chaque Refrain »
    const e = byType(r)[id] || (stays ? l[n] : null);
    return () => store(r, r.scenes.map((_, i) => (i <= n ? l[i] : e && { ...e })));
  }

  /* ---------- La chanson construite ---------- */
  /** Pistes dont les notes ont une hauteur : ni batterie, ni pads et tranches du Sampler, ni pistes génératives. */
  function pitched(proj) {
    const smp = ((proj.phone && proj.phone.mus) || {}).sampler || {};
    return proj.tracks.filter((t) => t.type !== 'drum' && t.family !== 'ambient' && (t.family !== 'sampler' || (P().playerOfTrack(t) === 'sampler' && smp.mode === 'instrument')));
  }
  const eventsOf = (sc, t) => ((sc.data[t.id] || {}).events || []).filter((e) => Array.isArray(e.notes));
  const keyOf = (k) => ({ tonic: SS.TONIC_NAMES[K().famOf(k.mode)][k.tonic], mode: k.mode });

  /** La même chanson dans le mode `k.mode` : les scènes, avec les pistes de proj ; null si les pistes diffèrent. */
  function rewritten(proj, r, k) {
    const q = { ...copy(r), modFrom: r.mode };
    ['keys', 'trans', 'finish'].forEach((x) => delete q[x]);
    const own = chordModes(r);
    K().setKey(q, { tonic: k.tonic, mode: k.mode });
    if (Object.keys(own).length) q.chordMode = own;
    const made = P().build(q);
    if (!made || made.tracks.length !== proj.tracks.length || made.song.length !== proj.song.length) return null;
    return (i) => {
      const sc = copy(made.scenes.find((x) => x.id === made.song[i].scene));
      const swap = (o) => o && Object.fromEntries(made.tracks.map((t, n) => [proj.tracks[n].id, o[t.id]]).filter(([, v]) => v !== undefined));
      sc.data = swap(sc.data);
      if (sc.mute) sc.mute = swap(sc.mute);
      return sc;
    };
  }
  /** Les notes d'une scène, déplacées : même mode, toutes d'autant ; autre mode, chacune à sa place dans la gamme. */
  function shift(proj, sc, from, k) {
    const n = K().normUp(k.tonic - from.tonic);
    const turn = k.mode !== from.mode;
    pitched(proj).forEach((t) => eventsOf(sc, t).forEach((e) => {
      e.notes = [...new Set(e.notes.map((m) => (turn ? K().mapNote(m, from.tonic, from.mode, k.mode) : m) + n))];
    }));
  }
  function apply(proj, r) {
    if (!proj || !r.keys || proj.song.length !== r.scenes.length) return proj;
    const ks = r.scenes.map((_, i) => at(r, i));
    if (!ks.some((k) => k.moved)) return proj;
    const modes = new Map();
    const made = new Map();
    proj.song = proj.song.map((blk, i) => {
      const k = ks[i];
      if (!k.moved) return blk;
      const id = `${blk.scene}~k${k.tonic}${k.mode}`;
      if (!made.has(id)) {
        const src = proj.scenes.find((sc) => sc.id === blk.scene);
        const from = src.key ? { tonic: P().tonicPc(src.key.tonic) || 0, mode: src.key.mode } : { tonic: r.tonic, mode: r.mode };
        let sc = null;
        if (k.mode !== r.mode && !r.pc) {
          const mk = `${k.tonic}${k.mode}`;
          if (!modes.has(mk)) modes.set(mk, rewritten(proj, r, k));
          sc = modes.get(mk) && modes.get(mk)(i);
        }
        if (!sc) {
          sc = copy(src);
          shift(proj, sc, from, k);
        }
        made.set(id, Object.assign(sc, { id, name: `${src.name} (${P().keyLabel(k)})`.slice(0, 40), key: keyOf(k) }));
        proj.scenes.splice(proj.scenes.findLastIndex((x) => x.id === blk.scene || x.id.startsWith(`${blk.scene}~`)) + 1, 0, sc);
      }
      return { ...blk, scene: id };
    });
    return proj;
  }

  /* ---------- Préparer l'arrivée ---------- */
  /** La hauteur de l'accord la plus proche de m. */
  const near = (m, pcs) => [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, 6].map((d) => m + d).find((x) => pcs.includes(mod(x, 12)));
  /** Les notes d'un accord, amenées sur la dominante : au plus près, la septième à la place de la quinte. */
  function onto(notes, root) {
    const pcs = [0, 4, 7, 10].map((d) => mod(root + d, 12));
    const out = [...new Set(notes.map((m) => near(m, pcs)))];
    const fifth = out.findIndex((m) => mod(m, 12) === pcs[2]);
    if (notes.length > 2 && fifth >= 0 && !out.some((m) => mod(m, 12) === pcs[3])) out[fifth] = near(out[fifth], [pcs[3]]);
    return out.sort((a, b) => a - b);
  }
  /**
   * Le dernier temps de la scène joue la dominante de `to` (La7 avant Ré) : chaque note va à la plus proche de l'accord, la
   * basse à sa fondamentale ; une note tenue depuis plus tôt est coupée là.
   */
  function prepare(proj, sc, to) {
    const { spb, beat } = SS.bandSong.meter();
    const end = sc.bars * spb;
    const a = end - beat;
    const root = mod(to.tonic + 7, 12);
    pitched(proj).forEach((t) => {
      const bass = t.category === 'bass' || ['bass', 'bass2'].includes(P().playerOfTrack(t));
      const map = (notes) => (bass ? [...new Set(notes.map((m) => near(m, [root])))] : onto(notes, root));
      const d = sc.data[t.id];
      if (!d || !d.events) return;
      const add = [];
      eventsOf(sc, t).forEach((e) => {
        if (e.step >= end || e.step + e.len <= a) return;
        const notes = map(e.notes);
        if (e.step >= a) return void (e.notes = notes);
        if (notes.length === e.notes.length && notes.every((m) => e.notes.includes(m))) return; // déjà dans l'accord : elle tient
        add.push({ step: a, len: e.step + e.len - a, notes, vel: e.vel });
        e.len = a - e.step;
      });
      if (add.length) d.events = [...d.events, ...add].sort((x, y) => x.step - y.step);
    });
    const H = SS.harmony;
    const list = sc.grid && sc.grid.chords;
    const g = list && list.length && sc.key && H.toGridChord(sc.key, { rootPc: root, type: '7' }, 4);
    if (!g) return;
    const grid = list.map((c) => ({ ...c }));
    H.gridPut(grid, { step: a, len: beat, degree: g.degree, type: '7', acc: g.acc || 0 });
    sc.grid.chords = H.gridFill(grid, end);
  }

  return { choices, clean, at, view, prepares, scopes, scopeOf, without, set, move, grow, byType, apply, prepare };
})();
