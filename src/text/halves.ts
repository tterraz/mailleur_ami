// Deux cotes d'une encolure tricotes en meme temps : chacun continue sa part des rangs entiers et rabat a ses deux bords.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Side } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { advanced, fit, layoutRow } from './panel.ts';
import type { Layout } from './panel.ts';
import { foldItems, merged } from './row_tools.ts';

/** Mailles a retirer a un bord ; `gap` : rangs entre deux fois (pair). */
export interface Step {
  way: 'bo' | 'dec';
  n: number;
  gap: number;
  /** Diminution : mailles entre elle et le bord (une par defaut). */
  inset?: number;
  /** Diminution faite aussi sur l'envers. */
  any?: boolean;
  /** Pas avant ce rang ; sinon `gap` rangs apres la fois precedente. */
  at?: number;
  /** Point de la diminution sur l'endroit, si le patron le donne. */
  st?: string;
}

/** Un cote : colonnes `from` a `to` du rang entier, comptees dans le sens d'un rang endroit. */
export interface Half {
  from: number;
  to: number;
  /** Vrai si le bord d'encolure est a la fin d'un rang endroit. */
  neckLast: boolean;
  neck: Step[];
  outer: Step[];
  /** Rang de la derniere fois, a chaque bord. */
  last: { neck: number; outer: number };
  /** Mailles rabattues a chaque bord, et rang du premier rabat d'epaule. */
  off: { neck: number; outer: number };
  shoulder?: number;
}

/** Points inseparables d'un rang : une maille, un croisement, un jete et sa diminution. */
interface Cell {
  items: Item[];
  n: number;
}

const MARKERS = new Set(['pm', 'sm', 'rm']);

export function flat(items: readonly Item[]): Item[] {
  return items.flatMap((i): Item[] => {
    if (!isItemRepeat(i)) return MARKERS.has(i.st) ? [] : Array.from({ length: i.n ?? 1 }, () => ({ st: i.st, ...(i.yarn === undefined ? {} : { yarn: i.yarn }) }));
    const one = flat(i.rep);
    return Array.from({ length: i.times ?? 1 }, () => one).flat();
  });
}

/** Marqueurs retires, repetitions comprises. */
export function withoutMarkers(items: readonly Item[]): Item[] {
  return items.flatMap((i): Item[] => (isItemRepeat(i) ? [{ ...i, rep: withoutMarkers(i.rep) }] : MARKERS.has(i.st) ? [] : [i]));
}

/** Rang entier de `width` mailles, coupe en points inseparables ; undefined s'il ne garde pas ses mailles. */
export function cells(items: readonly Item[], width: number): Cell[] | undefined {
  const whole = fit(withoutMarkers(items), width);
  if (!whole) return undefined;
  const out: Cell[] = [];
  let open: Item[] = [];
  let [taken, given] = [0, 0];
  for (const i of flat(whole)) {
    const d = stitch((i as { st: string }).st);
    if (!d) return undefined;
    open.push(i);
    taken += d.consumes;
    given += d.outputs.length;
    if (taken !== given || taken === 0) continue;
    out.push({ items: open, n: taken });
    open = [];
    [taken, given] = [0, 0];
  }
  return open.length === 0 ? out : undefined;
}

/** Rangs entiers, l'un apres l'autre, dont chaque cote prend ses colonnes. */
export class Field {
  /** Cote endroit de chaque colonne, pour les points coupes par un bord. */
  private readonly faces: ('k' | 'p')[];
  private row: Cell[] = [];
  side: Side;
  readonly width: number;
  private readonly next: (side: Side) => Item[] | undefined;

  private readonly round: boolean;

  /** `round` : tous les rangs sur l'endroit. */
  constructor(width: number, side: Side, next: (side: Side) => Item[] | undefined, round = false) {
    this.width = width;
    this.round = round;
    this.side = round || side === 'WS' ? 'RS' : 'WS';
    this.next = next;
    this.faces = Array.from({ length: width }, () => 'k');
  }

