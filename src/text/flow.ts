// Tours d'un tricot en rond dont les instructions ne commencent pas au debut du tour : « k until 1 st from M », puis « K1, sm ».
// Le fil des points est suivi maille par maille, marqueurs compris, et coupe en tours la ou le tour commence vraiment.

import type { Item, Row, StitchItem } from '../model/pattern.ts';
import { isItemRepeat } from '../model/pattern.ts';
import { produces, stitch } from '../model/stitches.ts';
import { foldItems } from './row_tools.ts';

/** Ou s'arrete un « jusqu'a » : marqueur suivant, marqueur du debut du tour. */
type Stop = 'marker' | 'main';

/** Un geste du fil des points. */
export type Move =
  | { do: 'stitch'; st: string; n: number }
  /** Tricoter jusqu'a `less` mailles d'un repere ; a sa hauteur, un tour entier si `around`. */
  | { do: 'knit'; to: Stop; less: number; around?: true }
  | { do: 'slip' }
  | { do: 'remove'; main?: true }
  | { do: 'place'; main?: true }
  /** Mailles jusqu'au marqueur suivant, mises en attente. */
  | { do: 'hold' }
  | { do: 'cast'; n: number };

interface Mark {
  at: number;
  main: boolean;
}

/** Morceau du tour en cours ; `run` : jersey, marqueurs franchis compris. */
type Part = { item: Item } | { run: number; crossed: boolean; /** Mailles entre sa fin et le marqueur suivant. */ left: number | undefined } | { slip: true };

const isRun = (p: Part | undefined): p is Extract<Part, { run: number }> => p !== undefined && 'run' in p;

export class RoundFlow {
  /** Mailles du tour d'avant, et celles deja tricotees dans celui-ci. */
  private width: number;
  private at = 0;
  private made = 0;
  private old: Mark[];
  private fresh: Mark[] = [];
  private parts: Part[] = [];
  readonly rows: Row[] = [];
  /** Mailles laissees en attente, et montees ensuite a leur place ; `row` : leur tour, compte depuis 1. */
  readonly held: { n: number; row: number; cast: number }[] = [];

  /** `main` : rang, parmi les marqueurs, de celui qui devient le debut du tour. */
  constructor(width: number, marks: readonly number[], main: number) {
    this.width = width;
    this.old = marks.map((at, i) => ({ at, main: i === main }));
  }

  /** Copie : un geste impossible ne doit rien changer. */
  private snapshot(): () => void {
    const { width, at, made } = this;
    const [old, fresh, parts, rows, held] = [[...this.old], [...this.fresh], [...this.parts], this.rows.length, this.held.map((x) => ({ ...x }))];
    return () => {
      Object.assign(this, { width, at, made, old, fresh, parts });
      this.rows.length = rows;
      this.held.splice(0, this.held.length, ...held);
    };
  }

  /** Suit ces gestes ; faux, sans rien changer, si l'un d'eux est impossible (marqueur absent, maille a cheval). */
  play(moves: readonly Move[]): boolean {
    const undo = this.snapshot();
    if (moves.every((m) => this.one(m))) return true;
    undo();
    return false;
  }

  /** Mailles qui restent avant le marqueur du debut du tour ; 0 s'il est la. */
  toMain(): number {
    const main = this.marks().find((m) => m.main);
    return main ? (main.at - this.made + this.total()) % this.total() : 0;
  }

  /** Mailles tricotees depuis le debut du tour en cours. */
  get begun(): number {
    return this.made;
  }

  /** Vrai si ce tour n'a que du jersey. */
  get plain(): boolean {
    return this.parts.every((p) => !('item' in p));
  }

  /** Mailles entre les marqueurs, depuis le premier du tour ; la derniere partie va jusqu'a lui. */
  widths(): number[] {
    const marks = this.marks().map((m) => m.at).sort((a, b) => a - b);
    return marks.map((at, i) => (marks[i + 1] ?? (marks[0] as number) + this.total()) - at);
  }

  /** Finit le tour en cours. */
  close(): void {
    if (this.at > 0 || this.parts.length > 0) {
      this.knit(this.width - this.at);
      this.flush();
    }
  }

  /** Oublie le tour en cours, s'il n'a que du jersey. */
  forget(): void {
    this.old = this.marks();
    this.width = this.total();
    this.at = this.made = 0;
    this.fresh = [];
    this.parts = [];
  }

  private total(): number {
    return this.made + this.width - this.at;
  }

  private marks(): Mark[] {
    return [...this.fresh, ...this.old.map((m) => ({ ...m, at: m.at - this.at + this.made }))];
  }

  private one(m: Move): boolean {
    switch (m.do) {
      case 'stitch': return m.st === 'k' ? this.knit(m.n) : this.stitches(m.st, m.n);
      case 'knit': return this.until(m.to, m.less, m.around === true);
      case 'slip': return this.pass((x) => {
        this.fresh.push({ ...x, at: this.made });
        this.parts.push({ slip: true });
      });
      case 'remove': return this.pass((x) => {
        if (x.main !== (m.main === true)) return false;
        this.parts.push({ item: { st: 'rm' } });
        return true;
      });
      case 'place':
        this.fresh.push({ at: this.made, main: m.main === true });
        this.parts.push({ item: { st: 'pm' } });
        return true;
      case 'hold': {
        const next = this.next('marker', 0);
        if (next === undefined || next <= this.at) return false;
        const n = next - this.at;
        this.held.push({ n, row: this.rows.length + 1, cast: 0 });
        this.parts.push({ item: { st: 'hold', n } });
        this.at = next;
        return true;
      }
      case 'cast': {
        const last = this.held[this.held.length - 1];
        if (last) last.cast += m.n;
        this.parts.push({ item: { st: 'co', n: m.n } });
        this.made += m.n;
        return true;
      }
    }
  }

