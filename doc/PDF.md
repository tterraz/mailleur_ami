# Lecture d'un patron en PDF (TP)

Code : `src/pdf/` (texte du PDF), `src/text/prose.ts` (lecture d'un patron publié ; tournures dans `prose_lexicon.ts`,
longueurs et pièces réunies dans `prose_rows.ts`, chaussettes dans `prose_heel.ts`, points définis
puis cités dans `prose_stitches.ts`, bordures dans `prose_edges.ts`, construction d'un vêtement dans `prose_shape.ts` (tournures
dans `prose_shape_lexicon.ts`), panneaux et diagrammes écrits dans `prose_panel.ts` (tournures dans `prose_panel_lexicon.ts`,
bandes d'un rang dans `panel.ts`), encolures à deux pelotes dans `prose_halves.ts` (tournures dans `prose_halves_lexicon.ts`,
rangs des deux côtés dans `halves.ts`, rangs à trous dans `holes.ts`), col relié et coutures dans `prose_seams.ts` (tournures dans
`prose_seams_lexicon.ts`, bords découpés dans `seams.ts`), bordure de châle dans `prose_border.ts` (tournures dans
`prose_border_lexicon.ts`), encolure un côté après l'autre dans `prose_sides.ts`, emmanchures et épaules à plat dans
`prose_ends.ts` (tournures dans `prose_sides_lexicon.ts` et `prose_ends_lexicon.ts`), fils et motif répété dans `prose_yarns.ts`, rangs
annoncés ensemble dans `prose_groups.ts` (tournures des deux dans `prose_yarns_lexicon.ts`), bords façonnés pendant que le motif
continue dans `prose_along.ts` (tournures dans `prose_along_lexicon.ts`), patrons de marques françaises dans `house.ts`,
`prose_steps.ts`, `prose_bands.ts`, `prose_walk.ts`, `prose_trims.ts` et `prose_graft.ts`, notation de Knitting Fever (NORO) dans `noro.ts`, rangs nommés dans `prose_named.ts`, raglan en rond décrit par ses parties dans `prose_raglan.ts` (tournures dans `prose_raglan_lexicon.ts`), ourlets et rabattage en i-cord dans `prose_hem.ts`, tours et jacquard d'un tricot en rond dans `prose_ring.ts` et `prose_colour.ts` (couleurs nommées : `yarn_colours.ts`), empiècement rond dans `prose_yoke.ts`, raglan de bas en haut (diminutions à des marqueurs) dans `prose_marks.ts`, motif formé par ses premiers rangs et rangs en partie dans le motif dans `prose_pattern.ts` (tournures, avec celles du pouce, dans `prose_pattern_lexicon.ts`), pouce d'une moufle dans `prose_thumb.ts`, passages entre étoiles repris dans `prose_given.ts`, pull de haut en bas commencé à plat dans `prose_topdown.ts`, tours comptés depuis un marqueur dans `prose_flow.ts` (fil des points : `flow.ts`) et encolure en V dans `prose_vneck.ts` (tournures des deux dans `prose_flow_lexicon.ts`), façons de faire au choix dans `prose_ways.ts` et col châle dans `prose_shawl.ts` (tournures dans `prose_ways_lexicon.ts` et `prose_shawl_lexicon.ts`), bas séparé en deux dans `prose_split.ts` (tournures dans `prose_split_lexicon.ts`) (tournures dans `prose_steps_lexicon.ts`, `prose_walk_lexicon.ts` et `prose_trims_lexicon.ts`), tailles dans `prose_sizes.ts`, mise en forme d'un rang dans `prose_line.ts`, rangs construits dans
`row_tools.ts`), `src/text/phrases.ts` (traductions),
`src/web/pdf.ts` (affichage), `src/web/translate.ts` et `phrase_book.ts` (fenêtre et mémoire des traductions).
Tests : `tests/pdf.test.ts`, `tests/prose_rows.test.ts`, `tests/prose_heel.test.ts`, `tests/prose_lengths.test.ts`, `tests/prose_stitches.test.ts`,
`tests/prose_edges.test.ts`, `tests/prose_shape.test.ts`, `tests/prose_panel.test.ts`, `tests/prose_halves.test.ts`, `tests/prose_seams.test.ts`, `tests/prose_border.test.ts`, `tests/prose_sides.test.ts`, `tests/prose_yarns.test.ts`, `tests/prose_along.test.ts`, `tests/prose_flat.test.ts`, `tests/prose_picot.test.ts`, `tests/prose_ends.test.ts`, `tests/house.test.ts`, `tests/prose_trims.test.ts`, `tests/prose_walk.test.ts`, `tests/double.test.ts`, `tests/prose_graft.test.ts`, `tests/noro.test.ts`, `tests/prose_named.test.ts`, `tests/prose_raglan.test.ts`, `tests/prose_yoke.test.ts`, `tests/prose_marks.test.ts`, `tests/prose_topdown.test.ts`, `tests/prose_pattern.test.ts`, `tests/prose_split.test.ts`, `tests/prose_flow.test.ts`, `tests/prose_ways.test.ts`, `tests/phrases.test.ts`, scénarios `tests/ui/pdf.ui.ts` et `phrases.ui.ts`, sur des PDF fabriqués (`tests/pdf_maker.ts`) : les vrais
patrons restent hors du dépôt (`patrons_pdf/`).

## Décision D7 (révisée le 2026-12-22)

**Tout en local, par des règles ; aucun service extérieur, rien n'est envoyé.** Une première version faisait lire le PDF
par Claude ; elle a été retirée le même jour, sans avoir servi, à la demande de l'utilisateur. Un petit modèle de langue
local pourra être essayé plus tard, phrase par phrase, si les règles ne suffisent pas.

Seule bibliothèque ajoutée : **pdf.js** (Mozilla, licence Apache 2.0, notice en tête de la page), qui rend les morceaux de
texte et leur position. Elle est dans la page construite (1,9 Mo au lieu de 0,1) et marche hors ligne.

## Usage

Ouvrir ou déposer le PDF dans l'application. Le patron lu s'affiche avec son diagramme ; l'onglet PDF montre le fichier,
l'onglet Original le texte extrait. Dans « Contrôle » :

- **rouge** : passage à traduire, ou compte faux ;
- **violet** : choix fait par l'outil, à vérifier (longueur convertie en rangs, mailles relevées…) ;
- **« phrases traduites »** : tes traductions employées dans ce patron ;
- **« phrases sans instruction reconnue »** : ce que l'outil a laissé de côté ; à parcourir, une consigne a pu y rester.

Un clic montre la page du PDF. « Rangs pour 10 cm », dans l'en-tête, remplace l'échantillon du patron et refait les
conversions. Changer la taille ou l'échantillon relit le patron ; s'il était modifié, la relecture est un nouvel ouvrage et le modifié
reste (`doc/APPLICATION.md`, « Mes ouvrages »).

## Traduire une phrase

« Traduire… », sous une remarque ou une phrase laissée de côté, ouvre une fenêtre : écrire la même chose dans la forme que
lit l'outil (`doc/TEXTE.md`, exemples dans la fenêtre), **dans la langue du patron**, une instruction par ligne.
« ### Nom » nomme la pièce qui commence ensuite. « Pas une instruction » laisse la phrase de côté.

- Une traduction n'est retenue que si l'outil la comprend ; sinon la fenêtre dit pourquoi. Elle passe avant les règles :
  elle peut aussi corriger une remarque violette (conversion en rangs, par exemple).
- Elle sert pour toute phrase identique, dans ce patron et les suivants. **Si seuls les nombres diffèrent** (autre taille),
  ceux de la traduction qui figurent aussi dans la phrase suivent, et une remarque violette donne le texte employé, les
  nombres remplacés et ceux qui n'ont pas de place dans la traduction. Un nombre calculé par toi (« répéter 22 fois ») ne
  peut pas suivre : traduire la phrase de nouveau dans cette taille. Les nombres d'une abréviation (`k2tog`) ne changent pas.
- Elles sont gardées dans le navigateur, à part des patrons. « Exporter → Traductions (JSON) » en fait un fichier ; le
  rouvrir les ajoute, sans remplacer celles déjà données.
- Traduire relit le patron : s'il était modifié, la relecture est un nouvel ouvrage, sans les modifications. Traduire d'abord,
  modifier ensuite. Annuler ne retire pas la traduction de la mémoire : « Oublier la traduction » le fait.

Exemple, pour « jusqu'à 34 cm, en même temps diminuer tous les 15 tours, 7 fois » (cette tournure-là est maintenant lue sans
traduction) :

```
Rep rounds 1-2 6 more times.
Round 15: sl2 wyib, k1, k2tog, k to last 3 sts, skp, k1.
Rep rounds 1-15 6 more times.
Rep rounds 1-2 8 more times.
```

## Texte du PDF (`src/pdf/`)

`layout.ts` ne connaît que des morceaux de texte placés : lignes, colonnes, en-têtes et pieds de page retirés (dans les
marges seulement), paragraphes, titres (taille ou police). `extract.ts` en fait un texte d'un paragraphe par ligne, titres
en `###`, avec la page de chaque ligne. Titres écrits deux fois au même endroit ou à lettres espacées, mots coupés en fin de
ligne et phrases qui passent d'une colonne à l'autre sont recollés.

