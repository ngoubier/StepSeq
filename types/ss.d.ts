/*
 * GÉNÉRÉ par tools/types-ss.js : ne pas éditer. Ce qu'exposent les dix modules les plus utilisés de SS.
 * À relancer après un changement de leur objet : npx -p typescript@6.0.2 node tools/types-ss.js
 */

/** SS.audio (js/audio.js) */
interface StepSeqAudio {
  fxInsert(ids?: any, inNode?: any, outNode?: any): boolean;
  fxRemove(ids?: any, inNode?: any, outNode?: any): void;
  setOutTrim(v?: any): void;
  rest(): void;
  setMonitor(o?: any): any;
  monitorState(): any;
  diagnostics(): any;
  probe(): any;
  repair(): number;
  wake(): any;
  setLight(on?: any): number;
  stripReady(): any;
  setRelief(target?: any, patch?: any): void;
  clearRelief(): number;
  reliefState(): any;
  /** Latence : préférence enregistrée, latence du moteur en cours (null avant la première lecture). */
  latency(): any;
  /** Fréquence d'« auto » sur appareil tactile (null : celle de la carte son), avant la création du moteur. */
  setTouchRate(r?: any): any;
  setTouchLatency(v?: any): any;
  rate(): any;
  rates: number[];
  setRate(v?: any): void;
  setLatency(v?: any): void;
  _isCut(id?: any): boolean;
  isLight(): boolean;
  watchNode(node?: any, info?: any): any;
  ensureCtx(): any;
  loadJSON(url?: any): any;
  drumMachines(sound?: any): Promise<any>;
  drumVariants(machine?: any, sound?: any): Promise<any>;
  drumBanks(lib?: any): Promise<any>;
  bankVariants(lib?: any, bank?: any): Promise<any>;
  prepareTrack(track?: StepSeqTrack): Promise<void>;
  projectFiles(project?: StepSeqProject): Promise<any>;
  preparePreview(track?: StepSeqTrack, midi?: any): Promise<any>;
  preview(track?: StepSeqTrack, midi?: any, dur?: number, options?: any): Promise<void>;
  playPhrase(track?: StepSeqTrack, notes?: any): Promise<void>;
  playNote(track?: StepSeqTrack, midi?: any, time?: number, dur?: any, vel?: number, dest?: any, idx?: number, count?: number, mod?: any): Promise<any>;
  playDrum(track?: StepSeqTrack, time?: number, vel?: number, dest?: any, direct?: boolean): Promise<void>;
  setTrackGain(track?: StepSeqTrack, value?: any): void;
  removeTrack(id?: any): void;
  applyFx(track?: StepSeqTrack): void;
  applyAllFx(project?: StepSeqProject): void;
  resetLoudness(): void;
  applyMix(track?: StepSeqTrack): void;
  masterChain(ac?: any, master?: any): Promise<any>;
  applyMaster(project?: StepSeqProject): void;
  levels(id?: any): any;
  taps(): any;
  applyMutes(project?: StepSeqProject, audible?: Set<any>): void;
  ensureBus(t?: any): any;
  /** Coups de batterie joués en direct calculés d'avance (voir directHit). */
  warmDirect(t?: any): any;
  /** Rendu « Figer » (cadre de rendu) : la sortie est le son de l'instrument de la piste `id`, rien d'autre. */
  freezeTap(id?: any): void;
  stopFrozen(id?: any): void;
  _frozenPlaying(): any[];
  _startTime(): any;
  /** Notes tenues (clavier de la façade du Juno, clavier de l'ordinateur, plus tard MIDI) : voir liveNoteOn. */
  liveNoteOn(track?: StepSeqTrack, midi?: any, vel?: number, delay?: number): any;
  liveBend(h?: any, semis?: any): void;
  liveVibrato(h?: any, amt?: any): void;
  liveTone(track?: StepSeqTrack, x?: any): void;
  bendCurve(b?: any, dur?: any): Float32Array;
  liveNoteOff(track?: StepSeqTrack, h?: any): any;
  stepAt(time?: number): any;
  tickAt(time?: number): any;
  heardTime(): number;
  /** Dernière position entendue pendant la lecture : { step, song: { index, rep } | null }, ou null. */
  heardPos(): any;
  /** Métronome pendant la lecture (enregistrement au clavier). */
  setMetronome(on?: any): boolean;
  isSongPlaying(): boolean;
  applySynth(t?: any): any;
  _bus(track?: StepSeqTrack): any;
  /** Tests : retard de calage des tranches (s) : piste la plus en retard, Master, une piste. */
  _stripLat(id?: any): any;
  _master(): any;
  _out(): any;
  _duckValue(id?: any): any;
  _autoState(track?: StepSeqTrack): any;
  /** Tests : phaser et flanger d'une piste ({ phaser: étages | null, flanger, amt }), ou null sans bus. */
  _modState(id?: any): any;
  /** Tests : écart appliqué par la console Live aux voix tenues d'une piste (cents du cutoff), ou null. */
  _liveOffsets(id?: any): any[];
  start(getProject?: any, onStep?: any, opts?: any): void;
  stop(): void;
  ctx: any;
  isPlaying(): boolean;
  /** Projet en cours de lecture (celui de l'écoute de l'assistant, par exemple), ou null à l'arrêt. */
  playingProject(): any;
  isLoading(): boolean;
  backingFed(b?: any): void;
  setOnLoading(fn?: any): any;
  isPaused(): boolean;
  pause(): void;
  resume(): void;
  seek(step?: any): void;
  setErrorHandler(fn?: any): any;
}

