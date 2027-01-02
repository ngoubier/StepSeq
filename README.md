# StepSeq

Séquenceur pas-à-pas (step sequencer) dans le navigateur, pour faire de la musique avec des
boîtes à rythmes et des instruments, et enregistrer ses projets dans des fichiers.

## En un coup d'œil

StepSeq a deux façons de travailler, sur le même projet :

- **l'Assistant « Nouvelle chanson »** (`js/band.js`) : on part d'un style (ou de 🎬 Musique de film, de Clichés, de
  Créer de zéro, d'un style et d'émotions avec ✦ D'après une émotion, d'un thème joué avec ♪ D'après un thème, ou d'une reprise tapée) et on avance étape par étape : groupe, scènes, batterie, accords, basse,
  nappes, arpèges, mélodie, orchestration, effets, mix. C'est l'écran de référence pour créer ;
  la tuile **♪ D'après un thème** (`js/themesongpanel.js`, calcul dans `js/themesong.js`) ouvre une fenêtre où l'on joue un thème
  de 4 ou 8 mesures (clavier d'ordinateur, clavier MIDI ou petit clavier à l'écran, avec décompte et clic) ou où on l'écrit
  à la souris ; StepSeq propose trois tonalités et trois harmonisations (un accord par mesure), puis les scènes Intro, Couplet,
  Refrain, Pont, Outro (le thème dans la scène choisie, ↻ pour d'autres accords ailleurs, ♪ pour une variante du thème sur
  son rythme) ; « Créer cette chanson » règle l'assistant (style, inspiration, tempo, tonalité, scènes, accords) et ajoute un
  musicien Mélodie « Thème » qui joue les notes (outil Claude : `assistantTheme`) ;
- **la Grille** (les pistes du projet, `js/ui.js`) : chaque piste, ses pas et son piano roll, la piste Accords,
  Arp One, la console de mixage avec Auto Mix, la fenêtre Arrangement (scènes et arrangement).

Le sélecteur **✦ Assistant | Grille** passe de l'un à l'autre sans rien perdre (voir « Bascule Assistant | Grille »).
Autour : **Mes chansons** (enregistrement automatique), **Ouvrir un fichier** (projet, MIDI, partition),
**Lire une partition**, **Exporter** (WAV, stems, MIDI), la fenêtre **Système** (santé du son), la jauge **CALCUL**
et la boîte à outils **window.StepSeq** que Claude pilote depuis Chrome.

Pour contribuer (humain ou agent) : lire [`AGENTS.md`](AGENTS.md) avant de toucher au code.

## Lancer l'application

**En ligne : <https://ngoubier.github.io/StepSeq/>** (GitHub Pages)

Ou en local : aucune installation ni compilation : ouvrez `index.html` dans un navigateur récent
(Chrome, Edge, Safari ; Firefox sans l'export audio, les pistes figées ❄ ni le bilan). Une connexion internet est
nécessaire pour charger les sons.

Vous pouvez aussi la servir localement :

```bash
python3 -m http.server 8000
```

puis ouvrir <http://localhost:8000>.

### Sur téléphone (`telephone.html`)

Un téléphone qui ouvre StepSeq arrive sur une page légère, faite pour écouter et créer :

- **Accueil** : un gros bouton **Nouvelle chanson**, **Ouvrir depuis Drive** (une chanson du dossier StepSeq de Google Drive rejoint « Mes chansons » ; un nuage vert ou orange dit si une chanson est à jour sur Drive) et **Mes chansons** (groupées par date, **Récentes** ou **A – Z**, avec la date et la durée de chacune ; la loupe cherche un titre ou une tonalité sans tenir compte des accents ; `js/phonelist.js`, test `node tests/e2e/phone-chansons.js`) ; toucher une chanson la sélectionne (deux fois vite : on la modifie), et la barre
  du bas agit sur elle : **Écouter** (▶ / ■), **Modifier** (✎ : toutes les chansons, celles de l'ordinateur
  comprises, voir « Aller-retour » ; grisé seulement pour une mesure que le téléphone n'a pas, comme 7/8), **Exporter** (⇪ : **Audio** calculé sur le téléphone, **Léger** (.mp3 192 kbit/s, environ 1,4 Mo par minute, choisi au départ) ou **Studio** (.wav 16 bits 44,1 kHz), chacun avec sa taille, et la **Finition** du son, qu'on peut changer là, **MIDI** .mid, ou **Fichier StepSeq** pour l'ordinateur ; le dernier format est retenu ; un audio calculé s'ouvre dans **Audio prêt** : l'écouter, **Envoyer…** par le partage du téléphone ou **Garder sur le téléphone** (`js/phoneexport.js`, `js/mp3.js`, test `node tests/e2e/phone-export.js`) ; **Où : Téléphone | ☁ Drive** : partage du téléphone, sinon téléchargement, ou envoi dans le dossier StepSeq de Google Drive, avec le fichier StepSeq, connexion à Google au premier envoi), **Plus** (⋯) : **Renommer** (la chanson garde sa place dans la liste), **Versions** (voir plus bas) et **Supprimer** (tout de
  suite, de ce téléphone seulement, avec ses versions ; une bulle « Annuler » la ramène pendant 6 secondes). Pendant la
  création ou la retouche d'une chanson, **↶** (Annuler) est en haut de chaque écran, et **↷** (Rétablir) n'apparaît
  qu'après un ↶ : tout ce qui change la chanson s'annule (pas, Effacer, prise ●, motif, copie, tempo, scènes, musiciens,
  accords, mixeur ; pas l'écoute ni M et S), une bulle dit ce qui a été annulé ; doigt tenu sur ↶ : l'**Historique**
  (100 étapes, les pas posés à la suite sur une ligne), toucher une ligne y revient. L'historique repart à zéro à chaque
  chanson ouverte (`js/phonehist.js`). L'écoute est toujours calculée à l'avance : elle ne décroche pas.
  Sur téléphone elle est calculée à 24 kHz (moitié moins de calcul) et jouée par un lecteur léger (`js/phoneplayer.js`) :
  le moteur complet ne tourne que pour les pads, et se met en veille ensuite ; un morceau en retard est attendu, pas sauté.
- **Enregistrement automatique** (`js/phonesave.js`, test `node tests/e2e/phone-brouillon.js`) : dès le premier choix après le style, la chanson est dans « Mes chansons » et chaque geste est gardé (« ✓ Enregistré » en haut ; seulement ✓ quand la place manque). Quittée avant **Terminé**, elle porte « À finir · Song » (l'étape atteinte) et **Reprendre** la rouvre là, même après un rechargement. Une chanson modifiée puis quittée propose **Annuler** quelques secondes. Accueil › **Plus** : **Ouvrir dans le Looper** (chaque scène devient une boucle A à D, une couche par musicien ; au-delà de 4 scènes on choisit ; la chanson d'origine reste intacte, la boucle est rangée à part « Titre · Looper »), **Jouer en Session jam** (style, tempo, tonalité, sons et accords par partie ; le groupe joue à sa façon), **Renommer**, **Versions** (les états d'avant, à écouter et à reprendre ; un instantané avant chaque séance de modification, puis toutes les 10 minutes) et **Supprimer**. Chanson modifiée dans un autre onglet : elle est gardée à part, « Titre (2) ».
- **Aller-retour avec l'ordinateur** (`js/phonepc.js`, `js/phonepcui.js`, tests `tests/phonepc.test.js` et `node tests/e2e/phone-ordi.js`) : une chanson faite ou retouchée sur l'ordinateur s'ouvre avec **Modifier**, et le téléphone ne refait que ce qu'on y touche ; notes, sons, mixage, effets et automations du reste sont gardés tels quels. Une **icône d'écran bleue** marque ce qui vient de l'ordinateur : la chanson, un son, une case de l'onglet **Scènes** (avec le dessin de ses notes). Sur l'écran d'un musicien, **De l'ordinateur** est en tête des motifs et y reste quand on en choisit un autre. Un musicien que le téléphone ne connaît pas (Voix, Cordes, Percussions…) joue sa partie ou ne joue pas. Changer la tonalité ou le mode change aussi ces parties ; changer un accord ne les modifie pas.
- **Réglages du son** : sur l'écran d'un musicien (sauf Batterie et Sampler), **Réglages** à côté du nom du son ouvre cinq onglets pendant que la scène tourne : **Onde** (dent de scie, carré, triangle, sinus, supersaw, pulse, sub, désaccord ; sons de synthé seulement), **Filtre** (passe-bas, haut ou bande, cut off et résonance au doigt, mouvement, saturation), **Enveloppe** (attaque, decay, sustain, release, glide), **LFO** (filtre, hauteur ou volume) et **Effets** (écho, réverbe, chorus). Ils valent pour ce musicien dans toute la chanson et pour ce son ; « Écouter l'origine » et « ↶ Son d'origine ». Sur l'ordinateur, on les retrouve dans la Grille (`js/phonesd.js`, `js/phonesdui.js`, test `node tests/e2e/phone-reglages.js`).
- **Onglets** (`js/phonetabs.js`, test `node tests/e2e/phone-onglets.js`) : une fois le style choisi, cinq onglets en bas, **Tempo**, **Pistes**, **Song** (les scènes dans l'ordre), **Scènes** (qui joue quoi dans chacune), **Mixeur**, à toucher dans n'importe quel ordre ; un point montre celui à voir ensuite. Au-dessus, **▶** et la chanson en blocs de couleur : toucher un bloc écoute à partir de cette scène, et l'écoute continue d'un onglet à l'autre (un changement de tempo, de pistes ou de scènes la relance là où elle en est). En haut, le nom de la chanson ; ‹ ramène à Mes chansons, tout est enregistré. **Terminé** est au Mixeur d'une chanson à finir. **Modifier** ouvre Scènes. Les onglets laissent la place sur l'écran d'une piste (Motifs, Pas, Jouer) et sur Accords.
- **Nouvelle chanson** : d'abord le **Style** (Pop rock, Dance, Latino, Ambient, Rock, Ballade piano, Soul & Jazz, Funk & Disco, Reggae, Synthwave, Reggaeton, Techno mélodique, Drum & bass, Hip-hop lo-fi, Orchestre : tempo et tonalité de départ, sons, motifs et parties du modèle, d'après les modèles « Créer de zéro », EDM « levels », salsa « Calle » et Ambient « Music for Airports » de l'assistant ; ou **Chanson vide** : aucun musicien, une scène, et « Terminé » dès l'onglet Pistes, sans piste), ou **♪ Reprendre un MP3** (en bas de l'écran Style ; MP3, WAV, M4A ou vidéo : `js/phonereprise.js` passe l'analyse de `js/audiochords.js` en recette ; feuille d'écoute, « Qui la joue ? » pour le style, puis l'onglet Song rempli : tempo, tonalité, scènes et répétitions, accords par scène en chiffres romains ; accords douteux soulignés en pointillé, autres lectures en touchant la case ; « ♪ Original | Musiciens » sur l'écran Accords : le passage du morceau en boucle, rangé dans Mes sons ; test `node tests/e2e/phone-reprise.js`), ou **♫ Importer un MIDI** (choisir un fichier `.mid` crée aussitôt la chanson, avec ses notes et un musicien par piste ; elle arrive dans Mes chansons et se change avec Modifier ; une mesure que le téléphone ne joue pas, comme 7/8, est posée en 4/4 sans déplacer les notes ; `js/phonemidi.js`, test `node tests/e2e/phone-midifile.js`), puis **Tempo et tonalité** (− / ＋, curseur, « Taper » ; **Mesure** 4/4, 3/4, 5/4 (trois temps puis deux ; l'écran Pas a alors trois pages par mesure : temps 1-2, 3-4 et 5), 6/8 ou 12/8 : motifs de la mesure, Pas en 12 ou 24 pas par mesure par pages de 6, parties écrites effacées après confirmation si on en change ; **Tonalité** (`js/phonekey.js`, test `node tests/e2e/phone-tonalite.js`) : toucher une des 12 notes transpose toute la chanson, notes écrites dans Pas et Jouer comprises, « +2 » compte les demi-tons depuis le départ ; Majeur | Mineur | Dorien | Mixolydien adapte les accords, même choisis, et les notes écrites, sans rien perdre au retour ; dessous, les accords du Couplet et du Refrain, l'accord typique du mode en ambre),
  **Pistes** (une liste où l'on ajoute et retire : Batterie, Basse, Clavier, Nappe, Cuivres, Guitariste, Soliste, Arpège, Sampler, chacun avec son son ; « ＋ Ajouter une piste » permet une deuxième Basse, un deuxième Clavier, une deuxième Nappe, un deuxième Cuivres, un deuxième Guitariste, un deuxième Soliste ou un deuxième Arpège, une seule Batterie, un seul Sampler, 6 musiciens au plus ; le second joue comme un musicien ajouté de l'assistant, avec sa propre partie, le ★ de la scène au départ ; toucher le son d'un musicien ouvre la feuille **Son de …** : un champ **Chercher**, des catégories en pastilles qui défilent (la Basse est rangée par couleur de son : Moog, SH-101, Acides 303, Sombres, Arpèges… ; les autres par familles, par exemple Pianos, Électriques, Orgues, Clavecins, Mallets, Harpes pour le Clavier ; Enregistrées, Boîtes à rythmes, Électro pour la Batterie ; Cordes d'orchestre VSCO 2, Chœurs, Synthé, ★ Célèbres pour la Nappe ; Électriques, Contrebasse, Synthé, Dirt-Samples pour la Basse ; Acoustiques, Électriques, Cordes pincées pour le Guitariste ; Sections et Solistes pour les Cuivres), ▶ pour écouter chaque son dans la tonalité et au tempo de la chanson sans la calculer, une pastille « enregistré » (VCSL, VSCO 2, FreePats, batteries enregistrées), « synthé » ou « GM » ; toucher un nom choisit le son. Des filtres (**★ Mes favoris**, posés avec ☆ ; **Du style** ; Morceaux célèbres ; Vrais instruments ; Synthé ; General MIDI) réduisent la liste. **Pendant l'écoute** (scène en boucle, chanson, ou dans Mes chansons avec **♪ Sons**, import MIDI compris) la feuille reste ouverte et **la musique continue** : la piste que l'on règle **joue seule**, en direct, chaque son s'entend tout de suite, et le groupe revient à la fermeture (de même avec ses **Réglages** ouverts), on passe d'un musicien à l'autre, « ↶ Revenir » rend le son d'avant ; sur l'écran d'un musicien, **‹ son ›** au-dessus de la scène en boucle. Une trentaine à une cinquantaine de sons par musicien (`js/phonesounds.js`), tous déjà sur l'ordinateur, sans le Juno-106 (trop lourd pour un téléphone) ; leurs niveaux sont mesurés pour le mix automatique. Le son est rangé par son nom dans la chanson ; toucher un musicien le sélectionne et la barre du bas montre **Renommer** (un nom à lui, « Orgue Hammond », repris dans Scènes, les écrans Motifs, Pas et Jouer, le Mixeur et le nom de sa piste sur l'ordinateur) et **Retirer**, qui demande confirmation si le musicien a des retouches. La Nappe, cordes ou pad, a les motifs de nappe de l'assistant, sans Pas ni Jouer ; sous ses motifs, un interrupteur **Flanger** par scène (Léger, Moyen, Fort ; « ∿ » dans Scènes), joué sur une seconde piste « Nappe · Flanger » dans ces scènes (`r.flanger`, `applyFlanger`). Les **Cuivres** jouent, selon leur son, en **section** (une des 10 formations de l'assistant, celle du style d'abord : Rock à cuivres, Disco-funk, Salsa ; ses 13 jeux et les motifs du fichier, le ★ de la scène au départ, une piste par musicien sur l'ordinateur) ou en **soliste** (Trompette, Sax alto, Sax ténor, Sax baryton, Cor, Trombone, Trombone basse ou Tuba solo : une mélodie originale du moteur de l'assistant, jeux Solo, Thème, Réponse, Riff, Tenues longues, Montée ; le modèle joue le thème au refrain et à la fin, un solo au pont ; **Pas** et **Jouer** comme la Basse : une note à la fois au clavier de pads, dans l'octave de l'instrument, même dans une scène où le modèle se tait). La section n'a que ses motifs. Le **Guitariste** joue selon sa guitare : **Guitare folk** ou **classique** (celle du style d'abord : folk en Pop rock, classique en Latino), des arpèges et des accords grattés, comme le **Strumstick** et le **Banjo** (cordes pincées ; la **Harpe**, le **Đàn tranh**, le **Psaltérion**, le **Sitar** et le **Koto** en arpèges seulement) ; **Électrique** claire, jazz, étouffée, saturée ou distorsion (claire d’abord en Dance ; folk, classique, claire et jazz sont des guitares **enregistrées**, aussi dans le Looper ; une chanson déjà faite prend la nouvelle guitare quand on la modifie), des accords grattés ou étouffés, des riffs et des solos (une mélodie originale du moteur, sur une seconde piste du même musicien : Solo, Thème, Réponse, Tenues longues). Ses motifs sont ceux du Guitariste de l'assistant en 4/4, le jeu sous chaque nom ; le modèle arpège la folk à l'intro et la gratte au refrain, et donne à l'électrique les étouffés au couplet, un riff au refrain, le solo au pont et le thème à la fin. **Pas** et **Jouer** au clavier de pads comme le Clavier, autour du Do3 : une note pour une ligne ou un solo, jusqu'à 6 pour un accord ; ces notes jouent sur la guitare, même là où le motif était un solo. Les électriques **bendent** : dans Pas, une ligne Bend pour les notes du pas choisi (½ ton à 3 tons ; Monte et tient, Monte et revient, Vibrato) ; dans Jouer, le doigt qui monte sur le pad tenu pousse la corde, et avec ● le bend est posé avec la note ; le solo du moteur prend des bends tout seul (une note longue sur deux poussée depuis le ton du dessous, vibrato en fin de phrase), interrupteur « Bends dans les solos » sous les motifs, allumé d'office pour la saturée et la distorsion. Le moteur audio joue `ev.bend` (js/audio.js, `bendVoice`). Le **Soliste** joue une mélodie originale du moteur de l'assistant (jeux Solo, Thème, Réponse, Riff, Tenues longues, Montée ; le modèle tient des notes à l'intro et à la fin, joue le thème au refrain et un solo au pont) avec un bois (flûte, piccolo, hautbois, clarinette, basson VSCO 2, flûtes à bec et ocarinas VCSL…), un sax (alto, ténor, baryton), un violon, un harmonica ou un lead de synthé (★ Axel F, Lucky Man, Popcorn…) ; celui du style d'abord (harmonica en Pop rock, lead synthwave en Dance, flûte en Latino), dans le registre de l'instrument (piccolo une octave plus haut, basson, ténor, baryton et violoncelle une octave plus bas) ; **Pas** et **Jouer** une note à la fois, comme le soliste des Cuivres). L'**Arpège** (`js/phonearp.js`, `js/phonearpui.js`, tests `tests/phonearp.test.js` et `node tests/e2e/phone-arpege.js`) joue les motifs de l'arpégiateur Arp One sur les accords de chaque scène : quatre ★ par type de scène, puis tous ceux de la mesure, rangés par famille, chacun avec le dessin de ses notes ; **Vitesse** (1/8, 1/16, Triolet, 1/32 ; sans Triolet en 6/8 et 12/8) et **Octaves** (1 à 3) par scène, sinon selon l'énergie (`recipe.arp`) ; **Pas** et **Jouer** comme le Clavier, 4 notes au plus. Le **Sampler** est le musicien Sampler de l'assistant (`js/samplerband.js`) : une boucle choisie dans sa feuille « Son du Sampler » (« ★ Style » : les boucles conseillées du style, Piano house en Dance, Grattage folk en Pop rock, Bossa en Latino ; « Mes sons » : les sons importés sur l'ordinateur ou pris au **micro** ; puis toute la bibliothèque), calée au tempo et transposée dans la tonalité de la chanson (« Transposée −3 : La mineur », bouton **Garder l'original**) ; ses motifs sont les jeux de l'assistant (Entière, Filtrée, Le filtre s'ouvre, Le filtre se ferme, Hachée, Bégaie en fin ; ★ d'après la scène : filtrée à l'intro, entière au couplet et au refrain, qui se ferme à la fin) ; **Boucle | Tranches | Instrument** : la boucle entière, découpée en 16 parts égales (toujours 16 pads), ou jouée en notes ; en **Instrument**, le son (une boucle, un son de Mes sons, coups compris, ou une prise au micro) est joué à la hauteur de chaque touche du clavier de pads de **Pas** et **Jouer** et du clavier MIDI, comme le Clavier (accords permis, Pédale), avec **Note du son** (‹ Do4 ›, devinée d'après la fiche du son : `mus.sampler.root`) et **Jeu** Tenu ou En entier (`mus.sampler.jeu`) ; sans notes écrites, il se tait ; au clavier MIDI, en Tranches, les touches Do2 et suivantes jouent les 16 pads ; en Tranches, **✂ Au doigt** ouvre une feuille où la boucle tourne et chaque toucher du gros bouton pose une tranche (recalée sur l'attaque proche, 16 au plus, ↶ Dernière) ; « Garder » : les pads de Jouer et du Pas suivent ces tranches (`mus.sampler.cut`). Pour un son de Mes sons, **✂ Rogner** (sous Boucle | Tranches | Instrument, et ✂ à côté de la forme d'onde d'une prise au micro) ouvre une feuille où deux poignées [ ] gardent un morceau du son (loupe ×8 pendant qu'on glisse, ‹ › de 10 ms, **Aimant** Non, Attaques ou Temps : le début sur un coup, la durée sur des temps de la chanson ; **Enlever les blancs** ; ▶ et 🔁 du seul morceau gardé) ; « Garder » range un nouveau son « … (rogné) » dans Mes sons, que le Sampler joue (l'original reste ; une prise au micro pas encore gardée est remplacée par sa version rognée ; `SS.sampler.trimSound`). Mes sons ▸ **Importer un son, une vidéo ou un kit** : un son devient la boucle du Sampler, un .zip de sons courts un kit (rangé par type, un son par pad, en Tranches, pads nommés) ; d'une **vidéo** (par exemple un enregistrement d'écran d'Android, son « Sons multimédias », pour sampler une vidéo YouTube), seul le son est gardé (WAV, 5 minutes au plus) et la feuille ✂ Rogner s'ouvre aussitôt pour choisir le passage. Dans **Jouer**, en Boucle, 8 **pads d'effets** (Bégaie 1/16, Bégaie 1/8, À l'envers, Scratch, Coupure, Filtre, Arrêt, Silence) changent la boucle tant que le doigt reste posé : la scène calculée tourne sans le Sampler et sa boucle est jouée en direct par-dessus, au pas près de l'écoute ; en Tranches, un pad par tranche. **Pas** : on choisit un pad, puis les pas. Ce qui est écrit remplace le jeu de la scène (effets 0–7 ou tranches 36…, `edits[scène].sampler.abs`). **Micro** (dans « Mes sons ») : Libre, ou 1, 2, 4 mesures au tempo après une mesure de clic, coupées juste ; avant de le garder, ▶ réécoute la prise avec sa forme d'onde et un curseur (🔁 : en boucle, allumé d'office en mesures) ; « Garder » range le son dans Mes sons (sous chaque prise : ses mesures et son tempo, ou sa durée) (ce navigateur seulement : la chanson ne garde que son nom, « Son absent » ailleurs, sauf avec **Joindre mes sons** dans Exporter ▸ Fichier StepSeq), **Song** (les scènes, Intro, Couplet, Refrain, Pont, Fin, dans
  l'ordre voulu, avec leurs accords dans la tonalité ; **Transitions** entre deux scènes : **Aucune**, **Discrètes**, **Normales** ou **Spectaculaires** règle toute la chanson, et la pastille entre deux scènes (« ＋ » quand il n'y en a pas) ouvre ce passage : **▶** le joue en boucle (4 mesures avant, 2 après) pendant qu'on essaie **Douce**, **Montée**, **Montée + coupure**, **Coupure** ou **Explosion** ; une scène répétée ne joue sa transition qu'à la dernière fois, une scène glissée garde la sienne, et la chanson enregistrée porte des copies de scènes (« Couplet (montée) ») et des pistes **Effets** et **Impact** (`recipe.trans`, `js/phonetrans.js`, `js/phonetransui.js`, tests `tests/phonetrans.test.js` et `node tests/e2e/phone-transitions.js`) ; toucher une scène la sélectionne et la barre du bas montre ses actions : **Répéter** − ×2 ＋, de 1 à 8 fois de suite, le « ×n » de son bloc sur l'ordinateur ; **Mesures** − 8 ＋, de 1 à 16 mesures, pour toutes les scènes du même type ; **Accords**, de 1 à 8 cases au-dessus d'une règle de mesures, chacune d'une longueur de ½, 1, 2 ou 4 mesures (deux demi-mesures partagent une mesure ; la grille se répète sur la scène), à remplir depuis la palette de la tonalité et quelques emprunts, ou depuis les grilles toutes prêtes de l'assistant, la scène tournant en boucle pendant qu'on cherche ; **Tonalité**, pour faire monter un refrain : **½ ton** ou **1 ton plus haut**, **Relatif**, **En mineur** (ou **En majeur**), **Autre…** (douze notes, quatre modes), cette fois, jusqu'à la fin ou à chaque Refrain ; **▶** joue la fin de la scène d'avant puis celle-ci en boucle pendant qu'on essaie, et **Préparer l'arrivée** pose au dernier temps de la scène d'avant l'accord qui mène à la nouvelle tonalité (La7 avant Ré) ; une pastille violette dit la tonalité de la scène dans la liste, ses accords sont les vrais, et la chanson enregistrée porte des copies de scènes (« Refrain (Ré majeur) ») ; Pas et Jouer restent dans la tonalité de la chanson (`recipe.keys`, `js/phonemod.js`, `js/phonemodui.js`, tests `tests/phonemod.test.js` et `node tests/e2e/phone-tonalite-scene.js`) ; **Paroles**, un vers par ligne, avec le compte de ses syllabes (e muets parlés ou chantés), une lettre par rime et des mots qui riment au-dessus du clavier ; **Chanté par** le Soliste ou une autre piste qui joue une note à la fois ; **♪ Créer la mélodie**, une mélodie originale du moteur de l'assistant, une note par syllabe (**🎲 Une autre mélodie** ensuite) ; à l'écoute les mots s'allument ; « 10/7 » dit 10 syllabes pour 7 notes et **Caler** ajuste la phrase ; les vers suivent la chanson sur l'ordinateur (bouton Paroles de la Grille) et en reviennent (`recipe.lyrics`, `js/phonelyrics.js`, `js/phonelyricsui.js`, tests `tests/phonelyrics.test.js` et `node tests/e2e/phone-paroles.js`) ; **Dupliquer**, qui crée juste après une nouvelle scène indépendante (« Couplet 2 », d'une autre couleur, avec une copie des accords, mesures et parties, puis modifiable sans toucher l'original ; « ＋ Couplet 2 » la rejoue) ; **Renommer** (le nom change partout où la scène revient ; quelques idées en un toucher) ; **Supprimer** ; on change l'ordre en faisant glisser une scène par ⋮⋮ ou en restant appuyé dessus), **Scènes** (un tableau avec une ligne par scène, dans l’ordre de la chanson, et une colonne par piste ; chaque case montre le **dessin des notes**, « — » quand la piste se tait ; toucher le nom d’une scène la choisit et la barre du bas montre ▶, qui la joue en boucle, et son **énergie**, **Calme | Normal | Énergique** : les pistes prennent les parties du style pour ce niveau, avec la force du jeu, sauf les motifs choisis ou retouchés ; de petites barres sous chaque nom la rappellent ; `js/phonetable.js`, test `node tests/e2e/phone-tableau.js` ; rempli avec la
  partie du modèle ; toucher une case ouvre la partie du musicien dans cette scène : une ligne **Modèle** (celle du
  modèle) | **🎲 Varier** (un autre motif du style tiré au hasard, jamais le même, deux fois sur trois parmi les ★ ; une
  partie retouchée demande d'abord) | **Ne joue pas** (le ↶ du haut revient au motif d'avant Varier, retouche comprise), puis
  les motifs ★ conseillés pour la scène et tous les motifs de l'assistant ; choisir un motif fait entendre la scène en
  boucle. La **Batterie** a en plus une ligne **Break** : le break de fin de la scène, choisi dans une feuille (Auto,
  comme le modèle ; Aucun ; Roulement ; Kick qui accélère ; Coupure ; Charleston ouvert ; Clap × 4 avec un kit qui a
  un clap), joué sur la dernière mesure de la scène (`r.breaks`, réglages `fill`/`fillType` du moteur), **Crash** (une
  cymbale au début de la scène, avec un kit qui en a une) et ▶ qui fait entendre la scène puis la suivante, une fois ;
  le break choisi s'affiche « ↯ » sous la case de la batterie ; dans la barre de lecture en boucle (Motifs, Pas et Jouer), **M** coupe ce musicien et **S** n'entend que lui, pour l'écoute seulement), **Mixeur** (une tranche par musicien, par-dessus le mix automatique : panoramique, fader de coupé à +6 dB avec son vumètre, M au-dessus de S en 44 px, test `node tests/e2e/phone-doigt.js` ; double toucher pour revenir à 0, « Mix auto » remet tout à zéro ; les réglages sont rangés dans la chanson et deviennent le volume et le panoramique des pistes sur l'ordinateur ; **✦ Finir le son** écoute un extrait de la chanson, la scène la plus forte et celle d'avant, puis propose trois finitions à comparer avec **Avant** sans couper la musique : **Doux**, **Équilibré** (le volume habituel du style, −14 LUFS au moins) et **Puissant**, à 2,5 LU de part et d'autre ; la finition reste avec la chanson, son volume est recalé à l'export si la chanson a changé ; `js/phonefinish.js`, `js/phonefinishui.js`, test `node tests/e2e/phone-finition.js`), puis **Terminé** (▶ à côté écoute la chanson).
- La partie d'un musicien a trois onglets (sauf la Nappe et la section de Cuivres : les motifs seulement) : **Motifs** (ci-dessus), **Pas** (la partie en mesures de 16 pas, qui se répète sur
  la scène ; **Longueur** choisit 1 mesure ou plus parmi celles qui tombent juste dans la scène — 8 mesures : 1, 2, 4
  ou 8 —, rallonger recopie, raccourcir garde les mesures en trop ; les pages de la piste sont à côté, « Temps 1 – 2 » et
  « Temps 3 – 4 », ou une case par mesure quand il y en a plusieurs ; la longueur de la scène s'affiche à droite du titre, suivie de **⧉** qui copie la partie du musicien (motif, « Ne joue pas » ou partie retouchée avec sa longueur, Flanger de la Nappe ; le modèle arrive sous son nom de motif) vers une ou plusieurs autres scènes, chacune montrant ce qu'elle joue avant ; avec une seule scène on y arrive pour retoucher la copie, indépendante de l'original, et un bandeau propose **Annuler** ; elle part du motif choisi : batterie par instrument, basse par note de l'accord en
  cours — fondamentale, tierce, quinte… —, clavier Accord / Basse ; le pas joué s'éclaire, la boucle reprend avec la
  retouche ; **Effacer**, **Revenir au motif**) et **Jouer** (de grands pads qui sonnent au doigt sur l'accord en cours ;
  **●** fait tourner la scène et pose ce que l'on joue sur le pas le plus proche). La **Batterie** a 16 pads en 4 × 4, comme
  un Circuit ou une MPC (grosse caisse, caisse claire, clap, rim en bas ; charleston, toms, crash, ride, cloche, tambourin,
  shaker, percussions) : une pièce absente du kit est en pointillé, sonne quand même et entre dans le kit quand ● la pose
  (`mus.drums.add` ; elle ne joue que là où elle est écrite). **Force** : au doigt, le haut du pad frappe fort et le bas
  doucement (accent, normal ou ghost note avec ●), ou fixe (Fort, Moyen, Doux). **Répéter** (1/4, 1/8, 1/16, 1/32,
  triolets) : un pad tenu se répète au tempo, pour un roulement qui monte quand on glisse le doigt vers le haut. Les pads
  s'éclairent quand la boucle les joue ; tenir **Effacer** et toucher un pad n'efface que lui ; **Sons**, puis un pad :
  la même pièce prise dans un autre kit, pour ce pad seul (`mus.drums.padKit`, « sd@RolandTR909 » pour le moteur). Une partie retouchée est marquée ✎ dans
  le tableau ; la batterie retouchée voyage avec la chanson.
- **Tout tient dans l'écran** (`js/phoneset.js`, test `node tests/e2e/phone-pas-jouer.js`) : dans Pas, le nom de chaque pièce est au-dessus de
  ses cases, qui prennent toute la largeur ; dans Jouer, les réglages (Longueur, Force, Répéter, Sons, Tenue, Pencher, MIDI) sont des
  **tuiles** sur une ligne, qui montrent leur valeur et ouvrent leurs choix au toucher, et les pads et ● restent visibles même en
  360 × 640. **Téléphone couché** : les onglets, ▶, M et S passent dans la barre du haut, Pas montre la mesure entière, Jouer met
  les réglages et ● à gauche, les pads à droite ; le son se change dans Motifs.
- **Décompte et Clic** (Jouer) : ● lance d'abord une mesure de décompte (« 1, 2, 3, 4 » ; 3 tics en 3/4, 5 en 5/4, 6 croches en 6/8,
  12 en 12/8, le temps plus marqué), le chiffre en grand sur les pads et dans ●, puis la scène repart de son début et la
  prise commence ; un coup joué juste avant le 1 est posé sur le 1, ● pendant le décompte l'annule. Le bouton métronome à
  côté de ● allume le **Clic** pendant que la scène tourne dans Jouer (retenu sur le téléphone, jamais dans la chanson ni
  l'export). Le décompte n'ajoute aucune étape à Annuler. Tics joués dans le contexte du lecteur (`js/phoneclick.js`,
  `clock()` et `lead` de js/phoneplayer.js).
- **Rattraper** (Jouer, tous les musiciens) : sans avoir touché ●, pendant que la scène tourne, ce que l'on joue est
  retenu (25 s au plus) ; le bouton s'allume, et un toucher pose le dernier tour joué (une longueur de piste avant la
  dernière note), comme une prise ●, avec une bulle « Annuler » (une étape ↶).
