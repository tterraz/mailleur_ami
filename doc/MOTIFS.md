# Motifs de jacquard

Fenêtre des motifs : bouton « Jacquard… » de l'en-tête (sous ☰ sur téléphone), ou rubrique « Jacquard » des outils. Écran étroit :
trois volets, Motifs, Dessin, Poser ; un doigt dessine, deux déplacent et agrandissent la grille. Code : `src/motif/` (sans affichage), `src/edit/paint.ts`,
`src/web/motif_*.ts`. Tests : `tests/motif.test.ts`, scénario `tests/ui/motif.ui.ts`.

## Le motif

- Une grille de 200 × 200 mailles au plus et de 2 à 8 couleurs, vue de l'endroit, aux proportions de l'échantillon du
  patron (22 m. et 30 rangs s'il n'en dit rien). Les rangs se comptent du bas, les mailles de la droite.
- La première couleur est le **fond** : tricotée avec le fil de la pièce, elle n'en ajoute pas.
- Crayon (bouton droit : effacer), remplissage, symétries pendant le dessin, retourner, décaler, 200 annulations.
- **Fils flottants** : le fil qui passe derrière plus de 5 mailles (réglable) est souligné en rouge ; pour un motif
  répété, d'un motif au suivant aussi. Plus de deux couleurs dans un rang est signalé.

## Motifs gardés

Tout motif dessiné est gardé dans le navigateur, sans bouton à presser, et sert à tous les patrons. « Exporter » les écrit
tous dans `mailleur_motifs.json` ; « Importer… », ou ouvrir ce fichier comme un patron, les ajoute sans doublon. Un motif
supprimé se rétablit tant que la page reste ouverte.

L'étagère commence avec onze motifs de départ (`src/motif/starters.ts`), dessinés pour l'outil ; « Exemples » ajoute ceux qui
manquent.

## D'après une image

L'image est lue dans la page, rien n'est envoyé. Largeur et nombre de couleurs se règlent après coup ; changer un réglage
refait le motif et efface les retouches (Ctrl+Z les rend). Chaque maille est regardée en 36 points et prend la couleur la
plus présente ; les couleurs sont choisies par k-moyennes dans l'espace Oklab, sans hasard. Le fond est la couleur la plus
présente au bord, ou ce qui est transparent. Glisser sur l'image n'en garde que le rectangle tracé ; « Image entière » y revient.

## Repris d'un tricot

« En faire un motif », rubrique « Jacquard » des outils, prend les couleurs des mailles choisies sur le diagramme (`src/motif/take.ts`) : la
frise d'un patron se garde ainsi, puis se pose sur un autre ouvrage.

- Si le dessin se répète au moins deux fois sur la largeur choisie, une seule répétition est gardée, depuis le bord droit.
- Le fond est la couleur du fil principal de la pièce si elle y est, sinon la plus présente. Les points ne sont pas repris.
- Refusé : une seule couleur, plus de 8, ou plus de 200 mailles sans répétition.

## Pose

| Pose | Effet |
|---|---|
| une fois | à un rang, au centre, à un bord ou à une colonne ; une maille choisie sur le diagramme donne le coin bas droit |
| frise, un seul tour | répété sur la largeur, une fois en hauteur, à partir du rang choisi : jacquard d'un empiècement rond |
| partout | répété en largeur et en hauteur ; proposé à partir du premier rang de jersey après les côtes |
| dans la sélection | répété dans les mailles choisies sur le diagramme |

**Toutes les pièces** (`src/motif/garment.ts`), partout ou en frise, en une seule étape à annuler :

- chaque pièce est couverte entre ses côtes du bas et celles du haut ; « unis après les côtes » laisse des rangs avant le
  motif. Une maille de lisière reste unie de chaque côté des pièces à plat. Les pièces sans jersey (col, bandes) sont
  laissées et nommées ;
- les manches d'un pull cousu sont au même rang du motif que le corps à l'emmanchure, d'après les coutures du patron
  (`joins`) ; dans le sens de la largeur, elles restent centrées ;
- une pièce qui part des mailles d'une autre en prolonge le motif : second côté du devant, manches d'un raglan, pied d'une
  chaussette. Les manches réunies par un empiècement se calent sur lui. Là où les nombres de mailles ne le permettent pas, le
  saut est annoncé ;
- une frise ne va que sur les pièces qui ont leur propre montage ; sur un pull cousu, celle des manches
  part de leurs propres côtes.

Dans toutes les poses :

- **Seuls les fils changent, jamais les points.** Les mailles glissées, rabattues ou en attente gardent le leur ; le fond du
  motif efface un motif posé avant.
- Répété, le motif laisse autant de reste des deux côtés ; « motifs entiers seulement » laisse ce reste uni. En rond, il part
  du début du tour ; si le tour n'est pas un multiple du motif, c'est signalé, avec les largeurs qui tombent juste.
- Sauf partout, le motif se compte **maille par maille** : les colonnes vides que laissent les diminutions d'un empiècement ne
  le coupent pas. Des mailles en plus ou en moins dans la hauteur du motif sont signalées.
- Fils : une couleur déjà présente dans le patron reprend son fil, sinon un fil est ajouté. Un patron sans fil nommé prend
  le fond du motif pour fil principal.
- Une pose est une seule étape à annuler.

## Fil à prévoir

Le volet « Fil », à droite, donne la longueur de chaque couleur pour tout l'ouvrage (`src/app/yardage.ts`). Le fil qui passe
derrière les mailles d'une autre couleur est compté, à une largeur de maille par maille passée ; au-delà de 10 cm, il est supposé
coupé. C'est une estimation d'après l'échantillon des notes ; sans échantillon, le volet compte les mailles.

## Écriture du patron

`paintStitches` détache les rangs touchés (`detach`), les recolore, puis les écrit court : motif répété sur le rang
(`*…* jusqu'à la fin`), rangs repris (« Répéter les rangs 11 à 18 »). Un ouvrage dont chaque rang change de largeur ne se replie
pas : raglan en grande taille couvert d'un motif, texte de 6 à 124 Ko.

Temps mesurés (2026-12-24) : dos d'un pull en grande taille 1,5 s, couverture de 308 × 541 mailles 3,9 s.
