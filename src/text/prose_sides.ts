// Encolure tricotee un cote apres l'autre : « K10, turn, leave rem sts on a holder », puis « rejoin yarn to rem sts, BO center
// 4 sts, work to end » et « complete to match first side, reversing shaping ». Chaque cote est une piece qui part des mailles
// de la premiere ; le second refait, a l'autre bord, ce qui a ete fait au premier (`Split.log`).

import type { Row, Side, Source } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { boundOff, flat, widthOf, withoutMarkers } from './halves.ts';
import type { Field, Half } from './halves.ts';
import { fit } from './panel.ts';
import { ProseEnds } from './prose_ends.ts';
import type { Edge, Neckline, Op, Split } from './prose_halves.ts';
import { sentences } from './prose_line.ts';
import { SIDES } from './prose_sides_lexicon.ts';
import type { Draft } from './read.ts';
import { merged } from './row_tools.ts';

/** Piece dont les cotes se tricotent l'un apres l'autre. */
interface Apart {
  parent: Draft;
  /** Rangs de la piece, avant le premier cote. */
  rows: number;
  done: number;
  live: number;
  side: Side;
  fields: () => Field;
  first: Split;
  second?: Split;
  /** Mailles du centre, si le patron les a deja dites ; `held` : en attente. */
  center?: number;
  held: boolean;
  /** Fil repris sur les mailles restantes. */
  picked: boolean;
  /** Rangs du premier cote dont le second ne peut pas etre deduit. */
  odd: boolean;
  /** Rangs ecrits dont les points ne continuent pas ceux de la piece. */
  other: boolean;
  line: number;
  phrase: string | undefined;
}

/** Mailles perdues par un rang ecrit, a l'un de ses bords. */
interface Loss {
  /** Vrai au debut du rang ; undefined : au milieu, une diminution a egale distance des deux bords. */
  first: boolean | undefined;
  way: 'bo' | 'dec';
  n: number;
  inset: number;
}

/** Ce que dit une phrase qui reprend les mailles en attente. */
interface Said {
  side?: Side;
  picked?: number | true;
  off?: number;
  apart?: number;
  count?: number;
  match?: true;
}

/** Mailles entre un bord et une diminution, au plus : au-dela, elle n'est pas au bord. */
const NEAR = 6;

export abstract class ProseSides extends ProseEnds {
  private apart: Apart | undefined;

  private get o(): (typeof SIDES)['en'] | (typeof SIDES)['fr'] {
    return SIDES[this.lang];
  }

  private members(s: string): string[] {
    return s.replace(/[.\s]+$/, (x) => (/\bm\.$/.test(s) ? x : '')).split(this.o.split).map((x) => x.trim()).filter((x) => x !== '');
  }

  // ----- Premier cote -----

