# Motifs de jacquard

Fenêtre des motifs : bouton « Jacquard… » de l'en-tête (sous ☰ sur téléphone), ou rubrique « Jacquard » des outils. Écran étroit :
trois volets, Motifs, Dessin, Poser ; un doigt dessine, deux déplacent et agrandissent la grille. Code : `src/motif/` (sans affichage), `src/edit/paint.ts`,
`src/web/motif_*.ts`. Tests : `tests/motif.test.ts`, `tests/sheet_motif.test.ts`, scénario `tests/ui/motif.ui.ts`.

## Le motif

- Une grille de 200 × 200 mailles au plus et de 2 à 8 couleurs, vue de l'endroit, aux proportions de l'échantillon du
  patron (22 m. et 30 rangs s'il n'en dit rien). Les rangs se comptent du bas, les mailles de la droite.
- La première couleur est le **fond** : tricotée avec le fil de la pièce, elle n'en ajoute pas.
- Crayon (bouton droit : effacer), remplissage, symétries pendant le dessin, retourner, décaler, 200 annulations.
- **Fils flottants** : le fil qui passe derrière plus de 5 mailles (réglable) est souligné en rouge ; pour un motif
  répété, d'un motif au suivant aussi. Plus de deux couleurs dans un rang est signalé.

## Motifs gardés

Tout motif dessiné est gardé dans le navigateur, sans bouton à presser, et sert à tous les patrons. « Exporter ce motif »
écrit le motif montré dans son fichier (`motif_Fleur.json`), à donner à quelqu'un ; « Tout exporter » les écrit tous dans `mailleur_motifs.json`, même format ; « Importer… », ou ouvrir ce fichier comme un patron, les ajoute sans doublon. Un motif
supprimé se rétablit tant que la page reste ouverte.

L'étagère commence avec onze motifs de départ (`src/motif/starters.ts`), dessinés pour l'outil ; « Exemples » ajoute ceux qui
manquent.

## D'après une image

L'image est lue dans la page, rien n'est envoyé. Largeur et nombre de couleurs se règlent après coup ; changer un réglage
refait le motif et efface les retouches (Ctrl+Z les rend). Chaque maille est regardée en 36 points et prend la couleur la
plus présente ; les couleurs sont choisies par k-moyennes dans l'espace Oklab, sans hasard. Le fond est la couleur la plus
présente au bord, ou ce qui est transparent. Glisser sur l'image n'en garde que le rectangle tracé ; « Image entière » y revient.

## Collé depuis Google Sheets

Copier les cases dans le tableur, ouvrir « Jacquard… », puis Ctrl+V (⌘V) : une case devient une maille, le rang du bas est celui du bas de la
grille (`src/motif/sheet.ts`, `src/web/sheet_paste.ts`). Le presse-papiers est lu dans la page, rien n'est envoyé.

- La **couleur de fond** des cases compte ; une case sans couleur est blanche. Le fond du motif est la couleur la plus présente au bord.
- Rangée ou colonne du bord qui ne contient que des numéros, sans couleur : retirée.
- Grille sans aucune couleur : chaque lettre ou symbole devient une couleur, à changer ensuite.
- Case fusionnée : autant de mailles qu'elle couvre.
- Refusé : une seule couleur, plus de 8, plus de 200 cases de côté.
- Essayé avec un tableau écrit comme celui de Google Sheets, **pas encore avec une vraie copie**. Il faut un clavier : pas au téléphone.
  Excel donne ses couleurs autrement : non lues.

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
  (`joins`), et centrées : leur devant et leur dos se répondent, et les deux manches sont pareilles. Il y a deux façons de
  centrer, un motif au milieu de la manche ou le milieu entre deux motifs : l'outil prend celle qui prolonge le mieux le motif
  du corps au-dessus du dessous de bras (voir « Raccord en largeur des manches cousues ») ;
- les devants d'un gilet sont au même rang du motif que le dos le long du côté ; la couture d'épaule, où les rangs se touchent bout à
  bout, ne sert que s'il n'y a pas d'autre couture ;
- une pièce qui part des mailles d'une autre en prolonge le motif : second côté du devant, manches d'un raglan, pied d'une
  chaussette. À plat, si elle part de plusieurs pièces, c'est celle qui lui donne ses deux bords : le haut d'un devant à poche suit
  le devant, et le fond de poche se cale sur lui. Les manches réunies par un empiècement se calent sur lui. Là où les nombres de mailles ne le permettent pas, le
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

### Jacquard ou intarsia

