// Volet « Poser » de la fenetre des motifs : ou va le motif, avec son apercu sur la piece.

import type { Chart } from '../chart/index.ts';
import { plainRow, planMotif } from '../motif/index.ts';
import type { Align, Layout, Motif, Placing, Plan } from '../motif/index.ts';
import { byId, h } from './dom.ts';
import { drawPlaced } from './motif_draw.ts';
import type { Store } from './store.ts';

/** Attente avant de redessiner la piece, pour ne pas le faire a chaque maille dessinee (ms). */
const PAUSE = 120;
/** Plus grand cote de l'apercu de la piece, en pixels. */
const SIDE = 220;

/** Pose le motif ; rend la raison d'un refus. */
export type Place = (piece: number, m: Motif, plan: Plan) => string | undefined;

export class PlacePanel {
  private readonly store: Store;
  private readonly form = byId('place-form') as HTMLFormElement;
  private readonly piece = this.control<HTMLSelectElement>('piece');
  private readonly layout = this.control<HTMLSelectElement>('layout');
  private readonly notes = byId('place-notes');
  private motif: Motif | undefined;
  private ratio = 1;
  private waiting: ReturnType<typeof setTimeout> | undefined;

  constructor(store: Store, place: Place, done: () => void) {
    this.store = store;
    this.form.oninput = () => this.refresh();
    this.piece.onchange = () => this.start();
    this.form.onsubmit = (e) => {
      e.preventDefault();
      const plan = this.plan();
      const refused = plan && this.motif ? place(Number(this.piece.value), this.motif, plan) : 'Aucune pièce.';
      if (refused === undefined) done();
      else this.tell(refused, true);
    };
  }

  private control<T extends HTMLElement>(name: string): T {
    return this.form.elements.namedItem(name) as unknown as T;
  }

  private input(name: string): HTMLInputElement {
    return this.control<HTMLInputElement>(name);
  }

  private get chart(): Chart | undefined {
    return this.store.state.doc.charts[Number(this.piece.value)];
  }

  /** Mailles choisies sur le diagramme, si c'est celui de cette piece. */
  private get selection(): ReadonlySet<number> {
    const { piece, selection } = this.store.state;
    return piece === Number(this.piece.value) ? selection.nodes : new Set();
  }

  /** A l'ouverture : les pieces du patron montre. */
  open(): void {
    const { doc, piece } = this.store.state;
    this.piece.replaceChildren(...doc.fabrics.map((f, i) => h('option', { textContent: f.piece || `pièce ${i + 1}`, value: String(i) })));
    this.piece.value = String(piece);
    this.start();
  }

  /** Place proposee : la selection si elle depasse une maille, sinon la maille choisie, sinon apres les cotes. */
  private start(): void {
    const { chart } = this;
    if (!chart) return;
    const top = String(chart.rows.length);
    for (const name of ['first', 'last']) this.input(name).max = top;
    this.input('last').value = top;
    this.input('first').value = String(plainRow(chart));
    this.input('edge').value = chart.construction === 'flat' ? '1' : '0';
    const nodes = this.selection;
    const option = this.layout.querySelector('option[value="selection"]') as HTMLOptionElement;
    option.disabled = nodes.size === 0;
    if (nodes.size > 1) this.layout.value = 'selection';
    else if (this.layout.value === 'selection') this.layout.value = 'once';
    const align = this.control<HTMLSelectElement>('align');
    if (nodes.size === 1) {
      const row = chart.rows.find((r) => r.cells.some((c) => c.kind === 'stitch' && nodes.has(c.node)));
      const x = row?.cells.findIndex((c) => c.kind === 'stitch' && nodes.has(c.node)) ?? 0;
      this.layout.value = 'once';
      this.input('first').value = String(row?.number ?? 1);
      this.input('column').value = String(chart.width - x);
      align.value = 'column';
    } else align.value = chart.construction === 'round' ? 'right' : 'centre';
    this.refresh();
  }

  show(m: Motif, ratio: number): void {
    this.motif = m;
    this.ratio = ratio;
    this.refresh();
  }

  private refresh(): void {
    const layout = this.layout.value;
    const show = (name: string, on: boolean): void => { (this.input(name).closest('label') as HTMLElement).hidden = !on; };
    show('first', layout !== 'selection');
    show('last', layout === 'all');
    show('column', this.input('align').value === 'column');
    show('edge', layout === 'band' || layout === 'all');
    show('complete', layout !== 'once');
    clearTimeout(this.waiting);
    this.waiting = setTimeout(() => this.draw(), PAUSE);
  }

  private plan(): Plan | undefined {
    const { chart, motif } = this;
    if (!chart || !motif) return undefined;
    const align = this.input('align').value;
    const number = (name: string): number => this.input(name).valueAsNumber || 0;
    const how: Placing = { layout: this.layout.value as Layout, first: number('first'), last: number('last'), edge: Math.max(0, number('edge')),
      complete: this.input('complete').checked, align: align === 'column' ? 'right' : align as Align, ...(align === 'column' ? { column: number('column') } : {}) };
    return planMotif(chart, motif, how, this.selection);
  }

  private draw(): void {
    const plan = this.plan();
    if (!plan || !this.chart || !this.motif || !this.form.closest('dialog')?.open) return;
    drawPlaced(byId('place-preview') as HTMLCanvasElement, this.chart, this.store.state.doc.pattern?.yarns, this.motif, plan.colors, this.ratio, SIDE, SIDE);
    this.tell(plan.warnings.join(' '), plan.colors.size === 0);
  }

  private tell(text: string, refused: boolean): void {
    this.notes.textContent = text;
    this.notes.classList.toggle('refused', refused);
  }
}
