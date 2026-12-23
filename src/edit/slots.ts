// Places dans le patron : une maille tricotee designe la n-ieme maille d'un point du patron (« la 2e de 3 m. end. »).
// Modifier cette place modifie la maille dans toutes les repetitions du patron ; `related` donne ces mailles.

import { getAt, pathKey } from '../model/index.ts';
import type { Fabric, Path, Pattern, StitchItem } from '../model/index.ts';

/** Rang d'une maille dans son passage sur un point du patron, et nombre de mailles de ce passage. */
export interface Place {
  index: number;
  count: number;
}

const CACHE = new WeakMap<Fabric, Place[]>();

/** Place de chaque noeud, par identifiant. */
export function places(f: Fabric): Place[] {
  const known = CACHE.get(f);
  if (known) return known;
  const out: Place[] = [];
  let path: Path | undefined;
  let count = 0;
  const close = (): void => {
    for (let i = 0; i < count; i++) out.push({ index: i, count });
  };
  for (const n of f.nodes) {
    if (n.source.path !== path) {
      close();
      path = n.source.path;
      count = 0;
    }
    count++;
  }
  close();
  CACHE.set(f, out);
  return out;
}

/**
 * Mailles visees dans un point du patron. Un point « jusqu'a » n'a pas de longueur fixe : ses mailles se comptent
 * depuis le bord le plus proche de la selection, ou elles sont toutes visees si un passage est choisi en entier.
 */
export interface Slots {
  path: Path;
  from: 'start' | 'end';
  offsets: ReadonlySet<number>;
  all: boolean;
}

/** Places designees par des mailles, par point du patron (cle du chemin). */
export function slotsOf(p: Pattern, f: Fabric, nodes: ReadonlySet<number>): Map<string, Slots> {
  const place = places(f);
  const groups = new Map<string, { path: Path; at: Place[]; passes: Map<Path, number> }>();
  for (const id of nodes) {
    const n = f.nodes[id];
    if (!n || n.row === 0) continue;
    const key = pathKey(n.source.path);
    const g = groups.get(key) ?? { path: n.source.path, at: [], passes: new Map<Path, number>() };
    groups.set(key, g);
    g.at.push(place[id] as Place);
    g.passes.set(n.source.path, (g.passes.get(n.source.path) ?? 0) + 1);
  }
  const out = new Map<string, Slots>();
  for (const [key, { path, at, passes }] of groups) {
    const open = (getAt(p, path) as StitchItem | undefined)?.until !== undefined;
    const start = Math.min(...at.map((x) => x.index));
    const end = Math.min(...at.map((x) => x.count - 1 - x.index));
    const from = open && end < start ? 'end' : 'start';
    const count = at[0]?.count;
    out.set(key, { path, from, offsets: new Set(at.map((x) => (from === 'start' ? x.index : x.count - 1 - x.index))),
      all: open && [...passes.values()].some((n) => n === count) });
  }
  return out;
}

export function inSlots(slots: ReadonlyMap<string, Slots>, f: Fabric, id: number): boolean {
  const n = f.nodes[id];
  const s = n && slots.get(pathKey(n.source.path));
  if (!s) return false;
  const { index, count } = places(f)[id] as Place;
  return s.all || s.offsets.has(s.from === 'start' ? index : count - 1 - index);
}

/** Mailles que toucherait une modification de `nodes` : elles-memes et leurs repetitions. */
export function related(p: Pattern, f: Fabric, nodes: ReadonlySet<number>): Set<number> {
  const slots = slotsOf(p, f, nodes);
  return new Set(f.nodes.filter((n) => inSlots(slots, f, n.id)).map((n) => n.id));
}

/** Boucles consommees par des mailles. */
export function consumedBy(f: Fabric, nodes: Iterable<number>): number {
  let s = 0;
  for (const id of nodes) s += f.nodes[id]?.inputs.length ?? 0;
  return s;
}