  /** Mailles telles qu'un rang deja tricote les montre. */
  see(items: readonly Item[], side: Side): void {
    let at = 0;
    for (const c of cells(items, this.width) ?? []) {
      const st = (c.items[0] as { st: string }).st;
      if (c.n === 1 && (st === 'k' || st === 'p')) this.faces[side === 'RS' ? at : this.width - 1 - at] = (st === 'k') === (side === 'RS') ? 'k' : 'p';
      at += c.n;
    }
  }

  /** Passe au rang suivant ; faux s'il n'est pas connu. */
  advance(): boolean {
    if (!this.round) this.side = this.side === 'RS' ? 'WS' : 'RS';
    const items = this.next(this.side);
    const row = items && cells(items, this.width);
    if (!items || !row) return false;
    this.row = row;
    this.see(items, this.side);
    return true;
  }

  private plain(column: number): Item {
    return { st: (this.faces[column] === 'k') === (this.side === 'RS') ? 'k' : 'p' };
  }

  /** Points du rang en cours sur les colonnes `from` a `to`, dans l'ordre ou on les tricote. */
  part(from: number, to: number): Item[] {
    const right = this.side === 'RS';
    const [a, b] = right ? [from, to] : [this.width - to, this.width - from];
    const out: Item[] = [];
    let at = 0;
    for (const c of this.row) {
      const [start, end] = [Math.max(a, at), Math.min(b, at + c.n)];
      if (start < end && end - start === c.n) out.push(...c.items);
      else for (let k = start; k < end; k++) out.push(this.plain(right ? k : this.width - 1 - k));
      at += c.n;
    }
    return merged(out);
  }
}

export function boundOff(h: Half, edge: 'neck' | 'outer', n: number, at: number): void {
  h.off[edge] += n;
  if (edge === 'outer') h.shoulder ??= at;
}

export const widthOf = (h: Half): number => h.to - h.from;

/** Un rang vu de l'autre face ; undefined s'il n'a pas que des mailles endroit et envers. */
function turned(items: readonly Item[]): Item[] | undefined {
  const list = flat(items) as { st: string }[];
  if (list.some((i) => i.st !== 'k' && i.st !== 'p')) return undefined;
  return merged(list.reverse().map((i) => ({ st: i.st === 'k' ? 'p' : 'k' })));
}

const common = (a: number, b: number): number => (b === 0 ? a : common(b, a % b));

/**
 * Colonnes `from` a `to` de bandes de `width` mailles, prochain rang sur `side` ; un croisement coupe par un bord est tricote
 * sans croiser. `round` : bandes en rond ; `turn` : la suite se tricote a plat, a partir de `side`.
 */
export function cropped(l: Layout, width: number, side: Side, round: boolean, from: number, to: number, turn = false): Layout | undefined {
  const count = l.flat().reduce((n, p) => ('rows' in p ? n * p.rows.length / common(n, p.rows.length) : n), 2);
  let next = l;
  const field = new Field(width, side, (s) => {
    const items = layoutRow(next, s);
    next = advanced(next);
    return items;
  }, round);
  const rows: Item[][] = [];
  // un premier passage montre les mailles telles qu'elles se presentent
  for (let i = 0; i < 2 * count; i++) {
    if (!field.advance()) return undefined;
    if (i < count) continue;
    const items = field.part(from, to);
    const back = turn && (i % 2 === 0) === (side === 'WS') ? turned(items) : items;
    if (!back) return undefined;
    rows.push(back);
  }
  // memes numeros de rangs que le premier motif : un rang pair le reste
  const at = l.flat().find((p) => 'rows' in p)?.at ?? 0;
  return [[{ name: '', rows: rows.map((_, i) => rows[(i - at + count) % count] as Item[]), at }]];
}

/** Colonnes `from` a `to` d'un seul rang endroit de `width` mailles. */
export function columnsOf(items: readonly Item[], width: number, from: number, to: number): Item[] | undefined {
  const field = new Field(width, 'RS', () => [...items], true);
  return field.advance() ? field.part(from, to) : undefined;
}

