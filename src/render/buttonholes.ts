// Boutonnieres d'un haut ouvert devant : ou les deux devants tiennent l'un a l'autre (`buttoned`, `dress.ts`).

import { getAt } from '../model/index.ts';
import type { Fabric, Piece, Row } from '../model/index.ts';

/** « Boutonniere a former apres coup » : la lecture d'un patron le note sur le rang (`prose_trims.ts`). */
const NOTED = /boutonni[èe]re|buttonhole/i;
/** Hauteur de la plus grande boutonniere, en largeurs de maille : des jetes plus etendus sont un point ajoure. */
const TALL = 8;
/** Deux jetes a cette distance au plus font la meme boutonniere, tricotee sur plusieurs rangs. */
const SAME = 3;

/**
 * Mailles qui font une boutonniere, dans une piece ; plusieurs : la plus proche du milieu du devant compte. Dans une bande (`band`), un jete ou des
 * mailles remontees au milieu d'un rang ; ailleurs ce serait un point ajoure ou une poche, il faut que le rang le dise.
 */
export function holesIn(piece: Piece, f: Fabric, band: boolean): number[][] {
  return f.rows.flatMap((r) => {
    const { note } = (getAt(piece, r.source.path.slice(2)) ?? {}) as Partial<Row>;
    if (note !== undefined && NOTED.test(note)) return [[...r.nodes]];
    if (!band) return [];
    const inside = (k: number): boolean => k > 0 && k < r.nodes.length - 1;
    return r.nodes.flatMap((id, k) => {
      const { st } = f.nodes[id]!;
      return st === 'yo' || st === 'co' && inside(k) ? [[id]] : [];
    });
  });
}

/** Une hauteur par boutonniere, de bas en haut, d'apres celles de ses mailles. */
export function heightsOf(stitches: readonly number[]): number[] {
  const groups: number[][] = [];
  for (const y of [...stitches].sort((a, b) => a - b)) {
    const last = groups[groups.length - 1];
    if (last && y - last[last.length - 1]! <= SAME) last.push(y);
    else groups.push([y]);
  }
  return groups.filter((g) => g[g.length - 1]! - g[0]! <= TALL).map((g) => (g[0]! + g[g.length - 1]!) / 2);
}
