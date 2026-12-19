/*
 * Globales du navigateur pour la vérification des types (tsc --checkJs, voir tsconfig.json).
 * L'application n'a pas de modules : chaque js/*.js ajoute son objet à window.SS, qui reste « any » ici ;
 * les types utiles sont déclarés dans types/stepseq.d.ts et posés en JSDoc sur les fonctions.
 */
declare var SS: any;

interface Window {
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
