// Cases d'une page, d'apres ses traits : diagramme au contour quelconque, ou case isolee d'une legende.

import type { Box } from './bitmap.ts';
import { comb } from './grid.ts';
import { square } from './paths.ts';
import type { Ink, Spot } from './paths.ts';

/** Trait droit : sa place, et ou il va. */
interface Rule {
  at: number;
  from: number;
  to: number;
}

interface Rules {
  across: Rule[];
  up: Rule[];
}

export interface LatticeCell {
  /** Colonne de gauche, et cases reunies par un symbole large. */
  at: number;
  cells: number;
}

export interface Lattice {
  /** Abscisses des traits, de gauche a droite ; ordonnees, de bas en haut. */
  xs: number[];
  ys: number[];
  /** Cases de chaque rang, de bas en haut. */
  rows: LatticeCell[][];
}

/** Trait, au moins ; rectangle plus fin : un trait ; ecart entre deux traits qui n'en font qu'un, ou se touchent (points). */
const [SHORT, THIN, SAME, TOUCH] = [3, 1.7, 0.6, 0.9];
/** Traits d'un seul tenant, au plus : au-dela, un dessin. */
const MOST = 400;

const saturated = (colour: string): boolean => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)) as [number, number, number];
  return Math.max(r, g, b) - Math.min(r, g, b) > 90;
};

