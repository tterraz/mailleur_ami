// Bordure de chale : montee au bout du dernier rang, elle prend une maille de l'ouvrage a la fin d'un rang sur deux,
// jusqu'a la derniere. Rien n'est relie si un compte ne tombe pas juste.

import type { Row, SourceEdge } from '../model/pattern.ts';
import { BORDER } from './prose_border_lexicon.ts';
import { ProseSeams } from './prose_seams.ts';
import type { Draft } from './read.ts';
import { joinLast, joins, made, unfoldRows, uses } from './row_tools.ts';

interface Phrase {
  line: number;
  text: string;
  original: string | undefined;
}

interface Border {
  /** Ouvrage dont les mailles attendent sur l'aiguille. */
  body: Draft;
  /** Son nom dans la phrase (« shawl »). */
  noun: string;
  /** « Knit 11 sts » : une maille de l'ouvrage avec les mailles montees. */
  setUp?: Phrase & { n: number };
  allOff?: Phrase;
}

export abstract class ProseBorder extends ProseSeams {
  private border: Border | undefined;

  private get b(): (typeof BORDER)['en'] | (typeof BORDER)['fr'] {
    return BORDER[this.lang];
  }

  private borderDraft(): Draft | undefined {
    return this.border && this.drafts[this.drafts.indexOf(this.border.body) + 1];
  }

  protected override shapeStep(s: string): boolean {
    const { b, border } = this;
    const start = b.start.exec(s);
    if (start && !border) {
      this.border = { body: this.current(), noun: start[1] as string };
      return false; // la suite lit le montage comme un autre
    }
    const draft = this.borderDraft();
    if (border && draft && draft === this.current()) {
      const here = { line: this.line, text: s, original: this.original };
      const n = Number(b.setUp.exec(s)?.[1]);
      if (!border.setUp && draft.spans.length === 0 && n === (draft.piece.castOn?.n ?? 0) + 1) {
        border.setUp = { ...here, n };
        return true;
      }
      if (!border.allOff && draft.spans.length > 0 && b.allOff.test(s)) {
        border.allOff = here;
        return true;
      }
    }
    return super.shapeStep(s);
  }

  override finish(): void {
    super.finish();
    const { border } = this;
    if (!border) return;
    const { line, original } = this;
    const at = (p: Phrase): void => { [this.line, this.original] = [p.line, p.original]; };
    const last = border.allOff ?? border.setUp;
    if (last && !this.attach(border)) {
      for (const p of [border.setUp, border.allOff]) {
        if (!p) continue;
        at(p);
        this.report('error', 'unparsed-line', `à traduire : « ${p.original ?? p.text} »`);
      }
    }
    [this.line, this.original] = [line, original];
  }

  /** Relie la bordure ; faux si un compte ne tombe pas juste. */
  private attach({ body, noun, setUp, allOff }: Border): boolean {
    const draft = this.borderDraft();
    const own = draft?.piece.castOn?.n ?? 0;
    if (!draft || own === 0 || !setUp || !allOff || body.piece.construction !== 'flat' || draft.piece.construction !== 'flat') return false;
    const knitted = this.knit(body);
    const total = knitted.live.length;
    const unit = structuredClone(unfoldRows(draft.spans.map((x) => x.block)));
    if (!knitted.complete || total < 2 || !this.joinRows(unit, setUp.n)) return false;
    const per = joins(unit);
    const times = Math.floor((total - 1) / per);
    if (times === 0) return false;

    if (body.piece.name === '') body.piece.name = noun.charAt(0).toUpperCase() + noun.slice(1).toLowerCase();
    const of = body.piece.name;
    const name = draft.piece.name.replace(this.b.prepare, '');
    if (name !== '') draft.piece.name = name.charAt(0).toUpperCase() + name.slice(1);
    const needle = (n: number, after: number): SourceEdge => ({ take: 'needle', of, n, after });
    const fresh = { take: 'new' as const, n: own };
    // Montee au bout d'un rang endroit, la bordure est a gauche de l'ouvrage et commence sur l'envers.
    const left = knitted.rows[knitted.rows.length - 1]?.side === 'RS';
    delete draft.piece.castOn;
    draft.piece.start = left ? [needle(1, total - 1), fresh] : [fresh, needle(1, 0)];
    draft.piece.beside = [needle(total - 1, left ? 0 : 1)];
    if (left) draft.piece.firstSide = 'WS';
    draft.spans = [{ block: { row: [{ st: 'k', until: 0 }] } }, { block: { repeat: unit, times } }, { block: { row: [{ st: 'bo', until: 0 }] } }];
    [this.line, this.original] = [setUp.line, setUp.original];
    const over = total - 1 - times * per;
    this.report('warning', 'border', `« ${draft.piece.name} » prend les ${total} mailles de « ${of} » : une au départ, puis ${per} tous les ${unit.length} rangs, ${
      times} fois${over > 0 ? ` (il en reste ${over})` : ''} ; ses ${setUp.n} mailles sont ensuite rabattues`);
    return true;
  }

  /** Rangs dont la derniere diminution prend une maille de l'ouvrage ; faux si les comptes ne reviennent pas au depart. */
  private joinRows(unit: Row[], n: number): boolean {
    let count = n;
    for (const [i, r] of unit.entries()) {
      const need = uses(r.row);
      // l'ouvrage est du cote ou finit le rang de mise en place : un rang repete sur deux
      if (need !== count && (need !== count + 1 || i % 2 === 0 || !joinLast(r.row))) return false;
      count = made(r.row) ?? Number.NaN;
    }
    return count === n && unit.length % 2 === 0 && joins(unit) > 0;
  }
}
