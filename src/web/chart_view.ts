// Diagramme : dessin de `chartSvg` et, par-dessus, un calque pour la selection. Les cases sont retrouvees par leur
// position (`cellAt`), sans evenement par case : le dessin d'un grand tricot reste une seule image.

import { EMPTY, cellRuns, describe, progressOf, selectCells, siblings, toggle } from '../app/index.ts';
import type { CellRef, Selection } from '../app/index.ts';
import { cellAt, cellOrigin, chartGeometry, chartSvg, startsRight } from '../chart/index.ts';
import { workOrder } from '../model/index.ts';
import type { Chart, ChartGeometry } from '../chart/index.ts';
import type { Fabric } from '../model/index.ts';
import { h, svgMarkup } from './dom.ts';
import { pinch } from './pinch.ts';
import { Rulers } from './rulers.ts';
import { choosesByTouch, currentChart, currentFabric, seesBack, shownChart, shownYarns } from './store.ts';
import type { State, Store } from './store.ts';

const CELL_MIN = 6;
const CELL_MAX = 40;

export class ChartView {
  private readonly store: Store;
  private readonly host: HTMLElement;
  private readonly status: (text: string) => void;
  private readonly drawing = h('div');
  private readonly overlay = h('div', { className: 'overlay' });
  private readonly rulers = new Rulers();
  private readonly canvas = h('div', { className: 'canvas' }, this.drawing, this.overlay, this.rulers.left, this.rulers.right, this.rulers.bottom);
  private geometry: ChartGeometry | undefined;
  /** Premiere case d'un rectangle, gardee pour l'etendre avec Maj. */
  private anchor: CellRef | undefined;
  /** Rectangle en cours et selection a laquelle il s'ajoute (Ctrl). */
  private drag: { from: CellRef; base: Selection | undefined; moved: boolean } | undefined;

