// Rangs construits par la lecture d'un patron publie : debut d'un rang, repetitions retrouvees dans une suite de rangs.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row, RowBlock } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';

/** Points qui tricotent les `n` premieres mailles d'un rang ; undefined si un point ou une repetition est a cheval. */
export function firstStitches(items: readonly Item[], n: number): Item[] | undefined {
  const out: Item[] = [];
  let left = n;
  for (const it of items) {
    if (left === 0) break;
    if (isItemRepeat(it)) {
      const times = it.times ?? n;
      for (let t = 0; t < times && left > 0; t++) {
        const used = Math.min(left, width(it.rep));
        const part = used > 0 ? firstStitches(it.rep, used) : undefined;
        if (!part) return undefined;
        out.push(...part);
        left -= used;
      }
      continue;
    }
    const w = stitch(it.st)?.consumes;
    if (w === undefined) return undefined;
    if (w === 0) {
      out.push({ ...it });
      continue;
    }
    const times = Math.min(it.until === undefined ? it.n ?? 1 : n, Math.ceil(left / w));
    if (times * w > left) return undefined;
    const { until: _, before: __, n: ___, ...point } = it;
    out.push(times === 1 ? point : { ...point, n: times });
    left -= times * w;
  }
  return left === 0 ? out : undefined;
}

/** Un meme point ecrit deux fois de suite : une seule fois, avec la somme. */
export function merged(items: readonly Item[]): Item[] {
  const out: Item[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && !isItemRepeat(last) && !isItemRepeat(it) && last.st === it.st && last.until === undefined && it.until === undefined
      && last.yarn === it.yarn) out[out.length - 1] = { ...last, n: (last.n ?? 1) + (it.n ?? 1) };
    else out.push(it);
  }
  return out;
}

/** Mailles tricotees par des points sans « jusqu'a ». */
function width(items: readonly Item[]): number {
  return items.reduce((s, it) => s + (isItemRepeat(it) ? (it.times ?? 1) * width(it.rep) : (stitch(it.st)?.consumes ?? 0) * (it.n ?? 1)), 0);
}

/** Memes points, une suite reprise au moins trois fois ecrite comme une repetition : « [1 m. env., 1 m. end.] 23 fois ». */
export function foldItems(items: readonly Item[]): Item[] {
  const keys = items.map((i) => JSON.stringify(i));
  const out: Item[] = [];
  for (let i = 0; i < items.length;) {
    let best = { period: 1, times: 1 };
    for (let p = 2; p <= (items.length - i) / 3; p++) {
      let same = 0;
      while (i + p + same < items.length && keys[i + p + same] === keys[i + same]) same++;
      const times = 1 + Math.floor(same / p);
      if (times >= 3 && (times - 1) * p > (best.times - 1) * best.period) best = { period: p, times };
    }
    const { period, times } = best;
    out.push(...(times === 1 ? items.slice(i, i + 1) : [{ rep: items.slice(i, i + period), times }]));
    i += period * times;
  }
  return out;
}

/** Meme suite de rangs, ecrite avec des repetitions (la plus grande economie d'abord). */
export function foldRows(rows: readonly Row[]): RowBlock[] {
  const keys = rows.map((r) => JSON.stringify(r));
  const fold = (from: number, to: number): RowBlock[] => {
    const out: RowBlock[] = [];
    let i = from;
    while (i < to) {
      let best = { period: 1, times: 1, saved: 0 };
      for (let p = 1; p <= (to - i) / 2; p++) {
        let same = 0;
        while (i + p + same < to && keys[i + p + same] === keys[i + same]) same++;
        const times = 1 + Math.floor(same / p);
        if ((times - 1) * p > best.saved) best = { period: p, times, saved: (times - 1) * p };
      }
      if (best.times === 1) out.push(rows[i] as Row);
      else out.push({ repeat: fold(i, i + best.period), times: best.times });
      i += best.period * best.times;
    }
    return out;
  };
  return fold(0, rows.length);
}

/** Rangs d'un bloc, repetitions depliees. */
export function unfoldRows(blocks: readonly RowBlock[]): Row[] {
  return blocks.flatMap((b) => ('repeat' in b ? Array.from({ length: b.times }, () => unfoldRows(b.repeat)).flat() : [b]));
}

