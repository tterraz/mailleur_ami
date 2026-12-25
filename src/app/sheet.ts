// Fiche appliquee au patron ouvert : l'avancement et le type d'ouvrage suivent leurs pieces.

import { applySheet } from '../edit/index.ts';
import type { Sheet } from '../edit/index.ts';
import type { Fabric } from '../model/index.ts';
import { withPattern } from './document.ts';
import type { PatternDocument } from './document.ts';
import { carry } from './follow.ts';
import type { Works } from './follow.ts';

export interface Filed {
  doc: PatternDocument;
  works: Works;
  /** Nouveau rang de chaque piece d'avant ; undefined : retiree. */
  moved: (number | undefined)[];
  /** Rang qui ne tombe plus juste. */
  warning?: string;
}

const wrong = (f: Fabric | undefined): string | undefined => f?.diagnostics.find((d) => d.severity === 'error')?.message;

export function fileSheet(works: Works, doc: PatternDocument, sheet: Sheet, when: number): Filed | undefined {
  if (!doc.pattern) return undefined;
  const { pattern, ...made } = applySheet(doc.pattern, doc.fabrics, sheet);
  const at = (from: number): number | undefined => {
    const i = sheet.pieces.findIndex((x) => 'from' in x && x.from === from);
    return i < 0 ? undefined : i;
  };
  const moved = doc.fabrics.map((_, i) => at(i));
  const wears = doc.wears && Object.fromEntries(Object.entries(doc.wears).flatMap(([name, wear]) => {
    const to = sheet.pieces[moved[doc.fabrics.findIndex((f) => f.piece === name)] ?? -1];
    return to ? [[to.name, wear]] : [];
  }));
  const next = withPattern({ ...doc, ...(wears ? { wears } : {}) }, pattern, made);
  const bad = doc.fabrics.findIndex((f, i) => moved[i] !== undefined && !wrong(f) && wrong(next.fabrics[moved[i]]));
  const f = next.fabrics[moved[bad] ?? -1];
  return { doc: next, works: carry(works, doc, next, when, moved), moved, ...(f ? { warning: `${f.piece ? `« ${f.piece} » à revoir` : 'À revoir'} : ${wrong(f)}.` } : {}) };
}