« Technique » se choisit à la pose et vaut pour **toutes les couleurs de la pièce** (`Piece.intarsia`) : poser un second motif en
jacquard remet la pièce en jacquard. Les mailles et le diagramme sont les mêmes ; en intarsia (`src/model/intarsia.ts`) :

- chaque plage de couleur a sa pelote ; un fil ne passe derrière les autres que sur 3 mailles au plus (`PASSED`), au-delà c'est
  une autre pelote ;
- la pose dit le plus grand nombre de pelotes à la fois et le rang où il est atteint, et la façon de faire en rond ;
- **pelotes à préparer** (`traceBobbins`) : chaque pelote est suivie de rang en rang ; une plage continue celle du même fil qu'elle touche
  au rang d'avant (à 3 mailles près), même après 4 rangs d'attente, sinon elle en commence une. Le volet « Fil » donne leur nombre et la
  longueur de chacune, deux bouts de 15 cm compris (`bobbinLengths`, même estimation que « Fil à prévoir »), sans fil tendu derrière ;
- **en rond** (`workBack`) : du premier au dernier tour à plusieurs pelotes, un tour sur deux se fait sur l'envers, relié au début du tour par
  un jeté tricoté avec la dernière maille. Le patron et le diagramme restent vus de l'endroit ; le numéro de ces tours passe à gauche,
  et le suivi donne leurs mailles à rebours, telles qu'elles se font sur l'envers. Les augmentations et autres points sans équivalent
  sur l'envers doivent tomber sur l'endroit : au besoin les allers-retours commencent un tour plus tôt, sinon le volet « Fil » conseille
  de tricoter à plat ou en jacquard ;
- le suivi donne les pelotes du rang, dans l'ordre où on les prend, et rappelle de croiser les fils ;
- les fils flottants et les rangs à plus de deux couleurs ne sont plus signalés dans la fenêtre.

Dans un patron lu, la technique est reconnue d'après ce qu'il en dit (`src/text/technique.ts`, `doc/PDF.md`).

Non fait : les rangs raccourcis au milieu d'un motif en rond.

### Tricot double

Deux épaisseurs tricotées ensemble, le dos en miroir et en couleurs inversées ou avec son propre motif, à plat ou en rond (2026-12-25). **Une maille du patron
vaut une paire** : elle-même sur l'avant, et derrière elle la maille du dos dans l'autre fil (`src/model/double.ts`). Le modèle, le
diagramme, les diminutions, l'édition et la 3D restent donc ceux d'un tricot ordinaire ; seuls changent :

- **Création** : « Tricot : double, réversible » dans « Nouveau… », pour le rectangle, le bonnet, le bandeau, le tour de cou, l'écharpe, la
  couverture, les mitaines, les moufles et les deux chaussettes (`Base.reversible`) : deux fils, tout en jersey, sans côtes ni bordure (`src/base/reversible.ts`).
- **Mitaines et moufles** (`src/base/hands.ts`, 2026-12-26) : le poignet garde sa hauteur, en jersey ; il ne serre donc pas, et c'est dit dans les notes, comme
  l'intérieur un peu plus étroit. Mailles du pouce mises en attente, montées et relevées par paires ; bout greffé face par face, le dedans d'abord.
  En 3D, au creux du pouce et au bout, quelques mailles des deux faces se traversent (17 au plus, sur 1 000 à 4 000).
- **Chaussettes** (`src/base/sock.ts`, 2026-12-29) : mêmes comptes de mailles qu'en simple. Jambe en jersey, qui ne serre pas ; talon à rabat sans ses mailles glissées de renfort,
  seule la première paire de chaque rang est glissée ; bords et coins relevés par paires ; fil de récupération et grafting face par face. Rien n'est changé au tour (90 % du pied) :
  à essayer en tricotant. En 3D, portées : 2 à 6 mailles des deux faces se traversent, 47 sous le pied en « Homme grande » de haut en bas (`outils_mailleur/volume/epaisseurs.ts`).
- **Pose** : technique « tricot double ». Une pièce déjà double garde ses deux fils, quelles que soient les couleurs du motif ; une pièce simple
  le devient. Plus de deux couleurs : refusé. Des côtes déjà là restent, et c'est signalé.
- **Un motif par face** (2026-12-29) : à la pose, « Face » : les deux (dos en négatif), l'avant seulement, le dos seulement ; la face laissée garde ses mailles.
  Poser un motif sur l'avant, puis un autre sur le dos. Au dos, le motif se place comme on le voit de ce côté ; son dessin est dans le fil principal, sur un fond du second fil.
  Là où les deux faces ont la même couleur, la paire est d'un seul fil, écrite « 3 m. end. en B/B » (avant/dos) dans le modèle comme dans le texte ; l'autre fil passe entre les
  épaisseurs et compte dans « Fil à prévoir ». Une paire ordinaire garde son écriture d'un seul nom : les patrons d'avant ne changent pas. Recolorer des mailles
  de l'avant ne touche plus au dos dès qu'une paire d'un seul fil existe dans la pièce.
