// Apercu d'un patron pas encore cree : ses pieces cote a cote, une petite case par maille, a l'echelle de l'echantillon.

import { layoutChart } from '../chart/index.ts';
import type { Cell, Chart } from '../chart/index.ts';
import { stitch } from '../model/index.ts';
import type { Fabric, Pattern } from '../model/index.ts';

const YARN = '#e3d6bd';
const GAP = 10; // entre les pieces, en pixels
const HIGHEST = 260;

/** Part de noir posee sur la couleur du fil : l'envers se voit en creux, les changements de largeur en trait. */
function shade(symbol: string): number {
  const d = stitch(symbol);
  if (d?.category === 'increase' || d?.category === 'decrease' || d?.category === 'cable') return 0.6;
  if (symbol === 'hold' || symbol === 'waste') return 0.12;
  return d?.outputs[0]?.kind === 'purl' || d?.closes ? 0.3 : 0.06;
}

interface Box {
  chart: Chart;
  x: number;
  y: number;
}

/** Range les pieces par lignes dans `width` pixels ; rend leurs places et la hauteur prise. */
function shelves(charts: readonly Chart[], cw: number, ch: number, width: number): { boxes: Box[]; height: number; fits: boolean } {
  const boxes: Box[] = [];
  let [x, y, high, fits] = [0, 0, 0, true];
  for (const chart of charts) {
    const [w, h] = [chart.width * cw, chart.rows.length * ch];
    if (x > 0 && x + w > width) [x, y, high] = [0, y + high + GAP, 0];
    if (w > width) fits = false;
    boxes.push({ chart, x, y });
    x += w + GAP;
    high = Math.max(high, h);
  }
  return { boxes, height: y + high, fits };
}

export function clearPreview(canvas: HTMLCanvasElement): void {
  canvas.hidden = true;
}

/** `gauge` : mailles et rangs pour 10 cm. */
export function drawPreview(canvas: HTMLCanvasElement, fabrics: readonly Fabric[], yarns: Pattern['yarns'], gauge: { sts: number; rows: number }): void {
  const charts = fabrics.map(layoutChart).filter((c) => c.width > 0 && c.rows.length > 0);
  canvas.hidden = charts.length === 0;
  const width = canvas.parentElement?.clientWidth ?? 0;
  if (canvas.hidden || width === 0) return;
  // plus grande echelle (pixels par cm) ou tout tient
  const at = (scale: number): ReturnType<typeof shelves> => shelves(charts, (scale * 10) / gauge.sts, (scale * 10) / gauge.rows, width);
  let [low, high] = [0, 24];
  for (let k = 0; k < 20; k++) {
    const scale = (low + high) / 2;
    const s = at(scale);
    if (s.fits && s.height <= HIGHEST) low = scale;
    else high = scale;
  }
  const { boxes, height } = at(low);
  const [cw, ch] = [(low * 10) / gauge.sts, (low * 10) / gauge.rows];
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.max(1, Math.round(height * dpr));
  canvas.style.height = `${height}px`;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.scale(dpr, dpr);
  // cases pleines, un peu elargies : pas de fente entre voisines
  const fill = (n: number, style: string, x: number, y: number): void => {
    c.fillStyle = style;
    c.fillRect(x, y, n * cw + 0.3, ch + 0.3);
  };
  for (const { chart, x, y } of boxes) {
    chart.rows.forEach((r, i) => {
      const top = y + (chart.rows.length - 1 - i) * ch;
      eachRun(r.cells, (cell, from, n) => {
        if (cell.kind === 'none') return;
        fill(n, (cell.yarn !== undefined ? yarns?.[cell.yarn]?.color : undefined) ?? YARN, x + from * cw, top);
        fill(n, `rgba(40, 30, 25, ${cell.kind === 'idle' ? 0.12 : shade(cell.symbol)})`, x + from * cw, top);
      });
    });
  }
}

/** Suites de cases pareilles d'un rang. */
function eachRun(cells: readonly Cell[], visit: (c: Cell, from: number, n: number) => void): void {
  const key = (c: Cell): string => (c.kind === 'none' ? '' : `${c.kind} ${c.yarn ?? ''} ${c.kind === 'stitch' ? c.symbol : ''}`);
  for (let i = 0; i < cells.length;) {
    const first = cells[i] as Cell;
    let j = i + 1;
    while (j < cells.length && key(cells[j] as Cell) === key(first)) j++;
    visit(first, i, j - i);
    i = j;
  }
}
