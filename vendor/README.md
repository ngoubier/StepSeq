# Code d'autres auteurs, copié tel quel

Ne pas modifier ces fichiers à la main. Ils sont servis avec l'application pour ne dépendre d'aucun autre site.

| Dossier | Quoi | Version et origine | Licence | Utilisé par |
|---------|------|--------------------|---------|-------------|
| `pdfjs/` | pdf.js (Mozilla) : affiche les pages d'un PDF | 3.11.174, paquet npm `pdfjs-dist`, dossier `build/` | Apache 2.0 (`pdfjs/LICENSE`) | `js/scorepanel.js`, chargé seulement à l'ouverture d'un PDF |
| `lamejs/` | LAME en JavaScript : écrit un `.mp3` | 1.2.7, paquet npm `@breezystack/lamejs`, `dist/lamejs.iife.js` | LGPL 3.0 (`../licenses/LGPL-3.0.txt`, note des auteurs : `lamejs/LICENSE`) | `js/mp3.js`, dans un Worker, chargé seulement à l'export d'un `.mp3` |

Changer de version : `npm pack pdfjs-dist@<version>`, copier `build/pdf.min.js`, `build/pdf.worker.min.js` et `LICENSE`,
puis lancer `node tests/e2e/score-read.js`. Pour LAME : `npm pack @breezystack/lamejs@<version>`, copier
`dist/lamejs.iife.js` et `LICENSE`, puis lancer `node --test tests/mp3.test.js` et `node tests/e2e/phone-export.js`.