/** SS.ui (js/ui.js) */
interface StepSeqUi {
  init(appApi?: any): void;
  renderAll(): void;
  renderTrack(track?: StepSeqTrack): void;
  renderChordLane(): void;
  updateKeyButton(): void;
  openKeyPicker(then?: any, anchor?: any): void;
  refreshScene(): void;
  paint(track?: StepSeqTrack): void;
  setPlayhead(step?: any, noLayout?: boolean): void;
  toast(msg?: any, ms?: number, action?: any): void;
  openTrackDialog(track?: StepSeqTrack, init?: any): any;
  trackSubtitle(track?: StepSeqTrack): string;
  handleKey(e?: any): boolean;
  clearSelection(): void;
  activeTrack(): any;
}

/** SS.harmony (js/harmony.js) */
interface StepSeqHarmony {
  PROFILE: any;
  MODES: any[];
  TONICS: string[];
  TRANSFORMS: any[];
  valid(key?: any): boolean;
  scale(key?: any): any[];
  spell(key?: any, pc?: any): any;
  french(name?: any): any;
  chords(key?: any): any;
  role(key?: any, degree?: any, type?: any): any;
  makeChord(key?: any, degree?: any, type?: any, acc?: number): any;
  progressions(key?: any): any[];
  gridChord(key?: any, degree?: any, type?: any, acc?: number, bass?: number): any;
  toGridChord(key?: any, c?: any, prefDegree?: number): any;
  gridFill(list?: any, total?: any): any;
  gridPut(list?: any, chord?: any): any;
  gridSetLen(list?: any, i?: any, len?: any, total?: any): any;
  gridPalette(key?: any): any;
  identify(notes?: any): any;
  chordName(key?: any, id?: any): any;
  numeral(degree?: any, type?: any, baseType?: any): string;
  analyzeChord(key?: any, id?: any): any;
  detect(p?: any, sceneId?: any): any;
  suggestKeys(notes?: any, max?: number): any[];
  sceneChords(p?: any, sceneId?: any): any[];
  transformGrid(id?: any, list?: any, key?: any, total?: any): any;
  gridChecks(key?: any, gch?: any): any[];
  harmonize(key?: any, notes?: any, total?: any, options3?: any): any[];
  noteRoles(key?: any, grid?: any, notes?: any): any;
  label(key?: any): string;
  voice(chord?: any, near?: any, center?: any): any;
  pcOf(m?: any): number;
}

