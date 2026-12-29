// Diagramme dessine, en image : ses rangs, dans la notation des patrons ecrits. Les symboles ont leur sens habituel ;
// ce que la legende en dit n'est pas lu, sauf qu'une ligne (« Knit ») ou deux (« RS: Knit, WS: Purl ») suivent la case.

import { stitch } from '../model/index.ts';
import type { Item, Side } from '../model/index.ts';
import { sameSign } from '../text/symbols.ts';
import { share } from './bitmap.ts';
import type { Bitmap, Box } from './bitmap.ts';
import { divided, findGrid, inside } from './grid.ts';
import type { Grid } from './grid.ts';
import { shapeOf, signOf } from './glyph.ts';
import type { Shape } from './glyph.ts';
import type { Unknown } from '../text/symbols.ts';

/** Sens d'un symbole d'apres la legende : point de l'endroit, et de l'envers si elle le dit ; « none » : pas de maille. */
export type Said = { rs: string; ws?: string } | 'none';

/** Point dessine, vu de l'endroit ; `n` cases. */
export interface Cell {
  shape: Shape;
  cells: number;
  /** Colonne de gauche. */
  at: number;
  /** Dessin, s'il n'a pas de sens habituel. */
  sign: string;
  said?: Said;
}

/** Point ou symbole non reconnu, ou motif repete qui en contient. */
export type DrawnItem = Item | Unknown | { rep: (Item | Unknown)[]; until: number };

export interface DrawnRow {
  side: Side;
  /** Points dans l'ordre ou on les tricote. */
  items: DrawnItem[];
}

export interface DrawnChart {
  columns: number;
  /** De bas en haut. */
  rows: DrawnRow[];
  /** Fils nommes par la legende. */
  names?: { colour: string; name: string }[];
  /** Numero de chaque rang ; absent : ils se suivent depuis 1. */
  numbers?: number[];
}

const POINT: Partial<Record<Shape, string>> = {
  blank: 'k', bar: 'k', dot: 'p', dash: 'p', ring: 'yo', slash: 'k2tog', backslash: 'ssk', vee: 'sl', arrow: 'sk2p', arc: 'bo',
};

export const stitchOf = (c: Cell): string | undefined => {
  if (c.shape !== 'cross-right' && c.shape !== 'cross-left') return c.cells === 1 || c.shape === 'ring' ? POINT[c.shape] : undefined;
  const half = c.cells / 2;
  const id = `c${half}/${half}${c.shape === 'cross-right' ? 'R' : 'L'}C`;
  return Number.isInteger(half) ? [id, id.slice(1)].find((x) => stitch(x) !== undefined) : undefined;
};

/** Vrai si le point garde un sens sur l'envers ; sinon son dessin sert a demander lequel. */
export const wsKnown = (c: Cell): boolean => stitch(stitchOf(c) ?? '')?.wsEquivalent !== undefined;

/** Cases de la legende : petits cadres isoles sous la grille, de la taille d'une case. */
function legend(b: Bitmap, g: Grid): Box[] {
  const pitch = ((g.ys[g.ys.length - 1] as number) - (g.ys[0] as number)) / (g.ys.length - 1);
  const bottom = Math.round((g.ys[g.ys.length - 1] as number) + 0.3 * pitch);
  const sides: { x: number; y0: number; y1: number }[] = [];
  for (let x = 2; x < b.width - 2; x++) {
    for (let y = bottom; y < b.height; y++) {
      const from = y;
      const on = (at: number): boolean => at < b.height && Math.abs((b.gray[at * b.width + x] as number) - (b.gray[at * b.width + x - 2] as number)) > 12
        && Math.abs((b.gray[at * b.width + x] as number) - (b.gray[at * b.width + x + 2] as number)) > 12;
      while (on(y)) y++;
      const last = sides[sides.length - 1];
      if (y - from > 0.8 * pitch && y - from < 1.25 * pitch && !(last && x - last.x < 4 && Math.abs(last.y0 - from) < 4)) sides.push({ x, y0: from, y1: y });
    }
  }
  return sides.flatMap((s) => {
    const other = sides.find((o) => Math.abs(o.x - s.x - pitch) < 0.15 * pitch && Math.abs(o.y0 - s.y0) < 4);
    return other ? [{ x0: s.x, x1: other.x, y0: s.y0, y1: s.y1 }] : [];
  });
}

