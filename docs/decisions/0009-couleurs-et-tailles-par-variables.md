# 0009 : Couleurs et tailles du texte par variables CSS

- **Statut** : adoptée
- **Date** : 2026-11-21

## Contexte

Des centaines de couleurs et de tailles écrites en dur rendaient l'interface inégale et difficile à faire évoluer.

## Décision

Une palette de 52 couleurs nommées `--c-*` (`css/palette.css`, partagée avec le téléphone) et cinq tailles de texte
`--fs-xs` à `--fs-xl` (11 à 18 px) ; seuls les titres de 20 px et plus restent en px.

## Conséquences

- Jamais de couleur ni de taille en dur dans un nouveau CSS ; en JavaScript, `var(--c-…)`.
- Le texte n'est pas sélectionnable (`body { user-select: none }`) sauf champs, `.sd-code` et `.selectable`
  (PR #134).

## Sources

PR #190, #134 ; AGENTS.md (« Règles d'interface »).
