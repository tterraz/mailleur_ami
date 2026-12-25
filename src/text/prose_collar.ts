// Col releve le long de l'encolure : chaque bord dans l'ordre ou on le releve. Le col reste une piece a part si l'encolure n'est
// pas connue ou si le nombre de mailles ne lui correspond pas.

import { isItemRepeat } from '../model/pattern.ts';
import type { Row, RowBlock, Source, SourceEdge } from '../model/pattern.ts';
import { sideLoops } from '../model/index.ts';
import type { Fabric } from '../model/index.ts';
import type { Diagnostic } from '../model/diagnostics.ts';
import type { Neckline } from './prose_halves.ts';
import { SEAMS } from './prose_seams_lexicon.ts';
import { ProseSides } from './prose_sides.ts';
import type { Draft } from './read.ts';
import { shared } from './seams.ts';

type Place = 'back' | 'front' | 'left front' | 'right front' | 'around';

/** Piece d'un seul tenant : epaules rabattues au debut des rangs, encolure droite au dernier. */
export interface Straight {
  whole: Draft;
  /** Rangs des epaules et de l'encolure. */
  rows: [number, number];
  /** Mailles d'une epaule, de l'encolure. */
  edge: number;
  center: number;
  /** Epaules en attente de part et d'autre de l'encolure, dans le dernier rang. */
  held?: true;
}

export type Top = Neckline | Straight;

export interface Collar {
  draft: Draft;
  parts: { n: number; place: Place | undefined }[];
  line: number;
  phrase: string | undefined;
  /** Remarque « piece a part », retiree si le col est relie. */
  apart: Diagnostic | undefined;
}

/** Pull de haut en bas dont l'encolure, ouverte devant, est fermee par des mailles montees. */
export interface OpenTop {
  top: Draft;
  next: Draft;
  back: number;
  front: number;
}

/** Bord a relever : `fixed`, une maille par maille. */
interface Stretch {
  source: Omit<SourceEdge, 'n'>;
  len: number;
  fixed: boolean;
}

/** Mailles relevees par maille ou par rang du bord : au-dela, le col ne correspond pas a cette encolure. */
const RATE = [0.5, 1.25] as const;
/** Rangs serres (mousse) : minimum abaisse a cette part des mailles qui garderaient la longueur du bord. */
const SNUG = 0.75;
/** Mailles ajoutees au plus a un col dont un rang ne tombe pas juste, en part de celles du patron. */
const EXTRA = 0.05;

export abstract class ProseCollar extends ProseSides {
  protected readonly collars: Collar[] = [];
  /** Pieces finies par un rang qui laisse les epaules en attente : leurs mailles, celles de l'encolure. */
  protected readonly heldTops = new Map<Draft, { edge: number; center: number }>();

  protected get w(): (typeof SEAMS)['en'] | (typeof SEAMS)['fr'] {
    return SEAMS[this.lang];
  }

  private place(s: string): Place | undefined {
    const { w } = this;
    const [back, front] = [w.back.test(s), w.front.test(s)];
    if (back && front) return undefined;
    if (back) return 'back';
    // « 13 sts down left neck, K across 13 sts from holder » : du devant, que la phrase ne nomme pas
    const [left, right] = [w.left.test(s), w.right.test(s)];
    if (!front && (w.sleeve.test(s) || (left && right))) return undefined;
    if (left || right) return left ? 'left front' : 'right front';
    return front || w.holder.test(s) ? 'front' : 'around';
  }

  /** Mailles relevees par une phrase, bord par bord ; undefined si ce n'est pas un col. */
  protected pickedParts(s: string): { n: number; place: Place | undefined }[] | undefined {
    const { w } = this;
    if (!w.neck.test(s) && !w.neck.test(this.heading ?? '') && !w.neck.test(this.section ?? '')) return undefined;
    const verb = this.p.pickUp.exec(s);
    if (!verb || w.wrongSide.test(s)) return undefined;
    const said = w.total.exec(s);
    const text = s.slice(verb.index, said?.index);
    const found = [...text.matchAll(w.each)];
    if (found.length === 0) return undefined;
    const parts = found.map((m, i) => ({ n: Number(m[1]), place: this.place(text.slice(m.index, found[i + 1]?.index)) }));
    if (found.length > 1 && parts.some((x) => x.place === undefined || x.place === 'around')) return undefined;
    const sum = parts.reduce((t, x) => t + x.n, 0);
    if (said && Number(said[1]) !== sum) this.report('error', 'count-check', `le patron annonce ${said[1] as string} mailles, la somme en donne ${sum}`);
    return parts;
  }

