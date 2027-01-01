# Format d'une chanson (`.stepseq.json`)

Ce que StepSeq enregistre : dans « Mes chansons » (IndexedDB, `js/store.js`), dans un fichier `.stepseq.json`
(`SS.files`), dans un `.stepseq.zip` avec ses sons (`js/songsounds.js`) ou sur Google Drive (`js/gdrive.js`). C'est
toujours le même JSON :

- **écrit** par `SS.serialize(p)` (`js/project.js`), qui range d'abord la scène en cours dans sa scène
  (`SS.commitScene`) ;
- **relu** par `SS.normalizeProject(data)`, la seule porte d'entrée : il migre les anciens fichiers, borne les
  valeurs, nettoie les champs connus. Toute chanson qui entre (fichier, Mes chansons, Drive, import, rendu) y passe.

Le schéma complet, champ par champ, est [`docs/stepseq.schema.json`](stepseq.schema.json) (JSON Schema 2020-12).
`tests/format.test.js` vérifie que les chansons que StepSeq produit (démos, modèles de l'Assistant, chanson neuve,
chanson du téléphone) le respectent, que **chaque champ qu'elles contiennent y est déclaré**, et que relire une
chanson enregistrée la rend à l'identique.

## Vue d'ensemble

```jsonc
{
  "format": "stepseq", "version": 3, "id": "k3v9x2ab",
  "title": "Train de nuit", "tempo": 112, "timeSig": [4, 4], "bars": 8,
  "groove": { "res": 16, "swing": 0.58, "human": 0.2 },
  "tracks": [ /* pistes : réglages + contenu de la scène en cours */ ],
  "scenes": [ { "id": "a1", "name": "Couplet", "bars": 8, "data": { "idPiste": { "events": [] } }, "key": { "tonic": "A", "mode": "minor" } } ],
  "current": "a1",
  "song": [ { "scene": "a1", "repeat": 2 } ],
  "playMode": "song", "songLoop": false,
  "master": { "volume": 1, "mix": {}, "mastering": {}, "effects": {} },
  "returns": { "plate": {}, "hall": {}, "echo": {}, "space": {} }
}
```

## Champs du projet

