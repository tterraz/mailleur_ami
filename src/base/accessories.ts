// Bonnet, bandeau, tour de cou ; echarpe et couverture.

import type { Item } from '../model/index.ts';
import { GARTER, balanced, motifWidth } from './textures.ts';
import { height, need, rowsIn, some, stitches, width } from './tools.ts';
import type { Base, Gauge, Made } from './tools.ts';
import { Work, zone } from './work.ts';
import type { Style } from './work.ts';

/** Quartiers de la couronne d'un bonnet ; tous les motifs y tombent juste. */
const SECTIONS = 8;

export const HAT: Base = {
  id: 'hat',
  reversible: true,
  title: 'Bonnet',
  family: 'Accessoires',
  ribbed: true,
  fields: [
    { key: 'head', label: 'Tour de tête', min: 20, max: 80 },
    { key: 'ease', label: 'Aisance', min: -15, max: 10 },
    { key: 'height', label: 'Hauteur totale', min: 8, max: 40 },
    { key: 'rib', label: 'Côtes', min: 0, max: 20 },
  ],
  // tours de tete : milieu des plages du Craft Yarn Council ; hauteurs choisies ici
  sizes: [
    { name: 'Bébé', values: { head: 38, ease: -3, height: 15, rib: 3 } },
    { name: 'Petit enfant', values: { head: 43, ease: -3, height: 17, rib: 3 } },
    { name: 'Enfant', values: { head: 48, ease: -4, height: 19, rib: 4 } },
    { name: 'Adolescent', values: { head: 53.5, ease: -5, height: 21, rib: 5 } },
    { name: 'Femme', values: { head: 56, ease: -5, height: 22, rib: 5 } },
    { name: 'Homme', values: { head: 58.5, ease: -5, height: 24, rib: 5 } },
  ],
  build(v, g, style) {
    const n = stitches(g, v['head'] as number + (v['ease'] as number), SECTIONS);
    const each = n / SECTIONS;
    need(each >= 3, 'Bonnet trop petit pour cet échantillon.');
    const plain = (left: number): boolean => left > each / 2 && left > 2;
    let crown = 0;
    for (let left = each; left > 1; left--) crown += plain(left) ? 2 : 1;
    const ribbing = rowsIn(g, v['rib'] as number);
    const straight = rowsIn(g, v['height'] as number) - ribbing - crown;
    need(straight >= 0, `Hauteur trop petite : la couronne prend ${height(g, crown)}, les côtes ${height(g, ribbing)}.`);
    const work = new Work('round', style, [zone(style.texture, n)]).onCastOn();
    work.ribbing(ribbing);
    work.steps(straight);
    for (let left = each; left > 1; left--) {
      const group: Item[] = [...some('k', left - 2), { st: 'k2tog' }];
      work.add([{ rep: group, until: 0 }], { count: (left - 1) * SECTIONS });
      if (plain(left)) work.add([{ st: 'k', until: 0 }]);
    }
    return {
      pieces: [{ name: 'Bonnet', construction: 'round', castOn: { n }, rows: work.blocks }],
      facts: [`Dimensions finies : tour ${width(g, n)} ; hauteur ${height(g, ribbing + straight + crown)}, dont ${height(g, crown)} de couronne, en jersey.`,
        `Pour finir : couper le fil, le passer dans les ${SECTIONS} mailles restantes et serrer.`],
    };
  },
};

/** Tube droit entre deux bandes de cotes. */
function tube(name: string, around: number, tall: number, rib: number, g: Gauge, style: Style): Made {
  const n = stitches(g, around, Math.max(4, motifWidth(style.texture)));
  const ribbing = rowsIn(g, rib);
  const total = rowsIn(g, tall);
  need(n >= 8 && total >= 2 * ribbing, 'Hauteur trop petite pour ces côtes.');
  const work = new Work('round', style, [zone(style.texture, n)]).onCastOn();
  work.ribbing(ribbing);
  work.steps(total - 2 * ribbing);
  work.ribbing(ribbing);
  work.bindOff();
  return {
    pieces: [{ name, construction: 'round', castOn: { n }, rows: work.blocks }],
    facts: [`Dimensions finies : tour ${width(g, n)} ; hauteur ${height(g, total)}.`],
  };
}

const RIB_BOTH = { key: 'rib', label: 'Côtes en bas et en haut', min: 0, max: 20 };

