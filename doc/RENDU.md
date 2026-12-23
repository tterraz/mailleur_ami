# Rendu du tricot (T5)

Code : `src/render/` (sans dépendance à l'affichage), `src/web/fabric_view.ts` (vue de l'application). Tests :
`tests/render.test.ts`, scénario `tests/ui/tricot.ui.ts`.

## Usage

Onglet **Tricot**, à côté de Diagramme. La pièce est vue de l'endroit, premier rang en bas ; une pièce en rond est montrée
ouverte au début du tour, à plat. Zoom (−, +, Ctrl + molette), `Ajuster` : toute la pièce.

| Geste | Effet |
|---|---|
| clic | la maille sous le pointeur (une torsade entière) |
| glisser (souris, stylet) | mailles du rectangle ; au doigt, glisser fait défiler |
| Maj + clic | rectangle depuis la dernière maille cliquée |
| Ctrl + clic | ajouter, ou retirer |

La sélection (bleu) et ses répétitions (jaune) sont celles du texte et du diagramme ; palette, fils, supprimer, doubler,
annuler… s'y appliquent de la même façon. Comme sur le diagramme, le montage ne se choisit pas.
« Exporter » : Tricot SVG, Tricot PNG. En ligne de commande : `node src/cli/diagramme.ts patron.json --tricot --out dossier`.

## Places des mailles (T5a)

`mesh.ts` : un point par boucle (et par maille rabattue), relié à ses voisines du rang et aux boucles qu'il consomme. Chaque
liaison porte le vecteur qu'elle aurait au repos (unité : largeur d'une maille de jersey) :

| Liaison | Au repos |
|---|---|
| rang de jersey | 0,73 (22 mailles et 30 rangs pour 10 cm) |
| endroit au-dessus d'envers, ou l'inverse | 0,5 (mousse : autant de côtes que de mailles dans un carré) |
| maille glissée | 0,55 |
| maille double, au-dessus de la maille lâchée | 0,45 |
| voisines endroit et envers | 0,85 de large (côtes légèrement étirées) |
| à côté d'un jeté | 1,25 de large |
| diminution, torsade | 0,6 de l'écart entre les mailles prises ; rang de torsade 0,95 |

Les deux premières hauteurs viennent d'échantillons usuels ; **les autres valeurs sont réglées à l'œil**.

`relax.ts` : chaque liaison garde au mieux son vecteur, à une rotation locale près (« as rigid as possible », Sorkine et
Alexa 2007). On alterne rotations et positions, en extrapolant les rotations (Nesterov). Rien n'est dit de particulier
des motifs : diminutions qui penchent, vagues des plumes et éventail, éventail d'un bonnet ouvert, courbe d'un talon en
sortent seuls. `cholesky.ts` : le système linéaire est le même à chaque tour, donc factorisé une fois.

Calcul seul (Node, portable) : bonnet (2 800 points) 0,1 s ; dos du Scarlet Cardigan en 5XL (17 000) 0,7 s ; corps (55 700)
3 s, contre 23 à 26 s avec un gradient conjugué. Écart à l'équilibre : 0,01 maille sur le bonnet et les plumes.

## Dessin du brin (T5b)

`yarn.ts` : pour chaque boucle, deux pieds, deux jambes et une tête, en courbes de Bézier rangées par couches (`LAYER`), du
dos vers le dessus. Maille endroit : les jambes sortent devant la tête d'en dessous (V), les pieds passent derrière ses
jambes ; maille envers : l'inverse (bosses). Diminution : la boucle du dessus suit le sens du point. Torsade : les mailles de
devant passent sur leurs propres couches. Maille glissée : une seule boucle allongée, et le fil derrière ou devant.
Maille double (`through`) : elle part de la boucle d'en dessous, deux rangs plus bas ; la maille lâchée n'est plus qu'un brin, derrière elle
(devant une maille envers).
Rabattage : chaînette ; un jeté rabattu y ajoute une maille, plus serrée. Fil de récupération : rose. En lisière, le fil remonte d'un rang à l'autre.

**Devant ou derrière** (remarque de l'utilisateur sur la première version), comme sur un dessin de nœud (`svg.ts`, `pens`) :

- une boucle est coupée là où elle change de couche ; le morceau du dessus a son contour et porte une ombre ;
- les morceaux ont la même teinte, sauf ceux du dos, plus sombres, dont le raccord est caché sous un autre brin ;
- fond sombre entre les brins ; seuls les jours et les boucles encore ouvertes laissent voir la page.

`pick.ts` : maille sous un point ou dans un rectangle.

La vue ne peint que ce qui se voit, et seulement la bande découverte quand on défile. En dessous de 5 pixels par maille, une
maille n'est qu'un trait. Une grande pièce est montrée tout de suite, puis s'affine (« Le tricot prend sa forme… »).
Corps en 5XL, Firefox sans carte graphique : premier dessin 3 s, en place 7,5 s, zoom 0,2 à 0,8 s, défilement 0,1 à 0,2 s.

## Essayé puis écarté

- Une hauteur continue le long du brin, teinte de plus en plus sombre : aspect haché, un raccord visible à chaque morceau.
- Un seul trait par jambe, sans plongée du haut (`TOP`) : le bout coupé net se voit sur la maille du dessus.
- Couches sans contour ni ombre par brin : les brins voisins se fondent (première version).
- Gradient conjugué pour les places : trop lent, ou arrêté trop tôt sans que cela se voie. Tout réglage de l'arrêt se contrôle
  contre un calcul poussé bien plus loin, pas contre la seule taille du dernier pas.

## Limites

- Diminution à côté d'un jeté : trois brins superposés, à agrandir pour les suivre. L'ombre déborde en gris au bord de la pièce.
- Tricot à plat dans le plan : ni volume, ni roulottage du jersey, ni côtes qui se referment (vue 3D abandonnée).
- Proportions fixes : l'échantillon du patron n'est pas pris en compte.
- Pièces montrées une par une, sans leur assemblage ; les mailles d'un bord tricotées à côté (`beside`) ne sont pas dessinées.
- Fil de jacquard : les brins qui passent derrière ne sont pas suivis d'une couleur à l'autre.
- Pas encore comparé à des photos d'échantillons réels ; non essayé avec carte graphique, sur tablette, ni hors de Firefox.

Réglages de l'aspect : constantes en tête de `mesh.ts` (proportions), `yarn.ts` (tracé), `svg.ts` (traits).
