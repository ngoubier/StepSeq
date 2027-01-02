# Décisions du projet

Une fiche courte par grande décision : pourquoi elle a été prise, ce qu'elle implique, et ce qu'il ne faut pas
refaire. Avant de proposer quelque chose qui la contredit, la relire : seul Nicolas peut revenir dessus, et une
nouvelle fiche remplace alors l'ancienne (statut « Remplacée par … »).

Format : `NNNN-titre.md` avec Statut, Date, Contexte, Décision, Conséquences, Sources. Une nouvelle fiche reçoit sa
ligne ci-dessous (`tests/architecture.test.js` le vérifie).

| N° | Décision | Statut |
|----|----------|--------|
| [0001](0001-application-statique.md) | Application statique, sans compilation ni dépendance | Adoptée |
| [0002](0002-assistant-ecran-de-reference.md) | L'Assistant « Nouvelle chanson » est l'écran de référence ; Harmonie retirée | Adoptée |
| [0003](0003-claude-par-chrome.md) | Claude pilote StepSeq depuis Chrome, pas de panneau Claude intégré | Adoptée |
| [0004](0004-maquette-avant-le-code.md) | Une maquette HTML validée avant tout changement visible | Adoptée |
| [0005](0005-bulles-d-aide.md) | Pas de texte explicatif à l'écran : des bulles « ? » | Adoptée |
| [0006](0006-sons-libres-et-oeuvres-originales.md) | Sons libres de droits, modèles et mélodies originaux | Adoptée |
| [0007](0007-telephone-page-legere.md) | Téléphone : page légère qui partage les moteurs ; « Carnet » abandonné | Adoptée |
| [0008](0008-lexique-de-l-interface.md) | Lexique de l'interface en français | Adoptée |
| [0009](0009-couleurs-et-tailles-par-variables.md) | Couleurs et tailles du texte par variables CSS | Adoptée |
| [0010](0010-cordes-dans-l-orchestre.md) | Pas de musicien Cordes : des jeux de cordes dans l'étape Orchestre | Adoptée |
| [0011](0011-tests-au-minimum-utile.md) | Tests au minimum utile, tests unitaires sur chaque PR | Adoptée |
| [0012](0012-piste-audio-mise-de-cote.md) | Enregistrer une voix ou une guitare : mis de côté | Mise de côté |
| [0013](0013-sans-reseau.md) | Le téléphone s’ouvre sans réseau, sans jamais préférer sa copie | Adoptée |
