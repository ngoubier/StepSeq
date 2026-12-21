# tools/ : scripts du dépôt

Règles générales dans [AGENTS.md](../AGENTS.md). Ces scripts ne font pas partie de l'application : ils écrivent les
tables générées de `js/` et `samples/`, mesurent et calibrent. Une table générée se corrige en relançant son script
(ou en corrigeant le script ou sa source), jamais à la main. Chaque script commence par un en-tête qui dit son usage ;
un nouveau script reçoit sa ligne ci-dessous (`tests/architecture.test.js` le vérifie).

## À lancer souvent

| Script | Quand | Ce qu'il fait |
|--------|-------|---------------|
| `versions.js` | après tout changement de `js/*.js` ou `css/*.css` | met à jour les `?v=` (empreinte du contenu) dans `index.html`, `render.html`, `telephone.html`, `guide.html` ; `--check` vérifie seulement (`tests/versions.test.js`) |
| `version-bump.js` | jamais à la main : lancé par `.github/workflows/version.yml` à chaque fusion dans master | augmente la version sémantique de `js/version.js` d'après le titre de la PR (Correctif… = correctif, « (majeur) » = majeure, sinon mineure) |
| `e2e-lot.js` | avant une PR qui touche à l'interface (GitHub le lance aussi sur chaque PR) | lot rapide d’une trentaine de tests navigateur, 3 à la fois (≈ 2 à 3 min) ; `--liste` affiche le lot ; `.github/workflows/navigateur.yml` |
| `sommaire.js` | pour se repérer dans un gros fichier | liste les sections d'un fichier avec leur ligne : `node tools/sommaire.js js/band.js [mot]` ; sans argument, les fichiers de `js/` de plus de 1 000 lignes |

## Tables générées

| Script | Écrit | Source, besoins |
|--------|-------|-----------------|
| `measure-levels.js` | `js/band-levels.js` | Playwright + réseau ; `MISSING=1` pour les seuls sons nouveaux (nouveau son ou nouveau modèle de chanson) |
| `band-drive.js` | `js/band-drive.js` | rendu de chaque chanson (`render-band-song.js`) + `ffmpeg` ; `node tools/band-drive.js <id>` pour un nouveau modèle |
| `keys-motifs.js` | `js/keys-motifs.js` | `docs/reference/clavier-150-motifs.md` (fichier de Nicolas) |
| `horns-motifs.js` | `js/horns-motifs.js` | `docs/reference/cuivres-50-motifs.md` (fichier de Nicolas) |
| `rimes.js` | `js/rimes.js` | Lexique 3.83 (CC BY-SA 4.0, `licenses/Lexique383.txt`) : `node tools/rimes.js <Lexique383.tsv>` ; le fichier vient de lexique.org ou du paquet Python `pylexique` (voir l'en-tête) |
| `sample-pitch.py` | `js/sample-tuning.js` | Python, numpy, ffmpeg, node, réseau : accordage mesuré (YIN) des soundfonts et banques multi |
| `types-ss.js` | `types/ss.d.ts` | `npx -p typescript@6.0.2 node tools/types-ss.js` : noms et arguments des dix modules les plus utilisés de `SS`, pour la vérification des types |
| `sources_figees.py` | | Python : adresse d'une banque de sons au commit figé dans `SS.SOUND_PINS` (`js/sounds.js`), utilisée par les scripts qui téléchargent. Après un changement de commit, relancer `sample-pitch.py` et `dirt-pitch.py` |
| `dirt-pitch.py` | `js/dirt-tuning.js` | Python, numpy, ffmpeg, node, réseau : hauteur des banques Dirt-Samples |
| `vsco-local.py` | `js/vsco.js`, `samples/vsco/` | Python, numpy, ffmpeg, git : orchestre VSCO 2 (CC0) |
| `libre-local.py` | `js/libre.js`, `samples/libre/` | Python, numpy, ffmpeg, git, git-lfs, curl, 7z, réseau : instruments libres hors VSCO (licences dans `samples/libre/LICENSE.txt`) |
| `vcsl-local.py` | `samples/vcsl/` | Python, ffmpeg, réseau : copie locale des sons VCSL que Chrome refuse de charger |
| `live-drums.py` | `samples/live/` (dont `live.json`) | Python, ffmpeg, réseau : batteries enregistrées (kits Hydrogen libres) |
| `sons-depart.py` | `js/depart.js`, `samples/depart/` | Python, numpy, scipy, pyloudnorm, ffmpeg, git, réseau : sons de départ de l'échantillonneur |
| `sons-french-touch.py` | (lu par `sons-depart.py`) | boucles French touch originales ; ne se lance pas seul |

`js/library.js` et `js/dirt.js` ont été tirés des bibliothèques de strudel.cc sans script dans `tools/` : ne pas les
retoucher sans raison ; leur accordage vit à part (`js/sample-tuning.js`, `js/dirt-tuning.js`).

## Mesure et calibrage

| Script | Usage |
|--------|-------|
| `render-band-song.js` | rendu hors temps réel d'une chanson de l'assistant en WAV : `node tools/render-band-song.js <inspiration> <secondes\|auto> <sortie.wav>` |
| `automix-calibrate.js` | valeurs de référence de l'Auto Mix (`SS.automix.CURVES`, `ROLE_LEVEL`) mesurées sur les chansons de l'assistant |
| `bilan-calibrate.js` | étalonnage du bilan d'écoute (`js/bilan.js`), ≈ 4 min par style |

Ces scripts coûtent cher (rendus complets, réseau) : ne les lancer que si le sujet l'exige, et le dire dans la PR.
