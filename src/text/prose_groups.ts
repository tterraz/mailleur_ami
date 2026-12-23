// Rangs annonces ensemble : « Rows 1, 3 and 5: Knit. Rows 2, 4 and 6: Purl. ». Chacun attend que tous ceux d'avant soient
// decrits. « Rows 7-10: rep rows 1-4 » : chaque rang reprend le sien.

import { ProseBorder } from './prose_border.ts';
import { YARNS } from './prose_yarns_lexicon.ts';

export abstract class ProseGroups extends ProseBorder {
  /** Rangs lus qui attendent leur tour. */
  private readonly queued = new Map<number, { text: string; line: number; original: string | undefined }>();
  private dueRow = 1;
  private dequeuing = false;

  protected abstract row(raw: string): void;
  /** Vrai si ce rang, que le patron ne redonne pas, est connu (« 2nd and alt rows: Purl. »). */
  protected abstract between(n: number): boolean;

  private rowNumbers(s: string): number[] | undefined {
    const { range } = YARNS[this.lang];
    const out: number[] = [];
    let open = false;
    for (const [part] of s.matchAll(/\d+|to|à|-|–/gi)) {
      if (range.test(part)) {
        open = true;
        continue;
      }
      const n = Number(part);
      const last = out[out.length - 1];
      if (last !== undefined && (n <= last || n - last > 400)) return undefined;
      if (open && last !== undefined) for (let k = last + 1; k < n; k++) out.push(k);
      out.push(n);
      open = false;
    }
    return out.length > 0 ? out : undefined;
  }

  /** Rangs annonces ensemble ; faux pour un rang seul ou une suite « Rows 5-8 », lus comme d'habitude. */
  protected grouped(raw: string): boolean {
    if (this.dequeuing) return false;
    const y = YARNS[this.lang];
    const byWord = y.rows.exec(raw);
    const byRank = byWord ? null : y.ordinals.exec(raw);
    const m = byWord ?? byRank;
    const word = ((byWord ? m?.[1] : m?.[2]) ?? '').replace(/s$/i, '');
    const list = m && this.rowNumbers((byWord ? m[2] : m[1]) as string);
    if (!m || !list) {
      const one = y.one.exec(raw);
      if (this.queued.size === 0) return false;
      if (!one) {
        this.sweep();
        return false;
      }
      this.enqueue([{ n: Number(one[1] ?? one[2]), text: raw }]);
      return true;
    }
    const first = list[0] as number;
    const body = (m[4] as string).trim();
    const yarn = this.yarnHead(body);
    const again = y.again.exec(yarn?.rest ?? body);
    const from = again ? this.rowNumbers(again[1] as string) : undefined;
    const close = list.length === (list[list.length - 1] as number) - first + 1;
    if (close && !from && this.queued.size === 0) return false;
    if (from && list.length % from.length !== 0) {
      this.report('error', 'unparsed-row', `rang à traduire : « ${this.original ?? raw} »`);
      return true;
    }
    const head = yarn && from ? `${body.slice(0, body.length - yarn.rest.length)}` : '';
    this.enqueue(list.map((n, i) => ({ n,
      text: `${word} ${n}${(m[3] as string).trimEnd()}: ${from ? `${head}${y.same(word.toLowerCase(), from[i % from.length] as number)}` : body}` })));
    return true;
  }

  private enqueue(rows: { n: number; text: string }[]): void {
    const first = rows[0]?.n ?? 1;
    if (this.queued.size > 0 && rows.some((r) => this.queued.has(r.n) || r.n < this.dueRow)) this.sweep();
    if (this.queued.size === 0) {
      const next = this.current().written + 1;
      this.dueRow = first === 1 || first <= next || !this.current().castOn ? first : next;
    }
    for (const { n, text } of rows) this.queued.set(n, { text, line: this.line, original: this.original });
    this.dequeue();
  }

  /** Ecrit les rangs dont tous les precedents sont connus. */
  private dequeue(): void {
    const { line, original } = this;
    this.dequeuing = true;
    while (this.queued.size > 0) {
      const r = this.queued.get(this.dueRow);
      if (!r && !this.between(this.dueRow)) break;
      if (r) {
        this.queued.delete(this.dueRow);
        [this.line, this.original] = [r.line, r.original];
        this.row(r.text);
      }
      this.dueRow++;
    }
    this.dequeuing = false;
    [this.line, this.original] = [line, original];
  }

  /** Autre chose que des rangs commence : ceux qui attendent encore sont ecrits, et ceux qui manquent signales. */
  protected sweep(): void {
    while (this.queued.size > 0) {
      const next = Math.min(...this.queued.keys());
      const missing = next - 1 > this.dueRow ? `rangs ${this.dueRow} à ${next - 1} jamais décrits` : `rang ${this.dueRow} jamais décrit`;
      const { line, original } = this;
      const held = this.queued.get(next);
      if (held) [this.line, this.original] = [held.line, held.original];
      this.report('error', 'row-number', `${missing}, avant le rang ${next}`);
      [this.line, this.original] = [line, original];
      this.dueRow = next;
      this.dequeue();
    }
  }
}
