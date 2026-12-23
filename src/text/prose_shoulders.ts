// Corps en rond separe sous les bras : le tour qui rabat les deux dessous de bras, puis le dos et le devant, chacun a plat
// dans les motifs du corps ; tete de manche ouverte de meme. Encolure et epaules en rangs raccourcis a l'allemande, les deux
// cotes tricotes ensemble, chacun avec sa pelote.

import type { Item, Row, Side } from '../model/pattern.ts';
import { columnsOf, cropped, halfRow, widthOf, withoutMarkers } from './halves.ts';
import type { Field, Half } from './halves.ts';
import { advanced, fit, layoutRow } from './panel.ts';
import type { Layout } from './panel.ts';
import type { Split } from './prose_halves.ts';
import { SHOULDERS } from './prose_shoulders_lexicon.ts';
import type { Shoulders } from './prose_shoulders_lexicon.ts';
import { ProseZones } from './prose_zones.ts';
import type { Draft } from './read.ts';
import { foldRows, merged } from './row_tools.ts';
import { sewn } from './seams.ts';
import type { Segment } from './seams.ts';

/** Partie d'un tour separe, tricotee ensuite a plat. */
interface Part {
  name: string;
  n: number;
  /** Mailles de l'aiguille avant elle. */
  after: number;
  layout: Layout | undefined;
  draft?: Draft;
}

interface Parted {
  draft: Draft;
  /** Tour qui rabat les dessous de bras. */
  row: number;
  parts: Part[];
  /** Mailles rabattues au debut du tour, au cote, a la fin. */
  off: { start: number; side: number; end: number };
}

type EdgeName = 'right' | 'left';

/** Epaules en cours : mailles laissees a chaque bord de la piece, vu de l'endroit, par les rangs raccourcis. */
interface Turning {
  draft: Draft;
  field: Field;
  live: number;
  left: Partial<Record<EdgeName, number>>;
  /** Cotes dont les mailles sont en attente. */
  done: Set<Half>;
  told: boolean;
}

export abstract class ProseShoulders extends ProseZones {
  protected readonly parted: Parted[] = [];
  private neckAt: { draft: Draft; side: number; center: number } | undefined;
  private turning: Turning | undefined;

  private get sh(): Shoulders {
    return SHOULDERS[this.lang];
  }

  protected override opened(s: string): boolean {
    return this.partBody(s) || this.openCap(s) || this.neckRow(s) || this.shortRow(s) || super.opened(s);
  }

  protected override shapeStep(s: string): boolean {
    return this.flatAgain(s) || this.takeBack(s) || this.neckMarks(s) || this.together(s) || super.shapeStep(s);
  }

  // ----- Tours qui separent -----

  /** Mailles comme elles se presentent, en un motif d'un tour. */
  private evenLayout(live: number): Layout | undefined {
    const items = this.evenRow(this.rowsIn(this.current()))?.row;
    const row = items && fit(withoutMarkers(items), live);
    return row ? [[{ name: '', rows: [row], at: 0 }]] : undefined;
  }

  /** Rangs du corps, rabats compris : `start` et `end` mailles aux bouts du tour, `side` apres `to` mailles. */
  private partRound(d: Draft, live: number, off: Parted['off'], to: number, names: string[]): Parted | undefined {
    const layout = this.layoutNow() ?? this.evenLayout(live);
    if (!layout) return undefined;
    const whole = layoutRow(layout, 'RS');
    const from = to + off.side;
    const parts = off.side > 0 ? [[off.start, to], [from, live - off.end]] as const : [[off.start, live - off.end]] as const;
    if (parts.some(([a, b]) => b - a < 2)) return undefined;
    const rows = parts.map(([a, b]) => columnsOf(whole, live, a, b));
    if (rows.includes(undefined)) return undefined;
    const bo = (n: number): Item[] => (n > 0 ? [{ st: 'bo', n }] : []);
    const [one = [], two = []] = rows as Item[][];
    this.add([{ row: merged([...bo(off.start), ...one, ...bo(off.side), ...two, ...bo(off.end)]) }]);
    let done = 0;
    const p: Parted = { draft: d, row: this.unfoldedRows(d), off, parts: parts.map(([a, b], i) => {
      const at = done;
      done += b - a;
      // le tour de rabat suit les motifs : la suite, sur l'envers, prend le rang d'apres
      return { name: names[i] as string, n: b - a, after: at, layout: cropped(advanced(layout), live, 'WS', true, a, b, true) };
    }) };
    this.parted.push(p);
    return p;
  }

