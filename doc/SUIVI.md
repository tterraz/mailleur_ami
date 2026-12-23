# Suivre un patron en tricotant (T7)

Bouton « Suivre » de l'en-tête. L'écran ne garde que le diagramme et le rang en cours, en grand ; rien ne peut y être modifié.

## Ce qu'il montre

- **Rang en cours** : numéro, côté, instructions, mailles à la fin, « 2e fois sur 6, rang 3 sur 4 du motif » pour chaque
  reprise de rangs, rang suivant, part de la pièce déjà tricotée (en points). La première étape est le départ (montage ou mailles
  reprises) ; après la dernière, les pièces qui restent, puis l'assemblage.
- **Diagramme** : rangs faits voilés, rang en cours encadré et ramené au milieu, du côté où il commence.
- **Dans le rang** : toucher une maille du rang en cours marque où l'on en est ; le point suivant est surligné dans les
  instructions, avec la répétition (« 2 › 4 » : 4e reprise dans la 2e répétition). Toucher de nouveau la même maille l'enlève.
- **Repères** : un texte à un rang, annoncé dix rangs avant, montré à son rang, puis barré.
- **Reprendre ailleurs** : « Aller au rang », ou choisir une maille d'un autre rang puis « Reprendre au rang … ».
- **Patron incomplet** : dit en rouge tant qu'il reste des erreurs ou des passages à traduire ; un rang non compris aussi.

| Geste | Effet |
|---|---|
| ↑, espace, entrée, page suivante (pédale Bluetooth) | rang fait |
| ↓, retour arrière, page précédente | début du rang s'il est commencé, sinon rang d'avant |

Écran étroit (tablette debout, téléphone) : diagramme en haut, rang en cours dessous. L'écran reste allumé si le navigateur le permet.

## Ce qui est gardé

Dans le navigateur (`mailleur-ami.suivi`), par patron (empreinte de son texte), taille et grosseur de fil : étapes faites de
chaque pièce, place dans le rang, repères ; 40 ouvrages, le plus ancien est oublié. La page rouverte reprend au même rang.
Si le patron est modifié, avancement et repères suivent leurs rangs (`carry` : rangs communs au début et à la fin). Si une
pièce n'a plus le même nombre de rangs qu'à la dernière note, c'est dit.

## Impression

« Exporter > Imprimer, PDF… » : image de l'ouvrage s'il se montre en volume (`doc/RENDU.md`), patron écrit, puis diagramme et légende de chaque pièce (`src/web/print.ts`). Un grand diagramme est
découpé en feuilles A4 de 40 × 60 cases de 4 mm (un petit reste rejoint la feuille d'avant), avec les numéros de rangs et de
colonnes de l'original ; au-delà de 24 feuilles, une vue d'ensemble seulement, et c'est écrit dessus.

## Code

- `src/app/follow.ts` : étapes d'une pièce, avancement, repères, sans affichage ; `rowSegments`, `startLines` de `src/text/write.ts`.
- `src/web/follow_view.ts` : volet et stockage ; `chart_view.ts` : voile et cadre ; `store.ts` : `go`, `carried`.
- `src/chart/svg.ts` : `chartParts`, option `part`, `legendSvg`.

Tests : `tests/follow.test.ts`, `tests/ui/suivi.ui.ts`. Durée d'un « Rang fait » dans Firefox : 4 à 7 ms (12 au plus) sur la
manche de DK847 et le Scarlet Cardigan.

## Limites

- Avancement gardé dans un seul navigateur : pas de passage de l'ordinateur à la tablette. Avec un fichier ouvert directement, il
  peut dépendre de l'emplacement du fichier `mailleur_ami.html`.
- Une pièce à tricoter deux fois (manches) : « Recommencer cette pièce » à la fin, sans compter les exemplaires.
- Essayé dans Firefox sans affichage seulement : ni vraie tablette, ni Chrome, ni Safari, ni imprimante.
