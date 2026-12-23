// Emmanchures et epaules d'une piece a plat d'un seul tenant : « BO 4 sts at beg of next 2 rows », « Dec 1 st each end of…
// row », et les hauteurs qui s'y rapportent (« until armholes measure 19 cm », « same as back to shoulder »).

import type { Half, Step } from './halves.ts';
import { readNumber } from './lexicon.ts';
import { ENDS } from './prose_ends_lexicon.ts';
import { ProseHalves } from './prose_halves.ts';
import { LENGTH } from './prose_lexicon.ts';
import type { Split } from './prose_halves.ts';
import { SHAPE } from './prose_shape_lexicon.ts';
import type { Draft } from './read.ts';

export abstract class ProseEnds extends ProseHalves {
  /** Rangs d'une piece avant ses emmanchures, avant ses epaules. */
  protected readonly armholes = new Map<Draft, number>();
  protected readonly shoulders = new Map<Draft, number>();

  private get words(): (typeof ENDS)['en'] | (typeof ENDS)['fr'] {
    return ENDS[this.lang];
  }

  /** Retire « Keeping continuity of pat, » : les motifs continuent toujours. */
  protected inPattern(s: string): string {
    return s.replace(this.words.keeping, '');
  }

  // ----- Hauteurs -----

  /** Piece entiere dont vient un cote. */
  private bodyOf(d: Draft): Draft {
    return this.wholeOf.get(d) ?? d;
  }

  protected override heightFrom(d: Draft, s: string): number {
    return this.words.fromArmhole.test(s) ? this.armholes.get(this.bodyOf(d)) ?? 0 : super.heightFrom(d, s);
  }

  protected override copied(from: Draft, to: Draft): void {
    super.copied(from, to);
    const at = this.armholes.get(from);
    if (at !== undefined && at < this.rowsIn(to).length) this.armholes.set(to, at);
  }

  /** Rangs d'une piece jusqu'a ses epaules. */
  private toShoulder(name: string): number | undefined {
    const d = this.draftNamed(name);
    const known = d && this.shoulders.get(d);
    if (known !== undefined) return known;
    const line = this.necklines.find((x) => x.parent === d);
    if (line && line.right.edge + line.left.edge > 0) return line.row - 1; // epaule rabattue des le rang de separation
    const at = line ? [line.right, line.left].map((x) => x.half.shoulder).filter((x) => x !== undefined) : [];
    return line && at.length > 0 ? line.row + Math.min(...at) - (line.middle ? 0 : 1) : undefined;
  }

  /** « Work even until front measures same as back to shoulder… » */
  private sameHeight(s: string): boolean {
    const m = this.words.sameHeight.exec(s);
    if (!m || LENGTH.test(s)) return false; // une longueur donnee prime
    this.settle();
    const x = this.split;
    const d = x ? (x.sides[0] as Split['sides'][number]).draft : this.current();
    const target = this.toShoulder(m[1] as string);
    if (target === undefined || d.piece.construction !== 'flat') return this.lost(s);
    let n = target - this.doneOf(d);
    if (n < 0) return this.lost(s);
    const side = SHAPE[this.lang].endSide.exec(s)?.[1];
    const next = this.nextSide();
    if (side !== undefined && (n % 2 === 1 ? next : next === 'RS' ? 'WS' : 'RS') !== this.sideOf(side)) n++;
    const rows = x ? undefined : this.straight(n);
    if (x ? !this.knitBoth(x, n) : !rows) return this.lost(s);
    if (rows) this.add(rows);
    this.report('warning', 'measure-rows', `hauteur de « ${m[1] as string} » jusqu'à l'épaule, ${target} rangs : ${n} de plus`);
    return true;
  }

  /** « Work same as for Back to armholes. », « Tricoter comme pour le dos jusqu'à l'emmanchure. » */
  private likeToArmhole(s: string): boolean {
    const m = this.words.toArmhole.exec(s);
    const from = m && !LENGTH.test(s) ? this.draftNamed(m[1] as string) : undefined;
    const rows = from && this.armholes.get(from);
    if (!from || rows === undefined || this.heading === undefined) return false;
    this.startLike(from, rows);
    return true;
  }

