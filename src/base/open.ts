// Tricotes de haut en bas depuis l'encolure : gilet raglan ouvert, a plat ; poncho.

import type { Item, Piece, Source } from '../model/index.ts';
import { COLLAR, SLEEVES, finished, pick, plan, risen, shapeYoke, turning } from './pull_plan.ts';
import { GARTER, balanced, centred, motifWidth } from './textures.ts';
import { even, height, need, rowsIn, stitches, width } from './tools.ts';
import type { Base, Gauge } from './tools.ts';
import { GAIN, LOSE, Work, again, compress, zone } from './work.ts';
import type { Style } from './work.ts';

/** Bande a rabattre au bord d'un devant, relevee sur `rows` rangs ; `holes` : boutonnieres espacees d'environ autant de cm. */
function band(name: string, of: string, take: 'right-edge' | 'left-edge', rows: number, tall: number, g: Gauge, style: Style, holes?: number): { piece: Piece; buttons: number } {
  const { rib } = style;
  const w = motifWidth(rib);
  let n = balanced(rib, Math.round((rows * g.sts) / g.rows));
  if (n > rows) n -= w;
  const work = new Work('flat', style, [zone(rib, n)]);
  const middle = 2 * Math.floor(tall / 4);
  let buttons = 0;
  if (holes === undefined) work.ribbing(tall, rib, 0);
  else {
    const between = Math.max(2, Math.round(((n * 10) / g.sts - 2) / holes));
    const gap = w * Math.floor((n - 4) / between / w);
    need(gap >= 4, 'Devant trop court pour des boutonnières.');
    const first = w * Math.round((n - 2 - gap * between) / 2 / w);
    work.ribbing(middle, rib, 0);
    const cells = Array.from({ length: n }, (_, c) => rib.rows[0]?.[c % w] as string);
    for (let c = first; c + 2 <= n && buttons <= between; c += gap, buttons++) cells.splice(c, 2, 'yo', 'k2tog');
    work.rows.push({ row: compress(cells, 'end', 0, false, gap) });
    work.ribbing(tall - middle - 1, rib, 0);
  }
  work.bindOff();
  return { piece: { name, construction: 'flat', start: [{ take, of, n, rows: [1, rows] }], rows: work.blocks }, buttons };
}

export const CARDIGAN: Base = {
  id: 'cardigan',
  title: 'Gilet raglan ouvert',
  family: 'Pulls et gilets',
  ribbed: true,
  variants: [SLEEVES, { ...COLLAR, options: COLLAR.options.slice(0, 2) }],
  fields: [...pick(['chest', 'ease', 'neck', 'rise', 'yoke', 'body', 'arm', 'sleeve', 'wrist', 'rib', 'collar']).fields,
    { key: 'band', label: 'Bandes de boutonnage', min: 1, max: 8 }],
  sizes: pick(['chest', 'ease', 'neck', 'rise', 'yoke', 'body', 'arm', 'sleeve', 'wrist', 'rib', 'collar']).sizes
    .map((s) => ({ name: s.name, values: { ...s.values, ease: (s.values['ease'] as number) + 2, band: (s.values['chest'] as number) < 70 ? 2 : 3 } })),
  build(v, g, style) {
    const p = plan(v, g, style, 2);
    const { under, front, sleeve } = p;
    const { texture } = style;
    const [ribbing, collar] = [even(p.ribbing), even(p.collar)];
    // demi-devant, manche, dos, manche, demi-devant ; le motif se suit d'un devant a l'autre par le dos
    const back = centred(texture, p.top.front);
    const flank = front + under;
    const halves = { front: front / 2, top: p.top.front / 2 };
    const right = back + (front - p.top.front) / 2 - flank + front / 2;
    const work = new Work('flat', style, [
      zone(texture, halves.top, { edge: 1, phase: right }), zone(texture, p.top.sleeve, { edge: 1 }), zone(texture, p.top.front, { edge: 1 }),
      zone(texture, p.top.sleeve, { edge: 1 }), zone(texture, halves.top, { edge: 1, phase: back + flank }),
    ], { marks: [0, 1, 2, 3] }).onCastOn();
    work.ribbing(collar);
    work.step({}, { mark: 'pm', count: true });
    work.step();
    if (p.raised > 0) {
      work.raise(2, p.raised, true);
      work.step();
    }
    const rows = 2 * Math.floor((p.yoke - 2) / 2);
    shapeYoke(p, work, rows, { 0: [0, 1], 2: GAIN, 4: [1, 0] }, { 1: GAIN, 3: GAIN });
    const n = 2 * halves.front + front + 2 * under;
    const off: Item[] = [{ st: 'rm' }, { st: 'hold', n: sleeve }, { st: 'rm' }, { st: 'co', n: under }];
    const arm = (work.zones[1] as { phase: number }).phase;
    const start = (work.zones[0] as { phase: number }).phase;
    work.add([...compress(work.cells(0), 'marker'), ...off, ...compress(work.cells(2), 'marker'), ...off, ...compress(work.cells(4), 'end')], { count: n });
    const split = work.rows.length;
    const { i, striped } = work;
    const cast = Array.from({ length: under }, (_, c) => halves.front + c);
    work.zones = [zone(texture, n, { edge: 1, phase: start, fresh: new Set([...cast, ...cast.map((c) => c + front + under)]) })];
    const length = 2 * Math.round((p.length - ribbing + 1) / 2) - 1;
    work.steps(length);
    work.ribbing(ribbing);
    const rowsAll = work.rows.length;
    work.bindOff();
    const whole: Piece = { name: 'Empiècement et corps', construction: 'flat', castOn: { n: 2 * halves.top + p.top.front + 2 * p.top.sleeve }, rows: work.blocks };

    const long = p.long - p.ribbing;
    const tube = new Work('round', style, [zone(texture, p.arm, { edge: 1, phase: arm - under / 2 })], { i, striped }).onCastOn();
    tube.steps(p.taper.plain);
    tube.shaped(again(p.taper.times, { 0: LOSE }), long - p.taper.plain);
    tube.ribbing(p.ribbing);
    tube.bindOff();
    const arms = ['Manche 1', 'Manche 2'].map((name, k): Piece => {
      const past = k === 0 ? under : 0;
      const foot = (after: number): Source => ({ take: 'bottom-edge', of: whole.name, n: under / 2, row: split, after });
      return { name, construction: 'round', start: [foot(past + under / 2), { take: 'held', of: whole.name, n: sleeve, row: split, ...(k === 0 ? {} : { after: sleeve }) }, foot(past)], rows: tube.blocks };
    });
    const tall = Math.max(4, rowsIn(g, v['band'] as number, 2));
    const holed = band('Bande à boutonnières', whole.name, 'right-edge', rowsAll, tall, g, style, 8);
    const plain = band('Bande à boutons', whole.name, 'left-edge', rowsAll, tall, g, style);
    return {
      pieces: [whole, ...arms, holed.piece, plain.piece],
      facts: [...finished({ ...p, body: n }, g), `Bandes : ${height(g, tall)}, en plus du tour du corps une fois fermées ; ${holed.buttons} boutons, à coudre en face des boutonnières.`,
        'La manche commence au milieu du dessous de bras. Pour boutonner de l\'autre côté, échanger les deux bandes.', ...turning(p.raised)],
    };
  },
};

