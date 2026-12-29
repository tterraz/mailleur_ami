# Mailleur ami (outil de tricot) : feuille de route

Statut : D1-D5 décidées comme recommandé, D6 : outil personnel (2026-12-20), nom **Mailleur ami** (2026-12-20) ; D7 : règles locales, aucun service extérieur (révisée le 2026-12-22). Lecture des patrons en PDF ajoutée
(étape TP, demande de l'utilisateur).
Dépôt `tterraz/mailleur_ami` créé (2026-12-20), public à l'historique neuf depuis le 2026-12-23. **T1 fait**, **T2 et T2 bis faits** (2026-12-20, `doc/MODELE.md`, `doc/TEXTE.md`). **T3 fait** (2026-12-20, `doc/DIAGRAMME.md`).
**T4a fait** (2026-12-22, `doc/APPLICATION.md`). **T4b fait** (2026-12-22, `doc/EDITION.md`). **TB fait** (2026-12-22, `doc/ASSEMBLAGE.md`). **TP commencé** (2026-12-22, `doc/PDF.md`) : texte des PDF, règles locales et phrases traduites dans la page faits ; pièces réunies, « en même temps » et chaussettes (talon à plat, reprise en rond), points définis puis cités, i-cord et bande de boutonnage lus ; restent patrons jamais vus, grafting, diagrammes. **T5 fait** (2026-12-22, `doc/RENDU.md`).

## 1. Objectif

Un outil pour :
1. **lire et écrire un patron** (texte écrit et diagramme), y compris **depuis un PDF** du commerce ;
2. **le visualiser** : diagramme (grille de symboles) et rendu du tricot obtenu (2D) ;
3. **le modifier à la souris** : sélectionner des mailles sur le diagramme ou sur le rendu, changer leur
   point, insérer ou retirer des mailles, et voir le patron écrit se mettre à jour.

## 2. Principe : un modèle unique, plusieurs vues

Tout part d'un **graphe de mailles** ; le texte, le diagramme et les rendus en sont des vues, et toute
modification passe par le modèle.

- **Maille** = une opération (endroit, envers, jeté, 2 m. ens., surjet, glissée, torsade 2/2, rabat, montage…)
  qui **consomme** n boucles du rang précédent et en **produit** m (2 m. ens. : 2 → 1 ; jeté : 0 → 1 ;
  torsade 2/2 : 4 → 4 croisées). Chaque maille garde ses liens vers les boucles qu'elle consomme.
- **Rang** (ou tour) = suite de mailles, avec son sens : à plat, endroit et envers alternent (diagramme lu de
  droite à gauche sur l'endroit, de gauche à droite sur l'envers, point inversé) ; en rond, tout sur l'endroit.
- **Couleur** de fil par maille (jacquard, mosaïque, rayures).
- **Répétitions** (`*…*` n fois, rangs 3 à 10 répétés) gardées comme structure, pas seulement dépliées.

Ce modèle donne gratuitement le **contrôle des comptes** (boucles consommées = boucles produites au rang
précédent) : une erreur de patron est signalée au rang près, ce que les patrons du commerce n'offrent pas.

## 3. Étapes

| Étape | Contenu | Livrable vérifiable |
|---|---|---|
| **T0** | Cadrage : décisions D1-D6 (§ 4), coup d'œil aux outils existants (§ 6) | décisions écrites ici |
| **T1** (fait) | Modèle de données, format natif (JSON), bibliothèque de points (symbole, abréviations FR/EN, consomme/produit), contrôle des comptes | tests : patrons justes et faux connus |
| **T2** (fait) | **Patron écrit** : lecture et écriture en FR et EN d'une grammaire normalisée (rangs, abréviations, `*…*`, « rép. », comptes en fin de rang, méthode de montage : champ facultatif `method` du montage, choisi d'après les patrons lus) ; lecture tolérante qui signale ce qu'elle ne comprend pas ; écriture avec répétitions retrouvées (`*2 m. end., 2 m. env.*` plutôt que la liste) | aller-retour texte → modèle → texte identique ; patrons réels du domaine public lus |
| **T3** (fait) | **Diagramme** : grille en SVG, symboles standard (Craft Yarn Council), cases « pas de maille » des diminutions, numéros de rangs, cadres de répétition, couleurs ; export SVG, PNG, PDF | diagrammes de points connus (côtes, point de riz, dentelle, torsade) comparés aux livres |
| **T4** (fait) | **T4a** : application web (chargement d'un patron, texte et
diagramme côte à côte), sélection partagée texte ↔ diagramme (case → morceau du patron par `source`). **T4b**, **édition à la souris** : clic, rectangle, Maj/Ctrl, sélection d'un motif ; palette de points ; insérer, supprimer, copier un bloc ; créer une répétition ; annuler/refaire ; texte et comptes recalculés à chaque changement | scénario d'édition joué de bout en bout |
| **TB** (fait) | **Bords, reprises et assemblage**, un seul mécanisme : une pièce ou une partie qui **part de boucles déjà dans le graphe** au lieu d'un montage. Cas : montage provisoire (boucles reprises plus tard) ; mailles relevées sur une lisière ou un bord rabattu ; **fil de récupération ou rang coupé** (talon rapporté : boucles libérées en dessous, pieds des mailles du dessus ouverts, décalés d'une demi-maille, mailles de plus aux coins) ; steek (coupe puis relevé sur le bord coupé) ; grafting, rabattage à trois aiguilles. Format : départ par boucles comme autre possibilité que `castOn` (fichiers existants valides) | chaussette à talon rapporté et gilet à steek : comptes justes, boucles reprises les bonnes |
| **T5** (fait) | **Rendu 2D du tricot** : (a) carte de mailles géométrique (chaque maille posée sur les boucles qu'elle consomme : les diminutions inclinent les colonnes comme dans le vrai tricot, la dentelle s'ouvre) ; (b) aspect du tissu (V de l'endroit, picots de l'envers, croisements des torsades, couleurs) ; sélection et édition aussi sur ce rendu | rendus comparés à des photos d'échantillons |
| **T6** (a fait) | Abandonnée le 2026-12-22, **reprise le 2026-12-23** à la demande de l'utilisateur : tricots en rond en volume, portés ou étalés au sol (`doc/RENDU.md`). 3D (D5) : (a) surface : maillage tiré du graphe de mailles, relaxé par ressorts ; montre les **formes** (bonnet, talon de chaussette, raglan, volants), gondolement du jersey, ondulation des côtes ; (b) fil : simulation au niveau du fil sur un petit échantillon (travaux de recherche, coûteux) | (a) bonnet et talon reconnaissables |
| **TP** | **Lecture de patrons en PDF** (§ 3 bis) : P1 PDF affiché à côté du modèle ; P2 texte et diagrammes vectoriels lus ; P3 texte libre ramené à la grammaire de T2 ; P4 diagrammes et pages scannés | patrons PDF réels (achetés ou gratuits) lus, comptes justes |
| **T7** | **Usage en tricotant** : mode suivi (rang courant surligné, compteur, repères), tablette, export PDF du patron complet (texte + diagramme + légende) | patron suivi pour de vrai sur un ouvrage |

