// Outils des patrons de base : echantillon, mesures, rangs courants, modifications reparties.

import type { Item, Join, Piece, Row, RowBlock } from '../model/index.ts';
import { EditRefused } from '../edit/refused.ts';

/** Mailles et rangs pour 10 cm. */
export interface Gauge {
  sts: number;
  rows: number;
}

export type Values = Record<string, number>;

/** Une mesure demandee, en centimetres. */
export interface Field {
  key: string;
  label: string;
  min: number;
  max: number;
}

/** Une taille ; son nom sans virgule, trait d'union ni barre, que le texte relu prendrait pour une liste de tailles. */
export interface Size {
  name: string;
  values: Values;
}

/** Ce qu'un ouvrage donne une fois calcule ; `facts` : ses dimensions en clair, puis ses finitions. */
export interface Made {
  pieces: Piece[];
  joins?: Join[];
  facts: string[];
}

export interface Base {
  id: string;
  title: string;
  fields: Field[];
  sizes: Size[];
  build(v: Values, g: Gauge): Made;
}

// ----- Mesures -----

/** Mailles sur `cm`, au plus proche multiple de `by`. */
export const stitches = (g: Gauge, cm: number, by = 1): number => Math.round((cm * g.sts) / 10 / by) * by;
export const rowsIn = (g: Gauge, cm: number, by = 1): number => Math.round((cm * g.rows) / 10 / by) * by;
export const width = (g: Gauge, n: number): string => cm((n * 10) / g.sts);
export const height = (g: Gauge, n: number): string => cm((n * 10) / g.rows);
export const cm = (x: number): string => `${String(Math.round(x * 2) / 2).replace('.', ',')} cm`;

/** Refuse des mesures qui ne donnent pas d'ouvrage ; le message est montre tel quel. */
export function need(good: boolean, message: string): asserts good {
  if (!good) throw new EditRefused(message);
}

// ----- Rangs -----

export const some = (st: string, n: number): Item[] => (n > 0 ? [n === 1 ? { st } : { st, n }] : []);
export const upTo = (st: string, until: number, before?: 'marker' | 'gap'): Item => ({ st, until, ...(before ? { before } : {}) });
export const plain = (st = 'k'): Row => ({ row: [upTo(st, 0)] });
export const rib = (): Row => ({ row: [{ rep: [{ st: 'k', n: 2 }, { st: 'p', n: 2 }], until: 0 }] });
export const PM: Item = { st: 'pm' };
export const SM: Item = { st: 'sm' };

/** Les memes rangs `n` fois. */
export const again = (rows: RowBlock[], n: number): RowBlock[] => (n <= 0 ? [] : n === 1 ? rows : [{ repeat: rows, times: n }]);
export const bindOff = (): Row => ({ row: [upTo('bo', 0)] });

export const countRows = (blocks: readonly RowBlock[]): number =>
  blocks.reduce((t, b) => t + ('repeat' in b ? b.times * countRows(b.repeat) : 1), 0);

/**
 * `events`, chacun au dernier de ses rangs, repartis sur `total` rangs ; les ecarts les plus longs d'abord. Une suite qui
 * alterne deux evenements s'ecrit comme une repetition.
 */
export function spread(events: readonly Row[], total: number, between: () => Row = plain): RowBlock[] {
  const n = events.length;
  if (n === 0) return again([between()], total);
  const gap = Math.floor(total / n);
  need(gap >= 1, `Pas assez de rangs : ${total} pour ${n} modifications.`);
  const long = total % n;
  const units = events.map((row, i) => [...again([between()], gap - 1 + (i < long ? 1 : 0)), row]);
  const same = (i: number, j: number): boolean => JSON.stringify(units[i]) === JSON.stringify(units[j]);
  const out: RowBlock[] = [];
  for (let i = 0; i < n;) {
    const runs = [1, 2].map((period) => {
      let k = i + period;
      while (k < n && same(k, k - period)) k++;
      return { period, times: Math.floor((k - i) / period) };
    });
    const best = runs.reduce((a, b) => (b.times > 1 && b.period * b.times > a.period * a.times ? b : a));
    out.push(...again(units.slice(i, i + best.period).flat(), best.times));
    i += best.period * best.times;
  }
  return out;
}
