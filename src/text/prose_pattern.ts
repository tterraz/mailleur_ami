// Motif donne par ses premiers rangs (« These 8 rows form… »), puis continue sous son nom : jusqu'a une longueur, sur
// quelques rangs, ou dans une part de chaque rang, entre des mailles unies qui augmentent ou diminuent. Un tour qui ne
// tombe pas juste a cause d'un point de trop est tricote sans lui.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { cropped, flat, withoutMarkers } from './halves.ts';
import { withoutOne } from './mend.ts';
import { advanced, fit, layoutRow, layoutWidth, madeBy, used } from './panel.ts';
import type { Layout, Part } from './panel.ts';
import { rowLine } from './prose_line.ts';
import { LENGTH } from './prose_lexicon.ts';
import { PATTERN } from './prose_pattern_lexicon.ts';
import type { PatternWords } from './prose_pattern_lexicon.ts';
import { ProseShoulders } from './prose_shoulders.ts';
import { merged } from './row_tools.ts';

/** Morceau d'un rang : une part du motif en cours, un rang d'un panneau, ou des points ; `n` : ses mailles, si elles sont dites. */
type Piece = { motif: Layout | 'on'; n?: number } | { items: Item[]; n?: number };

/** Mailles unies que laissent des points, telles que les montre l'endroit. */
function bands(items: readonly Item[], right: boolean): Part[] {
  const out: { face: 'k' | 'p'; n: number }[] = [];
  for (const i of flat(items) as { st: string }[]) {
    const n = stitch(i.st)?.outputs.length ?? 0;
    const face = i.st.startsWith('p') === right ? 'p' : 'k';
    const last = out[out.length - 1];
    if (n === 0) continue;
    if (last?.face === face) last.n += n;
    else out.push({ face, n });
  }
  return out;
}

export abstract class ProsePattern extends ProseShoulders {
  protected get pw(): PatternWords {
    return PATTERN[this.lang];
  }

  protected override shapeStep(s: string): boolean {
    return this.forms(s) || this.goOnFlat(s) || this.fewMore(s) || super.shapeStep(s);
  }

  protected override seam(s: string): boolean {
    return this.tube(s) || super.seam(s);
  }

  // ----- Motif -----

  /** « These 8 rows form Shaker Cable Pat. » : les rangs qui viennent d'etre tricotes. */
  private forms(s: string): boolean {
    const m = this.pw.forms.exec(s);
    const d = this.current();
    const rows = m ? this.rowsIn(d).slice(-Number(m[1])) : [];
    const live = m && rows.length === Number(m[1]) && rows.length > 0 ? this.live() : undefined;
    if (!m || live === undefined) return false;
    const whole: Item[][] = [];
    for (const r of rows) {
      const items = fit(withoutMarkers(r.row), live);
      if (!items || madeBy(items) !== live) return false; // un motif qui change de mailles ne se continue pas ainsi
      whole.push(items);
    }
    this.remember(d, [[{ name: m[2] as string, rows: whole, at: 0 }]]);
    return true;
  }

  /** « Cont in pat until work from beg measures 9", ending on a WS row », « …on an 8th row of pat ». */
  private goOnFlat(s: string): boolean {
    const { pw } = this;
    const layout = pw.goOn.test(s) && LENGTH.test(s) ? this.layoutNow() : undefined;
    const last = Number(pw.ending.exec(s)?.[1]);
    if (!layout || (this.current().piece.construction === 'round' && !last)) return false;
    let n = this.moreRows(s);
    if (n === undefined) return this.lost(s);
    const motif = layout.flat().find((p) => 'rows' in p);
    if (last && motif) {
      const { length } = motif.rows;
      const over = (((motif.at + n - last) % length) + length) % length;
      const up = over === 0 ? 0 : length - over;
      const down = pw.about.test(s) && over < up && n >= over;
      if (over > 0) this.report('warning', 'measure-rows', `${down ? over : up} rang${(down ? over : up) > 1 ? 's' : ''} de ${down ? 'moins' : 'plus'}, pour finir sur le ${last}e rang du motif`);
      n += down ? -over : up;
    }
    this.add(this.straight(n) ?? []);
    return true;
  }

  /** « Keeping cont of pat, work 6 rnds more. » */
  private fewMore(s: string): boolean {
    const m = this.pw.further.exec(s);
    const rows = m && this.layoutNow() ? this.straight(Number(m[1] ?? m[2])) : undefined;
    if (!rows) return false;
    this.add(rows);
    return true;
  }

  // ----- Rang en partie dans le motif -----

  /** « Next rnd: Pat across 8 sts. Kfb. K to end. » */
  protected patternRow(raw: string): boolean {
    const { pw } = this;
    const { text } = rowLine(raw, this.lang);
    const next = this.re.next.exec(text);
    const numbered = next ? null : this.re.row.exec(text);
    const m = next ?? numbered;
    if (!m || (numbered && !/^\d+$/.test(m[3] as string))) return false;
    const steps = text.slice(text.indexOf(':') + 1).trim().replace(/\.$/, '');
    const now = this.layoutNow();
    const live = this.live();
    if (live === undefined) return false;
    const add = (items: Item[], count?: number): void => this.addRows(m[numbered ? 2 : 1] as string, undefined, numbered ? [m[3] as string] : [], 1,
      this.sideOf(m[numbered ? 5 : 2]), undefined, { items, turn: false, ...(count === undefined ? {} : { count }) });
    if (now && pw.even.test(steps)) {
      const [row] = this.straight(1) ?? [];
      if (!row) return false;
      add(row.row);
      return true;
    }
    const list = steps.split(pw.split).filter((x) => x !== '');
    const said = /^\(?=?\s*(\d+)\s*(?:sts?|stitches|m|mailles)\.?\)?$/i.exec(list[list.length - 1] ?? '');
    if (said) list.pop();
    if (!list.some((x) => pw.part.test(x) || pw.cite.test(x))) return false;
    const pieces = list.map((x) => this.pieceOf(x, now));
    const placed = pieces.every((x) => x !== undefined) ? this.composed(pieces, now, live) : undefined;
    if (!placed) return this.lost(raw);
    add(placed.items, said ? Number(said[1]) : undefined);
    this.remember(this.current(), advanced(placed.layout));
    return true;
  }

