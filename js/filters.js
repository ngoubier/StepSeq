/*
 * Filtres « analogiques » des pistes instrument (AudioWorklet), en complément des biquads Web Audio.
 * Inspiré de ftype() de strudel.cc (superdough : '12db', 'ladder', '24db') — implémentation propre à StepSeq.
 *
 *  - 'ss-ladder' : échelle à transistors 4 pôles façon Moog. Saturation tanh à l'entrée du réseau de
 *    contre-réaction (drive), résonance jusqu'à l'auto-oscillation, suréchantillonnage x2.
 *    Sorties passe-bas 24 dB, passe-haut, passe-bande et coupe-bande obtenues en mélangeant les étages.
 *  - 'ss-svf'    : filtre à variable d'état 2 pôles (topologie trapézoïdale) façon Oberheim SEM,
 *    résonance ronde, entrée saturée.
 *
 * Le même module porte 'ss-sync', l'oscillateur synchronisé (hard sync) du synthé intégré.
 *
 * Paramètres : frequency (a-rate, automatisable par l'enveloppe), q (0..30, même échelle que le curseur),
 * drive (0..1). Le mode (0 passe-bas, 1 passe-haut, 2 passe-bande, 3 coupe-bande) est fixé à la création.
 */
window.SS = window.SS || {};

