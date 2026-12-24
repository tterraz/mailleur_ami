// Coutures d'un vetement en morceaux : epaules, manches, cotes, col. Rien n'est cousu si une piece, un compte ou la hauteur
// d'emmanchure manque : la phrase reste alors parmi celles laissees de cote.

import { sideLoops } from '../model/index.ts';
import type { Fabric, Join, SourceEdge } from '../model/index.ts';
import { ProseCollar } from './prose_collar.ts';
import type { Top } from './prose_collar.ts';
import type { Draft } from './read.ts';
import { flip, lengthOf, rowsOf, sewn, slice } from './seams.ts';
import type { Segment } from './seams.ts';

type Side = 'right' | 'left';

/** Bord a partir de l'emmanchure (ou de la tete de manche), de bas en haut. */
interface Armhole {
  /** Rangs du bord en dessous. */
  below: number;
  /** Mailles rabattues d'un coup au bas de l'emmanchure. */
  under: number;
  edge: Segment[];
}

/** Devant d'un vetement ouvert, tricote a part ; `upper` : la piece qui le continue au-dessus d'une poche. */
export interface HalfFront {
  parent: Draft;
  upper: Draft | undefined;
  /** Bord de l'emmanchure et de l'epaule, vu de l'endroit ; l'autre est celui du milieu. */
  side: Side;
  /** Rangs avant le premier rabat d'epaule, et avant l'encolure si elle est connue. */
  shoulder: number;
  neck: number | undefined;
}

/** Les deux devants d'un gilet, chacun nomme par le bord qu'il donne au vetement. */
type Fronts = Record<Side, HalfFront>;

const isFronts = (x: Top | Fronts): x is Fronts => 'left' in x && 'side' in x.left;

/** Rabats au debut d'un rang. */
function boundAt(f: Fabric, i: number): number {
  const nodes = f.rows[i]?.nodes.map((n) => f.nodes[n]?.st) ?? [];
  const end = nodes.findIndex((st) => st !== 'bo');
  return end < 0 ? nodes.length : end;
}

export abstract class ProseSeams extends ProseCollar {
  protected readonly halfFronts: HalfFront[] = [];

  /** Haut du devant : d'une piece, ou de deux. */
  private frontOf(): Top | Fronts | undefined {
    const one = this.topOf(this.w.front);
    if (one) return one;
    const [right, left] = (['right', 'left'] as const).map((side) => [...this.halfFronts].reverse().find((x) => x.side === side && this.w.front.test(x.parent.piece.name)));
    return right && left ? { right, left } : undefined;
  }

  /** Epaule d'un devant ouvert : sa piece, le rang de son premier rabat, ses mailles. */
  private halfShoulder(x: HalfFront): { draft: Draft; first: number; n: number; before: number } | undefined {
    const draft = x.upper ?? x.parent;
    const f = this.knit(draft);
    const own = x.side === 'right' ? 'RS' : 'WS';
    const start = x.shoulder - (x.upper ? this.unfoldedRows(x.parent) : 0);
    const first = f.rows.findIndex((r, i) => i >= start && r.side === own && boundAt(f, i) > 0);
    if (first < 0 || f.rows.at(-1)?.count !== 0) return undefined;
    const sum = (side: string): number => f.rows.reduce((t, r, i) => t + (i >= first && r.side === side ? boundAt(f, i) : 0), 0);
    return { draft, first, n: sum(own), before: x.side === 'right' ? 0 : sum('RS') };
  }

  /** Bord du milieu d'un devant ouvert, encolure comprise, dans l'ordre ou l'on releve ses mailles. */
  protected centreEdge(x: HalfFront): Segment[] {
    const take = x.side === 'right' ? 'left-edge' as const : 'right-edge' as const;
    const list = (x.upper ? [x.parent, x.upper] : [x.parent]).map((d): Segment => ({ len: sideLoops(this.knit(d), take, 1, undefined, 0, true).length,
      take: (lo, hi) => ({ take, of: d.piece.name, n: hi - lo, after: lo, bindOffs: true }) }));
    return take === 'left-edge' ? list.reverse() : list;
  }

