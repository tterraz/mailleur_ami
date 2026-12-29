# Modèle et format natif (T1)

Code : `src/model/` (sans dépendance à l'affichage). Tests : `tests/`, patrons d'essai `tests/patrons/justes/`
et `tests/patrons/faux/`.

## Points (`stitches.ts`)

Un point **consomme** des boucles de l'aiguille gauche et en **produit** sur l'aiguille droite. Chaque boucle
produite dit de quelles boucles consommées elle vient (`from`, indices dans l'ordre du travail) et comment :
`knit`, `purl`, `yarnover` (jeté), `slip` (la même boucle, allongée), `castOn`, `pickup` ; plus `twisted`
(torse), `below` (maille double : piquée dans la maille du rang d'en dessous, celle de l'aiguille est lâchée), `lean` (sens d'une diminution ou d'une augmentation), `cross` (torsade : devant ou derrière),
`yarnSide` (maille glissée). Le rabattage (`bo`) consomme une boucle et la ferme.

Bibliothèque : `k`, `p`, `ktbl`, `ptbl`, `k1b`, `p1b` (mailles doubles, endroit et envers ; erreur au-dessus d'une maille montée), `yo`, `kfb`, `kpk`, `pkp` (trois mailles dans une), `m1l`, `m1r`, `m1p`, `lli`, `lri`, `llip`, `lrip` (augmentations levées, gauche et droite, endroit et envers), `k2tog`, `ssk`, `p2tog`, `ssp`,
`k3tog`, `p3tog`, `sk2p`, `s2kp`, `sl` (fil du côté envers du tricot), `sl-wyib`, `sl-wyif`, `co`, `bo`, `yobo` (jeté rabattu aussitôt, dans un rabattage ajouré : ni boucle prise, ni boucle laissée), `pu`, `waste` (fil de récupération), `hold` (mise en attente) ; abréviation et nom en français et en
anglais (point de départ de T2), équivalent sur l'envers pour les diagrammes à plat (T3).

Torsades construites d'après leur nom, notation du Craft Yarn Council : `a/bLC`, `a/bRC` (a mailles croisent
devant, vers la gauche ou la droite, par-dessus b), `a/bLPC`, `a/bRPC` (mailles du dessous à l'envers), a et b
de 1 à 6. Exemple : `2/2LC` = 2 m. sur l'aiguille à torsade devant, 2 m. end., puis les 2 m. de l'aiguille à
torsade.

## Format natif (`pattern.ts`, `validate.ts`, `io.ts`)

Un patron est un fichier JSON :

```json
{
  "format": "mailleur-ami",
  "version": 1,
  "title": "Côtes 2/2",
  "yarns": {"A": {"color": "#1f3a5f", "name": "bleu"}},
  "pieces": [
    {
      "name": "écharpe",
      "construction": "flat",
      "castOn": {"n": 24},
      "rows": [
        {"repeat": [{"row": [{"rep": [{"st": "k", "n": 2}, {"st": "p", "n": 2}], "until": 0}], "count": 24}], "times": 10}
      ]
    }
  ]
}
```

- **Pièce** : `construction` `flat` (à plat) ou `round` (en rond), `castOn` (nombre de mailles montées, fil,
  `method` : méthode en texte libre, sans effet sur les comptes) ou `start` (départ sur des mailles d'une autre pièce,
  `doc/ASSEMBLAGE.md`, comme `cut` et les assemblages `joins`), `beside` (mailles d'un bord tricotées une à une avec
  la pièce) et `cord` (i-cord : en rond, mais avec deux bords), voir `doc/ASSEMBLAGE.md`, `intarsia` (couleurs en
  intarsia plutôt qu'en jacquard, « Couleurs en intarsia. » dans le texte ; `src/model/intarsia.ts`),
  `double` (tricot double, réversible : nom de l'autre fil, `doc/MOTIFS.md` ; « Tricot double avec B. »),
  `firstSide` (à plat : côté du premier rang, endroit par défaut), `yarn` (fil par défaut), `rows`.
- **Rang** `{"row": [...]}` : `side` annoncé (`RS` endroit, `WS` envers ; comparé au calcul), `turn` (rang
  raccourci : on tourne avant la fin), `count` (mailles annoncées en fin de rang ; comparées au calcul),
  `yarn`, `note`. En rond seulement : `hem` (bord replié : chaque maille du tour se tricote avec une maille du montage, donc autant de mailles,
  erreur `hem-count`) et `reversed` (l'ouvrage est retourné après ce tour) ; ils ne changent ni les comptes ni le diagramme, la 3D les suit
  (`src/render/brim.ts`).
- **Répétition de rangs** `{"repeat": [...], "times": n}` (« rangs 3 à 10 : répéter 4 fois »), imbricable.
- **Point** `{"st": "k", "n": 3}` (3 fois) ou `{"st": "k", "until": 2}` (jusqu'à 2 mailles de la fin du rang ;
  `until: 0` = jusqu'à la fin), `yarn` (jacquard ; « B/B » dans une pièce en tricot double : les deux mailles de la paire dans ce fil, erreur `pair-yarn` ailleurs). Avec `"before": "gap"`, `until` compte depuis le trou du
  dernier tournant fait dans ce sens (tournant de talon : « p to 1 st before gap » ; négatif au-delà du trou,
  rangs raccourcis à l'allemande : « jusqu'à 2 m. après le dernier tour » = `until: -2`), erreur `no-gap` s'il
  n'y en a pas ; avec `"before": "marker"`, jusqu'au marqueur suivant dans le sens du travail (`no-marker`).
- **Marqueurs** : points `pm` (placer), `sm` (glisser), `rm` (retirer), sans boucle consommée ni produite. Un
  marqueur se tient entre deux boucles de l'aiguille ; il suit le tricot d'un rang à l'autre, glissé ou non
  (`sm` vérifie seulement qu'il est là : avertissement `no-marker`), et d'une pièce à celle qui repart de son aiguille
  (`needle`), sauf s'il est au bord des mailles reprises.
- **Patron** : `size`, taille retenue quand le patron en donne plusieurs (le modèle n'en porte qu'une).
- **Répétition de points** `{"rep": [...], "times": n}` ou `{"rep": [...], "until": m}` (« *…* jusqu'à la fin »).

Les répétitions restent dans le patron comme structure ; elles ne sont dépliées qu'au calcul. Lecture
tolérante : une clé inconnue est signalée et ignorée ; tout le reste (type, point ou fil inconnu, `n` et
`until` ensemble…) est une erreur, avec le chemin JSON de l'élément. `writePattern` écrit une forme
canonique (une valeur courte par ligne, 120 colonnes) : relire puis réécrire un patron rend le même texte.

## Graphe de mailles et contrôle des comptes (`fabric.ts`)

`knitPattern` tricote chaque pièce rang par rang sur une aiguille simulée :

- **Aiguille** : boucles vivantes dans le sens du travail sur l'endroit (indice 0 = première maille d'un rang
  endroit, la plus à droite vue de l'endroit) et un curseur. Un rang endroit consomme vers les indices
  croissants, un rang envers vers les indices décroissants ; les boucles produites prennent la place des
  boucles consommées.
- **Fin de rang** : à plat, ou après `turn`, on tourne le travail (le côté change, le curseur reste) ; en rond,
  un tour endroit fini reprend au début. Ainsi un rang raccourci laisse les mailles restantes en attente, et
  un talon en allers et retours sur une partie d'un tricot en rond se décrit sans rien d'autre.
- **Début du tour passé** : en rond, un rang raccourci (`turn`) qui arrive au début du tour continue de l'autre côté (dos d'un
  empiècement rehaussé). L'aiguille commence toujours au début du tour : les mailles faites sont à ses deux bouts, et `crossed`
  donne le nombre de points faits avant le passage. Le tour suivant s'arrête au début du tour. Un rang sans `turn` ne passe pas.
  « Jusqu'au marqueur » et « jusqu'au trou » voient aussi ceux de l'autre côté du début du tour.
- **Montage** : la dernière maille montée est la première tricotée.

Résultat (`Fabric`) : boucles (`Loop` : point qui l'a produite, boucles parentes, nature, fil ; une maille
glissée garde le fil de sa boucle), points (`StitchNode` : boucles consommées et produites, rang, côté,
origine dans le patron = chemin JSON et rang de chaque répétition englobante, pour l'édition de T4), rangs
(côté, points, mailles sur l'aiguille, rang raccourci ou non), boucles vivantes à la fin.

Diagnostics, au rang près (rangs numérotés après le montage, répétitions dépliées) et sur l'élément du patron
en cause :

| Code | Gravité | Cas |
|---|---|---|
| `not-enough-loops` | erreur, arrêt | un point demande plus de mailles qu'il n'en reste dans le rang |
| `loops-left` | erreur, arrêt | mailles non tricotées en fin de rang sans `turn` |
| `repeat-uneven` | erreur, arrêt | une répétition « jusqu'à » ne tombe pas juste (« il reste 2 mailles ») |
| `until-past` | erreur, arrêt | « jusqu'à m mailles de la fin » alors qu'il en reste moins |
| `empty-repeat`, `nested-until` | erreur, arrêt | répétition « jusqu'à » sans maille consommée, ou contenant un autre « jusqu'à » |
| `count` | erreur | nombre de mailles annoncé ≠ calcul ; le calcul continue |
| `side` | avertissement | côté annoncé ≠ côté calculé |

Une erreur de structure arrête le calcul de la pièce (`complete: false`) : les erreurs suivantes n'en seraient
que la conséquence.

## Hors de T1

Tailles multiples `68 (72-76)` (T2 si utiles), repères, rangs raccourcis à enroulement (w&t, maille double) comme
points et brioche (écartés en v1, D2).
