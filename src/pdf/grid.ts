// Grille d'un diagramme dans une image : traits reguliers, cases, cases reunies par un symbole large.

import type { Bitmap, Box } from './bitmap.ts';

export interface Grid {
  /** Abscisses des traits, de gauche a droite ; ordonnees, de haut en bas. */
  xs: number[];
  ys: number[];
}

/** Ecart de gris qui fait un trait. */
const CONTRAST = 12;
/** Ecart de couleur (somme des trois) qui en fait un. */
const COLOUR_CONTRAST = 24;
/** Demi-largeur ou l'on compare un pixel a ses voisins. */
const NEAR = 2;
/** Interruption admise dans un trait horizontal (pixels), et part du trait a retrouver. */
const GAP = 14;
const DENSE = 0.8;
/** Traits d'une grille, au moins, en largeur et en hauteur. */
const FEWEST = 4;
/** Cote d'une case, au moins (pixels). */
const SMALLEST = 8;

/** Vrai si le pixel tranche sur ses voisins, dans le sens `step` (1 : trait vertical, largeur de l'image : horizontal). */
export type Edge = (b: Bitmap, i: number, step: number) => boolean;

const edge: Edge = (b, i, step) => {
  const g = b.gray[i] as number;
  return Math.abs(g - (b.gray[i - NEAR * step] ?? g)) > CONTRAST || Math.abs(g - (b.gray[i + NEAR * step] ?? g)) > CONTRAST;
};

/** Milieux des suites d'indices ou `on` est vrai ; une suite plus longue que `widest` n'est pas un trait. */
function bands(n: number, on: (i: number) => boolean, widest: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!on(i)) continue;
    const from = i;
    while (i + 1 < n && on(i + 1)) i++;
    if (i - from < widest) out.push((from + i) / 2);
  }
  return out;
}

/** Plus longue suite de traits au meme ecart ; un trait saute est remis, un trait de trop entre deux est ignore. */
export function comb(at: readonly number[]): number[] {
  let best: number[] = [];
  const gaps = new Set(at.flatMap((x, i) => at.slice(i + 1, i + 4).map((y) => Math.round(y - x))).filter((g) => g >= SMALLEST));
  for (const gap of gaps) {
    const slack = Math.max(2, 0.12 * gap);
    for (const first of at) {
      const out = [first];
      let found = 1;
      for (let missed = 0; missed < 2;) {
        const want = (out[out.length - 1] as number) + gap;
        const near = at.filter((y) => Math.abs(y - want) <= slack).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
        if (near === undefined) missed++;
        else {
          missed = 0;
          found++;
        }
        out.push(near ?? want);
      }
      out.length -= 2;
      if (found >= 0.8 * out.length && out.length > best.length) best = out;
    }
  }
  return best;
}

/** Entre deux cases de couleur, un trait se voit a sa couleur plus qu'a son gris. */
export const colourEdge: Edge = (b, i, step) => {
  const { rgb } = b;
  if (!rgb) return false;
  const far = (j: number): number => (j < 0 || 3 * j >= rgb.length ? 0 : [0, 1, 2].reduce((t, k) => t + Math.abs((rgb[3 * i + k] as number) - (rgb[3 * j + k] as number)), 0));
  return far(i - NEAR * step) > COLOUR_CONTRAST || far(i + NEAR * step) > COLOUR_CONTRAST;
};

/** Grilles d'une image, la plus grande d'abord cherchee ; undefined s'il n'y en a pas. */
export function findGrid(b: Bitmap, seen: Edge = edge): Grid | undefined {
  const { width, height } = b;
  // traits horizontaux : longues suites pleines ; un trait epais les croise, le texte est plus clairseme
  const longest = Array.from({ length: height }, (_, y) => {
    let best = { len: 0, x0: 0, x1: 0 };
    let from = -1;
    let last = -GAP;
    let count = 0;
    for (let x = 0; x < width; x++) {
      if (!seen(b, y * width + x, width)) continue;
      if (x - last >= GAP) [from, count] = [x, 0];
      last = x;
      count++;
      if (x - from > best.len && count > DENSE * (x - from)) best = { len: x - from, x0: from, x1: x };
    }
    return best;
  });
  const ys = comb(bands(height, (y) => (longest[y] as { len: number }).len > 0.3 * width, 16));
  if (ys.length < FEWEST) return undefined;
  const [top, bottom] = [ys[0] as number, ys[ys.length - 1] as number];
  const runs = ys.map((y) => longest[Math.round(y)] as { x0: number; x1: number });
  const middle = (list: number[]): number => list.sort((p, q) => p - q)[Math.floor(list.length / 2)] as number;
  const [left, right] = [middle(runs.map((r) => r.x0)), middle(runs.map((r) => r.x1))];
  const cover = (x: number): number => {
    let n = 0;
    for (let y = Math.round(top); y < bottom; y++) if (seen(b, y * width + x, 1)) n++;
    return n / (bottom - top);
  };
  const xs = comb(bands(width, (x) => x >= left - 6 && x <= right + 6 && cover(x) > 0.5, 16));
  if (xs.length < FEWEST) return undefined;
  // des cases a peu pres carrees : un tableau de tailles n'en a pas
  const ratio = (((xs[xs.length - 1] as number) - (xs[0] as number)) / (xs.length - 1)) / ((bottom - top) / (ys.length - 1));
  return ratio > 0.6 && ratio < 1.7 ? { xs, ys } : undefined;
}

/** Vrai si un trait separe les cases `c` et `c + 1` du rang `r` (0 : en haut). */
export function divided(b: Bitmap, g: Grid, r: number, c: number): boolean {
  const x = Math.round(g.xs[c + 1] as number);
  const [y0, y1] = [g.ys[r] as number, g.ys[r + 1] as number];
  const inset = 0.15 * (y1 - y0);
  let [hit, all] = [0, 0];
  for (let y = Math.round(y0 + inset); y < y1 - inset; y++) {
    all++;
    for (let d = -NEAR; d <= NEAR; d++) {
      if (edge(b, y * b.width + x + d, 1)) {
        hit++;
        break;
      }
    }
  }
  return hit > 0.6 * all;
}

/** Interieur d'une case, ou de plusieurs reunies, sans ses traits. */
export function inside(g: Grid, r: number, c0: number, c1 = c0): Box {
  const [x0, x1, y0, y1] = [g.xs[c0], g.xs[c1 + 1], g.ys[r], g.ys[r + 1]] as [number, number, number, number];
  const pad = Math.max(3, 0.09 * (y1 - y0));
  return { x0: Math.round(x0 + pad), x1: Math.round(x1 - pad), y0: Math.round(y0 + pad), y1: Math.round(y1 - pad) };
}
