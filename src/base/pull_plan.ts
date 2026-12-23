// Pulls : tailles, mesures et calculs communs.

import type { Join, Piece, SourceEdge } from '../model/index.ts';
import { JERSEY, centred, motifWidth, period } from './textures.ts';
import { even, half, height, need, rowsIn, stitches, width } from './tools.ts';
import type { Field, Gauge, Size, Values, Variant } from './tools.ts';
import { GAIN, LOSE, Work, again, zone } from './work.ts';
import type { Shapes, Style, Zone } from './work.ts';

/** Part des mailles du corps laissee sous chaque bras ; part de l'encolure au-dessus de chaque manche. */
const UNDERARM = 0.08;
const SHOULDER = 0.17;
/** Longueur de manche unie, du cote du bras (cm). */
const BEFORE = 3;

/**
 * Poitrine, haut du bras, longueur de bras, profondeur d'emmanchure : Craft Yarn Council (milieu des plages). Encolure,
 * poignet, longueur du corps, col : estimes ici d'apres elles.
 */
const size = (name: string, chest: number, arm: number, sleeve: number, armhole: number, body: number, ease = 6): Size => ({
  name, values: { chest, ease, neck: half(30 + 0.17 * chest), yoke: half(armhole + 2), body, arm: half(arm * 1.12), sleeve, wrist: half(9 + 0.27 * arm), rib: chest < 70 ? 4 : 5,
    collar: chest < 70 ? 2 : 2.5, rise: chest < 70 ? 1.5 : 2 },
});

