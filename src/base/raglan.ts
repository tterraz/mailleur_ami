// Pulls raglan sans couture : de haut en bas, de bas en haut ; pull a empiecement rond.

import type { Item, Piece, Source } from '../model/index.ts';
import { COLLAR, LESS, MARKS, MORE, SLEEVES, finished, fromBelow, gathered, pick, plan, quarters, risen, shapeYoke, turning, underarms } from './pull_plan.ts';
import { centred, motifWidth } from './textures.ts';
import { need } from './tools.ts';
import type { Base } from './tools.ts';
import { LOSE, Work, again, compress, evenly, zone } from './work.ts';
import type { Zone } from './work.ts';

const KEYS = ['chest', 'ease', 'neck', 'rise', 'yoke', 'body', 'arm', 'sleeve', 'wrist', 'rib', 'collar'];
const COMMON = { family: 'Pulls et gilets', ribbed: true, variants: [SLEEVES, COLLAR], ...pick(KEYS) } as const satisfies Partial<Base>;

export const RAGLAN: Base = {
  ...COMMON,
  id: 'raglan',
  title: 'Pull raglan de haut en bas',
  build(v, g, style) {
    const p = plan(v, g, style, 2);
    const { under, front, sleeve, ribbing } = p;
    const work = new Work('round', style, quarters(p, style, p.top.front, p.top.sleeve), { marks: MARKS }).onCastOn();
    work.ribbing(p.collar);
    work.step({}, { mark: 'pm', count: true });
    if (p.raised > 0) work.raise(0, p.raised, true);
    shapeYoke(p, work, p.yoke - 1, MORE.body, MORE.sleeves);
    // les manches attendent, des mailles se montent sous les bras
    const [back, arm] = work.zones.map((z) => z.phase) as [number, number];
    const off: Item[] = [{ st: 'rm' }, { st: 'hold', n: sleeve }];
    work.add([...compress(work.cells(0), 'marker'), ...off, { st: 'rm' }, { st: 'co', n: under }, ...compress(work.cells(2), 'marker'), ...off, { st: 'co', n: under }], { count: p.body });
    const split = work.rows.length;
    const { i, striped } = work;
    const cast = Array.from({ length: under }, (_, c) => front + c);
    work.zones = [zone(style.texture, p.body, { phase: back, fresh: new Set([...cast, ...cast.map((c) => c + front + under)]) })];
    work.steps(p.length - ribbing);
    work.ribbing(ribbing);
    work.bindOff();
    const whole: Piece = { name: 'Empiècement et corps', construction: 'round', castOn: { n: p.neck }, rows: work.blocks };

    const rows = p.long - ribbing;
    const tube = new Work('round', style, [zone(style.texture, p.arm, { edge: 1, phase: arm - under / 2 })], { i, striped }).onCastOn();
    tube.steps(p.taper.plain);
    tube.shaped(again(p.taper.times, { 0: LOSE }), rows - p.taper.plain);
    tube.ribbing(ribbing);
    tube.bindOff();
    const arms = ['Manche 1', 'Manche 2'].map((name, k): Piece => {
      // les mailles montees sous le bras se prennent par leur pied, du dernier dessous de bras au premier
      const past = k === 0 ? under : 0;
      const foot = (after: number): Source => ({ take: 'bottom-edge', of: whole.name, n: under / 2, row: split, after });
      const start: Source[] = [foot(past + under / 2), { take: 'held', of: whole.name, n: sleeve, row: split, ...(k === 0 ? {} : { after: sleeve }) }, foot(past)];
      return { name, construction: 'round', start, rows: tube.blocks };
    });
    return {
      pieces: [whole, ...arms],
      facts: [...finished(p, g), 'Le tour commence au début du dos ; la manche commence au milieu du dessous de bras. Rabattre souplement.', ...turning(p.raised)],
    };
  },
};

const FROM_BELOW = 'Les tours commencent au début du dos ; ceux des manches, au milieu du dessous de bras. Rabattre souplement.';

