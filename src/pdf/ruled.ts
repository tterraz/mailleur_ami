// Diagramme de points sans couleurs, trace ou ecrit avec une police de symboles. Les traits de la page donnent ses cases
// (`lattice.ts`), redessinees une a une (`paint.ts`) ; la legende dit le sens des symboles, sinon leur forme.

import { sameSign } from '../text/index.ts';
import type { Side } from '../model/index.ts';
import { readCaption } from '../text/caption.ts';
import type { Caption } from '../text/caption.ts';
import type { Bitmap, Box } from './bitmap.ts';
import { chartRows, stitchOf, wsKnown } from './drawn.ts';
import type { Cell, DrawnChart, Said } from './drawn.ts';
import { markOf, shapeOf, signOf, unlike } from './glyph.ts';
import type { Mark } from './glyph.ts';
import { covered, latticesOf, rulesOf } from './lattice.ts';
import type { Lattice } from './lattice.ts';
import { paint } from './paint.ts';
import type { PdfItem } from './layout.ts';
import type { Ink, Traced } from './paths.ts';

export interface RuledChart {
  chart: DrawnChart;
  box: Box;
  title?: string;
  /** Textes qui font partie du dessin : symboles, numeros des rangs, symboles de la legende. */
  drawn: PdfItem[];
}

/** Ligne de la legende, et ce que montre sa page. */
interface Entry {
  box: Box;
  inks: readonly Ink[];
  /** Symbole, s'il est ecrit. */
  letters: PdfItem[];
  said: Caption | undefined;
}

/** Case de la legende, dessinee a l'echelle d'un diagramme. */
interface Known {
  cells: number;
  mark: Mark;
  said: Said | undefined;
}

/** Hauteur d'une case redessinee (pixels). */
const TALL = 40;
/** Un diagramme, au moins. */
const [COLUMNS, ROWS, CELLS] = [3, 2, 12];
/** Part d'encre differente entre un symbole et celui de la legende, au plus : 0,16 pour le meme, 0,21 entre voisins. */
const UNLIKE = 0.2;
const REPEAT = /\brep(?:eat)?\b|\bmotif\b|\br[ée]p[ée]t/i;

const wide = (b: Box): number => b.x1 - b.x0;
const high = (b: Box): number => b.y1 - b.y0;
const middle = (i: PdfItem): number => i.y + 0.35 * i.h;
const within = (b: Box, items: readonly PdfItem[]): PdfItem[] => items.filter((i) => i.x + i.w / 2 > b.x0 && i.x + i.w / 2 < b.x1 && middle(i) > b.y0 && middle(i) < b.y1);
const written = (i: PdfItem): boolean => i.text.trim() !== '';

// ----- Legende -----

/** Textes a droite d'une case, colonne par colonne : une suite de mots proches. */
function fieldsBeside(box: Box, others: readonly Box[], items: readonly PdfItem[]): { text: string; x: number; h: number }[] {
  const stop = Math.min(Infinity, ...others.filter((o) => o.x0 > box.x1 && o.y0 < box.y1 && o.y1 > box.y0).map((o) => o.x0));
  const out: { text: string; x: number; h: number; end: number }[] = [];
  for (const i of items.filter((x) => written(x) && middle(x) > box.y0 && middle(x) < box.y1 && x.x > box.x1 - 1 && x.x < stop).sort((a, b) => a.x - b.x)) {
    const last = out[out.length - 1];
    const gap = i.x - (last?.end ?? box.x1);
    if (!last && gap > 3 * Math.max(wide(box), high(box))) break;
    if (last && gap < 0.8 * i.h) {
      last.text += (gap > 0.15 * i.h ? ' ' : '') + i.text;
      last.end = i.x + i.w;
    } else out.push({ text: i.text, x: i.x, h: i.h, end: i.x + i.w });
  }
  return out;
}

/** Suite d'une legende, a la ligne au-dessous. */
function below(field: { x: number; h: number }, box: Box, others: readonly Box[], items: readonly PdfItem[]): string {
  const [top, bottom] = [box.y0 + 0.5 * high(box), box.y0 - 1.2 * field.h];
  return items.filter((i) => written(i) && middle(i) < top && middle(i) > bottom && Math.abs(i.x - field.x) < 40 * field.h && i.x > field.x - 2 && !others.some((o) => middle(i) > o.y0 && middle(i) < o.y1 && i.x > o.x1))
    .sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.text).join(' ');
}

