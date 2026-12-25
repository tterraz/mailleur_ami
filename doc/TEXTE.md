# Patron écrit (T2)

Code : `src/text/` (`writeText`, `readText`, `findRepeats`, lexique `lexicon.ts`). Tests : `tests/text.test.ts`,
textes de référence `tests/textes/en/`, `tests/textes/fr/` (forme canonique de chaque patron juste),
variantes `tests/textes/variantes/`.

## Forme canonique

`writeText(patron, 'fr' | 'en')` écrit une forme que `readText` relit à l'identique (texte → modèle → texte),
et qui tricote pareil que le patron de départ. Exemple :

```
# Point plumes et éventail

Multiple de 18 mailles.

## échantillon

Monter 36 m.
Rang 1 (end.) : m. end. jusqu'à la fin. (36 m.)
Rang 2 (env.) : m. env. jusqu'à la fin.
Rang 3 (end.) : *[2 m. ens. à l'end.] 3 fois, [1 jeté, 1 m. end.] 6 fois, [2 m. ens. à l'end.] 3 fois*, rép. de * à * jusqu'à la fin. (36 m.)
Rang 4 (env.) : m. end. jusqu'à la fin. (36 m.)
Répéter les rangs 1 à 4 encore 2 fois.
```

```
Row 3 (RS): *[k2tog] 3 times, [yo, k1] 6 times, [k2tog] 3 times; rep from * to end. (36 sts)
Rep rows 1-4 2 more times.
```

| Élément du modèle | Français | Anglais |
|---|---|---|
| titre, notes | `# Titre`, paragraphes qui suivent | idem |
| fil | `Fil A : bleu, #1f3a5f.` | `Yarn A: blue, #1f3a5f.` |
| pièce | `## nom` (omis pour une seule pièce sans nom) | idem |
| montage | `Monter 24 m. en A (méthode) et fermer en rond.` | `CO 24 sts in A (method) and join in the round.` |
| fil de la pièce | `Fil principal : A.` | `Main yarn: A.` |
| rang, tour | `Rang 3 (end.) en B : … (24 m.)` | `Row 3 (RS) in B: … (24 sts)` ; `Rnd` en rond |
| rang répété tel quel | `Rangs 3 à 10 : …` | `Rows 3-10: …` |
| répétition de rangs | `Répéter les rangs 1 à 4 encore 2 fois.` | `Rep rows 1-4 2 more times.` |
| point n fois | `3 m. end.`, `2 jetés`, sinon `[1 surjet simple] 3 fois` | `k3`, sinon `[ssk] 3 times` |
| jusqu'à | `m. end. jusqu'à la fin`, `… jusqu'aux 2 dernières m.` | `k to end`, `k to last 2 sts` |
| répétition de points | `[…] 3 fois`, `*…*, rép. de * à * jusqu'à la fin` | `[…] 3 times`, `*…; rep from * to end` |
| fil d'un point | `1 m. end. en B` | `k1 in B` |
| rang raccourci | `…, tourner.` | `…, turn.` |
| tout rabattre | `Rabattre toutes les m.` | `BO all sts.` |
| bord replié, sur la ligne après le tour | `Bord replié : chaque m. de ce tour se tricote avec une m. du montage.` | `Folded hem: each st of this round is worked together with a cast-on st.` |
| ouvrage retourné, de même | `Ouvrage retourné : l'autre face devient l'endroit.` | `Work turned inside out: the other side is now the right side.` |

Les numéros de rangs sont ceux de la première fois ; après « répéter… encore n fois », la numérotation
reprend au rang suivant les répétitions. Les notes de rang (`note`) ne sont pas écrites.

`findRepeats(rang, complet)` (option `findRepeats` de `writeText`) retrouve les répétitions d'un rang écrit
maille par maille (bloc le plus couvrant, puis le plus court) : `k1, *yo, k2tog; rep from * to last st, k1`.
Un rang qui a déjà des répétitions n'est pas touché ; les couleurs comptent.

## Lecture tolérante

`readText(texte, langue)` lit la forme canonique et les variantes courantes ; casse, accents, points des
abréviations et espaces n'importent pas. Exemples lus (`tests/textes/variantes/`) :

- anglais : `Cast on 36 stitches.`, `Row 1 (RS): Knit.` (tout le rang), `(K2tog) three times`,
  `repeat from * to end of row`, `rep from * to last 2 sts, k2`, `Knit across`, `Repeat Rows 1-4 twice more`,
  `C4F`, `C4B`, `T3F`, `LT`, `skp`, `sl1, k1, psso`, `cdd`, `yfwd`, `M1` ;
- français : `Monter 80 m. avec un montage tubulaire, fermer en rond.`, `tricoter toutes les mailles à
  l'endroit`, `tout à l'envers`, `3 fois 2 m. ens. à l'end.`, `6 fois (1 jeté, 1 m. end.)`, `*…* 8 fois`,
  `répéter de * à * jusqu'à la fin du rang`, `Rabattre toutes les mailles restantes`.

