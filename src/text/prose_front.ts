// Bandes de boutonnage d'un gilet, tricotees en travers : des mailles relevees le long d'un devant attendent a cote (`Piece.beside`)
// et la derniere maille de chaque rang endroit en prend une. Le patron laisse au tricot la place des boutonnieres : reparties.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row, Side, Source } from '../model/pattern.ts';
import { ProseApart } from './prose_apart.ts';
import type { Draft } from './read.ts';
import { foldRows } from './row_tools.ts';

const STS = String.raw`(?:sts?|stitch(?:es)?)`;
/** (1) mailles relevees pour (2) rangs, (3) cote. */
const ALONG = new RegExp(String.raw`\bpick\s+up\s+and\s+k(?:nit)?\s+(\d+)\s+${STS}\s+for\s+every\s+(\d+)\s+rows\b.*?\balong\s+the\s+(right|left)\s+front\s+edge\b`, 'i');
const CAST = new RegExp(String.raw`\bCO\s+(\d+)\s+${STS}\s+using\s+(?:the\s+)?double\s+knitting\b`, 'i');
/** (1) boutonnieres ; (2) distance de la premiere et de la derniere aux bouts, en cm. */
const HOLES = /\bthere\s+are\s+(\d+)\s+buttonholes\b(?:.*?\bplaced\s+(?:approx(?:\.|imately)?\s+)?(\d+(?:[.,]\d+)?)\s*cm\b)?/i;
const TO_MARK = /^rep(?:eat)?\s+the\s+last\s+2\s+rows\b.*\buntil\s+the\s+(?:first\s+)?marker\b/i;
const EACH_MARK = /^rep(?:eat)?\s+the\s+last\s+2\s+rows\b.*\buntil\s+the\s+next\s+marker\b.*\bbuttonhole\b/i;
const TO_THE_END = /^(?:cont(?:inue)?|work)\s+in\s+double\s+knitting\s+until\b.*\bband\s+is\s+(?:finished|complete)\b/i;

interface Band {
  /** Mailles relevees le long du devant, dans l'ordre ou la bande les prend. */
  beside: Source[];
  n: number;
  /** Fil des mailles relevees : celui de la bande. */
  yarn?: string;
  draft?: Draft;
  /** Rangs avant la premiere boutonniere. */
  before?: number;
  holes: number;
  /** Distance aux bouts, en cm. */
  end: number;
}

const joining = (rows: readonly Row[]): number => rows.reduce((t, r) => t + r.row.filter((i) => !isItemRepeat(i) && i.st === 'jssk').length, 0);

export abstract class ProseFront extends ProseApart {
  private buttonBand: Band | undefined;
  /** Bande deja tricotee : l'autre se fait de meme. */
  private model: { cast: number; first: Row[]; pair: Row[] } | undefined;

  protected override opened(s: string): boolean {
    return (this.started && this.lang === 'en' && (this.alongFront(s) || this.holesTold(s) || this.bandCast(s) || this.bandRows(s))) || super.opened(s);
  }

  // ----- Mailles relevees -----

  private alongFront(s: string): boolean {
    const m = ALONG.exec(s);
    const body = this.sleevesOff?.draft;
    if (!m || !body) return false;
    const right = (m[3] as string).toLowerCase() === 'right';
    const rate = Number(m[1]) / Number(m[2]);
    const rows = this.rowsIn(body);
    // le bord droit d'un devant commence apres les mailles montees pour l'encolure
    const cast = rows.map((r) => r.row.some((i) => !isItemRepeat(i) && i.st === 'co')).lastIndexOf(true) + 1;
    const edge = (take: 'left-edge' | 'right-edge', d: Draft, a: number, b: number): Source => ({ take, of: d.piece.name, n: Math.round(rate * (b - a + 1)), rows: [a, b] });
    const neck = this.neckBand();
    const around = neck ? [edge(right ? 'right-edge' : 'left-edge', neck, 1, this.unfoldedRows(neck))] : [];
    const front = edge(right ? 'left-edge' : 'right-edge', body, cast + 1, rows.length);
    const beside = right ? [front, ...around] : [...around, front]; // la droite part du bas, la gauche du haut
    const yarn = this.changing ?? this.yarnHead(s)?.yarn;
    this.buttonBand = { beside, n: beside.reduce((t, x) => t + x.n, 0), holes: 0, end: 0, ...(yarn === undefined ? {} : { yarn }) };
    this.report('warning', 'picked-up', `${this.buttonBand.n} mailles relevées le long du devant ${right ? 'droit' : 'gauche'} (${m[1] as string} pour ${m[2] as string} rangs), prises une à une par la bande`);
    return true;
  }

