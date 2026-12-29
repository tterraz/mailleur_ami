# Rendu du tricot (T5)

Code : `src/render/` (sans dépendance à l'affichage), `src/web/volume_view.ts` et `scene.ts` (tricots en rond, en volume),
`src/web/fabric_view.ts` (pièces à plat). Tests : `tests/render.test.ts`, `dress.test.ts`, `mannequin.test.ts`, scénario
`tests/ui/tricot.ui.ts`.

## Usage

Onglet **Tricot**, à côté de Diagramme. Ce qu'il montre dépend de l'ouvrage (`solid`, `src/web/store.ts`) :

| Ouvrage | Vue |
|---|---|
| bonnet, bandeau, tour de cou, mitaine, moufle, chaussette, pull, gilet ou débardeur, poncho | tout l'ouvrage assemblé, en volume, **porté** par un corps qu'on ne voit pas ; bouton « Porté » relevé : **étalé au sol**, le devant sur le dos, une chaussette sur le côté |
| autre patron, pièce tricotée en rond | la pièce, étalée au sol |
| pièce tricotée à plat (châle, écharpe) | la pièce dessinée à plat, comme ci-dessous |

Une pièce en rond n'est donc jamais montrée dépliée (décision du 2026-12-23). L'ouvrage est reconnu à son titre ou aux noms de
ses pièces (`standFor`, `src/render/dress.ts`) : « Manches » et « Corps » font un pull, « Heel » une chaussette, « Thumb » une moufle.

**Type d'ouvrage** (menu à droite de « Porté », `src/web/kind_menu.ts`) : « Auto » suit ce que l'application devine ; sinon Haut, Bonnet, Tour de
cou, Moufle ou gant, Chaussette, ou Pièce par pièce. Le menu ne propose que ce que les pièces peuvent enfiler (`standsFor`) : dos et devant cousus,
un haut seulement ; aucune pièce en rond, ou patron lu en partie, pas de menu. Le choix vaut pour l'ouvrage montré, s'annule, reste dans une autre
taille et à la réouverture de l'application (`wears` du document) ; il n'est pas écrit dans le patron exporté.

Un patron peut contenir plusieurs ouvrages (`garments.ts`) : bonnet et moufles, deux façons de tricoter la même chaussette. Les
pièces reprises l'une sur l'autre ou assemblées n'en font qu'un ; l'onglet montre celui de la pièce choisie.

En volume : glisser fait tourner, Maj + glisser choisit les mailles visibles d'un rectangle (dans la pièce où il commence), clic
droit + glisser ou deux doigts déplacent, molette ou pincement agrandit ; cliquer une maille d'une autre pièce passe à cette pièce. Une maille choisie dans le
texte ou le diagramme fait tourner l'ouvrage si elle est cachée.

Bouton **Sélectionner** : glisser trace le rectangle, au doigt aussi, en volume comme à plat ; en volume, Maj + glisser fait alors
tourner.

Pièce à plat : vue de l'endroit, premier rang en bas. Zoom (−, +, Ctrl + molette), `Recadrer` : toute la pièce.

| Geste | Effet |
|---|---|
| clic | la maille sous le pointeur (une torsade entière) |
| glisser (souris, stylet) | mailles du rectangle ; au doigt, glisser fait défiler, sauf avec « Sélectionner » |
| Maj + clic | rectangle depuis la dernière maille cliquée |
| Ctrl + clic | ajouter, ou retirer |

La sélection (bleu) et ses répétitions (jaune) sont celles du texte et du diagramme ; palette, fils, supprimer, doubler,
annuler… s'y appliquent de la même façon. Comme sur le diagramme, le montage ne se choisit pas.
« Exporter » :

- **Tricot PNG** : ce que montre l'onglet. En volume, tout l'ouvrage sur fond blanc, tourné comme dans l'onglet, sans la sélection, 3 000
  pixels au plus grand côté (`VOLUME_SIZE`, `src/web/files.ts`) ; à plat, la pièce.
- **Tricot SVG** : pièce à plat seulement ; un ouvrage en volume n'a pas de dessin en traits, l'entrée disparaît du menu.
- **Imprimer, PDF…** : l'image de chaque ouvrage en volume, avant le texte. Ctrl + P ne calcule rien : seuls les ouvrages déjà vus ont la leur.

Ces images se font hors de l'écran (`shape` puis `picture`, `src/web/volume_view.ts`) : la forme est calculée au besoin, onglet Tricot fermé
compris. En ligne de commande, `node src/cli/diagramme.ts patron.json --tricot --out dossier` dessine toujours chaque pièce dépliée, en SVG.

## Places des mailles (T5a)

`mesh.ts` : un point par boucle (et par maille rabattue), relié à ses voisines du rang et aux boucles qu'il consomme. Chaque
liaison porte le vecteur qu'elle aurait au repos (unité : largeur d'une maille de jersey) :

