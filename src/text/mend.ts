// Rang de diagramme qui ne tombe pas juste parce qu'un de ses croisements a une maille de trop ou de moins : le croisement
// voisin qui remet le rang d'aplomb, s'il n'y en a qu'un.

import type { Item } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { flat } from './halves.ts';
import { fit, madeBy, used } from './panel.ts';
import { foldItems, merged } from './row_tools.ts';

const CROSS = /^([1-6])\/([1-6])(LC|RC|LPC|RPC)$/;

/** Mailles qu'un point trouve sous lui, vues de l'endroit : « 2/1 RPC », une envers puis deux endroit. */
function found(st: string): string | undefined {
  const m = CROSS.exec(st);
  if (!m) return st === 'k' || st === 'p' ? st : undefined;
  const [over, under] = ['k'.repeat(Number(m[1])), ((m[3] as string).includes('P') ? 'p' : 'k').repeat(Number(m[2]))];
  return (m[3] as string).startsWith('R') ? under + over : over + under;
}

/** Mailles qu'un rang laisse, vues de l'endroit ; « ? » pour un point qui en change le nombre. */
function left(st: string): string {
  const m = CROSS.exec(st);
  if (!m) return st === 'k' || st === 'p' ? st : '?';
  const [over, under] = ['k'.repeat(Number(m[1])), ((m[3] as string).includes('P') ? 'p' : 'k').repeat(Number(m[2]))];
  return (m[3] as string).startsWith('R') ? over + under : under + over;
}

const points = (items: readonly Item[]): string[] => flat(items).map((i) => (i as { st: string }).st);

/** `items` sur `n` mailles avec un croisement change, tel que chaque maille reste ce que montre le rang `before` (en rond). */
export function mended(items: readonly Item[], before: readonly Item[], n: number): { items: Item[]; from: string; to: string } | undefined {
  const shown = points(before).map(left).join('');
  const list = points(items);
  const width = list.reduce((t, st) => t + (stitch(st)?.consumes ?? Number.NaN), 0);
  if (shown.length !== n || Number.isNaN(width) || width === n) return undefined;
  const good: { items: Item[]; from: string; to: string }[] = [];
  list.forEach((st, i) => {
    const m = CROSS.exec(st);
    const under = Number(m?.[2]) + n - width;
    if (!m || !(under >= 1 && under <= 6)) return;
    const to = `${m[1] as string}/${under}${m[3] as string}`;
    const fresh = list.map((x, k) => (k === i ? to : x));
    if (fresh.map((x) => found(x) ?? '?').join('') !== shown) return;
    const row = fit(foldItems(merged(fresh.map((x) => ({ st: x })))), n);
    if (row) good.push({ items: row, from: st, to });
  });
  return good.length === 1 ? good[0] : undefined;
}

/** Repetition ecrite avec un point de trop : sans lui, elle tombe juste sur `live` mailles et en laisse `count`. */
export function withoutOne(rep: readonly Item[], live: number, count: number): { items: Item[]; left: string } | undefined {
  const width = used(rep);
  if (width === undefined || live % width === 0) return undefined;
  const good = rep.map((one, i) => ({ one, items: rep.filter((_, k) => k !== i) })).filter(({ items }) => {
    const n = used(items);
    return n !== undefined && n > 0 && live % n === 0 && madeBy(items) * live / n === count;
  });
  const [only] = good;
  return good.length === 1 && only && 'st' in only.one ? { items: only.items, left: `${only.one.st}${(only.one.n ?? 1) > 1 ? ` × ${only.one.n as number}` : ''}` } : undefined;
}
