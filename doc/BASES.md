# Patrons de base

Code : `src/base/` (sans affichage), fenêtre `src/web/create_dialog.ts`. Tests : `tests/base.test.ts`,
`tests/ui/bases.ui.ts`.

« Nouveau… » propose un rectangle de jersey ou un ouvrage complet, calculé d'après l'échantillon (mailles et rangs pour
10 cm) et une taille. La taille remplit les mesures, en centimètres ; chacune peut être corrigée. Les dimensions finies
s'affichent avant de créer, ou la raison d'un refus. Le patron créé est un patron ordinaire : tout s'y modifie
(`doc/EDITION.md`), mais il n'est plus recalculé si l'échantillon change.

| Ouvrage | Construction |
|---|---|
| Bonnet | en rond, côtes 2/2, couronne à 8 quartiers ; 8 mailles à resserrer |
| Tour de cou | en rond, côtes 2/2 en bas et en haut |
| Écharpe | à plat, jersey bordé de point mousse |
| Pull raglan | sans couture, de haut en bas ; dos relevé par des rangs raccourcis, manches prises sous les bras |
| Chaussette | de haut en bas, talon à rabat, gousset, pointe fermée par un grafting |
| Châle en triangle | depuis le milieu du haut, colonne centrale ; 4 mailles de plus tous les 2 rangs |
| Châle en demi-lune | depuis le milieu du haut ; 6 mailles de plus tous les 2 rangs |

## D'où viennent les tailles

Craft Yarn Council (craftyarncouncil.com/standards), milieu de chaque plage : tour de poitrine, haut du bras, longueur
de bras, emmanchure, tour de tête, tour et longueur de pied, hauteur de chaussette. **Choisis ici, faute de mesure dans ces
tables, donc à vérifier en tricotant** : tour d'encolure (30 cm + 17 % de la poitrine), tour de poignet (9 cm + 27 % du
bras), longueur du corps, aisances, hauteur des bonnets, dos relevé ; tailles d'accessoires et de châles. Deux valeurs
manifestement fausses des tables ont été corrigées : bras du 4X homme, hauteur de chaussette de la petite pointure femme.

## Règles de calcul

- Les nombres de mailles sont arrondis au multiple du motif (4 pour les côtes, 8 pour le bonnet).
- Raglan : une maille de chaque côté des quatre marqueurs. Le corps et les manches n'ont pas toujours autant
  d'augmentations : les tours qui n'augmentent que l'un des deux alternent avec les autres (`spread`, `tools.ts`). Les
  mailles montées sous un bras (8 % du corps) sont reprises par leur pied pour la manche.
- Chaussette : tour fini à 90 % du pied, pied tricoté 1 cm plus court.

## Ajouter un ouvrage

Un objet `Base` (mesures, tailles, `build` qui rend les pièces) ajouté à `BASES` (`src/base/index.ts`). Les deux premiers
tests couvrent alors toutes ses tailles : comptes justes, texte français et anglais relu à l'identique.

Éviter dans les textes ce que la lecture prendrait pour des instructions : une note qui commence par « Tour … : » est lue
comme un tour, un nom de taille à virgule ou à trait d'union comme une liste de tailles.

## Suite

- Mesures estimées ci-dessus à vérifier, d'abord pour le raglan ; aucun de ces ouvrages n'a été tricoté.
- Pull à plat cousu (dos, devant, manches) : proposé, pas encore fait.
- Onglet Tricot : l'empiècement du raglan, mis à plat, y paraît déformé (le diagramme et le texte sont justes).
