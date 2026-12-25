// Volet « Poser » de la fenetre des motifs : ou va le motif, avec son apercu sur la piece.

import type { Chart } from '../chart/index.ts';
import { planGarment, planMotif, plainRows, techniqueNotes } from '../motif/index.ts';
import type { Align, GarmentPlan, Layout, Motif, PiecePlan, Placing, Technique } from '../motif/index.ts';
import { byId, h } from './dom.ts';
import { drawPlaced } from './motif_draw.ts';
import type { Store } from './store.ts';

/** Attente avant de redessiner la piece, pour ne pas le faire a chaque maille dessinee (ms). */
const PAUSE = 120;
/** Hauteur de l'apercu des pieces, en pixels, au plus. */
const SIDE = 220;

/** Choix « toutes les pieces » de la liste. */
const EVERY = 'every';

/** Pose le motif ; `notes` : ce qu'il faut en dire. Rend la raison d'un refus. */
export type Place = (plans: readonly PiecePlan[], m: Motif, notes: readonly string[], technique: Technique) => string | undefined;

export class PlacePanel {
  private readonly store: Store;
  private readonly form = byId('place-form') as HTMLFormElement;
  private readonly piece = this.control<HTMLSelectElement>('piece');
  private readonly layout = this.control<HTMLSelectElement>('layout');
  private readonly notes = byId('place-notes');
  private motif: Motif | undefined;
  private gauge = { sts: 1, rows: 1 };
  private waiting: ReturnType<typeof setTimeout> | undefined;

  constructor(store: Store, place: Place, done: () => void) {
    this.store = store;
    this.form.oninput = () => this.refresh();
    this.piece.onchange = () => this.start();
    this.form.onsubmit = (e) => {
      e.preventDefault();
      const plan = this.plan();
      const refused = plan && this.motif ? place(plan.plans, this.motif, plan.notes, this.technique) : 'Aucune pièce.';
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

  get technique(): Technique {
    return this.input('technique').value as Technique;
  }

  private get every(): boolean {
    return this.piece.value === EVERY;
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
    const every = this.every && doc.fabrics.length > 1;
    this.piece.replaceChildren(...doc.fabrics.map((f, i) => h('option', { textContent: f.piece || `pièce ${i + 1}`, value: String(i) })),
      ...(doc.fabrics.length > 1 ? [h('option', { textContent: 'toutes les pièces', value: EVERY })] : []));
    this.piece.value = every ? EVERY : String(piece);
    const now = doc.fabrics.filter((_, i) => every || i === piece);
    this.input('technique').value = now.some((f) => f.double) ? 'double' : now.some((f) => f.intarsia) ? 'intarsia' : 'stranded';
    this.start();
  }

  /** Place proposee : la selection si elle depasse une maille, sinon la maille choisie, sinon apres les cotes. */
  /** Propose une frise : un motif repris du diagramme n'est pas a remettre sur les mailles choisies. */
  band(): void {
    this.layout.value = 'band';
    this.refresh();
  }

  private start(): void {
    const { chart } = this;
    const nodes = this.selection;
    for (const [value, off] of [['once', this.every], ['selection', nodes.size === 0]] as const) {
      (this.layout.querySelector(`option[value="${value}"]`) as HTMLOptionElement).disabled = off;
    }
    if (this.every && this.layout.value !== 'band') this.layout.value = 'all';
    if (!chart) {
      this.refresh();
      return;
    }
    const top = String(chart.rows.length);
    for (const name of ['first', 'last']) this.input(name).max = top;
    const plain = plainRows(chart);
    this.input('last').value = plain ? String(plain.last) : top;
    this.input('first').value = String(plain?.first ?? 1);
    this.input('edge').value = chart.construction === 'flat' ? '1' : '0';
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

  show(m: Motif, gauge: { sts: number; rows: number }): void {
    this.motif = m;
    this.gauge = gauge;
    this.refresh();
  }

  private refresh(): void {
    const layout = this.layout.value;
    const { every } = this;
    const show = (name: string, on: boolean): void => { (this.input(name).closest('label') as HTMLElement).hidden = !on; };
    show('gap', every);
    show('first', !every && layout !== 'selection');
    show('last', !every && layout === 'all');
    show('align', !every);
    show('column', !every && this.input('align').value === 'column');
    show('edge', !every && (layout === 'band' || layout === 'all'));
    show('complete', !every && layout !== 'once');
    clearTimeout(this.waiting);
    this.waiting = setTimeout(() => this.draw(), PAUSE);
  }

  private plan(): GarmentPlan | undefined {
    const plan = this.placed();
    return plan && { ...plan, notes: [...plan.notes, ...techniqueNotes(this.store.state.doc.charts, plan.plans, this.technique)] };
  }

  private placed(): GarmentPlan | undefined {
    const { chart, motif } = this;
    if (!motif) return undefined;
    const { doc } = this.store.state;
    const number = (name: string): number => this.input(name).valueAsNumber || 0;
    const layout = this.layout.value as Layout;
    if (this.every) return planGarment(doc.fabrics, doc.charts, motif, layout === 'band' ? 'band' : 'all', Math.max(0, number('gap')), doc.pattern?.joins);
    if (!chart) return undefined;
    const align = this.input('align').value;
    const how: Placing = { layout, first: number('first'), last: number('last'), edge: Math.max(0, number('edge')),
      complete: this.input('complete').checked, align: align === 'column' ? 'right' : align as Align, ...(align === 'column' ? { column: number('column') } : {}) };
    const plan = planMotif(chart, motif, how, this.selection);
    return { plans: [{ piece: Number(this.piece.value), plan }], notes: plan.warnings };
  }

  private draw(): void {
    const plan = this.plan();
    if (!plan || !this.motif || !this.form.closest('dialog')?.open) return;
    const { doc } = this.store.state;
    const colors = new Map(plan.plans.map((x) => [x.piece, x.plan.colors]));
    const shown = doc.charts.flatMap((chart, i) => ((this.every || colors.has(i)) && chart.width > 0 && chart.rows.length > 0 ? [{ chart, colors: colors.get(i) ?? new Map<number, number>() }] : []));
    drawPlaced(byId('place-preview') as HTMLCanvasElement, shown, doc.pattern?.yarns, this.motif, this.gauge, this.form.clientWidth, SIDE);
    this.tell(plan.notes.join(' '), plan.plans.every((x) => x.plan.colors.size === 0));
  }

  private tell(text: string, refused: boolean): void {
    this.notes.textContent = text;
    this.notes.classList.toggle('refused', refused);
  }
}
