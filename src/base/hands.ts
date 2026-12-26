// Mitaines et moufles : en rond depuis le poignet, pouce pris dans un soufflet.

import type { Piece } from '../model/index.ts';
import { JERSEY, centred, motifWidth } from './textures.ts';
import { even, height, need, rowsIn, stitches, width } from './tools.ts';
import type { Base, Field, Gauge, Made, Size, Values } from './tools.ts';
import { GAIN, LOSE, Work, again, compress, zone } from './work.ts';
import type { Style } from './work.ts';

/** Mailles de depart du soufflet, et sa largeur finie en part du tour de main. */
const SEED = 2;
const THUMB = 0.34;

const FIELDS: Field[] = [
  { key: 'hand', label: 'Tour de main', min: 8, max: 35 },
  { key: 'cuff', label: 'Hauteur du poignet', min: 0, max: 25 },
  { key: 'gusset', label: 'Du poignet au pouce', min: 2, max: 15 },
  { key: 'above', label: 'Du pouce au bout', min: 1, max: 20 },
  { key: 'thumb', label: 'Longueur du pouce', min: 0.5, max: 12 },
];

/** Tours de main et longueurs estimes ici. */
const HANDS = [['Enfant 4 ans', 14, 5, 3.5, 7, 4], ['Enfant 8 ans', 16, 6, 4.5, 8, 4.5], ['Enfant 12 ans', 17.5, 6, 5.5, 9.5, 5], ['Femme S', 17.5, 7, 6, 10.5, 5.5],
  ['Femme M', 19, 7, 6.5, 11, 6], ['Femme L', 20.5, 7, 7, 11.5, 6], ['Homme M', 21.5, 7, 7.5, 12.5, 6.5], ['Homme L', 23.5, 7, 8, 13.5, 7]] as const;
const sizes = (above: (x: number) => number, thumb: (x: number) => number): Size[] =>
  HANDS.map(([name, hand, cuff, gusset, a, t]) => ({ name, values: { hand, cuff, gusset, above: Math.round(above(a) * 2) / 2, thumb: Math.round(thumb(t) * 2) / 2 } }));

/** Ce que deux epaisseurs changent : poignet sans cotes, pouce repris par paires, chaque face fermee avec son fil. */
const doubled = (closed: boolean): string[] => ['Poignet en jersey : il ne serre pas. Deux épaisseurs : l\'intérieur est un peu plus étroit ; entre deux tailles, prendre la plus grande.',
  'Pouce : sur les mailles montées, relever une maille avec chaque fil pour faire une paire.',
  ...(closed ? ['Bout de la main : séparer les mailles des deux faces, greffer celles du dedans, puis celles du dehors, chacune avec son fil.',
    'Bout du pouce : couper les deux fils, passer chacun dans les mailles de sa face et serrer, le dedans d\'abord.'] : [])];