| Liaison | Au repos |
|---|---|
| rang de jersey | 0,73 (22 mailles et 30 rangs pour 10 cm) |
| endroit au-dessus d'envers, ou l'inverse | 0,5 (mousse : autant de côtes que de mailles dans un carré) ; 0,54 si la voisine diffère aussi (riz) |
| maille glissée | 0,55 |
| maille double, au-dessus de la maille lâchée | 0,45 |
| voisines endroit et envers, dans une côte | 0,68 de large (côtes au repos) |
| montage et rabattage | la largeur du rang voisin, côtes comprises |
| à côté d'un jeté | 1,25 de large |
| diminution, torsade | 0,6 de l'écart entre les mailles prises ; rang de torsade 0,95 |

Les deux premières hauteurs viennent d'échantillons usuels ; **les autres valeurs sont réglées à l'œil**.

`proportion.ts` (dessin à plat seulement) : si le patron dit ses mailles **et** ses rangs pour 10 cm, toutes les hauteurs sont
multipliées par un même facteur (`rowStretch`, borné de 0,7 à 1,4) pour qu'un carré d'échantillon soit carré. Il est mesuré sur la plus
grande pièce, dans son point : 40 rangs de mousse n'écrasent pas un tricot déjà serré. Sans échantillon complet, les hauteurs du tableau.

`relax.ts` : chaque liaison garde au mieux son vecteur, à une rotation locale près (« as rigid as possible », Sorkine et
Alexa 2007). On alterne rotations et positions, en extrapolant les rotations (Nesterov). Rien n'est dit de particulier
des motifs : diminutions qui penchent, vagues des plumes et éventail, éventail d'un bonnet ouvert, courbe d'un talon en
sortent seuls. `cholesky.ts` : le système linéaire est le même à chaque tour, donc factorisé une fois.

Calcul seul (Node, portable) : bonnet (2 800 points) 0,1 s ; dos du Scarlet Cardigan en 5XL (17 000) 0,7 s ; corps (55 700)
3 s, contre 23 à 26 s avec un gradient conjugué. Écart à l'équilibre : 0,01 maille sur le bonnet et les plumes.

## Dessin du brin (T5b)

`yarn.ts` : pour chaque boucle, deux pieds, deux jambes et une tête, en courbes de Bézier rangées par couches (`LAYER`), du
dos vers le dessus. Maille endroit : les jambes sortent devant la tête d'en dessous (V), les pieds passent derrière ses
jambes ; maille envers : l'inverse (bosses). Une bosse s'arrête à sa colonne si sa voisine est à l'endroit, et une maille
endroit prise à l'envers au rang suivant est en creux, plus sombre (`LAYER.sunk` : riz, blé, mousse). Entre deux mailles envers, l'arc du bas descend (`PURL_FOOT`) et s'emboîte dans
l'arc du haut du rang d'en dessous. Colonne envers d'une côte (3 mailles au plus, `hollow` de `weave.ts`) : au fond, plus sombre. Diminution : la boucle du dessus suit le sens du point. Torsade : les mailles de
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

## Tricots en rond, en volume

- **Forme** (`inflate.ts`) : même principe que `relax.ts`, mais le repère d'une maille est un plan qui s'oriente librement dans
  l'espace ; le tour, refermé, se gonfle en tube, les diminutions en font un cône, un talon sa poche.
- **Corps** (`mannequin.ts`) : distance signée à un corps fait de formes simples (torse, tête, bras, mains, pouces, jambes, pieds),
  réglé sur ses tours. Il n'est **pas dessiné** (décision) : il ne sert qu'à donner la forme. Mesures ordinaires estimées, sans source.
