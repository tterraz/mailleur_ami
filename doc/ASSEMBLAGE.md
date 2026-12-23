# Bords, reprises et assemblage (TB)

Code : `src/model/assembly.ts` (prises, contrôles), `src/text/sources.ts` (écriture et lecture). Tests :
`tests/assembly.test.ts`, scénario `tests/ui/assemblage.ui.ts` ; patrons `chaussette_talon_rapporte.json`,
`gilet_steek.json`, `montage_provisoire.json`.

## Principe

Une pièce peut **partir de boucles déjà tricotées** au lieu d'un montage : `start` à la place de `castOn`. Elle ne peut
partir que d'une pièce écrite **plus haut** dans le patron. Une fois les pièces tricotées, `joins` les assemble. Les
fichiers d'avant restent valides (version 1 inchangée).

```json
{"name": "talon", "construction": "round", "start": [
  {"take": "waste-below", "of": "pied", "n": 8}, {"take": "pick-up", "n": 1},
  {"take": "waste-above", "of": "pied", "n": 8}, {"take": "pick-up", "n": 1}], "rows": []}
```

```
Départ en rond : 8 m. sous le fil de récupération de « pied » ; 1 m. relevée ; 8 m. au-dessus du fil de
récupération de « pied » ; 1 m. relevée.
Grafting : 4 m. de l'aiguille de « pied » ; 4 m. de l'aiguille de « pied », après 4 m.
```

## Où prendre les mailles

| `take` | Français | Anglais | Mailles |
|---|---|---|---|
| `needle` | de l'aiguille de | from needle of | ouvertes : dernier rang |
| `held` | en attente de | on hold from | ouvertes : point `hold` |
| `cast-on` | du montage provisoire de | from provisional cast-on of | ouvertes ; la méthode du montage doit dire « provisoire » |
| `waste-below` | sous le fil de récupération de | below waste yarn of | ouvertes : point `waste` |
| `waste-above` | au-dessus du fil de récupération de | above waste yarn of | ouvertes, décalées d'une demi-maille : n − 1 à n + 1 |
| `right-edge`, `left-edge` | relevées sur le bord droit, gauche de | picked up along right, left edge of | relevées, réparties sur les rangs |
| `top-edge`, `bottom-edge` | relevées sur le bord haut, bas de | picked up along top, bottom edge of | relevées dans les mailles rabattues ou montées |
| `pick-up`, `new` | relevée, montée | picked up, cast on | mailles de plus (coins, dessous de manche) |

- Précisions : `after` (« après 4 m. » : mailles laissées avant ; sur un bord, même « après 0 m. », les mailles
  sont prises une à une au lieu d'être réparties), `row` (« rang 5 », si plusieurs rangs ont des mailles en
  attente ; sur un bord bas : les mailles montées au cours de ce rang, sous un bras par exemple), `rows` (« rangs 1 à 16 »), `inset` (« à 2 m. du bord » : rentré d'un steek),
  `bindOffs` (« rabats compris », bords droit, gauche et haut : mailles rabattues en escalier d'une encolure ou d'une épaule).
- **Ordre** : celui où l'on relève, l'endroit vers soi : bord droit de bas en haut, haut de droite à gauche, bord gauche
  de haut en bas, bas de gauche à droite.
- **Steek** : `cut` sur une pièce en rond (« Tricot coupé au début du tour. ») lui donne deux bords.
- **Points ajoutés** : `waste` (« 8 m. fil récup. » : tricotée avec le fil de récupération, puis de nouveau avec le fil du
  rang) et `hold` (« 5 m. en attente »).
- **Assemblages** : `graft` (Grafting), `three-needle` (Rabattage à trois aiguilles), `sew` (Couture).

## Mailles tricotées avec un bord (`beside`)

Une bordure (i-cord, bande de boutonnage) se tricote de côté : son dernier point prend à chaque fois une maille relevée sur
un bord. Ces mailles attendent **à côté** de la pièce, dans l'ordre où elles seront prises ; elles ne comptent pas dans ses
rangs et n'ont pas de colonne dans le diagramme.

```
Monter 3 m., en i-cord.
À côté : 34 m. relevées sur le bord bas de « dos », après 0 m.
Tours 1 à 34 : 2 m. end., 1 surjet simple avec 1 m. du bord.
```

- `beside` a la forme de `start` (« À côté : … », « Beside: … ») et s'ajoute au montage.
- Points de jonction : `jssk` (« 1 surjet simple avec 1 m. du bord »), `jk2tog` (« 2 m. ens. avec 1 m. du bord »), `jbo`
  (« rab. 1 m. avec 1 m. du bord »). Symbole : celui du point, avec un trait du côté du bord.
- Si la pièce part elle-même de l'aiguille où elle prend ses mailles (bordure de châle) et que celles-ci sont avant celle du
  départ, elles sont prises à rebours : la plus proche d'abord.
- `cord` (« , en i-cord ») : pièce en rond dont on relève les deux bords.

## Contrôles

| Code | Gravité | Cas |
|---|---|---|
| `unknown-piece`, `source-incomplete` | erreur, arrêt | pièce absente plus haut, ou elle-même fausse |
| `not-enough-loops`, `no-source` | erreur, arrêt | pas assez de mailles, ou aucune à cet endroit |
| `already-taken` | erreur, arrêt | boucle ouverte reprise deux fois |
| `ambiguous-row` | erreur, arrêt | plusieurs rangs possibles : rang à préciser |
| `waste-count` | erreur, arrêt | au-dessus du fil : plus d'une maille d'écart |
| `not-provisional`, `not-cut` | erreur, arrêt | montage ordinaire ; bord d'un tricot en rond non coupé |
| `join-count`, `join-closed` | erreur | grafting ou trois aiguilles : comptes différents, ou bord fermé |
| `no-edge-loops` | erreur, arrêt | point de jonction sans maille du bord restante |
| `cord-flat` | erreur | `cord` sur une pièce à plat |
| `edge-left` | avertissement | mailles du bord jamais tricotées |
| `dense-pickup` | avertissement | plus d'une maille relevée par rang ou par maille |
| `loops-forgotten` | avertissement | mailles en attente ou sous le fil que rien ne reprend |

Dans l'application, une modification qui rend fausse une **autre** pièce ou un assemblage est annoncée.

## Limites

- Le sens des deux bords d'un assemblage n'est pas contrôlé (seulement les comptes et les mailles ouvertes).
- Mailles restées sur l'aiguille à la fin d'une pièce : pas d'avertissement (beaucoup de patrons s'arrêtent là).
- La proportion de mailles relevées (3 pour 4 rangs) n'est pas conseillée : il faut l'échantillon.
- Lecture : seulement les phrases ci-dessus. Les tournures des patrons publiés (« Pick up and knit 80 sts along the
  neck edge ») restent signalées sans être comprises : étape TP.
- Application : départs et assemblages se modifient dans le fichier, pas à la souris ; le diagramme montre une pièce à la
  fois.