/** Rang raccourci : mailles laissees au bord exterieur, avant la maille double qui commence le rang, ou a sa fin. */
export interface Short {
  skip: number;
  stop: number;
}

/** Rang d'un cote, bords compris ; `at` : numero du rang. Undefined si un bord retire plus de mailles qu'il n'en reste. */
export function halfRow(f: Field, h: Half, at: number, short: Short = { skip: 0, stop: 0 }): Item[] | undefined {
  const right = f.side === 'RS';
  const neckFirst = right !== h.neckLast; // le rang commence a l'encolure
  const due = (edge: 'neck' | 'outer', way: Step['way']): Step | undefined => {
    const [s] = h[edge];
    if (!s || s.way !== way || (s.at === undefined ? at - h.last[edge] < s.gap : at < s.at)) return undefined;
    h[edge].shift();
    h.last[edge] = at;
    return s;
  };
  const cut = (n: number, first: boolean): void => {
    if (first === right) h.from += n;
    else h.to -= n;
  };
  const off = due(neckFirst ? 'neck' : 'outer', 'bo');
  if (off && off.n > widthOf(h)) return undefined;
  const items: Item[] = off ? [{ st: 'bo', n: off.n }] : [];
  if (off) {
    cut(off.n, true);
    boundOff(h, neckFirst ? 'neck' : 'outer', off.n, at);
  }
  // diminutions, sur l'endroit sauf mention contraire
  const [start, end] = (['first', 'last'] as const).map((x) => {
    const edge = (x === 'first') === neckFirst ? 'neck' : 'outer';
    return right || h[edge][0]?.any ? due(edge, 'dec') : undefined;
  });
  const lost = (start ? 1 : 0) + (end ? 1 : 0);
  const [a, b] = [start, end].map((s) => (s ? s.inset ?? 1 : 0)) as [number, number];
  if (lost > 0 && widthOf(h) < a + b + 2 * lost) return undefined;
  // mailles `lo` a `hi` du cote, dans l'ordre du rang
  const part = (lo: number, hi: number): Item[] => (right ? f.part(h.from + lo, h.from + hi) : f.part(h.to - hi, h.to - lo));
  const w = widthOf(h);
  if (start) items.push(...part(0, a), { st: right ? start.st ?? 'ssk' : 'p2tog' });
  if (short.skip > 0 || short.stop > 0) {
    if (lost > 0 || short.skip + short.stop >= w) return undefined;
    // la maille double est glissee : ce rang ne la tricote pas
    if (short.skip > 0) items.push({ st: 'sl' });
    items.push(...part(short.skip > 0 ? short.skip + 1 : 0, w - short.stop));
    return foldItems(merged(items));
  }
  items.push(...part(start ? a + 2 : 0, w - (end ? b + 2 : 0)));
  if (end) items.push({ st: right ? end.st ?? 'k2tog' : 'ssp' }, ...part(w - b, w));
  if (start) cut(1, true);
  if (end) cut(1, false);
  return foldItems(merged(items));
}

/** Rang uni ou de cotes avec `n` mailles de plus ou de moins, reparties. */
export function spreadInto(items: readonly Item[], live: number, way: 'inc' | 'dec', n: number): Item[] | undefined {
  const whole = fit(withoutMarkers(items), live);
  if (!whole || (way === 'dec' ? 2 * n : n) > live) return undefined;
  const list = flat(whole).map((i) => (i as { st: string }).st);
  if (list.some((st) => st !== 'k' && st !== 'p')) return undefined;
  const out: Item[] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const to = Math.round((i + 0.5) * live / n) - (way === 'dec' ? 1 : 0);
    out.push(...list.slice(at, to).map((st) => ({ st })));
    const next = list[to] ?? 'k';
    out.push({ st: way === 'inc' ? (next === 'k' ? 'm1l' : 'm1p') : `${next}2tog` });
    at = way === 'inc' ? to : to + 2;
  }
  return merged([...out, ...list.slice(at).map((st) => ({ st }))]);
}