- **Pose** (`dress.ts`) : la pièce principale est enfilée, les autres partent des mailles auxquelles elles sont réunies, puis tout
  se met en place ensemble ; les mailles sont repoussées hors du corps (ADMM) et le tricot pèse. La taille du corps vient du
  nombre de mailles et de l'échantillon écrit dans les notes (`src/model/gauge.ts`), par les patrons de base comme par la lecture des PDF ;
  un ensemble (bonnet et moufles) a une ligne par ouvrage, qui le nomme (« Échantillon (Bonnet) : … »), et vaut pour les pièces de ce nom ; à défaut, 22 mailles pour 10 cm, ou ce qui met un poncho en deux panneaux à la taille d'un adulte.
- **Au sol** (`laid`) : même départ, mais chaque maille est tenue sur la couche du devant ou du dos, selon le côté où elle regarde.
- **Sommet fermé** (`drawn` de `dress.ts`) : les dernières mailles d'une pièce en rond (16 au plus, non reprises ailleurs) sont réunies,
  comme par le fil qu'on y passe pour serrer. Des tours de diminutions qui se suivent s'allongent (`DRAWN_ROW` de `mesh.ts`), sinon le
  sommet se creuse.
- **Grands ouvrages** (`lumps.ts`, plus de 12 000 mailles) : la forme se cherche sur des blocs d'environ 3 × 3 mailles, puis chaque
  maille s'ajuste à ses voisines. Pull de 61 600 mailles : recherche de la forme 32 s → 5,8 s (Node, un cœur, machine chargée).
- **Dessin** (`tube.ts`, `scene.ts`) : le fil passe vraiment devant et derrière (`weave.ts`, partagé avec le dessin à plat), peint
  par WebGL 2 ; de loin (moins de 6 pixels par maille), la surface seule. Sans WebGL 2, l'onglet garde les pièces dépliées.

Dos et devant tricotés à part puis cousus par leurs deux côtés (`panels` de `dress.ts`) : chacun s'enroule sur une moitié du
buste, les manches à plat se referment en tube, le col et les bordures suivent leur bord, puis les coutures tirent tout ensemble.
Une maille reprise par une autre pièce est dessinée d'après la maille qui la reprend (`onward`) : pas de marque à la jonction.

