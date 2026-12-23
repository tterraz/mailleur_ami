// Bords faconnes pendant que le motif continue : « Work in pat until 40 cm, AT THE SAME TIME inc 1 st each end of 8th row, then
// every 6th row 7 times ». Les rangs du motif sont lus d'abord, puis ceux qui augmentent ou diminuent y sont changes.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row } from '../model/pattern.ts';
import { readNumber } from './lexicon.ts';
import { ALONG } from './prose_along_lexicon.ts';
import { ProseGroups } from './prose_groups.ts';
import { LENGTH } from './prose_lexicon.ts';
import { SHAPE } from './prose_shape_lexicon.ts';
import type { Draft } from './read.ts';
import { unfoldRows } from './row_tools.ts';

type Way = 'inc' | 'dec';

/** Rangs a changer, comptes depuis le premier rang du passage (1, 2…). */
interface Shape {
  way: Way;
  at: number[];
  /** Mailles annoncees ensuite. */
  left?: number;
}

/** Rang uni avec une maille de plus ou de moins a `inset` mailles de chaque bord. */
export function shapedRow(r: Row, way: Way, inset = 1): Row | undefined {
  const [only] = r.row;
  if (r.row.length !== 1 || !only || isItemRepeat(only) || only.until !== 0 || (only.st !== 'k' && only.st !== 'p')) return undefined;
  const { st } = only;
  const [first, last] = way === 'inc' ? (st === 'k' ? ['m1r', 'm1l'] : ['m1p', 'm1p']) : (st === 'k' ? ['ssk', 'k2tog'] : ['p2tog', 'ssp']);
  const edge: Item = inset === 1 ? { st } : { st, n: inset };
  const row: Item[] = [edge, { st: first as string }, { st, until: way === 'inc' ? inset : inset + 2 }, { st: last as string }, { ...edge }];
  return { ...r, row };
}

export abstract class ProseAlong extends ProseGroups {
  /** Debut de chaque phrase lue, dans la piece en cours. */
  private begun: { draft: Draft; at: number }[] = [];
  /** Motif annonce, sans rang encore tricote. */
  private announced: { draft: Draft; at: number } | undefined;

  protected abstract sentence(s: string): void;

  private get a(): (typeof ALONG)['en'] | (typeof ALONG)['fr'] {
    return ALONG[this.lang];
  }

  protected phraseBegins(): void {
    if (this.drafts.length === 0) return;
    const draft = this.current();
    const at = this.unfoldedRows(draft);
    const last = this.begun[this.begun.length - 1];
    if (last?.draft !== draft) this.begun = [];
    else if (last.at === at) return;
    this.begun.push({ draft, at });
  }

  // ----- Rangs a changer -----

  /** « 8th row, then every 6th row 7 times » ; `base` : cote et mailles au depart, `total` : rangs du passage s'il est fixe. */
  private shapeOf(text: string, live: number, right: boolean, total: number | undefined): Shape | undefined {
    const { a } = this;
    const said = a.left.exec(text);
    const m = a.shape.exec((said ? text.slice(0, said.index) : text).replace(/[.\s]+$/, ''));
    if (!m) return undefined;
    const way: Way = /^(?:inc|aug)/i.test(m[1] as string) ? 'inc' : 'dec';
    const left = said ? Number(said[1]) : undefined;
    const at: number[] = [];
    let first: 'next' | 'nth' | undefined;
    let rest = m[2] as string;
    let doubt = 0; // « 8th row and every foll 6th row 7 times » : 7 en tout, ou 7 de plus
    const onRight = (n: number): number => ((n % 2 === 1) === right ? n : n + 1);
    while (rest !== '') {
      const last = at[at.length - 1] ?? 0;
      const one = a.one.exec(rest);
      const every = one ? null : a.every.exec(rest);
      if (one) {
        if (at.length > 0 && one[3] !== undefined && Number(one[3]) <= last) return undefined;
        first = one[1] === undefined ? 'nth' : 'next';
        at.push(one[3] !== undefined ? Number(one[3]) : one[2] === undefined ? last + 1 : onRight(last + 1));
      } else if (every) {
        const gap = every[1] === undefined ? 2 : Number(every[1]);
        const to = every[7] ?? (every[4] === undefined && every[5] === undefined ? said?.[1] : undefined);
        let times = every[5] === undefined ? every[4] === undefined ? undefined : readNumber(every[4].toLowerCase()) : /^twice$/i.test(every[5]) ? 2 : 1;
        if (to !== undefined) times = Math.abs(Number(to) - live) / 2 - at.length;
        else if (every[4] !== undefined && times === undefined) return undefined;
        else if (first === 'next' && every[6] === undefined && times !== undefined) {
          times--;
          doubt = 1;
        } else if (first === 'nth' && every[6] === undefined) doubt = -1;
        const start = at.length === 0 && every[3] !== undefined ? onRight(1) : last + gap;
        if (times === undefined && total !== undefined) times = Math.max(0, Math.floor((total - start) / gap) + 1);
        if (times === undefined || !Number.isInteger(times) || times < 0 || gap < 1) return undefined;
        // le compte annonce tranche
        if (left !== undefined && doubt !== 0 && Math.abs(left - live) / 2 === at.length + times + doubt) times += doubt;
        for (let k = 0; k < times; k++) at.push(start + k * gap);
        first = undefined;
      } else return undefined;
      rest = rest.slice((one ?? every)?.[0].length ?? 0).replace(a.next, '').trim();
    }
    return at.length > 0 ? { way, at, ...(left === undefined ? {} : { left }) } : undefined;
  }