  constructor(store: Store, tools: HTMLElement, host: HTMLElement, status: (text: string) => void) {
    this.store = store;
    this.host = host;
    this.status = status;
    host.append(this.canvas);
    const zoom = (textContent: string, title: string, cell: () => number): HTMLButtonElement =>
      h('button', { className: 'tab', textContent, title, onclick: () => this.zoom(cell()) });
    tools.append(zoom('−', 'Réduire', () => store.state.cell / 1.2), zoom('+', 'Agrandir', () => store.state.cell * 1.2),
      zoom('Recadrer', 'Voir toute la largeur', () => this.fit()));
    this.canvas.addEventListener('pointerdown', (e) => this.down(e));
    this.canvas.addEventListener('pointermove', (e) => this.move(e));
    this.canvas.addEventListener('pointerup', () => (this.drag = undefined));
    this.canvas.addEventListener('pointercancel', () => (this.drag = undefined));
    this.canvas.addEventListener('pointerleave', () => status(''));
    // Au doigt, glisser fait defiler, sauf avec « Selectionner » : seul le toucher bref choisit.
    this.canvas.addEventListener('click', (e) => {
      if ((e as PointerEvent).pointerType === 'touch' && !choosesByTouch(store.state)) this.pick(e, undefined);
    });
    host.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      this.zoom(store.state.cell * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    }, { passive: false });
    pinch(host, () => store.state.cell, (cell) => this.zoom(cell));
    store.subscribe((s, p) => this.update(s, p));
  }

  /** Cote de case qui montre toute la largeur du diagramme. */
  fit(): number {
    const c = shownChart(this.store.state);
    return c ? Math.floor((this.host.clientWidth - 24) / (c.width + 4)) : this.store.state.cell;
  }

  zoom(cell: number): void {
    const to = Math.min(CELL_MAX, Math.max(CELL_MIN, Math.round(cell)));
    if (to !== this.store.state.cell) this.store.set({ cell: to });
  }

  /** Montre la premiere maille : en bas a droite. */
  home(): void {
    this.host.scrollTo({ left: this.host.scrollWidth, top: this.host.scrollHeight });
  }

  private update(s: State, p: State | undefined): void {
    const chart = shownChart(s);
    const moved = !p || s.doc.source !== p.doc.source || s.piece !== p.piece || s.motif !== p.motif;
    const redraw = moved || s.doc !== p.doc || s.cell !== p.cell || seesBack(s) !== seesBack(p);
    if (redraw) {
      if (moved) this.anchor = this.drag = undefined;
      // Changement d'echelle : le milieu de la vue reste en place.
      const { scrollLeft, scrollTop, clientWidth, clientHeight } = this.host;
      const ratio = p ? s.cell / p.cell : 1;
      // Colonnes ou rangs ajoutes, retires par une modification : la premiere maille (en bas a droite) sert de repere.
      const old = this.geometry;
      const yarns = shownYarns(s);
      this.geometry = chart && chart.rows.length > 0 ? chartGeometry(chart, { cell: s.cell }) : undefined;
      if (chart && this.geometry) {
        this.drawing.innerHTML = chartSvg(chart, { cell: s.cell, legend: false, numbers: false, ...(yarns ? { yarns } : {}) });
      } else {
        this.drawing.replaceChildren(h('p', { className: 'empty', textContent: 'Pas de diagramme : aucun rang lu.' }));
      }
      const drawn = this.drawing.querySelector('svg');
      this.rulers.show(this.geometry && chart, this.geometry, drawn?.width.baseVal.value, drawn?.height.baseVal.value);
      if (moved) this.home();
      else {
        const g = this.geometry;
        const [dx, dy] = old && g ? [(g.columns - old.columns) * g.cell, (g.rows - old.rows) * g.cell] : [0, 0];
        this.host.scrollTo({ left: (scrollLeft + clientWidth / 2) * ratio - clientWidth / 2 + dx,
          top: (scrollTop + clientHeight / 2) * ratio - clientHeight / 2 + dy });
      }
    }
    const advanced = s.follow && (s.works !== p?.works || s.follow !== p.follow);
    if (redraw || s.selection !== p?.selection || s.follow !== p.follow || advanced) this.mark(s);
    if (s.follow && (redraw || advanced)) this.revealRow(s);
  }

  /** Rang en cours du suivi : son indice dans le diagramme (-1 avant le premier rang), et ses cases deja faites. */
  private working(s: State): { r: number; done: ReadonlySet<number> } | undefined {
    const chart = shownChart(s);
    const f = currentFabric(s);
    if (!s.follow || !chart || !f) return undefined;
    const { done, within } = progressOf(s.works, s.doc, s.piece);
    const row = f.rows[done - 1];
    const r = done > f.rows.length ? chart.rows.length : chart.rows.findIndex((x) => x.number === done);
    return { r, done: new Set(row ? workOrder(row).slice(0, within) : []) };
  }

  /** Rangs faits voiles, rang en cours encadre. */
  private progress(s: State, g: ChartGeometry, chart: Chart): string {
    const w = this.working(s);
    if (!w) return '';
    const band = (cls: string, r0: number, r1: number): string => {
      const { x, y } = cellOrigin(g, 0, r1);
      return `<rect class="${cls}" x="${x}" y="${y}" width="${g.columns * g.cell}" height="${(r1 - r0 + 1) * g.cell}"/>`;
    };
    const made = cellRuns(chart, w.done).map(({ r, x0, x1 }) => {
      const { x, y } = cellOrigin(g, x0, r);
      return `<rect class="made" x="${x}" y="${y}" width="${(x1 - x0 + 1) * g.cell}" height="${g.cell}"/>`;
    }).join('');
    return (w.r > 0 ? band('made', 0, w.r - 1) : '') + made + (w.r >= 0 && w.r < g.rows ? band('now', w.r, w.r) : '');
  }

  /** Amene le rang en cours au milieu de la vue, du cote ou l'on tricote. */
  revealRow(s: State): void {
    const g = this.geometry;
    const chart = shownChart(s);
    const w = this.working(s);
    if (!g || !chart || !w) return;
    const r = Math.min(g.rows - 1, Math.max(0, w.r));
    const row = chart.rows[r];
    const right = !row || startsRight(chart, row);
    const xs = cellRuns(chart, w.done).flatMap(({ x0, x1 }) => [x0, x1]);
    const x = xs.length > 0 ? (right ? Math.min(...xs) : Math.max(...xs)) : right ? g.columns - 1 : 0;
    const at = cellOrigin(g, x, r);
    this.host.scrollTo({ left: at.x - this.host.clientWidth / 2, top: at.y - this.host.clientHeight / 2 });
  }

  private mark(s: State): void {
    const g = this.geometry;
    const chart = shownChart(s);
    const f = currentFabric(s);
    if (!g || !chart || !f || !s.doc.pattern) {
      this.overlay.replaceChildren();
      return;
    }
    const rects = (nodes: ReadonlySet<number>, cls: string): string => cellRuns(chart, nodes).map(({ r, x0, x1 }) => {
      const { x, y } = cellOrigin(g, x0, r);
      return `<rect class="${cls}" x="${x}" y="${y}" width="${(x1 - x0 + 1) * g.cell}" height="${g.cell}"/>`;
    }).join('');
    const { width, height } = this.drawing.getBoundingClientRect();
    this.overlay.innerHTML = svgMarkup(width, height, this.progress(s, g, chart)
      + (s.follow ? '' : rects(siblings(s.doc.pattern, f, s.selection), 'same')) + rects(s.selection.nodes, 'sel'));
    if (s.origin !== 'chart') this.reveal(s.selection);
  }

  /** Fait defiler jusqu'a la premiere suite de cases choisies si aucune n'est visible. */
  private reveal(sel: Selection): void {
    const g = this.geometry;
    const chart = shownChart(this.store.state);
    if (!g || !chart) return;
    const at = cellRuns(chart, sel.nodes).map(({ r, x1 }) => cellOrigin(g, x1, r));
    const box = this.host;
    const { left, right, bottom } = this.rulers.covers;
    const seen = at.some(({ x, y }) => x >= box.scrollLeft + left && x + g.cell <= box.scrollLeft + box.clientWidth - right
      && y >= box.scrollTop && y + g.cell <= box.scrollTop + box.clientHeight - bottom);
    const first = at[0];
    if (seen || !first) return;
    box.scrollTo({ left: first.x - box.clientWidth / 2, top: first.y - box.clientHeight / 2 });
  }

  private at(e: MouseEvent): CellRef | undefined {
    const g = this.geometry;
    if (!g) return undefined;
    const box = this.canvas.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    return cellAt(g, ...(this.rulers.aim(e, g, x, y) ?? [x, y] as const));
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === 'touch' && !e.isPrimary) this.drag = undefined; // un second doigt : on pince
    if (e.button !== 0 || (e.pointerType === 'touch' && (!e.isPrimary || !choosesByTouch(this.store.state)))) return;
    e.preventDefault();
    const cell = this.pick(e, this.anchor);
    if (!cell) return;
    this.drag = { from: e.shiftKey && this.anchor ? this.anchor : cell,
      base: e.ctrlKey || e.metaKey ? this.store.state.selection : undefined, moved: false };
    this.canvas.setPointerCapture(e.pointerId);
  }

  /** Clic : une case (Maj : jusqu'a l'ancre, Ctrl : ajouter ou retirer), un rang ou une colonne par son numero. */
  private pick(e: MouseEvent, anchor: CellRef | undefined): CellRef | undefined {
    const s = this.store.state;
    const chart = shownChart(s);
    const f = currentFabric(s);
    const cell = this.at(e);
    const top = chart ? chart.rows.length - 1 : 0;
    if (!chart || !f || !cell || (cell.r < 0 && (cell.x < 0 || cell.x >= chart.width))) {
      this.store.select(EMPTY, 'chart');
      return undefined;
    }
    const inside = cell.x >= 0 && cell.x < chart.width && cell.r >= 0;
    if (inside && this.advance(s, chart, f, cell)) return undefined;
    const from = e.shiftKey && anchor ? anchor : cell;
    const more = inside ? selectCells(chart, from, cell)
      : cell.r < 0 ? selectCells(chart, { x: from.x, r: 0 }, { x: cell.x, r: top })
      : selectCells(chart, { x: 0, r: from.r }, { x: chart.width - 1, r: cell.r });
    if (from === cell) this.anchor = cell; // Maj : aussi d'un numero a l'autre
    this.store.select(e.ctrlKey || e.metaKey ? toggle(s.selection, more) : more, 'chart');
    return inside ? cell : undefined;
  }

  /** Suivi : une maille du rang en cours marque ou l'on en est (de nouveau la meme : juste avant elle). */
  private advance(s: State, chart: Chart, f: Fabric, { x, r }: CellRef): boolean {
    const c = chart.rows[r]?.cells[x];
    if (this.working(s)?.r !== r || c?.kind !== 'stitch') return false;
    const { done, within } = progressOf(s.works, s.doc, s.piece);
    const n = workOrder(f.rows[done - 1]!).indexOf(c.node) + 1;
    this.store.go(done, n === within ? n - 1 : n);
    return true;
  }

  private move(e: PointerEvent): void {
    const s = this.store.state;
    const chart = shownChart(s);
    const f = currentFabric(s);
    const cell = this.at(e);
    if (!chart || !f || !cell) return;
    const one = selectCells(chart, cell, cell);
    this.status(cell.x >= 0 && cell.x < chart.width && cell.r >= 0 ? describe(f, currentChart(s) ?? chart, one, s.lang) : '');
    if (!this.drag || !e.isPrimary || (!this.drag.moved && cell.x === this.drag.from.x && cell.r === this.drag.from.r)) return;
    this.drag.moved = true;
    const box = selectCells(chart, this.drag.from, cell);
    const base = this.drag.base;
    this.store.select(base ? { nodes: new Set([...base.nodes, ...box.nodes]) } : box, 'chart');
  }
}
