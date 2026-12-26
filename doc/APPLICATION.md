# Application (T4)

Modifier un patron : `doc/EDITION.md`. Le suivre en tricotant : `doc/SUIVI.md`.

Une page web sans dépendance, lisible hors ligne : `npm run build` écrit `dist/mailleur_ami.html` (un seul fichier,
environ 120 Ko, à ouvrir directement dans le navigateur ; non suivi par git).

## Ce qu'elle fait

- **Accueil** : à l'ouverture de la page, un menu propose de reprendre le dernier patron (s'il y en a un), de choisir parmi « Mes ouvrages » (à partir de deux), d'en créer un
  (« Nouveau… », `doc/BASES.md`), d'ouvrir un fichier, ou un projet vide (grille de jersey de 20 mailles et 20 rangs). Une page
  rechargée pendant un suivi y reste, sans menu.
- **Ouvrir** un patron : bouton, ou fichier déposé sur la page. JSON natif ou texte (français ou
  anglais, langue reconnue). Un PDF est lu dans la page, sans rien envoyer, et montré dans l'onglet PDF (`doc/PDF.md`).
- **Mes ouvrages** (« Ouvrages… ») : tout patron ouvert ou créé y est rangé seul, avec sa taille, ses réglages, ses modifications, son
  avancement et son PDF ; voir plus bas.
- **Façons de faire** : quand le patron en propose une autre (variante cintrée, col châle…), une liste par choix dans l'en-tête, à
  côté de la taille (ou sous ☰ si la place manque) ; « texte principal » d'abord. Le patron est relu ; le choix reste dans une autre taille et au lancement suivant,
  et chaque choix a son propre suivi (`doc/PDF.md`, « Façons de faire au choix »).
- **Texte** : patron réécrit en français ou en anglais (`FR`, `EN`), ou texte du fichier (`Original`, lignes signalées
  en rose).
- **Diagramme** : zoom (−, +, Ctrl + molette), `Recadrer` à la largeur ; `Motif seul` : une répétition, ou le rectangle choisi (`doc/DIAGRAMME.md`) ; ouvert sur la première maille, en bas à droite.
- **Tricot** : l'ouvrage en rond en volume, porté ou étalé au sol, ou la pièce à plat, maille à maille ; sélection et édition
  comprises ; menu du type d'ouvrage quand il est mal reconnu (`doc/RENDU.md`).
- **Sélection partagée** entre le texte, le diagramme et le tricot (bleu), avec les mailles qu'une modification changerait en même
  temps (jaune : les répétitions).
- **Contrôle** : comptes de la pièce, erreurs et avertissements ; un clic montre l'endroit (ligne du texte d'origine,
  ou morceau du patron réécrit, souligné en rouge).
- **Teintes des fils** : le crayon à côté d'un fil (`doc/EDITION.md`). Elles sont gardées à part des modifications (`dyes` de
  `document.ts`) : elles restent dans une autre taille ou un autre échantillon, et au lancement suivant. L'export JSON
  les garde.
- **Fil** : longueur estimée de chaque couleur pour tout l'ouvrage ; **Jacquard…**, dans l'en-tête et
  dans sa rubrique des outils (`doc/MOTIFS.md`).
