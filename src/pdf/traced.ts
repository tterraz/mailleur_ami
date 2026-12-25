// Diagramme de jacquard en traces : un rectangle de couleur par maille, des traits pour les autres points. La legende (cases
// pareilles, leur nom a droite) donne le nom des fils et le sens des symboles ; les numeros des rangs, leur cote.

import { stitch } from '../model/index.ts';
import type { Side } from '../model/index.ts';
import { GRAIN, readStitch, sameSign, writeSign } from '../text/index.ts';
import type { Box } from './bitmap.ts';
import type { DrawnChart, DrawnItem } from './drawn.ts';
import type { PdfItem } from './layout.ts';
import type { Line, Spot, Tile, Traced } from './paths.ts';

export interface TracedChart {
  chart: DrawnChart;
  box: Box;
}

interface Cell {
  colour: string;
  /** Dessin, vide s'il n'y en a pas. */
  sign: string;
}

interface Grid {
  columns: number;
  /** De bas en haut, puis de gauche a droite. */
  cells: (Cell | undefined)[][];
  box: Box;
  /** Bords bas et haut de chaque rang. */
  bands: { y0: number; y1: number }[];
  /** Largeur d'une case. */
  pitch: number;
  tiles: ReadonlySet<Tile>;
}

/** Colonnes et rangs d'un diagramme, au moins. */
const [COLUMNS, ROWS] = [3, 4];
/** Part d'une case dont une voisine peut etre decalee. */
const SLACK = 0.15;
const NO_STITCH = /^(?:no\s+st|pas\s+de\s+m)/i;

const near = (a: number, b: number, d: number): boolean => Math.abs(a - b) <= d;
const width = (b: Box): number => b.x1 - b.x0;
const height = (b: Box): number => b.y1 - b.y0;
const white = (colour: string): boolean => [1, 3, 5].every((i) => parseInt(colour.slice(i, i + 2), 16) > 245);

// ----- Cases -----

/** Dessin trace dans une case, ramene en son milieu ; vide s'il n'y en a pas. */
function signIn(box: Box, colour: string, lines: readonly Line[]): string {
  const [w, h] = [width(box), height(box)];
  const mine = lines.filter((l) => {
    const [x, y] = [((l.x0 + l.x1) / 2 - box.x0) / w, ((l.y0 + l.y1) / 2 - box.y0) / h];
    // les traits de la grille passent sur les bords, ou sur plusieurs cases
    return l.colour !== colour && width(l) <= 1.05 * w && height(l) <= 1.05 * h && Math.min(x, y, 1 - x, 1 - y) > SLACK;
  });
  if (mine.length === 0) return '';
  const all = mine.flatMap((l) => l.points);
  const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
  const middle: Spot = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const inked = new Set<number>();
  const at = (v: number): number => Math.min(GRAIN - 1, Math.max(0, Math.floor(v * GRAIN)));
  for (const { points } of mine) {
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1] as Spot, points[i] as Spot];
      for (let s = 0; s <= 2 * GRAIN; s++) {
        const [x, y] = [0, 1].map((d) => p[d as 0 | 1] + (s / (2 * GRAIN)) * (q[d as 0 | 1] - p[d as 0 | 1]) - middle[d as 0 | 1]) as Spot;
        inked.add(at(0.5 - y / h) * GRAIN + at(0.5 + x / w));
      }
    }
  }
  return writeSign(false, 1, inked);
}