  // ----- Bords -----

  /** « Dec 1 st each end of next row » : lu ici. */
  protected endsRow(s: string): boolean {
    const { left, dec } = this.words;
    return dec.test(s.replace(left, '').replace(/[.\s]+$/, ''));
  }

  /** Rabats au debut des rangs suivants, ou diminutions aux deux bouts ; faux si la phrase n'est pas de celles-la. */
  private ends(s: string): boolean {
    const { words: e } = this;
    const cut = e.thenDec.exec(s);
    if (cut && e.verb.test(s) && this.endsRow(s.slice(cut.index + cut[0].length))) {
      const at = this.diagnostics.length;
      if (!this.ends(s.slice(0, cut.index))) return false;
      return this.diagnostics.slice(at).some((x) => x.severity === 'error') || this.ends(s.slice(cut.index + cut[0].length));
    }
    const said = e.left.exec(s);
    const text = (said ? s.slice(0, said.index) : s).replace(/[.\s]+$/, '');
    const offs = e.verb.test(text) && text.replace(e.offs, ' ').replace(e.between, '') === '' ? [...text.matchAll(e.offs)] : [];
    const dec = e.dec.exec(text);
    const d = this.current();
    if ((offs.length === 0 && !dec) || d.piece.construction !== 'flat' || (d.spans.length === 0 && !d.piece.start)) return false;
    const live = this.live();
    const layout = this.layoutNow();
    if (live === undefined) return this.lost(s);
    const half: Half = { from: 0, to: live, neckLast: true, neck: [], outer: [], last: { neck: -99, outer: -99 }, off: { neck: 0, outer: 0 } };
    const x: Split = { field: this.fields(live, this.nextSide())(), sides: [{ half, draft: d }], rows: 0, turn: 0, line: this.line, phrase: undefined, all: false, log: [] };
    const before = this.rowsIn(d).length;
    let rows = 0;
    let first = this.nextSide() === 'RS';
    for (const m of offs) {
      for (let k = 0; k < Number(m[2] ?? 1); k++, rows++, first = !first) half[first ? 'outer' : 'neck'].push({ way: 'bo', n: Number(m[1]), gap: 1 });
    }
    if (dec) {
      const every = dec[3] !== undefined;
      const times = every ? readNumber((dec[3] as string).toLowerCase()) : Number(dec[1] ?? 1);
      if (times === undefined || !(times > 0)) return this.lost(s);
      const right = dec[2] !== undefined;
      const step: Step = { way: 'dec', n: 1, gap: right ? 2 : 1, ...(right ? {} : { any: true }) };
      for (let k = 0; k < times; k++) for (const edge of ['neck', 'outer'] as const) half[edge].push(step);
      rows = right ? 2 * times - (this.nextSide() === 'RS' ? 1 : 0) : times;
    }
    if (!this.knitBoth(x, rows)) {
      this.report('error', 'halves', `bords impossibles : ${live} mailles, « ${text} »`);
      return true;
    }
    if (layout) this.narrowed(d, layout, live, rows, half.from, half.to);
    this.heading = undefined;
    const { section = '' } = this;
    if (offs.length > 0) {
      const marks = e.shoulder.test(section) || (this.armholes.has(d) && !e.armhole.test(section)) ? this.shoulders : this.armholes;
      if (!marks.has(d)) marks.set(d, before);
    }
    const now = half.to - half.from;
    if (said && Number(said[1]) !== now) this.report('error', 'count-check', `le patron annonce ${said[1] as string} mailles, la lecture en donne ${now}`);
    return true;
  }

  protected override shapeStep(s: string): boolean {
    return this.sameHeight(s) || this.likeToArmhole(s) || (!this.split && this.ends(s)) || super.shapeStep(s);
  }
}
