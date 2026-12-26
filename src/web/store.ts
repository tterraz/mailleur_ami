// Etat de l'application et abonnement des vues. Toute vue lit l'etat et le change par `set` ; aucune ne parle a une
// autre.

import { EMPTY, carry, moveTo, nextCopy } from '../app/index.ts';
import type { PatternDocument, Selection, Wear, Works } from '../app/index.ts';
import { backChart, cropChart } from '../chart/index.ts';
import type { Chart, ChartPart } from '../chart/index.ts';
import { backYarns } from '../model/index.ts';
import type { Fabric, Pattern, Piece } from '../model/index.ts';
import { garments } from '../render/index.ts';
import type { Garment, Stand } from '../render/index.ts';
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
  /** Le navigateur sait dessiner en volume. */
  volume: boolean;
  /** Ouvrage assemble tel qu'il se porte, si le patron s'y prete ; sinon etale au sol. */
  worn: boolean;
  /** Glisser choisit les mailles d'un rectangle, au doigt aussi (`choosesByTouch`) ; en volume, a la souris de meme. */
  choosing: boolean;
  /** Dos d'une piece en tricot double (`seesBack`). */
  back: boolean;
  /** « Motif seul » : partie du diagramme montree (`shownChart`) ; null : la piece entiere. */
  motif: ChartPart | null;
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
    // Autre piece, colonnes ou rangs changes, suivi : la partie montree n'a plus de sens
    if (previous.motif && !sameGrid(this.state, previous)) this.state.motif = null;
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

  /** La piece montree est finie : au suivant de ses exemplaires. */
  again(): void {
    const { works, doc, piece } = this.state;
    this.set({ works: nextCopy(works, doc, piece, Date.now()), selection: EMPTY, origin: 'panel' });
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

  /** Patron modifie, avec la selection qui suit ; `piece`, `works` : si les pieces ont change de place. */
  commit(doc: PatternDocument, nodes: ReadonlySet<number>, piece = this.state.piece, works = this.carried(doc)): void {
    this.record();
    this.set({ doc, works, piece, selection: { nodes }, origin: 'chart', text: this.state.text === 'source' ? 'pattern' : this.state.text });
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
    const pdf = s.doc.id === this.state.doc.id ? this.state.pdf : null;
    this.set({ ...s, pdf, works: this.carried(s.doc), text: s.text === 'pdf' && !pdf ? 'pattern' : s.text, origin: 'panel' });
  }

  /** Montre un autre patron, ou le meme relu (taille) en gardant la piece ; annulable, les modifications ne se perdent pas.
      `works` : avancement garde avec un ouvrage qu'on rouvre. */
  open(doc: PatternDocument, piece = 0, pdf: PdfFile | null = null, works = this.carried(doc)): void {
    this.record();
    const { line: _, ...rest } = this.state;
    this.state = rest;
    this.set({ doc, works, pdf, piece: piece < doc.fabrics.length ? piece : 0, selection: EMPTY, text: doc.pattern ? 'pattern' : 'source',
      lang: doc.lang });
  }
}

function sameGrid(a: State, b: State): boolean {
  const [x, y] = [currentChart(a), currentChart(b)];
  return !a.follow && a.piece === b.piece && a.doc.id === b.doc.id && x?.width === y?.width && x?.rows.length === y?.rows.length;
}

/** Un doigt qui glisse choisit au lieu de faire defiler ; en suivi, il defile toujours. */
export const choosesByTouch = (s: State): boolean => s.choosing && !s.follow;

export function currentFabric(s: State): Fabric | undefined {
  return s.doc.fabrics[s.piece];
}

const split = new WeakMap<PatternDocument, readonly Garment[]>();
/** Ouvrage dont fait partie la piece montree. */
function garment({ doc, piece }: State): Garment | undefined {
  let known = split.get(doc);
  if (!known) split.set(doc, (known = doc.pattern ? garments(doc.pattern, doc.fabrics) : []));
  return known.find((g) => g.pieces.includes(piece));
}

/** Type de l'ouvrage montre : celui devine, ceux qu'il admet, et celui choisi a la place ; `piece` : nom qui retient ce choix. */
export interface Kind {
  piece: string;
  guess: Stand | undefined;
  stands: readonly Stand[];
  chosen: Wear | undefined;
}