  /** « K10, turn, leave rem 14 sts on a holder. » ; rend les phrases qui suivent, undefined si ce n'est pas ce rang. */
  private leaving(text: string, said?: Side): string | undefined {
    const { o, two } = this;
    const parent = this.current();
    if (!o.turned.test(text) || this.split || parent.piece.construction !== 'flat' || parent.spans.length === 0) return undefined;
    const [head = '', ...more] = sentences(text);
    let [n, center, left]: (number | undefined)[] = [];
    let waiting = false;
    const read = (s: string): boolean => this.members(s).every((x) => {
      const first = n === undefined ? two.first.exec(x) : null;
      const [apart, leave, these, count] = [o.apart.exec(x), o.leave.exec(x), o.these.exec(x), o.count.exec(x)];
      const width = this.lang === 'fr' ? first?.[1] ?? first?.[2] : first?.[1];
      if (width !== undefined) n = Number(width);
      else if (n === undefined) return false;
      else if (o.turn.test(x)) return true;
      else if (leave) {
        waiting = true;
        if (leave[1] !== undefined) left = Number(leave[1]);
      } else if (apart && center === undefined) center = Number(apart[1]);
      else if (these && these[0].length === x.length) return these[1] === undefined || Number(these[1]) === n;
      else return count !== null && Number(count[1]) === n;
      return true;
    });
    if (!read(head)) return undefined;
    while (more[0] !== undefined && !waiting && read(more[0])) more.shift();
    if (!waiting || n === undefined) return undefined;
    const live = this.live();
    if (live === undefined) return undefined;
    const rest = live - n;
    if (rest <= (center ?? 0) || (left !== undefined && left !== rest - (center ?? 0))) {
      this.report('error', 'halves', `${n} mailles tricotées sur ${live} : il en reste ${rest}, le patron en laisse ${(left ?? 0) + (center ?? 0)}`);
      return more.join(' ');
    }
    const side = this.nextSide();
    const fields = this.fields(live, side);
    if (!fields().advance()) return undefined;
    if (said !== undefined && said !== side) this.report('error', 'halves', `le patron dit ce rang sur l'${said === 'RS' ? 'endroit' : 'envers'}, la lecture le place sur l'${side === 'RS' ? 'endroit' : 'envers'}`);
    if (parent.piece.name === '') parent.piece.name = this.lang === 'fr' ? 'Début' : 'Start';
    const rows = this.rowsIn(parent).length;
    this.dividedAt.set(parent, rows);
    const a: Omit<Apart, 'first'> = { parent, rows, done: this.done(), live, side, fields, ...(center === undefined ? {} : { center }), held: center !== undefined,
      picked: false, odd: false, other: false, line: this.line, phrase: this.original };
    const first = this.side(a, 1, n, 0);
    this.apart = { ...a, first };
    this.report('warning', 'halves', `« ${parent.piece.name} » : côté 1 tricoté seul sur ${n} mailles, les ${rest} autres attendent`);
    return more.join(' ');
  }

  /** Piece d'un cote et son premier rang, celui de la separation ; `off` : mailles du centre rabattues par le second. */
  private side(a: Omit<Apart, 'first'>, k: 1 | 2, n: number, off: number): Split {
    const { live, parent } = a;
    const right = a.side === 'RS';
    // colonnes dans l'ordre de l'endroit ; le premier cote est au debut du rang
    const [from, to] = (k === 1) === right ? [0, n] : [live - n, live];
    const after = (k === 1) === right ? 0 : live - n - (right ? off : 0);
    const start: Source = { take: 'needle', of: parent.piece.name, n: n + off, ...(after > 0 ? { after } : {}) };
    this.apart = undefined;
    const draft = this.from([start], false, a.done);
    draft.piece.name = this.two.name(parent.piece.name, k);
    if (!right) draft.piece.firstSide = 'WS';
    this.heading = undefined;
    this.wholeOf.set(draft, parent);
    const field = a.fields();
    field.advance();
    this.add([{ row: merged([...(off > 0 ? [{ st: 'bo', n: off }] : []), ...field.part(from, to)]) }]);
    draft.next = 1;
    const half: Half = { from, to, neckLast: (k === 1) === right, neck: [], outer: [], last: { neck: off > 0 ? 0 : -99, outer: -99 }, off: { neck: off, outer: 0 } };
    const x: Split = { field, sides: [{ half, draft }], rows: 0, turn: 0, line: this.line, phrase: undefined, all: false, log: [] };
    this.split = x;
    return x;
  }

  // ----- Rangs ecrits un a un -----

  /** Suit les rangs que le patron a donnes en toutes lettres : mailles perdues a chaque bord. */
  private follow(a: Apart, x: Split): void {
    const { half, draft } = x.sides[0] as Split['sides'][number];
    const rows = this.rowsIn(draft).slice(1 + x.rows);
    for (const r of rows) {
      const width = widthOf(half);
      x.rows++;
      const known = x.field.advance();
      const lost = known && !r.turn ? losses(r, width) : undefined;
      if (!lost) {
        a.odd = true;
        return;
      }
      const right = x.field.side === 'RS';
      const row = lost.length === 0 ? fit(withoutMarkers(r.row), width) : undefined;
      if (row && JSON.stringify(flat(row)) !== JSON.stringify(flat(x.field.part(half.from, half.to)))) a.other = true;
      for (const { first = right !== half.neckLast, way, n, inset } of lost) {
        const edge: Edge = (first === right) === half.neckLast ? 'outer' : 'neck';
        if (first === right) half.from += n;
        else half.to -= n;
        if (way === 'bo') boundOff(half, edge, n, x.rows);
        half.last[edge] = x.rows;
        const step = way === 'bo' ? { way, n, gap: 1 } : { way, n: 1, gap: 1, inset, ...(right ? {} : { any: true }) };
        x.log.push({ edge, step });
      }
      x.log.push({ to: x.rows });
    }
  }

