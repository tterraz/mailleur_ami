# Diagramme (T3)

Code : `src/chart/` (`layout.ts` mise en page, `symbols.ts` figures, `svg.ts` dessin) ; outil en ligne de
commande `src/cli/diagramme.ts`.

## Lecture

- Grille **vue de l'endroit**, premier rang en bas. À plat, rangs endroit lus de droite à gauche (numéro à
  droite), rangs envers de gauche à droite (numéro à gauche) ; en rond, tous les numéros à droite,
  sauf ceux des tours d'intarsia tricotés au retour (`startsRight`).
- **Marqueurs** : trait vert entre deux colonnes, continu d'un rang à l'autre (`ChartRow.marks`). Quand une augmentation laisse des
  colonnes vides autour du marqueur, il garde la place du rang voisin.
- **Numéros toujours visibles** dans l'application : ils restent au bord du cadre quand le diagramme défile (`src/web/rulers.ts`).
- Sur un rang envers, chaque point est dessiné par son équivalent sur l'endroit (`wsEquivalent` : envers sur
  l'envers = endroit sur l'endroit, p2tog = k2tog…) ; la légende dit les deux (« maille endroit sur l'endroit,
  maille envers sur l'envers »).
- Un jeté rabattu (`yobo`) est un petit rond sur le trait qui suit sa maille rabattue, sans case à lui (une colonne vide sur toute la
  hauteur sinon) ; il se choisit dans le texte ou la légende, et ne se copie pas avec les cases.
- Une case par boucle produite (une par maille rabattue) ; une torsade a/b couvre a + b cases d'une seule figure.
- Cases grises « pas de maille » : colonnes où des mailles ont disparu (diminutions) ou ne sont pas encore nées
  (augmentations) ; cases crème « en attente » : boucles laissées par un rang raccourci.
- Fond de case = couleur du fil de la maille (jacquard, mosaïque : une maille glissée garde le fil du rang
  d'en dessous).
- Cadres rouges de répétition : premier passage de la répétition de points du rang, sur toute la suite de rangs
  dont le motif a la même largeur et retombe sur les mêmes colonnes (les rangs envers commencés de l'autre côté
  y entrent ; les rangs unis ou sans motif pris entre deux rangs à motif aussi). Trois cadres ou plus d'un ou deux rangs qui se
  suivent ne sont pas dessinés : un motif qui change de place à chaque rang (châle) en aurait un partout.
- Symboles d'après le Craft Yarn Council : endroit vide, envers point, jeté rond, k2tog `/`, ssk `\`, k3tog et
  sk2p doubles barres, s2kp flèche, maille glissée V (fil devant : V barré), rabattage ovale plein, torsades en
  bandes croisées (mailles du dessous à l'envers : point), maille torse boucle croisée, maille double arceau (point dedans à l'envers), augmentations
  intercalaires M penché, kfb Y.

## Colonnes

Les cases d'un rang se placent, dans l'ordre de l'aiguille, sur les colonnes de la partie travaillée, au plus
près de la colonne de leur boucle parente (programmation dynamique, `align`) :

- rang qui garde son nombre de mailles : ses colonnes sont toutes remplies, sans trou (point plumes et éventail :
  18 cases par motif comme dans les livres ; dentelle « yo, k2tog » en colonnes droites) ;
- rang qui en perd : colonnes « pas de maille » là où les mailles disparaissent (calotte d'un bonnet, tournant
  de talon) ;
- rang qui en gagne : il reprend les colonnes mortes de sa partie, puis insère des colonnes là où naissent les
  nouvelles mailles (coût d'une insertion : 2 colonnes de décalage d'une maille).

Rang raccourci : les boucles laissées gardent leur colonne. Le diagramme s'arrête avant un rang où le calcul des
comptes a échoué.

Choix de style connu : une augmentation près d'un bord (châle « k1, kfb, k to end ») insère sa colonne à
l'intérieur, au plus près de la maille ; les livres mettent souvent les cases grises au bord. À reprendre en T4
(édition) si gênant.

## Outil

```sh
node src/cli/diagramme.ts patron.json [--lang fr|en] [--size M] [--cell 20] [--out dossier]
node src/cli/diagramme.ts patron.txt --lang fr --size M --out diagrammes   # patron écrit, une taille
```

Un SVG par pièce. PNG et PDF : dans l'application (`doc/APPLICATION.md`), ou `inkscape x.svg
--export-type=png` (ou `pdf`).

## Vérifié (`tests/chart.test.ts`, 2026-12-20)

Côtes 2/2 (côtes alignées sur les rangs envers, cadre de 4 mailles sur 10 rangs), point de riz (damier), plumes
et éventail (36 cases, aucune case vide, cadre de 18 mailles), dentelle « yo, k2tog », diminution et
augmentation (cases grises au-dessus et au-dessous), torsade 2/2 sur 4 cases, rangs raccourcis à l'allemande,
rabattage, jacquard et mosaïque (fils), arrêt avant un rang en erreur, SVG (numéros, légende FR et EN). Regardés
à l'œil : bonnet (calotte), tournant de talon, talon des chaussettes Galt, dos du Scarlet Cardigan en taille M
(42 mailles glissées, escalier des rangs raccourcis, ligne de mailles élevées).

## Motif seul

Bouton « Motif seul » du diagramme (`src/chart/motif.ts`) : une répétition au lieu de la pièce entière. C'est un diagramme réduit (`cropChart`), aux mêmes mailles :
sélection, modifications, « Dos », exports (`_motif` dans le nom, légende du motif seul) et impression suivent. Les rangs gardent leur numéro dans la pièce ; les
colonnes se comptent depuis le bord droit du motif. Changer de pièce, ajouter ou retirer des rangs ou des colonnes, et le suivi rendent la pièce entière.

Ce qui est montré (`motifPart`), dans l'ordre :

1. les mailles choisies, si elles forment un rectangle de deux colonnes et deux rangs au moins ;
2. le motif du rang de la maille choisie, sinon le plus grand de la pièce. **Couleurs** : rangs à plusieurs fils (au plus 4 rangs unis entre deux) ; largeur
   d'après les mailles hors du fond, pareilles à 95 % d'une répétition à l'autre ; coupé là où le moins de couleurs se touchent ; un motif posé une fois est
   montré entier. **Point**, s'il n'y a pas de couleurs : largeur des cadres de répétition, hauteur cherchée dans les mailles.

Le bouton n'apparaît pas sans motif (jersey, rayures), ni si plus d'un quart des cases seraient vides : diminutions ou augmentations. Limites : jacquard d'un
empiècement ou d'une manche qui change de largeur, points d'un patron sans répétition écrite (torsade isolée) ; choisir alors un rectangle.
