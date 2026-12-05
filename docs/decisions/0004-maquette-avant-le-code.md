# 0004 : Une maquette HTML validée avant tout changement visible

- **Statut** : adoptée
- **Date** : 2026-11 (pratique constante, écrite dans AGENTS.md le 2026-11-23)

## Contexte

Nicolas juge une interface en la voyant. Coder d'abord faisait refaire des écrans entiers.

## Décision

Pour toute nouvelle interface ou tout changement visible : une maquette HTML, rangée dans le dossier de maquettes du
projet, puis l'accord de Nicolas, puis le code. Souvent plusieurs variantes (A, B, C) pour qu'il choisisse.

## Conséquences

- Pas de code d'interface sans maquette validée ; un changement sans effet visible (moteur, tests, documentation)
  n'en a pas besoin.
- La PR d'un changement visible montre une capture de l'application (`deviceScaleFactor: 2`).

## Sources

AGENTS.md (« Façon de travailler ») ; mémoire du projet.