- **Basse et Clavier : clavier de pads** (à la façon du Novation Circuit Tracks). Dans **Pas**, on choisit un pas en haut
  puis on touche une note sur deux rangées de 8 pads : deux octaves de la gamme de la chanson, la tonique en violet,
  l'octave affichée (Do2) avec ‹ › pour monter ou descendre. La Basse joue une note par pas et passe au pas suivant ; le
  Clavier empile jusqu'à 6 notes sur un pas (toucher à nouveau retire la note). Sous les pas : **Durée** (1 à 16 pas),
  **Force** (Douce, Normale, Forte) et ⌫ efface le pas. Pendant l'écoute, les pages 1–8 / 9–16 suivent la lecture ;
  toucher une page arrête le suivi, « ● Suivre » le reprend. Les notes tapées restent celles écrites (elles ne suivent
  pas les accords) et se répètent à chaque mesure de la scène. **Jouer** a le même clavier, joué en direct : la note part
  au toucher et tient tant que le doigt reste posé (plusieurs doigts à la fois) ; avec **●** elle se pose sur le pas
  entendu, avec la durée tenue. Au-dessus des pads, **Tenue** règle ce que fait la note quand on lève le doigt
  (Sèche, Normale, Longue, Très longue : le relâchement du son du musicien, rangé dans la chanson et entendu aussi à la
  lecture) ; à côté de l'octave, **Pédale** laisse tout sonner tant que le pouce reste dessus (un toucher rapide l'accroche ▼,
  un autre la lâche). À côté de l'accord, **Pencher** (téléphone avec capteur, page https ; l'iPhone demande la
  permission au premier toucher) fait bouger le son quand on penche le téléphone, à partir de la position du moment :
  **Filtre** (penché au loin, le son s'ouvre ; vers soi, il se ferme) ou **Vibrato** (penché à gauche ou à droite, la
  note tenue ondule), un effet par musicien rangé dans la chanson (`mus[id].tilt`, js/phonetilt.js ; moteur :
  `liveTone`, `liveVibrato`). Le geste agit aussi sur la scène en boucle (ce que le musicien y joue, notes du Pas comprises : le reste du groupe et le musicien sont alors calculés à part, `layers` de js/phoneplayer.js). Il s'entend mais ne s'enregistre pas ; Pencher s'éteint quand on quitte Jouer.
  **Clavier MIDI** (Chrome sur Android, clavier USB « class compliant » comme le MiniFreak ; js/midiin.js) : bouton
  **MIDI** à côté de Pencher (absent sans Web MIDI, sur iPhone), qui demande l'accord de Chrome au premier toucher puis
  affiche le nom du clavier (en pointillé quand il est débranché ; son toucher ouvre une feuille d'état, avec le délai
  mesuré du son et des touches). Les touches
  jouent le musicien ouvert dans Jouer comme les doigts, avec leur force, et s'enregistrent avec ● ; dans Pas, elles
  posent la note sur le pas choisi. Pédale de sustain (CC 64) = Pédale, pitch = bend (±1 ton ; guitare électrique :
  jusqu'à 3 tons, enregistré), mod = vibrato (entendus seulement). Batterie : carte General MIDI, la touche écrite sur
  chaque pad. Allumé ou éteint d'une fois sur l'autre sur le téléphone (`ss.phone.midi`).
- La chanson est construite par le moteur de l'assistant (plan « Créer de zéro ») et rangée dans « Mes chansons » comme
  toute autre chanson. Les chansons restent dans le navigateur de chaque appareil : pour la finir sur l'ordinateur, il faut
  l'y envoyer en fichier : ⇪ ouvre le partage du téléphone (mail, Drive, Bluetooth…) avec le fichier `.stepseq.json`
  (sans partage, il est téléchargé), que l'ordinateur ouvre par **Ouvrir un fichier…**.
- **Version complète** (en haut) ouvre l'application entière pour la session ; `index.html?full=1` aussi.
- **Appli installable** : « Ajouter à l'écran d'accueil » (menu du navigateur ; sur iPhone, Partager ▸ Sur l'écran
  d'accueil) pose l'icône StepSeq, qui ouvre la page téléphone en plein écran, sans la barre du navigateur
  (`manifest.webmanifest`, icônes `icons/icon-*.png`). Pendant l'écoute, l'écran reste allumé (`js/phonewake.js`, Screen Wake Lock).
- **Ouvrir sans réseau** (`sw.js`, `js/phoneoffline.js`, `js/phoneofflineui.js`, décision
  [0013](docs/decisions/0013-sans-reseau.md), test `node tests/e2e/phone-sans-reseau.js`) : la page téléphone se garde
  toute seule dans le navigateur, avec les sons des chansons ; « ✓ Prêt sans réseau », en bas de l'accueil, ouvre la
  feuille : ce qui est gardé, **Les 15 styles** à télécharger (≈ 53 Mo, pour créer partout), **Libérer la place** (jamais
  les chansons). Avec du réseau, c'est toujours la version en ligne qui s'ouvre ; sans réseau, une pastille le dit, et
  Drive, les chansons, les styles et les sons jamais entendus sont grisés (« avec réseau »). En données mobiles ou en
  économie de données, rien ne se télécharge sans le demander. L'ordinateur n'est pas concerné.
- **Numéro de version** : en petit en bas de l'accueil du téléphone et en bas du menu principal de l'ordinateur
  (« Version 1.4.2 · 19/12/2026 »). Version sémantique augmentée à chaque fusion dans master
  (`.github/workflows/version.yml`, `tools/version-bump.js`) : mineure par défaut, correctif pour un titre de PR qui
  commence par Correctif, Corrige, Répare ou Fix, majeure pour un titre qui contient « (majeur) ». Quand une version
  plus récente est en ligne, une barre « Nouvelle version · Recharger » apparaît (`js/appversion.js`).

## Interface

- **Frise de la chanson** (sous l'en-tête, `js/song.js` + `js/wizplaybar.js`, la même que dans l'assistant) : une case par
  bloc joué, large comme sa durée, de la couleur de sa partie ; la scène éditée est cerclée, le départ de la lecture marqué
  d'un triangle vert, le curseur et la case jouée avancent avec la lecture (« Scène : Refrain · 3/16 », temps / durée).
  Clic : éditer la scène et partir d'ici ; double-clic : sa fiche ; clic droit : répétition de plus ou de moins, nouvelle
  scène (copie ou vide), ouvrir l'Arrangement, retirer le bloc. Au bout, la lecture **Chanson | Scène | Direct**.
- **Direct** (`js/scenelive.js` + `js/scenelivepanel.js`) : lancer les scènes en direct, comme la vue Session d'Ableton.
  Un gros bouton par scène en bas de l'écran (touches 1 à 9, clavier MIDI déjà autorisé : Do = 1re scène, Do♯ = 2e…) ;
  la scène touchée clignote puis part au prochain **Départ** (au temps, à la mesure, toutes les 2 ou 4 mesures, en fin de
  scène) et boucle ; **■ Arrêt** à la fin de la mesure. L'ordre joué s'inscrit dans « Joué » (une scène coupée compte
  pour un passage) ; **Garder comme arrangement** le met dans la chanson (Ctrl+Z pour revenir).
  Dans l'assistant, **Direct** s'ajoute à Chanson | Scène (étapes à scènes) : même bandeau ; **Garder comme
  arrangement** y devient l'ordre des scènes de la chanson.
  Sur le téléphone, **Direct** dans l'onglet Song ouvre le même jeu en plein écran (`js/phonedirect.js`) : chaque
  scène est calculée d'avance en boucle (`js/sceneloops.js`) puis enchaînée pile au départ ; **Garder l'ordre** remplace
  l'ordre des scènes (↶ pour revenir).
- **En-tête** : icône de l'application (menu **Nouvelle chanson…** (assistant sur une chanson vide), **Mes chansons…**, **Ouvrir un fichier…** (projet .json, MIDI .mid, partition, ou un son qui devient une piste Boucle, Ctrl+O), **Lire une partition…** (image, PDF ou MusicXML → pistes MIDI : lecture par Claude dans Chrome, par Audiveris ou MusicXML exact ; mesures à vérifier en orange ; Enregistrer le .mid ou Importer dans StepSeq), **Enregistrer** (Ctrl+S), **Ouvrir depuis Drive…** et **Enregistrer sur Drive** (dossier StepSeq de Google Drive), **Exporter…** (audio WAV ou MIDI, Ctrl+E), **Fermer** (ferme la chanson, dans la Grille comme dans l'assistant ; elle reste dans « Mes chansons » et l'on repart d'une chanson vide ; Enregistrer / Ne pas enregistrer / Annuler seulement si « Mes chansons » est indisponible), **Options…** ; l'assistant sur le projet en cours s'ouvre par le bouton **✦ Assistant**), titre du projet, tempo (BPM), un bouton ∿ à icône seule dont la bulle (au survol, au clic ou au clavier)
  regroupe le chiffrage de mesure (4/4 par défaut, x/4 ou x/8), le nombre de mesures et le groove (swing, **Jeu des musiciens**), **Lecture** et **Stop**, puis les fenêtres regroupées
  **Tonalité** (la tonalité de la scène en sous-titre ; un clic ouvre un petit menu tonique / mode, proposé d'après les notes ;
  la composition à partir d'une émotion, les grilles de référence, les essais A/B et la vérification sont dans l'assistant « Nouvelle chanson »), **Arrangement** (fenêtre Arrangement : scènes en colonne avec ▶ et ⋯ ; chanson en blocs larges comme leur durée, à glisser
  (Alt : copier) et à étirer par le bord droit pour les répétitions ; une ligne par piste dessous, clic = couper la piste dans
  la scène ; automation par temps repliée), **Mix** (console de mixage, avec **Auto Mix**) et **Live** (console Live : jouer les réglages pendant la lecture et enregistrer les gestes).
  **Mode assistant** : quand l'assistant « Nouvelle chanson » est ouvert (`body.wizard-mode`), il prend la place de la zone des pistes, sous cette
  barre qui reste visible ; la barre du bas, Tonalité, Arrangement et Mix s'effacent et la **tonalité** de la chanson en création (« Do mineur », avec son armure)
  prend leur place. **Lecture / Stop**, **tempo** et **position** de la barre pilotent alors l'écoute de l'assistant (scène choisie en boucle ou chanson) ;
  à la fermeture, la barre redevient celle du projet.
  **Bascule Assistant | Grille** : à côté du titre, un sélecteur passe à tout moment de l'assistant « Nouvelle chanson » à la grille
  (les pistes du projet) et revient à la même étape. Une chanson déjà créée est mise à jour en passant à la Grille (instrument ajouté,
  accords, sons, tempo… ; une étape Ctrl+Z ; s'il y a des pistes retouchées, la fenêtre **Mettre la grille à jour ?** demande d'abord,
  et ses nouveaux instruments y sont nommés). Tant que la grille n'a pas la chanson de l'assistant (jamais créée, ou « Plus tard » dans
  cette fenêtre ; changer d'étape ne compte pas), un point doré s'allume sur « Assistant » et un bandeau au-dessus des pistes propose
  **Mettre la chanson dans la grille** (= « Créer la chanson ») ou **Continuer l'assistant**.
  Ouvrir l'assistant sur une grille déjà remplie propose **Reprendre la grille dans l'assistant** (tempo, tonalités, accords,
  instruments ; une piste sans musicien reçoit le sien, les pistes à garder telles quelles sont verrouillées 🔒). Une fois la chanson créée, chaque piste de l'assistant garde l'empreinte de son contenu
  (js/gridsync.js) : retouchée dans la grille (notes, son, volume, effets…), elle porte un petit **✎** après son nom. Remettre la
  chanson dans la grille ouvre alors **Mettre la grille à jour ?** : chaque piste retouchée est gardée (par défaut) ou régénérée,
  les pistes ajoutées à la main restent toujours, les autres sont régénérées ; les notes gardées suivent les scènes de même nom.
  Les réglages de scène posés dans la Grille passent aussi : pistes muettes, tempo, énergie, tension, paroles, couches du
  Looper et automation par temps.
  Une piste gardée ne suit plus l'assistant (une basse gardée garde ses notes si les accords changent). Ctrl+Z annule la mise à jour.
  À droite : annuler / rétablir, l'indicateur d'enregistrement automatique et **Aide**.
  Le bouton **+ Ajouter une piste** se trouve sous les pistes.
- **Partie centrale** : les pistes, les unes sous les autres. Chaque piste a un en-tête
  (écoute, Mute, Solo, nom, volume, réglages, suppression) et sa grille de pas
  (une case = une double-croche).
- **Barre du bas** : mode d'édition **On/Off** (cliquer / glisser pour activer des pas) ou
  **Vélocité** (cliquer-glisser verticalement sur un pas pour régler sa force).

En mode **Mono**, le piano roll permet de superposer plusieurs notes de hauteurs différentes au même instant.
Chaque note garde sa propre durée et sa vélocité ; cliquer à nouveau sur une note la supprime seule.

### Ajouter une piste

Le bouton **+** ouvre une fenêtre de taille fixe (900 × 600 au plus) : le type et la source à gauche, les sons au
centre, les variantes à droite, les réglages de la piste en bas. Elle demande :

1. le type de piste : **Drum**, **Instrument** ou **Synthé** ;
2. un nom et une couleur ;
3. pour une piste **Drum** : le type de son (Kick, Snare, Clap, Hi-Hat, Toms, Crash, Ride…),
   la boîte à rythmes (TR-808, TR-909, LinnDrum, …) et la variation ;
4. pour une piste **Instrument** : la famille (Bass, Synth Lead, Nappes, Keys, Mallets, Strings, Brass & Winds,
   Guitar) puis l'instrument ;
5. pour une piste **Synthé** : le synthé analogique (pour l'instant le **Roland Juno-106**) et son patch ; une fiche
   affiche la configuration du synthé ;
6. pour une piste Instrument ou Synthé, la ligne **Jeu** : deux cases facultatives, **Arpégiateur** et **Jouer la
   piste Accords**, qui allument les interrupteurs **ARP** et **ACCORDS** de la piste (voir plus bas). Il n'y a plus de
   catégorie Mono / Arpège / Accord : toutes les pistes instrument se jouent pareil et se changent à tout moment.

**✦ Proposer** (en-tête de la piste Accords) : StepSeq lit la basse et la mélodie de la scène (pistes Instrument / Synthé
qui ne suivent pas déjà les accords ; une piste grave compte comme basse) et propose d'abord la **tonalité** (trois au
choix, `SS.harmony.suggestKeys`, avec une petite ligne d'émotion), puis des **accords** posés en pointillé dans la piste
Accords (`SS.harmony.harmonize`, la basse désigne la fondamentale) : **↻ Autre grille**, **Annuler** (la piste revient
comme avant) ou **Garder** (accords normaux, tonalité de la scène réglée, Ctrl+Z). Test : `node tests/e2e/chord-auto.js`.

Le bouton **Écouter** permet d'entendre le son avant de valider : deux mesures au tempo du projet (La mineur puis Fa),
jouées selon le rôle du son (`js/previewphrase.js`) : riff de basse (ou le motif choisi), accords et mélodie au piano et à
l'orgue, rythmique grattée à la guitare, accord tenu pour les cordes, nappes et chœurs, mélodie pour les cuivres, bois et
leads, arpège pour les arpèges, plucks et mallets, note longue pour les effets ; avec l'arpégiateur, un accord. Un nouveau
clic arrête la phrase en cours. « ▶ Écouter une phrase » du sound design joue la même phrase. Test : `node tests/e2e/preview-phrase.js`.

### Styles et groupe de l'assistant

« Band » est le nom de l'assistant dans le code (`SS.band`, `js/band*.js`) ; à l'écran, on dit **Assistant** ou
**Nouvelle chanson**. Le bouton **✦ Assistant** de la barre du haut ouvre l'assistant de création de chanson (`js/band.js`, catalogue `js/band-presets.js`,
voir « Nouvelle chanson » plus bas), sur le projet en cours. Ses deux premières étapes, **Style** puis **Instruments**, montent le groupe :

1. le **style musical** : Synthwave, EDM mélodique, Ambient, Techno mélodique, Pop, Funk, Hip-hop, Drum & bass,
   Latin, Soul, puis **Clichés**, **🎬 Musique de film** (`js/film.js`, voir plus bas) et **Créer de zéro**
   (liste à jour : `SS.Band.STYLES` dans `js/band-presets.js`) ;
   la première tuile, **Créer de zéro**, part sans inspiration : un départ neutre (batterie, basse, piano ; 100 BPM,
   Do majeur, quatre accords, Intro · Couplet · Refrain · Pont · Outro) que l'on remplace étape par étape (style `zero`,
   `blank: true` ; plan `SS.BandSongs.zero` ; test `node tests/e2e/blank-start.js`) ;
   la tuile **Clichés** réunit les recettes de tubes connus (forme, grille d'accords, instruments, groove) dans des
   chansons originales (titre, mélodie et notes nouveaux) ; premier modèle « Grelots de minuit » (id `noel`), pop de Noël
   en shuffle à 150 BPM (swing des croches : `preset.swingRes = 8`), grelots, claps et timbales VCSL (kit `noel`),
   cloches tubulaires en volée (arpège `toll`), IV mineur sur basse imposée (accord de plan « iv6>3 ») ;
   le style **Latin** a un modèle de salsa, « Calle de la Luna » (id `calle`, esprit salsa dura new-yorkaise, titre et
   mélodie originaux) en **clave de son 2-3** : une mesure = un cycle de clave en croches (95 = 190 à la noire), kit
   **Percussions salsa** (`liveSalsa` : congas, bongos, güiro, campana, clave, cáscara, timbales ; la frappe choisit la
   manière de jouer : talon-pointe, slap ou ouverte pour les congas), grooves `salsa23` (couplet : cáscara, martillo),
   `salsa23m` (montuno : campana, cloche du bongo) et `salsa23x` (mambo), piano en **montuno** (motifs Montuno 2-3,
   Montuno 3-2, Guajeo en octaves, Montuno du mambo : octaves anticipées sur le « et » et liées à l'accord qui arrive,
   main gauche qui double la ligne), basse en **tumbao** (`tumbao23`) et musicien **Cuivres** en formation **Salsa**
   (deux trompettes, deux trombones, une piste chacun : Unisson en intro, Tenues au couplet, Coups sur la clave au
   montuno et à la coda, Mambo 2-3 au mambo ; le modèle écrit le jeu de chaque scène, `sections[…].horns`, et
   `eighths: true` fait lire les jeux en croches, comme la grille) ;
   le style **Pop-rock** a, en plus de Mr. Brightside et de la valse, trois modèles calmes aux titres originaux :
   « Lettre jamais envoyée » (`lettre`, ballade piano triste, La majeur 70 BPM, Steinway VCSL, cordes VSCO, balais),
   « Les phares s'allument » (`phares`, ballade qui monte, Mi♭ 72 BPM, orgue VCSL, guitare arpégée puis refrain final
   tout ouvert) et « Pluie sur la rocade » (`pluie`, mid-tempo mélancolique en mi dorien, 88 BPM, guitare acoustique
   grattée, violoncelles, harmonica) ; la tuile **✦ D'après une émotion** part de l'un d'eux pour une émotion calme ;
   le style **Synthwave** a aussi cinq morceaux originaux dans l'esprit de Kavinsky et de Justice (titres, grilles,
   basses et thèmes originaux, parties écrites dans `sections[…].notes`) : « Autoroute de minuit » (`autoroute`, Mi
   mineur 118 BPM, couplet sur une pédale de Mi, refrain qui passe en Mi majeur, basse roulante en doubles croches,
   arpège Outrun), « Lame de nuit » (`lamedenuit`, darksynth lent 92 BPM, Do mineur → Mi majeur, basse Moog, chœur
   robot), « Couronne d'acier » (`couronne`, électro baroque 112 BPM : orgue en toccata sur le cycle des quintes, stabs
   saturés, basse à la fuzz), « Vitesse lumière » (`vitesse`, dreamwave en Ré majeur avec le Sol mineur emprunté) et
   « Danse des cendres » (`cendres`, électro disco en Si dorien, basse synthé en doubles croches) ; deux nouveaux
   leads (« Lead nocturne », « Lead saturé qui mord ») et deux grooves (`outrun` : caisse claire gated et tambourin,
   `electro` : 909 saturée, rebond de grosse caisse, cloche par touches) ; et « Ressac de minuit » (`ressac`, synthwave
   en **12/8**, Fa♯ mineur 126 BPM à la noire = 84 à la noire pointée, peu rythmée : basse en triolets réguliers
   (1 2 3, 1 2 3…), arpège en croches de triolet, kick sur 1 et 3 et caisse claire sur 2 et 4 avec le
   groove `simple` du 12/8, sans ghost notes ni roulements, kit 707, basse qui descend sous Fa♯ m, napolitain Sol maj7 avant Do♯ 7sus4 → Do♯, bruit de
   montée 12 dB plus bas grâce au décalage de niveau du plan, `lu`) ; ses parties écrites
   ne jouent que dans le 12/8 (une autre mesure choisie dans l'assistant rend la main au moteur) ; « Feux arrière »
   (`feuxarriere`, Kavinsky en 12/8, Si mineur 156 BPM = 104 à la noire pointée) a une basse SH-101 à decay court
   (« SH-101 decay court », 120 ms) en triolets et la même batterie, avec un refrain en Si majeur qui glisse sur Ré majeur ;
   il a aussi « Néons en fuite » (`neons`, électro-disco dans l'esprit des séquences de Giorgio
   Moroder, titre, basse et thème originaux) : Ré mineur 124 BPM, Dm | Am, basse en croches piquées (motif « Séquence
   électro-disco », `sequence8`), drone La2 + La3 avec un phaser lent au tempo, thème en appel (lead « Solo Minimoog »)
   et réponse (« Lead doux et chantant »), pont
   B♭ C B♭ C Gm A7 ; le plan écrit ses parties (`sections[…].notes`, la mélodie seulement tant que l'assistant garde
   celle de l'inspiration), ses courbes de son par scène (`sections[…].auto` : filtre et résonance de la basse, écho)
   et les effets de ses pistes (`fx`, appliqués au mixage) ; il se joue bien avec la console **Live** ;
   dans l'assistant, l'étape de chaque instrument montre ce que le modèle fait bouger : ses **courbes** dans la carte
   Automation de la scène (badge « Modèle » ; une retouche la rend « À moi », « ↺ Revenir au modèle » la reprend,
   ✕ la retire : `parts[…].inst[id].autoModel = { réglage: 'off' }`, courbe convertie par `SS.bandSong.planCurves`),
   ses **effets** en pastilles sous le nom du son (« Phaser · 4 mes. · 6 étages », « Écho 14 % » : un clic ouvre leurs
   réglages ; une retouche est gardée par musicien, `ms.fxo`, et passe au mixage après les effets du modèle,
   `band.fxo` dans `js/bandmix.js`), et le bouton **∿ Toute la chanson** ouvre l'aperçu replié des mouvements de son
   de tous les instruments, scène par scène (clic : la scène ou l'instrument s'ouvre ; `js/wizfx.js`) ; la colonne
   des scènes marque d'une pastille de couleur chaque réglage qui bouge ;
2. le **type de chanson** : des inspirations par style (Smalltown Boy, Nightcall, Blinding Lights, Sweet Dreams…,
   Levels, Strobe, Opus, Faded…, Powers of Ten, Eternity, Return to Oz, Sky and Sand, Your Mind, Rej…), avec un
   tempo suggéré ;
3. les **musiciens**, sur une scène. Un clic ouvre le panneau du musicien : son rôle, son instrument phare ★,
   5 instruments conseillés (▶ pour écouter) et l'accès à toute la bibliothèque via la fenêtre « Nouvelle piste ».
   Le **batteur** (et le percussionniste, optionnel) choisit un kit (★ + 5 conseillés) et coche ses éléments
   (kick, snare, hi-hats…) : une piste par élément, chaque élément pouvant venir d'une autre machine.

**Créer la chanson** (dernière étape de l'assistant) écrit une chanson complète dans l'esprit de l'inspiration : scènes (intro,
couplet, refrain… ou break, montée et drop en EDM), parties de chaque musicien et arrangement, en mode Chanson.
Les plans des chansons sont dans `js/band-songs.js` (tonalité, forme, grilles originales, ce que joue chaque
musicien par section) et les notes sont écrites par `js/bandsong.js` (déterministe). Le bouton **Fermer** et **Échap** quittent l'assistant sans rien créer ;
si le projet a déjà des pistes, une confirmation précède le remplacement (Ctrl+Z revient en arrière).

**Modèles** (`js/band-templates.js`) : à côté des styles générés, un style de **morceaux complets**, prêts à jouer :
**Cinematic music**, avec « Reconstitution cinématique » (piano, cordes, cors, guitare, taiko et cuivres graves ;
La mineur, 63,2 BPM, 72 mesures, 4:33 ; jeu expressif, réverbération de salle, master à −16 LUFS). Choisir le modèle
puis **Ouvrir cette chanson** ouvre une copie du morceau (scènes, arrangement, mix et master), rangée dans
« Mes chansons » ; sur un projet commencé, on confirme d'abord. Un modèle n'a pas d'étapes : il s'ouvre tel quel.
Test : `node tests/e2e/band-template.js`.

**Techno mélodique** (15 inspirations : Stephan Bodzin, Anyma & Chris Avantgarde, ARTBAT, Monolink, Kölsch,
Boris Brejcha, Paul & Fritz Kalkbrenner, Adam Beyer & Bart Skils, Âme, Kiasmos, et cinq morceaux originaux dans
l'esprit de Tale of Us : « Monolithe », « Orbite basse », « Requiem des astres », « Les heures pâles », « Rive sans
fin », chacun bâti sur un ostinato écrit qui suit les accords : piano, séquence Moog, violoncelles, riff phrygien,
piano néo-classique ; accords colorés plutôt que la grille mineure habituelle : basse qui descend sous l'accord,
♭vi mineur, napolitain, maj7/maj9 ; lead écrit, clairsemé, joué par quatre nouveaux sons doux (« Lead Afterlife
doux », « Lead PWM qui chante », « Lead de verre », « Lead soufflé ») ; caisse claire sèche qui claque
(kits « Techno, caisse claire sèche » 909 ou R-8, sans reverb ; groove « afterlife » où le clap ne vient que par
touches) et arpèges synthwave) : les chansons se servent de tous
les outils du séquenceur, comme un producteur dans son DAW (`spec.tech` dans `js/band-songs.js`) :

- **intro planante** de 16 mesures sans batterie : nappe ouverte (fondamentale grave + accord + octave), arpège en
  croches pointées, mélodie lente ; **automation** du passe-bas qui s'ouvre sur toute l'intro, reverb qui se
  retire, écho sur l'arpège et le lead ; nappe d'ambiance du musicien **Effets** ;
- **montées** de 8 à 16 mesures : passe-haut automatisé sur la 2e moitié (basse comprise), résonance de l'arpège,
  reverb lâchée sur la dernière mesure, **montée de bruit blanc** (filtre et volume automatisés), roulement de
  caisse claire en **ratchets** (2 puis 3 coups par pas), un temps de silence avant le drop ;
- **drops puissants** : impact (bruit qui s'éteint sur 2 mesures) et cymbale sur le premier temps, kick 909 plein,
  basse « et-a » (deux doubles-croches après chaque kick) fortement **sidechainée**, nappe en accords piqués, lead
  et arpège dont le filtre s'ouvre sur la première mesure ; trilles de charleston (ratchets) en fin de phrase ;
- **conditions de déclenchement** : charleston fantôme à 50 %, percussions, rimshots, open hat et ride à 75 % ou
  « 1:2 » — la batterie change un peu à chaque passage ;
- **transitions réglables** : l'étape **Effets et transitions** de l'assistant montre et retouche ces montées, coupures,
  impacts (et ajoute une cymbale inversée, une descente, des percussions d'ambiance) jonction par jonction ;
- **dynamique du drop** (EDM et techno, dès que le plan a un drop ; `dynKind` / `dynAuto` dans `js/bandsong.js`) : un
  producteur retient le groove pour que le drop frappe. Le **groove** garde son kick à 85 % (75 % en techno : il reste le moteur du morceau), sa basse
  à 60 % avec un passe-bas qui s'ouvre au drop, les nappes, claviers, arpège et lead plus bas et plus sombres,
  un charleston plus doux et presque plus de charleston ouvert ; le **drop** ouvre tout à pleine force (mesuré : +2,4 LU sur le groove en EDM,
  +1,4 LU en techno, où le kick presque constant domine le volume perçu). La **montée** avance en volume : nappes, arpège et mélodie de 35 % à 100 %, kick qui revient
  de 42 % à 100 % avant de se retirer, roulement de caisse claire de 60 % à 100 %, montée de bruit jusqu'à 80 % (le
  passe-haut techno continue d'affiner les graves) : +4 dB de la première à la dernière mesure. Le **dernier drop**
  est le sommet (les drops précédents gardent les nappes et l'arpège à 90 %), l'**intro DJ** ne dépasse pas le groove,
  l'**outro** garde le kick (75 %) et baisse le reste (basse à 45 %, mélodies à 50 % puis fondu) : au moins 2 LU
  sous le drop. Ce sont des courbes d'automation de scène (volume, filtre) : celles de l'utilisateur (menu
  d'automation, progression de montée de l'assistant) les remplacent ;
- **outro** qui se referme (passe-bas) avec un fondu ; mixage propre au style (grande reverb sombre, écho en croche
  pointée, image stéréo plus large).

Règles d'écriture vérifiées par les tests (`tests/bandsong.test.js`) :

- **tonalité** : chiffres romains lus sur le majeur ou le mineur naturel de la tonique (« VI » en Do mineur ou
  dorien = La♭) ; chaque note est dans la tonalité ou dans l'accord du moment ; les notes de passage des mélodies
  suivent la « gamme du moment » (aucune note à un demi-ton d'une note de l'accord) ; notes d'approche de la basse
  diatoniques ;
- **nuances** : vélocité selon la section (intro et pont retenus, refrain et drop à pleine force), accents
  métriques, phrasé (notes aiguës plus fortes, fins de phrase adoucies), ghost notes de caisse claire, charleston
  accentué, roulements en crescendo ; caisse claire et clap légèrement en retard (réglage **Placement** de la
  console) et petite humanisation.

Les échantillons Dirt-Samples sont joués à leur hauteur réelle, mesurée par `tools/dirt-pitch.py`
(`js/dirt-tuning.js`). Les soundfonts et les instruments multi-échantillonnés (piano, VCSL) le sont aussi, mesurés
par `tools/sample-pitch.py` (`js/sample-tuning.js`) : écart fin de chaque échantillon et octave de chaque instrument
(la plupart des fichiers VCSL suivent la convention Do3 = midi 60 et sonnaient une octave trop haut). Les projets
enregistrés avant cette correction sont transposés à l'ouverture pour sonner comme avant.

**Mixage et mastering automatiques** (`js/bandmix.js`), appliqués aux pistes créées par Band :

- **niveaux calibrés** : le volume perçu (LUFS) de chaque instrument et de chaque élément de batterie proposés a été
  mesuré (`tools/measure-levels.js` → `js/band-levels.js`) ; chaque piste part du même niveau puis est placée selon
  son rôle (kick et basse devant, caisse claire et lead présents, nappes et arpège derrière, percussions en fond),
  avec une marge d'environ 18 LU avant le master ;
- **égalisation et dynamique** par rôle : passe-haut sur tout sauf kick et basse, creux marqué du bas-médium (≈330–400 Hz) des nappes, claviers, arpège
  et lead, « air » (étagère haute ≈11 kHz) sur nappes, lead, arpège, charleston et cymbales, présence de la caisse claire et du lead ; compresseur sur kick, caisse claire, basse, piano et voix ;
  sidechain sur le kick (fort en EDM et en techno mélodique, léger sur les nappes en synthwave) ;
- **espace** : panoramique par rôle ; envois vers trois **bus d'effets partagés** (reverb plate pour la batterie,
  hall pour les instruments, écho ping-pong au tempo), chorus sur nappes, guitare et voix ; kick et basse secs.
  En **EDM et techno** le drop est large : chorus plus marqué sur la nappe, l'arpège, le lead et les claviers,
  charleston, cymbales et arpège plus écartés, largeur du mastering 1,35 au-dessus de 120 Hz ;
  mesuré : côté / milieu au-dessus de 200 Hz des drops de −8,5 / −12,8 dB à −4 / −5,5 dB, sub toujours mono
  (côté / milieu sous 120 Hz sous −39 dB dans les drops) ;
- **mastering** : EQ et compresseur « glue » léger sur le Master, puis module de mastering (`js/master-dsp.js`) :
  graves en mono, aigus élargis, écrêtage doux des pointes, limiteur à anticipation à −1 dBTP. Le gain d'entrée
  de chaque chanson (`js/band-drive.js`, calculé par `tools/band-drive.js` sur deux rendus complets) est réglé
  sur la partie la plus forte du morceau, comme en studio, d'après la **référence de mixage commune** (`js/mixref.js`,
  une cible par groupe de styles, la même pour Auto Mix, le bilan du son et les boutons « Viser » du Mastering) :

  | Styles | Passage le plus fort (court terme) | Chanson entière (intégré) |
  |---|---|---|
  | Pop, funk, latin, synthwave, Créer de zéro | −9,5 LUFS | −12,5 LUFS |
  | EDM, techno, drum & bass | −8,5 | −12 |
  | Clichés | −10 | −13 |
  | Hip-hop, soul | −11 | −14 |
  | Ambient | −13 | −16 |
  | Musique de film | −14 | −18 |

  Crête au plus −1 dBTP ; la dynamique des breaks est gardée. Les attaques de la batterie passent par
  un limiteur-écrêteur léger pour que le mastering n'écrase pas tout le morceau à cause d'elles.

### Nouvelle chanson : l'assistant

**Nouvelle chanson…** (menu de l'icône de l'application) part d'une chanson vide et ouvre un assistant en douze
étapes (une par instrument du groupe : le nombre varie), dans la fenêtre principale (`js/band.js`, mode `body.wizard-mode`) : plus de fenêtre plein écran, l'assistant occupe la zone
des pistes, entre la barre du haut et le bas de l'écran. À gauche, le **stepper** (les étapes, un résumé chacune ; Finaliser : Effets et transitions, Mix, Intégration) : un clic va à l'étape
(seul le calcul de la chanson verrouille les étapes : inspiration ou reprise sans plan, aucun musicien) ; <kbd>Alt</kbd>+<kbd>→</kbd> / <kbd>←</kbd>
passent à l'étape suivante / précédente. Au bas, un seul bouton **Fermer** (comme <kbd>Échap</kbd> : rien n'est créé). L'écoute se commande dans la
barre du haut (`js/main.js` route Lecture, Stop et le champ tempo vers `SS.band` tant que l'assistant est ouvert) :
lecture / pause / reprise (`SS.audio.pause` / `resume`), stop, position, **tempo** réglable (40–240 BPM, appliqué à
l'écoute en cours et à la chanson créée) et **tonalité** (armure, accord de tonique) ; juste dessous, à partir de l'étape 3, une **frise de lecture** (`js/wizplaybar.js`) montre les scènes de la chanson dans l'ordre de l'arrangement (couleur de la scène, largeur selon la durée), la scène entendue remplie au fil de la lecture avec le curseur, « Scène : Refrain · 2/8 » à gauche avec l'accord en cours et le suivant (« Passage » en Musique de film) et le temps écoulé / la durée à droite ; « ×2 » dans la case d'une scène répétée ; au survol, une bulle donne ses mesures, son début, sa durée, sa tonalité, son émotion, sa grille d'accords (un tour et le nombre de tours) et les pistes qui y jouent ; un clic sur une scène joue la chanson à partir d'elle ; tempo et tonalité suivent dès le choix du style, de l'inspiration ou de la reprise (étape 1), sans attendre l'étape 3. Aux étapes Batterie, Accords, Basse, Nappes, Arpèges et
Mélodie, les **scènes** sont en colonne à gauche, sous la tête d'étape (nom, mesures, accords, et le choix de l'étape : motif, émotion, mode,
caractère…), et **▶ joue la scène choisie en boucle** (pas toute la chanson ; choisir une autre scène pendant l'écoute la fait jouer) :

1. **Style** : les deux portes **Créer** / **Reprendre**, le style musical (avec son **tempo conseillé**, de la plus
   lente à la plus rapide de ses inspirations, et sa description ; la fiche du style montre la zone sur l'échelle des
   tempos) et l'inspiration (ou la reprise tapée) ; la tuile **Chanson vide**, à côté de « Créer de zéro », ferme l'assistant et ouvre la Grille sans aucune piste. En haut à droite de la tête d'étape,
   le gros bouton vert **▶ Générer et écouter** (« puis affine étape par étape ») joue toute la chanson aperçue : tous les
   instruments, toutes les scènes, comme l'écoute de l'étape Scènes et commandée par la barre du haut (Lecture, Stop, tempo). Sans
   inspiration choisie, il prend la première du style choisi (ou du premier style) ; pendant l'écoute il devient
   **■ Lecture · scène Intro** (re-clic : arrêt) ;
2. **Instruments** : les musiciens du groupe (la scène, le panneau du musicien : instrument phare, conseillés, toute la
   bibliothèque ; kit et éléments du batteur) et l'interrupteur **General MIDI** (en haut du contenu de l'étape, à côté de la tête) ;
3. **Tempo et tonalité** : le **tempo** (grand afficheur, − / +, curseur de 40 à 240 BPM avec la zone dorée du tempo
   conseillé, **Tap**, **↺ tempo de l'inspiration**), la **mesure** (4/4, 3/4, 5/4 en trois temps puis deux, 6/8, 12/8 :
   chaque musicien passe à des motifs écrits pour elle) et la **tonalité de la chanson** (12 toniques, les modes de
   `SS.harmony.MODES`, **▶ Écouter la gamme** au piano, notes de la gamme avec leur degré). Changer la tonalité
   **transpose toutes les scènes** (`S.wiz.keys`, de l'intervalle entre l'ancienne et la nouvelle tonique) ; si le mode
   change, les scènes qui jouaient dans le mode de la chanson prennent le nouveau, les autres (un pont en majeur dans une
   chanson mineure) gardent le leur. Les grilles d'accords sont des degrés dans la tonalité : elles suivent toutes seules.
   **↺ Tonalité de l'inspiration** remet tout ;
4. **Scènes** : la chanson en vue « session », comme dans Ableton Live : **une ligne par scène** (nom, mesures,
   nombre de passages dans l'arrangement, accords) et **une colonne par piste**, regroupées par musicien ; chaque
   case dessine ce que joue la piste (coups de batterie ou notes), une case en pointillés est un silence. Au-dessus,
   l'**arrangement** : une bande de blocs (largeur = mesures × répétitions, couleur = type de scène) qu'on réordonne par
   **glisser-déposer** ou avec ‹ ›, dont on règle les répétitions (− / +, « ×2 ») et qu'on retire avec ×, avec le total
   des mesures et la durée au tempo choisi. Une ligne par scène : **nom** (modifiable), **longueur** 4 / 8 / 16 / 32
   mesures (la grille d'accords retouchée est répétée ou coupée pour couvrir la scène), **+ Ajouter à la fin**,
   **Dupliquer** (une section de plus, indépendante, par exemple `chorus_b` « Refrain 2 », avec les mêmes accords et
   réglages au départ) et suppression (sauf la dernière scène ; ses blocs disparaissent). **↺ Structure de
   l'inspiration** rend l'ordre, les longueurs et les scènes du plan. Ces retouches sont gardées dans `S.wiz`
   (`skey`, `form`, `secs`) ; `specEff()` en fait le plan joué (copie du plan avec la tonalité, l'arrangement, les
   longueurs, les noms et les copies), utilisé par l'écoute et par « Créer la chanson » (l'écoute joue l'arrangement
   retouché) ; changer de style ou d'inspiration les remet à zéro (les réglages par scène des étapes Batterie à
   Arpèges restent pour les sections que la nouvelle inspiration a aussi : couplet, refrain… ; les motifs de batterie
   seulement dans le même style ; la mélodie générée est oubliée, elle suivait les autres accords). On écoute la chanson (ou à partir d'un bloc) et
   chaque scène en boucle, sur un projet temporaire (même mixage que la chanson créée) ;
5. **Batterie** : en haut, la carte **Batteur** (batteur virtuel, `js/drummer.js`, `js/banddrummer.js`) : un personnage
   avec son visage, son style et son kit enregistré (Léo pop rock, Margaux rock, Jules funk, Inès ballade feutrée, Bastien
   reggae, Camille cajón, Sami hip-hop, Nora électro ; « Changer de batteur » prend aussi son kit), et un **pavé simple ↔
   complexe / doux ↔ fort** : un point par scène (les autres scènes en étiquettes, la ligne de la chanson). Cliquer ou
   glisser sur le pavé fait jouer la scène par le batteur : il choisit un motif de ses styles et le joue à sa façon
   (charleston en croches ou doubles croches, notes fantômes, grosse caisse qui relance, nuances, charleston ouvert, crash,
   2 mesures avec une variation), écrit dans la grille « Jeu de Léo » ; **Fills** (jamais → une mesure sur 4) et
   **Percussions** valent pour toute la chanson ; **✦ Suivre la chanson** place chaque scène d'après son type (intro
   douce, refrain fort, pont plus simple ; les montées gardent leur progression). Toucher la grille, le motif, le fill ou
   le crash d'une scène rend la main (« Tu as la main sur cette scène », « ↺ Rendre à Léo »). Claude : `assistantBatteur`.
   Options › Affichage › « Batteur virtuel dans l'Assistant » (cochée par défaut) masque la carte ; les scènes déjà jouées
   gardent leur jeu.
   Dessous, pour la scène choisie, la **carte Motif commune** (`SS.DRUM_PATTERNS`) : « Batterie de « Scène » » et
   le motif joué, « Joue dans cette scène » à droite, styles communs (Électro réunit EDM et techno ; en 3/4, 5/4, 6/8, 12/8 :
   la mesure, fixe), familles **Calme / Moyen / Intense** avec **« ★ Pour cette scène »** (les quatre premiers motifs de la
   nuance de la scène : intro, outro, break calmes, montée et pont moyens, refrain, drop et sommet intenses), menu Style et dé,
   cartes avec l'aperçu des pistes (description au survol), pied « Scènes : Cette scène | Même type | Toutes ».
   **Motif de l'inspiration** (en tête) est choisi par défaut : tant qu'on ne touche à rien, c'est le groove du plan. Dessous, la **grille** : **une ligne par
   élément coché du kit** (grosse caisse, caisse claire, clap, charleston fermé et ouvert, rimshot, crash, ride, percussions, toms… ce que
   le batteur a coché à l'étape Instruments ; décocher un élément retire sa ligne), couleur de rôle, en **1, 2 ou 4 mesures**
   (16, 32 ou 64 pas, temps groupés par quatre et mesures séparées ; passer à un motif plus long répète le motif, plus court le coupe).
   Une ligne montre ce qui joue (le motif choisi, sinon le jeu du plan pour les pièces que le motif ne pilote pas : rimshot, percussions, toms) ;
   le premier geste écrit toutes les lignes dans `edits`. **Un clic** fait tourner fort, moyen, léger, éteint ; **clic droit**, **appui long**
   (tactile) ou la touche Menu contextuel / <kbd>Maj</kbd>+<kbd>F10</kbd> ouvre la fenêtre d'options de la case : **Vélocité**
   (Fort / Moyen / Léger), **Répétitions** ×1 à ×4 (ratchet, `rat`), **Probabilité** 100 / 75 / 50 / 25 % ou 1:2, 2:2 (conditions de
   déclenchement, `cond` : `p75`, `p50`, `p25`, `1:2`, `2:2`), **Effacer la case** (<kbd>Échap</kbd> ferme). Une case montre sa vélocité par la
   hauteur de remplissage, ×2 / ×3 et la probabilité en petites marques. Les flèches déplacent le focus entre cases, <kbd>Entrée</kbd> /
   <kbd>Espace</kbd> font tourner la case. Sur téléphone la grille défile en largeur dans sa carte. **Swing** (des doubles-croches, 0 à
   100 % de 50 à 75 %) et **🎚 Jeu** sont des réglages **de toute la chanson** (`project.groove`, `S.wiz.groove` ; le moteur n'a pas de swing par
   scène, la mention « pour toute la chanson » est à côté) : ils s'entendent tout de suite et la chanson créée les garde
   (pas de swing tant qu'on n'y touche pas). **Jeu** ouvre la fenêtre **Jeu des musiciens** (aussi depuis la fenêtre Groove de la Grille,
   `js/playfeel.js`, moteur `js/humanize.js`) : cinq jeux tout prêts (**Machine**, **Studio serré**, **Groupe live**, **Posé**,
   **Pressé** ; par défaut celui du style : serré en électro, posé en soul et hip-hop, live ailleurs) ou, par musicien (la batterie
   compte pour un), **Placement** (devant ↔ derrière le temps, `track.nudge`), **Souplesse** (écarts qui varient doucement, le 1
   reste serré) et **Nuances** (temps forts appuyés, charleston main droite / main gauche) dans `track.feel`. **Machine | Humain**
   compare pendant l'écoute ; un dessin montre où tombe chaque note de la première mesure. Les notes ne bougent pas dans la Grille ;
   les écarts sont « à graine » : les mêmes à chaque écoute, au rendu audio et à l'export MIDI (l'ancien curseur Humanisation au
   hasard reste lu dans les anciennes chansons). Puis **Revenir au motif**, les mesures de la scène (fills en rose), le
   **fill** (jamais, fin de scène, toutes les 4 ou 8 mesures), son type et le **crash** ;
   **Copier vers les scènes du même type** copie aussi la grille et la progression de montée. L'aperçu, l'écoute en boucle et « Créer la chanson » jouent exactement la grille (vélocité fort / moyen / léger, ratchets, conditions).
   **Scène de montée** (`drums: 'build'`) : au-dessus de la grille, la carte **Progression de la montée**. Le roulement est joué par la caisse claire
   (le clap si le kit n'en a pas) et se règle **mesure par mesure** : **Noires** (4 coups par mesure), **Croches** (8), **Doubles croches** (16),
   **Triples** (24 : une croche sur deux pas rejouée en ratchet ×3). Préréglages **Linéaire** (montée régulière : 1/4 de la scène par
   densité), **Rapide** (le roulement arrive tôt, le sommet est atteint à mi-scène puis tenu), **Tardive** (noires jusqu'aux deux dernières mesures,
   doubles puis triples) et **Perso** : un clic sur une colonne rend la mesure plus dense d'un cran (<kbd>Maj</kbd> + clic, clic droit ou flèche bas : moins dense ; passe en Perso).
   Le curseur **Crescendo de volume** règle la rampe de vélocité du roulement sur toute la scène (0 : plat, 100 % : de très doux à fort). Le numéro d'une colonne choisit la
   mesure dont la grille de 16 pas (caisse claire, clap, charleston, crash) s'affiche dessous, « générée depuis la courbe » : modifier une case la
   **verrouille** (pastille **🔒 Mesure libre**, un clic la rend à la courbe) et un changement de courbe ou de préréglage ne la touche plus. Sans réglage,
   la montée est celle du plan (le roulement d'origine de `drumSpice`) ; dès qu'une progression est posée, elle le remplace. Les réglages
   sont `parts[section].drums = { edits, build }` (voir plus bas) ; tests : `node tests/e2e/wizard-drums.js`, `node --test tests/drumgrid.test.js` ;
6. **Accords** : la **grille** de la scène choisie (`{ step, len, degree, type, acc }`, degrés dans
   la tonalité de la scène) : **tonalité** de la scène (tonique et mode ; la grille garde ses degrés), **Aimanter** (à la
   mesure, à la demi-mesure, au temps), **Effacer**, **↺ Inspiration** (accords et tonalité d'origine). Un clic sur un
   accord l'écoute et ouvre sa barre : **durée** 1, 2, 3, 4 temps ou 2 mesures (plus courte, l'accord suivant commence
   plus tôt ; plus longue, elle prend sur les suivants), Enlever ; on le déplace en le glissant, on tire son bord
   droit, <kbd>Suppr</kbd> l'enlève. La grille couvre toute la scène (un trou est tenu par l'accord d'avant). Dessous,
   la palette **Simple / Avancé** (7, 9, sus…) de `SS.harmony.gridPalette` : clic pour écouter, glisser pour poser.
   **✦ Trouver l'inspiration** ouvre une fenêtre : **mode** (du lydien au phrygien, `SS.MODE_MOODS`), **émotion**, puis
   les **propositions** (trois pistes et grilles de référence, transposées sur la tonique de la scène) ; un clic sur
   une proposition la fait jouer dans la scène, en boucle, avec le groupe (lecture, stop, tempo et tempo conseillé
   dans la fenêtre) ; **Choisir** la pose dans la grille (tonalité et émotion comprises, tempo conseillé si coché),
   **Annuler** (de cette fenêtre d'inspiration) ou <kbd>Échap</kbd> laisse la scène intacte.
   **⇅ Changement…** ouvre la fenêtre des **changements de tonalité et de mode** (`js/keychange.js`, d'après le document
   « Changements de tonalité et de mode dans une chanson ») : elle part de la scène jouée juste avant dans l'arrangement
   et propose les gestes qui ont un sens depuis son mode (**Monter** d'un demi-ton ou d'un ton, **Glisser** par un accord
   pivot ou vers le relatif, **Changer de couleur** : parallèle, mixolydien, lydien, dorien, phrygien, **Surprendre** :
   bascule lointaine avec note commune). Un clic sur un geste fait écouter la chanson à partir de la scène d'avant, avec
   le changement ; **Passage** Direct ou **Préparé** (la dominante de la nouvelle tonalité au dernier temps de la scène
   d'avant : La7 avant Ré), **Accords** « Les miens » (mêmes degrés ; dans un autre mode, ils en prennent la couleur) ou
   « Ceux du geste », **Scènes d'après** (celles qui ne jouent qu'après) gardent leur tonalité ou suivent. Pour une scène
   qui joue plusieurs fois, **Où** : chaque fois, ou **seulement la dernière fois** ; la dernière reprise devient alors une
   copie « Refrain final » (`S.wiz.secs[id].same` : même mélodie que la scène d'origine, transposée par `SS.bandSong.build`
   quand les accords ont les mêmes degrés dans le même mode) ; avec un passage préparé dans « Refrain ×2 », la reprise
   d'avant devient aussi une copie qui porte la dominante. L'étape **Arrangement** a le raccourci **Dernier refrain** :
   Même tonalité, +½ ton, +1 ton préparé. **Vérifier la scène** dit si une scène qui change de tonalité la confirme : départ
   sur la nouvelle tonique, cadence V → I ou passage préparé, note caractéristique d'un mode (`SS.keyChange.confirmChecks`). Une scène qui
   change de tonalité porte une pastille violette (« ↗ 1 ton », « relatif », « dorien ») dans la colonne des scènes et
   dans la frise de lecture. Claude : `StepSeq.assistantChangement({ scene, geste, passage, accords, suivent, ou })` (`ou: 'dernier'`). Repris de l'ancienne fenêtre Harmonie (l'assistant
   devient l'écran de référence) : la ligne du **guide du mode** (note caractéristique, ce qu'il faut faire entendre, **boucle
   d'essai** à poser), le menu **Grilles de la tonalité** (catalogue `SS.harmony.progressions`), les **essais A/B**
   (`SS.harmony.transformGrid` : septièmes prises dans la gamme, sus2, tonique majeur / mineur, cadence évitée, pédale de
   tonique, fin de phrase IV → iv → I (emprunt modal), II7 → V (tonicisation) ; **A · avant** / **B · essai** à l'écoute en boucle, **Garder A** ou **Garder B**), les **pédales** (bouton
   **Pédale** d'un accord, puis note et durée ; `S.wiz.peds`, même format que `scene.grid.pedals` : la note tenue passe à
   la basse des accords qu'elle couvre) et **Vérifier la scène** (`SS.harmony.gridChecks` et `SS.melody.checkMelody` sur
   la mélodie de chaque instrument mélodique). Le tout passe à `SS.bandSong.build` par l'option `harmony` (`keys`, `chords`,
   `emotions`, `pedals` par section) ; chaque scène créée reçoit sa **grille** (`scene.grid`, avec ses pédales) et son
   émotion : la piste Accords du projet montre les accords de l'assistant. Les opérations de grille (`gridFill`, `gridPut`,
   `gridSetLen`) sont communes à la piste Accords, à l'assistant et à `js/bandsong.js` (`js/harmony.js`) ;
   tests : `node --test tests/chordgrid.test.js` ;
7. **Basse**, 8. **Nappes**, 9. **Arpèges** : même disposition (scènes à gauche, lecture de la scène en boucle, chaque
   choix s'entend aussitôt). Basse et Nappe ont la **carte Motif commune** (`js/motifpicker.js`, maquette validée le
   2026-11-25) : en-tête « Basse de « Refrain » » avec le motif en cours et **Joue dans cette scène** ; puis **une seule
   ligne de filtres**, la même pour tous les musiciens et la fenêtre MOTIF de la Grille (maquette validée le 2026-11-27) :
   les **familles** en puces (« ★ Pour cette scène », basse : Tenues, Régulières, Syncopées, Lignes ; nappe : Tenues,
   Rythmées, En mouvement ; Tous), le menu **Style : … ▾** (une seule liste pour tous les musiciens : Synthwave & 80s,
   Pop-rock, Funk & Disco, Soul & Jazz, Hip-hop & Lo-fi, Électro, Drum & bass, Latin & Reggae, Film & ambient, plus
   Célèbres pour la basse et 3/4 · 5/4 · 6/8 hors 4/4 ; le style de la chanson en tête, les styles sans motif absents ; il
   revient au style de la chanson à chaque scène), le **dé** Surprends-moi et Avancé ; des cartes au même gabarit
   (dessin, badge « Inspiration ») ; au pied **Scènes : Cette scène | Même type | Toutes**. Choisir une carte en bas de
   la liste la laisse à sa place (`SS.motifPicker.keepScroll`). Basse French touch (motifs originaux, déc. 2026) : dans
   l'esprit de Kavinsky (Synthwave & 80s : Autoroute de nuit, Néon pulsé, Chrome au galop, Pompe nocturne, Course de
   nuit) et de Justice (Électro : Basse hachée, Saturée qui glisse, Disco saturée, Arrêts nets), doubles croches continues où la syncope vient des accents (Doubles 3-3-2,
   Accent décalé, Doubles qui respirent, Doubles en clave, Vague ; dans ces deux styles), aussi dans Célèbres,
   avec des nuances (temps appuyés, notes fantômes plus pâles sur le dessin). Basse : **hauteur** C1 à C3,
   **pédale** (aucune, tonique, dominante), note d'approche. Basse, **Avancé…** (maquette validée le 2026-11-26) : la
   fenêtre **Mon motif de basse** (`js/bassedit.js`) pour écrire son motif sur une ou deux mesures, en doubles-croches.
   Les lignes sont des degrés (quinte haute, octave, septième, sixte, quinte, quarte, tierce, seconde, fondamentale,
   quinte grave) et trois lignes violettes regardent l'accord suivant (approche, accord suivant joué en avance,
   chromatique) : le motif suit les accords comme ceux de l'appli. Clic : une note ; tirer son bord droit : l'allonger ;
   clic sur une note : l'effacer ; outil **Glissé** ; barres de **nuance** (fantôme, normale, appuyée) ; **Partir de** un
   motif de l'appli (celui joué par défaut) ; **Écouter sur** une scène (avec le groupe ou seule), tête de lecture ; « Ce
   qu'on entend » montre les vraies notes sur les accords. OK : le motif voyage avec la chanson (brouillon de l'assistant,
   `project.bassMotifs` pour la Grille) et, si « Garder dans Mes motifs » est coché, dans le navigateur pour toutes les
   chansons (`js/mybass.js`) ; il apparaît dans la famille **✎ Mes motifs** (badge « ✎ À moi », carte « ＋ Nouveau
   motif… ») de l'étape Basse et du bouton MOTIF de la Grille. Outil Claude : `assistantMotifBasse`. Tests :
   `node --test tests/mybass.test.js`, `node tests/e2e/bass-custom.js`. Nappe : **voicing** serré / ouvert. La fenêtre MOTIF de la
   Grille montre la même carte. **★ Pour cette scène** (`js/scenestars.js`) : Basse, Nappe, Guitariste et Arpège
   reçoivent leurs ★ selon le type de scène (intro et fin tenues, couplet régulier, montée qui pousse, refrain syncopé ou
   gratté, pont qui respire), dans le style de la chanson et la mesure ; la carte s'ouvre sur eux quand le motif joué en
   est. Un musicien **ajouté** joue d'office le premier ★ de chaque scène (badge « auto », même règle dans
   `SS.bandSong.build`) ; un musicien de l'inspiration garde son jeu. L'Arpège montre ses ★ en puces au-dessus du
   navigateur d'Arp One, avec le pied « Scènes ». Arpèges : le **mode Intuitif d'Arp One** (voir plus bas), par scène : nom et catégorie du motif,
   ‹ › et sélecteur de motifs rangés par catégorie (`SS.MOTIFS`), **🎲 Surprends-moi**, quatre boutons Densité / Ampleur /
   Mouvement / Écho (`SS.Arp.macroPatch` / `macroValue`) et **Vitesse** (1/8, 1/16, 1/16 triolet, 1/32) ; l'arpège peut être
   **allumé** dans une scène où l'inspiration n'en avait pas. Tant qu'on n'a rien touché, c'est l'arpège de l'inspiration
   qui joue (aucun réglage écrit) ; le premier réglage part du motif d'Arp One le plus proche de son mode (montée → Montant,
   cloches → Pédale aiguë…). Les notes sont écrites telles quelles sur la piste d'arpège (les réglages Arp One ne sont pas
   recopiés sur la piste créée). Le mode de l'inspiration est repéré et choisi tant qu'on n'a rien réglé ; **Joue dans
   cette scène** coupe ou rend le musicien (`off`) ; **Copier vers les scènes du même type** (couplet et couplet 2…) ;
   Arpèges : aussi **vers toutes les scènes** ; **↺ Inspiration** défait les réglages de la scène. Un groupe sans le
   musicien garde l'étape, avec un message à la place des réglages. Les choix vont dans `S.wiz.parts`, passé à
   `SS.bandSong.build` (aperçu, écoute et « Créer la chanson ») ; test : `node tests/e2e/wizard-parts.js` ; les étapes 1 à 4 : `node tests/e2e/wizard-foundations.js` ;