/** SS.sampler (js/sampler.js) */
interface StepSeqSampler {
  fetchBytes(src?: any): Promise<any>;
  wsola(chs?: any, alpha?: any, opts?: any): any;
  wsolaGen(chs?: any, alpha?: any, options2?: any): any;
  PITCH_MAX: number;
  hit(ctx?: any, track?: StepSeqTrack, midi?: any, time?: number, dur?: any, vel?: number, out?: any): any;
  slicesOf(ctx?: any, S?: any): any;
  BASE: string;
  WARPS: any[];
  MAX_BARS: number;
  MAX_PADS: number;
  PAD_NOTE: number;
  CHOPS: any[];
  TAP_MAX: number;
  TAP_SNAPS: number[];
  snapTap(t?: any, options1?: any): number;
  tapSlice(slices?: any, t?: any, o?: any): any;
  moveSlice(slices?: any, i?: any, t?: any, dur?: any): any[];
  cleanPad(x?: any): any;
  detectOnsets(data?: any, sr?: any, seuil?: number, max?: number): number[];
  chopTimes(chop?: any, options1?: any): number[];
  sliceSpan(slices?: any, i?: any, dur?: any): any;
  originalPattern(slices?: any, dur?: any, steps?: any): any;
  padOfNote(midi?: any): number;
  resample(project?: StepSeqProject, track?: StepSeqTrack, name?: any): Promise<any>;
  slicesToSounds(ctx?: any, track?: StepSeqTrack): Promise<any>;
  micStart(options?: any): Promise<any>;
  importClip(file?: any, from?: any, secs?: any, name?: any, extra?: any): Promise<any>;
  silenceBounds(data?: any, sr?: any, frac?: number): any;
  trimFit(options?: any, options1?: any): any;
  trimBeats(a?: any, b?: any, beat?: any): number;
  trimSound(src?: any, from?: any, to?: any, o?: any): Promise<any>;
  TRIM_MIN: number;
  modeOf(t?: any): any;
  play(ctx?: any, track?: StepSeqTrack, midi?: any, time?: number, dur?: any, vel?: number, out?: any): any;
  release(v?: any, at?: any): void;
  rootGuess(info?: any): number;
  FX: any[];
  FX_NOTES: number;
  fxAt(events?: any, step?: any): any;
  isFxEvent(e?: any): boolean;
  writeFx(events?: any, step?: any, id?: any): any;
  fxHold(trackId?: any, id?: any, options2?: any): void;
  fxHeld(trackId?: any): any;
  setRecorder(fn?: any): any;
  levelPad(base?: any, slice?: any, how?: any, k?: any): any;
  levelsBank(pads?: any, nSlices?: any): number;
  applyLevels(pads?: any, nSlices?: any, from?: any, how?: any, bank?: any): any;
  padOn(S?: any, i?: any, nSlices?: any): boolean;
  repeatEvery(tempo?: any, per?: any): number;
  LEVELS: any[];
  REPEATS: any[];
  ROOT_MIN: number;
  ROOT_MAX: number;
  beatsOfMeter(m?: any): number;
  userList(): any[];
  remember(x?: any): boolean;
  loaded(ctx?: any, src?: any): any;
  forget(key?: any): void;
  library(q?: string, users?: any[]): any[];
  findSound(src?: any, users?: any[]): any;
  clean(raw?: any): any;
  cleanSrc(s?: any): any;
  guessBars(dur?: any, beats?: number, near?: number): number;
  srcBpm(dur?: any, bars?: any, beats?: number): number;
  settings(track?: StepSeqTrack): any;
  settingsFor(src?: any, options1?: any): any;
  loopSteps(project?: StepSeqProject, bars?: any): number;
  slicePlan(pos?: any, srcStep?: any, sd?: any, rate?: number): any[];
  fileOf(track?: StepSeqTrack): string;
  prepare(ctx?: any, track?: StepSeqTrack): Promise<void>;
  loadRaw(ctx?: any, src?: any): any;
  bufferFor(ctx?: any, S?: any): any;
  step(options?: any): void;
  stopAll(): void;
  remove(id?: any): void;
  note(ctx?: any, track?: StepSeqTrack, time?: number, dur?: any, out?: any, midi?: any, vel?: number): any;
  listen(src?: any, options1?: any): Promise<boolean>;
  listenAt(): number;
  stopListen(): void;
  isAudioFile(f?: any): boolean;
  isVideoFile(f?: any): boolean;
  VIDEO_MAX: number;
  importFile(file?: any, extra?: any): any;
  peaks(ctx?: any, S?: any, n?: any): any;
  duration(ctx?: any, S?: any): any;
}

