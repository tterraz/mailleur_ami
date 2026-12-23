// Patron neuf et fils.

import { FORMAT, VERSION } from '../model/index.ts';
import type { Pattern, Row, RowBlock } from '../model/index.ts';
import { EditRefused } from './refused.ts';

/** Patron en jersey, a modifier ensuite. */
export function newPattern(title: string, stitches: number, rows: number, construction: 'flat' | 'round'): Pattern {
  if (![stitches, rows].every((n) => Number.isInteger(n) && n >= 1)) throw new EditRefused('Nombre de mailles et de rangs : 1 au moins.');
  const row = (st: string): Row => ({ row: [{ st, until: 0 }] });
  const period: Row[] = construction === 'round' ? [row('k')] : [row('k'), row('p')];
  const times = Math.floor(rows / period.length);
  const list: RowBlock[] = times > 1 ? [{ repeat: period, times }] : times === 1 ? [...period] : [];
  if (rows % period.length > 0) list.push(row('k'));
  return { format: FORMAT, version: VERSION, title, pieces: [{ name: '', construction, castOn: { n: stitches }, rows: list }] };
}

/** Nom du fil d'un patron qui n'en nomme aucun. */
export const MAIN_YARN = 'A';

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

/** Ajoute un fil ; le premier ajoute nomme aussi le fil principal (A). */
export function addYarn(p: Pattern, color: string): { pattern: Pattern; key: string } {
  const named = unnamed(p) ? nameMain(p, '#ffffff') : p;
  const yarns = { ...named.yarns };
  const key = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((k) => !(k in yarns));
  if (key === undefined) throw new EditRefused('26 fils au plus.');
  yarns[key] = { color };
  return { pattern: { ...named, yarns }, key };
}
