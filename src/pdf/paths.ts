// Formes tracees d'une page de PDF (rectangles remplis, traits), en points, origine en bas a gauche de la page.

import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { Box } from './bitmap.ts';
import { times } from './images.ts';
import type { Matrix } from './images.ts';

export type Spot = [number, number];

/** Rectangle aux bords droits, rempli. */
export interface Tile extends Box {
  colour: string;
}

/** Trait, ou contour d'une forme remplie. */
export interface Line extends Box {
  colour: string;
  points: Spot[];
}

export interface Traced {
  tiles: Tile[];
  lines: Line[];
}

const FILLS = new Set<number>([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
const STROKES = new Set<number>([OPS.stroke, OPS.closeStroke]);
/** Morceaux d'un trace, dans la notation de pdf.js ; nombres qui suivent chacun. */
const [MOVE, LINE, CURVE, QUADRATIC] = [0, 1, 2, 3];
const TAKES = [2, 2, 6, 4, 0];
/** Segments d'une courbe. */
const STEPS = 8;

/** Contours d'un trace, courbes comprises. */
function outlines(data: ArrayLike<number>, at: Matrix): Spot[][] {
  const out: Spot[][] = [];
  let now: Spot[] = [];
  for (let i = 0; i < data.length;) {
    const what = data[i] as number;
    const n = TAKES[what];
    if (n === undefined) return out;
    const p: Spot[] = [];
    for (let k = i + 1; k < i + 1 + n; k += 2) {
      const [x, y] = [data[k] as number, data[k + 1] as number];
      p.push([at[0] * x + at[2] * y + at[4], at[1] * x + at[3] * y + at[5]]);
    }
    if (what === MOVE) out.push(now = p);
    else if (what === LINE) now.push(...p);
    else if (what === CURVE || what === QUADRATIC) {
      let bend = [now[now.length - 1] ?? p[0] as Spot, ...p];
      const whole = bend;
      for (let s = 1; s <= STEPS; s++) {
        // De Casteljau
        for (bend = whole; bend.length > 1;) bend = bend.slice(1).map((q, k): Spot => [0, 1].map((d) => (bend[k] as Spot)[d as 0 | 1] + (s / STEPS) * (q[d as 0 | 1] - (bend[k] as Spot)[d as 0 | 1])) as Spot);
        now.push(bend[0] as Spot);
      }
    }
    i += 1 + n;
  }
  return out.filter((x) => x.length > 1);
}

function boxOf(points: readonly Spot[]): Box {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Vrai si tous les points sont aux coins de la boite. */
const square = (points: readonly Spot[], b: Box): boolean => points.length >= 4 && points.length <= 5
  && points.every(([x, y]) => Math.min(x - b.x0, b.x1 - x) < 0.05 && Math.min(y - b.y0, b.y1 - y) < 0.05);

export async function tracedShapes(page: PDFPageProxy): Promise<Traced> {
  const { fnArray, argsArray } = await page.getOperatorList();
  const out: Traced = { tiles: [], lines: [] };
  let now: { at: Matrix; fill: string | undefined; stroke: string | undefined } = { at: [1, 0, 0, 1, 0, 0], fill: '#000000', stroke: '#000000' };
  const saved: (typeof now)[] = [];
  const colour = (x: unknown): string | undefined => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : undefined);
  for (const [i, fn] of fnArray.entries()) {
    const args = argsArray[i] as unknown[];
    if (fn === OPS.save) saved.push({ ...now });
    else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) now = saved.pop() ?? now;
    else if (fn === OPS.transform) now.at = times(now.at, Array.from(args as number[]) as Matrix);
    else if (fn === OPS.paintFormXObjectBegin) {
      saved.push({ ...now });
      if (args[0]) now.at = times(now.at, Array.from(args[0] as number[]) as Matrix);
    } else if (fn === OPS.setFillRGBColor) now.fill = colour(args[0]);
    else if (fn === OPS.setStrokeRGBColor) now.stroke = colour(args[0]);
    else if (fn === OPS.setFillColorN) now.fill = undefined; // motif ou degrade
    else if (fn === OPS.setStrokeColorN) now.stroke = undefined;
    else if (fn === OPS.constructPath) {
      const [how, [data]] = args as [number, [ArrayLike<number> | null]];
      const filled = FILLS.has(how);
      const tint = filled ? now.fill : STROKES.has(how) ? now.stroke : undefined;
      if (!data || tint === undefined || typeof data.length !== 'number') continue;
      for (const points of outlines(data, now.at)) {
        const box = boxOf(points);
        if (filled && square(points, box)) out.tiles.push({ ...box, colour: tint });
        else out.lines.push({ ...box, colour: tint, points: filled ? [...points, points[0] as Spot] : points });
      }
    }
  }
  return out;
}
