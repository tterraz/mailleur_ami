// Symbole d'une case, reconnu a sa forme : traits compares a des modeles.

import { GRAIN, writeSign } from '../text/symbols.ts';
import type { Bitmap, Box } from './bitmap.ts';

export type Shape = 'blank' | 'dark' | 'shaded' | 'dot' | 'ring' | 'slash' | 'backslash' | 'vee' | 'arrow' | 'arc' | 'dash' | 'bar'
  | 'cross-right' | 'cross-left' | 'unknown';

type Point = [number, number];

const line = (a: Point, b: Point): Point[] => Array.from({ length: 25 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 24, a[1] + ((b[1] - a[1]) * i) / 24]);
const curve = (from: number, to: number, ry: number, cy: number): Point[] => Array.from({ length: 49 }, (_, i) => {
  const t = Math.PI * (from + ((to - from) * i) / 48);
  return [0.5 + 0.5 * Math.cos(t), cy - ry * Math.sin(t)];
});

/** Modeles, dans le cadre de leur encre : (0, 0) en haut a gauche. */
const MODELS: Partial<Record<Shape, Point[]>> = {
  ring: curve(0, 2, 0.5, 0.5),
  slash: line([0, 1], [1, 0]),
  backslash: line([0, 0], [1, 1]),
  vee: [...line([0, 0], [0.5, 1]), ...line([0.5, 1], [1, 0])],
  arrow: [...line([0, 1], [0.5, 0]), ...line([0.5, 0], [1, 1]), ...line([0.5, 0], [0.5, 1])],
  arc: curve(0, 1, 1, 1),
};

/** Ecart moyen admis entre l'encre et le modele, en part du cadre. */
const CLOSE = 0.075;

/** Part d'encre qui noircit un point d'un dessin. */
const INKED = 0.12;

/** Encre d'une case : pixels qui tranchent sur son fond. */
function ink(b: Bitmap, r: Box): { points: Point[]; paper: number } {
  const seen: number[] = [];
  for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) seen.push(b.gray[y * b.width + x] as number);
  const paper = [...seen].sort((p, q) => p - q)[Math.floor(seen.length / 2)] ?? 255;
  const points: Point[] = [];
  const w = r.x1 - r.x0;
  // un cadre de couleur, et son bord estompe, passe sur les cases : ce n'est pas leur encre
  const framed = (x: number, y: number): boolean => {
    for (let dx = -4; dx <= 4; dx++) if (b.color[(r.y0 + y) * b.width + r.x0 + x + dx] === 1) return true;
    for (let dy = -4; dy <= 4; dy++) if (b.color[(r.y0 + y + dy) * b.width + r.x0 + x] === 1) return true;
    return false;
  };
  seen.forEach((g, i) => {
    const [x, y] = [i % w, Math.floor(i / w)];
    if (Math.abs(g - paper) > 70 && !framed(x, y)) points.push([x, y]);
  });
  return { points, paper };
}

const nearest = (p: Point, list: readonly Point[]): number => Math.sqrt(list.reduce((d, q) => Math.min(d, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2), Infinity));
const mean = (list: readonly number[]): number => list.reduce((s, x) => s + x, 0) / Math.max(1, list.length);

/** Croisement : sens des grands brins, ceux de dessus. */
function crossing(points: readonly Point[], w: number, h: number): Shape {
  const on = new Set(points.map(([x, y]) => y * w + x));
  // brins separes : les plus longs passent devant
  const strands: Point[][] = [];
  for (const [x, y] of points) {
    if (!on.has(y * w + x)) continue;
    const part: Point[] = [];
    const next = [y * w + x];
    on.delete(y * w + x);
    for (let i = next.pop(); i !== undefined; i = next.pop()) {
      const [px, py] = [i % w, Math.floor(i / w)];
      part.push([px, py]);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const [qx, qy] = [px + dx, py + dy];
          if (qx < 0 || qx >= w || qy < 0 || qy >= h || !on.has(qy * w + qx)) continue;
          on.delete(qy * w + qx);
          next.push(qy * w + qx);
        }
      }
    }
    strands.push(part);
  }
  // pente de chaque grand brin : moindres carres ; un petit trait accroche au bout pese peu
  const slopes = strands.filter((s) => Math.max(...s.map((p) => p[0])) - Math.min(...s.map((p) => p[0])) > 0.25 * w).map((s) => {
    const [mx, my] = [mean(s.map((p) => p[0])), mean(s.map((p) => p[1]))];
    return s.reduce((t, [x, y]) => t + (x - mx) * (y - my), 0) / s.reduce((t, [x]) => t + (x - mx) ** 2, 0);
  });
  if (slopes.length === 0 || slopes.length > 2) return 'unknown';
  return slopes.every((s) => s < -0.03) ? 'cross-right' : slopes.every((s) => s > 0.03) ? 'cross-left' : 'unknown';
}

/** Dessin d'une case, reduit a quelques points, pour reconnaitre le meme symbole ailleurs. */
export function signOf(b: Bitmap, r: Box, cells: number): string {
  const { points, paper } = ink(b, r);
  const [kx, ky] = [(GRAIN * cells) / (r.x1 - r.x0), GRAIN / (r.y1 - r.y0)];
  const weight = new Map<number, number>();
  for (const [x, y] of points) {
    const i = Math.floor(y * ky) * GRAIN * cells + Math.floor(x * kx);
    weight.set(i, (weight.get(i) ?? 0) + kx * ky);
  }
  return writeSign(paper < 235, cells, new Set([...weight].flatMap(([i, w]) => (w > INKED ? [i] : []))));
}

