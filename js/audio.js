/*
 * Moteur audio : chargement des échantillons, voix (samples, soundfonts, synthés)
 * et séquenceur à anticipation (lookahead scheduler).
 * Sections de ce fichier et leurs lignes : node tools/sommaire.js js/audio.js [mot].
 *
 * SS.audio est le moteur de la page. SS.newAudioEngine(true) en crée un second, « direct » : sa propre sortie, au
 * tampon le plus court et à la fréquence de la carte son, sans mastering, pour une piste jouée au doigt pendant qu'un
 * groupe tourne dans SS.audio (Soliste de la Session jam, js/jampanel.js). Il ne sert qu'à liveNoteOn / liveNoteOff,
 * avec les sons échantillonnés et le synthé intégré (ni Juno, ni Ambient, ni Échantillonneur : un seul moteur chacun).
 */
window.SS = window.SS || {};

/** @param {boolean} direct moteur de jeu direct (voir l'en-tête) */
function ssAudioEngine(direct = false) {
  let ctx = null;
  let output = null; // dernier nœud avant la sortie : baisse du groupe derrière le Soliste (setOutTrim)
  let outTrim = 1;
  let resting = false; // moteur mis en veille par rest(), jusqu'au prochain ensureCtx
  let master = null;
  let masterStrip = null;
  let masterFader = null;
  let masterMeter = null;
  let masterProc = null; // nœud de mastering (AudioWorklet)
  let masterEffects = null;
  let loudness = null; // dernières mesures du mastering : { m, s, i, tp, gr, secs }
  let lastMasterProject = null;
  let returns = null; // bus d'effets partagés : { plate, hall, echo }
  let pendingMaster = null;
  let light = false; // mode allégé (js/audiowatch.js) : effets, tranches et mastering contournés, réglages intacts
  const buses = new Map(); // trackId -> GainNode
  const jsonCache = new Map();
  const bufferCache = new Map();
  const sfCache = new Map();
  let onError = (msg) => console.error(msg);
  let masterReady = null; // chargement du module de mastering (attendu avant la première lecture)
  /** @type {(on: boolean) => void} */
  let onLoading = () => {}; // signale l'attente des sons avant la lecture (bouton Lecture)

  /*
   * Latence du moteur : « interactive » (≈ 10 ms, réactif au clavier et au MIDI, mais la moindre pointe de calcul
   * fait sauter le son) ou « playback » (mémoire tampon de plusieurs dizaines de ms : beaucoup moins de
   * décrochages, un peu de délai au jeu en direct). Choisie dans la fenêtre Système, appliquée au chargement.
   */
  const LATENCY_KEY = 'ss.latency';
  const LATENCIES = ['interactive', 'playback'];
  const SAFE_LATENCY = 0.1; // secondes de tampon en « Lecture sûre »
  function latencyPref() {
    try {
      const v = localStorage.getItem(LATENCY_KEY);
      return LATENCIES.includes(v) ? v : 'interactive';
    } catch (e) {
      return 'interactive';
    }
  }
  let ctxLatency = null; // latence demandée à la création du contexte actuel
  // Page qui fait jouer tout un groupe en direct (Session jam, jam.html) : sur appareil tactile, sans choix enregistré,
  // un tampon plus long que « interactive » (10 ms, qui décroche sur un téléphone) : 'playback' ou des secondes.
  /** @type {string|number|null} */
  let touchLatency = null;
  function wantedLatency() {
    let stored = null;
    try {
      stored = localStorage.getItem(LATENCY_KEY);
    } catch (e) {
      stored = null;
    }
    return !LATENCIES.includes(stored) && touchLatency && isTouch() ? touchLatency : latencyPref();
  }

  /*
   * Échantillonnage de la lecture (fenêtre Options › Son), appliqué à la création du moteur, donc au chargement.
   * « auto » : la fréquence de la carte son sur ordinateur ; 24 kHz sur téléphone ou tablette (moitié moins de calcul
   * qu'à 48 kHz, aigus gardés jusqu'à 12 kHz). Le reste du moteur lit ctx.sampleRate.
   */
  const RATE_KEY = 'ss.playRate';
  const RATES = [22050, 24000, 32000, 44100, 48000];
  const TOUCH_RATE = 24000;
  function ratePref() {
    try {
      const v = +localStorage.getItem(RATE_KEY);
      return RATES.includes(v) ? v : 'auto';
    } catch (e) {
      return 'auto';
    }
  }
  // Page téléphone (js/phone.js) : le moteur ne sert qu'au jeu en direct (l'écoute a son propre lecteur), il garde la
  // fréquence de la carte son : sans rééchantillonnage, Android peut lui donner sa sortie à faible latence.
  let touchRate = TOUCH_RATE;
  /** Fréquence choisie par « auto » : 24 kHz sur un appareil tactile (téléphone, tablette), sinon null (carte son). */
  function isTouch() {
    try {
      return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    } catch (e) {
      return false;
    }
  }
  const autoRate = () => (isTouch() ? touchRate : null);
  const wantedRate = () => (ratePref() === 'auto' ? autoRate() : ratePref());
  let ctxRate; // fréquence demandée à la création du contexte actuel (null : celle de la carte son)

  /*
   * Moteur direct : son niveau et son plafond. Il ne passe pas par le mastering du groupe (10 ms d'anticipation) et
   * l'appareil additionne les deux sorties : à elles deux, elles doivent rester sous la saturation. L'écrêteur doux
   * (sans suréchantillonnage : aucun retard) est droit jusqu'à DIRECT_KNEE, puis s'arrondit jusqu'à DIRECT_CEIL.
   */
  const DIRECT_GAIN = 1.9;
  const DIRECT_KNEE = 0.36;
  const DIRECT_CEIL = 0.45;
  function directLimiter() {
    const g = ctx.createGain();
    g.gain.value = DIRECT_GAIN;
    const ws = ctx.createWaveShaper();
    const n = 4097;
    const soft = DIRECT_CEIL - DIRECT_KNEE;
    ws.curve = Float32Array.from({ length: n }, (_, i) => {
      const x = (i / (n - 1)) * 2 - 1;
      const a = Math.abs(x);
      return Math.sign(x) * (a <= DIRECT_KNEE ? a : DIRECT_KNEE + soft * Math.tanh((a - DIRECT_KNEE) / soft));
    });
    g.connect(ws).connect(output);
    return g;
  }
  /** Niveau de toute la sortie, après le mastering (1 : inchangé). */
  function setOutTrim(v) {
    outTrim = v;
    if (ctx) output.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
  }
  /** Met le moteur en veille (fenêtre fermée) ; ensureCtx le réveille. */
  function rest() {
    resting = true;
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }

  function ensureCtx() {
    resting = false;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctxLatency = direct ? 'interactive' : wantedLatency();
      ctxRate = direct ? null : wantedRate();
      const sr = ctxRate ? { sampleRate: ctxRate } : {};
      // « Lecture sûre » : 0,1 s de tampon demandé en chiffres. Le mot « playback » ne donne que 1024 images
      // (21 ms) sur Android et Linux, trop peu pour absorber les pointes de calcul (rapport du 2026-11-22).
      // Si le navigateur refuse une demande, on retire d'abord la fréquence, puis la latence.
      /** @type {any[]} */
      const tries = [
        { latencyHint: ctxLatency === 'playback' ? SAFE_LATENCY : ctxLatency, ...sr },
        { latencyHint: ctxLatency, ...sr },
        { latencyHint: ctxLatency },
        undefined,
      ];
      for (const opt of tries) {
        try {
          ctx = opt ? new AC(opt) : new AC();
          if (!(opt && opt.sampleRate)) ctxRate = null; // fréquence refusée : celle de la carte son
          break;
        } catch (e) {
          /* demande suivante */
        }
      }
      // Master : somme -> tranche de console (EQ, comp, limiteur) -> fader -> vumètre -> sortie
      master = ctx.createGain();
      masterStrip = makeStrip();
      masterFader = ctx.createGain();
      masterFader.gain.value = 0.8;
      masterMeter = makeMeter();
      masterInMeter = makeMeter(); // somme des pistes et retours, avant tout traitement du Master
      master.connect(masterInMeter.node);
      master.connect(masterStrip.entry);
      masterStrip.out.connect(masterFader);
      output = ctx.createGain();
      output.gain.value = outTrim;
      output.connect(ctx.destination);
      masterFader.connect(direct ? directLimiter() : output);
      masterFader.connect(masterMeter.node);
      // mastering (js/master-dsp.js) : inséré après le fader dès que le module audio est chargé
      if (SS.mastering && !direct)
        masterReady = SS.mastering.load(ctx).then(() => {
          // seules la sortie et le vumètre passent après le mastering (les points d'écoute de l'Auto Mix restent branchés)
          masterFader.disconnect(output);
          masterFader.disconnect(masterMeter.node);
          insertMastering();
        }).catch(() => {});
      if (pendingMaster) applyMaster(pendingMaster);
      measureStripLatency(); // quelques ms : les tranches sont réduites aux modules allumés avant la première note
      ctx.onstatechange = () => healthEvent('state', ctx.state);
      watchRender();
      if (SS.juno && !direct) SS.juno.load(ctx); // module audio du Juno-106 (pistes Synthé)
      if (SS.filters && !direct) SS.filters.load(ctx); // filtres ladder / SEM (sound design) ; moteur direct : voir prepareTrack
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
    return ctx;
  }

  /** Branche (ou rebranche, après une panne) le processeur de mastering entre le fader et la sortie. */
  function insertMastering() {
    if (masterProc) {
      masterFader.disconnect(masterProc);
      masterProc.disconnect();
      masterProc.port.postMessage('dispose'); // l'ancien module s'arrête (sinon calculé pour toujours)
    }
    masterProc = SS.mastering.create(ctx);
    watchNode(masterProc, { label: 'Mastering', area: 'master' }, (d) => {
      loudness = d;
      if (d.bad) healthEvent('bad', 'Mastering', { area: 'master', samples: d.bad });
      if (d.over) clipped += d.over;
    });
    masterFader.connect(masterProc);
    masterProc.connect(output);
    masterProc.connect(masterMeter.node);
    if (lastMasterProject) applyMastering(lastMasterProject);
    if (rerouted()) route();
  }

  /* ---------------- Santé du moteur (fenêtre Système, js/audiowatch.js) ---------------- */

  let masterInMeter = null;
  let clipped = 0; // échantillons écrêtés en sortie (compteur cumulé, mesuré par le mastering)
  const healthLog = []; // événements signalés par le navigateur ou les modules audio, relevés par la surveillance
  let render = null; // dernière mesure de charge du navigateur (AudioContext.renderCapacity), si disponible
  function healthEvent(kind, label, extra) {
    healthLog.push({ kind, label, at: performance.now(), ...extra });
    if (healthLog.length > 50) healthLog.shift();
  }
  /** Surveille un module AudioWorklet : plantage du processeur, signal invalide neutralisé. */
  function watchNode(node, info, onData) {
    node.onprocessorerror = () => {
      crashed.push(info);
      healthEvent('crash', info.label, info);
    };
    node.port.onmessage = (e) => {
      if (e.data && e.data.type === 'bad') healthEvent('bad', info.label, info);
      else if (onData) onData(e.data);
    };
    return node;
  }
  /** Charge du moteur audio mesurée par le navigateur (Chrome récent) : moyenne, pic et proportion de décrochages. */
  function watchRender() {
    const rc = ctx.renderCapacity;
    if (!rc || typeof rc.start !== 'function') return;
    try {
      rc.addEventListener('update', (e) => (render = { average: e.averageLoad, peak: e.peakLoad, underrun: e.underrunRatio, at: performance.now() }));
      rc.start({ updateInterval: 1 });
    } catch (e) {
      render = null;
    }
  }
  /** Statistiques de lecture du navigateur (décrochages de la sortie), si disponibles. */
  function playbackStats() {
    const st = ctx && ctx.playbackStats;
    if (!st) return null;
    const n = (v) => (Number.isFinite(v) ? v : null);
    return { underrunEvents: n(st.underrunEvents), underrunDuration: n(st.underrunDuration), totalDuration: n(st.totalDuration) };
  }

  /* ---------------- Chargement ---------------- */

  function loadJSON(url) {
    if (!jsonCache.has(url)) {
      const p = fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(r.status + ' ' + url);
          return r.json();
        })
        // l'adresse des sons écrite dans la banque suit la branche en cours : la figer aussi (SS.SOUND_PINS)
        .then((json) => (json && json._base ? { ...json, _base: SS.pinUrl(json._base) } : json))
        .catch((e) => {
          jsonCache.delete(url);
          throw e;
        });
      jsonCache.set(url, p);
    }
    return jsonCache.get(url);
  }

  const encodePath = (p) => (p.includes('%') ? p : encodeURI(p));
  /** URL d'un fichier d'une banque (copie locale pour les fichiers VCSL que Chrome refuse, voir SS.vcslLocal). */
  // vcsl.json oublie « Membranophones/ » devant la banque tom_mallet : le fichier n'existe pas à cette adresse (404)
  const fixPath = (json, p) => (/sgossner\/VCSL/.test(json._base) && /^Struck(%20| )Membranophones\//.test(p) ? 'Membranophones/' + p : p);
  const sampleUrl = (json, p0) => {
    const p = fixPath(json, p0);
    return SS.vcslLocal(json._base, p) || json._base + encodePath(p);
  };

  function loadBuffer(url) {
    ensureCtx();
    if (!bufferCache.has(url)) {
      const entry = { buffer: null, promise: null, failed: false, detune: 0 };
      const gmDrum = gmDrumFileOf(url);
      if (gmDrum) {
        // son de batterie General MIDI : un soundfont d'une seule zone, joué à la hauteur de sa note
        entry.promise = loadSoundfont(gmDrum.file).promise.then((zones) => {
          const z = zones && (zones.find((x) => x.low <= gmDrum.note && gmDrum.note <= x.high) || zones[0]);
          if (!z) {
            entry.failed = true;
            setTimeout(() => bufferCache.delete(url), 30000);
            return null;
          }
          entry.detune = gmDrum.note * 100 - z.baseDetune;
          return (entry.buffer = z.buffer);
        });
        bufferCache.set(url, entry);
        return entry;
      }
      // échantillon de l'utilisateur, rangé dans le navigateur (« user:<clé> », js/usersamples.js)
      const user = url.startsWith('user:') ? url.slice(5) : null;
      entry.promise = (user
        ? SS.userSamples.get(user).then((ab) => {
            if (!ab) throw new Error('échantillon absent de ce navigateur ' + url);
            return ab.slice(0);
          })
        : fetch(url).then((r) => {
            if (!r.ok) throw new Error(r.status + ' ' + url);
            return r.arrayBuffer();
          })
      )
        .then((ab) => decode(ab))
        .then((buf) => {
          leadOf(buf); // silence du début mesuré au chargement, pas au premier coup
          return (entry.buffer = buf);
        })
        .catch((e) => {
          entry.failed = true;
          console.warn(e);
          onError('Impossible de charger le son : ' + decodeURIComponent(url.split('/').pop()));
          // on garde l'échec en cache un moment pour ne pas réessayer à chaque pas
          setTimeout(() => bufferCache.delete(url), 30000);
          return null;
        });
      bufferCache.set(url, entry);
    }
    return bufferCache.get(url);
  }

  /*
   * Reverb « gated » des années 80 (caisse claire, clap, toms) : la queue de reverb est coupée net au bout de ~0,3 s.
   * Elle est calculée UNE fois par échantillon (contexte hors temps réel) et mélangée au son : à la lecture, ça ne
   * coûte pas plus qu'un échantillon ordinaire. `amount` : 0..1 (track.fx.gated, pistes Drum).
   */
  const gatedCache = new Map();
  const GATE_LEN = 0.3; // s : durée de la queue avant la coupure
  const gatedIRs = new Map();
  function gatedIR(rate) {
    if (gatedIRs.has(rate)) return gatedIRs.get(rate);
    const len = Math.floor(rate * (GATE_LEN + 0.012));
    const ir = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate: rate });
    const a = Math.exp((-2 * Math.PI * 6500) / rate); // queue un peu sombre, comme une chambre de l'époque
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let y = 0;
      let e2 = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        // montée en 4 ms, palier qui baisse à peine (−3 dB), puis porte qui se ferme en 12 ms
        const env = Math.min(1, t / 0.004) * (1 - 0.3 * Math.min(1, t / GATE_LEN)) * (t > GATE_LEN ? Math.max(0, 1 - (t - GATE_LEN) / 0.012) : 1);
        y = (1 - a) * (Math.random() * 2 - 1) + a * y;
        d[i] = y * env;
        e2 += d[i] * d[i];
      }
      const k = 1 / Math.sqrt(e2 || 1); // énergie de la queue ≈ énergie du coup sec
      for (let i = 0; i < len; i++) d[i] *= k;
    }
    gatedIRs.set(rate, ir);
    return ir;
  }
  /** Échantillon + sa reverb gated (promesse mise en cache). null si le calcul est impossible. */
  function gatedEntry(url, entry, amount) {
    const key = url + '|' + amount.toFixed(2);
    if (gatedCache.has(key)) return gatedCache.get(key);
    const g = { buffer: null, detune: entry.detune, promise: null };
    g.promise = Promise.resolve(entry.promise)
      .then(() => {
        const src = entry.buffer;
        if (!src || typeof OfflineAudioContext === 'undefined') return null;
        const rate = src.sampleRate;
        const off = new OfflineAudioContext(2, src.length + Math.ceil(rate * (GATE_LEN + 0.02)), rate);
        const s = off.createBufferSource();
        s.buffer = src;
        const conv = off.createConvolver();
        conv.normalize = false;
        conv.buffer = gatedIR(rate);
        const wet = off.createGain();
        wet.gain.value = amount * 0.9;
        s.connect(off.destination);
        s.connect(conv).connect(wet).connect(off.destination);
        s.start(0);
        return off.startRendering();
      })
      .then((buf) => (g.buffer = buf))
      .catch((e) => {
        console.warn(e);
        return null;
      });
    gatedCache.set(key, g);
    if (gatedCache.size > 64) gatedCache.delete(gatedCache.keys().next().value);
    return g;
  }
  /** Ce que joue une piste Drum : l'échantillon, ou sa version gated si la piste en demande une. */
  function drumEntry(track, url) {
    const own = loadBuffer(url);
    // hauteur propre à la piste (track.tune, en demi-tons) : même échantillon, lu plus grave ou plus aigu
    const entry = track.tune ? Object.create(own, { detune: { value: (own.detune || 0) + track.tune * 100 } }) : own;
    const amt = track.fx && track.fx.gated > 0 ? Math.min(1, track.fx.gated) : 0;
    if (!amt) return entry;
    const g = gatedEntry(url, entry, amt);
    return g.buffer ? g : entry; // pas encore calculé : le son sec, le temps d'un coup
  }

  /** URL d'un son de batterie General MIDI (bibliothèque « gm ») -> nom du fichier soundfont, avec sa note. */
  function gmDrumFileOf(url) {
    const base = SS.SOURCES.soundfont;
    if (!url.startsWith(base) || !url.endsWith('.js')) return null;
    const file = url.slice(base.length, -3);
    const m = /^128(\d\d)_/.exec(file);
    if (!m) return null;
    return { file, note: +m[1] };
  }

  function decode(arrayBuffer) {
    return new Promise((res, rej) => ctx.decodeAudioData(arrayBuffer, res, rej));
  }

  function base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  /** Les fichiers webaudiofont sont du JS : on extrait les zones par regex (pas d'eval). */
  function parseSoundfontJs(text) {
    const start = text.indexOf('zones');
    const body = start >= 0 ? text.slice(start) : text;
    const zones = [];
    const zoneRe = /\{([^{}]*)\}/g;
    let m;
    while ((m = zoneRe.exec(body))) {
      const z = {};
      // certains fichiers écrivent une somme (« originalPitch:4200-140 ») : on l'évalue, sinon la note est fausse
      const kvRe = /(\w+)\s*:\s*(?:'([^']*)'|"([^"]*)"|(-?[\d.]+(?:\s*[-+]\s*[\d.]+)*)|(true|false))/g;
      let kv;
      while ((kv = kvRe.exec(m[1]))) {
        const key = kv[1];
        if (kv[2] !== undefined) z[key] = kv[2];
        else if (kv[3] !== undefined) z[key] = kv[3];
        else if (kv[4] !== undefined) z[key] = kv[4].replace(/\s/g, '').match(/[-+]?[\d.]+/g).reduce((a, t) => a + parseFloat(t), 0);
        else z[key] = kv[5] === 'true';
      }
      if (z.file || z.sample) zones.push(z);
    }
    return zones;
  }

  function loadSoundfont(file) {
    ensureCtx();
    if (!sfCache.has(file)) {
      const entry = { zones: null, promise: null, failed: false };
      entry.promise = fetch(SS.SOURCES.soundfont + file + '.js')
        .then((r) => {
          if (!r.ok) throw new Error(r.status + ' ' + file);
          return r.text();
        })
        .then(async (text) => {
          const raw = parseSoundfontJs(text);
          const tuning = (SS.SF_TUNING && SS.SF_TUNING[file]) || [];
          const zones = await Promise.all(
            raw.map(async (z, zi) => {
              let buffer;
              if (z.file) {
                buffer = await decode(base64ToArrayBuffer(z.file));
              } else {
                const bin = atob(z.sample);
                const n = bin.length / 2;
                buffer = ctx.createBuffer(1, n, z.sampleRate || 44100);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < n; i++) {
                  let v = bin.charCodeAt(i * 2) + bin.charCodeAt(i * 2 + 1) * 256;
                  if (v >= 32768) v -= 65536;
                  data[i] = v / 32768;
                }
              }
              const loop = z.loopStart >= 1 && z.loopStart < z.loopEnd;
              return {
                low: z.keyRangeLow ?? 0,
                high: z.keyRangeHigh ?? 127,
                // + écart mesuré de l'échantillon (js/sample-tuning.js) : toutes les zones sonnent juste
                baseDetune: (z.originalPitch ?? 6000) - 100 * (z.coarseTune || 0) - (z.fineTune || 0) + (tuning[zi] || 0),
                loop,
                loopStart: loop ? z.loopStart / (z.sampleRate || 44100) : 0,
                loopEnd: loop ? z.loopEnd / (z.sampleRate || 44100) : 0,
                buffer,
              };
            })
          );
          entry.zones = zones;
          return zones;
        })
        .catch((e) => {
          entry.failed = true;
          console.warn(e);
          onError('Impossible de charger le soundfont : ' + file);
          setTimeout(() => sfCache.delete(file), 30000);
          return null;
        });
      sfCache.set(file, entry);
    }
    return sfCache.get(file);
  }

  /* ---------------- Résolution des sons ---------------- */

  async function drumVariants(machine, sound) {
    const json = await loadJSON(SS.SOURCES.tdm);
    const list = json[machine + '_' + sound];
    return Array.isArray(list) ? list.map((p) => json._base + encodePath(p)) : [];
  }

  async function drumMachines(sound) {
    const json = await loadJSON(SS.SOURCES.tdm);
    return Object.keys(json)
      .filter((k) => k.endsWith('_' + sound) && Array.isArray(json[k]))
      .map((k) => k.slice(0, -(sound.length + 1)))
      .sort((a, b) => a.localeCompare(b));
  }

  /* Autres bibliothèques de batterie : Dirt-Samples, percussions VCSL, Mridangam */
  const LIB_SOURCE = { dirt: () => SS.SOURCES.dirt, vcsl: () => SS.SOURCES.vcsl, mrid: () => SS.SOURCES.mrid, live: () => SS.SOURCES.live };

  /** Banques disponibles d'une bibliothèque : [{ id, count }] */
  async function drumBanks(lib) {
    if (lib === 'gm') return SS.GM_DRUMS.map((d) => ({ id: String(d.midi), label: `${d.midi} · ${d.label}`, count: SS.gmDrumFiles(d.midi).length }));
    const json = await loadJSON(LIB_SOURCE[lib]());
    const keys = lib === 'vcsl' ? (SS.LIB && SS.LIB.vcslPerc) || [] : Object.keys(json).filter((k) => k !== '_base');
    return keys
      .filter((k) => Array.isArray(json[k]) && json[k].length)
      .map((k) => ({ id: k, count: json[k].length }));
  }

  async function bankVariants(lib, bank) {
    if (lib === 'user') return bank ? ['user:' + bank] : []; // échantillon de l'utilisateur (js/usersamples.js)
    if (lib === 'gm') return SS.gmDrumFiles(bank).map((f) => SS.SOURCES.soundfont + f + '.js');
    const json = await loadJSON(LIB_SOURCE[lib]());
    const list = Array.isArray(json[bank]) ? json[bank] : [];
    return list.map((p) => sampleUrl(json, p));
  }

  /** Liste des échantillons possibles d'une piste Drum, selon sa bibliothèque. */
  async function trackDrumVariants(track) {
    if (track.source && track.source !== 'tdm') return bankVariants(track.source, track.bank);
    return drumVariants(track.machine, track.sound);
  }

  /** Banque rangée par niveau de frappe (SS.LAYERED_DRUM_LIBS) : le niveau se choisit à la vélocité du coup. */
  const layered = (track) => !!(SS.LAYERED_DRUM_LIBS && SS.LAYERED_DRUM_LIBS.has(track.source));
  const layerOf = (vel, n) => Math.max(0, Math.min(n - 1, Math.floor(Math.max(0, Math.min(1, vel)) * n)));

  /** Échantillon d'une piste Drum ; `vel` : vélocité du coup (choisit le niveau de frappe d'une banque par niveaux). */
  async function drumUrl(track, vel = 0.8) {
    const list = await trackDrumVariants(track);
    if (!list.length) return null;
    if (layered(track)) return list[layerOf(vel, list.length)];
    return list[Math.min(track.variant || 0, list.length - 1)];
  }

  /** Liste triée [{midi, url}] d'un instrument multi-échantillonné. */
  const multiMaps = new Map();
  async function multiMap(inst) {
    const k = inst.bank + ':' + inst.key;
    if (!multiMaps.has(k)) {
      const p = loadJSON(SS.SOURCES[inst.bank]).then((json) => {
        let map = json[inst.key] || {};
        const oct = SS.multiOctave(inst);
        if (Array.isArray(map)) {
          // banque Dirt-Samples : la note est dans le nom du fichier (« Mighty Moog C2.wav », « BS A#2 PI.wav »)
          const named = {};
          map.forEach((f) => {
            const m = /(?:^|[^A-Za-z])([A-G][#sb]?-?\d)(?=[^0-9]|$)/.exec(f.replace(/^.*\//, '').replace(/\.[a-z0-9]+$/i, ''));
            if (m && !(m[1] in named)) named[m[1]] = f;
          });
          map = named;
        }
        return Object.entries(map)
          .map(([note, path]) => {
            const file = Array.isArray(path) ? path[0] : path;
            // hauteur réelle = note du nom + octave de la banque + écart fin mesuré (js/sample-tuning.js) ;
            // midi est la hauteur réelle à l'octave près : l'échantillon choisi est le plus proche de la note jouée
            const cents = (SS.MULTI_TUNING && SS.MULTI_TUNING[inst.bank + ':' + file]) || 0;
            const n = SS.parseNote(note);
            return { midi: n === null ? null : n + oct, tune: cents / 100, url: sampleUrl(json, file) };
          })
          .filter((e) => e.midi !== null)
          .sort((a, b) => a.midi - b.midi);
      });
      multiMaps.set(k, p);
    }
    return multiMaps.get(k);
  }
  const nearest = (list, midi) =>
    list.reduce((best, e) => (Math.abs(e.midi - midi) < Math.abs(best.midi - midi) ? e : best), list[0]);

  /* ---------------- Préchargement ---------------- */

  const instOf = (track) => SS.findInstrument(track.family, track.instrument);

  async function prepareTrack(track) {
    if (!ctx) return; // sera fait au premier geste de l'utilisateur (politique autoplay)
    try {
      if (track.type === 'drum') {
        if (layered(track)) {
          // tous les niveaux de frappe : le coup choisit le sien à la lecture
          await Promise.all((await trackDrumVariants(track)).map((u) => loadBuffer(u).promise));
          return;
        }
        const url = await drumUrl(track);
        if (url) await loadBuffer(url).promise;
        if (url && track.fx && track.fx.gated > 0) await gatedEntry(url, loadBuffer(url), Math.min(1, track.fx.gated)).promise;
        return;
      }
      const inst = instOf(track);
      if (direct && inst.kind === 'synth' && SS.filters) {
        // le module des filtres n'est chargé que pour un son qui s'en sert : sans lui, la sortie est la plus légère
        const p = SS.soundParams(track);
        if (p.ftype === 'ladder' || p.ftype === 'sem' || p.sync > 0 || p.syncEnv > 0) await SS.filters.load(ctx);
      }
      if (inst.kind === 'analog') await SS.juno.load(ctx);
      else if (inst.kind === 'ambient') await SS.ambient.prepare(ctx, track);
      else if (inst.kind === 'sampler') await SS.sampler.prepare(ctx, track);
      else if (inst.kind === 'sf') await loadSoundfont(SS.sfFile(inst, track)).promise;
      else if (inst.kind === 'dirt') await loadBuffer(await dirtUrl(SS.sfFile(inst, track))).promise;
      else if (inst.kind === 'multi') {
        const list = await multiMap(inst);
        const midis = new Set();
        (track.events || []).forEach((ev) => ev.notes.forEach((n) => midis.add(n)));
        if (!midis.size) midis.add(60);
        await Promise.all([...midis].map((n) => list.length && loadBuffer(nearest(list, n).url).promise));
      }
    } catch (e) {
      console.warn(e);
    }
  }

  /*
   * Les fichiers que ces pistes demandent, sans les charger (js/phoneoffline.js : ce que le téléphone doit garder pour
   * jouer sans réseau) : adresses complètes, banques (.json) comprises. Suit prepareTrack.
   */
  async function trackFiles(track, midis) {
    if (track.type === 'drum') {
      const lib = track.source || 'tdm';
      if (lib === 'user') return [];
      const list = layered(track) ? await trackDrumVariants(track) : [await drumUrl(track)];
      return [lib === 'gm' ? null : lib === 'tdm' ? SS.SOURCES.tdm : LIB_SOURCE[lib](), ...list];
    }
    const inst = instOf(track);
    if (inst.kind === 'sampler') return [SS.sampler.fileOf(track)];
    if (inst.kind === 'sf') return [SS.SOURCES.soundfont + SS.sfFile(inst, track) + '.js'];
    if (inst.kind === 'dirt') return [SS.SOURCES.dirt, await dirtUrl(SS.sfFile(inst, track))];
    if (inst.kind !== 'multi') return []; // synthé, Juno, Ambient : calculés
    const list = await multiMap(inst);
    return [SS.SOURCES[inst.bank], ...(list.length ? [...(midis.size ? midis : [60])].map((n) => nearest(list, n).url) : [])];
  }
  async function projectFiles(project) {
    const jobs = project.tracks.map((t) => {
      const midis = new Set();
      [t, ...(project.scenes || []).map((sc) => sc.data && sc.data[t.id])].forEach((d) => ((d && d.events) || []).forEach((e) => (e.notes || []).forEach((n) => midis.add(n))));
      return trackFiles(t, midis);
    });
    return [...new Set((await Promise.all(jobs)).flat().filter(Boolean).map((u) => new URL(u, location.href).href))];
  }

  /* ---------------- Bus par piste ---------------- */

  /*
   * Chaque piste a sa chaîne :
   *   entrée (volume) -> chorus (dry/wet) -> pre ─┬─> master (son direct)
   *                                              ├─> envoi delay  -> delay ⟲ feedback (filtré) -> master
   *                                              └─> envoi reverb -> convolution (IR générée)   -> master
   * Les étages sont créés à la première utilisation d'un effet.
   */
  let currentTempo = 120;

  /* ---------------- Console : tranche (EQ 5 bandes, compresseur, limiteur) ---------------- */

  /**
   * entry -> passe-haut -> shelf grave -> cloche -> cloche -> shelf aigu -> compresseur -> gain de compensation -> limiteur -> out
   * Seuls les modules allumés sont branchés (voir wireStrip) : un module éteint ne calcule plus rien. Avant, chaque
   * piste calculait toute sa tranche (9 filtres, 2 compresseurs, écrêteur suréchantillonné ×4) même éteinte : ≈ 25 %
   * du calcul audio d'une chanson de 10 pistes, assez pour faire décrocher un téléphone (rapport du 2026-11-22).
   */
  function makeStrip(ac = ctx) {
    const st = {};
    st.entry = ac.createGain();
    const bq = (type) => {
      const f = ac.createBiquadFilter();
      f.type = type;
      return f;
    };
    st.hp = bq('highpass');
    st.low = bq('lowshelf');
    st.lm = bq('peaking');
    st.hm = bq('peaking');
    st.high = bq('highshelf');
    // filtre VCF (utilisé par le Master) : 2 étages par filtre pour la pente 24 dB/oct
    st.vcf = [bq('highpass'), bq('highpass'), bq('lowpass'), bq('lowpass')];
    st.comp = ac.createDynamicsCompressor();
    st.makeup = ac.createGain();
    st.lim = ac.createDynamicsCompressor();
    // écrêteur doux après le limiteur : garantit le plafond (le compresseur Web Audio n'est pas un vrai « brickwall »)
    st.clip = ac.createWaveShaper();
    st.clip.oversample = '4x';
    st.limOut = ac.createGain();
    st.out = ac.createGain();
    st.links = [];
    st.bypass = false;
    st.stages = null; // modules à brancher (null : tous, tant que la latence des modules n'est pas mesurée)
    applyStrip(st, SS.MIX_DEFAULTS, ac);
    return st;
  }

  /*
   * Latence des modules Web Audio : le compresseur (et donc le limiteur) retarde le son de quelques millisecondes
   * (anticipation), l'écrêteur suréchantillonné aussi quand il a une courbe (limiteur allumé). Quand un module
   * éteint est débranché, un délai le remplace pour que toutes les pistes restent calées entre elles. Ce délai ne
   * comble que l'écart avec la piste la plus en retard (aucun délai si aucune piste n'a de compresseur ni de
   * limiteur allumé), et le Master, par où passe tout le son, n'en reçoit jamais : chaque milliseconde gagnée
   * s'entend quand on joue en direct (pads, clavier, Looper).
   * Mesurée une fois (rendu hors temps réel d'une impulsion), car elle dépend du navigateur.
   */
  let stripLat = null; // { comp, clip } en secondes
  let groupLat = 0; // retard propre de la piste la plus en retard (compresseur et limiteur allumés)
  /** Retard propre d'une tranche : ses modules allumés qui anticipent. */
  const ownLat = (st) => (st.bypass ? 0 : !st.stages ? 2 * stripLat.comp + stripLat.clip : (st.stages.comp ? stripLat.comp : 0) + (st.stages.lim ? stripLat.comp + stripLat.clip : 0)); // limiteur : son compresseur et son écrêteur suréchantillonné
  /** Recalcule le retard de la piste la plus en retard ; s'il change, recale toutes les tranches des pistes. */
  function regroupLat() {
    if (!stripLat) return;
    let max = 0;
    buses.forEach((b) => (max = Math.max(max, ownLat(b.strip))));
    if (Math.abs(max - groupLat) < 1e-7) return;
    groupLat = max;
    buses.forEach((b) => wireStrip(b.strip, true));
  }
  let stripLatReady = null;
  function measureStripLatency() {
    if (stripLatReady) return stripLatReady;
    const sr = ctx.sampleRate;
    const peakAt = (build) => {
      const off = new OfflineAudioContext(1, 2048, sr);
      const imp = off.createBuffer(1, 1, sr);
      imp.getChannelData(0)[0] = 0.5;
      const src = off.createBufferSource();
      src.buffer = imp;
      src.connect(build(off)).connect(off.destination);
      src.start(0);
      return off.startRendering().then((b) => {
        const d = b.getChannelData(0);
        let at = 0;
        for (let i = 1; i < d.length; i++) if (Math.abs(d[i]) > Math.abs(d[at])) at = i;
        return at / sr;
      });
    };
    const comp = (off) => {
      const c = off.createDynamicsCompressor();
      c.threshold.value = 0;
      c.ratio.value = 1;
      return c;
    };
    const clip = (off) => {
      const w = off.createWaveShaper();
      w.curve = new Float32Array([-1, 1]);
      w.oversample = '4x';
      return w;
    };
    stripLatReady = Promise.all([peakAt(comp), peakAt(clip)])
      .then(([c, w]) => {
        stripLat = { comp: c, clip: w };
        if (masterStrip) wireStrip(masterStrip);
        groupLat = -1;
        regroupLat();
      })
      .catch(() => {}); // mesure impossible : toute la tranche reste branchée, comme avant
    return stripLatReady;
  }

  /*
   * Le calage ne sert qu'à garder les pistes ensemble quand le séquenceur les joue. À l'arrêt, on ne fait que jouer en
   * direct (pads, clavier) : le délai de calage tombe à zéro, une note de basse ou de clavier sort jusqu'à 16 ms plus
   * tôt. Il revient avant la première note d'une lecture (begin, resume) ; les rendus hors temps réel le gardent.
   */
  const aligning = () => seq.playing || (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext);
  const alignedLat = (st) => (aligning() ? st.wantLat || 0 : 0);
  function realign() {
    if (!ctx) return;
    const now = ctx.currentTime;
    buses.forEach(({ strip: st }) => {
      if (!st.latency || st.wantLinks) return; // un rebranchement en cours posera la bonne valeur
      const d = st.latency.delayTime;
      d.cancelScheduledValues(now);
      if (aligning()) d.setValueAtTime(alignedLat(st), now);
      else d.setTargetAtTime(0, now, 0.03); // fin de lecture : les queues de son glissent sans claquer
    });
  }

  /** Branche les modules de la tranche selon st.stages et st.bypass ; court fondu si la lecture est en cours. */
  function wireStrip(st, regrouped = false) {
    if (!regrouped && stripLat && st !== masterStrip) {
      // la piste la plus en retard a peut-être changé : regroupLat recale toutes les tranches (celle-ci comprise)
      const before = groupLat;
      regroupLat();
      if (Math.abs(before - groupLat) > 1e-7) return;
    }
    let chain;
    let lat = 0;
    if (st.bypass) chain = [st.entry, st.out];
    else if (!st.stages || !stripLat) chain = [st.entry, st.hp, st.low, st.lm, st.hm, st.high, ...st.vcf, st.comp, st.makeup, st.lim, st.clip, st.limOut, st.out];
    else {
      const g = st.stages;
      chain = [st.entry, ...g.nodes];
      // écart avec la piste la plus en retard (le Master, en série pour tout le son, n'a rien à rattraper)
      if (st !== masterStrip) lat = Math.max(0, groupLat - ownLat(st));
      if (lat > 0) {
        if (!st.latency) st.latency = ctx.createDelay(0.1);
        chain.push(st.latency);
      }
      chain.push(st.limOut, st.out);
    }
    const links = [];
    for (let i = 1; i < chain.length; i++) links.push([chain[i - 1], chain[i]]);
    const cur = st.wantLinks || st.links; // un fondu en cours branchera st.wantLinks
    const same = links.length === cur.length && links.every(([a, b], i) => cur[i][0] === a && cur[i][1] === b);
    st.wantLat = lat;
    if (same && (!st.latency || lat === 0 || Math.abs(st.latency.delayTime.value - alignedLat(st)) < 1e-7)) return;
    const apply = () => {
      const want = st.wantLinks;
      st.wantLinks = null;
      if (st.latency && st.wantLat > 0) st.latency.delayTime.value = alignedLat(st);
      const has = (list, [a, b]) => list.some(([x, y]) => x === a && y === b);
      st.links.forEach((l) => !has(want, l) && link(l[0], l[1], false));
      want.forEach((l) => !has(st.links, l) && link(l[0], l[1], true));
      st.links = want;
    };
    const pending = !!st.wantLinks;
    st.wantLinks = links;
    if (pending) return; // un fondu est déjà en cours : il branchera la dernière demande
    // en pleine lecture, rebrancher coupe le son des étages retirés (anticipation du compresseur) : petit fondu
    const live = seq.playing && st.links.length && !(typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext);
    if (!live) return apply();
    const g = st.limOut.gain;
    const now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(0, now, 0.004);
    setTimeout(() => {
      apply();
      g.cancelScheduledValues(ctx.currentTime);
      g.setTargetAtTime(1, ctx.currentTime, 0.004);
    }, 30);
  }

  /** Règle une tranche ; un module coupé devient transparent (gain 0 dB, ratio 1:1). */
  function applyStrip(st, m, ac = ctx) {
    const now = ac.currentTime;
    if (!st.targets) st.targets = new WeakMap();
    const set = (param, v) => {
      if (st.targets.get(param) === v) return;
      st.targets.set(param, v);
      param.setTargetAtTime(v, now, 0.015);
    };
    const e = m.eq;
    set(st.hp.frequency, e.on && e.hp.on ? e.hp.f : 10);
    st.hp.Q.value = 0.707;
    set(st.low.frequency, e.low.f);
    set(st.low.gain, e.on ? e.low.g : 0);
    set(st.lm.frequency, e.lm.f);
    set(st.lm.gain, e.on ? e.lm.g : 0);
    set(st.lm.Q, e.lm.q);
    set(st.hm.frequency, e.hm.f);
    set(st.hm.gain, e.on ? e.hm.g : 0);
    set(st.hm.Q, e.hm.q);
    set(st.high.frequency, e.high.f);
    set(st.high.gain, e.on ? e.high.g : 0);
    // VCF : coupé = filtres grands ouverts ; en 12 dB/oct le 1er étage de chaque filtre reste ouvert.
    // Pour les passe-haut / passe-bas, Web Audio lit Q en dB : c'est directement le pic de résonance.
    const v = m.vcf;
    const nyq = Math.min(22000, ac.sampleRate / 2);
    const vOn = !!(v && v.on);
    const two = vOn && v.slope === 24;
    set(st.vcf[0].frequency, two ? v.hp.f : 10);
    st.vcf[0].Q.value = -5.35; // 1er étage Butterworth 4e ordre (Q 0,54)
    set(st.vcf[1].frequency, vOn ? v.hp.f : 10);
    set(st.vcf[1].Q, vOn ? v.hp.res : 0);
    set(st.vcf[2].frequency, two ? v.lp.f : nyq);
    st.vcf[2].Q.value = -5.35;
    set(st.vcf[3].frequency, vOn ? v.lp.f : nyq);
    set(st.vcf[3].Q, vOn ? v.lp.res : 0);
    const c = m.comp;
    set(st.comp.threshold, c.on ? c.th : 0);
    set(st.comp.ratio, c.on ? c.ratio : 1);
    set(st.comp.knee, c.knee);
    st.comp.attack.value = c.att;
    st.comp.release.value = c.rel;
    set(st.makeup.gain, c.on ? SS.dbToGain(c.makeup) : 1);
    // limiteur : compresseur à genou dur, ratio 20:1, attaque très courte, seuil = plafond
    const l = m.lim;
    set(st.lim.threshold, l.on ? l.ceil : 0);
    set(st.lim.ratio, l.on ? 20 : 1);
    st.lim.knee.value = 0;
    st.lim.attack.value = 0.001;
    st.lim.release.value = l.rel;
    const clipKey = l.on ? l.ceil.toFixed(2) : null;
    if (st.clipKey !== clipKey) {
      st.clip.curve = l.on ? clipCurve(l.ceil) : null;
      st.clipKey = clipKey;
    }
    // modules à brancher : un réglage neutre (bande à 0 dB, filtre grand ouvert, module éteint) ne calcule rien
    const nodes = [];
    if (e.on) {
      if (e.hp.on) nodes.push(st.hp);
      if (e.low.g) nodes.push(st.low);
      if (e.lm.g) nodes.push(st.lm);
      if (e.hm.g) nodes.push(st.hm);
      if (e.high.g) nodes.push(st.high);
    }
    if (vOn) nodes.push(...(two ? st.vcf : [st.vcf[1], st.vcf[3]]));
    if (c.on) nodes.push(st.comp, st.makeup);
    if (l.on) nodes.push(st.lim, st.clip);
    st.stages = { nodes, comp: !!c.on, lim: !!l.on };
    if (ac === ctx) wireStrip(st); // tranche d'un rendu hors temps réel (coup direct) : branchée par l'appelant
  }

  /** Courbe d'écrêtage doux : linéaire jusqu'à 85 % du plafond, puis arrondie jusqu'au plafond exact. */
  const clipCurves = new Map();
  function clipCurve(ceilDb) {
    const key = ceilDb.toFixed(2);
    if (clipCurves.has(key)) return clipCurves.get(key);
    const c = SS.dbToGain(ceilDb);
    const knee = 0.85 * c;
    const n = 4096;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1; // le WaveShaper lit la courbe pour une entrée de -1 à +1 (au-delà : valeur extrême)
      const a = Math.abs(x);
      const y = a <= knee ? a : knee + (c - knee) * Math.tanh((a - knee) / (c - knee));
      curve[i] = Math.sign(x) * y;
    }
    if (clipCurves.size >= 32) clipCurves.delete(clipCurves.keys().next().value);
    clipCurves.set(key, curve);
    return curve;
  }

  /** Vumètre : un analyseur lu par la console (crête + RMS). */
  function makeMeter() {
    const a = ctx.createAnalyser();
    a.fftSize = 1024;
    return { node: a, buf: new Float32Array(a.fftSize) };
  }
  function readMeter(m) {
    if (!m) return { peak: 0, rms: 0 };
    m.node.getFloatTimeDomainData(m.buf);
    let peak = 0;
    let sum = 0;
    let bad = 0;
    for (let i = 0; i < m.buf.length; i++) {
      const v = Math.abs(m.buf[i]);
      if (!(v < Infinity)) {
        bad++; // NaN ou infini : signal invalide
        continue;
      }
      if (v > peak) peak = v;
      sum += v * v;
    }
    return { peak, rms: Math.sqrt(sum / m.buf.length), bad };
  }

  function bus(track) {
    ensureCtx();
    if (!track || !track.id) return master;
    let b = buses.get(track.id);
    if (!b) {
      // tranche de console -> panoramique -> fader (volume) -> chorus -> pre -> duck (sidechain) -> master + envois
      b = { id: track.id, strip: makeStrip(), pan: ctx.createStereoPanner(), input: ctx.createGain(), pre: ctx.createGain(), duck: ctx.createGain(), meter: makeMeter(), chorus: null, delay: null, reverb: null };
      b.input.gain.value = typeof track.volume === 'number' ? track.volume : 0.8;
      b.strip.out.connect(b.pan).connect(b.input);
      b.input.connect(b.pre);
      b.pre.connect(b.duck);
      b.duck.connect(master);
      b.duck.connect(b.meter.node);
      buses.set(track.id, b);
      wireStrip(b.strip); // la nouvelle tranche compte dans le calage des pistes
      // rendu « Figer » (js/freeze.js, cadre de rendu) : on enregistre le son de l'instrument, avant la tranche
      if (tapId && track.id === tapId) b.strip.entry.connect(ctx.destination);
      applyFx(track);
      applyMix(track);
      if (rerouted()) routeBus(b);
    }
    return b.strip.entry;
  }

  /* ---------------- Automation (track.auto, js/project.js) ---------------- */

  /*
   * Nœuds de l'automation, créés la première fois qu'une piste en a besoin : après le fader et le Mute,
   * pre -> passe-bas -> passe-haut -> gain (volume) -> duck ; envois supplémentaires (reverb « hall », écho) pris après
   * le sidechain, comme les envois de la fenêtre Effets. Au neutre, tout est transparent.
   */
  function autoNodes(b) {
    if (b.auto) return b.auto;
    const rs = ensureReturns();
    const a = { lp: ctx.createBiquadFilter(), hp: ctx.createBiquadFilter(), vol: ctx.createGain(), reverb: ctx.createGain(), echo: ctx.createGain(), space: ctx.createGain(), active: false };
    a.lp.type = 'lowpass';
    a.hp.type = 'highpass';
    a.reverb.gain.value = 0;
    a.echo.gain.value = 0;
    a.space.gain.value = 0;
    b.pre.disconnect(b.duck);
    b.pre.connect(a.lp).connect(a.hp).connect(a.vol).connect(b.duck);
    b.duck.connect(a.reverb).connect(rs.hall.in);
    b.duck.connect(a.echo).connect(rs.echo.in);
    b.duck.connect(a.space).connect(rs.space.in);
    if (lastMasterProject) applyReturns(lastMasterProject);
    b.auto = a;
    autoNeutral(a, ctx.currentTime);
    if (rerouted()) routeBus(b);
    return a;
  }
  const AUTO_Q = (res) => 0.7 + res * 11;
  /** Valeurs des nœuds pour un jeu de valeurs d'automation. */
  function autoTargets(v) {
    const f = SS.autoFilterHz(v.filter);
    const nyq = ctx.sampleRate / 2 - 100;
    return { lp: Math.min(nyq, f.lp), hp: f.hp, q: AUTO_Q(v.res), vol: v.volume, reverb: v.reverb, echo: v.echo, space: v.space };
  }
  function autoNeutral(a, at) {
    const d = Object.fromEntries(SS.AUTO_PARAMS.map((P) => [P.id, P.def]));
    const x = autoTargets(d);
    for (const [node, val] of [[a.lp.frequency, x.lp], [a.hp.frequency, x.hp], [a.lp.Q, x.q], [a.hp.Q, x.q], [a.vol.gain, x.vol], [a.reverb.gain, x.reverb], [a.echo.gain, x.echo], [a.space.gain, x.space]]) {
      node.cancelScheduledValues(at);
      node.setValueAtTime(val, at);
    }
    a.active = false;
  }
  /**
   * Programme l'automation d'une piste pour un pas : valeur au début du pas, puis rampe jusqu'à la valeur
   * du pas suivant (fréquences : rampe exponentielle, à l'oreille). `time` = instant nominal du pas (sans swing).
   */
  function scheduleAuto(project, track, tick, time, sd, song = null) {
    // console Live (js/liveconsole.js) : les gestes tenus s'écrivent dans l'automation par temps du passage joué
    if (SS.liveConsole && SS.liveConsole.active()) SS.liveConsole.onStep(project, track, tick, song);
    // automation par temps de la tranche (filtre DJ, envois, volume ; js/beatauto.js), qui s'ajoute à celle de la scène
    const ba = SS.beatAuto ? SS.beatAuto.forTrack(project, track, song) : null;
    const bs = ba && SS.beatAuto.STRIP.some((x) => ba[x.id]) ? ba : null;
    if (heldVoices.has(track.id)) liveVoices(track, time);
    // seules les courbes de la tranche passent par ces nœuds (pas celles du son, ni les contrôleurs MIDI)
    const lanes = track.auto && SS.AUTO_PARAMS.some((P) => !P.voice && !P.midi && track.auto[P.id]) ? track.auto : null;
    let b = buses.get(track.id);
    // « Mouvement » : profondeur du phaser et du flanger (courbe par temps, console Live)
    if (b && (b.phaser || b.flanger)) {
      const mv = bs && bs.mov ? bs.mov((tick % SS.totalSteps(project)) / SS.stepsPerBeat(project)) : null;
      if (mv != null) applyMov(b, mv, time);
      else if (b.movNow != null && b.movNow !== 1) applyMov(b, 1, time);
    }
    if (!lanes && !bs) {
      if (b && b.auto && b.auto.active) autoNeutral(b.auto, time);
      return;
    }
    if (!b) {
      bus(track);
      b = buses.get(track.id);
    }
    const a = autoNodes(b);
    const len = lanes ? SS.autoLen(project, track) : SS.totalSteps(project); // l'automation boucle sur sa propre longueur
    const step = tick % len;
    const spbeat = SS.stepsPerBeat(project);
    const sceneSteps = SS.totalSteps(project);
    const at = (s, ss) => {
      const v = Object.fromEntries(SS.AUTO_PARAMS.map((P) => [P.id, lanes ? SS.autoValue(lanes[P.id], s, len) ?? P.def : P.def]));
      if (bs) {
        const x = ss / spbeat;
        const g = (k) => (bs[k] ? bs[k](x) : null);
        const dj = g('dj'), vol = g('vol'), echo = g('echo'), hall = g('hall');
        if (dj != null) v.filter = Math.max(-1, Math.min(1, v.filter + dj));
        if (vol != null) v.volume *= vol;
        if (echo != null) v.echo = Math.min(1, v.echo + echo);
        if (hall != null) v.reverb = Math.min(1, v.reverb + hall);
      }
      return v;
    };
    const ss0 = tick % sceneSteps;
    const x0 = autoTargets(at(step, ss0));
    // fin de boucle : la valeur repart du début au tour suivant
    const x1 = step + 1 < len && ss0 + 1 < sceneSteps ? autoTargets(at(step + 1, ss0 + 1)) : x0;
    const t1 = time + sd;
    const lin = (param, v0, v1) => {
      param.setValueAtTime(v0, time);
      if (v1 !== v0) param.linearRampToValueAtTime(v1, t1);
    };
    const exp = (param, v0, v1) => {
      param.setValueAtTime(v0, time);
      if (v1 !== v0) param.exponentialRampToValueAtTime(v1, t1);
    };
    exp(a.lp.frequency, x0.lp, x1.lp);
    exp(a.hp.frequency, x0.hp, x1.hp);
    lin(a.lp.Q, x0.q, x1.q);
    lin(a.hp.Q, x0.q, x1.q);
    lin(a.vol.gain, x0.vol, x1.vol);
    lin(a.reverb.gain, x0.reverb, x1.reverb);
    lin(a.echo.gain, x0.echo, x1.echo);
    lin(a.space.gain, x0.space, x1.space);
    a.active = true;
  }
  /**
   * Arrêt : toutes les automations reviennent au neutre (écoute d'une piste, essais de son). Le retour se fait
   * une fois les voix coupées par silenceAll (arrêtées à +60 ms) : remonter tout de suite un volume automatisé
   * à 0 (fondu de fin) ferait réentendre d'un coup les queues encore en relâchement, d'où un clic.
   */
  function resetAutos() {
    if (!ctx) return;
    const at = ctx.currentTime + 0.08;
    for (const b of buses.values()) if (b.auto) autoNeutral(b.auto, at);
  }
  /** Lecture seule, pour les tests : valeurs actuelles des nœuds d'automation d'une piste. */
  function autoState(track) {
    const b = buses.get(track.id);
    if (!b || !b.auto) return null;
    const a = b.auto;
    return { lp: a.lp.frequency.value, hp: a.hp.frequency.value, q: a.lp.Q.value, vol: a.vol.gain.value, reverb: a.reverb.gain.value, echo: a.echo.gain.value, space: a.space.gain.value };
  }

  /* ---------------- Bus d'effets partagés (retours) ---------------- */

  /** Une reverb partagée : envoi -> pré-délai -> passe-haut -> convolution -> passe-bas -> retour -> master. */
  function buildReturnReverb() {
    const r = { in: ctx.createGain(), pre: ctx.createDelay(0.25), hp: ctx.createBiquadFilter(), conv: ctx.createConvolver(), lp: ctx.createBiquadFilter(), out: ctx.createGain(), key: '' };
    r.hp.type = 'highpass';
    r.lp.type = 'lowpass';
    r.in.connect(r.pre).connect(r.hp).connect(r.conv).connect(r.lp).connect(r.out).connect(master);
    r.meter = makeMeter();
    r.out.connect(r.meter.node);
    return r;
  }
  /**
   * L'écho partagé, façon délai à bande : ping-pong stéréo (gauche puis droite), répétitions de plus en plus
   * sombres, saturées dans la boucle (la réinjection peut aller jusqu'à 100 % sans s'emballer) et vitesse de
   * la bande qui fluctue (wow lent + flutter rapide, qui module les retards).
   */
  function buildReturnEcho(input) {
    const e = { in: input || ctx.createGain(), hp: ctx.createBiquadFilter(), dL: ctx.createDelay(3), dR: ctx.createDelay(3), fb: ctx.createGain(), tone: ctx.createBiquadFilter(), sat: ctx.createWaveShaper(), merge: ctx.createChannelMerger(2), out: ctx.createGain(), key: '' };
    e.hp.type = 'highpass';
    e.tone.type = 'lowpass';
    e.tone.Q.value = -3.01; // Butterworth, sans pic de résonance : la boucle ne peut pas dépasser sa réinjection
    e.fb.gain.value = 0; // montée douce jusqu'au réglage (applyReturns)
    e.meter = makeMeter();
    // entrée (mono) -> gauche -> droite -> filtre -> saturation -> feedback -> gauche…
    e.in.connect(e.hp).connect(e.dL);
    e.dL.connect(e.dR);
    e.dR.connect(e.tone).connect(e.sat).connect(e.fb).connect(e.dL);
    // wow (0,55 Hz) et flutter (6,3 Hz) : légères variations du retard, donc de la hauteur des répétitions
    e.wow = ctx.createOscillator();
    e.flutter = ctx.createOscillator();
    e.wow.frequency.value = 0.55;
    e.flutter.frequency.value = 6.3;
    e.wowGain = ctx.createGain();
    e.flutterGain = ctx.createGain();
    e.wowGain.gain.value = 0;
    e.flutterGain.gain.value = 0;
    e.wow.connect(e.wowGain);
    e.flutter.connect(e.flutterGain);
    [e.wowGain, e.flutterGain].forEach((g) => {
      g.connect(e.dL.delayTime);
      g.connect(e.dR.delayTime);
    });
    e.wow.start();
    e.flutter.start();
    e.dL.connect(e.merge, 0, 0);
    e.dR.connect(e.merge, 0, 1);
    e.merge.connect(e.out).connect(master);
    e.out.connect(e.meter.node);
    return e;
  }
  /** Courbe de saturation de la bande : linéaire au centre, plafonnée (gain 1 à bas niveau). */
  function tapeCurve(drive) {
    const g = 1 + 5 * drive;
    const c = new Float32Array(1025);
    for (let i = 0; i < c.length; i++) {
      const x = (i / (c.length - 1)) * 2 - 1; // entrée du WaveShaper : −1 … 1
      c[i] = Math.tanh(g * x) / g;
    }
    return c;
  }
  /**
   * « Cosmos » : reverb algorithmique longue (js/space-dsp.js), avec gel et shimmer.
   * envoi -> pré-délai -> reverb (AudioWorklet, branchée dès que le module est chargé) -> passe-haut -> passe-bas -> retour.
   */
  function buildReturnSpace() {
    const r = { in: ctx.createGain(), pre: ctx.createDelay(0.5), node: null, hp: ctx.createBiquadFilter(), lp: ctx.createBiquadFilter(), out: ctx.createGain() };
    r.hp.type = 'highpass';
    r.lp.type = 'lowpass';
    r.in.connect(r.pre);
    r.hp.connect(r.lp).connect(r.out).connect(master);
    r.meter = makeMeter();
    r.out.connect(r.meter.node);
    if (SS.space) {
      const own = ctx;
      SS.space
        .load(own)
        .then(() => {
          if (ctx !== own || r.node) return;
          r.node = watchNode(SS.space.create(own), { label: 'Reverb Cosmos', area: 'returns', ret: 'space' });
          r.pre.connect(r.node).connect(r.hp);
          if (rerouted()) routeReturns();
          if (lastMasterProject) applyReturns(lastMasterProject);
        })
        .catch(() => {});
    }
    return r;
  }
  function ensureReturns() {
    if (!returns) {
      returns = { plate: buildReturnReverb(), hall: buildReturnReverb(), echo: buildReturnEcho(), space: buildReturnSpace() };
      if (rerouted()) routeReturns();
    }
    return returns;
  }
  /** Règle les bus partagés du projet (durées, filtres, temps de l'écho selon le tempo). */
  function applyReturns(project) {
    if (!ctx || !returns) return;
    const rp = relievedReturns(SS.returnParams(project));
    const now = ctx.currentTime;
    const ramp = (param, v) => param.setTargetAtTime(v, now, 0.03);
    for (const k of ['plate', 'hall']) {
      const r = returns[k];
      const p = rp[k];
      ramp(r.pre.delayTime, p.predelay);
      ramp(r.hp.frequency, p.hp);
      ramp(r.lp.frequency, p.lp);
      ramp(r.out.gain, 2.2 * p.level); // compense le niveau de l'IR filtrée
      const key = p.size.toFixed(2);
      if (r.key !== key) {
        r.conv.buffer = impulse(p.size, 20000);
        r.key = key;
      }
    }
    const e = returns.echo;
    const p = rp.echo;
    const t = SS.delaySeconds({ delayTime: p.time }, SS.tempoOf(project));
    ramp(e.dL.delayTime, t);
    ramp(e.dR.delayTime, t);
    ramp(e.fb.gain, Math.min(0.9, p.feedback));
    ramp(e.hp.frequency, p.hp);
    ramp(e.tone.frequency, p.lp);
    ramp(e.out.gain, p.level);
    ramp(e.wowGain.gain, p.wow * Math.min(0.006, t * 0.02)); // jusqu'à ±6 ms
    ramp(e.flutterGain.gain, p.wow * 0.0004);
    const key = p.drive.toFixed(2);
    if (e.key !== key) {
      e.sat.curve = tapeCurve(p.drive);
      e.key = key;
    }
    // Cosmos
    const sp = returns.space;
    const q = rp.space;
    ramp(sp.pre.delayTime, q.predelay);
    ramp(sp.hp.frequency, q.hp);
    ramp(sp.lp.frequency, q.lp);
    ramp(sp.out.gain, 1.6 * q.level);
    if (sp.node) {
      const P = (n) => sp.node.parameters.get(n);
      P('decay').setValueAtTime(q.decay, now);
      P('size').setValueAtTime(q.size, now);
      P('damp').setValueAtTime(q.damp, now);
      P('mod').setValueAtTime(q.mod, now);
      P('shimmer').setValueAtTime(q.shimmer, now);
      P('freeze').setValueAtTime(q.freeze ? 1 : 0, now);
    }
  }

  /** Applique les réglages de console d'une piste (EQ, comp, limiteur, panoramique). */
  function applyMix(track) {
    if (!ctx || !track || !track.id) return;
    const b = buses.get(track.id);
    if (!b) return;
    const m = SS.mixParams(track);
    applyStrip(b.strip, m);
    b.pan.pan.setTargetAtTime(m.pan, ctx.currentTime, 0.015);
  }

  /** Tranche Master : fader + EQ / comp / limiteur, puis mastering. */
  /**
   * Écoutes de contrôle (musique de film, js/band.js) : mono (la sortie mélange gauche et droite) et faible volume
   * (−20 dB au fader du Master). Elles ne touchent ni au projet ni aux exports.
   */
  const MONITOR_LOW = 0.1;
  const monitor = { mono: false, low: false };
  let masterVol = 0.8;
  function setMonitor(o = {}) {
    Object.assign(monitor, o);
    if (!ctx) return { ...monitor };
    try {
      ctx.destination.channelCount = monitor.mono ? 1 : Math.min(2, ctx.destination.maxChannelCount || 2);
      ctx.destination.channelCountMode = 'explicit';
      ctx.destination.channelInterpretation = 'speakers';
    } catch (e) {
      /* sortie qui refuse le mono */
    }
    masterFader.gain.setTargetAtTime(masterVol * (monitor.low ? MONITOR_LOW : 1), ctx.currentTime, 0.015);
    return { ...monitor };
  }
  function applyMaster(project) {
    if (!ctx) {
      pendingMaster = project;
      return;
    }
    const mp = SS.masterParams(project);
    applyMasterEffects(mp.effects);
    applyStrip(masterStrip, mp.mix);
    masterVol = mp.volume;
    masterFader.gain.setTargetAtTime(mp.volume * (monitor.low ? MONITOR_LOW : 1), ctx.currentTime, 0.015);
    applyMastering(project);
    applyReturns(project);
  }
  function applyMastering(project) {
    lastMasterProject = project;
    if (!masterProc) return;
    const m = SS.masterParams(project).mastering;
    const P = (n) => masterProc.parameters.get(n);
    const now = ctx.currentTime;
    P('active').setValueAtTime(m.on ? 1 : 0, now);
    P('drive').setTargetAtTime(m.drive, now, 0.02);
    P('ceiling').setValueAtTime(m.ceiling, now);
    P('width').setTargetAtTime(m.width, now, 0.02);
    P('mono').setValueAtTime(m.mono, now);
    P('release').setValueAtTime(m.release, now);
    P('clip').setValueAtTime(m.clip, now);
  }

  /**
   * La chaîne du Master (tranche, volume, mastering) dans un autre contexte, sans effets : un son déjà calculé passe
   * dedans sans refaire la chanson (js/phonefinish.js). Rend { input, output }.
   */
  async function masterChain(ac, master) {
    const mp = SS.masterParams({ master });
    await SS.mastering.load(ac);
    const st = makeStrip(ac);
    applyStrip(st, mp.mix, ac);
    const vol = ac.createGain();
    vol.gain.value = mp.volume;
    st.stages.nodes.reduce((a, n) => a.connect(n), st.entry).connect(vol);
    if (!mp.mastering.on) return { input: st.entry, output: vol };
    const proc = SS.mastering.create(ac);
    ['drive', 'ceiling', 'width', 'mono', 'release', 'clip'].forEach((n) => (proc.parameters.get(n).value = mp.mastering[n]));
    vol.connect(proc);
    return { input: st.entry, output: proc };
  }

  /** Effets créatifs avant l'EQ, la compression et les limiteurs du Master. */
  function applyMasterEffects(value) {
    const e = SS.cleanMasterEffects(value);
    if (!masterEffects && !e.on) return; // anciens projets : trajet audio inchangé
    if (!masterEffects) {
      const stage = (input, effect) => {
        const dry = ctx.createGain(), wet = ctx.createGain(), out = ctx.createGain();
        dry.gain.value = 1; wet.gain.value = 0;
        input.connect(dry).connect(out);
        input.connect(effect.input || effect);
        (effect.output || effect).connect(wet).connect(out);
        return { dry, wet, out };
      };
      const sat = ctx.createWaveShaper();
      sat.oversample = '4x';
      const curve = new Float32Array(8193);
      for (let i = 0; i < curve.length; i++) { const x = i / (curve.length - 1) * 2 - 1; curve[i] = Math.tanh(2 * x) / 2; }
      sat.curve = curve;
      const saturation = stage(master, sat);
      const chorusBus = { input: ctx.createGain(), pre: ctx.createGain() };
      buildChorus(chorusBus);
      chorusBus.chorus.dry.gain.value = 0;
      chorusBus.chorus.wet.gain.value = 1;
      chorusBus.chorus.lfo.frequency.value = 0.35;
      chorusBus.chorus.modL.gain.value = 0.0015;
      chorusBus.chorus.modR.gain.value = -0.0015;
      const chorus = stage(saturation.out, { input: chorusBus.input, output: chorusBus.pre });
      const highpass = ctx.createBiquadFilter(); highpass.type = 'highpass'; highpass.frequency.value = 180;
      const conv = ctx.createConvolver(); conv.buffer = impulse(0.7, 5500);
      highpass.connect(conv);
      const reverb = stage(chorus.out, { input: highpass, output: conv });
      reverb.impulse = conv;
      reverb.highpass = highpass;
      master.disconnect(masterStrip.entry);
      reverb.out.connect(masterStrip.entry);
      masterEffects = { saturation, chorus, reverb };
      if (rerouted()) route();
    }
    for (const [name, stage] of Object.entries(masterEffects)) {
      const amount = e.on && e[name].on ? (name === 'saturation' ? e[name].amount : e[name].mix) : 0;
      stage.wet.gain.setTargetAtTime(amount, ctx.currentTime, 0.02);
      stage.dry.gain.setTargetAtTime(1 - amount, ctx.currentTime, 0.02);
    }
  }
  /** Remet à zéro la mesure du volume intégré (au lancement de la lecture). */
  function resetLoudness() {
    if (masterProc) masterProc.port.postMessage('reset');
    loudness = null;
  }

  /** Niveaux pour la console : { peak, rms, gr: {comp, lim} } en linéaire / dB. */
  function levels(id) {
    if (!ctx) return null;
    if (id === '__master') {
      const l = readMeter(masterMeter);
      return { ...l, gr: { comp: masterStrip.comp.reduction, lim: masterStrip.lim.reduction }, loudness };
    }
    const b = buses.get(id);
    if (!b) return null;
    const l = readMeter(b.meter);
    return { ...l, gr: { comp: b.strip.comp.reduction, lim: b.strip.lim.reduction } };
  }
  /**
   * Points d'écoute de l'Auto Mix (js/automix-listen.js) : la sortie de chaque piste (après le sidechain, avant
   * les envois), le Master avant le mastering (après la tranche et le fader) et la sortie finale.
   */
  function taps() {
    if (!ctx) return null;
    const tracks = new Map();
    const inputs = new Map(); // entrée de la tranche (avant égaliseur, compresseur et fader) : crête et dynamique du son
    buses.forEach((b, id) => {
      tracks.set(id, b.duck);
      inputs.set(id, b.strip.entry);
    });
    return { ctx, tracks, inputs, pre: masterFader, post: masterProc || masterFader };
  }
  function setTrackGain(track, value) {
    if (!ctx) return;
    bus(track);
    buses.get(track.id).input.gain.setTargetAtTime(value, ctx.currentTime, 0.01);
  }
  function removeTrack(id) {
    const b = buses.get(id);
    if (b) {
      b.strip.out.disconnect();
      b.input.disconnect();
      b.pre.disconnect();
      if (b.chorus) b.chorus.lfo.stop();
      disposeMod(b.phaser);
      disposeMod(b.flanger);
      if (b.tilt) [b.tilt.in, b.tilt.out].forEach((n) => n.disconnect());
      b.pan.disconnect();
      if (b.delay) b.delay.tone.disconnect(); // coupe la boucle de feedback
      if (b.reverb) b.reverb.out.disconnect();
      if (b.sends) Object.values(b.sends).forEach((g) => g.disconnect());
      if (b.auto) [b.auto.vol, b.auto.reverb, b.auto.echo, b.auto.space].forEach((g) => g.disconnect());
    }
    buses.delete(id);
    regroupLat(); // c'était peut-être la piste la plus en retard
    glides.delete(id);
    if (SS.juno) SS.juno.remove(id);
    if (SS.ambient) SS.ambient.remove(id);
    if (SS.sampler) SS.sampler.remove(id);
  }

  /* ---- Chorus : deux lignes à retard modulées en opposition (gauche / droite) ---- */
  function buildChorus(b) {
    const c = {};
    c.dry = ctx.createGain();
    c.wet = ctx.createGain();
    c.dL = ctx.createDelay(0.05);
    c.dR = ctx.createDelay(0.05);
    c.dL.delayTime.value = c.dR.delayTime.value = 0.02;
    c.merge = ctx.createChannelMerger(2);
    c.lfo = ctx.createOscillator();
    c.lfo.type = 'sine';
    c.modL = ctx.createGain();
    c.modR = ctx.createGain();
    c.lfo.connect(c.modL).connect(c.dL.delayTime);
    c.lfo.connect(c.modR).connect(c.dR.delayTime);
    c.lfo.start();
    b.input.disconnect();
    b.input.connect(c.dry).connect(b.pre);
    b.input.connect(c.dL).connect(c.merge, 0, 0);
    b.input.connect(c.dR).connect(c.merge, 0, 1);
    c.merge.connect(c.wet).connect(b.pre);
    b.chorus = c;
  }

  /*
   * ---- Phaser et flanger : insérés entre le panoramique et le fader, seulement s'ils sont allumés ----
   * Phaser : N passe-tout en série dont la fréquence balaie autour du centre (LFO), réinjection par un retard d'un
   * bloc (une boucle sans retard est muette en Web Audio), mélange au son direct : des creux qui se déplacent.
   * Flanger : une copie retardée de 0,5 à 10 ms dont le retard bouge (LFO triangle), avec réinjection ±.
   * Éteint, l'étage est arrêté et débranché (un module éteint ne calcule rien).
   */
  function buildPhaser(stages) {
    const p = { stages, in: ctx.createGain(), out: ctx.createGain(), dry: ctx.createGain(), wet: ctx.createGain(), fb: ctx.createGain(), fbd: ctx.createDelay(0.01), lfo: ctx.createOscillator(), amt: ctx.createGain(), base: ctx.createConstantSource(), aps: [], depth: 0 };
    for (let i = 0; i < stages; i++) {
      const a = ctx.createBiquadFilter();
      a.type = 'allpass';
      a.Q.value = 0.5;
      a.frequency.value = 0;
      p.base.connect(a.frequency);
      p.amt.connect(a.frequency);
      if (i) p.aps[i - 1].connect(a);
      p.aps.push(a);
    }
    p.wet.gain.value = 0;
    p.amt.gain.value = 0;
    p.base.offset.value = 700;
    p.fbd.delayTime.value = 128 / ctx.sampleRate;
    p.in.connect(p.dry).connect(p.out);
    p.in.connect(p.aps[0]);
    p.aps[stages - 1].connect(p.wet).connect(p.out);
    p.aps[stages - 1].connect(p.fb).connect(p.fbd).connect(p.aps[0]);
    p.lfo.connect(p.amt);
    p.lfo.start();
    p.base.start();
    return p;
  }
  function buildFlanger() {
    const l = { in: ctx.createGain(), out: ctx.createGain(), dry: ctx.createGain(), wet: ctx.createGain(), d: ctx.createDelay(0.05), fb: ctx.createGain(), lfo: ctx.createOscillator(), amt: ctx.createGain(), depth: 0 };
    l.lfo.type = 'triangle';
    l.wet.gain.value = 0;
    l.fb.gain.value = 0;
    l.amt.gain.value = 0;
    l.d.delayTime.value = 0.0035;
    l.in.connect(l.dry).connect(l.out);
    l.in.connect(l.d).connect(l.wet).connect(l.out);
    l.d.connect(l.fb).connect(l.d);
    l.lfo.connect(l.amt).connect(l.d.delayTime);
    l.lfo.start();
    return l;
  }
  /*
   * ---- Distorsion de piste : première étape après le panoramique, seulement si elle est allumée ----
   * Quatre courbes (Douce = tanh, Dure = écrêtage net, Fuzz = asymétrique très poussée, Bits = amplitude en
   * marches d'escalier), un passe-bas « Ton » après la saturation, et un gain de rattrapage calculé avec la courbe
   * pour que le volume reste à peu près le même quand on monte la quantité. Mélange au son direct (Mix).
   */
  const distCurves = new Map();
  function distCurve(mode, drive) {
    const key = mode + ':' + Math.round(drive * 50);
    if (!distCurves.has(key)) {
      const n = 2048;
      const c = new Float32Array(n);
      const a = Math.round(drive * 50) / 50;
      const f = (x) => {
        if (mode === 'soft') return Math.tanh(x * (1 + a * 5)) / Math.tanh(1 + a * 5);
        if (mode === 'fuzz') {
          const k = x * (1 + a * 40);
          return Math.tanh(k + 0.35 * Math.abs(k)) * 0.9 - 0.1 * Math.tanh(Math.abs(k));
        }
        if (mode === 'bits') {
          const steps = Math.max(2, Math.round(24 - a * 21));
          return Math.round(Math.tanh(x * (1.5 + a * 2)) * steps) / steps;
        }
        return Math.max(-1, Math.min(1, x * (1 + a * 18))); // hard
      };
      for (let i = 0; i < n; i++) c[i] = f((i / (n - 1)) * 2 - 1);
      // rattrapage : rapport des niveaux efficaces d'une sinusoïde à −6 dB avant et après la courbe
      let si = 0, so = 0;
      for (let i = 0; i < 512; i++) {
        const x = 0.5 * Math.sin((2 * Math.PI * i) / 512);
        const y = f(x);
        si += x * x;
        so += y * y;
      }
      distCurves.set(key, { curve: c, makeup: Math.min(1.5, Math.sqrt(si / Math.max(1e-6, so))) });
    }
    return distCurves.get(key);
  }
  function buildDist() {
    const d = { in: ctx.createGain(), out: ctx.createGain(), dry: ctx.createGain(), wet: ctx.createGain(), ws: ctx.createWaveShaper(), tone: ctx.createBiquadFilter(), hp: ctx.createBiquadFilter(), key: '' };
    d.ws.oversample = '2x';
    d.tone.type = 'lowpass';
    d.tone.Q.value = 0.7;
    d.hp.type = 'highpass';
    d.hp.frequency.value = 25; // retire la composante continue de la fuzz asymétrique
    d.wet.gain.value = 0;
    d.in.connect(d.dry).connect(d.out);
    d.in.connect(d.ws).connect(d.hp).connect(d.tone).connect(d.wet).connect(d.out);
    return d;
  }
  function disposeDist(d) {
    if (!d) return;
    [d.in, d.out, d.ws, d.hp, d.tone, d.wet, d.dry].forEach((n) => n.disconnect());
  }
  function disposeMod(m) {
    if (!m) return;
    try {
      m.lfo.stop();
      if (m.base) m.base.stop();
    } catch (e) {
      /* déjà arrêté */
    }
    [m.in, m.out, m.fb, m.lfo].forEach((n) => n.disconnect());
  }
  /** panoramique -> [distorsion] -> [filtre du téléphone penché] -> [phaser] -> [flanger] -> fader */
  function wireMod(b) {
    b.pan.disconnect();
    let prev = b.pan;
    for (const m of [b.dist, b.tilt, b.phaser, b.flanger]) {
      if (!m) continue;
      m.out.disconnect();
      prev.connect(m.in);
      prev = m.out;
    }
    prev.connect(b.input);
  }
  const barBeats = () => {
    const ts = lastMasterProject && lastMasterProject.timeSig;
    return ts ? ts[0] * (4 / ts[1]) : 4;
  };
  /** Profondeur du balayage × `factor` (automation par temps « Mouvement », console Live). */
  function applyMov(b, factor, at) {
    b.movNow = factor;
    for (const m of [b.phaser, b.flanger]) if (m) m.amt.gain.setTargetAtTime(Math.min(m.max, m.depth * factor), at, 0.03);
  }

  /* ---- Delay : écho synchronisé au tempo, feedback adouci par un filtre ---- */
  function buildDelay(b) {
    const d = {};
    d.send = ctx.createGain();
    d.node = ctx.createDelay(3);
    d.fb = ctx.createGain();
    d.tone = ctx.createBiquadFilter();
    d.tone.type = 'lowpass';
    d.tone.frequency.value = 5000;
    // Butterworth (Q −3 dB) : sans pic de résonance, le gain de la boucle reste sous la réinjection (< 1).
    // Avec le Q par défaut (+1 dB), les répétitions s'emballaient dès 80 % de feedback : grésillement,
    // puis valeurs infinies qui coupaient tout le son.
    d.tone.Q.value = -3.01;
    d.meter = makeMeter();
    d.send.gain.value = 0; // montée douce jusqu'au réglage (applyFx)
    d.fb.gain.value = 0;
    b.duck.connect(d.send).connect(d.node);
    d.node.connect(d.tone).connect(d.fb).connect(d.node);
    // place des répétitions dans le champ stéréo (fx.delayPan) : le son à gauche, l'écho à droite (I Feel Love)
    d.pan = ctx.createStereoPanner();
    d.tone.connect(d.pan);
    d.pan.connect(master);
    d.tone.connect(d.meter.node);
    b.delay = d;
  }

  /* ---- Reverb : réponse impulsionnelle générée (bruit à décroissance exponentielle, filtré) ---- */
  const irCache = new Map();
  function impulse(size, lp) {
    const key = size.toFixed(2) + ':' + Math.round(lp);
    if (irCache.has(key)) return irCache.get(key);
    const rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * size));
    const buf = ctx.createBuffer(2, len, rate);
    const a = Math.exp((-2 * Math.PI * lp) / rate); // filtre passe-bas à un pôle (amortissement)
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let y = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.2) * Math.exp((-3 * i) / len);
        y = (1 - a) * (Math.random() * 2 - 1) + a * y;
        data[i] = y * env;
      }
    }
    if (irCache.size > 24) irCache.clear();
    irCache.set(key, buf);
    return buf;
  }
  function buildReverb(b) {
    const r = {};
    r.send = ctx.createGain();
    r.conv = ctx.createConvolver();
    r.out = ctx.createGain();
    r.out.gain.value = 2.2; // compense le niveau de l'IR filtrée
    r.meter = makeMeter();
    b.duck.connect(r.send).connect(r.conv).connect(r.out).connect(master);
    r.out.connect(r.meter.node);
    b.reverb = r;
  }

  /** Applique (en douceur) les réglages d'effets d'une piste. */
  function applyFx(track) {
    if (!ctx || !track || !track.id) return;
    const b = buses.get(track.id);
    if (!b) return;
    // mode allégé : effets à zéro (aucun nouvel étage créé), le projet garde ses réglages
    // mode Diagnostic : effets de cette piste raccourcis ou coupés (allègements ciblés, réglages intacts)
    const f = light ? { ...SS.fxParams(track), ...LIGHT_FX } : relievedFx(track.id, SS.fxParams(track));
    const now = ctx.currentTime;
    const ramp = (param, v) => param.setTargetAtTime(v, now, 0.03);

    if (f.chorus > 0 || b.chorus) {
      if (!b.chorus) buildChorus(b);
      const c = b.chorus;
      ramp(c.wet.gain, f.chorus);
      ramp(c.dry.gain, 1 - f.chorus * 0.45);
      ramp(c.lfo.frequency, f.chorusRate);
      const depth = 0.0005 + f.chorusDepth * 0.0075; // jusqu'à ±8 ms
      ramp(c.modL.gain, depth);
      ramp(c.modR.gain, -depth);
    }
    // phaser et flanger : créés à l'allumage, arrêtés et débranchés à l'extinction
    let rewire = false;
    const stages = SS.PHASER_STAGES.includes(f.phaserStages) ? f.phaserStages : 6;
    if (f.phaser > 0 && (!b.phaser || b.phaser.stages !== stages)) {
      disposeMod(b.phaser);
      b.phaser = buildPhaser(stages);
      rewire = true;
    } else if (!(f.phaser > 0) && b.phaser) {
      disposeMod(b.phaser);
      b.phaser = null;
      rewire = true;
    }
    if (f.flanger > 0 && !b.flanger) {
      b.flanger = buildFlanger();
      rewire = true;
    } else if (!(f.flanger > 0) && b.flanger) {
      disposeMod(b.flanger);
      b.flanger = null;
      rewire = true;
    }
    if (f.dist > 0 && !b.dist) {
      b.dist = buildDist();
      rewire = true;
    } else if (!(f.dist > 0) && b.dist) {
      disposeDist(b.dist);
      b.dist = null;
      rewire = true;
    }
    if (rewire) wireMod(b);
    if (b.dist) {
      const d = b.dist;
      const mode = SS.DIST_MODES.some((m) => m.id === f.distMode) ? f.distMode : 'hard';
      const dc = distCurve(mode, Math.max(0, Math.min(1, f.distDrive)));
      const key = mode + ':' + Math.round(f.distDrive * 50);
      if (d.key !== key) {
        d.ws.curve = dc.curve;
        d.key = key;
      }
      const mix = Math.max(0, Math.min(1, f.dist));
      ramp(d.wet.gain, mix * dc.makeup);
      ramp(d.dry.gain, 1 - mix);
      ramp(d.tone.frequency, Math.max(300, Math.min(20000, f.distTone)));
    }
    const mov = b.movNow == null ? 1 : b.movNow;
    if (b.phaser) {
      const p = b.phaser;
      const c = Math.max(100, Math.min(8000, f.phaserCenter));
      ramp(p.wet.gain, f.phaser);
      ramp(p.dry.gain, 1 - f.phaser * 0.5);
      ramp(p.base.offset, c);
      ramp(p.lfo.frequency, SS.modRate(f.phaserRate, f.phaserSync, currentTempo, barBeats()));
      ramp(p.fb.gain, Math.min(0.9, f.phaserFb) * 0.9);
      p.depth = c * 0.9 * Math.max(0, Math.min(1, f.phaserDepth));
      p.max = c * 0.95; // la fréquence des passe-tout reste positive, même avec « Mouvement » ×2
      ramp(p.amt.gain, Math.min(p.max, p.depth * mov));
    }
    if (b.flanger) {
      const l = b.flanger;
      const d = Math.max(0.5, Math.min(10, f.flangerDelay)) / 1000;
      ramp(l.wet.gain, f.flanger);
      ramp(l.dry.gain, 1 - f.flanger * 0.3);
      ramp(l.d.delayTime, d);
      ramp(l.lfo.frequency, SS.modRate(f.flangerRate, f.flangerSync, currentTempo, barBeats()));
      ramp(l.fb.gain, Math.max(-0.9, Math.min(0.9, f.flangerFb)));
      l.depth = d * 0.95 * Math.max(0, Math.min(1, f.flangerDepth));
      l.max = d * 0.98; // le retard reste positif
      ramp(l.amt.gain, Math.min(l.max, l.depth * mov));
    }
    if (f.delay > 0 || b.delay) {
      if (!b.delay) buildDelay(b);
      ramp(b.delay.send.gain, f.delay);
      ramp(b.delay.fb.gain, Math.min(0.92, f.delayFeedback));
      ramp(b.delay.node.delayTime, SS.delaySeconds(f, currentTempo));
      ramp(b.delay.pan.pan, Math.max(-1, Math.min(1, f.delayPan || 0)));
    }
    // envois vers les bus partagés (post-fader, après le sidechain)
    for (const [key, name] of [['sendPlate', 'plate'], ['sendHall', 'hall'], ['sendEcho', 'echo'], ['sendSpace', 'space']]) {
      if (!(f[key] > 0) && !(b.sends && b.sends[name])) continue;
      const rs = ensureReturns();
      if (!b.sends) b.sends = {};
      if (!b.sends[name]) {
        b.sends[name] = ctx.createGain();
        b.duck.connect(b.sends[name]).connect(rs[name].in);
        if (lastMasterProject) applyReturns(lastMasterProject);
      }
      ramp(b.sends[name].gain, f[key] || 0);
    }
    if (f.room > 0 || b.reverb) {
      if (!b.reverb) buildReverb(b);
      const r = b.reverb;
      ramp(r.send.gain, f.room);
      const key = f.roomSize.toFixed(2) + ':' + Math.round(f.roomLp);
      if (f.room > 0 && r.key !== key) {
        r.conv.buffer = impulse(f.roomSize, f.roomLp);
        r.key = key;
      }
    }
  }

  /** Recalcule les effets de toutes les pistes (ex. temps du delay après un changement de tempo). */
  function applyAllFx(project) {
    currentTempo = SS.tempoOf(project); // tempo de la scène en cours (fiche Scène), sinon celui de la chanson
    applyMaster(project);
    if (!ctx) return;
    project.tracks.forEach((t) => {
      if (buses.has(t.id)) {
        applyFx(t);
        applyMix(t);
      }
    });
  }

  /* ---------------- Voix ---------------- */

  const voices = new Set();
  let tapId = null; // rendu « Figer » : piste enregistrée avant sa tranche (le Master se tait)
  /** `done` (facultatif) : appelé quand la voix est finie, pour libérer ses nœuds (filtre ladder / SEM). */
  function register(sources, gain, done) {
    const v = { sources, gain };
    voices.add(v);
    sources[0].onended = () => {
      voices.delete(v);
      if (done) done();
    };
  }
  function silenceAll() {
    if (!ctx) return;
    if (SS.juno) SS.juno.allOff();
    if (SS.ambient) SS.ambient.stopAll();
    if (SS.sampler) SS.sampler.stopAll();
    const now = ctx.currentTime;
    // les pistes « sidechainées » reviennent à plein volume
    buses.forEach((b) => {
      b.duck.gain.cancelScheduledValues(now);
      b.duck.gain.setValueAtTime(1, now);
    });
    voices.forEach((v) => {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0, now, 0.01);
        v.sources.forEach((s) => s.stop(now + 0.06));
      } catch (e) {
        /* déjà arrêtée */
      }
    });
    voices.clear();
    glides.clear();
    frozenSrc.clear();
  }

  const velGain = (v) => Math.pow(Math.max(0, Math.min(1, v)), 1.4);

  // banque par niveaux : l'enregistrement porte déjà une partie de la nuance, le gain en fait moins
  const drumGain = (track, vel) => (layered(track) ? Math.pow(Math.max(0, Math.min(1, vel)), 0.8) : velGain(vel));

  /** Coup de batterie ; `direct` : joué en direct (pad, touche), il sort sans le retard de la tranche (voir directHit). */
  async function playDrum(track, time, vel, dest, direct = false) {
    const url = await drumUrl(track, vel);
    if (!url) return;
    const entry = drumEntry(track, url);
    if (!entry.buffer) return; // pas encore chargé : on saute ce coup
    if (direct && playDirect(track, entry, vel)) return;
    const src = ctx.createBufferSource();
    src.buffer = entry.buffer;
    if (entry.detune) src.detune.value = entry.detune;
    const g = ctx.createGain();
    g.gain.value = drumGain(track, vel);
    src.connect(g).connect(dest || bus(track));
    src.start(Math.max(time, ctx.currentTime), leadOf(entry.buffer));
    register([src], g);
  }

  /*
   * Coup direct : la tranche d'une piste de batterie (compresseur, limiteur-écrêteur, calage sur la piste la plus en
   * retard) retarde le son de 6 à 16 ms, à cause de l'anticipation des compresseurs Web Audio. Pour un pad touché, on
   * joue l'échantillon déjà passé par une copie de la tranche (rendu hors temps réel, mêmes réglages, même force à 1/16
   * près), retard retiré, branché juste après la tranche : même son, sans attente. Le premier coup d'une force
   * passe par la tranche le temps du calcul (quelques ms), les suivants sont directs. Seule différence : deux coups
   * rapprochés ne se compressent pas l'un l'autre.
   */
  const DIRECT_STEPS = 16;
  const DIRECT_MAX = 48000 * 90; // images gardées en tout (≈ 90 s de son, 17 Mo en mono) ; au-delà, les plus anciennes partent
  const directCache = new Map(); // échantillon -> (force et réglage de tranche -> { buffer })
  let directFrames = 0;
  /** Retard de la tranche d'une piste (s) : ses modules qui anticipent et son calage ; null si inconnu. */
  function stripDelay(st) {
    if (!stripLat) return null;
    if (st.bypass) return 0;
    return ownLat(st) + (st.latency && st.wantLat > 0 ? alignedLat(st) : 0);
  }
  function playDirect(track, entry, vel) {
    const b = track.id ? buses.get(track.id) : null;
    if (!b || !b.strip.stages || !b.strip.stages.nodes.length || b.strip.wantLinks) return false;
    const lat = stripDelay(b.strip);
    if (!lat || typeof OfflineAudioContext === 'undefined' || ctx instanceof OfflineAudioContext) return false;
    const q = Math.max(1, Math.round(Math.max(0, Math.min(1, vel)) * DIRECT_STEPS)) / DIRECT_STEPS;
    const hit = directHit(track, entry, q);
    if (!hit) {
      // premier coup sur ce son : il passe par la tranche ; toutes les forces se calculent ensuite, une à une, quand
      // la page a le temps (chaque calcul prend quelques ms : jamais pendant un coup)
      const order = [q, ...Array.from({ length: DIRECT_STEPS }, (_, k) => (k + 1) / DIRECT_STEPS).filter((x) => x !== q)];
      order.forEach((x) => directWarm.push(() => directHit(track, entry, x, true)));
      directPump();
      return false;
    }
    if (!hit.buffer) return false;
    const src = ctx.createBufferSource();
    src.buffer = hit.buffer;
    const g = ctx.createGain();
    g.gain.value = drumGain(track, vel) / drumGain(track, q); // l'écart de force qui reste, après la tranche
    src.connect(g).connect(b.pan);
    src.start(ctx.currentTime);
    register([src], g);
    return true;
  }
  /** Prépare d'avance les coups directs d'une piste de batterie (pads affichés) : même le premier coup est direct. */
  async function warmDirect(track) {
    if (!ctx || !track || track.type !== 'drum' || !track.id) return;
    const m = SS.mixParams(track);
    if (!m.comp.on && !m.lim.on) return; // sans compresseur ni limiteur, le coup passe déjà sans attendre
    await measureStripLatency();
    const b = buses.get(track.id) || (bus(track), buses.get(track.id));
    if (!b || !b.strip.stages || !b.strip.stages.nodes.length || !stripDelay(b.strip)) return; // tranche sans retard
    for (let k = 1; k <= DIRECT_STEPS; k++) {
      const q = k / DIRECT_STEPS;
      const url = await drumUrl(track, q);
      if (!url) return;
      const entry = drumEntry(track, url);
      await entry.promise;
      if (entry.buffer) directWarm.push(() => directHit(track, entry, q, true));
    }
    directPump();
  }
  const directWarm = [];
  let directBusy = false;
  function directPump() {
    if (directBusy || !directWarm.length) return;
    directBusy = true;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 30));
    idle(() => {
      directBusy = false;
      const job = directWarm.shift();
      if (job) job();
      directPump();
    }, { timeout: 200 });
  }
  /** L'échantillon passé par la tranche de la piste, à la force q ; `make` : le calcule s'il manque (sinon null). */
  function directHit(track, entry, q, make = false) {
    const m = SS.mixParams(track);
    const key = JSON.stringify([q, entry.detune || 0, m.eq, m.vcf || null, m.comp, m.lim]);
    let byKey = directCache.get(entry.buffer) || new Map();
    directCache.delete(entry.buffer);
    directCache.set(entry.buffer, byKey); // le dernier son joué passe en fin de liste : le plus ancien partira d'abord
    let hit = byKey.get(key);
    if (hit || !make) return hit || null;
    hit = { buffer: null };
    byKey.set(key, hit);
    const buf = entry.buffer;
    const sr = ctx.sampleRate;
    const PRE = 0.1; // les réglages de la tranche glissent vers leur valeur (15 ms) avant le coup
    const lead = leadOf(buf);
    const rate = Math.pow(2, (entry.detune || 0) / 1200);
    try {
      const len = Math.ceil(sr * (PRE + 0.05 + (buf.duration - lead) / rate + 0.03));
      const off = new OfflineAudioContext(buf.numberOfChannels, len, sr);
      const st = makeStrip(off);
      applyStrip(st, m, off);
      const src = off.createBufferSource();
      src.buffer = buf;
      if (entry.detune) src.detune.value = entry.detune;
      const g = off.createGain();
      g.gain.value = drumGain(track, q);
      let last = src.connect(g).connect(st.entry);
      st.stages.nodes.forEach((n) => (last = last.connect(n)));
      last.connect(off.destination);
      src.start(PRE, lead);
      const skip = Math.round(sr * (PRE + ownLat(st)));
      off
        .startRendering()
        .then((out) => {
          if (directCache.get(buf) !== byKey) return; // son retiré entre-temps
          const n = Math.max(1, out.length - skip);
          const res = ctx.createBuffer(out.numberOfChannels, n, sr);
          for (let c = 0; c < out.numberOfChannels; c++) res.copyToChannel(out.getChannelData(c).subarray(skip, skip + n), c);
          hit.buffer = res;
          directFrames += n;
          // trop de coups gardés : les sons calculés les plus anciens laissent leur place
          while (directFrames > DIRECT_MAX && directCache.size > 1) {
            const [first, map] = directCache.entries().next().value;
            map.forEach((h) => (directFrames -= h.buffer ? h.buffer.length : 0));
            directCache.delete(first);
          }
        })
        .catch(() => {});
    } catch (e) {
      /* rendu impossible : les coups passent par la tranche */
    }
    return hit;
  }

  /* Chaîne commune : sources -> filtre (VCF) -> saturation -> ampli (VCA, ADSR) -> panoramique -> sortie */
  const driveCurves = new Map();
  function driveCurve(amount) {
    const k = Math.round(amount * 100);
    if (!driveCurves.has(k)) {
      const n = 1024;
      const c = new Float32Array(n);
      const kk = k * 0.6;
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        c[i] = ((1 + kk) * x) / (1 + kk * Math.abs(x));
      }
      driveCurves.set(k, c);
    }
    return driveCurves.get(k);
  }

  function voiceChain(p, t, dur, vel, dest, level) {
    const attack = Math.max(0.003, p.attack);
    const decay = Math.max(0.005, p.decay);
    const sustain = Math.max(0, Math.min(1, p.sustain));
    const release = Math.max(0.01, p.release);
    const tOff = t + Math.max(dur, attack);

    // VCF : biquad 12 dB, 24 dB, ladder ou SEM (js/filters.js)
    const flt = SS.filters.create(ctx, p);
    const base = Math.max(20, Math.min(20000, p.cutoff));
    const fr = Math.max(0.01, p.frelease ?? p.release);
    const fa = Math.max(0.003, p.fattack ?? p.attack);
    const fRelease = (param, at) => param.setTargetAtTime(base, at, fr / 4);
    flt.freqs.forEach((param) => {
      if (p.env > 0) {
        // enveloppe propre au filtre (lpattack / lpdecay / lpsustain / lprelease)
        const fd = Math.max(0.005, p.fdecay ?? p.decay);
        const fs = Math.max(0, Math.min(1, p.fsustain ?? p.sustain));
        const top = Math.min(20000, base * Math.pow(2, p.env * (0.4 + 0.6 * vel)));
        param.setValueAtTime(base, t);
        param.exponentialRampToValueAtTime(top, t + fa);
        param.setTargetAtTime(base * Math.pow(top / base, fs), t + fa, fd / 3);
        fRelease(param, Math.max(tOff, t + fa));
      } else {
        param.setValueAtTime(base, t);
      }
    });

    // saturation
    let last = flt.output;
    if (p.drive > 0) {
      const ws = ctx.createWaveShaper();
      ws.curve = driveCurve(p.drive);
      ws.oversample = '2x';
      last.connect(ws);
      last = ws;
    }

    // voyelles (formants) : trois passe-bande en parallèle réglés sur la voyelle du moment ; « Ouverture » part de
    // « ou » et glisse vers la voyelle (bouche qui s'ouvre, talkbox)
    const vow = p.vowel ? SS.vowelAt(p.vowel, (t * currentTempo) / 60, p.vowelStep) : null;
    if (vow) {
      const sum = ctx.createGain();
      sum.gain.value = 1.7; // rattrape l'énergie retirée par les passe-bande étroits
      const open = Math.max(0, p.vowelOpen || 0);
      SS.VOWELS[vow].forEach((hz, k) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = [8, 10, 13][k];
        if (open > 0) {
          bp.frequency.setValueAtTime(SS.VOWELS.u[k], t);
          bp.frequency.setTargetAtTime(hz, t + 0.01, open / 3);
        } else bp.frequency.setValueAtTime(hz, t);
        const g = ctx.createGain();
        g.gain.value = [1.4, 1, 0.55][k];
        last.connect(bp).connect(g).connect(sum);
      });
      last = sum;
    }

    // VCA (ADSR)
    const amp = ctx.createGain();
    const peak = velGain(vel) * level * (p.gain ?? 1) * (p.drive > 0 ? 1 - p.drive * 0.4 : 1);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + attack);
    amp.gain.setTargetAtTime(peak * sustain, t + attack, decay / 3);
    // fin de la note : courbe exponentielle (le son tombe vite puis s'éteint) ; sd.relShape 'lin' (Pads du Looper) :
    // le volume baisse régulièrement sur toute la durée du relâchement, par un gain après le VCA
    const lin = p.relShape === 'lin';
    let rel = null;
    if (lin) {
      rel = ctx.createGain();
      rel.gain.setValueAtTime(1, tOff);
      rel.gain.linearRampToValueAtTime(0, tOff + release);
    } else amp.gain.setTargetAtTime(0, tOff, release / 4);
    last.connect(amp);
    if (rel) amp.connect(rel);

    // expression (js/expression.js) : la nuance évolue dans la note (gain après le VCA) et le timbre la suit (filtre)
    let tail = rel || amp;
    const X = p._expr;
    if (X && X.shape && SS.expression) {
      const ex = ctx.createGain();
      const len = Math.max(0.02, tOff - t);
      ex.gain.setValueAtTime(X.shape[0][1], t);
      X.shape.forEach(([x, v], i) => i && ex.gain.linearRampToValueAtTime(v, t + x * len));
      tail.connect(ex);
      tail = ex;
      if (!(p.env > 0) && X.bright && X.bright.ratio < 1) {
        const d = (v) => v * (0.55 + 0.45 * Math.max(0, Math.min(1, vel)));
        const hz = (v) => SS.expression.brightHz(base, X.bright.ratio, d(v));
        const B = X.bright.shape || X.shape; // courbe de volume de la scène (CC 11 importé), sinon la forme de la note
        flt.freqs.forEach((param) => {
          param.cancelScheduledValues(t);
          param.setValueAtTime(hz(B[0][1]), t);
          B.forEach(([x, v], i) => i && param.exponentialRampToValueAtTime(hz(v), t + x * len));
        });
      }
    }

    // LFO vers le volume (trémolo) : gain après le VCA ; LFO vers le pan : panoramique toujours présent
    const lfos = SS.activeLfos ? SS.activeLfos(p) : [];
    let trem = null;
    if (lfos.some((l) => l.dest === 'amp')) {
      trem = ctx.createGain();
      tail.connect(trem);
      tail = trem;
    }

    // panoramique
    let panParam = null;
    if ((p.pan || lfos.some((l) => l.dest === 'pan')) && ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, p.pan || 0));
      panParam = pan.pan;
      tail.connect(pan).connect(dest);
    } else tail.connect(dest);

    const chain = {
      input: flt.input,
      amp,
      flt,
      trem,
      panParam,
      lfos,
      t,
      hooks: [], // fonctions (newEnd, oldEnd) appelées quand une note legato prolonge la voix
      tOff,
      end: tOff + (lin ? release : release * 1.5) + 0.05,
      /**
       * Legato : la note continue jusqu'à `newOff` sans redéclencher les enveloppes.
       * On retire le relâchement prévu (amplitude et filtre) et on le reprogramme plus loin.
       */
      extend(newOff) {
        const oldOff = chain.tOff;
        const oldFOff = Math.max(oldOff, t + fa);
        if (rel) {
          rel.gain.cancelScheduledValues(Math.min(oldOff, newOff));
          rel.gain.setValueAtTime(1, newOff);
          rel.gain.linearRampToValueAtTime(0, newOff + release);
        } else {
          amp.gain.cancelScheduledValues(oldOff);
          amp.gain.setTargetAtTime(0, newOff, release / 4);
        }
        if (p.env > 0)
          flt.freqs.forEach((param) => {
            param.cancelScheduledValues(oldFOff);
            fRelease(param, Math.max(newOff, t + fa));
          });
        chain.tOff = newOff;
        const oldEnd = chain.end;
        chain.end = newOff + (lin ? release : release * 1.5) + 0.05;
        chain.hooks.forEach((h) => h(chain.end, oldEnd));
        return chain.end;
      },
    };
    if (p._bauto) beatAutoVoice(p._bauto, chain, p._track);
    return chain;
  }

  /*
   * Console Live : une note tenue (drone, nappe) suit aussi le geste en cours, pas seulement les notes suivantes.
   * Chaque voix jouée avec l'automation par temps est gardée jusqu'à sa fin ; pendant un geste, une source ajoute
   * à ses filtres l'écart entre la valeur tenue et la courbe de la voix (cents pour le cutoff, Q pour la résonance).
   */
  const heldVoices = new Map(); // trackId → Set de { chain, ba, flt, src: { cut, res } }
  function liveVoices(track, time) {
    const set = heldVoices.get(track.id);
    if (!set || !set.size) return;
    const lv = SS.beatAuto.live.get(track.id) || {};
    for (const v of set) {
      if (v.chain.end < ctx.currentTime) {
        set.delete(v);
        continue;
      }
      if (v.chain.t > time) continue; // la note commence plus tard : elle a déjà la valeur tenue
      for (const k of ['cut', 'res']) {
        const want = lv[k];
        if (want == null && !v.src[k]) continue;
        const cur = v.ba[k] ? v.ba[k](time) : null;
        let off = 0;
        if (want != null) {
          if (k === 'cut') off = (want - (cur == null ? 0 : cur)) * 1200;
          else off = v.flt.qs ? v.flt.qs.reduce((a, q) => a + Math.min(q.max, SS.beatAuto.resQ(q.base, want)) - Math.min(q.max, SS.beatAuto.resQ(q.base, cur == null ? 1 : cur)), 0) / v.flt.qs.length : 0;
        }
        if (!v.src[k]) {
          const params = k === 'cut' ? v.flt.detunes || [] : (v.flt.qs || []).map((q) => q.param);
          if (!params.length) continue;
          const src = ctx.createConstantSource();
          src.offset.value = 0;
          params.forEach((pr) => src.connect(pr));
          src.start(Math.max(time, ctx.currentTime));
          src.stop(v.chain.end + 0.05);
          v.src[k] = src;
        }
        v.src[k].offset.setTargetAtTime(off, Math.max(time, ctx.currentTime), 0.02);
      }
    }
  }

  /*
   * Automation par temps (js/beatauto.js) pendant la note : le cutoff (décalage en cents des filtres) et la résonance
   * suivent la courbe de la chanson, même sur une note tenue. `ba` : { cut(t), res(t) } (temps audio → valeur ou null).
   */
  function beatAutoVoice(ba, chain, trackId) {
    const flt = chain.flt;
    if (trackId && (flt.detunes || flt.qs)) {
      if (!heldVoices.has(trackId)) heldVoices.set(trackId, new Set());
      heldVoices.get(trackId).add({ chain, ba, flt, src: {} });
    }
    const curve = (fn, a, b, map) => {
      const n = Math.max(2, Math.min(2000, Math.ceil((b - a) * 100)));
      const c = new Float32Array(n);
      for (let i = 0; i < n; i++) c[i] = map(fn(a + ((b - a) * i) / (n - 1)));
      return c;
    };
    const follow = (apply) => {
      apply(chain.t, chain.end);
      chain.hooks.push((end, oldEnd) => end > oldEnd && apply(oldEnd + 0.002, end));
    };
    if (ba.cut && flt.detunes && flt.detunes.length) {
      const src = ctx.createConstantSource();
      src.offset.value = 0;
      flt.detunes.forEach((param) => src.connect(param));
      const cents = (v) => (v == null ? 0 : v * 1200);
      src.start(chain.t);
      follow((a, b) => {
        try {
          src.offset.setValueCurveAtTime(curve(ba.cut, a, b, cents), a, b - a);
        } catch (e) {
          /* courbe déjà dépassée : la valeur reste */
        }
        src.stop(b);
      });
    }
    if (ba.res && flt.qs) {
      flt.qs.forEach(({ param, base, max }) => {
        const q = (v) => Math.min(max, SS.beatAuto.resQ(base, v == null ? 1 : v));
        follow((a, b) => {
          try {
            param.setValueCurveAtTime(curve(ba.res, a, b, q), a, b - a);
          } catch (e) {
            /* idem */
          }
        });
      });
    }
  }

  /*
   * Glide / portamento. Le glissement passe par le paramètre `detune` (en cents) des oscillateurs
   * et des lecteurs d'échantillons : la courbe est exponentielle en hauteur, comme le circuit RC
   * du glide d'un Moog (≈ 98 % du chemin parcouru au bout du temps réglé).
   *  - Portamento : chaque nouvelle note part de la hauteur de la précédente.
   *  - Glide legato : seulement si la note précédente est encore tenue (notes liées) ; la voix
   *    existante change de hauteur, sans nouvelle attaque.
   * Mémoire par piste : notes et voix du dernier événement (une par note d'accord).
   */
  const glides = new Map();
  const LEGATO_GAP = 0.035; // écart toléré entre deux notes « liées » (s)
  const SLIDE_TIME = 0.09; // durée d'une note glissée (ev.slide) sur une piste sans glide (s)

  /** Fait glisser la voix vers `midi` à partir de `t` ; `from` : hauteur de départ d'une nouvelle voix. */
  function glideTo(voice, midi, t, time, from = null) {
    const tc = Math.max(0.001, time / 4);
    voice.detunes.forEach(({ param, offset }) => {
      param.cancelScheduledValues(t);
      if (from != null) param.setValueAtTime(offset + (from - voice.baseMidi) * 100, t);
      param.setTargetAtTime(offset + (midi - voice.baseMidi) * 100, t, tc);
    });
    // retards du PWM : proportionnels à la période, ils suivent la hauteur
    (voice.follow || []).forEach(({ param, base }) => {
      param.cancelScheduledValues(t);
      if (from != null) param.setValueAtTime(base * Math.pow(2, -(from - voice.baseMidi) / 12), t);
      param.setTargetAtTime(base * Math.pow(2, -(midi - voice.baseMidi) / 12), t, tc);
    });
  }

  /*
   * Bend de guitare (ev.bend = { amt: tons 0.5 | 1 | 1.5, kind: 'hold' | 'back' | 'vib' }) : la corde poussée
   * pendant que la note sonne. La hauteur passe par le même paramètre detune que le glide. hold : monte après
   * l'attaque et tient ; back : monte, tient, puis redescend sur la fin ; vib : vibrato de plus en plus large.
   */
  const BEND_KINDS = ['hold', 'back', 'vib'];
  function bendCurve(b, dur) {
    const amt = Math.max(0, Math.min(3, +b.amt || 0)); // en tons, 3 au plus
    const kind = BEND_KINDS.includes(b.kind) ? b.kind : 'hold';
    const n = Math.max(8, Math.min(400, Math.round(dur * 120)));
    const c = new Float32Array(n);
    const start = Math.min(dur * 0.25, 0.12); // la note attaque d'abord
    const rise = Math.min(0.14, Math.max(0.04, dur * 0.3)) * Math.max(1, amt / 1.5); // un grand bend se pousse moins vite
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * dur;
      if (kind === 'vib') {
        const depth = (amt > 0 ? Math.min(50, amt * 50) : 30) * Math.min(1, Math.max(0, (x - start) / Math.max(0.05, dur * 0.6)));
        c[i] = depth * Math.sin(2 * Math.PI * 5.5 * Math.max(0, x - start));
        continue;
      }
      const up = Math.min(1, Math.max(0, (x - start) / rise));
      const sm = up * up * (3 - 2 * up); // monte doucement, comme la main qui pousse
      let v = sm;
      if (kind === 'back') {
        const back0 = Math.max(start + rise, dur * 0.7);
        const dn = Math.min(1, Math.max(0, (x - back0) / Math.max(0.04, dur - back0 - 0.01)));
        v = sm * (1 - dn * dn * (3 - 2 * dn));
      }
      c[i] = v * amt * 200; // un ton = 200 cents
    }
    return c;
  }
  function bendVoice(voice, t, dur, b) {
    const curve = bendCurve(b, dur);
    voice.detunes.forEach(({ param, offset }) => {
      try {
        param.cancelScheduledValues(t);
        param.setValueCurveAtTime(curve.map((x) => x + offset), t, dur);
      } catch (e) {
        /* paramètre déjà automatisé (glide en cours) : la note reste droite */
      }
    });
  }
  /**
   * Jeu en direct : la note tenue est poussée de semis demi-tons (0 : relâchée, 6 au plus, soit 3 tons ; négatif : elle
   * descend, pitch d'un clavier MIDI), en un éclair.
   */
  function liveBend(h, semis) {
    const v = h && h.voice;
    if (!ctx || !v || !v.alive || !v.detunes) return;
    const now = ctx.currentTime;
    v.detunes.forEach(({ param, offset }) => {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(offset + Math.max(-6, Math.min(6, semis || 0)) * 100, now, 0.015);
    });
  }

  /**
   * Jeu en direct (téléphone penché, js/phonetilt.js) : vibrato de la note tenue, amt de 0 (droite) à 1 (large, environ
   * un quart de ton de chaque côté). Une oscillation lente (5,5 Hz) branchée sur la hauteur de la voix, arrêtée avec elle.
   */
  function liveVibrato(h, amt) {
    const v = h && h.voice;
    if (!ctx || !v || !v.alive || !v.detunes || !v.detunes.length) return;
    const a = Math.max(0, Math.min(1, amt || 0));
    if (!v.vib) {
      if (!a) return;
      const osc = ctx.createOscillator();
      const depth = ctx.createGain();
      osc.frequency.value = 5.5;
      depth.gain.value = 0;
      osc.connect(depth);
      v.detunes.forEach(({ param }) => depth.connect(param));
      osc.onended = () => depth.disconnect();
      osc.start();
      v.vib = { osc, depth };
    }
    v.vib.depth.gain.setTargetAtTime(a * 45, ctx.currentTime, 0.05);
  }
  /**
   * Jeu en direct (téléphone penché) : couleur du son d'une piste, x de -1 (sourd : passe-bas qui se ferme) à 1
   * (brillant : aigus relevés), 0 le son tel quel. null débranche le filtre (module éteint = débranché).
   * Il se place entre le panoramique et le fader, avant le phaser et le flanger (wireMod).
   */
  function liveTone(track, x) {
    if (!ctx || !track || !track.id || track.type === 'drum') return;
    if (x == null) {
      const b = buses.get(track.id);
      if (!b || !b.tilt) return;
      const t = b.tilt;
      b.tilt = null;
      wireMod(b);
      t.out.disconnect();
      t.in.disconnect();
      return;
    }
    bus(track);
    const b = buses.get(track.id);
    if (!b.tilt) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 20000;
      lp.Q.value = 0.7;
      const hs = ctx.createBiquadFilter();
      hs.type = 'highshelf';
      hs.frequency.value = 2000;
      hs.gain.value = 0;
      lp.connect(hs);
      b.tilt = { in: lp, out: hs };
      wireMod(b);
    }
    const v = Math.max(-1, Math.min(1, +x || 0));
    const now = ctx.currentTime;
    const f = SS.phoneTilt.tone(v); // courbe du Filtre (js/phonetilt.js)
    b.tilt.in.frequency.setTargetAtTime(f.freq, now, 0.03);
    b.tilt.in.Q.setTargetAtTime(f.q, now, 0.03);
    b.tilt.out.gain.setTargetAtTime(f.shelf, now, 0.03);
  }

  /** Prépare une note : renvoie { from } (hauteur de départ) ou { legato: voix } si la voix précédente continue. */
  function glidePlan(track, p, midi, t, idx, count) {
    // sans glide, la mémoire n'est tenue que pour les pistes qui ont déjà joué une note glissée (ev.slide)
    if (!(p.glide > 0) && !glides.has(track.id || '__preview')) return null;
    const key = track.id || '__preview';
    let g = glides.get(key);
    if (!g) glides.set(key, (g = { prev: { notes: [], voices: [] }, cur: { notes: [], voices: [] } }));
    if (idx === 0) {
      g.prev = g.cur;
      g.cur = { notes: [], voices: [] };
    }
    if (!(p.glide > 0)) return { g, from: null }; // pas de glissement : on retient seulement la note
    const prev = g.prev;
    const j = Math.min(idx, prev.notes.length - 1);
    if (j < 0) return { g, from: null };
    const pv = prev.voices[j];
    const held = pv && pv.chain.tOff >= t - LEGATO_GAP && pv.chain.tOff > ctx.currentTime + 0.005 && pv.alive;
    if (p.glideMode === 'legato') {
      // un seul glissement par voix tenue ; une note isolée repart sans glide
      if (held && count === 1) return { g, legato: pv };
      return { g, from: held ? prev.notes[j] : null };
    }
    return { g, from: prev.notes[j] };
  }

  function glideRemember(plan, idx, midi, voice) {
    if (!plan) return;
    plan.g.cur.notes[idx] = midi;
    plan.g.cur.voices[idx] = voice;
  }

  /** Applique le plan : true si la note a été jouée en legato par la voix précédente. */
  function glideLegato(plan, p, idx, midi, t, dur) {
    if (!plan || !plan.legato) return false;
    const v = plan.legato;
    glideTo(v, midi, t, p.glide);
    const end = v.chain.extend(t + dur);
    v.sources.forEach((src) => src.stop(end));
    glideRemember(plan, idx, midi, v);
    return true;
  }

  /** Démarre le glissement d'une nouvelle voix depuis plan.from. */
  function glideStart(plan, p, voice, idx, midi, t) {
    if (!plan) return;
    if (plan.from != null && plan.from !== midi) glideTo(voice, midi, t, p.glide, plan.from);
    glideRemember(plan, idx, midi, voice);
  }

  function trackVoice(sources, chain, baseMidi, detunes) {
    const v = { sources, chain, baseMidi, detunes, alive: true };
    sources[0].addEventListener('ended', () => (v.alive = false));
    return v;
  }

  /*
   * Silence au début d'un échantillon (jusqu'à 45 ms sur certaines harpes, 10 ms sur des pianos) : on le saute, sinon
   * la note sort d'autant plus tard qu'on frappe le pad. Mesuré une fois par échantillon : le premier point au-dessus
   * de 1 % de la crête (−40 dB), moins 1 ms pour garder l'attaque entière.
   */
  const leads = new WeakMap();
  function leadOf(buffer) {
    if (!buffer) return 0;
    let lead = leads.get(buffer);
    if (lead == null) {
      const d = buffer.getChannelData(0);
      let pk = 0;
      for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > pk) pk = Math.abs(d[i]);
      let i = 0;
      const th = pk * 0.01;
      while (i < d.length && Math.abs(d[i]) < th) i++;
      lead = Math.max(0, i / buffer.sampleRate - 0.001);
      if (lead < 0.002 || i >= d.length) lead = 0;
      leads.set(buffer, lead);
    }
    return lead;
  }

  /** Voix échantillonnée ; `baseMidi` = note jouée (référence du glide). */
  function sampleVoice(p, buffer, rate, time, dur, vel, dest, loop, baseMidi) {
    const t = Math.max(time, ctx.currentTime);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    if (loop) {
      src.loop = true;
      src.loopStart = loop.start;
      src.loopEnd = loop.end;
    }
    const chain = voiceChain(p, t, dur, vel, dest, 1);
    src.connect(chain.input);
    const lead = leadOf(buffer);
    src.start(t, loop && lead >= loop.start ? 0 : lead);
    src.stop(chain.end);
    const mods = applyLfos(p, chain, { pitch: src.detune ? [src.detune] : [], pw: [] });
    register([src, ...mods], chain.amp, chain.flt.dispose);
    return trackVoice([src], chain, baseMidi, src.detune ? [{ param: src.detune, offset: 0 }] : []);
  }

  const noiseBuffers = {};
  function noiseBuffer(kind) {
    if (noiseBuffers[kind]) return noiseBuffers[kind];
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'pink') {
        // filtre de Paul Kellet (approximation économique)
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;
      } else if (kind === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w * 0.5;
    }
    noiseBuffers[kind] = buf;
    return buf;
  }

  /*
   * Horloge musicale des LFO calés sur le tempo (js/modulation.js) : nombre de noires écoulées depuis Lecture,
   * mis à jour à chaque pas programmé (suit les changements de tempo). Hors lecture (écoute d'un son), l'horloge
   * part de 0 au tempo du projet.
   */
  let lfoClock = null;
  function clockReset(project, time, quarter) {
    lfoClock = SS.lfoClock ? SS.lfoClock(SS.tempoOf(project), SS.stepsPerBar(project) / 4, time, quarter) : null;
  }
  function clockAdvance(project, time) {
    if (!lfoClock) return clockReset(project, time, 0);
    lfoClock.quarter += ((time - lfoClock.time) * lfoClock.tempo) / 60;
    lfoClock.time = time;
    lfoClock.tempo = SS.tempoOf(project);
    lfoClock.quarterBar = SS.stepsPerBar(project) / 4;
  }
  function currentClock() {
    if (seq.playing && lfoClock) return lfoClock;
    const project = seq.getProject ? seq.getProject() : null;
    return SS.lfoClock(project ? SS.tempoOf(project) : 120, project ? SS.stepsPerBar(project) / 4 : 4, 0, 0);
  }

  /**
   * Branche les LFO actifs d'une voix (p.lfo1…, p.lfo2…) : une source constante par LFO, dont la valeur suit
   * une courbe calculée d'avance (phase calée sur la lecture en mode Libre, sur la note en mode Retrig), puis
   * un gain par destination. `targets` : { pitch: [AudioParam en cents], pw: [{ param, period }] }.
   * Renvoie les sources créées (à arrêter avec la voix).
   */
  function applyLfos(p, chain, targets) {
    const lfos = chain.lfos || [];
    if (!lfos.length) return [];
    const clock = currentClock();
    const tOn = chain.t;
    const sources = [];
    lfos.forEach((lfo) => {
      const dests = [];
      const amt = lfo.amt;
      if (lfo.dest === 'pitch') targets.pitch.forEach((param) => dests.push([param, amt * 1200]));
      else if (lfo.dest === 'cutoff') (chain.flt.detunes || []).forEach((param) => dests.push([param, amt * 4800]));
      else if (lfo.dest === 'pw') targets.pw.forEach(({ param, period }) => dests.push([param, amt * 0.45 * period]));
      else if (lfo.dest === 'amp' && chain.trem) {
        // trémolo entre 1 − |quantité| et 1
        chain.trem.gain.value = 1 - Math.abs(amt) / 2;
        dests.push([chain.trem.gain, amt / 2]);
      } else if (lfo.dest === 'pan' && chain.panParam) dests.push([chain.panParam, amt]);
      if (!dests.length) return;
      const seed = SS.lfoSeed(p._track, lfo.index);
      const src = ctx.createConstantSource();
      src.offset.value = 0;
      const curve = (a, b) => SS.lfoCurve(lfo, a, b, tOn, clock, seed);
      try {
        src.offset.setValueCurveAtTime(curve(tOn, chain.end), tOn, chain.end - tOn);
      } catch (e) {
        return;
      }
      dests.forEach(([param, depth]) => {
        const g = ctx.createGain();
        g.gain.value = depth;
        src.connect(g).connect(param);
      });
      src.start(tOn);
      src.stop(chain.end);
      // note legato : la voix dure plus longtemps, la courbe continue sans saut (même horloge)
      chain.hooks.push((end, oldEnd) => {
        if (end <= oldEnd) return;
        const from = oldEnd + 0.002;
        try {
          src.offset.setValueCurveAtTime(curve(from, end), from, end - from);
        } catch (e) {
          /* courbe déjà dépassée : la valeur reste au dernier point */
        }
        src.stop(end);
      });
      sources.push(src);
    });
    return sources;
  }

  function synthVoice(p, midi, time, dur, vel, dest) {
    const t = Math.max(time, ctx.currentTime);
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const chain = voiceChain(p, t, dur, vel, dest, 0.35);
    // mixeur : générateur de bruit (blanc, rose ou brun), ajouté à l'oscillateur ; il n'a pas de hauteur
    const sources = [];
    if (p.noise > 0) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(SS.NOISES.includes(p.noiseColor) ? p.noiseColor : 'white');
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = Math.min(1, p.noise) * 1.4;
      src.connect(g).connect(chain.input);
      src.start(t, Math.random() * 1.5);
      src.stop(chain.end);
      sources.push(src);
    }
    const oscLevel = Math.max(0, Math.min(1, p.osc ?? 1));
    const type = p.wave === 'supersaw' ? 'sawtooth' : p.wave || 'sawtooth';
    const n = Math.max(1, Math.round(p.wave === 'supersaw' ? Math.max(3, p.voices || 5) : p.voices || 1));
    const detune = p.wave === 'supersaw' ? Math.max(8, p.detune || 0) : p.detune || 0;
    const oscs = []; // { frequency, detune } : oscillateurs natifs et oscillateurs synchronisés
    const stops = []; // nœuds à arrêter / libérer avec la voix
    const detunes = [];
    const pws = []; // retards du PWM : { param, base, period }
    const fmTargets = []; // fréquences modulées par l'oscillateur 2 (FM)
    // enveloppe « rapide » de la FM et du Sync : part de `top` et retombe vers `base` avec le decay du filtre
    const fd = Math.max(0.01, p.fdecay ?? p.decay ?? 0.2);
    const envParam = (param, base, top) => {
      param.setValueAtTime(top, t);
      if (top !== base) param.setTargetAtTime(base, t + 0.001, fd / 3);
    };
    /** Un oscillateur (onde Pulse : deux dents de scie décalées, voir plus bas) branché sur `out`. */
    const addOsc = (wave, offset, width, out) => {
      const o = ctx.createOscillator();
      const isPulse = wave === 'pulse';
      o.type = isPulse || !['sine', 'square', 'triangle'].includes(wave) ? 'sawtooth' : wave;
      o.frequency.value = freq;
      o.detune.value = offset;
      detunes.push({ param: o.detune, offset });
      o.connect(out);
      if (isPulse) {
        /*
         * Onde Pulse : différence de deux dents de scie décalées de `width` période (saw(t) − saw(t − w·T)).
         * Les dents de scie natives sont à bande limitée : l'impulsion l'est aussi (pas de repliement), sa
         * moyenne est nulle quelle que soit la largeur, et moduler le retard module la largeur (PWM).
         */
        const period = 1 / (freq * Math.pow(2, offset / 1200));
        const dl = ctx.createDelay(0.25);
        const base = width * period;
        dl.delayTime.value = base;
        const inv = ctx.createGain();
        inv.gain.value = -1;
        o.connect(dl).connect(inv).connect(out);
        pws.push({ param: dl.delayTime, base, period });
      }
      o.start(t);
      o.stop(chain.end);
      oscs.push(o);
      stops.push(o);
      return o;
    };
    const width = Math.max(0.02, Math.min(0.98, p.pw ?? 0.5));
    const syncOn = (p.sync > 0 || p.syncEnv > 0) && SS.filters && SS.filters.syncOsc;
    // oscillateur coupé dans le mixeur : pas d'oscillateurs (sauf s'il ne reste aucune source, pour garder une voix valide)
    const nOsc = oscLevel > 0 || p.fm > 0 || (!sources.length && !(p.sub > 0) && !(p.osc2 > 0)) ? n : 0;
    // FM et Sync déplacent la moyenne de l'onde (composante continue) : un passe-haut à 12 Hz la retire, comme le
    // condensateur de liaison d'un synthé analogique
    let into = chain.input;
    if (nOsc && (syncOn || p.fm > 0 || p.fmEnv > 0)) {
      const dc = ctx.createBiquadFilter();
      dc.type = 'highpass';
      dc.frequency.value = 12;
      dc.Q.value = 0.5;
      dc.connect(chain.input);
      into = dc;
    }
    for (let i = 0; i < nOsc; i++) {
      const offset = n > 1 ? ((i / (n - 1)) * 2 - 1) * detune : 0;
      const og = ctx.createGain();
      og.gain.value = oscLevel / Math.sqrt(n);
      og.connect(into);
      // Sync : l'oscillateur 1 devient une dent de scie qui repart à zéro à chaque période de la note
      const so = syncOn ? SS.filters.syncOsc(ctx, t, chain.end + 0.05) : null;
      if (so) {
        const fq = so.parameters.get('frequency');
        const dt = so.parameters.get('detune');
        fq.value = freq;
        dt.value = offset;
        const base = 1 + 7 * Math.max(0, Math.min(1, p.sync || 0));
        envParam(so.parameters.get('ratio'), base, Math.min(24, base + 8 * Math.max(0, p.syncEnv || 0)));
        so.connect(og);
        detunes.push({ param: dt, offset });
        oscs.push({ frequency: fq, detune: dt });
        // la voix l'arrête comme un oscillateur (note prolongée en legato, Stop) : on lui envoie sa nouvelle fin
        stops.push({ stop: (at) => so.port.postMessage({ end: at }), node: so });
        fmTargets.push(fq);
      } else fmTargets.push(addOsc(p.wave === 'pulse' ? 'pulse' : type, offset, width, og).frequency);
    }
    // oscillateur 2 : sa propre onde, son octave et son accord fin ; à l'oreille (niveau osc2) et/ou en modulateur (FM)
    if (p.osc2 > 0 || p.fm > 0 || p.fmEnv > 0) {
      const off2 = Math.round(p.osc2Oct || 0) * 1200 + (p.osc2Tune || 0);
      const w2 = Math.max(0.02, Math.min(0.98, p.osc2Pw ?? 0.5));
      const g2 = ctx.createGain();
      g2.gain.value = Math.max(0, Math.min(1, p.osc2 || 0)) / Math.sqrt(n);
      g2.connect(chain.input);
      const m2 = [];
      // à l'oreille : autant de voix que l'oscillateur 1, désaccordées pareil (unisson façon Serum)
      for (let i = 0; i < (p.osc2 > 0 ? n : 0); i++) m2.push(addOsc(p.osc2Wave || 'sawtooth', off2 + (n > 1 ? ((i / (n - 1)) * 2 - 1) * detune : 0), w2, g2));
      if ((p.fm > 0 || p.fmEnv > 0) && fmTargets.length) {
        // FM : un modulateur à la hauteur de l'oscillateur 2 ; écart de fréquence = indice × fréquence du modulateur
        const mod = m2[0] || addOsc(p.osc2Wave === 'pulse' ? 'square' : p.osc2Wave || 'sine', off2, w2, ctx.createGain());
        const f2 = freq * Math.pow(2, off2 / 1200);
        const dev = ctx.createGain();
        const idx = 5 * Math.max(0, Math.min(1, p.fm || 0));
        envParam(dev.gain, idx * f2, (idx + 6 * Math.max(0, p.fmEnv || 0)) * f2);
        mod.connect(dev);
        fmTargets.forEach((fq) => dev.connect(fq));
      }
    }
    // sous-oscillateur : une ou deux octaves plus bas, en carré, sinus ou dent de scie (suit le glide et le LFO de hauteur)
    if (p.sub > 0) {
      const so = ctx.createOscillator();
      so.type = ['sine', 'sawtooth', 'triangle'].includes(p.subWave) ? p.subWave : 'square';
      so.frequency.value = freq / ((p.subOct || 1) >= 2 ? 4 : 2);
      const sg = ctx.createGain();
      // à niveau égal, un sinus paraît plus faible qu'un carré : on le remonte un peu
      sg.gain.value = Math.min(1, p.sub) * (so.type === 'sine' ? 1 : 0.75);
      so.connect(sg).connect(chain.input);
      so.start(t);
      so.stop(chain.end);
      oscs.push(so);
      stops.push(so);
      detunes.push({ param: so.detune, offset: 0 });
    }
    // enveloppe de hauteur : la note part de `pitchFrom` cents et rejoint sa hauteur en `pitchTime` s (chute d'un
    // demi-ton de la basse « slap », montée de deux octaves du riser)
    if (p.pitchFrom && p.pitchTime > 0)
      oscs.forEach((o) => {
        const f = o.frequency.value;
        o.frequency.setValueAtTime(f * Math.pow(2, p.pitchFrom / 1200), t);
        o.frequency.exponentialRampToValueAtTime(f, t + p.pitchTime);
      });
    // la fin de la voix se lit sur un nœud natif (onended) : un oscillateur synchronisé n'en a pas
    if (stops.length && !stops[0].addEventListener) {
      const keep = ctx.createConstantSource();
      keep.start(t);
      keep.stop(chain.end);
      stops.unshift(keep);
    }
    const mods = applyLfos(p, chain, { pitch: oscs.map((o) => o.detune), pw: pws });
    register([...stops, ...sources, ...mods], chain.amp, chain.flt.dispose);
    const v = trackVoice([...stops, ...sources], chain, midi, detunes);
    v.follow = pws.map(({ param, base }) => ({ param, base }));
    return v;
  }

  /** Base d'URL de Dirt-Samples (lue dans strudel.json). */
  async function dirtUrl(file) {
    const json = await loadJSON(SS.SOURCES.dirt);
    return json._base + encodePath(file);
  }

  /**
   * Joue une note. `idx` / `count` : rang de la note dans son événement et nombre de notes
   * (accords) — sert au glide, qui relie chaque note d'un accord à celle de même rang.
   */
  /** mod (facultatif) : { cutoff } — multiplicateur de la fréquence de coupure (MOTION de l'arpégiateur). */
  async function playNote(track, midi, time, dur, vel, dest, idx = 0, count = 1, mod = null) {
    ensureCtx();
    const out = dest || bus(track);
    const inst = instOf(track);
    if (inst.kind === 'analog') {
      if (mod && mod.acc) vel = SS.accentVel(vel); // Juno-106 : l'accent passe par la vélocité
      SS.juno.play({ ctx, noise: noiseBuffer, register }, track, midi, Math.max(time, ctx.currentTime), dur, vel, out);
      return;
    }
    if (inst.kind === 'sampler') {
      // piste Boucle : le début de la boucle ; en mode Tranches, le pad de la note ; en mode Instrument, le son à sa hauteur
      SS.sampler.note(ctx, track, Math.max(time, ctx.currentTime), dur, out, midi, vel); // Tranches : le pad ; Instrument : la note
      return;
    }
    if (inst.kind === 'ambient') {
      SS.ambient.note(ctx, track, midi, Math.max(time, ctx.currentTime), dur, vel, out); // piste Ambient : une cloche
      return;
    }
    let p = SS.soundParams(track);
    p._track = track.id || 'preview';
    // accent (ev.acc) : réglages de la note poussés ; mémoire des accents rapprochés, par piste
    if (mod && mod.acc) {
      const a = accentCharge(track, Math.max(time, ctx.currentTime), idx === 0);
      const r = SS.accentParams(p, vel, mod.accAmt ?? p.accent, a);
      p = r.p;
      vel = r.vel;
    }
    if (mod && mod.locks) p = SS.applyVoiceLocks(p, mod.locks); // automation du son (verrous par pas)
    if (mod && mod.bauto) {
      // automation par temps : cutoff et résonance pendant la note, enveloppe et decay du filtre au début
      p = { ...p, _bauto: mod.bauto };
      if (mod.bauto.env != null) p.env = Math.max(0, (p.env || 0) + mod.bauto.env);
      if (mod.bauto.dec != null) p.fdecay = Math.max(0.005, (p.fdecay ?? p.decay) * mod.bauto.dec);
    }
    if (mod && mod.cutoff && mod.cutoff !== 1) p = { ...p, cutoff: Math.max(30, Math.min(20000, p.cutoff * mod.cutoff)) };
    // note glissée (ev.slide, motifs de basse drill / amapiano) : part de la note précédente encore tenue et glisse vers
    // la sienne, sans nouvelle attaque ; le glide de la piste s'il y en a un, sinon SLIDE_TIME
    // (ev.slideFrom : la note d'où part le glissement ; elle ouvre la mémoire des notes de la piste)
    if (mod && (mod.slide || mod.slideFrom)) {
      const key = track.id || '__preview';
      if (!glides.has(key)) glides.set(key, { prev: { notes: [], voices: [] }, cur: { notes: [], voices: [] } });
      if (mod.slide) p = { ...p, glide: p.glide > 0 ? p.glide : SLIDE_TIME, glideMode: 'legato' };
    }
    // expression (js/expression.js) : forme de nuance dans la note, attaque adoucie (legato), relâchement court
    if (mod && mod.expr) {
      const x = mod.expr;
      p = { ...p, _expr: x };
      if (x.attack) p.attack = Math.max(p.attack, x.attack);
      if (x.release) p.release = Math.min(p.release, x.release);
    }
    // ce qui suit doit rester synchrone jusqu'au glide (ordre des notes) : on résout d'abord la source
    let src = null; // { buffer, rate, loop }
    if (inst.kind === 'sf') {
      const entry = loadSoundfont(SS.sfFile(inst, track));
      if (!entry.zones || !entry.zones.length) return;
      const zone =
        entry.zones.find((z) => midi >= z.low && midi <= z.high) ||
        entry.zones.reduce((b, z) => (Math.abs((z.low + z.high) / 2 - midi) < Math.abs((b.low + b.high) / 2 - midi) ? z : b));
      src = {
        buffer: zone.buffer,
        rate: Math.pow(2, (100 * midi - zone.baseDetune) / 1200),
        loop: zone.loop ? { start: zone.loopStart, end: zone.loopEnd } : null,
      };
    } else if (inst.kind === 'multi') {
      const list = await multiMap(inst);
      if (!list.length) return;
      let e = nearest(list, midi);
      if (loadBuffer(e.url).failed) {
        // sans réseau, cette hauteur n'a jamais été entendue : la plus proche de celles qu'on a
        const have = list.filter((x) => bufferCache.has(x.url) && bufferCache.get(x.url).buffer);
        if (have.length) e = nearest(have, midi);
      }
      const entry = loadBuffer(e.url);
      if (!entry.buffer) return;
      src = { buffer: entry.buffer, rate: Math.pow(2, (midi - e.midi - (e.tune || 0)) / 12), loop: null };
    } else if (inst.kind === 'dirt') {
      const file = SS.sfFile(inst, track);
      const entry = loadBuffer(await dirtUrl(file));
      if (!entry.buffer) return;
      src = { buffer: entry.buffer, rate: Math.pow(2, (midi - SS.dirtRoot(file)) / 12), loop: null };
    } else if (inst.kind !== 'synth') return;

    if (mod?.signal?.aborted) return;
    const t = Math.max(time, ctx.currentTime);
    const plan = glidePlan(track, p, midi, t, idx, count);
    if (glideLegato(plan, p, idx, midi, t, Math.max(dur, 0.01))) return plan.legato;
    const voice = src
      ? sampleVoice(p, src.buffer, src.rate, time, dur, vel, out, src.loop, midi)
      : synthVoice(p, midi, time, dur, vel, out);
    glideStart(plan, p, voice, idx, midi, t);
    if (mod && mod.bend && voice) bendVoice(voice, t, Math.max(dur, 0.05), mod.bend);
    return voice; // jeu en direct : la voix est prolongée tant que la touche est tenue
  }

  /*
   * Jeu en direct (js/live.js : clavier de l'ordinateur, puis clavier MIDI) : la note tient tant que la touche est
   * enfoncée, sur tous les sons. La voix part avec une courte durée (LIVE_LEASE) que l'on prolonge tant que la note
   * est tenue (même mécanisme que le legato : chain.extend) ; au relâchement, l'enveloppe part en release tout de
   * suite. Le Juno a ses propres notes tenues ; la batterie joue un coup.
   */
  const LIVE_LEASE = 0.6;
  const liveHeld = new Set(); // { voice, off }
  let liveTimer = null;
  function liveRenew() {
    const now = ctx.currentTime;
    liveHeld.forEach((h) => {
      const v = h.voice;
      if (!v || !v.alive || v.chain.tOff > now + LIVE_LEASE / 2) return;
      const end = v.chain.extend(now + LIVE_LEASE);
      v.sources.forEach((src) => src.stop(end));
    });
    if (!liveHeld.size) {
      clearInterval(liveTimer);
      liveTimer = null;
    }
  }
  function liveCut(h) {
    liveHeld.delete(h);
    const v = h.voice;
    // glide legato : une autre touche encore tenue peut partager la voix
    if (!v || !v.alive || [...liveHeld].some((o) => o.voice === v)) return;
    const end = v.chain.extend(Math.max(ctx.currentTime, v.chain.t + 0.005));
    v.sources.forEach((src) => src.stop(end));
    if (v.vib) v.vib.osc.stop(end); // vibrato du téléphone penché : s'arrête avec la note
  }
  /**
   * Note tenue : renvoie un identifiant à passer à liveNoteOff (null pour la batterie ou un son pas encore chargé).
   * delay (s) : la note part un peu plus tard (cordes d'un accord gratté, Looper).
   */
  function liveNoteOn(track, midi, vel = 0.8, delay = 0) {
    ensureCtx();
    const out = bus(track);
    if (track.type === 'drum') {
      playDrum(track, ctx.currentTime, vel, out, true);
      return null;
    }
    if (instOf(track).kind === 'analog') {
      const id = SS.juno.noteOn(ctx, track, midi, vel, out);
      return id == null ? null : { juno: id };
    }
    if (instOf(track).kind === 'sampler' && SS.sampler.modeOf(track) === 'instrument') {
      // Échantillonneur en Instrument : le son à la hauteur de la touche, jusqu'à ce qu'on la lâche (ou jusqu'au bout)
      const v = SS.sampler.play(ctx, track, midi, ctx.currentTime, 3600, vel, out);
      return v && v.src ? { smp: v } : null;
    }
    const h = { voice: null, off: false };
    liveHeld.add(h);
    if (!liveTimer) liveTimer = setInterval(liveRenew, 100);
    playNote(track, midi, ctx.currentTime + Math.max(0, delay || 0), LIVE_LEASE, vel, out)
      .then((v) => {
        h.voice = v || null;
        if (h.off) liveCut(h);
      })
      .catch(() => liveHeld.delete(h));
    return h;
  }
  function liveNoteOff(track, h) {
    if (!ctx || h == null) return;
    if (h.juno != null) return SS.juno.noteOff(ctx, track, h.juno);
    if (h.smp) return SS.sampler.release(h.smp, ctx.currentTime);
    h.off = true;
    if (h.voice) liveCut(h);
  }

  /*
   * Métronome (enregistrement) : un clic par temps, plus aigu sur le premier temps de la mesure. Il sort directement
   * (sans les effets ni le mastering) et ne passe pas dans l'export audio.
   */
  function click(time, accent) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = accent ? 1760 : 1175;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(accent ? 0.35 : 0.22, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    o.connect(g).connect(ctx.destination);
    o.start(time);
    o.stop(time + 0.06);
  }
  function metroStep(project, tick, time) {
    if (!seq.metro || tick % 4) return;
    click(time, tick % SS.stepsPerBar(project) === 0);
  }

  /**
   * Position jouée (en pas, depuis le début de la scène, sans revenir à 0) à l'instant audio `time` ; `key` = 'tick' :
   * le compteur du séquenceur, qui dit où en est chaque piste dans sa propre longueur (Rhythm Wheel).
   */
  function stepAt(time, key = 'abs') {
    const h = seq.hist;
    if (!seq.playing || !h || !h.length || !seq.getProject) return null;
    let e = h[0];
    for (let i = h.length - 1; i >= 0; i--)
      if (h[i].time <= time) {
        e = h[i];
        break;
      }
    return e[key] + (time - e.time) / stepDur(seq.getProject());
  }
  /** Instant audio que l'on entend en ce moment (la sortie a un peu de retard sur le calcul). */
  const heardTime = () => (ctx ? ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) : 0);
  function histPush(time) {
    seq.hist.push({ abs: seq.abs, tick: seq.step, time });
    if (seq.hist.length > 256) seq.hist.splice(0, 128);
    seq.abs++;
  }

  /*
   * Mémoire des accents (comme le condensateur d'une boîte à basse acid) : chaque accent la charge, elle se vide
   * en ~0,35 s ; plus elle est chargée, plus l'accent suivant ouvre le filtre et fait claquer la résonance.
   */
  const accentMem = new Map();
  function accentCharge(track, t, update) {
    const key = track.id || '__preview';
    const m = accentMem.get(key) || { level: 0, t };
    const level = m.level * Math.exp(-Math.max(0, t - m.t) / 0.35);
    if (update) accentMem.set(key, { level: level + (1 - level) * 0.6, t });
    return level;
  }

  /** Courte phrase de notes (démo du glide, écoute de l'arpégiateur, du jeu) : [{ midi, at (s), dur (s), vel?, cutoff?, expr? }]. */
  async function playPhrase(track, notes) {
    ensureCtx();
    await prepareTrack(track);
    if (instOf(track).kind === 'multi') {
      const list = await multiMap(instOf(track)).catch(() => []);
      if (list.length) await Promise.all(notes.map((n) => loadBuffer(nearest(list, n.midi).url).promise));
    }
    const t0 = ctx.currentTime + 0.05;
    const out = track.id ? bus(track) : master;
    notes.forEach((n) => playNote(track, n.midi, t0 + n.at, n.dur, n.vel ?? 0.8, out, 0, 1, n.cutoff || n.expr ? { cutoff: n.cutoff, expr: n.expr } : null));
  }

  /** Précharge les hauteurs utiles avant un aperçu synchronisé. */
  async function preparePreview(track, midi) {
    ensureCtx();
    await prepareTrack(track);
    if (midi == null && track.type !== 'drum') midi = (SS.findFamily(track.family).octave + 1) * 12;
    if (track.type !== 'drum' && instOf(track).kind === 'multi') {
      const list = await multiMap(instOf(track)).catch(() => []);
      const wanted = Array.isArray(midi) ? midi : [midi];
      if (list.length) await Promise.all(wanted.map((n) => loadBuffer(nearest(list, n).url).promise));
    }
    return midi;
  }

  /** Aperçu d'un son (dialogue, clic sur une note...). */
  async function preview(track, midi, dur = 0.45, options = {}) {
    if (options.signal?.aborted) return;
    midi = await preparePreview(track, midi);
    if (options.signal?.aborted) return;
    const t = ctx.currentTime + (options.now ? 0 : 0.02); // now : pad touché, le son part tout de suite
    const out = track.id ? bus(track) : master; // le bus de la piste fait entendre ses effets
    if (track.type === 'drum') playDrum(track, t, 0.9, out);
    else {
      const notes = Array.isArray(midi) ? midi : [midi];
      await Promise.all(notes.map((n, i) => playNote(track, n, t, dur, options.velocity ?? (notes.length > 1 ? 0.65 : 0.8), out, i, notes.length, { signal: options.signal, acc: !!options.acc })));
    }
  }

  /* ---------------- Séquenceur ---------------- */

  const seq = {
    playing: false,
    timer: null,
    step: 0,
    nextTime: 0,
    queue: [],
    hist: [], // derniers pas programmés { abs, time } : position jouée à un instant donné (stepAt)
    abs: 0,
    metro: false,
    raf: null,
    getProject: null,
    onStep: null,
    // plus petit multiple commun des longueurs de piste (limité) : période après laquelle tout se réaligne
    cycle(project, total) {
      const gcd = (a, b) => (b ? gcd(b, a % b) : a);
      let l = total;
      for (const t of project.tracks) {
        const n = SS.trackLen(project, t);
        l = (l * n) / gcd(l, n);
        if (l > 1e6) return 1e6;
      }
      return l;
    },
  };

  // une case = une double-croche, au tempo de la scène jouée (en mode chanson, la scène du bloc est chargée avant ses pas)
  const stepDur = (project) => 60 / SS.tempoOf(project) / 4;

  function audibleTracks(project) {
    const soloed = project.tracks.some((t) => t.solo);
    // muette dans la scène jouée (fiche Scène) : en mode chanson, la scène du bloc est chargée avant ses notes
    return project.tracks.filter((t) => !t.mute && (!soloed || t.solo) && !(SS.sceneMuted && SS.sceneMuted(project, t)));
  }

  /**
   * Muet / Solo coupent aussi le son déjà en cours (notes tenues, nappes, synthés) : la sortie de la tranche
   * (son direct et envois d'effets) passe à zéro en 10 ms, comme le bouton Mute d'une vraie console.
   * Les reverbs et échos déjà partis s'éteignent naturellement. À l'arrêt, tout est rouvert (le bouton Écouter
   * d'une piste muette reste audible).
   */
  function applyMutes(project, audible = new Set(audibleTracks(project))) {
    if (!ctx || !project) return;
    project.tracks.forEach((t) => {
      const b = buses.get(t.id);
      if (!b) return;
      const off = seq.playing && !audible.has(t);
      if (b.muted === off) return;
      b.muted = off;
      b.pre.gain.setTargetAtTime(off ? 0 : 1, ctx.currentTime, 0.01);
      // vraie sortie du mix : une fois le fondu fini, la tranche n'est plus tirée par le Master. Égaliseur,
      // compresseur, limiteur, écrêteur et synthé Juno de la piste ne calculent plus rien. Les queues des
      // delays et reverbs déjà parties (après le fader) s'éteignent normalement.
      clearTimeout(b.cutTimer);
      if (off) {
        b.cutTimer = setTimeout(() => {
          if (b.muted && buses.get(t.id) === b) {
            link(b.strip.out, b.pan, false);
            b.cut = true;
          }
        }, 80);
      } else if (b.cut) {
        link(b.strip.out, b.pan, true);
        b.cut = false;
      }
    });
  }

  /*
   * Sidechain : quand une piste « source » joue, les pistes qui l'écoutent baissent de volume
   * (attaque ~5 ms) puis remontent selon leur relâchement. Le déclenchement vient des notes programmées,
   * pas d'une analyse du son : c'est précis, même si la source est muette (« ghost kick »).
   */
  function duckFrom(project, source, time) {
    project.tracks.forEach((t) => {
      if (t === source || !t.fx || t.fx.scSource !== source.id) return;
      const f = SS.fxParams(t);
      if (!(f.scDepth > 0)) return;
      bus(t);
      const g = buses.get(t.id).duck.gain;
      const at = Math.max(time, ctx.currentTime);
      g.setTargetAtTime(Math.max(0.0001, 1 - f.scDepth), at, 0.005);
      g.setTargetAtTime(1, at + 0.03, Math.max(0.01, f.scRelease) / 3);
    });
  }

  /** `tick` = compteur global de pas depuis Lecture ; chaque piste boucle sur sa propre longueur. */
  const scheduling = { ticks: 0, lateSteps: 0, maxLateMs: 0, lastLateAt: null, maxTickMs: 0, skipped: 0, wakes: 0 };

  /**
   * Passage de la boucle d'une piste, pour les conditions de déclenchement (SS.trigOk).
   * Boucle : seq.loops compte les cycles complets depuis Lecture ; chanson : répétition du bloc en cours.
   */
  function trigAt(project, track, tick) {
    const len = SS.trackLen(project, track);
    if (seq.song) return { id: track.id, block: seq.song.index, pass: SS.trigPass(tick, len, seq.song.rep, SS.totalSteps(project)) };
    return { id: track.id, block: 0, pass: Math.floor(((seq.loops || 0) * seq.cycle(project, SS.totalSteps(project)) + tick) / len) };
  }

  /*
   * Pistes figées (js/freeze.js) : à la place des notes, l'enregistrement de la piste (son de l'instrument, avant la
   * tranche de console) est joué dans l'entrée de sa tranche. Un enregistrement par « segment » : un bloc de
   * l'arrangement (scène × répétitions), ou la boucle de la scène en mode Scène. Il commence PREROLL avant le premier
   * pas (notes jouées en avance) et finit par la queue des dernières notes, qui déborde sur le segment suivant.
   * Tout ce qui suit la tranche (égaliseur, fader, panoramique, effets, envois, sidechain, Muet / Solo) reste en direct.
   */
  const frozenSrc = new Map(); // trackId -> { key, start, len, src, g }
  function stopFrozen(id, at) {
    const st = frozenSrc.get(id);
    if (!st) return;
    frozenSrc.delete(id);
    try {
      st.g.gain.setTargetAtTime(0, Math.max(at, ctx.currentTime), 0.01);
      st.src.stop(Math.max(at, ctx.currentTime) + 0.08);
    } catch (e) {
      /* déjà arrêtée */
    }
  }
  /** Joue (ou continue) l'enregistrement de la piste figée pour ce pas ; false : la piste joue en direct. */
  function frozenStep(project, track, tick, base, sd) {
    const F = SS.freeze;
    const seg = F && F.isOn(track) ? frozenSegment(project, track, tick, sd) : null;
    const buf = seg && F.bufferFor(track.id, seg.lookup);
    if (!buf) {
      if (frozenSrc.has(track.id)) stopFrozen(track.id, base);
      return false;
    }
    const start = base - seg.pos; // début du segment (premier pas)
    const st = frozenSrc.get(track.id);
    if (st && st.key === seg.lookup + '|' + buf.__key && Math.abs(st.start - start) < sd / 2) return true;
    // segment interrompu (changement de scène, saut) : on coupe ; sinon sa queue continue sous le suivant
    if (st && base < st.start + st.len - sd / 2) stopFrozen(track.id, base);
    else frozenSrc.delete(track.id);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    src.connect(g).connect(bus(track));
    const t0 = start - F.PREROLL;
    const now = ctx.currentTime;
    if (t0 >= now) src.start(t0);
    else if (now - t0 < buf.duration) src.start(now, now - t0);
    else return true;
    register([src], g);
    frozenSrc.set(track.id, { key: seg.lookup + '|' + buf.__key, start, len: seg.len, src, g });
    return true;
  }
  /** Segment joué : { lookup, pos (s depuis son début), len (s) }, ou null (la piste joue en direct). */
  function frozenSegment(project, track, tick, sd) {
    const total = SS.totalSteps(project);
    if (seq.song) {
      const b = project.song[seq.song.index];
      if (!b) return null;
      const bauto = b.bauto && b.bauto[track.id] ? JSON.stringify(b.bauto[track.id]) : '';
      return { lookup: SS.freeze.lookup(b.scene, b.repeat, bauto), pos: (seq.song.rep * total + tick) * sd, len: b.repeat * total * sd };
    }
    // mode Scène : la boucle entière (pistes de longueurs différentes : jusqu'à leur réalignement)
    const reps = seq.cycle(project, total) / total;
    if (!Number.isInteger(reps) || reps > SS.freeze.MAX_REPS) return null;
    if (SS.beatAuto && SS.beatAuto.forTrack(project, track, null)) return null; // automation par temps : en direct
    return { lookup: SS.freeze.lookup(project.current, reps, ''), pos: tick * sd, len: reps * total * sd };
  }

  function scheduleStep(project, tick, time) {
    const lateMs = (ctx.currentTime - time) * 1000;
    if (lateMs > 1) {
      scheduling.lateSteps++;
      scheduling.maxLateMs = Math.max(scheduling.maxLateMs, lateMs);
      scheduling.lastLateAt = performance.now();
      seq.safeAhead = LATE_AHEAD;
    }
    if (seq.backing) return; // écoute pré-calculée : le son est déjà dans l'enregistrement
    const sd = stepDur(project);
    // une piste muette peut quand même déclencher un sidechain
    const audible = new Set(audibleTracks(project));
    applyMutes(project, audible);
    const base = time - SS.grooveOffset(project, tick, sd); // heure du pas sur la grille (sans le swing)
    project.tracks.forEach((track) => {
      // piste figée (js/freeze.js) : on joue son enregistrement, le synthé ne calcule rien
      const frozen = frozenStep(project, track, tick, base, sd);
      if (!audible.has(track) || frozen) {
        const isSource = project.tracks.some((t) => t.fx && t.fx.scSource === track.id);
        if (!isSource) return;
        const st = tick % SS.trackLen(project, track);
        const at = trigAt(project, track, tick);
        const fires =
          track.type === 'drum'
            ? track.steps[st] > 0 && SS.trigOk(SS.drumCond(track, st), { ...at, step: st })
            : SS.playEvents(project, track).some((ev) => ev.step === st && SS.trigOk(ev.cond, { ...at, step: ev.step }));
        if (fires) duckFrom(project, track, time);
        return;
      }
      const step = tick % SS.trackLen(project, track);
      // humanisation : petites variations aléatoires de placement (±15 ms) et de vélocité (±25 %)
      const human = (project.groove && project.groove.human) || 0;
      // placement de la piste (track.nudge, en ms : positif = en retard, pour une caisse claire « posée »)
      const nudge = SS.humanize && SS.humanize.bypass ? 0 : (track.nudge || 0) / 1000; // bypass : « Machine » de la fenêtre Jeu des musiciens
      // jeu des musiciens (js/humanize.js, track.feel) : écarts « à graine », les mêmes à chaque écoute et au rendu
      const pass = seq.song ? (seq.song.index || 0) * 101 + (seq.song.rep || 0) : seq.loops || 0;
      const hu = (pos, k) => (track.feel && SS.humanize ? SS.humanize.play(project, track, pos, pass, k) : null);
      const jt = (h) => nudge + (h ? h.dt : human ? (Math.random() * 2 - 1) * human * 0.015 : 0);
      const jv = (v, h) => (h ? Math.max(0.03, Math.min(1, v * h.vk)) : human ? Math.max(0.05, Math.min(1, v * (1 + (Math.random() * 2 - 1) * human * 0.25))) : v);
      const at = trigAt(project, track, tick);
      // automation par temps (js/beatauto.js) : position dans la scène, en temps ; vélocité au début de la note,
      // cutoff et résonance qui suivent la courbe pendant la note
      const ba = SS.beatAuto ? SS.beatAuto.forTrack(project, track, seq.song ? { index: seq.song.index, rep: seq.song.rep } : null) : null;
      const sceneStep = tick % SS.totalSteps(project);
      const spbeat = SS.stepsPerBeat(project);
      const baVel = (st) => (ba && ba.vel ? ba.vel(st / spbeat) ?? 1 : 1);
      const baVoice = (st, t0) => {
        // console Live ouverte : chaque voix est suivie (une note tenue doit pouvoir bouger avec le geste)
        if (!ba || !(ba.cut || ba.res || ba.env || ba.dec)) return SS.liveConsole && SS.liveConsole.isOpen() ? {} : null;
        const x = (t) => (st + (t - t0) / sd) / spbeat;
        // enveloppe et decay du filtre : lus au début de la note
        return { cut: ba.cut && ((t) => ba.cut(x(t))), res: ba.res && ((t) => ba.res(x(t))), env: ba.env ? ba.env(st / spbeat) : null, dec: ba.dec ? ba.dec(st / spbeat) : null };
      };
      // piste Ambient (js/ambient.js) : le moteur programme lui-même ce qui tombe dans ce pas (notes de l'accord de la
      // scène, horloge en secondes) ; les notes de la grille ne sont pas jouées
      if (SS.isAmbient && SS.isAmbient(track)) {
        SS.ambient.step({ ctx, project, track, tick, time, sd, dest: bus(track), song: seq.song ? { index: seq.song.index, rep: seq.song.rep } : null });
        return;
      }
      // piste Boucle (js/sampler.js) : le son enregistré, calé sur la grille ; il repart au début de chaque bloc de
      // l'arrangement (Chanson) ou suit la lecture (Scène). En mode Tranches, ce sont les notes de la piste qui jouent
      // les pads (plus bas, comme toute piste instrument)
      if (SS.isSampler && SS.isSampler(track) && SS.sampler.modeOf(track) === 'boucle') {
        const pos = seq.song ? seq.song.rep * SS.totalSteps(project) + tick : (seq.loops || 0) * seq.cycle(project, SS.totalSteps(project)) + tick;
        SS.sampler.step({ ctx, project, track, pos, time: base, sd, dest: bus(track), at: step, rec: !seq.song }); // at : pas de la piste (pads d'effets)
        return;
      }
      if (track.type === 'drum') {
        const v = track.steps[step];
        if (v > 0 && SS.trigOk(SS.drumCond(track, step), { ...at, step })) {
          const h = hu(sceneStep, 0);
          const tt = time + jt(h) + SS.drumShift(track, step) * sd; // micro-décalage du pas (batterie importée swinguée)
          // ratchet : le coup est rejoué à intervalles égaux dans la durée du pas, un peu moins fort
          const r = SS.drumRatchet(track, step);
          const bv = baVel(sceneStep);
          for (let j = 0; j < r; j++) playDrum(track, tt + (j * sd) / r, Math.min(1, jv(v, h) * bv * (j ? 0.85 : 1)));
          duckFrom(project, track, tt);
        }
        return;
      }
      // ce que la piste joue : ses notes, ou les accords de la scène (bouton ACCORDS, js/chords.js) ;
      // en arpège, une suite d'accords (notes tenues ensemble) pour Arp One
      const playing = SS.playEvents(project, track);
      const arpOn = SS.arpOn(track);
      // expression et articulations (js/expression.js) : calculées sur toute la scène, à la première note qui part
      let expr;
      const exprOf = (ev) => {
        if (expr === undefined) expr = arpOn || !SS.expression ? null : SS.expression.forTrack(track, playing, { stepsPerBeat: SS.stepsPerBeat(project), stepsPerBar: SS.stepsPerBar(project) });
        return expr && expr.get(ev);
      };
      playing.forEach((ev) => {
        // condition de déclenchement : jugée sur le passage en cours, pour toute la durée de la note ou de l'accord
        if (ev.cond && !SS.trigOk(ev.cond, { ...at, step: ev.step })) return;
        if (arpOn) {
          // ARP ONE (js/arp.js) : l'arpège joue tant que l'événement couvre ce pas
          const len = SS.trackLen(project, track);
          const notes = SS.Arp.renderStep(track.arp, ev, step, {
            loop: Math.floor(tick / len), // passage de la boucle : sert à EVOLVE (variations A / A' / B / A'')
            trackLen: len,
            stepSec: sd,
            stepsPerBeat: SS.stepsPerBeat(project),
            events: playing, // renversement « Le plus proche » : enchaînement des accords de la piste
          });
          notes.forEach((n) => {
            const t = time + n.at;
            const alen = SS.autoLen(project, track);
            const locks = SS.voiceLocks(track, (tick % alen) + n.at / sd, alen);
            // pédale de sustain : la note relâchée pédale enfoncée tient jusqu'à ce qu'elle se relève
            const ndur = track.auto && track.auto.sustain ? SS.pedalLen(track, (tick % alen) + n.at / sd, n.dur / sd, alen) * sd : n.dur;
            // notes simultanées (mode Accord rythmique) : jouées comme un accord (glide, niveau)
            const group = notes.filter((x) => x.at === n.at);
            const gi = group.indexOf(n);
            const nst = sceneStep + n.at / sd;
            const h = hu(nst, gi);
            playNote(track, n.midi, t + jt(h), ndur, Math.min(1, jv(n.vel * (group.length > 1 ? 0.8 : 1), h) * baVel(nst)), undefined, gi, group.length, { cutoff: n.cutoff, locks, acc: !!ev.acc, accAmt: ev.accAmt, bauto: baVoice(nst, t) });
            if (n.first) duckFrom(project, track, t); // un arpège déclenche le sidechain au début de chaque accord
          });
        } else if (ev.step === step) {
          // une note ne dépasse pas la fin de la boucle de sa piste, sauf si la pédale de sustain la tient
          const alen = SS.autoLen(project, track); // l'automation boucle sur sa propre longueur
          const written = Math.min(ev.len, SS.trackLen(project, track) - ev.step);
          const held = track.auto && track.auto.sustain ? SS.pedalLen(track, tick % alen, written, alen) : written;
          let dur = held * sd * (held > written ? 1 : 0.98);
          // jeu de la note : durée (staccato, legato qui chevauche la suivante, respiration), nuance dans la note
          const ex = exprOf(ev);
          if (ex && held <= written) dur = Math.max(Math.min(dur, 0.05), dur * ex.durK + ex.overlap - Math.min(ex.breath, dur * 0.4));
          // pédale automatique (piano) : la note tient jusqu'à la suivante, la pédale se relève sur son attaque
          if (ex && ex.holdTo && held <= written) dur = Math.max(dur, Math.min(ex.holdTo, SS.trackLen(project, track) - ev.step) * sd + 0.03);
          // micro-décalage de la note (ev.shift, fraction de pas) : en avance ou en retard sur la grille
          const nst = sceneStep + (ev.shift || 0);
          const h = hu(nst, 0);
          const tt = time + jt(h) + (ev.shift || 0) * sd + (ex ? ex.delay || 0 : 0); // ex.delay : rubato de fin de phrase
          const vv = Math.min(1, jv(ev.vel, h) * baVel(nst));
          // ratchet : la note est rejouée dans son premier pas ; la dernière répétition tient le reste de la note
          const r = ev.rat || 1;
          const sub = sd / r;
          // automation du son (track.auto, réglages « voice ») : valeur au pas de la note
          const locks = SS.voiceLocks(track, tick % alen, alen);
          const bauto = baVoice(nst, tt);
          const nmod = locks || ev.acc || ex || bauto || ev.slide || ev.slideFrom || ev.bend ? { locks, acc: !!ev.acc, accAmt: ev.accAmt, expr: ex || null, bauto, slide: !!ev.slide, slideFrom: !!ev.slideFrom, bend: ev.bend || null } : null;
          for (let j = 0; j < r; j++) {
            const d = j < r - 1 ? sub * 0.9 : Math.max(sub * 0.9, dur - j * sub);
            const v = vv * (ev.notes.length > 1 ? 0.8 : 1) * (j ? 0.85 : 1);
            ev.notes.forEach((n, i) => {
              // jeu (js/expression.js) : force de la frappe, mélodie au-dessus de l'accord, doigts ou strum décalés
              const vm = ex ? (ex.velK ?? 1) * (ex.noteVel ? ex.noteVel[i] ?? 1 : 1) : 1;
              if (!vm) return; // strum vers le haut : la corde grave n'est pas jouée
              const dl = ex && ex.noteDelay ? ex.noteDelay[i] || 0 : 0;
              playNote(track, n, tt + j * sub + dl, Math.max(0.03, d - dl), v * vm, undefined, i, ev.notes.length, nmod);
            });
          }
          duckFrom(project, track, tt);
        }
      });
    });
  }

  /**
   * Avance de programmation (s). Une note décalée en avance (ev.shift < 0) est programmée avec son pas,
   * avant l'heure du pas : on programme donc plus tôt, d'autant que la note la plus en avance.
   */
  function lookahead(project) {
    let early = 0;
    project.tracks.forEach((t) => {
      if (t.type === 'drum' && t.shf) Object.values(t.shf).forEach((x) => x < early && (early = x));
      if (t.type === 'instrument' && !SS.arpOn(t))
        SS.playEvents(project, t).forEach((ev) => ev.shift < early && (early = ev.shift));
    });
    return 0.12 + (seq.margin || 0) + (seq.safeAhead || 0) + (pageHidden() ? HIDDEN_AHEAD : 0) - early * stepDur(project);
  }
  /*
   * Avance de secours : dès qu'un pas part en retard (page occupée, machine chargée), on programme LATE_AHEAD s de plus
   * jusqu'à la fin de la lecture. Une page bloquée 100 à 300 ms ne retarde plus les notes ; seuls Muet, Solo et les
   * modifications faites pendant la lecture s'entendent un peu plus tard.
   */
  const LATE_AHEAD = 0.2;
  /*
   * Page en arrière-plan (téléphone : on passe à une autre application) : le navigateur ne réveille plus le
   * séquenceur qu'une fois par seconde, ou plus du tout. On programme donc plus loin d'avance tant que la page est
   * cachée, et au retour les pas qui auraient dû sonner depuis plus de MISSED s ne sont pas rattrapés : sans cela,
   * des dizaines (ou des centaines) de pas partaient d'un coup, en paquet saturé, puis le moteur restait engorgé.
   */
  const HIDDEN_AHEAD = 1.5;
  const MISSED = 0.25;
  const rendering = () => typeof window !== 'undefined' && !!(/** @type {any} */ (window).__ssRenderCtx); // rendu hors temps réel : programmation inchangée
  const pageHidden = () => !rendering() && typeof document !== 'undefined' && document.visibilityState === 'hidden';
  /*
   * Retour au premier plan : le téléphone a pu interrompre la sortie audio (état « suspended » ou « interrupted ») ;
   * on la relance si la lecture continue, et on reprogramme tout de suite au lieu d'attendre le prochain réveil.
   */
  /*
   * Plus d'une demi-seconde en arrière-plan (autre onglet, autre application) : sur Android, le son revenait grésillant
   * et saturé. Au retour, on fait comme la réparation automatique de l'ordinateur (repair : filtres, échos et modules
   * audio remis à neuf) et on rouvre la sortie audio (suspend puis resume), que le téléphone a pu reprendre de travers.
   */
  const WAKE_AWAY_MS = 500;
  let hiddenAt = 0;
  let waking = null;
  function wake() {
    if (!ctx || ctx.state === 'closed') return Promise.resolve();
    scheduling.wakes = (scheduling.wakes || 0) + 1;
    repair();
    if (waking) return waking;
    const reopen = ctx.state === 'running' ? ctx.suspend().then(() => ctx.resume()) : ctx.resume();
    waking = reopen.catch(() => {}).then(() => {
      waking = null;
      if (seq.playing) tick();
    });
    return waking;
  }
  if (typeof document !== 'undefined' && document.addEventListener)
    document.addEventListener('visibilitychange', () => {
      if (rendering()) return;
      if (pageHidden()) return void (hiddenAt = performance.now());
      if (!ctx || resting) return;
      if (hiddenAt && performance.now() - hiddenAt > WAKE_AWAY_MS) wake();
      else if (seq.playing) {
        if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
        tick();
      }
      hiddenAt = 0;
    });
  /** Programme les notes, l'automation et le clic d'un pas, sauf s'il est passé depuis trop longtemps (sauté). */
  function playStep(project, step, time, t, song) {
    if (ctx.currentTime - time > MISSED) {
      scheduling.skipped = (scheduling.skipped || 0) + 1;
      return;
    }
    project.tracks.forEach((tr) => scheduleAuto(project, tr, step, time, stepDur(project), song));
    scheduleStep(project, step, t);
    metroStep(project, step, time);
  }

  function tick() {
    const began = performance.now();
    try { tickSequence(); } finally {
      scheduling.ticks++;
      scheduling.maxTickMs = Math.max(scheduling.maxTickMs, performance.now() - began);
    }
  }

  function tickSequence() {
    const project = seq.getProject();
    if (seq.song) return tickSong(project);
    if (seq.live) return tickLive(project);
    const total = SS.totalSteps(project);
    const ahead = lookahead(project);
    while (seq.nextTime < ctx.currentTime + ahead) {
      // le compteur ne revient pas à 0 : des pistes de longueurs différentes restent décalées (polymétrie).
      // Il repart à 0 quand toutes les boucles se retrouvent alignées.
      const cycle = seq.cycle(project, total);
      if (seq.step >= cycle) {
        seq.step %= cycle; // boucle raccourcie pendant la lecture : on reste sur le même temps
        seq.loops = (seq.loops || 0) + 1; // cycles complets : sert au passage des conditions de déclenchement
      }
      const t = seq.nextTime + SS.grooveOffset(project, seq.step, stepDur(project));
      clockAdvance(project, seq.nextTime);
      playStep(project, seq.step, seq.nextTime, t, seq.song ? { index: seq.song.index, rep: seq.song.rep } : null);
      histPush(seq.nextTime);
      seq.queue.push({ step: seq.step, time: t, song: seq.song ? { index: seq.song.index, rep: seq.song.rep } : null });
      seq.nextTime += stepDur(project);
      seq.step++;
    }
  }

  /*
   * Mode chanson : on joue les blocs de l'arrangement l'un après l'autre.
   * Au passage d'un bloc à l'autre, seq.song.onBlock(index) charge la scène suivante
   * dans les pistes (avant de programmer son premier pas) ; l'affichage la suit.
   */
  /*
   * Au changement de bloc, l'affichage de la nouvelle scène est mis à jour juste après ce passage (main.js) ;
   * il peut occuper le navigateur un moment (piano roll ouvert, machine lente). On programme donc d'avance
   * BLOCK_AHEAD secondes de plus à ce moment-là : les notes du début du bloc sont déjà programmées et partent à l'heure.
   * Cette avance est tenue pendant BLOCK_HOLD secondes après le début du bloc, pas seulement au passage : quand le
   * bloc devient audible, son surlignage (onBlockVisible) occupe à nouveau le navigateur juste après la mise à jour
   * de la scène, et les notes suivantes doivent déjà être programmées.
   */
  const BLOCK_AHEAD = 2;
  const BLOCK_HOLD = 2;
  const extraAhead = () => (ctx.currentTime < (seq.aheadUntil || 0) ? BLOCK_AHEAD : 0);
  function tickSong(project) {
    const sg = seq.song;
    const ahead = lookahead(project);
    while (seq.nextTime < ctx.currentTime + ahead + extraAhead() && !sg.ended) {
      const total = SS.totalSteps(project);
      if (seq.step >= total) {
        seq.step = 0;
        sg.rep++;
        const block = project.song[sg.index];
        if (!block || sg.rep >= block.repeat) {
          sg.rep = 0;
          sg.index++;
          if (sg.index >= project.song.length) {
            if (!project.songLoop) {
              sg.ended = true; // fin de la chanson : on laisse finir les dernières notes
              seq.queue.push({ step: -1, time: seq.nextTime, end: true });
              break;
            }
            sg.index = 0;
          }
          sg.onBlock(sg.index);
          if (SS.tempoOf(project) !== currentTempo) applyAllFx(project); // scène à un autre tempo : l'écho suit
          seq.aheadUntil = seq.nextTime + BLOCK_HOLD; // le bloc commence à seq.nextTime
        }
        seq.queue.push({ step: -1, time: seq.nextTime, block: sg.index, rep: sg.rep });
      }
      const t = seq.nextTime + SS.grooveOffset(project, seq.step, stepDur(project));
      clockAdvance(project, seq.nextTime);
      playStep(project, seq.step, seq.nextTime, t, seq.song ? { index: seq.song.index, rep: seq.song.rep } : null);
      histPush(seq.nextTime);
      seq.queue.push({ step: seq.step, time: t, song: seq.song ? { index: seq.song.index, rep: seq.song.rep } : null });
      seq.nextTime += stepDur(project);
      seq.step++;
    }
  }

  /*
   * Mode Direct (js/scenelive.js) : la scène joue en boucle ; avant chaque pas, seq.live.pick décide s'il faut
   * passer à la scène en file (chargée par seq.live.onScene, jouée depuis son début) ou s'arrêter. Le compteur
   * seq.liveAbs ne revient jamais à 0 : les départs « à la mesure » restent calés sur la grille du début de lecture.
   * L'avance après un changement reste courte (LIVE_HOLD) : une scène touchée juste avant un départ part à ce départ.
   */
  const LIVE_HOLD = 0.4;
  function tickLive(project) {
    const lv = seq.live;
    while (seq.nextTime < ctx.currentTime + lookahead(project) + (ctx.currentTime < (seq.aheadUntil || 0) ? LIVE_HOLD : 0) && !lv.ended) {
      let wrap = false;
      if (seq.step >= SS.totalSteps(project)) {
        seq.step = 0;
        wrap = true;
      }
      const act = lv.pick({ step: seq.step, abs: seq.liveAbs, wrap, spb: SS.stepsPerBar(project), beat: SS.stepsPerBeat(project) });
      if (act && act.stop) {
        lv.ended = true;
        seq.queue.push({ step: -1, time: seq.nextTime, end: true });
        break;
      }
      if (act && act.scene != null) {
        const tempo = SS.tempoOf(project);
        lv.onScene(act.scene);
        project = seq.getProject();
        seq.step = 0;
        if (SS.tempoOf(project) !== tempo) applyAllFx(project);
        seq.aheadUntil = seq.nextTime + 0.5;
        seq.queue.push({ step: -1, time: seq.nextTime, live: act.scene });
      } else if (wrap) seq.queue.push({ step: -1, time: seq.nextTime, live: null });
      const t = seq.nextTime + SS.grooveOffset(project, seq.step, stepDur(project));
      clockAdvance(project, seq.nextTime);
      playStep(project, seq.step, seq.nextTime, t, null);
      histPush(seq.nextTime);
      seq.queue.push({ step: seq.step, time: t, song: null });
      seq.nextTime += stepDur(project);
      seq.step++;
      seq.liveAbs++;
    }
  }

  function draw() {
    if (!seq.playing) return;
    // latence « Lecture sûre » : le son sort plusieurs dizaines de ms après le calcul, l'affichage l'attend
    const heard = ctx.currentTime - (ctxLatency === 'playback' ? ctx.outputLatency || ctx.baseLatency || 0 : 0);
    while (seq.queue.length && seq.queue[0].time <= heard) {
      const e = seq.queue.shift();
      if (e.end) {
        const sg = seq.song || seq.live;
        sg && sg.onEnd && sg.onEnd();
        return;
      }
      if (e.live !== undefined) seq.live && seq.live.onVisible && seq.live.onVisible(e.live);
      else if (e.block !== undefined) seq.song.onBlockVisible && seq.song.onBlockVisible(e.block, e.rep);
      else {
        seq.shown = { step: e.step, song: e.song }; // dernière position entendue (pour la pause)
        seq.onStep && seq.onStep(e.step);
      }
    }
    seq.raf = requestAnimationFrame(draw);
  }

  /**
   * opts.song (facultatif) : { index, onBlock(i), onBlockVisible(i, rep), onEnd() } pour jouer l'arrangement
   * à partir du bloc `index` ; sans lui, la scène en cours boucle.
   * opts.margin : secondes programmées d'avance en plus.
   * opts.from (facultatif) : pas de départ dans la scène (curseur de lecture placé sur la règle) ; opts.song.rep : passage
   * du bloc où l'on commence (0 par défaut).
   */
  /**
   * Lecture : on attend d'abord que les sons de la scène (échantillons, soundfonts, modules audio)
   * soient chargés et que le contexte audio tourne. Sinon les premières notes partent dans le vide
   * pendant que le curseur avance. Sons déjà en cache : la lecture démarre aussitôt.
   * Au-delà de READY_TIMEOUT_MS, on démarre quand même (réseau lent) ; ce qui manque arrivera en route.
   */
  const READY_TIMEOUT_MS = 6000;
  const LOADING_SHOW_MS = 150; // en dessous, pas d'indicateur (évite un clignotement)

  function whenReady(project, song) {
    const jobs = project.tracks.map(prepareTrack);
    // en mode chanson, les scènes suivantes peuvent utiliser d'autres notes (VCSL)
    if (song) jobs.push(preloadSong(project));
    if (ctx.state !== 'running') jobs.push(ctx.resume().catch(() => {}));
    if (masterReady) jobs.push(masterReady);
    if (SS.filters) jobs.push(Promise.resolve(SS.filters.load(ctx)).catch(() => {}));
    if (SS.space) jobs.push(Promise.resolve(SS.space.load(ctx)).catch(() => {}));
    return Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, READY_TIMEOUT_MS))]);
  }

  function start(getProject, onStep, opts = {}) {
    ensureCtx(); // dans le geste de l'utilisateur (politique autoplay)
    if (seq.playing || seq.pending) return;
    const pending = { getProject, onStep, opts };
    seq.pending = pending;
    const slow = setTimeout(() => {
      if (seq.pending !== pending) return;
      pending.shown = true;
      onLoading(true);
    }, LOADING_SHOW_MS);
    whenReady(getProject(), !!(opts.song || opts.live)).then(() => {
      clearTimeout(slow);
      if (seq.pending !== pending) return; // arrêté ou mis en pause pendant le chargement
      seq.pending = null;
      begin(pending.getProject, pending.onStep, pending.opts);
      if (pending.shown) onLoading(false);
    });
  }

  /** Annule une lecture qui attendait ses sons. */
  function cancelPending() {
    if (!seq.pending) return null;
    const p = seq.pending;
    seq.pending = null;
    if (p.shown) onLoading(false);
    return p;
  }

  function begin(getProject, onStep, opts) {
    if (seq.playing) return;
    seq.run = (seq.run || 0) + 1; // numéro de lecture (la surveillance repère une nouvelle lecture)
    Object.assign(scheduling, { ticks: 0, lateSteps: 0, maxLateMs: 0, lastLateAt: null, maxTickMs: 0 });
    seq.safeAhead = 0;
    seq.margin = opts.margin || 0; // avance demandée (téléphone : un réglage occupe la page sans bousculer le tempo)
    seq.getProject = getProject;
    seq.onStep = onStep;
    seq.song = opts.song ? { ...opts.song, rep: opts.song.rep || 0, ended: false } : null;
    if (seq.song) seq.song.onBlock(seq.song.index);
    seq.live = !seq.song && opts.live ? { ...opts.live, ended: false } : null; // mode Direct (tickLive)
    seq.liveAbs = 0;
    seq.aheadUntil = seq.song ? ctx.currentTime + BLOCK_HOLD : 0; // l'affichage du premier bloc se met à jour juste après
    // tranche de chaque piste (effets, réverbération) construite dès maintenant : sinon elle l'était à la
    // première note de la piste, pendant la programmation, et retardait les notes (entrée d'un instrument au drop)
    getProject().tracks.forEach((t) => bus(t));
    applyAllFx(getProject());
    resetLoudness();
    seq.playing = true;
    realign(); // les pistes se recalent entre elles avant la première note
    seq.step = Math.max(0, Math.floor(opts.from || 0));
    seq.loops = 0;
    seq.queue = [];
    // décompte (enregistrement) : la lecture part `preroll` pas plus tard, avec un clic par temps
    const pre = Math.max(0, Math.round(opts.preroll || 0));
    seq.nextTime = ctx.currentTime + 0.08 + pre * stepDur(getProject());
    for (let i = 0; i < pre; i += 4) click(seq.nextTime - (pre - i) * stepDur(getProject()), i === 0);
    seq.t0 = seq.nextTime; // heure du premier pas (tests)
    seq.backing = opts.backing || null;
    if (seq.backing) startBacking(seq.nextTime, seq.backing.timeOf(seq.song ? seq.song.index : 0, seq.song ? seq.song.rep : 0, seq.step));
    seq.abs = seq.step; // position continue (ne revient pas à 0) : sert à placer les notes jouées en direct
    seq.hist = [];
    clockReset(getProject(), seq.nextTime, seq.step / 4); // LFO calés sur le tempo : phase alignée sur la grille
    if (seq.song) seq.queue.push({ step: -1, time: seq.nextTime, block: seq.song.index, rep: seq.song.rep });
    getProject().tracks.forEach(prepareTrack); // scène du premier bloc (mode chanson) : déjà en cache le plus souvent
    tick();
    seq.timer = setInterval(tick, 25);
    draw();
  }

  /** Précharge les échantillons de toutes les scènes (les notes d'un VCSL dépendent de la scène). */
  function preloadSong(project) {
    const jobs = [];
    project.scenes.forEach((sc) => {
      project.tracks.forEach((t) => {
        const d = sc.data && sc.data[t.id];
        if (t.type === 'instrument' && d && d.events) jobs.push(prepareTrack({ ...t, events: d.events }));
      });
    });
    return Promise.all(jobs);
  }

  function halt() {
    seq.playing = false;
    realign(); // à l'arrêt, plus de calage : le jeu en direct sort plus tôt
    clearInterval(seq.timer);
    cancelAnimationFrame(seq.raf);
    seq.queue = [];
    stopBacking();
    silenceAll(); // coupe les voix en cours et celles déjà programmées
    resetAutos();
    if (seq.getProject) applyMutes(seq.getProject()); // à l'arrêt, les tranches muettes se rouvrent
  }

  function stop() {
    cancelPending();
    halt();
    seq.backing = null;
    seq.paused = null;
    seq.shown = null;
    seq.onStep && seq.onStep(-1);
  }

  /** Pause : on coupe le son mais on garde la position (pas, bloc et répétition de la chanson). */
  function pause() {
    const p = cancelPending();
    if (p) {
      // pause pendant le chargement : la reprise partira du point de départ prévu
      seq.getProject = p.getProject;
      seq.onStep = p.onStep;
      seq.song = p.opts.song ? { ...p.opts.song, rep: 0, ended: false } : null;
      seq.paused = { step: Math.max(0, Math.floor(p.opts.from || 0)), song: seq.song ? { index: seq.song.index, rep: 0 } : null };
      return;
    }
    if (!seq.playing) return;
    halt();
    const shown = seq.shown || { step: -1, song: seq.song ? { index: seq.song.index, rep: 0 } : null };
    seq.paused = { step: shown.step + 1, song: shown.song };
  }

  /** Reprend après une pause, au pas suivant le dernier entendu. */
  function resume() {
    if (!seq.paused || seq.playing) return;
    ensureCtx();
    const at = seq.paused;
    seq.paused = null;
    seq.playing = true;
    realign();
    seq.queue = [];
    seq.step = Math.max(0, at.step);
    seq.nextTime = ctx.currentTime + 0.06;
    if (seq.song && at.song) {
      seq.song.index = at.song.index;
      seq.song.rep = at.song.rep;
      seq.song.ended = false;
      seq.song.onBlock(seq.song.index); // recharge la scène du bloc si on en avait changé entre-temps
      seq.queue.push({ step: -1, time: seq.nextTime, block: seq.song.index, rep: seq.song.rep });
    }
    if (seq.backing) startBacking(seq.nextTime, seq.backing.timeOf(seq.song ? seq.song.index : 0, seq.song ? seq.song.rep : 0, seq.step));
    applyAllFx(seq.getProject());
    tick();
    seq.timer = setInterval(tick, 25);
    draw();
  }

  /**
   * Déplace le curseur de lecture au pas `step` de la scène affichée.
   * En pause : la reprise partira de là. En lecture : la lecture saute immédiatement à ce pas
   * (en mode chanson, on reste dans le bloc et la répétition qu'on entend).
   */
  function seek(step) {
    step = Math.max(0, Math.floor(step));
    if (seq.pending) {
      seq.pending.opts = { ...seq.pending.opts, from: step };
      return;
    }
    if (seq.paused) {
      seq.paused.step = step;
      seq.shown = { step, song: seq.paused.song };
      return;
    }
    if (!seq.playing) return;
    silenceAll(); // coupe les notes déjà programmées après la position actuelle
    seq.queue = [];
    if (seq.song && seq.shown && seq.shown.song) {
      // l'anticipation a pu déjà passer au bloc suivant : on revient au bloc entendu
      const heard = seq.shown.song;
      const changedBlock = heard.index !== seq.song.index;
      seq.song.index = heard.index;
      seq.song.rep = heard.rep;
      seq.song.ended = false;
      if (changedBlock) seq.song.onBlock(seq.song.index);
    }
    // la position continue (jeu en direct) saute d'autant, en restant alignée sur les boucles des pistes
    const proj = seq.getProject();
    const L = seq.cycle(proj, SS.totalSteps(proj));
    seq.abs = (seq.abs || 0) + ((((step - seq.step) % L) + L) % L);
    seq.step = step;
    seq.nextTime = ctx.currentTime + 0.04;
    if (seq.backing) startBacking(seq.nextTime, seq.backing.timeOf(seq.song ? seq.song.index : 0, seq.song ? seq.song.rep : 0, step));
    tick();
  }

  /*
   * Écoute pré-calculée (appareil trop lent, js/band.js) : la chanson est d'abord rendue hors temps réel, puis
   * l'enregistrement est joué pendant que le séquenceur tourne sans jouer de notes (curseur, blocs, affichage).
   * backing = { buffer, timeOf(bloc, répétition, pas) -> seconde de l'enregistrement, loop: { start, end } }.
   * Pendant le rendu, buffer est null et le son arrive par morceaux (chunks), programmés au fur et à mesure.
   * L'enregistrement contient déjà le Master et le mastering : il va droit à la sortie.
   */
  function startBacking(when, offset) {
    const b = seq.backing;
    if (!b) return;
    stopBacking();
    const g = ctx.createGain();
    g.connect(ctx.destination);
    g.connect(masterMeter.node);
    b.gain = g;
    if (!b.buffer) {
      // en cours de rendu : les morceaux déjà rendus sont programmés bout à bout, les suivants à leur arrivée (backingFed)
      b.play = { when, offset, srcs: [], next: 0 };
      feedBacking(b);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = b.buffer;
    if (b.loop) {
      src.loop = true;
      src.loopStart = b.loop.start;
      src.loopEnd = b.loop.end;
    }
    src.connect(g);
    const start = Math.max(when, ctx.currentTime);
    src.start(start, Math.max(0, Math.min(b.buffer.duration - 0.01, offset + (start - when))));
    b.src = src;
  }
  /**
   * Écoute pré-calculée en continu : programme les morceaux arrivés depuis le dernier appel (b.chunks : { start, buf }
   * dans l'ordre). Une scène en boucle : une fois le son entier rendu, la boucle prend le relais à la fin du 2e passage.
   */
  function feedBacking(b) {
    const pl = b.play;
    if (!pl || !b.gain) return;
    const now = ctx.currentTime;
    const at = (sec) => pl.when + (sec - pl.offset); // heure de sortie d'une seconde de l'enregistrement
    for (; pl.next < b.chunks.length; pl.next++) {
      const c = b.chunks[pl.next];
      const end = c.start + c.buf.duration;
      if (b.loop && c.start >= b.loop.end) continue; // au-delà de la boucle : jamais entendu
      const t = at(c.start);
      const start = Math.max(t, now);
      const skip = Math.max(0, pl.offset - c.start, start - t);
      if (skip >= c.buf.duration || at(end) <= now) continue;
      const src = ctx.createBufferSource();
      src.buffer = c.buf;
      src.connect(b.gain);
      src.start(start, skip, b.loop ? Math.max(0, Math.min(c.buf.duration, b.loop.end - c.start) - skip) : undefined);
      pl.srcs.push(src);
    }
    if (b.loop && b.buffer && !pl.looped && pl.offset < b.loop.end) {
      pl.looped = true;
      const src = ctx.createBufferSource();
      src.buffer = b.buffer;
      src.loop = true;
      src.loopStart = b.loop.start;
      src.loopEnd = b.loop.end;
      src.connect(b.gain);
      const t = at(b.loop.end);
      const start = Math.max(t, now);
      src.start(start, b.loop.start + ((start - t) % (b.loop.end - b.loop.start)));
      pl.srcs.push(src);
    }
  }
  /** Un nouveau morceau de l'écoute pré-calculée est arrivé (js/band.js) : il est programmé s'il est en lecture. */
  function backingFed(b) {
    if (seq.backing === b && b.play && b.gain) feedBacking(b);
  }
  function stopBacking() {
    const b = seq.backing;
    if (!b || !b.gain) return;
    const { gain } = b;
    const srcs = (b.src ? [b.src] : []).concat(b.play ? b.play.srcs : []);
    b.src = null;
    b.gain = null;
    b.play = null;
    const now = ctx.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.01);
    srcs.forEach((src) => {
      try {
        src.stop(now + 0.06);
      } catch (e) {
        /* déjà arrêté */
      }
    });
    setTimeout(() => gain.disconnect(), 200);
  }

  /* ---------------- Surveillance et réparation (js/audiowatch.js) ---------------- */

  const crashed = []; // modules AudioWorklet dont le processeur a planté (à recréer par repair)
  /**
   * Relevé pour la surveillance automatique : niveaux et signaux invalides à chaque étage (pistes, delays,
   * reverbs, retours, somme du Master, sortie), événements des modules audio, horloge de sortie et charge.
   * Vide le journal des événements : seule la surveillance l'appelle.
   */
  function probe() {
    if (!ctx) return null;
    const tracks = [];
    buses.forEach((b, id) =>
      tracks.push({
        id,
        bus: readMeter(b.meter),
        delay: b.delay ? { ...readMeter(b.delay.meter), feedback: b.delay.fb.gain.value } : null,
        reverb: b.reverb ? readMeter(b.reverb.meter) : null,
      })
    );
    const ret = returns ? Object.fromEntries(['plate', 'hall', 'echo', 'space'].map((k) => [k, readMeter(returns[k].meter)])) : null;
    let ts = null;
    try {
      const o = ctx.getOutputTimestamp && ctx.getOutputTimestamp();
      if (o && o.performanceTime > 0) ts = { context: o.contextTime, perf: o.performanceTime };
    } catch (e) {
      ts = null;
    }
    return {
      state: ctx.state, time: ctx.currentTime, sampleRate: ctx.sampleRate, baseLatency: ctx.baseLatency, outputLatency: ctx.outputLatency, ts,
      tracks, returns: ret, masterIn: readMeter(masterInMeter), out: readMeter(masterMeter), clipped,
      render: render && performance.now() - render.at < 3000 ? { ...render } : null, stats: playbackStats(),
      events: healthLog.splice(0), voices: voices.size, juno: (SS.juno && SS.juno.engineCount && SS.juno.engineCount()) || 0,
      playing: seq.playing, paused: !!seq.paused, scheduling: { ...scheduling }, mastering: !!masterProc && !light, light, run: seq.run || 0,
    };
  }
  /** Remet à zéro l'état d'un filtre biquad (changer de type vide sa mémoire, bloquée par un NaN). */
  function resetBiquad(f) {
    if (!f) return;
    const t = f.type;
    f.type = t === 'allpass' ? 'lowpass' : 'allpass';
    f.type = t;
  }
  const stripFilters = (st) => [st.hp, st.low, st.lm, st.hm, st.high, ...st.vcf];
  /**
   * Réparation : un NaN ou un infini reste coincé à jamais dans les filtres et les boucles de delay (le son se
   * coupe jusqu'au rechargement). Vide les filtres de toutes les tranches et du Master, reconstruit les boucles
   * de delay et l'écho partagé, recrée les modules audio plantés. Les réglages sont réappliqués ; les nœuds
   * d'entrée sont conservés (les synthés et voix restent branchés). Renvoie le nombre d'étages traités.
   */
  function repair() {
    if (!ctx) return 0;
    let n = 0;
    const project = (seq.getProject && seq.getProject()) || lastMasterProject;
    buses.forEach((b) => {
      stripFilters(b.strip).forEach(resetBiquad);
      if (b.auto) [b.auto.lp, b.auto.hp].forEach(resetBiquad);
      if (b.delay) {
        const d = b.delay;
        link(b.duck, d.send, false);
        [d.send, d.node, d.tone, d.fb, d.pan].forEach((x) => x.disconnect());
        b.delay = null;
        buildDelay(b);
        n++;
      }
      n++;
    });
    if (returns) {
      for (const k of ['plate', 'hall', 'space']) [returns[k].hp, returns[k].lp].forEach(resetBiquad);
      const old = returns.echo;
      old.in.disconnect();
      old.out.disconnect();
      old.wow.stop();
      old.flutter.stop();
      returns.echo = buildReturnEcho(old.in);
      n += 4;
    }
    stripFilters(masterStrip).forEach(resetBiquad);
    if (masterEffects) resetBiquad(masterEffects.reverb.highpass);
    n++;
    for (const info of crashed.splice(0)) {
      if (info.area === 'master' && masterProc) insertMastering();
      else if (info.engine === 'juno' && SS.juno) SS.juno.remove(info.trackId); // recréé à la note suivante
      else if (info.ret === 'space' && returns && returns.space.node) {
        const r = returns.space;
        r.pre.disconnect();
        r.node.disconnect();
        r.node.port.postMessage('dispose'); // l'ancienne reverb s'arrête (sinon calculée pour toujours)
        r.node = watchNode(SS.space.create(ctx), { label: 'Reverb Cosmos', area: 'returns', ret: 'space' });
        r.pre.connect(r.node).connect(r.hp);
      }
      n++;
    }
    if (ctx.state === 'suspended') ctx.resume();
    if (rerouted()) route();
    if (project) {
      if (returns) applyReturns(project);
      project.tracks.forEach((t) => buses.has(t.id) && applyFx(t));
    }
    return n;
  }

  /* ---------------- Mode allégé (surcharge du processeur) ---------------- */

  /*
   * Quand le moteur décroche, on débranche réellement ce qui coûte du calcul : mettre un gain à zéro ne suffit
   * pas, le navigateur continue de calculer les convolutions, compresseurs et modules AudioWorklet branchés
   * (les vumètres, des analyseurs, les tirent même sans sortie). Sont contournés : chorus, delay et reverb des
   * pistes, envois et bus partagés (Plate, Hall, Écho, Cosmos), tranches de console des pistes et du Master
   * (EQ, VCF, compresseur, limiteur, écrêteur), effets créatifs du Master et mastering. Les réglages du projet
   * ne changent pas : tout revient à l'identique en quittant le mode allégé.
   */
  const LIGHT_FX = { chorus: 0, phaser: 0, flanger: 0, delay: 0, room: 0, sendPlate: 0, sendHall: 0, sendEcho: 0, sendSpace: 0 };
  /** Branche (on) ou débranche une connexion, sans erreur si elle existe déjà ou n'existe plus. */
  function link(src, dst, on) {
    if (!src || !dst) return;
    try {
      if (on) src.connect(dst);
      else src.disconnect(dst);
    } catch (e) {
      /* connexion absente */
    }
  }
  /** Tranche contournée : entrée -> sortie directe ; la chaîne EQ / comp / limiteur n'est plus tirée. */
  function routeStrip(st, bypass) {
    st.bypass = !!bypass;
    wireStrip(st);
  }
  function routeBus(b) {
    const on = !light;
    const cut = (reliefTracks.get(b.id) || {}).cut || {};
    routeStrip(b.strip, light);
    if (b.chorus) {
      const c = on && !cut.chorus;
      link(b.input, b.chorus.dL, c);
      link(b.input, b.chorus.dR, c);
      link(b.chorus.wet, b.pre, c);
    }
    if (b.delay) {
      const d = on && !cut.delay;
      link(b.duck, b.delay.send, d);
      link(b.delay.pan, master, d);
      link(b.delay.tone, b.delay.meter.node, d);
    }
    if (b.reverb) {
      const r = on && !cut.room;
      link(b.duck, b.reverb.send, r);
      link(b.reverb.out, master, r);
      link(b.reverb.out, b.reverb.meter.node, r);
    }
    if (b.sends) Object.values(b.sends).forEach((g) => link(b.duck, g, on));
    if (b.auto) [b.auto.reverb, b.auto.echo, b.auto.space].forEach((g) => link(b.duck, g, on));
  }
  function routeReturns() {
    if (!returns) return;
    const live = (k) => !light && !(reliefRet[k] && reliefRet[k].cut);
    for (const k of ['plate', 'hall']) {
      const r = returns[k];
      const on = live(k);
      link(r.in, r.pre, on);
      link(r.out, master, on);
      link(r.out, r.meter.node, on);
    }
    const e = returns.echo;
    link(e.in, e.hp, live('echo'));
    link(e.out, master, live('echo'));
    link(e.out, e.meter.node, live('echo'));
    const sp = returns.space;
    const on = live('space');
    link(sp.in, sp.pre, on);
    if (sp.node) link(sp.node, sp.hp, on);
    link(sp.out, master, on);
    link(sp.out, sp.meter.node, on);
  }
  /** Applique le trajet du son correspondant au mode (allégé ou normal). */
  function route() {
    if (!ctx) return;
    routeStrip(masterStrip, light);
    if (masterEffects) {
      link(masterEffects.reverb.out, masterStrip.entry, !light);
      link(master, masterStrip.entry, light);
    }
    if (masterProc) {
      link(masterFader, masterProc, !light);
      link(masterProc, output, !light);
      link(masterProc, masterMeter.node, !light);
      link(masterFader, output, light);
      link(masterFader, masterMeter.node, light);
    }
    buses.forEach(routeBus);
    routeReturns();
  }
  /** Active ou quitte le mode allégé ; renvoie le nombre d'étages contournés (ou rétablis). */
  function setLight(on) {
    on = !!on;
    if (on === light) return 0;
    light = on;
    junoEco();
    if (!ctx) return 0;
    const project = (seq.getProject && seq.getProject()) || lastMasterProject;
    route();
    // effets des pistes à zéro (ou réglages rétablis) ; la tranche Master est contournée par route()
    if (project) project.tracks.forEach((t) => buses.has(t.id) && applyFx(t));
    let n = 1 + (masterEffects ? 1 : 0) + (masterProc ? 1 : 0) + (returns ? 4 : 0);
    buses.forEach((b) => (n += 1 + (b.chorus ? 1 : 0) + (b.delay ? 1 : 0) + (b.reverb ? 1 : 0) + (b.sends ? Object.keys(b.sends).length : 0)));
    return n;
  }

  /* ---------------- Mode Diagnostic : allègements ciblés (js/audiowatch.js) ---------------- */

  /*
   * Au lieu de tout couper (mode allégé), la surveillance allège pas à pas l'élément qui pèse le plus : reverb
   * de piste raccourcie puis coupée, shimmer de la Cosmos coupé puis bus coupé, Hall / Plate raccourcies puis
   * coupées, delay ou chorus coupés. Un élément coupé est réellement débranché (plus aucun calcul). Les réglages
   * du projet ne changent pas ; tout revient avec clearRelief() (bouton « Rétablir » ou rechargement).
   *   pistes : trackId -> { roomSize: plafond en s, cut: { room, delay, chorus } }
   *   retours : 'plate' | 'hall' -> { size: plafond, cut } ; 'space' -> { shimmer: 0, cut } ; 'echo' -> { cut }
   */
  const reliefTracks = new Map();
  const reliefRet = {};
  let reliefJuno = false; // synthés Juno en mode éco (allègement ciblé)
  /** Juno en mode éco tant que le mode allégé ou l'allègement ciblé le demandent. */
  const junoEco = () => SS.juno && SS.juno.setEco && SS.juno.setEco(light || reliefJuno);
  const rerouted = () => light || reliefTracks.size > 0 || Object.keys(reliefRet).length > 0;
  function relievedFx(id, f) {
    const r = reliefTracks.get(id);
    if (!r) return f;
    const out = { ...f };
    if (r.roomSize != null) out.roomSize = Math.min(out.roomSize, r.roomSize);
    const cut = r.cut || {};
    if (cut.room) out.room = 0;
    if (cut.delay) out.delay = 0;
    if (cut.chorus) out.chorus = 0;
    return out;
  }
  function relievedReturns(rp) {
    for (const k of ['plate', 'hall']) if (reliefRet[k] && reliefRet[k].size != null) rp[k].size = Math.min(rp[k].size, reliefRet[k].size);
    if (reliefRet.space && reliefRet.space.shimmer === 0) rp.space.shimmer = 0;
    return rp;
  }
  /** Applique un allègement : target = { track: id }, { ret: 'plate' | 'hall' | 'echo' | 'space' } ou { juno: true }. */
  function setRelief(target, patch) {
    if (target.juno) {
      reliefJuno = true;
      junoEco();
      return;
    }
    if (target.track) {
      const r = reliefTracks.get(target.track) || { cut: {} };
      if (patch.roomSize != null) r.roomSize = Math.min(r.roomSize != null ? r.roomSize : Infinity, patch.roomSize);
      if (patch.cut) r.cut[patch.cut] = true;
      reliefTracks.set(target.track, r);
    } else if (target.ret) {
      const r = reliefRet[target.ret] || {};
      if (patch.size != null) r.size = Math.min(r.size != null ? r.size : Infinity, patch.size);
      if (patch.shimmer === 0) r.shimmer = 0;
      if (patch.cut) r.cut = true;
      reliefRet[target.ret] = r;
    }
    reapplyRelief();
  }
  function clearRelief() {
    const had = reliefTracks.size + Object.keys(reliefRet).length + (reliefJuno ? 1 : 0);
    if (reliefJuno) {
      reliefJuno = false;
      junoEco();
    }
    reliefTracks.clear();
    for (const k of Object.keys(reliefRet)) delete reliefRet[k];
    if (had) {
      route(); // tout rebranché (sauf ce que le mode allégé garde coupé)
      reapplyRelief();
    }
    return had;
  }
  function reapplyRelief() {
    if (!ctx) return;
    const project = (seq.getProject && seq.getProject()) || lastMasterProject;
    if (project) {
      project.tracks.forEach((t) => buses.has(t.id) && applyFx(t));
      if (returns) applyReturns(lastMasterProject || project);
    }
    if (rerouted()) route();
  }
  /** Copie des allègements en cours (journal, tests). */
  function reliefState() {
    const tracks = {};
    reliefTracks.forEach((r, id) => (tracks[id] = { roomSize: r.roomSize, cut: { ...r.cut } }));
    return { tracks, returns: JSON.parse(JSON.stringify(reliefRet)), juno: reliefJuno };
  }

  /** Lecture seule : aucune création de contexte ni copie des données PCM. */
  function diagnostics() {
    const seen = new Set();
    let bufferBytes = 0;
    const assets = [];
    const add = (buffer) => {
      if (!buffer || seen.has(buffer)) return 0;
      seen.add(buffer);
      const bytes = buffer.length * buffer.numberOfChannels * 4;
      bufferBytes += bytes;
      return bytes;
    };
    let loading = 0, failedAssets = 0;
    bufferCache.forEach((e, url) => {
      if (e.failed) failedAssets++;
      else if (!e.buffer) loading++;
      const bytes = add(e.buffer);
      if (bytes) assets.push({ name: decodeURIComponent(url.split('/').pop()), bytes });
    });
    sfCache.forEach((e, name) => {
      if (e.failed) failedAssets++;
      else if (!e.zones) loading++;
      const bytes = (e.zones || []).reduce((n, z) => n + add(z.buffer), 0);
      if (bytes) assets.push({ name: name.replace(/_/g, ' '), bytes });
    });
    Object.values(noiseBuffers).forEach(add);
    irCache.forEach(add);
    voices.forEach(v => v.sources.forEach(src => add(src.buffer)));
    add(masterEffects?.reverb.impulse?.buffer);
    // Impulsions des réverbérations déjà instanciées, y compris celles des pistes.
    if (returns) for (const k of ['plate', 'hall']) add(returns[k].conv.buffer);
    buses.forEach(b => { if (b.reverb) add(b.reverb.conv.buffer); });
    assets.sort((a, b) => b.bytes - a.bytes);
    return {
      context: ctx ? { state: ctx.state, sampleRate: ctx.sampleRate, baseLatency: ctx.baseLatency, outputLatency: ctx.outputLatency } : null,
      bufferBytes, buffers: seen.size, loadingAssets: loading, failedAssets, largestAssets: assets.slice(0, 5),
      // Ces voix Web Audio peuvent être en cours ou anticipées ; les voix DSP Juno sont internes au worklet.
      scheduledVoices: voices.size, filterNodes: SS.filters?.aliveCount?.() || 0, junoEngines: SS.juno?.engineCount?.() || 0, buses: buses.size, masteringReady: !!masterProc,
      scheduling: { ...scheduling },
      output: ctx ? levels('__master') : null,
      playing: seq.playing, paused: !!seq.paused,
    };
  }

  /*
   * Effets de jeu (js/perffx.js) : un module inséré entre la sortie de pistes (après leur tranche, avant le Master)
   * ou la sortie de la tranche Master (avant le fader), et la suite. ids : liste d'id de pistes, ou null = Master.
   * Rend false si une piste n'a pas encore de son (rien n'est branché).
   */
  function fxInsert(ids, inNode, outNode) {
    if (!ctx) return false;
    if (!ids) {
      masterStrip.out.disconnect(masterFader);
      masterStrip.out.connect(inNode);
      outNode.connect(masterFader);
      return true;
    }
    const bs = ids.map((id) => buses.get(id));
    if (!bs.length || bs.some((b) => !b)) return false;
    bs.forEach((b) => {
      link(b.duck, master, false);
      b.duck.connect(inNode);
    });
    outNode.connect(ids ? master : masterFader);
    return true;
  }
  function fxRemove(ids, inNode, outNode) {
    if (!ctx) return;
    link(outNode, ids ? master : masterFader, false);
    if (!ids) {
      link(masterStrip.out, inNode, false);
      masterStrip.out.connect(masterFader);
      return;
    }
    ids.forEach((id) => {
      const b = buses.get(id);
      if (!b) return;
      link(b.duck, inNode, false);
      b.duck.connect(master);
    });
  }

  return {
    fxInsert,
    fxRemove,
    setOutTrim,
    rest,
    setMonitor,
    monitorState: () => ({ ...monitor }),
    diagnostics,
    probe,
    repair,
    wake,
    setLight,
    stripReady: () => (ctx ? measureStripLatency() : Promise.resolve()),
    setRelief,
    clearRelief,
    reliefState,
    /** Latence : préférence enregistrée, latence du moteur en cours (null avant la première lecture). */
    latency: () => ({ pref: latencyPref(), active: ctxLatency }),
    /** Fréquence d'« auto » sur appareil tactile (null : celle de la carte son), avant la création du moteur. */
    setTouchRate: (r) => (touchRate = r),
    /** Latence par défaut sur appareil tactile ('playback' : Lecture sûre, ou un tampon en secondes), avant la création du moteur. */
    setTouchLatency: (v) => (touchLatency = LATENCIES.includes(v) || (typeof v === 'number' && v > 0) ? v : null),
    /** Échantillonnage de lecture : préférence ('auto' ou Hz), valeur d'auto (Hz ou null), fréquence du moteur en cours. */
    rate: () => ({ pref: ratePref(), auto: autoRate(), wanted: wantedRate(), active: ctx ? ctx.sampleRate : null, pending: !!ctx && ctxRate !== wantedRate() }),
    rates: RATES,
    setRate: (v) => {
      const n = +v;
      if (v !== 'auto' && !RATES.includes(n)) return;
      try {
        if (v === 'auto') localStorage.removeItem(RATE_KEY);
        else localStorage.setItem(RATE_KEY, String(n));
      } catch (e) {
        /* stockage indisponible */
      }
    },
    setLatency: (v) => {
      if (!LATENCIES.includes(v)) return;
      try {
        localStorage.setItem(LATENCY_KEY, v);
      } catch (e) {
        /* stockage indisponible */
      }
    },
    _isCut: (id) => !!(buses.get(id) && buses.get(id).cut),
    isLight: () => light,
    watchNode: (node, info) => (ctx ? watchNode(node, info) : node),
    ensureCtx,
    loadJSON,
    drumMachines,
    drumVariants,
    drumBanks,
    bankVariants,
    prepareTrack,
    projectFiles,
    preparePreview,
    preview,
    playPhrase,
    playNote,
    playDrum,
    setTrackGain,
    removeTrack,
    applyFx,
    applyAllFx,
    resetLoudness,
    applyMix,
    masterChain,
    applyMaster,
    levels,
    taps,
    applyMutes,
    ensureBus: (t) => bus(t),
    /** Coups de batterie joués en direct calculés d'avance (voir directHit). */
    warmDirect: (t) => warmDirect(t).catch(() => {}),
    /** Rendu « Figer » (cadre de rendu) : la sortie est le son de l'instrument de la piste `id`, rien d'autre. */
    freezeTap: (id) => {
      ensureCtx();
      tapId = id;
      master.gain.value = 0;
    },
    stopFrozen: (id) => ctx && stopFrozen(id, ctx.currentTime),
    _frozenPlaying: () => [...frozenSrc.keys()],
    _startTime: () => seq.t0, // pistes jouées depuis leur enregistrement (tests)
    /** Notes tenues (clavier de la façade du Juno, clavier de l'ordinateur, plus tard MIDI) : voir liveNoteOn. */
    liveNoteOn,
    liveBend,
    liveVibrato,
    liveTone,
    bendCurve,
    liveNoteOff,
    stepAt: (time) => stepAt(time),
    tickAt: (time) => stepAt(time, 'tick'),
    heardTime,
    /** Dernière position entendue pendant la lecture : { step, song: { index, rep } | null }, ou null. */
    heardPos: () => (seq.playing && seq.shown ? seq.shown : null),
    /** Métronome pendant la lecture (enregistrement au clavier). */
    setMetronome: (on) => (seq.metro = !!on),
    isSongPlaying: () => !!(seq.song || (seq.pending && seq.pending.opts.song)),
    applySynth: (t) => SS.juno && SS.juno.applyChorus(ctx, t),
    _bus: bus, // accès internes pour les tests
    /** Tests : retard de calage des tranches (s) : piste la plus en retard, Master, une piste. */
    _stripLat: (id) => {
      const st = buses.get(id) ? buses.get(id).strip : null;
      // delay : calage appliqué en ce moment (0 à l'arrêt, voir aligning)
      return { group: groupLat, master: masterStrip ? masterStrip.wantLat : null, track: st ? st.wantLat : null, delay: st && st.latency ? st.latency.delayTime.value : 0 };
    },
    _master: () => master,
    _out: () => masterFader, // sortie finale (après la tranche Master), pour enregistrer
    _duckValue: (id) => (buses.get(id) ? buses.get(id).duck.gain.value : null),
    _autoState: autoState,
    /** Tests : phaser et flanger d'une piste ({ phaser: étages | null, flanger, amt }), ou null sans bus. */
    _modState: (id) => {
      const b = buses.get(id);
      if (!b) return null;
      return { phaser: b.phaser ? b.phaser.stages : null, flanger: !!b.flanger, phaserAmt: b.phaser ? b.phaser.amt.gain.value : null, phaserDepth: b.phaser ? b.phaser.depth : null, mov: b.movNow == null ? 1 : b.movNow, dist: b.dist ? b.dist.key : null };
    },
    /** Tests : écart appliqué par la console Live aux voix tenues d'une piste (cents du cutoff), ou null. */
    _liveOffsets: (id) => [...(heldVoices.get(id) || [])].filter((v) => v.src.cut).map((v) => v.src.cut.offset.value),
    start,
    stop,
    get ctx() {
      return ctx;
    },
    isPlaying: () => seq.playing || !!seq.pending, // en attente des sons : compte comme en lecture
    /** Projet en cours de lecture (celui de l'écoute de l'assistant, par exemple), ou null à l'arrêt. */
    playingProject: () => ((seq.playing || seq.paused) && seq.getProject ? seq.getProject() : null),
    isLoading: () => !!seq.pending,
    backingFed,
    setOnLoading: (fn) => (onLoading = fn || (() => {})),
    isPaused: () => !!seq.paused,
    pause,
    resume,
    seek,
    setErrorHandler: (fn) => (onError = fn),
  };
}
SS.newAudioEngine = ssAudioEngine;
SS.audio = ssAudioEngine();