Ordre conseillé : T1 → T2 → T3 → T4 donnent déjà un outil utile (patron ↔ diagramme, éditable, vérifié), puis TB ;
TP ensuite (il s'appuie sur la grammaire de T2, les symboles de T3 et l'édition de T4 pour corriger) ; P1
peut venir plus tôt, il est simple et sert dès le début ; T5 apporte le « à quoi ça ressemble » ; T6 seulement
si la forme 3D compte pour les ouvrages visés ; T7 quand l'outil sert pour de bon.

## 3 bis. Lecture de patrons en PDF (TP)

Les PDF du commerce mêlent texte libre, tableaux de tailles, diagrammes et photos. Une lecture entièrement
automatique n'est pas réaliste : on vise une lecture **assistée**, où l'outil propose, signale ce qu'il
n'a pas compris, et l'utilisateur corrige ; le **contrôle des comptes** (T1) sert de garde-fou.

- **P1. Affichage** : le PDF dans l'outil (pdf.js), à côté du modèle ; sélection d'une zone à la souris
  (« ceci est le rang 5 », « ceci est le diagramme A ») ; déjà utile seul pour suivre un patron (T7).
- **P2. Texte et diagrammes vectoriels** : texte avec ses positions (colonnes, tableaux) ; choix de la
  taille dans `68 (72-76-80)` ; diagrammes faits avec un logiciel (Stitchmastery…) : symboles souvent écrits
  avec une **police de tricot**, donc lisibles comme des caractères placés sur une grille (table police →
  point, une par police rencontrée).