  /** Mailles d'un relevage dont les bords ne sont pas tous reconnus : le total annonce, si la somme de ses nombres le donne. */
  protected pickedTotal(s: string): number | undefined {
    const verb = this.p.pickUp.exec(s);
    const said = this.w.total.exec(s);
    if (!verb || !said) return undefined;
    const sum = [...s.slice(verb.index, said.index).matchAll(this.w.each)].reduce((t, m) => t + Number(m[1]), 0);
    return sum === Number(said[1]) ? sum : undefined;
  }

  /** Une piece vient d'etre montee sur des mailles relevees. */
  protected collar(parts: { n: number; place: Place | undefined }[]): void {
    this.collars.push({ draft: this.current(), parts, line: this.line, phrase: this.original, apart: this.diagnostics[this.diagnostics.length - 1] });
  }

  protected override morePicked(s: string): boolean {
    const c = this.collars.find((x) => x.draft === this.current());
    const before = this.current().piece.castOn?.n;
    if (!super.morePicked(s)) return false;
    const n = (this.current().piece.castOn?.n ?? 0) - (before ?? 0);
    if (c && n > 0) c.parts.push({ n, place: this.place(s) });
    return true;
  }

  /** Haut d'une piece : son encolure, ou l'encolure droite d'un dos d'un seul tenant. */
  protected topOf(role: RegExp): Top | undefined {
    const found = [...this.necklines].reverse().find((x) => role.test(x.parent.piece.name));
    if (found) return found;
    const open = [...this.heldTops].reverse().find(([d]) => role.test(d.piece.name));
    if (open) {
      const row = this.rowsIn(open[0]).length;
      return { whole: open[0], rows: [row, row], ...open[1], held: true };
    }
    const whole = [...this.drafts].reverse().find((d) => role.test(d.piece.name) && this.shoulders.has(d));
    const from = whole && this.shoulders.get(whole);
    return whole && from !== undefined ? straightTop(whole, this.knit(whole), from) : this.raglanTop(role);
  }

  /** Haut d'une piece raglan, tout a l'encolure : bien plus etroit que le bas de ses emmanchures, sans epaules. */
  private raglanTop(role: RegExp): Top | undefined {
    const [d, other] = this.drafts.filter((x) => role.test(x.piece.name) && x.piece.construction === 'flat' && this.armholes.has(x));
    if (other) return undefined; // deux devants
    const from = d && this.armholes.get(d);
    if (!d || from === undefined) return undefined;
    const { rows } = this.knit(d);
    const last = rows.length;
    const top = rows[last - 2]?.count ?? 0;
    if (last < from + 4 || rows[last - 1]?.count !== 0 || top === 0 || top > 0.6 * (rows[from + 1]?.count ?? 0)) return undefined;
    return { whole: d, rows: [last, last], edge: 0, center: top };
  }

  /** Bords d'une encolure dans l'ordre ou on les releve : cote droit en descendant, centre, cote gauche en montant. */
  protected stretches(x: Top, place: Place, alone: boolean): Stretch[] {
    if ('whole' in x) {
      if (x.held) return [{ len: x.center, fixed: true, source: { take: 'top-edge', of: x.whole.piece.name, rows: x.rows } }];
      return [{ len: x.center, fixed: true, source: { take: 'top-edge', of: x.whole.piece.name, rows: x.rows, after: x.edge, bindOffs: true } }];
    }
    const side = (which: 'right' | 'left'): Stretch[] => {
      const { draft } = x[which];
      if (draft.spans.length === 0) return [];
      const take = which === 'right' ? 'left-edge' as const : 'right-edge' as const;
      // le rang qui rabat le centre n'a pas d'autre bord
      const from = x.slit ? x.slit[which] + 1 : x.middle?.of === draft.piece.name ? 2 : 1;
      const rows: [number, number] = [from, this.rowsIn(draft).length];
      return [{ source: { take, of: draft.piece.name, ...(from > 1 ? { rows } : {}), bindOffs: true }, len: sideLoops(this.knit(draft), take, from, undefined, 0, true).length, fixed: false }];
    };
    const middle: Stretch = { len: x.center, fixed: true, source: x.middle ?? (x.held ? { take: 'held', of: x.parent.piece.name, row: x.row }
      : { take: 'top-edge', of: x.parent.piece.name, rows: [x.row, x.row], after: x.right.edge }) };
    // de face, la gauche de qui le porte est a droite
    if (place === 'left front') return side('right');
    if (place === 'right front') return side('left');
    if (x.slit) return [...side('right'), ...side('left')];
    return alone ? [...side('right'), middle, ...side('left')] : [middle];
  }

