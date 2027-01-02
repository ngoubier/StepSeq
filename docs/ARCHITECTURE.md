# Architecture de StepSeq

Carte du code pour s'y retrouver vite : les pages, le modèle de données, les grands parcours et le rôle de chaque
fichier de `js/`. Les règles de travail sont dans [AGENTS.md](../AGENTS.md) ; ce que fait l'application, dans le
[README](../README.md) ; les grandes décisions et leurs raisons, dans [decisions/](decisions/README.md).

> Ce document est vérifié par `tests/architecture.test.js` : chaque `js/*.js` doit y être cité, et chaque fichier
> cité doit exister. Un nouveau fichier = une ligne dans la carte des modules ci-dessous.

## 1. Vue d'ensemble

Application statique, sans compilation ni dépendance : du HTML, du CSS et des scripts classiques (pas de modules
ES). Chaque `js/*.js` est une IIFE ou une suite d'affectations qui ajoute ses objets à `window.SS`
(`SS.audio`, `SS.band`, `SS.melody`…). L'ordre des `<script>` d'une page est donc l'ordre des dépendances.

| Page | Rôle | Ce qu'elle charge |
|------|------|-------------------|
| `index.html` | L'application sur ordinateur : Grille, Assistant, fenêtres | tous les fichiers de `js/` sauf ceux du téléphone et de l'amorce du rendu ; `js/main.js` en dernier |
| `telephone.html` | La page légère du téléphone | les moteurs (sons, audio, plan de chanson, mix) + `js/phone*.js` ; aucune interface de l'ordinateur |
| `render.html` | Cadre invisible du rendu hors temps réel (export, figer, bilan, écoute pré-calculée) | `js/render-boot.js` d'abord, puis le strict nécessaire au moteur audio, puis `js/render-host.js` |
| `guide.html` | Page d'aide (bouton Aide) | `css/` seulement |
| `jam.html` | La Session jam seule, en plein écran (ordinateur ou téléphone) | les moteurs comme `telephone.html` (sans `js/phone*.js` d'interface) + `js/jam.js`, `js/jampanel.js`, `js/jampage.js` |

`sw.js`, à la racine, est le service worker mis en place par `telephone.html` seule : il garde `telephone.html`, `render.html`,
`jam.html`, leurs fichiers et les sons entendus, pour ouvrir le téléphone sans réseau ([décision 0013](decisions/0013-sans-reseau.md)).

Les numéros `?v=` des `<script>` et `<link>` sont l'empreinte du contenu : `node tools/versions.js` les met à jour
(vérifié par `tests/versions.test.js`).

Couches, de bas en haut (l'ordre de `index.html` les suit à peu près) :

1. **Tables de sons** générées (`library`, `dirt`, `vsco`, `libre`, accordages) puis le catalogue (`sounds`, `catalog`).
2. **DSP** : worklets et moteurs de son (`filters`, `space-dsp`, `master-dsp`, `juno-dsp`, `juno`, `ambient`, `sampler`).
3. **Moteurs musicaux purs** (sans DOM, testés sous Node) : `arp`, `harmony`, `chords`, `melody`, `bandsong`, `horns`…
4. **Modèle** : `project` (format, scènes, arrangement), `store` (enregistrement automatique).
5. **Moteur audio** : `audio` (voix, tranches, bus, séquenceur).
6. **Interface** : fenêtres (`*panel.js`, `*ui.js`), Grille (`ui`, `song`, `mixer`), Assistant (`band` et ses satellites).
7. **Point d'entrée** : `main` (état, Annuler, raccourcis, bascule Assistant ↔ Grille), puis `claude-tools` (`window.StepSeq`).

## 2. Modèle de données : le projet

Le projet (une « chanson ») est un objet JSON : fichier `.stepseq.json` (`SS.serialize`), ou `.stepseq.zip` avec ses
sons (`js/songsounds.js`). Format complet, champ par champ : [FORMAT.md](FORMAT.md) et le schéma
[stepseq.schema.json](stepseq.schema.json), vérifiés par `tests/format.test.js`.

```
project
├─ title, tempo, timeSig [num, den], bars, groove, master, returns, gm …
├─ tracks[]          pistes : réglages communs à toutes les scènes (son, volume, mix, fx, sd, arp, follow…)
│                    + les notes/pas DE LA SCÈNE EN COURS (track.steps ou track.events)
├─ scenes[]          { id, name, bars, data: { trackId: { steps | events, auto? } }, key?, emotion?, tempo?, mute?, film?, looper? }
├─ current           id de la scène en cours d'édition
├─ song[]            l'arrangement : [{ scene, repeat, bauto? }], joué dans l'ordre
├─ playMode          'loop' (la scène en boucle) | 'song' (l'arrangement)
├─ wizard?           brouillon de l'Assistant (js/wizdraft.js) : son état, sans créer de piste
└─ phone?            recette du téléphone (js/phonesong.js), pour reprendre la chanson sur le téléphone ;
                     phoneSig : son empreinte, pour voir au retour ce que l'ordinateur a changé (js/phonepc.js)
```

**À retenir** : le contenu de la scène en cours vit dans les pistes, pas dans `scenes[i].data`.
`SS.commitScene(p)` range les pistes dans leur scène, `SS.loadScene(p, id)` fait l'inverse. Avant de lire ou
d'écrire `project.scenes`, appeler `SS.commitScene` ; après avoir écrit une autre scène, la recharger. En mode
chanson, le séquenceur (`js/audio.js`, `tickSong`) charge chaque bloc de l'arrangement dans les pistes juste avant
de le jouer.

Unités : un pas = une double-croche (`SS.stepsPerBar`, `SS.stepsPerBeat` gèrent 3/4, 5/4, 6/8, 12/8 ; 5/4 = 20 pas, appui sur le 1 et le 4) ; une note
d'instrument = `{ step, len, notes: [midi], vel, shift?, acc?, rat?, cond? }`.

**Annuler** (`js/main.js`) : des instantanés JSON du projet (sans le brouillon de l'Assistant). Toute écriture passe
par `changed()` ; les changements rapprochés (350 ms) forment une seule étape Ctrl+Z. Le téléphone a son propre
historique de recettes (`js/phonehist.js`).

**Enregistrement** : automatique dans le navigateur (`js/store.js`, IndexedDB « Mes chansons »). La chanson en cours a
aussi une copie locale datée (`SS.localSong`, localStorage `stepseq.autosave`), relue tout de suite au démarrage ;
si « Mes chansons » est plus récente, elle s'ouvre à sa place (`openNewest`, `js/main.js`). `SS.store.put` garde dans
les versions tout contenu écrit ailleurs avant de le remplacer. Une chanson va aussi dans un fichier (`js/project.js`)
ou sur Google Drive (`js/gdrive.js`). Les sons importés (« Mes sons ») sont dans une autre base IndexedDB
(`js/usersamples.js`) et ne sont pas dans le JSON du projet.

## 3. Les grands parcours

### Assistant « Nouvelle chanson » → projet

```
Catalogue (band-presets : styles, inspirations, musiciens, kits)
  + plan de chanson (band-songs : tonalité, scènes, accords, rôle de chaque musicien)
  + réglages de l'Assistant (band.js : S.wiz.parts, kinds, fx, mix ; satellites horns, keyboardist, guitarist, orchestra…)
        │
        ▼
SS.bandSong.build(spec, presetId, tracks, { parts, kinds, fx, melody, sig… })   (js/bandsong.js, pur)
        │  scènes (notes et pas) + arrangement
        ▼
addBandSong (js/main.js) → pistes + mix (js/bandmix.js, js/wizmix.js) → projet → Grille
```

L'Assistant ne touche pas au projet avant « Créer la chanson » ; son travail est gardé dans `project.wizard`.
L'écoute dans l'Assistant construit un projet d'écoute de la même façon (`js/band.js`), joué par l'écoute
pré-calculée (`js/prelisten.js`).

### Assistant ↔ Grille

Chaque piste créée par l'Assistant porte `band.col` (sa colonne dans l'Assistant). `js/gridsync.js` repère les
pistes retouchées à la main ; passer à la Grille applique les changements de l'Assistant (`SS.band.toGrid`, une étape
Ctrl+Z) ; revenir à l'Assistant relit la Grille (`js/bandgridread.js`). Toute nouvelle fonction de l'Assistant
doit survivre à cet aller-retour.

### Lecture

`SS.audio.start(getProject, …)` : séquenceur à anticipation. À chaque pas, chaque piste joue selon son type :
batterie (`steps`), instrument (`events`, arpégiateur `js/arp.js`, accords suivis `js/chords.js`), Synthé Juno,
piste générative (`js/ambient.js`), Échantillonneur (`js/sampler.js`). Puis tranche de console → bus partagés
(reverbs, écho, Cosmos) → Master → mastering (`js/master-dsp.js`). L'automation par pas (`track.auto`) et par temps
(`js/beatauto.js`, `song[i].bauto`) est appliquée au même moment.

### Rendu hors temps réel

`js/render.js` ouvre `render.html` dans un cadre invisible avec une `OfflineAudioContext` (amorce
`js/render-boot.js`), y rejoue le projet (`js/render-host.js`) et récupère le son. Utilisé par l'export WAV
(`js/audioexport.js`), Figer une piste (`js/freeze.js`), le bilan d'écoute (`js/bilan.js`) et l'écoute
pré-calculée (`js/prelisten.js`, Assistant et téléphone). Un fichier dont le moteur a besoin pour jouer doit donc
aussi être chargé par `render.html`.

### Téléphone

`js/phone.js` (écrans) écrit une **recette** courte (`js/phonesong.js` : style, tempo, musiciens, scènes, parties) ;
la recette est transformée en projet ordinaire par le même moteur que l'Assistant (plan « Créer de zéro »,
`SS.bandSong.build`, `js/bandmix.js`), écoutée par `js/phoneplayer.js` (écoute pré-calculée). La chanson s'ouvre
telle quelle dans la Grille de l'ordinateur.