  // ----- Motif -----

  /** Motif d'une autre piece : « pat rows 1-20 same as back ». Rend ses rangs ; `undefined` si la phrase n'en parle pas. */
  private patternOf(s: string): { unit: number; until: string | undefined } | 'lost' | undefined {
    const m = this.a.patternOf.exec(s);
    const from = m && this.draftNamed(m[5] as string);
    if (!m || !from || from === this.current()) return undefined;
    const [first, last] = [m[1] ?? m[3], m[2] ?? m[4]].map((x) => (x === undefined ? undefined : Number(x)));
    const unit = this.followPattern(from, first !== undefined && last !== undefined ? [first, last] : undefined);
    if (unit === undefined) return 'lost';
    this.announced = { draft: this.current(), at: this.done() };
    return { unit, until: m[6] };
  }

  /** Lit ce qui se tricote pendant ce temps ; faux si une partie n'est pas comprise. */
  private baseRows(base: string, alone: boolean): boolean {
    const mark = this.diagnostics.length;
    for (const part of base.split(this.a.then)) {
      const s = part.trim().replace(/[.,;:]+$/, '');
      if (s === '' || this.a.inPat.test(s)) continue;
      const p = this.patternOf(s);
      if (p === 'lost') return false;
      if (p) {
        const n = p.until !== undefined ? this.moreRows(p.until) : alone && /\d/.test(s) ? p.unit : 0;
        const rows = n === undefined ? undefined : this.straight(n);
        if (!rows) return false;
        this.add(rows);
        continue;
      }
      if (this.plainPattern(s)) continue;
      this.sentence(`${s.charAt(0).toUpperCase()}${s.slice(1)}.`);
      if (this.diagnostics.slice(mark).some((x) => x.severity === 'error')) return false;
    }
    return true;
  }

  /** « Work in stockinette st », sans longueur : ces rangs-la jusqu'a nouvel ordre. */
  private plainPattern(s: string): boolean {
    const { p } = this;
    if (/\d/.test(s) || p.rib.test(s) || p.until.test(s)) return false;
    const garter = p.garter.test(s);
    if (!garter && !p.stockinette.test(s)) return false;
    const round = this.current().piece.construction === 'round';
    const right = round || this.nextSide() === 'RS';
    this.followRows([right || garter, garter ? !round : round || !right].map((k) => [{ st: k ? 'k' : 'p', until: 0 }]));
    this.announced = { draft: this.current(), at: this.done() };
    return true;
  }

  // ----- Lecture -----

