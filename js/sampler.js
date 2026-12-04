/*
 * Échantillonneur, mode Boucle : une piste qui joue un son enregistré (boucle de batterie, extrait, guitare…) calé
 * sur le tempo de la chanson, comme un Clip de la MPC.
 *
 * La piste est une piste instrument de la famille « sampler » (track.instrument = 'boucle'). Ses réglages :
 *   track.sampler = {
 *     src:  { lib: 'depart', id } (sons de départ, js/depart.js, samples/depart/) | { lib: 'user', key, name }
 *           (son importé, rangé dans le navigateur : IndexedDB « stepseq-sounds », js/usersamples.js ; le projet ne
 *           garde que sa clé et son nom, jamais le son),
 *     bars: nombre de mesures de la boucle (deviné à l'import, retouchable),
 *     warp: 'stretch' (Étirer : suit le tempo sans changer de hauteur) | 'platine' (vitesse et hauteur suivent le
 *           tempo, comme un vinyle) | 'off' (Sans : vitesse d'origine, la boucle repart à chaque tour),
 *     rev:  à l'envers, norm : normalisé, dj : filtre DJ (-1 passe-bas … 0 ouvert … 1 passe-haut),
 *   }
 * La boucle repart au début de chaque bloc de l'arrangement (lecture Chanson) ou de la scène (lecture Scène) ;
 * dans une scène, Muet (par scène) la fait taire comme toute piste.
 *
 * Étirer : la boucle est coupée en tranches d'un pas de la grille ; chaque tranche repart sur son pas (comme une
 * boucle découpée sur une MPC ou un fichier REX). Plus lent que l'original : la fin de la tranche est reprise pour
 * combler le pas. Au tempo d'origine, la boucle est jouée d'un seul tenant.
 *
 * Mes sons : sons de départ (SS.DEPART) et sons importés (liste dans localStorage « stepseq-mes-sons » : clé, nom,
 * durée ; les octets restent dans IndexedDB).
 *
 * Fonctions pures testées sous Node (tests/sampler.test.js) : settings, clean, guessBars, beatsOfMeter, srcBpm,
 * loopSteps, slicePlan, library, findSound.
 */
window.SS = window.SS || {};
SS.isSampler = (t) => !!t && t.type === 'instrument' && t.family === 'sampler';

