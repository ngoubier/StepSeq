/*
 * Téléphone : « Finir le son », la finition d'une chanson (volume, graves, présence, densité du Master), sans l'écran.
 *   SS.phoneFinish.KINDS                les trois finitions : [{ id, label, sub }] (Doux, Équilibré, Puissant)
 *   SS.phoneFinish.clean(f)             recipe.finish nettoyé : { k, drive, key }, ou null
 *   SS.phoneFinish.keyOf(r)             empreinte de la recette sans sa finition : la chanson a-t-elle changé depuis ?
 *   SS.phoneFinish.target(proj, k)      volume visé (LUFS) : la référence du style (js/mixref.js), plus ou moins 2,5
 *   SS.phoneFinish.shape(master, k)     le Master de cette finition (les mêmes valeurs si on l'applique deux fois)
 *   SS.phoneFinish.apply(proj, r)       pose la finition de la recette sur la chanson construite (js/phonesong.js)
 *   SS.phoneFinish.excerpt(proj, r)     ce qui est écouté : la scène la plus forte et une autre, une fois chacune
 *   SS.phoneFinish.listen(proj, r, o)   calcule cet extrait une seule fois, avant le Master
 *   SS.phoneFinish.pass(L, master)      le fait passer dans un Master (rapide : pas de nouveau calcul de la chanson)
 *   SS.phoneFinish.tune(L, master, lufs) cherche le gain qui donne ce volume : { drive, lufs, left, right }
 *   SS.phoneFinish.retune(proj, r, o)   avant un export : si la chanson a changé depuis, recale le gain
 * recipe.finish = { k, drive, key } : la finition, le gain d'entrée du mastering (dB) et l'empreinte de la chanson mesurée.
 * Utilisé par js/phonefinishui.js, js/phonesong.js, js/phoneexport.js. Tests : tests/phonefinish.test.js,
 * node tests/e2e/phone-finition.js.
 */
window.SS = window.SS || {};

