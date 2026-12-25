// Intarsia (`Piece.intarsia`) : chaque plage de couleur a sa pelote, sans fil derriere les autres.

import type { Fabric, RowRecord } from './fabric.ts';

/** Mailles derriere lesquelles un fil passe encore ; au-dela, une autre pelote. */
export const PASSED = 3;

/** Pelotes d'un rang, dans l'ordre ou l'on y arrive ; `keys` : couleur de chaque maille, undefined si elle n'en a pas. */
export function strands<K>(keys: readonly (K | undefined)[]): K[] {
  const last = new Map<K, number>();
  return keys.flatMap((k, i) => {
    if (k === undefined) return [];
    const before = last.get(k);
    last.set(k, i);
    return before !== undefined && i - before - 1 <= PASSED ? [] : [k];
  });
}

/** Pelotes d'un rang tricote, par nom de fil ; `main` : nom de celui qui n'en a pas. */
export function rowStrands(f: Fabric, row: RowRecord, main: string): string[] {
  return strands(row.nodes.map((id) => {
    const n = f.nodes[id];
    if (!n || n.st === 'hold' || n.st === 'waste') return undefined;
    const loop = f.loops[n.outputs[0] ?? -1];
    if (loop?.kind === 'slip') return undefined;
    return (loop ? loop.yarn : n.yarn ?? f.loops[n.inputs[0] ?? -1]?.yarn) ?? main;
  }));
}

export interface Bobbins<K> {
  /** Pelotes a preparer, par couleur : le plus qu'un rang en demande. */
  each: Map<K, number>;
  /** Le plus dans un meme rang, et ce rang (depuis 0). */
  most: number;
  row: number;
}

export function bobbins<K>(rows: readonly (readonly K[])[]): Bobbins<K> {
  const each = new Map<K, number>();
  let [most, at] = [0, 0];
  rows.forEach((r, y) => {
    if (r.length > most) [most, at] = [r.length, y];
    const count = new Map<K, number>();
    for (const k of r) count.set(k, (count.get(k) ?? 0) + 1);
    for (const [k, n] of count) each.set(k, Math.max(each.get(k) ?? 0, n));
  });
  return { each, most, row: at };
}
