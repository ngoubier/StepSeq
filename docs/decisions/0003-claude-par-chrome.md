# 0003 : Claude pilote StepSeq depuis Chrome, pas de panneau Claude intégré

- **Statut** : adoptée
- **Date** : 2026-11-19

## Contexte

Nicolas voulait commander StepSeq en langage naturel. Deux voies : l'extension Claude in Chrome (son abonnement, sans
clé d'API) qui exécute du JavaScript dans la page, ou un panneau intégré qui appelle l'API Anthropic avec une clé.

## Décision

L'application expose une boîte à outils en français, `window.StepSeq` (`js/claude-tools.js`), que Claude appelle
depuis Chrome. Après essai, Nicolas : « Ça marche bien comme ça » ; pas de panneau Claude dans l'application.

## Conséquences

- Ne pas proposer de panneau intégré ni de clé d'API dans les Options sans demande de Nicolas.
- Une fonction visible qui change ou arrive met à jour l'outil qui la pilote, dans la même PR, avec sa description
  dans `OUTILS` ; chaque écriture reste une étape Ctrl+Z ; les noms d'outils existants ne changent pas.
- Claude n'entend pas le son : `StepSeq.bilan()` le mesure pour lui (`js/bilan.js`).

## Sources

PR #143, #144, #146, #149, #212, #215 ; AGENTS.md (« Boîte à outils Claude »).
