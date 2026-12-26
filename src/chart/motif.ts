// Motif seul : une repetition du dessin, au lieu de la piece entiere. Le motif se cherche dans les mailles, pas dans le texte : les
// couleurs d'abord (jacquard, intarsia), sinon le point, d'apres les cadres de repetition.

import type { Cell, Chart, ChartRow } from './layout.ts';
import type { ChartPart } from './svg.ts';

/** Rangs unis au plus entre deux parties d'un meme dessin. */
const GAP = 4;
/** Part des mailles qui retombent sur les memes d'une repetition a l'autre : les bords et les diminutions s'en ecartent. */
const SAME = 0.95;
/** Part du dessin que la repetition en hauteur explique au moins. */
const EXPLAINED = 0.75;

/** Part de cases sans maille au plus : au-dela, ce sont des diminutions ou des augmentations, pas un motif. */
const HOLES = 0.25;

const look = (c: Cell | undefined): string => (c?.kind === 'stitch' ? `${c.symbol} ${c.yarn ?? ''}` : '');
const yarnOf = (c: Cell): string | undefined => (c.kind === 'stitch' ? c.yarn ?? '' : undefined);
const area = (p: ChartPart): number => (p.x1 - p.x0 + 1) * (p.r1 - p.r0 + 1);

/** Hauteur d'une repetition a partir du rang `from`, sur les colonnes donnees ; undefined si les `rows` rangs du dessin ne se repetent pas. */
function tall(chart: Chart, from: number, rows: number, x0: number, x1: number): number | undefined {
  const lines = chart.rows.slice(from).map((r) => r.cells.slice(x0, x1 + 1).map(look).join('|'));
  let best = { height: 0, covers: 0 };
  for (let p = 1; 2 * p <= lines.length; p++) {
    let i = 0;
    while (i + p < lines.length && lines[i] === lines[i + p]) i++;
    if (i >= p && i + p > best.covers) best = { height: p, covers: i + p };
  }
  return best.covers >= EXPLAINED * rows ? best.height : undefined;
}

/** Largeur d'une repetition dans ces rangs, d'apres leurs mailles colorees ; undefined : le dessin n'y est qu'une fois. */
function wide(rows: readonly ChartRow[], width: number, ground: string): number | undefined {
  const lines = rows.map((r) => r.cells.map(yarnOf));
  for (let w = 1; 2 * w <= width; w++) {
    let [same, all] = [0, 0];
    for (const line of lines) {
      for (let x = 0; x + w < width; x++) {
        const [a, b] = [line[x], line[x + w]];
        if (a === undefined || b === undefined || (a === ground && b === ground)) continue;
        all++;
        if (a === b) same++;
      }
    }
    if (all > 0 && same >= SAME * all) return w;
  }
  return undefined;
}

/** Suites de rangs a plusieurs couleurs, un petit intervalle uni compris ; un rang uni d'une autre couleur que le fond prolonge le dessin. */
function colored(chart: Chart, ground: string): [number, number][] {
  const out: { r0: number; r1: number; mixed: boolean }[] = [];
  chart.rows.forEach((r, i) => {
    const yarns = new Set(r.cells.flatMap((c) => yarnOf(c) ?? []));
    const mixed = yarns.size > 1;
    if (!mixed && (yarns.size === 0 || yarns.has(ground))) return;
    const last = out[out.length - 1];
    if (last && i - last.r1 <= GAP + 1) Object.assign(last, { r1: i, mixed: last.mixed || mixed });
    else out.push({ r0: i, r1: i, mixed });
  });
  return out.filter((b) => b.mixed).map((b) => [b.r0, b.r1]);
}

/** Fil le plus employe. */
function groundOf(chart: Chart): string {
  const counts = new Map<string, number>();
  for (const { cells } of chart.rows) for (const c of cells) { const y = yarnOf(c); if (y !== undefined) counts.set(y, (counts.get(y) ?? 0) + 1); }
  return [...counts].reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0])[0];
}