  /** Mailles rabattues a cheval sur le debut du tour : au debut, et a la fin. */
  private astride(d: Draft, n: number): { start: number; end: number } | undefined {
    const end = (this.leftOver.get(d) ?? 0) - (this.shifted.get(d) ?? 0);
    return end < 0 || end > n ? undefined : { start: n - end, end };
  }

  /** Dos et devant : rabattre sous un bras, puis sous l'autre. */
  private partBody(s: string): boolean {
    const m = this.sh.part.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round') return false;
    const live = this.live();
    const off = this.astride(d, Number(m[1]));
    if (live === undefined || !off) return this.lost(s);
    const middle = this.sideMark.get(d) ?? live / 2;
    const rest = s.slice(m[0].length);
    const held = this.sh.held.exec(rest)?.[1];
    const { names } = this.sh;
    // la partie en attente est la premiere du tour : le fil est au bout de l'autre
    const first = held !== undefined && !this.sh.front.test(held) ? names.back : names.front;
    const p = this.partRound(d, live, { ...off, side: Number(m[3]) }, middle - Number(m[2]) + (this.shifted.get(d) ?? 0), [first, first === names.front ? names.back : names.front]);
    if (!p) return this.lost(s);
    if (m[4] !== undefined && p.parts.some((x) => x.n !== Number(m[4]))) {
      this.report('error', 'count-check', `le patron annonce ${m[4]} mailles par partie, la lecture en donne ${p.parts.map((x) => x.n).join(' et ')}`);
    }
    this.report('warning', 'parted', `« ${d.piece.name} » séparé sous les bras : ${p.parts.map((x) => `${x.name.toLowerCase()} ${x.n} mailles`).join(', ')}`);
    return true;
  }

  /** Tete de manche : rabattre sous le bras, le reste a plat. */
  private openCap(s: string): boolean {
    const m = this.sh.cap.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round' || !this.leftOver.has(d)) return false;
    const live = this.live();
    const off = this.astride(d, Number(m[1]));
    const p = live !== undefined && off ? this.partRound(d, live, { ...off, side: 0 }, 0, [this.sh.names.cap]) : undefined;
    if (!p) return this.lost(s);
    const [cap] = p.parts as [Part];
    if (m[2] !== undefined && Number(m[2]) !== cap.n) this.report('error', 'count-check', `le patron annonce ${m[2]} mailles, la lecture en donne ${cap.n}`);
    this.flatPart(p, cap);
    return true;
  }

  // ----- Parties a plat -----

  private flatPart(p: Parted, x: Part): void {
    this.heading = x.name;
    const d = this.from([{ take: 'needle', of: p.draft.piece.name, n: x.n, ...(x.after > 0 ? { after: x.after } : {}) }], false, 0);
    d.piece.firstSide = 'WS';
    x.draft = d;
    if (x.layout) this.remember(d, x.layout);
  }

  /** Partie de la section en cours, pas encore commencee. */
  private waitingPart(): { p: Parted; x: Part } | undefined {
    const p = this.parted.at(-1);
    const { front } = this.sh;
    const x = p?.parts.find((y) => y.draft === undefined && this.section !== undefined && front.test(this.section) === (y.name === this.sh.names.front));
    return p && x ? { p, x } : undefined;
  }