/** Lignes de texte a droite d'une case de la legende. */
function captionLines(b: Bitmap, box: Box): number {
  const side = box.y1 - box.y0;
  const area = { x0: Math.round(box.x1 + 0.3 * side), x1: Math.min(b.width, Math.round(box.x1 + 12 * side)) };
  let [count, tall] = [0, 0];
  for (let y = Math.round(box.y0 - 0.1 * side); y <= box.y1 + 0.1 * side; y++) {
    const written = share(b, { ...area, y0: y, y1: y + 1 }, (i) => (b.gray[i] as number) < 120) > 0;
    if (written) tall++;
    if ((!written || y + 1 > box.y1 + 0.1 * side) && tall > 0) {
      if (tall > 0.12 * side) count++;
      tall = 0;
    }
  }
  return count;
}

/** Vrai si la legende donne un seul sens aux cases vides et aux points : « Knit », sur l'endroit comme sur l'envers. */
function asWorked(b: Bitmap, g: Grid): boolean {
  const votes = legend(b, g).flatMap((box) => {
    const shape = shapeOf(b, { x0: Math.round(box.x0 + 4), x1: Math.round(box.x1 - 4), y0: Math.round(box.y0 + 4), y1: Math.round(box.y1 - 4) }, 1);
    return shape === 'blank' || shape === 'dot' ? [captionLines(b, box)] : [];
  }).filter((n) => n > 0);
  return votes.length > 0 && votes.every((n) => n === 1);
}

/** Cote de chaque rang : son numero est a droite sur l'endroit, a gauche sur l'envers. */
export function sidesOf(b: Bitmap, g: Grid): Side[] {
  const [x0, x1] = [g.xs[0] as number, g.xs[g.xs.length - 1] as number];
  const pitch = (x1 - x0) / (g.xs.length - 1);
  const n = g.ys.length - 1;
  const labels = Array.from({ length: n }, (_, k) => {
    const r = n - 1 - k;
    const [y0, y1] = [(g.ys[r] as number) + 0.15 * pitch, (g.ys[r + 1] as number) - 0.15 * pitch];
    const written = (a: number, z: number): boolean => share(b, { x0: a, x1: z, y0, y1 }, (i) => (b.gray[i] as number) < 120 && b.color[i] === 0) > 0.01;
    return { right: written(x1 + 0.2 * pitch, x1 + 1.6 * pitch), left: written(x0 - 1.6 * pitch, x0 - 0.2 * pitch) };
  });
  if (labels.every((l) => l.right !== l.left)) return labels.map((l) => (l.right ? 'RS' : 'WS'));
  // numeros d'un seul cote : tous les rangs se lisent de droite a gauche, en rond
  if (labels.every((l) => l.right && !l.left)) return labels.map(() => 'RS');
  return labels.map((_, k) => (k % 2 === 0 ? 'RS' : 'WS'));
}

/** Colonnes (traits) ou passe un cadre de couleur a la hauteur du rang `r`. */
function frames(b: Bitmap, g: Grid, r: number): number[] {
  const [y0, y1] = [g.ys[r] as number, g.ys[r + 1] as number];
  const pad = 0.2 * (y1 - y0);
  return g.xs.flatMap((x, c) => {
    let hit = 0;
    for (let y = Math.round(y0 + pad); y < y1 - pad; y++) if (share(b, { x0: x - 4, x1: x + 5, y0: y, y1: y + 1 }, (i) => b.color[i] === 1) > 0) hit++;
    return hit > 0.8 * (y1 - y0 - 2 * pad) ? [c] : [];
  });
}

const count = (items: readonly (Item | Unknown)[], what: 'consumes' | 'makes'): number | undefined => {
  let sum = 0;
  for (const i of items) {
    if (!('st' in i)) return undefined;
    const d = stitch(i.st);
    if (!d) return undefined;
    sum += (i.n ?? 1) * (what === 'consumes' ? d.consumes : d.outputs.length);
  }
  return sum;
};