10. **Mélodie** : pour la scène choisie, le **panneau Mélodie** (`js/melodypanel.js`, monté avec
   `sharedGrid` : la grille est celle de la scène, il n'y a ni champ Grille, ni Tonalité, ni Piste, ni lecture propre : la
   lecture du bandeau joue la scène en boucle). **Intention** : l'émotion de la scène (étape Accords) donne le profil
   mélodique (contour, note visée, fin, reprise du motif ; trois curseurs et **Réglages fins**), **Motif de départ** et
   **Note pivot**, puis **Structure** (notes par phrase), **Complexité mélodique** et **Options** (tessiture, rythme, fin,
   paroles). **Générer une mélodie** (puis **🎲 Une autre**) et **Variante B** (même graine, un seul levier du profil changé)
   écrivent la proposition dans `S.wiz.parts[section].lead` : elle remplace tout de suite la mélodie de la scène dans
   l'aperçu, et la boucle de la scène la joue. Au-dessus du panneau, la **grille de la scène** en lecture seule : la piste
   d'accords comme la piste Accords (degré, nom, rôle : `SS.harmony.role`) et la ligne de la mélodie qui joue ; dessous, la
   proposition (piano roll, légende, contrôle du profil, repères). Tant qu'on n'a rien généré, c'est la **mélodie de
   l'inspiration** qui joue (même dans une scène où elle ne chante pas, Générer la fait chanter) ; **↺ Inspiration** la
   rend. Chaque scène garde son propre état du panneau (réglages, graine, variante, proposition), rendu au retour ; la
   colonne des scènes affiche le nom du profil, ou « inspiration ». Changer les accords d'une scène efface sa
   proposition. L'**accompagnement** est sous le panneau, replié sur une ligne, déplié avec le
   **volume** (−30 à +6 dB, `gains` d'`addBandSong`) par instrument et le menu **Pistes** (Muet et Solo : barre de piste) ; test :
   `node tests/e2e/wizard-melody.js` ;
10 bis. **Paroles** (juste après la dernière étape d'instrument, avant Arrangement ; `ST.lyrics`, adresse `'lyrics'`,
   écran `js/bandlyrics.js`, calculs `js/lyrics.js` ; un brouillon d'avant l'étape, version < 5, est renuméroté à sa
   réouverture). Pour la scène choisie, **un vers par phrase de la mélodie** (une phrase finit sur un silence d'au moins
   une croche ; une phrase de plus de 12 notes est coupée en deux). Chaque vers montre sa **lettre de rime** (A, B…),
   son nombre de **syllabes face aux notes** de sa phrase (« 9 / 8 », en vert quand ça tombe juste ; syllabes comptées par
   le moteur de l'atelier Mélodie, e muets **Parlés** ou **Chantés**), **▶** (le vers joué par l'instrument de la
   mélodie, syllabe par syllabe) et **Caler** (la phrase prend une note par syllabe : une note longue coupée en deux, une
   note de passage fondue dans la précédente ; c'est alors la mélodie de la scène, comme à l'étape Mélodie). Sous le vers
   choisi, ses notes et ses syllabes alignées (accent final souligné, syllabes de trop en rouge). À droite, les **rimes**
   du dernier mot, rangées par nombre de syllabes, les rimes riches en tête ; un clic remplace le dernier mot. Le
   dictionnaire (`js/rimes.js`, 22 000 mots, généré par `tools/rimes.js` depuis Lexique 3.83, CC BY-SA 4.0) est dans
   l'application : rien ne passe par internet. **♪ Mélodie sur ces paroles** ouvre l'étape Mélodie de la scène avec ces
   vers dans ses paroles. Les paroles (`S.wiz.lyrics`) sont posées sous les notes de la mélodie à la création de la
   chanson (`ev.lyric`) et les vers restent avec la scène (`scene.lyrics`). Dans la **Grille**, le bouton **Paroles** de
   la barre du haut ouvre le même carnet dans un tiroir à droite (`js/lyricspanel.js`, écran commun `js/lyricsview.js`) :
   il suit la scène en cours (sa liste en change), **Chantée par** choisit la piste dont les notes portent les syllabes ;
   chaque frappe les pose sous ses notes, Caler retouche ses notes, Ctrl+Z annule. Outil Claude `paroles` ;
   test : `node tests/e2e/wizard-lyrics.js` ;
11. **Effets et transitions** (groupe « Finaliser », entre la dernière étape d'instrument et Mix ; `ST.fx`, adresse `'fx'` :
   `stepRef` / `stepNum`, et `ST.mix` / `ST.pick` prennent un numéro de plus ; un brouillon enregistré avant l'étape, version < 3, est
   renuméroté à sa réouverture). Tout en haut, la barre **Transitions automatiques** : intensité (Discrètes, Normales,
   Spectaculaires), interrupteur **Liaisons**, **✦ Générer les transitions** (chaque passage est réglé d'après l'énergie des deux
   scènes : fill de batterie de la dernière mesure, crash, recette, procédés d'écriture ; une transition réglée à la main est
   gardée) et **▶ Écouter toutes les transitions** (2 mesures avant, la liaison, 2 mesures après, à la suite). Une **liaison** est
   une courte scène ajoutée à l'arrangement entre deux scènes (Break 1 mesure, Silence 1 mesure, Montée 2 mesures, Pont
   4 mesures) : elle passe dans la Grille comme une scène. Le panneau d'une transition montre « ✦ générée » ou « à la main »,
   **↻ Autre idée**, et deux rangées de plus : **Batterie** (fill, crash à l'arrivée) et **Liaison** (js/transitions.js,
   js/bandtrans.js). Puis la **frise** des scènes dans l'ordre de l'arrangement (blocs de la couleur du type de
   scène, défilement horizontal sur téléphone) et, entre deux blocs, une **pastille ronde** : le nombre d'effets actifs à cette
   jonction ; un clic la choisit (par défaut, la jonction avant le premier drop, sinon la première). La carte **Transition avant
   « Drop »** montre un **aperçu** de −8 à +1 mesures autour de la jonction, puis une ligne par effet (interrupteur et réglages) :
   **Montée de bruit** (4 / 8 / 16 mesures, plafonnées à la longueur de la scène d'avant ; filtre : passe-bas qui s'ouvre, passe-haut
   qui s'ouvre ou sans filtre), **Filtre passe-haut global** (toutes les pistes mélodiques et la basse, sur la 2e moitié de la scène
   d'avant ; curseur de la fréquence finale, 200 à 4 000 Hz : c'est l'automation de filtre des montées, dont l'ouverture suit
   le réglage), **Cymbale inversée** (1 temps, 1 mesure, 2 mesures avant la jonction), **Coupure avant** (aucune, 1 temps, 2 temps,
   1 mesure de silence : le `gap` du plan, généralisé ; procédé T06), **Impact au début** (impact grave + crash, crash seul ou impact
   grave ; niveau) et **Descente** (2 ou 4 mesures après l'impact), puis les **Procédés d'écriture** T01–T05 de la formation (retrait,
   fragmentation, pédale, élargissement, suspension : voir « Documents de référence »), qui réécrivent les parties elles-mêmes. **Copier vers les autres drops** recopie les réglages vers toutes les jonctions qui
   entrent dans une scène de type drop. **▶ Écouter la transition** boucle les 4 dernières mesures de la scène d'avant puis les 4
   premières de la suivante (le réglage change : l'écoute reprend ; quitter l'étape l'arrête). **↺ Comme le plan** efface les
   retouches de la jonction. Sans retouche, la chanson est **exactement** celle du plan : l'étape montre ce que le plan fait déjà
   (montée de 8 mesures, coupure d'un temps, passe-haut, impact sur les montées et drops techno) et ne l'écrit pas. Les retouches sont dans `S.wiz.fx`
   (`junctions['avant>après']` par sections, partielles ; `perc`), enregistrées dans le brouillon et passées à l'option `fx` de
   `SS.bandSong.build` (aperçu, écoute, « Créer la chanson ») ; défauts : `SS.bandSong.junctionDefaults`. Limites : les réglages sont
   gardés par couple de sections (deux blocs « Montée → Drop » partagent les leurs ; une scène qui sort vers deux scènes différentes
   prend les réglages de la première jonction retouchée) ; la **cymbale inversée** n'est pas un échantillon lu à l'envers (le moteur n'en
   sait pas) mais une courte **montée de bruit à enveloppe montante** sur la piste Effets, qui finit sur le premier temps. La carte
   **Percussions** est une matrice **scènes × boucles** (Shaker 16es, Conga / tumbao, Tom roulant grave) sur les pistes du Percussionniste
   (pièces `sh`, `perc`, `misc` de son kit) : une case allumée joue la boucle du **style** (Techno, Latin, Minimal, Salsa ; **▶ Écouter** joue la
   première scène qui en a), éteinte elle coupe la boucle ; sans réglage, la case montre ce que le plan joue déjà. Une pièce absente du kit
   est grisée, avec « + ajouter la pièce ». **Sans musicien Effets** (ou sans Percussionniste), un message et un bouton **+ Ajouter** à la
   place des réglages (l'Effets et le Percussionniste sont des musiciens facultatifs de chaque inspiration : `optional` dans
   `js/band-presets.js`, jamais dans le groupe par défaut) ; le passe-haut et la coupure restent. Sans retouche de percussions les pistes jouent le plan. Test : `node tests/e2e/wizard-fx.js` ;
   Étape **Mix** : la section **Cuivres** est groupée comme la Batterie, une tranche par musicien (Trompette 1, Trombone 2…, chacun son
   volume, son pan, ses effets, M et S) et en tête une tranche **Section** qui décale le volume de tous ses musiciens, avec M et S pour
   toute la section (`js/wizmix.js` : ids `horns:<musicien>`, Section `horns` ; un ancien réglage « horns » devient celui de la Section) ;
   **Mix auto** (bouton de la tête d'étape, étapes 3 à 12 ; `js/wizautomix.js`) : un panneau à droite, qui pousse l'assistant,
   mêle les modes Conseils et Pilote auto d'**Auto Mix** sur l'écoute de l'assistant (écoute toujours en direct tant qu'il est
   ouvert : il mesure chaque piste). Objectif = le style (référence commune `js/mixref.js`), Streaming ou Club ; volume perçu et
   crête face à la cible, notes par critère ; onglets **Instruments**, **Master** et **Fait**. **À la main** : chaque conseil
   s'accepte (avec un dosage) ou se refuse ; **Auto** : le pilote applique lui-même, un geste toutes les 2,5 s (même à l'arrêt, sur les
   conseils déjà proposés ; l'écoute repart ensuite pour juger le mix réglé), les conseils des familles permises (**Peut toucher** : volumes, égaliseur, compresseur · limiteur, pan, sidechain, envois,
   EQ Master, mastering). Les réglages vont dans le mix de l'assistant (`js/wizmix.js` : fader de la tranche, ou réglages fins de
   console dans `mix.auto` : passe-haut, cloches, compresseur, limiteur de piste, sidechain, gain / plafond / graves mono / largeur
   du mastering…) : ils restent d'une étape à l'autre et passent dans la Grille à « Créer la chanson ». **Ctrl+Z** (ou ↶) défait le
   dernier réglage, l'onglet **Fait** un réglage précis ou **toute la session de mix** ; **A / B** compare le mix d'avant la session et
   le mix actuel. **Régler pour** : **Toute la chanson** ou **Chaque scène** (l'écoute repart à chaque scène ; volumes et envoi
   hall se rangent dans la scène entendue, comme les réglages propres de l'étape Mix ; égaliseur, compresseur, pan et Master restent
   communs ; chaque conseil porte sa scène). À l'étape Mix, la tranche écoutée s'allume en bleu (le pilote l'annonce avant d'agir,
   ou au survol d'un conseil), la tranche réglée en vert avec le réglage touché (fader, pan, effet de la liste, bouton du tiroir FX).
   Outil Claude : `assistantMixAuto` (`parScene`). Test : `node tests/e2e/wiz-automix.js` ;
12. **Intégration** : cases à cocher par musicien (batterie, basse, nappes, arpèges, lead…) et par élément de batterie ;
   **Créer la chanson** (bouton dans l'étape, en haut à droite, avec le compte des pistes) écrit les pistes cochées, les scènes et l'arrangement (tempo de la barre du haut, mixage
   automatique de Band). Ce qui est créé est exactement l'aperçu ; Ctrl+Z revient à la chanson vide.

**Étapes instrument** : le **titre** (tête d'étape et stepper) est le nom du musicien (Batterie, Basse, Arpège, Nappe, Lead… ou le nom
donné à l'étape 2) ; le **son** (« Moog Bass (synthé, ladder + glide) ») est la ligne secondaire : sous le titre dans la tête, et en
début de résumé dans le stepper (sans sa parenthèse). La pastille du type de la tête dit « Nappe » (et non « Accords », qui est l'étape 5) ; les
couleurs de rôle sont inchangées.

**Étapes Mix et Intégration** : à 1500 px de large, tout est visible sans défiler (bandes de mixeur et colonnes de piste qui se resserrent) ; plus
étroit, la console du Mix et la grille de l'Intégration défilent en largeur, avec une barre de défilement bien visible et une ombre au bord
qui cache la suite.

**Barre de piste** (étapes 5 à 10, au-dessus du contenu) : **Piste** liste les instruments que l'étape 2 propose au musicien
de l'étape (Batterie : menu du **kit** et cases des éléments ; Accords : « Accords de la scène » ; Nappes : la nappe, sinon
cordes ou clavier ; Mélodie : voix ou lead), le choix en cours marqué « (étape 2) » tant qu'il est celui de l'étape 2.
C'est le même état que l'étape 2 (`S.cache`) : changer ici change là-bas, l'aperçu sonne avec et la chanson créée l'utilise.
**On entend** : une pastille par musicien, colorée comme son rôle (`ROLES`) ; clic = **Muet** (en solo, elle ajoute ou
retire le musicien du solo), **Seule** met le musicien de l'étape en **Solo** (re-clic : plus de solo). Ce sont
`S.wiz.mute` / `S.wiz.solo`, lus par `silenced()` et par l'écoute : la boucle se tait vraiment, et le réglage vaut pour
toutes les étapes. Les lignes d'accompagnement de l'étape Mélodie ne gardent que le volume. Aux étapes **Basse**,
**Nappes** et **Arpèges**, un **aperçu en rouleau** montre les notes de la scène telles que la chanson les joue, sous la
bande des accords (couleur = fonction) et les barres de mesure, avec une tête de lecture qui suit la boucle ; la note
d'approche de la basse est plus claire. Test : `node tests/e2e/wizard-trackbar.js`.

Le bouton **✦ Assistant** ouvre le même assistant sur le projet en cours (l'ancien écran « Créer les pistes / Créer toute la
chanson » n'existe plus). La mélodie par défaut de Band (celle de l'inspiration, tant qu'on n'a rien généré à l'étape
Mélodie) est écrite par `SS.bandSong.build` (`melody` : caractère, réglages fins, `plans` et `seeds` par section) selon des règles de
composition : notes de l'accord sur les temps forts, surtout des mouvements conjoints et retour par degré après un
saut, motif repris d'une phrase à l'autre, appel en suspens et réponse posée, respiration entre les phrases, un seul
sommet par scène.

**Réglages par scène (`parts`).** `SS.bandSong.build(spec, id, tracks, { parts })` accepte, pour chaque section,
`{ drums, bass, pad, arp, lead, off }` (réglés dans les étapes Batterie, Basse, Nappes, Arpèges et Mélodie de l'assistant). Sans `parts`, la chanson
est exactement celle du plan. **Batterie** : `{ style, pattern, edits, fill: off|end|4|8, fillType: roll|toms|clap4|kick|cut|open,
crash, build }` ; `pattern` est un identifiant de `js/drum-patterns.js` (kick, caisse claire, clap, charleston fermé et ouvert sur
une mesure de 16 pas : `x` fort, `o` moyen, `.` léger, `-` silence), `edits` remplace ses pistes. `edits` (ancien format) : `{ K, S, C, H, O }`
de 16 caractères ; depuis la grille de l'assistant : `{ bars: 1|2|4, K, S, C, H, O, rd, rim, cr, ht, mt, lt, perc… (une piste de 16 × bars
caractères par pièce du kit ; K S C H O pour bd sd cp hh oh, l'identifiant du son pour les autres), rat: { piste: { pas: 2..4 } }, cond: { piste:
{ pas: 'p75' | 'p50' | 'p25' | '1:2' | '2:2'… } } }` : une pièce qui a sa piste est jouée telle quelle (motif répété sur la scène, fill et crash compris), les anciens
brouillons restent lus comme avant. `build` (scènes de montée) : `{ preset: 'lin'|'fast'|'late'|'custom', levels: [1..4 par mesure] (custom), cresc: 0..1, lock:
{ [mesure]: { lanes: { sd, cp, hh, cr : 16 caractères }, rat, cond } } }` ; niveaux 1 à 4 = noires, croches, doubles-croches, triples (24 coups : une croche sur
deux pas en ratchet ×3). **Basse** : `{ mode (dont
half et quarter), pedal: none|tonic|fifth, approach, register: low|mid }`. **Nappe** : `{ mode, voicing: close|open }`. **Arpège** : `{ mode }` (8 modes simples du moteur) ou `{ one }`, des réglages
d'Arp One (`js/arp.js`) : les accords de la scène passent dans `SS.Arp.renderStep` (voicing médium, tempo nominal 120 BPM, boucle 0 :
déterministe) et les notes sont posées sur la grille de pas ; `one` l'emporte sur `mode`.
`off` : rôles muets dans la scène (`['arp', 'lead']`). **Mélodie** : `lead: { events: [{ step, len,
notes: [midi], vel }] }` (étape Mélodie : proposition du panneau Mélodie) remplace la mélodie du moteur sur la première
piste chantante présente (lead, puis vox, puis sax) ; `[]` = silence. Un `mode` allume le musicien dans une scène
où le plan ne le faisait pas jouer.

### ✦ Varier une scène (`js/scenevary.js`, `js/bandvary.js`)

Dans l'assistant, le bouton **✦ Varier** de la tête de scène (étapes des musiciens), ou le clic droit sur une scène de la
frise de lecture, ouvre une fenêtre avec la scène telle qu'elle est (**A**) et **trois variantes** (B, C, D), chacune avec une
intention : **Plus de groove**, **Plus léger**, **Plus de mouvement** ou **Autre couleur**. Une variante change les motifs de la
Batterie, de la Basse, de la Nappe (et son voicing), du Clavier, du Guitariste et de l'Arpège, pris dans le style de la
chanson ; les accords et la mélodie ne bougent pas. Chaque carte montre la première mesure de chaque musicien et ce qui
change (●). Un clic sur une carte la fait écouter : pendant la lecture, la scène passe à cette variante au début de la
mesure suivante (avec l'écoute pré-calculée, elle repart du début). **Peut changer** garde un musicien tel quel ;
**↻ Trois autres** tire de nouvelles variantes. **Garder** écrit la variante dans le brouillon, pour **tous les passages**
de la scène ou **à partir du 2ᵉ passage** (les passages suivants deviennent une nouvelle scène, « Couplet 2 ») ; le message
qui suit propose **Annuler**. Claude : `StepSeq.assistantVarier({ scene, ecouter, garder, ou, autres })`.

### Reprendre : une reprise tapée au clavier

L'étape **Style** de l'assistant a deux portes : **Créer** (une chanson dans l'esprit d'une inspiration, comme
ci-dessus) et **Reprendre**, pour faire vite une reprise (`js/band.js`, `coverModel`). On y tape :

- le **titre**, le **tempo** (ou **Tap** : quatre tapes en rythme) et la **tonalité** (**Auto** : déduite du premier
  accord, Am → La mineur, F → Fa majeur ; ou choisie) ;
- une ligne par **partie** : son nom et ses accords, avec la syntaxe de l'atelier Mélodie (`Am | F | C | G`, « | »
  sépare les mesures, `Am F` partage une mesure, « . » prolonge, « % » répète la mesure ; `C/E`, `D/F#`, `Bb`,
  `Fmaj7`, `Do`, `Ré`… acceptés). Sous chaque ligne : les accords lus, avec leur degré et leur rôle, ou l'erreur ;
- l'**ordre des parties** (`Intro Couplet Refrain Couplet Refrain ×2 Outro`, vide : chaque partie une fois).

L'inspiration choisie à gauche devient « le groupe joue à la façon de… » : chaque partie reprend le jeu de la section
de l'inspiration qui lui correspond d'après son nom (couplet → couplet, refrain → refrain ou drop, pont → pont ou
break, intro, outro, solo, pré-refrain ou montée), avec ses musiciens, sur les accords tapés. La basse suit la
basse imposée des accords (`D/F#` : Fa♯). Les étapes suivantes (Chanson, Batterie, Accords, Basse, Nappes, Arpèges, Mélodie, Effets et transitions, Mix, Intégration) sont les
mêmes que pour Créer ; **Créer la chanson** donne au projet le titre et le tempo de la reprise.
Test : `node tests/e2e/cover-wizard.js`.

**♪ Depuis un MP3…** (en tête du formulaire, ou un fichier audio glissé dessus : MP3, WAV, M4A, OGG, 12 min au plus)
remplit le formulaire à partir d'un enregistrement (`js/coveraudio.js`, moteur `js/audiochords.js`). Le fichier est
décodé et écouté dans le navigateur, sans réseau ni IA : attaques et **tempo**, **temps** (programmation dynamique),
notes (chromagramme, accordage estimé), premier temps de la mesure, **accords** majeurs et mineurs par demi-mesure
(lissés, avec la basse imposée : `G/B`), **tonalité** (profil Krumhansl-Kessler et accords), **parties** (blocs de
4 mesures regroupés, nommés Intro, Couplet, Refrain, Pré-refrain, Pont, Solo, Outro d'après leur place, leurs retours
et leur force) et **ordre** (`Refrain ×2`). Une chanson de 4 minutes s'écoute en une à deux secondes. Ensuite, un
lecteur simple : ▶, blocs des parties, forme d'onde et accords sous chaque mesure (un clic part de là) ; un accord
**douteux** est souligné en pointillé, un clic propose deux autres lectures et remplit de nouveau le formulaire ;
**↻ Réécouter** relance l'écoute. Limites : mesure à 4 temps, tempo fixe.

L'écoute trouve aussi les **notes de la basse puis de la mélodie** (`js/audionotes.js`) : chaque pic du spectre vote
pour les fondamentales dont il peut être un harmonique, le poids est moyenné par double croche (calée sur les temps
trouvés), la basse préfère les notes de l'accord, la mélodie celles de la gamme et laisse à la basse ses notes, puis
un Viterbi choisit une hauteur (ou un silence) par double croche. Deux lignes de notes sous les accords (un clic part
de là) ; une note **douteuse** est en pointillé, un clic propose le demi-ton ou l'octave voisins, ou la retire.
**Au piano** : Rien, Accords, Mélodie, Basse ou Tout, joués par-dessus le fichier. **Garder** Mélodie, Basse : chaque
scène reçoit les notes du passage de sa partie le mieux entendu ; elles sont jouées tant qu'on ne choisit pas autre
chose (étape Mélodie « Mélodie du MP3 », étape Basse carte **★ D'après le MP3**), puis deviennent des notes ordinaires
dans la Grille. Mesuré sur les MP3 de `demos/` : basse juste à l'octave près 84 à 99 %, mélodie 48 à 89 % ; une voix
noyée dans le mix donne plus de notes douteuses. Outil Claude : `assistantRepriseAudio({ son, notes })`. Tests :
`node --test tests/audiochords.test.js tests/audionotes.test.js` (chansons synthétisées à tempo, accords, parties et
notes connus), `node tests/e2e/cover-audio.js`.

### Atelier Mélodie : une mélodie sur une grille d'accords

L'atelier **Mélodie** (`js/melodypanel.js`, moteur `js/melody.js`), monté dans l'étape Mélodie de l'assistant Nouvelle chanson, propose une mélodie sur une
piste à partir d'une **grille d'accords** et d'une **structure**, avec la méthode du skill
`composer-melodies-accords-texte` (calculée dans le navigateur, sans réseau ni IA). La vue est simple :

1. **Grille** : `Am | F | C | G` (« | » sépare les mesures, `Am F` partage une mesure, « . » prolonge, « % » répète),
   ou **Reprendre les accords de la scène**. **La mélodie dure exactement la grille** : 4 accords → 4 mesures ;
2. **Structure** : notes par phrase, les phrases se partagent la grille (`8 8` = deux phrases de 8 notes sur
   2 mesures chacune ; `3+5 3+5` = notes par mesure). Vide : automatique (une phrase de 7 notes pour 2 mesures) ;
3. **Piste** : une piste Mono, ou une nouvelle piste « Mélodie » (instrument lead du groupe).

**Générer une mélodie** montre le nombre de notes, la tonalité déduite des accords et la grille de la mélodie : les accords en haut, colorés selon leur fonction (repos, préparation, tension, couleur du mode, emprunt), et les notes en dessous, chacune avec son nom et une couleur selon son type (note de l'accord, couleur, passage / broderie, appoggiature, note de la gamme, tension) ; un nouveau clic en tire une autre ; **Écrire sur la piste** remplace ses notes dans la scène en cours (Ctrl+Z).
Repliés : **Options** (tonalité, tessiture, rythme, fin, et des **paroles** facultatives, découpées en syllabes
françaises, qui remplacent la structure) et **Détails** (hypothèses, contrôles, tableau des notes, export MIDI).
Mélodie : notes de l'accord sur les appuis, notes de passage entre elles, motif repris et varié, respirations en
fin de phrase. Le séquenceur avance par doubles-croches : pas de triolets.

**Intention : le profil mélodique de l'émotion** (`js/melody-profiles.js`). En haut de l'atelier, l'émotion de la
scène (onglet Ambiance), une autre émotion ou « Sans profil ». Chacune des 15 émotions a un profil, tiré de
l'« appui à essayer » du guide MusicEmotion et de la méthode mélodique de la formation (`docs/reference/`) :

- six **axes** (calme/agité, sombre/lumineux, intime/ample visibles ; stable/incertain, retenu/exubérant,
  régulier/flottant dans **Réglages fins**) qui donnent les notes par mesure, l'ambitus, le registre, le goût pour
  les sauts et le rythme ;
- le **contour** de la phrase (arche, montée, descente, plateau, vagues), la **note visée** sur les appuis
  (fondamentale, tierce, quinte, couleur du mode — la sixte majeure pour l'espoir —, note pivot), la **fin**
  (fermée, ouverte, suspendue), les **ornements** permis (passage, broderie, retard, appoggiature, anticipation ;
  seulement sans paroles), la **reprise du motif** (répétition variée, séquence, registre, renversement,
  augmentation, diminution, fragmentation, décalage) ;
- le **motif de départ** (Auto, Arche 1–3–5–3, Appel et retenue, Note répétée, Note commune) et la **note pivot**
  (une note commune à plusieurs accords de la grille, qui change de rôle de l'un à l'autre).

Le résultat montre ce que le profil demandait et ce que fait la mélodie (note visée entendue, sommet de la phrase,
fin), puis six repères descriptifs (tessiture, mouvement conjoint, notes répétées, attaques par mesure,
respirations, cellule rythmique reprise). **Variante B** recompose avec la même graine en changeant un seul levier
(contour, fin, note visée ou reprise), pour comparer à l'écoute. L'onglet Ambiance montre la **mélodie conseillée**
de chaque émotion ; dans Band, l'émotion de chaque scène (étape Accords) guide aussi la mélodie (contour, note
visée sur les temps forts, registre, fin) ; à l'étape Mélodie de l'assistant, c'est ce même panneau qui compose la
mélodie de chaque scène.

### ✦ D'après une émotion (`js/emotionsong.js`, `js/songrefs.js`)

Dernière tuile de l'étape Style. On choisit un style et une à trois émotions pondérées ; StepSeq cherche les chansons
de référence les plus proches et en déduit la chanson, affichée avant d'être appliquée :

- **la table de référence** (`js/songrefs.js`) : 287 chansons connues (16 à 36 par style, plus 30 musiques de film)
  réduites à leurs données : style et orientation, tempo, tonique et mode, émotions pondérées, grilles en degrés par
  type de scène, forme, instruments, et l'inspiration de l'assistant qui reprend déjà le morceau. Jamais de mélodie ni
  de paroles. Les valeurs sont à vérifier (Hooktheory, Tunebat, PMEmo) : une correction = une ligne ;
- **les chansons modèles** : proximité = émotions en commun et distance valence / énergie / tension (`SS.EMOTIONS`),
  × style (même style 1, style voisin 0,55, autre 0,2) ;
- **tempo** : moyenne des modèles du style (poids = proximité²), poussée ou freinée par l'énergie du mélange, dans la
  plage du style ; **mode** : vote moitié émotions (leurs propositions), moitié modèles, côté clair ou sombre d'abord ;
  **tonique** : la plus fréquente chez les modèles du même côté ; **orientation et forme** : le modèle le plus proche ;
- **groupe** : celui de l'inspiration la plus proche, plus des musiciens appelés par les émotions (arpège pour
  l'émerveillement, cordes pour le triomphe ou l'espoir, piano pour une émotion intime) ;
- **scènes et accords** : chaque scène garde le mélange (pastille) en penchant vers l'émotion la plus calme, la plus
  énergique ou la plus tendue selon son rôle ; sa grille vient des modèles ou des propositions des émotions, si 80 %
  de ses notes tiennent dans le mode ; un clic sur une scène montre les autres grilles.

**Créer cette chanson** règle l'assistant par son pont (`SS.band.claude`) : inspiration, tempo, tonalité, scènes
(nom, 8 mesures), arrangement, accords et émotion de chaque scène, musiciens ajoutés ; l'étape Scènes s'ouvre et tout
se retouche comme d'habitude.
Fenêtre : `js/emotionsongpanel.js` ; outil Claude `assistantEmotion` ; tests `node --test tests/emotionsong.test.js`,
`node tests/e2e/emotion-song.js`.

**Par scène** (bouton en haut de la fenêtre, `js/emotionarcpanel.js`, `SS.emotionSong.deduceArc`) : l'émotion évolue au
fil de la chanson. Une émotion par moment (Couplet, Montée, Refrain, Pont, Fin) ou une trajectoire toute faite (De
l'ombre à la lumière, Montée en puissance, Le refrain se brise, Après la tempête, Rêve éveillé). Le mélange des moments
donne la forme, le tempo (le même partout) et le groupe ; la tonalité de départ suit l'émotion du couplet. Chaque scène
prend le mode de son émotion : même famille → même tonique ; famille opposée → tonalité **relative** (ou **homonyme**,
bouton ⇄). Avant un changement de tonalité, la dernière mesure joue la dominante (V7) de la suivante (**charnière**). Son
énergie (type de scène + émotion) décide qui joue et si la batterie est pleine, en demi-temps ou absente. Quand le refrain
porte une émotion qui monte et revient, le **dernier refrain** peut monter d'un ton (scène à part). La trajectoire
s'affiche en courbe (hauteur = énergie, couleur = émotion, pointillé = lumière) et s'écoute en aperçu au synthé.

**Musique de film** (style 🎬 dans la liste, `js/filmemotion.js`, `js/filmemotionpanel.js`) : la fenêtre passe en
**Par passage** (une émotion par passage de l'image : nom, émotion, durée en secondes, ⚡ synchro forte, 💬 dialogue, ou
une histoire toute faite : Le danger approche, Les adieux, La découverte, La traque, Le retour à la vie) ou **Toute la
scène** (jusqu'à trois émotions et une durée : thème, sommet avec la synchro, fin calme). Elle en déduit l'énergie et la
tension de chaque passage, la tonalité (l'entrée quand elle tranche, sinon le mélange et les musiques de film proches),
l'effectif de l'orchestre (Intime, Romantique, Épique, Mystère), le motif du thème (passage de la synchro, sinon le plus
long ; il se tait sous le dialogue) et le tempo : **un tempo calé** sur la synchro, ou **par passage** (conseillé quand les
émotions sont très éloignées). Le vrai moteur de la musique de film (`SS.film`) donne mesures, harmonie, nuances,
articulations et percussions, montrées sur une frise en secondes et une carte par passage, avec un aperçu au synthé.
**Créer cette scène** ouvre l'assistant Musique de film sur « Ma scène », réglée (repères, tonalité, thème, effectif).
Outil Claude : `assistantEmotion({ style: 'film', histoire | passages | emotions + duree, tempo, orchestre })` ; tests
`node --test tests/filmemotion.test.js`, `node tests/e2e/emotion-song.js`.

### 🎬 Musique de film (`js/film.js`)

Tuile **🎬 Musique de film** de l'étape Style. On décrit la scène à l'image : entrée et fin de la musique (en secondes),
puis des **repères** qui ouvrent chacun un passage avec son émotion (10, une couleur chacune), sa tension et son
énergie (1 à 5), une synchro forte (le tempo est calé pour qu'elle tombe sur un premier temps), un dialogue (la musique
baisse de 4 dB) ou un point d'orgue. Un passage peut avoir son propre tempo. `SS.film.spec` en tire un plan de chanson
au format de `js/band-songs.js` ; l'orchestre étendu (`js/orchestra.js`) joue le thème, transformé selon l'émotion du
passage. Le mix est fait pour l'image (réverbe par famille d'instruments, stems par famille à l'export).
Modèles : « La lumière revient », « La poursuite », « Les grands espaces » et « Ma scène » (libre). Les mélodies
« dans l'esprit de » restent toujours originales. Tests : `node --test tests/film.test.js`.

### 🎓 Tutoriel musique de film (`js/tutorial.js`)

Le bouton **🎓 Tutoriel** de la carte de scène du film ouvre un coach à droite de l'assistant : chaque leçon donne une
consigne courte, éclaire le contrôle à utiliser, fait écouter, puis vérifie le geste toute seule. Les leçons travaillent
sur une scène d'exercice et n'écrivent rien dans la chanson. La progression est gardée dans le navigateur. Aujourd'hui
9 leçons (L'intention, Repérer et synchroniser, Le tempo calé, Le motif, L'harmonie de film, Tension et énergie,
Orchestrer, Mixer à l'image, Livrer) ; les écoutes jouent le piano, les cordes et le cor de l'orchestre VSCO. La leçon
Livrer règle l'export (WAV 48 kHz / 24 bits, stems par famille). Puis le **projet guidé** « La lumière revient » :
le modèle s'ouvre dans l'assistant, on ajoute et on écoute ses couches avec l'image (piano, altos et violoncelles,
violons, cor, synchro avec les percussions d'orchestre), puis « Générer et écouter ». Enfin l'**examen « Ta scène »** : on part
de sa propre scène (ou d'une scène vierge), et une fiche de 10 points se remplit toute seule depuis l'assistant
(intention, trajectoire, repères, tempo calé, thème, harmonie à la synchro, courbes, dialogue, couleur de
l'orchestre, export). Chaque point à revoir a un bouton « Montrer » qui éclaire le bon réglage ; 5 exercices du guide
se cochent à la main.

### Échantillonneur : pistes Boucle (`js/sampler.js`, `js/samplerui.js`)

Une piste **Boucle** (famille « Échantillonneur » de la fenêtre Nouvelle piste ; `sampler` dans le code) joue un son
enregistré calé sur le tempo de la chanson, comme un Clip de la MPC. Sa fenêtre (étiquette ◉ BOUCLE de l'en-tête, ou
clic sur sa bande dans la Grille) : à gauche **Mes sons**, les 116 sons de départ libres de droits, dont 14 boucles French touch (`samples/depart`,
`js/depart.js`) et les sons importés (▷ pour écouter, **Importer un son** ou fichier glissé dans la fenêtre) ; à droite
le son choisi, sa longueur en **mesures** (devinée d'après la durée, − / ＋ si elle est fausse ; le tempo d'origine en
découle), **Normaliser**, **À l'envers**, **Écouter**, sa forme d'onde, le **Warp** (**Étirer** : suit le tempo sans
changer de hauteur, d'un seul tenant (étirement WSOLA calculé à l'avance, pour les voix, accords, guitares) ;
**Rythmique** : chaque double croche repart sur son temps, attaques intactes (batterie, choisi d'office pour les boucles
de batterie) ; **Platine** : la vitesse et la hauteur suivent le
tempo ; **Sans** : vitesse d'origine), la **Hauteur** (− / ＋ en demi-tons, durée gardée) et le **filtre DJ**. Dans la Grille, la bande montre la forme d'onde répétée sur
la scène ; la boucle repart au début de chaque bloc de l'arrangement ; Muet par scène, volume, effets, automation,
Figer et Exporter fonctionnent comme sur toute piste. Un son glissé sur la Grille, ou ouvert par **Ouvrir un
fichier…** (WAV, MP3, AIFF, FLAC, OGG, M4A), devient une piste Boucle. Un son importé reste dans le navigateur
(IndexedDB « stepseq-sounds », liste « Mes sons » dans localStorage) : la chanson ne garde que sa clé et son nom.
**Une chanson avec ses sons** (`js/songsounds.js`, `js/songsoundsui.js`) : Enregistrer sous… d'une chanson qui utilise
des sons de Mes sons propose **Joindre mes sons** (décoché d'office ; nombre et poids des sons) : coché, elle devient un
`.stepseq.zip` (la chanson + ses sons), qui s'ouvre par Ouvrir un fichier… et range ses sons dans Mes sons. Sur Google
Drive, les sons vont à côté (« Titre - sons.zip ») et reviennent à l'ouverture ; le téléphone a la même case dans Exporter
▸ Fichier StepSeq. Une chanson ouverte sans ses sons signale **Son absent** (message, et bandeau dans la fenêtre du
Sampler) avec **Retrouver…** : on choisit le fichier (plusieurs à la fois : les autres sons absents de même nom suivent).
**Mode Tranches** (bouton Boucle | Tranches | Instrument en haut de la fenêtre, `js/samplerpads.js`) : le son est découpé et chaque
tranche va sur un **pad** (programme Drum de la MPC). **Découper** : Aux attaques (seuil), en Parts égales (4, 8, 16, 32)
Au temps (1/4, 1/8, 1/16) ou **Au doigt** : ● Taper (ou Espace) fait tourner la boucle et chaque Espace (ou pad du
clavier) pose le début d'une tranche, recalé sur l'attaque la plus proche ou, avec Aimanter, sur la grille 1/16 ou 1/8
(16 tranches au plus, ↶ Dernière, Tout effacer, Échap arrête) ; sur la forme d'onde, un trait se glisse (hors du son :
il disparaît, et la découpe passe Au doigt), double-clic en ajoute un, clic droit l'enlève. **Un .zip = un kit**
(`js/samplerkit.js`, `js/samplerkitui.js`) : un .zip de sons courts (Ouvrir un fichier…, glissé sur la Grille, ou
Importer de la fenêtre) ouvre « Un kit de N sons » : chaque son va sur un pad, **Par type** d'après son nom (grosse
caisse pad 1, caisse claire 2, charleston fermée 3, clap 4, toms 5–6, charleston ouverte 7, percussion 8…) ou **Par
nom**, 32 au plus (banque B), un son de plus de 4 s décoché, deux pads s'échangent en les glissant, clic pour écouter,
« Garder aussi chaque son dans Mes sons ». Les sons sont mis bout à bout dans un seul son de Mes sons (« kit · N pads »,
noms et débuts des pads gardés) et la piste Tranches a une tranche par son ; un .zip de projet Ableton s'ouvre toujours
comme un projet. Les pads (4 banques de 16, pad 1 en bas à gauche) se jouent au clic ou au clavier
(1 2 3 4 / A Z E R / Q S D F / W X C V) ; chacun a sa Hauteur, son Volume, son groupe de **Coupure** (un pad coupe ceux
du même groupe) et son Sens. Le **Motif des tranches** est fait des notes de la piste (pad 1 = Do1, note 36) : on le
dessine dans la fenêtre ou dans la Grille ; **D'origine** remet chaque tranche à sa place (la boucle se rejoue telle
quelle, et suit le tempo de la chanson), **Mélanger** les redistribue, **Effacer** vide la scène. En Tranches, la piste
a ses cases et son piano roll comme toute piste instrument. **16 niveaux** (16 Levels de la MPC) : le pad choisi est
copié sur les 16 pads d'une banque libre, du plus doux au plus fort (Force), du plus fermé au plus ouvert (Filtre) ou du
plus grave au plus aigu (Hauteur, pad 5 = sa hauteur) ; les copies restent dans la piste, le motif peut les jouer ;
**Non** vide la banque affichée. **Répétition** (Note Repeat) : un pad tenu (souris ou touche) se répète en 1/8, 1/16,
1/16 T ou 1/32 du tempo de la chanson.
**Mode Instrument** (Keygroup de la MPC) : le son est joué à la hauteur des notes de la piste, comme un clavier (piano
roll de la Grille). **Note d'origine** : la note que le son joue tel quel (devinée d'après la tonalité du son, ex. « Mi3 »,
sinon Do4) ; **Jeu** : Tenue (le son s'arrête avec la note) ou Entier (jusqu'au bout). Les 16 pads jouent les notes de
la note d'origine − 4 (pad 5 = note d'origine) à + 11, une banque plus haut à chaque lettre ; la répétition marche aussi.
**Pads d'effets** (mode Boucle, colonne de droite, `js/samplerfx.js`, Flex Beat de la MPC) : Bégaie 1/16 et 1/8, À
l'envers, Scratch, Coupure (1/32), Filtre, Arrêt (de bande), Silence ; tenus pendant la lecture (souris ou 1 2 3 4 /
A Z E R), ils changent ce que joue la boucle. **● Enregistrer** : pendant la lecture de la scène en boucle, l'effet tenu
s'écrit dans la piste au pas près (des notes 0 à 7, propres à la scène), une prise = un Ctrl+Z ; **Effacer** les retire.
**● Rééchantillonner** (Resample) : la piste seule, telle qu'on l'entend dans la scène (motif, Warp, effets, filtre),
devient un son de « Mes sons » calé sur les mesures de la scène. **Tranches → sons** (mode Tranches) : chaque tranche
devient un coup de « Mes sons ». **● Micro** (sous Importer) : enregistre le micro ou l'entrée de la carte son (une
minute au plus) dans « Mes sons » ; comme tout son importé, il reste dans le navigateur. Une **vidéo** importée ou glissée
(.mp4, .mov, .webm) ne donne que son son (WAV, 5 minutes au plus).
Outils Claude : `boucle` (dont `mode: "tranches"` ou `"instrument"`, `decoupe`, `motif`, `racine`, `jeu`), `pad` (dont
`niveaux`), `effet`, `reechantillonner`, `tranchesEnSons`, `mesSons`. Tests : `node --test tests/sampler.test.js`, `node tests/e2e/sampler.js`.

**Musicien Sampler de l'assistant** (`js/samplerband.js`, `js/samplerbandui.js`). Dans Nouvelle chanson, « + Musicien »
propose le type **Sampler** : on choisit sa boucle (★ du style d'abord, puis Mes sons et toute la bibliothèque) ; la
**Tonalité** compare celle de la boucle à celle de la chanson et propose **Transposer de −1**… quand elles ne
s'accordent pas. Son étape règle, scène par scène, l'un des **7 jeux** : Entière, Filtrée, Le filtre s'ouvre, Le filtre se
ferme (courbe du Filtre DJ de la piste), Hachée (en Boucle : pads d'effets Coupure, À l'envers, Bégaie en rythme ; en
Tranches : les tranches mélangées), Bégaie en fin (dernière mesure), Ne joue pas (effet Silence) ; le jeu ★ suit
l'énergie de la scène (intro filtrée, montée qui s'ouvre, coupure muette, fin qui se ferme). La carte « La boucle, pour
toute la chanson » règle Jouée (Boucle | Tranches), le Warp et la transposition. À la création, il devient une piste
Échantillonneur ; dans l'autre sens, une piste Boucle ou Tranches de la Grille redevient un musicien Sampler. Le modèle
**Disque rayé** propose « La boucle du disque » : jouée par les musiciens (cordes, cuivres, guitare) ou **Ta boucle**,
un musicien Sampler qui suit le filtre écrit dans le modèle (`sec.auto.sampler`). Outils Claude : `assistantMusicien({
ajouter: 'sampler', son })`, `assistantSons({ type: 'sampler' })`, `assistantJeu({ musicien, scene, motif: 'filtree' })`.
Tests : `node --test tests/samplerband.test.js`, `node tests/e2e/sampler-musician.js`.

### Pistes génératives (`js/ambient.js`, `js/ambientpanel.js`, `js/ambientlane.js`)

Une piste générative (famille « Génératif » de la fenêtre Nouvelle piste ; `ambient` dans le code) joue **un** module
génératif, choisi à la création : 🌿 **Jardin** (grains, boucles de longueurs différentes, drone, pluie),
🏔 **Paysage** (graines placées du grave à l'aigu et du loin au proche, vent dans des résonateurs) ou 🎞 **Fresque**
(5 couches dont on dessine la présence sur toute la chanson). Les notes suivent les accords de la scène (ou sa gamme).
L'étiquette du module, dans l'en-tête de la piste, ouvre ses réglages. Dans la Grille, la piste n'a ni cases de
notes ni piano roll (le module choisit ses notes) : une **bande** montre sa présence dans la scène (la part de sa courbe
sur toute la chanson, à retoucher en glissant dessus), les accords suivis (ou la gamme) et, pendant la lecture, un
point par note jouée (`js/ambientlane.js` ; outil Claude `presence`). « Ambient » désigne seulement le **style**
de l'assistant (nappes, piano épars). Tests : `node --test tests/ambient.test.js`, diagnostic du son :
`node tests/e2e/ambient-diag.js`.

**Musicien Ambient de l'assistant.** Dans Nouvelle chanson, « + Musicien » propose aussi le type **Ambient** : on choisit
son module (Jardin, Paysage ou Fresque), un module par musicien. Son étape règle, scène par scène, s'il joue, sa
**présence** (Lointain, Discret, Présent, Premier plan), son **mouvement** dans la scène (Stable, Monte, Descend,
Respire) et son **hasard**. La frise « Présence sur toute la chanson » est calculée des scènes et se redessine à la
souris (↺ pour revenir au calcul). Réglages… ouvre la fenêtre du module ; Suit les accords et l'envoi Cosmos sont sur la
carte. Les dix modèles du style Ambient ont un musicien Ambient d'office. À la création, il devient une piste
générative ; dans l'autre sens, une piste générative de la Grille redevient un musicien Ambient (une courbe dessinée
dans la Grille est gardée). Outils Claude : `assistantMusicien({ ajouter: 'ambient', module })`,
`assistantJeu({ presence, mouvement, hasard })`. Tests : `node --test tests/ambient-musician.test.js`,
`node tests/e2e/ambient-musician.js`.

**Motifs de cordes de l'Orchestre (`js/orchjeux.js`).** L'étape Orchestre choisit, scène par scène, le **motif** des cordes
parmi **13** (dans le code : « jeux »), rangés en familles : **Tenues** (Tenues, Tenues qui enflent, Tenues hautes), **Rythmes** (Pizzicato,
Ostinato spiccato, Coups, Trémolo), **Lignes** (Contrechant dans les silences de la mélodie, Unisson, Arpège des altos) et
**Transitions et fins** (Montée, Trait disco, Accord final) ; « Orchestration » garde l'écriture d'orchestre sans jeu.
Cinq effectifs de cordes s'ajoutent : **Cordes pop**, **Quatuor**, **Cordes disco**, **Cordes épiques**, **Pizzicato** ; leurs
jeux ★ dépendent du type de scène et le premier est joué d'office (« auto »). Les autres effectifs gardent
l'orchestration d'office, et un motif choisi n'y touche que les cordes (bois, cuivres, harpe gardent leur rôle). Le choix
se fait sur la carte Motif commune (« Orchestre de « Scène » », motif joué, « Joue dans cette scène » à droite, l'effectif
en ligne fixe avec la densité, familles avec « ★ Pour cette scène », Surprends-moi, description au survol, vignette des
attaques : archet, pincé, sautillé, tremblé ; pied « Scènes : Cette scène | Même type | Toutes »). Le motif
choisit le son : les notes pincées, sautillées ou tremblées partent sur les pistes « pizzicato », « spiccato » ou
« trémolo » de l'effectif (sons VSCO 2), sinon elles restent à l'archet, courtes. Une ligne par pupitre : rôle et façons de
jouer, ses notes sur la scène, registre, M / S (le pupitre avec ses pistes d'articulation). La densité reste : légère sans
contrebasses, pleine avec les contrebasses doublées à l'octave. La Nappe garde les cordes synthé. Outils Claude :
`assistantMotifs` (les jeux, leur famille, les ★), `assistantJeu({ motif: 'pizz' })`. Tests :
`node --test tests/orchjeux.test.js`, `node tests/e2e/wizard-orch-jeux.js`.

**Section de cuivres de l'assistant (`js/horns.js`).** « + Musicien » propose le type **Cuivres** : une section où
chaque musicien a sa partie et sa piste, mais où tous jouent ensemble. On choisit une formation parmi dix (big band,
soul, funk, disco-funk, salsa, ska, rock à cuivres, musique de film, Nouvelle-Orléans, brass band ; ★ celle du style).
L'étape Cuivres choisit, scène par scène, le **motif** de la section parmi **13** (dans le code : « jeux »), rangés en familles : **Riffs** (le jeu
du style : Réponses entre pupitres, Accents syncopés, Mambo 2-3, Thème aux cors… ; Question-réponse ; Unisson ;
Contre-chant), **Coups** (ceux du style, sur 2 et 4, anticipés), **Tenues** (Tenues, Tenues qui enflent, Nappe douce) et
**Transitions et fins** (Montée, Fin, Coup d'arrêt), écrites sur toute la scène. Certains prennent le nom du style
(salsa : Moña, Cierre ; big band : Shout final). Les jeux marqués ★ conviennent au type de scène (intro : Tenues qui
enflent, couplet : Coups anticipés, montée : Montée, refrain : le jeu du style, pont : Unisson, fin : Fin) ; le premier
est joué d'office (« auto »). S'y ajoutent les **50 motifs** du fichier « 50 motifs pour sections de cuivres et
saxophones » (`docs/reference/cuivres-50-motifs.md`, converti par `node tools/horns-motifs.js` en `js/horns-motifs.js`),
cinq par formation, chacun avec son numéro : chaque partie va au musicien du même instrument, un musicien sans partie
double la plus proche de son registre, et le motif est recalculé sur les accords de la scène. Les motifs conseillés pour
un type de scène passent en tête des ★ ; ceux qui finissent ou relancent se jouent sur les dernières mesures. On règle
aussi la **nuance**. Le choix se fait sur la carte Motif commune, comme pour la Basse : « Cuivres de « Scène » » et le
motif joué, « Joue dans cette scène » à droite, la formation en ligne fixe (avec la nuance et « + Musicien »), familles avec
« ★ Pour cette scène » et leurs compteurs, Surprends-moi, cartes avec la vignette des attaques sur la scène (la
description et le numéro du fichier au survol), pied « Scènes : Cette scène | Même type | Toutes ».
Chaque jeu est recalculé sur les accords de la scène, degré par degré, chaque musicien dans son registre ; swing 2/3 pour
le big band. Une ligne par musicien : interrupteur (joue ou non dans la scène), rôle (Dessus, Harmonie, Basse), sa
partie, son registre, M / S ; à la lecture, un curseur défile sur chaque ligne et la note qui sonne s'allume. « + Musicien » ajoute une doublure (4 au plus). Sons : trompette et cor VSCO 2 ;
saxophones alto, ténor et baryton MTG, trombone et trombone basse de l'Iowa, tuba War Tuba (bibliothèque libre,
voir Sons) ; cornet, bugle, saxhorns, euphonium et sousaphone empruntent le son le plus proche. Outils
Claude : `assistantMusicien({ ajouter: 'cuivres', son: 'funk' })`, `assistantMotifs` (les 13 jeux, leur famille, les ★), `assistantJeu({ motif })`.
Un modèle de chanson peut avoir sa section d'office (musicien `m('horns', …, { horns: true, form })`) et écrire le jeu de
chaque scène (`horns: 'sig' | 'fin' | …` dans ses sections) : c'est le cas de « Calle de la Luna ».
Tests : `node --test tests/horns.test.js`, `node tests/e2e/wizard-horns.js`.

### Fiche Scène (`js/scenesheet.js`)

Un double-clic sur une scène (case de la frise ou bloc de l'arrangement, dans la Grille comme dans l'assistant) ouvre un
tiroir à droite : nom, longueur, **tempo de la scène**, émotion, énergie et tension, tonalité et accords par mesure,
instruments qui jouent ou se taisent, mouvements et enchaînements. La grille reste jouable à gauche ; ‹ › passent
d'une scène à l'autre.
La rubrique **Tempo et durée** règle aussi la **longueur de la scène en mesures** (1 à 64 dans la Grille, comme le
sélecteur Mesures ; 4 à 32 dans l'assistant, comme l'étape Scènes) ; Ctrl+Z annule.

### Figer une piste et jauge CALCUL (`js/freeze.js`, `js/calcul.js`)

Tout le son est calculé sur un seul fil audio : avec plusieurs Juno, il décroche. Le bouton **❄** d'une piste
l'enregistre une fois (rendu hors temps réel, comme l'export) puis la joue depuis cet enregistrement ; la console, les
effets et les envois restent en direct. Notes et son sont verrouillés jusqu'à **Dégeler**. La jauge **CALCUL** de la
barre du haut montre la charge du moteur (100 % = une seconde de calcul par seconde de son) ; sa fenêtre détaille le
calcul par piste et propose **❄ Figer les plus lourdes**.

### Auto Mix : mixage et mastering guidés

Dans la console **Mix** :

- **↺ Tout réinitialiser** remet tout le mix à zéro : faders par défaut, égaliseurs à plat, compresseurs et
  limiteurs coupés, panoramiques au centre, Master d'origine (glue et limiteur de sécurité), mastering coupé. Les
  effets de son des pistes (chorus, écho, reverb, sidechain) et les retours partagés sont conservés.

**Ctrl+Z** annule cette réinitialisation en une fois.

Le panneau **Auto Mix** s'ouvre automatiquement à droite des tranches avec la console **Mix**. Deux grands
boutons lancent les traitements : **Pilote auto** démarre le cycle automatique et masque les conseils manuels ;
**Conseils** arrête le pilote, affiche les onglets **Mixage** et **Mastering** et lance la lecture pour analyser
le morceau. Les commandes **A/B**, **Réécouter** et **Tout accepter** restent disponibles dans ce mode.
L'objectif et les textes d'aide sont masqués dans le panneau ; l'objectif reste réglable dans les préférences.
Pendant la lecture, l'assistant
écoute le morceau (`js/automix-listen.js` : analyseurs FFT sur chaque piste, sur le Master avant mastering et sur
la sortie stéréo), note sept critères de 0 à 100 et propose des conseils chiffrés (`js/automix.js`, fonctions pures
testées) que l'on **accepte**, **ajuste** (25 à 150 %) ou **refuse** (`js/automixpanel.js`) :

| Critère | Mesure | Cible |
|---|---|---|
| Volume perçu | LUFS intégré, true peak (EBU R128) | Celle du style de la chanson (`js/mixref.js`, ex. Pop / synthwave −12,5, Électro −12, Musique de film −18), ou Streaming −14, Club −8 LUFS ; ≤ −1 dBTP |
| Dynamique | PLR (crête − LUFS), réduction de gain des compresseurs | PLR 8–13 dB (synthwave) ; ≤ 6 dB par piste |
| Balance tonale | Énergie par bande d'octave comparée à la courbe du style | ±2,5 dB en moyenne par bande |
| Équilibre des pistes | Écart de niveau entre les pistes qui jouent ensemble, comparé aux écarts entre rôles | ±3,5 dB autour de la place du rôle |
| Graves | Recouvrement kick ↔ basse vers 63 Hz, grave inutile ailleurs, graves en mono | < 40 %, corrélation > 0,85 |
| Stéréo | Corrélation, équilibre G/D, largeur | corrélation > 0,2 |
| Marge avant mastering | Crêtes du Master avant le mastering | −6 à −1 dBFS |

- L'**objectif** est proposé d'après le style des pistes du Band et se change dans les préférences.
- Les conseils suivent l'ordre d'un ingénieur du son : mixage (niveaux, graves, égalisation, dynamique, stéréo,
  espace) puis mastering. Chaque conseil accepté passe par les réglages de la console (Ctrl+Z l'annule).
- **A/B** compare le mix d'origine et le mix actuel à volume égal ; **Réécouter** mesure l'effet des changements.
- **Chaînes de traitement** : une piste à plat reçoit une chaîne de départ (égaliseur, compresseur, limiteur) tirée
  des règles par rôle du Band, avec le seuil du compresseur calé sur la crête mesurée à l'entrée de la tranche ;
  un Master à plat reçoit une chaîne de mastering (égaliseur, glue 2:1, graves en mono, largeur, écrêtage doux,
  limiteur −1 dBTP, gain d'entrée réglé sur l'objectif). Modules à cocher un par un, **Essayer** sans enregistrer.
- Corrections des pistes traitées : compresseur trop appuyé ou inactif, attaque trop rapide, limiteur permanent.
- **Préférences** (roue dentée) : ce que l'assistant peut modifier (volumes, EQ, compresseurs, panoramique,
  sidechain, envois, EQ du Master, mastering), l'objectif par défaut, le niveau de détail, la durée d'écoute.
- Les courbes de référence et les niveaux par rôle sont relevés sur les 20 chansons du Band
  (`tools/automix-calibrate.js`).
- **Garde-fous** : l'équilibre des pistes se mesure entre pistes qui jouent ensemble (une intro à deux pistes ne
  fausse plus rien). La référence est la médiane des pistes comparées : une basse trop forte ne devient pas
  le modèle des autres. Le pilote baisse d'abord les pistes en excès et ne remonte pas les autres tant que cet
  excès demeure. Les corrections globales de niveau passent ensuite ; le fader du Master est retiré des mesures. Une piste rare (un clap toutes les 16 mesures) est jugée dès deux relevés. Les creux d'égaliseur posés
  par l'assistant s'arrêtent à −6 dB, les shelfs du Master à ±4 dB, le gain d'entrée du mastering avance de 5 dB au
  plus par conseil et plafonne à +15 dB.
- **✈ Pilote auto des faders** (`js/automix-pilot.js`) : l'assistant règle lui-même l'équilibre pendant la lecture,
  comme à l'oreille. Il choisit la piste la plus éloignée de sa place, fait glisser son fader d'un petit pas
  (2 dB au plus, 1,5 dB/s), puis la réécoute avant d'y retoucher ; après un aller-retour, ses pas s'affinent. Si le
  mix sature au Master, toutes les pistes descendent ensemble et le gain d'entrée du mastering compense. Un journal
  horodaté liste chaque geste, avec une fiche pour l'action en cours ; la tranche est sélectionnée et le fader
  ou le gain Master en mouvement est illuminé. Les conseils manuels de mixage et mastering sont masqués tant
  que le pilote est actif. Chaque geste est une étape Ctrl+Z ; un fader touché à la main n'est plus piloté. Pause
  automatique en solo et pendant l'écoute A.
- **Largeur d'Auto Mix** : glisser le bord gauche du panneau (ou utiliser les flèches une fois la poignée
  sélectionnée au clavier). La largeur est mémorisée ; sur petit écran, le panneau reste empilé sous la console.
