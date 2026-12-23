// Pouce d'une moufle : mailles mises en attente dans un tour de la main, et celles relevees sur les mailles montees a leur
// place ; ses rayures suivent celles de la main.

import { isItemRepeat } from '../model/pattern.ts';
import type { Row, Source } from '../model/pattern.ts';
import { sentences } from './prose_line.ts';
import { ProsePattern } from './prose_pattern.ts';
import type { Draft } from './read.ts';

/** Mailles en attente d'une piece, reprises par celle en cours ; `row` : leur tour, compte depuis 1. */
interface Held {
  from: Draft;
  to: Draft;
  row: number;
}

const count = (r: Row, st: string): number => r.row.reduce((s, i) => s + (!isItemRepeat(i) && i.st === st ? i.n ?? 1 : 0), 0);

export abstract class ProseThumb extends ProsePattern {
  private held: Held | undefined;

  protected override opened(s: string): boolean {
    return this.thumb(s) || super.opened(s);
  }

  protected override shapeStep(s: string): boolean {
    return this.matching(s) || this.onNeedles(s) || super.shapeStep(s);
  }

  /** « K6 from holder. Pick up and knit 2 sts… » */
  private thumb(s: string): boolean {
    const head = this.yarnHead(s);
    const m = this.pw.thumb.exec(head?.rest ?? s);
    if (!m) return false;
    const [n, more] = [Number(m[1]), Number(m[2])];
    const from = [...this.drafts].reverse().find((d) => this.rowsIn(d).some((r) => count(r, 'hold') === n));
    if (!from) return this.lost(s);
    const rows = this.rowsIn(from);
    const at = rows.map((r) => count(r, 'hold') === n).lastIndexOf(true);
    const of = from.piece.name;
    // les mailles relevees le sont au pied de celles montees sur l'ecart
    const base: Source = count(rows[at] as Row, 'co') === more ? { take: 'bottom-edge', of, n: more, row: at + 1 } : { take: 'pick-up', n: more };
    const start = (): void => {
      this.from([{ take: 'held', of, n, row: at + 1 }, base], true, 0);
    };
    if (head) this.inYarn(head.yarn, start);
    else start();
    this.held = { from, to: this.current(), row: at + 1 };
    this.report('warning', 'held', `« ${this.current().piece.name} » part de ${n} mailles en attente de « ${of} » et de ${more} relevées à leur base`);
    for (const x of sentences(m[3] as string)) this.sentence(x);
    return true;
  }

  /** « Divide these 8 sts onto 3 needles. » */
  private onNeedles(s: string): boolean {
    const m = this.pw.divided.exec(s);
    if (!m || this.held?.to !== this.current()) return false;
    const live = this.live();
    if (m[1] !== undefined && live !== undefined && live !== Number(m[1])) this.report('error', 'count-check', `le patron annonce ${m[1]} mailles, la lecture en donne ${live}`);
    return true;
  }

  /** « Knit 5 rnds, changing to C to match hand. » : chaque tour a le fil de celui de la main a la meme hauteur. */
  private matching(s: string): boolean {
    const m = this.pw.matching.exec(s);
    const { held } = this;
    if (!m) return false;
    if (!held || held.to !== this.current()) return this.lost(s);
    const n = Number(m[1]);
    const before = this.rowsIn(held.to).length;
    const yarns = Array.from({ length: n }, (_, i) => this.yarnAt(held.from, held.row + before + i));
    const change = yarns.indexOf(m[2]);
    const own = change < 0 ? n : change;
    const knit = (k: number): void => this.add(Array.from({ length: k }, (): Row => ({ row: [{ st: 'k', until: 0 }] })));
    if (own > 0) knit(own);
    if (own < n) this.inYarn(m[2] as string, () => knit(n - own));
    this.report('warning', 'yarn-change', own < n ? `fil ${m[2] as string} pris après ${own} tour${own > 1 ? 's' : ''}, comme dans « ${held.from.piece.name} »`
      : `« ${held.from.piece.name} » ne prend pas le fil ${m[2] as string} à cette hauteur : le fil ne change pas`);
    return true;
  }
}