export function kindOf(s: State): Kind | undefined {
  const g = garment(s);
  const piece = g?.fabrics[0]?.piece;
  if (!g || piece === undefined) return undefined;
  const wear = s.doc.wears?.[piece];
  // Patron modifie depuis : le choix peut ne plus convenir
  return { piece, guess: g.stand, stands: g.stands, chosen: wear === 'pieces' || (wear && g.stands.includes(wear)) ? wear : undefined };
}

/** Mannequin de l'ouvrage montre ; aucun : ses pieces se montrent une a une. */
export function standOf(s: State): Stand | undefined {
  const kind = kindOf(s);
  return kind?.chosen === 'pieces' ? undefined : kind?.chosen ?? kind?.guess;
}

/** Tricot montre en volume : ouvrage porte, ou etale au sol ; a defaut de corps qui convienne, la piece en rond etalee. */
export interface Solid {
  as: 'worn' | 'laid';
  stand: Stand | undefined;
  pattern: Pattern;
  fabrics: readonly Fabric[];
  /** Rang de ces pieces dans le patron ouvert. */
  pieces: readonly number[];
  /** Tricot double retourne, le dos dehors. */
  back: boolean;
}

/** Une piece au moins est en tricot double : l'ouvrage a deux faces a montrer. */
export const reversible = (fabrics: readonly Fabric[]): boolean => fabrics.some((f) => f.double);

const alone = new WeakMap<Fabric, readonly Fabric[]>();
/** Ce que l'onglet Tricot montre en volume ; rien : une piece tricotee a plat. */
export function solid(s: State): Solid | undefined {
  if (!s.volume) return undefined;
  const g = garment(s);
  const stand = standOf(s);
  if (g && stand) return { ...g, stand, as: s.worn ? 'worn' : 'laid', back: s.back && reversible(g.fabrics) };
  const f = currentFabric(s);
  if (!s.doc.pattern || f?.construction !== 'round') return undefined;
  let own = alone.get(f);
  if (!own) alone.set(f, (own = [f]));
  return { as: 'laid', stand: undefined, pattern: s.doc.pattern, fabrics: own, pieces: [s.piece], back: seesBack(s) };
}

/** Tout ce que l'onglet Tricot peut montrer en volume pour ce patron, une fois chacun. */
export function solids(s: State): Solid[] {
  const all = s.doc.fabrics.flatMap((_, piece) => solid({ ...s, piece }) ?? []);
  return all.filter((a, i) => all.findIndex((b) => b.fabrics === a.fabrics) === i);
}

export function currentPiece(s: State): Piece | undefined {
  return s.doc.pattern?.pieces[s.piece];
}

export function currentChart(s: State, piece = s.piece): Chart | undefined {
  return s.doc.charts[piece];
}

/** Les vues montrent le dos : il se regarde, les modifications se font sur l'avant. */
export const seesBack = (s: State): boolean => s.back && currentFabric(s)?.double !== undefined;

const backCharts = new WeakMap<Chart, Chart>();
/** Diagramme du dos d'une piece en tricot double. */
export function chartBehind(chart: Chart): Chart {
  let back = backCharts.get(chart);
  if (!back) backCharts.set(chart, (back = backChart(chart)));
  return back;
}

const crops = new WeakMap<Chart, { part: ChartPart; chart: Chart }>();
/** « Motif seul », ou le diagramme entier. */
function framed(chart: Chart, part: ChartPart | null): Chart {
  if (!part) return chart;
  let crop = crops.get(chart);
  if (crop?.part !== part) crops.set(chart, (crop = { part, chart: cropChart(chart, part) }));
  return crop.chart;
}

/** Diagramme de la face et de la partie montrees. */
export function shownChart(s: State): Chart | undefined {
  const whole = currentChart(s);
  const chart = whole && framed(whole, s.motif);
  return chart && seesBack(s) ? chartBehind(chart) : chart;
}

/** Fils de la face montree. */
export function shownYarns(s: State): Pattern['yarns'] {
  const { double } = currentFabric(s) ?? {};
  return s.back && double ? backYarns(s.doc.pattern?.yarns, double) : s.doc.pattern?.yarns;
}