  /** Mailles relevees d'un col, bord par bord ; undefined si l'encolure n'est pas connue ou ne correspond pas. */
  protected collarStart(c: Collar): Source[] | undefined {
    const { w } = this;
    const sided = c.parts.some((x) => x.place === 'left front' || x.place === 'right front');
    const [back, front] = [this.topOf(w.back), this.topOf(w.front)];
    if (front && 'slit' in front) return undefined; // le col s'arrete aux bords de l'ouverture
    const out: Source[] = [];
    // « starting at center of back neck » : le dos en deux fois
    const [first, last] = [c.parts[0], c.parts[c.parts.length - 1]];
    const open = back && first && last && first !== last && first.place === 'back' && last.place === 'back'
      ? fromCenter(this.stretches(back, 'back', true), last.n) : undefined;
    for (const part of c.parts) {
      const { n, place } = part;
      if (place === undefined) return undefined;
      const lines = place === 'back' ? [back] : place === 'around' ? [back, front] : [front];
      if (lines.includes(undefined)) return this.topDown(c);
      const list = open && (part === first || part === last) ? open[part === first ? 0 : 1]
        : (lines as Top[]).flatMap((x) => this.stretches(x, place, x !== front || !sided));
      const fixed = list.reduce((t, x) => t + (x.fixed ? x.len : 0), 0);
      const free = list.filter((x) => !x.fixed);
      const length = free.reduce((t, x) => t + x.len, 0);
      const rate = length === 0 ? 1 : (n - fixed) / length;
      if (n < fixed || (length === 0 && n !== fixed) || rate < Math.min(RATE[0], SNUG * (this.perRow ?? 1)) || rate > RATE[1]) return undefined;
      const each = shared(n - fixed, free.map((x) => x.len));
      for (const x of list) {
        const mine = x.fixed ? x.len : each[free.indexOf(x)] as number;
        if (mine > 0) out.push({ ...x.source, n: mine });
      }
    }
    return out;
  }

  /** Pull de haut en bas : montage du dos, bord des premiers rangs, mailles montees au milieu du devant, autre bord. */
  private topDown(c: Collar): Source[] | undefined {
    if (c.parts.map((x) => x.place).join() !== 'back,left front,front,right front') return undefined;
    const [back, one, front, two] = c.parts.map((x) => x.n) as [number, number, number, number];
    const open = this.openTop();
    return open?.back === back && open.front === front ? this.aroundTop(open, one, two) : undefined;
  }

  /** Haut commence a plat, puis ferme par des mailles montees : les deux pieces et leurs mailles montees. */
  protected openTop(): OpenTop | undefined {
    for (const next of this.drafts) {
      const [a, b, ...more] = next.piece.start ?? [];
      const top = a?.take === 'needle' ? this.drafts.find((d) => d.piece.name === a.of) : undefined;
      if (top?.piece.castOn && top.piece.construction === 'flat' && top.spans.length > 0 && b?.take === 'new' && more.length === 0) return { top, next, back: top.piece.castOn.n, front: b.n };
    }
    return undefined;
  }

  /** Son encolure, depuis le bout droit du montage ; `one` et `two` mailles relevees sur les bords. */
  protected aroundTop({ top, next, back, front }: OpenTop, one: number, two: number): Source[] | undefined {
    const of = top.piece.name;
    const rows = this.rowsIn(top).length;
    if (Math.max(one, two) > RATE[1] * rows || Math.min(one, two) < RATE[0] * rows) return undefined;
    // l'ouvrage est tete en bas : la gauche du devant suit le bord droit
    return [{ take: 'bottom-edge', of, n: back, after: 0 }, { take: 'right-edge', of, n: one },
      { take: 'bottom-edge', of: next.piece.name, n: front, after: 0 }, { take: 'left-edge', of, n: two }];
  }

