# 0011 : Tests au minimum utile, tests unitaires sur chaque PR

- **Statut** : adoptée
- **Date** : 2026-11-18 (consigne de Nicolas), 2026-12-05 (CI)

## Contexte

Les tests de bout en bout et les rendus audio coûtent du temps et des crédits ; Nicolas veut les garder au minimum.
Sans vérification automatique, une PR pouvait casser un test sans qu'on le voie.

## Décision

- `node --test` (≈ 10 s) avant chaque PR, et relancé par GitHub sur chaque PR et chaque fusion
  (`.github/workflows/tests.yml`).
- Tests e2e (Playwright) et rendus : seulement ceux de la zone touchée, une fois (carte dans `tests/AGENTS.md`).
- Des tests gardent les documents à jour : `versions.test.js`, `architecture.test.js`, `format.test.js`.

## Conséquences

- Pendant le travail : seulement le fichier de test du sujet.
- Pas de nouvelle chaîne de tests lourde sans l'accord de Nicolas.

## Sources

PR #360, #371, #373 ; AGENTS.md (« Tests »).
