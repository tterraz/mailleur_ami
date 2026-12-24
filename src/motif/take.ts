// Motif repris d'un tricot : les couleurs des mailles choisies sur le diagramme, reduites a une seule repetition.

import type { Chart } from '../chart/index.ts';
import { EditRefused } from '../edit/index.ts';
import { MAX_COLORS, MAX_SIDE } from './motif.ts';
import type { Motif } from './motif.ts';

export interface Taken {
  motif: Motif;
  /** Mailles de large choisies ; plus que le motif s'il s'y repete. */
  width: number;
  /** Premier et dernier rang, tels que numerotes. */
  rows: [number, number];
}

/** Plus petite largeur dont la repetition redonne le dessin entier ; la largeur elle-meme s'il ne se repete pas. */
function period(rows: readonly (readonly string[])[], width: number): number {
  for (let w = 1; 2 * w <= width; w++) if (rows.every((r) => r.every((c, x) => x + w >= width || c === r[x + w]))) return w;
  return width;
}

/**
 * Couleurs des mailles `nodes` ; les autres du rectangle prennent le fond. `main` : teinte du fil de la piece, fond du motif
 * si elle y est ; `color` : teinte d'un fil. Les colonnes ou rien n'est choisi, vides d'un empiecement, ne comptent pas.
 */
export function takeMotif(chart: Chart, nodes: ReadonlySet<number>, main: string, color: (yarn: string | undefined) => string): Taken {
  const chosen = chart.rows.map((r) => r.cells.map((c) => (c.kind === 'stitch' && nodes.has(c.node) ? color(c.yarn).toLowerCase() : undefined)));
  const touched = chosen.flatMap((r, i) => (r.some((c) => c !== undefined) ? [i] : []));
  const [first, last] = [touched[0], touched[touched.length - 1]];
  if (first === undefined || last === undefined) throw new EditRefused('Choisir d\'abord des mailles sur le diagramme.');
  const kept = chosen.slice(first, last + 1);
  const columns = Array.from({ length: chart.width }, (_, x) => x).filter((x) => kept.some((r) => r[x] !== undefined));

  const count = new Map<string, number>();
  for (const c of kept.flat()) if (c !== undefined) count.set(c, (count.get(c) ?? 0) + 1);
  const byCount = [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const ground = count.has(main.toLowerCase()) ? main.toLowerCase() : byCount[0] as string;
  if (byCount.length === 1) throw new EditRefused('Ces mailles sont toutes de la même couleur : pas de motif à reprendre.');
  if (byCount.length > MAX_COLORS) throw new EditRefused(`${byCount.length} couleurs dans ces mailles : un motif en a ${MAX_COLORS} au plus.`);

  const rows = kept.map((r) => columns.map((x) => r[x] ?? ground));
  const width = period(rows, columns.length);
  if (width > MAX_SIDE || rows.length > MAX_SIDE) {
    throw new EditRefused(`${width} m. × ${rows.length} rangs sans répétition : un motif a ${MAX_SIDE} m. et ${MAX_SIDE} rangs au plus. En choisir une partie.`);
  }
  const colors = [ground, ...byCount.filter((c) => c !== ground)];
  return { motif: { name: '', width, height: rows.length, colors, cells: rows.flatMap((r) => r.slice(-width).map((c) => colors.indexOf(c))) }, // du bord droit, ou commence un tour
    width: columns.length, rows: [chart.rows[first]?.number ?? 0, chart.rows[last]?.number ?? 0] };
}
