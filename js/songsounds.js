/*
 * Une chanson avec ses sons (maquette validée le 2026-12-05) : les sons de « Mes sons » qu'une chanson utilise
 * (pistes Sampler, échantillons de batterie d'un projet Ableton) restent dans le navigateur ; « Joindre mes sons »
 * les met avec la chanson dans un fichier .stepseq.zip :
 *   chanson.stepseq.json   la chanson
 *   sons.json              la fiche de chaque son (nom, durée, mesures, tempo, coup, kit)
 *   sons/<clé>             le fichier du son, tel qu'il a été importé
 * Ouvert ailleurs, les sons rejoignent « Mes sons » (la clé est l'empreinte du fichier : un son déjà là n'est pas
 * copié deux fois). Sans ses sons, une piste dit « Son absent » ; Retrouver… range le fichier et le rebranche.
 * Fonctions pures (tests/songsounds.test.js) : soundsOf, isSongZip, relinkProject. Le reste lit IndexedDB.
 */
window.SS = window.SS || {};

SS.songSounds = (() => {
  const SONG = 'chanson.stepseq.json';
  const LIST = 'sons.json';
  const DIR = 'sons/';
  const ZIP_EXT = '.stepseq.zip';
  const enc = (s) => new TextEncoder().encode(s);
  const dec = (b) => new TextDecoder().decode(b);

  /** Sons de l'utilisateur d'une chanson (pure) : [{ key, name, tracks: [noms] }], dans l'ordre des pistes. */
  function soundsOf(p) {
    const m = new Map();
    const add = (key, name, t) => {
      if (!key) return;
      if (!m.has(key)) m.set(key, { key, name: name || 'Son importé', tracks: [] });
      m.get(key).tracks.push(t.name || 'Piste');
    };
    ((p && p.tracks) || []).forEach((t) => {
      const s = t.sampler && t.sampler.src;
      if (s && s.lib === 'user') add(s.key, s.name, t);
      if (t.source === 'user' && t.bank) add(t.bank, t.sampleName, t);
    });
    return [...m.values()];
  }
  /** Les noms d'un zip sont-ils ceux d'une chanson avec ses sons ? */
  const isSongZip = (names) => names.includes(SONG) || (names.includes(LIST) && names.some((n) => n.startsWith(DIR)));
  /** Rebranche le son `from` sur `to` ({ key, name }) dans toutes les pistes (pure, change p) : nombre de pistes. */
  function relinkProject(p, from, to) {
    let n = 0;
    (p.tracks || []).forEach((t) => {
      const s = t.sampler && t.sampler.src;
      if (s && s.lib === 'user' && s.key === from) (t.sampler.src = { lib: 'user', key: to.key, name: to.name || s.name }), n++;
      if (t.source === 'user' && t.bank === from) (t.bank = to.key), n++;
    });
    (p.scenes || []).forEach((sc) =>
      Object.values(sc.data || {}).forEach((d) => {
        const s = d && d.sampler && d.sampler.src;
        if (s && s.lib === 'user' && s.key === from) d.sampler.src = { lib: 'user', key: to.key, name: to.name || s.name };
      })
    );
    return n;
  }

  /* ---------- navigateur ---------- */
  const fiche = (key, name) => {
    const u = SS.sampler ? SS.sampler.userList().find((x) => x.key === key) : null;
    return u ? { ...u, date: undefined } : { key, name };
  };
  /** Sons de la chanson avec leurs octets (null : absent de ce navigateur). -> [{ key, name, bytes }] */
  async function load(p) {
    const out = [];
    for (const s of soundsOf(p)) {
      let ab = null;
      try {
        ab = (await SS.userSamples.get(s.key)) || null;
      } catch (e) {
        ab = null;
      }
      out.push({ ...s, bytes: ab ? new Uint8Array(ab) : null });
    }
    return out;
  }
  /** Sons absents de ce navigateur : [{ key, name, tracks }]. */
  async function missing(p) {
    return (await load(p)).filter((s) => !s.bytes).map(({ bytes, ...s }) => s);
  }
  /** Ce que pèsent les sons présents : { count, bytes, missing }. */
  async function summary(p) {
    const l = await load(p);
    const ok = l.filter((s) => s.bytes);
    return { count: ok.length, bytes: ok.reduce((a, s) => a + s.bytes.length, 0), missing: l.length - ok.length, names: ok.map((s) => s.name) };
  }
  /** Fichiers d'un zip de sons (sans la chanson si song est null). */
  async function files(p, song) {
    const l = (await load(p)).filter((s) => s.bytes);
    const out = song ? [{ name: SONG, data: enc(song) }] : [];
    out.push({ name: LIST, data: enc(JSON.stringify(l.map((s) => fiche(s.key, s.name)), null, 1)) });
    l.forEach((s) => out.push({ name: DIR + s.key, data: s.bytes }));
    return out;
  }
  /** La chanson et ses sons : un .stepseq.zip (Blob). */
  async function pack(p) {
    return new Blob(SS.render.zip(await files(p, SS.serialize(p))), { type: 'application/zip' });
  }
  /** Les sons seuls (Drive : rangés à côté du fichier StepSeq) : octets d'un zip. */
  async function packSounds(p) {
    return new Uint8Array(await new Blob(SS.render.zip(await files(p, null))).arrayBuffer());
  }
  /** Range les sons d'un zip dans ce navigateur et dans « Mes sons » : { sounds, added }. */
  async function install(z) {
    let list = [];
    try {
      list = JSON.parse(dec((await z.read(LIST)) || enc('[]')));
    } catch (e) {
      list = [];
    }
    let added = 0, sounds = 0;
    for (const x of Array.isArray(list) ? list : []) {
      const b = x && typeof x.key === 'string' ? await z.read(DIR + x.key) : null;
      if (!b) continue;
      const key = await SS.userSamples.put(b.slice().buffer);
      sounds++;
      if (SS.sampler && SS.sampler.remember({ ...x, key })) added++;
    }
    return { sounds, added };
  }
  /** Ouvre un .stepseq.zip : { project, sounds, added }, ou null si ce n'est pas une chanson avec ses sons. */
  async function unpack(bytes) {
    const z = SS.scoreRead.unzip(bytes);
    if (!isSongZip(z.names)) return null;
    const song = await z.read(SONG);
    const project = song ? SS.normalizeProject(JSON.parse(dec(song))) : null;
    return { project, ...(await install(z)) };
  }
  /** Les sons d'un zip de sons seuls (Drive). */
  const installBytes = (bytes) => install(SS.scoreRead.unzip(bytes));
  /** Le zip est-il une chanson avec ses sons ? (noms seulement) */
  function looksLikeSong(bytes) {
    try {
      return isSongZip(SS.scoreRead.unzip(bytes).names);
    } catch (e) {
      return false;
    }
  }
  /** Retrouver… : range le fichier choisi et rebranche le son absent `key` dessus dans la chanson -> { key, name, n }. */
  async function relink(p, key, file) {
    const out = await SS.sampler.importFile(file, {});
    const n = relinkProject(p, key, { key: out.src.key, name: out.src.name });
    return { key: out.src.key, name: out.src.name, n };
  }
  const fileName = (p) => SS.fileName(p).replace(/\.stepseq\.json$/, ZIP_EXT);
  const mb = (n) => `${(n / 1048576).toFixed(1).replace('.', ',')} Mo`;

  return { SONG, LIST, ZIP_EXT, soundsOf, isSongZip, relinkProject, load, missing, summary, pack, packSounds, unpack, installBytes, looksLikeSong, relink, fileName, mb };
})();
