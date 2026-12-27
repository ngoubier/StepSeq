/*
 * Effets de jeu au doigt (Looper, bouton ✦) : un module branché entre les couches (ou tout le Looper) et le Master,
 * seulement tant que la surface d'effets est ouverte (un module éteint est débranché : js/audio.js, fil unique).
 *
 *   entrée → passe-bas → passe-haut → [phaser | flanger] → coupures ─┬→ sec ─────────────→ sortie
 *                                               ├→ Répéter (boucle d'un bout de temps, retard rebouclé) → sortie
 *                                               ├→ Ralenti (retard qui s'allonge de plus en plus vite) → sortie
 *                                               └→ écho (retard de 3 doubles croches, rebouclé, adouci) → sortie
 *
 * Expose SS.perfFx :
 *   djHz(x), echoOf(y), filterOf(x, y), sweepOf(mode, x, y), trackFx(mode, x, y), brakeCurve(T, n), gateTimes(t0, sd, until), sliceSec(bpm, rate)   calculs purs (tests)
 *   attach(ids | null), detach(), attached()     ids : pistes d'une couche ; null : tout le Looper (sortie du Master)
 *   xy(x, y), xyEnd()                             surface : x −1 (grave) … 0 (rien) … +1 (aigu) ; y 0 … 1 (écho, résonance)
 *   pad(mode | null), filter(on)                  ce que règle la surface : null (pad DJ), 'filtre' (x = cut off, y = résonance),
 *                                                 'phaser' | 'flanger' (x = vitesse, y = profondeur, 0 = rien) ; filter = pad('filtre')
 *   hold(name, on, rate?)                         'repeat' (rate '1/4' | '1/8' | '1/16'), 'brake', 'gate', 'echo'
 *   lock(on), release(name), reset(), setBpm(bpm), state()
 * Utilisé par js/looperpanel.js ; tests : tests/perffx.test.js, tests/e2e/looper-effets.js.
 */
