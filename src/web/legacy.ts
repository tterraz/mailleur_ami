// Stockage des versions d'avant « Mes ouvrages » (2026-12-25) : un seul patron, et l'avancement de quarante, sans leur
// patron. Il attend que le fichier de chacun soit rouvert.

import { openSaved, readWorks, saveWork, worksWithout } from '../app/index.ts';
import type { Works } from '../app/index.ts';
import type { Phrase } from '../text/index.ts';
import type { Library } from './library.ts';

const LAST = 'mailleur-ami.dernier';
const WORKS = 'mailleur-ami.suivi';

function legacyWorks(): Works {
  try {
    return readWorks(localStorage.getItem(WORKS) ?? '{}');
  } catch {
    return {};
  }
}

/** Range l'ancien dernier patron parmi les ouvrages ; rend l'avancement des autres. */
export async function adoptLegacy(library: Library, phrases: readonly Phrase[]): Promise<Works> {
  const works = legacyWorks();
  try {
    const last = JSON.parse(localStorage.getItem(LAST) ?? 'null') as Record<string, unknown> | null;
    const doc = last && openSaved(last, phrases);
    if (doc && (library.get(doc.id) || await library.put(saveWork(doc, works, Date.now())))) localStorage.removeItem(LAST);
  } catch { /* rien a reprendre */ }
  return works;
}

/** Ouvrage supprime : son fichier rouvert repart du debut. */
export function forgetLegacy(id: string): void {
  try {
    const works = legacyWorks();
    const left = worksWithout(works, id);
    if (Object.keys(left).length < Object.keys(works).length) localStorage.setItem(WORKS, JSON.stringify(left));
  } catch { /* sans effet */ }
}
