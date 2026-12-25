// Partage : a qui est un patron, ce qui part chez un ami, et l'avancement en une phrase. Sans affichage.

import type { PatternDocument } from './document.ts';
import { progressOf } from './follow.ts';
import type { Works } from './follow.ts';
import { saveWork } from './library.ts';
import type { SavedWork } from './library.ts';

/** `own` : commence dans l'application ; `read` : lu dans un patron publie ; `unknown` : fichier dont l'outil ne sait rien. */
export type Origin = 'own' | 'read' | 'unknown';

export function originOf(doc: PatternDocument): Origin {
  if (doc.pages || doc.skipped) return 'read';
  return doc.own ? 'own' : 'unknown';
}

/** Ouvrage tel qu'un ami le recoit : sans avancement, sous un autre identifiant (il ne remplace rien chez lui), et ce n'est pas sa creation. */
export function gift(doc: PatternDocument, id: string, when: number, label?: string): SavedWork {
  const { own: _, ...given } = doc;
  return saveWork({ ...given, id }, {}, when, { label });
}

/** « Bonnet : 12 rangs sur 40 (30 %) ; Dos, rang 12 sur 20 ». */
export function progressLine(doc: PatternDocument, works: Works, piece: number, label?: string): string {
  const { title, rows, done } = saveWork(doc, works, 0);
  const f = doc.fabrics[piece];
  const row = Math.max(0, progressOf(works, doc, piece).done - 1);
  const all = `${label ?? title} : ${done} rang${done > 1 ? 's' : ''} sur ${rows} (${rows === 0 ? 0 : Math.floor((100 * done) / rows)} %)`;
  return f && doc.fabrics.length > 1 ? `${all} ; ${f.piece || `pièce ${piece + 1}`}, rang ${Math.min(row, f.rows.length)} sur ${f.rows.length}` : all;
}
