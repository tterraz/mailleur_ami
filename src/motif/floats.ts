// Fils flottants d'un motif : dans un rang de jacquard, le fil qui ne sert pas passe derriere les mailles des autres.
// Trop long, il accroche ; il se croise alors avec le fil qui tricote.

import { colorAt } from './motif.ts';
import type { Motif } from './motif.ts';

/** Fil `color` qui passe derriere `length` mailles, a partir de la colonne `x` (de gauche a droite) du rang `y`. */
export interface Float {
  y: number;
  x: number;
  length: number;
  color: number;
}

/** Teintes de chaque rang, du bas vers le haut. */
export function rowColors(m: Motif): number[][] {
  return Array.from({ length: m.height }, (_, y) => [...new Set(m.cells.slice(y * m.width, (y + 1) * m.width))].sort((a, b) => a - b));
}

/** Fils qui passent derriere plus de `limit` mailles ; `repeated` : le motif se suit lui-meme sur la largeur. */
export function longFloats(m: Motif, limit: number, repeated: boolean): Float[] {
  return rowColors(m).flatMap((colors, y) => (colors.length < 2 ? [] : colors.flatMap((color) => {
    const at = Array.from({ length: m.width }, (_, x) => x).filter((x) => colorAt(m, x, y) === color);
    return at.flatMap((x, i): Float[] => {
      const next = at[i + 1] ?? (repeated ? (at[0] as number) + m.width : x + 1);
      const length = next - x - 1;
      return length > limit ? [{ y, x: (x + 1) % m.width, length, color }] : [];
    });
  })));
}