window.SS = window.SS || {};
SS.perfFx = (() => {
  /* ---------------- Calculs purs ---------------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /** Filtre DJ : à gauche le passe-bas descend (20 kHz → 200 Hz), à droite le passe-haut monte (20 Hz → 4 kHz). */
  function djHz(x) {
    x = clamp(x, -1, 1);
    const dead = 0.06; // le milieu ne filtre rien
    const k = Math.abs(x) < dead ? 0 : (Math.abs(x) - dead) / (1 - dead);
    return x < 0 ? { lp: 20000 * Math.pow(200 / 20000, k), hp: 20 } : { lp: 20000, hp: 20 * Math.pow(4000 / 20, k) };
  }
  /** Haut de la surface : plus d'écho (envoi, répétitions) et de résonance. */
  const echoOf = (y) => {
    y = clamp(y, 0, 1);
    return { send: 0.75 * y, fb: 0.25 + 0.4 * y, q: 0.7 + 7 * y };
  };
  /** Pad « Filtre » : x 0 … 1 = cut off du passe-bas (80 Hz → 20 kHz), y 0 … 1 = résonance (Q en dB, 0,7 → 18) ; au-delà de 6 dB le niveau baisse un peu. */
  function filterOf(x, y) {
    const q = 0.7 + 17.3 * clamp(y, 0, 1);
    return { lp: 80 * Math.pow(20000 / 80, clamp(x, 0, 1)), hp: 20, q, gain: Math.pow(10, (-0.5 * Math.max(0, q - 6)) / 20) };
  }
  /** Phaser et flanger au doigt : x 0 … 1 = vitesse du balayage (0,05 → 6 Hz), y 0 … 1 = profondeur ; en bas, rien. */
  function sweepOf(mode, x, y) {
    y = clamp(y, 0, 1);
    const rate = 0.05 * Math.pow(120, clamp(x, 0, 1));
    const mix = Math.min(1, y * 4); // l'effet s'installe dans le premier quart de la surface
    const gain = 1 - 0.25 * mix; // le son ajouté ne doit pas monter le niveau
    return mode === 'phaser'
      ? { rate, depth: 900 * y, fb: (0.3 + 0.4 * y) * mix, wet: 0.9 * mix, dry: 1 - 0.4 * mix, gain }
      : { rate, depth: 0.0028 * y, fb: (0.35 + 0.45 * y) * mix, wet: 0.85 * mix, dry: 1 - 0.35 * mix, gain };
  }
  /**
   * Le même phaser ou flanger, en réglages de piste (track.fx, js/audio.js) : pour le garder sur une couche.
   * x, y : position du doigt de 0 à 1, comme sweepOf.
   */
  function trackFx(type, x, y) {
    const s = sweepOf(type, x, y);
    const r = (v) => Math.round(v * 1000) / 1000;
    return type === 'phaser'
      ? { phaser: r(s.wet), phaserRate: r(s.rate), phaserSync: 0, phaserDepth: r(Math.min(1, s.depth / (1100 * 0.9))), phaserCenter: 1100, phaserFb: r(Math.min(0.9, s.fb / 0.9)), phaserStages: 6 }
      : { flanger: r(s.wet), flangerRate: r(s.rate), flangerSync: 0, flangerDepth: r(s.depth / (0.0035 * 0.95)), flangerDelay: 3.5, flangerFb: r(s.fb) };
  }
  const RATES = { '1/4': 1, '1/8': 0.5, '1/16': 0.25 }; // en temps
  const sliceSec = (bpm, rate) => (60 / bpm) * (RATES[rate] || 0.5);
  /** Ralenti : retard d(t) = t² / 2T ; sa vitesse t / T fait descendre la hauteur de 1 à 0 en T secondes. */
  function brakeCurve(T, n = 64) {
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = (T * i) / (n - 1);
      c[i] = (t * t) / (2 * T);
    }
    return c;
  }
  /** Coupures : une double croche sur deux coupée, à partir de la prochaine double croche t0 → [[temps, 0|1]]. */
  function gateTimes(t0, sd, until) {
    const out = [];
    for (let i = 0, t = t0; t < until; i++, t = t0 + i * sd) out.push([t, i % 2 ? 0 : 1]);
    return out;
  }

  /* ---------------- Le module ---------------- */
  let u = null; // nœuds et état du module branché
  let bpm = 100;
  let mode = null; // ce que règle la surface : null = pad DJ, 'filtre', 'phaser' ou 'flanger'
  const isSweep = () => mode === 'phaser' || mode === 'flanger';
  const BRAKE_T = 1.4;
  const SMOOTH = 0.015;
  const ctxNow = () => u.ac.currentTime;
  function build(ac) {
    const g = (v = 1) => {
      const n = ac.createGain();
      n.gain.value = v;
      return n;
    };
    const f = (type) => {
      const n = ac.createBiquadFilter();
      n.type = type;
      return n;
    };
    const n = {
      in: g(), lp: f('lowpass'), hp: f('highpass'), gate: g(), dry: g(), out: g(),
      cap: g(0), rep: ac.createDelay(2), repFb: g(0), repWet: g(0),
      brake: ac.createDelay(1), brakeWet: g(0),
      echoSend: g(0), echo: ac.createDelay(2), echoTone: f('lowpass'), echoFb: g(0.25), echoOut: g(0.8),
    };
    n.lp.frequency.value = 20000;
    n.hp.frequency.value = 20;
    n.echoTone.frequency.value = 3500;
    n.in.connect(n.lp).connect(n.hp).connect(n.gate);
    n.gate.connect(n.dry).connect(n.out);
    n.gate.connect(n.cap).connect(n.rep);
    n.rep.connect(n.repFb).connect(n.rep);
    n.rep.connect(n.repWet).connect(n.out);
    n.gate.connect(n.brake).connect(n.brakeWet).connect(n.out);
    n.gate.connect(n.echoSend).connect(n.echo).connect(n.echoTone).connect(n.echoFb).connect(n.echo);
    n.echoTone.connect(n.echoOut).connect(n.out);
    return n;
  }
  const curBpm = () => {
    const a = SS.audio.stepAt && SS.audio.stepAt(ctxNow());
    const b = a != null && SS.audio.stepAt(ctxNow() + 1);
    return a != null && b != null && b > a ? ((b - a) * 60) / 4 : bpm; // pas = double croche
  };
  /** Prochaine double croche de la lecture (ou maintenant, à l'arrêt). */
  function nextStep() {
    const now = ctxNow() + 0.01;
    const sd = 60 / curBpm() / 4;
    const a = SS.audio.stepAt && SS.audio.stepAt(now);
    return { t: a == null ? now : now + (Math.ceil(a) - a) * sd, sd };
  }
  const set = (param, v, t = ctxNow()) => param.setTargetAtTime(v, t, SMOOTH);

  /** Étage à balayage : son direct + son décalé (6 passe-tout : phaser ; retard court : flanger), réinjecté. */
  function buildSweep(ac, type) {
    const g = (v = 0) => {
      const n = ac.createGain();
      n.gain.value = v;
      return n;
    };
    const s = { type, in: g(1), out: g(1), dry: g(1), wet: g(), fb: g(), depth: g(), lfo: ac.createOscillator(), nodes: [] };
    s.in.connect(s.dry).connect(s.out);
    s.lfo.connect(s.depth);
    if (type === 'phaser') {
      let last = s.in;
      for (let i = 0; i < 6; i++) {
        const a = ac.createBiquadFilter();
        a.type = 'allpass';
        a.frequency.value = 1100;
        a.Q.value = 0.6;
        s.depth.connect(a.frequency);
        last.connect(a);
        s.nodes.push(a);
        last = a;
      }
      const d = ac.createDelay(0.1); // une réinjection sans retard est muette en Web Audio
      d.delayTime.value = 0.003;
      last.connect(s.fb).connect(d).connect(s.nodes[0]);
      last.connect(s.wet).connect(s.out);
      s.nodes.push(d);
    } else {
      s.lfo.type = 'triangle';
      const d = ac.createDelay(0.05);
      d.delayTime.value = 0.0035;
      s.depth.connect(d.delayTime);
      s.in.connect(d);
      d.connect(s.fb).connect(d);
      d.connect(s.wet).connect(s.out);
      s.nodes.push(d);
    }
    s.lfo.start();
    return s;
  }
  /** Branche l'étage du mode en cours entre les filtres et les coupures ; les autres modes le débranchent. */
  function syncSweep() {
    const want = isSweep() ? mode : null;
    const old = u.sweep;
    if ((old ? old.type : null) === want) return;
    u.n.hp.disconnect();
    if (old) {
      old.lfo.stop();
      [old.lfo, old.in, old.out, old.dry, old.wet, old.fb, old.depth, ...old.nodes].forEach((x) => x.disconnect());
    }
    u.sweep = want ? buildSweep(u.ac, want) : null;
    if (!u.sweep) return void u.n.hp.connect(u.n.gate);
    u.n.hp.connect(u.sweep.in);
    u.sweep.out.connect(u.n.gate);
  }

  function attach(ids) {
    const key = ids ? ids.join(',') : '*';
    if (u && u.key === key) return true;
    detach();
    const ac = SS.audio.ensureCtx();
    const n = build(ac);
    if (!SS.audio.fxInsert(ids, n.in, n.out)) {
      Object.values(n).forEach((x) => x.disconnect());
      return false;
    }
    u = { ac, n, ids, key, x: restX(), y: 0, held: new Set(), kept: new Set(), lock: false, rate: '1/8', gateT: 0 };
    syncSweep();
    applyXY();
    return true;
  }
  function detach() {
    if (!u) return;
    const was = mode;
    mode = null;
    syncSweep(); // arrête le balayage avant de tout débrancher
    mode = was;
    const { n, ids } = u;
    clearInterval(u.gateT);
    SS.audio.fxRemove(ids, n.in, n.out);
    Object.values(n).forEach((x) => x.disconnect());
    u = null;
  }
  /** Repos de la surface : au milieu pour le pad DJ, tout à droite (ouvert) pour le filtre. */
  const restX = () => (mode === 'filtre' ? 1 : 0);
  /** Hauteur qui compte pour l'écho : seulement avec le pad DJ. */
  const echoY = () => (mode ? 0 : u.y);
  function applyXY() {
    const { n, x, y } = u;
    const e = echoOf(echoY());
    // au repos (milieu du pad DJ, filtre ouvert), rien n'est filtré : pas de résonance
    const open = () => ({ lp: 20000, hp: 20, q: 0.7, gain: 1 });
    const f = mode === 'filtre'
      ? x >= 1 && y <= 0 ? open() : filterOf((x + 1) / 2, y)
      : mode ? open() : { ...djHz(x), q: Math.abs(x) < 0.06 ? 0.7 : e.q, gain: 1 };
    if (u.sweep) {
      const s = sweepOf(mode, (x + 1) / 2, y);
      set(u.sweep.lfo.frequency, s.rate);
      set(u.sweep.depth.gain, s.depth);
      set(u.sweep.fb.gain, s.fb);
      set(u.sweep.wet.gain, s.wet);
      set(u.sweep.dry.gain, s.dry);
      f.gain = s.gain;
    }
    const nyq = u.ac.sampleRate / 2 - 100;
    set(n.lp.frequency, Math.min(nyq, f.lp));
    set(n.hp.frequency, f.hp);
    set(n.lp.Q, f.q);
    set(n.hp.Q, mode === 'filtre' ? 0.7 : f.q);
    set(n.out.gain, f.gain);
    n.echo.delayTime.setTargetAtTime((3 * 60) / curBpm() / 4, ctxNow(), 0.05);
    if (!u.held.has('echo') && !u.kept.has('echo')) {
      set(n.echoSend.gain, e.send);
      set(n.echoFb.gain, e.fb);
    }
  }
  /** Choisit ce que règle la surface ('filtre', 'phaser', 'flanger' ; null : pad DJ) ; elle revient au repos. */
  function pad(m) {
    mode = ['filtre', 'phaser', 'flanger'].includes(m) ? m : null;
    if (!u) return;
    syncSweep();
    u.x = restX();
    u.y = 0;
    applyXY();
  }
  function xy(x, y) {
    if (!u) return;
    u.x = clamp(x, -1, 1);
    u.y = clamp(y, 0, 1);
    u.xyHeld = true;
    applyXY();
  }
  function xyEnd() {
    if (!u) return;
    u.xyHeld = false;
    if (u.lock) return;
    u.x = restX();
    u.y = 0;
    applyXY();
  }

  function repeatOn(rate) {
    const { n } = u;
    u.rate = RATES[rate] ? rate : u.rate;
    const L = sliceSec(curBpm(), u.rate);
    const { t } = nextStep();
    [n.cap.gain, n.repFb.gain, n.repWet.gain, n.dry.gain, n.rep.delayTime].forEach((p) => p.cancelScheduledValues(ctxNow()));
    n.repFb.gain.setValueAtTime(0, ctxNow());
    n.rep.delayTime.setValueAtTime(L, ctxNow());
    // le bout de temps qui commence à la prochaine double croche est gardé, puis rejoué en boucle à la place du son
    n.cap.gain.setValueAtTime(0, ctxNow());
    n.cap.gain.setValueAtTime(1, t);
    n.cap.gain.setValueAtTime(0, t + L);
    n.repFb.gain.setValueAtTime(1, t);
    n.repWet.gain.setValueAtTime(0, t + L - 0.004);
    n.repWet.gain.linearRampToValueAtTime(1, t + L);
    n.dry.gain.setValueAtTime(1, t + L - 0.004);
    n.dry.gain.linearRampToValueAtTime(0, t + L);
  }
  function repeatOff() {
    const { n } = u;
    const now = ctxNow();
    [n.cap.gain, n.repFb.gain, n.repWet.gain, n.dry.gain].forEach((p) => p.cancelScheduledValues(now));
    n.cap.gain.setValueAtTime(0, now);
    set(n.repWet.gain, 0, now);
    set(n.dry.gain, 1, now);
    n.repFb.gain.setValueAtTime(0, now + 0.1);
  }
  function brakeOn() {
    const { n } = u;
    const now = ctxNow() + 0.005;
    n.brake.delayTime.cancelScheduledValues(0);
    n.brake.delayTime.setValueAtTime(0, now);
    n.brake.delayTime.setValueCurveAtTime(brakeCurve(BRAKE_T), now, BRAKE_T);
    [n.brakeWet.gain, n.dry.gain].forEach((p) => p.cancelScheduledValues(0));
    n.brakeWet.gain.setValueAtTime(1, now);
    n.brakeWet.gain.setValueAtTime(1, now + BRAKE_T * 0.75);
    n.brakeWet.gain.linearRampToValueAtTime(0, now + BRAKE_T);
    n.dry.gain.setValueAtTime(0, now);
  }
  function brakeOff() {
    const { n } = u;
    const now = ctxNow();
    [n.brakeWet.gain, n.dry.gain, n.brake.delayTime].forEach((p) => p.cancelScheduledValues(0));
    n.brakeWet.gain.setValueAtTime(0, now);
    n.brake.delayTime.setValueAtTime(0, now + 0.02);
    n.dry.gain.setValueAtTime(0, now);
    n.dry.gain.linearRampToValueAtTime(1, now + 0.03);
  }
  function gateOn() {
    const plan = () => {
      if (!u) return;
      const { t, sd } = nextStep();
      const p = u.n.gate.gain;
      p.cancelScheduledValues(ctxNow());
      p.setValueAtTime(p.value, ctxNow());
      gateTimes(t, sd, t + 1).forEach(([at, v]) => {
        p.setValueAtTime(v ? 0 : 1, at - 0.003);
        p.linearRampToValueAtTime(v, at);
      });
    };
    plan();
    clearInterval(u.gateT);
    u.gateT = setInterval(plan, 500); // programmé 1 s d'avance, recalé sur la lecture toutes les 0,5 s
  }
  function gateOff() {
    clearInterval(u.gateT);
    const p = u.n.gate.gain;
    p.cancelScheduledValues(0);
    set(p, 1);
  }
  function echoOn() {
    const { n } = u;
    const now = ctxNow();
    const beat = 60 / curBpm();
    // on lance un écho : un temps de son envoyé, qui se répète en s'éteignant
    n.echoSend.gain.cancelScheduledValues(0);
    n.echoSend.gain.setTargetAtTime(1, now, 0.01);
    n.echoSend.gain.setTargetAtTime(echoOf(echoY()).send, now + beat, 0.03);
    set(n.echoFb.gain, 0.6, now);
  }
  function echoOff() {
    set(u.n.echoFb.gain, echoOf(echoY()).fb);
  }
  const ON = { repeat: repeatOn, brake: brakeOn, gate: gateOn, echo: echoOn };
  const OFF = { repeat: repeatOff, brake: brakeOff, gate: gateOff, echo: echoOff };
  function hold(name, on, rate) {
    if (!u || !ON[name]) return;
    if (on) {
      if (name === 'brake' && (u.held.has('repeat') || u.kept.has('repeat'))) release('repeat');
      if (name === 'repeat' && (u.held.has('brake') || u.kept.has('brake'))) release('brake');
      u.held.add(name);
      u.kept.delete(name);
      ON[name](rate);
      return;
    }
    if (!u.held.delete(name)) return;
    if (u.lock) u.kept.add(name);
    else OFF[name]();
  }
  function release(name) {
    u.held.delete(name);
    u.kept.delete(name);
    OFF[name]();
  }
  function lock(on) {
    if (!u) return;
    u.lock = !!on;
    if (u.lock) return;
    [...u.kept].forEach(release);
    if (!u.xyHeld) xyEnd();
  }
  function reset() {
    if (!u) return;
    [...u.held, ...u.kept].forEach(release);
    u.x = restX();
    u.y = 0;
    applyXY();
  }

  return {
    RATES,
    djHz,
    echoOf,
    filterOf,
    sweepOf,
    trackFx,
    sliceSec,
    brakeCurve,
    gateTimes,
    attach,
    detach,
    attached: () => !!u,
    xy,
    xyEnd,
    pad,
    filter: (on) => (on ? pad('filtre') : mode === 'filtre' && pad(null)),
    hold,
    lock,
    release: (name) => u && OFF[name] && release(name),
    reset,
    setBpm: (b) => (bpm = b || bpm),
    state: () => (u ? { cible: u.ids ? u.ids.slice() : 'tout', x: u.x, y: u.y, mode, filtre: mode === 'filtre', tenus: [...u.held], gardes: [...u.kept], tenir: u.lock, repetition: u.rate } : null),
    /** Tests : les nœuds du module branché. */
    _nodes: () => (u ? u.n : null),
    _sweep: () => (u ? u.sweep || null : null),
  };
})();
