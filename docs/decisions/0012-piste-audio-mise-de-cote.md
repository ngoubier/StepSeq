# 0012 : Enregistrer une voix ou une guitare : mis de côté

- **Statut** : mise de côté
- **Date** : 2026-12-05

## Contexte

La revue du projet du 2026-12-05 a relevé le grand manque de StepSeq : pas de piste audio enregistrée (voix,
instrument). Un plan en 7 PR a été proposé (piste Audio, prises par bloc, calibrage de la latence, retouches, effets,
musicien Micro dans l'Assistant, téléphone).

## Décision

Nicolas : « Non, mets ça de côté. » Rien n'est codé.

## Conséquences

- Ne pas relancer ce chantier sans sa demande.
- Ce qui existe déjà reste : l'échantillonneur prend un son au micro du téléphone et les sons importés
  (`js/sampler.js`, « Mes sons »).

## Sources

Mémoire du projet (piste-audio-enregistree, revue-projet-2026-12).
