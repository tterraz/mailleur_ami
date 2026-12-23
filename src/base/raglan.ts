// Pull raglan sans couture, de haut en bas : encolure, empiecement, corps, puis les deux manches.

import type { Item, Piece, Row, RowBlock, Source } from '../model/index.ts';
import { PM, SM, again, bindOff, countRows, height, need, plain, rib, rowsIn, some, spread, stitches, upTo, width } from './tools.ts';
import type { Base, Size } from './tools.ts';

/** Part des mailles du corps montee sous chaque bras ; part de l'encolure au-dessus de chaque manche. */
const UNDERARM = 0.08;
const SHOULDER = 0.17;
/** Longueur de manche tricotee avant la premiere diminution (cm). */
const BEFORE = 3;

const even = (x: number): number => 2 * Math.round(x / 2);
const half = (x: number): number => Math.round(x * 2) / 2;

/**
 * Poitrine, haut du bras, longueur de bras, profondeur d'emmanchure : Craft Yarn Council (milieu des plages). Encolure,
 * poignet, longueur du corps : estimes ici d'apres elles.
 */
const size = (name: string, chest: number, arm: number, sleeve: number, armhole: number, body: number, ease = 6): Size => ({
  name, values: { chest, ease, neck: half(30 + 0.17 * chest), yoke: half(armhole + 2), body, arm: half(arm * 1.12), sleeve, wrist: half(9 + 0.27 * arm), rib: chest < 70 ? 4 : 5, rise: chest < 70 ? 1.5 : 2 },
});

const SIZES: Size[] = [
  size('Enfant 2 ans', 53, 17.5, 21.5, 10.5, 18), size('Enfant 4 ans', 58.5, 19, 26.5, 12, 21), size('Enfant 6 ans', 63.5, 20.5, 29, 12.5, 24),
  size('Enfant 8 ans', 67, 21.5, 31.5, 14, 26), size('Enfant 10 ans', 71, 22, 34.5, 15.5, 29), size('Enfant 12 ans', 76, 23, 38, 16.5, 31),
  size('Enfant 14 ans', 80, 23.5, 40.5, 17.5, 33), size('Enfant 16 ans', 82.5, 24, 42, 19, 34),
  size('Femme XS', 73.5, 25, 42, 16, 33), size('Femme S', 83.5, 26, 43, 17, 34), size('Femme M', 94, 28, 43, 18.5, 35), size('Femme L', 104, 30.5, 44.5, 20, 35),
  size('Femme XL', 114, 34.5, 44.5, 21, 36), size('Femme 2X', 124.5, 39.5, 45.5, 22.5, 36), size('Femme 3X', 134.5, 43, 45.5, 23.5, 36),
  size('Femme 4X', 144.5, 47, 47, 25, 37), size('Femme 5X', 155, 49.5, 47, 26, 37),
  // bras du 4X homme : 21 pouces, la table en centimetres se trompe
  size('Homme S', 89, 30.5, 45.5, 22.5, 38, 8), size('Homme M', 99, 33, 47, 23.5, 41, 8), size('Homme L', 109, 38, 49.5, 25, 42, 8), size('Homme XL', 119.5, 39.5, 50.5, 26, 43, 8),
  size('Homme 2X', 129.5, 42, 52, 28, 43, 8), size('Homme 3X', 139.5, 44.5, 52, 29, 44, 8), size('Homme 4X', 150, 47, 53.5, 30.5, 44, 8), size('Homme 5X', 160, 48, 54, 32, 45, 8),
];

/** Tour d'augmentations : `body` au dos et au devant, `sleeves` aux manches, une maille de chaque cote des marqueurs. */
function increase(body: boolean, sleeves: boolean): Row {
  const part = (more: boolean, last: boolean): Item[] => {
    const before = last ? undefined : 'marker';
    return more ? [{ st: 'k' }, { st: 'm1l' }, upTo('k', 1, before), { st: 'm1r' }, { st: 'k' }] : [upTo('k', 0, before)];
  };
  return { row: [...part(body, false), SM, ...part(sleeves, false), SM, ...part(body, false), SM, ...part(sleeves, true)] };
}

/** Rangs raccourcis qui montent le dos de `rows` rangs sur `n` mailles, puis le tour qui les rejoint. */
function rise(n: number, rows: number): RowBlock[] {
  const pairs = Math.min(Math.floor(rows / 2), Math.floor((n - 6) / 4));
  if (pairs < 1) return [];
  const step = Math.max(2, Math.min(5, Math.floor((n / 2 - 3) / pairs)));
  const out: RowBlock[] = [];
  for (let i = 1; i <= pairs; i++) {
    const stop = 1 + (i - 1) * step;
    out.push({ row: [upTo('k', stop, 'marker')], turn: true }, { row: [upTo('p', stop)], turn: true });
  }
  return [...out, plain()];
}

