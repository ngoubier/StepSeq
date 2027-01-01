/*
 * Looper sur le téléphone (telephone.html) : la même fenêtre que sur l'ordinateur (js/looperpanel.js), branchée sur
 * une chanson à part, rangée dans « Mes chansons » (js/store.js).
 *
 * SS.phoneLooper.open({ project, title, onClose }) : project = chanson du Looper à reprendre (null : une nouvelle,
 * une seule scène « Looper 1 ») ; title = titre d'une nouvelle chanson ; onClose(id) quand la fenêtre se ferme (id de
 * la chanson rangée, null si elle n'a aucune couche).
 * SS.phoneLooper.isLooper(project) : la chanson est-elle faite au Looper (sa scène a des couches) ?
 * La lecture passe par le moteur complet (SS.audio), en direct, pas par l'écoute pré-calculée du téléphone.
 * Utilisé par js/phone.js (bouton « Looper » de l'accueil, Modifier d'une chanson du Looper).
 */
window.SS = window.SS || {};

SS.phoneLooper = (() => {
  let proj = null;
  let done = null;
  let ready = false;
  let saveT = null;

  const looperScene = (p) => p && (p.scenes || []).find((sc) => sc.looper && sc.looper.layers && sc.looper.layers.length);
  const isLooper = (p) => !!looperScene(p);

  /** Une chanson vide dont la seule scène est celle du Looper. */
  function fresh(title) {
    const p = SS.newProject();
    p.title = title || 'Looper';
    p.tempo = 100;
    const sc = SS.currentScene(p);
    sc.name = 'Looper 1';
    sc.looper = { layers: [] };
    return p;
  }

  /**
   * L'arrangement d'une chanson du Looper : ses boucles jouées (A, B, C, D) dans l'ordre, chacune répétée sur
   * 8 mesures environ.
   */
  function arrange(p) {
    const full = p.scenes.filter((sc) => sc.looper && sc.looper.layers && sc.looper.layers.length);
    if (!full.length) return;
    const rep = (sc) => Math.max(1, Math.round(8 / Math.max(1, sc.id === p.current ? p.bars : sc.bars || p.bars)));
    if (p.scenes.every((sc) => sc.looper)) p.song = full.map((sc) => ({ scene: sc.id, repeat: rep(sc) }));
    else full.forEach((sc) => !p.song.some((b) => b.scene === sc.id) && p.song.push({ scene: sc.id, repeat: 1 }));
  }
  async function save() {
    clearTimeout(saveT);
    saveT = null;
    if (!proj || !isLooper(proj)) return null;
    SS.commitScene(proj);
    arrange(proj);
    await SS.store.put(proj, SS.serialize(proj));
    return proj.id;
  }
  let failed = false; // on ne prévient qu'une fois, jusqu'au prochain enregistrement réussi
  const saveSoon = () => {
    clearTimeout(saveT);
    saveT = setTimeout(() => save().then(() => (failed = false), (e) => {
      console.warn('Looper', e);
      if (!failed) SS.phoneLooper.toast(`Pas enregistré : ${SS.phoneUnsaved.why(e).toLowerCase()}`);
      failed = true;
    }), 400);
  };

  function init() {
    if (ready) return;
    ready = true;
    SS.looperPanel.init({
      project: () => proj,
      changed: saveSoon,
      play: (extra = {}) => {
        if (SS.audio.isPlaying()) return;
        SS.audio.start(() => proj, () => {}, { from: 0, preroll: extra.preroll || 0, live: extra.live });
      },
      stop: () => {
        if (SS.audio.isPlaying() || SS.audio.isPaused()) SS.audio.stop();
      },
      switchScene: (id) => SS.loadScene(proj, id),
      setBarsQuiet: (n) => {
        proj.bars = n;
        SS.resizeProject(proj);
      },
      removeTracks: (list) => {
        const ids = new Set(list.map((t) => t.id));
        proj.tracks = proj.tracks.filter((t) => !ids.has(t.id));
        proj.scenes.forEach((sc) => sc.data && ids.forEach((id) => delete sc.data[id]));
        ids.forEach((id) => SS.audio.removeTrack(id));
        return ids;
      },
      renderAll: () => {},
      toast: (msg, ms) => SS.phoneLooper.toast(msg, ms),
      drumName: (snd) => (SS.phoneSong.DRUM_LANES.find((l) => l[1] === snd) || [])[2], // les noms de Jouer
      songLabel: '✓ Garder',
      modes: true, // trois écrans : Pads, Mixeur, Effets
      songToast: () => `« ${proj.title} » est dans Mes chansons.`,
      // la jam lit la chanson dans « Mes chansons » : rangée d'abord
      toJam: () => {
        save().then((id) => {
          if (!id) return SS.phoneLooper.toast('Rien à envoyer en jam');
          SS.audio.stop();
          sessionStorage.setItem('stepseq.jamFrom', id);
          location.href = 'jam.html';
        }, (e) => {
          console.warn('Looper', e);
          SS.phoneLooper.toast(`Pas enregistré : ${SS.phoneUnsaved.why(e).toLowerCase()}`);
        });
      },
      onClose: async () => {
        const p = proj;
        const id = await save().then((x) => {
          if (x) SS.phoneUnsaved.drop(x);
          return x;
        }, (e) => {
          // pas enregistrée : gardée à part, l'accueil propose de la reprendre
          console.warn('Looper', e);
          SS.phoneUnsaved.keep({ id: p.id, title: p.title, looper: JSON.parse(SS.serialize(p)) });
          return null;
        });
        const cb = done;
        proj = null;
        done = null;
        if (cb) cb(id);
      },
    });
  }

  function open({ project = null, title = '', onClose = null } = {}) {
    init();
    proj = project ? SS.normalizeProject(project) : fresh(title);
    const sc = (proj.scenes || []).find((x) => x.looper);
    if (sc && sc.id !== proj.current) SS.loadScene(proj, sc.id);
    done = onClose;
    SS.looperPanel.open();
  }

  return {
    open,
    isLooper,
    close: () => SS.looperPanel.close(),
    isOpen: () => SS.looperPanel.isOpen(),
    toast: (msg) => console.log(msg), // remplacé par js/phone.js (bulle du téléphone)
  };
})();
