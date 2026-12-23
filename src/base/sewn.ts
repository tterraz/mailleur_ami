// Ouvrages a plat et cousus : pull, debardeur. Dos, devant a encolure ronde, manches ou bords d'emmanchure, col.

import type { Join, Piece, Source, SourceEdge } from '../model/index.ts';
import { COLLAR, SLEEVES, pick } from './pull_plan.ts';
import { even, height, need, rowsIn, stitches, width } from './tools.ts';
import type { Base, Gauge, Made, Values } from './tools.ts';
import { GAIN, LOSE, Work, again, zone } from './work.ts';
import type { Style, Zone } from './work.ts';

/** Part de la largeur otee de chaque cote a l'emmanchure ; parts de l'encolure : largeur au dos, profondeur devant. */
const ARMHOLE = 0.1;
const NECK = { wide: 0.4, deep: 0.15 };
/** Part de l'emmanchure que monte la tete de manche, et sa largeur en haut, en part de la manche. */
const CAP = { high: 0.7, top: 0.3 };

/** Rangs pairs, les diminutions aux rangs endroit, bien reparties. */
function pairs(work: Work, times: number, rows: number, shape: readonly [number, number]): void {
  need(rows >= 2 * times, `Pas assez de rangs : ${rows} pour ${times} diminutions.`);
  for (let k = 0; k < rows / 2; k++) {
    work.step(k < times ? { 0: shape } : {});
    work.step();
  }
}

