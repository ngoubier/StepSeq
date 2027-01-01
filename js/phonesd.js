/*
 * Réglages du son d'un musicien dans les chansons du téléphone (onde, filtre, enveloppe, LFO, effets), sans DOM.
 *
 * La recette les garde par musicien et par son : r.mus[id].shape = { jeton du son: { réglage: valeur } }. Changer de son
 * retrouve donc le son tel quel, et revenir au précédent retrouve ses réglages. À la construction de la chanson
 * (SS.phoneSong.build), apply() les pose sur les pistes du musicien : track.sd (synthé) et track.fx (effets), les mêmes
 * clés que sur l'ordinateur, où ils restent modifiables.
 *
 * Expose SS.phoneSd : PARAMS, WAVES, TIMES, SHAPES, DESTS, RATES, clean, tokOf, own, set, reset, changed, patch,
 * apply, params (les valeurs affichées d'une piste), toUnit / fromUnit (curseurs 0..1), text.
 * Utilisé par js/phonesong.js, js/phonesdui.js et js/phone.js.
 */
window.SS = window.SS || {};
SS.phoneSd = (() => {
  const lin = (min, max) => ({ min, max, to: (x) => min + (max - min) * x, from: (v) => (v - min) / (max - min) });
  const sq = (max) => ({ min: 0, max, to: (x) => max * x * x, from: (v) => Math.sqrt(Math.max(0, v) / max) });
  const log = (min, max) => ({ min, max, to: (x) => min * Math.pow(max / min, x), from: (v) => Math.log(Math.max(min, v) / min) / Math.log(max / min) });
  const pct = (v) => `${Math.round(v * 100)} %`;
  const time = (v) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(1).replace('.', ',')} s`);

  /* Les curseurs : échelle, texte, et où la valeur se range (sd : le synthé ; fx : les effets de la piste). */
  const PARAMS = {
    pw: { label: 'Largeur', ...lin(0.05, 0.95), fmt: pct },
    sub: { label: 'Sub', ...lin(0, 1), fmt: pct },
    detune: { label: 'Désaccord', ...lin(0, 50), fmt: (v) => `${Math.round(v)} cents` },
    cutoff: { label: 'Cut off', ...log(30, 20000), fmt: (v) => (v < 1000 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1).replace('.', ',')} kHz`) },
    q: { label: 'Résonance', ...lin(0, 24), fmt: (v) => pct(v / 24) },
    env: { label: 'Mouvement', ...lin(0, 6), fmt: (v) => pct(v / 6) },
    drive: { label: 'Saturation', ...lin(0, 1), fmt: pct },
    attack: { label: 'Attaque', ...log(0.003, 4), fmt: time },
    decay: { label: 'Decay', ...log(0.01, 6), fmt: time },
    sustain: { label: 'Sustain', ...lin(0, 1), fmt: pct },
    release: { label: 'Release', ...log(0.01, 8), fmt: time },
    glide: { label: 'Glide', ...sq(1), fmt: (v) => (v ? time(v) : 'non') },
    lfo1Amt: { label: 'Force', ...lin(0, 1), fmt: pct },
    delay: { label: 'Écho', ...lin(0, 0.8), fmt: (v) => pct(v / 0.8), fx: true },
    sendHall: { label: 'Réverbe', ...lin(0, 1), fmt: pct, fx: true },
    chorus: { label: 'Chorus', ...lin(0, 1), fmt: pct, fx: true },
  };
  const WAVES = [['sawtooth', 'Dent de scie'], ['square', 'Carré'], ['triangle', 'Triangle'], ['sine', 'Sinus'], ['supersaw', 'Supersaw'], ['pulse', 'Pulse']];
  const FILTERS = [['lowpass', 'Passe-bas'], ['highpass', 'Passe-haut'], ['bandpass', 'Passe-bande']];
  const DESTS = [['off', 'Aucun'], ['cutoff', 'Filtre'], ['pitch', 'Hauteur'], ['amp', 'Volume']];
  const RATES = [['b1', '1 mesure'], ['n4', '1/4'], ['n8', '1/8'], ['n16', '1/16']];
  const SHAPES = [['sine', 'Sinus'], ['triangle', 'Triangle'], ['square', 'Carré'], ['rampup', 'Scie']];
  const TIMES = [['1/4', '1/4'], ['3/16', '1/8 pointée'], ['1/8', '1/8'], ['1/16', '1/16']];
  /** Quantité du moteur pour la force 100 % : 3 octaves de filtre, un demi-ton de vibrato, tout le volume. */
  const LFO_MAX = { cutoff: 0.75, pitch: 1 / 12, amp: 1, pw: 1, pan: 1 };

  const CHOICES = { wave: WAVES, filter: FILTERS, lfo1Dest: DESTS, lfo1Shape: SHAPES, lfo1Rate: RATES, delayTime: TIMES };
  const FX_KEYS = ['delay', 'delayTime', 'sendHall', 'chorus'];

  /** Réglages d'un son relus (chanson enregistrée, fichier) : clés connues, valeurs dans leurs bornes. */
  function cleanOne(x) {
    const out = {};
    Object.entries(x && typeof x === 'object' ? x : {}).forEach(([k, v]) => {
      if (CHOICES[k]) {
        if (CHOICES[k].some(([id]) => id === v)) out[k] = v;
      } else if (PARAMS[k] && Number.isFinite(v)) out[k] = Math.max(PARAMS[k].min, Math.min(PARAMS[k].max, v));
    });
    return out;
  }
  function clean(shape) {
    const out = {};
    Object.entries(shape && typeof shape === 'object' ? shape : {}).forEach(([tok, x]) => {
      const one = cleanOne(x);
      if (/^[\w@:.-]{1,80}$/.test(tok) && tok !== '__proto__' && Object.keys(one).length) out[tok] = one;
    });
    return Object.keys(out).length ? out : null;
  }

  /** Jeton du son que joue le musicien. */
  function tokOf(r, id) {
    const st = r.mus[id];
    if (!st) return null;
    if (st.son === 'pc') return 'pc'; // son réglé sur l'ordinateur (js/phonepc.js)
    if (typeof st.snd === 'string') return st.snd; // son imposé hors de la liste
    const list = SS.phoneSong.sounds(id, r);
    return (list[st.pick] || list[0] || {}).tok || null;
  }
  /** Les réglages posés sur le son actuel du musicien (objet vide : le son d'origine). */
  const own = (r, id) => (r.mus[id] && r.mus[id].shape && r.mus[id].shape[tokOf(r, id)]) || {};
  const changed = (r, id) => Object.keys(own(r, id)).length > 0;

  /** Pose des réglages ({ clé: valeur }) sur le son actuel du musicien. */
  function set(r, id, values) {
    const st = r.mus[id];
    const tok = tokOf(r, id);
    if (!st || !tok) return;
    const one = { ...own(r, id), ...cleanOne(values) };
    st.shape = { ...(st.shape || {}), [tok]: one };
  }
  /** ↶ Son d'origine. */
  function reset(r, id) {
    const st = r.mus[id];
    if (!st || !st.shape) return;
    delete st.shape[tokOf(r, id)];
    if (!Object.keys(st.shape).length) delete st.shape;
  }

  /** Un son qui a un synthé ou des effets à régler : ni batterie, ni Sampler, ni Juno, ni module Ambient. */
  function canShape(track) {
    if (!track || track.type === 'drum' || track.family === 'sampler') return false;
    const inst = SS.findInstrument(track.family, track.instrument);
    return !!inst && !['analog', 'sampler', 'ambient'].includes(inst.kind);
  }
  /** Un synthé (il a un oscillateur) : l'onde, le sub et le désaccord s'y règlent ; pas sur un instrument enregistré. */
  const isSynth = (track) => SS.findInstrument(track.family, track.instrument).kind === 'synth';

  /** Les changements à porter sur la piste (dont les réglages sont ceux d'origine) : { sd, fx }. */
  function patch(track, values) {
    const base = SS.soundParams(track);
    const sd = {};
    const fx = {};
    Object.entries(values).forEach(([k, v]) => ((FX_KEYS.includes(k) ? fx : sd)[k] = v));
    // l'unisson suit l'onde et le désaccord, comme sur l'ordinateur
    const wave = sd.wave || base.wave;
    let voices = base.voices;
    if (sd.wave === 'supersaw' && voices < 3) voices = 5;
    else if (sd.wave && base.wave === 'supersaw' && sd.wave !== 'supersaw') voices = 1;
    if (sd.detune > 0 && voices < 2 && wave !== 'supersaw') voices = 2;
    if (voices !== base.voices) sd.voices = voices;
    // passe-haut ou passe-bande sur une coupure tout en haut : plus rien ne passerait
    const cut = sd.cutoff ?? base.cutoff;
    if (sd.cutoff == null && sd.filter && sd.filter !== base.filter) {
      if (sd.filter === 'highpass' && cut > 2000) sd.cutoff = 300;
      if (sd.filter === 'bandpass' && cut > 6000) sd.cutoff = 1200;
    }
    // LFO : la force reste la même quand il change de destination
    const dest = sd.lfo1Dest || base.lfo1Dest;
    if (dest !== 'off' && (sd.lfo1Dest != null || sd.lfo1Amt != null)) {
      const force = sd.lfo1Amt ?? (base.lfo1Dest !== 'off' ? Math.min(1, Math.abs(base.lfo1Amt) / LFO_MAX[base.lfo1Dest]) : 0.5);
      sd.lfo1Amt = force * (LFO_MAX[dest] || 1);
    }
    const f = SS.fxParams(track);
    if (fx.delay > 0 && !f.delay) Object.assign(fx, { delayTime: fx.delayTime || '3/16', delayFeedback: 0.35 });
    if (fx.chorus > 0 && !f.chorus) Object.assign(fx, { chorusRate: 0.6, chorusDepth: 0.5 });
    return { sd, fx };
  }

  /** Pose les réglages de chaque musicien sur ses pistes. */
  function apply(proj, r) {
    proj.tracks.forEach((t) => {
      const id = SS.phoneSong.playerOfTrack(t);
      const values = id && r.mus[id] ? own(r, id) : null;
      if (!values || !Object.keys(values).length || !canShape(t)) return;
      const { sd, fx } = patch(t, values);
      if (Object.keys(sd).length) t.sd = { ...(t.sd || {}), ...sd };
      if (Object.keys(fx).length) t.fx = { ...(t.fx || {}), ...fx };
    });
    return proj;
  }

  /** Les valeurs affichées pour une piste d'origine et les réglages posés dessus. */
  function params(track, values) {
    const { sd, fx } = patch(track, values);
    const p = { ...SS.soundParams({ ...track, sd: { ...(track.sd || {}), ...sd } }), ...SS.fxParams({ ...track, fx: { ...(track.fx || {}), ...fx } }) };
    const dest = p.lfo1Dest;
    p.lfo1Amt = values.lfo1Amt ?? (dest && dest !== 'off' ? Math.min(1, Math.abs(p.lfo1Amt) / (LFO_MAX[dest] || 1)) : 0.5);
    return p;
  }

  const toUnit = (k, v) => Math.max(0, Math.min(1, PARAMS[k].from(v)));
  const fromUnit = (k, x) => +PARAMS[k].to(Math.max(0, Math.min(1, x))).toPrecision(4);
  const text = (k, v) => PARAMS[k].fmt(v);

  return { PARAMS, WAVES, FILTERS, DESTS, RATES, SHAPES, TIMES, clean, tokOf, own, set, reset, changed, canShape, isSynth, patch, apply, params, toUnit, fromUnit, text };
})();
