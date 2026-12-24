// Pose d'un motif sur une piece : quelle maille du diagramme prend quelle teinte, puis le patron colore.

import type { Chart, ChartRow } from '../chart/index.ts';
import { EditRefused, MAIN_YARN, addYarn, dyeYarns, isPaintable, paintStitches } from '../edit/index.ts';
import { stitch } from '../model/index.ts';
import type { Fabric, Pattern } from '../model/index.ts';
import { colorAt } from './motif.ts';
import type { Motif } from './motif.ts';

/** Une fois ; en frise, repete sur la largeur ; partout, repete aussi en hauteur ; ou repete dans la selection. */
export type Layout = 'once' | 'band' | 'all' | 'selection';
export type Align = 'left' | 'centre' | 'right';

export interface Placing {
  layout: Layout;
  /** Premier et dernier rang, tels que numerotes sur le diagramme ; `last` ne sert que partout. */
  first: number;
  last: number;
  align: Align;
  /** Colonne de la premiere maille du motif, a droite ; remplace `align`. */
  column?: number;
  /** Mailles laissees au fil de la piece, de chaque cote d'un motif repete. */
  edge: number;
  /** Laisser de cote les motifs coupes par un bord. */
  complete: boolean;
}

export interface Plan {
  /** Rang de la teinte du motif, par maille de la piece. */
  colors: Map<number, number>;
  warnings: string[];
}

/** Bornes des cases tricotees d'un rang, `edge` mailles en moins de chaque cote. */
interface Bounds {
  from: number;
  to: number;
}

const mod = (a: number, n: number): number => ((a % n) + n) % n;

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

function bounds(row: ChartRow, edge: number, selection?: ReadonlySet<number>): Bounds | undefined {
  const xs = row.cells.flatMap((c, x) => (c.kind === 'stitch' && (!selection || selection.has(c.node)) ? [x] : []));
  const [from, to] = [xs[edge], xs[xs.length - 1 - edge]];
  return from === undefined || to === undefined || to < from ? undefined : { from, to };
}

/** Premier rang tout en jersey, apres les cotes : ou commencer un motif. */
export function plainRow(chart: Chart): number {
  const plain = (r: ChartRow | undefined): boolean => r !== undefined && r.cells.every((c) => c.kind !== 'stitch' || c.symbol === 'k');
  return (chart.rows.find((r, i) => plain(r) && plain(chart.rows[i + 1])) ?? chart.rows[0])?.number ?? 1;
}