Aller-retour (`js/phonepc.js`) : le téléphone enregistre la chanson avec sa recette et une **empreinte**
(`SS.phoneSong.pack`). L'ordinateur garde les deux. Au retour, `SS.phoneSong.fromProject` compare : rien n'a changé, la
recette revient ; sinon `SS.phonePc.importer` fait une recette où chaque case touchée vaut « De l'ordinateur »
(`pc:<scène>`), et `SS.phonePc.merge` reconstruit la chanson d'origine avec seulement ce que le téléphone a changé. La
chanson d'origine voyage dans `phoneSrc`. Une chanson faite sur l'ordinateur passe par le même chemin. Lire une scène
d'une chanson construite par `P.sceneIn(projet, type)` et `P.typeIn(projet, scène)`, pas par `scene.sec`.

### Claude dans Chrome

`js/claude-tools.js` expose `window.StepSeq` (`StepSeq.aide()` liste les outils). Les outils passent par les mêmes
fonctions que l'interface (`app.changed`, `app.commit`…), donc chaque écriture est une étape Ctrl+Z.

## 4. Carte des modules (`js/`)

Une ligne par fichier. Dans un gros fichier, `node tools/sommaire.js js/<fichier>.js [mot]` donne ses sections et
leurs lignes. « pur » = sans DOM ni Web Audio, testé sous Node. « généré » = écrit par un script de
`tools/`, à régénérer, jamais à éditer à la main.

### Sons et bibliothèques

| Fichier | Objet | Rôle |
|---------|-------|------|
| `js/library.js` | `SS.LIB` | généré : instruments General MIDI et VCSL (bibliothèques de strudel.cc) |
| `js/dirt.js` | `SS.DIRT_INSTRUMENTS` | généré : banques mélodiques de Dirt-Samples |
| `js/dirt-tuning.js` | `SS.DIRT_TUNING` | généré (`tools/dirt-pitch.py`) : hauteur réelle des fichiers Dirt-Samples |
| `js/sample-tuning.js` | `SS.SF_TUNING`… | généré (`tools/sample-pitch.py`) : accordage mesuré des instruments échantillonnés |
| `js/vsco.js` | `SS.LIB` | généré (`tools/vsco-local.py`) : orchestre VSCO 2 (`samples/vsco/`) |
| `js/libre.js` | `SS.LIB` | généré (`tools/libre-local.py`) : instruments libres hors VSCO (saxes, trombones, tuba…) |
| `js/depart.js` | `SS.DEPART` | généré (`tools/sons-depart.py`) : sons de départ de l'échantillonneur |
| `js/sounds.js` | `SS.CATEGORIES`, `SS.NOTE_NAMES`… | catalogue des sons ; **table unique des noms de notes** (partie « Notes ») |
| `js/catalog.js` | `SS.catalog` | sons rangés par rôle musical (fenêtre « Nouvelle piste ») |
| `js/previewphrase.js` | `SS.previewPhrase` | phrase d'essai d'un son selon son rôle (bouton Écouter) |
| `js/usersamples.js` | `SS.userSamples` | « Mes sons » : fichiers audio de l'utilisateur (IndexedDB, empreinte SHA-1) |