Ce qui n'est pas compris est signalé avec sa ligne (`unknown-phrase`, `unparsed-line`…) et laissé de côté ;
le patron est rendu quand même, et le contrôle des comptes (T1) montre la conséquence. Avertissements :
numéro de rang inattendu, `w&t` lu comme un simple « tourner », « Repeat rows 1-2 9 times » lu comme 9 fois
en tout (« 9 more times » : en plus).

`detectLanguage(texte)` devine la langue.

## Tailles, rangs sans numéro, rangs nommés (T2 bis)

- **Tailles** : `readText(texte, langue, { size, variant })`. La ligne `Sizes: S (M, L, XL)` ou `Tailles : 2 (4-6-8)
  ans` donne les noms (rendus dans `sizes`) ; `size` choisit la taille par rang (0 = première) ou par nom ; sans
  `size`, la première, avec un avertissement. Chaque nombre donné par taille est remplacé avant la lecture :
  `60[64, 68, 72]`, `86 (94-102)` (première taille devant la parenthèse) ou `(40, 48, 64, 72)(32, 40, 48, 56)`
  (une valeur par taille, un groupe par variante, par exemple par grosseur de fil : `variant`). Le modèle ne
  porte qu'une taille (`size` du patron, écrit `Size: L.` ou `Taille : L.`).
- **Rangs sans numéro** : `Next row (RS): …`, `Au rg suivant, …`, `K 2 rounds.`, `Tricoter 1 rg endroit sur les
  13 m. restantes.` (compte 13), `Rabattre…`, `Bind off loosely in rib.`.
- **Rangs nommés** : `Decreasing Round A: …`, `Gusset round 3: …`, `Heel Flap Row B (WS): …` ; repris par
  `Repeat Decreasing Rounds A & B another 4 more times`. Une répétition de rangs qui précèdent juste les répète ;
  de rangs écrits plus haut (`Repeat Row 1 one more time`), en tricote une copie. Une numérotation qui repart
  à 1 commence une nouvelle partie (talon, pied).
- **Phrases après les instructions** : `Turn.`, `84 sts.`, `2 sts decreased.`, `(4 sts decreased)` ; les autres
  sont signalées (avertissement) et laissées. Une ligne qui enchaîne plusieurs répétitions est coupée.
- **Titres de section** (ligne courte sans chiffre : `Heel Flap`, `Gusset`) : note du rang suivant.
- **Trou du tournant** (talon) : `p to 1 st before gap`, `m. env. jusqu'à 1 m. avant le trou` → point `until`
  avec `before: "gap"`, compté depuis la première boucle laissée au dernier tournant fait dans le même sens.
- **Mesures** (`until work measures…`, `A 16 cm de hauteur`) : erreur `measure`, « nombre de rangs à donner ».

## Patrons publiés (après T2 bis, avec le Scarlet Cardigan)

- **Mise en page des PDF** (texte de `pdftotext -layout`) : une ligne en retrait de 6 blancs ou plus continue
  la précédente (colonne des instructions) ; une ligne qui commence par une minuscule, un chiffre ou une
  parenthèse après une ligne sans ponctuation finale aussi (phrase coupée) ; numéro de page seul retiré.
- **Tailles en alternance** : `XXS (XS) S (M) L (XL)`, `120 (124) 132 (138) 144 (152)`. Une valeur absente pour
  la taille retenue (texte explicatif) : avertissement `size-missing`.
- **Formes développées**, ramenées aux formes courtes avant la lecture (tableau `LONG` de `read.ts`) :
  `glissez 2 m comme à l'envers fil tenu vers l'arrière`, `Travaillez en m end jusqu'au marqueur`, `1 m end bien
  serrée`, `jusqu'à ce qu'il vous reste 32 m sur l'aiguille`, `il vous reste 34 m sur l'aiguille` (retiré),
  `jusqu'à 2 m après le dernier tour (…)`, `tournez`, `travaillez de * à * 3 fois`, `AugD`, `AugG`,
  `sjs` ; `slip 2 sts purl-wise with the yarn held in back`, `until there are 32 sts left on the needle`, `to the
  last 2 sts on the needle`, `to 2 sts after the last RS turn (meaning…)`, `k1 tightly`, `repeat from * to *`,
  `(1 stitch has been increased)`, `(= 238 m)`.
- **Marqueurs** : `pm`, `place marker`, `placez un marqueur` ; `sm`, `slip marker`, `glissez le marqueur` ;
  `rm` ; `k to marker`, `k to 2 sts before marker`, `m. end. jusqu'au marqueur`.
