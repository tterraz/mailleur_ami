# Patrons de base

« Nouveau… » propose un rectangle ou un des 18 ouvrages complets, calculé d'après l'échantillon (mailles et rangs pour
10 cm) et une taille. La taille remplit les mesures, en centimètres ; chacune peut être corrigée. Le patron créé est un
patron ordinaire : tout s'y modifie (`doc/EDITION.md`), mais il n'est plus recalculé si l'échantillon change.

**Aucun de ces ouvrages n'a été tricoté pour de vrai** : les comptes sont vérifiés, pas la coupe.

| Fichier | Contenu |
|---|---|
| `src/base/index.ts` | liste `BASES`, création du patron (`basePattern`), notes |
| `src/base/work.ts` | moteur : zones de point côte à côte, rang par rang |
| `src/base/textures.ts` | les points |
| `src/base/tools.ts` | types (`Base`, `Field`, `Size`, `Variant`), conversion en mailles et rangs, refus |
| `src/base/pull_plan.ts` | tailles, mesures et calculs des pulls ; manches et col au choix |
| `accessories.ts`, `hands.ts`, `raglan.ts`, `open.ts`, `sewn.ts`, `sock.ts`, `shawls.ts`, `rectangle.ts` | les ouvrages |
| `src/web/create_dialog.ts`, `src/web/preview.ts`, `src/app/yardage.ts` | fenêtre, aperçu, fil estimé |

Tests : `tests/base.test.ts`, `base_text.test.ts`, `textures.test.ts`, `yardage.test.ts`, `tests/ui/bases.ui.ts`. Essais au
hasard, hors dépôt : `outils_mailleur/bases_hasard.ts`.

## Ouvrages

### Accessoires

| Ouvrage | Construction |
|---|---|
| Bonnet | En rond depuis les côtes. Couronne à 8 quartiers, une diminution par quartier, un tour sur deux puis à tous les tours. Le fil resserre les 8 dernières mailles. |
| Bandeau | Tube droit en rond, côtes en bas et en haut. Rien à coudre. |
| Tour de cou | Comme le bandeau, plus grand. |
| Écharpe | À plat. Bordure au point mousse de 4 mailles et 6 rangs. |
| Mitaines | En rond depuis le poignet. Le pouce part d'un soufflet, laissé en attente puis repris en rond. Le haut finit par 4 tours de côtes au plus. |
| Moufles | Même début. Le bout s'arrondit par des diminutions de chaque côté et se ferme par un grafting ; celui du pouce se resserre avec le fil. |

### Pulls et gilets

| Ouvrage | Construction |
|---|---|
| Pull raglan de haut en bas | Sans couture, en rond depuis le col. Les manches attendent, puis se tricotent en reprenant aussi le pied des mailles montées sous les bras. |
| Pull raglan de bas en haut | Corps et manches en rond depuis le bas, réunis sur une aiguille pour l'empiècement. Les dessous de bras se ferment par un grafting. |
| Pull à empiècement rond | Même début que le précédent. L'empiècement diminue en 3 tours ou plus, répartis sur tout le tour ; un jacquard peut se placer entre eux. |
| Gilet raglan ouvert | De haut en bas, corps à plat, manches en rond. Les deux bandes en côtes se relèvent ensuite le long des devants. Boutonnières tous les 8 cm environ ; boutons à coudre. |
| Pull à plat, cousu | Dos, devant et manches à plat. Le devant se partage à l'encolure ; son second côté est une pièce à part. Épaules, côtés et manches cousus, col relevé en rond. |
| Débardeur | Comme le pull cousu, sans manches. Les bords d'emmanchure se relèvent en rond, après la couture des épaules et des côtés. |
| Poncho | En rond depuis le col. Quatre lignes d'augmentations : 8 mailles de plus tous les 2 tours jusqu'au tour d'épaules, puis de loin en loin jusqu'au tour du bas. Bas au point mousse. |