### DSP et moteur audio

| Fichier | Objet | Rôle |
|---------|-------|------|
| `js/audiosession.js` | `SS.audioSession` | iPhone : la page sonne même en mode silencieux (Audio Session), et « joue et enregistre » le temps d'une prise au micro : toute prise passe par `SS.audioSession.mic()` |
| `js/audio.js` | `SS.audio` | moteur : chargement des sons, voix (échantillons, soundfonts, synthé intégré), tranches, bus, séquenceur ; `SS.newAudioEngine(true)` : second moteur à sortie rapide pour une piste jouée au doigt (Soliste de la Session jam) |
| `js/modulation.js` | `SS.LFO_*` | pur : LFO du synthé intégré et Pulse (PWM) |
| `js/expression.js` | `SS.ARTS`… | articulations des cordes, cuivres, bois, voix (`track.sd`) |
| `js/filters.js` | `SS.filters` | filtres analogiques en AudioWorklet (12 dB, 24 dB, ladder, SEM) |
| `js/space-dsp.js` | `SS.space` | « Cosmos » : reverb longue en AudioWorklet (bus partagé) |
| `js/master-dsp.js` | `SS.mastering` | mastering de la sortie en AudioWorklet (graves mono, largeur, écrêtage doux, limiteur, mesure EBU R128) |
| `js/juno-dsp.js` | — | code du worklet Juno-106 (porté de l'Ultramaster KR-106) |
| `js/juno.js` | `SS.ANALOG_SYNTHS`… | pistes Synthé : modèles et patchs du Juno-106 |
| `js/ambient.js` | `SS.ambient` | pistes génératives : moteur et modules Jardin, Paysage, Fresque |
| `js/sampler.js` | `SS.sampler` | Échantillonneur (modes Boucle, Tranches, Instrument) : lecture calée sur le tempo |
| `js/trackloop.js` | `SS.trackLoop` | écoute en boucle d'une piste depuis Sound design et Effets |
| `js/calcul.js` | `SS.load` | jauge CALCUL : charge du fil audio, calcul par piste |
| `js/audiowatch.js` | `SS.audioWatch` | surveillance des niveaux et des incidents pendant la lecture |
| `js/freeze.js` | `SS.freeze` | figer une piste en audio (❄) |
| `js/prelisten.js` | `SS.preListen` | écoute pré-calculée, jouée en continu pendant le calcul |
| `js/render.js` | `SS.render` | rendu hors temps réel (WAV, stems, mesures) via `render.html` |
| `js/render-boot.js` | — | amorce de `render.html` : `AudioContext` remplacé par un contexte hors temps réel, minuterie appelée à la main, hasard fixe |
| `js/render-host.js` | `SS.renderHost` | rejoue le projet dans le cadre de rendu |
| `js/bilan.js` | `SS.bilan` | bilan d'écoute mesuré (LUFS, crête, équilibre) pour Claude |

### Modèle, fichiers et stockage

| Fichier | Objet | Rôle |
|---------|-------|------|
| `js/project.js` | `SS.serialize`, `SS.loadScene`… | **format du projet**, scènes et arrangement, migrations des anciens fichiers |
| `js/store.js` | `SS.store`, `SS.localSong`, `SS.autosave` | enregistrement automatique (IndexedDB « Mes chansons », versions ; copie locale datée de la chanson en cours) |
| `js/savepanel.js` | `SS.savePanel` | ordinateur : panneaux de l'indicateur : « Pas enregistré » (stockage plein) et « Modifiée ailleurs » (deux onglets) |
| `js/songname.js` | `SS.songName` | pur : nom inventé d'une nouvelle chanson |
| `js/mysongs.js` | `SS.mySongs` | fenêtre « Mes chansons » |
| `js/songsounds.js` | `SS.songSounds` | chanson avec ses sons (`.stepseq.zip`) |
| `js/songsoundsui.js` | `SS.songSoundsUi` | « Joindre mes sons » à l'enregistrement, côté ordinateur |
| `js/gdrive.js` | `SS.gdrive` | Google Drive : connexion OAuth, dossier « StepSeq » |
| `js/drivepanel.js` | `SS.drivePanel` | Google Drive dans le menu et les Options |
| `js/midi-file.js` | `SS.midiFile` | pur : lecture et écriture de fichiers MIDI standard |
| `js/midi.js` | `SS.midi` | import et export MIDI du projet |
| `js/ableton.js` | `SS.ableton` | lecture d'un projet Ableton Live (`.als`, `.zip`) |
| `js/midipanel.js` | `SS.midiPanel` | fenêtres « Importer un morceau » et Export MIDI |
| `js/score-read.js` | `SS.scoreRead` | partition (MusicXML ou lue par Claude) → MIDI |
| `js/scorepanel.js` | `SS.scorePanel` | fenêtre « Lire une partition » (PDF : pdf.js, copié dans `vendor/pdfjs/`) |
| `js/audioexport.js` | `SS.audioExport` | fenêtre Exporter, format Audio |

### Musique : moteurs purs

| Fichier | Objet | Rôle |
|---------|-------|------|
| `js/harmony.js` | `SS.harmony` | tonalité, gammes, accords diatoniques, **grilles d'accords** |
| `js/audiochords.js` | `SS.audioChords` | pur : écouter un enregistrement (tempo, temps, tonalité, accords par mesure, parties) pour une reprise (ordinateur et téléphone) |
| `js/audionotes.js` | `SS.audioNotes` | pur : notes de la mélodie et de la basse d'un enregistrement (après `js/audiochords.js`) pour une reprise, en pas de double croche par partie |
| `js/chords.js` | `SS.gridPut`, `SS.followBlocks`… | piste Accords de la scène et pistes qui la suivent (`track.follow`) |
| `js/keychange.js` | `SS.keyChange` | changements de tonalité et de mode entre scènes |
| `js/emotions.js` | `SS.EMOTIONS`, `SS.emotionColor`… | **table unique des émotions** et de leurs couleurs (skill musicemotion) |
| `js/melody-profiles.js` | `SS.MELODY_*` | profils mélodiques par émotion |
| `js/melody.js` | `SS.melody` | mélodie sur une grille et un texte (skill composer-melodies-accords-texte) |
| `js/rimes.js` | `SS.RIMES` | généré (`tools/rimes.js`) : dictionnaire de rimes (Lexique 3, CC BY-SA 4.0) |
| `js/lyrics.js` | `SS.lyrics` | pur : paroles d'une scène (syllabes, rimes, phrases de la mélodie, « Caler », syllabes posées sous les notes) |
| `js/develop.js` | `SS.develop` | développer un motif mélodique |
| `js/transform.js` | `SS.transform` | miroir, rétrograde… d'une sélection de notes |
| `js/arp.js` | `SS.Arp` | moteur d'Arp One (déterministe) |
| `js/guitar-arp.js` | `SS.GuitarArp` | mode Guitare d'Arp One |
| `js/motifs.js` | `SS.MOTIF_CATS`… | motifs d'arpège prédéfinis |
| `js/beatauto.js` | `SS.beatAuto` | automation par temps sur toute la chanson |
| `js/liveconsole.js` | `SS.liveConsole` | Console Live : gestes enregistrés en automation |

### Assistant « Nouvelle chanson » (code : `band`)

| Fichier | Objet | Rôle |
|---------|-------|------|
| `js/band.js` | `SS.band` | l'Assistant : étapes, état `S`, écoute, « Créer la chanson » (gros fichier, à ne pas grossir) |
| `js/band-presets.js` | `SS.Band` | catalogue : styles, inspirations, musiciens, kits |
| `js/band-songs.js` | `SS.BandSongs` | plans de chansons originales, un par inspiration (+ `zero`) |
| `js/band-templates.js` | `SS.BandTemplates` | modèles = morceaux complets prêts à jouer |
| `js/band-levels.js` | `SS.BAND_LEVELS` | généré (`tools/measure-levels.js`) : niveaux mesurés des sons |
| `js/band-drive.js` | `SS.BAND_DRIVE` | généré (`tools/band-drive.js`) : gain du mastering par chanson |
| `js/bandsong.js` | `SS.bandSong` | pur : **le plan devient des scènes et un arrangement** (`build`) |
| `js/bandgroup.js` | `SS.bandGroup` | pur : le groupe, liste éditable de 2 à 10 musiciens |
| `js/bandmix.js` | `SS.bandMix` | mix et mastering automatiques des pistes créées |
| `js/mixref.js` | `SS.mixRef` | cibles de volume par style, communes aux réglages automatiques |
| `js/drum-patterns.js` | `SS.DRUM_PATTERNS`… | pur : motifs et fills de batterie par style |
| `js/bassmotifs.js` | `SS.bassMotifs` | motifs de basse par style (étape Basse, bouton MOTIF de la Grille) |
| `js/mybass.js` | `SS.myBass` | « Mes motifs » de basse écrits par l'utilisateur |
| `js/bassedit.js` | `SS.bassEdit` | fenêtre « Mon motif de basse » |
| `js/padmotifs.js` | `SS.padMotifs` | motifs de nappe |
| `js/guitarist.js` | `SS.guitarist` | pur : musicien Guitariste (arpèges, accords, riffs) |
| `js/guitar-riffs.js` | `SS.GuitarRiffs` | pur : riffs en degrés de l'accord |
| `js/keyboardist.js` | `SS.keyboardist` | pur : musicien Clavier |
| `js/keys-motifs.js` | `SS.KEYS_MOTIFS` | généré (`tools/keys-motifs.js`) : 150 motifs de clavier |
| `js/horns.js` | `SS.horns` | pur : section Cuivres (formations, jeux, écriture) |
| `js/horns-motifs.js` | `SS.HORN_MOTIFS` | généré (`tools/horns-motifs.js`) : 50 motifs de cuivres |
| `js/orchestra.js` | `SS.orchestra` | pur : effectifs, tessitures, voix de l'orchestre |
| `js/orchjeux.js` | `SS.orchJeux` | pur : jeux de cordes de l'étape Orchestre |
| `js/samplerband.js` | `SS.samplerBand` | pur : musicien Sampler |
| `js/samplerbandui.js` | `SS.samplerBandUI` | interface du musicien Sampler |
| `js/motifpicker.js` | `SS.motifPicker` | carte Motif commune aux musiciens |
| `js/scenestars.js` | `SS.sceneStars` | motifs conseillés (★) par type de scène |
| `js/arrange.js` | `SS.arrange` | énergie de la chanson scène par scène |
| `js/wizdraft.js` | `SS.wizDraft` | pur : brouillon de l'Assistant (`project.wizard`) |
| `js/gridsync.js` | `SS.gridSync` | pur : pistes retouchées à la main (Assistant ↔ Grille) |
| `js/bandgridread.js` | `SS.bandGridRead` | relire la Grille dans l'Assistant (sorti de `band.js`) |
| `js/bandfilm.js` | `SS.bandFilm` | parcours Musique de film (sorti de `band.js`) |
| `js/transitions.js` | `SS.transitions` | pur : transitions automatiques (recettes, idées par passage, liaisons `sec.link`) |
| `js/bandtrans.js` | `SS.bandTrans` | étape Effets et transitions : « ✦ Générer les transitions », rangées Batterie et Liaison, ↻ |
| `js/banddrums.js` | `SS.bandDrums` | étape Batterie : motifs, grille du kit, fills, groove, montée (sorti de `band.js`) |
| `js/drummer.js` | `SS.drummer` | pur : batteur virtuel (personnages, pavé simple ↔ complexe / doux ↔ fort → partie de la scène) |
| `js/banddrummer.js` | `SS.bandDrummer` | carte « Batteur » de l'étape Batterie : choix du batteur, pavé par scène, fills, percussions, « ✦ Suivre la chanson » |
| `js/bandbass.js` | `SS.bandBass` | étape Basse : mode de jeu, pédale, registre, note d'approche, motifs de la scène (sorti de `band.js`) |
| `js/bandguitar.js` | `SS.bandGuitar` | étapes Guitare : « Avancé » de la guitare d'Arp One, motifs, Guitariste et ses riffs (sorti de `band.js`) |
| `js/bandkeys.js` | `SS.bandKeys` | étape Clavier : jeu Accords ou Arpèges, main gauche, « Avancé… » (sorti de `band.js`) |
| `js/bandarp.js` | `SS.bandArp` | étape Arpèges : Arp One en mode Intuitif, choix du motif, « Avancé… » (sorti de `band.js`) |
| `js/bandambient.js` | `SS.bandAmbient` | musicien Ambient de l'assistant : présence, mouvement, hasard par scène (sorti de `band.js`) |
| `js/bandorch.js` | `SS.bandOrch` | étape Orchestration : densité, jeux de cordes, une ligne par pupitre (sorti de `band.js`) |
| `js/bandhorns.js` | `SS.bandHorns` | étape Cuivres : jeu de la section par scène, une ligne par musicien (sorti de `band.js`) |
| `js/bandclaude.js` | `SS.bandClaude` | pont pour Claude de l'assistant (`SS.band.claude`, lu par `js/claude-tools.js`) (sorti de `band.js`) |
| `js/bandchords.js` | `SS.bandChords` | étape Accords : grille de la scène, palette Simple ou Avancé, « Harmoniser la mélodie » (sorti de `band.js`) |
| `js/bandkeychange.js` | `SS.bandKeyChange` | fenêtre « Changement » : tonalité ou mode d'une scène à l'autre (sorti de `band.js`) |
| `js/scenevary.js` | `SS.sceneVary` | pur : variantes d'une scène (Plus de groove, Plus léger, Plus de mouvement, Autre couleur) : autres motifs de batterie, basse, nappe, clavier, guitare, arpège |
| `js/bandvary.js` | `SS.bandVary` | fenêtre « ✦ Varier » de l'Assistant (tête de scène, clic droit sur la frise) : A + trois variantes, écoute qui change à la mesure, « Garder » pour tous les passages ou à partir du 2e |
| `js/coveraudio.js` | `SS.coverAudio` | porte « Reprendre » : « ♪ Depuis un MP3… », décodage, jauge, lecteur, accords douteux |
| `js/bandmixstep.js` | `SS.bandMixStep` | écran de l'étape Mix (sorti de `band.js`) |
| `js/bandlyrics.js` | `SS.bandLyrics` | étape Paroles de l'Assistant : le carnet (`js/lyricsview.js`) sur les scènes de l'assistant |
| `js/lyricsview.js` | `SS.lyricsView` | carnet de paroles d'une scène (vers, syllabes, rimes, ▶, « Caler »), commun à l'Assistant et à la Grille |
| `js/wizmix.js` | `SS.wizMix` | pur : modèle du mix de l'étape Mix |
| `js/wizautomix.js` | `SS.wizAutoMix` | panneau Mix auto (Conseils, Pilote auto) |
| `js/wizfx.js` | `SS.wizFx` | pastilles d'effets d'un instrument |
| `js/wizplaybar.js` | `SS.wizPlayBar` | frise de lecture (Assistant et Grille) |
| `js/melodypanel.js` | `SS.melodyPanel` | étape Mélodie |
| `js/songrefs.js` | `SS.SONG_REFS_RAW` | chansons de référence réduites à leurs données (jamais mélodie ni paroles) |
| `js/emotionsong.js` | `SS.emotionSong` | pur : chanson déduite d'un style et d'émotions |
| `js/emotionsongpanel.js` | `SS.emotionSongPanel` | fenêtre « ✦ D'après une émotion » |
| `js/emotionarcpanel.js` | `SS.emotionArcPanel` | émotions par scène |
| `js/themesong.js` | `SS.themeSong` | pur : chanson construite autour d'un thème joué (tonalités, trois harmonisations, scènes, variantes) |
| `js/themesongpanel.js` | `SS.themeSongPanel` | fenêtre « ♪ D'après un thème » : jouer ou écrire le thème, écoute, « Créer cette chanson » |
| `js/film.js` | `SS.film` | pur : Musique de film, des repères de l'image au plan |
| `js/filmemotion.js` | `SS.filmEmotion` | pur : Musique de film d'après une émotion |
| `js/filmemotionpanel.js` | `SS.filmEmotionPanel` | fenêtre émotion du style Musique de film |
| `js/tutorial.js` | `SS.tutorial` | mode tutoriel Musique de film (🎓) |

### Grille, fenêtres et mix

| Fichier | Objet | Rôle |
|---------|-------|------|
| `js/dom.js` | `SS.esc`, `SS.h`, `SS.hc` | outils communs pour écrire dans la page : texte protégé, création d’éléments (ne pas les recopier dans une fenêtre) |
| `js/ui.js` | `SS.ui` | la Grille : pistes, grille de pas, piano roll, fenêtre « Nouvelle piste », toasts |
| `js/song.js` | `SS.song` | scènes et arrangement dans la Grille (frise, fenêtre Arrangement) |
| `js/scenelive.js` | `SS.sceneLive` | pur : lancer les scènes en direct (départs au temps, à la mesure…, arrêt, ordre joué → arrangement) |
| `js/scenelivepanel.js` | `SS.sceneLivePanel` | mode Direct de la Grille (bouton Direct de la frise) et de l'Assistant (même bandeau, hôte donné par `js/band.js`) : gros boutons de scène, touches 1 à 9, MIDI, « Garder comme arrangement » |
| `js/sceneloops.js` | `SS.sceneLoops` | mode Direct sur écoutes pré-calculées : chaque scène rendue en boucle, enchaînée pile au départ suivant (téléphone) |
| `js/scenesheet.js` | `SS.sceneSheet` | fiche Scène (tiroir droit) |
| `js/help.js` | `SS.helpTip`, `SS.setHelp`… | bulles d'aide « ? » |
| `js/version.js` | `SS_VERSION` | numéro de version sémantique, écrit à chaque fusion par `.github/workflows/version.yml` (`tools/version-bump.js`) : ne pas l'éditer dans une PR |
| `js/appversion.js` | `SS.appVersion` | numéro de version affiché (menu principal, accueil du téléphone) et barre « Nouvelle version · Recharger » |
| `js/sounddesign.js` | `SS.soundDesign` | fenêtre Sound design (synthé intégré, `track.sd`) |
| `js/junopanel.js` | `SS.junoPanel` | façade du Juno-106 |
| `js/ambientpanel.js` | `SS.ambientPanel` | réglages d'une piste générative |
| `js/ambientlane.js` | `SS.ambientLane` | bande de présence d'une piste générative dans la Grille |
| `js/arppanel.js` | `SS.arpPanel` | fenêtre Arp One |
| `js/samplerui.js` | `SS.samplerPanel` | fenêtre de l'Échantillonneur |
| `js/samplerpads.js` | `SS.samplerPads` | pads du mode Tranches |
| `js/samplerfx.js` | `SS.samplerFx` | pads d'effets du mode Boucle |
| `js/samplerkit.js` | `SS.samplerKit` | un `.zip` de sons courts = un kit |
| `js/samplerkitui.js` | `SS.samplerKitUi` | fenêtre « Un kit de N sons » |
| `js/fx.js` | `SS.fx` | fenêtre Effets d'une piste et bus partagés |
| `js/groove.js` | `SS.groove` | fenêtre Groove : swing, et bouton vers le jeu des musiciens |
| `js/humanize.js` | `SS.humanize` | pur : jeu des musiciens (jeux tout prêts, placement, souplesse, nuances par musicien), écarts « à graine » lus par `js/audio.js` et `js/midi.js` |
| `js/playfeel.js` | `SS.playFeel` | fenêtre « Jeu des musiciens » (Assistant étape Batterie, fenêtre Groove de la Grille) |
| `js/beatautoui.js` | `SS.beatAutoUI` | interface de l'automation par temps |
| `js/liveconsolepanel.js` | `SS.liveConsolePanel` | interface de la Console Live |
| `js/lyricspanel.js` | `SS.lyricsPanel` | tiroir Paroles de la Grille : le carnet sur la scène en cours, `scene.lyrics`, syllabes sous les notes |
| `js/livemidi.js` | `SS.liveMidi` | Console Live au contrôleur MIDI : liens potard → réglage (Apprendre, colonnes du Launch Control XL), rattrapage |
| `js/looper.js` | `SS.looper` | pur : Looper façon pédale (notes des pads, boucle libre, couches de `scene.looper`) |
| `js/looperedit.js` | `SS.looperEdit` | éditeur d'une couche du Looper (double toucher à l'arrêt) : batterie en lignes par élément, basse/clavier en rouleau de notes sur la gamme |
| `js/looperpanel.js` | `SS.looperPanel` | fenêtre du Looper (menu principal → Looper…) : gros bouton, couches, pads, boucles A, B, C, D (une scène par boucle, enchaînées en jouant par le mode Direct du moteur) |
| `js/jam.js` | `SS.jam` | pur : Session jam, accord reconnu dans les notes frappées (un doigt, quinte, renversement), tonalité devinée, prise → mesures → phrases de 4 → scènes, recette de la chanson ; grille qui tourne seule (historique des mesures, grilles toutes faites) ; accords conseillés (advice) ; parties du Calme, les plus clairsemées du style (calmParts) ; parties Couplet/Refrain/Pont/Intro (PARTS) → scènes nommées (planParts) |
| `js/jampanel.js` | `SS.jamPanel` | fenêtre Session jam (menu principal → Session jam…) : le groupe (recette de `phonesong.js`, une mesure à la fois) suit en direct les 16 pads d'accords (ceux du Looper, `SS.looper.chordPads`), le clavier MIDI ou le micro ; six musiciens (dont Guitariste et Arpège = second clavier `keys2`) ; énergie, Roulement/Break/Finir autour de l'accord ; style, tempo, tonalité et réglages dans ⚙ Paramètres ; Accords | Soliste (pavés = gamme complète, piste « Solo », moteur audio à part) ; Grille qui tourne seule (un pavé = joué une mesure) ; parties Couplet · Refrain · ＋ (grille et énergie par partie, passage en fin de mesure avec roulement) ; 📱 pencher (`SS.phoneTilt`) = énergie ou filtre (`SS.perfFx`) ; prise → chanson de la Grille |
| `js/jampage.js` | `SS.jamPage` | page à part `jam.html` : ouvre la Session jam en plein écran ; la chanson créée va dans « Mes chansons » et s'ouvre dans StepSeq ; ✕ revient à StepSeq |
| `js/live.js` | `SS.live` | mode Jouer : clavier d'ordinateur, clavier MIDI et micro, enregistrement |
| `js/livemic.js` | `SS.liveMic` | source « 🎤 Micro » du mode Jouer : note entendue (aiguille de justesse, enregistrée comme au clavier) ou accord entendu (posé par mesure dans la piste Accords), tonalité entendue proposée |
| `js/micin.js` | `SS.micIn` | capture du micro (AnalyserNode) : trames de son et de spectre toutes les 23 ms, jamais vers les haut-parleurs |
| `js/micpitch.js` | `SS.micPitch` | pur : hauteur (YIN) et suivi de note, chroma et accord entendu, suivi d'accord, tonalité des notes entendues |
| `js/midiin.js` | `SS.midiIn` | clavier MIDI branché (Web MIDI), commun ordinateur et téléphone |
| `js/mixer.js` | `SS.mixer` | console de mixage de la Grille |
| `js/automix.js` | `SS.automix` | pur : diagnostic et conseils de mix |
| `js/automix-listen.js` | `SS.automixListen` | analyseurs pendant la lecture |
| `js/automix-pilot.js` | `SS.automixPilot` | pur : pilote auto des faders |
| `js/automixpanel.js` | `SS.automixPanel` | panneau Auto Mix de la console |
| `js/systempanel.js` | `SS.systemPanel` | fenêtre Système (santé du son) |
| `js/main.js` | — | **point d'entrée** : état, Annuler, raccourcis, menus, bascule Assistant ↔ Grille, `addBandSong` |
| `js/claude-tools.js` | `SS.claudeTools`, `window.StepSeq` | boîte à outils pour Claude dans Chrome |

