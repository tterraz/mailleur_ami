// Diagramme de jacquard, en image : une couleur par case, sans symbole. Tout est en jersey ; seules les couleurs comptent.

import type { Item } from '../model/index.ts';
import type { Bitmap, Box } from './bitmap.ts';
import { sidesOf } from './drawn.ts';
import type { DrawnChart } from './drawn.ts';
import { colourEdge, findGrid, inside } from './grid.ts';

type Colour = [number, number, number];

/** Ecart (somme des trois) sous lequel deux teintes sont la meme. */
const SAME = 40;
/** Part d'une case qui doit avoir sa couleur, et part des cases qui doivent etre ainsi. */
const FILLED = 0.85;
const CLEAN = 0.95;
/** Ecart entre composantes a partir duquel une case est coloree. */
const VIVID = 50;

const far = (a: Colour, b: Colour): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
export const hex = (c: Colour): string => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const parsed = (h: string): Colour => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Colour;

/** Couleur d'une case, et part de la case qui l'a. */
function cellColour(rgb: Uint8Array, width: number, box: Box): { colour: Colour; share: number } {
  const seen: Colour[] = [];
  for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) seen.push(Array.from(rgb.subarray(3 * (y * width + x), 3 * (y * width + x) + 3)) as Colour);
  const colour = [0, 1, 2].map((k) => seen.map((c) => c[k] as number).sort((a, b) => a - b)[Math.floor(seen.length / 2)] ?? 0) as Colour;
  return { colour, share: seen.filter((c) => far(c, colour) < 2 * SAME).length / Math.max(1, seen.length) };
}

/** Teintes d'une suite de couleurs, la premiere vue de chacune ; rend l'indice de chaque couleur. */
function shades(colours: readonly Colour[]): { kept: Colour[]; at: number[] } {
  const kept: Colour[] = [];
  const at = colours.map((c) => {
    const near = kept.map((k, i) => ({ i, d: far(k, c) })).sort((a, b) => a.d - b.d)[0];
    return near && near.d < SAME ? near.i : kept.push(c) - 1;
  });
  return { kept, at };
}

/** Lit le jacquard d'une image, le fil de chaque maille ecrit par sa couleur (« #17707f ») ; undefined si ce n'en est pas un. */
export function readColoured(b: Bitmap): DrawnChart | undefined {
  const g = b.rgb && findGrid(b, colourEdge);
  if (!b.rgb || !g) return undefined;
  const { rgb } = b;
  const [columns, height] = [g.xs.length - 1, g.ys.length - 1];
  const cells = Array.from({ length: height }, (_, k) => Array.from({ length: columns }, (__, c) => cellColour(rgb, b.width, inside(g, height - 1 - k, c))));
  const all = cells.flat();
  if (all.filter((c) => c.share > FILLED).length < CLEAN * all.length) return undefined;
  const { kept, at } = shades(all.map((c) => c.colour));
  // une grille vide, ou des cases grises d'un diagramme de points, n'est pas un jacquard
  if (kept.length < 2 || kept.length > 12 || !kept.some((c) => Math.max(...c) - Math.min(...c) > VIVID)) return undefined;
  const sides = sidesOf(b, g);
  return { columns, rows: cells.map((_, k) => {
    const side = sides[k] ?? 'RS';
    const row = at.slice(k * columns, (k + 1) * columns).map((i) => hex(kept[i] as Colour));
    const items: Item[] = [];
    for (const yarn of side === 'RS' ? row.reverse() : row) {
      const last = items[items.length - 1];
      if (last && 'st' in last && last.yarn === yarn) last.n = (last.n ?? 1) + 1;
      else items.push({ st: side === 'RS' ? 'k' : 'p', n: 1, yarn });
    }
    return { side, items };
  }) };
}

/**
 * Teintes communes a tous les jacquards d'un patron, nommees C1, C2… : les fils des mailles prennent ces noms.
 * Rend le nom et la couleur de chacune, et ce qu'en dit une legende (`said`).
 */
export function nameColours(charts: readonly DrawnChart[]): { name: string; colour: string; said?: string }[] {
  const items = charts.flatMap((c) => c.rows.flatMap((r) => r.items)).flatMap((i) => (typeof i === 'object' && 'st' in i && i.yarn?.startsWith('#') ? [i] : []));
  const { kept, at } = shades(items.map((i) => parsed(i.yarn as string)));
  items.forEach((i, k) => { i.yarn = `C${(at[k] as number) + 1}`; });
  return kept.map((c, k) => {
    const said = charts.flatMap((x) => x.names ?? []).find((x) => far(parsed(x.colour), c) < SAME)?.name;
    return { name: `C${k + 1}`, colour: hex(c), ...(said === undefined ? {} : { said }) };
  });
}
