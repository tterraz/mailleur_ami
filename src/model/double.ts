// Tricot double (`Piece.double`) : deux epaisseurs a la fois, le dos dans les couleurs inversees. Une maille du patron vaut une
// paire : elle-meme sur l'endroit, et derriere elle la maille du dos, dans l'autre fil.

import type { Pattern } from './pattern.ts';

/** Fil principal de la piece, puis l'autre. */
export type TwoYarns = readonly [string, string];

/** Fil de la maille du dos, derriere une maille tricotee avec `yarn` (absent : le fil principal). */
export function behind([main, other]: TwoYarns, yarn = main): string {
  return yarn === main ? other : main;
}

/** Fils tels que le dos les montre : chaque nom y a la teinte de la maille de derriere. */
export function backYarns(yarns: Pattern['yarns'], two: TwoYarns): Pattern['yarns'] {
  return yarns && Object.fromEntries(Object.entries(yarns).map(([k, y]) => [k, yarns[behind(two, k)] ?? y]));
}