Constructions posées : sans couture de haut en bas ou de bas en haut, commencée à plat puis fermée en rond (`opening`), dos et devant
cousus ou montés sur un corps en rond (`panels`), gilet à deux devants (`cardigan`), fond de poche doublant un devant (`line`),
bordure ou col relevé, ou cousu par son dernier rang, le long d'un bord (`edge` ; bordure d'emmanchure comprise, même tricotée à plat puis refermée), i-cord le long d'un bord (`thread`),
col à plat fermé par une couture, dressé autour du cou depuis l'encolure (`fair`), gilet commencé par les épaules, comme Scarlet
(`shoulders`), parementure ou bande de boutonnage tricotée le long d'un bord (`band`, quelle que soit la construction ; tricot double : une seule épaisseur est
dessinée). Un haut ouvert se ferme au milieu : le côté droit de qui le porte passe sur le gauche (`laps`) ; bandes, col et mailles à moins de `MIDDLE` du
milieu prennent le côté de la maille dont ils partent, leur place au départ pouvant déjà dépasser le milieu.
Il est **boutonné** (`buttoned`) de la première à la dernière boutonnière du patron (`buttonholes.ts`) : à chacune, et entre elles au moins toutes les `BUTTONS` = 6 mailles,
le milieu d'une bande tient à celui de l'autre. Au-delà, les devants sont libres,
sauf un col droit qui porte une boutonnière, attaché jusqu'en haut (le bout de ses bandes se retournait). Boutonnière reconnue : jeté d'une bande, mailles remontées au milieu d'un de ses rangs, ou rang
d'un devant dont la note l'annonce (« à former après coup »). Aucune : attaches partout où les deux devants se recouvrent au départ. Restent libres : une encolure en V, et les bouts
d'un col, qui se croisent d'abord plus que les bandes (`CROSSING`).
Essayé sans suffire : sans attache, les côtes du bas, plus étroites que les hanches, écartaient les devants, et la poitrine aussi ; attachées aux seules boutonnières, les bandes
bâillent à la poitrine (3 mailles), et une attache large comme un bouton les plisse (jusqu'à 29 mailles en creux contre 3) ; à chaque rang, elles se plissent.
Épaules tombantes (Scarlet) : les devants passent sur le haut du bras, un peu écarté (`DROPPED`).

Une manche décrite une seule fois (« faire deux fois ») est dessinée des deux côtés, avec son poignet ou sa bordure (`twin.ts`) : la
copie reprend l'autre groupe de mailles en attente, ou se coud en miroir à l'autre emmanchure. Elle n'existe que dans le dessin :
cliquer une de ses mailles choisit celle de la première, et le patron n'est pas modifié. Même chose pour une bordure d'emmanchure.

Poncho en deux panneaux (`draped`, 4898) : réunis aux deux épaules seulement, sans manches, aussi larges en haut qu'en bas ; les bras restent
dessous, les côtés ouverts. Les attaches ne sont pas dessinées.

Grand col (`fold`, plus de `FOLDED` = 12 cm) : sa moitié libre est rabattue dehors, chaque maille tenue par celle qu'elle couvre et
dessinée au-dessus, comme un fond de poche (poncho 4898, col châle de Léopold). Un col châle est plus étroit aux deux bouts, qui se croisent :
ils restent à plat, et le pli monte de là jusqu'à la moitié du col dans la nuque. Une capuche, d'après son nom, reste dressée ; étalé au sol,
le col est déplié. Le col roulé des pulls sans couture et du poncho, tricoté en rond dans la même pièce que l'empiècement, se rabat aussi (`collarOf`).

Un col ou une bordure dont la fin n'est pas lue n'empêche pas de montrer l'ouvrage (`readable`) : il est dessiné jusqu'où il est lu (rang non
compris, ou faute du patron que rien ne permet de corriger).

Limites : empiècement lu en partie, montré pièce par pièce ; mailles rabattues sous les bras que le patron ne dit pas de coudre (Søstrene) : laissées libres, l'écart reste sous 2 mailles environ ; une pièce à plat n'est pas dessinée dans l'impression ; un patron modifié recalcule toute la forme ; jamais comparé à un vrai tricot, ni essayé avec carte
graphique ou sur tablette.

### Régler la pose d'un ouvrage

- **Le départ compte** : le calcul s'arrête avant l'équilibre complet (120 tours, 144 pour un grand ouvrage). Un défaut vient d'abord d'une pièce
  partie au mauvais endroit : col enfilé sur un bras, bord posé trop loin. Mesurer les mailles les plus tendues avant de toucher aux réglages.
- **Hauteur** : dos et devant cousus partent 5 cm plus haut (`HUNG`), ce qui détend les épaules ; sans manches ni grand col, 2 cm (`BARE`) ; les gilets et les pulls à corps en rond, non : ils s'emmêlent.
- **Haut sans manches** (débardeurs) : aucun poids ne tire le bout de l'épaule vers le bas ; parti 5 cm plus haut, il restait en l'air, 3 cm au-dessus de la
  peau, et sa bordure d'emmanchure avec lui. Parti 2 cm plus haut : 0,4 cm en moyenne (25 tailles du débardeur de base).
  Un grand col fermé garde le départ à 5 cm : plus bas, il se froisse autour du cou.
- **Sens d'un panneau cousu** (`upward`) : la couture des côtés est sous l'emmanchure. Ses rangs les plus larges ne servent qu'à défaut : un panneau
  droit, à épaules tombantes (DK847), partait la tête en bas.
- **Hauteur d'un panneau à épaules tombantes** (`dropped`), avec des manches : il ne se resserre pas en haut ; le haut de la couture des côtés part de l'aisselle du
  corps. Accroché par le haut comme les autres, DK847 avait ses emmanchures 10 cm trop haut, et le bras y faisait un pli (mailles étirées de 12 à
  20 largeurs, 2 au plus maintenant, dans ses six tailles). « Toute sa largeur » s'entend à 2 % près (`FULL`) : les côtes du bas ont parfois
  quelques mailles de plus que le corps. Un panneau à emmanchures creusées n'y gagne rien : il reste accroché par le haut.
- **Pièce à plat enroulée** (`roll`) : un rang rabattu en son milieu se reconnaît au tricot plus large que l'aiguille (`SPLIT`), pas à des mailles
  décalées : une grosse torsade en décale aussi, et la manche de DK847 ne s'élargissait plus au départ, sa couture ouverte de 30 mailles.
- **Vérifier toutes les tailles** : un défaut peut n'en toucher qu'une ou deux.
- **Vérifier que le reste n'a pas bougé** : même pose de départ et mêmes liaisons, même forme ; comparer les départs suffit, et c'est bien plus rapide que de tout draper.
- **Une forme juste hors du navigateur, fausse dans la page** : la page dessine aussi des formes intermédiaires. `draw()` recentre et déplace ce qu'on lui
  donne ; `shape()` doit donc rendre une copie. Dans la première phase, `shape()` met encore à jour la mémoire du contact avec le corps (`ground`) : l'image
  prise en route change la forme finale de 0,06 maille au plus (mesuré sur un gilet), ce qu'on ne voit pas.
- **Bras** : une maille n'est repoussée que par les parties du corps données par `meets`. Épaules tombantes : si le devant ignore le bras, il plisse
  contre la manche ou l'emmanchure bâille ; bras trop bas (moins de 0,8 rad), l'épaule fait des bosses.
- **Grosseur du bras** (`wearer`) : estimée d'après le seul tour de buste, elle dépassait la manche dans les grandes tailles de A421 (36 cm pour un bras
  de 44) ; les mailles du dessous de bras s'ouvraient. Le bras ne dépasse plus la manche (`SLEEVE`). A421, étirement le plus grand : 3,1 → 1,9.
