/*
 * Clavier MIDI branché (Web MIDI : Chrome sur Android ou sur ordinateur ; Safari et l'iPhone ne l'ont pas).
 * Fichier commun : la page téléphone s'en sert dans Jouer et Pas (js/phone.js), le mode Jouer de l'ordinateur dans
 * js/live.js.
 *
 *   SS.midiIn.parse(octets)      -> { type: 'on'|'off'|'cc'|'bend', ch, note, vel, cc, val, bend } ou null (fonction pure)
 *   SS.midiIn.GM_DRUMS           note General MIDI -> son de batterie (bd, sd, cp, hh, oh, cr)
 *   SS.midiIn.supported()        le navigateur sait parler MIDI (page https)
 *   SS.midiIn.start(cb)          demande l'accord (la 1re fois, Chrome affiche sa question) ; cb(message) à chaque
 *                                message de tous les claviers branchés. Promesse de true (accordé) ou false.
 *   SS.midiIn.inputs()           noms des claviers branchés en ce moment
 *   SS.midiIn.onChange(fn)       fn() quand un clavier est branché ou débranché
 *   SS.midiIn.granted()          l'accord a été donné dans cette page
 *   SS.midiIn.handler()          la fonction qui reçoit les notes en ce moment (start(autre) la remplace)
 *   SS.midiIn.request()          demande l'accord sans changer qui reçoit les notes (Console Live)
 *   SS.midiIn.tap(fn)            fn(message) voit chaque message avant le receveur ; s'il rend true, le message
 *                                s'arrête là (potards d'un contrôleur reliés à la Console Live). Rend de quoi l'enlever.
 *   Chaque message porte aussi src (nom de l'appareil) et at (heure d'arrivée).
 */
(function (root) {
  const SS = (root.SS = root.SS || {});

  /** Un message MIDI brut (tableau d'octets) en événement lisible ; null pour ce qui ne sert pas (horloge, sysex…). */
  function parse(data) {
    if (!data || data.length < 2) return null;
    const st = data[0] & 0xf0;
    const ch = data[0] & 0x0f;
    const a = data[1] & 0x7f;
    const b = data.length > 2 ? data[2] & 0x7f : 0;
    if (st === 0x90 && b > 0) return { type: 'on', ch, note: a, vel: b };
    if (st === 0x80 || (st === 0x90 && b === 0)) return { type: 'off', ch, note: a };
    if (st === 0xb0) return { type: 'cc', ch, cc: a, val: b };
    // pitch bend : 14 bits, 8192 au milieu, ramené de -1 à 1
    if (st === 0xe0) return { type: 'bend', ch, bend: Math.max(-1, Math.min(1, ((b << 7) + a - 8192) / 8191)) };
    return null;
  }

  /** Carte General MIDI des batteries : les notes que les claviers et les pads envoient d'habitude. */
  const GM_DRUMS = { 35: 'bd', 36: 'bd', 37: 'sd', 38: 'sd', 40: 'sd', 39: 'cp', 42: 'hh', 44: 'hh', 46: 'oh', 49: 'cr', 57: 'cr' };

  const nav = () => (typeof navigator !== 'undefined' ? navigator : null);
  const supported = () => !!(nav() && typeof nav().requestMIDIAccess === 'function') && root.isSecureContext !== false;

  const st = { access: null, cb: null, change: [], asking: null, taps: [] };
  function hook() {
    if (!st.access) return;
    st.access.inputs.forEach((inp) => {
      inp.onmidimessage = (e) => {
        const m = parse(e.data);
        if (!m) return;
        m.at = e.timeStamp || 0; // arrivée dans la page (même horloge que performance.now)
        m.src = inp.name || '';
        for (const fn of st.taps) if (fn(m) === true) return;
        if (st.cb) st.cb(m);
      };
    });
  }
  function start(cb) {
    st.cb = cb;
    if (st.access) return Promise.resolve(true);
    if (!supported()) return Promise.resolve(false);
    if (!st.asking) {
      st.asking = Promise.resolve()
        .then(() => nav().requestMIDIAccess({ sysex: false }))
        .then((acc) => {
          st.access = acc;
          hook();
          acc.onstatechange = () => {
            hook(); // un clavier branché après coup est écouté lui aussi
            st.change.forEach((fn) => fn());
          };
          return true;
        })
        .catch(() => false)
        .finally(() => (st.asking = null));
    }
    return st.asking;
  }
  function inputs() {
    if (!st.access) return [];
    const out = [];
    st.access.inputs.forEach((inp) => inp.state !== 'disconnected' && out.push(inp.name || 'Clavier MIDI'));
    return out;
  }
  /** L'accord a-t-il déjà été donné à ce site (sans rien demander) ? Promesse de true / false. */
  function wasGranted() {
    const n = nav();
    if (!supported() || !n.permissions || !n.permissions.query) return Promise.resolve(false);
    return n.permissions
      .query({ name: 'midi' })
      .then((p) => p.state === 'granted')
      .catch(() => false);
  }

  SS.midiIn = {
    parse,
    GM_DRUMS,
    supported,
    start,
    inputs,
    wasGranted,
    granted: () => !!st.access,
    handler: () => st.cb, // à qui vont les notes en ce moment (le Looper le reprend, puis le rend)
    request: () => start(st.cb),
    tap: (fn) => {
      st.taps.push(fn);
      return () => (st.taps = st.taps.filter((f) => f !== fn));
    },
    onChange: (fn) => st.change.push(fn),
  };
})(typeof window !== 'undefined' ? window : globalThis);