### Téléphone (`telephone.html`)

| Fichier | Objet | Rôle |
|---------|-------|------|
| `js/phone.js` | — | les écrans du téléphone |
| `js/phoneactions.js` | `SS.phoneActions` | téléphone : ce que fait chaque bouton (`data-act`), rangé par écran |
| `js/phonekey.js` | `SS.phoneKey` | pur : tonalité d'une chanson du téléphone ; transposer (notes écrites comprises, `recipe.up`) et quatre modes (Majeur, Mineur, Dorien, Mixolydien) : accords en chiffres romains et notes convertis d'un mode à l'autre (`recipe.chordMode`) |
| `js/phonearp.js` | `SS.phoneArp` | pur : Arpège du téléphone : motifs d'Arp One (`js/motifs.js`) par famille et par mesure, ★ par type de scène, vitesse et octaves (`recipe.arp`) |
| `js/phonesong.js` | `SS.phoneSong` | pur : la recette et sa construction en projet (chargé aussi par `index.html` pour la Session jam) ; STYLES (15 styles : modèle de l'assistant, sons de départ `first`, musiciens de la jam `jamOn`, jeux par scène `sec`) |
| `js/phonereprise.js` | `SS.phoneReprise` | pur : reprendre un MP3 sur téléphone (analyse de `js/audiochords.js` → recette, accords douteux, passage de chaque scène) |
| `js/phonemidi.js` | `SS.phoneMidi` | pur : démarrer une chanson sur téléphone depuis un MIDI (`SS.midi.importFile` → recette : scènes, accords lus dans les notes, parties écrites ou non) |
| `js/phonepc.js` | `SS.phonePc` | pur : chansons de l'ordinateur sur le téléphone : les ouvrir en recette, ne refaire que ce qui est touché, empreinte d'une chanson |
| `js/phonepcui.js` | `SS.phonePcUi` | téléphone : icône d'écran « fait sur l'ordinateur », dessin des notes, carte « De l'ordinateur » |
| `js/phoneset.js` | `SS.phoneSet` | téléphone : les réglages de Pas et de Jouer sur une ligne (tuiles et leurs choix), pages et repère de la piste, téléphone couché |
| `js/phonelist.js` | `SS.phoneList` | téléphone : « Mes chansons » (date, durée, groupes par date, Récentes ou A – Z, Chercher par titre ou tonalité) |
| `js/phonefinish.js` | `SS.phoneFinish` | téléphone, « Finir le son » sans l'écran : trois finitions du Master (`recipe.finish`), extrait calculé une fois avant le Master, gain cherché jusqu'au volume du style, recalé à l'export |
| `js/phonefinishui.js` | `SS.phoneFinishUi` | téléphone, « Finir le son », l'écran : bouton du Mixeur, feuille Avant / Après, ligne Finition d'Exporter |
| `js/phoneoffline.js` | `SS.phoneOffline` | téléphone, ouvrir sans réseau, sans l'écran : met `sw.js` en place, dit si le réseau répond, quels sons sont gardés, les télécharge, libère la place |
| `js/phoneofflineui.js` | `SS.phoneOfflineUi` | téléphone, ouvrir sans réseau, l'écran : « Prêt sans réseau », feuille, pastille, ce qui attend le réseau |
| `js/phonemod.js` | `SS.phoneMod` | téléphone, tonalité d'une scène sans l'écran (`recipe.keys`) : portée, copies de scènes transposées ou réécrites dans un autre mode, accord qui prépare l'arrivée |
| `js/phonemodui.js` | `SS.phoneModUi` | téléphone, tonalité d'une scène, l'écran : pastilles de l'onglet Song, feuille « Tonalité » |
| `js/phonepassage.js` | `SS.phonePassage` | téléphone : ▶ d'un passage en boucle (fin d'une scène, début de la suivante), pour les feuilles Transition et Tonalité |
| `js/phonetrans.js` | `SS.phoneTrans` | téléphone, transitions entre les scènes sans l'écran (`recipe.trans`) : choix par niveau ou un par un, copies de scènes qui portent une transition, pistes Effets et Impact, passage à écouter |
| `js/phonetransui.js` | `SS.phoneTransUi` | téléphone, transitions, l'écran : niveaux et pastilles de l'onglet Song, feuille d'un passage |
| `js/phoneexport.js` | `SS.phoneExport` | téléphone : exporter une chanson (Léger .mp3, Studio .wav, MIDI, fichier StepSeq ; téléphone ou Drive), « Audio prêt » (écouter, envoyer, garder) |
| `js/mp3.js` | `SS.mp3` | un .wav 16 bits devient un .mp3 (LAME, `vendor/lamejs/`), dans un Worker : ce même fichier chargé une seconde fois |
| `js/phonetabs.js` | `SS.phoneTabs` | téléphone : les cinq onglets du bas (Tempo, Pistes, Song, Scènes, Mixeur) et la ligne ▶ avec la chanson en blocs |
| `js/phonearpui.js` | `SS.phoneArpUi` | téléphone : écran Motifs de l'Arpège (vitesse, octaves, motifs en tuiles dessinées) |
| `js/phonelyrics.js` | `SS.phoneLyrics` | téléphone, pur : paroles par scène (`recipe.lyrics`), mélodie créée sur les vers, « Caler », syllabes posées sous les notes, rimes |
| `js/phonelyricsui.js` | `SS.phoneLyricsUi` | téléphone : écran Paroles d'une scène (vers, barre de rimes, mots qui s'allument) ; charge `js/rimes.js` à l'ouverture |
| `js/phonetable.js` | `SS.phoneTable` | téléphone : l'onglet Scènes, tableau scènes × pistes avec le dessin des notes, la scène choisie et ses boutons |
| `js/phonesave.js` | `SS.phoneSave` | téléphone : enregistrement automatique de la chanson en cours, « À finir » et Reprendre, Terminé, Plus et Versions |
| `js/songsend.js` | `SS.songSend` | Envoyer une chanson (ou un rythme de la Rhythm Wheel) vers le Looper (une boucle par scène) ou la Session jam (parties, accords, couches) ; fonctions pures |
| `js/phonesend.js` | `SS.phoneSend` | Téléphone : les envois du menu « Plus » et de la Rhythm Wheel, le choix des scènes |
| `js/phoneunsaved.js` | `SS.phoneUnsaved` | sans DOM : chansons du téléphone que « Mes chansons » a refusées (stockage plein) ou pas encore écrites, gardées pour être reprises |
| `js/phonehist.js` | `SS.phoneHist` | pur : Annuler / Rétablir du téléphone |
| `js/phonedirect.js` | `SS.phoneDirect` | écran Direct du téléphone (bouton « Direct » de l'onglet Song) : gros boutons de scène, ■, départ, « Garder l'ordre » |
| `js/perffx.js` | `SS.perfFx` | effets de jeu au doigt du Looper (bouton ✦) : module branché entre les couches (ou le Master) et la suite tant que la surface est ouverte ; filtre DJ, écho, Répéter, Ralenti, Coupures |
| `js/phonelooper.js` | `SS.phoneLooper` | Looper du téléphone (bouton de l'accueil) : la fenêtre de `looperpanel.js` sur une chanson à part, rangée dans Mes chansons |
| `js/rhythmwheel.js` | `SS.wheel` | pur : Rhythm Wheel, roues (temps, coups) et aiguilles (percussion, avance) → une piste de batterie par aiguille (`track.length` en « Même pas », `track.shf` en « Même tour ») ; modèles, répartition des coups ; chargé partout où `js/project.js` l'est, pour garder `scene.wheel` |
| `js/phonewheel.js` | `SS.phoneWheel` | écran Rhythm Wheel du téléphone (tuile de l'accueil) : cadran, commandes, brouillon, Envoyer (Looper, jam, chanson) ou Garder dans Mes chansons |
| `js/phonesounds.js` | `SS.phoneSounds` | sons proposés aux musiciens, par familles (aussi le choix du son du Looper sur l'ordinateur) |
| `js/soundpanel.js` | `SS.soundPanel` | panneau de choix d’un son (recherche, catégories, filtres, favoris) : Looper et chansons du téléphone |
| `js/phonesd.js` | `SS.phoneSd` | pur : réglages du son d’un musicien d’une chanson du téléphone (onde, filtre, enveloppe, LFO, effets), gardés par son dans `recipe.mus[id].shape` et posés sur `track.sd` / `track.fx` |
| `js/phonesdui.js` | `SS.phoneSdUi` | écran « Réglages » du téléphone : cinq onglets, pads au doigt ; utilisé par `js/phone.js` |
| `js/phonelive.js` | `SS.phoneLive` | téléphone : sound design : le musicien dont on règle le son joue seul, en direct |
| `js/phoneplayer.js` | `SS.phonePlayer` | lecteur léger (écoute pré-calculée) |
| `js/phoneclick.js` | `SS.phoneClick` | décompte et clic de Jouer |
| `js/phonetilt.js` | `SS.phoneTilt` | jouer en penchant le téléphone |
| `js/phonewake.js` | `SS.phoneWake` | écran allumé pendant l'écoute |

## 5. Glossaire : écran ↔ code

| À l'écran | Dans le code |
|-----------|--------------|
| Assistant, Nouvelle chanson | `SS.band` (`js/band.js`), « Band » ; état `S`, `S.wiz` |
| Style, inspiration | `styleId`, `presetId` (`SS.Band`) |
| Plan d'une chanson | `spec` (`SS.BandSongs`), lu par `SS.bandSong.build` |
| Musicien, groupe | membre de `S.group` (`js/bandgroup.js`) ; rôle (`drums`, `bass`, `pad`, `lead`…) et type de musicien = `kind` (`SS.bandSong.KINDS`, `DEFAULT_KIND` : drums, bass, chords, keys, arp, guitar, melody, horns, orch, ambient, sampler) |
| Partie d'un musicien dans une scène | `parts[section].inst[id]` |
| Grille | les pistes du projet (`project.tracks`, `js/ui.js`) |
| Piste | `track` (`type: 'drum' | 'instrument'`, famille, `sd`, `fx`, `mix`) |
| Scène | `project.scenes[i]` ; type de scène = `section` (intro, verse, chorus, bridge, build, drop, outro…) |
| Arrangement | `project.song` (blocs `{ scene, repeat }`) |
| Passage (Musique de film) | `scene.film` (`js/film.js`) |
| Synthé intégré | voix de `js/audio.js` réglée par `track.sd` |
| Synthé (Juno) | `family: 'analog'`, `instrument: 'juno106'` |
| Pistes génératives (Jardin, Paysage, Fresque) | `SS.ambient`, `SS.isAmbient(track)` |
| Échantillonneur, Sampler | `SS.sampler`, `SS.isSampler(track)` |
| Mes sons | `SS.userSamples` (IndexedDB « stepseq-sounds ») |
| Mes chansons | `SS.store` (IndexedDB) |
| Brouillon de l'Assistant | `project.wizard` (`SS.wizDraft`) |
| Recette (téléphone) | `recipe` (`SS.phoneSong`), rangée dans `project.phone` |
| Pilote auto, Conseils | Auto Mix (`js/automix*.js`, `js/wizautomix.js`) |
| Figer ❄ | `SS.freeze` |
| Écoute pré-calculée | `SS.preListen` ; réglage `localStorage` « ss.prerender » (Options › Son) |
| Annuler | `history` de `js/main.js` (instantanés JSON) |

## 6. Pièges connus

- **Scène en cours dans les pistes** : `SS.commitScene` avant de lire `project.scenes` (voir § 2).
- **Ordre de chargement** : un fichier qui lit un autre au chargement doit venir après lui dans chaque page qui
  le charge (`index.html`, `render.html`, `telephone.html`). Un moteur oublié dans `render.html` marche en lecture
  mais pas à l'export, au figer ni à l'écoute pré-calculée.
- **`?v=`** : après tout changement de `js/` ou `css/`, `node tools/versions.js`, sinon `tests/versions.test.js`
  échoue et le navigateur garde l'ancien fichier en ligne.
- **Fichiers générés** : les régénérer avec leur script de `tools/` (liste dans AGENTS.md).
- **Un seul fil audio** : un module éteint se débranche (`tests/e2e/node-leak.js`) ; la jauge CALCUL montre la charge.
- **Retard du jeu en direct** : chaque compresseur Web Audio retarde le son de 6 ms (anticipation), l'écrêteur
  suréchantillonné de 4 ms. Un coup de batterie joué en direct (`liveNoteOn`) sort donc par un échantillon déjà passé
  par une copie de sa tranche (`directHit`, `SS.audio.warmDirect`), et le calage entre pistes ne s'applique que
  pendant la lecture (`aligning`). Mesure : `tests/e2e/jeu-direct.js`. Changer la tranche (`makeStrip`, `applyStrip`)
  change aussi ces coups.
- **Empreinte des mélodies** : `SIG` de `tests/melody-section.test.js` fige les 40 inspirations d'origine.
- **Tests sous Node** : `globalThis.window = globalThis`, puis `require` des fichiers dans l'ordre des pages.
- **`js/band.js`** (≈ 8 700 lignes ; les étapes des musiciens sont dans `js/band<musicien>.js`, l'étape Accords dans `js/bandchords.js`, le pont pour Claude dans `js/bandclaude.js`) : pour en sortir un bloc, modèle `js/bandfilm.js` (`SS.bandFilm(ctx)`), puis
  `eslint` règle `no-undef` pour vérifier qu'aucune variable ne manque.