  /** Emmanchure gauche ou droite entiere, dans l'ordre ou l'on releve ses mailles. */
  protected armholeRound(which: Side): Segment[] | undefined {
    const [back, front] = [this.topOf(this.w.back), this.frontOf()];
    if (!back || !front) return undefined;
    // de face, l'emmanchure gauche est au bord droit du devant et au bord gauche du dos
    const [a, b] = which === 'left' ? [this.opening(front, 'right'), this.opening(back, 'left')] : [this.opening(back, 'right'), this.opening(front, 'left')];
    return a && b ? [...a.edge, ...flip(b.edge)] : undefined;
  }
  /** Rangs entre l'epaule et le bas de l'emmanchure, si le patron les donne par un repere. */
  private depth: number | undefined;

  /** Epaule, du bord exterieur a l'encolure. */
  private shoulder(x: Top | Fronts, which: Side): Segment[] {
    if (isFronts(x)) {
      const s = this.halfShoulder(x[which]);
      return s ? [{ len: s.n, take: (lo, hi) => ({ take: 'top-edge', of: s.draft.piece.name, n: hi - lo, rows: [s.first + 1, this.unfoldedRows(s.draft)],
        after: which === 'right' ? lo : s.before + s.n - hi, bindOffs: true }) }] : [];
    }
    if ('whole' in x) {
      const { edge } = x;
      if (x.held) {
        const [of, row] = [x.whole.piece.name, x.rows[1]];
        return [{ len: edge, take: (lo, hi) => ({ take: 'held', of, n: hi - lo, row, after: which === 'right' ? lo : 2 * edge - hi }) }];
      }
      const after = which === 'right' ? 0 : x.edge + x.center;
      return [{ len: x.edge, take: (lo, hi) => ({ take: 'top-edge', of: x.whole.piece.name, n: hi - lo, rows: x.rows, bindOffs: true,
        after: after + (which === 'right' ? lo : x.edge - hi) }) }];
    }
    const { draft, edge, half } = x[which];
    const out: Segment[] = [];
    const right = which === 'right';
    if (edge > 0) {
      const of = x.parent.piece.name;
      const before = right ? 0 : x.held ? 0 : x.center;
      out.push({ len: edge, take: (lo, hi) => ({ take: 'top-edge', of, n: hi - lo, rows: [x.row, x.row], after: before + (right ? lo : edge - hi) }) });
    }
    const n = half.off.outer;
    if (n > 0) {
      out.push({ len: n, take: (lo, hi) => ({ take: 'top-edge', of: draft.piece.name, n: hi - lo, after: right ? lo : half.off.neck + n - hi, bindOffs: true }) });
    }
    const live = n === 0 && edge === 0 ? this.liveOf(draft) ?? 0 : 0; // laissees en attente
    if (live > 0) out.push({ len: live, take: (lo, hi) => ({ take: 'needle', of: draft.piece.name, n: hi - lo, after: right ? lo : live - hi }) });
    return out;
  }

  /** Bord exterieur, du montage a l'epaule. */
  private outside(x: Top | Fronts, which: Side): Segment[] {
    const take = which === 'right' ? 'right-edge' as const : 'left-edge' as const;
    if (isFronts(x)) {
      const { parent, upper } = x[which];
      const first = this.halfShoulder(x[which])?.first ?? 0;
      return upper ? [rowsOf(parent.piece.name, take, 0, this.unfoldedRows(parent)), rowsOf(upper.piece.name, take, 0, first)] : [rowsOf(parent.piece.name, take, 0, first)];
    }
    if ('whole' in x) return [rowsOf(x.whole.piece.name, take, 0, x.rows[0] - 1)];
    const { draft, edge, half } = x[which];
    // un cote tricote apres l'autre a lui-meme le rang de separation
    const upper = half.shoulder === undefined ? this.rowsIn(draft).length : half.shoulder - (x.middle ? 0 : 1);
    return [rowsOf(x.parent.piece.name, take, 0, edge > 0 ? x.row - 1 : x.row),
      ...(edge === 0 && upper > 0 ? [rowsOf(draft.piece.name, take, 0, upper)] : [])];
  }

