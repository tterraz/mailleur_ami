// Outils des patrons de base : ouvrages, mesures, points courants.

import { EditRefused } from '../edit/refused.ts';
import type { Item, Join, Piece } from '../model/index.ts';
import type { Style } from './work.ts';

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

/** Un choix qui change les mesures d'une taille : longueur des manches, hauteur du col. Le premier les laisse telles quelles. */
export interface Variant {
  key: string;
  label: string;
  options: { title: string; change: (v: Values) => Values }[];
}

/** Ce qu'un ouvrage donne une fois calcule ; `facts` : ses dimensions en clair, puis ses finitions. */
export interface Made {
  pieces: Piece[];
  joins?: Join[];
  facts: string[];
}

export type Family = 'Accessoires' | 'Pulls et gilets' | 'Chaussettes' | 'Châles et couvertures';

export interface Base {
  id: string;
  title: string;
  family: Family;
  fields: Field[];
  sizes: Size[];
  variants?: Variant[];
  /** Faux pour un ouvrage sans cotes. */
  ribbed: boolean;
  /** Se propose aussi en tricot double. */
  reversible?: true;
  build(v: Values, g: Gauge, style: Style): Made;
}

// ----- Mesures -----

/** Mailles sur `cm`, au plus proche multiple de `by`. */
export const stitches = (g: Gauge, cm: number, by = 1): number => Math.round((cm * g.sts) / 10 / by) * by;
export const rowsIn = (g: Gauge, cm: number, by = 1): number => Math.round((cm * g.rows) / 10 / by) * by;
export const width = (g: Gauge, n: number): string => cm((n * 10) / g.sts);
export const height = (g: Gauge, n: number): string => cm((n * 10) / g.rows);
export const cm = (x: number): string => `${String(half(x)).replace('.', ',')} cm`;
export const half = (x: number): number => Math.round(x * 2) / 2;
export const even = (x: number): number => 2 * Math.round(x / 2);

/** Refuse des mesures qui ne donnent pas d'ouvrage ; le message est montre tel quel. */
export function need(good: boolean, message: string): asserts good {
  if (!good) throw new EditRefused(message);
}

// ----- Points -----

export const some = (st: string, n: number): Item[] => (n > 0 ? [n === 1 ? { st } : { st, n }] : []);
export const upTo = (st: string, until: number, before?: 'marker' | 'gap'): Item => ({ st, until, ...(before ? { before } : {}) });
