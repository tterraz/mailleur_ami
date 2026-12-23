// Panneaux d'un rang : bandes unies et motifs (torsades, dentelle) separes par des marqueurs, tricotes cote a cote.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Side } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { made, merged } from './row_tools.ts';

/** Bande unie : `face`, ce qu'on tricote sur l'endroit ; `edge` : mailles de lisiere. */
export interface Plain {
  face: 'k' | 'p';
  n: number;
  edge?: true;
}

/** Motif : tous ses rangs, sans « jusqu'a » ; `at` : prochain rang a tricoter (depuis 0). */
export interface Motif {
  name: string;
  rows: readonly Item[][];
  at: number;
}

export type Part = Plain | Motif;
/** Bandes dans l'ordre d'un rang endroit ; une zone par intervalle entre deux marqueurs. */
export type Layout = Part[][];

const isPlain = (p: Part): p is Plain => 'face' in p;

/** Mailles consommees par des points ; undefined s'il y a un « jusqu'a ». */
export function used(items: readonly Item[]): number | undefined {
  let sum = 0;
  for (const it of items) {
    if (it.until !== undefined) return undefined;
    const each = isItemRepeat(it) ? used(it.rep) : stitch(it.st)?.consumes;
    if (each === undefined) return undefined;
    sum += each * ((isItemRepeat(it) ? it.times : it.n) ?? 1);
  }
  return sum;
}

/** Les memes points sur exactement `n` mailles, « jusqu'a » compris (la fin, ou le marqueur qui la montre). */
export function fit(items: readonly Item[], n: number): Item[] | undefined {
  const out: Item[] = [];
  let left = n;
  for (const it of items) {
    if (it.until === undefined) {
      const w = used([it]);
      if (w === undefined) return undefined;
      left -= w;
      out.push(it);
      continue;
    }
    if (it.before !== undefined && it.before !== 'marker') return undefined;
    const each = isItemRepeat(it) ? used(it.rep) : stitch(it.st)?.consumes;
    const times = each ? (left - it.until) / each : Number.NaN;
    if (!Number.isInteger(times) || times < 0) return undefined;
    if (times > 0) out.push(isItemRepeat(it) ? { rep: it.rep, times } : { st: it.st, n: times });
    left = it.until;
  }
  return left === 0 ? out : undefined;
}

/** Prochain rang : les bandes dans l'ordre du cote tricote, un marqueur (`mark`) entre deux zones. */
export function layoutRow(l: Layout, side: Side, mark: 'pm' | 'sm' = 'sm'): Item[] {
  const right = side === 'RS';
  const zones = (right ? l : [...l].reverse()).map((zone) => (right ? zone : [...zone].reverse()).flatMap((p): Item[] => {
    if (!isPlain(p)) return p.rows[p.at] as Item[];
    return p.n > 0 ? [{ st: right ? p.face : p.face === 'k' ? 'p' : 'k', n: p.n }] : [];
  }));
  return merged(zones.flatMap((z, i): Item[] => (i > 0 ? [{ st: mark }, ...z] : z)));
}

/** Les memes bandes, un rang plus loin. */
export function advanced(l: Layout): Layout {
  return l.map((z) => z.map((p) => (isPlain(p) ? p : { ...p, at: (p.at + 1) % p.rows.length })));
}

export function layoutWidth(l: Layout): number {
  return l.flat().reduce((s, p) => s + (isPlain(p) ? p.n : used(p.rows[p.at] as Item[]) ?? 0), 0);
}

/**
 * Rang endroit qui augmente ou diminue d'une maille de chaque cote, dans la bande unie qui suit la lisiere ; undefined si
 * un motif touche la lisiere. Rend le rang et les bandes d'apres.
 */
export function shapedRow(l: Layout, way: 'inc' | 'dec'): { items: Item[]; layout: Layout } | undefined {
  const parts = l.flat();
  const pick = (from: Part[]): Plain | undefined => {
    const p = from.find((x) => !isPlain(x) || !x.edge);
    return p && isPlain(p) ? p : undefined;
  };
  const [first, last] = [pick(parts), pick([...parts].reverse())];
  if (!first || !last || parts.some((p) => p === first && p === last)) return undefined;
  if (way === 'dec' && (first.n < 2 || last.n < 2)) return undefined;
  const d = way === 'inc' ? 1 : -1;
  const items: Item[] = l.flatMap((zone, i): Item[] => {
    const inner = zone.flatMap((p): Item[] => {
      if (!isPlain(p)) return p.rows[p.at] as Item[];
      if (p !== first && p !== last) return p.n > 0 ? [{ st: p.face, n: p.n }] : [];
      const start = p === first;
      const st = way === 'inc' ? (p.face === 'p' ? 'm1p' : start ? 'm1r' : 'm1l') : p.face === 'p' ? 'p2tog' : start ? 'ssk' : 'k2tog';
      const rest: Item[] = [{ st: p.face, n: way === 'inc' ? p.n : p.n - 2 }].filter((x) => x.n > 0);
      return start ? [{ st }, ...rest] : [...rest, { st }];
    });
    return i > 0 ? [{ st: 'sm' }, ...inner] : inner;
  });
  const next = l.map((z) => z.map((p) => (p === first || p === last ? { ...p, n: (p as Plain).n + d } : p)));
  return { items: merged(items), layout: advanced(next) };
}

/** Mailles d'un rang de motif apres tricot. */
export const madeBy = (items: readonly Item[]): number => made(items) ?? Number.NaN;