- **Dos** : bouton « Dos » du diagramme et du tricot, à plat ou en volume (`src/chart/back.ts`, `backYarns`, `src/render/twofold.ts`). Il se regarde ; les
  modifications se font sur l'avant. Les exports donnent la face montrée (`_dos` dans le nom du fichier) ; l'impression donne les deux.
- **Suivi** : chaque sorte de maille du rang est détaillée (`src/web/double_text.ts`), dans l'ordre où la paire se présente : la maille de l'avant
  d'abord sur l'endroit, celle du dos d'abord sur l'envers. Diminution : remettre côte à côte les mailles de chaque face, puis diminuer sur chacune.
- **Montage, lisières, fin** : montage les deux fils ensemble ; première et dernière paire de chaque rang à plat tricotées avec les deux fils ;
  chaque paire rabattue comme une seule maille. C'est dit dans les notes et le suivi, pas dessiné.
- **Fil** : chaque paire compte une maille de chaque fil, sans fil flottant, ou deux du même.

Non fait : modifier les mailles depuis le dos (poser un motif « le dos seulement »), pulls à la création, lecture d'un patron de tricot double.

### Raccord en largeur des manches cousues

Code : `src/motif/seams.ts` (`jumpAcross`), choix dans `planGarment`. Une seule chose est libre, la colonne où commence le motif de la
manche ; les largeurs et les diminutions viennent du patron.

- **Impossible tout le long** : au-dessus du dessous de bras, corps et manche diminuent à des rythmes différents, et la colonne qui
  touche la couture change tous les deux rangs environ. En moyenne sur toute la couture, le motif saute d'un quart de sa largeur,
  comme au hasard ; la meilleure des colonnes n'y gagne que 10 % au plus. Le haut de la tête coud des mailles à des rangs : aucune colonne à
  comparer.
- **Un seul côté juste** (le dos, par exemple) : l'autre s'écarte d'autant, et la manche n'est plus symétrique. Écarté.
- **Règle** : garder la manche centrée et, des deux façons, prendre celle qui saute le moins sur les huit rangs qui suivent les
  rabats du dessous de bras, devant et dos ensemble : là, les rangs des deux pièces se suivent encore. À égalité, rien ne change.

Colonnes sautées à la couture, en moyenne, avant puis après (2026-12-24 ; pull de base, 11 tailles et 3 échantillons, soit 33 pulls ; deux vrais
patrons cousus, 4 tailles chacun) :

| Largeur du motif | Pulls de base, 8 rangs | Vrais patrons, 8 rangs | Pulls de base, toute la couture |
|---|---|---|---|
| 6 m. | 1,5 → 1,3 | 1,4 → 1,5 | 1,5 → 1,5 |
| 12 m. | 2,8 → 2,0 | 2,9 → 2,5 | 3,1 → 3,0 |
| 16 m. | 4,4 → 2,4 | 4,1 → 3,9 | 4,0 → 4,0 |
| 24 m. | 7,0 → 3,4 | 5,5 → 4,8 | 5,0 → 5,8 |
| 30 m. | 8,9 → 4,1 | 9,1 → 4,7 | 7,3 → 7,3 |

Le gain se voit sur les grands motifs et près du dessous de bras seulement ; à moins de 10 mailles, il est faible, et parfois
nul ou négatif sur un vrai patron.

## Fil à prévoir

Le volet « Fil », à droite, donne la longueur de chaque couleur pour tout l'ouvrage (`src/app/yardage.ts`). Le fil qui passe
derrière les mailles d'une autre couleur est compté, à une largeur de maille par maille passée ; au-delà de 10 cm, il est supposé
coupé. C'est une estimation d'après l'échantillon des notes ; sans échantillon, le volet compte les mailles.

## Écriture du patron

`paintStitches` détache les rangs touchés (`detach`), les recolore, puis les écrit court : motif répété sur le rang
(`*…* jusqu'à la fin`), rangs repris (« Répéter les rangs 11 à 18 »). Un ouvrage dont chaque rang change de largeur ne se replie
pas : raglan en grande taille couvert d'un motif, texte de 6 à 124 Ko.

Temps mesurés (2026-12-24) : dos d'un pull en grande taille 1,5 s, couverture de 308 × 541 mailles 3,9 s.