  private followed(): void {
    const { apart: a } = this;
    const x = a && (a.second ?? a.first);
    if (a && x && !a.odd && x.phrase === undefined) this.follow(a, x);
  }

  // ----- Second cote -----

  /** Membres d'une phrase de reprise ; undefined si l'un d'eux n'est pas compris. */
  private said(s: string): Said | undefined {
    const { o } = this;
    const out: Said = {};
    for (const x of this.members(s)) {
      const facing = o.facing.exec(x);
      const pick = o.pick.exec(x);
      const off = o.off.exec(x);
      const apart = o.apart.exec(x);
      const count = o.toEnd.exec(x) ?? o.count.exec(x);
      if (facing) out.side = /^(?:rs|right|endroit)/i.test(facing[1] as string) ? 'RS' : 'WS';
      else if (pick) out.picked = pick[1] === undefined ? true : Number(pick[1]);
      else if (off && out.off === undefined) out.off = Number(off[1]);
      else if (apart && out.apart === undefined) out.apart = Number(apart[1]);
      else if (count) {
        if (count[1] !== undefined) out.count = Number(count[1]);
      } else if ((o.match.test(x) && !/\d/.test(x.replace(/\b(?:1st|2nd|1er|2e|2[èe]me)\b/gi, ''))) || (out.match && o.reversing.test(x))) out.match = true;
      else return undefined;
    }
    return out;
  }

  /** « Rejoin yarn to rem sts, BO center 4 sts, work to end » ; faux si la phrase n'est pas de celles-la. */
  private rejoining(s: string): boolean {
    const { o, apart: a } = this;
    if (this.p.pickUp.test(s)) return false; // un col, pas une reprise
    const starts = o.rejoin.test(s) || o.match.test(s);
    if (!a) return starts && this.bothDone(s);
    if (!starts && !a.picked) return false;
    if (a.second && !starts) return false;
    const said = this.said(s);
    if (!said) return starts && this.lost(s);
    if (a.second) return said.match && a.second.log.length === 0 ? this.mirror(a, s) : this.lost(s);
    this.settle();
    this.followed();
    const n = widthAtStart(a);
    const rest = a.live - n;
    const { off, apart, picked, side } = said;
    if ((side !== undefined && side !== a.side) || (off !== undefined && apart !== undefined)) return this.lost(s);
    a.picked = true;
    if (off !== undefined) [a.center, a.held] = [off, false];
    else if (apart !== undefined) [a.center, a.held] = [apart, true];
    else if (a.center === undefined && typeof picked === 'number' && picked < rest) [a.center, a.held] = [rest - picked, true];
    else if (a.center === undefined && rest === n) a.center = 0;
    if (a.center === undefined) return said.match ? this.lost(s) : true; // le centre vient dans la phrase suivante
    const width = rest - a.center;
    if (width !== n || (said.count !== undefined && said.count !== n) || (typeof picked === 'number' && picked !== rest && picked !== width)) {
      this.report('error', 'halves', `${a.live} mailles, dont ${a.center} au centre : côtés de ${n} et ${width}, le patron ne tombe pas juste`);
      return true;
    }
    this.other(a, n);
    return !said.match || this.mirror(a, s);
  }

  private other(a: Apart, n: number): void {
    const center = a.center as number;
    const right = a.side === 'RS';
    const second = this.side(a, 2, n, a.held ? 0 : center);
    this.apart = { ...a, second };
    const [one, two] = [a.first, second].map((x) => ({ ...(x.sides[0] as Split['sides'][number]), edge: 0 })) as [Neckline['right'], Neckline['left']];
    const of = a.parent.piece.name;
    this.necklines.push({ parent: a.parent, row: a.rows, center, held: a.held, right: right ? one : two, left: right ? two : one,
      middle: a.held ? { take: 'needle', of, after: n } : { take: 'top-edge', of: two.draft.piece.name, rows: [1, 1], after: 0 } });
  }

