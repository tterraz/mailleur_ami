// Tricot d'un ouvrage rang par rang : des zones de point cote a cote, qui s'elargissent ou se retrecissent a leurs bords sans
// deplacer le motif. Chaque rang est calcule maille par maille, vu de l'endroit, puis ecrit avec ses repetitions.

import { stitch } from '../model/index.ts';
import type { Item, Row, RowBlock } from '../model/index.ts';
import { foldRows } from '../text/row_tools.ts';
import { cell, centred, mod, motifWidth, period, single } from './textures.ts';
import type { Texture } from './textures.ts';
import { need, some, upTo } from './tools.ts';

/** Deux fils en bandes de `rows` rangs. */
export interface Stripes {
  rows: number;
  color: string;
}

export interface Style {
  texture: Texture;
  /** Point des cotes. */
  rib: Texture;
  stripes?: Stripes;
  /** Tricot double, tout en jersey : teinte de l'autre fil. */
  double?: string;
}

/** Fin d'un tube resserre sur ses dernieres mailles ; en tricot double, chaque face avec son fil. */
export const drawnIn = (style: Style, left = 'les mailles restantes'): string => (style.double === undefined ? `couper le fil, le passer dans ${left} et serrer.`
  : 'couper les deux fils, passer chacun dans les mailles de sa face et serrer, le dedans d\'abord.');

export interface Zone {
  n: number;
  texture: Texture;
  /** Colonne du motif ou tombe la premiere maille. */
  phase: number;
  /** Mailles endroit gardees a chaque bord, en dehors des augmentations et diminutions. */
  edge: number;
  inc: readonly [string, string];
  dec: readonly [string, string];
  /** Mailles neuves du rang precedent : pas de maille double au-dessus. */
  fresh: Set<number>;
}

export function zone(texture: Texture, n: number, more: Partial<Omit<Zone, 'n' | 'texture'>> = {}): Zone {
  return { n, texture, phase: centred(texture, n), edge: 0, inc: ['m1l', 'm1r'], dec: ['k2tog', 'ssk'], fresh: new Set(), ...more };
}

/** Au debut et a la fin d'une zone : mailles en plus (1, 2) ou en moins (-1). */
export type Shape = readonly [number, number];
export type Shapes = Readonly<Record<number, Shape>>;
/** Ce que fait un rang des marqueurs entre zones. */
type Mark = 'pm' | 'sm' | 'rm';

export const GAIN: Shape = [1, 1];
export const LOSE: Shape = [-1, -1];

export interface WorkOptions {
  /** Zones suivies d'un marqueur. */
  marks?: readonly number[];
  /** Rang du motif ou l'on commence, et rangs deja faits dans les rayures. */
  i?: number;
  striped?: number;
}

export class Work {
  readonly rows: Row[] = [];
  zones: Zone[];
  /** Prochain rang du motif. */
  i: number;
  /** Rangs faits dans les rayures. */
  striped: number;
  /** Vrai a partir d'une bordure : premier fil seul. */
  plain = false;
  private readonly round: boolean;
  private readonly style: Style;
  private readonly marks: ReadonlySet<number>;

  constructor(construction: 'flat' | 'round', style: Style, zones: Zone[], { marks = [], i = 0, striped = 0 }: WorkOptions = {}) {
    this.round = construction === 'round';
    this.style = style;
    this.zones = zones;
    this.marks = new Set(marks);
    this.i = i;
    this.striped = striped;
  }

  get blocks(): RowBlock[] {
    return foldRows(this.rows);
  }

  get count(): number {
    return this.zones.reduce((t, z) => t + z.n, 0);
  }

  /** Premier rang sur des mailles montees : rien a piquer en dessous. */
  onCastOn(): this {
    for (const z of this.zones) z.fresh = new Set(Array.from({ length: z.n }, (_, c) => c));
    return this;
  }