function mitt(v: Values, g: Gauge, style: Style, closed: boolean): Made {
  const at = (key: string): number => v[key] as number;
  const { texture } = style;
  const n = stitches(g, at('hand'), Math.max(4, motifWidth(texture)));
  const wide = Math.max(6, even(n * THUMB));
  const times = (wide - SEED) / 2;
  const [cuff, gusset, above, tall] = [rowsIn(g, at('cuff')), rowsIn(g, at('gusset')), rowsIn(g, at('above')), rowsIn(g, at('thumb'))];
  need(n >= 16, 'Trop petit pour cet échantillon : prendre un fil plus fin.');
  need(gusset > times + 1, 'Trop peu de hauteur sous le pouce.');
  const work = new Work('round', style, [zone(JERSEY, SEED, { edge: 1 }), zone(texture, n - SEED, { phase: centred(texture, n) + SEED })], { marks: [0] }).onCastOn();
  work.ribbing(cuff);
  work.step({}, { mark: 'pm', count: true });
  work.shaped(again(times, { 0: GAIN }), gusset - 2);
  work.add([{ st: 'hold', n: wide }, { st: 'rm' }, { st: 'co', n: SEED }, ...compress(work.cells(1), 'end')], { count: n });
  const row = work.rows.length;
  const { i, striped } = work;
  work.zones = [zone(texture, n, { fresh: new Set([0, 1]) })];
  let last = 0;
  if (closed) {
    const h = n / 2;
    // il reste 4 mailles au moins de chaque cote, meme en gros fil
    const tip = Math.min(Math.round((n * 0.7) / 4), Math.floor((h - 4) / 2));
    const slow = Math.ceil(tip / 2);
    const rows = tip + slow;
    need(above > rows + 1, 'Trop peu de hauteur au-dessus du pouce pour arrondir le bout.');
    work.steps(above - rows - 1);
    last = h - 2 * tip;
    const flat = new Work('round', style, [0, 1].map(() => zone(JERSEY, h, { edge: 1, dec: ['ssk', 'k2tog'] })), { marks: [0], i: work.i, striped: work.striped });
    flat.step({}, { mark: 'pm' });
    for (let k = 0; k < tip; k++) {
      flat.step({ 0: LOSE, 1: LOSE });
      if (k < slow) flat.step();
    }
    work.rows.push(...flat.rows);
  } else {
    const trim = Math.min(4, Math.floor(above / 2));
    work.steps(above - trim);
    work.ribbing(trim);
    work.bindOff();
  }
  const around = wide + SEED;
  const thumb = new Work('round', style, [zone(JERSEY, around)], { i, striped });
  if (closed) {
    need(tall > 3, 'Pouce trop court.');
    thumb.steps(tall - 2);
    thumb.add([{ rep: [{ st: 'k2tog' }], until: 0 }], { count: around / 2 });
    thumb.add([{ st: 'k', until: 0 }]);
  } else {
    thumb.steps(Math.max(1, tall - 1));
    thumb.bindOff();
  }
  const name = closed ? 'Moufle' : 'Mitaine';
  const pieces: Piece[] = [
    { name, construction: 'round', castOn: { n }, rows: work.blocks },
    { name: 'Pouce', construction: 'round', start: [{ take: 'held', of: name, n: wide }, { take: 'bottom-edge', of: name, n: SEED, row, after: 0 }], rows: thumb.blocks },
  ];
  return {
    pieces,
    ...(closed ? { joins: [{ join: 'graft', a: { take: 'needle', of: name, n: last }, b: { take: 'needle', of: name, n: last, after: last } }] } : {}),
    facts: [`Dimensions finies : tour ${width(g, n)} ; hauteur ${height(g, cuff + gusset + above)}, dont ${height(g, cuff)} de ${style.double === undefined ? 'côtes' : 'poignet'} ; pouce ${width(g, around)} de tour.`,
      ...(texture === JERSEY ? [] : [`Le point choisi couvre la main ; pouce${closed ? ' et bout' : ''} en jersey.`]),
      ...(style.double !== undefined ? doubled(closed) : closed ? ['Bout du pouce : couper le fil, le passer dans les mailles restantes et serrer.'] : []),
      'En faire deux, pareilles : le pouce est sur le côté. Boucher le petit trou à sa base avec le bout du fil.'],
  };
}

export const MITTS: Base = {
  id: 'mitts',
  reversible: true,
  title: 'Mitaines',
  family: 'Accessoires',
  ribbed: true,
  fields: FIELDS,
  sizes: sizes((a) => a * 0.4, (t) => t * 0.35),
  build: (v, g, style) => mitt(v, g, style, false),
};

export const MITTENS: Base = {
  id: 'mittens',
  reversible: true,
  title: 'Moufles',
  family: 'Accessoires',
  ribbed: true,
  fields: FIELDS,
  sizes: sizes((a) => a, (t) => t),
  build: (v, g, style) => mitt(v, g, style, true),
};
