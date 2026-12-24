// Fils d'un patron : noms et teintes.

import type { Pattern } from '../model/index.ts';
import { EditRefused } from './refused.ts';

/** Nom du fil d'un patron qui n'en nomme aucun. */
export const MAIN_YARN = 'A';
/** Teinte du fil principal quand un second fil oblige a le nommer. */
const UNDYED = '#ffffff';

/** Patron a un seul fil, sans nom : il s'appelle A dans toutes les pieces. */
function nameMain(p: Pattern, color: string): Pattern {
  return { ...p, yarns: { [MAIN_YARN]: { color, name: 'fil principal' } }, pieces: p.pieces.map((x) => ({ ...x, yarn: MAIN_YARN })) };
}

const unnamed = (p: Pattern): boolean => Object.keys(p.yarns ?? {}).length === 0;

/** Teintes choisies, par nom de fil ; un nom que le patron n'emploie pas est sans effet. */
export function dyeYarns(p: Pattern, dyes: Readonly<Record<string, string>>): Pattern {
  const main = dyes[MAIN_YARN];
  if (unnamed(p)) return main === undefined ? p : nameMain(p, main);
  const yarns = Object.fromEntries(Object.entries(p.yarns ?? {}).map(([k, y]) => [k, { ...y, color: dyes[k] ?? y.color }]));
  return { ...p, yarns };
}

/** Patron ou les fils `wanted` existent : ceux qui manquent sont ajoutes, un nom deja pris garde sa teinte. */
export function withYarns(p: Pattern, wanted: NonNullable<Pattern['yarns']>): Pattern {
  if (Object.keys(wanted).length === 0) return p;
  const named = unnamed(p) ? nameMain(p, UNDYED) : p;
  const missing = Object.entries(wanted).filter(([k]) => !(k in (named.yarns ?? {})));
  return missing.length === 0 ? named : { ...named, yarns: { ...named.yarns, ...Object.fromEntries(missing) } };
}

/** Ajoute un fil ; le premier ajoute nomme aussi le fil principal (A). */
export function addYarn(p: Pattern, color: string): { pattern: Pattern; key: string } {
  const named = unnamed(p) ? nameMain(p, UNDYED) : p;
  const yarns = { ...named.yarns };
  const key = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((k) => !(k in yarns));
  if (key === undefined) throw new EditRefused('26 fils au plus.');
  yarns[key] = { color };
  return { pattern: { ...named, yarns }, key };
}
