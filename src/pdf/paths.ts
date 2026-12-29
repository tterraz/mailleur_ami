// Formes tracees d'une page de PDF (rectangles remplis, traits, lettres), en points, origine en bas a gauche de la page.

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

/** Forme telle qu'elle est peinte : contours remplis, ou traits d'epaisseur `wide`. */
export interface Ink extends Box {
  colour: string;
  contours: Spot[][];
  /** Absent : forme remplie. */
  wide?: number;
  /** Un contour dans l'autre n'est pas un trou, sauf avec cette regle. */
  evenOdd?: boolean;
}

export interface Traced {
  tiles: Tile[];
  lines: Line[];
  /** Tout ce qui est trace, lettres comprises, dans l'ordre. */
  inks: Ink[];
}

const FILLS = new Set<number>([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
const EVEN_ODD = new Set<number>([OPS.eoFill, OPS.eoFillStroke, OPS.closeEOFillStroke]);
const STROKES = new Set<number>([OPS.stroke, OPS.closeStroke]);
/** Morceaux d'un trace, dans la notation de pdf.js ; nombres qui suivent chacun. */
const [MOVE, LINE, CURVE, QUADRATIC, CLOSE] = [0, 1, 2, 3, 4];
const TAKES = [2, 2, 6, 4, 0];
/** Segments d'une courbe. */
const STEPS = 8;
/** Poids des points de controle a chaque pas (Bernstein). */
const pace = Array.from({ length: STEPS }, (_, i) => (i + 1) / STEPS);
const CUBIC = pace.map((t) => [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]);
const SQUARE = pace.map((t) => [(1 - t) ** 2, 2 * t * (1 - t), t * t]);

/** Contours d'un trace, courbes comprises ; `shut` : recoit ceux qui reviennent a leur depart. */
function outlines(data: ArrayLike<number>, at: Matrix, shut?: Set<Spot[]>): Spot[][] {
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
    else if (what === CLOSE) shut?.add(now);
    else if (what === CURVE || what === QUADRATIC) {
      const bend = [now[now.length - 1] ?? p[0] as Spot, ...p];
      const weights = what === CURVE ? CUBIC : SQUARE;
      for (const w of weights) now.push([0, 1].map((d) => bend.reduce((t, q, k) => t + (w[k] as number) * q[d as 0 | 1], 0)) as Spot);
    }
    i += 1 + n;
  }
  return out.filter((x) => x.length > 1);
}

function boxOf(points: readonly Spot[]): Box {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const [x, y] of points) {
    [box.x0, box.x1] = [Math.min(box.x0, x), Math.max(box.x1, x)];
    [box.y0, box.y1] = [Math.min(box.y0, y), Math.max(box.y1, y)];
  }
  return box;
}

/** Vrai si tous les points sont aux coins de la boite. */
export const square = (points: readonly Spot[], b: Box): boolean => points.length >= 4 && points.length <= 5
  && points.every(([x, y]) => Math.min(x - b.x0, b.x1 - x) < 0.05 && Math.min(y - b.y0, b.y1 - y) < 0.05);

/** Lettre d'un texte ; un nombre : decalage, en milliemes. */
type Letter = { fontChar: string; width: number; isSpace?: boolean } | number;

/** Place du texte, avancee par ses operateurs ; `letters` rend les contours de chaque lettre, dans le repere de la page. */
class Pen {
  private line: Matrix = [1, 0, 0, 1, 0, 0];
  private at: Matrix = this.line;
  private font = '';
  private size = 1;
  private leading = 0;
  private spacing = 0;
  private words = 0;
  private stretch = 1;
  private rise = 0;
  private readonly page: PDFPageProxy;
  private readonly shapes = new Map<string, Spot[][]>();

  constructor(page: PDFPageProxy) {
    this.page = page;
  }

  private place(m: Matrix): void {
    this.line = m;
    this.at = m;
  }

  private move(x: number, y: number): void {
    this.place(times(this.line, [1, 0, 0, 1, x, y]));
  }

