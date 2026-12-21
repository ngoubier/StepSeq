/*
 * Types du format d'une chanson (.stepseq.json), pour la vérification des types (tsc --checkJs, voir tsconfig.json).
 * Référence : docs/FORMAT.md et docs/stepseq.schema.json (le schéma reste la règle ; ces types suivent).
 * Chaque type garde une signature [champ: string]: any : le format a des champs optionnels nombreux et les pistes
 * gardent leurs champs inconnus. Les types servent à décrire, pas à interdire.
 */

/** Une note d'une piste instrument (events[]). step et len en pas (un pas = une double-croche). */
interface StepSeqNote {
  step: number;
  len: number;
  /** Hauteurs MIDI jouées ensemble. */
  notes: number[];
  vel?: number;
  shift?: number;
  rat?: number;
  cond?: string;
  acc?: boolean;
  accAmt?: number;
  art?: string;
  chord?: string;
  [champ: string]: any;
}

/** Une piste du projet : réglages communs à toutes les scènes, contenu (steps ou events) de la scène en cours. */
interface StepSeqTrack {
  id: string;
  type: 'drum' | 'instrument';
  name: string;
  color?: string;
  volume: number;
  mute: boolean;
  solo: boolean;
  /** Boucle propre, en pas (absente = celle du projet). */
  length?: number;
  /** Batterie : vélocité par pas, 0 = éteint. */
  steps?: number[];
  /** Instrument : les notes. */
  events?: StepSeqNote[];
  family?: string;
  instrument?: string;
  octave?: number;
  arpOn?: boolean;
  follow?: boolean;
  [champ: string]: any;
}

/** Une scène : son contenu par piste dans data[idPiste] (sauf la scène en cours, dont le contenu est dans les pistes). */
interface StepSeqScene {
  id: string;
  name: string;
  bars: number;
  data: { [idPiste: string]: any };
  key?: any;
  tempo?: number;
  [champ: string]: any;
}

/** Un bloc de l'arrangement (song[]). */
interface StepSeqSongBlock {
  scene: string;
  repeat: number;
  bauto?: any;
  [champ: string]: any;
}

/** Le projet, tel que SS.normalizeProject le rend. */
interface StepSeqProject {
  format: 'stepseq';
  version: number;
  /** Lu dans un fichier d'une version plus récente (non énumérable, jamais enregistré). */
  newer?: boolean;
  id?: string;
  title: string;
  tempo: number;
  timeSig: [number, number];
  bars: number;
  groove?: { res: number; swing: number; human: number };
  tracks: StepSeqTrack[];
  scenes: StepSeqScene[];
  current: string;
  song: StepSeqSongBlock[];
  playMode?: 'loop' | 'song';
  songLoop?: boolean;
  [champ: string]: any;
}
