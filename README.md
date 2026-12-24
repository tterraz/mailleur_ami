# Mailleur ami

Outil personnel pour le tricot à la main : lire et écrire un patron (texte et diagramme, y compris depuis un
PDF), le voir en diagramme et en rendu du tricot, modifier les mailles à la souris, le suivre rang par rang.

**Ouvrir : https://tterraz.github.io/mailleur_ami/** (hors ligne après la première visite ; les patrons ouverts restent sur
l'appareil, rien n'est envoyé). Sur un téléphone : menu ⋮ de Chrome, « Ajouter à l'écran d'accueil », ou bouton Partager de
Safari, « Sur l'écran d'accueil ». La page publiée est sur la branche `gh-pages`.

Application web hors ligne (TypeScript). Feuille de route et décisions : `ROADMAP_TRICOT.md` ; modèle et
format des patrons : `doc/MODELE.md` ;
patron écrit (français, anglais) : `doc/TEXTE.md` ; diagramme : `doc/DIAGRAMME.md` ; rendu du tricot : `doc/RENDU.md` ;
application : `doc/APPLICATION.md` ; édition : `doc/EDITION.md` ; motifs de jacquard : `doc/MOTIFS.md` ; patrons de base : `doc/BASES.md` ;
mailles reprises et assemblage : `doc/ASSEMBLAGE.md` ; lecture des PDF : `doc/PDF.md`.

## Développement

Node 23.6 ou plus récent (TypeScript lu sans compilation ; sur la machine de l'auteur : Node 26 dans
`~/.local/opt/node`, à mettre en tête du `PATH`).

```sh
npm install      # TypeScript, types de Node, esbuild, pdf.js
npm run build    # application : dist/mailleur_ami.html, à ouvrir dans le navigateur
npm run dev      # la même, refaite à chaque changement
npm test         # tests (node --test)
npm run test:ui  # scénarios joués dans Firefox sans affichage
npm run check    # vérification des types (tsc)
node src/cli/diagramme.ts patron.json --out diagrammes   # diagramme SVG de chaque pièce
```

Licence : GPL 3 ou ultérieure (`LICENSE`). La page construite contient pdf.js (Mozilla, Apache 2.0)
et core-js (MIT).

Les patrons des tests sont écrits pour eux, avec les tournures courantes des patrons publiés que l'outil doit reconnaître ;
aucun patron du commerce n'est dans ce dépôt.