  /** Mailles d'une zone au prochain rang, vues de l'endroit, de droite a gauche. */
  cells(z: number, [a, b]: Shape = [0, 0], i = this.i): string[] {
    const at = this.zones[z] as Zone;
    const { n, edge } = at;
    need((a < 0 ? 2 : 0) + (b < 0 ? 2 : 0) + 2 * edge <= n, 'Trop peu de mailles pour ces diminutions.');
    const outer = (c: number): boolean => !this.round && ((z === 0 && c === 0) || (z === this.zones.length - 1 && c === n - 1));
    const one = (c: number): string => {
      if (c < edge || c >= n - edge) return 'k';
      const st = cell(at.texture, i, c + at.phase);
      return at.fresh.has(c) || outer(c) ? single(st) : st;
    };
    const out: string[] = [];
    let c = 0;
    const plain = (to: number): void => { for (; c < to; c++) out.push(one(c)); };
    plain(edge);
    if (a < 0) { out.push(at.dec[0]); c += 2; }
    for (let k = 0; k < a; k++) { if (k > 0) plain(c + 1); out.push(at.inc[0]); }
    plain(n - edge - (b < 0 ? 2 : Math.max(0, b - 1)));
    if (b < 0) { out.push(at.dec[1]); c += 2; }
    for (let k = 0; k < b; k++) { if (k > 0) plain(c + 1); out.push(at.inc[1]); }
    plain(n);
    return out;
  }

  /** Tricote un rang entier. `count` : annoncer le nombre de mailles. */
  step(shapes: Shapes = {}, { mark = 'sm', count = false }: { mark?: Mark; count?: boolean } = {}): void {
    const all = this.zones.map((_, z) => this.cells(z, shapes[z]));
    this.zones.forEach((z, k) => reshape(z, shapes[k] ?? [0, 0]));
    this.add(this.line(all, this.behind(), mark), count ? { count: this.count } : {});
  }

  steps(n: number): void {
    for (let k = 0; k < n; k++) this.step();
  }

  /** `total` rangs dont quelques-uns, bien repartis, changent de largeur ; a plat, sur l'endroit tant qu'il y a la place. */
  shaped(events: readonly Shapes[], total: number): void {
    for (const e of this.round || this.behind() ? schedule(events.length, total) : onRight(events.length, total)) this.step(e === undefined ? {} : events[e]);
  }

  /** Rang ecrit a la main ; il compte dans le motif et dans les rayures. */
  add(items: Item[], more: Partial<Row> = {}): void {
    this.rows.push({ row: items, ...more, ...this.yarn() });
    this.i++;
    this.striped++;
  }

  /** Rang qui laisse des mailles en attente : points a tricoter, ou nombre de mailles a laisser. */
  rest(parts: readonly (string[] | number)[]): void {
    this.add(parts.flatMap((x) => (typeof x === 'number' ? some('hold', x) : compress(x, 'here'))), { count: parts.reduce<number>((t, x) => t + (typeof x === 'number' ? 0 : x.length), 0) });
  }

  /** Rabat `n` mailles au debut du rang, puis tricote les autres. */
  off(n: number): void {
    const z = this.zones[0] as Zone;
    const ws = this.behind();
    need(z.n > n, 'Trop peu de mailles à rabattre.');
    z.n -= n;
    if (!ws) z.phase += n;
    z.fresh = new Set();
    this.add([{ st: 'bo', n }, ...this.line([this.cells(0)], ws, 'sm')]);
  }

  /** Cotes sur toute la largeur, dans le premier fil ; a plat, `phase` 0 commence par une cote endroit. */
  ribbing(n: number, texture = this.style.rib, phase?: number): void {
    const width = this.count;
    need(!this.round || width % motifWidth(texture) === 0, `${texture.title} en rond : nombre multiple de ${motifWidth(texture)} de mailles.`);
    const from = phase ?? (this.round ? 0 : centred(texture, width));
    for (let k = 0; k < n; k++) {
      const cells = Array.from({ length: width }, (_, c) => cell(texture, k, c + from));
      this.rows.push({ row: compress(this.behind() ? turned(cells) : cells, 'end') });
    }
    if (n > 0) for (const z of this.zones) z.fresh = new Set();
  }

  bindOff(): void {
    this.rows.push({ row: [upTo('bo', 0)] });
  }

