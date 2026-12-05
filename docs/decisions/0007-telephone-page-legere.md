# 0007 : Téléphone : page légère qui partage les moteurs ; « Carnet » abandonné

- **Statut** : adoptée
- **Date** : 2026-11-18 (Carnet abandonné), 2026-11-28 (page `telephone.html`)

## Contexte

L'application de l'ordinateur est trop lourde sur téléphone. Un premier concept, « Carnet » (capter une idée sur le
téléphone, finir sur l'ordinateur), a été abandonné par Nicolas (« Oublions le téléphone »). Plus tard, il a voulu
créer de vraies chansons sur le téléphone.

## Décision

Une page à part, `telephone.html` (`js/phone.js`, `js/phonesong.js`), qui charge les moteurs (sons, audio, plan de
chanson, mix) mais aucune interface de l'ordinateur. Elle écrit une recette courte, transformée en projet ordinaire
par le même moteur que l'Assistant ; la chanson s'ouvre telle quelle dans la Grille.

## Conséquences

- Ne pas relancer « Carnet ».
- Ne pas charger `js/ui.js`, `js/band.js` ni les fenêtres de l'ordinateur dans `telephone.html`.
- L'écoute sur téléphone est pré-calculée (`js/phoneplayer.js`) pour éviter les décrochages.

## Sources

PR #280 et suivantes ; mémoire du projet (mobile-carnet, telephone-minimal) ; AGENTS.md.