  /** « En aller-retour, … » : la partie nommee par la section commence, si elle ne l'a pas fait. */
  private flatAgain(s: string): boolean {
    const m = this.sh.flat.exec(s);
    if (!m) return false;
    const w = this.waitingPart();
    if (!w && !this.parted.some((p) => p.parts.some((x) => x.draft === this.current()))) return false;
    if (w) this.flatPart(w.p, w.x);
    const rest = s.slice(m[0].length);
    if (rest !== '') this.sentence(rest.charAt(0).toUpperCase() + rest.slice(1));
    return true;
  }

  private takeBack(s: string): boolean {
    const join = this.parted.length > 0 ? this.sh.rejoin.exec(s) : null;
    if (join) {
      const d = this.current();
      if (d.spans.length === 0 && this.parted.some((p) => p.parts.some((x) => x.draft === d))) {
        const side = this.sideOf(join[1]);
        if (side !== undefined && side !== (d.piece.firstSide ?? 'RS')) return this.lost(s);
      }
      return true;
    }
    const m = this.sh.back.exec(s);
    const w = m && this.waitingPart();
    if (!m || !w) return false;
    const n = m[1] || m[2];
    if (n && Number(n) !== w.x.n) this.report('error', 'count-check', `le patron annonce ${n} mailles en attente, la lecture en donne ${w.x.n}`);
    this.flatPart(w.p, w.x);
    return true;
  }

  /** Manche cousue : les mailles rabattues sous le bras, en travers du debut des deux tours, le sont aussi. */
  protected override seam(s: string): boolean {
    const at = this.joins.length;
    if (!super.seam(s)) return false;
    const body = this.parted.find((p) => p.parts.length === 2);
    const arm = this.parted.find((p) => p.parts.length === 1);
    if (!body || !arm || !this.w.setIn.test(s) || this.joins.length === at) return true;
    const piece = (p: Parted) => ({ take: 'top-edge' as const, of: p.draft.piece.name, rows: [p.row, p.row] as [number, number] });
    // du dos au devant : la fin du tour du corps puis son debut ; la manche, face a lui, a rebours
    const under = [{ len: body.off.end, take: (lo: number, hi: number) => ({ ...piece(body), n: hi - lo, after: body.off.start + body.off.side + lo }) },
      { len: body.off.start, take: (lo: number, hi: number) => ({ ...piece(body), n: hi - lo, after: lo }) }];
    const sleeve = [{ len: arm.off.start, take: (lo: number, hi: number) => ({ ...piece(arm), n: hi - lo, after: arm.off.start - hi }) },
      { len: arm.off.end, take: (lo: number, hi: number) => ({ ...piece(arm), n: hi - lo, after: arm.off.start + arm.off.end - hi }) }];
    const all = (x: Segment[]): Segment[] => x.filter((y) => y.len > 0);
    this.sew('dessous de bras', sewn(all(sleeve), all(under)));
    return true;
  }

  // ----- Encolure entre deux marqueurs -----

  private neckMarks(s: string): boolean {
    const m = this.sh.neck.exec(s);
    if (!m) return false;
    const [side, center] = [Number(m[1]), Number(m[2])];
    const live = this.live();
    if (live !== undefined && 2 * side + center !== live) this.report('error', 'count-check', `marqueurs d'encolure : ${side} + ${center} + ${side} mailles, la lecture en a ${live}`);
    else this.neckAt = { draft: this.current(), side, center };
    return true;
  }

  /** Rang qui separe les deux cotes aux marqueurs, tricote d'un bout a l'autre. */
  private neckRow(s: string): boolean {
    const m = this.sh.divide.exec(s);
    const d = this.current();
    if (!m || this.neckAt?.draft !== d) return false;
    const live = this.live();
    const { side, center } = this.neckAt;
    if (live === undefined || center !== Number(m[1]) || !this.divided(d, live, { edge: 0, left: side, center, held: false }, this.nextSide())) return this.lost(s);
    if (m[2] !== undefined && Number(m[2]) !== side) this.report('error', 'count-check', `le patron annonce ${m[2]} mailles de chaque côté, la lecture en donne ${side}`);
    return true;
  }