/** Points d'une suite de cases ; `shaded` : une case grise n'est pas une maille. */
function itemsOf(cells: readonly Cell[], side: Side, worked: boolean, shaded: boolean): (Item | Unknown)[] {
  const out: (Item | Unknown)[] = [];
  for (const c of side === 'RS' ? [...cells].reverse() : cells) {
    const { said } = c;
    if (said === 'none' || (!said && (c.shape === 'dark' || (shaded && c.shape === 'shaded')))) continue;
    const seen = side === 'WS' && said?.ws !== undefined ? undefined : said?.rs ?? stitchOf(c);
    // vu de l'endroit, tricote sur l'envers : un point sans equivalent n'est pas devine
    const st = seen === undefined ? (side === 'WS' ? said?.ws : undefined) : side === 'WS' && !worked ? stitch(seen)?.wsEquivalent : seen;
    const last = out[out.length - 1];
    if (st === undefined) {
      if (last && 'sign' in last && last.cells === c.cells && sameSign(last.sign, c.sign)) last.times++;
      else out.push({ sign: c.sign, cells: c.cells, times: 1, ws: side === 'WS' && !worked });
      continue;
    }
    const n = st === 'yo' ? c.cells : 1;
    if (last && 'st' in last && last.st === st) last.n = (last.n ?? 1) + n;
    else out.push(n === 1 ? { st } : { st, n });
  }
  return out;
}

/** Lit le diagramme d'une image ; undefined si elle n'en montre pas. */
export function readDrawn(b: Bitmap): DrawnChart | undefined {
  const g = findGrid(b);
  if (!g) return undefined;
  const [columns, height] = [g.xs.length - 1, g.ys.length - 1];
  const rows = Array.from({ length: height }, (_, k): Cell[] => {
    const r = height - 1 - k;
    const cells: Cell[] = [];
    for (let c = 0; c < columns; c++) {
      const at = c;
      while (c < columns - 1 && !divided(b, g, r, c)) c++;
      const [box, n] = [inside(g, r, at, c), c - at + 1];
      const cell: Cell = { shape: shapeOf(b, box, n), cells: n, at, sign: '' };
      if (cell.shape === 'shaded' || stitchOf(cell) === undefined || !wsKnown(cell)) cell.sign = signOf(b, box, n);
      cells.push(cell);
    }
    return cells;
  });
  // une photo a carreaux n'est pas un diagramme : presque toutes les cases doivent etre comprises
  const all = rows.flat();
  const known = all.filter((c) => c.shape !== 'unknown').reduce((t, c) => t + c.cells, 0);
  if (known < 0.8 * columns * height || all.every((c) => c.shape === 'dark' || c.shape === 'shaded' || c.shape === 'blank')) return undefined;
  return { columns, rows: chartRows(rows, columns, sidesOf(b, g), asWorked(b, g), (k) => frames(b, g, height - 1 - k)) };
}

/**
 * Rangs tricotes d'apres les cases, de bas en haut. `worked` : la legende donne le meme geste sur les deux faces ; `framed` : colonnes
 * des deux bords du motif repete, sur un rang.
 */
export function chartRows(rows: readonly (readonly Cell[])[], columns: number, sides: readonly Side[], worked: boolean, framed: (row: number) => number[]): DrawnRow[] {
  // cases grises : « pas de maille » si tous les rangs s'enchainent alors, sinon non reconnues
  const counts = rows.map((cells, k) => {
    const items = itemsOf(cells, sides[k] as Side, worked, true);
    return { used: count(items, 'consumes'), made: count(items, 'makes') };
  });
  const shaded = counts.every((c, k) => k === 0 || (c.used !== undefined && c.used === counts[k - 1]?.made));
  return rows.map((cells, k) => {
    const side = sides[k] as Side;
    const row = (part: readonly Cell[]): (Item | Unknown)[] => itemsOf(part, side, worked, shaded);
    const lines = framed(k);
    const [from, to] = lines as [number, number];
    // motif repete, entre deux traits de couleur
    const cut = lines.length === 2 && to > from && !cells.some((c) => (c.at < from && c.at + c.cells > from) || (c.at < to && c.at + c.cells > to));
    if (!cut || to - from === columns) return { side, items: row(cells) };
    const left = row(cells.filter((c) => c.at < from));
    const middle = row(cells.filter((c) => c.at >= from && c.at < to));
    const right = row(cells.filter((c) => c.at >= to));
    const [before, after] = side === 'RS' ? [right, left] : [left, right];
    const until = count(after, 'consumes');
    // rang uni : le motif n'y change rien
    const plain = new Set([...before, ...middle, ...after].map((i) => ('st' in i ? i.st : '')));
    const [only] = plain;
    if (plain.size === 1 && only) return { side, items: [{ st: only, until: 0 }] };
    if (until === undefined || middle.length === 0) return { side, items: row(cells) };
    return { side, items: [...before, { rep: middle, until }, ...after] };
  });
}