Les raglans, l'empiècement rond, le gilet et le poncho ont le dos relevé par des rangs raccourcis (mesure « Dos plus haut
que le devant », 0 pour s'en passer). Le pull cousu et le débardeur ont à la place une encolure creusée devant.

### Chaussettes

| Ouvrage | Construction |
|---|---|
| Chaussette | De haut en bas. Talon à rabat à mailles glissées, gousset, pointe fermée par un grafting. |
| Chaussette depuis la pointe | Montage provisoire, pointe augmentée, pied puis jambe en rond. Un fil de récupération marque le talon, tricoté en dernier comme une pointe et fermé par un grafting. |

### Châles et couvertures

| Ouvrage | Construction |
|---|---|
| Châle en triangle | Depuis le milieu du haut, colonne centrale ; 4 mailles de plus tous les 2 rangs, par des jetés. |
| Châle en demi-lune | Depuis le milieu du haut ; 6 mailles de plus tous les 2 rangs (4 sur l'endroit, 2 sur l'envers). |
| Couverture | Comme l'écharpe, avec une bordure au point mousse de largeur choisie. |

## Points

| Point | Rangs, vus de l'endroit |
|---|---|
| Jersey | tout à l'endroit |
| Point mousse | un rang endroit, un rang envers : tout à l'endroit à plat, un tour sur deux à l'envers en rond |
| Côtes 1/1, côtes 2/2 | toujours alignées |
| Côtes anglaises | 1 end. double, 1 env., puis 1 end., 1 env. double |
| Point de riz | 1 end., 1 env., décalé à chaque rang |
| Point de blé | 1 end., 1 env., décalé tous les deux rangs |
| Point de blé double | 2 end., 2 env., décalé de 2 mailles tous les deux rangs |
| Damier | carrés de 4 mailles et 6 rangs |
| Point d'abeille | 1 end., 1 end. double, décalé une fois sur deux ; entre deux, un rang endroit sur l'envers (en rond, un tour envers) |

Point d'abeille : à ne pas confondre avec le « nid d'abeille » en torsades ; certains sites donnent pourtant ce nom au
même point. L'échantillon est à mesurer dans le point choisi (rappelé dans les notes du patron).

### Où il s'applique

Le point se choisit pour tous les ouvrages.

| Ouvrage | Point choisi | Le reste |
|---|---|---|
| Rectangle | partout | |
| Bonnet | du haut des côtes à la couronne | couronne en jersey |
| Bandeau, tour de cou | entre les côtes | |
| Écharpe, couverture | au centre | bordure au point mousse |
| Mitaines, moufles | la main | soufflet, pouce et bout des moufles en jersey |
| Pulls, gilet, débardeur | corps, manches, empiècement | col, poignets, bas, bandes et bords d'emmanchure en côtes |
| Poncho | sous le col | col en côtes, bas au point mousse |
| Chaussettes | jambe et dessus du pied | semelle, talon et pointe en jersey |
| Châles | tout le châle | bords, et bordure du bas, au point mousse ; colonne centrale du triangle en jersey |

Dans les raglans, le gilet et le poncho, une maille endroit borde chaque côté des lignes d'augmentations ou de
diminutions. Dans l'empiècement rond, les tours de diminutions se tricotent à l'endroit.

### Motif aligné

L'ouvrage est fait de zones (`Zone`). Chacune retient la colonne du motif où tombe sa première maille (`phase`). Une
augmentation au début d'une zone recule cette colonne, une diminution l'avance : le motif ne bouge pas, il gagne ou perd
des mailles sur les bords.

- Un motif de 4 mailles ou plus est centré sur sa zone (`centred`) : dos, manche, dessus du pied.
- Raglans et gilet : le motif se suit du dos au devant sous les bras. En rond, il se coupe sous la manche si le tour de
  manche n'est pas un nombre entier de motifs.
- Pulls : la manche arrive au dessous de bras au même rang du motif que le corps.
- Dos relevé : le nombre de rangs raccourcis est choisi pour que le motif retombe juste (`period`, `risen`).
- Empiècement rond : le motif repart, centré au milieu du dos, après chaque tour de diminutions. Si les mailles réunies
  ne font pas un nombre entier de motifs (damier), le premier tour en retire quatre.