function ssFiltersModule(scope) {
  const PI = Math.PI;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  // tanh rapide (approximation de Padé, bornée)
  const tanh = (x) => {
    if (x > 3) return 1;
    if (x < -3) return -1;
    const x2 = x * x;
    return (x * (27 + x2)) / (27 + 9 * x2);
  };
  const PARAMS = [
    { name: 'frequency', defaultValue: 1000, minValue: 10, maxValue: 22000, automationRate: 'a-rate' },
    // décalage en cents (LFO -> cutoff), comme BiquadFilterNode.detune
    { name: 'detune', defaultValue: 0, minValue: -9600, maxValue: 9600, automationRate: 'a-rate' },
    { name: 'q', defaultValue: 1, minValue: 0, maxValue: 40, automationRate: 'k-rate' },
    { name: 'drive', defaultValue: 0.5, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
  ];
  // facteur de fréquence d'un décalage en cents (constant sur le bloc : calcul unique)
  const dmul = (dt, n) => (dt.length > 1 ? Math.pow(2, dt[n] / 1200) : dt[0] ? Math.pow(2, dt[0] / 1200) : 1);
  const modeOf = (options) => (options && options.processorOptions && options.processorOptions.mode) || 0;

  class Ladder extends scope.AudioWorkletProcessor {
    static get parameterDescriptors() {
      return PARAMS;
    }
    constructor(options) {
      super();
      this.mode = modeOf(options);
      this.s = [];
      this.seen = false; // a déjà reçu le son de sa voix
    }
    process(inputs, outputs, parameters) {
      const input = inputs[0];
      const output = outputs[0];
      /*
       * Pas d'entrée : la voix n'a pas encore commencé (on attend) ou elle est terminée. Une fois la voix
       * finie, il faut renvoyer false : avec true, le navigateur garde le nœud vivant et le calcule à chaque
       * bloc, pour toujours. Chaque note laissait ainsi un filtre fantôme, jusqu'aux coupures de son.
       */
      if (!input || !input.length) return !this.seen;
      this.seen = true;
      const fr = parameters.frequency;
      const dt = parameters.detune;
      // résonance : 0..30 -> k 0..~3.9 (4 = auto-oscillation)
      const k = 3.95 * (1 - Math.exp(-parameters.q[0] / 8));
      const dr = parameters.drive[0];
      const dg = 1 + 6 * dr * dr; // gain d'entrée
      const makeup = (1 + 0.6 * k) / Math.sqrt(dg);
      const mode = this.mode;
      const os = 2 * sampleRate;
      for (let c = 0; c < output.length; c++) {
        const x = input[Math.min(c, input.length - 1)];
        const y = output[c];
        const st = this.s[c] || (this.s[c] = [0, 0, 0, 0]);
        let [y1, y2, y3, y4] = st;
        let u = 0;
        for (let n = 0; n < y.length; n++) {
          const f = clamp((fr.length > 1 ? fr[n] : fr[0]) * dmul(dt, n), 10, 20000);
          const g = 1 - Math.exp((-2 * PI * f) / os);
          const xin = x[n] * dg;
          for (let o = 0; o < 2; o++) {
            u = tanh(xin - k * y4);
            y1 += g * (u - y1);
            y2 += g * (y1 - y2);
            y3 += g * (y2 - y3);
            y4 += g * (y3 - y4);
          }
          let out;
          if (mode === 1) out = u - 4 * y1 + 6 * y2 - 4 * y3 + y4;
          else if (mode === 2) out = 2 * (y2 - 2 * y3 + y4);
          else if (mode === 3) out = u - 2 * y1 + 2 * y2;
          else out = y4;
          y[n] = out * makeup;
        }
        // état invalide (NaN, infini) : la voix repart de zéro au lieu de rester muette
        if (!(Math.abs(y4) < 1e6) || !(Math.abs(y1) < 1e6)) {
          st.fill(0);
          y.fill(0);
          continue;
        }
        // évite les nombres dénormalisés une fois la voix silencieuse
        st[0] = Math.abs(y1) < 1e-15 ? 0 : y1;
        st[1] = Math.abs(y2) < 1e-15 ? 0 : y2;
        st[2] = Math.abs(y3) < 1e-15 ? 0 : y3;
        st[3] = Math.abs(y4) < 1e-15 ? 0 : y4;
      }
      return true;
    }
  }

  class Svf extends scope.AudioWorkletProcessor {
    static get parameterDescriptors() {
      return PARAMS;
    }
    constructor(options) {
      super();
      this.mode = modeOf(options);
      this.s = [];
      this.seen = false; // a déjà reçu le son de sa voix
    }
    process(inputs, outputs, parameters) {
      const input = inputs[0];
      const output = outputs[0];
      if (!input || !input.length) return !this.seen; // voix terminée : nœud libéré (voir Ladder)
      this.seen = true;
      const fr = parameters.frequency;
      const dt = parameters.detune;
      // amortissement : 0..30 -> R 1..0.02 (Q 0.5..25)
      const R = Math.max(0.02, Math.exp(-parameters.q[0] / 7));
      const dr = parameters.drive[0];
      const dg = 1 + 3 * dr * dr;
      const mode = this.mode;
      for (let c = 0; c < output.length; c++) {
        const x = input[Math.min(c, input.length - 1)];
        const y = output[c];
        const st = this.s[c] || (this.s[c] = [0, 0]);
        let s1 = st[0];
        let s2 = st[1];
        let lastF = -1;
        let g = 0;
        let h = 0;
        for (let n = 0; n < y.length; n++) {
          const f = clamp((fr.length > 1 ? fr[n] : fr[0]) * dmul(dt, n), 10, sampleRate * 0.45);
          if (f !== lastF) {
            g = Math.tan((PI * f) / sampleRate);
            h = 1 / (1 + 2 * R * g + g * g);
            lastF = f;
          }
          const xin = tanh(x[n] * dg) / Math.sqrt(dg) * 1.2;
          const hp = (xin - (2 * R + g) * s1 - s2) * h;
          const bp = g * hp + s1;
          s1 = tanh(g * hp + bp); // légère saturation de l'intégrateur : caractère « SEM »
          const lp = g * bp + s2;
          s2 = g * bp + lp;
          y[n] = mode === 1 ? hp : mode === 2 ? bp * 2 * R : mode === 3 ? xin - 2 * R * bp : lp;
        }
        if (!(Math.abs(s1) < 1e6) || !(Math.abs(s2) < 1e6)) {
          st[0] = st[1] = 0;
          y.fill(0);
          continue;
        }
        st[0] = Math.abs(s1) < 1e-15 ? 0 : s1;
        st[1] = Math.abs(s2) < 1e-15 ? 0 : s2;
      }
      return true;
    }
  }

  /*
   * Oscillateur dent de scie synchronisé (hard sync) : l'oscillateur esclave tourne `ratio` fois plus vite que la
   * note et repart à zéro à chaque période de la note. Balayer le rapport donne l'attaque « métallique » des basses
   * darksynth. Les sauts (retour naturel et remise à zéro) sont adoucis par polyBLEP : la sortie a un échantillon
   * de retard pour corriger aussi l'échantillon qui précède le saut. Début et fin fixés à la création (start, end).
   */
  class SyncSaw extends scope.AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [
        { name: 'frequency', defaultValue: 110, minValue: 0, maxValue: 20000, automationRate: 'a-rate' },
        { name: 'detune', defaultValue: 0, minValue: -9600, maxValue: 9600, automationRate: 'a-rate' },
        { name: 'ratio', defaultValue: 2, minValue: 1, maxValue: 24, automationRate: 'a-rate' },
      ];
    }
    constructor(options) {
      super();
      const o = (options && options.processorOptions) || {};
      this.start = o.start || 0;
      this.end = o.end || Infinity;
      this.pm = 0; // phase de la note (maître)
      this.ps = 0; // phase de l'esclave
      this.prev = 0; // échantillon précédent (sortie retardée d'un échantillon)
      this.port.onmessage = (e) => {
        if (e.data && e.data.end != null) this.end = e.data.end + 0.05;
      };
    }
    process(inputs, outputs, parameters) {
      const y = outputs[0][0];
      const t0 = scope.currentTime;
      if (t0 > this.end) return false;
      const fr = parameters.frequency;
      const dt = parameters.detune;
      const ra = parameters.ratio;
      const sr = scope.sampleRate;
      let pm = this.pm;
      let ps = this.ps;
      let prev = this.prev;
      for (let n = 0; n < y.length; n++) {
        if (t0 + n / sr < this.start) {
          y[n] = 0;
          continue;
        }
        const f = (fr.length > 1 ? fr[n] : fr[0]) * (dt.length > 1 ? Math.pow(2, dt[n] / 1200) : dt[0] ? Math.pow(2, dt[0] / 1200) : 1);
        const dM = clamp(f / sr, 0, 0.45);
        const dS = clamp(dM * (ra.length > 1 ? ra[n] : ra[0]), 1e-9, 0.45);
        pm += dM;
        ps += dS;
        let before = 0; // correction de l'échantillon précédent
        let after = 0; // et de celui-ci
        const step = (h, d) => {
          // saut de hauteur h, survenu d échantillon(s) avant celui-ci (0..1)
          before += (h / 2) * d * d;
          after += (h / 2) * (2 * d - d * d - 1);
        };
        if (pm >= 1) {
          pm -= 1;
          const d = Math.min(1, pm / dM);
          let at = ps - d * dS; // phase de l'esclave au moment de la remise à zéro
          if (at >= 1) {
            step(-2, Math.min(1, (ps - 1) / dS));
            at -= 1;
          }
          step(-2 * at, d);
          ps = d * dS;
        } else if (ps >= 1) {
          ps -= 1;
          step(-2, Math.min(1, ps / dS));
        }
        const cur = 2 * ps - 1 + after;
        y[n] = prev + before;
        prev = cur;
      }
      this.pm = pm;
      this.ps = ps;
      this.prev = prev;
      return true;
    }
  }

  scope.registerProcessor('ss-sync', SyncSaw);
  scope.registerProcessor('ss-ladder', Ladder);
  scope.registerProcessor('ss-svf', Svf);
}

