// Chaussettes : de haut en bas, talon a rabat et gousset ; depuis la pointe, talon rapporte sur un fil de recuperation.

import type { Row } from '../model/index.ts';
import { foldRows } from '../text/row_tools.ts';
import { JERSEY, centred, motifWidth } from './textures.ts';
import { height, need, rowsIn, stitches, upTo, width } from './tools.ts';
import type { Base, Gauge, Values } from './tools.ts';
import { GAIN, LOSE, Work, compress, zone } from './work.ts';
import type { Style, Zone } from './work.ts';

/** Tour fini : part du tour de pied, pour que la chaussette tienne ; longueur finie : un peu moins que le pied. */
const SNUG = 0.9;
const SHORTER = 1;
/** Part des mailles diminuee dans la pointe. */
const TOE = 0.6;

const size = (name: string, foot: number, length: number, leg: number): Base['sizes'][number] => ({ name, values: { foot, length, leg, rib: Math.min(4, Math.round(leg / 4)) } });

/** Tournant du talon sur `h` mailles : rangs, et mailles qui restent. */
function turned(h: number): { rows: Row[]; left: number } {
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
      ...Array.from({ length: pairs }, () => [right(true), wrong(true)]).flat(),
      ...(each % 2 === 1 ? [right(false), wrong(false)] : []),
      { row: [upTo('k', 0)], count: left },
    ],
    left,
  };
}

const COMMON = {
  family: 'Chaussettes',
  ribbed: true,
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
} as const satisfies Partial<Base>;

interface Counts {
  n: number;
  h: number;
  /** Tours de la pointe qui changent de largeur, dont ceux suivis d'un tour uni ; mailles d'une moitie au bout. */
  toe: { times: number; slow: number; rows: number; last: number };
  leg: number;
  ribbing: number;
  length: number;
}

function counts(v: Values, g: Gauge, style: Style): Counts {
  const n = stitches(g, (v['foot'] as number) * SNUG, Math.max(4, motifWidth(style.texture)));
  const h = n / 2;
  need(h >= 10, 'Chaussette trop petite pour cet échantillon : prendre un fil plus fin.');
  const [leg, ribbing] = [rowsIn(g, v['leg'] as number), rowsIn(g, v['rib'] as number)];
  need(leg >= ribbing, 'Les côtes sont plus hautes que la jambe.');
  const times = Math.round((n * TOE) / 4);
  const slow = Math.ceil(times / 2);
  return { n, h, toe: { times, slow, rows: times + slow, last: h - 2 * times }, leg, ribbing, length: rowsIn(g, (v['length'] as number) - SHORTER) };
}

/** Une moitie du pied : diminutions de part et d'autre, a une maille du bord. */
const halfFoot = (n: number, more: Partial<Zone> = {}): Zone => zone(JERSEY, n, { edge: 1, dec: ['ssk', 'k2tog'], ...more });

/** Pointe, ou talon rapporte : `slow` tours de diminutions suivis d'un tour uni, puis a tous les tours. */
function close(work: Work, { times, slow }: Counts['toe']): void {
  for (let k = 0; k < times; k++) {
    work.step({ 0: LOSE, 1: LOSE });
    if (k < slow) work.step();
  }
}

const TOO_SHORT = 'Pied trop court pour ce tour de pied et cet échantillon.';
const PATTERNED = 'Le point choisi couvre la jambe et le dessus du pied ; semelle, talon et pointe sont en jersey.';
/** Ce que deux epaisseurs changent : ni cotes ni renfort, tout ce qui se reprend ou se ferme va par paires. */
const doubled = (style: Style, end: string, ...more: string[]): string[] => (style.double === undefined ? [] : [
  'Jambe en jersey : elle ne serre pas. Deux épaisseurs : l\'intérieur est un peu plus étroit ; entre deux tailles, prendre la plus grande.',
  ...more, `${end} : séparer les mailles des deux faces, greffer celles du dedans, puis celles du dehors, chacune avec son fil.`]);
const note = (style: Style): string[] => (style.texture === JERSEY ? [] : [PATTERNED]);

