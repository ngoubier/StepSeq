/*
 * Console Live au contrôleur MIDI : les potards et faders d'un contrôleur (Launch Control XL ou n'importe lequel)
 * tournent les boutons de la Console Live (js/liveconsole.js), et s'enregistrent comme les gestes à la souris.
 *
 *   SS.liveMidi.init({ tracks, knobsFor, current, changed })   reçoit de js/liveconsolepanel.js : les pistes de la
 *        console, les réglages d'une tranche, la valeur montrée d'un réglage (0 à 1) et de quoi redessiner
 *   SS.liveMidi.onMessage(m)        un message de SS.midiIn (tap) ; rend true s'il est pris par la console
 *   SS.liveMidi.setLearning(on) / learning() / setWait(tid, k) / wait()   mode « Apprendre »
 *   SS.liveMidi.links() / unlink(ctl) / clear()   liens de l'appareil en cours : [{ ctl, tid, k, label }]
 *   SS.liveMidi.isLcxl() / column(tid) / setColumn(tid, n) / columnsInOrder()   Launch Control XL : une colonne par piste
 *   SS.liveMidi.labelOf(tid, k) / ghost(tid, k)   étiquette (A1, F3, CC 21) et position d'un potard pas encore rattrapé
 *
 * Fonctions pures (testées sous Node) : lcxlLabel, columnTargets, crossed, ctlKey.
 * Les liens sont gardés par appareil dans le navigateur (localStorage « stepseq.liveMidi »), pas dans la chanson.
 * Rattrapage : un potard ne prend la main qu'en croisant la valeur du réglage, pour que le son ne saute pas.
 */
window.SS = window.SS || {};

