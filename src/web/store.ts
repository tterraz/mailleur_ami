// Etat de l'application et abonnement des vues. Toute vue lit l'etat et le change par `set` ; aucune ne parle a une
// autre.

import { EMPTY, carry, moveTo } from '../app/index.ts';
import type { PatternDocument, Selection, Works } from '../app/index.ts';
import type { Chart } from '../chart/index.ts';
import type { Fabric, Piece } from '../model/index.ts';
import type { Lang } from '../text/index.ts';

/** Vue d'ou vient la selection : les autres la font defiler jusqu'a elle. */
export type Origin = 'text' | 'chart' | 'fabric' | 'panel';

/** PDF ouvert, montre a cote du diagramme. */
export interface PdfFile {
  name: string;
  /** Adresse locale du fichier (blob:). */
  url: string;
  page: number;
}

export interface State {
  doc: PatternDocument;
  /** Rang de la piece montree. */
  piece: number;
  /** Langue du patron ecrit et de la legende. */
  lang: Lang;
  /** Onglet du texte : patron reecrit, texte du fichier ouvert, ou PDF. */
  text: 'pattern' | 'source' | 'pdf';
  pdf: PdfFile | null;
  /** Ligne du texte d'origine a montrer (diagnostic choisi). */
  line?: number;
  /** Vue du milieu : diagramme, ou tricot dessine. */
  view: 'chart' | 'fabric';
  /** Cote d'une case du diagramme, en pixels. */
  cell: number;
  /** Largeur d'une maille du tricot dessine, en pixels. */
  scale: number;
  selection: Selection;
  origin: Origin;
  /** Mode suivi : le patron se tricote, il ne se modifie pas. */
  follow: boolean;
  /** Avancement de chaque ouvrage. */
  works: Works;
}

/** Ce que l'historique retient : tout ce que change une modification ou l'ouverture d'un autre patron. */
type Step = Pick<State, 'doc' | 'piece' | 'selection' | 'lang' | 'text'>;
const HISTORY = 300;

export type Listener = (state: State, previous: State | undefined) => void;

export class Store {
  state: State;
  private readonly listeners: Listener[] = [];
  private past: Step[] = [];
  private future: Step[] = [];

  constructor(state: State) {
    this.state = state;
  }

  subscribe(f: Listener): void {
    this.listeners.push(f);
    f(this.state, undefined);
  }

  set(change: Partial<State>): void {
    const previous = this.state;
    this.state = { ...previous, ...change };
    for (const f of this.listeners) f(this.state, previous);
  }

  select(selection: Selection, origin: Origin): void {
    this.set({ selection, origin });
  }

  /** Suivi de la piece montree : `done` etapes faites, et `within` points du rang suivant. */
  go(done: number, within = 0): void {
    const { works, doc, piece } = this.state;
    this.set({ works: moveTo(works, doc, piece, done, within, Date.now()), selection: EMPTY, origin: 'panel' });
  }

  /** Avancement quand le patron montre devient `doc`. */
  private carried(doc: PatternDocument): Works {
    return carry(this.state.works, this.state.doc, doc, Date.now());
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  private step(): Step {
    const { doc, piece, selection, lang, text } = this.state;
    return { doc, piece, selection, lang, text };
  }

  private record(): void {
    this.past = [...this.past.slice(-HISTORY + 1), this.step()];
    this.future = [];
  }

  /** Patron modifie, avec la selection qui suit. */
  commit(doc: PatternDocument, nodes: ReadonlySet<number>): void {
    this.record();
    this.set({ doc, works: this.carried(doc), selection: { nodes }, origin: 'chart', text: this.state.text === 'source' ? 'pattern' : this.state.text });
  }

  undo(): boolean {
    const s = this.past.pop();
    if (!s) return false;
    this.future.push(this.step());
    this.back(s);
    return true;
  }

  redo(): boolean {
    const s = this.future.pop();
    if (!s) return false;
    this.past.push(this.step());
    this.back(s);
    return true;
  }

  /** L'onglet du PDF n'a de sens que si le PDF est encore ouvert. */
  private back(s: Step): void {
    this.set({ ...s, works: this.carried(s.doc), text: s.text === 'pdf' && !this.state.pdf ? 'pattern' : s.text, origin: 'panel' });
  }

  /** Montre un autre patron, ou le meme relu (taille) en gardant la piece ; annulable, les modifications ne se perdent pas. */
  open(doc: PatternDocument, piece = 0, pdf: PdfFile | null = null): void {
    this.record();
    const works = this.carried(doc);
    const { line: _, ...rest } = this.state;
    this.state = rest;
    this.set({ doc, works, pdf, piece: piece < doc.fabrics.length ? piece : 0, selection: EMPTY, text: doc.pattern ? 'pattern' : 'source',
      lang: doc.lang });
  }
}

export function currentFabric(s: State): Fabric | undefined {
  return s.doc.fabrics[s.piece];
}

export function currentPiece(s: State): Piece | undefined {
  return s.doc.pattern?.pieces[s.piece];
}

export function currentChart(s: State): Chart | undefined {
  return s.doc.charts[s.piece];
}
