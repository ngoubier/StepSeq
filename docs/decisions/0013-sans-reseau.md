# 0013 : Le téléphone s'ouvre sans réseau, sans jamais préférer sa copie

- **Statut** : adoptée (remplace le « pas de service worker » de la PR #331)
- **Date** : 2027-01-02

## Contexte

Le 2026-12-02, l'appli installable avait été faite sans service worker : une copie locale risquait de montrer une vieille
version, ou d'en mélanger deux (pannes en ligne du 2026-11-25). Nicolas veut pourtant ouvrir StepSeq sans réseau.

## Décision

`sw.js` garde la page du téléphone et les sons, avec quatre règles :

1. une page est toujours demandée au réseau d'abord ; la copie ne sert que s'il ne répond pas (4 s au plus) ;
2. les scripts et feuilles de style gardés portent l'empreinte de leur contenu (`?v=`) ; les sons gardés ont une adresse
   figée (`SS.SOUND_PINS`) ou sont dans `samples/` ;
3. les pages copiées sont remplacées ensemble, une fois tous leurs fichiers arrivés ;
4. `js/version.js?t=…` n'est jamais lu dans la copie : la barre « Nouvelle version » garde son sens.

Seule `telephone.html` met la copie en place ; l'ordinateur n'est jamais servi par elle. En local (http), pas de copie.

## Conséquences

- Une page ajoutée au téléphone entre dans `PAGES` de `sw.js` ; un fichier qu'elle charge sans `?v=`, dans `EXTRA`.
- Un son remplacé dans `samples/` doit changer de nom : l'ancien est gardé sur les téléphones.
- Pour tout arrêter en urgence : publier un `sw.js` qui efface les deux caches (`stepseq-app`, `stepseq-sons`) et se
  désinscrit. « Libérer la place » fait la même chose sur un téléphone.

## Sources

Demande de Nicolas et maquette validée le 2027-01-02 ; `tests/e2e/phone-sans-reseau.js`.
