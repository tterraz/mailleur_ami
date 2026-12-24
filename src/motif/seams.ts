// Coutures le long des rangs : a quel rang d'une autre piece fait face celui d'une manche, et de combien de colonnes le
// motif y saute.

import type { Chart } from '../chart/index.ts';
import { isPaintable } from '../edit/index.ts';
import type { Fabric, Join, SourceEdge } from '../model/index.ts';
import type { Origin } from './place.ts';

/** Couture d'un bord d'une piece : le rang `here` y rencontre le rang `there` de `other`, qui peut etre la piece elle-meme. */
export interface Seam {
  other: number;
  here: number;
  there: number;
  own: SourceEdge;
  facing: SourceEdge;
}

/** Couture de deux lisieres : les rangs des deux pieces s'y suivent. */
export const isLevel = ({ own, facing }: Seam): boolean => [own, facing].every(({ take }) => take === 'left-edge' || take === 'right-edge');

/** Coutures de la piece `i` le long de ses rangs. */
export function seamsOf(i: number, fabrics: readonly Fabric[], joins: readonly Join[]): Seam[] {
  const find = (name: string): number => fabrics.findIndex((f) => f.piece === name);
  return joins.filter((j) => j.join === 'sew').flatMap(({ a, b }) => [[a, b], [b, a]] as const).flatMap(([own, facing]) => {
    const other = find(facing.of);
    return find(own.of) === i && other >= 0 && own.rows && facing.rows ? [{ other, here: own.rows[0], there: facing.rows[0], own, facing }] : [];
  });
}

/** Rangs qui rabattent le dessous de bras, un de chaque cote. */
const UNDERARM = 2;
/** Rangs suivants, ou une manche et le corps se suivent encore a peu pres rang pour rang. */
const LEVEL = 8;
/** Mailles du bord ou les diminutions derangent les colonnes du diagramme. */
const SHAPED = 3;

/** Colonne du bord d'un rang, comptee depuis les mailles que les diminutions laissent en place. */
function edgeColumn(chart: Chart, row: number, edge: SourceEdge['take']): number | undefined {
  const xs = chart.rows.find((r) => r.number === row)?.cells.flatMap((c, x) => (c.kind === 'stitch' && isPaintable(c.symbol) ? [x] : [])) ?? [];
  const x = edge === 'left-edge' ? xs[SHAPED] : xs[xs.length - 1 - SHAPED];
  return x === undefined ? undefined : edge === 'left-edge' ? x - SHAPED : x + SHAPED;
}

/**
 * Colonnes dont un motif de `width` mailles saute entre la piece `i` et ses voisines, sommees sur les premiers rangs de sa
 * couture la plus basse de chaque cote ; `dx` : decalage essaye sur `i`. Une maille de chaque bord part dans la couture.
 */
export function jumpAcross(i: number, dx: number, seams: readonly Seam[], charts: readonly Chart[], origins: ReadonlyMap<number, Origin>, width: number): number {
  const sum = (list: readonly number[]): number => list.reduce((s, x) => s + x, 0);
  return sum((['left-edge', 'right-edge'] as const).map((edge) => {
    // Le bord droit se suit en montant, le gauche en descendant
    const up = edge === 'left-edge' ? -1 : 1;
    const [low] = seams.filter((s) => s.other !== i && s.own.take === edge && s.facing.take !== edge)
      .sort((a, b) => a.here - b.here || up * ((a.own.after ?? 0) - (b.own.after ?? 0)));
    const [mine, chart, theirs] = [origins.get(i), charts[i], low && origins.get(low.other)];
    if (!low || !mine || !chart || !theirs) return 0;
    return sum(Array.from({ length: LEVEL }, (_, k) => {
      const [a, b] = [edgeColumn(chart, low.here + UNDERARM + k, edge), edgeColumn(charts[low.other] as Chart, low.there + UNDERARM + k, low.facing.take)];
      if (a === undefined || b === undefined) return 0;
      const off = Math.abs(a - mine.x - dx - (b - theirs.x) - up) % width;
      return Math.min(off, width - off);
    }));
  }));
}
