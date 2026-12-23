// Mailles sous un point ou dans un rectangle du tricot dessine.

import type { Drawing, Spot } from './yarn.ts';

export interface Point {
  x: number;
  y: number;
}

/** Au-dela, en largeurs de maille, un clic est a cote du tricot. */
const REACH = 0.8;

function distance(s: Spot, p: Point): number {
  const [dx, dy] = [s.x1 - s.x0, s.y1 - s.y0];
  const t = Math.min(1, Math.max(0, ((p.x - s.x0) * dx + (p.y - s.y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - s.x0 - t * dx, p.y - s.y0 - t * dy);
}

/** Point tricote le plus proche, parmi ceux que `takes` accepte. */
export function spotAt(d: Drawing, p: Point, takes: (node: number) => boolean = () => true): number | undefined {
  let best: number | undefined;
  let near = REACH;
  for (const s of d.spots) {
    const r = distance(s, p);
    if (r < near && takes(s.node)) [best, near] = [s.node, r];
  }
  return best;
}

/** Points tricotes dont le milieu est dans le rectangle de coins a et b. */
export function spotsIn(d: Drawing, a: Point, b: Point, takes: (node: number) => boolean = () => true): Set<number> {
  const [x0, x1, y0, y1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const out = new Set<number>();
  for (const s of d.spots) {
    const [x, y] = [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2];
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && takes(s.node)) out.add(s.node);
  }
  return out;
}
