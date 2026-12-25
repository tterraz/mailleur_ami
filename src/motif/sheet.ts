// Motif colle depuis un tableur (Google Sheets) : une case, une maille. La couleur de fond des cases compte ; dans une grille sans
// couleur, chaque lettre ou symbole en devient une.

import { EditRefused } from '../edit/index.ts';
import { MAX_COLORS, MAX_SIDE } from './motif.ts';
import type { Motif } from './motif.ts';

export interface SheetCell {
  /** Fond, « #rrggbb » ; absent : sans couleur, donc blanc. */
  fill?: string;
  text: string;
}

const WHITE = '#ffffff';
/** Teintes donnees aux lettres, le fond d'abord. */
const LETTERS = ['#f4ead5', '#23405f', '#b03a48', '#d9a441', '#4f7f5b', '#7a5c8e', '#c97b4a', '#6b6b6b'];

/** « rgb(1, 2, 3) » ou « #010203 » en « #010203 » ; undefined si la couleur manque ou est transparente. */
export function sheetColor(css: string): string | undefined {
  if (/^#[0-9a-f]{6}$/i.test(css)) return css.toLowerCase();
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(css);
  return m && Number(m[4] ?? 1) > 0 ? `#${m.slice(1, 4).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}` : undefined;
}

/** Vrai pour une rangee qui ne fait que numeroter les mailles ou les rangs. */
const numbering = (cells: readonly SheetCell[]): boolean => cells.some((c) => c.text !== '')
  && cells.every((c) => (c.fill ?? WHITE) === WHITE && /^\d*$/.test(c.text));

/** Grille sans les numeros de ses bords. */
function drawn(rows: readonly (readonly SheetCell[])[]): SheetCell[][] {
  let out = rows.map((r) => [...r]);
  if (out.length > 1 && numbering(out[0] ?? [])) out = out.slice(1);
  if (out.length > 1 && numbering(out[out.length - 1] ?? [])) out = out.slice(0, -1);
  const column = (x: number): SheetCell[] => out.map((r) => r[x] as SheetCell);
  if ((out[0]?.length ?? 0) > 1 && numbering(column(0))) out = out.map((r) => r.slice(1));
  if ((out[0]?.length ?? 0) > 1 && numbering(column((out[0]?.length ?? 0) - 1))) out = out.map((r) => r.slice(0, -1));
  return out;
}

const most = (values: readonly string[]): string => {
  const count = new Map<string, number>();
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
};

/** Motif d'une grille de cases, rang du haut d'abord ; le fond est la couleur la plus presente au bord. */
export function sheetMotif(cells: readonly (readonly SheetCell[])[], name: string): Motif {
  const widest = Math.max(0, ...cells.map((r) => r.length));
  const full = cells.map((r) => Array.from({ length: widest }, (_, x): SheetCell => r[x] ?? { text: '' }));
  const filled = full.some((r) => r.some((c) => (c.fill ?? WHITE) !== WHITE));
  // sans couleur, un chiffre peut etre un dessin : rien n'est retire
  const rows = (filled ? drawn(full) : full).map((r) => r.map((c) => (filled ? c.fill ?? WHITE : c.text)));
  const [width, height] = [rows[0]?.length ?? 0, rows.length];
  if (width > MAX_SIDE || height > MAX_SIDE) throw new EditRefused(`Grille de ${width} × ${height} cases : un motif a ${MAX_SIDE} mailles et ${MAX_SIDE} rangs au plus.`);
  const all = rows.flat();
  const kinds = new Set(all);
  if (kinds.size < 2) throw new EditRefused('Grille collée d\'une seule couleur : pas de motif à reprendre.');
  if (kinds.size > MAX_COLORS) throw new EditRefused(`${kinds.size} ${filled ? 'couleurs' : 'textes différents'} dans cette grille : un motif a ${MAX_COLORS} couleurs au plus.`);
  const ground = most(rows.flatMap((r, y) => r.filter((_, x) => y === 0 || y === height - 1 || x === 0 || x === width - 1)));
  const order = [ground, ...[...kinds].filter((k) => k !== ground)];
  return { name, width, height, colors: filled ? order : LETTERS.slice(0, order.length), cells: [...rows].reverse().flatMap((r) => r.map((k) => order.indexOf(k))) };
}
