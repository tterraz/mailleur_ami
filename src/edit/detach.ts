// Detacher une repetition : le passage choisi est ecrit a part (« *A* 3 fois » → A, « *A* 2 fois »), sans changer le
// tricot. Les noeuds gardent donc leurs numeros, et la selection reste valable.

import { getAt, knitPiece, pathKey, setAt, within } from '../model/index.ts';
import type { Fabric, Item, ItemRepeat, Path, Pattern, RowBlock, RowRepeat, StitchNode } from '../model/index.ts';
import { consumedBy, inSlots, slotsOf } from './slots.ts';

/** Au-dela, le patron serait ecrit rang par rang et maille par maille. */
const MAX_STEPS = 500;

/** Position dans le chemin de la n-ieme repetition englobante (cle « repeat » ou « rep »). */
function levelAt(path: Path, level: number): number {
  let n = -1;
  return path.findIndex((k) => (k === 'repeat' || k === 'rep') && ++n === level);
}

function splice(p: Pattern, block: Path, parts: readonly unknown[]): Pattern {
  const list = block.slice(0, -1);
  const i = block[block.length - 1] as number;
  const old = getAt(p, list) as unknown[];
  return setAt(p, list, [...old.slice(0, i), ...parts, ...old.slice(i + 1)]);
}

function times<T>(n: number, one: readonly T[], repeated: (n: number) => T): T[] {
  return n <= 0 ? [] : n === 1 ? [...one] : [repeated(n)];
}

/** Ecrit a part le passage ou se trouve `n`, au niveau de repetition donne. */
function split(p: Pattern, f: Fabric, n: StitchNode, level: number): Pattern {
  const k = levelAt(n.source.path, level);
  const block = n.source.path.slice(0, k);
  const i = n.source.iter[level] as number;
  if (n.source.path[k] === 'repeat') {
    const b = getAt(p, block) as RowRepeat;
    const some = (t: number): RowBlock[] => times<RowBlock>(t, b.repeat, (t) => ({ ...b, times: t }));
    return splice(p, block, [...some(i), ...b.repeat, ...some(b.times - 1 - i)]);
  }
  const b = getAt(p, block) as ItemRepeat;
  // Passages de cette repetition dans ce rang, sous les memes repetitions englobantes
  const outer = n.source.iter.slice(0, level).join('/');
  const mine = f.nodes.filter((x) => x.row === n.row && within(x.source.path, block)
    && x.source.iter.slice(0, level).join('/') === outer);
  const count = 1 + Math.max(...mine.map((x) => x.source.iter[level] as number));
  const some = (t: number): Item[] => times<Item>(t, b.rep, (t) => ({ rep: b.rep, times: t }));
  if (b.until === undefined) return splice(p, block, [...some(i), ...b.rep, ...some(count - 1 - i)]);
  const rest = count - 1 - i;
  const width = consumedBy(f, mine.filter((x) => x.source.iter[level] === i).map((x) => x.id));
  // Le bord le plus proche garde un nombre de fois fixe, l'autre reste « jusqu'a ».
  return splice(p, block, rest < i ? [{ ...b, until: b.until + width * (rest + 1) }, ...b.rep, ...some(rest)]
    : [...some(i), ...b.rep, ...(rest > 0 ? [b] : [])]);
}

/**
 * Detache les mailles choisies de leurs repetitions : une modification ne touche plus qu'elles. `only` : repetitions
 * de rangs seulement.
 */
export function detach(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, only?: 'rows'): Pattern {
  const index = [...nodes].map((id) => f.nodes[id]).find((n) => n)?.source.path[1] as number | undefined;
  if (index === undefined) return p;
  let out = p;
  let g = f;
  for (let step = 0; step < MAX_STEPS; step++) {
    const found = shared(out, g, nodes, only);
    if (!found) return out;
    out = split(out, g, found.node, found.level);
    g = knitPiece(out, index);
  }
  return out;
}

/**
 * Maille choisie qui partage sa place avec une maille non choisie, et le niveau de repetition qui les separe ; le plus
 * exterieur d'abord : des rangs repetes peuvent avoir des longueurs differentes, donc des motifs en nombre different.
 */
function shared(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, only: 'rows' | undefined): { node: StitchNode; level: number } | undefined {
  const slots = slotsOf(p, f, nodes);
  const picked = new Map<string, StitchNode[]>();
  for (const id of nodes) {
    const n = f.nodes[id];
    if (!n || n.row === 0) continue;
    const key = pathKey(n.source.path);
    const list = picked.get(key);
    if (list) list.push(n);
    else picked.set(key, [n]);
  }
  let best: { node: StitchNode; level: number } | undefined;
  for (const other of f.nodes) {
    if (nodes.has(other.id) || !inSlots(slots, f, other.id)) continue;
    for (const node of picked.get(pathKey(other.source.path)) ?? []) {
      const level = node.source.iter.findIndex((t, i) => t !== other.source.iter[i]);
      if (level < 0 || (best && level >= best.level)) continue;
      if (only === 'rows' && node.source.path[levelAt(node.source.path, level)] !== 'repeat') continue;
      best = { node, level };
      if (level === 0) return best;
    }
  }
  return best;
}