export const SIZES: Size[] = [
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

export const FIELDS: Field[] = [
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
  { key: 'collar', label: 'Hauteur du col', min: 0, max: 35 },
];

/** Mesures `keys`, dans cet ordre. */
export const pick = (keys: readonly string[]): { fields: Field[]; sizes: Size[] } => ({
  fields: keys.map((k) => FIELDS.find((f) => f.key === k) as Field),
  sizes: SIZES.map((s) => ({ name: s.name, values: Object.fromEntries(keys.map((k) => [k, s.values[k] as number])) })),
});

/** Manche arretee a une part de sa longueur, a la largeur qu'elle a la. */
const shorter = (part: number) => (v: Values): Values => {
  const { arm = 0, wrist = 0, sleeve = 0 } = v;
  return { ...v, sleeve: half(sleeve * part), wrist: half(arm - (arm - wrist) * part) };
};
export const SLEEVES: Variant = { key: 'sleeves', label: 'Manches', options: [
  { title: 'Longues', change: (v) => v }, { title: 'Trois quarts', change: shorter(0.7) }, { title: 'Courtes', change: shorter(0.3) }] };
export const COLLAR: Variant = { key: 'collar', label: 'Col', options: [
  { title: 'Ras du cou', change: (v) => v }, { title: 'Montant', change: (v) => ({ ...v, collar: 7 }) }, { title: 'Roulé', change: (v) => ({ ...v, collar: 20 }) }] };

/** Mailles de l'empiecement : au dessous de bras (`front`, `sleeve`), puis a l'encolure (`top`) ; toutes paires. */
export interface Plan {
  body: number;
  under: number;
  arm: number;
  wrist: number;
  neck: number;
  /** Dos ou devant, manche. */
  front: number;
  sleeve: number;
  top: { front: number; sleeve: number };
  /** Hauteurs, en tours. */
  yoke: number;
  length: number;
  long: number;
  ribbing: number;
  collar: number;
  raised: number;
  /** Diminutions d'une manche, et tours unis du cote du bras. */
  taper: { times: number; plain: number };
}

/** `least` : mailles laissees au moins a la manche, a l'encolure. */
export function plan(v: Values, g: Gauge, style: Style, least: number): Plan {
  const at = (key: string): number => v[key] as number;
  const body = stitches(g, at('chest') + at('ease'), Math.max(4, motifWidth(style.texture)));
  const under = Math.max(2, even(body * UNDERARM));
  const arm = stitches(g, at('arm'), 2);
  const wrist = stitches(g, at('wrist'), 4);
  const neck = stitches(g, at('neck'), 4);
  const [front, sleeve] = [body / 2 - under, arm - under];
  const narrow = Math.max(least, Math.min(sleeve, even(neck * SHOULDER)));
  const top = { sleeve: narrow, front: neck / 2 - narrow };
  need(sleeve >= least, 'Manche trop étroite pour ce corps.');
  need(top.front >= 8 && front >= top.front, 'Encolure trop large ou trop étroite pour ce tour de poitrine.');
  need(arm >= wrist, 'Le poignet est plus large que le haut de la manche.');
  const [ribbing, length, long] = [rowsIn(g, at('rib')), rowsIn(g, at('body')), rowsIn(g, at('sleeve'))];
  need(length > ribbing && long > ribbing, 'Les côtes sont plus hautes que le corps ou la manche.');
  const times = (arm - wrist) / 2;
  need(long - ribbing > times, 'Manche trop courte pour ce changement de largeur.');
  return { body, under, arm, wrist, neck, front, sleeve, top, yoke: rowsIn(g, at('yoke')), length, long, ribbing, collar: rowsIn(g, at('collar')),
    raised: risen(style, top.front, rowsIn(g, at('rise'))), taper: { times, plain: Math.min(rowsIn(g, BEFORE), long - ribbing - times) } };
}

/** Rangs raccourcis qui montent `n` mailles d'environ `rows` rangs, sans casser le motif. */
export function risen({ texture }: Style, n: number, rows: number): number {
  const by = Math.max(2, period(texture).rows);
  return by * Math.min(Math.round(rows / by - (by === 2 ? 0.25 : 0)), Math.floor((2 * Math.floor((n - 6) / 4)) / by));
}

/** Dos, manche, devant, manche ; `front` et `sleeve` : mailles au depart. Le motif se suivra du dos au devant sous les bras. */
export function quarters(p: Plan, { texture }: Style, front: number, sleeve: number): Zone[] {
  const back = centred(texture, front);
  return [back, undefined, back + p.front + p.under, undefined].map((phase) => zone(texture, phase === undefined ? sleeve : front, { edge: 1, ...(phase === undefined ? {} : { phase }) }));
}
export const MARKS = [0, 1, 2];

/**
 * Faconne l'empiecement sur `rows` rangs : ceux qui ne changent que le corps, ou que les manches, alternent avec les autres.
 */
export function shapeYoke(p: Plan, work: Work, rows: number, body: Shapes, sleeves: Shapes): void {
  const [wide, high] = [(p.front - p.top.front) / 2, (p.sleeve - p.top.sleeve) / 2];
  const most = Math.max(wide, high);
  need(most <= rows, `Empiècement trop court : ${most} tours à façonner pour ${rows} tours.`);
  const both = Math.min(wide, high);
  const events: Shapes[] = [];
  for (let i = 0; i < Math.max(both, most - both); i++) {
    if (i < both) events.push({ ...body, ...sleeves });
    if (i < most - both) events.push(wide > high ? body : sleeves);
  }
  work.shaped(events, rows);
}

/** Corps et manches en rond depuis le bas ; les dessous de bras restent en attente. */
export function fromBelow(p: Plan, style: Style): { body: Piece; arms: Piece[]; i: number; striped: number } {
  const { under, front, sleeve, ribbing } = p;
  const work = new Work('round', style, [zone(style.texture, p.body, { phase: centred(style.texture, front) })]).onCastOn();
  work.ribbing(ribbing);
  work.steps(p.length - ribbing - 1);
  const cells = work.cells(0);
  work.rest([cells.slice(0, front), under, cells.slice(front + under, 2 * front + under), under]);
  const body: Piece = { name: 'Corps', construction: 'round', castOn: { n: p.body }, rows: work.blocks };
  const { i, striped } = work;
  // la manche finit au meme rang du motif et des rayures que le corps
  const rows = p.long - ribbing;
  const arm = new Work('round', style, [zone(style.texture, p.wrist, { edge: 1 })], { i: i - rows, striped: striped - rows }).onCastOn();
  arm.ribbing(ribbing);
  arm.shaped(again(p.taper.times, { 0: GAIN }), rows - p.taper.plain);
  arm.steps(p.taper.plain - 1);
  arm.rest([under / 2, arm.cells(0).slice(under / 2, under / 2 + sleeve), under / 2]);
  const arms = ['Manche 1', 'Manche 2'].map((name): Piece => ({ name, construction: 'round', castOn: { n: p.wrist }, rows: arm.blocks }));
  return { body, arms, i, striped };
}

const needle = (of: string, n: number, after = 0): SourceEdge => ({ take: 'needle', of, n, ...(after > 0 ? { after } : {}) });
/** Dos, manche, devant, manche sur une meme aiguille. */
export const gathered = (p: Plan): SourceEdge[] => [needle('Corps', p.front), needle('Manche 1', p.sleeve), needle('Corps', p.front, p.front), needle('Manche 2', p.sleeve)];
/** La manche commence au milieu du dessous de bras : sa premiere moitie touche le dos (manche 1) ou le devant (manche 2). */
export function underarms({ under }: Plan): Join[] {
  const held = (of: string, after: number): SourceEdge => ({ take: 'held', of, n: under / 2, ...(after > 0 ? { after } : {}) });
  return ['Manche 1', 'Manche 2'].flatMap((a, i): Join[] => [0, under / 2].map((x) => ({ join: 'graft', a: held('Corps', i * under + x), b: held(a, x) })));
}

export const LESS = { body: { 0: LOSE, 2: LOSE }, sleeves: { 1: LOSE, 3: LOSE } };
export const MORE = { body: { 0: GAIN, 2: GAIN }, sleeves: { 1: GAIN, 3: GAIN } };

export const finished = (p: Plan, g: Gauge): string[] => [
  `Dimensions finies : corps ${width(g, p.body)} de tour, ${height(g, p.length)} sous le bras ; empiècement ${height(g, p.yoke)} ; encolure ${width(g, p.neck)}.`,
  `Manche : ${width(g, p.arm)} en haut, ${width(g, p.wrist)} au poignet, ${height(g, p.long)} de long.`];
export const turning = (raised: number): string[] =>
  (raised > 0 ? ['Rangs raccourcis du dos : mailles enveloppées ou à l\'allemande, au choix ; tricoter les boucles au tour suivant.'] : []);
export const plainStyle = (style: Style): Style => ({ ...style, texture: JERSEY });