/** SS.bandSong (js/bandsong.js) */
interface StepSeqBandSong {
  build(spec?: any, presetId?: any, tracks?: any, options3?: any): any;
  TGS: any;
  MODES(): any;
  ambientCurves(spec?: any, parts?: any, id?: any, options3?: any): any;
  ambientApply(t?: any, c?: any): boolean;
  ambientOf(parts?: any, sec?: any, id?: any): any;
  AMB_LEVELS: any;
  AMB_MOVES: string[];
  setMeter(sig?: any): string;
  meter(): any;
  METERS: any;
  meterOK(kind?: any, id?: any, sig?: string): any;
  fitMode(kind?: any, mode?: any): any;
  backbeats(): number[];
  halfBar(): number;
  splitBar(n?: any): any;
  levelStep(lv?: any): any;
  levelPer(lv?: any): number;
  fitLanes(l?: any): any;
  beatOf(ts?: any): number;
  voiceChord(c?: any, prev?: any, lo?: number, hi?: number): any;
  bassEvents(spans?: any, mode?: any, r?: any, keyPcs?: any, options4?: any): any[];
  chordEvents(spans?: any, mode?: any, r?: any, options3?: any): any[];
  PAD_NEW: any;
  padFxLanes(mode?: any, bars?: any): any;
  tomOfStep(s0?: any): number;
  junctionDefaults(spec?: any, from?: any, to?: any): any;
  junctionEff(spec?: any, from?: any, to?: any, fx?: any): any;
  fxSceneTrack(sec?: any, key?: any, bars?: any, out?: any, inn?: any, cut?: any, tech?: any): any;
  gapEnd(data?: any, bars?: any, steps?: number, skip?: any): void;
  hpLane(bars?: any, bass?: any, freq?: number): any;
  withSceneFx(spec?: any, parts?: any): any;
  PERC_LOOPS: any[];
  PERC_STYLES: any[];
  hpHz(v?: any): number;
  hpAmt(hz?: any): number;
  HP_MEL: number;
  isExtra(t?: any): boolean;
  KINDS: string[];
  DEFAULT_KIND: any;
  DEFAULT_MODE: any;
  kindOfRole(role?: any): any;
  instIds(tracks?: any): any;
  checkKind(t?: any, kind?: any): boolean;
  parseChord(tok0?: any, key?: any): any;
  spansOf(sec?: any, key?: any, bars?: any): any[];
  spansFromGrid(list?: any, key?: any, bars?: any): any;
  sceneGrid(list?: any, spans?: any, key?: any, bars?: any): any;
  SINGERS: string[];
  NAMES: any;
  CHARACTERS: any;
  FORMS: any;
  LETTERS: any;
  RHYTHMS: any;
  defaultPlan: any;
  fitPlan: any;
  BASS_NEW: any[];
  motifBars(id?: any): number;
  motifBar(id?: any): any;
  METER: any;
  addMyBass(m?: any): boolean;
  removeMyBass(id?: any): void;
  myBass(id?: any): any;
  myBassIds(): string[];
  previewBass(spans?: any, notes?: any, key?: any, o?: any): any[];
  ACC_PRESETS: any[];
  ACC_DEFAULT: any;
  ACC_VEL: number;
  accentPreset(id?: any, notesSteps?: any, period?: any, seed?: number): any[];
  accentPeriod(repeat?: any, bars?: any): number;
  normalizeAccents(a?: any): any;
  AUTO_SHAPES: string[];
  SCENE_AUTO: any[];
  AUTO_DEF: any;
  normalizeAuto(a?: any): any;
  normalizeAutoSpec(s?: any): any;
  newAutoSpec(param?: any, shape?: string): any;
  autoPoints(spec?: any, len?: any): any[];
  autoCurve(spec?: any, len?: any): any;
  autoLane(param?: any, spec?: any, len?: any): any;
  autoAt(points?: any, s?: any): any;
  autoNorm(param?: any, real?: any): number;
  autoReal(param?: any, n?: any): number;
  velMul(spec?: any, len?: any): any;
  planCurves(sec?: any, role?: any, bars?: any): any;
  BUILD_LEVELS: any[];
  BUILD_PRESETS: any;
  buildLevels(preset?: any, bars?: any): number[];
  progLevels(bp?: any, bars?: any): number[];
  rollBar(bp?: any, bars?: any, b?: any, roller?: any, sounds?: Set<string>): any;
  rollerOf(sounds?: any): string;
  hasGridLane(ed?: any, sound?: any): boolean;
  laneKey(sound?: any): any;
  _rng(seed?: any): any;
}