/** Mailles produites par des points ; undefined si l'un va « jusqu'a ». */
export function made(items: readonly Item[]): number | undefined {
  let sum = 0;
  for (const it of items) {
    if (it.until !== undefined) return undefined;
    const each = isItemRepeat(it) ? made(it.rep) : stitch(it.st)?.outputs.length;
    if (each === undefined) return undefined;
    sum += each * ((isItemRepeat(it) ? it.times : it.n) ?? 1);
  }
  return sum;
}

/**
 * Rang qui tricote chaque maille comme elle se presente apres `items` : a l'endroit celles qui montrent l'endroit. A
 * plat (`turned`), on lit le rang d'avant a l'envers et de l'autre cote. Un jete compte pour une maille endroit. Undefined si un point ne le permet pas.
 */
export function asTheyAppear(items: readonly Item[], turned: boolean): Item[] | undefined {
  const out = appearing(items, turned);
  const only = out?.[0];
  if (out?.length === 1 && only && !isItemRepeat(only) && only.until === undefined) return [{ st: only.st, until: 0 }];
  return out;
}

function appearing(items: readonly Item[], turned: boolean): Item[] | undefined {
  const out: Item[] = [];
  for (let i = 0; i < items.length; i++) {
    const at = turned ? items.length - 1 - i : i;
    const it = items[at] as Item;
    let inner: Item[] | undefined;
    if (isItemRepeat(it)) inner = appearing(it.rep, turned);
    else {
      const d = stitch(it.st);
      if (!d) return undefined;
      if (d.category === 'marker') {
        if (it.st !== 'rm') out.push({ st: 'sm' });
        continue;
      }
      const faces = d.outputs.map((o) => (o.kind === 'knit' || o.kind === 'yarnover' ? 'k' : o.kind === 'purl' ? 'p' : undefined));
      if (faces.includes(undefined)) return undefined;
      inner = merged((turned ? faces.reverse().map((f) => (f === 'k' ? 'p' : 'k')) : faces).map((st) => ({ st: st as string })));
    }
    if (!inner) return undefined;
    if (inner.length === 0) continue;
    let reach: { times: number } | { until: number };
    if (it.until === undefined) reach = { times: (isItemRepeat(it) ? it.times : it.n) ?? 1 };
    else {
      // Les mailles qui le suivent dans le nouveau rang
      const rest = made(turned ? items.slice(0, at) : items.slice(at + 1));
      if (it.before !== undefined || rest === undefined) return undefined;
      reach = { until: rest };
    }
    const only = inner[0] as Item;
    if (inner.length > 1 || isItemRepeat(only)) out.push('times' in reach && reach.times === 1 ? { rep: inner, times: 1 } : { rep: inner, ...reach });
    else if ('until' in reach) out.push({ st: only.st, until: reach.until });
    else out.push({ st: only.st, n: (only.n ?? 1) * reach.times });
  }
  return merged(out.flatMap((i) => (isItemRepeat(i) && i.times === 1 ? i.rep : [i])).map((i) => (!isItemRepeat(i) && i.n === 1 ? { st: i.st } : i)));
}

/** Mailles de l'aiguille consommees ; NaN avec un « jusqu'a ». */
export function uses(items: readonly Item[]): number {
  return items.reduce((sum, i) => sum + (i.until !== undefined ? Number.NaN
    : 'rep' in i ? uses(i.rep) * (i.times ?? 1) : (stitch(i.st)?.consumes ?? Number.NaN) * (i.n ?? 1)), 0);
}

/** Mailles du bord tricotees par des rangs. */
export function joins(rows: readonly Row[]): number {
  const count = (items: readonly Item[]): number => items.reduce((sum, i): number =>
    sum + ('rep' in i ? count(i.rep) * (i.times ?? 1) : (stitch(i.st)?.beside ?? 0) * (i.n ?? 1)), 0);
  return rows.reduce((sum, r) => sum + count(r.row), 0);
}

/** La diminution qui finit un rang prend une maille du bord ; faux si le rang ne finit pas par une diminution. */
export function joinLast(items: Item[]): boolean {
  const last = items[items.length - 1];
  if (!last || 'rep' in last || last.until !== undefined || (last.st !== 'ssk' && last.st !== 'k2tog')) return false;
  const { n = 1, ...one } = last;
  items.splice(-1, 1, ...(n > 1 ? [n > 2 ? { ...one, n: n - 1 } : one] : []), { ...one, st: `j${last.st}` });
  return true;
}