  /** Refait au second cote ce qui a ete fait au premier. */
  private mirror(before: Apart, s: string): boolean {
    const a = this.apart ?? before;
    const x = a.second;
    if (!x || a.odd) return this.lost(s);
    const { half } = x.sides[0] as Split['sides'][number];
    const waiting = (): boolean => half.neck.length + half.outer.length > 0;
    const again = (op: Op): boolean => {
      if (op === 'settle') return !waiting() || this.knitBoth(x);
      if (op === 'off') {
        const good = !waiting() || this.knitBoth(x);
        this.offBoth(x);
        return good;
      }
      if ('edge' in op) half[op.edge].push(op.step);
      else return this.knitBoth(x, Math.max(0, op.to - x.rows));
      return true;
    };
    const good = [...a.first.log].every(again) && again('settle');
    const [one, two] = [a.first, x].map((y) => widthOf((y.sides[0] as Split['sides'][number]).half));
    if (!good || one !== two) {
      this.report('error', 'halves', `second côté : il reste ${two as number} mailles, ${one as number} au premier`);
      return true;
    }
    if (two === 0) {
      this.split = undefined;
      this.closed = true;
    }
    const shifted = a.first.log.some((op) => typeof op === 'object' && 'edge' in op && op.step.way === 'bo');
    this.report('warning', 'halves', `côté 2 déduit du côté 1${shifted ? ' : rabats décalés d\'un rang, au début du rang où leur bord se présente' : ''}${
      a.other ? ' ; les points des rangs écrits du côté 1 ne sont pas repris, le motif de la pièce continue' : ''}`);
    return true;
  }

  /** Cotes deja tricotes en meme temps : « complete other side to match » n'ajoute rien. */
  private bothDone(s: string): boolean {
    const d = this.current();
    const known = this.necklines.some((x) => x.right.draft === d || x.left.draft === d);
    return known && this.said(s) !== undefined;
  }

  // ----- Phrases -----