  protected sew(what: string, joins: Join[]): void {
    this.joins.push(...joins);
    this.report('warning', 'seam', `${what} : ${joins.length} couture${joins.length > 1 ? 's' : ''}`);
  }

  /** Phrase de couture ; faux si elle n'en est pas une ou si l'outil ne peut pas la placer. */
  protected seam(s: string): boolean {
    const { w } = this;
    // « Coudre l'arrondi des manches…, puis faire les coutures des côtés »
    const parts = s.split(w.then);
    if (parts.length > 1 && parts.every((x) => [w.shoulders, w.setIn, w.sides].some((re) => re.test(x)))) {
      const left = parts.filter((x) => !this.seam(x));
      if (left.length < parts.length) left.forEach((x) => this.skipped.push({ line: this.line, phrase: x }));
      return left.length < parts.length;
    }
    if (w.depth.test(s)) {
      const rows = this.rowsFor(s, (n) => ({ rows: n, say: 'hauteur de l\'emmanchure' }));
      if (rows !== undefined) this.depth = rows;
      return rows !== undefined;
    }
    if (w.collar.test(s) && !w.shoulders.test(s)) return this.collarSeam();
    const sides = w.sides.test(s);
    const raglan = !sides && w.raglan.test(s);
    const setIn = !sides && !raglan && w.setIn.test(s);
    if (!sides && !raglan && !setIn && !w.shoulders.test(s)) return false;
    this.settle();
    const [back, front] = [this.topOf(w.back), this.frontOf()];
    if (!back || !front) return false;
    if (sides) return this.sides(s, back, front);
    if (raglan) return this.raglans(back, front);
    if (setIn) return this.sleeves(back, front);
    // de face, le cote droit du devant va avec le cote gauche du dos
    const pairs = ([['right', 'left'], ['left', 'right']] as const).map(([f, b]) => [this.shoulder(front, f), this.shoulder(back, b)] as const);
    if (pairs.some(([a, b]) => lengthOf(a) === 0 || lengthOf(b) === 0)) return false;
    const open = (e: SourceEdge): boolean => e.take === 'held' || e.take === 'needle';
    // « assembler les épaules en chaînette sur l'envers » : deux mailles en attente ensemble, rabattues
    // « grafter les épaules » : les memes mailles, sans rabattage
    const join = w.chained.test(s) ? 'three-needle' : w.grafted.test(s) ? 'graft' : undefined;
    this.sew(`épaules de ${pairs.map(([a, b]) => `${lengthOf(a)} et ${lengthOf(b)}`).join(', ')} mailles, devant et dos`,
      pairs.flatMap(([a, b]) => sewn(a, b)).map((j) => (join && open(j.a) && open(j.b) && j.a.n === j.b.n ? { ...j, join } : j)));
    return true;
  }

  private sleevePieces(): Draft[] {
    return this.drafts.filter((d) => this.w.sleeve.test(d.piece.name) && d.piece.construction === 'flat' && d.spans.length > 0);
  }

