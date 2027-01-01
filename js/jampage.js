/*
 * Page à part « Session jam » (jam.html) : ouvre la fenêtre de la Session jam (js/jampanel.js) en plein écran, sans
 * l'interface de l'ordinateur. « Créer la chanson » range la chanson dans « Mes chansons » (js/store.js), la donne à
 * StepSeq comme chanson en cours et ouvre index.html (qui renvoie les téléphones vers telephone.html) ; ✕ revient à
 * StepSeq. Expose SS.jamPage = { open } ; utilisé seulement par jam.html.
 */
window.SS = window.SS || {};

SS.jamPage = (() => {
  // Tout un groupe joue en direct : sur téléphone (sauf choix de latence enregistré dans Options), un tampon audio de
  // 40 ms. 10 ms décrochent ; 0,1 s (Lecture sûre) retardait le Soliste de 0,2 s au doigt (Samsung A55, 2026-12-20).
  // Si la sortie décroche quand même, le mode allégé prend le relais (watchUnderruns).
  if (SS.audio && SS.audio.setTouchLatency) SS.audio.setTouchLatency(0.04);
  let leaving = false;
  let toastT = null;

  function toast(msg, ms = 3000) {
    const el = document.getElementById('jamToast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => (el.hidden = true), ms);
  }
  function back() {
    leaving = true;
    try {
      sessionStorage.removeItem('stepseq.jamFrom');
    } catch (e) {
      /* stockage indisponible */
    }
    location.href = 'index.html';
  }
  function download(json, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  /** La chanson créée de la prise : rangée dans « Mes chansons », puis ouverte dans StepSeq. */
  async function loadSong(p) {
    leaving = true;
    const json = SS.serialize(p);
    try {
      await SS.store.put(p, json);
    } catch (e) {
      // Mes chansons indisponible ou pleine : la chanson part aussi dans un fichier (sur téléphone, rien d'autre ne la garde)
      console.warn('Session jam : enregistrement', e);
      download(json, SS.fileName(p));
      toast(`Pas enregistrée${SS.store.isFull(e) ? ' : stockage plein' : ''}. Chanson téléchargée dans un fichier.`, 5000);
      await new Promise((r) => setTimeout(r, 3500));
    }
    // chanson en cours de StepSeq (js/store.js) ; stockage plein : StepSeq la retrouve dans « Mes chansons »
    if (!SS.localSong.write(p.id, json)) await SS.store.setMeta('last', { id: p.id, at: Date.now(), uncopied: true }).catch(() => {});
    try {
      sessionStorage.removeItem('stepseq.jamFrom');
    } catch (e) {
      /* stockage indisponible */
    }
    location.href = 'index.html';
  }
  /**
   * Décrochages de la sortie pendant le jeu (compteur du navigateur) : le moteur passe en mode allégé (effets,
   * tranches et mastering contournés), comme la surveillance de la page principale (js/audiowatch.js).
   */
  const LIGHT_AFTER = 3; // décrochages en 2 s
  let lastUnder = null;
  function watchUnderruns() {
    const p = SS.audio.isPlaying() && !SS.audio.isLight() ? SS.audio.probe() : null;
    const n = p && p.stats ? p.stats.underrunEvents : null;
    if (n == null) return void (lastUnder = null);
    if (lastUnder != null && n - lastUnder >= LIGHT_AFTER) {
      SS.audio.setLight(true);
      toast('Son allégé : l’appareil n’arrivait pas à tout calculer', 4000);
    }
    lastUnder = n;
  }
  /** Chanson envoyée par le téléphone (« Plus » › Jouer en Session jam, ♫ Jam du Looper) : lue dans « Mes chansons ». */
  async function receive() {
    let id = null;
    try {
      id = sessionStorage.getItem('stepseq.jamFrom'); // gardé : recharger la page retrouve la chanson
    } catch (e) {
      return;
    }
    if (!id) return;
    let setup = null;
    try {
      const data = JSON.parse(id[0] === '{' ? id : await SS.store.get(id)); // un rythme pas rangé arrive tel quel
      if (SS.wheel.sceneOf(data)) setup = SS.songSend.jamFromWheel(data);
      else if ((data.scenes || []).some((sc) => sc.looper && sc.looper.layers && sc.looper.layers.length)) setup = SS.songSend.jamFromLooper(data);
      else {
        const own = SS.phoneSong.fromProject(data);
        if (own) setup = SS.songSend.jamFromRecipe(own.recipe, data.title);
      }
    } catch (e) {
      console.warn('Session jam : chanson', e);
    }
    try {
      if (setup && (setup.parts.length || setup.every)) {
        SS.jamPanel.load(setup);
        return toast(setup.meter === '4/4' ? setup.title : `${setup.title} · la jam joue en 4/4`, 4000);
      }
    } catch (e) {
      console.warn('Session jam : chanson', e);
    }
    try {
      sessionStorage.removeItem('stepseq.jamFrom'); // sinon le même échec à chaque rechargement
    } catch (e) {
      /* stockage indisponible */
    }
    toast('Cette chanson ne peut pas être jouée en jam');
  }
  function open() {
    setInterval(watchUnderruns, 2000);
    SS.jamPanel.init({ stop: () => {}, loadSong, toast });
    SS.jamPanel.open();
    const dlg = document.querySelector('.jm-dialog');
    if (!dlg) return;
    dlg.append(document.getElementById('jamToast')); // au-dessus de la fenêtre (la fenêtre modale cache le reste)
    receive();
    // la page n'existe que pour la jam : Échap ne ferme pas la fenêtre, ✕ revient à StepSeq
    dlg.addEventListener('cancel', (e) => e.preventDefault());
    dlg.addEventListener('close', () => !leaving && back());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open);
  else open();
  return { open };
})();
