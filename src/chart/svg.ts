// Diagramme en SVG : grille vue de l'endroit, premier rang en bas ; a plat, numeros des rangs endroit a droite et des
// rangs envers a gauche (cote ou l'on commence le rang) ; en rond, a droite, sauf un tour d'intarsia au retour. Couleur de fond = fil de la maille.

import { yarnNamed } from '../model/double.ts';
import type { Pattern } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import type { Lang } from '../text/lexicon.ts';
import { startsRight } from './layout.ts';
import type { Chart } from './layout.ts';
import { symbolSvg } from './symbols.ts';

export interface SvgOptions {
  /** Cote d'une case, en pixels. */
  cell?: number;
  lang?: Lang;
  /** Couleurs des fils du patron. */
  yarns?: Pattern['yarns'];
  legend?: boolean;
  /** Numeros des rangs et des colonnes (oui par defaut) ; leur place reste vide sinon. */
  numbers?: boolean;
  title?: string;
  /** Partie du diagramme a dessiner, avec ses numeros de rangs et de colonnes ; sans titre ni legende. */
  part?: ChartPart;
}

/** Colonnes x0..x1 (de gauche a droite) et rangs r0..r1 (indices), bornes comprises. */
export interface ChartPart {
  x0: number;
  x1: number;
  r0: number;
  r1: number;
}

const NONE = '#b3b3b3';
const IDLE = '#efeae0';
const GRID = '#7a7a7a';
/** Marqueur : trait entre deux mailles, borde de blanc pour se voir sur une couleur. */
const MARKER = '#0b7a75';
const markerLine = (x: number, y0: number, y1: number, s: number): string => [['#fff', 0.3], [MARKER, 0.16]].map(([color, w]) =>
  `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="${color}" stroke-width="${n2(s * (w as number))}"/>`).join('');
/** Largeur des numeros de rangs, en cases. */
const LABEL = 2;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Encre lisible sur un fond : noir sur fond clair, blanc sur fond sombre. */
function inkOn(fill: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(fill);
  if (!m) return '#000';
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h as string, 16) / 255) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.45 ? '#fff' : '#000';
}

const WORDS = {
  fr: { rs: 'sur l\'endroit', ws: 'sur l\'envers', none: 'pas de maille', idle: 'maille en attente (rang raccourci)',
    k: 'maille endroit', p: 'maille envers', marker: 'marqueur' },
  en: { rs: 'on RS', ws: 'on WS', none: 'no stitch', idle: 'stitch on hold (short row)', k: 'knit', p: 'purl', marker: 'marker' },
};

function stitchName(id: string, lang: Lang): string {
  if (id === 'k' || id === 'p') return WORDS[lang][id];
  const d = stitch(id);
  return d ? d[lang].name : id;
}

/** Texte de la legende d'un symbole : sur un diagramme a plat, ce qu'on fait sur l'endroit et sur l'envers. */
export function legendText(id: string, chart: Chart, lang: Lang): string {
  const w = WORDS[lang];
  const rs = stitchName(id, lang);
  const hasWs = chart.rows.some((r) => r.side === 'WS');
  const ws = stitch(id)?.wsEquivalent;
  if (!hasWs || ws === undefined || ws === id) return rs;
  return `${rs} ${w.rs}, ${stitchName(ws, lang)} ${w.ws}`;
}

/** Place de la grille dans le dessin, en pixels. */
export interface ChartGeometry {
  cell: number;
  left: number;
  top: number;
  columns: number;
  rows: number;
}

export function chartGeometry(chart: Chart, opts: SvgOptions = {}): ChartGeometry {
  const s = opts.cell ?? 20;
  return { cell: s, left: chart.construction === 'flat' || chart.rows.some((r) => r.back) ? s * LABEL : s * 0.5, top: opts.title ? s * 1.6 : s * 0.5,
    columns: chart.width, rows: chart.rows.length };
}