SS.sampler = (() => {
  const BASE = 'samples/depart/';
  const WARPS = [
    { id: 'stretch', label: 'Étirer' },
    { id: 'platine', label: 'Platine' },
    { id: 'off', label: 'Sans' },
  ];
  const MAX_BARS = 32;
  const FADE = 0.004; // fondu des tranches (s)
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const LIB_KEY = 'stepseq-mes-sons';

  /* ================================================================== */
  /* Sons : départ et importés                                           */
  /* ================================================================== */
  const departList = () => (SS.DEPART && SS.DEPART.sons) || [];
  /** Temps par mesure d'après la mesure du son (« 6/8 » : 2 temps pointés). */
  function beatsOfMeter(m) {
    const r = /^(\d+)\/(\d+)$/.exec(m || '');
    if (!r) return 4;
    const n = +r[1], d = +r[2];
    return d === 8 && n % 3 === 0 ? n / 3 : n;
  }
  /** Liste des sons importés (sans les octets). */
  let userMemo = { raw: null, list: [] }; // relue à chaque pas de lecture : on ne refait pas le JSON si rien n'a changé
  function userList() {
    try {
      const raw = (typeof localStorage !== 'undefined' && localStorage.getItem(LIB_KEY)) || '[]';
      if (raw === userMemo.raw) return userMemo.list;
      const a = JSON.parse(raw);
      userMemo = { raw, list: Array.isArray(a) ? a.filter((x) => x && typeof x.key === 'string') : [] };
      return userMemo.list;
    } catch (e) {
      return [];
    }
  }
  function saveUserList(list) {
    try {
      localStorage.setItem(LIB_KEY, JSON.stringify(list.slice(0, 500)));
    } catch (e) {
      /* stockage plein : le son reste utilisable par sa piste */
    }
  }
  /** Retire un son de la liste « Mes sons » (les pistes qui l'utilisent le gardent). */
  function forget(key) {
    saveUserList(userList().filter((x) => x.key !== key));
  }
  /**
   * Bibliothèque « Mes sons » : [{ id, nom, sons: [{ src, nom, meta, duree, bars, bpm, boucle }] }], sons importés
   * d'abord, puis les sons de départ par famille. q : filtre sur le nom, la famille, la tonalité.
   */
  function library(q = '', users = userList()) {
    const s = String(q || '').trim().toLowerCase();
    const hit = (txt) => !s || txt.toLowerCase().includes(s);
    const groups = [];
    const mine = users
      .filter((u) => hit(`${u.name} mes sons importé`))
      .map((u) => ({ src: { lib: 'user', key: u.key, name: u.name }, nom: u.name.replace(/\.[a-z0-9]{2,5}$/i, ''), meta: u.dur ? `${u.dur.toFixed(1).replace('.', ',')} s` : '', duree: u.dur || 0, boucle: true }));
    if (mine.length) groups.push({ id: 'mes-sons', nom: 'Importés', sons: mine });
    const fams = (SS.DEPART && SS.DEPART.familles) || [];
    fams.forEach((f) => {
      const sons = departList()
        .filter((x) => x.famille === f.id && hit(`${x.nom} ${f.nom} ${x.tonalite || ''} ${x.id}`))
        .map((x) => ({
          src: { lib: 'depart', id: x.id },
          nom: x.nom,
          meta: x.bpm ? `${x.bpm} · ${x.mesures} mes.` : 'coup',
          duree: x.duree,
          bars: x.mesures || null,
          bpm: x.bpm || null,
          boucle: !!x.bpm,
          tonalite: x.tonalite || null,
        }));
      if (sons.length) groups.push({ id: f.id, nom: f.nom, sons });
    });
    return groups;
  }
  /** Fiche d'un son : { nom, duree, bpm?, bars?, beats, boucle } (null : son introuvable). */
  function findSound(src, users = userList()) {
    if (!src) return null;
    if (src.lib === 'depart') {
      const x = departList().find((s) => s.id === src.id);
      return x ? { nom: x.nom, duree: x.duree, bpm: x.bpm || null, bars: x.mesures || null, beats: beatsOfMeter(x.mesure), boucle: !!x.bpm, fichier: x.fichier, credit: x.credit || null } : null;
    }
    if (src.lib === 'user') {
      const u = users.find((x) => x.key === src.key);
      return { nom: (src.name || (u && u.name) || 'Son importé').replace(/\.[a-z0-9]{2,5}$/i, ''), duree: (u && u.dur) || 0, bpm: null, bars: null, beats: 4, boucle: true };
    }
    return null;
  }

  /* ================================================================== */
  /* Réglages                                                            */
  /* ================================================================== */
  /** Source propre (ou null). */
  function cleanSrc(s) {
    if (!s || typeof s !== 'object') return null;
    if (s.lib === 'depart' && typeof s.id === 'string' && /^[a-z0-9_]{1,40}$/.test(s.id)) return { lib: 'depart', id: s.id };
    if (s.lib === 'user' && typeof s.key === 'string' && /^[0-9a-f]{8,64}$/.test(s.key)) return { lib: 'user', key: s.key, name: String(s.name || 'Son importé').slice(0, 80) };
    return null;
  }
  /** Réglages enregistrés (relecture d'un projet) : seulement les clés connues, bornées. */
  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const o = { src: cleanSrc(r.src) };
    if (Number.isInteger(r.bars) && r.bars >= 1) o.bars = Math.min(MAX_BARS, r.bars);
    o.warp = WARPS.some((w) => w.id === r.warp) ? r.warp : 'stretch';
    if (r.rev === true) o.rev = true;
    if (r.norm === true) o.norm = true;
    if (Number.isFinite(r.dj) && Math.abs(r.dj) >= 0.005) o.dj = Math.round(clamp(r.dj, -1, 1) * 1000) / 1000;
    if (Number.isFinite(r.dur) && r.dur > 0) o.dur = Math.round(r.dur * 1000) / 1000; // durée du son importé (pour deviner les mesures)
    return o;
  }
  /**
   * Nombre de mesures deviné d'après la durée : celui qui donne un tempo le plus proche de `near` (110 BPM par
   * défaut, ou le tempo de la chanson), parmi 1, 2, 4, 8, 16 mesures.
   */
  function guessBars(dur, beats = 4, near = 110) {
    if (!(dur > 0)) return 1;
    let best = 1, bestD = Infinity;
    [1, 2, 4, 8, 16].forEach((b) => {
      const bpm = (b * beats * 60) / dur;
      if (bpm < 50 || bpm > 200) return;
      const d = Math.abs(Math.log2(bpm / near));
      if (d < bestD) (best = b), (bestD = d);
    });
    return best;
  }
  /** Tempo d'origine d'une boucle de `bars` mesures qui dure `dur` secondes. */
  const srcBpm = (dur, bars, beats = 4) => (dur > 0 ? Math.round(((bars * beats * 60) / dur) * 10) / 10 : null);
  /** Réglages complets de la piste (valeurs par défaut comprises). */
  function settings(track) {
    const S = clean(track && track.sampler);
    const info = findSound(S.src);
    const d = (info && info.duree) || S.dur;
    if (!S.bars) S.bars = info && info.bars ? info.bars : d ? guessBars(d, (info && info.beats) || 4) : 1;
    if (track && track.sampler && !track.sampler.warp && info && !info.boucle) S.warp = 'off'; // un coup : vitesse d'origine
    S.info = info;
    return S;
  }
  /** Pas de la grille occupés par une boucle de `bars` mesures. */
  const loopSteps = (project, bars) => Math.max(1, bars * SS.stepsPerBar(project));

  /**
   * Étirer : ce que joue le pas `pos` de la boucle (pure). srcStep : secondes du son par pas ; sd : durée d'un pas à la
   * lecture. Renvoie des morceaux [{ at (s depuis le pas), off (s dans le son), len (s) }] : la tranche, puis, si le
   * pas est plus long que la tranche, des reprises de sa seconde moitié.
   */
  function slicePlan(pos, srcStep, sd) {
    const off = pos * srcStep;
    if (srcStep >= sd) return [{ at: 0, off, len: sd }];
    const parts = [{ at: 0, off, len: srcStep }];
    const tl = srcStep / 2;
    let at = srcStep;
    while (at < sd - 0.001 && parts.length < 16) {
      const len = Math.min(tl, sd - at);
      parts.push({ at, off: off + srcStep - tl, len });
      at += len;
    }
    return parts;
  }

  /* ================================================================== */
  /* Moteur                                                              */
  /* ================================================================== */
  const banks = new WeakMap(); // ctx -> { raw: Map, loading: Map, made: Map }
  const bank = (ctx) => {
    let b = banks.get(ctx);
    if (!b) banks.set(ctx, (b = { raw: new Map(), loading: new Map(), made: new Map() }));
    return b;
  };
  const srcKey = (src) => (src.lib === 'depart' ? 'd:' + src.id : 'u:' + src.key);
  async function fetchBytes(src) {
    if (src.lib === 'depart') {
      const x = departList().find((s) => s.id === src.id);
      if (!x) return null;
      const r = await fetch(BASE + x.fichier);
      if (!r.ok) throw new Error('son introuvable : ' + x.fichier);
      return r.arrayBuffer();
    }
    return SS.userSamples.get(src.key);
  }
  /** Charge (une fois) le son brut ; null si introuvable. */
  function loadRaw(ctx, src) {
    const b = bank(ctx);
    const k = srcKey(src);
    if (b.raw.has(k)) return Promise.resolve(b.raw.get(k));
    if (!b.loading.has(k))
      b.loading.set(
        k,
        (async () => {
          try {
            const ab = await fetchBytes(src);
            const buf = ab ? await ctx.decodeAudioData(ab.slice(0)) : null;
            b.raw.set(k, buf);
            return buf;
          } catch (e) {
            console.warn(e);
            b.raw.set(k, null);
            return null;
          } finally {
            b.loading.delete(k);
          }
        })()
      );
    return b.loading.get(k);
  }
  /** Son prêt à jouer (à l'envers, normalisé) ; null tant qu'il n'est pas chargé. */
  function bufferFor(ctx, S) {
    if (!S.src) return null;
    const b = bank(ctx);
    const k = srcKey(S.src);
    const raw = b.raw.get(k);
    if (!raw) {
      if (raw === undefined) loadRaw(ctx, S.src);
      return null;
    }
    if (!S.rev && !S.norm) return raw;
    const mk = `${k}|${S.rev ? 'r' : ''}${S.norm ? 'n' : ''}`;
    if (b.made.has(mk)) return b.made.get(mk);
    const out = ctx.createBuffer(raw.numberOfChannels, raw.length, raw.sampleRate);
    let peak = 0;
    for (let c = 0; c < raw.numberOfChannels; c++) {
      const d = raw.getChannelData(c);
      for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    }
    const g = S.norm && peak > 0 ? 0.89 / peak : 1;
    for (let c = 0; c < raw.numberOfChannels; c++) {
      const d = raw.getChannelData(c);
      const o = out.getChannelData(c);
      const n = d.length;
      for (let i = 0; i < n; i++) o[i] = d[S.rev ? n - 1 - i : i] * g;
    }
    b.made.set(mk, out);
    return out;
  }
  /** Préchargement (js/audio.js prepareTrack). */
  async function prepare(ctx, track) {
    const S = settings(track);
    if (!S.src) return;
    await loadRaw(ctx, S.src);
    bufferFor(ctx, S);
  }

  // sortie de chaque piste : gain -> (filtre DJ, seulement s'il est réglé) -> tranche de la piste
  const outs = new Map(); // trackId -> { ctx, dest, g, lp, hp, dj }
  function outFor(ctx, track, dest, dj) {
    let o = outs.get(track.id);
    if (o && (o.ctx !== ctx || o.dest !== dest)) {
      o.g.disconnect();
      o = null;
    }
    if (!o) {
      o = { ctx, dest, g: ctx.createGain(), lp: null, hp: null, dj: null };
      outs.set(track.id, o);
    }
    const v = dj || 0;
    if (o.dj !== (v ? 'on' : 'off')) {
      o.g.disconnect();
      if (o.lp) o.lp.disconnect(), o.hp.disconnect();
      if (v) {
        if (!o.lp) {
          o.lp = ctx.createBiquadFilter();
          o.hp = ctx.createBiquadFilter();
          o.lp.type = 'lowpass';
          o.hp.type = 'highpass';
          o.lp.Q.value = o.hp.Q.value = 0.9;
        }
        o.g.connect(o.lp).connect(o.hp).connect(dest);
      } else {
        o.g.connect(dest);
        o.lp = o.hp = null; // un module éteint est débranché, pas seulement mis à zéro
      }
      o.dj = v ? 'on' : 'off';
    }
    if (v) {
      const f = SS.autoFilterHz(v);
      const t = ctx.currentTime;
      o.lp.frequency.setTargetAtTime(Math.min(ctx.sampleRate / 2 - 100, f.lp), t, 0.02);
      o.hp.frequency.setTargetAtTime(f.hp, t, 0.02);
    }
    return o.g;
  }

  const lives = new Map(); // trackId -> { src, g, key, loopStart } : boucle jouée d'un seul tenant
  const slices = new Map(); // trackId -> [{ src, end }] : tranches programmées (pour tout couper à l'arrêt)
  function stopLive(id, at) {
    const lv = lives.get(id);
    if (!lv) return;
    lives.delete(id);
    try {
      const t = Math.max(at, lv.g.context.currentTime);
      lv.g.gain.cancelScheduledValues(t);
      lv.g.gain.setTargetAtTime(0, t, 0.005);
      lv.src.stop(t + 0.05);
    } catch (e) {
      /* déjà arrêtée */
    }
  }
  function playPart(ctx, buf, out, t, off, len, id, fadeIn) {
    if (off >= buf.duration || len <= 0) return;
    const now = ctx.currentTime;
    if (t + len <= now) return;
    if (t < now) {
      off += now - t;
      len -= now - t;
      t = now;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const end = t + len + FADE;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + (fadeIn ? 0.0015 : 0.0005)); // attaque de la tranche gardée ; la précédente s'efface en FADE
    g.gain.setValueAtTime(1, t + len);
    g.gain.linearRampToValueAtTime(0, end);
    src.connect(g).connect(out);
    src.start(t, off, len + FADE);
    src.onended = () => g.disconnect();
    let l = slices.get(id);
    if (!l) slices.set(id, (l = []));
    const keep = l.filter((x) => x.end > now);
    keep.push({ src, end });
    slices.set(id, keep);
  }

  /**
   * Programme ce qui tombe dans un pas (js/audio.js scheduleStep). pos : pas depuis le début du bloc (Chanson) ou de
   * la lecture (Scène) ; time : heure du pas sur la grille (sans swing) ; sd : durée d'un pas ; dest : tranche.
   */
  function step({ ctx, project, track, pos, time, sd, dest }) {
    const S = settings(track);
    const buf = bufferFor(ctx, S);
    if (!buf) return;
    const L = loopSteps(project, S.bars);
    const p = ((pos % L) + L) % L;
    const out = outFor(ctx, track, dest, S.dj);
    const srcStep = buf.duration / L;
    let mode = S.warp;
    if (mode === 'stretch' && Math.abs(srcStep / sd - 1) < 0.003) mode = 'platine'; // tempo d'origine : d'un seul tenant
    if (mode === 'stretch') {
      stopLive(track.id, time);
      slicePlan(p, srcStep, sd).forEach((x, i) => playPart(ctx, buf, out, time + x.at, x.off, x.len, track.id, i > 0 || p > 0));
      return;
    }
    const rate = mode === 'platine' ? srcStep / sd : 1;
    const loopStart = time - p * sd;
    const key = `${srcKey(S.src)}|${S.rev}|${S.norm}|${mode}|${rate.toFixed(4)}|${S.bars}`;
    const lv = lives.get(track.id);
    if (lv && lv.key === key && Math.abs(lv.loopStart - loopStart) < sd / 2) return;
    if (lv) stopLive(track.id, time);
    const off = p * sd * rate;
    if (off >= buf.duration - 0.005) return; // Sans : le son est fini avant la fin de la boucle
    const now = ctx.currentTime;
    const t = Math.max(time, now);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    const end = loopStart + L * sd;
    g.gain.setValueAtTime(p > 0 ? 0 : 1, t);
    if (p > 0) g.gain.linearRampToValueAtTime(1, t + FADE);
    g.gain.setValueAtTime(1, Math.max(t, end - FADE));
    g.gain.linearRampToValueAtTime(0, Math.max(t + FADE, end));
    src.connect(g).connect(out);
    src.start(t, off + (t - time) * rate);
    src.stop(Math.max(t + FADE, end) + 0.01);
    src.onended = () => g.disconnect();
    lives.set(track.id, { src, g, key, loopStart });
  }
  /** Arrêt de la lecture : tout se tait. */
  function stopAll() {
    [...lives.keys()].forEach((id) => stopLive(id, 0));
    slices.forEach((l) => l.forEach((x) => {
      try {
        x.src.stop();
      } catch (e) {
        /* déjà finie */
      }
    }));
    slices.clear();
  }
  /** Piste retirée : sa sortie est débranchée. */
  function remove(id) {
    stopLive(id, 0);
    (slices.get(id) || []).forEach((x) => {
      try {
        x.src.stop();
      } catch (e) {
        /* déjà finie */
      }
    });
    slices.delete(id);
    const o = outs.get(id);
    if (o) {
      o.g.disconnect();
      if (o.lp) o.lp.disconnect(), o.hp.disconnect();
      outs.delete(id);
    }
  }
  /** Bouton Écouter de la piste : le début de la boucle, tel quel. */
  function note(ctx, track, time, dur, out) {
    const S = settings(track);
    const buf = bufferFor(ctx, S);
    if (!buf) return prepare(ctx, track);
    playPart(ctx, buf, out, time, 0, Math.min(buf.duration, Math.max(dur, 2)), track.id, false);
  }

  /* ---------- écoute dans « Mes sons » (hors lecture, droit à la sortie) ---------- */
  let audition = null;
  async function listen(src, { onEnd } = {}) {
    stopListen();
    const ctx = SS.audio.ensureCtx();
    const buf = await loadRaw(ctx, src);
    if (!buf) return false;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 0.8;
    s.connect(g).connect(ctx.destination);
    s.start();
    const me = { s, g };
    audition = me;
    s.onended = () => {
      g.disconnect();
      if (audition === me) audition = null;
      onEnd && onEnd();
    };
    return true;
  }
  function stopListen() {
    if (!audition) return;
    try {
      audition.s.stop();
    } catch (e) {
      /* finie */
    }
    audition = null;
  }

  /* ---------- import ---------- */
  const AUDIO_RX = /\.(wav|wave|mp3|m4a|aac|ogg|oga|opus|flac|aif|aiff|webm)$/i;
  const isAudioFile = (f) => !!f && (AUDIO_RX.test(f.name || '') || /^audio\//.test(f.type || ''));
  /** Importe un fichier audio dans « Mes sons » (rangé dans le navigateur) : { src, dur }. */
  async function importFile(file) {
    const ab = await file.arrayBuffer();
    const ctx = SS.audio.ensureCtx();
    const buf = await ctx.decodeAudioData(ab.slice(0));
    const key = await SS.userSamples.put(ab);
    bank(ctx).raw.set('u:' + key, buf);
    const dur = Math.round(buf.duration * 1000) / 1000;
    const name = String(file.name || 'Son importé').slice(0, 80);
    saveUserList([{ key, name, dur, date: Date.now() }, ...userList().filter((x) => x.key !== key)]);
    return { src: { lib: 'user', key, name }, dur };
  }
  /** Nouveaux réglages d'une piste pour un son choisi (mesures devinées, Étirer ou Sans pour un coup). */
  function settingsFor(src, { dur = 0, tempo = 110 } = {}) {
    const info = findSound(src);
    const d = (info && info.duree) || dur;
    const bars = info && info.bars ? info.bars : guessBars(d, (info && info.beats) || 4, tempo);
    const o = { src: cleanSrc(src), bars, warp: info && !info.boucle ? 'off' : 'stretch' };
    if (src.lib === 'user' && d) o.dur = Math.round(d * 1000) / 1000;
    return o;
  }
  /** Forme d'onde réduite (pics par colonne) d'un son chargé, pour l'affichage : Float32Array(n) ou null. */
  const peakCache = new WeakMap(); // AudioBuffer -> Map(n -> pics)
  function peaks(ctx, S, n) {
    const buf = bufferFor(ctx, S);
    if (!buf) return null;
    let pc = peakCache.get(buf);
    if (!pc) peakCache.set(buf, (pc = new Map()));
    if (pc.has(n)) return pc.get(n);
    const out = new Float32Array(n);
    const chs = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const per = buf.length / n;
    for (let i = 0; i < n; i++) {
      let m = 0;
      const a = Math.floor(i * per), b = Math.min(buf.length, Math.floor((i + 1) * per));
      for (let j = a; j < b; j += 4) for (const d of chs) m = Math.max(m, Math.abs(d[j]));
      out[i] = m;
    }
    pc.set(n, out);
    return out;
  }
  const duration = (ctx, S) => {
    const b = bufferFor(ctx, S);
    return b ? b.duration : null;
  };

  return { BASE, WARPS, MAX_BARS, beatsOfMeter, userList, forget, library, findSound, clean, cleanSrc, guessBars, srcBpm, settings, settingsFor, loopSteps, slicePlan, prepare, loadRaw, bufferFor, step, stopAll, remove, note, listen, stopListen, isAudioFile, importFile, peaks, duration };
})();