function sewn(v: Values, g: Gauge, style: Style, sleeves: boolean): Made {
  const at = (key: string): number => v[key] as number;
  const { texture } = style;
  const n = stitches(g, (at('chest') + at('ease')) / 2, 2) + 2; // une maille de couture de chaque cote
  const side = Math.max(2, Math.round(n * ARMHOLE));
  const [under, less] = [Math.ceil(side / 2), Math.floor(side / 2)];
  const neck = even(stitches(g, at('neck') * NECK.wide));
  const shoulder = n / 2 - side - neck / 2;
  need(shoulder >= 3, 'Encolure trop large pour ce tour de poitrine.');
  const ribbing = rowsIn(g, at('rib'), 2);
  const length = rowsIn(g, at('body'), 2);
  const high = rowsIn(g, at('armhole'), 2);
  const deep = Math.max(4, rowsIn(g, at('neck') * NECK.deep, 2));
  const slope = Math.min(Math.round(neck / 5), deep / 2 - 1);
  const middle = neck - 2 * slope;
  need(length > ribbing, 'Les côtes sont plus hautes que le corps.');
  need(high - deep >= 2 + 2 * less, 'Emmanchure trop courte pour cette encolure.');

  const start = (): Work => {
    const work = new Work('flat', style, [zone(texture, n, { edge: 1 })]).onCastOn();
    work.ribbing(ribbing);
    work.steps(length - ribbing);
    work.off(under);
    work.off(under);
    return work;
  };
  const back = start();
  pairs(back, less, high - 2, LOSE);
  back.rows.push({ row: [{ st: 'bo', n: shoulder }, { st: 'hold', n: neck }, { st: 'bo', n: shoulder }] });
  const dos: Piece = { name: 'Dos', construction: 'flat', castOn: { n }, rows: back.blocks };

  // le devant se partage : un cote continue, l'autre attend avec les mailles du milieu
  const front = start();
  pairs(front, less, high - deep - 2, LOSE);
  const part = shoulder + slope;
  const at0 = front.zones[0] as Zone;
  const { i, striped } = front;
  const divided = front.rows.length + 1;
  front.rest([front.cells(0).slice(0, part), middle + part]);
  front.zones = [zone(texture, part, { edge: 1, phase: at0.phase })];
  front.step();
  pairs(front, slope, deep - 2, [0, -1]);
  front.bindOff();
  const devant: Piece = { name: 'Devant', construction: 'flat', castOn: { n }, rows: front.blocks };
  const other = new Work('flat', style, [zone(texture, part, { edge: 1, phase: at0.phase + part + middle })], { i, striped });
  other.steps(2);
  pairs(other, slope, deep - 2, [-1, 0]);
  other.bindOff();
  const half: Piece = { name: 'Devant, second côté', construction: 'flat', start: [{ take: 'held', of: 'Devant', n: part, after: middle }], rows: other.blocks };

  // rangs : bas de l'emmanchure, dernier rang avant de rabattre les epaules
  const [low, top] = [length + 1, length + high];
  const ratio = g.sts / g.rows;
  const edge = (take: 'right-edge' | 'left-edge', of: string, a: number, b: number, count = b - a + 1): SourceEdge => ({ take, of, n: count, rows: [a, b] });
  const along = Math.round(deep * ratio);
  // le col tombe juste sur les cotes 2/2
  const round = 4 * Math.floor((neck + middle + 2 * along) / 4);
  const short = neck + middle + 2 * along - round;
  const collar = new Work('round', style, [zone(texture, round)]);
  collar.ribbing(Math.max(1, rowsIn(g, at('collar'))));
  collar.bindOff();
  const col: Piece = { name: 'Col', construction: 'round', start: [
    { take: 'held', of: 'Dos', n: neck }, edge('left-edge', 'Devant', divided, top, along - Math.floor(short / 2)), { take: 'held', of: 'Devant', n: middle },
    edge('right-edge', half.name, 1, deep, along - Math.ceil(short / 2))], rows: collar.blocks };
  const joins: Join[] = [
    { join: 'sew', a: { take: 'top-edge', of: 'Devant', n: shoulder }, b: { take: 'top-edge', of: 'Dos', n: shoulder, after: shoulder } },
    { join: 'sew', a: { take: 'top-edge', of: half.name, n: shoulder }, b: { take: 'top-edge', of: 'Dos', n: shoulder, after: 0 } },
    { join: 'sew', a: edge('right-edge', 'Devant', 1, length), b: edge('left-edge', 'Dos', 1, length) },
    { join: 'sew', a: edge('left-edge', 'Devant', 1, length), b: edge('right-edge', 'Dos', 1, length) },
  ];
  const facts = [`Dimensions finies : tour ${width(g, 2 * (n - 2))}, ${height(g, length)} sous le bras ; emmanchure ${height(g, high)} ; carrure ${width(g, n - 2 * side)} ; encolure ${width(g, round)}.`,
    'Une maille de chaque bord part dans les coutures. Coudre les épaules avant de relever le col.'];

  if (!sleeves) {
    const up = Math.round((high - 2) * ratio);
    const all = 4 * Math.floor((2 * (under + up)) / 4);
    const [a, b] = [Math.ceil(all / 2), Math.floor(all / 2)];
    const lower = Math.round((b * (high - deep)) / high);
    const whole = (e: SourceEdge): Source => ({ ...e, bindOffs: true });
    const trim = new Work('round', style, [zone(texture, all)]);
    trim.ribbing(Math.max(2, rowsIn(g, at('trim'))));
    trim.bindOff();
    const trims: Piece[] = [
      { name: 'Bord d\'emmanchure 1', construction: 'round', start: [whole(edge('right-edge', 'Devant', low, top, a)), whole(edge('left-edge', 'Dos', low, top, b))], rows: trim.blocks },
      { name: 'Bord d\'emmanchure 2', construction: 'round', start: [whole(edge('right-edge', 'Dos', low, top, a)), edge('left-edge', half.name, 1, deep, b - lower),
        whole(edge('left-edge', 'Devant', low, divided - 1, lower))], rows: trim.blocks },
    ];
    return { pieces: [dos, devant, half, col, ...trims], joins, facts: [...facts, 'Coudre aussi les côtés avant de relever les bords d\'emmanchure.'] };
  }

  const arm = even(stitches(g, at('arm'))) + 2;
  const wrist = Math.min(arm, stitches(g, at('wrist'), 4) + 2);
  const [cuff, long] = [ribbing, rowsIn(g, at('sleeve'), 2)];
  const times = (arm - wrist) / 2;
  need(long - cuff > times, 'Manche trop courte pour ce changement de largeur.');
  const flat = even(Math.max(4, arm * CAP.top));
  const lose = (arm - 2 * under - flat) / 2;
  need(lose >= 1, 'Manche trop étroite pour cette emmanchure.');
  const cap = Math.max(even((high - 2) * CAP.high), 2 * lose);
  need(cap + 2 <= high * 1.15, 'Manche trop large pour cette emmanchure.');
  // le motif et les rayures arrivent au dessous de bras en meme temps que sur le corps
  const sleeve = new Work('flat', style, [zone(texture, wrist, { edge: 1 })], { i: length - ribbing - (long - cuff), striped: length - ribbing - (long - cuff) }).onCastOn();
  sleeve.ribbing(cuff);
  sleeve.shaped(again(times, { 0: GAIN }), long - cuff);
  sleeve.off(under);
  sleeve.off(under);
  // diminutions espacees d'abord, a tous les rangs endroit ensuite
  const spare = cap / 2 - lose;
  for (let k = 0, wait = spare; k < cap / 2; k++) {
    const rest = wait > 0 && k % 2 === 1;
    if (rest) wait--;
    const left = cap / 2 - k;
    const due = (sleeve.count - flat) / 2;
    sleeve.step(rest && left > due ? {} : due > 0 ? { 0: LOSE } : {});
    sleeve.step();
  }
  sleeve.bindOff();
  const arms = ['Manche 1', 'Manche 2'].map((name): Piece => ({ name, construction: 'flat', castOn: { n: wrist }, rows: sleeve.blocks }));
  const [from, to] = [long + 1, long + 2 + cap];
  // Le haut de la tete se coud aux derniers rangs de l'emmanchure, ses cotes au reste ; les mailles rabattues du dessous de bras avec eux
  const crown = Math.max(1, Math.min(deep - 2, Math.round((high * flat) / 2 / (flat / 2 + ratio * Math.hypot(cap, lose / ratio)))));
  const lower = Math.max(1, Math.min(to - from, Math.round(((cap + 2) * (high - deep)) / (high - crown))));
  const foot = (e: SourceEdge): SourceEdge => ({ ...e, n: e.n + under, bindOffs: true });
  const topHalf = (of: string, after: number): SourceEdge => ({ take: 'top-edge', of, n: flat / 2, after });
  const [mid, last] = [top - crown, deep - crown];
  joins.push(
    ...arms.map((a): Join => ({ join: 'sew', a: edge('right-edge', a.name, 1, long), b: edge('left-edge', a.name, 1, long) })),
    { join: 'sew', a: foot(edge('right-edge', 'Manche 1', from, to)), b: foot(edge('left-edge', 'Dos', low, mid)) },
    { join: 'sew', a: topHalf('Manche 1', 0), b: edge('left-edge', 'Dos', mid + 1, top) },
    { join: 'sew', a: topHalf('Manche 1', flat / 2), b: edge('right-edge', 'Devant', mid + 1, top) },
    { join: 'sew', a: foot(edge('left-edge', 'Manche 1', from, to)), b: foot(edge('right-edge', 'Devant', low, mid)) },
    { join: 'sew', a: foot(edge('left-edge', 'Manche 2', from, to)), b: foot(edge('right-edge', 'Dos', low, mid)) },
    { join: 'sew', a: topHalf('Manche 2', flat / 2), b: edge('right-edge', 'Dos', mid + 1, top) },
    { join: 'sew', a: topHalf('Manche 2', 0), b: edge('left-edge', half.name, last + 1, deep) },
    { join: 'sew', a: edge('right-edge', 'Manche 2', from + lower, to), b: edge('left-edge', half.name, 1, last) },
    { join: 'sew', a: foot(edge('right-edge', 'Manche 2', from, from + lower - 1)), b: foot(edge('left-edge', 'Devant', low, divided - 1)) },
  );
  return { pieces: [dos, devant, half, ...arms, col], joins,
    facts: [...facts, `Manche : ${width(g, arm - 2)} en haut, ${width(g, wrist - 2)} au poignet, ${height(g, long)} sous le bras, tête ${height(g, cap + 2)}.`,
      'Monter les manches en dernier : milieu du haut de la manche sur la couture d\'épaule, en répartissant l\'aisance dans le haut.'] };
}