- **Très grandes tailles** (`girth`) : le buste du mannequin s'arrêtait à 150 cm. Un tricot plus large flottait et s'enfonçait entre le buste et le bras,
  devant et derrière (DK847, dernière taille ; un pli en travers du dos de A421). Le corps suit maintenant le tricot jusqu'à 200 cm de tour ; sa
  stature ne grandit plus après 150 (`tallness`). Creux : DK847 144 → 27, A421 192 → 31 et 117 → 38 dans ses deux dernières tailles. Sous 150 cm, rien ne change.
- **Rang à trous** (`roll`, DK847) : ses mailles rabattues ne le rétrécissent pas ; compté sur l'aiguille, il passait au départ sous le bras.
- **Seconde manche** (`twin.ts`) : chaque point se coud à son miroir le plus proche ; au côté, devant et dos se touchent, et 18 mailles du devant de
  DK847 étaient cousues au dos (étirement 15 au lieu de 1,7). Une pièce déjà cousue à cette manche ne prend plus les points d'une autre.
- **Lisière d'une côte** (`edge` de `mesh.ts`) : montée et rabattue à une largeur par maille, au bord de côtes qui n'en font que 0,68, elle s'ouvrait en
  trompette (poignets de Søstrene, bords d'emmanchure de 3518 et 4721, bas des hauts). Elle a maintenant la largeur de sa côte.
- **Coude** (`mannequin.ts`) : la manche repose sur le dessus du bras et en prend le profil. Le coude, plus mince que l'avant-bras, y faisait un creux,
  d'autant plus net que le bras est gros (DK847, dernière taille). Le bras s'affine maintenant sans creux de l'épaule au poignet.
- **Vide entre le buste et le bras** (`around` de `slip`) : le tour s'élargit au départ jusqu'à ne plus toucher le corps ; avec un bras fin, les mailles de
  la manche s'arrêtaient dans ce vide, du mauvais côté du bras, qui finissait par traverser le tricot. Elles contournent maintenant tout le corps.
- **Reprise sur l'aiguille** (`continued`, tous les ouvrages) : les mailles en attente tiennent aussi aux voisines de celles qui les reprennent.
  Réunies par leur seule place, elles pliaient comme une charnière (ourlet de A421 : pli médian 15° → 2°).
- **Gilet commencé par les épaules** (`shoulders`, Scarlet), au départ : le dernier rang du dos est mis de niveau (`levelled`), les panneaux passent
  devant ou derrière le bras (`aside` ; poussés vers l'extérieur, leurs mailles glissaient le long du bras et y restaient). Un rang que le bras repousse
  part tendu du buste au bras (`taut`), chaque maille à sa largeur : simplement poussées, ses mailles s'entassaient au creux de l'épaule, et un pli vertical
  restait dans chaque devant (mailles des devants en creux de plus de 15° : 13 à 15 % → 2 à 5 %, dix tailles). Essayés sans suffire : angle du bras,
  poids ; un calcul plus long efface le pli mais étire d'autres mailles. La manche part du bord de
  l'emmanchure (`clear`, `root`). Écart le plus grand entre mailles voisines, XS : 34 → 1 ; les dix tailles sont à 1 au plus.
  `aside`, `clear` et `root` essayés ensemble sur les pulls et gilets cousus : aucun gain, et 3544 et C402 se dégradent (1 → 18, 1,5 → 13) ; `clear` seul
  y est utile (voir « Tête de manche »).
- **Bordure d'emmanchure** (3518, 4721) : tricotée à plat puis refermée, elle passait pour une manche, enfilée sur le bras où elle s'évasait et se
  retournait. Une pièce plus basse que le cinquième de son tour (`BORDER` ; bordures lues : 0,11 au plus, manches : 1,1 au moins) suit le bord
  (`edge`). Le bras reste à sa place dans l'emmanchure, même sans manche : sans lui, le bord s'enfonce dans l'épaule.
- **Tête de manche** (pulls cousus) : enfilée sous le bord de l'emmanchure, la manche le retournait vers elle, et le calcul s'arrêtait avant que ce
  creux ne s'efface. Elle part maintenant écartée le long du bras (`clear`), jusqu'à ne plus passer sous le bord. La tête de manche des patrons de base
  n'y est pour rien : 0,98 à 1,08 fois la longueur du bord de l'emmanchure. Essayés sans gain : départ plus bas (`HUNG` 0 ou 2), `root` sur la
  manche (elle se retourne).
- **Haut du bras d'un raglan** : juste au-dessus des mailles en attente, les derniers rangs de l'empiècement (`ARMPIT`) ignorent le bras, pour que le
  dessous de bras passe sous lui ; les mailles de la manche, elles, doivent le rencontrer (`sleeved`), sinon elles rentrent dedans et font un bourrelet.
- **Dessous de bras greffé** (empiècement rond et raglan de bas en haut) : le fil saute les mailles en attente, et les deux mailles qu'il relie
  ne sont pas voisines (`apart`). Liées comme deux mailles ordinaires, elles fronçaient l'aisselle et y ouvraient un trou. Écart le plus grand entre
  mailles voisines, 50 poses de base : 7,3 → 1,3. Si une autre pièce reprend les mailles en attente (pouce, manche de haut en bas), la liaison reste.
- **Grand col** : la hauteur d'une maille au-dessus de l'encolure est sa distance à la couture, non un écart vertical : dépliée, une bande longue et
  étroite se courbe, et des bordures de 11 rangs passaient pour de grands cols. Au départ, `fair` déplace chaque colonne d'un bloc : tirée vers
  la maille du bord, elle partait froissée ; dressé, le col se redéployait, plié il restait en accordéon, à la moitié de sa hauteur.
- **Moufle** (`palmIn`) : la main du mannequin prend la longueur qui met la naissance du pouce au trou laissé pour lui (0,7 à 1,15 fois la main
  ordinaire). Avec une main ordinaire, le trou tombait trop loin vers les doigts et la moufle se creusait sous le pouce : 10 à 28 liaisons en creux
  avant, 2 à 9 après, comme les mitaines, qui gardent la main ordinaire.
- **Col droit d'un gilet** (`stands`) : deux bandes de boutonnage montent le long de ses bouts. Posé le long de la peau comme une bordure, il se resserrait vers
  le cou : ses bouts se croisaient en V et les bandes suivaient, de travers. Il part à la verticale, chaque rang étalé sur toute l'encolure (`spread` : ses
  côtes sont plus étroites qu'elle), et ses bandes à l'horizontale, sans contact : le menton les repoussait. Dans le col, deux attaches par bouton (`SELVEDGE`) :
  tenues par leur seul milieu, les bandes pivotaient en X.
- **Col droit étalé au sol** (`collar.ts`, `raised`) : le calcul garde à chaque maille sa largeur ; le col, bande raide cousue sur une encolure creusée, s'y couchait à 45°,
  ses bouts croisés en V et ses bandes froissées dessous. De vraies côtes se resserrent et montent droit. Le col et le haut des bandes sont donc laissés hors du calcul ;
  au dessin, chaque colonne monte de l'encolure en place, et celles des bandes de leur propre maille au dernier rang tenu (partir du même point étirait un rang). Essayés sans suffire : départ dressé, attaches à chaque rang ou aux lisières (des plis).
- **Bord replié** (`brim.ts`) : `hem` rabat l'ourlet à l'intérieur ; `reversed` relève le revers par-dessus la suite, colonnes en miroir puisqu'on repart
  dans l'autre sens. Le calcul reste celui du tricot déplié ; seul le dessin couche chaque maille sur celle qu'elle recouvre. Il faut autant de mailles sur
  tous ces rangs, sinon rien n'est replié.
- **Tricot double** (`twofold.ts`) : une seconde épaisseur, image de la première dans un miroir placé entre les deux, dans l'autre fil. « Dos » montre l'ouvrage retourné
  comme un gant. Dans un pli très serré, quelques brins du dos peuvent percer. Étalé au sol, l'ouvrage est trop mince pour quatre épaisseurs, le dedans perçait tout le long des bords :
  l'avant s'écarte alors de `APART`, et le dedans prend la place d'un tricot simple. Il reste quelques brins aux bords et au talon des chaussettes.
- **Col tricoté avec l'empiècement** (`collarOf` : les tours sans changement de nombre de mailles, au bout de l'encolure) : c'est l'encolure qui se pose au
  cou, et le col monte de là. Accroché par son bord libre, un col roulé de 20 cm faisait partir tout le pull 18 cm trop bas, les bras hors des
  manches. Étirement le plus grand, homme M : 22 → 1,1 (deux raglans et empiècement rond). Le pli se compte en tours, non en distance à
  l'encolure : les rangs raccourcis du dos la penchent, et le haut du col faisait des dents.
- **Creux** : l'étirement ne les montre pas. Compter les liaisons où les normales de deux mailles voisines se rapprochent de plus de 15°.
- **Talon rapporté** (chaussette depuis la pointe) : le fil de récupération retiré, les mailles du dessous et du dessus ne se tiennent plus (`opened`) ;
  laissées liées, le talon ne pouvait pas prendre sa poche. Il se place d'après ces mailles, non d'après leur rang, qui fait tout le tour.
- **Talon à rabat, depuis la pointe** (Galt) : le rabat pend de la jambe, comme dans une chaussette commencée par la jambe, et les derniers rangs du pied
  viennent à son bord (`root`, `last`). Posé à la suite du pied, il partait au-dessus de la cheville et le pied recouvrait le talon. Étirement le plus
  grand, douze versions : 24,3 → 1,4 ; la version depuis la jambe est à 1,7.
  Écart le plus grand entre mailles voisines : 6,7 → 2,0.
- **Maille figée** (`ground`) : entrée trop loin dans le corps, une maille revient à sa dernière place dehors ; si ses voisines la tirent de l'autre côté
  du cou ou du bras, elle y restait pour toujours. Après `HELD` tours de suite, elle sort par la peau la plus proche. Écart le plus grand entre mailles
  voisines : gilet 4721 en 6 ans 28 → 1, W817 en 9e taille 24 → 1, Léopold en 15e taille 23 → 2.
- **Devants qui se croisent** : l'écart de hauteur atteint 1,7 maille, un décalage fixe ne suffit pas ; `overlap` enfonce chaque maille sous ce qui
  la couvre, au moment du dessin seulement.

## Essayé puis écarté

- Vue « En volume » d'une pièce seule, gonflée sans corps, et mannequin visible : retirés à la demande de l'utilisateur.

- Une hauteur continue le long du brin, teinte de plus en plus sombre : aspect haché, un raccord visible à chaque morceau.
- Un seul trait par jambe, sans plongée du haut (`TOP`) : le bout coupé net se voit sur la maille du dessus.
- Couches sans contour ni ombre par brin : les brins voisins se fondent (première version).
- Gradient conjugué pour les places : trop lent, ou arrêté trop tôt sans que cela se voie. Tout réglage de l'arrêt se contrôle
  contre un calcul poussé bien plus loin, pas contre la seule taille du dernier pas.

## Limites

- Diminution à côté d'un jeté : trois brins superposés, à agrandir pour les suivre. L'ombre déborde en gris au bord de la pièce.
- Pas de roulottage du jersey ni de côtes qui se referment.
- Proportions : un seul facteur pour tout l'ouvrage ; dans un ensemble à plusieurs échantillons, le premier vaut pour toutes les pièces.
- Dessin à plat : pièces montrées une par une, sans leur assemblage ; les mailles d'un bord tricotées à côté (`beside`) ne sont pas dessinées.
- Fil de jacquard : les brins qui passent derrière ne sont pas suivis d'une couleur à l'autre.
- Pas encore comparé à des photos d'échantillons réels ; non essayé avec carte graphique, sur tablette, ni hors de Firefox.

Réglages de l'aspect : constantes en tête de `mesh.ts` (proportions), `yarn.ts` (tracé), `svg.ts` (traits).
