# tests/ : écrire et lancer les tests

Règles générales dans [AGENTS.md](../AGENTS.md), carte du code dans [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).
Nicolas veut des tests au minimum utile : pendant le travail, lancer seulement le fichier du sujet ; `node --test`
complet avant la PR ; un test e2e seulement s'il touche à la fenêtre changée, et une fois.

## Tests unitaires (`tests/*.test.js`)

- Lancés par `node --test` (≈ 10 s, tous les `*.test.js`) et par GitHub sur chaque PR (`.github/workflows/tests.yml`).
  Un seul fichier : `node --test tests/<sujet>.test.js`.
- Ils testent les fonctions pures, sans navigateur. Modèle :

  ```js
  const test = require('node:test');
  const assert = require('node:assert/strict');
  globalThis.window = globalThis;
  ['library.js', 'sounds.js', 'harmony.js', 'project.js' /* … */].forEach((f) => require('../js/' + f));
  const SS = globalThis.SS;
  ```

  La liste des `require` suit l'ordre de `index.html` : un fichier vient après ceux qu'il lit au chargement. Un
  fichier ajouté à `js/` doit aussi entrer dans la liste des tests qui chargent ce qui en dépend.
- Un nom de test dit en français ce qui est vérifié (« recette de départ : Do majeur, trois musiciens… »).
- Tests qui surveillent le dépôt lui-même : `versions.test.js` (`?v=` des pages), `architecture.test.js` (carte du
  code, ce fichier et `tools/AGENTS.md` à jour), `format.test.js` (format d'une chanson, `docs/stepseq.schema.json`),
  `html.test.js` (pages).
- Empreinte `SIG` de `melody-section.test.js` : elle fige les mélodies des 40 inspirations d'origine. Ne la changer
  que si une évolution les change exprès, et le dire dans la PR.

## Tests de bout en bout (`tests/e2e/*.js`)

- Un script Node par sujet : `node tests/e2e/<sujet>.js`. Chromium et Playwright sont déjà installés dans
  l'environnement cloud (ne pas réinstaller). Chaque script lance son propre petit serveur web sur la racine du dépôt
  (port libre), ouvre `index.html` (ou `telephone.html`), puis écrit une ligne `OK   …` ou `FAIL …` par vérification ;
  un `FAIL` met le code de sortie à 1.
- Projet de départ : une démo de `demos/` (souvent `train-de-nuit.stepseq.json`) posée dans
  `localStorage['stepseq.autosave']` par `page.addInitScript`, une seule fois par onglet (`sessionStorage.seed`).
- Captures : la plupart acceptent un dossier (`SHOTS=dossier`, ou en argument : `node tests/e2e/x.js dossier`).
  Une capture destinée à Nicolas se fait en `deviceScaleFactor: 2`.
- Doublures : `fake-google.js` (Google Drive et la connexion simulés, utilisé par `gdrive.js` et `gdrive-phone.js`),
  faux Web MIDI écrit dans `live-midi.js` et `phone-midi.js`, faux micro de Chromium dans `phone-sampler.js`.
- Certains sons sont chargés depuis internet (banques de strudel.cc, soundfonts) : sans réseau, les tests qui les
  jouent échouent sans que le code soit en cause.
- **Lot rapide dans GitHub** : `node tools/e2e-lot.js` lance une trentaine de tests fiables (Grille, Assistant,
  scènes, mix, fichiers, échantillonneur, Looper, téléphone, outils pour Claude), 3 à la fois, en 2 à 3 minutes.
  GitHub le relance sur chaque PR (`.github/workflows/navigateur.yml`). La liste est en tête de `tools/e2e-lot.js` :
  un test n'y entre que s'il passe sur master, sans lecture en temps réel (⏱). Un test du lot qui échoue sur une PR
  se regarde comme un test unitaire cassé.
- ✗ = échoue déjà sur master (test périmé ou vrai défaut, à réparer avant d'entrer dans le lot). Aucun pour l'instant : les 7 de l'Assistant relevés le 2026-12-05 étaient périmés, réparés et entrés dans le lot le 2026-12-06.
- Chaque fichier commence par un en-tête qui dit ce qu'il vérifie et comment le lancer ; un nouveau test reçoit sa
  ligne dans la carte ci-dessous (`tests/architecture.test.js` le vérifie).

### Quel test pour quelle zone

⏱ = lecture en temps réel ou mesure longue (de 15 s à 3 min selon leur en-tête) : à éviter sans raison.

| Zone touchée | Tests |
|--------------|-------|
| Assistant : étapes Style, Instruments, Tempo, Scènes | `wizard-foundations.js`, `wizard-band.js`, `wizard-kinds.js`, `wizard-meter.js`, `blank-start.js`, `band-template.js`, `cover-wizard.js`, `cover-audio.js`, `wizard-fresh-sounds.js`, `scene-grid-open.js` |
| Assistant : étapes des musiciens | `wizard-parts.js`, `wizard-drums.js`, `play-feel.js` (Jeu des musiciens, aussi Grille), `drum-missing-pieces.js`, `wizard-accents.js`, `wizard-auto.js`, `wizard-trackbar.js`, `bass-custom.js`, `guitar-advanced.js`, `wizard-keys.js`, `wizard-horns.js`, `wizard-orch.js`, `wizard-orch-jeux.js`, `arp-advanced.js`, `scene-stars.js`, `ambient-musician.js`, `sampler-musician.js` |
| Assistant : Accords, Mélodie, Paroles, émotions, film | `key-change.js`, `wizard-melody.js`, `wizard-lyrics.js`, `melody-ui.js`, `emotion-song.js`, `theme-song.js`, `film-start.js`, `tutorial.js`, `scene-sheet-film.js`, `wiz-scene-sheet.js` |
| Assistant : Effets, Mix, écoute, fin | `wizard-fx.js`, `wizard-transitions.js`, `wizard-fx-scenes.js`, `wizard-mix.js`, `wiz-automix.js`, `wizard-listen.js`, `play-cursor.js`, `prerender.js`, `band-song-ui.js`, `band-close.js`, `wizard-draft.js`, `new-song-wizard.js` |
| Assistant ↔ Grille | `view-switch.js`, `grid-instruments.js`, `grid-orphans.js`, `grid-read.js` |
| Grille : notes, pas, sélection | `line-select.js`, `mono-poly-ui.js`, `note-shift.js`, `quantize.js`, `ratchet.js`, `trigcond.js`, `transform-sustain.js`, `compact-menu.js`, `mute-ui.js`, `playhead-ui.js`, `mobile-ui.js` |
| Grille : accords, motifs, arpèges | `chord-lane.js`, `chord-auto.js`, `bass-motif.js`, `arp-ui.js`, `arp-cursor.js`, `guitar-arp-ui.js` |
| Scènes, Arrangement, automation | `song-ui.js`, `scene-sheet.js`, `automation.js`, `voice-auto.js`, `beat-auto.js`, `live-console.js`, `live-console-midi.js`, `scenes-direct.js`, `phone-direct.js`, `long-scene.js`, `timing-load.js` ⏱ |
| Sons, sound design, effets | `sound-tabs.js`, `synth-presets.js`, `preview-phrase.js`, `gm-mode-ui.js`, `lfo.js`, `noise.js`, `accent.js`, `expression.js`, `tuning.js`, `distortion.js`, `phaser-flanger.js`, `space.js`, `track-loop.js`, `juno-eco.js` |
| Pistes génératives (Ambient) | `ambient.js`, `ambient-diag.js` ⏱ |
| Échantillonneur | `sampler.js`, `sampler-doigt.js`, `sampler-kit.js`, `song-sounds.js` |
| Console, Master, Auto Mix | `mix-master-ui.js`, `master-effects.js`, `master-layout.js`, `automix-ui.js` ⏱, `automix-modes.js` ⏱, `automix-pilot.js` ⏱, `automix-loud-bass.js` ⏱, `automix-track-pilot.js` ⏱, `automix-master-pilot.js` ⏱, `automix-chains.js` ⏱, `automix-mobile-performance.js` ⏱ |
| Moteur audio, santé, vitesse | `node-leak.js` ⏱, `perf-profile.js` ⏱, `filter-leak.js`, `audio-perf.js`, `audio-light.js`, `audio-diag.js`, `audio-watch.js`, `calcul.js`, `freeze.js`, `system-panel.js`, `system-panel-cache.js`, `debug-origin.js` |
| Fichiers, export, Drive | `undo-play.js` (Annuler pendant la lecture), `no-render.js` (navigateur sans rendu audio, comme Firefox), `autosave.js`, `save-newest.js` (téléphone puis ordinateur, stockage plein, deux onglets), `save-fail.js` (stockage plein : indicateur, Reprendre), `save-tabs.js` (modifiée dans un autre onglet), `songs-tidy.js`, `close-project.js`, `midi-ui.js`, `score-read.js`, `audio-export.js`, `gdrive.js` (avec `fake-google.js`) |
| Jouer au clavier, clavier MIDI et micro | `live-keyboard.js`, `live-midi.js`, `live-mic.js` (faux micro : oscillateurs) |
| Looper (menu principal → Looper… ; téléphone : bouton Looper) | `looper.js`, `phone-looper.js`, `looper-accords.js` (Nappe et Guitare), `looper-boucles.js` (boucles A, B, C), `looper-effets.js` ⏱ (effets au doigt ✦), `looper-modes.js` ⏱ (téléphone : écrans Pads | Mixeur | Effets), `looper-son.js` (son d’une couche, Dupliquer) |
| Rhythm Wheel (téléphone : tuile de l'accueil) | `phone-wheel.js` |
| Session jam (menu principal → Session jam…) | `session-jam.js` ⏱ ; grille qui tourne et Soliste (jam.html) : `jam-grille.js` ⏱ ; délai et niveau du Soliste : `jam-soliste.js` ⏱ ; parties Couplet/Refrain et pencher : `jam-parties.js` ⏱ ; styles (feuille, ▶, sons) : `jam-styles.js` ⏱ |
| Téléphone (`telephone.html`) | `phone-onglets.js` (onglets du bas et ligne ▶), `phone-tableau.js` (onglet Scènes : tableau, scène choisie, énergie), `phone-tonalite.js` (onglet Tempo : transposer, modes), `phone-arpege.js` (piste Arpège : motifs, vitesse, octaves), `phone-paroles.js` (Song ▸ Paroles : vers, rimes, mélodie créée, Caler, mots allumés), `phone-pas-jouer.js` (Pas et Jouer tiennent dans l'écran, droit et couché ; réglages en tuiles), `phone-chansons.js` (Mes chansons : dates, durées, tri, Chercher), `phone-corrections.js` (écran Style, haut du Looper, « tu », mode silencieux), `phone-sans-reseau.js` (ouvrir sans réseau : copie, nouvelle version, ce qui est grisé, libérer la place ; `--taille` : poids des 15 styles), `phone-tonalite-scene.js` (Song ▸ Tonalité : portée, Autre…, ▶, pastilles), `phone-transitions.js` (Song : niveaux, pastilles, passage en boucle), `phone-finition.js` (Finir le son : Mixeur, Exporter, volumes), `phone-export.js` (Exporter : .mp3 léger, .wav, « Audio prêt »), `phone-doigt.js` (boutons de 44 px, « ? » d'Exporter, noms de batterie du Looper, pads de la Session jam), `phone-brouillon.js` (enregistrement automatique, Reprendre, Versions), `phone-envoyer.js` (chanson vers le Looper ou la jam), `phone-ordi.js` (aller-retour avec l’ordinateur), `phone-pads.js`, `jeu-direct.js` (retard du son au toucher), `phone-midi.js`, `phone-sampler.js`, `phone-sampler-instrument.js`, `phone-rogner.js`, `phone-video.js`, `phone-reprise.js`, `phone-meter.js` (mesure 5/4), `phone-midifile.js` (importer un .mid), `phone-sons.js` (changer de son pendant l’écoute), `phone-reglages.js` (réglages du son), `gdrive-phone.js` |
| Claude dans Chrome (`window.StepSeq`) | `claude-tools.js` |

Le moteur audio change ? Lancer aussi `node-leak.js` et `perf-profile.js` (voir AGENTS.md).
