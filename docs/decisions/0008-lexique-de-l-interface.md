# 0008 : Lexique de l'interface en français

- **Statut** : adoptée
- **Date** : 2026-11-23

## Contexte

Le même objet portait plusieurs noms à l'écran (Band, Song, Harmonie, Ambient…), souvent hérités du code.

## Décision

Un lexique unique : **Assistant** / **Nouvelle chanson** (jamais « Band » à l'écran), **Grille**, **Scène**
(**passage** seulement dans Musique de film), **Arrangement**, **Chanson** (jamais « Song »), **pistes
génératives** (Jardin, Paysage, Fresque ; « Ambient » reste le nom du style), **Pilote auto** et **Conseils** pour
Auto Mix. Notes en français avec ♯ et ♭ (Do♯4), accords en symboles internationaux (Am, F, C/E).

## Conséquences

- Le code garde ses noms (`SS.band`, `project.song`) ; seul l'écran suit le lexique (glossaire dans
  docs/ARCHITECTURE.md).
- `SS.noteName` (C#4) reste pour les fichiers, les tests et Claude ; `SS.noteNameFr` pour l'écran.

## Sources

PR #219 ; AGENTS.md (« Lexique de l'interface »).