SS.liveMidi = (() => {
  const LC = () => SS.liveConsole;
  const BA = () => SS.beatAuto;
  const STORE = 'stepseq.liveMidi';
  const RELEASE_MS = 500; // un potard immobile depuis ce temps est « lâché »

  /* ---------- Launch Control XL (modèle d'usine : 3 rangées de 8 potards, 8 faders) ---------- */
  const LCXL_ROWS = { A: 13, B: 29, C: 49, F: 77 };
  const isLcxlName = (name) => /launch\s*control\s*xl/i.test(name || '');
  /** CC → « A1 » … « F8 » sur un Launch Control XL ; null sinon. */
  function lcxlLabel(cc) {
    for (const [r, b] of Object.entries(LCXL_ROWS)) if (cc >= b && cc < b + 8) return r + (cc - b + 1);
    return null;
  }
  /** Réglages d'une piste rangés dans une colonne : A = premier bouton (filtre), B = Résonance ou Mouvement, C = Délai ou Espace, F = Volume. */
  function columnTargets(ks) {
    const has = (k) => ks.includes(k);
    const A = ks[0] && ks[0] !== 'vol' ? ks[0] : null;
    const B = ['res', 'mov', 'dj'].find((k) => has(k) && k !== A) || null;
    const C = ['echo', 'hall'].find(has) || null;
    const F = has('vol') ? 'vol' : null;
    return { A, B, C, F };
  }
  /** Un contrôle : canal et CC ; « * » = tout canal (liens des colonnes du Launch Control XL, qui change de canal avec ses modèles). */
  const ctlKey = (ch, cc) => `${ch}:${cc}`;
  /** Le potard a-t-il rejoint la valeur (de prev à v, il passe par cur ou s'en approche à 3 %) ? */
  const crossed = (prev, v, cur) => Math.abs(v - cur) < 0.03 || (prev != null && (prev - cur) * (v - cur) <= 0);

  /** @type {{ tracks: () => any[], knobsFor: (t: any) => string[], current: (tid: string, k: string) => number, changed: () => void }} */
  let app = { tracks: () => [], knobsFor: () => [], current: () => 0, changed() {} };
  const st = { dev: '', lastSaved: '', learning: false, wait: null, phys: new Map(), caught: new Set(), timers: new Map(), data: null };

  /* ---------- liens gardés ---------- */
  function load() {
    if (st.data) return st.data;
    try {
      st.data = JSON.parse(localStorage.getItem(STORE) || '{}') || {};
    } catch {
      st.data = {};
    }
    return st.data;
  }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(load()));
    } catch {
      /* stockage plein ou refusé : les liens valent pour cette visite */
    }
  }
  const LAST = 'stepseq.liveMidi.last'; // dernier contrôleur vu : ses liens s'affichent avant même l'accord MIDI
  function lastDev() {
    try {
      return localStorage.getItem(LAST) || '';
    } catch {
      return '';
    }
  }
  function devName() {
    const ins = SS.midiIn && SS.midiIn.granted && SS.midiIn.granted() ? SS.midiIn.inputs() : [];
    const n = (st.dev && ins.includes(st.dev) && st.dev) || ins.find(isLcxlName) || ins[0] || st.dev || lastDev();
    if (n && n !== st.lastSaved) {
      st.lastSaved = n;
      try {
        localStorage.setItem(LAST, n);
      } catch {
        /* rien */
      }
    }
    return n;
  }
  function dev() {
    const d = load();
    const n = devName() || '—';
    return (d[n] = d[n] || { links: {}, cols: {} });
  }
  const isLcxl = () => isLcxlName(devName());

  function init(a) {
    app = { ...app, ...a };
  }

  /** Les liens des colonnes du Launch Control XL, refaits depuis cols. */
  function applyColumns() {
    const D = dev();
    for (const c of Object.keys(D.links)) if (c.startsWith('*:') && lcxlLabel(+c.slice(2))) delete D.links[c];
    for (const t of app.tracks()) {
      const n = D.cols[t.id];
      if (!n) continue;
      const tg = columnTargets(app.knobsFor(t));
      for (const [r, k] of Object.entries(tg)) {
        if (!k) continue;
        const id = `${t.id}|${k}`;
        for (const [c, v] of Object.entries(D.links)) if (v === id) delete D.links[c]; // un réglage = un seul potard
        D.links[ctlKey('*', LCXL_ROWS[r] + n - 1)] = id;
        st.caught.delete(id);
      }
    }
    save();
    app.changed();
  }
  /** Une colonne par piste, dans l'ordre de la console (8 au plus). */
  function columnsInOrder() {
    const D = dev();
    D.cols = {};
    app.tracks().slice(0, 8).forEach((t, i) => (D.cols[t.id] = i + 1));
    applyColumns();
  }
  function setColumn(tid, n) {
    const D = dev();
    if (n) for (const k of Object.keys(D.cols)) if (D.cols[k] === n) delete D.cols[k]; // la colonne quitte l'autre piste
    if (n) D.cols[tid] = n;
    else delete D.cols[tid];
    applyColumns();
  }
  const column = (tid) => dev().cols[tid] || 0;
  /** À l'ouverture : un Launch Control XL sans aucun lien pour ces pistes reçoit une colonne par piste. */
  function autoColumns() {
    if (!isLcxl()) return;
    const D = dev();
    const ids = new Set(app.tracks().map((t) => t.id));
    const used = Object.values(D.links).some((v) => ids.has(v.split('|')[0])) || Object.keys(D.cols).some((tid) => ids.has(tid));
    if (!used && ids.size) columnsInOrder();
  }

  function targetOf(ch, cc) {
    const L = dev().links;
    return L[ctlKey(ch, cc)] || L[ctlKey('*', cc)] || null;
  }
  function label(ctl) {
    const cc = +ctl.split(':')[1];
    return (isLcxl() && lcxlLabel(cc)) || 'CC ' + cc;
  }
  function links() {
    const ids = new Set(app.tracks().map((t) => t.id));
    return Object.entries(dev().links)
      .map(([ctl, id]) => {
        const [tid, k] = id.split('|');
        return { ctl, tid, k, label: label(ctl) };
      })
      .filter((l) => ids.has(l.tid))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }));
  }
  function labelOf(tid, k) {
    const l = links().find((x) => x.tid === tid && x.k === k);
    return l ? l.label : '';
  }
  function unlink(ctl) {
    const D = dev();
    const id = D.links[ctl];
    delete D.links[ctl];
    if (id) st.caught.delete(id);
    save();
    app.changed();
  }
  function clear() {
    const D = dev();
    const ids = new Set(app.tracks().map((t) => t.id));
    for (const [c, v] of Object.entries(D.links)) if (ids.has(v.split('|')[0])) delete D.links[c];
    for (const tid of Object.keys(D.cols)) if (ids.has(tid)) delete D.cols[tid];
    save();
    app.changed();
  }

  /* ---------- messages ---------- */
  function learnCtl(m) {
    const D = dev();
    const id = `${st.wait.tid}|${st.wait.k}`;
    for (const [c, v] of Object.entries(D.links)) if (v === id) delete D.links[c];
    const lcxl = isLcxl() && lcxlLabel(m.cc);
    delete D.links[ctlKey(m.ch, m.cc)];
    delete D.links[ctlKey('*', m.cc)];
    D.links[lcxl ? ctlKey('*', m.cc) : ctlKey(m.ch, m.cc)] = id;
    st.caught.delete(id);
    st.phys.set(id, m.val / 127);
    st.wait = null;
    save();
    app.changed();
  }
  function onMessage(m) {
    if (!m || m.type !== 'cc' || !LC().isOpen()) return false;
    if (m.src && m.src !== st.dev) st.dev = m.src;
    if (st.learning && st.wait) {
      learnCtl(m);
      return true;
    }
    const id = targetOf(m.ch, m.cc);
    if (!id) return false;
    const [tid, k] = id.split('|');
    if (!BA().P[k]) return true;
    const v = m.val / 127;
    const prev = st.phys.get(id);
    st.phys.set(id, v);
    if (!st.caught.has(id)) {
      if (!crossed(prev, v, app.current(tid, k))) return true; // pas encore rattrapé : le trait bleu bouge seul
      st.caught.add(id);
    }
    const X = BA().P[k];
    const val = X.min + v * (X.max - X.min);
    if (st.timers.has(id)) {
      clearTimeout(st.timers.get(id));
      LC().move(tid, k, val);
    } else LC().touch(tid, k, val);
    st.timers.set(id, setTimeout(() => {
      st.timers.delete(id);
      LC().release(tid, k);
      st.caught.delete(id); // lâché : la courbe peut repartir ailleurs, il faudra la rattraper
      if (Math.abs(app.current(tid, k) - v) < 0.03) st.caught.add(id);
    }, RELEASE_MS));
    return true;
  }
  /** Position du potard pas encore rattrapé (0 à 1), ou null. */
  const ghost = (tid, k) => {
    const id = `${tid}|${k}`;
    return !st.caught.has(id) && st.phys.has(id) ? st.phys.get(id) : null;
  };
  const turning = (tid, k) => st.timers.has(`${tid}|${k}`);

  return {
    lcxlLabel,
    columnTargets,
    crossed,
    ctlKey,
    isLcxlName,
    init,
    onMessage,
    learning: () => st.learning,
    setLearning: (on) => {
      st.learning = !!on;
      st.wait = null;
      app.changed();
    },
    wait: () => st.wait,
    setWait: (tid, k) => {
      st.wait = st.wait && st.wait.tid === tid && st.wait.k === k ? null : { tid, k };
      app.changed();
    },
    links,
    unlink,
    clear,
    labelOf,
    ghost,
    turning,
    isLcxl,
    device: devName,
    column,
    setColumn,
    columnsInOrder,
    autoColumns,
  };
})();