- Pull cousu et débardeur : motif centré sur chaque pièce ; il n'est pas raccordé en largeur aux coutures.
- Mailles doubles (côtes anglaises, point d'abeille) : maille simple aux bords à plat, sur le montage et sur les mailles
  neuves, où il n'y a rien à piquer (`fresh`).

### Comptes ajustés

| Compte | Arrondi |
|---|---|
| Bonnet | multiple de 8, pour les quartiers et tous les motifs |
| Bandeau, tour de cou, mitaines, moufles, chaussettes, corps des raglans, du gilet et de l'empiècement rond | multiple de 4, ou de 8 pour le damier |
| Encolure et poignet des raglans, du gilet et de l'empiècement rond ; encolure du poncho | multiple de 4, pour les côtes |
| Dos et devant cousus | nombre pair, dont une maille de couture de chaque côté |
| Écharpe, couverture | le centre finit comme il commence, si le point le demande (`rest`, `balanced`) |
| Rectangle | aucun : refus si, en rond, le motif ne tombe pas juste ; à plat, 4 mailles au moins (8 pour le damier, 1 pour le jersey et le point mousse) |

## Autres choix

- **Côtes** : 2/2 (par défaut) ou 1/1, pour toutes les côtes de l'ouvrage. Le choix est caché pour l'écharpe, la couverture et les châles.
- **Manches** (pulls et gilet) : longues, trois quarts (70 % de la longueur) ou courtes (30 %). Le bas prend la largeur
  que la manche longue aurait à cet endroit.
- **Col** (pulls, gilet, débardeur, poncho) : ras du cou, montant (7 cm) ou roulé (20 cm). Pas de col roulé au gilet.
- Changer les manches ou le col ne touche que les mesures concernées ; les autres corrections restent. Changer de taille
  remet toutes les mesures.
- **Rayures** : deux fils, en bandes de même hauteur, en rangs ; la première bande est dans le fil principal. Les côtes,
  le talon des chaussettes et les bordures du bas et du haut restent dans le fil principal.
- **Raccord des rayures** : corps et manches arrivent ensemble au dessous de bras, ou en repartent ensemble. De bas en
  haut et à plat, la manche peut donc commencer au milieu d'une bande.

Le rectangle n'a ni côtes, ni rayures, ni échantillon.

## Fenêtre

Sous les choix s'affichent les dimensions finies et les finitions, ou la raison d'un refus. Un instant après viennent :

- **l'aperçu** (`preview.ts`) : les pièces côte à côte, une case par maille, à l'échelle de l'échantillon (22 mailles et
  30 rangs pour le rectangle). L'envers est plus sombre ; les augmentations et diminutions le sont encore plus ;
- **le fil estimé** (`yardage.ts`), sauf pour le rectangle.

Une taille dont une mesure est corrigée à la main s'appelle « … modifiée » dans le patron.

### Fil estimé

`mètres = mailles × (4,1 × largeur + 5,4 × hauteur) / 2 × 1,1 / 100`, avec la largeur et la hauteur d'une maille en cm.

Les 10 % de plus couvrent montage, coutures et bouts. Les mailles rabattues comptent ; les mailles glissées, reprises, en
attente ou sur un fil de récupération ne comptent pas. Le total est donné par fil, arrondi à la dizaine de mètres
supérieure, pour l'ouvrage entier (`src/app/knitting.ts`) :

- paire (« En faire deux », ou chaussette, mitaine, moufle lue une seule fois) : tout compte deux fois ;
- manche ou bordure d'emmanchure décrite une seule fois : comptée deux fois, avec ce qui ne se relève que sur elle ;
- deux façons de faire la même chaussette dans un patron : seule la plus grande compte.

Une seconde manche se reconnaît à son nom (« (2) », « 2 », gauche et droite) ; rien n'est alors doublé.