  /** Bordure d'encolure tricotee avant les bandes. */
  private neckBand(): Draft | undefined {
    return this.drafts.find((d) => /\bneck/i.test(d.piece.name) && d.piece.construction === 'flat' && d.spans.length > 0);
  }

  private holesTold(s: string): boolean {
    const m = HOLES.exec(s);
    if (!m || !this.buttonBand) return false;
    this.buttonBand.holes = Number(m[1]);
    this.buttonBand.end = Number((m[2] ?? '0').replace(',', '.'));
    return true;
  }

  // ----- Rangs -----

  private startBand(band: Band, cast: number): Draft {
    const d = this.begin();
    d.piece.castOn = { n: cast, method: 'double knitting' };
    d.piece.beside = band.beside;
    if (band.yarn !== undefined) d.piece.yarn = band.yarn;
    this.closed = false;
    band.draft = d;
    return d;
  }

  private bandCast(s: string): boolean {
    const m = CAST.exec(s);
    if (!m || !this.buttonBand) return false;
    this.startBand(this.buttonBand, Number(m[1]));
    return true;
  }

  private bandRows(s: string): boolean {
    const band = this.buttonBand;
    if (!band) return false;
    if (TO_MARK.test(s) && band.draft) {
      band.before = this.unfoldedRows(band.draft);
      return true;
    }
    if (EACH_MARK.test(s) && band.draft && band.before !== undefined) return this.placeHoles(band, band.draft, band.before) || this.lost(s);
    if (!TO_THE_END.test(s)) return false;
    if (band.draft) return true; // deja a sa longueur
    const { model } = this;
    if (!model) return this.lost(s);
    const d = this.startBand(band, model.cast);
    this.fill(d, [...model.first, ...Array.from({ length: band.n - joining(model.first) }, () => model.pair).flat()]);
    this.report('warning', 'copied', `« ${d.piece.name} » : comme l'autre bande, sans boutonnière`);
    return true;
  }

  private fill(d: Draft, rows: readonly Row[]): void {
    d.spans = foldRows(structuredClone(rows) as Row[]).map((block) => ({ block }));
    d.next = rows.length + 1;
  }

  /** Boutonnieres : la premiere et la derniere a la distance dite des bouts, les autres a egale distance. */
  private placeHoles(band: Band, d: Draft, before: number): boolean {
    const all = this.rowsIn(d);
    const [first, pair] = [all.slice(0, 2), all.slice(before - 2, before)];
    const hole = all.slice(before, -2);
    const { holes } = band;
    const plain = band.n - holes * joining(hole) - joining(first);
    const end = Math.round((this.rows ?? 0) * band.end / 20);
    const between = plain + 1 - 2 * end;
    if (holes < 2 || hole.length === 0 || joining(pair) !== 1 || end < 1 || between < holes - 1) return false;
    const pairs = (n: number): Row[] => Array.from({ length: n }, () => pair).flat();
    const rows = [...first, ...pairs(end - 1)];
    let done = 0;
    for (let k = 1; k <= holes; k++) {
      const upTo = Math.round(between * k / (holes - 1));
      rows.push(...hole, ...pairs(k < holes ? upTo - done : end));
      done = upTo;
    }
    this.fill(d, rows);
    this.model = { cast: d.piece.castOn?.n ?? 0, first, pair };
    this.report('warning', 'placed', `« ${d.piece.name} » : ${holes} boutonnières réparties par l'outil, à ${band.end} cm des bouts puis à égale distance`);
    return true;
  }

  /** La derniere maille d'un rang endroit se tricote avec une maille du devant ; « turn » au bout d'un rang entier ne dit rien. */
  override addRows(word: string, prefix: string | undefined, ids: string[], n: number, side: Side | undefined,
    yarn: string | undefined, body: { items: Item[]; turn: boolean; count?: number }): void {
    const last = body.items.at(-1);
    if (this.buttonBand?.draft !== undefined && this.buttonBand.draft === this.current() && this.nextSide() === 'RS' && last && !isItemRepeat(last) && last.st === 'ssk') {
      body = { ...body, turn: false, items: [...body.items.slice(0, -1), { st: 'jssk' }] };
    }
    super.addRows(word, prefix, ids, n, side, yarn, body);
  }
}