- **Pilote du Master** : le traitement global fait partie du cycle automatique complet. L'équilibre des pistes passe
  d'abord. Après 10 secondes d'écoute fraîche, le pilote agit sur un module à la fois : graves et aigus par pas
  de 0,5 dB (±4 dB maximum), compression légère à 1,5:1 quand le compresseur est coupé, puis adaptation du seuil
  selon la réduction mesurée. Le limiteur true peak du mastering actif garde un plafond d'au plus −1 dBTP et
  son gain avance par pas de 0,5 dB vers l'objectif ; si ce module est coupé, le limiteur de la tranche Master
  protège les crêtes à −1 dBFS. Le gain n'est pas augmenté lorsque les attaques sont déjà trop écrasées.
  Chaque geste est visible dans la console et annulable par Ctrl+Z. Retoucher un module le retire du pilotage
  pour la séance. Les autorisations des préférences et un budget de gestes par module limitent les corrections.
- **Traitements piste par piste** : le cycle complet est toujours actif, sans cases de sélection.
  Après l'équilibre des faders, le pilote examine les pistes entendues une à une : EQ selon leur rôle,
  compression calée sur la crête d'entrée mesurée, limiteur si les crêtes le nécessitent. Les tranches déjà
  traitées sont également vérifiées et corrigées d'après le diagnostic. Les modules inutiles restent coupés.
  Après chaque piste, dix secondes de nouvelles mesures du mix complet sont prises ; l'équilibre des faders
  est revérifié avant la suivante. Le Master global est ensuite traité. Une piste silencieuse reste en attente
  sans bloquer les autres. Le panneau indique la phase et le nombre de pistes vérifiées ; la tranche et son
  module en cours de réglage sont mis en évidence. Chaque geste s'annule avec Ctrl+Z et un module retouché
  à la main est laissé à l'utilisateur pour le reste de la séance.

