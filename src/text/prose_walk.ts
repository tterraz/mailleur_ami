// Rangs decrits un par un dans les patrons des marques francaises : « A 20 cm (76 rgs), rabattre 3 m. et terminer le rg. Au rg
// suivant, … ». Un cote de l'encolure est tricote apres l'autre. Chaque rabat est note a son rang dans le plan de la piece
// (`prose_steps.ts`), qui est tricotee ensuite comme si les deux cotes avancaient ensemble.

import type { Half } from './halves.ts';
import { widthOf } from './halves.ts';
import type { Split } from './prose_halves.ts';
import { ProseSteps, lost, newHalf, stepsAt, stepsOf } from './prose_steps.ts';
import type { Edge, Plan, Side } from './prose_steps.ts';
import { WALK as K } from './prose_walk_lexicon.ts';

interface Op {
  kind: (typeof K.ops)[number][0];
  n: number;
}

/** Ou en est la description : dernier rang decrit, compte depuis le montage, et mailles en cours. */
interface Walk {
  plan: Plan;
  row: number;
  who: Side | 'whole';
  n: number;
  /** Cote laisse en attente. */
  waiting?: { who: Side; row: number; n: number };
  /** Rang du dernier rabat de chaque bord. */
  last: Map<Edge, number>;
}

/** « rabattre 4 m., tricoter 5 m., rabattre les 20 m. suivantes… » ; undefined si un mot n'est pas compris. */
export function opsOf(text: string): Op[] | undefined {
  const out: Op[] = [];
  let s = text.trim();
  while (!/^[\s.]*$/.test(s)) {
    if (out.length > 0) {
      const link = K.link.exec(s);
      if (!link) return undefined;
      s = s.slice(link[0].length);
    }
    const found = K.ops.map(([kind, re]) => ({ kind, m: re.exec(s) })).find((x) => x.m);
    if (!found?.m) return undefined;
    out.push({ kind: found.kind, n: Number(found.m[1] ?? 0) });
    s = s.slice(found.m[0].length);
  }
  return out.length > 0 ? out : undefined;
}

/** Dernier rang d'une suite de rabats. */
const lastRow = (e: Edge): number => e.steps.reduce((t, s, i) => t + (i === 0 ? 1 : s.gap), e.from);

export abstract class ProseWalk extends ProseSteps {
  private walk: Walk | undefined;
  /** Dernier point annonce hors d'un faconnage. */
  private stitch: string | undefined;

  private walkNow(): Walk | undefined {
    return this.walk && this.walk.plan === this.plan ? this.walk : undefined;
  }

  /** Vrai si « Au rg suivant, … » continue une description rang par rang. */
  protected walking(text: string): boolean {
    return this.walkNow() !== undefined && K.next.test(text.trim());
  }

  /** Reprend apres les rabats deja notes. */
  private walkOn(p: Plan): Walk {
    const known = this.walkNow();
    if (known) return known;
    this.walk = { plan: p, row: Math.max(p.base, ...p.edges.map(lastRow)), who: 'whole', n: this.widthNow(p), last: new Map() };
    return this.walk;
  }

  // ----- Rabats -----

  /** Bord ou commence le rang `row`. */
  private edgeAt(w: Walk, row: number): Pick<Edge, 'side' | 'of' | 'kind'> {
    const first = this.faceOf(w.plan, row) === 'RS' ? 'right' as const : 'left' as const;
    const kind = this.kindOf(this.section ?? '');
    if (w.who === 'whole') return { side: first, kind };
    return w.who === first ? { side: first, kind: kind === 'armhole' ? kind : 'shoulder' } : { side: 'neck', of: w.who, kind: 'neck' };
  }

  /** Rabat au debut du rang `row`. */
  private cut(w: Walk, row: number, n: number): boolean {
    if (n > w.n || n === 0) return false;
    const at = this.edgeAt(w, row);
    const e = [...w.last.keys()].find((x) => x.side === at.side && x.of === at.of && x.kind === at.kind);
    if (e) {
      e.steps.push({ way: 'bo', n, gap: row - (w.last.get(e) as number) });
      w.last.set(e, row);
    } else {
      const edge: Edge = { ...at, from: row - 1, steps: [{ way: 'bo', n, gap: 2 }] };
      w.plan.edges.push(edge);
      w.last.set(edge, row);
    }
    w.n -= n;
    return true;
  }