export const SOCK: Base = {
  ...COMMON,
  id: 'sock',
  reversible: true,
  title: 'Chaussette',
  build(v, g, style) {
    const { texture } = style;
    const c = counts(v, g, style);
    const { n, h, toe } = c;
    const work = new Work('round', style, [zone(texture, n, { phase: centred(texture, h) })]).onCastOn();
    work.ribbing(c.ribbing);
    work.steps(c.leg - c.ribbing);
    // talon : autant de rangs que de mailles, une maille glissee a chaque bord ; deux epaisseurs se passent des mailles glissees du renfort
    const right: Row = style.double === undefined ? { row: [{ rep: [{ st: 'sl' }, { st: 'k' }], until: 0 }] } : { row: [{ st: 'sl' }, upTo('k', 0)] };
    const flap: Row[] = Array.from({ length: h }, (_, i) => (i % 2 === 0 ? right : { row: [{ st: 'sl' }, upTo('p', 0)] }));
    if (h % 2 === 1) flap.push({ row: [{ st: 'sl' }, upTo('p', 0)] });
    const turn = turned(h);
    const picked = h / 2;
    const gusset = (turn.left + 2 * (picked + 1) - h) / 2;
    const heel = turn.rows.length;
    const straight = c.length - heel - toe.rows - 1 - 2 * gusset;
    need(straight >= 0, TOO_SHORT);
    const foot = new Work('round', style, [zone(texture, h, { phase: centred(texture, h) + h }), halfFoot(turn.left + 2 * (picked + 1))], { marks: [0], i: work.i, striped: work.striped });
    foot.step({}, { mark: 'pm', count: true });
    for (let k = 0; k < gusset; k++) {
      foot.step({ 1: LOSE });
      foot.step();
    }
    foot.steps(straight);
    foot.zones = [halfFoot(h), halfFoot(h)];
    close(foot, toe);
    const rows: [number, number] = [1, h];
    return {
      pieces: [
        { name: 'Jambe', construction: 'round', castOn: { n }, rows: work.blocks },
        { name: 'Talon', construction: 'flat', start: [{ take: 'needle', of: 'Jambe', n: h }], rows: foldRows([...flap, ...turn.rows]) },
        { name: 'Pied', construction: 'round', start: [
          { take: 'needle', of: 'Jambe', n: h, after: h }, { take: 'pick-up', n: 1 }, { take: 'right-edge', of: 'Talon', n: picked, rows },
          { take: 'needle', of: 'Talon', n: turn.left }, { take: 'left-edge', of: 'Talon', n: picked, rows }, { take: 'pick-up', n: 1 }],
        rows: foot.blocks },
      ],
      joins: [{ join: 'graft', a: { take: 'needle', of: 'Pied', n: toe.last }, b: { take: 'needle', of: 'Pied', n: toe.last, after: toe.last } }],
      facts: [`Dimensions finies : tour ${width(g, n)}, 10 % de moins que le pied ; jambe ${height(g, c.leg)} ; pied ${height(g, c.length)}.`, ...note(style),
        ...doubled(style, 'Bout de la pointe', 'Monter très souplement : le talon doit passer.',
          'Talon : glisser la première paire de chaque rang comme une seule maille. Le long de ses bords et dans les coins, relever une maille avec chaque fil pour faire une paire.'),
        'Pied : le tour commence au début du dessus du pied. En faire deux.'],
    };
  },
};

export const TOE_UP: Base = {
  ...COMMON,
  id: 'toe-up',
  reversible: true,
  title: 'Chaussette depuis la pointe',
  build(v, g, style) {
    const { texture } = style;
    const c = counts(v, g, style);
    const { n, h, toe } = c;
    // pointe et talon ont la meme hauteur ; un tour pose le marqueur, un autre le fil de recuperation
    const straight = c.length - 2 * toe.rows - 2;
    need(straight >= 0, TOO_SHORT);
    const work = new Work('round', style, [halfFoot(toe.last), halfFoot(toe.last)], { marks: [0] });
    work.step({}, { mark: 'pm', count: true });
    for (let k = toe.times; k > 0; k--) {
      work.step({ 0: GAIN, 1: GAIN });
      if (k <= toe.slow) work.step();
    }
    const phase = centred(texture, h);
    work.zones = [zone(texture, h, { phase }), halfFoot(h)];
    work.steps(straight);
    work.add([...compress(work.cells(0), 'marker'), { st: 'rm' }, { st: 'waste', n: h }], { count: n });
    work.zones = [zone(texture, n, { phase })];
    work.steps(c.leg - c.ribbing);
    work.ribbing(c.ribbing);
    work.bindOff();
    const heel = new Work('round', { texture, rib: style.rib }, [halfFoot(h + 1), halfFoot(h + 1)], { marks: [0] });
    heel.step({}, { mark: 'pm', count: true });
    close(heel, toe);
    const last = toe.last + 1;
    return {
      pieces: [
        { name: 'Départ', construction: 'flat', castOn: { n: toe.last, method: 'provisoire' }, rows: [{ row: [upTo('k', 0)] }] },
        { name: 'Chaussette', construction: 'round', start: [{ take: 'needle', of: 'Départ', n: toe.last }, { take: 'cast-on', of: 'Départ', n: toe.last }], rows: work.blocks },
        { name: 'Talon', construction: 'round', start: [{ take: 'waste-below', of: 'Chaussette', n: h }, { take: 'pick-up', n: 1 }, { take: 'waste-above', of: 'Chaussette', n: h }, { take: 'pick-up', n: 1 }],
          rows: heel.blocks },
      ],
      joins: [{ join: 'graft', a: { take: 'needle', of: 'Talon', n: last }, b: { take: 'needle', of: 'Talon', n: last, after: last } }],
      facts: [`Dimensions finies : tour ${width(g, n)}, 10 % de moins que le pied ; jambe ${height(g, c.leg)} ; pied ${height(g, c.length)}.`, ...note(style),
        ...doubled(style, 'Bout du talon', 'Montage provisoire : une paire par maille, une boucle de chaque fil, en alternant ; reprendre les paires dans le même ordre.',
          'Talon : retirer le fil de récupération d\'une face, puis de l\'autre, et remettre les mailles par paires ; dans les coins, relever une maille avec chaque fil.'),
        `Continuer la jambe tant qu'il reste du fil, en gardant de quoi faire le talon${style.double === undefined ? ' et les côtes' : ''}. Rabattre très souplement. En faire deux.`],
    };
  },
};