  // ----- Rabats qui continuent -----

  /** Rabats d'encolure suivis de « en meme temps, quand… » : la suite commence avant leur fin. */
  private together(s: string): boolean {
    const { split, sh } = this;
    if (!split) return false;
    if (sh.meanwhile.test(s)) {
      if (split.phrase === undefined) return false;
      return this.evenBoth(split, s) || this.lost(s);
    }
    const next = this.lines.slice(this.line).find((x) => x.trim() !== '');
    if (split.phrase !== undefined || next === undefined || !sh.meanwhile.test(next.trim())) return false;
    this.meanwhile = true;
    const read = super.shapeStep(s);
    this.meanwhile = false;
    return read;
  }

  // ----- Rangs raccourcis -----

  /** Rangs raccourcis des epaules, puis le dernier rang de chaque cote. */
  private shortRow(s: string): boolean {
    const { sh, turning: t } = this;
    const m = sh.short.exec(s);
    const last = !m && t && this.split ? sh.last.exec(s) : null;
    const text = m?.[4] ?? last?.[1];
    if (text === undefined || this.current().piece.construction !== 'flat') return false;
    const rows = m?.[2] === undefined ? 1 : Number(m[2]) - Number(m[1]) + 1;
    const held = sh.rest.exec(text);
    const steps = (held ? text.slice(0, held.index) : text).trim();
    if (!(rows > 0) || !this.startTurning()) return this.lost(s);
    const side = this.turning?.field.side === 'RS' ? 'WS' : 'RS'; // du rang a venir
    if (m?.[3] !== undefined && this.sideOf(m[3]) !== side) this.report('warning', 'side', 'rangs raccourcis : le patron les annonce de l\'autre côté du tricot');
    for (let i = 0; i < rows; i++) if (!this.oneShort(steps)) return this.lost(s);
    if (held) this.shoulderHeld(Number(held[1]));
    return true;
  }

  private startTurning(): boolean {
    const x = this.split;
    if (this.turning && (this.turning.draft === this.current() || x !== undefined)) return true;
    const d = this.current();
    if (x) {
      x.phrase = undefined; // les rabats en attente continuent avec les rangs raccourcis
      const total = x.sides.reduce((n, y) => n + widthOf(y.half), 0);
      this.turning = { draft: d, field: x.field, live: total, left: {}, done: new Set(), told: false };
      return true;
    }
    const live = this.live();
    if (live === undefined || d.spans.length === 0) return false;
    this.turning = { draft: d, field: this.fields(live, this.nextSide())(), live, left: {}, done: new Set(), told: false };
    return true;
  }

  private oneShort(text: string): boolean {
    const { sh, turning: t, split: x } = this;
    if (!t) return false;
    const [head = '', other] = text.split(sh.other);
    const goal = other ?? head;
    // un tour des deux cotes : sur l'endroit, du bord droit au bord gauche
    const side: Side = t.field.side === 'RS' ? 'WS' : 'RS';
    const [begin, end]: [EdgeName, EdgeName] = side === 'RS' ? ['right', 'left'] : ['left', 'right'];
    const double = sh.toDouble.exec(goal);
    const toLast = sh.toLast.exec(goal);
    const known = t.left[end];
    const stop = double ? (known === undefined ? Number.NaN : known + 1 + Number(double[1])) : toLast ? Number(toLast[1] ?? toLast[2]) : sh.toEnd.test(goal) ? 0 : Number.NaN;
    const skip = sh.double.test(head) ? t.left[begin] : 0;
    if (Number.isNaN(stop) || skip === undefined || sh.turn.test(goal) !== stop > 0) return false;
    const middle = sh.middle.exec(head);
    if (!x) {
      if (other !== undefined) return false;
      const good = middle ? this.shortDivide(t, side, Number(middle[1]), skip, stop) : this.shortWhole(t, side, skip, stop);
      if (good) t.left[end] = stop;
      return good;
    }
    const off = other === undefined ? undefined : sh.off.exec(other)?.[1];
    const good = this.shortSides(t, x, side, { skip, stop, ...(off === undefined ? {} : { off: Number(off) }) }, other === undefined);
    if (good) t.left[end] = stop;
    return good;
  }