/** Encre d'une case, ramenee au milieu ; `sign` : son dessin. Le meme symbole se retrouve dans une case plus grande. */
export interface Mark {
  sign: string;
  spots: Point[];
}

/** `w`, `h` : cote d'une case, en pixels. */
export function markOf(b: Bitmap, r: Box, cells: number, w: number, h: number): Mark {
  const { points, paper } = ink(b, r);
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [mx, my] = [(Math.min(...xs) + Math.max(...xs) + 1) / 2, (Math.min(...ys) + Math.max(...ys) + 1) / 2];
  const spots: Point[] = [];
  const weight = new Map<number, number>();
  for (const [x, y] of points) {
    spots.push([(x + 0.5 - mx) / w, (y + 0.5 - my) / h]);
    const [c, l] = [Math.floor(GRAIN * ((x + 0.5 - mx) / w + cells / 2)), Math.floor(GRAIN * ((y + 0.5 - my) / h + 0.5))];
    if (c < 0 || l < 0 || c >= GRAIN * cells || l >= GRAIN) continue;
    weight.set(l * GRAIN * cells + c, (weight.get(l * GRAIN * cells + c) ?? 0) + (GRAIN * GRAIN) / (w * h));
  }
  return { sign: writeSign(paper < 235, cells, new Set([...weight].flatMap(([i, n]) => (n > INKED ? [i] : [])))), spots };
}

/** Part de l'encre de l'un qui n'a pas la sienne dans l'autre, a un vingtieme de case pres : une petite patte en plus se voit. */
export function unlike(a: Mark, b: Mark): number {
  const lost = (from: readonly Point[], to: readonly Point[]): number => {
    const near = new Set(to.flatMap(([x, y]) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => 1000 * (Math.floor(20 * y) + j) + Math.floor(20 * x) + i))));
    return from.filter(([x, y]) => !near.has(1000 * Math.floor(20 * y) + Math.floor(20 * x))).length / Math.max(1, from.length);
  };
  return Math.max(lost(a.spots, b.spots), lost(b.spots, a.spots));
}

/** Forme dessinee dans une case ; `cells` : cases reunies ; `onGrey` : un symbole se lit aussi sur un fond gris. */
export function shapeOf(b: Bitmap, r: Box, cells: number, onGrey = false): Shape {
  const { points, paper } = ink(b, r);
  const [w, h] = [r.x1 - r.x0, r.y1 - r.y0];
  if (points.length < 0.012 * w * h) return cells > 1 ? 'unknown' : paper > 235 ? 'blank' : paper < 150 ? 'dark' : 'shaded';
  if (paper < 235 && !onGrey) return 'unknown';
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [iw, ih] = [Math.max(...xs) - x0 + 1, Math.max(...ys) - y0 + 1];
  if (cells > 1) {
    if (iw > 0.75 * w) return crossing(points, w, h);
    // cercle au milieu de deux cases : jete double
    const rim = points.map(([x, y]) => Math.hypot((x - x0) / iw - 0.5, (y - y0) / ih - 0.5));
    const turn = new Set(points.filter((_, i) => (rim[i] as number) > 0.38).map(([x, y]) => Math.floor((6 * (Math.PI + Math.atan2(y - y0 - ih / 2, x - x0 - iw / 2))) / Math.PI)));
    return Math.abs(iw / ih - 1) < 0.2 && Math.max(...rim) < 0.58 && turn.size >= 12 ? 'ring' : 'unknown';
  }
  const fill = points.length / (iw * ih);
  const hollow = points.filter(([x, y]) => Math.hypot((x - x0 + 0.5) / iw - 0.5, (y - y0 + 0.5) / ih - 0.5) < 0.2).length < 0.06 * iw * ih;
  if (fill > 0.6 && !hollow) return ih < 0.4 * iw ? 'dash' : iw < 0.4 * ih ? 'bar' : Math.abs(iw / ih - 1) < 0.25 ? 'dot' : 'unknown';
  // epaisseur du trait : l'encre est rentree d'autant avant la comparaison
  const some = points.filter((_, i) => i % Math.ceil(points.length / 300) === 0);
  const scale = (p: Point, t: number): Point => [(p[0] - x0 + 0.5 - t / 2) / Math.max(1, iw - t), (p[1] - y0 + 0.5 - t / 2) / Math.max(1, ih - t)];
  const found = (Object.entries(MODELS) as [Shape, Point[]][]).map(([shape, model]) => {
    const long = model.slice(1).reduce((s, p, i) => {
      const q = model[i] as Point;
      const d = Math.hypot((p[0] - q[0]) * iw, (p[1] - q[1]) * ih);
      return d > 0.3 * Math.max(iw, ih) ? s : s + d;
    }, 0);
    const t = Math.min(0.4 * Math.min(iw, ih), points.length / Math.max(1, long));
    const placed = some.map((p) => scale(p, t));
    const margin = t / Math.min(iw, ih) / 2;
    return { shape, far: Math.max(mean(placed.map((p) => Math.max(0, nearest(p, model) - margin))), mean(model.map((p) => Math.max(0, nearest(p, placed) - margin)))) };
  }).sort((p, q) => p.far - q.far);
  const [one, two] = found as [{ shape: Shape; far: number }, { far: number }];
  if (one.shape === 'arc' && ih > 0.8 * iw) return 'unknown';
  return one.far < CLOSE && one.far < 0.7 * two.far ? one.shape : 'unknown';
}