function legendOf(boxes: readonly Box[], inks: readonly Ink[], items: readonly PdfItem[]): Entry[] {
  return boxes.flatMap((box): Entry[] => {
    const others = boxes.filter((o) => o !== box);
    const fields = fieldsBeside(box, others, items);
    const [one, two] = fields;
    if (!one || !/\p{L}/u.test(one.text)) return [];
    const said = readCaption(one.text);
    // deux colonnes, « Right side » et « Wrong side »
    const back = two && readCaption(two.text);
    if (said !== undefined && typeof said === 'object' && said.ws === undefined && typeof back === 'object' && back.ws === undefined) return [{ box, inks, letters: within(box, items), said: { rs: said.rs, ws: back.rs } }];
    return [{ box, inks, letters: within(box, items), said: said ?? readCaption(`${fields.map((f) => f.text).join(' ')} ${below(one, box, others, items)}`) }];
  }).filter((e) => e.said !== 'frame');
}

// ----- Cases -----

/** Interieur d'une case redessinee, sans ses traits. */
const inner = (b: Bitmap): Box => {
  const pad = Math.round(0.1 * b.height);
  return { x0: pad, x1: b.width - pad, y0: pad, y1: b.height - pad };
};

/**
 * Legende pour un diagramme dont les cases font `w` sur `h` points. Ses cases sont souvent plus grandes : `own`, le symbole l'est
 * d'autant ; sinon il a garde sa taille.
 */
function knownFor(legend: readonly Entry[], w: number, h: number, own: boolean): Known[] {
  const scale = TALL / h;
  return legend.map(({ box, inks, said }) => {
    const cells = Math.max(1, Math.round((wide(box) / high(box)) / (w / h)));
    const b = paint(inks, box, scale);
    const [x, y] = own ? [wide(box) / cells, high(box)] : [w, h];
    return { cells, mark: markOf(b, inner(b), cells, x * scale, y * scale), said: said === 'frame' ? undefined : said };
  });
}

/** Legende du symbole le plus proche ; le fond gris ne compte que si elle ne s'explique pas sans lui. */
function meant(mark: Mark, cells: number, known: readonly Known[]): { k: Known; gap: number } | undefined {
  const best = (as: (s: string) => string): { k: Known; gap: number } | undefined => known.filter((k) => k.cells === cells).flatMap((k) => {
    const gap = sameSign(as(k.mark.sign), as(mark.sign)) ? unlike(k.mark, mark) : 1;
    return gap < UNLIKE ? [{ k, gap }] : [];
  }).sort((a, b) => a.gap - b.gap)[0];
  return best((s) => s) ?? (mark.spots.length > 0 ? best((s) => `w${s.slice(1)}`) : undefined);
}

// ----- Rangs -----

interface Numbers {
  /** Numero du rang du bas, et ecart d'un rang dessine au suivant. */
  first: number;
  step: number;
  sides: Side[];
  items: PdfItem[];
}

/** Numeros des rangs, a cote de leur premiere ou derniere case. */
function numbersOf(l: Lattice, pitch: number, items: readonly PdfItem[]): Numbers | undefined {
  const said = l.rows.flatMap((row, r) => {
    const [y0, y1] = [l.ys[r] as number, l.ys[r + 1] as number];
    const [one, last] = [row[0], row[row.length - 1]];
    if (!one || !last) return [];
    const [left, right] = [l.xs[one.at] as number, l.xs[last.at + last.cells] as number];
    return items.filter((i) => middle(i) > y0 && middle(i) < y1).flatMap((i) => {
      const n = /^\W*(?:(?:row|rnd|round|rang|tour|r)\.?\s*)?(\d{1,3})(?:\s*\(.*\))?\W*$/i.exec(i.text.trim())?.[1];
      const near = (gap: number): boolean => gap > -1 && gap < 3 * pitch;
      if (n === undefined) return [];
      return near(i.x - right) ? [{ r, n: Number(n), right: true, i }] : near(left - i.x - i.w) ? [{ r, n: Number(n), right: false, i }] : [];
    });
  });
  // la numerotation que suivent le plus de rangs
  const [best] = [1, 2].flatMap((step) => [...new Set(said.map((x) => x.n - step * x.r))].map((first) => ({ step, first, on: said.filter((x) => x.n === first + step * x.r) })))
    .sort((a, b) => b.on.length - a.on.length || a.step - b.step);
  if (!best || new Set(best.on.map((x) => x.r)).size < 2 || best.first < 0 || best.on.length < 0.7 * said.length) return undefined;
  const { step, first, on } = best;
  const at = (r: number): typeof on => on.filter((x) => x.r === r);
  const right = on.filter((x) => x.right);
  // un seul cote et des numeros pairs et impairs, ou les deux cotes a la fois : en rond ; un rang sur deux dessine : toujours la meme face
  const round = on.some((x) => at(x.r).length > 1) || (right.length === on.length && new Set(on.map((x) => x.n % 2)).size > 1);
  const some = right[0] ?? { n: (on[0]?.n ?? 0) + 1 };
  const sides = l.rows.map((_, r): Side => {
    if (round) return 'RS';
    if (step === 2) return right.length > 0 ? 'RS' : 'WS';
    const [mine] = at(r);
    return mine ? (mine.right ? 'RS' : 'WS') : (first + r - some.n) % 2 === 0 ? 'RS' : 'WS';
  });
  return { first, step, sides, items: on.map((x) => x.i) };
}