- **Légende** : un clic sur un symbole choisit toutes ses mailles.
- **Exporter** : patron JSON, texte dans la langue affichée, diagramme SVG ou PNG (avec titre et légende), tricot en PNG,
  ou en SVG pour une pièce à plat (`doc/RENDU.md`) ; d'un tricot double, la face montrée ; « Imprimer, PDF… » passe par l'impression du navigateur (ouvrage en volume, texte, puis le diagramme de chaque pièce, en feuilles s'il est grand).

| Geste | Effet |
|---|---|
| clic sur une case | cette maille (une torsade entière) |
| glisser (souris, stylet) | rectangle de cases ; au doigt, glisser fait défiler, sauf avec « Sélectionner » (rectangle ; deux doigts déplacent et agrandissent) |
| Maj + clic | rectangle depuis la dernière case cliquée |
| Ctrl + clic | ajouter, ou retirer si déjà choisi |
| clic sur le numéro d'un rang ou d'une colonne | rang ou colonne entière (Maj : jusqu'à un autre) |
| clic dans le texte | toutes les mailles de ce morceau, répétitions comprises (point, `*…*`, rang, « Répéter les rangs… », pièce) |
| Échap, clic à côté | rien |

## Mes ouvrages

- **Rangés tout seuls**, à chaque changement, dans le navigateur (IndexedDB `mailleur-ami` : `ouvrages`, et `pdf` à part, pour qu'un rang
  fait ne récrive pas le PDF). Aucune limite de nombre, sinon la place que donne le navigateur. Un projet vide n'est rangé qu'une fois touché.
- **Même fichier, même ouvrage** : rouvrir un fichier rend le dernier ouvrage qui en vient, où il en était, modifications comprises, et
  c'est dit en bas de la page. Identifiant : empreinte du fichier (`sourceId`) pour le premier ouvrage qui en vient, tiré au sort pour les autres.
- **Relire n'efface rien** (`reread`) : changer la taille, la grosseur de fil ou la façon de faire d'un ouvrage modifié ou commencé en
  crée un nouveau, sans ses modifications ni son avancement ; le premier reste tel quel. De même pour un ouvrage modifié dont on change
  l'échantillon, une longueur ou une traduction, mais l'avancement suit. Un ouvrage où rien n'est fait est relu sur place.
- **Nom** (✎) : montré dans la liste, l'en-tête et l'accueil ; vide, celui du patron revient. Le patron et ses exports gardent leur titre.
- Un ouvrage se rouvre sur la pièce montrée en dernier.
- **Recommencer à neuf** : un autre exemplaire du patron d'origine, sans modifications ni avancement (deuxième tricot, ou retour au
  fichier) ; le premier reste. **Supprimer** : « Rétablir » le rend tant que la fenêtre est ouverte.
- **Faire de la place…** : taille de chaque ouvrage, le plus lourd d'abord ; en cocher plusieurs (« Tout choisir ») pour les supprimer, ou n'enlever que leurs PDF :
  ce sont eux qui pèsent (autour de 1 Mo, un patron quelques Ko), et « Recommencer à neuf » ou une autre taille en garde une copie de plus. Sans son PDF, un
  ouvrage garde patron, modifications et avancement ; rouvrir le fichier le remet. « Rétablir » annule la dernière suppression tant que la fenêtre est ouverte.
- **Tout exporter, Importer…** : un seul fichier JSON (ouvrages, PDF, traductions ; pas les motifs, `doc/MOTIFS.md`), à ouvrir sur un autre
  appareil. Du même ouvrage des deux côtés, l'état le plus récent reste entier : pas de fusion.
- **Partager le patron…** (menu « Exporter ») : l'ouvrage, modifications comprises et sans avancement, au menu de partage de l'appareil
  (messages, courriel) ou téléchargé s'il n'en a pas. L'ami l'ouvre avec « Ouvrir… » ; il s'ajoute à ses ouvrages sans rien remplacer.
  **Seulement ce qui est à soi** (`originOf`) : un ouvrage commencé ici part ; un patron lu dans un PDF ou un texte publié, jamais ; pour
  un fichier d'origine inconnue, la page demande. C'est une aide, pas une preuve : un patron recopié à la main passe pour une création.
- **Partager mon avancement…** : l'image du tricot et « 12 rangs sur 40 (30 %) », pour tout ouvrage ; rien du patron.
- **Stockage plein ou refusé** : dit en bas de la page tant que cela dure, et dans la fenêtre ; les ouvrages restent en mémoire, à exporter ;
  ceux qui avaient été refusés sont rangés dès qu'une suppression fait de la place.
- **Deux onglets** : chacun son ouvrage, sans gêne. Le même dans les deux : l'avancement suit, mais des modifications du patron, la dernière gagne.
- Versions d'avant le 2026-12-25 : le dernier patron est repris ; l'avancement des autres attend que leur fichier soit rouvert (`legacy.ts`).

Code : `src/app/library.ts` (ce qu'on retient, fichier), `src/app/share.ts` et la fin de `src/web/files.ts` (partage), `src/web/library.ts` (stockage), `library_dialog.ts` (fenêtre), « Mes ouvrages » de
`main.ts`. La page lit les ouvrages avant de se construire : son script est un module. Tests : `tests/library.test.ts`, `tests/ui/ouvrages.ui.ts`.
Mesuré dans Firefox : 41 ouvrages relus en 67 ms ; « Rang fait » sur Scarlet, 9 ms (28 au plus), deux autres scénarios tournant à côté.

## Téléphone et tablette debout

Sous 900 px de large (ou 500 de haut), la page ne défile pas : un seul volet à la fois, choisi par la barre du bas (**Patron**,
**Diagramme**, **Tricot**, **Outils**), pour qu'un doigt n'ait qu'un effet possible dans chacun. « Outils » s'ouvre sous la vue (à
côté, téléphone couché), une rubrique à la fois ; le toucher de nouveau le referme. Taille, fil et fichiers : bouton ☰.

Au-dessus de 900 px, l'en-tête tient sur une ligne : s'il déborde, façons de faire et longueurs au choix, échantillon, fil, fichiers puis ouvrages passent un à un sous ☰,
juste assez (`fitHeader` de `panels.ts`, scénario `tests/ui/entete.ui.ts`) ; Pièce, Taille, Suivre et Jacquard restent.

| Geste | Diagramme, tricot à plat | Tricot en volume | Grille d'un motif |
|---|---|---|---|
| un doigt | faire défiler ; avec « Sélectionner », choisir un rectangle | tourner | dessiner |
| deux doigts | déplacer, agrandir | déplacer, agrandir | déplacer, agrandir |

Code : `panels.ts` (volets), `pinch.ts` (deux doigts), fin de `style.css`. L'élément touché doit rester dans la page pendant un geste,
sinon le navigateur n'en envoie plus la suite : d'où `pointer-events: none` sur l'image du diagramme, redessinée à chaque cran.
Scénarios : `tests/ui/telephone.ui.ts`, avec de vrais gestes tactiles (`Page.touch`).

## Code

- `src/app/` : logique sans affichage, testée par `npm test`. `document.ts` : patron ouvert (source, tailles, tricot
  et diagramme de chaque pièce, diagnostics). `selection.ts` : la sélection est un **ensemble de nœuds du graphe de
  mailles** d'une pièce ; passages texte → nœuds (`selectPath`), cases → nœuds (`selectCells`), nœuds → cases
  (`cellRuns`), nœuds → texte (`sourceKeys`), description en clair.
- `src/web/` : page. `store.ts` : état unique et abonnement ; `text_view.ts`, `chart_view.ts`, `fabric_view.ts`, `side_view.ts`, `tools_view.ts` : une vue
  chacune, qui ne parlent qu'à l'état ; `follow_view.ts` : suivi ; `files.ts` : exports ; `print.ts` : impression ; `welcome.ts` : menu
  d'accueil ; `main.ts` : en-tête et mise en place. Types vérifiés à part (`src/web/tsconfig.json`, seul à
  connaître le DOM).
- `src/text/write.ts`, `writeLines` : le texte en morceaux, chacun avec le chemin JSON de l'élément qu'il écrit ;
  `writeText` en est la réunion.
- `src/chart/svg.ts` : `chartGeometry`, `cellOrigin`, `cellAt` (case ↔ position), `legendItems`. Le diagramme reste une
  seule image ; la sélection est un calque au-dessus.
- `tools/build.ts` : assemblage par esbuild (seule dépendance de construction ajoutée).

## Vérifié (2026-12-22)

`npm test` (dont chaque morceau du texte rattaché à un élément réel et chaque point tricoté à un
morceau, sur les 11 patrons justes, en FR et EN) ; `npm run test:ui` : scénarios `lecture` (15 étapes) et
`edition` (10 étapes) dans Firefox sans affichage (`tests/ui/`, WebDriver BiDi, sans dépendance ; images avec
`MAILLEUR_CAPTURES=dossier`). Scarlet Cardigan en 5XL
(67 rangs de 192 mailles, 12 900 cases) : changement de taille 0,15 s, zoom 0,07 s, sélection 5 ms.

Non essayé : Chrome, Safari, vraie tablette (défilement et toucher), impression réelle.
