# 0010 : Pas de musicien Cordes : des jeux de cordes dans l'étape Orchestre

- **Statut** : adoptée
- **Date** : 2026-11-25

## Contexte

Nicolas voulait une section de cordes. Un nouveau type de musicien « Cordes » aurait fait doublon avec l'Orchestre,
qui a déjà un effectif « Cordes ».

## Décision

L'étape Orchestre reçoit des jeux de cordes par scène (13 jeux en 4 familles, `js/orchjeux.js`), comme la section
Cuivres. La Nappe reste pour les pads de synthé. Orchestre (cuivres symphoniques) et section Cuivres (cuivres de
groupe) restent séparés.

## Conséquences

- Ne pas créer de 9e type de musicien pour les cordes.
- Les effectifs existants gardent leur jeu par défaut ; les jeux sont une option.

## Sources

PR #251 ; mémoire du projet (jeux-cordes-orchestre).
