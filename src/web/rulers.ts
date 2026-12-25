// Numeros de rangs et de colonnes du diagramme, colles aux bords de la vue quand il defile : ceux des rangs du cote ou l'on commence
// le rang, ceux des colonnes en bas. Diagramme entier dans la vue : ils sont a leur place, contre la grille.

import { startsRight } from '../chart/index.ts';
import type { Chart, ChartGeometry } from '../chart/index.ts';
import { h, svgMarkup } from './dom.ts';

/** Corps des numeros, en pixels : suit la case, mais reste lisible. */
const [FONT_MIN, FONT_MAX] = [9, 13];
/** Largeur d'un chiffre, en part du corps. */
const DIGIT = 0.6;
const PAD = 4;
/** Bande laissee au bord de la vue, ou passe la barre de defilement (`.ruler` dans `style.css`). */
const EDGE = 8;

/** Tous les combien ecrire un numero qui occupe `size` pixels, pour des cases de `cell` pixels. */
const every = (size: number, cell: number): number => [1, 5, 10].find((n) => n * cell >= size) ?? 20;
const kept = (n: number, step: number): boolean => step === 1 || n % step === 0 || n === 1;

export class Rulers {
  readonly right = h('div', { className: 'ruler right' });
  readonly left = h('div', { className: 'ruler left' });
  readonly bottom = h('div', { className: 'ruler bottom' });
  /** Place prise sur chaque bord de la vue, en pixels. */
  covers = { left: 0, right: 0, bottom: 0 };

  /** `width`, `height` : taille du dessin, dont les marges gardent la place des numeros. */
  show(chart: Chart | undefined, g: ChartGeometry | undefined, width = 0, height = 0): void {
    this.covers = { left: 0, right: 0, bottom: 0 };
    for (const x of [this.right, this.left, this.bottom]) x.hidden = !chart || !g;
    if (!chart || !g) return;
    const font = Math.min(FONT_MAX, Math.max(FONT_MIN, g.cell * 0.55));
    const long = (n: number): number => String(n).length * DIGIT * font;
    const text = (x: number, y: number, n: number, anchor: string): string =>
      `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${font}" text-anchor="${anchor}" font-family="sans-serif">${n}</text>`;

    const strip = Math.ceil(long(chart.rows[chart.rows.length - 1]?.number ?? 0) + 2 * PAD);
    const step = every(1.1 * font, g.cell);
    const rows = (right: boolean): string => svgMarkup(strip, height, chart.rows.map((r, i) =>
      (startsRight(chart, r) === right && kept(r.number, step)
        ? text(right ? PAD : strip - PAD, g.top + (g.rows - i - 0.5) * g.cell + 0.35 * font, r.number, right ? 'start' : 'end') : '')).join(''));
    this.right.innerHTML = rows(true);
    this.right.style.marginRight = `${width - g.left - g.columns * g.cell - strip - EDGE}px`;
    this.left.hidden = chart.rows.every((r) => startsRight(chart, r));
    this.left.innerHTML = this.left.hidden ? '' : rows(false);
    this.left.style.marginLeft = `${g.left - strip - EDGE}px`;

    const wide = Math.max(every(long(g.columns) + 3, g.cell), g.columns > 30 ? 5 : 1);
    const low = Math.ceil(1.6 * font);
    this.bottom.innerHTML = svgMarkup(width, low, Array.from({ length: g.columns }, (_, x) => {
      const n = g.columns - x;
      return kept(n, wide) ? text(g.left + (x + 0.5) * g.cell, 1.2 * font, n, 'middle') : '';
    }).join(''));
    this.bottom.style.marginBottom = `${height - g.top - g.rows * g.cell - low - EDGE}px`;
    this.covers = { left: this.left.hidden ? 0 : strip + EDGE, right: strip + EDGE, bottom: low + EDGE };
  }

  /** Point du dessin que designe un evenement sur un numero : juste au-dela de la grille ; undefined ailleurs. */
  aim(e: Event, g: ChartGeometry, x: number, y: number): [number, number] | undefined {
    const on = (e.target as Element | null)?.closest('.ruler');
    if (on === this.right) return [g.left + g.columns * g.cell + 1, y];
    if (on === this.left) return [g.left - 1, y];
    return on === this.bottom ? [x, g.top + g.rows * g.cell + 1] : undefined;
  }
}
