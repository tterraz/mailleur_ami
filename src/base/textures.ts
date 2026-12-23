// Points proposes : une petite grille vue de l'endroit, de droite a gauche, qui se repete en largeur et en hauteur.

import { stitch } from '../model/index.ts';

type Motif = readonly string[];

export interface Texture {
  id: string;
  title: string;
  /** Rangs qui se repetent. */
  rows: readonly Motif[];
  /** Mailles de plus qu'un nombre entier de motifs, a plat, pour finir comme on commence. */
  rest?: number;
}

/** Motif en mailles endroit et envers, une lettre par maille. */
const kp = (letters: string): Motif => [...letters];
const times = (n: number, m: Motif): Motif[] => Array.from({ length: n }, () => m);

export const JERSEY: Texture = { id: 'jersey', title: 'Jersey', rows: [['k']] };
export const GARTER: Texture = { id: 'garter', title: 'Point mousse', rows: [['k'], ['p']] };
export const RIB1: Texture = { id: 'rib1', title: 'Côtes 1/1', rows: [kp('kp')], rest: 1 };
export const RIB2: Texture = { id: 'rib2', title: 'Côtes 2/2', rows: [kp('kkpp')], rest: 2 };
export const RIBS: readonly Texture[] = [RIB2, RIB1];
export const TEXTURES: readonly Texture[] = [
  JERSEY, GARTER, RIB1, RIB2,
  { id: 'fisherman', title: 'Côtes anglaises', rows: [['k1b', 'p'], ['k', 'p1b']], rest: 1 },
  { id: 'seed', title: 'Point de riz', rows: [kp('kp'), kp('pk')] },
  { id: 'moss', title: 'Point de blé', rows: [...times(2, kp('kp')), ...times(2, kp('pk'))] },
  { id: 'moss2', title: 'Point de blé double', rows: [...times(2, kp('kkpp')), ...times(2, kp('ppkk'))], rest: 2 },
  { id: 'check', title: 'Damier', rows: [...times(6, kp('kkkkpppp')), ...times(6, kp('ppppkkkk'))], rest: 4 },
  { id: 'bee', title: 'Point d\'abeille', rows: [['k1b', 'k'], ['p'], ['k', 'k1b'], ['p']] },
];

export const mod = (a: number, b: number): number => ((a % b) + b) % b;

/** Largeur du motif, en mailles. */
export const motifWidth = (t: Texture): number => Math.max(...t.rows.map((r) => r.length));

/** Maille du rang `i`, colonne `c` ; les deux peuvent etre negatifs. */
export function cell(t: Texture, i: number, c: number): string {
  const row = t.rows[mod(i, t.rows.length)] as Motif;
  return row[mod(c, row.length)] as string;
}

/** Maille simple a la place d'une maille double. */
export const single = (st: string): string => (stitch(st)?.outputs[0]?.below ? st.slice(0, 1) : st);

/** Colonne de depart qui met un axe du motif au milieu de `n` mailles. */
export function centred(t: Texture, n: number): number {
  const w = motifWidth(t);
  return w < 4 ? 0 : mod(w / 4 - Math.floor(n / 2), w);
}

/** Nombre de mailles le plus proche de `n` qui fait finir le point comme il commence, a plat. */
export function balanced(t: Texture, n: number): number {
  const { rest } = t;
  if (rest === undefined) return n;
  const w = motifWidth(t);
  return Math.max(1, Math.round((n - rest) / w)) * w + rest;
}

/** Rangs au bout desquels le motif se retrouve, decale de `shift` mailles (un damier : la moitie de ses rangs). */
export function period(t: Texture): { rows: number; shift: number } {
  const [half, w] = [t.rows.length / 2, motifWidth(t)];
  const again = Number.isInteger(half) && w % 2 === 0
    && t.rows.every((r, i) => r.every((_, c) => cell(t, i + half, c) === cell(t, i, c + w / 2)));
  return again ? { rows: half, shift: w / 2 } : { rows: t.rows.length, shift: 0 };
}
