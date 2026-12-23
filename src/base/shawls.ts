// Chales tricotes de haut en bas : triangle a colonne centrale, demi-lune.

import type { Row } from '../model/index.ts';
import { PM, SM, again, bindOff, cm, need, plain, rowsIn, some, upTo, width } from './tools.ts';
import type { Base, Gauge } from './tools.ts';

const FIELDS = [
  { key: 'depth', label: 'Hauteur au milieu', min: 10, max: 120 },
  { key: 'edge', label: 'Bordure au point mousse', min: 0, max: 20 },
];
const SIZES = [
  { name: 'Petit', values: { depth: 40, edge: 2 } },
  { name: 'Moyen', values: { depth: 55, edge: 2 } },
  { name: 'Grand', values: { depth: 75, edge: 3 } },
];

export const TRIANGLE: Base = {
  id: 'triangle',
  title: 'Châle en triangle',
  fields: FIELDS,
  sizes: SIZES,
  build(v, g) {
    // chaque moitie est un triangle, dont le milieu du chale est un cote en biais : une maille gagnee tous les deux rangs
    const slant = Math.hypot(20 / g.rows, 10 / g.sts);
    const pairs = Math.round((v['depth'] as number) / slant);
    const edge = Math.min(pairs, Math.round((v['edge'] as number) / slant));
    need(pairs - edge >= 2, 'Châle trop petit pour cet échantillon.');
    const first: Row = { row: [{ st: 'k', n: 2 }, { st: 'yo' }, { st: 'k' }, { st: 'yo' }, PM, { st: 'k' }, PM, { st: 'yo' }, { st: 'k' }, { st: 'yo' }, { st: 'k', n: 2 }], count: 11 };
    const wider: Row = { row: [{ st: 'k', n: 2 }, { st: 'yo' }, upTo('k', 0, 'marker'), { st: 'yo' }, SM, { st: 'k' }, SM, { st: 'yo' }, upTo('k', 2), { st: 'yo' }, { st: 'k', n: 2 }] };
    return {
      pieces: [{ name: 'Châle', construction: 'flat', castOn: { n: 7 },
        rows: [first, purled(), ...again([wider, purled()], pairs - edge - 1), ...again([wider, plain()], edge), bindOff()] }],
      facts: [`Dimensions finies : hauteur au milieu ${cm(pairs * slant)} ; haut du châle environ ${cm(2 * pairs * slant)}, une fois bloqué bien droit.`,
        `${7 + 4 * pairs} mailles au dernier rang. Rabattre souplement.`],
    };
  },
};

/** Rang envers : deux mailles endroit a chaque bord. */
const purled = (): Row => ({ row: [...some('k', 2), upTo('p', 2), ...some('k', 2)] });

const edgeRows = (g: Gauge, x: number): number => rowsIn(g, x, 2);

export const CRESCENT: Base = {
  id: 'crescent',
  title: 'Châle en demi-lune',
  fields: FIELDS,
  sizes: SIZES.map((s) => ({ ...s, values: { ...s.values, depth: (s.values['depth'] as number) * 0.8 } })),
  build(v, g) {
    const total = rowsIn(g, v['depth'] as number, 2);
    const edge = edgeRows(g, v['edge'] as number);
    const pairs = (total - edge) / 2;
    need(pairs >= 2, 'Châle trop petit pour cet échantillon.');
    const right: Row = { row: [{ st: 'k', n: 2 }, { st: 'yo' }, { st: 'k' }, { st: 'yo' }, upTo('k', 3), { st: 'yo' }, { st: 'k' }, { st: 'yo' }, { st: 'k', n: 2 }] };
    const wrong: Row = { row: [{ st: 'k', n: 2 }, { st: 'yo' }, upTo('p', 2), { st: 'yo' }, { st: 'k', n: 2 }] };
    const n = 7 + 6 * pairs;
    return {
      pieces: [{ name: 'Châle', construction: 'flat', castOn: { n: 7 }, rows: [...again([right, wrong], pairs), ...again([plain()], edge), bindOff()] }],
      facts: [`Dimensions finies : hauteur au milieu ${cm((total * 10) / g.rows)} ; bord du bas ${width(g, n)} (${n} mailles).`, 'Rabattre souplement ; bloquer en arrondi.'],
    };
  },
};