/** Une repetition du dessin en couleurs de ces rangs ; le dessin entier s'il n'y est qu'une fois. */
function colorMotif(chart: Chart, ground: string, [r0, r1]: readonly [number, number]): ChartPart {
  const rows = chart.rows.slice(r0, r1 + 1);
  const { width } = chart;
  const drawn = (r: ChartRow, x: number): boolean => { const c = r.cells[x]; return c?.kind === 'stitch' && yarnOf(c) !== ground; };
  // Les rangs les plus larges : au-dessus de diminutions, les repetitions ne tombent plus sur les memes colonnes
  const size = (r: ChartRow): number => r.cells.filter((c) => c.kind === 'stitch').length;
  const most = Math.max(...rows.map(size));
  const w = wide(rows.filter((r) => size(r) === most), width, ground);
  const inked = Array.from({ length: width }, (_, x) => x).filter((x) => rows.some((r) => drawn(r, x)));
  const [x0, x1] = [inked[0]!, inked[inked.length - 1]!];
  if (w !== undefined) {
    // Coupe entre deux colonnes ou le moins de mailles colorees se touchent, toutes repetitions ensemble
    const touching = Array.from({ length: w }, () => 0);
    for (let x = 0; x + 1 < width; x++) touching[x % w]! += rows.filter((r) => drawn(r, x) && drawn(r, x + 1)).length;
    const phases = touching.map((n, p) => ({ n, right: width - 1 - ((width - 1 - p) % w) })).sort((a, b) => a.n - b.n || b.right - a.right);
    // La repetition la plus a droite sans case vide, et pareille a sa voisine
    let best: { part: ChartPart; flaws: number } | undefined;
    for (let x = phases[0]!.right; x - w >= -1 && best?.flaws !== 0; x -= w) {
      const part = high(chart, x - w + 1, x, r0, r1);
      const flaws = 10 * empty(chart, part) + unlike(chart, part);
      if (!best || flaws < best.flaws) best = { part, flaws };
    }
    if (best) return best.part;
  }
  return high(chart, x0, x1, r0, r1);
}

/** Ces colonnes, sur la hauteur d'une repetition, ou de tout le dessin. */
function high(chart: Chart, x0: number, x1: number, r0: number, r1: number): ChartPart {
  const height = tall(chart, r0, r1 - r0 + 1, x0, x1);
  return { x0, x1, r0, r1: height === undefined ? r1 : r0 + height - 1 };
}

/** Cases sans maille. */
const empty = (chart: Chart, { x0, x1, r0, r1 }: ChartPart): number =>
  chart.rows.slice(r0, r1 + 1).reduce((t, r) => t + r.cells.slice(x0, x1 + 1).filter((c) => c.kind !== 'stitch').length, 0);

/** Mailles qui different de la repetition d'a cote. */
function unlike(chart: Chart, { x0, x1, r0, r1 }: ChartPart): number {
  const w = x1 - x0 + 1;
  if (x0 < w) return 0;
  return chart.rows.slice(r0, r1 + 1).reduce((t, { cells }) => t + cells.slice(x0, x1 + 1).filter((c, k) => look(c) !== look(cells[x0 + k - w])).length, 0);
}

/** Une repetition du point d'un cadre, sans les rangs unis d'avant s'ils n'en font pas partie. */
function stitchMotif(chart: Chart, { x0, x1, r0, r1 }: ChartPart): ChartPart {
  const line = (r: number): string[] => chart.rows[r]?.cells.slice(x0, x1 + 1).map(look) ?? [];
  const plain = (r: number): boolean => new Set(line(r)).size === 1;
  let [from, to] = [r0, r1];
  while (from < to && plain(from)) from++;
  const height = tall(chart, from, to - from + 1, x0, x1);
  if (height !== undefined) {
    while (from > r0 && line(from - 1).join('|') === line(from - 1 + height).join('|')) from--;
    return { x0, x1, r0: from, r1: Math.min(chart.rows.length, from + Math.max(2, height)) - 1 };
  }
  while (to > from && plain(to)) to--;
  return { x0, x1, r0: from, r1: to };
}

