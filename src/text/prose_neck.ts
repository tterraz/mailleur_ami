// Bordure ou col releve a l'encolure d'un haut tricote de haut en bas, et relie a ses bords : gilet commence par le dos, aux mailles
// montees ensuite pour les devants ; pull en rond, dont l'encolure est tout le montage.

import { isItemRepeat } from '../model/pattern.ts';
import type { Row, Source } from '../model/pattern.ts';
import type { Diagnostic } from '../model/diagnostics.ts';
import { ProseFront } from './prose_front.ts';
import type { Draft } from './read.ts';

/** Le long du montage, une maille pour chacune ou presque. */
const ALONG_CAST: Record<'en' | 'fr', RegExp> = {
  en: /\balong\s+the\s+cast[\s-]on\s+edge\b/i,
  fr: /\ble\s+long\s+(?:du\s+montage|du\s+bord\s+de\s+montage|des\s+mailles\s+mont[ée]es)(?!\p{L})/iu,
};
/** Mailles relevees par maille montee, ou par rang d'un bord. */
const RATE = [0.5, 1.1] as const;
const fits = (n: number, of: number): boolean => n >= RATE[0] * of && n <= RATE[1] * of;

interface Neck {
  draft: Draft;
  /** Mailles relevees, bord par bord ; une seule valeur le long d'un montage. */
  parts: number[];
  line: number;
  phrase: string | undefined;
  /** Remarque « piece a part », retiree si la bordure est reliee. */
  apart: Diagnostic | undefined;
}

/** Mailles montees au bout d'un rang. */
function addedAt(r: Row | undefined): number {
  const last = r?.row.at(-1);
  return last && !isItemRepeat(last) && last.st === 'co' ? last.n ?? 1 : 0;
}

export abstract class ProseNeck extends ProseFront {
  private readonly necks: Neck[] = [];

  /** Des mailles viennent d'etre relevees sans que leur bord soit connu. */
  protected neckPicked(s: string): void {
    const { w, p } = this;
    const d = this.current();
    const neck = [s, this.heading, this.section, d.piece.name].some((x) => w.neck.test(x ?? ''));
    if (!neck || !p.pickUp.test(s) || w.wrongSide.test(s) || !d.piece.castOn) return;
    const along = ALONG_CAST[this.lang].test(s);
    const parts = along ? [d.piece.castOn.n] : [...s.matchAll(new RegExp(p.pickUp.source, 'gi'))].map((m) => Number(m[1]));
    if (along && this.drafts[0]?.piece.construction === 'round') {
      d.piece.construction = 'round';
      this.backward.delete(d);
    }
    this.necks.push({ draft: d, parts, line: this.line, phrase: this.original, apart: this.diagnostics.at(-1) });
  }

  /** Pull en rond de haut en bas : le tour commence au meme endroit que le montage. */
  private aroundCastOn(n: number): Source[] | undefined {
    const top = this.drafts[0]?.piece;
    if (top?.construction !== 'round' || !top.castOn || !fits(n, top.castOn.n)) return undefined;
    return [{ take: 'bottom-edge', of: top.name, n }];
  }

  /**
   * Gilet de haut en bas : mailles montees au bout de deux rangs qui se suivent pour les devants. Du devant droit au gauche : ces mailles, le
   * bord des premiers rangs, le montage (le dos entre les epaules, sans les quelques mailles des devants), l'autre bord, l'autre devant.
   */
  private aroundFronts(parts: readonly number[]): Source[] | undefined {
    const top = this.drafts[0];
    if (!top?.piece.castOn || top.piece.construction !== 'flat' || parts.length < 5) return undefined;
    const rows = this.rowsIn(top);
    const at = rows.findIndex((r, i) => addedAt(r) > 0 && addedAt(rows[i + 1]) > 0);
    const side = this.knit(top).rows[at]?.side;
    if (at < 1 || side === undefined) return undefined;
    // montees au bout d'un rang endroit : a gauche de l'ouvrage, tete en bas ; c'est le devant droit de qui le porte
    const [right, left] = side === 'RS' ? [at, at + 1] : [at + 1, at];
    const [first, up, ...middle] = parts as [number, number, ...number[]];
    const [last, down] = [middle.pop() as number, middle.pop() as number];
    const back = middle.reduce((t, n) => t + n, 0);
    const spare = top.piece.castOn.n - back;
    if (first !== addedAt(rows[right]) || last !== addedAt(rows[left]) || !fits(up, right) || !fits(down, left) || spare < 0 || spare % 2 !== 0) return undefined;
    const of = top.piece.name;
    return [{ take: 'bottom-edge', of, n: first, row: right + 1 }, { take: 'left-edge', of, n: up, rows: [1, right] }, { take: 'bottom-edge', of, n: back, after: spare / 2 },
      { take: 'right-edge', of, n: down, rows: [1, left] }, { take: 'bottom-edge', of, n: last, row: left + 1 }];
  }

  override finish(): void {
    super.finish();
    const { line, original } = this;
    for (const { draft, parts, line: at, phrase, apart } of this.necks) {
      const { piece } = draft;
      const start = piece.castOn && draft.spans.length > 0 ? (parts.length === 1 ? this.aroundCastOn(parts[0] as number) : this.aroundFronts(parts)) : undefined;
      if (!start) continue;
      delete piece.castOn;
      piece.start = start;
      [this.line, this.original] = [at, phrase];
      if (apart) this.diagnostics.splice(this.diagnostics.indexOf(apart), 1);
      this.report('warning', 'picked-up', `« ${piece.name} » : ${start.reduce((t, x) => t + x.n, 0)} mailles relevées ${
        start.length === 1 ? 'tout autour du montage, à intervalles réguliers' : `le long de l'encolure (${start.map((x) => x.n).join(' + ')}), réparties par l'outil sur chaque bord`}`);
    }
    [this.line, this.original] = [line, original];
  }
}