/** Coin haut gauche de la case (x, r) : x de gauche a droite, r indice du rang dans `chart.rows` (0 en bas). */
export function cellOrigin(g: ChartGeometry, x: number, r: number): { x: number; y: number } {
  return { x: g.left + x * g.cell, y: g.top + (g.rows - 1 - r) * g.cell };
}

/** Case sous un point du dessin ; x hors de 0..columns - 1 : numeros de rangs ; r = -1 : numeros de colonnes. */
export function cellAt(g: ChartGeometry, px: number, py: number): { x: number; r: number } | undefined {
  const r = g.rows - 1 - Math.floor((py - g.top) / g.cell);
  if (r < -1 || r >= g.rows) return undefined;
  return { x: Math.floor((px - g.left) / g.cell), r };
}

/** Entree de la legende : figure (symbole ou fond uni) et texte. */
export interface LegendItem {
  symbol?: string;
  text: string;
  /** Largeur de la figure, en cases. */
  cells: number;
  draw: (x: number, y: number, s: number) => string;
}

/** Legende d'un diagramme : symboles dans l'ordre d'apparition, puis cases sans maille et en attente s'il y en a. */
export function legendItems(chart: Chart, lang: Lang): LegendItem[] {
  const box = (x: number, y: number, s: number, k: number, fill: string): string =>
    `<rect x="${x}" y="${y}" width="${s * k}" height="${s}" fill="${fill}" stroke="${GRID}" stroke-width="0.5"/>`;
  const items: LegendItem[] = chart.symbols.map((id) => {
    const k = cableWidth(id);
    return { symbol: id, text: legendText(id, chart, lang), cells: k,
      draw: (x, y, s) => box(x, y, s, k, '#fff') + symbolSvg(id, x, y, s * k, s, '#000', '#fff') };
  });
  const uses = (kind: 'none' | 'idle'): boolean => chart.rows.some((r) => r.cells.some((c) => c.kind === kind));
  if (uses('none')) items.push({ text: WORDS[lang].none, cells: 1, draw: (x, y, s) => box(x, y, s, 1, NONE) });
  if (uses('idle')) items.push({ text: WORDS[lang].idle, cells: 1, draw: (x, y, s) => box(x, y, s, 1, IDLE) });
  if (chart.rows.some((r) => r.marks)) items.push({ text: WORDS[lang].marker, cells: 1, draw: (x, y, s) => box(x, y, s, 1, '#fff') + markerLine(x + s / 2, y, y + s, s) });
  return items;
}

/** Decoupe d'un diagramme en feuilles d'au plus `columns` × `rows` cases : de droite a gauche, puis de bas en haut. */
export function chartParts(chart: Chart, columns: number, rows: number): ChartPart[] {
  // Coupes tous les `step` ; un reste d'un quart de feuille au plus rejoint la feuille d'avant.
  const cuts = (n: number, step: number): [number, number][] => {
    const out: [number, number][] = [];
    for (let a = 0; a < n;) {
      const b = n - a <= step * 1.25 ? n : a + step;
      out.push([a, b - 1]);
      a = b;
    }
    return out;
  };
  return cuts(chart.rows.length, rows).flatMap(([r0, r1]) =>
    cuts(chart.width, columns).map(([a, b]) => ({ x0: chart.width - 1 - b, x1: chart.width - 1 - a, r0, r1 })));
}