/** Traits droits, tels qu'ils sont traces ; `coloured` : ceux de couleur seulement. */
export function rulesOf(inks: readonly Ink[], coloured = false): Rules {
  const out: Rules = { across: [], up: [] };
  const add = ([ax, ay]: Spot, [bx, by]: Spot): void => {
    if (Math.abs(ay - by) < 0.1 && Math.abs(ax - bx) >= SHORT) out.across.push({ at: (ay + by) / 2, from: Math.min(ax, bx), to: Math.max(ax, bx) });
    if (Math.abs(ax - bx) < 0.1 && Math.abs(ay - by) >= SHORT) out.up.push({ at: (ax + bx) / 2, from: Math.min(ay, by), to: Math.max(ay, by) });
  };
  for (const k of inks) {
    if (coloured && !saturated(k.colour)) continue;
    if (k.wide !== undefined) {
      for (const c of k.contours) for (let i = 1; i < c.length; i++) add(c[i - 1] as Spot, c[i] as Spot);
      continue;
    }
    if (/^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/.test(k.colour)) continue; // fond
    for (const c of k.contours) {
      if (c.length < 4 || c.length > 5) continue;
      const [xs, ys] = [c.map((p) => p[0]), c.map((p) => p[1])];
      const b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      if (!square(c, b)) continue;
      const [w, h, x, y] = [b.x1 - b.x0, b.y1 - b.y0, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
      if (h < THIN) add([b.x0, y], [b.x1, y]);
      else if (w < THIN) add([x, b.y0], [x, b.y1]);
      else c.forEach((p, i) => add(p, c[(i + 1) % c.length] as Spot));
    }
  }
  return out;
}

/** Reunit les traits qui se prolongent ; ranges par place. */
function joined(rules: readonly Rule[]): Rule[] {
  const sorted = [...rules].sort((a, b) => a.at - b.at);
  const out: Rule[] = [];
  for (let i = 0; i < sorted.length;) {
    const start = (sorted[i] as Rule).at;
    const line: Rule[] = [];
    for (; i < sorted.length && (sorted[i] as Rule).at - start <= SAME; i++) line.push(sorted[i] as Rule);
    let [now, weight]: [Rule | undefined, number] = [undefined, 0];
    for (const r of line.sort((a, b) => a.from - b.from)) {
      const long = r.to - r.from;
      if (now && r.from <= now.to + SAME) {
        now.at = (now.at * weight + r.at * long) / (weight + long);
        now.to = Math.max(now.to, r.to);
        weight += long;
      } else {
        [now, weight] = [{ ...r }, long];
        out.push(now);
      }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

const meets = (a: Rule, b: Rule): boolean => b.at >= a.from - TOUCH && b.at <= a.to + TOUCH && a.at >= b.from - TOUCH && a.at <= b.to + TOUCH;

/** Traits dont les deux bouts en touchent d'autres : un tiret dans une case, une lettre ou une cote n'en sont pas. */
function framed({ across, up }: Rules): Rules {
  // `others` est range par place (`joined`) : seuls les voisins de chaque bout sont regardes
  const held = (rules: Rule[], others: readonly Rule[]): Rule[] => rules.filter((r) => [r.from, r.to].every((end) => {
    let [low, high] = [0, others.length];
    while (low < high) {
      const mid = (low + high) >> 1;
      if ((others[mid] as Rule).at < end - TOUCH) low = mid + 1;
      else high = mid;
    }
    for (let i = low; i < others.length && (others[i] as Rule).at <= end + TOUCH; i++) if (meets(r, others[i] as Rule)) return true;
    return false;
  }));
  let now = { across, up };
  for (let k = 0; k < 3; k++) {
    now = { across: held(now.across, now.up), up: now.up };
    now = { across: now.across, up: held(now.up, now.across) };
  }
  return now;
}

/** Groupes de traits qui se touchent. */
function groups({ across, up }: Rules): Rules[] {
  const left = { across: new Set(across), up: new Set(up) };
  const out: Rules[] = [];
  for (const seed of across) {
    if (!left.across.delete(seed)) continue;
    const g: Rules = { across: [seed], up: [] };
    for (let [i, j] = [0, 0]; i < g.across.length || j < g.up.length;) {
      const [rule, side] = i < g.across.length ? [g.across[i++] as Rule, 'up' as const] : [g.up[j++] as Rule, 'across' as const];
      for (const o of left[side]) {
        if (!meets(rule, o)) continue;
        left[side].delete(o);
        g[side].push(o);
      }
    }
    out.push(g);
  }
  return out;
}

/** Vrai si des traits a la place `at` couvrent presque tout l'intervalle. */
export function covered(rules: readonly Rule[], at: number, from: number, to: number, slack: number): boolean {
  let [reach, seen] = [from, 0];
  for (const r of rules.filter((x) => Math.abs(x.at - at) <= slack && x.to > from && x.from < to).sort((a, b) => a.from - b.from)) {
    const [a, b] = [Math.max(reach, r.from), Math.min(to, r.to)];
    if (b > a) [seen, reach] = [seen + b - a, b];
  }
  return seen > 0.75 * (to - from);
}

/** Places distinctes des traits. */
function places(rules: readonly Rule[]): number[] {
  const out: number[] = [];
  for (const at of rules.map((r) => r.at).sort((a, b) => a - b)) if (out.length === 0 || at - (out[out.length - 1] as number) > TOUCH) out.push(at);
  return out;
}

function cellsOf(g: Rules, xs: number[], ys: number[]): Lattice {
  const slack = 0.15 * Math.min((xs[1] as number) - (xs[0] as number), (ys[1] as number) - (ys[0] as number));
  const rows = ys.slice(1).map((y1, r) => {
    const y0 = ys[r] as number;
    const wall = xs.map((x) => covered(g.up, x, y0, y1, slack));
    const roofed = xs.slice(1).map((x1, c) => [y0, y1].every((y) => covered(g.across, y, xs[c] as number, x1, slack)));
    const row: LatticeCell[] = [];
    for (let c = 0; c < xs.length - 1; c++) {
      if (!wall[c]) continue;
      let end = c;
      while (end < xs.length - 1 && roofed[end] && !wall[end + 1]) end++;
      if (!roofed[end] || !wall[end + 1]) continue;
      row.push({ at: c, cells: end - c + 1 });
      c = end;
    }
    return row;
  });
  // un crochet « Repeat » accroche a la grille : une seule case, large, en bas ou en haut
  const hook = (row: LatticeCell[] | undefined): boolean => rows.length > 2 && (row?.length === 0 || (row?.length === 1 && (row[0] as LatticeCell).cells > 1));
  const [from, to] = [hook(rows[0]) ? 1 : 0, hook(rows[rows.length - 1]) ? rows.length - 1 : rows.length];
  return { xs, ys: ys.slice(from, to + 1), rows: rows.slice(from, to) };
}

/** Grilles de la page, et cases seules ou en colonne (legende). */
export function latticesOf(inks: readonly Ink[]): { charts: Lattice[]; boxes: Box[] } {
  const all = rulesOf(inks);
  const charts: Lattice[] = [];
  const boxes: Box[] = [];
  for (const g of groups(framed({ across: joined(all.across), up: joined(all.up) }))) {
    const [xs, ys] = [places(g.up), places(g.across)];
    if (xs.length < 2 || ys.length < 2 || xs.length > MOST || ys.length > MOST) continue;
    if (xs.length > 3 && ys.length > 2) {
      const [cx, cy] = [xs, ys].map((at) => comb(at.map((x) => 10 * x)).map((x) => x / 10)) as [number[], number[]];
      if (cx.length < 3 || cy.length < 3) continue;
      const wide = ((cx[cx.length - 1] as number) - (cx[0] as number)) / (cx.length - 1);
      const high = ((cy[cy.length - 1] as number) - (cy[0] as number)) / (cy.length - 1);
      // des cases a peu pres carrees : un tableau de tailles n'en a pas
      if (Math.min(wide, high) < 4 || Math.max(wide, high) > 45 || wide / high > 2 || high / wide > 2) continue;
      charts.push(cellsOf(g, cx, cy));
    } else {
      const { rows } = cellsOf(g, xs, ys);
      rows.forEach((row, r) => row.forEach((c) => boxes.push({ x0: xs[c.at] as number, x1: xs[c.at + c.cells] as number, y0: ys[r] as number, y1: ys[r + 1] as number })));
    }
  }
  // dans l'ordre de lecture de la page
  const [top, left] = [(l: Lattice): number => l.ys[l.ys.length - 1] as number, (l: Lattice): number => l.xs[0] as number];
  return { charts: charts.sort((a, b) => top(b) - top(a) || left(a) - left(b)), boxes };
}