**Panoramique automatique** : intégré aux traitements de chaque piste. Les positions suivantes sont des
valeurs de départ modérées, pas des normes universelles ; inverser les côtés reste un choix artistique.
Le pilote respecte l'autorisation Panoramique des préférences et laisse une commande retouchée à la main.

| Rôle | Position proposée |
|---|---|
| Kick, basse, caisse claire, clap, lead / voix principale | Centre |
| Charleston fermé / ouvert | Droite 20 % / gauche 20 % |
| Cymbales, toms, percussions | Alternance gauche / droite à 25–35 % |
| Arpèges | Alternance droite / gauche à 30 % |
| Claviers / guitares d'accompagnement | Alternance gauche / droite à 20 % |
| Nappes | Alternance gauche / droite à 15 % |

Ces proportions sont des choix conservateurs du projet.

**Effets du Master** : module séparé avec saturation douce, chorus stéréo lent et réverbération courte
(0,7 s, graves filtrés à 180 Hz). Chaque effet dispose de son activation et de son dosage ; le bypass général
conserve les réglages. Le module démarre en bypass et reste transparent dans les anciens projets.
Les effets précèdent l'EQ, la compression et les limiteurs ; l'autopilote ne change pas ces effets créatifs.

Outils de mesure (Playwright + Chromium, rendu hors temps réel de StepSeq) :

```bash
node tools/render-band-song.js levels auto levels.wav
```

```bash
node tools/measure-levels.js
```

```bash
node tools/band-drive.js
```

```bash
node tools/automix-calibrate.js all > automix-mesures.json
```

Les pistes créées par Band sont marquées dans le projet. Si le projet en contient déjà, une confirmation propose
de **remplacer** ces pistes Band par le nouveau groupe (en signalant celles qui contiennent des notes ; Ctrl+Z pour
revenir en arrière) ou de **garder et ajouter**. Les pistes créées sans Band ne sont jamais supprimées.

### Pistes instrument

Le bouton à curseurs de l'en-tête ouvre la fenêtre de **sound design** (oscillateur, filtre cutoff / résonance / enveloppe, ADSR, glide, niveau, panoramique, saturation), inspirée des paramètres de strudel.cc. Elle est organisée en onglets verticaux (VCO, Filtre, Enveloppes, LFOs avec sous-onglets LFO 1 | LFO 2, Glide, Sortie), avec un résumé des réglages sous chaque onglet ; taille fixe, dernier onglet retenu :

