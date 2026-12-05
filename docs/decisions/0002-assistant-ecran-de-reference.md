# 0002 : L'Assistant « Nouvelle chanson » est l'écran de référence ; Harmonie retirée

- **Statut** : adoptée
- **Date** : 2026-11-18

## Contexte

Deux écrans faisaient de la composition : la fenêtre Harmonie (grilles, mélodie, analyse) et l'Assistant
« Nouvelle chanson ». Les fonctions se doublaient et les réglages ne passaient pas de l'un à l'autre.

## Décision

Nicolas a choisi de garder le meilleur d'Harmonie dans l'Assistant et de retirer Harmonie (PR #111). Toute nouvelle
fonction de composition va dans l'Assistant (`js/band.js` et ses satellites), les opérations pures dans
`js/harmony.js`, `js/melody.js` ou `js/bandsong.js`.

## Conséquences

- Ne pas recréer Harmonie ni une fenêtre de composition parallèle.
- Un seul moteur de mélodie (`SS.melody.section`) ; ses mélodies d'origine sont figées par l'empreinte `SIG` de
  `tests/melody-section.test.js`.
- Une fonction de l'Assistant doit survivre au passage Assistant ↔ Grille (`js/gridsync.js`, `js/bandgridread.js`).

## Sources

PR #110, #111 ; AGENTS.md (« Façon de travailler »).