  /**
   * Col dont le patron se contredit : ses rangs sont lus, mais la repetition de l'un ne tombe pas juste sur les mailles a relever.
   * Quelques mailles de plus, reprises sur le bord le plus long, si tout le col tombe alors juste ; sinon l'erreur reste.
   */
  private evened(c: Collar): void {
    const { piece } = c.draft;
    if (!piece.castOn || c.parts.length === 0 || this.diagnostics.some((d) => d.severity === 'error' && (d.line ?? 0) >= c.line)) return;
    const said = piece.castOn;
    const wrong = (): Diagnostic[] => this.knit(c.draft).diagnostics.filter((d) => d.severity === 'error');
    const [first, ...others] = wrong();
    if (first?.code !== 'repeat-uneven' || others.length > 0) return;
    const row = this.knit(c.draft).rows.length;
    for (let more = 1; more <= EXTRA * said.n; more++) {
      piece.castOn = { ...said, n: said.n + more };
      if (wrong().length > 0) continue;
      const longest = c.parts.reduce((a, b) => (b.n > a.n ? b : a));
      longest.n += more;
      this.report('warning', 'evened', `« ${piece.name} » : le rang ${row} ne tombe pas juste sur les ${said.n} mailles du patron ; ${more} de plus relevées, ${said.n + more} en tout`);
      return;
    }
    piece.castOn = said;
  }

  private linkCollars(): void {
    const { line, original } = this;
    for (const c of this.collars) {
      const { piece } = c.draft;
      [this.line, this.original] = [c.line, c.phrase];
      this.evened(c);
      const start = c.draft.spans.length > 0 && piece.castOn && !piece.start ? this.collarStart(c) : undefined;
      if (!start) continue;
      delete piece.castOn;
      piece.start = start;
      if (c.apart) this.diagnostics.splice(this.diagnostics.indexOf(c.apart), 1);
      this.report('warning', 'picked-up', `« ${piece.name} » : ${start.reduce((t, x) => t + x.n, 0)} mailles relevées le long de l'encolure (${
        start.map((x) => x.n).join(' + ')}), réparties par l'outil sur chaque bord`);
    }
    [this.line, this.original] = [line, original];
  }

  override finish(): void {
    super.finish();
    this.linkCollars();
    for (const d of this.drafts) if (d.piece.construction === 'round' && (d.piece.castOn || this.collars.some((c) => c.draft === d))) startMarker(d);
  }
}

/** Haut d'une piece dont les epaules commencent apres `from` rangs ; undefined si elles sont inegales ou si rien ne la ferme. */
function straightTop(whole: Draft, f: Fabric, from: number): Straight | undefined {
  const rows = f.rows.length;
  if (f.construction !== 'flat' || f.rows[rows - 1]?.count !== 0 || rows - from < 2) return undefined;
  const steps = (side: 'RS' | 'WS'): number => f.rows.slice(from, rows - 1).filter((r) => r.side === side)
    .reduce((t, r) => t + r.nodes.filter((n) => f.nodes[n]?.st === 'bo').length, 0);
  const [edge, other, center] = [steps('RS'), steps('WS'), f.rows[rows - 2]?.count ?? 0];
  return edge > 0 && edge === other && center > 0 ? { whole, rows: [from + 1, rows], edge, center } : undefined;
}

/** Encolure du dos relevee en deux fois a partir de son milieu : ce qui le suit, puis ce qui le precede (`last` mailles relevees). */
function fromCenter(list: readonly Stretch[], last: number): [Stretch[], Stretch[]] | undefined {
  const m = list.findIndex((x) => x.fixed);
  const middle = list[m];
  if (!middle) return undefined;
  const cut = list.length === 1 ? last : Math.round(middle.len / 2);
  if (cut > middle.len) return undefined;
  const part = (from: number, to: number): Stretch => ({ ...middle, len: to - from, source: { ...middle.source, after: (middle.source.after ?? 0) + from } });
  return [[part(cut, middle.len), ...list.slice(m + 1)], [...list.slice(0, m), part(0, cut)]];
}

/** « SM » en tete des tours sans « PM » : le marqueur du debut du tour, qui n'est pas entre deux mailles. */
function startMarker(d: Draft): void {
  const rows = d.spans.flatMap((x) => rowsIn(x.block));
  if (/"st":"pm"/.test(JSON.stringify(rows))) return;
  for (const r of rows) {
    const [first] = r.row;
    if (first && !isItemRepeat(first) && first.st === 'sm' && r.row.length > 1) r.row = r.row.slice(1);
  }
}

/** Rangs ecrits d'un bloc, chacun une fois. */
function rowsIn(b: RowBlock): Row[] {
  return 'repeat' in b ? b.repeat.flatMap(rowsIn) : [b];
}