/** SS.midiIn (js/midiin.js) */
interface StepSeqMidiIn {
  parse(data?: any): any;
  GM_DRUMS: any;
  supported(): boolean;
  start(cb?: any): any;
  inputs(): any[];
  wasGranted(): any;
  granted(): boolean;
  handler(): any;
  request(): any;
  tap(fn?: any): any[];
  onChange(fn?: any): number;
}

/** SS.band (js/band.js) */
interface StepSeqBand {
  init(appApi?: any): void;
  rerender(): void;
  open(): void;
  openWizard(...args: any[]): any;
  resume(): boolean;
  close(): void;
  toGrid(): void;
  create(): void;
  hasDraft(): boolean;
  wizSnapshot(createdAt?: any): any;
  wizRestore(snap?: any): boolean;
  draftWhen(...args: any[]): any;
  active(): boolean;
  wizSig(): any;
  togglePlay(): void;
  stopListen(): void;
  slowListen(): boolean;
  setTempo(v?: any, soft?: any): void;
  plannedTracks(): any[];
  instKind(c?: any): any;
  setKind(id?: any, kind?: any): boolean;
  insSteps(): any[];
  stepRef(n?: any): any;
  stepNum(ref?: any): any;
  instPartOf(sec?: any, c?: any): any;
  putInstPart(sec?: any, id?: any, patch?: any): void;
  melodyTrackOpts(): any;
  BASS_MODES: any;
  claude: any;
  _state: any;
  _listen(): any;
  _spec(): any;
  mixAuto: any;
}

/** SS.store (js/store.js) */
interface StepSeqStore {
  available(): Promise<boolean>;
  isFull(e?: any): boolean;
  onElsewhere(fn?: any): void;
  put(project?: StepSeqProject, json?: any, options2?: any): Promise<any>;
  keepVersion(songId?: any): Promise<void>;
  addVersion(songId?: any, s?: any, at?: any): Promise<void>;
  peek(id?: any): Promise<any>;
  known(id?: any): any;
  adopt(id?: any, saved?: any): any;
  list(): Promise<any>;
  get(id?: any): Promise<any>;
  versions(id?: any): Promise<any>;
  getVersion(vid?: any): Promise<any>;
  remove(id?: any): Promise<void>;
  removeMany(ids?: any): Promise<void>;
  setMeta(key?: any, value?: any): Promise<void>;
  getMeta(key?: any): Promise<any>;
  persist(): void;
}

