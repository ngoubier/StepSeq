/*
 * Échantillonneur : un .zip de sons courts = un kit (programme Drum de la MPC), d'après la maquette validée le
 * 2026-12-05. Les sons sont mis bout à bout dans un seul son de « Mes sons » (un silence court entre deux), et la piste
 * Tranches a une tranche par son : pad i = son i. Le son garde le nom de chaque pad (kit.names) et le début de
 * chaque tranche (kit.starts), pour qu'une autre piste qui le choisit le reprenne tel quel.
 * Fonctions pures (tests/samplerkit.test.js) : typeOf, layout, plan, isKitNames, audioNames, padName.
 * SS.samplerKit.read(bytes, name) / build(ctx, items, slots) : lecture du zip et son du kit (navigateur).
 */
window.SS = window.SS || {};

SS.samplerKit = (() => {
  const AUDIO = /\.(wav|wave|mp3|m4a|aac|ogg|oga|opus|flac|aif|aiff)$/i;
  const LONG = 4; // s : au-delà, sans doute une boucle, proposée décochée
  const MAX = 32; // 2 banques
  const GAP = 0.02; // s de silence entre deux sons
  // types de coups d'après le nom du fichier, dans l'ordre où on les cherche ; pads préférés (1 = pad 1)
  const TYPES = [
    { id: 'open', label: 'Charley ouverte', re: /(open|ouvert|\boh\b|ohh|o[-_ ]?hat)/i, pads: [7, 15] },
    { id: 'hh', label: 'Charley fermée', re: /(hi[-_ ]?hat|hihat|\bhh|\bch\b|chh|closed|ferm|charley|hat)/i, pads: [3, 11, 16] },
    { id: 'kick', label: 'Grosse caisse', re: /(kick|\bbd|bassdrum|bass[-_ ]drum|grosse|\bkik)/i, pads: [1, 9] },
    { id: 'rim', label: 'Rimshot', re: /(rim|stick|cross)/i, pads: [10, 14] },
    { id: 'snare', label: 'Caisse claire', re: /(snare|\bsd|\bsnr|caisse|claire)/i, pads: [2, 10, 14] },
    { id: 'clap', label: 'Clap', re: /(clap|\bcp\b|snap)/i, pads: [4, 12] },
    { id: 'tom', label: 'Tom', re: /(tom|\btm|conga|bongo)/i, pads: [5, 6, 13, 14] },
    { id: 'cym', label: 'Cymbale', re: /(crash|ride|cym|splash|china)/i, pads: [13, 16, 14] },
    { id: 'perc', label: 'Percussion', re: /(perc|shak|cowbell|bell|tamb|clave|block|guiro|maraca|cabasa|triangle)/i, pads: [8, 12, 16] },
    { id: 'vox', label: 'Voix', re: /(vox|voice|vocal|voix|chant)/i, pads: [14, 15, 16] },
  ];
  const TYPE = Object.fromEntries(TYPES.map((t) => [t.id, t]));
  /** Type d'un son d'après son nom de fichier : id de TYPES, ou 'autre'. */
  function typeOf(name) {
    const n = String(name || '').replace(/^.*[\\/]/, '').replace(AUDIO, '').replace(/[_\-.]+/g, ' ');
    const t = TYPES.find((x) => x.re.test(n));
    return t ? t.id : 'autre';
  }
  const typeLabel = (id) => (TYPE[id] ? TYPE[id].label : 'Autre');
  /** Nom court d'un pad : le nom du fichier sans dossier ni extension, sans le préfixe commun du kit. */
  function shortNames(names) {
    const base = names.map((n) => String(n).replace(/^.*[\\/]/, '').replace(AUDIO, ''));
    let pre = base.length > 1 ? base[0] : '';
    base.forEach((b) => {
      while (pre && !b.startsWith(pre)) pre = pre.slice(0, -1);
    });
    pre = pre.replace(/[^_\- .]*$/, ''); // couper au dernier séparateur
    return base.map((b) => (b.slice(pre.length) || b).replace(/[_]+/g, ' ').trim().slice(0, 40));
  }
  /**
   * Place les sons sur les pads (pure). items : [{ name, on }] (on false : pas pris) ; by 'type' (d'après le nom, sur
   * les pads du kit de batterie) ou 'nom' (dans l'ordre des noms). -> slots : index de son par pad (-1 : pad vide),
   * 16 pads, ou 32 (banque B) s'il y a plus de 16 sons ; les pads vides de la fin sont ôtés.
   */
  function layout(items, by = 'type') {
    const idx = items.map((x, i) => i).filter((i) => items[i].on !== false);
    const names = (i) => String(items[i].name || '');
    const order = idx.slice().sort((a, b) => names(a).localeCompare(names(b), 'fr', { numeric: true }));
    const n = Math.min(MAX, order.length);
    const slots = Array(n > 16 ? 32 : 16).fill(-1);
    if (by === 'nom') order.slice(0, n).forEach((i, k) => (slots[k] = i));
    else {
      const rest = [];
      order.forEach((i) => {
        const t = TYPE[typeOf(items[i].name)];
        const p = t && t.pads.find((x) => slots[x - 1] === -1);
        if (p) slots[p - 1] = i;
        else rest.push(i);
      });
      rest.forEach((i) => {
        const k = slots.indexOf(-1);
        if (k >= 0) slots[k] = i;
      });
    }
    while (slots.length > 1 && slots[slots.length - 1] === -1) slots.pop();
    return slots;
  }
  /** Échange deux pads (pure). */
  const swap = (slots, a, b) => slots.map((x, i) => (i === a ? slots[b] : i === b ? slots[a] : x));
  /**
   * Débuts des tranches (s) des sons mis bout à bout dans l'ordre des pads (pure) : durs = durée de chaque son, un pad
   * vide = un silence court. -> { starts, total }.
   */
  function plan(slots, durs, gap = GAP) {
    const starts = [];
    let t = 0;
    slots.forEach((i) => {
      starts.push(Math.round(t * 10000) / 10000);
      t += (i >= 0 ? durs[i] : 0) + gap;
    });
    return { starts, total: t };
  }
  /** Noms des pads (pure) : nom court du son, '' pour un pad vide. */
  function padNames(slots, names) {
    const short = shortNames(names);
    return slots.map((i) => (i >= 0 ? short[i] : ''));
  }
  /** Sons d'un zip (noms), sans dossiers cachés de macOS. */
  const audioNames = (names) => names.filter((n) => AUDIO.test(n) && !/(^|\/)(__MACOSX|\.)/.test(n));
  /** Un zip est-il un kit (des sons, pas de projet Ableton) ? */
  const isKitNames = (names) => !names.some((n) => /\.als$/i.test(n)) && audioNames(names).length >= 1;
  /** Nom du pad i d'une piste Tranches dont le son est un kit (tant que ses tranches sont celles du kit), sinon null. */
  function padName(S, i) {
    const k = S && S.info && S.info.kit;
    if (!k || !S.slices || S.slices.length !== k.starts.length || S.slices.some((x, j) => Math.abs(x - k.starts[j]) > 0.002)) return null;
    return i < k.names.length ? k.names[i] : null; // '' : pad vide du kit
  }
  /** Sans pads vides au milieu (téléphone : les pads se suivent). */
  const compact = (slots) => slots.filter((i) => i >= 0);
  /** Kit relu (liste « Mes sons ») : { names, starts } propres, ou null. */
  function cleanKit(k) {
    if (!k || !Array.isArray(k.starts) || !Array.isArray(k.names)) return null;
    const starts = k.starts.filter((x) => Number.isFinite(x) && x >= 0).slice(0, MAX);
    if (starts.length < 1) return null;
    return { starts, names: starts.map((x, i) => String(k.names[i] || '').slice(0, 40)) };
  }

  /* ---------- navigateur ---------- */
  /** Lit un zip : { name, items: [{ name, bytes, buf, dur, type, on }] } (sons décodés), ou null si ce n'est pas un kit. */
  async function read(bytes, name = 'Kit.zip') {
    const z = SS.scoreRead.unzip(bytes);
    if (!isKitNames(z.names)) return null;
    const ctx = SS.audio.ensureCtx();
    const items = [];
    for (const n of audioNames(z.names).slice(0, 64)) {
      try {
        const b = await z.read(n);
        const buf = await ctx.decodeAudioData(b.slice().buffer);
        items.push({ name: n.replace(/^.*\//, ''), bytes: b, buf, dur: buf.duration, type: typeOf(n), on: buf.duration <= LONG });
      } catch (e) {
        console.warn('son illisible dans le zip', n, e);
      }
    }
    if (!items.length) return null;
    return { name: String(name).replace(/\.zip$/i, '').replace(/[_]+/g, ' ').trim() || 'Kit', items };
  }
  /** Le son du kit : les sons mis bout à bout (stéréo, fréquence du moteur) -> { left, right, sr, starts }. */
  function build(items, slots) {
    const sr = items[0].buf.sampleRate;
    const p = plan(slots, items.map((x) => x.buf.duration));
    const n = Math.ceil(p.total * sr) + 1;
    const left = new Float32Array(n), right = new Float32Array(n);
    slots.forEach((i, k) => {
      if (i < 0) return;
      const b = items[i].buf;
      const L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L;
      const at = Math.round(p.starts[k] * sr);
      left.set(L.subarray(0, Math.min(L.length, n - at)), at);
      right.set(R.subarray(0, Math.min(R.length, n - at)), at);
    });
    return { left, right, sr, starts: p.starts };
  }
  /**
   * Range le kit dans « Mes sons » : un son (les coups bout à bout) avec les noms des pads ; keepEach : chaque coup aussi,
   * à part. -> { src, dur, kit }.
   */
  async function save(kit, slots, { keepEach = false } = {}) {
    const b = build(kit.items, slots);
    const names = padNames(slots, kit.items.map((x) => x.name));
    const file = new File([SS.render.encodeWav(b.left, b.right, b.sr, 16)], kit.name.replace(/[\\/:*?"<>|]/g, '-').slice(0, 76) + '.wav', { type: 'audio/wav' });
    const out = await SS.sampler.importFile(file, { kit: { names, starts: b.starts } });
    if (keepEach)
      for (const i of slots.filter((x) => x >= 0).reverse()) {
        const it = kit.items[i];
        await SS.sampler.importFile(new File([it.bytes], it.name, { type: 'audio/*' }), { coup: true }).catch((e) => console.warn(e));
      }
    return { ...out, kit: { names, starts: b.starts } };
  }

  return { TYPES, LONG, MAX, GAP, typeOf, typeLabel, shortNames, layout, compact, swap, plan, padNames, audioNames, isKitNames, padName, cleanKit, read, build, save };
})();