export const RAGLAN_UP: Base = {
  ...COMMON,
  id: 'raglan-up',
  title: 'Pull raglan de bas en haut',
  build(v, g, style) {
    const p = plan(v, g, style, 4);
    need(p.yoke > 2, 'Empiècement trop court.');
    const { body, arms, i, striped } = fromBelow(p, style);
    const work = new Work('round', style, quarters(p, style, p.front, p.sleeve), { marks: MARKS, i, striped });
    work.step({}, { mark: 'pm', count: true });
    shapeYoke(p, work, p.yoke - 2, LESS.body, LESS.sleeves);
    work.raise(0, p.raised, false, 'rm');
    work.ribbing(p.collar);
    work.bindOff();
    return {
      pieces: [body, ...arms, { name: 'Empiècement', construction: 'round', start: gathered(p), rows: work.blocks }],
      joins: underarms(p),
      facts: [...finished(p, g), FROM_BELOW, ...turning(p.raised)],
    };
  },
};

/** Part de la hauteur de l'empiecement avant le premier tour de diminutions. */
const FIRST = 0.45;
/** Mailles gardees au plus fort d'un tour de diminutions. */
const KEPT = 0.72;

export const ROUND_YOKE: Base = {
  ...COMMON,
  id: 'round-yoke',
  title: 'Pull à empiècement rond',
  build(v, g, style) {
    const p = plan(v, g, style, 4);
    const { body, arms, i, striped } = fromBelow(p, style);
    const w = Math.max(4, motifWidth(style.texture));
    const from = 2 * (p.front + p.sleeve);
    need(from >= p.neck, 'Encolure trop large pour ce tour de poitrine.');
    const times = Math.max(3, Math.ceil(Math.log(p.neck / from) / Math.log(KEPT)));
    // le tour commence au debut du dos : motif centre au milieu du dos, qui garde sa part des mailles
    const yoke = (n: number): Zone => zone(style.texture, n, { phase: centred(style.texture, Math.round((n * p.front) / from)) });
    const work = new Work('round', style, [yoke(from)], { i, striped });
    const rows = p.yoke - 1;
    const gap = Math.floor((rows * (1 - FIRST)) / (times - 1));
    const early = rows - gap * (times - 1);
    need(gap >= 2 && early >= 2, 'Empiècement trop court.');
    let n = from - (from % w);
    // quelques mailles de moins au premier tour, pour un nombre entier de motifs
    if (n < from) {
      work.add(evenly(from, n), { count: n });
      work.zones = [yoke(n)];
    }
    for (let k = 1; k <= times; k++) {
      const next = k === times ? p.neck : Math.round((from * (p.neck / from) ** (k / times)) / w) * w;
      // le motif reprend au milieu du dos apres chaque tour de diminutions, tricote a l'endroit
      work.steps((k === 1 ? early - (n < from ? 1 : 0) : gap) - 1);
      work.add(evenly(n, next), { count: next });
      n = next;
      work.zones = [yoke(n)];
    }
    const back = 2 * Math.round(p.neck / 6);
    const raised = risen(style, back, 2 * Math.round(p.raised / 2));
    const collar = new Work('round', { ...style }, [zone(style.texture, back), zone(style.texture, p.neck - back, { phase: centred(style.texture, back) + back })], { marks: [0], i: work.i, striped: work.striped });
    collar.step({}, { mark: 'pm' });
    if (raised > 0) collar.raise(0, raised, false, 'rm');
    collar.ribbing(p.collar);
    collar.bindOff();
    work.rows.push(...collar.rows);
    return {
      pieces: [body, ...arms, { name: 'Empiècement', construction: 'round', start: gathered(p), rows: work.blocks }],
      joins: underarms(p),
      facts: [...finished(p, g), `Empiècement : ${times} tours de diminutions, répartis sur tout le tour. Un jacquard peut se placer entre eux.`, FROM_BELOW, ...turning(raised)],
    };
  },
};