  /** Suit un operateur de texte autre que `showText`. */
  follow(fn: number, args: readonly unknown[] | null): void {
    const [a, b] = (args ?? []) as [number, number];
    if (fn === OPS.beginText) this.place([1, 0, 0, 1, 0, 0]);
    else if (fn === OPS.setFont) [this.font, this.size] = args as [string, number];
    else if (fn === OPS.setTextMatrix) this.place(Array.from((Array.isArray(args?.[0]) || ArrayBuffer.isView(args?.[0]) ? args[0] : args) as number[]) as Matrix);
    else if (fn === OPS.moveText) this.move(a, b);
    else if (fn === OPS.setLeadingMoveText) {
      this.leading = b;
      this.move(a, b);
    } else if (fn === OPS.setLeading) this.leading = -a;
    else if (fn === OPS.nextLine) this.move(0, this.leading);
    else if (fn === OPS.setCharSpacing) this.spacing = a;
    else if (fn === OPS.setWordSpacing) this.words = a;
    else if (fn === OPS.setHScale) this.stretch = a / 100;
    else if (fn === OPS.setTextRise) this.rise = a;
  }

  /** Contours d'une lettre, pour une taille de 1 ; aucun si la police n'en a pas. */
  private shape(letter: string): Spot[][] {
    const id = `${this.font}_path_${letter}`;
    let found = this.shapes.get(id);
    if (!found) {
      const { path } = (this.page.commonObjs.has(id) ? this.page.commonObjs.get(id) : {}) as { path?: ArrayLike<number> };
      found = path ? outlines(path, [1, 0, 0, 1, 0, 0]) : [];
      this.shapes.set(id, found);
    }
    return found;
  }

  letters(run: readonly Letter[], page: Matrix): Spot[][][] {
    const out: Spot[][][] = [];
    for (const x of run) {
      let on = 0;
      if (typeof x === 'number') on = (-x * this.size) / 1000;
      else {
        const m = times(page, times(this.at, [this.size * this.stretch, 0, 0, this.size, 0, this.rise]));
        const drawn = this.shape(x.fontChar);
        if (drawn.length > 0) out.push(drawn.map((c) => c.map(([u, v]): Spot => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]])));
        on = (x.width * this.size) / 1000 + this.spacing + (x.isSpace ? this.words : 0);
      }
      this.at = times(this.at, [1, 0, 0, 1, on * this.stretch, 0]);
    }
    return out;
  }
}

export async function tracedShapes(page: PDFPageProxy): Promise<Traced> {
  const { fnArray, argsArray } = await page.getOperatorList();
  const out: Traced = { tiles: [], lines: [], inks: [] };
  const pen = new Pen(page);
  let now: { at: Matrix; fill: string | undefined; stroke: string | undefined; wide: number } = { at: [1, 0, 0, 1, 0, 0], fill: '#000000', stroke: '#000000', wide: 1 };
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
    else if (fn === OPS.setLineWidth) now.wide = args[0] as number;
    else if (fn === OPS.showText) {
      for (const contours of pen.letters(args[0] as Letter[], now.at)) if (now.fill !== undefined) out.inks.push({ ...boxOf(contours.flat()), colour: now.fill, contours });
    } else if (fn === OPS.constructPath) {
      const [how, [data]] = args as [number, [ArrayLike<number> | null]];
      const filled = FILLS.has(how);
      const tint = filled ? now.fill : STROKES.has(how) ? now.stroke : undefined;
      if (!data || tint === undefined || typeof data.length !== 'number') continue;
      const shut = new Set<Spot[]>();
      const contours = outlines(data, now.at, shut);
      const wide = now.wide * Math.sqrt(Math.abs(now.at[0] * now.at[3] - now.at[1] * now.at[2]));
      if (contours.length > 0) out.inks.push({ ...boxOf(contours.flat()), colour: tint, contours: filled ? contours : contours.map((c) => (shut.has(c) ? [...c, c[0] as Spot] : c)), ...(filled ? (EVEN_ODD.has(how) ? { evenOdd: true } : {}) : { wide }) });
      for (const points of contours) {
        const box = boxOf(points);
        if (filled && square(points, box)) out.tiles.push({ ...box, colour: tint });
        else out.lines.push({ ...box, colour: tint, points: filled ? [...points, points[0] as Spot] : points });
      }
    } else pen.follow(fn, args);
  }
  return out;
}
