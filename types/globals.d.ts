/*
 * Globales du navigateur pour la vérification des types (tsc --checkJs, voir tsconfig.json).
 * L'application n'a pas de modules : chaque js/*.js ajoute son objet à window.SS. Les dix modules les plus utilisés sont
 * décrits dans types/ss.d.ts (généré), les fonctions communes ci-dessous ; tout autre nom de SS reste « any ».
 */
interface StepSeqSS extends StepSeqModules {
  // js/project.js
  stepsPerBar(p: StepSeqProject): number;
  stepsPerBeat(p: StepSeqProject): number;
  totalSteps(p: StepSeqProject): number;
  trackLen(p: StepSeqProject, t: StepSeqTrack): number;
  currentScene(p: StepSeqProject): StepSeqScene;
  tempoOf(p: StepSeqProject, sc?: StepSeqScene): number;
  commitScene(p: StepSeqProject): any;
  normalizeProject(data: any): StepSeqProject;
  // js/dom.js
  esc(s: any): string;
  h(tag: string, attrs?: { [nom: string]: any } | null, ...enfants: any[]): any;
  hc(tag: string, classe?: string | null, attrs?: { [nom: string]: any } | null, ...enfants: any[]): any;
  // js/help.js
  helpTip(texte: string, libelle?: string): HTMLElement;
  [nom: string]: any;
}

declare var SS: StepSeqSS;

interface Window {
  /** « any » ici pour que chaque fichier puisse commencer par window.SS = window.SS || {} ; le code écrit SS.… */
  SS: any;
  StepSeq: any;
  /** Numéro de version (js/version.js). */
  SS_VERSION?: string;
  /** Safari ancien. */
  webkitAudioContext?: typeof AudioContext;
  /** File System Access API (Chrome, Edge) : absente ailleurs, l'application se rabat sur un téléchargement. */
  showSaveFilePicker?: (opts?: any) => Promise<any>;
  showOpenFilePicker?: (opts?: any) => Promise<any[]>;
}