/** Pas le plus courant entre une case et la suivante, dans un sens ; undefined si elles ne se touchent presque pas. */
function pitchOf(tiles: readonly Tile[], from: 'x0' | 'y0', line: 'x0' | 'y0', size: number): number | undefined {
  const sorted = [...tiles].sort((a, b) => a[line] - b[line] || a[from] - b[from]);
  const seen = new Map<number, number>();
  for (const [i, t] of sorted.entries()) {
    const next = sorted.slice(i + 1, i + 9).find((o) => near(o[line], t[line], 0.1 * size) && o[from] - t[from] > 0.5 * size);
    const step = next && Math.round(20 * (next[from] - t[from])) / 20;
    if (step !== undefined && step < 1.3 * size) seen.set(step, (seen.get(step) ?? 0) + 1);
  }
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Grilles faites de rectangles tous de la meme taille ; `tiles` : ceux de cette taille, dans l'ordre du dessin. */
function gridsOf(tiles: readonly Tile[], lines: readonly Line[]): Grid[] {
  const [w, h] = [width(tiles[0] as Tile), height(tiles[0] as Tile)];
  const [px, py] = [pitchOf(tiles, 'x0', 'y0', w), pitchOf(tiles, 'y0', 'x0', h)];
  if (px === undefined || py === undefined) return [];
  const left = new Set(tiles);
  const out: Grid[] = [];
  for (const seed of tiles) {
    if (!left.delete(seed)) continue;
    // de proche en proche : un petit ecart ne s'ajoute pas d'une case a l'autre
    const placed: { t: Tile; c: number; r: number }[] = [{ t: seed, c: 0, r: 0 }];
    for (const { t, c, r } of placed) {
      for (const o of left) {
        const [dc, dr] = [(o.x0 - t.x0) / px, (o.y0 - t.y0) / py];
        const [ic, ir] = [Math.round(dc), Math.round(dr)];
        if (Math.abs(ic) + Math.abs(ir) > 1 || !near(dc, ic, SLACK) || !near(dr, ir, SLACK)) continue;
        left.delete(o);
        placed.push({ t: o, c: c + ic, r: r + ir });
      }
    }
    const order = new Map(tiles.map((t, i) => [t, i]));
    placed.sort((a, b) => (order.get(a.t) as number) - (order.get(b.t) as number));
    // bords faits de cases blanches seules : le fond de la page
    const shown = placed.filter((x) => !white(x.t.colour) || signIn(x.t, x.t.colour, lines) !== '');
    const [cs, rs] = [shown.map((x) => x.c), shown.map((x) => x.r)];
    const [c0, r0] = [Math.min(...cs), Math.min(...rs)];
    const [columns, rows] = [Math.max(...cs) - c0 + 1, Math.max(...rs) - r0 + 1];
    if (shown.length === 0 || columns < COLUMNS || rows < ROWS) continue;
    const kept = placed.filter((x) => x.c >= c0 && x.c < c0 + columns && x.r >= r0 && x.r < r0 + rows);
    const at: (Tile | undefined)[][] = Array.from({ length: rows }, () => Array.from({ length: columns }, () => undefined));
    for (const { t, c, r } of kept) (at[r - r0] as (Tile | undefined)[])[c - c0] = t; // le dernier dessine cache les autres
    out.push({
      columns, pitch: px, tiles: new Set(placed.map((x) => x.t)),
      cells: at.map((row) => row.map((t) => t && { colour: t.colour, sign: signIn(t, t.colour, lines) })),
      bands: at.map((row) => row.find((t) => t !== undefined) ?? { y0: 0, y1: 0 }),
      box: { x0: Math.min(...kept.map((x) => x.t.x0)), x1: Math.max(...kept.map((x) => x.t.x1)), y0: Math.min(...kept.map((x) => x.t.y0)), y1: Math.max(...kept.map((x) => x.t.y1)) },
    });
  }
  return out;
}

// ----- Legende et numeros -----

interface Legend {
  /** Nom de chaque couleur ; vide : pas de maille. */
  colours: Map<string, string>;
  signs: { sign: string; name: string }[];
}

/** Texte juste a droite d'une case. */
function caption(t: Tile, items: readonly PdfItem[]): string {
  let [end, text] = [t.x1, ''];
  for (const i of items.filter((x) => x.y > t.y0 && x.y < t.y1 && x.x > t.x1 - 1).sort((a, b) => a.x - b.x)) {
    if (i.text.trim() === '') continue;
    const gap = i.x - end;
    if (gap > (text === '' ? width(t) : 0.8 * i.h)) break;
    text += (text !== '' && gap > 0.15 * i.h ? ' ' : '') + i.text;
    end = i.x + i.w;
  }
  return text.replace(/\s+/g, ' ').trim();
}

function legendOf(g: Grid, shapes: Traced, items: readonly PdfItem[]): Legend {
  const out: Legend = { colours: new Map(), signs: [] };
  const tall = (g.bands[0] as { y0: number; y1: number }).y1 - (g.bands[0] as { y0: number }).y0;
  for (const t of shapes.tiles) {
    if (g.tiles.has(t) || !near(width(t), g.pitch, 0.4 * g.pitch) || !near(height(t), tall, 0.4 * tall)) continue;
    const name = caption(t, items);
    if (!/^[\p{L}#][^=]{0,39}$/u.test(name)) continue;
    const sign = signIn(t, t.colour, shapes.lines);
    if (sign !== '') out.signs.push({ sign, name });
    else if (NO_STITCH.test(name)) out.colours.set(t.colour, '');
    else out.colours.set(t.colour, name.replace(/[(),]/g, ' ').replace(/\s+/g, ' ').trim());
  }
  return out;
}

/** Numeros du premier et du dernier rang de la grille, et cote de chacun ; undefined sans numeros qui se suivent. */
function numbered(g: Grid, items: readonly PdfItem[]): { first: number; last: number; sides: Side[] } | undefined {
  const said = g.bands.flatMap(({ y0, y1 }, r) => {
    const close = (gap: number): boolean => gap > -1 && gap < 2 * g.pitch;
    return items.filter((i) => /^\s*\d{1,3}\s*$/.test(i.text) && i.y > y0 - 0.1 * (y1 - y0) && i.y < y1 - 0.1 * (y1 - y0))
      .flatMap((i) => (close(i.x - g.box.x1) ? [{ r, n: Number(i.text), right: true }] : close(g.box.x0 - i.x - i.w) ? [{ r, n: Number(i.text), right: false }] : []));
  });
  const [one] = said;
  if (!one || new Set(said.map((x) => x.r)).size < 2 || said.some((x) => x.n - x.r !== one.n - one.r)) return undefined;
  const first = one.n - one.r;
  const seen = said.map((x) => x.n);
  const right = said.filter((x) => x.right);
  const at = (r: number): typeof said => said.filter((x) => x.r === r);
  // d'un seul cote, pairs et impairs (ou des deux cotes a la fois) : en rond ; sinon l'endroit a droite, l'envers a gauche
  const both = said.some((x) => at(x.r).length > 1);
  const round = both || (right.length === said.length && new Set(seen.map((n) => n % 2)).size > 1);
  const some = said.find((x) => x.right) ?? { n: (one.n + 1) };
  const sides = g.bands.map((_, r): Side => (round ? 'RS' : at(r)[0] ? (at(r)[0]?.right ? 'RS' : 'WS') : (first + r - some.n) % 2 === 0 ? 'RS' : 'WS'));
  // tous les rangs numerotes : une case au-dela n'en est pas une
  const full = seen.length >= Math.max(...seen) - Math.min(...seen) + 1;
  return { first, last: full ? Math.max(...seen) : first + g.bands.length - 1, sides };
}

// ----- Rangs -----

/** Point d'un symbole de la legende ; undefined s'il n'y est pas, ou d'un nom inconnu. */
function meaning(sign: string, legend: Legend): string | undefined {
  const name = legend.signs.find((s) => sameSign(s.sign, sign))?.name;
  return name === undefined ? undefined : (readStitch(name, 'en') ?? readStitch(name, 'fr'))?.st;
}

const sameItem = (a: DrawnItem, b: DrawnItem): boolean => ('sign' in a && 'sign' in b ? sameSign(a.sign, b.sign) : 'st' in a && 'st' in b && a.st === b.st && a.yarn === b.yarn);

function rowItems(cells: readonly (Cell | undefined)[], side: Side, legend: Legend, hole: (c: Cell) => boolean): DrawnItem[] {
  const out: DrawnItem[] = [];
  for (const c of side === 'RS' ? [...cells].reverse() : cells) {
    if (!c || hole(c)) continue;
    const seen = c.sign === '' ? 'k' : meaning(c.sign, legend);
    const st = seen !== undefined && side === 'WS' ? stitch(seen)?.wsEquivalent : seen;
    const item: DrawnItem = st === undefined ? { sign: c.sign, cells: 1, times: 1, ws: side === 'WS' } : { st, n: 1, yarn: c.colour };
    const last = out[out.length - 1];
    if (!last || !sameItem(last, item)) out.push(item);
    else if ('sign' in last) last.times++;
    else if ('st' in last) last.n = (last.n ?? 1) + 1;
  }
  return out;
}

/** Vrai si chaque rang prend les mailles que laisse le precedent. */
function chained(rows: readonly (readonly DrawnItem[])[]): boolean {
  const sum = (row: readonly DrawnItem[], what: (st: string) => number | undefined): number => row.reduce((t, i) => t + ('st' in i ? (i.n ?? 1) * (what(i.st) ?? NaN) : NaN), 0);
  return rows.every((row, k) => k === 0 || sum(row, (st) => stitch(st)?.consumes) === sum(rows[k - 1] as DrawnItem[], (st) => stitch(st)?.outputs.length));
}

function read(g: Grid, shapes: Traced, items: readonly PdfItem[]): DrawnChart | undefined {
  const numbers = numbered(g, items);
  if (!numbers) return undefined;
  // un texte dans une case : un symbole que l'on ne lirait pas
  const { box } = g;
  if (items.some((i) => i.text.trim() !== '' && i.x + i.w / 2 > box.x0 && i.x + i.w / 2 < box.x1 && i.y > box.y0 && i.y < box.y1 && !/^\s*\d{1,3}\s*$/.test(i.text))) return undefined;
  const legend = legendOf(g, shapes, items);
  const from = Math.max(0, 1 - numbers.first);
  const used = g.cells.map((cells, r) => ({ cells, side: numbers.sides[r] as Side })).slice(from, numbers.last - numbers.first + 1);
  const rowsWith = (hole: (c: Cell) => boolean): DrawnItem[][] => used.map((r) => rowItems(r.cells, r.side, legend, hole));
  const unnamed = (c: Cell): boolean => legend.colours.get(c.colour) === '';
  // cases blanches : un fil blanc, ou pas de maille si c'est ainsi que les rangs s'enchainent
  let rows = rowsWith(unnamed);
  if (used.some((r) => r.cells.some((c) => c && white(c.colour) && !legend.colours.has(c.colour))) && !chained(rows)) {
    const without = rowsWith((c) => unnamed(c) || (white(c.colour) && c.sign === '' && !legend.colours.has(c.colour)));
    if (chained(without)) rows = without;
  }
  if (rows.length < ROWS || rows.some((r) => r.length === 0)) return undefined;
  const tints = new Set(rows.flatMap((r) => r.flatMap((i) => ('st' in i && i.yarn !== undefined ? [i.yarn] : []))));
  if (tints.size < 2 || tints.size > 12) return undefined;
  const names = [...legend.colours].filter(([colour, name]) => name !== '' && tints.has(colour)).map(([colour, name]) => ({ colour, name }));
  return { columns: g.columns, rows: rows.map((x, k) => ({ side: used[k]?.side as Side, items: x })), ...(names.length > 0 ? { names } : {}) };
}

/** Diagrammes en traces d'une page ; `items` : ses textes. */
export function readTraced(shapes: Traced, items: readonly PdfItem[]): TracedChart[] {
  const sizes = new Map<string, Tile[]>();
  for (const t of shapes.tiles) {
    const [w, h] = [width(t), height(t)];
    if (Math.min(w, h) < 4 || Math.max(w, h) > 60 || Math.max(w, h) > 2.5 * Math.min(w, h)) continue;
    const size = `${Math.round(5 * w)} ${Math.round(5 * h)}`;
    sizes.set(size, [...(sizes.get(size) ?? []), t]);
  }
  return [...sizes.values()].filter((t) => t.length >= COLUMNS * ROWS).flatMap((tiles) => gridsOf(tiles, shapes.lines)).flatMap((g) => {
    const chart = read(g, shapes, items);
    return chart ? [{ chart, box: g.box }] : [];
  });
}