export function chartSvg(chart: Chart, opts: SvgOptions = {}): string {
  const { cell: s, left, top } = chartGeometry(chart, opts);
  const lang = opts.lang ?? 'fr';
  const rows = chart.rows;
  const labelW = s * LABEL;
  const gridW = chart.width * s;
  const gridH = rows.length * s;
  const { x0, x1, r0, r1 } = opts.part ?? { x0: 0, x1: chart.width - 1, r0: 0, r1: rows.length - 1 };
  const [partX, partY] = [left + x0 * s, top + (rows.length - 1 - r1) * s];
  const [partW, partH] = [(x1 - x0 + 1) * s, (r1 - r0 + 1) * s];
  const inPart = (i: number): boolean => i >= r0 && i <= r1;
  const out: string[] = [];
  // Une torsade coupee par le bord d'une feuille est dessinee entiere et rognee.
  if (opts.part) out.push(`<svg x="${partX}" y="${partY}" width="${partW}" height="${partH}" viewBox="${partX} ${partY} ${partW} ${partH}">`);
  const labels: string[] = [];
  const yarnFill = (y: string | undefined): string => (y === undefined ? undefined : yarnNamed(opts.yarns, y)?.color) ?? '#ffffff';

  if (opts.title && !opts.part) {
    out.push(`<text x="${left}" y="${s}" font-size="${s * 0.8}" font-family="sans-serif" font-weight="bold">${esc(opts.title)}</text>`);
  }
  rows.forEach((r, i) => {
    if (!inPart(i)) return;
    const y = top + (rows.length - 1 - i) * s;
    r.cells.forEach((c, x) => {
      if (x > x1 || x + (c.kind === 'stitch' ? c.span : 1) <= x0) return;
      const px = left + x * s;
      if (c.kind === 'none') {
        out.push(`<rect x="${px}" y="${y}" width="${s}" height="${s}" fill="${NONE}"/>`);
      } else if (c.kind === 'idle') {
        out.push(`<rect x="${px}" y="${y}" width="${s}" height="${s}" fill="${IDLE}"/>`);
      } else if (c.part === 0) {
        const fill = yarnFill(c.yarn);
        out.push(`<rect x="${px}" y="${y}" width="${s * c.span}" height="${s}" fill="${fill}"/>`);
        out.push(symbolSvg(c.symbol, px, y, s * c.span, s, inkOn(fill), fill));
      }
    });
    // Numero du rang, du cote ou il commence
    const rightSide = startsRight(chart, r);
    const lx = rightSide ? partX + partW + s * 0.25 : partX - s * 0.25;
    labels.push(`<text x="${lx}" y="${y + s * 0.72}" font-size="${s * 0.55}" text-anchor="${rightSide ? 'start' : 'end'}" `
      + `font-family="sans-serif">${r.number}</text>`);
  });
  if (opts.numbers === false) labels.length = 0;
  if (!opts.part) out.push(...labels);
  // Grille : traits fins, plus marques toutes les 10 cases ; traits interieurs des torsades retires.
  const lines: string[] = [];
  for (let x = 0; x <= chart.width; x++) {
    const strong = (chart.width - x) % 10 === 0;
    lines.push(`<line x1="${left + x * s}" y1="${top}" x2="${left + x * s}" y2="${top + gridH}" stroke="${GRID}" `
      + `stroke-width="${strong ? 1.4 : 0.5}"/>`);
  }
  for (let y = 0; y <= rows.length; y++) {
    const strong = (rows.length - y) % 10 === 0;
    lines.push(`<line x1="${left}" y1="${top + y * s}" x2="${left + gridW}" y2="${top + y * s}" stroke="${GRID}" `
      + `stroke-width="${strong ? 1.4 : 0.5}"/>`);
  }
  out.push(`<g>${lines.join('')}</g>`);
  // Torsades redessinees par-dessus la grille, sans ses traits verticaux
  rows.forEach((r, i) => {
    if (!inPart(i)) return;
    const y = top + (rows.length - 1 - i) * s;
    r.cells.forEach((c, x) => {
      if (c.kind !== 'stitch' || c.part !== 0 || c.span < 2 || x > x1 || x + c.span <= x0) return;
      const fill = yarnFill(c.yarn);
      const px = left + x * s;
      out.push(`<rect x="${px + 0.7}" y="${y + 0.7}" width="${s * c.span - 1.4}" height="${s - 1.4}" fill="${fill}"/>`);
      out.push(symbolSvg(c.symbol, px, y, s * c.span, s, inkOn(fill), fill));
    });
  });
  // Jetes rabattus, sur le trait qui suit leur maille dans le sens du travail
  rows.forEach((r, i) => {
    if (!inPart(i)) return;
    const y = top + (rows.length - 1 - i) * s;
    r.cells.forEach((c, x) => {
      if (c.kind !== 'stitch' || c.yobo === undefined || x > x1 || x < x0) return;
      out.push(symbolSvg('yobo', left + (x + (r.side === 'RS' ? -0.5 : 0.5)) * s, y, s, s, '#000', '#fff'));
    });
  });
  // Marqueurs : un trait par suite de rangs ou ils gardent leur place
  const open = new Map<number, number>();
  for (let i = r0; i <= r1 + 1; i++) {
    const now = new Set(i <= r1 ? rows[i]?.marks : []);
    for (const [x, from] of open) {
      if (now.has(x)) continue;
      if (x >= x0 && x <= x1 + 1) out.push(markerLine(left + x * s, top + (rows.length - i) * s, top + (rows.length - from) * s, s));
      open.delete(x);
    }
    for (const x of now) if (!open.has(x)) open.set(x, i);
  }
  // Cadres de repetition
  for (const fr of chart.frames) {
    const y = top + (rows.length - 1 - fr.r1) * s;
    out.push(`<rect x="${left + fr.x0 * s}" y="${y}" width="${(fr.x1 - fr.x0 + 1) * s}" height="${(fr.r1 - fr.r0 + 1) * s}" `
      + `fill="none" stroke="#c0392b" stroke-width="${n2(s * 0.12)}"/>`);
  }
  if (opts.part) out.push('</svg>', ...labels);
  // Numeros des colonnes, de droite a gauche
  for (let x = x0; x <= x1 && opts.numbers !== false; x++) {
    const col = chart.width - x;
    if (chart.width > 30 && col % 5 !== 0 && col !== 1) continue;
    out.push(`<text x="${left + x * s + s / 2}" y="${partY + partH + s * 0.8}" font-size="${s * 0.5}" text-anchor="middle" `
      + `font-family="sans-serif">${col}</text>`);
  }
  if (opts.part) {
    const [w, h] = [partW + 2 * labelW, partH + s * 1.4];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${partX - labelW} ${partY - s * 0.2} ${w} ${h}">${out.join('')}</svg>\n`;
  }
  let height = top + gridH + s * 1.4;
  let width = Math.max(left + gridW + labelW, opts.title ? left + opts.title.length * s * 0.5 : 0);
  if (opts.legend !== false) {
    let y = height + s * 0.4;
    for (const it of legendItems(chart, lang)) {
      out.push(it.draw(left, y, s));
      const tx = left + s * (it.cells + 0.5);
      out.push(`<text x="${tx}" y="${y + s * 0.72}" font-size="${s * 0.6}" font-family="sans-serif">${esc(it.text)}</text>`);
      width = Math.max(width, tx + it.text.length * s * 0.33);
      y += s * 1.3;
    }
    height = y;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(width)}" height="${Math.ceil(height)}" `
    + `viewBox="0 0 ${Math.ceil(width)} ${Math.ceil(height)}"><rect width="100%" height="100%" fill="#fff"/>${out.join('')}</svg>\n`;
}

/** Legende seule, une entree par ligne. */
export function legendSvg(chart: Chart, lang: Lang, s = 20): string {
  const items = legendItems(chart, lang);
  const width = Math.max(...items.map((it) => s * (it.cells + 1) + it.text.length * s * 0.33), s);
  const lines = items.map((it, i) => it.draw(1, 1 + i * s * 1.3, s)
    + `<text x="${s * (it.cells + 0.5)}" y="${1 + s * (1.3 * i + 0.72)}" font-size="${s * 0.6}" font-family="sans-serif">${esc(it.text)}</text>`);
  const [w, h] = [Math.ceil(width), Math.ceil(items.length * s * 1.3 + 2)];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${lines.join('')}</svg>\n`;
}

function n2(v: number): string {
  return Number(v.toFixed(2)).toString();
}

function cableWidth(id: string): number {
  const m = /^(\d)\/(\d)/.exec(id);
  return m ? Number(m[1]) + Number(m[2]) : 1;
}
