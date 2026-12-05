# 0001 : Application statique, sans compilation ni dépendance

- **Statut** : adoptée
- **Date** : dès le départ du projet (rappelée dans AGENTS.md, 2026-11-23)

## Contexte

StepSeq tourne dans le navigateur et doit s'ouvrir aussi bien en ligne (GitHub Pages) que depuis le disque.
Nicolas travaille avec des agents qui doivent pouvoir lire et tester le code sans installer de chaîne d'outils.

## Décision

Pas de compilation, pas de dépendance npm, pas de modules ES : chaque `js/*.js` ajoute son objet à `window.SS`, les
pages le chargent dans l'ordre. La logique s'écrit en fonctions pures, testées sous Node avec `node --test`.

## Conséquences

- L'ordre des `<script>` compte (un fichier après ceux qu'il utilise au chargement), dans `index.html`,
  `render.html` et `telephone.html`.
- Le cache du navigateur se gère à la main : `?v=` = empreinte du contenu (`tools/versions.js`, PR #360).
- Un gros fichier se découpe par objets passés en contexte (modèle `js/bandfilm.js`), pas par `import`.
- Seul Playwright sert aux tests e2e ; il est préinstallé dans l'environnement cloud.

## Sources

AGENTS.md (« Architecture ») ; PR #360 (CI et `?v=`) ; docs/ARCHITECTURE.md.