/** Rectangle qui contient ces mailles. */
function around(chart: Chart, nodes: ReadonlySet<number>): ChartPart | undefined {
  let p: ChartPart | undefined;
  chart.rows.forEach((row, r) => row.cells.forEach((c, x) => {
    if (c.kind !== 'stitch' || !nodes.has(c.node)) return;
    p = p ? { x0: Math.min(p.x0, x), x1: Math.max(p.x1, x), r0: p.r0, r1: r } : { x0: x, x1: x, r0: r, r1: r };
  }));
  return p;
}

/** Une repetition, et les rangs ou elle sert. */
interface Motif {
  part: ChartPart;
  r0: number;
  r1: number;
}

const known = new WeakMap<Chart, readonly Motif[]>();
/** Motifs de la piece ; les couleurs passent avant le point. */
function motifs(chart: Chart): readonly Motif[] {
  let all = known.get(chart);
  if (!all) {
    const ground = groundOf(chart);
    const colors = colored(chart, ground).map(([r0, r1]) => ({ part: colorMotif(chart, ground, [r0, r1]), r0, r1 }));
    all = (colors.length > 0 ? colors : chart.frames.map((f) => ({ part: stitchMotif(chart, f), r0: f.r0, r1: f.r1 })))
      .filter(({ part: p }) => p.x1 > p.x0 && p.r1 > p.r0 && area(p) < chart.width * chart.rows.length && empty(chart, p) <= HOLES * area(p));
    known.set(chart, all);
  }
  return all;
}

/**
 * Ce que « Motif seul » montre : le rectangle choisi s'il a deux colonnes et deux rangs au moins, sinon le motif du rang ou se trouve la
 * maille choisie, sinon le plus grand. Undefined : la piece n'a pas de motif.
 */
export function motifPart(chart: Chart, selected: ReadonlySet<number> = new Set()): ChartPart | undefined {
  const box = selected.size > 0 ? around(chart, selected) : undefined;
  if (box && box.x1 > box.x0 && box.r1 > box.r0) return box;
  const all = motifs(chart);
  const here = box && all.find((m) => box.r0 >= m.r0 && box.r0 <= m.r1);
  return (here ?? all.reduce<Motif | undefined>((a, b) => (a && area(a.part) >= area(b.part) ? a : b), undefined))?.part;
}

/** Diagramme reduit a une partie : memes mailles et memes numeros de rangs, colonnes comptees depuis son bord droit. */
export function cropChart(chart: Chart, part: ChartPart): Chart {
  const picked = chart.rows.slice(part.r0, part.r1 + 1);
  // Une torsade au bord reste entiere
  let [x0, x1] = [part.x0, part.x1];
  for (const { cells } of picked) {
    const [a, b] = [cells[part.x0], cells[part.x1]];
    if (a?.kind === 'stitch') x0 = Math.min(x0, part.x0 - a.part);
    if (b?.kind === 'stitch') x1 = Math.max(x1, part.x1 + b.span - 1 - b.part);
  }
  const rows = picked.map(({ number, side, cells, marks, back }): ChartRow => {
    const kept = marks?.filter((x) => x > x0 && x <= x1).map((x) => x - x0) ?? [];
    return { number, side, cells: cells.slice(x0, x1 + 1), ...(kept.length > 0 ? { marks: kept } : {}), ...(back ? { back } : {}) };
  });
  const used = new Set(rows.flatMap((r) => r.cells.flatMap((c) => (c.kind === 'stitch' ? [c.symbol, ...(c.yobo === undefined ? [] : ['yobo'])] : []))));
  return { ...chart, width: x1 - x0 + 1, rows, symbols: chart.symbols.filter((s) => used.has(s)), frames: [] };
}
