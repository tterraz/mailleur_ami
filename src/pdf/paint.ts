// Dessine un morceau de page, comme a l'ecran : les symboles traces ou ecrits avec une police se lisent alors comme ceux d'une image.

import { bitmap } from './bitmap.ts';
import type { Bitmap, Box } from './bitmap.ts';
import type { Ink, Spot } from './paths.ts';

type Put = (x: number, y: number) => void;

/** Interieur des contours, ligne par ligne ; coordonnees en pixels, y vers le bas. */
function fill(contours: readonly Spot[][], evenOdd: boolean, width: number, height: number, put: Put): void {
  for (let y = 0; y < height; y++) {
    const at: { x: number; way: number }[] = [];
    for (const c of contours) {
      c.forEach((p, i) => {
        const q = c[(i + 1) % c.length] as Spot;
        if ((p[1] <= y + 0.5) === (q[1] <= y + 0.5)) return;
        at.push({ x: p[0] + ((y + 0.5 - p[1]) / (q[1] - p[1])) * (q[0] - p[0]), way: q[1] > p[1] ? 1 : -1 });
      });
    }
    at.sort((a, b) => a.x - b.x);
    let turns = 0;
    at.forEach(({ x, way }, i) => {
      turns += evenOdd ? 1 : way;
      if (evenOdd ? turns % 2 === 0 : turns === 0) return;
      const end = Math.min(width, (at[i + 1]?.x ?? x) - 0.5);
      for (let k = Math.max(0, Math.ceil(x - 0.5)); k < end; k++) put(k, y);
    });
  }
}

function stroke(contours: readonly Spot[][], wide: number, width: number, height: number, put: Put): void {
  const r = Math.max(0.7, wide / 2);
  for (const c of contours) {
    for (let i = 1; i < c.length; i++) {
      const [p, q] = [c[i - 1] as Spot, c[i] as Spot];
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const long = dx * dx + dy * dy;
      for (let y = Math.max(0, Math.floor(Math.min(p[1], q[1]) - r)); y < Math.min(height, Math.max(p[1], q[1]) + r); y++) {
        for (let x = Math.max(0, Math.floor(Math.min(p[0], q[0]) - r)); x < Math.min(width, Math.max(p[0], q[0]) + r); x++) {
          const [u, v] = [x + 0.5 - p[0], y + 0.5 - p[1]];
          const t = long === 0 ? 0 : Math.min(1, Math.max(0, (u * dx + v * dy) / long));
          if (Math.hypot(u - t * dx, v - t * dy) <= r) put(x, y);
        }
      }
    }
  }
}

/** Fenetre de la page, a `scale` pixels par point. */
export function paint(inks: readonly Ink[], window: Box, scale: number): Bitmap {
  const [width, height] = [Math.round((window.x1 - window.x0) * scale), Math.round((window.y1 - window.y0) * scale)];
  const rgb = new Uint8Array(3 * width * height).fill(255);
  for (const k of inks) {
    const r = (k.wide ?? 0) / 2;
    if (k.x1 + r <= window.x0 || k.x0 - r >= window.x1 || k.y1 + r <= window.y0 || k.y0 - r >= window.y1) continue;
    const tint = [1, 3, 5].map((i) => parseInt(k.colour.slice(i, i + 2), 16));
    const put: Put = (x, y) => rgb.set(tint, 3 * (y * width + x));
    const contours = k.contours.map((c) => c.map(([x, y]): Spot => [(x - window.x0) * scale, (window.y1 - y) * scale]));
    if (k.wide === undefined) fill(contours, k.evenOdd ?? false, width, height, put);
    else stroke(contours, k.wide * scale, width, height, put);
  }
  return bitmap(width, height, rgb, 3);
}