  /** Le marqueur qui est ici. */
  private pass(then: (m: Mark) => boolean | void): boolean {
    const i = this.old.findIndex((m) => m.at === this.at);
    const mark = this.old[i];
    if (!mark || then(mark) === false) return false;
    this.old.splice(i, 1);
    return true;
  }

  /** Place, dans ce tour, d'un repere a `less` mailles pres. */
  private next(to: Stop, less: number, past = false): number | undefined {
    const at = this.old.filter((m) => to === 'marker' || m.main).map((m) => m.at - less).filter((x) => x > this.at || (x === this.at && !past));
    return at.length === 0 ? undefined : Math.min(...at);
  }

  private until(to: Stop, less: number, around: boolean): boolean {
    let next = this.next(to, less, around);
    if (next === undefined) {
      if (!this.marks().some((m) => to === 'marker' || m.main)) return false;
      this.knit(this.width - this.at);
      this.flush();
      next = this.next(to, less);
    }
    return next !== undefined && this.knit(next - this.at);
  }

  /** `n` mailles endroit, marqueurs glisses au passage, sur le tour suivant s'il le faut. */
  private knit(n: number): boolean {
    for (let left = n; left > 0;) {
      if (this.at === this.width) this.flush();
      const k = Math.min(left, this.width - this.at);
      if (k <= 0) return false;
      const passed = this.old.filter((m) => m.at < this.at + k);
      this.fresh.push(...passed.map((m) => ({ ...m, at: this.made + m.at - this.at })));
      this.old = this.old.filter((m) => m.at >= this.at + k);
      this.at += k;
      this.made += k;
      const ahead = this.next('marker', 0);
      this.parts.push({ run: k, crossed: passed.length > 0, left: ahead === undefined ? undefined : ahead - this.at });
      left -= k;
    }
    return true;
  }

  private stitches(st: string, n: number): boolean {
    const def = stitch(st);
    if (!def || def.category === 'marker') return false;
    for (let i = 0; i < n; i++) {
      if (this.at === this.width && def.consumes > 0) this.flush();
      const to = this.at + def.consumes;
      if (to > this.width || this.old.some((m) => def.consumes > 0 && m.at >= this.at && m.at < to)) return false;
      this.at = to;
      this.made += produces(def);
      this.parts.push({ item: { st } });
    }
    return true;
  }

  /** Le tour est complet : ecrit avec des « jusqu'au marqueur » la ou c'est possible. */
  private flush(): void {
    const items: Item[] = [];
    for (let i = 0; i < this.parts.length;) {
      const p = this.parts[i] as Part;
      if (!isRun(p)) {
        items.push('item' in p ? p.item : { st: 'sm' });
        i++;
        continue;
      }
      // jersey de suite, marqueurs glisses entre deux compris
      let [end, run, crossed, last] = [i + 1, p.run, p.crossed, p];
      for (let k = end; k < this.parts.length; k++) {
        const x = this.parts[k];
        if (x && 'slip' in x) continue;
        if (!isRun(x)) break;
        run += x.run;
        crossed ||= x.crossed || k > end;
        [end, last] = [k + 1, x];
      }
      // un marqueur laisse a la fin du tour est glisse par le jersey aussi
      const rest = this.parts.slice(end).every((x) => 'slip' in x);
      items.push(rest ? { st: 'k', until: 0 } : last.left !== undefined && !crossed ? { st: 'k', until: last.left, before: 'marker' } : run === 1 ? { st: 'k' } : { st: 'k', n: run });
      i = rest ? this.parts.length : end;
    }
    this.rows.push({ row: foldItems(items) });
    this.old = this.fresh;
    this.width = this.made;
    this.fresh = [];
    this.parts = [];
    this.at = this.made = 0;
  }
}

/** Gestes d'un rang lu ; « jusqu'a la fin » : jusqu'au marqueur du debut du tour. Undefined si un point ne s'y prete pas. */
export function movesOf(items: readonly Item[]): Move[] | undefined {
  const out: Move[] = [];
  for (const i of items) {
    if (isItemRepeat(i)) {
      const inner = i.times === undefined ? undefined : movesOf(i.rep);
      if (!inner) return undefined;
      for (let t = 0; t < (i.times ?? 0); t++) out.push(...inner);
      continue;
    }
    const move = moveOf(i);
    if (!move) return undefined;
    out.push(move);
  }
  return out;
}

function moveOf(i: StitchItem): Move | undefined {
  if (i.until !== undefined) {
    if (i.st !== 'k' || i.before === 'gap') return undefined;
    return i.before === 'marker' ? { do: 'knit', to: 'marker', less: i.until } : { do: 'knit', to: 'main', less: i.until, around: true };
  }
  switch (i.st) {
    case 'sm': return { do: 'slip' };
    case 'rm': return { do: 'remove' };
    case 'pm': return { do: 'place' };
    case 'co': return { do: 'cast', n: i.n ?? 1 };
    case 'hold': return undefined;
    default: return { do: 'stitch', st: i.st, n: i.n ?? 1 };
  }
}