export const COWL: Base = {
  id: 'cowl',
  reversible: true,
  title: 'Tour de cou',
  family: 'Accessoires',
  ribbed: true,
  fields: [
    { key: 'around', label: 'Tour', min: 30, max: 200 },
    { key: 'height', label: 'Hauteur', min: 5, max: 80 },
    RIB_BOTH,
  ],
  sizes: [
    { name: 'Enfant', values: { around: 48, height: 18, rib: 3 } },
    { name: 'Adulte court', values: { around: 58, height: 25, rib: 4 } },
    { name: 'Adulte long', values: { around: 130, height: 28, rib: 4 } },
  ],
  build: (v, g, style) => tube('Tour de cou', v['around'] as number, v['height'] as number, v['rib'] as number, g, style),
};

export const HEADBAND: Base = {
  id: 'headband',
  reversible: true,
  title: 'Bandeau',
  family: 'Accessoires',
  ribbed: true,
  fields: [
    { key: 'head', label: 'Tour de tête', min: 20, max: 80 },
    { key: 'ease', label: 'Aisance', min: -15, max: 10 },
    { key: 'height', label: 'Hauteur', min: 3, max: 25 },
    RIB_BOTH,
  ],
  sizes: HAT.sizes.map(({ name, values: v }, i) => ({ name, values: { head: v['head'] as number, ease: v['ease'] as number, height: [6, 7, 8, 9, 10, 10][i] as number, rib: 1.5 } })),
  build: (v, g, style) => tube('Bandeau', v['head'] as number + (v['ease'] as number), v['height'] as number, v['rib'] as number, g, style),
};

/** Rectangle borde de point mousse. */
function bordered(name: string, v: Record<string, number>, border: { sts: number; rows: number }, g: Gauge, style: Style): Made {
  const edge = style.double === undefined ? border : { sts: 0, rows: 0 }; // le tricot double ne roule pas
  const wanted = stitches(g, v['width'] as number) - 2 * edge.sts;
  const total = rowsIn(g, v['length'] as number, 2);
  need(wanted >= motifWidth(style.texture) && wanted > 0 && total > 2 * edge.rows, `${name} : trop petite pour sa bordure.`);
  const inner = balanced(style.texture, wanted);
  const zones = [zone(GARTER, edge.sts), zone(style.texture, inner, { phase: 0 }), zone(GARTER, edge.sts)];
  const n = inner + 2 * edge.sts;
  const work = new Work('flat', style, edge.sts > 0 ? zones : zones.slice(1, 2)).onCastOn();
  work.ribbing(edge.rows, GARTER);
  work.steps(total - 2 * edge.rows);
  work.ribbing(edge.rows, GARTER);
  work.bindOff();
  return {
    pieces: [{ name, construction: 'flat', castOn: { n }, rows: work.blocks }],
    facts: [`Dimensions finies : largeur ${width(g, n)} ; longueur ${height(g, total)}.`,
      ...(style.double === undefined ? [`Bordure au point mousse : ${edge.sts} mailles et ${edge.rows} rangs.`] : [])],
  };
}

const SIDES = [
  { key: 'width', label: 'Largeur', min: 5, max: 250 },
  { key: 'length', label: 'Longueur', min: 10, max: 400 },
];

export const SCARF: Base = {
  id: 'scarf',
  reversible: true,
  title: 'Écharpe',
  family: 'Accessoires',
  ribbed: false,
  fields: SIDES,
  sizes: [
    { name: 'Enfant', values: { width: 15, length: 110 } },
    { name: 'Adulte', values: { width: 22, length: 170 } },
    { name: 'Étole', values: { width: 50, length: 180 } },
  ],
  build: (v, g, style) => bordered('Écharpe', v, { sts: 4, rows: 6 }, g, style),
};

export const BLANKET: Base = {
  id: 'blanket',
  reversible: true,
  title: 'Couverture',
  family: 'Châles et couvertures',
  ribbed: false,
  fields: [...SIDES, { key: 'edge', label: 'Bordure au point mousse', min: 0, max: 20 }],
  // tailles choisies ici
  sizes: [
    { name: 'Berceau', values: { width: 50, length: 70, edge: 3 } },
    { name: 'Bébé', values: { width: 75, length: 90, edge: 4 } },
    { name: 'Plaid', values: { width: 120, length: 150, edge: 5 } },
    { name: 'Canapé', values: { width: 140, length: 180, edge: 6 } },
  ],
  build: (v, g, style) => bordered('Couverture', v, { sts: stitches(g, v['edge'] as number), rows: rowsIn(g, v['edge'] as number, 2) }, g, style),
};
