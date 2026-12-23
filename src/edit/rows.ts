// Modification de rangs entiers : supprimer, repeter. Une selection couvre des rangs entiers quand elle a toutes leurs
// mailles ; dans une repetition de rangs, choisir un passage entier change le nombre de fois, choisir une partie
// change la partie dans tous les passages.

import { getAt, isRepeat, setAt, within } from '../model/index.ts';
import type { Fabric, Path, Pattern, RowBlock, RowRecord } from '../model/index.ts';
import { EditRefused } from './refused.ts';

/** Numeros des rangs choisis si la selection n'est faite que de rangs entiers. */
export function wholeRows(f: Fabric, nodes: ReadonlySet<number>): Set<number> | undefined {
  const rows = f.rows.filter((r) => r.nodes.some((n) => nodes.has(n)));
  if (rows.length === 0 || !rows.every((r) => r.nodes.every((n) => nodes.has(n)))) return undefined;
  if (rows.reduce((s, r) => s + r.nodes.length, 0) !== nodes.size) return undefined;
  return new Set(rows.map((r) => r.number));
}

/** Passages d'une repetition de rangs : tous ses rangs choisis (`full`), une partie seulement (`partial`). */
function passes(block: Path, records: readonly RowRecord[], picked: ReadonlySet<number>): { full: number; partial: number } {
  const level = block.filter((k) => k === 'repeat').length;
  const seen = new Map<string, { all: boolean; some: boolean }>();
  for (const r of records) {
    const key = r.source.iter.slice(0, level + 1).join('/');
    const s = seen.get(key) ?? { all: true, some: false };
    const on = picked.has(r.number);
    seen.set(key, { all: s.all && on, some: s.some || on });
  }
  const list = [...seen.values()];
  const outer = new Set(records.map((r) => r.source.iter.slice(0, level).join('/'))).size;
  const full = list.filter((s) => s.all).length;
  return { full: Math.ceil(full / Math.max(1, outer)), partial: list.filter((s) => s.some && !s.all).length };
}

/** Rangs tricotes d'un bloc, tous passages compris. */
function recordsIn(records: readonly RowRecord[], path: Path): RowRecord[] {
  return records.filter((r) => within(r.source.path, path));
}

function simplify(b: RowBlock): RowBlock[] {
  if (!isRepeat(b)) return [b];
  return b.times < 1 || b.repeat.length === 0 ? [] : b.times === 1 ? b.repeat : [b];
}

function remove(blocks: readonly RowBlock[], path: Path, records: readonly RowRecord[], picked: ReadonlySet<number>): RowBlock[] {
  return blocks.flatMap((b, i) => {
    const at = [...path, i];
    const mine = recordsIn(records, at);
    if (!mine.some((r) => picked.has(r.number))) return [b];
    if (!isRepeat(b)) return [];
    const { full, partial } = passes(at, mine, picked);
    if (partial === 0) return simplify({ ...b, times: b.times - full });
    return simplify({ ...b, repeat: remove(b.repeat, [...at, 'repeat'], mine, picked) });
  });
}

function repeat(blocks: readonly RowBlock[], path: Path, records: readonly RowRecord[], picked: ReadonlySet<number>,
  times: number): RowBlock[] {
  const state = blocks.map((b, i) => {
    const at = [...path, i];
    const mine = recordsIn(records, at);
    const n = mine.filter((r) => picked.has(r.number)).length;
    return { b, at, mine, some: n > 0, all: n > 0 && n === mine.length };
  });
  const touched = state.filter((s) => s.some);
  const first = state.findIndex((s) => s.some);
  const one = touched[0];
  if (!one) throw new EditRefused('Choisir d\'abord des rangs entiers.');
  if (touched.length === 1 && isRepeat(one.b)) {
    const { full, partial } = passes(one.at, one.mine, picked);
    const b = partial === 0 ? { ...one.b, times: one.b.times + full * (times - 1) }
      : { ...one.b, repeat: repeat(one.b.repeat, [...one.at, 'repeat'], one.mine, picked, times) };
    return blocks.map((x, i) => (i === first ? b : x));
  }
  if (!touched.every((s) => s.all) || !state.slice(first, first + touched.length).every((s) => s.some)) {
    throw new EditRefused('Ces rangs ne se suivent pas dans le patron écrit : choisir des rangs voisins, répétitions entières.');
  }
  return [...blocks.slice(0, first), { repeat: touched.map((s) => s.b), times }, ...blocks.slice(first + touched.length)];
}

function rowsPath(f: Fabric): Path {
  const path = f.rows[0]?.source.path;
  if (!path) throw new EditRefused('Aucun rang.');
  return path.slice(0, 3);
}

export function removeRows(p: Pattern, f: Fabric, picked: ReadonlySet<number>): Pattern {
  const path = rowsPath(f);
  const rows = remove(getAt(p, path) as RowBlock[], path, f.rows, picked);
  if (rows.length === 0) throw new EditRefused('Il ne resterait aucun rang.');
  return setAt(p, path, rows);
}

/** Tricote `times` fois de suite les rangs choisis au lieu d'une. */
export function repeatRows(p: Pattern, f: Fabric, picked: ReadonlySet<number>, times: number): Pattern {
  if (!Number.isInteger(times) || times < 2) throw new EditRefused('Nombre de fois : 2 au moins.');
  const path = rowsPath(f);
  return setAt(p, path, repeat(getAt(p, path) as RowBlock[], path, f.rows, picked, times));
}