  /** Le rang suivant, morceau par morceau. */
  private rowOf(w: Walk, ops: readonly Op[]): boolean {
    const row = w.row + 1;
    const kinds = ops.map((o) => o.kind).join(' ');
    const [a, b, c] = ops as [Op, Op | undefined, Op | undefined];
    const done = (good: boolean): boolean => {
      if (good) w.row = row;
      return good;
    };
    if (kinds === 'all') return done(this.cut(w, row, w.n));
    if (kinds === 'bo') return done(a.n === w.n && this.cut(w, row, a.n));
    if (kinds === 'bo end' || (kinds === 'bo to' && w.who !== 'whole')) return done(this.cut(w, row, a.n));
    if (kinds === 'bo k') return done(a.n + (b as Op).n === w.n && this.cut(w, row, a.n));
    if (kinds === 'hold bo hold') {
      if (w.who !== 'whole' || w.plan.center || w.plan.edges.some((e) => lastRow(e) > row)) return false;
      const [edge, center, other] = ops.map((o) => o.n) as [number, number, number];
      if (edge !== other || 2 * edge + center !== w.n) this.report('error', 'count-check', `${edge}, ${center} et ${other} mailles, il y en a ${w.n}`);
      else w.plan.across = { from: row - 1, edge, center };
      return done(true);
    }
    if (kinds === 'k hold') return this.slit(w, a.n, (b as Op).n);
    const centre = kinds === 'bo k bo end' ? c : kinds === 'k bo end' ? b : undefined;
    if (!centre || w.who !== 'whole' || w.plan.center) return false;
    const before = kinds === 'k bo end' ? a.n : a.n + (b as Op).n;
    const rest = w.n - before - centre.n;
    if (rest <= 0) return false;
    if (rest !== before) this.report('error', 'count-check', `${before} mailles avant les ${centre.n} du centre, ${rest} après : les deux côtés devraient être égaux`);
    if (kinds !== 'k bo end' && !this.cut(w, row, a.n)) return false;
    w.plan.center = { from: row - 1, n: centre.n };
    this.part(w, row, rest, before - (kinds === 'k bo end' ? 0 : a.n), row);
    return true;
  }

  /** Deux cotes : celui qui finit le rang `row` (ou le commence, pour une ouverture) continue, l'autre attend. */
  private part(w: Walk, row: number, now: number, later: number, since: number, begun = false): void {
    const right = (this.faceOf(w.plan, row) === 'RS') === begun;
    w.who = right ? 'right' : 'left';
    w.waiting = { who: right ? 'left' : 'right', row: since, n: later };
    [w.n, w.row] = [now, row];
  }

  /** « Tricoter 31 m., laisser les 24 m. restantes en attente. ». */
  private slit(w: Walk, now: number, later: number): boolean {
    if (w.who !== 'whole' || w.plan.center || w.plan.slit) return false;
    if (now + later !== w.n) {
      this.report('error', 'count-check', `${now} mailles tricotées et ${later} en attente, il y en a ${w.n}`);
      return true;
    }
    const from = w.row;
    this.part(w, from + 1, now, later, from, true);
    const right = this.faceOf(w.plan, from + 1) === 'RS';
    w.plan.slit = { from, right: right ? now : later, left: right ? later : now };
    return true;
  }

  /** « rabattre côté encolure tous les 2 rgs : 1 fs 3 m., 3 fs 2 m. » ; `exact` : des le rang suivant. */
  private sideCuts(w: Walk, m: RegExpExecArray, exact: boolean): boolean {
    if (w.who === 'whole') return false;
    const neck = /encolure/i.test(m[2] as string);
    const steps = stepsOf(m[4] as string, 'bo', Number(m[1] ?? m[3] ?? 2));
    const fits = (row: number): boolean => (this.edgeAt(w, row).side === 'neck') === neck;
    const row = fits(w.row + 1) ? w.row + 1 : w.row + 2;
    if (steps.length === 0 || steps.some((s) => s.gap % 2 !== 0) || lost(steps) > w.n || (exact && row > w.row + 1)) return false;
    let at = row;
    for (const [i, s] of steps.entries()) {
      if (i > 0) at += s.gap;
      if (!this.cut(w, at, s.n)) return false;
    }
    w.row = at;
    return true;
  }

  /** Ce qui se fait au rang suivant ; undefined si la phrase n'en parle pas. */
  private nextRow(w: Walk, s: string, exact: boolean): boolean | undefined {
    const edge = K.edge.exec(s);
    if (edge) return this.sideCuts(w, edge, exact);
    const ops = opsOf(s);
    return ops && this.rowOf(w, ops);
  }

  protected override byRow(p: Plan, s: string, from: number): boolean {
    const known = this.walkNow();
    if (!known && !opsOf(s)) return false;
    const w = this.walkOn(p);
    if (from < w.row) return false;
    w.row = from;
    return this.nextRow(w, s, true) ?? false;
  }

  // ----- Phrases -----

  private checked(w: Walk, n: number): void {
    if (n !== w.n) this.report('error', 'count-check', `le patron annonce ${n} mailles, la lecture en donne ${w.n}`);
  }