- **P3. Texte libre** : règles pour les tournures courantes (« répéter de * à * », « jusqu'à la fin du
  rang », « tricoter les mailles comme elles se présentent ») ; le reste est traduit par l'utilisateur (D7) ; tout résultat passe par la grammaire de T2 et le contrôle des comptes ; ce qui reste ambigu
  (« en même temps », « continuer dans le point établi ») est montré à l'utilisateur.
- **P4. Images** : diagrammes en image et pages scannées : grille détectée, symboles reconnus par
  comparaison à la bibliothèque de points (et couleurs pour le jacquard) ; OCR du texte (Tesseract.js).

Vérification : un jeu de patrons PDF réels (gratuits ou achetés par l'utilisateur, **jamais copiés dans un
dépôt public**), avec le modèle attendu écrit à la main pour quelques-uns.

## 4. Décisions (T0)

D1-D5 : **décidées comme recommandé** (2026-12-20). D4 complétée : la lecture des PDF devient l'étape TP.
D6 : **outil personnel pour le moment** (2026-12-20), nom **Mailleur ami** (2026-12-20, sur « meilleur ami »). D7 : **règles seules, en local** (2026-12-22, après un premier choix pour Claude, retiré).

- **D1. Plateforme.** (a) application web hors ligne (TypeScript, SVG pour la grille, Canvas/WebGL pour les
  rendus, Three.js pour la 3D ; marche sur PC et tablette, comme HydroK mobile) ; (b) Python + Qt (bureau) ;
  (c) C++. **Recommandé : (a)**, la souris, le SVG et la tablette (T7) y sont naturels ; le modèle (T1, T2)
  écrit sans dépendance à l'affichage, testable en ligne de commande.
- **D2. Tricot couvert en v1.** Recommandé : tricot **à la main**, à plat et en rond ; textures endroit/envers,
  dentelle, torsades, jacquard. Écartés au début : tricot à la machine (le format Knitout de CMU pourrait venir
  plus tard en sortie), double face, brioche, rangs raccourcis (à mettre dans le modèle dès T1 si voulus : ils
  cassent la notion de rang complet).
- **D3. Langues du patron écrit** : FR et EN (recommandé), abréviations modifiables.
- **D4. « Lire un patron » jusqu'où ?** Les patrons publiés sont en langue libre (« en même temps »,
  « continuer dans le point », tailles multiples `68 (72-76)`). Recommandé : v1 = grammaire normalisée et
  tolérante + import de diagrammes en JSON/CSV ; tailles multiples en T2 si utiles ; lecture de PDF libres
  (éventuellement par un modèle de langue) plus tard, hors du cœur.
- **D5. 3D.** Recommandé : 2D d'abord (T5) ; 3D surface (T6a) seulement pour les ouvrages à forme ; 3D au
  niveau du fil (T6b) écartée sauf envie (beaucoup de travail pour un petit échantillon).
  Décidé le 2026-12-22 : pas de 3D ; **révisé le 2026-12-23** : T6a faite pour les tricots en rond (T6b écartée).
- **D7. Modèle de langue pour le texte libre des PDF (P3).** (a) règles seules, tout hors ligne ; (b) règles
  puis modèle de langue (API Claude) en option, sur demande, pour ce que les règles ne lisent pas (réseau,
  clé, coût, le texte du patron envoyé au service). **Recommandé : (b)**, le contrôle des comptes rattrapant
  ses erreurs.
- **D6. Usage et diffusion** : outil personnel ou public (dépôt, GPL 3 comme les autres codes), nom.

## 5. Risques

- Lecture du texte libre et des PDF (D4, TP) : le plus gros risque de dérive ; garder la grammaire de T2
  nette, la lecture des PDF en dehors du cœur, et viser l'assistance plutôt que l'automatique.
- Torsades, rangs raccourcis, mailles glissées sur plusieurs rangs : le graphe doit les porter dès T1, sinon
  refonte.
- Rendu 2D « réaliste » : la carte géométrique (T5a) est sûre ; l'aspect du tissu (T5b) demande des essais.
- 3D : coût élevé pour un gain limité aux formes.

## 6. Existant à regarder (T0)