export const PONCHO: Base = {
  id: 'poncho',
  title: 'Poncho',
  family: 'Pulls et gilets',
  ribbed: true,
  variants: [COLLAR],
  fields: [
    { key: 'neck', label: 'Tour d\'encolure', min: 25, max: 100 },
    { key: 'rise', label: 'Dos plus haut que le devant', min: 0, max: 8 },
    { key: 'depth', label: 'Hauteur sous le col', min: 10, max: 120 },
    { key: 'shoulders', label: 'Tour d\'épaules, bras compris', min: 40, max: 180 },
    { key: 'hem', label: 'Tour du bas', min: 50, max: 320 },
    { key: 'edge', label: 'Bordure au point mousse', min: 0, max: 20 },
    { key: 'collar', label: 'Hauteur du col', min: 0, max: 35 },
  ],
  // hauteurs et tours d'epaules estimes ici ; bas moitie plus large que les epaules : au-dela, il fait des plis en eventail
  sizes: ([['Enfant 4 ans', 40, 32, 72, 108], ['Enfant 8 ans', 41.5, 38, 82, 122], ['Enfant 12 ans', 43, 44, 96, 142], ['Femme S M', 46, 52, 110, 164], ['Femme L XL', 49, 58, 126, 188],
    ['Homme', 48, 62, 122, 182]] as const)
    .map(([name, neck, depth, shoulders, hem]) => ({ name, values: { neck, rise: 2, depth, shoulders, hem, edge: 2, collar: 2.5 } })),
  build(v, g, style) {
    const { texture } = style;
    const neck = stitches(g, v['neck'] as number, 4);
    const side = Math.max(4, even(neck * 0.17));
    const front = neck / 2 - side;
    need(front >= 8, 'Encolure trop petite pour cet échantillon.');
    const edge = rowsIn(g, v['edge'] as number, 2);
    const rows = rowsIn(g, v['depth'] as number) - edge - 1;
    need(rows >= 8, 'Poncho trop court.');
    // Vite jusqu'aux epaules, un tour sur deux ; puis de loin en loin jusqu'au bas
    const gains = (key: string): number => Math.max(0, Math.round((((v[key] as number) * g.sts) / 10 - neck) / 8));
    const fast = Math.min(gains('shoulders'), gains('hem'), Math.floor(rows / 2));
    const slow = Math.min(gains('hem') - fast, Math.floor((rows - 2 * fast) / 2));
    need(fast + slow >= 4, 'Bas trop étroit pour cette encolure.');
    const raised = risen(style, front, rowsIn(g, v['rise'] as number));
    const work = new Work('round', style, [front, side, front, side].map((n) => zone(texture, n, { edge: 1 })), { marks: [0, 1, 2] }).onCastOn();
    work.ribbing(rowsIn(g, v['collar'] as number));
    work.step({}, { mark: 'pm', count: true });
    if (raised > 0) work.raise(0, raised, true);
    const all = { 0: GAIN, 1: GAIN, 2: GAIN, 3: GAIN };
    work.shaped(again(fast, all), 2 * fast);
    work.shaped(again(slow, all), rows - 2 * fast);
    for (const z of work.zones) Object.assign(z, { texture: GARTER, edge: 0, phase: 0 });
    work.plain = true;
    work.i = 1; // la bordure commence par un tour envers
    work.steps(edge);
    work.bindOff();
    return {
      pieces: [{ name: 'Poncho', construction: 'round', castOn: { n: neck }, rows: work.blocks }],
      facts: [`Dimensions finies : encolure ${width(g, neck)} ; hauteur sous le col ${height(g, rows + edge + 1)}, un peu plus le long des lignes d'augmentations ; tour du bas ${width(g, work.count)}.`,
        'Le tour commence au début du dos. Rabattre souplement.', ...turning(raised)],
    };
  },
};
