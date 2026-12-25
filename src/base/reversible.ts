// Ouvrage neuf en tricot double : deux fils, toutes les pieces a deux epaisseurs. Les motifs se posent ensuite.

import { MAIN_YARN, makeDouble } from '../edit/index.ts';
import type { Pattern } from '../model/index.ts';

/** Couleur du fil principal d'un ouvrage a deux fils. */
export const MAIN = '#e4d5b7';
const OTHER = 'B';

export function reversible(p: Pattern, color: string): Pattern {
  const two: Pattern = { ...p, yarns: { [MAIN_YARN]: { color: MAIN, name: 'fil principal' }, [OTHER]: { color, name: 'second fil' } }, pieces: p.pieces.map((x) => ({ ...x, yarn: MAIN_YARN })) };
  return p.pieces.reduce((q, _, i) => makeDouble(q, i, OTHER), two);
}