const taken = (keys: readonly string[]): Pick<Base, 'fields' | 'sizes'> => {
  const { fields, sizes } = pick(keys);
  return {
    fields: [...fields, { key: 'armhole', label: 'Hauteur d\'emmanchure', min: 8, max: 50 }],
    sizes: sizes.map((s) => ({ name: s.name, values: { ...s.values, armhole: (pick(['yoke']).sizes.find((x) => x.name === s.name)?.values['yoke'] as number) - 0.5 } })),
  };
};

export const PULL: Base = {
  id: 'pull',
  title: 'Pull à plat, cousu',
  family: 'Pulls et gilets',
  ribbed: true,
  variants: [SLEEVES, COLLAR],
  ...taken(['chest', 'ease', 'neck', 'body', 'arm', 'sleeve', 'wrist', 'rib', 'collar']),
  build: (v, g, style) => sewn(v, g, style, true),
};

const vest = taken(['chest', 'ease', 'neck', 'body', 'rib', 'collar']);
export const VEST: Base = {
  id: 'vest',
  title: 'Débardeur',
  family: 'Pulls et gilets',
  ribbed: true,
  variants: [COLLAR],
  fields: [...vest.fields, { key: 'trim', label: 'Bords d\'emmanchure', min: 1, max: 10 }],
  sizes: vest.sizes.map((s) => ({ name: s.name, values: { ...s.values, trim: 2 } })),
  build: (v, g, style) => sewn(v, g, style, false),
};
