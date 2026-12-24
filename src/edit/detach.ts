// Detacher des repetitions : les passages choisis sont ecrits a part (« *A* 3 fois » → A, « *A* 2 fois »), sans changer
// le tricot. Les noeuds gardent donc leurs numeros, et la selection reste valable. Tout se lit dans le tricot deja
// calcule. Une repetition dont tous les passages ont les memes mailles choisies reste telle quelle.

import { getAt, isItemRepeat, isRepeat, pathKey, setAt, within } from '../model/index.ts';
import type { Fabric, Item, ItemRepeat, Path, Pattern, RowBlock, RowRecord, StitchNode } from '../model/index.ts';
import { consumedBy } from './slots.ts';

/** Passages voisins semblables d'une repetition ; `sign` vide : aucune maille choisie. */
interface Run<T> {
  sign: string;
  /** Contenu du premier passage. */
  first: T[];
  times: number;
  /** Contenu de tous les passages. */
  all: T[];
}

function runsOf<T>(passes: readonly T[][], sign: (pass: T[]) => string): Run<T>[] {
  const out: Run<T>[] = [];
  for (const pass of passes) {
    const s = sign(pass);
    const last = out[out.length - 1];
    if (last?.sign === s) {
      last.times++;
      last.all.push(...pass);
    } else out.push({ sign: s, first: pass, times: 1, all: [...pass] });
  }
  return out;
}

/** Le meme contenu, `times` fois de suite. */
const copies = <T>(list: readonly T[], times: number): T[] => Array.from({ length: times }, () => list).flat();

/** Range par passage, au niveau de repetition `level`. */
function passesOf<T>(list: readonly T[], iter: (x: T) => readonly number[], level: number): T[][] {
  const out: T[][] = [];
  for (const x of list) (out[iter(x)[level] as number] ??= []).push(x);
  return Array.from(out, (pass) => pass ?? []);
}

/** Nombre de repetitions, de rangs ou de points, autour d'un element. */
const levelOf = (path: Path): number => path.filter((k) => k === 'repeat' || k === 'rep').length;

class Detacher {
  private readonly f: Fabric;
  private readonly picked: ReadonlySet<number>;
  private readonly texts: ReadonlyMap<number, string> | undefined;

  constructor(f: Fabric, picked: ReadonlySet<number>, texts: ReadonlyMap<number, string> | undefined) {
    this.f = f;
    this.picked = picked;
    this.texts = texts;
  }

  /** `records` : rangs tricotes par cette liste, dans un seul passage de ce qui l'entoure. */
  blocks(list: readonly RowBlock[], path: Path, records: readonly RowRecord[]): RowBlock[] {
    return list.flatMap((b, i): RowBlock[] => {
      const at = [...path, i];
      const mine = records.filter((r) => within(r.source.path, at));
      const first = mine.find((r) => this.touches(r));
      if (!first) return [b];
      if (!isRepeat(b)) return [{ ...b, row: this.items(b.row, [...at, 'row'], this.nodes(first)) }];
      const runs = runsOf(passesOf(mine, (r) => r.source.iter, levelOf(at)), (pass) => pass.map((r) => this.sign(r)).join(''));
      const missing = b.times - runs.reduce((s, r) => s + r.times, 0); // la piece s'arrete avant sur une erreur
      if (missing > 0) runs.push({ sign: '', first: [], times: missing, all: [] });
      const inside = (r: Run<RowRecord>): RowBlock[] => this.blocks(b.repeat, [...at, 'repeat'], r.first);
      if (runs.length === 1) return runs.map((r) => ({ ...b, repeat: inside(r) }));
      return runs.flatMap((r) => (r.sign !== '' ? copies(inside(r), r.times) : r.times === 1 ? b.repeat : [{ ...b, times: r.times }]));
    });
  }

  /** `nodes` : mailles tricotees par cette liste, dans un seul passage de ce qui l'entoure. */
  private items(list: readonly Item[], path: Path, nodes: readonly StitchNode[]): Item[] {
    return list.flatMap((it, i): Item[] => {
      const at = [...path, i];
      if (!isItemRepeat(it)) return [it];
      const mine = nodes.filter((n) => within(n.source.path, at));
      if (!mine.some((n) => this.picked.has(n.id))) return [it];
      return this.passages(it, at, mine);
    });
  }

  private passages(it: ItemRepeat, at: Path, mine: readonly StitchNode[]): Item[] {
    const runs = runsOf(passesOf(mine, (n) => n.source.iter, levelOf(at)),
      (pass) => pass.flatMap((n, i) => (this.picked.has(n.id) ? [i] : [])).join(' '));
    const missing = (it.times ?? 0) - runs.reduce((s, r) => s + r.times, 0);
    if (missing > 0) runs.push({ sign: '', first: [], times: missing, all: [] });
    const inside = (r: Run<StitchNode>): Item[] => this.items(it.rep, [...at, 'rep'], r.first);
    if (runs.length === 1 && !this.texts) return runs.map((r) => ({ ...it, rep: inside(r) }));
    // La plus longue suite de passages intacts reste « jusqu'a » ; les autres ont un nombre de fois fixe.
    let open: Run<StitchNode> | undefined;
    if (it.until !== undefined) for (const r of runs) if (r.sign === '' && r.times >= (open?.times ?? 0)) open = r;
    return runs.flatMap((r, i): Item[] => {
      if (r.sign !== '') return copies(inside(r), r.times);
      if (r !== open) return r.times === 1 ? it.rep : [{ rep: it.rep, times: r.times }];
      const after = runs.slice(i + 1).reduce((s, x) => s + consumedBy(this.f, x.all.map((n) => n.id)), 0);
      return [{ ...it, until: (it.until as number) + after }];
    });
  }

  private nodes(r: RowRecord): StitchNode[] {
    return r.nodes.map((id) => this.f.nodes[id] as StitchNode);
  }

  private touches(r: RowRecord): boolean {
    return r.nodes.some((id) => this.picked.has(id));
  }

  /** Deux rangs de meme signature sont ecrits pareil : memes points aux memes places, memes mailles choisies. */
  private sign(r: RowRecord): string {
    if (!this.touches(r)) return '';
    const level = r.source.iter.length;
    const made = this.nodes(r).map((n) => `${pathKey(n.source.path)}:${n.source.iter.slice(level).join('.')}${this.picked.has(n.id) ? '*' : ''}`);
    return `${made.join(' ')} ${this.texts?.get(r.number) ?? ''}\n`;
  }
}

/**
 * Detache les mailles choisies de leurs repetitions : une modification ne touche plus qu'elles. `texts` : contenu qui va
 * les remplacer, par numero de rang ; des rangs repetes qui en recoivent de differents sont alors separes, et les motifs
 * repetes sur le rang ouverts.
 */
export function detach(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, texts?: ReadonlyMap<number, string>): Pattern {
  const first = f.rows.find((r) => r.nodes.some((id) => nodes.has(id)));
  if (!first) return p;
  const path = first.source.path.slice(0, first.source.path.indexOf('rows') + 1);
  return setAt(p, path, new Detacher(f, nodes, texts).blocks(getAt(p, path) as RowBlock[], path, f.rows));
}