SS.phoneFinish = (() => {
  const KINDS = [
    { id: 'doux', label: 'Doux', sub: 'aéré', lufs: -2.5 },
    { id: 'equilibre', label: 'Équilibré', sub: 'naturel', lufs: 0 },
    { id: 'puissant', label: 'Puissant', sub: 'fort, serré', lufs: 2.5 },
  ];
  // ce que chaque finition change au Master du mix automatique (js/bandmix.js, mixMaster)
  const SHAPES = {
    doux: { low: 0, hm: -1, high: 2.5, th: -10, ratio: 2, clip: 0.2 },
    equilibre: { low: 1, hm: 1, high: 3.5, th: -10, ratio: 2, clip: 0.5 },
    puissant: { low: 2, hm: 1.5, high: 3.5, th: -16, ratio: 2.5, clip: 0.8, width: 1.22 },
  };
  const SR = 44100; // comme l'export : on entend ce qu'on enverra
  const DRIVE = 24; // gain le plus fort du module de mastering (dB)
  const FLOOR = -14; // Équilibré n'est jamais plus doux que l'écoute en ligne (−14 LUFS), même en Ambient
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const kind = (k) => KINDS.find((x) => x.id === k) || null;

  function clean(f) {
    if (!f || typeof f !== 'object' || !kind(f.k) || !Number.isFinite(f.drive)) return null;
    return { k: f.k, drive: Math.round(Math.min(DRIVE, Math.max(-DRIVE, f.drive)) * 10) / 10, key: typeof f.key === 'string' ? f.key.slice(0, 16) : '' };
  }
  const keyOf = (r) => SS.phonePc.hash({ ...SS.phoneSong.clean(r), finish: undefined, lyrics: undefined });

  function target(proj, k) {
    const ref = SS.mixRef.of(SS.mixRef.styleOf(proj.tracks));
    return Math.max(FLOOR, ref ? ref.lufs : -13) + kind(k).lufs;
  }
  function shape(master, k) {
    const s = SHAPES[k];
    const m = clone(SS.masterParams({ master }));
    const eq = m.mix.eq;
    Object.assign(eq, { on: true, low: { f: 90, g: s.low }, hm: { f: 2800, g: s.hm, q: 0.7 }, high: { f: 11000, g: s.high } });
    m.mix.comp = { ...m.mix.comp, on: true, th: s.th, ratio: s.ratio };
    m.mix.lim = { ...m.mix.lim, on: false }; // le limiteur du mastering s'en charge
    m.mastering = { ...m.mastering, on: true, ceiling: -1, clip: s.clip, width: Math.max(m.mastering.width, s.width || 0) };
    return m;
  }
  function apply(proj, r) {
    const f = clean(r.finish);
    if (!f || !proj) return proj;
    proj.master = shape(proj.master, f.k);
    proj.master.mastering.drive = f.drive;
    return proj;
  }

  /* ---------- L'extrait ---------- */
  function excerpt(proj, r) {
    const P = SS.phoneSong;
    const level = (b) => {
      const type = P.typeIn(proj, b.scene);
      return type ? P.levelOf(r, type) + (P.baseOf(type) === 'chorus' ? 0.5 : 0) : 0;
    };
    const song = proj.song;
    let top = 0;
    song.forEach((b, i) => level(b) > level(song[top]) && (top = i));
    const name = (b) => P.typeIn(proj, b.scene) || b.scene; // une scène et sa copie avec une transition : la même
    const other = (b) => b && name(b) !== name(song[top]);
    const calm = other(song[top - 1]) ? song[top - 1] : song.find(other);
    return [calm, song[top]].filter(Boolean).map((b) => ({ ...b, repeat: 1 }));
  }

  /** L'extrait avant le Master : { left, right, sr, from, mid, to } ; mid : là où la scène forte commence. */
  async function listen(proj, r, { onProgress, signal } = /** @type {{ onProgress?: (p: number) => void, signal?: AbortSignal }} */ ({})) {
    const song = excerpt(proj, r);
    const master = { ...SS.masterParams(proj), volume: 1, mix: clone(SS.MIX_DEFAULTS) };
    master.mastering = { ...master.mastering, on: false };
    const sub = { ...proj, song, master };
    const plan = SS.render.prepare(sub, { range: 'song' });
    const out = await SS.render.renderOnce(plan.json, { seconds: plan.seconds, sampleRate: SR, seed: 1 }, { onProgress, signal });
    const from = Math.round(plan.lead * SR);
    const first = song.length > 1 ? SS.render.songPlan({ ...sub, song: [song[0]] }, { range: 'song' }).seconds : 0;
    return { left: out.left, right: out.right, sr: SR, from, mid: from + Math.round(first * SR), to: Math.min(out.left.length, from + Math.round(plan.songSeconds * SR)) };
  }
  async function pass(L, master) {
    const ac = new OfflineAudioContext(2, L.left.length, L.sr);
    const chain = await SS.audio.masterChain(ac, master);
    const buf = ac.createBuffer(2, L.left.length, L.sr);
    buf.copyToChannel(L.left, 0);
    buf.copyToChannel(L.right, 1);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(chain.input);
    chain.output.connect(ac.destination);
    src.start(0);
    const out = await ac.startRendering();
    const left = out.getChannelData(0);
    const right = out.getChannelData(1);
    return { left, right, lufs: SS.render.loudness(left, right, L.sr, L.from, L.to) };
  }
  /** Le limiteur retient une partie du gain : on mesure, on corrige d'après ce que le dernier pas a donné. */
  async function tune(L, master, lufs, signal = null) {
    const m = clone(master);
    let last = null;
    for (let n = 0; ; n++) {
      if (signal && signal.aborted) throw new DOMException('Calcul annulé', 'AbortError');
      const drive = m.mastering.drive;
      const out = await pass(L, m);
      const miss = lufs - out.lufs;
      if (!Number.isFinite(miss) || Math.abs(miss) < 0.3 || n === 4) return { ...out, drive };
      const slope = last && Math.abs(drive - last.drive) > 0.2 ? (out.lufs - last.lufs) / (drive - last.drive) : 0.9;
      const next = Math.round(Math.min(DRIVE, Math.max(-DRIVE, drive + miss / Math.min(1.1, Math.max(0.35, slope)))) * 10) / 10;
      if (next === drive) return { ...out, drive };
      last = { drive, lufs: out.lufs };
      m.mastering.drive = next;
    }
  }
  /** La chanson a changé depuis sa finition (piste, fader, tempo…) : le gain est remesuré. Vrai s'il a fallu le faire. */
  async function retune(proj, r, { onProgress, signal } = /** @type {{ onProgress?: (p: number) => void, signal?: AbortSignal }} */ ({})) {
    const f = clean(r && r.finish);
    if (!f || f.key === keyOf(r)) return false;
    const L = await listen(proj, r, { onProgress, signal });
    const master = SS.masterParams(proj);
    proj.master = { ...master, mastering: { ...master.mastering, drive: (await tune(L, master, target(proj, f.k), signal)).drive } };
    return true;
  }

  return { KINDS, clean, keyOf, target, shape, apply, excerpt, listen, pass, tune, retune };
})();