/** Colonnes du crochet « Repeat » trace sous la grille. */
function bracket(l: Lattice, pitch: number, inks: readonly Ink[], items: readonly PdfItem[]): number[] {
  const [bottom, left, right] = [l.ys[0] as number, l.xs[0] as number, l.xs[l.xs.length - 1] as number];
  const label = items.find((i) => REPEAT.test(i.text) && i.y < bottom && i.y > bottom - 4 * pitch && i.x > left - 2 * pitch && i.x < right);
  if (!label) return [];
  const centre = label.x + label.w / 2;
  const column = (x: number): number => l.xs.findIndex((at) => Math.abs(at - x) < 0.3 * pitch);
  const [found] = rulesOf(inks).across.filter((r) => r.at < bottom - 1 && r.at > label.y - pitch && r.from < centre && r.to > centre)
    .map((r) => [column(r.from), column(r.to)] as const).filter(([a, b]) => a >= 0 && b > a);
  return found ? [...found] : [];
}

/** Ligne de texte la plus proche, juste au-dessus de la grille. */
function titleOver(box: Box, pitch: number, items: readonly PdfItem[]): string | undefined {
  const above = items.filter((i) => written(i) && !REPEAT.test(i.text) && i.y > box.y1 && i.y < box.y1 + 2.5 * pitch && i.x + i.w > box.x0 - pitch && i.x < box.x1).sort((a, b) => a.y - b.y || a.x - b.x);
  const [first] = above;
  if (!first) return undefined;
  // un titre ombre est ecrit deux fois
  const text = items.filter((i) => Math.abs(i.y - first.y) < 1 && i.x > box.x0 - 3 * pitch && i.x < box.x1).sort((a, b) => a.x - b.x).map((i) => i.text).join('').replace(/\s+/g, ' ').trim().replace(/^(.{3,}?)\s*\1$/, '$1');
  return text.length < 60 && !REPEAT.test(text) && /\p{L}{3}/u.test(text) && !/[.:;,]$/.test(text) ? text : undefined;
}