  /** « Reprendre les 24 m. en attente et tricoter en jersey endroit. » */
  private otherSide(w: Walk, m: RegExpExecArray): boolean {
    const { waiting } = w;
    if (!waiting) return false;
    Object.assign(w, waiting);
    delete w.waiting;
    this.checked(w, Number(m[1]));
    const then = m[2];
    if (then === undefined) return true;
    if (K.rows.test(then)) return this.walked(w, then) === true;
    const stitch = K.stitch.exec(then)?.[1]?.toLowerCase();
    return stitch !== undefined && stitch === this.stitch;
  }

  /** Une phrase de la description ; undefined si elle n'en est pas. */
  private walked(w: Walk, s: string): boolean | undefined {
    const next = K.next.exec(s);
    if (next) return this.nextRow(w, next[1] as string, true) ?? false;
    if (K.parts.test(s)) return w.waiting !== undefined;
    const rows = K.rows.exec(s);
    if (rows) {
      if (rows[2] !== undefined) this.checked(w, Number(rows[2]));
      w.row += Number(rows[1]);
      return true;
    }
    const resume = K.resume.exec(s);
    if (resume) return this.otherSide(w, resume);
    const starts = K.starts.exec(s);
    if (starts) {
      for (const m of (starts[1] as string).matchAll(K.start)) {
        for (let i = 0; i < Number(m[2] ?? 1); i++) if (!this.cut(w, ++w.row, Number(m[1]))) return false;
      }
      return true;
    }
    return this.nextRow(w, s, false);
  }

  protected override along(s: string): boolean {
    if (this.house) {
      const text = s.replace(/\s+/g, ' ').trim();
      const p = this.plan;
      if (p && K.opening.test(text)) {
        this.walkOn(p);
        return true;
      }
      const w = this.walkNow();
      const read = w && this.walked(w, text);
      if (read !== undefined) return read || this.lost(s);
      if (!p) this.stitch = K.stitch.exec(text)?.[1]?.toLowerCase() ?? this.stitch;
    }
    return super.along(s);
  }

  // ----- Piece tricotee -----

  protected override slitSides(p: Plan, slit: NonNullable<Plan['slit']>, x: Split): string | undefined {
    const { half, draft } = x.sides[0] as Split['sides'][number];
    const ready = this.knitBoth(x, slit.from - x.rows);
    if (!ready || half.outer.length + half.neck.length > 0 || widthOf(half) !== slit.right + slit.left) return `ouverture impossible, il reste ${widthOf(half)} mailles au rang ${x.rows}`;
    const from = this.nextSide() === 'RS' ? 'right' as const : 'left' as const;
    const done = this.done();
    const middle = half.from + slit.right;
    const side = (which: Side, k: number): { half: Half; draft: Split['sides'][number]['draft']; edge: number } => {
      const right = which === 'right';
      const d = this.from([{ take: 'needle', of: draft.piece.name, n: slit[which], ...(right ? {} : { after: slit.right }) }], false, done);
      d.piece.name = this.two.name(draft.piece.name, k);
      this.wholeOf.set(d, draft);
      if (from === 'left') d.piece.firstSide = 'WS';
      const h: Half = { ...newHalf(0), from: right ? half.from : middle, to: right ? middle : half.to, neckLast: right,
        outer: stepsAt(p, which, undefined, slit.from), neck: stepsAt(p, 'neck', which, slit.from) };
      return { half: h, draft: d, edge: 0 };
    };
    const first = side(from, 1);
    const second = side(from === 'right' ? 'left' : 'right', 2);
    this.heading = undefined;
    const [right, left] = from === 'right' ? [first, second] : [second, first];
    // l'encolure commence au premier rabat de chaque cote
    const below = (h: Half): number => (h.neck[0]?.at ?? 1) - 1;
    this.necklines.push({ parent: draft, row: slit.from, center: 0, held: false, slit: { right: below(right.half), left: below(left.half) }, right, left });
    this.report('warning', 'halves', `« ${draft.piece.name} » séparé après le rang ${slit.from} pour l'ouverture : ${slit[from]} mailles, puis ${slit[from === 'right' ? 'left' : 'right']}`);
    const two: Split = { field: x.field, sides: [first, second], rows: 0, turn: 0, line: p.line, phrase: undefined, all: false, log: [] };
    const good = this.knitBoth(two);
    const rest = two.sides.map((y) => widthOf(y.half));
    if (!good) return `rabats impossibles, il reste ${rest.join(' et ')} mailles de chaque côté`;
    if (rest.some((n) => n > 0)) return `après le dernier rabat, il reste ${rest.join(' et ')} mailles`;
    this.closed = true;
    return undefined;
  }
}