  /** Rang raccourci d'un bout a l'autre de la piece, avant l'encolure. */
  private shortWhole(t: Turning, side: Side, skip: number, stop: number): boolean {
    if (!t.field.advance() || skip + stop >= t.live) return false;
    const [a, b] = [skip > 0 ? skip + 1 : 0, t.live - stop];
    const row = [...(skip > 0 ? [{ st: 'sl' }] : []), ...(side === 'RS' ? t.field.part(a, b) : t.field.part(t.live - b, t.live - a))];
    this.add([{ row: merged(row), ...(stop > 0 ? { turn: true } : {}) }]);
    return true;
  }

  /** Rang raccourci qui rabat les mailles du milieu : chaque cote continue avec sa pelote. */
  private shortDivide(t: Turning, side: Side, center: number, skip: number, stop: number): boolean {
    const left = this.neckAt?.draft === t.draft && this.neckAt.center === center ? this.neckAt.side : (t.live - center) / 2;
    return Number.isInteger(left) && this.divided(t.draft, t.live, { edge: 0, left, center, held: false, short: { skip, stop } }, side, { field: t.field, from: 0 });
  }

  /** Un rang des deux cotes, ou du seul qui reste. */
  private shortSides(t: Turning, x: Split, side: Side, at: { skip: number; stop: number; off?: number }, alone: boolean): boolean {
    const order = [...x.sides].sort((a, b) => (side === 'RS' ? 1 : -1) * (a.half.from - b.half.from));
    const live = order.filter((y) => !t.done.has(y.half));
    if (live.length === 0 || (live.length === 1) !== alone || !t.field.advance()) return false;
    x.rows++;
    for (const y of live) {
      const first = y === order[0]; // il commence au bord exterieur, et finit a l'encolure
      if (!first && at.off !== undefined) y.half.neck.unshift({ way: 'bo', n: at.off, gap: 0 });
      const short = first ? { skip: at.skip, stop: 0 } : { skip: 0, stop: at.stop };
      const items = halfRow(t.field, y.half, x.rows, short);
      if (!items) return false;
      const fresh = y.draft.spans.length === 0 && short.skip > 0;
      const row: Row = { row: fresh ? merged([{ st: 'sl', n: short.skip }, ...items]) : items, ...(short.stop > 0 ? { turn: true } : {}) };
      y.draft.spans.push(...foldRows([row]).map((block) => ({ block })));
      y.draft.next++;
      if (fresh && !t.told) {
        t.told = true;
        this.report('warning', 'short-rows', `« ${y.draft.piece.name} » : ${short.skip} mailles laissées par le rang raccourci sont glissées à son premier rang`);
      }
    }
    return true;
  }

  /** Mailles d'une epaule laissees en attente : le cote qui vient d'aller jusqu'au bout. */
  private shoulderHeld(n: number): void {
    const { split: x, turning: t } = this;
    if (!x || !t) return;
    const right = t.field.side === 'RS';
    const y = [...x.sides].filter((z) => !t.done.has(z.half)).sort((a, b) => (right ? 1 : -1) * (b.half.from - a.half.from))[0];
    if (!y) return;
    t.done.add(y.half);
    if (y.half.neck.length + y.half.outer.length > 0) this.report('error', 'halves', `« ${y.draft.piece.name} » : ${y.half.neck.length + y.half.outer.length} rabats n'ont pas eu lieu avant la fin de l'épaule`);
    if (widthOf(y.half) !== n) this.report('error', 'count-check', `le patron annonce ${n} mailles d'épaule, la lecture en donne ${widthOf(y.half)}`);
    if (t.done.size < x.sides.length) return;
    this.split = undefined;
    this.turning = undefined;
    this.closed = true;
  }
}