  /**
   * Rangs raccourcis qui montent la zone `z` de `rows` rangs, puis fin du rang ; les zones d'avant sont tricotees au premier.
   * `ahead` : le motif de la zone part en avance, pour retomber avec les autres.
   */
  raise(z: number, rows: number, ahead: boolean, mark: Mark = 'sm'): void {
    const at = this.zones[z] as Zone;
    const pairs = rows / 2;
    if (pairs < 1) {
      this.step({}, { mark });
      return;
    }
    const step = Math.max(2, Math.min(5, Math.floor((at.n / 2 - 3) / pairs)));
    const { phase } = at;
    if (ahead) at.phase = phase - period(at.texture).shift * (rows / period(at.texture).rows);
    const marked = this.marks.has(z);
    let from = 0;
    for (let k = 0; k < pairs; k++) {
      const stop = 1 + k * step;
      const before = k === 0 ? this.zones.slice(0, z).map((_, y) => this.cells(y)) : [];
      const right = this.cells(z, [0, 0], this.i + 2 * k).slice(from, at.n - stop);
      this.turn([...this.line([...before, right], false, 'sm', z - before.length, marked, stop)]);
      const wrong = turned(this.cells(z, [0, 0], this.i + 2 * k + 1).slice(stop, at.n - stop));
      this.turn(compress(wrong, z > 0 ? 'marker' : 'end', stop));
      from = stop;
    }
    at.phase = phase;
    const rest = this.cells(z, [0, 0], ahead ? this.i : this.i + rows).slice(from);
    const after = this.zones.slice(z + 1).map((_, y) => this.cells(z + 1 + y));
    for (const x of this.zones) x.fresh = new Set();
    this.add(this.line([rest, ...after], false, mark, z));
  }

  private turn(items: Item[]): void {
    this.rows.push({ row: items, turn: true, ...this.yarn() });
  }

  /** Vrai si le prochain rang se tricote sur l'envers. */
  private behind(): boolean {
    return !this.round && this.rows.length % 2 === 1;
  }

  private yarn(): Pick<Row, 'yarn'> {
    const { stripes } = this.style;
    return stripes && !this.plain && mod(Math.floor(this.striped / stripes.rows), 2) === 1 ? { yarn: 'B' } : {};
  }

  /** Points d'un rang : zones de la `from`-ieme, un marqueur la ou il y en a ; `open` : le rang s'arrete `rest` mailles avant le dernier. */
  private line(zones: readonly string[][], ws: boolean, mark: Mark, from = 0, open = false, rest = 0): Item[] {
    const parts: string[][] = [[]];
    zones.forEach((ops, k) => {
      parts[parts.length - 1]?.push(...ops);
      if (k < zones.length - 1 && this.marks.has(from + k)) parts.push([]);
    });
    const all = parts.flat();
    // un rang uni passe les marqueurs sans les nommer
    if (mark === 'sm' && !open && rest === 0 && (all[0] === 'k' || all[0] === 'p') && all.every((st) => st === all[0])) return compress(ws ? turned(all) : all, 'end');
    if (ws) parts.reverse();
    return parts.flatMap((ops, k): Item[] => {
      const last = k === parts.length - 1;
      return [...compress(ws ? turned(ops) : ops, last && !open ? 'end' : 'marker', last ? rest : 0, mark === 'pm'), ...(last ? [] : [{ st: mark }])];
    });
  }
}

function reshape(z: Zone, [a, b]: Shape): void {
  z.fresh = new Set();
  z.n += a + b;
  z.phase -= a;
  const mark = (from: number, k: number): void => { for (let c = 0; c < k; c++) z.fresh.add(from + c); };
  if (a !== 0) mark(z.edge, a > 0 ? 2 * a - 1 : 1);
  if (b !== 0) mark(z.n - z.edge - (b > 0 ? 2 * b - 1 : 1), b > 0 ? 2 * b - 1 : 1);
}

export const again = (times: number, shapes: Shapes): Shapes[] => Array.from({ length: times }, () => shapes);

