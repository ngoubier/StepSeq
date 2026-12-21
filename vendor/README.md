# Code d'autres auteurs, copié tel quel

Ne pas modifier ces fichiers à la main. Ils sont servis avec l'application pour ne dépendre d'aucun autre site.

| Dossier | Quoi | Version et origine | Licence | Utilisé par |
|---------|------|--------------------|---------|-------------|
| `pdfjs/` | pdf.js (Mozilla) : affiche les pages d'un PDF | 3.11.174, paquet npm `pdfjs-dist`, dossier `build/` | Apache 2.0 (`pdfjs/LICENSE`) | `js/scorepanel.js`, chargé seulement à l'ouverture d'un PDF |

Changer de version : `npm pack pdfjs-dist@<version>`, copier `build/pdf.min.js`, `build/pdf.worker.min.js` et `LICENSE`,
puis lancer `node tests/e2e/score-read.js`.