  /** Bords faconnes pendant que le motif continue ; faux si la phrase n'en parle pas. */
  protected along(s: string): boolean {
    const { a } = this;
    const text = s.replace(/\s+/g, ' ').trim();
    const same = a.same.exec(text);
    let [base, shape] = same ? [text.slice(0, same.index), text.slice(same.index + same[0].length)] : ['', text];
    if (!same) {
      const cut = a.comma.exec(text);
      if (cut && cut.index > 0) [base, shape] = [text.slice(0, cut.index), text.slice(cut.index + cut[0].length)];
      const { p } = this;
      const known = a.inPat.test(base) || a.patternOf.test(base) || p.stockinette.test(base) || p.garter.test(base) || SHAPE[this.lang].even.test(base);
      if (cut && cut.index > 0 && !known) return false;
      if (!a.shape.test(shape)) return this.onlyPattern(text);
    } else if (!a.shape.test(shape)) return false;
    const d = this.current();
    if (d.piece.construction !== 'flat' || (d.castOn ? this.layoutNow() !== undefined : true)) return false;
    const live = this.live();
    if (live === undefined) return false;
    // sans motif qui se repete, les tournures simples restent lues par `prose_shape.ts`
    if (!same && base === '') {
      const rows = a.shape.exec(shape)?.[2] ?? '';
      if (this.endsRow(shape) || (a.one.exec(rows)?.[3] === undefined && !this.repeating())) return false;
    }
    let from = this.unfoldedRows(d);
    if (base !== '') {
      if (!this.baseRows(base, false) || this.current() !== d) return this.lost(s);
    } else if (same && !(this.announced?.draft === d && this.announced.at === this.done())) {
      const before = [...this.begun].reverse().find((x) => x.draft === d && x.at < from);
      if (!before) return this.lost(s);
      from = before.at;
    }
    const made = this.unfoldedRows(d) - from;
    const fixed = base === '' ? made > 0 : LENGTH.test(base);
    const right = (this.nextSide() === 'RS') === (made % 2 === 0);
    const x = this.shapeOf(shape, live, right, fixed ? made : undefined);
    if (!x) return this.lost(s);
    return this.change(d, from, x, fixed) || this.lost(s);
  }

  /** « Work 5 K rows, then pat rows 1-12 same as back. », sans rien faconner. */
  private onlyPattern(s: string): boolean {
    const parts = s.replace(/[.\s]+$/, '').split(this.a.then);
    if (!this.current().castOn || !parts.some((x) => this.a.patternOf.test(x) && this.draftNamed(this.a.patternOf.exec(x)?.[5] as string))) return false;
    return this.baseRows(s.replace(/[.\s]+$/, ''), true) || this.lost(s);
  }

  /** Change les rangs demandes ; ceux qui manquent sont tricotes d'abord, si la hauteur n'est pas donnee. */
  private change(d: Draft, from: number, x: Shape, fixed: boolean): boolean {
    const top = Math.max(...x.at);
    const made = this.unfoldedRows(d) - from;
    if (top > made && !fixed) {
      const more = this.straight(top - made);
      if (!more) return false;
      this.add(more);
    }
    const rows = unfoldRows(d.spans.map((b) => b.block));
    const fits = x.at.filter((n) => from + n <= rows.length);
    const changed = new Map<number, Row>();
    for (const n of fits) {
      const r = shapedRow(rows[from + n - 1] as Row, x.way);
      if (!r) return false;
      changed.set(from + n - 1, r);
    }
    if (fits.length < x.at.length) {
      this.report('error', 'meanwhile', `${x.at.length} rangs modifiés demandés, le dernier au rang ${top} : ${fits.length} seulement tiennent dans ${made} rangs`);
    }
    this.replaceRows(d, changed);
    const shown = fits.length > 4 ? `${fits.slice(0, 3).join(', ')}… ${fits[fits.length - 1] as number}` : fits.join(', ');
    this.report('warning', 'shaping', `${fits.length} fois 1 maille ${x.way === 'inc' ? 'de plus' : 'de moins'} de chaque côté, à une maille du bord : rang${
      fits.length > 1 ? 's' : ''} ${shown}, comptés depuis ${from === 0 ? 'le montage' : `le rang ${from + 1}`}`);
    const now = this.live();
    if (x.left !== undefined && now !== undefined && now !== x.left) {
      this.report('error', 'count-check', `le patron annonce ${x.left} mailles, la lecture en donne ${now}`);
    }
    return true;
  }
}