  /** Cotes d'une manche de part et d'autre de son milieu, de bas en haut : le droit, puis le gauche. */
  private sleeveTop(d: Draft): [Armhole, Armhole] | undefined {
    const f = this.knit(d);
    const n = f.rows.length;
    const width = f.rows[n - 2]?.count ?? 0;
    const off = f.rows.findIndex((r) => [r.nodes[0], r.nodes.at(-1)].some((x) => x !== undefined && f.nodes[x]?.st === 'bo')); // a un bord : un trou du motif n'est pas la tete
    if (f.rows[n - 1]?.count !== 0 || width === 0) return undefined;
    const top: Segment = { len: width, take: (lo, hi) => ({ take: 'top-edge', of: d.piece.name, n: hi - lo, after: lo }) };
    const caps = (['right', 'left'] as const).map((which) => this.armholeOf(d, which, n - 1));
    const [right, left] = caps;
    if (!right || !left) {
      if (off !== n - 1 || this.armholes.has(d)) return undefined;
      const half = Math.floor(width / 2);
      return [{ below: n - 1, under: 0, edge: slice([top], 0, half) }, { below: n - 1, under: 0, edge: flip(slice([top], half, width)) }];
    }
    const all = [...right.edge, top, ...flip(left.edge)];
    const half = Math.floor(lengthOf(all) / 2);
    return [{ ...right, edge: slice(all, 0, half) }, { ...left, edge: flip(slice(all, half, lengthOf(all))) }];
  }

  /** Bord d'une piece entre le bas de l'emmanchure (rabats de ce cote) et le rang `to` ; undefined si elle n'en a pas. */
  private armholeOf(d: Draft, which: Side, to: number): Armhole | undefined {
    const from = this.armholes.get(d);
    if (from === undefined) return undefined;
    const f = this.knit(d);
    // les rabats du bord droit sont au debut d'un rang endroit, ceux du gauche au debut d'un rang envers
    const at = f.rows[from]?.side === (which === 'right' ? 'RS' : 'WS') ? from : from + 1;
    const nodes = f.rows[at]?.nodes.map((n) => f.nodes[n]?.st) ?? [];
    const under = Math.max(nodes.findIndex((st) => st !== 'bo'), 0);
    const below = under > 0 ? at : from;
    if (below >= to) return undefined;
    const take = which === 'right' ? 'right-edge' as const : 'left-edge' as const;
    const rows: [number, number] = [below + 1, to];
    const len = sideLoops(f, take, ...rows, 0, true).length;
    return { below, under, edge: [{ len, take: (lo, hi) => ({ take, of: d.piece.name, n: hi - lo, rows, after: which === 'right' ? lo : len - hi, bindOffs: true }) }] };
  }

  /** Emmanchure d'un dos ou d'un devant jusqu'a l'epaule : formee par le patron, ou a la hauteur d'un repere. */
  private opening(x: Top | Fronts, which: Side): Armhole | undefined {
    const side = this.outside(x, which);
    const [body, ...rest] = side;
    const shaped = this.armholeOf(isFronts(x) ? x[which].parent : 'whole' in x ? x.whole : x.parent, which, body?.len ?? 0);
    if (shaped) return { ...shaped, edge: [...shaped.edge, ...rest] };
    const { depth } = this;
    const total = lengthOf(side);
    return depth === undefined || depth >= total ? undefined : { below: total - depth, under: 0, edge: slice(side, total - depth, total) };
  }

  /** Manches centrees sur l'epaule ; mailles rabattues sous le bras cousues ensemble, le reste reparti. */
  private sleeves(back: Top, front: Top | Fronts): boolean {
    const list = this.sleevePieces().slice(0, 2);
    if (list.length === 0) return false;
    const joins: Join[] = [];
    for (const [i, d] of list.entries()) {
      const top = this.sleeveTop(d);
      // manche gauche : dos puis devant, de droite a gauche ; manche droite : l'inverse
      const body = i === 0 ? [this.opening(back, 'left'), this.opening(front, 'right')] : [this.opening(front, 'left'), this.opening(back, 'right')];
      if (!top) return false;
      for (const [k, cap] of top.entries()) {
        const hole = body[k];
        if (!hole) return false;
        const under = Math.min(cap.under, hole.under);
        const upper = (x: Armhole): Segment[] => slice(x.edge, under, lengthOf(x.edge));
        const below = sewn(slice(cap.edge, 0, under), slice(hole.edge, 0, under));
        // le tour de l'emmanchure d'une traite : en montant jusqu'a l'epaule, puis en descendant
        joins.push(...(k === 0 ? [...below, ...sewn(upper(cap), upper(hole))] : [...sewn(flip(upper(cap)), flip(upper(hole))), ...below]));
      }
    }
    this.sew(list.length === 1 ? 'manche gauche, l\'autre, identique, n\'est pas répétée' : 'manches', joins);
    return true;
  }

