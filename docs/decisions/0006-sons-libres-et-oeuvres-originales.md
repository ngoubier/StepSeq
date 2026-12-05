# 0006 : Sons libres de droits, modèles et mélodies originaux

- **Statut** : adoptée
- **Date** : 2026-11 (bibliothèques VCSL, VSCO 2, libres ; modèles « dans l'esprit de »)

## Contexte

Le dépôt est public. Les sons, les modèles de chansons et les mélodies qu'il contient doivent pouvoir y être
distribués.

## Décision

- Sons : seulement des bibliothèques libres (CC0, CC BY citées, GPL pour le Juno), avec leur `LICENSE.txt` dans
  `samples/` ; pour les styles acoustiques, proposer d'abord VCSL, VSCO 2 ou le synthé intégré, pas General MIDI.
- Modèles « dans l'esprit de » : titres, mélodies et paroles originaux ; une chanson connue n'est réduite qu'à ses
  données (tempo, forme, accords), jamais sa mélodie (`js/songrefs.js`).
- Les morceaux protégés que Nicolas importe (MIDI, Ableton) restent chez lui, jamais dans le dépôt.

## Conséquences

- Un nouveau son passe par un script de `tools/` qui note sa source et sa licence.
- Les boucles et sons de départ de l'échantillonneur sont des compositions originales (`tools/sons-depart.py`).

## Sources

PR #127, #129, #176, #186, #242, #353 ; AGENTS.md (« Règles d'interface ») ; `samples/*/LICENSE.txt`.