/** Mailles que le motif colore. */
export function planMotif(chart: Chart, m: Motif, how: Placing, selection: ReadonlySet<number>): Plan {
  const colors = new Map<number, number>();
  const warnings: string[] = [];
  const once = how.layout === 'once';
  const inside = how.layout === 'selection';
  const picked = chart.rows.flatMap((r, i) => (inside && bounds(r, 0, selection) ? [i] : []));
  const start = inside ? picked[0] ?? -1 : chart.rows.findIndex((r) => r.number === how.first);
  const last = inside ? picked[picked.length - 1] ?? -1 : how.layout === 'all' ? chart.rows.findIndex((r) => r.number === how.last) : start + m.height - 1;
  if (start < 0 || last < start) return { colors, warnings: [inside ? 'Aucune maille choisie sur le diagramme.' : `Rangs de 1 à ${chart.rows.length} sur cette pièce.`] };
  const zone = chart.rows.map((r, i) => (i < start || i > last ? undefined : bounds(r, once || inside ? 0 : how.edge, inside ? selection : undefined)));
  const base = inside
    ? { from: Math.min(...zone.flatMap((z) => z?.from ?? [])), to: Math.max(...zone.flatMap((z) => z?.to ?? [])) } : zone[start];
  if (!base) return { colors, warnings: ['Aucune maille à colorer dans ce rang.'] };
  const wide = base.to - base.from + 1;
  const left = how.column !== undefined ? chart.width - how.column - m.width + 1
    : how.align === 'left' ? base.from : how.align === 'right' ? base.to - m.width + 1 : base.from + Math.floor((once ? wide - m.width : wide % m.width) / 2); // repete : autant de reste des deux cotes

  /** Le motif dont la case (x, rang i) fait partie tient-il en entier ? */
  const fits = new Map<string, boolean>();
  const whole = (x: number, i: number): boolean => {
    const [a, b] = [x - mod(x - left, m.width), i - mod(i - start, m.height)];
    const key = `${a} ${b}`;
    let ok = fits.get(key);
    if (ok === undefined) {
      ok = Array.from({ length: m.height }, (_, k) => zone[b + k]).every((z) => z !== undefined && z.from <= a && z.to >= a + m.width - 1);
      fits.set(key, ok);
    }
    return ok;
  };
  let [lost, unlike] = [0, 0];
  zone.forEach((z, i) => {
    const cells = chart.rows[i]?.cells ?? [];
    if (once && i >= start && i <= last) for (let k = 0; k < m.width; k++) if (cells[left + k]?.kind !== 'stitch' && colorAt(m, k, i - start) !== 0) lost++;
    if (!z) return;
    for (let x = z.from; x <= z.to; x++) {
      const c = cells[x];
      if (c?.kind !== 'stitch' || c.part !== 0 || (inside && !selection.has(c.node))) continue;
      if (once ? x < left || x >= left + m.width : how.complete && !whole(x, i)) continue;
      const color = colorAt(m, mod(x - left, m.width), mod(i - start, m.height));
      if (!isPaintable(c.symbol)) {
        if (color !== 0) lost++;
        continue;
      }
      if (color !== 0 && stitch(c.symbol)?.outputs.some((o) => o.kind === 'purl')) unlike++;
      colors.set(c.node, color);
    }
  });
  if (once && last >= chart.rows.length) for (let y = chart.rows.length - start; y < m.height; y++) for (let x = 0; x < m.width; x++) if (colorAt(m, x, y) !== 0) lost++;
  if (lost > 0) warnings.push(`${plural(lost, 'maille')} du motif ${lost > 1 ? 'tombent' : 'tombe'} hors de la pièce, ou sur une maille rabattue, glissée ou en attente.`);
  if (unlike > 0) warnings.push(`${plural(unlike, 'maille')} de couleur ${unlike > 1 ? 'sont' : 'est'} à l'envers : le dessin y sera moins net.`);
  if (chart.construction === 'round' && (how.layout === 'band' || how.layout === 'all') && !how.complete) {
    const rest = (wide + 2 * how.edge) % m.width;
    if (rest !== 0) warnings.push(`Tour de ${wide + 2 * how.edge} m. : le motif de ${m.width} m. n'y tombe pas juste, il en reste ${rest} au raccord.`);
  }
  return { colors, warnings };
}

/** Fil du patron pour chaque teinte du motif : le meme s'il existe deja, sinon un nouveau. Le fond garde le fil de la piece. */
function yarnsFor(p: Pattern, piece: number, m: Motif, used: ReadonlySet<number>): { pattern: Pattern; keys: (string | undefined)[] } {
  let pattern = Object.keys(p.yarns ?? {}).length === 0 ? dyeYarns(p, { [MAIN_YARN]: m.colors[0] as string }) : p;
  const main = pattern.pieces[piece]?.yarn;
  const keys = m.colors.map((color, i) => {
    if (i === 0 || !used.has(i)) return undefined;
    const known = Object.entries(pattern.yarns ?? {}).find(([k, y]) => k !== main && y.color.toLowerCase() === color.toLowerCase());
    if (known) return known[0];
    const added = addYarn(pattern, color);
    ({ pattern } = added);
    return added.key;
  });
  return { pattern, keys };
}

/** Patron ou la piece `piece` porte le motif, d'apres `plan`. Un patron sans fil nomme prend le fond du motif. */
export function placeMotif(p: Pattern, f: Fabric, piece: number, m: Motif, plan: Plan): Pattern {
  if (![...plan.colors.values()].some((c) => c !== 0)) throw new EditRefused(plan.warnings[0] ?? 'Le motif est vide : rien à poser.');
  const { pattern, keys } = yarnsFor(p, piece, m, new Set(plan.colors.values()));
  return paintStitches(pattern, f, new Map([...plan.colors].map(([node, c]) => [node, keys[c]])));
}