  /** Bords raglan des manches contre ceux du dos et du devant, des rabats sous le bras jusqu'en haut. */
  private raglans(back: Top, front: Top | Fronts): boolean {
    const list = this.sleevePieces().slice(0, 2);
    const joins: Join[] = [];
    for (const [i, d] of list.entries()) {
      const caps = (['right', 'left'] as const).map((which) => this.armholeOf(d, which, this.rowsIn(d).length - 1));
      const body = i === 0 ? [this.opening(back, 'left'), this.opening(front, 'right')] : [this.opening(front, 'left'), this.opening(back, 'right')];
      for (const [k, cap] of caps.entries()) {
        const hole = body[k];
        if (!cap || !hole) return false;
        const under = Math.min(cap.under, hole.under);
        const parts = [cap, hole].map((x) => [slice(x.edge, 0, under), slice(x.edge, under, lengthOf(x.edge))] as const) as [readonly [Segment[], Segment[]], readonly [Segment[], Segment[]]];
        joins.push(...sewn(parts[0][0], parts[1][0]), ...sewn(parts[0][1], parts[1][1]));
      }
    }
    if (joins.length === 0) return false;
    this.sew(list.length === 1 ? 'raglans de la manche gauche, l\'autre, identique, n\'est pas répétée' : 'raglans des manches', joins);
    return true;
  }

  /** Col tricote a plat, ferme en rond : ses deux bords l'un contre l'autre. */
  private collarSeam(): boolean {
    this.settle();
    const c = this.collars[this.collars.length - 1]?.draft;
    if (!c || c.piece.construction !== 'flat' || c.spans.length === 0) return false;
    const n = this.rowsIn(c).length - (/"st":"bo"/.test(JSON.stringify(this.rowsIn(c).at(-1))) ? 1 : 0);
    this.sew(`« ${c.piece.name} » fermé en rond`, sewn([rowsOf(c.piece.name, 'right-edge', 0, n)], [rowsOf(c.piece.name, 'left-edge', 0, n)]));
    return true;
  }

  private sides(s: string, back: Top, front: Top | Fronts): boolean {
    const joins: Join[] = [];
    const what: string[] = [];
    if (this.w.side.test(s)) {
      for (const [f, b] of [['right', 'left'], ['left', 'right']] as const) {
        const [x, y] = [this.opening(front, f), this.opening(back, b)];
        if (!x || !y) return false;
        joins.push(...sewn(slice(this.outside(front, f), 0, x.below), slice(this.outside(back, b), 0, y.below)));
      }
      what.push('côtés');
    }
    if (this.w.sleeve.test(s)) {
      const list = this.sleevePieces();
      if (list.length === 0) return false;
      for (const d of list) {
        const n = this.rowsIn(d).length - 1; // le rang de rabattage n'a plus de bord
        const [right, left] = (['right', 'left'] as const).map((which) => this.armholeOf(d, which, n)?.below ?? n) as [number, number];
        joins.push(...sewn([rowsOf(d.piece.name, 'right-edge', 0, right)], [rowsOf(d.piece.name, 'left-edge', 0, left)]));
      }
      what.push('dessous de manche');
    }
    if (joins.length === 0) return false;
    this.sew(what.join(' et '), joins);
    return true;
  }

  protected override shapeStep(s: string): boolean {
    return this.seam(s) || super.shapeStep(s);
  }
}