/** Pour chaque rang, le numero de la modification qu'il porte ; la derniere est au dernier rang. */
function schedule(times: number, total: number): (number | undefined)[] {
  if (times === 0) return Array.from({ length: total }, () => undefined);
  const gap = Math.floor(total / times);
  need(gap >= 1, `Pas assez de rangs : ${total} pour ${times} modifications.`);
  const long = total % times;
  return Array.from({ length: times }, (_, k) => [...Array.from({ length: gap - 1 + (k < long ? 1 : 0) }, () => undefined), k]).flat();
}

/** Comme `schedule`, a partir d'un rang endroit : les rangs envers ne prennent que ce qui ne tient pas sur les autres. */
function onRight(times: number, total: number): (number | undefined)[] {
  const [right, wrong] = [Math.ceil(total / 2), Math.floor(total / 2)];
  const [a, b] = [schedule(Math.min(times, right), right), schedule(Math.max(0, times - right), wrong)];
  let k = 0;
  return Array.from({ length: total }, (_, i) => ((i % 2 === 0 ? a : b)[Math.floor(i / 2)] === undefined ? undefined : k++));
}

/** Les memes mailles tricotees sur l'envers. */
const turned = (ops: readonly string[]): string[] => [...ops].reverse().map((st) => (st === 'm1l' || st === 'm1r' ? 'm1p' : stitch(st)?.wsEquivalent ?? st));

const consumes = (ops: readonly string[]): number => ops.reduce((t, st) => t + (stitch(st)?.consumes ?? 0), 0);

/**
 * Points dans l'ordre du tricot, la suite la plus longue ecrite comme une repetition : jusqu'a `rest` mailles de la fin ou du
 * marqueur, ou un nombre de fois (`here`, ou `exact`).
 */
export function compress(ops: readonly string[], to: 'end' | 'marker' | 'here', rest = 0, exact = false, longest = 8): Item[] {
  const n = ops.length;
  let best = { from: 0, period: 0, length: 0 };
  for (let p = 1; p <= Math.min(longest, n); p++) {
    for (let s = 0; s + p <= n;) {
      let e = s + p;
      while (e < n && ops[e] === ops[e - p]) e++;
      const length = Math.floor((e - s) / p) * p;
      const whole = p > 8 || ops.slice(s, s + p).every((st) => consumes([st]) === 1);
      if (whole && length > best.length && (p === 1 || length >= 2 * p)) best = { from: s, period: p, length };
      s = Math.max(s + 1, e - p + 1);
    }
  }
  const { from, period: p, length } = best;
  if (length === 0 || (p === 1 && 2 * length < n)) return runs(ops);
  const tail = ops.slice(from + length);
  const block = ops.slice(from, from + p);
  const counted = exact || to === 'here';
  const until = { until: consumes(tail) + rest, ...(to === 'marker' ? { before: 'marker' as const } : {}) };
  const middle: Item[] = p === 1 ? (counted ? some(block[0] as string, length) : [{ st: block[0] as string, ...until }])
    : [{ rep: p > 8 ? compress(block, 'here') : runs(block), ...(counted ? { times: length / p } : until) }];
  return [...runs(ops.slice(0, from)), ...middle, ...runs(tail)];
}

/** Voisines identiques regroupees. */
function runs(ops: readonly string[]): Item[] {
  const out: Item[] = [];
  for (let i = 0; i < ops.length;) {
    let j = i;
    while (ops[j] === ops[i]) j++;
    out.push(...some(ops[i] as string, j - i));
    i = j;
  }
  return out;
}

/** Tour de diminutions regulieres, de `from` a `to` mailles. */
export function evenly(from: number, to: number): Item[] {
  const times = from - to;
  if (times === 0) return [upTo('k', 0)];
  const plain = from - 2 * times;
  need(plain >= 0, 'Trop de diminutions dans un seul tour.');
  const each = Math.floor(plain / times);
  const long = plain % times;
  const group = (k: number): Item[] => [...some('k', k), { st: 'k2tog' }];
  return [...(long > 0 ? [{ rep: group(each + 1), times: long }] : []), { rep: group(each), until: 0 }];
}