Un grand titre à la hauteur des lignes de la colonne voisine reste dans sa colonne (`shared` : la hauteur commune à deux morceaux
est celle du plus petit quand l'autre fait plus du double) ; sinon la ligne semble traverser la page, la coupe en bandes, et les
phrases des deux colonnes se mêlent. Les mots d'un titre à lettres espacées sont retrouvés dans le même texte écrit ailleurs
(sommaire). Flèche (« --> »), trait et compte de mailles sans point commencent ou finissent un paragraphe ; une même longue ligne au
bord de trois pages est un pied de page, quelle que soit sa hauteur.

## Diagrammes en image (`src/pdf/drawn.ts`)

Un diagramme collé en image dans le PDF est lu, dans la page, sans service extérieur ni bibliothèque de plus :

- `images.ts` : images de la page et leur place ; décodées seulement si le patron parle d'un diagramme (~0,2 s par photo),
  écartées si elles ont peu de blanc ; `bitmap.ts` : niveaux de gris, pixels colorés à part ;
- `grid.ts` : traits réguliers, cases, cases réunies par un symbole large ;
- `glyph.ts` : symbole reconnu à sa **forme**, avec son sens habituel : case vide ou barre (endroit), point ou tiret (envers),
  rond (jeté), « / » (2 m. ens.), « \ » (ssk), « V » (glissée), flèche (double diminution, sk2p), arc (rabattue), croisement de
  2n mailles, rond sur deux cases (jeté double), case foncée (pas de maille) ;
- `drawn.ts` : rangs de bas en haut ; endroit si le numéro est à droite, envers s'il est à gauche ; motif entre deux traits de
  couleur. **La légende n'est pas lue**, sauf un point : une ligne à côté de la case vide (« Knit ») veut dire le même geste sur
  les deux faces, deux lignes (« RS: Knit », « WS: Purl ») un geste inversé sur l'envers. Case grise : pas de maille si tous les
  rangs s'enchaînent alors, sinon non reconnue.

**Symboles inconnus** (`src/text/symbols.ts`) : chacun reçoit un nom, écrit dans les rangs (« [? S1] », « [? S1 WS x3] » : trois fois, sur
l'envers), et son dessin, réduit à 12 points par case, est écrit une fois (« ### Symboles des diagrammes : S1 w0c3… »). Le bouton
« Symboles… » du volet Contrôle montre ces dessins et demande leur sens : un point vu de l'endroit, ou « pas de maille ». Le sens est
retenu avec les traductions (même fichier d'export, phrase « [? w0c3…] ») et vaut pour les autres patrons : deux dessins sont le même
symbole si leurs points se recouvrent à deux points près (`sameSign`). Il s'applique à la lecture, sans changer le texte tiré du PDF. Sans
sens, ou si le point n'a pas d'équivalent sur l'envers, le rang se lit « [? 1] » (une case) et reste à traduire.

Le diagramme est ajouté à la fin du texte (« ### Drawn chart: … », un rang par ligne) et se cite comme un diagramme écrit.
Si le patron donne aussi le texte, les deux sont rapprochés par leurs rangs, quels que soient leurs titres (`drawn_rows.ts`) :
le texte est gardé et les rangs différents signalés ; le dessin remplace un rang écrit non compris, et prend la suite quand un
rang écrit ne tombe pas juste et que le rang dessiné, si (violet).

**Jacquard** (`coloured.ts`) : une grille dont presque toutes les cases sont d'une couleur unie, avec deux à douze teintes dont une
vive. Les teintes, communes à tous les diagrammes du patron, s'appellent C1, C2… (« ### Chart colours: C1 #9d9f92, … ») ; tout est
en jersey. À la lecture, chaque teinte est rapprochée d'un fil par la couleur que nomme la liste du matériel (« Dark Blue (B) ») :
remarque violette à relire, et le fil prend la couleur du dessin. Sans fil ressemblant, la teinte garde son nom.

**Jacquard en tracés** (`paths.ts`, `traced.ts`) : un rectangle de couleur par maille, des traits pour les autres points. Les cases
de même taille qui se touchent font la grille (3 colonnes et 4 rangs au moins) ; elle n'est gardée que si des numéros de rangs se
suivent à côté, et s'il n'y a pas de texte dans ses cases. Numéros d'un seul côté : en rond ; impairs à droite et pairs à gauche : à
plat. Une case absente n'est pas une maille ; une case blanche non plus, si les rangs ne s'enchaînent qu'ainsi. La légende (cases
pareilles, leur nom à droite) donne le sens des symboles et le nom des fils, écrit après la couleur : « C1 #1a3380 (MC) ». Un symbole
qui n'y est pas est laissé à nommer, comme dans une image. Tests : `tests/pdf_traced.test.ts`.

**Diagrammes de points en tracés ou en police de symboles** (`ruled.ts`), avec ou sans texte à côté :

- `paths.ts` donne les encres de la page : traits, formes, et contours des lettres (une police de symboles se lit comme un dessin) ;
- `lattice.ts` : treillis de cases d'après les traits droits dont les deux bouts en touchent d'autres ; contour en escalier et cases
  réunies compris, crochet « Repeat » accroché sous la grille écarté ;
- `paint.ts` redessine chaque case en pixels ; le symbole est cherché **dans la légende**, sinon à sa forme habituelle (`shapeOf`) ;
- **la légende est lue** (`src/text/caption.ts`) : une case seule et le texte à côté (« k on RS; p on WS », « sl 1, k2tog, psso »,
  « no stitch »…), ou deux colonnes « Right side / Wrong side ». Une page sans légende prend celles des autres. Deux échelles sont
  essayées (symbole de la même taille, ou agrandi avec sa case) ; deux dessins sont le même si moins de 20 % de leur encre diffère
  (`unlike` : mesuré 16 % au plus pour le même, 21 % au moins entre voisins) ;
- numéros des rangs : de un en un ou de deux en deux, gardés tels quels dans le texte. Un rang absent se tricote comme les mailles se
  présentent, un jeté comptant pour une maille endroit ;
- pas un diagramme : moins de 60 % de cases comprises (95 % sans numéros, avec deux symboles de légende au moins), cases plus de
  deux fois plus longues que larges (tableau de tailles), ou grille vide.

Ces symboles et ces numéros sont retirés du texte de la page. Vérifié sur un livret de dentelle du commerce (14 diagrammes ; les
sept rangs aussi écrits en toutes lettres sont identiques). Le patron cite un tel diagramme par « Work Rows 1-12 of Leaf chart 6 times », « Work Chart A
once », « Tricoter les rangs 1 à 12 du diagramme A 6 fois » (`chartRun`, sur toutes les mailles de la pièce).

Tests : `tests/pdf_charts.test.ts`, `tests/pdf_ruled.test.ts` (tracés inventés ; `tests/pdf/feuille.pdf`, police de symboles, composé avec LaTeX), `tests/symbols.test.ts`, `tests/ui/symboles.ui.ts`, `tests/prose_yoke.test.ts` (jacquard), sur des diagrammes dessinés par `tests/chart_maker.ts`.

## Lecture (`src/text/prose.ts`)

`readProse` étend la lecture des rangs (`doc/TEXTE.md`). Elle sert aux PDF et aux textes sans titre `#` (l'outil en écrit
toujours un). Chaque phrase est lue, signalée « à traduire », ou laissée de côté. Règles ajoutées, en français et en
anglais :

- échantillon ; longueurs → rangs ; s'il manque les rangs, 4/3 du nombre de mailles, signalé ; il devient une note du patron lu
  (« Échantillon : 20 m. et 28 rangs = 10 cm. »), d'où le tricot en 3D tire la taille du corps ;
- côtes, jersey, point mousse « sur 12 cm » ou « jusqu'à ce que le travail mesure 20 cm » ;
- mailles relevées après une pièce finie : pièce à part, non reliée au bord, sauf les cas ci-dessous (col, emmanchure, bordure) ;
- « il y a maintenant 120 m » : compte vérifié, erreur s'il diffère ;
- **rang qui réunit des pièces** (« tricoter les mailles de l'épaule gauche, monter 2 m., continuer sur les m. du dos… ») :
  la pièce nouvelle part de leurs aiguilles, dans l'ordre, marqueurs compris ; « jusqu'à la fin du rang » y veut dire
  jusqu'à la fin de la pièce en cours. Une pièce est reconnue par les mots de son titre. Si l'une manque, rien n'est
  réuni : le rang est à traduire et la suite repart du nombre annoncé ;
- **« en même temps, diminuer tous les 15 tours, 7 fois, comme suit… »** : rangs écrits un à un, puis regroupés en
  répétitions ; les tours se comptent depuis le début de la pièce ; erreur si les fois demandées ne tiennent pas dans la
  hauteur. Les autres « en même temps » sont signalés, non lus ;
- « 2 m. ensemble au hasard dans le dernier rang » : placé un peu avant le milieu, à vérifier ;
- **grosseurs de fil** (« Weight: (Fingering)(DK)(Worsted) », une parenthèse de nombres chacune) : choix « Fil » en haut de
  la page, première par défaut.

**Chaussettes** (`prose_heel.ts`) :

- « tricoté à plat sur 20 m. » au milieu d'un tricot en rond : le talon devient une **pièce à plat** ; les autres mailles
  attendent sur la pièce d'avant ;
- « relever 10 m. le long du côté gauche du talon », « tricoter les 20 m. du dessus du pied », « relever… côté droit, puis
  tricoter 6 m. du talon » : la suite est une **pièce en rond** qui part de ces mailles et de ces bords (rangs du rabat
  seulement). Son premier tour, « le tour où l'on relève », est écrit entier : la moitié du talon qui le précède y a un
  rang de plus que dans le patron ;
- repères nommés (« PM… (LSP) », « K to 3 sts before LSP ») : marqueurs, glissés où les points y arrivent ; « début du
  tour » : fixe le départ de la pièce ;
- « the final two … will end at p2tog/ssk », « for the final repeat of row 4: … », « rejoin with the instep sts » ;
- « to last st on needle » dans un motif répété une fois par aiguille : un marqueur entre les aiguilles ;
- « 1” de moins que la longueur voulue » : longueur du pied prise dans le tableau des tailles, comptée depuis le dessous du
  talon ou depuis la pointe. Sans tableau, ou pour la jambe : longueur au choix (plus bas) ;
- maille dédoublée (« DS ») : simple maille glissée, sans le jeté qui la double.

**Points définis une fois, puis cités** (`prose_stitches.ts`) :

- section « Points employés » (« Stitch patterns ») : un nom, un nombre de mailles (« sur 18 m. », « divisible par 4 + 2 »),
  ses rangs (« 1er rg - 3ème et 5ème rgs », « et tous les rgs pairs », « 9ème rg : reprendre au 1er rg ») ;
- « tricoter point torsadé », « continuer point d'astrakan » : le point est tricoté jusqu'à la hauteur donnée ensuite
  (« à 49 cm (88 rgs) de hauteur totale, rabattre… ») ; les rangs entre parenthèses priment sur l'échantillon. La hauteur
  compte le rang de relevé. Erreur si le nombre de mailles ne convient pas au point, si un de ses rangs n'est pas lu, ou si
  la hauteur n'est jamais donnée ;
- **« comme elles se présentent »** : calculé d'après le rang d'avant (`asTheyAppear`). Les rangs sans point précisé
  (« tricoter 3 rgs ») sont tricotés ainsi, à vérifier ;
- « le long d'un grand côté…, relever 80 m. » : pièce reliée au bord droit de la bordure ; « 2ème grand côté » :
  au bord gauche. Le patron ne dit pas lequel : à vérifier ;
- « 12 m. croisées à droite (= glisser 6 m…) », « 3 m. dans 1 m. », « toutes les m. ensemble 2 par 2 ».

**Bordures** (`prose_edges.ts` ; modèle : `beside`, `doc/ASSEMBLAGE.md`) :

- « monter 3 m., relever 34 m. sur les 34 m. les plus à droite du rang de montage du dos… i-cord » : pièce « … (i-cord) »,
  une maille du dos prise à chaque tour ; « relever 34 m. le long de l'i-cord » : l'épaule part de son bord libre ;
- « relever 1 m. sur chaque m. le long de… » : seulement pour un gilet tricoté de haut en
  bas dont le corps réunit deux épaules et un dos. Une maille par rang des devants, une par maille de l'encolure ; les
  bouts des i-cord ne sont pas comptés. Violet, avec le détail du compte ;
- « répéter les rangs 1 et 2 tout le long du bord, jusqu'à ce qu'il reste 1 m. relevée » : bande écrite en entier ;
- **boutonnières** : la section qui les décrit est posée dans la bande. La première à la hauteur donnée depuis le bas, la
  dernière au niveau de la dernière augmentation de l'encolure, les autres réparties. Si un de leurs rangs n'est pas compris,
  aucune n'est posée et une erreur le dit ;
- un rang de la bande qui ne décrit pas toutes ses mailles (une de moins) est complété d'après son motif : violet. Cas réel :
  le Scarlet Cardigan anglais, où la version française a la maille ;
- **manche** (« relever 100 m. autour de l'emmanchure ») : reliée si le corps réunit devant et dos en montant des mailles
  entre eux. Elle part du dessous du bras : mailles montées, bord du devant, bord du dos, réparties selon les rangs. Violet,
  avec le détail (Scarlet Cardigan : 0,62 à 0,67 maille par rang selon la taille, le patron dit 2 pour 3). Hors de 0,5 à
  1 maille par rang, ou sans ces mailles montées : pièce à part. Une seule manche est écrite.

**Construction d'un vêtement** (`prose_shape.ts`), en français et en anglais :

- **tailles** : ligne « Sizes: … », sinon nommées ailleurs (« To fit XS/S (M-L) », « S (M) L »), sinon comptées d'après les
  nombres du patron (violet). Valeurs en plusieurs groupes (« (67;69) [65;67] {71} ») ; « inc 1 (dec 1, inc 0) » ; « Sizes L and XL
  only: … » jusqu'à « All sizes: » ;
- **rangs** : « 1st row:(RS). K1. PM. K2. » (points entre les mailles), plusieurs rangs dans un paragraphe, « 2nd and alt
  rows: Purl. » (rangs écrits entre ceux du patron), « Rep from * twice more, then from * to ** once », « As 5th row » ;
- « rep last 2 rnds 15 times more », « … until there are 60 sts », « … until piece measures 3”, end with WS row » ;
- « work even », « continuer tout droit », depuis le début ou depuis la séparation des manches ;
- augmentations et diminutions réparties, ou de chaque côté tous les n rangs : places choisies par l'outil (violet) ;
- **passage en rond** (« Cast on 16 sts. Join to beg working in rnds. ») : pièce nouvelle qui part de l'aiguille de la
  précédente ; « place marker for beg of rnd » avant le premier rang : pièce en rond ;
- **manches en attente** : laissées dans le tour, reprises avec les mailles relevées sous le bras. Une seule est écrite ;
- pull de bas en haut : « rabattez 4 m de chaque côté du corps », « 2 m avant le marqueur et 2 m après », « de la même manière
  pour la deuxième manche » (copie) ;
- **tour qui réunit corps et manches**, chaque nombre suivi du nom de sa pièce : accepté seulement si les nombres tombent
  juste ; sinon erreur, et la suite repart du nombre de mailles annoncé ;
- point annoncé sans hauteur (« continuer en jersey ») : gardé pour le « tricotez 12 tours » qui suit ; s'il introduit des
  rangs écrits, laissé de côté ; si rien ne vient, à traduire.

**Panneaux et diagrammes écrits rang par rang** (`prose_panel.ts`), en français et en anglais :

- **définition** n'importe où dans le patron, même après les rangs qui la citent : « Rope panel: over 10 sts », « mult of 13 sts
  plus 6 », « Written instructions for Chart 1 », puis ses rangs (« same as Row 2 », « Row 2 and all even rows ») ;
- **croisement nommé par le patron** (« BACK CROSS (BC) over 6 sts: sl 3 sts to cn… ») : employé partout ;
- **rang qui pose les panneaux** : « K2 (edge sts), PM, P11, PM, work Row 1 of Rope panel over center 10 sts… ». Ensuite « work
  even in pats » continue chaque motif à son rang, et les augmentations ou diminutions se font après la lisière, dans la
  bande unie ; refusé si un motif touche la lisière ;
- **rang qui cite un diagramme** : « K1, [Row 5, P2] - 2x, Row 5, K3 ». La largeur du diagramme se déduit des mailles du rang ;
  à chaque répétition elle est recalculée (motif qui s'élargit), et la lecture s'arrête au premier rang qui ne tombe pas juste.
  Des rangs déjà écrits à la mise en place sous le même numéro ne sont pas refaits (violet) ;
- un rang de panneau non compris est **une seule erreur, à sa ligne**, à traduire une fois (« Row 9: … ») ; en attendant il est
  tricoté comme les mailles se présentent, pour garder les comptes ;
- titre du panneau faux (« over 30 sts » pour des rangs de 32) : violet si les rangs tombent juste, erreur sinon ;
- **rangs à trous** (`holes.ts`, en anglais) : mailles rabattues au milieu du rang, la dernière reprise avec la suivante, puis remontées au rang d'après.
  Le rang suivant doit rendre la largeur du panneau, ce qui ne laisse qu'une lecture. Deux fautes de fin de rang sont corrigées (violet) : une maille
  simple de trop après le dernier rabat, et des « dernières mailles » qui comptent celles que l'on vient de monter ;
- **compte donné une seule fois** dans une ligne dont les autres nombres vont par taille : il vaut pour la première ; s'il ne va pas à une autre, violet ;
- « work same as for Back until… » : les premiers rangs de la pièce citée, panneaux compris (violet) ;
- liste de tailles où il manque **une** valeur (« 4 (4, 4, 4, 6) » pour six tailles, à partir de cinq tailles) : complétée (violet), au lieu
  de perdre la phrase. Alignée sur la première ou sur la dernière taille, la liste donne deux valeurs possibles :
  - égales : le doute ne change rien ;
  - différentes : celle que le texte désigne, s'il le peut (montage, intervalles : plus bas) ; sinon **la plus répétée dans la liste** (on
    oublie plutôt un nombre parmi des nombres égaux), et à égalité celle qu'on trouve en comptant depuis la première taille.
    Ici, 4 en cinquième taille. Le message donne la valeur prise, l'autre valeur possible, et demande de vérifier ;
  - deux valeurs manquantes ou plus : rien n'est supposé, la liste reste non lue.

**Col relevé et coutures** (`prose_collar.ts`, `prose_seams.ts`), en français et en anglais :

- **col** (« relever 63 m. le long de l'encolure du dos, puis 87 m. le long du devant », « 78 m. autour de l'encolure », bords
  nommés un à un) : la pièce part des bords de l'encolure, dans l'ordre où on les relève à partir de l'épaule droite ; une
  maille par maille au centre (rabattue ou en attente), le reste réparti sur les bords selon leur longueur : violet, avec le
  détail (« 14 + 33 + 16… ») ;
- col dont le patron se contredit : tous ses rangs sont compris, mais une répétition ne tombe pas juste sur les mailles à relever. L'outil en
  relève quelques-unes de plus (5 % au plus), sur le bord le plus long, si tout le col tombe alors juste : violet, `evened`. Sinon l'erreur reste ;
- dos d'un seul tenant (épaules rabattues au début des rangs, encolure droite au dernier) : connu comme une encolure ; col à plat
  commencé au milieu du dos : le dos est relevé en deux fois, une maille par maille ; « 13 sts down left neck », « 13 sts from
  holder », sans autre précision, sont du devant ;
- pull de haut en bas : montage du dos, bords des premiers rangs, mailles montées au milieu du devant ;
- le col reste une pièce à part (violet, comme avant) si l'encolure n'est pas connue, ou s'il faudrait moins d'une maille pour
  deux rangs (moins encore si l'échantillon a des rangs serrés : trois quarts de ce qui garderait la longueur du bord) ou plus de
  cinq pour quatre ; une somme fausse est signalée ;
- **coutures**, écrites en assemblages (« Couture : … ») : épaules (le côté 1 du devant va avec le côté 2 du dos), manches
  centrées sur l'épaule, que leur haut soit rabattu en une fois ou en tête façonnée (mailles rabattues sous le bras cousues
  ensemble, le reste réparti), côtés et dessous de manche, col à plat fermé en rond. Le bas de l'emmanchure vient de ses rabats,
  sinon du repère (« PM 8” down from shoulders ») ; sans eux, ou si une pièce manque, la phrase est laissée de côté ;
- une manche écrite une seule fois est cousue du côté gauche ; l'autre est identique.

**Rabattage ajouré** : « yo, bind off yo », « 1 jeté, rabattre le jeté » (point `yobo`, `MODELE.md`). « rep from * around, bind off rem
sts » : la répétition s'arrête quand il n'y a plus assez de mailles, le reste est rabattu (`body` de `prose_rows.ts`).

**Bordure de châle** (`prose_border.ts`), en français et en anglais :

- « CO 10 sts at the end… », « Knit 11 sts », les rangs de la bordure, « Continue to work edge until all sts are
  bound off » : la bordure part des mailles montées et d'une maille du châle, puis la dernière diminution d'un rang sur deux
  prend une ou plusieurs mailles du châle, de proche en proche ; ses propres mailles sont rabattues à la fin (violet, avec
  le détail : « 2 tous les 4 rangs, 150 fois ») ;
- elle est à gauche du châle (premier rang sur l'envers) si celui-ci finit par un rang endroit, à droite sinon ;
- rien n'est relié, et les phrases restent à traduire, si un rang ne tombe pas juste ou ne finit pas par une diminution ;
  s'il reste des mailles du châle, la remarque violette le dit.

**Encolures et épaules à deux pelotes** (`prose_halves.ts`), en français et en anglais :

- **rang de séparation** : « BO 5 sts, work to center 20 sts…, join a second ball; BO center 20 sts, work to end »,
  « rabattre les 23 m. centrales et continuer chaque côté séparément » ; mailles du centre rabattues ou en attente ;
- chaque côté devient une **pièce qui part des mailles ouvertes** de la première (« Back – side 1 », « Dos, côté 1 »),
  numérotée dans l'ordre de ce rang (violet) ;
- **rabats** à chaque bord d'encolure et d'épaule, l'un après l'autre ou « at same time » : au début du rang où le bord se
  présente ; « the next 3 shoulder edges » compte les bords des deux côtés ; « 2 x 3 m. tous les 2 rangs » ;
- diminutions d'une maille à l'encolure : sur l'endroit, à une maille du bord ;
- les motifs continuent dans leurs colonnes ; un croisement coupé par un bord est tricoté sans croiser ; un trou n'est fait
  que s'il tient en entier, hors de ce que le rang suivant peut rabattre, et jamais au rang de séparation : sinon ses mailles sont tricotées (violet) ;
- **centre rabattu qui ne donne pas le compte annoncé** de chaque côté : si les mailles que le patron vient de marquer le donnent, ce sont elles
  qui sont rabattues (violet) ; sinon le texte est gardé et le compte est en erreur ;
- contrôles : mailles de chaque côté annoncées, dernier rabat qui doit tout finir, et **tous les nombres de la phrase** doivent
  avoir servi, sinon elle est à traduire ;
- « every row », « on next 3 rows » : diminutions sur l'endroit et sur l'envers ; « at beg of next row » : le bord où ce rang commence ;
- non lu : bords d'emmanchure rabattus en même temps que l'encolure, « on foll 2 alt rows » sans répéter le nombre de mailles.

**Encolure un côté après l'autre** (`prose_sides.ts`), en français et en anglais :

- « K10, turn, leave rem 14 sts on a holder », « tricoter 10 m., tourner, mettre les 14 m. restantes en attente » : la pièce
  s'arrête avant ce rang ; chaque côté est une pièce qui part de ses mailles et commence par lui ;
- premier côté : les tournures des deux pelotes, « cont on these 10 sts only », ou des rangs écrits un à un ;
- reprise : « With RS facing, rejoin yarn to rem sts, BO center 4 sts, work to end », centre rabattu ou en attente, en une ou
  plusieurs phrases ; sans les mailles du centre, à traduire ;
- **« complete to match first side, reversing shaping »**, « en vis-à-vis », « en sens inverse » : ce qui a été fait aux bords du
  premier côté (`Split.log`) est refait au second. Un rabat se fait au début du rang où son bord se présente, donc un rang plus
  tard ; les motifs continuent dans leurs colonnes. Les points de rangs écrits un à un ne sont pas repris, seulement leurs
  bords (violet) ; un rang qui augmente ou diminue ailleurs qu'à un bord empêche la déduction : à traduire ;
- « rabattre les 4 m. centrales et continuer un côté à la fois », puis « terminer l'autre côté en vis-à-vis » : les deux côtés
  sont tricotés en même temps, la dernière phrase n'ajoute rien ;
- erreurs : second côté jamais décrit, côtés inégaux, compte annoncé faux.

**Fils** (`prose_yarns.ts`), en français et en anglais :

- « Row 1: With CB, knit », « Row 1 (RS), with B: … », « With MC, k 2 rows », « Change to B. », « K 2 rows in B », « Break A and join
  B. », « Avec la couleur A, … » : le fil vaut pour les rangs suivants, jusqu'au prochain. Un fil est écrit en une à trois
  capitales (« A », « MC », « CC1 »), ou « main color », « contrasting color », « couleur principale » ;
- le patron ne donne pas la couleur en chiffres : l'outil en choisit une par fil (violet, `yarn-colour`) ;
- à traduire : deux fils tricotés ensemble, « With B, rep rows 1-4 » ; pas lu : un nom de couleur sans lettres (« With White, »).

**Motif répété** : après « Rep rows 1-20 », « work even », « in pat », les bords et les deux côtés d'une encolure continuent les rangs
répétés, fils et points (violet, `pattern-on`) ; les points seulement si chaque rang est tout à l'endroit ou tout à l'envers, les
autres motifs suivent les mailles comme elles se présentent. Des rangs numérotés ou « 4 cm de jersey » arrêtent le motif.

**En même temps** (`prose_along.ts`), en français et en anglais, sur une pièce à plat :

- « Work 5 K rows, then pat rows 1-12 same as back », « at the same time inc 1 st each end of 4th row, then every 8th row 3 times » ;
  « Work in St st for 6 cm, inc 1 st each end of every 6th row 3 times » ; « en augmentant d'une m. de chaque côté tous les 6 rangs » ;
- les rangs se comptent depuis le début de la phrase, rangs mousse compris (ici, ils tombent alors tous sur l'endroit) ; l'augmentation
  ou la diminution est à une maille du bord (violet, `shaping`, avec les rangs) ;
- « 8th row and every foll 6th row 7 times » : 7 de plus, sauf si le compte annoncé en donne 7 en tout ;
- hauteur donnée trop courte : erreur ; motif autre que des rangs tout à l'endroit ou tout à l'envers : à traduire ;
- « pat rows 1-20 same as back », « work in pat as for back » : la pièce prend le motif répété de l'autre, fils compris.

« Knit every row until… » : point mousse. Des rangs lus après le rabattage de toutes les mailles sont retirés et signalés en erreur : la
phrase qui commence la pièce suivante n'a pas été comprise. « Pick up and K10 sts… – 58 sts » : une pièce de 58 mailles.

**Côté du premier rang** : « K 9 rows. Row 1 (RS): … » : les 9 rangs mousse commencent donc sur l'envers (violet, `first-side`).
« Beg with a RS row, work 6 rows in St st », « En commençant par un rang endroit, … » : l'instruction est lue, et le côté comparé à celui du calcul (violet s'il diffère).

**Rangs annoncés ensemble** (`prose_groups.ts`) : « Rows 1, 3 and 5: … Rows 2, 4 and 6: … », « 1st and 3rd rows », « Rangs 1 et 3 » :
chaque rang attend que les précédents soient décrits ; un rang jamais décrit est une erreur. « Rows 7-10: rep rows 1-4 » : chaque
rang reprend le sien, avec son fil.

**Emmanchures et épaules d'une pièce à plat** (`prose_ends.ts`), en français et en anglais :

- « BO 3 sts at beg of next 2 rows, 2 sts at beg of next 2 rows – 10 sts », « Dec 1 st each end of next row », « … of every RS
  row 3 times » ; refusé sur une pièce à panneaux ;
- « until armholes measure 19 cm » : compté depuis le premier rabat d'emmanchure ; « work same as back until armholes
  measure… » de même ; « until front measures same as back to shoulder » : rangs du dos avant ses épaules ;
- « Bind off 3 sts… » non compris est maintenant une erreur ; il était laissé de côté en silence.

**Patrons anglais abrégés** (`shorthand.ts`) : ramenés ligne par ligne aux tournures courantes avant la lecture, sans changer les
numéros de ligne :
- **tailles** : « CO 38 (40, 42)(44, 46) » en plusieurs groupes, « newborn (toddler) kid small (kid large) » ; un rang par taille
  (« Row 1 (RS): Size 1: … », puis « Size 2, 3: … ») : celui de la taille retenue, sous le même en-tête ;
- **rangs** : « *k to M, M1R, SM**, rep *~** 2 more times » (sans nombre : une fois de plus), « [k1, p1] rep to last 2 sts »,
  « Rep Rows 1~2, 6 more times, until you have completed Row 14 » ;
- **« TS: 88 »** : mailles en tout, comparées à la lecture. La note qui suit va aux phrases laissées de côté ;
- **rangs raccourcis allemands** (« Make a DS », « TW », « K to DS… ») : la maille double est glissée au début du rang, puis tricotée
  comme une seule. En rond, un rang raccourci passe le début du tour (`MODELE.md`).

**Manches et bords écrits point par point** (`prose_apart.ts`), en français et en anglais :
- **manches** laissées par un rang ordinaire (« k to marker, place 8 sts on a holder, CO 4 sts… ») : reprises avec **toutes** les mailles
  relevées sous le bras ; « Sleeves (both alike) » : la seconde est copiée. Le marqueur du bout de chaque manche est retiré avec elle, sinon la seconde
  se prend juste après la première. Un nouveau début du tour sous le bras garde son marqueur, mais l'outil continue depuis celui du montage : la
  moitié du dos fait un rang de moins qu'en suivant le patron (violet `round-start`) ;
- **bord replié** tricoté avec le montage (violet `folded`) et **ouvrage retourné** (violet `turned-over`) : gardés dans le patron
  (`hem`, `reversed`, `MODELE.md`). Le diagramme les montre dépliés, du même côté ; la 3D replie le bord et relève le revers ;
- **marqueurs à intervalles égaux** (« every 15th stitch, a total of 4 markers ») : posés au tour d'avant.

**Encolures relevées** (`prose_neck.ts`, en anglais), reliées au bord si le compte tombe juste, sinon pièce à part :
- pull en rond : le col repart de tout le montage, et devient une pièce en rond ;
- gilet de haut en bas : mailles montées des devants, bords des rangs d'avant l'encolure fermée, montage, dans l'ordre où on les relève.

**Bandes de boutonnage en travers** (`prose_front.ts`, en anglais) : les mailles relevées le long du devant attendent à côté (`beside`), le
bout de chaque rang endroit en prend une. Les boutonnières, que le patron laisse au choix, sont réparties par l'outil (violet
`placed`) ; l'autre bande est copiée sans elles. Tests : `tests/shorthand.test.ts`.

**Patrons de marques françaises** (Bergère de France ; reconnus à leurs hauteurs « 25-28 cm (78-88 rgs) ») :

- `house.ts` ramène d'abord le texte à **une taille**, sans changer les numéros de ligne : listes « 77-85-93-99 m. », lignes « 4 ans : … »,
  abréviations (« rab. de ch. côté ts les 2 rgs »), titres en petites capitales, phrases coupées par une colonne, couleurs
  nommées (« Fenouil ») changées en lettres, le nom étant gardé pour le fil ;
- `prose_steps.ts` : « A 20 cm (60 rgs)…, rabattre de chaque côté… : 1 fs 3 m., 2 fs 1 m. », encolure en même
  temps que l'épaule, « Entre-temps, à… », poche ouverte dans un rang, « à la même hauteur et comme au dos », « Tricoter en sens
  inverse mais sans poche ». Les phrases d'une pièce sont **notées**, puis la pièce est tricotée quand toutes sont lues ;
- les rangs entre parenthèses comptent, pas les centimètres ; le premier rabat est au rang suivant, ou au second si le bord
  ne s'y présente pas ; augmentations toujours sur l'endroit (violet, `shaping`) ; « répartir 4 diminutions » : places choisies
  par l'outil (violet, `placed`) ;
- `prose_bands.ts` : points côte à côte (« 15 m. point de godron, 10 m. torsade A… », les bandes des bords s'élargissent avec les
  augmentations) ; point décalé (« en commençant par 3 m. envers au lieu de 2 ») ;
- définitions de points : « 2ème-4ème et 6ème rgs » (2, 4 et 6), « Reprendre au 3ème rg », rayures « 10 rgs Hosta, 2 rgs Nougat » ;
- `prose_trims.ts`, boutonnières : dans un rang (« * 1 jeté et 2 m. ensemble envers, tricoter 10 m. * », total vérifié), à mi-hauteur
  d'une bordure (rabattues, remontées au rang suivant), ou formées après coup dans le tricot fini : une note sur leurs rangs, que
  montre le mode « Suivre ». Le 4747 écrit « la 2ème 1 cm avant l'encolure, les autres régulièrement espacées » : comprise comme
  la dernière ;
- gilet ouvert (`prose_seams.ts`, `HalfFront`) : chaque devant donne une épaule, une emmanchure et un bord du milieu, poche
  comprise ; « Coudre l'arrondi des manches…, puis faire les coutures » : les deux ;
- « Poser la bordure n° 1 le long d'un devant… » : mailles en attente
  cousues au bord, réparties selon les longueurs ; refusé hors de 0,5 à 1,25 maille par rang. Le « premier » devant est
  le gauche (choix de l'outil). Une bordure d'emmanchure est cousue à gauche seulement, comme une manche écrite une fois ;
- `prose_walk.ts`, rangs décrits un par un : « rabattre 4 m., tricoter 5 m., rabattre les 20 m. suivantes… », « Au
  rg suivant, … », « 2 m. au début de chacun des 4 rgs suivants », « Reprendre les 6 m. en attente ». Un côté est tricoté après
  l'autre : chaque rabat est noté à son rang, et les deux côtés continuent les rayures. Comptes, faces (« sur l'envers du travail »)
  et point repris sont vérifiés ;
- ouverture d'un devant (« Tricoter 31 m., laisser les 24 m. restantes en attente ») : deux côtés inégaux, sans mailles rabattues au
  centre. « Poser les bordures au bord de l'encolure, au bord droit de… » : une par bord ; col ou
  bordure qui fait tout le tour : ses petits côtés sont cousus l'un à l'autre, même si le patron ne le dit pas ;
  l'encolure va d'un bord de l'ouverture à l'autre ; le bord droit est celui de qui porte le vêtement (choix de l'outil, le 3518
  le confirme par ses comptes) ;
- maille double : « 1 m. endroit double (= piquer… dans la m. située sous la m. à tricoter…) », « k1 in the row below » (`k1b` seul, qui
  veut dire « torse » dans d'anciens patrons, n'est pas lu) ; dans la définition d'un point : deux groupes de rangs dans un
  même paragraphe, « nombre de m. impair », « répéter de * à * » sans fin (jusqu'au bout du rang), « terminer par 2 m. endroit au lieu d'1 »,
  « ending with k2 instead of k1 ». Un point « rayé » dont les rayures ne sont pas lues est une erreur ;
- point rayé entre deux bandes unies : les bandes gardent leur fil, croisé avec l'autre à chaque changement (`prose_bands.ts`) ;
- « laisser en attente les 21 premières m., rabattre les 17 m. centrales…, puis laisser en attente les 21 m. restantes » : dernier rang de
  la pièce ; « assembler les épaules en chaînette » : mailles en attente rabattues ensemble (`three-needle`) ; « poser le col… et
  assembler les côtés du col » ; phrase coupée dont la suite est collée à la fin d'un prix (`rejoin`, `house.ts`) ;
- grafting (`prose_graft.ts`) : tricot en rond fermé par le milieu (« Graft toe using Kitchener stitch », « Fermer la pointe en greffage »,
  grafting décrit geste par geste), plié à deux repères opposés, sinon entre les diminutions du dernier tour façonné, sinon au
  début du tour (la remarque violette dit lequel) ; fin d'une pièce contre son montage provisoire ; épaules en attente. Nombre
  impair : erreur. Dessous de bras, montage ordinaire, pièce à plat : phrase laissée de côté ;
- notation française de Knitting Fever, NORO (`noro.ts`) : « Rab 4 m aux débuts des pro 2 rangs », « Dim rang (end) 1 End, glglEnd… »,
  « Rép dim-rang chaque 4ème rang encore 6 x, après… », ramenée ligne par ligne aux tournures déjà lues ;
- rangs désignés par un nom (`prose_named.ts`) : « Decrease Round: … », puis « Repeat Decrease Round every 9th round 3 more
  times » ou « until 50 sts remain » ; « Rang de diminutions : … » ; « K until piece measures… » : jersey en rond, à traduire à
  plat après un rang de motif ;
- raglan à plat : « Tricoter comme pour le dos jusqu'à l'emmanchure », séparation de l'encolure avec une diminution à chaque
  bout, raglans des manches cousus au dos et au devant ;
- « SIZES 1, 3 & 5 ONLY: », « Sizes S (L, XL) only » : passage lu pour ces tailles, jusqu'au titre suivant ; erreur si elles ne sont
  pas reconnues ; marqueurs nommés (« place MA ») ; rangs raccourcis « SR 1 … W/T » ; « k0 » d'une taille retiré ; points séparés par
  des points (« P1. K1below. ») ;
- raglan en rond de haut en bas (`prose_raglan.ts`) : montage par parties (« CO 10 for half of back, pm,
  CO 4 for raglan… ») ; marqueurs posés au premier tour uni et glissés de part et d'autre de chaque raglan ; « Repeat these 4 rounds until you
  have 38 sts in each sleeve, and 62 sts in the front and in the back » : arrêt au tour qui donne ces comptes, erreur si aucun ne
  les donne ; « increasing every other round on the front…, and every 4 rounds on each sleeve until… » : tours construits,
  le motif des raglans continue ; séparation des manches ; manche reprise au milieu du dessous de bras (une seule des deux, remarque
  violette) ; « Decreases are worked at the beginning… and at the end… », puis « every 12 rounds 1 time, then every 10 rounds… ».
  Dans l'empiècement, un compte annoncé faux est signalé sans arrêter la lecture ;
- ourlets (`prose_hem.ts`) : « provisionally CO 3 for I-cord BO… work the I-cord BO » : pièce à part, qui prend une maille par rang
  sur l'aiguille ou sur le montage provisoire (« Transfer neck sts from waste yarn »), avec un surjet ; ses deux bouts sont
  greffés ; « Purl 1 round, knit 2 rounds 3 times » : les trois tours répétés ensemble, lecture signalée en violet ;
- « For sizes XS and S only, … 52 (54) sts » au milieu d'un paragraphe (`onlySentences`, `prose_sizes.ts`) : lu pour ces tailles, avec
  leurs valeurs, retiré pour les autres ;
- tours d'un tricot en rond (`prose_ring.ts`) : « SM » en tête du tour (son début, que le modèle connaît déjà) ; « * SM, SSK, k to 2 sts
  before marker, K2tog; rep from *… » ; fil après les mailles (« K1 Y, K1 O ») ; « K for 4 more rnds, then rep inc
  row… and every 5th rnd after until there are 40 sts » ; phrase collée au rang (« … K 4 rnds. ») ;
- jacquard cité (`prose_colour.ts`) : « beg at right of … chart, rep 6 sts of rnd 1… », « Work even until 12 rnds of
  chart… », « work Rnds 13-17 of Chart over 42 sts » entre des mailles de bord ; les rangs écrits au milieu comptent parmi
  ceux du diagramme ; erreur si le motif ne tombe pas juste ;
- dessin en couleurs sur une partie des mailles (`prose_colour.ts`, 2026-12-29) : « Work Rows 1-20 of Chart over center 35 sts », « Continuer en suivant le diagramme sur les
  35 m. centrales », ou un rang écrit, « K10, work Row 1 of Chart over next 35 sts, knit to end », dont la place est gardée jusqu'à « until all 20 rows of chart are complete ».
  Jersey uni de chaque côté seulement ; si le nombre de mailles a changé entre-temps, erreur ;
- fil dit avant ou après les mailles : « With MC k10, with CC k9 », « K10 MC, k9 CC », « 10 m. end. A » (`coded`), pour les lettres de la liste des fils ;
- intarsia (`technique.ts`, 2026-12-29) : la pièce passe en intarsia (`Piece.intarsia`) si le patron nomme la technique ou la décrit (« a separate ball for each block of color »,
  « 1 peloton par motif », « do not carry yarn across the back ») et si un de ses rangs a deux couleurs. La section de la pièce passe avant le reste du patron. Jacquard et intarsia tous deux
  cités : lu en jacquard (violet, `colour-technique`). « Croiser les fils » ou « separate balls » seuls ne suffisent pas ;
- empiècement rond (`prose_yoke.ts`) : mailles du dessous de bras laissées de côté, tour qui réunit dos, manche, devant et manche
  (nombres vérifiés ; seconde manche copiée si une seule est décrite), rangs raccourcis du dos comptés depuis ses mailles du milieu,
  au-delà du début du tour s'il le faut, « Weave underarm sts tog » : quatre grafting. « to 30 sts after wrapped st » est lu depuis
  le milieu, comme les rangs qui précèdent (remarque violette) ;
- raglan de bas en haut (`prose_marks.ts`), en français et en anglais : diminutions données par leur nombre et leur rythme (« Decrease
  6 sts every 3rd round »), avec leur fin dans la même phrase ou plus loin (« until 40 sts remain », « 5 times ») ; places comptées depuis
  le début du tour (« ssk after the 1st marker and k2tog before the 2nd marker », « each marker »). Une diminution annoncée du côté d'un
  marqueur où il n'y a qu'une maille (celle du raglan) se fait de l'autre côté (violet, `placed`) ; places non dites : surjet et 2 m. ens.
  aux deux bouts des parties les plus larges du tour (violet). Erreur si le compte ne tombe pas juste, si les places ne font pas le
  nombre de diminutions, si une partie devient trop étroite, ou si la fin n'est jamais dite ;
- **col de hauteur libre** (« la hauteur souhaitée », « desired height ») : 3 cm (`COLLAR`, violet `measure-rows`), pour un col nommé ou au bout
  de ces diminutions ; un corps ou une manche « à la longueur voulue » reste à traduire ;
- pull de haut en bas commencé à plat (`prose_topdown.ts`) : marqueurs posés au premier rang (sur l'envers s'il est tricoté à
  l'envers), « repeat from * to last marker » (nombre de fois d'après les marqueurs posés), encolure fermée par des mailles montées
  puis tricot en rond, manches laissées de côté entre deux marqueurs (« *Knit to marker… CO 10; repeat from * »), manche reprise au
  milieu du dessous de bras (les mailles relevées en plus de celles montées le sont dans les coins), « Decrease every 8th row 4
  times », seconde manche copiée, bordure d'encolure relevée en une fois (montage et mailles montées une à une, le reste réparti
  sur les deux bords) ;
- tailles séparées par des virgules : « 44, 46, 46 (48, 52, 56) [58, 66, 68] », « X » pour une taille non concernée ; tailles sans
  nom désignées par leur tour de poitrine ; titre réservé (« … (smallest 3 sizes only) ») : passage ignoré pour les autres ;
- un compte faux du patron en fin de rang est signalé, et la suite est lue avec le nombre calculé ;
- compte annoncé après un tiret (« – 192 sts ») vérifié ; s'il contredit des augmentations ou diminutions réparties, il est suivi, avec
  une erreur, car les rangs suivants en partent ;
- montage où il manque la valeur d'une taille (« 42 (42, 46, 46, 50) » pour six) : celle que demandent les augmentations suivantes ;
- panneaux entre marqueurs (`prose_zones.ts`) : marqueurs posés à des comptes donnés, tours qui vont de l'un à l'autre, diminutions ou
  augmentations réparties entre deux marqueurs (places choisies par l'outil), panneau tricoté dans une zone, marqueur de côté, début du
  tour décalé d'une maille, dernier tour arrêté avant sa fin ; diagramme commencé en son milieu, élargi par les mailles gagnées ;
- croisement qui prend une maille de trop dans un diagramme écrit (`mend.ts`) : remplacé s'il n'y a qu'un croisement qui tombe juste, avec
  un avertissement ; liste d'intervalles à laquelle il manque une valeur : la plus grande qui tient dans la hauteur ;
- corps en rond séparé sous les bras (`prose_shoulders.ts`) : dos et devant à plat dans les motifs, rabats à cheval sur le début du
  tour, tête de manche, mailles en attente reprises, dessous de bras cousus ;
- épaules en rangs raccourcis à deux pelotes, mailles doubles comprises, avec des rabats d'encolure qui continuent ; une maille double
  compte pour une maille non tricotée de plus ;
- motif formé par ses rangs (`prose_pattern.ts`) : « These 8 rows form… » retient les derniers rangs ; la suite « in pat » va jusqu'à une
  longueur, en finissant sur l'endroit, l'envers ou un rang donné du motif (au plus proche si la longueur est approximative) ; un rang peut
  n'être qu'en partie dans le motif, entre des mailles unies qui augmentent ou diminuent ;
- répétition écrite avec un point de trop : tricotée sans lui s'il est seul à remettre le rang d'aplomb avec les mailles annoncées,
  avec un avertissement (`mend.ts`) ;
- passage entre étoiles (`prose_given.ts`), « Work from ** to ** » : relu dans la section qui le cite ; pouce (`prose_thumb.ts`) : mailles
  en attente et mailles relevées sur celles montées à leur place, fils pris aux mêmes tours que la main ;
- un échantillon par ouvrage (« Hat: … », « Mittens: … ») : chaque section a le sien ; le champ « Rangs pour 10 cm » montre le premier, et
  le changer vaut pour tous ; les notes ont alors une ligne par ouvrage, qui le nomme (« Échantillon (Hat) : … »), relue par le tricot en 3D.
  Une ligne dont aucune pièce ne porte le nom (un point, par exemple) n'y est pas ;
- torsades sur un nombre impair de mailles (« C5B ») : une maille de plus devant ;
- montage non compris : toujours une erreur, jamais une pièce perdue en silence ;
- tour séparé en devant et dos à plat (`prose_split.ts`), encolure reprise sur un montage provisoire, listes d'une valeur de trop
  (`prose_sizes.ts`, `pickLong`) : la valeur qui laisse des motifs entiers ;
- tours comptés depuis un marqueur (`prose_flow.ts`) : quand le marqueur atteint « devient » le début du tour, et que chaque tour
  s'arrête une maille avant lui, `flow.ts` suit le fil des points maille par maille et le recoupe en tours qui commencent au bout du
  rang à plat ; les points ne changent pas, le tour entamé en jersey n'est pas compté. Un geste impossible (marqueur absent, maille à
  cheval) est une erreur ; les largeurs annoncées « entre marqueurs » sont vérifiées ;
- manches mises en attente d'un marqueur à l'autre, dit pas à pas ; reprises avec les mailles relevées sous le bras ; diminutions
  « tous les n tours jusqu'au tour t » arrêtées au compte annoncé, erreur si t vient trop tôt pour l'atteindre ;
- encolure en V (`prose_vneck.ts`) : bordure relevée à raison de tant de mailles pour tant de rangs, maille endroit au centre du V,
  diminutions de part et d'autre aux tours pairs ; nombre de mailles calculé par l'outil, à vérifier ;
- autre façon de faire (« Pour une variante… », col châle à la place de la bordure), jusqu'au trait ou au titre suivant : au choix
  (« Façons de faire au choix », plus bas) ; laissée de côté, avec un avertissement, si elle ne remplace rien ou s'ajoute au texte
  principal (« … rangs de plus ») ;
- corps cintré (`prose_flow.ts`, `waist`) : diminutions ou augmentations de chaque côté des marqueurs, tous les n tours ;
- col châle (`prose_shawl.ts`) : mailles relevées à plat d'une pointe du V à l'autre, au multiple demandé le plus proche, dans la
  proportion de la bordure qu'il remplace ; deux rangs jusqu'aux épaules (milieu des mailles de chaque manche), puis rangs raccourcis
  à pas égaux jusqu'à la pointe (erreur si le pas sort de ce que dit le patron) ; hauteur au milieu de la fourchette ; bords libres
  cousus croisés. Fausses côtes non décrites : « 2 m. end., 2 m. env. » à tous les rangs, avec un avertissement ;
- mailles que le patron ne dit pas de rabattre : laissées sur l'aiguille, et dit ;
- échantillon sans longueur (« 20 mailles sur 27 rangs ») : 10 cm supposés, avec un avertissement ;
- non lus : fond de poche cousu sur l'envers, tresses décoratives.

### Longueurs au choix

« 5 cm de moins que la longueur de manche voulue » (`prose_lengths.ts`, tournures `LENGTHS`) : le résultat donne `lengths` (ligne de la
phrase, nom de la longueur, valeur en cm) et la page montre un champ par longueur, à côté des façons de faire ; l'option `lengths`
rend les valeurs choisies, par ligne. Valeur de départ, signalée par un avertissement :

- manche : longueur courante de la taille (`SLEEVE_CM`, celle des pulls de base), si elle porte un nom de taille d'adulte (XS à 5XL) ;
- jambe : hauteur que donne une autre version dans le même patron ;
- sinon aucune : une erreur demande la longueur.

Les rangs déjà tricotés dans la pièce sont déduits. S'ils dépassent la longueur, rien n'est ajouté et le message dit ce que la pièce
mesurera. Changer la longueur garde l'avancement du mode « Suivre ».

**Envergure** (« répéter jusqu'à 100 cm de large ») : seulement pour un châle qui part du milieu de son grand bord et augmente aux deux
lisières et de part et d'autre du milieu. Chaque lisière, en biais, fait la moitié du grand bord ; sa longueur vient de l'échantillon.
Pour une autre forme, le nombre de répétitions reste à donner.

### Façons de faire au choix

`forksOf` (`prose_ways.ts`) parcourt le texte avant la lecture. Une ligne qui annonce une autre façon de faire ouvre un passage ;
il remplace la dernière instruction avant lui dans sa section ou, s'il commence une pièce ou des rangs numérotés, tout ce qui suit
le dernier début du même genre. Deux passages qui remplacent la même chose forment un seul choix. Le résultat donne `choices`
(partie du patron, noms des façons) ; l'option `ways` dit laquelle prendre pour chacun, dans l'ordre : 0 (par défaut) est le texte
principal. À la lecture, les lignes remplacées ou les passages non choisis vont aux passages laissés de côté ; un passage choisi
est lu par les règles ordinaires, et ce qui n'est pas compris reste une erreur. Une hauteur différente de celle du texte principal
est signalée. Les grosseurs de fil (`variant`) sont à part : elles changent les nombres, pas les phrases.

Une tournure nouvelle s'ajoute dans les tables `PROSE` (reconnaître) `EDGE` (bordures) ou `PLAIN` (ramener à une forme déjà lue) de
`prose_lexicon.ts`, `SHAPE` (construction) ou `ROW_FORMS` (formes d'un rang) de `prose_shape_lexicon.ts`,
`PANEL` (panneaux) de `prose_panel_lexicon.ts`, `HALVES` (deux pelotes) de `prose_halves_lexicon.ts`, `SEAMS` (col et coutures) de `prose_seams_lexicon.ts`,
`BORDER` (bordure de châle) de `prose_border_lexicon.ts`,
`SIDES` (un côté après l'autre) de `prose_sides_lexicon.ts`, `ENDS` (bords à plat) de `prose_ends_lexicon.ts`,
`YARNS` (fils, rangs annoncés ensemble) de `prose_yarns_lexicon.ts`, `ALONG` (en même temps) de `prose_along_lexicon.ts`,
`STEPWISE` (bords par hauteur) de `prose_steps_lexicon.ts`, `TRIMS` (boutonnières, bordures posées) de `prose_trims_lexicon.ts`,
`WALK` (rangs un par un) de `prose_walk_lexicon.ts`, `GRAFT` (grafting) de `prose_graft_lexicon.ts`,
`NAMED` (rangs nommés) en tête de `prose_named.ts`, `RAGLAN` (raglan par parties) de `prose_raglan_lexicon.ts`,
`HEM` (ourlets, i-cord) en tête de `prose_hem.ts`, `RING`, `COLOUR`, `YOKE` (tours, jacquard, empiècement) en tête de `prose_ring.ts`,
`prose_colour.ts`, `prose_yoke.ts`, `MARKS` (diminutions à des marqueurs) en tête de `prose_marks.ts`, `TOP` (pull de haut en bas) en tête de `prose_topdown.ts`,
`ZONES` (panneaux entre marqueurs) de `prose_zones_lexicon.ts`, `SHOULDERS` (corps séparé, épaules) de `prose_shoulders_lexicon.ts`,
`PATTERN` (motif par ses rangs, pouce) de `prose_pattern_lexicon.ts`, `GIVEN` (passages entre étoiles) en tête de `prose_given.ts`, `SPLIT` (bas séparé) de `prose_split_lexicon.ts`, `FLOW` (tours depuis un marqueur, encolure en V) de `prose_flow_lexicon.ts`, `WAYS` (façons de faire) de `prose_ways_lexicon.ts`, `SHAWL` (col châle) de `prose_shawl_lexicon.ts`, `LENGTHS` (longueurs au choix, envergure) de `prose_lengths_lexicon.ts`, `POINTS`, `PHRASES`, `WORDS` (NORO) de `noro.ts`.

## Ajouter une règle

1. Lire le patron tel qu'extrait, puis tel que compris : `../outils_mailleur/lire.ts` (hors dépôt, voir son `LISEZMOI.md`).
2. **Ne rien deviner en silence** : ce qui n'est pas compris est une erreur « à traduire » ; tout choix de l'outil est un
   avertissement violet (code à ajouter à `GUESSES`, `src/web/side_view.ts`). Si un lien manque (pièce introuvable, compte
   sans rapport avec le bord, rang de boutonnière non lu), ne rien poser à moitié.
3. Tester sur un patron **inventé**, en français et en anglais, dont on vérifie les mailles prises et leur ordre, pas
   seulement les comptes. Pas d'extrait des vrais patrons dans le dépôt.
4. `../outils_mailleur/verifier.sh` : les autres patrons doivent se lire à l'identique, ou l'écart doit être voulu.

Pièges : en JavaScript, `\b` ne marche pas après une lettre accentuée (« jeté ») ; l'ordre des tournures compte dans les
tables (une tournure longue avant les mots qu'elle contient) ; la lecture retricote une pièce pour compter ses mailles :
passer par `knit` (`prose_rows.ts`), qui garde le résultat et ne tricote que les pièces dont elle dépend, et **n'appeler `live()`
qu'après avoir reconnu la tournure** (l'oublier dans une seule règle doublait le temps de lecture). Dans `sentence`, les règles
générales (point sans hauteur, rang sans numéro) passent après toutes les autres. **`body` n'est pas sans effet** : les rangs écrits
aiguille par aiguille y posent des marqueurs dans le rang d'avant ; ne pas l'essayer « pour voir » sans avoir d'abord filtré la
tournure. « Next rnd » est aussi lu par la règle des numéros de rang (« r », puis « nd ») : tester « Next » avant elle.
Un échantillon mal lu ne se voit pas dans les comptes de mailles, seulement dans les longueurs : vérifier les rangs pour 10 cm.

## Résultat sur les vrais patrons (2026-12-23)

| Patron | Lu | Non lu |
|---|---|---|
| Scarlet Cardigan, anglais et français, dix tailles | en entier, sans erreur : dos, i-cord et épaules, corps, manches, bande de boutonnage et ses quatre boutonnières ; tous les nombres de mailles annoncés retrouvés | seconde manche, identique, non répétée |
| Chaussettes Galt, quatre tailles, trois fils | les deux versions entières (de la jambe à la pointe, de la pointe à la jambe) : tous les nombres de mailles annoncés retrouvés | rien ; hauteur de la jambe de la seconde au choix, celle de la première par défaut |
| Pull Bernat, de haut en bas (jamais vu), six tailles | en entier dans cinq tailles : empiècement, corps, manche, col | XL : le patron se contredit (52 mailles en attente d'un côté, 54 de l'autre) : signalé ; seconde manche non écrite |
| Raglan Søstrene Grene, de bas en haut (jamais vu), trois tailles | tout, sans erreur : corps, deux manches, réunion, raglans, col ; tous les nombres annoncés retrouvés, diminutions du raglan comprises (elles tombent juste dans les trois tailles) | une diminution sur deux annoncée « après » un marqueur que suit la seule maille du raglan : faite avant lui, signalé ; hauteur du col laissée au choix : 3 cm ; couture des dessous de bras, que le patron ne mentionne pas |
| Châle Cascade A458 (jamais vu) | en entier | rien ; répétitions calculées d'après l'envergure de 53” |
| Léopold, raglan à col V, français et anglais (jamais vu), 18 tailles | tout, dans les deux langues : empiècement, corps droit ou cintré, deux manches, bordure d'encolure ou col châle (au choix) ; largeurs entre marqueurs et mailles des manches retrouvées ; sans erreur dans treize tailles | cinq tailles (M, M+, L+, XXL, 3XL+) : le patron se contredit, ses manches n'ont pas assez de tours pour leurs diminutions : une erreur ; le corps cintré n'a la hauteur du corps droit que dans une taille (XL+), signalé ; aucun rabattage dit ; anglais : « jusqu'au marqueur » pour « une maille avant », signalé |
| Pull à torsades Cascade DK847 (jamais vu), six tailles | manche, dos et devant entiers, torsades, trous, encolures et épaules compris (chaque côté finit à zéro maille dans les six tailles) ; col relié à l'encolure ; coutures des épaules, de la manche et des côtés | trous trop près de l'encolure ou des épaules : non faits, signalés ; M, L et 2XL : le patron se contredit (156 et 168 mailles pour un multiple de 12 plus 6) : 6 mailles de plus relevées au col, signalé |
| Châle à dentelle Cascade DK834 (jamais vu) | en entier, sans erreur : son diagramme dessiné corrige les rangs 9 et 13 du texte, faux dès que le motif se répète ; bordure reliée, elle prend les 301 mailles du châle en 602 rangs | rien |
| Pull Red Heart RHK0129 (jamais vu), quatre tailles | en entier, assemblé : dos, devant, manches et leur tête, grand col relié à l'encolure, toutes les coutures ; comptes annoncés retrouvés ; dos, devant et manches comparés rang par rang au motif de 20 rangs, sans écart | rien (aucune erreur) |
| Bonnet Bergère de France | bordure, bonnet et second bord, en entier : tous les nombres de mailles et de rangs annoncés retrouvés | mailles finales resserrées par un fil et couture des petits côtés : laissées de côté |
| Gilet Bergère de France 4747 (jamais vu), quatre tailles | toutes les pièces, sans erreur : dos, fond de poche, deux devants, manches, bordures ; assemblé, boutonnières situées | fond de poche à coudre sur l'envers |
| Pull à torsades Bergère de France 3544 (jamais vu), cinq tailles | toutes les pièces, sans erreur, assemblé, col compris | rien |
| Gilet Bergère de France 4721 (jamais vu), quatre tailles | toutes les pièces, sans erreur, boutonnières comprises ; assemblé | tresses décoratives |
| Débardeur Bergère de France 3518 (jamais vu), quatre tailles | toutes les pièces, sans erreur ; rayures comparées rang par rang ; assemblé, trois bordures comprises | boutons |
| Poncho Bergère de France 4898 (jamais vu), taille unique | toutes les pièces, sans erreur ; points et rayures comparés rang par rang ; épaules et col assemblés | attaches |
| Pull raglan NORO, français (jamais vu), six tailles | S en entier, sans erreur : dos, devant, manches, bordure ; raglans, côtés et dessous de manche cousus | bordure d'encolure : pièce à part ; M : un compte faux dans le patron (34 pour 36) ; L à XXXL : le patron rabat 12 mailles au centre alors que ses comptes en demandent 10, celles qu'il a marquées : 10 rabattues, signalé, et les deux côtés finissent à zéro |
| Pull raglan Cascade DK699, anglais (jamais vu), sept tailles | corps, manche, trois i-cords et leurs grafting ; comptes du patron retrouvés dans les sept tailles | longueur de manche au choix, demandée ; L : un compte faux dans le patron (114 pour 116), signalé |
| Pull à empiècement rond Cascade W901, anglais (jamais vu), six tailles | tout : quatre jacquards lus dans l'image, corps, manches, empiècement, rangs raccourcis, dessous de bras greffés ; aucune erreur de lecture | S : le patron demande 10 diminutions là où ses comptes en font 8, signalé et corrigé ; montage des manches : une taille oubliée par le patron, retrouvée |
| Pull de haut en bas Cascade W817, anglais (jamais vu), neuf tailles | tout : empiècement, corps, deux manches, bordure d'encolure reliée ; aucune erreur de lecture | fautes du patron, signalées : compte du corps trop grand de 2 à 6 mailles dans toutes les tailles, trois autres comptes faux (3e, 4e et 8e tailles) |
| Pull à torsades Cascade C402, anglais (jamais vu), huit tailles | tout, sans erreur : corps, dos, devant, épaules en rangs raccourcis, manches, bordure d'encolure ; assemblé | fautes du patron, signalées et corrigées : un croisement d'une maille de trop, deux listes d'augmentations où il manque ou reste une valeur |
| Red Heart RHK0115 : col, bonnet, moufles, anglais (jamais vu), taille unique | tout, sans erreur : col cousu en anneau, bonnet, deux moufles greffées et leurs pouces ; tous les comptes annoncés retrouvés | un point de trop dans un tour du bonnet, signalé et corrigé ; pompon |
| Pull Cascade A421, anglais (jamais vu), dix tailles | tout : empiècement, corps, bas séparé, manches, encolure | trois tailles (4e, 5e et 8e) : deux erreurs chacune, un compte faux d'une maille dans le patron |

## Limites

- PDF numérisé ou en image : refusé (« aucun texte »). Diagrammes en image lus si 80 % de leurs cases au moins ont un symbole de la liste
  de « Diagrammes en image » (sinon, rien ne les distingue d'une photo à carreaux) .
- Diagrammes en tracés ou en police : seulement si le texte du patron parle d'un diagramme ; torsades dont les brins débordent des cases, à
  nommer ; les fractions d'un titre se lisent « 32⁄2 » pour 32½. Un long livret prend du temps : ~10 s pour 36 pages.
- Symboles inconnus : essayés sur des diagrammes dessinés par les tests ; un seul des vrais PDF en contient (A421, des cases grises).
- Des comptes justes ne prouvent pas que la lecture est fidèle : relire les remarques violettes.
- Une erreur de comptes dans un rang compris (« 3 mailles non tricotées ») ne renvoie pas à sa phrase : la retrouver dans le
  patron écrit.

- Intarsia : tournures essayées sur des patrons inventés, aucun vrai patron lu. Diagramme pendant des diminutions (emmanchures), ou entre des mailles qui ne sont pas du jersey : à traduire.
  L'outil ne devine pas l'intarsia d'un dessin dont le patron ne dit pas la technique.

## Suite

1. Autres patrons jamais vus : tous ceux essayés sont lus. Gilet ouvert des autres patrons (seuls ceux de marques françaises
   sont assemblés).
2. Diagrammes de points en tracés ou en police : d'autres patrons du commerce à essayer (un seul livret l'a été).