/** SS.horns (js/horns.js) */
interface StepSeqHorns {
  INST: any;
  FORMS: any[];
  FORM: any;
  formOf(id?: any): any;
  fromKeys(keys?: any): any;
  formFor(styleId?: any): any;
  STYLE_FORM: any;
  JEUX: any[];
  FAMS: any[];
  SCENE_WIDE: string[];
  ALIAS: any;
  MOTIFS: any;
  motifOf(id?: any, formId?: any): any;
  motifForm(F?: any, n?: any): any;
  jeux(formId?: any): any[];
  sceneKind(sec?: any): string;
  sceneStars(sec?: any, formId?: any): any[];
  defaultJeu(sec?: any, formId?: any): any;
  sceneJeu(sec?: any, model?: any, formId?: any): any;
  players(formId?: any, add?: any[]): any[];
  write(options?: any): any;
  realize(n?: any, sRoot?: any, sSc?: any, dRoot?: any, dSc?: any): any;
  scaleOf(rootPc?: any, pcs?: any, like?: any): any;
  SCALES: any;
  offByDefault(formId?: any): any[];
  ROLE_LABEL: any;
  midiName(m?: any): any;
  NUANCE: any;
}

/** SS.keyboardist (js/keyboardist.js) */
interface StepSeqKeyboardist {
  svg(mode?: any): any;
  JEUX: any[];
  FAMILIES: any;
  STYLES: any[];
  STYLE_OF: any;
  styleOfSong(styleId?: any): any;
  TAG_STYLE: any;
  CHIPS: any[];
  OWN: any[];
  ENGINE: any[];
  ownOf(mode?: any): any;
  entryOf(mode?: any): any;
  jeuOf(mode?: any): any;
  familyOf(mode?: any): any;
  stylesOf(mode?: any): any;
  inStyle(mode?: any, style?: any): any;
  name(mode?: any): any;
  desc(mode?: any): any;
  modesOf(jeu?: any): any;
  ALL(): any[];
  firstOf(jeu?: any, style?: any, ok?: any): any;
  surprise(jeu?: any, style?: any, cur?: any, r?: any, ok?: any): any;
  FILE: any;
  fileOf(mode?: any): any;
  fileEvents(spans?: any, m?: any, ctx?: any): any[];
  meterOf(mode?: any): any;
  sceneKind(sec?: any): string;
  stars(sec?: any, jeu?: any, style?: any, ok?: any): any;
  styleOfPreset(presetId?: any): any;
  sceneDefault(sec?: any, planMode?: any, presetId?: any, ok?: any): any;
  DEF: any;
  LH: any[];
  normalize(s?: any): any;
  KNOBS: any;
  knobValue(s?: any, key?: any): number;
  knobPatch(key?: any, v?: any): any;
  touched(s?: any): boolean;
  ADV: string[];
  advanced(s?: any): boolean;
  TOKEN: any;
  parsePat(pat?: any): any;
  stepsOf(mode?: any, pat?: any): string[];
  startSteps(mode?: any, pat?: any): string[];
  patText(steps?: any): any;
  patFromEvents(evs?: any): any;
  intervals(chord?: any, tones?: any): any;
  events(spans?: any, mode?: any, ctx?: any, pat?: any): any[];
  shape(evs?: any, spans?: any, set?: any, r?: any, tones?: any): any;
}

interface StepSeqModules {
  audio: StepSeqAudio;
  ui: StepSeqUi;
  harmony: StepSeqHarmony;
  sampler: StepSeqSampler;
  bandSong: StepSeqBandSong;
  midiIn: StepSeqMidiIn;
  band: StepSeqBand;
  store: StepSeqStore;
  horns: StepSeqHorns;
  keyboardist: StepSeqKeyboardist;
}