Stitch Maps (carte de mailles géométrique, web, fermé), Stitchmastery (diagrammes, payant), KnitML (XML
d'un patron, abandonné), Knitout et les outils du Textiles Lab de CMU (tricot à la machine), KnitCompanion
(suivi de patron) ; articles : Kaldor et al. 2008 (simulation au niveau du fil), Yuksel et al. 2012
(*stitch meshes*), Narayanan et al. 2018 (tricot de maillages 3D). But : reprendre les idées et un format
d'échange si l'un convient, pas refaire un outil qui existe déjà en libre.

## 7. Avancement

- **T1 fait** (2026-12-20) : `src/model/` (points, format natif, lecture tolérante, graphe de mailles, contrôle
  des comptes), détail dans `doc/MODELE.md` ; 46 tests (`npm test`) sur 9 patrons justes (côtes, plumes et
  éventail, châle triangle, torsade, bonnet en rond, rangs raccourcis, talon en rond, jacquard et mosaïque,
  rabattages) et 7 faux (répétition qui ne tombe pas juste, mailles qui manquent ou restent, compte ou côté
  annoncé faux, diminutions répétées trop de fois, point et fil inconnus) ; types vérifiés (`npm run check`).
  Rangs raccourcis et allers et retours dans un tricot en rond portés par le modèle (aiguille à curseur).
  Symboles des points laissés à T3.
- **T2 fait** (2026-12-20) sauf la lecture de patrons réels : `src/text/` (écriture canonique FR et EN relue à
  l'identique, lecture tolérante des variantes courantes, répétitions retrouvées), détail dans `doc/TEXTE.md` ;
  73 tests en tout. Point `sl` (glissée, fil côté envers) et `castOn.method` (texte libre) ajoutés au modèle.
  **Patrons réels** (3 gratuits, hors dépôt) : la grammaire en lit peu ; ce qui manque est structurel (tailles
  multiples, instructions sans « Rang n : », points nommés et repris, repères, mesures) : `doc/TEXTE.md`,
  « Patrons réels : constats ».
- **T2 bis fait** (2026-12-20) : tailles (choix à la lecture, variantes par grosseur de fil), rangs sans numéro,
  rangs nommés et repris, phrases après les instructions, titres de section, trou du tournant de talon
  (`before: "gap"` dans le modèle) ; 82 tests. Talon des chaussettes Galt lu en entier (le contrôle s'arrête là
  où le patron a sa propre note). Restent pour plus tard (avec TP) : points nommés et repris (« as set »),
  repères (`to 1 st before instep`), mesures, diagrammes cités.
- **Scarlet Cardigan** (2026-12-20, PDF fourni par l'utilisateur, anglais et français) : marqueurs ajoutés au
  modèle (`pm`, `sm`, `rm`, `before: "marker"`), rangs raccourcis à l'allemande (`until` négatif au-delà du
  trou), mise en page des PDF (lignes coupées), tailles en alternance, formes développées, copies de rangs
  (`Work as Row 1`) ; dos lu en entier, comptes justes dans les dix tailles et les deux langues ; 90 tests.
  Restent : i-cord, relevés (TB), mesures, repères nommés autres que les marqueurs (`before instep`).
- **T3 fait** (2026-12-20, `doc/DIAGRAMME.md`) : grille SVG vue de l'endroit, symboles du CYC, équivalents sur
  l'envers, colonnes par alignement optimal (plumes et éventail sans case vide, cases grises des diminutions et
  augmentations), cases en attente des rangs raccourcis, couleurs des fils, cadres de répétition sur toute la
  hauteur du motif, numéros, légende FR/EN ; outil `src/cli/diagramme.ts` ; 99 tests. Marqueurs dessinés et
  numéros toujours visibles : 2026-12-25 ; motif seul : 2026-12-26.
- **Maquette de l'interface** (2026-12-20, `doc/maquette/index.html`, `apercu.png`, page statique) : en-tête
  (pièce, taille, langue, PDF, export), texte FR/EN/PDF à gauche, diagramme au centre (tricot entier, motif seul,
  rendu 2D dessous), palette, édition, sélection, contrôle et suivi (T7) à droite ; une seule sélection pour toutes
  les vues. T4 découpé (proposition, sans décision) : T4a visualiseur et sélection, T4b édition. Question ouverte de
  T4b : un clic dans un motif répété change-t-il toutes les répétitions ou une seule ?
- **T4a fait** (2026-12-22, `doc/APPLICATION.md`) : application en une page hors ligne (`npm run build`,
  `dist/mailleur_ami.html`), texte et diagramme côte à côte, sélection partagée dans les deux sens (répétitions
  marquées), contrôle des comptes cliquable, légende, tailles, pièces, exports JSON, texte, SVG, PNG, impression ;
  121 tests et scénario de 15 étapes dans Firefox. Non essayé : Chrome, Safari, vraie tablette.
- **Patrons de base faits** (2026-12-23, `doc/BASES.md`, `src/base/`) : « Nouveau… » calcule dix-huit ouvrages (accessoires, pulls et
  gilets, chaussettes, châles) d'après l'échantillon et une taille aux mesures modifiables, avec le point au choix. Menu d'accueil à la
  place des exemples. Reste : `doc/BASES.md`, « Suite ».
- **T6a faite** (2026-12-23, `doc/RENDU.md`, « Tricots en rond, en volume ») : l'onglet Tricot montre l'ouvrage assemblé, porté (corps
  invisible) ou étalé au sol ; une pièce en rond n'est plus montrée dépliée. Ouvrages de « Nouveau… » et 16 des 22 vrais PDF.
  Restent : exports et impression en volume, poncho en deux panneaux, essai sur un vrai téléphone, comparaison à un vrai tricot.
- **T4b fait** (2026-12-22, `doc/EDITION.md`) : édition à la souris et au clavier (palette, fils, supprimer, doubler,
  répéter, copier et coller, annuler et refaire, nouveau patron). **Décision** : une modification touche toutes les
  répétitions ; « Détacher » en sépare une. Règle : le rang modifié prend toujours les mêmes mailles au rang d'en
  dessous. 146 tests, 25 étapes dans Firefox.
- **TB fait** (2026-12-22, `doc/ASSEMBLAGE.md`) : `start` à la place de `castOn` (aiguille, attente, montage provisoire,
  fil de récupération, bords droit, gauche, haut, bas), tricot en rond coupé (`cut`), assemblages (`joins`), points `waste`
  et `hold`, écrits et relus en FR et EN. Chaussette à talon rapporté et gilet à steek : comptes justes, boucles reprises
  vérifiées une à une. Restent : tournures des patrons publiés (TP), édition des départs à la souris.
- **TP commencé** (2026-12-22, `doc/PDF.md`), D7 révisée par l'utilisateur : **pas de service extérieur**. Texte du PDF
  extrait dans la page (pdf.js, hors ligne), patrons publiés lus par des règles (`src/text/prose.ts`) : longueurs en
  rangs, mailles relevées, comptes annoncés vérifiés, passages à traduire signalés avec leur page. Scarlet Cardigan : dos
  et épaules justes dans les dix tailles, en FR et EN. La version Claude a été retirée. **Phrases traduites dans la page**
  (`src/text/phrases.ts`) : retenues pour les patrons suivants, nombres adaptés à la taille et signalés ; export en JSON.
  **Pièces réunies et « en même temps »** (`src/text/prose.ts`, `row_tools.ts`) : corps et manches du Scarlet Cardigan
  justes dans les dix tailles, en FR et EN.
  **Chaussettes** (`src/text/prose_heel.ts`) : Galt justes dans les quatre tailles et trois grosseurs de fil, dans les
  deux sens ; choix du fil dans la page ; augmentations levées ajoutées aux points.
  **Points définis puis cités** (`src/text/prose_stitches.ts`) : bonnet Bergère de France lu en entier (torsade,
  astrakan, « comme elles se présentent », mailles relevées sur les grands côtés).
  **Bordures** (`src/text/prose_edges.ts`, modèle `beside` et `cord`) : i-cord, bande de boutonnage et boutonnières ;
  Scarlet Cardigan lu en entier, sans erreur, dans les dix tailles, en FR et EN ; manche reliée à l'emmanchure.
- **T5 fait** (2026-12-22, `doc/RENDU.md`) : onglet Tricot, pièce dessinée maille à maille ; places calculées depuis le graphe
  (`src/render/` : relaxation avec rotations locales, Cholesky creux), brin dessus ou dessous selon le point ; sélection et
  édition depuis ce dessin ; exports SVG et PNG. 252 tests, 49 étapes Firefox ; corps du Scarlet Cardigan en 5XL en 3 s.
  Reste à comparer à des photos d'échantillons (proportions réglées à l'œil).