| Champ | Rôle |
|-------|------|
| `format`, `version` | Toujours `"stepseq"` ; version 3. Version 2 : octave des sons VCSL (`SS.migrateOctaves`) ; 3 : bruit mêlé au VCO (`SS.migrateNoise`). |
| `id` | Identifiant de la chanson dans « Mes chansons » (4 à 24 lettres ou chiffres). |
| `title` | Nom de la chanson. |
| `tempo` | BPM de la chanson (20 à 300) ; une scène peut avoir le sien. |
| `timeSig` | Mesure `[temps, unité]` : `[4,4]`, `[3,4]`, `[6,8]`, `[12,8]`. Un pas = une double-croche. |
| `bars` | Mesures de la scène en cours (1 à 64). |
| `groove` | Swing (`res` 0, 8 ou 16 ; `swing` 0,5 à 0,75), ancienne humanisation au hasard (`human` 0 à 1) et jeu des musiciens choisi (`feel` : `machine`, `studio`, `live`, `pose`, `presse` ou `perso`). |
| `tracks` | Les pistes (voir plus bas). |
| `scenes` | Les scènes ; au moins une. |
| `current` | Id de la scène en cours d'édition. |
| `song` | L'arrangement : blocs `{ scene, repeat, bauto? }` joués dans l'ordre ; `bauto` = automation par temps (`js/beatauto.js`). |
| `playMode` | `loop` (la scène en boucle) ou `song` (l'arrangement). |
| `songLoop` | Reboucler la chanson à la fin. |
| `gm` | Mode General MIDI (seuls les sons GM sont proposés). |
| `master` | Tranche Master : `volume`, `mix`, `mastering` (`SS.cleanMastering`), `effects` (`SS.cleanMasterEffects`). |
| `returns` | Bus partagés : `plate`, `hall`, `echo`, `space` (`SS.cleanReturns`). |
| `bassMotifs` | Motifs de basse écrits par l'utilisateur, qui voyagent avec la chanson (`js/mybass.js`). |
| `wizard` | Brouillon de l'Assistant `{ v, savedAt, createdAt?, state }` (`js/wizdraft.js`). Annuler ne le suit pas. |
| `phone` | Recette du téléphone (voir plus bas). |
| `phoneTodo` | Chanson du téléphone pas terminée : l'étape atteinte (`tempo`, `musiciens`, `scenes`, `parties`, `mix`). L'ordinateur ne la garde pas. |

`SS.normalizeProject` ne garde que ces champs au niveau du projet : un champ inconnu disparaît à la relecture.

## Pistes (`tracks[]`)

Les réglages d'une piste valent pour toutes les scènes ; seul son contenu (`steps` ou `events`) change d'une scène
à l'autre. **Dans `tracks`, le contenu est celui de la scène en cours** ; les autres scènes ont le leur dans
`scenes[i].data[idPiste]`.

- Communs : `id`, `type` (`drum` ou `instrument`), `name`, `color`, `volume`, `mute`, `solo`, `length` (boucle propre,
  en pas), `nudge` (placement en ms), `feel` (jeu du musicien : `{ s, n }` souplesse et nuances de 0 à 100, js/humanize.js), `mix` (tranche de console), `fx` (effets), `auto` / `autoLen` (automation par pas
  de la scène), `bautoStep`, `band` (marque de l'Assistant, `js/gridsync.js`), `freeze` (piste figée).
- **Batterie** (`drum`) : `source` (bibliothèque), `sound`, `machine`, `bank`, `variant`, `tune` (hauteur du son, en demi-tons), `steps` (vélocité par pas,
  0 = éteint), `rat`, `cond`, `shf` (ratchet, condition, micro-décalage par pas), `sampleName`.
- **Instrument** : `family`, `instrument`, `sfv`, `events` (notes), `octave`, `chord`, `arp` + `arpOn` (Arp One),
  `follow` (joue la piste Accords), `sd` (sound design du synthé intégré). Selon `family` :
  `analog` → `junoPatch`, `juno` ; `sampler` → `sampler` (jamais les octets du son : ils sont dans « Mes sons ») ;
  `ambient` → `ambient` (piste générative).

Une **note** (`events[]`) : `{ step, len, notes: [midi…], vel, shift?, rat?, cond?, acc?, accAmt?, art?, chord?, lyric? }`
(`lyric` : la syllabe chantée sur la note, posée par l'étape Paroles de l'assistant ou l'atelier Mélodie).

Contrairement au projet, une piste garde ses champs inconnus : `SS.normalizeProject` nettoie ceux qu'il connaît et
recopie le reste.

## Scènes (`scenes[]`)

`{ id, name, bars, data, key?, sec?, emotion?, mute?, energy?, tension?, tempo?, film?, grid?, looper?, wheel?, lyrics? }` : tonalité ou mode
(`key`), section de l'Assistant (`sec`), émotion, pistes muettes dans la scène, énergie et tension (1 à 5), tempo
propre, passage de film, piste Accords (`grid`), couches du Looper (`looper` : `{ layers: [{ name, src, tracks, fx? }], set?, named? }`, `fx` = phaser et flanger gardés sur la couche, `{ phaser?: { x, y }, flanger?: { x, y } }` (doigt de 0 à 1, recopié dans `track.fx`), `set` = groupe des boucles A, B, C, D qu'on enchaîne (nom de la 1re boucle), `named` = boucle renommée,
`src` = `drums`, `bass`, `keys`, `pad`, `guitar` (accords de la tonalité) ou `mic` (prise au micro : une piste Échantillonneur), `tracks` = ids des pistes de la couche ; `js/looper.js`), roues de la Rhythm Wheel (`wheel` : `{ same, turn?, wheels: [{ n, on, mute?, hands: [{ ins, off, vol, track }] }] }`, une piste par aiguille ; `js/rhythmwheel.js`), paroles (`lyrics` : `{ lines, sung?, track?, wiz? }`, un vers par phrase de la mélodie, `wiz` = écrites par l'Assistant et pas retouchées depuis, `track` = la piste qui les chante, dont les notes portent les syllabes `lyric`). Les anciens fichiers avec `key` ou `emotion` au niveau du projet
sont convertis scène par scène.

## Recette du téléphone (`phone`)

La page téléphone écrit une recette courte (`js/phonesong.js` : `v`, `style`, `meter`, `tempo`, `tonic`, `mode`,
`mus`, `scenes`, `parts`, `edits`…) et la chanson complète qu'elle donne, avec son empreinte (`phoneSig`).
`SS.normalizeProject` garde les deux, ensemble ou pas du tout : quand la chanson revient de l'ordinateur, le téléphone
voit ce qui y a changé et le garde tel quel (`js/phonepc.js`). Il relit la chanson **avant** `SS.normalizeProject`, qui
enlève trois champs à lui : `phoneHere` (il l'a enregistrée le dernier), `phoneTodo` (étape atteinte) et `phoneSrc` (la
chanson de l'ordinateur d'où vient la recette ; `phone.pc.src` est sa clé). Une piste reprise de l'ordinateur porte
`tel`, son musicien sur le téléphone.
Une reprise d'un MP3 y ajoute `cover` (`js/phonereprise.js`) : le MP3 dans Mes sons, le passage repris par chaque
scène et les accords encore douteux.

## Ajouter un champ

1. Le nettoyer dans `SS.normalizeProject` (ou la fonction `clean…` du module) : type, bornes, absent si vide.
2. Si l'ancien format doit changer, une migration `SS.migrate…` et `SS.FORMAT_VERSION` + 1. Une application plus ancienne prévient
   alors en ouvrant le fichier (`p.newer`), ne le réécrit pas et garde l'original dans les versions de la chanson.
3. Le déclarer dans `docs/stepseq.schema.json` et dans ce fichier : `tests/format.test.js` échoue sinon.
4. Si Claude doit le voir ou le régler : `StepSeq.etat()` et l'outil qui le pilote (`js/claude-tools.js`).
5. Si c'est un champ important du projet, d'une piste ou d'une scène : l'ajouter aussi à `types/stepseq.d.ts` (types vérifiés par `tsc`).