C'est un ordre de grandeur : la formule ne tient compte ni du point, ni de la grosseur du fil. Comparée à douze vrais
patrons, elle est juste à 20 % près environ, ouvrage entier ; le jacquard n'est pas vérifié.

## D'où viennent les mesures

| Mesure | Origine |
|---|---|
| Tour de poitrine, haut du bras, longueur de bras, emmanchure | Craft Yarn Council (craftyarncouncil.com/standards), milieu des plages |
| Tour de tête | Craft Yarn Council, milieu des plages |
| Tour et longueur de pied, hauteur de jambe | Craft Yarn Council |
| Tour d'encolure | estimé : 30 cm + 17 % de la poitrine |
| Tour de poignet | estimé : 9 cm + 27 % du bras |
| Tour de manche en haut | haut du bras + 12 %, choisi ici |
| Hauteur de l'empiècement ; emmanchure cousue | emmanchure + 2 cm ; + 1,5 cm environ, choisis ici |
| Longueur du corps, col, côtes, dos relevé, aisances | estimés ou choisis ici |
| Mains : toutes les mesures | estimées ici |
| Bonnet et bandeau : hauteurs, aisances, côtes | choisies ici |
| Tour de cou, écharpe, couverture, châles, poncho | choisies ici |

Le bras du 4X homme est corrigé : la table en centimètres contredit celle en pouces.

Proportions fixes, choisies ici elles aussi :

- dessous de bras des raglans : 8 % des mailles du corps ;
- pull cousu : emmanchure de 10 % de la largeur de chaque côté, encolure du dos à 40 % du tour d'encolure et creusée
  devant de 15 %, tête de manche haute de 70 % de l'emmanchure ; le haut rabattu de la tête se coud aux derniers rangs de
  l'emmanchure, les mailles rabattues du dessous de bras entre elles ;
- chaussette : tour fini à 90 % du pied, pied tricoté 1 cm plus court ;
- pouce : soufflet de 34 % du tour de main.

## Ajouter un point

Une ligne dans `TEXTURES` (`src/base/textures.ts`) : les rangs vus de l'endroit, de droite à gauche. Le point est alors
proposé partout.

- Mailles endroit, envers ou doubles : une maille consommée, une produite.
- Largeur de 1, 2, 4 ou 8 mailles. Les ouvrages en rond comptent là-dessus : 8 quartiers du bonnet, côtes par 4.
- `rest` : mailles de plus pour finir comme on commence, à plat.

## Ajouter un ouvrage

Un objet `Base` ajouté à `BASES` (`src/base/index.ts`) : `id`, titre, famille, mesures (`fields`), tailles (`sizes`),
`ribbed`, choix éventuels (`variants`), et `build`. La fenêtre le propose sans autre changement ; une nouvelle famille
s'ajoute au type `Family` (`tools.ts`).

`build` reçoit les mesures, l'échantillon et le style (point, côtes, rayures). Il rend les pièces, les assemblages et
les phrases à afficher (`facts`). Le plus souvent :

1. convertir les mesures par `stitches` et `rowsIn`, refuser l'impossible par `need` ;
2. créer un `Work` avec ses zones, à plat ou en rond ;
3. tricoter : `ribbing` (côtes), `steps` (rangs droits), `shaped` (changements de largeur répartis), `raise` (rangs
   raccourcis), `rest` (mailles en attente), `add` (rang écrit à la main), `bindOff` ;
4. pour une pièce qui en prolonge une autre, repartir de son `i` (motif) et de son `striped` (rayures).

Pour une paire, écrire « En faire deux » dans `facts` : la fenêtre double alors le fil.

Les tests parcourent `BASES` : toutes les tailles sans compte faux, un tiers des points, manches et col, texte français
et anglais relu à l'identique.

Éviter dans les textes ce que la lecture prendrait pour des instructions : une note qui commence par « Tour … : » est lue
comme un tour, un nom de taille à virgule, trait d'union ou barre comme une liste de tailles.

## Suite

- Mesures estimées ci-dessus à vérifier en tricotant, d'abord pour les pulls.