- **Pour reprendre** (2026-12-22, sessions 127 et 129) : lecture essayée sur six patrons gratuits jamais vus (sept PDF,
  `patrons_pdf/nouveaux/`, hors dépôt) : trois lus en entier ou presque (Bernat, Søstrene Grene, châle A458) ; **panneaux de torsades et
  rangs qui citent un diagramme écrit** lus ensuite (`src/text/prose_panel.ts` ; dentelle du châle DK834), puis **encolures et épaules à deux
  pelotes** (`src/text/prose_halves.ts` ; pull à torsades DK847 lu en entier, sauf ses rangs « trous »), puis **col relié
  à l'encolure et coutures** (`src/text/prose_seams.ts` ; DK847 assemblé, col de Bernat), puis **diagrammes en image** (`src/pdf/drawn.ts`), puis **bordure de châle
  reliée** (`src/text/prose_border.ts` ; châle DK834 en entier, sans erreur), puis **encolure un côté après
  l'autre** et emmanchures à plat (`src/text/prose_sides.ts`, `prose_ends.ts` ; essayées sur un pull Red Heart), puis **fils, motif
  répété et rangs annoncés ensemble** (`src/text/prose_yarns.ts`, `prose_groups.ts`), puis **manches augmentées « en même
  temps »** (`src/text/prose_along.ts`), puis **col et coutures d'un
  pull à plat** (`src/text/prose_collar.ts`, `prose_seams.ts`), puis **rabattage ajouré** (point
  `yobo`) : pull Red Heart lu sans erreur ; **teintes des fils**
  au choix dans l'application (`doc/APPLICATION.md`) ; puis **patrons Bergère de France** (`src/text/house.ts`, `prose_steps.ts`,
  `prose_bands.ts`), puis **boutonnières, gilet ouvert et bordures posées** (`prose_trims.ts` ; gilets 4747 et 4721, pull 3544 lus sans
  erreur et assemblés), puis **rangs décrits un par un** (`prose_walk.ts` ; débardeur 3518 lu sans erreur et assemblé),
  puis **maille double** (points `k1b`, `p1b` ; poncho 4898 lu sans erreur et assemblé),
  puis **grafting** (`prose_graft.ts` ; pointe des chaussettes Galt, tours de cou, épaules),
  puis **sept autres patrons jamais vus** : raglan NORO lu en S sans erreur et assemblé (`noro.ts`), rangs nommés et passages
  réservés à des tailles (`prose_named.ts`, `prose_sizes.ts`), puis **raglan en rond par parties et ourlets en i-cord**
  (`prose_raglan.ts`, `prose_hem.ts` ; pull Cascade DK699 dans ses sept tailles), puis **jacquard en image et empiècement rond**
  (`src/pdf/coloured.ts`, `prose_ring.ts`, `prose_colour.ts`, `prose_yoke.ts` ; pull Cascade W901 dans ses six tailles), puis **pull de haut en bas
  commencé à plat** (`prose_topdown.ts` ; Cascade W817 dans ses neuf tailles), puis **panneaux entre marqueurs et épaules en rangs
  raccourcis** (`prose_zones.ts`, `prose_shoulders.ts` ; Cascade C402 dans ses huit tailles, sans erreur), puis **motif par ses
  rangs, pouce, passages repris** (`prose_pattern.ts`, `prose_thumb.ts`, `prose_given.ts` ; Red Heart RHK0115 sans erreur) et **bas séparé
  en deux** (`prose_split.ts` ; Cascade A421 dans ses dix tailles),
  puis **tours comptés depuis un marqueur et encolure en V** (`prose_flow.ts`, `prose_vneck.ts` ; Léopold dans ses dix-huit tailles,
  français et anglais, `doc/PDF.md`, « Résultat »), puis **façons de faire au choix** (`prose_ways.ts`, `prose_shawl.ts` : corps
  cintré, col châle). **Motifs de jacquard** faits le 2026-12-24, puis intarsia, tricot double (chaussettes, un motif par face) et
  intarsia reconnu dans un patron lu (2026-12-29, `doc/MOTIFS.md`, `doc/PDF.md`). Suite au choix :
  d'autres patrons jamais vus (`doc/PDF.md`, « Suite »). **T7 fait** (`doc/SUIVI.md` : mode « Suivre »,
  avancement gardé, repères, impression en feuilles) ; reste à l'essayer sur un ouvrage et une vraie tablette. Contrôle : `../outils_mailleur/verifier.sh` et `nouveaux.sh` (hors dépôt) ;
  aspect du tricot : `../outils_mailleur/planche.sh`. L'avis de l'utilisateur sur la seconde version du dessin (devant,
  derrière) n'est pas encore donné en détail.
- Décidé après T1 (2026-12-20) : méthode de montage (`method`) avec T2 ; étape TB « bords, reprises et
  assemblage » après T4 (montage provisoire, mailles relevées, talon rapporté, steek, grafting).