export const RAGLAN: Base = {
  id: 'raglan',
  title: 'Pull raglan de haut en bas',
  fields: [
    { key: 'chest', label: 'Tour de poitrine', min: 30, max: 200 },
    { key: 'ease', label: 'Aisance', min: -20, max: 60 },
    { key: 'neck', label: 'Tour d\'encolure', min: 25, max: 100 },
    { key: 'rise', label: 'Dos plus haut que le devant', min: 0, max: 8 },
    { key: 'yoke', label: 'Hauteur de l\'empiècement', min: 6, max: 50 },
    { key: 'body', label: 'Corps sous le bras', min: 3, max: 100 },
    { key: 'arm', label: 'Tour de manche en haut', min: 10, max: 80 },
    { key: 'sleeve', label: 'Longueur de manche', min: 3, max: 80 },
    { key: 'wrist', label: 'Tour de poignet', min: 8, max: 50 },
    { key: 'rib', label: 'Côtes du bas et des poignets', min: 0, max: 20 },
  ],
  sizes: SIZES,
  build(v, g) {
    const at = (key: string): number => v[key] as number;
    const body = stitches(g, at('chest') + at('ease'), 4);
    const under = Math.max(2, even(body * UNDERARM));
    const arm = stitches(g, at('arm'), 2);
    const wrist = stitches(g, at('wrist'), 4);
    const neck = stitches(g, at('neck'), 4);
    // a la separation, puis a l'encolure ; tous pairs
    const [front, sleeve] = [body / 2 - under, arm - under];
    const top = { sleeve: Math.max(2, Math.min(sleeve, even(neck * SHOULDER))), front: 0 };
    top.front = neck / 2 - top.sleeve;
    const [wide, high] = [(front - top.front) / 2, (sleeve - top.sleeve) / 2];
    need(sleeve >= 2, 'Manche trop étroite pour ce corps.');
    need(top.front >= 8 && wide >= 0, 'Encolure trop large ou trop étroite pour ce tour de poitrine.');
    need(arm >= wrist, 'Le poignet est plus large que le haut de la manche.');
    const yoke = rowsIn(g, at('yoke'));
    need(Math.max(wide, high) < yoke, `Empiècement trop court : ${Math.max(wide, high)} tours d'augmentations pour ${yoke} tours.`);

    // les tours qui n'augmentent que le corps, ou que les manches, alternent avec les autres
    const both = Math.min(wide, high);
    const alone = Math.max(wide, high) - both;
    const events: Row[] = [];
    for (let i = 0; i < Math.max(both, alone); i++) {
      if (i < both) events.push(increase(true, true));
      if (i < alone) events.push(increase(wide > high, high > wide));
    }
    const collar = rowsIn(g, at('rib') / 2);
    const raised = rise(top.front, rowsIn(g, at('rise')));
    const above: RowBlock[] = [
      ...again([rib()], collar),
      { row: [...some('k', top.front), PM, ...some('k', top.sleeve), PM, ...some('k', top.front), PM, ...some('k', top.sleeve)], count: neck },
      ...raised,
      ...spread(events, yoke - 1),
    ];
    const split = countRows(above) + 1;
    const hold: Item[] = [{ st: 'rm' }, { st: 'hold', n: sleeve }, { st: 'rm' }, { st: 'co', n: under }];
    const apart: Row = { row: [{ st: 'k', n: front }, ...hold, { st: 'k', n: front }, { st: 'rm' }, { st: 'hold', n: sleeve }, { st: 'co', n: under }], count: body };
    const ribbing = rowsIn(g, at('rib'));
    const length = rowsIn(g, at('body'));
    const long = rowsIn(g, at('sleeve'));
    need(length > ribbing && long > ribbing, 'Les côtes sont plus hautes que le corps ou la manche.');
    const whole: Piece = { name: 'Empiècement et corps', construction: 'round', castOn: { n: neck },
      rows: [...above, apart, ...again([plain()], length - ribbing), ...again([rib()], ribbing), bindOff()] };

    const less: Row = { row: [{ st: 'k' }, { st: 'k2tog' }, upTo('k', 3), { st: 'ssk' }, { st: 'k' }] };
    const times = (arm - wrist) / 2;
    const first = Math.min(rowsIn(g, BEFORE), Math.max(0, long - ribbing - times));
    need(long - ribbing >= times, 'Manche trop courte pour ces diminutions.');
    const arms = ['Manche 1', 'Manche 2'].map((name, i): Piece => {
      // les mailles montees sous le bras se prennent par leur pied, du dernier dessous de bras au premier
      const past = i === 0 ? under : 0;
      const foot = (after: number): Source => ({ take: 'bottom-edge', of: whole.name, n: under / 2, row: split, after });
      const start: Source[] = [foot(past + under / 2), { take: 'held', of: whole.name, n: sleeve, row: split, ...(i === 0 ? {} : { after: sleeve }) }, foot(past)];
      return { name, construction: 'round', start,
        rows: [...again([plain()], first), ...spread(Array.from({ length: times }, () => less), long - ribbing - first), ...again([rib()], ribbing), bindOff()] };
    });
    return {
      pieces: [whole, ...arms],
      facts: [`Dimensions finies : corps ${width(g, body)} de tour, ${height(g, length)} sous le bras ; empiècement ${height(g, yoke)} ; encolure ${width(g, neck)}.`,
        `Manche : ${width(g, arm)} en haut, ${width(g, wrist)} au poignet, ${height(g, long)} de long.`,
        'Le tour commence au début du dos ; la manche commence au milieu du dessous de bras. Rabattre souplement.',
        ...(raised.length > 0 ? ['Rangs raccourcis du dos : mailles enveloppées ou à l\'allemande, au choix ; tricoter les boucles au tour suivant.'] : [])],
    };
  },
};