  private pieceOf(x: string, now: Layout | undefined): Piece | undefined {
    const { pw } = this;
    const part = pw.part.exec(x);
    if (part) return now && { motif: 'on', ...(part[1] === undefined ? {} : { n: Number(part[1]) }) };
    const cite = pw.cite.exec(x);
    if (cite) {
      const n = Number(cite[4]);
      const panel = this.panelNamed(cite[3] as string);
      const rows = panel && this.fittedRows(panel, n);
      const at = Number(cite[1] ?? cite[2]) - 1;
      return rows?.[at] && { motif: [[{ name: panel?.name ?? '', rows, at }]], n };
    }
    const from = this.diagnostics.length;
    let { items } = this.body(x);
    if (this.diagnostics.splice(from).some((d) => d.severity === 'error') || items.length === 0) return undefined;
    // un point seul (« Kfb ») n'est pas ici un rang entier
    const [one] = items;
    if (one && !isItemRepeat(one) && one.until === 0 && !pw.toEnd.test(x)) items = [{ st: one.st }];
    const n = used(items);
    return { items, ...(n === undefined ? {} : { n }) };
  }

  /** Le rang et les bandes qu'il laisse : chaque morceau prend ses mailles, le seul sans nombre prend le reste. */
  private composed(pieces: Piece[], now: Layout | undefined, live: number): { items: Item[]; layout: Layout } | undefined {
    const known = pieces.reduce((s, p) => s + (p.n ?? 0), 0);
    const open = pieces.filter((p) => p.n === undefined).length;
    if (open > 1 || known > live || (open === 0 && known !== live) || (now && layoutWidth(now) !== live)) return undefined;
    const round = this.current().piece.construction === 'round';
    const side = round ? 'RS' as const : this.nextSide();
    const items: Item[] = [];
    const parts: Part[][] = [];
    let at = 0;
    for (const p of pieces) {
      const n = p.n ?? live - known;
      if ('items' in p) {
        const row = fit(p.items, n);
        if (!row) return undefined;
        items.push(...row);
        parts.push(bands(row, side === 'RS'));
      } else {
        const [a, b] = side === 'RS' ? [at, at + n] : [live - at - n, live - at];
        const own = p.motif === 'on' ? now && cropped(now, live, side, round, a, b) : p.motif;
        if (!own) return undefined;
        items.push(...layoutRow(own, side));
        parts.push(own.flat());
      }
      at += n;
    }
    return { items: merged(items), layout: [(side === 'RS' ? parts : parts.map((x) => [...x].reverse()).reverse()).flat()] };
  }

  // ----- Point de trop -----

  /** Tour d'une repetition qui ne tombe pas juste, mais le ferait sans l'un de ses points, avec les mailles annoncees. */
  protected oneTooMany(raw: string): boolean {
    const { text } = rowLine(raw, this.lang);
    const m = this.re.row.exec(text);
    if (!m || !this.pw.across.test(text) || !/^\d+$/.test(m[3] as string)) return false;
    const from = this.diagnostics.length;
    const { items, count } = this.body(text.slice(text.indexOf(':') + 1).trim());
    const [rep] = items;
    if (this.diagnostics.splice(from).some((d) => d.severity === 'error') || count === undefined || items.length !== 1 || !rep || !isItemRepeat(rep) || rep.until !== 0) return false;
    const live = this.live();
    const mend = live === undefined ? undefined : withoutOne(rep.rep, live, count);
    if (!mend) return false;
    const row: Row['row'] = [{ rep: mend.items, until: 0 }];
    this.addRows(m[2] as string, undefined, [m[3] as string], 1, this.sideOf(m[5]), undefined, { items: row, turn: false, count });
    this.report('warning', 'mended', `le rang ${m[3] as string} ne tombe pas juste sur ${live} mailles : tricoté sans « ${mend.left} », il donne les ${count} mailles annoncées`);
    return true;
  }

  // ----- Piece cousue en anneau -----

  /** « Sew cast on and cast off edges tog. » */
  private tube(s: string): boolean {
    const d = this.current();
    const { castOn, name, construction } = d.piece;
    if (!this.pw.tube.test(s) || !castOn || construction !== 'flat') return false;
    const last = this.rowsIn(d).pop()?.row[0];
    if (!last || isItemRepeat(last) || last.st !== 'bo' || last.until !== 0) return false;
    const n = this.knit(d).rows.at(-2)?.count;
    if (n !== castOn.n) return false;
    this.sew(`« ${name} » en anneau, montage contre dernier rang`, [{ join: 'sew', a: { take: 'top-edge', of: name, n }, b: { take: 'bottom-edge', of: name, n } }]);
    return true;
  }
}