SS.filters = (() => {
  const states = new WeakMap(); // ctx -> { ready, promise } : un module par moteur (js/audio.js, moteur direct)
  const MODES = { lowpass: 0, highpass: 1, bandpass: 2, notch: 3 };

  /** Charge le module (URL Blob : fonctionne aussi en ouvrant index.html directement). */
  function load(ctx) {
    const known = states.get(ctx);
    if (known) return known.promise;
    const st = { ready: false, promise: null };
    states.set(ctx, st);
    if (!ctx.audioWorklet) {
      st.promise = Promise.reject(new Error('AudioWorklet indisponible'));
      st.promise.catch(() => {});
      return st.promise;
    }
    const url = URL.createObjectURL(new Blob([`(${ssFiltersModule.toString()})(globalThis);`], { type: 'application/javascript' }));
    st.promise = ctx.audioWorklet
      .addModule(url)
      .then(() => {
        st.ready = true;
      })
      .finally(() => URL.revokeObjectURL(url));
    st.promise.catch((e) => console.warn('Filtres ladder / SEM : module audio non chargé', e));
    return st.promise;
  }

  const ready = (ctx) => !!(states.get(ctx) && states.get(ctx).ready);
  let alive = 0; // filtres ladder / SEM de voix pas encore libérés (mesure de fuite, mode Diagnostic)
  const aliveCount = () => alive;

  /**
   * Filtre d'une voix. Renvoie { input, output, freqs, detunes } où `freqs` liste les AudioParam de fréquence
   * à automatiser (l'enveloppe de filtre les pilote tous de la même façon) et `detunes` les décalages en cents
   * (modulation par LFO), `qs` les résonances [{ param, base }] (automation par temps, js/beatauto.js).
   * Si le module n'est pas encore prêt, ladder / SEM retombent sur le 24 dB.
   */
  function create(ctx, p) {
    const type = p.filter || 'lowpass';
    let model = p.ftype || '12db';
    if ((model === 'ladder' || model === 'sem') && !ready(ctx)) {
      load(ctx);
      model = '24db';
    }
    if (model === 'ladder' || model === 'sem') {
      const node = new AudioWorkletNode(ctx, model === 'ladder' ? 'ss-ladder' : 'ss-svf', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        channelCountMode: 'explicit',
        outputChannelCount: [1],
        processorOptions: { mode: MODES[type] ?? 0 },
      });
      node.parameters.get('q').value = Math.max(0, p.q);
      node.parameters.get('drive').value = Math.max(0, Math.min(1, p.fdrive ?? 0.5));
      const qp = node.parameters.get('q');
      alive++;
      let done = false;
      // fin de la voix : on débranche le filtre (son entrée devient vide, le processeur renvoie false et s'arrête)
      const dispose = () => {
        if (done) return;
        done = true;
        alive--;
        try {
          node.disconnect();
        } catch (e) {
          /* déjà débranché */
        }
      };
      return { dispose, input: node, output: node, freqs: [node.parameters.get('frequency')], detunes: [node.parameters.get('detune')], qs: [{ param: qp, base: qp.value, max: 40 }] };
    }
    const bq = (q) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      return f;
    };
    const q = Math.max(0.0001, p.q);
    const f1 = bq(q);
    const qs = [{ param: f1.Q, base: q, max: 30 }];
    if (model !== '24db') return { input: f1, output: f1, freqs: [f1.frequency], detunes: [f1.detune], qs };
    // 24 dB : deuxième étage sans pic (Q en dB pour passe-bas / passe-haut : -3 dB ≈ Butterworth)
    const f2 = bq(type === 'lowpass' || type === 'highpass' ? -3 : q);
    f1.connect(f2);
    if (!(type === 'lowpass' || type === 'highpass')) qs.push({ param: f2.Q, base: q, max: 30 });
    return { input: f1, output: f2, freqs: [f1.frequency, f2.frequency], detunes: [f1.detune, f2.detune], qs };
  }

  /**
   * Oscillateur synchronisé d'une voix (dent de scie, js/audio.js synthVoice) entre `start` et `end` (temps audio) ;
   * null si le module n'est pas encore chargé (la voix garde alors un oscillateur ordinaire).
   */
  function syncOsc(ctx, start, end) {
    if (!ready(ctx)) {
      load(ctx);
      return null;
    }
    return new AudioWorkletNode(ctx, 'ss-sync', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { start, end } });
  }

  return { load, ready, create, syncOsc, aliveCount };
})();
