// Colorer beaucoup de mailles a la fois, chacune de son fil : pose d'un motif de jacquard. Les points ne changent pas.
// Les rangs touches sont detaches, puis reecrits court : motif repete sur le rang, et rangs repetes.

import { getAt, isItemRepeat, knitPiece, pathKey, setAt, stitch, within } from '../model/index.ts';
import type { Fabric, Item, Path, Pattern, Row, RowBlock, RowRecord, StitchItem } from '../model/index.ts';
import { detach } from './detach.ts';
import type { Unit } from './stitches.ts';

/** Plus long motif cherche, en mailles et en rangs. */
const LONGEST = 200;

const consumed = (units: readonly Unit[]): number => units.reduce((s, u) => s + (stitch(u.st)?.consumes ?? 0), 0);

/** Une maille qu'on tricote avec un fil a choisir : ni glissee, ni rabattue, ni mise en attente. */
export function isPaintable(st: string): boolean {
  const category = stitch(st)?.category;
  return category !== undefined && category !== 'slip' && category !== 'edge' && category !== 'marker';
}

/** Voisines identiques regroupees. */
function runs(units: readonly Unit[]): StitchItem[] {
  const out: StitchItem[] = [];
  for (const u of units) {
    const last = out[out.length - 1];
    if (last && last.st === u.st && last.yarn === u.yarn) last.n = (last.n ?? 1) + 1;
    else out.push({ ...u });
  }
  return out;
}

interface Repeated {
  from: number;
  period: number;
  times: number;
}

/**
 * Suite de `keys` la plus avantageuse a ecrire comme une repetition d'au moins `shortest` elements ; `cost(a, b)` :
 * longueur ecrite de a a b, b exclu.
 */
function bestRepeat(keys: readonly string[], shortest: number, cost: (a: number, b: number) => number): Repeated | undefined {
  let best: Repeated | undefined;
  let most = 0;
  for (let p = shortest; p <= Math.min(LONGEST, Math.floor(keys.length / 2)); p++) {
    for (let s = 0; s + 2 * p <= keys.length;) {
      let e = s + p;
      while (e < keys.length && keys[e] === keys[e - p]) e++;
      const times = Math.floor((e - s) / p);
      if (times >= 2) {
        const saved = cost(s, s + times * p) - cost(s, s + p) - 1;
        if (saved > most) [best, most] = [{ from: s, period: p, times }, saved];
      }
      s = Math.max(s + 1, e - p + 1);
    }
  }
  return best;
}

/**
 * Ecrit des mailles : le motif qui se repete, ou la plus longue suite de mailles pareilles, va « jusqu'a » la fin.
 * `open` : ces mailles finissent le rang.
 */
function written(units: readonly Unit[], open: boolean): Item[] {
  const keys = units.map((u) => `${u.st} ${u.yarn ?? ''}`);
  const changes = keys.map(() => 0); // changements de maille avant chaque place
  for (let i = 1; i < keys.length; i++) changes[i] = (changes[i - 1] as number) + (keys[i] === keys[i - 1] ? 0 : 1);
  const r = bestRepeat(keys, 2, (a, b) => 1 + (changes[b - 1] as number) - (changes[a] as number));
  if (r) {
    const [block, tail] = [units.slice(r.from, r.from + r.period), units.slice(r.from + r.period * r.times)];
    return [...runs(units.slice(0, r.from)), { rep: runs(block), ...(open && consumed(block) > 0 ? { until: consumed(tail) } : { times: r.times }) }, ...runs(tail)];
  }
  const list = runs(units);
  if (!open) return list;
  const long = list.reduce((a, b) => ((b.n ?? 1) > (a.n ?? 1) ? b : a), list[0] as StitchItem);
  const i = list.indexOf(long);
  if ((long.n ?? 1) < 2 || consumed([long]) === 0) return list;
  const { n: _, ...item } = long;
  return [...list.slice(0, i), { ...item, until: list.slice(i + 1).reduce((s, x) => s + (x.n ?? 1) * consumed([x]), 0) }, ...list.slice(i + 1)];
}

/** Points d'un rang deja detache, chaque maille de `yarns` avec son fil. */
function paintRow(row: Row, f: Fabric, r: RowRecord, yarns: ReadonlyMap<number, string | undefined>): Row {
  const at: Path = [...r.source.path, 'row'];
  const parts: (Unit[] | Item)[] = [];
  row.row.forEach((it, i) => {
    const mine = r.nodes.filter((id) => within(f.nodes[id]?.source.path ?? [], [...at, i]));
    if (isItemRepeat(it) || !(mine.some((id) => yarns.has(id)) || (it.until === undefined && isPaintable(it.st)))) {
      parts.push(it);
      return;
    }
    const units = mine.map((id): Unit => {
      const yarn = yarns.has(id) ? yarns.get(id) : it.yarn;
      return yarn === undefined || yarn === row.yarn ? { st: it.st } : { st: it.st, yarn };
    });
    const last = parts[parts.length - 1];
    if (Array.isArray(last)) last.push(...units);
    else parts.push(units);
  });
  return { ...row, row: parts.flatMap((x, i) => (Array.isArray(x) ? written(x, i === parts.length - 1 && row.turn !== true) : [x])) };
}

/** Rangs voisins ecrits une fois, a repeter. */
function folded(list: readonly RowBlock[]): RowBlock[] {
  const r = bestRepeat(list.map((b) => JSON.stringify(b)), 1, (a, b) => b - a);
  if (!r) return [...list];
  const end = r.from + r.period * r.times;
  return [...folded(list.slice(0, r.from)), { repeat: folded(list.slice(r.from, r.from + r.period)), times: r.times }, ...folded(list.slice(end))];
}

/** Tricote chaque maille de `yarns` avec son fil ; `undefined` : le fil du rang ou de la piece. */
export function paintStitches(p: Pattern, f: Fabric, yarns: ReadonlyMap<number, string | undefined>): Pattern {
  const nodes = new Set(yarns.keys());
  const touched = f.rows.filter((r) => r.nodes.some((id) => nodes.has(id)));
  if (touched.length === 0) return p;
  const text = (r: RowRecord): string => r.nodes.map((id) => (yarns.has(id) ? yarns.get(id) ?? '' : '-')).join(' ');
  const q = detach(p, f, nodes, new Map(touched.map((r) => [r.number, text(r)])));
  const g = knitPiece(q, f.rows[0]?.source.path[1] as number);
  let out = q;
  const done = new Set<string>();
  const lists = new Map<string, { path: Path; from: number; to: number }>();
  for (const { number } of touched) {
    const r = g.rows[number - 1] as RowRecord;
    const { path } = r.source;
    if (done.has(pathKey(path))) continue; // rangs semblables encore ecrits ensemble
    done.add(pathKey(path));
    out = setAt(out, path, paintRow(getAt(q, path) as Row, g, r, yarns));
    const [list, i] = [path.slice(0, -1), path[path.length - 1] as number];
    const l = lists.get(pathKey(list)) ?? { path: list, from: i, to: i };
    lists.set(pathKey(list), { ...l, from: Math.min(l.from, i), to: Math.max(l.to, i) });
  }
  // Les listes les plus profondes d'abord : replier une liste change les chemins de ce qu'elle contient
  for (const { path, from, to } of [...lists.values()].sort((a, b) => b.path.length - a.path.length)) {
    const blocks = getAt(out, path) as RowBlock[];
    out = setAt(out, path, [...blocks.slice(0, from), ...folded(blocks.slice(from, to + 1)), ...blocks.slice(to + 1)]);
  }
  return out;
}
