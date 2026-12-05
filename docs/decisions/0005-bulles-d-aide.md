# 0005 : Pas de texte explicatif à l'écran : des bulles « ? »

- **Statut** : adoptée
- **Date** : 2026-11-21

## Contexte

Les écrans se remplissaient de phrases d'explication qui prenaient la place des réglages.

## Décision

Une explication va dans un petit « ? » qui ouvre une bulle d'aide : `SS.helpTip(texte, libellé)`, un élément
`data-helpify`, ou `SS.setHelp(el, texte)` (`js/help.js`). Les messages d'état (compteurs, « Aucune chanson »)
restent visibles.

## Conséquences

- Aucune nouvelle ligne d'explication à l'écran.
- L'aide longue est dans la page `guide.html` (bouton Aide).

## Sources

PR #167 ; AGENTS.md (« Règles d'interface »).
