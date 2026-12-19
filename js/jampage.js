/*
 * Page à part « Session jam » (jam.html) : ouvre la fenêtre de la Session jam (js/jampanel.js) en plein écran, sans
 * l'interface de l'ordinateur. « Créer la chanson » range la chanson dans « Mes chansons » (js/store.js), la donne à
 * StepSeq comme chanson en cours et ouvre index.html (qui renvoie les téléphones vers telephone.html) ; ✕ revient à
 * StepSeq. Expose SS.jamPage = { open } ; utilisé seulement par jam.html.
 */
window.SS = window.SS || {};

SS.jamPage = (() => {
  const AUTOSAVE_KEY = 'stepseq.autosave'; // chanson en cours de StepSeq (js/main.js)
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
    location.href = 'index.html';
  }
  /** La chanson créée de la prise : rangée dans « Mes chansons », puis ouverte dans StepSeq. */
  async function loadSong(p) {
    leaving = true;
    const json = SS.serialize(p);
    try {
      if (SS.store && (await SS.store.available())) await SS.store.put(p, json);
    } catch (e) {
      /* Mes chansons indisponible : la chanson reste la chanson en cours */
    }
    try {
      localStorage.setItem(AUTOSAVE_KEY, json);
    } catch (e) {
      /* stockage plein */
    }
    location.href = 'index.html';
  }
  function open() {
    SS.jamPanel.init({ stop: () => {}, loadSong, toast });
    SS.jamPanel.open();
    const dlg = document.querySelector('.jm-dialog');
    if (!dlg) return;
    dlg.append(document.getElementById('jamToast')); // au-dessus de la fenêtre (la fenêtre modale cache le reste)
    // la page n'existe que pour la jam : Échap ne ferme pas la fenêtre, ✕ revient à StepSeq
    dlg.addEventListener('cancel', (e) => e.preventDefault());
    dlg.addEventListener('close', () => !leaving && back());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open);
  else open();
  return { open };
})();
