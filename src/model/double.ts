// Tricot double (`Piece.double`) : deux epaisseurs a la fois, le dos dans les couleurs inversees. Une maille du patron vaut une
// paire : elle-meme sur l'endroit, et derriere elle la maille du dos, dans l'autre fil. Un motif propre a chaque face demande aussi
// des paires d'un seul fil, ecrites avec son nom deux fois : « B/B », avant puis dos.

import type { Fabric } from './fabric.ts';
import type { Pattern, Yarn } from './pattern.ts';

/** Fil principal de la piece, puis l'autre. */
export type TwoYarns = readonly [string, string];

/** Entre le fil de l'avant et celui du dos. */
const BETWEEN = '/';

/** Fil d'une paire : le nom de celui de l'avant suffit quand le dos est dans l'autre. */
export const pairOf = (front: string, back: string): string => (front === back ? `${front}${BETWEEN}${back}` : front);

/** Fil dont les deux mailles de la paire sont tricotees ; undefined : un par face. */
export function onlyYarn(yarn: string): string | undefined {
  const [front, back] = yarn.split(BETWEEN);
  return back !== undefined && front === back ? front : undefined;
}

/** Fil de la maille de l'avant. */
export const frontOf = (yarn: string): string => onlyYarn(yarn) ?? yarn;

/** Fil de la maille du dos, derriere une maille tricotee avec `yarn` (absent : le fil principal). */
export function behind([main, other]: TwoYarns, yarn = main): string {
  return onlyYarn(yarn) ?? (yarn === main ? other : main);
}

/** Le dos n'est pas partout l'inverse de l'avant : chaque face a son motif. */
export const ownFaces = (f: Fabric): boolean => f.loops.some((l) => l.yarn !== undefined && onlyYarn(l.yarn) !== undefined);

/** Fil d'un patron, ou celui de l'avant d'une paire. */
export function yarnNamed(yarns: Pattern['yarns'], yarn: string): Yarn | undefined {
  return yarns?.[yarn] ?? yarns?.[frontOf(yarn)];
}

/** Fils tels que le dos les montre : chaque nom y a la teinte de la maille de derriere. */
export function backYarns(yarns: Pattern['yarns'], two: TwoYarns): Pattern['yarns'] {
  return yarns && Object.fromEntries(Object.entries(yarns).flatMap(([k, y]) => [[k, yarns[behind(two, k)] ?? y], [pairOf(k, k), y]]));
}

/** Fils nommes dans des rangs, a toute profondeur. */
export function yarnsIn(x: unknown): string[] {
  if (Array.isArray(x)) return x.flatMap(yarnsIn);
  if (typeof x !== 'object' || x === null) return [];
  return Object.entries(x).flatMap(([k, v]) => (k === 'yarn' ? [v as string] : yarnsIn(v)));
}
