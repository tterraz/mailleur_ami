// Longueur de fil d'un ouvrage : estimation d'apres le nombre de mailles et l'echantillon.

import { MAIN_YARN } from '../edit/index.ts';
import type { Fabric } from '../model/index.ts';

/** Fil d'une maille (cm) pour une maille de 1 cm de large, et pour un rang de 1 cm de haut ; on prend la moyenne des deux. */
const BY_WIDTH = 4.1;
const BY_HEIGHT = 5.4;
/** Montage, coutures, bouts perdus. */
const SPARE = 1.1;

/** Points sans fil de l'ouvrage : mailles reprises d'une autre piece, laissees en attente, tricotees sur un fil de recuperation. */
const FREE: ReadonlySet<string> = new Set(['take', 'hold', 'waste']);

/** Mailles tricotees avec chaque fil. */
export function stitchesByYarn(fabrics: readonly Fabric[]): Map<string, number> {
  const out = new Map<string, number>();
  const add = (yarn = MAIN_YARN): void => void out.set(yarn, (out.get(yarn) ?? 0) + 1);
  for (const f of fabrics) {
    for (const n of f.nodes) {
      if (FREE.has(n.st)) continue;
      for (const id of n.outputs) if (f.loops[id]?.kind !== 'slip') add(f.loops[id]?.yarn);
      // une maille rabattue prend du fil sans laisser de boucle
      if (n.outputs.length === 0 && n.inputs.length > 0) add(n.yarn ?? f.loops[n.inputs[0] as number]?.yarn);
    }
  }
  return out;
}

/** Metres de chaque fil ; `gauge` : mailles et rangs pour 10 cm. */
export function yardage(fabrics: readonly Fabric[], gauge: { sts: number; rows: number }): Map<string, number> {
  const loop = ((BY_WIDTH * 10) / gauge.sts + (BY_HEIGHT * 10) / gauge.rows) / 2;
  return new Map([...stitchesByYarn(fabrics)].map(([yarn, n]) => [yarn, (n * loop * SPARE) / 100]));
}
