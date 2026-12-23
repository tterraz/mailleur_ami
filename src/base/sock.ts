// Chaussette de haut en bas : jambe, talon a rabat, gousset, pointe fermee par un grafting.

import type { Row, RowBlock } from '../model/index.ts';
import { PM, SM, again, countRows, height, need, plain, rib, rowsIn, stitches, upTo, width } from './tools.ts';
import type { Base } from './tools.ts';

/** Tour fini : part du tour de pied, pour que la chaussette tienne ; longueur finie : un peu moins que le pied. */
const SNUG = 0.9;
const SHORTER = 1;
/** Part des mailles diminuee dans la pointe. */
const TOE = 0.6;

const size = (name: string, foot: number, length: number, leg: number): Base['sizes'][number] => ({ name, values: { foot, length, leg, rib: Math.min(4, Math.round(leg / 4)) } });

/** Diminutions de part et d'autre d'une maille : une a droite apres le bord, une a gauche avant l'autre. */
const LEFT = [{ st: 'k' }, { st: 'ssk' }];
const RIGHT = [{ st: 'k2tog' }, { st: 'k' }];

/** Tournant du talon sur `h` mailles : rangs, et mailles qui restent. */
function turned(h: number): { rows: RowBlock[]; left: number } {
  const half = h / 2;
  const each = half - 5; // mailles non tricotees de chaque cote apres les deux premiers rangs
  const pairs = Math.floor(each / 2);
  const right = (end: boolean): Row => ({ row: [{ st: 'sl' }, upTo('k', 1, 'gap'), { st: 'ssk' }, ...(end ? [{ st: 'k' }] : [])], turn: true });
  const wrong = (end: boolean): Row => ({ row: [{ st: 'sl' }, upTo('p', 1, 'gap'), { st: 'p2tog' }, ...(end ? [{ st: 'p' }] : [])], turn: true });
  const left = h - 2 - 2 * pairs - (each % 2) * 2;
  return {
    rows: [
      { row: [{ st: 'sl' }, { st: 'k', n: half + 1 }, { st: 'ssk' }, { st: 'k' }], turn: true },
      { row: [{ st: 'sl' }, { st: 'p', n: 5 }, { st: 'p2tog' }, { st: 'p' }], turn: true },
      ...again([right(true), wrong(true)], pairs),
      ...(each % 2 === 1 ? [right(false), wrong(false)] : []),
      { row: [upTo('k', 0)], count: left },
    ],
    left,
  };
}

export const SOCK: Base = {
  id: 'sock',
  title: 'Chaussette',
  fields: [
    { key: 'foot', label: 'Tour de pied', min: 8, max: 40 },
    { key: 'length', label: 'Longueur de pied', min: 7, max: 40 },
    { key: 'leg', label: 'Hauteur de la jambe', min: 3, max: 50 },
    { key: 'rib', label: 'dont côtes', min: 0, max: 30 },
  ],
  // Craft Yarn Council ; longueurs de pied : milieu des plages
  sizes: [
    size('Enfant 3 ans', 14, 13.5, 9), size('Enfant 5 ans', 15.5, 18, 11.5), size('Enfant 8 ans', 16.5, 20.5, 14),
    size('Enfant 12 ans', 17.5, 23, 16.5), size('Femme petite', 17.5, 21.5, 16.5), size('Femme moyenne', 20.5, 24.5, 17.5),
    size('Femme grande', 23, 27, 19), size('Homme petite', 20.5, 24.5, 19), size('Homme moyenne', 23, 27, 20.5), size('Homme grande', 25.5, 29.5, 21.5),
  ],
  build(v, g) {
    const n = stitches(g, v['foot'] as number * SNUG, 4);
    const h = n / 2;
    need(h >= 10, 'Chaussette trop petite pour cet échantillon : prendre un fil plus fin.');
    const leg = rowsIn(g, v['leg'] as number);
    const ribbing = rowsIn(g, v['rib'] as number);
    need(leg >= ribbing, 'Les côtes sont plus hautes que la jambe.');
    // talon : autant de rangs que de mailles, une maille glissee a chaque bord
    const flap: RowBlock[] = again([{ row: [{ rep: [{ st: 'sl' }, { st: 'k' }], until: 0 }] }, { row: [{ st: 'sl' }, upTo('p', 0)] }], h / 2);
    const turn = turned(h);
    const picked = h / 2;
    const gusset = (turn.left + 2 * (picked + 1) - h) / 2;
    const decrease: Row = { row: [upTo('k', 0, 'marker'), SM, ...LEFT, upTo('k', 3), ...RIGHT] };
    const toeTimes = Math.round((n * TOE) / 4);
    const slow = Math.ceil(toeTimes / 2);
    const toe: Row = { row: [...LEFT, upTo('k', 3, 'marker'), ...RIGHT, SM, ...LEFT, upTo('k', 3), ...RIGHT] };
    const toeRows = [...again([toe, plain()], slow), ...again([toe], toeTimes - slow)];
    const last = n - 4 * toeTimes;
    const heel = countRows(turn.rows);
    const straight = rowsIn(g, v['length'] as number - SHORTER) - heel - countRows(toeRows) - 1 - 2 * gusset;
    need(straight >= 0, 'Pied trop court pour ce tour de pied et cet échantillon.');
    const rows: [number, number] = [1, h];
    return {
      pieces: [
        { name: 'Jambe', construction: 'round', castOn: { n }, rows: [...again([rib()], ribbing), ...again([plain()], leg - ribbing)] },
        { name: 'Talon', construction: 'flat', start: [{ take: 'needle', of: 'Jambe', n: h }], rows: [...flap, ...turn.rows] },
        { name: 'Pied', construction: 'round', start: [
          { take: 'needle', of: 'Jambe', n: h, after: h }, { take: 'pick-up', n: 1 }, { take: 'right-edge', of: 'Talon', n: picked, rows },
          { take: 'needle', of: 'Talon', n: turn.left }, { take: 'left-edge', of: 'Talon', n: picked, rows }, { take: 'pick-up', n: 1 }],
        rows: [{ row: [{ st: 'k', n: h }, PM, upTo('k', 0)], count: h + turn.left + 2 * (picked + 1) }, ...again([decrease, plain()], gusset),
          ...again([plain()], straight), ...toeRows] },
      ],
      joins: [{ join: 'graft', a: { take: 'needle', of: 'Pied', n: last / 2 }, b: { take: 'needle', of: 'Pied', n: last / 2, after: last / 2 } }],
      facts: [`Dimensions finies : tour ${width(g, n)}, 10 % de moins que le pied ; jambe ${height(g, leg)} ; pied ${height(g, heel + countRows(toeRows) + 1 + 2 * gusset + straight)}.`,
        'Pied : le tour commence au début du dessus du pied. En faire deux.'],
    };
  },
};
