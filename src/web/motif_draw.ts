// Dessins d'un motif : vignette, tricot repete, et place sur le diagramme d'une piece.

import type { Chart } from '../chart/index.ts';
import type { Pattern } from '../model/index.ts';
import { colorAt } from '../motif/index.ts';
import type { Motif } from '../motif/index.ts';
import { yarnColor } from '../render/index.ts';
import { arrange } from './preview.ts';

/** Contexte d'une toile de `width` sur `height` pixels de la page, nette sur tout ecran. */
export function context(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D | null {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const c = canvas.getContext('2d');
  c?.scale(dpr, dpr);
  return c;
}

/** Cases pleines, dans un carre de `side` pixels ; `ratio` : largeur d'une maille pour une hauteur de 1. */
export function drawThumb(canvas: HTMLCanvasElement, m: Motif, ratio: number, side: number): void {
  const ch = Math.min(side / (m.width * ratio), side / m.height);
  const c = context(canvas, m.width * ratio * ch, m.height * ch);
  if (!c) return;
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      c.fillStyle = m.colors[colorAt(m, x, y)] ?? '#fff';
      c.fillRect(x * ratio * ch, (m.height - 1 - y) * ch, ratio * ch + 0.4, ch + 0.4);
    }
  }
}

/** Motif repete, en mailles endroit ; au moins deux fois sur la largeur. */
export function drawKnit(canvas: HTMLCanvasElement, m: Motif, ratio: number, width: number, height: number): void {
  const c = context(canvas, width, height);
  if (!c) return;
  const w = Math.max(2.5, Math.min(13, width / (2.2 * m.width)));
  const h = w / ratio;
  c.fillStyle = m.colors[0] ?? '#fff';
  c.fillRect(0, 0, width, height);
  c.fillStyle = 'rgba(0, 0, 0, .35)';
  c.fillRect(0, 0, width, height);
  c.lineWidth = 0.5;
  c.strokeStyle = 'rgba(0, 0, 0, .28)';
  const half = (x: number, y: number, side: 1 | -1): void => {
    c.moveTo(x, y + 0.42 * h);
    c.lineTo(x + side * 0.47 * w, y - 0.42 * h);
    c.lineTo(x + side * 0.47 * w, y + 0.42 * h);
    c.lineTo(x, y + 1.26 * h);
    c.closePath();
  };
  // Du haut vers le bas : la pointe d'une maille recouvre celle du rang d'en dessous
  for (let r = Math.ceil(height / h); r >= -1; r--) {
    for (let x = 0; x * w < width; x++) {
      const y = ((r % m.height) + m.height) % m.height;
      c.fillStyle = m.colors[colorAt(m, x % m.width, y)] ?? '#fff';
      c.beginPath();
      half((x + 0.5) * w, height - (r + 1) * h, -1);
      half((x + 0.5) * w, height - (r + 1) * h, 1);
      c.fill();
      if (w > 5) c.stroke();
    }
  }
}

/** Pieces a plat, chacune avec le motif pose : `colors`, teinte par maille. */
export function drawPlaced(canvas: HTMLCanvasElement, pieces: readonly { chart: Chart; colors: ReadonlyMap<number, number> }[], yarns: Pattern['yarns'],
  m: Motif, gauge: { sts: number; rows: number }, width: number, highest: number): void {
  const { boxes, height, cw, ch } = arrange(pieces.map((p) => p.chart), gauge, width, highest);
  const right = Math.max(1, ...boxes.map(({ chart, x }) => x + chart.width * cw));
  const c = context(canvas, right, height);
  if (!c) return;
  const bare = Object.keys(yarns ?? {}).length === 0 ? m.colors[0] : undefined; // un patron sans fil nomme prendra le fond du motif
  boxes.forEach(({ chart, x: left, y: up }, k) => {
    const colors = pieces[k]?.colors;
    chart.rows.forEach((r, i) => r.cells.forEach((cell, x) => {
      if (cell.kind === 'none') return;
      const color = cell.kind === 'stitch' ? colors?.get(cell.node) ?? 0 : 0;
      const [at, top] = [left + x * cw, up + (chart.rows.length - 1 - i) * ch];
      c.fillStyle = (color === 0 ? bare ?? yarnColor(yarns, cell.yarn) : m.colors[color]) ?? '#fff';
      c.fillRect(at, top, cw + 0.4, ch + 0.4);
      if (cell.kind === 'stitch' && cell.symbol !== 'k') {
        c.fillStyle = 'rgba(40, 30, 25, .22)';
        c.fillRect(at, top, cw + 0.4, ch + 0.4);
      }
    }));
    c.strokeStyle = 'rgba(40, 30, 25, .35)';
    c.strokeRect(left + 0.5, up + 0.5, chart.width * cw - 1, chart.rows.length * ch - 1);
  });
}