  /** Rang « Next row: … » de l'une de ces phrases ; rend les phrases qui le suivent, undefined si ce n'en est pas un. */
  protected apartRow(raw: string): string | undefined {
    if (this.split?.sides.length === 1) this.settle();
    const colon = raw.indexOf(':');
    if (colon < 0) return undefined;
    const text = this.inPattern(raw.slice(colon + 1).trim());
    const rest = this.leaving(text, this.sideOf(/\((rs|ws|end|env)\b/i.exec(raw.slice(0, colon))?.[1]));
    if (rest !== undefined) return rest;
    const [head = '', ...more] = sentences(text);
    const { apart: a } = this;
    return a && !a.second && (this.o.rejoin.test(head) || a.picked) && this.rejoining(head) ? more.join(' ') : undefined;
  }

  protected override shapeStep(said: string): boolean {
    const s = this.inPattern(said);
    if (this.rejoining(s)) return true;
    // « A 40 cm de hauteur totale, tricoter 10 m., tourner… » : droit jusque-la, le rang suivant sur l'endroit
    const height = this.split ? null : this.o.height.exec(s);
    const then = height ? s.slice(height[0].length) : '';
    if (height && this.current().piece.construction === 'flat' && (this.o.turned.test(then) || this.two.named.test(then))) {
      super.shapeStep(this.o.upTo(height[1] as string));
      return this.shapeStep(then) || this.lost(s);
    }
    const rest = this.leaving(s);
    if (rest !== undefined) return rest === '' || this.shapeStep(rest);
    // des rabats encore en attente se tricotent avant toute autre instruction, sauf « en meme temps »
    if (this.split?.sides.length === 1 && !this.o.meanwhile.test(s)) this.settle();
    this.followed();
    const x = this.split;
    if (!x) return super.shapeStep(s);
    const edges = (t: string): boolean => this.two.bo.test(t) || this.two.dec.test(t);
    // « … 3 times (7 sts) » : compte du seul cote en cours
    const left0 = x.sides.length === 1 && edges(s) ? this.o.left.exec(s) : null;
    if (left0) {
      const at = this.diagnostics.length;
      this.shapeStep(`${s.slice(0, left0.index)}.`);
      if (this.diagnostics.slice(at).some((d) => d.severity === 'error')) return true;
      this.settle();
      const now = widthOf((x.sides[0] as Split['sides'][number]).half);
      if (now !== Number(left0[1])) this.report('error', 'count-check', `le patron annonce ${left0[1] as string} mailles, la lecture en donne ${now}`);
      return true;
    }
    const these = this.o.these.exec(s);
    const last = this.o.last.exec(s);
    if (last && x.sides.length === 1) {
      this.settle();
      if (this.split && Number(last[1]) === widthOf((x.sides[0] as Split['sides'][number]).half)) this.offBoth(x);
      else return this.lost(s);
      return true;
    }
    if (!these) return super.shapeStep(s);
    const width = widthOf((x.sides[x.sides.length - 1] as Split['sides'][number]).half);
    if (these[1] !== undefined && Number(these[1]) !== width) {
      this.report('error', 'count-check', `le patron annonce ${these[1]} mailles, la lecture en donne ${width}`);
    }
    const left = s.slice(these[0].length).replace(this.o.doing, (_, verb: string) => this.o.verbs[verb.toLowerCase() as keyof typeof this.o.verbs]).trim();
    if (left === '' || left === '.') return true;
    if (edges(left)) return this.shapeStep(left) || this.lost(s);
    this.settle();
    return this.evenBoth(x, left) || super.shapeStep(left) || this.lost(s);
  }

  /** Une autre piece commence, ou le patron finit : le second cote doit avoir ete lu. */
  private sidesEnd(): void {
    const { apart: a, line, original } = this;
    if (!a) return;
    this.apart = undefined;
    const [one, two] = [a.first, a.second].map((x) => x && widthOf((x.sides[0] as Split['sides'][number]).half));
    if (a.second && (two === 0 || one !== 0)) return;
    [this.line, this.original] = [a.line, a.phrase];
    this.report('error', 'halves', a.second ? `« ${a.parent.piece.name} » : il reste ${two as number} mailles au second côté`
      : `« ${a.parent.piece.name} » : second côté non lu, ${a.live - widthAtStart(a)} mailles attendent`);
    [this.line, this.original] = [line, original];
  }

  override begin(): Draft {
    this.settle();
    this.followed();
    this.sidesEnd();
    return super.begin();
  }

  override finish(): void {
    this.settle();
    this.followed();
    this.sidesEnd();
    super.finish();
  }
}

/** Mailles du premier cote a son depart. */
function widthAtStart(a: Apart): number {
  const [s] = (a.first.sides[0] as Split['sides'][number]).draft.piece.start ?? [];
  return s?.n ?? 0;
}

/** Mailles perdues aux bords par un rang de `width` mailles ; undefined s'il en perd ou en gagne ailleurs. */
export function losses(r: Row, width: number): Loss[] | undefined {
  const items = fit(withoutMarkers(r.row), width);
  if (!items) return undefined;
  const out: Loss[] = [];
  let [taken, net] = [0, 0];
  const list = flat(items);
  const off = list.findIndex((i) => (i as { st: string }).st !== 'bo');
  const bound = off < 0 ? list.length : off;
  if (bound > 0) out.push({ first: true, way: 'bo', n: bound, inset: 0 });
  taken = bound;
  for (const i of list.slice(bound)) {
    const d = stitch((i as { st: string }).st);
    if (!d || d.closes) return undefined;
    const less = d.consumes - d.outputs.length;
    const [before, after] = [taken, width - taken - d.consumes];
    taken += d.consumes;
    net += less;
    if (less === 1) out.push({ first: before - bound === after ? undefined : before - bound < after, way: 'dec', n: 1, inset: Math.min(before - bound, after) });
  }
  const decs = out.filter((x) => x.way === 'dec');
  if (net === 0) return out.filter((x) => x.way === 'bo'); // jetes et diminutions d'un motif
  if (decs.length !== net || decs.some((x) => x.inset > NEAR) || new Set(decs.map((x) => x.first)).size !== decs.length || (bound > 0 && decs.some((x) => x.first !== false))) return undefined;
  return out;
}
