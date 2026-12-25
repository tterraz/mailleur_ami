// Images d'une page de PDF et leur place ; seules celles assez grandes pour un diagramme sont decodees en gris.

import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { bitmap, mostlyPaper } from './bitmap.ts';
import type { Bitmap, Box } from './bitmap.ts';

export interface PlacedImage {
  image: Bitmap;
  /** En points, origine en bas a gauche de la page : `y0` en bas. */
  box: Box;
}

/** Cote d'une image, au moins (pixels). */
const SMALLEST = 150;

export type Matrix = [number, number, number, number, number, number];
export const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

interface Decoded {
  width: number;
  height: number;
  data?: Uint8Array | Uint8ClampedArray;
}

export async function pageImages(page: PDFPageProxy): Promise<PlacedImage[]> {
  const { fnArray, argsArray } = await page.getOperatorList();
  const out: PlacedImage[] = [];
  let at: Matrix = [1, 0, 0, 1, 0, 0];
  const saved: Matrix[] = [];
  for (const [i, fn] of fnArray.entries()) {
    const args = argsArray[i] as unknown[];
    if (fn === OPS.save) saved.push(at);
    else if (fn === OPS.restore) at = saved.pop() ?? at;
    else if (fn === OPS.transform) at = times(at, Array.from(args as number[]) as Matrix);
    else if (fn === OPS.paintFormXObjectBegin) {
      saved.push(at);
      if (args[0]) at = times(at, Array.from(args[0] as number[]) as Matrix);
    } else if (fn === OPS.paintFormXObjectEnd) at = saved.pop() ?? at;
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      const [first] = args;
      const o = (typeof first === 'string' ? await new Promise((done) => { (first.startsWith('g_') ? page.commonObjs : page.objs).get(first, done); }) : first) as Decoded | null;
      if (!o?.data || o.width < SMALLEST || o.height < SMALLEST) continue;
      const channels = o.data.length / (o.width * o.height);
      if ((channels !== 1 && channels !== 3 && channels !== 4) || !mostlyPaper(o.data, channels)) continue;
      const [a, b, , d, e, f] = at;
      if (Math.abs(b) > 0.01 * Math.abs(a) || a <= 0 || d <= 0) continue; // tournee ou retournee
      out.push({ image: bitmap(o.width, o.height, o.data, channels), box: { x0: e, x1: e + a, y0: f, y1: f + d } });
    }
  }
  return out;
}
