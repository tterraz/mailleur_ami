# Édition (T4b)

Code : `src/edit/` (sans affichage), commandes et palette `src/web/editor.ts`, `src/web/tools_view.ts`. Tests :
`tests/edit.test.ts`, scénario `tests/ui/edition.ui.ts`.

## Règles

1. **Une modification touche toutes les répétitions** (décision du 2026-12-22). Les mailles liées sont en jaune ;
   « Détacher » écrit à part le passage choisi (`*A* 3 fois` → A, `*A* 2 fois`), sans changer le tricot : la suite ne
   touche plus que lui. Exception (décision du 2026-12-24) : **coller** ne change que la place choisie, détachée d'office.
2. **Le rang modifié prend toujours les mêmes mailles au rang d'en dessous.** Deux mailles choisies → un k2tog ; un
   k2tog → deux mailles endroit ; un nombre qui ne tombe pas juste est refusé avec un message. Un point qui ne prend
   rien (jeté, augmentation) est **inséré avant** la sélection, qui reste en place : choisir deux mailles, « jeté »,
   « 2 m. ens. » donne `1 jeté, 2 m. ens. à l'end.`
3. Les rangs **suivants** peuvent ne plus tomber juste (le jeté sans sa diminution) : c'est permis et signalé, le
   diagramme s'arrête avant le rang en cause jusqu'à ce que ce soit réparé.
4. La palette montre les points **vus de l'endroit** : posés sur un rang envers, ils sont écrits par leur équivalent.
5. Côtés et comptes annoncés sont recalculés, sauf ceux qui étaient déjà faux dans le patron lu.

## Commandes

| Commande | Effet |
|---|---|
| palette | remplace les mailles choisies, ou insère un jeté ou une augmentation |
| fils, « + fil » | tricote les mailles choisies avec ce fil ; le premier fil ajouté nomme aussi le fil principal (A) |
| crayon à côté d'un fil | teinte de ce fil, partout où il sert ; patron à un seul fil sans nom : « fil », qui le nomme A |
| Supprimer (Suppr) | rangs entiers ; jetés et augmentations ; colonnes depuis le premier rang (le montage suit) |
| Doubler | rangs entiers (ou une fois de plus s'ils sont déjà répétés) ; colonnes depuis le premier rang |
| Répéter les rangs × n | rangs entiers voisins tricotés n fois |
| Répéter sur le rang | le motif choisi devient `*…* jusqu'à la fin` sur toute la largeur, lisières gardées ; sur plusieurs rangs à la fois |
| Copier, Coller (Ctrl+C, Ctrl+V) | bloc gardé tel qu'on le voit ; collé, son coin bas droit sur la maille choisie, sans toucher aux répétitions de cette place ; d'un patron à l'autre aussi : un fil du bloc qui manque est ajouté avec sa teinte, un nom déjà pris garde la sienne |
| Motif jacquard… | dessiner un motif, ou le tirer d'une image, et le poser sur une pièce : `doc/MOTIFS.md` |
| En faire un motif | reprendre les couleurs des mailles choisies comme motif, pour les poser ailleurs : `doc/MOTIFS.md` |
| Fiche… | titre, notes, nom des pièces, mailles montées ; pièce ajoutée (un rectangle) ou retirée, sauf si une autre part de ses mailles |
| Détacher | voir la règle 1 |
| Annuler, Refaire (Ctrl+Z, Ctrl+Y) | 300 étapes ; ouvrir un autre patron ou changer de taille s'annule aussi |
| Nouveau… | rectangle, ou patron de base rangé par familles, d'après un échantillon et une taille (`doc/BASES.md`) ; au choix : point, côtes, manches, col, rayures à deux fils |

La fenêtre « Nouveau… » ne montre que les réglages qui servent à l'ouvrage choisi. Changer les manches ou le col ne
touche que les mesures concernées : les autres corrections restent. L'aperçu des pièces et la longueur de fil estimée
(par fil, pour la paire s'il en faut deux ; pas pour un rectangle) suivent chaque réglage ; un refus dit pourquoi et les
cache. Code : `src/web/create_dialog.ts`, `src/web/preview.ts`, `src/app/yardage.ts`.

Clic sur un **numéro de colonne** : colonne entière (Maj : jusqu'à une autre). Le patron modifié est gardé dans
« Mes ouvrages » (`doc/APPLICATION.md`) ; l'exporter en JSON pour le conserver dans un fichier.

## Comment c'est fait

- `slots.ts` : une maille tricotée désigne la n-ième maille d'un point du patron. Dans un « jusqu'à », elle se compte
  depuis le bord le plus proche (`m. end. jusqu'aux 2 dernières m., 1 m. env., 1 m. end.`), ou tout le point est visé
  si un passage entier est choisi.
- `stitches.ts` : la liste touchée est ouverte en mailles une à une, transformée, puis refermée (voisines identiques
  regroupées) ; `rows.ts` : rangs ; `detach.ts` : réécrit les répétitions touchées
  en une passe, d'après le tricot déjà calculé ;
  `clipboard.ts` : blocs ; `sheet.ts` : fiche (`src/app/sheet.ts` : l'avancement suit ses pièces ; `tests/sheet.test.ts`, `tests/ui/fiche.ui.ts`) ; `apply.ts` : comptes, report de la sélection, refus.
- Une modification rend un **nouveau** patron qui partage tout ce qui n'a pas changé ; l'historique garde les patrons.

## Vérifié (2026-12-22)

146 tests en tout (`npm test`), dont environ 150 tirages par patron juste : patron toujours valide, relu à l'identique en français
et en anglais, mêmes mailles prises par le rang modifié, tricot inchangé par « Détacher ». Deux scénarios Firefox
(`npm run test:ui`, 25 étapes). Scarlet Cardigan en 5XL : 0,2 s par modification.

## Limites

- Colonnes : un rang qui a une diminution ou une augmentation dans la colonne fait refuser l'opération.
- Départ sur une autre pièce et assemblages : dans le fichier seulement ; doubler ou supprimer une colonne depuis le
  premier rang est refusé sur une telle pièce.
- « Répéter sur le rang » est refusé sur un rang à marqueurs.
- Fiche : changer le montage ne change pas les rangs ; ceux qui ne tombent plus juste sont signalés. L'ordre des pièces et leur montage à plat ou en
  rond ne se changent pas. Annuler le retrait d'une pièce ne rend pas son avancement.
- Rien ne recrée une répétition après « Détacher », sauf « Répéter sur le rang » et annuler.
- Édition au doigt (toucher, ou « Sélectionner » et glisser) : non essayée sur un vrai appareil.