function read(l: Lattice, legend: readonly Entry[], inks: readonly Ink[], frames: ReturnType<typeof rulesOf>, items: readonly PdfItem[]): RuledChart | undefined {
  const [columns, height] = [l.xs.length - 1, l.ys.length - 1];
  const box = { x0: l.xs[0] as number, x1: l.xs[columns] as number, y0: l.ys[0] as number, y1: l.ys[height] as number };
  const [w, h] = [wide(box) / columns, high(box) / height];
  const count = l.rows.reduce((t, row) => t + row.length, 0);
  if (columns < COLUMNS || height < ROWS || count < CELLS) return undefined;
  const numbers = numbersOf(l, w, items);
  const mine = inks.filter((k) => k.x1 > box.x0 && k.x0 < box.x1 && k.y1 > box.y0 && k.y0 < box.y1);
  let [tinted, told] = [0, 0];
  const drawnCells = l.rows.map((row, r) => row.map(({ at, cells }) => {
    const b = paint(mine, { x0: l.xs[at] as number, x1: l.xs[at + cells] as number, y0: l.ys[r] as number, y1: l.ys[r + 1] as number }, TALL / h);
    const area = inner(b);
    if (b.color[area.y0 * b.width + area.x0] === 1) tinted++;
    const mark = markOf(b, area, cells, w * (TALL / h), TALL);
    return { at, cells, b, area, mark };
  }));
  const signs = new Map(drawnCells.flat().map((c) => [c.mark.sign, c]));
  // l'echelle de la legende ou le plus de symboles se retrouvent, au plus pres
  const { known, seen } = [false, true].map((own) => {
    const list = knownFor(legend, w, h, own);
    const found = new Map([...signs].map(([sign, c]) => [sign, meant(c.mark, c.cells, list)]));
    return { known: list, seen: found, far: [...found.values()].reduce((t, m) => t + (m?.gap ?? 1), 0) };
  }).sort((a, b) => a.far - b.far)[0] as { known: Known[]; seen: Map<string, ReturnType<typeof meant>> };
  const rows = drawnCells.map((row) => row.map(({ at, cells, b, area, mark: { sign } }): Cell => {
    const entry = seen.get(sign)?.k;
    const cell: Cell = { shape: entry?.said ? 'unknown' : shapeOf(b, area, cells, true), cells, at, sign };
    // case vide absente de la legende : l'endroit ; suite de cases vides sans traits : un trou du dessin
    if (cell.shape === 'unknown' && !entry?.said && cells > 1 && !/[1-9a-f]/.test(sign.slice(1))) cell.said = 'none';
    else if (entry?.said !== undefined) cell.said = entry.said;
    else if (entry && cell.shape !== 'blank') cell.shape = 'unknown';
    if (cell.said || cell.shape !== 'unknown') told++;
    if (!cell.said && cell.shape !== 'shaded' && stitchOf(cell) !== undefined && !wsKnown(cell)) cell.sign = signOf(b, area, cells);
    return cell;
  }));
  // sans numeros, seule une legende bien comprise distingue un diagramme d'un tableau ; avec eux, des symboles peuvent rester a nommer
  if (tinted > 0.1 * count || told < (numbers ? 0.6 : 0.95) * count || (!numbers && known.filter((k) => k.said).length < 2)) return undefined;
  if (rows.flat().every((c) => !c.said && ['dark', 'shaded', 'blank'].includes(c.shape))) return undefined;
  const sides = numbers?.sides ?? l.rows.map((_, r): Side => (r % 2 === 0 ? 'RS' : 'WS'));
  // la legende nomme l'endroit ou l'envers sans dire de face : le meme geste sur les deux
  const worked = known.length > 0 && !known.some((k) => typeof k.said === 'object' && k.said.ws !== undefined) && known.some((k) => typeof k.said === 'object' && (k.said.rs === 'k' || k.said.rs === 'p'));
  const repeated = bracket(l, w, inks, items);
  const framed = (r: number): number[] => {
    const edges = l.xs.flatMap((x, c) => (covered(frames.up, x, l.ys[r] as number, l.ys[r + 1] as number, 0.2 * w) ? [c] : []));
    return edges.length === 2 ? edges : repeated;
  };
  const drawn = chartRows(rows, columns, sides, worked, framed);
  // un rang sans case en bas ou en haut n'en est pas un
  const kept = drawn.map((row, r) => ({ row, n: numbers ? numbers.first + numbers.step * r : r + 1 })).filter(({ row, n }) => row.items.length > 0 && n > 0);
  if (kept.length < ROWS) return undefined;
  const title = titleOver(box, w, items);
  return { chart: { columns, rows: kept.map((k) => k.row), numbers: kept.map((k) => k.n) }, box, drawn: [...within(box, items), ...numbers?.items ?? [], ...legend.flatMap((e) => e.letters)], ...(title === undefined ? {} : { title }) };
}

export interface Sheet {
  shapes: Traced;
  items: readonly PdfItem[];
  /** Places des diagrammes deja lus autrement. */
  taken: readonly Box[];
}

/** Diagrammes de points de chaque page ; une page sans legende prend celles des autres. */
export function readRuled(sheets: readonly Sheet[]): RuledChart[][] {
  const seen = sheets.map(({ shapes: { inks }, taken }) => {
    const { charts, boxes } = latticesOf(inks);
    const free = charts.filter(({ xs, ys }) => !taken.some((t) => t.x0 < (xs[xs.length - 1] as number) && t.x1 > (xs[0] as number) && t.y0 < (ys[ys.length - 1] as number) && t.y1 > (ys[0] as number)));
    return { free, boxes };
  });
  if (seen.every((x) => x.free.length === 0)) return sheets.map(() => []);
  const found = seen.map(({ free, boxes }, i) => ({ free, legend: legendOf(boxes, (sheets[i] as Sheet).shapes.inks, (sheets[i] as Sheet).items) }));
  const all = found.flatMap((x) => x.legend);
  return sheets.map(({ shapes: { inks }, items }, i) => {
    const { free, legend } = found[i] as (typeof found)[number];
    if (free.length === 0) return [];
    const frames = rulesOf(inks, true);
    return free.flatMap((l) => read(l, legend.length > 0 ? legend : all, inks, frames, items) ?? []);
  });
}