- filtre passe-bas, passe-haut, passe-bande ou coupe-bande, avec 4 modèles (comme `ftype()` de strudel) :
  **12 dB**, **24 dB**, **Ladder** (4 pôles façon Moog, avec drive) et **SEM** (variable d'état façon Oberheim) ;
- **glide** : *Portamento* (chaque note glisse depuis la précédente) ou *Glide legato* (façon Moog : seulement
  entre notes liées, sans redéclencher les enveloppes) ;
- onde **Pulse** avec sa **largeur d'impulsion** (5 à 95 %) : deux dents de scie décalées, donc sans repliement ;
  la largeur suit la hauteur pendant un glide ;
- **LFO 1 et LFO 2** (`js/modulation.js`) : destination (**Hauteur**, **PWM**, **Cutoff**, **Volume**, **Pan**),
  forme (sinus, triangle, rampes, carré, S&H, aléatoire lissé), vitesse **calée sur le tempo** (de 1/16 à
  64 mesures, triolets et pointées compris) ou libre en Hz (0,01 à 20 Hz), phase **Libre** (commune à toutes les
  notes, alignée sur la lecture : un LFO de 4 mesures repart avec la boucle) ou **Retrig** (repart à chaque note),
  quantité (négative = forme inversée) et fondu d'entrée. Les LFO s'appliquent aussi aux instruments échantillonnés
  (sauf PWM) ;
- enveloppes longues pour les nappes et drones : attaque et decay jusqu'à 10 s, release jusqu'à 20 s ;
- **sous-oscillateur** : un carré, un sinus (grave propre) ou une dent de scie, une ou deux octaves sous la note (niveau
  et octave), qui suit le glide ;
- **oscillateur 2** (onglet **Osc 2**) : sa propre onde (saw, carré, pulse, triangle, sinus), son niveau, son octave (−2 à
  +2), son accord fin et sa largeur d'impulsion, mélangé au premier (saw + pulse d'une SH-101, deux saws à l'octave d'un
  Prophet, 16′ + 8′ d'un Minimoog) ; bloc **FM et Sync** : l'oscillateur 2 module la fréquence du premier (**FM**, et
  **FM à l'attaque** qui retombe avec le decay du filtre), ou l'oscillateur 1 repart à zéro à chaque période de la note
  (**Sync**, rapport ×1 à ×8, et **Sync à l'attaque**) : le grain métallique des basses darksynth ;
- **basses synthwave et darksynth** (★ Sons célèbres, d'après le document « Basses synthwave : morceaux et patches ») :
  **Basse balayage nocturne** (Nightcall), **Basse SH qui roule** (Overdrive, Lazerhawk), **Basse Prophet mordante**
  (Testarossa Autodrive), **Basse Moog martelée** (Future Club, Perturbator), **Basse granuleuse FM** (Odd Look),
  **Basse résonante darksynth** et **Basse écrêtée qui pompe** (Turbo Killer, Carpenter Brut), **Basse darksynth FM**
  (Tech Noir, GUNSHIP), **Basse grain + grave sinus** (Roller Mobster), et **Pulsation disco stéréo** (son à gauche,
  écho à droite, à la Moroder), et **Basse séquencée Vangelis** (Blade Runner, End Titles : deux saws à l'octave, salle et écho) ;
- **basses d'arpège lourdes qui claquent et roulent** (même famille, sans glide) : **Arpège massue**, **Arpège octaves
  épaisses**, **Arpège FM qui claque**, **Arpège pulse grasse**, **Arpège Sync qui roule** et **Arpège darksynth
  écrêté** : sub sinus pour le poids, enveloppe de filtre très courte (et FM ou Sync à l'attaque) pour le claquement ;
- **basses Moog grasses** (famille Basse, aussi dans la feuille « Son de … » du téléphone) : **Minimoog grasse** (trois scies
  légèrement désaccordées + sous-oscillateur dans le filtre ladder saturé, glissés entre notes liées), **Moog ronde et
  chaude** (filtre plus fermé qui s'ouvre doucement, pour les notes tenues) et **Moog saturée qui mord** (ladder et
  saturation à fond, enveloppe courte) ;
- **basses courtes et mordantes** pour les doubles croches et les arpèges (même famille, sans glide) : **SH-101 piquée**
  (scie + sous-oscillateur, filtre 24 dB, légère), **SH-101 impulsion** (impulsion étroite qui sautille), **Moog doubles
  croches** (ladder saturé, gras mais précis) et **Moog qui claque** (ladder très résonant, pour les arpèges) ;
- **basses SH-101 « dans l'esprit de »** (★ Sons célèbres, le son seulement, jamais la mélodie) : **Basse SH synthpop
  géante** (We Close Our Eyes, Go West), et **Basse SH acid house** (Voodoo Ray, A Guy Called Gerald) ; filtre 24 dB, donc légères
  (la basse de Sweet Dreams, autre SH-101 célèbre, est déjà là : **Basse SH rebondissante**) ;
- **basses célèbres du guide « VCO, VCF, VCA »** (★ Sons célèbres) : **Basse SH impulsion qui rebondit** (The Walk,
  Eurythmics), **Basse SH qui évolue** (Decompression, Mathew Jonson : ampli et filtre lent), **Basse Moog « wow » funk**
  (Flash Light, Parliament), **Basse Moog carrée funk** (One Nation Under a Groove, Funkadelic), **Basse Moog de
  doublure** (Cars, Gary Numan), **Basse Moog sombre et précise** (Baby Be Mine, Michael Jackson) ; Sweet Dreams et I Feel
  Love réglés d'après les mêmes recettes ;
- **bruit** (bloc Bruit de l'onglet VCO) : générateur de bruit blanc, rose ou brun mélangé à l'oscillateur, comme le mixeur d'un Minimoog ou d'un Juno ; « Niveau de l'oscillateur » à 0 pour n'entendre que le bruit (presets Noise Riser, Wind, Rumble). Les anciennes chansons avec une onde de bruit sont converties à l'ouverture (version 3 du format) ;
- **force de l'accent** (section Sortie) : effet des notes accentuées.

### Accent des notes

Une note **accentuée** (`ev.acc`, liseré doré en haut de la note) est plus forte, son filtre s'ouvre davantage et
sa résonance claque, puis le filtre retombe : c'est le son « acid ». Comme sur les boîtes à basse des années 80,
l'effet **s'accumule** sur des accents rapprochés (une mémoire qui se vide en ~0,35 s) : le filtre monte d'accent
en accent. Pour accentuer : le bouton **Accent** de la fenêtre d'une note (clic droit), ou la touche **A** sur une
sélection (toutes accentuées, sinon l'accent est retiré). Les arpèges accentuent toutes les notes de l'accord ; le
Juno-106 reçoit l'accent par la vélocité ; l'export MIDI donne aux notes accentuées une vélocité plus forte.
Presets : **Acid Sub** et **Techno Sub Bass** (Bass).

### Jeu : expression et articulations (`js/expression.js`)

Pour les cordes, les cuivres, les bois, les voix, le piano et la guitare, l'onglet **Jeu** du Sound design fait
jouer la piste comme un musicien (réglage rangé dans `track.sd`, comme le reste du son : Annuler, versions et fichier le gardent ;
**Réinitialiser** ne le touche pas) :

- **Expression** (`sd.expr` : `light`, `natural`, `expressive` ; absente : chaque note telle qu'elle est écrite). Les
  notes de la scène sont groupées en **phrases** (séparées par une croche de silence, 4 mesures au plus). La phrase
  monte vers sa note la plus haute puis retombe (arc), les notes d'une blanche ou plus **enflent puis se posent**
  (soufflet), la dernière note s'éteint ; en Expressive, les rondes des cordes et des cuivres font un **« fp »**
  (attaque, recul, crescendo). Les vents et les voix **respirent** (80 ms) au bout d'une ligne de 4 mesures sans
  silence. Un **filtre suit la nuance** : le piano est plus sombre, le forte s'ouvre jusqu'au réglage du son (comme
  les couches de nuance d'une banque orchestrale). Une note n'est jamais plus forte que sa vélocité.
- **Phrasé automatique** (coupé par `sd.phrase = 0`) : notes qui se touchent → legato, notes répétées → détaché,
  doubles-croches isolées → staccato.
- **Articulation d'une note** (`ev.art`, menu de la note, rangée **Jeu** ; signe sur la note) : `leg` legato ⌒ (la
  note chevauche la suivante de 50 ms et s'éteint vite, la suivante attaque en douceur), `stac` staccato • (45 % de
  la durée), `det` détaché ‐ (82 %), `ten` tenuto — (toute la durée, sans retombée), `swell` soufflet ◇, `mute`
  étouffé × (palm mute : 35 % de la durée, plus doux, sourd). Elle l'emporte sur le phrasé automatique et marche sur
  tout instrument, même sans expression.
- **Piano et claviers** (famille Keys : pianos, pianos électriques, clavecin, clavinet ; pas l'orgue) : le son ne fait
  que s'éteindre, donc pas de forme dans la note. La nuance passe par la **force de frappe** (arc de phrase sur la
  vélocité, le timbre la suit) ; dans un accord, la **note du haut** est jouée plus fort (+10 %) que les autres
  (−8 %), qui partent 3 à 12 ms après elle (**doigts** pas tout à fait ensemble, écarts reproductibles) ; la dernière
  note de la phrase arrive 15 ms plus tard (**rubato**). **Pédale automatique** (`sd.pedal = 0` la coupe ; sans
  effet si la piste a sa propre courbe de pédale) : chaque note tient jusqu'à la note suivante, au plus une mesure,
  et la pédale se relève sur son attaque ; pas sur un staccato, un détaché ou un étouffé. Pas de legato automatique
  (un piano réattaque toujours).
- **Guitares** : les accords de 3 notes ou plus sont **grattés** (strum) : vers le bas (de la corde grave à l'aiguë,
  18 à 36 ms) sur le temps et sa première moitié, vers le haut sur la seconde moitié (plus court, 15 % plus doux, sans
  la corde grave si l'accord a 4 notes ou plus). **Accents du rythme** d'après la mesure du projet : premier temps,
  temps (−7 %), contretemps (−15 %), doubles (−22 %), à l'échelle de l'expression. L'étouffé n'est pas gratté.
- **Par défaut** : expression Naturelle pour les nouvelles pistes de cordes, cuivres, bois, voix, piano et guitare
  (`SS.newTrack`, donc aussi les chansons de l'assistant) ; changer d'instrument garde le jeu. Les cordes et cuivres
  de synthé peuvent l'avoir (non posée d'office) ; les pistes Synthé (Juno-106), les arpèges, l'orgue et les cordes
  pincées n'en ont pas.

Le plan de chaque note est calculé une fois par scène (`SS.expression.plan`, fonction pure mise en mémoire tant que
les notes ne changent pas) et appliqué par `js/audio.js` : gain qui suit la forme de la note après le VCA, filtre
qui suit la nuance, durée, attaque et relâchement, force et décalage de chaque note d'un accord, pédale. Il s'entend à la lecture, dans la boucle du Sound design et à
l'export audio. **Export MIDI** (case « Appliquer le jeu des pistes », cochée par défaut) : le même plan, écrit en
données MIDI — nuances dans la vélocité (frappe, mélodie au-dessus de l'accord), nuance dans les notes en **CC 11**
(un point par demi-pas ; pas sur une scène qui a sa propre courbe de volume, déjà en CC 11), articulations dans les
durées, strum et doigts décalés dans les départs, rubato, pédale automatique du piano en **CC 64** (enfoncée juste
après l'attaque, relevée juste avant la note suivante ; les notes restent écrites). Le timbre qui suit la nuance reste
dans StepSeq. Pas encore : les techniques de jeu (pizzicato, trémolo) dans une même piste, le vibrato retardé. Tests : `node --test tests/expression.test.js`,
`node --test tests/midi-expression.test.js`, `node tests/e2e/expression.js`.

### Effets d'espace : Cosmos et écho à bande

La fenêtre **FX** d'une piste a une taille fixe et des **onglets verticaux** (une rangée de pastilles sur
téléphone), avec l'état de chaque section (off, actif, nombre d'envois, « gelé ») ; elle se rouvre sur le dernier
onglet utilisé (flèches et Début / Fin pour passer d'un onglet à l'autre) :

- **Cette piste** : Chorus, Delay (avec la **place de l'écho** dans le champ stéréo : le son d'un côté, l'écho de
  l'autre), Reverb, Sidechain et **Envois** vers les bus partagés du morceau (plate, hall, écho, Cosmos) ;
- **Bus du morceau**, réglages communs à toutes les pistes :
  - **Plate et hall** : durées, pré-délai du hall ;
  - **Écho · délai à bande** : temps calé sur le tempo, répétitions jusqu'à 100 % (la saturation de la bande dans
    la boucle les garde sous contrôle), couleur (filtre dans la boucle), **saturation**, **wow / flutter** (vitesse
    de la bande qui fluctue : les répétitions ondulent légèrement).
  - **Cosmos · reverb longue** (`js/space-dsp.js`) : reverb algorithmique (8 lignes à retard bouclées, modulées)
    pour l'ambient et la dub techno. Durée de la queue jusqu'à 60 s, taille, pré-délai, amortissement des aigus,
    modulation, **Shimmer** (la queue est réinjectée une octave plus haut et s'élève) et **Freeze** (la queue tient
    indéfiniment ; les nouvelles notes n'y entrent plus). Préréglages Salle, Cathédrale, Infini, Shimmer.
- Préréglages d'envois **Ambient** et **Dub techno** ; l'envoi vers le Cosmos s'automatise aussi par pas.

Presets qui s'en servent : **PWM Bass**, **Evolving Bass**, **Wobble Bass**, **PWM Reese** (Bass), **PWM Strings**,
**Breathing Pad** et **Drone** (Nappes).

Sur une piste **Synthé**, ce bouton ouvre la façade du synthé : pour le Juno-106, les sections LFO, DCO
(16'/8'/4', impulsion + PWM, dent de scie, sous-oscillateur, bruit), HPF, VCF 24 dB/oct, VCA, ENV, chorus I / II,
et la sélection des 128 patches d'usine (groupe, banque, numéro) avec l'afficheur à LED, sur une copie de la
façade d'origine. Un clavier de 2 octaves sous la façade se joue à la souris ou au clavier de l'ordinateur (lettre affichée sur
chaque touche, 6 voix). Le son est un portage du moteur de l'[Ultramaster KR-106](https://github.com/kayrockscreenprinting/ultramaster_kr106).

Le chevron **›** dans l'en-tête d'une piste instrument affiche son piano roll : cliquer pour poser une note, glisser
vers la droite pour l'allonger. Plusieurs notes au même pas font un accord ; cliquer sur l'une d'elles n'enlève
qu'elle. Quand la scène a une tonalité, la palette d'accords pose un accord entier au dernier endroit cliqué.

### Piste Accords et interrupteurs ARP / ACCORDS

**Piste Accords de la scène** (`js/chords.js`, ligne dorée collée sous la règle) : chaque scène a sa propre suite
d'accords, rangée par degré dans la tonalité de la scène (elle suit la tonalité si on la change). C'est la même grille
que dans l'étape Accords de l'assistant.

- Un **clic dans une case vide** pose l'accord de tonique sur 1 mesure (ou jusqu'à l'accord suivant), calé sur le
  temps. Si la scène n'a pas encore de tonalité, elle est demandée d'abord (proposée d'après les notes de la scène).
- Un **clic sur un accord** ouvre son panneau : les accords de la tonalité colorés par fonction (repos, préparation,
  tension), le type (7, maj7, sus4…), la **durée** (1 temps, 2 temps, 1, 2, 4 ou 8 mesures,
  « Jusqu'à la fin »), Écouter, Dupliquer, Supprimer.
- **Glisser** un accord le déplace (Alt : le duplique) ; glisser son **bord droit** change sa durée, au temps près.
  La durée va de 1 temps à la fin de la scène. Un accord posé, déplacé ou allongé remplace ce qu'il recouvre.
- **+ ACCORD** ajoute un accord après le dernier ; **TONALITÉ ›** ouvre le menu de la tonalité de la scène.

**Interrupteurs d'une piste instrument** (sous son nom ; pas sur les pistes Drum ; dans le menu ⋯ en mode compact) :

| ARP | ACCORDS | La piste joue… |
| --- | --- | --- |
| éteint | éteint | ses notes (piste normale : basse, lead, mélodie) |
| éteint | allumé | les accords de la scène, **tenus** sur toute leur durée (nappes, cordes, orgue) |
| allumé | éteint | l'**arpège** des notes tenues ensemble dans son piano roll |
| allumé | allumé | l'**arpège des accords** de la scène : changer un accord change l'arpège, sans rien réécrire |

Quand une piste joue les accords, sa ligne montre les accords en pointillés et ne s'édite pas ; un clic propose
**Convertir en notes** (la piste reprend en notes ce qu'elle joue dans la scène et ne suit plus les accords).
Un **clic droit sur ACCORDS** ouvre ses réglages : **Jeu** (Tenu, ou **Sur mes pas** : les notes de la piste donnent le
rythme, l'accord du moment donne les hauteurs), **Notes** (Accord, Fondamentale seule, Sans fondamentale,
Basse + accord), **Hauteur** (C1 à C5), **Voicing** (Serré, Ouvert, Drop 2), enchaînement au plus proche (le
renversement qui bouge le moins) et notes communes liées (pas rejouées d'un accord au suivant).
Une scène sans accords laisse se taire les pistes qui les suivent. La lecture et l'export MIDI passent par
`SS.playEvents` : une piste qui suit les accords est exportée note par note.

Anciens projets : une piste **Arpège** garde ses notes et allume ARP ; une piste **Accord** devient une piste normale
(ses accords restent des notes empilées).

### Arp One, l'arpégiateur

Le bouton **Arp One** du piano roll d'une piste dont ARP est allumé ouvre l'arpégiateur, titré avec le nom de la piste et la partie en cours (« Arp One · Juno-106 — Couplet ») (`js/arp.js` pour
le moteur, `js/arppanel.js` pour la fenêtre, `js/motifs.js` pour le catalogue de motifs).

**En-tête, toujours visible**

- **Lecture en boucle** de l'arpège sur l'accord de la piste ou un accord d'essai (choisi en deux menus) ; le module
  Accord choisit la **source** : **Piste Accords** (les accords de la scène, même effet que le bouton ACCORDS),
  **Notes de la piste** ou **Essai** ;
  chaque réglage s'entend tout de suite. Sur une piste vide, **Poser sur la piste** place l'accord sur la boucle.
  La boucle dure le plus petit nombre de mesures entières qui contient au moins 16 pas et un cycle complet du
  motif ; la grille montre toute la boucle (repères de temps et de mesures) : les colonnes s'affinent quand la
  boucle s'allonge, sans descendre sous 18 px — au-delà, la grille défile pour suivre le curseur.
- **Réglage pas à pas** : cliquer un pas de la grille règle sa **vélocité**, sa **longueur** (¼ temps à
  4 temps), le nombre de **notes à la fois** (1 à 3 : la note + les notes de l'accord juste au-dessus), le
  **degré** (−2 à +2 : la note décalée d'une ou deux notes de l'accord), la **vitesse du pas** (×1 à ×4 : rafale
  des notes suivantes de l'arpège dans le pas), le **ratchet** (1 à 4 répétitions) ou en fait un **silence** ; la rangée de vélocités se règle aussi en glissant.

**Organisation** — en haut, la grille et une **ligne de pas** dessinée en glissant (Essentiel : vélocité ;
Avancé : vélocité, rythme, degré, vitesse ×, ratchet, longueur, notes, octave, probabilité, chacune avec sa
longueur et son sens de lecture). En bas, des **modules** avec voyant et résumé (Motif, Rythme, Accord, Pas à pas,
Geste, Écho, Ratchet roulé, Évolution) : clic sur le voyant = éteindre / rallumer tel qu'il était, clic sur le nom
= ses réglages. **Intuitif / Essentiel / Avancé** choisit le niveau de détail (retenu dans le navigateur) ; la
croix × ferme en gardant les réglages, Annuler revient aux réglages d'ouverture.

**Mode Intuitif** — le motif (‹ ›), Surprends-moi et 4 boutons rotatifs : **Densité** (silences → tous les pas →
rafales et ratchets), **Ampleur** (1 octave serré → 4 octaves ouvert), **Mouvement** (figé → variations et timbre
qui ondule), **Écho** (aucun → 4 échos qui montent dans l'accord). Chaque bouton remplace les réglages fins qu'il
pilote (`SS.Arp.macroPatch` / `macroValue`).

**Module Accord** — accord joué (de la piste ou d'essai, « Poser l'accord sur la piste »), **Hauteur** (telle
quelle, ou l'octave où commence l'accord : C2 à C5), octaves, renversement, voicing. Un nouvel arpège joue en
1/8 sur 8 pas.

**Réglages** — dans le module Motif, **‹ ›** passe au motif précédent / suivant, et **Surprends-moi** tire un
nouvel arpège au hasard en gardant ce qui est verrouillé (le motif, le rythme, l'accord, les effets) ; chaque
tirage est une prise, ‹ › revient aux précédentes jusqu'à l'arpège de départ.

- **Motif** : la tuile du motif en cours ouvre la fenêtre de choix : 67 motifs classés en 10 catégories
  (Montées et descentes, Groupes qui grimpent — dont la **Double montée** A C E A′ · C E A′ C′ —, Sauts et
  intervalles, Basse et pédale — dont **Basse + mélodie** —, Octaves et répétitions, Synthwave et années 80,
  Accords et rythmes, **Rythmes du monde** — tresillo, clave son et rumba, bossa nova, cinquillo, cloche
  africaine 12/8, accents 3 contre 4 et 5 contre 4 —, **Formes génératives** — Cascade, Vague qui monte,
  Balancier qui s'élargit, Fibonacci, Série infinie de Nørgård —, Hasard),
  avec recherche et **Récents** ; chaque motif s'essaie en un clic et suit l'accord joué.
- **Vitesse** (1/4 à 1/32, normale / triolet / pointée), **octaves** (1 à 4), **pas** (4, 8 ou 16 : la
  longueur de la grille réglable pas à pas), **geste** (6 gestes tout prêts + **Ajuster ›**) et **durée des
  notes** (selon le geste, ou fixe : ¼ temps … 4 temps).
- **Renversement** : tel quel, état fondamental (C), 1er (C/E), 2e (C/G), 3e renversement, **Tourne** (change à
  chaque boucle) ou **Proche** (chaque accord prend le renversement qui bouge le moins depuis le précédent :
  C → F/C → G/B). **Voicing** : serré, ouvert (Do Sol Mi′), drop 2, drop 3, basse grave.
- **Lecture des pas** : avant, arrière, ping-pong ou hasard (graine) pour toutes les lignes pas à pas.
- **Écho** : 1 à 4 répétitions de chaque note, écart de ½ à 4 pas, atténuation, transposées ou non (+1 / −1
  degré de l'accord, ± octave, + quinte : spirales). **Ratchet roulé** : les répétitions d'un ratchet montent,
  descendent ou font l'aller-retour dans l'accord.

**Geste** (module Geste, « Ajuster › ») — rendre un arpège moins mécanique, groupe de notes par groupe de notes :

- 6 **gestes tout prêts** : Mécanique, Balayage, Roulé, Boiteux, Détendu, Harpe ;
- un **pavé** : horizontal = **étalement** (resserrer le groupe, puis respirer avant le suivant), vertical =
  **alternance** (avancer ou retarder les notes paires du groupe) ;
- un **zoom sur un groupe** en millisecondes (grille en pointillés, respiration) et la taille des groupes
  (d'après le motif, ou 2, 3, 4, 6, 8) ;
- 5 curseurs dans l'ordre d'application : étalement, alternance, **microvariation** (± 0 à 20 ms, la note 1
  reste sur la pulsation, **Nouvelle prise** pour d'autres décalages), **accent** de la première note,
  **articulation** (durée dans l'espace avant l'attaque suivante) ;
- **Écouter : Régulier / Geste** pour comparer.

Le début de chaque groupe ne bouge jamais et chaque attaque est calculée depuis sa position prévue : aucune
dérive. Le moteur est déterministe : même accord, mêmes réglages, même prise et même position → mêmes notes.
Les anciens projets se rechargent à l'identique ; l'ancien « jeu humain » est converti en geste.

**Mode Guitare** (`js/guitar-arp.js`) — la bascule **Clavier / Guitare** de l'en-tête (Guitare d'office la première fois
sur une piste de guitare) joue l'arpège comme sur une guitare :

- l'accord devient une **forme sur le manche** (accordage standard E2 A2 D3 G3 B3 E4) : **Ouverte** (forme en bas du
  manche, sinon le barré le plus bas), **Barré (6e)**, **Barré (5e)**, **capodastre** ; schéma de l'accord et notes réelles ;
- les motifs sont écrits en **cordes** (B basse, A basse alternée, B1…B4 cordes au-dessus de la basse, 1…4 cordes aiguës),
  avec le doigt (p i m a) ou le coup de médiator (↓ ↑) de chaque note, en **tablature** avec la vélocité de chaque pas ;
- **11 motifs** : Arpège classique, Travis, p-i-m-a-m-i 6/8, Valse 3/4, Pop en doubles, Pincé, Bossa nova (doigts) ;
  Crosspicking, Aller-retour, Sweep, Hybrid picking (médiator). Les grilles A, B et C, les vélocités et les décalages
  viennent du document « Arpèges de guitare » ;
- **Jeu** : **Résonance** (détaché → basse ≈ 700 ms, aigus ≈ 500 ms → tout sonne ; une corde rejouée coupe sa note, le
  changement d'accord arrête tout), **Mélodie en avant**, **Pouce accentué**, **Main humaine** (les basses posées sur les
  temps ne bougent jamais).
- **7 grattages** : Pop ↓ ↓↑ ↑↓↑, Folk 6/8, Rock croches, Palm mute, Reggae skank, Funk étouffé, Ballade lente ;
  ↓ des graves vers les aiguës, ↑ sur les 4 aiguës, coups étouffés ×, **Étalement du grattage** (12 ms par corde) ;
- **basse imposée** de la piste Accords (C/E : le mi grave sous la forme de do, G/B = x20003), la basse alternée
  passe alors par la fondamentale ;
- **accordages** : Standard, Drop D, DADGAD, Open G (hors standard, la forme est cherchée sur le manche :
  fondamentale à la basse, notes principales présentes, 3 cases d'écart au plus, cordes à vide en priorité) ;
- vue **Tablature** ou **Piano roll** du motif.

Dans « Nouvelle chanson », le **Guitariste** est un type de musicien à part (Nouveau musicien › Guitariste ; le
guitariste d'une inspiration en est un aussi). Son étape (`js/guitarist.js` pour les tables, `guitarBody` de `js/band.js`)
reprend les principes de l'étape Arpège : par scène, un **Jeu** *Arpèges* (familles Doigts, Médiator), *Accords*
(Grattage, Étouffés, et Plaqués : les accords du moteur de nappe que jouent les guitaristes des inspirations) ou *Riffs*
(Quintes et octaves, Lignes ; en 4/4) : 46 motifs de guitare et 14 riffs, au moins deux par jeu pour chacun des 9 styles, des puces
de **style** (celle de la chanson marquée d'un point), **Surprends-moi**, quatre potentiomètres de la main droite
(Résonance, Mélodie en avant, Pouce, Main humaine ; en Accords : Étalement, Résonance, Basse appuyée, Main humaine) et
**Avancé…**, la fenêtre Guitare d'Arp One (schéma, tablature, position, capodastre, accordage), signalée par la pastille
« ✎ Réglages avancés ». La fenêtre a aussi un **éditeur pas à pas** : cordes (doigts, médiator) ou coups (grattage) du
motif, gardés pour la scène (`gtr.pat`). Le son se choisit à l'étape Instruments.

Le Guitariste et le Clavier ont la **carte Motif commune** (`js/motifpicker.js`, comme la Basse et la Nappe) : sous le
Jeu, les styles communs plus leurs puces propres (Guitariste : Folk, Blues, Bossa ; Clavier : Jazz, Bossa ; les
anciennes étiquettes Rock, Ballade, Reggae, Salsa… mènent aux styles communs par `TAG_STYLE`), puis les familles du jeu
en puces (« ★ Pour cette scène » en tête quand la scène a des conseillés, ce qui est le cas du Clavier), Tous et
Surprends-moi ; au pied, **Scènes : Cette scène | Même type | Toutes**. Les motifs du fichier ne portent plus leur
numéro dans leur nom (il est dans la bulle de la carte).

Les **riffs** (`js/guitar-riffs.js`, modes « r:power »…) sont écrits en degrés de l'accord (R, b3, 3, 4, 5, 6, b7, 8 ;
R5 = power chord, x = note morte, « _ » = palm mute) : ils suivent les accords de la scène, fondamentale entre Mi 2 et
Ré♯ 3. Potentiomètres : Étouffé, Swing, Énergie, Main humaine ; fenêtre **RIFF** : éditeur des degrés (clic droit =
palm mute), notes *Suivent les accords* ou *Fixes 🔒*, Grave ou Octave au-dessus (réglages dans `riff`). Hors 4/4, un
riff laisse place à un motif de guitare de la mesure. Les notes sont écrites par le mode Guitare
(`arpOneEvents` de `js/bandsong.js`, type `guitar`), avec le décalage fin des cordes du grattage ; un Guitariste ajouté
part du jeu de guitare du plan, sinon de « Pop ↓ ↓↑ ↑↓↑ ». Outils Claude : `assistantMusicien({ ajouter: 'guitariste' })`,
`assistantMotifs` (jeu, famille, styles de chaque motif), `assistantJeu({ motif: 'g:travis' })`.

Le **Clavier** (pianos, orgues, synthés) est un autre type de musicien à part (Nouveau musicien › Clavier ; le pianiste
d'une inspiration en est un, et garde son jeu). Son étape (`js/keyboardist.js` pour le catalogue et les notes,
`keysBody` de `js/band.js`) suit le même principe : par scène, un **Jeu** *Accords* (familles Deux mains, Rythmés,
Tenus) ou *Arpèges* (Piano brisé, Arpégiateur) : 45 motifs d'accords et 33 d'arpèges, au moins trois par jeu pour
chaque style en 4/4, des puces de **style** (celle de la chanson marquée d'un
point), **Surprends-moi**, une **Main gauche** *Basse | Octaves | Aucune* et quatre potentiomètres (Voicing, Énergie,
Pédale, Main humaine ; en Arpèges : Registre, Pédale, Accent, Main humaine). Les motifs « k: » sont écrits pour les
deux mains (en 4/4 ; hors du 4/4, un rythme de la mesure les remplace) ; les autres sont les modes du moteur de nappe
que jouent les pianistes des inspirations. S'y ajoutent les **150 motifs du fichier de Nicolas** « Piano et claviers
d'accompagnement par style » (`docs/reference/clavier-150-motifs.md`, modes « kf:f001 » à « kf:f150 », du numéro du
fichier) : chaque motif garde ses notes, ses deux mains (MG, MD, Pad, Pluck…), sa mesure (4/4, swing, triolets,
3/4, 6/8, 12/8) et n'est proposé que dans sa mesure ; ses notes sont transposées sur les accords de la scène (la basse
de la main gauche suit la basse de l'accord). Ils sont rangés par jeu et famille d'après leur écriture, et par style
d'après leur famille du fichier ; un **★** marque, en tête de famille, jusqu'à trois motifs conseillés pour le type de
scène (intro, couplet, refrain, pont, fin), d'après le titre et le conseil de jeu ; un Clavier ajouté joue d'office le premier ★ de chaque scène (dans le style de la
chanson ; sinon le jeu du pianiste du plan). Table générée par
`node tools/keys-motifs.js` (`js/keys-motifs.js`, ne pas l'éditer). Réglages dans `parts…keys`, appliqués à tous les motifs. Le son se choisit à
l'étape Instruments. **Avancé…** ouvre la fenêtre du Clavier : un **éditeur pas à pas des deux mains** (main droite :
accord tenu, court, doux, note haute, octaves ; main gauche : octave, quinte, basse ; en Arpèges, les degrés 1 à 15),
gardé pour la scène (`keys.pat`, « Motif personnel ») ; un **clavier** qui montre les notes jouées sur chaque accord de
la scène ; **Voicing** (Serrée, Drop 2, Large ; en Arpèges : 1 à 3 octaves) et Registre ; **Couleurs** 7e, 9e, sus4 ;
**Étalement** (accord roulé, jusqu'à 60 ms), **Swing**, équilibre **Main gauche ↔ main droite**, Pédale, Main humaine.
Pour un motif d'arpégiateur, Avancé… ouvre la vraie fenêtre **Arp One** de la scène (comme l'étape Arpège ; réglages
dans `one`). La pastille « ✎ Réglages avancés » rouvre la fenêtre. Outils Claude : `assistantMusicien({ ajouter:
'clavier' })`, `assistantMotifs`, `assistantJeu({ motif: 'k:stride', mainGauche: 'octaves', clavier: { septieme: true,
etalement: 30, pas: 'B+C . . . c . . . O+C . . . c . . .' } })`.

Le mode Guitare est déterministe comme le reste d'Arp One ; la lecture, le rendu et l'export MIDI passent par
`SS.Arp.renderStep`. Réglages dans `track.arp.guitar` (gardés quand on revient au mode Clavier).

### Tests

```bash
node --test
```

(Node 18 ou plus récent ; une dizaine de secondes, sans navigateur ni carte son.) Ils doivent tous passer avant
d'ouvrir une PR. Quand un modèle de chanson est ajouté, mesurer aussi ses sons et son mastering (sinon
`tests/bandmix.test.js` échoue) : `MISSING=1 node tools/measure-levels.js` puis `node tools/band-drive.js <id>`.
GitHub les relance sur chaque PR et chaque fusion (`.github/workflows/tests.yml`).

Après avoir modifié un script ou une feuille de style, lancer `node tools/versions.js` : il met à jour les numéros
`?v=` (empreinte du contenu) des pages, pour que le navigateur recharge le fichier au lieu de garder une ancienne
copie ; `tests/versions.test.js` échoue s'il a été oublié.

Tests de bout en bout des fenêtres (arpégiateur, assistant…) dans Chromium (nécessite le paquet `playwright`) :

```bash
node tests/e2e/arp-ui.js
node tests/e2e/chord-lane.js
node tests/e2e/lfo.js
node tests/e2e/voice-auto.js
node tests/e2e/space.js
node tests/e2e/accent.js
node tests/e2e/arp-cursor.js
node tests/e2e/playhead-ui.js
node tests/e2e/song-ui.js
node tests/e2e/melody-ui.js
node tests/e2e/new-song-wizard.js
node tests/e2e/band-template.js       # style de modèles « Cinematic music » : ouvrir un morceau complet
node tests/e2e/wizard-melody.js     # étape Mélodie de l'assistant : panneau Mélodie, parts[section].lead
node tests/e2e/cover-wizard.js        # porte « Reprendre » : reprise tapée (parties, accords, ordre)
node tests/e2e/band-song-ui.js
node tests/e2e/mix-master-ui.js
node tests/e2e/automix-ui.js
node tests/e2e/automix-modes.js
node tests/e2e/automix-chains.js
node tests/e2e/audio-light.js
node tests/e2e/debug-origin.js       # journal : origine des projets (démo, nouvelle chanson, écoute de l'assistant)
node tests/e2e/juno-eco.js           # mode éco des synthés Juno (mode allégé, mode Diagnostic, Rétablir)
node tests/e2e/audio-diag.js         # mode Diagnostic : reverb raccourcie puis coupée en cas de décrochage, journal de débogage
node tests/e2e/audio-perf.js
node tests/e2e/audio-export.js       # Exporter l'audio : master .wav, master + stems .zip, arrêt, bilan
node tests/e2e/expression.js         # Jeu : expression (rendu), onglet Jeu du Sound design, articulations des notes
node tests/e2e/automix-pilot.js
node tests/e2e/automix-loud-bass.js
node tests/e2e/band-close.js
node tests/e2e/automix-track-pilot.js
node tests/e2e/automix-master-pilot.js
node tests/e2e/master-effects.js
node tests/e2e/mobile-ui.js
node tests/e2e/gm-mode-ui.js         # mode General MIDI (fenêtre de piste et Band)
node tests/e2e/midi-ui.js            # import / export MIDI (fichier de test fabriqué, ou : node tests/e2e/midi-ui.js morceau.mid)
node tests/e2e/trigcond.js           # conditions de déclenchement (menus, repères, notes jouées passage par passage)
node tests/e2e/automation.js         # automation (ligne sous la piste, dessin, formes, son qui suit la courbe)
node tests/e2e/compact-menu.js       # hauteur « Compact » : menu ⋯ des commandes de la piste
node tests/e2e/line-select.js        # ligne et piano roll : clic = sélection (pas d'effacement), glisser = déplacer
node tests/e2e/transform-sustain.js  # menu Transformer (inversion, durées, mode, rétrograde) et pédale de sustain
```

Sur la ligne compacte comme dans le piano roll, un clic sur une note existante la sélectionne (poignées de longueur
et de vélocité) au lieu de l'effacer, glisser la déplace (en temps, et en hauteur dans le piano roll ;
`grabSelected` dans `js/ui.js`) et Suppr l'efface. Sur la ligne compacte, un clic sur une case vide pose la dernière
note (ou le dernier accord) utilisée.

### Automation : faire évoluer le son au fil de la scène

Inspirée des courbes d'automation d'Ableton Live / Bitwig et des réglages par pas des machines Elektron. Le bouton
**∿** de l'en-tête d'une piste ouvre sa ligne d'automation, sous la piste et alignée sur ses pas
(`buildAutoLane` dans `js/ui.js`, modèle `SS.AUTO_PARAMS` / `SS.autoValue` dans `js/project.js`) :

| Réglage | Effet (sur la tranche de la piste, quel que soit l'instrument) | Export MIDI |
|---|---|---|
| Filtre | filtre DJ : −1 passe-bas fermé … 0 ouvert … +1 passe-haut fermé | CC 74 |
| Résonance | Q du filtre (0,7 à 11,7) | CC 71 |
| Volume | multiplie le volume de la piste | CC 11 |
| Reverb | envoi supplémentaire vers la reverb « hall » partagée | CC 91 |
| Écho | envoi supplémentaire vers l'écho partagé | — |
| Cosmos | envoi supplémentaire vers la reverb longue « Cosmos » | — |

Les pistes instrument (synthés intégrés et instruments échantillonnés, pas le Juno-106) ont en plus un groupe
**Son, à chaque note** : ces réglages agissent sur le son lui-même et sont lus **au début de chaque note**, à la
valeur de la courbe sur son pas (comme les verrous de paramètres des Elektron ; `SS.voiceLocks`,
`SS.applyVoiceLocks`) :

| Réglage | Effet sur la note | Export MIDI |
|---|---|---|
| Cutoff du son | cutoff du VCF : −4 … +4 octaves autour du réglage du sound design | — |
| Largeur (PWM) | largeur d'impulsion de l'onde Pulse (synthés seulement) | — |
| Decay du filtre | decay de l'enveloppe du filtre : ÷4 … ×4 | — |
| Quantité des LFO | multiplie la quantité des LFO 1 et 2 : ×0 … ×2 | — |

**Longueur** de l'automation (menu « Longueur » de la ligne) : par défaut, les courbes bouclent avec la piste ;
`track.autoLen` (en pas, propre à chaque scène comme les courbes, `SS.autoLen`) les fait boucler sur leur propre
durée — 1 ou 2 temps, 1, 2, 4… mesures, jusqu'à la scène entière — indépendamment des notes. La lecture
(`scheduleAuto`, verrous du son) et l'export MIDI lisent la courbe à `pas % longueur`.

Formes toutes prêtes : ouvrir / refermer le son, accents sur chaque temps, balayage de la largeur, notes de plus
en plus longues ou courtes, faire entrer / calmer les LFO.

- **Points sur les pas** (`track.auto = { filter: { pas: valeur } }`), propres à chaque **scène** (rangés avec les
  notes). Entre deux points : une droite ; avant le premier et après le dernier : la valeur du point. Une scène sans
  courbe remet le réglage au neutre.
- **Dessin** à la souris (les pas sautés par un geste rapide sont remplis en ligne droite), clic droit ou Alt pour
  effacer, **Effacer** pour toute la courbe, **Forme…** pour une courbe toute prête (`SS.AUTO_SHAPES` : ouvrir le
  passe-bas, monter le passe-haut avant le drop, fondu, pompe à chaque temps, lâcher de reverb / d'écho…).
- **Moteur** (`scheduleAuto` dans `js/audio.js`) : les nœuds (passe-bas, passe-haut, gain, deux envois) ne sont
  créés que pour une piste qui a une courbe, entre le Mute et le sidechain. À chaque pas, la valeur est posée au
  début du pas puis suit une rampe jusqu'à celle du pas suivant (exponentielle pour les fréquences), sur la grille
  sans swing. Elle évolue donc pendant une note tenue. À l'arrêt, tout revient au neutre.
- Export MIDI : une valeur par pas quand elle change, pistes instrument seulement (le canal 10 est partagé par toute
  la batterie).

**Contrôleurs MIDI** (pistes instrument et synthé, Juno-106 compris ; troisième groupe du menu de la ligne) :

| Réglage | Dans StepSeq | Export MIDI |
|---|---|---|
| Pédale de sustain | deux valeurs (enfoncée / relâchée), sans rampe ; une note relâchée pédale enfoncée tient jusqu'au pas où la pédale se relève (`SS.pedalLen`), au-delà de la fin de la boucle s'il le faut | CC 64 (127 / 0) ; les notes gardent leur durée écrite |
| Modulation (synthé externe) | rien (pour la molette d'un synthé matériel) | CC 1 |
| Pitch bend (synthé externe) | rien | pitch bend 14 bits, ±2 demi-tons (`SS.BEND_RANGE`) |

Formes de la pédale : relevée à chaque mesure ou demi-mesure (relevée sur le pas du changement d'accord, enfoncée
au pas suivant), enfoncée tout du long. Une courbe avant son premier point prend la valeur du dernier point de la
boucle (`SS.autoValue(…, hold)`). Les courbes MIDI seules ne créent pas de nœuds audio sur la tranche.
- Sur téléphone, le bouton ∿ est masqué ; les courbes posées restent jouées.


### Automation par temps : filtre, enveloppe, vélocité, envois et volume sur toute la chanson

Le menu du bouton **∿** active aussi des courbes **par temps** qui suivent l'arrangement (pas la boucle d'une scène) :
un panneau sous les notes de la piste (histogramme, une barre par temps, courbe lissée par-dessus), affiché
seulement quand une de ces courbes est active, et les mêmes courbes sous la chanson de la fenêtre Arrangement (partie repliable « Automation par temps »).
Données : `project.song[i].bauto[trackId][réglage][répétition] = { temps: valeur }` ; moteur `SS.beatAuto`
(`js/beatauto.js` : passages, spline monotone, liaison des voisines), interface `SS.beatAutoUI` (`js/beatautoui.js`).
Cutoff (−4…+4 octaves) et résonance (×0…×3) pilotent le filtre de la voix pendant la note (`beatAutoVoice` dans
`js/audio.js`) ; l'enveloppe du filtre (−3…+4 octaves ajoutées) et son decay (×0,25…×4) sont lus au début de la note ;
la vélocité (40…130 %) multiplie celle des notes et des coups de batterie. Sur toutes les pistes, batterie comprise, la
tranche suit aussi ses courbes : **Filtre DJ** (passe-bas … passe-haut), envois **Écho** et **Reverb**, **Volume** (×0…×1,5),
ajoutés à l'automation de la scène (`scheduleAuto` dans `js/audio.js`).

### Jouer au clavier (ordinateur, clavier MIDI ou micro)

Le bouton ⌨ de la barre du haut (touche <kbd>²</kbd>) ouvre le bandeau **Jouer** sous la Grille : la piste armée (●)
se joue au clavier de l'ordinateur (2 octaves et demie, ←→ octave, ↑↓ vélocité, Maj accent) et s'enregistre avec
<kbd>Entrée</kbd> (Remplacer ou Fusionner, quantification, décompte, métronome ; un enregistrement = un Ctrl+Z).
Un **clavier MIDI** branché en USB (Chrome ou Edge ; pas Safari) joue en même temps : bouton « Clavier MIDI » de la
colonne Sources (Chrome demande l'accord au premier clic, ensuite le clavier se branche seul), nom du clavier et voyant
vert (un point vert aussi sur ⌨), vraie vélocité (enregistrée), pédale de sustain (la note tient et s'enregistre plus
longue), molette de pitch (±1 ton) et de modulation (vibrato) entendues mais pas enregistrées, pastilles Pédale / Bend
/ Modulation, dernière note jouée (« Mi4 · 87 ») et flèche au bord pour une note hors du clavier affiché. Sur une
piste de batterie, toute touche frappe la piste. Débranché : bouton en pointillé « Aucun clavier MIDI », notes tenues
arrêtées. Code : `js/live.js` (porte `noteOn(src, midi, vel)`), `js/midiin.js` (commun avec le téléphone).

Le bouton **🎤 Micro** de la colonne Sources écoute ce qu'on chante, siffle ou joue devant l'ordinateur (le micro
n'est ni envoyé sur internet ni joué dans les haut-parleurs ; Chrome demande l'accord au premier clic). **Notes** : la
note entendue s'affiche en français avec une aiguille de justesse (verte à ±10 centièmes), allume sa touche et joue sur
la piste armée comme au clavier MIDI, donc s'enregistre avec <kbd>Entrée</kbd> (sans son, sauf **Entendre la piste**,
au casque). **Accords** : l'accord gratté ou plaqué s'affiche en grand avec les derniers entendus ; en enregistrement,
chaque mesure (ou **½ mesure**) reçoit l'accord le plus entendu dans la piste Accords de la scène. **Sensibilité** et
vumètre pour le bruit de la pièce. Après quelques notes ou accords, **Tonalité entendue** propose trois tonalités avec
leur pourcentage ; un clic la donne à la scène (Ctrl+Z). Code : `js/livemic.js`, `js/micin.js` (capture),
`js/micpitch.js` (hauteur YIN, accord, tonalité, pur). Outil Claude : `micro`.

### Looper : une boucle couche par couche (`js/looper.js`, `js/looperpanel.js`)

Menu principal ▸ **Looper…** ouvre une fenêtre façon pédale de boucle. Le gros bouton enchaîne : **● Enregistrer**
(une mesure de décompte si **1-2-3-4** est allumé, avant la 1re prise comme avant ▶ Lecture), on joue, la boucle se ferme seule au bout de la **Longueur**
choisie (1, 2, 4 ou 8 mesures) ou, en **Libre**, au deuxième toucher (arrondie à 1, 2, 4, 8 ou 16 mesures) ; elle tourne,
**＋ Ajouter** enregistre une couche par-dessus, un toucher de plus la garde. On joue sur 16 pads en 4×4 (souris, doigt,
touches 1 2 3 4 / A Z E R / Q S D F / W X C V) ou au clavier MIDI branché : **Batterie** (16 éléments d'un kit au choix,
Kick Snare Clap Rimshot en bas comme les pads de Jouer), **Basse** et **Clavier** (la gamme de la scène sur deux
octaves, les graves en bas, un son au choix parmi ceux du téléphone ; à droite du son, **Gamme / Notes** passe aux 16 demi-tons depuis la tonique et **− n ＋** change d'octave, deux au plus de chaque côté) ; **Nappe** et **Guitare** (chaque pad joue un accord
de la tonalité de la scène : en bas les 7 accords de la gamme et la tonique à l'octave, en haut les mêmes « colorés »,
7e, sus4, add9 ou sus2 ; **− note ＋** change la hauteur d'un renversement à la fois, la note la plus grave affichée ;
**⚙** ouvre les réglages : son, hauteur, couleur des accords du haut, volume de la prochaine couche ; Nappe : tenue
« doigt posé » ou « jusqu'au suivant » et attaque ; Guitare : gratté ou plaqué, rythme quand on tient le pad, une fois,
croches ou doubles croches calées sur le tempo, et étouffé ; au clavier MIDI, une note joue l'accord de son degré) ; **Micro** enregistre une boucle entière au micro (voix,
guitare…), calée sur le début de la boucle, avec un vumètre : la prise devient une piste Échantillonneur (rangée dans
Mes sons) qui ne joue que dans cette scène. **Clic** (métronome), **Calé** (notes sur la double croche),
**Tempo** (toucher la valeur ouvre − / valeur / ＋ et **Tap tempo**) et **Tonalité** (propres à la scène ; la tonalité, choisie parmi 12 toniques et 9 modes, donne la gamme des pads de Basse et Clavier, notes écrites dans la tonalité, et se change à l'arrêt même après les couches : Batterie, Basse, Clavier, Nappe et Guitare suivent, notes transposées au même degré ; pas avec une couche Micro, qui est un enregistrement). Chaque couche a son volume (sur téléphone : **appui long** sur la couche → curseur, − / ＋), **M** (couper) et **×** (retirer). La même fenêtre de l'**appui long** (clic maintenu sur ordinateur) change le **son** d'une couche déjà jouée (**‹ ›** ou la liste, pendant que la boucle tourne ; un kit pour la batterie ; pas pour une couche Micro) et la **⧉ Duplique** (mêmes notes et même son, en bas de la liste : changer ensuite le son de la copie pour la doubler) ; à l'arrêt, un **double toucher** sur une couche ouvre son éditeur (`js/looperedit.js`) : deux petits boutons **✏ Écrire** / **⌫ Effacer** (touche E, clic droit = effacer) ; en ✏, toucher une case vide pose et glisser le long d'une ligne pose à chaque case (une note déjà là reste) ; en ⌫, toucher ou glisser efface ce que le doigt touche ; Batterie en lignes par instrument (tenir = force ; **＋ Instrument** ouvre les 16 pads : un pad éteint ajoute la piste, un pad allumé la retire avec ses coups, ↶ la remet), Basse et Clavier en rouleau de notes sur la gamme (durée, poignée pour allonger, tenir puis glisser pour déplacer, « Toutes » pour les notes hors gamme, **Transposer − ½ ton / ＋ ½ ton** pour toutes les notes de la couche), une page par mesure, ▶ écoute seule ou avec tout, ↶ ↷, ✓ OK ; **↶ Annuler** (Ctrl+Z)
retire la dernière, **↷** la remet ; **Tout effacer** (deux touchers). Les couches sont des pistes ordinaires de la
Grille, rangées dans une scène « Looper 1 » où les autres pistes se taisent (`scene.looper`) ; **→ Chanson** ajoute
cette scène à l'arrangement. Rouvrir le Looper depuis cette scène reprend ses couches ; fermé sans couche, la scène
disparaît. Outil Claude : `looper`.

**Boucles A, B, C, D** : une rangée au-dessus des couches. Chaque boucle est une scène avec ses couches et sa longueur
(tempo et tonalité communs). **＋** crée une boucle vide ou la copie de la boucle en cours (ses couches sur de nouvelles
pistes, répétées si la boucle est plus longue), de 1, 2, 4 ou 8 mesures. À l'arrêt, toucher une boucle la choisit ; en
jouant, elle clignote et part à la fin de la boucle en cours, sans arrêt (un 2e toucher : au temps suivant ; touches
F1 à F4). La boucle qui joue est en vert. **Appui long** sur une boucle : la renommer (Couplet, Refrain…), la
dupliquer, la déplacer (← →), changer sa longueur, l'effacer. **→ Chanson** et **✓ Garder** ajoutent toutes les boucles
jouées, dans l'ordre A, B, C, D.

**Effets au doigt** (bouton **✦** au bout de la ligne du son, `js/perffx.js`) : une surface remplace les pads pendant que
la boucle tourne. Glisser à gauche étouffe le son (filtre qui garde le grave), à droite l'affine (filtre qui garde
l'aigu) ; plus haut, plus d'écho et de résonance. Quatre boutons à tenir : **Répéter** (un ¼, ⅛ ou 1/16 de temps
rejoué en boucle, calé sur la double croche), **Ralenti** (le son freine comme un disque), **Coupures** (le son coupé en
rythme), **Écho** (lance un écho qui s'éteint). La touche **◠ Filtre** (allumée ou éteinte) change la surface en pad de
filtre : gauche/droite le **cut off** (fermé à 80 Hz, ouvert tout à droite), bas/haut la **résonance**, avec la courbe
dessinée. **◍ Phaser** et **≋ Flanger**, sur la même rangée, font
de la surface le réglage du balayage : gauche/droite la **vitesse** (0,05 à 6 Hz), bas/haut la **profondeur** (tout en
bas, rien). Un seul des trois à la fois. On lâche, tout revient ; **🔒 Tenir** garde l'effet (un toucher le
relâche). **Tout** agit sur tout le Looper ; toucher une couche ne vise qu'elle. Une couche visée, **Garder le phaser
sur …** (ou le flanger) laisse l'effet réglé au doigt sur la couche : il joue à chaque passage et reste dans la chanson ;
la pastille **✕** le retire. Le reste n'est pas enregistré : c'est pour jouer en direct. Outil Claude :
`looper({ effets })`.

**Changer de son pendant que la boucle tourne** : ‹ › passe au son d'avant ou d'après, et toucher son nom ouvre le
**panneau des sons** (`js/soundpanel.js`) : recherche, catégories (les basses rangées par couleur de son), filtres et
favoris ☆. Les couches disparaissent, les pads restent jouables dessous. Le son touché va aux pads et à la dernière
couche de cet instrument, ou, avec **Mes pads seulement**, aux pads seuls ; **↶ Revenir** rend le son d'avant.

Sur le téléphone, le bouton **Looper** de l'accueil ouvre la même fenêtre en plein écran (`js/phonelooper.js`), sur une
chanson à part : **✓ Garder** la range dans **Mes chansons** (chaque boucle répétée sur 8 mesures environ), où
**Modifier** la rouvre dans le Looper. La lecture passe par le moteur complet, en direct. En haut, chaque réglage porte
son nom (Tonalité, Tempo, Longueur, Clic, Décompte, Calé).

Sur iPhone (iOS 17 et suivants), StepSeq sonne aussi en mode silencieux, comme une application de musique
(`js/audiosession.js`, test `node --test tests/audiosession.test.js`).

Sur le téléphone, trois écrans sous les boucles, **Pads | Mixeur | Effets**, sans arrêter la boucle. **Pads** : les
couches en fines lignes, les pads en grand, la batterie avec les mêmes noms que dans Jouer (Grosse caisse, Caisse claire, Charleston fermé…). **Mixeur** : une tranche par couche avec curseur de volume, vumètre, **M**,
**S** (solo d'écoute, jamais gardé), les effets gardés et **⋯** (son, ✎ notes, dupliquer, retirer ; aussi par appui long
ou double toucher sur la tranche). **Effets** : la surface au doigt, la couche visée choisie en haut.

### Rhythm Wheel : des roues et des aiguilles (`js/rhythmwheel.js`, `js/phonewheel.js`)

Sur le téléphone, la tuile **Rhythm Wheel** de l'accueil ouvre un cadran : 1 à 8 roues l'une dans l'autre, chacune avec
2 à 32 temps, et des aiguilles qui tournent dans le sens d'une montre. Toucher un point pose un coup, puis un coup fort,
puis l'enlève. Chaque roue porte 1 à 4 aiguilles ; chacune joue **sa percussion** (tambours graves, troncs creux des îles, balafon, darbouka, congas, clave, kick…, rangés par familles)
quand elle passe sur un coup. Toucher son nom règle la percussion, l'**avance** (en temps : un canon) et le volume.
**Coups − ＋** répartit les coups régulièrement. **Même tour** : toutes les roues font un tour en une mesure (3 contre 4) ;
**2 mesures** : le même tour, deux fois plus long ; **Même pas** : les temps ont la même durée, les roues se décalent peu à peu. **Modèles** : 50 départs rangés par onglets (Années 80, Techno, Îles, Afrique,
Latines, Orient et Espagne, Jeux de roue). L'onglet **Années 80** reprend la
batterie de dix chansons avec les sons de leurs machines (CR-78, TR-808, DMX, LM-1, LinnDrum) ; chaque ligne dit d'où vient le motif :
**Grille d'époque** (recopiée d'International Musician, mars 1986), **En partie** ou **De mémoire**. Les sons des boîtes à rythmes viennent de tidal-drum-machines (en ligne). Les
percussions du monde sont le kit `monde` de `samples/live/` (VCSL, CC0) ; « Tronc » est un tambour à fente, « Gros
tronc » le même accordé 7 demi-tons plus bas : aucun enregistrement libre de toere ou de pahu n'a été trouvé.

**Envoyer ▸** envoie le rythme : **Looper** (boucle A « Rythme », une couche Batterie par aiguille, puis ♫ Jam si tu
veux), **Session jam** (tu joues les accords sur les pads, le groupe suit avec **◷ Mon rythme** à la place de sa
batterie), **Chanson** (il remplace la batterie d'une scène d'une chanson faite au téléphone en 4/4, au tempo de la
chanson, ou devient une nouvelle chanson d'une scène ; les roues ne se retouchent plus dans la chanson, choisir un motif
de batterie le remplace) ou **Garder le rythme seul**, qui range la chanson dans **Mes chansons** (une piste par aiguille ; en « Même pas », la boucle gardée dure
jusqu'à ce que les roues se retrouvent, 8 mesures au plus) et **Modifier** la rouvre, sauf si ses notes ont été
retouchées dans la Grille. Sans cela, la roue en cours est retrouvée à la prochaine ouverture.

### Session jam : un groupe suit tes accords (`js/jam.js`, `js/jampanel.js`)

Menu principal ▸ **Session jam…** ouvre une fenêtre simple : au centre, l'accord entendu avec **▶** et **● Enregistrer** ;
à sa gauche l'énergie du groupe (**Calme**, **Normal**, **Énergique** ; en Calme, tout le groupe joue moins fort et chacun prend sa partie la plus tranquille : basse en rondes, clavier et nappe tenus, guitare en arpège), à sa droite **Roulement**, **Break** et **Finir**
(le groupe conclut au temps 1 suivant). Dessous, **16 pads d'accords** rangés comme ceux du Looper : en bas les 7
accords de la tonalité et la tonique à l'octave, en haut les mêmes avec une couleur (7e par défaut : Cmaj7, Dm7, G7… ;
touches 1 2 3 4 / A Z E R / Q S D F / W X C V, cachées sur un écran tactile). À l'arrêt, un toucher choisit l'accord de départ et ▶ (ou Espace) lance le groupe, même deux touchers rapides ne le lancent pas ;
ensuite, un toucher et le groupe suit, dans un style (Pop rock, Dance, Latino, **Ambient** : nappes lentes, piano épars,
cloches, sans batterie en Calme ; **Rock** : guitare saturée, orgue ; **Ballade piano** : piano à queue, violons, balais
seulement en Énergique ; **Soul & Jazz** : Rhodes, contrebasse, orgue, balais ; **Funk & Disco** : clavinet, slap, guitare
étouffée ; **Reggae** : one drop, skank, orgue « bubble », piano sur 2 et 4 ; **Synthwave** : LinnDrum, basse Moog,
arpège 80 ; **Reggaeton** : dembow 808, guitare nylon ; **Techno mélodique** : 909, basse ronde, piano, arpège trance ;
**Drum & bass** : breakbeat, basse Reese, Rhodes ; **Hip-hop lo-fi** : boom bap MPC, contrebasse, Rhodes, guitare jazz ; **Orchestre** :
percussions d'orchestre (timbales, grosse caisse, cymbale) seulement en Énergique, violoncelles, violons (piqués en
Énergique, trémolo au Pont), cors, harpe, glockenspiel ; tous aussi sur le téléphone). ⚙ Paramètres › **Style** ouvre une feuille de tuiles (▶ : deux mesures
d'écoute) ; un style donne son tempo, sa tonalité, ses sons et ses musiciens allumés, et le son de chacun s'écrit sous
son nom. Dans **Grilles ▾**, les grilles du style ont une ★.
Six musiciens à allumer ou couper : Batterie, Basse, Nappe, Clavier, **Guitariste** et **Arpège** (un second clavier qui
ne joue que des arpèges, avec ses 20 sons à lui : synthés d'arpège, plucks, cloches et mallets enregistrés, harpes ;
au départ Arpège années 80 en Pop rock, Arpège trance en Dance, Pluck tropical en Latino, Célesta en Ambient). **⚙ Paramètres** regroupe le reste : style, tempo, tonalité, couleur des accords, **🎤 Micro**
et **clavier MIDI** (StepSeq reconnaît l'accord joué : renversements, basse à part = C/E, **Un doigt** = une note donne
l'accord de la tonalité ; **Suit ta force** : l'énergie suit la force du jeu), Mon son, Changement (tout de suite, au
temps, à la mesure ; deux touchers rapides sur un pad le font partir tout de suite), Départ, et le son, la partie et le volume de chaque musicien. **● Enregistrer** garde la prise ; à
la fin, elle est découpée en phrases de 4 mesures rangées en scènes (Couplet ×2, Refrain…) et **✓ Créer la chanson** en
fait une nouvelle chanson de la Grille dans la tonalité choisie, avec les notes jouées au clavier MIDI sur la piste
« Mon jeu ». La Session jam existe aussi en **page à part**, `jam.html`, plein écran sur ordinateur comme sur téléphone : la
chanson créée y est rangée dans « Mes chansons » puis ouverte dans StepSeq. Depuis le Looper du téléphone, **♫ Jam** y envoie les boucles : A à D deviennent Couplet, Refrain, Pont et Intro, les accords sont lus dans tes notes, tes couches continuent de jouer (interrupteur **⟲ Mes couches**) et les musiciens qui les doubleraient sont éteints au départ (`js/songsend.js`, test `node tests/e2e/phone-envoyer.js`). Sur le téléphone, le bouton **Session jam**
de l'accueil (à côté de **Looper**) ouvre cette page.

**Accords | Soliste** au-dessus des pads : en **Soliste**, les 16 pads jouent les notes de la gamme complète de la
tonalité (le grave en bas, la tonique en bas à gauche), et les notes de l'accord en cours sont entourées en vert ; on
choisit le son (Lead…) et l'octave (− 4 ＋). Tab passe d'un mode à l'autre. Le solo enregistré devient la piste « Solo ».
Le Soliste a sa propre sortie audio, au délai le plus court (`SS.newAudioEngine`, `js/audio.js`) : la note part au toucher,
même si le groupe garde sur téléphone un tampon plus long pour ne pas grésiller ; le groupe baisse un peu pour lui laisser
la place.
En bas, la **Grille** garde les 4 (ou 8) dernières mesures jouées : **⟳ Faire tourner** les fait boucler seules (touche G),
**Grilles ▾** propose des grilles toutes faites de la tonalité (un accord par mesure ou toutes les 2 mesures). Pendant que
la grille tourne, un pad touché joue son accord une seule mesure, puis la grille reprend ; **■ Grille** l'arrête.
**Remplacer un accord** : toucher une case de la Grille (elle passe en orange), puis un pad : la case prend cet accord pour
de bon (la grille qui tourne le joue au prochain passage ; deux touchers rapides sur le pad, si c'est la case en cours : tout de suite) ;
retoucher la case annule le choix, **↶** annule le dernier remplacement.
**Accords conseillés** : pendant le jeu, les pads qui vont bien après l'accord en cours s'entourent de vert (vert pâle :
possibles aussi) ; si les derniers accords commencent une grille connue (Am F C…), le pad qui la termine prend une étoile
orange et la Grille montre « G ? » en pointillé. ⚙ Paramètres › Conseils : Non, Discrets (par défaut) ou Forts (les autres
pads assombris).
**Couplet · Refrain · ＋** au-dessus de la Grille : chaque partie garde sa grille et son énergie (Couplet Normal,
Refrain Énergique ; ＋ ajoute Pont puis Intro, 4 parties au plus). En jouant, toucher une partie la fait venir à la fin de
la mesure, avec un roulement (le bouton clignote ; un 2e toucher annule) ; une partie vide garde les mesures qu'on y joue
et les fait tourner au retour. Dans la prise, les scènes portent le nom des parties jouées (Couplet, Refrain, Couplet 2…).
Sur téléphone, **📱** sous Énergique : pencher vers soi = Calme, à plat = Normal, vers l'avant = Énergique ; ou, avec
⚙ Paramètres › Pencher › Filtre, le son du groupe s'étouffe ou s'éclaircit (pas celui du Soliste).
Outil Claude : `sessionJam` (`grille`, `soliste`, `note`, `conseils`, `partie`, `pencher`).

### Console Live : jouer les réglages pendant la lecture

Le bouton **Live** de la barre du haut (écran des pistes) ouvre un bandeau en bas de l'écran : une tranche par piste,
avec un bouton rotatif par réglage (cutoff, résonance, enveloppe, decay, filtre DJ, écho, reverb, volume ; batterie et
Juno-106 : filtre DJ, écho, reverb, volume). Le filtre DJ sur un synthé ou des cordes fait les boucles filtrées de la house. On tourne en glissant vers le haut ou le bas (Maj : réglage fin), double-clic = retour
à la courbe. Un pavé **Cutoff × Résonance** joue les deux à la fois sur la piste choisie, et la courbe du réglage choisi
s'affiche sur toute la chanson sous les tranches. Le geste s'entend aussitôt, y compris sur une note tenue (drone, nappe).
- Sans enregistrement, le réglage reste où on le laisse jusqu'à l'arrêt.
- **Enregistrer les gestes** : ce qu'on joue s'écrit dans l'automation par temps du passage joué (chanson ou scène en
  boucle). **Au toucher** : le geste s'écrit tant qu'on tient le bouton, puis la courbe reprend ; **Verrou** : la
  dernière valeur continue de s'écrire jusqu'à l'arrêt. Une prise = une étape Ctrl+Z, ou **Annuler la prise**.
- Code : `js/liveconsole.js` (gestes, écriture, prise ; sans DOM), `js/liveconsolepanel.js` (bandeau), valeurs tenues
  dans `SS.beatAuto.setLive`. Tests : `tests/liveconsole.test.js`, `tests/e2e/live-console.js`. Outil Claude : `consoleLive`.
- **Mouvement** (pistes avec un phaser ou un flanger) : profondeur de l'effet, de ×0 (immobile) à ×2.
- **Contrôleur MIDI** (Chrome, contrôleur branché en USB) : le bouton du contrôleur, à droite de la barre, demande
  l'accord la première fois puis affiche son nom avec un voyant vert. **Apprendre** : on clique un bouton de la console
  puis on tourne un potard ou un fader, ils sont reliés (étiquette sur le bouton, liste des liens à droite, × pour en
  retirer un). Un **Launch Control XL** est reconnu : chaque piste reçoit une colonne (potard du haut = filtre, du
  milieu = résonance ou mouvement, du bas = écho ou reverb, fader = volume), à changer dans la liste **Colonne 1 … 8**
  à côté du nom de la tranche en mode Apprendre (**Une colonne par piste** les remet dans l'ordre). Un potard ne fait
  pas sauter le son : il prend la main en croisant la valeur (un trait bleu montre où il est). Il s'enregistre comme un
  geste à la souris ; en Au toucher, il est lâché une demi-seconde après son dernier mouvement. Les liens sont gardés
  par contrôleur dans le navigateur, pas dans la chanson. Code : `js/livemidi.js` ; tests `tests/livemidi.test.js`,
  `tests/e2e/live-console-midi.js`.

### Phaser et flanger

Deux onglets de la fenêtre **Effets** d'une piste (bouton FX), après Chorus. Chacun a son mélange, sa **vitesse**
(**Libre** en Hz ou **Au tempo** : 1 temps, 1, 2, 4 ou 8 mesures par balayage), sa profondeur et sa résonance ; le
phaser choisit son centre et son nombre d'**étages** (4, 6, 8, 12), le flanger son retard (résonance négative = son
creux). Préréglages : phaser Lent (nappe), Disco 70, Psyché, Piano électrique ; flanger Jet, Léger, Métallique, Creux.
- Dans la tranche de la piste, avant le volume ; un effet éteint est débranché. Code : `js/audio.js` (`buildPhaser`,
  `buildFlanger`), `SS.modRate` dans `js/sounds.js`, fenêtre `js/fx.js`. Courbe par temps : **Mouvement** (`mov`).
- Outil Claude : `effets` (`phaser`, `phaserMesures`, `phaserEtages`, `flanger`…). Test : `tests/e2e/phaser-flanger.js`.

### Distorsion

Premier onglet de la fenêtre **Effets** d'une piste. Quatre modes : **Douce** (chaleur à lampes), **Dure** (écrêtage
net), **Fuzz** (très poussée et sale, basses électro saturées), **Bits** (son écrasé en marches d'escalier, batteries).
Réglages Mix, Quantité et **Ton** (passe-bas après la saturation) ; le volume est rattrapé quand on monte la quantité.
Préréglages : Chaude, Basse électro, Stabs saturés, Batterie écrasée.
- Dans la tranche, juste après le panoramique et avant le phaser ; éteinte, elle est débranchée. Code : `js/audio.js`
  (`distCurve`, `buildDist`), `SS.DIST_MODES` dans `js/sounds.js`. Outil Claude : `effets` (`distorsion`,
  `distorsionMode`, `distorsionQuantite`, `distorsionTon`). Test : `tests/e2e/distortion.js`.
- Un preset du synthé peut la suggérer (`fx: { dist: { mode, drive } }`) : elle est posée à la création de la piste,
  et dans l'assistant elle fait partie du son (`js/bandmix.js`).

### Sons French touch, électro saturée, synthwave

Dans l'esprit de Kavinsky, Justice et Daft Punk (sons originaux du synthé intégré) : **Basse tronçonneuse** (fuzz),
**Guitare synthé saturée** (solo, vibrato tardif), **Talkbox qui chante** et **Chœur robot vocodé** (voyelles),
**Stabs saturés**, **Piano house à phaser**, **Cordes disco** et **Cuivres disco courts** (à filtrer dans la console
Live). Nightcall propose le chœur vocodé et la guitare saturée, Get Lucky le talkbox, le piano house et les cordes disco.
- Deuxième série : **Basse filter house**, **Basse octaves saturée**, **Basse synthé « slap »** (l'attaque tombe d'un
  demi-ton : enveloppe de hauteur `pitchFrom` en cents, `pitchTime` en secondes), **Lead robot filtré**, **Arpège
  Outrun**, **Stab cuivré filtré house**, **Montée saturée** (deux octaves en 8 s). Kits **Électro qui tape** (909
  saturée) et **House compressé** (909, pièce sur le clap) : distorsion et reverb posées par élément (`fx` du kit).
- Modèle original **« Disque rayé »** (Funk & Disco, filter house, 123 BPM, La dorien) : une boucle de deux mesures
  jouée comme un échantillon (cordes VSCO, trompette, guitare enregistrées), cachée puis révélée par le filtre DJ,
  talkbox au drop. Pas d'échantillon de disque (droits) : on peut importer ses propres boucles avec « Ouvrir un
  fichier… » (dossier .zip). Son mix **French touch** (`mix: 'frenchtouch'`, `js/bandmix.js`) : tout pompe sur la
  grosse caisse sauf elle, saturation douce sur la basse, la grosse caisse et la caisse claire, salle courte.
- Modèle original **« Court-circuit »** (Funk & Disco, électro saturée, 120 BPM, Fa♯ mineur) : riff de stabs saturés
  en doubles décalées sur Fa♯m Fa♯m Ré Mi, basse à la fuzz qui pompe, lead de guitare synthé au drop, coupure aux
  cordes disco et au chœur robot. Mix **électro saturée** (`mix: 'electrosat'`) : la French touch avec la grosse caisse
  et la caisse claire plus en avant.
- **Voyelles** du synthé intégré (`vowel`, `vowelStep`, `vowelOpen`) : trois filtres de formants réglés sur une voyelle
  (a, e, i, o, u) ; la suite avance d'une lettre tous les `vowelStep` temps, et `vowelOpen` fait partir chaque note de
  « ou » vers la voyelle (bouche qui s'ouvre). `SS.VOWELS`, `SS.vowelAt` dans `js/sounds.js`.
### Conditions de déclenchement

Inspirées des « trig conditions » des machines Elektron (et de la probabilité des notes d'Ableton Live) : une note
(menu du clic droit, ligne **Condition**) ou un pas de batterie (clic droit sur un pas allumé) ne joue que si sa
condition est remplie à ce passage de la boucle (`SS.TRIG_CONDS`, `SS.trigOk` dans `js/project.js`) :

| Condition | Joue… |
|---|---|
| 75 %, 50 %, 25 %, 10 % | avec cette probabilité, tirée à chaque passage |
| 1:2, 2:2, 1:4, 2:4, 3:4, 4:4, 1:8, 8:8 | au passage A de chaque groupe de B (1:4 = premier sur quatre) |
| 1er / Pas 1er | seulement au premier passage / à tous sauf le premier |

- **Passage** : un tour de la boucle de la piste depuis Lecture ; en mode Chanson, depuis le début du bloc
  (répétitions du bloc comprises). Une piste plus courte que la scène compte ses propres tours.
- **Tirage reproductible** : la probabilité dépend de la piste, du pas, du bloc et du passage (hachage FNV-1a) :
  deux lectures donnent les mêmes coups, et l'export MIDI (`js/midi.js`) écrit exactement ce qu'on entend.
- Une condition porte sur toute la note (ou tout l'accord d'une piste Arpège). Elle s'applique aussi au
  déclenchement du sidechain. Gardée dans les scènes, la recopie de mesures, le copier / coller et le
  déplacement ; un pas rallumé repart sans condition.
- Repères : étiquette courte en haut à droite d'un pas de batterie (« 50% », « 1:4 », « ≠1 »), coin blanc sur une
  note ; le détail est dans l'infobulle.

### Sélection, copier, couper, coller

- **Maj+glisser** sur la ligne d'une piste ou dans le piano roll : sélection rectangle (Ctrl+glisser : ajouter).
- **Maj+clic** / **Ctrl+clic** sur une note : l'ajouter ou la retirer de la sélection.
- **Icône de la piste** (ou `Ctrl+A`) : sélectionner toute la piste.
- Piano roll, bande **Mesures** : clic = une mesure, glisser = plusieurs, Maj+clic = jusqu'à.
- Outil **Sélection** (barre du bas) : glisser sélectionne sans Maj (utile au tactile).
- `Ctrl+C` / `Ctrl+X` / `Ctrl+V` / `Ctrl+D` (dupliquer), `Suppr`, `Échap`. Le collage se fait à la case
  survolée par la souris, sinon au début d'une zone vide sélectionnée, sinon juste après la sélection.
  Glisser la vélocité ou la longueur d'une note sélectionnée modifie toutes les notes sélectionnées.
- **Glisser une note sélectionnée** déplace la sélection (en hauteur aussi dans le piano roll) ;
  **Alt+glisser** en déplace une copie. Flèches `←` `→` : un pas (Maj : une mesure),
  `↑` `↓` : un demi-ton (Maj : une octave).
- **Transformer…** (menu de la barre du bas, pistes instrument et synthé ; `js/transform.js`, fonctions pures
  testées) :
  - **Inverser** : miroir des hauteurs autour de la première note, dans la gamme de la scène si elle a une
    tonalité (Do Ré Mi Fa → Do Si La Sol en Do majeur), sinon en demi-tons ;
  - **Rétrograde** : la phrase à l'envers, durées gardées (un micro-décalage s'inverse aussi) ;
  - **Durées ×2 / ×½** : positions et durées depuis le début de la sélection ; les notes qui sortent de la boucle,
    ou qui tombent sur la même note au même pas, sont retirées (le message les compte) ;
  - **Autre mode** (scène avec une tonalité) : même tonique, chaque note garde son degré (Do majeur → Do mineur :
    Mi → Mi♭, La → La♭, Si → Si♭) ; une note hors de la gamme garde son écart.
  - Accords et arpèges : l'inversion déplace l'accord entier dans la gamme (sa fondamentale suit le miroir), le
    type d'accord suit s'il est reconnu. Les notes recouvertes sont remplacées, comme au collage ; Ctrl+Z annule.

### Zoom horizontal

En bas à droite : **−** / **+**, le curseur, ou `Ctrl`+molette (pincement sur un pavé tactile), de 10 % à 200 %,
pour voir plus de mesures à la fois. **Tout voir** (touche `0`) fait tenir toutes les mesures à l'écran ;
un clic sur le pourcentage revient à 100 %. Touches `−` et `+` (ou `=`).

### Raccourcis

- `Espace` : lecture / stop
- `Ctrl+S` (`Cmd+S`) : enregistrer — `Ctrl+Maj+S` : enregistrer sous
- `Ctrl+O` : ouvrir
- `A` : accent sur les notes sélectionnées (ou retiré si elles l'ont toutes)
- Double-clic sur le nom d'une piste : renommer

## Fichiers de projet

Les projets sont enregistrés au format JSON (extension `.stepseq.json`) : tempo, mesure, pistes,
sons choisis, pas et notes. Sous Chrome / Edge, **Enregistrer** réécrit le même fichier après le
premier enregistrement ; les autres navigateurs téléchargent le fichier.

### Enregistrement automatique, sans message (`js/store.js`, `js/mysongs.js`)

- **Mes chansons** (**Chansons**, dans le menu de l'icône de l'application) : chaque chanson est enregistrée automatiquement dans le navigateur
  (IndexedDB), environ une seconde après chaque modification, sous son identifiant. **Nouvelle chanson** et **Ouvrir**
  n'écrasent plus rien, et il n'y a plus d'avertissement en quittant la page. La fenêtre liste les chansons
  (ouvrir, dupliquer, supprimer) et leurs **versions** : un instantané au plus toutes les 10 minutes de travail,
  40 par chanson ; **Restaurer** garde l'état actuel dans les versions. Au démarrage, c'est la version la plus récente
  qui s'ouvre (par exemple après une retouche sur la page téléphone), et un contenu enregistré par un autre onglet
  est gardé dans les versions avant d'être remplacé.
- **Fichier lié** (Chrome / Edge) : après un premier **Enregistrer** (ou un **Ouvrir**), chaque modification
  réécrit ce fichier. Le lien est gardé d'une session à l'autre ; après un redémarrage du navigateur,
  l'indicateur affiche « Reprendre *fichier* » : un clic redonne l'autorisation d'écrire. Placé dans un dossier
  Dropbox / OneDrive / Google Drive, le fichier est aussi sauvegardé sur le web.
- L'indicateur d'enregistrement (barre du haut) montre l'état (« Enregistré · chanson.stepseq.json ») ; un clic ouvre
  « Mes chansons ». Si le navigateur refuse l'enregistrement (stockage plein), il devient rouge, « **Pas enregistré** » :
  un clic propose **Enregistrer un fichier**, **Libérer de la place** et **Réessayer** ; chaque modification réessaie,
  et quitter la chanson demande confirmation. Sur le téléphone, la chanson reste ouverte, et l'accueil propose de la
  **Reprendre** une fois la place faite (`js/savepanel.js`, `js/phoneunsaved.js`).
- Un fichier abîmé s'ouvre avec ce qui est lisible. Un fichier fait par une version plus récente de StepSeq s'ouvre avec un
  avertissement ; il n'est pas réécrit.
- La même chanson ouverte dans **deux onglets** : dès que l'un l'enregistre, l'autre affiche « **Modifiée ailleurs** » et
  propose de **Recharger** ou de **Garder celle-ci**. La version écartée reste dans les versions de la chanson. Sur le
  téléphone, la question vient au moment de créer : **Garder les deux** ou **Remplacer**. Les données restent dans ce navigateur : pour changer d'appareil, passe par le fichier.
- **Google Drive** (`js/gdrive.js`, `js/drivepanel.js`) : menu ▸ **Enregistrer sur Drive** range la chanson
  (fichier `.stepseq.json`, remplacé à chaque envoi) dans un dossier **StepSeq** du Drive, avec son audio `.wav`
  (16 bits, 44,1 kHz) si on le veut ; menu ▸ **Ouvrir depuis Drive…** liste ce dossier (♪ audio) et ouvre une chanson.
  La première fois, **Se connecter avec Google** (droit `drive.file` : StepSeq ne voit que les fichiers qu'il a créés).
  **Options ▸ Google Drive** : compte (Se déconnecter), dossier, audio avec la chanson (Jamais | **Demander** |
  Toujours ; « Demander » propose la case « Avec l'audio », décochée), et « Aussi sur Drive à chaque Ctrl+S »
  (éteint au départ). Dans « Mes chansons », un nuage vert = à jour sur Drive, orange = modifiée depuis l'envoi.
  ID client OAuth Google : constante `CLIENT_ID` de `js/gdrive.js` (origine autorisée `https://ngoubier.github.io`) ;
  pour un essai ailleurs, `localStorage['stepseq.driveClientId']`. Claude : `drive()`, `driveEnregistrer`, `driveOuvrir`.
  Sur le téléphone : Exporter ▸ Où : Drive, et « Ouvrir depuis Drive » sur l'accueil (voir plus haut).

### Import / export MIDI (`js/midi-file.js`, `js/midi.js`, `js/midipanel.js`)

Import : **Ouvrir un fichier…** sur un `.mid` ou un projet **Ableton Live** `.als` ; export : **Exporter…**, format **MIDI** (menu de l'icône de l'application).

**Import** (nouveau projet) :

- **projet Ableton Live** (`.als`, `js/ableton.js`) : le XML compressé est lu dans le navigateur et devient un fichier
  MIDI que l'import ci-dessous range en scènes. Repris : tempo, mesure, pistes MIDI et notes des clips de
  l'Arrangement (boucles, début de clip, transposition « Pitch »), volume et panoramique de la console, repères,
  automations de volume (CC 7), de cutoff (CC 74) et de résonance (CC 71), relatives au réglage le plus joué.
  Découpage **D'après les clips** (par défaut) : une scène commence là où les pistes qui jouent changent. Les sons des
  plugins ne se lisent pas : programme General MIDI choisi d'après le nom de la piste ; un Drum Rack à un son prend la
  note GM de son nom (Kick, Snare, Hats…). Ignorés et listés dans le bilan : pistes audio, vue Session, retours,
  envois, effets, autres automations. Le **dossier du projet compressé en `.zip`** donne en plus les échantillons
  de batterie : case **Échantillons du projet pour la batterie** (cochée), chaque piste Drum reconnue (Kick, Snare,
  Hats…) joue le `.wav` de son Drum Rack (source `user`, rangé dans le navigateur par `js/usersamples.js`, base
  IndexedDB partagée avec les pistes génératives ; un projet enregistré en fichier et ouvert ailleurs ne l'a pas) ;

- notes placées sur la double-croche, avec leur **décalage d'attaque gardé** en micro-décalage (`ev.shift`, ± ½ pas :
  le jeu humain et les triolets restent à leur place), vélocité, durée (pédale de sustain appliquée) ;
- **expression (CC 11)** : devient une courbe de **Volume** dans chaque scène (seulement les points utiles, la courbe
  est linéaire entre deux points). Sur une piste qui a cette courbe, le jeu automatique (onglet Jeu) ne gonfle plus les
  notes (sauf un soufflet posé à la main) : il garde l'articulation, le phrasé et la force de frappe, et le **timbre suit
  la courbe** (plus sombre quand elle est basse, il s'ouvre quand elle monte, pendant la note aussi) ; à l'export, la
  courbe repart en CC 11 ;
- **volume (CC 7)** : le volume de la piste est le plus fort du fichier ; les montées et fondus deviennent la même
  courbe de **Volume** par scène (multipliée par l'expression s'il y en a). Une scène qui revient garde ceux de son
  premier passage ;
- **cutoff (CC 74)** et **résonance (CC 71)** : deviennent l'**automation par temps** de la piste (bouton ∿), passage
  par passage (le filtre peut s'ouvrir au 2ᵉ couplet seulement), avec la même échelle qu'à l'export (64 = réglage du son) ;
- la fenêtre d'import montre ces **mouvements de son** : piste, courbe sur tout le morceau, destination ;
- une piste par
  instrument (piste MIDI × canal), avec le soundfont `gm_*` du programme GM, le nom de piste et le panoramique
  (CC 10) de départ ;
- batterie (canal 10), au choix : **General MIDI** (par défaut) — une piste Drum par note GM (35–81), jouée par
  la bibliothèque `gm` avec son son d'origine ; ou une **boîte à rythmes** — une piste par élément (table GM →
  kick, caisse claire, charleston, toms…, repli sur la LinnDrum ou la TR-808 pour un son absent), jusqu'à
  4 percussions latines séparées, les autres regroupées. Les notes hors norme GM vont toujours sur une boîte à rythmes ;
- programmes 2 à 4 (Bright, Electric Grand, Honky-tonk) : variante correspondante de `gm_piano` ;
- tempo le plus long du fichier, mesure de départ, tonalité estimée (`SS.harmony.detect`), mesures vides du début
  supprimées ;
- **analyse de la structure** (`SS.midi.analyze`) : phrases de 4 mesures, sections là où l'orchestration change
  (ou aux marqueurs du fichier), boucles de 1, 2 ou 4 phrases qui se répètent (ressemblance piste par piste,
  tolérance d'un pas pour le jeu humain), réutilisation des boucles déjà vues, noms estimés (Intro, Couplet,
  Refrain, Pont…). Trois réglages : Fidèle (0,95), Équilibré (0,85), Compact (0,7). Le bilan donne la part des
  notes rejouées à leur place ;
- perdu : résolution plus fine que la double-croche, changements de tempo / mesure en cours de morceau, pitch
  bend, autres contrôleurs, changements de programme en cours de morceau, SysEx. Tout est listé dans la fenêtre.

**Mode General MIDI** (`project.gm`) : réglage du projet partagé par la fenêtre « Nouvelle piste » (bouton
« Tous / General MIDI » en haut) et Band (bouton « General MIDI »), activé par l'import MIDI. La fenêtre de piste
range alors les 128 programmes dans les 16 familles de la norme (`SS.GM_PROGRAMS`, `SS.GM_GROUPS`,
`SS.gmInstrumentFor`), ne propose que la batterie General MIDI et désactive le type Synthé. Band remplace chaque
choix par son équivalent GM (`SS.midi.gmEquivalent` ; les sons `gm_*` conseillés passent en premier) et joue la
batterie avec le kit `gm` (`SS.Band.KITS.gm`). Liste des pistes : badge « GM n » (bleu : programme, rose : note de
batterie) sur chaque piste General MIDI ; en mode GM, badge orange « ≈ GM n » sur les autres, qui convertit la piste
au clic (`gmBadge`, `convertToGm` dans `js/ui.js`).

**Propriété `midi`** : les instruments `gm_*` du catalogue ont `midi` = leur programme GM (0–127), les types de
drums (`SS.DRUM_TYPES`) et les sons de `SS.GM_DRUMS` ont `midi` = leur note GM. Les autres sons n'en ont pas.
`SS.trackMidi(piste)` donne `{ program }` ou `{ note }` pour une piste General MIDI, sinon `null`.

**Export** (fichier type 1, 480 PPQ) : chanson (arrangement déplié, marqueurs de scènes, armure par scène) ou
scène en cours répétée ; une piste MIDI par piste, batterie sur le canal 10 ; arpèges rendus note par note
(ARP ONE est déterministe), swing et placement des pistes en option, pistes muettes exclues en option ; volume
(CC 7) et panoramique (CC 10) ; jeu des pistes en option (nuances, CC 11, articulations, strum, pédale en CC 64 :
voir « Jeu »). Sons non GM → programme GM le plus proche (synthés intégrés, VCSL, Juno-106 selon
le nom du patch) ; batteries Dirt-Samples / VCSL → note GM devinée d'après le nom de la banque. Les instruments
`gm_*` (programme de la variante jouée) et la batterie General MIDI (note de la banque) sont exportés exactement. Non exporté :
sound design, effets, mixage, mastering, humanisation.

### Exporter l'audio : master et stems en WAV (`js/render.js`, `js/audioexport.js`, `render.html`)

**Exporter…**, format **Audio (WAV)** (menu de l'icône de l'application) calcule la chanson en fichier WAV, **hors temps réel** :
exactement ce qu'on entend avec Lecture (sons, mixage, effets, Master et mastering), mais plus vite que le temps réel
et sans décrochage possible, puis le télécharge. Tout se fait dans le navigateur, rien n'est envoyé.

- **Contenu** : la chanson (arrangement) ou la scène en cours, répétée 1 à 64 fois.
- **Fichiers** : le **master** (la chanson mixée et masterisée) et, au choix, des **stems** : un fichier **par
  musicien** (pistes Band d'un même musicien ensemble : toute la batterie, le percussionniste à part ; les autres
  pistes, une par fichier) ou **par piste**. Seules les pistes qu'on entend (Muet / Solo) donnent un stem. Chaque stem
  garde sa part de reverb et d'écho (envois vers les bus partagés) et le pompage du sidechain, mais pas le traitement
  du Master : posés ensemble dans un logiciel de musique, ils redonnent le mix avant mastering (écart mesuré : −62 dB
  sur la démo). Plusieurs fichiers : une archive `.zip` (`Titre - master.wav`, `Titre - stems/01 Batterie.wav`…).
- **Format** : WAV PCM **24 bits** (par défaut) ou **16 bits** (CD), avec dither triangulaire (TPDF), ou **32 bits
  flottant** (rien n'est écrêté) ; **44,1 kHz** ou **48 kHz** (vidéo).
- **Bornes** : le pré-roll du moteur est retiré (le fichier commence sur la première note, en gardant les notes jouées
  en avance et l'humanisation), la fin est coupée quand la queue de reverb passe sous −80 dBFS (8 s rendues après
  la dernière mesure ; si elle sonne encore, fondu d'une demi-seconde). Master et stems ont le même départ et la même
  longueur ; le master est recalé sur les stems (intercorrélation : le limiteur à anticipation du mastering le
  retarde de 4 à 5 ms).
- **Bilan du master** (EBU R128 / BS.1770-4, mesuré sur le fichier) : volume intégré et court terme maximal (LUFS),
  ce qu'en feront les plateformes (−14 LUFS), crête vraie (sur-échantillonnage ×4, alerte au-dessus de −1 dBTP),
  dynamique (PLR), écart de volume (LRA) et corrélation stéréo (compatibilité mono) ; crête de chaque stem (alerte à
  0 dBFS hors 32 bits flottant).
- **Arrêter** (ou <kbd>Échap</kbd>) interrompt le rendu. Durée : environ la moitié de la durée de la chanson par rendu
  sur un ordinateur récent, et un rendu par stem en plus du master.

Fonctionnement : chaque rendu se fait dans un cadre invisible qui charge `render.html` (le moteur audio seul : ni
interface, ni « Mes chansons », ni enregistrement automatique ; le stockage du navigateur y est en lecture seule).
`js/render-boot.js` y remplace le contexte audio par un `OfflineAudioContext` et retient la minuterie du séquenceur ;
`js/render-host.js` charge tous les sons de toutes les scènes, lance la lecture en mode chanson comme le bouton
Lecture et appelle le séquenceur toutes les 50 ms de son rendu. Pour qu'un stem tombe exactement sur le master, les
tirages aléatoires (humanisation, bruit, réponses de reverb) suivent une suite fixe, et les autres pistes jouent à
volume nul plutôt qu'en muet (mêmes notes programmées dans le même ordre, sidechain du kick compris). Tests :
`node --test tests/render.test.js`, `node tests/e2e/audio-export.js`.

## Sons

Les sons proviennent des bibliothèques utilisées par [strudel.cc](https://strudel.cc) :

- [tidal-drum-machines](https://github.com/ritchse/tidal-drum-machines) (boîtes à rythmes),
  via [dough-samples](https://github.com/felixroos/dough-samples) ;
- [VCSL](https://github.com/sgossner/VCSL) (Versilian Community Sample Library) ;
  les fichiers VCSL dont le dossier contient une virgule (pianos Steinway et Kawai, kalimbas, ocarinas, psaltérion,
  certaines caisses claires et shakers) sont copiés dans `samples/vcsl/` (MP3, 10 s max) par `tools/vcsl-local.py` :
  GitHub les sert avec un en-tête que Chrome refuse. VCSL est sous licence CC0 ;
- l'orchestre [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) de Versilian Studios (CC0) :
  28 instruments (cordes en section, en pizzicato, spiccato et trémolo, contrebasse, harpe, cor, trompette, trombone,
  tuba, flûte, piccolo, hautbois, clarinette, basson, marimba, xylophone, glockenspiel), hébergés avec l'app dans
  `samples/vsco/` (MP3, une nuance par note, 8 s max, 23 Mo). `tools/vsco-local.py` les prépare et mesure leur
  accordage (`js/vsco.js`). Ils jouent les pupitres de l'étape Orchestration de l'assistant. Merci à Versilian Studios ;
- neuf vraies batteries enregistrées, tirées de kits [Hydrogen](https://sourceforge.net/projects/hydrogen/files/Sound%20Libraries/)
  sous licence libre (détail et crédits dans `samples/live/LICENSE.txt`) : les [AVL Drumkits](https://www.bandshed.net/avldrumkits/)
  de Glen MacArthur (CC BY-SA 4.0 : Black Pearl pour la pop, Red Zeppelin pour le rock, Blonde Bop pour la ballade,
  aux baguettes, aux fagots et accordé haut pour le reggae roots, Buskman's Holiday pour le cajón et les percussions), le Forzee Stereo Drumkit (Tama,
  GPL 2) et le kit Pacific de Bransin James Anderson (CC BY-SA 3.0). Chaque élément existe en plusieurs niveaux de
  frappe : le coup joue celui de sa vélocité, ce qui rend les ghost notes naturelles. Hébergées dans `samples/live/`
  (MP3, 4 s max, 21 Mo), préparées par `tools/live-drums.py`. S'y ajoutent les **percussions salsa** (dossier `salsa` :
  congas, bongos, cloches, claves, güiro et maracas de la VCSL, timbales de la banque General MIDI FluidR3) ;
- la bibliothèque **libre** (`samples/libre/`, préparée par `tools/libre-local.py`, crédits dans
  `samples/libre/LICENSE.txt`) : célesta d'echo~parallax, basse, guitare jazz et chœur de FreePats, crash inversée de
  Big Rusty Drums, tuba [War Tuba](https://github.com/sfzinstruments/karoryfer.war-tuba) de Karoryfer (CC0),
  saxophones alto, ténor et baryton [MTG Solo Saxophones](https://github.com/sfzinstruments/MTG.SoloSax) du Music
  Technology Group de l'Universitat Pompeu Fabra (CC BY 4.0, programmés par kinwie), trombone et trombone basse des
  [Musical Instrument Samples](https://theremin.music.uiowa.edu/MIS.html) de l'Université de l'Iowa (libres d'usage).
  Les notes courtes des saxophones et des trombones sont prolongées à 6 s (partie tenue bouclée en fondu enchaîné) ;
  **guitares enregistrées** (CC0) : folk Martin HD28 de Jeff Learman, classique nylon de FreePats, électrique claire
  (Emilyguitar) et électrique twang (Gretsch de Black And Green Guitars) de Karoryfer Samples, guitare-banjo ganjo ; chaque
  note ramenée à la même crête. Le Guitariste de l'assistant les prend à la place des guitares General MIDI (folk, nylon,
  électrique claire, banjo) ; **basses** au médiator, étouffée et vintage aux doigts (Pastabass de Karoryfer, CC0) et
  **violoncelle solo** à l'archet et en pizzicato (Karoryfer x bigcat, CC0 ; la basse au médiator et le violoncelle
  remplacent leurs sons General MIDI dans l'assistant) ; dans la fenêtre Nouvelle piste, leur étiquette est **Enregistrés** (tous les sons
  enregistrés : VCSL, VSCO 2, bibliothèque libre), à choisir aussi dans « Toutes les sources » ;
- le piano de dough-samples ;
- [Dirt-Samples](https://github.com/tidalcycles/Dirt-Samples) : banques de batterie, et banques mélodiques jouées
  comme instruments (Mighty Moog, Pluck Bass, JV Bass, Jungle Bass, Juno, SID, Hoover, pads…) ;
- les soundfonts General MIDI de [webaudiofontdata](https://github.com/felixroos/webaudiofontdata) : les 125
  instruments `gm_*` de strudel, et les 47 sons de la batterie GM (notes 35 à 81, fichiers `128<note>_<kit>_…`,
  kits FluidR3, JCLive, Chaos, SBLive) pour la bibliothèque de batterie **General MIDI** ;
- plus quelques synthés Web Audio intégrés (saw, square, acid, supersaw, pads…).

## Piloter StepSeq avec Claude (`js/claude-tools.js`)

L'application expose une boîte à outils JavaScript, `window.StepSeq`, que l'extension **Claude in Chrome** appelle avec son
outil « exécuter du JavaScript dans la page » (abonnement Claude, sans clé API). Claude ne clique pas dans l'interface.

1. Ouvrir StepSeq dans Chrome et autoriser l'extension sur le site (une fois).
2. Dans le panneau Claude de Chrome : « Pilote StepSeq : appelle StepSeq.aide(), puis ajoute une basse funk au refrain ».
   La page porte aussi une ligne invisible qui indique à Claude où trouver l'aide.

Outils (paramètres en un objet, réponse `{ ok, message, … }` ou `{ ok: false, erreur }`) :
lire : `aide`, `etat`, `piste`, `accords`, `sons` ; chanson : `titre`, `tempo`, `mesure`, `mesures`, `tonalite`, `ecrireAccords`,
`proposerAccords` (✦ PROPOSER) ; pistes : `ajouterPiste`, `ecrireNotes`, `ecrireBatterie`, `son`, `mix`, `renommerPiste`,
`supprimerPiste`, `effets` (chorus, delay, reverb, sidechain, envois), `automations` / `automation` (par pas dans une scène : formes toutes prêtes ou points), `automationsChanson` /
`automationChanson` (cutoff, résonance, enveloppe, decay, vélocité, filtre DJ, écho, reverb, volume par temps sur toute la chanson : une scène, un de ses passages ou des mesures de la
chanson ; forme, valeur ou points ; lecture fluide ou paliers) ; console : `console` (pan, EQ, compresseur, limiteur d'une piste),
`retours` (Plate, Hall, Écho, Cosmos), `master` (volume, EQ, filtre, compresseur, limiteur, effets du Master, mastering) ; scènes : `allerScene`, `ajouterScene`, `renommerScene`, `supprimerScene`, `structure` ; écoute : `jouer`,
`stop`, `annuler`, `retablir`. Chaque écriture est une étape **Ctrl+Z** et affiche « ✳ Claude : … » avec un bouton Annuler ;
`StepSeq.groupe("titre", () => { … })` en regroupe plusieurs. Le badge « ✳ Claude · N actions » apparaît dans la barre du haut.
`StepSeq.outils` décrit chaque outil (nom, description, paramètres, écriture ou lecture). Pas de panneau Claude
intégré à l'application : le pilotage passe par Claude in Chrome. Test : `node tests/e2e/claude-tools.js`.

Assistant **Nouvelle chanson** (pont `SS.band.claude` dans `js/band.js`) : `assistantStyles`, `assistantEtat`, `assistantSons`,
`assistantOuvrir` (reprend le brouillon s'il existe), `assistantEtape` (une étape, ou `instrument` : l'étape d'un musicien),
`assistantSonInstrument` (effets d'un instrument et origine de ses courbes, « modèle » ou « à moi » ; retoucher, revenir
au modèle, retirer une courbe), `assistantEcouter` / `assistantStop`, `assistantFermer`,
`assistantStyle` (style, inspiration), `assistantEmotion` (style et émotions → chanson déduite, `appliquer`), `assistantMusicien` (ajouter, son, type, nom, retirer), `assistantTempo`, `assistantTonalite`
(toutes les scènes transposées), `assistantScene` (mesures, nom, copie, suppression), `assistantStructure`, `assistantAccords` (une
mesure par élément, répétée sur la scène), `assistantMelodie` (une autre mélodie), effets : `assistantEffets` (transitions, musicien Effets par scène, percussions,
mouvements de son), `assistantTransition` (recette ou effet par effet), `assistantEffetsScene` (rôle du musicien Effets, boucles
du Percussionniste, ajout de ces musiciens), `assistantTransitionsAuto` (générer les transitions : intensité, liaisons), `assistantLiaison` (la liaison d'un passage), `assistantMouvements` (mouvements de son de l'étape Arrangement), et `assistantCreer`. L'assistant s'affiche et
avance comme sous les clics ; ses réglages restent un brouillon (enregistré tout seul, sans Ctrl+Z). `assistantCreer` écrit la
chanson dans la grille (une étape Ctrl+Z) ; si une fenêtre de choix s'ouvre (grille déjà remplie), c'est l'utilisateur qui choisit.
Pendant que l'assistant est ouvert, les outils d'écriture de la grille sont refusés.

Import MIDI : `await StepSeq.importerMidi({ url | base64 | octets, nom, decoupage, batterie, quantize })` suit le chemin du menu
▸ Importer MIDI… (`js/midipanel.js`, mêmes options : découpage fidèle / équilibré / compact, batterie GM ou machine, Quantize).
La chanson importée remplace celle en cours, qui reste dans « Mes chansons ». `apercu: true` rend le bilan sans importer ;
`fenetre: true` ouvre la fenêtre d'import réglée ainsi, et l'utilisateur confirme. Un fichier de l'ordinateur se choisit à la main.

**Chanson guidée par Claude** : « Crée une chanson avec moi » dans le panneau Claude de Chrome. `StepSeq.methode()` (annoncée par
`aide()`) donne la méthode : trois questions, puis 8 étapes (cadre, plan, accords, groupe, mélodie, arrangement, créer et mixer),
chacune suivie d'un point d'écoute où Claude attend l'avis. Outils : `assistantMotifs` / `assistantJeu` (motif d'un musicien dans
une scène, ou silence), `assistantEcrireMelodie` (mélodie note par note ; renvoie les notes qui frottent avec les accords),
`assistantVersions` (photos A/B du brouillon : garder, essayer), `pointEcoute` (pastille « ✳ Claude : … ▶ Écouter » en bas à
droite : le clic de l'utilisateur lance l'écoute) et `await StepSeq.bilan()` (`js/bilan.js` : rendu hors temps réel comme l'export
audio ; LUFS et crête du Master, équilibre grave / médium / aigu, volume de chaque passage et de chaque musicien seul, basse qui couvre
la grosse caisse, conseils). Tests : `node --test tests/bilan.test.js`, `node tests/e2e/claude-tools.js`.

## Skills de composition (Claude Code)

Le dossier `.claude/skills/` contient les skills qui guident la composition, et dont les règles sont reprises
par l'assistant **Nouvelle chanson** et la piste Accords :

| Skill | Contenu | Dans StepSeq |
|-------|---------|--------------|
| `composition-harmonie-synthetiseur` | Gammes, accords, degrés, progressions, voicings, basse / arpège / mélodie, parcours en 8 modules | Tonalité, palette d'accords, progressions, génération de couches, vérificateur |
| `arranger-orchestrer-finaliser` | Arrangement, orchestration, mixage, mastering | Méthode « une couche à la fois », démos mixées et masterisées |
| `musicemotion` | Composer à partir d'une émotion : matrice émotion → procédés, trois pistes contrastées, essais A/B | Section Émotion : 15 intentions, propositions, essais A/B, modes |
| `composer-melodies-accords-texte` | Mélodie sur une grille d'accords et des paroles ou une métrique : prosodie, rythme, notes cibles, contrôles, export MIDI | Étape Mélodie de l'assistant : scansion, proposition, tableau des notes, contrôles, écriture sur une piste |

## Mode Diagnostic : décrochages audio (`js/audiowatch.js`, fenêtre Système)

Quand le moteur audio décroche (processeur saturé, notes en retard à répétition), le mode Diagnostic, actif par
défaut, n'éteint pas tout d'un coup : il allège **l'élément le plus lourd encore actif, une marche à la fois**, et le
signale (notification avec « Rétablir », incident dans la fenêtre Système) :

- synthés Juno (les plus lourds, surtout sur téléphone) : **mode éco** — voix sans suréchantillonnage et 4 voix
  au plus par synthé, environ deux fois moins de calcul ; même niveau, aigus à peine plus doux (1 à 2 dB) ;
- reverb d'une piste : raccourcie de moitié (jusqu'à 0,8 s), puis **coupée** si les décrochages continuent ;
- Reverb Cosmos partagée : shimmer coupé, puis bus coupé ; Hall / Plate : raccourcies (jusqu'à 1 s), puis coupées ;
- delay, chorus, écho partagé : coupés.

Un élément coupé est réellement débranché (plus aucun calcul). Après chaque marche, la surveillance attend 4 s
(calcul de la nouvelle réverbération), puis vérifie pendant 4 s de plus si la surcharge a cessé : l'étape est
notée « efficace » ou « insuffisante ». Après 8 marches, ou s'il ne reste rien d'ajustable (filtres lourds), le
mode allégé complet prend le relais (il met aussi les Juno en mode éco). 8 s après, s'il n'a pas fait cesser les
décrochages : avec des Juno encore actifs, incident « Synthés Juno trop lourds » (couper une piste Synthé) ; sans
eux, les effets sont rétablis et l'incident « Coupures venant de l'appareil » oriente vers le système (Bluetooth,
économie d'énergie). Les à-coups de la première 1,5 s de lecture (démarrage de la sortie sur Android) ne
déclenchent aucun allègement. La surveillance suit la chanson qui joue réellement, y compris l'écoute de
l'assistant « Nouvelle chanson ». Les réglages de la chanson ne sont jamais modifiés : les
allègements tiennent jusqu'à « Rétablir » ou au rechargement de la page (`SS.audio.setRelief` / `clearRelief`).

**Échantillonnage de lecture** : Options ▸ Son ▸ Échantillonnage de lecture (Auto | 22 | 24 | 32 | 44,1 | 48 kHz,
`ss.playRate`, `SS.audio.rate()` / `setRate`). Auto = la fréquence de la carte son sur ordinateur, 24 kHz sur
téléphone ou tablette (moitié moins de calcul, aigus jusqu'à 12 kHz). Il s'applique au rechargement de la page
(« Recharger maintenant ») ; l'export audio garde sa propre fréquence. Claude : `echantillonnage({ regler })`.

**Journal de débogage** : fenêtre Système › Mode Diagnostic › « Copier le journal de débogage » (ou « Enregistrer
(.txt) »). Le texte, entre `### STEPSEQ-DEBUG v1 ###` et `### FIN STEPSEQ-DEBUG ###`, contient le navigateur, la
latence, les mesures disponibles, chaque piste avec ses effets, les retours et le Master, le poids estimé, les
allègements et leur bilan, les incidents, puis un journal horodaté (`LECTURE`, `MESURE` toutes les 2 s, `INCIDENT`,
`ACTION`, `ATTENTE`, `BILAN`, `ALLÉGÉ`, `RÉPARE`, `PROJET`, `ASSIST`).

**Origine des projets** : chaque chanson est décrite par titre, identifiant, tempo, pistes (dont Juno et batterie),
scènes, blocs, mode de lecture, brouillon d'assistant éventuel (création ou reprise, style, inspiration, étape,
dates) et **origine** : démarrage (sauvegarde locale ou démo), nouvelle chanson vide, fichier ouvert, import MIDI,
Mes chansons (ouverte ou version restaurée), Annuler / Rétablir, « Créer la chanson » de l'assistant (style,
inspiration, graine de mélodie), ou **écoute de l'assistant** (projet temporaire : scène en boucle, chanson à partir
d'un bloc ou jonction, étape, chanson de l'éditeur). Une ligne `PROJET` est écrite à chaque changement, et une ligne
`PROJET joué` dès qu'une autre chanson se met à jouer ; la section « Origine des projets » décrit la chanson jouée et
celle de l'éditeur quand elles diffèrent (`SS.audioWatch.setOrigin`, `projectSummary`). Le coller dans une conversation avec Claude permet de retrouver
l'élément et le code en cause.

## Aides de l'interface

Règle commune à toute l'application (`js/help.js`) : pas de ligne de texte d'aide sous un réglage, mais un
petit **« ? »** à droite du libellé de la ligne. Au survol (ou au clavier), l'aide s'affiche en info-bulle ;
au toucher, un appui l'ouvre. Une aide longue (plus de 160 caractères) montre son début en info-bulle et
s'ouvre en entier dans une fenêtre avec une croix quand on clique sur le « ? ». Échap ferme l'info-bulle
sans fermer la fenêtre en dessous.

- En JavaScript : `SS.helpTip(texte, libellé)` crée le « ? ».
- Texte d'aide écrit dans la page (`.fx-help`, `.mod-help` ou attribut `data-helpify`) : il est déplacé
  automatiquement dans un « ? » à droite du titre ou du libellé qui le précède (`data-help-for="id"` pour en
  viser un autre), y compris dans l'interface créée plus tard.
- Les messages d'état (« Aucune chanson », compteurs, diagnostics) restent visibles : ce ne sont pas des aides.

**Guide d'utilisation** (`guide.html`, bouton **?** de la barre du haut) : une page à part, rangée dans l'ordre où l'on
crée une chanson (Créer, Retoucher, Son et mix, Fichiers, Ailleurs), avec un sommaire et un champ de recherche qui ne garde
que les parties contenant les mots tapés. Le mettre à jour dans la même PR qu'une fonction visible, avec le vocabulaire de l'interface.

## Point de comparaison : Cubase Pro 16

[`docs/comparaison-cubase.md`](docs/comparaison-cubase.md) situe StepSeq par rapport à un DAW complet, d'après la
[description fonctionnelle de Cubase Pro 16](docs/reference/cubase-16-description-fonctionnelle.md) : pour chacun
des 18 domaines (harmonie, édition MIDI, arpèges, mixage, automation, export…), ce que StepSeq couvre, ce qui manque
et les évolutions prioritaires qui en découlent (export audio, Web MIDI vers un synthé matériel, Strum…).

## Documents de référence : composition, émotions

Les accords par mode et par émotion (`js/emotions.js`) s'appuient sur trois documents de `docs/reference/` :

- [`musicemotion-guide.md`](docs/reference/musicemotion-guide.md) : manuel MusicEmotion (composition, harmonie et
  émotions). Le répertoire d'intentions (chap. 8) donne les 15 émotions, leur grille et leur « appui à essayer » ; le
  chapitre 4 donne, pour chaque mode, la couleur à faire entendre et une boucle d'essai.
- [`piano-diary-accords-emotions.md`](docs/reference/piano-diary-accords-emotions.md) : relevé de 42 Shorts Piano
  Diary (accords, durées en mesures, tempo de travail, émotion annoncée ou interprétée, réserves), repris tel quel
  dans la bibliothèque de grilles.
- [`formation-composition/`](docs/reference/formation-composition/00_LIRE_EN_PREMIER.md) : formation à la composition
  en 29 chapitres (mélodie, motifs, modes, émotions, bibliothèque de procédés, validation). Les progressions H03 et
  H05–H08 du chapitre 23 sont proposées dans la grille ; la méthode mélodique (chap. 05) servira au compositeur de
  mélodie. Les autres procédés du chapitre 23 :
  - **basse B03** (ligne conjointe : la note de l'accord la plus proche, une attaque par mesure, note de passage avant
    un saut) : style de basse « Ligne conjointe (B03) » de l'assistant (`js/bandsong.js`, `recipeBass`). B01, B02 et B04
    ont leurs équivalents parmi les styles existants (Croches, Marche / Fondamentale-quinte, Tenue + pédale tonique) ;
  - **accompagnements** : A01 et A04 correspondent à la nappe Tenue, A02 aux Blocs ; l'arpège huit pas A03 (pool de
    quatre notes redéfini à chaque accord, ordre 1–2–3–4–3–2–3–2) est un motif d'Arp One (`SS.Arp.PRESETS`) ;
  - **transitions T01–T06**, dans l'étape « Effets et transitions » de l'assistant, groupe **Procédés d'écriture** de
    chaque jonction (éteints par défaut : la chanson reste celle du plan) : retrait de la batterie sur 1 ou 2 mesures, le
    charleston fermé garde le compte (T01) ; fragmentation de la mélodie des 2 dernières mesures, 1 mesure du motif puis
    ½ mesure deux fois (T02) ; pédale de dominante ou de tonique à la basse sur 2 ou 4 mesures (T03) ; élargissement des
    accords et arpèges à l'octave, en haut puis en bas, sans dépasser Sol6 ni descendre sous Mi2 (T04) ; suspension :
    la tierce du premier accord de la scène suivante retardée par la quarte pendant 1 ou 2 temps (T05) ; la **Coupure
    avant** est le silence T06 (1 temps, 2 temps ou 1 mesure ; reverb et écho continuent de sonner).

## Structure du code

Application statique, sans compilation ni modules : chaque fichier `js/*.js` ajoute son objet à l'espace global
`window.SS` et `index.html` les charge dans l'ordre (un fichier doit venir après ceux qu'il utilise au chargement ;
`js/melody.js` avant `js/bandsong.js`). Les fonctions pures sont testées sous Node (`tests/*.test.js`), les fenêtres
avec Playwright (`tests/e2e/*.js`). Le moteur audio est aussi chargé seul par `render.html` pour le rendu hors temps
réel (export, figer, bilan).

La carte complète (rôle de chaque fichier de `js/`, modèle de données du projet, grands parcours, glossaire écran ↔
code, pièges connus) est dans [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) ; les règles de travail dans
[`AGENTS.md`](AGENTS.md). Les autres documents : `docs/design-assistant.md`, `docs/comparaison-cubase.md`,
`docs/reference/` (composition, émotions, motifs de clavier et de cuivres). Les scripts de `tools/` régénèrent les
tables de sons et de niveaux, calibrent l'Auto Mix et le bilan, et mettent à jour les `?v=` des pages.

## Licences

- `js/juno-dsp.js` et la table des patches d'usine de `js/juno.js` sont dérivés de
  l'[Ultramaster KR-106](https://github.com/kayrockscreenprinting/ultramaster_kr106)
  (Karl LaRocca, David Mansfield et contributeurs), sous licence **GNU GPL v3**
  (texte : [`licenses/GPL-3.0.txt`](licenses/GPL-3.0.txt)). Distribuer StepSeq avec ces fichiers
  implique de le distribuer sous GPL v3.
- L'encodeur MP3 `vendor/lamejs/` ([LAME](https://lame.sourceforge.io/), porté en JavaScript par
  [lamejs](https://github.com/zhuker/lamejs), paquet `@breezystack/lamejs`) est sous licence GNU LGPL v3
  (texte : [`licenses/LGPL-3.0.txt`](licenses/LGPL-3.0.txt)), copié sans changement.
- La police de l'afficheur à LED, `fonts/Segment14.otf` (Paul Flo Williams), est sous licence SIL OFL 1.1
  ([`licenses/OFL-Segment14.txt`](licenses/OFL-Segment14.txt)).
