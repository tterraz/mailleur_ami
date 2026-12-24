// Grille du motif : une case par maille, a ses proportions ; le pointeur y dessine.

import { colorAt } from '../motif/index.ts';
import type { Float, Motif, Point } from '../motif/index.ts';
import { context } from './motif_draw.ts';
import { pinch } from './pinch.ts';

/** Marges des numeros : rangs a droite, mailles dessous. */
const RIGHT = 30;
const BELOW = 18;
const SMALLEST = 4;
const LARGEST = 60;

export interface Strokes {
  /** Debut, suite et fin d'un trait ; `erase` : bouton droit. */
  begin(at: Point, erase: boolean): void;
  extend(at: Point): void;
  end(): void;
  /** Deuxieme doigt pose : le trait commence n'en etait pas un. */
  drop(): void;
  zoom(by: number): void;
}

export class MotifGrid {
  private readonly canvas: HTMLCanvasElement;
  private readonly host: HTMLElement;
  private motif: Motif | undefined;
  private ratio = 1;
  /** Agrandissement par rapport a la grille entiere. */
  private zoomed = 1;
  private down = false;

  constructor(host: HTMLElement, strokes: Strokes) {
    this.host = host;
    this.canvas = host.querySelector('canvas') as HTMLCanvasElement;
    this.canvas.oncontextmenu = (e) => e.preventDefault();
    // Un doigt dessine ; deux deplacent la grille et l'agrandissent
    pinch(host, () => this.cell, (to) => strokes.zoom(to / this.cell));
    this.canvas.onpointerdown = (e) => {
      if (!e.isPrimary) {
        if (this.down) strokes.drop();
        this.down = false;
        return;
      }
      const at = this.at(e);
      if (!at || (e.button !== 0 && e.button !== 2)) return;
      this.canvas.setPointerCapture(e.pointerId);
      this.down = true;
      strokes.begin(at, e.button === 2);
    };
    this.canvas.onpointermove = (e) => {
      const at = this.down ? this.at(e, true) : undefined;
      if (at) strokes.extend(at);
    };
    this.canvas.onpointerup = this.canvas.onpointercancel = () => {
      if (this.down) strokes.end();
      this.down = false;
    };
  }

  zoom(by: number): void {
    this.zoomed = Math.min(12, Math.max(1, this.zoomed * by));
  }

  /** Largeur d'une case. */
  private get cell(): number {
    if (!this.motif) return 1;
    const { width, height } = this.motif;
    const room = Math.min((this.host.clientWidth - RIGHT - 2) / width, (Math.max(240, window.innerHeight * 0.55) - BELOW) * this.ratio / height, 30);
    return Math.min(LARGEST, Math.max(SMALLEST, room * this.zoomed));
  }

  /** Case sous le pointeur ; `beyond` : meme hors de la grille, pour finir un trait. */
  private at(e: PointerEvent, beyond = false): Point | undefined {
    if (!this.motif) return undefined;
    const b = this.canvas.getBoundingClientRect();
    const [x, up] = [Math.floor((e.clientX - b.left) / this.cell), Math.floor(((e.clientY - b.top) * this.ratio) / this.cell)];
    const y = this.motif.height - 1 - up;
    return beyond || (x >= 0 && x < this.motif.width && y >= 0 && y < this.motif.height) ? { x, y } : undefined;
  }

  draw(m: Motif, ratio: number, floats: readonly Float[]): void {
    this.motif = m;
    this.ratio = ratio;
    const w = this.cell;
    const h = w / ratio;
    const [wide, high] = [m.width * w, m.height * h];
    const c = context(this.canvas, wide + RIGHT, high + BELOW);
    if (!c) return;
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        c.fillStyle = m.colors[colorAt(m, x, y)] ?? '#fff';
        c.fillRect(x * w, high - (y + 1) * h, w + 0.4, h + 0.4);
      }
    }
    // Traits plus marques toutes les 5 mailles depuis la droite et tous les 5 rangs depuis le bas, comme on les compte
    const rule = (i: number, x0: number, y0: number, x1: number, y1: number): void => {
      if (w < 7 && i % 5 !== 0) return;
      c.strokeStyle = i % 5 === 0 ? 'rgba(110, 100, 90, .95)' : 'rgba(128, 120, 110, .5)';
      c.lineWidth = i % 10 === 0 ? 1.6 : 1;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.stroke();
    };
    for (let i = 0; i <= m.width; i++) rule(i, wide - i * w, 0, wide - i * w, high);
    for (let i = 0; i <= m.height; i++) rule(i, 0, high - i * h, wide, high - i * h);
    c.strokeStyle = 'rgba(110, 100, 90, .95)';
    c.lineWidth = 1;
    c.strokeRect(0.5, 0.5, wide - 1, high - 1);
    c.fillStyle = '#766c60';
    c.font = '11px system-ui, sans-serif';
    c.textBaseline = 'middle';
    const step = (size: number): number => (size >= 12 ? 1 : size * 5 >= 12 ? 5 : 10);
    for (let i = 1; i <= m.height; i++) if (i === 1 || i % step(h) === 0) c.fillText(String(i), wide + 6, high - (i - 0.5) * h);
    c.textAlign = 'center';
    for (let i = 1; i <= m.width; i++) if (i === 1 || i % step(w * 0.75) === 0) c.fillText(String(i), wide - (i - 0.5) * w, high + 10);
    // Fils flottants trop longs, soulignes ; l'un d'eux peut passer d'un motif au suivant
    c.strokeStyle = '#e53935';
    c.lineWidth = Math.min(2, Math.max(1, h / 9));
    c.beginPath();
    for (const { x, y, length } of floats) {
      const level = high - (y + 0.5) * h;
      const first = Math.min(length, m.width - x);
      c.moveTo(x * w + 1, level);
      c.lineTo((x + first) * w - 1, level);
      if (length > first) {
        c.moveTo(1, level);
        c.lineTo((length - first) * w - 1, level);
      }
    }
    c.stroke();
  }
}
