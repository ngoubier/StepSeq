/*
 * Envoyer une chanson ailleurs : vers le Looper (une boucle par scène choisie) ou vers la Session jam (tempo, tonalité
 * et accords ; les couches d'une chanson du Looper continuent avec le groupe). Fonctions pures, sans DOM : la chanson
 * d'origine n'est jamais modifiée.
 *
 * Expose SS.songSend = { SRC_OF, scenesOf, looperProject, looperFromWheel, jamFromWheel, jamFromRecipe, jamFromLooper, chordBars, slice }.
 * Utilisé par js/phonesend.js (menu « Plus » du téléphone), js/jampage.js et js/jampanel.js. Test : tests/songsend.test.js.
 */
window.SS = window.SS || {};
SS.songSend = (() => {
  const MAX = 4;
  /** Musicien du téléphone → couche du Looper. */
  const SRC_OF = { drums: 'drums', bass: 'bass', bass2: 'bass', keys: 'keys', keys2: 'keys', pad: 'pad', pad2: 'pad', guitar: 'guitar', guitar2: 'guitar', horns: 'keys', horns2: 'keys', solo: 'keys', solo2: 'keys', arp: 'keys', arp2: 'keys' };
  const copy = (x) => JSON.parse(JSON.stringify(x));
  /** La piste joue-t-elle quelque chose dans ces données de scène ? */
  const sounds = (d) => !!d && ((d.steps || []).some((v) => v) || !!(d.events || []).length);

  /** La chanson enregistrée (JSON lu) remise au format du moment, sa scène en cours rangée, et le musicien de chaque piste. */
  function open(data) {
    const who = new Map((data.tracks || []).map((t) => [t.id, SS.phoneSong.playerOfTrack(t)]));
    const p = SS.normalizeProject(copy(data));
    SS.commitScene(p);
    return { p, who };
  }
  const barsOf = (p, sc) => sc.bars || p.bars;

  /** Les scènes d'une chanson, dans l'ordre : { id, sec, name, bars }. */
  function scenesOf(data) {
    const { p } = open(data);
    return p.scenes.map((sc) => ({ id: sc.id, sec: sc.sec || null, name: sc.name, bars: barsOf(p, sc) }));
  }

  /**
   * Une chanson du Looper faite de cette chanson : une boucle (A à D) par scène choisie, une couche par musicien. Chaque
   * boucle a ses propres pistes (retirer une couche dans A ne la retire pas de B).
   */
  function looperProject(data, sceneIds, title) {
    const L = SS.looper;
    const { p, who } = open(data);
    const picked = p.scenes.filter((sc) => sceneIds.includes(sc.id)).slice(0, MAX);
    if (!picked.length) return null;
    const source = p.tracks;
    const name = String(title || p.title);
    const base = 'Looper';
    const tracks = [];
    const scenes = picked.map((sc, i) => {
      const spb = SS.stepsPerBar(p);
      const bars = Math.min(L.FREE_MAX, barsOf(p, sc));
      const out = { ...copy(sc), id: SS.uid(), bars, data: {}, name: sc.name };
      delete out.mute;
      delete out.sec;
      const layers = new Map(); // musicien (ou source) -> couche
      source.forEach((t) => {
        const d = (sc.data || {})[t.id];
        if (!sounds(d) || (sc.mute && sc.mute[t.id])) return;
        const mu = who.get(t.id);
        const src = SRC_OF[mu] || (t.type === 'drum' ? 'drums' : 'keys');
        const c = copy(t);
        c.id = SS.uid();
        c.name = picked.length > 1 ? `${t.name} · ${L.LETTERS[i]}` : t.name;
        c.mute = false;
        delete c.solo;
        out.data[c.id] = barsOf(p, sc) > bars ? L.fitLoop(copy(d), barsOf(p, sc) * spb, bars * spb) : copy(d);
        tracks.push(c);
        const key = mu || src;
        if (!layers.has(key)) layers.set(key, { name: L.layerName([...layers.values()], src), src, tracks: [] });
        layers.get(key).tracks.push(c.id);
      });
      out.looper = { layers: [...layers.values()].map((l) => ({ ...l, tracks: l.tracks.slice(0, 16) })), set: base, named: true };
      return out;
    });
    const first = scenes[0];
    p.tracks = tracks.map((t) => {
      const d = first.data[t.id] || {};
      const n = SS.stepsPerBar(p) * first.bars;
      delete t.auto;
      delete t.autoLen;
      if (t.type === 'drum') t.steps = Array.from({ length: n }, (_, k) => (d.steps || [])[k] || 0);
      else t.events = copy(d.events || []);
      return t;
    });
    p.id = SS.uid();
    p.title = `${name} · Looper`.slice(0, 80);
    p.scenes = scenes;
    p.current = first.id;
    p.bars = first.bars;
    p.song = scenes.map((sc) => ({ scene: sc.id, repeat: Math.max(1, Math.round(8 / sc.bars)) }));
    p.playMode = 'scene';
    delete p.phone;
    delete p.phoneTodo;
    return p;
  }

  const chordOf = (c) => ({ rootPc: c.rootPc, type: c.type, bassPc: c.rootPc });
  /** Grille de la Session jam (une liste [{ at, chord }] par mesure) des morceaux { step, len, chord } d'une scène. */
  function chordBars(spans, bars, spb) {
    return Array.from({ length: bars }, (_, b) => {
      const from = b * spb;
      const here = spans.filter((s) => s.step < from + spb && s.step + s.len > from);
      return here.map((s) => ({ at: Math.max(0, Math.round(s.step - from)), chord: chordOf(s.chord) }));
    });
  }

  /**
   * Réglages de la Session jam tirés d'une recette du téléphone (js/phonesong.js) : style, tempo, tonalité, sons des
   * musiciens et une grille par partie (la 1re scène de chaque sorte ; la Fin n'est pas une partie de la jam).
   */
  function jamFromRecipe(r, title) {
    const P = SS.phoneSong;
    const key = { tonic: SS.TONIC_NAMES[r.mode][r.tonic], mode: r.mode };
    const meter = P.meterOf(r);
    const sp = P.spec(r);
    const parts = [];
    SS.jam.PARTS.forEach(({ id }) => {
      const sc = r.scenes.find((x) => P.baseOf(x) === id);
      const sec = sc && sp.sections[sc];
      if (!sec) return;
      const bars = P.barsOf(sc, r);
      const spans = SS.bandSong.spansOf(sec, key, bars);
      // la jam joue en 4/4 : les accords gardent leur place dans la mesure, ramenée à 16 pas
      const spb = P.spbOf(r);
      const grid = chordBars(spans, bars, spb).map((bar) => bar.map((x) => ({ at: Math.min(12, Math.round((x.at * 16) / spb / 4) * 4), chord: x.chord })));
      if (grid.every((b) => b.length)) parts.push({ id, grid });
    });
    const picks = {};
    ['drums', 'bass', 'pad', 'keys', 'guitar', 'keys2'].forEach((mu) => {
      const m = mu === 'keys2' && r.mus.arp && r.mus.arp.on ? { on: true } : r.mus[mu]; // l'Arpège de la jam
      if (m) picks[mu] = { on: !!m.on, pick: m.pick || 0 };
    });
    return { title: String(title || ''), style: r.style, tempo: r.tempo, key, meter, picks, parts, layers: null };
  }

  /**
   * Accords d'une boucle du Looper, mesure par mesure, lus dans ses notes : les couches d'accords (Pads, Guitare),
   * sinon le Clavier et la Basse. Une mesure sans note garde l'accord d'avant.
   */
  function gridOfLoop(p, sc, key) {
    const J = SS.jam;
    const spb = SS.stepsPerBar(p);
    const of = (srcs) => sc.looper.layers.filter((l) => srcs.includes(l.src)).flatMap((l) => l.tracks).flatMap((id) => ((sc.data || {})[id] || {}).events || []);
    const chordal = of(['pad', 'guitar']);
    const events = chordal.length ? chordal : of(['keys', 'bass']);
    let last = { rootPc: SS.harmony.scale(key)[0].pc, type: key.mode === 'minor' ? 'min' : 'maj' };
    last.bassPc = last.rootPc;
    return Array.from({ length: barsOf(p, sc) }, (_, b) => {
      const notes = [...new Set(events.filter((e) => e.step >= b * spb && e.step < (b + 1) * spb).flatMap((e) => e.notes))].sort((x, y) => x - y);
      const c = notes.length ? J.detect(notes, { key, oneFinger: true }) : null;
      if (c) last = c;
      return [{ at: 0, chord: { ...last } }];
    });
  }

  /** Réglages de la Session jam d'une chanson du Looper : ses boucles A à D deviennent les parties, ses couches jouent. */
  /** Une piste plus courte que la boucle (roue de la Rhythm Wheel) : ses pas répétés sur toute la boucle. */
  function looped(t, d, n) {
    return t && t.type === 'drum' && t.length && t.length < n && d.steps ? SS.wheel.unroll({ ...d, length: t.length }, n) : d;
  }
  function jamFromLooper(data) {
    const { p } = open(data);
    const loops = p.scenes.filter((sc) => sc.looper && sc.looper.layers.length).slice(0, MAX);
    if (!loops.length) return null;
    const k = SS.sceneKey(p, loops[0]);
    const key = { tonic: k ? k.tonic : 'A', mode: !k || /minor|aeolian|dorian|phrygian|harmonic|melodic/.test(k.mode) ? 'minor' : 'major' };
    const tempo = loops[0].tempo || p.tempo;
    const srcs = new Set(loops.flatMap((sc) => sc.looper.layers.map((l) => l.src)));
    const picks = {};
    ['drums', 'bass', 'pad', 'keys', 'guitar'].forEach((mu) => srcs.has(mu) && (picks[mu] = { on: false }));
    const ids = new Set(loops.flatMap((sc) => sc.looper.layers.flatMap((l) => l.tracks)));
    const tracks = p.tracks.filter((t) => ids.has(t.id));
    const parts = loops.map((sc, i) => ({
      id: SS.jam.PARTS[i].id,
      grid: gridOfLoop(p, sc, key),
      len: barsOf(p, sc) * SS.stepsPerBar(p),
      spb: SS.stepsPerBar(p),
      data: Object.fromEntries(sc.looper.layers.flatMap((l) => l.tracks).map((id) => [id, looped(tracks.find((t) => t.id === id), copy((sc.data || {})[id] || {}), barsOf(p, sc) * SS.stepsPerBar(p))])),
    }));
    return { title: p.title, style: null, tempo, key, meter: p.timeSig.join('/'), picks, parts, layers: tracks };
  }

  /** La mesure n° bar (depuis 0) d'une couche de `len` pas, répétée : { steps } (16 cases) ou { events }. */
  /** Le rythme de la Rhythm Wheel (projet rangé, js/phonewheel.js) en boucle A du Looper : une couche Batterie par aiguille. */
  function looperFromWheel(data) {
    const p = SS.normalizeProject(copy(data));
    const sc = SS.wheel.sceneOf(p);
    if (!sc) return null;
    SS.commitScene(p);
    delete sc.wheel;
    sc.name = 'Rythme';
    const layers = [];
    p.tracks.forEach((t) => layers.push({ name: SS.looper.layerName(layers, 'drums'), src: 'drums', tracks: [t.id] }));
    sc.looper = { layers, set: 'Looper', named: true };
    p.id = SS.uid();
    p.title = `${p.title} · Looper`.slice(0, 80);
    p.playMode = 'scene';
    return p;
  }
  /** Le rythme de la Rhythm Wheel en jam : ses pistes jouent dans toutes les parties (`every`), la Batterie du groupe se tait. */
  function jamFromWheel(data) {
    const p = SS.normalizeProject(copy(data));
    const sc = SS.wheel.sceneOf(p);
    if (!sc) return null;
    SS.commitScene(p);
    const len = 16 * sc.bars;
    const every = { len, data: Object.fromEntries(p.tracks.map((t) => [t.id, SS.wheel.unroll(t, len)])) };
    return { title: p.title, label: 'Mon rythme', style: null, tempo: p.tempo, key: null, meter: '4/4', picks: { drums: { on: false } }, parts: [], every, layers: copy(p.tracks) };
  }
  function slice(d, len, bar, drum, spb = 16) {
    // une mesure de la jam (16 pas) = une mesure de la boucle (spb pas) : en 3/4, le 4e temps reste vide
    const at = (((bar * spb) % len) + len) % len;
    const n = Math.min(spb, 16);
    if (drum) {
      const steps = Array.from({ length: 16 }, (_, i) => (i < n && (d.steps || [])[(at + i) % len]) || 0);
      const shf = {};
      if (d.shf) steps.forEach((v, i) => v && d.shf[(at + i) % len] && (shf[i] = d.shf[(at + i) % len]));
      return { steps, ...(Object.keys(shf).length ? { shf } : {}) };
    }
    return { events: (d.events || []).filter((e) => e.step >= at && e.step < at + n).map((e) => ({ ...e, notes: [...e.notes], step: e.step - at })) };
  }

  return { SRC_OF, scenesOf, looperProject, looperFromWheel, jamFromWheel, jamFromRecipe, jamFromLooper, chordBars, slice };
})();
