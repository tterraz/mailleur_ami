// Longueur de fil estimee, en clair.

import { MAIN_YARN } from '../edit/index.ts';
import type { Pattern } from '../model/index.ts';

/** Ouvrage decrit une fois et tricote deux : chaussettes, moufles. */
const PAIR = /En faire deux/;

export interface YarnNeed {
  yarn: string;
  name: string;
  /** « 120 m », arrondi a la dizaine du dessus. */
  length: string;
}

export const isPair = (p: Pattern): boolean => PAIR.test(p.notes ?? '');

/** Longueur de chaque fil, le principal d'abord ; pour la paire s'il y en a une. */
export function yarnNeeds(metres: ReadonlyMap<string, number>, p: Pattern): YarnNeed[] {
  const times = isPair(p) ? 2 : 1;
  return [...metres].sort(([a], [b]) => (a === MAIN_YARN ? -1 : b === MAIN_YARN ? 1 : 0)).map(([yarn, m]) => ({
    yarn, name: p.yarns?.[yarn]?.name ?? yarn, length: `${Math.max(10, Math.ceil((m * times) / 10) * 10).toLocaleString('fr-FR')} m`,
  }));
}