- **Copie d'un rang** : `Row 4 (WS): Work as Row 1.`, `Rang 2 (envers) : Travaillez comme le rang 1`.
- **Répétitions** : `Work Rows 1 and 2 a total of 15 times`, `Travaillez les rangs 1 et 2 : 15 fois (…)`, `… 23
  fois en tout` (sans avertissement : nombre total) ; la numérotation suivante peut compter les rangs écrits
  (`Rep rows 4-5 3 times. Row 6:`) ou les rangs tricotés.
- **Mailles glissées avant le premier rang** : `Glissez les premières 30 m de l'aiguille gauche vers l'aiguille
  droite (…)`, `Slip the first 30 sts from the left to the right needle` → `sl 30` en tête du
  rang suivant (les boucles glissées comptent juste ; le rendu les montrera allongées d'un rang).
- **Phrases sans instruction**, lues sans diagnostic : `Next row is a RS row.`, `Le rang suivant est du côté
  endroit.`, `Break the working yarn…`, `Cassez le fil…`, `Joignez un nouveau fil et travaillez comme suit :`.
  Une autre ligne finie par `:` est une introduction : avertissement `intro`.
- **Pièces** nommées d'après le titre de section qui précède leur montage (`Dos`, `Épaule droite`).

## Limites connues

Non lus : renvois à d'autres rangs (« work as for rows 1 and 2 »), mesures (« until piece measures 20 cm »),
« en même temps », « continuer dans le point établi », tailles multiples `68 (72-76)` : voir D4 et l'étape TP.
Plain `sl1` : point `sl` (fil du côté envers du tricot, la convention des patrons). Méthode de montage : texte
libre, non traduit.

## Patrons réels : constats (2026-12-20)

Trois patrons gratuits téléchargés pour l'essai, gardés hors du dépôt (`patrons_pdf/telecharges/`) : chaussettes
« Galt Socks » (Galt House of Yarn, PDF anglais), « Undertoe » (Knitty, page web anglaise), bonnet ajouré
Bergère de France (PDF français). Lignes de rangs du patron Knitty lues une à une, première taille : 1 sur 6,
puis 3 sur 6 après ajout de variantes simples (`around`, `Slp 1`, `to last stitch`, `1er rg`, `40 x 2 m.
ensemble envers`). Ce qui manquait est surtout **structurel** (1, 2 et une partie de 4 faits en T2 bis) :

1. **Tailles multiples**, dans tous les patrons : `16[18, 18, 20]`, `(40, 48, 64, 72)(32, 40, 48, 56)…`
   (une parenthèse par grosseur de fil, une valeur par taille).
2. **Instructions hors de la forme « Rang n : »** : `K 1 round.`, `Knit across the 20 instep sts.`, tours
   nommés (`Decreasing Round A:`), `Au rg suivant, …`, `Tricoter 3 rgs sur les 46 m. restantes`,
   `2ème rg et tous les rgs pairs : …`.
3. **Points nommés et repris** : « Points employés » définis une fois puis cités (`continuer point
   d'astrakan`, `work as established`, `tricoter les m. comme elles se présentent`, `9ème rg : reprendre au
   1er rg`).
4. **Repères et positions** : `K to 3 sts before LSP`, `p to last stitch before gap` (talon en rangs
   raccourcis), `PM`, début de tour déplacé.
5. **Mesures** : `until work measures 6"`, `A 16 cm (16 rgs) de hauteur` : nombre de rangs à tirer de
   l'échantillon ou à donner par l'utilisateur.
**Scarlet Cardigan** (PetiteKnit, `patrons_pdf/`, fourni par l'utilisateur, hors dépôt ; anglais et français,
dix tailles) : le dos (empiècement en rangs raccourcis à l'allemande, ligne de mailles élevées autour d'un
marqueur) est lu en entier dans les dix tailles et les deux langues, et les comptes tombent juste, jusqu'à la
note du patron « au dernier tour vous aurez 2 m sur l'aiguille ». Restent, sur l'extrait dos et épaule : mesures,
bordure i-cord (`2 m ens end torse`, mailles remises sur l'aiguille gauche), relevés de mailles (TB) ; en
anglais, `purl 25 sts until there are 34 sts left` (nombre et « jusqu'à » ensemble).

Après T2 bis : talon des chaussettes Galt (extrait recopié sans la mise en page, taille Adult S, laine
fingering : `patrons_pdf/telecharges/galt_talon_essai.txt`) entièrement lu sauf deux phrases (mesure, « This
section is worked flat… ») ; le contrôle des comptes s'arrête au dernier tournant, là où le patron prévient
lui-même que les deux dernières reprises finissent par la diminution. Patron Knitty en entier (taille M) : 30
erreurs, presque toutes sur les diagrammes cités, les mesures, les repères (`K to 1 st before instep`) et le
point « as set ».

6. Relevés de mailles et grafting en langage courant (la forme normalisée se lit depuis TB, `doc/ASSEMBLAGE.md`), diagrammes cités (`Work Heel Flap chart`, T3 et TP), mise en page
   en colonnes des PDF (le texte extrait mêle les colonnes : TP, P2).
